# Analytical modes, estimation and decision algorithms
The mode controls permitted tools and calculation workflow, not only prompt wording. Default Auto chooses and displays effective mode; user can switch. Mode selection, method and scenario are separate controls; all persist per user. Resolve authorized dataset capabilities, scope and revision each turn. All figures deterministic; answer evidence, formula, assumptions, missing data, and next step.

| Mode | Core workflow | Required output |
|---|---|---|
| Auto | classify intent; clarify ambiguous scope; dispatch appropriate mode | selected mode + relevant answer |
| Analyze | metrics/query/trend/group/compare; exact dates and cohorts | table/KPI, units, formula, evidence |
| Diagnose | identify stage loss, compare cohorts/time, decompose changes, investigate contributing factors | observed bottleneck, quantified drivers, hypotheses not causal claims |
| Forecast | choose method, baseline data and horizon; scenario compute | projected value, assumptions, sensitivity, limits |
| What-if | vary specified inputs only, hold others fixed, compare to baseline | deltas, feasibility, scenario not actual |
| Optimize | objective, budget/capacity, marginal response and constraints; bounded solver | feasible allocation, gain/cost assumptions, sensitivity and alternatives |
| Experiment | treatment/control, denominator, effect size, sample guardrails | absolute pp lift, relative lift if denominator nonzero, uncertainty/gate |
| Execute | use evidence and role to draft task/transfer/status change | exact diff, risk, owner, deadline, explicit confirmation |

## Diagnosis
Compute strict funnel losses for nested cohorts; do not compare raw anonymous reach and unique people as causal stages. Absolute drop = previous minus current, conversion = current/previous. Find largest absolute loss and lowest conversion separately; identify critical bottleneck relative to target or reference cohort. Separate registered visitors and walk-ins. Compare channel CTR, CPR, verified CPA, confirmed proportion, show rate, spend pacing, and trend; choose relevant metrics and check denominators. Decompose rate change with volume/mix versus within-group effects when data supports it (e.g. baseline weights vs current weights with documented interaction). Segment or cohort breakdown only when mapped and sufficient volume. Flag anomalous week-over-week change using baseline window, minimum sample, transparent configurable threshold; don't claim statistical anomaly with inadequate history. For operational diagnosis inspect overdue tasks, resource limits, capacity, experiment gates. Rank findings by impact and actionability; each has evidence, observation, hypothesis, validation/test, owner and measurable gate. Avoid inventing reasons for no-shows.

## Forecast methods
- Historical baseline: apply observed compatible historical conversion to forecast input; label transferability assumption.
- Run-rate: cumulative actual + average daily/weekly increments × remaining eligible periods; use chosen trailing window and report dates, excluded incomplete periods. If no observations, unavailable. Do not forecast past event close or count walk-ins twice.
- Funnel: forecast registrations = eligible reach proxy × assumed registration yield (clearly reported-reach proxy); projected strict registered attendees = registered people × strict show-up rate. Add separately estimated non-registered visitors only once. Round display at end. Apply explicit capacity and budget feasibility; show raw and constrained output. Use cohort-specific conversion if available.
- Bottom-up: sum non-overlapping audience/campaign contributions; apply overlap adjustment with rationale, cap show-up recovery at baseline expected non-attendees. Schools require consent and supervision.
- Top-down: addressable unique audience × eligible coverage × conversion × show-up; if audience size missing require user assumption; do not use summed platform reach as unique population.
- Scenario presets: downside/base/stretch are parameter sets, not probability intervals. Show sensitivity by varying one or more parameters with baseline fixed. Optional uncertainty interval/Monte Carlo only with justified distributions, dependence assumptions, reproducible seed and explicit distinction from confidence intervals.
- Optimize: maximize projected unique visitors subject to total planned cap, already posted/committed spend floors, channel min/max allocations, marginal response curves, capacity, overlap and recovery constraints. Use bounded integer increments (e.g. ₹1k) or a tested solver; report no feasible allocation rather than violate constraints. Historical average CPA can be scenario proxy only, never proven marginal lift. Compare unchanged baseline; show assumptions and sensitivity. Never auto-commit.

## Experiment gates
Calculate p_t = conversions_t / eligible_t and p_c similarly; lift pp = 100*(p_t-p_c), relative lift = (p_t-p_c)/p_c if nonzero. Validate treatment assignment, dates, unit of randomization, minimum sample and guardrails; report inconclusive if missing or immature. Confidence interval only for defensible independent/cluster-aware method; label observational comparisons. Thresholds editable; stop guardrail takes precedence; missing evidence distinct from failure. Decision recommendations should specify scale/change/stop/collect evidence and next test.

## Scenario examples
Historical 2,800 × .6875 + 125 = 2,050. Hypothetical 4,500 × .90 = 4,050 raw, capacity 4,000 → 4,000 and 50 overflow. ₹15k reallocation using paid ₹93k/340 and college ₹31k/385 yields 131.45 additional projected visitors under constant marginal-efficiency assumption (not causal). Never derive exact forecasts from a mode label alone.
