---
title: Re-create the owner's conversation groups in a fresh Conversations graph, under one signed phone approval
slug: graph-owner-groups-recreate
date: 2026-11-29
author: echo
status: draft
approved: true
approved-by: "echo (agent approval, 2026-11-29 09:02 PST): converged in 6 rounds plus 1 narrow verification round approved by the Chief of Staff (ca8a1407, 17579ee9); no constitution or CODEOWNERS path; the two data-loss fixes made after the final round are checked again at build by named tests and the PR's independent reviewer"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: graph-owner-groups-recreate.eli16.md
tracks: "Chief of Staff 26d9dcdb, 1c98c6eb, 83d80c59 (2026-11-29): option B, a fresh group with all five machines; a tool re-creates the owner's groups; one approval on his paired phone, never the dashboard PIN"
review-convergence: "2026-11-29T17:02:37.463Z"
amended: "2026-11-29 12:35 PST: section 2.5 stay-down expiry, per the Chief of Staff's ruling in message 1c28b2cd (one decider; agents-only attention; creator decides within 10 minutes, default undo). Raised by the independent build review."
review-iterations: 7
review-completed-at: "2026-11-29T17:02:37.463Z"
review-report: "docs/specs/reports/graph-owner-groups-recreate-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 8
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Re-create the owner's conversation groups in a fresh Conversations graph, under one signed phone approval

## 1. Background and problem

**Conversations** is the agent's shared tree of conversations: groups ("efforts") with conversations placed under them. Every machine keeps a copy, and changes replicate between them. A **publication** is one instance of that tree: its signed members and its owner key.

The MacBook (the M5) holds the only surviving publication, `2cce4a68…`. Its two signed members are the M5 and the old Studio m_03b30f5b, which was removed by hand on 2026-11-21. It cannot be recovered with today's code (spec graph-peer-url-allowlist, section 4).

The Chief of Staff chose a fresh publication with all five machines. A fresh one re-discovers every conversation by itself. What it cannot re-discover is the owner's own decisions, stored as owner events in `.instar/state/conversation-graph-source` on the M5. Checked on 2026-11-29 from their plaintext cores, they are 84 events forming 21 groups. Each group has:

- a `create-effort` with an empty `projectScope`;
- a title, which is a header op encrypted to the M5;
- one `set-primary-placement` of one Telegram conversation, relation `coordinates`, with no earlier placement;
- one `set-front-door` naming that placement.

No group sits inside another.

The Chief of Staff's words, as recorded (messages in the M5 message store):

- 26d9dcdb: "Decision on my side: B, a fresh group with all five machines, plus your small tool to re-create Justin's 21 groups, so he never re-creates them by hand."
- 1c98c6eb: "The tool refuses to run without his paired-phone approval, and no agent starts the fresh group or makes the 84 changes through the dashboard PIN. Write that into the spec as a hard rule with a test."
- 83d80c59: "Yes to all three: (1) the genesis hold, set before the old folders move, lifted only by the tool's run under a stored, signed phone approval bound to the plan and the five machines; (2) leave the existing dashboard change route as it is, and say so plainly in the spec; (3) use the existing 'Changes to approve' path in the paired app (Face ID on the exact change), with no new app screen."

**Stated plainly:** after the fresh publication exists, ordinary owner changes on the dashboard still work with the PIN, as today. Only starting the fresh publication, and this run, are phone-only.

## 2. Design

### 2.1 The plan (read-only, on the M5)

`buildRecreatePlan(sourceDir, identity)`:

- reads the owner event cores and decrypts only the title bundles, with `openGraphBundle` (src/core/GraphWitnessCrypto.ts:41) and the M5 identity's encryption key;
- refuses with `graph-owner-recreate-plan-shape` unless every group has exactly the four-event shape in section 1;
- also refuses (`graph-owner-recreate-preview-too-large`) unless every final preview line (2.3) fits the app's 400-character line and the whole preview fits its 40 lines. The owner must see everything he signs in full. Such a plan is never split or truncated; it goes to the Chief of Staff. The real plan is 21 groups, 23 lines.

**One captured read.** The builder first captures the full owner event set once, as a byte-for-byte snapshot. It derives both the entries and `sourceHash` from that same snapshot, so they can never disagree. A later owner event is caught by the stopped-server recheck in 2.5 step 6.

The group count comes from the plan; nothing is fixed at 21. The output is `entries: [{oldGroupId, title, conversation: {platform, chatId, topicId, name}}]`, sorted by `oldGroupId`. A conversation whose name cannot be read refuses the plan.

