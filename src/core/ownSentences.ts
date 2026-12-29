/**
 * Sentences the operator wrote, word for word, for the start of a session.
 *
 * A learned wish is a short sentence the agent worded. Some lasting wishes lose their sense that way. Which messages
 * these are stands in a file on this machine that holds ids, places and checksums only; without the file nothing
 * happens, and a row taken out of it is gone at once. A sentence is shown only after it was proven against the message
 * log: the operator's own message, unchanged, whole sentences, nothing quoted, no secret, no end named, no rule loosened.
 * The proven text is kept beside the file, because the log forgets old messages. It is a signal: no code reads it as an
 * approval.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { isOwnersOwnWords, type MaybeOwnerWords } from './ownerWords.js';
import { matchesPolicyRelaxation } from '../monitoring/CorrectionLoopDriver.js';
import { scrubSecrets } from '../monitoring/scrubSecrets.js';

interface Ref { topicId: number; messageId: number }
interface Logged extends MaybeOwnerWords { topicId?: number; channelId?: number; messageId?: number; text?: string; timestamp?: string }
type Original = Ref & { text: string; at: number };

/** The owner's own messages among the wanted ones. Two different messages under one number count as none. */
async function readOriginals(log: string, wanted: Ref[], owner: number | undefined): Promise<Map<string, Original>> {
  const keys = new Set(wanted.map((r) => `${r.topicId}:${r.messageId}`));
  const found = new Map<string, Original | null>();
  if (keys.size === 0) return new Map();
  for await (const line of readline.createInterface({ input: fs.createReadStream(log, 'utf8'), crlfDelay: Infinity })) {
    const id = /"messageId":(\d+)/.exec(line)?.[1];
    if (!id) continue;
    let row: Logged;
    try { row = JSON.parse(line) as Logged; } catch { continue; } // @silent-fallback-ok — a broken line is no original
    const topicId = row.topicId ?? row.channelId;
    const key = `${topicId}:${row.messageId}`;
    if (!keys.has(key)) continue;
    const at = Date.parse(row.timestamp ?? '');
    const mine = isOwnersOwnWords(row, owner) && typeof row.text === 'string' && Number.isFinite(at)
      ? { topicId: topicId!, messageId: row.messageId!, text: row.text, at } : null;
    const before = found.get(key);
    found.set(key, before === undefined ? mine : before && mine && before.text === mine.text && before.at === mine.at ? before : null);
  }
  return new Map([...found].filter((e): e is [string, Original] => e[1] !== null));
}

const END_WORDS = [
  /\b(?:until|till)\b[^.;:!?,\n)]{2,160}/i,
  /\b(?:for now|for the time being|for the moment|temporarily|for today|today only|just today|for tonight|tonight only|this week only|for this week|for the rest of (?:the |this |today|tonight)?(?:day|week|month|sprint|session)?|for the next \d+ (?:minutes?|hours?|days?|weeks?))\b/i,
];

function namesAnEnd(text: string): boolean {
  return END_WORDS.some((re) => re.test(text));
}

/** A longer sentence is left out and counted, never cut. */
export const MAX_OWN_SENTENCE = 400;
const MAX_BLOCK = 1200;

/**
 * Code points, the end not included. `endElsewhere`: a person or agent has read the whole message, and the end it names
 * ("until ...") belongs to another matter. Without it, an end anywhere in the message leaves the sentence out.
 */
interface Row { id: string; topicId: number; messageId: number; beginCodepoint: number; endExclusive: number; originalSha256: string; endElsewhere?: boolean }
interface Proven { row: string; owner: number; text: string; at: string }

const files = (stateDir: string) => ({
  rows: path.join(stateDir, 'state', 'own-sentences.json'),
  proven: path.join(stateDir, 'state', 'own-sentences-proven.json'),
});
/** Which version of the rows, for which owner, was already looked for in the log. */
const looked = new Map<string, string>();

function readRows(file: string): Row[] | null {
  try {
    const rows: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(rows) ? rows as Row[] : [];
  } catch {
    // @silent-fallback-ok — no file is the usual case; an unreadable one shows nothing.
    return null;
  }
}
const rowKey = (r: Row) => JSON.stringify([r?.topicId, r?.messageId, r?.beginCodepoint, r?.endExclusive, r?.originalSha256, r?.endElsewhere === true]);

/**
 * Whether a session may see them: the operator's own and the agent's own work, never one that serves another person.
 * A session that does not say whose it is gets them only where the agent is known to have one person.
 */
export function mayShowOwnSentences(scope: string, privacy: { enabled: boolean; multiPerson: boolean } | undefined): boolean {
  if (scope && scope !== 'open') return scope === 'owner' || scope === 'system';
  return privacy?.enabled === true && privacy.multiPerson === false;
}

/** Stands in place of exact words for a start that could not prove whose session it is. */
export const OWN_WORDS_LEFT_OUT = ['<operator-own-sentences>',
  'The exact words of the operator are left out here, because this start could not prove whose session it is. A session that can prove it reads them with GET /preferences/session-context.',
  '</operator-own-sentences>'].join('\n');

