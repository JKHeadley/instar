# A test gives the sign-in guard more time to start (plain-English overview)

**Change class:** correction — corrects: observed: main's full run on 7b7cc6c4 at 20:52 on 19 Dec failed in tests/unit/signin-profile-guard.test.ts on a loaded Studio, and the same file passed 28 of 28 in six lone runs on the Mini, three on 7b7cc6c4 and three on dc108dfd — surface: tests/unit/signin-profile-guard.test.ts and its advisory deadline baseline only

One test checks the sign-in profile guard by starting it as a separate small program and waiting up to 3 seconds for it to answer. On a busy test machine, just starting that small program can take longer than 3 seconds. When that happens, the program is stopped before it can answer and the test fails, even though the guard itself works. A failure in this test stopped main's full test run at 20:52 Pacific on 19 Dec, and each such failure closes publishing for about an hour.

The test now uses the shared test time limit, the same one another hook test has used since 15 Dec. It multiplies the requested 3 seconds by a set factor, 3 by default, so the limit is 9 seconds. A guard that answers quickly still finishes at once; only a slow start gets more room. A guard that really hangs still fails the test, because the limit stays well inside the test's own time limit. The guard, and what the test checks about it, are unchanged.

The cause of that failure is inferred, not proven. The run's log names only the file. An earlier failure of the same test returned no exit status, which is consistent with the program being stopped by the time limit but does not prove it.

## Seen before

- **Searched:** the record of flaky tests and earlier fixes that use the shared time limit.
- **Found:** this test failed main at 00:40 UTC on 19 Dec (the afternoon of 18 Dec, Pacific) with a result consistent with a timeout, and the flaky record also has a sighting of it on 15 Dec. The claim-intercept hook test had the same kind of fixed limit and got the same fix on 15 Dec.
- **Differs:** this is the first fix for this test.
