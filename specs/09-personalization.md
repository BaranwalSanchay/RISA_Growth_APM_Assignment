# Roles, identity and dashboard personalization
Auth: Supabase Auth or equivalent secure server session; use workspace membership table. Each user's dashboard preferences scoped by user/workspace, with dataset-specific saved filter presets and incompatible-widget handling. A sandbox role switch is allowed only in an isolated demo, never allows changing actual production identity. Evaluator can enter seeded demo without signup; no access to other demo sessions. Role checks enforced in API, DB policies, AI and background jobs. Role templates are initial defaults, not security grants.

| Role | Default widgets | Allowed actions (workspace scoped) |
|---|---|---|
| Growth Lead | KPI, forecast, campaign rank, budget donut, decisions, critical tasks | manage campaigns/tasks, goals, scenarios and approve budget/status changes |
| Campaign Manager | assigned campaigns, conversions, CPA, tests, tasks, calendar | edit assigned campaigns/tasks, propose transfers, no direct approval of budget outside authority |
| Data Analyst | dataset quality, funnel, trends, cohorts, forecast, experiment results | import/map authorized datasets, query/compare, save scenarios and propose tasks; no finance approval |
| Finance Manager | cap, spend trend, variance, CPA, commitments, approvals | manage permitted ledger/allocations and approve transfers within cap |
| Operations Lead | confirmed/verified counts, capacity, overdue tasks, readiness | manage operational tasks and permitted capacity plan, propose actions; no unauthorized budget edits |

## Preferences and UX

Persist appearance separately as `themeId` in the same revision-checked, private workspace preference record. Older rows default to Campus Classic. A settings preview lasts until Apply, Cancel, Escape or navigation. A quick selection applies after a successful save. Reset appearance sets Campus Classic while retaining density, widgets and views. See [Dashboard theme system](12-dashboard-themes.md).

Widget registry with allowed metric capabilities, component, role default and min/max size. Persist order and breakpoint positions, sizes, visibility, compact/comfortable density, selected widgets/KPIs, saved filter preset, preferred AI mode, chart type where valid, alert preferences. Add/remove/resize/reorder, keyboard move controls, save/cancel/reset role defaults, responsive layout clamped to screen width. Keep header dataset selector, filters, AI and profile fixed; don't allow removal of essential context. Save changes with revision and handle concurrent edits. Do not store sensitive data in localStorage; local UI cache allowed only if server is authoritative. User preferences private; shared campaign data remains same across authorized roles. On logout clear query cache and chat/session context. On dataset switch hide unavailable widget with explanation, preserve preference for return.

## AI and alerts
Suggested questions adapt to role and supported dataset metrics; AI only queries allowed scope. Mode choice cannot bypass permissions. Approval buttons disabled with explanation for non-authorized roles; server rejects even crafted request. Saved chats, views and pinned insights owner-scoped; insight evidence revision retained, stale badge on data changes. Smart alerts are deterministic rules on supported metrics (budget cap, pacing, deadline, conversion), show threshold/scope and evidence, dedup repeated alert, persist acknowledge state per user. No external notifications by default. No auto-execution.

Acceptance: two profiles persist distinct layouts after reload/login; same dataset metrics reconcile across authorized users; role switch changes defaults not underlying actuals; unauthorized API and AI actions denied; keyboard reorder works; reset only own preferences; profile permissions and dataset access enforced server-side.
