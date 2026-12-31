/**
 * Inter-Agent Messaging type definitions.
 *
 * These types define the contracts for agent-to-agent communication
 * in the Instar ecosystem — same machine, cross-agent, cross-machine.
 *
 * Derived from: docs/specs/INTER-AGENT-MESSAGING-SPEC.md v3.1
 */

import {
  INJECTION_SHELL_PROCESSES,
  allFrameworkInjectionProcessNames,
} from '../core/frameworkInjectionProcesses.js';

// ── Message Primitives ─────────────────────────────────────────────

/** Message classification — determines delivery TTL, retention, and response expectations */
export type MessageType =
  | 'info'      // Informational — no response expected
  | 'sync'      // State synchronization — here's what I'm doing
  | 'alert'     // Urgent notification — something happened you should know about
  | 'request'   // Action request — please do something
  | 'query'     // Question — please respond with information
  | 'response'  // Answer to a query
  | 'handoff'   // Session/machine handoff context
  | 'wellness'  // Health check ping
  | 'system'    // Infrastructure message from the Instar server
  | 'delivery-notice'; // messages-reach-renamed-sessions §C: created only by the router

/** Priority level — affects delivery urgency, retry behavior, and throttling */
export type MessagePriority = 'critical' | 'high' | 'medium' | 'low';

/** Application-level message — the content agents send and receive */
export interface AgentMessage {
  /** Unique message ID (UUID v4) */
  id: string;

  /** Sender identification */
  from: {
    /** Agent name (e.g., "dawn-portal") */
    agent: string;
    /** Session ID or "server" for system messages */
    session: string;
    /** Machine ID (from machine identity) */
    machine: string;
    /**
     * messages-reach-renamed-sessions §C: what an HTTP caller wrote, when the server
     * forced `agent`/`machine` to its own values.
     */
    requested?: { agent?: string; machine?: string };
    /**
     * Set by the server when `session` (written by the caller) named no running session of
     * this agent at send time. A marker only: `session` is stored exactly as given.
     * `repliesToSession` is a hint, never a replacement: the session the replied-to message
     * was delivered to, when this reply goes back to that message's sender.
     */
    senderUnverified?: { reason: string; repliesToSession?: string };
  };

  /** Recipient targeting */
  to: {
    /** Target agent name. "*" for broadcast to all agents on machine. */
    agent: string;
    /** Target session ID, "best" for intelligent routing, "*" for broadcast */
    session: string;
    /** N73: receiver generation observed before message creation; covered by the message signature. */
    sessionId?: string;
    /** New senders require a proved generation; legacy senders omit this field. */
    sessionGenerationRequired?: true;
    /** Target machine ID, "local" for same machine, "*" for all machines */
    machine: string;
  };

  /** Message classification */
  type: MessageType;

  /** Priority level — affects delivery urgency and retry behavior */
  priority: MessagePriority;

  /** True when the sender expects nothing back. An older version ignores it. */
  report?: true;

  /** True when somebody waits until it is typed: a report that is never held. An older version ignores it. */
  awaited?: true;

  /** Human-readable subject line (max 200 chars) */
  subject: string;

  /** Message body — plain text, interpreted by the receiving session (max 4KB) */
  body: string;

  /** Optional structured payload (JSON-serializable, max 16KB) */
  payload?: Record<string, unknown>;

  /** Thread ID for conversation continuity */
  threadId?: string;

  /** ID of the message this is replying to */
  inReplyTo?: string;

  /** ISO timestamp of creation */
  createdAt: string;

  /** Time-to-live in minutes — controls delivery attempts, NOT data retention */
  ttlMinutes: number;
}

// ── Delivery State Machine ─────────────────────────────────────────

/**
 * Canonical delivery phases — monotonic progression.
 *
 * Transitions can only advance forward with ONE exception:
 * the post-injection watchdog can regress `delivered → queued`
 * if the target session crashes within 10 seconds of injection.
 */
