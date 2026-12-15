# Side-Effects Review — sweep of finished verify-attempt roots (dormant)

**Version / slug:** `local-verify-attempt-sweep`
**Date:** `2026-12-14`
**Author:** `echo (Version Compatibility)`
**Second-pass reviewer:** `Scaling the Test Line (non-author static read)`
**Change class:** capability — ladder: not applicable: dormant groundwork, it runs only inside a run that has an attempt id, and nothing passes one yet

## Summary of the change

This is a Tier 1 change, stacked on `local-verify-attempt-isolation`. It touches 4 code files: `src/localVerify/attemptRoot.ts`, `src/localVerify/orchestrator.ts`, `src/localVerify/orchestratorSeams.ts` (a fresh-read `inUseNow` seam), and a new `tests/unit/local-verify-attempt-sweep.test.ts`.

A failed attempt keeps its private root, with its checkout, failure evidence and raw reports. An attempt cut short (a restart or a crash) never reaches its own cleanup. Without a sweep these roots would pile up on disk once attempt ids are assigned.

`sweepAttemptRoots(verifyRoot, ownId, keep, deps)` runs in a run that has an attempt id, during set-up, next to the existing orphan sweep:

- **Candidates.** A root is a candidate only when:
  - its name is a trusted attempt id;
  - it is a real directory (not a link) under a real `attempts/` folder;
  - its used-id marker exists.
  The sweeping attempt's own root is never a candidate.
- **Over.** A candidate counts as over only when the process named in its marker is gone AND no running process uses the folder (the existing `inUse` seam).
  - The marker is opened without following a link and without blocking, so a FIFO cannot stall the sweep. It must be a regular file holding exactly the claim's line: a pid from 1 to 4,194,304, a space, an ISO time that reads back unchanged (no month 13, no 31 February) and a newline.
  - Only ESRCH from signal 0 proves the owner is gone. EPERM, an invalid pid and any other error count as running.
- **Kept and listed.** These roots are kept, with a reason in the log:
  - a missing, linked or garbled marker (owner unknown);
  - a running owner;
  - a folder in use, or whose use cannot be read.
- **Removal.** Of the roots that are over, the newest `keepFailedWorktrees` (3, the same cap as today's kept list) are kept. The rest are removed oldest first. Just before each removal, everything is read again and any uncertainty keeps the root. The order matters:
  - first, whether a process uses the folder, from a process view read at that moment (`inUseNow`), not the cached view of the first pass. This scan can take seconds, so it comes first;
  - then the short checks, immediately before the removal: the root's device, inode and real place; the marker's device, inode and pid; whether the owner is running.
- **Used-id markers.** They are never removed, so an id stays used.
- **Removal path.** Removals go through the run's ordinary `removeTree` seam, which is scoped to the verify root. The call is made before this run's own seams are scoped to its attempt root.
- **When it is skipped.** Without the folder-use seam the sweep does not run. A run without an attempt id never sweeps.

The design differs from the plan I sent the Chief in one way. Instead of an age floor, the sweep reads the owner's process id from the used-id marker, which the claim already writes. A live owner is never swept, however old its root. A dead owner's root goes as soon as nothing uses it, beyond the newest three. Process-id reuse can only make a finished root look running, which keeps it: the safe direction.

## Decision-point inventory

- The attempt sweep's keep or remove decision: **add**. It runs only in an attempt run, and only removes roots that are over beyond the newest three.

## 1. Over-block

A finished root whose owner's process id has been reused by an unrelated live process is kept until that process ends. It is never removed early.

## 2. Under-block

- Roots stay when no attempt run happens. Without later attempt runs, the last ones are never swept.
- A root whose marker was lost is kept forever and listed with reason `owner-unknown`.
- Used-id markers are a few bytes each and are never removed.

## 3. Level-of-abstraction fit

Right layer: next to the existing orphan sweep in the run's set-up. It uses the same seams and is scoped to the same verify root.

## 4. Signal vs authority compliance

Compliant. It removes only roots this verifier created, under identity checks. It holds no authority over verdicts, merges or messages.

## 4b. Judgment-point check

None. These are filesystem and process checks.

## 5. Interactions

- The existing orphan sweep, the lv-tmp sweep, the kept-failed list and the default run are unchanged.
- The attempt-scoped seams from the isolation change still restrict everything else the attempt run does. The sweep is the one deliberate exception, and it carries its own identity checks.

## 6. External surfaces

None until something passes an attempt id.

## 6b. Operator-surface quality

Not applicable.

## 6c. Delight the user

Not applicable.

## 7. Multi-machine posture

Machine-local by design: each machine sweeps its own verify root.

## 8. Rollback cost

A revert. Roots it would have removed stay until a person removes them.

## Seen before

- **Searched:** `sweepOrphanVerifyRuns` and `sweepOrphanTempDirs` in orchestrator.ts (the existing sweeps of runs cut short and leftover temp folders); the `keepFailedWorktrees` cap in policy.ts; the attempt claim's used-id marker.
- **Found:** the existing sweeps remove only what this verifier made and nothing uses (12-hex names registered in its own clone; lv-tmp folders with this agent's owner marker), and they cap kept failures at three.
- **Differs:** this sweep applies the same rules to attempt roots, and adds the owner-process check from the marker plus an identity recheck just before removal.

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author). CONCUR by static read of revision three. The fresh process scan comes before the final directory, marker and owner checks. Replacements during the scan and impossible dates are covered, and uncertain use keeps the folder. This remains a point-in-time check, with no lock against a new reader during removal.

Round 1 was held on the owner proof (only ESRCH proves absence; validate the whole marker line and the pid range; open without blocking) and on stale use (the use check was sampled once, before earlier removals). Round 2 was held on the order of the final checks (the slow scan ran after the identity checks). Round 3 closes both.
