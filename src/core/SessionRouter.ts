/**
 * SessionRouter — the L4 inbound-message dispatch engine (Multi-Machine Session
 * Pool §L4 "Message Routing to Owner" + "Ownership CAS at Dispatch"). For every
 * inbound message the router resolves session ownership and dispatches:
 *
 *   1. Owned + owner alive + owner == self  → handle locally (no MeshRpc hop).
 *   2. Owned + owner alive + owner != self  → forward via deliverMessage over MeshRpc
 *      (signed, recipient-bound, idempotent on messageId; ACK before offset advance).
 *   3. Owned + owner DEAD                    → owner-dead re-placement (re-place + claim).
 *   4. Transient (placing/transferring)      → queue (ownership-contention).
 *   5. Unowned (new)                         → PlacementExecutor.decide() → SYNCHRONOUS
 *      CAS-claim → spawn on the winner (or, on CAS loss, forward to the winner / queue).
 *
 * Per-session ordering: messages for ONE sessionKey are dispatched strictly in
 * inbound order, at-most-one-in-flight (a per-session promise chain). Different
 * sessions dispatch concurrently. All I/O is injected so the dispatch logic itself
 * is deterministic + unit-testable; the deliverMessage dep owns its own per-attempt
 * timeout (it throws on timeout) — the router owns the retry/backoff/fallback loop.
 */

import { resolveTelegramReplyReplay, type TelegramReplyAdmission } from '../messaging/telegramReplyReference.js';
import { toWireMedia, type InboundMediaLocal } from './inboundMedia.js';
import type { PlacementDecision, PlacementExecutor, TopicPlacement } from './PlacementExecutor.js';
import type { MachineCapacity } from './types.js';
import { isAppOwnershipKey } from './SessionOwnership.js';

export interface OwnershipView {
  owner: string | null;
  epoch: number;
  status: 'active' | 'placing' | 'transferring' | null;
  target?: string;
}

export interface DeliverAck {
  messageId: string;
  /**
   * `sender-rejected` (Durable Inbound Message Queue §3.4 remote path): a
   * typed, NON-retryable NACK — the receive side re-validated a carried
   * senderEnvelope.userId against ITS OWN users registry and refused. It does
   * NOT mark the owner suspect (the peer is healthy; it answered), is never
   * retried or re-placed (a re-placed owner's registry would reject
   * identically), and maps in the queue drain to terminal
   * `sender-deauthorized`. Old peers never emit it (version skew named).
   */
  /** `not-yet` (app-conversations-in-the-pool §2.4): an app conversation's owner can't take it right now
   *  (mid-binding, lease gate closed). Keep it queued. Only flagged machines receive app forwards. */
  accepted: 'queued' | 'duplicate' | 'stale-ownership' | 'sender-rejected' | 'not-yet';
}

/** Sender identity captured at ingress (Durable Inbound Message Queue §2.2) —
 *  persisted with queued custody so a later delivery still knows its real
 *  sender; carried on the mesh envelope for drained forwards. */
export interface InboundSenderEnvelope {
  /** Scope and verdict observed at authenticated Telegram ingress. */
  telegramReplyAdmission?: TelegramReplyAdmission;
  userId?: string | number;
  username?: string;
  firstName?: string;
  /** Set when the message was typed in the native app (mobile-operator-chat). */
  via?: 'mobile-device';
  deviceId?: string;
  eventId?: string;
  /** A team phone's person, so the machine that delivers can judge them itself (team-roles-and-access §3.6). */
  personKey?: string;
  /**
   * The signing agent's id when the classifier verified this message as agent-signed at ingress
   * (SEC-106). Written only by the ingress envelope helper or a paired peer's mesh store; read only
   * through `labelFromEnvelope`. Framing only: it never grants or binds anything.
   */
  signedByAgent?: string;
}

export interface InboundMessage {
  sessionKey: string;
  messageId: string;
  payload: unknown;
  /** Original local custody time, present on drain retries. */
  enqueuedAt?: string;
  /**
   * Files by attachment id (native-conversation-base §3c). An entry may carry this machine's own
   * download path in process and in this machine's queue; it is stripped (`toWireMedia`) before any
   * send to another machine, so the wire never carries a path. The payload text also
   * carries one path-free sentence per file, so an older receiver that ignores this still says a
   * file was sent.
   */
  media?: ReadonlyArray<InboundMediaLocal>;
  topicMetadata?: TopicPlacement;
  senderEnvelope?: InboundSenderEnvelope | null;
  /** In-process only. A durable queue can narrow reply context during peer backoff. */
  readTelegramReplyAdmission?: () => TelegramReplyAdmission | undefined;
  /** A pool stepped down to dark: reach a peer that owns this conversation, never place one.
   *  Anything that would place stays on this machine instead. */
  routingOnly?: boolean;
  /**
   * An app conversation's emergency stop or pause (app-conversations-in-the-pool §2.4): it skips the
   * hold for a `transferring` record and the per-session line, and goes to the current owner at once.
   */
  appUrgent?: 'stop' | 'pause';
  /** Earlier messages for this app conversation still wait in the queue: this one goes behind them. */
  appBehindHeld?: boolean;
  /** The channel scope this message arrived on — threaded into placement so a Slack channel
   *  is never placed on a machine not connected to its workspace (spec:
   *  placement-platform-workspace-aware). Populated at the inbound from the platform event
   *  (Slack: team_id → workspaceId + channelId). Absent (telegram — a SHARED chat — or a legacy
   *  inbound) → placement resolves `unknown` → fail-open. */
  channel?: import('./machineServesChannel.js').ChannelScope & { channelId?: string };
}

/** Tri-state custody outcome from the queueMessage dep (§2.2): the router
 *  sets `acked` true ONLY for `queued`/`already-queued` — `refused` keeps
 *  today's un-acked fall-through. */
export type QueueMessageResult = 'queued' | 'already-queued' | 'refused';

export type RouteAction =
  | 'handled-locally'
  | 'forwarded'
  | 'spawned'
  | 'queued'
  | 'duplicate'
  | 'owner-dead-replaced'
  | 'placement-blocked'
  /**
   * TERMINAL REFUSAL (silent-loss-refusal-conservation §2.A — "A Refusal Stays a
   * Refusal"). The owner peer answered a `deliverMessage` with a typed
   * `sender-rejected` NACK: it re-validated the carried sender against its OWN
   * users registry and refused. This is NOT a successful forward — it is a
   * first-class terminal outcome that MUST stay distinguishable from `forwarded`
   * at every consumer. `acked` is true (transport-terminal: the offset advances,
   * the message is never retried/re-placed — a re-placed owner's registry would
   * reject identically), but the message was DROPPED, not delivered. Every
   * consumer enumerates this branch explicitly and fires the §2.C loss notice
   * BEFORE any local-dispatch / isRemotelyHandled check. */
  | 'rejected';