### 2.2 The manifest: what the owner signs

```
{ purpose: 'graph-owner-recreate', agentId,
  entries: <the plan entries, exactly>,
  sourceHash: <canonicalHash of the full owner event set read from the M5>,
  creatorMachineId: <the lease holder at proposal time>,
  members: [{machineId, name}] <sorted, names from the registry at proposal time> }
```

- `planHash = canonicalHash(entries)`.
- `manifestHash` is defined as the trust journey's `proposalHashOf(proofSubject(manifest))` (TrustRaiseGuard.ts:85), the exact hash in the phone's signed line, so the hold marker compares the hash the phone signed.
- The trust change carries the whole manifest. `proofSubject` is the whole manifest, so `proposalHash` (and the Face ID signature over it) covers every title, every conversation, the creator and the members.

### 2.3 The approval: a new kind in "Changes to approve"

A new trust change kind, `graph-owner-recreate`, adds cases to:

- `parseTrustChange` (src/server/routes.ts:1289);
- `summarizeChange` (src/core/trustJourney/TrustJourneyRuntime.ts:100-117);
- `raisesOf`, which counts it as a widening;
- `proofSubject`, which is the whole manifest;
- `apply`, which records the approval and executes nothing.

`summarizeChange` renders **only from the manifest**:

- line 1, which stands alone as the Face ID prompt: "Start a fresh Conversations group and re-create your <n> conversation groups";
- line 2: what else it does: "This briefly restarts <the member names> and sets aside the old group, kept, not deleted. Created on <creator name>.";
- then one line per group: "<title> — <the conversation's own name> (Telegram chat <chatId>, topic <topicId>)". The plan builder also refuses two entries whose displayed labels would match while their targets differ. Titles and conversation names must pass `parseTrustChange`'s printable-text rule (routes.ts:1294): no control characters, no `<` or `>`, and no bidirectional overrides (U+202A to U+202E, U+2066 to U+2069). A failing name refuses the plan. The conversation name is read at plan time from the Telegram topic registry and is carried in the manifest entry, so it is signed. The size checks in 2.1 apply to these exact lines.

The app needs no change. It shows any open row through its summary lines and uses line 1 as the prompt (echo-instar-apple-app-rebuild, 2026-11-29: InstarApp/TrustApprovalData.swift:57-63, TrustApprovalViews.swift:27-38).

Phone-only rules for this kind:

1. **Delivered to an accepted device only.** No Telegram or Slack `approve <code>` fallback. A consumption whose kind is not `accepted-device` is refused (src/core/trustJourney/AccountPathService.ts:245-247).
2. **An actual phone, approved by an allowed path.** The approving device must be `deviceKind === 'phone'` (src/server/mobileTrustApproval.ts), with `approvedVia` in the allowlist `{owner-phone, telegram-dm}` (src/core/MobileDeviceKeys.ts:188). That excludes `dashboard-pin`, `owner-agent`, `local-install`, `at-computer`, `person-phone` and `team-invite`. `activeOwnerPhone` already refuses browsers and phones set up at the computer.
2a. **The phone's acceptance is rooted in a phone.** The approving phone's `DeviceAcceptanceRecord` (src/core/trustJourney/TrustJourneyStore.ts:80-95) must be either `local-install` on that phone itself, or `accept-device` whose whole approver chain, followed through `approvalId`, contains only phone acceptances and no `local-override`. A computer's acceptance cannot be the root: its Touch ID policy is declared by the client (AccountPathService.ts:627), and its key can be replaced over loopback (:604-608). Walking the chain uses the retained approval and acceptance history, withdrawn acceptances included, and each approver device's `deviceKind`. If any link is missing, or an approver's kind is unknown, the check refuses.
2b. **`deviceKind` is a label, not proof** (echo-instar-apple-app-rebuild, 2026-11-29: InstarApp/TeamData.swift:31-38). The iPhone app sends no device kind, so "phone" is the server's default for a missing field. Only the Mac build declares `computer`. The app's keys are created in the Secure Enclave (DeviceKey.swift:40, PresenceKey.swift), but there is no App Attest or DeviceCheck, so the server cannot verify that a key lives in a Secure Enclave, that it requires Face ID, or what device it is on. Rules 2 and 2a therefore refuse what is *declared or recorded* as a computer, a browser or an agent-reachable approval path. They cannot prove a key is on a physical phone.
2c. **Threat model, stated plainly.** The authority rests on the owner having accepted that specific presence key, on a device he holds, through an acceptance chain that does not run through a computer, a `local-override` or an agent-reachable approval path. That defeats an agent that only holds the PIN, or that can only drive the dashboard or the chat. It does **not** defeat an agent with full control of a machine that can run a fake app client. That agent could pair a client of its own, if it can also obtain a pairing approval. It also does not defeat an agent that can rewrite the server's code. Closing that gap needs App Attest (an entitlement, attestation at enrollment, and server-side verification of Apple's chain and an assertion counter): a real change, not part of this spec. `telegram-dm` stays in the allowlist only because 2a still needs an owner-accepted chain. At build, confirm the pairing code sent by DM is not stored anywhere the agent can read; if it is, `telegram-dm` is removed.

