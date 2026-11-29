/**
 * Project Momentum S11: quote verification and authorship (docs/specs/project-momentum-s11-purpose-review.md §4, F3).
 *
 * Pure and deterministic. A quote is an exact span copied from a stored message. It passes only if, after Unicode NFC and
 * collapsing whitespace runs to one space, it is a substring of the cited message as stored now. Curly and straight
 * quotation marks and apostrophes are different characters and never match each other.
 */

/** NFC + whitespace collapse only. Quotation marks are NOT folded (F3). */
export function normalizeForMatch(s: string): string {
  return s.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Does the span appear, verbatim after normalization, in the stored message text? */
export function quoteMatches(span: string, storedText: string | null | undefined): boolean {
  if (typeof storedText !== 'string' || typeof span !== 'string') return false;
  const s = normalizeForMatch(span);
  if (s.length === 0) return false;
  return normalizeForMatch(storedText).includes(s);
}

export type SpanShapeRefusal = 'empty' | 'not-in-message' | 'starts-mid-word' | 'ends-mid-word' | 'too-short';

const WORD = /[\p{L}\p{N}_]/u;

/** Count words: runs of letters, digits or apostrophes inside a word. */
export function wordCount(s: string): number {
  return (normalizeForMatch(s).match(/[\p{L}\p{N}_]+(?:['’][\p{L}\p{N}_]+)*/gu) ?? []).length;
}

/**
 * §4 Span shape: the span starts and ends on word boundaries in the message, and is at least 5 words long or the whole
 * message. Refused at write time with a named reason otherwise.
 */
export function spanShapeOk(span: string, wholeMessage: string): { ok: true } | { ok: false; reason: SpanShapeRefusal } {
  const s = normalizeForMatch(span ?? '');
  const m = normalizeForMatch(wholeMessage ?? '');
  if (!s) return { ok: false, reason: 'empty' };
  const at = m.indexOf(s);
  if (at < 0) return { ok: false, reason: 'not-in-message' };
  if (s === m) return { ok: true };
  // A boundary: the span's edge character and its neighbour outside the span are not both word characters.
  let start = at; let found = false;
  // Any occurrence that sits on boundaries will do.
  while (start >= 0) {
    const before = start > 0 ? m[start - 1] : '';
    const after = start + s.length < m.length ? m[start + s.length] : '';
    const startOk = !(before && WORD.test(before) && WORD.test(s[0]));
    const endOk = !(after && WORD.test(after) && WORD.test(s[s.length - 1]));
    if (startOk && endOk) { found = true; break; }
    start = m.indexOf(s, start + 1);
  }
  if (!found) {
    const before = at > 0 ? m[at - 1] : '';
    return { ok: false, reason: before && WORD.test(before) && WORD.test(s[0]) ? 'starts-mid-word' : 'ends-mid-word' };
  }
  if (wordCount(s) < 5) return { ok: false, reason: 'too-short' };
  return { ok: true };
}

// ── Sender (§4 Sender) ──────────────────────────────────────────────────────────────────────────────────────────

export interface StoredMessageCopy { messageId: string; machineId: string; senderId: string | null; text: string; forwarded?: boolean }

/**
 * The sender of a cited message is read from the origin machine's adapter record (the machine that received it), never
 * a replica's later copy. Returns null when the origin's record is not held: the sender is then unknown, never guessed.
 */
export function senderFromOrigin(copies: ReadonlyArray<StoredMessageCopy>, originMachineId: string): StoredMessageCopy | null {
  return copies.find((c) => c.machineId === originMachineId) ?? null;
}

// ── Attribution (§4 Two levels, Pasted text) ────────────────────────────────────────────────────────────────────

export type AttributionLevel = 'sent-by-owner' | 'owner-direction';

export interface PasteSigns {
  forwarded?: boolean;
  quoteMarker?: boolean;
  voiceChange?: boolean;
  /** The span matches a stored message by someone else. */
  matchesOtherSender?: boolean;
}

/** The qualification call's recorded endorsement evidence for one span (null when none was found). */
export interface Endorsement {
  kind: 'own-voice-continuous' | 'adopted-explicitly';
  /** The message the endorsement was found in (the same message, or a later one). */
  messageId: string;
  reason: string;
}

export function hasPasteSign(p: PasteSigns): boolean {
  return p.forwarded === true || p.quoteMarker === true || p.voiceChange === true || p.matchesOtherSender === true;
}

/**
 * Every span in a verified owner message is "sent by the owner". It becomes "the owner's direction" only with recorded
 * endorsement evidence; a span with any sign of pasting needs EXPLICIT endorsement (own-voice continuity is not enough).
 * Absent markers prove nothing (unmarked pasted text has no marker), so the test is endorsement, never the absence of marks.
 */
export function attributionLevel(input: { senderVerifiedOwner: boolean; paste: PasteSigns; endorsement: Endorsement | null }): AttributionLevel | null {
  if (!input.senderVerifiedOwner) return null;
  const e = input.endorsement;
  if (!e || !e.reason.trim()) return 'sent-by-owner';
  if (hasPasteSign(input.paste) && e.kind !== 'adopted-explicitly') return 'sent-by-owner';
  return 'owner-direction';
}

// ── Qualification and currency (§4) ─────────────────────────────────────────────────────────────────────────────

/**
 * The span keeps every qualification in context, and no later message supersedes it when it is presented as current.
 * The origin is exempt from the supersede test only, and it is always labelled as the origin.
 */
export function currencyOk(input: { isOrigin: boolean; keepsQualifications: boolean; supersededLater: boolean; presentedAsCurrent: boolean }): { ok: boolean; label: 'origin' | 'current' | null; reason: string | null } {
  if (!input.keepsQualifications) return { ok: false, label: null, reason: 'lost-qualification' };
  if (input.isOrigin) return { ok: true, label: 'origin', reason: null };
  if (input.presentedAsCurrent && input.supersededLater) return { ok: false, label: null, reason: 'superseded' };
  return { ok: true, label: 'current', reason: null };
}

// ── Withholding (§4 A failing quote is withheld on its own) ─────────────────────────────────────────────────────

export const QUOTE_WITHHELD_TEXT = 'quote could not be verified';

export interface QuoteRef { quoteId: string; messageId: string; text: string }
export interface DeliverableRefs { deliverableId: string; quoteIds: string[] }

/**
 * Replace each failing quote by the placeholder with its message reference; keep everything else. A deliverable that
 * rests ONLY on withheld quotes is left out until they verify.
 */
export function withholdFailing<Q extends QuoteRef, D extends DeliverableRefs>(quotes: ReadonlyArray<Q>, deliverables: ReadonlyArray<D>, passes: (q: Q) => boolean): { quotes: Q[]; withheld: number; deliverables: D[]; leftOut: string[] } {
  const failed = new Set<string>();
  const out = quotes.map((q) => {
    if (passes(q)) return q;
    failed.add(q.quoteId);
    return { ...q, text: QUOTE_WITHHELD_TEXT };
  });
  const kept: D[] = []; const leftOut: string[] = [];
  for (const d of deliverables) {
    const live = d.quoteIds.filter((id) => !failed.has(id));
    if (d.quoteIds.length > 0 && live.length === 0) leftOut.push(d.deliverableId);
    else kept.push(d);
  }
  return { quotes: out, withheld: failed.size, deliverables: kept, leftOut };
}

// ── Retry backoff and breaker (§4 Retries back off, Fixed limits) ───────────────────────────────────────────────

export const QUOTE_BREAKER_RUNS = 5;

export interface QuoteRetryState {
  /** Consecutive failing runs. */
  failures: number;
  /** The run index before which no retry happens (doubling gap). */
  nextRunAt: number;
  /** The breaker stopped retries. */
  open: boolean;
  /** Fingerprints the reopen test compares against. */
  sourceFingerprint: string | null;
  replicaReadThrough: number | null;
  sourceRef: string | null;
}

export function freshRetryState(source: { fingerprint: string | null; replicaReadThrough: number | null; ref: string | null }): QuoteRetryState {
  return { failures: 0, nextRunAt: 0, open: false, sourceFingerprint: source.fingerprint, replicaReadThrough: source.replicaReadThrough, sourceRef: source.ref };
}

/** Should this run try the quote at all? */
export function shouldRetry(s: QuoteRetryState, run: number): boolean { return !s.open && run >= s.nextRunAt; }

/** Record one run's outcome: success resets; a failure doubles the gap; the 5th consecutive failure opens the breaker. */
export function recordQuoteRun(s: QuoteRetryState, run: number, passed: boolean): QuoteRetryState {
  if (passed) return { ...s, failures: 0, nextRunAt: run + 1, open: false };
  const failures = s.failures + 1;
  if (failures >= QUOTE_BREAKER_RUNS) return { ...s, failures, open: true, nextRunAt: Number.MAX_SAFE_INTEGER };
  return { ...s, failures, nextRunAt: run + 2 ** (failures - 1) };
}

/**
 * The breaker reopens only on evidence of recovery: the cited source message changed or newly arrived on the lease holder;
 * the replica that held it caught up (its stream is read complete past the message's time); or the Chief of Staff
 * corrected the source reference. Otherwise it stays stopped until the item is closed.
 */
export function maybeReopen(s: QuoteRetryState, now: { fingerprint: string | null; replicaReadThrough: number | null; ref: string | null }, messageAt: number, run: number): { state: QuoteRetryState; reopened: null | 'source-changed' | 'replica-caught-up' | 'reference-corrected' } {
  if (!s.open) return { state: s, reopened: null };
  let why: null | 'source-changed' | 'replica-caught-up' | 'reference-corrected' = null;
  if (now.ref !== s.sourceRef) why = 'reference-corrected';
  else if (now.fingerprint !== s.sourceFingerprint && now.fingerprint !== null) why = 'source-changed';
  else if (now.replicaReadThrough !== null && now.replicaReadThrough > messageAt && (s.replicaReadThrough === null || s.replicaReadThrough <= messageAt)) why = 'replica-caught-up';
  if (!why) return { state: s, reopened: null };
  return { state: { failures: 0, nextRunAt: run, open: false, sourceFingerprint: now.fingerprint, replicaReadThrough: now.replicaReadThrough, sourceRef: now.ref }, reopened: why };
}