export type DeliveryPhase =
  | 'created'        // Message constructed, not yet sent
  | 'sent'           // Written to sender's store
  | 'relaying'       // messages-reach-renamed-sessions §D: queued for its one cross-machine pass
  | 'received'       // Target server acknowledged receipt
  | 'queued'         // Received but awaiting delivery (editor active, session unavailable)
  | 'undelivered'    // SpawnRequestManager queued but process is disposing; hand off to DeliveryRetryManager
  | 'delivered'      // Injected into target session's tmux input buffer
  | 'read'           // Target session acknowledged processing
  | 'expired'        // Delivery TTL elapsed without reaching 'delivered'
  | 'dead-lettered'  // Moved to dead-letter queue
  | 'failed';        // Unrecoverable delivery failure

/** A recorded delivery phase transition */
export interface DeliveryTransition {
  from: DeliveryPhase;
  to: DeliveryPhase;
  at: string;
  reason?: string;
}

/** Delivery tracking — updated by each hop */
export interface DeliveryState {
  /** Current delivery phase — monotonic, can only advance (see transition rules) */
  phase: DeliveryPhase;
  /** ISO timestamps for each phase transition */
  transitions: DeliveryTransition[];
  /** Number of delivery attempts at the current phase */
  attempts: number;
  /** If delivery failed or expired, the reason */
  failureReason?: string;
  /** For broadcasts: aggregate delivery state (separate from per-message phase) */
  broadcastState?: BroadcastState;
  /**
   * messages-reach-renamed-sessions §B: the session this message was pinned to.
   * Written BEFORE typing; retries and recovery are held to this exact session id.
   */
  resolvedSession?: string;
  resolvedSessionId?: string;
  resolvedVia?: 'exact' | 'topic' | 'name' | 'prefix';
  /** Written just before the text is typed; a crash after this is never retyped. */
  typingStartedAt?: string;
  /** §D.2: a relayed message stored here and not yet at a terminal delivery outcome. */
  deliveryPending?: boolean;
  /** §D.2: when this machine stored the relayed message (its own clock). */
  arrivedAt?: string;
  /** Receiver-local expiry from authenticated sender age; independent of clock offset. */
  expiresAt?: number;
  /**
   * §D.3 / relay-asof-holder-skew: the message's reference time (ms) when it differs from
   * createdAt: for a relayed message, arrival on this clock minus the sender-measured age.
   */
  asOf?: number;
  /**
   * relay-asof-holder-skew: queued because the role is known but has no accepted holder
   * yet (not running, or started too late). Each retry pass re-resolves the role instead
   * of typing into `to.session` by name; cleared at the terminal outcome.
   */
  holderPending?: boolean;
  /** No room to start its conversation yet, or a report for a sleeping one: it waits, and its tries do not count, until there is room, the conversation runs, or its own time ends. */
  waitsForPlace?: boolean;
  /** Set beside it for an ordinary letter to a conversation this computer knows only by name: it waits for that conversation's next session and starts none. */
  waitsForSession?: boolean;
  /** A report for a running session waits until this time (ms) at the latest, or for the next letter typed there. */
  heldUntil?: number;
  /** Durable holder-lane budget: a receiver restart never grants extra attempts. */
  holderRetryState?: { attempts: number; lastAttemptAt: number; firstAttemptAt?: number };
  /** relay-asof-holder-skew: the last refusal in plain words, for the sender's notice. */
  refusalDetail?: string;
  /** §C: a sender notice is waiting in its 60s group / has been sent. */
  noticePending?: boolean;
  noticeSentAt?: string;
  /**
   * The sender's copy: the receiving machine acknowledged this message with a signed relay ack.
   * Delivery from there is the receiver's; at expiry this copy is archived as relayed, not dead-lettered.
   */
  relayedTo?: { machine: string; via: string; at: string };
}

/** Per-recipient broadcast tracking */
export interface BroadcastRecipientState {
  phase: DeliveryPhase;
  lastAttempt?: string;
  failureReason?: string;
}

/**
 * Broadcast-specific aggregate state.
 * The `aggregate` field is NOT a DeliveryPhase — it is a derived summary
 * computed from individual recipient phases.
 */
export interface BroadcastState {
  /** Total number of recipients */
  totalRecipients: number;
  /** Per-recipient delivery tracking */
  recipients: Record<string, BroadcastRecipientState>;
  /** Aggregate status — derived, not a DeliveryPhase */
  aggregate: 'pending' | 'partial' | 'complete' | 'failed';
}

/**
 * Valid delivery phase transitions.
 * Used by the state machine to enforce monotonic progression.
 */
