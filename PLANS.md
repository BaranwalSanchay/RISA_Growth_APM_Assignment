
# CampusFest Growth Center V2 implementation checkpoints

| Phase | Result and evidence |
| --- | --- |
| 01 Ingest data | Implemented the bounded Python parser, private staging, versioned maps, stable-ID reconciliation and sandbox lineage. Verified the two source hashes, all 11 workbook sheets and the exact duplicate counts. |
| 02 Analytics engine | Implemented the shared TypeScript metric service, IST replay, scoped campaign attribution, cohorts, generic queries, comparison checks and diagnosis. All five replay snapshots and seven campaign totals match their independent oracles. |
| 03 Dashboard | Implemented the responsive workspace shell, historical filters, KPI evidence, line and area charts, funnel, donut, scatter, heatmap, net-spend bridge and sortable tables. Captured three browser viewport sizes. |
| 04 Execution | Implemented durable campaigns, task board/table/timeline, goals, ledger, observations and audit. Verified cancellation, conflict handling and concurrent idempotent confirmation. |
| 05 Decision and forecast | Implemented five strategy gates, editable experiment inputs, five estimation methods, saved scenarios, transfer sensitivity and constrained linear optimization. Verified the sample, capacity and commitment boundaries. |
| 06 Copilot | Implemented eight mode workflows, scoped evidence, chat charts, saved conversations and draft-only actions. Verified follow-ups, failed-reply recovery, animated sending, an expanding composer, saved names, and pinned answers. Browser tests use mocked replies. Mocked transport verified fresh analytics on a follow-up. The full live-provider journey remains pending. |
| 07 Profiles | Implemented five demo roles, member sessions, role permissions, private widget layouts and named views. Verified keyboard reorder, reload, same-role ownership and role isolation. |
| 08 Adaptive workflow | Implemented XLSX/CSV/JSON staging, typed mapping suggestions, workbook recognition, mapping versioning, relationship approval, aggregate exploration, compatibility checks, and editable overlays. Confirmed deletion checks dependencies and releases unreferenced uploaded files. Verified renamed, missing, generic, prompt-injected and modified fixtures. |
| 09 Quality | Ran TypeScript, syntax/build, automated numerical and integration checks, browser workflows, and one desktop WCAG-tagged axe scan. See the test report for verified cases and exclusions. |
| 10 Deploy and submit | Prepared the migration, container, PostgreSQL composition, local demo and hosting runbook. Docker daemon, hosted credentials and real provider credentials were unavailable. Local evaluator use was verified. |
| 11 Final audit | Reconciled key RISA requirements, verified source preservation and traced insight through an exact draft and confirmed update with mocked provider transport. Real-provider and hosted verification remain release gates. |
| 12 Dashboard themes | Integrated six presets and System, private preferences, live previews, semantic controls and shared chart palettes. The evaluation suite records TH01–TH18 and browser screenshots. |
| 13 Dashboard metrics expansion | Added domain pages, scoped metric and chart evidence, track mapping, chart tools, saved comparisons and chart views. Recorded verification and live provider limits in the evaluation report. |

[Evaluation results](docs/EVAL_RESULTS.md) · [Deployment guide](docs/DEPLOYMENT.md)
