# Convergence Report — Project Momentum, step 1: priority register, milestone tree and wait records

**Spec:** [docs/specs/project-momentum-registry-additions.md](../project-momentum-registry-additions.md)
**Slug:** `project-momentum-registry-additions`
**Converged at:** 2026-11-28 15:00 PT
**Iterations:** 6
**Final-round design findings:** 17 found in round 6 (the cap). All were fixed in the spec after the round, and none was a safety, security or data-loss finding left open. See Left behind for what wasn't re-reviewed.

---

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT 6.2 Astra review ran through the agent's Codex login in all six rounds, and its findings went into each round. Gemini isn't signed in on this machine, so it was unavailable. The Claude clean-door read is switched off for this agent (`no-supported-framework`).

## ELI10 Overview

Justin wants every project to keep moving as fast as quota allows. A project may slow down only because Token Pacing is holding it back, or because of a real outside wait. Today nothing records why a project is waiting, how far it is from its goal, or whether a wait is genuine. So a project can sit idle or drift, and nobody can tell whether that's justified.

This step gives each project three records: a priority it reads from the owner's setting, a tree of milestones with aggressive targets and honest forecasts, and a written record of every wait. A server-side service checks every wait every few minutes. Most checks need no AI at all. When one does, it uses a small, fast model. An independent judge decides whether a wait is real and whether a step is really done. When a project stops with runnable work and nothing to wait on, it is woken through the Chief of Staff's existing restart path and its limits. If the judge is down, the project can make the call itself within tight limits, and the judge reviews it later.

There is no pilot, because Justin ruled one out. First a throwaway test agent replays our past stalls and about thirty tricky cases. Then every Echo project gets the system the same day. Other agents get it only after the usual maturation review. The main trade-offs are the cost of frequent checking, which has its own daily budget, and giving the judge real authority, which the replay and a tripwire guard.

## Original vs Converged

- **Transcripts.** Originally, every unrecorded stop copied the whole session transcript into records shared with every machine. Now a stop record keeps only an 8 KB excerpt that has gone through the secret scrubber, plus a reference to the existing transcript-checkpoint replication. Why: copying whole transcripts would have spread secrets to every machine and into backups, and would have filled a journal that never deletes.
- **Authority.** Originally, a project could declare the judge unreachable, write its own command results and mark its own steps done. Now the server stamps who wrote each record. An outage is opened only by a new recorder, after 3 transport failures in a row. Command checks run only through a new server runner on the origin machine. `done` is derived, never written by a session. Why: each of those let a confused session certify its own work, which is exactly the failure this project exists to catch.
- **Wakes.** Originally, the judge would wake projects alongside the stopgap through a new wake brake. Now every wake goes through the Chief of Staff's existing attempt path, park and weekly breaker. Each wake carries a stable id across machine handoffs and is deduplicated per stop episode, and the stopgap's wakes share that episode id. Ordinary stalls get a wake too. Why: two independent wakers would double-wake sessions. The first design also had no wake for a project that simply stopped.
- **Priority.** Originally, this step added a message-quote check and a team-member grant to PR 3678's write path. Now this step only reads PR 3678's owner-set priority. It adds one daily summary card of suggestions. The new write paths are follow-ons for Token Pacing. Why: PR 3678 has no message or app approval path, and the team record has no priority grant.
- **Storage.** Originally, records lived in the Chief of Staff journal, with rotation that would delete live records. Now there is a separate `project-momentum-record` kind with `rotateKeep: 0`. It has non-destructive compaction, a paced priority-ordered outbox, a per-project write tracker, a paged current-state record under the 80 KB line cap, and its own sync switch and backup entry. Why: rotation would have deleted live trees and waits, and the old design would have overflowed the journal's rate bucket and line cap.
- **What counts as real.** Originally, any commit counted as progress, and any wait in a fitting category counted as real. Now progress counts only for output linked to the node. Wait verdicts are given per held node and only while the evidence still blocks it. Wait evidence comes from a closed list of typed sources, and owner-wait cards need the judge to confirm that the owner is the one who must act. Why: the owner's central worry is a project that "ships small things all afternoon" while the important step waits.

## Experience fit

