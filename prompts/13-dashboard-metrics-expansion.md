# Dashboard Metrics & Visualization Expansion

Extend the existing CampusFest Growth Center application into a comprehensive growth intelligence platform. Preserve all working functionality, dataset ingestion, AI modes, user profiles, personalization and six dashboard themes.

Review the original attendee workbook, all existing specifications, metric definitions, agent skills, theme tokens and evaluation datasets before implementation.

## Expand analytics modules

Implement distinct analytical pages for:

- Executive Overview
- Marketing & Acquisition
- Funnel & Conversion
- Audience & Engagement
- Campaign Performance
- Attendance & Event Operations
- Budget & Financial Intelligence
- Forecasting & Scenario Intelligence
- Experiments & Decision Center
- Execution & Team Performance
- Data Workspace & Quality
- AI Insights
- Conditional Event Track Analytics

Group these pages logically within collapsible sidebar navigation.

## Expand the shared metrics engine

Implement additional metrics covering:

- Marketing efficiency: CPM, CPC, CTR, cost per session, cost per form start, CPR, cost per identified person, spend share, registration share and acquisition efficiency.
- Funnel analytics: stage conversion, drop-offs, registration and confirmation duration, cohort conversion, cancellation, waitlist and confirmation recovery.
- Engagement analytics: unique engaged people, repeat engagement, interaction intensity, email engagement, opt-outs, lead recency, unconverted engaged leads and behavioral segments.
- Campaign analytics: attendance contribution, relative CPA, acquisition efficiency, momentum, target variance, prioritization and decision thresholds.
- Attendance analytics: registered show-up, walk-ins, repeat admissions, returning visitors, hourly throughput, verification and admission exceptions.
- Financial analytics: budget variance, burn rate, runway, committed expenditure, spending forecasts, credits, reallocation opportunities and measured marginal acquisition costs.
- Forecasting: rolling averages, registration pace, acceleration, projected attendance, target gaps, required conversions, scenario sensitivity and forecast accuracy.
- Experiments: treatment-control comparisons, absolute and relative lift, sample sizes, uncertainty and decision readiness.
- Execution: completion, overdue rates, owner workload, blocked tasks, action approvals and decision turnaround times.
- Data quality: duplicate rates, missing values, mapping coverage, relationship integrity, data freshness and supported metrics.

Every metric must have a stable identifier, definition, calculation, required source fields, aggregation grain, unit, preferred direction, supported filters and provenance.

## Visual design

Make each page visually rich and business-formal using:

- KPI cards with sparklines and comparison indicators.
- Line, area, grouped bar and stacked bar charts.
- Pie and donut charts for valid additive compositions.
- Funnel, waterfall, scatter and bullet charts.
- Heatmaps, cohort matrices and timelines.
- Sankey, radar, sensitivity and tornado charts where analytically justified.
- Interactive tables with conditional formatting and customizable columns.
- Contextual AI insight panels and recommended actions.

Use the existing theme registry and semantic color tokens. Ensure all visualizations render appropriately across the six supported themes.

Provide six to eight default KPIs and four to six primary visualizations per page. Additional widgets must be selectable through the existing dashboard customization system.

## Interactivity

Implement shared filters, drill-downs, chart tooltips, source inspection, compatible chart switching, fullscreen views, saved comparisons, widget pinning and appropriate exports.

Every applicable visualization should include an Ask AI action that passes the selected dataset, version, filters, metric and chart context to the embedded chatbot.

## Data accuracy and adaptability

Calculate all metrics through the shared analytical engine used by both the dashboard and AI.

Do not hardcode historical values or reuse assumptions across incompatible datasets. Distinguish anonymous marketing events, unique identified people, registrations, admission events and unique visitors.

Display unsupported metrics as unavailable with the reason and required data fields. Never invent demographics, event tracks, revenue, capacity, experiment results or causal impact from insufficient data.

Preserve historical as-of calculations, deduplication, attribution policies, target revisions, negative expenditure credits and missing-versus-zero handling.

## Verification

Test the expanded dashboard using the original RISA workbook and all six complete attendee test workbooks.

Verify all calculations, charts, cross-filtering, dataset switching, theme consistency, role permissions, personalization persistence and chatbot agreement with displayed metrics.

Update the metric registry, specifications, AGENTS.md, relevant agent skills, acceptance criteria, README, file index and evaluation suite.

Execute and document actual tests. Fix discovered issues without removing existing working features. Do not stop at static visual mockups or placeholder widgets.