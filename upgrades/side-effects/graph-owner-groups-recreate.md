# Side-Effects Review — Re-create the owner's Conversations groups in a fresh group

**Version / slug:** `graph-owner-groups-recreate`
**Date:** `2026-11-29`
**Author:** `Echo (topic 145738, M5)`
**Second-pass reviewer:** `an independent reviewer subagent, required (trust, genesis gate, supervisor restart hold); it is told to check the two data-loss fixes below specifically`

## Summary of the change

A one-time recovery path, off unless `multiMachine.conversationGraph.ownerRecreateEnabled` is true, that starts a fresh Conversations group with every current machine and re-creates the groups the owner made by hand. Spec: `docs/specs/graph-owner-groups-recreate.md` (converged and approved).

New modules:

- `src/core/GraphOwnerRecreatePlan.ts`: one captured read of the owner's events gives both the entries and their source hash. It also holds the preview limits and the stopped-server recheck.
- `src/core/GraphOwnerRecreateManifest.ts`: the signed manifest, its parser, and the summary lines the phone shows.
- `src/core/GraphGenesisHold.ts`: the fail-closed genesis hold.
- `src/core/trustJourney/recreateApprover.ts`: the approver rules (phone, allowlist, acceptance rooted in a phone).
- `src/server/GraphOwnerRecreateApprovalCheck.ts`: re-verifies the stored approval at run start, before each change, and at promotion.
- `src/core/GraphOwnerRecreatePrepJournal.ts`, `GraphOwnerRecreatePrepPorts.ts`, `GraphOwnerRecreateStayDown.ts`: the journaled, fenced and reversible set-aside, plus the supervisor stay-down marker.
- `src/core/GraphOwnerRecreateReplay.ts`: the four-step replay engine.
- `src/server/GraphOwnerRecreateRun.ts`: the orchestrator.
- `src/server/GraphOwnerRecreatePlanIntake.ts`: the one-shot plan intake.
- `src/server/GraphOwnerRecreateRunRoute.ts`: the run start, status and approver pre-check routes.
- `src/commands/graphRecreate.ts`: the per-machine CLI steps.

Changed files:

- `TrustJourneyStore` gains the `graph-owner-recreate` change kind and the `recreate-approval` record.
- `AccountPathService` makes the kind device-only. The chat code is refused, a presence proof and approver verdict are required, and the record is written after consumption.
- The mobile approve route passes the presence proof and the admission.
- `ConversationGraphDefault.createPublication` checks the hold and records which run created a publication.
- The owner admission gains a `recreateApprovalCurrent` hook at promotion.
- `ConversationGraphOwnerChanges` gains `submitForRecreateRun`, `recreateStepStatus`, `recreatePlacementHeads` and `recreateObserved`.
- `ServerSupervisor` honours the stay-down marker.
- `AgentServer` wires the hook, the routes and the machine route.
- The CLI registers `graph-recreate`.

## Decision-point inventory

- **Genesis hold** (`createPublication`), invariant. The hold file alone refuses every genesis. Marker, verified matching approval and current lease together admit only the run's own call. An unreadable config refuses.
- **Approver verdict** (`recreateApproverVerdict`), invariant. The approver must be an active phone with an allowlisted pairing path, and its current acceptance must root in a phone through the approval chain.
- **Stored approval re-verification** (`checkRecreateApproval` and `recreateApprovalCurrentForIntent`), invariant. Checks the signature, the signed line, the lifetime, the acceptance and the presence key.
- **Plan intake** (`receivePlan`), invariant. Takes one plan, only from the named source machine, never a revoked one, within the size cap.
- **Replay step outcomes** (`replayGroups`), invariant. Every refusal is final. Only not-observed and commit-pending count as transient.
- **Supervisor stay-down** (`stayDownAllowsStart`), invariant. The marker holds restarts for at most 15 minutes and then lets the supervisor reconcile.

