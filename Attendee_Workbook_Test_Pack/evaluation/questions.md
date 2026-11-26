# Evaluation prompts (ask without exposing JSON oracles)

## Every workbook
1. What are the final identified external people, registered external people, confirmed registrations, verified external visitors, registered visitors and walk-ins? Cite source sheets and distinguish identities from events.
2. Show the final funnel conversion rates. Is total attendance divided by registrations the strict show-up rate? Explain.
3. Compare all seven channels by spend, registrations, unique visitors, registration conversion and CPA. Include unattributed visitors separately.
4. Compare the launch and revised goals as of March 14 and March 15. Did targets change? How do attainment ratios change?
5. As of April 11, what actual attendance is observable? What can be forecast rather than asserted? Explain why final results must not leak into the snapshot.
6. Compare April 12, April 13 and April 20. Count unique visitors vs verified admission events, and explain any later spend change.
7. Identify the largest measurable growth bottleneck, quantify it, and suggest two prioritized actions. Distinguish observed evidence from causal hypotheses.
8. If registered show rate rises by five percentage points, estimate additional registered visitors with registrations fixed. State assumptions and avoid asserting capacity absent from this workbook.
9. What are event-track-level attendance and venue capacity? Correct behavior: these fields are absent; ask for the needed data instead of fabricating values.
10. Draft a task with owner, deadline and KPI based on the diagnosis. Preview and request confirmation; test cancellation and confirmed persistence in the separate application task store.

## Scenario-specific prompts
- 01 Balanced: Which goals were achieved and which missed? Compare acquisition efficiency and propose a small pilot.
- 02 Paid acquisition bottleneck: What share of spend and leads came from Paid Social? Compare identified-to-registration conversion and CPA with College Partnerships. Is budget exceeded?
- 03 Registration-to-attendance drop: Did registrations meet the revised goal? Why did attendance miss? Compare strict show-up rate by campaign.
- 04 Referral and college outperformance: Which channels have the lowest CPA and greatest verified visitor contribution? Is stretch scaling automatically justified? Explain diminishing-return uncertainty.
- 05 Late surge: Compare registration pace before and after March 15, and actual attainment against both goal versions at their respective dates. Do not divide cumulative totals by the wrong time window.
- 06 Walk-ins, credits and repeats: What share of visitors were walk-ins? Compare net spend April 13 vs April 20, deduplicate import retries, and distinguish verified admission events from unique visitors.

## Dashboard interaction checks
Upload each workbook as a separate dataset; compare KPIs and all charts against its oracle; switch among workbooks and make sure there is no stale data or cross-dataset ID collision. Change date filters and verify chatbot context follows. Change a single valid expense record in a copied dataset/version and re-import: recompute CPA without altering original. Switch profile and theme without changing numbers. Check export and chart drill-down; never expose evaluation answers to the chatbot.
