/**
 * Tier-1 tests for floor gating on GitHub's real settings (spec
 * local-verify-merge-authority.md §4 "The floor follows what GitHub actually
 * enforces", §3 floor selection, Rollback: the mirror stays on when unreadable).
 */

import { describe, expect, it } from 'vitest';
import { FLOOR_LAST_GOOD_MAX_MS, FLOOR_READ_BUDGET_MS, FloorGate, evaluateFloorSettings, floorReadErrorText, floorSettingsState, markFloorReadTransient, type FloorGateSeams } from '../../../src/localVerify/floorGate.js';

const REPO = 'JKHeadley/instar';

const rulesWith = (checks: Array<{ context: string; integration_id?: number }>, strict = false) => [
  { type: 'pull_request', parameters: { required_approving_review_count: 0 } },
  { type: 'required_status_checks', parameters: { required_status_checks: checks, strict_required_status_checks_policy: strict } },
];
const branchWith = (contexts: string[]) => ({ name: 'main', protected: true, protection: { enabled: true, required_status_checks: { contexts, checks: contexts.map((c) => ({ context: c })) } } });
const LV = { context: 'instar/local-verify' };

describe('evaluateFloorSettings / floorSettingsState', () => {
  it('effective only when edit A (ruleset requires the check, no integration_id, strict off) AND edit B (no classic contexts) AND bypass never', () => {
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([LV]), branchWith([]), 'never'), 'local')).toBe('effective');
  });

  it('edit A missing ⇒ awaiting-edit-a (even if B is done)', () => {
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([]), branchWith([]), 'never'), 'local')).toBe('awaiting-edit-a');
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([{ ...LV, integration_id: 15368 }]), branchWith([]), 'never'), 'local')).toBe('awaiting-edit-a');
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([LV], true), branchWith([]), 'never'), 'local')).toBe('awaiting-edit-a');
  });

  it('edit A done, classic contexts still required ⇒ awaiting-edit-b', () => {
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([LV]), branchWith(['Build']), 'never'), 'local')).toBe('awaiting-edit-b');
  });

  it('bypass other than never ⇒ not effective', () => {
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([LV]), branchWith([]), 'always'), 'local')).toBe('bypass-not-never');
  });

  it('any unreadable endpoint ⇒ settings-unreadable; config floor actions ⇒ config-actions', () => {
    expect(floorSettingsState(evaluateFloorSettings(null, branchWith([]), 'never'), 'local')).toBe('settings-unreadable');
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([LV]), null, 'never'), 'local')).toBe('settings-unreadable');
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([LV]), branchWith([]), null), 'local')).toBe('settings-unreadable');
    expect(floorSettingsState(evaluateFloorSettings(rulesWith([LV]), branchWith([]), 'never'), 'actions')).toBe('config-actions');
  });

  it('no protection block = no classic contexts; neither requiring any check is flagged', () => {
    const s = evaluateFloorSettings([{ type: 'pull_request', parameters: {} }], { name: 'main', protected: false }, 'never');
    expect(s.classicContexts).toEqual([]);
    expect(s.noRequiredChecksAnywhere).toBe(true);
    expect(evaluateFloorSettings(rulesWith([LV]), branchWith([]), 'never').noRequiredChecksAnywhere).toBe(false);
  });
});

function gate(opts: { rules?: unknown; branch?: unknown; bypass?: string | null; floor?: 'local' | 'actions'; watcherRepo?: string }) {
  const signals: string[] = [];
  const st = { ...opts };
  const seams: FloorGateSeams = {
    readRulesBranches: async () => ('rules' in st ? st.rules : rulesWith([LV])) as unknown,
    readBranch: async () => ('branch' in st ? st.branch : branchWith([])) as unknown,
    readRulesetBypass: async () => ('bypass' in st ? st.bypass! : 'never'),
    now: () => 0,
    signal: (k) => { signals.push(k); },
    audit: () => {},
  };
  const g = new FloorGate({ repo: REPO, configFloor: () => st.floor ?? 'local', watcherRepo: () => st.watcherRepo ?? REPO }, seams);
  return { g, st, signals };
}

