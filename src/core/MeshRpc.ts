/**
 * MeshRpc — the signed, recipient-bound machine-to-machine command layer for the
 * Multi-Machine Session Pool (spec §L0). A thin request/response envelope over the
 * existing authenticated HTTP/tunnel channel carrying a small command set:
 * place / claim / release / transfer / capacity-report / session-status /
 * secret-share.
 *
 * This module is PURE LOGIC — the canonical envelope, the 5-step receipt
 * verification, and the per-command RBAC gate. Crypto (Ed25519 sign/verify), the
 * nonce store, the peer registry, and the router/ownership reads are injected as
 * seams so the dangerous parts (recipient-binding, replay, authorization) are
 * unit-testable with in-memory fakes. The HTTP transport + production wiring sit
 * on top and call these functions.
 *
 * Two independent gates protect every command (spec §L0 Invariant):
 *   (a) verifyEnvelope — WHO sent it: a valid Ed25519 signature from a registered
 *       peer of the same agent, cryptographically bound to THIS recipient, fresh
 *       (unseen nonce) and timely (timestamp within tolerance).
 *   (b) checkCommandRBAC — whether they MAY issue it: the per-command role check
 *       (place/transfer → router; claim → placement-target or failover-router;
 *       release → owner or failover-router; reports/secret-share → any peer).
 * The CAS (§L3) is the final correctness fence; these gates refuse an
 * unauthorized command at the door, before any state read/write.
 */

export type MachineId = string;

import { meshFenceRefusesFrom } from './meshVerbFenceClass.js';

export { createExactInstallHandler, observedRelease } from './meshExactInstall.js';

export type HolderRequest =
  | { operation: 'placement'; topic: string }
  | { operation: 'transfer'; topic: string; to: string; confirm: boolean; confirmationChallenge?: string }
  | { operation: 'bring-back'; conversation: string; confirm: boolean }
  | { operation: 'unpin'; topic: string };

