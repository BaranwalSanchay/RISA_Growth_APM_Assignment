
# Evaluation results

Verified locally on Windows with Node 24.11.1, Python 3.12 in `.venv`, SQLite, Playwright Chromium, and axe. The dated oracles and fixtures were kept intact.

## Commands and results

| Command | Outcome |
| --- | --- |
| `npm.cmd run seed` | Original workbook and assignment SHA-256 matched. All 11 workbook sheets parsed. Identified 26 exact repeated stable IDs and zero original rows in quarantine. |
| `npm.cmd run build` | Strict TypeScript, Node syntax checks for server and browser source, and original file checks passed. The app runs TypeScript directly on Node. |
| `npm.cmd test` | All 29 automated tests passed after adding Gemini, including provider selection, signed function-call replay, evidence repair and pending proposal confirmation. See the case coverage below. |
| `npm.cmd run test:browser` | Passed the local browser workflow at 1440×900, 1024×768, 820×900, 390×844 and 320×740. Checked hover and touch values, point emphasis, tooltip containment, keyboard navigation and chart tables. Also tested widget reorder, profile persistence, unavailable metrics, task reload, forecast, cancel/confirm, cross-origin denial and isolated reset. |
| Desktop axe scan in the browser suite | Zero reported violations on Overview under WCAG 2A, 2AA, 2.1A and 2.1AA tags. Other routes and assistive technologies require additional manual verification. |
| `npm.cmd run eval:provider` | Explicit skip. This environment has no configured Gemini or OpenAI credentials. Mocked transport tests exercise the two adapters, evidence and approval mechanics separately. |
| Docker Compose configuration validation | `docker compose --env-file .env.example config --quiet` succeeded with a local test password in the process environment. Docker reported inability to read the user's global Docker configuration. |
| PostgreSQL container and hosted fresh-browser demo | Skipped. Docker Desktop's daemon was unavailable, and no managed database or deployment credentials were present. |

Browser screenshots were generated locally under `test-results/`. The dashboard captures are named `dashboard-<width>.png`. Tooltip captures are `chart-tooltip-1440.png` and `chart-tooltip-390.png`. The suite also captures `settings-390.png` and `forecast-1440.png`.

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
