# Side-Effects Review — Group: the stand-in sessions stay up after they receive a message

**Version / slug:** `group-mock-session-stays-up-after-input`

**Change class:** correction — corrects: observed: a stand-in program in the session end-to-end test exits one second after it receives a message, so a loaded machine that looks later finds no session and the case fails — surface: the stand-in programs of that test stay up after they receive a message, until the test ends them

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/e2e/session-management-e2e.test.ts | mock-session-stays-up-after-input.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of session-management-e2e.test.ts and the test line's record of unsteady tests
- **Found:** the same fault was corrected in this file for `createMockClaudeInteractive`, whose comment says that a one-second exit raced the checks under load; 2026-11-21, #3516, changed the wait of this case
- **Differs:** the first correction left three other stand-ins with the exit, and #3516 changed how long the case waits, which cannot help once the session is gone

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
