---
name: data-ingestion
description: Import and reconcile the RISA attendee workbook, CSV/XLSX mapping, deduplication, historical source schema and data quality.
---
# Data Ingestion

Read repository `AGENTS.md` and `specs/02-data-metrics.md` before work.

Inspect workbook guide/dictionary and all tabs. Map actual sheet names to logical tables. Preserve original bytes and hash. Parse dates in IST, validate IDs and relations, quarantine conflicting duplicates, retain credits and null attribution. Commit idempotently. Compare raw/distinct counts and snapshots with evals/historical-oracles.json. Produce import report and test results; never synthesize missing source.

Deliver implemented changes, validation evidence, and unresolved blockers. Use the numbered prompt for the corresponding build phase when applicable.

V2: also read `specs/07-adaptive-data.md`, `PLANS.md` and `evals/adaptive-evals.json`. Apply the updated phase sequence and relevant specialized V2 skills; preserve original invariants.
