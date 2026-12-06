/**
 * Project Momentum S11: the side-by-side comparison with the prototype during observe mode, and the graduation evidence
 * the cutover is gated on (docs/specs/project-momentum-s11-purpose-review.md §Retirement steps 1 to 3; Amendment after
 * PR review, ask 4).
 *
 * The prototype (Echo's Project Alignment checks) writes one `<slug>-verdict.md` per project into a dated folder,
 * `purpose-check-YYYYMMDD` for its daily check and `purpose-check-YYYYMMDD-HHMM` for a window check, beside a
 * `<slug>-activity.md` whose first line names the project's topic. This module reads those files READ-ONLY (a listing and
 * file reads, nothing else) and records, for each S11 verdict in a completed slot, one `purpose-outcome` row of subject
 * type `prototype-comparison`: agree, disagree, or not comparable with its reason.
 *
 * The match rule (stated in the spec amendment):
 *   1. Pairing. A date-only folder pairs with the S11 daily slot of the same date. A timed folder pairs with the S11
 *      window slot whose scheduled time is nearest to the folder's time, within 90 minutes; outside that, no pair.
 *   2. Project. The folder's activity file names the topic; the project is `telegram:<topic>`.
 *   3. The prototype's verdict is the first verdict word in its "Verdict" line (or, when that line is only a heading,
 *      in the next non-empty line): aligned, partly, drifted, idle, blocked, not started, unreachable, finished,
 *      paused, closed. A file with none is not comparable (`prototype-unparsed`).
 *   4. Both sides map to a class: aligned, partly, drifted, quiet (S11 `no-delivery-observed` or `not-started`; the
 *      prototype's idle, blocked or not started), unreachable, finished, paused, closed. Same class = agree. An S11
 *      `couldnt-check` is not comparable (`s11-couldnt-check`), counted apart, and never counted as agreement.
 *   5. A slot whose paired folder or file has not appeared 6 hours after the slot ended is recorded not comparable
 *      (`no-prototype-verdict`); before that it is simply retried on the next tick.
 *
 * Signal only: the comparison never changes a verdict, a rating or a send. It exists so the cutover can be refused until
 * the built-in agrees with the reference behaviour often enough.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import fs from 'node:fs';
import path from 'node:path';
import { zonedInstant } from './PurposeSchedule.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { PurposeExtension, PurposePassContext } from './PurposeReviewService.js';

export type CompareClass = 'aligned' | 'partly' | 'drifted' | 'quiet' | 'unreachable' | 'finished' | 'paused' | 'closed';

/** Graduation thresholds (Fixed limits; the spec amendment states each). */
export const GRADUATION = {
  dailyReviews: 7,
  windowChecks: 21,
  /** Comparable pairs needed before an agreement rate is read at all. */
  minComparablePairs: 30,
  /** Agreement over comparable pairs needed for cutover. */
  agreementThreshold: 0.8,
} as const;

/** How long after a slot ends the prototype's verdict may still appear (its checks take a while to write). */
export const PROTOTYPE_GRACE_MS = 6 * 3_600_000;
/** A timed folder pairs with a window slot only within this distance. */
export const PAIR_DISTANCE_MS = 90 * 60_000;
/** Slots older than this are not compared any more (the comparison is about the paired run, not history). */
const LOOKBACK_MS = 3 * 24 * 3_600_000;

const PROTO_WORDS: Array<[RegExp, CompareClass]> = [
  [/\baligned\b/i, 'aligned'], [/\bpartly\b/i, 'partly'], [/\bdrift(?:ed|ing)\b/i, 'drifted'], [/\bidle\b/i, 'quiet'], [/\bblocked\b/i, 'quiet'],
  [/\bnot[ -]started\b/i, 'quiet'], [/\bunreachable\b/i, 'unreachable'], [/\bfinished\b/i, 'finished'], [/\bpaused\b/i, 'paused'], [/\bclosed\b/i, 'closed'],
];

/** The first verdict word in a text, by position (so "partly (drifted toward ...)" reads partly). */
function firstWord(text: string): { word: string; cls: CompareClass } | null {
  let best: { at: number; word: string; cls: CompareClass } | null = null;
  for (const [re, cls] of PROTO_WORDS) {
    const m = re.exec(text);
    if (m && (best === null || m.index < best.at)) best = { at: m.index, word: m[0].toLowerCase(), cls };
  }
  return best ? { word: best.word, cls: best.cls } : null;
}

/**
 * Rule 3: the prototype's verdict from its verdict file, or null when none can be read from it. The verdict line is the
 * prototype template's section 3 ("3. Verdict: partly ..." or "## 3. Verdict today" with the value on the next non-empty
 * line); a file title such as "# Verdict: increasing-throughput" is never read as the verdict.
 */
