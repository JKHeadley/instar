<!-- bump: patch -->
## What Changed
The end-to-end test for native hook enrollment no longer fails on a busy machine. The test now makes sure each line it appends to the native session log is actually read before it checks the result, and it waits for the "ready" state (and for the challenge route's 204 answer) instead of reading them once. The runtime's background poll briefly marks its cached proof unavailable while each of its reads is in flight, and on a loaded machine a single check could land inside that window. Product code is unchanged.

## Why
Since 9 December this test failed in three full main runs while passing alone each time, and a run that needs a retry cannot set the no-retry baseline that merges are measured against.

## What Stays the Same
The test still proves the same things: the proof is accepted only from the native listener output, ordinary tool text and API replies never count, changed hook settings or a changed guard still drop the state, and a session that never produced a proof still fails (the wait times out instead of passing).

## What to Tell Your User
Nothing needs telling. This makes one internal test reliable on busy machines; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
Failures in local full runs 519bbc78 (expected 200 to be 204), 56ebe967 and 797d1dd3 (expected unknown to be ready), all in the codex-cli case of `tests/e2e/telegram-origin-native-hook.test.ts`, each passing when run alone.