export interface RouteOutcome {
  action: RouteAction;
  owner?: string | null;
  detail?: string;
  /**
   * TRANSPORT-TERMINAL, not delivery-success. True once the inbound reached a
   * terminal transport state and the platform offset may advance (§L4 ACK
   * protocol) — this includes a durable accept (ledger ACK / local handling) AND
   * a terminal `action:'rejected'` refusal (advance the offset so the refused
   * message is never retried). NEVER read `acked:true` as "the user received
   * this" — a `rejected` outcome is acked AND dropped. Read `action` to know
   * which. (Conservation of refusal: the pre-fix code set acked:true on a
   * rejection and labelled it `forwarded`, so every consumer read it as success.)
   */
  acked: boolean;
}

/**
 * Did this route() outcome place/forward the session onto ANOTHER machine — i.e.
 * the inbound dispatch caller must NOT also handle it locally?
 *
 * `'forwarded'`/`'duplicate'` always mean delivered to a remote owner. A fresh
 * placement on a remote machine returns `'spawned'` (self-placement returns
 * `'handled-locally'`, never `'spawned'`), and owner-dead re-placement returns
 * `'owner-dead-replaced'` for EITHER self or remote — so those two are remote only
 * when the resolved owner is not us. Everything else ('handled-locally', a
 * self 'owner-dead-replaced', 'queued', 'placement-blocked') is local/no-op and
 * falls through to local dispatch.
 *
 * Pure + caller-agnostic so the inbound dispatch decision is unit-testable. Before
 * this, the caller only treated 'forwarded'/'duplicate' as remote, so a just-moved
 * topic was spawned on the target AND injected into the stale local session
 * (double-dispatch — the bug the first live transfer test surfaced, 2026-05-31).
 */
export function isRemotelyHandled(outcome: RouteOutcome, selfMachineId: string | null): boolean {
  if (outcome.action === 'forwarded' || outcome.action === 'duplicate') return true;
  const remoteOwner = outcome.owner != null && outcome.owner !== selfMachineId;
  if (outcome.action === 'spawned' && remoteOwner) return true;
  if (outcome.action === 'owner-dead-replaced' && remoteOwner) return true;
  // 'rejected' is DELIBERATELY not "remotely handled" (§2.A): a refusal is not a
  // success, and treating it as handled-elsewhere would re-hide the drop. Every
  // consumer branches on action==='rejected' explicitly BEFORE reaching here (and
  // fires the loss notice); this function only classifies success dispositions.
  return false;
}

export interface SessionRouterConfig {
  deliverMessageMaxRetries: number;
  deliverMessageRetryBackoffStartMs: number;
  deliverMessageRetryBackoffMaxMs: number;
  /** Bound on stale-ownership re-resolution to avoid an unbounded chase. */
  maxReResolveDepth: number;
}

export const DEFAULT_ROUTER_CONFIG: SessionRouterConfig = {
  deliverMessageMaxRetries: 3,
  deliverMessageRetryBackoffStartMs: 250,
  deliverMessageRetryBackoffMaxMs: 2000,
  maxReResolveDepth: 3,
};

