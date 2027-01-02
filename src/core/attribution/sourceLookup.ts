/** Explicit searches only. Automatic checks continue to use the evidence-only search. */
import type { TopicMessage } from '../../memory/TopicMemory.js';
import type { AttributionJudge } from './AttributionJudge.js';
import { refFor, searchWords, type FindCandidate, type FindOptions, type FindResult, type LocalFindDeps } from './findSources.js';
import { formatMarker, type SourceRef } from './marker.js';
import { checkEligibility, samePerson, type IdentityMap } from './recordEligibility.js';

export const IMPORT_NOTICE = 'Sender as recorded in imported history, not proven.';
const DAY = 86_400_000;
/** Half of the time for the two model questions. The rewording may take three quarters of it all, because without it a short form is
 * never looked for; the ranking gets the rest. With the shared wait for other machines the answer stays under the route's 30 seconds. */
export const MODEL_WAIT_MS = 7_000;

/** Word matches shown, also behind the model's picks: the best three, then those whose words most wordings share. */
const UNRANKED_SHOWN = 10;

/** A model that is late counts as unavailable, whatever its provider still does with the question. */
async function inTime<T>(answer: Promise<T | null>, waitMs: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([answer, new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), waitMs); })]);
  } finally {
    clearTimeout(timer);
  }
}

export function validBefore(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
}

// Older peers return only the date. Keep a day only when it ended by the cutoff.
function withinLimit(timestamp: unknown, limit: number, date?: string): boolean {
  if (timestamp === undefined && date && /^\d{4}-\d\d-\d\d$/.test(date)) return Date.parse(date) + DAY - 1 <= limit;
  return typeof timestamp === 'string' && timestamp.includes('T') && Date.parse(timestamp) <= limit;
}

function importedPerson(row: Partial<TopicMessage>, identity: IdentityMap): string | null {
  if (row.origin !== 'imported' || row.fromUser !== true || (row.forwarded != null && row.forwarded !== false)
    || row.userId != null || (row.privacyScope != null && row.privacyScope !== 'private') || (!Number.isSafeInteger(row.telegramUserId) || Number(row.telegramUserId) <= 0)
    || !Number.isSafeInteger(row.topicId) || !Number.isSafeInteger(row.messageId)
    || typeof row.text !== 'string' || typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp))) return null;
  return identity('telegram', String(row.telegramUserId), { conversation: String(row.topicId) });
}

export function importedReader(identity: IdentityMap, memory: LocalFindDeps['topicMemory']) {
  return (ref: SourceRef, remote?: Record<string, unknown>): Record<string, unknown> | null => {
    if (ref.channel !== 'telegram') return null;
    const row: Partial<TopicMessage> | null | undefined = remote ?? memory?.()?.getMessageByNumber(Number(ref.conversation), Number(ref.message));
    if (!row || String(row.topicId) !== ref.conversation || String(row.messageId) !== ref.message || !importedPerson(row, identity)) return null;
    // Never copy a peer's provenance, display name or authority fields.
    return { origin: 'imported', fromUser: true, text: row.text, timestamp: row.timestamp, forwarded: row.forwarded,
      telegramUserId: row.telegramUserId, topicId: row.topicId, messageId: row.messageId };
  };
}

/** VM, CI, PR: too short for the word list, but often the only word a message has for its subject. */
const SHORT_FORM = /(?<![\p{L}\p{N}])[A-Z][A-Z0-9]{1,2}(?=s?(?![\p{L}\p{N}]))/gu;

/** In capitals these may be meant as a name, but as words they stand in nearly every message. */
const ORDINARY = new Set('all am an and any are as at be but by can did do for get go had has he her him his how if in is it its let me my new no not now of off ok on one or our out own see she so the to too two up us use was way we who why yes yet you'.split(' '));

/** The words to look for, each with the number of wordings that use it. */
function terms(options: FindOptions): Map<string, number> {
  const uses = new Map<string, number>();
  for (const wording of [options.claim, ...(options.phrases ?? [])]) {
    const short = (wording.match(SHORT_FORM) ?? []).map(word => word.toLowerCase()).filter(word => !ORDINARY.has(word));
    for (const word of new Set([...searchWords(wording, options.person), ...short])) uses.set(word, (uses.get(word) ?? 0) + 1);
  }
  return uses;
}

