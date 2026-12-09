# Side-Effects Review — the feedback executor test harness removes its attempt temp folders

**Version / slug:** `feedback-harness-attempt-tmp-cleanup`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures, helper fbtmp)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (6346c3be)

## Summary of the change

Test-only. `tests/fixtures/feedbackExecuteHarness.ts` wraps the harness `cleanup()`: before the base cleanup closes the stores, it lists every execution row the harness made and removes each row's attempt temp folder (`h.exec.attemptPaths(row).tmpDir`, the executor's own single derivation) with `SafeFsExecutor.safeRmSync`. New tests in `tests/unit/feedback-factory/execute-attempt-tmp-cleanup.test.ts`.

**Why.** Attempt temp folders are `fb-<10 hex>` under the shared system temp root (`/private/tmp` on macOS), on purpose (see `shortAttemptTmpDir` in `src/feedback-factory/execute/attemptFs.ts`). A test's own temp home is under `os.tmpdir()`, so removing it never reached them, and Local Verify's per-lane temp cleanup never saw them either. Any attempt a test left running, held or in `pr-open` before cleanup kept its folder until the executor's 14-day sweep. Measured 2026-12-08: 2,872 such folders under 3 days old on the Mac Studio, with free disk at 22 GiB against a 23 GiB refuse line. Harm prevented: the disk filling and the test machine refusing work.

**Production.** Not changed. The executor already removes an attempt's temp folder whenever the attempt ends: `endAttempt` → `cleanup` on every failed or stopped attempt, and `cleanup` directly after a PR opens. The new tests pin both. The only production cases that keep a folder are deliberate (a publish with an unknown outcome is held with its clones as evidence) or a killed process, which the existing 14-day sweep covers.

## Decision-point inventory

None added. The harness removes only folders whose names derive from its own agent home.

## 1. Over-block

Not applicable: nothing is blocked.

## 2. Under-block

A folder from a test process killed before cleanup still waits for the 14-day sweep. That is rare next to the per-test leak this removes.

## 3. Level-of-abstraction fit

The removal sits in the one harness that six test files share, so every caller is covered without editing each test.

## 4. Signal vs authority compliance

No authority is added or removed.

## 5. Interactions

- Folder names are scoped by agent home (each harness has a fresh `mkdtemp` home), so a parallel test's live folder is never touched; a test pins this with two harnesses running the same item.
- A second `cleanup()` on the same harness (several tests call it explicitly and again in `afterEach`) finds the store closed and removes nothing; a test pins that it does not throw.

## 6. External surfaces

None. No route, config, message or agent-installed file changes.

## 7. Rollback cost

Revert the one fixture hunk and delete the new test file.

## Second-pass review

**Reviewer:** Scaling the Test Line (CONCUR, message 6346c3be, 22:19 8 Dec, harm-only, one round). It checked that the harness derives each temp path from its own attempt rows and agent-home scope, so another harness's folder and real agent evidence are untouched.
