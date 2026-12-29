/**
 * Approve, Hold and Decline under a Telegram message that links one work card (the owner's decision of 2 December 2026:
 * approving everyday work costs one tap on any surface, Telegram included).
 *
 * Nothing here is a new kind of approval. A tap ends in the Work Board's own `performOwnerTap`, as the app's and the
 * console's do; this module only decides which card may carry the buttons and binds them to the message they stand
 * under. They carry the card id and a digest of what the card asked, every decision taken on it so far and the topic
 * the message went to. A card edited or decided since, or a button in another topic, refuses the tap; nothing is stored.
 *
 * A message that links several cards carries one button for the everyday tasks its list names (`namedTasksOffer`). It is
 * the same single approval for each of them, never an approval of whatever else is waiting.
 */
import { isServerOwnedCard, type CardView, type WorkBoardService, type WorkPrincipal } from '../core/WorkBoardService.js';
import { canonicalJson, sha256Hex } from '../core/WorkCardStore.js';
import { ownerActLevel, type OwnerAct } from '../core/ownerActionLevels.js';
import { classifyAskLinks } from '../core/messageLinks.js';

/** `wb:a:<card id>:<38 hex>` is 63 bytes: as much of the digest as Telegram's 64 bytes of callback_data can hold. */
const HASH_CHARS = 38;
const TAP_RE = /^wb:([ahd]):(wc_[0-9a-f]{16}):([0-9a-f]{38})$/;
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

const TAP_ACTION = { a: 'approve', h: 'hold', d: 'decline' } as const;
export type WorkCardTap = { action: typeof TAP_ACTION[keyof typeof TAP_ACTION]; cardId: string; hash: string };