export const VALID_TRANSITIONS: ReadonlyArray<[DeliveryPhase, DeliveryPhase]> = [
  ['created', 'sent'],
  ['sent', 'received'],
  // messages-reach-renamed-sessions §D: one cross-machine pass per envelope.
  ['sent', 'relaying'],
  ['relaying', 'received'],
  ['relaying', 'failed'],
  ['received', 'queued'],
  ['received', 'delivered'],
  ['queued', 'delivered'],
  ['delivered', 'queued'],      // Exception: post-injection crash watchdog
  ['delivered', 'read'],
  // CMT-2795: a message the target's delivery queue accepted but never typed, closed
  // because it was queued for a session that has since been replaced.
  ['delivered', 'failed'],
  ['received', 'expired'],
  ['queued', 'expired'],
  ['expired', 'dead-lettered'],
  ['failed', 'dead-lettered'],
  // SpawnRequestManager dispose handoff: queued entries → undelivered for DeliveryRetryManager sweep.
  ['queued', 'undelivered'],
  ['received', 'undelivered'],
  ['undelivered', 'delivered'],
  ['undelivered', 'expired'],
  ['undelivered', 'queued'],    // DeliveryRetryManager may promote back to queued on pickup
  // Any phase can transition to 'failed' on unrecoverable error
  ['created', 'failed'],
  ['sent', 'failed'],
  ['received', 'failed'],
  ['queued', 'failed'],
  ['undelivered', 'failed'],
  ['delivered', 'failed'],
];

// ── Transport Layer ────────────────────────────────────────────────

/**
 * Fields included in cross-machine signature computation.
 * Signature = Ed25519.sign(canonicalJSON(signedPayload), signingKey)
 */
export interface SignedPayload {
  message: AgentMessage;
  relayChain: string[];
  originServer: string;
  nonce: string;
  timestamp: string;
  /**
   * messages-reach-renamed-sessions §D.3: how old the message was (ms, sender's clock)
   * when this attempt was signed. Included ONLY when present, so older envelopes
   * keep verifying byte-for-byte.
   */
  age?: number;
}

/** messages-reach-renamed-sessions §D.1: the one cross-machine relay path (sender and route). */
export const GENERATION_RELAY_MACHINE_PATH = '/api/messages/relay-machine-generation-v1';
export const RELAY_MACHINE_PATH = '/api/messages/relay-machine';
/** N73: signed generation preflight, on the existing machine-auth surface. */
export const MESSAGE_GENERATION_PATH = '/api/messages/session-generation';
/** The pre-August path older senders still post to; kept as a machine-auth alias. */
export const RELAY_MACHINE_LEGACY_PATH = '/messages/relay-machine';

/** Transport metadata — carried by every message envelope */
export interface TransportMetadata {
  /** Relay chain — machine IDs this envelope has passed through (loop prevention) */
  relayChain: string[];
  /** Origin server URL for ACK routing */
  originServer: string;
  /** Ed25519 signature of SignedPayload (cross-machine only) */
  signature?: string;
  /** Signing machine ID */
  signedBy?: string;
  /** HMAC-SHA256 of routing metadata using sender's agent token (same-machine drop only) */
  hmac?: string;
  /** HMAC signer — agent name */
  hmacBy?: string;
  /** Nonce for replay prevention (format: `{UUIDv4}:{ISO timestamp}`) */
  nonce: string;
  /** §D.3: message age at signing (ms, sender's clock); covered by the signature. */
  age?: number;
  /** ISO timestamp — validated per transport type (see Clock Skew Tolerance) */
  timestamp: string;
  /**
   * Observability-only flag indicating the sender believed the message body
   * was already rendered to Telegram HTML. **The receiving (sending-to-Telegram)
   * machine IGNORES this flag** and re-runs its own formatter with its own
   * local config. Spec: "Multi-machine send-side-only".
   */
  alreadyFormatted?: boolean;
}

/**
 * Message envelope — the wire format for all inter-agent communication.
 * Separates transport concerns from application-level message data.
 */
