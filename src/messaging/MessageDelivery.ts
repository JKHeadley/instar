/**
 * MessageDelivery — safe tmux message injection.
 *
 * Checks injection safety (process whitelist, human input detection)
 * before delivering messages to Claude sessions via
 * tmux send-keys. Implements per-session delivery mutex for FIFO ordering.
 */

/** Actual in-process ownership, released after outcome persistence even on failure.
 * A durable typing marker alone never means that an attempt is still running.
 */
export interface DeliveryAttemptClaim { readonly messageId: string; readonly token: symbol; release(): void; }
const activeDeliveryAttempts = new Map<string, symbol>();
export function isDeliveryAttemptActive(messageId: string): boolean { return activeDeliveryAttempts.has(messageId); }
export function ownsDeliveryAttempt(claim: DeliveryAttemptClaim | undefined, messageId: string): boolean {
  return !!claim && claim.messageId === messageId && activeDeliveryAttempts.get(messageId) === claim.token;
}
export function beginDeliveryAttempt(messageId: string): DeliveryAttemptClaim | null {
  if (activeDeliveryAttempts.has(messageId)) return null;
  const token = Symbol(messageId); activeDeliveryAttempts.set(messageId, token);
  return { messageId, token, release: () => { if (activeDeliveryAttempts.get(messageId) === token) activeDeliveryAttempts.delete(messageId); } };
}

import { HOLDER_RETRY_WINDOW_MS } from './types.js';
import type {
  MessageEnvelope,
  AgentMessage,
  InjectionSafety,
  IMessageDelivery,
  DeliveryResult,
  MessageThread,
} from './types.js';
import { ALLOWED_INJECTION_PROCESSES } from './types.js';

/**
 * Accepted by the receiving session's own delivery queue and not typed yet (CMT-2795). The stored phase is
 * `delivered`, because custody was handed over; a sender who asks is told `queued`.
 */
export function waitsInQueue(delivery: Pick<MessageEnvelope['delivery'], 'phase' | 'transitions'>): boolean {
  return delivery.phase === 'delivered'
    && delivery.transitions.filter((t) => t.to === 'delivered').at(-1)?.reason?.includes('not typed yet') === true;
}
import { MessageFormatter } from './MessageFormatter.js';
import { PEER_PLACE_SESSION_MARKER } from '../users/peerPlaceAdmission.js';

/** Interface for tmux operations — injectable for testing */
export interface TmuxOperations {
  getForegroundProcess(tmuxSession: string): string | Promise<string>;
  isSessionAlive(tmuxSession: string): boolean;
  /** True when this foreground process is an agent program: then the session is alive and need not be asked again. */
  isAgentProgram?(foregroundProcess: string): boolean;
  /** Synchronous incarnation check immediately before injection, after all awaits. */
  currentSessionGeneration?(tmuxSession: string): string | null;
  acceptsDuplicateReport?(tmuxSession: string, topic: number): boolean;
  isSessionGeneration?(tmuxSession: string, sessionId: string): boolean;
  hasActiveHumanInput(tmuxSession: string): boolean;
  sendKeys(tmuxSession: string, text: string, onSubmitted?: () => void): boolean;
  /** True when the last accepted sendKeys for this session queued the text instead of typing it. Read once. */
  consumeQueuedNotTyped?(tmuxSession: string): boolean;
  /** True when the last sendKeys for this session was refused before anything was typed. Read once (CMT-2792). */
  consumeRefusedBeforeTyping?(tmuxSession: string): boolean;
  /** True while a starting session's own first message is not in yet. */
  isFirstMessagePending?(tmuxSession: string): boolean;
  /** True for a one-shot run: it never reads what is typed into its window. */
  isOneShotRun?(tmuxSession: string): boolean;
  /**
   * Called once after a confirmed send (Project Momentum S11 §5: the message joins the session's current turn for the
   * `purposeReplyOf` reply link). Metadata only: it can never change the delivery result.
   */
  onDelivered?(tmuxSession: string, messageId: string, sender: AgentMessage['from']): void;
}

