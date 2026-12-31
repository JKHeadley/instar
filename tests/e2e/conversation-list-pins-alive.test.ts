/**
 * Conversation-list pins are alive in a production-booted AgentServer (docs/specs/conversation-list-pins.md):
 * built with no list-pin store passed (the server builds a local one), an owner phone pins a conversation
 * through POST /mobile/conversations/pins, and the owner's dashboard browser (a separate device, the same
 * person) sees it in pinnedRefs and pinnedRows of GET /mobile/conversations. Returns 200, not 503.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { canonicalString, keyHashOf } from '../../src/core/MobileDeviceKeys.js';
import { enrollProofMessage } from '../../src/server/mobileBrowserDevices.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { ConversationReadMarkerStore } from '../../src/core/ConversationReadMarkers.js';

const HOST = 'echo-browser-e2e.example.dev';
const PIN = '482915';
const servers: AgentServer[] = [];
const dirs: string[] = [];

afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/conversation-list-pins-alive.test.ts' });
});

async function boot(peerUrl?: string) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'listpins-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  const config = {
    projectName: 'browser-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true, dashboardPin: PIN,
    mobilePairing: { multiRoute: { enabled: false } },
    tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    threadline: { ownerName: 'Justin' },
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const spawned: string[] = [];
  sessionManager.spawnInteractiveSession = async (message: string) => { spawned.push(message); return 'app-session-1'; };
  sessionManager.injectMessage = () => true;
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as any;
  const readMarkers = new ConversationReadMarkerStore({ stateDir });
  readMarkers.setBaseline('owner', 0);
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), tunnel, readMarkers,
    ...(peerUrl ? { resolvePeerUrls: () => [{ machineId: 'm2', url: peerUrl, kind: 'lan' as const }] } : {}) });
  servers.push(server);
  return { server, spawned, config, stateDir };
}

describe('conversation-list pins — production wiring', () => {
  it('a phone pins a conversation and the same person\'s browser sees it pinned', async () => {
    const { server } = await boot();
    const app = server.getApp();
    const mp = server.mobilePairing!;
    const auth = (q: request.Test) => q.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'browser-e2e');
    const phone = makeDevice();
    const c = mp.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: phone.publicKey, host: HOST });
    if (!c.ok) throw new Error('phone pending');
    mp.keyLedger!.recordActivation(c.device, 'dashboard-pin', new Date().toISOString());
    mp.devices.applyConfirm(c.device.id, { ok: true, approvedVia: 'dashboard-pin' });
    const unlock = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    const browser = makeDevice();
    const enrollmentId = `${Date.now()}-${crypto.randomUUID()}`;
    const timeMs = String(Date.now());
    const setup = await auth(request(app).post('/mobile/browser-devices').set('Host', HOST)).set('X-Instar-Operator-Session', unlock.body.operatorSessionToken)
      .send({ publicKey: browser.publicKey, enrollmentId, timeMs, deviceName: 'e2e browser', proof: browser.sign(enrollProofMessage(HOST, browser.publicKey, enrollmentId, timeMs)) });
    expect(setup.status).toBe(201);
    const signed = (dev: ReturnType<typeof makeDevice>, id: string) => (method: 'GET' | 'POST', p: string, body?: unknown) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const time = String(Date.now() + Math.floor(Math.random() * 1000));
      const sig = dev.sign(canonicalString(id, HOST, method, p, time, raw));
      const q = method === 'GET' ? request(app).get(p) : request(app).post(p).set('Content-Type', 'application/json');
      q.set('Host', HOST).set('X-Instar-Device', id).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
      return raw ? q.send(raw.toString()) : q;
    };
    const asPhone = signed(phone, c.device.id);
    const asBrowser = signed(browser, setup.body.deviceId as string);
    const created = await asPhone('POST', '/mobile/conversations', { title: 'Keep on top', requestId: `${Date.now()}-${crypto.randomUUID()}` });
    const key = created.body.conversationKey as string;
    const pin = await asPhone('POST', '/mobile/conversations/pins', { ref: `app:${key}`, pinned: true });
    expect(pin.status).toBe(200);
    expect(pin.body).toMatchObject({ ok: true, changed: true });
    const list = await asBrowser('GET', '/mobile/conversations?scope=pool&limit=50');
    expect(list.status).toBe(200);
    expect(list.body.pinnedRefs.map((p: { ref: string }) => p.ref)).toEqual([`app:${key}`]);
    expect(list.body.pinnedRows).toMatchObject([{ id: key, platform: 'app', title: 'Keep on top' }]);
    // The browser unpins through the same route (open to browser devices).
    expect((await asBrowser('POST', '/mobile/conversations/pins', { ref: `app:${key}`, pinned: false })).body).toMatchObject({ ok: true, changed: true, pinned: [] });
    expect((await asPhone('GET', '/mobile/conversations')).body.pinnedRefs).toEqual([]);
  });

  it('a muted conversation keeps its replies quiet, and a question still sends a notice', async () => {
    const { server } = await boot();
    const mp = server.mobilePairing!;
    const phone = makeDevice();
    const c = mp.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: phone.publicKey, host: HOST });
    if (!c.ok) throw new Error('phone pending');
    mp.devices.applyConfirm(c.device.id, { ok: true });
    mp.devices.setPush(c.device.id, { token: 'a'.repeat(64), environment: 'sandbox', notifyTokenHash: 'b'.repeat(64), revision: 1 });
    const send = (p: string, body: object) => {
      const raw = Buffer.from(JSON.stringify(body));
      const time = String(Date.now() + Math.floor(Math.random() * 1000));
      return request(server.getApp()).post(p).set('Content-Type', 'application/json').set('Host', HOST).set('X-Instar-Device', c.device.id)
        .set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', phone.sign(canonicalString(c.device.id, HOST, 'POST', p, time, raw))).send(raw.toString());
    };
    const key = (await send('/mobile/conversations', { title: 'Garden', requestId: `${Date.now()}-${crypto.randomUUID()}` })).body.conversationKey as string;
    const chats = server.appConversations!;
    const reply = async (text: string): Promise<number> => {
      const messageId = crypto.randomUUID();
      chats.store.append({ kind: 'message', conversationKey: key, eventId: crypto.randomUUID(), messageId, role: 'agent', text, at: new Date().toISOString(), machineId: chats.store.getConversation(key)!.machineId ?? 'm1' } as never);
      const reached = vi.spyOn(mp.push as unknown as { dev(st: unknown, id: string): unknown }, 'dev');
      chats.onAgentReplyAppended(key, messageId);
      await new Promise((resolve) => setImmediate(resolve));
      const n = reached.mock.calls.length;
      reached.mockRestore();
      return n;
    };
    const icon = () => (mp.push as unknown as { deps: { badgeFor(d: string, k: string, m?: string): number | null } }).deps.badgeFor(c.device.id, key);
    expect(await reply('The beds are watered.')).toBeGreaterThan(0);
    expect(icon()).toBe(1);
    expect((await send('/mobile/conversations/pins', { ref: `app:${key}`, muted: true })).body).toMatchObject({ ok: true, muted: true });
    expect(await reply('The hedge is cut.')).toBe(0);
    expect(icon()).toBe(0);
    const row = async () => (await request(server.getApp()).get('/mobile/conversations?reader=owner').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'browser-e2e')).body.conversations.find((r: { id: string }) => r.id === key);
    expect(await row()).toMatchObject({ hasUnread: true, asksAt: null });
    expect(await reply('Shall I cut the roses too?')).toBeGreaterThan(0);
    expect(await reply('Please confirm the day for the roses.')).toBeGreaterThan(0);
    const asked = await row();
    expect(asked.asksAt).toBe(asked.lastActivity);
    // When the look at the reply fails, it may ask something: its notice still goes out.
    const read = vi.spyOn(chats.store, 'getMessageEvent').mockImplementationOnce(() => { throw new Error('unreadable'); });
    expect(await reply('The gate is painted.')).toBeGreaterThan(0);
    read.mockRestore();
  });

  it('the list over all machines keeps the rows of a machine that stopped answering', async () => {
    let down = false;
    let hold = false;
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const other = http.createServer(async (req, res) => {
      if (hold) await held;
      if (down) { req.socket.destroy(); return; }
      if (!req.url!.startsWith('/mobile/conversations?')) { res.statusCode = 404; res.end('{}'); return; }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ownerProjectionVersion: 1, listCoverageComplete: true, nextCursor: null, conversations: [{ id: 900, platform: 'telegram', title: 'On the other machine', lastActivity: '2031-01-01T00:00:00.000Z', lastPreview: null }] }));
    });
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
    const { server } = await boot(`http://127.0.0.1:${(other.address() as { port: number }).port}`);
    const read = () => request(server.getApp()).get('/mobile/conversations?scope=pool&limit=50&waiting=1').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'browser-e2e');
    const fresh = await read();
    expect(fresh.status).toBe(200);
    expect(fresh.body.pool).toEqual({ failed: [] });
    // It fails, answers once more with the same rows, and fails again: a phone that sends the ETag back gets nothing again.
    down = true;
    const before = await read();
    expect(before.body.pool.waiting).toEqual([{ machineId: 'm2', state: 'failed', rowsAt: expect.any(String) }]);
    down = false;
    await new Promise((resolve) => setTimeout(resolve, 5));
    const back = () => vi.waitFor(async () => { expect((await read()).body.pool).toEqual({ failed: [] }); }, { timeout: 4_000, interval: 25 }); // the first read only starts the renewal
    await back();
    down = true;
    expect((await read().set('If-None-Match', before.headers.etag)).status).toBe(304);
    down = false;
    await back();
    // Another page size still shows this reader’s known rows and names the machine as answering.
    hold = true;
    try {
      const late = await request(server.getApp()).get('/mobile/conversations?scope=pool&limit=49&waiting=1')
        .set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'browser-e2e');
      expect(late.status).toBe(200);
      expect(late.body.conversations.map((c: { id: number }) => c.id)).toEqual([900]);
      expect(late.body.listCoverageComplete).toBe(false);
      expect(late.body.pool).toMatchObject({
        failed: [],
        waiting: [{ machineId: 'm2', state: 'answering', rowsAt: expect.any(String) }],
      });
    } finally { release(); }
    other.closeAllConnections();
    await new Promise((resolve) => other.close(resolve));
    const kept = await read();
    expect(kept.body.conversations.map((c: { id: number }) => c.id)).toEqual([900]);
    expect(kept.body.pool).toMatchObject({ failed: [{ machineId: 'm2', reason: 'unreachable' }], waiting: [{ machineId: 'm2', state: 'failed', rowsAt: expect.any(String) }] });
  });
});