describe('FloorGate', () => {
  it('floorFor: local only when configured local, same repo as the watcher, eligible, and settings effective', async () => {
    const { g, st } = gate({});
    await g.refresh();
    expect(g.floorFor({ repo: REPO, eligible: true })).toBe('local');
    expect(g.floorFor({ repo: REPO, eligible: false })).toBe('actions');
    expect(g.floorFor({ repo: 'other/repo', eligible: true })).toBe('actions');
    st.watcherRepo = 'other/repo';
    expect(g.floorFor({ repo: REPO, eligible: true })).toBe('actions');
    st.watcherRepo = REPO;
    st.floor = 'actions';
    expect(g.floorFor({ repo: REPO, eligible: true })).toBe('actions');
  });

  it('before any read, and on unreadable settings, a configured-local eligible PR stays on the local floor WITH a named hold; the check counts as required', async () => {
    const { g } = gate({ rules: null });
    expect(g.floorFor({ repo: REPO, eligible: true })).toBe('local');
    expect(g.localHold()).toBe('settings-unreadable');
    expect(g.checkRequired()).toBe(true);
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.checkRequired()).toBe(true);
    expect(g.floorFor({ repo: REPO, eligible: true })).toBe('local');
    expect(g.localHold()).toBe('settings-unreadable');
    // An ineligible PR, or a configured-actions install, is the mirror's — no hold.
    expect(g.floorFor({ repo: REPO, eligible: false })).toBe('actions');
  });

  it('2026-10-25 incident shape: rules + branch readable, ONLY the ruleset-bypass read failed ⇒ settings-unreadable, settingsReadable() still true, and the floor must NOT become actions', async () => {
    const { g } = gate({ bypass: null });
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.settingsReadable()).toBe(true); // the reconciler's early-return guard does not fire here
    expect(g.floorFor({ repo: REPO, eligible: true })).toBe('local');
    expect(g.localHold()).toBe('settings-unreadable');
  });

  it('localHold names every non-effective state and is null when effective or configured actions', async () => {
    const a = gate({ rules: rulesWith([]) }); await a.g.refresh();
    expect(a.g.localHold()).toBe('awaiting-edit-a');
    const b = gate({ branch: branchWith(['Build']) }); await b.g.refresh();
    expect(b.g.localHold()).toBe('awaiting-edit-b');
    const c = gate({ bypass: 'always' }); await c.g.refresh();
    expect(c.g.localHold()).toBe('bypass-not-never');
    const ok = gate({}); await ok.g.refresh();
    expect(ok.g.localHold()).toBeNull();
    const actions = gate({ floor: 'actions', bypass: null }); await actions.g.refresh();
    expect(actions.g.localHold()).toBeNull();
    expect(actions.g.configuredLocal()).toBe(false);
    expect(actions.g.floorFor({ repo: REPO, eligible: true })).toBe('actions');
  });

  it('a readable ruleset without the check ⇒ not required', async () => {
    const { g } = gate({ rules: rulesWith([]) });
    await g.refresh();
    expect(g.checkRequired()).toBe(false);
  });

  it('neither endpoint requiring any status check ⇒ ONE HIGH signal (deduped across passes)', async () => {
    const { g, signals } = gate({ rules: [], branch: { name: 'main', protected: false } });
    await g.refresh();
    await g.refresh();
    expect(signals).toEqual(['local-verify:no-required-checks']);
  });

  it('bypass not never under the local floor ⇒ one signal', async () => {
    const { g, signals } = gate({ bypass: 'pull_requests_only' });
    await g.refresh();
    await g.refresh();
    expect(signals).toEqual(['local-verify:bypass-not-never']);
    expect(g.state()).toBe('bypass-not-never');
  });

  it('exposes the ruleset and classic contexts for the mirror union', async () => {
    const { g } = gate({ rules: rulesWith([LV, { context: 'Build' }]), branch: branchWith(['Unit Tests (shard 1/4)']) });
    await g.refresh();
    expect(g.contexts()).toEqual({ protectionContexts: ['Unit Tests (shard 1/4)'], rulesetContexts: ['instar/local-verify', 'Build'] });
  });

  it('/branches/main protected:true without a protection block is unreadable (not "classic requires nothing")', async () => {
    expect(evaluateFloorSettings(rulesWith([LV]), { name: 'main', protected: true }, 'never').classicContexts).toBeNull();
    expect(evaluateFloorSettings(rulesWith([LV]), { name: 'main' }, 'never').classicContexts).toBeNull();
    expect(evaluateFloorSettings(rulesWith([LV]), { name: 'main', protected: false }, 'never').classicContexts).toEqual([]);
    const { g } = gate({ branch: { name: 'main', protected: true } });
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.floorFor({ repo: REPO, eligible: true })).toBe('local');
    expect(g.localHold()).toBe('settings-unreadable');
    expect(g.settingsReadable()).toBe(false);
  });

  it('classic protection requiring instar/local-verify counts as "check required" for the mirror', async () => {
    const { g } = gate({ rules: rulesWith([]), branch: branchWith(['instar/local-verify']) });
    await g.refresh();
    expect(g.checkRequired()).toBe(true);
    expect(g.checkRequiredKnown()).toBe(true);
  });
});

