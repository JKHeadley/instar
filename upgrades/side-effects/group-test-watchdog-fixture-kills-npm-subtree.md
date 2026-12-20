# Side-Effects Review — Group: the watchdog progress e2e takes its whole npm fixture down

**Version / slug:** `group-test-watchdog-fixture-kills-npm-subtree`

**Change class:** capability — ladder: not applicable: no config flag, the watchdog progress e2e gives its npm fixture's burner its own stop on owner loss and a pid record, and checks no fixture process outlives the file

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/e2e/watchdog-test-runner-progress-alive.test.ts: the burner refuses to start when already orphaned, records its pid as its ready signal and stops when its owner is gone; afterAll kills npm, its listed descendants and the identity-checked burner, runs every step, then reports errors and survivors; new cases show the early-exit and already-orphaned paths; no src change | test-watchdog-fixture-kills-npm-subtree.md | the touched test file through Turns; receipts named in the description |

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

- **Searched:** this file's own subtree walk (agedSnapshot)
- **Found:** it already finds the fixture's descendants by parent links
- **Differs:** teardown now uses the same walk to kill them

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Logic review passed for focused testing (Ladder Operations 107db2a0, on 7460dd25: ready signal, owner checks, orphan case), and the one-line repair of the split string at line 212 passed (ef5f7b96, on 177098b8). Before relying on it under Linux, the orphan case needs checking under the actual runner (subreaper follow-up).
