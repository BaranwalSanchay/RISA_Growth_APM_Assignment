
# CampusFest Growth Center V2

A growth analytics and execution workspace for RISA Challenge A. Replay CampusFest 2025 in Delhi, compare editable growth scenarios, profile unfamiliar datasets, and turn findings into tracked actions.

## Run locally

Install Node.js 24.11.1 or a compatible 24.x release, Python 3.12, and Git. Keep the supplied workbook at `data/raw/Attendee Dataset.xlsx` and the assignment at `sources/RISA Growth APM Assignment.pdf`. The workbook is private and excluded from Git.

```powershell
python -m venv .venv
npm.cmd ci
npm.cmd run seed
npm.cmd start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). A fresh browser receives an isolated evaluator workspace. On macOS or Linux, use `python3` and `npm`. The parser uses the Python standard library and automatically picks the repository virtual environment. SQLite state is stored in `.runtime/campusfest.sqlite` by default. Use Profile & Settings to reset your demo or switch between the five role presets.

To use Gemini, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY` in `.env.local`, then restart the app. `AI_MODEL` defaults to `gemini-3.8-flash` for Gemini. For OpenAI, set `AI_PROVIDER=openai`, `OPENAI_API_KEY`, and `AI_MODEL` to a model that supports Responses API tools and structured output. Dashboard analytics, forecasts and manual approvals work without a provider. [Deployment guide](docs/DEPLOYMENT.md)

## Demo walkthrough

1. Replay **14 March**, **15 March**, **11 April** and **20 April 2025**. Compare changes in targets, registered people, attendance and credits. Hover over or tap a chart mark to see its values. Use **Tab** to enter a chart, the arrow keys to move between marks, and **Esc** to dismiss the tooltip.
2. In **Data Workspace**, upload `data/fixtures/renamed-growth.csv`. Confirm daily additive reporting, INR and Asia/Kolkata. The workbook-style aliases resolve to 450 reported registrations, 200 reported visitors and ₹38,000 spend. Fork the import and change source row 5, `net_inr`, to 12,000 to see the cost change to ₹205 per reported visitor. The original import remains ₹190.
3. Upload the missing-attendance fixture and inspect unavailable visitor cost. Upload the inventory fixture as generic JSON and group the sum of `units` by category. To compare imports, align definitions, period and currency. Relationship approval checks the destination key for duplicates before any join.
4. In **Budget & Forecast**, set 4,500 registrations, 90% strict show-up, zero walk-ins and a 4,000 cap. The projection is 4,050 before capacity and 4,000 constrained. Calculator inputs stay in place in the current session. Use the reset icon in a tile to restore its defaults. Transfer previews use observed campaign costs from the selected dataset and dates, or you can enter your own marginal efficiencies for an allocation.
5. Switch to **Growth plan**. Record observations, edit campaign or task records, and review experiment gates. Preview a ₹15,000 transfer from Targeted digital to College clubs, cancel it, and preview a fresh draft. Confirm it as Growth Lead. Refresh and inspect allocations and the audit log.
6. With Gemini or OpenAI configured, start in Analyze mode, compare Paid Social with College Partnerships, then ask for the result with a different date range or transfer amount. Ask for guardian consent in the original source. In the editable plan, use Execute to draft a transfer and task. Inspect the exact proposal and confirm it in the UI. Switch datasets to see earlier chat evidence marked as such.
7. Drag widgets by their handles or use the Move buttons in **Profile & Settings**. The Add widget menu lists widgets available to add. Save the layout to apply the order and sizes. Each profile has its own preferences and conversations.

### Appearance

Use the palette button in the top bar to apply a theme. In **Profile & Settings → Appearance**, choose a preview, then select **Apply theme** or **Cancel preview**. **System** follows your device and uses Campus Classic in light mode and Graphite Pro in dark mode. **Reset appearance** restores Campus Classic. Use **Save layout** for density changes. Theme choices are stored per profile and workspace.

## Research and analytical definitions