export function parseWorkCardTap(data: unknown): WorkCardTap | null {
  const m = typeof data === 'string' ? TAP_RE.exec(data) : null;
  return m ? { action: TAP_ACTION[m[1] as keyof typeof TAP_ACTION], cardId: m[2], hash: m[3] } : null;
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

/** The title as the server's own line shows it: without the signs Telegram could read as formatting. */
const shownTitle = (title: string): string => title.replace(/[\s*_`~|<>[\]\\]+/g, ' ').trim();

/**
 * A yes stands under the words it is given for. Where the line would show another title than the card has ("< 5 days" and
 * "> 5 days" would read the same), the message carries no button and the card is approved through its link.
 */
const titleStandsAsWritten = (v: CardView): boolean => { const own = v.card.title.replace(/\s+/g, ' ').trim(); return own !== '' && shownTitle(own) === own; };

const waits = (v: CardView): boolean => v.status === 'needs-approval' || v.status === 'not-started';

/** The three buttons for a message that links this card, or none. */
export function workCardButtons(v: CardView | null, phoneOnly: boolean, topicId: number): Array<{ text: string; data: string }> {
  if (!v || !isEverydayCard(v, phoneOnly) || !waits(v) || !titleStandsAsWritten(v) || !/^[0-9a-f]{64}$/.test(v.card.materialHash)) return [];
  const tail = `${v.card.cardId}:${tapDigest(v, topicId)}`;
  return [{ text: 'Approve', data: `wb:a:${tail}` }, { text: 'Hold', data: `wb:h:${tail}` }, { text: 'Decline', data: `wb:d:${tail}` }];
}

const ACT_WORDS: Partial<Record<OwnerAct, string>> = { work: 'everyday work', plan: 'a plan', merge: 'a merge', restart: 'a restart', pairing: 'a pairing' };

/** The server's own line above the buttons, so the message always says which card they decide, whatever the agent wrote. */
export function workCardButtonLine(v: CardView): string {
  const title = shownTitle(v.card.title);
  return `\n\nApprove, Hold and Decline are for the card “${title}” (${ACT_WORDS[v.card.act as OwnerAct] ?? 'work'}).`;
}

/** One yes for several named tasks: the message links 2 to 10 cards and stays in one Telegram part, links and list together. */
const LIST_TAP_PREFIX = 'wb:m:';
const LIST_MAX_CARDS = 10;
const LIST_MAX_TEXT = 2500;
const LIST_MARK = 'Your tap covers only them:';

export type LinkedCard = { view: CardView | null; phoneOnly: boolean };

/** Everyday work that stays inside the team. Pairing is everyday too, but always gets its own yes. */
const mayShareAYes = (l: LinkedCard): boolean => isEverydayCard(l.view, l.phoneOnly) && l.view!.card.act !== 'pairing' && l.view!.card.outward === false;

/** What must still be true of a task when its approval is written: everything its own button binds, and the project it belongs to. */
const stateOf = (v: CardView, topicId: number): string => `${tapDigest(v, topicId)} ${v.card.projectKey ?? ''}`;

/** The list as the server writes it from the cards as they are now, and the button bound to it; null when they cannot share one yes. */
function namedTasks(linked: LinkedCard[], topicId: number): { cards: CardView[]; covered: string; notIncluded: string; data: string } | null {
  if (linked.length < 2 || linked.length > LIST_MAX_CARDS || linked.some((l) => !l.view?.card.created || l.view.card.redacted)) return null;
  const waiting = linked.filter((l) => waits(l.view!));
  const cards = waiting.filter(mayShareAYes).map((l) => l.view!);
  // One piece of work: the tasks belong to the same project, or none of them names one.
  if (cards.length < 2 || new Set(cards.map((v) => v.card.projectKey)).size > 1) return null;
  const title = (v: CardView): string => shownTitle(v.card.title);
  const titles = waiting.map((l) => title(l.view!));
  if (waiting.some((l) => !titleStandsAsWritten(l.view!)) || titles.some((t) => /[“”]|https?:/i.test(t)) || new Set(titles).size < titles.length) return null; // a title that reads like a part of the list, or like another title, cannot stand in it
  const act = (v: CardView): string => (v.card.act === 'work' ? '' : ` (${ACT_WORDS[v.card.act as OwnerAct]})`);
  const covered = `\n\nDo you approve these ${cards.length} tasks? ${LIST_MARK}\n${cards.map((v, i) => `${i + 1}. “${title(v)}”${act(v)}`).join('\n')}`;
  // Said, but not bound: one of these decided in the app first changes nothing about the tasks the yes covers.
  const notIncluded = waiting.filter((l) => !mayShareAYes(l)).map((l) => `\n\nNot included: “${title(l.view!)}”. It needs its own approval. Open it with its link above.`).join('');
  const data = LIST_TAP_PREFIX + sha256Hex(canonicalJson([covered, cards.map((v) => [v.card.cardId, stateOf(v, topicId)])])).slice(0, HASH_CHARS);
  return { cards, covered, notIncluded, data };
}

/** The list and its one button for a message that links several cards, or null. */
export function namedTasksOffer(text: string, linked: LinkedCard[], topicId: number): { line: string; buttons: Array<{ text: string; data: string }> } | null {
  const list = text.includes(LIST_MARK) ? null : namedTasks(linked, topicId);
  const line = list ? list.covered + list.notIncluded : '';
  if (!list || text.length + line.length > LIST_MAX_TEXT) return null;
  return { line, buttons: [{ text: `Approve these ${list.cards.length}`, data: list.data }] };
}

/** The text and the web links of the tapped message, as Telegram hands them back with the tap. An old message comes without its text. */
function tappedMessage(m: unknown): { text: string; links: string } | null {
  const { text, entities } = (m ?? {}) as { text?: unknown; entities?: unknown };
  if (typeof text !== 'string' || !Array.isArray(entities)) return null;
  const links = (entities as Array<{ type?: unknown; url?: unknown; offset?: unknown; length?: unknown } | null>)
    .map((e) => (e?.type === 'text_link' ? String(e.url) : e?.type === 'url' ? text.slice(Number(e.offset), Number(e.offset) + Number(e.length)) : ''));
  return { text: text.replace(/\s+/g, ' '), links: links.join('\n') };
}

/** Lists being approved right now: a second tap in that moment starts nothing. */
const approvingNow = new Set<string>();

/**
 * One tap for the named tasks. The links of the message only say which cards to look at. The list is written again from
 * the cards as they are, and both the button and the visible tasks must match it before anything is written.
 */
async function answerNamedTasksTap(d: WorkCardTapDeps, svc: WorkBoardService, personKey: string, t: { data: string; topicId: number; message?: unknown },
  refuse: (reason: string, text: string, row?: null) => WorkCardTapAnswer): Promise<WorkCardTapAnswer> {
  const message = tappedMessage(t.message);
  const look = (cardId: string): LinkedCard => ({ view: svc.view(cardId), phoneOnly: d.phoneOnly(cardId) });
  const linked = message ? classifyAskLinks(message.links).cardRefs.map((r) => look(r.cardId)) : [];
  if (!message || linked.length < 2) return refuse('list-unreadable', TAP_TEXT.listUnreadable);
  const shared = linked.filter(mayShareAYes);
  if (approvingNow.has(t.data) || (shared.length > 1 && !shared.some((l) => waits(l.view!)))) return refuse('list-decided', TAP_TEXT.listDecided);
  const now = namedTasks(linked, t.topicId);
  const shown = now?.covered.replace(/\s+/g, ' ').trim() ?? '';
  if (!now || now.data !== t.data || !message.text.includes(shown) || message.text.split(LIST_MARK).length !== 2) return refuse('list-changed', TAP_TEXT.listChanged, null);
  let done = 0;
  let status = 200;
  approvingNow.add(t.data);
  try {
    for (const [v, shownState] of now.cards.map((c) => [c, stateOf(c, t.topicId)] as const)) {
      const again = look(v.card.cardId); // the board can move while the one before is written
      status = !mayShareAYes(again) || !waits(again.view!) || stateOf(again.view!, t.topicId) !== shownState ? 409
        : (await d.apply(svc, v.card.cardId, { action: 'approve', materialHash: v.card.materialHash, titleHash: sha256Hex(v.card.title) }, { kind: 'person', personKey, proof: 'telegram', isOwner: true })
          .catch(() => ({ status: svc.view(v.card.cardId)?.card.approvalValid ? 200 : 500 }))).status; // @silent-fallback-ok: the answer below says how many are approved
      if (status !== 200) break;
      done++;
    }
  } finally { approvingNow.delete(t.data); }
  const all = now.cards.length;
  if (done === 0) return status === 409 ? refuse('list-changed', TAP_TEXT.listChanged, null) : refuse(`list-apply-${status}`, TAP_TEXT.failed);
  d.log?.('work-card-list-tap-taken', { cardIds: now.cards.slice(0, done).map((v) => v.card.cardId), of: all, status });
  if (done === all) return { text: `${all === 2 ? 'Both' : `All ${all}`} are approved. The work can start.`, row: { text: `✓ ${all} approved`, data: INERT } };
  const which = done === 1 ? 'is approved: number 1' : `are approved: numbers 1 ${done === 2 ? 'and' : 'to'} ${done}`;
  return { text: `${done} of ${all} ${which}. ${all - done === 1 ? 'The other one was not approved. Open it with its link above.' : 'The others were not approved. Open them with their links above.'}`, row: { text: `✓ ${done} of ${all} approved`, data: INERT } };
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
  didDecline: 'Declined. Nothing starts. If you like, reply to this message and say why.',
  listChanged: 'One of these tasks has changed or was already decided since this message, so nothing was approved. Open each one with its link above.',
  listDecided: 'These tasks are already decided, so nothing changed. Open them to change that.',
  listUnreadable: 'This message could not be read, so nothing was approved. Open each task with its link above.',
} as const;

/**
 * The owner's answer to the question a project's card asks, tapped under the Chief of Staff's Telegram message. The
 * caller lets only the verified owner's own tap get here; the proof of it is written in this file like every other one.
 */
export function answerCardQuestion(svc: WorkBoardService, personKey: string, cardId: string, questionId: string, answer: string): { ok: boolean } {
  return svc.tap({ kind: 'person', personKey, proof: 'telegram', isOwner: true }, cardId, { action: 'answer', questionId, answer });
}

/** What the tap may do with the card as it is now: go on, or the sentence that answers it. */
export function judgeWorkCardTap(tap: WorkCardTap, v: CardView | null, phoneOnly: boolean, topicId: number): { ok: true } | { ok: false; text: string } {
  const no = (text: string): { ok: false; text: string } => ({ ok: false, text });
  if (!v || !v.card.created || v.card.redacted) return no(TAP_TEXT.gone);
  if (v.status === 'held') return no(TAP_TEXT.held);
  if (v.status === 'done' || v.status === 'archived' || v.status === 'claims-done') return no(TAP_TEXT.settled);
  if (!waits(v)) return no(TAP_TEXT.decided);
  if (!isEverydayCard(v, phoneOnly)) return no(TAP_TEXT.inApp);
  if (tapDigest(v, topicId) !== tap.hash) return no(TAP_TEXT.changed);
  // Also for a button sent before this rule: its line may have shown other words. Hold and Decline only stop work and stay.
  if (tap.action === 'approve' && !titleStandsAsWritten(v)) return no(TAP_TEXT.inApp);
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
export async function answerWorkCardTap(d: WorkCardTapDeps, t: { data: string; fromUserId: unknown; fromIsBot: unknown; chatId: unknown; topicId: number; verified: boolean; message?: unknown }): Promise<WorkCardTapAnswer> {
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
  if (t.data.startsWith(LIST_TAP_PREFIX)) return answerNamedTasksTap(d, svc, personKey, t, refuse);
  if (!tap) return refuse('unreadable', TAP_TEXT.gone, null);
  const view = svc.view(tap.cardId);
  const verdict = judgeWorkCardTap(tap, view, d.phoneOnly(tap.cardId), t.topicId);
  if (!verdict.ok || !view) return refuse('judged', verdict.ok ? TAP_TEXT.gone : verdict.text, null);
  // Read, judged and written in one go: nothing waits between the view above and the board's own write.
  // A decline is the board's own close. What the owner writes afterwards is an ordinary message: only the tap declines.
  const act = tap.action === 'decline' ? { action: 'archive', closeAs: 'not-important' } : { action: tap.action };
  const r = await d.apply(svc, tap.cardId, { ...act, materialHash: view.card.materialHash, titleHash: sha256Hex(view.card.title) },
    { kind: 'person', personKey, proof: 'telegram', isOwner: true });
  if (r.status !== 200) return refuse(`apply-${r.status}`, r.status === 409 ? TAP_TEXT.changed : TAP_TEXT.failed);
  d.log?.('work-card-tap-taken', { action: tap.action, cardId: tap.cardId });
  if (tap.action === 'decline') return { text: TAP_TEXT.didDecline, row: { text: '✓ Declined · reply to say why', data: INERT } };
  return tap.action === 'approve' ? { text: TAP_TEXT.didApprove, row: { text: '✓ Approved', data: INERT } } : { text: TAP_TEXT.didHold, row: { text: '⏸ On hold', data: INERT } };
}