export interface MessageEnvelope {
  /** Protocol version — must be checked on receipt */
  schemaVersion: 1;
  /** The application-level message */
  message: AgentMessage;
  /** Transport metadata */
  transport: TransportMetadata;
  /** Delivery tracking — updated by each hop */
  delivery: DeliveryState;
  /**
   * A2A local-route signed envelope (docs/specs/a2a-local-route-signed-envelope.md):
   * base64 Ed25519 signature by the sender's identity key over the canonical
   * `message` + `transport.{nonce,timestamp,relayChain,originServer,originTopicId}`. Set by the sender
   * immediately before a same-machine POST; verified by the receiver against
   * the public key ITS registry holds for `message.from.agent`.
   */
  signature?: string;
}

// ── Injection Safety ───────────────────────────────────────────────

/**
 * Pre-injection safety check state.
 * Determines whether it's safe to inject a message into a tmux session.
 */
export interface InjectionSafety {
  /** Current foreground process in the tmux pane */
  foregroundProcess: string;
  /** Whether the foreground process is on the whitelist */
  isSafeProcess: boolean;
  /** Whether a human client has recent activity (within 2 seconds) */
  hasHumanInput: boolean;
}

/**
 * Allowed foreground processes for injection.
 * Only inject if one of these is running — whitelist is strictly safer than blocklist.
 */
// Framework-DERIVED so live-injection works for EVERY agentic framework, not just
// claude-code. Shells (always safe) ∪ each framework's interactive process names
// (incl. the macOS `claude.exe` pane-command quirk) from the single-source-of-truth
// registry. Hardcoding a framework's process name here instead of in the registry
// is a framework-agnosticism violation (tests/unit/framework-agnosticism.test.ts).
export const ALLOWED_INJECTION_PROCESSES: ReadonlyArray<string> = [
  ...INJECTION_SHELL_PROCESSES,
  ...allFrameworkInjectionProcessNames(),
];

// ── Threads ────────────────────────────────────────────────────────

export type ThreadStatus = 'active' | 'resolved' | 'stale';

/** Multi-turn conversation thread between agents */
export interface MessageThread {
  id: string;
  subject: string;
  participants: ThreadParticipant[];
  createdAt: string;
  lastMessageAt: string;
  messageCount: number;
  status: ThreadStatus;
  /** All message IDs in chronological order */
  messageIds: string[];
}

export interface ThreadParticipant {
  agent: string;
  session: string;
  joinedAt: string;
  lastMessageAt: string;
}

// ── Configuration ──────────────────────────────────────────────────

/** Default TTL per message type (in minutes) */
export const DEFAULT_TTL: Record<MessageType, number> = {
  info: 30,
  sync: 15,
  alert: 60,
  request: 120,
  query: 30,
  response: 15,
  handoff: 480,
  wellness: 5,
  system: 60,
  'delivery-notice': 480,
};

/** Default data retention per message type (in days) */
export const DEFAULT_RETENTION_DAYS: Record<MessageType, number> = {
  info: 7,
  sync: 3,
  alert: 30,
  request: 30,
  query: 7,
  response: 7,
  handoff: 90,
  wellness: 1,
  system: 30,
  'delivery-notice': 7,
};

/** Rate limit configuration */
export interface RateLimitConfig {
  /** Max messages per window */
  maxMessages: number;
  /** Window duration in milliseconds */
  windowMs: number;
}

/** Default rate limits per scope */
export const DEFAULT_RATE_LIMITS: Record<string, RateLimitConfig> = {
  'session-send': { maxMessages: 20, windowMs: 5 * 60_000 },
  'session-receive': { maxMessages: 30, windowMs: 5 * 60_000 },
  'agent-total': { maxMessages: 100, windowMs: 5 * 60_000 },
  'broadcast': { maxMessages: 5, windowMs: 5 * 60_000 },
  'cross-machine': { maxMessages: 30, windowMs: 5 * 60_000 },
  'inbound-triggered': { maxMessages: 5, windowMs: 60_000 },
};

/** Thread limits */
export const THREAD_MAX_DEPTH = 50;
export const THREAD_STALE_MINUTES = 30;

/** Message body size limits */
export const MAX_BODY_SIZE = 4096;         // 4KB
export const MAX_PAYLOAD_SIZE = 16_384;    // 16KB
export const MAX_SUBJECT_LENGTH = 200;
export const PAYLOAD_INLINE_THRESHOLD = 2048; // 2KB — payloads larger than this are written to temp files

