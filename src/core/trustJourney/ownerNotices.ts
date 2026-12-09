/**
 * Trust-journey owner notices on every owner channel (CMT-2662).
 *
 * The runtime's one-line owner notices ("your approval was not applied in time, so it is cancelled",
 * "I restored N trust settings", "agent cards ask again") used to go only to the owner's private
 * Telegram chat. An owner who uses only the paired Instar app never saw them, and with no Telegram at
 * all they were dropped. This fans one notice out to each channel the owner has, once per channel:
 *
 *  - `telegram`: the existing private-chat send, called with the exact text as before.
 *  - `app`: one attention row the Instar app reads (keyed by the notice text, so the same notice
 *    raised again refreshes its row instead of adding one) plus one push to the owner's phones.
 *
 * A failure on one channel never stops the other and never reaches the runtime (the returned function
 * never rejects); each failure is logged through the runtime's own `log`.
 */
import crypto from 'node:crypto';
import { LocalAttentionItems } from '../LocalAttentionItems.js';

export interface OwnerNoticeChannels {
  /** The owner's private Telegram chat; a null/undefined/false result means the send did not go out. Absent without Telegram. */
  telegram?: (text: string) => Promise<unknown>;
  /** The paired Instar app: true once the notice is stored where the app reads it. Absent when there is no app path. */
  app?: (notice: { id: string; text: string }) => Promise<boolean> | boolean;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

/** One stable id per notice text: the same notice raised twice refreshes one app row. */
export function ownerNoticeId(text: string): string {
  return `trust-journey:notice:${crypto.createHash('sha256').update(text).digest('hex').slice(0, 16)}`;
}

/** The runtime's `notifyOwner`: undefined when the owner has no channel at all (unchanged meaning). */
export function createOwnerNoticeFanout(ch: OwnerNoticeChannels): ((text: string) => Promise<void>) | undefined {
  const legs: Array<[string, (text: string) => Promise<boolean>]> = [];
  if (ch.telegram) {
    const send = ch.telegram;
    legs.push(['telegram', async (text) => { const r = await send(text); return r !== null && r !== undefined && r !== false; }]);
  }
  if (ch.app) {
    const raise = ch.app;
    legs.push(['app', async (text) => (await raise({ id: ownerNoticeId(text), text })) === true]);
  }
  if (legs.length === 0) return undefined;
  return async (text: string) => {
    await Promise.all(legs.map(async ([channel, leg]) => {
      try {
        if (!(await leg(text))) ch.log?.('trust-owner-notice-not-delivered', { channel });
      } catch (err) {
        ch.log?.('trust-owner-notice-not-delivered', { channel, reason: err instanceof Error ? err.message : String(err) });
      }
    }));
  };
}

/** The Telegram side the server hands the notice wiring (the real TelegramAdapter fits it). */
export interface TrustNoticeTelegram {
  sendOwnerApproval(text: string): Promise<unknown>;
  upsertAttentionItem(
    item: { id: string; title: string; summary: string; description: string; category: string; priority: 'NORMAL'; sourceContext: string },
    routing: { recordOnly: true },
  ): Promise<unknown>;
}

/** The one phone-push trigger for a notice row (fresh dedupe key: each raise is one push). */
export function trustNoticePushTrigger(itemId: string): { kind: 'item'; itemId: string; dedupeKey: string; priority: 'NORMAL' } {
  return { kind: 'item', itemId, dedupeKey: `trust-notice:${itemId}:${Date.now()}`, priority: 'NORMAL' };
}

/**
 * The phone push, bound once the server's pairing service exists. The runtime's load check runs before
 * the server is built, so the boot-time "I restored N trust settings" notice asks for its push before
 * there is anything to push through; that push waits here and goes out once, at bind.
 */
export interface TrustNoticePush {
  push(itemId: string): void;
  bind(pairing: { push?: { onHubPost(t: ReturnType<typeof trustNoticePushTrigger>): void } | null } | null | undefined): void;
}
export function createTrustNoticePush(): TrustNoticePush {
  let send: ((itemId: string) => void) | null = null;
  const waiting = new Set<string>();
  return {
    push(itemId) { if (send) send(itemId); else waiting.add(itemId); },
    bind(pairing) {
      send = (itemId) => pairing?.push?.onHubPost(trustNoticePushTrigger(itemId));
      for (const itemId of waiting) {
        try { send(itemId); } catch { /* @silent-fallback-ok — the row is stored; the push reports its own degradation */ }
      }
      waiting.clear();
    },
  };
}

/**
 * The trust runtime's `notifyOwner` exactly as the server builds it: the owner's private Telegram chat,
 * and, where phone pairing is on, one attention row the app reads (record-only on Telegram, so nothing
 * extra is posted there; the local list without Telegram) plus one push.
 */
export function buildTrustOwnerNotify(d: {
  telegram: TrustNoticeTelegram | null;
  appEnabled: boolean;
  stateDir: string;
  push: (itemId: string) => void;
  log?: (event: string, detail: Record<string, unknown>) => void;
}): ((text: string) => Promise<void>) | undefined {
  const tg = d.telegram;
  return createOwnerNoticeFanout({
    telegram: tg ? (text: string) => tg.sendOwnerApproval(text) : undefined,
    app: d.appEnabled ? async ({ id, text }) => {
      const row = { id, title: 'Trust settings notice', summary: text, description: text, category: 'trust', priority: 'NORMAL' as const, sourceContext: 'trust-journey' };
      if (tg) await tg.upsertAttentionItem(row, { recordOnly: true }); // recorded for the app; no Telegram post
      else if (!new LocalAttentionItems(d.stateDir).raise({ ...row, source: 'agent' })) return false;
      try { d.push(id); } catch { /* @silent-fallback-ok — the row is stored; the push reports its own degradation */ }
      return true;
    } : undefined,
    ...(d.log ? { log: d.log } : {}),
  });
}
