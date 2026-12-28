/**
 * ReapNotifier — tells a person about work that was stopped before it was finished
 * and does not start again by itself. Nothing else a session closing does is told.
 *
 * `SessionManager.terminateSession` emits `sessionReaped` exactly once per kill at the one
 * chokepoint; this is its single listener for notices. The decision is made HERE, before a
 * notice is put in line, so it holds whether Quiet by Default acts, only watches or is off:
 *   - recovery-bounce and operator kills: nothing (a bounce is no disappearance; the operator knows);
 *   - idle, finished or already dead sessions, scheduled jobs, a run that goes on by itself, and
 *     work whose restart is in line: recorded as `quiet-recorded` in the reap-log, never sent;
 *   - a conversation whose work goes on when the window ends (it runs here again, or another
 *     machine has it): the same;
 *   - the rest: ONE notice in the conversation it concerns. When one window would bring more than
 *     MAX_SEPARATE_NOTICES of them they become ONE message in the agent's main conversation.
 *     Work without a conversation has no name a person knows, so agents look at it, not a person.
 *
 * Durable delivery (reap-notify spec R1.3): a notice becomes a PendingRelayStore row keyed
 * `reap-notify:<noticeId>`; the always-on ReapNoticeDrain delivers it and records the outcome.
 * An enqueue failure degrades LOUDLY to one direct send, recorded `enqueue-failed`.
 */

import type { Session } from '../core/types.js';
import type { ReapNotifyOutcome } from './ReapLog.js';
import { buildInterruptedWorkNoticeId, buildReapNotifyDeliveryId } from '../messaging/reap-notice-delivery-id.js';
import { mergeDefaults } from '../core/mergeDefaults.js';
import { topicNameFor, topicRef } from '../messaging/shared/topicRef.js';

export interface ReapEvent {
  session: Pick<Session, 'name' | 'tmuxSession'> & Partial<Pick<Session, 'jobSlug' | 'slackChannelId'>>;
  reason: string;
  disposition?: 'terminal' | 'recovery-bounce';
  origin?: 'operator' | 'autonomous';
  /** Mid-work stamp from the kill chokepoint (reap-notify spec R2.1). */
  midWork?: boolean;
  /** Clamped work-evidence names behind midWork. */
  workEvidence?: string[];
}

export interface ReapNotifierDeps {
  /** Bound messaging topic for a session, or null if unbound. */
  resolveTopic: (tmuxSession: string) => number | null;
  /** The agent's main conversation, or null if none is configured. */
  mainConversation: () => number | null;
  /**
   * Delivery for work in a Slack conversation, and when there is no main conversation: the server's
   * notification gateway, which reaches whichever platform the agent actually uses.
   * Returns true when it delivered.
   */
  fallbackNotify?: (text: string) => boolean;
  /** Raise ONE visible item when a notice has nowhere at all to go. */
  raiseNoDestination?: (detail: string) => void;
  /** The address of a conversation, or null when it has none. */
  linkFor?: (topicId: number) => string | null;
  /** Interrupted work without a conversation: shown where agents look, never to a person. */
  tellAgents?: (session: string, reason: string) => void;
  /** Direct delivery (drainEnabled:false, and the one attempt after a failed enqueue). */
  send: (topicId: number, text: string) => void | Promise<void>;
  /** Durable store enqueue. Returns false on PK-dedupe no-op. */
  enqueueNotice?: (input: {
    delivery_id: string;
    topic_id: number;
    text: string;
    next_attempt_at: string;
  }) => boolean;
  /** Append a notify outcome record to the reap-log (R1.3 pairs). */
  recordNotify?: (e: {
    noticeId: string;
    topicId: number | null;
    outcome: ReapNotifyOutcome;
    detail?: string;
  }) => void;
  /** Epoch ms when the current quiet-hours window ends; null = not in quiet hours. */
  quietHoursEndAt?: (nowMs: number) => number | null;
  /** True when a restart is in line for this session AND the queue really starts sessions. */
  resumeQueuedFor?: (tmuxSession: string) => boolean;
  /** True when the conversation has a live session here again, or another machine has it now. */
  workGoesOn?: (topicId: number) => boolean;
  /** The active autonomous run of `tmuxSession`'s topic, or null. Read only for `age-limit`
   *  closings, where such a run goes on by itself (honest-session-recycle-spec). */
  autonomousRunActiveFor?: (tmuxSession: string) => { active: boolean; remainingSeconds?: number } | null;
  /** Loud degradation surface for enqueue failures (aggregated upstream). */
  reportDegradation?: (reason: string, impact: string) => void;
  now?: () => number;
}