export type MeshCommand =
  | { type: 'holder-request'; request: HolderRequest }
  | { type: 'install-exact'; version: string }
  | import('./topicProfileTokenCheck.js').ProfileTokenCheckCommand
  | import('../intentAlignment/SourceKeyExchange.js').IntentSourceKeyCommand
  | { type: 'notification-preference'; intent: import('../messaging/NotificationPreferences.js').NotificationPreferenceIntent }
  | import('../messaging/telegram-origin/OriginMesh.js').OriginMeshCommand
  | { type: 'place'; session: string; machine: MachineId }
  | { type: 'claim'; session: string; epoch: number; failover?: boolean }
  | { type: 'release'; session: string; epoch: number; failover?: boolean }
  | { type: 'transfer'; session: string; target: MachineId }
  | {
      /** Recipient-encrypted live delivery-ledger custody carried source→target during drain. */
      type: 'inbound-delivery-transfer';
      session: string;
      sourceEpoch: number;
      transferEpoch: number;
      transfer: import('./InboundDeliveryStore.js').EncryptedDeliveryTransfer;
    }
  | {
      type: 'deliverMessage'; session: string; messageId: string; payload: unknown; ownershipEpoch: number;
      /** The message's TopicMemory row (context-budget §14 relay-path carrier). An older peer ignores it. */
      row?: unknown;
      /**
       * Files by attachment id (native-conversation-base §3c). Never a path; validated on receipt by
       * `parseInboundMediaField`. An older peer ignores it and injects the payload's path-free sentence.
       */
      media?: unknown;
    }
  | {
      /** Signed cross-machine carrier into the existing A2A inbox accept boundary. */
      type: 'a2a-inbox-deliver';
      targetAgent: string;
      text: string;
      topicId: number;
      senderAgent: string;
      senderBotId: string;
    }
  | {
      // A2A cross-machine route (docs/specs/a2a-cross-machine-route.md §2): a
      // relay STANDBY of mine hands one send to my machine that holds the relay
      // connection. Registered-peer class — the envelope proves a machine of
      // mine sent it, which can already speak as the agent, so the verb adds no
      // authority. The HANDLER is the gate: it refuses when the feature is off
      // or when this machine is itself a standby, and otherwise runs the
      // complete ordinary relay-send route. Reply references are recording metadata:
      // checks keyed on the sending session ran on the sender, never the holder.
      // originSessionName is deliberately absent.
      type: 'a2a-relay-forward';
      targetAgent: string;
      /** The sender's own nickname resolution; the holder cannot re-resolve the name. */
      resolvedFp?: string;
      body: string;
      messageId: string;
      threadId?: string;
      resend: boolean;
      inReplyTo?: string;
      inReplyToIds?: string[];
      originTopicId?: number;
      purpose?: string;
    }
  | {
      // a2a-required-acknowledgment D4: a relay STANDBY hands one kinded ack to my
      // machine holding the relay. A verb of its own, because the chat forward carries
      // only a chat body: a mixed-version holder would send a summary as a real
      // message. Registered-peer class; the HANDLER is the gate (feature on, holder
      // not a standby, capability). A holder without the verb refuses it, and the
      // standby's pending row stays pending until it expires.
      type: 'a2a-relay-forward-ack';
      peerFp: string;
      ack: { kind: string; state?: string; reason?: string; refMessageIds: string[]; summary?: string };
      text: string;
      threadId?: string | null;
      triggerEncrypted: boolean;
      ackKinds?: number | null;
    }
  | {
      // A2A cross-machine route §5: the relay holder asks the machine that has a
      // topic's live session to type a reply into it. Registered-peer class —
      // the RECEIVER decides from its own live session for the topic, injects
      // with the confirmed paste, and never spawns or moves the topic. Replay
      // is refused by the envelope nonce guard; each ask is one attempt.
      type: 'a2a-topic-reply-inject';
      topicId: number;
      text: string;
      messageId: string;
      threadId: string;
    }
  | {
      // Chief of Staff action protocol (docs/specs/chief-of-staff-topic.md §2.4): the lease
      // holder routes ONE claimed action to the conversation's OWNERSHIP machine. Registered-
      // peer class — the envelope proves a machine of mine sent it; the HANDLER is the gate:
      // it verifies the INNER holder signature against the current lease holder + a fresh
      // renewal, re-checks ownership, the open-intent rule, the stand-down list and the
      // dedupe index under the conversation lock, and refuses when the feature is off.
      type: 'cos-action';
      conversationKey: string;
      action: 'restart-inject' | 'restart-run' | 'redirect' | 'close' | 'mirror-status';
      leaseEpoch: number;
      sequence: number;
      holderMachineId: string;
      holderSignature: string;
      claimedAt: string;
      payload: { text?: string; durationHours?: number; momentumWakeId?: string; momentumEpisodeKey?: string };
      /** Project Momentum S10 §7.2: which rule admitted the attempt (signed inside the canonical command). */
      admittedBy?: 'none' | 'chain' | 'floor' | 'backoff';
    }
  | {
      // Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md §5): the capturing machine tells the
      // lease holder a turn end needs a wake pass for this conversation. Carries only the key and is never authority:
      // the holder re-reads the union and runs tickOne. Registered-peer class; rate-limited by the sender.
      type: 'momentum-turn-end';
      conversationKey: string;
    }
  | {
      // A verified person's stop for a conversation this machine runs (src/core/ConversationStopElsewhere.ts).
      // Registered-peer class; the handler is the gate: the sender must be the lease holder, the person our
      // verified owner, the conversation ours, the message under two minutes old. No message text travels.
      type: 'conversation-stop';
      topicId: number;
      chatId: number;
      messageId: number;
      fromUserId: number;
      sentAt: number;
      mode: 'end' | 'interrupt';
      ask?: boolean;
    }
  | {
      // Project Momentum S10 §6: one stopgap action (a wake, or an Enter / Tab press) routed to the binding's OWNING
      // machine's intake, which picks S7 or S10 behaviour when it executes. Registered-peer class; the handler is the
      // gate (it refuses when the feature is off here, when this machine does not own the session, and every S10 rule).
      type: 'momentum-stopgap';
      conversationKey: string;
      action: 'wake' | 'enter' | 'tab';
      seq: number;
      idleStartMs?: number;
      subject?: string;
      body?: string;
      toSession?: string;
      toMachine?: string;
    }
  | {
      // Chief of Staff §2.4 step 4: the holder asks the owner to SETTLE an open intent (find
      // the receipt by idempotency key ⇒ started, else tombstone ⇒ rejected). The holder may
      // write `lost` only after this answers. Same class and gate as cos-action.
      type: 'cos-settle';
      conversationKey: string;
      intentKey: string;
      holderMachineId: string;
      holderSignature: string;
    }
  | {
      // WS1.2 drain signal (MULTI-MACHINE-SEAMLESSNESS-SPEC): the transfer
      // planner (router authority) tells the CURRENT owner of `session` to
      // drain its live session because a transfer to `target` is in flight.
      // Epoch-bound to the specific transfer (`ownershipEpoch` = the sender's
      // observed epoch; the receiver's CAS to transferring re-validates it, so
      // a stale or replayed drain dies at the fence). Router-only RBAC with
      // its OWN refusal reason (`drain-unauthorized`) — reach ≠ authority: the
      // receiver still re-validates ownership + epoch before acting. An old
      // peer without the handler 501s (`no-handler`) and the sender degrades
      // to today's idle-closeout-only transfer.
      type: 'drain';
      session: string;
      target: MachineId;
      ownershipEpoch: number;
    }
  | {
      // U4.4 lease hand-back offer (docs/specs/u4-4-lease-handback.md, R-r2-2):
      // the CURRENT lease holder offers the serving lease BACK to the F4
      // preferred captain, carrying the SIGNED, epoch-bound, TTL-bounded,
      // SINGLE-USE consent token the target presents at acquire time (the
      // `handbackOpts` branch of FencedLease.canAcquire). RBAC: its OWN case,
      // default-deny — ONLY the machine currently holding the serving lease may
      // send it (verified against the live lease, mirroring the drain verb's
      // role-checked posture). Typed handler responses: `accept` /
      // `declined:churn-latched` / `declined:quota` / `declined:legacy-peer`;
      // on timeout/silence the holder KEEPS HOLDING (claim-before-release — a
      // failed hand-back can never leave zero holders). Replay: rides the
      // standard envelope nonce guard AND the single-use consent token — a
      // replayed offer never re-authorizes a second claim. Version skew: an old
      // peer without the verb fails closed (403/`no-handler`); the sender
      // classifies that as peer-cannot-hand-back and STOPS re-offering for the
      // episode (degrade to today's sticky behavior, never hammer an old peer).
      type: 'handback-offer';
      proposedEpoch: number;
      consentToken: import('./FencedLease.js').HandbackConsentToken;
      expiresAt: string;
    }
  // signed-helper-placement: start one topicless helper on the recipient. The origin is the VERIFIED
  // envelope sender (never a field); `requestId` is scoped to (origin, recipient) and bound to the
  // normalized fields on the receiver's durable row, so an exact duplicate answers the recorded
  // outcome and reuse with other fields is refused. The handler runs this machine's ordinary
  // admission and never re-forwards. An older peer answers `claim-unauthorized` (nothing starts).
  | import('./signedHelperPlacement.js').HelperPlacementCommand
  | { type: 'capacity-report' }
  // identity-security piece 2b §6: keep the owner record in step. The receiver judges every entry itself
  // with the 2a evaluator, so the command carries no authority of its own.
  | import('./ownerRecordSync.js').OwnerRecordPushCmd
  | import('./ownerRecordSync.js').OwnerRecordPullCmd
  | { type: 'machine-care-control'; action: 'skip' | 'unskip' }
  | { type: 'machine-care-control'; action: 'window'; window: { start: string; end: string } | null }
  | { type: 'session-status'; session?: string; invitePins?: import('../threadline/InvitePins.js').Offer }
  | { type: 'secret-share'; encrypted: string }
  // org-pack-and-join §Multi-machine: a validated organization pack change for the same agent's other machines.
  | { type: 'org-state-pull' }
  | { type: 'org-forward'; forward: import('../server/orgPackRoutes.js').OrgForwardOp }
  | { type: 'org-apply'; membership: import('./OrgPackStore.js').Membership; bundle: import('./OrgPack.js').OrgBundle | null; op?: 'hold' | 'member-side' | 'published-elsewhere'; memberSide?: import('./OrgMemberSide.js').MemberSideExport; publishedOrgId?: string; publishedOn?: string }
  // a2a-single-agent-identity §1.2 — the two AGENT-identity verbs. Structurally separate from
  // `secret-share` (credential-class payload, signed responses, own serving refusals).
  | { type: 'agent-identity-observe'; agentName: string; requesterNonce: string }
  | { type: 'agent-identity-request'; agentName: string; expectedFingerprint: string; requesterNonce: string }
  | { type: 'ssh-bootstrap-advert'; advert: import('./SshBootstrapAdvert.js').SshBootstrapAdvert }
  | { type: 'recovery-enrollment-advert' }
  | { type: 'ssh-proof-publish'; proof: import('./MutualSshVerifier.js').DirectionalSshProof }
  | {
      // WS5.2 R7a/R7(c) — per-account SPEND-SLICE renewal (account follow-me).
      // OPERATOR-MANDATE-GATED with its OWN `checkCommandRBAC` case — deliberately
      // NOT the "any registered peer" read/observe class (R3a/R6a discipline): a
      // borrowed account is a money/quota credential, so a slice may be issued ONLY
      // to a machine the operator's mandate names. A requesting VM asks the FENCED
      // lease holder to renew its slice; the holder (via SliceIssuer) verifies the
      // grant is live + a slice remains within `maxSpend` before issuing. A
      // non-holder receiving it MUST NOT issue (only the fenced single-writer
      // issues) — that refusal lives in the handler/SliceIssuer, the RBAC gate here
      // only proves the requester is mandate-authorized. The verb is rate-capped +
      // coalesced + P19-breaker-protected on the REQUESTER side (SliceRenewalControl)
      // so worst-case RPC rate is O(per-account-cap), not O(N).
      type: 'slice-renew';
      mandateId: string;
      accountId: string;
      requestingMachineFp: string;
      amount: number;
      expiresAt: number;
    }
  | {
      // WS5.2 R4a / R1 — ONE-DASHBOARD cross-machine account-follow-me mandate DELIVERY.
      // The operator issues the account-follow-me mandate (PIN-gated) on their SINGLE dashboard,
      // then delivers it to the TARGET machine via this verb so the target's enroll-start route
      // can honor it — WITHOUT the operator ever opening the target's own dashboard.
      //
      // NOT the "any registered peer" read class — it carries a credential-adjacent authorization.
      // But the REAL gate is NOT a role check at the RBAC layer: a delivered mandate is trusted
      // ONLY when the R4a asymmetric issuance signature in the carried PortableMandate verifies, IN
      // THE HANDLER, against THIS machine's REGISTERED operator-machine Ed25519 key + the
      // AUTHENTICATED sender fingerprint (Know Your Principal — a name in the payload is never
      // trusted; the §3.1a local HMAC proof is local-only and cannot ground a peer's mandate).
      // The RBAC case therefore proves only that the sender is a registered ACTIVE peer
      // (verifyEnvelope already did the Ed25519 + recipient-binding + nonce checks); the handler
      // fails CLOSED on any verification failure and NEVER persists an unverified mandate.
      type: 'account-follow-me-mandate-deliver';
      /** The R4a-signed bundle: the mandate + its asymmetric issuance signature. */
      portable: import('../coordination/AccountFollowMeMandateBridge.js').PortableMandate;
    }
  // Start, finish or cancel an account sign-in on this machine (src/core/followMeAction.ts). Same gate as the
  // mandate above; the handler calls this machine's own route, which keeps every check it has.
  | import('./followMeAction.js').FollowMeActionCommand
  // Pool Dashboard Streaming (POOL-DASHBOARD-STREAM-SPEC §2.3): a peer asks this
  // machine to mint a single-use bearer ticket so it may open a /pool-stream WS
  // and watch `session`. Read/observe class — minting a ticket discloses
  // nothing; the ticket is consumed once, and any keystrokes are gated
  // serving-side by allowRemoteInput (default off).
  | { type: 'pool-stream-ticket'; session: string }
  | {
      // Coherence-journal replication transport (COHERENCE-JOURNAL-SPEC §3.4).
      // Read/observe class — any registered peer may issue it (same RBAC as
      // capacity-report/session-status). All three optional shapes ride one verb:
      //   • advert  — what the sender holds per stream (delta-request hint).
      //   • request — "serve me your own <kind> from > fromSeq" (first-hop).
      //   • batch   — durably-flushed own-stream entries the sender is pushing.
      type: 'journal-sync';
      invitePins?: import('../threadline/InvitePins.js').Page;
      advert?: Record<string, Record<string, { incarnation: string; lastSeq: number }>>;
      request?: { machineId: string; kind: string; fromSeq: number };
      batch?: { kind: string; incarnation: string; entries: unknown[]; oldestRetainedSeq?: number }[];
    }
  | {
      // Commitments-coherence read replication (COMMITMENTS-COHERENCE-SPEC
      // §3.2). Read/observe class — serves OWN commitment records as
      // seq-windowed delta pages (lastMutatedSeq > sinceSeq), incarnation-
      // fenced, per-field credential-shape redacted. First-hop: the receiver
      // binds the replica to the AUTHENTICATED sender and rejects rows
      // claiming other machines.
      type: 'commitments-sync';
      request: { sinceSeq: number; incarnation?: string };
    }
  | {
      // Single-origin store-snapshot pull (multi-machine-replicated-store-
      // foundation §6.1/§6.3). Read/observe class — the HOLDER serves a
      // single-origin snapshot of (store) it AUTHORED (origin === the serving
      // machine; §6.1 anti-forgery holds end-to-end exactly as first-hop binding
      // does on the tail path). The recovering machine requests its OWN-namespace
      // recovery of one origin at a time; the receiver re-validates that every
      // record's origin === the authenticated sender (validateWireSnapshot) before
      // landing anything — a cross-origin record rejects the WHOLE snapshot
      // (quarantined as untrusted-origin), never landed. The build runs OFF the
      // event loop in a worker (instar#1069); a flapping peer is served a cached
      // snapshot (breaker-gated, §6.3). The HANDLER stays dark unless the store is
      // enabled — an old peer / a dark store 501s (no-handler) and the caller
      // falls back to a from-genesis tail (the legacy behavior).
      type: 'state-snapshot';
      request: { store: string };
    }
  | {
      // Preferences-pool read replication (MULTI-MACHINE-SEAMLESSNESS-SPEC
      // §WS2.1). Read/observe class — serves OWN learned-preference records as
      // seq-windowed delta pages (lastMutatedSeq > sinceSeq), incarnation-
      // fenced, `learning`-field credential-shape redacted. First-hop: the
      // receiver binds the replica to the AUTHENTICATED sender and rejects rows
      // claiming other machines. Advisory signals, never authority.
      type: 'preferences-sync';
      request: { sinceSeq: number; incarnation?: string };
    }
  | {
      // Orders come back (docs/specs/orders-come-back.md, "Where orders live"):
      // every order write goes to the writer-lease holder. verifyEnvelope proves
      // the sending machine; the handler copies that proven sender into the
      // payload, so an issuer counts as verified only when the envelope proved
      // its origin. hop is always 1: a forwarded write is never forwarded again.
      type: 'order-write';
      payload: {
        op: 'create' | 'events' | 'adopt-mark';
        orderId: string;
        block?: unknown;
        events?: unknown[];
        patch?: Record<string, unknown>;
        userRequest?: string;
        hop: 1;
        origin: string;
        adoptedBy?: string;
      };
    }
  | {
      // correction-write (src/core/correctionWrite.ts). One of four writes on one of this machine's own correction
      // cases, asked for by a registered same-operator peer. The handler calls this machine's own route, which decides.
      type: 'correction-write';
      action: import('./correctionWrite.js').CorrectionWriteAction;
      id: string;
      body: Record<string, unknown>;
    }
  | {
      // owner-release (src/core/ownerRelease.ts). A session of a registered same-operator machine names the owner's
      // message that allows one saved sign-in. The lease holder looks it up in its own record and answers yes or no.
      type: 'owner-release';
      request: import('./ownerRelease.js').OwnerReleaseRequest;
      session: string;
    }
  | {
      // Commitments-coherence owner-routed MUTATION (COMMITMENTS-COHERENCE-
      // SPEC §3.4). NOT read/observe class — this verb has its OWN RBAC case
      // below. verifyEnvelope (registered peer + signature + recipient
      // binding + nonce) is the SOLE authority by design; the owner's CAS
      // state machine re-validates every transition (mesh adds reach, not
      // authority), and the durable owner-side opKey window is the replay
      // control beyond the 60s nonce window.
      type: 'commitment-mutate';
      payload: {
        origin: string;
        id: string;
        op: 'deliver' | 'withdraw' | 'resume' | 'patch-beacon' | 'probe' | 'transition';
        args?: Record<string, unknown>;
        opKey: string;
        requestedAt: string;
        callerMachineId: string;
        observedStatus?: string;
      };
    }
  | {
      // Topic-profile transfer carrier (TOPIC-PROFILE-SPEC §5.3): the
      // pull-at-ACQUIRE batched profile fetch. Read/observe class — serves
      // this machine's OWN per-topic profile entries (current + dry-run
      // shadow; provenance travels verbatim as PEER-ASSERTED) to a
      // registered peer that just acquired the named topics. One batched
      // command carries ALL topics acquired from this peer (§5.3 batch
      // bound — never N per-topic requests). The RECEIVER revalidates every
      // field through the §10.2 closed-enum clamp before the entry can
      // persist or drive a launch — this verb adds reach, never authority.
      type: 'topic-profile-pull';
      topics: string[];
    }
  | {
      // Moved-conversation history (session-pool-signed-history). Read/observe class:
      // the lease holder serves its OWN recent messages for one topic to a registered
      // same-operator peer. Exists so a move needs no shared bearer token.
      type: 'topic-history-pull';
      topic: number;
      limit?: number;
      // native-conversation-any-machine-access §3d item 4: the pool History shape. Whole rows with
      // their ids, provenance and origin join, up to 100 per page, a 512 KiB cap, an older-page
      // cursor, and the oversized-row continuation (`row` + `byteFrom`). The answer echoes `shape`.
      shape?: 'pool';
      before?: number;
      beforeMessageId?: number;
      row?: string | number;
      byteFrom?: number;
    }
  | {
      // native-conversation-any-machine-access §3d item 1. Read/observe class: a registered
      // same-operator peer asks for one page of a session's conversation record (mode
      // 'transcript', for a session recorded on THIS machine, never a path) or for this
      // machine's own session list (mode 'list'). Every transcript answer names the
      // conversations the session served, so the machine answering a person applies the audience.
      // test-machine-version-self-heal A3: read/observe class; a lead taking over reads the
      // previous lead's skew rows and out-of-line episodes; the pool views read every machine's.
      // No bearer fallback exists for this kind.
      type: 'line-episodes-pull';
      pick?: 'both' | 'skew' | 'episodes';
    }
  | {
      // pool-account-view-signed-read. Read/observe class: a registered same-operator peer asks for
      // this machine's own plain account list (GET /subscription-pool, never scope=pool), so the
      // pool account view and the sibling reach need no shared API token. Bearer fallback only on
      // a definite "cannot serve" (poolSignedReads).
      type: 'subscription-pool-pull';
    }
  | {
      // pool-route-get (src/core/poolRouteGet.ts). Read/observe class: a registered same-operator peer
      // asks for ONE of this machine's own read-only GET routes, from an exact allowlist both sides
      // check. The answer is that route's body, read here with this machine's own token and redacted.
      // No bearer fallback exists for this kind: machine tokens are not shared.
      type: 'pool-route-get';
      path: string;
      /** The mark (poolRouteMark) of the answer the asker holds for this path; an older machine ignores it and sends the whole answer. */
      have?: string;
    }
  | {
      type: 'disk-steward-prune';
      machineId: MachineId;
      dryRun: boolean;
      post: boolean;
      requestedBy: { sessionId?: string; topicId?: number } | null;
    }
  | {
      // disk-steward-ack. The lead posted (or could not post) the disk notice it read from this
      // machine's own GET /disk-steward: names that notice and the outcome. The handler applies it
      // only to this machine's own current notice, as POST /disk-steward/posted does.
      type: 'disk-steward-ack';
      postId: string;
      outcome: 'posted' | 'failed' | 'not-delivered';
    }
  | {
      type: 'session-transcript-pull';
      mode: 'transcript' | 'list';
      session?: string;
      before?: number;
      beforeIndex?: number;
      limit?: number;
      full?: boolean;
      row?: { offset: number; index: number };
      byteFrom?: number;
      include?: 'all';
      status?: string;
    }
  | {
      // Relay-path row carrier (context-budget-layered-summaries §14). Read/observe class:
      // a registered same-operator peer asks for this machine's OWN TopicMemory rows of one
      // topic — by seq of the stream this machine carried (a gap), or its recent rows and
      // stream heads (a topic move). Bounded by its handler; the receiver re-validates every row.
      type: 'topic-row-pull';
      topic: number;
      mode: 'seq' | 'recent';
      stream?: string;
      fromSeq?: number;
      toSeq?: number;
      limit?: number;
    }
  | {
      // session-pool-move-nudge. Registered-peer class: "pull placements from me now". Names the
      // claim to look for and grants nothing; ownership crosses only as signed journal entries.
      type: 'ownership-nudge';
      sessionKey: string;
      epoch: number;
      landedAt: number;
    }
  | {
      // interrupted-move-resume (src/core/InterruptedMoveResume.ts). Registered-peer class: a
      // move closed the conversation's session mid-step; "pick it back up". Carries no
      // ownership: the receiver acts only when its OWN record says it owns the conversation
      // at or past claimEpoch, once per (conversation, epoch).
      type: 'interrupted-move-resume';
      sessionKey: string;
      claimEpoch: number;
      fromName?: string | null;
      /** The person's message the cut-off step served (the notice's conversation anchor). */
      inboundMessageId?: string | null;
    }
  | {
      // Duplicate check (session-pool-activation-at-pairing, Change 8). Read/observe class:
      // says only whether this machine holds a live session for one conversation.
      type: 'session-live-probe';
      platform: string;
      platformId: string;
    }
  | {
      // Working-set handoff transport (WORKING-SET-HANDOFF-SPEC §3.2).
      // Read/observe class — the FRESH manifest computed per request is the
      // allowlist (own jailed working files only; no generic file-read
      // surface). Chunked: every response ≤ pullMaxBatchBytes (1 MiB default).
      //   • manifestOnly — list the topic's working set (entries + flags).
      //   • want         — serve content chunks at the given offsets.
      type: 'working-set-pull';
      topic: number;
      manifestOnly?: boolean;
      want?: { relPath: string; offset: number }[];
    }
  // App media copying (mobile-native-chat-media §4.12). Read/observe class: serves OWN blobs that
  // an unpurged local event references (≤ 1 MiB slices), this machine's held-hash inventory, or a
  // nudge asking it to pull hashes a peer holds alone. The receiver verifies length and SHA-256
  // before keeping a byte, so the verb carries reach, never authority.
  | import('./AppMediaReplicator.js').AppMediaPullCommand
  // The nightly backup copy (backup-off-machine-copy): an offer, and the pieces of the pack this machine offered to the asker.
  | import('./BackupSecondCopy.js').BackupCopyCommand
  | {
      // WS4.4 "links that survive machine boundaries"
      // (MULTI-MACHINE-SEAMLESSNESS-SPEC §WS4.4). The tunnel-fronting machine
      // asks the HOLDER to serve a private view it actually holds. The
      // verifyEnvelope gate proves WHICH fronting machine is asking (the
      // authenticated sender — used as the expected assertion issuer); the
      // carried `assertion` is the audience-bound (holder fp + view id + method),
      // single-use, short-TTL attestation that the END USER authenticated at the
      // fronting edge. The holder verifies the assertion AND applies its own
      // per-view authorization (it makes the decision; the fronting machine is a
      // dumb relay). Read/observe class — serving OWN held views to a registered
      // same-operator peer, gated by the user-auth assertion the handler checks.
      // Two probe shapes ride one verb:
      //   • probeOnly  — "do you hold this view?" (holder resolution fan-out;
      //                  NO assertion required — discloses only existence to a
      //                  registered peer, never the body).
      //   • assertion  — present → serve the rendered body if the assertion
      //                  verifies and the holder authorizes.
      type: 'pool-view-fetch';
      viewId: string;
      method: string;
      probeOnly?: boolean;
      assertion?: unknown;
    }
  | {
      // docs/specs/backup-email-sending.md (Who sends): a standby forwards an email to the lease holder, the one
      // voice. Carries a session's one-off or a standby-fired report; `id` is the caller's idempotency id, so a
      // re-issue after a mesh timeout answers the existing row. The holder runs its own guard, outbox, budget and
      // queue, and re-checks the fallback topic's readers itself. Mutating: the handler is the gate.
      type: 'email-send-forward';
      id: string;
      kind: 'report' | 'one-off';
      subject: string;
      text: string;
      topicText: string;
      fallbackTopicId: number | null;
      jobSlug?: string;
    }
  | {
      // One approved task step (src/core/trustJourney/taskStep.ts): a machine asks the lease holder whether its step is
      // approved, or reports it finished. The envelope proves the machine; the holder decides from its own records.
      type: 'task-step';
      request: import('./trustJourney/taskStep.js').TaskStepRequest;
      conversation: string;
    }
  // ── Gemini pay-per-use lane (docs/specs/gemini-payg-metered-lane.md §6) ──
  // One designated machine spends; every other machine forwards to it. All five are
  // registered-peer class: verifyEnvelope proves the sending machine, and each handler
  // is the real gate (the holder re-runs its own route guards, the money chokepoint,
  // and the result-token check; stop actions can only ever REDUCE money).
  | {
      // Any peer → the holder: run one metered call. `op` is set by the ORIGIN server
      // route, never by a request body. Idempotent by callId (the holder's ledger).
      type: 'metered-gemini-call';
      op: 'spec-review' | 'second-opinion' | 'release-proof-forward';
      originMachine: string;
      session: string;
      callId: string;
      requestSha256: string;
      /** sha256 of the origin-generated result token (the token never travels here). */
      resultTokenHash: string;
      payload: Record<string, unknown>;
    }
  | {
      // The origin → the holder: poll a forwarded call. Without the token: not-yours.
      type: 'metered-gemini-result';
      callId: string;
      resultToken: string;
    }
  | {
      // Any peer → the holder: freeze / lower / disable a caller / lower a share. Only
      // ever reduces money; the holder applies it through its own reduce-only mutators.
      type: 'metered-stop-action';
      action: 'freeze' | 'lower' | 'disable-caller' | 'lower-share';
      keyRef: string;
      requestId: string;
      params?: Record<string, unknown>;
    }
  | {
      // The holder → any peer: lease confirmation. The peer echoes the nonce and reports
      // the designation it has seen. Read-class.
      type: 'designation-echo';
      keyRef: string;
      designationEpoch: number;
      nonce: string;
    }
  | {
      // The holder → any peer: vault key NAMES only (never values). Read-class; the
      // go-live precondition that the key is on the designated machine only.
      type: 'secret-names';
    }
  | {
      // Any peer → the machine a go-live proposal names: render the `gemini-payg-setup`
      // plan THERE (§8 "A request from another machine is forwarded there"). Rendering
      // is not authority (the PIN commit on that machine is); read-class.
      type: 'gemini-payg-setup-render';
    }
  // ── Project Momentum S11, the daily purpose review (docs/specs/project-momentum-s11-purpose-review.md §8, §12) ──
  | {
      // The lease holder → the destination session's machine: take one brief into custody. Router-only. The handler
      // also pulls the lease and accepts only from the holder its freshly pulled lease names at `epoch`; dedupe is on
      // `briefId` alone (the envelope nonce only authenticates this call).
      type: 'purposeBrief';
      briefId: string;
      slotId: string;
      epoch: number;
      destinationSession: string;
      conversationKey: string;
      envelope: string;
      envelopeHash: string;
      recordRevision: number;
      builtFrom: { epoch: number; ownerMachine: string; audienceAccess: string; recordRevision: number };
    }
  | {
      // The receiving machine → the lease holder: does this held brief still stand? Registered-peer class at RBAC (the
      // asker is not the router); the holder's handler answers only while it holds the lease, and its answer carries
      // the holder's own signature over the answer and `requestNonce`, which the asker verifies against the holder its
      // freshly pulled lease names (case 129).
      type: 'purposeBriefCurrent';
      briefId: string;
      requestNonce: string;
    }
  | {
      // The lease holder → each paired peer: does your committed replica hold this spend reservation? Router-only.
      type: 'purposeSpendHeld';
      day: string;
      /** Every 10-cent block of one call's reservation: one acknowledgement covers the whole reservation. */
      blockIds: string[];
      holder: string;
    };

