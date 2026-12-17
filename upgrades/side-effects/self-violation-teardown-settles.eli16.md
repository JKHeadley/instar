# A test now waits for its server's request log before deleting its folder (plain-English overview)

**Change class:** correction — corrects: observed: PR #4739 run 933deec0 on head 4b9b1a92 over 64311b97 (16 Dec 2026), integration-1: tests/integration/self-violation-signal.test.ts "GATED: feature fully OFF → /corrections 503 and message still delivers" failed with ENOTEMPTY, rmdir of the test folder's .instar/state, during teardown — surface: one integration test teardown and one route-start record unit test

When the server starts, it opens a small log of the requests it is working on, in the background. One test started a server, made two requests, and deleted its folder without stopping the server first. On 16 Dec 2026 that delete failed with "directory not empty". The likely cause is the log file appearing while the delete was running, but the failed run did not keep the folder, so this is not proven.

Now the test stops its server and waits until that log has finished opening and has nothing left to write. Only then does it delete the folder. If the log is missing or has not settled, the test fails. The server itself is not changed. A new small test checks that the log really does wait for its opening to finish.

## Seen before

- **Searched:** the test name, "directory not empty" and the request log's name in failure records and merged changes (16 Dec 2026).
- **Found:** only this one failure, on 16 Dec 2026.
- **Differs:** first time; the test now waits for the thing it started instead of sleeping longer.
