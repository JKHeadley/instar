# Security tests wait for the real signal, not one second (plain-English overview)

**Change class:** correction — corrects: observed: tests/integration/security-preflight-routes.test.ts failed #4732 (d65aab23, 15 Dec 2026 22:35 PT) at a vi.waitFor using the 1 s default, in a lane part that ran 2274 s, and the same head passed its full rerun at 23:21 PT; inferred, not shown by the saved failure: the wait's 1 s polling expiry passed before the background work it watched (which runs after the trigger route answers) had completed; which step was unfinished is not known — surface: the security preflight tests' waits on the scheduler's background work

Two tests started a job and then gave it one second to finish some background work. One test failed at that one-second wait and then passed when run again. The likely cause, not proven, is that the work took longer on a busy machine. Now they wait for the moment the system itself says the work is done. They check exactly the same things as before.

## Seen before

- **Searched:** "security-review-preflight", "waitFor" and "#4732" in recent failures, records and merged changes (16 Dec 2026).
- **Found:** one of these tests failed on a fixed 1-second wait in #4732 (15 Dec 2026); the preflight itself was added in #3719 (25 Nov 2026). No earlier fix to these waits.
- **Differs:** the tests now wait for the preflight's own capture call instead of a fixed time, so a busy machine cannot make them fail.
