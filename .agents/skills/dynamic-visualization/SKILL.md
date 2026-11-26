---
name: dynamic-visualization
description: Use for dashboard and AI-generated charts, tables and evidence views.
---
# Dynamic Visualization

Read `AGENTS.md`, `specs/04-design.md` and applicable referenced specs.

## Workflow
Choose chart matching metric grain and question; obtain data from shared service; map tokens consistently; label unit/denominator/source, provide keyboard and table fallback; validate chart spec and evidence IDs, never render generated code. Verify negative credit, null gap, narrow screen, no fake data.

## Deliverables and exit criteria
Use the dashboard module catalog for widget IDs and the shared chart model for data tables, expanded views, CSV, and Copilot actions. Test missing cells and signed amounts before enabling composition visuals.

Implement typed, tested code and UI where applicable, actual validation evidence, updated documentation and concrete limitations. Use relevant phased prompt. Do not mark complete with scaffolding or fabricated tests.
