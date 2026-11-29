# Side-Effects Review — Project Momentum slice S11 (the daily purpose review, built in for every agent)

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
- Brief delivery reuses the `MeshRpc` dispatcher and client; the three new commands sit in the existing RBAC switch.
- server.ts main() gains no new statement inside the `_stateSyncStoresResolvedBeforeMomentum` IIFE. Its S11 touch points are one spread in the dispatcher's handlers, one `purposeReviewHub.setSend(...)` in the mesh-client block, one advert line in `selfStateSyncReceive`, one property in the Momentum deps literal, and the reply-link and draft-marker hooks inside existing callbacks. Everything else goes through `src/server/purposeReviewRuntime.ts` (the hub) and `src/server/purposeReviewServiceRuntime.ts`.

## 4. Signal vs authority compliance

Every verdict, brief and finding is a signal. Nothing in S11 closes, merges, pauses, rebinds or reprioritizes a project, declares a stall, wakes a session, or suspends a done judgment in this build. In observe mode nothing is sent at all. `purposeReplyOf` is metadata on the stored outgoing record and never refuses, delays or changes a send. The one authority S11 holds is withholding a rating at use time when its sources narrowed, which can only reduce what a bearer holder sees.

## 5. Interactions

- **S8 reader:** unchanged. S11 publishes to the observe folder only; no configuration points S8 at it, and migration never sets `projectMomentum.purposeReview.dir`.
- **Priority register route and suggestion pass:** each gains one call to the use-time access filter, keyed on the configured dir being S11's dispatch folder (so it keeps running after a rollback). Files from any other folder (Echo's prototype) pass unchanged.
- **Session-to-session MessageDelivery:** records the existing stranded-draft marker for `codex-cli` sessions after a confirmed send. This marker is **ungated**: it runs whatever the purpose-review flag says, because it closes a delivery gap that exists without S11 (§6, lesson 8). Claude Code sessions are untouched. The 28 Nov 02:50 delivery log has rotated away on the Studio, so the missing-marker theory could be neither confirmed nor refuted; the marker ships either way, as the spec says.
- **Reply routes:** `/telegram/reply/:topicId`, `/app/session-reply` and `/messages/send` each call `stampPurposeReply` after a successful send, inside a guard. Threadline is untouched (regression test).
- **SessionManager:** `injectTelegramMessage` emits `telegramMessageDelivered` on success so the reply-link tracker can record the current turn.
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