/** A short form counts only as a word of its own ("vm" or "VMs"), never inside another word. */
function matcher(word: string): (text: string) => boolean {
  if (word.length > 3) return text => text.includes(word);
  const alone = new RegExp(`(?<![\\p{L}\\p{N}])${word}s?(?![\\p{L}\\p{N}])`, 'u');
  return text => alone.test(text);
}

/** `weighed`: a word counts by how many wordings use it. That brings up the subject most wordings share, but can push out a message that only
 * one of them meets. So the model chooses from the even order, and an unranked list begins with it. */
function order(rows: FindCandidate[], options: FindOptions, warnings?: string[], weighed = false): FindCandidate[] {
  const date = options.around?.date;
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const close = rows.filter(r => Math.abs(Date.parse(r.ref.date) - Date.parse(date)) <= DAY);
    if (close.length) {
      rows = close;
      warnings?.push('Searched within one day of ' + date + ' only.');
    }
    else warnings?.push('No matches near the requested date. Searched all dates.');
  }
  const words = [...terms(options)].map(([word, uses]) => ({ uses, isIn: matcher(word) }));
  const counts = words.map(() => 0);
  const matches = rows.map(row => {
    const text = row.text.toLowerCase();
    return words.flatMap((word, i) => {
      if (!word.isIn(text)) return [];
      counts[i]++;
      return [i];
    });
  });
  const now = options.before ? Date.parse(options.before) : Date.now();
  const weights = counts.map((n, i) => (Math.log((rows.length + 1) / (n + 1)) + 0.01) * (weighed ? words[i].uses : 1));
  return rows.map((row, i) => {
    const age = Math.max(0, (now - Date.parse(options.before && row.timestamp ? row.timestamp : row.ref.date)) / DAY);
    const score = matches[i].reduce((sum, j) => sum + weights[j], 0) * (0.15 + 0.5 ** (age / 14));
    return { row, score };
  }).sort((a, b) => b.score - a.score).map(({ row }) => row);
}

async function collect(deps: LocalFindDeps, options: FindOptions) {
  const words = [...terms(options).keys()];
  const rows: FindCandidate[] = [];
  if (!words.length) return rows;
  const matchers = words.map(matcher);
  const shares = (text: string) => { const lower = text.toLowerCase(); return matchers.some(isIn => isIn(lower)); };
  const live = new Set<string>();
  const limit = options.before === undefined ? undefined : Date.parse(options.before);
  for (const channel of ['telegram', 'slack', 'imessage', 'whatsapp'] as const) {
    if (options.around?.topicId !== undefined && channel !== 'telegram') continue;
    const matches = await deps.readers.searchLog(channel, words, Number.MAX_SAFE_INTEGER);
    for (const [key, row] of matches) {
      if (channel === 'telegram') live.add(key);
      if (limit !== undefined && !withinLimit(row.timestamp, limit)) continue;
      const ref = refFor(channel, key, row.timestamp);
      if (!ref || typeof row.text !== 'string' || !Number.isFinite(Date.parse(ref.date)) || !shares(row.text)) continue;
      if (options.around?.topicId !== undefined && ref.conversation !== String(options.around.topicId)) continue;
      const eligible = checkEligibility({ channel, conversation: ref.conversation, row, person: options.person, identity: deps.identity,
        authorship: channel === 'telegram' ? deps.readers.authorshipOf(row) : undefined });
      if (eligible.eligible) rows.push({ ref, text: row.text, marker: formatMarker(ref, 'private'), strength: eligible.strength, machine: deps.machine,
        ...(limit !== undefined ? { timestamp: String(row.timestamp) } : {}) });
    }
  }
  const memory = deps.topicMemory?.();
  if (memory?.isReady()) {
    for (const row of memory.importedMessages()) {
      if (options.around?.topicId !== undefined && row.topicId !== options.around.topicId) continue;
      const key = String(row.topicId) + '/' + row.messageId;
      if (live.has(key) || typeof row.text !== 'string') continue;
      if (limit !== undefined && !withinLimit(row.timestamp, limit)) continue;
      if (!shares(row.text)) continue;
      const person = importedPerson(row, deps.identity);
      if (!person || !samePerson(options.person, person)) continue;
      const ref = refFor('telegram', key, row.timestamp)!;
      rows.push({ ref, text: row.text, marker: formatMarker(ref, 'private'), strength: 'imported', machine: deps.machine,
        ...(limit !== undefined ? { timestamp: String(row.timestamp) } : {}) });
    }
  }
  return rows;
}

