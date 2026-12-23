# Side-Effects Review — The hold recognises a landing whose release was folded into it

**Version / slug:** `group-folded-release-hold`

**Change class:** correction — corrects: observed: on 22 December 2026 two clean full checks of main (15:31 and 16:12 Pacific) did not become the baseline, because the next full check started within one second of each — surface: the hold for a landing under decision also covers a landing whose release was already folded into it

## Three questions

1. **Harm removed, and how often:** 9 of 63 green main checks between 19 December 16:00 and 22 December 16:45 Pacific were clean, had a release folded into the queued landing, and were followed at once by another full check. The next checks of 8 of the 9 took 378 minutes together. That is a ceiling: a check is only saved if the landing's own proof also holds, and the older cases ran on older versions.
2. **Smallest change:** the hold compares the queued commit with the newest commit in two places; both now also accept the landing the newest release was folded into. No setting does this: the existing ones set the age of a baseline and the number of counted landings.
3. **Left out on purpose:** the 34 checks refused because a file needed a second try while the retry history was unknown. That rule works as written.

## What is known and what is inferred

- Known: the log times of the two cases of 22 December (0.55 and 0.76 seconds between the green result and the next start), the refusal the server recorded (`head-not-current`), and the comparison in the source.
- Inferred: that the older seven cases had the same cause. They show the same pattern in the log.

## What changes

When a full check of main ends and main has moved, the next check waits while the finished one is taken over as baseline and the new landing is proved. That wait existed, but was missed when the landing's release commit had already joined the queued check.

## 1. Over-block

The queued check waits for the length of one decision. The wait is cleared in a `finally`, on success and on error, as before.

## 2. Under-block

None. Every proof of the landing, its tree, the lease and the limit of five counted landings stays as it was. If any part fails, the full check runs.

## 3. Level-of-abstraction fit

Both places that asked the question now ask one small function.

## 4. Signal vs authority compliance

No new authority. An existing hold covers the case it was made for.

## 4b. Judgment-point check

No judgment: a comparison of two commit names.

## 5. Interactions

After the landing is proved, the queued check finds its commit already counted at its start and is dropped by the existing step for a moved main. A check that must run is still never dropped.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

The computer that checks main has more free time for other work.

## Self-action
unbounded-self-action: no new loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it. Renaming the queued check when a release joins it would touch every reader of the queue.

## 7. Multi-machine posture
machine-local BY DESIGN: it orders the queue of the machine that holds the lead role.

## Team posture
No person's content is stored or shown, and who may act on the test line does not change.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the hold, the late takeover of a finished check, and tests with a release on top of a landing
- **Found:** a test for a release first seen at the start of the next check, and one for a landing without a release
- **Differs:** in neither had the release already joined the queued landing.

## Second-pass review

**Reviewer:** Operations (non-author). Asked for on 2026-12-22; the answer is recorded in the pull request's description.
