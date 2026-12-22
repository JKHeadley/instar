/**
 * Pure parser for Antigravity's "Usage" settings page text
 * (spec docs/specs/antigravity-ai-pro-lane.md §6.2). Until December 2026 the same panel
 * was headed "Models & Usage"; both headings are read.
 *
 * The reader opens the operator's own settings page in his own signed-in
 * browser profile and hands `document.body.innerText` here. Nothing in this
 * module touches the network, a credential, or a page's backing endpoints.
 *
 * Unmeasurable stays unmeasurable (P20): a group or window the text does not
 * carry is `null` — never 0 and never 100 — and a page that does not name the
 * expected identity is rejected outright rather than half-read.
 */

import type {
  AccountQuotaSnapshot,
  QuotaGroupKey,
  QuotaGroupReading,
  QuotaGroupWindow,
} from '../../../core/SubscriptionPool.js';

export type AntigravityGroupKey = 'gemini' | 'claude-gpt';
export type AntigravityWindowKey = 'weekly' | 'fiveHour';

export interface AntigravityWindowReading {
  /** Percent of the window still available, 0–100, as the page shows it. */
  remainingPct: number;
  /**
   * Approximate reset instant derived from the page's "will fully refresh in
   * …" phrase, or null when the page states none (for example "Quota
   * available", or a full window).
   */
  resetsAt: string | null;
  /** Precision of `resetsAt` in milliseconds (one unit of the smallest phrase component). */
  resetsAtPrecisionMs: number | null;
}

export type AntigravityGroupReading = Record<AntigravityWindowKey, AntigravityWindowReading | null>;

export type AntigravityUsageParse =
  | {
      ok: true;
      identity: string;
      plan: string | null;
      groups: Record<AntigravityGroupKey, AntigravityGroupReading | null>;
    }
  | { ok: false; reason: 'signed-out' | 'wrong-identity' | 'ambiguous-identity' | 'not-usage-page' | 'incomplete'; seenIdentity?: string };

/**
 * Where the usage panel starts. "Usage" alone is also a sidebar entry on every settings
 * screen, so the current heading counts only together with the line under it.
 */
const USAGE_HEADING_RE = /Models\s*&\s*Usage|Usage\s+Manage your plan, model quota/i;

const GROUP_HEADINGS: Array<{ key: AntigravityGroupKey; re: RegExp }> = [
  { key: 'gemini', re: /Gemini Models/i },
  { key: 'claude-gpt', re: /Claude and GPT models/i },
];

const WINDOW_LABELS: Array<{ key: AntigravityWindowKey; label: string }> = [
  { key: 'weekly', label: 'Weekly Limit Remaining' },
  { key: 'fiveHour', label: 'Five Hour Limit Remaining' },
];

const UNIT_MS: Record<string, number> = {
  day: 86_400_000,
  hour: 3_600_000,
  minute: 60_000,
  second: 1_000,
};

