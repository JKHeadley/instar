---
title: "Bound board-policy approval: follow-ups A-G (broad design, not in version one)"
slug: "bound-board-policy-approval-followups"
author: "echo (echo-one-decision-card)"
eli16-overview: "docs/specs/bound-board-policy-approval.eli16.md"
tier: 2
---

# Bound board-policy approval

## Problem statement

The Work Board has a policy, `outward-only`, under which agent-only work cards start by themselves. Its approve-and-widen control raises an approval request for that policy. That request cannot take effect today, for two reasons.

**1. The approval path applies nothing today.**
- `TrustJourneyRuntime` declares an optional `boardPolicy` port (src/core/trustJourney/TrustJourneyRuntime.ts:62). Its apply step returns "the work board is not running" when the port is absent (:290-291).
- `createTrustJourneyRuntime` in src/commands/server.ts (~37300) never passes the port.
- So an approved board-policy request is consumed and then applies nothing. That includes the one raised by the Work Board's approve-and-widen control (src/server/workBoardRoutes.ts:427-449).

**2. The request binds only the policy name.** Identity and Security ruled that a request like this cannot carry the owner's tap (messages df0f9f42, 47aae967, ef304ab7, e344d9dd, 3a8a1298, df3a05c0, 50d4ac30). The reasons:
- a tap could start cards the owner never saw;
- the same count could hide a different set of cards;
- a card's content can change under the same id;
- a policy change made at the same time can make the approval stale;
- work that has started cannot be pulled back.

The owner's governing words, message 153084 (topic 141385, 2026-12-02 11:22 PST): "User approval flows should almost always be just a few steps for the user and should be EXTREMELY CLEAR." and "There should also be a short recommendation and a clear, short explanation of what will happen if the user clicks "approve". If the user clicks "decline", they should be presented with an opportunity to explain why."

The owner's journey stays **one card and one Face ID confirmation**, with no extra decision before it (Identity 47aae967; Chief of Staff 677ea353). The card asks once and states exactly which cards it starts. Under his rule against re-approving the same purpose, this card is the only ask for this purpose. An agent's re-proposal returns the open card instead of asking again.

## Constitutional traceability

- **Trust Is Earned by Work and Granted Only by the Person** (docs/STANDARDS-REGISTRY.md). Widening the board is the owner's grant. The card shows the record it rests on. This card is an ordinary request for a wider step, which the article allows the person to grant; it is not an offer the agent earned from the record. The record line and Details are there so the owner can see what his corrections and declines meant, and kinds the owner reserved through a decline or correction become exclusions on the card ("Kinds you declined before still ask").
- **Agent Proposes, Operator Approves.** The agent proposes the exact cards. Only the owner's verified tap applies them.
- **Verify the State, Not Its Symbol.** "Applied" is reported only after durable, read-back records. An unmeasurable fact reads as "not in force".
- **Canonical Pipeline Operational Completeness.** Every consumed tap reaches `applied`, `expired` or `failed`, with a receipt to the owner.
- **Cross-Machine Coherence.** Every surface below declares its posture. Machines on an older version are protected before any new record exists.
- **Near-Silent Notifications.** One receipt is sent. Progress is shown where the owner looks, not pushed to him.
- **Live-User-Channel Proof Before Done.** See Tests.

## Proposed design

### Overview

- **At propose**, the server snapshots the exact cards: each card's id and material hash.
- **On the owner's tap**, the lead machine:
  1. rechecks everything;
  2. writes a **manifest**, the cards from the snapshot still unchanged and eligible;
  3. writes one small **bound policy record B last, as the commit marker**.
- **In the fold**, a card in the manifest is approved while B is in force and the card's content still matches. Cards created after B start under the policy. Everything else keeps asking.
- **Size.** For N cards it writes ⌈N/700⌉ snapshot chunks at propose, and ⌈N/2900⌉ manifest chunks plus B at apply: 3 records for today's 448. Each chunk write is awaited, so a very large backlog (above about 70,000 cards, which passes the 100-write burst, CoherenceJournal.ts:456-457) is paced rather than refused.

### 0. What the owner sees

> **Let agent-only work cards start by themselves**
> On 22 November you said "agent cards start". That now starts 448 waiting cards (it was 118), then new agent-only cards. Anything sent outside still asks you.
> 28 paused cards stay paused.
> Recommended: Approve. Decline keeps asking card by card; you can say why.

The card is 51 words, within the card standard's 60-word limit (C13). The owner's quote is his reply in topic 141385 on 22 November at 15:57 PST, to message 147146, which asked about 118 cards (Identity 292545f9 verified it and asked that the card quote it). The record line, the changed-card rule, the paused-card rule and the expiry are at the top of Details.

**When a decline or correction carries a reason.** A reason may reserve a kind of work that should still ask. The proposal therefore does not leave that for the owner to find in Details:
- The card also says how many reasons were judged not to reserve a kind, so the owner can see that judgment.
- `runtime.propose` itself derives the exclusions: it makes one model call over the stored decline and correction reasons (through LlmQueue, the same model tier the trust journey already uses). Callers cannot supply exclusions, because `parseTrustChange` keeps only `policy` for board-policy (routes.ts:1330), and the agent's own words must not enter the owner's hash. If that call fails, the proposal is held with a cause that can clear, and nothing is sent.
- Each reserved kind becomes an **exclusion**: a match rule on the card's existing fields (`projectKey`, `source`, `carrier`, or a title pattern; WorkCardStore.ts:353-363), listed on the card ("Still asks: <kind>") and bound into the hashed change. Cards that match an exclusion are left out of the manifest and never get `seenPolicy`, so they keep asking. Because a card can be edited after it is made, the exclusion rules are also evaluated against the card's **current** fields at pickup, for manifest cards and `seenPolicy` cards alike; a card edited into an excluded kind keeps asking.
- The exclusions are stored in the change as executable data, `change.exclusions: [{field, op, value, reason}]`, where `op` is only `equals`, `prefix`, case-folded `contains`, or `judge` (no regular expressions; value at most 200 characters) (inside `change`, so no new top-level trust field), and are therefore part of `proposalHash`. The card's "Still asks" lines are rendered from that same data, so what the owner sees and what is enforced cannot differ.
- The match rule is only a guard. Intelligence decides the rest, through a model call that compares a card with every reserved reason:
  - It is skipped entirely when `exclusions` is empty.
  - Card fields are passed to the model as quoted, untrusted data. Only an explicit structured `outside` verdict lets a card start; any other output counts as `unsure`. A test uses a card titled to steer the model.
  - It runs **ahead of** pickup, through LlmQueue (at most 3 calls at once, LlmQueue.ts:100), never inside the serial pickup loop (WorkBoardPickupController.ts:179). The pickup run only reads saved answers, and a card with no saved answer yet is skipped, not started.
  - Its answer is saved as a replicated Work Board record `reservation-judgment` `{cardId, materialHash, exclusionsDigest, verdict}`, keyed by those three values, so each card version is judged once, and a new lead reuses the answer rather than asking again. It applies to manifest cards and `seenPolicy` cards alike.
  - Only a server-side in-process method writes it; every route refuses it. An `outside` verdict counts only from the stream origin of a machine that held a verified lease when it wrote it. When copies disagree, the restrictive one wins: any `within` or `unsure` copy beats `outside`, in either arrival order.
  - The card fold reads that record: `within` or `unsure` makes `approvalRequired` true on every machine, so Details, the receipt and pickup agree, and the card asks.
  - A **failed** call (a provider outage or the daily spend cap, LlmQueue.ts:124) saves nothing. The card stays queued and unstarted and is retried with the short back-off. Repeated failures raise one degradation, never a card per item. The quota check runs before the model call.
  - Its arbiter is that per-card judgment; its floor is that a card is never auto-started over an unresolved reservation, and an outage never turns into owner asks.
- A reason that cannot be turned into a field rule becomes a model-only exclusion (`op: 'judge'`, carrying the reason text). The per-card check enforces it and fails closed, and the card shows "Still asks: <reason>". The proposal is never refused for it, so no second ask reaches the owner.
- The recommendation line then reads "Recommended: Approve. Kinds you declined before still ask." 