export interface SessionRouterDeps {
  selfMachineId: string;
  placement: PlacementExecutor;
  machineRegistry: () => MachineCapacity[];
  resolveOwnership: (sessionKey: string) => OwnershipView;
  isMachineAlive: (machineId: string) => boolean;
  /** WS1.1 (MULTI-MACHINE-SEAMLESSNESS-SPEC invariant 5): does the owner peer
   *  advertise the ws11DeliverReceive capability in its heartbeat?
   *  true  → forward normally.
   *  false → the peer is ALIVE but cannot durably receive (older version or
   *          its queue is dark): forwarding would 501→retry→failover-STEAL
   *          from a live owner — instead the message waits in OUR durable
   *          queue (the conservative side; bounded by the queue's own shelf
   *          life + the owner's flags flipping true on upgrade/next heartbeat).
   *  null  → unknown (no flags signal wired) — proceed as before (back-compat).
   *  Absent dep → proceed as before. */
  ownerSupportsForward?: (machineId: string) => boolean | null;
  /** SYNCHRONOUS per-session CAS-claim (the §L−1 single-ref fast-forward push). */
  casClaimOwnership: (sessionKey: string, machineId: string, expectedEpoch: number) => { ok: boolean; epoch: number };
  /** ONE deliverMessage attempt over MeshRpc; throws on transport error/timeout. */
  deliverMessage: (target: string, env: { sessionKey: string; messageId: string; payload: unknown; ownershipEpoch: number; senderEnvelope?: InboundSenderEnvelope | null; row?: unknown; media?: ReadonlyArray<InboundMediaLocal> }) => Promise<DeliverAck>;
  /**
   * The message's TopicMemory row to carry to the owner (context-budget §14 relay-path
   * row carrier): read on this machine, numbered in its stream, idempotent per message.
   * Null or absent ⇒ nothing carried (the switch is off, or no row channel). Never throws
   * into dispatch: a fault carries nothing.
   */
  carryRow?: (msg: InboundMessage) => unknown | null;
  /** Router == owner: process the message on this machine. */
  handleLocally: (msg: InboundMessage) => Promise<void>;
  /**
   * Instruct the chosen machine to spawn/resume the session: ONE deliverMessage
   * attempt carrying the epoch the placement CAS just landed. Returns the
   * receiver's ACK; throws on transport error/timeout (like deliverMessage).
   * The router reads the ACK — a placement counts as `spawned` only when the
   * chosen machine actually took the message (2026-11-01: the reply was
   * ignored, the receiver refused a hard-coded epoch 0 as stale, and the
   * message was logged `spawned` while no machine held it).
   */
  spawnOnMachine: (machineId: string, msg: InboundMessage, ownershipEpoch: number, row?: unknown) => Promise<DeliverAck>;
  /**
   * Undo a remote placement this router just made whose spawn never landed:
   * move the still-`placing` record (owned by `placedOn`) to THIS machine as
   * active, so the message can be handled locally under real ownership.
   * Returns true when the record now names this machine. Absent → the router
   * falls back to durable custody / the un-acked local fall-through.
   */
  reclaimPlacement?: (sessionKey: string, placedOn: string) => boolean;
  /**
   * fb-faa9d074-e09: take an ACTIVE record held by `fromMachine` for this machine (a guarded
   * force-claim: only while `fromMachine` is still the active owner). Used only when that owner
   * cannot take the message — gone, or alive without durable receive — after the message waited.
   * Returns true when the record now names this machine. Absent → the message stays queued.
   */
  takeOverFromPeer?: (sessionKey: string, fromMachine: string) => boolean;
  /**
   * Is a session for this key already running on THIS machine? Placement for an unowned
   * key honours it, so turning the pool on never hops a conversation that is mid-flight.
   * Absent means no live-session knowledge, so placement decides as before.
   */
  liveLocalSession?: (sessionKey: string) => boolean;
  /**
   * Confirm a just-placed REMOTE session as the owner (status placing→active) once
   * the spawn has been dispatched to it. Without this the ownership stays 'placing'
   * forever and every later message for the session queues (bug #11). Best-effort —
   * a confirm failure leaves the placement to recover via the normal fences.
   * (The owner-side resume runs on the target; in the single-router topology the
   * router holds the authoritative ownReg, so it confirms on the target's behalf —
   * the FSM only permits a claim whose machineId equals the placed owner.)
   */
  confirmClaim?: (sessionKey: string, machineId: string) => void;
  /**
   * Is a conversation with no ownership record served here (app-conversations-in-the-pool §2.3)? True:
   * deliver locally. False: the lease gate is closed, so it waits. Absent ⇒ true.
   */
  appNoRecordServedHere?: (sessionKey: string) => boolean;
  /** Tri-state custody taking (Durable Inbound Message Queue §2.2). The
   *  production dep is QueueDrainLoop.enqueueLive (never throws; a storage
   *  failure maps to 'refused' → today's fall-through). */
  queueMessage: (msg: InboundMessage, reason: string) => QueueMessageResult;
  raiseAttention: (title: string, body: string) => void;
  /** The message is in custody but placement could not replace its offline owner. */
  reportOfflineOwnerHold?: (sessionKey: string, owner: string, epoch: number, enqueuedAt?: string) => void;
  markOwnerSuspect?: (machineId: string) => void;
  /**
   * Unroutable-owner release (docs/specs/unroutable-owner-release.md): true when
   * the recorded owner can NEVER be routed to — revoked in the machine registry,
   * or unregistered here with a silent journal. The wiring also requires that
   * THIS machine holds the serving lease (claims are lease-holder-only).
   * Absent ⇒ never (today's behavior).
   */
  isOwnerUnroutable?: (machineId: string) => boolean;
  /**
   * Force-claim the session for THIS machine through the ownership CAS funnel
   * (FSM `force-claim`) and journal the placement — ONLY if the record still
   * matches what the router inspected (`expected` owner + epoch + status); any
   * change since the assessment refuses. Returns true iff it landed.
   * Only called after `isOwnerUnroutable(owner)` said yes.
   */
  forceClaimUnroutableForSelf?: (sessionKey: string, expected: { owner: string; epoch: number; status: 'active' | 'placing' | 'transferring' }) => boolean;
  /**
   * A deliverMessage attempt REACHED the owner (queued/duplicate/stale acks all
   * prove the peer is responsive). Wired to OwnerSuspectBreaker.recordSuccess
   * so the per-peer suspect window closes the moment the peer answers — the
   * other half of the markOwnerSuspect breaker (P19).
   */
  onOwnerResponsive?: (machineId: string) => void;
  sleep: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}

export class SessionRouter {
  private readonly deps: SessionRouterDeps;
  private readonly cfg: SessionRouterConfig;
  private readonly chains = new Map<string, Promise<unknown>>();
  /** Stops seen per app conversation. One entry per conversation ever stopped, in this process. */
  private readonly appStopGeneration = new Map<string, number>();

  constructor(deps: SessionRouterDeps, cfg: SessionRouterConfig = DEFAULT_ROUTER_CONFIG) {
    this.deps = deps;
    this.cfg = cfg;
  }

  /** Dispatch an inbound message; serialized per-session (in-order, one-in-flight). */
  route(msg: InboundMessage): Promise<RouteOutcome> {
    msg = this.retainReplyForRoute(msg);
    // A stop or pause never waits behind this conversation's in-flight forwards. A stop also ends
    // every forward already under way: nothing sent before it runs after it.
    if (msg.appUrgent && isAppOwnershipKey(msg.sessionKey)) {
      if (msg.appUrgent === 'stop') this.appStopGeneration.set(msg.sessionKey, (this.appStopGeneration.get(msg.sessionKey) ?? 0) + 1);
      return this.dispatchApp(msg, this.appStopGeneration.get(msg.sessionKey) ?? 0);
    }
    const stopGeneration = this.appStopGeneration.get(msg.sessionKey) ?? 0;
    const prior = this.chains.get(msg.sessionKey) ?? Promise.resolve();
    const next = prior.catch(() => undefined).then(async () => {
      const outcome = await this.dispatchOne(msg, stopGeneration);
      if (this.deps.reportOfflineOwnerHold && outcome.acked &&
          (outcome.action === 'queued' || outcome.action === 'placement-blocked')) {
        try {
          const owner = this.deps.resolveOwnership(msg.sessionKey);
          if (owner.status === 'active' && owner.owner && !this.deps.isMachineAlive(owner.owner)) {
            this.deps.reportOfflineOwnerHold(msg.sessionKey, owner.owner, owner.epoch, msg.enqueuedAt);
          }
        } catch (error) {
          // The stored message and the drain must survive a dashboard failure.
          this.deps.log?.(`offline owner hold report failed for ${msg.sessionKey}: ${String(error)}`);
        }
      }
      return outcome;
    });
    // Track the tail so the next message on this session waits for this one to
    // settle — and DELETE the entry once this tail settles while still current,
    // so the map is bounded by in-flight sessions, not sessions-ever-routed
    // (P19 cap: the map previously grew one settled-promise entry per session
    // forever).
    const tail = next.then(() => undefined, () => undefined);
    this.chains.set(msg.sessionKey, tail);
    void tail.then(() => {
      if (this.chains.get(msg.sessionKey) === tail) this.chains.delete(msg.sessionKey);
    });
    return next;
  }

