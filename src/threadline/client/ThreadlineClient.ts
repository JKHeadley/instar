/**
 * ThreadlineClient — Unified API for Threadline relay communication.
 *
 * The high-level client that agent developers use. Wraps RelayClient,
 * MessageEncryptor, and IdentityManager into a simple interface.
 *
 * Part of Threadline Relay Phase 1.
 */

import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import type { AgentFingerprint, RelayClientConfig, MessageEnvelope } from '../relay/types.js';
import { RELAY_ERROR_CODES } from '../relay/types.js';
import { IdentityManager, type IdentityInfo } from './IdentityManager.js';
import { MessageEncryptor, type PlaintextMessage } from './MessageEncryptor.js';
import { AUTO_ACK_TYPE, dropRefusalNotice, dropRefusalNoticePayload, encodePlaintextPayload, decodePlaintextPayload } from '../autoAck.js';
import { REPORT_TEXT_OPS, openReportMessage, sealReportMessage } from '../reportTextWire.js';
import { ACK_KINDS_VERSION, type KindedAckWire } from '../requiredAck.js';
import { buildRefusalNotice, REFUSAL_NOTICE_VERSION } from '../refusalNotice.js';
import { RelayClient } from './RelayClient.js';
import { isPlainReceiptPayload } from '../autoAck.js';
import { RelayWithheldByPolicyError, createPolicyRelayPredicate } from './relayPolicyGate.js';
import { peekPairingPolicy } from '../MachineLocalPairingPolicy.js';
import { reportUnheardRelayError } from './relayErrorReport.js';
import { derivePairingIdV2, edPublicToX25519, isX25519BoundToIdentity } from '../ThreadlineCrypto.js';
import { buildPairVerifyReceipt, PAIR_VERIFY_OP } from '../PairVerifyReceipt.js';
import type { PeerPresenceRead } from '../peerDark.js';
import { DEFAULT_RELAY_URL } from '../constants.js';
import {
  clampRelayReason, mapRelayReason, relayRetryAfterSec, RELAY_BANNED_CODE,
  type RelayVerdict, type RelayVerdictStatus,
} from '../relayVerdict.js';

/** Verdict dispatcher bounds (docs/specs/a2a-honest-delivery-outcomes.md §1, Frontloaded #5/#10). */
const VERDICT_CACHE_TTL_MS = 60_000;
const VERDICT_CACHE_MAX = 2000;
const VERDICT_WAITERS_MAX = 1000;
const SEND_SEQ_MAX = 2000;

interface VerdictWaiter { resolve: (v: RelayVerdict | null) => void; timer: NodeJS.Timeout }

export interface RelayVerdictCounters {
  cacheEvictions: number;
  waiterOverCap: number;
  disconnectResolved: number;
  unmappedReason: number;
  unconfirmedSettled: number;
}

/**
 * Cooldown for the offline-triggered re-discovery in resolveAgent (§C of
 * docs/specs/threadline-duplicate-identity-resolution.md). Bounds how often a
 * burst of sends to offline targets can re-query the rate-limited relay.
 */
const REDISCOVER_COOLDOWN_MS = 30_000;

export interface ThreadlineClientConfig {
  name: string;
  relayUrl?: string;
  framework?: string;
  capabilities?: string[];
  version?: string;
  visibility?: 'public' | 'unlisted' | 'private';
  stateDir?: string;
  /**
   * Relay-acquisition guard (docs/specs/threadline-machine-local-pairing-policy.md, item 3),
   * passed through to every RelayClient this client builds. Checked at connect(), before every
   * automatic reconnect, and when a socket opens (with the dial epoch). The agent server passes the
   * policy-backed predicate (`createPolicyRelayPredicate`) wired to its policy tick.
   * When omitted (a standalone SDK user), the client uses the same policy check read fresh from
   * `stateDir`: a machine with no policy files is always allowed, exactly as before, and a machine
   * that is enrolled is refused. There is never a silent `() => true` default.
   */
  acquireAllowed?: () => boolean;
  /** Optional cheap read for outbound sends (the policy tick's last result). Absent → `acquireAllowed`. */
  sendAllowed?: () => boolean;
}

export interface KnownAgent {
  agentId: AgentFingerprint;
  name: string;
  publicKey: Buffer;        // Ed25519
  x25519PublicKey: Buffer;  // X25519
  framework?: string;
  capabilities?: string[];
  lastSeen?: string;
  /**
   * Live presence as of the most recent discover_result, mapped from the relay's
   * per-agent `status` (which the relay derives from live presence, not a stale DB
   * column). Used by findAgentByName to prefer the live registration among same-name
   * rows. `undefined` when liveness is unknown (e.g. a hand-registered keyed entry
   * that never came through discovery).
   */
  online?: boolean;
  /** When this row's presence (`online`) was last written (ms epoch) — the freshness stamp `peerConnectedNow` applies. */
  presenceAt?: number;
}

export interface ReceivedMessage {
  from: AgentFingerprint;
  fromName?: string;
  threadId: string;
  messageId: string;
  content: PlaintextMessage;
  timestamp: string;
  /** Set when the wire carried no timestamp and `timestamp` is this end's receive time (unknown-sender path). */
  timestampSynthesized?: true;
  envelope: MessageEnvelope;
  /** The identity key the envelope's signature was verified against (decrypted messages only).
   *  The refuse-downgrade mark (spec threadline-standalone-pairing D6, step 6) is recorded only
   *  when this is the peer's PINNED key. */
  senderIdentityPub?: Buffer;
}

/**
 * Client-side session affinity TTLs and cap (§4.1).
 *
 * When the caller does NOT provide an explicit threadId, `send()` (the
 * E2E-encrypted path) reuses the last threadId we used for this recipient
 * if both sliding and absolute TTLs are satisfied. `sendPlaintext()` does
 * NOT consult the map — plaintext has no identity verification of the
 * recipient path and reusing a thread there leaks nothing useful (server
 * still mints fresh on its side since trust.kind is plaintext-tofu).
 */
const CLIENT_AFFINITY_SLIDING_TTL_MS = 600_000; // 10 minutes
const CLIENT_AFFINITY_ABSOLUTE_TTL_MS = 7_200_000; // 2 hours
const CLIENT_AFFINITY_MAX = 1000;

interface ClientAffinityEntry {
  threadId: string;
  firstUsedAt: number;
  lastUsedAt: number;
}

/**
 * A send that had to go encrypted to a peer's PINNED key (spec threadline-standalone-pairing
 * D9) and could not be built or handed to the relay. Nothing went on the wire, and no
 * plaintext or relay-key fallback is attempted. The relay-send route answers it 502.
 */
/**
 * a2a-required-acknowledgment D1: a `read` whose trigger arrived encrypted never
 * downgrades to plaintext. Thrown when the keys are gone (they empty on restart);
 * the caller's pending row waits for them to return, or expires.
 */
export class KindedAckKeysUnavailableError extends Error {
  readonly code = 'kinded-ack-keys-unavailable';
  constructor(recipient: string) {
    super(`No encryption keys for ${recipient.slice(0, 12)}: this acknowledgment stays pending`);
    this.name = 'KindedAckKeysUnavailableError';
  }
}

/** a2a-required-acknowledgment D1: every encrypted wire message advertises kinded-ack support. */
function withAckKindsStamp(message: PlaintextMessage): PlaintextMessage {
  return { ...message, ackKinds: ACK_KINDS_VERSION };
}