export interface MeshEnvelope {
  sender: MachineId;
  recipient: MachineId;
  command: MeshCommand;
  epoch: number;
  nonce: string;
  timestamp: number; // wall-clock ms
  signature: string;
}

/** The canonical bytes the signature covers — field-ordered, recipient included. */
export function canonicalizeEnvelope(
  e: Pick<MeshEnvelope, 'sender' | 'recipient' | 'command' | 'epoch' | 'nonce' | 'timestamp'>,
): string {
  return JSON.stringify([e.sender, e.recipient, e.command, e.epoch, e.nonce, e.timestamp]);
}

/** Build + sign an outgoing command envelope naming THIS sender + the recipient. */
export function signEnvelope(
  parts: { sender: MachineId; recipient: MachineId; command: MeshCommand; epoch: number; nonce: string; timestamp: number },
  sign: (canonical: string) => string,
): MeshEnvelope {
  return { ...parts, signature: sign(canonicalizeEnvelope(parts)) };
}

export type VerifyReason =
  | 'ok'
  | 'wrong-recipient'
  | 'signature-invalid'
  | 'unknown-sender'
  | 'replayed-nonce'
  | 'stale-timestamp';

export interface VerifyEnvelopeDeps {
  /** This machine's id — the envelope's `recipient` MUST equal it. */
  selfMachineId: MachineId;
  /** Verify the Ed25519 signature over `canonical` against `sender`'s REGISTERED key. */
  verify: (canonical: string, signature: string, sender: MachineId) => boolean;
  /** Is `sender` a registered peer machine of THIS agent? */
  isRegisteredPeer: (sender: MachineId) => boolean;
  /** Has this nonce been seen for `sender` (replay guard, NonceStore-backed)? */
  seenNonce: (sender: MachineId, nonce: string) => boolean;
  /** Wall clock (injectable). */
  now: () => number;
  /** Max |now - timestamp| (ms). Default 30000. */
  clockToleranceMs?: number;
}

