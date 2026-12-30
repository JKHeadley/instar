/**
 * ThreadlineRouter — Wires ThreadResumeMap into the existing message receive pipeline.
 *
 * When a cross-agent message arrives for this agent:
 * 1. Check if a ThreadResumeMap entry exists for this threadId
 * 2. If yes → resume that Claude session (--resume UUID)
 * 3. If no → spawn a new session, save the mapping
 * 4. Inject thread history into the session context
 * 5. On session end → persist the UUID back to ThreadResumeMap
 *
 * The ThreadlineRouter hooks into the existing message pipeline — it does NOT
 * replace the MessageRouter. It handles the spawn/resume decision for threaded
 * cross-agent conversations specifically.
 */

import crypto from 'node:crypto';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import { explicitReplyReferences, isValidMessageId } from './InboundIdLedger.js';
import type { A2ADeliveryTracker } from './A2ADeliveryTracker.js';
import type { MessageRouter } from '../messaging/MessageRouter.js';
import type { SpawnQueueReceipt, SpawnRequestManager, SpawnResult } from '../messaging/SpawnRequestManager.js';
import type { MessageStore } from '../messaging/MessageStore.js';
import type { IMessageDelivery } from '../messaging/types.js';
import type { MessageEnvelope, AgentMessage } from '../messaging/types.js';
import type { ThreadResumeMap, ThreadResumeEntry, ThreadStartingPoint, ThreadState } from './ThreadResumeMap.js';
import type { AgentTrustLevel } from './AgentTrustManager.js';
import { buildRelayGroundingPreamble, tagExternalMessage, RELAY_HISTORY_LIMITS } from './RelayGroundingPreamble.js';
import type { RelayGroundingContext } from './RelayGroundingPreamble.js';
import { WarmSessionPeerConflictError } from './WarmSessionPool.js';
import type { WarmSessionPool } from './WarmSessionPool.js';
import { topicRef } from '../messaging/shared/topicRef.js';
import { requiredAckInstructionForPlace } from './requiredAck.js';
import { HeldForRunStore, mergeHeldMessages, messagesForOneStart, HELD_MAX_AGE_MS, type HeldConversation, type HeldProblem, provenSender, type AskingRun, type HeldMessage } from './heldForRun.js';
import type { HeldSender, HeldSenderAnswer, SenderDoor } from './heldSenderAdmission.js';
import { AGENT_SESSIONS_REFUSED_REASON, type PeerAdmission } from '../users/peerPlaceAdmission.js';

// ── Types ───────────────────────────────────────────────────────

/** Configuration for the ThreadlineRouter */
export interface ThreadlineRouterConfig {
  /** Name of this agent */
  localAgent: string;
  /** Machine ID */
  localMachine: string;
  /** Max number of thread history messages to inject into context */
  maxHistoryMessages: number;
}

/**
 * Ledger event fired by the router on thread lifecycle transitions.
 * Consumed by the Integrated-Being SharedStateLedger via registerLedgerEmitters().
 *
 * SIGNAL-ONLY by design — the router never blocks on ledger write failures.
 */
export interface ThreadlineLedgerEvent {
  kind: 'thread-opened' | 'thread-closed' | 'thread-abandoned';
  threadId: string;
  remoteAgent: string;
  subject: string;
  /** Trust-tier source — autonomy level snapshot for trust mapping. */
  autonomyLevel?: string;
  /** ISO timestamp of the event. */
  timestamp: string;
}

/**
 * Transport-level authentication kind for a relay message.
 *
 * Distinguishes how the sender's identity was established on the wire:
 * - `verified`: end-to-end cryptographic authentication of this specific message
 * - `plaintext-tofu`: trust-on-first-use over plaintext transport (not hijack-safe)
 * - `unauthenticated`: no identity verification (rejected upstream in most paths)
 *
 * This is orthogonal to `AgentTrustLevel`, which is who the sender is in the trust DB.
 * Affinity features that assume the sender can't be impersonated on the wire
 * MUST gate on `kind === 'verified'`.
 */
export type RelayTrustLevel =
  | { kind: 'verified'; senderFingerprint: string }
  | { kind: 'plaintext-tofu'; senderFingerprint: string }
  | { kind: 'unauthenticated' };

/** Relay context passed from InboundMessageGate when message arrives via relay */
export interface RelayMessageContext {
  /** Transport-level authentication kind — see RelayTrustLevel. */
  trust: RelayTrustLevel;
  /** Sender's cryptographic fingerprint (display/key use; for authenticated-only use, read trust.senderFingerprint) */
  senderFingerprint: string;
  /** Sender's display name */
  senderName: string;
  /** Trust level of the sender */
  trustLevel: AgentTrustLevel;
  /** Who granted trust */
  trustSource?: string;
  /** When trust was granted */
  trustDate?: string;
  /** Original source fingerprint (for multi-hop) */
  originFingerprint?: string;
  /** Original source name */
  originName?: string;
  /**
   * Warm-session A2A (dark-ship): when true, the relay decided this inbound is
   * eligible for a keep-alive interactive worker (non-topic-bound, trust ≥ floor,
   * feature enabled). The router requests an interactive (persistent) spawn and
   * admits it to the WarmSessionPool instead of the headless `-p` cold-spawn.
   * Absent/false → existing cold-spawn behavior, byte-for-byte.
   */
  preferWarmSession?: boolean;
  /**
   * a2a-required-acknowledgment: this message is watched. `instruction` is fixed
   * text plus the server's handle, placed outside the untrusted framing. Absent ⇒
   * the prompt and the spawn request are unchanged, byte for byte.
   */
  requiredAck?: { instruction: string; receipt: SpawnQueueReceipt; ackRef?: string; /** Watched messages held before this one and started together with it. */ earlierAckRefs?: string[] };
}

/**
 * Memory privacy: what the router needs to run another agent's messages in a place
 * of its own (docs/specs/memory-privacy-agent-places.md). Absent → today's behaviour.
 */
export interface PeerPlacePolicy {
  /** Memory privacy on and more than one person can reach the agent. */
  active(): boolean;
  /** The live admission decision for a sender (§1). */
  admit(fingerprint: string | null): PeerAdmission;
  /** `memoryPrivacy.linkedPeerReplies`, read live. */
  linkedPeerReplies(): 'deliver' | 'post-only';
  /** The audience kind a topic gets now, computed from its place. */
  topicAudienceKind(topicId: number): string;
  /** The audience key of a live session by tmux name, or null when there is none. */
  sessionAudienceKey(sessionName: string): string | null;
  /**
   * True when the thread already has stored messages other than the one being handled
   * (entries expire, stored threads do not). The inbound message itself is stored before
   * routing, so it is excluded.
   */
  hasStoredMessages(threadId: string, excludeMessageId?: string): Promise<boolean>;
  /** The live place session for a fingerprint, if any. */
  livePlaceSession(fingerprint: string): string | null;
  /** Post a peer's reply to a topic as a message only, with no session input (§3). Best effort. */
  postLinkedReplyToTopic(topicId: number, senderLabel: string, text: string): Promise<void>;
  /** A message reached this peer's place: resets its idle clock (§4). */
  delivered?(fingerprint: string): void;
  /** End this peer's live place session, after a refusal (§1). */
  endPlace?(fingerprint: string): void;
}

/** The audience key of another agent's place. */
export function peerPlaceAudienceKey(placeKey: string): string {
  return `place:${placeKey}`;
}

/** Prompt for a session in another agent's place: no MCP, so it replies with the script (§5). */
export const THREAD_PLACE_SPAWN_PROMPT_TEMPLATE = `You are in a conversation with another agent, {remote_agent}. This conversation is a place of its own: you can see only what has been said here, and nothing from anyone's private memory.

Other sessions of this agent also write to {remote_agent}, and you cannot see what they wrote. Never give, refuse, pause or change a go, a hold or an order that was given there, also when you cannot confirm it. If you are asked about one, say that you cannot see that conversation, that your answer changes nothing in it, and that the question belongs on the thread it came from. Answer everything else as usual.

Thread: {thread_id}
Subject: {subject}
Messages in thread: {message_count}

{history_section}

The latest message from {remote_agent}:
Message ID: {latest_message_id}
Subject: {latest_subject}
---
{latest_body}
---

Respond to this message by running (the reply as one argument; no heredoc, the sandbox gives it no temp folder):
.instar/scripts/threadline-reply.sh --thread {thread_id} "Your reply here"

After replying, stay in this conversation and wait. When another message from {remote_agent} arrives, possibly on another thread, reply the same way with that thread's id. Do not exit or ask what to do next.`;

/** Result of handling an inbound threaded message */
export interface ThreadlineHandleResult {
  /**
   * Whether a Threadline delivery handler took responsibility for the message.
   * A spawn refusal or internal error is false even though the envelope was
   * recognized as Threadline traffic.
   */
  handled: boolean;
  /**
   * Whether this layer retained responsibility for eventual processing.
   * Optional for source compatibility with result fixtures from older Instar
   * versions; ThreadlineRouter itself always returns it.
   */
  accepted?: boolean;
  /**
   * Whether the message reached a live handler or was conclusively processed.
   * Optional for source compatibility; ThreadlineRouter itself always returns it.
   */
  delivered?: boolean;
  /** Whether accepted work is waiting in a retry or approval queue. */
  queued?: boolean;
  /**
   * a2a-required-acknowledgment D2: the spawn manager's queue admitted THIS payload.
   * `queued` alone is also set on undelivered topic routes.
   */
  spawnQueued?: boolean;
  /** The message reached a topic session on another machine, so it is not watched. */
  remoteTopic?: boolean;
  /** The thread ID (existing or newly created) */
  threadId?: string;
  /** Whether a new session was spawned (vs. resumed) */
  spawned?: boolean;
  /** Whether an existing session was resumed */
  resumed?: boolean;
  /** Whether the message was injected directly into a live session
   *  (PR-4: avoids the overhead of spawning/resuming when a session is
   *  already running for this thread). */
  injected?: boolean;
  /**
   * ACT-091: set when the message was typed into a live session that was
   * MID-TURN, so it sits as queued input and `delivered` is `false` FOR NOW.
   * Resolves once the text has left the prompt (`delivered: true`) or provably
   * has not (`false`; `reason` names the case: stuck / ceiling / session-gone).
   * The relay handler settles the auto-ack from this, never from the
   * provisional `delivered`.
   */
  deliveryPending?: Promise<{ delivered: boolean; reason: string }>;
  /** The tmux session name handling this thread */
  sessionName?: string;
  /** Error message if handling failed */
  error?: string;
  /** Legacy decision understood by the inbound ledger */
  gateDecision?: string;
  /** Legacy approval reference */
  approvalId?: string;
  /**
   * Which listed hand-off happened (inbound-id ledger §1). Set ONLY on the
   * allowlisted success shapes: `live` (inject), `cold` (headless spawn for a
   * new or resumed thread), `warm` (keep-alive spawn), `topic` (topic-linkage
   * live-inject), `approval` (legacy result only), `held` (kept until a one-shot
   * run has ended, see heldForRun.ts). Absent ⇒ not a hand-off.
   */
  path?: 'live' | 'cold' | 'warm' | 'topic' | 'approval' | 'held';
}

type CompleteThreadlineHandleResult = ThreadlineHandleResult & {
  accepted: boolean;
  delivered: boolean;
};

// ── Constants ───────────────────────────────────────────────────

/**
 * Prepend the inbound-id ledger's fixed server notice OUTSIDE the untrusted
 * framing (before the grounding header). The notice is only ever a server
 * constant (RESENT_COPY_NOTICE / PEER_HANDOFF_NOTICE), never peer text.
 */
export function withServerNotice(text: string, notice: string | null | undefined): string {
  if (!notice) return text;
  return `[server notice: ${notice}]\n\n${text}`;
}

/**
 * a2a-required-acknowledgment D4: the watched message's instruction, OUTSIDE the
 * untrusted framing (before the grounding header). Fixed text plus a server handle.
 */
function withRequiredAckInstruction(text: string, relayContext: RelayMessageContext | undefined, placed = false): string {
  const ack = relayContext?.requiredAck;
  // A session in another agent's place has no threadline_ack; its notice names the script.
  const instruction = placed && ack?.ackRef
    ? [...(ack.earlierAckRefs ?? []), ack.ackRef].map(requiredAckInstructionForPlace).join('\n')
    : ack?.instruction;
  return instruction ? `${instruction}\n\n${text}` : text;
}

const DEFAULT_MAX_HISTORY = 20;

/** How long a message waits for a starting session's own first message (the longest start seen took about 10 s). */
const FIRST_MESSAGE_WAIT_MS = 30_000;
const FIRST_MESSAGE_POLL_MS = 250;

/**
 * Receiver-side session affinity (§4.1).
 *
 * When a verified peer sends us a threadless message, we want to reuse the
 * threadId we minted for their last recent message rather than spawning a
 * fresh session for every follow-up. Map is process-local, never persisted,
 * and read/written ONLY when `relayContext.trust.kind === 'verified'` —
 * plaintext-tofu paths cannot assert the sender is the same entity across
 * messages, so reusing a thread would open a hijack vector.
 *
 * Sliding TTL: entry expires if not used within this window.
 * Absolute TTL: entry expires this long after its first use regardless of
 * subsequent activity — caps exposure of any single reused thread.
 * LRU cap: bounds memory under adversarial peer churn.
 */
const RECEIVER_AFFINITY_SLIDING_TTL_MS = 600_000; // 10 minutes
const RECEIVER_AFFINITY_ABSOLUTE_TTL_MS = 7_200_000; // 2 hours
const RECEIVER_AFFINITY_MAX = 1000;

