# Side-Effects Review — The Lifeline Lock Identity Test Leaves No Sleep Behind

**Version / slug:** test-lifeline-lock-identity-reaps-sleep
**Date:** 2026-12-19
**Author:** Echo, Small Failures (Chief of Staff 187042d2 and 9c3f41b6; attribution by Increasing Throughput 307b373b)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the lifeline lock identity unit test starts its foreign-shaped process as one idle node with no sleep child and checks no child outlives the test

## Summary of the change

tests/unit/lifeline/lifeline-lock-identity.test.ts:
- foreignLifelineShaped() spawns `/bin/sh -c 'sleep 600; : claude -p repair the lifeline'`. Because a command follows it, sh forks sleep as a child instead of exec-ing it.
- Before: afterEach killed only the shell's pid, so each call left one `sleep 600` reparented to init for up to ten minutes.
- After (Ladder Operations 4aba98fd preferred a single foreground child): the foreign-shaped process is `node -e 'setInterval(() => {}, 1000)' claude -p 'repair the lifeline'`. It is one process with the same words in its command line and no descendant, so killing its pid ends it. The file's withReaper helper already uses an idle node the same way.
- afterEach now waits up to 5 s for each child it killed to exit, then fails the test naming any child still alive (Chief e6457bc1).

Evidence: Increasing Throughput (307b373b) matched three reparented cold sleeps that started 10:41:58-59 PT on the rented Linux run to this file's run window (10:41:58.403 to 10:42:04.194). The file calls foreignLifelineShaped exactly three times. It is a strong attribution, not a pid-to-file record; Scaling's reproduction is the confirmation.

No existing assertion, timeout or src change. The process the assertions inspect is still the foreign-shaped one, and its command line still names the lifeline.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

The M5 leftover traced to a different test (the watchdog e2e fixture), which gets its own fix. This change removes this source only.

## 3. Level-of-abstraction fit

The test's own helper and teardown.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The test kills only the child pids it started, as before. The acquireLockFile cases check that the foreign process is NOT signalled during the case, and teardown runs after those checks.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** this file's other child helpers.
- **Found:** withReaper uses an idle node (setInterval) as its stand-in.
- **Differs:** the foreign-shaped helper now uses the same kind of stand-in.
