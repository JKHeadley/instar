# Side-Effects Review — the stand-in sessions stay up after they receive a message

**Version / slug:** `mock-session-stays-up-after-input`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: a stand-in program in the session end-to-end test exits one second after it receives a message, so a loaded machine that looks later finds no session and the case fails — surface: the stand-in programs of that test stay up after they receive a message, until the test ends them
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file, undone by a revert.

Three stand-in programs in the test ended shortly after they received a message: two after one second, one after ten. The case for a slow start sends a message and then looks for it in the session. If the machine took more than a second to look, the session was already gone, and waiting longer could not bring it back.

They now stay up, as `createMockClaudeInteractive` in the same file already does. The test ends them in its cleanup.

**Evidence:** On 2026-12-20 a Studio check of main failed this case after a 30-second wait, and two repeats on their own passed. A trial with the test's own script in a private tmux server: two seconds after Enter the session was gone and the message could not be read; with the new ending it was still there after four seconds.

**Not run yet:** the test file with this change.

## Decision-point inventory

None in the product.

## 1. Over-block

None.

## 2. Under-block

The case still fails if the message never reaches the session: the stand-in prints only what it received, and no wait or assertion changes.

## 3. Level-of-abstraction fit

The fault is in the stand-in program, so it is corrected there and not with a longer wait.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The stand-ins for a one-shot job and for a crash still end by themselves, because their cases are about ending. Sessions left running are ended by the cleanup after each case, as for `createMockClaudeInteractive`.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the tests gets it from the checkout.

## Self-action

unbounded-self-action: none in the product; the stand-in program waits until the test ends its session.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of session-management-e2e.test.ts and the test line's record of unsteady tests
- **Found:** the same fault was corrected in this file for `createMockClaudeInteractive`, whose comment says that a one-second exit raced the checks under load; 2026-11-21, #3516, changed the wait of this case
- **Differs:** the first correction left three other stand-ins with the exit, and #3516 changed how long the case waits, which cannot help once the session is gone

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
