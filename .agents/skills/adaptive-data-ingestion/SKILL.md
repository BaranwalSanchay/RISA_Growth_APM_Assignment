---
name: adaptive-data-ingestion
description: Use when adding or changing uploaded dataset handling.
---
# Adaptive Data Ingestion

Read `AGENTS.md`, `specs/07-adaptive-data.md` and applicable referenced specs.

## Workflow
Validate file signature, size/decompression limits; parse all sheets/CSV/JSON safely; preserve raw hash and staging rows; infer types, validate, preview; confirm mappings; atomic version commit and activate. Test reimport, malformed inputs, no silent truncation and dataset switch.

## Deliverables and exit criteria
Implement typed, tested code and UI where applicable, actual validation evidence, updated documentation and concrete limitations. Use relevant phased prompt. Do not mark complete with scaffolding or fabricated tests.
