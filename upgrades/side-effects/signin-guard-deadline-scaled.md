# Side-Effects Review — sign-in guard test child deadlines scale with load

**Version / slug:** `signin-guard-deadline-scaled`
**Date:** `2026-12-19`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Ladder Operations (non-author)`

**Change class:** correction — corrects: observed: main's full run on 7b7cc6c4 at 20:52 on 19 Dec failed in tests/unit/signin-profile-guard.test.ts on a loaded Studio, and the same file passed 28 of 28 in six lone runs on the Mini, three on 7b7cc6c4 and three on dc108dfd — surface: tests/unit/signin-profile-guard.test.ts and its advisory deadline baseline only

Test-only. The sign-in profile guard hook itself is unchanged.

## Summary of the change

The test runs the guard hook as a child process with a fixed 3-second limit in three places: the shared run() helper, the unparseable-event case and the internal-error case. A loaded machine can take longer than that just to start a node child, so a healthy hook was killed and the test read the kill as a failure. All three limits now go through the shared load-scaled waitDeadlineMs(3000) from tests/helpers/loadScale.ts, the same shape the claim-intercept hook test uses (claim-hook-deadline-scaled). The advisory fixed-deadline baseline drops this file's entry (3 to 0) and its total from 829 to 826.

## Decision-point inventory

None in production.

## 1. Over-block

None.

## 2. Under-block

A hook that really hangs still fails: it has to outlast the scaled limit, which waitDeadlineMs caps at 80 percent of the 120-second test timeout. With the default scale of 3 the limit is 9 seconds. A test that calls the hook several times can, in that failure case, report a test timeout instead of the assertion; a healthy hook is unaffected.

## 3. Level-of-abstraction fit

Test file only, using the existing shared helper.

## 4. Signal vs authority compliance

No gate.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

No fixed sleep is added, so the fixed-wait ratchet is unaffected. The advisory deadline count for this file goes from 3 to 0, and the baseline is lowered in the same change, as the ratchet asks. No assertion is changed, removed or skipped.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

None.

## 8. Rollback cost

Revert the commit.

## Migration parity

None needed: test only.

## Unverified, stated plainly

The 20:52 run's log records only the file (file-failed:tests/unit/signin-profile-guard.test.ts:1), not the assertion. The Local Verify flaky history holds an earlier main failure of the same file at 00:40 UTC on 19 Dec, in the spending-refusal case: "expected null to be 2". A null exit status is consistent with the 3-second limit killing a slow child, though a spawn failure or another signal can also give null. The flaky history also records a sighting on 15 Dec. That the 20:52 failure had the same cause is inferred from this, the load at the time, six lone passes on the Mini and main's green rerun at 21:51; it is not proven.

## Seen before

- **Searched:** the fixed-deadline baseline and the side-effects records that use waitDeadlineMs.
- **Found:** this file's own main failures in the Local Verify flaky history, 2026-12-15 and 2026-12-19 ("expected null to be 2", consistent with a timeout); and 2026-12-15, claim-hook-deadline-scaled: the claim-intercept hook test failed on a loaded Studio with a fixed 3-second hook limit and passed alone on the Mini.
- **Differs:** first fix for this file; same class of a child-process limit racing a loaded machine.

## Conclusion

The test no longer fails a healthy guard hook on a busy machine; a hook that really hangs still fails.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 19 Dec 2026: PASS, static. Verified the bundle, parent and tree, the exact three waitDeadlineMs substitutions and the import, no assertion change or retry, and the baseline sum of 826. Concurs under the Chief's ruling that moving fixed limits onto the existing load-scaled helper is the class fix.
