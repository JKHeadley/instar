import { afterEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HostTestRunnerSemaphore, resolveTestRunnerPaths, writeTuningFile } from '../../src/core/hostTestRunnerSemaphore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PAIRED_FIXTURES, runVerify, verifyPaths, type OrchestratorSeams, type VerifyRunInput } from '../../src/localVerify/orchestrator.js';

const roots: string[] = [];
function temp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-slot-'));
  roots.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of roots.splice(0)) SafeFsExecutor.safeRmSync(dir, {
    recursive: true, force: true, operation: 'local-verify-paired-isolation.test:cleanup',
  });
});
const a = 'a'.repeat(32);
const b = 'b'.repeat(32);
const group = 'c'.repeat(64);
const suite = { lane: 'suite', runClass: 'background', priority: 'merge-gate', budgetMs: 0 } as const;

function host(leader = true) {
  const paths = resolveTestRunnerPaths({ INSTAR_HOST_TEST_BASE_DIR: temp() });
  writeTuningFile(paths, { v: 1, enforcing: true, maxConcurrent: 2 });
  let now = Date.now();
  let alive = true;
  let groupPresent: boolean | null = true;
  const sem = new HostTestRunnerSemaphore({
    paths, env: {}, now: () => now, dfProbe: () => ({ status: 'local' }),
    gatherEvidence: () => ({ startMs: new Map(), pgid: new Map([[process.pid, leader ? process.pid : null]]) }),
    groupAlive: () => groupPresent,
    pidAlive: () => alive, signal: () => { throw new Error('Unexpected signal'); },
  });
  const acquire = (verifySlot: string) => sem.acquire({ ...suite, verifySlot });
  return {
    sem, paths, acquire,
    expire: () => { now += 86_400_000; },
    leaderExited: () => { alive = false; },
    setGroup: (present: boolean | null) => { groupPresent = present; },
    exit: () => { alive = false; groupPresent = false; },
  };
}

describe('paired host admission', () => {
  it('reserves only the complementary slot and rejects premature releases', async () => {
    const { sem, acquire, exit } = host();
    const first = await acquire(group + ':0:' + a);
    if (first.kind !== 'acquired') throw new Error('First slot unavailable');
    for (const invalid of [group + ':0:' + b, group + ':1:' + a, 'd'.repeat(64) + ':1:' + b, 'invalid']) {
      await expect(acquire(invalid)).rejects.toThrow();
    }
    await expect(sem.acquire(suite)).rejects.toThrow();
    const second = await acquire(group + ':1:' + b);
    if (second.kind !== 'acquired') throw new Error('Second slot unavailable');
    expect(sem.status().liveHolders).toHaveLength(2);
    await expect(acquire(group + ':0:' + 'd'.repeat(32))).rejects.toThrow();
    sem.release(first.id);
    expect(sem.status().liveHolders).toHaveLength(2);
    exit();
    sem.release(first.id);
    sem.release(second.id);
    expect(sem.status().liveHolders).toHaveLength(0);
  });

  it('requires proved process-group leadership before creating a paired row', async () => {
    const { acquire, sem } = host(false);
    await expect(acquire(group + ':0:' + a)).rejects.toThrow('dedicated process group');
    expect(sem.status().liveHolders).toEqual([]);
  });

  it('reserves a retired leader’s slot until the last descendant is gone', async () => {
    const h = host();
    const first = await h.acquire(group + ':0:' + a);
    if (first.kind !== 'acquired') throw new Error('First slot unavailable');
    h.leaderExited();
    h.expire();
    for (const present of [true, null]) {
      h.setGroup(present);
      h.sem.release(first.id);
      expect(h.sem.status().liveHolders).toHaveLength(1);
      await expect(h.acquire(group + ':0:' + b)).rejects.toThrow();
      await expect(h.sem.acquire(suite)).rejects.toThrow();
    }
    h.exit();
    expect(h.sem.status().liveHolders).toHaveLength(0);
    await expect(h.acquire(group + ':0:' + b)).resolves.toMatchObject({ kind: 'acquired' });
    const rows = JSON.parse(fs.readFileSync(h.paths.holders, 'utf8')).holders;
    expect(rows).toMatchObject([{ verifySlot: group + ':0:' + b }]);
  });

  it('checks configured enforcement, effective capacity and alternating turns together', () => {
    const { sem, paths } = host();
    expect(sem.pairedVerifyReady()).toBe(true);
    for (const alternate of ['observe', 'enforce'] as const) {
      writeTuningFile(paths, { v: 1, enforcing: true, maxConcurrent: 3, alternatingSuiteTurns: alternate });
      expect(sem.pairedVerifyReady()).toBe(alternate === 'observe');
    }
    writeTuningFile(paths, { v: 1, enforcing: true, maxConcurrent: 2 });
    expect(new HostTestRunnerSemaphore({ paths, env: { INSTAR_HOST_TEST_MAX: '1' } }).pairedVerifyReady()).toBe(false);
    writeTuningFile(paths, { v: 1, enforcing: true, maxConcurrent: 1 });
    expect(new HostTestRunnerSemaphore({ paths, env: { INSTAR_HOST_TEST_MAX: '2' } }).pairedVerifyReady()).toBe(false);
    writeTuningFile(paths, { v: 1, enforcing: false, maxConcurrent: 2 });
    expect(sem.pairedVerifyReady()).toBe(false);
  });

  it('keeps a live expired holder and reclaims it only on exit', async () => {
    const h = host();
    await h.acquire(group + ':0:' + a);
    h.expire();
    await expect(h.acquire(group + ':0:' + b)).rejects.toThrow();
    h.exit();
    await expect(h.acquire(group + ':0:' + b)).resolves.toMatchObject({ kind: 'acquired' });
  });

  it('refuses foreign suites, disabled enforcement, one-slot limits and unreadable holder state', async () => {
    const { sem, paths, acquire } = host();
    const ordinary = await sem.acquire(suite);
    if (ordinary.kind !== 'acquired') throw new Error('Ordinary suite unavailable');
    await expect(acquire(group + ':0:' + a)).rejects.toThrow();
    sem.release(ordinary.id);
    for (const settings of [{ enforcing: false, maxConcurrent: 2 }, { enforcing: true, maxConcurrent: 1 }]) {
      writeTuningFile(paths, { v: 1, ...settings });
      await expect(acquire(group + ':0:' + a)).rejects.toThrow();
    }
    writeTuningFile(paths, { v: 1, enforcing: true, maxConcurrent: 2 });
    fs.writeFileSync(paths.holders, '{');
    await expect(acquire(group + ':0:' + a)).rejects.toThrow();
    expect(fs.readFileSync(paths.holders, 'utf8')).toBe('{');
  });
});

