# CampusFest Growth Center V2 context

CampusFest Growth Center is the working application for RISA Challenge A. It replays the 2025 attendee workbook in IST, profiles unfamiliar uploads, and supports editable growth plans, scenarios, campaigns, experiments, and tasks. Growth Copilot uses the same analytics as the dashboard and requires explicit confirmation for proposed changes.

## Start here

- [AGENTS.md](AGENTS.md) defines the repository rules for data integrity, authorization, and verification.
- [README.md](README.md) covers setup, configuration, and a walkthrough. On Windows, use Node 24, Python 3.12, the `.venv` virtual environment, and `npm.cmd start`. The default local URL is `http://127.0.0.1:3000`.
- [PLANS.md](PLANS.md) records implementation checkpoints through phase 12. [Deployment](docs/DEPLOYMENT.md) covers runtime configuration and [evaluation results](docs/EVAL_RESULTS.md) records observed results and open checks.

## Where to make changes

| Area | Entry points |
| --- | --- |
| Dashboard shell, charts, and workflows | [public/app.js](public/app.js), [public/views.js](public/views.js), [public/ui.js](public/ui.js), [public/features.js](public/features.js) |
| Server routes and persistence | [server/index.ts](server/index.ts), [server/db.ts](server/db.ts), [server/execution.ts](server/execution.ts), [server/preferences.ts](server/preferences.ts) |
| Replay, uploads, and metrics | [server/analytics.ts](server/analytics.ts), [server/datasets.ts](server/datasets.ts), [server/query.ts](server/query.ts), [scripts/parse_upload.py](scripts/parse_upload.py), [source manifest](data/source-manifest.json) |
| Forecasts, optimization, and Copilot | [server/decisions.ts](server/decisions.ts), [server/ai.ts](server/ai.ts), [server/ai-provider.ts](server/ai-provider.ts) |
| Appearance and chart colors | [theme registry](design/themes/theme-tokens.json), [server/themes.ts](server/themes.ts), [public/appearance.js](public/appearance.js), [public/chart-theme.js](public/chart-theme.js), [theme specification](specs/12-dashboard-themes.md) |

The implemented stack is TypeScript on Node, native browser modules, and SQLite locally with a PostgreSQL storage option. The [architecture specification](specs/05-architecture.md) describes the original design proposal. Use the entry points above to locate the current implementation. Product requirements live in [specs](specs/), implementation phase instructions in [prompts](prompts/), and acceptance cases in [evals](evals/README.md).

## Boundaries to preserve

- Keep source files and historical results immutable. Use stable IDs, reconcile history at the selected IST cutoff, and keep editable plans, upload versions, and sandbox overlays separate.
- Confirm ambiguous schema mappings. Use the deterministic analytics layer for both dashboard and Copilot results. Return unavailable metrics with a reason when coverage or semantics are missing.
- Enforce role and workspace scope on the server. Copilot can draft a change. Applying it requires an authorized user to confirm the exact proposal. Keep raw attendee data and provider secrets out of prompts.
- Theme, density, layouts, and named views are scoped preferences. Theme changes affect presentation only.

## Verification and open checks

Run `npm.cmd run build`, `npm.cmd test`, `npm.cmd run test:browser`, and `npm.cmd run test:themes`. The phase 12 baseline is 30 automated tests, the browser regression suite, and 18 theme cases passing. The theme suite also checked the supplemental 5,000-row CSV when the local `different_datasets/` pack was present. Checked-in fixtures are described in [data/fixtures/README.md](data/fixtures/README.md).

Live provider behavior, hosted PostgreSQL and TLS, and a manual screen-reader pass remain unverified in the evaluation report. [The deployment guide](docs/DEPLOYMENT.md) and [the evaluation report](docs/EVAL_RESULTS.md) have the details needed to reproduce the checks.
