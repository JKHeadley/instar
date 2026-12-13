/**
 * The `pr-description-diff` card (docs/specs/pr-description-route.md section 3).
 *
 * A body-only `github_update_pull_request` call whose input is too large for a one-action card is
 * shown as the diff of the live description to the new one. Every changed character is shown and
 * nothing is cut: lines keep their terminators, every control, format and separator code point is
 * shown as a code, long changed lines get a character-level diff, and wrapping is lossless. A card
 * that does not fit the renderer's limits is not sent (`too-large-change`), and the refusal says how
 * much did fit. The approval binds the action identity (which covers the whole new body) and the
 * exact-bytes hash of the description it was shown against.
 */
import crypto from 'node:crypto';
import type { DerivedEffect } from '../../data/effect-kinds.js';
import { PR_DESCRIPTION_TUNING_DEFAULTS, tuned } from './prDescriptionTuning.js';

export const PR_DESCRIPTION_ACTION = 'github_update_pull_request';
export const PR_DESCRIPTION_SERVICE = 'codex_apps';
const BODY_ONLY_KEYS = ['body', 'pr_number', 'repository_full_name'];

/** GitHub's own limit on a pull request body. */
export const MAX_PR_BODY_CHARS = 65_536;
/** The whole card, header and footer included: the renderer's capacity (`appApprovalSummaryLines`). */
export const MAX_DIFF_CARD_ENTRIES = 40;
/** Code points of shown text per entry; with its two-character prefix an entry stays under 400. */
export const DIFF_WRAP_CHARS = 380;
/** Characters of context either side of a changed span inside a long line. */
const CHAR_CONTEXT = 40;
/**
 * The caller's deadline (section 3, Budget): the hook's 8 s fetch abort, or the forward's 6 s on a forwarded call
 * (routes.ts TRUST_ADMISSION_FORWARD_TIMEOUT_MS). The live read gets what is left of it, minus the delivery reserve.
 */
export const PR_ADMISSION_DEADLINE_LOCAL_MS = 8_000;
export const PR_ADMISSION_DEADLINE_FORWARDED_MS = 6_000;
/**
 * Delivery reserve (section 3, Budget; a tunable default, not a floor). With no samples: 3 s. With samples: an
 * exponentially weighted moving average over the last 20, times 1.2 headroom, computed together with the current
 * deadline: the reserve never exceeds 0.75 of that deadline, so the read always keeps a share of it. Each of these
 * numbers is a default read from `trustJourney.prDescription.tuning` (prDescriptionTuning.ts).
 */
export const DELIVERY_RESERVE_START_MS = PR_DESCRIPTION_TUNING_DEFAULTS.deliveryReserveStartMs;
export const DELIVERY_RESERVE_SAMPLES = PR_DESCRIPTION_TUNING_DEFAULTS.deliveryReserveSamples;
export const DELIVERY_RESERVE_EARLY_HEADROOM = PR_DESCRIPTION_TUNING_DEFAULTS.deliveryReserveHeadroom;

/** Where the reserve came from, so it can be logged with its value. */
export type DeliveryReserveSource = 'operator' | 'start' | 'ewma' | 'deadline-share';

/** The EWMA of the samples in order (oldest first), seeded with the first. Pure. */
export function ewma(samples: readonly number[], alpha: number): number {
  let e = samples[0] as number;
  for (let i = 1; i < samples.length; i++) e = alpha * (samples[i] as number) + (1 - alpha) * e;
  return e;
}

/**
 * The delivery reserve and its source. An operator's `trustJourney.prDescriptionDeliveryReserveMs` (a finite number
 * above 0) is used as given, and the caller logs it with its value. Otherwise, from this process's in-memory samples:
 * the start value with none, else the EWMA of the last samples times the headroom; either is capped at the deadline
 * share of `deadlineMs` when a deadline is given. Pure apart from reading the tunables.
 */
