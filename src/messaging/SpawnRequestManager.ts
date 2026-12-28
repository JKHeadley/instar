/**
 * SpawnRequestManager — handles on-demand session spawning for message delivery.
 *
 * Per Phase 5 of INTER-AGENT-MESSAGING-SPEC v3.1:
 * - Evaluates spawn requests against resource constraints
 * - Spawns sessions with full context about why they were created
 * - Delivers pending messages to newly spawned sessions
 * - Handles denials with retry and escalation
 * - Enforces cooldown, session limits, memory pressure checks
 *
 * §4.2 additions (Threadline Cooldown & Queue Drain spec v7):
 * - Failure-suppressive cooldown reservation: `lastSpawnByAgent.set` BEFORE
 *   async spawn, never rolled back on failure. Prevents a peer who triggers
 *   fast-failing spawn errors from beating the cooldown.
 * - Classified failure attribution: Phase 1 classifier treats only
 *   locally-generated typed errors as agent-attributable. Everything else is
 *   ambiguous and does NOT bump penalty.
 * - Penalty state in separate fields: `penaltyUntil` (timestamp), and
 *   `consecutiveSpawnFailures` (counter). Reset on success. After 3
 *   attributable failures, `penaltyUntil = now + 2 * cooldownMs`.
 * - Single cooldown-remaining read path: `cooldownRemainingMs(agent)`.
 *   No consumer computes `now - lastSpawn` directly — closes the alias bug.
 * - State stored as `#private` ECMAScript fields so external consumers can't
 *   bypass the helpers. tsconfig target is ES2022; private fields are native.
 */

import { createHash } from 'node:crypto';
import type { Session } from '../core/types.js';

/**
 * §4.3: hash version prefix. Stored on every queued entry's `envelopeHash`
 * so future algorithm upgrades can ship without invalidating queued entries
 * (forward-compat, matches subresource-integrity pattern).
 */
const ENVELOPE_HASH_PREFIX = 'sha256-v1:';

/**
 * Stable canonical-JSON serialization with sorted keys. Permuting input
 * object keys yields the same hash. Only handles plain objects, arrays,
 * primitives — no class instances, dates, or undefined values (which
 * JSON.stringify drops anyway).
 */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

/**
 * §4.3: compute the versioned envelope hash for a queue entry's payload.
 * Hashes a canonical JSON of `{ context, threadId }` so two requests with
 * the same payload but differently-ordered keys produce the same hash.
 */
export function computeEnvelopeHash(input: { context?: string; threadId?: string }): string {
  const payload = canonicalJson({ context: input.context ?? '', threadId: input.threadId ?? '' });
  const sha = createHash('sha256').update(payload, 'utf8').digest('hex');
  return ENVELOPE_HASH_PREFIX + sha;
}

// ── Types ───────────────────────────────────────────────────────

export interface SpawnRequest {
  requester: { agent: string; session: string; machine: string };
  target: { agent: string; machine: string };
  reason: string;
  context?: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  suggestedModel?: string;
  suggestedMaxDuration?: number;
  pendingMessages?: string[];
  /**
   * The caller keeps the message itself and asks again, so a refused start is not put into the
   * queue here as well: two places would each start it once.
   */
  keptByCaller?: boolean;
  /**
   * §4.5: Provenance tag forwarded to `spawnSession` so the resulting
   * session can be filtered, observed, or routed differently based on
   * how it was triggered.
   * - `spawn-request`: inline `evaluate()` from a fresh inbound message.
   * - `spawn-request-drain`: re-attempt from the drain loop's
   *   `onDrainReady` callback.
   * Defaults to `spawn-request` if unset. Future tags may be added
   * (e.g., `spawn-request-retry`).
   */
  triggeredBy?: 'spawn-request' | 'spawn-request-drain';
  /**
   * Threadline A2A continuity (claude-code only): when set, the spawned
   * session is launched with `--session-id <uuid>` so its transcript is
   * created at a deterministic, caller-chosen id. ThreadlineRouter.spawnNewThread
   * passes the uuid it stores as the thread's resume-map entry. Forwarded
   * verbatim into the `spawnSession` callback options. Mutually exclusive with
   * `resumeSessionId` (sessionId wins).
   */
  sessionId?: string;
  /**
   * Threadline A2A continuity (claude-code only): when set, the spawned
   * session is launched with `--resume <uuid>` so it reloads the full prior
   * transcript captured by an earlier `sessionId` spawn. ThreadlineRouter.resumeThread
   * passes the resume-map entry's uuid here. Forwarded verbatim into the
   * `spawnSession` callback options.
   */
  resumeSessionId?: string;
  /** Local only. Rebuild the same request with bounded history before launching. */
  freshThread?: () => Promise<{ sessionId: string; context: string }>;
  /**
   * Warm-session A2A (a.k.a. keepAlive): when true, the spawnSession callback
   * routes to an INTERACTIVE persistent worker (REPL that stays alive between
   * messages) instead of the headless one-shot `claude -p`. The grounded prompt
   * is delivered as the worker's first turn. ThreadlineRouter.spawnWarmThread
   * sets this; forwarded verbatim into the spawnSession callback options. Absent
   * on every existing spawn path → headless behavior is byte-for-byte unchanged.
   */
  interactive?: boolean;
  /**
   * Memory privacy (memory-privacy-agent-places §1): the sender's AUTHENTICATED
   * fingerprint when this spawn runs in that peer's own place. Keys the queue,
   * cooldown and in-flight state, and is rebuilt on drain. Absent → today's path.
   */
  memoryPeer?: string;
  /**
   * a2a-required-acknowledgment D3/D5: who to tell about this payload's fate. Carried
   * on the queue entry and on the in-flight reservation. No message content.
   */
  receipt?: SpawnQueueReceipt;
}

/** Opaque to this manager: handed back through the delivered and dropped callbacks. */
export interface SpawnQueueReceipt {
  watchId: number;
  peerFp: string;
  messageId: string;
  threadId: string | null;
}

export type SpawnQueueDropCause = 'expired' | 'evicted';

/**
 * The key a request's queue, cooldown and in-flight state live under. Another agent's
 * place keys by its authenticated fingerprint, so two peers sharing a display name never
 * share a queue or a merged prompt (memory-privacy-agent-places §3).
 */
export const PEER_PLACE_QUEUE_PREFIX = 'peer-place:';
export function spawnAgentKey(request: Pick<SpawnRequest, 'requester' | 'memoryPeer'>): string {
  return request.memoryPeer ? `${PEER_PLACE_QUEUE_PREFIX}${request.memoryPeer}` : request.requester.agent;
}

export interface SpawnResult {
  approved: boolean;
  sessionId?: string;
  tmuxSession?: string;
  reason?: string;
  retryAfterMs?: number;
  /**
   * For a refused spawn, whether the current payload was admitted to the
   * bounded retry queue. False means the caller must not describe the payload
   * as accepted merely because the refusal is retryable.
   */
  queued?: boolean;
}

/**
 * Classified cause of a spawn failure (§4.2).
 *
 * Callers that wrap `spawnSession` SHOULD emit a typed failure with one of
 * these `cause` values. Untagged errors default to `ambiguous` — fail-open
 * by design so legitimate infra flakes don't penalize a peer.
 *
 * Only `agent-attributable` causes count toward `consecutiveSpawnFailures`.
 */
export type SpawnFailureCause =
  | 'envelope-validation'            // agent-attributable
  | 'admission-cap'                  // agent-attributable
  | 'safety-refusal-on-payload'      // agent-attributable (autonomy gate explicit block)
  | 'memory-pressure'                // infrastructure
  | 'session-cap'                    // infrastructure
  | 'provider-5xx'                   // infrastructure
  | 'gate-llm-timeout'               // infrastructure
  | 'ambiguous';                     // neither — still emits breadcrumb, no penalty

/**
 * §4.5: Edge-transition events the manager emits via `onDegradation`. Each
 * event represents a state change worth surfacing to operators — not every
 * cooldown denial.
 *
 * - `spawn-penalty-tripped`: agent crossed `consecutiveSpawnFailures >= 3`
 *   threshold and is now in penalty cooldown.
 * - `spawn-infra-degraded`: agent crossed infra-failure threshold (5 in 10 min)
 *   and is now in degraded admission.
 */
export type SpawnDegradationEvent =
  | { kind: 'spawn-penalty-tripped'; agent: string; consecutiveFailures: number; penaltyMs: number; at: number }
  | { kind: 'spawn-infra-degraded'; agent: string; failureCount: number; degradationMs: number; at: number }
  | {
      kind: 'spawn-drain-attention-failed';
      agent: string;
      attentionId: string;
      attempt: number;
      error: string;
      at: number;
    };

export interface SpawnDrainGiveUpEvent {
  agent: string;
  targetKey: string;
  refusalSignature: string;
  reason: string;
  refusalCount: number;
  queuedMessagesHeld: number;
  firstRefusedAt: number;
  lastRefusedAt: number;
  at: number;
  attentionId: string;
}

export interface SpawnDrainRearmEvent {
  agent: string;
  targetKey: string;
  refusalSignature: string;
  attentionId: string;
  latchedAt: number;
  lastRefusedAt: number;
  rearmedAt: number;
  rearmCooldownMs: number;
}

export interface SpawnDrainRefusalSnapshot {
  agent: string;
  targetKey: string;
  refusalSignature: string;
  count: number;
  firstRefusedAt: number;
  lastRefusedAt: number;
  latchedAt: number;
  attentionId: string;
  attentionDelivered: boolean;
  attentionAttempts: number;
  lastAttentionAttemptAt: number;
  attentionError?: string;
}

export type SpawnDrainReadyResult = void | Pick<SpawnResult, 'approved' | 'reason' | 'retryAfterMs'>;

/** Error class callers throw from inside `spawnSession` to tag attributable failures. */
export class SpawnFailureError extends Error {
  constructor(message: string, public readonly cause: SpawnFailureCause) {
    super(message);
    this.name = 'SpawnFailureError';
  }
}

const AGENT_ATTRIBUTABLE_CAUSES: ReadonlySet<SpawnFailureCause> = new Set([
  'envelope-validation',
  'admission-cap',
  'safety-refusal-on-payload',
]);

