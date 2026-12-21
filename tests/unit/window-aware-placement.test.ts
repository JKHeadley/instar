/**
 * quota pacing step 2 (docs/specs/quota-pacing-account-choice.md §§3-5) — the placement
 * decision both spawn resolvers share, the default spawn path (UsageWallRescue.spawnAccount),
 * swap-path validity and whole-pool blindness, and the shadow log.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { UsageWallRescue } from '../../src/core/UsageWallRescue.js';
import { decideWindowAwarePlacement, isWindowAwareChoiceEnabled, type WindowAwareDeps } from '../../src/core/windowAwarePlacement.js';
import { selectAccountKeeping } from '../../src/core/QuotaAwareScheduler.js';
import { readingValidity } from '../../src/core/SwapAntiThrash.js';
import { poolHeadroom } from '../../src/core/QuotaAwareScheduler.js';
import {
  AccountChoiceShadowLog, readShadowRows, pageShadowRows, summarizeShadowRows, sanitizeModel,
  type PlacementShadowInput,
} from '../../src/monitoring/AccountChoiceShadowLog.js';
import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const NOW = Date.parse('2026-11-18T08:00:00Z');
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const fresh = iso(NOW - 5 * 60_000);
const win = (pct: number, resetInH: number) => ({ utilizationPct: pct, resetsAt: iso(NOW + resetInH * H) });

function acct(id: string, q: Partial<AccountQuotaSnapshot> | null): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`, provider: 'anthropic', framework: 'claude-code',
    configHome: `/h/${id}`, status: 'active',
    lastQuota: q === null ? null : ({ source: 'oauth-usage-endpoint-fallback', measuredAt: fresh, ...q } as AccountQuotaSnapshot),
  } as SubscriptionAccount;
}

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/window-aware-placement.test.ts:cleanup' }); });

function rescueWith(accounts: SubscriptionAccount[], wa?: WindowAwareDeps, proactiveLine?: number) {
  return new UsageWallRescue({
    proactiveSwapLinePct: () => proactiveLine,
    readConfig: () => ({ wallRescue: { enabled: true } }),
    listAccounts: () => accounts,
    getSession: () => undefined,
    configHomeForSession: () => undefined,
    resolveDefaultAccountId: async () => null,
    swap: async () => ({ swapped: false, toAccountId: null, reason: 'x' }),
    now: () => NOW,
    windowAware: wa,
  });
}

describe('default spawn path (UsageWallRescue.spawnAccount)', () => {
  const A = acct('a', { fiveHour: win(10, 0.5), sevenDay: win(40, 144), windowsListed: ['fiveHour', 'sevenDay'] });
  const B = acct('b', { sevenDay: win(20, 2), windowsListed: ['sevenDay'] });

  it('switch off: soonest weekly reset, then least used; switch on: the shared tiered score', () => {
    expect(rescueWith([A, B]).spawnAccount()?.accountId).toBe('b'); // 20 < 40 today too
    const C = acct('c', { sevenDay: win(5, 150), windowsListed: ['sevenDay'] });
    expect(rescueWith([C, B]).spawnAccount()?.accountId).toBe('b'); // B's weekly window resets first (reset-first placement)
    const rows: PlacementShadowInput[] = [];
    const on: WindowAwareDeps = { enabled: () => true, record: (r) => rows.push(r) };
    expect(rescueWith([C, B], on).spawnAccount({ model: 'claude-opus-5-5', modelSource: 'explicit', sessionName: 'echo-x' })?.accountId).toBe('b');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ caller: 'spawn-default', oldPick: 'b', newPick: 'b', executed: 'b', sessionName: 'echo-x', modelSource: 'explicit' });
    expect(rows[0].reasons).toEqual([]); // both rules agree, so there is nothing to explain
  });

  it('with every fresh account\'s weekly window rolled it still returns an account', () => {
    const r1 = acct('r1', { sevenDay: win(92, -0.2), windowsListed: ['sevenDay'] });
    const r2 = acct('r2', { sevenDay: win(50, -0.5), windowsListed: ['sevenDay'] });
    expect(rescueWith([r1, r2], { enabled: () => true }).spawnAccount()).not.toBeNull();
  });

  it('a stale account is excluded by isFresh as today', () => {
    const stale = acct('stale', { sevenDay: win(1, 100), measuredAt: iso(NOW - 72 * H) });
    const ok = acct('ok', { sevenDay: win(60, 100), windowsListed: ['sevenDay'] });
    expect(rescueWith([stale, ok], { enabled: () => true }).spawnAccount()?.accountId).toBe('ok');
  });

  it('the reviewer login (shadow: false) writes no row', () => {
    const rows: PlacementShadowInput[] = [];
    rescueWith([A, B], { enabled: () => true, record: (r) => rows.push(r) }).spawnAccount({ shadow: false });
    expect(rows).toHaveLength(0);
  });

  it('an unreadable switch is off', () => {
    const C = acct('c', { sevenDay: win(5, 150) });
    expect(rescueWith([C, B], { enabled: () => { throw new Error('boom'); } }).spawnAccount()?.accountId).toBe('b');
  });
});

describe('a resumed conversation keeps its previous account only when the normal pick is at the proactive line (preferAccountId)', () => {
  // B is the normal pick (soonest weekly reset) but sits at 85%: over the proactive line (80), under the soft line (90).
  // A is the conversation's previous account, with room.
  const A = acct('a', { sevenDay: win(40, 144), windowsListed: ['sevenDay'] });
  const B = acct('b', { sevenDay: win(85, 2), windowsListed: ['sevenDay'] });
  const coolB = acct('b', { sevenDay: win(20, 2), windowsListed: ['sevenDay'] });
  const both = [undefined, { enabled: () => true }] as const;

  it('kept when the normal pick is at the proactive line, with the switch off and on', () => {
    for (const wa of both) expect(rescueWith([A, B], wa, 80).spawnAccount({ preferAccountId: 'a' })?.accountId).toBe('a');
  });

  it('not kept when the normal pick is under the proactive line: soonest reset wins as before', () => {
    for (const wa of both) expect(rescueWith([A, coolB], wa, 80).spawnAccount({ preferAccountId: 'a' })?.accountId).toBe('b');
  });

  it('never kept while the proactive swap is off (no line): soonest reset wins', () => {
    for (const wa of both) expect(rescueWith([A, B], wa).spawnAccount({ preferAccountId: 'a' })?.accountId).toBe('b');
    expect(selectAccountKeeping([A, B], { nowMs: NOW, framework: 'claude-code', softThresholdPct: 90 }, 'a', undefined)?.id).toBe('b');
  });

  it('a first spawn (no previous account) picks as before', () => {
    for (const wa of both) {
      expect(rescueWith([A, B], wa, 80).spawnAccount()?.accountId).toBe('b');
      expect(rescueWith([A, B], wa, 80).spawnAccount({ preferAccountId: null })?.accountId).toBe('b');
    }
  });

  it('a walled, over-threshold, pressured, stale, other-framework or unknown previous account is ignored', () => {
    const walled = acct('a', { sevenDay: win(100, 144), windowsListed: ['sevenDay'] });
    const hot = acct('a', { sevenDay: win(95, 144), windowsListed: ['sevenDay'] });
    const pressured = acct('a', { sevenDay: win(82, 144), windowsListed: ['sevenDay'] });
    const stale = acct('a', { sevenDay: win(10, 144), measuredAt: iso(NOW - 72 * H) });
    const codex = { ...A, framework: 'codex-cli', provider: 'openai' } as SubscriptionAccount;
    const later = acct('later', { sevenDay: win(30, 200), windowsListed: ['sevenDay'] });
    for (const wa of both) {
      for (const last of [walled, hot, pressured, stale, codex]) {
        // A third Claude account keeps two usable Claude accounts when the previous one is Codex (fewer = default login).
        expect(rescueWith([last, B, later], wa, 80).spawnAccount({ preferAccountId: 'a' })?.accountId).toBe('b');
      }
      expect(rescueWith([A, B], wa, 80).spawnAccount({ preferAccountId: 'gone' })?.accountId).toBe('b');
    }
  });

  it('the shadow row: executed is the kept account, newPick the ranking, oldPick the unchanged old rule, reason kept-previous', () => {
    const rows: PlacementShadowInput[] = [];
    const pick = decideWindowAwarePlacement({
      accounts: [A, B], framework: 'claude-code', softThresholdPct: 90, nowMs: NOW, proactivePct: 80,
      ctx: { preferAccountId: 'a', sessionName: 'echo-r' }, deps: { enabled: () => true, record: (r) => rows.push(r) },
      caller: 'spawn-pinned', oldPick: () => B,
    });
    expect(pick?.id).toBe('a');
    expect(rows[0]).toMatchObject({ executed: 'a', newPick: 'b', oldPick: 'b', sessionName: 'echo-r', preferredAccountId: 'a', proactiveLinePct: 80 });
    expect(rows[0].reasons).toContain('kept-previous');
    const rows2: PlacementShadowInput[] = [];
    rescueWith([A, B], { enabled: () => true, record: (r) => rows2.push(r) }, 80).spawnAccount({ preferAccountId: 'a' });
    expect(rows2[0]).toMatchObject({ executed: 'a', newPick: 'b', oldPick: 'b' });
    expect(rows2[0].reasons).toContain('kept-previous');
    const rows3: PlacementShadowInput[] = [];
    rescueWith([A, B], { enabled: () => true, record: (r) => rows3.push(r) }, 80).spawnAccount();
    expect(rows3[0]).toMatchObject({ executed: 'b', newPick: 'b', oldPick: 'b' });
    expect(rows3[0].reasons).not.toContain('kept-previous');
    expect(rows3[0].preferredAccountId).toBeUndefined();
    // A preference offered but not kept (normal pick under the line) is still recorded, so misses are countable.
    const rows4: PlacementShadowInput[] = [];
    rescueWith([A, coolB], { enabled: () => true, record: (r) => rows4.push(r) }, 80).spawnAccount({ preferAccountId: 'a' });
    expect(rows4[0]).toMatchObject({ executed: 'b', newPick: 'b', preferredAccountId: 'a', proactiveLinePct: 80, preferredInTopTier: true });
    // A preferred account the resolver filtered out (walled) is recorded as not in the top tier.
    const rows5: PlacementShadowInput[] = [];
    const walledA = acct('a', { sevenDay: win(100, 144), windowsListed: ['sevenDay'] });
    rescueWith([walledA, B], { enabled: () => true, record: (r) => rows5.push(r) }, 80).spawnAccount({ preferAccountId: 'a' });
    expect(rows5[0]).toMatchObject({ executed: 'b', preferredAccountId: 'a', preferredInTopTier: false });
    expect(rows4[0].reasons).not.toContain('kept-previous');
  });

  it('without a proactive line the shared decision never keeps', () => {
    const pick = decideWindowAwarePlacement({
      accounts: [A, B], framework: 'claude-code', softThresholdPct: 90, nowMs: NOW,
      ctx: { preferAccountId: 'a' }, deps: { enabled: () => true }, caller: 'spawn-pinned', oldPick: () => B,
    });
    expect(pick?.id).toBe('b');
  });

  it('an unmeasured previous account never beats a measured one (no freshness filter, as the pinned resolver)', () => {
    const staleA = acct('a', { sevenDay: win(10, 144), measuredAt: iso(NOW - 72 * H) });
    const pick = decideWindowAwarePlacement({
      accounts: [staleA, B], framework: 'claude-code', softThresholdPct: 90, nowMs: NOW, proactivePct: 80,
      ctx: { preferAccountId: 'a' }, deps: { enabled: () => true }, caller: 'spawn-pinned', oldPick: () => B,
    });
    expect(pick?.id).toBe('b');
  });

  it('the pinned resolver helper (selectAccountKeeping)', () => {
    const opts = { nowMs: NOW, framework: 'claude-code' as const, softThresholdPct: 90 };
    expect(selectAccountKeeping([A, B], opts, 'a', 80)?.id).toBe('a');
    expect(selectAccountKeeping([A, coolB], opts, 'a', 80)?.id).toBe('b');
    expect(selectAccountKeeping([A, B], opts, null, 80)?.id).toBe('b');
    expect(selectAccountKeeping([A, B], opts, 'gone', 80)?.id).toBe('b');
    const hot = acct('a', { sevenDay: win(95, 144), windowsListed: ['sevenDay'] });
    expect(selectAccountKeeping([hot, B], opts, 'a', 80)?.id).toBe('b');
    const pressured = acct('a', { sevenDay: win(82, 144), windowsListed: ['sevenDay'] });
    expect(selectAccountKeeping([pressured, B], opts, 'a', 80)?.id).toBe('b');
    const codex = { ...A, framework: 'codex-cli', provider: 'openai' } as SubscriptionAccount;
    expect(selectAccountKeeping([codex, B], opts, 'a', 80)?.id).toBe('b');
  });

  describe('an unmeasurable previous account is never kept (needs a real binding reading)', () => {
    const opts = { nowMs: NOW, framework: 'claude-code' as const, softThresholdPct: 90 };
    // The ordinary pick: 82%, resetting in 1 h (at the line, under the soft threshold).
    const B82 = acct('b', { sevenDay: win(82, 1), windowsListed: ['sevenDay'] });
    const noSnapshot = acct('a', null);
    const noWindows = acct('a', { windowsListed: [] });
    const measuredZero = acct('a', { sevenDay: win(0, 144), windowsListed: ['sevenDay'] });

    it('pinned helper: no snapshot or no binding window -> normal pick; a measured 0 -> kept', () => {
      expect(selectAccountKeeping([noSnapshot, B82], opts, null, 80)?.id).toBe('b');
      expect(selectAccountKeeping([noSnapshot, B82], opts, 'a', 80)?.id).toBe('b');
      expect(selectAccountKeeping([noWindows, B82], opts, 'a', 80)?.id).toBe('b');
      expect(selectAccountKeeping([measuredZero, B82], opts, 'a', 80)?.id).toBe('a');
    });

    it('default resolver (rescue path), switch off and on: same rule', () => {
      for (const wa of both) {
        for (const prev of [noSnapshot, noWindows]) {
          const r = rescueWith([prev, B82], wa, 80);
          expect(r.spawnAccount({ preferAccountId: 'a' })?.accountId).toBe(r.spawnAccount()?.accountId);
          expect(r.spawnAccount({ preferAccountId: 'a' })?.accountId).not.toBe('a');
        }
        expect(rescueWith([measuredZero, B82], wa, 80).spawnAccount({ preferAccountId: 'a' })?.accountId).toBe('a');
      }
    });

    it('both candidates in the unmeasured tier: the preference does not override the normal pick', () => {
      // B's weekly window has rolled (window-aware: unmeasured) but its raw reading is at the line.
      const rolledB = acct('b', { sevenDay: win(85, -0.5), fiveHour: win(85, 1), windowsListed: ['sevenDay', 'fiveHour'] });
      for (const wa of both) {
        const rows: PlacementShadowInput[] = [];
        const on = wa ? { enabled: () => true, record: (x: PlacementShadowInput) => rows.push(x) } : undefined;
        const r = rescueWith([noWindows, rolledB], on, 80);
        const normal = r.spawnAccount()?.accountId;
        expect(r.spawnAccount({ preferAccountId: 'a' })?.accountId).toBe(normal);
        for (const row of rows) expect(row.reasons).not.toContain('kept-previous');
      }
    });
  });
});

describe('decideWindowAwarePlacement', () => {
  it('a throwing old-rule computation leaves the pick unchanged and still records', () => {
    const rows: PlacementShadowInput[] = [];
    const pick = decideWindowAwarePlacement({
      accounts: [acct('b', { sevenDay: win(20, 2), windowsListed: ['sevenDay'] })],
      framework: 'claude-code', softThresholdPct: 90, nowMs: NOW, caller: 'spawn-pinned',
      deps: { enabled: () => true, record: (r) => rows.push(r) },
      oldPick: () => { throw new Error('old rule broke'); },
    });
    expect(pick?.id).toBe('b');
    expect(rows[0].oldPick).toBeNull();
  });
  it('the dev gate resolves on for a development agent without the key, an explicit value wins', () => {
    expect(isWindowAwareChoiceEnabled({ developmentAgent: true })).toBe(true);
    expect(isWindowAwareChoiceEnabled({ developmentAgent: false })).toBe(false);
    expect(isWindowAwareChoiceEnabled({ developmentAgent: true, subscriptionPool: { pacing: { windowAwareChoice: false } } })).toBe(false);
    expect(isWindowAwareChoiceEnabled({ subscriptionPool: { pacing: { windowAwareChoice: true } } })).toBe(true);
  });
});

describe('swap-path validity (readingValidity)', () => {
  it('rolled, unknown and old-cycle readings are invalid with their own reasons only when window-aware', () => {
    const rolled = acct('r', { sevenDay: win(92, -0.1) });
    expect(readingValidity(rolled, NOW, 30 * 60_000).valid).toBe(true);
    expect(readingValidity(rolled, NOW, 30 * 60_000, { windowAware: true })).toMatchObject({ valid: false, invalidReason: 'rolled' });
    const unknown = acct('u', { sevenDay: { utilizationPct: 5, resetsAt: 'later' } });
    expect(readingValidity(unknown, NOW, 30 * 60_000, { windowAware: true }).invalidReason).toBe('unknown');
    const old = acct('o', { sevenDay: win(5, -200) });
    expect(readingValidity(old, NOW, 30 * 60_000, { windowAware: true }).invalidReason).toBe('unread');
    const idle = acct('i', { sevenDay: { utilizationPct: 0, resetsAt: '' }, windowBasis: { sevenDay: 'idle-live' } });
    expect(readingValidity(idle, NOW, 30 * 60_000, { windowAware: true }).valid).toBe(true);
    const post = acct('p', { sevenDay: win(3, 160) });
    expect(readingValidity(post, NOW, 30 * 60_000, { windowAware: true }).valid).toBe(true);
  });
});

describe('AccountChoiceShadowLog', () => {
  const input = (over: Partial<PlacementShadowInput> = {}): PlacementShadowInput => ({
    sessionName: 'echo-a', caller: 'spawn-default', framework: 'claude-code', model: 'claude-opus-5-5', modelSource: 'explicit',
    executed: 'b', oldPick: 'a', newPick: 'b', reasons: ['window-pairing'], accounts: [], ...over,
  });
  function tmpFile() {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'shadow-'));
    dirs.push(d);
    return path.join(d, 'logs', 'placement-shadow.jsonl');
  }

  it('one row per placement with its session name; model sanitized; differs computed', async () => {
    const file = tmpFile();
    const log = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
    log.record(input());
    log.record(input({ sessionName: 'echo-b', oldPick: 'b', model: 'bad model!' }));
    await log.flush();
    const { rows } = await readShadowRows(file);
    expect(rows.map((r) => [r.sessionName, r.differs, r.model])).toEqual([['echo-a', true, 'claude-opus-5-5'], ['echo-b', false, 'other']]);
    expect(sanitizeModel(undefined)).toBeNull();
  });

  it('trims to the last 30 days at the day roll', async () => {
    const file = tmpFile();
    let t = NOW - 40 * 24 * H;
    const log = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => t, flushMs: 0 });
    log.record(input({ sessionName: 'old' }));
    await log.flush();
    t = NOW;
    log.record(input({ sessionName: 'new' }));
    await log.flush();
    expect((await readShadowRows(file)).rows.map((r) => r.sessionName)).toEqual(['new']);
  });

  it('persists a new placement after an empty same-day flush', async () => {
    const file = tmpFile();
    const log = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
    await log.flush();
    await log.flush();
    log.record(input());
    await log.flush();
    expect((await readShadowRows(file)).rows.map((row) => row.sessionName)).toEqual(['echo-a']);
  });

  it('starts an append on placement and drains work that arrived during it at shutdown', async () => {
    const file = tmpFile();
    const log = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
    let begin!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => { begin = resolve; });
    const held = new Promise<void>((resolve) => { release = resolve; });
    const append = fs.promises.appendFile;
    const mock = vi.spyOn(fs.promises, 'appendFile').mockImplementationOnce(async (...args) => {
      begin();
      await held;
      return append(...args);
    });
    try {
      log.record(input());
      await started;
      log.record(input({ sessionName: 'echo-b' }));
      const stopped = log.stop();
      expect(fs.existsSync(`${file}.clean`)).toBe(false);
      release();
      await stopped;
      expect((await readShadowRows(file)).rows.map((row) => row.sessionName)).toEqual(['echo-a', 'echo-b']);
      expect(fs.existsSync(`${file}.clean`)).toBe(true);
    } finally {
      release();
      mock.mockRestore();
    }
  });

  it('stop waits for the follow-up flush after a failed append and leaves no clean marker', async () => {
    const file = tmpFile();
    const log = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
    let begin1!: () => void;
    let fail1!: () => void;
    let begin2!: () => void;
    let release2!: () => void;
    const started1 = new Promise<void>((resolve) => { begin1 = resolve; });
    const gate1 = new Promise<void>((resolve) => { fail1 = resolve; });
    const started2 = new Promise<void>((resolve) => { begin2 = resolve; });
    const gate2 = new Promise<void>((resolve) => { release2 = resolve; });
    const append = fs.promises.appendFile;
    const mock = vi.spyOn(fs.promises, 'appendFile')
      .mockImplementationOnce(async () => { begin1(); await gate1; throw new Error('append failed'); })
      .mockImplementationOnce(async (...args) => { begin2(); await gate2; return append(...args); });
    try {
      log.record(input());
      await started1;
      log.record(input({ sessionName: 'echo-b' }));
      let done = false;
      const stopped = log.stop().then(() => { done = true; });
      fail1();
      await started2;
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(done).toBe(false);
      release2();
      await stopped;
      expect((await readShadowRows(file)).rows.map((row) => row.sessionName)).toEqual(['echo-b']);
      expect(log.writeFailures).toBe(1);
      expect(fs.existsSync(`${file}.clean`)).toBe(false);
    } finally {
      fail1();
      release2();
      mock.mockRestore();
    }
  });

  it('a stop with no placements waits for the start-up marker reset and keeps the new clean marker', async () => {
    const file = tmpFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
    fs.writeFileSync(`${file}.clean`, '');
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const unlink = SafeFsExecutor.safeUnlink.bind(SafeFsExecutor);
    const mock = vi.spyOn(SafeFsExecutor, 'safeUnlink').mockImplementationOnce(async (...args: Parameters<typeof SafeFsExecutor.safeUnlink>) => {
      await held;
      return unlink(...args);
    });
    try {
      const log = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
      let done = false;
      const stopped = log.stop().then(() => { done = true; });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(done).toBe(false);
      release();
      await stopped;
      expect(log.writeFailures).toBe(0);
      expect(fs.existsSync(`${file}.clean`)).toBe(true);
    } finally {
      release();
      mock.mockRestore();
    }
  });

  it('a log left by an unclean stop marks the next row lostOnRestart: unknown; a clean stop does not', async () => {
    const file = tmpFile();
    const a = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
    a.record(input());
    await a.flush(); // no stop(): unclean
    const b = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
    b.record(input({ sessionName: 'after' }));
    await b.stop();
    const c = new AccountChoiceShadowLog({ file, machineId: 'm1', now: () => NOW, flushMs: 0 });
    c.record(input({ sessionName: 'clean' }));
    await c.flush();
    const rows = (await readShadowRows(file)).rows;
    expect(rows.find((r) => r.sessionName === 'after')?.lostOnRestart).toBe('unknown');
    expect(rows.find((r) => r.sessionName === 'clean')?.lostOnRestart).toBeUndefined();
  });

  it('pages with a cursor (limit ≤ 500) and summarizes per day', () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ ...input({ sessionName: `s${i}` }), kind: 'placement' as const, ts: iso(NOW + i * 60_000), decisionId: `d${i}`, machineId: 'm1', differs: i % 2 === 0 }));
    const p1 = pageShadowRows(rows, { limit: 3 });
    expect(p1.rows.map((r) => r.sessionName)).toEqual(['s0', 's1', 's2']);
    const p2 = pageShadowRows(rows, { limit: 3, cursor: p1.next });
    expect(p2.rows.map((r) => r.sessionName)).toEqual(['s3', 's4', 's5']);
    expect(pageShadowRows(rows, { limit: 10_000 }).rows).toHaveLength(7);
    const days = summarizeShadowRows(rows);
    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({ placements: 7, differing: 4 });
  });
});

describe('the throttle (poolHeadroom) is wired window-aware in production', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
  it('the production throttle call spreads the window-aware options, built before it, behind the live switch', () => {
    const call = src.indexOf('quotaTracker.setPoolQuotaProvider(() => poolHeadroom(subscriptionPool.list(), {');
    expect(call).toBeGreaterThan(0);
    const callBody = src.slice(call, src.indexOf('}));', call));
    expect(callBody).toContain('...windowAwareThrottleOpts(),');
    const def = src.indexOf('const windowAwareThrottleOpts = ');
    expect(def).toBeGreaterThan(0);
    expect(def).toBeLessThan(call);
    expect(src.indexOf('const windowAwareEnabled = ')).toBeLessThan(call);
    const defBody = src.slice(def, src.indexOf(': {};', def));
    expect(defBody).toContain('windowAwareEnabled()');
    expect(defBody).toContain('windowAware: true');
    expect(defBody).toContain('breakerOpen: windowAwareDeps.breakerOpen');
  });

  it('with the options the throttle reports null for a rolled window, degraded, and the breaker', () => {
    const rolled = acct('r', { sevenDay: win(85, -0.5), windowsListed: ['sevenDay'] });
    const other = acct('o', { sevenDay: win(97, 50), windowsListed: ['sevenDay'] });
    const old = poolHeadroom([rolled, other], { nowMs: NOW });
    expect(old.weeklyPercent).toBe(85); // today's rule reads last cycle's number
    const wa = poolHeadroom([rolled, other], { nowMs: NOW, windowAware: true, breakerOpen: (id) => id === 'r' });
    expect(wa).toMatchObject({ placeable: true, weeklyPercent: null, degraded: true, rereadBreaker: 'open' });
  });
});
