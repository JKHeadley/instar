/**
 * Antigravity rollback safety (round-6 D5 as revised by round-7 D42 + D55):
 *  - the hold is a git-ignored local overlay: it edits no tracked or replicated
 *    file (jobs.json, jobs/, topic profiles, the topic mirror);
 *  - restore puts a pin back only where the older release dropped it; a pin
 *    written after the hold wins and is reported;
 *  - the downgrade plan: repoint the default engine, roll forward, or stay;
 *  - UpdateChecker: the guard sees the reason; hook undo on a failed install.
 */
import { describe, it, expect, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  holdAgyPinsBeforeDowngrade,
  restoreAgyPinsAfterUpgrade,
  planAgyDowngrade,
  makeAgyDowngradeGuard,
  antigravityIsOnlyEnabledFramework,
  agyPinsHeldPath,
  agyDefaultHeldPath,
  holdAgyDefaultBeforeRepoint,
  restoreAgyDefaultAfterUpgrade,
  hasAgyTopicPins,
  AGY_FRAMEWORK_MIN_VERSION,
} from '../../src/providers/adapters/antigravity-cli/frameworkPinHold.js';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';

const OLD = '1.3.2200';
const NEW = '1.3.2300';

function agent() {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-hold-'));
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'jobs', 'schedule'), { recursive: true });
  const profiles = {
    topics: {
      '100': { current: { framework: 'antigravity-cli', model: 'gemini-3-pro' }, previous: { framework: 'claude-code', model: null } },
      '200': { current: { framework: 'codex-cli', model: null } },
    },
  };
  fs.writeFileSync(path.join(stateDir, 'state', 'topic-profiles.json'), JSON.stringify(profiles));
  fs.writeFileSync(path.join(stateDir, 'state', 'topic-frameworks.json'), JSON.stringify({ updatedAt: 'x', topics: { '100': 'antigravity-cli', '300': 'claude-code' } }));
  fs.writeFileSync(path.join(stateDir, 'jobs.json'), JSON.stringify([{ slug: 'j1', framework: 'antigravity-cli' }]));
  fs.writeFileSync(path.join(stateDir, 'jobs', 'schedule', 'j2.json'), JSON.stringify({ slug: 'j2', framework: 'antigravity-cli' }));
  return stateDir;
}

function digest(stateDir: string): Record<string, string> {
  const files = ['state/topic-profiles.json', 'state/topic-frameworks.json', 'jobs.json', 'jobs/schedule/j2.json'];
  return Object.fromEntries(files.map((f) => [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(stateDir, f))).digest('hex')]));
}

const readJson = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));

describe('the hold (D55: overlay only)', () => {
  it('a hold produces no diff in any tracked or replicated file, and writes only the overlay', () => {
    const dir = agent();
    const before = digest(dir);
    const r = holdAgyPinsBeforeDowngrade(dir, OLD);
    expect(r).toMatchObject({ needed: true, topics: 1, generation: 1 });
    expect(digest(dir)).toEqual(before);
    const held = readJson(agyPinsHeldPath(dir));
    expect(held.profiles['100']).toEqual({ current: { framework: 'antigravity-cli', model: 'gemini-3-pro' } });
    expect(held.legacyTopics).toEqual({ '100': 'antigravity-cli' });
    expect(JSON.stringify(held)).not.toMatch(/j1|j2/); // jobs are never held
  });

  it('a target that knows antigravity-cli needs no hold', () => {
    const dir = agent();
    expect(holdAgyPinsBeforeDowngrade(dir, AGY_FRAMEWORK_MIN_VERSION).needed).toBe(false);
    expect(fs.existsSync(agyPinsHeldPath(dir))).toBe(false);
  });

  it('each hold stamps a new generation and keeps an unrestored earlier hold', () => {
    const dir = agent();
    holdAgyPinsBeforeDowngrade(dir, OLD);
    // The older release drops topic 100's pin; a second downgrade happens before any restore.
    const p = readJson(path.join(dir, 'state', 'topic-profiles.json'));
    p.topics['100'].current.framework = null;
    fs.writeFileSync(path.join(dir, 'state', 'topic-profiles.json'), JSON.stringify(p));
    const r2 = holdAgyPinsBeforeDowngrade(dir, OLD);
    expect(r2.generation).toBe(2);
    expect(readJson(agyPinsHeldPath(dir)).profiles['100'].current.framework).toBe('antigravity-cli');
  });
});

