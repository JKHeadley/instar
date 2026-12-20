# Side-Effects Review — Group: tests of the Telegram sender skip its quiet start

**Version / slug:** `group-telegram-origin-tests-skip-quiet-start`

**Change class:** correction — corrects: observed: every test that opens the Telegram sender sits through its 1.25 second quiet start, although only the restart of a sender needs it — surface: a test option shortens that start; the server never passes it and keeps the full pause

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| the Telegram sender's start and the tests that open it directly | telegram-origin-tests-skip-quiet-start.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit. No setting or stored data changes.

## Seen before

- **Searched:** the history of TelegramOriginRuntime.ts and OriginEgressCapacity.ts, and every test that opens the runtime
- **Found:** 2026-09-08 #2010 (the pause was added), 2026-11-21 #3622 and 2026-12-12 #4648 (later changes to the same class, which left the pause as it is)
- **Differs:** none of them let a test shorten the pause

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
