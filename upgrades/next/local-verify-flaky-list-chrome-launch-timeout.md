## What Changed

The reviewed unsteady-test list (tests/flaky-list.json) has its first seven entries: the real-Chrome tests, each only for a Chrome launch timeout. A change whose run hits that timeout in one of them gets three solo reruns of the file instead of a failed run. Any other error, or a change to the Chrome code or the browser test lane, still fails as before.

## What to Tell Your User

A slow Chrome start on a busy test machine no longer throws away a whole test run.

## Summary of New Capabilities

None. The list and its rescue already existed; this gives it data.

## Evidence

The list had been empty since 13 December. Chrome launch timeouts are on record on main on 6 and 9 December and in a change's run on 18 December.
