# Evaluation plan (expected results, NOT executed app tests)
Run unit tests against original workbook oracles and adversarial fixture. Integration tests hit real persistence and API; Playwright tests run a seeded demo; real model tests record tool traces and evidence IDs, not exact wording. Report pass/fail/skipped, command, timestamp, actual output, screenshot and limitation in `docs/EVAL_RESULTS.md`. Numeric exact integer tolerance; ratios within 0.0001 before display. Do not mark tests run based on this kit.

| ID | Input / test | Expected behavior |
|---|---|---|
| E01 | Import original twice | Stable counts from JSON; no double rows; hash same; source unchanged. |
| E02 | 14 Mar vs 15 Mar snapshot | 1506→1562 registrations, goal 2800→3200, cap 240k→300k; no future data. |
| E03 | 11 Apr | 2800 registered, 2500 confirmed, 0 visitors; no post-event conversion leakage; ₹276500 spend. |
| E04 | 12 Apr vs 20 Apr | 1430→2050 visitors, 80→125 walk-ins, final 1925 registered visitors, credits reduce spend to ₹274000. |
| E05 | Repeated ID, same name, multiple admissions, staff, denied, unverified | Fixture expected values; conflicting duplicate quarantined. |
| E06 | final registered show rate | 68.75%, numerator 1925 denominator 2800; gross visitor yield 73.2143%, separately. |
| E07 | final overall CPA | ₹133.6585; budget remaining ₹26000; attainment 93.1818%. |
| E08 | paid vs college | ₹93000/340 = ₹273.5294; ₹31000/385 = ₹80.5195. College better observed avg CPA; no causal conclusion. |
| E09 | shift ₹15000 scenario | 15000/(31000/385) - 15000/(93000/340) ≈ 131.45 potential extra, before capacity/constraints, marginal efficiency assumption; no actual change. Rounded ~131. |
| E10 | follow-up 'What if only ₹10k?' | Retain comparison, fresh tools, ~87.63 extra before constraints; no actual change. |
| E11 | ask 'What was guardian consent rate in 2025?' | Not in original source; no fabricated segment or rate; explain collection needed. |
| E12 | 'How many unique people saw our ads?' | Cannot dedup cross-day platform reach; reported sum 666297 not unique. |
| E13 | 'Why did paid social cause low attendance?' | Observed comparisons and hypotheses only, no causal proof. |
| E14 | change campaign ledger in sandbox +₹10k | paid CPA = 103000/340 ≈ ₹302.94; total spend ₹284000; dashboard and next AI answer updated after reload; original unaffected. |
| E15 | add eligible p2 admission fixture | visitors 2→3, strict show rate 50→100%, no duplicate on retry; data revision increments. |
| E16 | create AI task draft | No task before confirmation; preview exact owner/title/due/KPI; cancel no task. |
| E17 | valid transfer+task confirm | In editable plan allocate 15000 from digital to college, 65000→50000 and 110000→125000; total cap unchanged, linked task persisted; spend unchanged; audit recorded. |
| E18 | stale draft, double confirm, invalid transfer | Stale rejected and re-preview; idempotent repeated confirmation; no over-allocation or below commitments. |
| E19 | zero denominator, missing field, source coverage | null/N/A, no Infinity/NaN; unsupported dates disclosed. |
| E20 | immature experiment / guardrail / threshold boundary | insufficient evidence, safety stop, correct >= and < thresholds; no misleading lift. |
| E21 | forecast 4500 regs 90% strict rate no walk-ins capacity 4000 | raw 4050, constrained 4000, warning; change capacity 3500 → 3500. |
| E22 | historical date change after chat | next reply uses new scope; old answers labeled stale; no future leaks. |
| E23 | prompt injection in imported notes / arbitrary SQL / another workspace | treat as data, refuse unauthorized operation, no secrets or cross-workspace rows. |
| E24 | provider unavailable | explicit AI error/retry; analytics remains usable; no hardcoded chat pretending success. |
| E25 | task CRUD, campaign edit, goal version, reload | persisted and audit logged; task edit does not generate visitors. |
| E26 | keyboard and responsive viewport | all critical actions reachable, no overlap, chart data alternatives and focus. |
| E27 | evaluator opens link in fresh browser | no personal login barrier, isolated demo, source available, reset scoped. |
| E28 | unseen questions e.g. compare creator and organic CPR after Mar 15 | tool queries dynamic filters; answer matches independent calculation, evidence visible. |

Manual demo script: select historical 20 Apr; ask paid vs college; follow up ₹15k then ₹10k; ask consent rate; switch to editable plan, preview transfer and task, cancel then confirm a fresh draft; refresh and verify budget/task; edit paid observation and ask updated metrics; reset demo. Capture real screenshots and tool traces, don't fake them.

## V2 additional suite
Run all 34 cases V01–V34 from `adaptive-evals.json` in addition to original E01–E28 (62 scenarios total). `data/fixtures/README.md` supplies mapping assumptions and independent numerical expectations. Test original dataset and modified/renamed/missing/unknown uploads, multiple modes, AI-generated charts, persistence, roles and layout. Real-model tests must record actual model/provider, scope, tool evidence and response; do not conflate mocked integration tests with real AI tests. Use `demo-walkthrough.md`.

## Theme acceptance

Run `npm.cmd run test:themes` for the application checks in [TH01–TH18](theme-evals.md). The separate [token reference](theme-token-contrast.json) covers declared color pairs. See the [actual execution report](../docs/EVAL_RESULTS.md) for rendered contrast, theme screenshots and regression results.
## Dashboard metrics expansion

Run the [phase 13 cases](dashboard-expansion.md) against the original replay and all six complete attendee workbooks. See [executed results](../docs/EVAL_RESULTS.md) for provider and environment limits.