describe('restore (D42: only unchanged fields)', () => {
  it('puts back a pin the older release dropped', () => {
    const dir = agent();
    holdAgyPinsBeforeDowngrade(dir, OLD);
    const p = readJson(path.join(dir, 'state', 'topic-profiles.json'));
    p.topics['100'].current = { framework: null, model: null };
    fs.writeFileSync(path.join(dir, 'state', 'topic-profiles.json'), JSON.stringify(p));
    const m = readJson(path.join(dir, 'state', 'topic-frameworks.json'));
    delete m.topics['100'];
    fs.writeFileSync(path.join(dir, 'state', 'topic-frameworks.json'), JSON.stringify(m));

    const r = restoreAgyPinsAfterUpgrade(dir);
    expect(r).toMatchObject({ topics: 1, conflicts: [], generation: 1 });
    expect(readJson(path.join(dir, 'state', 'topic-profiles.json')).topics['100'].current).toEqual({ framework: 'antigravity-cli', model: 'gemini-3-pro' });
    expect(readJson(path.join(dir, 'state', 'topic-frameworks.json')).topics['100']).toBe('antigravity-cli');
    expect(readJson(agyPinsHeldPath(dir)).restoredAt).toEqual(expect.any(String));
  });

  it('a pin written after the hold wins and is reported as a conflict', () => {
    const dir = agent();
    holdAgyPinsBeforeDowngrade(dir, OLD);
    const p = readJson(path.join(dir, 'state', 'topic-profiles.json'));
    p.topics['100'].current = { framework: 'codex-cli', model: null };
    fs.writeFileSync(path.join(dir, 'state', 'topic-profiles.json'), JSON.stringify(p));
    const m = readJson(path.join(dir, 'state', 'topic-frameworks.json'));
    m.topics['100'] = 'codex-cli';
    fs.writeFileSync(path.join(dir, 'state', 'topic-frameworks.json'), JSON.stringify(m));

    const r = restoreAgyPinsAfterUpgrade(dir);
    expect(r.topics).toBe(0);
    expect(r.conflicts).toEqual(['profile:100:current-repinned', 'mirror:100:repinned']);
    expect(readJson(path.join(dir, 'state', 'topic-profiles.json')).topics['100'].current.framework).toBe('codex-cli');
    expect(readJson(path.join(dir, 'state', 'topic-frameworks.json')).topics['100']).toBe('codex-cli');
  });

  it('a slot still at the held value is left alone (no write), and restore is idempotent', () => {
    const dir = agent();
    holdAgyPinsBeforeDowngrade(dir, OLD);
    const before = digest(dir);
    expect(restoreAgyPinsAfterUpgrade(dir)).toMatchObject({ topics: 0, unchanged: 1, conflicts: [] });
    expect(digest(dir)).toEqual(before);
    expect(restoreAgyPinsAfterUpgrade(dir)).toMatchObject({ topics: 0, generation: 0 });
  });

  it('no overlay: nothing to do', () => {
    expect(restoreAgyPinsAfterUpgrade(agent())).toEqual({ topics: 0, unchanged: 0, conflicts: [], generation: 0 });
  });
});

describe('the downgrade plan (D42)', () => {
  const plan = (over: Partial<Parameters<typeof planAgyDowngrade>[0]>) => planAgyDowngrade({ targetVersion: OLD, defaultFramework: 'antigravity-cli', enabledFrameworks: ['antigravity-cli'], reason: 'crash', ...over });

  it('a target that knows antigravity-cli proceeds', () => {
    expect(plan({ targetVersion: AGY_FRAMEWORK_MIN_VERSION })).toEqual({ kind: 'proceed' });
  });
  it('Antigravity neither default nor only engine: proceed', () => {
    expect(plan({ defaultFramework: 'claude-code', enabledFrameworks: ['claude-code', 'antigravity-cli'] })).toEqual({ kind: 'proceed' });
  });
  it('Antigravity is the default and another engine is enabled: repoint the default to it', () => {
    expect(plan({ enabledFrameworks: ['antigravity-cli', 'codex-cli'] })).toEqual({ kind: 'repoint-default', to: 'codex-cli' });
  });
  it('Antigravity the only engine after a crash: roll forward', () => {
    expect(plan({ reason: 'crash' })).toEqual({ kind: 'roll-forward' });
    expect(plan({ reason: 'manual' })).toEqual({ kind: 'roll-forward' });
  });
  it('version skew without a crash and no other engine: stay', () => {
    expect(plan({ reason: 'skew' })).toEqual({ kind: 'stay' });
  });
  it('only-engine detection', () => {
    expect(antigravityIsOnlyEnabledFramework(['antigravity-cli'])).toBe(true);
    expect(antigravityIsOnlyEnabledFramework(['antigravity-cli', 'codex-cli'])).toBe(false);
    expect(antigravityIsOnlyEnabledFramework([])).toBe(false);
    expect(antigravityIsOnlyEnabledFramework(null)).toBe(false);
  });
});

