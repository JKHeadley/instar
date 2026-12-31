/**
 * The shadow-fold record (context-budget-layered-summaries §16 Phase 2 exit,
 * §11 measurement; Phase 2, the runner's output).
 *
 * One JSONL row per shadow fold attempt (completed, skipped or aborted), so the
 * Phase 2 exit — "at least 40 shadow folds with the would-be `lost` rate and
 * the measured per-fold cost term" — is read from data, never asserted. The
 * log is append-only with one rotated segment (the DeltaShadowLog pattern):
 * 0700 directory, 0600 files, under the never-served layer root. Rows carry
 * counts, grades, costs and reasons; never the conversation's words.
 *
 * Beside it, `fold-answers.jsonl` holds what a person needs to check a grade: the
 * question, its reference, the answer and the grader's reason. That IS private
 * conversation text: scrubbed, owner-only, never served and never backed up
 * (NEVER_BACKUP_PATH_SEGMENTS).
 */
import fs from 'node:fs';
import path from 'node:path';
import { contextLayersRoot } from './clearSeedPointer.js';
import { boundedEnds } from '../core/boundedInput.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { PROBE_TYPES } from './foldProbe.js';
import { FINAL_GRADES, GRADE_BASES, GRADER_VERSION, joinReferences } from './foldGrade.js';

export const FOLD_SHADOW_LOG_MAX_BYTES = 2 * 1024 * 1024;
/** §16 Phase 2 exit: the shadow-fold count the rung review needs. */
export const PHASE2_EXIT_FOLDS = 40;

export type ShadowFoldOutcome =
  | 'graded'         // a full shadow fold: handoff, packet, probe, answerer, grades
  | 'skipped'        // the ask was not made (brakes, not clean, below the floor, estimator unknown)
  | 'declined'       // the session's handoff or the audit ended it (fold-declined: audit, unparseable handoff…)
  | 'aborted';       // a step failed (no-judge, packet refused, answerer failed…)

export interface ShadowFoldRow {
  t: 'shadow-fold';
  at: number;
  topicKey: string;
  foldId: string | null;
  engine: string;
  outcome: ShadowFoldOutcome;
  reason: string | null;
  estimate?: { breakEvenTurns: number; expectedRemainingTurns: number; cost: number; savingPerTurn: number } | null;
  handoff?: { deficiencies: string[]; relabels: number; sendBacks: number; demoted: number } | null;
  packet?: { bytes: number; problems: string[] } | null;
  probe?: { questions: number; byType: Record<string, number>; independent: number; coverage: { entries: number; represented: number };
    /** Where the passages stood: finished stretches in the live context, those already gone from it or without a known time, entries in no stretch, entries the filter withheld. */
    passages?: { stretches: number; stretchesGone: number; rest: number; leftOut: number };
    /** Required items without a question, by kind, and how many written questions were unusable. */
    missed?: { stretches: number; openThreads: number; passages: number }; dropped?: number;
    /** Questions not asked because their original words do not give the expected answer (foldGrade settleQuestions). */
    unsettled?: { named: number; independent: number };
    /** Questions not asked because no original word of their point is left in the live context: only an earlier summary knows it. */
    wordless?: number } | null;
  grades?: { retained: number; retrievable: number; lost: number; ungraded: number; lostRate: number | null; wouldBe: string; protectedLost: boolean } | null;
  /** Each audit of the note, in order: its verdict and the kinds of defect it named. */
  audits?: Array<{ verdict: 'accept' | 'send-back'; kinds: string[] }>;
  /** Each graded question: its grade, what the grade could be checked against (foldGrade GradeBasis), and whether the answerer looked something up. */
  questions?: Array<{ type: string; sample?: string; grade: string; basis?: string; lookup: boolean }>;
  /** The way of grading (foldGrade GRADER_VERSION); absent on rows of the first one. */
  grader?: number;
  /** The model the provider says graded this fold, `more-than-one` or `unknown`. */
  gradedBy?: string;
  /** Wall-clock per step, ms. */
  durations?: Record<string, number>;
  /** Model calls per component (FoldAudit, FoldProbe) and answerer turns. */
  calls?: Record<string, number>;
}

