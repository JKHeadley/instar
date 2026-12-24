- **Harm:** the main test machine stands empty while its finished result waits to be fetched. Counted on 24 December 2026 from the records of both machines: 14 runs, 4 to 38 seconds each, 23 on average. The two machines' clocks were not compared, so single values can be off by their difference.
- **Smallest change:** a second, short timer beside the 30 second round. Every 5 seconds it asks the one question whether the run is finished, only for plain attempts whose last answer was `running`. About 25 lines.
- **Left out on purpose:** a shorter round, because the round also reads GitHub and cleans up; a message from the test machine when it is done, which needs a new route and a retry; and the first question, pairs, stacked and trial attempts, which stay with the round.

# Side-Effects Review — Group: a finished test result is fetched within seconds

**Version / slug:** `group-finished-result-fetched-at-once`

**Change class:** correction — corrects: observed: on 2026-12-24, over 14 runs, a finished result waited 4 to 38 seconds on the test machine, 23 on average, because the coordinator asks only once per 30 second round — surface: the time between a finished peer run and its result on the coordinator

## What this composition holds

One member, which is this record, with its plain explanation `upgrades/side-effects/finished-result-fetched-at-once.eli16.md` and its release note `upgrades/next/finished-result-fetched-at-once.md`. Requirement: `docs/specs/local-verify-capacity.md` (Results), updated here with its plain companion.

## Summary

Tier 1. `fetchRunningResults()` in `src/localVerify/LocalVerifyService.ts` runs the existing question `pollPeers` for a narrow choice of attempts. `src/commands/server.ts` calls it every 5 seconds and stops it with the server. The limit between two questions, `runningPollMs`, goes from 15 to 4 seconds; it lies under the 5 seconds so that a timer that fires early is not skipped.

## Decision points

- **What the short timer leaves out:** the look at the pull request and at main on GitHub, the receipts of trial machines, and the start of the next change unless a result really came in.
- **Why the round is not blocked by it:** it does not set the mark that a round is running. An attempt with an open question is skipped by both.
- **Why not faster than 5 seconds:** the wait would fall by at most 2 more seconds on average.
- **Which setting removes it?** None. A revert does.

## Side-effects questions

1. **Over-block:** none; nothing is refused.
2. **Under-block:** a run that ends before its first answer, and one whose last question failed, still wait for the round or the minute.
3. **Level of abstraction:** the same question, the same checks and the same import as before; only a second caller.
4. **Signal vs authority:** no rule changes that ends, takes back or imports an attempt. See docs/signal-vs-authority.md.
5. **Interactions:** the first failed answer after a `running` one can come up to 25 seconds earlier; from there the minute applies as before. A miss of the short question does not count towards the breaker, because three single misses in one run would otherwise shut the test machine out for half an hour; the next question is the round's, and a miss there counts as before. If the round's look at GitHub meets an open question, it follows right after the answer, as before.
6. **External surfaces:** up to 12 small reads of `GET /local-verify/peer-result` a minute on the peer during a run, instead of 2. For each, the peer reads its small progress files. No read of GitHub, no message, no model call, no new route.
7. **Multi-machine posture:** only the coordinator behaves differently. The question and its answer keep their form, so a peer on an older version works with it.
8. **Rollback cost:** revert the commit. Nothing is stored.

## Class-Closure Declaration

`defectClass: unbounded-self-action`, `closure: guard`, `guardEvidence: { enforcementType: ratchet, citation: tests/unit/localVerify/peerVerifier.test.ts }`. The new timer converges: steady-state bound of one open question per attempt and 12 a minute, nothing asked when no attempt is running, and a settling brake of one minute after a failed answer. The new cases hold these bounds.

## Seen before

- **Searched:** the uses of `runningPollMs`, `pollPeers` and the server's timer; the capacity, completion and silent take-back specs; the waiting changes on the same file.
- **Found:** #5003 of 23 December brought the question from once a minute to once a round and left the round itself alone.
- **Differs:** this change takes the one question out of the round.

## Tests

`tests/unit/localVerify/peerVerifier.test.ts`, six new cases: every 5 seconds without a read of GitHub, and a finished result taken at once; the next change after a red result; the full minute after a miss; single misses never open the breaker, while a peer that stays away is still noticed; no second question beside an open one, and the round goes on; the server's timer.

## Constitution check

One run on this record, completed on 24 December 2026 at 02:55 Pacific, 111 standards, two possible findings.

- **No Unbounded Loops.** The timer asks nothing unless a run is open on another machine, so it ends with each run, and every run has its time limit. After one failed answer it stops asking for that attempt; the 30 second round takes over with its full minute between questions and its breaker, which opens after three failures. One question is open at a time.
- **Judgment Within Floors.** The 5 seconds are a rhythm, not a rule that refuses something. A shorter one would save at most 2 more seconds on average and ask more often; the cost of one question is a small read.

## Second-pass review

**Reviewer:** Echo's session for scaling the test line, not the author, by reading `src/localVerify/LocalVerifyService.ts`, `src/localVerify/peer.ts`, `src/commands/server.ts` and `tests/unit/localVerify/peerVerifier.test.ts` on 24 December 2026. On the first draft it found that single misses of the short question would count towards the breaker, and that a silent machine must still be counted by the round. Both were repaired with a case of their own. On the repaired draft: **PASS**, at 02:56 Pacific, on the condition of a green focused run. It checked that no second question goes out beside an open one, that pairs, stacked and trial attempts stay with the round, that the timer ends with the service, and that the next change starts after a red result.