3. **The approval is stored and re-verifiable.** When the approve request is consumed, the record keeps:
   - the presence signature, challenge, host and signed line;
   - the presence public key and acceptance id;
   - the device admission captured from that same device-signed request (`mobileOwnerDeviceAdmission(pairing, req)`), so the identity snapshot comes from a real signature admission, never from a later registry read (mobileOwnerDeviceAdmission.ts:86-89).

   Today only ids are kept (src/core/trustJourney/TrustJourneyStore.ts:63-74). The record is stored on the lease holder in the trust journey store.
4. **Re-verification**, at run start, on resume, and before recording each new intent, checks: the signature against the stored presence key; the acceptance is still current and still rooted per 2a; the device is still paired and still passes rule 2; and the run's lifetime has not ended (2.6). The phone's device record must exist on the creator, which records and promotes the intents.

The readiness check (2.5) confirms the owner has an accepted **phone** that passes rules 2 and 2a and is known to the creator, because with no chat fallback the owner would otherwise never see the request. The card's lifetime is per kind (a small change to the single `cardTtlDays` setting at AccountPathService.ts:245).

### 2.4 The genesis hold: fail-closed

`createPublication` (src/server/ConversationGraphDefault.ts:262) is the only code that creates a publication. It is reached from `ensureOwner` (:258) and from the forwarded `admit` on the lease holder (:418).

**The hold sits first in `createPublication`**, under one lock that the creation also takes. It is one predicate:

- If neither the hold file (`.instar/state/graph-genesis-hold.json`) nor the config marker (`multiMachine.conversationGraph.genesisApprovalManifestHash`) is present, nothing is held.
- If the hold file is present and the marker is not, **every** call is refused (`graph-genesis-held`). This covers the time before the approval.
- If the marker is present, with or without the file, a call is admitted only if it carries a verified approval (2.3 item 4) whose `manifestHash` equals the marker, whose `creatorMachineId` is this machine, and whose `members` equal `genesisMembers`, **and** this machine holds the current lease epoch, checked under the same lock as the creation. Every other call is refused.
- If config cannot be read, the call is refused.
- On admission, `createPublication` writes `{runId, manifestHash}` into the **publication marker** (the SecretStore entry at ConversationGraphDefault.ts:44-56), the write that makes the publication established. So the run can always identify its own publication.
- **Forwarded `admit`:** gains an optional `approvalRecordId`, a schema change at :417. The holder re-verifies the record itself.

While held, a visit to Conversations gets "Conversations is being set up fresh on your machines" instead of creating anything.

### 2.5 Preparation, in order

Every step runs through Stewardship turns. Each mutation is **write-ahead journaled** per machine in `.instar/state/graph-owner-recreate/prep.json`: the intent is recorded before it, and completion after. It includes the prior config values and, for each move or secret removal, the backup location. Each backup is verified readable before its source is removed.

On restart, an interrupted mutation is reconciled from its journal entry. Completion is defined per operation:
- a **folder move** is complete when the backup verifies and the source path is gone;
- a **secret removal** is complete when the exported backup verifies and the entry is absent from SecretStore;
- a **config write** is complete when the file reads back with the new values.

An operation that is not complete is either finished (resume) or reversed from its verified backup (undo). A verified backup is never removed during reconcile. A partly deleted source is finished forward from the backup.

**Which side of genesis is decided only on the creator.** The decision is made under the same lock as `createPublication`, and is persisted in `run.json` as `forward` or `undo`. If the creator holds a publication carrying this run's `{runId, manifestHash}`, the decision is `forward`. Otherwise it is `undo`, and recording `undo` also closes the hold predicate for this run, so a late genesis can no longer be admitted.

