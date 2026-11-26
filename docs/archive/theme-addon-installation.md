# CampusFest dashboard theme add-on

> Archived packaging instructions from before phase 12. The live application includes the theme system. See the [current setup](../../README.md) and [evaluation results](../EVAL_RESULTS.md).

Extract the contents of this folder into the root of your existing CampusFest Growth Center V2 repository (the directory containing AGENTS.md). Merge directories; these are additive files, not replacements. Then give Codex `prompts/12-dashboard-themes.md`. It will integrate the theme system and update existing docs. If building from scratch, run this as part of phases 03/07 and complete phase 12 before final audit/deployment.

- `design/themes/theme-tokens.json`: canonical registry (6 palettes, semantic and chart colors).
- `design/themes/theme-tokens.css`: ready-to-map CSS variables (reference, generated from registry).
- `specs/12-dashboard-themes.md`: product/UI/persistence requirements.
- `.agents/skills/dashboard-theming/SKILL.md`: reusable agent workflow.
- `prompts/12-dashboard-themes.md`: implementation prompt.
- `evals/theme-evals.md`: 18 planned interaction/regression cases.
- `evals/theme-token-contrast.json`: 144 independently calculated token contrast checks, all passing; runtime audit pending.
- `design/themes/preview.html`: standalone theme gallery, illustrative data only; not production app.

Theme choices are proposed enhancements, not requirements from RISA. No app source code was inspected or modified. The CSS and standalone preview do not themselves implement authentication, persistence or analytics.