All six are classified in the spec's `## Decision points touched`. None is a competing-signals point.

## 1. Over-block

- **The owner's phone could fail the approver rule.** A phone can root its acceptance chain only as a first pairing: paired at the agent's computer, or let in by the Mac app with `approvedVia: owner-phone`. The integration test proves that path is accepted. A phone that was paired only by Telegram DM and never accepted by another device cannot accept itself under the existing trust rules, so it could not approve. Mitigation: `GET /internal/graph-owner-recreate/approver-check` is run on the holder BEFORE the owner is asked. A refusal goes to the Chief of Staff, not to the owner.
- **The hold could catch an ordinary genesis.** While the hold file is present it refuses every other genesis on that machine, including an ordinary dashboard visit. That is intended, and the hold is lifted by `undo` or at the run's close.
- **Set-aside, config and undo refuse while this machine's server runs** (a live same-host holder of the instance lock; a foreign or unreadable lock counts as running). A recheck also refuses while an owner change is recorded but not yet saved (`graph-owner-recreate-owner-intents-pending`): the owner's change is never moved aside unreplayed, at the cost of one more wait.
- **Undo after a machine started on the new config refuses** (`graph-owner-recreate-undo-after-start`); only `--rollback`, the Chief of Staff's decision, proceeds, and it moves the fresh data beside the backup instead of deleting it.
- **A forwarded `admit` cannot start the run's genesis**, because it never carries the approval. It is refused under the hold. This is a simplification of the spec, which only needed it refused with the file alone. The run calls genesis locally on the creator, so nothing legitimate needs to forward it.

## 2. Under-block

- **`deviceKind` is declared by the app**, not proven: there is no App Attest. A computer that declares itself a phone and was never accepted as a computer could pass the kind check. The Chief of Staff accepted this limit for this one-time recovery (decision 3bdbfd30), and App Attest went to Identity. The chain rule still refuses any computer-rooted acceptance, any `local-override` link, and any recorded computer acceptance.
- **The CLI steps are not gated by `ownerRecreateEnabled`.** Only the agent runs them, through Stewardship turns. A stray `hold --on` on a machine would block genesis there until `hold` or `undo` clears it. This fails closed and is reported by `status`.

## 3. Level-of-abstraction fit

The hold is in `createPublication`, the single place a publication is created, so no caller can route around it. The approver rules and the re-verification are pure functions that the approve route, the run and the promotion hook all share. Replay goes through the existing owner-change submit path (`submitForRecreateRun` shares its validation with the dashboard and phone submit). It never writes graph events directly.

## 4. Signal vs authority compliance

Every new authority is a deterministic safety guard on an irreversible action: a genesis, a trust approval, or a set-aside. None is a brittle detector holding blocking authority over a judgment call. The approver pre-check is read-only and blocks nothing.

## 4b. Judgment-point check (Judgment Within Floors standard)

There is no new static heuristic at a competing-signals decision point. All six points are invariants, justified in the inventory above.

## 5. Interactions

- **Trust journey.**
  - The new record type `recreate-approval` and its fields are unknown to older readers, so an older build treats them as absent and fails closed.
  - `TRUST_READER_VERSION` stays at 1. Raising it to 2 failed `trust-journey-proof-check`, because it would honour every reader-2 record.
  - The app ignores `changeKind` and shows `summary[0]` as the Face ID prompt (confirmed by the app session, message da38fae7), so the app needs no change.