export function parsePrototypeVerdict(text: string): { word: string; cls: CompareClass } | null {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(?:#+\s*)?(?:\*\*)?3\.\s*verdict\b(.*)$/i.exec(lines[i]);
    if (!m) continue;
    const here = firstWord(m[1]);
    if (here) return here;
    for (let j = i + 1; j < lines.length; j++) {
      if (!lines[j].trim()) continue;
      return firstWord(lines[j].split(/[.;]/)[0]);
    }
    return null;
  }
  return null;
}

/** Rule 4, the S11 side: null for couldn't-check (not comparable). */
export function s11Class(verdict: string): CompareClass | null {
  if (verdict === 'no-delivery-observed' || verdict === 'not-started') return 'quiet';
  if (['aligned', 'partly', 'drifted', 'unreachable', 'finished', 'paused', 'closed'].includes(verdict)) return verdict as CompareClass;
  return null;
}

/** Rule 2: the topic an activity file's first line names, `(topic NNN)`. */
export function topicOfActivity(text: string): number | null {
  const m = /\(topic (\d{1,20})\)/.exec(text.split('\n')[0] ?? '');
  return m ? Number(m[1]) : null;
}

export interface PrototypeFolder { name: string; date8: string; time: string | null }

/** The prototype's check folders in a listing. */
export function prototypeFolders(names: ReadonlyArray<string>): PrototypeFolder[] {
  const out: PrototypeFolder[] = [];
  for (const n of names) {
    const m = /^purpose-check-(\d{8})(?:-(\d{2})(\d{2}))?$/.exec(n);
    if (m) out.push({ name: n, date8: m[1], time: m[2] ? `${m[2]}:${m[3]}` : null });
  }
  return out;
}

export interface SlotView { slotId: string; kind: 'daily' | 'window'; scheduledAt: number; windowEnd: number }

/** Rule 1: the folder a slot pairs with, or null. */
export function pairFolder(slot: SlotView, folders: ReadonlyArray<PrototypeFolder>, zone: string): PrototypeFolder | null {
  if (slot.kind === 'daily') {
    const date8 = slot.slotId.slice(6);
    return folders.find((f) => f.time === null && f.date8 === date8) ?? null;
  }
  let best: { f: PrototypeFolder; d: number } | null = null;
  for (const f of folders) {
    if (f.time === null) continue;
    const at = zonedInstant(Number(f.date8.slice(0, 4)), Number(f.date8.slice(4, 6)), Number(f.date8.slice(6, 8)), f.time, zone);
    const d = Math.abs(at - slot.scheduledAt);
    if (d <= PAIR_DISTANCE_MS && (!best || d < best.d)) best = { f, d };
  }
  return best?.f ?? null;
}

export type ComparisonOutcome = 'agree' | 'disagree' | 'not-comparable:s11-couldnt-check' | 'not-comparable:prototype-unparsed' | 'not-comparable:no-prototype-verdict';

/** Rule 4 in one call. */
export function compareVerdicts(s11Verdict: string, prototype: { cls: CompareClass } | null): ComparisonOutcome {
  const a = s11Class(s11Verdict);
  if (a === null) return 'not-comparable:s11-couldnt-check';
  if (!prototype) return 'not-comparable:prototype-unparsed';
  return a === prototype.cls ? 'agree' : 'disagree';
}

export interface PrototypeReader {
  /** The folder names under the prototype's directory; null when it cannot be listed (nothing is recorded then). */
  list: () => string[] | null;
  /** A folder's file names; null when it cannot be listed. */
  files: (folder: string) => string[] | null;
  /** A file's text; null when it does not exist; `{ failed }` when it exists but could not be read. */
  read: (folder: string, file: string) => string | null | { failed: string };
}

type ProtoEntry = { file: string; parsed: { word: string; cls: CompareClass } | null };

/**
 * The prototype's verdicts in one folder, by project conversation key, or null when the folder cannot be read whole: its
 * listing failed, or any verdict or activity file in it exists but could not be read. A folder read null is unknown, so
 * nothing in it is recorded (never "no prototype verdict"); the next tick retries it. A file that does not exist yet is
 * simply absent, and the grace period covers a check still being written.
 */