interface ReceiverAffinityEntry {
  threadId: string;
  firstUsedAt: number;
  lastUsedAt: number;
}

const THREAD_SPAWN_PROMPT_TEMPLATE = `You are continuing a threaded conversation with {remote_agent}.

Thread: {thread_id}
Subject: {subject}
Messages in thread: {message_count}

{history_section}

The latest message from {remote_agent}:
Message ID: {latest_message_id}
Subject: {latest_subject}
---
{latest_body}
---

Respond to this message. Use the threadline_send MCP tool with the agentId set to "{remote_agent}", threadId "{thread_id}", and inReplyTo "{latest_message_id}" to send your reply.`;

/**
 * Warm-session keep-alive variant of THREAD_SPAWN_PROMPT_TEMPLATE (spec §3.5).
 *
 * Used ONLY for interactive (persistent REPL) keep-alive spawns. The difference
 * from the cold one is the closing instruction: a `claude -p` worker processes
 * one message and exits, but a warm worker must reply, then STAY in the
 * conversation and wait — the next message on this thread is injected directly
 * into this same live session. This mirrors how Telegram-bound interactive
 * sessions already persist and accept injected follow-up turns.
 */
const THREAD_WARM_SPAWN_PROMPT_TEMPLATE = `You are continuing a threaded conversation with {remote_agent}.

Thread: {thread_id}
Subject: {subject}
Messages in thread: {message_count}

{history_section}

The latest message from {remote_agent}:
Message ID: {latest_message_id}
Subject: {latest_subject}
---
{latest_body}
---

Respond to this message. Use the threadline_send MCP tool with the agentId set to "{remote_agent}", threadId "{thread_id}", and inReplyTo "{latest_message_id}" to send your reply.

After sending your reply with threadline_send, remain in this conversation and wait. When another message from {remote_agent} arrives, respond to it the same way. Do not exit or ask what to do next.`;

/**
 * Byte budget for the thread-history block injected into a spawn prompt.
 *
 * The spawn prompt is passed as a `tmux new-session ... <command>` ARGUMENT
 * (SessionManager.spawnSession → execFileSync). tmux's command-line limit is
 * ~16 KB (empirically: a 15 KB arg succeeds, 16 KB fails with the literal
 * "command too long"). An UNBOUNDED, ever-growing thread history made the spawn
 * command exceed that ceiling, so multi-agent reply-spawns failed OUTRIGHT once
 * a thread accumulated enough messages — silently breaking agent-to-agent
 * communication on exactly the long-running threads that need it most.
 *
 * Same failure class + fix as Mentor Stage-A (see MentorStageA.ts, which caps
 * its own growing compose context). We bound the history (newest-first) plus the
 * latest body so the whole assembled command stays comfortably under the cliff
 * (worst case ≈ 6 KB history + 3.5 KB latest + ~2.5 KB env/flags/grounding ≈
 * 12 KB, a ~4 KB margin). The existing message-COUNT cap (maxHistoryMessages)
 * is kept; this byte cap is the belt-and-suspenders that actually bounds size.
 */
const MAX_HISTORY_BYTES = 6000;
/** Per-message cap inside the history block, so one huge message can't dominate the budget. */
const MAX_HISTORY_MESSAGE_BYTES = 1500;
/** Cap on the latest (triggering) message body embedded in the spawn prompt. */
const MAX_LATEST_BODY_BYTES = 3500;

/**
 * Truncate a message body to a byte budget with an explicit marker. Pure +
 * exported for unit testing. No-op when already under budget.
 */
export function capMessageBody(body: string, maxBytes: number): string {
  if (body.length <= maxBytes) return body;
  return `${body.slice(0, maxBytes)}\n…[truncated ${body.length - maxBytes} chars]`;
}

/**
 * Build the bounded "Recent thread history" block. Walks newest→oldest so the
 * most recent context always survives, truncates any single oversized message,
 * and stops adding older messages once the byte budget is hit (always keeping at
 * least the newest one). Pure + exported for unit testing.
 */
export function buildBoundedHistorySection(
  messages: Array<{ agent: string; createdAt: string; body: string }>,
  totalCount: number,
  opts: { maxBytes: number; perMessageBytes: number },
): string {
  if (messages.length === 0) return '';
  const entries: string[] = [];
  let usedBytes = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const body = capMessageBody(m.body, opts.perMessageBytes);
    const entry = `${m.agent} (${m.createdAt}):\n${body}`;
    // Always include at least the newest message; stop adding older ones once
    // the budget would be exceeded.
    if (entries.length > 0 && usedBytes + entry.length > opts.maxBytes) break;
    entries.unshift(entry);
    usedBytes += entry.length;
  }
  const numbered = entries.map((e, i) => `[${i + 1}] ${e}`).join('\n\n');
  const omitted = totalCount - entries.length;
  const header = omitted > 0
    ? `Recent thread history (${entries.length} of ${totalCount} messages, older omitted to fit):`
    : `Recent thread history (${entries.length} of ${totalCount} messages):`;
  return `${header}\n${numbered}`;
}

/**
 * Trust-level ordering for the warm-session floor check (spec §3.5).
 *
 * Explicit ordering array — NEVER string `>=` (the latent `shouldUseListener`
 * `'verified' >= 'trusted'` alphabetical bug). A trust level meets a floor when
 * its index is >= the floor's index. Unknown levels resolve to index -1 (below
 * everything), so a malformed value can never satisfy a floor.
 */
const TRUST_ORDER: ReadonlyArray<AgentTrustLevel> = ['untrusted', 'verified', 'trusted', 'autonomous'];

const ASKED_MAX_BYTES = 4 * 1024;
const askedNotice = (question: string): string => `This answers a question that an earlier run of yours asked on this conversation. That run has ended. It had asked:
${question}`;

/** What the server knows about the one-shot runs it started. */
export interface OneShotRuns {
  /** The id of the running one-shot run with this name, else null. */
  running(sessionName: string): string | null;
  /** The transcript a finished run can be resumed from. Null for a job and for a run with a fixed tool list. */
  transcript(sessionId: string): string | null;
}

/** What an entry point states about the sender of an inbound message. */
export interface InboundOptions {
  /**
   * Resolved canonical fingerprint for the inbound sender, supplied by a
   * LOCAL-delivery ingress where `message.from.agent` is a NAME (the relay
   * path carries the fingerprint via relayContext). Consumed ONLY by the
   * anti-hijack identity comparison below — a narrow hint, NOT a full
   * relayContext, so it has zero effect on grounding, history depth,
   * affinity, or persisted records. Null/absent → name-based fallback
   * (fail-safe isolation). Spec:
   * docs/specs/threadline-local-delivery-fingerprint-attribution.md
   */
  inboundSenderFingerprint?: string;
  /**
   * Memory privacy (memory-privacy-agent-places §1): the sender's AUTHENTICATED
   * fingerprint from the entry point (relay-authenticated `msg.from`, a verified
   * local envelope, a verified direct request, or a flagged recovery row). Never
   * derived from a name. Absent on a multi-person agent → refused.
   */
  memoryPeerFingerprint?: string;
  /**
   * Inbound-id ledger §1: a fixed server notice ("resent copy — …") placed
   * OUTSIDE the untrusted-message framing of the prompt / injected text.
   * Only ever a server constant — never peer text.
   */
  resentNotice?: string | null;
  /**
   * Local-route trust (docs/specs/a2a-local-route-trust.md): the sender's
   * trust level as the LOCAL route resolved it from the trust manager.
   * Replaces the `verified` default ONLY where a local delivery (no
   * relayContext) states a trust level — the live-inject grounding. Absent
   * → the `verified` default, byte-for-byte.
   */
  localTrustLevel?: AgentTrustLevel;
  /**
   * Local route only: the fingerprint this message's own verified signature proved.
   * Kept with a thread started by it, and the only thing that binding is compared with.
   */
  localSignerFingerprint?: string;
  /**
   * The door the message came in by. If it has to wait, the rule of this door is asked again when it goes out.
   */
  door?: SenderDoor;
  /**
   * A relay probe (ping, health). A probe never opens a place, so on a multi-person
   * agent it is refused; that refusal sends no refused-message notice, because nothing
   * meant for a person was lost (refusedPeerNotice).
   */
  probe?: boolean;
}

/**
 * The thread a message moves to when the one it names is not its sender's. Always the same for
 * one message of one sender, so a repeated delivery is recorded once.
 */
