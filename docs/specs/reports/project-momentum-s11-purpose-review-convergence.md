# Convergence Report — Project Momentum S11: the daily purpose review built into Instar for every agent

**Spec:** [project-momentum-s11-purpose-review.md](project-momentum-s11-purpose-review.md) (draft held in Echo's agent home under `.instar/state/handoffs/project-momentum/s11-draft/`; its `eli16-overview` path points at the docs location it will take in the repository)
**Slug:** `project-momentum-s11-purpose-review`
**Tracked:** CMT-2422
**Converged at:** 2026-11-29 08:49 PST, at the Tier 2 cap of 6 rounds, with a post-round resolution
**Iterations:** 6
**Final-round design findings:** round 6 raised 7 design findings: 5 from GPT 6.2 Astra and 2 from the internal final review, which also raised 7 precision findings. All 14 were resolved in the spec after the round, by a fix or by a scope cut with a stated floor. None was a safety, security or data-loss finding left open. See Left behind.

---

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT 6.2 Astra review ran in all six rounds through the agent's Codex login. Every round returned "serious issues" with 5 design findings, and each round's findings went into the next revision; round 6's went into the post-round resolution. Gemini isn't signed in on this machine, so it was not run. Raw outputs: `s11-codex-r1.json` to `s11-codex-r6.json` in the session scratchpad.

## ELI10 Overview

Project Momentum already notices when a project stops moving. This part checks something harder: whether a busy project is moving toward what its owner actually asked for. On 28 Nov two of Echo's projects were busy all day and still drifted, mostly doing errands for other projects that never shipped, and the owner had to spot it themselves.

Today only Echo has this check, as a set of private scripts. This slice builds it into the Instar server for every agent. Each evening it compares every project's work against the owner's own words, quoted exactly. It asks two questions: what did the project finish, and where did its time go. Three short checks during the day catch drift sooner. It tells whoever asked for the side work, not just the drifting project, but only when the message really asked for that work.

The evening results feed Momentum's priority suggestions through the same files Echo's scripts write today, so nothing that reads them has to change. The results are signed off once per evening, in a way that holds even when several machines take turns leading. It ships switched off and in watch-only mode, with a $5-a-day cap. Echo's scripts keep running beside it for at least a week of side-by-side comparison before they retire, and they are archived, never deleted.

## Original vs Converged

- **Evidence.** At first the review judged each window from the current state of each pull request and counted only shipped work. Now each check counts only work that is new since the last baseline, by patch id, so an untouched or rebased pull request adds nothing. Unshipped work and the project's own messages count as direction evidence only. The evening review judges the whole day, so one late on-purpose ship cannot hide a morning of side jobs. Groundwork counts only when it names the result it serves.
- **Publishing.** At first each result file was renamed into place on its own, so a crash could leave half a folder for Momentum to read. Now the whole folder is staged and published in one step, only after a manifest and a signed final exist. After five rounds of competing-completion findings, the final is an immutable candidate file per leader in the lease's git tree. Readers take the first valid one in the tree's history and never guess on a shallow history. A group of machines with no shared lease medium publishes nothing and only watches.
- **Requesters.** At first a requester was inferred from which message was open when work happened. Now a reply is linked only when the server is certain which delivered message it answers, through a new field, `purposeReplyOf`, that never refuses a send and leaves Threadline's own `inReplyTo` alone. A link alone never names a requester: the review must judge that the message asked for the work. Disagreement between two readings is reported apart from an error rate measured against an independently checked sample.
- **Pull request credit.** At first credit came from the session binding at push time, which no source records. Now it comes from machine-written worktree readings that saw the commit before it was pushed, with a short link window that cannot take credit from another project. Anything unclear is `unattributed`.
- **Delivery.** At first a brief counted as delivered when the intake accepted it, and deduplication leaned on S7. Now briefs travel only over the signed mesh, are held in durable custody with their own delivery file that cannot block a version rollback, are revalidated against the current leader just before typing, and count as delivered only when the session's own transcript shows them.
- **Journal size.** At first verdicts inlined diff excerpts that exceeded the journal's 80 KB line limit. Now large evidence goes into scrubbed, access-scoped pages referenced by hash.
- **Access.** At first access was checked when results were written. Now restricted projects are left out of Momentum's bearer-readable input, and every published rating is re-checked for current access each time it is served or used, so a revocation takes effect at once.
- **Spend.** At first the daily cap allowed one unseen reservation per crashed leader. Now calls run one at a time, and each is made only after every possible successor holds its reservation.
- **Observe mode.** At first watch-only mode could still suspend node judgments, open a card or point Momentum at its output. Now every consumer is gated on dispatch mode, and the watch-only output goes to a folder nothing reads.

## Experience fit

- **Goal and source.** On 26 Nov the owner called Project Alignment "a fundamental role that all Instar agents could benefit from" and asked for a daily review ("It needs to be daily at least", 149884). On 27 Nov they asked for the re-grounding check "every few hours" (150685), and on 28 and 29 Nov for "robust infrastructure that keeps all projects aligned" (150818, 151429).
- **Ordinary journey.** At 21:00 the review reads every eligible project's purpose record, shipped work and direction evidence. It writes a verdict per project and publishes one folder that Momentum reads. In dispatch mode it sends a fixed-template brief to a drifting or not-started project, and to whoever asked for the side work. The owner gets one informational document. Cards reach them only for proposed closes, merges and changes to plans they approved.
- **Contrasting cases checked.**
  - A busy day of errands that never shipped: `drifted`, not "nothing delivered".
  - A late on-purpose ship after a morning of errands: `partly`.
  - A project that shipped only groundwork: `aligned`, marked support-only, flagged if it continues.
  - A closed project that still merged something: reviewed, not skipped.
  - An owner question answered with unrelated work: no requester named.
  - A conversation made private after publication: its rating disappears at the next read.
  - A dead leader mid-slot: its successor resumes without waiting forever.
  - A machine that pairs later: past sign-offs are copied in and never redone.
- **Evidence limits.** "Substantial" side work and requester attribution are model judgments. Both are measured in the paired week against recorded outcomes and an adjudicated sample, not assumed.
- **Disposition.** Fits the owner's stated outcome. The remaining risks are listed in Left behind.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | codex, Standards-Conformance Gate (advisory), Project Alignment | 5 (codex) + 11 gate flags | 0 | durable intake deduplication, staged whole-folder publish with a completion record, PR credit as unattributed when unproven, references plus pages under the line cap, per-PR and per-worktree baselines; gate flags: offline peer with complete history judged, measured batching, breaker reopening, 512 KB cutoff, endorsement for pasted text, delivery only on receipt, every rotated file read, binding-based mapping, size never changes a verdict |
| 2 | codex | 5 (codex) | 0 | daily window over the whole day deduplicated by item id, custody with pending entries and recovery, one fenced manifest commit, node-level tree check with judge suspension, "sent by the owner" versus "the owner's direction" |
| 3 | codex | 5 (codex) | 0 | one completion decision per slot surviving lease moves, stable brief ids with transcript reconciliation and `unknown`, folders named for the scheduled date, observe-mode consumers gated, spend reservations recoverable by the successor |
| 4 | codex, security, decisions | 5 + 0 (9 precision) + 5 | 0 | separate observe folder, conditional final write, restricted results left out of S8's input, verdict precedence, requester coverage from original records with gaps as unknown; two custody writes in fixed order, machine-away gate, link window, mesh-only intake, date collision, commit caps, claims only for committed epochs |
| 5 | codex, decisions, security | 5 + 2 + 2 | 0 | reservations visible to successors before each call, `requestedBy` only on a judged request, held-brief revalidation, `not-started` before `no-delivery-observed`, no-shared-medium pools observe-only, exactly-one-delivered reply rule, signed final file under the `GitKeyedLeaseStore` contract, S11's own delivery file |
| 6 | codex, internal final review | 5 + 2 (7 precision) | 0 | post-round resolution: immutable final candidates with first-valid acceptance, eligible set before skipping, access re-checked at use, necessary support defined, disagreement split from adjudicated error, `purposeReplyOf` replacing the `inReplyTo` change, finality across pool-size changes, and the seven precision fixes |

Rounds 1 to 3: the per-round internal reviewer results were recorded in the Project Momentum session transcript and are not recoverable from the draft history. The counts above are the GPT 6.2 Astra findings (from `s11-codex-r1..r3.json`) and the round-1 gate flags (`s11-gate-r1.json`, 11 possible violations, parent-principle fit: "fit"). The draft grew from 365 lines in round 1 to 510, 682, 748, 820 and 869, and to 938 after the post-round resolution.

## Proportion

Tier 2, about 940 spec lines over 6 rounds, the full cap. That is large for one slice. It is driven by three things the review has to get right on every agent: one published result per evening across machines that take turns leading, delivery that never repeats or goes stale, and attribution that never guesses. Finality alone took findings in rounds 2, 3, 4, 5 and 6. The lesson matches S12's: each time the design built its own authority mechanism, the next round found a hole, and the stable answer was the existing primitive, the `GitKeyedLeaseStore` contract, used with immutable files.

## Left behind

The four admitted gaps (the internal final review accepted "all four" with their stated floors but did not list them; these are the four the spec itself admits, now collected in its Accepted gaps section):

1. **Commits made and pushed between two readings** go `unattributed`. Floor: credit is never guessed; the unattributed rate and the first-seen-pushed share are graduation metrics per machine; a push-time reading is a maturation-review decision (Open question 1).
2. **Unmarked pasted text with no stored original** cannot be detected. Floor: it stays "sent by the owner" and never becomes direction without recorded endorsement.
3. **Codex drafts typed before the marker change ships** stay unrecovered, as today. Floor: the sentinel is unchanged, and every message after the change ships gets its marker.
4. **A provider charging more than the 30-cent per-call ceiling** cannot be prevented by the spec. Floor: groups are split under the ceiling, every call is reserved and visible to any successor first, and any overcharge is recorded on the slot record as an overrun.

Also left behind from the post-round resolution, each a scope cut with a floor:

5. **An owner document already delivered is not withdrawn** after access narrows. The register and the suggestion pass withdraw the rating at once, and held briefs are revalidated. Floor: documents are rendered only for people with access at render time, and the next document omits what they can no longer read. Withdrawing a delivered document belongs to the documents feature, not to S11.
6. **Threadline replies are not instrumented** for requesters, by design, so Threadline's own `inReplyTo` checks stay untouched. Floor: Threadline items always read "no requester recorded", and coverage names Threadline as uninstrumented.

Carried from earlier rounds, unchanged: the reader limits tracked with the F11 commitment (non-Telegram projects aren't read by Momentum's suggestion pass; an all-couldn't-check day falls back to yesterday's folder for up to 36 hours, with the owner told), the two open questions (push-time readings; whether review-proposed closes should keep waiting for the owner, asked once on a card before dispatch), and the starting values listed in Fixed limits, to be measured in the paired week.

Nothing raised in round 6 is left unclosed. The resolution itself has not been reviewed by a further round; that is the nature of a cap resolution, and it is the main residual risk.

## Full Findings Catalog

Raw outputs are in the session scratchpad: codex `s11-codex-r1.json` to `s11-codex-r6.json`, gate `s11-gate-r1.json`, internal results `s11-round4-security.md`, `s11-round5-decisions.md`, `s11-round5-security.md` and `s11-round6-internal.md`, and the spec as it stood at each round, `s11-round1.md` to `s11-round6.md`. Rounds 1 to 5 are summarised in the Iteration Summary; each design finding there was fixed in the next revision. Round 6 in full:

| # | Source | Finding | Resolution |
|---|--------|---------|------------|
| C1 | codex | An invalid final at the single final path blocks the slot forever | Fix: immutable candidates at `purpose-finals/<slot-id>/<epoch>-<machine-id>.json`, one per commit; the first valid one in shared-branch order wins; a rejected candidate stays and never blocks. Cases 104 (rewritten), 118, 119 |
| C2 | codex | The zero-active-project skip ignores closed or paused projects with new evidence | Fix: each slot works out its eligible set, model-free, before skipping; a failed evidence read means the slot runs. Cases 19 (rewritten), 117 |
| C3 | codex | A publication-time access check cannot enforce later revocation | Fix: `purposeReviewAccessFilter` re-checks current access on every register request and suggestion pass, fails closed when the record isn't held, and keeps running after rollback. Cases 121, 122. Delivered owner documents: scope cut, Left behind 5 |
| C4 | codex | Support-only delivery fits no verdict | Fix: necessary support must name the on-purpose deliverable it serves; shipped support counts as on-purpose delivery with `supportOnly` recorded and a trend finding when it continues; any unfit predicate set gives `couldnt-check (unclassifiable)`. Case 123 |
| C5 | codex | The wrong-attribution metric measures model disagreement | Fix: disagreement reported separately; error estimated weekly from a stratified sample including agreements, adjudicated by a non-party that sees neither reading, with sample size, unresolved count and interval. Cases 107 (rewritten), 124 |
| N1 | internal | Changing `inReplyTo` collides with Threadline's existing field and could refuse replies to the owner; stamping was not gated | Fix: a separate server-stamped `purposeReplyOf` on three paths, never refusing a send (a failed candidate is dropped and logged), gated on the flag and capability gate; Threadline untouched and not instrumented. Cases 95 and 106 (rewritten), 125 |
| N2 | internal | A pool of one's local finals are unknown to a machine that pairs later | Fix: replicated `purpose-final-marker`, a `purpose-pool` state entry, local finals copied into the shared tree before any slot after growth, marked slots never re-finalized; shrink keeps existing finals. Cases 127, 128 |
| P1 | internal | Completion rows for Threadline stamping and `requestedBy` lost or duplicated their owner and gate | Fixed: rows rewritten, plus a Threadline-unchanged regression row |
| P2 | internal | "Current turn" undefined | Fixed: deliveries since the parent's last turn-end capture, or since session start. Case 126 |
| P3 | internal | A `purposeBriefCurrent` answer was not tied to the current holder | Fixed: accepted only when signed by the holder in the freshly pulled lease; otherwise the holder counts as unreachable. Case 129 |
| P4 | internal | "First lands" lookup undefined; shallow clones | Fixed: the commit that added the path, along first-parent history; a shallow or incomplete history accepts nothing. Case 120 |
| P5 | internal | Fixed-limits table said "for the day" | Fixed: "for the pass" |
| P6 | internal | No graduation metric for revalidation supersessions | Fixed: supersession rate by reason added to the graduation evidence. Case 130 |
| P7 | internal | Unclear whether the lease-repo layout is a CODEOWNERS path | Checked: Instar's `.github/CODEOWNERS` names only `docs/STANDARDS-REGISTRY.md` and `.github/CODEOWNERS`, and the lease repository is the agent's own state tree, so the layout is not protected and needs no owner approval; it is reviewed as ordinary code |

**Fixed after the verification read** (CONVERGED-OK, with two should-fix items):

| # | Finding | Resolution |
|---|---------|------------|
| V1 | When a pool grows, a new machine holding the lease before the former single machine copies its finals could re-finalize a slot | No other machine runs any slot until it holds the former machine's `purpose-pool` `several` entry and the pushed `local-` copy commit. If the former machine is away first, its unreplicated slots are recorded `unknown: unreplicated-local-final`, publish no folder, are never finalized, and the gap is reported. A stuck copy push gets a recorded reason on the coverage route and one Chief of Staff note. Case 131 |
| V2 | The reader's results carry only `source`, `rating`, `verdict` and `reviewedAt`, so the filter could not read a `recordRef` | The filter re-reads the result file at `source`, within the configured dir; a missing, unparseable or `recordRef`-less file is withheld. Its two consumers are confirmed complete: the priority route in `projectMomentumStopgapRoutes.ts` and `MomentumPrioritySuggestionService` |

The replay list now runs to 131 cases (15 added after round 6, five rewritten).

## Convergence verdict

Converged at the round-6 cap with a post-round resolution. All 14 round-6 findings (7 design, 7 precision), and the two should-fix items from the verification read, were resolved in the spec, by a fix or by a scope cut with a stated floor. None was a safety, security or data-loss finding left open. Six gaps are left behind as accepted risks with floors: the four the internal review accepted and two scope cuts from the resolution. Because the resolution itself has had no further review round, its new mechanisms (candidate acceptance, the use-time access filter, the pool-size handover and `purposeReplyOf`) should be read closely when the spec is approved and again in the implementation review. The spec is ready to approve and build.

## December 2 rebase review

The original six design rounds and external Codex review above are historical. The November verification resulted in two subsequent corrections and there was no seventh design round. The December 2 independent review checked the exact restored document for the new related-work record, the current main branch’s Codex submit and requester evidence path, and the away-holder coverage clarification. It concurred on the body digest below. This was a focused refresh of the changed sections, with no new external design round.

related-work-review-sha256: 5dab60aabbcf63a597afd2e728d3fe5e7a67320799b62cdabf5f65721debb36c

The Standards-Conformance Gate checked 103 standards on the preceding draft and reported fit with Close the Loop. It raised three possible violations. First, a machine-away record permits resumption from a replicated prefix and supplies no evidence of an unseen tail. The refreshed text requires unknown coverage to stay visible in paired observation and calls for checking that distinction before graduation. Distributed spend retains its separate reservation and acknowledgement floor. Second, the capability gate stays because observe mode still makes model calls and writes replicated records. Third, the historical last-two-fixes caveat is retained above. The final documentation-only change addresses the first finding and received a fresh exact-body review.

The restored runtime keeps the framework-aware Codex delivery path already present on main. Requester context follows a successful pane submit. Queued custody without a submit observer and a remote sender without a verified project binding leave requester attribution unknown. The existing minimum-build fence classifies new brief intake as authority and the two reservation and brief checks as reads.