export function deliveryReserve(samples: readonly number[], operatorMs?: unknown, deadlineMs?: number): { ms: number; source: DeliveryReserveSource } {
  if (typeof operatorMs === 'number' && Number.isFinite(operatorMs) && operatorMs > 0) return { ms: operatorMs, source: 'operator' };
  const last = samples.filter((x) => Number.isFinite(x) && x >= 0).slice(-tuned('deliveryReserveSamples'));
  const raw = last.length === 0 ? { ms: tuned('deliveryReserveStartMs'), source: 'start' as const }
    : { ms: Math.ceil(ewma(last, tuned('deliveryReserveAlpha')) * tuned('deliveryReserveHeadroom')), source: 'ewma' as const };
  if (typeof deadlineMs === 'number' && Number.isFinite(deadlineMs) && deadlineMs > 0) {
    const cap = Math.floor(deadlineMs * tuned('deliveryReserveDeadlineShare'));
    if (raw.ms > cap) return { ms: cap, source: 'deadline-share' };
  }
  return raw;
}

/** The reserve's value alone (see `deliveryReserve`). Pure. */
export function deliveryReserveMs(samples: readonly number[], operatorMs?: unknown, deadlineMs?: number): number {
  return deliveryReserve(samples, operatorMs, deadlineMs).ms;
}

/**
 * The live read's budget: the time left before the caller's deadline, minus the delivery reserve. Zero or less
 * means no read is started (the call answers `baseline-unreadable` and the server keeps the request, round 7). Pure.
 */
export function descriptionReadBudgetMs(deadlineMs: number, elapsedMs: number, reserveMs: number): number {
  if (!Number.isFinite(deadlineMs) || !Number.isFinite(elapsedMs) || !Number.isFinite(reserveMs)) return 0;
  return Math.floor(deadlineMs - Math.max(0, elapsedMs) - reserveMs);
}
/** Separates a line's content from its terminator in a comparison key (a NUL never ends a key early). */
const KEY_SEP = String.fromCharCode(0);

export interface DescriptionTarget {
  repository: string;
  prNumber: number;
  body: string;
}

function target(effect: DerivedEffect | null, input: unknown): DescriptionTarget | null {
  if (!effect || !effect.matched || effect.service !== PR_DESCRIPTION_SERVICE || effect.action !== PR_DESCRIPTION_ACTION) return null;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const rec = input as Record<string, unknown>;
  const repo = rec.repository_full_name, n = rec.pr_number, body = rec.body;
  if (typeof repo !== 'string' || !/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(repo)) return null;
  const prNumber = typeof n === 'number' ? n : typeof n === 'string' && /^[0-9]+$/.test(n) ? Number(n) : NaN;
  if (!Number.isSafeInteger(prNumber) || prNumber < 1) return null;
  if (typeof body !== 'string' || body.length > MAX_PR_BODY_CHARS) return null;
  if (!Array.isArray(effect.audience) || effect.audience[0] !== repo.toLowerCase()) return null;
  return { repository: repo, prNumber, body };
}

/** Any `github_update_pull_request` call carrying a body (what a small one-action edit's readback reads). */
export function descriptionTarget(effect: DerivedEffect | null, input: unknown): DescriptionTarget | null {
  return target(effect, input);
}

/**
 * A body-only update: exactly `repository_full_name`, `pr_number` and `body`, and no other key. Until the
 * real connector envelope is captured (section 6), a key holding null is another key, so the call keeps
 * today's result rather than being guessed absent.
 */
export function bodyOnlyUpdate(effect: DerivedEffect | null, input: unknown): DescriptionTarget | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const keys = Object.keys(input as object).sort();
  if (keys.length !== BODY_ONLY_KEYS.length || keys.some((k, i) => k !== BODY_ONLY_KEYS[i])) return null;
  return target(effect, input);
}

/** SHA-256 of the exact bytes, no normalization (a body that differs by one byte is a different body). */
export function bodySha(body: string | null | undefined): string {
  return crypto.createHash('sha256').update(String(body ?? ''), 'utf8').digest('hex');
}

// ── Showing text ──

/**
 * Code points shown as codes: every control, format, line and paragraph separator, private-use code point,
 * the spaces that look like a plain space (no-break, figure and narrow no-break), the Hangul fillers that
 * render as nothing, and the card's own marks.
 */
