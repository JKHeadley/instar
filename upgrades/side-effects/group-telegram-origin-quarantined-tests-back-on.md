# Side-Effects Review — Group: six quarantined Telegram origin tests run again

**Version / slug:** `group-telegram-origin-quarantined-tests-back-on`

**Change class:** capability — ladder: not applicable: no config flag, six existing tests that were switched off run again

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/integration/telegram-origin-routes.test.ts (five cases) and tests/unit/telegram-origin/origin-service.test.ts (one case): the skip marks are removed, and the update notice case follows the route's present rule | telegram-origin-quarantined-tests-back-on.md | the two changed test files through Turns; receipt named in the description |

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

- **Searched:** issue #2088 and the time limits the shared test setup gives these stages
- **Found:** the setup has carried longer limits since #3153 and #3157
- **Differs:** the skip marks come off and one case follows a later route change; no limit changes

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

Ladder Operations passed the change for draft checks on 2026-12-20 (51937c75). Its stated limit: this does not prove the original cause, and issue #2088 stays open until all six run and pass in a full run. After that review the first focused run failed one case, the update notice, and its body was corrected. The new read is recorded in the description.