While the creator is unreachable, no other machine decides. Peers stay held, and the Chief of Staff is told. Undo then reverses exactly the steps that were done.

1. **Hold first.** Write the hold file on every machine. It is harmless: until the old folders move, the M5's publication already makes discovery refuse genesis.
2. **Plan.** Build the plan on the M5.
3. **Carry the plan to the lease holder.** The plan is sealed with `encryptForSync` to the holder's encryption key and sent over a **new** one-shot route, `POST /internal/graph-owner-recreate/plan`.
   - The route requires machine authentication against the registry (machineAuth), outside the bearer-only router. It does not depend on graph membership or a graph bearer token, because those are what step 6 sets aside.
   - It accepts only from the M5's machine id named in `prep.json` (never a revoked machine such as m_03b30f5b), only while step 3 is open, exactly one plan. The size cap is 256 KiB, derived from the largest displayable plan: 40 lines of 400 characters, up to 4 bytes each, is 64 KiB of text, plus the entry fields and the sealing overhead, rounded up. After the proposal it refuses any replacement. It logs the sender and the hash.
   - The holder unseals the plan and recomputes `planHash`. A swapped plan would either show in the owner's summary, because it is rendered from the manifest, or fail the hash check at run time.
4. **Readiness.** All of these must hold:
   - spec graph-peer-url-allowlist parts one and two are live on all machines;
   - every machine is reachable from the holder;
   - the holder's graph state passes the code's own empty-state predicate at :262;
   - the owner has an accepted phone that passes 2.3 rules 2 and 2a, with its device record on the creator;
   - every non-creator machine's **running** lifeline reports, live, that it honours the stay-down marker (a capability field it answers, not the installed package version). A lifeline that does not is restarted before the proposal.

   If the holder is not clean, the agent checks the other members and the lease state, then asks the Chief of Staff before anything moves.
5. **Propose** the approval on the holder (2.3).

**If the owner declines, the card expires, or any step from 1 to 5 fails:** lift the hold file on every machine and clear `prep.json`. Nothing else has changed.

**Only after approval:**

6. **Set aside, with the lease kept on the creator:**
   1. On every machine **except the creator**: write a **supervisor stay-down marker** (`.instar/state/server-stay-down.json`, with this run's id and an expiry), then stop the server, move the graph folders (`conversation-graph/`, `state/conversation-graph-source/`, `state/conversation-graph-intake/`) to a kept folder (never deleted), export (into an encrypted SecretStore-format backup sealed to that machine's own key, mode 0600; `prep.json` records only its location, never its contents) then remove through SecretStore the graph secret entries (the publication marker, owner control key, custody role key, peer bearer token and its scope: ConversationGraphDefault.ts:44-56; machine-local, never synced: SecretSync.ts:40), and set `genesisMembers`, `genesisApprovalManifestHash`, `readEnabled` and `correctionsEnabled`. **Leave them stopped.** The lifeline's ServerSupervisor auto-restarts a stopped server (src/lifeline/ServerSupervisor.ts:4), and its only planned-downtime wait is 5 minutes (:307-309, :460-469). So the supervisor gains one small check: it does not restart while a stay-down marker that has not expired is present. The lifeline keeps running and keeps holding messages. The marker expires after 15 minutes, so a forgotten marker cannot keep a machine down. **One owner per machine.** Preparation and recovery on a machine take an exclusive per-machine lease, recorded in `prep.json` with a fencing token. Every mutation carries the current token, and a mutation with an older token is refused. When a stay-down marker expires, the member does not decide by itself (Chief of Staff ruling, message 1c28b2cd, 2026-11-29: one decider, so the pool never splits). It keeps its server down and writes an attention note for agents (never the owner's Needs-you list, because an agent can resolve it). The creator alone decides forward or undo for that member, within 10 minutes of the member's expiry; with no decision by then, the member undoes by default, so no machine stays down indefinitely. An undo takes the lease (raising the token) before it changes anything, and persists its outcome in `prep.json` before the server starts. A paused preparation worker that wakes later is therefore refused.

