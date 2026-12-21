// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildLocalVerifyService } from '../../src/localVerify/localVerifyWiring.js';
import { MainCreditBudget } from '../../src/localVerify/mainCreditBudget.js';
import { MainHealth, MAIN_VERIFY_LIMITS } from '../../src/localVerify/mainHealth.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';
import { computeVerifierVersion } from '../../src/localVerify/verifierVersion.js';
import { PROTECTED_PATH_PREFIXES } from '../../src/monitoring/greenPrAutomergeWiring.js';

const roots: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  for (const home of roots.splice(0)) {
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'proven-main-lifecycle' });
  }
});

// Use the production state writers for the last run. Every subsequent read
// goes through a new instance of the same service the server builds.
function fixture() {
  vi.useFakeTimers({ toFake: ['Date'] });
  const baselineAt = Date.now();
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-main-restart-')));
  roots.push(home);
  const stateDir = path.join(home, '.instar');
  for (const name of ['.git', '.instar', 'scripts']) fs.mkdirSync(path.join(home, name));
  fs.writeFileSync(path.join(home, 'scripts', 'safe-merge.mjs'), '// checkout marker\n');
  const repo = 'example/fixture';
  const machineId = 'm_studio';
  const mainEntry = path.resolve(__dirname, '../../src/localVerify/runVerifyMain.ts');
  const verifierVersion = computeVerifierVersion(path.dirname(mainEntry), undefined, { protectedList: PROTECTED_PATH_PREFIXES });
  const budget = new MainCreditBudget(path.join(stateDir, 'state', 'local-verify'), () => ({
    repo, machineId, verifierVersion, nodeVersion: process.version, policyHash: computePolicyHash(),
    lease: { holds: true, epoch: null, holder: machineId }, now: Date.now(),
  }));
  const health = new MainHealth(stateDir, machineId, {
    now: () => Date.now(), audit: vi.fn(), isAncestor: async () => null,
  });
  const green = 'a'.repeat(40);
  async function restart() {
    const built = buildLocalVerifyService({
      config: { enabled: true, performanceCores: false }, repo, machineId, mainEntry,
      expectedGhLogin: 'fixture', repoPath: home, stateDir, agentHome: home, reapDeps: null,
    });
    expect(built.reason).toBeNull();
    const service = built.service!;
    try {
      await service.boot();
      return { ...service.mainHealth(), recovered: service['recoveredBalance'] };
    } finally { service.shutdown(); }
  }
  return { baselineAt, budget, health, green, restart };
}

describe('production main verification after restart', () => {
  it('keeps the original clock and spent credits, then expires the balance without changing the green commit', async () => {
    const { baselineAt, budget, health, green, restart } = fixture();
    await health.onVerify(green, 'success', undefined, { oldestUnverifiedAt: null });
    expect(budget.establish(baselineAt)).toBe(true);
    vi.setSystemTime(baselineAt + 60_000);
    expect(budget.reserve(baselineAt, 0)).toBe(true);
    const expires = baselineAt + MAIN_VERIFY_LIMITS.independentBaselineMs;
    vi.setSystemTime(expires - 1);
    expect(await restart()).toMatchObject({
      state: 'healthy', lastGreenHead: green, currentMainHead: null,
      recovered: { baselineAt, credits: 1 }, localBaseline: { completedAt: null, credits: 0, due: true },
    });
    vi.setSystemTime(expires);
    expect(await restart()).toMatchObject({
      state: 'healthy', lastGreenHead: green, recovered: null,
      localBaseline: { completedAt: null, credits: 0, due: true },
    });
  });

  it('keeps a full credit count across restarts and cannot turn unknown health green', async () => {
    const { baselineAt, budget, health, green, restart } = fixture();
    expect(budget.establish(baselineAt)).toBe(true);
    const cap = MAIN_VERIFY_LIMITS.maxEqualTreeCredits;
    for (let i = 0; i < cap; i++) expect(budget.reserve(baselineAt, i)).toBe(true);
    expect(await restart()).toMatchObject({
      state: 'main-suspect', lastGreenHead: null, recovered: null,
      localBaseline: { completedAt: null, credits: 0, due: true },
    });
    // Independent health evidence is necessary. It cannot refund a spent credit.
    await health.onVerify(green, 'success', undefined, { oldestUnverifiedAt: null });
    for (let boot = 0; boot < 2; boot++) {
      expect(await restart()).toMatchObject({
        state: 'healthy', lastGreenHead: green, currentMainHead: null,
        recovered: { baselineAt, credits: cap }, localBaseline: { completedAt: null, credits: 0, due: true },
      });
    }
    expect(budget.reserve(baselineAt, cap)).toBe(false);
  });
});
