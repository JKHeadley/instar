# Side-Effects Review — Whole-src ratchet: a src file passed as separate join arguments is a file read, not a walk

**Version / slug:** `ratchet-src-file-args`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Version Compatibility (non-author)`

**Change class:** correction — corrects: observed: pull request 4704 failed its full run (14 Dec) because the whole-src ratchet counted a test that lists only its own temp folders and reads one src file, passed as separate join arguments, as a walk of src — surface: tests/unit/whole-src-scan-tests-ratchet.test.ts only (the ratchet's text heuristic and its own cases)

## Summary of the change

The ratchet decides by text whether a unit test walks src/: a directory-listing call plus a quoted src directory anywhere in the file. A quoted file path such as 'src/core/x.ts' is already excluded, but the same file written as separate join arguments (the src folder, then 'core', then 'x.ts') still matched, so a test that lists only its own temp folders and reads one src file counted as a walker and had to be listed. That failed pull request 4704's full run. This change removes such a sequence, ending in an argument with a file extension, before the src-directory match. A src folder written as separate arguments without a file at the end still counts.

**Proportion:** Tier 1, 1 test file (one regex, one replace, four cases), 1 commit.

## Decision-point inventory

- `walksSrc` — modify — a src file passed as separate join arguments no longer counts as a src directory.

## 1. Over-block
Fewer false walkers: measured on main 30189f84, 7 listed files stop matching (all list only their own temp folders and read one src file); they stay listed on purpose: each reads its named src file by path, which neither the screen's import following nor its name match finds, so the list is what brings them into a focused screen when that file changes; removing them would reopen the pipeErrorGuard kind of miss.
## 2. Under-block
A real walker is still counted if it names the src folder without a file at the end anywhere in the file; the cases check join(ROOT, src) and join(ROOT, src, 'server'). A walk written only as separate arguments ending in a file name is not a walk.
## 3. Level-of-abstraction fit
The change is in the one function that judges a walk, beside the existing fixture-join exclusion.
## 4. Signal vs authority compliance
- [x] No — a test-selection list check, not a runtime decision.
## 4b. Judgment-point check (Judgment Within Floors standard)
A text heuristic by design (the file says why); this narrows one known false positive.
## 5. Interactions
The list (tests/whole-src-scan-tests.json) is unchanged. The screen builder adds this test whenever a unit test changes (installed 14 Dec).
## 6. External surfaces
None.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface — not applicable.
## 7. Multi-machine posture (Cross-Machine Coherence)
Not applicable; a test file.
## 8. Rollback cost
Low; revert restores the wider match.

## Seen before

- **Searched:** the ratchet's history (it started from the pipeErrorGuard miss, 7 Dec) and its existing cases, which already exclude a quoted single-file path under src.
- **Found:** 2026-12-14, pull request 4704 failed on server-commands.test.ts for this pattern; 7 files already on the list (for example host-semaphore-core and upgrade-guide-check) match only this pattern, so the same false positive was paid for by listing them.
- **Differs:** the earlier exclusion covered one quoted path ('src/core/x.ts'); this one covers the same file read written as separate join arguments, and keeps a folder written that way counted.

## Conclusion
A narrow fix to a test-selection heuristic that cost one publish tonight, checked against every unit test file on main.

## Second-pass review

**Reviewer:** Version Compatibility (non-author), 14 Dec 05:13 PT, CONCUR: replica re-run on the member tree (97 to 90 walkers, the 7 that drop each read one named src file and list only temp or fixture folders); a src file written as separate join arguments is removed only as that span, so any other src mention still counts; no unit test derives a walked folder from a joined src file path.

## Evidence pointers
- Replica (the file's own regexes, applied outside the suite to all 4736 unit test files on main 30189f84): walkers 97 before, 90 after; the 7 that stop matching are all on the list; the 6 cases (2 new false, 4 true including 2 new) give the expected answers.

## Class-Closure Declaration (display-only mirror)
No agent-authored-artifact defect — not applicable. No self-triggered controller is added or modified.