const ESCAPED = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\u00a0\u2007\u202f\u115f\u1160\u3164\uffa0\\⟨…↪]/u;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const BACKSLASH = String.fromCharCode(92);

function codeFor(ch: string): string {
  if (ch === BACKSLASH) return BACKSLASH + BACKSLASH;
  const cp = ch.codePointAt(0)!;
  return cp <= 0xffff ? `${BACKSLASH}u${cp.toString(16).padStart(4, '0')}` : `${BACKSLASH}u{${cp.toString(16)}}`;
}

/**
 * Text as display tokens: each token is one grapheme, or one escape code. A grapheme holding any code
 * point that must be shown as a code is broken into its code points, each shown as itself or as a code.
 */
function tokens(text: string): string[] {
  const out: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    if (!ESCAPED.test(segment)) { out.push(segment); continue; }
    for (const ch of segment) out.push(ESCAPED.test(ch) ? codeFor(ch) : ch);
  }
  return out;
}

/** A line's content as tokens: trailing spaces, tabs and carriage returns shown as named markers. */
function contentTokens(content: string): string[] {
  const trail = /[ \t\r]+$/.exec(content)?.[0] ?? '';
  const named = [...trail].map((c) => (c === ' ' ? '⟨space⟩' : c === '\t' ? '⟨tab⟩' : '⟨CR⟩'));
  return [...tokens(content.slice(0, content.length - trail.length)), ...named];
}

/** Titles longer than this many display tokens are cut on the card. */
export const MAX_TITLE_TOKENS = 120;
const QUOTE = String.fromCharCode(34);

/**
 * The escaped title for the header (and for binding). A double quote is shown as a code, since the header
 * quotes the title. A title over 120 display tokens is cut and marked, with the full title's hash, so one
 * long title cannot push every change on its pull request to too-large-change and the cut stays bound.
 */
export function escapedTitle(title: string): string {
  const toks = tokens(title).map((t) => (t === QUOTE ? codeFor(t) : t));
  if (toks.length <= MAX_TITLE_TOKENS) return toks.join('');
  return `${toks.slice(0, MAX_TITLE_TOKENS).join('')}…⟨title cut, sha256 ${bodySha(title).slice(0, 16)}⟩`;
}

const cpLen = (s: string) => Array.from(s).length;

/** Entries for one prefix and its tokens, wrapped at 380 code points with `↪ `; never splits a token. */
function wrap(prefix: '+ ' | '- ' | '  ', toks: string[]): string[] {
  const out: string[] = [];
  let line = '', count = 0;
  for (const t of toks) {
    const n = cpLen(t);
    if (count > 0 && count + n > DIFF_WRAP_CHARS) { out.push(line); line = ''; count = 0; }
    line += t; count += n;
  }
  out.push(line);
  return out.map((text, i) => (i === 0 ? prefix : '↪ ') + text);
}

// ── Lines and the diff ──

interface Line { content: string; term: '\r\n' | '\n' | '' }

function splitLines(body: string): Line[] {
  if (!body) return [];
  const out: Line[] = [];
  let start = 0;
  for (;;) {
    const nl = body.indexOf('\n', start);
    if (nl < 0) { if (start < body.length) out.push({ content: body.slice(start), term: '' }); return out; }
    const raw = body.slice(start, nl);
    out.push(raw.endsWith('\r') ? { content: raw.slice(0, -1), term: '\r\n' } : { content: raw, term: '\n' });
    start = nl + 1;
  }
}

type Op = { op: ' ' | '-' | '+'; line: Line; oldLine: number };