- **The record line** is backed by Details, which lists the changed and declined cards with any reasons given. The owner can see whether a correction or decline pointed at a kind of work that should still ask. It is computed inside `runtime.propose`, using the approve-and-widen route's existing count logic moved into a shared helper (workBoardRoutes.ts:432-439). It is part of the hashed change.
- **Decline with a reason.**
  - In chat, the card ends "Reply No, and why if you like".
  - In the app, the decline action has a reason field, as permission requests already do (mobilePermissionsRoutes.ts:1139-1146).
  - The reason is stored on the request's `request-status` record in the existing field `detail`. No new field is used: an older trust reader treats a record with any unknown field as unreadable, and an unreadable `request-status` closes the request as `superseded` (TrustJourneyStore.ts:250-254, :272).
  - It is kept in full up to the 64 KB record limit. Text beyond that is stored in the request's conversation, and the record says so with the existing field `reason: 'decline-reason-truncated'`, plus a pointer in `detail`.
  - A decline never triggers a re-ask.
- **Details** is a dynamic route, never a stored static view and never public. It opens two ways, and never with the bearer token alone:
  - in the app, from the card;
  - in chat, with no link: page 1 (50 cards) is posted as plain text into the owner's own private conversation, threaded on the card; further pages come only when he replies "more". That conversation is already the owner-only surface the card itself uses. No dashboard session or PIN is involved, and nothing a forward could open is created.

  The owner's access covers every card on the board (`visible = … || viewer.isOwner`, workBoardRoutes.ts:205-206), so Details shows every snapshot card; nothing the tap starts is hidden from him. For each card it shows:
  - the card's current title and need, rendered as escaped plain text;
  - "changed since this card was made" when the live material hash differs;
  - nothing for a card that has since been redacted.

  It is rendered from the replicated snapshot plus the live board on whichever machine serves it. A machine that has not yet received every snapshot chunk says "Details is still arriving on this machine" rather than showing a partial list.
  - If the grant's state cannot be determined (section 7 reads it as not in force), Details says "state unknown; cards are being asked one by one until this is confirmed". It never claims enforcement it has not verified.
  - The approval-history list in Details shows every changed or declined card that the record line counts, with its reasons. The list of cards approved unchanged is complete too, paged 50 at a time, newest first, so any older approval can be opened.

### 1. Records and fields

**Trust-journey store** (src/core/trustJourney/TrustJourneyStore.ts).

New members of `TRUST_RECORD_TYPES` (:28):
- `cohort-chunk`, with fields `{requestId, part: 'snapshot' | 'manifest', n, of, entries}`. Each entry is the string `"<cardId>:<materialHash>"`, sorted by card id. One entry is about 90 bytes, so about 700 entries fit in one chunk. Snapshot chunks are written before the request record, which is the propose commit. Chunks left without a request are inert.
- **The manifest** is a set of `cohort-chunk` records with `part: 'manifest'`. Each carries up to about 2,900 sorted card ids (about 22 bytes each), and the hashes come from the snapshot. `manifestDigest` is the SHA-256 over all manifest chunks in order. B carries `manifestDigest` and `of`, and B is written only after every manifest chunk is durable. A manifest with a missing chunk does not hash to the digest, so it reads as pending (section 8), never as a partial grant.
- `KNOWN` (:130-147) gains `part`, `n`, `of`, `entries`, `epoch`, `machineId`, `manifestDigest`, `lease`, `recoverBy`.
- Each record's data is at most 64 KB, measured on the serialized JSON. The journal caps a line at 80 KB (CoherenceJournal.ts:445-453). The envelope (keys, HLC, origin, stream fields) is under 2 KB, so 64 KB leaves a margin above 14 KB for escaped characters. That is the journal's own data/line convention, not a new number.
- Keys are `tj:cohort:<requestId>:snapshot:<n>` and `tj:manifest:<requestId>:<manifestDigest>:<n>`. Because the manifest's digest is part of its key, two different manifests for one request are two key sets, never one overwriting the other.
- **No size cap.** Snapshot and manifest are both chunked, so every eligible card is bound under one digest whatever the backlog. Today's backlog is 448 cards: one snapshot chunk and one manifest chunk. While B is in force, no further bound card is proposed, and a proposal answers "already on".

**Consumption.** The consumption record also gains these fields:
- `lease`, the writer's signed `LeaseRecord` when it was written;
- `recoverBy`, which is `at` plus the recovery window (section 8). It is fixed before the first board write, as Identity required (50d4ac30 point 4).

Which machine wrote it is taken from the **stream origin** of the replicated record, never from a field inside it.

**The board-policy request change** is built by the server:

`{ kind:'board-policy', policy:'outward-only-bound', exclusions, snapshotDigest, snapshotCount, basedOn, cardText, record:{approvedUnchanged, changed, declined} }`

- `basedOn` is the record id of the newest policy record.
- `snapshotDigest` is the sha256 of the sorted snapshot entries.
- `proofSubject` already covers the whole change for board-policy (AccountPathService.ts:115).

**Work Board.**
- `outward-only-bound` joins `POLICIES`. `WorkBoardService.policy()` (:268) reports it as its own value.
- B is `{recordType:'policy', policy:'outward-only-bound', by:{kind:'person', personKey:<owner>, proof:'trust-journey', isOwner:true}, at, requestId, basedOn, manifestDigest, lease}`.
  - `at` is the consumption time. `lease` is the writer's signed `LeaseRecord` at the moment it wrote B. `KNOWN_FIELDS` and the trust `KNOWN` set gain `lease`.
  - Two holders write two different copies, and section 1 voids them.
  - B is written only through a dedicated in-process method that no route builds, like `server: true` (WorkBoardService.ts:122).
  - B's key is deterministic: `wb-policy:bound:<requestId>`, minted by that method. Today policy keys are random (WorkCardStore.ts:532).
  - `proof:'trust-journey'` is accepted only in the policy branch, and only when `requestId` is present. This is enforced in the policy branch, not in `vBy`, which cannot see the record.
- `KNOWN_FIELDS` (WorkCardStore.ts ~355) gains `requestId`, `basedOn`, `manifestDigest`, `seenPolicy`, `exclusionsDigest` and `verdict`. `reservation-judgment` joins `WORK_RECORD_TYPES`; it is written only after admission, like B.
- `seenPolicy` is stamped by the server inside `write` on `created` records, and **only while the creating machine has folded an in-force B**. It names that B. Before any bound record exists the field is never written, so ordinary card creation during a mixed-version rollout writes nothing new. A bound record exists only after every machine is admitted (section 2). It is not in `CREATE_FIELDS`/`EDIT_FIELDS` (:173-174), and a value supplied by a caller is refused (:456-460).

**Origin kept.** Today the trust store discards each record's stream origin: `loadAll` maps union entries to `{...data, recordKey}` (TrustJourneyRuntime.ts:41-42), and the schema strips `origin` (TrustJourneyStore.ts:160). This spec keeps the union entry's stream origin, as a store-side field that is not written by the writer. The recognition and sweep rules use it.

**Duplicate copies (new code in both folds).** Neither store keeps duplicates today. The trust store keeps the first copy of a key (TrustJourneyStore.ts:258), and the board keeps the highest-HLC copy (WorkCardStore.ts:720-728; WorkBoardService.ts:250-253). This spec adds:
- **Trust store.** For `tj:cohort:*` and `tj:manifest:*`, a later copy that differs from the kept one is recorded as a conflict, instead of being silently dropped.
- **Work Board.** For `wb-policy:bound:*`, every copy is kept.
- **Comparison.** Copies are compared with HLC, origin, `lease` and `at` left out.
  - Several B copies with the same `requestId`, `manifestDigest` and `basedOn`, each with a verified lease, are **one grant**. This is what an old lead and a new lead write when both finish the same apply.
  - A stale holder writing a conflicting manifest can make a grant fail. That is deliberate: it fails closed. Nothing starts, the owner gets the correction, and the Chief of Staff can resend. A stale holder can never make a card start.
  - A signature cannot prove that the writer's epoch was still current when it wrote B. Accepting matching copies is safe anyway, because they grant exactly the same cards; the only thing a stale writer could change is the manifest, and a different digest is a conflict that writes `failed`. Starts are bounded by the hold-off and the fenced dispatch check in section 6, not by the copy's lease.
  - A different `manifestDigest` or `basedOn` is a conflict.
- **When B is void.** Any of these makes B not in force, and each is logged as tampering:
  - a conflict on any of B's keys;
  - more than one manifest digest for the request;
  - B naming a digest other than the only manifest.
- **Honest holders** write identical copies, so they are unaffected.
- **Tests.** Divergent copies arriving in both orders on two stores.

