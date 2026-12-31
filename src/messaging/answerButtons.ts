/**
 * The possible answers to a question, as buttons under the Telegram message that asks it.
 *
 * A tap is the owner's typed answer and nothing more: it reaches the conversation as that text, so whatever needs Face ID
 * or the PIN after a typed yes still needs it after a tap. Nothing is stored for a button. Telegram hands back the tapped
 * message as it stands, so buttons still on it mean an open question. The topic's own history only adds what was typed since.
 *
 * The answers come from the message's "What I need from you" section, or from the sender (`--answer`). Where the section
 * does not name them beyond doubt, there are no buttons: a missing button costs some typing, a wrong one a wrong answer.
 */
import { resolveTimeZone } from '../monitoring/promisedUpdateDetector.js';
import { isExactStopMessage } from '../core/MessageSentinel.js';

export const ANSWER_TAP_PREFIX = 'qa:';
export const ANSWER_MAX_CHARS = 40;
/** How far back a topic's history is read for an answer that was typed (the rows it keeps in memory). */
export const ANSWER_HISTORY_ROWS = 1000;
/** After this the pop-up says that the answer is on its way; the lifeline waits 10 seconds for the route. */
export const ANSWER_TAP_WAIT_MS = 5000;
/** What became of a tap or an app message. `refused`: it does not count, or the conversation turned it away.
 *  `failed`: certainly nothing was typed. `unknown` (app messages only): it may have arrived. */
export type AnswerTapOutcome = 'delivered' | 'refused' | 'failed' | 'queued' | 'handled' | 'forwarded' | 'unknown';

export function acceptedTap(outcome: unknown): outcome is 'delivered' | 'queued' | 'forwarded' | 'handled' {
  return outcome === 'delivered' || outcome === 'queued' || outcome === 'forwarded' || outcome === 'handled';
}

export const ANSWER_HINT = 'Tap an answer, or just write it.';

export const ANSWER_TAP_TEXT = {
  unverified: 'This tap could not be confirmed as coming from Telegram, so nothing changed.',
  notOwner: 'Only the owner can answer this. Nothing changed.',
  unreadable: 'This question is too old for its buttons. Please type your answer.',
  closed: 'This question was already answered, so nothing changed. You can still type.',
  onItsWay: 'Your answer is on its way.',
  failed: "Your tap didn't arrive. Please write your answer.",
  queued: "Got your answer. I'll read it soon.",
  queuedLine: "Got your answer. I'll read it as soon as I'm back.",
  wrote: (answer: string): string => `You already wrote "${answer}", so this tap changed nothing. You can still type.`,
  closedLine: 'Already answered in this conversation.',
} as const;

const clock = (at: number, zone: string | undefined): string => new Date(at).toLocaleTimeString('en-US', {
  timeZone: resolveTimeZone(zone), hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true,
});

/** Name the original tap, even when its outcome comes minutes later. */
export function delayedTapNotice(answer: string, at: number, zone: string | undefined, uncertain: boolean, buttons: boolean): string {
  // tappedAnswer already rejects labels over ANSWER_MAX_CHARS.
  const tap = `tap on "${answer}" at ${clock(at, zone)}`;
  if (uncertain) return `I'm not sure yet that your ${tap} arrived. If I don't reply in a few minutes, please write your answer.`;
  return `Your ${tap} didn't arrive. ${buttons ? 'Please tap again or write your answer.' : 'Please write your answer.'}`;
}

const unusable = (a: string): boolean => !a || a.length > ANSWER_MAX_CHARS || /[\r\n]/.test(a) || a.startsWith('/') || isExactStopMessage(a);

/** Answers the sender named itself: the cleaned list, null when it named none, or the sentence that says what is wrong. */
export function namedAnswers(raw: unknown): string[] | null | { error: string } {
  if (raw === undefined || raw === null) return null;
  const list = Array.isArray(raw) ? raw.map((a) => (typeof a === 'string' ? a.trim() : '')) : [];
  if (list.length < 1 || list.length > 4 || list.some(unusable) || new Set(list.map((a) => a.toLowerCase())).size < list.length) {
    return { error: `the named answers do not fit on buttons (1 to 4 different ones, each one line of at most ${ANSWER_MAX_CHARS} characters, no command or stop word)` };
  }
  return list;
}

