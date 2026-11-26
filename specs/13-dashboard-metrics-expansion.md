# Dashboard analytics expansion

Phase 13 extends the existing analytics, execution and Copilot surfaces. The authoritative metric registry is `server/metric-registry.ts`. Each key identifies a definition with a formula, required fields, unit, observation grain, preferred direction, supported filters and source. The snapshot supplies the measured value and provenance, including dataset, mapping version, workspace revision, coverage and active scope. Unavailable results carry a reason.

## Modules and interactions

Growth groups Executive Overview, Marketing & Acquisition, Funnel & Conversion, Audience & Engagement, and Campaign Performance. Planning & operations groups Attendance & Event Operations, Budget & Financial Intelligence, Forecasting & Scenario Intelligence, Experiments & Decision Center, Execution & Team Performance, and conditional Event Track Analytics. Workspace groups Data Workspace & Quality, AI Insights, and settings. The JSON module catalog defines default KPI sets and widgets. The Executive Overview uses the existing personalized layout.

Dates, campaigns and confirmed event tracks filter shared evidence. Campaign and track series can narrow the selected reporting scope. Charts use named theme tokens and stable category identities. Composition charts require additive, nonnegative observations and a positive total. Mixed-unit measures appear in tables. Grouped bars compare cohort totals and observed arrivals. Stacked hourly admissions partition first and repeat events. The verified nested funnel offers a Sankey view for its cohort branches. Existing forecast sensitivity, funnel, cohort heatmap, spend bridge and spend-versus-attendance plots retain their specialized forms.

Executive Overview sparklines use the KPI’s dated observations in the selected scope. Historical and plan series show cumulative values through each cutoff. Mapped reporting series show the value for each recorded period. Missing observations break the sparkline. The main attendance trend spaces points by elapsed calendar days and includes the day before the event and the opening and closing dates when they fall within the selected interval.

Chart cards support evidence inspection, an expanded dialog, appropriate rendering alternatives, and a CSV with version, revision, active scope and chart evidence ID. Sort and visibility choices can be saved per dataset version and profile. Pinned widgets appear through the existing overview layout editor. Data Workspace saves named dataset comparisons and reruns compatibility checks when reopened.

Ask AI attaches a server chart identifier and version. Each turn reconstructs the active chart and rejects stale context. The chart tool returns bounded aggregated values and metric definitions. Track and unfamiliar campaign labels are masked before transmission. Existing analytical modes, source access restrictions, permissions and confirmation semantics apply.

## Measurement rules

| Area | Measurement and limits |
| --- | --- |
| Marketing | Cost ratios divide scoped net posted spend by compatible stage counts. Relative acquisition efficiency is registration share divided by positive net spend share. Aggregate uploads use additive reported counts under a confirmed mapping. |
| Funnel | Earliest registrations define cohorts. Confirmation delays and recovery use eligible registration history. The registered absence count becomes available after event close. Original historical show-up behavior remains governed by its source contract. |
| Audience | Qualifying interactions exclude nurture sends, nurture opens and opt-outs. Nurture volumes are event counts. Repeat engagement is at least two qualifying interactions. Lead recency follows engaged unregistered people through the cutoff. |
| Campaign | First registration and first verified admission retain their attribution rules. Peer shares compare with the all-campaign baseline for the same reporting scope. Campaign visitor variance requires an explicit cumulative plan campaign target and compatible reported observations. |
| Attendance | Repeat events follow the first eligible admission for each person. Returning visitors have a subsequent verified admission on another IST day. Hourly throughput sums verified admission events. Exceptions include eligible external attempts without verified admission. |
| Finance | Credits are negative posting rows expressed as a positive credit magnitude. Net burn uses covered days. Projected spend assumes constant pace to event close while the event remains open. Committed spend uses current plan commitments. Measured marginal cost requires independently randomized matured arms, a positive lower confidence bound for verified visitor lift, and both arm costs. Control cost is normalized to the treatment sample. |
| Forecast | Seven-day rates and acceleration use complete covered IST windows. Sensitivity uses explicit scenario assumptions. Absolute forecast error requires a saved pre-outcome plan scenario and a manually confirmed comparable final unique-visitor outcome after close. |
| Experiments | Compare a single eligible recorded arm pair and display sample sizes, absolute and relative lift, and rule-based gates. A 95% Newcombe score interval uses independent randomized participant data only, after the observation window matures. |
| Execution | Current open workload by owner, due dates, completed and blocked tasks, profile-owned proposal states, and decision time where timestamps are recorded. |
| Quality | Duplicate rate comes from keyed import validation. Missing-cell rate includes optional blanks. Relationships require validated keys. Lag uses the most recent dated observation through the cutoff. Import diagnostics describe the dataset version. |
| Tracks | An explicitly confirmed track dimension plus an additive registration or visitor measure is required. Cross-track totals count reported track observations, with no event-wide identity inference. |

See `evals/dashboard-expansion.md` for acceptance cases and `docs/EVAL_RESULTS.md` for executed results.