- **Goal and source.** The owner's message 150868 says a project slows or pauses only for quota and priority, or for a strong external reason, with intelligent checks from outside the project and from the project session. His three comments on document 2001475e asked for frequent cheap checks of every wait, no pilot, and the project as its own fallback judge. His "yes" at 14:32 PT settled the deadline rule and the held plan.
- **Ordinary journey.** A session writes its tree and its waits. The server checks the waits every few minutes, ends waits that aren't real, wakes stalls, and marks steps done from checks the server itself ran. The owner sees the Work page, gets at most one priority-suggestion card a day, and gets owner-wait cards only when the judge confirms the owner must act.
- **Contrasting cases checked in the review.** An agent-fixable "owner" wait (blocked before it becomes a card), an App Store review wait backed only by a note (marked unverifiable, not ended), a merged PR still filed as a wait (no longer blocks), an owner-paused project (left alone), and repeated refiling of a rejected wait (doesn't cover the node).
- **Trust and asks.** Priority stays owner-only, and this step adds no new approval surface. A refused suggestion isn't asked again without new evidence. Owner cards per day, the accept and decline rate, and how many cards turned out to be agent-fixable are planned measurements. Nothing has been measured yet, so ask load is unknown, not zero.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | security, scalability, adversarial, integration, decision-completeness, lessons-aware, GPT 6.2 Astra | about 45 | about 6 | full rewrite |
| 2 | all six internal reviewers and GPT 6.2 Astra | about 35 | about 15 | §1, §2, §4, §5, §6, §7, §9, §10, Numeric defaults, Decision points |
| 3 | all six internal reviewers and GPT 6.2 Astra | about 20 | about 15 | §1, §4.2, §5.1 to §5.3, §6, §7, Decision points |
| 4 | all six internal reviewers and GPT 6.2 Astra | about 18 | about 15 | §4.1 to §4.3, §5.2, §5.3, §7, §10, §12 |
| 5 | scalability, adversarial, integration, decision-completeness, lessons-aware, GPT 6.2 Astra | about 14, mostly contradictions between sections, and one missing wake path | about 15 | §1, §4.1, §5.1 to §5.4, §6, §7, §10, tables |
| 6 (cap) | all six internal reviewers and GPT 6.2 Astra | 17, three of them security (sandbox parity for command checks, the command environment snapshot, wake requests opening episodes), all fixed | about 12 | §1, §4.2, §4.3, §5.2, §5.3, §6, §10, §11, tables |

Standards-Conformance Gate: ran in every round (8, 12, 11, 16 and 16 flags in rounds 1 to 5; 8 flags in round 6, three of which were fixed after the round (merged-PR deploy blocking, quota clearance needing a project reading, one breaker note per outage)). From round 4 on, the gate read only part of the spec because of its size, and it said so itself ("the supplied draft ends mid-sentence"). In those rounds its flags were treated as partial signal, and the six reviewers read the whole spec.

Per-round reviewer model: the internal reviewers ran as subagents of this Opus 5.5 session in every round.

## Full Findings Catalog

Each round's findings, with the resolution taken, are kept in the round notes in Echo's agent home: `.instar/state/handoffs/project-momentum/converge/` (`r1-*.md` to `r6-*.md`, `r*-codex.json`, `r*-gate.json`). The main findings and resolutions are summarized in Original vs Converged above.

## Proportion

Tier 2. The spec grew from about 150 to about 400 lines. Six of the six allowed rounds were used, because the design can wake sessions and mark work done across every Echo project, and each round found real behavior gaps. That's a lot of review for a single step. It reflects how much authority the step carries, and the left-behind list is short.

## Left behind

**Fixed after the final round, not independently re-reviewed.** At the cap I made the round-6 fixes myself, and no reviewer has re-read them:
- command checks run under the session's own sandbox, and the environment snapshot is a local allowlist of names
- wake requests open an episode only when the stall rule holds
- the shared episode key, with direct wakes logged before delivery and posted as "already woken" when the server is back
- turn-bound assessments, with a fresh check at wake acceptance
- the three refusals on the attempt path: a Momentum check-event at every assessment, a Momentum-specific restart backoff, and the owner-lease lapse kept as a brake
- a follow-up assessment after every wake
- the stall wake reclassified as a judgment-candidate
- the stopgap resuming on a missing heartbeat whatever the list says
- a frozen-scheduler deadline comparison
- spend blocks that are durable before calls, with the takeover cutoff
- progress ignoring Momentum's own repeated check runs

These all go to the build's own review (the /instar-dev side-effects review and the second-pass reviewer), which must cover them explicitly.

**Independent read of those fixes (15:01 PT, a fresh reviewer, checked against the code).** It confirmed six of the fixes as written and found problems in five more. One fix was wrong outright: the stopgap can't derive a turn-end episode key, because it never sees turn-end events. All six problems were fixed in the spec before the build:
- Command checks get a new sandbox wrapper for Codex-bound projects and a refused-paths floor. Claude-bound checks run unsandboxed, as the session already does.
- The episode key is now the conversation key plus the stopgap's own idle-start time, matched within one interval. Inbox deduplication of wakes is new build work.
- A separate `momentum-freshness` record replaces Momentum-written check-events, which would have broken the Chief of Staff's scheduling and progress baseline. The existing restart backoff is kept, with no Momentum-specific backoff.
- The follow-up asks `settle()` to mark the attempt lost.
- Coverage gives overdue time worked out on the server, so the stopgap doesn't compare clocks across machines.
- Spend takeover uses a new complete-read gate, and the loss bound is stated as one block per crashed holder.

**Precision items, not iterated:**
- The Standards-Conformance Gate's remaining Judgment Within Floors flags on starting values: 50/10s, 10-cent blocks, 40% reserve, 30-minute ceiling, breaker 10, couldn't-check 3. Each has a named arbiter, and the brakes can only tighten.
- An older peer ignores the new kind until it upgrades. That is acceptable, because Momentum turns on only once every peer advertises the capability.
- The priority register shows `confirmedBy` and `confirmedAt` only, until Token Pacing's follow-on adds a source record.
- `wake-request` caller identity is bearer-level. That is accepted and bounded by server minting, dedupe, the stall rule and the brakes.
- Journal file modes follow the existing kinds.
- The gate read only part of the spec from round 4 on, because of the spec's size.

**Process incident.** During round 6, a shell glob that matched its own output file grew a review-notes file to 4.8 GB in my scratch directory. It was deleted and rebuilt at 1 KB within a few minutes. The lesson is saved to memory.

## Convergence Verdict

Converged at the round cap (6 of 6, Tier 2). Every review round found real behavior gaps, and every one was fixed in the spec. The last round's fixes weren't re-reviewed and are listed under Left behind for the build's own review. No open owner questions remain: Justin's "yes" at 14:32 PT settled the deadline rule and the held plan. The spec is ready to approve and build. It amends neither the constitution nor the protected list, so the agent approves it itself, under the Approval Only Where Required rule.
