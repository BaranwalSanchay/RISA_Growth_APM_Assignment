---
name: ai-copilot
description: Implement and evaluate data-grounded LLM tools, follow-ups, evidence, uncertainty and confirmed actions.
---
# Ai Copilot

Read repository `AGENTS.md` and `specs/06-ai-runtime.md` before work.

Use official provider docs, server-only key and typed allowlisted tools. Query fresh scope each quantitative turn; do calculations in shared service. Ground evidence and verify IDs. Use draft-only action tool and UI confirmation. Test unfamiliar questions, changed data, missing fields, injection and provider failure; do not fake model responses.

Deliver implemented changes, validation evidence, and unresolved blockers. Use the numbered prompt for the corresponding build phase when applicable.

V2: also read `specs/06-ai-runtime.md`, `PLANS.md` and `evals/adaptive-evals.json`. Apply the updated phase sequence and relevant specialized V2 skills; preserve original invariants.