function editScript(a: Line[], b: Line[], key: (l: Line) => string): Op[] {
  const ka = a.map(key), kb = b.map(key);
  let head = 0;
  while (head < a.length && head < b.length && ka[head] === kb[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && ka[a.length - 1 - tail] === kb[b.length - 1 - tail]) tail++;
  const ops: Op[] = a.slice(0, head).map((line, i) => ({ op: ' ', line, oldLine: i + 1 }));
  const am = ka.slice(head, a.length - tail), bm = kb.slice(head, b.length - tail);
  const removed = (x: number): Op => ({ op: '-', line: a[head + x], oldLine: head + x + 1 });
  const added = (y: number, at: number): Op => ({ op: '+', line: b[head + y], oldLine: head + at + 1 });
  if (am.length * bm.length > 4_000_000) {
    ops.push(...am.map((_, x) => removed(x)), ...bm.map((_, y) => added(y, am.length)));
  } else {
    const lcs: Uint32Array[] = Array.from({ length: am.length + 1 }, () => new Uint32Array(bm.length + 1));
    for (let x = am.length - 1; x >= 0; x--) for (let y = bm.length - 1; y >= 0; y--) lcs[x][y] = am[x] === bm[y] ? lcs[x + 1][y + 1] + 1 : Math.max(lcs[x + 1][y], lcs[x][y + 1]);
    let i = 0, j = 0;
    while (i < am.length || j < bm.length) {
      if (i < am.length && j < bm.length && am[i] === bm[j]) { ops.push({ op: ' ', line: a[head + i], oldLine: head + i + 1 }); i++; j++; }
      else if (i < am.length && (j >= bm.length || lcs[i + 1][j] >= lcs[i][j + 1])) { ops.push(removed(i)); i++; }
      else { ops.push(added(j, i)); j++; }
    }
  }
  ops.push(...a.slice(a.length - tail).map((line, x) => ({ op: ' ' as const, line, oldLine: a.length - tail + x + 1 })));
  return ops;
}

/** One card entry and the old line it belongs to (so a refusal can say where the part that fits ends). */
export interface DiffEntry { text: string; oldLine: number }

const countWord = (n: number, unit: string) => `… ${n.toLocaleString('en-US')} unchanged ${unit}${n === 1 ? '' : 's'} …`;

function termMarker(term: Line['term']): string[] {
  return term === '\r\n' ? ['⟨CRLF⟩'] : term === '\n' ? ['⟨LF⟩'] : [];
}

/** A changed pair of long lines as a character-level diff: one changed span, 40 characters of context. */
function charDiff(a: Line, b: Line, markers: boolean, oldLine: number): DiffEntry[] {
  const A = Array.from(a.content), B = Array.from(b.content);
  let p = 0;
  while (p < A.length && p < B.length && A[p] === B[p]) p++;
  let s = 0;
  while (s < A.length - p && s < B.length - p && A[A.length - 1 - s] === B[B.length - 1 - s]) s++;
  const out: string[] = [];
  if (p > CHAR_CONTEXT) out.push(countWord(p - CHAR_CONTEXT, 'character'));
  const before = A.slice(Math.max(0, p - CHAR_CONTEXT), p).join('');
  if (before) out.push(...wrap('  ', tokens(before)));
  const termChanged = markers && a.term !== b.term;
  const midA = A.slice(p, A.length - s).join(''), midB = B.slice(p, B.length - s).join('');
  if (midA || termChanged) out.push(...wrap('- ', [...tokens(midA), ...(termChanged ? termMarker(a.term) : [])]));
  if (midB || termChanged) out.push(...wrap('+ ', [...tokens(midB), ...(termChanged ? termMarker(b.term) : [])]));
  const after = A.slice(A.length - s, Math.min(A.length, A.length - s + CHAR_CONTEXT)).join('');
  if (after) out.push(...wrap('  ', tokens(after)));
  if (s > CHAR_CONTEXT) out.push(countWord(s - CHAR_CONTEXT, 'character'));
  return out.map((text) => ({ text, oldLine }));
}

export const LINE_ENDINGS_TO_LF = 'All line endings change from CRLF to LF';
export const LINE_ENDINGS_TO_CRLF = 'All line endings change from LF to CRLF';

/**
 * The diff entries with `context` lines of context: every changed line (or, for a long changed line,
 * every changed character), and each longer unchanged stretch as one "… N unchanged lines …" entry.
 * A uniform CRLF/LF change is one fixed entry; otherwise a line whose terminator changes is a changed
 * line with its terminator shown. An identical body gives one entry saying so.
 */
export function diffEntries(oldBody: string, newBody: string, context = 3): DiffEntry[] {
  const a = splitLines(oldBody), b = splitLines(newBody);
  const has = (ls: Line[], t: Line['term']) => ls.some((l) => l.term === t);
  const toLF = has(a, '\r\n') && !has(b, '\r\n') && has(b, '\n');
  const toCRLF = !toLF && has(a, '\n') && !has(b, '\n') && has(b, '\r\n');
  const uniform = toLF || toCRLF;
  const markers = !uniform && (has(a, '\r\n') || has(b, '\r\n'));
  const key = uniform ? (l: Line) => `${l.content}${KEY_SEP}${l.term ? 'eol' : ''}` : (l: Line) => `${l.content}${KEY_SEP}${l.term}`;
  const ops = editScript(a, b, key);
  const out: DiffEntry[] = uniform ? [{ text: toLF ? LINE_ENDINGS_TO_LF : LINE_ENDINGS_TO_CRLF, oldLine: 1 }] : [];
  const changed = ops.map((o) => o.op !== ' ');
  if (!changed.some(Boolean)) return out.length ? out : [{ text: '(The new description is the same as the current one.)', oldLine: 1 }];
  const near = ops.map((_, i) => changed.slice(Math.max(0, i - context), i + context + 1).some(Boolean));
  const lineEntries = (o: Op) => wrap(o.op === '+' ? '+ ' : o.op === '-' ? '- ' : '  ',
    [...contentTokens(o.line.content), ...(markers && o.op !== ' ' ? termMarker(o.line.term) : [])]).map((text) => ({ text, oldLine: o.oldLine }));
  let skipped = 0, skippedAt = 1;
  const flush = () => { if (skipped) out.push({ text: countWord(skipped, 'line'), oldLine: skippedAt }); skipped = 0; };
  for (let i = 0; i < ops.length;) {
    const o = ops[i];
    if (o.op === ' ') {
      if (!near[i]) { if (!skipped) skippedAt = o.oldLine; skipped++; i++; continue; }
      flush(); out.push(...lineEntries(o)); i++; continue;
    }
    flush();
    // One run of changes: its removed and added lines, paired in order for the long-line view.
    let j = i;
    while (j < ops.length && ops[j].op !== ' ') j++;
    const run = ops.slice(i, j), rem = run.filter((x) => x.op === '-'), add = run.filter((x) => x.op === '+');
    const pairs = Math.min(rem.length, add.length);
    const longPair = (k: number) => k < pairs && (cpLen(rem[k].line.content) > DIFF_WRAP_CHARS || cpLen(add[k].line.content) > DIFF_WRAP_CHARS);
    if (Array.from({ length: pairs }, (_, k) => k).some(longPair)) {
      for (let k = 0; k < pairs; k++) {
        if (longPair(k)) out.push(...charDiff(rem[k].line, add[k].line, markers, rem[k].oldLine));
        else out.push(...lineEntries(rem[k]), ...lineEntries(add[k]));
      }
      for (const x of rem.slice(pairs)) out.push(...lineEntries(x));
      for (const x of add.slice(pairs)) out.push(...lineEntries(x));
    } else {
      for (const x of rem) out.push(...lineEntries(x));
      for (const x of add) out.push(...lineEntries(x));
    }
    i = j;
  }
  flush();
  return out;
}

export const DIFF_CARD_FOOTER = 'It approves this one change only; the next change asks again.';

/** The card's header line, from a title already escaped (as stored in the change). */
export function headerForEscapedTitle(prNumber: number, title: string, repository: string): string {
  return `Change the description of pull request #${prNumber}, "${title}", in ${repository}`;
}

/** The card's header line; the title is escaped like the diff. */
export function diffCardHeader(prNumber: number, title: string, repository: string): string {
  return headerForEscapedTitle(prNumber, escapedTitle(title), repository);
}

/** True when the whole card fits: at most 40 entries, 3,000 characters, and 400 characters an entry. */
export function diffCardFits(summary: readonly string[], maxChars: number): boolean {
  return summary.length <= MAX_DIFF_CARD_ENTRIES && summary.join('\n').length <= maxChars && summary.every((e) => cpLen(e) <= 400);
}

/**
 * The card entries with the most context that fits (3, then 1, then 0 lines), or, when even no context
 * does not fit, how much did: the count of entries and the old line where the part that fits ends.
 */
export function fitDiffCard(oldBody: string, newBody: string, header: string, maxChars: number, notice?: string):
  { ok: true; entries: string[] } | { ok: false; fitEntries: number; totalEntries: number; throughOldLine: number } {
  // A replacement card's fixed notice (section 3, baseline release) sits before the footer and counts like any entry.
  const tail = notice ? [notice, DIFF_CARD_FOOTER] : [DIFF_CARD_FOOTER];
  for (const context of [3, 1, 0]) {
    const entries = diffEntries(oldBody, newBody, context).map((e) => e.text);
    if (diffCardFits([header, ...entries, ...tail], maxChars)) return { ok: true, entries };
  }
  const bare = diffEntries(oldBody, newBody, 0);
  let k = 0;
  while (k < bare.length && diffCardFits([header, ...bare.slice(0, k + 1).map((e) => e.text), ...tail], maxChars)) k++;
  return { ok: false, fitEntries: k, totalEntries: bare.length, throughOldLine: k > 0 ? bare[k - 1].oldLine : 0 };
}

// ── Reading the live pull request ──

export interface LivePullRequest {
  title: string;
  body: string;
  state: string;
}

/** Why a live read gave no body: no credential, the credential cannot see the repository, or anything else. */
export type LiveReadFailure = 'no-credential' | 'no-access' | 'failed';
/** `rateLimited`: GitHub answered 429 or a secondary rate limit (a 403 with Retry-After or no remaining quota), decision 6. */
export type LiveRead = { ok: true; pr: LivePullRequest } | { ok: false; why: LiveReadFailure; retryAfterMs?: number; rateLimited?: true };

/**
 * Reads the live pull request once with the given credential, within `deadlineMs`. A 403 or 404 is
 * `no-access` (a 403 with Retry-After is a rate limit, so `failed`); a late or failed read is `failed`.
 */
export async function readLivePullRequest(repository: string, prNumber: number, token: string | null, deadlineMs: number,
  fetchImpl: typeof fetch = fetch): Promise<LiveRead> {
  if (!token) return { ok: false, why: 'no-credential' };
  if (deadlineMs <= 0) return { ok: false, why: 'failed' };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), deadlineMs);
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repository}/pulls/${prNumber}`, {
      signal: ac.signal,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'instar-pr-description', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    const retry = Number(res.headers.get('retry-after'));
    const retryAfterMs = Number.isFinite(retry) && retry > 0 ? retry * 1000 : undefined;
    // 429, or a 403 that is a (secondary) rate limit: Retry-After present, or no remaining quota.
    if (res.status === 429 || (res.status === 403 && (retryAfterMs || res.headers.get('x-ratelimit-remaining') === '0'))) {
      return { ok: false, why: 'failed', rateLimited: true, ...(retryAfterMs ? { retryAfterMs } : {}) };
    }
    if (res.status === 403 || res.status === 404) return { ok: false, why: 'no-access' };
    if (!res.ok) return { ok: false, why: 'failed', ...(retryAfterMs ? { retryAfterMs } : {}) };
    const json = await res.json() as Record<string, unknown>;
    if (typeof json.title !== 'string' || typeof json.state !== 'string') return { ok: false, why: 'failed' };
    return { ok: true, pr: { title: json.title, body: typeof json.body === 'string' ? json.body : '', state: json.state } };
  } catch { // @silent-fallback-ok: a failed read means baseline-unreadable (or a later readback retry); the caller decides
    return { ok: false, why: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}

/** A baseline read of a repository with the given credential (readiness, section 6): can this credential see it? */
export async function readRepository(repository: string, token: string | null, deadlineMs: number, fetchImpl: typeof fetch = fetch): Promise<{ ok: true } | { ok: false; why: LiveReadFailure }> {
  if (!token) return { ok: false, why: 'no-credential' };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), deadlineMs);
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repository}`, {
      signal: ac.signal,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'instar-pr-description', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (res.ok) return { ok: true };
    return { ok: false, why: res.status === 403 || res.status === 404 ? 'no-access' : 'failed' };
  } catch { // @silent-fallback-ok: an unreadable repository is reported as not ready, never as ready
    return { ok: false, why: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Can this credential write `repository` right now (section 6: readiness and the canary's pre-dispatch check)? Reads
 * the repository and requires `permissions.push: true`, so a revoked or read-only credential is caught even while
 * reads still work. A 403/404 is `no-access`; a readable repository without push is `no-write-access`.
 */
export async function checkWriteAccess(repository: string, token: string | null, deadlineMs: number, fetchImpl: typeof fetch = fetch): Promise<{ ok: true } | { ok: false; why: LiveReadFailure | 'no-write-access' }> {
  if (!token) return { ok: false, why: 'no-credential' };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), deadlineMs);
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repository}`, {
      signal: ac.signal,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'instar-pr-description', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (!res.ok) return { ok: false, why: res.status === 403 || res.status === 404 ? 'no-access' : 'failed' };
    const body = await res.json().catch(() => null) as { permissions?: { push?: unknown } } | null;
    return body?.permissions?.push === true ? { ok: true } : { ok: false, why: 'no-write-access' };
  } catch { // @silent-fallback-ok: an unreadable repository is reported as not ready, never as writable
    return { ok: false, why: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}

// ── The agent's sentences, one per result ──

export const BASELINE_UNREADABLE_NO_ACCESS = 'This description edit is too large for a one-action card, and the server could not read the pull request to show a description diff card. The diff card needs a GitHub read credential on the agent server that can see this repository.';
/**
 * Round 8, Accepted Intake Must Drain: the answers when a request could not be made durable, so it was NOT kept. Each says
 * why and what remains true; none claims the server will carry it.
 */
/**
 * Rounds 9 and 10, Accepted Intake Must Drain (through dispatch): the one message the server sends the asking session once
 * the owner approved its kept or split edit. The write is the connector's, so the session makes it; the approved body
 * travels inside this message only (round 10: no endpoint releases it), so the session needs nothing it may have lost.
 * No capability is carried.
 */
export function reinvokeText(toolName: string, repository: string, prNumber: number, approvalId: string, body: string): string {
  return `The owner approved the description edit the server kept for you on ${repository}#${prNumber} (approval ${approvalId}). `
    + `Make it now: call ${toolName} once with that repository, pull request ${prNumber} and exactly the body between the two marker lines below. `
    + `If the description already reads that way, the answer says so and nothing more is needed.\n`
    + `----- approved body begins -----\n${body}\n----- approved body ends -----`;
}
export const NOT_KEPT_MESSAGES: Record<'too-large-to-keep' | 'waiting-full' | 'not-recorded', (detail: string) => string> = {
  'too-large-to-keep': (detail) => `This description edit could not be kept to send later, because it is too large to save as one record (${detail}). Nothing was approved, proposed or written. Divide it with the split route, or wait until the earlier edit has been read back.`,
  'waiting-full': (detail) => `This description edit could not be kept to send later, because the server is already keeping as many waiting edits as it is allowed to (${detail}). Nothing was approved, proposed or written. The Chief of Staff can see the waiting edits; this one was not added.`,
  'not-recorded': (detail) => `This description edit could not be kept to send later, because it could not be saved (${detail}). Nothing was approved, proposed or written.`,
};
/** Round 7, No Manual Work: a transient read failure keeps the request; the server reads again itself with growing waits. */
export const BASELINE_UNREADABLE_KEPT = 'The pull request description could not be read just now, so nothing was approved, proposed or used yet. The server has kept this request and will read the description again itself, with growing waits, then send its card against the description as it is then. Kept; the server will re-invoke you: once the owner approves the card, this session gets one message carrying the approved text itself, and then makes the single connector call with it. Until then there is nothing to call.';
/** The old answer, never sent since round 6 (the server keeps the request); exported so a test can prove it is not sent. */
export const BASELINE_TAKEN = 'Another approved edit to this pull request was just made from this same description, so nothing was approved, used or proposed. Wait until the server has read that edit back, then make the call again against the description as it is then.';
/**
 * Round 6, No Manual Work: the answer when the server keeps the request. It proposes the card itself once the earlier edit
 * has been read back, against the description as it is then; once approved the server re-invokes the caller (round 9).
 */
