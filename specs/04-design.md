# Modern dashboard visual and interaction system (V2)
Build a light, business-formal analytics SaaS. Polished, dense but breathable, not a festival landing page. Use Inter or Manrope, tabular numbers, Lucide icons, 8px spacing, 10–12px radius, subtle shadow and borders. Color tokens: navy #142D4E, canvas #F5F7FB, white #FFFFFF, text #132C3D, muted #587084, intelligence blue #4361EE, teal #0D9488, success #16A34A, warning #D97706, critical #DC2626, forecast purple #8B5CF6. Prefer contrast-safe dark variants for text. Neutral slate for historical baselines. Use text/icons with colors, no color-only status. Categorical colors stay consistent across all charts; actual solid, forecast dashed, target dotted. Avoid gratuitous gradients and animated charts.

## Layout
Desktop 1440: 232px collapsible sidebar, 64px sticky topbar (workspace, dataset/version, as-of/interval, filters, profile, AI). 12-column main grid. KPI cards first; row 2 trend (7 cols) and funnel (5); row 3 donut + campaign efficiency bar + alerts; row 4 sortable campaign table and decision queue; optional forecast/experiment/task cards by role. Copilot right drawer 380–440px with responsive resize/expand; don't squeeze charts below useful width. Tablet collapses sidebar; mobile cards stack, tables scroll inside card, full-screen AI, filter drawer. Empty/partial/loading/error states with explanations and retry. Context breadcrumbs and last updated/revision on every page. Use actual chart data, not screenshots or stock graphs.

## Navigation and visualization inventory
| Screen | Required components | Interactions |
|---|---|---|
| Overview | KPI tiles + sparklines; actual vs goal line; person funnel; budget donut; leaderboard; top risks/actions | date/dataset filters, click card to drill, comparison toggles |
| Funnel & Audience | anonymous activity counts separate; identified funnel with walk-in branch; stacked registration status; conversion table; cohort heatmap when mapped | campaign, audience, cohort, status, date; show denominator/coverage |
| Campaigns | sortable/filterable data table, CPA horizontal bar, spend-vs-visitors scatter, trend/target detail | create/edit/assign/pause, select row, inspect source, related tasks |
| Experiments & Decisions | treatment/control grouped bars, lift & sample sizes, prioritization matrix, gate cards, decision log | define hypothesis, enter arms, review thresholds, approve next action |
| Budget & Forecast | allocation donut, net spend line, target vs actual bars, waterfall bridge, scenario forecast bands if justified, sensitivity line | edit allocation/assumptions, preview transfer, save/compare scenarios, capacity alert |
| Execution | Kanban, task table, calendar/timeline (Gantt-like), overdue/owner summary | drag status with keyboard alternative, task CRUD, dependency and owner filters |
| Data Workspace | dataset cards and version/status, upload preview table, type/null/duplicate profiling bars, mapping editor, relationship diagram, import report | upload, map/validate, activate, fork, compare, inspect source, export |
| Profile & Settings | avatar/role, layout editor, widget library, saved filters, density, mode defaults, permissions | add/remove/reorder/resize cards, save/reset, per-user preferences |

## Chart rules
All chart series from shared service; labelled units, dates, denominators and scope; tooltip and drilldown to authorized source aggregates, accessible table equivalent, export where safe. Pie/donut only for nonnegative additive categories; credits shown in ledger/waterfall instead of negative slices. Missing values are gaps not zero. Limit crowded categories with explicit Other, never merge unknown with zero. Use meaningful axis and consistent scaling; no truncated bar baseline. For unfamiliar dataset only render charts justified by field types/mappings. Chart cards feature title, caption, source/definition popover, options and fullscreen. Chart click updates compatible filter; clear chip resets.

## Personalization
Use keyboard-accessible grid layout (drag/drop plus move buttons), responsive breakpoint positions and min dimensions. Persist per user/workspace; role templates in spec 09. Mandatory context controls remain fixed. Hide incompatible widgets with explanation rather than blank charts. Support compact/comfortable, save named views, reset with confirmation. Dark mode optional if all components pass contrast.

## Copilot
Global toggle, dataset and scope chips, selectable eight modes, estimation method/scenario selectors when relevant, saved threads, suggested prompts based on capability, multiline composer, visible progress/error, evidence-linked answer cards, safe generated charts, comparison table, proposed action diff with confirm/cancel, stale/permission/conflict handling, pin insight. Mode changes affect tools, not only tone. Chat remains accessible on every route.

## Visual acceptance
Inspect screenshots and actual UI at 1440×900, 1024×768, 390×844; test keyboard, focus, contrast, touch, overflow, chart alternatives, tooltip readability, data refresh, missing schema states and all profile templates. No placeholder buttons, duplicate cards or hardcoded chart series. Record real screenshots and limitations.