/**
 * The 5-step receipt verification (spec §L0), evaluated IN ORDER. Pure: it does
 * NOT record the nonce — the caller records it ONLY on a fully-accepted command
 * (after RBAC), so a rejected command never burns a nonce.
 */
export function verifyEnvelope(env: MeshEnvelope, deps: VerifyEnvelopeDeps): { ok: boolean; reason: VerifyReason } {
  const tol = deps.clockToleranceMs ?? 30000;
  // (1) recipient-bound: a command signed for A cannot be replayed to C.
  if (env.recipient !== deps.selfMachineId) return { ok: false, reason: 'wrong-recipient' };
  // (2) signature valid for the claimed sender's registered key.
  if (!deps.verify(canonicalizeEnvelope(env), env.signature, env.sender)) return { ok: false, reason: 'signature-invalid' };
  // (3) sender is a registered peer of this agent.
  if (!deps.isRegisteredPeer(env.sender)) return { ok: false, reason: 'unknown-sender' };
  // (4) nonce unseen (replay guard).
  if (deps.seenNonce(env.sender, env.nonce)) return { ok: false, reason: 'replayed-nonce' };
  // (5) timestamp within tolerance.
  if (Math.abs(deps.now() - env.timestamp) > tol) return { ok: false, reason: 'stale-timestamp' };
  return { ok: true, reason: 'ok' };
}