export const BASELINE_TAKEN_WAITING = 'Another approved edit to this pull request was just made from this same description, so nothing was approved or used yet. The server has kept this request and will propose its card itself once it has read that edit back, against the description as it is then. Kept; the server will re-invoke you: once the owner approves the card, this session gets one message carrying the approved text itself, and then makes the single connector call with it. Until then there is nothing to call.';
/**
 * Round 7: the person already has as many open requests as the route shows at once. Not a refusal: the server keeps the
 * request and sends its card itself when one is answered or expires.
 */
export const OWNER_QUEUE_WAITING = 'The person already has as many requests open as are shown at once, so this card was not sent yet and nothing was approved. The server has kept this request and will send its card itself when one of those is answered or expires, against the description as it is then. Kept; the server will re-invoke you: once the owner approves the card, this session gets one message carrying the approved text itself, and then makes the single connector call with it. Until then there is nothing to call.';
/**
 * Round 11, Cross-Machine Coherence: the answer while this machine has just taken over the lease and has not yet applied
 * the previous holder's last trust-journal entry. The approval is untouched; the request is kept and made later.
 */
export const HANDOVER_PENDING_KEPT = 'This machine has just taken over serving and has not yet received every record from the machine that served before it, so the approved edit was not made yet and the approval is still unused. The server has kept this request and will re-invoke you once those records have arrived: this session then gets one message carrying the approved text itself, and makes the single connector call with it. Until then there is nothing to call.';
/** Section 3: the fixed words a fresh card carries when an earlier approved edit to the same text was not seen to land. */
export const BASELINE_REPLACES_NOTICE = 'An earlier approved edit to this same text was not seen to land. Approving this one means it replaces that edit if it lands late.';
export const BASELINE_TAKEN_REPLACEMENT_CARD = 'An earlier approved edit to this pull request was made from this same description and was not seen to land, so this approval was not used. A new card that replaces that earlier edit is waiting for the owner; the earlier result can also be closed from the readback notice.';
export const NO_CHANGE = 'The pull request description already reads exactly like this, so there is nothing to change and nothing was proposed.';
export const BASELINE_CHANGED = 'The pull request description changed after the owner approved this edit, so that approval was not used. A new card against the current description is waiting for the owner.';
export function tooLargeChangeMessage(fit: { fitEntries: number; totalEntries: number; throughOldLine: number }): string {
  const where = fit.fitEntries > 0
    ? ` With no context lines, ${fit.fitEntries} of the ${fit.totalEntries} diff entries fit, which covers the change up to line ${fit.throughOldLine} of the current description.`
    : ' Not even the first changed spot fits with the card header.';
  return `This description change is too large to show whole on one approval card (at most 40 entries and 3,000 characters), so no card was sent.${where} Two routes exist. Post the parts to the split route (POST /github/pr-description/split), each a complete and truthful description, and the server carries them: each part gets its own card naming the previous part, and the next card is proposed only after the previous part has read back as landed. Or, when the edit cannot be divided, the server sends a full-diff card (a summary and a link to a private view of the whole diff) where a private view is available. Each part, and the full-diff card, still needs the owner's approval.`;
}

/** The private view's markdown for a full-diff card: every diff entry, with no cut. Pure. */
export function fullDiffMarkdown(oldBody: string, newBody: string, header: string): string {
  const entries = diffEntries(oldBody, newBody, 3).map((e) => e.text);
  return [`# ${header}`, '', `Old description sha256: ${bodySha(oldBody)}`, `New description sha256: ${bodySha(newBody)}`, '', '```diff', ...entries, '```', ''].join('\n');
}

/** The full-diff card's lines between its header and footer: a summary and the link. Pure. */
export function fullDiffCardEntries(totalEntries: number, newBodySha: string, viewUrl: string): string[] {
  return [
    `This change has ${totalEntries} diff entries, too many to show on one card. The whole diff is on a private page: ${viewUrl}`,
    `Approving it approves exactly the new description whose sha256 is ${newBodySha}, read against the description shown on that page.`,
  ];
}

