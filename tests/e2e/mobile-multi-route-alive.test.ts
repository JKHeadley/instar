/** Production-path proof (docs/specs/mobile-multi-route.md): AgentServer builds the own-names
 * manager when multi-route is on (development agent), wires it into the device authenticator,
 * GET /mobile/routes and Bearer /health, and a server with two own names accepts one paired
 * device on both. The Tailscale CLI and the self-probe fetch are injected: no real tailscale
 * command and no network call runs. */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type express from 'express';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import type { TailscaleExec } from '../../src/core/MobileOwnNames.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { FeatureEvidenceLog, setFeatureEvidenceLog } from '../../src/monitoring/FeatureEvidenceLog.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { signerKeyHashOf } from '../../src/core/AppRecordSignatures.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';

const CF = 'echo-e2e.example.dev';
const TS = 'e2e-studio.tail1234.ts.net';
const servers: AgentServer[] = [];
const dirs: string[] = [];

function boot(opts: { developmentAgent: boolean; trial?: 'expiring' | 'backfilled' | 'kept' }) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'mmr-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
  const disk = opts.trial === 'backfilled' ? { throwawayAgent: { createdAt, expiresAt, reasons: ['boot-backfill'] } } : {};
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(disk));
  const config = {
    ...(opts.trial === 'kept' ? { throwawayAgent: { createdAt, keep: true } } : {}),
    ...(opts.trial === 'expiring' ? { throwawayAgent: { createdAt, expiresAt } } : {}),
    projectName: 'mmr-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: opts.developmentAgent,
    tunnel: { enabled: true, type: 'named', token: 'x', hostname: CF },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${CF}`, on: () => undefined } as any;
  const execCalls: string[][] = [];
  const tailscaleExec: TailscaleExec = async (args) => {
    execCalls.push(args);
    if (opts.trial && args[0] === 'serve') return '{}';
    return args[0] === 'status'
      ? JSON.stringify({ BackendState: 'Running', Self: { DNSName: `${TS}.` }, CertDomains: [TS] })
      : JSON.stringify({ TCP: { '443': { HTTPS: true } }, Web: { [`${TS}:443`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:0' } } } } });
  };
  let app: express.Express | null = null;
  const fetchFn = (async (url: string) => {
    const u = new URL(url);
    const r = await request(app!).get(u.pathname + u.search).set('Host', u.hostname);
    return { ok: r.status === 200, status: r.status, json: async () => r.body } as unknown as Response;
  }) as unknown as typeof fetch;
  const server = new AgentServer({
    config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), tunnel,
    mobileRoutes: { tailscaleExec, fetchFn, start: false },
  });
  app = server.getApp() as express.Express;
  servers.push(server);
  return { server, app, execCalls, dir };
}

afterAll(async () => {
  setFeatureEvidenceLog(null);
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/mobile-multi-route-alive.test.ts' });
});

describe('mobile multi-route — production wiring', () => {
  it('a trial that expires leaves 443 free and explains why after probing', async () => {
    const { server, app, execCalls } = boot({ developmentAgent: true, trial: 'expiring' });
    const names = server.mobilePairing!.ownNames!;
    expect(await names.ensureServe()).toBe('none');
    await names.tick();
    const reads = [['status', '--json'], ['serve', 'status', '--json']];
    expect(execCalls).toEqual([...reads, ...reads]);
    const health = await request(app).get('/health').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'mmr-e2e');
    expect(health.body.mobileRoutes.tailscaleServe).toMatchObject({ state: 'none', detail: expect.stringContaining('throwaway') });
    expect(names.listed().map((n) => n.host)).toEqual([CF]);
  });

  it('a trial marked on disk after config load leaves 443 free on its first boot', async () => {
    const { server, execCalls } = boot({ developmentAgent: true, trial: 'backfilled' });
    expect(await server.mobilePairing!.ownNames!.ensureServe()).toBe('none');
    expect(execCalls).toEqual([['status', '--json'], ['serve', 'status', '--json']]);
  });

  it('an agent set up to be kept still claims a free 443', async () => {
    const { server, execCalls } = boot({ developmentAgent: true, trial: 'kept' });
    expect(await server.mobilePairing!.ownNames!.ensureServe()).toBe('configured');
    expect(execCalls.at(-1)).toEqual(['serve', '--bg', '--https=443', expect.stringMatching(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/)]);
  });

  it('a server booted with two own names accepts one device on both', async () => {
    const { server, app, dir } = boot({ developmentAgent: true });
    const mp = server.mobilePairing!;
    expect(mp.ownNames).not.toBeNull();
    const auth = (r: request.Test) => r.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'mmr-e2e');
    const m = await auth(request(app).post('/mobile/pairing-codes')).send({});
    expect(m.status).toBe(200);
    const dms: string[] = [];
    mp.deps.ownerDM = async (text) => { dms.push(text); return 1; };
    mp.deps.telegramOwnerPresent = () => true; // the Telegram path (no owner ⇒ the dashboard path, §4.4)
    const dev = makeDevice();
    const red = await request(app).post('/mobile/pairing-codes/redeem').set('Host', CF).send({ code: m.body.code, deviceName: 'e2e phone', devicePublicKey: dev.publicKey });
    expect(red.status).toBe(200);
    const id = red.body.deviceId as string;
    const send = (method: 'GET' | 'POST', p: string, host: string, body?: unknown) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const time = String(Date.now());
      const sig = dev.sign(canonicalString(id, host, method, p, time, raw));
      const q = method === 'GET' ? request(app).get(p) : request(app).post(p).set('Content-Type', 'application/json');
      q.set('Host', host).set('X-Instar-Device', id).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
      return raw ? q.send(raw.toString()) : q;
    };
    const code = /is (\d{3}) (\d{3})\./.exec(dms[0])!.slice(1).join('');
    expect((await send('POST', '/mobile/device/confirm', CF, { code })).body.status).toBe('active');
    await mp.ownNames!.tick();
    expect(mp.ownNames!.listed().map((n) => n.host).sort()).toEqual([CF, TS].sort());
    expect((await send('GET', '/sessions', TS)).status).toBe(200);
    expect((await send('GET', '/sessions', CF)).status).toBe(200);
    const routes = await send('GET', '/mobile/routes', TS);
    expect(routes.status).toBe(200);
    expect(routes.body.routes.map((r: { kind: string }) => r.kind)).toEqual(['tailscale', 'cloudflare']);
    // Bearer /health carries the own names; the device's basic /health does not.
    const health = await auth(request(app).get('/health'));
    expect(health.body.mobileRoutes).toMatchObject({ enabled: true });
    expect((health.body.mobileRoutes.ownNames as Array<{ host: string }>).map((n) => n.host).sort()).toEqual([CF, TS].sort());
    const devHealth = await send('GET', '/health', TS);
    expect(devHealth.status).toBe(200);
    expect(devHealth.body.mobileRoutes).toBeUndefined();

    // What a refusal counts as. A browser on the same address, approved through the real activation:
    const kp = generateSigningKeyPair();
    const signerKeyHash = signerKeyHashOf(kp.publicKey);
    mp.keyLedger = new MobileDeviceKeyLedger({
      stateDir: path.join(dir, '.instar'),
      signer: { machineId: () => 'm_e2e', signerKeyHash: () => signerKeyHash, sign: (payload) => ({ machineId: 'm_e2e', signerKeyHash, sig: edSign(payload, kp.privateKey) }) },
      keyLookup: (machineId, hash) => (machineId === 'm_e2e' && hash === signerKeyHash ? { status: 'ok', publicKeyPem: kp.publicKey } : { status: 'unknown' }),
    });
    const browser = makeDevice();
    const made = mp.devices.createPendingBrowser({ browserPublicKey: browser.publicKey, host: CF, deviceName: 'e2e browser', enrollmentId: `${Date.now()}-0b5c2f7e-3a41-4d0e-9a52-6f1f1c0d7e11`, session: 's-e2e', maxBrowsers: 10, maxSetupsPerHour: 10 });
    if (!made.ok) throw new Error(made.reason);
    mp.devices.setSetupState(made.device.id, 'awaiting', 'notifying');
    expect(mp.browser.activate(made.device.id, 'telegram-dm')).toBe('activated');

    const log = new FeatureEvidenceLog({ projectDir: dir, machine: 'm_e2e', instarVersion: '0.0.0' });
    setFeatureEvidenceLog(log);
    const get = async (p: string, time: number, deviceId: string, signer: typeof dev) => (await request(app).get(p).set('Host', CF).set('X-Instar-Device', deviceId)
      .set('X-Instar-Device-Time', String(time)).set('X-Instar-Device-Sig', signer.sign(canonicalString(deviceId, CF, 'GET', p, String(time), undefined)))).status;
    const at = Date.now() + 1000;
    expect(await get('/sessions', at, id, dev)).toBe(200);
    expect(await get('/sessions', at, id, dev)).toBe(401); // a copy of the phone's admitted request
    expect(await get('/mobile/conversations', at, made.device.id, browser)).not.toBe(401);
    expect(await get('/mobile/conversations', at, made.device.id, browser)).toBe(401); // perhaps a second real request in the same millisecond
    expect(await get('/sessions', Date.now() - 120_000, id, dev)).toBe(401); // a wrong clock: really locked out
    expect(await get('/sessions', at + 1, id, makeDevice())).toBe(401); // a signature that does not fit: unclear
    const refused = fs.readFileSync(log.filePath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as { kind: string; reason: string })
      .filter((row) => row.reason.startsWith('signature refused')).map((row) => [row.kind, row.reason]);
    expect(refused).toEqual([
      ['held', 'signature refused on an own name: replay'],
      ['error', 'signature refused on an own name: replay'],
      ['error', 'signature refused on an own name: stale'],
      ['error', 'signature refused on an own name: bad-signature'],
    ]);
  });

  it('is off on a fleet agent: no own names, /health says so', async () => {
    const { server, app, execCalls } = boot({ developmentAgent: false });
    expect(server.mobilePairing!.ownNames).toBeNull();
    const health = await request(app).get('/health').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'mmr-e2e');
    expect(health.body.mobileRoutes).toEqual({ enabled: false });
    expect(execCalls).toHaveLength(0);
  });
});
