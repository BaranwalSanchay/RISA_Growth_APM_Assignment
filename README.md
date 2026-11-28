# CampusFest Growth Center V2

**RISA Growth APM Assignment · Challenge A: Attendee Growth · Delhi**

CampusFest Growth Center Dashboard helps a festival growth team turn outreach into **verified analysis and insights**. It combines a dated replay of the supplied CampusFest 2025 dataset, an editable eight-week growth plan, campaign and task management, and an embedded AI Chatbot. The strategic question is where to spend ₹300,000 to attract 3,000 visitors in the base case and reach 4,000 in the stretch case.

[Open the live dashboard](https://campusfest-growth-center-dcp0.onrender.com) · [Assignment brief](sources/RISA%20Growth%20APM%20Assignment.pdf) · [Evaluator walkthrough](#evaluator-walkthrough) · [Run locally](#run-locally) · [Test evidence](#verification-and-limitations)

The public demo opens an isolated workspace in a fresh browser. Use the dataset selector to move between **CampusFest 2025** and **Growth plan**. More datasets can be added to be analysed.

![CampusFest dashboard on 20 April 2025, showing key metrics, the attendance trend, and the attendee funnel](docs/images/dashboard-overview.png)

## 1. Growth strategy

### Why Delhi and who to reach

Delhi matches the supplied festival setting and provides a practical route to student groups through campus societies and ambassadors. The University of Delhi lists more than 90 colleges, and Delhi Metro's network gives the event team a way to evaluate venue access across the city. These sources establish the channel opportunity and transport context. The plan's outreach volumes are campaign assumptions. [University of Delhi student welfare](https://dsw.du.ac.in/) · [Delhi Metro network map](https://new.delhimetrorail.com/en/network_map)

| Audience | Why prioritize it | How the plan reaches it |
| --- | --- | --- |
| College students in Delhi and nearby campuses | Societies and ambassadors can recruit groups and give the team a contact at each participating campus. | College partnerships and referral squads run with club-level registration targets. |
| Senior-school students | A structured innovation activity gives schools a reason to participate. Approval, guardian consent and supervision limit the pilot's scale. | Recruit through school coordinators and track aggregate acceptance and consent. |
| Registered students who may miss the event | They have already entered the funnel. A reminder and RSVP workflow can test whether more of them attend. | Compare verified show-up in a randomized holdout. |
| Students outside partner groups | Targeted digital can reach additional pockets of interest and can be capped quickly when cost rises. | Run a limited pilot and review qualified registrations and projected cost per attendee. |

### Target model and assumptions

The plan runs for **eight weeks** with a **₹300,000** marketing cap. The provisional cap of **4,000 unique visitors** assumes two day allocations of 2,000 with distinct visitors, subject to venue occupancy, supervision and admission rules.

| Funnel input or result | Base | Stretch |
| --- | ---: | ---: |
| Reported campaign reach | 800,000 | 900,000 |
| Registrations | 3,500 | 4,500 |
| Registrations ÷ reported reach | 0.44% | 0.50% |
| Verified visitor target | **3,000** | **4,000** |
| Visitor target ÷ registrations | 85.71% | 88.89% |
| Budget at full allocation | ₹300,000 | ₹300,000 |
| Budget ÷ registrations | ₹85.71 | ₹66.67 |
| Budget ÷ visitor target | ₹100.00 | ₹75.00 |

Reported reach can include repeat exposure. The reach ratio measures registrations against that reported volume. The visitor-target ratio is a gross planning yield and equals the required registered show-up rate when the forecast assumes zero walk-ins.

The forecast multiplies projected registrations by the assumed registered show-up rate, adds estimated unique walk-ins, and applies the capacity cap. At the historical 68.75% show-up rate and with zero walk-ins, the base registration volume produces about **2,406 visitors** and the stretch volume produces about **3,094**. That leaves gaps of about **594** and **906** respectively. [Strategy and forecast assumptions](specs/03-strategy-decisions.md) · [Plan inputs](data/strategy-defaults.json)

### Five ranked bets and their decision gates

The prioritization score is **base contribution × confidence ÷ budget in thousands of rupees**. Confidence is a planning input. Higher scores favor bets with greater expected contribution per ₹1,000 after accounting for uncertainty.

| Rank and bet | Budget | Base / stretch contribution | Confidence / score | Timing | Leading indicator and decision |
| --- | ---: | ---: | ---: | --- | --- |
| 1. Referral squads | ₹35,000 | 450 / 600 | 75% / 9.64 | Weeks 3–8 | After 50 eligible invites, scale at ≥20% invite-to-registration and projected CPA ≤₹80. Stop below 10% or above ₹120 CPA. Otherwise change the incentive. |
| 2. Show-up engine | ₹45,000 | 500 / 650 recovered | 70% / 7.78 | Weeks 5–8 | With a mature randomized holdout and at least 50 per arm, scale at ≥10 percentage points of verified show-up lift, change at 5 to <10 points, and stop the paid add-on below 5. Use RSVP as an early signal. |
| 3. College clubs and ambassadors | ₹110,000 | 1,000 / 1,400 | 80% / 7.27 | Weeks 1–8 | After two weeks, scale at ≥25 confirmed registrations per active club, revise at 15 to <25, and pause below 15. |
| 4. School innovation league | ₹45,000 | 450 / 650 | 65% / 6.50 | Weeks 1–7 | After at least five eligible observations, scale at ≥30% acceptance and ≥80% guardian consent with supervision. Pause below 15% acceptance. Stop if consent falls below 60% or the team records that supervision is unavailable. |
| 5. Targeted digital | ₹65,000 | 600 / 700 | 50% / 4.62 | Weeks 2–8 | After 50 qualified registrations, scale at projected CPA ≤₹120 and stop above ₹180. Adjust creative or targeting in between. |

The portfolio assigns ₹300,000 across all five bets. The four acquisition bets contribute a modeled **2,500 base / 3,350 stretch** visitors. The show-up program contributes a further **500 / 650** only if those visitors would otherwise have been absent. A forecast that already includes the expected show-up lift has already counted that recovery.

Prioritize referrals, show-up and campus partnerships. Keep school outreach at pilot scale until consent and supervision are in place. Cap paid digital and consider reallocating up to ₹30,000 when it misses its gate and the receiving bet has evidence, available capacity and budget room. Broad celebrity promotion and outdoor advertising are outside the chosen portfolio because the plan favors channels with measurable registration and attendance outcomes.

The **Experiments & Decision Center** records arm sizes, maturity, lift and guardrails. Missing observations or undersized samples produce **Insufficient evidence**. Hard guardrail breaches take precedence. Historical campaign costs and before/after comparisons are observational. [Experiment policy and constraints](specs/03-strategy-decisions.md) · [Estimation methods](specs/08-analytical-modes.md)

For example, the historical comparison shows **₹273.53** per verified attendee for Paid Social and **₹80.52** for College Partnerships. The what-if model estimates about **131 additional visitors** on a ₹15,000 shift before capacity and other constraints, using ₹15,000 × (1 ÷ recipient CPA − 1 ÷ donor CPA). This assumes the historical averages hold on the next rupee spent. A pilot would test that assumption before the team committed a larger transfer. [Reallocation reconciliation](docs/EVAL_RESULTS.md#original-reconciliation)

## 2. What the product delivers

| Assignment requirement | Where to verify it |
| --- | --- |
| **Measure performance** | Executive Overview, Funnel & Conversion, Marketing & Acquisition, and Attendance & Event Operations show targets, conversions, campaign costs, spend, verified attendance and walk-ins for the selected scope. |
| **Diagnose performance** | Campaign Performance, Audience & Engagement, and AI Insights expose cohort behavior, campaign contribution, funnel losses, registration momentum and supporting source rows. |
| **Support decisions** | Budget & Financial Intelligence, Forecasting & Scenario Intelligence, and Experiments & Decision Center compare scenarios, evaluate allocation constraints and show scale, change or stop gates. |
| **Manage execution** | Growth plan supports campaign and task changes, owners, deadlines, priorities, dependencies, spend and audit records. Changes persist and relevant analytics use the new workspace revision. |
| **Embed a data-grounded AI Chatbot** | Open the top-bar drawer or choose **Ask AI** on a chart. Quantitative responses use current authorized context and tools. Replies show evidence, and proposed writes require explicit confirmation. |

V2 adds upload mapping, immutable dataset versions, compatible comparisons, sandbox forks, saved scenarios, keyboard chart inspection, scoped CSV exports and per-profile layouts and themes. Five demo profiles represent Growth Lead, Campaign Manager, Data Analyst, Finance Manager and Operations Lead. Event Track Analytics appears when the dataset has an explicitly mapped track field and an additive visitor or registration measure. [Requirements traceability](specs/11-acceptance-traceability.md) · [Dashboard metrics contract](specs/13-dashboard-metrics-expansion.md)

### Data, definitions and reconciliation

The supplied synthetic `Attendee Dataset.xlsx` covers **15 January–20 April 2025**, with the event on **12–13 April**. The project preserves the original bytes, all **11 worksheets** and row references. Derived counts remove **26 exact repeated stable IDs**. Conflicting IDs are quarantined. Historical replay uses Asia/Kolkata end-of-day cutoffs and the latest eligible status or target version. The original workbook is stored privately and is excluded from Git. [Source manifest](data/source-manifest.json) · [Workbook sheet map](data/raw/README.md)

| Metric at 20 April 2025 | Result | Calculation or scope |
| --- | ---: | --- |
| Reported reach | 666,297 | Reported campaign activity, which can include repeat exposure. |
| Identified external people | 3,625 | Distinct eligible external person IDs through the cutoff. |
| Registered / confirmed people | 2,800 / 2,500 | Distinct eligible people, with confirmation determined from registration history. |
| Verified visitors | 2,050 | Distinct eligible external people with a verified, admitted check-in. |
| Registered visitors / walk-ins | 1,925 / 125 | Split by whether the verified visitor had a registration by the cutoff. |
| Visitor target attainment | 93.18% | 2,050 ÷ 2,200. The replay ended 150 visitors below the effective goal. |
| Strict registered show-up | 68.75% | 1,925 ÷ 2,800. |
| Gross visitor yield | 73.21% | 2,050 ÷ 2,800, including walk-ins in the numerator. |
| Net spend / effective cap | ₹274,000 / ₹300,000 | Posted marketing spend net of credits through the cutoff, against the effective budget version. |
| Overall CPR / CPA | ₹97.86 / ₹133.66 | Net spend ÷ eligible registrations or verified visitors, respectively. |

Campaign CPR uses the recorded registration source. Campaign CPA uses the first eligible verified check-in's campaign attribution, with an explicit **Unattributed** bucket. A zero denominator or missing required field results in an unavailable metric with a reason. [Metric definitions](specs/02-data-metrics.md) · [Independent historical oracles](evals/historical-oracles.json)

**Historical replay**, **Growth plan**, **uploaded versions** and **sandbox overlays** each have their own data scope. Uploads support XLSX, CSV and flat-table JSON. The app recognizes the supplied attendee schema and proposes mappings for unfamiliar files. Review field meaning, grain, stable IDs, units, time zone and relationships before committing ambiguous mappings. Generic uploads can support typed exploration and approved additive growth aggregates. Identity and admission verification require suitable source fields. [Upload and mapping contract](specs/07-adaptive-data.md) · [Small test fixtures](data/fixtures/README.md) · [Six-workbook test pack](Attendee_Workbook_Test_Pack/README.md)

### How AI Chatbot supports a decision

**Auto** can combine workflows. **Advanced** provides Analyze, Diagnose, Forecast, What-if, Optimize, Experiment and Execute modes, alongside Auto, and lets users choose an estimation method or reply length. Quantitative follow-ups use fresh authorized evidence for the active dataset version, cutoff, filters and revision. The dashboard, chart CSV and chatbot share deterministic metric definitions and scoped chart rows.

The server gives the model typed tools and bounded evidence. Imported text is treated as data, and raw workbooks, private names and credentials stay server-side. A proposed task or allocation change appears as an exact draft. An authorized user can confirm or cancel it. Confirmation checks expiry, permissions, workspace revision and the draft hash before the transaction records the change and its audit entry. [AI runtime specification](specs/06-ai-runtime.md) · [Security and persistence](specs/10-security-persistence.md)

## Evaluator walkthrough

1. **Reconcile the historical dashboard.** Open **CampusFest 2025** at **20 April 2025** and check the 2,050 visitors and ₹274,000 net spend. Compare **14–15 March** for the budget revision and **11–20 April** for event attendance and spend credits. Open a KPI's evidence to see the formula and cutoff.
2. **Investigate a campaign.** In **AI Chatbot**, ask “How do Paid Social and College Partnerships compare on cost per verified attendee?” Follow up with “What assumptions would a ₹15,000 transfer estimate require?” Then ask for the historical guardian-consent rate to check how the chatbot handles a missing field.
3. **Test a changed dataset.** In **Data Workspace & Quality**, upload `data/fixtures/renamed-growth.csv` and review the daily additive mapping in INR and Asia/Kolkata. Check 450 reported registrations, 200 reported visitors and ₹38,000 spend. Use `missing-attendance.csv` to check that attendance and attendee CPA are unavailable while registration cost still works.
4. **Run a forecast.** In **Forecasting & Scenario Intelligence**, use the funnel method with 4,500 registrations, 90% show-up, zero walk-ins and a capacity of 4,000. The unconstrained result is 4,050 and the capacity-adjusted result is 4,000.
5. **Turn a decision into work.** Switch to **Growth plan** as Growth Lead. Preview a ₹15,000 transfer from Targeted digital to College clubs, then cancel and verify the allocations. Preview again, confirm, reload and inspect the updated allocations and audit entry. With a provider available, try drafting the transfer and a linked task through the chatbot. [Full evaluator walkthrough](evals/demo-walkthrough.md)

## Run locally

Install **Node.js 24.11.1 or a compatible 24.x release**, **Python 3.12** and **Git**. Place the unchanged supplied workbook at `data/raw/Attendee Dataset.xlsx`. The repository includes the assignment brief used by source verification.

```powershell
python -m venv .venv
npm.cmd ci
npm.cmd run seed
npm.cmd start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The seed command verifies the source and writes an import report. The app detects the local virtual environment for parsing and uses `.runtime/campusfest.sqlite` by default. On macOS or Linux, use `python3` and `npm`.

### Enable AI Chatbot locally

Copy [`.env.example`](.env.example) to `.env.local`. For Gemini, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`. For automatic fallback, set `AI_PROVIDER=auto`, add the credentials for your selected providers, and optionally set `AI_PROVIDER_ORDER` to control routing. Restart the app after editing the environment file. Analytics, forecasts and manual changes work without an AI provider. [Provider setup, fallback and quotas](docs/DEPLOYMENT.md#quota-aware-provider-routing)

### Architecture, tools and hosting

| Area | Implementation |
| --- | --- |
| Interface | Native browser modules, CSS and SVG charts in [`public/`](public). |
| Application and metrics | Node.js and TypeScript. [`server/analytics.ts`](server/analytics.ts) computes historical metrics, [`server/metric-registry.ts`](server/metric-registry.ts) defines metric contracts, and [`server/decisions.ts`](server/decisions.ts) runs scenarios and gates. |
| Ingestion | The bounded [Python parser](scripts/parse_upload.py) feeds the TypeScript reconciliation and mapping workflow. |
| Persistence and hosting | Local SQLite. The hosted deployment uses Docker on Render's Free web service and Neon PostgreSQL with Realtime revision notifications. [Deployment guide](docs/DEPLOYMENT.md) · [Render Blueprint](render.yaml) |
| AI and verification | Provider adapters call configured models through server-side APIs. The public demo is configured with the OpenRouter free route. Node's test runner, Playwright and axe cover calculations, workflows and accessibility checks. [Dependencies and scripts](package.json) |

The project reuses the supplied workbook as the historical baseline and the assignment brief as the acceptance contract. The growth plan, dashboard, ingestion and approval workflows are implemented in this repository. The release and verification records show how those pieces were checked. [Implementation checkpoints](PLANS.md) · [Evaluation report](docs/EVAL_RESULTS.md)

## Verification and limitations

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
npm.cmd run test:themes
node tests/attendee-pack.mjs
```

Use Chrome, Edge or Playwright Chromium for browser verification. Set `CHROMIUM_PATH` for a custom executable. Browser tests write screenshots under `test-results/`.

| Area | Recorded result |
| --- | --- |
| Build and automated tests | The 28 November 2026 run passed the build and all **52 automated tests**, including source validation, historical replay, upload mapping and approval checks. |
| Browser and appearance | Regression passed at **five viewport sizes**. Core theme cases passed. The optional legacy 5,000-row CSV check was skipped because the fixture was absent. |
| Supplemental workbook suite | Six synthetic attendee workbooks reconciled across **36 dated snapshots**, **252 attributed campaign rows** and **36 unattributed rows**. **66 chatbot prompts** passed with scripted provider transport. |
| Hosted dashboard | Fresh desktop and mobile sessions verified the public dashboard and AI Chatbot entry point. Earlier deployment checks verified hosted PostgreSQL persistence, Realtime refresh and isolated demo reset. |
| Live model | The six-workbook report records **nine of 66** unique prompt/workbook pairs passing live evidence assertions across attempts. Other pairs remain unverified due to quotas, availability and response validation. |

[Detailed results, commands and known limitations](docs/EVAL_RESULTS.md) · [Evaluation cases](evals/README.md)

The strategy estimates depend on assumed reach, conversion, marginal costs and a provisional venue cap. Historical attribution supports comparison and hypothesis generation. Measuring incremental impact requires an appropriate experiment. Uploads have parser and schema limits, and unsupported measures require additional data or mappings. The free hosted service can take time to wake, and model quotas can make chat temporarily unavailable. Execution records are simulated and no messages, payments or other outbound actions are sent.
