/**
 * When the owner's own written word decides a project, with no second tap (docs/specs/cos-owner-pause-record.md §3.2a).
 *
 * The agent's session reads the message in its context, takes it to mean this act, and calls; the server never listens
 * by itself. This file only guards that call: it can start nothing, and all it can do is send the button instead.
 * Every word must be known. A list of forbidden words would let
 * "the pause button looks wrong" pause a project, so one word this file does not know means the button, as before.
 * That costs the owner one tap and harms nothing.
 */
import crypto from 'node:crypto';

export type OwnerWordAction = 'pause' | 'resume' | 'close' | 'reopen';

const ACTS: Record<string, OwnerWordAction> = { pause: 'pause', paused: 'pause', resume: 'resume', unpause: 'resume', close: 'close', reopen: 'reopen' };
const FILLER = new Set(['please', 'let', 'lets', 'us', 'ok', 'okay', 'yes', 'keep', 'this', 'the', 'it', 'work', 'project', 'now', 'again']);
const AGREED = new Set(['agreed', 'agree', 'yes', 'ok', 'okay', 'approved']);
/** Words a marked line may not carry after its act: they make the act conditional or name another one. */
const NOT_PLAIN = /\b(if|unless|only|until|yet|after|once|not|never|don't|pause[ds]?|resume[ds]?|unpause|reopen(ed)?)\b/;
/** Anything that may take a decision back or change it. Wide on purpose: a false hit costs one tap. */
const SPEAKS_OF_IT = /\bpaus|\bunpaus|\bresum|\bclos(e|ed|ing)\b|\bre-?open|\bmerg|\bcontinu|\brestart|\bstart|\bstop|\bundo|\bcancel|\bnever ?mind|\b(go|keep|carry) (on|ahead|again|going)\b|\blet'?s go\b/;
/** Plain ways to take a word back that name no act ("wait", "ok, no", "I changed my mind", "keep it running"). */
const TAKES_BACK = /^((oh|ok|okay|yes|well|hm+|sorry|actually|but|and|please)[\s,.!-]+)*(no|nope|not|don'?t|do not|wait|hold)\b|\bactually\b|\bhold (on|off)\b|\bwait[,.!]|\bnot (yet|now)\b|\bforget (it|that|this|about)\b|\bscratch (that|this)\b|\bignore (that|this|my)\b|\bmy (mind|mistake)\b|\b(leave|keep) (it|this|that|the project|working|running|going)\b/;

/** Lower case, straight quotes, no emoji, single spaces. */
function plain(text: string): string {
  return text.toLowerCase().replace(/[‘’]/g, "'").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, ' ').replace(/\s+/g, ' ').trim();
}
/** Words, and each emoji as a word of its own, so an unknown emoji is an unknown word. */
function words(text: string): string[] {
  return text.toLowerCase().replace(/[‘’']/g, '').match(/[\p{L}\p{N}]+|\p{Extended_Pictographic}/gu) ?? [];
}

/** What a message in the project's own conversation plainly orders, or null when any part of it is not plain. */
export function clearOwnerMessage(text: string, projectNames: string[]): OwnerWordAction | null {
  if (/[?？]/.test(text)) return null;
  const named = new Set(projectNames.flatMap(words));
  // A pause may give any reason after its plain beginning; every other act only after "because".
  const reason = /\b(until|because|while|for now)\b/i.exec(text);
  // The reason is the rest of the same sentence: what follows it, or takes it back, is for the button.
  if (reason && (/[.!;\n]\s*\S/.test(text.slice(reason.index).trim()) || TAKES_BACK.test(plain(text.slice(reason.index))))) return null;
  const head = words(reason ? text.slice(0, reason.index) : text);
  const acts = new Set<OwnerWordAction>();
  for (const w of head) {
    const act = Object.hasOwn(ACTS, w) ? ACTS[w] : undefined;
    // A word that also stands in the project's name proves no order.
    if (act && !named.has(w)) acts.add(act);
    else if (!FILLER.has(w) && !named.has(w)) return null;
  }
  if (acts.size !== 1) return null;
  const [act] = acts;
  // "keep" goes with a pause only; "paused" alone states something, "keep this paused" orders it.
  if (act !== 'pause' && head.includes('keep')) return null;
  if (head.includes('paused') && !head.includes('pause') && !head.includes('keep')) return null;
  if (act !== 'pause' && reason && reason[1].toLowerCase() !== 'because') return null;
  return act;
}

/**
 * What the owner's comment on a document plainly orders: the line he marked begins with the project's name, a colon
 * and the act, and his comment only agrees. A merge ends the project as one of its own, so it is a close.
 */
export function clearOwnerComment(marked: string, comment: string, projectNames: string[]): OwnerWordAction | null {
  const said = words(comment);
  if (!said.length || !said.every((w) => AGREED.has(w)) || /[?？]/.test(comment + marked)) return null;
  const line = plain(marked);
  const name = projectNames.map(plain).filter(Boolean).find((n) => line.startsWith(`${n}:`));
  if (!name) return null;
  const m = /^(pause|resume|close|reopen|merge with another project)(?![\p{L}\p{N}'-])(.*)$/u.exec(line.slice(name.length + 1).trim());
  if (!m || NOT_PLAIN.test(m[2])) return null;
  return m[1].startsWith('merge') ? 'close' : m[1] as OwnerWordAction;
}

/** Whether a later text of the owner's may change the decision (it then has to be a clear word for the same act). */
export function speaksOfDecision(text: string): boolean { const t = plain(text); return SPEAKS_OF_IT.test(t) || TAKES_BACK.test(t); }

/** What may stand right behind the word without a tap: plain agreement or thanks. */
export function plainlyAgrees(text: string): boolean {
  const said = words(text);
  return said.length > 0 && !/[?？]/.test(text) && said.every((w) => AGREED.has(w) || w === 'thanks' || w === 'thank' || w === 'you');
}

/** The word's own key: the same message or comment decides the same act once, whoever calls and however often. */
export function ownerWordId(conversationKey: string, action: OwnerWordAction, sourceKey: string): string {
  return crypto.createHash('sha256').update(JSON.stringify([conversationKey, action, sourceKey])).digest('hex').slice(0, 16);
}

const DONE: Record<OwnerWordAction, { now: string; undo: OwnerWordAction | null }> = {
  pause: { now: 'is paused', undo: 'resume' }, resume: { now: 'is active again', undo: 'pause' },
  close: { now: 'is closed', undo: 'reopen' }, reopen: { now: 'is open again', undo: 'close' },
};

/** The one line the owner gets. A message is quoted (it stands in the same conversation); a document's text is not. */
export function ownerWordLine(input: { action: OwnerWordAction; title: string; at: string; message: string | null; note?: string }): string {
  const d = DONE[input.action];
  const day = new Date(input.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const quote = input.message && input.message.length > 300 ? `${input.message.slice(0, 300).trimEnd()} …` : input.message;
  return [
    quote ? `${input.title} ${d.now}, as you wrote on ${day}: “${quote}”.` : `${input.title} ${d.now}, as you agreed in your comment on ${day}.`,
    ...(input.note ? [`${input.note.replace(/[.\s]+$/, '')}.`] : []),
    ...(input.action === 'close' ? ['Nothing is deleted, and this conversation stays.'] : []),
    `Write “${d.undo}” here to undo it.`,
  ].join(' ');
}