/** Clock skew tolerance per transport type (in milliseconds) */
export const CLOCK_SKEW_TOLERANCE: Record<string, number | null> = {
  'relay-machine': 5 * 60_000,   // 5 minutes for cross-machine relay
  'relay-agent': null,            // No check — same machine
  'drop': null,                   // No check — offline transport
  'git-sync': null,               // No check — offline transport
  'outbound-queue': null,         // No check — queued for later
};

// ── Messaging Module Interfaces ────────────────────────────────────

/** Options for sending a message */
export interface SendMessageOptions {
  /** Override default TTL */
  ttlMinutes?: number;
  /** Thread to continue */
  threadId?: string;
  /** Message this is replying to */
  inReplyTo?: string;
  /** The sender expects nothing back: the message starts no closed conversation. */
  report?: boolean;
  /** Somebody waits until this message is typed: also as a report it is typed at once. */
  awaited?: boolean;
}

/** Result of a send operation */
export interface SendResult {
  /** The message ID assigned */
  messageId: string;
  /** The thread ID (created or continued) */
  threadId?: string;
  /** Current delivery phase */
  phase: DeliveryPhase;
  /** The receiving session's queue took it, but it is not typed yet: the sender is answered `queued`, not `delivered`. */
  waitsInQueue?: true;
  /**
   * Cross-machine outcome honesty (messages-send-cross-machine-honest): true
   * once the target machine accepted the envelope (phase received or later),
   * false otherwise. Local address refusals also return false.
   */
  delivered?: boolean;
  /** A report that waits for the next letter to its session: its latest moment (ISO). It is not lost and not to be sent again. */
  heldUntil?: string;
  /** Why delivery failed (phase 'failed'), in the router's own words. */
  failureReason?: string;
  /** One plain-language sentence a session can relay as-is when delivery failed. */
  notice?: string;
  /**
   * Set when `from.session` names no running session of this agent here, so a reply
   * addressed to it cannot be delivered. Tells the sender how to name itself.
   */
  senderNotice?: string;
}

/** Filter options for inbox/outbox queries */
export interface MessageFilter {
  /** Filter by message type */
  type?: MessageType;
  /** Filter by priority */
  priority?: MessagePriority;
  /** Only unread (not yet at 'read' phase) */
  unread?: boolean;
  /** Filter by sender agent */
  fromAgent?: string;
  /** Filter by thread */
  threadId?: string;
  /** Max results */
  limit?: number;
  /** Offset for pagination */
  offset?: number;
  /** Called when a page ends early because too many messages did not fit; with the date it reached. */
  lookedBackTo?: (createdAt: string) => void;
}

/** Summary statistics for the messaging system */
export interface MessagingStats {
  /** The date of the oldest message that the totals count. null: the list knows no message; it does not mean that none is stored. */
  since: string | null;
  volume: {
    sent: { total: number; last5min: number; last1hr: number };
    received: { total: number; last5min: number; last1hr: number };
    deadLettered: { total: number; last5min: number; last1hr: number };
  };
  delivery: {
    avgLatencyMs: { layer1: number; layer2: number; layer3: number };
    successRate: { layer1: number; layer2: number; layer3: number };
  };
  rateLimiting: {
    sessionsThrottled: number;
    circuitBreakers: { open: number; recentTrips: number };
  };
  threads: {
    active: number;
    resolved: number;
    stale: number;
  };
}

/** Configuration for the messaging subsystem */
export interface MessagingConfig {
  /** Base path for message storage (default: ~/.instar/messages) */
  storagePath?: string;
  /** Rate limit overrides */
  rateLimits?: Partial<Record<string, RateLimitConfig>>;
  /** Maximum store size in MB before alerting */
  maxStoreSizeMB?: number;
  /** Custom retention overrides per message type (in days) */
  retentionDays?: Partial<Record<MessageType, number>>;
  /** Thread depth limit (default: 50) */
  threadMaxDepth?: number;
}

// ── Store Interface ────────────────────────────────────────────────

/** The latest recorded delivery in transition order. */
export function getLastDeliveredAt(delivery: Pick<DeliveryState, 'transitions'>): string | undefined {
  return delivery.transitions?.filter(transition => transition.to === 'delivered').at(-1)?.at;
}

