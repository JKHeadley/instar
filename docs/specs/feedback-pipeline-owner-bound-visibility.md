---
title: "Feedback pipeline work items are owner-bound"
slug: "feedback-pipeline-owner-bound-visibility"
author: "echo"
eli16-overview: "feedback-pipeline-owner-bound-visibility.eli16.md"
status: design
approved: false
parent-principle: "An Instar Agent Always Serves a Team"
commitment: CMT-2350
---

# Feedback pipeline work items are owner-bound

## Why this exists

The constitution check on the Feedback Promote request (27 Nov 2026, "An Instar Agent Always Serves a Team") found that the feedback consumer turns feedback clusters into tasks readable "through the existing Initiative API, dashboard, and digest" (`docs/specs/feedback-factory-operating-drain.md`, consumer section) without binding visibility to a verified owner. The rule in `docs/STANDARDS-REGISTRY.md` is that a record is private to its owner by default and shared only through owner-signed records, and it notes that nothing checks this yet. This is the fix design (CMT-2350). It is to be built before the pipeline runs on any agent that is not a development agent.

## What exists today (read on 2026-11-28, current main)

- **The creator.** `FeedbackInitiativeConsumer` (`src/feedback-factory/drain/FeedbackInitiativeConsumer.ts`, `tracker.create` call) sets the id `feedback-<workId>`, `kind: 'task'`, `pipelineStage`, `feedbackWorkKey`, title, description, phases and links. It sets no person owner, team, project or visibility field.
- **The record.** `Initiative` (`src/core/InitiativeTracker.ts`) has no person-owner or visibility field. `ownerMachineId` names a machine, not a person. The TaskFlow `principal.scope === 'controller'` checks are a write-ownership check for the tracker's own controller, not a person model.
- **The read surfaces.** None of them filters by person:
  - `GET /initiatives`, `/initiatives/:id`, `/initiatives/digest`, `/projects` sit behind `authMiddleware` (the agent bearer or a PIN dashboard session) and are not on the device allowlist, so a team phone cannot reach them;
  - `GET /mobile/plans` is owner-phone only (`ownerOnly`);
  - the Needs-you "plans" source shows to the owner and bearer only, and team phones get `not-for-viewer`;
  - `POST /chief-of-staff/triage` (mandate PIN) publishes live initiatives into a document;
  - the console Plans page and the legacy dashboard read with the dashboard session;
  - the `initiative-digest-review` job sends one Telegram summary.
- **The gates.** The consumer is constructed only when `feedbackFactory.drain` and `.consumer` resolve live through `resolveDevAgentGate` (development agents by default), and it creates real records only after a PIN-approved promotion (`consumer-live.json`).

So today the exposure is bounded by who holds the agent bearer or the dashboard PIN, which on a single-owner development agent is the owner and the agent. The gap is structural: the records carry no owner. The moment a dashboard session, a team tier or a future route widens who can read Initiatives, pipeline-created tasks follow with no check of their own. Their content also comes from other agents' reports, from other people's machines.

## Design

1. **Stamp the owner at creation.** The consumer resolves the agent's verified owner through the same owner resolution the phone and team routes use (`isOwnerPerson` / `ResolvedPerson` in `src/core/MobilePeople.ts`). It writes two new optional fields on the Initiative:
   - `ownerPerson`, a machine-qualified identity `{ machineId, userId }` with the same shape and validation as `ConversationOwner` (`validConversationOwner`). A bare user id is not used: registry ids are local to each machine, so a bare id could name different people on different machines.
   - `visibility: 'owner'`.
   - **No verified owner means no record.** The work stays `held` with reason `owner-unbound`, and is observable in `/feedback-factory/drain/status`.
   - Existing pipeline-created Initiatives (id prefix `feedback-`, or a `feedbackWorkKey`) get the same two fields through one idempotent backfill at server start. Records written before the backfill are treated as `visibility: 'owner'`.
