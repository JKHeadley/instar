import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';

import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  HostSpawnSemaphore, _resetHostSpawnSemaphoreForTest, configureHostSpawnSemaphore, getHostSpawnSemaphore,
  startHostSpawnDeclarationHeartbeat,
} from '../../src/core/hostSpawnSemaphore.js';
import { createRoutes } from '../../src/server/routes.js';

/**
 * docs/specs/host-wide-spawn-cap.md — the two-process pair over the production wiring:
 * one HOME, two "agents" (this process's singleton configured like server.ts, caps 8 and 14,
 * `developmentAgent` unset), one holders file, one caps file. The incident shape (A fills the
 * host, B's reply still gets a slot) and its negative control.
 */

const GiB = 1024 ** 3;
interface TestServer { url: string; close: () => Promise<void> }
function listen(app: express.Express): Promise<TestServer> {
  return new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

describe('Host-wide spawn cap — lifecycle (E2E over HTTP, two processes on one host)', () => {
  let server: TestServer;
  let fixtureHome: string;
  let restoreHome: (() => void) | undefined;
  /** The PEER process (cap 14): a second semaphore on the same files. Its pid must look ALIVE to the
   *  real liveness check the singleton uses, so it borrows this test's parent process pid. */
  let peer: HostSpawnSemaphore;
  const PEER_PID = process.ppid;

  beforeEach(async () => {
    fixtureHome = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-cap-host-e2e-'));
    const home = vi.spyOn(os, 'homedir').mockReturnValue(fixtureHome);
    restoreHome = () => home.mockRestore();
    _resetHostSpawnSemaphoreForTest();
    fs.mkdirSync(path.join(fixtureHome, '.instar', 'logs'), { recursive: true });
    // Mirror server.ts: this process is the cap-8 agent ("luna"), developmentAgent unset, reservation on.
    configureHostSpawnSemaphore({
      maxConcurrent: 8,
      interactivePriority: { enabled: true, ri: 2, rb: 2 },
      sharedCap: { agentId: 'luna', instarVersion: '1.3.2147', totalMemBytes: 128 * GiB, heartbeatMs: 60_000 },
    });
    startHostSpawnDeclarationHeartbeat();
    // The peer agent ("echo", cap 14) on the same host files.
    const holdersPath = path.join(fixtureHome, '.instar', 'host-spawn-holders.json');
    peer = new HostSpawnSemaphore({
      holdersPath, cap: 14, isPathHostLocal: () => true,
      interactivePriority: { enabled: true, ri: 2, rb: 2 },
      sharedCap: { agentId: 'echo', instarVersion: '1.3.2147', source: 'config', pid: PEER_PID, bootId: 'peerbootxxxx', totalMemBytes: 128 * GiB, heartbeatMs: 60_000 },
    });
    peer.declare();
    const app = express();
    app.use(express.json());
    const ctx: any = { config: { authToken: 'test', projectName: 'luna', stateDir: path.join(fixtureHome, '.instar'), port: 0 }, startTime: new Date() };
    app.use(createRoutes(ctx));
    server = await listen(app);
  });

  afterEach(async () => {
    _resetHostSpawnSemaphoreForTest();
    try { await server?.close(); } finally {
      restoreHome?.();
      SafeFsExecutor.safeRmSync(fixtureHome, { recursive: true, force: true, operation: 'tests/e2e/host-wide-spawn-cap-lifecycle.test.ts:fixture-cleanup' });
    }
  });

  it('FEATURE IS ALIVE: /spawn-limiter reports the HOST view — the cap-8 agent enforces 14 because its peer declared 14', async () => {
    const res = await fetch(server.url + '/spawn-limiter');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ effectiveCap: 14, ownCap: 8, cap: 14, effectiveCapSource: 'declarations', ceiling: 64, hostCeiling: 64 });
    expect(body.setBy).toEqual({ agentId: 'echo', pid: PEER_PID });
    expect(body.declarations).toBe(2);
    expect(body.reservation).toEqual({ ri: 2, rb: 2, state: 'full' });
    expect(body.certified).toBe(true);
    expect(fs.existsSync(path.join(fixtureHome, '.instar', 'host-spawn-caps.json'))).toBe(true);
  });

  it('THE INCIDENT, FIXED: the peer fills 12 background slots; the cap-8 agent\'s reply still gets a slot (bug-fix evidence)', async () => {
    let filled = 0;
    for (let i = 0; i < 14; i++) if (peer.acquire(`echo-bg-${i}`, 'background')) filled++;
    expect(filled).toBe(12); // cap 14 − ri 2: the reserve holds two slots back
    expect(peer.tryAcquire('echo-bg-more', 'background').reason).toBe('lane-ceiling');
    // Before this change the cap-8 agent read 12 ≥ 8 and refused everything, replies included.
    const mine = getHostSpawnSemaphore();
    expect(mine.tryAcquire('luna-reply-1', 'interactive')).toEqual({ ok: true });
    expect(mine.tryAcquire('luna-reply-2', 'interactive')).toEqual({ ok: true });
    expect(mine.tryAcquire('luna-bg', 'background').reason).toBe('cap-full'); // 14 of 14 held now
    const body = await (await fetch(server.url + '/spawn-limiter')).json();
    expect(body.liveHolders).toBe(14);
    expect(body.saturated).toBe(true);
    expect(body.liveInteractive).toBe(2);
  });

  it('NEGATIVE CONTROL: with the shared cap off (kill switch) the cap-8 agent is back to its own number and reports it', async () => {
    _resetHostSpawnSemaphoreForTest();
    configureHostSpawnSemaphore({
      maxConcurrent: 8, interactivePriority: { enabled: true, ri: 2, rb: 2 },
      sharedCap: { agentId: 'luna', instarVersion: '1.3.2147', enforces: 'own', totalMemBytes: 128 * GiB },
    });
    for (let i = 0; i < 12; i++) peer.acquire(`echo-bg-${i}`, 'background');
    const mine = getHostSpawnSemaphore();
    expect(mine.tryAcquire('luna-reply', 'interactive').reason).toBe('cap-full');
    const body = await (await fetch(server.url + '/spawn-limiter')).json();
    expect(body.effectiveCapSource).toBe('own:kill-switch');
  });

  it('MIXED-VERSION CONTROL: a holder from a process with no declaration makes the host `shared:uncertified` with a partial reservation (value unchanged)', async () => {
    const holdersPath = path.join(fixtureHome, '.instar', 'host-spawn-holders.json');
    // An older-version process on this host: it holds a slot in the shared file but never declares.
    // Its pid must be a LIVE pid with no row (this process and the peer both have rows), so the
    // holder is written as that version would have written it, under pid 1 (always alive).
    expect(peer.acquire('echo-1')).toBe(true); // the file exists with a declared holder
    const file = JSON.parse(fs.readFileSync(holdersPath, 'utf-8')) as { version: 1; holders: Array<Record<string, unknown>> };
    file.holders.push({ id: 'legacy-bg', pid: 1, hostname: os.hostname(), heartbeat: Date.now() });
    fs.writeFileSync(holdersPath, JSON.stringify(file));
    const body = await (await fetch(server.url + '/spawn-limiter')).json();
    expect(body.effectiveCap).toBe(14); // the VALUE is unchanged
    expect(body.effectiveCapSource).toBe('shared:uncertified');
    expect(body.certified).toBe(false);
    expect(body.undeclaredHolderPids).toEqual([1]);
    expect(body.reservation).toEqual({ ri: 2, rb: 2, state: 'partial' });
    // The older process ends: its holder leaves the file (a release, as that version wrote it).
    const cleared = JSON.parse(fs.readFileSync(holdersPath, 'utf-8')) as { version: 1; holders: Array<{ id: string }> };
    cleared.holders = cleared.holders.filter((h) => h.id !== 'legacy-bg');
    fs.writeFileSync(holdersPath, JSON.stringify(cleared));
    const after = await (await fetch(server.url + '/spawn-limiter')).json();
    expect(after.effectiveCapSource).toBe('declarations');
    expect(after.certified).toBe(true);
  });

  it('a lowered operator ceiling reaches the peer through the shared files', async () => {
    const r = await fetch(server.url + '/spawn-limiter', { method: 'PATCH', headers: { 'content-type': 'application/json', 'X-Instar-AgentId': 'luna' }, body: JSON.stringify({ operatorCeiling: 10 }) });
    expect(r.status).toBe(200);
    expect(peer.sharedView()!.effectiveCap).toBe(10);
    expect(peer.sharedView()!.effectiveCapSource).toBe('operator-ceiling');
  });

  it('a corrupt holders file is refused, quarantined, and the audit log records it', async () => {
    const holdersPath = path.join(fixtureHome, '.instar', 'host-spawn-holders.json');
    expect(peer.acquire('echo-1')).toBe(true);
    fs.writeFileSync(holdersPath, '{ corrupt');
    const mine = getHostSpawnSemaphore();
    expect(mine.tryAcquire('luna-x').reason).toBe('holders-unreadable');
    expect(fs.existsSync(path.join(fixtureHome, '.instar', 'host-spawn-recount.json'))).toBe(true);
    expect(mine.tryAcquire('luna-y').reason).toBe('recount');
    // The peer's next lock entry re-asserts its slot and closes the window; luna is then admitted.
    expect(peer.tryAcquire('echo-2')).toEqual({ ok: true });
    expect(mine.tryAcquire('luna-z')).toEqual({ ok: true });
    const body = await (await fetch(server.url + '/spawn-limiter')).json();
    expect(body.liveHolders).toBe(3);
  });
});
