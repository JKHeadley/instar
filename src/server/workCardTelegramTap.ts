/**
 * Approve and Hold under a Telegram message that links one work card (the owner's decision of 2 December 2026:
 * approving everyday work costs one tap on any surface, Telegram included).
 *
 * Nothing here is a new kind of approval. A tap ends in the Work Board's own `performOwnerTap`, as the app's and the
 * console's do; this module only decides which card may carry the buttons and binds them to the message they stand
 * under. They carry the card id and a digest of what the card asked, every decision taken on it so far and the topic
 * the message went to. A card edited or decided since, or a button in another topic, refuses the tap; nothing is stored.
 */
import { isServerOwnedCard, type CardView, type WorkBoardService, type WorkPrincipal } from '../core/WorkBoardService.js';
import { canonicalJson, sha256Hex } from '../core/WorkCardStore.js';
import { ownerActLevel, type OwnerAct } from '../core/ownerActionLevels.js';

/** `wb:a:<card id>:<38 hex>` is 63 bytes: as much of the digest as Telegram's 64 bytes of callback_data can hold. */
const HASH_CHARS = 38;
const TAP_RE = /^wb:([ah]):(wc_[0-9a-f]{16}):([0-9a-f]{38})$/;
export const WORK_CARD_TAP_PREFIX = 'wb:';
/** The label a settled message keeps. It carries no card, so tapping it can change nothing. */
const INERT = 'wb:x';

/**
 * What a button stands for: the card as asked, its last material change (so a text changed and changed back still ends
 * an old button), the decisions taken on it so far, and the topic of its message.
 */
function tapDigest(v: CardView, topicId: number): string {
  return sha256Hex(canonicalJson([v.card.materialHash, v.card.lastMaterialIdx, v.card.taps.map((t) => t.id), topicId])).slice(0, HASH_CHARS);
}

export type WorkCardTap = { action: 'approve' | 'hold'; cardId: string; hash: string };

export function parseWorkCardTap(data: unknown): WorkCardTap | null {
  const m = typeof data === 'string' ? TAP_RE.exec(data) : null;
  return m ? { action: m[1] === 'a' ? 'approve' : 'hold', cardId: m[2], hash: m[3] } : null;
}

/**
 * Everyday work only (ownerActionLevels): the card names its act, and that act is everyday. One that names none is
 * sensitive. A card the server writes itself, an app version (it runs new code) and a card with a bound decision,
 * open or answered, keep their way through the app.
 */
export function isEverydayCard(v: CardView | null, phoneOnly: boolean): boolean {
  if (!v || !v.card.created || v.card.redacted || phoneOnly) return false;
  if (v.card.carrier !== 'agent' || isServerOwnedCard(v.card) || v.card.openQuestion?.decision || v.card.decision) return false;
  return ownerActLevel(v.card.act) === 1;
}

const waits = (v: CardView): boolean => v.status === 'needs-approval' || v.status === 'not-started';

/** The two buttons for a message that links this card, or none. */
export function workCardButtons(v: CardView | null, phoneOnly: boolean, topicId: number): Array<{ text: string; data: string }> {
  if (!v || !isEverydayCard(v, phoneOnly) || !waits(v) || !/^[0-9a-f]{64}$/.test(v.card.materialHash)) return [];
  const tail = `${v.card.cardId}:${tapDigest(v, topicId)}`;
  return [{ text: 'Approve', data: `wb:a:${tail}` }, { text: 'Hold', data: `wb:h:${tail}` }];
}

const ACT_WORDS: Partial<Record<OwnerAct, string>> = { work: 'everyday work', plan: 'a plan', merge: 'a merge', restart: 'a restart', pairing: 'a pairing' };