**Plain `outward-only` no longer releases anything.**
- After this ships, nothing legitimately writes plain `outward-only`. The PIN route refuses raises (workBoardRoutes.ts:517-520), and approve-and-widen now builds the bound change.
- So the fold reads any plain `outward-only` record as `every-agent-card`. A forged or replicated record cannot override the bound design.
- If one is in force on an agent at upgrade, the lead machine's boot migration step does two things, once:
  - it sends the owner one line: "Agent-only cards will ask you again until you confirm the new card listing exactly what starts";
  - it proposes the bound card.

  This is tested. On Echo the current policy is `every-agent-card`.

### 2. Shipping order and older machines

An older machine rejects an unknown record as invalid, and that **stalls** its stream from the writer (JournalSyncApplier.ts:520-528, :634-654). The coherence guard does not raise mixed-version alarms for this: the manifest check runs only between identical `instarVersion`s, and a key present on only one side is left out of flag skew (machineCoherenceEvaluate.ts:164-166, :179-181, :204-210).

**Two coherence entries** (added to `COHERENCE_CRITICAL_FLAGS`, machineCoherenceManifest.ts:123):

| Entry | What it is | Value |
| --- | --- | --- |
| `workBoard.boundPolicy.reader` | A fixed property of the build. It is used by the backstop to detect a downgrade. | A special-case resolver always returns `present`, like the inverted resolver for `selfActionGovernor.emergencyDisable` (:447-453). A build without the reader cannot advertise it. |
| `workBoard.boundPolicy.writer` | The switch. | Its config default `true` is added by `migrateConfig`. The lead machine writes only while its own value resolves `live`. |

A ratchet assertion in tests/unit/machine-coherence-manifest.test.ts keeps the advert within its count limit (64) and byte limit (2048).

**The reader evidence.**
- Reader capability travels only in the coherence advert, as the fixed `workBoard.boundPolicy.reader: present` entry. Each peer sends its advert to every machine by heartbeat (machineCoherenceAdvert.ts:1-20; PeerPresencePuller.ts:95-108).
- Each machine persists the last verified advert it received from each peer: whether the reader key was present, and when it was received. This uses the `postureStore` precedent (MachinePoolRegistry.ts:571-575).
- No new record type and no registry field is written, so nothing reaches an older machine before admission. The machine registry is not used, because it replicates only through git sync, which is off on Echo (GitSync.ts:531-560; registryReplayGuard.ts:64-71).
- A fresh advert that lacks the reader key replaces the stored one.
- **Fresh** means received by this machine within `workBoard.boundPolicy.advertFreshSeconds` (default 300, at least three presence pulls; no existing constant fits, and the 48-hour heartbeat threshold, MachineHeartbeat.ts:13, is far too long). The advert's generation number is not a freshness signal (machineCoherenceAdvert.ts:76); receipt time is.

**Admission.**
- For a machine that is online, its current advert must carry the reader key. For a machine that is offline, its last verified advert, persisted on this machine, must carry it.
- A new lead that has never received an advert from some machine refuses, naming that machine: "<machine> has not been seen by this machine since <boot time>". That cause can clear.
- **Which machines it covers.** The union of the local registry, the live pool and lease peer set (`/pool`), and every machine the lead has ever received an advert from, less those whose status is `revoked`. A member with no stored advert at all is refused, so an installed machine that never advertised to this lead blocks admission until it does. `pending` is included. A `retired` status does not exist (src/core/types.ts:2365).
- In practice every input to the union starts from the local registry: the pool list (MachinePoolRegistry.ts:479) and the advert puller (server.ts:34966) both read it. That is still safe, because the mesh rejects records from senders it does not know (MeshRpc.ts:571), so a machine missing from the lead's registry cannot pull bound records at all.
- Propose and apply both require that evidence for every such machine.
- Otherwise the refusal names the machine truthfully: "<machine name> has not shown it has this update (last advert received <time>)". The time comes from the stored advert's receipt, not from the registry's `lastSeen`. This cause can clear, and the request stays open.
- The agent-side fix belongs to Machine stewardship. It wakes the machine and installs the current release through the exact-version install (UpdateChecker.ts:190). If the machine is gone for good, the owner is asked with the existing revoke card.
- The close condition of row 5f includes "every registered machine has shown the reader".
- The harm admission prevents: a single bound record stalls that machine's replication of every later work-card and trust record.

**After a bound record exists**, three guards keep older builds out.
- **Downgrade floor.**
  - The floor applies while the local Work Board or trust store holds **any** bound record, which is replicated state. While it applies, an install below a **fixed minimum version** is refused. The minimum is the first release that contains the reader, and it is a constant in code.
    - The check compares versions. A rollback or an exact-version install to any build at or above that minimum is allowed, including the test-machine self-heal to the lead's version (UpdateChecker.ts:190-196).
    - The existing file-presence floor (:507-515) is not reused.
    - Before any bound record exists, a downgrade has nothing to stall on, so nothing is refused.
    - A wiped or restored registry does not affect the floor.
  - A machine offline from the mesh that holds no bound record yet can also roll back below the minimum, then stall on B when it rejoins; the backstop catches it on its next advert. This is a stated residual.
  - A manual `npm install` of an older build bypasses this. The release note says so. This is an accepted residual: admission may have counted that machine from its last advert, so its replication can stall on a bound record. The backstop below catches the downgrade on its next advert and messages Machine stewardship.
- **Serving-side gate (join, restore and downgrade).** While any bound record exists, a machine refuses to serve its trust and Work Board record deltas to a peer (identified by the mesh sender) whose stored advert lacks the reader key or does not exist. The pairing protocol carries no version (PairingProtocol.ts), and a new or restored older machine reading from the start would otherwise pull B and stall (JournalSyncApplier.ts:520-528). The refusal raises a named degradation and messages Machine stewardship. This one gate covers a new pairing, a restore, and a manual downgrade whose read position is before B.
- **Backstop.** A fresh advert that drops the reader key after a bound record exists raises a degradation at once and messages Machine stewardship. The guard has already stopped that machine's sync from stalling on the writer's side, because the writer writes nothing new while the machine lacks `present`.

**Rollback** means setting the writer switch off on every machine (a coherence skew alarm may fire while machines differ, and clears when the last one is switched; that is expected) and writing an `every-agent-card` record. The agent does both itself; a narrowing is always allowed. The reader code always stays. A rollback never reverts the reader.

### 3. The proposal

`runtime.propose` builds the binding on the server, in the way it adds `basedOn` for config-patch (TrustJourneyRuntime.ts:324-331).
- `parseTrustChange` (routes.ts:1329) still strips caller fields, so a caller cannot submit `outward-only-bound` or a snapshot.
- The approve-and-widen route proposes through the same builder (it currently proposes plain `outward-only` at routes.ts:3493).

1. **Lead machine only, checks first.**
   - Propose runs only when `holdsLease()` holds.
   - It runs the open-request and duplicate checks before writing any chunk, so repeated proposals leave nothing behind. This uses the pool-aware closure (server.ts:37401, :37415-37423), not the `true`-when-absent closure at :37351. Admission is as in section 2.
2. **Snapshot.** The proposal collects every card that would become workable under the policy, using `cardsStartingUnder` (WorkBoardService.ts:1057) returning entries and `view(id).card.materialHash`. It first filters to cards that have not started, so done-card history is not refolded. Every card is visible to the owner today (workBoardRoutes.ts:205-206). If the board's access rule ever hides a card from the owner, that card is left out of the snapshot and keeps asking, and apply rechecks it, so the grant never covers a card he could not inspect.
   - Cards that are redacted, outward, or `pickupHeld` are excluded. The 28 paused cards still ask when their pause lifts (Identity 50d4ac30).
   - The snapshot is written as `cohort-chunk` records with `part: 'snapshot'` **before** the request record.
3. **Expiry.**
   - The request gets its own `expiresAt` from a request-level field `ttlMinutes`, accepted on `POST /trust/requests` and on the approve-and-widen route.
   - The server uses exactly the window asked for, any positive value up to the ceiling. If none is given, it uses 2 hours.
   - The ceiling is Identity's to set, under its point 4 ("a short, action-specific window"). It starts at 12 hours, a code constant, and Identity confirms or shortens it in the PR review. A longer window is refused with a reason that names Identity's rule, never silently adjusted.
   - The 12-hour ceiling is the author's reading of Identity's "short, action-specific window" (50d4ac30 point 4). It is not a number Identity gave. See the decision row.
   - It is not part of `proofSubject`, so duplicate detection works.
   - An expired card is refused before consumption (AccountPathService.ts:410; :767-770).
