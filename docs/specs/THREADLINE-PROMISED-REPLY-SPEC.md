---
title: Threadline promised reply — a "Composing response..." ack is always followed by a reply or a notice
status: DRAFT v4 (2026-12-01; every round-2 finding answered in the body or accepted with its cost, see "v4 change log"; NOT converged, round 3 owed)
author: Dawn
reviewer: Echo
closes: instar #2117 gaps F and H
builds-on:
  - src/threadline/autoAck.ts (createRelayAckSettler, encode/decodePlaintextPayload, isAutoAckInbound)
  - src/threadline/ListenerSessionManager.ts (hasCanonicalReplyFor)
  - src/threadline/ThreadlineReapRecovery.ts
  - src/threadline/recordThreadMessage.ts (the D-B append funnel)
  - THREADLINE-CANONICAL-HISTORY-SPEC.md (replication of the per-thread log)
  - #2149, #2174, #2176
  - HONEST-PROGRESS-MESSAGING-SPEC.md §B2
round-1-reports: docs/specs/reports/promised-reply-round1/
lessons-engaged: [P2, P3, P5, P17, P19, P20, P21, L5, L15, Q4]
---

# Threadline promised reply

## Problem

After #2149, #2174 and #2176, "Message received. Composing response..." is sent only once a
live consumer holds the message, and a message that will not be answered gets "Message
received." One case is left: **a consumer received the message, the promising ack went out,
and no reply ever followed.** On thread-ff759fcf the ack went out at 20:21 UTC and nothing
followed for over three hours. To the sender that looks exactly like a reply in progress
(gap H).

## Alternatives considered

- **Caller-side timeout only.** The asking side already knows an ack arrived and no reply
  followed, with no wire change. But it cannot tell "slow" from "the session died", and it is
  the acking side that made the promise. Caller-side display of "acked N min ago, no reply" is
  cheap and worth doing separately; it does not replace this.
- **Reuse `'ack'` as the wire type.** Rejected in v2: every receive path consumes an ack as
  "delivery ack, not routed".
- **A shared per-thread ledger (gap D).** Out of scope; see the end of this document.

## Frontloaded decisions

Each of these was open in v2 and is now decided. The wire format (decisions 4 and 5) is a
published interface and is final at v1; the dry-run does not soak it, so it is decided here.

1. **Trigger.** An obligation is recorded where `createRelayAckSettler.settle()` returns
   `'sent'` for a **promising** ack — whatever its text (`deps.autoAckMessage` included), not by
   matching `DEFAULT_AUTO_ACK_MESSAGE`. The non-deferred path (`!input.deferSend`) records
   **nothing** (v4): its consumer is unknown, so decision 11 could never let it fire, and a row
   that cannot fire only inflates the open count. It is counted as `untracked` in the sender view.
2. **What `settle()` carries.** It is extended to take
   `{ outcome, consumer: 'session' | 'listener' | 'pipe' | 'unknown', sessionName?: string,
   canonicalMessageId: string }`. Each routing branch passes what it has: `router-delivered` and
   `pipe-spawned` pass a session name; `listener-delivered` passes `consumer: 'listener'` and no
   name. `canonicalMessageId` is the **canonical inbox entry id** (which is a generated UUID when
   the inbound arrived unkeyed, ThreadlineBootstrap "UNKEYED" path), never the raw wire id.
