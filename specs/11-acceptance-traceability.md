# Assignment traceability and release gate
Source: included RISA PDF, pp. 1–4. Evaluation weights: 20% ambition/quantitative; 20% ideas/prioritization; 15% experiments/adaptability; 20% dashboard/management; 20% embedded AI; 5% ownership. Feature richness alone does not substitute for correct data, decisions and functioning writes.

| Source requirement | P0 implementation | Evidence to capture |
|---|---|---|
| p1 target model and five ranked bets | strategy scenarios, cost, conversions, caps, rankings | source oracles, base/stretch assumptions and contribution bridge |
| p2 leading indicators, measurable thresholds, actions | experiment gates, decision center, forecasts, tasks | example scale/change/stop and insufficient-evidence outcomes |
| p2 measure performance | actual vs target, funnels, KPIs, conversions, budgets, projections | screenshots + verified metrics |
| p2 diagnose | campaign rank, stage losses, trends, cohort and anomaly drilldown | dataset-grounded diagnosis and caveats |
| p2 support decisions | priority, resource allocation, scenario/optimization | baseline vs proposal, feasibility and uncertainty |
| p2 manage execution | campaign/task owner/deadline/action CRUD, persistence and refresh | reload and changed-data tests |
| p3 AI uses data and handles uncertainty | tool loop, evidence, current context, follow-up, unfamiliar question, missing field | real model traces and comparison against oracles |
| p3 insight-to-execution with confirmation | draft preview, cancel, confirm, audit, refresh | end-to-end workflow with exact receipt |
| p3 source kept available and changed data tested | immutable source, versioned replay/fork, uploads | full workbook, reconciliation and mutation test |
| p4 accessible product and README | hosted or runnable demo, setup, assumptions, tools, tests | verified link if deployed, README, actual test report |

V2 adds adaptive uploads, schema mapping, estimation modes, interactive charts, role-based saved dashboards, cross-dataset comparisons, AI charts, saved threads, alerts and pins. The dashboard theme add-on covers per-profile appearance, accessible controls and chart parity. Its acceptance cases are TH01–TH18. Export and Monte Carlo remain optional. The assignment requires a separate three-slide strategy PDF. [Theme specification](12-dashboard-themes.md) · [Theme evaluation cases](../evals/theme-evals.md)

Release gate: all original numerical oracles and new deterministic fixtures pass; at least one real-provider dialogue with unfamiliar question, follow-up, missing data, changed dataset and approved task/transfer; roles/layout persistence and isolation; no broken UI controls; evaluator demo tested from fresh browser; actual test report with pass/fail/skips and limitations. If blocked, deliver runnable local product with honest configuration steps, no fake deployment. Use `evals/README.md`, `evals/adaptive-evals.json`, `evals/demo-walkthrough.md`.
## Phase 13 dashboard expansion

The [dashboard expansion cases](../evals/dashboard-expansion.md) extend this traceability matrix with the six attendee workbooks, shared chart evidence, conditional track mappings, chart personalization, and comparable scenario outcomes.
