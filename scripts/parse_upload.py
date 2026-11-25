import argparse
import csv
import io
import json
import re
import sys
import zipfile
from datetime import datetime, timedelta
from pathlib import PurePosixPath
from xml.etree import ElementTree as ET

MAX_BYTES = 25 * 1024 * 1024
MAX_EXPANDED = 120 * 1024 * 1024
MAX_ROWS, MAX_COLUMNS, MAX_TABLES = 100_000, 100, 20
MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"


def read_xml(archive, name):
    content = archive.read(name)
    if b"<!DOCTYPE" in content or b"<!ENTITY" in content:
        raise ValueError("XML entities are unsupported")
    return ET.fromstring(content)


def rows_to_table(matrix):
    indexed = [(index, values) for index, values in matrix if any(value not in ("", None) for value in values)]
    if not indexed:
        return {"columns": [], "rows": [], "rowNumbers": []}
    _, header = indexed[0]
    columns = [str(value).strip() if value is not None else "" for value in header]
    if any(not value or len(value) > 160 for value in columns) or len(set(columns)) != len(columns):
        raise ValueError("Headers must be unique, non-empty and at most 160 characters")
    rows, numbers = [], []
    for index, values in indexed[1:]:
        if len(values) > len(columns) and any(value not in ("", None) for value in values[len(columns):]):
            raise ValueError(f"Row {index} contains values beyond the header")
        rows.append(dict(zip(columns, (values + [None] * len(columns))[:len(columns)])))
        numbers.append(index)
    if len(rows) > MAX_ROWS or len(columns) > MAX_COLUMNS:
        raise ValueError("Table exceeds the row or column limit")
    return {"columns": columns, "rows": rows, "rowNumbers": numbers}


def xlsx(data, original):
    if not data.startswith(b"PK\x03\x04"):
        raise ValueError("XLSX ZIP signature is invalid")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        if len(entries) > 500 or sum(item.file_size for item in entries) > MAX_EXPANDED:
            raise ValueError("XLSX decompressed size limit exceeded")
        if len(set(item.filename for item in entries)) != len(entries):
            raise ValueError("Duplicate XLSX archive entries")
        if any("vbaproject" in item.filename.lower() or item.flag_bits & 1 for item in entries):
            raise ValueError("Macros and encrypted spreadsheets are unsupported")
        workbook = read_xml(archive, "xl/workbook.xml")
        targets = {el.attrib["Id"]: el.attrib["Target"] for el in read_xml(archive, "xl/_rels/workbook.xml.rels")}
        sheets = workbook.find(MAIN + "sheets")
        if sheets is None or len(sheets) > MAX_TABLES:
            raise ValueError("Workbook has too many sheets or no sheet registry")
        strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            for item in read_xml(archive, "xl/sharedStrings.xml"):
                strings.append("".join(el.text or "" for el in item.iter(MAIN + "t")))
        date_styles = set()
        if "xl/styles.xml" in archive.namelist():
            styles = read_xml(archive, "xl/styles.xml")
            formats = {int(el.attrib["numFmtId"]): el.attrib["formatCode"] for el in styles.findall(f"{MAIN}numFmts/{MAIN}numFmt")}
            for index, style in enumerate(styles.findall(f"{MAIN}cellXfs/{MAIN}xf")):
                code = int(style.get("numFmtId", 0))
                if code in {*range(14, 23), 45, 46, 47} or re.search(r"[yd]", re.sub(r'"[^"]*"|\[[^]]*\]', "", formats.get(code, "").lower())):
                    date_styles.add(index)
        date_epoch = datetime(1904, 1, 1) if workbook.find(MAIN + "workbookPr") is not None and workbook.find(MAIN + "workbookPr").get("date1904") in ("1", "true") else datetime(1899, 12, 30)
        tables = {}
        for sheet in sheets:
            target = targets[sheet.attrib[REL + "id"]]
            path = target.lstrip("/") if target.startswith("/") else str(PurePosixPath("xl", target))
            if not path.startswith("xl/worksheets/") or ".." in PurePosixPath(path).parts:
                raise ValueError("Unsupported sheet relationship")
            root = read_xml(archive, path)
            matrix = []
            for index, row in enumerate(root.findall(f"{MAIN}sheetData/{MAIN}row"), 1):
                if index > MAX_ROWS + 1:
                    raise ValueError("Worksheet exceeds the row limit")
                cells = []
                for cell in row.findall(MAIN + "c"):
                    address = re.fullmatch(r"([A-Z]+)[0-9]+", cell.get("r", ""))
                    if not address:
                        raise ValueError("Invalid worksheet cell address")
                    column = 0
                    for char in address[1]:
                        column = column * 26 + ord(char) - 64
                    kind = cell.get("t", "n")
                    raw = cell.findtext(MAIN + "v")
                    if cell.find(MAIN + "f") is not None:
                        raise ValueError("Spreadsheet formulas are unsupported; upload values only")
                    if kind == "inlineStr":
                        value = "".join(el.text or "" for el in cell.iter(MAIN + "t"))
                    elif raw is None:
                        continue
                    elif kind == "s":
                        value = strings[int(raw)]
                    elif kind == "b":
                        value = raw == "1"
                    elif kind == "n":
                        value = float(raw) if re.search(r"[.eE]", raw) else int(raw)
                        if int(cell.get("s", 0)) in date_styles:
                            date = date_epoch + timedelta(seconds=round(value * 86400))
                            value = date.isoformat() if value % 1 else date.date().isoformat()
                    else:
                        value = raw
                    if column > MAX_COLUMNS:
                        raise ValueError("Worksheet exceeds the column limit")
                    cells.extend([None] * (column - len(cells)))
                    cells[column - 1] = value
                matrix.append((int(row.get("r", index)), cells))
            name = sheet.attrib["name"]
            if name in tables:
                raise ValueError("Duplicate worksheet name")
            tables[name] = rows_to_table(matrix)
        return tables


