---
name: role-based-access
description: Use for auth, workspace roles, AI permissions and data isolation.
---
# Role Based Access

Read `AGENTS.md`, `specs/10-security-persistence.md` and applicable referenced specs.

## Workflow
Derive identity/role from server; check membership and action permission on every API/tool and DB policy; isolate demo; scope preferences/chats; protect raw files and secrets; ensure confirmation checks and audit. Test direct crafted API, AI and cross-tenant requests, logout cache.

## Deliverables and exit criteria
Implement typed, tested code and UI where applicable, actual validation evidence, updated documentation and concrete limitations. Use relevant phased prompt. Do not mark complete with scaffolding or fabricated tests.