describe('the guard acts on the plan', () => {
  function guard(enabled: string[], def = 'antigravity-cli', peers = 0, stateDir = withConfig({ sessions: { framework: 'antigravity-cli' }, enabledFrameworks: enabled })) {
    const deps = { defaultFramework: () => def, enabledFrameworks: () => enabled, repointDefault: vi.fn(), rollForward: vi.fn(), record: vi.fn(), stateDir, livePeerCount: () => peers };
    return { g: makeAgyDowngradeGuard(deps), deps, stateDir };
  }
  it('repoints and lets the downgrade proceed', () => {
    const { g, deps } = guard(['antigravity-cli', 'codex-cli']);
    expect(g(OLD, NEW, 'crash')).toBeNull();
    expect(deps.repointDefault).toHaveBeenCalledWith('codex-cli');
    expect(deps.record).toHaveBeenCalledWith(expect.objectContaining({ plan: 'repoint-default' }));
  });
  it('a failed repoint refuses (the throw reaches UpdateChecker)', () => {
    const { g, deps } = guard(['antigravity-cli', 'codex-cli']);
    deps.repointDefault.mockImplementation(() => { throw new Error('config locked'); });
    expect(() => g(OLD, NEW, 'crash')).toThrow(/config locked/);
  });
  it('rolls forward instead of back, and refuses the downgrade', () => {
    const { g, deps } = guard(['antigravity-cli']);
    expect(g(OLD, NEW, 'crash')).toMatch(/reinstalling v1\.3\.2300 instead/);
    expect(deps.rollForward).toHaveBeenCalledWith(NEW);
  });
  it('stays on skew without rolling anywhere', () => {
    const { g, deps } = guard(['antigravity-cli']);
    expect(g(OLD, NEW, 'skew')).toMatch(/staying on v1\.3\.2300/);
    expect(deps.rollForward).not.toHaveBeenCalled();
  });
  it('a target that knows antigravity-cli touches nothing', () => {
    const { g, deps } = guard(['antigravity-cli']);
    expect(g(AGY_FRAMEWORK_MIN_VERSION, NEW, 'crash')).toBeNull();
    expect(deps.record).not.toHaveBeenCalled();
  });
});