2. **One read check, used by every surface.** Add `mayReadInitiative(caller, initiative)` next to the existing per-person helpers (`mayUseConversation`, the work-board `visible()`, `mayDoDocument`):
   - the agent bearer and the owner see everything;
   - anyone else sees an Initiative only if its `visibility` grants them, and `owner` grants no one else.
   Records without the fields (ordinary, non-pipeline Initiatives) keep today's behaviour, so this change only narrows pipeline-created work. Each read surface filters through it: list, get, digest, `/projects`, `/mobile/plans`, the Needs-you plans source, the Chief of Staff triage document and the console pages. A person who is not allowed gets the same answer as for a missing record, `404` on get and absent from lists, so ids do not leak.
3. **The digest.** The feedback line (`feedback-triage-queue`, a count) is shown only to a caller who may read at least one feedback record. The digest job's Telegram summary goes only to the owner's own channel, as it does today.
4. **Sharing is explicit, and the fields are write-protected.**
   - A wider `visibility` (a named team grant) may be set only through an owner-signed action, the same mechanism as conversation access grants (`docs/specs/team-roles-and-access.md`). The pipeline never widens visibility itself.
   - `POST /initiatives` and the PATCH field allowlist (`InitiativeTracker` update path) refuse a caller-supplied `ownerPerson` or `visibility` (400 `owner-bound-field`), including clearing them. Only the consumer sets them at creation, and only the owner-signed grant changes `visibility`.
   - A test pins that the agent bearer and a dashboard session can neither widen nor strip them.
5. **Which caller is which.**
   - The agent bearer counts as the agent.
   - A PIN dashboard session counts as the owner: today only the owner holds the PIN, and member computers get documents only (`src/data/awareness/member-computers.md`), never a dashboard session.
   - A team device is identified as its person by the device middleware (`devicePersonOf`).
   - Any later session type that can belong to a person other than the owner must carry that person and go through `mayReadInitiative` like a device. A wiring test fails if a new authenticated principal kind reaches an Initiative route without a classification.
6. **Gate before leaving development agents, checked at runtime.**
   - Outside a development agent, including when `feedbackFactory.consumer.enabled` is set explicitly, consumer promotion runs a live self-check first. It creates an in-memory owner-bound probe record and confirms that `mayReadInitiative` refuses a synthetic non-owner principal and allows the owner. It also confirms that the consumer's create path stamps both fields.
   - If either check fails, promotion answers `409 owner-bound-visibility-required` and the consumer stays a simulation.
   - So the gate is a running check on the installed code, not only an ordering test.

## Multi-machine posture

- **Machine-local by design.** Initiatives are machine-local: the Needs-you plans source is marked `machine-local`, and records reach another machine only where git-sync carries them. The pipeline creates its records on the canonical drain owner machine (`feedbackFactory.operatedHostMachineId`), so the owner-bound records live there.
- **The owner identity is machine-qualified.** It is `{ machineId, userId }`, so it means the same person wherever the record is read, including a copy carried by git-sync.
- **Pool reads.** A pool read (`/mobile/plans` reading peers' `/initiatives`) is answered by each peer through its own `mayReadInitiative`. The asking machine applies the check again before showing the merged list.
- **Copies on other machines.** A copy carried by git-sync keeps both fields and is filtered by the same check on the machine that holds it.

## Build notes

- **Where the owner's identity comes from.** `conversationOwnerFor` returns null for the owner, so the owner's `{ machineId, userId }` must come from the owner's own registry row on the canonical drain machine. If that cannot be resolved to both parts, the work counts as `owner-unbound` and is held. A partial id is never stamped.
- **The `/mobile/plans` merge.** The asking machine re-checks each peer's records against the record's own `ownerPerson.machineId`, not its own machine id.
- **The promotion self-check writes nothing.** Its create-path probe runs the consumer's stamping against an in-memory tracker.

## Tests this needs

- **Unit:** the consumer stamps `ownerPerson` and `visibility`; with no verified owner it holds the work with `owner-unbound`; `mayReadInitiative` covers bearer, owner, team member, guest, and a record without the fields.
- **Integration:** each listed route hides an owner-bound record from a team-device caller (404 or absent) and shows it to the owner and the bearer; the digest omits the feedback line for a caller who may see no feedback record.
- **E2E:** on a production-shaped server with a team member paired, a promoted consumer creates a task, the owner sees it on every surface, and the member sees it on none. Promotion outside a development agent without the check answers 409.

## Rollback

Revert the commit. The two fields are optional and ignored by older code. The backfill only adds fields.