export interface ReapNotifierOptions {
  enabled: boolean;
  /** Durable delivery via store + drain (R1.3). false = direct send, the durability guarantee lapses. */
  drainEnabled: boolean;
}

export const DEFAULT_REAP_NOTIFIER_OPTIONS: ReapNotifierOptions = { enabled: true, drainEnabled: true };

/** Interruptions this close together are told together. */
export const BUNDLE_WINDOW_MS = 10 * 60_000;
/** More separate notices than this in one window become one message in the main conversation. */
export const MAX_SEPARATE_NOTICES = 3;
/** Conversations named in the one message; the rest are counted. */
const MAX_NAMED = 10;
/** How a conversation hears that its session was ended before the work was done. */
export const STOPPED_EARLY_TEXT = 'I had to stop here before I was finished';
export const WORK_GOES_ON = 'the work goes on, here or on another machine';

/** Plain-English reasons. A reason without an entry is left out of the text: never a code. */
const REASON_MAP: Record<string, string> = {
  'quota-shed': 'I had nearly reached my usage limit',
  'reaped-idle': 'nothing had moved here for a long time',
  'age-limit': 'I had reached the longest time I may run in one go',
  'rerouted-lifetime': 'I had reached the longest time I may run in one go',
  'idle-zombie': 'I had got stuck',
  'watchdog-stuck': 'I had got stuck',
};

export function plainEnglishReason(slug: string): string {
  const mapped = REASON_MAP[slug];
  return mapped ? `, because ${mapped}` : '';
}

export class ReapNotifier {
  private readonly deps: ReapNotifierDeps;
  private readonly opts: ReapNotifierOptions;
  private readonly now: () => number;
  private timer: NodeJS.Timeout | null = null;
  /** The open window: the latest reason per conversation, and the Slack conversations. */
  private byTopic = new Map<number, string>();
  private slack = new Set<string>();
  private noticeSeq = 0;
  /** When each conversation's stop was last told, there or in the main conversation. */
  private readonly told = new Map<number, number>();

  constructor(deps: ReapNotifierDeps, opts?: Partial<ReapNotifierOptions>) {
    this.deps = deps;
    this.opts = mergeDefaults(DEFAULT_REAP_NOTIFIER_OPTIONS, (opts ?? {}));
    this.now = deps.now ?? (() => Date.now());
  }