export function prototypeVerdictsIn(folder: string, r: PrototypeReader): Map<string, ProtoEntry> | null {
  const out = new Map<string, ProtoEntry>();
  const files = r.files(folder);
  if (files === null) return null;
  const text = (f: string): string | null | undefined => { const t = r.read(folder, f); return t !== null && typeof t === 'object' ? undefined : t; };
  for (const f of files) {
    const m = /^(.+)-verdict\.md$/.exec(f);
    if (!m) continue;
    const act = text(`${m[1]}-activity.md`);
    if (act === undefined) return null;
    const topic = act ? topicOfActivity(act) : null;
    if (topic === null) continue;
    const body = text(f);
    if (body === undefined) return null;
    if (body === null) continue;
    out.set(`telegram:${topic}`, { file: `${folder}/${f}`, parsed: parsePrototypeVerdict(body) });
  }
  return out;
}

const bodies = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => ({ body: (e.data.body ?? {}) as Record<string, unknown>, key: e.data.conversationKey }));

/** The comparisons already recorded, keyed `<slotId>|<conversationKey>`. */
export function recordedComparisons(entries: ReadonlyArray<MomentumUnionEntry>): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of bodies(entries, 'purpose-outcome')) {
    if (r.body.subjectType !== 'prototype-comparison' || typeof r.body.slotId !== 'string') continue;
    out.set(`${r.body.slotId}|${r.key}`, String(r.body.outcome));
  }
  return out;
}

/** The newest verdict per (slot, project) in completed daily and window slots since `since`. */
function completedVerdicts(entries: ReadonlyArray<MomentumUnionEntry>, since: number): Array<{ slot: SlotView; key: string; verdict: string }> {
  const slots = new Map<string, SlotView>();
  for (const { body: b } of bodies(entries, 'purpose-slot')) {
    if (b.state !== 'complete' || (b.kind !== 'daily' && b.kind !== 'window') || typeof b.slotId !== 'string') continue;
    if (Number(b.windowEnd) < since) continue;
    slots.set(b.slotId, { slotId: b.slotId, kind: b.kind as 'daily' | 'window', scheduledAt: Number(b.scheduledAt), windowEnd: Number(b.windowEnd) });
  }
  const latest = new Map<string, { slot: SlotView; key: string; verdict: string; epoch: number }>();
  for (const { body: v, key } of bodies(entries, 'purpose-verdict')) {
    const slot = slots.get(String(v.slotId));
    if (!slot) continue;
    const k = `${slot.slotId}|${key}`;
    const epoch = Number(v.leaseEpoch);
    const prev = latest.get(k);
    if (!prev || prev.epoch < epoch) latest.set(k, { slot, key: String(key), verdict: String(v.verdict), epoch });
  }
  return [...latest.values()];
}

export interface ComparisonDeps {
  /** The prototype's verdict folder (Echo: `.instar/state/handoffs/project-alignment`), or null when none is configured. */
  reader: () => PrototypeReader | null;
  zone: () => string;
}

/**
 * The comparison step (an `onTick` extension): observe mode only. Each completed slot verdict not yet compared gets one
 * row, written through the gated writer; a pair still within its grace period is retried later.
 */
export function prototypeComparisonExtension(d: ComparisonDeps): PurposeExtension {
  return {
    name: 'prototype-comparison',
    onTick(ctx: PurposePassContext) {
      if (ctx.mode !== 'observe') return;
      const r = d.reader();
      if (!r) return;
      const names = r.list();
      if (names === null) return; // an unlistable folder records nothing; the next tick retries (never "no prototype verdict")
      const folders = prototypeFolders(names);
      const done = recordedComparisons(ctx.entries);
      const cache = new Map<string, Map<string, ProtoEntry> | null>();
      for (const v of completedVerdicts(ctx.entries, ctx.now - LOOKBACK_MS)) {
        if (done.has(`${v.slot.slotId}|${v.key}`)) continue;
        const folder = pairFolder(v.slot, folders, d.zone());
        let proto: ProtoEntry | undefined;
        if (folder) {
          if (!cache.has(folder.name)) cache.set(folder.name, prototypeVerdictsIn(folder.name, r));
          const inFolder = cache.get(folder.name)!;
          if (inFolder === null) continue; // the folder could not be read whole: unknown, retried next tick
          proto = inFolder.get(v.key);
        }
        let outcome: ComparisonOutcome;
        if (!proto) {
          if (ctx.now - v.slot.windowEnd < PROTOTYPE_GRACE_MS) continue; // the prototype may still be writing
          outcome = s11Class(v.verdict) === null ? 'not-comparable:s11-couldnt-check' : 'not-comparable:no-prototype-verdict';
        } else outcome = compareVerdicts(v.verdict, proto.parsed);
        ctx.write({
          type: 'purpose-outcome', conversationKey: v.key, keyParts: ['prototype-comparison', v.slot.slotId],
          body: {
            subjectType: 'prototype-comparison', subjectRef: `cmp/${v.slot.slotId}`.slice(0, 200), slotId: v.slot.slotId, leaseEpoch: ctx.epoch, outcome,
            s11Verdict: v.verdict, ...(proto?.parsed ? { prototypeVerdict: proto.parsed.word } : {}), ...(proto ? { prototypeRef: proto.file.slice(0, 300) } : {}), at: ctx.now,
          },
        });
        done.set(`${v.slot.slotId}|${v.key}`, outcome);
      }
    },
  };
}

