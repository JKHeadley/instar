# Side-Effects Review — Project Momentum step 1, slice S6 (turn-end capture and stall wakes)

**Version / slug:** `project-momentum-s6-capture`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent subagent, no author context; final verdict Concur (19:35 PT, fourth read)`

## Summary of the change

This is slice S6 of docs/specs/project-momentum-registry-additions.md §6 and §5.3, built on S5. The upgrade note lists the files. Tier 2, because it can wake (inject into) a live session and changes one input of the Chief of Staff action gate. It is dark behind `projectMomentum.enabled`, which is read live on every hook event, drain and tick.

## Decision-point inventory

- **Is this turn a stall?** A pure rule over replicated data (`assessTurn`): a runnable node with no live wait covering it and no linked progress since the previous turn end. Invariant: unreadable or first-look progress is couldn't-check, never a stall.
- **Is this progress?** A linked-source fingerprint that differs from the one stored at the previous assessment, with no clock comparison. Momentum's own check runs aren't linked sources, and the project's own tree and wait writes never count. Couldn't-check is neither a stall nor progress.
- **May a wake go out?** Judgment stays with the existing Chief of Staff attempt path (`claim` with `restart-inject`): ownership, pause, stand-down, backoff, park and breaker. Momentum adds only stricter floors in front of it: not when paused, parked, or when either is unreadable; one durable intent per attempt; a routed claim counts as sent only when the owning machine started it; a minted intent with no recorded result is never resent; a check-back one interval after the send before the next attempt; refusals retried no sooner than 30 minutes; at most six attempts per episode.
- **Is the Chief of Staff fold fresh?** The gate's `newestCheckAgeMs` is now the newer of the Chief of Staff's own check and Momentum's freshness record. With Momentum off, or the freshness unreadable or absent, it is unchanged.

## 1. Over-block

- A node with no linked source (for example a `command` or `document` check) can never show progress here, so a runnable, uncovered node of that kind reads as stalled every turn until the session records a wait or the node completes. The wake text tells the session to record the wait. This is the spec's intent (§6: progress is a linked output), and the wake path's own backoff and breaker bound the cost.
- Unreadable pause or park state means no wake, so a Chief of Staff outage stops Momentum wakes entirely (the stopgap still runs).
- Only Claude Code Telegram topic sessions are captured. Codex sessions and app conversations get no Momentum wakes yet (Codex capture: S7, CMT-2416). <!-- tracked: CMT-2416 -->

## 2. Under-block

- **A dishonest session can create fake progress** by pushing a new commit to its named PR. That is real activity on the linked output; the judge (S4) still decides done from accepted checks, so it can delay a wake but never mark a node done.
- **A failed read keeps the last fingerprint** as the baseline. If a source fails for a long stretch, every turn in it is couldn't-check and no wake goes out; the stopgap and the Chief of Staff's own checks still cover the project.
- **The excerpt scrubber is pattern-based.** It is the durable secret scrubber with fail-safe-toward-redaction; an error or cut writes no excerpt at all, and the excerpt is capped at 8 KB.
- **The Stop hook can miss a turn** (hook not installed, server down at the time). The next turn end, the due-assessment pass or the stopgap picks the project up.
- **No receiver-side dedupe yet.** The wake carries episode and wake-id markers, but the session intake doesn't read them until S7. A wake whose sent record was lost is not resent, so a duplicate needs two separate attempts; those are spaced by the check-back and capped at six per episode.
- **The gate loosening is not limited to Momentum's wakes.** A fresh Momentum assessment makes the lagging-fold test pass for any Chief of Staff action on that project, including its own restarts. The test exists to stop acting on a stale view of the project; a fresh Momentum assessment is a fresh read of the same replicated state.

## 3. Level-of-abstraction fit

Capture reuses HookEventReceiver's Stop event, the wait checks' deterministic readers, the durable secret scrubber, the transcript checkpoint source and the replicated momentum journal. Wakes go through the Chief of Staff protocol, the single attempt path for restarts and injects, rather than a parallel injector. The one Chief of Staff change is a single optional dependency read in `actionGate`.

## 4. Signal vs authority compliance

Momentum produces signals (freshness, stop records, wake intents) and asks the existing authority (the Chief of Staff protocol) to act. It holds no new blocking authority. Its own floors only ever withhold a wake, which is the safe direction; the stopgap remains as a backstop.

## 5. Interactions

- **Chief of Staff gate:** a fresh Momentum assessment can make a wake pass the lagging-fold check sooner. The gate's other checks (next-action time, pause) are untouched, and the minimum is taken only when the Chief of Staff has a check-event at all; with none, the gate keeps its existing null.
- **Stopgap (`project-wall-idle-check.py`):** both can wake the same project. The Chief of Staff path's backoff bounds the combined rate; one-wake-per-episode across both moves to S7 with the wake-request route.
- **Hook latency:** the Stop listener does one synchronous append of a small line and returns; all reading and writing happens in the 30-second drain.
- **Readers' cost:** at most 100 source reads per assessment, through the same gh runtime the wait checks use. A failing event retries at most five times before it is skipped. The due-assessment pass handles at most 50 projects per tick and backs off to an hour per project while nothing changes.
- **Journal volume:** about one freshness record per turn end plus the backed-off re-assessments, one stop-record revision per stalled turn, and at most two wake-intent records per attempt with six attempts per episode.

## 6. External surfaces

- No new routes. While on, it can inject a short wake message into a live project session through the Chief of Staff path.
- A machine-local queue under `.instar/project-momentum/turn-ends/`, mode 0600 files in a 0700 directory, compacted after 32 MB once fully consumed. It holds the last assistant message (up to 16,000 characters, already redacted by the native hook projection) until consumed.
- Three new server-only replicated record types, strictly validated.

## 7. Multi-machine posture

Unified. Freshness, stop and wake records are replicated momentum records, and the progress rule reads only replicated fingerprints, so any machine assesses any turn the same way. Turn-end capture happens on the machine running the session; wakes run on the lease holder and the Chief of Staff path routes each to the owning machine.

- machine-local-justification: physical-credential-locality. The turn-end queue holds last messages from sessions running on this machine before the durable scrubber runs; only the scrubbed records it produces are replicated.

## 8. Rollback cost

Dark by default. Turning `projectMomentum.enabled` off stops capture at the next hook event and wakes at the next tick. Reverting the code removes it; the queue files and records are inert. The Chief of Staff change is a no-op without the dependency.

## Second-pass review

Reviewer: an independent reviewer subagent with no author context, 2026-11-28 19:17 PT, reviewing the uncommitted S6 tree against S5.

First verdict: Concern raised (seven major, five minor). The findings and their fixes:
1. A routed claim the owning machine refused was counted as sent. Fixed: `claimVerdict` reads the routed result; only `started` is sent.
2. A lost wake was never retried. Fixed: `lost` leads to the next attempt.
3. Nothing re-assessed an idle project, so retries were refused as lagging and episodes went quiet. Fixed: the lease holder's due-assessment pass, a refresh before any wake on an assessment older than 15 minutes, a next attempt after a woken turn that made no progress, and a six-attempt cap.
4. A retried event turned progress into a false stall and counted turns twice. Fixed: the freshness record keeps the event id and its baseline; episodes record the last event id.
5. One bad event blocked the queue, and fingerprints grew without bound. Fixed: a five-try skip with a degradation report, fingerprints pruned to current sources, long source ids hashed.
6. Couldn't-check closed the episode. Fixed: it leaves the episode unchanged.
7. A lost sent record caused a resend. Fixed: a minted intent is never resent; the wake carries episode and wake-id markers; receiver-side dedupe is disclosed as S7.
8. The gate scope and flag. Fixed: the getter returns nothing with Momentum off; the wider scope is documented.
9. Unhandled rejections from the timers. Fixed: both catch and report.
10. Clock comparison in progress. Fixed: fingerprint only.
11. Read cap, check-back basis, settlement writer. Fixed: 100 reads; the check-back counts from `sentAt`; the lease holder writing the settlement is documented.
12. Artifact claims. Fixed in this document.

Second verdict (19:27 PT): Concern raised (two new major, three minor), each reproduced by the reviewer. Fixes:
1. A mid-turn re-assessment used up the turn's progress, so the turn end read as a stall. Fixed: a separate turn baseline (`turnFingerprints`) that only a turn end moves; a re-assessment compares against it and carries it forward.
2. A union incomplete for about 2.5 minutes made turn ends skip. Fixed: `assess` returns ok, retry or failed; an incomplete union is retry and never counts toward the five-try skip.
3. Long source ids were hashed before reading. Fixed: read raw, stored under the bounded key.
4. Backoff refusals spent the six attempts. Fixed: `next-action-not-allowed` is recorded `declined`, held until the Chief of Staff's next-action time, and retried as the same attempt.
5. A project that left Momentum stayed due. Fixed: it gets a final freshness with no next assessment.

Third verdict (19:32 PT): Concern raised (one new major, one minor), each reproduced. Fixes:
1. After a linked change, an idle project was re-assessed every interval forever, because each look compared against the unchanged turn baseline and read progress. Fixed: the backoff resets only at a turn end or when a look sees a change since the previous look.
2. A re-assessment seeded the turn baseline for a new source mid-turn, so the turn end read stalled. Fixed: a re-assessment never writes the turn baseline; for its own close decision it compares a source with no turn baseline against the last look.
The reviewer's note for S7 (record a wake id as seen only when delivered, since a declined wake is retried under the same id) is on the S7 plan.


Fourth verdict (19:35 PT): Concur. The reviewer re-ran all three earlier reproductions against the fixed tree; no new issues. Open by decision and documented in As built: the gate loosening covers all Chief of Staff actions on an enrolled project; freshness carries the assessment time; receiver-side dedupe by the wake markers lands in S7.