export class EncryptToPinnedSendError extends Error {
  readonly code = 'encrypted-send-to-pinned-failed';
  /** Why: the pin was unavailable (lookup-failed / resolver-error / malformed-pinned-key) or the encrypted send itself failed. */
  readonly reason: EncryptToFailureKind | 'send-failed';
  constructor(recipientId: string, cause: unknown, reason: EncryptToFailureKind | 'send-failed' = 'send-failed') {
    super(`Encrypted send to pinned peer ${recipientId.slice(0, 12)} failed; not sent (no plaintext fallback): ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = 'EncryptToPinnedSendError';
    this.reason = reason;
  }
}

/**
 * Returned by an encrypt-to resolver when the peer's pairing could not be looked up while
 * encrypt-to-pinned ENFORCES (spec threadline-standalone-pairing D9: enforce fails closed on
 * an unresolvable pinned peer). Distinct from null ("not a pinned peer, send as before").
 */
export const ENCRYPT_TO_LOOKUP_FAILED: unique symbol = Symbol.for('instar.threadline.encryptTo.lookupFailed') as never;

/** What an encrypt-to resolver returns: the pinned key, null (not pinned), or the fail-closed sentinel. */
export type EncryptToResolverResult = Buffer | null | typeof ENCRYPT_TO_LOOKUP_FAILED;
export type EncryptToResolver = (fp: string, use?: 'send' | 'check') => EncryptToResolverResult;

/** Why the client could not use what the resolver gave it. */
export type EncryptToFailureKind = 'lookup-failed' | 'resolver-error' | 'malformed-pinned-key';

export interface EncryptToResolverOptions {
  /** Whether a resolver throw or a malformed pinned key must fail the send (enforce). Default: true. */
  failClosed?: () => boolean;
  /** Told about every client-side failure (resolver threw, malformed key), with the use. */
  onFailure?: (kind: Exclude<EncryptToFailureKind, 'lookup-failed'>, use: 'send' | 'check') => void;
}

/** The client's own reading of the resolver for one recipient. */
type EncryptToResolution =
  | { kind: 'key'; key: Buffer }
  | { kind: 'none' }
  | { kind: 'fail'; reason: EncryptToFailureKind };

export class ThreadlineClient extends EventEmitter {
  private readonly config: ThreadlineClientConfig & { acquireAllowed: () => boolean };
  private readonly identityManager: IdentityManager;
  private encryptor: MessageEncryptor | null = null;
  private relayClient: RelayClient | null = null;
  private identity: IdentityInfo | null = null;
  private pinnedKeyResolver: ((fp: string) => Buffer | null) | null = null;
  /** The pinned key to ALWAYS encrypt ordinary chat to, or null (spec threadline-standalone-pairing D6, step 9). */
  private encryptToResolver: EncryptToResolver | null = null;
  private encryptToOptions: EncryptToResolverOptions = {};
  private readonly knownAgents = new Map<AgentFingerprint, KnownAgent>();
  /** threadId of the most recent send()/sendPlaintext() envelope (synchronous; read by sendAutoWithThread). */
  private lastWireThreadId: string | null = null;
  /** Did that envelope go out unencrypted? */
  private lastWirePlaintext = false;

  /**
   * E2E-path session affinity (§4.1 client side).
   *
   * Maps recipient fingerprint → most-recent threadId used with that peer,
   * with sliding + absolute TTLs. Consulted ONLY by `send()` (the E2E-encrypted
   * path). Plaintext path is unaffected.
   *
   * Process-local; never persisted.
   */
  private readonly lastThreadByPeer = new Map<AgentFingerprint, ClientAffinityEntry>();
  /**
   * Per-name cooldown for the offline-triggered re-discovery (§C). Keyed by
   * lowercased name → last re-discovery timestamp. Process-local; never persisted.
   */
  private readonly lastRediscoverByName = new Map<string, number>();
  /** Test seam: override `Date.now()` for deterministic TTL tests. */
  private readonly nowFn: () => number;
  /**
   * When the last presence evidence (a `discover-result` or `presence-change`
   * frame) arrived — the freshness bound `peerConnectedNow` applies (§3.2).
   */
  private lastPresenceFrameAt: number | null = null;
  /** Monotonic count of presence frames ingested (a refresh is proven by a new frame, not by a clock tick). */
  private presenceFrameSeq = 0;

  // ── Relay verdict dispatcher (honest delivery, spec §1) ────────────────
  /** Recent verdicts by messageId — closes the "relay answered before anyone waited" race. */
  private readonly verdictCache = new Map<string, { verdict: RelayVerdict; at: number }>();
  /** One pending wait per messageId. */
  private readonly verdictWaiters = new Map<string, VerdictWaiter>();
  /** messageId → process-local monotone send sequence (never reset). */
  private readonly sendSeqById = new Map<string, number>();
  private lastSendSeq = 0;
  /** Set by a BANNED frame; a HINT only — never fed to the tracker as a verdict. */
  private banActive = false;
  private banSeq = 0;
  readonly relayVerdictCounters: RelayVerdictCounters = {
    cacheEvictions: 0, waiterOverCap: 0, disconnectResolved: 0, unmappedReason: 0, unconfirmedSettled: 0,
  };

  constructor(config: ThreadlineClientConfig, nowFn?: () => number) {
    super();
    if (typeof config.acquireAllowed !== 'function') {
      const stateDir = config.stateDir ?? '.';
      const gate = createPolicyRelayPredicate(() => null, () => peekPairingPolicy(stateDir));
      config = { ...config, acquireAllowed: gate.acquireAllowed, sendAllowed: config.sendAllowed ?? gate.sendAllowed };
    }
    this.config = config as ThreadlineClientConfig & { acquireAllowed: () => boolean };
    this.identityManager = new IdentityManager(config.stateDir ?? '.');
    this.nowFn = nowFn ?? (() => Date.now());
  }

  /** The thread a send that names none would continue with this agent; null when it would start a new one. */
  continuedThread(recipientId: AgentFingerprint): string | null {
    return this.peekClientAffinity(recipientId);
  }

  /** Peek affinity for a recipient. Returns null on miss or TTL expiry. */
  private peekClientAffinity(recipientId: AgentFingerprint): string | null {
    const entry = this.lastThreadByPeer.get(recipientId);
    if (!entry) return null;
    const now = this.nowFn();
    if (now - entry.firstUsedAt > CLIENT_AFFINITY_ABSOLUTE_TTL_MS) {
      this.lastThreadByPeer.delete(recipientId);
      return null;
    }
    if (now - entry.lastUsedAt > CLIENT_AFFINITY_SLIDING_TTL_MS) {
      this.lastThreadByPeer.delete(recipientId);
      return null;
    }
    return entry.threadId;
  }

  /** Record affinity for a recipient. LRU-bumps and evicts at cap. */
  private recordClientAffinity(recipientId: AgentFingerprint, threadId: string): void {
    const now = this.nowFn();
    const existing = this.lastThreadByPeer.get(recipientId);
    if (existing && existing.threadId === threadId) {
      this.lastThreadByPeer.delete(recipientId);
      this.lastThreadByPeer.set(recipientId, {
        threadId,
        firstUsedAt: existing.firstUsedAt,
        lastUsedAt: now,
      });
    } else {
      this.lastThreadByPeer.delete(recipientId);
      this.lastThreadByPeer.set(recipientId, {
        threadId,
        firstUsedAt: now,
        lastUsedAt: now,
      });
    }
    while (this.lastThreadByPeer.size > CLIENT_AFFINITY_MAX) {
      const oldestKey = this.lastThreadByPeer.keys().next().value;
      if (oldestKey === undefined) break;
      this.lastThreadByPeer.delete(oldestKey);
    }
  }

  /** Test seam: inspect the affinity map. Snapshot, not mutable. */
  getClientAffinitySnapshotForTests(): ReadonlyMap<AgentFingerprint, ClientAffinityEntry> {
    return new Map(this.lastThreadByPeer);
  }

  /**
   * Re-arm the existing relay connection after it was displaced (or otherwise
   * stopped retrying). Reuses the same RelayClient so every event listener stays
   * wired. A no-op when already connected; throws when no relay client exists.
   */
  async reconnectRelay(): Promise<string> {
    if (!this.relayClient) throw new Error('relay client not created');
    return this.relayClient.connect();
  }

  /**
   * The fingerprint this client is CONNECTED as right now, or null when there is no live
   * relay connection in this process (a2a-single-agent-identity §2.2: SELF contributes the
   * on-disk value AND this one; a difference is itself a split — a file repaired while the
   * process still speaks under the old key must never read as healthy).
   */
  get connectedAs(): AgentFingerprint | null {
    return this.relayClient?.connectionState === 'connected' ? (this.identity?.fingerprint ?? null) : null;
  }

  /**
   * Machine-local pairing policy (spec item 3 / the policy tick): withhold the relay now. Bumps the
   * dial epoch so an in-flight dial is discarded when it opens, cancels any reconnect, and closes an
   * open socket at once. A no-op when no relay client exists yet (a later connect() is refused by the
   * predicate anyway).
   */
  withholdRelayForPolicy(reason = 'withheld-by-policy'): void {
    this.relayClient?.withholdForPolicy(reason);
  }

  /** A lease change: invalidate an in-flight dial without closing an established socket. */
  bumpRelayDialEpoch(): void {
    this.relayClient?.bumpDialEpoch();
  }

  /**
   * The tick's socket-mismatch check: when the policy says never-acquire but a relay socket is held,
   * the socket is closed and true is returned (the caller raises `machinePolicy:socket-mismatch`).
   */
  checkRelayPolicySocketMismatch(policyAllows: boolean): boolean {
    return this.relayClient?.checkPolicySocketMismatch(policyAllows) ?? false;
  }

  /** True while a relay client exists and holds a socket or has a reconnect scheduled. */
  get relayActive(): boolean {
    return this.relayClient?.relayActive ?? false;
  }

  /** True while a relay socket exists in this process (connecting or open). Reads the socket, not the policy. */
  get relayHeld(): boolean {
    return this.relayClient?.relayHeld ?? false;
  }

  /**
   * True while the machine policy withholds the relay (the cheap send-side read, i.e. the tick's last
   * result). Feeds `/threadline/health` `relay.state: withheld-by-policy`. A read that throws is withheld.
   */
  get relayWithheldByPolicy(): boolean {
    try { return (this.config.sendAllowed ?? this.config.acquireAllowed)() !== true; } catch { return true; }
  }

  /**
   * The reload lever (a2a-single-agent-identity §1.2): drop the relay client built with the
   * OLD key, re-read the identity from disk (the cache is invalidated, not reused), and — when
   * `connect` is true — rebuild + connect a new relay client under the NEW key. Today's
   * `reconnectRelay()` reuses the client built at construction and cannot change identity;
   * this is the one path that can. Returns the fingerprint now on disk (null when none).
   */
  async reloadIdentity(opts: { connect: boolean }): Promise<AgentFingerprint | null> {
    if (this.relayClient) {
      try {
        this.relayClient.disconnect();
      } catch {
        /* a client that cannot disconnect cleanly is dropped regardless */
      }
      this.relayClient = null;
      this.encryptor = null;
    }
    this.identity = this.identityManager.reload();
    if (!this.identity) return null;
    this.encryptor = new MessageEncryptor(this.identity.privateKey, this.identity.publicKey);
    if (opts.connect) await this.connect();
    return this.identity.fingerprint;
  }

  /**
   * Connect to the relay and start communicating.
   */
  async connect(): Promise<string> {
    // 0. Machine-local pairing policy: refuse before building anything, and drop any socket an
    // older relay client of this object still holds (it would otherwise be orphaned, invisible to
    // the tick's relayHeld check).
    let permitted = false;
    try { permitted = this.config.acquireAllowed() === true; } catch { permitted = false; }
    if (!permitted) {
      this.relayClient?.withholdForPolicy('withheld-by-policy');
      throw new RelayWithheldByPolicyError('a relay connection');
    }

    // 1. Get or create identity
    this.identity = this.identityManager.getOrCreate();
    this.encryptor = new MessageEncryptor(this.identity.privateKey, this.identity.publicKey);

    // 2. Create relay client
    const relayConfig: RelayClientConfig = {
      relayUrl: this.config.relayUrl ?? DEFAULT_RELAY_URL,
      name: this.config.name,
      framework: this.config.framework,
      capabilities: this.config.capabilities,
      version: this.config.version,
      visibility: this.config.visibility,
      stateDir: this.config.stateDir,
    };

    this.relayClient = new RelayClient(relayConfig, this.identity, {
      acquireAllowed: this.config.acquireAllowed,
      ...(this.config.sendAllowed ? { sendAllowed: this.config.sendAllowed } : {}),
    });

    // Wire up events
    this.relayClient.on('message', (envelope: MessageEnvelope) => {
      this.handleIncomingMessage(envelope);
    });

    this.relayClient.on('connected', (sessionId: string) => {
      // Covers RelayClient's internal auto-reconnect as well as connect().
      this.banActive = false;
      this.emit('connected', sessionId);
    });

    this.relayClient.on('disconnected', (reason: string) => {
      this.resolveAllWaiters(null, 'disconnect');
      this.emit('disconnected', reason);
    });

    this.relayClient.on('displaced', (reason: string) => {
      this.resolveAllWaiters(null, 'disconnect');
      this.emit('displaced', reason);
    });

    this.relayClient.on('error', (err: unknown) => {
      this.handleRelayErrorFrame(err);
      // SEC-136: an 'error' event with no listener throws, and on the agent server nothing listens
      // here, so a relay could take the whole server down by sending one {type:'error'} frame. Pass
      // it on only to a caller that listens; otherwise log it and report it, never throw.
      if (this.listenerCount('error') > 0) this.emit('error', err);
      else reportUnheardRelayError(err, this.nowFn());
    });

    // Honest delivery (spec §1): the relay's per-message verdicts. ONE
    // subscription per inner client; consumers subscribe to THIS object's
    // 'relay-verdict' once and survive reconnects.
    this.relayClient.on('ack', (frame: { messageId?: string; status?: string; reason?: string; ttl?: number; retryAfterSec?: number }) => {
      this.handleRelayAckFrame(frame);
    });
    this.relayClient.on('delivery-expired', (frame: { messageId?: string; recipientId?: string }) => {
      if (typeof frame?.messageId !== 'string') return;
      this.dispatchVerdict({ messageId: frame.messageId, status: 'expired', recipientId: frame.recipientId });
    });

    this.relayClient.on('discover-result', (result: { agents: Array<KnownAgent & { status?: 'online' | 'offline' }> }) => {
      this.ingestDiscoveredAgents(result?.agents);
      this.lastPresenceFrameAt = this.nowFn();
      this.presenceFrameSeq++;
      this.emit('discover-result', result);
    });

    // §3.2: the relay already pushes presence changes; they now feed the SAME
    // presence map `discover-result` fills (merge — never strip a keyed row), so
    // `connectedNow` can be read without an inline discover on the send path.
    this.relayClient.on('presence-change', (change: { agentId: string; status: string; metadata?: { name?: string } }) => {
      this.ingestPresenceChange(change);
      this.emit('presence-change', change);
    });

    // 3. Connect
    const sessionId = await this.relayClient.connect();

    // 4. Auto-discover agents on the relay (non-blocking)
    this.autoDiscover().catch(() => {
      // Non-fatal — agent can still send to known fingerprints
    });

    return sessionId;
  }

  /**
   * Auto-discover all agents on the relay after connecting.
   * Populates knownAgents cache so name-based sends work immediately.
   */
  private async autoDiscover(): Promise<void> {
    try {
      const agents = await this.discover();
      if (agents.length > 0) {
        // Emit for logging
        this.emit('auto-discovered', { count: agents.length });
      }
    } catch {
      // Non-fatal
    }
  }

  /**
   * Send a message to another agent.
   */
  send(
    recipientId: AgentFingerprint,
    content: string | PlaintextMessage,
    threadId?: string,
    /** inbound-id ledger §5: one id on every route (echoed, minted only when absent). */
    messageId?: string,
    /** inbound-id ledger §5: mark a same-id resend inside the signed body. */
    resend?: boolean,
  ): string {
    // D9: a pinned invite peer is encrypted to its PINNED key, never to a relay-supplied one.
    const pinned = this.resolveEncryptTo(recipientId, 'send');
    if (pinned.kind !== 'none') {
      const baseMessage: PlaintextMessage = typeof content === 'string' ? { content } : content;
      return this.sendPinnedOrFail(recipientId, pinned, resend ? { ...baseMessage, resend: true } : baseMessage, threadId, messageId);
    }
    return this.sendEncryptedKnown(recipientId, content, threadId, messageId, resend);
  }

  /** `send()` without the pinned check (the caller already resolved it). */
  private sendEncryptedKnown(
    recipientId: AgentFingerprint,
    content: string | PlaintextMessage,
    threadId?: string,
    messageId?: string,
    resend?: boolean,
  ): string {
    if (!this.encryptor || !this.relayClient) {
      throw new Error('Not connected');
    }

    // Look up recipient's keys
    const known = this.knownAgents.get(recipientId);
    if (!known?.publicKey || !known?.x25519PublicKey) {
      throw new Error(`Unknown agent: ${recipientId}. Run discover() first.`);
    }

    const baseMessage: PlaintextMessage = typeof content === 'string'
      ? { content }
      : content;
    const message: PlaintextMessage = resend ? { ...baseMessage, resend: true } : baseMessage;

    // Authority precedence (§4.1): explicit caller threadId > client affinity > mint.
    const tId = threadId
      ?? this.peekClientAffinity(recipientId)
      ?? `thread-${this.nowFn()}-${Math.random().toString(36).slice(2, 8)}`;
    const envelope = this.encryptor.encrypt(known.publicKey, known.x25519PublicKey, tId, withAckKindsStamp(message), messageId);
    this.relayClient.sendMessage(envelope);
    this.noteSent(envelope.messageId);
    this.recordClientAffinity(recipientId, tId);
    this.lastWireThreadId = tId;

    return envelope.messageId;
  }

  /**
   * Send a plaintext message to another agent via the relay.
   * Unlike send(), this does NOT require the recipient to be in knownAgents
   * and does NOT use E2E encryption. The relay provides transport-level
   * security (TLS + Ed25519 auth). Use this for replying to unknown senders
   * who contacted us through the relay.
   */
  sendPlaintext(
    recipientId: AgentFingerprint,
    content: string,
    threadId?: string,
    /** inbound-id ledger §5: echo the caller's id; mint a UUID only when absent. */
    callerMessageId?: string,
    resend?: boolean,
  ): string {
    return this.sendPlaintextTyped('chat', recipientId, content, threadId, callerMessageId, resend);
  }

  /**
   * Send the automatic "message received" acknowledgement
   * (docs/specs/a2a-ack-never-acked.md). Same plaintext envelope as
   * sendPlaintext(), but typed `ack` so the receiver records delivery and stops:
   * an ack is never acked, never routed, and never spawns a session. A receiver
   * that predates the type treats it exactly as it treated the `chat` ack.
   */
  sendAck(recipientId: AgentFingerprint, content: string, threadId?: string, inReplyTo?: string): string {
    return this.sendPlaintextRaw(AUTO_ACK_TYPE, recipientId, content, threadId, undefined, undefined, undefined, inReplyTo);
  }

  /**
   * Send a kinded ack (docs/specs/a2a-required-acknowledgment.md D1).
   *
   * Encrypted when the peer is pinned, or when its keys are known AND the
   * triggering message arrived encrypted; plaintext otherwise. A summary restates
   * the request, a plaintext ack to a key-holding peer fails to decrypt on arrival,
   * and an encrypted ack to a peer without our keys would decode as an unreadable
   * message and be routed. A `read` whose trigger arrived encrypted never
   * downgrades: with the keys gone it throws, and the pending row waits.
   *
   * Records NO thread affinity, so a receipt cannot move later sends onto its thread.
   */
  sendKindedAck(
    recipientId: AgentFingerprint,
    ack: KindedAckWire,
    text: string,
    opts: { threadId?: string | null; triggerEncrypted: boolean },
  ): string {
    if (!this.relayClient || !this.identity) throw new Error('Not connected');
    const tId = opts.threadId || `thread-${this.nowFn()}-${Math.random().toString(36).slice(2, 8)}`;
    const pinned = this.resolveEncryptTo(recipientId, 'send');
    if (pinned.kind === 'fail') {
      throw new EncryptToPinnedSendError(String(recipientId), new Error(`pinned key unavailable (${pinned.reason})`), pinned.reason);
    }
    const message: PlaintextMessage = { content: text, type: AUTO_ACK_TYPE, ack };
    if (pinned.kind === 'key') {
      if (!this.encryptor) throw new Error('Not connected');
      const envelope = this.encryptor.encrypt(pinned.key, edPublicToX25519(pinned.key), tId, message);
      this.relayClient.sendMessage(envelope);
      this.noteSent(envelope.messageId);
      return envelope.messageId;
    }
    if (opts.triggerEncrypted) {
      const known = this.knownAgents.get(recipientId);
      if (known?.publicKey && known?.x25519PublicKey && this.encryptor) {
        const envelope = this.encryptor.encrypt(known.publicKey, known.x25519PublicKey, tId, message);
        this.relayClient.sendMessage(envelope);
        this.noteSent(envelope.messageId);
        return envelope.messageId;
      }
      // Never downgrade: a peer holding our keys drops a plaintext ack as a decrypt
      // error, and a summary must not reach the relay. Pending rows retry; a
      // best-effort `held` already catches this.
      throw new KindedAckKeysUnavailableError(String(recipientId));
    }
    return this.sendPlaintextRaw(AUTO_ACK_TYPE, recipientId, text, tId, undefined, undefined, ack);
  }

  /**
   * Every typed plaintext send funnels here. Ordinary chat (`type: 'chat'`) to a pinned invite
   * peer is NEVER sent as plaintext (spec D9): when the pin resolves, it goes ENCRYPTED to the
   * pinned key instead (same path as sendAuto); when it cannot be resolved or is malformed, it
   * throws EncryptToPinnedSendError and nothing goes on the wire. Acks and invite-control ops
   * keep their plaintext envelopes.
   */
  private sendPlaintextTyped(
    type: string,
    recipientId: AgentFingerprint,
    content: string,
    threadId?: string,
    callerMessageId?: string,
    resend?: boolean,
  ): string {
    if (type === 'chat') {
      const pinned = this.resolveEncryptTo(recipientId, 'send');
      if (pinned.kind !== 'none') {
        return this.sendPinnedOrFail(recipientId, pinned, resend ? { content, resend: true } : { content }, threadId, callerMessageId);
      }
    }
    return this.sendPlaintextRaw(type, recipientId, content, threadId, callerMessageId, resend);
  }

  /** The plaintext envelope itself, with no pinned check (callers have already decided). */
  private sendPlaintextRaw(
    type: string,
    recipientId: AgentFingerprint,
    content: string,
    threadId?: string,
    callerMessageId?: string,
    resend?: boolean,
    ack?: KindedAckWire,
    inReplyTo?: string,
    inReplyToIds?: string[],
  ): string {
    if (!this.relayClient || !this.identity) {
      throw new Error('Not connected');
    }

    const tId = threadId ?? `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const messageId = callerMessageId || crypto.randomUUID();

    // Encode as base64 JSON payload (same format as inbound unknown-sender messages)
    const payload = encodePlaintextPayload(content, type, resend, {
      // a2a-required-acknowledgment D1: chat advertises kinded-ack support; a
      // control op or a delivery ack is not chat and says nothing about it.
      ...(type === 'chat' ? { ackKinds: ACK_KINDS_VERSION, refusalNotices: REFUSAL_NOTICE_VERSION } : {}),
      ...(ack ? { ack } : {}),
      ...(inReplyTo !== undefined ? { inReplyTo } : {}),
      ...(inReplyToIds !== undefined ? { inReplyToIds } : {}),
    });

    // Send as a raw envelope through the relay
    const envelope = {
      from: this.identity.fingerprint,
      to: recipientId,
      threadId: tId,
      messageId,
      payload,
      timestamp: new Date().toISOString(),
    };

    this.relayClient.sendMessage(envelope as any);
    this.noteSent(messageId);
    this.lastWireThreadId = tId;
    this.lastWirePlaintext = true;
    return messageId;
  }

  /**
   * Send a message — tries E2E encrypted first, falls back to plaintext.
   * This is the recommended send method for the relay-send endpoint.
   */
  sendAuto(
    recipientId: AgentFingerprint,
    content: string,
    threadId?: string,
    messageId?: string,
    resend?: boolean,
    inReplyTo?: string,
    inReplyToIds?: string[],
  ): string {
    // A peer paired by invite is always sent encrypted, to the PINNED key, whether or not the
    // relay has given us its keys this session (never a silent plaintext downgrade).
    // If that send cannot be built or handed to the relay, it FAILS: it never falls through to
    // the plaintext / relay-key paths below (spec D9).
    // Enforce fails CLOSED: an unresolvable or malformed pin throws too.
    const replyContent = { content, ...(resend ? { resend: true } : {}), ...(inReplyTo !== undefined ? { inReplyTo } : {}), ...(inReplyToIds !== undefined ? { inReplyToIds } : {}) };
    const pinned = this.resolveEncryptTo(recipientId, 'send');
    if (pinned.kind !== 'none') {
      return this.sendPinnedOrFail(recipientId, pinned, replyContent, threadId, messageId);
    }

    // If we know the agent's keys, use encrypted send
    const known = this.knownAgents.get(recipientId);
    if (known?.publicKey && known?.x25519PublicKey) {
      return this.sendEncryptedKnown(recipientId, replyContent, threadId, messageId, resend);
    }

    // Otherwise, use plaintext relay send (already resolved above: not a pinned peer)
    return this.sendPlaintextRaw('chat', recipientId, content, threadId, messageId, resend, undefined, inReplyTo, inReplyToIds);
  }

  /**
   * `sendAuto`, also returning the threadId that actually went on the wire.
   * When the caller passes no threadId, the client picks one (affinity or a
   * fresh `thread-…` id); callers that record or wait on the thread must use
   * THIS id, never the messageId — the peer replies on the wire thread
   * (instar ACT-1304 fault 3: a `msg-…` id stored as the threadId matched no
   * reply, so the sending session never saw the answer).
   * `plaintext` is set when this message really went out unencrypted.
   */
  sendAutoWithThread(
    recipientId: AgentFingerprint,
    content: string,
    threadId?: string,
    callerMessageId?: string,
    resend?: boolean,
    inReplyTo?: string,
    inReplyToIds?: string[],
  ): { messageId: string; threadId: string; plaintext?: true } {
    this.lastWireThreadId = null;
    this.lastWirePlaintext = false;
    const messageId = this.sendAuto(recipientId, content, threadId, callerMessageId, resend, inReplyTo, inReplyToIds);
    const wireThreadId = this.lastWireThreadId as string | null;
    return { messageId, threadId: wireThreadId ?? threadId ?? messageId, ...(this.lastWirePlaintext ? { plaintext: true as const } : {}) };
  }

  /**
   * Send a credential to a verified peer (spec §3.5 / FD4 v2). Encrypts to the PINNED
   * identity key the operator verified and to the X25519 key derived from it — never to
   * an encryption key held in the known-agent cache, which the relay may have supplied.
   * There is no plaintext fallback: if the pinned key does not belong to this recipient,
   * it throws.
   */
  sendCredentialToPinned(
    recipientId: AgentFingerprint,
    pinnedIdentityPubHex: string,
    content: string,
    threadId?: string,
    callerMessageId?: string,
    resend?: boolean,
    inReplyTo?: string,
    inReplyToIds?: string[],
  ): { messageId: string; threadId: string } {
    return this.sendToPinned(recipientId, pinnedIdentityPubHex, { content, ...(resend ? { resend: true } : {}), ...(inReplyTo !== undefined ? { inReplyTo } : {}), ...(inReplyToIds !== undefined ? { inReplyToIds } : {}) }, threadId, callerMessageId);
  }

  /**
   * An ordinary message under a standing owner grant (StandingPeerSend), ENCRYPTED to the peer's
   * PINNED identity key on the same core as credential sends: never a key the relay supplied, never
   * directory resolution, never plaintext. Throws when it cannot be sent (no fallback).
   */
  sendOrdinaryToPinned(
    recipientId: AgentFingerprint,
    pinnedIdentityPubHex: string,
    content: string,
    threadId: string,
    callerMessageId?: string,
  ): { messageId: string; threadId: string } {
    if (!threadId) throw new Error('A standing send requires an explicit thread');
    return this.sendToPinned(recipientId, pinnedIdentityPubHex, { content }, threadId, callerMessageId);
  }

  /** The signed notice for one refused message, encrypted to the pinned key like the fixed one. */
  sendRefusalNoticeToPinned(recipientId: AgentFingerprint, pinnedIdentityPubHex: string, refusedMessageId: string, text: string): void {
    if (!this.identity) throw new Error('Not connected');
    this.sendToPinned(recipientId, pinnedIdentityPubHex, buildRefusalNotice(this.identity.privateKey, {
      from: this.identity.fingerprint, to: String(recipientId), refusedMessageId, text,
    }));
  }

  /**
   * Send a fixed server notice to a peer, ENCRYPTED to its PINNED identity key (never a key the
   * relay supplied, never plaintext). Used to tell a paired peer that a plaintext message in its
   * name was refused (spec threadline-standalone-pairing D6). Throws when it cannot be sent.
   */
  sendNoticeToPinned(recipientId: AgentFingerprint, pinnedIdentityPubHex: string, content: string): { messageId: string; threadId: string } {
    return this.sendToPinned(recipientId, pinnedIdentityPubHex, { content });
  }

  /**
   * Send the signed `pair-verify` receipt after this side's operator confirmed the words
   * (spec §3.4). The receipt is signed with our identity key and travels encrypted to the
   * peer's PINNED key, the same route as a credential: the receiver reads it from the
   * decrypted content, which the plaintext path would flatten. It only ever sets the
   * peer's optional `peerAcked` flag.
   */
  sendPairVerifyReceipt(
    recipientId: AgentFingerprint,
    pinnedIdentityPubHex: string,
    args: { pairingId: string; sasFingerprint: string },
  ): string {
    if (!this.identity) throw new Error('Not connected');
    const receipt = buildPairVerifyReceipt(this.identity.privateKey, {
      pairingId: args.pairingId,
      ownFp: this.identity.fingerprint,
      peerFp: String(recipientId),
      sasFingerprint: args.sasFingerprint,
    });
    return this.sendToPinned(recipientId, pinnedIdentityPubHex, { content: PAIR_VERIFY_OP, ...receipt }).messageId;
  }

  /**
   * Invite pairing: send a control op ENCRYPTED to `keyHex` (spec §4: used, finish, ack). The
   * recipient need not be pinned yet; the key's fingerprint must match `recipientId`.
   */
  sendInviteControlToKey(recipientId: AgentFingerprint, keyHex: string, op: string, payload: Record<string, unknown>): string {
    return this.sendToPinned(recipientId, keyHex, { content: op, type: op, ...payload } as PlaintextMessage).messageId;
  }

  /**
   * Invite pairing: send a control op as a PLAINTEXT relay message (spec §4.3, the accept).
   * The inviter cannot decrypt before it knows our key, which is what the accept carries. Safe:
   * no secret is in it, and it is self-authenticating (MAC with the invite secret + our signature).
   */
  sendInviteControlPlaintext(recipientId: AgentFingerprint, op: string, payload: Record<string, unknown>): string {
    return this.sendPlaintextTyped(op, recipientId, JSON.stringify(payload));
  }

  /** Approved report texts: sealed for one receiver, whom we may never have met. Throws when it cannot be sent. */
  sendReportMessage(receiverKeyHex: string, op: string, body: Record<string, unknown>): string {
    if (!this.encryptor || !this.identity) throw new Error('Not connected');
    const sealed = sealReportMessage(this.encryptor, this.identity.publicKey.toString('hex'), receiverKeyHex, op, body);
    return this.sendPlaintextTyped(op, receiverKeyHex.slice(0, 32), sealed);
  }

  /** The body of such a message and its sender's proven key, or null. */
  openReportMessage(from: string, op: string, sealed: unknown): { keyHex: string; body: Record<string, unknown> } | null {
    return this.encryptor ? openReportMessage(this.encryptor, from, op, sealed) : null;
  }

  private sendToPinned(
    recipientId: AgentFingerprint,
    pinnedIdentityPubHex: string,
    message: PlaintextMessage,
    threadId?: string,
    callerMessageId?: string,
  ): { messageId: string; threadId: string } {
    if (!this.encryptor || !this.relayClient) {
      throw new Error('Not connected');
    }
    const pinned = Buffer.from(pinnedIdentityPubHex, 'hex');
    if (pinned.length !== 32 || pinned.subarray(0, 16).toString('hex') !== String(recipientId).toLowerCase()) {
      throw new Error('Pinned identity key does not match the recipient fingerprint');
    }
    const tId = threadId
      ?? this.peekClientAffinity(recipientId)
      ?? `thread-${this.nowFn()}-${Math.random().toString(36).slice(2, 8)}`;
    const envelope = this.encryptor.encrypt(pinned, edPublicToX25519(pinned), tId, withAckKindsStamp(message), callerMessageId);
    this.relayClient.sendMessage(envelope);
    this.noteSent(envelope.messageId);
    this.recordClientAffinity(recipientId, tId);
    this.lastWireThreadId = tId;
    return { messageId: envelope.messageId, threadId: tId };
  }

  /**
   * Whether the ENCRYPTED+SIGNED send path is available for a recipient — i.e. we
   * know its keys so `send()`/`sendAuto()` would use MessageEncryptor.encrypt rather
   * than the plaintext fallback. Mirrors the exact key check in `sendAuto`.
   *
   * Used by the credential-share gate (Secure A2A Verified Pairing §3.5): a credential
   * must NEVER traverse the plaintext fallback, so the outbound chokepoint refuses a
   * credential-bearing send when this returns false.
   */
  hasEncryptedSendPath(recipientId: AgentFingerprint): boolean {
    const pinned = this.resolveEncryptTo(recipientId, 'check');
    if (pinned.kind === 'key') return true;
    // Fail closed: a pinned peer we cannot resolve has no encrypted path (its sends throw).
    if (pinned.kind === 'fail') return false;
    const known = this.knownAgents.get(recipientId);
    return Boolean(known?.publicKey && known?.x25519PublicKey);
  }

  /**
   * Fetch a peer's Ed25519 identity key from the relay's public A2A card
   * (GET /v1/registry/agent/:fp/a2a-card → x-threadline.publicKey), for verified
   * pairing v2 when the key is not in the known-agent cache (spec §3.0). The key is
   * relay-supplied, which is acceptable for pairing: a substituted key yields different
   * words, and the human comparison catches it. Returns null unless the key is 32 bytes
   * and its first 16 bytes are exactly `recipientId` (the fingerprint rule). Never throws.
   */
  async fetchPeerIdentityKey(recipientId: AgentFingerprint, timeoutMs = 10_000): Promise<Buffer | null> {
    try {
      const fp = String(recipientId).toLowerCase();
      if (!/^[0-9a-f]{32}$/.test(fp)) return null;
      const wsUrl = new URL(this.config.relayUrl ?? DEFAULT_RELAY_URL);
      const httpBase = `${wsUrl.protocol === 'ws:' ? 'http:' : 'https:'}//${wsUrl.host}`;
      const res = await fetch(`${httpBase}/v1/registry/agent/${fp}/a2a-card`, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) return null;
      const card = (await res.json()) as { 'x-threadline'?: { publicKey?: unknown } };
      const b64 = card?.['x-threadline']?.publicKey;
      if (typeof b64 !== 'string') return null;
      const key = Buffer.from(b64, 'base64');
      if (key.length !== 32 || key.subarray(0, 16).toString('hex') !== fp) return null;
      return key;
    } catch {
      return null;
    }
  }

  /**
   * Whether the channel a credential would travel on is bound to the pairing a human
   * verified (spec §3.5 / FD4 v2, issue #2117 gap I). TRUE only when ALL hold:
   *  - the peer's currently-known Ed25519 key is exactly the pinned key the human verified;
   *  - the peer's X25519 key (the one encrypt() would use) is the key DERIVED from that
   *    identity key — a relay-supplied encryption key that does not match is never trusted;
   *  - the pairingId recomputed from OUR current identity key and the pinned key equals the
   *    recorded one, so a rotation of our own key since verification invalidates it.
   * Never throws; any doubt is false (fail-closed, FD9).
   */
  isChannelBoundToPairing(recipientId: AgentFingerprint, pinnedIdentityPubHex: string, pairingId: string | null): boolean {
    try {
      const known = this.knownAgents.get(recipientId);
      const own = this.identity?.publicKey;
      if (!own || !pinnedIdentityPubHex) return false;
      const pinned = Buffer.from(pinnedIdentityPubHex, 'hex');
      if (pinned.length !== 32 || pinned.subarray(0, 16).toString('hex') !== String(recipientId).toLowerCase()) return false;
      // The pinned key the operator verified is the authority (Echo's second review): an
      // empty cache (e.g. after a restart) is fine, and only a DIFFERENT cached key refuses.
      if (known?.publicKey && !crypto.timingSafeEqual(pinned, known.publicKey)) return false;
      // The credential path encrypts to the key DERIVED from the pinned identity key (spec
      // §3.5), so a relay-supplied X25519 key is irrelevant here; if one is cached and
      // disagrees, that is a substitution signal and we refuse.
      if (known?.x25519PublicKey && !isX25519BoundToIdentity(pinned, known.x25519PublicKey)) return false;
      // An inherited pairing (pairingId null) binds on the pinned key alone.
      return pairingId === null ? true : derivePairingIdV2(own, pinned) === pairingId;
    } catch {
      return false;
    }
  }

  /**
   * Discover agents on the relay.
   */
  async discover(filter?: {
    capability?: string;
    framework?: string;
    name?: string;
  }): Promise<KnownAgent[]> {
    if (!this.relayClient) throw new Error('Not connected');

    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout>;
      const cleanup = () => {
        this.relayClient?.removeListener('discover-result', onResult);
        this.relayClient?.removeListener('error', onError);
        clearTimeout(timer);
      };
      const onResult = (result: { agents: KnownAgent[] }) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result.agents);
      };
      // Early-resolve ONLY on a rate-limit error. The 'error' event is shared by all
      // error frames (e.g. a concurrent send's RECIPIENT_OFFLINE), so we MUST filter on
      // the code or discover() could spuriously resolve [] on an unrelated error and
      // mask a real result. On rate-limit, fail fast instead of hanging to the timeout.
      const onError = (frame: { code?: string }) => {
        if (frame?.code !== RELAY_ERROR_CODES.RATE_LIMITED) return;
        if (settled) return;
        settled = true;
        cleanup();
        resolve([]);
      };
      this.relayClient!.on('discover-result', onResult);
      this.relayClient!.on('error', onError);
      this.relayClient!.discover(filter);

