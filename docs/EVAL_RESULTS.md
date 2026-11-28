
# Evaluation results

## AI Chatbot rename

On 28 November 2026, `npm.cmd run build`, all 52 tests in `npm.cmd test`, and `npm.cmd run test:browser` passed. The browser opened the renamed dialog at five viewport sizes and verified the pending status and saved conversation flows with mocked replies. `npm.cmd run test:themes` passed the core theme cases, including the chat chart and proposal in dark and light mode. The supplemental large CSV was absent, so that check was skipped. No live model request was sent for the rename.

## Public Render deployment

On 27 November 2026, the Render CLI reported commit `3ca9c01` live on the Free Docker service. The public HTTPS smoke test checked `/health`, the evaluator gate, secure HTTP-only cookies, the historical replay, the downloaded workbook's exact manifest hash, and denial of access to `/.env.local`. Neon Realtime delivered the committed revision through Render. Reset invalidated the previous demo cookie and restored the historical replay. Chromium in a fresh context opened Executive Overview, displayed the Realtime refresh prompt, and loaded the updated dataset. The hosted Copilot route was configured, but a live request using historical aggregates was blocked by automatic approval review. [Public evaluator](https://campusfest-growth-center-dcp0.onrender.com)

## Neon Postgres and Realtime

On 27 November 2026, `neon deploy` reported that the `production` branch already matched the policy, listed Postgres and Realtime, and pulled seven variables into `.env.local`. The first deploy attempt needed a browser sign-in. `npm.cmd run build`, all 51 tests in `npm.cmd test`, and `npm.cmd run test:browser` passed. `node --env-file=.env.local scripts/seed-hosted.ts` verified and stored all 11 workbook sheets.

`node --env-file=.env.local tests/neon.mjs` started the actual app against Neon, received the initial and committed Realtime revisions, denied anonymous access, kept the separate workspace isolated, and confirmed that a task and session survived a restart. The hosted entry point served the original workbook with its manifest checksum. The first live test expected the pre-activation revision. The final smoke test uses the revision returned by dataset activation.

## Free hosting preparation

On 27 November 2026, `npm.cmd test` passed 51 tests, `npm.cmd run build` passed, and `npm.cmd run test:browser` passed. Startup checks rejected a missing database URL, an HTTP origin, and a missing evaluator code. The seed command rejected a missing database URL. A local HTTP smoke check verified the public landing page and health route, evaluator authentication, secure HTTP-only cookies, unauthenticated workbook denial, authenticated source checksum, and the absence of an environment-file route.

The Docker daemon was unavailable. The Render deploy and PostgreSQL/TLS smoke test are pending authenticated hosting access and a hosted database. The preparation work used no provider credentials.

## Copilot Auto and evidence coverage

On 27 November 2026, `npm.cmd test` passed 51 tests and `npm.cmd run build` passed. Mocked provider transport verified that Auto can combine a diagnosis and a budget scenario without offering a draft tool. A reply that cited a valid evidence ID for the wrong IST cutoff triggered a broader read-only lookup. When the second lookup missed, the reply disclosed the date gap and withheld the out-of-scope figure.

`npm.cmd run test:browser` passed. Copilot opened with Advanced collapsed and Auto selected on a fresh profile. The suite checked reply length after reload, sending, follow-ups, and pinned answers. The desktop Overview axe scan reported zero violations. Copilot captures are in `test-results/copilot-conversation-<width>.png` for 1440, 1024, and 390 pixels.

`npm.cmd run test:themes` passed the available theme checks. Its optional legacy CSV fixture was absent. The attendee-pack browser phase passed across all six workbooks. The first workbook run found that the reply omitted the missing venue and track inputs and that the draft gate rejected an explicit request phrased as “Prepare the approved task.” After both fixes, `node tests/attendee-pack.mjs --phase=dashboard` passed, including cancellation and confirmation, and `node tests/attendee-pack.mjs --phase=chat` passed all 66 scripted questions.