export type RbacReason =
  | 'ok'
  | 'not-router'
  | 'claim-unauthorized'
  | 'release-unauthorized'
  | 'drain-unauthorized'
  | 'slice-renew-unauthorized'
  | 'mandate-deliver-unauthorized'
  | 'handback-offer-unauthorized';

export interface RbacDeps {
  /** The machine currently holding the router lease (verify-on-read, §L1), or null. */
  routerHolder: () => MachineId | null;
  /** The current owner machine of a session, or null. */
  ownerOf: (session: string) => MachineId | null;
  /** The machine the router last assigned (via place/transfer) for a session, or null. */
  placementTargetOf: (session: string) => MachineId | null;
  /**
   * WS5.2 R7a — the operator-mandate gate for the `slice-renew` verb. Returns true ONLY when the
   * authorizing mandate authorizes (sender, accountId, requesting fingerprint) for account follow-me
   * — deny-by-default. INJECTED so the dangerous authority decision is a real check, never an
   * inherit. ABSENT ⇒ the verb is refused (fail-closed): on a build without the seam wired, a
   * slice-renew can never be authorized. Mirrors the deny-by-default discipline of R3a/R4a.
   */
  authorizeSliceRenew?: (args: {
    sender: MachineId;
    mandateId: string;
    accountId: string;
    requestingMachineFp: string;
  }) => boolean;
  /**
   * WS5.2 R4a — the gate for `account-follow-me-mandate-deliver`. Returns true ONLY when account
   * follow-me is ENABLED on this machine AND the sender is THIS machine's trusted operator machine
   * (the verified-operator binding). Deny-by-default: ABSENT ⇒ the verb is refused (fail-closed) —
   * on a build without the seam wired, or on a non-dev/dark agent, a delivered mandate can never be
   * accepted at the gate. This is ONLY the coarse "should I even look at it" gate; the LOAD-BEARING
   * authority is the R4a asymmetric signature verification in the handler, which re-binds to the
   * authenticated sender + registered operator key. Mirrors the deny-by-default discipline of R3a.
   */
  authorizeMandateDeliver?: (args: { sender: MachineId; command?: MeshCommand }) => boolean;
}