describe('paired run setup', () => {
  it('recognizes the installed shared browser lock and mock port assignments', () => {
    for (const [file, digest] of Object.entries(PAIRED_FIXTURES)) {
      const bytes = fs.readFileSync(path.resolve(__dirname, '../..', file));
      expect(crypto.createHash('sha256').update(bytes).digest('hex'), file).toBe(digest);
    }
  });

  it('uses distinct working paths for identical heads', () => {
    const home = temp();
    const first = verifyPaths(home, group.slice(0, 40), { attemptId: a });
    const second = verifyPaths(home, group.slice(0, 40), { attemptId: b });
    for (const name of ['runDir', 'bare', 'reportsDir', 'durationsPath', 'keptListFile'] as const) {
      expect(first[name]).not.toBe(second[name]);
    }
  });

  it('refuses missing private roots and uncertain admission before writes', async () => {
    const input = { slotId: 0, agentHome: temp() } as VerifyRunInput;
    const holdPairedSlot = vi.fn(async () => null);
    const seams = { holdPairedSlot, log: vi.fn() } as unknown as OrchestratorSeams;
    expect((await runVerify(input, seams)).kind).toBe('invalid');
    expect(holdPairedSlot).not.toHaveBeenCalled();
    expect((await runVerify({ ...input, attemptId: a }, seams)).kind).toBe('requeue');
    expect(fs.readdirSync(input.agentHome)).toEqual([]);
  });

  it('releases the host slot even when the private attempt was already claimed', async () => {
    const input = { slotId: 1, agentHome: temp(), headSha: group.slice(0, 40), attemptId: b } as VerifyRunInput;
    const p = verifyPaths(input.agentHome, input.headSha, input);
    fs.mkdirSync(p.reportsDir, { recursive: true });
    const release = vi.fn();
    const seams = { holdPairedSlot: async () => release } as unknown as OrchestratorSeams;
    await expect(runVerify(input, seams)).rejects.toThrow('attempt claim refused');
    expect(release).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(p.reportsDir)).toBe(true);
  });
});
