// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Integration: a real SubscriptionPool, a real factory-built Codex provider and a real
 * child process (a stand-in `codex` binary that records the CODEX_HOME it was given).
 *
 * Proves the whole path the server wires: pool reading → picker → late-bound source →
 * provider → child env. fb-feb1652a-948: internal checks stayed on a walled ambient
 * login while other enrolled Codex accounts had room.
 */

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SubscriptionPool, pickInternalCallAccount } from '../../src/core/SubscriptionPool.js';
import { buildIntelligenceProvider } from '../../src/core/intelligenceProviderFactory.js';
import type { CodexCallSample } from '../../src/core/CodexCliIntelligenceProvider.js';
import type { IntelligenceOptions } from '../../src/core/types.js';
import {
  recordInternalCodexCall,
  resolveInternalCodexAccount,
  setInternalCodexAccountSource,
} from '../../src/core/internalCodexAccount.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { getHostSpawnSemaphore, _resetHostSpawnSemaphoreForTest } from '../../src/core/hostSpawnSemaphore.js';

const FUTURE = new Date(Date.now() + 3 * 24 * 3600_000).toISOString();

describe('internal Codex calls run on the account with the most room (real pool, real child)', () => {
  let dir: string;
  let record: string;
  let codexBin: string;
  let pool: SubscriptionPool;
  const savedExecJson = process.env.INSTAR_CODEX_EXEC_JSON;
  const savedHome = process.env.CODEX_HOME;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-room-int-'));
    record = path.join(dir, 'codex-home.txt');
    codexBin = path.join(dir, 'codex');
    // Stand-in codex: records which login home it ran under, answers like a judgment call.
    fs.writeFileSync(codexBin, `#!/bin/sh\nprintf '%s' "$CODEX_HOME" > '${record}'\ncat >/dev/null\necho ok\n`);
    fs.chmodSync(codexBin, 0o755);
    process.env.INSTAR_CODEX_EXEC_JSON = '0';
    delete process.env.CODEX_HOME;
    // The stand-in child goes through the real spawn-cap funnel. Give it a holder
    // file of its own: the host-wide file is shared with the live agent, whose
    // sessions can saturate the cap and time this fixture out (acquire-timeout).
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    _resetHostSpawnSemaphoreForTest();
    expect(getHostSpawnSemaphore().status().holdersPath).toBe(path.join(dir, '.instar', 'host-spawn-holders.json'));

    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    pool = new SubscriptionPool({ stateDir: path.join(dir, '.instar'), machineId: 'm-test' });
    for (const [id, pct] of [['dawn', 100], ['amrch', 90], ['justin', 1]] as const) {
      const home = path.join(dir, `.codex-${id}`);
      fs.mkdirSync(home, { recursive: true });
      pool.addFixture({ id, nickname: id, email: `${id}@example.test`, provider: 'openai', framework: 'codex-cli', configHome: home });
      pool.update(id, { lastQuota: { sevenDay: { utilizationPct: pct, resetsAt: FUTURE } } });
    }
  });

  afterEach(() => setInternalCodexAccountSource(null));

  afterAll(() => {
    vi.restoreAllMocks();
    _resetHostSpawnSemaphoreForTest();
    if (savedExecJson === undefined) delete process.env.INSTAR_CODEX_EXEC_JSON;
    else process.env.INSTAR_CODEX_EXEC_JSON = savedExecJson;
    if (savedHome === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = savedHome;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/internal-codex-account-room cleanup' });
  });

  function provider() {
    const p = buildIntelligenceProvider({
      framework: 'codex-cli',
      binaryPath: codexBin,
      resolveExecJson: () => false,
      resolveAccount: resolveInternalCodexAccount,
    });
    expect(p).not.toBeNull();
    return p!;
  }

  it('the child runs under the roomiest account, not the walled one or the ambient login', async () => {
    setInternalCodexAccountSource(() => pickInternalCallAccount(pool.list(), 'codex-cli'));
    await provider().evaluate('is this fine?');
    expect(fs.readFileSync(record, 'utf8')).toBe(path.join(dir, '.codex-justin'));
  });

  it('a new reading is honored on the very next call (live pool, not a snapshot)', async () => {
    setInternalCodexAccountSource(() => pickInternalCallAccount(pool.list(), 'codex-cli'));
    pool.update('justin', { lastQuota: { sevenDay: { utilizationPct: 100, resetsAt: FUTURE } } });
    await provider().evaluate('and now?');
    expect(fs.readFileSync(record, 'utf8')).toBe(path.join(dir, '.codex-amrch'));
    pool.update('justin', { lastQuota: { sevenDay: { utilizationPct: 1, resetsAt: FUTURE } } });
  });

  it('passes the soonest-reset home to the actual child, then moves on when it is full', async () => {
    const measuredAt = new Date().toISOString();
    const soon = new Date(Date.now() + 3600_000).toISOString();
    setInternalCodexAccountSource(() => pickInternalCallAccount(pool.list(), 'codex-cli'));
    try {
      pool.update('amrch', { lastQuota: { measuredAt, sevenDay: { utilizationPct: 70, resetsAt: soon } } });
      pool.update('justin', { lastQuota: { measuredAt, sevenDay: { utilizationPct: 1, resetsAt: FUTURE } } });
      await provider().evaluate('use expiring allowance');
      expect(fs.readFileSync(record, 'utf8')).toBe(path.join(dir, '.codex-amrch'));
      pool.update('amrch', { lastQuota: { measuredAt, sevenDay: { utilizationPct: 100, resetsAt: soon } } });
      await provider().evaluate('continue on an account with room');
      expect(fs.readFileSync(record, 'utf8')).toBe(path.join(dir, '.codex-justin'));
    } finally {
      pool.update('amrch', { lastQuota: { sevenDay: { utilizationPct: 90, resetsAt: FUTURE } } });
    }
  });

  it('a check that ran out of time moves the next one, and two logins bring the light model', async () => {
    const seen: CodexCallSample[] = [];
    const models: Array<{ model: string; fastPaused?: true }> = [];
    const bin = path.join(dir, 'codex-args');
    fs.writeFileSync(bin, `#!/bin/sh\nprintf '%s' "$CODEX_HOME" > '${record}'\nprintf '%s ' "$@" > '${record}.args'\ncat >/dev/null\necho ok\n`);
    fs.chmodSync(bin, 0o755);
    const p = buildIntelligenceProvider({ framework: 'codex-cli', binaryPath: bin, resolveExecJson: () => false,
      resolveAccount: resolveInternalCodexAccount, onCallObserved: (s) => { seen.push(s); recordInternalCodexCall(s); } })!;
    const ask = (extra: IntelligenceOptions = {}) => p.evaluate('is this fine?', { model: 'balanced', onModel: (m) => models.push(m), ...extra });
    const home = () => path.basename(fs.readFileSync(record, 'utf8'));
    setInternalCodexAccountSource((isHeld) => pickInternalCallAccount(pool.list().filter((a) => !isHeld(a.id)), 'codex-cli'));
    await ask();
    expect(home()).toBe('.codex-justin');
    const model = seen[0].shortCheckModel!;
    expect(model).toBe(models[0].model);
    await ask({ timeoutMs: 120_000 });
    expect(seen[1].shortCheckModel).toBeUndefined();

    recordInternalCodexCall({ accountId: 'justin', latencyMs: 30_000, ok: false, timedOut: true, shortCheckModel: model });
    await ask();
    expect(home()).toBe('.codex-amrch');
    await ask({ timeoutMs: 120_000 });
    expect(home()).toBe('.codex-justin');

    recordInternalCodexCall({ accountId: 'amrch', latencyMs: 30_000, ok: false, timedOut: true, shortCheckModel: model });
    await ask();
    const light = models.at(-1)!;
    expect(light.fastPaused).toBe(true);
    expect(light.model).not.toBe(model);
    expect(fs.readFileSync(`${record}.args`, 'utf8')).toContain(light.model);
    await ask({ strictModelPin: true, model: model as IntelligenceOptions['model'] });
    expect(models.at(-1)).toMatchObject({ model });
    expect(models.at(-1)!.fastPaused).toBeUndefined();
  });

  it('switched off (no source) ⇒ the ambient login, exactly as before', async () => {
    await provider().evaluate('off?');
    expect(fs.readFileSync(record, 'utf8')).toBe('');
  });
});