export class MessageDelivery implements IMessageDelivery {
  private readonly formatter: MessageFormatter;
  private readonly tmux: TmuxOperations;
  /** The last delivery per session: the question before typing takes time, and a later letter must not overtake. */
  private readonly turns = new Map<string, Promise<unknown>>();

  constructor(formatter: MessageFormatter, tmux: TmuxOperations) {
    this.formatter = formatter;
    this.tmux = tmux;
  }

  isFirstMessagePending(tmuxSession: string): boolean {
    return this.tmux.isFirstMessagePending?.(tmuxSession) === true;
  }

  isOneShotRun(tmuxSession: string): boolean {
    return this.tmux.isOneShotRun?.(tmuxSession) === true;
  }

  async checkInjectionSafety(tmuxSession: string, known?: string): Promise<InjectionSafety> {
    const foregroundProcess = known ?? await this.tmux.getForegroundProcess(tmuxSession);
    const isSafeProcess = (ALLOWED_INJECTION_PROCESSES as readonly string[]).includes(foregroundProcess);
    const hasHumanInput = this.tmux.hasActiveHumanInput(tmuxSession);

    return {
      foregroundProcess,
      isSafeProcess,
      hasHumanInput,
    };
  }

  deliverToSession(sessionId: string, envelope: MessageEnvelope, ahead: AgentMessage[] = []): Promise<DeliveryResult> {
    const deliver = () => this.deliverInTurn(sessionId, envelope, ahead);
    const result = (this.turns.get(sessionId) ?? Promise.resolve()).then(deliver, deliver);
    this.turns.set(sessionId, result);
    const done = () => { if (this.turns.get(sessionId) === result) this.turns.delete(sessionId); };
    result.then(done, done);
    return result;
  }