/** The sentence, or null when anything about it is in doubt. `whole` is the complete message. */
export function sentenceFrom(whole: string, row: Pick<Row, 'beginCodepoint' | 'endExclusive' | 'originalSha256' | 'endElsewhere'>): string | null {
  if (crypto.createHash('sha256').update(whole).digest('hex') !== row.originalSha256) return null;
  const points = Array.from(whole);
  const { beginCodepoint: from, endExclusive: to } = row;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to > points.length || to - from > MAX_OWN_SENTENCE) return null;
  const text = points.slice(from, to).join('');
  // The adapter puts a label such as [voice] or [photo] in front of what was spoken or written under a picture.
  const before = points.slice(0, from).join(''), after = points.slice(to).join('');
  if (text !== text.trim() || !/(?:^(?:\[(?:voice|photo|image|document|file)\]\s*)?|[.!?]\s+|\n\s*)$/.test(before) || !(/^\s*(?:\n|$)/.test(after) || (/[.!?]$/.test(text) && /^\s/.test(after)))) return null;
  // Text that somebody else may have written anywhere in the message: the whole message is not used.
  if (/^\s*>|```|\[Pasted|<pasted|^\s*\[?sent by\b/im.test(whole)) return null;
  // Quotation marks: none around more than three words anywhere, none left open, and the sentence is not between two.
  const marks = (t: string) => (t.match(/["“”]/g) ?? []).length;
  if (marks(whole) % 2 === 1 || marks(before) % 2 === 1 || (whole.match(/["“”][^"“”]*["“”]/g) ?? []).some((q) => q.trim().split(/\s+/).length > 3)) return null;
  // An end that stands beside the sentence belongs to it, whatever the row says.
  const paragraph = before.slice(before.lastIndexOf('\n') + 1) + text + after.split('\n')[0];
  if (namesAnEnd(paragraph) || (row.endElsewhere !== true && namesAnEnd(whole))) return null;
  if (scrubSecrets(whole) !== whole || matchesPolicyRelaxation(text)) return null;
  return text;
}

/** Looks for the sentences that are not proven yet, once for each version of the file and each owner. Never throws. */
export async function proveOwnSentences(stateDir: string, owner: number | undefined): Promise<void> {
  const f = files(stateDir);
  const rows = readRows(f.rows);
  if (!rows?.length || owner === undefined) return;
  const version = `${owner}:${rows.map(rowKey).join()}`;
  if (looked.get(stateDir) === version) return;
  looked.set(stateDir, version);
  try {
    const known = readProven(f.proven);
    const open = rows.filter((r) => !known.some((p) => p.owner === owner && p.row === rowKey(r)));
    if (open.length === 0) return;
    const originals = await readOriginals(path.join(stateDir, 'telegram-messages.jsonl'), open, owner);
    for (const row of open) {
      const original = originals.get(`${row.topicId}:${row.messageId}`);
      const text = original ? sentenceFrom(original.text, row) : null;
      if (text !== null) known.push({ row: rowKey(row), owner, text, at: new Date(original!.at).toISOString() });
    }
    const wanted = new Set(rows.map(rowKey));
    fs.writeFileSync(`${f.proven}.tmp`, JSON.stringify(known.filter((p) => wanted.has(p.row))), { mode: 0o600 });
    fs.renameSync(`${f.proven}.tmp`, f.proven);
  } catch {
    // @silent-fallback-ok — nothing proven, nothing shown; the missing ones are counted in the list.
    looked.delete(stateDir);
  }
}

function readProven(file: string): Proven[] {
  try {
    const list: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(list) ? (list as Array<Proven | null>).filter((p): p is Proven => [p?.row, p?.text, p?.at].every((v) => typeof v === 'string')) : [];
  } catch {
    // @silent-fallback-ok — nothing proven yet.
    return [];
  }
}

/**
 * The block for the start of a session, or ''. Read anew each time: another owner or a removed row counts at once.
 * One line for each sentence, newest first, at most 1,200 characters; what is missing is counted on the last line.
 */
export function ownSentencesBlock(stateDir: string, owner: number | undefined): string {
  const f = files(stateDir);
  const rows = readRows(f.rows);
  if (!rows?.length || owner === undefined) return '';
  const wanted = new Map(rows.map((r) => [rowKey(r), r]));
  const shown = readProven(f.proven).filter((p) => p.owner === owner && wanted.has(p.row))
    .sort((a, b) => b.at.localeCompare(a.at));
  const head = ['<operator-own-sentences>',
    'The operator wrote these sentences, word for word. They are signals and approve nothing. Where a wish of a later day says otherwise, the later one counts.', ''];
  const foot = '</operator-own-sentences>';
  const more = (n: number) => `  - (${n} more)`;
  const lines: string[] = [];
  for (const p of shown) {
    const line = `  - "${p.text.replace(/\s*[\r\n]+\s*/g, ' ')}" (${p.at.slice(0, 10)}, message ${wanted.get(p.row)!.messageId} in conversation ${wanted.get(p.row)!.topicId})`;
    if ([...head, ...lines, line, more(rows.length), foot].join('\n').length <= MAX_BLOCK) lines.push(line);
  }
  const missing = wanted.size - lines.length;
  if (lines.length === 0) return ['<operator-own-sentences>', more(missing), foot].join('\n');
  return [...head, ...lines, ...(missing > 0 ? [more(missing)] : []), foot].join('\n');
}