export function foldShadowLogDir(stateDir: string): string { return path.join(contextLayersRoot(stateDir), '_fold-shadow'); }
const logFile = (stateDir: string) => path.join(foldShadowLogDir(stateDir), 'folds.jsonl');
const rotatedFile = (stateDir: string) => path.join(foldShadowLogDir(stateDir), 'folds.jsonl.1');

/** A code token: what a reason, deficiency or problem may be in the log (never free text). */
/** A code is a hyphenated token (span-overlap, not-clean, no-judge), or one of the few known single-word codes. */
const CODE_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
const SINGLE_WORD_CODES: ReadonlySet<string> = new Set(['backoff', 'oversize', 'redacted', 'schema', 'empty']);
const isCode = (x: string) => x.length <= 64 && (CODE_SHAPE.test(x) || SINGLE_WORD_CODES.has(x));
const SUB_CODE = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;

/**
 * "Counts only, never words", enforced at the one writer: a reason keeps its
 * leading code (and one hyphenated sub-code after ": "), and every list keeps
 * only code tokens. Anything else (a detail string, which can carry
 * conversation text) is dropped before the row is written.
 */
export function codesOnly(row: Omit<ShadowFoldRow, 't'>): Omit<ShadowFoldRow, 't'> {
  const reason = (() => {
    if (row.reason === null || row.reason === undefined) return null;
    const [head, sub] = String(row.reason).split(/:\s*/, 2);
    if (!isCode(head)) return 'redacted';
    const subCode = sub?.trim().split(/\s+/)[0];
    // A sub-code is a hyphenated code token (mid-turn, not-json, no-judge): a plain word is never kept.
    return subCode && SUB_CODE.test(subCode) ? `${head}: ${subCode}` : head;
  })();
  const word = (x: string, known: readonly string[]) => (known.includes(x) ? x : 'redacted');
  const codes = (xs: readonly string[] | undefined) => (xs ?? []).filter(isCode);
  return {
    ...row, reason,
    ...(row.handoff ? { handoff: { ...row.handoff, deficiencies: codes(row.handoff.deficiencies) } } : {}),
    ...(row.audits ? { audits: row.audits.map((a) => ({ verdict: a.verdict === 'accept' ? 'accept' as const : 'send-back' as const, kinds: codes(a.kinds) })) } : {}),
    ...(row.questions ? { questions: row.questions.map((q) => ({ type: word(q.type, PROBE_TYPES), ...(q.sample === undefined ? {} : { sample: word(q.sample, ['named', 'independent']) }), grade: word(q.grade, FINAL_GRADES), ...(q.basis === undefined ? {} : { basis: word(q.basis, GRADE_BASES) }), lookup: q.lookup === true })) } : {}),
    ...(row.gradedBy === undefined ? {} : { gradedBy: isCode(row.gradedBy) || row.gradedBy === 'unknown' ? row.gradedBy : 'redacted' }),
    ...(row.packet ? { packet: { ...row.packet, problems: codes(row.packet.problems) } } : {}),
  };
}

