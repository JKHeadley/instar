# Side-Effects Review — Project Momentum slice S11 (the daily purpose review, built in for every agent)

## December 4 verification-rule repair addendum

The first required Local Verify of the public S11 repair failed seven repository-rule assertions. The focused repair makes the SQLite registration inventory include `PurposeDeliveryStore` (whose runtime registration already existed); makes two static tests recognize the real guarded send signatures; and places `guardChildStdin` before the purpose worktree Git helper writes its child input. Those changes preserve the existing confinement and injection guards and make the missing child-stream handler explicit. A registry or test edit alone cannot grant a new send path: the runtime still calls the confinement guard and the canonical raw injection method.

Four purpose-review model components were registered but the provenance census named one nonexistent generic component. The repair declares one wired decision point for each actual component and selects the matching typed decision point at the model call. It records component-specific presented options: record direction and kind, daily/window item classes and refusal, and self-review's five parsed verdicts. The existing outcome-grade writer still sends its generic purpose-review point; per-component outcome grading is not claimed. The census therefore uses the explicit measurement-only posture for the three new points and names possible later comparison evidence, not completed grading.

The benchmark coverage map retains all four components as `pending: wave-3`; the pinned test now makes that pending set visible. `docs/specs/project-momentum-s11-bench-tasks.md` specifies four held-out batteries with independently written synthetic oracles, model outputs, pipeline fallbacks and failure measures. Those definitions are not a completed bench harness. Jobs and Projects has custody of the separate corpus and will locate an owner for implementation by 7 December 2026 at 16:00 Pacific. Neither routing claims nor release maturity rely on an unrun task.

**Over-block:** The corrected static tests continue to require the guard and callback-forwarding call; the SQLite inventory still fails on any unregistered open. **Under-block:** A future provenance or benchmark component addition still needs its own census and benchmark decision. **Authority and signal:** The model's purpose evidence remains bounded and advisory; the fixed verdict floors and owner authorization remain authoritative. **Interactions:** The new provenance identities alter decision-quality metadata, not the data store schema or message delivery. `guardChildStdin` adds an error listener to an existing child stream without changing the Git command or its input. **Rollback:** Reverting this commit restores the seven verification failures; the previous runtime behavior returns, with no record migration. The pending benchmark status is honest until real batteries land.

Evidence reported by this session at the time of this addendum: the Mini runner returned 93/93 focused unit checks across six files and TypeScript exit 0 for exact repair tree `648e57766aabeff4c3da46b474808614104d18c1`. Those result lines were seen in the runner output and have not been saved as a separate log artifact. The normal pre-commit, pre-push, and new-head Local Verify gates remain required before merge.

## December 4 repair addendum

The replacement pull request adds a narrow correction to the Telegram reply route: a successful send now tolerates an adapter that does not implement the optional topic-session lookup. The old call could throw after delivery and return HTTP 500, which invited a duplicate retry. The repair changes only the lookup to an optional method call; when the method is absent, the purpose metadata stamp receives `null` and the reply still returns success. The Mini reproduced the original failure twice and passed the corrected integration file three times. Its full four-file patch passed the reply tests (3/3) and owner-document unit tests (8/8) on the Mini at 03:04 PT.

**Over-block:** None identified; the route adds no refusal. **Under-block:** Other optional metadata lookups may still fail if they call absent methods; this repair covers the observed Telegram path only. **Layer and authority:** The route remains responsible for accepting a delivered reply, while the purpose-review stamp is advisory metadata. This keeps a missing optional lookup from gaining authority over delivery. **Interactions:** No new storage, migration, or multi-machine message is added. **Rollback:** If the lookup affects an adapter unexpectedly, replace it with another guarded form that preserves a successful reply response; revert the fix only alongside an alternate repair, because a bare revert restores the observed HTTP 500. The public ELI16 and convergence report replace owner-identifying words, and the corresponding test fixture uses a generic owner id. Two architecture pages and the CLI reference explain the shipped components. The local Docs Coverage check measured 55% class coverage against a 55% floor and 60% command coverage against a 60% floor; the merged tree must still be checked before publication.

