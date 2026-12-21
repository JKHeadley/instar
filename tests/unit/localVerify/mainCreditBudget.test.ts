import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { MainCreditBudget, type MainCreditRuntime } from '../../../src/localVerify/mainCreditBudget.js';
import { MAIN_VERIFY_LIMITS } from '../../../src/localVerify/mainHealth.js';

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, {
    recursive: true, force: true, operation: 'mainCreditBudget.test.ts',
  });
});

const baselineAt = Date.parse('2026-12-21T12:00:00.000Z');
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'main-credit-'));
  dirs.push(dir);
  const runtime: MainCreditRuntime = {
    repo: 'owner/project', policyHash: 'e'.repeat(64), machineId: 'studio',
    verifierVersion: 'vh3:fixture', nodeVersion: process.version, now: baselineAt + 100,
    lease: { holds: true, holder: 'studio', epoch: 5 },
  };
  const open = () => new MainCreditBudget(dir, () => runtime);
  return { runtime, open, file: path.join(dir, 'main-credit-budget.json'), budget: open() };
}

describe('main credit age and spending across coordinator restarts', () => {
  it('keeps the original clock and spent count when the health commit never happens', () => {
    const { budget, open, runtime } = fixture();
    expect(budget.recover()).toBeNull();
    expect(budget.establish(baselineAt)).toBe(true);
    expect(budget.reserve(baselineAt, 0)).toBe(true);
    // Lose the process here, before health, trust or a receipt is written.
    runtime.lease.epoch = 10;
    runtime.now += 15_000;
    expect(open().recover()).toEqual({ baselineAt, credits: 1 });
    expect(open().establish(baselineAt)).toBe(false);
    expect(open().reserve(baselineAt, 0)).toBe(false);
    expect(open().reserve(baselineAt + 1, 1)).toBe(false);
    for (let spent = 1; spent < MAIN_VERIFY_LIMITS.maxEqualTreeCredits; spent++) {
      expect(open().reserve(baselineAt, spent)).toBe(true);
    }
    expect(open().reserve(baselineAt, MAIN_VERIFY_LIMITS.maxEqualTreeCredits)).toBe(false);
    expect(open().recover()).toEqual({ baselineAt, credits: MAIN_VERIFY_LIMITS.maxEqualTreeCredits });
    expect(open().establish(runtime.now)).toBe(true);
    expect(budget.recover()).toEqual({ baselineAt: runtime.now, credits: 0 });
  });

  it('migrates only validated live inputs and never lowers the stored count', () => {
    const { budget, open } = fixture();
    for (const bad of [null, NaN, baselineAt + 101, -1]) expect(budget.reserve(bad, 0)).toBe(false);
    for (const bad of [-1, 0.5, NaN, Infinity, MAIN_VERIFY_LIMITS.maxEqualTreeCredits]) {
      expect(budget.reserve(baselineAt, bad)).toBe(false);
    }
    expect(budget.reserve(baselineAt, 1)).toBe(true);
    expect(open().recover()).toEqual({ baselineAt, credits: 2 });
    expect(budget.reserve(baselineAt, 3)).toBe(true);
    expect(open().recover()).toEqual({ baselineAt, credits: 4 });
    expect(budget.reserve(baselineAt, 2)).toBe(false);
  });

  it('accepts a verified legacy receipt only until this installation has used its own budget', () => {
    const { budget, open, runtime, file } = fixture();
    expect(budget.compatible(baselineAt, 1)).toBe(true);
    expect(budget.compatible(runtime.now + 1, 1)).toBe(false);
    expect(budget.compatible(baselineAt, -1)).toBe(false);
    expect(budget.compatible(baselineAt, MAIN_VERIFY_LIMITS.maxEqualTreeCredits + 1)).toBe(false);
    expect(budget.reserve(baselineAt, 1)).toBe(true);
    expect(open().compatible(baselineAt, 2)).toBe(true);
    expect(open().compatible(baselineAt, 1)).toBe(false);
    expect(open().compatible(baselineAt, 3)).toBe(false);
    expect(open().compatible(baselineAt + 1, 2)).toBe(false);
    fs.renameSync(file, file + '.lost');
    expect(open().compatible(baselineAt, 2)).toBe(false);
    expect(open().reserve(baselineAt, 0)).toBe(false);
  });

  it('refuses to read or replace an interrupted debit while another process holds the lock', () => {
    const { budget, open, runtime, file } = fixture();
    expect(budget.establish(baselineAt)).toBe(true);
    const lock = new Database(path.join(path.dirname(file), 'main-credit-budget.lock.sqlite'));
    try {
      lock.exec('BEGIN IMMEDIATE');
      const next = open();
      expect(next.compatible(baselineAt, 0)).toBe(false);
      expect(next.recover()).toBeNull();
      expect(next.reserve(baselineAt, 0)).toBe(false);
      expect(fs.existsSync(file + '.pending')).toBe(false);
      fs.writeFileSync(file + '.pending', 'in progress');
      runtime.lease.epoch = 6;
      expect(next.establish(runtime.now)).toBe(false);
      expect(next.invalidate()).toBe(false);
      expect(fs.readFileSync(file + '.pending', 'utf8')).toBe('in progress');
    } finally { lock.close(); }
    expect(open().compatible(baselineAt, 0)).toBe(false);
    expect(open().establish(runtime.now)).toBe(true);
    expect(open().compatible(runtime.now, 0)).toBe(true);
  });

  it('keeps the lock until the pending debit becomes durable', () => {
    const { budget, runtime, file, open } = fixture();
    expect(budget.establish(baselineAt)).toBe(true);
    const rename = fs.renameSync;
    const attempts: boolean[] = [];
    vi.spyOn(fs, 'renameSync').mockImplementationOnce((source, destination) => {
      attempts.push(open().invalidate(), open().establish(runtime.now), open().reserve(baselineAt, 0));
      rename(source, destination);
    });
    expect(budget.reserve(baselineAt, 0)).toBe(true);
    expect(attempts).toEqual([false, false, false]);
    expect(fs.existsSync(file + '.pending')).toBe(false);
    expect(open().compatible(baselineAt, 1)).toBe(true);
  });

  it('refuses a future write and expires at the age limit including the last millisecond', () => {
    const { budget, runtime } = fixture();
    expect(budget.establish(baselineAt)).toBe(true);
    runtime.now--;
    expect(budget.recover()).toBeNull();
    runtime.now = baselineAt + MAIN_VERIFY_LIMITS.independentBaselineMs - 1;
    expect(budget.reserve(baselineAt, 0)).toBe(true);
    runtime.now++;
    expect(budget.recover()).toBeNull();
    expect(budget.reserve(baselineAt, 1)).toBe(false);
    expect(budget.establish(baselineAt)).toBe(false);
  });

  it.each(['repo', 'policyHash', 'machineId', 'nodeVersion', 'verifierVersion'] as const)(
    'rejects a changed %s', field => {
      const { runtime, budget, open } = fixture();
      expect(budget.establish(baselineAt)).toBe(true);
      runtime[field] += '-changed';
      runtime.lease.holder = runtime.machineId;
      expect(open().recover()).toBeNull();
      expect(open().reserve(baselineAt, 0)).toBe(false);
    },
  );

  it('keeps standalone and leased budgets separate, and rejects lost or older leases', () => {
    const { runtime, budget, open } = fixture();
    expect(budget.establish(baselineAt)).toBe(true);
    const lease = runtime.lease;
    for (const change of [{ epoch: 4 }, { holder: 'other' }, { epoch: null }, { holds: false }, { unreadable: true }]) {
      runtime.lease = { ...lease, ...change };
      expect(open().recover()).toBeNull();
      expect(open().reserve(baselineAt, 0)).toBe(false);
    }
    const standalone = fixture();
    standalone.runtime.lease.epoch = null;
    expect(standalone.budget.establish(baselineAt)).toBe(true);
    expect(standalone.open().reserve(baselineAt, 0)).toBe(true);
    standalone.runtime.lease.epoch = 1;
    expect(standalone.open().recover()).toBeNull();
  });

  it('requires a later full run after repeat-retry invalidation', () => {
    const { budget, open, runtime } = fixture();
    expect(budget.establish(baselineAt)).toBe(true);
    expect(budget.invalidate()).toBe(true);
    expect(open().compatible(baselineAt, 0)).toBe(false);
    expect(open().recover()).toBeNull();
    expect(open().reserve(baselineAt, 0)).toBe(false);
    expect(open().establish(baselineAt)).toBe(false);
    runtime.now++;
    expect(open().establish(runtime.now)).toBe(true);
  });

  it('does not migrate a damaged balance or trust a modified count', () => {
    const { budget, open, file } = fixture();
    expect(budget.reserve(baselineAt, 2)).toBe(true);
    const json = fs.readFileSync(file, 'utf8');
    for (const malformed of [json.replace('"credits":3', '"credits":0'), json.slice(0, -1), '{}', 'null', '']) {
      fs.writeFileSync(file, malformed);
      expect(open().compatible(baselineAt, 3)).toBe(false);
      expect(open().recover()).toBeNull();
      expect(open().reserve(baselineAt, 0)).toBe(false);
    }
  });

  it('leaves a failed replacement visible and refuses the old balance until a fresh run', () => {
    const { runtime, budget, open, file } = fixture();
    expect(budget.establish(baselineAt)).toBe(true);
    vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('interrupted'); });
    expect(budget.reserve(baselineAt, 0)).toBe(false);
    expect(fs.existsSync(file + '.pending')).toBe(true);
    expect(open().compatible(baselineAt, 0)).toBe(false);
    expect(open().recover()).toBeNull();
    expect(open().reserve(baselineAt, 0)).toBe(false);
    expect(open().establish(runtime.now)).toBe(true);
    expect(open().recover()).toEqual({ baselineAt: runtime.now, credits: 0 });
  });
});
