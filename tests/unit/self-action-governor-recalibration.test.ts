// safe-fs-allow: test file — tmpdir fixtures only.

/**
 * Tier-1 — SelfActionGovernor would-deny recalibration (CMT-2541).
 *
 * Live evidence (11-20 → 12-04, one machine): 244 of 399 governor decisions
 * were would-deny (61%) against a ≤1% bar. Classified from the raw rows, the
 * reap log and the persisted snapshot:
 *
 *   LEGITIMATE (must be admitted):
 *   - age-kill re-asks of a session the KEEP-guard holds, once per back-off
 *     (default 10 min → 6/h; up to 8/h seen across restarts) — the old
 *     per-session ceiling of 5 would-denied every one past the fifth.
 *   - every class after a restart: the rehydrated window count sat on top of
 *     the ring as a scalar that never aged while admissions kept arriving and
 *     compounded on each unclean restart (window counts near 1,000 on classes
 *     with zero admits).
 *   - observe self-feedback: a would-denied action was still charged to the
 *     window, so one over-ceiling moment kept every later action over it.
 *
 *   HARMFUL (must still be would-denied / bounded in enforce):
 *   - the every-tick age-kill re-ask flood (the 2026-06-05 17,503/day shape).
 *   - account-swap thrash (one swap every ~3 min for over an hour, seen live
 *     on 2026-11-20).
 *
 * Each class gets a realistic input on BOTH sides of its boundary.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  SelfActionGovernorCore,
  initSelfActionGovernor,
  resetSelfActionGovernorModuleForTest,
  type SelfActionGovernorDeps,
} from '../../src/monitoring/selfaction/governor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { resetAnchorForTest } from '../../src/monitoring/selfaction/anchor.js';
import { AGE_KILL_PER_SESSION_CEILING } from '../../src/monitoring/selfaction/policies.js';
import { FeatureEvidenceLog, setFeatureEvidenceLog } from '../../src/monitoring/FeatureEvidenceLog.js';
import type { Admission, DerivedTarget } from '../../src/monitoring/selfaction/types.js';
import { isOwnReport } from '../../src/messaging/ownReports.js';

const MIN = 60_000;
const HOUR = 60 * MIN;

let tmp: string;
let vnow: number;
let classesConfig: unknown;
let machineCount: number;

function deps(over: Partial<SelfActionGovernorDeps> = {}): SelfActionGovernorDeps {
  return {
    stateDir: tmp,
    readEmergencyDisable: () => false,
    readClassesConfig: () => classesConfig,
    registeredMachineCount: () => machineCount,
    emitAttention: () => {},
    now: () => vnow,
    ...over,
  };
}

function fresh(): SelfActionGovernorCore {
  resetSelfActionGovernorModuleForTest();
  resetAnchorForTest();
  return initSelfActionGovernor(deps());
}

/** Clean process bounce (the test reset always runs the graceful dispose flush). */
function bounce(gov: SelfActionGovernorCore | null): SelfActionGovernorCore {
  if (gov) gov.dispose();
  resetSelfActionGovernorModuleForTest();
  resetAnchorForTest();
  return initSelfActionGovernor(deps());
}

/** UNCLEAN process death: the next boot sees the snapshot as it was on disk
 *  before the death (the dispose flush the test reset performs is undone). */
function crash(): SelfActionGovernorCore {
  const f = path.join(tmp, 'state', 'self-action-governor.json');
  const before = fs.existsSync(f) ? fs.readFileSync(f) : null;
  resetSelfActionGovernorModuleForTest();
  resetAnchorForTest();
  if (before) fs.writeFileSync(f, before);
  return initSelfActionGovernor(deps());
}

const session = (id: string): DerivedTarget => ({ key: `session:${id}`, classId: 'session', keyIsVolatile: false });
const swap = (to: string, from: string): DerivedTarget => ({ key: `swap:${from}->${to}`, classId: 'account-swap', keyIsVolatile: false });
/** Every admission in this file must come from a live handle: an errored-open
 *  (dead duplicate handle, thrown admit) would pass as "not denied" silently. */
const wouldDeny = (a: Admission) => {
  expect(a.reason).not.toBe('errored-open');
  return a.outcome === 'allow' && a.reason === 'observe-would-deny';
};
const windowCount = (gov: SelfActionGovernorCore, id: string) =>
  gov.getPosture().classes.find((c) => c.controllerId === id)!.windowCount;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sag-recal-'));
  vnow = 7_000_000_000;
  classesConfig = undefined;
  machineCount = 1;
});

