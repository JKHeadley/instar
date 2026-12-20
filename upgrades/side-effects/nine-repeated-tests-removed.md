# Side-Effects Review — nine repeated tests removed or made cheaper

**Version / slug:** `nine-repeated-tests-removed`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** capability — ladder: not applicable: no config flag, repeated tests are removed or merged and no source file changes
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tests only. The Chief of Staff approved each of the nine by name on 2026-12-20. Every behaviour check is kept, either where it was or moved in this same change.

1. **tests/e2e/dev-preflight-cli.test.ts**, made cheaper. It ran the whole lint list and two unit test files again through the real program. It now starts the same program in a tiny folder where each of the three checks is one line. Lost: a second run of the real checks, which every full run already makes.
2. **tests/e2e/branch-lifecycle.test.ts** (12 tests), merged into tests/unit/branch-manager.test.ts. Moved first: two branches open at once; a branch kept and stored as active after a conflict; an abandoned file gone; one high count beside one low count, in both directions; a stale branch's age over two hours; the contents of a file committed for the user; an orphaned branch of this machine; back on main after a task branch. Lost: the duplicate setup.
3. **tests/integration/branch-wiring.test.ts** (30 tests), merged into the same file. Moved first: a custom base branch; two real managers on one state file, each seeing only its own active task and both seeing both machines; the stored field names and the stored session, machine, task and status values; three tasks stored; more commits on main after a merge; only the live task active after a merge and an abandonment; both custom limits together. Lost: the duplicate setup.
4. **tests/unit/upgrade-notify-manager.test.ts** (12 tests), merged into tests/unit/UpgradeNotifyManager.test.ts. Moved first: the session timeout, the second model after a spawn error, the wording of the two log lines. Lost: the duplicate setup.
5. **session-management-e2e, "should detect the ❯ prompt character as readiness signal"**. "should spawn an interactive session and detect prompt readiness" makes the same call and is stricter. Lost: a 1 s mock start instead of 3 s.
6. **session-management-e2e, "should detect "/effort" as a tertiary readiness signal"**. The "bypass permissions" case uses the same mock, which prints both strings in one line. Lost: a check that the mock prints "/effort".
7. **session-management-e2e, "should detect and reap sessions that exit on their own"**. "should spawn a session, track it in state, and detect completion" makes the same wait, reap and check. Lost: nothing.
8. **session-management-e2e, "should detect dead sessions for respawn routing"**. The same case waits on the same condition, and this one calls no routing code. Lost: the name as a note of intent.
9. **normal-chrome-mac-input, "types every character while the bound window stays in front"**. The 23-character case checks the same and more. The safety case beside it stays. Lost: the readable positive half of that pair.

**Measured:** The preflight file took 81.9 s on the M5 in one full run on 18 December. Cases 5 to 9 add about 6 s by estimate. The times of files 2 to 4 are not known; each took 34.3 s or less in that run.

**Not measured:** a full run with this change.

**First version:** its coverage list came from a search and missed several of these checks. The non-author review found that. Every assertion in files 2, 3 and 4 was then read against the kept file, and all missing ones were added.

## Decision-point inventory

None in the product.

## 1. Over-block

None.

## 2. Under-block

- **The preflight command.** A fault that shows only when the real lint list runs through this command would no longer fail a test. The list itself still runs in every full run. A focused screen that runs no lint of its own loses that second look.
- **BranchManager and UpgradeNotifyManager.** No production code creates either class, but the package exports both. Their unit files stay and now hold the moved checks.

## 3. Level-of-abstraction fit

The moved checks sit in the unit file of the class they test.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **The push test list** excluded branch-wiring.test.ts for a race. The entry goes with the file. The unit file was never excluded.
- **State folder in the moved check.** With two branches open, the agent's state file must stay out of git or a checkout is refused. The old file did this with a .gitignore, and the moved check does the same.
- **The fixture** needs no network: npx finds the one-line vitest in the folder.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the tests gets it from the checkout.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the two duplicate studies of 18 and 19 December and the pull requests that removed tests
- **Found:** none found for these nine; the studies name cases 5 to 9 as repeats
- **Differs:** this is the first change that acts on that list

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer is recorded in the pull request's description.
