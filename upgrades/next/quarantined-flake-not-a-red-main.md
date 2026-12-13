<!-- bump: patch -->
## What Changed
Local Verify no longer refuses the alone re-run for a quarantined named flake. A test is quarantined after it is confirmed flaky three times in seven days. Until now its failure was then never re-run alone, so a test that only fails under load and passes alone failed every run that included it for the next seven days. Now a quarantined test that fails in its lane is re-run alone like any other failure: if it passes alone the run is not red, and if it fails alone again the run stays red.

## Why
On 10 December 2026, `tests/integration/conversation-graph-replication-contexts.test.ts` was quarantined at 14:36 PT after its third 180-second timeout under load (it passed alone each time). Main `adc2966c` went red at 15:12 only because that test's re-run was refused, and a red main holds every merge.

## What Stays the Same
The quarantine row, its `named-flake-quarantined` audit event and its owner are unchanged, and every recovery is still listed in the run's flake record, so the flaky test stays reported and owned. The re-run budget, the lane-exit rule and the unreadable-history refusal are unchanged, and each failure still gets at most its one bounded re-run.

## What to Tell Your User
Nothing needs telling. A test already known to be flaky can no longer hold every merge for a week when it passes on its own; it is still tracked as flaky.

## Summary of New Capabilities
No new capability.

## Evidence
Focused cases in `tests/unit/localVerify/orchestrator.test.ts`: a quarantined named test that passes alone gives a successful run with one name-filtered re-run; one that fails alone again stays a failure; a quarantined file with a hook failure takes the whole-file re-run and passes. Not run by the author; the coordinator owns the test slots.