  /**
   * The queue drain's maxAttempts escape hatch (Durable Inbound Message Queue
   * §3.3): ONE forced re-place that bypasses hold/deliver verdicts — a direct
   * placeAndClaim('failover'), serialized on the session's chain like every
   * dispatch. Returns true when the message ended up durably handled
   * (acked outcome that isn't another queued/blocked verdict).
   */
  async forceReplace(msg: InboundMessage): Promise<boolean | 'rejected' | 'local'> {
    msg = this.retainReplyForRoute(msg);
    // app-conversations-in-the-pool §2.2: nothing in the pool places an app conversation. Its queue
    // entry runs out at the queue's limits and the phone is told in words.
    if (isAppOwnershipKey(msg.sessionKey)) return false;
    const prior = this.chains.get(msg.sessionKey) ?? Promise.resolve();
    const next = prior.catch(() => undefined).then(async () => {
      const nonReceiver = this.takeOverFromNonReceiver(msg);
      if (nonReceiver) return nonReceiver;
      // Unroutable-owner release: the drain's forced attempt takes the same guarded
      // takeover as a fresh inbound (placement policy + version + lease checks inside).
      const taken = await this.takeOverUnroutable(msg, this.deps.resolveOwnership(msg.sessionKey));
      if (taken) return taken;
      return this.placeAndClaim(msg, 'failover', true);
    });
    const tail = next.then(() => undefined, () => undefined);
    this.chains.set(msg.sessionKey, tail);
    void tail.then(() => {
      if (this.chains.get(msg.sessionKey) === tail) this.chains.delete(msg.sessionKey);
    });
    const outcome = await next;
    // Ratchet (§2.A / round-2 adversarial #M1): a `rejected` outcome is
    // acked-but-DROPPED — it must NEVER read as "durably handled" here (the
    // drain's maxAttempts escape keys on this return value; a truthy value would
    // suppress the §2.C loss notice). It also must NOT return bare `false` — bare
    // false lands in the escape's `else` and mislabels the cause `attempts-exhausted`,
    // losing the refusal cause + the divergence signal. Return the DISTINCT
    // `'rejected'` verdict so the drain escape maps it to the SAME
    // `sender-deauthorized` terminal handling (unified notice + divergence probe).
    // placeAndClaim CAN yield `rejected` via its CAS-lost → forwardToOwner arm.
    if (outcome.action === 'rejected') return 'rejected';
    // The session landed on THIS machine. handleLocally is only the router's
    // verdict (the caller owns local delivery), so this is NOT "durably
    // handled" — the drain must deliver it locally itself.
    if (outcome.action === 'handled-locally' || (outcome.action === 'owner-dead-replaced' && outcome.owner === this.deps.selfMachineId)) {
      return 'local';
    }
    return (
      outcome.acked &&
      outcome.action !== 'queued' &&
      outcome.action !== 'placement-blocked'
    );
  }

  private backoff(attempt: number): number {
    return Math.min(this.cfg.deliverMessageRetryBackoffStartMs * 2 ** attempt, this.cfg.deliverMessageRetryBackoffMaxMs);
  }

  /**
   * The app arm (app-conversations-in-the-pool §2.2, §2.4). No path here places: with no record it
   * delivers on this machine (the lease holder) or waits for the lease gate; an active record elsewhere
   * is forwarded; a transient record waits, except a stop or pause, which goes to its owner at once.
   */
  private async dispatchApp(msg: InboundMessage, stopGeneration: number): Promise<RouteOutcome> {
    const stopped = (this.appStopGeneration.get(msg.sessionKey) ?? 0) !== stopGeneration;
    if (stopped) return { action: 'queued', detail: 'app-stopped', acked: true };
    const queue = (detail: string, owner?: string | null): RouteOutcome => {
      // A stop that can't land now is never kept: firing later, it would stop work asked for since.
      if (msg.appUrgent) return { action: 'queued', detail, owner, acked: false };
      const q = this.deps.queueMessage(msg, detail);
      return { action: 'queued', detail, owner, acked: q === 'queued' || q === 'already-queued' };
    };
    if (msg.appBehindHeld && !msg.appUrgent) return queue('app-behind-held');
    const own = this.deps.resolveOwnership(msg.sessionKey);
    if (!own.status || !own.owner) {
      if (this.deps.appNoRecordServedHere?.(msg.sessionKey) ?? true) return { action: 'handled-locally', owner: this.deps.selfMachineId, acked: true };
      // A stop at a closed gate runs today's local stop, which is harmless (§2.4).
      if (msg.appUrgent) return { action: 'handled-locally', owner: this.deps.selfMachineId, detail: 'lease-gate-closed', acked: true };
      return queue('app-lease-gate-closed');
    }
    const transient = own.status !== 'active';
    if (transient && !(msg.appUrgent && own.status === 'transferring')) return queue(own.status, own.owner);
    if (own.owner === this.deps.selfMachineId) return { action: 'handled-locally', owner: own.owner, acked: true };
    if (!this.deps.isMachineAlive(own.owner) && !msg.appUrgent) return queue('app-owner-not-answering', own.owner);
    return this.forwardApp(msg, own.owner, own.epoch, stopGeneration);
  }

