# Convergence Report — Freeze diagnosis, newest-renewal merges, and bounded spawns (CMT-079)

## Cross-model review: codex-cli:gpt-6.2-astra

A GPT-tier external pass ran through the codex CLI in every round of both cycles. A Claude clean-door read (`claude-code`, claude-fable-5-2) also ran in every round. Three calls degraded with an error and were rerun. It is recorded separately and is not counted as cross-model.

## ELI10 Overview

On 29 November, the Studio's server froze for 44 seconds, wrote "the computer was asleep", and was restarted. Nobody can say what it was waiting on, because the server only has one line of work, and nothing recorded which slow call was running. This spec makes the next freeze nameable. The server keeps a running total of how long it spends stuck in git and tmux calls, and names the callers next to the detector's verdict. It changes nothing about how the server behaves, and it starts on development machines only.

It also fixes two smaller things. First, when two copies of the same lease disagree, the merge now keeps the holder's newest renewal, judged by a signed counter instead of by signature bytes. Second, four tmux calls that start a session could wait forever on the only thread. They now give up after 10 seconds, and then check whether their own session exists.

The work started as a much bigger change: moving all of the lease's git work off the main thread. The review showed that change collides with parts of the system that share the same files, so it moved to its own plan (CMT-083, draft due 4 December). The review also found a real safety bug in today's code: a takeover can override a renewal it did not see. That fix touches the same shared parts, so it is now its own small change (CMT-088, due 3 December).

## Original vs Converged

**Original (cycle 1, revision 1):** run the lease's git commands asynchronously on the shared working copy.

**What seven rounds showed:** each fix created a new interaction with the shared working copy, the registry merge, or the git-sync job. Examples:
- a killed rebase leaves stuck state;
- registry sync slips between steps;
- plumbing commits are not signed unless signing is asked for explicitly;
- autostash conflicts exit 0 and leave conflict markers;
- the git-sync job can push this machine's sequence number backwards.

The Chief of Staff approved a seventh round on condition that it stop at any new safety finding. It found two, and the Chief of Staff chose to narrow the scope (CoS 338b098e).

**Narrow cycle (6 rounds):** the first narrow draft carried a claim-over-renewal fix. Over six rounds, that fix went through these versions:
1. an expiry check;
2. a nonce check;
3. a push expectation plus a commit undo;
4. a hold until the record's expiry;
5. git renewals stamped as freshness;
6. a separate git-evidence map.

Every round closed one gap and found another. All were in the coordinator's liveness inputs and the shared working copy. Round 6's remaining safety findings were all inside that fix. As the Chief of Staff's fallback allowed, it moved to its own PR (CMT-088). The other three parts had no design finding in rounds 5 and 6.

**Converged scope:**
- the freeze diagnosis, dev-gated;
- the total-order `mergeLease`;
- the four bounded `new-session` calls, identified by their existing `INSTAR_SESSION_ID`, with no late kill.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| C1 R1 | all | ~35 | several | async working-tree design replaced by plumbing write |
| C1 R2 | all | ~15 | several | network async / local sync rule; signing; read authority |
| C1 R3 | all | ~12 | several | settle step; deadline; preemption |
| C1 R4 | codex, clean-door, security | ~11 | several | lease authority snapshot; no step 10 |
| C1 R5 | codex, clean-door, both internal | ~10 | several | settle removed; registry sync composes on snapshot |
| C1 R6 (cap) | all | 4 safety | — | convergence-failed; rev 7 written; CoS approved round 7 |
| C1 R7 (extra) | all | 2 new safety | — | stopped; CoS chose narrow scope |
| N R1 | all | ~10 | ~8 | nonce freshness; scope to acquireIfEligible; total order; spawn id |
| N R2 | codex, clean-door, security | 5 | ~8 | refusal ends call; push expectation; commit undo |
| N R3 | all | 7 | ~6 | push expectation and undo removed (shared-copy hazards to CMT-083) |
| N R4 | codex, clean-door, decision | 5 | ~6 | git re-sign as freshness; SIGKILL spawn bounds |
| N R5 | all | 4 | ~6 | separate git-evidence map; baseline rule |
| N R6 (cap) | all | 5, all in the claim fix | ~6 | claim fix moved to CMT-088; converged scope as above |
| Constitution checks ×6 after trim | SCG | concrete flags fixed | threshold judgments | spawn unconfirmed error; per-caller totals; ring 256; dev-gated diagnosis with a drill and two-reader recurring review |

