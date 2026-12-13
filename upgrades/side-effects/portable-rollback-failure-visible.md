# Side-Effects Review — A portable job import that cannot restore a file says which file and why

**Version / slug:** `portable-rollback-failure-visible`

**Change class:** correction — corrects: observed: tests/unit/job-portable-bundle.test.ts "updates a full-size owned file and restores it if journal commit fails" failed on the M5 on 13 Dec 2026 (#4680's run, a full M5 run lost) and 5 Dec 2026 (#4303): after an injected journal failure the 256 KB file kept the new bytes, and JobPortableSync's rollback swallowed the restore error with no record, so the cause could not be read — surface: one catch block in src/core/JobPortableSync.ts and that test's assertion

## What changes

- `src/core/JobPortableSync.ts`, the rollback after a failed import: each file it cannot restore is collected with its error message, and one console.warn names the job, the count and each file with its reason (capped at 2,000 characters). Behaviour is unchanged: the same files are restored or left, rollbackComplete is set the same way, the job is withheld the same way, and the original error is still thrown.
- `tests/unit/job-portable-bundle.test.ts`: the restore assertion carries the warnings in its message, so the next failure names its cause in the run's failure file instead of only "expected B to equal A".

This is the first step of the class fix (Chief 13:25:31: make the swallowed error visible, no blind fix); the fix follows what it names.

## Decision-point inventory
- None added. The catch still decides nothing new; it reports.

## 1. Over-block
None.

## 2. Under-block
None; nothing is allowed that was refused before.

## 3. Level-of-abstraction fit
The warning sits in the one place that knows a restore failed.

## 4. Signal vs authority compliance
A log line only; no gate reads it.

## 5. Interactions
console.warn goes to the server log on an agent. It fires only when a portable import fails AND a restore fails, which is rare and is exactly what an operator needs to see.

## 6. External surfaces
None. The message names a project-relative path and an error message from the bundled helper; no content.

## 7. Multi-machine posture
Same on every machine.

## 8. Rollback cost
Revert one catch block and one assertion message.

## Self-action
unbounded-self-action: n/a. Nothing starts, retries or repeats; one log line per failed rollback.

## Evidence

The M5 failure file for #4680's run (bef70c93): "AssertionError: expected Buffer[ 66, 66, ... ] to deeply equal Buffer[ 65, 65, ... ] at tests/unit/job-portable-bundle.test.ts:218:48". Screen and tsc: added by the Mini screen.

## Seen before

Searched: job-portable-bundle restore | journal commit fails (local verify journal, 2026-12-13)
Found: 2026-12-05, #4303 on the M5, the same file failed once; it passed on #4189, #4120 and #4475.
Differs: this makes the restore failure name its cause; the earlier failure was rerun.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 13:27 PT (dbde9b04): CONCUR from source: the catch still sets rollbackComplete = false, so preserve-and-withhold is unchanged; each unrestored file is recorded as its relative path and error message, never file bytes, in one console.warn capped at 2000 characters; the test spies console.warn only around the failing import and puts the warnings in the assertion message, assertions unchanged. Reading note: the warning also fires when a file legitimately changed after installation, and '(none)' means the restore wrote without throwing yet left the new bytes.