function appendOwnerOnly(stateDir: string, file: string, rotated: string, lines: string, maxBytes: number): void {
  const dir = foldShadowLogDir(stateDir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
  try {
    if (fs.statSync(file).size > maxBytes) {
      SafeFsExecutor.safeRmSync(rotated, { force: true, operation: 'src/monitoring/foldShadowLog.ts:rotate' });
      fs.renameSync(file, rotated);
    }
  } catch { /* @silent-fallback-ok — no log yet: nothing to rotate */ }
  fs.appendFileSync(file, lines, { mode: 0o600 });
}

export function appendShadowFold(stateDir: string, row: Omit<ShadowFoldRow, 't'>, maxBytes = FOLD_SHADOW_LOG_MAX_BYTES): void {
  appendOwnerOnly(stateDir, logFile(stateDir), rotatedFile(stateDir), `${JSON.stringify({ t: 'shadow-fold', ...codesOnly(row) })}\n`, maxBytes);
}

/** One graded answer with what it was judged by, or a question that was not asked (grade `not-asked`). Private conversation text. */
export interface FoldAnswerRow {
  at: number; topicKey: string; foldId: string; questionId: string;
  type: string; source: string; sample: string; basis: string;
  question: string; item: string; reference: string; expected: string; answer: string; lookups: string[];
  modelGrade: string; rules: string[]; grade: string; expectedMore: boolean; reason: string;
}

/** A row as the runner hands it over: the reference entries still whole, so each is filtered before any cut. */
export type FoldAnswerInput = Omit<FoldAnswerRow, 'reference'> & { references: readonly string[] };

/** Each text as kept; the reference is kept as the grader was shown it (REFERENCE_CHARS). */
const ANSWER_FIELD_CHARS = 4_000;
/** basis: 21 questions (16 and 5 independent) of at most 44,000 kept characters are 924 kB; one part holds eight such runs, both parts the ten a verdict needs. */
export const FOLD_ANSWERS_MAX_BYTES = 8 * 1024 * 1024;
/** The names are in NEVER_BACKUP_PATH_SEGMENTS (BackupManager): rename them there too. */
export const foldAnswersFile = (stateDir: string): string => path.join(foldShadowLogDir(stateDir), 'fold-answers.jsonl');

/**
 * `scrub` runs on the whole text BEFORE it is cut: a secret cut in half no longer has the shape the
 * filter knows. A text the filter fails on is left out, never kept raw; the grade stays.
 */
export function appendFoldAnswers(stateDir: string, rows: readonly FoldAnswerInput[], scrub: (text: string) => string, maxBytes = FOLD_ANSWERS_MAX_BYTES): void {
  if (rows.length === 0) return;
  const orLeftOut = (cut: () => string): string => {
    try { return cut(); } catch { return '[left out: the filter failed]'; } // @silent-fallback-ok — said in the row itself
  };
  const keep = (t: string) => orLeftOut(() => boundedEnds(scrub(t), ANSWER_FIELD_CHARS));
  const lines = rows.map(({ references, ...r }) => `${JSON.stringify({ ...r, question: keep(r.question), item: keep(r.item), reference: orLeftOut(() => joinReferences(references.map(scrub))), expected: keep(r.expected), answer: keep(r.answer), lookups: r.lookups.map(keep), reason: keep(r.reason) })}\n`).join('');
  const file = foldAnswersFile(stateDir);
  appendOwnerOnly(stateDir, file, `${file}.1`, lines, maxBytes);
}

/** Every row in the rotated and current segments, oldest first (torn lines skipped). */
export function readShadowFolds(stateDir: string): ShadowFoldRow[] {
  const out: ShadowFoldRow[] = [];
  for (const f of [rotatedFile(stateDir), logFile(stateDir)]) {
    let raw = '';
    try { raw = fs.readFileSync(f, 'utf-8'); } catch { continue; } // @silent-fallback-ok — a segment that does not exist yet
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      try { const r = JSON.parse(line) as ShadowFoldRow; if (r.t === 'shadow-fold') out.push(r); } catch { /* @silent-fallback-ok — a torn last line */ }
    }
  }
  return out;
}

export interface ShadowFoldSummary {
  graded: number;
  exit: { needed: number; reached: boolean };
  byOutcome: Record<ShadowFoldOutcome, number>;
  /** Reasons a fold did not complete, counted (skipped, declined, aborted). */
  reasons: Record<string, number>;
  /** The folds the rates below are read from: graded the present way (GRADER_VERSION) and by the model that graded the newest of them. */
  counted: { grader: number; gradedBy: string | null; folds: number; answers: number; ungraded: number };
  /** Over the counted folds: the would-be lost rate pooled across questions; null when more than 5 % of the answers have no grade. */
  lostRate: number | null;
  /** The same over the questions that had original words at hand (not: that those words settled the grade), with its own 5 % bound. */
  lostRateRaw: number | null;
  /** Over the independent questions, written from passages without sight of the handoff (§10 item 2): reported apart, so recited answers cannot hide a loss there. */
  independent: { answers: number; lostRate: number | null };
  /** Counted folds whose would-be outcome was a rollback. */
  wouldRollBack: number;
  protectedLost: number;
  medianDurationMs: number | null;
  byEngine: Record<string, number>;
}