afterEach(() => {
  setFeatureEvidenceLog(null);
  resetSelfActionGovernorModuleForTest();
  resetAnchorForTest();
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/self-action-governor-recalibration.test.ts' });
});

describe('age-kill: kept-session re-asks (legitimate) vs the every-tick flood (harmful)', () => {
  it('LEGIT: three kept sessions re-asked every 10 min for 6 hours — zero would-denies', () => {
    const gov = fresh();
    const h = gov.for('age-kill-backoff');
    let denied = 0;
    for (let tick = 0; tick < 36; tick++) {
      for (const s of ['a', 'b', 'c']) if (wouldDeny(h.admitSync(session(s)))) denied++;
      vnow += 10 * MIN;
    }
    expect(denied).toBe(0);
  });

  it('LEGIT: the 8-per-hour cadence seen live (back-off reset by restarts) stays admitted across unclean restarts', () => {
    let gov = fresh();
    let h = gov.for('age-kill-backoff');
    let denied = 0;
    for (let i = 0; i < 48; i++) {
      // An unclean restart every ~22 min (three of every eight re-asks land on a fresh process).
      if (i > 0 && i % 3 === 0) {
        gov = crash();
        h = gov.for('age-kill-backoff');
      }
      const a = h.admitSync(session('kept'));
      expect(a.reason).not.toBe('errored-open');
      if (wouldDeny(a)) denied++;
      gov.flushSnapshot(false);
      vnow += 7.5 * MIN; // 8 an hour
    }
    expect(denied).toBe(0);
  });

  it('HARMFUL: a flood held for two hours is still bounded to the ceiling per window', () => {
    const gov = fresh();
    const h = gov.for('age-kill-backoff');
    let admitted = 0;
    for (let i = 0; i < 1440; i++) {
      if (!wouldDeny(h.admitSync(session('flood')))) admitted++;
      vnow += 5_000;
    }
    expect(admitted).toBeLessThanOrEqual(2 * AGE_KILL_PER_SESSION_CEILING);
  });

  it('HARMFUL: the every-5s re-ask flood for one session is would-denied for all but the ceiling', () => {
    const gov = fresh();
    const h = gov.for('age-kill-backoff');
    let denied = 0;
    const N = 720; // one hour of 5 s ticks — the 2026-06-05 shape
    for (let i = 0; i < N; i++) {
      if (wouldDeny(h.admitSync(session('flood')))) denied++;
      vnow += 5_000;
    }
    expect(N - denied).toBe(AGE_KILL_PER_SESSION_CEILING);
    expect(denied / N).toBeGreaterThan(0.95);
  });

  it('HARMFUL (enforce): the same flood is bounded to the ceiling and the rest queue', () => {
    classesConfig = { 'age-kill-backoff': { mode: 'enforce' } };
    const gov = fresh();
    const h = gov.for('age-kill-backoff');
    let allowed = 0;
    for (let i = 0; i < 720; i++) {
      const a = h.admitSync(session('flood'));
      if (a.outcome === 'allow') allowed++;
      else expect(a.reason).toBe('per-target-ceiling');
      vnow += 5_000;
    }
    expect(allowed).toBe(AGE_KILL_PER_SESSION_CEILING);
  });
});