describe('UpdateChecker downgrade guard and undo', () => {
  function checker(applyResult: unknown = { success: true }) {
    const uc = new UpdateChecker(fs.mkdtempSync(path.join(os.tmpdir(), 'uc-')));
    vi.spyOn(uc, 'getInstalledVersion').mockReturnValue(NEW);
    const apply = vi.spyOn(uc as unknown as { applySelectedUpdate: () => Promise<unknown> }, 'applySelectedUpdate').mockResolvedValue(applyResult as never);
    return { uc, apply };
  }

  it('the guard receives the reason; a refusal stops the install before any hook', async () => {
    const { uc, apply } = checker();
    const seen: string[] = [];
    const hook = vi.fn();
    uc.addBeforeDowngrade(hook);
    uc.setDowngradeGuard((_t, _c, reason) => { seen.push(reason); return reason === 'skew' ? 'stay' : null; });
    const r = await uc.installExactVersion(OLD, { reason: 'skew' });
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/refused: stay/);
    expect(hook).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    await uc.installExactVersion(OLD);
    expect(seen).toEqual(['skew', 'manual']);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('a failed install runs every hook\'s undo, in reverse order', async () => {
    const { uc } = checker({ success: false, message: 'npm failed' });
    const order: string[] = [];
    uc.addBeforeDowngrade(() => () => order.push('undo-a'));
    uc.addBeforeDowngrade(() => () => order.push('undo-b'));
    await uc.installExactVersion(OLD);
    expect(order).toEqual(['undo-b', 'undo-a']);
  });

  it('a successful install keeps the held state (no undo)', async () => {
    const { uc } = checker();
    const undo = vi.fn();
    uc.addBeforeDowngrade(() => undo);
    expect((await uc.installExactVersion(OLD)).success).toBe(true);
    expect(undo).not.toHaveBeenCalled();
  });

  it('a hook that throws undoes the hooks that already ran and refuses', async () => {
    const { uc, apply } = checker();
    const undo = vi.fn();
    uc.addBeforeDowngrade(() => undo);
    uc.addBeforeDowngrade(() => { throw new Error('disk full'); });
    const r = await uc.installExactVersion(OLD);
    expect(r.success).toBe(false);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(apply).not.toHaveBeenCalled();
  });

  it('the real pin hold wired as a hook leaves no tracked diff even when the install fails', async () => {
    const dir = agent();
    const before = digest(dir);
    const { uc } = checker({ success: false, message: 'npm failed' });
    uc.addBeforeDowngrade((target) => holdAgyPinsBeforeDowngrade(dir, target).undo);
    await uc.installExactVersion(OLD);
    expect(digest(dir)).toEqual(before);
    expect(readJson(agyPinsHeldPath(dir)).restoredAt).toEqual(expect.any(String));
  });
});

describe('job manifests (D55: per-entry, so jobs are never held)', () => {
  it('this release accepts an Antigravity job; an unknown framework fails only that manifest', async () => {
    const { validateManifest } = await import('../../src/scheduler/AgentMdJobLoader.js');
    const { buildPerSlugManifest } = await import('../../src/scheduler/buildPerSlugManifest.js');
    const fs2 = await import('node:fs');
    const src = fs2.readFileSync(path.join(process.cwd(), 'src/scheduler/AgentMdJobLoader.ts'), 'utf8');
    // Behavior, not source text: the framework list is built from constants (framework-name ratchet).
    const base = buildPerSlugManifest({
      slug: 'agy-fixture', origin: 'user', schedule: '0 * * * *', priority: 'medium',
      expectedDurationMinutes: 5, enabled: true, execute: { type: 'prompt', value: 'Check fixture.' },
      framework: 'codex-cli', frameworkModel: 'gpt-6-luna',
    });
    expect(validateManifest({ ...base, framework: 'antigravity-cli', frameworkModel: 'gemini-4-neon-high' }))
      .toMatchObject({ framework: 'antigravity-cli', frameworkModel: 'gemini-4-neon-high' });
    expect(() => validateManifest({ ...base, framework: 'untrusted-cli' })).toThrow(/known framework/);
    // validateManifest throws per manifest; the loader turns that into a manifest-invalid problem for that file.
    expect(src).toMatch(/const m = validateManifest\(raw, filename\);[\s\S]{0,600}kind: 'manifest-invalid'/);
    expect(typeof validateManifest).toBe('function');
  });
});

function withConfig(cfg: Record<string, unknown>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cfg-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(cfg));
  return dir;
}
const readCfg = (dir: string) => JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));

describe('P16 — the repoint writes sessions.framework explicitly (the older release ignores list order)', () => {
  it('round trip through config.json: sessions.framework moved, then put back exactly', async () => {
    const { readAgyDefaultFromConfig } = await import('../../src/providers/adapters/antigravity-cli/frameworkPinHold.js');
    // enabledFrameworks starts with antigravity-cli: on v1.3.2212 an unknown first entry resolves to Claude Code,
    // so only an explicit sessions.framework keeps the agent on codex-cli there.
    const dir = withConfig({ sessions: { framework: 'antigravity-cli', other: 1 }, enabledFrameworks: ['antigravity-cli', 'codex-cli'], authToken: 'x' });
    const repointDefault = vi.fn();
    const g = makeAgyDowngradeGuard({ defaultFramework: () => readAgyDefaultFromConfig(dir), enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault, rollForward: vi.fn(), record: vi.fn(), stateDir: dir });
    expect(g(OLD, NEW, 'crash')).toBeNull();
    expect(readCfg(dir)).toMatchObject({ sessions: { framework: 'codex-cli', other: 1 }, enabledFrameworks: ['antigravity-cli', 'codex-cli'], authToken: 'x' });
    expect(repointDefault).toHaveBeenCalledWith('codex-cli');
    expect(restoreAgyDefaultAfterUpgrade(dir)).toMatchObject({ outcome: 'restored' });
    expect(readCfg(dir).sessions).toEqual({ framework: 'antigravity-cli', other: 1 });
  });

  it('a config with no sessions.framework gets one written, and it is removed again on restore', () => {
    const dir = withConfig({ framework: 'antigravity-cli', enabledFrameworks: ['antigravity-cli', 'codex-cli'] });
    const g = makeAgyDowngradeGuard({ defaultFramework: () => 'antigravity-cli', enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault: vi.fn(), rollForward: vi.fn(), record: vi.fn(), stateDir: dir });
    g(OLD, NEW, 'crash');
    expect(readCfg(dir)).toMatchObject({ framework: 'codex-cli', sessions: { framework: 'codex-cli' } });
    restoreAgyDefaultAfterUpgrade(dir);
    expect(readCfg(dir)).toMatchObject({ framework: 'antigravity-cli', sessions: {} });
    expect(readCfg(dir).sessions.framework).toBeUndefined();
  });

  it('a failing in-memory repoint puts config.json back and refuses', () => {
    const dir = withConfig({ sessions: { framework: 'antigravity-cli' } });
    const g = makeAgyDowngradeGuard({ defaultFramework: () => 'antigravity-cli', enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault: () => { throw new Error('locked'); }, rollForward: vi.fn(), record: vi.fn(), stateDir: dir });
    expect(() => g(OLD, NEW, 'crash')).toThrow(/locked/);
    expect(readCfg(dir).sessions.framework).toBe('antigravity-cli');
  });
});

