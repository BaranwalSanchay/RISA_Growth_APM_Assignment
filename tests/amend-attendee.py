"""Write a disposable copy with one uniquely keyed marketing amount changed."""

import importlib.util
import sys
import zipfile
from collections import Counter
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree

source = Path(sys.argv[1])
change = int(sys.argv[2])
parser = importlib.util.spec_from_file_location("parse_upload", "scripts/parse_upload.py")
module = importlib.util.module_from_spec(parser)
parser.loader.exec_module(module)
data = source.read_bytes()
table = module.xlsx(data, False)["Daily Marketing"]
copies = Counter(row["activity_id"] for row in table["rows"])
row_number, record = next(
    (position, row)
    for position, row in zip(table["rowNumbers"], table["rows"])
    if copies[row["activity_id"]] == 1 and row["marketing_spend_inr"] > 0
)
column = chr(ord("A") + table["columns"].index("marketing_spend_inr"))
address = f"{column}{row_number}"
path = "xl/worksheets/sheet6.xml"
output = BytesIO()
with zipfile.ZipFile(BytesIO(data)) as baseline, zipfile.ZipFile(output, "w") as amended:
    for entry in baseline.infolist():
        content = baseline.read(entry)
        if entry.filename == path:
            tree = ElementTree.fromstring(content)
            cell = tree.find(f'.//{module.MAIN}c[@r="{address}"]/{module.MAIN}v')
            assert cell is not None and int(float(cell.text)) == record["marketing_spend_inr"]
            cell.text = str(record["marketing_spend_inr"] + change)
            content = ElementTree.tostring(tree, encoding="utf-8", xml_declaration=True)
        amended.writestr(entry, content)
bytes_out = output.getvalue()
new_table = module.xlsx(bytes_out, False)["Daily Marketing"]
assert sum(before != after for before, after in zip(table["rows"], new_table["rows"])) == 1
sys.stdout.buffer.write(bytes_out)
