# Side-Effects Review — Group: a finished test result is fetched sooner

**Version / slug:** `group-result-poll-while-running`

**Change class:** correction — corrects: observed: on 2026-12-22 a finished result waited on the peer for a median of 51.5 seconds over 43 runs, because the coordinator asks at most once a minute — surface: the time between a finished peer run and its result on the coordinator

1. **Harm:** the test line stands while a finished result waits on the peer. Counted from the coordinator's own journal (time written minus time finished): 43 peer runs on 22 December, median 51.5 s, longest 159 s, 39 minutes in total. The two machines' clocks were not compared, so single values can be off by their difference.
2. **Smallest change:** one more limit, `PEER_LIMITS.runningPollMs` (15 s), used only for the question for an ordinary attempt's result and only while the last answer was `running`. The service's round is 30 s, so the real interval becomes 30 s.
3. **Left out:** `pollMs` itself, because twice its value decides when a peer counts as silent; the question for an old pair after a lease change; a message from the peer when it is done.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The coordinator asks again on its next round while the peer answers `running`; after a failed or `unknown` answer, and past the run bound, it waits a full minute as before | group-result-poll-while-running.md | docs/specs/local-verify-capacity.md (Results); docs/specs/local-verify-capacity.eli16.md |

This group has one member. It names its reviewer and records its decision points and rollback.

## Summary

Tier 1: one private helper, one constant, three tests and one spec sentence. A revert undoes it; nothing is saved. Expected gain, not measured: 15 to 30 seconds a run, about 10 to 20 minutes on a day like 22 December.

## Decision points

- **Base:** 003fec91.
- **Which setting removes it?** None. `pollMs` is a constant, and lowering it would also shorten the time after which a peer counts as silent.
- **After a miss: 60 s, asked for by the reviewer.** Three unreachable answers in a row open the peer's breaker for 30 minutes. At 30 s a short network fault would get there sooner. So the short interval needs an answer to the LAST question, and that answer must be `running`.
- **Past the run bound: 60 s.** There one failed answer can end the attempt, and more questions would mean more chances for that.

- **The minute runs from question to question, as before.** It is not counted from the failed answer. A question ends after 10 s at the latest, so the next one follows a failure by at least 50 s.
- **Tests:** none was run before the hand-in; the first run is the screen on the Mini (Studio Turns, 2026-12-23).
- **Constitution check:** one run on the draft, 111 standards, 8 advisory notes, no code change; the answers are in the pull request text.

## Side-effects questions

1. **Over-block:** none; nothing is refused.
2. **Under-block:** a finished result still waits up to one round, and longer when the round itself is late.
3. **Level of abstraction:** the interval is decided where the question is asked.
4. **Signal vs authority:** no decision rule changes. Every rule that ends, takes back or imports an attempt reads the same values as before.
5. **Interactions:** the first failed answer after a `running` one can come 30 s earlier than today; from there every further question keeps today's rhythm. An explicit `unknown` more than two minutes after the send already ends an ordinary attempt; that can now be found out up to 30 s earlier. A question that is still open blocks a second one, as before. For a pair, a `done` answer whose slot has not closed yet waits a minute, as before.
6. **External surfaces:** about twice as many small reads of `GET /local-verify/peer-result` on the peer during a run; no message, no model call, no new route.
7. **Multi-machine posture:** only the coordinator behaves differently. The question and its answer keep their form.
8. **Rollback cost:** revert the commit.

## Self-action

unbounded-self-action: closure n/a. The existing poll keeps its controller, its round and its bounds; only the wait between two questions changes.

## Seen before

- **Searched:** the uses of `pollMs` and `remotePolledAt`, the capacity and silent take-back specs, open pull requests on the test line (2026-12-23).
- **Found:** the once-a-minute value stands in `peer.ts` since at least #3479 (18 November). #4142 is open on the same service and does not touch the result question.
- **Differs:** the first change to this interval.

## Second-pass review

**Reviewer:** Echo's session for scaling the test line, not the author, by reading the source, 2026-12-23. It asked for the full minute after a miss before the code was written. On draft tree f87b0d24: **PASS**. It checked that questions run one at a time with a 10 s client limit, and that silence durations do not change. It named the earlier discovery of an `unknown` answer, now under Interactions. It noted that a stalled clock, or an answer arriving in the same millisecond as the next question, could blur "last question", and saw no harm in it. After that read only this record changed.
