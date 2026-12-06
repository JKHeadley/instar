# Convergence Report — Deferred role restart after a self-lapse, plus lease-lapse attribution

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external review ran through the agent's codex CLI in all 6 rounds. Each round also had a clean-door Anthropic second read (claude-code:claude-fable-5-2). That read is recorded separately and is not counted as cross-model.

## ELI10 Overview

When Echo runs on several computers, one of them is in charge and proves it by renewing a "lease" every 30 seconds, with another computer confirming each renewal. If a minute goes by without a confirmed renewal, the computer in charge steps down on its own. That rule keeps two computers from both acting as the one in charge. Today, stepping down also restarts the server, and getting the lease back often restarts it again. Since Saturday evening the backup computer only watches, so nobody can take over. When the main computer briefly loses its lease, it just takes it back a couple of minutes later, and both restarts happen for nothing.

This change keeps every safety part of stepping down: jobs pause, writing stops, and the lease has to be won back the normal way. But it holds off the restart for up to five minutes of paused time, as long as the lease still belongs to this computer and nobody else has it. If it gets the lease back, there's no restart. If another computer really took over, or the time runs out, it restarts exactly as today. It never waits if any part of the system could keep acting without checking who's in charge. Each lost lease also leaves a short record of measurements, so future losses can be explained.

The trade-off: in a network split, the paused computer waits a little longer before restarting. That's safe because it's fenced and can't act. The change is off by default for everyone except the development agent, and it can be switched off at any time.

## Original vs Converged

- **How the decision is made.** Originally the design decided whether to wait by reading the lease's "why am I fenced" verdict. Reviewers showed that verdict hides the most common case, and can hide evidence of a takeover. The converged design reads three separate facts directly: does this machine hold its own verified lease, does any other machine hold a verified lease, and is there a newer epoch. It also only waits for one kind of step-down, the machine's own fence tripping.
- **Two machines reading messages.** Originally, nothing stopped a paused machine's Telegram reader from running beside a new holder. The converged design never waits unless every component built at startup for the in-charge role checks the role live. That's enforced by a list in code and a test.
- **The "missed takeover" rule.** Originally a takeover seen too late would force a restart. Since the machine is already back in its normal role by then, the converged design records it as an unexplained epoch gap instead.
- **Missed jobs.** Catch-up was added, then removed, because it would have broken the existing promotion catch-up rules. Skipped jobs are recorded exactly as they are today while a restart waits.
- **The grace.** It became a budget of paused time per episode, so a lease that keeps flapping can't keep the scheduler paused indefinitely.
- **The record.** It grew from a single line into a defined episode format. It records every change in lease state immediately, works out its event-loop window correctly, adds per-peer network counters, and stays readable through the file reader.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | all 5, plus gate (8 flags) | about 30 (deduplicated to 14) | 16 | rewrite: separate lease reads, ingress gate, episode records, dev-gated rollout |
| 2 | security, integration, lessons, both externals, plus gate (7 flags) | 15 | 18 | ordered re-check table, own-acquisition count, controller, tombstone, read surface |
| 3 | security, both externals, plus gate (6 flags) | 9 | 13 | grace precedence, episode lifecycle, sync writes, alternatives, poll-follow gate |
| 4 | lessons, integration, both externals, plus gate | 5 | 12 | Studio eligibility read; all-peer extension dropped |
| 5 | both externals, plus gate | 7 | 9 | per-episode grace, durable edge lines, ingress re-check |
| 6 (cap) | integration, lessons, both externals, plus gate | 7, all fixed in place | 6 | per-process id, paused-time budget, actor scope, live switch, single-flight settle |

The Standards-Conformance Gate ran in every round on the Studio, using the markdown body (rounds 1 to 6: 8, 7, 6, 6, 7 and 5 flags). It was not degraded in any round.

Internal reviewers were combined into three agents, each covering two lenses (security and adversarial; scalability and integration; decision-completeness and lessons-aware). The same three agents were re-asked each round. They ran on the authoring session's model (Opus 5.5), and the clean-door read ran on claude-fable-5-2.

## Proportion

This is Tier 2 (lease safety): about 200 spec lines, with code touching 5 to 6 source files. It used 6 of 6 rounds. ⚠ That is high for a stopgap that takeover-ready-pool R5 will remove. Most of the rounds went to the attribution record, not the deferral itself, so splitting them would have been cheaper.

## Left behind

- Judgment Within Floors flags on the grace clamp (240 s to 15 min) and the 5-minute episode close. Accepted: both bounds come from existing constants, the fence carries safety inside them, and the episode close only groups evidence and gates nothing.
- Sample caps (first and last 10 attempts, first and last 5 outcomes, 10 own epochs). Accepted: exact totals are always kept, and readers are told not to infer anything from the omitted middle.
- A suggested baseline week with attribution on and deferral off before enabling. Not adopted: the Chief of Staff wants the benefit now, and each deferred episode's own `restart` and `resolution` fields show the restarts avoided directly, so graduation does not depend on a before-and-after comparison.
- A suggested runtime registry instead of a source-scan marker for awake-boot actors. Deferred: the scan plus a reviewed allowlist is enough for a feature with an R5 sunset.
- An acquire attempt from the renew timer on the stall path, to shorten the paused window. Composable, out of scope, and noted in section 6.
- A rolling deferral count on `/health`. Optional, not needed for graduation.

Found in the final pass and fixed without a further round, because the cap was reached and none is a safety, security or data-loss issue:
- the per-process id (`state/boot.id` persists across restarts);
- the paused-time budget in place of an elapsed-time deadline;
- actor scope for the ingress gate;
- the live switch;
- single-flight settling in the outer run;
- the holdsLease snapshot;
- event-loop coverage after a stall;
- retention for all record types.

## Full Findings Catalog

The per-round findings, with severity, lens, text and resolution, are in the review transcripts for topic 145840 on 2026-11-28 (rounds 1 to 6), summarised above. The main resolved design findings, in order:

1. The `suspended` verdict is the commonest self-lapse. Resolved with separate lease reads.
2. `superseded` cannot appear during a lapse. Resolved with an explicit higher-epoch input.
3. Telegram server polling has no role gate. Resolved with the rule 3 allowlist.
4. Non-fence demotes. Resolved: only `lease-tick` is eligible.
5. Attribution read the wrong event-loop window. Resolved with a WriteAdmission ring.
6. Lease-wire counters did not exist. Resolved as new instrumentation.
7. Missed-job catch-up could not be called and was wrong. Resolved: dropped, for parity with today.
8. `leaseEpochChange` fires mid-acquire. Resolved: trigger removed.
9. Released tombstones on git stores. Resolved with `relinquishGeneration`.
10. Reopen window could never trigger. Resolved with a 5-minute quiet close.
11. Studio eligibility. Resolved: Stewardship read `pollFollowsLease` live and `developmentAgent` true.
12. The all-peer extension rested on a wrong rationale. Resolved: dropped (takeover-ready-pool R1).
13. A flap could reset the grace. Resolved with a per-episode paused-time budget.
14. `boot.id` persists across restarts. Resolved with a per-process id.

## Convergence verdict

Converged at the round cap (round 6). The design findings from the final round were all fixed in place, and none touches safety, security or data loss. The left-behind items are listed above with their reasons. The spec is ready to approve and build.