/**
 * Per-command authorization gate (spec §L0). A valid signature proves WHO; this
 * proves they MAY. Runs BEFORE any state read/write. `sender` is the verified
 * envelope sender; `command` is its command.
 */
export function checkCommandRBAC(command: MeshCommand, sender: MachineId, deps: RbacDeps): { ok: boolean; reason: RbacReason } {
  const isRouter = deps.routerHolder() === sender;
  switch (command.type) {
    case 'place':
    case 'transfer':
    case 'deliverMessage':
    // S11 (§8, §12): the brief intake and the spend acknowledgement join the deliverMessage family.
    case 'purposeBrief':
    case 'purposeSpendHeld':
      // Router-only (the router forwards inbound messages to the session owner — §L4).
      return isRouter ? { ok: true, reason: 'ok' } : { ok: false, reason: 'not-router' };
    case 'install-exact':
      return isRouter ? { ok: true, reason: 'ok' } : { ok: false, reason: 'not-router' };
    case 'drain':
      // WS1.2: router-only with its OWN refusal reason (spec: "a NEW mesh verb
      // with its own router-only RBAC case"). Only the transfer planner — the
      // lease-holder — may order an owner to drain; a peer (even the transfer
      // TARGET) may not.
      return isRouter ? { ok: true, reason: 'ok' } : { ok: false, reason: 'drain-unauthorized' };
    case 'inbound-delivery-transfer':
      // Only the live owner may hand off ledger custody. The handler additionally
      // checks the transfer epoch and recipient-bound encrypted snapshot.
      return deps.ownerOf(command.session) === sender
        ? { ok: true, reason: 'ok' }
        : { ok: false, reason: 'release-unauthorized' };
    case 'handback-offer':
      // U4.4 (R-r2-2): only the CURRENT lease holder may offer the lease back —
      // verified against the live lease view, default-deny, its OWN refusal
      // reason (mirrors the drain verb's posture). A non-holder — including the
      // preferred captain itself — can never manufacture a hand-back offer;
      // the LOAD-BEARING authority remains the holder-signed consent token the
      // handler verifies at acquire time (this gate is the coarse pre-filter).
      return isRouter ? { ok: true, reason: 'ok' } : { ok: false, reason: 'handback-offer-unauthorized' };
    case 'claim': {
      // The router's assigned target for this session, OR the router on a failover re-place.
      if (deps.placementTargetOf(command.session) === sender) return { ok: true, reason: 'ok' };
      if (isRouter && command.failover === true) return { ok: true, reason: 'ok' };
      return { ok: false, reason: 'claim-unauthorized' };
    }
    case 'release': {
      // The current owner, OR the router during a fenced failover.
      if (deps.ownerOf(command.session) === sender) return { ok: true, reason: 'ok' };
      if (isRouter && command.failover === true) return { ok: true, reason: 'ok' };
      return { ok: false, reason: 'release-unauthorized' };
    }
    case 'slice-renew': {
      // WS5.2 R7a — OPERATOR-MANDATE-GATED, deliberately its OWN case (NOT the
      // "any registered peer" read class). verifyEnvelope already proved WHO; this
      // proves the operator's mandate AUTHORIZES this requester to borrow this
      // account's spend. DENY-BY-DEFAULT: with no `authorizeSliceRenew` seam wired,
      // or when the mandate does not authorize (sender, account, requesting fp), the
      // verb is refused. The FENCED-single-writer "only the lease holder issues"
      // check lives in the handler/SliceIssuer (a non-holder still refuses there);
      // the gate's job is the mandate authorization, before any issuance work.
      const authd = deps.authorizeSliceRenew?.({
        sender,
        mandateId: command.mandateId,
        accountId: command.accountId,
        requestingMachineFp: command.requestingMachineFp,
      }) ?? false;
      return authd ? { ok: true, reason: 'ok' } : { ok: false, reason: 'slice-renew-unauthorized' };
    }
    case 'follow-me-action':
    case 'account-follow-me-mandate-deliver': {
      // WS5.2 R4a — deliberately its OWN case (NOT the "any registered peer" read class). The
      // RBAC gate proves the sender is a registered ACTIVE peer (verifyEnvelope already did the
      // crypto) AND that follow-me is enabled with this sender bound as the operator machine.
      // DENY-BY-DEFAULT: with no `authorizeMandateDeliver` seam wired, or when the sender is not
      // the trusted operator machine / the feature is dark, the verb is refused HERE — before the
      // handler runs. The LOAD-BEARING authority is still the R4a signature re-verification in the
      // handler (this gate is the coarse, fail-closed pre-filter).
      const authd = deps.authorizeMandateDeliver?.({ sender, command }) ?? false;
      return authd ? { ok: true, reason: 'ok' } : { ok: false, reason: 'mandate-deliver-unauthorized' };
    }
    // gemini-payg §6: registered-peer class. The holder's handlers are the gate (route
    // guards + money chokepoint + result token; stop actions are reduce-only).
    case 'metered-gemini-call':
    case 'metered-gemini-result':
    case 'metered-stop-action':
    case 'designation-echo':
    case 'secret-names':
    case 'gemini-payg-setup-render':
    // S11 §8: the asker is the receiving machine, never the router. The holder's handler answers only while it holds
    // the lease and signs its answer; the asker verifies that signature against its freshly pulled lease (case 129).
    case 'purposeBriefCurrent':
      return { ok: true, reason: 'ok' };
    case 'helper-placement':
      // signed-helper-placement: deliberately its OWN case. Any registered ACTIVE peer of this agent
      // may ASK (verifyEnvelope proved signature, recipient binding, nonce and freshness; the fence
      // class `work` keeps the verb from being SENT TO a below-minimum-build machine, and does not
      // stop such a machine from asking). RBAC adds no role
      // check, stated so no reviewer assumes one: the HANDLER is the gate. It refuses while the
      // receiving switch is off and for any verified origin or work weight this machine has not
      // listed, binds the request id to the verified sender and the normalized fields, and
      // runs this machine's own admission (validation, rate limit, caps, resource and framework
      // checks). A capability advert selects transport only and grants nothing here.
      return { ok: true, reason: 'ok' };
    case 'commitment-mutate':
    // correction-write: same posture; this machine's own route re-validates every write.
    case 'correction-write':
    // owner-release: same posture; the holder's own record of the owner's message decides.
    case 'owner-release':
    // order-write: same posture as commitment-mutate; the order store re-validates every write.
    case 'order-write':
    case 'machine-care-control':
    case 'telegram-origin':
    // email-send-forward (backup-email-sending, Who sends): the same posture. verifyEnvelope proves the sending
    // machine; the holder's handler re-runs the credential guard, the readers check on the carried topic, the
    // budget and the owner-only transport, and answers an existing row for a repeated id.
    case 'email-send-forward':
    // task-step: the same posture; the holder decides from its own approval records, for the proven sender only.
    case 'task-step':
      // MUTATING verb, deliberately its OWN case (COMMITMENTS-COHERENCE-SPEC
      // §3.4/§5): any registered peer may issue it under the same-operator
      // posture — meaning RBAC adds NO authorization beyond verifyEnvelope,
      // WHICH IS THE INTENDED SOLE AUTHORITY (stated so no reviewer assumes
      // a role check exists). The owner re-validates every transition through
      // the unchanged commitment state machine; replay is fenced by the
      // durable owner-side opKey window.
      return { ok: true, reason: 'ok' };
    case 'capacity-report':
    case 'session-status':
    // owner-record-push / owner-record-pull (identity-security piece 2b §6): registered-peer class. The
    // handler is the real gate: bounded, rate-limited, and every entry is judged by the 2a evaluator.
    case 'owner-record-push':
    case 'owner-record-pull':
    case 'pool-stream-ticket':
    case 'journal-sync':
    case 'working-set-pull':
    case 'app-media-pull':
    // backup-copy (backup-off-machine-copy): the handler gives pieces only to the machine it offered this pack to, sealed to its key.
    case 'backup-copy':
    // intent-source-key (user-intent-alignment §2): moves a per-source key sealed to the asker's identity key.
    case 'intent-source-key':
    case 'topic-profile-pull':
    case 'topic-profile-token-check':
    case 'session-transcript-pull':
    case 'line-episodes-pull':
    case 'subscription-pool-pull':
    case 'holder-request': // Active siblings only. The recipient must still hold the lease.
    case 'pool-route-get':
    // A registered sibling may request a cache cleanup. The recipient fixes the scope.
    case 'disk-steward-prune':
    case 'disk-steward-ack':
    case 'topic-history-pull':
    case 'topic-row-pull':
    case 'session-live-probe':
    case 'ownership-nudge':
    case 'interrupted-move-resume':
    case 'commitments-sync':
    case 'notification-preference':
    case 'preferences-sync':
    case 'state-snapshot':
    case 'pool-view-fetch':
    case 'secret-share':
    case 'org-apply':
    case 'org-forward':
    case 'org-state-pull':
    case 'ssh-bootstrap-advert':
    case 'ssh-proof-publish':
    case 'recovery-enrollment-advert':
    case 'a2a-inbox-deliver':
    case 'a2a-relay-forward':
    case 'a2a-relay-forward-ack':
    case 'a2a-topic-reply-inject':
    case 'cos-action':
    case 'cos-settle':
    case 'conversation-stop':
    case 'momentum-turn-end':
    case 'momentum-stopgap':
    case 'agent-identity-observe':
    case 'agent-identity-request':
      // agent-identity-observe / agent-identity-request (a2a-single-agent-identity
      // §1.2): registered-peer class — verifyEnvelope already proved a signed,
      // recipient-bound, replay-safe ACTIVE sibling. The HANDLER is the real gate
      // for `request` (typed serving refusals: not-registered, no-usable-identity,
      // fingerprint-mismatch, requester-publishes-identity, rate-limited) and it
      // seals the payload to the requester's REGISTRY encryption key — a key named
      // in the body is never used.
      // a2a-relay-forward / a2a-topic-reply-inject (a2a-cross-machine-route):
      // registered-peer class. Both handlers are the real gate — the forward
      // handler refuses when the feature is off or this machine is a relay
      // standby; the inject handler acts only on its OWN live session for the
      // topic and never spawns.
      // Registered-peer class — any caller here has already passed signed,
      // recipient-bound, replay-safe machine authentication. a2a-inbox-deliver
      // gains NO content authority here: the recipient handler re-validates the
      // target agent and dispatches through the existing A2A marker/role/bot-id
      // allowlist boundary before accepting it.
      // Read/observe class (or e2e-encrypted) — any registered peer (already
      // proven a registered peer by verifyEnvelope). journal-sync joins this
      // class: it serves/applies own-stream coherence-journal deltas, which are
      // self-binding (first-hop sender binding fences forged entries in the
      // applier) — no router/owner role is required. working-set-pull joins
      // it (WORKING-SET-HANDOFF-SPEC §3.2): it serves OWN jailed working
      // files behind a fresh-manifest allowlist (disclosure accepted for
      // registered same-operator peers, §3.1 note); the handler itself stays
      // dark unless replication is explicitly enabled (§3.7 gate).
      // app-media-pull joins it (mobile-native-chat-media §4.12): it serves OWN
      // blobs only while an unpurged local event references them; the puller
      // keeps a copy only when its length and SHA-256 equal the reference.
      // topic-profile-pull joins it (TOPIC-PROFILE-SPEC §5.3): it serves OWN
      // per-topic profile entries — disclosure-only for registered
      // same-operator peers; the receiver revalidates every field (§10.2)
      // before anything persists, so the verb carries reach, not authority.
      // topic-history-pull joins it (session-pool-signed-history): it serves OWN recent
      // messages for one topic, the same disclosure the bearer history route makes to
      // this agent's own machines, capped in count and size by its handler.
      // session-transcript-pull joins it (native-conversation-any-machine-access §3d): it serves
      // OWN session records (the reader's digest, this machine's token and PIN removed) and its own
      // session list, the same disclosure the bearer transcript and /sessions reads made to this
      // agent's own machines; capped by its handler. The audience is applied where a person is answered.
      // topic-row-pull joins it (context-budget §14): it serves OWN TopicMemory rows of one
      // topic (the rows this machine carried, or its recent rows), the same disclosure the
      // deliverMessage carrier already makes to the owner; capped by its handler.
      // pool-view-fetch joins it (MULTI-MACHINE-SEAMLESSNESS-SPEC §WS4.4): the
      // verb is reachable by any registered peer, but its HANDLER is the real
      // gate — it serves a private view body ONLY when the carried user-auth
      // ASSERTION verifies (audience-bound to this holder + this view + this
      // method, single-use, signed by the authenticated sender) AND the
      // holder's own per-view authorization passes. The probeOnly shape
      // discloses only existence (not the body) to a registered peer.
      // state-snapshot joins it (multi-machine-replicated-store-foundation
      // §6.1/§6.3): the HOLDER serves a SINGLE-ORIGIN snapshot of a store it
      // authored to a registered same-operator peer. It is self-binding —
      // origin === the authenticated sender end-to-end, and the recovering
      // machine re-validates every record's origin before landing (a
      // cross-origin record rejects the whole snapshot), so no router/owner role
      // is required; the handler itself stays dark unless the store is enabled.
      return { ok: true, reason: 'ok' };
    default:
      return { ok: false, reason: 'claim-unauthorized' };
  }
}