describe('D68 — the default engine is a held field, restored under the same rule', () => {
  function setup() {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-def-'));
    let framework: string | null = 'antigravity-cli';
    const cfg = { read: () => framework, write: (f: string) => { framework = f; } };
    return { stateDir, cfg, get: () => framework, set: (f: string | null) => { framework = f; } };
  }

  it('round trip: the guard holds before it repoints; boot of a newer release puts Antigravity back', () => {
    const { stateDir, cfg, get } = setup();
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ sessions: { framework: 'antigravity-cli' } }));
    const repointDefault = vi.fn((to: string) => cfg.write(to));
    const g = makeAgyDowngradeGuard({ defaultFramework: () => get(), enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault, rollForward: vi.fn(), record: vi.fn(), stateDir });
    expect(g(OLD, NEW, 'crash')).toBeNull();
    expect(get()).toBe('codex-cli');
    const held = JSON.parse(fs.readFileSync(agyDefaultHeldPath(stateDir), 'utf8'));
    expect(held).toMatchObject({ version: 1, generation: 1, from: 'antigravity-cli', written: 'codex-cli', restoredAt: null });
    expect(restoreAgyDefaultAfterUpgrade(stateDir, cfg)).toMatchObject({ outcome: 'restored', generation: 1 });
    expect(get()).toBe('antigravity-cli');
    expect(restoreAgyDefaultAfterUpgrade(stateDir, cfg)).toMatchObject({ outcome: 'none' }); // idempotent
  });

  it('a default chosen after the hold wins (conflict); one already back is unchanged', () => {
    const a = setup();
    holdAgyDefaultBeforeRepoint(a.stateDir, { targetVersion: OLD, written: 'codex-cli' });
    a.set('claude-code');
    expect(restoreAgyDefaultAfterUpgrade(a.stateDir, a.cfg)).toMatchObject({ outcome: 'conflict', current: 'claude-code' });
    expect(a.get()).toBe('claude-code');
    const b = setup();
    holdAgyDefaultBeforeRepoint(b.stateDir, { targetVersion: OLD, written: 'codex-cli' });
    expect(restoreAgyDefaultAfterUpgrade(b.stateDir, b.cfg)).toMatchObject({ outcome: 'unchanged' });
  });

  it('generations count up across holds', () => {
    const { stateDir } = setup();
    expect(holdAgyDefaultBeforeRepoint(stateDir, { targetVersion: OLD, written: 'codex-cli' }).generation).toBe(1);
    expect(holdAgyDefaultBeforeRepoint(stateDir, { targetVersion: OLD, written: 'codex-cli' }).generation).toBe(2);
  });

  it('no config.json: the move does not happen and the downgrade is refused', () => {
    const repointDefault = vi.fn();
    const g = makeAgyDowngradeGuard({ defaultFramework: () => 'antigravity-cli', enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault, rollForward: vi.fn(), record: vi.fn(), stateDir: fs.mkdtempSync(path.join(os.tmpdir(), 'agy-nocfg-')) });
    expect(() => g(OLD, NEW, 'crash')).toThrow(/config\.json/);
    expect(repointDefault).not.toHaveBeenCalled();
  });

  it('no place to record the hold: the move does not happen and the downgrade is refused', () => {
    const repointDefault = vi.fn();
    const g = makeAgyDowngradeGuard({ defaultFramework: () => 'antigravity-cli', enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault, rollForward: vi.fn(), record: vi.fn() });
    expect(() => g(OLD, NEW, 'crash')).toThrow();
    expect(repointDefault).not.toHaveBeenCalled();
  });
});