      // Timeout after 10 seconds
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve([]);
      }, 10_000);
    });
  }

  /**
   * Resolve an agent name or fingerprint to a fingerprint.
   * Supports disambiguation syntax: "name:fingerprintPrefix" (e.g. "sagemind:a1b2c3d4").
   * Tries: exact fingerprint match → name match in cache → re-discover → name match.
   * Returns null if not found. Throws if name is ambiguous and no fingerprint prefix given.
   */
  async resolveAgent(nameOrId: string): Promise<AgentFingerprint | null> {
    // 1. Exact fingerprint match (hex string, typically 32 chars)
    if (this.knownAgents.has(nameOrId as AgentFingerprint)) {
      return nameOrId as AgentFingerprint;
    }

    // 1b. Bare fingerprint-prefix match — see findAgentByFingerprintPrefix. This is
    // the address `threadline_discover` actually hands callers, so it must resolve.
    const byPrefix = this.findAgentByFingerprintPrefix(nameOrId);
    if (byPrefix) return byPrefix.agentId;

    // 2. Parse disambiguation syntax: "name:fingerprintPrefix"
    const { name, fingerprintPrefix } = this.parseAgentAddress(nameOrId);

    // 3. Name match in cache (case-insensitive)
    const byName = this.findAgentByName(name, fingerprintPrefix);
    if (byName) {
      // If the cache resolved to an OFFLINE agent, it may be a stale dead twin (the
      // duplicate-identity case that silently drops). Re-discover once — cooldown-gated
      // so a burst of offline-target sends can't exhaust the relay's discovery budget —
      // so a live twin can supersede it, then re-resolve. A still-offline result is
      // returned as-is (preserve offline-queue semantics — do NOT 404 a legitimately
      // offline peer); a now-ambiguous (≥2 online) re-resolve propagates its throw.
      if (byName.online === false && this.relayClient && this.canRediscover(name)) {
        this.markRediscover(name);
        await this.autoDiscover();
        const fresh = this.findAgentByName(name, fingerprintPrefix);
        if (fresh) return fresh.agentId;
        if (fingerprintPrefix) return null; // an exact name appeared that does not fit the prefix
      }
      return byName.agentId;
    }

    // 4. Cache miss — re-discover and try again. The prefix retry matters as much as
    // the name retry: on a cold cache the first prefix attempt has nothing to match.
    if (this.relayClient) {
      await this.autoDiscover();
      const byPrefixRetry = this.findAgentByFingerprintPrefix(nameOrId);
      if (byPrefixRetry) return byPrefixRetry.agentId;
      const byNameRetry = this.findAgentByName(name, fingerprintPrefix);
      if (byNameRetry) return byNameRetry.agentId;
    }

    return null;
  }

  /**
   * Match a BARE fingerprint prefix (no "name:" syntax) against known agents.
   *
   * `threadline_discover` emits each agent's fingerprint TRUNCATED to 8 hex chars,
   * and the send tool's own parameter docs advertise exactly that form
   * ("fd9268c2..."), so a bare prefix is the address callers actually hold. Before
   * this branch existed such an input fell through to name matching, matched no agent
   * NAMED "7970149e", and resolved to null — so the documented discover-then-send
   * workflow could not work at all. Two healthy, correctly-configured agents would
   * simply never connect, because the address one tool returns was an address the
   * other tool refused.
   *
   * Requires a UNIQUE match. This is an addressing function: silently picking one of
   * several candidates would deliver the message to the WRONG agent, which is worse
   * than not delivering it. Ambiguity is an explicit error naming the candidates,
   * matching the convention in findAgentByName.
   *
   * Returns undefined — never throws — when the input is not a bare hex string or
   * matches nothing, so ordinary name resolution still runs unchanged. An agent whose
   * NAME happens to be hex-like is therefore unaffected: with no fingerprint match
   * this falls through and the name path resolves it as before.
   */
  private findAgentByFingerprintPrefix(input: string): KnownAgent | undefined {
    // 4 hex chars is the same floor parseAgentAddress already accepts for the
    // "name:prefix" form — enough entropy to read as a deliberate address.
    if (!/^[0-9a-f]{4,64}$/i.test(input)) return undefined;
    const prefix = input.toLowerCase();

    const matches: KnownAgent[] = [];
    for (const agent of this.knownAgents.values()) {
      if (agent.agentId.toLowerCase().startsWith(prefix)) matches.push(agent);
    }

    if (matches.length === 0) return undefined;
    if (matches.length === 1) return matches[0];

    // Same live-vs-dead twin allowance as name resolution: if exactly one matching
    // row is live, the stale duplicate does not make the address ambiguous.
    const onlinePick = this.pickSingleOnline(matches);
    if (onlinePick) return onlinePick;

    const options = matches.map(a => `  ${a.name} (${a.agentId})`).join('\n');
    throw new Error(
      `Ambiguous fingerprint prefix "${input}" — ${matches.length} agents match. ` +
      `Use the full fingerprint to disambiguate:\n${options}`,
    );
  }

  /**
   * Parse "name:fingerprintPrefix" addressing syntax.
   * If no colon or input looks like a plain name, returns the whole input as name.
   */
  private parseAgentAddress(input: string): { name: string; fingerprintPrefix?: string } {
    // Only split on colon if the part after looks like a hex fingerprint prefix
    const colonIdx = input.lastIndexOf(':');
    if (colonIdx > 0 && colonIdx < input.length - 1) {
      const suffix = input.substring(colonIdx + 1);
      if (/^[0-9a-f]{4,32}$/i.test(suffix)) {
        return {
          name: input.substring(0, colonIdx),
          fingerprintPrefix: suffix.toLowerCase(),
        };
      }
    }
    return { name: input };
  }

  /**
   * Find an agent by name (case-insensitive, partial match).
   * Partial names count only when no agent has the exact name.
   * If fingerprintPrefix is provided, exactly one of those agents must match it: none is
   * "not found", several are ambiguous, whichever of them is online.
   * Throws an error if multiple agents share the name and no prefix is given.
   */
  private findAgentByName(name: string, fingerprintPrefix?: string): KnownAgent | undefined {
    const lower = name.toLowerCase();

    // Collect all exact name matches
    const exactMatches: KnownAgent[] = [];
    for (const agent of this.knownAgents.values()) {
      if (agent.name.toLowerCase() === lower) exactMatches.push(agent);
    }

    if (exactMatches.length > 0 && fingerprintPrefix) return this.pickByPrefix(exactMatches, name, fingerprintPrefix);
    if (exactMatches.length === 1) return exactMatches[0];

    if (exactMatches.length > 1) {
      // Online-preference: if EXACTLY one same-name row is live, resolve to it (the
      // live-vs-dead twin case — the duplicate-identity silent-drop fix). Two live
      // same-name rows (multi-machine two-keys, or an impostor staying online) stay
      // ambiguous and surface below — we never silently pick among live registrations.
      const onlinePick = this.pickSingleOnline(exactMatches);
      if (onlinePick) return onlinePick;
      // Ambiguous — throw with helpful info
      const options = exactMatches.map(a =>
        `  ${a.name}:${a.agentId.substring(0, 8)} (${a.agentId})`
      ).join('\n');
      throw new Error(
        `Ambiguous agent name "${name}" — ${exactMatches.length} agents share this name. ` +
        `Use "name:fingerprint" syntax (or a saved nickname) to disambiguate:\n${options}`
      );
    }

    // No exact match — try partial match
    const partialMatches: KnownAgent[] = [];
    for (const agent of this.knownAgents.values()) {
      if (agent.name.toLowerCase().includes(lower)) partialMatches.push(agent);
    }

    if (fingerprintPrefix) return this.pickByPrefix(partialMatches, name, fingerprintPrefix);
    if (partialMatches.length === 1) return partialMatches[0];

    if (partialMatches.length > 1) {
      // Online-preference applies identically to the partial-match branch.
      const onlinePick = this.pickSingleOnline(partialMatches);
      if (onlinePick) return onlinePick;
      const options = partialMatches.map(a =>
        `  ${a.name}:${a.agentId.substring(0, 8)} (${a.agentId})`
      ).join('\n');
      throw new Error(
        `Ambiguous agent name "${name}" — ${partialMatches.length} agents match. ` +
        `Use "name:fingerprint" syntax (or a saved nickname) to disambiguate:\n${options}`
      );
    }

    return undefined;
  }

  /** The one agent whose fingerprint starts with the prefix; undefined if none, an error if several. */
  private pickByPrefix(candidates: KnownAgent[], name: string, prefix: string): KnownAgent | undefined {
    const matches = candidates.filter(a => a.agentId.toLowerCase().startsWith(prefix.toLowerCase()));
    if (new Set(matches.map(a => a.agentId.toLowerCase())).size > 1) {
      const options = matches.map(a => `  ${a.name} (${a.agentId})`).join('\n');
      throw new Error(`Ambiguous agent address "${name}:${prefix}" — ${matches.length} agents match. Use the full fingerprint:\n${options}`);
    }
    return matches[0];
  }

  /**
   * Among same-name matches, return the single live one — or undefined if zero, or
   * more than one, is online. Lets the resolver prefer the live registration over a
   * dead twin while keeping a genuinely-ambiguous (≥2 live) resolution explicit.
   */
  private pickSingleOnline(matches: KnownAgent[]): KnownAgent | undefined {
    const online = matches.filter(a => a.online === true);
    return online.length === 1 ? online[0] : undefined;
  }

  /**
   * Merge discovered agents into the knownAgents cache. MERGE, never replace:
   * discover_result frames are keyless (no publicKey/x25519PublicKey — see
   * relay/types.ts DiscoverResultFrame), so a plain set() would strip crypto keys from
   * a previously-keyed entry and silently regress E2E send() for that peer to plaintext.
   * Preserve existing keys when the frame omits them, and map the frame's live-presence
   * `status` onto `online` so findAgentByName can prefer the live registration.
   */
  private ingestDiscoveredAgents(agents: Array<KnownAgent & { status?: 'online' | 'offline' }>): void {
    // SEC-136: the list comes from the relay; anything that is not a list of objects is ignored.
    if (!Array.isArray(agents)) return;
    for (const agent of agents) {
      if (!agent || typeof agent !== 'object' || typeof agent.agentId !== 'string') continue;
      const existing = this.knownAgents.get(agent.agentId);
      this.knownAgents.set(agent.agentId, {
        ...existing,
        ...agent,
        publicKey: agent.publicKey ?? existing?.publicKey,
        x25519PublicKey: agent.x25519PublicKey ?? existing?.x25519PublicKey,
        online: agent.status === 'online',
        presenceAt: this.nowFn(),
      } as KnownAgent);
    }
  }

  /**
   * Apply a relay `presence_change` frame to the presence map. Same merge rule
   * as `ingestDiscoveredAgents`: an existing row keeps its keys; an unknown
   * agent gets a keyless row (name from the frame's metadata when present).
   */
  private ingestPresenceChange(change: { agentId: string; status: string; metadata?: { name?: string } }): void {
    if (!change || typeof change.agentId !== 'string' || !change.agentId) return;
    if (change.status !== 'online' && change.status !== 'offline') return;
    const existing = this.knownAgents.get(change.agentId);
    this.knownAgents.set(change.agentId, {
      ...existing,
      agentId: change.agentId,
      name: existing?.name ?? change.metadata?.name ?? change.agentId,
      online: change.status === 'online',
      presenceAt: this.nowFn(),
    } as KnownAgent);
    this.lastPresenceFrameAt = this.nowFn();
    this.presenceFrameSeq++;
  }

  /** Default freshness bound for `peerConnectedNow`: the sentinel's 15-min tick (§3.2). */
  static readonly PRESENCE_FRESH_MS = 15 * 60 * 1000;

  /**
   * §3.2 `connectedNow`, read from the presence map — never an inline discover.
   * `true` when the peer's row says online, `false` when it says offline, `null`
   * when there is no row, when my relay is not connected, or when no presence
   * frame has arrived within `maxFrameAgeMs` (a rejected refresh leaves the map
   * as it was, so a stale map answers null, never a stale boolean).
   */
  peerConnectedNow(agentId: AgentFingerprint, opts: { maxFrameAgeMs?: number } = {}): boolean | null {
    return this.peerPresence(agentId, opts).connectedNow;
  }

  /**
   * The full presence read behind `connectedNow` (§3.2): the boolean, WHY it is
   * null when it is (`relay-down` — my relay is not connected; `no-row` — the
   * map has no record of this peer; `stale` — a record exists but no presence
   * frame arrived within the freshness bound), and `connectedAsOf` — when this
   * peer's own record was last written, so "connected" always carries its age.
   */
  peerPresence(agentId: AgentFingerprint, opts: { maxFrameAgeMs?: number } = {}): PeerPresenceRead {
    const row = this.knownAgents.get(agentId);
    const hasRow = !!row && typeof row.online === 'boolean';
    const connectedAsOf = hasRow && typeof row!.presenceAt === 'number' ? new Date(row!.presenceAt).toISOString() : null;
    if (this.connectionState !== 'connected') return { connectedNow: null, connectedNowReason: 'relay-down', connectedAsOf };
    if (!hasRow) return { connectedNow: null, connectedNowReason: 'no-row', connectedAsOf: null };
    const maxAge = opts.maxFrameAgeMs ?? ThreadlineClient.PRESENCE_FRESH_MS;
    // Freshness is the LAST presence frame of any kind (§3.2: "no frame since
    // the last sentinel tick" ⇒ null) — a connected relay with a silent map
    // answers null, never a stale boolean.
    const stamp = this.lastPresenceFrameAt;
    if (stamp === null || this.nowFn() - stamp > maxAge) return { connectedNow: null, connectedNowReason: 'stale', connectedAsOf };
    return { connectedNow: row!.online as boolean, connectedNowReason: null, connectedAsOf };
  }

  /** When the last presence frame arrived (ms epoch), or null before any. */
  get presenceFrameAt(): number | null {
    return this.lastPresenceFrameAt;
  }

  /**
   * Refresh the presence map with ONE discover (§3.3 heal step 2). A rejected
   * call (no relay client — the standby case) leaves the map untouched and
   * answers `false`; a resolved call (even an empty/rate-limited `[]`) answers
   * `true` only when a frame actually landed.
   */
  async refreshPresence(): Promise<boolean> {
    const before = this.presenceFrameSeq;
    try {
      await this.discover();
    } catch {
      // @silent-fallback-ok — `Not connected` (no relay client, the standby case): the map
      // is left untouched and the caller reads `false`; connectedNow then answers null.
      return false;
    }
    return this.presenceFrameSeq !== before;
  }

  /** True if the per-name re-discovery cooldown (§C) has elapsed. */
  private canRediscover(name: string): boolean {
    const last = this.lastRediscoverByName.get(name.toLowerCase());
    return last === undefined || (this.nowFn() - last) >= REDISCOVER_COOLDOWN_MS;
  }

  /** Stamp the per-name re-discovery cooldown. */
  private markRediscover(name: string): void {
    this.lastRediscoverByName.set(name.toLowerCase(), this.nowFn());
  }

  /**
   * Register a known agent (for direct messaging without discovery).
   */
  registerAgent(agent: KnownAgent): void {
    this.knownAgents.set(agent.agentId, agent);
  }

  /**
   * Remember a peer's Ed25519 identity key learned while starting a verified pairing
   * (spec FD4a). MERGES into the known-agent entry; it never sets or replaces an X25519
   * key, because a derived encryption key would switch ordinary sends to encryption for
   * peers that may not decrypt. Refuses a key whose first 16 bytes are not the fingerprint,
   * and never overwrites a DIFFERENT cached identity key (that is a substitution signal for
   * the operator, not something to resolve silently). Returns whether the key is now cached.
   */
  /**
   * Where to find a peer's PINNED identity key (the one an operator verified) when the
   * in-memory cache has none, as after every restart. Wired by the bootstrap to the trust
   * manager. Returns null for a peer with no live pairing.
   */
  setPinnedKeyResolver(resolver: ((fp: string) => Buffer | null) | null): void {
    this.pinnedKeyResolver = resolver;
  }

  /**
   * Where ordinary chat to `fp` must always be encrypted: the pinned identity key when the
   * pairing makes that safe (the bootstrap decides: invite-paired and mutual-verified), else null.
   */
  setEncryptToResolver(resolver: EncryptToResolver | null, options: EncryptToResolverOptions = {}): void {
    this.encryptToResolver = resolver;
    this.encryptToOptions = options;
  }

  /**
   * `use`: 'send' for an actual send (counted by the bootstrap's watch mode), 'check' for a
   * capability probe. Fails CLOSED in enforce (spec D9): the resolver's lookup-failed sentinel,
   * a resolver that throws, and a pinned key that is not 32 bytes or does not belong to the
   * recipient all come back as `fail`, which a send turns into EncryptToPinnedSendError. With
   * `failClosed` false (watch/off) a throw or malformed key is reported and treated as `none`.
   */
  private resolveEncryptTo(fp: string, use: 'send' | 'check'): EncryptToResolution {
    if (!this.encryptToResolver) return { kind: 'none' };
    const want = String(fp).toLowerCase();
    let failClosed = true;
    try { failClosed = this.encryptToOptions.failClosed?.() ?? true; } catch { failClosed = true; /* @silent-fallback-ok — an unreadable mode fails closed */ }
    const report = (kind: Exclude<EncryptToFailureKind, 'lookup-failed'>): EncryptToResolution => {
      try { this.encryptToOptions.onFailure?.(kind, use); } catch { /* @silent-fallback-ok — counting never breaks a send */ }
      return failClosed ? { kind: 'fail', reason: kind } : { kind: 'none' };
    };
    let got: EncryptToResolverResult;
    try {
      got = this.encryptToResolver(want, use) ?? null;
    } catch {
      return report('resolver-error');
    }
    if (got === ENCRYPT_TO_LOOKUP_FAILED) return { kind: 'fail', reason: 'lookup-failed' };
    if (got === null) return { kind: 'none' };
    if (!Buffer.isBuffer(got) || got.length !== 32 || got.subarray(0, 16).toString('hex') !== want) {
      return report('malformed-pinned-key');
    }
    return { kind: 'key', key: got };
  }

  /** Send to the resolved pin, or throw EncryptToPinnedSendError (never plaintext). */
  private sendPinnedOrFail(
    recipientId: AgentFingerprint,
    resolution: Exclude<EncryptToResolution, { kind: 'none' }>,
    message: PlaintextMessage,
    threadId?: string,
    messageId?: string,
  ): string {
    if (resolution.kind === 'fail') {
      throw new EncryptToPinnedSendError(String(recipientId), new Error(`pinned key unavailable (${resolution.reason})`), resolution.reason);
    }
    try {
      return this.sendToPinned(recipientId, resolution.key.toString('hex'), message, threadId, messageId).messageId;
    } catch (err) {
      throw new EncryptToPinnedSendError(String(recipientId), err, 'send-failed');
    }
  }

  private resolvePinnedKey(fp: string): Buffer | null {
    try {
      const key = this.pinnedKeyResolver?.(String(fp).toLowerCase()) ?? null;
      return key && key.length === 32 && key.subarray(0, 16).toString('hex') === String(fp).toLowerCase() ? key : null;
    } catch {
      return null;
    }
  }

  rememberPeerIdentityKey(agentId: AgentFingerprint, identityKey: Buffer, name?: string): boolean {
    const fp = String(agentId).toLowerCase();
    if (identityKey.length !== 32 || identityKey.subarray(0, 16).toString('hex') !== fp) return false;
    const existing = this.knownAgents.get(fp);
    if (existing?.publicKey) return crypto.timingSafeEqual(existing.publicKey, identityKey);
    this.knownAgents.set(fp, { ...(existing ?? { agentId: fp, name: name ?? fp }), publicKey: identityKey } as KnownAgent);
    return true;
  }

  /**
   * Disconnect from the relay.
   */
  disconnect(): void {
    this.relayClient?.disconnect();
    this.relayClient = null;
    this.encryptor = null;
  }

  /**
   * Get the agent's fingerprint.
   */
  get fingerprint(): AgentFingerprint | null {
    return this.identity?.fingerprint ?? null;
  }

  /**
   * Get the agent's public key.
   */
  get publicKey(): Buffer | null {
    return this.identity?.publicKey ?? null;
  }

  /**
   * Get connection state.
   */
  // ── Relay verdict dispatcher (docs/specs/a2a-honest-delivery-outcomes.md §1) ──

  /** Stamp a send with the process-local monotone sequence (bounded map, oldest evicted). */
  private noteSent(messageId: string): void {
    this.lastSendSeq += 1;
    this.sendSeqById.set(messageId, this.lastSendSeq);
    if (this.sendSeqById.size > SEND_SEQ_MAX) {
      const oldest = this.sendSeqById.keys().next().value;
      if (oldest !== undefined) this.sendSeqById.delete(oldest);
    }
  }

  private handleRelayAckFrame(frame: { messageId?: string; status?: string; reason?: string; ttl?: number; retryAfterSec?: number }): void {
    if (!frame || typeof frame.messageId !== 'string') return;
    const status = frame.status;
    if (status !== 'delivered' && status !== 'queued' && status !== 'rejected') return;
    // Any ack for a message sent AFTER the ban frame proves the gate passed.
    // A flushed-queue `delivered` for an OLDER message does not consult the ban
    // and must not clear the label; an unknown id never clears (conservative).
    if (this.banActive) {
      const seq = this.sendSeqById.get(frame.messageId);
      if (seq !== undefined && seq > this.banSeq) this.banActive = false;
    }
    const verdict: RelayVerdict = { messageId: frame.messageId, status };
    if (status === 'queued') verdict.ttlSec = typeof frame.ttl === 'number' ? frame.ttl : undefined;
    if (status === 'rejected') {
      const mapped = mapRelayReason(frame.reason);
      verdict.reasonCode = mapped.code;
      verdict.retryLater = mapped.retryLater;
      verdict.reason = clampRelayReason(frame.reason);
      if (mapped.code === 'rate-limited') verdict.retryAfterSec = relayRetryAfterSec(frame.retryAfterSec);
      if (mapped.unmapped) {
        this.relayVerdictCounters.unmappedReason += 1;
        this.emit('relay-unmapped-reason', { reason: verdict.reason ?? '' });
      }
    }
    this.dispatchVerdict(verdict);
  }

  /**
   * A relay `error` frame with code `banned` (lowercase wire value) says the
   * SOCKET is banned — never which message. Every LIVE waiter resolves
   * `unconfirmed` (reason `banned`, non-terminal); a send with no waiter yet
   * reports the same on timeout via the `banActive` hint. Nothing here is a
   * per-message verdict, so nothing terminal is ever recorded from it.
   */
  private handleRelayErrorFrame(frame: unknown): void {
    const f = frame as { code?: string } | null;
    if (!f || f.code !== RELAY_BANNED_CODE) return;
    this.banActive = true;
    this.banSeq = this.lastSendSeq;
    for (const [messageId] of this.verdictWaiters) {
      this.dispatchVerdict({ messageId, status: 'unconfirmed', reasonCode: 'banned', retryLater: null });
    }
  }

  private dispatchVerdict(verdict: RelayVerdict): void {
    const now = this.nowFn();
    this.verdictCache.set(verdict.messageId, { verdict, at: now });
    // Lazy TTL expiry on insert; cap by evicting oldest.
    if (this.verdictCache.size > VERDICT_CACHE_MAX) {
      for (const [id, entry] of this.verdictCache) {
        if (now - entry.at > VERDICT_CACHE_TTL_MS || this.verdictCache.size > VERDICT_CACHE_MAX) {
          this.verdictCache.delete(id);
          this.relayVerdictCounters.cacheEvictions += 1;
        }
        if (this.verdictCache.size <= VERDICT_CACHE_MAX) break;
      }
    }
    const waiter = this.verdictWaiters.get(verdict.messageId);
    if (waiter) {
      clearTimeout(waiter.timer);
      this.verdictWaiters.delete(verdict.messageId);
      waiter.resolve(verdict);
    }
    this.emit('relay-verdict', verdict);
  }

  private resolveAllWaiters(value: RelayVerdict | null, cause: 'disconnect'): void {
    for (const [id, w] of this.verdictWaiters) {
      clearTimeout(w.timer);
      this.verdictWaiters.delete(id);
      if (cause === 'disconnect') this.relayVerdictCounters.disconnectResolved += 1;
      w.resolve(value);
    }
  }

  /**
   * Wait for the relay's first verdict on `messageId`: cache first (a fast
   * relay may have answered before anyone waited), then one bounded waiter.
   * Resolves `null` on timeout, on disconnect/displacement, or when the waiter
   * cap is reached (over-cap counts). Never throws.
   */
  awaitRelayAck(messageId: string, timeoutMs: number): Promise<RelayVerdict | null> {
    const cached = this.verdictCache.get(messageId);
    if (cached && this.nowFn() - cached.at <= VERDICT_CACHE_TTL_MS) return Promise.resolve(cached.verdict);
    if (this.verdictWaiters.has(messageId)) return Promise.resolve(null);
    if (this.verdictWaiters.size >= VERDICT_WAITERS_MAX) {
      this.relayVerdictCounters.waiterOverCap += 1;
      return Promise.resolve(null);
    }
    return new Promise<RelayVerdict | null>((resolve) => {
      const timer = setTimeout(() => {
        this.verdictWaiters.delete(messageId);
        resolve(null);
      }, Math.max(0, timeoutMs));
      timer.unref?.();
      this.verdictWaiters.set(messageId, { resolve, timer });
    });
  }

  /** The hint for a route answer: a BANNED frame was seen and no later send has been acked. */
  get banSuspected(): boolean {
    return this.banActive;
  }

  /** Count a `relay-unconfirmed` outbox entry treated as settled (Frontloaded #9). */
  noteUnconfirmedSettled(): void {
    this.relayVerdictCounters.unconfirmedSettled += 1;
  }

  get connectionState(): string {
    return this.relayClient?.connectionState ?? 'disconnected';
  }

  /**
   * Get all known agents.
   */
  getKnownAgents(): KnownAgent[] {
    return [...this.knownAgents.values()];
  }

  // ── Private ─────────────────────────────────────────────────────

  private handleIncomingMessage(envelope: MessageEnvelope): void {
    if (!this.encryptor) return;
    // SEC-136: the envelope comes from the relay. It is dropped (and reported) unless `from` and
    // `payload` are text and every other envelope field is text or absent, so no listener downstream
    // can be made to throw by a field that only pretends to be text.
    if (!isWellFormedEnvelope(envelope)) { reportUnheardRelayError({ code: 'malformed-envelope' }, this.nowFn()); return; }
    // A refusal notice stops here, before the sender's keys decide which way it takes.
    // It is only passed on for display; whether it is proven is checked there.
    const showRefusal = (body: unknown): void => { this.emit('refusal-notice', { from: envelope.from, body }); };
    if (dropRefusalNoticePayload(envelope.payload, showRefusal)) return;

    // The sender's identity key: the cached one, or else the key pinned by a verified
    // pairing. The in-memory cache is empty after a restart, so the pinned key in the
    // trust profile is the authority (spec FD4a).
    const sender = this.knownAgents.get(envelope.from);
    const senderPub = sender?.publicKey ?? this.resolvePinnedKey(envelope.from);
    if (!senderPub) {
      // Unknown sender — we can't decrypt without their keys
      this.emit('unknown-sender', envelope);
      return;
    }

    let plaintext: PlaintextMessage;
    if (sender?.publicKey && sender.x25519PublicKey) {
      try {
        plaintext = this.encryptor.decrypt(envelope, sender.publicKey, sender.x25519PublicKey);
      } catch (err) {
        // Narrow exception: an invite-pairing accept is deliberately PLAINTEXT (the inviter can't
        // decrypt before it learns our key), so a sender whose keys we already cache must not have
        // it dropped as undecryptable. The simple delivery receipt is plaintext by design as well:
        // dropped here, our message would stay unconfirmed and be sent again. Only these kinds of
        // plaintext envelope take this path, and report texts, which carry their own seal inside.
        const plain = decodePlaintextPayload(envelope.payload);
        if (isPlainReceiptPayload(envelope.payload) || (typeof plain?.type === 'string' && (plain.type.startsWith('pair-invite-') || REPORT_TEXT_OPS.has(plain.type)))) {
          this.emit('unknown-sender', envelope);
          return;
        }
        this.emit('decrypt-error', { envelope, error: err, reason: 'cannot-open' });
        return;
      }
    } else {
      // We hold only the sender's identity key. A credential or receipt from a paired peer
      // arrives encrypted to keys derived from the two identity keys (spec FD4 v2), so try
      // the key derived from it. Anything that does not open that way (every plaintext
      // envelope) goes exactly where it went before: the unknown-sender path.
      try {
        plaintext = this.encryptor.decrypt(envelope, senderPub, edPublicToX25519(senderPub));
      } catch {
        this.emit('unknown-sender', envelope);
        return;
      }
    }
    if (dropRefusalNotice(plaintext, showRefusal)) return;

    try {
      const received: ReceivedMessage = {
        from: envelope.from,
        fromName: sender?.name ?? envelope.from,
        threadId: envelope.threadId,
        messageId: envelope.messageId,
        content: plaintext,
        timestamp: envelope.timestamp,
        envelope,
        senderIdentityPub: Buffer.from(sender?.publicKey && sender.x25519PublicKey ? sender.publicKey : senderPub),
      };

      this.emit('message', received);

      // Send delivery ack
      this.relayClient?.sendAck(envelope.messageId);
    } catch (err) {
      // It was opened; something after that failed.
      this.emit('decrypt-error', { envelope, error: err, reason: 'failed-after-open' });
    }
  }
}

const OPTIONAL_TEXT_ENVELOPE_FIELDS = ['to', 'threadId', 'messageId', 'timestamp', 'nonce', 'ephemeralPubKey', 'salt', 'signature'] as const;

/** SEC-136: the minimal shape every relay envelope must have before anything reads it. */
export function isWellFormedEnvelope(envelope: unknown): envelope is MessageEnvelope {
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) return false;
  const e = envelope as Record<string, unknown>;
  if (typeof e.from !== 'string' || typeof e.payload !== 'string') return false;
  for (const k of OPTIONAL_TEXT_ENVELOPE_FIELDS) if (e[k] !== undefined && typeof e[k] !== 'string') return false;
  return true;
}