/** Metadata used to find retry candidates before reloading the authoritative envelope. */
export interface RetryInboxEntry {
  message: Pick<AgentMessage, 'id' | 'createdAt' | 'ttlMinutes' | 'type'>;
  delivery: Pick<DeliveryState, 'phase' | 'expiresAt' | 'heldUntil'> & { lastDeliveredAt: string | undefined };
}

/** `unreadable`: something is there, but nobody can say what; never the same as `none`. */
export type ThreadPresence = 'none' | 'present' | 'unreadable';

/** Interface for the message persistence layer */
export interface IMessageStore {
  /** Initialize the store (create dirs, rebuild indexes) */
  initialize(): Promise<void>;

  /** Write an envelope to the store */
  save(envelope: MessageEnvelope): Promise<void>;

  /** Read an envelope by message ID */
  get(messageId: string): Promise<MessageEnvelope | null>;

  /** Update the delivery state of an envelope */
  updateDelivery(messageId: string, delivery: DeliveryState): Promise<void>;

  /**
   * Mark many messages as 'undelivered' in batches.
   * Used by SpawnRequestManager.dispose() to hand off queued entries to
   * DeliveryRetryManager before process shutdown.
   *
   * Yields between chunks via setImmediate so the event loop stays
   * responsive during SIGTERM. Returns the count of messages updated.
   * Missing/already-terminal messages are skipped silently.
   */
  markManyUndelivered(messageIds: string[], chunkSize?: number): Promise<number>;

  /** Ids of the newest messages that begin with these characters; null when no index can say. */
  findIdsByStart?(start: string): Promise<string[] | null>;

  /** Query inbox messages with filters */
  queryInbox(agentName: string, filter?: MessageFilter): Promise<MessageEnvelope[]>;

  /** Read retry metadata without reopening unchanged envelopes when supported. Read messages are final and left out. */
  queryRetryInbox?(agentName: string): Promise<RetryInboxEntry[]>;

  /** The part of `queryUnfinishedInbox` that the index names and that is within its lifetime: opens a few letters, not all. */
  queryUnfinishedFromIndex?(agentName: string): Promise<MessageEnvelope[]>;

  /** Envelopes with a relay, delivery or notice that a start of the server has to finish. */
  queryUnfinishedInbox?(agentName: string): Promise<MessageEnvelope[]>;

  /** Query outbox messages with filters */
  queryOutbox(agentName: string, filter?: MessageFilter): Promise<MessageEnvelope[]>;

  /** Move a message to the dead-letter queue */
  deadLetter(messageId: string, reason: string): Promise<void>;
  /** Move a message whose life ended normally (delivered, or relayed with a signed ack) to the archive. */
  archiveEnded?(messageId: string, reason: string): Promise<void>;
  /** Whether a message id was archived by archiveEnded. */
  isArchived?(messageId: string): Promise<boolean>;
  /** Read an archived message, or null. */
  getArchived?(messageId: string): Promise<MessageEnvelope | null>;
  /** Read a message that was given up (dead-letter), or null. */
  getDeadLettered?(messageId: string): Promise<MessageEnvelope | null>;
  /** Move an archived copy to dead-letter as failed (a late failure notice). */
  deadLetterArchived?(messageId: string, reason: string): Promise<boolean>;

  /** Query dead-lettered messages with optional filters */
  queryDeadLetters(filter?: MessageFilter): Promise<MessageEnvelope[]>;

  /** Check if a message ID exists in the store */
  exists(messageId: string): Promise<boolean>;

  /** Save or update a thread */
  saveThread(thread: MessageThread): Promise<void>;

  /** Get a thread by ID */
  getThread(threadId: string): Promise<MessageThread | null>;
  /** What is stored under this thread number, without opening a message */
  threadPresence(threadId: string): Promise<ThreadPresence>;

  /** List all threads with optional status filter */
  listThreads(status?: ThreadStatus): Promise<MessageThread[]>;

  /** Archive a thread (move to threads/archive/) */
  archiveThread(threadId: string): Promise<void>;

  /** Get messaging statistics */
  getStats(): Promise<MessagingStats>;

  /** Clean up expired messages and stale data */
  cleanup(): Promise<{ deleted: number; deadLettered: number }>;

  /** Destroy the store (for testing) */
  destroy(): Promise<void>;
}