3. **What closes an obligation.** One check, run by the sweep (§3) at fire time, not hooks on
   every outbound path:
   - `hasCanonicalReplyFor(threadId, inboundMessageId)` is true (this already excludes
     `relay-rejected`, so a refused reply never closes it); **or**
   - the **canonical outbox** (ListenerSessionManager, which is where `outcome` and `inReplyTo`
     live) holds any outbound message to that peer on that thread after `ackedAt` whose outcome
     is not `relay-rejected`, and whose message id is in neither the ack-id set nor the
     notice-id set that the obligation store keeps (§1). Progress messages (the
     HONEST-PROGRESS-MESSAGING kind) are excluded too: "still on it" is not the reply. v3 read this from the per-thread log,
     which has no `outcome`, `inReplyTo` or `kind` (round 2, N1).

   The v2 same-session fallback is dropped: outbound session names are optional on relay-send
   and absent on the listener and forwarded paths, so it could not work where it was needed.
   The second rule may close an obligation on a reply about a different subject. That is the
   chosen trade: a missed notice is a smaller harm than a false "no reply yet" after a real
   reply. Forwarded sends (relayForward.ts) are seen because the holder's relay-send records
   them in canonical history; in addition, the forward now carries `inReplyTo` so the first rule
   can match them too.

   `tryClaimReply` gives a second replier on an already-claimed inbound a 409. That does not
   strand an obligation: the claim holder's reply satisfies the first rule, and a follow-up sent
   without `inReplyTo` satisfies the second.
4. **Wire type and payload.** `type: 'reply-notice'`, encoded as
   `{ type: 'reply-notice', notice: { v: 1, items: [{ inboundMessageId, ackedAt, reason }] } }`,
   at most 20 items.
   `encodePlaintextPayload` / `decodePlaintextPayload` gain the `notice` field and parse it
   strictly (unknown keys dropped, `reason` checked against the closed set, ISO times). There is
   no `text` field (v4): only capable peers get a notice, and they render from `notice`, so a
   fallback string would serve nobody and widen what has to be parsed.
5. **Reasons (closed set).** `still-working`, `session-ended`, `restart-lost`, `no-reply-needed`.
   Each item carries its own reason, so a collapsed notice is never false for any of its items.
6. **Transport.** Encrypted to the peer's pinned key, as a typed control op, the way
   `sendInviteControlToKey` does (ThreadlineClient.ts). **No pin, no notice** (v4). v3 fell back
   to plaintext, the channel a relay can forge. Pinned peers get it encrypted, so
   `refuseDowngrade` needs no exemption and none is added. Cost: a trusted but unpinned peer is
   not told about a stall. Those are counted as `suppressedUnpinned` in the dry-run log, so the
   cost is measured before the flip. `sendNoticeToPinned` is not reused: it carries free text,
   and this op is typed. Its limiter guards a different message, so §3's caps are separate.
7. **Trust gate.** `reply-notice` becomes its own operation in the trust table, allowed for
   `verified` and above (`verified`, `trusted`, `autonomous`); refused for `untrusted` and for
   unknown senders under enforcement. v3 listed `invite`, which is a pairing method and not a
   level, and left out `autonomous` (round 2, N2). The op is added to `DEFAULT_ALLOWED_OPS`, and
   PostUpdateMigrator backfills it into every persisted profile's `allowedOperations`, because a
   default alone never reaches a peer that was paired before the upgrade. Files: relayUnknownSenderTrust.ts, AgentTrustManager.ts (`DEFAULT_ALLOWED_OPS`),
   InboundMessageGate.classifyOperation.
8. **Receiver validation (forgery).** A receiver accepts a notice only if: the thread exists with
   that exact peer fingerprint; it arrived encrypted under that peer's pinned key; **every** `inboundMessageId` is a message **we** sent on that
   thread to that peer; every `ackedAt` parses and lies between 24h 10min ago and 5 min
   ahead (clock skew, and an item sent at the ceiling); every `reason` is in the closed set. Otherwise it is dropped and logged. At most 24
   stored notices per peer per 24h, matching what the sender's hourly cap allows; beyond that they
   are dropped and counted.
9. **Capability, decided (was the open question).** A notice goes only to a peer known to
   support `reply-notice`. We advertise it in relay handshake `metadata.capabilities`, a field the
   auth frame already carries (RelayClient.ts) and the relay already stores and filters by
   (ConnectionManager.ts, PresenceRegistry.ts). RelayClient's default list is empty and there are
   two production constructors, ThreadlineBootstrap (through ThreadlineClient) and
   listener-daemon, so **both** must add it; one without the other makes the capability depend on
   which connection happens to be up. Lookup order: (a) an in-band record, set when that peer sent us a valid
   notice; (b) relay presence; (c) otherwise suppress, logged as `capability-unknown`. Records
   expire after 24h. A live presence entry that lacks the string deletes the in-band record at
   once, which covers a peer that downgraded. Cost, stated: an older peer that received a
   promising ack still sees nothing after a stall.
