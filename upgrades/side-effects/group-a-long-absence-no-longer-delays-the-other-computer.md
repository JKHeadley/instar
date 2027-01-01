- **Harm:** An agent on two computers has one that leads. When its server is stopped in order, it keeps the lead reserved for a while, so that a short restart changes nothing. The length of that reserve follows the slowest start measured so far. An outage was measured as a start too, because the time ran from the stop to the return. On 30 December 2026 a planned stop was tried: the reserve was much longer than a restart needs, and messages were fetched again later than the five minutes that were the aim. The outage of that trial was then entered as well and would have made the next reserve longer still.
- **Smallest change:** one filter in the place that reads the measured starts, and one lower floor for a reserve that rests on real measurements. One line of the log is left out where it would no longer be true.
- **Left out on purpose:** the way the lead is handed over, the upper limit, the reserve without any measurement, a reserve that a person set, and the slowest real start as the measure.

# Side-Effects Review — Group: a long absence no longer delays the other computer

**Version / slug:** `group-a-long-absence-no-longer-delays-the-other-computer`

**Change class:** correction — corrects: observed: after an orderly stop of the leading computer the other computer waited several minutes too long before it fetched messages, because an earlier outage was counted as a slow start — surface: LeaseContinuityStore

## Summary of the change

LeaseContinuity.ts filters the measured starts by their noted outcome and uses the lower floor when the reserve rests on them. LeaseCoordinator.ts no longer says that the next reserve will cover a start that does not count.

## Composition

The single member is upgrades/side-effects/a-long-absence-no-longer-delays-the-other-computer.md, with its plain record upgrades/side-effects/a-long-absence-no-longer-delays-the-other-computer.eli16.md and its release fragment upgrades/next/a-long-absence-no-longer-delays-the-other-computer.md.

## Decision-point inventory

Two, both facts: did this start end with the lead, and does the reserve rest on measured starts.

## 1. Over-block

None is added. The other computer waits for a shorter time than before.

## 2. Under-block

A start that takes longer than every real start so far can outlast the reserve. Then the other computer leads, and the restarted one steps back.

## 3. Level-of-abstraction fit

Simplest sound route: the change stands where the length is calculated. Leaving the entry out of the record would lose the history; a fixed length would take the lead from a computer that really starts slowly.

## Framework generality

The lead belongs to the server and is the same for every program a conversation runs in.

## 4. Signal and authority

No new authority. The other computer may take the lead by the same rules, only earlier. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model is asked.

## 5. Interactions

A set minimum for taking on work still wins over the floor, and the upper limit still wins last. A restart shorter than the reserve keeps the lead as before. It is installed by day and not together with another change of the lead.

## 6. External surfaces

None. The length of the reserve is a number inside the server and its log.

## 7. Multi-machine posture

This is about two computers of one agent. The one that stops reserves the lead for a shorter time, so the other may take it earlier. Nothing new is sent between them, and an older version on either side works with it.

## 8. Rollback cost

Revert the commit. The record of starts has the same form before and after.

## Conclusion

The reserve follows real starts. An outage no longer keeps the other computer waiting at the next stop. To be looked at after the installation: the reserve that the server notes at its next ordinary stop, and at the next planned takeover the time until messages are fetched again. The aim is under five minutes.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened that would have to be closed. A reserve ends by its own time.

## Evidence pointers

tests/unit/LeaseContinuity.test.ts, tests/unit/LeaseCoordinator-plannedRestartContinuity.test.ts. To be looked at after the installation: the reserve that the server notes at its next ordinary stop, and at the next planned takeover the time until messages are fetched again. The aim is under five minutes.

## Seen before

- **Searched:** every place that measures a start, that reads those measurements and that sets the reserve.
- **Found:** #5233 brought the reserve, so that a server that is stopped and started keeps the lead. #5574 lets a restarted computer step back when another one leads.
- **Used again:** the outcome that is already noted beside each measurement says whether the computer came back with the lead.
- **Differs:** a start that ended without the lead is still noted, but no longer counts for the length.
- **Honest limit:** the first start of this kind whose server ran longer than an ordinary lease before it gave up the lead would reopen the question.

## Constitution check

One completed run on the final record on 30 December 2026 at 12:03 Pacific, 113 standards, 1 possible point, answered here:

- **A fixed lower floor (Judgment Within Floors):** the floor is older than this change, and the change makes it lower, from the ordinary lease time plus the margin to the ordinary lease time alone. The boundary comes from the lease itself: a running server renews its lead for exactly this time, so a reserve below it would be shorter than what the server already holds. What it prevents is two computers that lead at the same moment, where a message can be answered twice. The length above the floor follows real measurements. It is one number at the end of a server and leaves no moment in which a judgment could be asked.

## Second-pass review

**Reviewer:** Small Failures, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS on the code

1. The lower floor and the filter do what the order says. A value that a person set keeps its margin.
2. The reader asked for two repairs before the seal, and both are in the head that is sealed here. The log no longer says that the next reserve will cover a start that does not count. The record no longer claims that a really slow computer keeps a longer reserve.
3. Known and accepted: a start that takes longer than the ordinary lease loses the lead to the other computer and does not lengthen the next reserve. The slowest real start that was measured is far below that.
4. What would reopen the question: the first start of this kind whose server itself ran longer than an ordinary lease before it gave up the lead.
5. The last repair is one condition in front of a log line. The reader had said beforehand that it needs no second reading if nothing else changes, and nothing else changed.
6. The reader ran no tests. The test runs are listed apart. Machine Stewardship wrote the change, these papers and the package; the reader also reads the package.