const EMAIL_RE = /[a-z0-9.!#$%&'*+/=?^_{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+/gi;

function normalise(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Convert "6 days, 23 hours" / "4 hours, 57 minutes" into an offset and its
 * precision (one unit of the smallest component named). Returns null when no
 * duration component is present.
 */
export function parseRefreshPhrase(phrase: string): { offsetMs: number; precisionMs: number } | null {
  const re = /(\d+)\s*(day|hour|minute|second)s?/gi;
  let offsetMs = 0;
  let precisionMs: number | null = null;
  let match: RegExpExecArray | null;
  while ((match = re.exec(phrase)) !== null) {
    const unit = UNIT_MS[match[2].toLowerCase()];
    offsetMs += Number(match[1]) * unit;
    precisionMs = precisionMs === null ? unit : Math.min(precisionMs, unit);
  }
  return precisionMs === null ? null : { offsetMs, precisionMs };
}

/** A window label's own text: from the label to the next window label or group heading (null = label absent). */
function windowText(segment: string, label: string): string | null {
  const at = segment.indexOf(label);
  if (at < 0) return null;
  let rest = segment.slice(at + label.length);
  const lower = rest.toLowerCase();
  const stops = [...WINDOW_LABELS.map((w) => w.label), 'Gemini Models', 'Claude and GPT models']
    .map((s) => lower.indexOf(s.toLowerCase()))
    .filter((i) => i > 0);
  if (stops.length) rest = rest.slice(0, Math.min(...stops));
  return rest;
}

/** Whether a window label is absent, present without a value yet (a skeleton), or carries a percentage. */
function labelState(segment: string, label: string): 'absent' | 'empty' | 'value' {
  const rest = windowText(segment, label);
  if (rest === null) return 'absent';
  return /\d{1,3}(?:\.\d+)?\s*%/.test(rest) ? 'value' : 'empty';
}

function parseWindow(segment: string, label: string, nowMs: number): AntigravityWindowReading | null {
  const rest = windowText(segment, label);
  if (rest === null) return null;
  const pct = rest.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
  if (!pct) return null;
  const remainingPct = Number(pct[1]);
  if (!Number.isFinite(remainingPct) || remainingPct < 0 || remainingPct > 100) return null;
  const refresh = rest.match(/refresh(?:es)? in ([^.%]*?)(?:\.|\d{1,3}(?:\.\d+)?\s*%|$)/i);
  const parsed = refresh ? parseRefreshPhrase(refresh[1]) : null;
  return {
    remainingPct,
    resetsAt: parsed ? new Date(nowMs + parsed.offsetMs).toISOString() : null,
    resetsAtPrecisionMs: parsed ? parsed.precisionMs : null,
  };
}

/**
 * Parse the page text. `expectedIdentity` is the slot's recorded identity; a
 * page that names a different account (or none) is rejected.
 */
export function parseAntigravityUsagePage(
  rawText: string,
  expectedIdentity: string,
  nowMs: number = Date.now(),
): AntigravityUsageParse {
  const text = normalise(rawText);
  if (!USAGE_HEADING_RE.test(text)) {
    if (/Sign in|Choose an account|Use another account/i.test(text)) return { ok: false, reason: 'signed-out' };
    return { ok: false, reason: 'not-usage-page' };
  }
  const expected = expectedIdentity.trim().toLowerCase();
  const emails = [...new Set((text.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()))];
  if (emails.length > 1) return { ok: false, reason: 'ambiguous-identity' };
  if (!emails.includes(expected)) {
    return { ok: false, reason: 'wrong-identity', ...(emails[0] ? { seenIdentity: emails[0] } : {}) };
  }

  const usageAt = text.search(USAGE_HEADING_RE);
  const body = text.slice(usageAt);
  const planMatch = body.match(/Your plan:\s*(.+?)(?:\s+You can|\s+Upgrade|\s+Gemini Models|$)/i);

  const positions = GROUP_HEADINGS.map((g) => ({ key: g.key, at: body.search(g.re) }))
    .filter((g) => g.at >= 0)
    .sort((a, b) => a.at - b.at);
  // Round-6 D6: parse only after the window labels carry values. A label shown without a
  // value is the page still rendering (or a redesign); at least one group must show both.
  const segments = positions.map((g, i) => body.slice(g.at, i + 1 < positions.length ? positions[i + 1].at : body.length));
  const states = segments.map((seg) => WINDOW_LABELS.map((w) => labelState(seg, w.label)));
  if (states.some((st) => st.includes('empty')) || !states.some((st) => st.every((x) => x === 'value'))) {
    return { ok: false, reason: 'incomplete' };
  }
  const groups: Record<AntigravityGroupKey, AntigravityGroupReading | null> = { gemini: null, 'claude-gpt': null };
  positions.forEach((g, i) => {
    const end = i + 1 < positions.length ? positions[i + 1].at : body.length;
    const segment = body.slice(g.at, end);
    const reading: AntigravityGroupReading = { weekly: null, fiveHour: null };
    for (const w of WINDOW_LABELS) reading[w.key] = parseWindow(segment, w.label, nowMs);
    groups[g.key] = reading.weekly || reading.fiveHour ? reading : null;
  });

  return { ok: true, identity: expected, plan: planMatch ? planMatch[1].trim() : null, groups };
}

/** True once the page text is ready to parse: a sign-in page, or the usage panel with its window values (D6). */
export function antigravityUsagePageReady(rawText: string): boolean {
  const text = normalise(rawText);
  if (!USAGE_HEADING_RE.test(text)) return /Sign in|Choose an account/i.test(text);
  const body = text.slice(text.search(USAGE_HEADING_RE));
  const positions = GROUP_HEADINGS.map((g) => ({ at: body.search(g.re) })).filter((g) => g.at >= 0).sort((a, b) => a.at - b.at);
  const states = positions.map((g, i) => {
    const seg = body.slice(g.at, i + 1 < positions.length ? positions[i + 1].at : body.length);
    return WINDOW_LABELS.map((w) => labelState(seg, w.label));
  });
  return !states.some((st) => st.includes('empty')) && states.some((st) => st.every((x) => x === 'value'));
}

/**
 * D6: a reading whose plan line differs from the account's recorded plan is not trusted —
 * every window becomes unknown (never 0 or 100). A page that shows no plan line keeps its values.
 */
export function withPlanCheck(
  reading: Extract<AntigravityUsageParse, { ok: true }>,
  recordedPlan: string | null,
): { reading: Extract<AntigravityUsageParse, { ok: true }>; planMismatch: boolean } {
  const norm = (p: string | null) => (p ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!recordedPlan || !reading.plan || norm(recordedPlan) === norm(reading.plan)) return { reading, planMismatch: false };
  return { reading: { ...reading, groups: { gemini: null, 'claude-gpt': null } }, planMismatch: true };
}

/**
 * Map a good page reading onto the account's quota snapshot (spec §6.3).
 *
 * Top-level `fiveHour`/`sevenDay` are the Gemini group, written ONLY when known,
 * because every existing reader assumes a present window carries a number and a
 * reset time. `groups` carries the full reading of both groups; a window the page
 * could not be read for is `{ unknown: true }`, never 0 or 100.
 */
export function antigravityReadingToSnapshot(
  reading: Extract<AntigravityUsageParse, { ok: true }>,
  measuredAt: string,
): AccountQuotaSnapshot {
  const toWindow = (w: AntigravityWindowReading | null): QuotaGroupWindow =>
    w === null
      ? { unknown: true }
      : w.resetsAt !== null
        ? { utilizationPct: round2(100 - w.remainingPct), resetsAt: w.resetsAt }
        : { utilizationPct: round2(100 - w.remainingPct) };
  const groups: Partial<Record<QuotaGroupKey, QuotaGroupReading>> = {};
  for (const key of ['gemini', 'claude-gpt'] as const) {
    const g = reading.groups[key];
    groups[key] = { fiveHour: toWindow(g?.fiveHour ?? null), sevenDay: toWindow(g?.weekly ?? null) };
  }
  const snap: AccountQuotaSnapshot = { source: 'antigravity-usage-page', measuredAt, groups };
  const gem = reading.groups.gemini;
  // The top-level windows need a reset instant; a full window states none, so it
  // stays in `groups` only.
  if (gem?.fiveHour?.resetsAt) snap.fiveHour = { utilizationPct: round2(100 - gem.fiveHour.remainingPct), resetsAt: gem.fiveHour.resetsAt };
  if (gem?.weekly?.resetsAt) snap.sevenDay = { utilizationPct: round2(100 - gem.weekly.remainingPct), resetsAt: gem.weekly.resetsAt };
  return snap;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