- **Owner admission.** The promotion hook answers `unavailable` without the trust store or the device registry, so the intent is not promoted (fail closed). It does not affect ordinary dashboard or phone changes, which carry no `recreateApprovalId`.
- **Run record.** It is stored in a separate secret, `conversation_graph_recreate_run`, not inside the publication marker. This deviates from the spec's "in the marker", because the marker is validated by exact fields across the fleet. A crash between the marker and the run record leaves no record, and the run then refuses to adopt the publication (`graph-owner-recreate-foreign-publication`). That fails closed, and the Chief of Staff decides what happens next.
- **Placement event id.** The step status maps a committed placement to `source.core.eventId`, which is inferred from the event shape. The full-run integration test through the real graph is the proof.
- **Supervisor.** The stay-down marker only suppresses a start; it never adds a restart. On expiry (an overrun) every journaled step is undone before the server may start, as the spec requires; if the undo cannot finish, the server stays down, the reason goes to `state/graph-owner-recreate/attention.json` (shown by `graph-recreate status`), and each later tick retries.
- **Preparation journal.** One lock file guards every read-check-act, and `perform()` checks the fencing token inside that lock immediately before the actual move. A lock held by a live process is never taken over, so a worker paused mid-step keeps the server down rather than racing recovery; a dead holder's lock is cleared. Reconcile never deletes a folder: a source present beside its backup is new data and is left for an undo.

## 6. External surfaces

- A new trust kind, shown to the owner in "Changes to approve".
- A new machine-authenticated route, `POST /api/graph-owner-recreate/plan`, mounted only when the flag is on.
- New bearer routes under `/internal/graph-owner-recreate/`, mounted only when the flag is on.
- A new CLI command.
- No change to any message the owner receives, except the single approval card.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable. The approval card is the existing "Changes to approve" screen, and its text is the plain summary lines (`recreateSummaryLines`).

## 6c. Delight the user (Delight the User standard)

No dashboard, pairing, site, feedback or approval page file is changed — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

This feature exists because of multiple machines. Its posture is machine-local BY DESIGN, per step, with a coordinated sequence:

- **Plan:** built on the M5. It is the only machine that can open the old title bundles.
- **Plan intake, run record, approval re-verification and run:** on the creator, which is the lease holder named in the signed manifest.
- **Preparation journal and stay-down marker:** on each machine, for its own folders and secrets.

The owner's approval itself is the existing trust record on the holder. It is not replicated, and the run happens there.

- **Notices:** the approval card only, sent through the existing one-voice trust path.
- **Durable state:** the run state is in `state/graph-owner-recreate/` on the creator. It does not depend on any topic.
- **URLs:** none generated.
- **Status surfaces:** `GET /internal/graph-owner-recreate/run` reports this machine (the creator) only. It is not pool-wide, and each machine's preparation state is read with `instar graph-recreate status` on that machine.

## 8. Rollback cost

- **Before genesis:** `undo` reverses exactly the journaled steps on each machine and lifts the hold.
- **After genesis:** the Chief of Staff decides whether to roll back (spec, Rollout and rollback). The kept old folders and secrets make it possible, because nothing is deleted.
- **Code:** revert the commit. With the flag off, the only live additions are the trust kind and the hold check, which does nothing without the file.

## Conclusion

Ships inert. The two data-loss fixes each carry a named test:

- `tests/unit/graph-owner-recreate-plan.test.ts`, "an owner edit landing during plan building …": entries and the source hash come from one capture, and the stopped-server recheck catches a later edit.
- `tests/unit/graph-owner-recreate-prep-journal.test.ts`, the named fencing test: a paused preparation worker cannot act after a newer one took over.

**Reviewer items still worth a look:**

- the set-aside key list in `graphSecretKeysToSetAside`: every `conversation_graph_*` secret except `custody_agent_id`, `owner_intent_policy_key` and `witness_bearer`;
- the separate run-record secret;
- the forwarded-admit simplification;
- the unchanged reader version.

## Second-pass review (if required)

**Reviewer:** an independent general-purpose reviewer subagent (code-only read of the uncommitted tree at base 454e8e8ab), told to check the two data-loss fixes specifically.
**Independent read of the artifact: concur (round 4), after concerns in rounds 1 to 3, each fixed and re-checked by the same reviewer.**