  /** Forward to the app conversation's owner. Any answer but acceptance keeps it queued; nothing re-places. */
  private async forwardApp(msg: InboundMessage, owner: string, epoch: number, stopGeneration: number): Promise<RouteOutcome> {
    const stoppedOutcome = (): RouteOutcome => ({ action: 'queued', detail: attemptThrew ? 'app-stopped-unknown' : 'app-stopped', owner, acked: true });
    const queue = (detail: string): RouteOutcome => {
      if (msg.appUrgent) return { action: 'queued', detail, owner, acked: false };
      // A stop landed during this attempt: queued now, it would run after the stop.
      if ((this.appStopGeneration.get(msg.sessionKey) ?? 0) !== stopGeneration) return stoppedOutcome();
      const q = this.deps.queueMessage(msg, detail);
      return { action: 'queued', detail, owner, acked: q === 'queued' || q === 'already-queued' };
    };
    let target = owner;
    let targetEpoch = epoch;
    let reForwarded = false;
    // A thrown attempt may have reached the owner with only its answer lost, so a stop after one can't say it never arrived.
    let attemptThrew = false;
    for (let attempt = 0; attempt <= this.cfg.deliverMessageMaxRetries; attempt++) {
      if ((this.appStopGeneration.get(msg.sessionKey) ?? 0) !== stopGeneration) return stoppedOutcome();
      try {
        const ack = await this.deps.deliverMessage(target, { sessionKey: msg.sessionKey, messageId: msg.messageId, payload: msg.payload, ownershipEpoch: targetEpoch, senderEnvelope: msg.senderEnvelope ?? null, ...(msg.media ? { media: toWireMedia(msg.media) } : {}) });
        this.deps.onOwnerResponsive?.(target);
        if (ack.accepted === 'duplicate') return { action: 'duplicate', owner: target, acked: true };
        if (ack.accepted === 'queued') return { action: 'forwarded', owner: target, acked: true };
        if (ack.accepted === 'sender-rejected') return { action: 'rejected', owner: target, detail: 'sender-deauthorized', acked: true };
        if (ack.accepted === 'not-yet') return queue('app-owner-not-yet');
        // stale-ownership: the record may have moved under us. A stop or pause follows it once, by
        // re-reading the record (§2.4); anything else waits for the queue's next pass.
        const now = this.deps.resolveOwnership(msg.sessionKey);
        if (msg.appUrgent && !reForwarded && now.owner && now.owner !== this.deps.selfMachineId && now.owner !== target) {
          reForwarded = true;
          target = now.owner;
          targetEpoch = now.epoch;
          attempt = -1;
          continue;
        }
        return queue('app-owner-stale');
      } catch (err) { // @silent-fallback-ok — logged and retried; exhausted retries mark the owner suspect and keep the message queued
        attemptThrew = true;
        this.deps.log?.(`deliverMessage attempt ${attempt} to ${target} failed: ${String((err as Error)?.message ?? err)}`);
        if (attempt < this.cfg.deliverMessageMaxRetries) await this.deps.sleep(this.backoff(attempt));
      }
    }
    this.deps.markOwnerSuspect?.(target);
    return queue('app-owner-unreachable');
  }

  /**
   * fb-faa9d074-e09: the forced re-place for a message that waited on a LIVE owner which cannot
   * take forwarded messages (no durable receive). Re-placing would choose that owner again (it is
   * alive, and often the conversation's preferred machine), so the message would wait out its
   * tries and expire unanswered. Delivery beats placement: after the full wait, this machine takes
   * the conversation and answers here. Any other state returns null (normal forced re-place).
   */
  private takeOverFromNonReceiver(msg: InboundMessage): Promise<RouteOutcome> | null {
    const own = this.deps.resolveOwnership(msg.sessionKey);
    if (own.status !== 'active' || !own.owner || own.owner === this.deps.selfMachineId) return null;
    if (!this.deps.isMachineAlive(own.owner)) return null;
    if ((this.deps.ownerSupportsForward?.(own.owner) ?? null) !== false) return null;
    // Every mandatory placement check still holds for THIS machine (online, workspace, quota,
    // not refusing work, a hard pin elsewhere): the takeover only skips cost, never policy.
    if (!this.localPlacementAllowed(msg)) return null;
    if (!this.tryTakeOver(msg.sessionKey, own.owner)) return null;
    this.deps.log?.(`${msg.sessionKey}: owner ${own.owner} cannot take forwarded messages — answering on this machine`);
    return Promise.resolve({ action: 'handled-locally', owner: this.deps.selfMachineId, detail: 'owner-lacks-receive-takeover', acked: true });
  }

  /** Would placement, offered only this machine, place the conversation here with no escalation? */
  private localPlacementAllowed(msg: InboundMessage): boolean {
    try {
      const self = this.deps.selfMachineId;
      const decision = this.deps.placement.decide({
        sessionKey: msg.sessionKey,
        topicMetadata: msg.topicMetadata ?? {},
        machineRegistry: this.deps.machineRegistry().filter((m) => m.machineId === self),
        currentOwner: undefined,
        reason: 'failover',
        ...(msg.channel ? { channel: msg.channel } : {}),
      });
      return decision.outcome === 'placed' && decision.chosenMachine === self && !decision.escalationReason;
    } catch (err) { // @silent-fallback-ok — logged; no takeover, the normal forced re-place runs
      this.deps.log?.(`local placement check for ${msg.sessionKey} failed: ${String((err as Error)?.message ?? err)}`);
      return false;
    }
  }

  /** The guarded takeover; any fault reads as "not taken" (the message stays queued). */
  private tryTakeOver(sessionKey: string, fromMachine: string): boolean {
    if (!this.deps.takeOverFromPeer) return false;
    try {
      return this.deps.takeOverFromPeer(sessionKey, fromMachine) === true;
    } catch (err) { // @silent-fallback-ok — logged; the message stays in durable custody
      this.deps.log?.(`takeOverFromPeer for ${sessionKey} failed: ${String((err as Error)?.message ?? err)}`);
      return false;
    }
  }

  private unroutable(machineId: string): boolean {
    if (machineId === this.deps.selfMachineId) return false;
    try { return this.deps.isOwnerUnroutable?.(machineId) === true; }
    catch { return false; /* @silent-fallback-ok — an unreadable standing keeps today's routing (queue / re-place), never a takeover */ }
  }

  /**
   * Unroutable-owner eligibility (spec §3.2), ONE definition for every entry point:
   * the owner is remote, not alive and unroutable, and the record is either active
   * or a transient that nobody else can finish (no target / target = owner / target
   * also unroutable). A transfer toward a live target is never eligible.
   */
  private unroutableEligible(own: OwnershipView): own is OwnershipView & { owner: string; status: 'active' | 'placing' | 'transferring' } {
    if (!this.deps.forceClaimUnroutableForSelf) return false;
    if (!own.owner || !own.status || own.owner === this.deps.selfMachineId) return false;
    if (this.deps.isMachineAlive(own.owner)) return false;
    if (!this.unroutable(own.owner)) return false;
    if (own.status === 'active') return true;
    const target = own.target;
    if (!target || target === own.owner) return true;
    // Target liveness takes precedence: a target the liveness view reports alive owns
    // the claim, whatever its registry standing says.
    if (target === this.deps.selfMachineId || this.deps.isMachineAlive(target)) return false;
    return this.unroutable(target);
  }

  /** A failed forward's fallback: the guarded unroutable-owner takeover first, then today's re-place. */
  private async failoverAfterForward(msg: InboundMessage): Promise<RouteOutcome> {
    const taken = await this.takeOverUnroutable(msg, this.deps.resolveOwnership(msg.sessionKey));
    return taken ?? this.placeAndClaim(msg, 'failover', true);
  }