describe('restart carry-over ages out with the window (the ratchet fix)', () => {
  it('a class with NO admits does not grow across 200 unclean restarts and empties after one window', () => {
    let gov = fresh();
    const fe = gov.for('feedback-execute');
    for (let i = 0; i < 4; i++) fe.admitSync(session(`i${i}`));
    expect(windowCount(gov, 'feedback-execute')).toBe(4);
    gov.flushSnapshot(false);
    for (let i = 0; i < 200; i++) {
      gov = crash();
      gov.flushSnapshot(false);
      vnow += 2 * MIN;
    }
    // 400 min elapsed inside a 24 h window: the four real admits plus at most
    // one pessimistic unit per unclean restart — never compounding growth.
    expect(windowCount(gov, 'feedback-execute')).toBeLessThanOrEqual(4 + 200);
    vnow += 25 * HOUR;
    gov = bounce(gov);
    gov.flushSnapshot(false);
    expect(windowCount(gov, 'feedback-execute')).toBeLessThanOrEqual(1);
  });

  it('an idle hour-window class rolls to empty one window after its last admit, even with no further admits', () => {
    let gov = fresh();
    const h = gov.for('age-kill-backoff');
    for (let i = 0; i < 10; i++) h.admitSync(session(`s${i}`));
    gov = bounce(gov);
    expect(windowCount(gov, 'age-kill-backoff')).toBe(10);
    vnow += HOUR + 6 * MIN;
    gov.flushSnapshot(true); // flush rolls an idle class's ring
    expect(windowCount(gov, 'age-kill-backoff')).toBe(0);
  });

  it('LEGACY snapshot (scalar windowTotal, no ring — the live 983 shape) binds at most one window, then ages out', () => {
    fs.mkdirSync(path.join(tmp, 'state'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, 'state', 'self-action-governor.json'),
      JSON.stringify({
        version: 1,
        flushedAtMs: vnow - MIN,
        cleanShutdown: true,
        classes: { 'proactive-swap-monitor': { windowTotal: 983, windowMs: 45 * MIN, perTarget: [], counters: { admits: 0, coalesces: 0, queues: 0, wouldDeny: 0, denies: 0, erroredOpens: 0 } } },
      }),
    );
    let gov = bounce(null);
    expect(windowCount(gov, 'proactive-swap-monitor')).toBe(983);
    vnow += 46 * MIN;
    gov.flushSnapshot(false);
    expect(windowCount(gov, 'proactive-swap-monitor')).toBe(0);
    gov = crash();
    // An unclean exit with prior evidence adds exactly its one pessimistic unit
    // (spec ADV7-2's non-zero floor) — no more, no less.
    expect(windowCount(gov, 'proactive-swap-monitor')).toBe(1);
    expect(wouldDeny(gov.for('proactive-swap-monitor').admitSync(swap('b', 'a')))).toBe(false);
  });

  it('the count floor still HOLDS across a restart mid-window (a bounce never refills the budget)', () => {
    classesConfig = { 'age-kill-backoff': { mode: 'enforce' } };
    let gov = fresh();
    const h = gov.for('age-kill-backoff');
    for (let i = 0; i < AGE_KILL_PER_SESSION_CEILING; i++) expect(h.admitSync(session('s1')).outcome).toBe('allow');
    gov = bounce(gov);
    vnow += 10 * MIN;
    const after = gov.for('age-kill-backoff').admitSync(session('s1'));
    expect(after.outcome).toBe('queue');
    expect(after.reason).toBe('per-target-ceiling');
  });
});

describe('clock moved backwards across a restart', () => {
  it('an unclean rehydrate with a flush time in the future never writes a negative count', () => {
    let gov = fresh();
    const h = gov.for('age-kill-backoff');
    for (let i = 0; i < 5; i++) h.admitSync(session(`s${i}`));
    gov.flushSnapshot(false);
    vnow -= 20 * MIN; // the wall clock stepped back
    gov = crash();
    expect(windowCount(gov, 'age-kill-backoff')).toBeGreaterThanOrEqual(5);
  });
});

describe('observe predicts enforce (shadow accounting)', () => {
  /** A mixed stream: a legit cadence with an embedded burst. */
  function stream(): Array<{ dt: number; t: DerivedTarget }> {
    const out: Array<{ dt: number; t: DerivedTarget }> = [];
    for (let i = 0; i < 30; i++) out.push({ dt: 4 * MIN, t: swap(i % 2 ? 'b' : 'c', 'a') });
    for (let i = 0; i < 25; i++) out.push({ dt: 3 * MIN, t: swap(i % 2 ? 'a' : 'b', i % 2 ? 'b' : 'a') });
    return out;
  }

  it('the observe would-deny sequence equals the enforce non-allow sequence for the same stream', () => {
    const run = (mode: 'observe' | 'enforce'): boolean[] => {
      classesConfig = { 'proactive-swap-monitor': { mode } };
      vnow = 7_000_000_000;
      // Each run gets its own state folder: no snapshot carries between them.
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), `sag-recal-${mode}-`));
      const gov = fresh();
      const h = gov.for('proactive-swap-monitor');
      return stream().map(({ dt, t }) => {
        vnow += dt;
        const a = h.admitSync(t);
        return mode === 'observe' ? wouldDeny(a) : a.outcome !== 'allow';
      });
    };
    expect(run('observe')).toEqual(run('enforce'));
  });

  it('a would-denied action is NOT charged to the window', () => {
    const gov = fresh();
    const h = gov.for('age-kill-backoff');
    for (let i = 0; i <= AGE_KILL_PER_SESSION_CEILING + 5; i++) h.admitSync(session('s1'));
    expect(windowCount(gov, 'age-kill-backoff')).toBe(AGE_KILL_PER_SESSION_CEILING);
    const row = gov.getPosture().classes.find((c) => c.controllerId === 'age-kill-backoff')!;
    expect(row.counters.wouldDeny).toBe(6);
    expect(row.counters.admits).toBe(AGE_KILL_PER_SESSION_CEILING + 6); // observe still lets every one run
  });
});