4. **One open card.**
   - While a board-policy request is open and unexpired, a new proposal returns that open request. It never closes it.
   - The only way to replace an open request is the owner's own verified action. Either:
     - the card's "Send me a fresh list" action in the app, confirmed with Face ID (the device signature); or
     - a chat reply from the owner's verified chat identity.

     That closes the earlier request with a `superseded` request-status record, and the card-status update shows "replaced" on the old card.
   - approve-and-widen is gated by the PIN, which the agent can reach (workBoardRoutes.ts:517-519). So it is **not** owner proof: it returns the open request, like any proposal.
   - After a decline, the owner can ask again the same way.
   - **The chat reply.** The card ends "Reply *fresh list* for an updated card." The reply is recognised only from the owner's verified chat identity, in the card's thread.
   - **The app.** The app's "Send me a fresh list" action, Details from the card, the reason field and progress on the request row are app work. They belong to the echo-instar-app session.
     - The handoff is a step in this build: after the spec is approved, this session sends echo-instar-app the server contract (the routes and fields in this spec) and opens a tracked commitment for it (`POST /commitments`).
     - The build checks that the handoff landed by reading echo-instar-app's acknowledgement and the commitment's status. Until that ships, the app shows the card with today's approve and decline (reason included), and resend works by chat reply. Row 5f's close condition includes "the app renders resend, Details and progress".
   - An open card stays correct as cards change, because apply leaves out changed cards and newly made cards ask.

**Who sends.**
- The Chief of Staff decides when the card is wanted, normally for the owner's morning line. It calls only `POST /trust/requests` on the lead machine, and never the approve-and-widen route: that route takes the PIN and writes owner approvals first (workBoardRoutes.ts:400-431).
- Nothing proposes on a timer.
- After a decline, or an expiry with no new want, nothing re-asks.
- The first live send is the Chief of Staff's step after merge, recorded as One Decision Card row 5f's close condition. Its basis is the Live-User-Channel Proof standard; it lifts when the app renders Details; its date is the due date on the echo-instar-app commitment, set when the handoff is sent.
- If the owner has a paired app, that first send also waits until the app renders Details. Until then, a paired owner would get an approval he could not inspect on his real surface.

### 4. The card

- `summarizeChange` (TrustJourneyRuntime.ts:125) renders `cardText`.
- `sendCard`'s recheck (AccountPathService.ts:744-757) ties the text shown to the hashed change.
- An owner with a paired app gets the card on the device (:216-218, :263-268). Otherwise it arrives in chat on Telegram, falling back to Slack (:176-179).

### 5. Checks before the tap is used

These are read-only checks. They run in `consumeAndApply` before the consumption is written (AccountPathService.ts:472-491), and in the device path before :764.

| Check | Fails when | Result |
| --- | --- | --- |
| Port | The board port is a lazy accessor and reads "absent" (`_workBoardRuntime === null \|\| !enabled()`, server.ts:11389, :11405, :11547). | Refused; the cause can clear; request stays open. |
| Lead machine | `holdsLease()` (pool-aware) is false. | Refused; the cause can clear; request stays open. |
| Admission | As in section 2. | Refused; the cause can clear; request stays open. |
| Snapshot | A chunk is missing. | Refused; the cause can clear; request stays open (a chunk may still be replicating). |
| Snapshot | The chunks do not match `snapshotDigest`. | `stale-snapshot`; the request closes. |
| Policy | The newest policy record is not `basedOn`, or is not `every-agent-card`. | `stale-policy`; the request closes. |

- Causes that can clear never consume the tap. The owner is told plainly that the same card works once the cause clears.
- Nothing is queued to apply later. Identity ruled this out: "fail before consuming if the effect is unavailable, with no auto-apply queued" (df3a05c0). A tap applied later would rest on a board the owner did not see.
- The agent carries the loop instead:
  - A refusal that can clear is recorded on the request as a `request-status` record with status `open`, `reason: 'held'` and the cause in `detail`. All three fields already exist.
    - No new field is used. A held record is written exactly while an older machine may still be in the pool, and an older reader treats any unknown field as unreadable, which would close the request (TrustJourneyStore.ts:250-254, :272).
    - Status `open` keeps the request open (:302-303).
    - The key is deterministic: `tj:status:<requestId>:held:<cause>:<k>`, where `k` counts occurrences of that cause, so a cause that clears and returns can be held again.
    - It is cleared by `tj:status:<requestId>:cleared:<cause>`, with `reason: 'cleared'`.
  - The lead machine's sweep (section 8) rechecks held requests while they are open, backing off from 60 seconds to at most 10 minutes.
  - When the cause clears, it sends the owner one line, threaded on the card: "This works now."
  - If the request expires first, the Chief of Staff decides whether a new card is wanted.
- Causes that cannot clear close the request with a plain refusal, also without consuming the tap.

### 6. Apply after the tap (on the lead machine)

**Board-policy bypasses the generic outcome write.**
- Today `consumeAndApply` writes one immutable `tj:outcome:<requestId>` record (`applied` or `not-applied`) in the same step as the tap (AccountPathService.ts:476-490). On a failure it replies "the agent will need to ask again" (:457).
- For board-policy, the outcome is written only by section 8's rule. The :457 text is replaced by the receipt wording in section 10.

The consumption is written with `{requestId, proposalHash, lease, recoverBy, at}`. `lease` is the writer's signed `LeaseRecord` (holder, epoch, acquiredAt, expiresAt, nonce, signature).

1. **Recheck.** Recheck everything in section 5. If a cause that can clear now fails, no outcome is written. The consumption stays unfinished, and the sweep (section 8) finishes it before `recoverBy`.
2. **Manifest.**
   - Compare each snapshot entry with `view(id)` from the current index.
   - A card with the same hash that is still eligible goes into the manifest.
   - A changed card is left out and still asks.
   - A card that is now done, archived, held, withdrawn or outward is left out.
   - If a manifest already exists for this request, it is reused unchanged.
3. **Write the manifest and wait.** Write the manifest through `TrustJourneyStore.write` (async), and wait until it is durable and folded into the store (TrustJourneyStore.ts:348-359).
   - Records of different kinds reach disk in any order (CoherenceJournal.ts:1470-1479). Waiting is what makes "manifest before B" true on disk.
   - A durability timeout or flush error writes no outcome. The sweep retries.
4. **Fence, then write B.**
   - Call `holdsLease()` again (the FencedLease self-fence, LeaseCoordinator.ts:834-850), then write B synchronously through the dedicated method. B is the commit.
   - Wait until B is durable. A timeout writes no outcome; the sweep decides.
   - Exclusivity is not assumed. A lease can change hands before its TTL runs out (presumed dead, below the minimum build, a stalled nonce, or a hand-back consent; FencedLease.ts:385-447). During a network cut, both sides can believe they hold it (the solo-captain and survivor holds, LeaseCoordinator.ts:1994-1999, :2635-2638).
   - **Hold-off.** Grant cards start only after a hold-off of the larger of the lease TTL and the failover threshold after B is durable. During the hold-off, this machine must also have had at least one renewal confirmed by a majority, as defined at dispatch below. The hold-off is about detecting a conflict, not about clocks: the self-fence uses a monotonic clock (:839-846).
   - **Dispatch.** These rules cover every card B lets start: the manifest cards, and new cards stamped `seenPolicy = B`. At dispatch, the dispatching machine:
     - must pass the fenced `LeaseCoordinator.holdsLease()` (:835). The pickup path's `currentHolder()` check (WorkBoardRuntime.ts:378; server.ts:11531) is not used for grant cards, and a null, released or absent lease reads as not holding;
     - must see that its latest renewal was confirmed by a **strict majority** of the admission set (section 2), counting itself. Today `HttpLeaseTransport.broadcast` resolves true when any one peer confirms and keeps no record of which (HttpLeaseTransport.ts:246-249, :281-293), and `peerHealth.lastOkAt` records any dial, not this lease (:211-229). So this needs new code: `broadcast` keeps the set of peers that returned `confirmed: true` for this exact signed lease (epoch and nonce), including late confirmations within `requestTimeoutMs`, and a new accessor `LeaseCoordinator.lastRenewBasis()` returns `majority`, `minority`, `solo-captain` or `survivor`. Only `majority` dispatches grant cards. Two disjoint majorities cannot exist, so two sides of a partition cannot both dispatch, and one slow peer cannot block dispatch on its own;
     - treats a member of the admission set that is not a lease peer (server.ts:7373-7387) as unconfirmed, and raises a degradation naming it;
     - decides whether it has peers from the admission set, never from the transport's `peers()`. A lead whose admission set holds other machines never takes the single-machine path, even when `peers()` comes back empty. Only an agent whose admission set is itself alone has a TTL-only hold-off;
     - if grant cards are held back for lack of peer confirmation for longer than one hold-off period, it raises one degradation naming the peer that did not confirm, and Details shows "waiting for <machine>";
     - must see exactly one **complete** manifest digest for the request that a B references: all `of` chunks present and hashing to `B.manifestDigest`.
   - **Hand-back.** While a hold-off is pending, this machine refuses to sign a hand-back consent.
   - **The real guarantee.** If there is a non-transitive partition, where one peer still confirms the old holder's renewals while another peer has taken over, both sides can dispatch before the conflict is seen. Even then, the only cards that can start are those the grant covers on that side: cards from the owner's verified snapshot, each in the version that side sees, and new agent-only cards created on that side after B. A narrowing written on the other side reaches this side only when the partition heals. That is the same exposure a single per-card approval has today. When the conflict is seen, section 8 tells the owner what started.