The December 4 independent reviewer concurred with the four-file runtime, fixture, and privacy repair. A separate read found and resolved three documentation wording issues and one rollback wording issue, then concurred with the documentation and this addendum.

**Change class:** `Change class: capability — ladder: entry: projectMomentum.purposeReview`. The pull request introduces the daily purpose review behind its dark rollout flag. This follow-up changes one runtime line plus documentation and a fixture; the approved design had six review rounds, and this repair has one independent code review and one focused Mini run on the complete fix so far.

**Version / slug:** `project-momentum-s11-purpose-review`
**Date:** `2026-11-29`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent code-review subagent with no author context (five reads); verdict recorded below`

## Summary of the change

This is slice S11 of docs/specs/project-momentum-s11-purpose-review.md (converged and approved 2026-11-29), amending docs/specs/project-momentum-registry-additions.md §2a, built on S12a (which contains S1 to S9). It is Tier 2. It ships dark behind `projectMomentum.purposeReview.builtin.enabled` (off on every agent, Echo included) and observe-first (`builtin.mode: observe`). It does nothing until Project Momentum is on and every pool machine advertises the new `projectMomentumPurposeReview` state-sync capability. The upgrade note (upgrades/next/project-momentum-s11-purpose-review.md) lists the files. <!-- tracked: CMT-2422 -->

## Decision-point inventory

- **Is a project's work serving its owner's verified purpose?** A judgment candidate (`purpose-daily`, `purpose-window`), with floors in code: delivery only from trusted shipped evidence; in-progress items and session messages are direction only and can never move a verdict toward `aligned`; a fixed precedence picks the value from the recorded predicates; contradictory predicates are `couldnt-check (unclassifiable)`; a project missing from the answer is couldn't-check.
- **Which owner messages are this project's direction, and which spans the owner endorses?** A judgment candidate (`purpose-records`), with deterministic floors: an exact NFC + whitespace match against the stored message (curly and straight marks differ), word-boundary spans of at least 5 words or the whole message, endorsement evidence required for direction, explicit endorsement for any paste sign, the origin exempt only from supersession.
- **Who requested side-quest work?** Only a message item with a verified `purposeReplyOf` link to a recorded request id, and only when the verdict call judged the linked message actually asks for the cited work. Commits and Threadline items never carry one.
- **Which final counts for a slot?** An invariant: the first valid signed candidate in shared-branch first-parent order whose epoch equals the lease epoch in the adding commit's tree, alone in its commit; a shallow history accepts nothing.
- **May a held brief still be handed off?** An invariant: the holder's signed `purposeBriefCurrent` answer, accepted only from the machine the freshly read lease names; any change in epoch, ownership, audience access or direction revision supersedes it.

## 1. Over-block

- A brief is never typed into a terminal showing a usage-limit notice or a menu; it waits `held`, and is superseded at the next slot if the terminal stays stuck. This can delay a correct brief by one slot.
- A rating read from S11's dispatch folder is withheld whenever its record is not held on the serving machine, its file is missing or unparseable, or any cited source narrowed. A machine whose replica lags therefore serves no S11 rating until it catches up.
- A pool of several machines with no pushing git lease medium never publishes a folder and never dispatches.
- Every model call needs every other paired machine without a `machine-away` record to acknowledge its reservation within 60 seconds; a slow peer stops the pass and leaves its remaining projects couldn't-check (spend not replicated).

## 2. Under-block

- **Commits made and pushed between two readings** are never seen unpushed, so their pull requests are `unattributed` (Accepted gap 1). Measured per machine as a graduation metric.
- **Unmarked pasted text with no stored original** stays "sent by the owner" and never becomes direction without recorded endorsement (Accepted gap 2).
- **Codex drafts typed before the marker change** stay unrecovered, as today (Accepted gap 3).
- **Owner messages are found by keyword search**, not a meaning search, so a correction that describes the work without naming it can be missed (case 29 is open). The record states what it searched.
- **History coverage is this machine's topic memory.** The record builder marks coverage complete when topic memory is ready, so a peer-only message the lead never stored is not seen. Open; see the not-built list.

## 3. Level-of-abstraction fit

- Records go into the existing `project-momentum-record` kind through the existing emitter, with their own field tables in `PurposeReviewRecords.ts`; the replicated-store schema dispatches to them, and the envelope now hands the entry's origin to store validators (`StoreValidateContext.origin`, optional, so every existing literal stays valid).
- Model calls use Momentum's own `LlmQueue` under four new components, each registered in `componentCategories.ts` and `llmBenchCoverage.ts`, with a new decision point (`DP_MOMENTUM_PURPOSE_REVIEW`).
- Spend uses the parent's `momentum-spend` blocks; `validateSpendBlock` accepts the four purpose components.
- Brief delivery reuses the `MeshRpc` dispatcher and client; the three new commands sit in the existing RBAC switch. Brief intake also requires current-build authority under the mesh minimum-build fence. Current-brief and reservation lookups are reads.
- server.ts main() gains no new statement inside the `_stateSyncStoresResolvedBeforeMomentum` IIFE. Its S11 touch points are one spread in the dispatcher's handlers, one `purposeReviewHub.setSend(...)` in the mesh-client block, one advert line in `selfStateSyncReceive`, one property in the Momentum deps literal, and the reply-link hooks inside existing callbacks. Everything else goes through `src/server/purposeReviewRuntime.ts` (the hub) and `src/server/purposeReviewServiceRuntime.ts`.

## Framework generality

The delivery observer hangs off the existing framework-aware submit boundary. Codex CLI keeps SessionManager's own submit sequence and stranded-draft recovery. Claude Code and Gemini CLI keep the delivery factory's existing literal-send path for peer messages. Telegram, App and automated wakes use the SessionManager injection path for the target framework. The observer carries a message id and its sender. It has no dependency on prompt text, terminal layout, model name or a framework-specific response format. A future framework can use the same submit observer through the existing session abstraction. A path that cannot report successful submission leaves requester context unknown.

## 4. Signal vs authority compliance

Every verdict, brief and finding is a signal. Nothing in S11 closes, merges, pauses, rebinds or reprioritizes a project, declares a stall, wakes a session, or suspends a done judgment in this build. In observe mode nothing is sent at all. `purposeReplyOf` is metadata on the stored outgoing record and never refuses, delays or changes a send. The one authority S11 holds is withholding a rating at use time when its sources narrowed, which can only reduce what a bearer holder sees.

## 5. Interactions

- **S8 reader:** unchanged. S11 publishes to the observe folder only; no configuration points S8 at it, and migration never sets `projectMomentum.purposeReview.dir`.
- **Priority register route and suggestion pass:** each gains one call to the use-time access filter, keyed on the configured dir being S11's dispatch folder (so it keeps running after a rollback). Files from any other folder (Echo's prototype) pass unchanged.
- **Session-to-session MessageDelivery:** The main branch's delivery factory already routes Codex through SessionManager's framework-aware submit path, which records the stranded-draft marker independently of the purpose-review flag. S11 adds requester metadata after a successful pane submission when the purpose-review reply link is available. Remote senders keep their requester project unknown rather than matching a local session name. Claude Code retains the factory's existing single-Enter path.
- **Reply routes:** `/telegram/reply/:topicId`, `/app/session-reply` and `/messages/send` each call `stampPurposeReply` after a successful send, inside a guard. Threadline is untouched (regression test).
- **SessionManager:** Reply links follow successful pane submissions on the Telegram, App and automated-wake paths. Durable custody alone carries no requester evidence. A Stage B row dispatched later from the durable queue keeps its requester link unknown because the in-process observer is no longer attached.
- **Codex Stage B and version rollback:** S11's delivery rows live only in `purpose-delivery.db` and custody in `purpose-custody.db`; nothing is written to the shared inbound delivery store, so `codex-lifecycle-downgrade-floor.json` is never caused by S11.
- **Spend:** the purpose components sit under their own 500-cent ceiling, apart from the judge, wait-check and `momentum-priority` budgets.

## 6. External surfaces

- Three new mesh commands: `purposeBrief` and `purposeSpendHeld` (router-only), `purposeBriefCurrent` (registered-peer request; the answer is holder-signed and checked against the freshly read lease).
- Three new routes: `POST /work/projects/:key/momentum/purpose/pr-link` and `/pre-push-reading` (bind token), `GET /work/projects/momentum/purpose/coverage` (bearer). All answer 503 or `{ enabled: false }` while the gate is closed.
- One new notification category, `purpose-review`, quiet by default.
- Two SQLite files and two small state files (`state/purpose-reply-turns.json`, `state/purpose-reply-stamps.jsonl`) in the state directory; signed final candidates under `purpose-finals/` in the lease's git tree (not a CODEOWNERS path) or, on a git-less pool of one, in the state directory.
- One new config block, added by migration only where missing: `projectMomentum.purposeReview.builtin` and `llm.maxDailyCents`.

## 7. Multi-machine posture

Unified, as the spec states. Every record replicates through the existing kind; model calls, verdicts, manifests, finals and sends happen on the lease holder; the self-describing writers (worktree readings, pull request links, delivery receipts, intake-seen records, lease claims, final markers) are checked against the entry's origin on every replica. The result folder is a deterministic projection of replicated records. No machine-local surface is added.

## 8. Rollback cost

Turning `projectMomentum.purposeReview.builtin.enabled` off stops every slot, model call, record write and send at the next tick. Records stay and are ignored; a published observe folder ages out; final candidates stay in `purpose-finals/` and are ignored; the optional node field is ignored; custody entries already accepted are still handed off once and settled. The access filter keeps withholding S11 dispatch-folder ratings while old files age out. Reverting the code removes the routes, the runtime and the hub; the S8 reader is unchanged either way.

## Built in this slice and what remains

Everything on the spec's completion list that lives in this repository is built, with tests: the records, schedule, verdicts and briefs; the record builder (with the agent's meaning search and plan approval); evidence; slot finality and the pool-growth gate wired into the pass (`purpose-pool` entries, the copy of local finals, the away-machine `unknown` rule, the stuck-push note); the renderer and the use-time access filter; the delivery path with dispatch sending wired (ownership re-resolved, the holder's revalidation facts, the receiving machine resolving its own session); the three mesh commands; spend acknowledgements; worktree readings, PR credit, the pr-link route and `instar dev:open-pr`; reply-link stamping and request-id minting on the Chief of Staff, Momentum, session-to-session and owner paths; the Codex stranded-draft marker; the tree check with judge suspension; deliverable confirmation, re-asks and the urgent hand-over; the independent self-review and standing project; the owner and shadow documents and feed notice; outcome grading; held-decision cards and the Open-question-2 card; the owner-ask metric; the weekly attribution sample and adjudication route; the dispatch cutover and rollback routes. All 131 replay cases have a test (tests/replay/momentum/purpose-cases.json).

**Scheduling.** The review's slots run as an entry of the Momentum lease holder's own pass (`passEntries` in projectMomentumCaptureRuntime.ts), as §1 says. A per-machine timer remains only for what §6 and §8 place on every machine rather than on the holder: that machine's own worktree readings at each slot boundary and the custody pass for briefs it received.

**Decisions made after the independent review (2026-11-29):**
- The dispatch mode is derived from the replicated `cutover` record, the same on every machine; `builtin.mode` in the config is written by the cutover for people reading it and decides nothing. A cutover that fails while changing the config is compensated (dir restored, mode observe, record back to `scripts`). Rollback works with the review switched off.
- A single machine with no lease coordinator is a pool of one (it is the only possible holder) with its own epoch from a local fence that advances once per server start (`purpose-local-epoch.json`), and finalizes in its local store. Every S11 record it writes carries `local: true`: local epochs are never part of a lease-claim tie, and once a real lease exists any lease-epoch record wins over a local one (`effectiveEpoch` puts the local scale below every lease epoch), so a pool that grows into a real coordinator re-runs nothing and its daily mark never moves backwards.
- A queue rate refusal (an hourly limit, or the interactive lane's reserve) stops only its own call; a budget refusal stops the pass. A charge above a call's reservation is recorded on the slot as `overrunCents`.
- Pool-history coverage reads `capped` apart from `partial`. A capped answer that reached every machine and searched everything is complete but truncated: the record notes it and rests on the newest hits returned, so a busy project still gets a verdict. A `partial` answer caused by a machine not reached or a platform not searched stays incomplete, and one with no named cause is the gap "partial: unnamed". A text-only hit matching several stored messages is skipped and noted, and makes the coverage incomplete only when more than half the hits are ambiguous; a hit naming a message id is matched by id only.
- The receiving machine pulls the lease through the coordinator's own pull path (`LeaseCoordinator.pullFromPeers`, bounded at 10 seconds) before it checks who holds it, for both the intake and the revalidation answer.
- S11's delivery and custody stores open lazily, on first use with the gate open; an agent with the review off opens no store and reconciles nothing.
- The pool-growth gate is evaluated until it resolves and then never again in that process. Other machines check the copy with an asynchronous `git fetch` and `git cat-file` off the event loop. **Accepted deviation:** the former single machine's one-time copy commit still uses the synchronous finals repository (`SafeGitExecutor`); it runs at most once every 10 minutes while stuck and never again once it lands. Floor: no pass after resolution touches git.
- Model calls never throw out of the spend ledger: a queue admission refusal settles the reservation at 0 and reads as budget; any other failure leaves it unsettled (counted in full). The real cost from the provider's reported tokens settles the reservation. Each slot pass clears a previous pass's acknowledgement stop.
- Candidate owner messages are taken only when the adapter-recorded sender is the owner's own Telegram id. A teammate's message would need a verified signed share naming the project, which is not readable here, so none is taken. A message held private to its sender in another conversation is taken with a restricted scope.
- The purpose record's candidates come from the agent's own conversation search (keyword and meaning), pool-wide (`scope=pool`) whenever more than one machine is paired (`PurposePoolHistory.ts`). Each hit is read back from the stored rows for its full text and adapter-recorded sender and re-checked against the owner's identity. Coverage is complete only when no machine failed, nothing was left unsearched and every hit was read back; otherwise the record names the machines and gaps and its verdicts are couldn't-check. A capped answer is not a gap. App and Slack hits carry only a snippet and are out of the record's scope (they cannot be quoted exactly here). The reply-link sidecar's scope is stated plainly on every verdict: replies sent through this machine; with more machines paired it names the others as not covered.
- Case 121 (revocation right after publication) cannot fire for a Telegram source: every Telegram topic in the agent's group is readable by every bearer holder in this build, so a Telegram source never narrows. The filter's narrowing path is exercised for app and restricted sources.

**Known limits, each a floor rather than a gap in the completion list:**
- A review-proposed pause, resume, rebind or split is reported as a proposal: no recorded role in this repository covers one for the review, so `roleCovers` answers no.
- Adjudication requests, Chief of Staff requests for review-proposed closes under `cos-may-close`, and the self-check lead go to the Chief of Staff as notes through the degradation reporter, the same channel the rest of S11 uses, and the adjudicator answers on the bearer route.
- The owner document goes to `projectMomentum.purposeReview.ownerConversationKey` (or, unset, the standing project's conversation); the owner's verified verdict assessments arrive through `owner-assessments`, relayed by the Chief of Staff.

Outside this repository (owner named): `open-instar-pr.sh`'s pre-push reading, link call and `Project:` line, and `standingProjectKey` for Echo (Project Momentum, Echo's agent home); `project-wall-idle-check.py` reading confirmed deliverables, and the prototype's first origin entry if S8 is switched on early (Project Alignment); the CMT-2422 carrier text (Project Momentum, the commitment registry); Echo's jobs, scripts and `next-steps.json` steps in the rollback (Project Momentum, Echo's agent home).

## Class-Closure Declaration (display-only mirror)

- **`defectClass`**: `unbounded-self-action`. S11 adds its own timers, mesh sends, model calls and retries.
- **`closure`**: `guard`.
- **`guardEvidence`**: `enforcementType: ratchet`, `citation: tests/unit/PurposeSpend.test.ts`. The bounds behind it (`howCaught`):
  - each slot runs once under its lease-claim;
  - daily spend has a hard ceiling, with reservations acknowledged by peers;
  - re-asks are capped at 3, with a doubling gap between them;
  - a brief is never re-sent after an unknown outcome;
  - the pool-growth copy retries at most every 10 minutes, and stops once it has resolved.

## Second-pass review

Reviewer: an independent code-review subagent with no author context. It read only the diff and every new file; it did not run anything.

- **Read 1, CONCERN.** Two blockers:
  - `PurposeSpend.beginPass` had no caller, so one ack timeout stopped all spend until the next restart.
  - A thrown model admission error left the slot `claimed`, so it re-ran every pass.

  Nine should-fix items:
  - the growth gate's blocking `git pull` ran on every pass;
  - every user message was attributed to the owner;
  - the lease was not pulled fresh;
  - the verdict reference ignored the project;
  - the off state still opened stores;
  - cutover was per machine and only partly applied, and rollback was gated;
  - a machine with no coordinator never published;
  - multi-machine coverage claimed more than it had;
  - `devOpenPr` had no fetch timeout.

  Plus nits. All were fixed.
- **Read 2, CONCERN.** Everything from read 1 was confirmed fixed. One new should-fix: the local epoch fence could tie with real lease epochs once the pool grows. Four nits. All fixed: local records are tagged, and `effectiveEpoch` orders them.
- **Read 3, CONCERN.** The epoch fix was confirmed, and the `LlmQueue` change is backward compatible. One should-fix: a capped search, with more than 50 hits, made busy projects couldn't-check. Fixed: capped is now complete but truncated.
- **Read 4, CONCUR.** The capped fix was confirmed, and three type-only tsc fixes were confirmed as behaviour-neutral.

Concur: second-pass reviewer, 2026-11-29 11:28 PT. A green unit-lane run is still required before commit.

## Follow-up: amendment after PR review (Project Alignment, 29 Nov 14:52)

Project Alignment reviewed PR 4146 and asked for four changes before cutover; the spec section "Amendment after PR review (Project Alignment, 29 Nov 14:52)" states them, with replay cases 132 to 137. Same switch, same capability gate, observe first.

**What changed**
- **Ask 1, busy-drift wiring.** `openPrs` is no longer a constant empty list: open pull requests are listed once per window through the existing `gh pr list --json` path, tied to a project only by a `purpose-pr-link` or a bound unpushed worktree reading, and read for commits and patch ids from the holder's checkout through `purposeWorktreeGit` (`src/core/PurposeOpenPrs.ts`). Session-to-session messages and Chief of Staff check-ins are read from this machine's message store (`src/core/PurposeSessionMessages.ts`), every envelope rather than the newest 200. An app-bound project's topic posts and session messages, session messages of a conversation another machine owns, and an open-PR list cut at its limit are now `unknown` (`SourceRead` in `PurposeEvidence.ts`), never an empty list; while any source is unknown no absence verdict is given (`couldnt-check (source unknown: ...)`).
- **Ask 2, commitments.** Open CommitmentTracker records bound to the project's own conversation ride on its facts as `cmt:<id>` deliverables (`PurposeCommitments.ts`, wired in `projectMomentumRuntime.ts`); necessary support naming one stands, a tag never overrides an explicit side-quest class, and "substantial" with nothing classed a side quest is couldn't-check.
- **Ask 3, unreachable.** A new verdict value, given only on positive evidence (owner machine marked away, or the listed session's process gone) and only with no evidence item in the window. Rating `unconfirmed`; no brief; joins the flagged set for the next window.
- **Ask 4, comparison and gate.** `src/core/PurposePrototypeComparison.ts` records one `purpose-outcome` row (`subjectType: prototype-comparison`) per slot verdict in observe mode, read-only from `projectMomentum.purposeReview.prototypeVerdictsDir`, under the stated match rule. `planCutover` refuses until 7 daily reviews, 21 window checks and, with a prototype, 30 comparable pairs at 80% or more agreement; the coverage route shows `graduation`.

**1. Over-block.** The unknown rule makes some quiet projects couldn't-check instead of `no-delivery-observed`: every app-bound project, every project whose conversation another machine owns (their session messages are on that machine), and every project while the open-PR list is at its limit. That is the honest reading; the couldn't-check rate by reason shows its size. Cutover is now refused until the comparison threshold is met, which can hold Echo in observe mode longer than the slot counts alone would. A forge list that fails now also makes open-PR evidence couldn't-check for every project in the slot, as the merged read already did.

**2. Under-block.** The reach rule is deliberately narrow: a session owned by another live machine, or a project with no session running, is "not known", so a quiet project whose session was reaped reads `no-delivery-observed`, not `unreachable`. A message from a session whose name is neither in the running list nor on the project's topic posts since a day before the window is not attributed. A skipped unreadable envelope is not seen (it is reported). Commitment credit needs the call to class the item on purpose and name the commitment; an explicit side-quest class stands. The comparison treats the prototype's "blocked" as quiet, so a disagreement between "blocked" and S11's `no-delivery-observed` with a blocker is not seen (both read not drifting).

**3. Level-of-abstraction fit.** All new reads are model-free modules with injected runners (git, store fs, prototype reader), called from the existing evidence path; the comparison is one more pass extension; the gate is in the existing pure `planCutover`. No new record type: one new `purpose-outcome` subject type and four optional fields in its field table. No server.ts change; nothing inside the `_stateSyncStoresResolvedBeforeMomentum` IIFE.

**4. Signal vs authority.** Every addition is a signal, except the cutover gate, which can only refuse (the review stays in observe mode). The comparison never changes a verdict, rating or send.

**5. Interactions.** The message store is read, never written or re-indexed (a test checks the directory is unchanged). Git reads use only `cat-file -e`, `merge-base`, `rev-list`, `diff-tree` and `patch-id` through the existing read-only runner. The prototype folder is listed and read only. The no-silent-fallbacks ratchet stays at 493 (each new catch reports through `momentumDegradationReporter` or carries a justified `@silent-fallback-ok`).

**6. External surfaces.** Two new optional config keys, never written by migration: `projectMomentum.purposeReview.prototypeVerdictsDir` and `projectMomentum.purposeReview.chiefOfStaffSessions`. The coverage route gains `graduation`. One more `gh` call per window (open pull requests).

**7. Multi-machine posture.** Unchanged in kind: the holder reads its own checkout, its own store (only for conversations it owns) and its own copy of the prototype folder; the comparison rows replicate through the existing kind under the same capability gate.

**8. Rollback cost.** Turning the switch off stops the new reads and the comparison at the next tick; comparison rows stay and are ignored. Reverting the code removes the gate; no stored state needs repair.

**Tests.** New: `tests/unit/PurposeCommitments.test.ts`, `tests/unit/PurposeOpenPrs.test.ts`, `tests/unit/PurposeSessionMessages.test.ts`, `tests/unit/PurposePrototypeComparison.test.ts`. Extended: `tests/unit/PurposeVerdict.test.ts`, `tests/unit/PurposeEvidence.test.ts`, `tests/unit/PurposeCutover.test.ts` (existing cases now carry the graduation evidence), `tests/unit/PurposeReviewService.test.ts`, `tests/unit/purpose-review-wiring.test.ts`. Not yet run in this build session.

### Follow-up corrections after the first independent read (CONCERN)

- **Open-PR list truncation.** The list limit is now 1,000, and a list at its limit is unknown, never complete (331 were open on 29 Nov; the first limit was 200).
- **Comparison required without config.** `resolvePrototypeComparison` treats the default `.instar/state/handoffs/project-alignment` under the project directory as the prototype folder whenever it holds check folders; a relative configured folder resolves against the project directory; only `prototypeComparison: 'none'` waives it, and a failing default-path listing fails closed.
- **Unknown narrowed.** A project with no session is a known-empty read; another machine's conversation is unknown for that project only; an unreadable envelope is reported by name and skipped; app conversations stay unknown.
- **Prototype reads.** A folder whose listing fails or with an unreadable file is unknown that tick (nothing recorded); file read failures are reported.
- **Stale commitments fixed.** The record cache kept the facts with commitments attached, and the builder can return a cached record, so a commitment closed since the last slot kept crediting work when the list went empty. The cache now stores facts without commitments and the current list is attached on every read (`PurposeCommitments.ts`).
- **Commitment tags.** A `cmt:` tag never overrides an explicit side-quest class and gives no credit unless the commitment is the project's own open one; "substantial" with nothing classed a side quest is `couldnt-check (unclassifiable)` (case 138).
- **Nits.** A git timeout (`timedOut` on the runner) is a failed read, not "no checkout"; at most 50 commits per pull request get a patch id, a longer one is partial; commitment text is scrubbed.
- **Under-block, revised.** A quiet project with no session now reads `no-delivery-observed` again (known empty), so a project whose session was reaped before it sent anything looks quiet, as the prototype's "idle" does.

New tests: `tests/unit/PurposeCommitments.test.ts`, plus the truncation, timeout, cap, other-machine, no-session, default-path and folder-unknown cases in the files above.

### Follow-up second pass

Reviewer: an independent second-pass reviewer subagent with no author context. It read `git diff HEAD` directly.

- **Read 1: CONCERN, 9 items.**
  1. The PR list was truncated at 200.
  2. The comparison gate could be bypassed when the config was unset.
  3. Quiet or remote projects were read as unknown.
  4. A null listing collapsed to empty.
  5. Stale commitments were taken from the cached record.
  6. The `cmt:` override could mask drift.
  7. Nits.
  8. Message text was not scrubbed.
  9. Tests checked source strings only.
- **Read 2: Concur.** Three minor notes remain:
  - A session that ended mid-window with no topic post reads as known-empty. This is a stated trade-off.
  - The `prototypeComparison: 'none'` waiver is a config write. It stays an explicit owner or operator setting, and a later slice should record who set it.
  - A folder that stays unreadable past the 3-day lookback leaves no record.

- **Follow-up re-read (16:08, 29 Nov): Concur.** The fixture fix is in PurposeCutover.test.ts case 88. The `daily` slot moves to scheduledAt 100, after the seven graduation dailies. It was a fixture error, not a product bug, and the case now also proves the latest of seven completed dailies is chosen.

### Commitments unknown (Project Alignment, PR 4146 review)

- **The gap.** `commitmentsOf()` returned an empty list both when no commitment reader was wired and when the tracker returned null, so the verdict saw "no commitments" and side work a commitment covered could read as drift.
- **The change.** The read now has three outcomes: a list, unknown because the tracker returned null or threw (reported through the degradation reporter, the throw caught and read as unknown), and unknown because nothing is wired. Unknown rides on the facts as `commitmentsUnknown` (never cached, like the list), the prompt says the list was not read, and the record's coverage carries `commitments: { unknown }`.
- **The verdict rule.** While commitments are unknown, `drifted` is never given: it falls to `partly` when that predicate held too, and otherwise to `couldnt-check (commitments unknown: ...)`. `commitments-unknown` is held and the drift predicate is recorded as `drifted-unconfirmed`. Other values stand, `partly` included, because an unseen commitment could only make it `aligned`, never worse.
- **Side-work findings are not acted on.** While `commitments-unknown` is held, no requester finding is routed from any verdict, `partly` included: no requester brief, no Chief of Staff request, and no "pulled off its purpose" line in the owner document (all come from `routedRequesters`). The owner document's trend reports no "worse than yesterday" or "side work grew" from such a slot; a missed date and consecutive support-only days are still reported.
- **The thrown message is scrubbed** (`a.scrub`) before it reaches the record's coverage and the prompt.
- **Side effects.** A machine with no commitment reader wired now gives couldn't-check where it gave drifted on side work alone; production wires the reader, so this only changes test and partial setups. A tracker that throws no longer fails the whole purpose read for that project (it used to surface as "evidence reader failed"); it now reads as unknown. The no-silent-fallbacks count stays 493.
- **Tests.** Case 140 in `tests/unit/PurposeVerdict.test.ts`, `tests/unit/PurposeReviewService.test.ts`, `tests/unit/PurposeCommitments.test.ts` and `tests/unit/purpose-review-wiring.test.ts` (built through the real runtime factory with a null, throwing, unwired and empty reader).

- **Commitments-unknown fix, re-read (17:21, 29 Nov): Concur.** The first read (17:18) raised a concern: requester routing and trend findings leaked through `partly` while commitments were unknown. That is now fixed. `routedRequesters` and `trendFindings` are gated on `commitments-unknown`, the thrown message is scrubbed, and the source-text checks have been replaced by behaviour tests. The second read concurred on the exact 14-file staged tree.