describe('main-release check: the older release would carry dropped pins to peers', () => {
  it('with live peers and an Antigravity pin, the downgrade rolls forward even when another engine is enabled', () => {
    const stateDir = agent();
    expect(hasAgyTopicPins(stateDir)).toBe(true);
    const rollForward = vi.fn();
    const repointDefault = vi.fn();
    const g = makeAgyDowngradeGuard({ defaultFramework: () => 'codex-cli', enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault, rollForward, record: vi.fn(), stateDir, livePeerCount: () => 1 });
    expect(g(OLD, NEW, 'crash')).toMatch(/other machines; reinstalling v1\.3\.2300/);
    expect(rollForward).toHaveBeenCalledWith(NEW);
    expect(repointDefault).not.toHaveBeenCalled();
  });

  it('a single machine with pins proceeds under the overlay; no pins with peers proceeds too', () => {
    const stateDir = agent();
    const one = makeAgyDowngradeGuard({ defaultFramework: () => 'codex-cli', enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault: vi.fn(), rollForward: vi.fn(), record: vi.fn(), stateDir, livePeerCount: () => 0 });
    expect(one(OLD, NEW, 'crash')).toBeNull();
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-nopins-'));
    const peers = makeAgyDowngradeGuard({ defaultFramework: () => 'codex-cli', enabledFrameworks: () => ['antigravity-cli', 'codex-cli'], repointDefault: vi.fn(), rollForward: vi.fn(), record: vi.fn(), stateDir: empty, livePeerCount: () => 2 });
    expect(peers(OLD, NEW, 'crash')).toBeNull();
  });

  it('the main-release facts this rests on are still true of TopicProfileStore here', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/core/TopicProfileTransferCarrier.ts'), 'utf8');
    expect(src).toMatch(/revalidate: \{ fallbackFramework/);
  });
});

describe('P9 — an Antigravity-only agent turning Antigravity off: one notice, work refused', () => {
  it('refuses with exactly one notice, never a silent fallback; another engine or Antigravity back ends it', async () => {
    const { agyTurnOffGate } = await import('../../src/providers/adapters/antigravity-cli/frameworkPinHold.js');
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-off-'));
    const notify = vi.fn();
    expect(agyTurnOffGate(stateDir, ['antigravity-cli'], notify)).toEqual({ refuse: false });
    const a = agyTurnOffGate(stateDir, [], notify);
    expect(a).toMatchObject({ refuse: true, noticeSent: true });
    // P16: it says no engine remains and that the lifeline's built-in replies still answer.
    expect(notify.mock.calls[0][0]).toMatch(/no engine remains/);
    expect(notify.mock.calls[0][0]).toMatch(/built-in safety replies still answer/);
    expect(agyTurnOffGate(stateDir, [], notify)).toMatchObject({ refuse: true, noticeSent: false });
    expect(agyTurnOffGate(stateDir, undefined, notify)).toMatchObject({ refuse: true });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(agyTurnOffGate(stateDir, ['antigravity-cli'], notify)).toEqual({ refuse: false });
    expect(agyTurnOffGate(stateDir, [], notify)).toMatchObject({ refuse: true, noticeSent: true }); // a new turn-off, a new notice
    expect(agyTurnOffGate(stateDir, ['codex-cli'], notify)).toEqual({ refuse: false });
    expect(agyTurnOffGate(stateDir, [], notify)).toEqual({ refuse: false }); // no longer Antigravity-only
  });

  it('an agent that was never Antigravity-only is untouched', async () => {
    const { agyTurnOffGate } = await import('../../src/providers/adapters/antigravity-cli/frameworkPinHold.js');
    const notify = vi.fn();
    expect(agyTurnOffGate(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-off-')), [], notify)).toEqual({ refuse: false });
    expect(notify).not.toHaveBeenCalled();
  });
});
