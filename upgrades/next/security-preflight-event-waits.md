<!-- bump: patch -->
## What Changed

Two security-review tests waited up to one second for work that the scheduler does in the background after it answers. One of them failed at that one-second wait on 15 Dec 2026 and passed when the same change was run again. The saved failure does not show why; the likely cause is that the background work took longer on a busy machine. The tests now wait for the scheduler's own signals: the event it records when the job has started, and the event the evidence step records when it finishes. Every check is the same as before, and the tests' two-minute limit still catches a real hang.

## What to Tell Your User

Nothing changes for users. Two tests no longer depend on a one-second clock.

## Summary of New Capabilities

None for agents. The shared test rig tests/helpers/security-preflight.ts gains untilEvent(type, count) and eventCount(type).

## Evidence

Observed: on #4732 (d65aab23) the file failed at a vi.waitFor using the 1 s default while its lane part ran 2274 s, and the same head passed its full rerun. Inferred, not shown by the saved failure: the wait's 1 s polling expiry passed before the background work had completed; which step was unfinished is not known. Seven vi.waitFor calls are replaced, five in the unit file and two in the integration file. The source shows why waiting on events is sound:
- the trigger route answers before the spawn finishes, because triggerJob calls spawnJobSession without awaiting it;
- job_triggered is appended in the same synchronous spawnPromise.then block (JobScheduler.ts ~3289 to 3366) that reads the preflight switch and starts the detached capture;
- the capture's outcome is appended as security_review_preflight when it settles.
