<!-- bump: patch -->
## What Changed

Five more test files no longer use fixed process ids that can equal the test's own process. In each, the code under test treats its own process id specially, so a made-up holder id that happens to be the test worker's real id changes the result: a live lock holder reads as dead, a successor's lock is deleted as if it were ours, or an enrollment target is refused. A shared test helper returns a different number when a fixture id would be the test's own process or its parent, and every fixed holder id in those files goes through it. Test files only.

## What to Tell Your User

Nothing. This is internal test reliability.

## Summary of New Capabilities

None.

## Evidence

Read-only exposure triage of 15 candidate files: five exposed (cited source lines ResumeQueue.ts:1175, SingleInstanceLock.ts:420, OriginBrowserEnrollment.ts:49, and the single-instance-lock test seam whose alive set contains process.pid), ten not exposed. No failure of these five has been observed; the change removes the possibility.
