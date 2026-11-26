---
name: growth-analytics
description: Implement or debug funnel, conversion, campaign KPIs, time travel, attribution, and target/spend calculations.
---
# Growth Analytics

Read repository `AGENTS.md` and `specs/02-data-metrics.md` before work.

Use stable IDs, latest eligible state, external verified admission and distinct intersections. Separate anonymous activity from people, strict conversion from gross yield. Return metric evidence scope/revision and nulls. Reconcile channel totals and test altered data, zero denominators and as-of boundaries. Use one service for UI and AI.

Deliver implemented changes, validation evidence, and unresolved blockers. Use the numbered prompt for the corresponding build phase when applicable.

V2: also read `specs/07-adaptive-data.md`, `PLANS.md` and `evals/adaptive-evals.json`. Apply the updated phase sequence and relevant specialized V2 skills; preserve original invariants.

Dashboard expansion: register definitions and evidence fields in `server/metric-registry.ts` and implement calculations in the shared snapshot. Verify the original workbook and each full attendee workbook under the same scope.