  /**
   * Unroutable-owner takeover (spec §3). null ⇒ not eligible (today's path runs).
   * Eligible but not taken (placement policy refused, or the version/lease check
   * refused the CAS) ⇒ the message stays in durable custody — it never falls
   * through to a re-place/takeover path that would skip the placement check.
   */
  private async takeOverUnroutable(msg: InboundMessage, own: OwnershipView): Promise<RouteOutcome | null> {
    if (!this.unroutableEligible(own)) return null;
    const owner = own.owner;
    let landed = false;
    // Every mandatory placement check still holds for THIS machine (workspace,
    // quota, refusing work, a hard pin elsewhere) — the takeover skips the dead
    // owner, never placement policy.
    if (this.localPlacementAllowed(msg)) {
      try { landed = this.deps.forceClaimUnroutableForSelf!(msg.sessionKey, { owner, epoch: own.epoch, status: own.status }); }
      catch { landed = false; /* @silent-fallback-ok — not taken ⇒ custody below; the drain retries */ }
    }
    if (!landed) {
      const q = this.deps.queueMessage(msg, 'unroutable-owner-not-taken');
      return { action: 'queued', detail: 'unroutable-owner-not-taken', acked: q === 'queued' || q === 'already-queued' };
    }
    this.deps.log?.(`unroutable owner ${owner} for ${msg.sessionKey} — taken over by ${this.deps.selfMachineId}`);
    await this.deps.handleLocally(msg);
    return { action: 'owner-dead-replaced', owner: this.deps.selfMachineId, detail: 'unroutable-owner-takeover', acked: true };
  }

  private async dispatchOne(msg: InboundMessage, stopGeneration: number): Promise<RouteOutcome> {
    if (isAppOwnershipKey(msg.sessionKey)) return this.dispatchApp(msg, stopGeneration);
    const own = this.deps.resolveOwnership(msg.sessionKey);

    if (own.status === 'active' && own.owner) {
      if (own.owner === this.deps.selfMachineId) {
        await this.deps.handleLocally(msg);
        return { action: 'handled-locally', owner: own.owner, acked: true };
      }
      if (this.deps.isMachineAlive(own.owner)) {
        // WS1.1 skew gate: a live owner that does NOT advertise the durable
        // receive capability must not be forwarded to (501→retry→failover
        // would STEAL from a live machine). The message waits in OUR durable
        // queue until the owner's flags flip (upgrade / queue re-enabled) or
        // ownership genuinely moves. Unknown (null) proceeds — back-compat.
        const supports = this.deps.ownerSupportsForward?.(own.owner) ?? null;
        if (supports === false) {
          const q = this.deps.queueMessage(msg, 'owner-lacks-ws11-receive');
          return { action: 'queued', detail: 'owner-lacks-ws11-receive', acked: q === 'queued' || q === 'already-queued' };
        }
        return this.forwardToOwner(msg, own.owner, own.epoch, 0);
      }
      // Owner can never answer (revoked / unregistered + silent) → take it over
      // here instead of re-placing, which can never land on a live record
      // (`place` is refused on an active record → ownership-contention forever).
      const taken = await this.takeOverUnroutable(msg, own);
      if (taken) return taken;
      // Owner is not alive → owner-dead re-placement (§L4 fallback).
      this.deps.markOwnerSuspect?.(own.owner);
      return this.placeAndClaim(msg, 'failover', true);
    }

    if (own.status === 'placing' || own.status === 'transferring') {
      // A transient record whose owner AND target are both unroutable (or that
      // names no other target) is frozen for good — nobody is left to claim it.
      const taken = await this.takeOverUnroutable(msg, own);
      if (taken) return taken;
    }

    if (own.status === 'placing' || own.status === 'transferring') {
      const q = this.deps.queueMessage(msg, 'ownership-contention');
      return { action: 'queued', detail: own.status, acked: q === 'queued' || q === 'already-queued' };
    }

    // Unowned → place + claim.
    return this.placeAndClaim(msg, 'new', false);
  }

  /** The row carried with a forward (§14). Contained: a fault carries nothing, the message still goes. */
  private carriedRow(msg: InboundMessage): unknown | null {
    if (!this.deps.carryRow) return null;
    try {
      return this.deps.carryRow(msg) ?? null;
    } catch (err) { // @silent-fallback-ok — logged; the owner records the message as expected, so its precondition reads the missing row
      this.deps.log?.(`carryRow for ${msg.sessionKey} failed: ${String((err as Error)?.message ?? err)}`);
      return null;
    }
  }

  private retainReplyForRoute(msg: InboundMessage): InboundMessage {
    const read = msg.readTelegramReplyAdmission;
    if (!read) return msg;
    let retained = msg.senderEnvelope?.telegramReplyAdmission;
    return {
      ...msg,
      readTelegramReplyAdmission: () => {
        try {
          const current = read();
          if (current) {
            retained = resolveTelegramReplyReplay(current, retained);
            return retained;
          }
        } catch { /* @silent-fallback-ok: retain a known denial even when optional custody is unavailable. */ }
        return retained?.replyTo === null ? retained : undefined;
      },
    };
  }

  private senderAtAttempt(msg: InboundMessage): InboundSenderEnvelope | null {
    if (!msg.senderEnvelope || !msg.readTelegramReplyAdmission) return msg.senderEnvelope ?? null;
    const { telegramReplyAdmission: _previous, ...sender } = msg.senderEnvelope;
    try {
      const admission = msg.readTelegramReplyAdmission();
      return admission ? { ...sender, telegramReplyAdmission: admission } : sender;
    } catch {
      // @silent-fallback-ok: an unavailable optional verdict cannot delay the current message.
      return sender;
    }
  }

