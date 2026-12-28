---
eli16-overview: docs/specs/project-momentum-s12-states.eli16.md
tier: 2
title: "Project Momentum S12: wait states, owner-wait cards, agent-fixable waits and the repeat-wake floor"
slug: project-momentum-s12-states
status: converged
author: echo (Project Momentum session)
owner-source: ["Telegram topic 141385 (Chief of Staff), message 150868, 2026-11-28 13:29 PT (\"VERY AGGRESSIVE\")", "Telegram topic 141385, 2026-11-24 21:53 PST, the owner on a Needs-you card: \"it shouldn't be shown at all. This is something the agent should handle and not bother the user with. Cards should NEVER pass the user off to the dashboard. Anything requiring the user's attention should give them an immediate next step which should almost always be an approval or a credential or direct instructions.\"", "Telegram topic 150870, 2026-11-29 00:29 PT: the Windows app case study (\"this is the exact worry I have about various projects wasting time and adding delays ... this project is needed to balance Stewardship out\")"]
agent-agreements: ["Chief of Staff, 2026-11-28 23:28 PT, message ba0484b0: the repeat-wake floor for Momentum-enrolled projects (an agent's agreement on its own pacing, not an owner decision)"]
parent-principle: "Close the Loop"
parent-standards: ["Structure > Willpower", "Judgment Within Floors", "Signal vs Authority", "Verify the State, Not Its Symbol"]
builds-on: ["docs/specs/project-momentum-registry-additions.md (§4.2 wait checks, §4.3 States, §5.1 judge, §5.3 Backoff, §6 capture, §7 audiences)", "PR #4113 (S9, the §10 replay)", "src/core/ChiefOfStaffWaitCards.ts", "src/core/ChiefOfStaffLoop.ts", "src/core/ChiefOfStaffStore.ts (foldProjectCheckState, buildCheckEvent, the binding-lifecycle unknown-event path)", "src/core/ProjectMomentumRecords.ts (WRITERS_BY_TYPE, receive validator)"]
amends: "docs/specs/project-momentum-registry-additions.md §4.3, §5.3 (Backoff) and §2.7 (breaker counting)"
review-convergence: "2026-12-02T12:08:59.263Z"
review-iterations: 11
review-completed-at: "2026-12-02T12:08:59.263Z"
review-report: "docs/specs/reports/project-momentum-s12-states-convergence.md"
related-work-review-sha256: 13ab15688edbbc3227fa5505457525ddfac9573a89ffc3ccd31800e71d6c487a
cross-model-review: "codex-cli:gpt-6.2-astra (degraded: timeout)"
cross-model-review-reason: "Round 10 cross-model attempt timed out; Round 9 narrowed the slice to owner-local judgment. Final scoped check was assigned to the same reviewer."
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (Project Momentum session), 2026-12-02 04:08 Pacific, after reading the scoped review and verifying the updated tracked carrier."
---

# Project Momentum S12: wait states, owner-wait cards, agent-fixable waits and the repeat-wake floor

## Context

Project Momentum watches every project an agent runs and nudges a project that has stopped moving. This part decides what the Chief of Staff and the owner see when a project is waiting, and closes the places where a wait still lets time slip.

The converged Momentum design describes how wait facts should reach the Chief of Staff, but no build part carried that section; the replay built in part 9 found the gap on 28 November. The same replay showed the Chief of Staff's restart pacing holding a second same-day stall for 24 hours after real progress, and the Chief of Staff agreed a shorter floor for Momentum projects that night. The owner then sent a case study on 29 November: a safety check became a 12-hour wait that an agent cleared in 15 minutes once asked.

## Problem statement

1. Owner-accountable waits never reach the owner as one clear, actionable card, and nothing stops an agent-fixable or agent-decidable ask becoming an owner card.
2. A project whose every runnable step is held by real waits reads `stalled` and may be restarted for nothing; equally, a self-made or unconfirmed wait could hide a stall.
3. A wait whose checks keep failing looks as current as a freshly judged one.
4. Off-tree work while active steps stall reads `stalled`, not `drifting`.
5. A project that makes linked progress and stalls again the same day waits up to a full cadence (24 h on Echo) for its next wake.
6. A wait whose cause an agent can fix in minutes (the Windows case) is treated as a reason to stop for hours, and nothing asks for the fix.

## Scope decision: approvals, credentials and escalations go to the Chief of Staff session

Rounds 1 to 6 of this review showed that letting Momentum mint and consume owner approvals or credential drops would need a second approval and secret system: a typed standing-grant store, spend reservations, slip binding and consumption across machines, durable Secret Drop links and a place to store the dropped secret. The Chief of Staff session already owns these: it applies the owner's standing policy (for example the daily discretionary budget and the standing approvals), and it raises a Face ID approval or a Secret Drop through the existing app paths only when the owner is really needed.

So in S12, Momentum sends a **typed request to the Chief of Staff session** (§2a) for: an owner wait whose action is an approval or a credential, and every escalation in this spec (a security category other than `none`, `fix-unresolved`, a failed or unacknowledged handoff, a wait leaving its horizon, `unknown`, a cap reached). Momentum's own owner cards are only for the one kind no agent can do or decide: a **physical or personal step**, given as one direct instruction. In this spec, "Chief of Staff note" always means this typed request to the Chief of Staff session, never the loop's owner-facing daily note.

## Delivery and activation scope

PR #4120 is S12a. It delivers the wait facets, evidence freshness, drift reporting, and repeat-wake pacing in §§1 and 4–7, with the S12 capability gate. It does not create owner cards, dispatch approval or credential requests, or route fix and release wakes. Its initial release keeps Momentum off by default. When explicitly enabled, S12a counts no owner wait toward coverage and adds no owner-wait restart exclusion. If an uncovered runnable node coexists with a covered node, S12a returns no all-held facet and does not suppress the existing project-level assessment. A restart targets a session, so S12a adds no per-node restart API. Before S12b uses mixed owner or remedy facets to dispatch actions, carry the ordinary uncovered and delivered remedy node IDs in the action input and verify which work the brief identifies. The S12a verification checks facets and pacing through the existing capture and Chief of Staff paths. The full card and request cases are acceptance criteria for the subsequent slice.

PR #4132 owns the remaining owner intervention paths in §§2 and 3. Before activating those paths, its review must resolve the following:

- Treat the S12a capability as proof only for S12a records. Use a distinct S12b capability or verify that an S12a replica accepts every S12b record and advances to a later ordinary record before sharing the same capability.
- Scope the root-idle episode identity, remedy, wake, probe, release and handoff to the affected run or booking. Share one result only when a verified effect satisfies each episode independently.
- Separate legacy owner-card deduplication from restart eligibility. A rejected, unanswered, expired or withdrawn wait must not keep a runnable node protected. A still-valid away-machine hold has the bounded exception described below.
- Keep no-Chief requests on an agent-side queue until a Chief of Staff recipient is available. Set a total deadline and bounded concurrency for sibling inventory reads, treating unread partial inventory as incomplete.
- Bind approval and credential request identity to policy-relevant terms. Persist request identity and revision at intake, check the current revision again at action claim, use the identity for supported idempotent actions, and reconcile an ambiguous old outcome before acting on a replacement.
- Require a positively authorized typed operation for an automatic fix. Recognize physical and personal instruction operations server-side before opening a Done card. Route an unrecognized or approval-like operation to the Chief of Staff. A model's security label alone cannot lower the server's approval floor. An explicit owner park still blocks fix and release wakes. Review how the automatic pacing park and breaker apply separately, and test both cases.

## Proposed design

### 0. One judge call, one inventory (shared by §2 and §3)

The judge's existing wait-judgment call (parent §5.1), and the parent's root-idle look for a project with no filed wait, gain structured answers in the same call, never a second call:

- `ownerConfirm`: `confirmed | not-confirmed | couldnt-check`, for waits whose `accountableParty` is `owner`. On `not-confirmed`, the judge also returns the corrected `accountableParty`.
- `ownerAction`: for a `confirmed` wait, one typed action `{ kind, service, instruction?, operation?, amountCents?, termsRef? }`. `kind` is `approval | credential | instruction`. `service` must name a service in the inventory or the wait's evidence. `instruction` (required for `instruction`, at most 200 characters) is the one direct step. For `approval`, `operation` is from a closed list (`spend`, `accept-terms`, `other`) and carries its policy-relevant terms (`amountCents` for a spend, `termsRef` for terms), so the Chief of Staff can tell two requests at the same service apart. The judge never supplies a URL, a target or an account.
- `agentFixable`: `{ fixKind, fixStep, expectedMinutes, securityCategory } | null`, for any wait or root-idle look. `fixKind` is `book-through-queue`, `handoff-to-owning-session` or `safeguard-in-own-scope`. `fixStep` is one judge-written line, at most 200 characters. `securityCategory` is one of `credentials`, `permissions-and-trust`, `gates-and-sentinels`, `network-exposure` or `none` (§3).

**Validation and authorship.** A new `validateWaitJudgmentBody` checks every answer against its closed list and size cap, on write and on receive. Owner and fix answers count only on records whose `writerRole` is `judge`. Every new record type in this spec is added to `WRITERS_BY_TYPE` as server-only with its own body validator, and none is in `SESSION_WRITABLE_TYPES`.

**Held-access inventory.** Read once per Chief of Staff pass (cached for the pass, 10-minute time-to-live) and given to the judge fenced as untrusted data: each machine's browser-profile account listing (`GET /playwright-profiles?view=accounts` through the existing sibling-machine path; service names and masked identities only); vault item names relevant to the wait's named service (never values); the capability registry (`GET /capability-registry`); and the "Access you already hold" listing.

**An away machine.** A pool machine that cannot be read contributes its last-known listing, marked with its age, as a lead. Its first failed read is persisted in a `machine-away` record (replicated). For up to 6 hours after that the inventory counts as incomplete for waits whose service that machine's last listing held: `ownerConfirm` is `couldnt-check` and no new card opens. A machine whose last listing held nothing for the service does not hold the card. Crossing the 6-hour mark triggers exactly one reassessment of the affected waits; from then on the judge rules on the readable machines plus the aged leads, and the record stores that limitation. A never-read machine starts its clock when it joined the pool and contributes no leads.

**Provenance.** The `wait-judgment` record stores the inventory item names relevant to that wait, a per-wait digest over whether each item is present (never read times), the machines read with each lead's age, completeness, and the prompt version. A changed digest makes that wait's `ownerConfirm` stale; a stale answer keeps an open card until the new answer arrives.

The objective text of a wait is session prose: fenced as untrusted data in the prompt, never on a card, never in another session's prompt.

### 1. Wait facets (§4.3, first bullet)

A wait **counts toward all-held** only when: its standing ruling is a settled judge-written `blocks`, or an unexpired self-judged keep during a recorded outage whose last ruling before the outage was a judge-written `blocks`; it is not an owner wait answered `not-confirmed` or still unanswered; it is within its **facet horizon** (the earliest of its `reviewDeadline`, its latest settled ruling plus 72 hours, and the first filing of its lineage plus 7 days); and no node it holds has been held, by any chain of waits, for more than 7 days. **Lineage** is structural: the wait's evidence references plus the nodes it holds, never its objective text.

A node is **covered** only when a counting wait names it and holds it with a blocking disposition. A delivered remedy step (§3: its fix wake recorded delivered or its handoff acknowledged) is covered by its own fix episode; an undelivered remedy is not. Ordinary uncovered nodes and delivered remedies are evaluated separately: the Chief of Staff's assessment runs on the ordinary uncovered nodes only, so it can still restart a stalled independent node, while delivered remedies alone never cause a restart. The facet for a project, computed once per Chief of Staff tick from the Momentum fold and passed through a new optional input `momentumFacet(conversationKey)`, is one of: `owner` (an eligible instruction card exists or an owner wait is routed to the Chief of Staff, §2), `all-held` (every runnable node covered), `fix-in-progress` (the only runnable nodes are delivered §3 remedy steps), or null. A facet needs a **non-empty** runnable set: an unfinished root with no runnable nodes still gets the parent's root-idle look.

**Meeting the Chief of Staff's verdict.** The facet is recorded on the check-event as `waitFacet` (added to `CheckEventInput`, the receive validator and `KNOWN_FIELDS`); it is not the project verdict.
- When every runnable node is covered, the facet is applied **before** the Chief of Staff's judge call: the check records `moving` with the facet, costs no judge call, and does not restart the project. Readers render the facet ("all steps waiting", "held: fix in progress", "waiting on you"), never progress. Pacing reads `progressSeen` and `linked-progress`, never the verdict.
- When any runnable node is uncovered, the Chief of Staff's own assessment of those nodes stands and may restart the project; an open owner card stays open beside it.

