
# Evaluation results

Verified locally on Windows with Node 24.11.1, Python 3.12 in `.venv`, SQLite, Playwright Chromium, and axe. The dated oracles and fixtures were kept intact.

## Commands and results

| Command | Outcome |
| --- | --- |
| `npm.cmd run seed` | Original workbook and assignment SHA-256 matched. All 11 workbook sheets parsed. Identified 26 exact repeated stable IDs and zero original rows in quarantine. |
| `npm.cmd run build` | Strict TypeScript, Node syntax checks for server and browser source, and original file checks passed. The app runs TypeScript directly on Node. |
| `npm.cmd test` | All 30 automated tests passed, including provider transport, approval mechanics, canonical theme CSS and token contrast. |
| `npm.cmd run test:browser` | Passed at 1440×900, 1024×768, 820×900, 390×844 and 320×740. The suite covers chart inspection, drag and keyboard layout ordering, widget add/remove, stable campaign colors, scatter filtering, uploaded campaign date bounds, calculator inputs and resets, forecasts, task reload, and isolated approvals. |
| Desktop axe scan in the browser suite | Zero reported violations on Overview under WCAG 2A, 2AA, 2.1A and 2.1AA tags. Other routes and assistive technologies require additional manual verification. |
| `npm.cmd run test:themes` | TH01–TH18 passed with the supplemental fixture present. Chromium captured and checked all six presets at 1,440 × 900, 1,024 × 768 and 390 × 844. |
| `npm.cmd run eval:provider` | Explicit skip. This environment has no configured Gemini or OpenAI credentials. Mocked transport tests exercise the two adapters, evidence and approval mechanics separately. |
| Docker Compose configuration validation | `docker compose --env-file .env.example config --quiet` succeeded with a local test password in the process environment. Docker reported inability to read the user's global Docker configuration. |
| PostgreSQL container and hosted fresh-browser demo | Skipped. Docker Desktop's daemon was unavailable, and no managed database or deployment credentials were present. |

Browser screenshots were generated locally under `test-results/`. The dashboard captures are named `dashboard-<width>.png`. Tooltip captures are `chart-tooltip-1440.png` and `chart-tooltip-390.png`. The suite also captures `settings-390.png` and `forecast-1440.png`.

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
| E27 | Fresh browser and isolated reset passed locally. The public URL portion is pending hosting access. |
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
- Cohort charts exist for original registration cohorts. Statistical confidence intervals and causal attribution are outside the implemented methods. Spend redistribution uses explicit linear assumptions and provisional capacity.
- The default container deployment uses a single instance. Public hosting, live PostgreSQL/TLS operation and model reliability are unverified in this environment.