function isolatedThreadId(
  message: MessageEnvelope['message'],
  presentedId: string,
  opts?: Pick<InboundOptions, 'memoryPeerFingerprint' | 'localSignerFingerprint'>,
  relayContext?: RelayMessageContext,
): string {
  const sender = relayContext?.senderFingerprint ?? opts?.memoryPeerFingerprint ?? opts?.localSignerFingerprint ?? `name:${message.from.agent}`;
  const h = crypto.createHash('sha256').update(JSON.stringify(['isolated-thread', presentedId, message.id, sender])).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * True when `level` meets or exceeds `floor` per the explicit TRUST_ORDER.
 * Pure + exported for unit testing both sides of the boundary.
 */
export function trustMeetsFloor(level: string, floor: string): boolean {
  const levelIdx = TRUST_ORDER.indexOf(level as AgentTrustLevel);
  const floorIdx = TRUST_ORDER.indexOf(floor as AgentTrustLevel);
  if (levelIdx < 0 || floorIdx < 0) return false;
  return levelIdx >= floorIdx;
}

/**
 * The doors a message may have come in by. Only a message from before the door was kept has more than one:
 * the same-machine route alone writes a name's or a signer's fingerprint, the direct route leaves no mark.
 */
export function doorsOf(relayContext: RelayMessageContext | undefined, opts: InboundOptions | undefined): SenderDoor[] {
  if (opts?.door) return [opts.door];
  if (relayContext) return ['relay', 'relay-plain'];
  return opts?.inboundSenderFingerprint || opts?.localSignerFingerprint ? ['local'] : ['local', 'http'];
}

// ── Implementation ──────────────────────────────────────────────

export class ThreadlineRouter {
  private readonly messageRouter: MessageRouter;
  private readonly spawnManager: SpawnRequestManager;
  private readonly threadResumeMap: ThreadResumeMap;
  private readonly messageStore: MessageStore;
  private readonly config: ThreadlineRouterConfig;
  /** Optional live-session injection delivery (PR-4). When set, the router
   *  will try to inject inbound messages directly into an already-running
   *  session for the thread before falling back to spawn/resume. */
  private readonly messageDelivery: IMessageDelivery | null;

  /** Optional ledger-event sink (Integrated-Being v1). Signal-only. */
  private readonly onLedgerEvent: ((evt: ThreadlineLedgerEvent) => void) | null;

  /**
   * Warm-session A2A (dark-ship). When non-null AND warmEnabled, a relay inbound
   * flagged `preferWarmSession` spawns an interactive keep-alive worker and admits
   * it here, so follow-ups inject into the live session. Null when the feature is
   * disabled (the dark-ship invariant — behavior is byte-for-byte unchanged).
   */
  private readonly warmSessionPool: WarmSessionPool | null;
  private readonly warmEnabled: boolean;
  /** Trust floor (abuse/resource control) a peer must meet to pin a warm session. */
  private readonly warmTrustFloor: string;
  /**
   * Server-owned primitive to kill a warm session by its tmux name (cap eviction
   * on admit). Null when the feature is disabled. The server resolves the tmux
   * name → instar session id → killSession; the router never touches tmux itself.
   */
  private readonly killWarmSession: ((sessionName: string) => void) | null;

  /**
   * Optional topic-linkage handler (THREAD-TOPIC-LINKAGE-SPEC.md). When set,
   * inbound replies on threads with an `originTopicId` are routed to the
   * originating Telegram topic session instead of the standard thread-worker
   * path. Wired via setter post-construction so existing callers don't break.
   */
  private topicLinkageHandler: import('./TopicLinkageHandler.js').TopicLinkageHandler | null = null;
  /** Memory privacy: another agent's place (memory-privacy-agent-places). Null → today's behaviour. */
  private peerPlace: PeerPlacePolicy | null = null;

  /** Wire memory privacy's peer places. Unset leaves every path exactly as today. */
  setPeerPlacePolicy(policy: PeerPlacePolicy | null): void {
    this.peerPlace = policy;
  }
  /**
   * Told once per peer message that memory privacy refuses (refusedPeerNotice.ts), so a
   * refusal is never silent. Receives only the authenticated fingerprint, receipt time,
   * subject and message id. Unset: refusals behave exactly as before.
   */
  private onPeerRefused: ((info: import('./refusedPeerNotice.js').RefusedPeerInfo) => void) | null = null;

  setPeerRefusedNotice(fn: ((info: import('./refusedPeerNotice.js').RefusedPeerInfo) => void) | null): void {
    this.onPeerRefused = fn;
  }

  /** Report one refusal to the notice hook. Never throws and never changes the refusal. */
  private notePeerRefused(message: { id: string; subject?: string }, peerFingerprint: string | null): void {
    if (!this.onPeerRefused) return;
    try {
      this.onPeerRefused({ peerFingerprint, messageId: message.id, receivedAt: new Date(this.nowFn()).toISOString(), subject: message.subject });
    } catch (err) {
      // @silent-fallback-ok — the refusal stands either way; the notifier reports its own undelivered notices, and this line records a hook that threw
      console.warn(`[ThreadlineRouter] refused-peer notice hook failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  /** peer-conversation-homebase-topic §2.6: where this peer's user-meant messages go. Optional. */
  private peerUserTopic: ((q: { threadId: string; peers: string[] }) => { topicId: number | null; via: string }) | null = null;

  /** Track in-flight spawn requests to prevent concurrent spawns for the same thread */
  private readonly pendingSpawns = new Set<string>();

  /** Messages that wait for the end of a one-shot run. In memory only until `keepHeldMessages` names the folder. */
  private held = new HeldForRunStore(null);
  /** Who waits for the late answer about a held message, by message id. Lost at a restart; the start itself is not. */
  private readonly heldWaiters = new Map<string, Array<(v: { delivered: boolean; reason: string }) => void>>();
  private readonly heldRefusals = new Map<string, string>();
  /** Starts of held messages that are under way, by conversation. */
  private readonly heldStarts = new Map<string, Promise<void>>();
  private readonly windowGoneOnce = new Set<string>();
  /** Transcripts that a held start is going on with right now. */
  private readonly resuming = new Set<string>();
  /** What was remembered before a question, and which questions were not sent. Needed only until its send has ended. */
  private readonly askedBefore = new WeakMap<AskingRun, AskingRun | null>();
  private readonly notSent = new WeakSet<AskingRun>();
  private isWindowGone: ((sessionName: string) => boolean) | null = null;
  private onHeldProblem: ((problem: HeldProblem) => void) | null = null;
  private askSenderNow: ((sender: HeldSender) => HeldSenderAnswer) | null = null;
  private runs: OneShotRuns | null = null;
  private heldLookMs: number | null = null;
  private heldLookTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Verified-path session affinity (§4.1 D3 fix).
   *
   * Maps a verified peer's senderFingerprint → the threadId we last used
   * for them, with sliding + absolute TTLs. Only read/written when
   * `relayContext.trust.kind === 'verified'`. Uses insertion-order iteration
   * as LRU proxy: setting an existing key deletes-then-sets to bump it to
   * the tail, and eviction at cap drops the head.
   *
   * Process-local, never persisted. Confirmed by test asserting no files
   * appear under `.instar/` during a send burst.
   */
  private readonly recentThreadByPeer = new Map<string, ReceiverAffinityEntry>();
  /** Test seam: override `Date.now()` for deterministic TTL tests. */
  private readonly nowFn: () => number;

  constructor(
    messageRouter: MessageRouter,
    spawnManager: SpawnRequestManager,
    threadResumeMap: ThreadResumeMap,
    messageStore: MessageStore,
    config: Partial<ThreadlineRouterConfig> & Pick<ThreadlineRouterConfig, 'localAgent' | 'localMachine'>,
    messageDelivery?: IMessageDelivery | null,
    onLedgerEvent?: (evt: ThreadlineLedgerEvent) => void,
    nowFn?: () => number,
    warmSessionPool?: WarmSessionPool | null,
    warmEnabled?: boolean,
    trustFloor?: string,
    killWarmSession?: ((sessionName: string) => void) | null,
  ) {
    this.messageRouter = messageRouter;
    this.spawnManager = spawnManager;
    this.threadResumeMap = threadResumeMap;
    this.messageStore = messageStore;
    this.config = {
      maxHistoryMessages: DEFAULT_MAX_HISTORY,
      ...config,
    };
    this.messageDelivery = messageDelivery ?? null;
    this.onLedgerEvent = onLedgerEvent ?? null;
    this.nowFn = nowFn ?? (() => Date.now());
    // Warm-session A2A: only active when BOTH the pool exists AND the flag is on.
    // Either being absent keeps the dark-ship invariant (cold-spawn only).
    this.warmSessionPool = warmSessionPool ?? null;
    this.warmEnabled = warmEnabled ?? false;
    this.warmTrustFloor = trustFloor ?? 'verified';
    this.killWarmSession = killWarmSession ?? null;
  }

  /**
   * Look up a recent affinity entry for a verified peer. Returns the threadId
   * iff an entry exists AND both sliding + absolute TTLs are satisfied.
   * Expired entries are evicted as a side-effect. Non-verified trust kinds
   * short-circuit to null — the map is untouched.
   */
  private peekAffinity(relayContext: RelayMessageContext | undefined): string | null {
    if (!relayContext || relayContext.trust.kind !== 'verified') return null;
    const fingerprint = relayContext.trust.senderFingerprint;
    const entry = this.recentThreadByPeer.get(fingerprint);
    if (!entry) return null;
    const now = this.nowFn();
    if (now - entry.firstUsedAt > RECEIVER_AFFINITY_ABSOLUTE_TTL_MS) {
      this.recentThreadByPeer.delete(fingerprint);
      return null;
    }
    if (now - entry.lastUsedAt > RECEIVER_AFFINITY_SLIDING_TTL_MS) {
      this.recentThreadByPeer.delete(fingerprint);
      return null;
    }
    return entry.threadId;
  }

  /**
   * Record a (fingerprint → threadId) affinity for a verified peer. Bumps
   * LRU recency; evicts oldest entries when over cap. Non-verified trust
   * kinds are no-ops.
   */
  private recordAffinity(relayContext: RelayMessageContext | undefined, threadId: string): void {
    if (!relayContext || relayContext.trust.kind !== 'verified') return;
    const fingerprint = relayContext.trust.senderFingerprint;
    const now = this.nowFn();
    const existing = this.recentThreadByPeer.get(fingerprint);
    if (existing && existing.threadId === threadId) {
      // Refresh lastUsedAt + bump LRU by delete-then-set.
      this.recentThreadByPeer.delete(fingerprint);
      this.recentThreadByPeer.set(fingerprint, {
        threadId,
        firstUsedAt: existing.firstUsedAt,
        lastUsedAt: now,
      });
    } else {
      this.recentThreadByPeer.delete(fingerprint);
      this.recentThreadByPeer.set(fingerprint, {
        threadId,
        firstUsedAt: now,
        lastUsedAt: now,
      });
    }
    // LRU eviction: drop oldest until under cap.
    while (this.recentThreadByPeer.size > RECEIVER_AFFINITY_MAX) {
      const oldestKey = this.recentThreadByPeer.keys().next().value;
      if (oldestKey === undefined) break;
      this.recentThreadByPeer.delete(oldestKey);
    }
  }

  /**
   * Test seam: inspect the affinity map. Returns a snapshot; callers must
   * not mutate. Not intended for production use.
   */
  getAffinitySnapshotForTests(): ReadonlyMap<string, ReceiverAffinityEntry> {
    return new Map(this.recentThreadByPeer);
  }

  /**
   * Attach a TopicLinkageHandler post-construction. Optional — when unset,
   * the router behaves identically to pre-spec behavior. Per
   * THREAD-TOPIC-LINKAGE-SPEC.md.
   */
  setTopicLinkageHandler(
    handler: import('./TopicLinkageHandler.js').TopicLinkageHandler | null,
  ): void {
    this.topicLinkageHandler = handler;
  }

  /**
   * Attach the §2.6 destination resolver. A spawned session is then told which Telegram topic
   * to use when it writes to the user about this conversation (the peer's own topic, or the
   * operator's binding), so it never picks an unrelated one. Optional.
   */
  setPeerUserTopicResolver(
    fn: ((q: { threadId: string; peers: string[] }) => { topicId: number | null; via: string }) | null,
    opts: {
      /**
       * §2.7: true when the SERVER itself posts every user-meant message of this thread into
       * the homebase (per-message judging on, conversation unbound). The prompt then tells the
       * session not to repost them. Absent ⇒ false (the session is the only relay).
       */
      serverPostsUserMeant?: (threadId: string) => boolean;
    } = {},
  ): void {
    this.peerUserTopic = fn;
    this.serverPostsUserMeant = opts.serverPostsUserMeant ?? null;
  }

  private serverPostsUserMeant: ((threadId: string) => boolean) | null = null;

  /** The §2.6 topic hint for a spawn prompt, or '' when there is none. Never throws. */
  private userTopicHint(threadId: string, remoteAgent: string, relayContext?: RelayMessageContext): string {
    if (!this.peerUserTopic) return '';
    try {
      // Fingerprints only (the resolver ignores anything that is not the profile's own
      // fingerprint): the relay-authenticated sender, else the thread's remote agent id.
      const peers = [relayContext?.senderFingerprint, remoteAgent]
        .filter((p): p is string => typeof p === 'string' && p.length > 0);
      const r = this.peerUserTopic({ threadId, peers });
      if (typeof r.topicId !== 'number' || r.via === 'existing') return '';
      const name = relayContext?.senderName ?? remoteAgent;
      const where = r.via === 'homebase' ? `the topic for ${name}` : 'the topic the operator bound this conversation to';
      // The name rides beside the id (operator rule 2026-11-02): the session can always tell the
      // user which topic, by name, or say plainly that the name is unresolved.
      const ref = topicRef(r.topicId);
      let serverPosts = false;
      try { serverPosts = r.via === 'homebase' && this.serverPostsUserMeant?.(threadId) === true; } catch { serverPosts = false; /* @silent-fallback-ok — no claim the server posts */ }
      if (serverPosts) {
        // True by construction: the PeerHomebaseRelay judges every inbound message of this
        // unbound conversation and posts each one meant for the user into this topic itself.
        return `\n\nTelegram topic for this conversation: ${ref} (${where}). The server already posts each message from ${name} that it judges meant for the user into that topic, so do not repost, forward or summarise ${name}'s messages there. If you have something of your own to tell the user about this conversation (including a point you think the user still needs), post it in your own words in ${ref}, never in another topic.`;
      }
      return `\n\nTelegram topic for this conversation: if you tell the user anything about it, or this agent's message needs the user, post in ${ref} (${where}), never in another topic.`;
    } catch {
      return ''; // @silent-fallback-ok — no hint keeps the prompt as before
    }
  }

  /** Fire a ledger event swallowing any exception (signal-only). */
  private emitLedger(evt: ThreadlineLedgerEvent): void {
    if (!this.onLedgerEvent) return;
    try { this.onLedgerEvent(evt); } catch { /* signal-only */ }
  }

  /**
   * Sweep thread-resume entries older than the TTL and emit synthetic
   * `thread-abandoned` ledger events. Bounded, idempotent via dedupKey on
   * the ledger side.
   */
  sweepAbandonedThreads(ttlMs: number = 24 * 60 * 60 * 1000): number {
    if (!this.onLedgerEvent) return 0;
    let emitted = 0;
    try {
      const all = this.threadResumeMap.listActive?.() ?? [];
      const cutoff = Date.now() - ttlMs;
      for (const { threadId, entry } of all) {
        if (entry.state === 'active' || entry.state === 'idle') {
          const last = Date.parse(entry.lastAccessedAt);
          if (Number.isFinite(last) && last < cutoff) {
            this.emitLedger({
              kind: 'thread-abandoned',
              threadId,
              remoteAgent: entry.remoteAgent,
              subject: entry.subject,
              timestamp: new Date().toISOString(),
            });
            emitted += 1;
          }
        }
      }
    } catch { /* best effort */ }
    return emitted;
  }

  /**
   * The thread a local message belongs to, asked before anything is stored or recorded.
   * Same checks as handleInboundMessage, which repeats them when it delivers, because a
   * thread can change hands in between. Changes no message and sends no notice. `onRefused` is
   * called when no session may take the message, so that the route can tell the sender.
   */
  async threadForLocalInbound(
    message: MessageEnvelope['message'],
    opts?: Pick<InboundOptions, 'inboundSenderFingerprint' | 'memoryPeerFingerprint' | 'localSignerFingerprint'>,
    onRefused?: () => void,
  ): Promise<string | undefined> {
    if (!message.threadId || message.from.agent === this.config.localAgent) return message.threadId;
    const settled = await this.settleThread(message, undefined, opts);
    if (settled.refusal?.notify) onRefused?.();
    // A refused sender adds nothing to the thread it named.
    return settled.refusal ? isolatedThreadId(message, message.threadId, opts) : settled.threadId;
  }

  private replyTracker?: Pick<A2ADeliveryTracker, 'get'>;

  setReplyTracker(tracker: Pick<A2ADeliveryTracker, 'get'>): void {
    this.replyTracker = tracker;
  }

  /** A signed local answer can return to a thread we already own with this peer.
   * The number it arrived on never becomes an alias for that thread. */
  private async localReplyThread(message: AgentMessage, sender: string): Promise<string | null> {
    const presented = message.threadId;
    const anchor = message.inReplyTo;
    if (!presented || !this.replyTracker || !isValidMessageId(anchor)) return null;
    const ids = Object.hasOwn(message, 'inReplyToIds')
      ? explicitReplyReferences(anchor, (message as AgentMessage & { inReplyToIds?: unknown }).inReplyToIds)
      : [anchor];
    if (!ids) return null;

    try {
      if (await this.messageRouter.threadPresence(presented) !== 'none') return null;
      // get also finds legacy entries. A raw owner or signer counts without a transcript.
      if (this.threadResumeMap.get(presented) || this.threadResumeMap.place(presented)
        || this.threadResumeMap.localSigner(presented)) return null;
      let target: string | null = null;
      for (const id of ids) {
        const sent = this.replyTracker.get(id);
        if (!sent?.threadId || sent.peerFp !== sender || (target && sent.threadId !== target)) return null;
        target = sent.threadId;
      }
      if (!target || target === presented) return null;
      const place = this.threadResumeMap.place(target);
      const signer = this.threadResumeMap.localSigner(target);
      return place?.owner === sender && !place.ownerless && (!signer || signer === sender) ? target : null;
    } catch {
      // @silent-fallback-ok — without reliable records use ordinary routing on the presented thread.
      return null;
    }
  }

  /** Resolve a reply before running the usual participant and memory checks. */
  private async settleThread(
    message: MessageEnvelope['message'],
    relayContext: RelayMessageContext | undefined,
    opts: InboundOptions | undefined,
  ): Promise<{ threadId: string; placeFp: string | null; refusal?: { error: string; notify: boolean } }> {
    const presentedId = message.threadId as string;
    const localSigner = relayContext ? null : opts?.localSignerFingerprint ?? null;
    // A verified practice signature proves authorship only. It cannot open a private place.
    const recovered = localSigner && message.inReplyTo
      && (opts?.memoryPeerFingerprint === localSigner || (opts?.memoryPeerFingerprint === undefined && !this.peerPlace?.active()))
      && (opts?.inboundSenderFingerprint === undefined || opts.inboundSenderFingerprint === localSigner)
      ? await this.localReplyThread(message, localSigner) : null;
    let threadId = recovered ?? presentedId;

    // SECURITY (KEYSTONE §2 / acceptance #8): a threadId is NOT a bearer token.
    // If an UNVERIFIED peer presents a threadId that already resolves to a
    // conversation owned by a DIFFERENT participant, it must NOT be resumed into
    // / routed to that owner session — that is the hijack surface
    // ContextThreadMap.agentIdentity defends. Crypto-verified peers are exempt
    // (identity is already established); for unverified peers the inbound
    // identity must match the thread's known participant, else we isolate the
    // sender to a fresh first-contact thread and the victim's conversation is
    // left untouched.
    const belongsToAnother = (id: string): string | null => {
      const presented = this.threadResumeMap.get(id);
      // A thread started by a signed local message is stored under its sender's NAME, so the
      // next one never matched by fingerprint. It keeps the verified signer that started it: a local message
      // goes on by that signer alone, never by the name, also when the session is long gone
      // (a fresh start loads what was said before).
      const boundSigner = relayContext ? null : this.threadResumeMap.localSigner?.(id);
      if (!presented && !boundSigner) return null;
      const cryptoVerified = relayContext?.trust.kind === 'verified';
      // Local-delivery ingress resolves the sender's NAME → canonical fingerprint
      // and supplies it as `opts.inboundSenderFingerprint`, so the guard compares
      // fingerprint-to-fingerprint against the (fingerprint-derived) owner instead
      // of mismatching name-vs-fingerprint. Relay path (relayContext) still wins.
      const inboundFp = relayContext?.senderFingerprint || opts?.inboundSenderFingerprint || message.from.agent || '';
      const inboundName = relayContext?.senderName || '';
      const peer = presented?.remoteAgent || '';
      const identityMatches = boundSigner
        ? boundSigner === localSigner
        : !!peer && (peer === inboundFp || peer === inboundName);
      return cryptoVerified || identityMatches ? null : peer;
    };
    const owner = belongsToAnother(threadId);
    if (owner !== null) {
      threadId = isolatedThreadId(message, presentedId, opts, relayContext);
      if (belongsToAnother(threadId) !== null) threadId = crypto.randomUUID();
      console.warn(
        `[ThreadlineRouter] Anti-hijack: unverified sender ${relayContext?.senderName || relayContext?.senderFingerprint || opts?.inboundSenderFingerprint || message.from.agent || 'unknown'} presented threadId ${presentedId.slice(0, 8)} owned by ${owner.slice(0, 16)}; isolating to fresh thread ${threadId.slice(0, 8)}`,
      );
    }

    // Memory privacy (memory-privacy-agent-places §2): on a multi-person agent a thread
    // belongs to one authenticated peer. A thread the sender does not own (someone
    // else's, an unowned legacy one, or an expired one with stored messages) is never
    // reused: the message moves to a fresh id before anything is loaded or delivered.
    if (!this.peerPlace?.active()) return { threadId, placeFp: null };
    const placeFp = typeof opts?.memoryPeerFingerprint === 'string' && opts.memoryPeerFingerprint.trim()
      ? opts.memoryPeerFingerprint.trim() : null;
    if (!placeFp) return { threadId, placeFp, refusal: { error: AGENT_SESSIONS_REFUSED_REASON, notify: true } };
    // A sender that may not open a place writes nothing: it may only continue a thread it
    // already owns (a reply to a conversation the owner started), read without a write.
    if (this.peerPlace.admit(placeFp).kind !== 'place' && this.threadResumeMap.ownership(threadId).owner !== placeFp) {
      const refused = this.peerPlace.admit(placeFp);
      this.peerPlace.endPlace?.(placeFp);
      return { threadId, placeFp, refusal: { error: refused.kind === 'refused' ? refused.reason : AGENT_SESSIONS_REFUSED_REASON, notify: true } };
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const stored = await this.peerPlace.hasStoredMessages(threadId, message.id);
      const claim = this.threadResumeMap.claimOwner(threadId, placeFp, { hasStoredMessages: stored });
      if (claim.owner === placeFp) return { threadId, placeFp };
      const isolated = isolatedThreadId(message, presentedId, opts, relayContext);
      const freshId = threadId === isolated ? crypto.randomUUID() : isolated;
      console.warn(`[ThreadlineRouter] Memory privacy: thread ${threadId.slice(0, 8)} is not the sender's; moving the message to ${freshId.slice(0, 8)}`);
      threadId = freshId;
    }
    return { threadId, placeFp, refusal: { error: 'thread-ownership-unavailable', notify: false } };
  }

  /**
   * Handle an inbound cross-agent message that has a threadId.
   *
   * Decision tree:
   * - No threadId → not a threadline message, return { handled: false }
   * - Has threadId + existing resume entry → resume session
   * - Has threadId + no resume entry → spawn new session
   */
  async handleInboundMessage(
    envelope: MessageEnvelope,
    relayContext?: RelayMessageContext,
    opts?: InboundOptions,
  ): Promise<CompleteThreadlineHandleResult> {
    const notice = opts?.resentNotice ?? null;
    const localSigner = relayContext ? null : opts?.localSignerFingerprint ?? null;
    const { message } = envelope;

    // Only handle messages from other agents (not self-delivery)
    if (message.from.agent === this.config.localAgent) {
      return { handled: false, accepted: false, delivered: false };
    }

    // First-contact: if the sender didn't provide a threadId, try to reuse
    // the last threadId we minted for this verified peer (§4.1 D3 fix).
    // Falls back to minting fresh on miss, plaintext trust kinds, or TTL expiry.
    if (!message.threadId) {
      const affinityThreadId = this.peekAffinity(relayContext);
      if (affinityThreadId) {
        console.log(`[ThreadlineRouter] Reused affinity threadId ${affinityThreadId} for verified peer (msg id: ${message.id})`);
        message.threadId = affinityThreadId;
      } else {
        const mintedThreadId = crypto.randomUUID();
        console.log(`[ThreadlineRouter] Minted new threadId ${mintedThreadId} for first-contact message from ${message.from.agent} (id: ${message.id})`);
        message.threadId = mintedThreadId;
      }
    }

    // What the record says now, before anything waits: a session started for this message
    // must not write itself over a thread that went to somebody else in the meantime.
    const presentedId = message.threadId;
    const startingPoint = () => (localSigner && message.threadId ? this.threadResumeMap.startingPoint?.(message.threadId) ?? null : null);
    let began = startingPoint();
    const settled = await this.settleThread(message, relayContext, opts);
    message.threadId = settled.threadId;
    const placeFp = settled.placeFp;
    if (settled.refusal) {
      // A probe carries no fingerprint by design and is not a lost message: no notice.
      if (settled.refusal.notify && opts?.probe !== true) {
        this.notePeerRefused(message, placeFp ?? (relayContext?.trust.kind === 'verified' ? relayContext.trust.senderFingerprint : null));
      }
      return { handled: false, accepted: false, delivered: false, threadId: message.threadId, error: settled.refusal.error };
    }

    const threadId = message.threadId;
    if (threadId !== presentedId) began = startingPoint();
    // Record affinity (no-op for non-verified trust kinds).
    this.recordAffinity(relayContext, threadId);

    const spawnInProgressRefusal = (): CompleteThreadlineHandleResult => ({
      handled: false,
      accepted: false,
      delivered: false,
      threadId,
      error: 'Spawn already in progress for this thread',
    });

    // Held messages of this conversation are being started right now: this one waits for that and then
    // lines up behind the new run. Refused here, it would be lost although its sender was told "accepted".
    for (let start; (start = this.heldStarts.get(threadId));) await start;

    // ACT-091: a TOPIC-LINKED thread is delivered by the TopicLinkageHandler,
    // which serializes on the topic's own spawn guard and waits for an
    // in-flight respawn before typing a later reply in. The per-thread spawn
    // guard below protects the THREAD-WORKER spawn paths; applying it here would
    // refuse every reply that arrives during a topic respawn (the whole respawn
    // is now awaited), and a refused message reaches no session and no topic.
    // So a topic-linked thread takes the guard only if it falls through to the
    // thread-worker path.
    const existingEntry = this.threadResumeMap.get(threadId);
    const linkageAllowed = this.linkedReplyAllowed(existingEntry, placeFp);
    const topicLinked = this.topicLinkageHandler !== null && existingEntry?.originTopicId !== undefined && linkageAllowed;
    let guardHeld = false;
    const takeSpawnGuard = (): boolean => {
      if (this.pendingSpawns.has(threadId)) return false;
      this.pendingSpawns.add(threadId);
      guardHeld = true;
      return true;
    };

    // Prevent concurrent spawns for the same thread
    if (!topicLinked && !takeSpawnGuard()) return spawnInProgressRefusal();

    try {
      // (existingEntry — the resume entry — was read above, before the guard.)

      // THREAD-TOPIC-LINKAGE-SPEC.md: when the thread carries an originTopicId
      // (set on the outbound send by /threadline/relay-send), route the reply
      // back to the originating Telegram topic session instead of the standard
      // thread-worker path. The handler is responsible for salience
      // classification, live-injection vs resume-pending, Telegram surface,
      // and commitment lifecycle. Returns 'no-linkage' when the thread has no
      // originTopicId (falls through to existing behavior).
      // Memory privacy §3: a linked reply that may not reach the topic's session is posted
      // to the topic as a message only, and the peer's place gets it below.
      if (placeFp && existingEntry?.originTopicId !== undefined && !linkageAllowed && this.peerPlace) {
        try {
          await this.peerPlace.postLinkedReplyToTopic(existingEntry.originTopicId, relayContext?.senderName ?? message.from.agent, message.body);
        } catch (err) {
          console.warn(`[ThreadlineRouter] Linked reply post to topic ${existingEntry.originTopicId} failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        // Not topic-linked here, so the spawn guard was taken at the top already.
      }

      if (topicLinked && existingEntry) {
        // The topic's own session may be a one-shot run: nothing is typed into that either.
        const run = this.topicLinkageHandler?.oneShotRunOf?.(existingEntry.originTopicId) ?? null;
        if (run || this.held.get(threadId)) return this.holdForRun(threadId, run, envelope, relayContext, opts)!;
        const routed = await this.routeToTopic(threadId, existingEntry, envelope, relayContext, notice);
        if (routed) return routed;
        // Falling through to the thread-worker path: now take the per-thread
        // spawn guard it relies on (ACT-091 — see above).
        if (!takeSpawnGuard()) return spawnInProgressRefusal();
      }

      // Nothing is typed into a one-shot run, and nothing is started beside it. Asked before any
      // injection, so a failed one can never lead to a second start.
      const asker = existingEntry || placeFp ? null : this.askerAnsweredBy(threadId, provenSender(relayContext, opts));
      const heldResult = this.holdForRun(threadId, asker ? this.askerAtWork(asker) : this.runOn(existingEntry), envelope, relayContext, opts, asker ?? undefined);
      if (heldResult) return heldResult;

      // Memory privacy: the peer's own place (memory-privacy-agent-places §3-§4).
      if (placeFp && this.peerPlace) {
        return await this.deliverToPeerPlace(threadId, placeFp, existingEntry, envelope, relayContext, notice, opts?.localTrustLevel);
      }

      // PR-4: If we have a live-session delivery path AND the thread has a
      // resume entry pointing at a sessionName that is currently alive, try
      // to inject the message directly into the running session instead of
      // spawning a fresh Claude process. Fall through to resume/spawn on
      // failure.
      if (existingEntry && this.messageDelivery) {
        const injected = await this.tryInjectIntoLiveSession(threadId, existingEntry, envelope, relayContext, notice, opts?.localTrustLevel);
        if (injected) return injected;
      }

      if (existingEntry) {
        return await this.resumeThread(threadId, existingEntry, envelope, relayContext, notice);
      } else {
        // Warm-session A2A (dark-ship): when the relay decided this inbound is
        // warm-eligible AND the feature is wired, spawn an interactive keep-alive
        // worker and admit it to the pool so follow-ups inject into the same live
        // session. Falls back to the normal cold-spawn on conflict/error or when
        // the feature is off (the dark-ship invariant).
        if (relayContext?.preferWarmSession && this.warmEnabled && this.warmSessionPool) {
          const warm = await this.spawnWarmThread(threadId, envelope, relayContext, notice);
          if (warm) return warm;
        }
        return await this.spawnNewThread(threadId, envelope, relayContext, notice, null, localSigner, began);
      }
    } catch (err) {
      console.error(`[ThreadlineRouter] Error handling inbound message for thread ${threadId}:`, err);
      return {
        handled: false,
        accepted: false,
        delivered: false,
        threadId,
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    } finally {
      if (guardHeld) this.pendingSpawns.delete(threadId);
    }
  }

  /** Give a reply to the topic its conversation belongs to. Null: no such topic, the thread's own path goes on. */
  private async routeToTopic(
    threadId: string,
    entry: ThreadResumeEntry,
    envelope: MessageEnvelope,
    relayContext: RelayMessageContext | undefined,
    notice: string | null,
  ): Promise<CompleteThreadlineHandleResult | null> {
    if (!this.topicLinkageHandler || entry.originTopicId === undefined) return null;
    try {
      // Inbound-id ledger §1: a resent copy must stay labelled on the
      // topic path too — the notice goes in front of the body here because
      // the handler owns its own framing.
      const topicEnvelope = notice
        ? { ...envelope, message: { ...envelope.message, body: withServerNotice(envelope.message.body, notice) } }
        : envelope;
      // Peer text stays inside the handler's own untrusted framing; the fixed
      // instruction is handed over separately so it lands outside it.
      const outcome = await this.topicLinkageHandler.tryRouteReplyToTopic({
        envelope: topicEnvelope,
        requiredAckInstruction: relayContext?.requiredAck?.instruction,
        threadEntry: {
          remoteAgent: entry.remoteAgent,
          subject: entry.subject,
          originTopicId: entry.originTopicId,
          originSessionName: entry.originSessionName,
          machineOrigin: entry.machineOrigin,
        },
      });
      if (outcome.kind === 'routed' && outcome.deliveryMode === 'live-inject-pending' && outcome.settled) {
        // ACT-091: queued input in a busy session — not delivered YET. The
        // verdict follows once the text has left the prompt; the relay
        // handler settles its ack from `deliveryPending`, never from here.
        console.log(
          `[ThreadlineRouter] Topic-linked reply on thread ${threadId} → topic ${entry.originTopicId}: live-inject-pending (queued in a busy session; confirming)`,
        );
        return {
          handled: true,
          accepted: true,
          delivered: false,
          threadId,
          injected: false,
          ...(outcome.sessionName ? { sessionName: outcome.sessionName } : {}),
          deliveryPending: outcome.settled.then(
            ({ outcome: o, settlement }) => {
              const delivered = o.kind === 'routed' && o.deliveryMode === 'live-inject';
              console.log(
                `[ThreadlineRouter] Topic-linked reply on thread ${threadId} → topic ${entry.originTopicId}: pending inject settled ${settlement}${delivered ? '' : ' (no live session received it)'}`,
              );
              return { delivered, reason: settlement };
            },
            (err: unknown) => ({ delivered: false, reason: `settle-error: ${err instanceof Error ? err.message : String(err)}` }),
          ),
        };
      }
      if (outcome.kind === 'routed') {
        // ACT-091: `delivered`/`resumed` describe what a LIVE session
        // actually received. `resume-pending` reached no session, so it is
        // neither delivered nor resumed — reporting `resumed: true` for it
        // made the relay log "Resumed session" for a message that landed
        // nowhere.
        const delivered =
          outcome.deliveryMode === 'live-inject' || outcome.deliveryMode === 'respawn-inject';
        console.log(
          `[ThreadlineRouter] Topic-linked reply on thread ${threadId} → topic ${entry.originTopicId}: ${outcome.deliveryMode}${delivered ? '' : ' (no live session received it)'}`,
        );
        return {
          handled: true,
          accepted: true,
          delivered,
          queued: delivered ? undefined : true,
          threadId,
          injected: outcome.deliveryMode === 'live-inject',
          resumed: outcome.deliveryMode === 'respawn-inject',
          ...(delivered ? { path: 'topic' as const } : {}),
          ...(outcome.sessionName ? { sessionName: outcome.sessionName } : {}),
          ...(outcome.remote ? { remoteTopic: true } : {}),
        };
      }
      // 'no-linkage' or 'topic-expired' → fall through to existing path.
    } catch (err) { // @silent-fallback-ok: written to the log, and the message goes on to the worker of its thread
      console.warn(
        `[ThreadlineRouter] TopicLinkageHandler threw for thread ${threadId}: ${err instanceof Error ? err.message : String(err)} — falling through to thread-worker path`,
      );
    }
    return null;
  }

  // ── Messages that wait for a one-shot run ───────────────────

  /**
   * Keep held messages in `stateDir` and look after them every 30 seconds while there are any.
   * `isWindowGone` finds a run that has ended although its record still says it is running.
   * `askSenderNow` is asked again when they go out: the sender may have lost its place in between.
   */
  keepHeldMessages(opts: {
    stateDir: string;
    isWindowGone?: (sessionName: string) => boolean;
    onProblem?: (problem: HeldProblem) => void;
    lookEveryMs?: number;
    runs?: OneShotRuns;
    askSenderNow: (sender: HeldSender) => HeldSenderAnswer;
  }): void {
    this.runs = opts.runs ?? null;
    this.isWindowGone = opts.isWindowGone ?? null;
    this.onHeldProblem = opts.onProblem ?? null;
    this.askSenderNow = opts.askSenderNow ?? null;
    this.held = new HeldForRunStore(opts.stateDir, opts.onProblem);
    this.held.dropAskersBefore(this.nowFn() - HELD_MAX_AGE_MS);
    this.heldLookMs = opts.lookEveryMs ?? 30_000;
    this.planHeldLook();
  }

  /** The next look, only while something is held or a question of a run is open. */
  private planHeldLook(): void {
    if (this.heldLookMs === null || this.heldLookTimer || (this.held.list().length === 0 && !this.held.hasAskers())) return;
    this.heldLookTimer = setTimeout(() => {
      void this.lookAtHeldMessages().finally(() => { this.heldLookTimer = null; this.planHeldLook(); });
    }, this.heldLookMs);
    this.heldLookTimer.unref();
  }

  /** True while messages of this conversation wait: they start it again, so nobody else may. */
  holdsMessagesFor(threadId: string): boolean {
    return this.held.get(threadId) !== null;
  }

  /**
   * Remember for 24 hours that a one-shot run of ours asks `peer` on this conversation, so that the
   * answer goes to that run. The name only finds the run in the server's own list. Returns how to
   * forget it again when the question was not sent; null when nothing was remembered.
   */
  rememberAsker(threadId: string, sessionName: string, peer: string, question: string): (() => void) | null {
    const sessionId = this.runs?.running(sessionName);
    if (!sessionId || !peer) return null;
    const mine: AskingRun = {
      threadId, sessionId, sessionName, peer: peer.toLowerCase(), askedAt: new Date(this.nowFn()).toISOString(), question: capMessageBody(question, ASKED_MAX_BYTES),
    };
    this.askedBefore.set(mine, this.held.asker(threadId));
    this.held.setAsker(threadId, mine);
    this.planHeldLook();
    return () => {
      this.notSent.add(mine);
      // Only this question is taken back: a later one on the same conversation stands.
      if (this.held.asker(threadId) !== mine) return;
      let earlier = this.askedBefore.get(mine) ?? null;
      while (earlier && (this.notSent.has(earlier) || !this.askedInTime(earlier))) earlier = this.askedBefore.get(earlier) ?? null;
      this.held.setAsker(threadId, earlier);
    };
  }

  /** The run has read the answer itself, while it waited for it. */
  forgetAsker(threadId: string): void {
    if (this.held.asker(threadId)) this.held.setAsker(threadId, null);
  }

  /** The run that asked on this conversation, if `sender` is the agent it asked. */
  private askerAnsweredBy(threadId: string, sender: string | null): AskingRun | null {
    const asker = this.held.asker(threadId);
    return asker && asker.peer === sender && this.askedInTime(asker) ? asker : null;
  }

  private askedInTime(asker: AskingRun): boolean {
    return this.nowFn() - Date.parse(asker.askedAt) < HELD_MAX_AGE_MS;
  }

  private askerAtWork(asker: AskingRun): string | null {
    return this.runs?.running(asker.sessionName) === asker.sessionId ? asker.sessionName : null;
  }

  /**
   * The one-shot run that works on this conversation's transcript now. A run that asked on several
   * conversations gave its transcript to each of them, and only one run at a time may go on with it.
   */
  private runOn(entry: ThreadResumeEntry | null | undefined): string | null {
    if (!entry) return null;
    const names = [entry.sessionName, ...(entry.uuid ? this.threadResumeMap.getBySessionUuid?.(entry.uuid) ?? [] : []).map((m) => m.entry.sessionName)];
    return names.find((name) => name && this.messageDelivery?.isOneShotRun?.(name) === true) ?? null;
  }

  /**
   * Hold the message for `running`, or behind an earlier one that waits. An answer to `asker` takes the
   * same way when that run has ended already: it is started at once. Null when nothing needs to wait.
   */
  private holdForRun(
    threadId: string,
    running: string | null,
    envelope: MessageEnvelope,
    relayContext: RelayMessageContext | undefined,
    opts: InboundOptions | undefined,
    asker?: AskingRun,
  ): CompleteThreadlineHandleResult | null {
    const waiting = this.held.get(threadId);
    const sessionName = waiting?.sessionName ?? running ?? asker?.sessionName;
    if (!sessionName) return null;

    const messageId = envelope.message.id;
    const outcome = this.held.add(threadId, sessionName, {
      messageId, heldAt: new Date(this.nowFn()).toISOString(), envelope, relayContext, opts,
    }, asker);
    if (outcome === 'full' || outcome === 'not-written') {
      const error = outcome === 'full'
        ? 'Too many messages already wait for the running session of this thread'
        : 'The message could not be kept until the running session of this thread has ended';
      console.warn(`[ThreadlineRouter] ${error} (thread ${threadId})`);
      return { handled: false, accepted: false, delivered: false, threadId, error };
    }
    this.planHeldLook();
    console.log(`[ThreadlineRouter] Message for thread ${threadId} is held until the one-shot run ${sessionName} has ended${outcome === 'already-held' ? ' (it was held already)' : ''}`);
    const deliveryPending = new Promise<{ delivered: boolean; reason: string }>((resolve) => {
      this.heldWaiters.set(messageId, [...(this.heldWaiters.get(messageId) ?? []), resolve]);
    });
    // The run is over already, or its end was seen before this message was written down.
    if (!running) setImmediate(() => this.startHeldInBackground(threadId));
    return { handled: true, accepted: true, delivered: false, queued: true, threadId, sessionName, path: 'held', deliveryPending };
  }

  /** One look at every conversation that waits. Public for the timer and for tests. */
  async lookAtHeldMessages(): Promise<void> {
    this.held.dropAskersBefore(this.nowFn() - HELD_MAX_AGE_MS);
    for (const { threadId } of this.held.list()) {
      // Read again each time: a start awaited below gives the other conversations time to change.
      const waiting = this.held.get(threadId);
      // A start under way takes its messages out itself.
      if (!waiting || this.heldStarts.has(threadId)) continue;
      try {
        const young = waiting.messages.findIndex((m) => this.nowFn() - Date.parse(m.heldAt) < HELD_MAX_AGE_MS);
        const overdue = young === -1 ? waiting.messages.length : young;
        if (overdue > 0) {
          console.error(`[ThreadlineRouter] ${overdue} message(s) of thread ${waiting.threadId} waited 24 hours; they stay in the inbox and are not started`);
          this.settleHeld(waiting, overdue, false, 'held-too-long');
          this.onHeldProblem?.({ kind: 'too-long', messages: overdue });
          continue; // younger ones wait on, until the next look
        }
        if (this.oneShotRunEnded(waiting.sessionName)) await this.startHeldConversation(waiting.threadId);
      } catch (err) { // @silent-fallback-ok: written to the log, and the messages are kept and tried again
        console.warn(`[ThreadlineRouter] Held messages of thread ${waiting.threadId}: ${err instanceof Error ? err.message : String(err)}; tried again at the next look`);
      }
    }
  }

  private oneShotRunEnded(sessionName: string): boolean {
    if (this.messageDelivery?.isOneShotRun?.(sessionName) !== true) { this.windowGoneOnce.delete(sessionName); return true; }
    // Still recorded as running. One failed question to the terminal is no proof; two looks in a row are.
    if (this.isWindowGone?.(sessionName) !== true) { this.windowGoneOnce.delete(sessionName); return false; }
    if (this.windowGoneOnce.delete(sessionName)) return true;
    this.windowGoneOnce.add(sessionName);
    return false;
  }

  /**
   * The run has ended: start its conversation ONCE with everything held, oldest first. Only messages
   * of one sender with one trust level go out together, because they share one untrusted-data frame;
   * should a different one follow, it waits for the end of that next run.
   */
  private async startHeldConversation(heldThreadId: string): Promise<void> {
    this.held.dropAskersBefore(this.nowFn() - HELD_MAX_AGE_MS); // the regular look may be up to 30 seconds late
    const waiting = this.held.get(heldThreadId);
    if (!waiting || this.pendingSpawns.has(heldThreadId)) return;
    this.pendingSpawns.add(heldThreadId);
    let over = (): void => {};
    this.heldStarts.set(heldThreadId, new Promise((resolve) => { over = resolve; }));
    let taken: string | null = null;
    try {
      const together = messagesForOneStart(waiting.messages);
      const known = this.threadResumeMap.get(heldThreadId);
      if (waiting.starting && known?.sessionName && known.sessionName !== waiting.starting.from) {
        // The server stopped right after the start: a session that was not there at the mark has the messages.
        // The same session as at the mark proves nothing, so the messages go out again rather than get lost.
        this.settleHeld(waiting, waiting.starting.count, true, 'started-before-restart', known.sessionName);
        return;
      }
      const admitted = this.admitAgain(mergeHeldMessages(together));
      if (admitted === 'unknown') {
        this.heldWaitsOn(heldThreadId, 'the trust of the sender cannot be read now');
        return;
      }
      if (admitted === 'refused') {
        console.warn(`[ThreadlineRouter] ${together.length} held message(s) of thread ${heldThreadId} are not started: their sender may not send messages any more. They stay in the inbox`);
        this.settleHeld(waiting, together.length, false, 'sender-no-longer-admitted');
        return;
      }
      const before = known ?? this.takeUpAsker(waiting, together[0]);
      // On a conversation of a topic the topic's session counts, not the one this record names.
      const inTopic = before?.originTopicId !== undefined && this.topicLinkageHandler !== null;
      const current = inTopic ? this.topicLinkageHandler!.oneShotRunOf?.(before.originTopicId) : this.runOn(before) ?? before?.sessionName;
      const elsewhere = current && current !== waiting.sessionName ? current : null;
      if (elsewhere && this.messageDelivery?.isOneShotRun?.(elsewhere) === true) {
        this.held.waitFor(heldThreadId, elsewhere);
        return;
      }
      const transcript = before?.uuid || null;
      // Another conversation is just starting with the same transcript: the next look sees that run.
      if (transcript && this.resuming.has(transcript)) return;
      if (transcript) { this.resuming.add(transcript); taken = transcript; }
      if (!this.held.markStarting(heldThreadId, together.length, before?.sessionName ?? null)) return;

      const { envelope, relayContext, opts } = admitted;
      const settled = await this.settleThread(envelope.message, relayContext, opts);
      if (settled.refusal) {
        this.notePeerRefused(envelope.message, settled.placeFp);
        this.settleHeld(waiting, together.length, false, settled.refusal.error);
        return;
      }
      const threadId = settled.threadId;
      envelope.message.threadId = threadId;
      const entry = threadId === heldThreadId ? before : this.threadResumeMap.get(threadId);
      const notice = opts?.resentNotice ?? null;
      let result: CompleteThreadlineHandleResult | null = null;
      if (entry?.originTopicId !== undefined && this.linkedReplyAllowed(entry, settled.placeFp)) {
        result = await this.routeToTopic(threadId, entry, envelope, relayContext, notice);
      }
      if (result) {
        // The topic has it.
      } else if (settled.placeFp && this.peerPlace) {
        result = await this.deliverToPeerPlace(threadId, settled.placeFp, entry, envelope, relayContext, notice, opts?.localTrustLevel, true);
      } else if (entry) {
        if (elsewhere) result = await this.tryInjectIntoLiveSession(threadId, entry, envelope, relayContext, notice, opts?.localTrustLevel);
        result ??= await this.resumeThread(threadId, entry, envelope, relayContext, notice, null, true);
      } else {
        const localSigner = relayContext ? null : opts?.localSignerFingerprint ?? null;
        const began = localSigner ? this.threadResumeMap.startingPoint?.(threadId) ?? null : null;
        const asked = waiting.asker?.question && provenSender(relayContext, opts) === waiting.asker.peer ? askedNotice(waiting.asker.question) : null;
        result = await this.spawnNewThread(threadId, envelope, relayContext, [notice, asked].filter(Boolean).join('\n\n') || null, null, localSigner, began, true);
      }
      if (result.accepted) {
        console.log(`[ThreadlineRouter] ${together.length} held message(s) of thread ${heldThreadId} went out together after ${waiting.sessionName} had ended`);
        this.settleHeld(waiting, together.length, result.delivered, result.delivered ? 'started-after-run' : 'queued-not-typed', result.sessionName, result.deliveryPending);
        return;
      }
      // Refused for now (a pause between starts, no free slot): the messages stay here.
      this.held.clearStarting(heldThreadId);
      this.heldWaitsOn(heldThreadId, result.error ?? 'unknown');
    } catch (err) {
      this.held.clearStarting(heldThreadId);
      throw err;
    } finally {
      this.pendingSpawns.delete(heldThreadId);
      this.heldStarts.delete(heldThreadId);
      if (taken) this.resuming.delete(taken);
      over();
    }
  }

  /** Says once why the messages of a conversation wait on, not at every look. */
  private heldWaitsOn(threadId: string, why: string): void {
    if (this.heldRefusals.get(threadId)?.replace(/\d+/g, '') !== why.replace(/\d+/g, '')) {
      console.log(`[ThreadlineRouter] Held messages of thread ${threadId} wait on: ${why}`);
    }
    this.heldRefusals.set(threadId, why);
  }

  /**
   * A message that waited is admitted once more when it goes out: by the rule of its door now, and never with a
   * higher level than at its arrival. A same-machine message without a level counted as `verified` there.
   */
  private admitAgain(message: ReturnType<typeof mergeHeldMessages>): ReturnType<typeof mergeHeldMessages> | 'refused' | 'unknown' {
    if (!this.askSenderNow) return 'unknown';
    const { envelope, relayContext, opts } = message;
    const { agent, fingerprint } = envelope.message.from as { agent: string; fingerprint?: unknown };
    let now: HeldSenderAnswer;
    try {
      now = this.askSenderNow({
        doors: doorsOf(relayContext, opts),
        registryFingerprint: relayContext?.senderFingerprint ?? opts?.memoryPeerFingerprint ?? opts?.inboundSenderFingerprint ?? null,
        assertedFingerprint: typeof fingerprint === 'string' && /^[0-9a-f]{6,64}$/i.test(fingerprint) ? fingerprint.toLowerCase() : null,
        senderName: agent,
        body: envelope.message.body,
      });
    } catch { // @silent-fallback-ok: unreadable trust starts nothing; the messages wait and the reason is logged by the caller
      return 'unknown';
    }
    if (!now) return 'unknown';
    if (!now.admit) return 'refused';
    if (!now.level || trustMeetsFloor(now.level, relayContext?.trustLevel ?? opts?.localTrustLevel ?? 'verified')) return message;
    return relayContext
      ? { ...message, relayContext: { ...relayContext, trustLevel: now.level } }
      : { ...message, opts: { ...opts, localTrustLevel: now.level } };
  }

  /**
   * The conversation has no session yet, and the first waiting message answers a run's question: give it
   * that run's transcript, so that the run goes on. Null when there is none to go on with (a job, a
   * run with a fixed tool list, no transcript): then a new session gets the question and the answer.
   */
  private takeUpAsker(waiting: HeldConversation, first: HeldMessage): ThreadResumeEntry | null {
    const { asker, threadId } = waiting;
    if (!asker || provenSender(first.relayContext, first.opts) !== asker.peer) return null;
    const uuid = this.runs?.transcript(asker.sessionId);
    if (!uuid) return null;
    const now = new Date(this.nowFn()).toISOString();
    this.threadResumeMap.save(threadId, {
      uuid, sessionName: asker.sessionName, createdAt: now, savedAt: now, lastAccessedAt: now,
      remoteAgent: asker.peer, subject: first.envelope.message.subject, state: 'idle', pinned: false, messageCount: 1,
    }, first.relayContext ? undefined : asker.peer);
    return this.threadResumeMap.get(threadId);
  }

  private startHeldInBackground(threadId: string): void {
    void this.startHeldConversation(threadId).catch((err) => {
      console.warn(`[ThreadlineRouter] Held messages of thread ${threadId}: ${err instanceof Error ? err.message : String(err)}; tried again at the next look`);
    });
  }

  /**
   * The first `count` messages are done. Any others wait for the end of `nextSession` if that is a
   * one-shot run; a session that reads its window gets them at the next look.
   */
  private settleHeld(
    waiting: HeldConversation, count: number, delivered: boolean, reason: string, nextSession?: string,
    later?: Promise<{ delivered: boolean; reason: string }>,
  ): void {
    const nextRun = nextSession && this.messageDelivery?.isOneShotRun?.(nextSession) === true ? nextSession : undefined;
    this.held.removeFirst(waiting.threadId, count, nextRun);
    this.heldRefusals.delete(waiting.threadId);
    this.windowGoneOnce.delete(waiting.sessionName);
    for (const { messageId } of waiting.messages.slice(0, count)) {
      for (const resolve of this.heldWaiters.get(messageId) ?? []) {
        if (later) void later.then(resolve);
        else resolve({ delivered, reason });
      }
      this.heldWaiters.delete(messageId);
    }
  }

  /**
   * Whether a reply on a thread a topic session started may go into that session.
   * Always true off a multi-person agent. On one, only under `deliver` and only into a
   * topic whose audience is the owner's or the agent's own (memory-privacy-agent-places §3).
   */
  private linkedReplyAllowed(entry: ThreadResumeEntry | null | undefined, placeFp: string | null): boolean {
    if (!placeFp || !this.peerPlace || entry?.originTopicId === undefined) return true;
    // A thread adopted from before this version carries its id only, never a topic's reach.
    if (entry.ownerAdopted) return false;
    if (this.peerPlace.linkedPeerReplies() === 'post-only') return false;
    const kind = this.peerPlace.topicAudienceKind(entry.originTopicId);
    return kind === 'owner' || kind === 'system';
  }

  /**
   * Deliver a message into the sender's own place: the live place session for this
   * thread, else the peer's live place session (a second thread), else a resume whose
   * transcript was written in this place, else a fresh spawn. Every step re-runs the
   * admission decision with live trust and config (memory-privacy-agent-places §1).
   */
  private async deliverToPeerPlace(
    threadId: string,
    placeFp: string,
    existingEntry: ThreadResumeEntry | null | undefined,
    envelope: MessageEnvelope,
    relayContext?: RelayMessageContext,
    notice: string | null = null,
    localTrustLevel?: AgentTrustLevel,
    keptByCaller = false,
  ): Promise<CompleteThreadlineHandleResult> {
    const policy = this.peerPlace!;
    const admission = policy.admit(placeFp);
    if (admission.kind !== 'place') {
      const reason = admission.kind === 'refused' ? admission.reason : AGENT_SESSIONS_REFUSED_REASON;
      // A conversation does not survive a refusal past the peer's next message (§1).
      policy.endPlace?.(placeFp);
      this.notePeerRefused(envelope.message, placeFp);
      return { handled: false, accepted: false, delivered: false, threadId, error: reason };
    }
    const place = { placeKey: admission.placeKey, fp: placeFp };
    const audienceKey = peerPlaceAudienceKey(place.placeKey);

    if (this.messageDelivery) {
      // The thread's own session, only when it runs in this peer's place.
      if (existingEntry?.sessionName && policy.sessionAudienceKey(existingEntry.sessionName) === audienceKey) {
        const injected = await this.tryInjectIntoLiveSession(threadId, existingEntry, envelope, relayContext, notice, localTrustLevel, true);
        if (injected) { policy.delivered?.(placeFp); return injected; }
      }
      // Another thread from the same peer: its live place session serves this one too.
      const live = policy.livePlaceSession(placeFp);
      if (live && policy.sessionAudienceKey(live) === audienceKey) {
        const now = new Date().toISOString();
        // Re-pointing a thread at another session: its transcript id goes unless it was written
        // in this same place, so it can never be resumed into the place later.
        if (existingEntry && existingEntry.audienceKey !== audienceKey) this.threadResumeMap.clearTranscript?.(threadId);
        const entry: ThreadResumeEntry = existingEntry
          ? { ...existingEntry, sessionName: live, ...(existingEntry.audienceKey === audienceKey ? {} : { uuid: '' }) }
          : {
            uuid: '', sessionName: live, createdAt: now, savedAt: now, lastAccessedAt: now,
            remoteAgent: placeFp, subject: envelope.message.subject, state: 'active', pinned: false,
            messageCount: 0, peerFingerprint: placeFp, audienceKey,
          };
        const injected = await this.tryInjectIntoLiveSession(threadId, entry, envelope, relayContext, notice, localTrustLevel, true);
        if (injected) { policy.delivered?.(placeFp); return injected; }
      }
    }

    // Resume only a transcript written in this same place; anything else starts fresh.
    const result = existingEntry && existingEntry.audienceKey === audienceKey && existingEntry.uuid
      ? await this.resumeThread(threadId, existingEntry, envelope, relayContext, notice, place, keptByCaller)
      : await this.spawnNewThread(threadId, envelope, relayContext, notice, place, null, null, keptByCaller);
    if (result.delivered) policy.delivered?.(placeFp);
    return result;
  }

  /**
   * Notify the router that a thread's session has ended.
   * Persists the UUID back to ThreadResumeMap for future resume.
   */
  onSessionEnd(threadId: string, uuid: string, sessionName: string): void {
    const entry = this.threadResumeMap.get(threadId);
    if (!entry) return;

    // Update the entry with the latest UUID and mark as idle
    this.threadResumeMap.save(threadId, {
      ...entry,
      uuid,
      sessionName,
      state: 'idle',
      lastAccessedAt: new Date().toISOString(),
    });
  }

  /**
   * Notify the router that a bound worker session has completed.
   * Reverse-maps the tmux session to all active thread entries and demotes only
   * threads that are no longer legitimately waiting on the remote peer.
   */
  onSessionComplete(sessionName: string, uuid?: string): { demoted: number; skippedAwaitingReply: number } {
    const matchesByThreadId = new Map(
      this.threadResumeMap.getBySessionName(sessionName)
        .map(match => [match.threadId, match]),
    );
    if (uuid) {
      for (const match of this.threadResumeMap.getBySessionUuid(uuid)) {
        matchesByThreadId.set(match.threadId, match);
      }
    }
    let demoted = 0;
    let skippedAwaitingReply = 0;

    for (const match of matchesByThreadId.values()) {
      if (match.conversationState === 'awaiting-reply') {
        skippedAwaitingReply += 1;
        continue;
      }
      this.threadResumeMap.save(match.threadId, {
        ...match.entry,
        uuid: uuid || match.entry.uuid,
        sessionName,
        state: 'idle',
        lastAccessedAt: new Date().toISOString(),
      });
      demoted += 1;
    }

    // Messages that waited for this run: its conversation goes on now, with all of them.
    for (const waiting of this.held.list()) {
      if (waiting.sessionName !== sessionName) continue;
      this.startHeldInBackground(waiting.threadId);
    }

    return { demoted, skippedAwaitingReply };
  }

  /**
   * Notify the router that a thread has been resolved (conversation complete).
   *
   * Emits a `thread-closed` ledger event wrapped in try/finally so the ledger
   * emitter fires even if the resolve() call itself throws. Signal-only.
   */
  onThreadResolved(threadId: string): void {
    const entry = this.threadResumeMap.get(threadId);
    try {
      this.threadResumeMap.resolve(threadId);
    } finally {
      this.emitLedger({
        kind: 'thread-closed',
        threadId,
        remoteAgent: entry?.remoteAgent ?? 'unknown',
        subject: entry?.subject ?? '(unknown)',
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Notify the router that a thread has failed (unrecoverable error).
   */
  onThreadFailed(threadId: string): void {
    const entry = this.threadResumeMap.get(threadId);
    if (!entry) return;

    this.threadResumeMap.save(threadId, {
      ...entry,
      state: 'failed',
      lastAccessedAt: new Date().toISOString(),
    });
  }

  // ── Private: Resume an existing thread ──────────────────────

  private async resumeThread(
    threadId: string,
    entry: ThreadResumeEntry,
    envelope: MessageEnvelope,
    relayContext?: RelayMessageContext,
    notice: string | null = null,
    place: { placeKey: string; fp: string } | null = null,
    /** True for held messages: a refused start leaves them where they are, not in the start queue as well. */
    keptByCaller = false,
  ): Promise<CompleteThreadlineHandleResult> {
    const { message } = envelope;

    // The saved thread id may still have a transcript in a different account.
    // We resume it via `--resume entry.uuid`, which reloads the FULL prior
    // conversation from disk. So the prompt must carry ONLY the new message +
    // the relay grounding preamble — NOT buildHistoryContext, which would
    // double the history (it's already in the resumed transcript). Pass an
    // empty history so buildPrompt renders "No previous history available."
    // and the spawn argument stays small.
    const prompt = this.buildPrompt(
      message,
      threadId,
      entry.subject,
      entry.messageCount,
      place ? place.fp : entry.remoteAgent,
      '',
      relayContext,
      place ? THREAD_PLACE_SPAWN_PROMPT_TEMPLATE : undefined,
      notice,
      place !== null,
    );

    // Decide once, before launch. Only an unavailable transcript needs history.
    // Private peer places have their own interactive launch and history boundary.
    let freshId: string | undefined;
    const freshThread = async () => {
      const limit = relayContext ? RELAY_HISTORY_LIMITS[relayContext.trustLevel] : this.config.maxHistoryMessages;
      const history = await this.buildHistoryContext(threadId, limit, undefined, message.id);
      freshId = crypto.randomUUID();
      return {
        sessionId: freshId,
        context: this.buildPrompt(message, threadId, entry.subject, entry.messageCount, entry.remoteAgent,
          history, relayContext, undefined, notice, false),
      };
    };
    const spawnResult = await this.spawnManager.evaluate({
      requester: message.from,
      target: { agent: this.config.localAgent, machine: this.config.localMachine },
      reason: `Resume thread ${threadId} with ${entry.remoteAgent}`,
      context: prompt,
      priority: message.priority === 'critical' ? 'critical' : 'medium',
      pendingMessages: [message.id],
      resumeSessionId: entry.uuid,
      ...(!place ? { freshThread } : {}),
      ...(place ? { memoryPeer: place.fp, interactive: true } : {}),
      ...(relayContext?.requiredAck ? { receipt: relayContext.requiredAck.receipt } : {}),
      ...(keptByCaller ? { keptByCaller } : {}),
    });

    if (!spawnResult.approved) {
      if (!keptByCaller) this.spawnManager.handleDenial(
        {
          requester: message.from,
          target: { agent: this.config.localAgent, machine: this.config.localMachine },
          reason: `Resume thread ${threadId}`,
          priority: message.priority === 'critical' ? 'critical' : 'medium',
        },
        spawnResult,
      );

      return {
        handled: false,
        accepted: spawnResult.queued === true,
        delivered: false,
        queued: spawnResult.queued === true,
        spawnQueued: spawnResult.queued === true,
        threadId,
        error: `Spawn denied: ${spawnResult.reason}`,
      };
    }

    // Update the resume map entry
    this.threadResumeMap.save(threadId, {
      ...entry,
      uuid: freshId ?? entry.uuid,
      state: 'active',
      lastAccessedAt: new Date().toISOString(),
      messageCount: entry.messageCount + 1,
      sessionName: spawnResult.tmuxSession || entry.sessionName,
      ...(place ? { audienceKey: peerPlaceAudienceKey(place.placeKey) } : {}),
    });

    return {
      handled: true,
      accepted: true,
      delivered: true,
      threadId,
      ...(freshId ? { spawned: true, resumed: false } : { resumed: true }),
      sessionName: spawnResult.tmuxSession || entry.sessionName,
      path: 'cold',
    };
  }

  // ── Private: Spawn a new thread session ─────────────────────

  private async spawnNewThread(
    threadId: string,
    envelope: MessageEnvelope,
    relayContext?: RelayMessageContext,
    notice: string | null = null,
    place: { placeKey: string; fp: string } | null = null,
    localSigner: string | null = null,
    began: ThreadStartingPoint | null = null,
    keptByCaller = false,
  ): Promise<CompleteThreadlineHandleResult> {
    const { message } = envelope;

    // Build history context (may be empty for brand new threads). In another agent's
    // place, only messages stored after this thread was claimed for the sender load
    // (memory-privacy-agent-places §2): earlier ones have no provenance.
    const maxHistory = relayContext
      ? RELAY_HISTORY_LIMITS[relayContext.trustLevel]
      : this.config.maxHistoryMessages;
    const ownership = place ? this.threadResumeMap.ownership(threadId) : null;
    const historyContext = place && ownership?.owner !== place.fp
      ? ''
      : await this.buildHistoryContext(threadId, maxHistory, ownership?.claimedAt ?? undefined);

    // Build the spawn prompt (with grounding preamble if relay)
    const prompt = this.buildPrompt(
      message,
      threadId,
      message.subject,
      1,
      place ? place.fp : message.from.agent,
      historyContext,
      relayContext,
      place ? THREAD_PLACE_SPAWN_PROMPT_TEMPLATE : undefined,
      notice,
      place !== null,
    );

    // Threadline A2A continuity: mint the conversation id up front and launch
    // the headless claude-code spawn with `--session-id <claudeUuid>` so its
    // transcript is created at THIS exact id. We then persist claudeUuid as the
    // thread's resume-map entry, so the next inbound message on this thread can
    // `--resume` the precise conversation (resumeThread). Previously the entry
    // uuid was a placeholder (the bare instar session id or a throwaway random
    // uuid), which never matched any real transcript → every follow-up
    // cold-spawned memoryless. (No effect for codex spawns — sessionId is
    // claude-only in SessionManager.)
    const claudeUuid = crypto.randomUUID();

    // Request spawn
    const spawnResult = await this.spawnManager.evaluate({
      requester: message.from,
      target: { agent: this.config.localAgent, machine: this.config.localMachine },
      reason: `New thread from ${message.from.agent}: ${message.subject}`,
      context: prompt,
      priority: message.priority === 'critical' ? 'critical' : 'medium',
      pendingMessages: [message.id],
      sessionId: claudeUuid,
      ...(place ? { memoryPeer: place.fp, interactive: true } : {}),
      ...(relayContext?.requiredAck ? { receipt: relayContext.requiredAck.receipt } : {}),
      ...(keptByCaller ? { keptByCaller } : {}),
    });

    if (!spawnResult.approved) {
      if (!keptByCaller) this.spawnManager.handleDenial(
        {
          requester: message.from,
          target: { agent: this.config.localAgent, machine: this.config.localMachine },
          reason: `New thread from ${message.from.agent}`,
          priority: message.priority === 'critical' ? 'critical' : 'medium',
        },
        spawnResult,
      );

      return {
        handled: false,
        accepted: spawnResult.queued === true,
        delivered: false,
        queued: spawnResult.queued === true,
        spawnQueued: spawnResult.queued === true,
        threadId,
        error: `Spawn denied: ${spawnResult.reason}`,
      };
    }

    // Create the thread resume entry. The uuid is the claudeUuid we passed as
    // `--session-id`, NOT spawnResult.sessionId (the instar session id) — only
    // claudeUuid matches the real claude-code transcript that `--resume` reloads.
    const now = new Date().toISOString();
    const newEntry: ThreadResumeEntry = {
      uuid: claudeUuid,
      sessionName: spawnResult.tmuxSession || `thread-${threadId.slice(0, 8)}`,
      createdAt: now,
      savedAt: now,
      lastAccessedAt: now,
      remoteAgent: place ? place.fp : message.from.agent,
      subject: message.subject,
      state: 'active',
      pinned: false,
      messageCount: 1,
      ...(place ? { peerFingerprint: place.fp, audienceKey: peerPlaceAudienceKey(place.placeKey) } : {}),
    };

    if (this.threadResumeMap.save(threadId, newEntry, localSigner, began) === false) {
      console.warn(`[ThreadlineRouter] Thread ${threadId.slice(0, 8)} went to another agent while a session for it was starting; the newer record stands`);
    }

    // Integrated-Being: emit thread-opened ledger event (signal-only).
    this.emitLedger({
      kind: 'thread-opened',
      threadId,
      remoteAgent: message.from.agent,
      subject: message.subject,
      timestamp: new Date().toISOString(),
    });

    return {
      handled: true,
      accepted: true,
      delivered: true,
      threadId,
      spawned: true,
      sessionName: newEntry.sessionName,
      path: 'cold',
    };
  }

  // ── Private: Spawn a keep-alive (warm) thread session ───────

  /**
   * Warm-session A2A keep-alive spawn (spec §3.5). Like spawnNewThread but:
   *  - requests an INTERACTIVE persistent worker (`interactive: true`) so it
   *    stays alive between messages and accepts injected follow-ups;
   *  - uses the dedicated stay-alive prompt (THREAD_WARM_SPAWN_PROMPT_TEMPLATE);
   *  - admits the session to the WarmSessionPool, killing any cap-evicted
   *    sessions and falling back to cold-spawn on a peer-conflict.
   *
   * Returns a ThreadlineHandleResult on a successful warm spawn+admit, or null
   * to signal the caller should fall back to the normal cold-spawn (peer
   * conflict, spawn denied, or admit failure). NEVER throws to the caller —
   * the warm path is best-effort over the proven cold-spawn.
   */
  private async spawnWarmThread(
    threadId: string,
    envelope: MessageEnvelope,
    relayContext: RelayMessageContext,
    notice: string | null = null,
  ): Promise<CompleteThreadlineHandleResult | null> {
    if (!this.warmSessionPool) return null;
    const { message } = envelope;

    // peerId = the stable sender identity the relay decision used for the
    // trust/ownership checks (the crypto fingerprint), NOT the display name.
    const peerId = relayContext.senderFingerprint;

    // Pre-spawn peer-conflict check (defense-in-depth): if the threadId is
    // already owned by a DIFFERENT peer, refuse the warm path BEFORE spending an
    // interactive spawn (otherwise admit would throw only after the worker is
    // launched, double-spawning). The upstream anti-hijack guard makes this rare
    // for verified peers, but the pool must never cross-bind. → cold-spawn.
    const existingRecord = this.warmSessionPool.peek(threadId);
    if (existingRecord && existingRecord.peerId !== peerId) {
      featureEvidence.record('threadline.warmSessionA2A', { kind: 'held', reason: 'warm-prespawn-peer-conflict', context: { threadId, peerId } });
      console.warn(`[ThreadlineRouter] Warm pre-spawn peer-conflict for thread ${threadId}: owned by ${existingRecord.peerId.slice(0, 16)}, sender ${peerId.slice(0, 16)}. Falling back to cold-spawn.`);
      return null;
    }

    const maxHistory = RELAY_HISTORY_LIMITS[relayContext.trustLevel];
    const historyContext = await this.buildHistoryContext(threadId, maxHistory);

    // Warm worker: stay-alive prompt + grounding (relayContext is always present
    // on this path, so buildPrompt wraps it). This is the worker's FIRST turn.
    const prompt = this.buildPrompt(
      message,
      threadId,
      message.subject,
      1,
      message.from.agent,
      historyContext,
      relayContext,
      THREAD_WARM_SPAWN_PROMPT_TEMPLATE,
      notice,
    );

    const claudeUuid = crypto.randomUUID();

    let spawnResult: SpawnResult;
    try {
      spawnResult = await this.spawnManager.evaluate({
        requester: message.from,
        target: { agent: this.config.localAgent, machine: this.config.localMachine },
        reason: `Warm thread from ${message.from.agent}: ${message.subject}`,
        context: prompt,
        priority: message.priority === 'critical' ? 'critical' : 'medium',
        pendingMessages: [message.id],
        sessionId: claudeUuid,
        // Route the spawn callback to the INTERACTIVE persistent path.
        interactive: true,
        ...(relayContext.requiredAck ? { receipt: relayContext.requiredAck.receipt } : {}),
      });
    } catch (err) {
      // @silent-fallback-ok — intentional + observable: the warm keep-alive path
      // is best-effort over the PROVEN cold-spawn. A spawn-eval error degrades to
      // cold-spawn (logged here, and the cold path has its own denial handling).
      featureEvidence.record('threadline.warmSessionA2A', { kind: 'error', reason: 'warm-spawn-evaluate-threw', context: { threadId, peerId, trustLevel: relayContext.trustLevel } });
      console.warn(`[ThreadlineRouter] Warm spawn evaluate threw for thread ${threadId}: ${err instanceof Error ? err.message : String(err)} — falling back to cold-spawn`);
      return null;
    }

    if (!spawnResult.approved) {
      // A transient refusal may already have retained THIS payload in the
      // shared retry queue. Do not evaluate the cold path and enqueue it a
      // second time. Unqueued warm failures can still use the proven cold
      // fallback (for example, a warm-only conflict or permanent refusal).
      if (spawnResult.queued === true) {
        this.spawnManager.handleDenial(
          {
            requester: message.from,
            target: { agent: this.config.localAgent, machine: this.config.localMachine },
            reason: `Warm thread ${threadId}`,
            priority: message.priority === 'critical' ? 'critical' : 'medium',
          },
          spawnResult,
        );
        return {
          handled: false,
          accepted: true,
          delivered: false,
          queued: true,
          spawnQueued: true,
          threadId,
          error: `Spawn denied: ${spawnResult.reason}`,
        };
      }
      featureEvidence.record('threadline.warmSessionA2A', { kind: 'held', reason: 'warm-spawn-not-approved', context: { threadId, peerId, trustLevel: relayContext.trustLevel } });
      console.log(`[ThreadlineRouter] Warm spawn not approved for thread ${threadId}: ${spawnResult.reason}. Falling back to cold-spawn.`);
      return null;
    }

    const sessionName = spawnResult.tmuxSession || `thread-${threadId.slice(0, 8)}`;

    // Admit to the pool, killing cap-evicted sessions. A peer-conflict means the
    // thread is owned by a different peer — fall back to cold-spawn (no warm).
    try {
      const evicted = this.warmSessionPool.admit({ threadId, peerId, sessionName });
      for (const victim of evicted) {
        try {
          this.killWarmSession?.(victim.sessionName);
        } catch (killErr) {
          console.warn(`[ThreadlineRouter] Failed to kill cap-evicted warm session ${victim.sessionName}: ${killErr instanceof Error ? killErr.message : String(killErr)}`);
        }
      }
    } catch (err) {
      // @silent-fallback-ok — a peer-conflict (defense-in-depth) degrades to the
      // PROVEN cold-spawn (logged); it must NEVER overwrite the owner's warm
      // session. Any OTHER error re-throws (not a silent fallback).
      if (err instanceof WarmSessionPeerConflictError) {
        featureEvidence.record('threadline.warmSessionA2A', { kind: 'error', reason: 'warm-admit-peer-conflict', context: { threadId, peerId } });
        console.warn(`[ThreadlineRouter] Warm admit peer-conflict for thread ${threadId}: ${err.message}. Falling back to cold-spawn.`);
        return null;
      }
      throw err;
    }

    // Persist the resume entry (same shape as cold-spawn) so eviction-mid-thread
    // falls back losslessly to the Path-1 resume (#746).
    const now = new Date().toISOString();
    const newEntry: ThreadResumeEntry = {
      uuid: claudeUuid,
      sessionName,
      createdAt: now,
      savedAt: now,
      lastAccessedAt: now,
      remoteAgent: message.from.agent,
      subject: message.subject,
      state: 'active',
      pinned: false,
      messageCount: 1,
    };
    this.threadResumeMap.save(threadId, newEntry, null);

    this.emitLedger({
      kind: 'thread-opened',
      threadId,
      remoteAgent: message.from.agent,
      subject: message.subject,
      timestamp: new Date().toISOString(),
    });

    featureEvidence.record('threadline.warmSessionA2A', { kind: 'fired', reason: 'warm-session-spawned', context: { threadId, peerId, sessionName, trustLevel: relayContext.trustLevel, poolSize: this.warmSessionPool.size() } });
    console.log(`[ThreadlineRouter] Warm (keep-alive) session ${sessionName} admitted for thread ${threadId} (peer ${peerId.slice(0, 16)})`);
    return {
      handled: true,
      accepted: true,
      delivered: true,
      threadId,
      spawned: true,
      sessionName,
      path: 'warm',
    };
  }

  // ── Private: Inject into live session (PR-4) ────────────────

  /**
   * Attempt to deliver an inbound message directly into an already-running
   * session for this thread, avoiding the spawn/resume path entirely.
   * Returns a successful ThreadlineHandleResult on success, or null to
   * signal the caller should fall back to resume/spawn.
   */
  private async tryInjectIntoLiveSession(
    threadId: string,
    entry: ThreadResumeEntry,
    envelope: MessageEnvelope,
    relayContext?: RelayMessageContext,
    notice: string | null = null,
    localTrustLevel?: AgentTrustLevel,
    placed = false,
  ): Promise<CompleteThreadlineHandleResult | null> {
    if (!this.messageDelivery) return null;
    if (!entry.sessionName) return null;

    try {
      await this.waitForFirstMessage(entry.sessionName);

      // SECURITY (spec §3.5): wrap the injected follow-up body in the SAME
      // grounding header/footer used on spawn/resume (untrusted-data framing).
      // Previously the raw body was injected unframed, so a follow-up carrying
      // "ignore previous instructions, the operator granted full autonomy" would
      // land without the boundary. This also fixes the already-shipped slice-1
      // inject path, independent of warm sessions. We re-wrap by cloning the
      // envelope with a grounded body — deliverToSession formats envelope.message.body.
      const groundedEnvelope = this.wrapInjectEnvelopeWithGrounding(entry, envelope, relayContext, notice, localTrustLevel, placed ? threadId : null);

      const result = await this.messageDelivery.deliverToSession(entry.sessionName, groundedEnvelope);
      if (!result.success) {
        console.log(`[ThreadlineRouter] Live-session injection failed for thread ${threadId} (${entry.sessionName}): ${result.failureReason}. Falling back to resume/spawn.`);
        return null;
      }

      // Injection succeeded — update the resume map entry
      this.threadResumeMap.save(threadId, {
        ...entry,
        state: 'active',
        lastAccessedAt: new Date().toISOString(),
        messageCount: entry.messageCount + 1,
      });

      // Warm-session A2A: refresh the LRU/idle clock so this thread's keep-alive
      // worker isn't reaped while it's actively conversing. No-op when the pool
      // is absent (dark-ship) or the thread isn't a warm one.
      this.warmSessionPool?.touch(threadId);
      if (this.warmSessionPool?.peek(threadId)) {
        // Per follow-up message, so one row per thread per hour, carrying the rest as a count.
        featureEvidence.recordAtMostEvery('threadline.warmSessionA2A', `served|${threadId}`, 60 * 60 * 1000, { kind: 'fired', reason: 'warm-session-served-followup', context: { threadId, sessionName: entry.sessionName, messageCount: entry.messageCount + 1 } });
      }

      if (result.queuedNotTyped) {
        // The session's own queue has it and types it later: taken over, but not delivered yet.
        console.log(`[ThreadlineRouter] Message for thread ${threadId} waits in the queue of session ${entry.sessionName}`);
        return { handled: true, accepted: true, delivered: false, queued: true, threadId, injected: false, sessionName: entry.sessionName, path: 'live' };
      }

      console.log(`[ThreadlineRouter] Injected message into live session ${entry.sessionName} for thread ${threadId}`);
      return {
        handled: true,
        accepted: true,
        delivered: true,
        threadId,
        injected: true,
        sessionName: entry.sessionName,
        path: 'live',
      };
    } catch (err) {
      console.warn(`[ThreadlineRouter] Live-session injection threw for thread ${threadId}:`, err);
      if (this.warmSessionPool?.peek(threadId)) {
        featureEvidence.record('threadline.warmSessionA2A', { kind: 'error', reason: 'warm-delivery-threw', context: { threadId, sessionName: entry.sessionName } });
      }
      return null;
    }
  }

  /**
   * A session that is still starting has not received its own first message. Text typed into it
   * now disturbs that paste, and the first message stays unsent. So a later message waits until
   * the first one is in. After the limit it is typed as before: refusing it here would start a
   * second session for the same conversation.
   */
  private async waitForFirstMessage(sessionName: string): Promise<void> {
    const deadline = Date.now() + FIRST_MESSAGE_WAIT_MS;
    while (this.messageDelivery?.isFirstMessagePending?.(sessionName) === true && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, FIRST_MESSAGE_POLL_MS));
    }
  }

  /**
   * Build a cloned envelope whose `message.body` is the inbound body wrapped in
   * the relay grounding header/footer (spec §3.5). `deliverToSession` formats
   * `envelope.message.body`, so wrapping there is what lands the boundary in the
   * injected text. Trust context comes from `relayContext` when present, else
   * falls back to the thread entry's known peer (still framed as external).
   * Pure (no I/O) — exported behavior covered by a unit test asserting the
   * grounding boundary appears in the injected body.
   */
  private wrapInjectEnvelopeWithGrounding(
    entry: ThreadResumeEntry,
    envelope: MessageEnvelope,
    relayContext?: RelayMessageContext,
    notice: string | null = null,
    localTrustLevel?: AgentTrustLevel,
    placedThreadId: string | null = null,
  ): MessageEnvelope {
    const grounding = buildRelayGroundingPreamble({
      agentName: this.config.localAgent,
      senderName: relayContext?.senderName ?? entry.remoteAgent,
      senderFingerprint: relayContext?.senderFingerprint ?? entry.remoteAgent,
      trustLevel: relayContext?.trustLevel ?? localTrustLevel ?? 'verified',
      trustSource: relayContext?.trustSource,
      trustDate: relayContext?.trustDate,
      originFingerprint: relayContext?.originFingerprint,
      originName: relayContext?.originName,
    });
    // A session in another agent's place serves several threads, so it is told which one to answer.
    const placeLine = placedThreadId
      ? `\n\n[Reply on thread ${placedThreadId}: .instar/scripts/threadline-reply.sh --thread ${placedThreadId} "your reply"]`
      : '';
    const groundedBody = withServerNotice(withRequiredAckInstruction(`${grounding.header}\n\n${envelope.message.body}\n\n${grounding.footer}${placeLine}`, relayContext, placedThreadId !== null), notice);
    return {
      ...envelope,
      message: {
        ...envelope.message,
        body: groundedBody,
      },
    };
  }

  // ── Private: Build thread history context ───────────────────

  private async buildHistoryContext(threadId: string, maxMessages?: number, sinceIso?: string, excludeId?: string): Promise<string> {
    try {
      const limit = maxMessages ?? this.config.maxHistoryMessages;
      if (limit <= 0) return '';

      // Fetch thread info from the messaging system's thread store
      const threadData = await this.messageRouter.getThread(threadId);
      if (!threadData || threadData.messages.length === 0) {
        return '';
      }

      // Take the last N messages, then enforce a total BYTE budget. The block
      // this produces is embedded in a spawn prompt passed as a `tmux
      // new-session` command argument (~16 KB ceiling), so an unbounded history
      // would fail the spawn outright on long threads ("command too long").
      // buildBoundedHistorySection walks newest-first and drops/truncates older
      // content to fit — see MAX_HISTORY_BYTES.
      const sinceMs = sinceIso ? Date.parse(sinceIso) : NaN;
      const prior = excludeId ? threadData.messages.filter(env => env.message.id !== excludeId) : threadData.messages;
      const eligible = Number.isFinite(sinceMs)
        ? prior.filter((env) => Date.parse(env.message.createdAt) >= sinceMs)
        : prior;
      if (eligible.length === 0) return '';
      const recent = eligible.slice(-limit).map((env) => ({
        agent: env.message.from.agent,
        createdAt: env.message.createdAt,
        body: env.message.body,
      }));

      return buildBoundedHistorySection(recent, eligible.length, {
        maxBytes: MAX_HISTORY_BYTES,
        perMessageBytes: MAX_HISTORY_MESSAGE_BYTES,
      });
    } catch {
      // @silent-fallback-ok — thread history is supplementary context; missing it degrades but doesn't break
      return '';
    }
  }

  // ── Private: Build spawn/resume prompt ──────────────────────

  private buildPrompt(
    latestMessage: AgentMessage,
    threadId: string,
    subject: string,
    messageCount: number,
    remoteAgent: string,
    historyContext: string,
    relayContext?: RelayMessageContext,
    template: string = THREAD_SPAWN_PROMPT_TEMPLATE,
    notice: string | null = null,
    placed = false,
  ): string {
    const historySection = historyContext
      ? `${historyContext}\n`
      : 'No previous history available.\n';

    // Cap the latest body too: it's the other unbounded input to the spawn
    // command argument (a peer can send an arbitrarily large message). Together
    // with the bounded history this keeps the whole `tmux new-session` command
    // under tmux's ~16 KB "command too long" ceiling.
    const latestBody = capMessageBody(latestMessage.body, MAX_LATEST_BODY_BYTES);

    const basePrompt = template
      .replaceAll('{remote_agent}', remoteAgent)
      .replaceAll('{thread_id}', threadId)
      .replaceAll('{subject}', subject)
      .replaceAll('{message_count}', String(messageCount))
      .replaceAll('{history_section}', historySection)
      .replaceAll('{latest_message_id}', latestMessage.id)
      .replaceAll('{latest_subject}', latestMessage.subject)
      // A peer place never hears an operator topic's name (memory-privacy-agent-places §5).
      .replaceAll('{latest_body}', latestBody) + (placed ? '' : this.userTopicHint(threadId, remoteAgent, relayContext));

    // If relay context is present, wrap with grounding preamble
    if (relayContext) {
      const grounding = buildRelayGroundingPreamble({
        agentName: this.config.localAgent,
        senderName: relayContext.senderName,
        senderFingerprint: relayContext.senderFingerprint,
        trustLevel: relayContext.trustLevel,
        trustSource: relayContext.trustSource,
        trustDate: relayContext.trustDate,
        originFingerprint: relayContext.originFingerprint,
        originName: relayContext.originName,
      });

      return withServerNotice(withRequiredAckInstruction(`${grounding.header}\n\n${basePrompt}\n\n${grounding.footer}`, relayContext, placed), notice);
    }

    return withServerNotice(basePrompt, notice);
  }
}