10. **Deliberate close is not silent.** `threadline_promise_close` sends a notice with reason
    `no-reply-needed`. The peer was promised a response, and silence would recreate gap H. It
    skips the per-peer hourly cap (it is a one-shot act by a session) but not the agent cap,
    pinning, or the capability check. A peer that fails those gets no notice, and the close
    response says `notified: false` with the reason, so the closing session knows.
11. **Unmeasurable state suppresses.** If the reason cannot be determined (SessionManager
    unavailable, consumer `unknown` with no reader to check), no notice goes out that tick; the
    obligation is re-checked next tick and expires at the ceiling. It never defaults to
    `still-working`.

## Design

### 1. The obligation

**Obligations live in their own store, not in the per-thread log.** v3 appended them to the
thread's canonical log, and that log cannot hold them (round 2, N1): `ThreadLogEntry` has only
`direction`, no `kind`, `outcome` or `inReplyTo`; it is hash-chained, append-only and
first-write-wins on `(messageId, direction)`, so each state change of one obligation would be
deduplicated or flagged as a collision; and local-only entries would break the symmetry head the
log compares against the peer's copy.

The store is `threadline/obligations.jsonl` under the agent state dir: an append-only event log,
mode 0600, fsync after each append, rebuilt into an in-memory index at startup. Each line is one
event for one obligation:

```ts
type ObligationKey = { peer: string; threadId: string; inboundMessageId: string };

interface ObligationEvent {
  key: ObligationKey;          // the identity; never the inbound id alone (round 2, S-D4)
  at: string;                  // ISO
  event: 'opened' | 'replied' | 'closed' | 'sending' | 'noticed' | 'expired' | 'unknown';
  // on 'opened':
  ackMessageId?: string;       // our ack's id, added to the ack-id exclusion set
  consumer?: 'session' | 'listener' | 'pipe' | 'unknown';
  sessionName?: string;
  ownerMachineId?: string;     // the relay holder that recorded it (replaces v3 ackedByMachine)
  // on 'closed':
  closeReason?: 'no-reply-needed' | 'answered-elsewhere' | 'duplicate' | 'expired-during-outage';
  closedBy?: string;           // who closed it: session name (+ ' (mismatch)') or 'sweep'
  // on 'sending' / 'noticed':
  noticeMessageId?: string;    // added to the notice-id exclusion set
  noticeVerdict?: 'delivered' | 'queued' | 'rejected' | 'unconfirmed' | 'unknown';
}
```

The current state of an obligation is its last event. `peer` is the verified fingerprint, or the
relay address when unverified. The close route becomes
`/threadline/promises/:peer/:threadId/:inboundMessageId/close`, so two peers that reuse a message
id never alias (round 2, S-D4).

**Bounds (round 2, N4).** An ack that the auto-ack rate limiter skipped records no obligation,
because nothing was promised. At most 100 open obligations per peer: past that, the oldest is
moved to `expired` with no notice, and a DegradationReporter event names the peer. The append is
taken off the relay receive path: `settle()` enqueues the event and a single writer appends it,
so a slow disk delays the record, never the ack. Compaction is now possible because this file is
not hash-chained: on startup, obligations whose last event is terminal and older than the 24h
ceiling are dropped from the rewritten file.

**Failure is visible (round 2, N8).** If the store cannot be written, or the sweep throws, a
DegradationReporter event fires with the reason and the count of obligations that could not be
recorded. Obligations are never silently dropped. A write that fails means that ack carries no
promise, and the report says so.

Note on v2's premise: relay inbounds **are** appended to the canonical inbox
(`appendCanonicalInboxEntry`); what is unreliable is the per-thread log (Echo's measurement on
his machine, not re-verified here). v4 no longer depends on that log for anything except
recording the notice itself as an ordinary message (§3).

### 2. Multi-machine posture

