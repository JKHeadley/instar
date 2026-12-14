/**
 * Tier-1 tests for floor gating on GitHub's real settings (spec
 * local-verify-merge-authority.md §4 "The floor follows what GitHub actually
 * enforces", §3 floor selection, Rollback: the mirror stays on when unreadable).
 */

import { describe, expect, it } from 'vitest';
import { FloorGate, evaluateFloorSettings, floorReadErrorText, floorSettingsState, type FloorGateSeams } from '../../../src/localVerify/floorGate.js';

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
