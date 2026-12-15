# Side-Effects Review — a verify attempt can own a private root (opt-in, dormant)

**Version / slug:** `local-verify-attempt-isolation`
**Date:** `2026-12-14`
**Author:** `echo (Version Compatibility)`
**Second-pass reviewer:** `Scaling the Test Line (non-author static read)`
**Change class:** capability — ladder: not applicable: dormant groundwork, nothing passes an attempt id yet, so no run takes the new path until a later change wires it

## Summary of the change

This is a Tier 1 change. It touches 3 code files: a new `src/localVerify/attemptRoot.ts`, an edit to `src/localVerify/orchestrator.ts`, and a new `tests/unit/local-verify-attempt-isolation.test.ts`.

Today a second verify run on the same head removes the first run's checkout and reports, because both use `.verify/runs/<sha12>` and `.verify/reports/<sha12>` (Scaling's capacity page, orchestrator.ts 697-728). That makes two runs on one machine impossible.

This change adds an optional `attemptId` on `VerifyRunInput`:
- **Paths.** With an attempt id, `verifyPaths` puts the clone, checkout, reports, kept list and durations file under `.verify/attempts/<id>/`. The verify root stays the boundary of the file and git executors, so neither executor changes.
- **The claim.** Before any set-up, sampling or cleanup, the run claims the attempt:
  - an O_EXCL used-id marker `attempts/<id>.used`, never removed, so an id is used once;
  - a non-recursive mkdir of the root;
  - a refusal of any symlink or non-directory at the verify root, `attempts/` or the root.
  A refused claim throws before any seam is touched, so a losing duplicate never reaches the cleanup that would remove the winner's files.
- **Scoped operations.** For an attempt, the run's file and git seams are wrapped (`attemptScopedSeams`). Every write, directory creation, removal and `git worktree add/remove` is refused (logged as `attempt-scope-refused`, then thrown) unless its target lies in the attempt's root or in a temp folder this run made. This covers set-up, the orphan sweeps, the measurement checkout, eviction from the kept list and the fallback removal, not only the final cleanup. Each check runs again on every call: the same directory (device and inode), at the same real place, with no symlink from the verify root down. The target must resolve inside the root. A path that cannot be resolved for any reason except a genuinely missing name fails closed, and a dangling link is refused, never treated as a missing name. The temp allowance uses the same resolved containment: a link inside the run's own temp folder that points elsewhere is not covered.
- **Cleanup.** At the start of cleanup the root and the run's checkout path are both checked again. If it is no longer this attempt's, nothing is written, kept or removed under it, its path is never reported as kept, and `attempt-cleanup-refused` is logged.
- **End of the attempt.** A finished attempt that kept nothing removes its own root, clone included; its used-id marker stays. A failed attempt keeps its root, so the checkout, failure evidence and raw reports stay.

Without an attempt id every path and every cleanup step is exactly as before. Nothing passes an attempt id yet; dispatch and publication are unchanged.

Effort: one design exchange with Scaling (scope, then one required change to cleanup ownership) and one implementation round.

## Decision-point inventory

- The attempt claim (refuse a reused id, an existing root, or a symlink): **add**. It runs only when an attempt id is passed.
- The cleanup removal check for an attempt: **add**. It only narrows what an attempt may remove.

## 1. Over-block

With an attempt id, a run is refused when its id was used before, even if the earlier root was removed; that is intended, so ids are never reused. A root whose identity changed mid-run is left in place, not removed. Without an attempt id nothing is refused.

## 2. Under-block

- Attempt roots of failed attempts stay until a person or a later sweep removes them. The default orphan sweep never enters `attempts/`, and no reaper change is made. Disk use from kept failed attempts is therefore not bounded yet. This matters only once something passes attempt ids.
- An attempt does not sweep leftover `lv-tmp-` temp folders or other runs' checkouts: the scoped seams refuse those removals. Runs without an attempt id still sweep them as before.
- Fixed ports and sockets shared by two concurrent runs (Scaling's page names port 5677) are not addressed. Dispatch must not start two attempts until that is checked.

## 3. Level-of-abstraction fit

Right layer: the run's own path map and cleanup. The executor boundary (the verify root) is unchanged, as Scaling required.

## 4. Signal vs authority compliance

Compliant. The claim and the removal check only narrow what a run may create or remove. They hold no authority over verdicts, merges or messages.

## 4b. Judgment-point check

None. These are filesystem identity checks.

## 5. Interactions

- The lv-tmp sweep, the shared Chrome lock and the reaper are unchanged.
- The default run's orphan sweep lists `.verify/runs` only, so it never sees attempt checkouts.
- An attempt's sweep lists only its own `runs/`.

## 6. External surfaces

None until something passes an attempt id.

## 6b. Operator-surface quality

Not applicable.

## 6c. Delight the user

Not applicable.

## 7. Multi-machine posture

Machine-local by design: each machine's verify root and attempts are its own.

## 8. Rollback cost

A revert. A machine that ran attempts would keep `.verify/attempts/` folders, which nothing else reads.

## Seen before

- **Searched:** Scaling's capacity page for the 14 Dec M5 run (the shared checkout and report paths); `runFailedFileDiagnosis.ts` (`failedFileRunPaths`, an existing per-attempt private root under `.verify/diagnosis/<attemptId>`); the SafeFs and SafeGit carve-outs (`isWellFormedLocalVerifyRoot`).
- **Found:** the diagnosis path already gives each attempt a private root under the verify root. The ordinary verify run had none.
- **Differs:** this change gives the ordinary verify run the same kind of root, opt-in, plus an exclusive claim, a used-id marker and an identity check before removal.

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author). CONCUR on revision three by static read. The exclusive claim precedes cleanup; the retention and removal checks cover the checkout and sibling cases; the tests cover dangling links and temp paths. This covers dormant path isolation only. It gives no permission to dispatch two runs.

Scaling agreed the scope on 14 Dec 2026 and required an exclusive claim before set-up and cleanup, an identity and containment check before removal, no cleanup by a losing duplicate, and a used-id marker. Round 1 was held on two unguarded cleanup paths (evidence and raw-report writes before any ownership check; kept-list eviction reaching outside the root). Round 2 scoped every file and git operation of the attempt and was held on three narrow points (a dangling link read as a missing name, a replaced checkout path, a lexical-only temp allowance). Round 3 closes all three, each with a canary test.