**Holder-local, stated as such.** v3 claimed obligations were unified because they rode the
per-thread log's replication; once they leave that log, that claim is gone, and v4 does not
replace it with a new replication path. Only the current relay holder for a thread records and
sweeps obligations for it, so the store is keyed by the machine that acked, and that machine is
the only one that can owe the reply. After a failover, the new holder starts with no open
obligations for that thread. Any obligation the old holder had open is lost from the sweep, and
no notice is sent for it. That is the honest failure: a missing notice can be explained, and a
notice guessed from partial state cannot. When the old holder comes back, its own sweep still
runs against its store; if it is no longer the holder, it marks those obligations
`expired` (reason `expired-during-outage`) and sends nothing, because the reply may have gone out from the new
holder and it cannot see the new holder's outbox.

This also settles duplicate notices across machines: no other machine can see an obligation, so
none can send a second notice for it. State is a fold over one file with one writer, and later
events win except that nothing leaves a terminal state (`replied`, `closed`, `noticed`,
`expired`).

What this costs: one failover can drop one promise per open thread without a notice. What would
change it: if THREADLINE-CANONICAL-HISTORY-SPEC grows a generic side-channel for per-thread
metadata, obligations can ride it in a later version without changing the event shape above.
Backups: the store is excluded from BackupManager, as v3 decided, because the 24h ceiling makes
every obligation short-lived.

### 3. The sweep and the notice

- **Scheduler.** One periodic sweep every 60s over the in-memory index, rebuilt from
  `obligations.jsonl` at boot and updated by the single writer. Nothing else writes the file, so
  there is no replicated entry for the index to miss. It is re-folded from disk on holder change.
  Cost per tick is O(open obligations). No per-obligation timers.
- **Supervision.** Each completed sweep stamps `lastSweepAt`. Tier 0 (mechanical, no judgment in
  the loop): a check on a timer **separate from the sweep's** raises one attention item through
  the CollaborationSurfacer path when `lastSweepAt` is over 5 minutes old while obligations are
  open, and restarts the sweep. A wedged sweep would otherwise produce exactly the silence this
  spec exists to end.
- **Firing.** An obligation still `open` at **T** (default 30 min) after `ackedAt`, after the
  close check (decision 3) fails, gets its reason:
  - `consumer: 'session'`/`'pipe'` with a name: session alive → `still-working`; gone and the
    server restarted since `ackedAt` (process start time, captured in memory at boot and compared
    with the stored `ackedAt`, so a crash needs no record) → `restart-lost`; gone otherwise → `session-ended`. A restart
    alone never picks `restart-lost`, since sessions outlive restarts.
  - `consumer: 'listener'`: the warm-listener heartbeat reader is alive → `still-working`, else
    `session-ended`.
  - otherwise: decision 11 (suppress).
- **Reap recovery.** If ThreadlineReapRecovery holds a recovery entry for this inbound,
  `session-ended` and `restart-lost` are suppressed and the obligation stays open; a recovery
  reply then closes it through decision 3. The hold lasts at most 2h after T; then the notice
  goes out as it would have. Obligations that expire without a notice are counted by reason in
  the sender view (§6), so silent expiry shows up.
- **Collapse.** All open obligations on one thread with one peer fold into **one** notice, sent
  at the oldest one's T, listing each with its own reason.
- **At most once, across a crash.** Order: append `sending` → send → append `noticed` with the
  verdict. The verdict wait is 60s; no verdict by then is `unconfirmed`. On startup a `sending`
  entry with no verdict becomes `noticed` with verdict `unknown` and is **never** re-sent. No
  retry on any verdict. No second notice for the same obligation.
- **Brakes.** At most one notice per peer per hour and 20 per agent per hour. The agent's 20
  slots are split: 10 are reserved for peers first seen more than 7 days ago, and the rest are
  open to anyone, filled one per peer in oldest-T order. No pin means no notice (decision 6), so
  a stranger rotating fingerprints does not reach the caps at all; one that does pair many times
  can use only the open half, and cannot silence an established peer. An obligation that
  is held back by a cap folds into that peer's next notice, or expires at the ceiling. On
  startup, open obligations older than the **age ceiling (24h)** become `expired`
  (`expired-during-outage`) with no notice. Standard B: this is a peer-facing notice, not an
  operator notice; the heal step is reap recovery, which runs first.