describe('FloorGate — a settings-unreadable hold says why (2026-12-11, Studio hold 09:02-09:03 PT)', () => {
  function failing(opts: { rules?: Error | null; branch?: Error | null; bypass?: Error | null }) {
    const audits: Array<Record<string, unknown>> = [];
    const st = { ...opts };
    const seams: FloorGateSeams = {
      readRulesBranches: async () => { if (st.rules) throw st.rules; return rulesWith([LV]) as unknown; },
      readBranch: async () => { if (st.branch) throw st.branch; return branchWith([]) as unknown; },
      readRulesetBypass: async () => { if (st.bypass) throw st.bypass; return 'never'; },
      now: () => 0,
      signal: () => {},
      audit: (row) => { audits.push(row as Record<string, unknown>); },
    };
    const g = new FloorGate({ repo: REPO, configFloor: () => 'local', watcherRepo: () => REPO }, seams);
    return { g, st, audits };
  }

  it('all three reads failing: the floor-settings row and the summary name each read and its reason', async () => {
    const { g, audits } = failing({ rules: new Error('net/http: TLS handshake timeout'), branch: new Error('unexpected EOF\nmore detail'), bypass: new Error('HTTP 502') });
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    const row = audits.find((a) => a.event === 'floor-settings');
    expect(row?.readErrors).toEqual({ rules: 'net/http: TLS handshake timeout', branch: 'unexpected EOF', bypass: 'HTTP 502' });
    expect(g.readErrorSummary()).toBe('GitHub settings read failed (branch rules: net/http: TLS handshake timeout; branch protection: unexpected EOF; ruleset bypass: HTTP 502)');
    expect(g.status().readErrors).toEqual({ rules: 'net/http: TLS handshake timeout', branch: 'unexpected EOF', bypass: 'HTTP 502' });
  });

  it('records when the settings read works again after failing (record only; null until a failure ends)', async () => {
    const { g, st } = failing({ bypass: new Error('HTTP 504') });
    expect(g.settingsReadableAgainAt()).toBeNull();
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.settingsReadableAgainAt()).toBeNull();
    delete st.bypass;
    await g.refresh();
    expect(g.state()).not.toBe('settings-unreadable');
    expect(g.settingsReadableAgainAt()).toBe(0); // the seam clock reads 0
  });

  it('only the bypass read failing names only that read', async () => {
    const { g } = failing({ bypass: new Error('HTTP 504') });
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.status().readErrors).toEqual({ bypass: 'HTTP 504' });
    expect(g.readErrorSummary()).toBe('GitHub settings read failed (ruleset bypass: HTTP 504)');
  });

  it('a later clean read clears the reasons; a clean read carries no readErrors in its row', async () => {
    const { g, st, audits } = failing({ rules: new Error('HTTP 500') });
    await g.refresh();
    expect(g.readErrorSummary()).not.toBeNull();
    st.rules = null;
    await g.refresh();
    expect(g.state()).toBe('effective');
    expect(g.readErrorSummary()).toBeNull();
    expect(g.status().readErrors).toEqual({});
    const effectiveRow = audits.filter((a) => a.event === 'floor-settings').at(-1);
    expect(effectiveRow?.state).toBe('effective');
    expect(effectiveRow).not.toHaveProperty('readErrors');
  });

  it('floorReadErrorText keeps one short line', () => {
    expect(floorReadErrorText(new Error('first\nsecond'))).toBe('first');
    expect(floorReadErrorText('plain')).toBe('plain');
    expect(floorReadErrorText(42)).toBe('unknown error');
    expect(floorReadErrorText(new Error('x'.repeat(300)))).toHaveLength(200);
  });
});