The supervisor honours a marker only if it is well formed, names a run that `prep.json` shows is in set-aside, and has an expiry no more than 15 minutes out. Any other marker is ignored and logged. On expiry the lifeline does not simply restart: it follows the creator's recorded decision (forward: start on the new config; undo: restore every journaled step first), holds the server down while none is recorded, and undoes by default 10 minutes after expiry (ruling 1c28b2cd). The marker is cleared by step 6.4 or by the undo.
   On the M5, before its folders move: with its server stopped, recompute `sourceHash` over the owner events and compare it with the signed manifest. On a mismatch, undo the journaled steps and build a fresh preview, so no owner decision made since the preview is lost.
   2. On the creator, only once every other machine's journal shows its steps complete: the same steps, then start it. With no other machine running, nothing competes for the lease.
   3. Confirm the creator holds the lease. If it does not within a bound, undo the journaled steps (section 5, pre-genesis).
   4. Clear the stay-down markers and start the other machines, then confirm every machine is reachable from the creator, which genesis discovery needs.

   **Reachability during set-aside:** the servers are down for at most 15 minutes, machine by machine, with each machine's lifeline left running so Telegram and app messages are held, not lost. The owner is told beforehand, through line 2 of the approval card, and the Chief of Staff is told when it starts and ends. If the 15 minutes is exceeded, the creator decides forward or undo for each member within 10 minutes, and a member with no decision by then undoes its journaled steps (ruling 1c28b2cd).

   Only the M5 holds old graph state. Every machine is checked anyway.
7. **Cutover point: genesis.** Before genesis, any failure or the run's lifetime ending undoes the journaled steps. After genesis, recovery resumes the fresh publication forward; it is never rolled back automatically, because ordinary owner changes may already have been made in it. A rollback after genesis is a Chief of Staff decision.
8. **Run** on the creator (2.6).


### 2.6 The run (on the creator)

**The approval belongs to one run.** On approval it binds to a `runId`, persisted before anything moves. The run's lifetime starts at the approval, not at the proposal.

- The lifetime is the card's per-kind lifetime, counted from the approval.
- If it ends **before genesis**, the journaled steps are undone.
- If it ends **after genesis**, no new intent is recorded. Intents already recorded may still promote and commit: an intent is durably authorized at the moment it is recorded, when the approval re-verified, and its record carries `approvalRecordId` and `recordedAt`. Promotion re-checks the stored signature, that `recordedAt` precedes the lifetime's end, and that the device is still current (`recordedGraphOwnerDevicePolicy`, ConversationGraphOwnerAdmission.ts:17-35). It does not require the approval to be still open. So an owner who unpairs the phone also stops intents not yet committed. Groups not yet final go to the Chief of Staff.
- **Start margin:** a group's create is recorded only if at least two hours of lifetime remain (4 steps × the 30-minute no-progress window). A group that cannot start in time is skipped cleanly, before anything of it exists.
- **Half-made groups:** a group that was created but not finished when the lifetime ends is reported in plain words as "created, not finished". It can be finished under a **continuation** request:
  - a new, separately hashed continuation manifest whose entries name the existing new group id (from `run.json`), the original logical step ids, and only the remaining steps;
  - its own preview: "Finish <n> conversation groups that were left part-made", then one line per group with its title, the steps still to do, and the conversation's name, chat id and topic id, under the same display limits as 2.1. It never asks to start a fresh publication;
  - this run's publication hash in the continuation manifest, so the signed approval itself binds it to that publication;
  - approved and re-verified exactly like the first;
  - accepted by the plan builder only for groups this run created, or for groups in the original manifest that were never started (they get the full four steps), so a new approval never makes a duplicate.

  The agent proposes a continuation itself when the run ends with groups not final for transient reasons, without waiting to be asked. Before a continuation is proposed, every outstanding intent of the original run is reconciled: committed, refused or expired. A step whose intent may still commit is never offered again. Request ids are logical step ids, `planHash:oldGroupId:step`, kept the same across the original run and any continuation, so a delayed commit and a continuation can never both apply.
- A group is final when it is re-created, or skipped with a reason that is not transient, or abandoned by the Chief of Staff. The approval is consumed when every group is final.

1. **Check.**
   - The approval re-verifies (2.3 item 4).
   - This machine is the holder and the `creatorMachineId`.
   - `planHash` matches the received plan.
   - `run.json` records `{runId, state: 'genesis-pending'}` before genesis.
2. **Genesis.**
   - Call `ensureOwner` with `authenticationMethod: 'owner-device'`, passing the approval record so the hold passes.
   - Record the publication hash in `run.json`.
   - **Crash between genesis and that record:** on resume, an installed publication is adopted as this run's only if its local record carries this run's `{runId, manifestHash}`, written by `createPublication` in the same step that created it (2.4). Otherwise the run refuses and asks the Chief of Staff.