/** The server's own line above the buttons, so the message always says which card they decide, whatever the agent wrote. */
export function workCardButtonLine(v: CardView): string {
  const title = v.card.title.replace(/[\s*_`~|<>[\]\\]+/g, ' ').trim();
  return `\n\nApprove and Hold are for the card “${title}” (${ACT_WORDS[v.card.act as OwnerAct] ?? 'work'}).`;
}

export const TAP_TEXT = {
  unverified: 'This tap could not be confirmed as coming from Telegram, so nothing changed.',
  notOwner: 'Only the owner can decide this card.',
  otherChat: 'This button only works in the chat it was sent to, so nothing changed.',
  gone: 'This card is not on the board any more, so nothing changed.',
  changed: 'This card has changed since this message, so nothing changed. Open the card to see it as it is now.',
  decided: 'This is already decided, so nothing changed. Open the card to change it.',
  held: 'This card is already on hold.',
  settled: 'This card is already settled, so nothing changed.',
  inApp: 'This card needs your approval in the app. Open it with the link in the message.',
  failed: 'That could not be saved, so nothing changed. Tap again in a minute.',
  didApprove: 'Approved. The work can start.',
  didHold: 'On hold. Nothing starts until you release it.',
} as const;

/** What the tap may do with the card as it is now: go on, or the sentence that answers it. */
export function judgeWorkCardTap(tap: WorkCardTap, v: CardView | null, phoneOnly: boolean, topicId: number): { ok: true } | { ok: false; text: string } {
  const no = (text: string): { ok: false; text: string } => ({ ok: false, text });
  if (!v || !v.card.created || v.card.redacted) return no(TAP_TEXT.gone);
  if (v.status === 'held') return no(TAP_TEXT.held);
  if (v.status === 'done' || v.status === 'archived' || v.status === 'claims-done') return no(TAP_TEXT.settled);
  if (!waits(v)) return no(TAP_TEXT.decided);
  if (!isEverydayCard(v, phoneOnly)) return no(TAP_TEXT.inApp);
  if (tapDigest(v, topicId) !== tap.hash) return no(TAP_TEXT.changed);
  return { ok: true };
}

/** `row`: what stands under the message afterwards. A label keeps the outcome visible; null takes the buttons away; undefined leaves them. */
export type WorkCardTapAnswer = { text: string; row?: { text: string; data: string } | null };

export interface WorkCardTapDeps {
  svc: () => WorkBoardService | null;
  ownerPersonKey: () => string | null;
  ownerTelegramId: () => number | undefined;
  phoneOnly: (cardId: string) => boolean;
  /** Whether this is one of the agent's own Telegram groups, where alone it sends these buttons. */
  ownChat: (chatId: unknown) => boolean;
  /** The Work Board's own owner action (`performOwnerTap`). */
  apply: (svc: WorkBoardService, cardId: string, body: Record<string, unknown>, p: WorkPrincipal) => Promise<{ status: number }>;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

/** One tap. Only a tap proven to come from Telegram, by the owner, on the card as the message showed it, changes anything. */
export async function answerWorkCardTap(d: WorkCardTapDeps, t: { data: string; fromUserId: unknown; fromIsBot: unknown; chatId: unknown; topicId: number; verified: boolean }): Promise<WorkCardTapAnswer> {
  const tap = parseWorkCardTap(t.data);
  const refuse = (reason: string, text: string, row?: null): WorkCardTapAnswer => {
    d.log?.('work-card-tap-refused', { reason, cardId: tap?.cardId ?? null });
    return row === null ? { text, row } : { text };
  };
  if (!t.verified) return refuse('unverified', TAP_TEXT.unverified);
  const owner = d.ownerTelegramId();
  if (owner === undefined || t.fromUserId !== owner || t.fromIsBot === true) return refuse('not-owner', TAP_TEXT.notOwner);
  if (!d.ownChat(t.chatId)) return refuse('other-chat', TAP_TEXT.otherChat);
  const svc = d.svc();
  const personKey = d.ownerPersonKey();
  if (!svc || !personKey) return refuse('board-unavailable', TAP_TEXT.failed);
  if (t.data === INERT) return { text: TAP_TEXT.decided };
  if (!tap) return refuse('unreadable', TAP_TEXT.gone, null);
  const view = svc.view(tap.cardId);
  const verdict = judgeWorkCardTap(tap, view, d.phoneOnly(tap.cardId), t.topicId);
  if (!verdict.ok || !view) return refuse('judged', verdict.ok ? TAP_TEXT.gone : verdict.text, null);
  // Read, judged and written in one go: nothing waits between the view above and the board's own write.
  const r = await d.apply(svc, tap.cardId, { action: tap.action, materialHash: view.card.materialHash, titleHash: sha256Hex(view.card.title) },
    { kind: 'person', personKey, proof: 'telegram', isOwner: true });
  if (r.status !== 200) return refuse(`apply-${r.status}`, r.status === 409 ? TAP_TEXT.changed : TAP_TEXT.failed);
  d.log?.('work-card-tap-taken', { action: tap.action, cardId: tap.cardId });
  return tap.action === 'approve' ? { text: TAP_TEXT.didApprove, row: { text: '✓ Approved', data: INERT } } : { text: TAP_TEXT.didHold, row: { text: '⏸ On hold', data: INERT } };
}
