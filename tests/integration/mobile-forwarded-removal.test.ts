/**
 * Removing a phone that another of the agent's machines holds (docs/specs/mobile-device-keys.md, Revocation):
 * it counts only when that machine confirmed it. Real routes on loopback servers; every machine here is made up.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

/** No case needs more; a machine that is asked more often answers with an error, so nothing can go on for ever. */
const LIMIT = 12;
const PAIRED_AT = '2026-12-01T10:00:00.000Z';
type Peer = { machineId: string; url: string; kind: 'lan' };
const servers: http.Server[] = [];
const dirs: string[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) { s.closeAllConnections(); await new Promise((r) => s.close(() => r(null))); }
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/mobile-forwarded-removal.test.ts' });
});

async function listen(app: express.Express, machineId: string): Promise<Peer> {
  const s = http.createServer(app);
  servers.push(s);
  await new Promise((r) => s.listen(0, '127.0.0.1', () => r(null)));
  return { machineId, url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, kind: 'lan' };
}

/** A machine with the real routes. `pool` is the shared list of machines; each one asks all the others. */
async function machine(id: string, pool: Peer[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fwd-removal-'));
  dirs.push(dir);
  const config = {
    projectName: 'demo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true,
    tunnel: { enabled: true, type: 'named', token: 'x', hostname: 'demo.example.dev' }, mobilePairing: { multiRoute: { enabled: false } },
  } as unknown as InstarConfig;
  const deps: MobilePairingDeps = {
    config, stateDir: dir, tunnel: () => ({ lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' } }), selfMachineId: id,
    ownerDM: async () => 1, holdsLease: () => true,
  };
  const svc = new MobilePairingService(deps);
  const asked: unknown[] = [];
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (!req.path.endsWith('/revoke')) { next(); return; }
    asked.push(req.body);
    if (asked.length > LIMIT) { res.status(503).json({ error: 'asked-too-often' }); return; }
    next();
  });
  app.use(authMiddleware(() => config.authToken, 'demo', undefined, deviceAuthenticator(svc)));
  const poolCtx = { config, resolvePeerUrls: () => pool.filter((p) => p.machineId !== id) };
  svc.pushPoolCtx = poolCtx as unknown as MobilePairingService['pushPoolCtx']; // as AgentServer does
  app.use(createMobilePairingRouter(svc, deps, poolCtx as unknown as Parameters<typeof createMobilePairingRouter>[2]));
  const peer = await listen(app, id);
  pool.push(peer);
  return { svc, asked, url: peer.url };
}

/** A machine that answers what the case says. */
async function scripted(id: string, pool: Peer[], onRemove: (deviceId: string) => { status: number; body: unknown } | Promise<{ status: number; body: unknown }>, devices: unknown = []) {
  const asked: unknown[] = [];
  const app = express();
  app.use(express.json());
  app.post('/mobile/devices/:id/revoke', async (req, res) => { asked.push(req.body); const a = await onRemove(req.params.id); res.status(a.status).json(a.body); });
  app.get('/mobile/devices', (_req, res) => { if (devices === null) res.status(500).json({}); else res.json({ devices }); });
  pool.push(await listen(app, id));
  return { asked };
}

const AUTH = { Authorization: 'Bearer tok-1', 'Content-Type': 'application/json' };
async function remove(url: string, id: string, body: unknown = {}) {
  const r = await fetch(`${url}/mobile/devices/${id}/revoke`, { method: 'POST', headers: AUTH, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() as Record<string, unknown> };
}
const row = (status: string) => ({ id: 'dev-1', deviceName: 'Spare phone', pairedAt: PAIRED_AT, status });
const pairOn = (m: { svc: MobilePairingService }) => {
  const d = m.svc.devices.createPending({ deviceName: 'Spare phone', label: null, publicKey: makeDevice().publicKey, host: 'demo.example.dev' });
  if (!d.ok) throw new Error(d.reason);
  return d.device.id;
};

describe('removing a phone that another machine holds', () => {
  it('is confirmed when that machine removed it, although the others ask at the same time', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    const second = await machine('m_second', pool);
    const holder = await machine('m_holder', pool);
    const id = pairOn(holder);
    const [a, b] = await Promise.all([remove(first.url, id), remove(second.url, id)]);
    // Whichever of the two asks, the answer names the machine that holds the phone.
    expect([a, b]).toEqual([{ status: 200, body: { revoked: true, machine: 'm_holder' } }, { status: 200, body: { revoked: true, machine: 'm_holder' } }]);
    expect(holder.svc.devices.get(id)!.status).toBe('revoked');
  });

  it('is not confirmed when no machine holds it, and every machine is asked once', async () => {
    const pool: Peer[] = [];
    const all = [await machine('m_first', pool), await machine('m_second', pool), await machine('m_third', pool)];
    const r = await remove(all[0].url, 'dev-nowhere');
    expect(r.status).toBe(202);
    expect(r.body.pending).toBe(true);
    expect(r.body.revoked).toBeUndefined();
    expect(all.map((m) => m.asked.length)).toEqual([1, 1, 1]);
  });

  it('a request that was passed on is answered for this machine only', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    const second = await machine('m_second', pool);
    const id = pairOn(first);
    expect(await remove(second.url, id, { thisMachineOnly: true })).toEqual({ status: 404, body: { error: 'unknown-device' } });
    expect(first.asked).toHaveLength(0);
    expect((await remove(first.url, id, { thisMachineOnly: true })).body.revoked).toBe(true);
  });

  for (const [name, answer, devices] of [
    ['says it is still waiting', { status: 202, body: { pending: true } }, [row('revoked')]],
    ['says nothing about the removal', { status: 200, body: {} }, [row('revoked')]],
    ['names another machine', { status: 200, body: { revoked: true, machine: 'm_other' } }, [row('revoked')]],
    ['names no machine', { status: 200, body: { revoked: true, machine: null } }, [row('revoked')]],
    ['still lists the phone as active', { status: 200, body: { revoked: true, machine: 'm_peer' } }, [row('active')]],
    ['does not list the phone', { status: 200, body: { revoked: true, machine: 'm_peer' } }, []],
    ['cannot show its list', { status: 200, body: { revoked: true, machine: 'm_peer' } }, null],
  ] as const) {
    it(`is not confirmed when the asked machine ${name}`, async () => {
      const pool: Peer[] = [];
      const first = await machine('m_first', pool);
      await scripted('m_peer', pool, () => answer, devices);
      const r = await remove(first.url, 'dev-1');
      expect(r.status).toBe(202);
      expect(r.body.pending).toBe(true);
    });
  }

  it('is confirmed although a machine that has nothing to do with it fails or cannot be reached', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    await scripted('m_broken', pool, () => ({ status: 500, body: {} }), null);
    pool.push({ machineId: 'm_gone', url: 'http://127.0.0.1:1', kind: 'lan' });
    await scripted('m_peer', pool, () => ({ status: 200, body: { revoked: true, machine: 'm_peer' } }), [row('revoked')]);
    expect(await remove(first.url, 'dev-1')).toEqual({ status: 200, body: { revoked: true, machine: 'm_peer' } });
  });

  it('says that the owner was asked, and the machine that asks the owner is asked once', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    await machine('m_second', pool);
    const holder = await scripted('m_peer', pool, () => ({ status: 202, body: { pending: 'pending-owner-confirm', detail: 'Made-up words of the other machine.' } }), [row('active')]);
    const r = await remove(first.url, 'dev-1');
    expect(r.status).toBe(202);
    expect(r.body.pending).toBe('pending-owner-confirm');
    expect(r.body.detail).toContain('the owner confirms removing it');
    expect(holder.asked).toHaveLength(1);
  });

  it('a machine on an older version that asks back gets "not confirmed", and the next removal is passed on again', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    const back: number[] = [];
    // The older version ignores the mark, asks everybody again and takes any answer without an error as done.
    const older = await scripted('m_older', pool, async (id) => {
      const r = await remove(first.url, id);
      back.push(r.status);
      return r.status < 300 ? { status: 200, body: { revoked: true, machine: 'm_first' } } : { status: 202, body: { pending: true } };
    });
    for (const round of [1, 2]) {
      expect((await remove(first.url, 'dev-1')).status).toBe(202);
      expect(older.asked).toHaveLength(round);
      expect(back).toHaveLength(round);
    }
    expect(back).toEqual([202, 202]);
  });

  it('after a machine that could not be reached, the next removal is passed on again', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    pool.push({ machineId: 'm_peer', url: 'http://127.0.0.1:1', kind: 'lan' });
    expect((await remove(first.url, 'dev-1')).status).toBe(202);
    pool.pop();
    await scripted('m_peer', pool, () => ({ status: 200, body: { revoked: true, machine: 'm_peer' } }), [row('revoked')]);
    expect((await remove(first.url, 'dev-1')).status).toBe(200);
  });

  it('a replaced browser is passed on in the same way: once, for the asked machine only', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    let arrived = () => {};
    const seen = new Promise<void>((r) => { arrived = r; });
    const other = await scripted('m_peer', pool, () => { arrived(); return { status: 404, body: { error: 'unknown-device' } }; });
    first.svc.forwardRevokeOnce('dev-1');
    first.svc.forwardRevokeOnce('dev-1');
    await seen;
    expect(other.asked).toEqual([{ thisMachineOnly: true }]);
  });

  it('the list over all machines carries the known states of phones on other machines, and no unknown one', async () => {
    const pool: Peer[] = [];
    const first = await machine('m_first', pool);
    await scripted('m_peer', pool, () => ({ status: 404, body: {} }), [row('revoked'), { ...row('something-else'), id: 'dev-2' }]);
    const r = await fetch(`${first.url}/mobile/devices?scope=pool`, { headers: AUTH });
    const list = (await r.json() as { devices: Array<Record<string, unknown>> }).devices;
    expect(list.find((d) => d.id === 'dev-1')).toMatchObject({ status: 'revoked', machine: 'm_peer' });
    expect(list.find((d) => d.id === 'dev-2')).not.toHaveProperty('status');
  });
});
