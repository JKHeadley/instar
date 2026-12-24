# Side-Effects Review — Landings without a credit share one full check of main

**Version / slug:** `group-main-check-by-clock`

**Change class:** capability — ladder: dark: monitoring.localVerify.mainCheckByClock

## Three questions

1. **Harm removed, and how often:** 62 full checks of main were recorded in the 72 hours to 23 December 2026 (about 20 a day, 40 to 50 minutes each). 60 were green, two ended at a time limit, and none found a failing test. While such a check runs, drafts and other work on the same machine wait.
2. **Smallest change:** a switch. When it is on, a landing whose credit was refused no longer queues a full check of its own; the clock that already exists starts one check for all of them. The credit itself is still tried after two minutes, as today. The limit for "main was not checked for too long" goes from 3 to 6 hours, because the clock is derived from it.
3. **Left out on purpose:** three new numbers for the waiting time (they would have delayed the credits too), any change to what a check runs, and any change to the credits.

## What is known and what is inferred

- Known: 116 of the 128 queued checks of those 72 hours were queued by a new head of main, 7 by the clock and 5 by a second run.
- Calculated from the landings of those days: about 9 checks a day by the clock, with second runs 9 to 11; the longest time without a full check 196 minutes. Whether it comes out so is counted after it is switched on.
- Known cost: at most 5 landings in a row may be credited on one full check. With fewer checks some landings get no credit. This holds back no landing.

## What changes

With the switch on, a healthy main whose last full check is recent waits for the clock after a refused credit. One check then covers every landing since. A failed or doubtful main, a missing clock and a repeated second try still start their check at once. With the switch off only the limit of 6 hours is new, and the clock derived from it, which moves from 105 to 150 minutes.

## 1. Over-block

None. No landing is refused or held by this.

## 2. Under-block

A failing test that only shows on main is found later: by the clock after about two and a half hours at the latest, instead of by the next landing. Each change has passed its own full run before it lands. The first failure found this way switches it off again within the hour.

## 3. Level-of-abstraction fit

The decision sits where a refused credit queued the check. The clock, the credits and the checks are used as they are.

## 4. Signal vs authority compliance

It does not decide whether a change may land. It decides when main is checked.

## 4b. Judgment-point check

invariant: a fixed rule on recorded states (switch, health of main, time of the last full check); no competing signals are weighed.

## 5. Interactions

The clock reads the oldest landing that no full check has covered. It is written to disk, so a restart in between does not lose the check that is owed; a test shows it. The alarm for an unchecked main follows the new limit.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Other work waits less for the same machine.

## Self-action
bounded: one check per clock, never two for the same head; the count of checks can only fall. The bound in the registry of self-actions now follows the limit instead of a fixed 3 hours.

## Simplest robust route
simplestRobustRoute: this is it: a refused credit used to start a check at once although a clock for the same purpose was running.

## 7. Multi-machine posture
machine-local BY DESIGN: machine-local by design: the machine that leads the test line checks main, and its clock lies with its own records. After a move of the lead the new machine keeps the checks it owes by its own record.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the rules that start a check of main, the clock, the credits, the records of 72 hours, and open and recent changes to them
- **Found:** the clock for a full check on this machine, and the waiting times before a new head is looked at
- **Differs:** a refused credit now leaves its check to that clock. Longer waiting times were tried on paper first and dropped, because the credits would have waited as well.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