export interface SpawnRequestManagerConfig {
  /**
   * Max concurrent sessions allowed.
   *
   * Used as the fallback when no live accessor is provided (back-compat).
   * Prefer `getMaxSessions` so the manager reflects config reloads without
   * needing a constructor rebuild.
   */
  maxSessions: number;
  /**
   * Optional live accessor for the session cap. Called on every admission
   * check (line ~519). When provided, takes precedence over the constructor
   * snapshot `maxSessions`. This fixes the split-brain where operators
   * raised `sessions.maxSessions` in the config but the manager kept
   * denying at the old cap because the constructor value was frozen.
   */
  getMaxSessions?: () => number;
  /** Function to list current running sessions */
  getActiveSessions: () => Session[];
  /**
   * Function to spawn a new session. Returns the session ID.
   *
   * §4.5: `options.triggeredBy` forwards the SpawnRequest's provenance tag
   * (defaulting to `spawn-request`) so the consumer can label the resulting
   * session (e.g., for log filtering or routing).
   */
  spawnSession: (prompt: string, options?: {
    model?: string;
    maxDurationMinutes?: number;
    triggeredBy?: 'spawn-request' | 'spawn-request-drain';
    /** Threadline A2A continuity: forwarded to `--session-id` (set a
     *  deterministic conversation id). Mutually exclusive with resumeSessionId. */
    sessionId?: string;
    /** Threadline A2A continuity: forwarded to `--resume` (reload the prior
     *  transcript captured by an earlier sessionId spawn). */
    resumeSessionId?: string;
    freshThread?: () => Promise<{ sessionId: string; prompt: string }>;
    /** Warm-session A2A: when true, spawn an INTERACTIVE persistent worker
     *  (keep-alive REPL) instead of headless `claude -p`. The prompt becomes
     *  the worker's first turn. Absent on every non-warm spawn. */
    interactive?: boolean;
    /** Memory privacy: run in this authenticated peer's own place (memory-privacy-agent-places §4). */
    memoryPeer?: string;
  }) => Promise<string | { sessionId: string; tmuxSession?: string }>;
  /** Function to check memory pressure. Returns true if pressure is too high. */
  isMemoryPressureHigh?: () => boolean;
  /**
   * Optional subscription-quota gate (june15-headless-spawn-reroute,
   * security finding S1). When the subscription-path reroute is active
   * (intelligence.subscriptionPath.mode auto/force), A2A cold spawns land on
   * the operator's subscription 5h window — without this gate, inbound peer
   * traffic could drive that window to exhaustion and block the USER's own
   * conversations (a peer-triggered rate-limit DoS). The server wires this
   * to QuotaTracker.shouldSpawnSession ONLY when the reroute is active;
   * absent (the default), admission behavior is byte-for-byte unchanged.
   */
  shouldSpawnSession?: (priority?: string) => { allowed: boolean; reason: string };
  /**
   * A standing refusal, with its reason, or null to continue. Given the request, so
   * memory privacy can decide by the authenticated peer it carries (memory-privacy-agent-places §1).
   */
  refuseSpawn?: (request: SpawnRequest) => string | null;
  /**
   * Memory privacy: a TRANSIENT capacity refusal for a request that runs in another
   * agent's place (the place cap, or the free slot counting launches in progress).
   * The payload queues and the drain retries it; the peer is not penalised.
   * Returns the reason, or null to continue (memory-privacy-agent-places §4).
   */
  placeCapacity?: (request: SpawnRequest) => string | null;
  /** Cooldown between spawn requests per agent (ms). Default: 30s */
  cooldownMs?: number;
  /** Max spawn retries before giving up. Default: 3 */
  maxRetries?: number;
  /** Max retry window (ms). Default: 30 min */
  maxRetryWindowMs?: number;
  /** Callback for escalation (e.g., Telegram notification) */
  onEscalate?: (request: SpawnRequest, reason: string) => void;
  /** Optional clock injection for deterministic tests. Defaults to Date.now(). */
  nowFn?: () => number;
  /**
   * §4.5: optional sink for degradation breadcrumbs. When provided, the
   * manager calls this on edge transitions (penalty trip, infra-degraded
   * entry). Wiring at the server layer typically targets DegradationReporter.
   * Decoupled to keep the manager testable without the global reporter.
   */
  onDegradation?: (event: SpawnDegradationEvent) => void;
  /**
   * §4.2: Called per ready agent during a drain tick. The consumer is
   * responsible for running a spawn/deliver cycle for that agent — typically
   * by constructing a synthetic `SpawnRequest` and calling back into
   * `evaluate`. Optional: if unset, the drain loop is a no-op and queued
   * messages only drain on the next inline `evaluate` call (legacy behavior).
   */
  onDrainReady?: (agent: string) => Promise<SpawnDrainReadyResult>;
  /** §4.2: max drains per tick. Default 8. */
  maxDrainsPerTick?: number;
  /**
   * Max denied drain re-attempts for one agent before the manager holds that
   * agent's queued payloads and emits one give-up event. Default: maxRetries
   * (or 3). This bounds a correct-but-persistent refusal such as memory
   * pressure so the drain loop cannot spin silently forever.
   */
  drainRefusalGiveUpThreshold?: number;
  /**
   * Called once when one drain target crosses the bounded-refusal threshold.
   * Server wiring maps this to a stable Attention id; manager-level tracking
   * still dedupes the event so a repeating tick cannot flood callers.
   */
  onDrainGiveUp?: (event: SpawnDrainGiveUpEvent) => void | Promise<void>;
  /**
   * Minimum quiet-clear interval before a give-up latch can re-arm. The timer
   * is measured from the last denied drain result, not just from the first
   * attention item, so near-threshold memory pressure cannot flap the latch.
   * Default: 8 minutes, below queued-message TTL.
   */
  drainGiveUpRearmCooldownMs?: number;
  /**
   * Optional clear predicate for a latched refusal target. Re-arm requires the
   * cooldown above AND this predicate returning true. Server wiring uses this
   * for memory-pressure denials so a near-threshold host does not flap.
   */
  isDrainRefusalCleared?: (marker: SpawnDrainRefusalSnapshot) => boolean;
  /** Called when a previously latched drain target has genuinely re-armed. */
  onDrainRearm?: (event: SpawnDrainRearmEvent) => void | Promise<void>;
  /**
   * a2a-required-acknowledgment D7: an early, live clear for a latched refusal. When
   * it answers true (a session limit with a slot now free) the latch may re-arm before
   * the cooldown, under brakes: at most one early re-arm a minute and three per
   * episode. Admission itself is unchanged: the drain still goes through `evaluate`.
   */
  isDrainRefusalLiveCleared?: (marker: SpawnDrainRefusalSnapshot) => boolean;
  /** a2a-required-acknowledgment D3: a queued payload with a receipt died. Called at all four drop sites. */
  onQueuedMessageDropped?: (receipt: SpawnQueueReceipt, cause: SpawnQueueDropCause) => void;
  /**
   * a2a-required-acknowledgment D5: a payload with a receipt reached a live session.
   * Fired from `#commitQueueSnapshot`, the one place every delivering path goes
   * through, including an inline spawn that takes the backlog.
   */
  onQueuedMessageDelivered?: (receipt: SpawnQueueReceipt, session: { sessionName: string | null; interactive: boolean }) => void;
  /** §4.2: max queued messages per agent while in degraded admission. Default 1. */
  degradedMaxQueuedPerAgent?: number;
  /**
   * §4.3: max envelope size in bytes (UTF-8). Spawn requests with `context`
   * larger than this are refused at admission with an `envelope-too-large`
   * reason. Bounds drain-tick cost and prevents a peer from hogging budget
   * with bulk content. Default: 256 KiB.
   */
  maxEnvelopeBytes?: number;
  /**
   * §4.3: global cap on total queued messages across ALL agents. Refuses new
   * enqueues with `global-queue-full` reason when the cap is reached. Bounds
   * total memory regardless of how many distinct peers are queueing.
   * Default: 1000.
   */
  maxGlobalQueued?: number;
}

interface QueuedSpawnMessage {
  context: string;
  threadId?: string;
  receivedAt: number;
  envelopeHash: string;
  drainAttempts: number;
  /** Monotonic arrival order, including payloads reserved during an in-flight spawn. */
  sequence: number;
  /** a2a-required-acknowledgment: who to tell about this entry's fate. */
  receipt?: SpawnQueueReceipt;
}

declare const TRANSIENT_REFUSAL_PRESERVED: unique symbol;

/**
 * A retryable refusal that can only be constructed by the preservation
 * funnel. The private brand makes a new retryable return branch fail
 * type-checking unless it first passes through `#refuseTransiently`.
 */
type PreservedTransientRefusal = SpawnResult & {
  approved: false;
  retryAfterMs: number;
  readonly [TRANSIENT_REFUSAL_PRESERVED]: true;
};

type GuardedSpawnResult =
  | (SpawnResult & { approved: true })
  | (SpawnResult & { approved: false; retryAfterMs?: undefined })
  | PreservedTransientRefusal;

// ── Constants ───────────────────────────────────────────────────

const DEFAULT_COOLDOWN_MS = 30_000; // 30 seconds (reduced from 5 min to allow multi-message agents)
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_MAX_RETRY_WINDOW_MS = 30 * 60_000;

/** §4.2: penalty kicks in after this many consecutive agent-attributable failures. */
const PENALTY_FAILURE_THRESHOLD = 3;
/** §4.2: penalty duration is this multiple of the configured cooldown. */
const PENALTY_COOLDOWN_MULTIPLIER = 2;

/**
 * §4.2 infra-failure soft limiter.
 *
 * Tracks infrastructure-attributable failures (provider-5xx, gate-llm-timeout,
 * etc.) over a sliding window. If a peer exceeds the threshold within the
 * window, their queue admission is **degraded** to `degradedMaxQueuedPerAgent`
 * for the degradation duration. No penalty, no blame — just gentle backpressure
 * on peers that reliably trigger infra paths.
 */
/** §4.3: default payload byte-size cap. */
const DEFAULT_MAX_ENVELOPE_BYTES = 256 * 1024; // 256 KiB
/** §4.3: default global queue cap. */
const DEFAULT_MAX_GLOBAL_QUEUED = 1000;

