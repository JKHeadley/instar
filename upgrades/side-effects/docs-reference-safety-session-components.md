# Side-Effects Review — Reference Pages for 59 Safety, Session and Secrets Components

**Version / slug:** docs-reference-safety-session-components
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: documentation pages only, no code, test or config change

## Summary of the change

Two new reference pages in site/src/content/docs/reference/. Each entry names a source component, links its file, and says what it does in sentences drawn only from that file's own header comment.
- safety-git-audit-components.md (29 components): destructive-operation funnels, audit records, redaction and gates.
- session-monitoring-secrets-components.md (30 components): health, sessions, prompts, outbound messages, token use, machines, updates and secrets.

file-structure.md gains one paragraph that links both pages, following the existing link to the Machine Operations reference.

Why: the Docs Coverage check on main fails at class 54% (floor 55%; 512 documented + 482 partial of 1383 on 4234aaac and aa647639, Ladder Operations d688f4e0). With this change it passes: class 57% (571 documented + 423 partial of 1383), overall 57%, all other categories unchanged (node scripts/docs-coverage.mjs --check on main plus these files). The floor is not changed (Chief 92451ed7).

## Decision-point inventory

None. No code, test or configuration changes.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

Reference pages beside the existing per-component references.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

Docs Coverage counts each mention; the 59 named components each move from one mention to two or more. The site sidebar is unchanged; the pages are reached from the file-structure page, as Machine Operations is.

## 6. External surfaces

The public docs site gains two pages.

## 7. Multi-machine posture (Cross-Machine Coherence)

None.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Seen before

- **Searched:** site/src/content/docs/reference for per-component references.
- **Found:** machine-operations.md and threadline-internals.md use the same entry form (name, source link, responsibilities).
- **Differs:** these cover the safety, session and secrets components.