def json_tables(data):
    def unique_object(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("JSON objects must have unique keys")
        return result

    parsed = json.loads(data, object_pairs_hook=unique_object)
    tables = {"Table": parsed} if isinstance(parsed, list) else parsed
    if not isinstance(tables, dict) or not 1 <= len(tables) <= MAX_TABLES:
        raise ValueError("Use a JSON array of objects or an object containing table arrays")
    result = {}
    for name, rows in tables.items():
        if not name.strip() or len(name) > 160 or not isinstance(rows, list) or len(rows) > MAX_ROWS:
            raise ValueError("Invalid JSON table name or row count")
        if any(not isinstance(row, dict) or any(isinstance(value, (list, dict)) for value in row.values()) for row in rows):
            raise ValueError("JSON rows must be flat objects of scalar values")
        columns = list(dict.fromkeys(key for row in rows for key in row))
        if len(columns) > MAX_COLUMNS or any(not key.strip() or len(key) > 160 for key in columns):
            raise ValueError("Invalid JSON field names or column count")
        result[name] = {"columns": columns, "rows": rows, "rowNumbers": list(range(1, len(rows) + 1))}
    return result


def parse(data, kind, original):
    if not data or len(data) > MAX_BYTES:
        raise ValueError("File must be between 1 byte and 25 MB")
    if kind == "xlsx":
        return xlsx(data, original)
    decoded = data.decode("utf-8-sig")
    if "\x00" in decoded:
        raise ValueError("File must be UTF-8 text")
    if kind == "json":
        return json_tables(decoded)
    lead = decoded.splitlines()[0] if decoded.splitlines() else ""
    try:
        dialect = csv.Sniffer().sniff(decoded[:8192], delimiters=",;\t|")
    except csv.Error:
        dialect = max((",",";","\t","|"), key=lead.count)
    reader = csv.reader(io.StringIO(decoded, newline=""), **({"delimiter": dialect} if isinstance(dialect, str) else {"dialect": dialect}), strict=True)
    matrix = []
    for index, row in enumerate(reader, 1):
        if index > MAX_ROWS + 1 or len(row) > MAX_COLUMNS:
            raise ValueError("CSV exceeds the row or column limit")
        matrix.append((index, [field if field != "" else None for field in row]))
    return {"Table": rows_to_table(matrix)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("kind", choices=("xlsx", "json", "csv"))
    parser.add_argument("--original", action="store_true")
    parser.add_argument("--inspect", action="store_true")
    args = parser.parse_args()
    try:
        result = parse(sys.stdin.buffer.read(MAX_BYTES + 1), args.kind, args.original)
        if args.inspect:
            result = {name: {"columns": table["columns"], "count": len(table["rows"]),
                             "rows": table["rows"] if name in ("Read me", "Field guide", "Event", "Targets") else table["rows"][:1]}
                      for name, table in result.items()}
        sys.stdout.buffer.write(json.dumps(result, allow_nan=False, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    except (ValueError, KeyError, IndexError, OverflowError, UnicodeError, ET.ParseError, zipfile.BadZipFile, csv.Error) as error:
        sys.stderr.buffer.write(str(error).encode("utf-8"))
        sys.exit(1)
