<!-- bump: patch -->
## What Changed
A local verify run can now be given an attempt id. With one, the run keeps its clone, checkout, reports and kept-failure list in a private folder that it claims exclusively before it starts. A second run on the same commit then cannot remove the first run's files. An id can be used only once. Cleanup removes only the folder this run created, after checking it is still the same folder. Nothing passes an attempt id yet, so every verify behaves exactly as before. This is groundwork for running two verifies on one machine.

## What to Tell Your User
Nothing changes yet. This prepares the test line to run two checks on one machine at the same time, which would roughly halve the wait when changes queue up.

## Summary of New Capabilities
- `VerifyRunInput.attemptId` (optional): one verify attempt gets a private, exclusively claimed folder under the verify root.

## Evidence
The new unit tests use real folders in a temporary home. They cover: two attempts on one head, cleaned up in either order; the default run's files and kept list left untouched; a duplicate id refused before any set-up; a root swapped for a symlink to a sibling mid-run; reused ids; existing roots; and symlinked parents. They also cover a failure after the checkout, a root swapped for a link to a sibling after the checkout, an overfull kept list naming a sibling's checkout, a path that cannot be resolved, a dangling link to an absent sibling file, a checkout replaced by a link to a sibling, and a link inside the run's own temp folder. Removing any single safeguard (the claim, the removal check, the early cleanup refusal, the checkout-path check, the scoped operations, the end-of-attempt removal, the fail-closed resolution, the dangling-link refusal or the resolved temp allowance) makes at least one of these tests fail.