`npm.cmd run eval:provider` reached the local app but stopped on the first chat request with HTTP 502. The execution environment denied outbound provider connections, so real-model response quality remains unverified. Deterministic coverage checks apply to explicit ISO date ranges, recognized campaign and metric names, and supported breakdowns. Other phrasing relies on the model's evidence-gap signal and the server's evidence-ID validation.

## Copilot reply length and automatic fallback

The follow-up routing change passed `npm.cmd run build` and all 49 tests in `npm.cmd test`. Mocked transport verified that OpenAI could answer after Gemini failed, and that Groq could finish using the same evidence when OpenAI was throttled. Gemini used the configured `GEMINI_MODELS` list while `AI_MODEL` held an OpenAI model.

On 27 November 2026, `npm.cmd test` passed all 48 tests. Mocked provider responses verified three ordered Gemini attempts before Groq, cooldown skipping, and an OpenRouter fallback that reused fresh evidence collected through Groq. The tests also verified the Concise and Detailed instructions and isolation between profiles. `npm.cmd run test:browser` passed, including saving Detailed in Copilot and checking it after reload. Provider fallback was verified with mocked responses.

## Sidebar name and group dividers

On 26 November 2026, `npm.cmd run test:browser` verified both dividers at five viewport sizes and reproduced a demo bootstrap response without a display name. The sidebar and Workspace identity both displayed Sanchay Baranwal. In a 1450 × 686 Graphite Pro render, `npm.cmd run test:themes` confirmed the active profile button sat at the viewport bottom, the document had no horizontal overflow, and the open menu passed the WCAG-tagged axe scan. The captures are `test-results/themes/graphite-sidebar-settings.png` and `test-results/themes/graphite-sidebar-profile.png`. The production build and all 48 automated tests passed.

## Sidebar profile menu

On 26 November 2026, `npm.cmd run test:browser` checked the pinned profile control and the menu bounds at five viewport sizes. It verified keyboard opening, Escape and focus return, dismissal on outside click, the Profile and Dashboard layout destinations, and sign-out. Two short viewports used page scrolling to reach the menu. Captures are in `test-results/sidebar-profile-<width>.png` for 1440, 1024, and 390 pixels. The first run found an ambiguous selector for the layout section and its nested editor. The test now targets the section by exact name.

`npm.cmd run test:themes` verified two configured member display names and the role fallback for a member with no display name. The optional legacy CSV check skipped because its fixture is absent. `npm.cmd run build` and all 48 tests from `npm.cmd test` passed.

## Sidebar readability

On 26 November 2026, `npm.cmd run test:browser` verified single-line visible navigation labels and no internal sidebar overflow at 1440 × 900, 1024 × 768, 820 × 900, 390 × 844, and 320 × 740. Keyboard checks covered the mobile menu and tablet group collapse. At 1280 × 440 and 390 × 440, focusing Settings scrolled the page, and selecting it returned the viewport to the top. Sidebar captures are in `test-results/sidebar-<width>.png` for 1440, 1024, 390, and 320 pixels.

`npm.cmd run build`, `npm.cmd run test:browser`, and all 48 tests from `npm.cmd test` passed. The six presets passed `npm.cmd run test:themes`. The optional legacy CSV check skipped because its fixture is absent.

## Executive Overview trend correction

The chart regression checks on 26 November 2026 verified that the original attendance series includes the pre-event, opening-day, and closing-day cutoffs. The six-workbook dashboard run matched those points to each workbook’s independent oracle. The browser suite verified distinct KPI sparkline paths for reported visitors and registrations after activating a mapped upload, alongside the actual dated visitor points. All 48 automated tests and the production build passed.

The theme suite passed the overview and attendance checks across six presets and three viewport widths. The optional legacy 5,000-row CSV check skipped because its fixture is absent.

## Phase 13 dashboard metrics expansion

Verification ran on 26 November 2026 using local SQLite and Chromium. The original workbook and assignment PDF passed their checksum checks. The six attendee workbooks were imported under neutral filenames, and the independent answer keys stayed in the test process.

