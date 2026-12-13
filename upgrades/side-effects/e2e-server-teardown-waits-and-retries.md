# Side-Effects Review — A real-server e2e teardown waits for the server and retries its temp folder removal

**Version / slug:** `e2e-server-teardown-waits-and-retries`

**Change class:** correction — corrects: observed: tests/e2e/job-launch-lifecycle.test.ts failed the whole file in afterAll with ENOTEMPTY on its temp folder after all 7 tests passed, on the Studio on 13 Dec 2026 (#4680's stacked run, 38 Studio minutes thrown away) and on 6 Dec 2026 (a main run) — surface: one e2e file's teardown and a new test helper, no shipped file

## What changes

The teardown sent SIGTERM, waited up to 6 s, sent SIGKILL and did not wait for the exit, then removed the temp folder with SafeFsExecutor's default retry (10 x 100 ms). Something was still adding entries after that second, so the removal failed and the file failed.

- `tests/helpers/stopAndRemove.ts` (new): `stopChildAndWait` sends SIGTERM, waits up to 6 s, then SIGKILL, and waits for the exit event in both cases (up to 5 s more). `removeTempTree` retries the removal every 250 ms on ENOTEMPTY or EBUSY for up to 10 s; if the folder still has entries then, it prints a warning naming the newest 20 entries left (so the late writer can be named next time) and returns instead of failing the file. Any other error still throws.
- `tests/e2e/job-launch-lifecycle.test.ts`: afterAll uses both; the hook limit goes from 30 s to 45 s to fit the waits.

Other e2e files that boot a real server: test-agent-leak-guard-lifecycle runs it with spawnSync (waits by design); launchd-node-boot-wrapper only passes the words to a wrapper. Neither kills a running server before removing a folder, so neither changes here.

## Decision-point inventory
- One: a temp folder that still has entries after 10 s is a warning, not a file failure. The 7 tests' own verdicts are unchanged.

## 1. Over-block
None.

## 2. Under-block
A folder that never empties is no longer a failure. It is printed with its newest entries, and the verify run removes its own temporary root afterwards. A test of leaked processes is test-agent-leak-guard-lifecycle's job, unchanged.

## 3. Level-of-abstraction fit
A test helper beside the other test helpers; only the file that kills a live server uses it.

## 4. Signal vs authority compliance
No change.

## 5. Interactions
None outside this file. The hook may take up to about 36 s in the worst case (6 + 5 + 10 + 5 + 10), inside its 45 s limit.

## 6. External surfaces
None.

## 7. Multi-machine posture
Same on every machine; the failure was seen on the Studio only (it passed 5 of 5 on the M5 on 6 Dec).

## 8. Rollback cost
Revert one test file and one helper.

## Evidence

The 13 Dec failure record (.local-verify-failures.json of #4680's run): "7 passed; cause: hook or suite error ... ENOTEMPTY: directory not empty, rmdir '/private/tmp/lv-tmp-.../instar-e2e-job-launch-...'". Type check and screen: to be added by the Mini screen.

## Seen before

Searched: job-launch-lifecycle ENOTEMPTY | e2e teardown temp folder (Turns schedule and this ledger, 2026-12-13)
Found: 2026-12-06, a Studio main run red on job-launch-lifecycle once; it passed 5 of 5 on the M5 the same day and was put on the Small Failures class list.
Differs: this closes it at the teardown instead of rerunning.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 12:58 PT (f03840a0): CONCUR from source: the exit listener is registered before SIGTERM, an ended child returns early, the teardown now waits up to 5 s after SIGKILL; removeTempTree retries only ENOTEMPTY and EBUSY and throws on any other error; a leftover temp folder after 10 s is a warning, not a file failure, agreed, on the condition that a warning naming a still-running process's files is treated as a bug of its own.
