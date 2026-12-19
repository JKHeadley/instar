# Side-Effects Review — Group: the work-cards e2e test stops its runtimes and closes its journals

**Version / slug:** `group-test-agent-work-cards-teardown`

**Change class:** capability — ladder: not applicable: no config flag, one e2e test stops its work-board runtimes and closes their journals in teardown

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The test stops both WorkBoardRuntimes and closes both journals in its finally blocks; no assertion, timeout or src change | test-agent-work-cards-teardown.md | the test through Turns; receipts named in the description |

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

- **Searched:** upgrades/side-effects for this test
- **Found:** none for teardown
- **Differs:** first fix

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for e6ca7afc (Ladder Operations e2c87ed2): the first rig closes before the second opens, repeated cleanup is guarded, the second writer must be active, and every prior card and enabled-at assertion is kept.