  /** The `sessionReaped` event handler. */
  onReaped(event: ReapEvent): void {
    if (!this.opts.enabled) return;
    if ((event.disposition ?? 'terminal') !== 'terminal') return;
    if (event.origin === 'operator') return;

    const tmux = event.session.tmuxSession;
    const topicId = this.read(() => this.deps.resolveTopic(tmux), null);
    if (event.session.jobSlug) return this.recordQuiet(topicId, 'a scheduled job, it runs again at its next time');
    if (event.reason === 'age-limit' && this.read(() => this.deps.autonomousRunActiveFor?.(tmux) ?? null, null)?.active) {
      return this.recordQuiet(topicId, 'its run goes on by itself');
    }
    if (!event.midWork) return this.recordQuiet(topicId, 'no work was interrupted');

    // The listener offers a session to the restart queue before it calls here, so the answer is final now.
    // Asked later, a restart that has already happened would read as none.
    if (this.read(() => this.deps.resumeQueuedFor?.(tmux) ?? false, false)) return this.recordQuiet(topicId, 'its restart is in line');

    if (topicId != null) this.byTopic.set(topicId, event.reason);
    else if (event.session.slackChannelId) this.slack.add(event.session.slackChannelId);
    else {
      this.deps.recordNotify?.({ noticeId: this.nextNoticeId(null), topicId, outcome: 'no-topic', detail: 'interrupted work without a conversation: for agents, not for a person' });
      this.read(() => this.deps.tellAgents?.(event.session.name, event.reason), undefined);
      return;
    }
    if (!this.timer) {
      this.timer = setTimeout(() => { void this.flush(); }, BUNDLE_WINDOW_MS);
      if (typeof this.timer.unref === 'function') this.timer.unref();
    }
  }

  /** A failed read never silences a notice and never throws into the kill path. */
  private read<T>(fn: () => T, otherwise: T): T {
    try {
      return fn();
    } catch {
      // @silent-fallback-ok — the fallback value is the one that still leads to a notice.
      return otherwise;
    }
  }

  private recordQuiet(topicId: number | null, why: string): void {
    this.deps.recordNotify?.({ noticeId: this.nextNoticeId(topicId), topicId, outcome: 'quiet-recorded', detail: `quiet on purpose: ${why}` });
  }

  /** Close the window and tell what is left. Public for the planned server stop and for tests. */
  async flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const { byTopic, slack } = this;
    this.byTopic = new Map();
    this.slack = new Set();
    for (const topicId of [...byTopic.keys()]) {
      if (!this.read(() => this.deps.workGoesOn?.(topicId) ?? false, false)) continue;
      byTopic.delete(topicId);
      this.recordQuiet(topicId, WORK_GOES_ON);
    }

