# Side-Effects Review — Group: due timers survive a reload, Node 20 intake test, Telegram tests skip the quiet start

**Version / slug:** `group-due-timers-node20-intake-telegram-quiet-start`

**Change class:** correction — corrects: observed: a catalog reload in one job callback cancelled a second job due in the same minute; one signed-intake test failed on GitHub's Node 20 jobs; and every Telegram sender test waited through the 1.25 second quiet start — surface: the scheduler keeps a due timer across a live reload, the test uses a local promise helper, and a test-only option shortens the quiet start (the server never passes it)

## What this composition holds

| Member | Record | Original |
|---|---|---|
| the job scheduler keeps a due timer across a reload, with its unit and integration tests | keep-due-timers.md | #4865 |
| one signed-intake integration test runs on Node 20 | signed-intake-test-node20.md | #4868 |
| a test-only option shortens the Telegram sender quiet start in two source files, with its tests | telegram-origin-tests-skip-quiet-start.md | #4871 |

Each member keeps its own record, with its decision points, its seen-before search and its rollback, unchanged.

## Decision points
- **Grouping:** the three were published singly and admitted on 2026-12-20, then grouped that day with a fourth member (#4875). That group failed full verification because of the fourth member's own change (the browser-lane warm-up), not because of the grouping, so the fourth member was removed and is repaired on its own. These three are rebuilt as one change on the same terms: one combined read by Ladder Operations, one screen of the union of their tests, one admission. The originals stay open until this lands.
- **Shared files:** none. The three change disjoint paths (src/scheduler, src/messaging/telegram-origin, and separate test files), checked by Ladder Operations.
- **Base:** main at the cut, the commit's only parent. The members were merged onto it in the order of the table, without a conflict.

## Self-action
unbounded-self-action: none; no new controller, loop or timer. Each member declared none in its own record.

## Signal vs authority
No authority added. Only the scheduler change touches production behaviour, and it keeps a timer that was already due; the Telegram option is read only by tests.

## Multi-machine posture
Unchanged. Each machine's scheduler keeps its own due timers, as before; the test changes do not run in production.

## Rollback cost
Revert the commit, which undoes every member. No stored data changes shape.

## Seen before

- **Searched:** each member's own seen-before search (kept in its record), and the open and recent pull requests touching the same paths.
- **Found:** 2026-12-20 #4875 (the group of four that held these three plus the browser-lane warm-up; its full verification failed in that fourth member); 2026-12-20 #4865, #4868 and #4871 (these members, published singly); 2026-12-20 #4850 (added the signed-intake test); 2026-09-08 #2010 (the Telegram quiet start was added)
- **Differs:** #4875 also carried the browser-lane warm-up, which this change leaves out; none of the others combines these three.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Each member was read on 2026-12-20; the combined read on this commit is recorded in the pull request's description.