| Command | Observed result |
| --- | --- |
| `npm.cmd test` | 48 tests passed. The expansion checks reconcile registry and chart evidence, distinct people and admissions, mapped tracks, scoped comparisons, experiment intervals, marginal costs and finalized forecast outcomes. |
| `npm.cmd run build` | TypeScript, browser modules, parser, and immutable source checks passed. |
| `npm.cmd run test:browser` | Existing workflows passed at five viewport widths, including source inspection, mapped data, persisted layouts and tasks, forecast capacity, and proposal cancellation and confirmation. The desktop overview axe scan reported zero violations. |
| `npm.cmd run test:themes` | Six presets passed overview and attendance renders at 1440, 1024 and 390 pixels. The suite captured 36 views and exercised appearance isolation, focus, chart marks and rendered contrast. The legacy 5,000-row CSV check skipped because its input is absent. The six complete workbooks were checked separately. |
| `node tests/attendee-pack.mjs` | Dashboard, browser and scripted Copilot phases passed. The dashboard reconciled 36 IST snapshots, 252 attributed campaign rows and 36 unattributed rows. The browser checked all six workbooks, five profiles and six themes, plus chart switching, columns, expansion, CSV, pinning, track drill-down and saved comparisons. The scripted provider passed 66 workbook prompts and the attached chart matched the rendered hourly admission rows. |
| `node tests/attendee-pack.mjs --live --phase=chat --dataset=1 --question=1` | The guarded synthetic workbook check reached the application but returned HTTP 502 because the configured provider could not be reached. Live model behavior remains unverified. |

The workbook phases write `test-results/attendee-pack/local*.json` and browser captures. The build initially found a Node syntax-check issue in the type-only registry declaration. Exporting the type resolved it. Regression selectors were updated for the renamed navigation, distinct forecasting and finance pages, and charts that now share a page. The source workbooks and oracle expectations were preserved.

## Data Workspace upload and cleanup

The 26 November 2026 follow-up checked the upload and dashboard activation flow in isolated sessions. The importer recognizes complete attendee workbooks and suggests type-compatible field mappings for other supported files. A multi-table JSON fixture confirmed that the application suggested the metrics table after an introductory table, left a competing registration mapping unset, and required a timezone choice. Uploaded dashboard tabs use available observations and show missing metrics as unavailable. Forecast inputs no longer inherit a simulated capacity or budget from Growth plan. The Decisions tab shows observed signals and campaign costs, with experiment records kept in the plan.

The browser exercised a CSV upload through Overview, Funnel & Audience, Campaigns, Budget & Forecast, and Experiments & Decisions. It verified both dismissal and confirmation of the Delete dialog. Confirming deletion of the active upload returned the dashboard to the original replay. Integration tests checked role and workspace authorization, stale revisions, dependent-version protection, saved view and conversation cleanup, shared file retention, and release of the unreferenced upload. The original workbook and assignment hashes passed the build verification.

`npm.cmd test` passed all 45 tests. `npm.cmd run build` and `npm.cmd run test:browser` passed. The attendee-pack dashboard, browser, and scripted chat phases passed again, including 36 snapshot comparisons, each profile and theme across all six workbooks, and all 66 chatbot prompts. Local tests used SQLite. Docker Desktop’s engine was unavailable, so the PostgreSQL deletion path was typechecked without a live database. The Copilot checks used scripted transport for this follow-up.

## Six-workbook attendee test pack

The 26 November 2026 run imported each synthetic workbook with a neutral filename into an isolated local workspace. The dashboard and Copilot used the production HTTP routes, parser, authorization and analytics. The harness read the JSON answer keys in a separate process. The application and provider fixture received neither the keys nor the scenario labels. The test pack is excluded from the production Docker context.

