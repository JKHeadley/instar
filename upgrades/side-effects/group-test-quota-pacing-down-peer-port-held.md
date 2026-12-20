# Side-Effects Review — Group: the quota-pacing down-peer test keeps its port held

**Version / slug:** `group-test-quota-pacing-down-peer-port-held`

**Change class:** capability — ladder: not applicable: no config flag, the quota-pacing pool fan-out test keeps its down peer's port held so no later server can reuse it

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/integration/quota-pacing-routes.test.ts, the pool fan-out case: the down peer's port is held by a listener that drops every connection; no src change | test-quota-pacing-down-peer-port-held.md | the touched test file through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** tests that close a server to stand for an unreachable peer
- **Found:** this case alone in quota-pacing-routes.test.ts
- **Differs:** the port stays held instead of being freed

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for 935e1b21 (Ladder Operations 4aba98fd): the down peer's port stays held by a listener that destroys each connection and is closed in a finally block.