  private async forwardToOwner(msg: InboundMessage, owner: string, epoch: number, reResolveDepth: number): Promise<RouteOutcome> {
    for (let attempt = 0; attempt <= this.cfg.deliverMessageMaxRetries; attempt++) {
      // Read per attempt: the seq is idempotent per message, and a row stored after the first try still rides the retry.
      const row = this.carriedRow(msg);
      try {
        const ack = await this.deps.deliverMessage(owner, { sessionKey: msg.sessionKey, messageId: msg.messageId, payload: msg.payload, ownershipEpoch: epoch, senderEnvelope: this.senderAtAttempt(msg), ...(row != null ? { row } : {}), ...(msg.media ? { media: toWireMedia(msg.media) } : {}) });
        // ANY ack (queued/duplicate/stale) proves the peer answered — close its
        // suspect window before interpreting the ack.
        this.deps.onOwnerResponsive?.(owner);
        if (ack.accepted === 'duplicate') return { action: 'duplicate', owner, acked: true };
        if (ack.accepted === 'queued') return { action: 'forwarded', owner, acked: true };
        // sender-rejected: typed authz NACK (§3.4 remote) — the peer answered
        // (healthy, never suspect) and durably REFUSED the sender. Terminal for
        // this message: acked so the offset advances; never retried/re-placed.
        if (ack.accepted === 'sender-rejected') {
          // §2.A — the core silent-loss fix. The owner re-validated the sender
          // and refused. Return the FIRST-CLASS terminal `rejected` (NOT
          // `forwarded`) so no consumer can read the refusal as a successful
          // delivery. `acked:true` still advances the offset (never retried —
          // a re-placed owner rejects identically); `detail` carries the
          // canonical cause the §2.C notice + drain unify on.
          return { action: 'rejected', owner, detail: 'sender-deauthorized', acked: true };
        }
        // stale-ownership → re-resolve (bounded) and route to the current owner.
        if (reResolveDepth >= this.cfg.maxReResolveDepth) {
          return this.failoverAfterForward(msg);
        }
        const own2 = this.deps.resolveOwnership(msg.sessionKey);
        if (own2.status === 'active' && own2.owner === this.deps.selfMachineId) {
          await this.deps.handleLocally(msg);
          return { action: 'handled-locally', owner: own2.owner, detail: 'after-stale', acked: true };
        }
        // Re-forward to the current owner when ownership is still active+alive AND
        // something actually changed — a DIFFERENT owner, or the SAME owner whose
        // epoch advanced (the stale-ownership ACK meant our epoch view was behind;
        // re-deliver at the corrected epoch rather than needlessly re-placing). A
        // same-owner/same-epoch stale ACK is spurious → fall through to re-place.
        // Bounded by maxReResolveDepth. (2026-05-29 pre-merge review #7.)
        if (own2.status === 'active' && own2.owner && this.deps.isMachineAlive(own2.owner) && (own2.owner !== owner || own2.epoch !== epoch)) {
          return this.forwardToOwner(msg, own2.owner, own2.epoch, reResolveDepth + 1);
        }
        // Ownership moved to a transient/dead state (or a spurious same-epoch stale) → re-place.
        return this.failoverAfterForward(msg);
      } catch (err) {
        this.deps.log?.(`deliverMessage attempt ${attempt} to ${owner} failed: ${String((err as Error)?.message ?? err)}`);
        if (attempt < this.cfg.deliverMessageMaxRetries) {
          await this.deps.sleep(this.backoff(attempt));
          continue;
        }
      }
    }
    // Retries exhausted → owner is unreachable → owner-dead re-placement.
    this.deps.markOwnerSuspect?.(owner);
    return this.failoverAfterForward(msg);
  }

  /**
   * An unowned key with a live session here stays here, so turning the pool on never hops a
   * running conversation. Placement still runs, with this machine as the only candidate, so
   * every mandatory check holds (online, workspace reachable, not refusing work); only cost
   * stops counting. Any escalation, such as a blocked quota, means normal placement decides.
   * A pin or preferred machine wins: that is an explicit request to be elsewhere.
   */
  private liveLocalPlacement(msg: InboundMessage, reason: 'new' | 'failover'): PlacementDecision | null {
    if (reason !== 'new' || msg.topicMetadata?.preferredMachine) return null;
    try {
      if (this.deps.liveLocalSession?.(msg.sessionKey) !== true) return null;
      const self = this.deps.selfMachineId;
      const decision = this.deps.placement.decide({
        sessionKey: msg.sessionKey,
        topicMetadata: msg.topicMetadata ?? {},
        machineRegistry: this.deps.machineRegistry().filter((m) => m.machineId === self),
        currentOwner: undefined,
        reason,
        ...(msg.channel ? { channel: msg.channel } : {}),
      });
      return decision.outcome === 'placed' && decision.chosenMachine === self && !decision.escalationReason ? decision : null;
    } catch (err) {
      this.deps.log?.(`liveLocalSession for ${msg.sessionKey} failed: ${String((err as Error)?.message ?? err)}`);
      return null;
    }
  }