| Command | Coverage and result |
| --- | --- |
| `node tests/attendee-pack.mjs --phase=dashboard` | Passed six imports, all 66 retained sheets, eight stable keys and 12 foreign-key relationships per import. Compared 36 IST snapshots, 252 attributed campaign rows, 36 unattributed rows, funnel and cohort totals, target revisions, spend, credits and costs with the independent answers. |
| `node tests/attendee-pack.mjs --phase=browser` | Uploaded all six workbooks through the browser and checked the funnel, attendance and goal tables, keyboard chart inspection, trend values, campaign drill-down and date filters. Confirmed that optimizer defaults use observed costs and capacity starts blank. Exercised five profiles and six theme presets on each workbook and compared snapshot values across changes. |
| `node tests/attendee-pack.mjs --phase=chat` | All 66 prompts passed their assertions with scripted provider transport. The suite exercised all eight mode selections per workbook. It checked cited metrics, scenario evidence, missing capacity and track data, confirmation boundaries and active dataset provenance. A tool lookup for 20 April was rejected at an active 11 April cutoff. |
| `npm.cmd test` and `npm.cmd run build` | All 43 unit and integration tests passed. TypeScript, browser-module syntax, parser, workbook SHA-256 and assignment PDF SHA-256 checks passed. |
| `npm.cmd run test:browser` and `npm.cmd run test:themes` | Existing Playwright and appearance suites passed, including keyboard, mobile, accessibility, saved preferences and approval checks. The legacy 5,000-row CSV case skipped because that CSV is absent. The current six-workbook browser suite covers this pack separately. |

The dashboard path also passed repeated activation with overlapping source IDs, cross-workspace access denial, immutable XLSX downloads, and profile-scoped conversation titles and pins. The two-step task check used the separate editable Growth plan. Cancel left the plan unchanged. Confirm saved one task with the KPI derived from the attendee diagnosis. The expense revision test added ₹1,234 to one uniquely keyed marketing cell in memory, reimported the result as version two, and verified the revised CPA and trend spend alongside the unchanged parent snapshot.

| Workbook | Observed differences at the final cutoff |
| --- | --- |
| 01 | The identified-to-registered loss was 505. Attendance finished 24 below goal. Student Referrals had the lowest observed visitor CPA at ₹92.90. |
| 02 | Paid Social accounted for 46.98% of net spend and 32.26% of identified people. Its registration conversion was 31.08% and visitor CPA was ₹1,056. College Partnerships converted 81.67% at ₹148.57 per visitor. Net spend exceeded the cap by ₹31,000. |
| 03 | Registrations exceeded the revised goal by 54. The registration-to-attendance stage lost 906 people and attendance fell 522 below goal. Paid Social had the lowest campaign show-up rate at 27.70%. |
| 04 | Student Referrals had the lowest visitor CPA at ₹49.77. College Partnerships had the most verified visitors. Attendance exceeded goal by 227. Average CPA leaves incremental return uncertain. |
| 05 | Pace rose from 6.68 registrations per day over 15 January–14 March to 29.76 per day over 15 March–20 April. The effective registration goal rose from 1,000 to 1,650. |
| 06 | The final snapshot had 1,072 unique visitors and 1,944 eligible admission events. The 280 walk-ins accounted for 26.12% of visitors. Net spend decreased by ₹5,000 between 13 and 20 April while visitor counts held steady. |

**Corrections and reruns.** The generic upload path retained every sheet but mapped one table to the dashboard. The attendee import now recognizes the full schema, validates workbook types and keys, and uses the historical analytics service with workbook-scoped rows and effective targets. The pack’s show-up rate stays unavailable until the event closes. Diagnosis uses the largest observable loss and observes the selected dataset’s dates. Copilot now exposes grouped cutoff comparisons, registration pace, and a fixed-volume show-up sensitivity with no assumed venue capacity. Dataset selection clears the prior conversation from the screen and scopes saved messages, titles and pins to the dataset. Imported forecast inputs no longer inherit a plan capacity. A legacy conflict regression uncovered during the change passed after attendee-specific required key validation was scoped to complete workbook imports.

**Live provider results.** After explicit authorization for synthetic aggregates, `node tests/attendee-pack.mjs --live` attempted all 66 prompts. Two passed initially. One returned a misleading show-up explanation, one timed out, and 62 encountered provider quota or cooldown responses. A first targeted rerun corrected the explanation and omitted the identified-to-registration rate from its citations. The next rerun passed with all three numeric measures in the evidence and a correct explanation.

