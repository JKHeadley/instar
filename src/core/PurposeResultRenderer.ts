/**
 * Project Momentum S11: the result folder the unchanged S8 reader reads (docs/specs/project-momentum-s11-purpose-review.md §7).
 *
 * `renderFolder` is a pure, deterministic projection of a finalized slot's verdicts into one `<slug>.json` per project:
 * the same records give the same bytes on every machine. `publishFolder` builds the whole folder in
 * `.staging/alignment-YYYYMMDD` inside the review directory, sets every file's modification time to the final's
 * completion time, and renames it into place in one step. A published folder is never changed or replaced.
 *
 * The writer guarantees every property `MomentumPurposeReview.readPurposeReview` relies on: file names, required fields,
 * the one `topicId` on the first `origin` entry (taken from the project's bound conversation, never from where a quote
 * sits), the 512 KB cutoff (trimming supporting evidence, never the verdict), one file per conversation, and no file for
 * a couldn't-check project.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalJson, type RatingValue, type VerdictValue } from './PurposeReviewRecords.js';
import type { PurposeAccess } from './PurposeReviewAccessFilter.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

/** The reader's own cutoff (`st.size > 512 * 1024` in MomentumPurposeReview.ts). */
export const RESULT_FILE_MAX_BYTES = 512 * 1024;
export const QUOTE_WITHHELD_TEXT = 'quote could not be verified';
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

