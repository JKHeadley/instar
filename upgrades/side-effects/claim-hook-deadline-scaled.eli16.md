# A test gives a hook more time on a busy machine (plain-English overview)

**Change class:** correction — corrects: observed: #4727 failed on the Studio at 00:20 on 15 Dec (run 67c64a21) on tests/e2e/claim-intercept-lifecycle.test.ts:1701 with "expected 1 to be +0": the hook had a fixed 3 s limit at a load of about 26, and the same file passed 117/117 alone on the Mini — surface: tests/e2e/claim-intercept-lifecycle.test.ts only

One test runs a small hook program and expects it to finish in 3 seconds. On a busy machine it ran out of time, and the test reported that as an error code, as though the hook had broken. The time limit now stretches when the machine is busy, and if the hook is stopped, the test says plainly whether it ran out of time or was ended some other way. Only the test changes.

## Seen before

- **Searched:** tonight's list of flaky tests.
- **Found:** two other tests failed the same way tonight, racing a fixed clock on a busy machine.
- **Differs:** this is the first fix for this test.
