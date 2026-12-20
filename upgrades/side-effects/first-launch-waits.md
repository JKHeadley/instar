# Side-Effects Review — three tests give a newly written program time to start

**Version / slug:** `first-launch-waits`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: three tests failed on the Studio on 20 December because each allowed a newly written program a short fixed time to start and answer — surface: one test launches the program once beforehand and all three use the shared load-scaled wait within a stated test limit
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: three test files, undone by a revert.

On macOS the first launch of a newly written program is much slower than the next ones: 128 to 277 ms against 25 to 27 ms in four tries on a fairly quiet Studio, and more than 10 s in a screen on a busy one. Three tests gave it a short fixed time.

- **The adapter suite test** gave up on a version after 5 s. The product allows 10 s, and after that it keeps "no version" for an hour, so a longer wait alone is not enough. The test now launches the program once itself, for at most 60 s by default, and then waits 15 s by default.
- **The tunnel test** gave up on an install after 10 s. The product allows 60 s for this launch. Its cleanup then removed the folder under the running install, which produced a second, misleading error. The wait is now 30 s by default, and a start that is rejected ends the wait at once with its own reason. The three tests that do this launch get a limit of 90 s, so the push config's 10 s cannot cut the wait short.
- **The command guard test** stopped each run of the guard after 5 s. One harmless command then had no exit code, which the test read as a refusal. The limit is now 15 s by default, and each case gets 90 s because one case runs the guard four times.

Every assertion stays.

**Evidence:** By hand on the Studio, with the product's own code. (1) A stand-in whose first launch takes 12 s: with the old wait, and with only a longer wait, the version never came; with one launch beforehand it came in 52 ms. (2) A tunnel program that answers after 12 s: the install succeeded after 12.7 s; with its folder taken away at 10 s, as the old test's cleanup did, the install was rejected with the very message the screen recorded.

**Not known:** how long the launches took in the failed check of main. That a slow start caused the guard test's failure is inferred: no exit code is what its own 5 s limit produces. What holds a first launch on this machine was not measured.

**Not run yet:** the three tests in the real test runner.

## Decision-point inventory

None added or changed.

## 1. Over-block

None.

## 2. Under-block

**A product whose first launch is always slow would no longer fail here.** That time belongs to the machine. A launch that never answers, or answers wrongly, still fails the same assertions.

## 3. Level-of-abstraction fit

The change is in the three tests that failed. The shared helper already exists.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **The extra launch** passes `--version`, which ends before the stand-in writes anything, so the list of keys seen later is unchanged.
- **Both configs agree.** Every test that uses a longer wait states its own limit and gives the same number to the helper, so the waits are the same under the push config and the full-run config.
- **A hanging guard** still fails its test, after 15 s instead of 5. The guard's own time limit is proved in another file, which is unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a test run has no state to share between machines.

## Self-action

unbounded-self-action: none.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of the three tests, the record of past full runs, the Studio's screen receipts, and the comments in the two product files
- **Found:** 2026-11-10 commit 750d44847a (the adapter test was added with its 5 s wait); 2026-12-08 #4426 (the tunnel test was added with its 10 s waits, and the product got a 60 s limit for this launch); 2026-12-20 (a check of main failed on the adapter test and the guard test, a screen of another change on the tunnel test); 2026-12-20 #4853 (took the guard's 4 s lookup budget out of the guard test and kept the test's own 5 s limit)
- **Differs:** this is the first change to these three limits; #4853 changed another clock in the guard test

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