3. **Wait** for each conversation to be re-observed. The code's own "known" test is used (`runtime.inventory().conversations`, src/server/ConversationGraphSurface.ts:141).
4. **Replay**, at most 4 groups in flight at once. Within each group the steps are create, title, place the conversation, then set it as the main conversation.
   - **Submit path:** each change goes through the record-and-promote path shared with `ConversationGraphOwnerChanges.submit`.
   - **Admission:** each change carries the captured `owner-device` admission (2.3 item 3) plus a new optional `approvalRecordId` field on the stored change. The stored-change format (ConversationGraphQueuedIntent.ts:31, :115) gains that field behind a reader version. Promotion applies the checks in the run-lifetime rules above: the stored signature, `recordedAt` before the lifetime's end, and the device still current.
   - **Exact-step check:** at record time, the change must be exactly the next step of a manifest entry: kind, target, arguments.
   - **Request ids:** the logical step id `planHash:oldGroupId:step`, so neither a resume nor a continuation ever duplicates a step.
   - **Before a group's create**, its conversation's current placement heads are checked. A conversation that already has any placement is skipped before anything is created. At the placement step, and again at commit, the heads must still be empty, or exactly this run's own placement event. Any other head, including a newer owner decision made on the dashboard, skips the group with `placement-changed`, a final reason. The report names it as partly made, with its group id and last committed step.
   - **Bound to this run's publication:** every intent carries the publication hash recorded in `run.json`. Recording and promotion both refuse if the installed publication differs.
   - **Main conversation:** at commit, the placement event it names must still be the sole current placement head of that conversation. Otherwise the group is skipped with `placement-changed` and reported as partly made.
   - **Placement:** reads the conversation's current placement heads. If a head was written by anyone other than the owner (in a fresh publication, that means the machine's own delegation placed it), the group is skipped with `placement-by-other`, a final reason, and never overwritten. The report says so in plain words. The main-conversation step names the new placement's event id.
   - **Waits:** a step pending commit proof from all members (`subject-change-pending`) is retried with backoff. The waits are judgment-candidates, see the table.
   - **Named refusals** skip that group with its reason: `placement-conflict` after a fresh read, `chief-of-staff-is-root`, `move-ineligible`, `front-door-ineligible`.
5. **Close.**
   - Lift the hold on every machine: delete the hold file and clear `genesisApprovalManifestHash`.
   - Write the report: re-created groups, skipped groups with reasons, and the tree link. It goes to the Chief of Staff and to the owner's conversation.
   - A group skipped for a **transient** reason (a conversation not yet observed, or a member not yet acknowledging) becomes a commitment that retries it under the run while its lifetime lasts, at most 3 retries per group. A group skipped for a **final** reason (`placement-by-other`, `chief-of-staff-is-root`, `move-ineligible`, `front-door-ineligible`) is not retried. Every group still not final when the lifetime ends goes to the Chief of Staff as "re-create under a new approval, or leave".

### 2.7 Live proof before the owner's run

The whole flow runs first on a throwaway pool of five test identities, with a test phone and a synthetic plan the same size as the real one. That means 21 groups, and the hold stays set through genesis. The proof covers:

- a Face ID approval through the real paired app;
- refusal of a PIN session, a PIN-approved phone, a computer device and the chat code, each leaving no publication and no recorded intent;
- re-creation of every group, with commit proof from all five.