const INFRA_FAILURE_WINDOW_MS = 10 * 60_000;       // 10 min
const INFRA_FAILURE_THRESHOLD = 5;                  // failures within window to trigger
const INFRA_DEGRADATION_DURATION_MS = 30 * 60_000;  // 30 min degraded admission
const DEGRADED_MAX_QUEUED_PER_AGENT_DEFAULT = 1;

/**
 * §4.2 drain-loop constants (DRR scheduling).
 *
 * The drain loop is a single shared `setInterval` that picks ready agents
 * (cooldown cleared AND queued messages present) and calls
 * `onDrainReady(agent)` so the consumer can run an actual spawn cycle.
 *
 * Fairness uses Deficit Round Robin with quantum=1, cost=1, at most one
 * drain per agent per tick. Agents not served this tick carry deficit for
 * next tick — prevents starvation when |ready| > MAX_DRAINS_PER_TICK.
 */
const DRAIN_TICK_FLOOR_MS = 1_000;
const DRAIN_TICK_CEILING_MS = 5_000;
const DRAIN_MAX_PER_TICK_DEFAULT = 8;
const DRR_QUANTUM = 1;
const DRR_COST = 1;
const DRR_AGE_BOOST_MULTIPLIER = 1.5;
const DEFAULT_DRAIN_GIVE_UP_REARM_COOLDOWN_MS = 8 * 60_000;
const DRAIN_GIVE_UP_ATTENTION_RETRY_MS = 30_000;
/** a2a-required-acknowledgment D7: brakes on the early re-arm. */
const EARLY_REARM_MIN_INTERVAL_MS = 60_000;
const EARLY_REARMS_PER_EPISODE = 3;

const SPAWN_PROMPT_TEMPLATE = `You were spawned by an inter-agent message request.

Requester: {requester_agent}/{requester_session} on {requester_machine}
Reason: {reason}
{context_line}
You have {pending_count} pending message(s) to process.
After addressing these messages, you may continue with other work
or end your session if no further action is needed.

Use the threadline_send MCP tool to respond to messages. Include the threadId to maintain conversation context.
Use threadline_send with the target agentId to send new messages.`;

/** The reply lines for a session in another agent's place, which has no Threadline tools. */
const PLACE_SPAWN_PROMPT_REPLY = `Reply with: .instar/scripts/threadline-reply.sh --thread <thread id> "your reply" (one argument; no heredoc).
You cannot start conversations with other agents from here.`;

// ── Implementation ──────────────────────────────────────────────

export class SpawnRequestManager {
  readonly #config: SpawnRequestManagerConfig;
  readonly #nowFn: () => number;

  /** Track last spawn per agent for cooldown. Written BEFORE async spawn (§4.2 reservation). */
  readonly #lastSpawnByAgent = new Map<string, number>();

  /** §4.2: forbidden-until timestamp per agent regardless of cooldown elapsed. */
  readonly #penaltyUntil = new Map<string, number>();

  /** §4.2: consecutive agent-attributable failures per agent. Reset on success. */
  readonly #consecutiveSpawnFailures = new Map<string, number>();