/**
 * Full acceptance gate: verify (who) THEN RBAC (may). Returns the first failure's
 * reason. The caller records the nonce ONLY when this returns ok (so a rejected
 * command never consumes a nonce). Convenience over verifyEnvelope + checkCommandRBAC.
 */
export function acceptEnvelope(
  env: MeshEnvelope,
  verifyDeps: VerifyEnvelopeDeps,
  rbacDeps: RbacDeps,
): { ok: boolean; reason: VerifyReason | RbacReason } {
  const v = verifyEnvelope(env, verifyDeps);
  if (!v.ok) return v;
  return checkCommandRBAC(env.command, env.sender, rbacDeps);
}

// ── Dispatcher (transport-agnostic: the receive side of MeshRpc) ──────

/** A handler for one command type. Receives the (already-authorized) command, the
 *  verified sender, and the full envelope (for nonce/epoch/timestamp, e.g. the
 *  per-session ownership CAS uses `env.nonce`). */
export type MeshCommandHandler = (command: MeshCommand, sender: MachineId, env: MeshEnvelope) => Promise<unknown> | unknown;

export interface MeshRpcDispatcherDeps {
  verify: VerifyEnvelopeDeps;
  rbac: RbacDeps;
  /** Record a nonce as seen (NonceStore-backed) — called ONLY on full accept. */
  recordNonce: (sender: MachineId, nonce: string) => void;
  /** Per-command handlers. A missing handler → `no-handler` (the command is verified+authorized but unimplemented on this layer). */
  handlers: Partial<Record<MeshCommand['type'], MeshCommandHandler>>;
  /** Audit sink for rejections (SecurityLog). Optional. */
  onReject?: (env: MeshEnvelope, reason: string) => void;
  /** Fires after sender-signature/freshness verification but before RBAC. Used
   * for first-hand liveness/evidence only; it grants no command authority. */
  onVerified?: (env: MeshEnvelope) => void;
  logger?: (msg: string) => void;
}