/** Above this share of answers without a grade there is no rate: the missing ones may be the lost ones. */
const MAX_UNGRADED_SHARE = 0.05;

export function summarizeShadowFolds(rows: readonly ShadowFoldRow[]): ShadowFoldSummary {
  const byOutcome: Record<ShadowFoldOutcome, number> = { graded: 0, skipped: 0, declined: 0, aborted: 0 };
  const reasons: Record<string, number> = {};
  const byEngine: Record<string, number> = {};
  // A model change behind the same tier name is a new way of grading too: never pooled.
  // A run that names no single model stays in: dropping it would drop its losses.
  const named = (r: ShadowFoldRow) => (r.gradedBy && r.gradedBy !== 'unknown' && r.gradedBy !== 'more-than-one' ? r.gradedBy : null);
  const newest = rows.filter((r) => r.outcome === 'graded' && r.grader === GRADER_VERSION && named(r)).at(-1);
  const counted = { grader: GRADER_VERSION, gradedBy: newest?.gradedBy ?? null, folds: 0, answers: 0, ungraded: 0 };
  let lost = 0; let rawLost = 0; let rawAnswers = 0; let rawUngraded = 0; const ind = { answers: 0, lost: 0, ungraded: 0 }; let wouldRollBack = 0; let protectedLost = 0;
  const durations: number[] = [];
  for (const r of rows) {
    byOutcome[r.outcome] = (byOutcome[r.outcome] ?? 0) + 1;
    if (r.outcome !== 'graded') { const k = r.reason ?? 'unknown'; reasons[k] = (reasons[k] ?? 0) + 1; continue; }
    byEngine[r.engine] = (byEngine[r.engine] ?? 0) + 1;
    if (r.grades && r.grader === GRADER_VERSION && (named(r) ?? counted.gradedBy) === counted.gradedBy) {
      counted.folds++;
      counted.ungraded += r.grades.ungraded;
      counted.answers += r.grades.retained + r.grades.retrievable + r.grades.lost + r.grades.ungraded;
      lost += r.grades.lost;
      for (const q of r.questions ?? []) if (q.basis === 'raw') { rawAnswers++; if (q.grade === 'lost') rawLost++; else if (q.grade === 'ungraded') rawUngraded++; }
      for (const q of r.questions ?? []) if (q.sample === 'independent') { ind.answers++; if (q.grade === 'lost') ind.lost++; else if (q.grade === 'ungraded') ind.ungraded++; }
      if (r.grades.wouldBe === 'rollback') wouldRollBack++;
      if (r.grades.protectedLost) protectedLost++;
    }
    const total = r.durations ? r.durations.total ?? Object.values(r.durations).reduce((a, b) => a + b, 0) : null;
    if (total !== null) durations.push(total);
  }
  durations.sort((a, b) => a - b);
  const rate = (n: number, answers: number, ungraded: number) => (answers > ungraded && ungraded <= answers * MAX_UNGRADED_SHARE ? +(n / (answers - ungraded)).toFixed(4) : null);
  return {
    graded: byOutcome.graded,
    exit: { needed: PHASE2_EXIT_FOLDS, reached: counted.folds >= PHASE2_EXIT_FOLDS },
    byOutcome, reasons,
    counted,
    lostRate: rate(lost, counted.answers, counted.ungraded),
    lostRateRaw: rate(rawLost, rawAnswers, rawUngraded),
    independent: { answers: ind.answers, lostRate: rate(ind.lost, ind.answers, ind.ungraded) },
    wouldRollBack, protectedLost,
    medianDurationMs: durations.length ? durations[Math.floor(durations.length / 2)] : null,
    byEngine,
  };
}