Two paced runs of `node tests/attendee-pack.mjs --live --phase=chat --question=7 --pause=15000` had three and five grounded successes, respectively. A final single-workbook retry passed the remaining workbook 02 case after the diagnosis routing change. At least one live response per workbook identified the correct largest loss. Workbook 03 was the only case where the registration-to-attendance loss was larger. The first workbook 02 response offered one action where the prompt asked for two. The workbook 06 response referred to identified people as leads without explaining that this cohort included walk-ins. Evidence contained the exact measured counts when prose rounded them. Across all live runs, nine of the 66 unique prompt and workbook pairs passed the evidence assertions. The other live cases remain unverified due to quota, provider availability and response validation failures.

Scripted transport verifies tool routing, computation, evidence and write protection. Raw test results and browser captures are under `test-results/attendee-pack/`. The initial live results are in `live.json`, the funnel rerun in `live-chat-2-2.json`, the paced diagnosis runs in `live-chat-7-first.json` and `live-chat-7.json`, and the final diagnosis retry in `live-chat-2-7.json`.

Verified locally on Windows with Node 24.11.1, Python 3.12 in `.venv`, SQLite, Playwright Chromium, and axe. The dated oracles and fixtures were kept intact.

## Commands and results

| Command | Outcome |
| --- | --- |
| `npm.cmd run seed` | Original workbook and assignment SHA-256 matched. All 11 workbook sheets parsed. Identified 26 exact repeated stable IDs and zero original rows in quarantine. |
| `npm.cmd run build` | Strict TypeScript, Node syntax checks for server and browser source, and original file checks passed. The app runs TypeScript directly on Node. |
| `npm.cmd test` | All 39 automated tests passed, including multi-provider routing, quota resets, field discovery, request budgeting, approval mechanics, canonical theme CSS and token contrast. |
| `npm.cmd run test:browser` | Passed at 1440×900, 1024×768, 820×900, 390×844 and 320×740. The suite covers chart inspection, drag and keyboard layout ordering, widget add/remove, stable campaign colors, scatter filtering, uploaded campaign date bounds, calculator inputs and resets, forecasts, task reload, and isolated approvals. |
| Desktop axe scan in the browser suite | Zero reported violations on Overview under WCAG 2A, 2AA, 2.1A and 2.1AA tags. Other routes and assistive technologies require additional manual verification. |
| `npm.cmd run test:themes` | TH01–TH18 passed with the supplemental fixture present. Chromium captured and checked all six presets at 1,440 × 900, 1,024 × 768 and 390 × 844. |
| `npm.cmd run eval:provider` | Full live-provider journey pending. The synthetic Gemini smoke test below exercised the live adapter. Mocked transport tests exercise both adapters, evidence and approval mechanics. |
| Docker Compose configuration validation | `docker compose --env-file .env.example config --quiet` succeeded with a local test password in the process environment. Docker reported inability to read the user's global Docker configuration. |
| PostgreSQL container and hosted fresh-browser demo | Skipped. Docker Desktop's daemon was unavailable, and no managed database or deployment credentials were present. |

Browser screenshots were generated locally under `test-results/`. The dashboard captures are named `dashboard-<width>.png`. Tooltip captures are `chart-tooltip-1440.png` and `chart-tooltip-390.png`. The suite also captures `settings-390.png` and `forecast-1440.png`.

## Copilot conversation update

- `npm.cmd run build` and `npm.cmd test` passed. All 39 automated tests passed after correcting a new assertion to compare the JSON shape returned by the API. Mocked Gemini transport received the preceding exchange for a follow-up and used fresh attendance evidence for the earlier cutoff.
- `npm.cmd run test:browser` passed after the conversation picker received an explicit accessible label. The mobile test verifies the pending question, scrolling with the composer in view, same-thread follow-ups, draft recovery after a failed reply, new chats and saved history after reload. It uses mocked replies and captures `test-results/copilot-conversation-390.png`.
- `npm.cmd run test:themes` passed all 18 cases, including the Copilot chart, proposal, and axe checks in light and dark themes.
- No live provider request was sent for this update.