The full per-round, per-reviewer catalog is in `docs/specs/reports/lease-git-off-event-loop-rounds-log.md`.

## Proportion

The change is Tier 2. The converged scope is three small, independent fixes. 13 rounds were used, against a cap of 6 per cycle: two cycles, plus one extra round the Chief of Staff authorized. ⚠ That is far more effort than the converged scope needs. Almost all of it went to the two pieces that moved out (CMT-083 and CMT-088). Those pieces now start with every finding from those rounds as requirements.

## Left behind

These are standards-check judgments on fixed thresholds. Each is recorded with its disposition and is not iterated on:
- **10-second creation and 5-second lookup limits on spawn.** These are a judgment-candidate with a floor (today's unbounded wait). The worst case is 15 s on the thread, about a quarter of the roughly 60 s supervisor window. A slow but legitimate spawn is logged `unconfirmed` with its id and handled by the existing duplicate handling. An off-thread async spawn is a better long-term fix, and it belongs with CMT-083.
- **The diagnosis's 1 s ring threshold, 256-entry ring and 2 s local-line threshold.** These are diagnostic only, never authority. Per-caller totals keep every caller's time and count, and wraps are counted.
- **Overhead floor of 0.1 percent of wall time at the measured call rate.** The reviewer judges this, and two independent readings are required.
- **A partitioned machine on an old version republishing a superseded lease record.** This exposure exists today and is unchanged; it closes when that machine updates.
- **Deferred:** changing the sleep/stall verdict from the diagnosis needs operating-system suspend evidence (CMT-083 can take it). A worker-thread watchdog (`monitorEventLoopDelay`) is noted for CMT-083.

## Full Findings Catalog

See `docs/specs/reports/lease-git-off-event-loop-rounds-log.md`. It lists every round, every reviewer, every finding class and the resolution taken. The cycle-1 revision 7 text is at commit e3bc53ca0, and the narrow revision 6 text with the claim fix is at commit 44486a6dc.

## Experience fit

There is no person-facing journey or trust surface. The intended outcome comes from the lease-lapse write-up and CoS ea5bedff: the next freeze is attributable, merges keep the newest renewal, and spawns cannot hang the server. The converged scope delivers that. The safety bug the review found is tracked with an owner and a date (CMT-088), not dropped.

## Convergence verdict

The narrow cycle reached its six-round cap. Its only remaining design findings, five of them, were inside the claim-over-renewal fix, which was then removed from scope into CMT-088 under the Chief of Staff's stated fallback. The remaining scope had no design finding in the last two rounds. The constitution check ran twice after the trim, and twice more after the fixes; concrete flags were fixed, and threshold judgments are listed above. The spec is ready for its owner's approval and the build.

## January 1, 2027 rollout review

One focused round covered the default, opt-out and rollback, diagnostic coverage, and related work. Codex GPT-6 passed the original reviewed body (e317fdd2). It checked the implementation, retained-entry overflow and the 19 claim-check references. Constitutional Alignment, Claude Opus 5.6, checked lessons and found zero critical, zero high, two medium and two low findings. Its final comparison (cb651544) confirmed all were resolved.

The wording now includes other wrapped programs and unlabelled callers, names the shipped freeze-attribution report, records the dated real-gap result, and explains that omitted entries still contribute to totals. The seven-day PR search was narrower than the overall related-work search, and the older freeze-attribution work was added separately.

Standards-Conformance Gate: ran (113 standards, five findings). The spawn sentence now uses its pre-freeze completion as evidence. The retention boundary and dropped-entry count are retained. Filling 256 entries of at least one second on one thread takes over four minutes, beyond the usual supervisor restart interval, and totals include completed calls beyond the list. The entry display and local-line thresholds shape the diagnostic output; no action depends on the list alone. The spawn timeouts and the overhead criterion are unchanged from the November review. The December evidence met that overhead criterion. No waiver was used.

The spec owner approves the revised body after reading both reviews and their dispositions.

Two sentences of the related-work block were reworded afterwards for the commit gate; Constitutional Alignment confirmed the final body.
related-work-review-sha256: a808c98405ed7ca374060c2f180753f8d3c027f4b7cf35f2206e169be3be6d55
