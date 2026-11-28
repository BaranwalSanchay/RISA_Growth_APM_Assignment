# CampusFest Growth Center V2

CampusFest Growth Center is an attendee-growth analytics and planning application built for [RISA Growth APM Challenge A](sources/RISA%20Growth%20APM%20Assignment.pdf). It lets a growth team replay a campus event, identify funnel losses, compare budget and attendance scenarios, and turn decisions into tracked campaigns and tasks.

[Run locally](#run-locally) · [Dataset](#dataset) · [Try the application](#try-the-application) · [Evaluation results](docs/EVAL_RESULTS.md) · [Contributor context](CONTEXT.md)

![CampusFest dashboard on 20 April 2025, showing key metrics, the attendance trend, and the attendee funnel](docs/images/dashboard-overview.png)

## What you can do

| Workflow | Capability |
| --- | --- |
| Analyze growth | Replay dated targets, registrations, attendance, and spend. Filter by campaign and date, inspect KPI evidence, and explore trends, funnels, cohorts, and campaign cost charts with keyboard and pointer controls. |
| Explore new datasets | Upload XLSX, CSV, or flat-table JSON in Data Workspace. Review detected attendee workbooks or suggested mappings, then commit to refresh the dashboard. Explore unfamiliar data with bounded queries and compare versions with compatible definitions. Authorized users can archive or permanently delete uploaded versions. |
| Plan and prioritize | Model attendance and capacity, compare base and stretch scenarios, test budget transfers and allocation constraints, and inspect experiment decisions against sample and guardrail thresholds. |
| Manage execution | Track campaigns, tasks, goals, posted spend, and decisions in an editable growth plan. Authorized changes persist with an audit trail. |
| Use AI Chatbot | Ask questions and follow-ups in Auto, rename saved conversations, and pin answers for quick access. Open Advanced to choose a mode or estimate method. Replies show their approach and scoped evidence. Proposed changes require an authorized user to review and confirm them. |
| Personalize the workspace | Save widget order, density, named views, and appearance per profile and workspace. Choose from six themes or follow the device with System appearance. |

## Dataset

`Attendee Dataset.xlsx` is the original synthetic Challenge A workbook for CampusFest 2025 in Delhi. It covers **15 January to 20 April 2025** and includes a two-day April event. The app retains the original workbook, all **11 worksheets**, and source row references. Import reconciliation removes **26 exact repeated stable IDs** from derived counts. The private workbook is excluded from Git. [Source manifest](data/source-manifest.json) · [Workbook notes](data/raw/README.md)

| Worksheet group | What it supports |
| --- | --- |
| Read me, Field guide | Workbook guidance and field definitions. |
| Event, Targets | Event scope and dated attendance, registration, and budget targets. |
| Campaigns, Daily Marketing | Campaign dimensions and daily marketing performance, including net posted spend. |
| People, Interest and Engagement | Stable identities and engagement activity used to understand the acquisition funnel. |
| Registrations, Registration History, Check-ins | Eligibility and registration states at the selected IST cutoff, verified attendance, and walk-ins. |

### Historical replay on 20 April 2025

| Metric | Result |
| --- | ---: |
| Identified external people | 3,625 |
| Registered people | 2,800 |
| Confirmed people | 2,500 |
| Verified visitors | 2,050 |
| Registered visitors who attended / walk-ins | 1,925 / 125 |
| Strict registered show-up | 68.75% |
| Net marketing spend / budget cap | ₹274,000 / ₹300,000 |

Strict show-up uses the registered cohort as its denominator. Gross yield includes walk-ins and was 73.21%. Campaign cost per registration and cost per verified attendee use their respective attribution rules. Imported aggregate attendance is treated as reported attendance, and metrics with insufficient coverage show as unavailable. [Metric definitions](specs/02-data-metrics.md) · [Dated reconciliation](docs/EVAL_RESULTS.md#original-reconciliation)

## Run locally

Install **Node.js 24.11.1 or a compatible 24.x release**, **Python 3.12**, and Git. Place the unchanged workbook at `data/raw/Attendee Dataset.xlsx` and keep the supplied assignment PDF at `sources/RISA Growth APM Assignment.pdf` for source verification.

```powershell
python -m venv .venv
npm.cmd ci
npm.cmd run seed
npm.cmd start
```

Open [the local dashboard](http://127.0.0.1:3000). A fresh browser starts an isolated demo workspace. SQLite stores local state in `.runtime/campusfest.sqlite`. On macOS or Linux, use `python3` and `npm`. The app detects the repository’s virtual environment when launching the parser.

### Configure AI Chatbot and quota-aware routing

Copy [`.env.example`](.env.example) to `.env.local` if you haven't already. To use Gemini alone, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`. Gemini starts simple questions on Flash-Lite and more involved questions on Flash. Set `GEMINI_LOG_USAGE=1` to log Gemini's reported token counts.

For automatic fallback, set `AI_PROVIDER=auto` and add credentials for the providers you want to use. For example, keep `GEMINI_API_KEY`, add `GROQ_API_KEY`, and set `AI_PROVIDER_ORDER=gemini,groq`. Restart the app after updating `.env.local`. The default order is Gemini, Groq, Cloudflare Workers AI, and OpenRouter. The router follows the configured order and skips routes in cooldown or with exhausted quota. Gemini tries each distinct entry in `GEMINI_MODELS` in order, using the built-in list when the setting is blank.

| Provider | What AI Chatbot can check |
| --- | --- |
| Gemini | Throttling responses and retry windows. |
| Groq | Remaining daily requests and per-minute tokens reported by the API. |
| Cloudflare Workers AI | Local estimate of Neurons used by the default model. Set both `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. |
| OpenRouter | Local count of free-model requests. Set `OPENROUTER_API_KEY`. The dollar balance is separate from the free request allowance. |

Local estimates reset when the app restarts and cover only this server's usage. When a provider hits a limit or becomes unavailable, AI Chatbot can switch providers. If it has already gathered evidence, it can reuse that evidence to finish the answer without rerunning the tools. The provider and model appear for four seconds after the reply and remain available under **Reply details**.

Start with **Auto**. A question can combine workflows, such as diagnosing a drop and previewing a budget transfer. AI Chatbot can retry a missed lookup and flags answers with partial or unavailable evidence. Open an evidence card to inspect its calculation, source, and scope.

Choose **Concise** or **Detailed** under **Advanced** in AI Chatbot. Detailed replies explain the calculation, evidence, and material assumptions when relevant. The app saves the choice per profile and workspace. Use **Pin insight** to keep an answer in **Pinned insights** at the top of its conversation and in **Profile & Settings**. Open a pinned answer to read its text and evidence, or unpin it to remove it from both places.

OpenAI and Mistral are opt-in providers. To add OpenAI to automatic fallback, include `openai` in `AI_PROVIDER_ORDER` and set `OPENAI_API_KEY` and `AI_MODEL` to your OpenAI credentials and model name. Dashboard analytics, forecasting, and manual execution work without provider credentials. [Provider settings and quota details](docs/DEPLOYMENT.md#quota-aware-provider-routing)

## Try the application

1. **Replay the event.** Compare **14 March** with **15 March** for the budget-cap revision. Then compare **11 April** with **20 April** for verified attendance and late spend credits. Hover, tap, or use Tab and the arrow keys to inspect a chart point.
2. **Upload an unfamiliar dataset.** In **Data Workspace**, import `data/fixtures/renamed-growth.csv` as daily additive reporting in INR and Asia/Kolkata. Expect 450 reported registrations, 200 reported visitors, and ₹38,000 spend. Then try the missing-attendance or generic inventory fixture. [Fixture guide](data/fixtures/README.md)
3. **Run a scenario.** In **Budget & Forecast**, enter 4,500 registrations, 90% expected registered show-up, zero walk-ins, and a capacity of 4,000. The projected attendance is 4,050 before the cap and 4,000 after it. [Planning assumptions and experiment gates](specs/03-strategy-decisions.md)
4. **Track a decision.** Switch to **Growth plan**, preview a ₹15,000 transfer from Targeted digital to College clubs, and review the exact changes before confirming as Growth Lead. Inspect the audit log after refreshing. With a provider configured, try the same workflow through AI Chatbot. [Evaluator walkthrough](evals/demo-walkthrough.md)
5. **Customize the dashboard.** Open the profile button at the bottom of the sidebar and choose **Dashboard layout**. Drag widgets or use the Move buttons, then save the layout. Use the palette button for a quick theme switch, or choose **Settings** in the profile menu to preview and apply a theme.

If you have the optional `different_datasets/` pack, upload files from its `datasets/` folder. Keep its question sets and answer keys separate. The theme evaluation uses its 5,000-row campaign CSV when available.

## Engineering and verification

The application uses a Node.js and TypeScript server, native browser modules, SVG charts, a bounded Python parser, and SQLite or PostgreSQL for persistence. The dashboard and AI Chatbot share deterministic analytics. Historical data remains read-only. Plans, upload versions, and sandbox edits have separate scopes. [Code map and project constraints](CONTEXT.md)

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
npm.cmd run test:themes
```

Browser tests use Chrome, Edge, or Playwright Chromium. Set `CHROMIUM_PATH` for a custom executable. Tests write screenshots under `test-results/`. The documented baseline includes **39 automated tests**, browser regression at **five viewport sizes**, and **18 theme cases**. Live-provider and hosted PostgreSQL checks remain open in the evaluation report. [Actual results and limitations](docs/EVAL_RESULTS.md) · [Implementation checkpoints](PLANS.md)
## Dashboard modules

Collapsible navigation separates growth analytics, planning and operations, and workspace tools. Use the common date and campaign filters to investigate a metric. Event Track Analytics appears when an upload has an explicitly mapped event-track field and an additive visitor or registration measure. Budget & Financial Intelligence contains allocation tools. Forecasting & Scenario Intelligence contains estimation and saved scenarios.

Chart controls open source evidence, expand a visualization, export scoped CSV rows, and attach the chart to AI Chatbot. Save chart view to keep table columns, sorting and format for the active dataset version. Pin widget adds it to Executive Overview through the existing layout. Save comparisons in Data Workspace & Quality.

- [Phase 13 metrics and interaction contract](specs/13-dashboard-metrics-expansion.md)
- [Repository file index](FILE_INDEX.md)
- [Evaluation results](docs/EVAL_RESULTS.md)
