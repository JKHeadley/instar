/**
 * Project Momentum S11 §3 Source: the purpose record's candidates from the pool history read, and its honest coverage.
 *
 * The agent's own conversation search (`GET /mobile/conversations/search`, keyword and meaning, `scope=pool` when more
 * than one machine is paired) answers from every machine and says which it could not reach (`failedMachines`), which
 * platforms it could not search (`unsearched`), and whether the answer is `partial`. This module turns those answers
 * into owner-only candidates and a coverage verdict. Pure: the caller does the HTTP and supplies the stored-row lookup.
 *
 * Coverage is complete only when every search answered, no machine failed, nothing was left unsearched (a capped answer
 * is complete but truncated), most hits could be matched to one stored row, and every
 * Telegram hit could be read back with its adapter-recorded sender. A hit whose stored row this machine does not hold
 * cannot be sender-checked or quoted exactly, so it is left out and makes the coverage incomplete (never guessed).
 */

export interface PoolSearchAnswer {
  results?: Array<{ ref?: unknown; messageId?: unknown; fromUser?: unknown; snippet?: unknown; machine?: unknown }>;
  partial?: unknown;
  /** More hits than the limit: every machine was still searched; only the lowest-ranked hits were cut. */
  capped?: unknown;
  failedMachines?: unknown;
  unsearched?: unknown;
}

export interface StoredTelegramRow { messageId: number; topicId: number; text: string; fromUser: boolean; timestamp: string; telegramUserId?: number; privacyScope?: string; forwarded?: boolean }

export interface PoolCandidates {
  rows: StoredTelegramRow[];
  complete: boolean;
  failedMachines: string[];
  unsearched: string[];
  /** Hits this machine could not read back (sender or full text unknown here). */
  unheld: number;
  /** Hits whose text matched several stored rows (no message id): left out, never guessed. */
  ambiguous: number;
  partial: boolean;
  /** At least one answer hit its result limit: complete, but truncated to the hits returned (newest kept first). */
  truncated: boolean;
  /** Plain reasons the coverage is incomplete, for the record. */
  gaps: string[];
  /** Notes that do not make the coverage incomplete (truncation, a few ambiguous hits). */
  notes: string[];
}

/** The native Telegram message id a hit names: `in:<n>` / `out:<n>`, a bare number, or a trailing number. */
export function nativeTelegramId(messageId: unknown): number | null {
  const s = String(messageId ?? '');
  const m = /^(?:in|out):(\d+)$/.exec(s) ?? /^(\d+)$/.exec(s) ?? /(\d+)$/.exec(s);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function poolSearchCandidates(
  answers: ReadonlyArray<PoolSearchAnswer | null>,
  /** The stored row for a hit: by its message id when it names one; by its text only when it names none ('ambiguous' when several rows match). */
  lookup: (topicId: number, nativeId: number | null, snippet: string) => StoredTelegramRow | null | 'ambiguous',
  isOwner: (row: StoredTelegramRow) => boolean,
): PoolCandidates {
  const failed = new Set<string>(); const unsearched = new Set<string>(); const gaps: string[] = [];
  let partial = false; let unheld = 0; let ambiguous = 0; let capped = false; let telegramHits = 0;
  const seen = new Set<string>(); const rows: StoredTelegramRow[] = [];
  for (const a of answers) {
    if (!a) { partial = true; gaps.push('a search did not answer'); continue; }
    if (a.partial === true) partial = true;
    if (a.capped === true) capped = true;
    for (const m of Array.isArray(a.failedMachines) ? a.failedMachines : []) if (typeof m === 'string') failed.add(m);
    for (const u of Array.isArray(a.unsearched) ? a.unsearched : []) if (typeof u === 'string') unsearched.add(u);
    for (const r of Array.isArray(a.results) ? a.results : []) {
      if (r.fromUser !== true) continue; // only messages from a person can be the owner's
      const t = /^telegram:(\d{1,20})$/.exec(String(r.ref ?? ''));
      if (!t) continue; // app and Slack hits carry only a snippet: they cannot be quoted exactly here (out of scope)
      const topicId = Number(t[1]);
      telegramHits++;
      const row = lookup(topicId, nativeTelegramId(r.messageId), typeof r.snippet === 'string' ? r.snippet : '');
      if (row === 'ambiguous') { ambiguous++; continue; } // never guess which of several stored rows a snippet came from
      if (!row) { unheld++; continue; }
      const id = `${row.topicId}:${row.messageId}`;
      if (seen.has(id)) continue; seen.add(id);
      // §4 Sender: the adapter-recorded sender on the stored row, never the search row's fromUser flag alone.
      if (row.fromUser && isOwner(row)) rows.push(row);
    }
  }
  const notes: string[] = [];
  if (failed.size) gaps.push(`machines not reached: ${[...failed].sort().join(', ')}`);
  if (unsearched.size) gaps.push(`not searched: ${[...unsearched].sort().join(', ')}`);
  if (unheld) gaps.push(`${unheld} message(s) held only on another machine could not be read back here`);
  // A few ambiguous hits are skipped and noted; they make the coverage incomplete only when they are most of the hits.
  const mostlyAmbiguous = ambiguous > 0 && ambiguous * 2 > telegramHits;
  if (mostlyAmbiguous) gaps.push(`${ambiguous} of ${telegramHits} hit(s) matched several stored messages and were left out`);
  else if (ambiguous) notes.push(`${ambiguous} hit(s) matched several stored messages and were left out`);
  // A capped answer reached every machine: complete but truncated. A partial answer with no cap, no failed machine and
  // nothing unsearched has no named cause, and stays a gap.
  const truncated = capped && failed.size === 0 && unsearched.size === 0;
  if (truncated) notes.push('the search returned more matches than its limit: the record rests on the newest hits returned');
  const partialUnexplained = partial && !capped && failed.size === 0 && unsearched.size === 0;
  if (partialUnexplained) gaps.push('partial: unnamed');
  const missingAnswer = answers.some((x) => !x);
  const complete = !missingAnswer && !partialUnexplained && failed.size === 0 && unsearched.size === 0 && unheld === 0 && !mostlyAmbiguous;
  rows.sort((x, y) => Date.parse(y.timestamp) - Date.parse(x.timestamp)); // newest first
  return { rows, complete, failedMachines: [...failed].sort(), unsearched: [...unsearched].sort(), unheld, ambiguous, partial, truncated, gaps, notes };
}
