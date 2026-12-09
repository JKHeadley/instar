# Side-Effects Review — focused screens run the tests that list src/

**Version / slug:** `whole-src-scan-tests`
**Date:** `2026-12-08`
**Author:** `Echo`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (6346c3be)

## Summary of the change

Focused screens select tests by import graph and by which tests read a changed file as text. A unit test that lists the files under src/ (readdirSync, glob and the like) and checks each one imports none of them, so a change to an unrelated src/ file never selects it. PR #3824 passed two Mac Mini focused screens and failed the full run in tests/unit/pipeErrorGuard.test.ts for exactly this reason.

Fix: a data file, `tests/whole-src-scan-tests.json`, names the 95 unit tests that list src/. The rule for every focused screen is one line: when any changed path starts with `src/`, add every listed file. A new unit test, `tests/unit/whole-src-scan-tests-ratchet.test.ts`, fails when a unit test lists src/ but is missing from the file, when a listed file no longer exists, or when an entry is duplicated.

The screen itself (mkgroup.sh and mkbundle.sh on the Mac Mini) lives outside this repository. Its change is the one-line union described above, handed to the screen's owner with this change.

## Decision-point inventory

- None in the product. One new test that can fail a run; one data file read by the development-line screen.

## 1. Over-block

The completeness test can fail a change that adds a test whose own temporary folder is named src but is joined onto a variable the rule reads as the repository root (ROOT, repo, root and similar names). The fix is to add that file to the list, which costs a few seconds on each screen that runs it and nothing else.

## 2. Under-block

The rule is static. A test that builds the src path at run time from pieces, or calls a walker in another module with the repository root as an argument, is not detected. Those stay with the full run as today; nothing gets worse.

## 3. Level-of-abstraction fit

The list sits next to tests/rule-tests.json, the existing always-run list for pre-push. It is separate because that list runs before every push and is kept short by failure evidence; this one runs only on focused screens of src/ changes and must be complete.

## 4. Signal vs authority compliance

No runtime authority. The new test is a development check over the repository's own test files.

## 4b. Judgment-point check

None.

## 5. Interactions

- Pre-push smoke and its 80-file cap are untouched; this list is not added there.
- tests/rule-tests.json and the rule-tests-first stage of Local Verify are untouched.
- Screen time: up to 95 more unit files on a focused screen of a src/ change. These tests read files and match text; they take seconds each, against a full run of about 20 minutes that a late failure repeats.

## 6. External surfaces

None. No routes, config, messages, or installed files.

## 7. Multi-machine posture

Not applicable; repository test data only.

## 8. Rollback cost

Revert the commit. The screen's union line reads a missing file as an empty list.

## Conclusion

Smallest change that makes the class visible to the screens and keeps the list complete.

## Second-pass review

**Reviewer:** Scaling the Test Line (CONCUR, message 6346c3be, 22:19 8 Dec, harm-only, one round). It checked that the list and ratchet cannot bypass the full run or block product changes.
