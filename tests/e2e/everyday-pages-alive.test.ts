/**
 * Tier-3 E2E "feature is alive" test for the page sign-in on the dashboard's other pages
 * (docs/specs/mobile-console-device-signin.md §3.3b).
 *
 * Boots the REAL AgentServer on the production init path and drives one everyday page, the requests that wait on the
 * Permission slips page, end to end: one PIN sign-in or one Face ID on the owner's phone answers several of them; saying
 * yes keeps the PIN; and the sign-in ends with the clock, the PIN and the phone. The agent's token alone answers none.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import type express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { presenceMessage } from '../../src/server/mobileConsoleTicket.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import { makeDevice } from '../helpers/mobileDevice.js';

const AUTH = 'test-e2e-everyday-pages';
const PIN = '482913';
const HOST = 'everyday-pages-e2e.example.dev';
const GRANTEE = 'U0EXAMPLE01';
const PLACES = [['get', '/telegram/origins/status'], ['post', '/machine-maintenance/skip']] as const;

describe('the page sign-in on the other pages E2E (feature is alive)', () => {
  let dir: string; let server: AgentServer; let app: express.Express; let config: InstarConfig;
  let ahead = 0; const real = Date.now.bind(Date);
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + ahead);

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'everyday-pages-e2e-'));
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    config = {
      projectName: 'e2e', projectDir: dir, stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, requestTimeoutMs: 10000, version: '0.0.0',
      developmentAgent: true, mobilePairing: { multiRoute: { enabled: false } }, tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST }, threadline: { ownerName: 'Sam' },
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      users: [{ id: 'mia', name: 'Mia', slackUserId: GRANTEE, channels: [{ type: 'slack', identifier: GRANTEE }], permissions: [] }],
      messaging: [], monitoring: { authorizationRequests: { enabled: true } }, updates: {},
    } as unknown as InstarConfig;
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
    const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as never;
    const sessionManager = { listRunningSessions: () => [], getSession: () => null, getRunningSessionPanePids: () => [], on: () => undefined } as never;
    server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), tunnel });
    app = server.getApp();
  });
  afterAll(async () => {
    clock.mockRestore(); await server.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/everyday-pages-alive.test.ts' });
  });

  const auth = { Authorization: `Bearer ${AUTH}` };
  // The same thing may not be asked for again right after a no, so every request here asks for something else.
  const things = ['prod-deploy', 'external-send', 'credential-access', 'destructive-data', 'money-movement'];
  const ask = async (): Promise<string> => {
    const r = await request(app).post('/authorization-requests').set(auth).send({ createdByAgent: 'demo', proposal: { floorAction: things.shift(), grantedToSlackUserId: GRANTEE, durationMs: 3_600_000 } });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.id as string;
  };
  const answer = (id: string, verb: 'deny' | 'approve', headers: Record<string, string>) => request(app).post(`/authorization-requests/${id}/${verb}`).set(auth).set(headers).send({});
  const waiting = async (): Promise<string[]> => ((await request(app).get('/authorization-requests?status=pending').set(auth)).body.requests as { id: string }[]).map((r) => r.id);

  it('one sign-in answers several requests, a yes keeps the PIN, and the sign-in ends with the clock, the PIN and the phone', async () => {
    const unlocked = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    expect(unlocked.status, JSON.stringify(unlocked.body)).toBe(200);
    const byPin = { 'X-Instar-Operator-Session': unlocked.body.operatorSessionToken as string };

    // The owner's phone: Face ID signs, the ticket is redeemed once, and the page gets a proof of its own.
    const pairing = server.mobilePairing!; const dev = makeDevice(); const presence = makeDevice();
    const pending = pairing.devices.createPending({ deviceName: 'phone', label: null, publicKey: dev.publicKey, host: HOST });
    if (!pending.ok) throw new Error('pairing');
    const phoneId = pending.device.id;
    pairing.devices.applyConfirm(phoneId, { ok: true });
    markApproverForTest(pairing, phoneId, presence.publicKey);
    let t = Date.now();
    const send = (p: string, body: unknown) => {
      const raw = JSON.stringify(body); const time = String(++t);
      return request(app).post(p).set('Host', HOST).set('Content-Type', 'application/json').set('X-Instar-Device', phoneId).set('X-Instar-Device-Time', time)
        .set('X-Instar-Device-Sig', dev.sign(canonicalString(phoneId, HOST, 'POST', p, time, Buffer.from(raw)))).send(raw);
    };
    const signIn = async () => {
      const challenge = (await send('/mobile/console-ticket/challenge', {})).body.challenge as string;
      const minted = await send('/mobile/console-ticket', { challenge, presenceSig: presence.sign(presenceMessage(phoneId, HOST, challenge)) });
      expect(minted.status, JSON.stringify(minted.body)).toBe(200);
      const r = await request(app).post('/dashboard/console-ticket').set('Host', HOST).send({ ticket: minted.body.ticket });
      return { 'X-Instar-Everyday-Proof': r.body.everydayProof?.token as string };
    };
    const byPhone = await signIn();

    // Two answers on each sign-in, no PIN with any of them.
    for (const h of [byPin, byPin, byPhone, byPhone]) {
      const id = await ask();
      const r = await answer(id, 'deny', h);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toMatchObject({ denied: true, request: { id, status: 'denied' } });
    }

    // The other places that ask for the sign-in: the agent's token alone is refused, the page's sign-in is not.
    const place = (method: 'get' | 'post', url: string, h: Record<string, string>) => request(app)[method](url).set(auth).set(h).send(method === 'get' ? undefined : {});
    for (const [method, url] of PLACES) {
      expect([401, 403], url).toContain((await place(method, url, {})).status);
      for (const h of [byPin, byPhone]) { const r = await place(method, url, h); expect([401, 403], `${url} ${JSON.stringify(r.body)}`).not.toContain(r.status); }
    }

    // The agent's token alone answers nothing, and saying yes needs the PIN whatever the page holds.
    const left = await ask();
    const bare = await answer(left, 'deny', {});
    expect(bare.status).toBe(403); expect(bare.body.proof).toBe('sign-in');
    for (const h of [byPin, byPhone]) expect((await answer(left, 'approve', h)).status).toBe(403);
    expect(await waiting()).toEqual([left]);

    // 15 minutes from the sign-in, not renewed by the answers above.
    ahead = 15 * 60_000 + 1_000;
    for (const h of [byPin, byPhone]) {
      const r = await answer(left, 'deny', h);
      expect(r.status).toBe(401); expect(r.body.error).toBe('operator-session-expired');
    }
    t = Date.now();
    const again = await signIn();
    config.dashboardPin = '771144';
    expect((await answer(left, 'deny', again)).status).toBe(401);
    const last = await signIn();
    pairing.devices.revoke(phoneId);
    expect((await answer(left, 'deny', last)).status).toBe(401);
    expect(await waiting()).toEqual([left]);
  });
});