describe('FloorGate: one re-read of a settings read that failed on transport (18 Dec: 28 holds, median 91 s)', () => {
  const transientErr = (msg = 'net/http: TLS handshake timeout') => { const e = new Error(msg); markFloorReadTransient(e); return e; };
  /** A step is a value, an Error to throw, or a function run at call time (it may move the clock or wait). */
  type Step = unknown;
  function seq(opts: { rules?: Step[]; branch?: Step[]; bypass?: Step[]; oversleepMs?: number }) {
    const calls = { rules: [] as Array<number | undefined>, branch: [] as Array<number | undefined>, bypass: [] as Array<number | undefined> };
    const audits: Array<Record<string, unknown>> = [];
    const during: Array<{ readable: boolean; state: string }> = [];
    const clock = { t: 0 };
    const answer = (k: 'rules' | 'branch' | 'bypass', dflt: unknown) => async (ms?: number) => {
      calls[k].push(ms);
      const list = opts[k] ?? [];
      let v = list.length > 0 ? list.shift() : dflt;
      if (typeof v === 'function') v = await (v as () => unknown)();
      if (v instanceof Error) throw v;
      return v as never;
    };
    let g!: FloorGate;
    const seams: FloorGateSeams = {
      readRulesBranches: answer('rules', rulesWith([LV])),
      readBranch: answer('branch', branchWith([])),
      readRulesetBypass: answer('bypass', 'never'),
      now: () => clock.t,
      sleep: async (ms) => { during.push({ readable: g.settingsReadable(), state: g.state() }); clock.t += ms + (opts.oversleepMs ?? 0); },
      random: () => 0.5, // pause 600 ms
      audit: (row) => { audits.push(row); },
    };
    g = new FloorGate({ repo: REPO, configFloor: () => 'local', watcherRepo: () => REPO }, seams);
    return { g, calls, audits, during, clock };
  }

  it('one read times out once: it is read again inside what is left of the budget, the other two are not, and the floor is effective', async () => {
    const { g, calls, audits } = seq({ rules: [transientErr()] });
    await g.refresh();
    expect(g.state()).toBe('effective');
    expect(g.status().readErrors).toEqual({});
    expect(calls.rules).toEqual([undefined, FLOOR_READ_BUDGET_MS - 600]);
    expect(calls.branch).toEqual([undefined]);
    expect(calls.bypass).toEqual([undefined]);
    expect(audits.find((a) => a.event === 'floor-settings-reread')).toMatchObject({ reads: ['rules'], recovered: ['rules'], pauseMs: 600 });
  });

  it('all three time out once (13:32 shape): all three are read again together and the floor is effective', async () => {
    const { g, calls, audits } = seq({ rules: [transientErr()], branch: [transientErr('unexpected EOF')], bypass: [transientErr()] });
    await g.refresh();
    expect(g.state()).toBe('effective');
    expect([calls.rules.length, calls.branch.length, calls.bypass.length]).toEqual([2, 2, 2]);
    expect(audits.find((a) => a.event === 'floor-settings-reread')).toMatchObject({ reads: ['rules', 'branch', 'bypass'], recovered: ['rules', 'branch', 'bypass'] });
  });

  it('a loss that persists is read exactly once more, then held as before with the reason', async () => {
    const { g, calls, audits } = seq({ bypass: [transientErr(), transientErr()] });
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.status().readErrors).toEqual({ bypass: 'net/http: TLS handshake timeout' });
    expect(calls.bypass).toHaveLength(2);
    expect(audits.find((a) => a.event === 'floor-settings-reread')).toMatchObject({ reads: ['bypass'], recovered: [] });
  });

  it('a real policy change is never masked: an HTTP or malformed failure is read once only, and a re-read that shows a changed setting is taken as read', async () => {
    const http = seq({ rules: [new Error('HTTP 403')], branch: [new Error('unparseable response')] });
    await http.g.refresh();
    expect(http.g.state()).toBe('settings-unreadable');
    expect([http.calls.rules.length, http.calls.branch.length]).toEqual([1, 1]);
    expect(http.audits.some((a) => a.event === 'floor-settings-reread')).toBe(false);
    const changed = seq({ rules: [transientErr(), rulesWith([])] });
    await changed.g.refresh();
    expect(changed.g.state()).toBe('awaiting-edit-a');
  });

  it('the hold starts at the FIRST failed read: after an earlier green, a sibling still pending sees no vouched settings', async () => {
    let releaseBranch!: () => void;
    const branchGate = new Promise<void>((r) => { releaseBranch = r; });
    const s = seq({
      rules: [rulesWith([LV]), transientErr(), rulesWith([LV])], // refresh 1 ok; refresh 2 fails at once, then the re-read
      branch: [branchWith([]), async () => { await branchGate; return branchWith([]); }], // refresh 2: still pending
    });
    await s.g.refresh();
    expect(s.g.state()).toBe('effective');
    const pending = s.g.refresh();
    await new Promise((r) => setTimeout(r, 0)); // the rules failure is handled; branch is still waiting
    const whileSiblingPending = { readable: s.g.settingsReadable(), state: s.g.state() };
    releaseBranch();
    await pending;
    expect(whileSiblingPending).toEqual({ readable: false, state: 'settings-unreadable' });
    expect(s.during).toEqual([{ readable: false, state: 'settings-unreadable' }]);
    expect(s.g.state()).toBe('effective');
    expect(s.g.settingsReadable()).toBe(true);
  });

  it('no re-read once the original 30 s budget is spent: held as today, and the skip is recorded', async () => {
    const s = seq({ rules: [async () => { s.clock.t = 28_000; return transientErr(); }] });
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(s.calls.rules).toEqual([undefined]);
    expect(s.audits.find((a) => a.event === 'floor-settings-reread-skipped')).toMatchObject({ reads: ['rules'] });
  });

  it('an overslept pause is measured: under 2 s left after the ACTUAL pause means no re-read', async () => {
    const s = seq({ rules: [async () => { s.clock.t = 26_000; return transientErr(); }], oversleepMs: 2_000 });
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(s.calls.rules).toEqual([undefined]);
    expect(s.audits.find((a) => a.event === 'floor-settings-reread-skipped')).toMatchObject({ reads: ['rules'], budgetLeftMs: 30_000 - 26_000 - 2_600 });
  });

  it('a re-read that answers after the budget is not taken: held, with the reason', async () => {
    const s = seq({ rules: [transientErr(), async () => { s.clock.t = 31_000; return rulesWith([LV]); }] });
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(s.g.status().readErrors).toEqual({ rules: 'answered after the 30 s settings read budget' });
    expect(s.audits.find((a) => a.event === 'floor-settings-reread')).toMatchObject({ reads: ['rules'], late: true, recovered: [] });
  });

  it('each re-read is timed on its own: one answered in time is taken although a sibling was late (18:00:59 PT shape)', async () => {
    const s = seq({
      rules: [transientErr(), rulesWith([LV])],
      branch: [transientErr(), async () => { await new Promise((r) => setTimeout(r, 0)); s.clock.t = 31_000; return branchWith([]); }],
    });
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable'); // branch is still missing and there is no earlier good read
    expect(s.g.status().readErrors).toEqual({ branch: 'answered after the 30 s settings read budget' });
    expect(s.audits.find((a) => a.event === 'floor-settings-reread')).toMatchObject({ reads: ['rules', 'branch'], late: true, lateReads: ['branch'], recovered: ['rules'] });
  });
});

