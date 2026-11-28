# Attendee workbook test pack

This pack replaces the earlier isolated test tables for the attendee-growth workflow. Every XLSX is a standalone, fully populated synthetic dataset modeled directly on the supplied `Attendee Dataset(1).xlsx`. Each uses the exact eleven worksheet names, header rows, column order, and field guide of the original. They share the same seven historical channels and reporting dates (15 January–20 April 2025, event 12–13 April), allowing matched-date comparisons. The event name, targets, individual person histories, campaign observations, attendance and spend differ. All datasets are independently generated; person and campaign IDs are scoped to each workbook, not cross-workbook identity keys.

## Import
Upload one XLSX from `datasets/` at a time, as a new dataset/workspace or separate version. Do not upload the `evaluation/` directory; it contains answers for testers, not application input. Keep the original RISA workbook available separately. For blind evaluation, rename the file to a neutral name before upload. Scenario names describe design intent, not instructions to the chatbot.

## Schema
| Sheet | Grain |
|---|---|
| Read me | Source interpretation |
| Field guide | Exact source field definitions |
| Event | One event |
| Targets | Full-state historical target versions |
| Campaigns | One record per campaign |
| Daily Marketing | Campaign-day anonymous activity and net posted INR spend |
| People | One row per stable person ID |
| Interest and Engagement | One identified interaction per interaction ID |
| Registrations | One record per registration ID |
| Registration History | Full-state versions by registration ID |
| Check-ins | Individual admission attempt / verification event |

Data are materialized source records, not spreadsheet formulas. Dates are typed Excel dates/times in local Asia/Kolkata time (Excel serial values have no embedded offset). All counts and amounts are synthetic. The same names can appear for different people. Exact import-retry copies are intentional; no conflicting IDs are introduced. Multiple verified scans per person must not inflate the visitor count. Internal, staff, test, denied, pending and unverified records must not be counted as verified external visitors. Walk-ins without a registration are tracked separately. Credits reduce spend on the posting date. The original schema does not have a dedicated event-track, experiment-arm, or capacity field; do not infer those metrics from campaign names or fabricate absent data. No extra worksheet or header column has been added.

## Test methodology
For each workbook select 20 April 2025 for final results, and 14 March, 15 March, 11 April, 12 April and 13 April for historical replay. Compare answers with the corresponding JSON file under `evaluation/`. All values in `snapshots` are for the end of each selected IST date. Strict show rate = registered visitors / registered external people, only reported as a final conversion on or after the last event day. Distinguish gross visitor yield from strict show rate; CPA = net marketing spend / distinct verified external visitors, including walk-ins for overall CPA. Campaign visitors are attributed to the first eligible verified check-in (the same acquisition campaign in these generated records); unattributed walk-ins remain outside attributed channel totals. Identified people include walk-ins after arrival and must not be misrepresented as a fully nested pre-event acquisition cohort. Null CPA/show rates are not zero.

## Reproduction
`generate.py` requires Python and `artifact_tool`; run `python generate.py "path/to/Attendee Dataset(1).xlsx"` from this directory to regenerate all six workbooks (same seeds). `verify_exports.py` uses the Python standard library and the original file for independent exported schema and final totals checks. Source workbook is not duplicated in this supplemental archive. Do not run these scripts in the deployed chatbot runtime. The evaluation report checks exported workbook schema, rows, stable IDs/joins, deduplication and final totals; no actual chatbot/dashboard tests were run.
