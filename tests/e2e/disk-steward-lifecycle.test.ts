/**
 * E2E — Disk Steward on the production path (spec docs/specs/disk-steward.md).
 *
 * Phase 1 ("is it alive"): the REAL wiring (createDiskSteward) behind the REAL
 * AgentServer route plumbing returns 200 with a real statfs reading, not 503.
 * Test-agent rung (§Maturation plan): a REAL prune child (the built
 * dist/monitoring/diskStewardMain.js) runs against a throwaway HOME holding a
 * fake npm cache and Xcode DerivedData, and removes only what the rules allow.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createDiskSteward } from '../../src/monitoring/diskSteward/wiring.js';
import { CLEANERS, cleanupMarkDir, markCleanupOff, readCleanup } from '../../src/monitoring/diskSteward/cleanupMark.js';
import { AgentWorktreeReclaimRunner } from '../../src/monitoring/agentWorktreeReclaimRunner.js';
import { installPoolRouteGet, poolPeerFetch } from '../../src/server/poolPeerFetch.js';
import { peerAuthRefusals } from '../../src/core/peerAuthRefusals.js';

const AUTH = 'test-e2e-disk-steward';
const DIST_MAIN = path.resolve(__dirname, '../../dist/monitoring/diskStewardMain.js');

describe('Disk Steward E2E lifecycle', () => {
  let tmp: string;
  let server: AgentServer;
  let wired: ReturnType<typeof createDiskSteward>;
  let peerTargets = () => [] as Array<{ machineId: string; url: string; kind: string; allowed: boolean; ropes: Array<{ url: string; kind: string }> }>;
  const recordRopeResult = vi.fn();
  const signedPrune = vi.fn();
  let signedAck: Parameters<typeof createDiskSteward>[0]['signedAck'];

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-e2e-'));
    const stateDir = path.join(tmp, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'ds-e2e', agentName: 'DS' }));
    const state = new StateManager(stateDir);
    wired = createDiskSteward({
      readConfig: () => ({ diskSteward: {}, developmentAgent: false }),
      stateDir, agentHome: tmp, agentName: 'ds-e2e', machineId: 'm_e2e', machineName: () => 'E2E Box',
      isHolder: () => true, peers: () => peerTargets(), authToken: AUTH,
      signedAck: (...a) => signedAck?.(...a) ?? null,
      ...{ recordRopeResult },
      getTopicId: () => state.get<number>('agent-disk-topic') ?? null, setTopicId: (id) => state.set('agent-disk-topic', id),
      canCreateTopic: () => false,
    });
    const config: InstarConfig = {
      projectName: 'ds-e2e', projectDir: tmp, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.10.3',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
    };
    server = new AgentServer({ config, sessionManager: createMockSessionManager() as never, state,
      diskSteward: () => ({ steward: wired.steward, runner: wired.runner, machineId: 'm_e2e', peers: () => peerTargets(), authToken: AUTH, signedPrune, ...{ recordRopeResult } }) });
    await server.start();
  });

  afterAll(async () => {
    wired.steward.stop();
    await server.stop();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/disk-steward-lifecycle.test.ts' });
  });

  it('the live preview route passes a bounded request to the signed transport only', async () => {
    peerTargets = () => [{ machineId: 'm_other', url: 'https://fixture.invalid', kind: 'lan', allowed: true, ropes: [] }];
    signedPrune.mockResolvedValueOnce({ ok: true, status: 200, result: { status: 202, body: { runId: 'remote', dryRun: true } } });
    const dial = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected direct call'));
    try {
      const body = { machineId: 'm_other', dryRun: true, post: false, requestedBy: { topicId: 5, sessionId: 'example' } };
      const res = await request(server.getApp()).post('/disk-steward/prune').set({ Authorization: `Bearer ${AUTH}` }).send(body);
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ runId: 'remote', dryRun: true });
      expect(signedPrune).toHaveBeenCalledWith({ type: 'disk-steward-prune', ...body });
      expect(dial).not.toHaveBeenCalled();
      const wiring = fs.readFileSync(path.resolve(__dirname, '../../src/commands/server.ts'), 'utf8');
      expect(wiring).toContain('signedPrune: cmd => _meshSignedRead?.(cmd.machineId, cmd,');
      expect(wiring).toContain("'disk-steward-prune': (cmd) => applyDiskStewardPrune(");
    } finally { peerTargets = () => []; dial.mockRestore(); }
  });

  it('the production watch leaves its cleanup marks where the whole-disk measurement of any agent reads them', async () => {
    const lstat = (p: string) => { try { return fs.lstatSync(p); } catch { return null; } };
    await wired.steward.tick();
    for (const cleaner of CLEANERS) expect(readCleanup(lstat, tmp, cleaner, Date.now())).toEqual({ cleaner, state: 'off' }); // nothing is switched on in this home
    const marks = cleanupMarkDir(path.join(tmp, '.instar'));
    markCleanupOff(marks, 'work-copies', false, Date.now());
    new AgentWorktreeReclaimRunner({
      stateDir: path.join(tmp, '.instar', 'state', 'agent-worktree-reclaim'), configPath: path.join(tmp, '.instar', 'config.json'),
      processName: 'unused', mainScript: 'unused', nodePath: process.execPath, agentHome: tmp, projectDir: tmp, worktreesDir: tmp,
      githubMergeCheck: () => false, maxReaps: () => 1,
    }).markCleanupAlive();
    expect(readCleanup(lstat, tmp, 'work-copies', Date.now()).state).toBe('alive');
    expect(readCleanup(lstat, tmp, 'caches', Date.now()).state).toBe('off');
  });

  it('GET /disk-steward returns 200 with a real reading through the real server plumbing', async () => {
    await wired.steward.tick();
    const res = await request(server.getApp()).get('/disk-steward').set({ Authorization: `Bearer ${AUTH}` });
    expect(res.status).toBe(200);
    expect(res.body.measured).toBe(true);
    expect(res.body.totalBytes).toBeGreaterThan(0);
    expect(res.body.freeBytes).toBeGreaterThan(0);
    expect(res.body.thresholds.floor).toBeGreaterThan(0);
    expect(res.body.machine.name).toBe('E2E Box');
  });

  it('the live production wiring reads a peer over an admitted HTTPS connection after LAN fails, in route and scheduled paths', async () => {
    const lan = 'http://192.168.87.61:4062';
    const secure = 'https://m5.dawn-tunnel.dev';
    peerTargets = () => [{ machineId: 'm_m5', url: lan, kind: 'lan', allowed: true, ropes: [{ url: secure, kind: 'cloudflare' }] }];
    const dial = vi.fn(async (url: string) => {
      if (url === `${lan}/disk-steward`) throw new TypeError('fetch failed');
      expect(url).toBe(`${secure}/disk-steward`);
      return Response.json({ machine: { id: 'm_m5', name: 'M5 Pro' }, measured: true, freeBytes: 261_546_000_384, duePost: null });
    });
    recordRopeResult.mockClear(); vi.stubGlobal('fetch', dial);
    try {
      await wired.steward.tick();
      const res = await request(server.getApp()).get('/disk-steward?scope=pool').set({ Authorization: `Bearer ${AUTH}` });
      expect(res.status).toBe(200);
      expect(res.body.measured).toBe(true);
      expect(res.body.peers[0].status).toMatchObject({ measured: true, freeBytes: 261_546_000_384 });
      expect(dial).toHaveBeenCalledTimes(4);
      expect(recordRopeResult.mock.calls.map((c) => [c[1], c[2]])).toEqual([
        ['lan', false], ['cloudflare', true], ['lan', false], ['cloudflare', true],
      ]);
    } finally { peerTargets = () => []; vi.unstubAllGlobals(); }
  });

  it('with the signed mesh wired, the pool route shows a machine with another token and its notice is acknowledged signed', async () => {
    peerTargets = () => [{ machineId: 'm_m5', url: 'https://m5.dawn-tunnel.dev', kind: 'cloudflare', allowed: true, ropes: [] }];
    const duePost = { postId: 'm5-low', machineId: 'm_m5', nextAttemptAt: 0 };
    installPoolRouteGet(async () => ({ ok: true, status: 200, result: { ok: true, status: 200, body: JSON.stringify({ machine: { id: 'm_m5', name: 'M5 Pro' }, measured: true, duePost }) } }));
    const acked = vi.fn(async () => ({ ok: true, result: { ok: true } })); signedAck = acked;
    // The machines hold different tokens, so the bearer read is refused.
    const bearer = vi.fn(async () => Response.json({ error: 'refused' }, { status: 403 })); vi.stubGlobal('fetch', bearer);
    try {
      const res = await request(server.getApp()).get('/disk-steward?scope=pool').set({ Authorization: `Bearer ${AUTH}` });
      expect(res.status).toBe(200);
      expect(res.body.peers[0]).toMatchObject({ machineId: 'm_m5', status: { measured: true, machine: { name: 'M5 Pro' } } });
      await wired.steward.tick();
      expect(acked.mock.calls).toEqual([['m_m5', 'm5-low', 'posted']]);
      expect(bearer).not.toHaveBeenCalled();
    } finally { peerTargets = () => []; signedAck = undefined; installPoolRouteGet(null); vi.unstubAllGlobals(); }
  });

  it('a machine that refuses the token but answers signed: health says actions there are refused, not that its state is missing', async () => {
    peerAuthRefusals.resetForTesting(); // the case above has just read this machine by signed call
    peerTargets = () => [{ machineId: 'm_m5', url: 'https://m5.dawn-tunnel.dev', kind: 'cloudflare', allowed: true, ropes: [] }];
    installPoolRouteGet(async () => ({ ok: true, status: 200, result: { ok: true, status: 200, body: JSON.stringify({ machine: { id: 'm_m5', name: 'M5 Pro' }, measured: true }) } }));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Invalid auth token' }, { status: 403 })));
    const notices = async (): Promise<string[]> => {
      const res = await request(server.getApp()).get('/health').set({ Authorization: `Bearer ${AUTH}` });
      return (res.body.degradationSummary as string[]).filter((line) => line.includes('m_m5'));
    };
    try {
      const refused = await poolPeerFetch(undefined, { machineId: 'm_m5', url: 'https://m5.dawn-tunnel.dev', kind: 'cloudflare' }, '/sessions/spawn',
        { method: 'POST', headers: { Authorization: `Bearer ${AUTH}` } });
      expect(refused.status).toBe(403);
      expect(await notices()).toEqual([expect.stringContaining('pool reads leave it out')]);
      const read = await request(server.getApp()).get('/disk-steward?scope=pool').set({ Authorization: `Bearer ${AUTH}` });
      expect(read.body.peers[0]).toMatchObject({ machineId: 'm_m5', status: { measured: true } });
      expect(await notices()).toEqual([expect.stringMatching(/refused a call from this machine by the older sign-in method.*reading its state by signed call works/)]);
    } finally { peerTargets = () => []; peerAuthRefusals.recordAccepted('m_m5'); installPoolRouteGet(null); vi.unstubAllGlobals(); }
  });

  it('test-agent rung: a real prune child removes only the old Xcode-named build folder and the npm cache', () => {
    expect(fs.existsSync(DIST_MAIN)).toBe(true);
    const home = path.join(tmp, 'home');
    const npmCache = path.join(home, '.npm');
    fs.mkdirSync(path.join(npmCache, '_cacache', 'content-v2'), { recursive: true });
    fs.writeFileSync(path.join(npmCache, '_cacache', 'content-v2', 'blob'), Buffer.alloc(64 * 1024));
    const dd = path.join(home, 'Library', 'Developer', 'Xcode', 'DerivedData');
    const old = new Date(Date.now() - 3 * 86_400_000);
    const mk = (name: string, when: Date) => {
      fs.mkdirSync(path.join(dd, name, 'Logs', 'Build'), { recursive: true });
      fs.writeFileSync(path.join(dd, name, 'Build.db'), 'x');
      for (const p of [path.join(dd, name, 'Logs', 'Build'), path.join(dd, name, 'Logs'), path.join(dd, name)]) fs.utimesSync(p, when, when);
    };
    mk('App-abcdefghijklmnopqrstuvwxyzab', old);
    mk('App-bcdefghijklmnopqrstuvwxyzabc', new Date());
    mk('MyProject', old);
    const runId = 'a'.repeat(24);
    const resultPath = path.join(tmp, 'result.json');
    const input = {
      runId, agent: 'ds-e2e', agentHome: tmp, trigger: 'manual', requestedBy: null, dryRun: false,
      npmCacheMaxGiB: 0.00001, categoryBudgetMs: 120_000, measure: false, resultPath, auditPath: path.join(tmp, 'audit.jsonl'),
    };
    const npmOk = spawnSync('npm', ['--version'], { encoding: 'utf-8' }).status === 0;
    const r = spawnSync(process.execPath, [DIST_MAIN, '--run-id', runId, '--input-json', JSON.stringify(input)], {
      env: { ...process.env, HOME: home, npm_config_cache: npmCache }, encoding: 'utf-8', timeout: 180_000,
    });
    expect(r.status).toBe(0);
    const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    expect(fs.readFileSync(input.auditPath, 'utf8')).toContain('"event":"prune-run"');
    const byCat = Object.fromEntries(result.categories.map((c: { category: string }) => [c.category, c]));
    if (npmOk) {
      const blob = path.join(npmCache, '_cacache', 'content-v2', 'blob');
      // The real machine may have run npm in the last 30 minutes (another session, the verify run
      // itself): the steward then refuses on purpose. That refusal must leave the cache untouched.
      if (byCat['npm-cache'].skipped === 'npm-busy') {
        expect(byCat['npm-cache'].removedItems).toBe(0);
        expect(fs.existsSync(blob)).toBe(true);
      } else {
        expect(byCat['npm-cache'].removedItems).toBe(1);
        expect(fs.existsSync(blob)).toBe(false);
      }
    }
    if (process.platform === 'darwin') {
      const xcodeRunning = (() => { try { return /\b(xcodebuild|XCBBuildService|SourceKitService|Xcode)\b/.test(execFileSync('ps', ['-axo', 'comm'], { encoding: 'utf-8' })); } catch { return true; } })();
      if (!xcodeRunning) {
        expect(fs.existsSync(path.join(dd, 'App-abcdefghijklmnopqrstuvwxyzab'))).toBe(false);
      }
      expect(fs.existsSync(path.join(dd, 'App-bcdefghijklmnopqrstuvwxyzabc'))).toBe(true); // fresh
      expect(fs.existsSync(path.join(dd, 'MyProject'))).toBe(true); // not named by Xcode
    } else {
      expect(byCat['derived-data'].skipped).toBe('not-macos');
    }
  });
});
