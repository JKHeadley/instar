/**
 * Integration ("feature-alive") tests for the Multi-Machine Session Pool API
 * (spec §L2): GET /pool + PATCH /pool/machines/:id. Stands up the real router
 * with a minimal RouteContext (machinePoolRegistry + a coordinator stub exposing
 * getSyncStatus + managers.identityManager) and drives it over HTTP.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { MachinePoolRegistry, captureHardware } from '../../src/core/MachinePoolRegistry.js';
import type { MachineIdentity } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { write409Evidence } from '../../src/lifeline/TelegramPollOwnerLease.js';

function identity(machineId: string, name: string, platform = 'darwin-arm64'): MachineIdentity {
  return { machineId, signingPublicKey: 'sk', encryptionPublicKey: 'ek', name, platform, createdAt: new Date().toISOString(), capabilities: ['sessions'] };
}

interface Server { url: string; close: () => Promise<void>; }
async function listen(app: express.Express): Promise<Server> {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

describe('Session Pool API — GET /pool + PATCH /pool/machines/:id (§L2)', () => {
  let dir: string;
  let idMgr: MachineIdentityManager;
  let registry: MachinePoolRegistry;
  let server: Server;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pool-routes-'));
    idMgr = new MachineIdentityManager(path.join(dir, '.instar'));
    idMgr.registerMachine(identity('m_a', 'mac-mini'), 'awake'); // → nickname "Mac Mini"
    idMgr.registerMachine(identity('m_b', 'laptop'), 'standby'); // → "Laptop"
    idMgr.recordSelfHardware('m_a', captureHardware('1.3.75'));

    registry = new MachinePoolRegistry({
      listMachines: () =>
        idMgr.getActiveMachines().map(({ machineId, entry }) => ({
          machineId,
          nickname: entry.nickname,
          hardware: entry.hardware,
        })),
      clockSkewToleranceMs: 300_000,
      failoverThresholdMs: 60_000,
    });
    // m_a has sent a heartbeat (online); m_b has not.
    registry.recordHeartbeat({ machineId: 'm_a', selfReportedLastSeen: new Date().toISOString(), loadAvg: 1.2 });

    const coordinator: any = {
      getSyncStatus: () => ({ enabled: true, role: 'awake', leaseHolder: 'm_a', leaseEpoch: 3, holdsLease: true, splitBrainState: 'clear', protocolVersion: 1, awakeMachineCount: 1, awakeMachineCountSource: 'lease-live' }),
      managers: { identityManager: idMgr },
    };
    const ctx: any = {
      config: { authToken: 'test', stateDir: dir, port: 0 },
      stateDir: dir,
      coordinator,
      machinePoolRegistry: registry,
    };
    const app = express();
    app.use(express.json());
    app.use(createRoutes(ctx));
    server = await listen(app);
  });
  afterEach(async () => {
    await server.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/pool-routes.test.ts' });
  });

  async function api(p: string, init?: RequestInit) {
    const res = await fetch(server.url + p, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  }

  it('GET /pool is alive: 200 with router holder + machine capacities (nickname, hardware, liveness)', async () => {
    const r = await api('/pool');
    expect(r.status).toBe(200);
    expect(r.body.enabled).toBe(true);
    expect(r.body.router.holder).toBe('m_a');
    expect(r.body.router.holdsLease).toBe(true);
    // machine-coherence-guard §5b — the awake count carries its source tag through /pool.
    expect(r.body.router.awakeMachineCount).toBe(1);
    expect(r.body.router.awakeMachineCountSource).toBe('lease-live');
    const byId = Object.fromEntries(r.body.machines.map((m: any) => [m.machineId, m]));
    expect(byId.m_a.nickname).toBe('Mac Mini');
    expect(byId.m_a.online).toBe(true);
    expect(byId.m_a.hardware.cpuCores).toBeGreaterThan(0);
    expect(byId.m_a.clockSkewStatus).toBe('ok');
    expect(byId.m_b.nickname).toBe('Laptop');
    expect(byId.m_b.online).toBe(false); // never sent a heartbeat
    // WS4.2 contract: the dashboard's per-machine empty-state strip consumes
    // nickname + online + selfReportedLastSeen — lock the last-seen field for
    // a machine that HAS heartbeated, so "not reachable — last seen <t>" can
    // always be rendered honestly.
    expect(typeof byId.m_a.selfReportedLastSeen).toBe('string');
  });

  it('GET /pool/poller-count is alive: exactly one polling machine → ok (B5, Decision 11)', async () => {
    // Both online; m_a is the poller, m_b is not.
    registry.recordHeartbeat({ machineId: 'm_a', selfReportedLastSeen: new Date().toISOString(), pollingActive: true });
    registry.recordHeartbeat({ machineId: 'm_b', selfReportedLastSeen: new Date().toISOString(), pollingActive: false });
    const r = await api('/pool/poller-count');
    expect(r.status).toBe(200);
    expect(r.body.enabled).toBe(true);
    expect(r.body.verdict).toBe('ok');
    expect(r.body.activePollers).toBe(1);
  });

  it('GET /pool/poller-count: a dark peer → indeterminate, NEVER a false silence (B5)', async () => {
    // m_a online + not polling; m_b never heartbeated (dark) → can't confirm the count.
    registry.recordHeartbeat({ machineId: 'm_a', selfReportedLastSeen: new Date().toISOString(), pollingActive: false });
    const r = await api('/pool/poller-count');
    expect(r.status).toBe(200);
    expect(r.body.verdict).toBe('indeterminate');
    expect(r.body.hasVisibilityGap).toBe(true);
  });

  it('GET /pool/poller-count: this lifeline saw a recent 409 → dual even with one visible poller', async () => {
    registry.recordHeartbeat({ machineId: 'm_a', selfReportedLastSeen: new Date().toISOString(), pollingActive: true });
    registry.recordHeartbeat({ machineId: 'm_b', selfReportedLastSeen: new Date().toISOString(), pollingActive: false });
    write409Evidence(dir, 3, Date.now());
    const r = await api('/pool/poller-count');
    expect(r.status).toBe(200);
    expect(r.body.verdict).toBe('dual');
  });

  it('GET /pool/poller-count: 409 evidence cleared by a successful poll → back to ok', async () => {
    registry.recordHeartbeat({ machineId: 'm_a', selfReportedLastSeen: new Date().toISOString(), pollingActive: true });
    registry.recordHeartbeat({ machineId: 'm_b', selfReportedLastSeen: new Date().toISOString(), pollingActive: false });
    write409Evidence(dir, 0, Date.now());
    const r = await api('/pool/poller-count');
    expect(r.body.verdict).toBe('ok');
  });

  it('PATCH /pool/machines/:id renames a machine; GET reflects it', async () => {
    const p = await api('/pool/machines/m_a', { method: 'PATCH', body: JSON.stringify({ nickname: 'My Mini' }) });
    expect(p.status).toBe(200);
    expect(p.body.ok).toBe(true);
    const g = await api('/pool');
    const a = g.body.machines.find((m: any) => m.machineId === 'm_a');
    expect(a.nickname).toBe('My Mini');
  });

  it('PATCH rejects a malformed nickname (400)', async () => {
    const r = await api('/pool/machines/m_a', { method: 'PATCH', body: JSON.stringify({ nickname: 'bad/slash' }) });
    expect(r.status).toBe(400);
  });

  it('PATCH rejects a collision with another machine (400)', async () => {
    const r = await api('/pool/machines/m_b', { method: 'PATCH', body: JSON.stringify({ nickname: 'Mac Mini' }) });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/already used/i);
  });

  it('PATCH on an unknown machine is 404', async () => {
    const r = await api('/pool/machines/m_nope', { method: 'PATCH', body: JSON.stringify({ nickname: 'X' }) });
    expect(r.status).toBe(404);
  });

  it('PATCH requires a string nickname (400)', async () => {
    const r = await api('/pool/machines/m_a', { method: 'PATCH', body: JSON.stringify({ nickname: 42 }) });
    expect(r.status).toBe(400);
  });
});

describe('GET /pool — rope-condition decoration (offline-test honesty finding)', () => {
  let dir: string;
  let server: Server;

  async function stand(ropeHealthMonitor: unknown, ropeHealth?: unknown[]): Promise<void> {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pool-rope-'));
    const idMgr = new MachineIdentityManager(path.join(dir, '.instar'));
    idMgr.registerMachine(identity('m_a', 'mac-mini'), 'awake');
    idMgr.registerMachine(identity('m_b', 'laptop'), 'standby');
    const registry = new MachinePoolRegistry({
      listMachines: () =>
        idMgr.getActiveMachines().map(({ machineId, entry }) => ({ machineId, nickname: entry.nickname })),
      clockSkewToleranceMs: 300_000,
      failoverThresholdMs: 60_000,
    });
    // BOTH heartbeat-fresh: the registry still says online — the exact window
    // where the rope classification must carry the honest reachability signal.
    registry.recordHeartbeat({ machineId: 'm_a', selfReportedLastSeen: new Date().toISOString() });
    registry.recordHeartbeat({ machineId: 'm_b', selfReportedLastSeen: new Date().toISOString() });
    const ctx: any = {
      config: { authToken: 'test', stateDir: dir, port: 0 },
      stateDir: dir,
      machinePoolRegistry: registry,
      ropeHealthMonitor,
      ...(ropeHealth ? { coordinator: { getSyncStatus: () => ({ leaseHolder: 'm_a', leaseEpoch: 1, holdsLease: true, ropeHealth }), managers: { identityManager: idMgr } } } : {}),
    };
    const app = express();
    app.use(express.json());
    app.use(createRoutes(ctx));
    server = await listen(app);
  }
  afterEach(async () => {
    await server.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/pool-routes.test.ts' });
  });

  it('carries ropeCondition + ropeAllDownSince from the monitor while online is still true', async () => {
    const allDown = Date.now() - 45_000;
    await stand({
      status: () => ({
        peers: [{ machineId: 'm_b', condition: 'peer-offline', allDownSince: allDown }],
      }),
    });
    const res = await fetch(server.url + '/pool');
    const body = await res.json();
    const b = body.machines.find((m: any) => m.machineId === 'm_b');
    expect(b.online).toBe(true); // placement semantics untouched
    expect(b.ropeCondition).toBe('peer-offline');
    expect(b.ropeAllDownSince).toBe(new Date(allDown).toISOString());
    const a = body.machines.find((m: any) => m.machineId === 'm_a');
    expect('ropeCondition' in a).toBe(false); // untracked (self) row untouched
  });

  it('monitor dark (fleet default) → fields absent, response shape unchanged', async () => {
    await stand(null);
    const res = await fetch(server.url + '/pool');
    const body = await res.json();
    expect(res.status).toBe(200);
    for (const m of body.machines) {
      expect('ropeCondition' in m).toBe(false);
      expect('ropeAllDownSince' in m).toBe(false);
    }
  });

  // CMT-1541: whether this machine is working to reconnect a peer it cannot reach.
  it('carries reconnect from the recovery prober: retrying with the next try time', async () => {
    const next = Date.now() + 120_000;
    await stand(null, [
      { peer: 'm_b', kind: 'tailscale', state: 'dead', consecutiveFailures: 4, recoveryStreak: 0, lastResultAt: null, lastProbeAt: null, nextProbeDueAt: next },
      { peer: 'm_b', kind: 'lan', state: 'exhausted', consecutiveFailures: 9, recoveryStreak: 0, lastResultAt: null, lastProbeAt: null, nextProbeDueAt: next + 60_000 },
    ]);
    const body = await (await fetch(server.url + '/pool')).json();
    const b = body.machines.find((m: any) => m.machineId === 'm_b');
    expect(b.reconnect).toEqual({ state: 'retrying', nextTryAt: new Date(next).toISOString() });
    expect('reconnect' in body.machines.find((m: any) => m.machineId === 'm_a')).toBe(false);
  });

  it('prober dark → no reconnect field (the page says "not known", never "nothing is fixing it")', async () => {
    await stand(null);
    const body = await (await fetch(server.url + '/pool')).json();
    for (const m of body.machines) expect('reconnect' in m).toBe(false);
  });
});
