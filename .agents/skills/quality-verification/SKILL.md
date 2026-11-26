---
name: quality-verification
description: Run quantitative oracle, integration, UI, accessibility and AI evaluations; diagnose failures before release.
---
# Quality Verification

Read repository `AGENTS.md` and `evals/README.md` before work.

Run lint/typecheck/unit/integration/e2e/build. Reconcile oracle exact integers and ratios, compare before/after mutations. Verify approval persistence and isolation. Real model evaluations must be labeled executed or skipped. Capture actual screenshots, record commands and pass/fail in docs/EVAL_RESULTS.md; never edit expectations to hide bugs.

Deliver implemented changes, validation evidence, and unresolved blockers. Use the numbered prompt for the corresponding build phase when applicable.

V2: also read `specs/11-acceptance-traceability.md`, `PLANS.md` and `evals/adaptive-evals.json`. Apply the updated phase sequence and relevant specialized V2 skills; preserve original invariants.

For dashboard expansion, follow `evals/dashboard-expansion.md`. Verify the original source and all six attendee workbooks. Exercise chart-sourced Copilot replies and distinguish scripted transport from live provider results.