## Copilot interaction refinements

- `npm.cmd run build` and `npm.cmd test` passed. The 39 automated tests include rename persistence with older workspace records, profile isolation, deduplicated pins, thread filtering and unpinning after a reply leaves the transcript. The first test run used a promise assertion for synchronous input validation. The corrected assertion passed on rerun.
- `npm.cmd run test:browser` verified the send animation and reduced-motion preference, the four-second reply status, expanding input without internal scrolling, and rename and pin behavior across reload. The browser used mocked replies and inspected the same conversation at 390, 1024 and 1440 pixels. Captures are in `test-results/copilot-conversation-<width>.png`.
- `npm.cmd run test:themes` covered the Copilot chart, pending proposal and accessibility scans in light and dark themes. No live provider request was sent for these refinements.

## Responsive pinned insights

- `npm.cmd run build`, `npm.cmd run test:browser`, and `npm.cmd run test:themes` passed. The browser test expanded two pins at 320, 390, and 1440 pixels, checked wrapping and composer visibility, and used the keyboard to reach the lower pin in a 580-pixel-tall viewport. Both viewing and unpinning were verified. Screenshots are in `test-results/copilot-pins-<width>.png`.

## Long conversation names

- The browser regression verified that hovering the picker and focusing a saved conversation bring the end of a long name into view. It also verified text wrapping with reduced motion, closing the menu with Escape, switching threads, and retaining the saved name after reload.

## Registration savings follow-up

- A read-only check of the saved thread showed that the unavailable answer cited only historical budget headroom. The shared analytics snapshot for April 20, 2025 returned campaign-level costs and registration counts, including 350 registrations at ₹54.29 each for Student Referrals. At 2,800 registrations and ₹95 per registration, modeled spend is ₹266,000 and modeled savings are ₹8,000.
- `npm.cmd run build` and `npm.cmd test` passed. The 41-test suite replayed the follow-up with mocked Gemini transport and verified a fresh campaign lookup, access to the earlier hypothetical assumption, deterministic savings evidence, and no proposal. No live provider request was sent.

## Shared Copilot data access

- `npm.cmd run build` and `npm.cmd test` passed. All 43 tests passed. Initial checks caught an unguarded cohort property on nonhistorical snapshots and an OpenAI fixture missing its model setting. Both were corrected before rerun.
- Mocked Gemini verified that answer synthesis could reopen access to historical cohort data after retrieving only an overall rate. Mocked OpenAI verified that a missing metric key led to discovery of the uploaded `Units (Sold)` column and the correct aggregate of 18. Rejected private-field lookups did not produce a saved answer. Tests used local data and no live provider requests.

## Automatic Gemini routing


- The live API returned HTTP 503 `UNAVAILABLE` for a synthetic tool-calling request to Gemini 3.8 Flash. With the updated adapter, Gemini 3.5 Flash-Lite completed the synthetic function call and returned a structured answer. Gemini 3.8 Flash returned another HTTP 503 in the structured answer stage. Gemini 3.6 Flash exceeded the smoke-test deadline.
- Mocked chat tests checked that the router switched once on quota or availability errors, kept provider signatures out of cross-model requests, retained deterministic evidence, and stopped on invalid credentials. The full live evaluation using festival data was blocked by the approval review for outbound dataset transfer.
- Targeted Playwright checks at 1440, 820, and 320 pixels verified automatic routing in the composer, a request without a model override, and the answering model on a mocked reply. Captures are in `test-results/copilot-auto-<width>.png`.
- A mocked attendance lookup used 5,949 serialized request bytes across tool selection and the structured answer, down from 9,115. Its follow-up used 6,291 bytes across both requests, down from 9,387. These are wire sizes. Actual input token counts come from Gemini response metadata when `GEMINI_LOG_USAGE=1`.
- The request budget tests rejected an oversized UTF-8 payload before transmission and used evidence-only synthesis when a signed continuation exceeded the cap. Tests also checked that undeclared actions could not execute and that request logging excluded prompt text and keys.

## Multi-provider routing

