# A safety-guard test stops failing on a busy machine (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 the rerun of a group change failed only on tests/unit/dangerous-command-guard-fail-closed.test.ts 'a checks lookup that hangs is refused within the 5-second engine limit' (expected 5020 to be less than 5000) on a loaded machine; the bound equalled the limit it measures — surface: tests/unit/dangerous-command-guard-fail-closed.test.ts, the gate's fail-closed cases for both rendered guard copies

One test checks that the safety guard gives up on a stuck GitHub lookup in time. It timed the whole run against exactly the 5-second limit, so a busy machine failed it by 20 milliseconds and held up a landing. The test now allows a stated extra second and a half. So that the extra time cannot hide a real problem, a second check reads the guard itself and confirms its own deadline stays under 5 seconds.

## Seen before

- **Searched:** the guard's other timing tests.
- **Found:** one other timed case, which already had room to spare.
- **Differs:** this was the only one with no room at all.
