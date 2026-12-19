# Convergence Report: Project Momentum S10, turn-end continuation receipts

**Spec:** [project-momentum-s10-continuation.md](project-momentum-s10-continuation.md). The draft is held in Echo's agent home under `.instar/state/handoffs/project-momentum/s10-draft/`. Its `eli16-overview` path points at the docs location it will take in the repository.
**Slug:** `project-momentum-s10-continuation`
**Converged:** 2026-11-29, at the Tier 2 cap of 6 rounds, followed by post-cap resolutions 1 and 2, two verification reads that both returned CONVERGED-OK, and the second read's two precision fixes.
**Iterations:** 6 review rounds, 2 post-cap resolutions, 2 verification reads.
**Final-round design findings:** round 6 raised 5 design findings, 4 from GPT 6.2 Astra and 1 from the internal review, which also raised 6 precision findings. Post-cap resolution 1 resolved all 11 in the spec. The first verification read found 4 more design findings from GPT, plus 3 precision items and 1 ELI16 overclaim from the internal read. Post-cap resolution 2 resolved those. The second verification read was CONVERGED-OK with 2 precision items, and both are fixed. No safety, security or data-loss finding is left open. See Left behind.

---

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT 6.2 Astra review ran in all six rounds and in the first verification read, through the agent's Codex login. Every one of those returned "serious issues": 5 design findings in rounds 1 to 5, and 4 in round 6 and in the verification read. Each set went into the next revision. Gemini is not signed in on this machine, so it was not run. The raw outputs are `s10-codex-r1.json` to `s10-codex-r6.json` and `s10-codex-verify.json` in the session scratchpad. The findings as fed into each revision are in `s10-round1-codex.md` to `s10-round6-codex.md` and `s10-verify-codex.md`.

**Standards-Conformance Gate:** it was not run in any round. One attempt at 11:07 was refused before it reviewed anything (`specPath escapes specsDir`), because the draft lives in the agent home, not under `docs/specs/`. It should be run once the spec is copied to its repository path.

## ELI10 Overview

When a project's session finishes a turn and leaves work undone, Momentum nudges it to carry on. Today the check on whether that nudge landed is a guess, and the guess can send two nudges into one turn. Nothing times how long a stalled session actually waits.

This part makes the session's own record the proof. A nudge counts as arrived only when its tag appears in what the session received, after the machine noted it was delivering it. On the machine that runs the session there is one slot per session. Every automated nudge has to take that slot first: Momentum's, the backup checker's, the Chief of Staff's restarts, and anything added later. The slot frees only when the nudge is proven to have arrived, or proven not to be waiting anywhere. A stuck nudge becomes a repair job for the agent, never a second nudge and never a card for the owner.

The session's decision at every turn end is read from the records it already keeps. A finished step's check passed. A wait was recorded with a reason. Or the next step is ready. In the last case Momentum sends it straight away, at that turn end. A session making real progress is kept going at every turn end, up to 24 steps a day. A new measure starts timing at every stall and reports how many were still unanswered after 30 minutes. That number is the direct test of the owner's goal.

## Original vs Converged