// ── Delivery Interface ─────────────────────────────────────────────

/** Result of a delivery attempt */
export interface DeliveryResult {
  /** Physical injection may have occurred; never automatically retry this result. */
  outcomeUnknown?: boolean;
  /** Accepted into the target's delivery queue but not typed yet; the queue types it in order (CMT-2795). */
  queuedNotTyped?: boolean;
  /** Whether the delivery attempt succeeded */
  success: boolean;
  /** The phase the message is now in */
  phase: DeliveryPhase;
  /** Reason for failure, if any */
  failureReason?: string;
  /** Whether to retry delivery */
  shouldRetry: boolean;
}

/** Interface for the message delivery mechanism */
export interface IMessageDelivery {
  /** Deliver a message to a target session via tmux injection */
  /** `ahead`: reports that waited for this session, typed before the message in the same text. */
  deliverToSession(sessionId: string, envelope: MessageEnvelope, ahead?: AgentMessage[]): Promise<DeliveryResult>;

  /** Check injection safety for a session */
  checkInjectionSafety(tmuxSession: string): Promise<InjectionSafety>;

  /** True while a starting session's own first message is not in yet */
  isFirstMessagePending?(tmuxSession: string): boolean;

  /** True for a one-shot run: it never reads what is typed into its window */
  isOneShotRun?(tmuxSession: string): boolean;

  /** Format a message for inline delivery */
  formatInline(message: AgentMessage, threadContext?: MessageThread): string;

  /** Format a message as a pointer (context-limited delivery) */
  formatPointer(message: AgentMessage): string;
}

// ── Router Interface ───────────────────────────────────────────────

/** Result of routing a message to its destination */
export interface RoutingResult {
  /** Target session ID (resolved from "best" or broadcast) */
  targetSession: string;
  /** Routing method used */
  method: 'direct' | 'intelligent' | 'keyword-fallback' | 'broadcast' | 'queued' | 'spawn-requested';
  /** Confidence score (0-1) for intelligent routing */
  confidence?: number;
}

/** Interface for the message router */
export interface IMessageRouter {
  /** Send a new message — the primary entry point */
  send(
    from: AgentMessage['from'],
    to: AgentMessage['to'],
    type: MessageType,
    priority: MessagePriority,
    subject: string,
    body: string,
    options?: SendMessageOptions,
  ): Promise<SendResult>;

  /** Acknowledge receipt of a message */
  acknowledge(messageId: string, sessionId: string): Promise<void>;

  /** Relay an envelope from another agent or machine */
  relay(envelope: MessageEnvelope, source: 'agent' | 'machine'): Promise<boolean>;

  /** Get a single message by ID */
  getMessage(messageId: string): Promise<MessageEnvelope | null>;

  /** Ids of the newest messages that begin with these characters; null when no index can say. */
  findMessageIds?(start: string): Promise<string[] | null>;

  /** Query inbox messages for an agent */
  getInbox(agentName: string, filter?: MessageFilter): Promise<MessageEnvelope[]>;

  /** Query outbox messages for an agent */
  getOutbox(agentName: string, filter?: MessageFilter): Promise<MessageEnvelope[]>;

  /** Query dead-lettered messages */
  getDeadLetters(filter?: MessageFilter): Promise<MessageEnvelope[]>;

  /** Get a thread and its messages */
  getThread(threadId: string): Promise<{ thread: MessageThread; messages: MessageEnvelope[] } | null>;
  /** What is stored under this thread number, without opening a message */
  threadPresence(threadId: string): Promise<ThreadPresence>;

  /** List all threads with optional status filter */
  listThreads(status?: ThreadStatus): Promise<MessageThread[]>;

  /** Resolve (close) a thread */
  resolveThread(threadId: string): Promise<void>;

  /** Get messaging statistics */
  getStats(): Promise<MessagingStats>;
}

/** Domain-tagged body: old endpoints cannot accept it even if a path is rewritten. */
export function machineRelayBody(envelope: MessageEnvelope): unknown {
  return envelope.message.to.sessionGenerationRequired
    ? { protocol: 'session-generation-v1', generationEnvelope: envelope } : envelope;
}

/** Existing finite recipient retry admission budget, shared with final injection. */
export const HOLDER_RETRY_WINDOW_MS = 30_000 * 10;
