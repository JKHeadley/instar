/**
 * host-wide-spawn-cap D2 — the capacity-hold notice on its three carriers.
 *
 * A reply to a person was HELD because the gate found no free spawn slot. The ATTEMPT is terminal
 * (parent §P3), so the person must hear at once that their message arrived and the reply is waiting.
 * Each carrier is the deterministic system path the channel already has, never the LLM gate that was
 * just shed: Telegram through the deterministic-origin sender (`X-Instar-System` precedent), Slack
 * through the adapter-direct channel post, the app through a direct conversation-store append.
 *
 * One notice per (conversation, waiting message): the dedupe key is held for a day (256 keys, oldest
 * out), so a reply held again and again for the same message never repeats the line — the "still
 * waiting" line is the only second word, once. Counted per channel and outcome for `/spawn-limiter`.
 * Every path is bounded and never throws into the route. Convergence model: `capacity-hold-notice`
 * and `capacity-hold-still-waiting` in src/testing/selfActionRegistry.ts.
 */
import { capacityHoldLine, capacityHoldStillWaitingLine } from '../messaging/capacityHoldNotice.js';
import { sendCapacityHoldTelegramNotice } from '../messaging/telegram-origin/OriginDeterministicSend.js';

export interface CapacityHoldBody { capacityUnavailable?: boolean; capacityReason?: string; held?: number; cap?: number }
export type CarrierOutcome = 'sent' | 'deduped' | 'no-anchor' | 'failed' | 'not-a-hold';

const DEDUPE_WINDOW_MS = 24 * 60 * 60_000;
const DEDUPE_MAX = 256;

/** The per-process notice ledger: dedupe keys with a window, and counts by channel and outcome. */
export class CapacityHoldNotices {
  private readonly seen = new Map<string, number>();
  readonly counts: Record<string, number> = {};
  constructor(private readonly now: () => number = Date.now) {}

  /** True when this key has not been noticed inside the day (and claims it). */
  claim(key: string): boolean {
    const t = this.now();
    for (const [k, at] of this.seen) if (t - at > DEDUPE_WINDOW_MS) this.seen.delete(k);
    if (this.seen.has(key)) return false;
    if (this.seen.size >= DEDUPE_MAX) {
      const oldest = this.seen.keys().next().value;
      if (oldest !== undefined) this.seen.delete(oldest);
    }
    this.seen.set(key, t);
    return true;
  }

  record(channel: 'telegram' | 'slack' | 'app', outcome: CarrierOutcome): CarrierOutcome {
    const k = `${channel}:${outcome}`;
    this.counts[k] = (this.counts[k] ?? 0) + 1;
    return outcome;
  }

  /** The `/spawn-limiter → capacityHoldNotices` view. */
  view(): { pending: number; counts: Record<string, number> } {
    return { pending: this.seen.size, counts: { ...this.counts } };
  }
}

let shared: CapacityHoldNotices | null = null;
export function capacityHoldNotices(): CapacityHoldNotices {
  return (shared ??= new CapacityHoldNotices());
}
export function _resetCapacityHoldNoticesForTest(): void { shared = null; }

export const isCapacityHold = (body: unknown): body is CapacityHoldBody =>
  !!body && typeof body === 'object' && (body as CapacityHoldBody).capacityUnavailable === true;

/** A Never-Silent hook the carriers may call when the watcher is on; absent = off (the notice still goes out). */
export interface NeverSilentHook {
  openCapacityHold(platform: 'telegram' | 'slack', conversationKey: string, inboundMessageId: string, reason: string): void;
}

/**
 * Telegram: anchored to the newest person-authored inbound of ANY age (the selectivity floor is granted
 * only with an `inboundMessageId`; the reply BINDING window never bounds the notice's anchor).
 */
export async function telegramCapacityHoldNotice(
  deps: {
    transport: { sendToTopic(topicId: number, text: string, options?: { provenance?: 'automation' }): Promise<unknown> };
    history: (topicId: number) => Array<{ messageId: number | string; fromUser: boolean; rowOrigin?: string }>;
    notices?: CapacityHoldNotices;
    neverSilent?: NeverSilentHook | null;
    log?: (line: string) => void;
  },
  topicId: number,
  body: unknown,
): Promise<CarrierOutcome> {
  const n = deps.notices ?? capacityHoldNotices();
  if (!isCapacityHold(body)) return n.record('telegram', 'not-a-hold');
  let anchor: string | null = null;
  try {
    const rows = deps.history(topicId);
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i]!;
      if (r.fromUser && !r.rowOrigin) { anchor = String(r.messageId); break; }
    }
  } catch { anchor = null; } // @silent-fallback-ok: an unreadable history is reported as no-anchor below
  if (!anchor) {
    deps.log?.(`[capacity-hold] topic ${topicId}: no person-authored inbound to anchor the notice to; recorded, not sent`);
    return n.record('telegram', 'no-anchor');
  }
  if (!n.claim(`telegram:${topicId}:${anchor}`)) return n.record('telegram', 'deduped');
  try {
    await sendCapacityHoldTelegramNotice(deps.transport, topicId, capacityHoldLine(body), anchor);
    try { deps.neverSilent?.openCapacityHold('telegram', String(topicId), anchor, String(body.capacityReason ?? 'acquire-timeout')); } catch { /* @silent-fallback-ok: the incident is observability; the notice already went */ }
    deps.log?.(`[capacity-hold] topic ${topicId}: notice sent (${body.capacityReason ?? 'acquire-timeout'}, ${body.held ?? '?'} of ${body.cap ?? '?'} held), anchored to ${anchor}`);
    return n.record('telegram', 'sent');
  } catch (err) {
    deps.log?.(`[capacity-hold] topic ${topicId}: notice failed: ${err instanceof Error ? err.message : String(err)}`);
    return n.record('telegram', 'failed');
  }
}