- **Proof of arrival.** At first the check-back settled a wake as landed when any turn ended after the send. Now a wake is settled only from a receipt: an exact tag in a user-role prompt or queued record of the bound turn, backed by the owning machine's own delivery row. The receipt is written before anything else about that turn. Unreadable evidence holds the next nudge and never sends one sooner.
- **Who may nudge.** At first only Momentum's own wakes were checked, per machine. Now there is one atomic, generation-numbered reservation per session on the owning machine. Every automated sender goes through it. It moves with the session, ends a takeover only on a fence, and keeps a durable outcome per delivery id, so a late retry types nothing. The backup checker no longer types or presses keys itself for any project.
- **Releasing a held nudge.** At first time alone released it. Now only evidence does: a consumed receipt; a drop before typing; two idle empty input reads with an empty queue and capture caught up to a freshly sampled log end; or, failing all that, an agent repair (clear the box, then respawn, keeping the owner's pending messages). A delivery that cannot be proven either way ends `outcome-unknown`, is counted, and is paced like a lost one.
- **The session's decision.** At first S10 said the session's own decision was out of scope. Now it is read from its Momentum records (a node done through S2, a wait with a reason, a runnable node), at the turn end itself. Free text is never parsed.
- **Pacing.** At first S10 changed no pacing, and the timing was described from the code. Now there is one rule inside the Chief of Staff's own fold, the progress-chained continuation. It is capped at 24 a day, needs change evidence timed between the delivery and the turn end, and records which rule admitted each attempt. Holds cover a background task the session just started and a turn the owner opened.
- **Measurement.** At first only `double-nudge` was planned. Now the measure starts at each eligible stall, reports open-stall ages and the unanswered fraction at 30 minutes, and has an independent send log attributed to observed turns.
- **Switching off.** At first a closed gate simply ignored outstanding nudges. Now a binding drains first and stays visible as `draining` until it settles. A drain that cannot settle becomes a repair job.

## Experience fit

- **Goal and source.** The owner replied "Yes" (Project Momentum conversation, 28 Nov 17:35 PT) to the November 28 decision page. That page asked "Should we go ahead with this direction?", and the direction included "project sessions that keep going on their own." The Chief of Staff ruled on 29 Nov at 09:48 that this spec's reading is an implementation choice inside that direction: the session decides through its records, Momentum acts at the turn end, nothing parses free text, and the stall-to-next-step measure proves whether the 30-minute gap is gone.
- **Ordinary journey.** A session finishes a step, makes a linked change and stops with the next node ready. At that Stop, Momentum opens a new episode keyed by the turn, reserves the slot and sends the next step. The receipt in the next turn settles it, and the chain admits the next one at its turn end. The owner sees nothing unless a decision is truly his.
- **Contrasting cases checked.**
  - The owner's own message finishing a turn: not counted as a landed nudge.
  - A nudge stuck in a composer: held, pressed by the sentinel, then cleared or respawned. Never doubled.
  - A background task the session just started: a hold of up to one hour. A server left running never holds twice.
  - A Chief of Staff restart while a nudge is held: refused.
  - A lease or machine takeover: fenced before any typing.
  - A turn shorter than a minute: no chain, ordinary pacing.
  - The gate closing with a nudge in the box: drained.
  - A lost log: recovered by respawn, with the owner's messages kept.
  - The backup checker racing an enrollment: the intake decides.
- **Evidence limits.** The chain's timing depends on source event times within a 30-second skew band. Background detection relies on what the owning machine can see, which is weaker for Codex. Both are named gaps and graduation readings, not assumptions.
- **Disposition.** It fits the owner's stated outcome for productive chains. The waits that remain are listed in Left behind and are visible in the measure.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | codex, decisions, security | 5 + 3 + 6 (and 10 precision) | 0 | owner decision quoted exactly and read as Momentum records; stall-to-next-step measure and real timing; HMAC ids, server-derived Claude path, `queued_command` match, record exclusions, `turnSeq`, one outstanding delivery, cursor before wake, downgrade skip checked in code |
| 2 | codex, internal | 5 + 3 (and 6 precision) | 0 | owning-machine reservation with generation; deterministic ids; `markerAt`; Codex only with a verified rollout; progress-chained continuation; Chief of Staff restarts refused while held; per-key `tickOne`; delivery-row terminal states; Known gaps section |
| 3 | codex, internal | 5 + 3 (and 5 precision) | 0 | continuation scheduled at every Stop; one delivery with an alias for Momentum restarts; fenced takeover; bounded escalation and named repairs; drain before leaving S10; measure from each eligible stall; cancel cannot race its receipt |
| 4 | codex, internal | 5 + 4 (and 5 precision) | 0 | background and owner-turn holds; stopgap through a reserving route; re-queue before respawn; `owner-resumed`; durable outcome per id; `outcome-unknown`; delivery-time baseline; `admittedBy`; send log attributed to turns |
| 5 | codex, internal | 5 + 1 (and 8 precision) | 0 | stopgap actions through the intake in every mode; sampled log end before cancel; immediate settlement and a new episode per productive stop; change timed by the turn end; `uncertain` settlement; persistent-shell hold rules; derived re-queue ids; send log in the literal-send funnel |
| 6 | codex, internal | 4 + 1 (and 6 precision) | 0 | post-cap resolution 1: episode key from binding and turn id; change window strictly inside the delivery and turn end with a 30-second skew band; capture-unavailable recovery; draining bindings stay listed; the freshest-record rule at the intake with a 20-second recheck |
| Verify 1 | codex; internal CONVERGED-OK | 4 (and 3 precision, 1 ELI16) | 0 | post-cap resolution 2: identity tested apart from chain admission; intake catch-up before overriding `working`; re-queue reconciled against consumed records; every stopgap action, for every project, through the intake; enrolled-list shape; queued window start; queue-off drain gap |
| Verify 2 | internal CONVERGED-OK | 0 (2 precision) | 0 | short-turn rationale corrected (the 1-hour floor can apply); the unreachable-server case for unwatched projects, with the alarm naming stuck composers |

Standards-Conformance Gate, per round:

| Round | Gate |
|-------|------|
| 1 | Standards-Conformance Gate: unavailable: not run this cycle |
| 2 | Standards-Conformance Gate: unavailable: not run this cycle |
| 3 | Standards-Conformance Gate: unavailable: not run this cycle |
| 4 | Standards-Conformance Gate: unavailable: not run this cycle |
| 5 | Standards-Conformance Gate: unavailable: not run this cycle |
| 6 | Standards-Conformance Gate: unavailable: not run this cycle |

The draft grew from 221 lines in round 1 to 416, 552, 638, 717 and 765, and to 821 after the post-cap resolutions and final fixes.

## Proportion

Tier 2, about 820 spec lines over 6 rounds plus two post-cap resolutions. That is large for a slice whose goal is short: stop double nudges and time the next step. It is driven by the number of independent senders that can type into one input box (Momentum, the stopgap, the Chief of Staff, future dispatch), across machines that move sessions and leases, and by the input box itself, which cannot be read with certainty. The lesson matches S11's and S12's. Each time a round added a timer or a proxy, the next round found the case it missed. The stable answer was one authority at the machine that does the typing, released only by evidence, with every uncertain end handed to a repair rather than to a retry.

## Left behind

The spec's Known gaps section lists twelve accepted gaps, each with its floor:

1. **Some stalls still wait.** A non-chain stall after progress within the hour waits for the 1-hour floor, or a cadence once the floor's weekly budget is used. A first stall inside a cadence of an earlier attempt waits up to a cadence. A woken turn with no progress waits a cadence on purpose. A productive turn under 60 seconds can wait for the floor. Floor: every case is measured by hold reason, and the Chief of Staff review decides any further pacing change.
2. **"Complete" is not a session write.** A node is done when its accepted check passes.
3. **Cancellation depends on input-box readers** not yet wired to Momentum. Floor: bounded escalation to a repair, never a second nudge.
4. **Codex bindings without a verified rollout stay on S7**, with today's double-nudge risk. Floor: the share of `s7` bindings is a graduation reading.
5. **Messages from other sessions and agents are not reserved.** Floor: they are logged, so `double-send` sees them.
6. **Draining can briefly hold a project's next step.** Floor: open-stall ages show it.
7. **Rollback is tested only against the last release before S10.**
8. **Background detection is limited**, especially for Codex. Floor: the 1-hour bound, and a hold only once per task.
9. **Senders outside the server process** are seen only through the transcript prefix audit.
10. **The capture-unavailable recovery can deliver an owner message twice.** Floor: a duplicate is preferred over a loss, and it happens only after about 9 minutes with no readable capture.
11. **A drain with the durable inbound queue off waits on the repair path.** Floor: the repair request names the cause.
12. **With the server unreachable, nothing presses Enter on a stuck composer**, for any project. Floor: the alarm note names each stuck composer, and the Machine Steward repairs it.

The post-cap resolutions themselves were reviewed only by the two verification reads, not by a full further round. That is the main residual risk. The newest mechanisms deserve a close read at approval and again in the implementation review:

- the turn-id episode key;
- the skew-banded chain window;
- the capture-unavailable recovery;
- the intake's catch-up before overriding `working`;
- the single stopgap route for every project.

## Full Findings Catalog

The raw outputs are in the session scratchpad:

- **GPT reviews:** `s10-codex-r1.json` to `s10-codex-r6.json`, and `s10-codex-verify.json`.
- **GPT findings as used in each revision:** `s10-round1-codex.md` to `s10-round6-codex.md`, and `s10-verify-codex.md`.
- **Internal reviews:** `s10-round1-internal.md` to `s10-round6-internal.md`.
- **The spec at each round:** `s10-round1.md` to `s10-round6.md`, each with its `.eli16.md`.

Each revision's finding-to-section table is kept in the spec's Review history:

- rounds 2 to 6;
- the post-cap resolution;
- post-cap resolution 2;
- the final precision fixes.

Every finding listed there was fixed, or cut in scope with a stated floor, in the next revision. Rounds 1 to 5 are summarised in the Iteration Summary above.

Round 6, the verification reads, and their resolutions:

| # | Source | Finding | Resolution |
|---|--------|---------|------------|
| R6-C1 | codex | Consecutive turns can reuse a consumed wake id | The S10 episode key is `sha256(bindingKey ‖ triggeringTurnId)`. R95 runs two stops in one minute plus a replayed stop, with 2 sends |
| R6-C2 | codex | The chain window admits changes from before the delivery | The event time must fall strictly inside (`delivering` + ε, `turnEndAt` − ε), with ε = 30 s. The band counts as unordered. R115 |
| R6-C3 | codex | Lost capture blocks a drain | The `capture-unavailable` recovery: respawn, owner input kept, `outcome-unknown` / `uncertain`. R119 |
| R6-C4 | codex | Flag-off bypasses the drain | Draining bindings stay listed until they settle. R107 has zero direct keystrokes |
| R6-D1 | internal | The intake's `turn-running` drop undoes the immediate continuation | The freshest-record rule at the intake, with a 20-second recheck. R95c |
| R6-P2 to P7 | internal | Wording, re-queue offset, `chain-link` durability, skew, cancel wording, decision table | Applied as written |
| V1-C1 | codex | R95 cannot pass against the ε band | Identity tested apart from the chain, on a stubbed clock. A turn under 60 s gets ordinary pacing |
| V1-C2 | codex | The intake overrides a correct `working` reading | Catch-up through a freshly sampled offset first. R95c covers an unread `task_started` |
| V1-C3 | codex | The re-queue picks consumed `queued_command` input | Ids reconciled against consumed records. R113 has one consumed and one pending message |
| V1-C4 | codex | Enrollment races a direct keypress | Every stopgap action, for every project, goes through the intake. R120 |
| V1-I1 to I4 | internal | Enrolled-list shape; queued window start; queue-off drain; ELI16 overclaim | Applied. Known gap 11 and R121 |
| V2-1 | internal | The short-turn rationale overstated | Corrected: the 1-hour floor can apply. Added to Known gap 1. ELI16 fixed |
| V2-2 | internal | The server-unreachable case for unwatched projects | Known gap 12, R122. The alarm names stuck composers |

The replay list runs R60 to R122 (72 cases including the lettered variants), and there are 22 unit cases, C01 to C22.

## Convergence verdict

The spec converged at the round-6 cap, with two post-cap resolutions and two verification reads that both returned CONVERGED-OK. Every round-6 and verification finding was resolved in the spec, by a fix or by a scope cut with a stated floor. No safety, security or data-loss finding is left open. Twelve gaps are left behind as accepted risks with floors. The Standards-Conformance Gate did not run in any round, so it should be run once the spec reaches its repository path. Because the post-cap mechanisms had only verification reads, not a full round, they should be read closely when the spec is approved and again in the implementation review. With those two notes, the spec is ready to approve and build.
