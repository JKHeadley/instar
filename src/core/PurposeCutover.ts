/**
 * Project Momentum S11: the dispatch cutover and its rollback (docs/specs/project-momentum-s11-purpose-review.md §7 "Where
 * it goes, and when S8 starts reading it", §Retirement step 3, Rollback, F5; cases 88, 90).
 *
 * The cutover is the one step that points S8 at S11's output. Until it runs, S11 publishes only to the observe folder and
 * `projectMomentum.purposeReview.dir` is never set by anything else. Order matters: the last completed daily records are
 * rendered into the dispatch folder FIRST, so the folder exists before the key moves; then the `cutover` record; then the
 * dir; then the mode. A refused cutover leaves the agent in observe mode and raises one Chief of Staff note. Briefs
 * recorded during observation stay `not-sent-observe` and are never sent at cutover.
 */
import path from 'node:path';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { PurposeWrite } from './PurposeReviewService.js';
import { graduationEvidence, graduationShortfall, GRADUATION } from './PurposePrototypeComparison.js';

export type CutoverRefusal =
  | 'no-completed-daily-slot'
  // Amendment after PR review, ask 4: the graduation evidence (7 daily reviews, 21 window checks, and on an agent with
  // a prototype, at least 30 comparable pairs agreeing at 80% or more with the prototype's verdicts).
  | 'graduation-daily-reviews'
  | 'graduation-window-checks'
  | 'comparison-not-configured'
  | 'comparison-too-few-pairs'
  | 'comparison-below-threshold'
  | 'dir-points-at-another-review'
  | 'close-policy-not-answered'
  | 'already-cut-over';

export interface CutoverInput {
  entries: ReadonlyArray<MomentumUnionEntry>;
  /** The configured `projectMomentum.purposeReview.dir`, or null. */
  configuredDir: string | null;
  dispatchDir: string;
  observeDir: string;
  /** The prototype folder the retirement itself replaces (Echo: Project Alignment's folder), or null on other agents. */
  prototypeDir: string | null;
  /**
   * Amendment ask 4: the prototype's verdict folder the observe-mode comparison reads (resolved against the project
   * directory, the default path counting when it holds check folders), or null.
   */
  prototypeVerdictsDir?: string | null;
  /** True when prototype verdicts exist at the resolved folder, configured or not (resolvePrototypeComparison). */
  prototypeVerdictsRequired?: boolean;
  /** True only on an explicit `prototypeComparison: 'none'`: the one setting that waives the comparison. */
  prototypeComparisonWaived?: boolean;
  now: number;
}

export type CutoverStep =
  | { step: 'render-into-dispatch'; dir: string; slotId: string }
  | { step: 'write-cutover-record'; body: { kind: 'cutover'; mode: 'builtin'; at: string; lastDailySlot: string } }
  | { step: 'set-config'; path: 'projectMomentum.purposeReview.dir'; value: string }
  | { step: 'set-config'; path: 'projectMomentum.purposeReview.builtin.mode'; value: 'dispatch' };

export type CutoverPlan = { ok: true; lastDailySlot: string; steps: CutoverStep[] } | { ok: false; reason: CutoverRefusal };

const bodies = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => (e.data.body ?? {}) as Record<string, unknown>);
const same = (a: string | null, b: string | null) => !!a && !!b && path.resolve(a) === path.resolve(b);

/** The latest cutover record's mode, or null when none was ever written. */
export function cutoverMode(entries: ReadonlyArray<MomentumUnionEntry>): 'scripts' | 'builtin' | null {
  const rows = bodies(entries, 'momentum-state').filter((b) => b.kind === 'cutover').sort((a, b) => Date.parse(String(b.at)) - Date.parse(String(a.at)));
  const m = rows[0]?.mode;
  return m === 'builtin' || m === 'scripts' ? m : null;
}

/** The owner's recorded answer to Open question 2, or null while unanswered (F22). */
export function closePolicy(entries: ReadonlyArray<MomentumUnionEntry>): 'hold' | 'cos-may-close' | null {
  const rows = bodies(entries, 'momentum-state').filter((b) => b.kind === 'purpose-close-policy').sort((a, b) => Number(b.at) - Number(a.at));
  const p = rows[0]?.policy;
  return p === 'hold' || p === 'cos-may-close' ? p : null;
}

/** The newest completed daily slot (`purpose-slot` kind daily, state complete), or null. */
export function lastCompletedDailySlot(entries: ReadonlyArray<MomentumUnionEntry>): string | null {
  const rows = bodies(entries, 'purpose-slot').filter((b) => b.kind === 'daily' && b.state === 'complete' && typeof b.slotId === 'string')
    .sort((a, b) => Number(b.scheduledAt) - Number(a.scheduledAt));
  return (rows[0]?.slotId as string | undefined) ?? null;
}