/** The S11 observe folder (§7). No configuration ever points S8 at it. */
export function purposeObserveDirFor(stateDir: string): string { return path.join(stateDir, 'state', 'purpose-review-observe'); }
/** The S11 dispatch folder (§7), set as S8's dir only by the dispatch cutover. */
export function purposeDispatchDirFor(stateDir: string): string { return path.join(stateDir, 'state', 'purpose-review'); }
/** The folder name for a scheduled slot's local date `YYYYMMDD`. */
export function folderNameFor(date8: string): string {
  if (!/^\d{8}$/.test(date8)) throw new Error(`purpose-review: folder date must be YYYYMMDD (got ${date8})`);
  return `alignment-${date8}`;
}
/** The scheduled slot's local date as `YYYYMMDD` in the frozen time zone (a 21:00 slot finishing after midnight keeps its date). */
export function folderDateFor(scheduledAtMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(scheduledAtMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}${get('month')}${get('day')}`;
}

// ── Rating mapping (§7, F2) ────────────────────────────────────────────────────────────────────────────────────────

export interface RatingInput {
  verdict: VerdictValue;
  /** The registry lifecycle state. */
  registry: 'active' | 'closed' | 'paused' | 'finished';
  mergedInto: string | null;
  /** Momentum's own stall verdict stands for the project. */
  stallStanding: boolean;
  /** A blocker sits on the intended deliverable. */
  blockerOnIntended: boolean;
  /** `no-delivery-observed` with on-purpose in-progress work. */
  onPurposeInProgress: boolean;
  /** A confirmed deliverable exists and is not yet past its date. */
  confirmedDeliverableNotPastDate: boolean;
}

/** The ordered, deterministic mapping (§7 steps 1 to 10). A couldn't-check verdict has no rating: it writes no file. */
export function mapRating(r: RatingInput): RatingValue | null {
  if (r.verdict === 'couldnt-check') return null;
  if (r.registry === 'closed' || r.verdict === 'closed') return 'closed';
  if (r.mergedInto) return 'merged';
  if (r.registry === 'finished' || r.verdict === 'finished') return 'finished';
  if (r.registry === 'paused' || r.verdict === 'paused') return 'paused';
  if (r.verdict === 'drifted') return 'drifting';
  if (r.stallStanding) return 'stalled';
  if (r.blockerOnIntended) return 'blocked';
  if (r.verdict === 'aligned' || r.verdict === 'partly') return 'on-goal';
  if (r.verdict === 'no-delivery-observed' && r.onPurposeInProgress && r.confirmedDeliverableNotPastDate) return 'on-goal';
  return 'unconfirmed';
}

// ── Rendering ───────────────────────────────────────────────────────────────────────────────────────────────────

export interface RenderQuote {
  kind: 'origin' | 'change' | 'plan-approval';
  messageId: string | number;
  date: string;
  text: string;
  /** Passed §4 (exact match, endorsement and currency). A failing quote keeps its entry with the placeholder text. */
  verified: boolean;
  sourceTopicId: number | null;
  sourceConversationKey: string;
}

export interface RenderDeliverable { what: string; proposedDate: string; confirmed: boolean; targetDate: string | null; open: boolean; id?: string }

export interface RenderProject {
  conversationKey: string;
  /** The registry slug: the file name. */
  slug: string;
  title?: string;
  verdict: VerdictValue;
  verdictWhy: string;
  rating: RatingInput;
  quotes: RenderQuote[];
  deliverables: RenderDeliverable[];
  /** Most restrictive access of the record, the verdict and every cited source (§3, §7). */
  access: PurposeAccess;
  recordRef: string;
  verdictRef: string;
  leaseEpoch: number;
  /** Additive fields the reader ignores (§7). Items carry `ref` and `class` (kept on trimming) and an optional `excerpt`. */
  shipped?: Array<Record<string, unknown>>;
  inProgress?: Array<Record<string, unknown>>;
  sideQuests?: unknown[];
  blockers?: unknown[];
  coverage?: unknown;
  unattributed?: unknown[];
  treeMismatches?: unknown[];
  sourcesSearched?: unknown[];
  gaps?: unknown[];
}

export type OmissionReason = 'couldnt-check' | 'couldnt-check (shared conversation)' | 'restricted source' | 'invalid slug' | 'no conversation';

export interface RenderInput { slotId: string; projects: RenderProject[] }

export interface RenderedFolder {
  files: Array<{ name: string; content: string }>;
  omissions: Array<{ conversationKey: string; slug: string; reason: OmissionReason }>;
  /** Present when no result file is written at all (the reader would fall back to the previous day). */
  statusMarker: { name: 'status.json'; content: string } | null;
}

const telegramTopic = (k: string): number | null => {
  const m = /^telegram:(\d{1,20})$/.exec(k);
  return m ? Number(m[1]) : null;
};

function nextDeliverableOf(ds: ReadonlyArray<RenderDeliverable>): { what: string; date: string | null } | null {
  const open = ds.filter((d) => d.open);
  const confirmed = open.filter((d) => d.confirmed && typeof d.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.targetDate)).sort((a, b) => (a.targetDate! < b.targetDate! ? -1 : a.targetDate! > b.targetDate! ? 1 : a.what.localeCompare(b.what)));
  if (confirmed.length) return { what: confirmed[0].what, date: confirmed[0].targetDate };
  const proposed = [...open].sort((a, b) => (a.proposedDate < b.proposedDate ? -1 : a.proposedDate > b.proposedDate ? 1 : a.what.localeCompare(b.what)));
  return proposed.length ? { what: proposed[0].what, date: null } : null;
}

/** Quotes as written: origin first, `topicId` only on that first entry, from the binding; failing quotes keep a placeholder. */
function quotesOf(p: RenderProject): { quotes: Array<Record<string, unknown>>; withheld: number } {
  const ordered = [...p.quotes.filter((q) => q.kind === 'origin').slice(0, 1), ...p.quotes.filter((q, i) => !(q.kind === 'origin' && p.quotes.findIndex((x) => x.kind === 'origin') === i))];
  const topic = telegramTopic(p.conversationKey);
  let withheld = 0;
  const quotes = ordered.map((q, i) => {
    if (!q.verified) withheld++;
    const e: Record<string, unknown> = {
      kind: q.kind, messageId: q.messageId, date: q.date, text: q.verified ? q.text : QUOTE_WITHHELD_TEXT,
      sourceTopicId: q.sourceTopicId, sourceConversationKey: q.sourceConversationKey,
    };
    if (i === 0 && q.kind === 'origin' && topic !== null) e.topicId = topic;
    return e;
  });
  return { quotes, withheld };
}

function bytes(s: string): number { return Buffer.byteLength(s, 'utf8'); }
function serialize(o: Record<string, unknown>): string { return `${canonicalJson(o)}\n`; }

const NEVER_TRIM = new Set(['id', 'rating', 'verdict', 'verdictWhy', 'nextDeliverable', 'purposeQuotes', 'trimmed', 'quotesWithheld', 'conversationKey', 'recordRef', 'verdictRef', 'leaseEpoch']);

/** Trim supporting evidence in the fixed order (§7 Size) until the file fits; never the verdict fields or the first origin. */
export function trimToFit(file: Record<string, unknown>, max = RESULT_FILE_MAX_BYTES): Record<string, unknown> {
  let f = { ...file };
  if (bytes(serialize(f)) <= max) return f;
  f.trimmed = true;
  // 1. sourcesSearched and gaps
  delete f.sourcesSearched; delete f.gaps;
  if (bytes(serialize(f)) <= max) return f;
  // 2. excerpts in inProgress and shipped, keeping each item's reference, class and requester
  const keepRef = (items: unknown) => Array.isArray(items) ? items.map((it) => {
    const o = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
    return { ref: o.ref ?? null, class: o.class ?? null, ...(o.requestedBy !== undefined ? { requestedBy: o.requestedBy } : {}) };
  }) : items;
  if (f.inProgress !== undefined) f.inProgress = keepRef(f.inProgress);
  if (f.shipped !== undefined) f.shipped = keepRef(f.shipped);
  if (bytes(serialize(f)) <= max) return f;
  // 3. change quotes other than the latest one per conversation, each replaced by its message reference
  const quotes = (f.purposeQuotes as Array<Record<string, unknown>>) ?? [];
  const latest = new Map<string, number>();
  quotes.forEach((q, i) => {
    if (q.kind !== 'change') return;
    const k = String(q.sourceConversationKey);
    const prev = latest.get(k);
    if (prev === undefined || String(quotes[prev].date) <= String(q.date)) latest.set(k, i);
  });
  f.purposeQuotes = quotes.map((q, i) => (q.kind === 'change' && latest.get(String(q.sourceConversationKey)) !== i
    ? { kind: 'change', messageId: q.messageId, date: q.date, sourceTopicId: q.sourceTopicId, sourceConversationKey: q.sourceConversationKey }
    : q));
  if (bytes(serialize(f)) <= max) return f;
  // Last resort beyond the stated order: drop the remaining additive fields, and quotes after the first entry become
  // references. The verdict, rating, reason, next deliverable and first origin entry are never touched.
  for (const k of Object.keys(f)) if (!NEVER_TRIM.has(k)) delete f[k];
  f.trimmed = true;
  f.purposeQuotes = (f.purposeQuotes as Array<Record<string, unknown>>).map((q, i) => (i === 0 ? q : { kind: q.kind, messageId: q.messageId, date: q.date, sourceTopicId: q.sourceTopicId, sourceConversationKey: q.sourceConversationKey }));
  return f;
}

/** One result file's object, before trimming. Null when the project gets no file (couldn't-check). */
export function resultFileOf(p: RenderProject): Record<string, unknown> | null {
  const rating = mapRating({ ...p.rating, verdict: p.verdict });
  if (rating === null) return null;
  const { quotes, withheld } = quotesOf(p);
  const f: Record<string, unknown> = {
    id: p.slug, rating, verdict: p.verdict, verdictWhy: p.verdictWhy.slice(0, 600), nextDeliverable: nextDeliverableOf(p.deliverables),
    purposeQuotes: quotes, conversationKey: p.conversationKey, recordRef: p.recordRef, verdictRef: p.verdictRef, leaseEpoch: p.leaseEpoch,
    deliverables: p.deliverables.map((d) => ({ what: d.what, proposedDate: d.proposedDate, confirmed: d.confirmed, targetDate: d.targetDate, open: d.open, ...(d.id ? { id: d.id } : {}) })),
  };
  if (withheld > 0) f.quotesWithheld = withheld;
  if (p.title) f.title = p.title;
  for (const k of ['shipped', 'inProgress', 'sideQuests', 'blockers', 'coverage', 'unattributed', 'treeMismatches', 'sourcesSearched', 'gaps'] as const) {
    if (p[k] !== undefined) f[k] = p[k];
  }
  const topics = [...new Set(p.quotes.map((q) => q.sourceTopicId).filter((t): t is number => typeof t === 'number'))].sort((a, b) => a - b);
  if (topics.length) f.topicIds = topics;
  return f;
}

/** The pure, deterministic projection (§7). */
export function renderFolder(input: RenderInput): RenderedFolder {
  const omissions: RenderedFolder['omissions'] = [];
  const byKey = new Map<string, RenderProject[]>();
  for (const p of input.projects) { const a = byKey.get(p.conversationKey) ?? []; a.push(p); byKey.set(p.conversationKey, a); }
  const candidates: RenderProject[] = [];
  for (const [key, ps] of byKey) {
    // One file per conversation: the reader drops both when two claim one topic, so the writer writes neither.
    if (ps.length > 1) { for (const p of ps) omissions.push({ conversationKey: key, slug: p.slug, reason: 'couldnt-check (shared conversation)' }); continue; }
    candidates.push(ps[0]);
  }
  const files: RenderedFolder['files'] = [];
  const slugs = new Set<string>();
  for (const p of candidates.sort((a, b) => a.slug.localeCompare(b.slug))) {
    if (!SLUG_RE.test(p.slug) || p.slug === 'status' || slugs.has(p.slug)) { omissions.push({ conversationKey: p.conversationKey, slug: p.slug, reason: 'invalid slug' }); continue; }
    // Restricted sources stay out of S8's input, in both folders (§7).
    if (p.access.kind !== 'all-bearers') { omissions.push({ conversationKey: p.conversationKey, slug: p.slug, reason: 'restricted source' }); continue; }
    const f = resultFileOf(p);
    if (!f) { omissions.push({ conversationKey: p.conversationKey, slug: p.slug, reason: 'couldnt-check' }); continue; }
    slugs.add(p.slug);
    files.push({ name: `${p.slug}.json`, content: serialize(trimToFit(f)) });
  }
  omissions.sort((a, b) => a.slug.localeCompare(b.slug) || a.conversationKey.localeCompare(b.conversationKey));
  const statusMarker = files.length === 0 ? {
    name: 'status.json' as const,
    content: serialize({
      slotId: input.slotId, resultFiles: 0, projects: input.projects.length,
      allCouldntCheck: input.projects.length > 0 && omissions.every((o) => o.reason === 'couldnt-check' || o.reason === 'couldnt-check (shared conversation)'),
      note: 'No project could be judged for this day; the previous day\'s verdicts are still read until they age out.',
    }),
  } : null;
  return { files, omissions, statusMarker };
}

/**
 * Whether a folder may be rendered now (§7 Publishing step 2): an accepted final, the manifest it names, every verdict
 * that manifest lists and every page those verdicts reference must all be held. A missing page holds the publish.
 */
export function renderReady(input: { acceptedFinal: boolean; manifestHeld: boolean; verdictRefs: ReadonlyArray<string>; heldVerdicts: ReadonlySet<string>; pageHashes: ReadonlyArray<string>; heldPages: ReadonlySet<string> }): { ready: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!input.acceptedFinal) missing.push('final');
  if (!input.manifestHeld) missing.push('manifest');
  for (const v of input.verdictRefs) if (!input.heldVerdicts.has(v)) missing.push(`verdict:${v}`);
  for (const p of input.pageHashes) if (!input.heldPages.has(p)) missing.push(`page:${p}`);
  return { ready: missing.length === 0, missing };
}

export type PublishOutcome = { outcome: 'published' | 'already-published'; folder: string } | { outcome: 'failed'; folder: string; reason: string };

/**
 * Publish all at once (§7): stage the whole folder, set every modification time to the final's completion time, rename
 * it into place in one step. An existing folder is never changed or replaced (a repeated date stays as it was).
 */
export function publishFolder(reviewDir: string, folderDate: string, rendered: RenderedFolder, completedAtMs: number): PublishOutcome {
  const name = folderNameFor(folderDate);
  const final = path.join(reviewDir, name);
  if (fs.existsSync(final)) return { outcome: 'already-published', folder: name };
  const stagingRoot = path.join(reviewDir, '.staging');
  const staging = path.join(stagingRoot, name);
  const t = new Date(completedAtMs);
  try {
    fs.mkdirSync(stagingRoot, { recursive: true, mode: 0o700 });
    // A crash before the rename leaves only staging; it is rebuilt from the records, never published as it stands.
    if (fs.existsSync(staging)) SafeFsExecutor.safeRmSync(staging, { recursive: true, force: true, operation: 'src/core/PurposeResultRenderer.ts:clearStaging' });
    fs.mkdirSync(staging, { mode: 0o700 });
    const all = [...rendered.files, ...(rendered.statusMarker ? [rendered.statusMarker] : [])];
    for (const f of all) {
      if (!/^[a-z0-9][a-z0-9-]*\.json$/.test(f.name)) throw new Error(`bad result file name ${f.name}`);
      const file = path.join(staging, f.name);
      fs.writeFileSync(file, f.content, { mode: 0o600 });
      fs.utimesSync(file, t, t);
    }
    fs.utimesSync(staging, t, t);
    if (fs.existsSync(final)) {
      SafeFsExecutor.safeRmSync(staging, { recursive: true, force: true, operation: 'src/core/PurposeResultRenderer.ts:dropStagingRace' });
      return { outcome: 'already-published', folder: name };
    }
    fs.renameSync(staging, final);
    return { outcome: 'published', folder: name };
  } catch (e) {
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.publish', primary: 'Publish the daily purpose review folder in one step', fallback: 'Publish nothing for now (the folder is rendered again from the records)', reason: `publish failed: ${safeFailureClass(e)}`, impact: 'Momentum keeps reading the previous review until this one publishes.' }, name);
    return { outcome: 'failed', folder: name, reason: safeFailureClass(e) };
  }
}