describe('a DEMOTED enforcing class keeps charging what actually ran', () => {
  it('actions past the ceiling while demoted stay in the window, so re-promotion does not admit a fresh burst', () => {
    classesConfig = { 'proactive-swap-monitor': { mode: 'enforce' } };
    const gov = fresh();
    machineCount = 2; // a second machine enrolls → pool gate demotes
    gov.runSlowTickForTest();
    expect(gov.getClassMode('proactive-swap-monitor')).toBe('demoted');
    const h = gov.for('proactive-swap-monitor');
    for (let i = 0; i < 20; i++) {
      h.admitSync(swap(`t${i}`, 'a'));
      vnow += MIN;
    }
    expect(windowCount(gov, 'proactive-swap-monitor')).toBe(20); // every run action charged
    machineCount = 1; // de-enrollment → re-promote
    gov.runSlowTickForTest();
    expect(gov.getClassMode('proactive-swap-monitor')).toBe('enforce');
    expect(h.admitSync(swap('fresh', 'a')).outcome).not.toBe('allow');
  });
});

describe('account swaps: normal pacing (legitimate) vs thrash (harmful)', () => {
  it('LEGIT: a swap every ~2 hours for two days — zero would-denies', () => {
    const gov = fresh();
    const h = gov.for('proactive-swap-monitor');
    let denied = 0;
    for (let i = 0; i < 24; i++) {
      if (wouldDeny(h.admitSync(swap(i % 2 ? 'a' : 'b', i % 2 ? 'b' : 'a')))) denied++;
      vnow += 2 * HOUR;
    }
    expect(denied).toBe(0);
  });

  it('HARMFUL: one swap every 3 minutes for 3 hours (the 2026-11-20 thrash pace) is would-denied ~half the time', () => {
    const gov = fresh();
    const h = gov.for('proactive-swap-monitor');
    let denied = 0;
    const N = 60; // 20 an hour against a ceiling of 8 per 45 min (~10.7 an hour)
    for (let i = 0; i < N; i++) {
      if (wouldDeny(h.admitSync(swap(i % 2 ? 'a' : 'b', i % 2 ? 'b' : 'a')))) denied++;
      vnow += 3 * MIN;
    }
    expect(denied / N).toBeGreaterThanOrEqual(0.35);
    // After the thrash window clears, 3 hours at a legitimate pace (one swap
    // every 30 min) is never flagged.
    vnow += 50 * MIN;
    let legitDenied = 0;
    for (let i = 0; i < 6; i++) {
      if (wouldDeny(h.admitSync(swap(i % 2 ? 'a' : 'b', i % 2 ? 'b' : 'a')))) legitDenied++;
      vnow += 30 * MIN;
    }
    expect(legitDenied).toBe(0);
  });
});