const HEADING = /^[\s*_#>]*what i need from you\b/gim;
const QUOTED = `"([^"\\n]{1,${ANSWER_MAX_CHARS + 1}})"`;
/** `reply "a"`, `reply "a", "b" or "c"`, `reply "a" to do this, or "b"`, `reply yes or no`. */
const CLAUSE = new RegExp(`\\breply\\s+(?:here\\s+)?(?:with\\s+)?(?:(yes) or (no)\\b|${QUOTED}((?:(?:,? or |, | to [^".?\\n]{1,90}, or )"[^"\\n]{1,${ANSWER_MAX_CHARS + 1}}")*))`, 'gi');
/** "the reply", "your reply": the word as a thing, not a request. */
const REPLY_AS_THING = /\b(?:the|your|my|a|one|this|that|no|any)\s+reply\b/gi;
/** Beside one named word: signs of a side case, a choice, a second request or a refusal. */
const MORE_THAN_ONE_WAY = /\?|\b(?:if(?! you can\b)|unless|or|otherwise|when it(?:['’]s| is)|in case|should it|which|pick|choose|select|prefer|tell|call|send me|let me know|also|too|as well|both|(?:two|three) steps|never|(?:do|must) not|don['’]t|nothing|example|for instance|plus)\b/i;
const WAITING = /\b(?:wait|later|hold|not yet|not now|yes|no)\b/i;
const isYes = (a: string): boolean => /^yes\b/i.test(a);
const clean = (a: string): string => a.replace(/[.,;]+$/, '').trim();
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

/** One answer alone gets a clear no beside it, unless it waits or refuses itself. Only for a message about to be sent, never for buttons read back. */
export function withClearNo(answers: string[]): string[] {
  if (answers.length !== 1) return answers;
  if (isYes(answers[0])) return [answers[0], 'no'];
  return WAITING.test(answers[0]) ? answers : [answers[0], 'Not now'];
}

/** Whether the agent's own message has a "What I need from you" section at all. */
export function hasAskSection(text: string): boolean {
  return !text.matchAll(HEADING).next().done;
}

/** The answers the "What I need from you" section names for its one question, or null when that is not certain. */
export function answersFromSection(text: string): string[] | null {
  const last = [...text.matchAll(HEADING)].at(-1);
  if (!last) return null;
  const s = text.slice(last.index + last[0].length).replace(/[“”]/g, '"').replace(/[*`]/g, '').replace(/https?:\/\/\S+/g, ' ');
  const asked = s.replace(/"[^"]*"/g, '""');
  // One question per message: a numbered list, or a second item or sentence that asks something, gets no buttons.
  if (count(s, /^\s*\d+[.)]\s/gm) > 1 || count(asked, /\?/g) > 1) return null;
  if (s.split('\n').filter((l) => /^\s*[-•]\s/.test(l) && /\breply\b|\?|"[^"]{1,40}"/i.test(l)).length > 1) return null;

  const clauses = [...s.matchAll(CLAUSE)];
  if (clauses.length === 0 || clauses.length !== count(s, /\breply\b/gi) - count(s, REPLY_AS_THING)) return null;
  for (const c of clauses) {
    const rest = /^[^.?\n]*/.exec(s.slice(c.index + c[0].length))![0];
    // `… or tell me where`, `… with the name`, `… and which colour`: the owner may need own words. `… and I do it at noon`, `… and Robin can order` ask nothing more.
    if (/^,?\s*(?:or|with|and(?!\s+(?:I|we|it|that|this|they|he|she|(?!wh|how)\w+ (?:can|will))\b))\b/i.test(rest) || /\bor (?:tell|say|send|write|give|name)\b/i.test(rest)) return null;
    // `… for the first, or "b" for the second`: an answer the list above did not take in.
    if (/"[^"]{1,40}"/.test(rest)) return null;
    // `… to that message`: the answer belongs under another message, not under this one.
    if (/^\s*(?:to|under|on)\b.*\b(?:messages?|requests?|questions?|below|above)\b/i.test(rest)) return null;
  }
  const sets = clauses.map((c) => (c[1] ? [c[1], c[2]] : [c[3], ...[...c[4].matchAll(/"([^"\n]+)"/g)].map((m) => m[1])]).map(clean));
  const isNo = (a: string): boolean => /^no\b/i.test(a);
  let answers = sets.flat();
  if (sets.length > 1 && !(sets.length === 2 && answers.length === 2 && answers.some(isYes) && answers.some(isNo))) return null;
  // Another short yes or no in quotes is an answer this reading did not understand.
  const known = new Set(answers.map((a) => a.toLowerCase()));
  if ([...s.matchAll(/"([^"\n]{1,40})"/g)].map((m) => clean(m[1])).some((q) => (isYes(q) || isNo(q)) && !known.has(q.toLowerCase()))) return null;
  // Only a yes, or only the word for one step, was named: the owner still gets a clear no.
  if (answers.length === 1 && (isYes(answers[0]) ? !/\botherwise\b/i.test(s) : !MORE_THAN_ONE_WAY.test(asked) && count(s, /^\s*(?:[-•]|\d+[.)])\s/gm) < 2)) answers = withClearNo(answers);
  const checked = namedAnswers(answers);
  return Array.isArray(checked) && checked.length > 1 ? checked : null;
}

export function answerButtons(answers: readonly string[]): Array<{ text: string; data: string }> {
  return answers.map((text, i) => ({ text, data: `${ANSWER_TAP_PREFIX}${i}` }));
}

/** The buttons as Telegram takes them. One per row keeps the words readable on a phone. */
export function answerMarkup(answers: readonly string[]): { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> } {
  return { inline_keyboard: answerButtons(answers).map((b) => [{ text: b.text, callback_data: b.data }]) };
}

/** The answers a send took along to the machine that delivers it (`kindMetadata.answers`); none when they fit on no buttons. */
export function answersTaken(metadata: Record<string, unknown> | undefined): string[] | undefined {
  const named = namedAnswers(metadata?.answers);
  return Array.isArray(named) ? named : undefined;
}

/** The answers that stand as buttons on a message sent with this `reply_markup`. */
export function answersOnButtons(markup: unknown): string[] | undefined {
  const rows = (markup as { inline_keyboard?: unknown } | null | undefined)?.inline_keyboard;
  const buttons = Array.isArray(rows) ? (rows.flat() as Array<{ text?: unknown; callback_data?: unknown } | null>) : [];
  const answers = buttons.filter((b) => typeof b?.callback_data === 'string' && b.callback_data.startsWith(ANSWER_TAP_PREFIX)).map((b) => b!.text);
  return answersTaken({ answers: answers.length ? answers : undefined });
}

/** The words on the tapped button, from the message as Telegram handed it back. */
export function tappedAnswer(data: string, rows: ReadonlyArray<ReadonlyArray<{ text: string; callback_data?: string }>> | undefined): string | null {
  if (!/^qa:[0-3]$/.test(data)) return null;
  const text = rows?.flat().find((b) => b.callback_data === data)?.text;
  return typeof text === 'string' && !unusable(text) ? text : null;
}

export interface AnswerHistoryRow {
  messageId: number;
  text: string;
  fromUser: boolean;
  telegramUserId?: number;
  teamPhone?: boolean;
  replyToMessageId?: number;
  answers?: string[];
  timestamp?: string;
  forwarded?: boolean;
}

const plain = (a: string): string => a.trim().toLowerCase().replace(/[\s.,;:!?…]+$/, '');

/**
 * The messages an owner has answered in this history (oldest row first). His reply answers the message it stands under. His
 * plain message answers a question only when that is the last thing the agent sent, and only with one of the offered answers,
 * word for word. After any later message it may mean that one: buttons left standing do no harm, a question closed wrongly does.
 */
export function answeredQuestions(rows: readonly AnswerHistoryRow[], owner: number): Set<number> {
  const answered = new Set<number>();
  let last: AnswerHistoryRow | undefined;
  for (const r of rows) {
    if (!r.fromUser) {
      last = r;
    } else if (!r.teamPhone && Number(r.telegramUserId) === owner) {
      const id = r.replyToMessageId ?? (last?.answers?.some((a) => plain(a) === plain(r.text)) ? last.messageId : undefined);
      if (id !== undefined) answered.add(id);
    }
  }
  return answered;
}

/**
 * What the owner wrote in plain messages after this question, for a tap that comes later. `answer`: the first of its offered
 * answers, whatever the agent sent in between, unless it belongs to another question: written under that one, or right after a
 * newer one that offers the same word. A reply under any other message (our notice about a failed tap, say) counts. The question
 * itself stays open: a refused tap costs some typing, an accepted one a wrong answer. `other`: his last other words.
 */
export function typedSince(rows: readonly AnswerHistoryRow[], owner: number, questionId: number, offered: readonly string[]): { answer?: string; other?: AnswerHistoryRow } {
  const typed: { answer?: string; other?: AnswerHistoryRow } = {};
  const asked = rows.findIndex((r) => !r.fromUser && r.messageId === questionId);
  let last: AnswerHistoryRow | undefined;
  rows.forEach((r, i) => {
    // A question this history does not hold: Telegram's own message numbers tell what came later (an app message has none).
    if (asked >= 0 ? i < asked : r.messageId < questionId || r.messageId >= 2 ** 52) return;
    if (!r.fromUser) { last = r; return; }
    if (r.teamPhone || r.forwarded || Number(r.telegramUserId) !== owner || r.text.startsWith('/')) return;
    const same = (a: string): boolean => plain(a) === plain(r.text);
    const under = r.replyToMessageId;
    const elsewhere = under === undefined ? last?.answers?.some(same) && last : rows.find((q) => !q.fromUser && q.messageId === under && q.answers?.length);
    if (elsewhere && elsewhere.messageId !== questionId) return;
    const answer = offered.find(same);
    if (answer === undefined) typed.other = r;
    else typed.answer ??= answer;
  });
  return typed;
}

/** A tap after other words of his own: both arrive as one text, which no check for a bare "yes" takes for one. */
export function tapWithWords(answer: string, at: number, other: AnswerHistoryRow, zone: string | undefined): string {
  const flat = other.text.replace(/\s+/g, ' ').replace(/["“”]/g, "'").trim();
  const words = [...flat].length > 200 ? `${[...flat].slice(0, 199).join('')}…` : flat;
  return `(Button tapped at ${clock(at, zone)} under that question: "${answer}". After the question, at ${clock(Date.parse(other.timestamp ?? ''), zone)}, the same person wrote: "${words}". Go by what the person means and ask if in doubt. Do not act on the tap alone.)`;
}