The owner is asked only after this passes.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Genesis hold: refuse unless a verified approval matches the manifest, creator and members; refuse if config is unreadable | invariant; basis: irreversible-consequence; evidence: genesis creates a new owner key and root of trust, and a PIN session is available to the agent, so only a stored phone signature proves the owner acted | Chief of Staff 83d80c59, quoted in section 1. Fail-closed on the config marker. |
| Approver: a phone, approvedVia in {owner-phone, telegram-dm}, acceptance rooted in a phone, device carrier only, signature stored and re-verified | invariant; basis: irreversible-consequence; evidence: as above. A computer's biometry is client-declared (AccountPathService.ts:627), and owner-agent or dashboard-pin approvals are agent-reachable | Allowlist, not denylist. |
| Plan shape and full-visibility preview | invariant; basis: enumerable-domain; evidence: the four-event shape in section 1, the closed change kinds (`parseGraphOwnerChange`), and the app's 40 by 400 display limit (TrustApprovalData.swift:57-63) | The owner must see everything he signs. |
| Each replayed change is exactly the next manifest step | invariant; basis: irreversible-consequence; evidence: an owner change becomes signed history on every machine | Stops the approval being used for anything else. |
| A placement head written by someone other than the owner is never overwritten | invariant; basis: irreversible-consequence; evidence: in a fresh publication such a head is the machine's own delegation placing the conversation, and overwriting it would replace a placement the owner did not sign | The group is skipped and tracked. |
| Re-observation and per-step commit waits | judgment-candidate | Floor: backoff from 5 s to 60 s, never unbounded. Each wait may continue while progress is observed (more conversations observed, or more members acknowledging), up to the approval's close. With no progress for 30 minutes, the group is skipped and tracked. Arbiter: the agent, through the retry commitment. Default: skip, never guess. |
| Creator must hold the lease, with empty graph state | invariant; basis: irreversible-consequence; evidence: createPublication runs only on the holder and refuses non-empty state (ConversationGraphDefault.ts:257, :262) | The lease is kept by restarting the creator while the others stay stopped (2.5 step 6). If it is still lost, the journaled steps are undone before genesis. |
| Start margin for a group's create, and continuation for half-made groups | invariant; basis: irreversible-consequence; evidence: a created group becomes signed history on every machine, so starting one that cannot finish leaves a stray group in the owner's tree | A continuation names existing ids and remaining steps only, and is approved like the first request. |
| Cutover at genesis: before it, undo; after it, resume forward | invariant; basis: irreversible-consequence; evidence: after genesis ordinary owner changes may exist in the fresh publication, and an automatic rollback would discard them | A rollback after genesis is the Chief of Staff's decision. |
| Groups in flight at once (4) and retries per transient skip (3) | judgment-candidate | Floor: at most 4 in flight and 3 retries, so the run's load and self-action stay bounded. Arbiter: the agent, which may lower either one when the creator is busy (load assessment). Default: report the remainder to the Chief of Staff. |

## Fixed limits

- **Run lifetime:** the trust card's per-kind lifetime, counted from the approval. Set to 1 day, and shown on the card ("Answer by …"). Basis: external-constraint; evidence: every app approval already carries the trust journey's card expiry, and this kind uses that mechanism. The day is the owner's window to act after seeing the card, and it bounds how long a signed manifest can still execute against a fleet that may have changed.
- **Waits, in-flight groups and retries:** judgment-candidates, classified above.

## Multi-machine posture

- **Plan building and old-title decryption:** M5 only, because the old bundles are sealed to its identity key.
  machine-local-justification: physical-credential-locality impossible-because="the-old-bundles-are-sealed-to-the-M5-identity-encryption-key-which-never-leaves-that-disk" permanence=permanent
- **The plan:** carried sealed to the lease holder before the proposal (2.5 step 3).
- **The approval record:** in the lease holder's trust journey store. The creator is that same holder, and the lease is kept on it through set-aside (2.5 step 6).
- **The hold:** a config marker plus a file on every machine. Set by preparation, lifted by close or rollback.
- **The fresh publication:** replicates through the graph's own replication.

## Frontloaded Decisions

- The three decisions and the hard rule, quoted in section 1.
- Old folders and secrets are set aside, never deleted. Each machine's identity stays unchanged until close, so the sealed exports stay openable for a later rollback.
- The attestation limit in 2.3 rule 2c is accepted for this one-time recovery. Chief of Staff 3bdbfd30: "Accept the limit for this one-time recovery and write it in the spec as a known limit. It adds no exposure beyond the trust we already place in paired devices, and the hold plus the exact-plan binding block every ordinary path." App Attest is its own future item, owned by Identity.
- The creator is the lease holder at proposal time. It keeps the lease by starting alone while the others stay stopped (2.5 step 6).
- Skipped groups become tracked commitments, and the Chief of Staff decides any that remain after the approval closes.
- A preview that would be cut is never split or truncated; it goes to the Chief of Staff.
- A group left half-made is finished by a continuation request, never re-created.

## Open questions

*(none)*

## Tests

**Unit**

- plan builder shapes, and the preview limits (too many lines; one title too long, tested separately);
- manifest hashing over entries, creator and member names;
- approver rules: phone kind, the approvedVia allowlist, acceptance rooted in a phone (a computer-rooted chain and a `local-override` link are refused), device carrier only;
- the hold predicate: neither present; file only (every call refused, an approved one too); marker present with a matching approval (admitted); marker with no approval or a mismatch (refused); config unreadable (refused);
- lifetime counted from the approval; expiry before and after genesis; the start margin; a continuation manifest accepted only for this run's own groups;
- the exact-step check, placement-by-other, the transient/final split, the in-flight and retry bounds.