Round 1 found (all within the approved spec, fixed in this change):
- the fencing token did not guard the actual moves, and the journal had no lock: fixed with one lock around read-check-act and `perform()`;
- the stay-down restart decision was persisted but ignored: expiry now undoes before start;
- reconcile could delete a folder holding new data: it never removes a folder now;
- the source recheck was optional and fed by hand: it now takes the plan's source hash, refuses pending owner changes and a running server, is recorded, and is required before set-aside on a machine holding owner changes;
- undo had no guard after genesis and wrote config in place: it refuses while the server runs or after a start (unless rollback), records `undone.json` (which refuses any later approved genesis), and writes atomically;
- the witness service's token was set aside wrongly: it is kept.
Nits fixed: owner principal parameter, linked run ids, reset and close steps, the pairing path checked along the whole acceptance chain.

Round 2 found (fixed):
- the automatic overrun undo did not record itself, so the creator could later start the fresh group on a rolled-back machine; it now records `undone.json`, and the run refuses unless this machine's preparation is `configured`;
- the undo record blocked every later run; it now refuses only its own run, and `reset` archives it;
- an undo after a start restored some steps and then stopped; it now refuses as a whole;
- pending owner changes were checked only on the source machine; set-aside now refuses them on every machine;
- a race when taking over a dead holder's lock.
It also found a contradiction in the spec, ruled on by the Chief of Staff (message 1c28b2cd): a member never decides alone after its stay-down expires; the creator decides within 10 minutes, default undo; the member's note goes to agents only. Built, tested, and written into §2.5.

Round 3 found (fixed):
- the `config` step made the supervisor ignore the stay-down marker, so a member would restart early; the marker is now honoured after config;
- genesis did not wait for every member's forward decision; the creator now asks each member over a signed machine route and refuses genesis unless each is configured, decided forward and not undone for this run.

Round 4: concur. Non-blocking notes: a member's undo record is now tied to its run (fixed); members outside the signed manifest are not asked (the preparation steps cover every machine); the member check and genesis are separate steps, harmless while a member that went forward has no automatic way back.

Ratchet-fix delta (after the main merge): a fresh independent reviewer subagent read the evidence rows, the ladder line, the two markers and the test. Concur, with two fixes made: refusals are recorded as held, not harm (only an unexpected failure counts as harm), and the test resets the shared evidence log in a finally block.

## Evidence pointers

- Unit: `tests/unit/graph-owner-recreate-*.test.ts`, `tests/unit/trust-journey-account-path-service.test.ts` (phone-only cases).
- Integration: `tests/integration/graph-owner-recreate-approval.test.ts`, `graph-owner-recreate-plan-route.test.ts`, `graph-owner-recreate-genesis-hold.test.ts`, `graph-owner-recreate-full-run.test.ts`.
- E2E: `tests/e2e/graph-owner-recreate-hold-alive.test.ts`.
- Ratchet fixes from that run: the switch gets its ladder entry in `src/data/feature-ladders.json` (default off by preference, no automatic promotion, as the Maturation plan says). The registry requires a development rung measured from real evidence, so the run route now writes one `logs/feature-evidence.jsonl` row per run (fired `run-closed`; held `run-refused` with its refusal code when a check refuses it; error `run-failed` for anything unexpected, the only harm the ladder counts); `record` never throws, so the evidence row cannot change the run. Test: the refused-run case in `tests/unit/graph-owner-recreate-run-route.test.ts`; two catches carry `@silent-fallback-ok` with their reasons (the manifest preview refusal, and the existing phone-signing warning at boot whose scan window this change moved).
- Proof run 2026-11-29 on the tree merged with main (origin/main at the time of the worktree): type check clean, the three repo-wide ratchets, every changed unit file and the four integration files.

## Class-Closure Declaration (display-only mirror)

`unbounded-self-action`: closure n/a. The supervisor change adds only a time-bounded hold, at most 15 minutes, that suppresses a server start while set-aside runs. It never fires a restart, spawn, retry or notice. No agent-authored-artifact defect is fixed.
