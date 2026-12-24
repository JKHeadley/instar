In six hours on 24 December at least 26 of the 100 places in the fault list held the same notice, "synchronization remains pending", although nothing was pending; such rows push real faults out of the list.
A failed upkeep attempt no longer writes that notice; it writes one log line per machine and reason a day.
Left out: a new notice, a new setting, the retry timing, and why two machines refuse the renewed sharing.

# Upkeep of shared conversations no longer reports a false fault

**Change class:** correction — corrects: observed: at least 26 of the 100 places in the fault list were taken in six hours by a notice that shared conversations were still pending, while every machine's confirmation was already held — surface: shared conversations, background upkeep

## Summary of the change

Tier 1. In `ConversationGraphDefault.distribute()` the helper `send` is told whether the background pass calls it. That pass runs only when no member is waiting. If it fails there, `send` writes one warning per machine and reason in 24 hours, through the existing `createReportThrottle`, and returns. Before, it wrote the `owned-custody-member-pin-pending` report, at most one every 15 minutes, and a log line at every change of reason. A delivery to a waiting member is unchanged.

## Decision-point inventory

One: is this failure a pending delivery or upkeep. It follows from the caller, not from a guess.

## 1. Over-block

Nothing is blocked.

## 1b. Simplest robust route

A longer window for the same report was tried first and dropped: the report would come less often and still be untrue.

## 2. Under-block

A machine that refuses the repeat for days no longer shows in the fault list, only in the log, once a day with its name and reason. If its confirmation is missing here, the report comes as before.

## 3. Level-of-abstraction fit

The distinction is made where both passes start, in the same method.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a signal only. Nothing is decided by it.

## 4b. Judgment-point check

No judgment by a model is added.

## 5. Interactions

The 15-minute throttle of `report()` stays for every report. The throttle for the upkeep line is separate, so neither uses up the other's window.

## 6. External surfaces

None. The log line names the machine's id and the reason, never an address.

## 6b. Operator-surface quality

The fault list keeps its places for real faults.

## 6c. Delight the user

Fewer false faults.

## 7. Multi-machine posture

Each machine decides for its own list. No message between machines changes, so versions can be mixed.

## 8. Rollback cost

A revert and an update. Nothing is stored.

## Self-action

The repeat existed before, at most every 30 seconds and one pass at a time. Its timing is unchanged.

## Related work

The 15-minute window for these reports, from 23 December.

## Seen before

Yes. On 23 December the same notice came every few seconds and filled the list; that change limited how often it comes. This one removes the false cause.

## Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added, and one line is written less often than before.

## Tests

The new test runs `distribute()` with a store that has nobody waiting and a machine that refuses. It waits for the background pass, forces a second one, and expects no report and one log line. Then one member is waiting, and the report must come. On the code before this change the first part finds one report. No e2e test is added: no route, setting or stored data changes, and `tests/e2e/conversation-graph-report-throttle-alive.test.ts` already covers the report itself.

## Second-pass review

**Reviewer:** Echo's No Security Stalls session read the code, written by Echo's session for identity and security levels. An earlier version would have reported up to 1,440 times a day for a machine that fails and succeeds in turn. The test did not wait for the background pass and never ran a second one. Both are repaired. The reviewer restored two comments and wrote these papers, which the author of the code read.

## Constitution check

One run at 01:55 Pacific on 24 December on the side-effects record, 111 standards, one advisory finding, no change made.

- **"Judgment Within Floors", a fixed once-a-day window could hide a failure that changes:** the window counts per machine and reason. A new reason, or another machine, is logged at once; only an equal repeat waits.
