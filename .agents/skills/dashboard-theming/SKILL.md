---
name: dashboard-theming
description: Implement and audit switchable analytics dashboard themes, chart palettes, user-specific appearance preferences, dark mode and accessible visualization styling.
---
# Dashboard theming
Read AGENTS.md, specs/04-design.md, specs/09-personalization.md, specs/12-dashboard-themes.md and design/themes/theme-tokens.json. This skill extends dashboard-design, dynamic-visualization, dashboard-personalization and quality-verification.

1. Inspect existing implementation, styling tokens, chart library, theme provider and profile persistence. Preserve all routes and analytics. Map canonical registry to existing design system; avoid duplicate style sources.
2. Integrate validated semantic CSS variables and theme provider with first-paint/system behavior. Ensure all six presets work for every route and UI state. Use a registry-driven preview selector and accessible controls.
3. Wire chart palette resolution, stable category mapping, semantic statuses and forecast styles; retain data/series identities, filters, layout and calculations on theme change. AI charts use same resolver. No colors from uploaded data.
4. Persist the validated preference per authenticated user/workspace, integrate migration and existing revision checks; isolate demo sessions. Implement cancel, reset, error, logout and system changes. Avoid permission or data changes.
5. Test token contrast and actual rendered UI, keyboard/focus, mobile, charts, dialogs, user isolation, refresh, and regressions. Record results and fix defects. Never claim runtime testing not performed.