  /** Track pending spawn retries (legacy retry path — still used by handleDenial). */
  readonly #pendingRetries = new Map<string, {
    request: SpawnRequest;
    attempts: number;
    firstAttemptAt: number;
  }>();

  /** Queue messages that arrive during cooldown, keyed by agent */
  /**
   * Per-agent queue of pending messages.
   *
   * §4.3 entry shape:
   * - `context` / `threadId`: the payload (existing).
   * - `receivedAt`: enqueue timestamp (existing, used for TTL pruning).
   * - `envelopeHash`: SHA-256 of canonical JSON of payload, prefixed
   *   `sha256-v1:`. Computed at enqueue. Lets the drain loop verify
   *   integrity and lets future code dedupe identical re-sends.
   * - `drainAttempts`: count of times the drain loop has attempted to
   *   process this entry. Bumped before each drain; reset on success.
   *   Used by DRR's age-boost.
   */
  readonly #pendingMessages = new Map<string, QueuedSpawnMessage[]>();

  /** Serialize launch attempts per agent so one backlog cannot be delivered twice. */
  readonly #spawnInflightByAgent = new Set<string>();

  /** Arrival order shared by queued and in-flight-reserved payloads. */
  #nextQueueSequence = 0;

  /** Max queued messages per agent before oldest are dropped */
  static readonly MAX_QUEUED_PER_AGENT = 10;

  /** Max age for queued messages (10 minutes) */
  static readonly QUEUE_MAX_AGE_MS = 10 * 60_000;

  /** §4.2: DRR deficit counter per agent. Survives across ticks. */
  readonly #drrDeficit = new Map<string, number>();

  /** §4.2: drain-attempt counter per agent. Reset on successful drain. */
  readonly #drainAttempts = new Map<string, number>();

  /** Count denied drain re-attempts per agent so one target cannot spin forever. */
  readonly #drainRefusals = new Map<string, {
    count: number;
    firstRefusedAt: number;
    lastReason: string;
  }>();

  /** Stable per-target give-up latch. Re-armed only after hysteresis clears. */
  readonly #drainGiveUpLatches = new Map<string, {
    attentionId: string;
    refusalSignature: string;
    latchedAt: number;
    lastRefusedAt: number;
    attentionEvent: SpawnDrainGiveUpEvent;
    attentionDelivered: boolean;
    attentionAttempts: number;
    lastAttentionAttemptAt: number;
    attentionError?: string;
  }>();

  /**
   * a2a-required-acknowledgment D7: re-arming deletes the latch, so the brake counts
   * and the episode's Attention state live here, per target. Cleared on a successful drain.
   */
  readonly #earlyRearmEpisodes = new Map<string, {
    count: number;
    lastEarlyAt: number;
    /** The last re-arm was early: a re-latch in this episode must not reopen Attention. */
    lastWasEarly: boolean;
    attentionDelivered: boolean;
  }>();

  /** §4.2: shared drain-tick timer. null when not started. */
  #drainTimer: ReturnType<typeof setInterval> | null = null;

  /** §4.2: re-entrancy guard to prevent overlapping tick executions. */
  #tickInflight = false;

  /** §4.2: rolling timestamps of infra-attributable failures per agent. */
  readonly #infraFailureWindow = new Map<string, number[]>();

  /**
   * §4.3: per-agent truncation marker. Set when a queue write evicts an
   * older entry due to per-agent or degraded admission cap. Cleared when
   * the queue is fully drained for that agent. Lets downstream code report
   * to the operator (or to the spawned session) that some messages were
   * dropped.
   */
  readonly #truncated = new Set<string>();

  constructor(config: SpawnRequestManagerConfig) {
    this.#config = config;
    this.#nowFn = config.nowFn ?? (() => Date.now());
  }

  // ── §4.2 helpers ────────────────────────────────────────────

  /**
   * Single read path for "how long until this agent may spawn again" (§4.2).
   *
   * Returns the MAX of (remaining cooldown, remaining penalty, 0). No external
   * consumer should compute `now - lastSpawn` — this closes the alias bug
   * where subtracting a fresh timestamp against a stale one could produce
   * a negative elapsed and grant an unintended spawn.
   */
  cooldownRemainingMs(agent: string): number {
    const now = this.#nowFn();
    const cooldownMs = this.#config.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    const lastSpawn = this.#lastSpawnByAgent.get(agent) ?? 0;
    const cooldownRem = Math.max(cooldownMs - (now - lastSpawn), 0);
    const penaltyRem = Math.max((this.#penaltyUntil.get(agent) ?? 0) - now, 0);
    return Math.max(cooldownRem, penaltyRem);
  }

  /**
   * Classify a thrown error from `spawnSession` into a SpawnFailureCause.
   * Phase 1 (per spec): only locally-generated `SpawnFailureError` with an
   * attributable cause counts. Everything else is `ambiguous`. No regex on
   * third-party error strings — that's brittle across library upgrades.
   */
  #classifyFailure(err: unknown): SpawnFailureCause {
    if (err instanceof SpawnFailureError) return err.cause;
    return 'ambiguous';
  }

  /**
   * Apply a classified failure to penalty state. Only agent-attributable
   * causes increment `consecutiveSpawnFailures`; hitting the threshold stamps
   * `penaltyUntil`. Infrastructure + ambiguous causes do NOT bump the counter.
   *
   * §4.2 infra soft limiter: infrastructure-attributable causes ARE recorded
   * in `#infraFailureWindow` so peers that reliably trigger infra paths can
   * be gently throttled via `isInfraDegraded(agent)`.
   */
  #applyFailureAttribution(agent: string, cause: SpawnFailureCause): void {
    if (AGENT_ATTRIBUTABLE_CAUSES.has(cause)) {
      const prior = this.#consecutiveSpawnFailures.get(agent) ?? 0;
      const next = prior + 1;
      this.#consecutiveSpawnFailures.set(agent, next);
      // §4.5: emit on the trip-edge (prior < threshold && next >= threshold).
      if (prior < PENALTY_FAILURE_THRESHOLD && next >= PENALTY_FAILURE_THRESHOLD) {
        const cooldownMs = this.#config.cooldownMs ?? DEFAULT_COOLDOWN_MS;
        const penaltyMs = PENALTY_COOLDOWN_MULTIPLIER * cooldownMs;
        const at = this.#nowFn();
        this.#penaltyUntil.set(agent, at + penaltyMs);
        try {
          this.#config.onDegradation?.({
            kind: 'spawn-penalty-tripped',
            agent,
            consecutiveFailures: next,
            penaltyMs,
            at,
          });
        } catch { /* observability sink errors must never affect spawn flow */ }
      } else if (next >= PENALTY_FAILURE_THRESHOLD) {
        // Already in penalty — refresh the timer on subsequent attributable failures.
        const cooldownMs = this.#config.cooldownMs ?? DEFAULT_COOLDOWN_MS;
        this.#penaltyUntil.set(agent, this.#nowFn() + PENALTY_COOLDOWN_MULTIPLIER * cooldownMs);
      }
      return;
    }
    // Non-attributable causes (infra + ambiguous) feed the soft limiter
    // window. Ambiguous is included because, from the limiter's perspective,
    // unknown is indistinguishable from infra — the signal is "this peer
    // reliably triggers things going wrong, but we can't blame them".
    this.#recordInfraFailure(agent);
  }

  /** Record an infra-attributable failure timestamp; prune stale entries. */
  #recordInfraFailure(agent: string): void {
    const now = this.#nowFn();
    const cutoff = now - INFRA_FAILURE_WINDOW_MS;
    const window = this.#infraFailureWindow.get(agent) ?? [];
    const wasDegradedBefore = window.length >= INFRA_FAILURE_THRESHOLD &&
      window.filter(t => t > cutoff).length >= INFRA_FAILURE_THRESHOLD;
    const fresh = window.filter(t => t > cutoff);
    fresh.push(now);
    this.#infraFailureWindow.set(agent, fresh);
    // §4.5: emit on the trip-edge (was-not-degraded → now-degraded).
    if (!wasDegradedBefore && fresh.length >= INFRA_FAILURE_THRESHOLD) {
      try {
        this.#config.onDegradation?.({
          kind: 'spawn-infra-degraded',
          agent,
          failureCount: fresh.length,
          degradationMs: INFRA_DEGRADATION_DURATION_MS,
          at: now,
        });
      } catch { /* observability sink errors must never affect spawn flow */ }
    }
  }

  /**
   * Returns true if the agent has exceeded `INFRA_FAILURE_THRESHOLD`
   * infra-attributable failures within `INFRA_FAILURE_WINDOW_MS` AND the
   * resulting degradation window (`INFRA_DEGRADATION_DURATION_MS` since the
   * threshold-tripping failure) has not yet elapsed.
   *
   * No penalty implied — degraded admission ONLY caps queue depth via
   * `effectiveMaxQueuedPerAgent(agent)`.
   */
  isInfraDegraded(agent: string): boolean {
    const window = this.#infraFailureWindow.get(agent);
    if (!window || window.length < INFRA_FAILURE_THRESHOLD) return false;
    const now = this.#nowFn();
    const cutoff = now - INFRA_FAILURE_WINDOW_MS;
    const fresh = window.filter(t => t > cutoff);
    if (fresh.length < INFRA_FAILURE_THRESHOLD) return false;
    // Threshold-tripping failure = the Nth-most-recent failure (where N = threshold).
    // Degradation lasts INFRA_DEGRADATION_DURATION_MS from that timestamp.
    const tripIdx = fresh.length - INFRA_FAILURE_THRESHOLD;
    const trippedAt = fresh[tripIdx];
    return now - trippedAt < INFRA_DEGRADATION_DURATION_MS;
  }

  /** Effective per-agent queue cap, accounting for soft-limiter degradation. */
  effectiveMaxQueuedPerAgent(agent: string): number {
    if (this.isInfraDegraded(agent)) {
      // A zero cap makes `while (queue.length >= cap)` non-terminating. Keep
      // degraded admission bounded but live, even for a stale constructor
      // config written before updateConfig began rejecting zero.
      return Math.max(
        1,
        this.#config.degradedMaxQueuedPerAgent ?? DEGRADED_MAX_QUEUED_PER_AGENT_DEFAULT,
      );
    }
    return SpawnRequestManager.MAX_QUEUED_PER_AGENT;
  }

  /** Clear penalty counters on successful spawn. */
  #clearFailureAttribution(agent: string): void {
    this.#consecutiveSpawnFailures.delete(agent);
    this.#penaltyUntil.delete(agent);
  }

  /**
   * The single construction path for a retryable refusal.
   *
   * `retryAfterMs` means "not now", so returning it without first preserving
   * the refused payload is a data-loss bug. Keeping construction here makes
   * that postcondition class-wide: the structural guard test rejects any
   * retryable-result object created elsewhere in this class.
   *
   * Queued backlog is not handled here: evaluate snapshots it without removal
   * and commits that exact snapshot only after spawnSession reports delivery.
   * A rejection therefore leaves the backlog's age and ordering untouched.
   */
  #refuseTransiently(
    request: SpawnRequest,
    reason: string,
    retryAfterMs: number,
    reservedPayload?: QueuedSpawnMessage,
  ): PreservedTransientRefusal {
    const agent = spawnAgentKey(request);
    let queued = false;
    if (request.keptByCaller) {
      queued = false;
    } else if (reservedPayload) {
      queued = this.#admitQueuedMessage(agent, reservedPayload);
    } else if (request.context) {
      queued = this.#queueMessage(agent, request.context, request.pendingMessages?.[0], request.receipt);
    }
    return {
      approved: false,
      reason,
      retryAfterMs,
      queued,
    } as PreservedTransientRefusal;
  }

  #drainGiveUpThreshold(): number {
    const configured = this.#config.drainRefusalGiveUpThreshold ?? this.#config.maxRetries ?? DEFAULT_MAX_RETRIES;
    if (!Number.isFinite(configured)) return DEFAULT_MAX_RETRIES;
    return Math.max(1, Math.floor(configured));
  }

  #drainGiveUpRearmCooldownMs(): number {
    const configured = this.#config.drainGiveUpRearmCooldownMs ?? DEFAULT_DRAIN_GIVE_UP_REARM_COOLDOWN_MS;
    if (!Number.isFinite(configured)) return DEFAULT_DRAIN_GIVE_UP_REARM_COOLDOWN_MS;
    return Math.max(0, Math.floor(configured));
  }

  #drainTargetKey(agent: string): string {
    return agent.replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 80) || 'unknown';
  }

  #drainGiveUpAttentionId(targetKey: string): string {
    // One durable item per target. Server wiring explicitly refreshes/reopens
    // this item for later episodes, avoiding both silent recurrence and a
    // permanent pile of date/episode-keyed health items.
    return `spawn-drain-refusal-giveup:${targetKey}`;
  }

  #drainRefusalSignature(reason: string | undefined): string {
    const raw = (reason ?? 'unknown').trim().replace(/\s+/g, ' ');
    return raw.slice(0, 240) || 'unknown';
  }

  #refreshHeldQueueForRearm(agent: string, now: number): void {
    const queue = this.#pendingMessages.get(agent);
    if (!queue) return;
    for (const entry of queue) {
      entry.receivedAt = now;
    }
  }

  async #maybeRearmDrainGiveUp(agent: string): Promise<void> {
    const targetKey = this.#drainTargetKey(agent);
    const latch = this.#drainGiveUpLatches.get(targetKey);
    if (!latch) return;

    const now = this.#nowFn();
    const rearmCooldownMs = this.#drainGiveUpRearmCooldownMs();

    const refusal = this.#drainRefusals.get(agent);
    const snapshot: SpawnDrainRefusalSnapshot = {
      agent,
      targetKey,
      refusalSignature: latch.refusalSignature,
      count: refusal?.count ?? 0,
      firstRefusedAt: refusal?.firstRefusedAt ?? latch.latchedAt,
      lastRefusedAt: latch.lastRefusedAt,
      latchedAt: latch.latchedAt,
      attentionId: latch.attentionId,
      attentionDelivered: latch.attentionDelivered,
      attentionAttempts: latch.attentionAttempts,
      lastAttentionAttemptAt: latch.lastAttentionAttemptAt,
      attentionError: latch.attentionError,
    };
    // D7: the live check moves ahead of the cooldown test. Admission still decides.
    if (this.#maybeEarlyRearm(agent, targetKey, latch.attentionDelivered, snapshot, now)) {
      try {
        await this.#config.onDrainRearm?.({
          agent,
          targetKey,
          refusalSignature: latch.refusalSignature,
          attentionId: latch.attentionId,
          latchedAt: latch.latchedAt,
          lastRefusedAt: latch.lastRefusedAt,
          rearmedAt: now,
          rearmCooldownMs: 0,
        });
      } catch {
        // Observability failure must never keep the target latched forever.
      }
      return;
    }
    if (now - latch.lastRefusedAt < rearmCooldownMs) return;
    if (this.#config.isDrainRefusalCleared && !this.#config.isDrainRefusalCleared(snapshot)) return;

    const episode = this.#earlyRearmEpisodes.get(targetKey);
    if (episode) episode.lastWasEarly = false;
    this.#refreshHeldQueueForRearm(agent, now);
    this.#drainGiveUpLatches.delete(targetKey);
    this.#clearDrainRefusal(agent);
    try {
      await this.#config.onDrainRearm?.({
        agent,
        targetKey,
        refusalSignature: latch.refusalSignature,
        attentionId: latch.attentionId,
        latchedAt: latch.latchedAt,
        lastRefusedAt: latch.lastRefusedAt,
        rearmedAt: now,
        rearmCooldownMs,
      });
    } catch {
      // Observability failure must never keep the target latched forever.
    }
  }

  /**
   * D7: re-arm before the cooldown when the refusal has live-cleared, under the
   * brakes. Does not refresh queue ages, except entries already past the maximum age,
   * which would otherwise expire at the next free slot. Does not reopen Attention.
   */
  #maybeEarlyRearm(
    agent: string,
    targetKey: string,
    attentionDelivered: boolean,
    snapshot: SpawnDrainRefusalSnapshot,
    now: number,
  ): boolean {
    const check = this.#config.isDrainRefusalLiveCleared;
    if (!check) return false;
    const episode = this.#earlyRearmEpisodes.get(targetKey);
    if (episode) {
      if (episode.count >= EARLY_REARMS_PER_EPISODE) return false;
      if (now - episode.lastEarlyAt < EARLY_REARM_MIN_INTERVAL_MS) return false;
    }
    let cleared = false;
    try { cleared = check(snapshot); } catch { cleared = false; /* @silent-fallback-ok — the normal cooldown applies */ }
    if (!cleared) return false;

    const queue = this.#pendingMessages.get(agent);
    for (const entry of queue ?? []) {
      if (now - entry.receivedAt >= SpawnRequestManager.QUEUE_MAX_AGE_MS) entry.receivedAt = now;
    }
    this.#earlyRearmEpisodes.set(targetKey, {
      count: (episode?.count ?? 0) + 1,
      lastEarlyAt: now,
      lastWasEarly: true,
      attentionDelivered: attentionDelivered || episode?.attentionDelivered === true,
    });
    this.#drainGiveUpLatches.delete(targetKey);
    this.#clearDrainRefusal(agent);
    return true;
  }

  #clearEarlyRearmEpisode(agent: string): void {
    this.#earlyRearmEpisodes.delete(this.#drainTargetKey(agent));
  }

  async #forceRearmDrainGiveUp(agent: string): Promise<void> {
    const targetKey = this.#drainTargetKey(agent);
    const latch = this.#drainGiveUpLatches.get(targetKey);
    if (!latch) return;

    const now = this.#nowFn();
    this.#refreshHeldQueueForRearm(agent, now);
    this.#drainGiveUpLatches.delete(targetKey);
    this.#clearDrainRefusal(agent);
    try {
      await this.#config.onDrainRearm?.({
        agent,
        targetKey,
        refusalSignature: latch.refusalSignature,
        attentionId: latch.attentionId,
        latchedAt: latch.latchedAt,
        lastRefusedAt: latch.lastRefusedAt,
        rearmedAt: now,
        rearmCooldownMs: 0,
      });
    } catch {
      // Observability failure must never keep a proven-successful target latched.
    }
  }

  #isDrainGiveUpLatched(agent: string): boolean {
    return this.#drainGiveUpLatches.has(this.#drainTargetKey(agent));
  }

  async #deliverDrainGiveUpAttention(
    latch: {
      attentionId: string;
      attentionEvent: SpawnDrainGiveUpEvent;
      attentionDelivered: boolean;
      attentionAttempts: number;
      lastAttentionAttemptAt: number;
      attentionError?: string;
    },
  ): Promise<void> {
    if (latch.attentionDelivered) return;
    const onDrainGiveUp = this.#config.onDrainGiveUp;
    if (!onDrainGiveUp) {
      latch.attentionDelivered = true;
      return;
    }

    const at = this.#nowFn();
    latch.attentionAttempts++;
    latch.lastAttentionAttemptAt = at;
    try {
      await onDrainGiveUp(latch.attentionEvent);
      latch.attentionDelivered = true;
      latch.attentionError = undefined;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      latch.attentionError = error;
      try {
        this.#config.onDegradation?.({
          kind: 'spawn-drain-attention-failed',
          agent: latch.attentionEvent.agent,
          attentionId: latch.attentionId,
          attempt: latch.attentionAttempts,
          error,
          at,
        });
      } catch {
        // A secondary observability-sink failure cannot make queue admission
        // or the bounded retry state depend on the reporter itself.
      }
    }
  }

  async #maybeRetryDrainGiveUpAttention(agent: string): Promise<void> {
    const latch = this.#drainGiveUpLatches.get(this.#drainTargetKey(agent));
    if (!latch || latch.attentionDelivered) return;
    if (this.#nowFn() - latch.lastAttentionAttemptAt < DRAIN_GIVE_UP_ATTENTION_RETRY_MS) return;
    await this.#deliverDrainGiveUpAttention(latch);
  }

  #isDeniedDrainResult(result: SpawnDrainReadyResult): result is Pick<SpawnResult, 'approved' | 'reason' | 'retryAfterMs'> {
    return typeof result === 'object' && result !== null && result.approved === false;
  }

  async #recordDrainRefusal(agent: string, reason: string | undefined): Promise<void> {
    const now = this.#nowFn();
    const targetKey = this.#drainTargetKey(agent);
    const refusalSignature = this.#drainRefusalSignature(reason);
    const attentionId = this.#drainGiveUpAttentionId(targetKey);
    const prior = this.#drainRefusals.get(agent);
    const firstRefusedAt = prior?.firstRefusedAt ?? now;
    const next = {
      count: (prior?.count ?? 0) + 1,
      firstRefusedAt,
      lastReason: refusalSignature,
    };
    this.#drainRefusals.set(agent, next);

    if (next.count < this.#drainGiveUpThreshold()) return;

    this.#drrDeficit.delete(agent);
    this.#drainAttempts.delete(agent);

    const existingLatch = this.#drainGiveUpLatches.get(targetKey);
    if (existingLatch) {
      existingLatch.refusalSignature = refusalSignature;
      existingLatch.lastRefusedAt = now;
      return;
    }

    const attentionEvent: SpawnDrainGiveUpEvent = {
      agent,
      targetKey,
      refusalSignature,
      reason: next.lastReason,
      refusalCount: next.count,
      queuedMessagesHeld: this.getQueuedCount(agent),
      firstRefusedAt: next.firstRefusedAt,
      lastRefusedAt: now,
      at: now,
      attentionId,
    };
    const latch = {
      attentionId,
      refusalSignature,
      latchedAt: now,
      lastRefusedAt: now,
      attentionEvent,
      attentionDelivered: false,
      attentionAttempts: 0,
      lastAttentionAttemptAt: 0,
      attentionError: undefined,
    };
    // D7: a re-latch after an early re-arm is the same episode, so it does not
    // reopen the Attention item the operator already has.
    const episode = this.#earlyRearmEpisodes.get(targetKey);
    if (episode?.lastWasEarly && episode.attentionDelivered) latch.attentionDelivered = true;
    this.#drainGiveUpLatches.set(targetKey, latch);
    await this.#deliverDrainGiveUpAttention(latch);
  }

  #clearDrainRefusal(agent: string): void {
    this.#drainRefusals.delete(agent);
  }

  // ── Public API ──────────────────────────────────────────────

  /**
   * Evaluate and potentially approve a spawn request.
   * Returns the result with approval status and session info if spawned.
   */
  async evaluate(request: SpawnRequest): Promise<SpawnResult> {
    return this.#evaluateGuarded(request);
  }

  /**
   * Typed implementation boundary for the class-level preservation invariant.
   *
   * A retryable result cannot satisfy this return type unless it came from
   * `#refuseTransiently`, whose private brand certifies use of the preservation
   * funnel.
   */
  async #evaluateGuarded(request: SpawnRequest): Promise<GuardedSpawnResult> {
    const agent = spawnAgentKey(request);

    const standingRefusal = this.#config.refuseSpawn?.(request);
    if (standingRefusal) return { approved: false, reason: standingRefusal };

    // §4.3: payload byte-size cap. Refuse oversized envelopes at admission so
    // bulk content can't hog drain-tick budget. Measured on the UTF-8 byte
    // length of `context` (the only payload field on this surface today).
    const maxBytes = this.#config.maxEnvelopeBytes ?? DEFAULT_MAX_ENVELOPE_BYTES;
    if (request.context !== undefined) {
      const bytes = Buffer.byteLength(request.context, 'utf8');
      if (bytes > maxBytes) {
        return {
          approved: false,
          reason: `envelope-too-large: ${bytes} bytes exceeds cap of ${maxBytes} bytes`,
        };
      }
    }

    // §4.2: single-source cooldown check (covers cooldown AND penalty).
    const remainingMs = this.cooldownRemainingMs(agent);
    if (remainingMs > 0) {
      return this.#refuseTransiently(
        request,
        `Cooldown: ${Math.ceil(remainingMs / 1000)}s remaining before next spawn for ${agent}`,
        remainingMs,
      );
    }

    // Check session limits — prefer the live accessor over the constructor
    // snapshot so config reloads (e.g. operator raising sessions.maxSessions)
    // take effect without a manager rebuild. Falls back to the constructor
    // value for back-compat.
    const activeSessions = this.#config.getActiveSessions();
    const liveMaxSessions = this.#config.getMaxSessions
      ? this.#config.getMaxSessions()
      : this.#config.maxSessions;
    // Another agent's place always leaves one slot free, and no priority overrides that
    // (memory-privacy-agent-places §4).
    if (request.memoryPeer) {
      // Another agent's place: capacity is the place's own rule (a live place needs no new
      // slot; otherwise one slot stays free), and no priority overrides it.
      const placeCapacityRefusal = this.#config.placeCapacity
        ? this.#config.placeCapacity(request)
        : (activeSessions.length >= liveMaxSessions - 1
          ? `Session limit reached for agent places (${activeSessions.length}/${liveMaxSessions}, one slot kept free).`
          : null);
      if (placeCapacityRefusal) return this.#refuseTransiently(request, placeCapacityRefusal, 60_000);
    } else if (activeSessions.length >= liveMaxSessions) {
      if (request.priority !== 'critical' && request.priority !== 'high') {
        return this.#refuseTransiently(
          request,
          `Session limit reached (${activeSessions.length}/${liveMaxSessions}). Priority ${request.priority} insufficient to override.`,
          60_000,
        );
      }
    }

    // Check memory pressure. The refusal funnel preserves the payload while
    // the transient pressure condition clears.
    if (this.#config.isMemoryPressureHigh?.()) {
      return this.#refuseTransiently(
        request,
        'Memory pressure too high for new session',
        120_000,
      );
    }

    // Subscription-quota gate (S1) — only wired when the subscription-path
    // reroute is active, so a peer-driven spawn can't exhaust the operator's
    // 5h window. Queue the message (like cooldown) rather than dropping it:
    // quota pressure is transient and the content must survive it.
    if (this.#config.shouldSpawnSession) {
      const quota = this.#config.shouldSpawnSession(request.priority);
      if (!quota.allowed) {
        return this.#refuseTransiently(
          request,
          `Subscription quota gate: ${quota.reason}`,
          120_000,
        );
      }
    }

    // Cooldown can legitimately be configured to zero, so it cannot serve as
    // the concurrency lock. Serialize per agent explicitly: otherwise two
    // overlapping launches can snapshot and deliver the same backlog.
    if (this.#spawnInflightByAgent.has(agent)) {
      return this.#refuseTransiently(
        request,
        `Spawn already in flight for ${agent}`,
        1_000,
      );
    }

    // Stamp the current payload before the first await, but do not enqueue it
    // yet: it is already present in the launch prompt. If launch fails, the
    // exact reserved object is inserted by sequence, preserving both its
    // original TTL and its position ahead of later concurrent arrivals.
    const currentReservation = request.context
      ? this.#makeQueuedMessage(request.context, request.pendingMessages?.[0], request.receipt)
      : undefined;
    this.#spawnInflightByAgent.add(agent);

    // §4.2: failure-suppressive reservation. Stamp `lastSpawnByAgent` BEFORE
    // the async spawn, and do NOT roll back on failure. A peer that triggers
    // fast-failing spawns still pays the cooldown.
    this.#lastSpawnByAgent.set(agent, this.#nowFn());

    let queuedSnapshot: QueuedSpawnMessage[] = [];
    try {
      // A latched target may still prove healthy through a new inline spawn.
      // Keep the held backlog out of that probe; on success, force-rearm refreshes
      // it and a later drain delivers it through the preservation funnel.
      queuedSnapshot = this.#isDrainGiveUpLatched(agent) ? [] : this.#snapshotQueue(agent);
      const prompt = this.#buildSpawnPrompt(request, queuedSnapshot);
      const fallback = request.freshThread;
      const spawned = await this.#config.spawnSession(prompt, {
        ...(fallback ? { freshThread: async () => {
          const { sessionId, context } = await fallback();
          // Extra history must never crowd out the already admitted message.
          const bounded = Buffer.byteLength(context, 'utf8') <= maxBytes ? context : request.context;
          return { sessionId, prompt: this.#buildSpawnPrompt({ ...request, context: bounded, reason: 'Continue thread' }, queuedSnapshot) };
        } } : {}),
        model: request.suggestedModel,
        maxDurationMinutes: request.suggestedMaxDuration,
        // §4.5: forward provenance tag (defaults to 'spawn-request' on inline path).
        triggeredBy: request.triggeredBy ?? 'spawn-request',
        // Threadline A2A continuity: forward the conversation-id intent so the
        // claude-code spawn sets (--session-id) or resumes (--resume) the
        // transcript. Both undefined on every non-Threadline spawn path.
        sessionId: request.sessionId,
        resumeSessionId: request.resumeSessionId,
        // Warm-session A2A: route to the interactive keep-alive path when set.
        // Undefined on every non-warm spawn → headless behavior unchanged.
        interactive: request.interactive,
        ...(request.memoryPeer ? { memoryPeer: request.memoryPeer } : {}),
      });
      // spawnSession's contract is now delivery-truthful: resolution means the
      // prompt reached a live session. Remove only the entries in this prompt;
      // messages arriving while spawnSession was in flight remain queued.
      // Accept both the legacy bare-id return and the {sessionId, tmuxSession}
      // object form. The tmuxSession (when provided) is forwarded so callers
      // (spawnNewThread) persist the REAL tmux name as the resume entry's
      // sessionName — load-bearing for Threadline continuity.
      const sessionId = typeof spawned === 'string' ? spawned : spawned.sessionId;
      const tmuxSession = typeof spawned === 'string' ? undefined : spawned.tmuxSession;
      // The current payload's reservation went out in this prompt too: it is not in
      // the queue, but its receipt still has to hear about the hand-off.
      this.#commitQueueSnapshot(
        agent,
        currentReservation ? [...queuedSnapshot, currentReservation] : queuedSnapshot,
        { sessionName: tmuxSession ?? null, interactive: request.interactive === true },
      );

      // Success — clear penalty state and pending retries.
      this.#clearFailureAttribution(agent);
      await this.#forceRearmDrainGiveUp(agent);
      this.#clearEarlyRearmEpisode(agent);
      const retryKey = this.#getRetryKey(request);
      this.#pendingRetries.delete(retryKey);

      return {
        approved: true,
        sessionId,
        tmuxSession,
        reason: `Session spawned for: ${request.reason}`,
      };
    } catch (err) {
      const cause = this.#classifyFailure(err);
      this.#applyFailureAttribution(agent, cause);
      return this.#refuseTransiently(
        request,
        `Spawn failed (${cause}): ${err instanceof Error ? err.message : 'unknown error'}`,
        30_000,
        currentReservation,
      );
    } finally {
      this.#spawnInflightByAgent.delete(agent);
    }
  }

  /**
   * Handle a denied spawn request — track retries and escalate if needed.
   */
  handleDenial(request: SpawnRequest, result: SpawnResult): void {
    const retryKey = this.#getRetryKey(request);
    const maxRetries = this.#config.maxRetries ?? DEFAULT_MAX_RETRIES;
    const maxWindow = this.#config.maxRetryWindowMs ?? DEFAULT_MAX_RETRY_WINDOW_MS;

    const pending = this.#pendingRetries.get(retryKey) ?? {
      request,
      attempts: 0,
      firstAttemptAt: this.#nowFn(),
    };
    pending.attempts++;
    this.#pendingRetries.set(retryKey, pending);

    const elapsed = this.#nowFn() - pending.firstAttemptAt;

    if (pending.attempts >= maxRetries || elapsed >= maxWindow) {
      this.#pendingRetries.delete(retryKey);

      const hasCritical = request.priority === 'critical' ||
        request.pendingMessages?.length;

      if (hasCritical && this.#config.onEscalate) {
        this.#config.onEscalate(
          request,
          `Spawn request denied ${pending.attempts} times over ${Math.round(elapsed / 60_000)}min. ` +
          `Reason: ${result.reason}. Pending messages: ${request.pendingMessages?.length ?? 0}`,
        );
      }
    }
  }

  /** Build the prompt for a spawned session */
  #buildSpawnPrompt(request: SpawnRequest, queuedMessages?: { context: string; threadId?: string }[]): string {
    const queuedSection = queuedMessages && queuedMessages.length > 0
      ? `\n\nAdditional messages received while you were being set up (${queuedMessages.length} queued):\n${queuedMessages.map((m, i) => `--- Queued message ${i + 1} ---\n${m.context}`).join('\n')}\n`
      : '';

    const totalPending = (request.pendingMessages?.length ?? 0) + (queuedMessages?.length ?? 0);

    // Another agent's place has no Threadline tools: its prompt names the reply script
    // (memory-privacy-agent-places §5).
    const template = request.memoryPeer
      ? SPAWN_PROMPT_TEMPLATE.replace(/Use the threadline_send MCP tool[\s\S]*$/, PLACE_SPAWN_PROMPT_REPLY)
      : SPAWN_PROMPT_TEMPLATE;
    return template
      .replace('{requester_agent}', request.requester.agent)
      .replace('{requester_session}', request.requester.session)
      .replace('{requester_machine}', request.requester.machine)
      .replace('{reason}', request.reason)
      .replace('{context_line}', request.context ? `Context: ${request.context}\n` : '')
      .replace('{pending_count}', String(totalPending))
      + queuedSection;
  }

  /**
   * Queue a message for an agent during cooldown.
   *
   * §4.3 admission policy:
   * 1. Stale-entry pruning by age (existing).
   * 2. Per-agent cap (or degraded cap if peer is in soft-limiter degradation).
   *    If exceeded, drop oldest AND set the per-agent truncation marker.
   * 3. Global cap across all agents. If reached, refuse the new entry
   *    silently (returns false). The caller's `evaluate` already returned
   *    a denial earlier, so this is just a defensive bound.
   *
   * Returns true if the message was queued; false if rejected by the
   * global cap. (Per-agent truncation still queues the new entry.)
   */
  #queueMessage(agent: string, context: string, threadId?: string, receipt?: SpawnQueueReceipt): boolean {
    return this.#admitQueuedMessage(agent, this.#makeQueuedMessage(context, threadId, receipt));
  }

  /** D3: report one dead entry. A sink failure never affects the queue. */
  #reportDropped(entry: QueuedSpawnMessage, cause: SpawnQueueDropCause): void {
    if (!entry.receipt) return;
    try { this.#config.onQueuedMessageDropped?.(entry.receipt, cause); } catch { /* @silent-fallback-ok — observability only */ }
  }

  /**
   * D3: drop expired entries on a quiet queue, so expiry fires without a later
   * arrival. Skips a latched queue, which keeps its existing hold, and a queue whose
   * entries are reserved by an in-flight launch.
   */
  #pruneExpiredQueues(): void {
    const now = this.#nowFn();
    const maxAge = SpawnRequestManager.QUEUE_MAX_AGE_MS;
    for (const [agent, queue] of [...this.#pendingMessages]) {
      if (this.#isDrainGiveUpLatched(agent) || this.#spawnInflightByAgent.has(agent)) continue;
      const valid = queue.filter((m) => now - m.receivedAt < maxAge);
      if (valid.length === queue.length) continue;
      for (const m of queue) {
        if (now - m.receivedAt >= maxAge) this.#reportDropped(m, 'expired');
      }
      if (valid.length === 0) {
        this.#pendingMessages.delete(agent);
        this.#truncated.delete(agent);
      } else {
        this.#pendingMessages.set(agent, valid);
      }
    }
  }

  /**
   * Construct queue metadata at message arrival rather than eventual
   * admission. In-flight payloads use this to retain their original TTL and
   * order if the launch fails after later messages have arrived.
   */
  #makeQueuedMessage(context: string, threadId?: string, receipt?: SpawnQueueReceipt): QueuedSpawnMessage {
    return {
      ...(receipt ? { receipt } : {}),
      context,
      threadId,
      receivedAt: this.#nowFn(),
      envelopeHash: computeEnvelopeHash({ context, threadId }),
      drainAttempts: 0,
      sequence: this.#nextQueueSequence++,
    };
  }

  /** Admit a fully stamped payload while preserving monotonic arrival order. */
  #admitQueuedMessage(agent: string, message: QueuedSpawnMessage): boolean {
    // §4.3 global cap: refuse new enqueues when total queued is at the
    // global limit. Computed before any local mutation.
    const maxGlobal = this.#config.maxGlobalQueued ?? DEFAULT_MAX_GLOBAL_QUEUED;
    let totalQueued = 0;
    for (const q of this.#pendingMessages.values()) totalQueued += q.length;
    if (totalQueued >= maxGlobal) {
      // A launch payload is stamped before its await and may be admitted only
      // after a later in-flight refusal has filled the final slot. Preserve the
      // bounded queue's chronological policy: an earlier reserved payload
      // displaces the globally newest later arrival; an actually newer payload
      // remains refused as before.
      let newest: { agent: string; entry: QueuedSpawnMessage } | undefined;
      for (const [queuedAgent, queued] of this.#pendingMessages) {
        // A give-up latch explicitly promises to hold its backlog until
        // re-arm. Global chronological displacement may only consider work
        // that is not protected by that promise.
        if (this.#isDrainGiveUpLatched(queuedAgent)) continue;
        for (const entry of queued) {
          if (!newest || entry.sequence > newest.entry.sequence) {
            newest = { agent: queuedAgent, entry };
          }
        }
      }
      if (newest && message.sequence < newest.entry.sequence) {
        const newestQueue = this.#pendingMessages.get(newest.agent);
        const newestIndex = newestQueue?.indexOf(newest.entry) ?? -1;
        if (newestQueue && newestIndex >= 0) {
          newestQueue.splice(newestIndex, 1);
          if (newestQueue.length === 0) {
            this.#pendingMessages.delete(newest.agent);
          }
          this.#truncated.add(newest.agent);
          totalQueued--;
          this.#reportDropped(newest.entry, 'evicted');
        }
      }
    }
    if (totalQueued >= maxGlobal) {
      // Mark the agent truncated before refusing. The preservation funnel does
      // not surface this internal boolean, so without the marker a global-cap
      // refusal would leave no trace. The per-agent cap below already sets it;
      // this makes the global cap match.
      this.#truncated.add(agent);
      return false;
    }

    let queue = this.#pendingMessages.get(agent);
    if (!queue) {
      queue = [];
      this.#pendingMessages.set(agent, queue);
    }

    const now = this.#nowFn();
    const maxAge = SpawnRequestManager.QUEUE_MAX_AGE_MS;
    const heldByGiveUpLatch = this.#isDrainGiveUpLatched(agent);
    queue.sort((a, b) => a.sequence - b.sequence);
    if (!heldByGiveUpLatch) {
      while (queue.length > 0 && now - queue[0].receivedAt > maxAge) {
        const dead = queue.shift() as QueuedSpawnMessage;
        this.#reportDropped(dead, 'expired');
      }
    }

    // §4.2 infra soft limiter + §4.3 truncation marker.
    // Per-agent cap (degraded if soft-limited). Drop oldest on overflow.
    const cap = this.effectiveMaxQueuedPerAgent(agent);
    if (cap <= 0) {
      // Defensive backstop for future cap sources; effective config currently
      // floors degraded admission at one.
      this.#truncated.add(agent);
      return false;
    }
    if (heldByGiveUpLatch && queue.length >= cap) {
      // Existing latched work is protected. Reject the new arrival instead
      // of silently evicting a payload the give-up marker says is held.
      this.#truncated.add(agent);
      return false;
    }
    let truncatedAny = false;
    while (queue.length >= cap) {
      const dead = queue.shift() as QueuedSpawnMessage;
      this.#reportDropped(dead, 'evicted');
      truncatedAny = true;
    }
    if (truncatedAny) this.#truncated.add(agent);

    queue.push(message);
    queue.sort((a, b) => a.sequence - b.sequence);
    return true;
  }

  /** §4.3: returns true if this agent's queue was truncated since last drain. */
  isTruncated(agent: string): boolean {
    return this.#truncated.has(agent);
  }

  /**
   * Snapshot the currently valid queue without removing it.
   *
   * The snapshot stays reserved while spawnSession is in flight. This prevents
   * another sender from consuming the temporarily freed global capacity and
   * preserves each entry's original TTL/order if launch fails.
   */
  #snapshotQueue(agent: string): QueuedSpawnMessage[] {
    const queue = this.#pendingMessages.get(agent);
    if (!queue || queue.length === 0) {
      this.#truncated.delete(agent); // empty queue can't claim "truncated"
      return [];
    }

    const now = this.#nowFn();
    const maxAge = SpawnRequestManager.QUEUE_MAX_AGE_MS;
    const valid = queue.filter(m => now - m.receivedAt < maxAge);
    for (const m of queue) {
      if (now - m.receivedAt >= maxAge) this.#reportDropped(m, 'expired');
    }
    if (valid.length === 0) {
      this.#pendingMessages.delete(agent);
      this.#truncated.delete(agent);
      return [];
    }
    if (valid.length !== queue.length) {
      this.#pendingMessages.set(agent, valid);
    }
    return [...valid];
  }

  /**
   * Commit exactly the queue entries included in a delivered prompt.
   *
   * Object identity is deliberate: entries appended while spawnSession awaited
   * may carry identical content/hash but represent separate inbound messages.
   */
  #commitQueueSnapshot(
    agent: string,
    delivered: QueuedSpawnMessage[],
    session: { sessionName: string | null; interactive: boolean },
  ): void {
    if (delivered.length === 0) return;
    // D5: every path that delivers queued messages comes through here. The watch
    // opens and the D2 journal row moves on, before anything else can observe it.
    for (const entry of delivered) {
      if (!entry.receipt) continue;
      try { this.#config.onQueuedMessageDelivered?.(entry.receipt, session); } catch { /* @silent-fallback-ok — observability only */ }
    }
    const queue = this.#pendingMessages.get(agent);
    if (!queue || queue.length === 0) return;
    const deliveredEntries = new Set(delivered);
    const remaining = queue.filter((entry) => !deliveredEntries.has(entry));
    if (remaining.length === 0) {
      this.#pendingMessages.delete(agent);
      this.#truncated.delete(agent);
      return;
    }
    this.#pendingMessages.set(agent, remaining);
  }

  /** Get count of queued messages for an agent (for monitoring) */
  getQueuedCount(agent: string): number {
    return this.#pendingMessages.get(agent)?.length ?? 0;
  }

  /** Generate a unique key for retry tracking */
  #getRetryKey(request: SpawnRequest): string {
    return `${request.requester.agent}:${request.target.agent}:${request.reason.slice(0, 50)}`;
  }

  /** Get current spawn state for monitoring */
  getStatus(): {
    cooldowns: Array<{ agent: string; remainingMs: number }>;
    pendingRetries: number;
    queuedMessages: Array<{ agent: string; count: number }>;
    penalties: Array<{ agent: string; untilMs: number; consecutiveFailures: number }>;
    drainGiveUps: Array<SpawnDrainRefusalSnapshot & { rearmRemainingMs: number }>;
  } {
    const cooldowns: Array<{ agent: string; remainingMs: number }> = [];
    for (const agent of this.#lastSpawnByAgent.keys()) {
      const remaining = this.cooldownRemainingMs(agent);
      if (remaining > 0) {
        cooldowns.push({ agent, remainingMs: remaining });
      }
    }

    const penalties: Array<{ agent: string; untilMs: number; consecutiveFailures: number }> = [];
    const now = this.#nowFn();
    for (const [agent, until] of this.#penaltyUntil) {
      if (until > now) {
        penalties.push({
          agent,
          untilMs: until - now,
          consecutiveFailures: this.#consecutiveSpawnFailures.get(agent) ?? 0,
        });
      }
    }

    const queuedMessages: Array<{ agent: string; count: number }> = [];
    for (const [agent, queue] of this.#pendingMessages) {
      if (queue.length > 0) {
        queuedMessages.push({ agent, count: queue.length });
      }
    }

    const drainGiveUps: Array<SpawnDrainRefusalSnapshot & { rearmRemainingMs: number }> = [];
    for (const [targetKey, latch] of this.#drainGiveUpLatches) {
      const agent = [...this.#pendingMessages.keys()].find(a => this.#drainTargetKey(a) === targetKey) ?? targetKey;
      const refusal = this.#drainRefusals.get(agent);
      drainGiveUps.push({
        agent,
        targetKey,
        refusalSignature: latch.refusalSignature,
        count: refusal?.count ?? 0,
        firstRefusedAt: refusal?.firstRefusedAt ?? latch.latchedAt,
        lastRefusedAt: latch.lastRefusedAt,
        latchedAt: latch.latchedAt,
        attentionId: latch.attentionId,
        attentionDelivered: latch.attentionDelivered,
        attentionAttempts: latch.attentionAttempts,
        lastAttentionAttemptAt: latch.lastAttentionAttemptAt,
        attentionError: latch.attentionError,
        rearmRemainingMs: Math.max(this.#drainGiveUpRearmCooldownMs() - (now - latch.lastRefusedAt), 0),
      });
    }

    return {
      cooldowns,
      pendingRetries: this.#pendingRetries.size,
      queuedMessages,
      penalties,
      drainGiveUps,
    };
  }

  // ── §4.2 Drain loop ─────────────────────────────────────────

  /**
   * Compute the drain-tick interval from the configured cooldown (§4.2).
   *
   * Formula: `max(min(cooldownMs / 4, 5000), 1000)`. Floor at 1 s prevents
   * a tiny cooldown from producing a hot loop; ceiling at 5 s preserves
   * responsiveness under long cooldowns.
   */
  getDrainTickMs(): number {
    const cooldownMs = this.#config.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    const tick = Math.min(Math.floor(cooldownMs / 4), DRAIN_TICK_CEILING_MS);
    return Math.max(tick, DRAIN_TICK_FLOOR_MS);
  }

  /**
   * Start the shared drain tick. Idempotent — safe to call twice; a second
   * call is a no-op. The tick runs on a real `setInterval` so consumers
   * can use vitest fake timers for test determinism.
   */
  start(): void {
    if (this.#drainTimer !== null) return;
    const intervalMs = this.getDrainTickMs();
    this.#drainTimer = setInterval(() => {
      // Fire-and-forget tick; any rejection is swallowed (logged inside tick).
      void this.runTick();
    }, intervalMs);
    // Node-only: `unref` so the timer doesn't keep the event loop alive.
    // Defensive type check because some runtimes don't expose unref.
    const maybeUnref = (this.#drainTimer as unknown as { unref?: () => void }).unref;
    if (typeof maybeUnref === 'function') {
      maybeUnref.call(this.#drainTimer);
    }
  }

  /**
   * Stop the drain tick and clear deficit/attempt state. Idempotent.
   * Use this OR `reset()` between tests — `reset()` also clears cooldown.
   */
  dispose(): void {
    if (this.#drainTimer !== null) {
      clearInterval(this.#drainTimer);
      this.#drainTimer = null;
    }
    this.#drrDeficit.clear();
    this.#drainAttempts.clear();
    this.#tickInflight = false;
  }

  /**
   * Run a single drain tick. Exposed for tests + for consumers who want
   * to drive ticks manually (e.g., drive-by-event rather than by timer).
   *
   * Behavior:
   * 1. O(1) early return if no agents have queued messages.
   * 2. Collect ready agents: those with `cooldownRemainingMs <= tickGraceMs`
   *    AND queued messages present.
   * 3. Add DRR quantum to each ready agent's deficit (with age boost for
   *    agents whose oldest queued message has been drain-attempted > 1 time).
   * 4. Select up to `maxDrainsPerTick` agents ordered by descending deficit;
   *    decrement deficit by cost for each selected agent.
   * 5. Fire `onDrainReady` for selected agents concurrently via allSettled.
   *
   * Returns the count of drain callbacks invoked this tick (useful for tests).
   */
  async runTick(): Promise<number> {
    if (this.#tickInflight) return 0;
    if (this.#pendingMessages.size === 0) return 0;
    this.#pruneExpiredQueues();
    const onDrainReady = this.#config.onDrainReady;
    if (!onDrainReady) return 0;

    this.#tickInflight = true;
    try {
      const tickGraceMs = this.getDrainTickMs();
      const readyAgents: string[] = [];
      for (const [agent, queue] of this.#pendingMessages) {
        if (queue.length === 0) continue;
        if (this.#isDrainGiveUpLatched(agent)) {
          await this.#maybeRetryDrainGiveUpAttention(agent);
          await this.#maybeRearmDrainGiveUp(agent);
          if (this.#isDrainGiveUpLatched(agent)) continue;
        }
        if (this.cooldownRemainingMs(agent) <= tickGraceMs) {
          readyAgents.push(agent);
        }
      }
      if (readyAgents.length === 0) return 0;

      // DRR: add quantum (with age boost) to each ready agent's deficit.
      for (const agent of readyAgents) {
        const attempts = this.#drainAttempts.get(agent) ?? 0;
        const quantum = attempts > 1 ? DRR_QUANTUM * DRR_AGE_BOOST_MULTIPLIER : DRR_QUANTUM;
        this.#drrDeficit.set(agent, (this.#drrDeficit.get(agent) ?? 0) + quantum);
      }

      // Select drainees: highest deficit first, stable by insertion order.
      // At most one drain per agent per tick, capped at maxDrainsPerTick.
      const max = this.#config.maxDrainsPerTick ?? DRAIN_MAX_PER_TICK_DEFAULT;
      // bounded-input-reviewed: caps an ARRAY of agents drained per tick (scheduling), not text a judgment reads.
      const selected = [...readyAgents]
        .sort((a, b) => (this.#drrDeficit.get(b) ?? 0) - (this.#drrDeficit.get(a) ?? 0))
        .slice(0, max)
        .filter(a => (this.#drrDeficit.get(a) ?? 0) >= DRR_COST);

      for (const agent of selected) {
        this.#drrDeficit.set(agent, (this.#drrDeficit.get(agent) ?? 0) - DRR_COST);
        this.#drainAttempts.set(agent, (this.#drainAttempts.get(agent) ?? 0) + 1);
      }

      // Garbage-collect deficit for agents no longer ready AND at zero.
      for (const agent of this.#drrDeficit.keys()) {
        if (!readyAgents.includes(agent) && (this.#drrDeficit.get(agent) ?? 0) <= 0) {
          this.#drrDeficit.delete(agent);
          this.#drainAttempts.delete(agent);
        }
      }

      // Fire callbacks concurrently; one callback failure does not abort the batch.
      const results = await Promise.allSettled(
        selected.map(async agent => {
          const result = await onDrainReady(agent);
          if (this.#isDeniedDrainResult(result)) {
            await this.#recordDrainRefusal(agent, result.reason);
            return;
          }
          // Successful drain → reset attempt/refusal counters so next tick
          // doesn't apply age-boost or inherit a stale denial streak.
          this.#drainAttempts.delete(agent);
          this.#clearDrainRefusal(agent);
          this.#clearEarlyRearmEpisode(agent);
          await this.#maybeRearmDrainGiveUp(agent);
        }),
      );
      // Log but don't throw on individual callback failures.
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        if (r.status === 'rejected') {
          console.warn(`[SpawnRequestManager] drain callback failed for agent ${selected[i]}: ${String(r.reason)}`);
        }
      }
      return selected.length;
    } finally {
      this.#tickInflight = false;
    }
  }

  /** Test seam: snapshot of DRR deficit state. */
  getDrrDeficitSnapshotForTests(): ReadonlyMap<string, number> {
    return new Map(this.#drrDeficit);
  }

  /**
   * §4.4 commit 3: runtime-tunable subset of the config. Exposed for the
   * GET endpoint that lets operators inspect current values without exposing
   * sensitive callbacks (`spawnSession`, `getActiveSessions`, etc.).
   */
  getRuntimeConfig(): {
    cooldownMs: number;
    maxDrainsPerTick: number;
    maxEnvelopeBytes: number;
    maxGlobalQueued: number;
    degradedMaxQueuedPerAgent: number;
    drainRefusalGiveUpThreshold: number;
    drainGiveUpRearmCooldownMs: number;
    drainTickMs: number;
  } {
    return {
      cooldownMs: this.#config.cooldownMs ?? DEFAULT_COOLDOWN_MS,
      maxDrainsPerTick: this.#config.maxDrainsPerTick ?? DRAIN_MAX_PER_TICK_DEFAULT,
      maxEnvelopeBytes: this.#config.maxEnvelopeBytes ?? DEFAULT_MAX_ENVELOPE_BYTES,
      maxGlobalQueued: this.#config.maxGlobalQueued ?? DEFAULT_MAX_GLOBAL_QUEUED,
      degradedMaxQueuedPerAgent: Math.max(
        1,
        this.#config.degradedMaxQueuedPerAgent ?? DEGRADED_MAX_QUEUED_PER_AGENT_DEFAULT,
      ),
      drainRefusalGiveUpThreshold: this.#drainGiveUpThreshold(),
      drainGiveUpRearmCooldownMs: this.#drainGiveUpRearmCooldownMs(),
      drainTickMs: this.getDrainTickMs(),
    };
  }

  /**
   * §4.4 commit 3: update the runtime-tunable subset of the config in place.
   *
   * Changing `cooldownMs` updates the gate logic immediately, but the drain
   * tick interval is fixed at `start()`. To pick up a new tick interval,
   * callers should `dispose()` then `start()`. Returns true if the timer
   * needs to be restarted to pick up tick-interval changes.
   *
   * Validation: each field is rejected if not a positive finite number (or
   * if it would result in nonsensical state). The whole patch is atomic —
   * any invalid field rejects the entire update.
   */
  updateConfig(patch: {
    cooldownMs?: number;
    maxDrainsPerTick?: number;
    maxEnvelopeBytes?: number;
    maxGlobalQueued?: number;
    degradedMaxQueuedPerAgent?: number;
    drainRefusalGiveUpThreshold?: number;
    drainGiveUpRearmCooldownMs?: number;
  }): { applied: true; tickIntervalChanged: boolean } | { applied: false; reason: string } {
    const validators: Array<[keyof typeof patch, (v: number) => boolean]> = [
      ['cooldownMs', v => v >= 0 && Number.isFinite(v)],
      ['maxDrainsPerTick', v => v >= 1 && Number.isFinite(v) && Number.isInteger(v)],
      ['maxEnvelopeBytes', v => v >= 1 && Number.isFinite(v) && Number.isInteger(v)],
      ['maxGlobalQueued', v => v >= 0 && Number.isFinite(v) && Number.isInteger(v)],
      ['degradedMaxQueuedPerAgent', v => v >= 1 && Number.isFinite(v) && Number.isInteger(v)],
      ['drainRefusalGiveUpThreshold', v => v >= 1 && Number.isFinite(v) && Number.isInteger(v)],
      ['drainGiveUpRearmCooldownMs', v => v >= 0 && Number.isFinite(v) && Number.isInteger(v)],
    ];
    for (const [k, ok] of validators) {
      const v = patch[k];
      if (v !== undefined && !ok(v)) {
        return { applied: false, reason: `Invalid value for ${String(k)}: ${v}` };
      }
    }
    const oldTickMs = this.getDrainTickMs();
    // Mutate in place. `#config` is readonly as a binding; the object's
    // fields aren't individually readonly, so this is safe.
    if (patch.cooldownMs !== undefined) this.#config.cooldownMs = patch.cooldownMs;
    if (patch.maxDrainsPerTick !== undefined) this.#config.maxDrainsPerTick = patch.maxDrainsPerTick;
    if (patch.maxEnvelopeBytes !== undefined) this.#config.maxEnvelopeBytes = patch.maxEnvelopeBytes;
    if (patch.maxGlobalQueued !== undefined) this.#config.maxGlobalQueued = patch.maxGlobalQueued;
    if (patch.degradedMaxQueuedPerAgent !== undefined) {
      this.#config.degradedMaxQueuedPerAgent = patch.degradedMaxQueuedPerAgent;
    }
    if (patch.drainRefusalGiveUpThreshold !== undefined) {
      this.#config.drainRefusalGiveUpThreshold = patch.drainRefusalGiveUpThreshold;
    }
    if (patch.drainGiveUpRearmCooldownMs !== undefined) {
      this.#config.drainGiveUpRearmCooldownMs = patch.drainGiveUpRearmCooldownMs;
    }
    const newTickMs = this.getDrainTickMs();
    return { applied: true, tickIntervalChanged: oldTickMs !== newTickMs };
  }

  /** Clear all state (for testing) */
  reset(): void {
    this.#lastSpawnByAgent.clear();
    this.#pendingRetries.clear();
    this.#pendingMessages.clear();
    this.#penaltyUntil.clear();
    this.#consecutiveSpawnFailures.clear();
    this.#drrDeficit.clear();
    this.#drainAttempts.clear();
    this.#drainRefusals.clear();
    this.#drainGiveUpLatches.clear();
    this.#earlyRearmEpisodes.clear();
    this.#infraFailureWindow.clear();
    this.#truncated.clear();
    this.#spawnInflightByAgent.clear();
    this.#nextQueueSequence = 0;
  }
}