export interface GraduationEvidence {
  dailyReviews: number;
  windowChecks: number;
  comparable: number;
  agreed: number;
  agreement: number | null;
  notComparable: Record<string, number>;
}

/** The graduation evidence from the replicated records (the same on every machine). */
export function graduationEvidence(entries: ReadonlyArray<MomentumUnionEntry>): GraduationEvidence {
  const daily = new Set<string>(); const windows = new Set<string>();
  for (const { body: b } of bodies(entries, 'purpose-slot')) {
    if (b.state !== 'complete' || typeof b.slotId !== 'string') continue;
    if (b.kind === 'daily') daily.add(b.slotId);
    if (b.kind === 'window') windows.add(b.slotId);
  }
  let comparable = 0; let agreed = 0; const notComparable: Record<string, number> = {};
  for (const outcome of recordedComparisons(entries).values()) {
    if (outcome === 'agree' || outcome === 'disagree') { comparable++; if (outcome === 'agree') agreed++; }
    else notComparable[outcome] = (notComparable[outcome] ?? 0) + 1;
  }
  return { dailyReviews: daily.size, windowChecks: windows.size, comparable, agreed, agreement: comparable ? agreed / comparable : null, notComparable };
}

/** Why graduation evidence does not yet allow cutover, or null when it does. `comparisonRequired` is false only without a prototype. */
export function graduationShortfall(ev: GraduationEvidence, comparisonRequired: boolean): 'graduation-daily-reviews' | 'graduation-window-checks' | 'comparison-too-few-pairs' | 'comparison-below-threshold' | null {
  if (ev.dailyReviews < GRADUATION.dailyReviews) return 'graduation-daily-reviews';
  if (ev.windowChecks < GRADUATION.windowChecks) return 'graduation-window-checks';
  if (!comparisonRequired) return null;
  if (ev.comparable < GRADUATION.minComparablePairs) return 'comparison-too-few-pairs';
  if ((ev.agreement ?? 0) < GRADUATION.agreementThreshold) return 'comparison-below-threshold';
  return null;
}

/** Where the prototype writes its verdict folders, relative to the agent's project directory (Echo's Project Alignment). */
export const DEFAULT_PROTOTYPE_VERDICTS_REL = '.instar/state/handoffs/project-alignment';

export interface PrototypeComparisonSetting {
  /** The resolved verdict folder to read, or null when there is none. */
  dir: string | null;
  /** True when a prototype's verdicts exist or were configured: the comparison then gates cutover. */
  required: boolean;
  /** True only on an explicit `prototypeComparison: 'none'`, a deliberate owner or operator setting. */
  waived: boolean;
}

/** Does a folder hold any prototype check folder? A listing that fails for any reason but absence fails closed (true). */
export function hasPrototypeCheckFolders(dir: string): boolean {
  let names: string[];
  try { names = fs.readdirSync(dir); } catch (e) {
    const code = (e as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return false;
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.prototypeComparison', primary: 'Learn whether the prototype review\'s verdict folder exists', fallback: 'Treat it as existing, so the comparison still gates cutover', reason: safeFailureClass(e), impact: 'Cutover stays refused until the folder can be read.' }, 'exists');
    return true;
  }
  return names.some((n) => /^purpose-check-\d{8}(?:-\d{4})?$/.test(n));
}

/**
 * Resolve the comparison's folder and whether it is required (Amendment ask 4). It never depends on config being set:
 * the default folder under the project directory counts whenever it holds check folders. A relative configured folder
 * resolves against the project directory. Only an explicit `prototypeComparison: 'none'` waives the requirement.
 */
export function resolvePrototypeComparison(a: { configuredDir: unknown; projectDir: string; waiver: unknown; hasCheckFolders?: (dir: string) => boolean }): PrototypeComparisonSetting {
  const has = a.hasCheckFolders ?? hasPrototypeCheckFolders;
  const waived = a.waiver === 'none';
  const configured = typeof a.configuredDir === 'string' && a.configuredDir.trim() ? a.configuredDir.trim() : null;
  if (configured) return { dir: path.isAbsolute(configured) ? configured : path.resolve(a.projectDir, configured), required: !waived, waived };
  const def = path.resolve(a.projectDir, DEFAULT_PROTOTYPE_VERDICTS_REL);
  const present = has(def);
  return { dir: present ? def : null, required: present && !waived, waived };
}