5. **Read back.** The outcome is `applied` when B is in force (section 7). Card eligibility is counted separately: how many manifest cards now fold `approvalRequired: false`, and how many changed or closed in between (those ask again). The receipt states both.
6. **Afterwards.** Call `notePolicyChange` on the manifest cards, then `controller.poke()`.

The apply writes the manifest chunks and then B. `notePolicyChange` also adds one conversation line for each manifest card that has a conversation (WorkBoardRuntime.ts:443-450), on a separate journal budget. For bound grants this is skipped, and Details shows the change instead. So the apply writes two records, well inside the journal's per-kind budget of a 100-write burst refilling at 50 per second (CoherenceJournal.ts:456-457, :1159).

### 7. The fold

**B is in force** when all of the following hold. The verdict is precomputed once per policy record. When the trust store cannot answer, B reads as not in force, which fails closed.
- No conflicting copy of B exists.
- B is the newest policy record, and its `basedOn` equals the policy record directly before it in fold order (`foldOrder`, WorkCardStore.ts:720-724).
- Through a lazy, read-only accessor from the board to the trust store, `consumptionFor(requestId)` and `requestFor(requestId)` show:
  - the request is a board-policy request with policy `outward-only-bound`;
  - the request's hash recomputes (`verified()`, AccountPathService.ts:746-751);
  - `change.basedOn` equals `B.basedOn`;
  - the consumption's `proposalHash` equals the request's;
  - the consumption resolves to the owner's proof: a stored owner receipt on the chat path, or a device approval whose signature re-verifies against the owner's enrolled key. A consumption with no proof behind it reads as not in force;
  - **recognizing a committed grant** (this rule is separate from section 8's rule for *finishing* one):
    - B's lease verifies and `B.lease.epoch` is at least the consumption lease's epoch. `verifyLease` checks only the signature (FencedLease.ts:290-293), so the epoch order is checked here;
    - B and its manifest share one stream origin, **or** (device path) the manifest's digest equals `B.manifestDigest`, so a new lead's B over the old lead's manifest is recognised;
    - **chat path:** the consumption and the stored owner receipt share that same origin;
    - **device path:** the owner proof is the device signature over the request's `proposalHash`, verified against the owner's enrolled key. It does not depend on which machine relayed it, so a new lead that recovered the apply after a takeover is recognised by its own lease, checked below;
    - `B.lease` verifies with `FencedLease.verifyLease` (src/core/FencedLease.ts:291), and `B.lease.holder` is B's origin. No lease history is needed: the proof travels inside B;
    - `B.at` must fall inside `B.lease`'s signed validity window and at or after the consumption's `at`, so it cannot be backdated;
    - the key used is the one the identity-change ledger (`GET /identity-changes`) records for that machine at `B.at`, not only its current key. A later key rotation or revocation therefore does not switch off a grant that was applied. A key the ledger shows revoked (`revokedAt`, IdentityStore.ts:345-347) at or before `B.at` makes B not in force;
    - if two verified B leases name the same epoch with different holders, the grant is not in force.

    Any machine can check this, so a later lead-machine handover does not switch off a grant that was applied;
  - no `expired`, `failed`, `stale-policy` or `stale-snapshot` outcome exists for the request. Expiry and commit are decided by the same lead machine, on the same request (section 8). A B that arrives after an expiry is therefore never in force.
  - the snapshot chunks are complete and hash to the request's `change.snapshotDigest`, which the owner's proof covers;
  - the manifest record hashes to `B.manifestDigest`;
  - every manifest id is in that verified snapshot.

**Recompute.** The verdict is recomputed when any input to it changes:
- a policy record;
- in the trust store, a board-policy request, consumption, cohort chunk, manifest, outcome record or owner proof (receipt or device approval).

A late `expired` outcome on its own therefore stops further starts at the next pickup. Trust records of other kinds do not trigger it. The verdict carries a prebuilt map from card id to hash, built once, so each card's fold is a constant-time lookup. Every card is refolded only when the verdict actually changes. It is also recomputed once after both stores finish loading at boot. Both arrival orders are tested.

**A card is approved by the grant** when B is in force, its id is in the manifest, its current material hash equals the manifest hash, and it is not outward.

**A card created after the cutover** follows the `outward-only` rule when both hold:
- its first `created` record carries `seenPolicy` equal to B;
- that record orders after B, and none of the card's records orders before B.

Every other card asks unless it holds its own approval. That covers cards made between propose and tap, cards from a peer that had not seen B, cards made under clock skew, and cards that arrive late.

**Narrowing.**
- Any newer policy record, such as the owner's `every-agent-card` from the dashboard, takes B out of force. Manifest cards not yet dispatched go back to asking, and so do new cards.
- Pickup dispatches only on the lead machine (server.ts:11531-11542). So a narrowing written on another machine takes effect for cards not yet started once it reaches the lead machine, normally within seconds. Cards already started keep running. The dashboard's policy control says exactly that: "Applies to cards that have not started yet."
- A concurrent narrowing that sorts between B's `basedOn` and B breaks the chain, so B is not in force.

**Unchanged.**
- An outward card always needs its own tap (:941).
- Per-card withdrawal and material edits behave as today.
- The same rules apply in `derivePickupCauses` (:1086-1107).
- The PIN route already refuses any raise (workBoardRoutes.ts:517-520). Because `policy()` reports `outward-only-bound` as its own value, a PIN post of `outward-only` while B is in force is a raise and is refused. `setPolicy` also refuses `outward-only` from a PIN principal while B is in force.

### 8. The sweep: replay, crashes and recovery

**When it runs.** A sweep runs on the lead machine at boot, on lease takeover (the `noteLeaseHolder` tick, server.ts:11542), and while any board-policy request is held or any consumption is unfinished. It is idle otherwise.
- For unfinished consumptions it runs every 60 seconds until `recoverBy`, at most 60 tries.
- For held requests it backs off from 60 seconds, doubling to at most 10 minutes, until the request expires.

**Which consumptions it may finish.** Only one whose owner proof it can check itself:
- the consumption's **stream origin** is this machine, at any earlier epoch; or
- it came through the device path, and the device signature re-verifies here against the owner's enrolled key.

A chat-path consumption that arrived from another machine is never finished here, because a peer's word is not the owner's (SEC-088, TrustJourneyRuntime.ts:337-341). It is recorded `expired` once `recoverBy` passes, and the owner gets the line below.

**What it does with each unfinished consumption**, while `now < recoverBy`:
- **The manifest exists but B does not.** Recheck section 5, treating the absence of B as expected. Then emit B, after the fence.
- **No manifest exists.** Run section 6 from step 1.
- **B exists.** Wait for durability, then read back.
- **B exists and the manifest is absent.** This is **pending**, not lost: the trust stream and the board stream replicate separately, so the manifest may simply not have arrived. B is not in force while it is missing, and no terminal outcome is written.
  - If the manifest is still missing 24 hours after B, the owner is told once: "Your approval is not in effect yet because part of it has not reached this machine."
  - Machine stewardship is told too, because a stream gap that long is a replication fault.

A **complete** manifest (all `of` chunks present, digest verified) is always reused, never rebuilt from a newer board view.
- An **incomplete** manifest that no B references, left by a crash between chunk writes, is inert: it grants nothing and does not count as a competing manifest. The writing machine finishes it from its own local journal if every chunk is there. Otherwise, recovery builds a new manifest from the current board under a new digest, and the incomplete one stays inert.
- Only manifests a B references take part in conflict detection.

**Outcomes are keyed by kind:** `tj:outcome:<requestId>:<kind>`.
- The device path's existing pre-consumption `request-status` of `expired` (AccountPathService.ts:768-770) is a second expiry writer. It is gated to the lead, so it is consistent with this rule.
- If `applied` and any non-applied outcome both exist for a request, on any machine, the grant is not in force from then on for cards not yet started. The sweep sends the owner one correction: "An earlier message about this approval was wrong. N cards started; the rest will ask you." N is counted from the dispatch records.
- **Starts found after a conflict.** A conflict found after dispatch stops future starts only. Cards already started on either side of a partition are counted from dispatch records. While a peer is unreachable, the correction says "at least N started" from the starts confirmed locally, and a second line gives the final count once the peer's dispatch records arrive.
- **Pending is not a flip.** A B whose manifest has not arrived is pending and covered by the 24-hour notice. The correction below fires only on a final void: a conflict, a compromised key, mixed outcomes, or a missing owner proof.
- **Any flip to not in force sends the correction.** Whenever a grant the owner was told is "Done" stops being in force for any reason (a conflicting outcome, a conflicting copy, a compromised key, a missing proof), the sweep sends the owner one correction with the count of cards that had started and the count that will now ask. The correction is keyed by request, so it is sent once.

**Expiry and commit exclude each other.**
- Both are decided on the lead machine.
- Before writing B, the lead checks that no terminal outcome exists. Before writing `expired`, it checks that B is absent.
- The fold honours B only when no terminal non-`applied` outcome exists (section 7). So "Nothing started" is always true when it is sent.

**The outcome is final only when it is certain:**
- `applied` when B is in force and durable;
- `expired` when `recoverBy` passes and the lead holds no B for the request. Written as above, it also makes any later-arriving B not in force;
- `stale-policy` or `stale-snapshot` when the recheck finds the board moved;
- `failed` written by the sweep when it finds a conflict for the request (two manifest digests, or conflicting B copies). Nothing is released, and the owner gets one line.

The owner's line for `expired`: "Your approval was not applied because the lead machine stopped part-way. I can send you the card again." It does not claim that nothing started anywhere: a cut-off side is covered by the correction above. The Chief of Staff decides whether to resend.

**Held requests.** For each held request, it rechecks the cause. When the cause clears, it sends "This works now", once (section 5).
- An admission hold also messages Machine stewardship once, naming the machine.
- Stewardship is the arbiter for asking the owner to revoke a machine. It raises the existing revoke card only for a machine with no advert or heartbeat received anywhere in the pool for more than 7 days, or still `pending` after 7 days.
  - "Unseen" is read from live mesh evidence: the stored advert receipt times and `GET /pool`. It is never read from the registry's `lastSeen`, which is weeks stale on Echo.
  - If liveness cannot be determined, no ask is raised.

**Recovery window.** `recoverBy` is the consumption time plus 15 minutes. That gives the sweep 15 tries a minute apart, and covers a lead-machine restart, which normally takes under two minutes. The value comes from `workBoard.boundPolicy.recoverMinutes`, which must be between 5 and 60 (see the decision row).

### 9. Pacing

Pickup capacity already bounds the work (server.ts:11515). Two changes:
- **Owner headroom.** `capacityProbe` keeps headroom free for the owner's own conversations below the absolute session cap (SessionManager.ts:4701-4711, :8714-8728), for **every** session pickup starts, whatever its source. This complements the existing operator recovery slot (:8728), which stays.
- **A queue per grant.**
  - Released cards are not left to the per-card back-off. That back-off doubles from 60 to 1800 seconds (WorkBoardPickupController.ts:158, :300), so about 440 cards would back off together and leave slots idle.
  - Each grant keeps a FIFO queue in snapshot order. On each pickup tick, the queue is walked in order:
    - cards that cannot start right now are skipped, for example when their conversation is busy or owned by another machine (WorkBoardPickupController.ts:161, :271-276, :296-305);
    - the walk stops once the free slots are filled;
    - a card that just failed to start gets a short back-off: 60 seconds, then 120, then at most 5 minutes.
  - A card leaves the queue when it starts, parks (:287-292), becomes ineligible, or falls out of the grant.
  - On takeover, the queue is rebuilt from the manifest, minus the cards already started.
- **Per-request limit.** One grant runs at most `maxSessions` minus the sessions already running.
- **Spend limit.** Before each grant dispatch, pickup applies the scheduler's quota load-shedding verdict. A walled or degraded quota stops grant starts until it clears. The quota verdict is what limits the rate. Details shows how many cards have started and the expected time to finish at the current pace.

### 10. The receipt

**When it is sent.** One receipt goes out after the read-back:
- in chat, as a threaded reply to the card;
- on the app path, as the outcome on the request row (`DeviceRequestRow`, AccountPathService.ts:888), plus the app's normal result notice.

**What it says when the grant is on.** "Done. New agent-only cards will now start by themselves. 446 of the cards you saw are approved and will start as capacity allows, except any the per-card check finds within a kind you reserved; 2 have changed or finished since you saw them, so they still ask you."

If the grant did not commit, it says so plainly: "Not applied. Cards keep asking you as before." It also gives the reason in one line.

**Progress.** The number of cards started so far is shown on the request row and in Details. It is not pushed. A later message is sent only if something fails and needs the owner.

**Copy to the asking conversation.**
- The server sets the asking conversation from the request's origin.
- A copy goes there only when that conversation is the owner's alone. Otherwise only the reply on the card is sent.

### 11. Migration

- Open unbound board-policy requests are closed by a lead-machine step at boot. It writes a replicated `request-status` record under a fixed key, with the plain note "replaced by a card that lists the cards it starts".
- Board-policy requests cannot be withdrawn today (routes.ts:39901). This is not done in `PostUpdateMigrator`.

## Tests

### Unit

`tests/unit/bound-board-policy.test.ts`:

- **Exclusions.** A card edited into an excluded kind after creation keeps asking at pickup. A decline whose reason reserves a kind yields an exclusion bound into the hash; a matching card is left out of the manifest and gets no `seenPolicy`; a reason that cannot become a match rule refuses the proposal.
- **Binding.** Each bound field changes `proposalHash`. A caller cannot submit `outward-only-bound` or a snapshot. A second proposal returns the open request. An owner-started send supersedes it. A `ttlMinutes` that is not positive, or is over the ceiling (12 hours), is refused; when absent it defaults to 2 hours. An agent call to approve-and-widen returns the open request, while the owner's verified resend supersedes it. Repeated proposals write no chunks.
- **Pre-tap checks.**
  - Port absent, not the lead machine, a machine without the reader key, and a missing chunk: each refuses, the request stays open, and nothing is consumed.
  - A digest mismatch closes with `stale-snapshot`; a policy change closes with `stale-policy`.
  - An expired request is refused before consumption.
- **Apply.**
  - A changed card is left out and still asks.
  - A card that is now done is left out and still asks when reopened.
  - A valid apply makes exactly the manifest workable.
  - B is written last.
  - The outcome is recorded only after the durable wait.
  - A manifest card edited between the write and the read-back: the grant reads `applied`, and that card is counted as asking again.
- **The fold.**
  - B is not in force without a consumption, with a mismatched request, with a request of another kind, or with a conflicting copy.
  - The verdict recomputes when a consumption arrives after B, and when B arrives after a consumption.
  - Cards with the `seenPolicy = B` marker created after B are workable.
  - Each still asks: unmarked cards, cards with an older marker, cards replayed late from a peer, and clock skew both ways.
  - A forged `seenPolicy` from a caller is refused.
  - Before any B exists, a created record carries no `seenPolicy` (mixed-version rollout).
  - A concurrent narrowing with a lower HLC breaks the chain.
  - A later narrowing stops undispatched manifest cards.
  - An outward card still asks.
  - The PIN refusal holds.
- **Crash and recovery.**
  - A crash after the manifest but before B, then a lease takeover by another machine:
    - device path: the new lead re-verifies the owner's signature, writes B under its own signed lease, and the outcome is `applied`; every machine recognises it under the device rule;
    - chat path: the outcome is `expired`, and the owner gets the line.
  - B with a forged or absent signed lease is not in force. Two verified leases at the same epoch with different holders mean not in force.
  - A presumed-dead takeover and a hand-back inside the hold-off: the deposed holder cannot dispatch. A machine in solo-captain or survivor hold does not dispatch grant cards. A released lease blocks dispatch.
  - `applied` and `expired` both present: the grant goes out of force, and the owner gets the correction with the count.
  - `expired` arriving alone after `applied`, with no board write in between: the next pickup starts nothing.
  - Takeover with the two streams arriving in reverse order (B before its manifest): pending, not `failed`; applied once the manifest arrives.
  - A new agent-only card during a partition, on a side in survivor hold: it does not start.
  - Upgrade with plain `outward-only` in force: one notice, and one bound proposal.
  - A former holder and a new holder write different manifests: the sweep writes `failed`, and nothing starts. Two B copies with the same manifest digest are one grant.
  - A machine's key rotates after B: B stays in force. A key revoked at or before `B.at`: not in force, and the owner gets the correction.
  - A backlog over one chunk (3,000 cards): every card is bound under one digest; a missing manifest chunk reads as pending.
  - A crash before the manifest: the apply reruns.
  - A crash between manifest chunk writes: the incomplete set is inert; recovery finishes it from the local journal or builds a new one; no conflict is reported.
  - Every snapshot card is shown in Details to the owner.
  - A conflict found after a partition with starts on both sides: the correction reports "at least N" and then the final count.
  - A takeover after expiry: `expired`, and the owner gets a line.
  - Replay gives `applied` with no second write.
- **Guards.**
  - Plain `outward-only` folds as `every-agent-card`.
  - A consumption with no owner proof is not in force.
  - A chat-path consumption from a peer is never finished by the sweep.
  - Divergent manifest or B copies void, in both arrival orders.
  - Reader evidence is persisted from adverts across a lead restart. A fresh advert lacking the key replaces it. A new lead with no observation of some machine refuses, naming that machine.
  - Grant cards start only after the hold-off (the larger of the TTL and the failover threshold, plus a renewal confirmed through the medium), with the fenced lease rechecked at dispatch. A competing manifest delayed until after the first pickup attempt finds the deposed holder unable to dispatch.
  - A chat approval followed by a lead-machine handover keeps its grant in force on the new lead.
  - A B arriving after `expired` is not in force.
  - Manifest written durably before B. "B present, manifest missing" is pending: B is not in force, and no terminal outcome is written.
  - The downgrade floor, which applies while any bound record exists, refuses `rollback()`, `applySelectedUpdate` and `installExactVersion` below this release.
  - Joining with a build that lacks the reader is refused after a bound record exists.
  - The admission refusal names the machine and when its last advert was received.
- **Sweep.**
  - A held request gets one "This works now" when its cause clears.
  - A durability timeout writes no outcome, and the sweep later records `applied`.
  - A recheck that can clear but fails after consumption is finished by the sweep before `recoverBy`.
  - Past `recoverBy` with B absent: `expired`, and the owner's line.
- **Older machines.** A receiver built without the reader stalls on B; the test asserts that admission refuses before B exists. A rollback through the off switch leaves every card asking.
- **Real journal.** A 448-card apply runs through the real `CoherenceJournal.emit`, staying under the rate cap and the line cap.
- **Pacing.** A 448-card release leaves an owner conversation able to start, and stays within the per-request limit. A blocked card at the head of the queue does not stop later cards from starting. A walled quota stops grant starts. On takeover, the queue is rebuilt from the manifest without restarting cards that already started.

### Integration

- A signed owner confirmation through the `/trust` routes reaches the wired port.
- `GET /work-board?view=agent` then shows exactly the manifest as workable.
- Over HTTP: the stale twin, the refused-and-still-open twin, the expired twin, decline with a reason, and Details as an owner-only page with changed cards marked.

### E2E (production wiring)

- Boot through the `server.ts` path with the work board enabled.
- The lazy port resolves to the live runtime.
- The board's read accessor reaches the trust store.
- A valid signed confirmation starts exactly the manifest.
- The refusal and stale twins behave as expected.
- `work-board-alive` and `trust-account-path-alive` stay green.

### Live user-channel proof

A user-role run on a throwaway agent with a seeded board, on each surface the card can reach:
- **Telegram:** the existing demo bot and group (`liveTestDemoTelegramBotToken`, `liveTestDemoTelegramChatId`).
- **Slack:** the dcproof-test workspace and channel (`slack_dcproof_bot_token`, channel C0CG1C62HUL).
- **The app device path:** the existing device-approval test path, signed with a test device key.

Each run receives the card, opens Details, approves and reads the receipt. Each also runs a decline-with-reason twin and a stale-card twin. The signed PASS/FAIL matrix goes into the PR.

Limit: a real Face ID prompt on the owner's phone is not exercised. The device path's signature check is exercised.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T04:18:00Z",
  "paths": [
    "src/core/WorkBoardService.ts",
    "src/core/WorkCardStore.ts",
    "src/core/trustJourney/TrustJourneyRuntime.ts",
    "src/core/trustJourney/AccountPathService.ts",
    "src/server/workBoardRoutes.ts"
  ],
  "keywords": [
    "board-policy",
    "outward-only",
    "approve-and-widen"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects (31 items) filtered for board-policy, outward-only, decision card, agent work card",
      "locator": "evidence:get-projects-2026-12-03T04-18Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project:one-decision-card",
          "decision": "extend",
          "reason": "This spec is that project's row 5f (CMT-2278); it is built under that project."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs listing and initiatives (2627) filtered for the same keywords",
      "locator": "repo:docs/specs/agent-work-cards-default.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/agent-work-cards-default.md",
          "decision": "extend",
          "reason": "Parent spec: it made outward-only a trust raise that only the trust-request path applies and added approve-and-widen; this spec makes that path actually apply, bound to the shown cohort."
        },
        {
          "ref": "repo:docs/specs/owner-needs-work-board-approval.md",
          "decision": "set-aside",
          "reason": "Projects Work Board owner asks into Needs-you; it reads board-policy requests but does not change apply or the fold."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check over the five paths and three keywords",
      "locator": "https://github.com/JKHeadley/instar/pull/4178",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4178",
          "decision": "set-aside",
          "reason": "Needs-you source adapters edit WorkCardStore/WorkBoardService for owner asks, not policy or the approval fold; a textual rebase only, coordinated with its session."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4191",
          "decision": "set-aside",
          "reason": "Adds a graph-owner trust kind in the same trust files; no board-policy change."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4185",
          "decision": "set-aside",
          "reason": "iPhone approval guidance text in workBoardRoutes; no settings or approve-and-widen change."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4212",
          "decision": "set-aside",
          "reason": "Two lines in WorkBoardService for Codex memory privacy; unrelated layer."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "claim-check merged PRs in the lookback",
      "locator": "https://github.com/JKHeadley/instar/pull/3827",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3827",
          "decision": "reuse",
          "reason": "Approval source on each card; the bound policy's approver is recorded through the same approval-source field."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3887",
          "decision": "set-aside",
          "reason": "Dark owner-decision projection; read-only over the board."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4196",
          "decision": "set-aside",
          "reason": "Threadline paired-send fix in TrustJourneyRuntime; unrelated to board-policy."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives filtered for the keywords",
      "locator": "evidence:get-initiatives-2026-12-03T04-18Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "initiative:agent-work-cards-default",
          "decision": "extend",
          "reason": "The initiative that owns outward-only; this completes its never-wired apply step."
        }
      ]
    }
  }
}
```

## Decision points touched

| Decision point | Class | Basis | Evidence |
| --- | --- | --- | --- |
| Pre-tap and apply checks: port, lead machine, reader admission, snapshot, policy `basedOn` | `invariant` | basis: irreversible-consequence | evidence: dispatched work cannot be pulled back (Identity 47aae967); a bound record reaching an older machine stalls its replication (JournalSyncApplier.ts:520-528) |
| Which refusals keep the request open | `invariant` | basis: enumerable-domain | evidence: the causes form a closed list; the ones that can clear (port, lead machine, admission, missing chunk) never change what the owner approved |
| Leaving out a changed or ineligible card | `invariant` | basis: irreversible-consequence | evidence: a changed card started on the old proof is work the owner never saw (Identity 50d4ac30 point 1); leaving it out only narrows |
| Fold: B in force (chain, copies, request, consumption, manifest), the manifest grant, the causal marker | `invariant` | basis: enumerable-domain | evidence: set membership, an id chain and existence checks; anything ambiguous falls to the stricter rule (Identity 3a8a1298) |
| A later narrowing takes B out of force | `invariant` | basis: irreversible-consequence | evidence: the owner's newer restriction must win for anything not yet started |
| PIN-route refusal while B is in force | `invariant` | basis: irreversible-consequence | evidence: an unbound `outward-only` would release cards nobody saw; the refusal only narrows |
| One open board-policy card; replaced only by an owner-started send | `invariant` | basis: enumerable-domain | evidence: board policy is a single global value; a re-proposal from an agent must not cancel the card the owner is reading |
| Record data limit of 64 KB | `invariant` | basis: external-constraint | evidence: replicated lines are capped at 80 KB, with 64 KB of data by the journal's own convention (CoherenceJournal.ts:445-453); the envelope is under 2 KB; the manifest digest makes a half-written manifest read as pending |
| Fence immediately before the synchronous write; a conflicting copy voids | `invariant` | basis: irreversible-consequence | evidence: FencedLease is the single-writer authority (src/core/FencedLease.ts); a void only narrows |
| Closing old unbound requests at upgrade | `invariant` | basis: irreversible-consequence | evidence: an unbound tap would release cards nobody saw (Identity df0f9f42) |
| Recovery only for this machine's own or device-signed consumptions | `invariant` | basis: irreversible-consequence | evidence: a peer's chat-path consumption is that peer's claim, not the owner's word (SEC-088, TrustJourneyRuntime.ts:337-341) |
| Plain `outward-only` folds as `every-agent-card` | `invariant` | basis: irreversible-consequence | evidence: no legitimate writer remains (the PIN route refuses raises, workBoardRoutes.ts:517-520); a forged record would release cards nobody saw |
| Downgrade floor and join refusal after a bound record exists | `invariant` | basis: irreversible-consequence | evidence: a build without the reader stalls replication on a bound record (JournalSyncApplier.ts:520-528) |
| No auto-apply queued for a cause that can clear | `invariant` | basis: irreversible-consequence | evidence: Identity df3a05c0, "no auto-apply queued"; a later apply would rest on a board the owner did not see |
| Writer switch defaults on, via `migrateConfig` | `invariant` | basis: enumerable-domain | evidence: on or off; the writer still needs admission, so on alone releases nothing |
| Receipt copy only to a conversation that is the owner's alone | `invariant` | basis: irreversible-consequence | evidence: a disclosure to other members cannot be taken back (An Instar Agent Always Serves a Team) |
| Decline reason kept in full; overflow kept in the conversation | `invariant` | basis: external-constraint | evidence: the 64 KB record limit; nothing is cut silently (Never Silently Cut the Data a Decision Depends On) |
| Grant cards dispatch from a FIFO queue per grant, in snapshot order, skipping cards that cannot start yet | `invariant` | basis: enumerable-domain | evidence: an order the owner can see, matching Details; skipping keeps one blocked card from holding the rest |
| Notice after 24 hours with B but no manifest | `invariant` | basis: enumerable-domain | evidence: advisory only; a replication gap that long is a fault worth telling the owner and Machine stewardship |
| Recovery window (`recoverBy`) | `judgment-candidate` | — | Arbiter: operator config `workBoard.boundPolicy.recoverMinutes`. Floor: 5 to 60 minutes; the default of 15 covers a lead restart (normally under 2 minutes) with 15 sweep tries. The deadline is fixed in the consumption before the first board write (Identity 50d4ac30 point 4). Fallback: 15. |
| Dispatch hold-off (the larger of the TTL and the failover threshold, plus a renewal confirmed through the medium) and the fenced dispatch check | `invariant` | basis: irreversible-consequence | evidence: early takeover paths (FencedLease.ts:385-447) and network-cut holds (LeaseCoordinator.ts:1994-1999); started work cannot be pulled back |
| Sweep cadence for unfinished consumptions: every 60 seconds until `recoverBy`, at most 60 tries | `invariant` | basis: enumerable-domain | evidence: idle otherwise; 15 tries inside the default recovery window |
| Sweep back-off for held requests: 60 seconds doubling to at most 10 minutes, until expiry | `invariant` | basis: enumerable-domain | evidence: a held cause, such as an offline machine, usually lasts minutes to hours; bounded by the request's expiry (No Unbounded Loops) |
| Admission includes `pending` machines; Machine stewardship decides revoke asks after 7 days unseen | `judgment-candidate` | — | Arbiter: Machine stewardship. Floor: a `pending` machine can still receive replicated records, so it is included. A revoke ask is raised only after 7 days. Fallback: the request stays held. |
| Grant dispatch rate under the quota verdict | `judgment-candidate` | — | Arbiter: the quota tracker's load-shedding verdict, the same one the scheduler uses. Floor: no grant start while quota is walled or degraded; the owner's headroom slot is always kept. Fallback: no grant starts. There is no fixed per-hour cap, so a healthy quota drains the queue as slots allow. |
| Proposal growth: snapshot chunks retained on a stream that is never deleted | `invariant` | basis: external-constraint | evidence: about 90 bytes per snapshot card plus 22 per manifest card, kept forever; about 40 KB for today's 448; bounded by one open card and owner-started resends |
| Exclusion derivation at propose | `judgment-candidate` | — | Arbiter: one model call inside `runtime.propose` over stored reasons. Floor: callers cannot supply exclusions; a reason that will not fit a field rule becomes `judge`, enforced fail-closed; a failed call holds the proposal. |
| Per-card reservation check before a grant start | `judgment-candidate` | — | Arbiter: a model call per card version, through LlmQueue and its daily spend cap, made ahead of pickup and saved as `reservation-judgment`. Skipped when there are no exclusions. Floor: only an explicit `outside` verdict starts a card; `within` or `unsure` asks; a failed call leaves the card queued, never asks, and raises one degradation if repeated. |
| Grant-card start back-off of 60, 120, then at most 300 seconds | `invariant` | basis: enumerable-domain | evidence: bounded by the existing three-attempt park (WorkBoardPickupController.ts:286-290) |
| Request expiry window | `judgment-candidate` | — | Arbiter: the Chief of Staff picks the window, who knows when the owner will read the card; Identity sets the ceiling. The exact window chosen is used. The 12-hour ceiling is a code constant. Identity reviews it as part of the PR review, and any revision can only shorten it, so the build never stops for it. Floor: a window over 12 hours is refused. That number is the author's default reading of Identity's "short, action-specific window" (50d4ac30 point 4), not Identity's number. A card sent at 18:00 for an 08:00 read (14 hours) is refused, and the Chief of Staff sends it in the morning instead. There is no minimum: a very short window simply expires before a tap, and the pre-tap expiry check refuses it. Fallback when none is given: 2 hours. The pre-tap expiry and stale checks keep any allowed window safe. |
| When to send the card | `judgment-candidate` | — | Arbiter: the Chief of Staff. Floor: never on a timer; never after a decline or after an expiry with no new want; an agent's re-proposal returns the open card. |
| Owner headroom and the per-request limit | `judgment-candidate` | — | Arbiter: the machine-load assessment (`load-assess`), within the configured session caps. Floor: at least one slot below the absolute cap is always kept for the owner, for every session pickup starts, and one grant never runs more than `maxSessions` sessions. Fallback: one slot. |

## Multi-machine posture

- **The snapshot chunks, the manifest record, the requests, consumptions and outcomes are `unified`.** They replicate through the trust-journey store. Differing copies of the bound keys are recorded as conflicts (section 1, new code).
- **Stored reader evidence is per-receiver evidence.** Each machine records what it itself received from each peer's advert, and only the lead reads it, failing closed: a lead with no stored advert for a member refuses admission. It is not a replicated value. Losing the store is safe for the same reason, so it is not added to the backup manifest. Receipt times are persisted as wall-clock time, because the live path's monotonic clock (MachinePoolRegistry.ts:186) does not survive a restart.
- **The downgrade floor** is computed from replicated bound records. No local file is involved.
- **B and `seenPolicy` are `unified`.** They replicate through the Work Board union store and fold the same way on every machine (ReplicatedPeerStreamReader.ts:218).
- **Details is `unified`.** It is rendered on demand from replicated chunks and the live board on whichever machine serves it.
- **Propose, apply, recovery and pickup run on the lead machine only.** Two holders can still write different manifests during a network cut. Section 1 voids that case, and section 6 bounds it.
- **Admission covers the live pool plus every machine ever seen advertising, less `revoked`.** An offline machine whose last stored advert lacks the reader key blocks new bound records until Machine stewardship updates it, or the owner revokes it, because one bound record would stall its replication.

## Frontloaded Decisions

- **The manifest lives in the trust-journey store, with B written last as the commit.** This was chosen over per-card approval records because it stays within the write budget and size limits, and a crash can always be finished.
- **The manifest is chunked under one digest, and B is written last after every chunk is durable; there is no size cap.**
- **A changed card is left out; it does not void the tap.** This follows Identity: a changed card cannot ride the old proof.
- **The 28 paused cards are excluded and still ask.** Decided by Identity (50d4ac30).
- **A later narrowing stops manifest cards not yet started.** The owner's newest word wins.
- **The reader is always present; the writer has an off switch; rollback never reverts the reader.**
- **The live send belongs to the Chief of Staff after merge.** This is row 5f's close condition.

## Open questions

*(none)*
