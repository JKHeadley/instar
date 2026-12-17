# The hook backlog test stops racing a clock (plain-English overview)

**Change class:** correction — corrects: observed: Local Verify run e3144a79 on main 64311b97 (17 Dec 2026 UTC), integration-3: tests/integration/native-hook-events-routes.test.ts "criterion 5b: 5,000 events posted faster than they can be stored leave at most 1,000 pending and count the overflow" failed at its 15 s wait with 18 events pending, and passed twice when re-run alone — surface: one integration test, one new test helper and its unit test

One test floods the server with 5,000 hook events while its storage worker is paused. It checks that at most 1,000 events wait in line and that the rest are counted as dropped, then lets the line clear. It gave the line 15 seconds to clear. On a very busy test machine, 18 events were still waiting when time ran out.

Now the test lets the worker take its turns one at a time, until no turn is left, with no clock involved. It watches the line get shorter rather than assuming every turn helps, because a turn may take nothing on a busy machine. If 100 turns in a row take nothing, the test fails. It still fails if events are left with no turn to handle them, and it still checks that every event is stored or counted. The server itself is unchanged.

## Seen before

- **Searched:** earlier failures of this test, and its history.
- **Found:** (searched 2026-12-16) this one failure. Twice before, the test's wait was changed (0.5 s, then 15 s) after it ran out on a busy machine.
- **Differs:** the test no longer waits on a clock at all.