    if (byTopic.size > MAX_SEPARATE_NOTICES) {
      await this.bundle([...byTopic.keys()]);
    } else {
      for (const [topicId, reason] of byTopic) {
        const text = `${STOPPED_EARLY_TEXT}${plainEnglishReason(reason)}. I won't start again by myself. Write anything here and I'll carry on.`;
        if (await this.deliver(topicId, text)) this.told.set(topicId, this.now());
      }
    }
    if (slack.size > 0) {
      this.tellGateway(slack.size === 1
        ? "I had to stop before I was finished in a Slack conversation. I won't start again there by myself. Write anything in it and I'll carry on there."
        : this.stoppedIn(slack.size, 'Slack conversations'));
    }
  }

  /** Several stops in ONE message in the main conversation, naming each. Throws when it went nowhere. */
  async tellTogether(topicIds: number[]): Promise<void> {
    if (!await this.bundle(topicIds)) throw new Error('the message about several stops was neither put in line nor sent');
  }

  private async bundle(topicIds: number[]): Promise<boolean> {
    const accepted = await this.tellMainConversation(this.formatBundle(topicIds));
    if (accepted) for (const topicId of topicIds) this.told.set(topicId, this.now());
    return accepted;
  }

  /** When a notice about it was put in line or sent; a lost one does not count. */
  toldAt(topicId: number): number | null {
    return this.told.get(topicId) ?? null;
  }

  private stoppedIn(count: number, what: string): string {
    return `I had to stop before I was finished in ${count} ${what}. I won't start again there by myself. Write anything in one of them and I'll carry on there.`;
  }

  private formatBundle(topicIds: number[]): string {
    const lines = topicIds.slice(0, MAX_NAMED).map((id) => {
      const name = topicNameFor(id);
      const link = this.read(() => this.deps.linkFor?.(id) ?? null, null);
      return `• ${name && link ? `[${name.replace(/[[\]]/g, '')}](${link})` : name ?? topicRef(id)}`;
    });
    if (topicIds.length > MAX_NAMED) lines.push(`• and ${topicIds.length - MAX_NAMED} more`);
    return [this.stoppedIn(topicIds.length, 'conversations'), ...lines].join('\n');
  }

  private async tellMainConversation(text: string): Promise<boolean> {
    const main = this.read(() => this.deps.mainConversation(), null);
    if (main != null) {
      return this.deliver(main, text, null);
    }
    return this.tellGateway(text);
  }

  private tellGateway(text: string): boolean {
    const delivered = this.read(() => this.deps.fallbackNotify?.(text) ?? false, false);
    this.deps.recordNotify?.({
      noticeId: this.nextNoticeId(null),
      topicId: null,
      outcome: delivered ? 'sent' : 'no-topic',
      detail: delivered
        ? 'delivered via the notification gateway'
        : 'no fallback destination',
    });
    if (delivered) return true;
    // Loud in the log too: without a Telegram adapter the attention item cannot be raised either.
    console.warn('[reap-notify] a notice about interrupted work had NO destination, it was not delivered to anyone.');
    try {
      this.deps.raiseNoDestination?.(
        'A notice about interrupted work had nowhere to go: this agent has no main conversation '
        + 'and no reachable fallback channel, so such notices are being dropped.',
      );
    } catch { /* @silent-fallback-ok: reporting the gap must never throw into the flush */ }
    return false;
  }

  private nextNoticeId(topicId: number | null): string {
    return buildInterruptedWorkNoticeId(this.now(), this.noticeSeq++, topicId);
  }

  /** `about`: the one conversation the notice is about, null for several. The drain asks about it again before sending.
   *  Returns whether the notice was put in line or sent. */
  private async deliver(topicId: number, body: string, about: number | null = topicId): Promise<boolean> {
    if (!this.opts.drainEnabled || !this.deps.enqueueNotice) {
      try {
        await this.deps.send(topicId, body);
        return true;
      } catch {
        // @silent-fallback-ok — the stated rollback lever: a direct send without the durable record.
        return false;
      }
    }
    const noticeId = this.nextNoticeId(about);
    // Never wakes the person: inside quiet hours the notice waits for their end.
    const releaseAtIso = new Date(this.read(() => this.deps.quietHoursEndAt?.(this.now()) ?? null, null) ?? this.now()).toISOString();
    let enqueued = false;
    let enqueueError = '';
    try {
      enqueued = this.deps.enqueueNotice({
        delivery_id: buildReapNotifyDeliveryId(noticeId),
        topic_id: topicId,
        text: body,
        next_attempt_at: releaseAtIso,
      });
    } catch (err) {
      // @silent-fallback-ok — not silent: the captured error drives the
      // enqueue-failed fallback below (direct send + recordNotify outcome +
      // DegradationReporter via reportDegradation).
      enqueueError = err instanceof Error ? err.message : String(err);
    }
    if (enqueued) {
      this.deps.recordNotify?.({ noticeId, topicId, outcome: 'enqueued', detail: `release ${releaseAtIso}` });
      return true;
    }
    let sendResult = 'sent-direct';
    let sent = true;
    try {
      await this.deps.send(topicId, body);
    } catch (err) {
      sent = false;
      sendResult = `direct-send-failed: ${err instanceof Error ? err.message : String(err)}`;
    }
    this.deps.recordNotify?.({
      noticeId,
      topicId,
      outcome: 'enqueue-failed',
      detail: `${enqueueError ? `enqueue: ${enqueueError}; ` : 'enqueue returned false; '}${sendResult}`,
    });
    try {
      this.deps.reportDegradation?.(
        `reap-notice enqueue failed for ${topicRef(topicId)}${enqueueError ? ` (${enqueueError})` : ''}`,
        `The durable-delivery guarantee degraded to one direct attempt (${sendResult}).`,
      );
    } catch {
      // @silent-fallback-ok — reporting the degradation is best-effort; the outcome is recorded above.
    }
    return sent;
  }
}