/** Plan the dispatch cutover; refuse with a reason rather than partly cut over. Pure. */
export function planCutover(i: CutoverInput): CutoverPlan {
  if (cutoverMode(i.entries) === 'builtin') return { ok: false, reason: 'already-cut-over' };
  const last = lastCompletedDailySlot(i.entries);
  if (!last) return { ok: false, reason: 'no-completed-daily-slot' };
  // Graduation evidence first: a dir or policy question is not worth raising until the paired run has earned cutover.
  // Required whenever a prototype exists in any form (its retire folder, a configured verdict folder, or verdict files at
  // the default path), unless deliberately waived. Nothing here depends on config being set.
  const hasPrototype = i.prototypeComparisonWaived !== true && (!!i.prototypeDir || !!i.prototypeVerdictsDir || i.prototypeVerdictsRequired === true);
  if (hasPrototype && !i.prototypeVerdictsDir) return { ok: false, reason: 'comparison-not-configured' };
  const short = graduationShortfall(graduationEvidence(i.entries), hasPrototype);
  if (short) return { ok: false, reason: short };
  // The dir may be unset, already S11's dispatch folder, or the prototype folder this retirement replaces. Pointing at
  // another review (or at S11's own observe folder) refuses: the cutover never overwrites someone else's review.
  if (i.configuredDir && !same(i.configuredDir, i.dispatchDir) && !same(i.configuredDir, i.prototypeDir)) return { ok: false, reason: 'dir-points-at-another-review' };
  if (!closePolicy(i.entries)) return { ok: false, reason: 'close-policy-not-answered' };
  return {
    ok: true, lastDailySlot: last,
    steps: [
      { step: 'render-into-dispatch', dir: i.dispatchDir, slotId: last },
      { step: 'write-cutover-record', body: { kind: 'cutover', mode: 'builtin', at: new Date(i.now).toISOString(), lastDailySlot: last } },
      { step: 'set-config', path: 'projectMomentum.purposeReview.dir', value: i.dispatchDir },
      { step: 'set-config', path: 'projectMomentum.purposeReview.builtin.mode', value: 'dispatch' },
    ],
  };
}

export interface CutoverDeps {
  /** Render the slot's records into a folder (the renderer's publishFolder over the replicated records). */
  renderInto: (dir: string, slotId: string) => Promise<{ outcome: string }>;
  write: (r: PurposeWrite) => { outcome: string };
  /** The live-config writer (LiveConfig.set in src/config/LiveConfig.ts): persists to .instar/config.json. */
  setConfig: (dotPath: string, value: unknown) => void;
  cosNote: (reason: string, text: string) => void;
}

const REFUSAL_TEXT: Record<CutoverRefusal, string> = {
  'no-completed-daily-slot': 'The purpose review cutover was refused: no daily review has completed yet. The review stays in observe mode.',
  'dir-points-at-another-review': 'The purpose review cutover was refused: the priority suggestions already read another review folder. The review stays in observe mode until that is resolved.',
  'close-policy-not-answered': 'The purpose review cutover is waiting for the owner\'s answer on whether review-proposed closes keep waiting for him. The review stays in observe mode.',
  'already-cut-over': 'The purpose review is already cut over.',
  'graduation-daily-reviews': `The purpose review cutover was refused: fewer than ${GRADUATION.dailyReviews} daily reviews have completed in observe mode. The review stays in observe mode.`,
  'graduation-window-checks': `The purpose review cutover was refused: fewer than ${GRADUATION.windowChecks} window checks have completed in observe mode. The review stays in observe mode.`,
  'comparison-not-configured': 'The purpose review cutover was refused: this agent has a prototype review, but no folder of its verdicts is configured to compare against. The review stays in observe mode.',
  'comparison-too-few-pairs': `The purpose review cutover was refused: fewer than ${GRADUATION.minComparablePairs} of its verdicts have been compared with the prototype's. The review stays in observe mode.`,
  'comparison-below-threshold': `The purpose review cutover was refused: its verdicts agree with the prototype's less than ${Math.round(GRADUATION.agreementThreshold * 100)}% of the time. The review stays in observe mode until the disagreements are read and resolved.`,
};

/**
 * Carry out a planned cutover in order. The folder is rendered and checked before anything points at it; a render that
 * fails stops the cutover before the record or the config moves. A refusal raises one Chief of Staff note.
 */
