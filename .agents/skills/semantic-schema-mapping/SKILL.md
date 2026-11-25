---
name: semantic-schema-mapping
description: Use when mapping unfamiliar column names, units, grain or relationships.
---
# Semantic Schema Mapping

Read `AGENTS.md`, `specs/07-adaptive-data.md` and applicable referenced specs.

## Workflow
Profile types, nulls, distinctness and key overlap; propose semantic aliases with heuristic confidence; require confirmation for ambiguity, units, dates and grain; validate cardinality and prevent fan-out; version mappings; emit capabilities and missing fields. Test renamed and missing fixtures and incompatible joins.

## Deliverables and exit criteria
Implement typed, tested code and UI where applicable, actual validation evidence, updated documentation and concrete limitations. Use relevant phased prompt. Do not mark complete with scaffolding or fabricated tests.