  private async deliverInTurn(sessionId: string, envelope: MessageEnvelope, ahead: AgentMessage[]): Promise<DeliveryResult> {
    let safety: InjectionSafety;
    try {
      // These operations only inspect state; no physical injection has begun.
      const foreground = await this.tmux.getForegroundProcess(sessionId);
      if (!this.tmux.isAgentProgram?.(foreground) && !this.tmux.isSessionAlive(sessionId)) {
        return { success: false, phase: 'queued', failureReason: 'Session not alive', shouldRetry: true };
      }
      safety = await this.checkInjectionSafety(sessionId, foreground);
    } catch (error) {
      // @silent-fallback-ok: explicit retryable pre-injection refusal is persisted by the caller; sendKeys was never reached
      return { success: false, phase: 'queued', failureReason: error instanceof Error ? error.message : String(error), shouldRetry: true };
    }

    if (!safety.isSafeProcess) {
      return {
        success: false,
        phase: 'queued',
        failureReason: `Unsafe foreground process: ${safety.foregroundProcess}`,
        shouldRetry: true,
      };
    }

    if (safety.hasHumanInput) {
      return {
        success: false,
        phase: 'queued',
        failureReason: 'Human input detected',
        shouldRetry: true,
      };
    }

    // Step 3: Format the message
    // A session in another agent's place has no Threadline tools (memory-privacy-agent-places §5).
    // A report that comes because its hour is over is itself one of the waiting: the oldest stands first.
    const texts = [...ahead, envelope.message];
    if (envelope.message.report) texts.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const last = texts.pop()!;
    const letter = typeof sessionId === "string" && sessionId.includes(PEER_PLACE_SESSION_MARKER)
      ? this.formatter.formatInline(last, undefined, {
        replyHint: `.instar/scripts/threadline-reply.sh --thread ${last.threadId ?? '<thread id>'} "your reply" (one argument; no heredoc).`,
      })
      : this.formatter.formatInline(last);
    const formatted = texts.length > 0 ? `${this.formatter.formatWaiting(texts)}\n${letter}` : letter;

    // Generation is checked AFTER the safety await and directly before the
    // synchronous injection. A same-name respawn during pin persistence or the
    // safety check cannot receive a message pinned to its predecessor.
    const signedGeneration = envelope.message.to.sessionId;
    if ((envelope.message.to.sessionGenerationRequired && !signedGeneration)
      || (signedGeneration && envelope.delivery.resolvedSessionId && signedGeneration !== envelope.delivery.resolvedSessionId)) {
      return { success: false, phase: 'failed', failureReason: 'target-session-generation-unavailable', shouldRetry: false };
    }
    const expectedGeneration = signedGeneration ?? envelope.delivery.resolvedSessionId;
    if (expectedGeneration) {
      const current = this.tmux.currentSessionGeneration?.(sessionId);
      const matches = this.tmux.currentSessionGeneration ? current === expectedGeneration
        : this.tmux.isSessionGeneration ? this.tmux.isSessionGeneration(sessionId, expectedGeneration)
          : !signedGeneration && !envelope.message.to.sessionGenerationRequired;
      if (!matches) return { success: false, phase: 'failed',
        failureReason: signedGeneration ? (current ? 'target-session-generation-changed' : 'target-session-generation-unavailable') : 'resolved-session-ended', shouldRetry: false };
    }
    const expiresAt = envelope.delivery.expiresAt ?? Date.parse(envelope.message.createdAt) + envelope.message.ttlMinutes * 60_000;
    if (Date.now() > expiresAt) return { success: false, phase: 'failed', failureReason: 'TTL expired', shouldRetry: false };
    const retryBegan = envelope.delivery.holderRetryState?.firstAttemptAt;
    if (retryBegan !== undefined && Date.now() - retryBegan >= HOLDER_RETRY_WINDOW_MS)
      return { success: false, phase: 'failed', failureReason: 'holder retry work window ended before injection', shouldRetry: false };
    // Recheck after the safety wait, including on pinned retries. A stop or a move wins.
    const duplicate = /^[a-f0-9]{64}-duplicate-(\d+)$/.exec(envelope.message.id);
    if (duplicate && !this.tmux.acceptsDuplicateReport?.(sessionId, Number(duplicate[1]))) {
      return { success: false, phase: 'failed', failureReason: 'conversation stopped or no longer owned here', shouldRetry: false };
    }
    // Step 4: Inject via tmux send-keys
    const onSubmitted = this.tmux.onDelivered && (() => {
      for (const m of [...ahead, envelope.message]) {
        try { this.tmux.onDelivered?.(sessionId, m.id, m.from); }
        catch { /* @silent-fallback-ok: submission observers cannot change delivery */ }
      }
    });
    let success = false;
    try {
      success = onSubmitted
        ? this.tmux.sendKeys(sessionId, formatted, onSubmitted)
        : this.tmux.sendKeys(sessionId, formatted);
    }
    catch { /* @silent-fallback-ok: classify a physical injection error as uncertain, never retry it */ }
    if (!success) {
      // The session refused before typing anything (CMT-2792): a certain refusal, not an
      // unknown outcome. Not retried here, exactly as before; only the report changes.
      let refusedBeforeTyping = false;
      try { refusedBeforeTyping = this.tmux.consumeRefusedBeforeTyping?.(sessionId) === true; }
      catch { /* @silent-fallback-ok: without the flag the result stays outcome-unknown, the safe report */ }
      if (refusedBeforeTyping) {
        return {
          success: false, phase: 'failed',
          failureReason: 'refused before typing: the receiving session refused the message and nothing was typed',
          shouldRetry: false,
        };
      }
      // A chunk or Enter may have reached tmux before the error/timeout. False
      // cannot establish "nothing typed", so do not retry this physical attempt.
      return {
        success: false, phase: 'failed',
        failureReason: 'outcome unknown: tmux did not confirm the injection; the message may have arrived',
        shouldRetry: false, outcomeUnknown: true,
      };
    }
    let queuedNotTyped = false;
    try { queuedNotTyped = this.tmux.consumeQueuedNotTyped?.(sessionId) === true; }
    catch { /* @silent-fallback-ok: the label only; custody is already decided */ }
    return {
      success: true,
      phase: 'delivered',
      shouldRetry: false,
      ...(queuedNotTyped ? { queuedNotTyped: true } : {}),
    };
  }

  formatInline(message: AgentMessage, threadContext?: MessageThread): string {
    return this.formatter.formatInline(message, threadContext);
  }

  formatPointer(message: AgentMessage): string {
    return this.formatter.formatPointer(message);
  }
}