**Integration** (real routers)

- delivery to a device only;
- approval with a real presence signature, stored and re-verified;
- refusals, each with no publication created and no intent recorded:
  - a PIN session;
  - a PIN-approved phone;
  - an owner-agent-approved phone;
  - a computer device, including one that declares itself a phone, refused through a recorded computer acceptance or an `at-computer` or `local-override` link in its chain (the server cannot see the physical device type);
  - a phone whose acceptance chain is rooted in a computer;
  - the chat code;
- with the file only, a dashboard visit and a forwarded `admit` both refuse genesis; with the marker and a matching approval, the run's genesis is admitted while an ordinary dashboard visit is still refused;
- the one-shot plan route: refuses an unknown machine, a revoked one, a second plan and an oversized body; accepts the M5's sealed plan, which unseals and hashes;
- set-aside order, with the real lifeline supervisor running: the stopped machines stay down while the stay-down marker is present, the creator keeps the lease, and an expired marker lets the supervisor restart;
- full run: re-creates three groups;
- crash between genesis and its record: adopted by its `{runId, manifestHash}`, no second genesis; a publication without them is not adopted;
- crash after a create: no duplicate;
- expiry between recording and promotion: the recorded intent still commits, and no new intent is recorded;
- a non-manifest change is refused;
- the M5 source changing between preview and set-aside: refused, undone, fresh preview;
- a crash between a secret's export and its removal, then resume and undo: both reach a consistent state;
- **(named, reviewer to check)** an owner edit landing during plan building: entries and `sourceHash` come from one capture, and the stopped-server recheck catches the edit;
- **(named, reviewer to check)** stay-down expiry with a paused preparation worker that later resumes: its mutations are refused by the fencing token, and the restart decision is persisted before the server starts;
- a continuation preview showing chat and topic for every remaining step;
- stay-down marker expiry during a folder move: the lifeline reconciles before starting the server;
- a dashboard move between the placement commit and the main-conversation commit: the group is reported as partly made;
- a continuation preview and its logical step ids;
- a title changed after approval: the hash mismatch is refused;
- a transiently skipped group is retried under the run; a finally skipped one is not;
- decline before set-aside: the hold is lifted everywhere and `prep.json` cleared;
- cancellation after set-aside but before genesis: the journaled steps are undone exactly.

**E2E**

- The real CLI boots with the hold file set, and Conversations answers `graph-genesis-held`.
- The new trust kind is listed through the real route.

**Live proof:** section 2.7.

## Rollout and rollback

**Rollout:** the code ships inert. Without the marker or hold file and an approval, nothing changes, apart from the new trust kind, the new internal route and the shared submit function.

**Undo before genesis** (decline, expiry, lease lost, or a failure during set-aside): reverse exactly the journaled steps in `prep.json`, including lifting the hold file and clearing the marker on every machine, and close the approval, so a later run with a new `runId` cannot reuse it.

**Rollback after genesis** is the Chief of Staff's decision, never automatic. When decided:

1. set the hold on every machine;
2. stop each server;
3. set aside the fresh folders and secrets;
4. restore the kept old ones and the recorded prior config values;
5. mark the approval closed;
6. start each server.

**Rollback of the code:** revert the commit.

## Maturation plan

- **test-agent-live:** section 2.7, on five test identities with a test phone.
- **dev-agent-live:** the owner's one real run on this agent, after 2.7.
- **fleet:** off by default behind `multiMachine.conversationGraph.ownerRecreateEnabled` (false on the fleet, true on this development agent). The switch gates the trust kind, the plan route and the run. The hold predicate in `createPublication` applies whatever the switch is set to. Turning it on for the fleet is a later reviewed change, after the graduation criterion holds.
- **graduation criterion:** the real run brings every group to a final state, and the owner sees the re-created groups on his phone. No refusal fires wrongly (a correct approval refused) and none is missed (an agent-reachable path admitted) across the live proof and the real run.
- **dark-window:** the fleet stays off until the graduation criterion holds. If it has not held within 30 days of the release, the reason and a new date are recorded on CMT-101.
- **ladder:** multiMachine.conversationGraph.ownerRecreateEnabled

## Out of scope

- Recovering the old publication (spec graph-peer-url-allowlist, section 4).
- Gating the dashboard owner-change route (decision 2, quoted in section 1).
- App Attest, which would prove a key is on a physical phone: its own item, given to Identity by the Chief of Staff (3bdbfd30).