- **A late real reply is always sent**, whatever the obligation's state.
- Worked timeline: ack at 10:00 → no reply → 10:30 notice `still-working` (if the peer's hourly
  slot is free) → reply at 11:15 is sent normally and the obligation stays `noticed`. If the slot
  was taken at 10:30, the item waits for the next free slot, and is expired at 10:00 next day if
  none comes.

### 4. Sending side, symmetry

The server sends the notice directly (not via `/threadline/relay-send`), so it records its own
outbound through `recordThreadMessage` as an ordinary message. `ThreadLogEntry` has no `kind`
field and none is added: the notice is told apart by its message id, held in the store's
notice-id set. Obligation events never enter that log, so its readers (history injection,
replication, the Telegram mirror) need no new case for them.

### 5. Receiving side, every path

The `reply-notice` case is added **before** the ack stage in each of the four ingress paths:
the relay handler in src/commands/server.ts, ThreadlineEndpoints.ts (`isAutoAckBody` site),
`/messages/relay-agent` in routes.ts, and ThreadlineBootstrap's plaintext decode. In each:

- validate (decision 8); on failure drop and log;
- **no** ack back, **no** routing, **no** spawn, **not** a reply for the waiter logic;
- call `recordThreadMessage` itself, and add the id to the receiver's own notice-id set. One
  shared predicate, `isReplyNotice(payload)`, is used by all four paths;
- **skip** `recordRelayDelivery`, the `lastInboundAt` update and the stale/dark clear in
  A2ADeliveryTracker, and the Telegram bridge mirror. A "no reply yet" notice must not make the
  peer look alive or mark our pending sends acked.

### 6. Surfaces

- `GET /threadline/peers/health` and `/threadline/peers/:fp/health` rows gain
  `lastReplyNotice: { at, reasons, count24h } | null` (receiver view) and
  `promisedReply: { open, noticed24h, untracked24h, expired24h: Record<reason, number> } | null`
  (sender view). Peers whose fingerprint is unverified are labelled `verified: false`. `isPeerHealthBody` is updated to
  accept both.

### 7. `threadline_promise_close`

- MCP tool in ThreadlineMCPServer.ts, backed by
  `POST /threadline/promises/:peer/:threadId/:inboundMessageId/close` with the server token.
