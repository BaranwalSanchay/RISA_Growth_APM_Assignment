# Dashboard expansion acceptance

| Case | Required check | Runner |
| --- | --- | --- |
| D13-01 | Every module metric has a registered definition. Displayed values and chart rows carry active version and scope. | `node --test tests/dashboard-expansion.test.ts` |
| D13-02 | All six attendee uploads reconcile at six IST cutoffs, including target revisions, credits, repeat admissions, cohort losses and campaign attribution. | `node tests/attendee-pack.mjs --phase=dashboard` |
| D13-03 | Visual navigation, scoped tables, chart switching, expanded chart, CSV, saved chart columns, pinning and reload work with an imported attendee dataset. | `node tests/attendee-pack.mjs --phase=browser` |
| D13-04 | Track analytics requires an explicit additive mapping. Filtering by track preserves a measured zero and an unmapped or missing result. | `node --test tests/dashboard-expansion.test.ts` |
| D13-05 | Chart Ask AI uses authorized current context and returns the same chart values. Scripted providers exercise the existing mode routing and fresh lookups. | `node tests/attendee-pack.mjs --phase=browser` and `--phase=chat` |
| D13-06 | A saved comparison and chart presentation belong to their profile and dataset version. Role checks still gate writes. | `node --test tests/dashboard-expansion.test.ts`, `npm.cmd run test:browser` |
| D13-07 | Independently randomized mature arms enable an uncertainty interval. Finance requires measured arm costs. Forecast accuracy needs a dated comparable outcome. | `node --test tests/dashboard-expansion.test.ts` |
| D13-08 | All six themes retain values and widget behavior. Keyboard, mobile and rendered contrast remain usable. | `npm.cmd run test:themes` and attendee browser phase |

