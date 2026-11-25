# Product requirements | CampusFest Growth Center
## Context
Growth lead, campaign owners, operations lead and evaluator manage a Delhi student festival. Historical workspace is a read-only 2025 replay by date; next campaign is an editable simulated 8-week plan. Allow sandbox fork of historical data for changed-data tests. Historical source values and new planning assumptions must be visibly distinct. No sponsorship track required.

## Requirements traceability (PDF pages 1–4)
| ID | Requirement | Implementation and acceptance |
|---|---|---|
| R01 | Complete growth funnel | Anonymous activity + identified person funnel; reach, identified, registrations, confirmed, admitted verified; show walk-ins and status. Drill into date/channel. |
| R02 | Performance tracking | Targets vs actual, historic/plan comparisons, conversion, spend, CPA, forecast; recompute on mutations; target version at cutoff. |
| R03 | Diagnosis | Campaign rankings, week-over-week changes, dropoff, sample sizes, anomalies, cohort/segment drilldown; evidence vs hypothesis. |
| R04 | Decisions | Five strategy cards, score and cost/impact, scale/change/stop gates, budget constraint and scenario comparison. |
| R05 | Execution | CRUD campaigns/tasks, owners, due dates, statuses, priorities, dependencies, action items, budgets; persistent after reload; audit log. |
| R06 | AI understands current data | Embedded real model with typed read tools against current workspace/date/filters and original source. Cite scope and metrics; support unfamiliar questions. |
| R07 | AI diagnosis & recommendations | Compare cohorts, quantify changes, flag limitations, propose bounded actions. |
| R08 | AI to execution | Preview task or budget transfer, user confirms, commit transaction, link task, refresh UI and subsequent AI results. |
| R09 | AI uncertainty and follow-ups | Multi-turn context, fresh query per quantitative turn, unavailable field refusal, no leakage or guesses. |
| R10 | Persistent and reliable | Database, source download, import report, workspace reset/fork; valid mutations only. |
| R11 | Original dataset and testing | Preserve original file, schema, dataset ID/hash; support as-of tests and source access; no fine-tuning required if grounded retrieval/tool calculations use full data. |
| R12 | Evidence and submission | Accessible demo, README research assumptions formulas sources tools setup tests limitations; exact 3-slide strategy PDF is separate deliverable. |

## Information architecture
- Overview: workspace/as-of/date range and comparison filters, 6 KPI tiles, progress to goal, funnel, time-series actual vs paced target, budget utilization, campaign leaderboard, ranked action queue, AI insights.
- Funnel & Audience: separate anonymous and identified journeys, stage conversion, registration statuses, walk-ins, no-shows, source and cohort tables; audience segments only if recorded, new simulated school/college segment data marked; metric glossary.
- Campaigns: searchable table with saved status filters, create/edit drawer, detail page with owner, plan dates, objective, actual vs plan, net spend, attributed registrations/visitors, trend, experiments and tasks. Historic source campaigns distinct from future five bets.
- Experiments & Decisions: five ranked bets, hypotheses, treatment/control, sample sizes, guardrails, scale/change/stop, evidence status; configurable thresholds and review cadence, decision log.
- Budget & Forecast: editable allocations, spending ledger, remaining cap, projected outcomes, sensitivity sliders, side-by-side base/stretch/downside, what-if reallocation draft with no side effect until confirmed, capacity warning.
- Execution: kanban/table/calendar, tasks with owner, due date, status, priority, linked campaign/experiment/insight, dependency and notes, overdue badges, action history.
- Data & Settings: original workbook access, import wizard preview/mapping/errors, dedup counts, data coverage and last refresh, change log, glossary, timezone, scenario config, reset/fork.
- AI Copilot: global right drawer and expandable full screen; current filter context chip, chat history, starter questions, evidence citations, expandable calculation table, missing-data callouts, recommendation cards and confirmation flow. No decorative chatbot.

## Demo journey
Historical replay on 20 Apr → compare paid social and college partnerships → ask about shifting ₹15k (scenario only; historical costs are average) → follow-up projected difference → switch to plan or historical sandbox fork → propose budget transfer and linked task → preview, confirm, then see allocation/task update and updated analytics → ask for exact parental consent or competitor ROI in source; AI admits unavailable. Change data and test new answer. A separate live plan demo can edit daily metrics and refresh funnel instantly.

## Scope boundaries
No external integrations required; no real communication/payment, sensitive student data collection, or signup workflows. School participation requires guardian consent and supervision in planning; aggregate tracking only. The deliverable is a growth team tool, not an attendee-facing ticketing app. Prefer functional primary features over vanity graphics.

## V2 extensions (requested; not additional mandatory RISA requirements)
Data Workspace is a primary navigation area: upload CSV/XLSX/JSON; preview, infer schema/grain and candidate joins, confirm mappings; import report; activate a dataset version; explore any supported metric; compare aligned datasets; create a sandbox fork. Preserve the original read-only replay, separate plan, and current user uploads. Provide generic bounded exploratory summaries for unfamiliar tables with no growth mapping, but never synthesize domain metrics.
AI modes: Auto, Analyze, Diagnose, Forecast, What-if, Optimize, Experiment, Execute. Forecast method and scenario selectors are independent. Chat context includes dataset/version, cutoff, filters, role, revision, evidence and selected mode. AI can render real charts/tables from tool results, save conversations and pin authorized insights. Detect unsupported questions and ask for the missing field/mapping.
Profiles: Growth Lead, Campaign Manager, Data Analyst, Finance Manager, Operations Lead; saved per-user widgets/order/size, filters, density, AI default mode, notification preferences. Role-specific starter views; server authorization. Default evaluator opens isolated demo without signup; role switch only inside demo. Use profile avatar, dataset selector and global filters. Alerts and audit trail are visible and acknowledgeable. See specs 07–11 for detailed requirements and priority.