- **Threat model: accident prevention only.** Every session of the agent holds the same server
  token and asserts its own name, so this cannot stop a prompt-injected session, and the spec
  does not claim it can. There is no `operator` flag (v3's was set by the caller). A close from a
  session other than the recorded one is accepted and recorded in `closedBy` as a mismatch. What
  bounds the harm is the next rule, not the caller's identity.
- `reason` from `no-reply-needed | answered-elsewhere | duplicate`. `no-reply-needed` sends the
  notice (decision 10). The other two send nothing, so they must be **shown**, not claimed: the
  route runs decision 3's check and refuses with 409 if no outbound reply to that peer exists
  after `ackedAt`. A session that wants silence without having replied cannot get it here; its
  only close is the one that tells the peer.

### 8. Awareness and migration (in this PR, not later)

- Awareness text for `threadline_promise_close` in src/scaffold/templates.ts, the
  PostUpdateMigrator awareness section, and the warm-session prompt (ListenerSessionManager.ts,
  next to the `inReplyTo` instruction).
- PostUpdateMigrator steps: the `threadline.promisedReply.*` config keys with defaults, and the
  trust-profile backfill of decision 7.
- Advertise `reply-notice` at both RelayClient construction sites (decision 9).
- Config keys, read per sweep, not at boot: `enabled` (false), `mode` (`dry-run` | `live`, default `dry-run`),
  `noticeAfterMin` (30, clamped to 5..720 so 0 cannot put a notice on every message), `ageCeilingHours` (24), `perPeerPerHour` (1), `perAgentPerHour` (20).

### 9. Rollout

Dev-gated, default off. First stage **dry-run**: obligations recorded, would-be notices logged,
nothing sent. Kill switch disables both. Dry-run never exercises the wire, so a **loopback test**
between two test agents (real encryption, capability lookup, receiver validation) must pass in CI
before `live` is accepted.

**Evaluator.** `scripts/promised-reply-rollout-eval` reads the obligation log and canonical
history and writes its verdict into `state/promised-reply-rollout.json`: would-be notices; how
many were false (a reply existed at fire time); **missed stalls** (a promising ack with no reply
at the ceiling and no would-be notice); and counts suppressed by cause (`capability-unknown`,
`unpinned`, unmeasurable). It runs daily on the sweep's timer and needs nobody to read a log.
Flip criterion: at least 20 obligations, 0 false, 0 missed outside the named suppressions, and
fewer than half suppressed. Above that last bound the feature would reach almost nobody, and that
is a finding about decisions 6 and 9 to fix first.

**Forcing function.** Enabling dry-run writes a 14-day deadline. At the deadline the code acts:
criterion met, it flips `mode` to `live`; criterion failed, it sets `enabled` to false and raises
one attention item carrying the verdict; too few obligations, it extends once by 14 days and then
disables. There is no "reason to stay" string that silences it.

Rollback: disabling `enabled` leaves recorded entries inert; `reply-notice` entries already in
peer logs stay; a receiver downgraded to a build without the case treats it as content (and a
current sender would no longer be sending to it, per decision 9).

### 10. Side effects

Reviewed on the seven dimensions: over-block (a held-back notice is never worse than today's
silence), under-block (unpinned and older peers, counted), abstraction fit (own store, not the
hash-chained log), signal versus authority (the sweep reports and blocks no send), interactions
(reap recovery, reply claims, the ack rate limiter), external surface (one new wire type, final
at v1), rollback (§9).

## Tests

Rules for every test below that asserts "no notice": it advances the clock past T, asserts that
the sweep evaluated that obligation, and runs beside a **positive control** (the same fixture
without the closing or suppressing condition, which must produce exactly one notice). Without
these, a disabled feature or a stopped sweep passes.


1. Ack, reply with matching `inReplyTo`: closed, no notice.
2. Ack, other non-ack outbound to the peer on that thread after `ackedAt`: closed (decision 3, second rule).
3. Ack, reply `relay-rejected`: stays open; notice at T.
4. Ack, no reply: one notice at T, `still-working`.
5. Three acks on one thread, no replies, mixed session states: one notice, per-item reasons.
6. Restart with open obligation past T, session gone: `restart-lost`. Session alive: `still-working`.
7. Late real reply after the notice: sent.
8. Each of the four receive paths: no ack, no route, no spawn, entry recorded, liveness and ack accounting untouched (wiring-integrity test).
9. Forged notice (id we never sent; wrong fingerprint; future time; unknown reason): dropped and logged.
10. Unkeyed inbound: obligation keyed on the canonical entry id; reply naming it closes it.
11. Forwarded reply from a standby machine: closes the holder's obligation.
12. Failover: the new holder has no obligations and sends nothing; the old holder, on return, expires its own and sends nothing.
13. Deliberate close `no-reply-needed`: one notice; `answered-elsewhere` with an outbound reply: none; without one: 409 and still open; another session's close: accepted, `closedBy` records the mismatch.
14. Crash after `sending` before verdict: startup marks `unknown`, never re-sends.
15. Startup after 3-day outage, 10 open to one peer: all expire, none notice. Fresh ones: caps hold.
16. Burst: 1,000 obligations across 200 peers: caps hold, one sweep tick under 50 ms.
17. Relay rejecting every notice: one attempt each, recorded, no retry.
18. Trust gate: allowed for verified, trusted, autonomous; refused for untrusted. Pinned peer: the downgrade check is never consulted (spy). Unpinned peer: nothing sent, `suppressedUnpinned` +1.
19. Older peer without the capability: no notice sent.
20. Reap recovery entry present: `session-ended` suppressed; recovery reply closes it.
21. SessionManager unavailable: no notice that tick.
22. Dry-run: nothing sent; the logged would-be notice equals, item for item, what `live` sends on the same fixture; rollout file written with deadline.
23. A notice or an ack of ours never closes another obligation (both exclusion sets, each disabled alone to prove it matters); a progress message does not close; a reply about another subject does.
24. A profile persisted before the upgrade gains the op after migration, and an inbound notice from that peer is accepted.
25. An ack skipped by the rate limiter creates no obligation; the 101st open one expires the oldest and reports it.
26. `waitForReply` is still waiting after a notice arrives, on each of the four receive paths.
27. Two peers reusing one inbound id: closing one leaves the other open.
28. 100 new paired fingerprints each owed a notice, plus one established peer: the established peer's is sent in the first hour.
29. Capability: both constructors advertise it; in-band record used; presence without the string deletes it; unknown suppresses and is logged.
30. Sweep wedged (timer stubbed): attention item raised and sweep restarted by the separate timer.
31. Stuck reap-recovery entry: notice goes out 2h after T.
32. Rollout deadline: flips, disables, and extends once, one case each.
33. Store unwritable: the ack still goes out, degradation reported, no obligation.

## Open questions

- Echo's 3-inbound/465-outbound figure is his measurement and has not been re-checked here.

## Out of scope

The shared per-thread ledger (gap D) is a separate, later spec, written only if this one leaves
a real need. See THREADLINE-THREAD-LEDGER-SPEC.md (v0, superseded for F/H by this document).

## Still owed

Echo's review of v4, spec-converge round 3, and the ELI16 overview.

## v4 change log (2026-11-23, partial)

Settled in this revision, against docs/specs/reports/promised-reply-round2/:
- N1 (per-thread log cannot hold obligations): own event store (§1); close check reads the
  canonical outbox (decision 3).
- N2 (trust levels): `verified` and above, `autonomous` added, `invite` removed, profile
  backfill via PostUpdateMigrator (decision 7).
- N4 (unbounded open set, hot-path append): per-peer cap of 100, skipped acks create nothing,
  enqueue-and-single-writer append (§1).
- N8 (no degradation signal): DegradationReporter on write failure and sweep throw (§1).
- N10 (`ackedByMachine`): replaced by `ownerMachineId` with holder semantics (§1, §2).
- S-D4 (peer-chosen id aliasing): key is (peer, threadId, inboundMessageId), route carries all
  three (§1).
- D8 multi-machine: now holder-local, with the failover cost stated (§2).

Settled 2026-12-01 (INT = integration-scalability, SEC = security-adversarial, LES = lessons-aware;
all three reports number from N1, so the prefix matters):
- INT N3: no pin, no notice (decision 6). INT N5: reply claims (decision 3). INT N6/N11: tests
  23-25. INT N7, SEC N8, LES N2: the deadline acts (§9). INT N9: limiter not reused, reason given
  (decision 6). INT section C, SEC N3(b), LES N1: capability source decided (decision 9).
- SEC D9 and N2: close is accident prevention only, and a silent close has to be shown (§7).
  SEC N1: reserved slots, and strangers cannot reach the caps (§3). SEC N3(a): decision 10.
  SEC N4, LES N3: one writer, one machine (§2). SEC N5: `text` dropped (decision 4). SEC N6:
  non-deferred path records nothing (decision 1). SEC N7: no new log kind (§4). SEC N9: §3.
  SEC P3: §6. SEC P4: §8.
- LES N4: supervision and index (§3). LES N5: test rules. LES N6: evaluator and loopback (§9).
  LES N7: bounded hold, expiry counts. LES N8: decision 8. LES N9: decision 3. LES N10: §7.
  LES N11: §8, §10.

Accepted, with the cost stated where it is decided: no notice to unpinned or older peers; no
notice after a holder failover; a reply about another subject can close an obligation.

Choices a round-3 reviewer should attack first: the auto-flip to `live`, the 50% suppression
bound, the 10/10 slot split, and whether decision 6 plus decision 9 leave enough reach. Source
was read for decision 9 and for `tryClaimReply`; the other code claims are carried from v3.
