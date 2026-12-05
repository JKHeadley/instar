# Orders come back — plain-language overview

**Decision requested:** Approve building six small additions into Instar for every agent, on top of tracking that already exists, starting with the one that can ship in about a day?

**Why this exists.** On Friday 4 December the operator asked why three projects spent weeks on the test and merge line and it still took the operator's own questions to surface the obvious fixes. The Chief of Staff answered on Saturday morning, and the operator approved whatever is needed to unblock the work. This is those proposals.

**What went wrong.** Over nine days the Chief of Staff gave 36 orders on the test and merge line. Five were done. Eight vanished with no trace. Four had a tracking record that sat "pending" long after its date. Three were set aside for a fair reason and then ordered again as if they were new ideas. The numbers that would have shown all of this stopped being collected after one day. Almost nothing was never thought of. It was thought of, ordered, and lost.

**What changes.**

1. **An overdue order comes back by itself.** When one part of the agent tells another part to do something by a date, the record says who gave the order, who must do it, by when, and what "done" looks like. Once the date passes, the one who gave the order gets it back every morning, in one short list, until it is done, given a new date with a reason, or cancelled with a reason.
2. **Setting something aside needs a way back.** Parking an item is refused unless it says why, and the date or the measured number that brings it back. When that day or number comes, the item shows up again in the same morning list.
3. **Earlier decisions are shown at the moment of deciding.** When the agent records an order, a park, a cancellation or a reversal, the answer it gets back lists the earlier decisions on the same subject: what was decided, by whom, and why. It also says honestly which records it could not search.
4. **The goal's number is always measured.** Each standing project names one number (for the pipeline: merges a day). The server counts it with a plain script on its own timer. A quota pause or a priority pause can stop project work, but it cannot stop the count. If the count stops anyway, that itself shows up in the morning list.
5. **A weekly "question the frame" review.** Once a week, for each standing project, a fresh helper that is not part of the project names three things the project treats as fixed, and what breaking each would be worth. Each of the three must get an answer within a week: test it, park it with a way back, or reject it with a reason.
6. **No one session holds both the emergencies and the long-term work.** The server counts, per session, the overdue long-term items and the emergencies it was handed. When one session carries both, the Chief of Staff is told in one line and must move some work or record why not.

**How it stays quiet.** One morning list per session that gave orders, at most twelve lines, with a link for the rest. The operator receives nothing new by default. Nothing here blocks a message, moves work, or decides anything on its own. The existing "your promise to a person is late" notice keeps working for promises to people; orders between parts of the agent are kept out of it, so the operator is never told about an internal order through that path.

**One deadline path, not three.** Every date lives on the same promise record the agent already keeps. The bigger "deadline watch" design (which can also take a fallback action) and the User Intent Alignment design (which tracks what the operator asks for) both attach to that same record instead of keeping their own clocks.

**Rollout.** Live for all agents once the tests pass. An agent with one session and no projects sees nothing change. One small part waits for a measurement: matching earlier decisions by meaning (rather than by exact change number) goes on once its match rate is measured, because showing the wrong earlier decision at the moment of ruling is worse than showing none.

**Three questions the Chief of Staff will put to the operator once, with the finished spec.** The build follows the recommended answer to each unless the operator picks otherwise: (1) the operator sees only three counts a day, not the late orders themselves; (2) the operator gets one weekly page with the three most valuable "question the frame" findings across all projects; (3) an overloaded session is flagged to the Chief of Staff every morning until work moves, without refusing new work.
