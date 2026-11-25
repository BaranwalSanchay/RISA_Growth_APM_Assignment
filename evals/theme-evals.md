# Theme acceptance tests (run in the implemented application)
Run `npm.cmd run test:themes` to execute the application cases and capture screenshots. The [execution report](../docs/EVAL_RESULTS.md) records observed results and remaining verification limits. The separate token report checks declared palette pairs.

| ID | Test | Expected |
|---|---|---|
| TH01 | Fresh user with no stored preference | Classic theme, no layout/data changes |
| TH02 | Select each six presets from topbar | Entire app changes, active option announced, same dataset totals |
| TH03 | Settings preview then cancel | Previous applied theme restored |
| TH04 | Apply then refresh/logout/login | Server restores selected theme and independent layout |
| TH05 | Two users in same workspace select different themes | Private preferences isolated, same authorized metrics |
| TH06 | Switch workspace then return | Workspace-specific selection restored |
| TH07 | System theme; change OS preference | Light/dark mapping updates without overriding manual selection |
| TH08 | Reset appearance | Classic only; widgets, filters, tasks unchanged |
| TH09 | Simulate save error/stale revision | Honest failure, retry, no false success or other user overwrite |
| TH10 | Invalid theme ID from request | Server rejects/fallback for obsolete stored values; no arbitrary CSS |
| TH11 | Compare chart totals and categories before/after theme/filter changes | Same underlying values, stable category palette slots |
| TH12 | Actual/target/forecast, warnings, donut slices, >8 categories | Labels, line styles and readable legend; not color-only |
| TH13 | AI chart/action preview/table across themes | Same data/permissions; consistent chart tokens and controls |
| TH14 | Dark modal, tooltip, dropdown, loading, error, disabled, focus states | Visible/readable throughout, no unthemed surfaces |
| TH15 | 1440x900, 1024x768, 390x844; all six themes | No clipping or page overflow; usable controls/charts |
| TH16 | Keyboard-only theme selection, Escape, focus return, screen reader | Accessible controls, labelled preview and active state |
| TH17 | Actual rendered contrast check including chart marks and focus | WCAG AA criteria as applicable; fix failures and report |
| TH18 | Original V2 + supplemental dataset regression | No changed calculations, data isolation, or execution regressions |