- Mocked API tests verified the Groq, Mistral, Cloudflare Workers AI and OpenRouter transports, Groq quota reset windows, and the estimates for Workers AI and OpenRouter. Simulated throttling moved a question from Gemini to Groq. A subsequent question used OpenRouter based on observed headroom and fell back for answer synthesis without rerunning tools.
- Mocked Playwright chat replies verified the automatic routing label and provider/model on the answer at 1440, 820 and 320 pixels. Captures are in `test-results/copilot-routing-<width>.png`.
- The four new providers were not tested with live requests. Their credentials were absent from `.env.local`.

## Dashboard appearance

| Cases | Observed result |
| --- | --- |
| TH01–TH03 | A fresh demo used Campus Classic. All six quick selections preserved the analytics snapshot and widget inventory. Settings preview changed the live dashboard and Cancel restored the saved theme. |
| TH04–TH06 | The saved theme appeared in served HTML and survived reload and sign-out/sign-in. Two configured accounts saw the same workspace metrics and kept different themes. A separate workspace account retained its own theme. The existing account model assigns one workspace per member, so the test changed workspaces through authorized sign-ins. |
| TH07–TH10 | System followed emulated light and dark preference changes. A named preset remained selected across OS changes. Reset preserved preferences other than theme and the preference revision, as well as the analytics snapshot and plan. A stale save restored the authoritative theme and successfully retried. The API rejected CSS-like input and the normalization check covered obsolete IDs. |
| TH11–TH13 | Selecting a campaign retained its palette slot in the bar and scatter charts. Actuals, targets and forecasts used solid, dotted and dashed lines with visible legends. The budget ring used text labels and the ninth category used a distinct mark. A mocked Copilot response rendered a chart, data table and a real server-created pending proposal in dark and light modes. The proposal and plan were unchanged by switching themes. |
| TH14–TH16 | Verified dark controls, tooltip, evidence dialog, loading, error, retry, disabled and focus states. Keyboard tests covered opening, radio navigation, Escape and focus return. Reviewed all 18 dashboard screenshots and inspected dark detail states. The review corrected browser-default dialog and task card backgrounds. |
| TH17 | The 144 reference contrast pairs cleared their thresholds. The browser measured chart strokes and focus indicators at or above 3:1. WCAG-tagged axe scans reported zero violations on all six desktop dashboards, both dark quick switchers, the dark dialog and execution board, and light and dark Copilot. Print used the light palette. Screen reader behavior was checked through browser roles and accessible names. A physical assistive technology pass remains unverified. |
| TH18 | Original tests and browser regression passed. The 5,000-row `27_large_campaign_daily.csv` supplemental import retained 97,500 reported registrations, 47,500 reported visitors, and ₹5,313,750 spend, alongside identical evidence and scope, after a theme change. |

The theme suite writes `test-results/themes/contact-sheet.png`, individual `overview-<theme>-<width>.png` captures, and detail screenshots for Appearance, the dark picker, tooltip, dialog, loading, error, forecast and Copilot. The supplemental check runs when `different_datasets/datasets/27_large_campaign_daily.csv` is present and reports a skip if the fixture is absent.

## Original reconciliation

| Date, IST | External people | Registered | Confirmed | Verified visitors | Walk-ins | Net spend | Budget cap |
| --- | ---:| ---:| ---:| ---:| ---:| ---:| ---:|
| 14 Mar 2025 | 2,329 | 1,506 | 1,255 | 0 | 0 | ₹189,575 | ₹240,000 |
| 15 Mar 2025 | 2,393 | 1,562 | 1,279 | 0 | 0 | ₹189,575 | ₹300,000 |
| 11 Apr 2025 | 3,500 | 2,800 | 2,500 | 0 | 0 | ₹276,500 | ₹300,000 |
| 12 Apr 2025 | 3,580 | 2,800 | 2,500 | 1,430 | 80 | ₹276,500 | ₹300,000 |
| 20 Apr 2025 | 3,625 | 2,800 | 2,500 | 2,050 | 125 | ₹274,000 | ₹300,000 |