function preview(row: FindCandidate) {
  return { ...row, text: row.text.slice(0, 600), notice: row.strength === 'imported' ? 'Suggestion. ' + IMPORT_NOTICE : 'Suggestion only.' };
}

export async function lookupLocal(deps: LocalFindDeps, options: FindOptions): Promise<FindCandidate[]> {
  return order(await collect(deps, options), options).slice(0, 40).map(preview);
}

type Peer = { machine: string; answered: boolean; candidates?: FindCandidate[] };
export async function lookupSources(deps: LocalFindDeps & { judge: AttributionJudge; askPeers?: (options: FindOptions) => Promise<Peer[]> },
  input: FindOptions, waitMs = MODEL_WAIT_MS): Promise<FindResult> {
  const asked = performance.now();
  const expansion = await inTime(deps.judge.reword(input.claim), 1.5 * waitMs);
  const rankWaitMs = Math.max(waitMs / 2, 2 * waitMs - (performance.now() - asked));
  const warnings = expansion ? [] : ['Rewording unavailable. Used the claim’s own words.'];
  const date = input.around?.date ?? input.claim.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? (expansion?.date && new RegExp('\\b0?' + Number(expansion.date.slice(8)) + '(?!\\d)').test(input.claim) ? expansion.date : undefined);
  const options = { ...input, phrases: expansion?.phrases, around: { ...input.around, date } };
  const [local, peers] = await Promise.all([collect(deps, options), deps.askPeers?.(options) ?? []]);
  const limit = options.before === undefined ? undefined : Date.parse(options.before);
  const unique = new Map<string, FindCandidate>();
  for (const row of [...local, ...peers.flatMap(p => p.answered ? p.candidates ?? [] : [])]) {
    if (typeof row?.ref?.date !== 'string' || !Number.isFinite(Date.parse(row.ref.date))) continue;
    if (limit !== undefined && !withinLimit(row.timestamp, limit, row.ref.date)) continue;
    if (!unique.has(row.marker) || unique.get(row.marker)?.strength === 'imported') unique.set(row.marker, row);
  }
  const even = order([...unique.values()], options, warnings);
  const best = even.slice(0, 40).map(preview);
  const unranked = [...new Set([...even.slice(0, 3), ...order([...unique.values()], options, undefined, true)])].slice(0, UNRANKED_SHOWN).map(preview);
  const ranking = await inTime(deps.judge.rerank(input.claim, best.map(r => r.text), true), rankWaitMs);
  if (!ranking) warnings.push('Ranking unavailable. Suggestions use word matches and dates.');
  // The model may say that no message supports the claim. A question supports nothing, and the same claim gets
  // another answer a minute later, so neither its "none" nor its picks hide messages that share words with the claim.
  const wordMatch = ranking?.length === 0 && best.length > 0;
  if (wordMatch) warnings.push('No message was found that clearly supports this. These only share words with it or with a rewording of it. A name, place or date from the message helps.');
  const picks = ranking ? [...new Set(ranking)].map(i => best[i]) : [];
  const picked = new Set(picks.map(row => row.marker));
  const suggestions = ranking ? [...picks, ...unranked.filter(row => !picked.has(row.marker))
    .map(row => ({ ...row, notice: 'Word match only, no proof who said it. ' + row.notice }))] : unranked;
  const failed = peers.filter(p => !p.answered).map(p => p.machine);
  if (!suggestions.length) warnings.push(`Nothing found. That does not prove it was never said${failed.length ? `, and ${failed.length} other machine(s) could not be asked` : ''}.`);
  return { suggestions, warnings, note: suggestions.length ? 'found' : 'no-literal-match', failed };
}