/**
 * Telegram, the retrier's second line: after the third refused replay the person hears once more that the
 * reply is still waiting (once per operation; the ledger decides when). Same anchor rule as the first line.
 */
export async function telegramCapacityStillWaiting(
  deps: {
    transport: { sendToTopic(topicId: number, text: string, options?: { provenance?: 'automation' }): Promise<unknown> };
    history: (topicId: number) => Array<{ messageId: number | string; fromUser: boolean; rowOrigin?: string }>;
    notices?: CapacityHoldNotices;
    log?: (line: string) => void;
  },
  topicId: number,
  operationId: string,
): Promise<CarrierOutcome> {
  const n = deps.notices ?? capacityHoldNotices();
  let anchor: string | null = null;
  try {
    const rows = deps.history(topicId);
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i]!;
      if (r.fromUser && !r.rowOrigin) { anchor = String(r.messageId); break; }
    }
  } catch { anchor = null; } // @silent-fallback-ok: reported as no-anchor below
  if (!anchor) return n.record('telegram', 'no-anchor');
  if (!n.claim(`telegram-still-waiting:${operationId}`)) return n.record('telegram', 'deduped');
  try {
    await sendCapacityHoldTelegramNotice(deps.transport, topicId, capacityHoldStillWaitingLine(), anchor);
    deps.log?.(`[capacity-hold] topic ${topicId}: still-waiting line sent for ${operationId}`);
    return n.record('telegram', 'sent');
  } catch (err) {
    deps.log?.(`[capacity-hold] topic ${topicId}: still-waiting line failed: ${err instanceof Error ? err.message : String(err)}`);
    return n.record('telegram', 'failed');
  }
}

/** Slack: the adapter-direct post into the thread the reply would have used; anchored to the person being answered. */
export async function slackCapacityHoldNotice(
  deps: {
    slack: { sendToChannel(channelId: string, text: string, options?: { thread_ts?: string }): Promise<unknown> };
    notices?: CapacityHoldNotices;
    neverSilent?: NeverSilentHook | null;
    log?: (line: string) => void;
  },
  channelId: string,
  threadTs: string | undefined,
  person: string | undefined,
  body: unknown,
): Promise<CarrierOutcome> {
  const n = deps.notices ?? capacityHoldNotices();
  if (!isCapacityHold(body)) return n.record('slack', 'not-a-hold');
  if (!person) return n.record('slack', 'no-anchor');
  if (!n.claim(`slack:${channelId}:${threadTs ?? ''}:${person}`)) return n.record('slack', 'deduped');
  try {
    await deps.slack.sendToChannel(channelId, capacityHoldLine(body), threadTs ? { thread_ts: threadTs } : undefined);
    try { deps.neverSilent?.openCapacityHold('slack', channelId, threadTs ?? person, String(body.capacityReason ?? 'acquire-timeout')); } catch { /* @silent-fallback-ok: observability only */ }
    deps.log?.(`[capacity-hold] slack ${channelId}: notice sent`);
    return n.record('slack', 'sent');
  } catch (err) {
    deps.log?.(`[capacity-hold] slack ${channelId}: notice failed: ${err instanceof Error ? err.message : String(err)}`);
    return n.record('slack', 'failed');
  }
}

/** App: a system-sourced agent line appended straight to the conversation store (never through the gate). */
export function appCapacityHoldLine(
  deps: {
    store: { append(input: Record<string, unknown>): { appended: boolean } };
    machineId: () => string;
    newEventId: (seed: string) => string;
    onAppended: (conversationKey: string, messageId: string) => void;
    notices?: CapacityHoldNotices;
    now?: () => number;
    log?: (line: string) => void;
  },
  conversationKey: string,
  body: unknown,
): CarrierOutcome {
  const n = deps.notices ?? capacityHoldNotices();
  if (!isCapacityHold(body)) return n.record('app', 'not-a-hold');
  if (!n.claim(`app:${conversationKey}`)) return n.record('app', 'deduped');
  const at = deps.now?.() ?? Date.now();
  const messageId = deps.newEventId(`capacity-hold:${at}`);
  try {
    const r = deps.store.append({
      eventId: deps.newEventId(`capacity-hold-event:${at}`), conversationKey, messageId, role: 'agent', kind: 'message',
      text: capacityHoldLine(body), at: new Date(at).toISOString(), machineId: deps.machineId(), systemSource: 'capacity-hold',
    });
    if (r.appended) deps.onAppended(conversationKey, messageId);
    deps.log?.(`[capacity-hold] app ${conversationKey}: notice appended`);
    return n.record('app', r.appended ? 'sent' : 'deduped');
  } catch (err) {
    deps.log?.(`[capacity-hold] app ${conversationKey}: notice failed: ${err instanceof Error ? err.message : String(err)}`);
    return n.record('app', 'failed');
  }
}