export type DispatchResult =
  | { ok: true; result: unknown }
  | { ok: false; reason: VerifyReason | RbacReason | 'no-handler' | 'below-minimum-build'; status: number };

/** HTTP status for each rejection reason — auth failures 401/403, freshness 409, unimplemented 501. */
function statusForReason(reason: string): number {
  switch (reason) {
    case 'wrong-recipient':
    case 'signature-invalid':
    case 'unknown-sender':
      return 401;
    case 'not-router':
    case 'claim-unauthorized':
    case 'release-unauthorized':
    case 'drain-unauthorized':
    case 'slice-renew-unauthorized':
    case 'mandate-deliver-unauthorized':
    case 'handback-offer-unauthorized':
      return 403;
    case 'replayed-nonce':
    case 'stale-timestamp':
      return 409;
    case 'no-handler':
      return 501;
    default:
      return 400;
  }
}

/**
 * The receive side of MeshRpc — transport-agnostic (the HTTP route, or a tunnel
 * carrier, calls `dispatch(envelope)`). Runs the two gates (verify THEN rbac),
 * records the nonce ONLY on full accept (a rejected command never burns a nonce),
 * audits rejections, then routes to the registered handler. Returns a result +
 * an HTTP status so any transport can map it.
 */
export class MeshRpcDispatcher {
  private readonly d: MeshRpcDispatcherDeps;
  constructor(deps: MeshRpcDispatcherDeps) {
    this.d = deps;
  }

  async dispatch(env: MeshEnvelope, onHolderRequest?: (request: HolderRequest, sender: MachineId) => Promise<unknown>): Promise<DispatchResult> {
    const verified = verifyEnvelope(env, this.d.verify);
    if (!verified.ok) {
      this.d.onReject?.(env, verified.reason);
      this.d.logger?.(`[mesh-rpc] rejected ${env.command?.type} from ${env.sender}: ${verified.reason}`);
      return { ok: false, reason: verified.reason, status: statusForReason(verified.reason) };
    }
    this.d.onVerified?.(env);
    const authorized = checkCommandRBAC(env.command, env.sender, this.d.rbac);
    if (!authorized.ok) {
      this.d.onReject?.(env, authorized.reason);
      this.d.logger?.(`[mesh-rpc] rejected ${env.command?.type} from ${env.sender}: ${authorized.reason}`);
      return { ok: false, reason: authorized.reason, status: statusForReason(authorized.reason) };
    }
    // identity-security piece 2d §2b: an authority verb from a machine below the minimum build is refused.
    const fenced = meshFenceRefusesFrom(env.sender, env.command);
    if (fenced) {
      this.d.onReject?.(env, fenced);
      this.d.logger?.(`[mesh-rpc] rejected ${env.command?.type} from ${env.sender}: ${fenced}`);
      return { ok: false, reason: 'below-minimum-build', status: 409 };
    }
    // Accepted — burn the nonce so an immediate replay is caught.
    this.d.recordNonce(env.sender, env.nonce);
    // Only the HTTP router owns the local pool handlers. Never pass it an unchecked envelope.
    if (env.command.type === 'holder-request' && onHolderRequest) {
      return { ok: true, result: await onHolderRequest(env.command.request, env.sender) };
    }
    const handler = this.d.handlers[env.command.type];
    if (!handler) {
      return { ok: false, reason: 'no-handler', status: statusForReason('no-handler') };
    }
    const result = await handler(env.command, env.sender, env);
    return { ok: true, result };
  }
}
