# Side-Effects Review — The Branch Manager Test Fixture Turns Off Git Auto-Maintenance

**Version / slug:** branch-manager-fixture-maintenance-off
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only turns off git auto-maintenance in one unit test fixture repo

## Summary of the change

Tier 1, test only, a containment (Chief f03bd7ca). tests/unit/branch-manager.test.ts failed on main checks on 12, 17 and 19 Dec, and on #4787's M5 run on 19 Dec. The M5 line was missing from the imported record (oversized report) and was recovered from the M5's own run-detail log (Machine Stewardship 649ad2e8, Ladder Operations cf00bff7): the same message, in "returns false when below both thresholds". The logged line is "fixture copy failed: ENOENT on copy/.git/objects (cp)", thrown by fs.cpSync in beforeEach right after the beforeAll commit.

A mechanism that produces this exact error, reproduced outside vitest on the Studio. That it caused these failures is a hypothesis, not proven:
- After a commit, git runs auto-maintenance in the background (GIT_TRACE: "git maintenance run --auto --quiet --detach"). That child creates and deletes objects/maintenance.lock directly in .git/objects; it was still present after the commit returned in 26 polls across 20 fresh repos.
- A file appearing and vanishing in .git/objects during fs.cpSync throws exactly "ENOENT syscall=cp path=<copy>/.git/objects" (7 of 30 copies, Node v22.23.5). Node's native cpSync names the destination folder of the level being copied.
- tests/vitest-setup.ts sets GIT_TEST_MAINT_AUTO_DETACH=false (#4659, 12 Dec). Homebrew git 2.56.1 honours it. Apple git 2.50.1 (/usr/bin/git) ignores it and still detaches.

The fixture now runs `git config maintenance.auto false` before its commit. Every git reads repo-local config: on both gits a commit then starts no maintenance, also under SafeGitExecutor's sanitized env (GIT_CONFIG_GLOBAL/SYSTEM=/dev/null, which leaves repo config alone). The copies inherit .git/config, so the tests' own commits in the copies start none either. No assertion changes.

## Decision-point inventory

None: test only.

## 1. Over-block

None.

## 2. Under-block

None. BranchManager does not read maintenance settings.

## 3. Level-of-abstraction fit

A containment for one file. The class (every test repo, both gits) is weighed separately.

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

None outside this file's temp repos.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. No paired install.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Unverified, stated plainly

The Studio's 19 Dec 03:26 failure ran with Homebrew git first on PATH, which honours the setup's switch, so that run is not yet explained by this mechanism. This change removes the maintenance source on every git. If the signature recurs after it lands, the cause is elsewhere. Node v24.14.1 did not reproduce in 150 plain trials.

## Seen before

- **Searched:** upgrades/side-effects and tests/vitest-setup.ts for GIT_TEST_MAINT_AUTO_DETACH, maintenance.auto and branch-manager.
- **Found:** #4659 (12 Dec, "foreground git maintenance") set the env switch for every test; the 12 Dec diagnostic catch in this file.
- **Differs:** a repo-local setting that every git reads, instead of an env switch Apple git ignores.