**Wiring into the Chief of Staff code.** Momentum owner cards use their own card-id namespace (`momentum-owner:<conversationKey>:<lineage>`) and their own open and close path in `ChiefOfStaffWaitCards`. `clears()` skips check-events that carry a `waitFacet`. Whenever a project has any Momentum owner wait (eligible, couldn't-check, routed to the Chief of Staff, or withdrawn within the last 24 hours), the Chief of Staff judge's verdict list omits `waiting-on-user` and a returned `waiting-on-user` is recorded as `moving` with the facet `owner`, never remapped to `stalled`; nodes held by any Momentum owner wait are never restart targets. So the legacy `derivedNeeds` dashboard note is never produced for it and the project is not restarted for an owner wait. The loop's own done-item `waiting-on-user` path (`ChiefOfStaffLoop` confirm-done cards) is unchanged and outside this spec. `workProjectsRoutes` renders the facet.

A wait that leaves its horizon stops counting, with one Chief of Staff note per project per day. An owner wait answered `not-confirmed` produces one note at that first answer, naming the corrected accountable party.

### 2. Owner waits: instruction cards and Chief of Staff requests

### 2a. Requests to the Chief of Staff session

A request is one `cos-request` record (kind, service, operation, amount or terms reference where relevant, wait lineage, project conversation key) plus a typed message to the Chief of Staff's conversation through the existing agent-message route (`POST /messages/send`, type `request`), sent in the same pass. The recipient is resolved **by role at send time, never by a session name**: the conversation bound to the Chief of Staff role (on Echo, the Chief of Staff topic), mapped to whichever session and machine currently hold it in the pool session list; if the role has no bound conversation, the request stays in the agent-side queue for delivery when the role becomes available. It is sent so it is handled within minutes, not at the daily note cadence. The message carries only the typed fields and the record id. A failed send is retried once per pass, at most 3 times; the request counts as acknowledged when the Chief of Staff's acknowledgement is recorded as a server-written `cos-request-ack`, keyed by the request id so a resend after a restart is idempotent and never writes a second record. After three unacknowledged passes, record the pending request for agent-side reconciliation under PR #4132. Deduplicate by wait lineage, kind, and the digest of policy-relevant terms. Changed terms supersede the old request. Use the request identity through intake and any supported idempotent action, and reconcile ambiguous results before retry.

**Approvals and credentials.** A confirmed owner wait whose `ownerAction.kind` is `approval` or `credential` becomes a `cos-request`, never a Momentum card. The Chief of Staff session decides under the standing approvals and budget, acts itself where they cover it, and raises a Face ID approval or a Secret Drop through its existing app paths only when the owner is truly needed. The wait stays held until its evidence reads resolved at a judge look (rechecked at most every 30 minutes while the request is open); the facet is `owner` meanwhile, so the project is not restarted for nothing.

### 2b. Instruction cards

**Card eligibility.** An instruction owner wait opens a card only when: its standing ruling is a judge-written `blocks` (never self-judged, never objective-only, not lapsed); `ownerConfirm` is `confirmed` on a complete inventory (or readable machines plus aged leads after 6 hours); `ownerAction` is valid; and `agentFixable` is null.

**The card.** The lease holder writes one `owner-card` record bound to the wait lineage and revision and the service, and renders it as an existing `answer`-kind wait card in `ChiefOfStaffWaitCards`: the need text is the validated `ownerAction.instruction` line (`inertText`, credential scrub), and the card's answer tap is the Done tap. Done records `owner-reported-done` and triggers a judge look; it carries no authority. One look is allowed per Done tap, at most one every 15 minutes and three a day. If the look reads unresolved, the card stays open with a line saying the step does not read as done yet.

A card never says "open the dashboard" and never shows the session's objective text. **Release wake:** when the wait ends, its held nodes release and one `release-wake` (§3) reaches the project at once.

**Several waits.** One owner card per project, showing the wait whose horizon expires first; the next appears when it ends. **Anti-nag:** after a withdrawal, the same lineage does not reopen a card for 24 hours; a genuinely different eligible wait opens immediately.

**Card lifetime.** A Momentum card closes only on its wait's end record, on ineligibility for a reason other than `couldnt-check`, or on a park or owner pause. A later verdict from independent work does not close it; a loss of eligibility caused only by `couldnt-check` keeps it open and spends no reopen.

**Prompt arrival.** When a wait becomes eligible, Momentum marks the project dirty in the Chief of Staff loop, so its check runs within `dirtyGapMinutes` (30 minutes by default). The dirty mark is in memory on one machine, so at boot and on a lease move the loop re-derives every project with an eligible wait and no current card.

**Admission.** Cards reach the owner through the existing Needs-you path that `ChiefOfStaffWaitCards` already feeds, using the existing `answer` card kind, so no app change is needed. When the feature is turned on, any legacy wait card already open for a project with a Momentum owner wait is closed once. S12 does not enable the Needs-you owner-admission gate.

### 3. Agent-fixable waits (the owner's case study)

When the judge answers `agentFixable`, the wait **stays real**: its held nodes stay held and the safeguard is not skipped. Every fix runs in a durable `fix-episode` record (episode id, the wait lineage or, for a root-idle look with no filed wait, the root's frontier nodes as the affected nodes, the bound resource, a deadline, and the typed probe that proves the fix). For a filed wait the episode deadline is the wait's `reviewDeadline`; for a root-idle episode it is 24 hours, and its lineage is the conversation key, the root id and the resource ids. `fix-in-progress` ends at the first unresolved recheck. The remedy id, the one-fix-wake limit, the probes and the release all key on the episode, so a root-idle fix behaves exactly like a filed one and survives a lease move. An `agentFixable` answer counts only when the wait (or the idle project) has a probe-able typed evidence reference, `resource:<id>`, or a typed check. `resource` is a new evidence type, accepted on session writes only under the version gate. For an idle root with no filed wait, the server attaches `resource:<id>` itself when the project's latest turn-end capture references a registered resource's booking or cancellation record (for example a Studio Turns booking), so the root-idle look triggered by part 6's turn-end stall wake sees it. Absent such evidence the answer does not count; otherwise it is recorded `fix-unresolved` with one Chief of Staff note.

- **Resource registry.** A replicated `resource-registry` record, written only by the lease holder from the configured list, maps each resource id to its kind, a typed probe per fix kind that proves the fix is in place (for example, for a machine's run safeguard, a check that the independent stop is registered), and, per `fixKind`, the owning conversation (by conversation key, never by tmux name): for example the Studio test-slot queue's `book-through-queue` owner is the Studio Turns conversation, and a named machine's `handoff-to-owning-session` owner is that machine's Stewardship conversation. The record is rewritten only when the configured list changes. Entries are validated when written; each fix record stores the registry digest it used, so a lease move cannot silently change the target.
- **A bound target.** The server resolves the target from the typed `resource:<id>` evidence and the registry. An unlisted or ambiguous resource gives `fix-unresolved`, one note and no wake.
- **Security settings.** The judge's typed `securityCategory` decides: any value other than `none`, or any doubt (a missing or invalid answer), sends the step to one Chief of Staff request, never a handoff or an in-scope action. The request is marked `owner-decision-required: security-trade-off`: a security trade-off needs the owner's explicit yes under his standing rule, so the Chief of Staff raises it as a Face ID ask and never settles it under the discretionary budget or a standing approval. Adding a safeguard for one's own run (an independent stop, a booking, a time limit) is `none`.
- **Scope.** `safeguard-in-own-scope` is accepted only when its target is structurally inside the binding's linked repositories or branches and the binding records write access there; otherwise it becomes a handoff to the registry's owner for that fix kind.
- **A remedy step.** The fold adds a computed runnable node `remedy.<hash>` (`<hash>`: the first 16 hex characters of the SHA-256 of the wait lineage). `remedy.` is reserved and refused in `validateNodeRevision`, which also runs on receive; an existing node already using it is read as an ordinary node. The remedy is not stored: it does not count toward tree caps, the priority register or done detection.
- **A fix wake.** In the same wait-check pass that recorded the answer, the project is woken with a brief from a fixed template: the `fixKind`, the bound resource id, and the judge's `fixStep` quoted as untrusted request text. `fix-wake` is a distinct action kind that the attempt set, `nextActionAllowedAt`, the park and the weekly breaker ignore, with its own episode key. It respects owner pause and parking and the per-project weekly fix-wake cap. At most one fix wake per wait lineage.
- **The handoff.** For `handoff-to-owning-session`, the server sends the owning conversation a typed request (fix kind, resource id, requesting project's conversation key, and the judge's `fixStep` quoted as untrusted request text) through the same route as §2a. The request is a signal: the receiving session's own rules decide what it does. Open handoffs are deduped by resource, fix kind, and affected run or booking. Share an outcome only when the same proven effect satisfies each episode, and each receiving conversation gets at most 6 a day (beyond that, a Chief of Staff request). A failed send is retried once per pass, at most 3 times, then a Chief of Staff request. It counts as acknowledged when a server-written `handoff-ack` record exists; a delivered handoff unacknowledged after 30 minutes becomes a Chief of Staff request.
- **Restart decision.** A project whose only runnable nodes are remedy steps has the facet `fix-in-progress` once the fix wake is recorded delivered or the handoff acknowledged. A remedy whose wake was refused by the cap, or that is `fix-unresolved`, is recorded `remedy-not-started` and shown as such; it gets no facet.
- **Recheck.** `recheckAt` is the judge's `expectedMinutes`, clamped to 5–30 minutes. If the evidence then reads resolved, the judge rules the wait ended, the remedy and held nodes release, and a release wake goes out. If not, one Chief of Staff note, and the wait keeps a cheap probe of its typed evidence at most every 30 minutes until its `reviewDeadline`; the judge is called again only when the probed evidence changes.

**Release wakes.** When a wait ends on a verified fix or an owner card's resolution, the fold first applies every remaining hold; a `release-wake` is sent only if a node actually becomes runnable, never while another wait still holds it. It is sent at most once per node becoming runnable, respects owner pause and parking, and does not count toward the fix-wake cap. Its delivery identity is distinct from the earlier fix wake, including when a fix is verified within the receiver deduplication window.

**What people see.** The Momentum view and the Chief of Staff note render "held: fix in progress" or "remedy not started" from the fold; the fix brief also asks the session to say so in its project update, never "nothing needed". In the bearer-readable view a fix shows only fixed server text for its `fixKind`; `fixStep` is shown only to the owner's dashboard session and the Chief of Staff session, and removed after access revocation (parent §7).

### 4. Last verified (§4.3, fifth bullet)

From the first failed probe on a wait's current revision (§5), its held nodes show "last verified at T", T being the time of the wait's last settled judge ruling. A wait left unchecked for budget reasons past its `recheckAt` shows "not rechecked (budget)"; that skip writes a couldn't-check record with reason `budget`, which never counts toward §5.

### 5. Unknown

The streak is counted from **failed probes**, because the parent suppresses judge calls while a source breaker is open. Only the lease holder probes. Publication rechecks the lease and its epoch after asynchronous reads. A budget refusal writes no probe. Duplicate probe records for one source and slot use the earliest failure and the latest success, independent of read order. Each failed cheap probe writes one durable `source-probe` record with an id derived from the source, the wait lineage and the scheduled slot; records are written until that source reaches three distinct failed slots on the lineage, then at most one per source and lineage per day. The first successful probe after a failure also writes one record (`ok`).

- After three consecutive failed probes for one required source on a lineage (budget skips excluded), only the nodes that wait holds show `unknown`. The judge may mark a wait `unknown` sooner when it reports the evidence is gone.
- A settled `blocks` ruling whose evidence then fails 3 consecutive probes lapses to unknown, with no extra model call.
- The streak carries across revisions of the same lineage. A successful probe resets only the source it verified. A new lineage or a settled ruling resets all source streaks.
- Chief of Staff notes for `unknown` are grouped per evidence source per project per day.

### 6. Drifting

The Chief of Staff's check-event gains `progressEvidenceIds` (at most 256 ids of at most 128 characters; added to `KNOWN_FIELDS` and the validator). Over either bound, the event records `progressEvidenceTruncated: true` and the drift label for that check is couldn't-check. Project activity is trusted output among those ids that is not one of any node's named artifacts, newer than the previous turn end; it is passed to `assessTurn` as unlinked activity, so off-tree work while active nodes stall reads `drifting`. Session chat text is never activity. Drifting is a label only. The unlinked activity used to compute it does not itself reset the Chief of Staff attempt counter. The existing Chief of Staff check uses observed merges and diffs from the bound repository or verified done-item changes as evidence. An S12 linked-progress reset separately requires a Momentum node artifact.

### 7. Repeat-wake floor (amends parent §5.3 Backoff and §2.7)

For a Momentum-enrolled project while `projectMomentum.enabled` is on:

- **Binding and attempt identity.** The authoritative executing outcome records the current binding identity. Fingerprint scope includes that binding and the restart attempt; only a started attempt whose recorded binding equals the current binding is eligible for credit. A replacement binding starts empty and cannot credit the previous binding’s attempt, including when that attempt remains in the journal. Unstamped older attempts cannot earn credit.
- **Local judgment and unknown evidence.** This slice judges only sessions the authoritative ownership record assigns to the local machine. It uses complete, freshly read local journals for evidence. Peer-owned or unconfirmed sessions read as “unknown, judged by its owner” and get no credit, wake, or restart from this machine. Enrollment is tri-state: off or confirmed not enrolled retains the regular Chief of Staff behavior; enrolled requires local evidence; unknown withholds restart. A complete disk read alone cannot confirm absence in a pool. Until a fresh complete peer enrollment proof is available, a missing enrollment in a multi-machine pool remains unknown. No advertised peer head is used to infer present scope.
- **Claim fence.** Immediately before proposing a wake, reread the full local Momentum view. Require the same open episode and unchanged latest stall observation in the same binding and attempt scope. Carry the check as a local-only guard to the executor, where it runs again inside the conversation lock after the executing record is durable and immediately before the side effect. Refresh the signed lease, owner pause and current action gate after the durability wait and after the injector’s work-state read. Exclude only that claim’s own intent from the scope comparison. A changed observation, resolved episode, unknown read, or ownership move gives no effect.
- **Attempt-owned fingerprints.** A capture records only successful fingerprint reads under the binding and restart attempt identity that remained stable throughout the read. Failed reads remove that source from the snapshot. Starting a new restart attempt, retrying a turn assessment, and changing bindings each start from an empty baseline. The first successful read establishes the new baseline. A same-scope reassessment may keep a successful turn baseline for sources it can still read, and cannot establish that baseline for an earlier turn. A legacy snapshot without an identity cannot establish pacing credit. Scope changes during the read discard that read. Scope changes before the linked write discard the proposed credit.
- **Linked change, attributed once.** A linked change needs both a changed fingerprint compared within one scope and a turn-end assessment of `progress`. Only observations owned by the named started attempt count toward its pacing. If the journal write fails, a fresh retry starts with an empty baseline and cannot recompute credit for a different fingerprint. The normal assessment will need another interval to prove progress again.
- **Written to the Chief of Staff's journal at once.** Momentum writes a `binding-lifecycle` record with event `linked-progress`, current `bindingHlc`, the server writer, and the change key, observation time and attempt key. Older builds store and ignore unknown lifecycle events. Same-attempt observations count once per binding and change key, and the earliest display time is retained. The record key distinguishes attempt identities, including a missing identity, to prevent last-write-wins from discarding conflicting attribution. Conflicting or absent attribution gets no pacing credit in either receipt order.
- **Held intents.** A qualifying `linked-progress` entry recomputes the due time of any wake intent already held by a backoff refusal for that project under the floor.
- **"Followed by progress"** means a linked change carrying that exact started attempt's key. Attempt order comes from the lease epoch and a counter that advances past durable claims in that epoch, including after a process restart. Observation timestamps are for display and are never compared with another machine's attempt timestamp for attribution.
- **Reset.** Count attempts after the latest credited attempt in lease order. Legacy `progressSeen` checks retain their existing reset behavior. Late evidence for an older attempt leaves newer unsuccessful attempts counted. An explicit owner pause remains in force. Replay clock skew and both receipt orders and compare the counter, breaker, park and next eligible wake.
**Stalled Momentum projects.** When a project is enrolled, stalled and eligible to wake, the next check and retry are due 30 minutes after the first delivered wake, then after one hour, two hours and four hours. Further intervals stay at four hours. A check can run earlier without permission to restart earlier. Count each started run or injection once by its intent. A refused, lost or dropped delivery, a registration alone and a redirect do not count. Verified progress resets the sequence. The existing floor and chain after progress still apply.

The third delivered wake in a run without progress sends one internal notice to the Chief with the reason. The owning machine first checks complete records and durably reserves the third intent before sending. The Chief loop submits the notice at most once through ordinary messaging. A crash or loss of leadership after reservation and before submission, or a refusal, can leave the Chief without the hint. The loop logs refusals and unconfirmed sends. Project retries continue independently. A delivered correction moves the deadline and consecutive corrections back off up to four hours without increasing the wake count. No owner message allowance is used. An inconclusive check or redirect does not end the run. A live stalled assessment can start the clock before the Chief has a verdict. The current wait and runnable step are checked again before acting. This retry path ignores both `maxRestartsWithoutProgress` and `breakerRestartsPerWeek`, including custom values. Both limits still apply elsewhere. Named waits, pauses, stops, closed projects, leadership, quotas and the list of eligible projects still take precedence.

*28 December 2026. This correction separates stalled retries from routine checks and records the single notice after three delivered wakes. The review stamp above applies to the earlier text.*

- **Floor.** When the latest attempt has qualifying linked progress, the next attempt is allowed `projectMomentum.repeatWakeFloorHours` (default 1, never below `chiefOfStaff.minCadenceHours`) after that attempt. After a floor wake without progress, a stalled project uses the retry intervals above. Other work keeps its existing cadence and limits.
- **Breaker.** A progress-followed attempt never counts toward the weekly breaker or the park. Floor-shortened attempts are capped at `projectMomentum.floorWakesPerWeek` (default 10) per project per rolling 7 days; beyond that they fall back to the full cadence and never park.
- **One config helper** builds `CheckStateConfig` for all nine call sites of `foldProjectCheckState`, including `jitter` and the new fields; each new key is clamped (floor [`minCadenceHours`, 24 h]; weekly caps [0, 28]).

**The chain beside the floor (S10).** S10 adds the progress-chained continuation next to this floor, also inside `foldProjectCheckState`, so the Chief of Staff stays the only pacing authority. When the last attempt was a Momentum wake consumed by a backed receipt, and that turn made an ordered linked change (a `chain-link` lifecycle event), the next attempt is allowed at that turn's end. It has its own cap, `projectMomentum.chainedWakesPerDay` (default 24, clamped [0, 48]), and is outside the floor's weekly budget. The fold returns which rule admitted each attempt (`allowedBy`: `none`, `chain`, `floor` or `backoff`), and each claim stores it as `admittedBy`. The chain cap counts `chain` attempts, and `floorWakesInWindow` counts `floor` attempts. Past the chain cap, this floor applies as before. See docs/specs/project-momentum-s10-continuation.md §7.

**Version gate.** The new Momentum record types (`owner-card`, `cos-request`, `cos-request-ack`, `machine-away`, `resource-registry`, `source-probe`, `fix-episode`, `fix-unresolved`, `remedy-not-started`, `fix-wake-delivered`, `handoff-ack`, `owner-reported-done`, each with a server-only writer and its own body validator) are written only while every pool machine advertises the new capability `stateSync.projectMomentumS12` (the existing `stateSync.projectMomentum` is advertised by parts 1 to 9 too, so it is not enough). The capability set is re-read before every write and whenever a machine's advertised capabilities change, so a join or an in-place rollback stops new writes at once; while any machine lacks it, these records are not written and the features that need them stay off. Turning `projectMomentum.enabled` off stops future writes. It does not make old readers compatible with existing records.

## Fixed limits

| Limit | Basis | Counterexample considered | Verdict |
|---|---|---|---|
| 3 failed probes before `unknown` and before a settled `blocks` lapses | the parent's default count | a 6 h probe interval makes 3 probes ~18 h; "last verified at T" shows from the first miss; a lapse never releases a node | judgment-candidate, floor 3, judge may only tighten |
| Floor 1 h | `chiefOfStaff.minCadenceHours`; Chief of Staff agreement | fix and release wakes are exempt from all pacing; the first wake after a stall is immediate | tunable, clamped [minCadence, 24 h] |
| 10 floor-shortened wakes / week | twice the existing breaker; overflow only returns to the full cadence | a very productive week waits the full cadence, never parks | tunable, clamped [0, 28] |
| 14 fix wakes / project / week; one per lineage | a recurring fix needs the Chief of Staff | each beyond the cap gets a note | tunable, clamped [0, 28] |
| Fix recheck 5–30 min, then cheap probes at most every 30 min | the parent's wait-check backoff ceiling is 30 min | a 2 h fix: probed, the judge only on change | tunable, clamped [5, 30] |
| 24 h reopen per lineage | the owner asked for no needless asks | a different ask opens immediately | tunable, clamped [1, 72 h] |
| 6 h away-machine hold | a laptop overnight is the usual case | only machines that held the service hold it | tunable, clamped [1, 24 h] |
| Horizons: ruling + 72 h, lineage + 7 days, node 7 days | stops a self-made wait hiding a stall | a long external wait stops counting toward all-held, so the Chief of Staff sees it | tunable, clamped [24 h, 14 days] |
| Done looks: one per tap, ≥15 min apart, ≤3 a day | bounds judge calls from repeated taps | a genuine later Done still gets a look | tunable |
| Handoff retries: 3, one per pass | a failed send must not be silent | the note covers a long outage | tunable |
| Handoffs: 6 per receiving conversation per day; ack timeout 30 min | stops one conversation being flooded | the overflow goes to the Chief of Staff session | tunable |
| `fixStep` ≤200 chars; 256 progress ids of ≤128 chars | bounds replicated records | an oversize set reads couldn't-check | invariant; basis: external-constraint; evidence: the record size caps of the replicated journal |

## Maturation plan

- **test-agent-live:** a throwaway test agent replays every case in Replay additions (including R52 and R52b) through the real Chief of Staff, wait-card and agent-message paths; two independent model readings must agree that each case got its expected record, request and action before Echo is enrolled.
- **dev-agent-live:** live on every Echo project together with the parent Momentum step, once every pool machine advertises `stateSync.projectMomentumS12`; until then the S12 records stay unwritten and S12 behaves as the parent.
- **fleet:** default-on for every agent only through a reviewed pull request, opened after the maturation review authorizes it, together with the parent's fleet step.
- **graduation criterion:** the maturation board review reads: owner instruction cards per day and how many the owner found unnecessary, Chief of Staff requests per day and their acknowledgement time, fix episodes started, verified and unresolved, release-wake delay after a wait ends, floor wakes followed and not followed by progress, and judge spend. It is raised after 10 verified fix episodes and 10 owner-routed waits, or earlier with a reason, and promotes on judgment from that evidence, never on a timer or a single number.
- **dark-window:** 2 weeks on Echo after enrollment; past that, the board raises it as dark too long.
- **ladder:** projectMomentum

## Rollback

`projectMomentum.enabled` off: `momentumFacet` returns null and no `linked-progress` entry is written; the Chief of Staff behaves exactly as before; new records are ignored; Momentum cards close through the existing clear path; open Chief of Staff requests are withdrawn; the backoff returns to the full cadence. A machine with the flag off rejects a floor, fix or release wake, which fails safe (a later wake, never an extra one).

Disable the feature while retaining S12-capable binaries as the operational rollback. Once S12 records have been written, keep older binaries out of the pool, including restored peers, until their replay path has been demonstrated compatible with the existing journal and backlog. A stop-write signal alone does not meet that condition. Before any binary downgrade, verify on a lagging replica that it can consume a later ordinary record after encountering the S12 backlog. Keep compatible binaries if that proof is unavailable.

## Decision points touched

| Decision point | Classification | Floor and arbiter |
|---|---|---|
| Owner-confirm (must the owner act) | judgment-candidate | floor: no card unless `confirmed` on a complete inventory (or readable machines plus aged leads after 6 h); unanswered, couldn't-check, self-judged or objective-only means no card; arbiter: the judge, with provenance stored |
| Owner action kind (approval / credential / instruction) | judgment-candidate | floor: closed list; approvals and credentials only ever become Chief of Staff requests; an invalid answer means no card; arbiter: the judge |
| Routing approvals, credentials and escalations to the Chief of Staff session | invariant; basis: enumerable-domain; evidence: the typed `kind` value and the closed list of escalation causes | deterministic |
| Ending an owner wait | judgment-candidate | floor: a Done tap or a Chief of Staff acknowledgement only triggers a look; the wait ends only on a judge look reading it resolved; arbiter: the judge |
| Agent-fixable wait | judgment-candidate | floor: the wait stays real; needs typed `resource:` evidence or a typed check; server-bound target or `fix-unresolved`; one fix wake per lineage with a templated brief; arbiter: the judge |
| Security category | judgment-candidate | floor: any value but `none`, or any doubt, becomes a Chief of Staff note; arbiter: the judge's typed answer |
| Registry lookup and scope downgrade | invariant; basis: enumerable-domain; evidence: the replicated registry record and the binding's recorded repositories and write access | deterministic |
| Fix and release wakes outside the attempt set | invariant; basis: enumerable-domain; evidence: distinct action kinds; one per lineage or per ended wait | deterministic |
| Facet (owner / all-held / fix-in-progress) and verdict interplay | invariant; basis: enumerable-domain; evidence: coverage of a non-empty runnable set computed from recorded rulings | deterministic; uncovered nodes keep the Chief of Staff's own assessment |
| Counting toward all-held | invariant; basis: enumerable-domain; evidence: settled rulings, owner answers, structural lineage and horizons (whose values are the tunable limits above) | deterministic; it skips the judge call and holds restarts for covered nodes only |
| Away-machine rule | invariant; basis: enumerable-domain; evidence: the `machine-away` record and the machine's last listing for the service | deterministic |
| Card lifetime and one-card ordering | invariant; basis: enumerable-domain; evidence: end records, eligibility reasons, horizons | deterministic |
| Version gate | invariant; basis: external-constraint; evidence: an older peer's receive validator refuses unknown record types and evidence types and stalls its stream | deterministic |
| Last verified / not rechecked (budget) | invariant; basis: enumerable-domain; evidence: the last settled ruling time and recorded budget skips | display only |
| Unknown after failed probes | judgment-candidate | floor: at most 3 consecutive failed probes; the judge may only tighten; arbiter: the judge |
| Drifting vs stalled | invariant; basis: enumerable-domain; evidence: set difference between recorded progress evidence ids and named node artifacts | label only |
| Chosen time limits and caps (floor, weekly caps, reopen, horizons, away hold, recheck, Done looks, retries, handoff caps) | invariant; basis: external-constraint; evidence: each is a config value clamped to its stated range in the Fixed limits table, agreed with the Chief of Staff for pacing; no runtime judge decides them | deterministic; tuning is a config change |

## Multi-machine posture

Unified.
- Judge answers are fields on the judge-written `wait-judgment` record (the replicated `project-momentum-record` kind), validated on write and receive. All new record types are server-written records of the same kind, written only under the version gate.
- The inventory is a pool-wide union read at judge time through the existing sibling-machine listing; an away machine contributes its aged last-known listing. Profile cookies and vault values stay where they are (`machine-local-justification: physical-credential-locality` for those values; only names and presence cross machines).
- The resource registry is a replicated record written only by the lease holder; each fix record stores the registry digest it used.
- Linked changes are written as `binding-lifecycle` `linked-progress` records in the replicated Chief of Staff journal, which older builds store and ignore.
- Facets, "last verified", `unknown` and drifting are folds over replicated records.
- Owner cards, Chief of Staff requests, fix and release wakes, handoffs and probes are written by the Chief of Staff's lease holder only (one voice); the dirty set is re-derived at boot and on a lease move.

## Replay additions

- R04, R12, R35, R37: no owner card through the real `ChiefOfStaffWaitCards` path, and no legacy "waiting on you" note.
- New: the Chief of Staff conversation is resolved by role after its session was renamed and moved; an agent with no Chief of Staff keeps the request in its internal queue; a resent request after a restart produces one acknowledgement and one observable action.
- New: an owner approval wait and an owner credential wait each give one typed request delivered to the Chief of Staff session within the same pass, no Momentum card, no owner-facing note, no restart; each ends when its evidence reads resolved, and a release wake then reaches the project at once, even right after an earlier attempt. After three unacknowledged passes, keep a durable pending request, send no owner notification, and assert one observable action when delivery resumes.
- New: an owner wait during the 6-hour away hold is never a restart target.
- New: an instruction card's Done whose look reads unresolved keeps the card open; a second Done within 15 minutes triggers no look.
- New: when independent work beside an owner wait stalls, it is restarted while the card stays open.
- New: an owner wait the judge does not confirm opens no card, gets one note at once, and does not count toward all-held.
- New: the needed profile exists only on an away machine: no card for 6 h, then one reassessment, also across a lease transfer; a machine whose last listing lacked the service does not hold the card; an open card stays open when the inventory becomes unreadable.
- New: a reworded refile keeps the facet horizon and the probe streak; a node held 8 days by a chain of waits stops counting.
- New: an unfinished root with no runnable nodes gets the root-idle look, never a facet; a wait naming two nodes but blocking one covers only that one.
- R52 (the Windows case): the project filed no wait and said "nothing needed"; its idle root has evidence `resource:<the Windows machine>`; the root-idle look answers agent-fixable (`handoff-to-owning-session`, `securityCategory: none` for an independent stop on one's own run); the server attaches `resource:<the Windows machine>` from the cancelled booking in the project's turn-end capture; one fix wake and exactly one typed handoff to that machine's Stewardship conversation are delivered within 15 minutes; the run stays held until the next look verifies the safeguard; a release wake then reaches it.
- R52 continued: a lease transfer after the handoff is acknowledged and before verification keeps the episode, sends no second fix wake, and verifies with the registry's typed probe.
- New: two overlapping waits on one node clearing in successive passes give exactly one release wake, after the second clears.
- New: a delivered remedy beside an independent stalled node: the stalled node still gets the Chief of Staff's assessment; the remedy alone causes no restart.
- R52b: the same after an earlier attempt that day: neither wake is held by the restart backoff, and the Chief of Staff does not restart the project while the fix is in progress.
- New: two projects naming the same resource but distinct affected runs receive separate handoffs. When one verified effect satisfies both episodes, assert each release separately; a seventh handoff to one conversation in a day becomes a Chief of Staff request; an unacknowledged handoff after 30 minutes becomes a Chief of Staff request.
- New: a session write of `resource` evidence without the version gate is refused.
- New: an unlisted resource gives `fix-unresolved`; a `securityCategory` of `permissions-and-trust` becomes a note; a refused (capped) remedy shows `remedy-not-started`; a failed handoff send is retried 3 times then noted.
- R01: the second same-day stall after a linked change is woken one hour after the previous attempt, with the next ordinary check due the next day, including when the backoff refusal was recorded before the progress; the 27 Nov drift reads `drifting`.
- New: an unchanged fingerprint across an attempt and a lease handoff is attributed once; a fingerprint change not judged progress never counts; two machines writing the same change key count it once.
- New: after a floor wake with no progress, the next attempt waits the full cadence; the eleventh floor wake in a week waits the full cadence and nothing parks.
- R02, R33, R33b: the third failed probe shows `unknown`; a six-hour outage costs at most one judge call per wait; failure, success, failure, failure across a takeover does not lapse a block; one dead source with two waits gives one note.
- New: a mixed-version pool: an older peer keeps replicating the Chief of Staff journal while `linked-progress` entries are written; with a peer lacking `stateSync.projectMomentumS12`, no new Momentum record type is written.
- New: a session write of any new record type is refused, and a received `wait-judgment` with an out-of-list answer is dropped.
- Revocation replay (parent §7) extended: after access revocation, no `fixStep` text in any bearer response.

## Frontloaded Decisions

- **F1. Pacing values.** Floor 1 h, 10 floor-shortened wakes a week, 14 fix wakes a week, each clamped; new keys `projectMomentum.repeatWakeFloorHours`, `projectMomentum.floorWakesPerWeek`, `projectMomentum.fixWakesPerWeek`. The values are frontloaded because they control actual wake timing and durable requests. They are clamped configuration settings, and overflow never parks; reaching a cap produces a request to the Chief of Staff session, not an owner-facing card or message.
- **F2. Inventory scope.** Pool-wide profile account listing (masked), relevant vault item names, capability registry, "Access you already hold"; aged leads for an away machine after 6 h. Never secret values. Decided here, because it decides whether the owner is asked.
- **F3. Approvals, credentials and escalations go to the Chief of Staff session.** Momentum never mints an owner approval or a Secret Drop; those waits and every escalation become typed requests to the Chief of Staff session, which uses its existing Face ID and Secret Drop paths only when the owner is needed. Momentum's own cards are only single instructions, as the existing `answer` card. Decided here (owner-facing).
- **F4. What ends a wait.** A Done tap or a Chief of Staff acknowledgement only triggers a judge look; a wait ends on a look reading it resolved.
- **F5. Fix and release wakes.** Distinct action kinds outside the backoff, park and breaker; one fix wake per lineage; typed handoffs to the registry's owner per fix kind; security categories other than `none` become notes.
- **F6. Progress accounting.** A linked change needs a fingerprint change and a `progress` assessment; attributed once; written as a `binding-lifecycle` `linked-progress` record; resets `restartsWithoutProgress`; progress-followed attempts never count toward the breaker.
- **F7. Facets and version gate.** The owner wait is a facet, never the `waiting-on-user` verdict; uncovered runnable nodes keep the Chief of Staff's own assessment; new record types only under `stateSync.projectMomentumS12`.

## Open questions

*(none)*
## Open follow-up

<!-- tracked: CMT-2609 -->

Project Momentum owns the cross-machine judgment design. Start when #4120 lands. Draft due December 3, 2026 at noon Pacific. The design must require a causal fence or a verified owner snapshot that covers both observation and the eventual effect. This slice leaves it open.

> **CMT-2609** — Project Momentum owns the cross-machine judgment design. Start when #4120 lands; draft due December 3, 2026 at noon Pacific. Require a causal fence or verified owner snapshot spanning evidence observation through the restart effect. Cover stale replicas and ownership transfers. ACT-1790 tracks the same work and due date.

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T06:55:27Z",
  "paths": [
    "src/core/ChiefOfStaffLoop.ts",
    "src/server/projectMomentumRuntime.ts",
    "src/core/MomentumWaitStates.ts"
  ],
  "keywords": [
    "Project Momentum",
    "wait facets",
    "repeat wake"
  ],
  "semanticScope": "Existing Momentum wait classification and pacing, and dependent rollout work",
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:local-projects-20261201",
      "evidence": "Queried the live Instar project list, which returned 29 records.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project-momentum",
          "decision": "extend",
          "reason": "S12a implements wait facets and pacing within the existing project."
        }
      ],
      "limit": "Local Echo registry only."
    },
    "open-specs": {
      "coverage": "partial",
      "locator": "repo:docs/specs/project-momentum-s12-states.md",
      "evidence": "Checked Momentum specification files in the local worktrees for S10 through S14.",
      "matchCount": 4,
      "matches": [
        {
          "ref": "project-momentum-s10-continuation",
          "decision": "extend",
          "reason": "Keep continuation receipts and the turn-end wake path compatible."
        },
        {
          "ref": "project-momentum-s11-purpose-review",
          "decision": "set-aside",
          "reason": "The daily review is separate from a live wait or stall decision."
        },
        {
          "ref": "project-momentum-s13a-wake-reach-and-checkpoints",
          "decision": "set-aside",
          "reason": "Machine reach and missed wake alarms are follow-on work."
        },
        {
          "ref": "project-momentum-s14-standing-projects",
          "decision": "set-aside",
          "reason": "Standing-project machinery has a separate design."
        }
      ],
      "limit": "Scope is the open Momentum worktrees, not all unpublished specs."
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "https://github.com/JKHeadley/instar/pull/4120",
      "evidence": "Searched open GitHub pull requests for Project Momentum in the title.",
      "matchCount": 11,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4072",
          "decision": "reuse",
          "reason": "The landed S9 aggregate carries this earlier slice or design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4078",
          "decision": "reuse",
          "reason": "The landed S9 aggregate carries this earlier slice or design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4079",
          "decision": "reuse",
          "reason": "The landed S9 aggregate carries this earlier slice or design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4087",
          "decision": "reuse",
          "reason": "The landed S9 aggregate carries this earlier slice or design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4091",
          "decision": "reuse",
          "reason": "The landed S9 aggregate carries this earlier slice or design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4095",
          "decision": "reuse",
          "reason": "The landed S9 aggregate carries this earlier slice or design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4099",
          "decision": "reuse",
          "reason": "The landed S9 aggregate carries this earlier slice or design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4120",
          "decision": "extend",
          "reason": "This is the pull request for the existing S12a work."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4132",
          "decision": "set-aside",
          "reason": "The owner instruction and fix-episode work remains a separate child."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4146",
          "decision": "set-aside",
          "reason": "Daily project purpose review ships separately."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4179",
          "decision": "extend",
          "reason": "Continuation remains downstream and uses the same wake foundations."
        }
      ],
      "limit": "Title search misses related Chief of Staff changes with unrelated titles. Directly verified #3971 and the landed roster integration while reviewing the combined tree."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "locator": "https://github.com/JKHeadley/instar/pull/4113",
      "evidence": "Searched merged GitHub pull requests titled Project Momentum since November 29. Also looked up #3971 directly and confirmed it merged.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4113",
          "decision": "reuse",
          "reason": "The landed rehearsal and aggregate is the implementation base."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3971",
          "decision": "reuse",
          "reason": "Keep verified progress and purpose recovery in the Chief of Staff; Momentum supplies pacing and facets alongside that existing view."
        }
      ],
      "limit": "Title search plus a direct lookup of the previously verified Chief of Staff dependency."
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:local-projects-20261201",
      "evidence": "The authenticated local project registry returned active Project Momentum.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project-momentum",
          "decision": "extend",
          "reason": "Keep the existing project identity and tracking rather than create a second project."
        }
      ],
      "limit": "Local Echo registry only."
    }
  }
}
```
