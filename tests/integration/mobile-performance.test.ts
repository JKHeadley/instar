import { it, expect, afterAll } from 'vitest';
import { mountMobilePerformanceRoutes } from '../../src/server/mobilePerformanceRoutes.js';
import { MobilePerformance } from '../../src/monitoring/MobilePerformance.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HOST = 'echo.example.dev';
const dirs: string[] = [];
const services: MobilePairingService[] = [];
afterAll(() => {
  for (const s of services) s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/mobile-performance.test.ts' });
});
function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcap-int-'));
  dirs.push(dir);
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify([{ id: 'justin', name: 'Justin', channels: [], permissions: ['user'] }]));
  const config = { projectName: 'echo', stateDir: dir, authToken: 'tok-1', developmentAgent: true, mobilePairing: { multiRoute: { enabled: false } } } as never;
  const pdeps: MobilePairingDeps = { config, stateDir: dir, holdsLease: () => true, selfMachineId: 'm_self' };
  const svc = new MobilePairingService(pdeps);
  services.push(svc);
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(svc)));
  const router = express.Router();
  mountMobilePerformanceRoutes(router, new MobilePerformance(dir));
  app.use(router);
  const pair = (person?: { userId: string; role: 'msp' }) => {
    const dev = makeDevice();
    const created = svc.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST, ...(person ?? {}) });
    if (!created.ok) throw new Error('setup');
    svc.devices.applyConfirm(created.device.id, { ok: true });
    return { dev, id: created.device.id };
  };
  const owner = pair();
  return { dir, app, svc, dev: owner.dev, id: owner.id, pair };
}

let tick = 0;
function signedGet(c: { app: express.Express; dev: ReturnType<typeof makeDevice>; id: string }, p: string) {
  const time = String(Date.now() + (tick++ % 1000));
  const sig = c.dev.sign(canonicalString(c.id, HOST, 'GET', p, time, undefined));
  return request(c.app).get(p).set('X-Instar-Device', c.id).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
}

it('only the owner reads the summaries and a changed body cannot be submitted', async () => {
  const c = setup();
  const route = '/mobile/performance';
  await signedGet(c, route).expect(200);
  await signedGet({ app: c.app, ...c.pair({ userId: 'justin', role: 'msp' }) }, route).expect(403);
  const time = String(Date.now());
  const sig = c.dev.sign(canonicalString(c.id, HOST, 'POST', route, time, Buffer.from('{}')));
  await request(c.app).post(route).set('X-Instar-Device', c.id).set('X-Instar-Device-Time', time)
    .set('X-Instar-Device-Sig', sig).send({ build: 3 }).expect(401);
});

it('a cut file leaves the other hours readable and names the missing hour', async () => {
  const c = setup();
  const folder = path.join(c.dir, 'state', 'mobile-performance');
  fs.mkdirSync(folder, { recursive: true });
  const hour = Math.floor(Date.now() / 3600000) - 1;
  const row = { platform: 'ios', version: '1', build: '2', moment: 'openChat', count: 1, p50Ms: 2, p95Ms: 3, maxMs: 4 };
  fs.writeFileSync(path.join(folder, hour + '.json'), JSON.stringify({ good: row }));
  fs.writeFileSync(path.join(folder, (hour - 1) + '.json'), '{"cut":');
  const result = await signedGet(c, '/mobile/performance').expect(200);
  expect(result.body.rows).toEqual([row]);
  expect(result.body.unreadable).toEqual([new Date((hour - 1) * 3600000).toISOString()]);
});