describe('evidence rows name the deciding layer', () => {
  it('a held row carries context.subMechanism; a fired row carries none', () => {
    const log = new FeatureEvidenceLog({ projectDir: tmp, machine: 'm_test', instarVersion: '0.0.0-test' });
    setFeatureEvidenceLog(log);
    const gov = fresh();
    const h = gov.for('age-kill-backoff');
    for (let i = 0; i <= AGE_KILL_PER_SESSION_CEILING; i++) h.admitSync(session('s1'));
    const rows = fs
      .readFileSync(log.filePath, 'utf-8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as { kind: string; featureId: string; context?: Record<string, unknown> })
      .filter((r) => r.featureId === 'intelligence.selfActionGovernor');
    const held = rows.find((r) => r.kind === 'held');
    const fired = rows.find((r) => r.kind === 'fired');
    expect(held?.context?.subMechanism).toBe('per-target-ceiling');
    expect(fired?.context?.subMechanism).toBeUndefined();
  });
});

describe('observation notices across restarts', () => {
  const day = 24 * HOUR;
  const id = 'age-kill-backoff';
  let notices: string[];
  let ids: string[];
  let unfolded: string[];

  function boot() {
    resetSelfActionGovernorModuleForTest();
    resetAnchorForTest();
    return initSelfActionGovernor(deps({
      emitAttention: item => {
        if (!item.id.includes(':limbo:')) return;
        notices.push(item.title);
        ids.push(item.id);
        const text = `${item.title}\n${item.body.slice(0, 160)}`;
        if (!isOwnReport({ category: 'attention-item', sourceContext: 'self-action-governor', text })) unfolded.push(text);
      },
    }));
  }

  beforeEach(() => { notices = []; ids = []; unfolded = []; });
  // The feed knows these notices by their words: new words must be entered in ownReports.ts too.
  afterEach(() => expect(unfolded).toEqual([]));

  function burst(gov: SelfActionGovernorCore, count: number) {
    const handle = gov.for(id);
    for (let i = 0; i < count; i++) expect(handle.admitSync(session('busy')).outcome).toBe('allow');
  }

  it('ignores undated totals after a restart', () => {
    fs.mkdirSync(path.join(tmp, 'state'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'state', 'self-action-governor.json'), JSON.stringify({
      flushedAtMs: vnow, cleanShutdown: true,
      classes: { [id]: { counters: { admits: 120, wouldDeny: 90 } } },
    }));
    boot().runSlowTickForTest();
    expect(notices).toEqual([]);
  });

  it('drops a week-old flood even when the snapshot was just refreshed', () => {
    const gov = boot();
    burst(gov, 120);
    vnow += 7 * day;
    boot().runSlowTickForTest();
    expect(notices).toEqual([]);
  });

  it('combines sixty requests on each side of downtime longer than the admission window', () => {
    let gov = boot();
    burst(gov, 60);
    gov.runSlowTickForTest();
    expect(notices).toEqual([]);
    gov.dispose();
    vnow += 6 * day;
    gov = boot();
    burst(gov, 60);
    gov.runSlowTickForTest();
    expect(notices).toEqual(['Request flood detected']);
  });

  it('does not repeat a continuing flood at the second restart', () => {
    let gov = boot();
    burst(gov, 60);
    gov = boot();
    burst(gov, 60);
    gov.runSlowTickForTest();
    expect(notices).toHaveLength(1);
    boot().runSlowTickForTest();
    expect(notices).toHaveLength(1);
  });

  it('reports a new flood once after the first one expires', () => {
    const gov = boot();
    const handle = gov.for(id);
    for (let episode = 0; episode < 2; episode++) {
      for (let i = 0; i < 120; i++) handle.admitSync(session('busy'));
      gov.runSlowTickForTest();
      gov.runSlowTickForTest();
      expect(notices).toHaveLength(episode + 1);
      vnow += 7 * day;
      gov.runSlowTickForTest();
      expect(notices).toHaveLength(episode + 1);
    }
    // One entry for the same state: a later flood reopens it or counts up, and never makes a second one.
    expect(ids).toEqual(Array(2).fill('agent:self-action-governor:limbo:flood:' + id));
  });

  it('reports promotion once after thirty qualifying days spanning a restart', () => {
    let gov = boot();
    function qualifyingDay() {
      const handle = gov.for(id);
      for (let batch = 0; batch < 2; batch++) {
        if (batch) vnow += 2 * HOUR;
        for (let i = 0; i < 50; i++) expect(wouldDeny(handle.admitSync(session(String(i))))).toBe(false);
      }
      gov.runSlowTickForTest();
    }
    qualifyingDay();
    const start = vnow;
    gov.dispose();
    vnow = start + 15 * day;
    gov = boot();
    qualifyingDay();
    vnow = start + 30 * day - 1;
    gov.runSlowTickForTest();
    expect(notices).toEqual([]);
    vnow++;
    gov.runSlowTickForTest();
    expect(notices).toEqual(['Observed actions are ready for promotion']);
    boot().runSlowTickForTest();
    expect(notices).toHaveLength(1);
  });
});
