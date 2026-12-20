# Side-Effects Review — the migrate --now test names its own Claude program

**Version / slug:** `test-migrate-now-names-its-cli`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, the migrate --now test names its own stand-in for the Claude program

## Summary of the change

One test in tests/e2e/migrate-defers-child-process.test.ts writes a stand-in program into its temporary project and names it in that project's config before it runs `migrate --now`. Nothing else in the file changes, and no src file changes.

**Why:** the test arrived with #4681 on 2026-12-13 and has failed in GitHub's E2E job on main since then. `--now` loads the full config, which stops with 'Claude CLI not found' when the host has no such program. GitHub's runners have none; our own test machines do, so Local Verify passes it.

**Not shown here:** our machines all have the program, so a pass on them does not prove the repair. GitHub's E2E job on main after this lands is the proof.

**Beside #4836.** That pull request repairs the same cause in the shared setup block of this file and is not ours to change. This one edits only the `--now` test, so the two do not overlap in the text and are harmless together. If #4836 lands first, this change is dropped.

## Decision-point inventory

None in the product.

## 1. Over-block

None: no check is added.

## 2. Under-block

The test no longer notices a host without the program. That is the config loader's own rule, not this test's subject.

## 3. Level-of-abstraction fit

The stand-in is in the one test that needs it.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The stand-in is written before the 'before' snapshot of the project, so it does not count as a file the migration wrote.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** this file's history on main, GitHub's finished runs on main since 2026-12-12, and #4836
- **Found:** 2026-12-19 #4823 made the child's error visible in the failure; it did not change the cause
- **Differs:** this removes the dependence on the host

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