  private async placeAndClaim(msg: InboundMessage, reason: 'new' | 'failover', fromDead: boolean): Promise<RouteOutcome> {
    if (isAppOwnershipKey(msg.sessionKey)) {
      const q = this.deps.queueMessage(msg, 'app-never-placed');
      return { action: 'queued', detail: 'app-never-placed', acked: q === 'queued' || q === 'already-queued' };
    }
    if (msg.routingOnly) {
      // The record must change hands too: the queue refuses local delivery while it names
      // the peer, and nothing else re-places at dark, so the message would run out of tries.
      const held = this.deps.resolveOwnership(msg.sessionKey);
      if (held.owner && held.owner !== this.deps.selfMachineId) {
        const cas = this.deps.casClaimOwnership(msg.sessionKey, this.deps.selfMachineId, held.epoch);
        // A plain claim never succeeds over the peer's ACTIVE record ('place' refuses to steal a
        // live session), so a routing-only message whose peer cannot take it would queue here until
        // it expired (fb-faa9d074-e09). A peer that is gone is taken over here (a live peer without
        // durable receive is taken over only by the queue's forced attempt, after the full wait).
        const tookOver = !cas.ok && held.status === 'active' && !this.deps.isMachineAlive(held.owner)
          && this.tryTakeOver(msg.sessionKey, held.owner);
        if (!cas.ok && !tookOver) {
          const q = this.deps.queueMessage(msg, 'routing-only-claim-lost');
          return { action: 'queued', detail: 'routing-only-claim-lost', acked: q === 'queued' || q === 'already-queued' };
        }
        if (cas.ok) this.deps.confirmClaim?.(msg.sessionKey, this.deps.selfMachineId);
      }
      await this.deps.handleLocally(msg);
      return { action: 'handled-locally', owner: this.deps.selfMachineId, detail: 'routing-only', acked: true };
    }
    const kept = this.liveLocalPlacement(msg, reason);
    const decision = kept ?? this.deps.placement.decide({
      sessionKey: msg.sessionKey,
      topicMetadata: msg.topicMetadata ?? {},
      machineRegistry: this.deps.machineRegistry(),
      currentOwner: undefined,
      reason,
      // Thread the channel scope so a Slack channel is never placed on a machine not connected
      // to its workspace (the live-test bug — a FAILOVER placement; both new+failover route through
      // here). Absent → unknown/fail-open (telegram shared, or legacy inbound).
      ...(msg.channel ? { channel: msg.channel } : {}),
    });

    if (decision.outcome === 'placement-blocked') {
      this.deps.raiseAttention('Session placement blocked', `${msg.sessionKey}: ${decision.escalationReason ?? decision.reason}`);
      const q = this.deps.queueMessage(msg, `placement-blocked:${decision.escalationReason ?? decision.reason}`);
      return { action: 'placement-blocked', detail: decision.escalationReason ?? decision.reason, acked: q === 'queued' || q === 'already-queued' };
    }
    if (decision.outcome === 'queued' || !decision.chosenMachine) {
      this.deps.raiseAttention('No machine available for session', `${msg.sessionKey}: ${decision.escalationReason ?? decision.reason}`);
      const q = this.deps.queueMessage(msg, decision.escalationReason ?? 'no-capable-machine');
      return { action: 'queued', detail: decision.escalationReason ?? decision.reason, acked: q === 'queued' || q === 'already-queued' };
    }

    // Synchronous CAS-claim (the dispatch BLOCKS on this — Invariant #2).
    const pre = this.deps.resolveOwnership(msg.sessionKey);
    const cas = this.deps.casClaimOwnership(msg.sessionKey, decision.chosenMachine, pre.epoch);
    if (!cas.ok) {
      // Contention — re-read; route to the confirmed winner or queue if transient.
      const own2 = this.deps.resolveOwnership(msg.sessionKey);
      if (own2.status === 'active' && own2.owner === this.deps.selfMachineId) {
        await this.deps.handleLocally(msg);
        return { action: 'handled-locally', owner: own2.owner, detail: 'cas-lost-self', acked: true };
      }
      if (own2.status === 'active' && own2.owner && this.deps.isMachineAlive(own2.owner)) {
        return this.forwardToOwner(msg, own2.owner, own2.epoch, 0);
      }
      const q = this.deps.queueMessage(msg, 'ownership-contention');
      return { action: 'queued', detail: 'ownership-contention', acked: q === 'queued' || q === 'already-queued' };
    }

    // CAS won → spawn on the winner (or handle locally if that's us).
    const action: RouteAction = fromDead ? 'owner-dead-replaced' : 'spawned';
    if (decision.chosenMachine === this.deps.selfMachineId) {
      // A kept session is already running, so nothing is left for `placing` to wait on. Confirm
      // here: only the Telegram path confirms after delivery, and a row left `placing` would
      // queue every later Slack or drained message for this key.
      if (kept) {
        try {
          this.deps.confirmClaim?.(msg.sessionKey, decision.chosenMachine);
        } catch (err) {
          this.deps.log?.(`confirmClaim for kept ${msg.sessionKey} failed: ${String((err as Error)?.message ?? err)}`);
        }
      }
      await this.deps.handleLocally(msg);
      return { action: fromDead ? 'owner-dead-replaced' : 'handled-locally', owner: decision.chosenMachine, detail: 'placed-self', acked: true };
    }
    const target = decision.chosenMachine;
    const spawn = await this.spawnWithRetries(target, msg, cas.epoch);
    if (spawn === 'queued' || spawn === 'duplicate') {
      // Confirm the remote owner (placing → active). The 'place' above left the record
      // transient; without this the session is owned-but-never-active and every later
      // message routes to the placing/transferring branch → queued forever (bug #11).
      this.deps.confirmClaim?.(msg.sessionKey, target);
      return { action, owner: target, acked: true };
    }
    if (spawn === 'sender-rejected') {
      // Same terminal refusal as the forward path (§2.A): never re-placed.
      this.deps.onOwnerResponsive?.(target);
      return { action: 'rejected', owner: target, detail: 'sender-deauthorized', acked: true };
    }
    // The chosen machine never took the message (it refused the epoch as stale,
    // or never answered). Reporting `spawned` here is the silent loss: the caller
    // skips local dispatch and nothing holds the message. Take the placement back
    // and handle it here; failing that, durable custody; failing that, un-acked
    // → the caller's local fall-through. Delivery beats placement.
    if (spawn === 'unreachable') this.deps.markOwnerSuspect?.(target);
    else this.deps.onOwnerResponsive?.(target);
    this.deps.log?.(`spawn on ${target} for ${msg.sessionKey} not accepted (${spawn}) — keeping the message on this machine`);
    let reclaimed = false;
    try {
      reclaimed = this.deps.reclaimPlacement?.(msg.sessionKey, target) ?? false;
    } catch (err) {
      this.deps.log?.(`reclaimPlacement for ${msg.sessionKey} failed: ${String((err as Error)?.message ?? err)}`);
    }
    if (reclaimed) {
      await this.deps.handleLocally(msg);
      return { action: 'handled-locally', owner: this.deps.selfMachineId, detail: `spawn-${spawn}`, acked: true };
    }
    const q = this.deps.queueMessage(msg, `spawn-${spawn}`);
    return { action: 'queued', owner: target, detail: `spawn-${spawn}`, acked: q === 'queued' || q === 'already-queued' };
  }

  /** The placement spawn hop, with the same retry/backoff as forwardToOwner. */
  private async spawnWithRetries(target: string, msg: InboundMessage, epoch: number): Promise<DeliverAck['accepted'] | 'unreachable'> {
    for (let attempt = 0; attempt <= this.cfg.deliverMessageMaxRetries; attempt++) {
      const row = this.carriedRow(msg);
      try {
        const current = msg.readTelegramReplyAdmission ? { ...msg, senderEnvelope: this.senderAtAttempt(msg) } : msg;
        const ack = row != null ? await this.deps.spawnOnMachine(target, current, epoch, row) : await this.deps.spawnOnMachine(target, current, epoch);
        return ack.accepted;
      } catch (err) {
        this.deps.log?.(`spawn attempt ${attempt} on ${target} failed: ${String((err as Error)?.message ?? err)}`);
        if (attempt < this.cfg.deliverMessageMaxRetries) await this.deps.sleep(this.backoff(attempt));
      }
    }
    return 'unreachable';
  }
}
