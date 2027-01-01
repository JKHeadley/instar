# A long absence no longer delays the other computer: side effects

**Change class:** correction — corrects: observed: after an orderly stop of the leading computer the other computer waited several minutes too long before it fetched messages, because an earlier outage was counted as a slow start — surface: LeaseContinuityStore

Tier 1. Runtime file: src/core/LeaseContinuity.ts, src/core/LeaseCoordinator.ts. Test file: tests/unit/LeaseContinuity.test.ts, tests/unit/LeaseCoordinator-plannedRestartContinuity.test.ts.

- **Harm removed.** An agent on two computers has one that leads. When its server is stopped in order, it keeps the lead reserved for a while, so that a short restart changes nothing. The length of that reserve follows the slowest start measured so far. An outage was measured as a start too, because the time ran from the stop to the return. On 30 December 2026 a planned stop was tried: the reserve was much longer than a restart needs, and messages were fetched again later than the five minutes that were the aim. The outage of that trial was then entered as well and would have made the next reserve longer still.
- **Smallest change.** One filter in the place that reads the measured starts, and one lower floor for a reserve that rests on real measurements. One line of the log is left out where it would no longer be true.
- **Left out on purpose.** The way the lead is handed over, the upper limit, the reserve without any measurement, a reserve that a person set, and the slowest real start as the measure.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** If the list cannot be read, the reserve is the one without measurements, as before. If a start outlasts the reserve, the lead changes in the ordinary way and there is one leader.
- **Does the server wait?** The other computer waits less. The server that stops waits for nothing new.
- **Layer and authority.** No new authority. The other computer may take the lead by the same rules, only earlier. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about two computers of one agent. The one that stops reserves the lead for a shorter time, so the other may take it earlier. Nothing new is sent between them, and an older version on either side works with it.
- **External surfaces.** None. The length of the reserve is a number inside the server and its log.
- **Rollback.** Revert the commit. The record of starts has the same form before and after.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that measures a start, that reads those measurements and that sets the reserve.
- **Found:** #5233 brought the reserve, so that a server that is stopped and started keeps the lead. #5574 lets a restarted computer step back when another one leads.
- **Used again:** the outcome that is already noted beside each measurement says whether the computer came back with the lead.
- **Differs:** a start that ended without the lead is still noted, but no longer counts for the length.
- **Honest limit:** the first start of this kind whose server ran longer than an ordinary lease before it gave up the lead would reopen the question.

## Constitution check

One completed run on the final record on 30 December 2026 at 12:03 Pacific, 113 standards, 1 possible point, answered here:

- **A fixed lower floor (Judgment Within Floors):** the floor is older than this change, and the change makes it lower, from the ordinary lease time plus the margin to the ordinary lease time alone. The boundary comes from the lease itself: a running server renews its lead for exactly this time, so a reserve below it would be shorter than what the server already holds. What it prevents is two computers that lead at the same moment, where a message can be answered twice. The length above the floor follows real measurements. It is one number at the end of a server and leaves no moment in which a judgment could be asked.

## Framework generality

The lead belongs to the server and is the same for every program a conversation runs in.
