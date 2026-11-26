# Source data and analytics contract
Source: [https://docs.google.com/spreadsheets/d/1o7JKPu3AWkhlblF4i4qf7BEH5YTgW0O0/edit](https://docs.google.com/spreadsheets/d/1o7JKPu3AWkhlblF4i4qf7BEH5YTgW0O0/edit), `Attendee Dataset.xlsx`. Read all tabs, not a sample. Source guidance and dictionary are authoritative. Synthetic CampusFest 2025 event: 12 Apr 10:00 IST–13 Apr 20:00 IST; coverage 15 Jan–20 Apr. Workbook typed dates may be local timezone-naive; interpret as IST, not UTC; CSV equivalent contains offsets. Use half-open cutoff `< next-day midnight IST`. Reject ambiguous or invalid values, no current clock inference when replaying.

## Original tables (logical CSV names; inspect actual workbook tab names)
| Logical table | Fields / primary key |
|---|---|
| guide | topic, description; retain source guidance |
| dictionary | source_table, field, data_type, meaning |
| event | event_name, history_start/end, event_starts_at/ends_at, timezone, currency, fictional |
| targets | effective_at, identified_external_people_goal, registration_goal, unique_external_visitors_goal, marketing_budget_inr, target_version; version by effective_at |
| campaigns | campaign_name, channel, target_audience, objective, owner_name, created_at, planned_start_at/end_at, campaign_id PK, owner_id |
| campaign_daily | campaign_name, owner_name, activity_date, impressions, clicks, reported_reach, landing_page_sessions, registration_starts, marketing_spend_inr, platform, activity_id PK, campaign_id, owner_id |
| people | person_name, person_type (external/internal/staff/test), first_seen_at, first_touch_source, first_campaign_name, owner_name, person_id PK, first_campaign_id, owner_id |
| lead_interactions | person_name, campaign_name, owner_name, occurred_at, event_type, detail, interaction_id PK, person_id, campaign_id, owner_id |
| registrations | person_name, campaign_name, owner_name, registered_at, registration_id PK, person_id, campaign_id, owner_id |
| registration_history | person_name, campaign_name, owner_name, effective_at, status, history_id PK, registration_id, person_id, campaign_id, owner_id |
| checkins | person_name, campaign_name, owner_name, occurred_at, result, verification, source, event_id PK, person_id, registration_id nullable, campaign_id nullable, owner_id |

Import all columns, retain untouched binary and raw rows with row provenance, stable ID validation and type conversion. Dedup identical stable IDs; quarantine conflicting duplicate IDs rather than silently picking one. Verify foreign keys (nullable attribution is valid). For target versions and registration history choose latest eligible full-state row by effective_at; ties with contradictory values require validation rather than arbitrary order. Dedup before sums. Store source checksum and import batch report; repeat import idempotently. Preserve credits (negative net spend), empty campaign ID = unattributed not zero cost. Event names and campaign/owner names are display labels, IDs are joins. Use source rows for historical analytics, not deck summaries.

## Verified reconciliation (from complete linked workbook text)
Original → distinct IDs: daily 483→481; people 3685→3685; interactions 11650→11650; registrations 2840→2840; history 5911→5907; checkins 3390→3370. At 20 Apr: 3,625 distinct external identified people, 2,800 registered external persons, 2,500 confirmed distinct external persons (any latest confirmed registration), 3,250 eligible admission events, 2,050 unique verified external visitors, 1,925 visitors with registration by cutoff, 125 without, ₹274,000 net spend, reported reach 666,297. Original source goals change from 3,200 people/2,800 regs/1,800 visitors/₹240k on Jan 15 to 3,600/3,200/2,200/₹300k on Mar 15. Never overwrite them with future planning targets. See `evals/historical-oracles.json` for snapshots and channels.

## Metrics: shared typed service
Use cumulative as-of and interval metrics separately; never imply same denominator for both. For date ranges show incremental new people by first_seen and new registered people by earliest registration; cumulative stock at end date; define cohort conversion from selected cohort observed through cutoff. Source date coverage outside range must show no coverage. Historical attendance 0 before event is observed-to-date, show-rate prediction unavailable unless explicit forecast. Every response includes metric key, value/null, numerator, denominator, units, workspace, cutoff, filters, attribution policy, source tables, data revision and assumptions. Percentages are ratios ×100. Round display only.

| Metric | Definition |
|---|---|
| Impressions/clicks/reported reach/sessions/form starts | Sum dedup daily rows through cutoff; reach = summed platform-day reported reach, not unique humans. |
| CTR | clicks/impressions. Cost per click = spend/clicks. |
| External identified | Distinct external person_id where first_seen_at <= cutoff. |
| Engaged identified | Distinct eligible external person_id with qualifying lead interactions; separate action types and counts; opt-out not engagement; email opens not people. |
| Registrations | Distinct external person_id with registration created by cutoff, including cancelled/waitlisted; separate ever registered vs current confirmed. |
| Confirmed | Latest status for each registration as-of; distinct external persons with any confirmed; if multiple statuses across regs disclose overlap or use explicit precedence for mutually exclusive person chart. |
| Verified visitors | Distinct external person_id with admitted + verified checkin through cutoff, in event window if event-specific (verify source event timing; no phantom future records). Exclude staff/internal/test and denied/pending/unverified. Multiple days, scanner/manual attempts count once per person. |
| Registered visitors | Intersection of verified visitors and eligible registered persons at cutoff. For strict admission-before-registration analysis require registration time <= admission; label separately. |
| Walk-ins | Verified visitors minus registered visitor intersection; distinguish no-registration from unattributed. |
| Registered show-up | registered visitors / registered external persons. At end 1925/2800 = 68.75%. |
| Gross visitor yield | all verified visitors / registrations = 73.2143%, includes walk-ins; not strict conversion. |
| Identified→registered | distinct registered persons in identified cohort / identified persons. |
| Reported reach yield | registrations / reported reach; proxy only, not unique-person conversion. |
| Budget utilization | net posted spend / effective budget; remaining = cap - spend; no clipping. |
| CPR / CPA | net posted spend / unique attributed registrations or verified attendees; null for zero denominator; warn negative cost/credits and missing attribution. |
| Goal achievement | actual / effective target; gap = target - actual. |
| Prior period deltas | same scope and equal-duration prior period, relative change only when baseline nonzero; pp for rate differences. |

Per-campaign historical registration counts use recorded registration source; if multiple sources per person, choose earliest eligible registration with stable tie-break, disclose policy and reconcile. Visitor attribution default = earliest eligible verified checkin's recorded campaign_id per person, include explicit Unattributed bucket. Do not infer causality. Campaign-level show-up uses registered cohort intersection by registration source (not unrelated checkin attribution); distinguish CPA attribution. Daily new visitors first eligible checkin; daily admissions attempts separately; cumulative unique counts not sum of daily uniques across days. Avoid double-counting campaign involvement. Funnel stages not necessarily nested (walk-ins bypass registration); use cohort intersections or split branch and never render negative dropoff.

## Extensions (editable plan, simulated, not original)
Workspace, campaign plan and link to historic source IDs, versioned goals, daily targets, simulated daily metric rows, person/registration/admission event rows or explicit aggregate cohort model (choose single canonical granularity, no mixing), audience cohorts/institution counts/consent aggregate, RSVP, referral invites, experiments and arm observations, tasks, budget allocation and transfer ledger, scenario versions, approval drafts, decision/audit log, chat messages. Explicit origin: `source_synthetic_2025`, `plan_assumption`, `simulated_observation`, `user_edit`. Historic source read-only; clone for mutation tests. Label unknown fields as unavailable, not fabricated historical facts. Plan start/event date configurable. Do not attribute school/consent data to the original dataset.

## V2 mapping and query extension
Phase 13 registers metric definitions, filter applicability and unavailable reasons in `server/metric-registry.ts`. See [Dashboard analytics expansion](13-dashboard-metrics-expansion.md) for the additional measures and cohort, credit, uncertainty and forecast rules.

This source-specific contract governs the original 11 sheets only. Additional uploads use `specs/07-adaptive-data.md`; do not apply person-level definitions to aggregate-only data. All calculations return capability/coverage metadata. Define anonymous counts separately from distinct people; do not divide incompatible cohorts, periods, currencies or units. Support a general typed aggregate query (count rows/distinct, sum, avg, min/max, ratio of sums, time bins, safe filters and group-by) over authorized mapped tables. Rates must be weighted by denominators; no averaging rates unless explicitly requested and labeled. Never blindly sum cumulative snapshots. Cross-dataset comparison requires aligned metric definitions, grain, date range, currency, cohort and attribution; otherwise show separate values and incompatibility. Every result includes mapping version and dataset version.
