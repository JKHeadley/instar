# Side-Effects Review — A green result waits for a suspect main also across a release

**Version / slug:** `group-green-kept-across-a-release`

**Change class:** correction — corrects: observed: the green runs of 5002 and 5044 on 23 December 2026 were discarded and repeated in full, because main was suspect and a release commit had landed meanwhile — surface: what happens to a green result while main is suspect

## Three questions

1. **Harm removed, and how often:** TWO cases on 23 December 2026: 5002 ran a second time in full (19.5 minutes); 5044 was green at 23:57 and ran twice more in full (12 and 11 minutes).
2. **Smallest change:** when main is suspect and only a certified release landed in between, the green is kept until main is healthy, as it already is when nothing landed. Three lines in one function, two test cases.
3. **Left out on purpose:** any other move of main: after a real change the run is repeated as before. No new retry, setting or waiting time.

## What is known and what is inferred

- Known: with a healthy main a release in between is accepted already (5043, the same evening).
- Known: when main is healthy again, a kept green lands by the ordinary merge round, within about ten minutes (5045 on 24 December: status authorized 00:31, landed 00:38), also while main's next check runs. That round compares the tested head, not the base, as for every kept green today.
- Known: it saves test time, not landing time. 5044 would have landed about 00:38 instead of 00:35, without its two repeats.
- Known: while main is suspect, only a green tested on exactly the current main may land; this change does not alter that.
- Not known: how often it happens; the two cases are all in the kept logs that name main's state.

## What changes

- `src/localVerify/LocalVerifyService.ts`, `prepareMainBaseHandoff`: with a suspect main and a moved base it asks the existing release proof. If only certified releases landed in between, it answers "main is unhealthy", and the caller keeps the green. Otherwise it answers as before, and a full run is requested.

## 1. Over-block

None. A result kept today is kept as before.

## 2. Under-block

If the release proof cannot be read at that moment, the full run is requested, as today.

## 3. Level-of-abstraction fit

The function already decides between keeping and repeating; it lacked this one case.

## 4. Signal vs authority compliance

No new authority: the rule for landing on a suspect main is untouched, and a kept green lands by the same rules as every kept green today.

## 4b. Judgment-point check

No judgment point: a proof over exact commits.

## 5. Interactions

When main turns healthy, the existing steps take the kept green: its status is authorized again and the ordinary merge round lands it, or the kept offer does.

## 6. External surfaces

One more read of the pull request and main at a hand-off with a suspect main.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A change that has passed its test does not have to pass it twice.

## Self-action
unbounded-self-action: no new loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the existing proof is asked one step earlier.

## 7. Multi-machine posture
machine-local BY DESIGN: only the machine that leads hands changes over; a change of the lead ends in a full run as before.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. No stored format changes.

## Seen before

- **Searched:** the hand-off lines in the kept logs of 19 to 23 December 2026, the callers of the function, its tests
- **Found:** 5002 and 5044 as the two cases with a suspect main; all other repeats happened with a healthy main and a real change in between
- **Differs:** the acceptance of a release in between exists for a healthy main only.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description. Scaling the Test Line read the code on 2026-12-24: pass.
