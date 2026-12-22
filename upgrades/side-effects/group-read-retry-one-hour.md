# Side-Effects Review — The merge read retry waits an hour

**Version / slug:** `group-read-retry-one-hour`

**Change class:** correction — corrects: observed: on 22 December 2026 the retry of three finished test runs was given up after ten minutes while GitHub could not be read, and GitHub answered again 12 to 26 minutes after the failure — surface: a finished run whose merge hand-off met a failed read waits up to an hour for its retry

## Three questions

1. **Harm removed, and how often:** the ten minutes ran out three times between 17 and 22 December, all on 22 December (#4944, #4949, #4960). GitHub answered again 25.6, 12.4 and 20.5 minutes after the failure. The install of that morning waited for #4960.
2. **Smallest change:** one number in `HANDOFF_READ_RETRY`, with a test of the longest case. No setting does this today.
3. **Left out on purpose:** more tries for a failed page of the open-change list, going on from a failed page, a larger page and another order. The second try of a page is already in use and saved 8 of 16 failed pages on the morning of 22 December.

## What changes

`lifetimeMs` is 60 minutes instead of 10. What wakes the retry is unchanged: the regular status check of that change, with GitHub's settings readable.

## 1. Over-block

None. Nothing is refused that was accepted before.

## 2. Under-block

Nothing new may land. The retry goes through the ordinary hand-off with a fresh read of main and every gate.

## 3. Level-of-abstraction fit

The number stays with the other two limits of the same retry.

## 4. Signal vs authority compliance

The merge gate, holds and the health of main decide as before.

## 4b. Judgment-point check

A fixed bound on waiting. It decides nothing about merging.

## 5. Interactions

A waiting change does not hold the queue: the hand-off hold is released when the read fails. If main moves by a real change during the wait, the retry follows the existing rule for a moved main, which can ask for one new full run. With a longer wait this can happen more often than before. A newer version of the change, a lost lease or a restart ends the waiting as before.

## 6. External surfaces

None. `expiresAt` of a waiting retry in the local status shows the later time.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A finished change goes live soon after the line is back.

## Self-action
unbounded-self-action: no new loop or timer; the retry stays bounded at three attempts for each tested version, and each wait at one hour.

## Simplest robust route
simplestRobustRoute: this is it. One number replaces a change to the reading of the whole list.

## 7. Multi-machine posture
machine-local BY DESIGN: only the machine that holds the lease hands changes over.

## Team posture
No person's content is stored or shown, and who may act on the test line does not change.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the read-retry specification and pull requests about failed reads at the hand-off
- **Found:** the retry itself (13 December), its three attempts (after an eleven-minute outage on 14 December), and the second try of a failed list page (#4953)
- **Differs:** those raised the number of attempts; this changes how long one waits

## Second-pass review

**Reviewer:** Operations (non-author). Asked for on 2026-12-22; the answer is recorded in the pull request's description.