Delhi is the planning market. The University of Delhi college directory supports a campus-partnership prospect list. Metro coverage makes station access a practical venue-screening criterion. Audience reach, acquisition volume, consent and venue capacity are planning inputs that require validation with partner and venue records. [University of Delhi colleges](https://beta.du.ac.in/all-clg/) · [Delhi Metro network map](https://new.delhimetrorail.com/en/network_map)

The four-page assignment evaluates quantitative ambition and prioritization, experimental decision-making, working analytics and management, embedded AI, and communication. The product is the Challenge A attendee-growth deliverable. The assignment also calls for a separate, named, three-slide strategy PDF. [Original RISA assignment](sources/RISA%20Growth%20APM%20Assignment.pdf)

The source is a synthetic replay covering 15 January to 20 April 2025 with a two-day April event. The import retains the original binary, all 11 sheets and source row numbers. It skips 26 exact stable-ID copies. Conflicting stable IDs and contradictory status ties are quarantined. The active historical targets come from the latest eligible version at the end of the selected IST date.

- **People and attendance.** Identified and registered counts use distinct external person IDs. Verified visitors require an admitted and verified event-window check-in. The 20 April replay has 3,625 identified people, 2,800 registered, 2,500 confirmed, and 2,050 verified visitors. The 1,925 registered visitors imply 68.75% strict show-up. The 125 walk-ins bring gross yield to 73.21%.
- **Campaign efficiency.** CPR uses net posted spend divided by distinct people attributed to their first eligible registration. CPA uses the first eligible verified admission's recorded campaign. Unattributed visitors retain their own bucket. Campus Ambassadors plus College Partnerships account for 775 visitors and adding Community Groups brings that to 940. Paid Social spent ₹93,000 for 340 attributed visitors. College Partnerships spent ₹31,000 for 385. These are observed attributed costs.
- **Budget and funnel.** Final spend of ₹274,000 includes ₹2,500 net late credits compared with the pre-event snapshot. The final ₹300,000 cap leaves ₹26,000. Visitor attainment is 2,050 ÷ 2,200 = 93.18%. The nested funnel loses 825 from identified to registered and 875 from registered to verified registered visitors. Sum-of-platform reach is a reported activity proxy. [Workbook source and manifest](data/source-manifest.json)
- **Planning model.** Base and stretch assumptions use 800k and 900k reported reach, 3,500 and 4,500 registrations, and 3,000 and 4,000 visitors. The implied registration yields are 0.4375% and 0.5% of reported reach. Required registered show-up with zero walk-ins is 85.71% and 88.89%. At the observed 68.75%, the same registration volumes imply 2,406.25 and 3,093.75 expected registered attendees before capacity. A ₹300,000 cap implies planned blended cost per outcome of ₹100 at base and ₹75 at stretch. The provisional 4,000-person capacity, ₹300,000 budget, and eight-week horizon are assumptions.
- **Portfolio choices.** Ranked score is base incremental contribution × confidence ÷ allocation in thousands of INR. Referrals and attendance reminders rank first on that score, followed by college partnerships, school outreach and targeted digital. School activity requires verified aggregate guardian consent and supervision. The five experiment gates distinguish inadequate samples, change thresholds and hard guardrails. Acquisition and recovery share an overlap-adjusted registration pool. [Strategy and experimental thresholds](specs/03-strategy-decisions.md)

## Implementation and verification

The server and shared analytics are TypeScript running on Node. The browser uses native modules, keyboard-operable controls, SVG charts and accessible data tables. Persistence uses optimistic transactional revisions over SQLite locally or the same parameterized storage contract over PostgreSQL. An isolated Python parser handles CSV, flat JSON and bounded XLSX XML. The Copilot supports Gemini's native API and the OpenAI Responses API with allowlisted tools, safe chart specs and explicit approval.

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
npm.cmd run test:themes
```

On Windows the browser suite uses installed Chrome or Edge. On other systems install Playwright Chromium with `npx playwright install chromium`, or set `CHROMIUM_PATH`. The browser suite starts an isolated local server unless `TEST_ORIGIN` is set. It writes real screenshots to `test-results/`.

See actual results, case coverage, limitations and remaining deployment checks. [Evaluation results](docs/EVAL_RESULTS.md) · [Implementation checkpoints](PLANS.md)