Final strict show-up was 1,925 ÷ 2,800 = 68.75%. Gross yield was 2,050 ÷ 2,800 = 73.21%. Paid Social CPA was ₹273.53 and College Partnerships CPA was ₹80.52. The historical-cost reallocation models 131.45 additional visitors at ₹15,000 and 87.63 at ₹10,000 before other constraints. These are projections using a conditional efficiency proxy. For E28, an independent Python aggregation over the complete parsed source found ₹16,300 ÷ 170 for Creator Partners and ₹4,200 ÷ 81 for Organic Search after 15 March.

## Original E cases

| Cases | Observed status |
| --- | --- |
| E01–E08 | Passed original source hashes, all sheets, duplicate counts, all five dated snapshots, inclusion and attribution checks, denominator cases and channel costs. |
| E09–E10 | Deterministic transfer arithmetic passed at both amounts. The real dialogue and follow-up are pending provider configuration. |
| E11–E13 | Missing guardian consent, aggregate reach semantics, and observational diagnosis verified at the tool boundary. Real-model phrasing remains pending. |
| E14–E15 | Sandbox spend updated safely, and eligible admission mutation, deduplication and strict show-up passed on the adversarial fixture. |
| E16–E18 | Exact draft, no pre-confirm changes, cancellation, atomic transfer and task, stale/hash rejection and concurrent confirm passed. Draft creation also exercised with mocked provider transport. |
| E19–E21 | Coverage, null denominators, immature and breached gates, threshold boundary and capacity scenarios passed. |
| E22 | Mocked provider transport verified the earlier replay and fresh evidence. Late reply was rejected after activation changed. |
| E23–E24 | Imported instruction column remained restricted, arbitrary query operators and cross-origin writes were denied, and unavailable provider state was explicit. |
| E25–E26 | Task and goal writes, reload and server restart, role isolation, responsive layout and keyboard chart data passed. |
| E27 | Fresh browser entry and isolated reset passed locally and against the public Render deployment. |
| E28 | Scoped CPR tool output matched the independent aggregation. The real natural-language query is pending provider configuration. |

## Adaptive V cases

| Cases | Observed status |
| --- | --- |
| V01–V08 | Renamed, incomplete and generic fixture results passed. Overlay edits, idempotent reimport, immutable new versions, archive/restore and ambiguous units were checked. |
| V09–V11 | Approved many-to-one join worked. Unapproved joins and fan-out were blocked. Compatible version deltas and incompatible definition separation passed. |
| V12–V14 | Mocked transport verified in-flight scope change. Typed mode routing and imported-text containment passed. Live model behavior is pending. |
| V15–V20 | Largest historical loss, historical baseline, capacity what-if, marginal proxy, infeasible commitments and arm/gate arithmetic passed. |
| V21–V23 | Draft/cancel/confirm, missing inputs and safe chart evidence checks passed. A real model generating the chart and draft is pending. |
| V24–V29 | Role preferences and ownership, permissions, keyboard layout, unavailable widgets, stale insight evidence and private alert acknowledgement passed. |
| V30–V32 | File errors and decompression limits, offline Copilot, fresh isolated browser sessions and reset passed. |
| V33 | Skipped. Needs a live configured provider. The runnable journey is `npm.cmd run eval:provider`. |
| V34 | Explicit run-rate windows, top-down and bottom-up formulas, overlap/recovery and event-close limits passed. |

## Release limitations

- XLSX, CSV and flat-table JSON imports support generic typed exploration and confirmed additive growth aggregates. The original replay has a dedicated verified person-level schema. Other uploads require modeled identity and attendance semantics before unique-person verification can be supported.
- Uploads have bounded size, worksheet count, columns, rows and parser time. Recognized timezone mappings are Asia/Kolkata and UTC. Broad semantic mapping, cumulative snapshot normalization and many-to-many joins require extensions.
- Historical cohorts are observational. Confidence intervals require independently randomized mature plan experiments with recorded arms. Spend redistribution uses explicit response assumptions and provisional capacity.
- The default container deployment uses a single instance. Public hosting, live PostgreSQL/TLS operation and model reliability are unverified in this environment.