export async function runCutover(i: CutoverInput, d: CutoverDeps): Promise<{ ok: boolean; reason: string; done: string[] }> {
  const plan = planCutover(i);
  if (!plan.ok) {
    if (plan.reason !== 'already-cut-over') d.cosNote(`purpose-cutover-${plan.reason}`, REFUSAL_TEXT[plan.reason]);
    return { ok: false, reason: plan.reason, done: [] };
  }
  const done: string[] = [];
  for (const s of plan.steps) {
    if (s.step === 'render-into-dispatch') {
      const r = await d.renderInto(s.dir, s.slotId);
      if (r.outcome !== 'published' && r.outcome !== 'already-published') {
        d.cosNote('purpose-cutover-render-failed', 'The purpose review cutover stopped: the dispatch folder could not be written. Nothing was moved; the review stays in observe mode.');
        return { ok: false, reason: `render-${r.outcome}`, done };
      }
      done.push('render-into-dispatch');
    } else if (s.step === 'write-cutover-record') {
      const r = d.write({ type: 'momentum-state', conversationKey: 'momentum:agent', keyParts: ['cutover', 'builtin', s.body.at], body: s.body });
      if (r.outcome !== 'emitted' && r.outcome !== 'accepted') return { ok: false, reason: `cutover-record-${r.outcome}`, done };
      done.push('write-cutover-record');
    } else {
      try { d.setConfig(s.path, s.value); } catch (e) {
        // A partial cutover is compensated, never left half-done: the dir goes back to what it was, the mode to observe,
        // and the replicated record (the authority every machine derives its mode from) back to `scripts`.
        try { d.setConfig('projectMomentum.purposeReview.dir', i.configuredDir); } catch { /* @silent-fallback-ok: the record below still returns every machine to observe; the note names the dir to fix */ }
        try { d.setConfig('projectMomentum.purposeReview.builtin.mode', 'observe'); } catch { /* @silent-fallback-ok: the mode is derived from the replicated record, which is reset below */ }
        if (done.includes('write-cutover-record')) d.write({ type: 'momentum-state', conversationKey: 'momentum:agent', keyParts: ['cutover', 'scripts', 'compensate', String(i.now)], body: { kind: 'cutover', mode: 'scripts', at: new Date(i.now + 1).toISOString(), lastDailySlot: plan.lastDailySlot } });
        d.cosNote('purpose-cutover-compensated', `The purpose review cutover stopped while changing its configuration (${String((e as Error)?.message ?? e).slice(0, 120)}). It was undone; the review stays in observe mode.`);
        return { ok: false, reason: 'config-write-failed-compensated', done };
      }
      done.push(`set:${s.path}`);
    }
  }
  return { ok: true, reason: 'cut-over', done };
}

/** A step of the rollback the owner session performs outside this repository (Echo's agent home). */
export interface ExternalRollbackStep { owner: 'Project Momentum (Echo agent home)'; step: string }

export interface RollbackPlan {
  record: { kind: 'cutover'; mode: 'scripts'; at: string; lastDailySlot: string | null };
  /** Point the reader back at the prototype folder (or unset it when there is none: S8 then reads no review, its safe default). */
  setDir: string | null;
  setMode: 'observe';
  external: ExternalRollbackStep[];
}

/**
 * The rollback after cutover (§Rollback): the cutover record back to `scripts`, the reader pointed back at the
 * prototype folder, the mode back to observe. Echo's jobs and scripts live in Echo's agent home, not this repository,
 * so they come back as named steps for the owner session: re-enable the three jobs, restore archived scripts, and
 * rebuild `next-steps.json` from the built-in's confirmed deliverable records before the jobs restart. Open briefs are
 * reconciled against their receipts before either side sends anything.
 */
export function planRollback(i: { entries: ReadonlyArray<MomentumUnionEntry>; prototypeDir: string | null; archived: boolean; now: number }): RollbackPlan {
  const external: ExternalRollbackStep[] = [
    { owner: 'Project Momentum (Echo agent home)', step: 'Reconcile open purpose-brief records against their receipts before either side sends anything.' },
    { owner: 'Project Momentum (Echo agent home)', step: 'Re-enable the project-alignment-daily, project-alignment-midday and project-alignment-regrounding jobs in .instar/jobs.json.' },
  ];
  if (i.archived) {
    external.push({ owner: 'Project Momentum (Echo agent home)', step: 'Restore the archived Project Alignment scripts from the archive folder.' });
    external.push({ owner: 'Project Momentum (Echo agent home)', step: 'Rebuild next-steps.json from the built-in\'s confirmed purpose-deliverable records before the jobs restart.' });
  }
  return { record: { kind: 'cutover', mode: 'scripts', at: new Date(i.now).toISOString(), lastDailySlot: lastCompletedDailySlot(i.entries) }, setDir: i.prototypeDir, setMode: 'observe', external };
}

/** Carry out the in-repo half of a rollback; returns the external steps for the owner session. */
export function runRollback(i: Parameters<typeof planRollback>[0], d: Pick<CutoverDeps, 'write' | 'setConfig'>): { external: ExternalRollbackStep[] } {
  const p = planRollback(i);
  d.write({ type: 'momentum-state', conversationKey: 'momentum:agent', keyParts: ['cutover', 'scripts', p.record.at], body: p.record });
  d.setConfig('projectMomentum.purposeReview.builtin.mode', p.setMode);
  d.setConfig('projectMomentum.purposeReview.dir', p.setDir);
  return { external: p.external };
}