describe('FloorGate: the last good read covers a read lost to a slow line (Chief 312dc4da; 33 spells of 68-202 s on 18 Dec)', () => {
  const transientErr = (msg = 'net/http: TLS handshake timeout') => { const e = new Error(msg); markFloorReadTransient(e); return e; };
  function gate(opts: { rules?: unknown[]; branch?: unknown[]; bypass?: unknown[] }) {
    const audits: Array<Record<string, unknown>> = [];
    const clock = { t: 0 };
    const answer = (k: 'rules' | 'branch' | 'bypass', dflt: unknown) => async () => {
      const list = opts[k] ?? [];
      let v = list.length > 0 ? list.shift() : dflt;
      if (typeof v === 'function') v = await (v as () => unknown)(); // a step may move the clock (a late answer)
      if (v instanceof Error) throw v;
      return v as never;
    };
    const seams: FloorGateSeams = {
      readRulesBranches: answer('rules', rulesWith([LV])),
      readBranch: answer('branch', branchWith([])),
      readRulesetBypass: answer('bypass', 'never'),
      now: () => clock.t,
      sleep: async (ms) => { clock.t += ms; },
      random: () => 0.5,
      audit: (row) => { audits.push(row); },
    };
    const g = new FloorGate({ repo: REPO, configFloor: () => 'local', watcherRepo: () => REPO }, seams);
    return { g, audits, clock };
  }
  const lastGood = (a: Array<Record<string, unknown>>) => a.filter((r) => r.event === 'floor-settings-last-good');

  it('a read lost to the slow line (and its re-read) uses the last effective read of a minute ago: effective, and the use is logged', async () => {
    const s = gate({ bypass: ['never', transientErr(), transientErr()] });
    await s.g.refresh();
    s.clock.t = 60_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('effective');
    expect(s.g.settingsReadable()).toBe(true);
    expect(lastGood(s.audits)).toEqual([expect.objectContaining({ reads: ['bypass'], ageMs: 60_600, readErrors: { bypass: 'net/http: TLS handshake timeout' } })]);
  });

  it('an earlier good read older than 5 minutes is not used: held as before', async () => {
    const s = gate({ rules: [rulesWith([LV]), transientErr(), transientErr()] });
    await s.g.refresh();
    s.clock.t = FLOOR_LAST_GOOD_MAX_MS;
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(lastGood(s.audits)).toEqual([]);
  });

  it('an HTTP or malformed failure never uses the last good read: a refusal or a changed policy still holds', async () => {
    const http = gate({ rules: [rulesWith([LV]), new Error('HTTP 403')] });
    await http.g.refresh();
    http.clock.t = 30_000;
    await http.g.refresh();
    expect(http.g.state()).toBe('settings-unreadable');
    expect(lastGood(http.audits)).toEqual([]);
    const mixed = gate({ rules: [rulesWith([LV]), new Error('HTTP 404')], bypass: ['never', transientErr(), transientErr()] });
    await mixed.g.refresh();
    mixed.clock.t = 30_000;
    await mixed.g.refresh();
    expect(mixed.g.state()).toBe('settings-unreadable'); // one slow read does not carry a refused one
    expect(lastGood(mixed.audits)).toEqual([]);
  });

  it('a reuse never extends the age: the next slow spell past 5 minutes from the last FRESH read holds', async () => {
    const s = gate({ branch: [branchWith([]), transientErr(), transientErr(), transientErr(), transientErr()] });
    await s.g.refresh();
    s.clock.t = 200_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('effective');
    s.clock.t = 400_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(lastGood(s.audits)).toHaveLength(1);
  });

  it('the next fresh read replaces the last good one, and a difference from it is logged', async () => {
    const changed = rulesWith([LV, { context: 'ci/other' }]);
    const s = gate({ rules: [rulesWith([LV]), transientErr(), transientErr(), changed] });
    await s.g.refresh();
    s.clock.t = 60_000;
    await s.g.refresh();
    s.clock.t = 120_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('effective');
    expect(s.audits.filter((a) => a.event === 'floor-settings-last-good-differed')).toEqual([expect.objectContaining({ reads: ['rules'], ageMs: 120_000 })]);
  });

  it('a LATE HTTP error is never turned into a slow-line loss: held, with no fallback (Scaling 04af6063 case 1)', async () => {
    const s = gate({ rules: [rulesWith([LV]), transientErr(), () => { s.clock.t = 60_000 + 31_000; return new Error('HTTP 403'); }] });
    await s.g.refresh();
    s.clock.t = 60_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(lastGood(s.audits)).toEqual([]);
  });

  it('a LATE answer that shows a changed policy discards the last good read: held, never the opposite cached value', async () => {
    const s = gate({ rules: [rulesWith([LV]), transientErr(), () => { s.clock.t = 60_000 + 31_000; return rulesWith([]); }] });
    await s.g.refresh();
    s.clock.t = 60_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(lastGood(s.audits)).toEqual([]);
    expect(s.audits.filter((a) => a.event === 'floor-settings-last-good-differed')).toEqual([expect.objectContaining({ reads: ['rules'] })]);
  });

  it('effective A, a reuse, then a fresh changed policy B: a later slow-line loss within 5 min never restores A (Scaling case 2)', async () => {
    const s = gate({ rules: [rulesWith([LV]), transientErr(), transientErr(), rulesWith([]), transientErr(), transientErr()] });
    await s.g.refresh(); // A, effective
    s.clock.t = 30_000;
    await s.g.refresh(); // reuse of A
    expect(s.g.state()).toBe('effective');
    s.clock.t = 60_000;
    await s.g.refresh(); // fresh B: awaiting-edit-a
    expect(s.g.state()).toBe('awaiting-edit-a');
    s.clock.t = 90_000;
    await s.g.refresh(); // loss: nothing to fall back on
    expect(s.g.state()).toBe('settings-unreadable');
    expect(lastGood(s.audits)).toHaveLength(1);
  });

  it('a fresh sibling that differs from the last good read discards it: the slow read is not filled from it', async () => {
    const s = gate({ rules: [rulesWith([LV]), rulesWith([LV, { context: 'ci/other' }])], bypass: ['never', transientErr(), transientErr()] });
    await s.g.refresh();
    s.clock.t = 60_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(lastGood(s.audits)).toEqual([]);
    expect(s.audits.filter((a) => a.event === 'floor-settings-last-good-differed')).toEqual([expect.objectContaining({ reads: ['rules'] })]);
  });

  it('the 5 min limit bounds the reuse in USE: past it the floor holds until a fresh read, even with no refresh', async () => {
    const s = gate({ bypass: ['never', transientErr(), transientErr()] });
    await s.g.refresh();
    s.clock.t = 299_000;
    await s.g.refresh();
    expect(s.g.state()).toBe('effective');
    expect(s.g.settingsReadable()).toBe(true);
    s.clock.t = FLOOR_LAST_GOOD_MAX_MS + 1;
    expect(s.g.state()).toBe('settings-unreadable');
    expect(s.g.settingsReadable()).toBe(false);
  });

  it('before any effective read there is nothing to fall back on: held as today', async () => {
    const s = gate({ rules: [transientErr(), transientErr()] });
    await s.g.refresh();
    expect(s.g.state()).toBe('settings-unreadable');
    expect(lastGood(s.audits)).toEqual([]);
  });
});
