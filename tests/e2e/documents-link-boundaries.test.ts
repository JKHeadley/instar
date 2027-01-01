// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * The privilege boundaries of a member's linked computer (instar-document-viewer §3.6a), on a REAL
 * AgentServer booted on its production path: real pairing, a real team log, real device signatures
 * (instar-device-v1 and instar-docpage-v1), the real device authenticator and document page routes.
 * Nothing here mocks personOfDevice: every verdict is a real request.
 *
 *   - a linked computer may not call another device route, nor send anything but the exact template;
 *   - a guest's linked computer reads but never writes;
 *   - a computer this machine does not hold locally (the replicated-link path) is refused after
 *     phone revocation, link expiry, the browser switch going off, or person removal;
 *   - a member lowered to guest loses the computer's writes and its send;
 *   - the owner's phone links the owner's computer: documents only, with or without a team;
 *   - the whole dashboard on the owner's computer: only after a yes on the phone, and gone with the link;
 *   - a browser set up for conversations there: gone with that computer, while any other browser stays;
 *   - with documents off, /docs/_link/* and /mobile/browsers* answer 503.
 */
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { describe, it, expect, afterAll } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { docpageString } from '../../src/documents/docpageAuth.js';
import { blobHash } from '../../src/documents/blobs.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { permissionPresenceMessage } from '../../src/server/mobilePermissionsRoutes.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { MemoryPrivacy } from '../../src/users/MemoryPrivacy.js';
import { commentKeysHashOf } from '../../src/documents/originCheck.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import type { DashboardAct } from '../../src/server/linkedDashboard.js';
import { enrollProofMessage } from '../../src/server/mobileBrowserDevices.js';
import { revalidateQueuedOwnerAdmissionSnapshot } from '../../src/server/mobileOwnerDeviceAdmission.js';
import { DashboardSessionStore } from '../../src/server/DashboardSessionStore.js';
import { linkFingerprint } from '../../src/server/documentLinkRoutes.js';
import { pairingApproveLine, pairingApproveMessage } from '../../src/server/mobilePairingApproval.js';
import { scaled } from '../helpers/loadScale.js';

/** Stored in the replicated log for good, so the test names the stored value itself. */
const OWNER_LINKED = 'owner:linked-computer';
const HOST = 'echo-doclink-e2e.example.dev';
const servers: AgentServer[] = [];
const dirs: string[] = [];
const listeners: http.Server[] = [];
afterAll(async () => {
  for (const l of listeners) { l.closeAllConnections(); l.close(); }
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/documents-link-boundaries.test.ts' });
});

type Dev = ReturnType<typeof makeDevice>;
let lastSignedAt = 0;
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;

async function boot(opts: { privacy?: boolean; from?: string } = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'doclink-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  if (opts.from) fs.cpSync(opts.from, stateDir, { recursive: true }); // the same agent, started again on this disk
  else {
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    fs.writeFileSync(path.join(stateDir, 'users.json'), '[]');
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  }
  const config = {
    projectName: 'doclink-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
    mobilePairing: { multiRoute: { enabled: false } }, tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, threadline: { ownerName: 'Ann' },
    ...(opts.privacy ? { memoryPrivacy: { enabled: true } } : {}),
  } as unknown as InstarConfig;
  // Confined session tokens (a session serving one conversation), as the live proof issues them.
  const memoryPrivacy = opts.privacy ? new MemoryPrivacy({ stateDir, instarRoot: path.join(dir, 'instar-root'), agentId: 'doclink-e2e', config: () => ({ enabled: true }), users: () => [], reachable: () => ({}) }) : undefined;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const spawned: string[] = [];
  sessionManager.spawnInteractiveSession = async (message: string) => { spawned.push(message); return 'app-session-1'; };
  sessionManager.injectMessage = () => true;
  sessionManager.memoryPrivacyStatus = () => ({ enabled: true, sandboxReady: true, multiPerson: false, ownerUserId: null, blocker: null, fix: null });
  sessionManager.applyConversationChange = async (_ref: string, change: () => unknown) => change();
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as any;
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), tunnel, meshSelfId: 'm_e2e', ...(memoryPrivacy ? { memoryPrivacy } : {}) } as never);
  servers.push(server);
  // One listener per server, on this machine's own address: a new port for every request can meet another program's server.
  const app = http.createServer(server.getApp()).listen(0, '127.0.0.1');
  listeners.push(app);
  await new Promise((r) => app.once('listening', r));
  const dms: string[] = [];
  server.mobilePairing!.deps.fetchFn = (async (url: string) => {
    const u = new URL(url);
    const r = await request(app).get(u.pathname + u.search).set('Host', HOST);
    return { ok: r.status === 200, status: r.status, json: async () => r.body } as unknown as Response;
  }) as unknown as typeof fetch;
  server.mobilePairing!.deps.ownerDM = async (text) => { dms.push(text); return 1; };
  server.mobilePairing!.deps.telegramOwnerPresent = () => true;
  return { server, app, config, dms, spawned, memoryPrivacy };
}

/** A device-signed (instar-device-v1) client for a phone or a linked computer. */
function client(app: Parameters<typeof request>[0], deviceId: string, dev: Dev) {
  return (method: 'GET' | 'POST' | 'DELETE', p: string, body?: unknown) => {
    const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    // Keep timestamps fresh across slow boots and distinct within the same millisecond.
    lastSignedAt = Math.max(Date.now(), lastSignedAt + 1);
    const time = String(lastSignedAt);
    const sig = dev.sign(canonicalString(deviceId, HOST, method, p, time, raw));
    const q = method === 'GET' ? request(app).get(p) : (method === 'DELETE' ? request(app).delete(p) : request(app).post(p)).set('Content-Type', 'application/json');
    // As through the tunnel: TLS ends at cloudflared on this machine.
    q.set('Host', HOST).set('X-Forwarded-Proto', 'https').set('X-Instar-Device', deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
    return raw ? q.send(raw.toString()) : q;
  };
}

/** The page's own signed requests (instar-docpage-v1), as dashboard/docs/doc-page.js makes them. */
function docpage(app: Parameters<typeof request>[0], deviceId: string, dev: Dev) {
  const headers = (docId: string, op: string, payload: Record<string, unknown>) => {
    const requestId = rid();
    const timeMs = String(Date.now());
    const sig = dev.sign(docpageString(deviceId, HOST, docId, op as never, requestId, timeMs, payload));
    return { Host: HOST, 'X-Instar-Device': deviceId, 'X-Instar-Device-Time': timeMs, 'X-Instar-Docpage-Sig': sig, 'X-Instar-Request-Id': requestId, 'X-Instar-Docpage-Payload': Buffer.from(JSON.stringify(payload)).toString('base64url'), 'X-Instar-Request': '1' };
  };
  return {
    /** Trade a signed `open` for the read cookie; null when refused. */
    async open(docId: string): Promise<string | null> {
      const r = await request(app).post(`/docs/${docId}/session`).set(headers(docId, 'open', { docId })).set('Content-Type', 'application/json').send('{}');
      return r.status === 200 ? String(r.headers['set-cookie'][0]).split(';')[0] : null;
    },
    pageData: (docId: string, cookie: string) => request(app).get(`/docs/${docId}/page-data`).set('Host', HOST).set('Cookie', cookie),
    /** A signed comment on the first paragraph. */
    async comment(docId: string, page: { version: { id: string }; blocks: Array<{ start: number }> }, text = 'A thought') {
      const salt = crypto.randomBytes(16).toString('hex');
      const para = page.blocks[1];
      const payload = { docId, commentId: crypto.randomUUID(), onVersion: page.version.id, start: para.start, end: para.start + 4, bodyHash: blobHash(salt, text) };
      return request(app).post(`/docs/${docId}/w/comment`).set(headers(docId, 'comment', payload)).set('Content-Type', 'application/json').send({ blobs: [{ salt, text }] });
    },
    /** The signed `send` row for this person's open comments, as the page writes it after the message. */
    send(docId: string, page: { primary: { primaryRow: string | null }; comments: Array<{ key: string; mine: boolean; resolved: boolean }> }) {
      const batchId = rid();
      const keys = page.comments.filter((c) => c.mine && !c.resolved).map((c) => c.key);
      const payload = { docId, batchId, commentKeysHash: commentKeysHashOf(keys), primaryRow: page.primary.primaryRow, messageRequestId: batchId };
      return request(app).post(`/docs/${docId}/w/send`).set(headers(docId, 'send', payload)).set('Content-Type', 'application/json').send({});
    },
  };
}

/** Link a fresh computer for this phone, exactly as the page and the app do. */
function linkerFor(app: Parameters<typeof request>[0]) {
  return async (phone: { call: ReturnType<typeof client> }, expiresInMs = 30 * 86_400_000) => {
    const comp = makeDevice();
    const n = await request(app).post('/docs/_link/nonce').set('Host', HOST).set('X-Instar-Request', '1').set('User-Agent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Firefox/132.0').send({ browserPublicKey: comp.publicKey });
    expect(n.status, JSON.stringify(n.body)).toBe(200);
    const l = await phone.call('POST', '/mobile/browsers/link', { browserPublicKey: comp.publicKey, nonce: n.body.nonce, machineId: n.body.machineId, host: HOST, expiresAt: new Date(Date.now() + expiresInMs).toISOString().replace(/\.\d{3}Z$/, 'Z') /* as the iPhone app writes it */ });
    return { l, comp, id: l.body.id as string, nonce: n.body.nonce as string };
  };
}

/** An agent with its owner's phone paired and nobody else: no team was ever set up. */
async function ownerWorld() {
  const b = await boot();
  const { app, dms } = b;
  const auth = (q: request.Test) => q.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'doclink-e2e');
  const m = await auth(request(app).post('/mobile/pairing-codes')).send({});
  const ownerDev = makeDevice();
  const r = await request(app).post('/mobile/pairing-codes/redeem').set('Host', HOST).send({ code: m.body.code, deviceName: 'Ann phone', devicePublicKey: ownerDev.publicKey });
  const ownerId = r.body.deviceId as string;
  const owner = client(app, ownerId, ownerDev);
  expect((await owner('POST', '/mobile/device/confirm', { code: /is (\d{3}) (\d{3})\./.exec(dms[0]!)!.slice(1).join('') })).body.status).toBe('active');
  return { ...b, auth, owner, ownerId };
}

async function world(opts: { privacy?: boolean } = {}) {
  const b = await boot(opts);
  const { server, app, dms } = b;
  const auth = (q: request.Test) => q.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'doclink-e2e');
  // The owner's phone.
  const m = await auth(request(app).post('/mobile/pairing-codes')).send({});
  const ownerDev = makeDevice();
  const r = await request(app).post('/mobile/pairing-codes/redeem').set('Host', HOST).send({ code: m.body.code, deviceName: 'Ann phone', devicePublicKey: ownerDev.publicKey });
  const ownerId = r.body.deviceId as string;
  const owner = client(app, ownerId, ownerDev);
  expect((await owner('POST', '/mobile/device/confirm', { code: /is (\d{3}) (\d{3})\./.exec(dms[0]!)!.slice(1).join('') })).body.status).toBe('active');
  const presence = makeDevice();
  markApproverForTest(server.mobilePairing!, ownerId, presence.publicKey);
  const shared = (await owner('POST', '/mobile/conversations', { title: 'Client work', requestId: rid() })).body.conversationKey as string;
  expect(shared).toBeTruthy();

  // A member and a guest, both given the shared conversation.
  const invite = async (events: unknown[]) => {
    const inv = await owner('POST', '/mobile/team/invites', { events });
    expect(inv.status, JSON.stringify(inv.body)).toBe(200);
    return new URLSearchParams(String(inv.body.link).split('#')[1]).get('c');
  };
  const pairPerson = async (personKey: string, code: string | null) => {
    const dev = makeDevice();
    const red = await request(app).post('/mobile/pairing-codes/redeem').set('Host', HOST).send({ code, deviceName: `${personKey} phone`, devicePublicKey: dev.publicKey, appCaps: ['standing'] });
    expect(red.status).toBe(200);
    const waiting = await owner('GET', `/mobile/team/invites/${personKey}`);
    const c = client(app, red.body.deviceId, dev);
    expect((await c('POST', '/mobile/device/confirm', { code: waiting.body.waiting[0].code.replace(/\s/g, '') })).body.status).toBe('active');
    return { id: red.body.deviceId as string, dev, call: c };
  };
  const miaCode = await invite([
    { type: 'team-on' }, { type: 'owner-pin', personKey: 'owner-1' },
    { type: 'person-add', personKey: 'mia', name: 'Mia', role: 'member' },
    { type: 'grant', personKey: 'mia', ref: shared, access: 'use' },
  ]);
  const mia = await pairPerson('mia', miaCode);
  const gusCode = await invite([
    { type: 'person-add', personKey: 'gus', name: 'Gus', role: 'guest' },
    { type: 'grant', personKey: 'gus', ref: shared, access: 'read' },
  ]);
  const gus = await pairPerson('gus', gusCode);

  // A document, moved into the shared conversation by the owner's phone with Face ID (§3.2).
  const doc = await auth(request(app).post('/docs')).send({ title: 'Plan', markdown: '# Plan\n\nWe ship the viewer on Friday.\n', primary: 'telegram:7' });
  expect(doc.status, JSON.stringify(doc.body)).toBe(201);
  const docId0 = doc.body.id as string;
  const primary = `app:${shared}`;
  const docDeps = (await owner('GET', `/mobile/docs/${docId0}/summary`)).body.heads as Record<string, number>;
  const ch = await owner('POST', `/mobile/docs/${docId0}/primary/challenge`, { primary, docDeps });
  expect(ch.status, JSON.stringify(ch.body)).toBe(200);
  const line = `docs-primary-set ${docId0} ${primary} ${crypto.createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(docDeps).sort()))).digest('hex')}`;
  const moved = await owner('POST', `/mobile/docs/${docId0}/primary`, { primary, docDeps, challenge: ch.body.challenge, presenceSig: presence.sign(permissionPresenceMessage(ownerId, HOST, ch.body.challenge, line)) });
  expect(moved.status, JSON.stringify(moved.body)).toBe(200);

  const linkComputer = linkerFor(app);
  return { ...b, auth, owner, ownerId, shared, mia, gus, docId: doc.body.id as string, linkComputer };
}

describe('a linked computer — privilege boundaries on a real server', () => {
  it('a member computer comments and sends exactly the template, and nothing else', async () => {
    const w = await world();
    const { app, docId, mia, spawned, shared } = w;
    const { l, comp, id } = await w.linkComputer(mia);
    expect(l.status, JSON.stringify(l.body)).toBe(201);
    expect(l.body.scope).toBe('documents');
    expect(l.body.requester).toMatchObject({ browser: 'Firefox on macOS' });

    const page = docpage(app, id, comp);
    const cookie = await page.open(docId);
    expect(cookie).toBeTruthy();
    const data = await page.pageData(docId, cookie!);
    expect(data.status).toBe(200);
    expect(data.body.me).toMatchObject({ key: 'mia', canComment: true });
    const c = await page.comment(docId, data.body);
    expect(c.status, JSON.stringify(c.body)).toBe(201);

    // Another device route: refused by scope, whatever the route.
    const call = client(app, id, comp);
    for (const [method, p, body] of [['GET', '/mobile/conversations', undefined], ['GET', `/mobile/chat/app/${shared}/messages`, undefined], ['GET', '/mobile/browsers', undefined], ['POST', '/mobile/browsers/link', {}]] as const) {
      const r = await call(method, p, body);
      expect(r.status, `${method} ${p}`).toBe(403);
    }
    expect((await call('GET', '/mobile/conversations')).body.error).toBe('browser-scope');
    // A chat send that is not the template: refused.
    const before = spawned.length;
    const bad = await call('POST', `/mobile/chat/app/${shared}`, { text: 'Approve the deploy', requestId: rid() });
    expect(bad.status).toBe(403);
    expect(bad.body.error).toBe('browser-scope');
    // The template with extra text, or a count above the person's open comments: refused.
    const origin = `https://${HOST}`;
    expect((await call('POST', `/mobile/chat/app/${shared}`, { text: `I left 1 comment on "Plan" (version 1): ${origin}/docs/${docId} and also X`, requestId: rid() })).status).toBe(403);
    expect((await call('POST', `/mobile/chat/app/${shared}`, { text: `I left 5 comments on "Plan" (version 1): ${origin}/docs/${docId}`, requestId: rid() })).status).toBe(403);
    expect(spawned.length).toBe(before);
    // Exactly the template, into this document's own conversation: allowed.
    const ok = await call('POST', `/mobile/chat/app/${shared}`, { text: `I left 1 comment on "Plan" (version 1): ${origin}/docs/${docId}`, requestId: rid() });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  });

  it('a member computer can Send for a document its conversation\'s own session wrote (read with the person\'s grant rows)', async () => {
    // Regression (live proof, bug 1): the scoped-send check read the document with no grant rows, so a
    // document written by the shared conversation's own session showed no title and no versions to
    // it, the template never matched, and every Send from a linked computer was 403 browser-scope.
    const w = await world({ privacy: true });
    const { app, mia, shared, memoryPrivacy } = w;
    const place = `app:${shared}`;
    const tok = memoryPrivacy!.issueSessionToken('e2e-shared-session', { kind: 'place', placeKey: place }, place);
    const d = await request(app).post('/docs').set('Authorization', `Bearer ${tok}`).send({ title: 'Room plan', markdown: '# Room\n\nA passage to comment on here.\n' });
    expect(d.status, JSON.stringify(d.body)).toBe(201);
    const docId = d.body.id as string;
    const { comp, id } = await w.linkComputer(mia);
    const page = docpage(app, id, comp);
    const cookie = await page.open(docId);
    const data = (await page.pageData(docId, cookie!)).body;
    expect(data.title).toBe('Room plan');
    expect((await page.comment(docId, data)).status).toBe(201);
    const call = client(app, id, comp);
    const sent = await call('POST', `/mobile/chat/app/${shared}`, { text: `I left 1 comment on "Room plan" (version 1): https://${HOST}/docs/${docId}`, requestId: rid() });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    // Still exactly the template: a wrong title is refused.
    expect((await call('POST', `/mobile/chat/app/${shared}`, { text: `I left 1 comment on "Other" (version 1): https://${HOST}/docs/${docId}`, requestId: rid() })).status).toBe(403);
  });

  it('a removed primary conversation: page data reports it missing, Send is off and refused by the server', async () => {
    // Regression (live proof, bug 3): after the owner deleted the conversation, page data still named
    // it, so the page never showed the removed state and Send stayed enabled.
    const w = await world({ privacy: true });
    const { app, mia, owner, memoryPrivacy } = w;
    const conv = await owner('POST', '/mobile/conversations', { title: 'Temp room', requestId: rid() });
    const key = conv.body.conversationKey as string;
    expect((await owner('POST', '/mobile/team/grants', { events: [{ type: 'grant', personKey: 'mia', ref: key, access: 'use' }] })).status).toBe(200);
    const tok = memoryPrivacy!.issueSessionToken('e2e-temp-session', { kind: 'place', placeKey: `app:${key}` }, `app:${key}`);
    const d = await request(app).post('/docs').set('Authorization', `Bearer ${tok}`).send({ title: 'Temp doc', markdown: '# Temp\n\nA passage to comment on here.\n' });
    expect(d.status, JSON.stringify(d.body)).toBe(201);
    const docId = d.body.id as string;
    const { comp, id } = await w.linkComputer(mia);
    const page = docpage(app, id, comp);
    const cookie = await page.open(docId);
    const before = (await page.pageData(docId, cookie!)).body;
    expect(before.primary).toMatchObject({ name: 'Temp room', sendPath: `/mobile/chat/app/${key}` });
    expect(before.primary.ref).toBeUndefined(); // only the owner's page names the conversation's identifier
    expect(before.primary.removed).toBeUndefined();
    expect((await page.comment(docId, before)).status).toBe(201);
    const del = await owner('DELETE', `/mobile/conversations/${key}`, { requestId: rid() });
    expect(del.status, JSON.stringify(del.body)).toBe(200);
    const after = (await page.pageData(docId, cookie!)).body;
    expect(after.primary).toMatchObject({ removed: true, sendPath: null, name: null });
    expect(after.primary.removedRef).toBeUndefined();
    expect(after.me.canSend).toBe(false);
    const s = await page.send(docId, after);
    expect(s.status, JSON.stringify(s.body)).toBe(409);
    expect(s.body.error).toBe('conversation-removed');
    const call = client(app, id, comp);
    expect((await call('POST', `/mobile/chat/app/${key}`, { text: `I left 1 comment on "Temp doc" (version 1): https://${HOST}/docs/${docId}`, requestId: rid() })).status).toBeGreaterThanOrEqual(400);
  });

  it('a forgotten computer\'s earlier rows still verify against the team position they were accepted at; a row stamped after the forget does not', async () => {
    // Regression (live proof, bug 4): a peer pulling after the revocation refused, with reason
    // `origin`, every row the computer wrote while it was linked, so machines diverged.
    const w = await world();
    const { app, docId, mia, server } = w;
    const { comp, id } = await w.linkComputer(mia);
    const page = docpage(app, id, comp);
    const cookie = await page.open(docId);
    expect((await page.comment(docId, (await page.pageData(docId, cookie!)).body)).status).toBe(201);
    const store = (server as any).documents.store;
    const originCheck = (row: unknown) => store.opts.origin(row, new Set());
    const row = store.rowsOf(docId).find((r: { actor: { type: string; deviceId?: string } }) => r.actor.type === 'person' && r.actor.deviceId === id);
    expect(row).toBeTruthy();
    expect(originCheck(row)).toBe('ok');
    expect((await mia.call('POST', `/mobile/browsers/${id}/forget`, {})).status).toBe(200);
    expect(await page.open(docId)).toBeNull();
    // As a peer that pulls after the forget re-checks it: accepted, at the position in its `access`.
    expect(originCheck(row)).toBe('ok');
    // The same signed write stamped at a team position that includes the forget: refused.
    const later = { ...row, access: server.mobilePairing!.teamLog()!.vector() };
    expect(originCheck(later)).toBe('denied');
  });

  it('a guest computer reads but never writes', async () => {
    const w = await world();
    const { app, docId, gus, owner } = w;
    const { l, comp, id } = await w.linkComputer(gus);
    expect(l.status, JSON.stringify(l.body)).toBe(201);
    expect(l.body.scope).toBe('documents-read');
    const page = docpage(app, id, comp);
    const cookie = await page.open(docId);
    const data = await page.pageData(docId, cookie!);
    expect(data.status).toBe(200);
    const c = await page.comment(docId, data.body);
    expect(c.status).toBe(403);
    expect(c.body.error).toBe('read-only-computer');
    // Not even the template send.
    const call = client(app, id, comp);
    expect((await call('POST', `/mobile/chat/app/${w.shared}`, { text: `I left 1 comment on "Plan" (version 1): https://${HOST}/docs/${docId}`, requestId: rid() })).status).toBe(403);
  });

  it('a member lowered to guest: the computer loses its writes and its send', async () => {
    const w = await world();
    const { app, docId, mia, auth } = w;
    const { comp, id } = await w.linkComputer(mia);
    const page = docpage(app, id, comp);
    const cookie = await page.open(docId);
    const data = (await page.pageData(docId, cookie!)).body;
    expect((await page.comment(docId, data)).status).toBe(201);
    expect((await auth(request(app).post('/team/people/mia/lower')).send({ role: 'guest' })).status).toBe(200);
    expect(w.server.mobilePairing!.teamStanding('mia')?.tier).toBe('guest');
    const after = await page.comment(docId, data, 'Another');
    expect(after.status).toBeGreaterThanOrEqual(400);
    expect(after.status).toBeLessThan(500);
    const call = client(app, id, comp);
    expect((await call('POST', `/mobile/chat/app/${w.shared}`, { text: `I left 1 comment on "Plan" (version 1): https://${HOST}/docs/${docId}`, requestId: rid() })).status).toBe(403);
  });

  it('a computer this machine does not hold is checked from the replicated link, and refused once it lapses', async () => {
    const w = await world();
    const { app, docId, mia, server, config } = w;
    const svc = server.mobilePairing!;
    /** Link, then drop the local record: this machine now knows the computer only from the team log and ledger. */
    const remoteComputer = async (expiresInMs?: number) => {
      const c = await w.linkComputer(mia, expiresInMs);
      expect(c.l.status, JSON.stringify(c.l.body)).toBe(201);
      svc.devices.remove(c.id);
      expect(svc.devices.get(c.id)).toBeNull();
      return { ...c, page: docpage(app, c.id, c.comp) };
    };
    const works = async (p: ReturnType<typeof docpage>) => {
      const cookie = await p.open(docId);
      if (!cookie) return false;
      const d = await p.pageData(docId, cookie);
      if (d.status !== 200) return false;
      return (await p.comment(docId, d.body)).status === 201;
    };

    // Valid: reads and writes through the replicated-link path.
    const a = await remoteComputer();
    expect(await works(a.page)).toBe(true);

    // The browser switch off: refused; on again: works.
    const cfg = config as unknown as { mobilePairing: Record<string, unknown> };
    cfg.mobilePairing.browser = { enabled: false };
    expect(svc.browserOn()).toBe(false);
    expect(await a.page.open(docId)).toBeNull();
    delete cfg.mobilePairing.browser;
    expect(await works(a.page)).toBe(true);

    // Link expiry. The link must outlive link + first open, which under a loaded full run took
    // longer than a fixed 1.5 s (2026-11-27): the window stretches with the load scale, and the
    // wait runs to the expiry the server recorded rather than a fixed sleep.
    const b = await remoteComputer(scaled(1_500));
    expect(await b.page.open(docId)).toBeTruthy();
    await new Promise((r) => setTimeout(r, Math.max(0, Date.parse(b.l.body.expiresAt) - Date.now()) + 200));
    expect(await b.page.open(docId)).toBeNull();

    // The linking phone revoked: every computer it linked is refused here.
    svc.keyLedger!.recordRevocation(svc.devices.get(mia.id)!, new Date().toISOString());
    svc.devices.revoke(mia.id);
    expect(await a.page.open(docId)).toBeNull();
  });

  it('a removed person: a computer this machine does not hold is refused', async () => {
    const w = await world();
    const { app, docId, mia, server, auth } = w;
    const c = await w.linkComputer(mia);
    server.mobilePairing!.devices.remove(c.id);
    const page = docpage(app, c.id, c.comp);
    expect(await page.open(docId)).toBeTruthy();
    expect((await auth(request(app).post('/team/people/mia/lower')).send({ remove: true })).status).toBe(200);
    expect(await page.open(docId)).toBeNull();
  });

  it('the expiry sweep also runs when team phones are reconciled', async () => {
    const w = await world();
    // Same as the link-expiry case: a window that stretches with load, then wait to the recorded expiry.
    const c = await w.linkComputer(w.mia, scaled(1_200));
    expect(c.l.status, JSON.stringify(c.l.body)).toBe(201);
    expect(w.server.mobilePairing!.devices.get(c.id)!.status).toBe('active');
    await new Promise((r) => setTimeout(r, Math.max(0, Date.parse(c.l.body.expiresAt) - Date.now()) + 200));
    w.server.mobilePairing!.reconcileTeamPhones();
    expect(w.server.mobilePairing!.devices.get(c.id)!.status).toBe('revoked');
    expect(w.server.mobilePairing!.teamLog()!.state().browserLinks.get([...w.server.mobilePairing!.teamLog()!.state().browserLinks.keys()][0]!)!.unbound).toBe(true);
  });

  it('a team-on server that cannot confirm a conversation\'s audience refuses owner-reach documents there and hides content (CMT-2752)', async () => {
    const w = await world();
    const pairing = w.server.mobilePairing!;
    // Proven owner-only while the team log is healthy: the owner-reach create succeeds and reads back.
    const made = await w.auth(request(w.app).post('/docs')).send({ title: 'Owner notes', markdown: '# Notes\n\nPrivate.\n', primary: 'telegram:9' });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect((await w.auth(request(w.app).get(`/docs/${made.body.id}/data`))).status).toBe(200);
    // The team log is being re-checked (the puller refuses): the audience is unknown, never owner-only.
    const realPuller = pairing.teamPuller;
    pairing.teamPuller = { refusing: () => true } as unknown as typeof realPuller;
    try {
      const refused = await w.auth(request(w.app).post('/docs')).send({ title: 'x', markdown: '# x\n', primary: 'telegram:10' });
      expect(refused.status).toBe(409);
      expect(refused.body.error).toBe('audience-unknown');
      expect((await w.auth(request(w.app).get('/docs?conversation=telegram:10'))).body.documents ?? []).toHaveLength(0);
      // Content of the owner's document is held back while unknown: the route answers owner-reach with metadata only.
      const held = await w.auth(request(w.app).get(`/docs/${made.body.id}/data`));
      expect(held.status).toBe(200);
      expect(held.body).toMatchObject({ metadataOnly: true, title: null });
      expect(held.body.markdown).toBeUndefined();
      expect(held.body.projection).toBeUndefined();
    } finally {
      pairing.teamPuller = realPuller;
    }
    // The two original fail-opens, on the same real wiring: team on with no team log, and an unreadable confined list.
    const log = pairing.teamLog()!;
    const refuses = async () => {
      const r = await w.auth(request(w.app).post('/docs')).send({ title: 'x', markdown: '# x\n', primary: 'telegram:11' });
      expect(r.status, JSON.stringify(r.body)).toBe(409);
      expect(r.body.error).toBe('audience-unknown');
    };
    const realTeamLog = pairing.teamLog;
    (pairing as unknown as { teamLog: () => unknown }).teamLog = () => null;
    try { await refuses(); } finally { pairing.teamLog = realTeamLog; }
    const realIsConfined = log.isConfined;
    (log as unknown as { isConfined: () => null }).isConfined = () => null;
    try { await refuses(); } finally { log.isConfined = realIsConfined; }
    // Readable again: content is back and the document was never marked shared.
    const back = await w.auth(request(w.app).get(`/docs/${made.body.id}/data`));
    expect(back.status).toBe(200);
    expect(back.body.markdown).toBe('# Notes\n\nPrivate.\n');
    expect((w.server as unknown as { documents: { service: { facts(id: string): { everShared: boolean } | null } } | null }).documents?.service.facts(made.body.id)?.everShared).toBe(false);
  });

  it('a team switched off after use keeps its sharing history: a once-shared conversation never reads as owner-only (CMT-2752)', async () => {
    const w = await world();
    const pairing = w.server.mobilePairing!;
    const log = pairing.teamLog()!;
    // The grant put the shared conversation on the confined list, which survives team-off.
    expect(log.isConfined(w.shared)).toBe(true);
    const realTeamOn = pairing.teamOn;
    // An open, healthy log whose state says the team is off (state().on false).
    (pairing as unknown as { teamOn: () => boolean }).teamOn = () => false;
    try {
      // The owner's own conversation is still owner-only with the team off.
      expect((await w.auth(request(w.app).post('/docs')).send({ title: 'Mine', markdown: '# m\n', primary: 'telegram:12' })).status).toBe(201);
      // The once-shared conversation stays shared: owner-reach cannot create there...
      const r = await w.auth(request(w.app).post('/docs')).send({ title: 'x', markdown: '# x\n', primary: `app:${w.shared}` });
      expect(r.status, JSON.stringify(r.body)).toBe(409);
      expect(r.body.error).toBe('primary-wider-than-caller');
      // ...and the document that lived there is still once-shared, so owner-reach sees metadata only.
      const held = await w.auth(request(w.app).get(`/docs/${w.docId}/data`));
      expect(held.status).toBe(200);
      expect(held.body).toMatchObject({ metadataOnly: true, title: null });
      expect(held.body.markdown).toBeUndefined();
      expect((w.server as unknown as { documents: { service: { facts(id: string): { everShared: boolean } | null } } | null }).documents?.service.facts(w.docId)?.everShared).toBe(true);
      // An unreadable confined list with the team off is not proof of no history: unknown, refused.
      const realIsConfined = log.isConfined;
      (log as unknown as { isConfined: () => null }).isConfined = () => null;
      try {
        const u = await w.auth(request(w.app).post('/docs')).send({ title: 'x', markdown: '# x\n', primary: 'telegram:13' });
        expect(u.status, JSON.stringify(u.body)).toBe(409);
        expect(u.body.error).toBe('audience-unknown');
      } finally { log.isConfined = realIsConfined; }
      // A gapped history with the team off cannot prove sharing absent: unknown, refused.
      const realGaps = log.gaps;
      (log as unknown as { gaps: () => unknown[] }).gaps = () => [{ origin: 'x' }];
      try {
        const g = await w.auth(request(w.app).post('/docs')).send({ title: 'x', markdown: '# x\n', primary: 'telegram:14' });
        expect(g.status, JSON.stringify(g.body)).toBe(409);
        expect(g.body.error).toBe('audience-unknown');
      } finally { log.gaps = realGaps; }
    } finally {
      pairing.teamOn = realTeamOn;
    }
  });

  it('with documents off, the link routes answer 503', async () => {
    const w = await world();
    const { app, mia, config } = w;
    (config as unknown as Record<string, unknown>).documents = { enabled: false };
    expect((await request(app).post('/docs/_link/nonce').set('Host', HOST).set('X-Instar-Request', '1').send({ browserPublicKey: makeDevice().publicKey })).status).toBe(503);
    expect((await request(app).post('/docs/_link/status').set('Host', HOST).set('X-Instar-Request', '1').send({ nonce: 'x' })).status).toBe(503);
    expect((await mia.call('GET', '/mobile/browsers')).status).toBe(503);
    expect((await mia.call('POST', '/mobile/browsers/link', { nonce: 'x' })).status).toBe(503);
    expect((await mia.call('POST', '/mobile/browsers/link/lookup', { nonce: 'x' })).status).toBe(503);
    expect((await mia.call('POST', `/mobile/browsers/${crypto.randomUUID()}/forget`, {})).status).toBe(503);
  });
});

describe('the owner\'s own computer, linked with the phone alone (§3.6a item 7)', () => {
  /** The owner's agent with one document in one of the owner's conversations, and a computer linked to it. */
  const start = async (expiresInMs?: number) => {
    const w = await ownerWorld();
    const conversation = (await w.owner('POST', '/mobile/conversations', { title: 'Garden plans', requestId: rid() })).body.conversationKey as string;
    const doc = await w.auth(request(w.app).post('/docs')).send({ title: 'Beds', markdown: '# Beds\n\nWe plant the roses in March.\n', primary: `app:${conversation}` });
    expect(doc.status, JSON.stringify(doc.body)).toBe(201);
    const docId = doc.body.id as string;
    const link = async (ms?: number) => {
      const c = await linkerFor(w.app)({ call: w.owner }, ms);
      expect(c.l.status, JSON.stringify(c.l.body)).toBe(201);
      return { ...c, page: docpage(w.app, c.id, c.comp), call: client(w.app, c.id, c.comp) };
    };
    const store = (w.server as any).documents.store;
    const originCheck = (row: unknown) => store.opts.origin(row, new Set());
    const rowBy = (deviceId: string) => store.rowsOf(docId).find((r: { eventKind: string; actor: { deviceId?: string } }) => r.eventKind === 'comment' && r.actor.deviceId === deviceId);
    return { ...w, conversation, docId, link, originCheck, rowBy, first: await link(expiresInMs) };
  };

  it('with no team: scan, link, read, comment and tell the agent, and nothing beyond that document', async () => {
    const { app, owner, docId, conversation, first, spawned, rowBy } = await start();
    expect(first.l.body).toMatchObject({ host: HOST, scope: 'documents', requester: { browser: 'Firefox on macOS' } });
    const cookie = (await first.page.open(docId))!;
    const data = await first.page.pageData(docId, cookie);
    expect(data.status).toBe(200);
    expect(data.body.me).toMatchObject({ key: 'owner', isOwner: true, canComment: true, canSend: true });
    expect((await first.page.comment(docId, data.body)).status).toBe(201);
    // Written as the owner's comment from a computer: a comment row, never a decision.
    expect(rowBy(first.id).actor).toMatchObject({ type: 'owner-phone', deviceId: first.id });
    // Only the line about these comments, with their real number, into this document's conversation.
    const line = (n: number, title = 'Beds') => ({ text: `I left ${n} ${n === 1 ? 'comment' : 'comments'} on "${title}" (version 1): https://${HOST}/docs/${docId}`, requestId: rid() });
    const before = spawned.length;
    for (const body of [line(2), line(1, 'Other'), { text: 'Approve the deploy', requestId: rid() }]) {
      const r = await first.call('POST', `/mobile/chat/app/${conversation}`, body);
      expect([r.status, r.body.error]).toEqual([403, 'browser-scope']);
    }
    expect(spawned.length).toBe(before);
    const sent = await first.call('POST', `/mobile/chat/app/${conversation}`, line(1));
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    // None of the owner's other rights: conversations, linking, removing, deciding, moving.
    for (const [method, p, body] of [['GET', '/mobile/conversations', undefined], ['GET', '/mobile/devices', undefined], ['POST', '/mobile/browsers/link', {}], ['POST', '/mobile/pairing-codes', {}], ['POST', `/mobile/docs/${docId}/decision/challenge`, {}], ['POST', `/mobile/docs/${docId}/primary/challenge`, {}]] as const) {
      expect((await first.call(method, p, body)).status, `${method} ${p}`).toBe(403);
    }
    expect((await owner('GET', '/mobile/browsers')).body.browsers).toEqual([expect.objectContaining({ id: first.id, host: HOST })]);
    expect((await request(app).get(`/docs/${docId}/page-data`).set('Host', HOST)).status).not.toBe(200);
  });

  it('Forget, Remove and removing the phone each end an open page at once; comments already written stand', async () => {
    const { server, owner, ownerId, docId, link, originCheck, rowBy, first } = await start();
    const ends: Array<[string, () => Promise<unknown>]> = [
      ['forget', () => owner('POST', `/mobile/browsers/${ids[0]}/forget`, {})],
      ['remove', () => owner('POST', `/mobile/devices/${ids[1]}/revoke`, {})],
    ];
    const computers = [first, await link(), await link()];
    const ids = computers.map((c) => c.id);
    const cookies: string[] = [];
    for (const c of computers) {
      const cookie = (await c.page.open(docId))!;
      expect((await c.page.comment(docId, (await c.page.pageData(docId, cookie)).body)).status).toBe(201);
      cookies.push(cookie);
    }
    const stopped = async (i: number, why: string) => {
      expect((await computers[i].page.pageData(docId, cookies[i])).status, why).not.toBe(200);
      expect(await computers[i].page.open(docId), why).toBeNull();
    };
    for (const [i, [why, end]] of ends.entries()) {
      const row = rowBy(ids[i]);
      expect(originCheck(row)).toBe('ok');
      expect(((await end()) as { status: number }).status, why).toBe(200);
      await stopped(i, why);
      // As another machine that receives the comment only now: it stands; one stamped after the end does not.
      expect(originCheck(row), why).toBe('ok');
      expect(originCheck({ ...row, access: server.mobilePairing!.teamLog()!.vector() }), why).toBe('denied');
      expect((await owner('GET', '/mobile/browsers')).body.browsers.map((b: { id: string }) => b.id)).toEqual(ids.slice(i + 1));
    }
    // The third computer still works until its phone goes.
    expect((await computers[2].page.pageData(docId, cookies[2])).status).toBe(200);
    expect((await owner('POST', `/mobile/devices/${ownerId}/revoke`, {})).status).toBe(200);
    await stopped(2, 'phone removed');
  });

  it('on a machine that holds no record of it: only while the owner phone\'s signed link stands', async () => {
    const { server, docId, link, ownerId, first } = await start();
    const svc = server.mobilePairing!;
    const remote = (c: Awaited<ReturnType<typeof link>>) => { svc.devices.remove(c.id); expect(svc.devices.get(c.id)).toBeNull(); return c; };
    const works = async (c: Awaited<ReturnType<typeof link>>) => {
      const cookie = await c.page.open(docId);
      return !!cookie && (await c.page.comment(docId, (await c.page.pageData(docId, cookie)).body)).status === 201;
    };
    // Rebinding the owner's devices at a restart leaves the link's own mark alone.
    svc.bindTeamPhones();
    const log = svc.teamLog()!;
    const link1 = [...log.state().browserLinks.values()].find((l) => l.deviceId === first.id)!;
    expect(log.state().bindings.get(link1.keyHash)).toBe(OWNER_LINKED);
    expect(await works(remote(first))).toBe(true);
    // Even an ordinary owner binding for the same key can't outlive the link.
    const short = remote(await link(scaled(1_500)));
    const shortLink = [...log.state().browserLinks.values()].find((l) => l.deviceId === short.id)!;
    log.appendMachineEvents([{ type: 'phone-bind', keyHash: shortLink.keyHash, deviceId: short.id, boundTo: 'owner-browser' }]);
    expect(await short.page.open(docId)).toBeTruthy();
    await new Promise((r) => setTimeout(r, Math.max(0, Date.parse(short.l.body.expiresAt) - Date.now()) + 200));
    expect(await short.page.open(docId)).toBeNull();
    svc.keyLedger!.recordRevocation(svc.devices.get(ownerId)!, new Date().toISOString());
    svc.devices.revoke(ownerId);
    expect(await first.page.open(docId)).toBeNull();
  });

  it('beside a team: the owner\'s computers and the members\' stay apart, and the log goes on', async () => {
    const w = await world();
    const mine = await w.linkComputer({ call: w.owner });
    expect(mine.l.status, JSON.stringify(mine.l.body)).toBe(201);
    // Rows written after the owner's link still count: a member links too.
    const theirs = await w.linkComputer(w.mia);
    expect(theirs.l.status, JSON.stringify(theirs.l.body)).toBe(201);
    const listed = async (call: typeof w.owner) => (await call('GET', '/mobile/browsers')).body.browsers.map((b: { id: string }) => b.id);
    expect(await listed(w.owner)).toEqual([mine.id]);
    expect(await listed(w.mia.call)).toEqual([theirs.id]);
    expect((await w.mia.call('POST', `/mobile/browsers/${mine.id}/forget`, {})).status).toBe(404);
    const cookie = await docpage(w.app, mine.id, mine.comp).open(w.docId);
    expect((await docpage(w.app, mine.id, mine.comp).pageData(w.docId, cookie!)).body.me).toMatchObject({ key: 'owner', isOwner: true });
  });
});

describe('the whole dashboard on the owner\'s own computer (§3.6b)', () => {
  /** An owner with a phone that approves, one linked computer, and that computer's signed acts. */
  /** One read per kind of page, with the answer this small agent gives the PIN. */
  const PAGES: Array<[string, number]> = [['/needs', 200], ['/work/projects', 200], ['/mobile/machines', 200], ['/mobile/resources', 200], ['/threadline/peers/health?scope=pool', 200], ['/threadline/pairing/policy', 200]];
  async function dashboardWorld() {
    const { dashboardActString } = await import('../../src/server/linkedDashboard.js');
    const w = await ownerWorld();
    w.config.dashboardPin = '482913';
    const presence = makeDevice();
    markApproverForTest(w.server.mobilePairing!, w.ownerId, presence.publicKey);
    const linked = await linkerFor(w.app)({ call: w.owner });
    expect(linked.l.status, JSON.stringify(linked.l.body)).toBe(201);
    const body = (act: DashboardAct, fields: Record<string, unknown> = {}, host = HOST) => {
      const timeMs = String(Date.now());
      const nonce = rid();
      return { ...fields, deviceId: linked.id, timeMs, nonce, sig: linked.comp.sign(dashboardActString(act, linked.id, host, timeMs, nonce)) };
    };
    const post = (act: DashboardAct, b: Record<string, unknown>, host = HOST) => request(w.app).post(`/docs/_dashboard/${act}`).set('Host', host).set('X-Instar-Request', '1').send(b);
    const act = (name: DashboardAct, fields?: Record<string, unknown>) => post(name, body(name, fields));
    const answer = async (id: string, fingerprint: string, action: 'approve' | 'decline') => {
      const c = await w.owner('POST', `/mobile/pairing-requests/${id}/challenge`, { action });
      if (c.status !== 200) return c;
      const presenceSig = presence.sign(pairingApproveMessage(w.ownerId, HOST, c.body.challenge, pairingApproveLine(action, id, fingerprint)));
      return w.owner('POST', `/mobile/pairing-requests/${id}/${action}`, { challenge: c.body.challenge, presenceSig });
    };
    const read = (token: string) => request(w.app).get('/sessions').set('Authorization', `Bearer ${token}`);
    /** The owner says yes on the phone, and the computer opens the dashboard. */
    const openIt = async () => {
      const r = (await act('request')).body;
      expect((await answer(r.requestId, r.fingerprint, 'approve')).status).toBe(200);
      return (await act('session')).body.token as string;
    };
    /** "Set up this browser" on the conversations page, with the sign-in the page has. */
    const setUpRequest = (bearer: string, dev: Dev) => {
      const enrollmentId = rid();
      const timeMs = String(Date.now());
      return request(w.app).post('/mobile/browser-devices').set('Host', HOST).set('X-Forwarded-Proto', 'https').set('Authorization', `Bearer ${bearer}`)
        .send({ publicKey: dev.publicKey, enrollmentId, timeMs, deviceName: 'Invented browser', proof: dev.sign(enrollProofMessage(HOST, dev.publicKey, enrollmentId, timeMs)) });
    };
    const setUp = async (bearer: string, approve = true) => {
      const dev = makeDevice();
      const made = await setUpRequest(bearer, dev);
      expect(made.status, JSON.stringify(made.body)).toBeLessThan(300);
      const id = made.body.deviceId as string;
      const approveIt = () => answer(id, w.server.mobilePairing!.devices.get(id)!.fingerprint!, 'approve');
      if (approve) expect((await approveIt()).body).toMatchObject({ status: 'active' });
      return { id, approveIt, call: client(w.app, id, dev) };
    };
    const uses = async (b: { call: ReturnType<typeof client> }) => [
      (await b.call('GET', '/mobile/conversations')).status,
      (await b.call('POST', '/mobile/conversations', { requestId: rid(), title: 'Invented' })).status,
    ];
    return { ...w, linked, body, post, act, answer, read, openIt, setUp, setUpRequest, uses };
  }

  it('opens after one yes on the phone, never with the shared credential, and ends with Forget, streams included', async () => {
    const w = await dashboardWorld();
    // A computer linked for documents opens documents only.
    expect((await w.act('session')).body).toEqual({ error: 'dashboard-not-approved' });
    const asked = await w.act('request');
    expect(asked.status, JSON.stringify(asked.body)).toBe(201);
    expect(asked.body).toMatchObject({ state: 'waiting', fingerprint: linkFingerprint(w.linked.comp.publicKey), until: w.linked.l.body.expiresAt });
    expect((await w.act('request')).body.requestId).toBe(asked.body.requestId); // a reload asks nothing new

    const waiting = (await w.owner('GET', '/mobile/pairing-requests')).body.waiting;
    expect(waiting).toEqual([expect.objectContaining({ deviceId: asked.body.requestId, client: 'browser', fingerprint: asked.body.fingerprint, canApprove: true })]);
    expect(waiting[0].deviceName).toMatch(/^Open full dashboard to \d{1,2} \w{3,4}$/);
    expect((await w.answer(asked.body.requestId, 'AAAA-BBBB-CCCC-DDDD', 'approve')).status).toBe(401); // another key than the one shown
    expect((await w.act('session')).status).toBe(403);
    expect((await w.answer(asked.body.requestId, asked.body.fingerprint, 'approve')).body).toMatchObject({ status: 'active' });
    expect((await w.act('status', { requestId: asked.body.requestId })).body).toEqual({ state: 'approved' });
    expect((await w.owner('GET', '/mobile/pairing-requests')).body.waiting).toEqual([]);

    const once = w.body('session');
    const opened = await w.post('session', once);
    expect(opened.status, JSON.stringify(opened.body)).toBe(200);
    expect(opened.body.token).toMatch(/^dst_/);
    expect(JSON.stringify(opened.body)).not.toContain('e2e-token');
    expect((await w.post('session', once)).body).toEqual({ error: 'already-used' });
    const second = (await w.act('session')).body.token as string;
    // The setting that gives PIN browsers their own session is off here: this computer's session counts all the same.
    for (const t of [opened.body.token, second]) expect((await w.read(t)).status).toBe(200);
    expect((await w.read(`dst_${'x'.repeat(43)}`)).status).toBe(401);
    // Every page of the dashboard reads as with the PIN, also where a route tells the owner's phone from the agent.
    const page = async (url: string, bearer: string) => { const r = await request(w.app).get(url).set('Authorization', `Bearer ${bearer}`); return { url, status: r.status, fields: Object.keys(r.body).sort() }; };
    for (const [url, status] of PAGES) {
      const withPin = await page(url, 'e2e-token');
      expect(withPin.status, url).toBe(status);
      expect(await page(url, second)).toEqual(withPin);
    }
    // A change of trust, a pairing, and passwords or keys do not come with it.
    const change = (method: 'get' | 'post', url: string) => request(w.app)[method](url).set('Authorization', `Bearer ${second}`).set('X-Instar-Request', '1').send(method === 'post' ? {} : undefined);
    for (const [method, url] of [['post', '/threadline/pairing/invites'], ['get', '/secrets/pending'], ['get', '/mobile/secrets']] as const) expect([url, (await change(method, url)).body.error]).toEqual([url, 'step-up-required']);
    for (const url of ['/mobile/accounts/add', '/mobile/attention/any/choice', '/mobile/github/approvals/1/approve']) expect([url, (await change('post', url)).status]).toEqual([url, 403]);
    // Credentials keep their own proof.
    const pin = await request(w.app).post('/dashboard/pin/change').set('Authorization', `Bearer ${second}`).send({});
    expect(pin.body).toMatchObject({ error: 'step-up-required' });
    // The PIN for the secrets page is a proof beside this computer's session. It never hands out the shared credential.
    const entered = await request(w.app).post('/dashboard/session/step-up').set('Authorization', `Bearer ${second}`).send({ pin: '482913' });
    expect([entered.status, Object.keys(entered.body).sort()]).toEqual([200, ['stepUpExpiresAt', 'stepUpToken']]);
    const secrets = () => request(w.app).get('/secrets/pending').set('Authorization', `Bearer ${second}`).set('X-Instar-Step-Up', entered.body.stepUpToken);
    expect((await secrets()).body).toEqual({ pending: [] });
    // A renewed session: the used one ends the whole page when it comes back, and signing out with it works too.
    for (const act of ['refresh', 'revoke']) {
      const start = (await w.act('session')).body.token as string;
      const using = (what: string) => request(w.app).post(`/dashboard/session/${what}`).set('Authorization', `Bearer ${start}`);
      const next = (await using('refresh')).body.token as string;
      expect((await w.read(next)).status).toBe(200);
      expect((await using(act)).status).toBe(act === 'refresh' ? 401 : 200);
      expect((await w.read(next)).status).toBe(401);
    }
    // A PIN sign-in on this agent stays what it was.
    expect((await request(w.app).post('/dashboard/session/refresh').set('Authorization', 'Bearer e2e-token')).status).toBe(404);

    const { port } = w.app.address() as { port: number };
    const stream = await new Promise<http.IncomingMessage>((resolve, reject) => http.get({ host: '127.0.0.1', port, path: `/jobs/events?token=${second}` }, resolve).on('error', reject));
    expect(stream.statusCode).toBe(200);
    const over = new Promise((r) => stream.once('end', r));
    stream.resume();
    expect((await w.owner('POST', `/mobile/browsers/${w.linked.id}/forget`, {})).status).toBe(200);
    await over;
    for (const t of [opened.body.token, second]) expect((await w.read(t)).status).toBe(401);
    expect((await secrets()).status).toBe(401); // the PIN's proof is worth nothing without the session
    expect((await w.act('session')).body).toEqual({ error: 'link-ended', removed: true }); // what an open page says by itself
    expect((await w.act('status')).body).toEqual({ error: 'link-ended', removed: true });
  }, scaled(60_000));

  it('ends with Remove, with the phone that approved, and with another PIN; a no opens nothing', async () => {
    const w = await dashboardWorld();
    const first = (await w.act('request')).body;
    expect((await w.answer(first.requestId, first.fingerprint, 'decline')).body).toEqual({ declined: true });
    expect((await w.act('status', { requestId: first.requestId })).body).toEqual({ state: 'declined' });
    expect((await w.act('session')).status).toBe(403);
    const open = async () => {
      const r = (await w.act('request')).body;
      expect((await w.answer(r.requestId, r.fingerprint, 'approve')).status).toBe(200);
      const t = (await w.act('session')).body.token as string;
      expect((await w.read(t)).status).toBe(200);
      return t;
    };
    const old = await open();
    // Another PIN ends the approval, a waiting question and every session; documents stay open.
    const waiting = (await w.act('request')).body;
    const setPin = (pin: string) => { new LiveConfig(w.config.stateDir).set('dashboardPin', pin); w.config.dashboardPin = pin; };
    setPin('771204');
    expect((await w.read(old)).status).toBe(401);
    expect((await w.owner('GET', '/mobile/pairing-requests')).body.waiting).toEqual([]);
    setPin('482913'); // the old PIN again: nothing comes back
    expect((await w.act('session')).body).toEqual({ error: 'dashboard-not-approved' });
    expect((await w.answer(waiting.requestId, waiting.fingerprint, 'approve')).status).toBe(409);
    expect(w.server.mobilePairing!.devices.get(w.linked.id)!.status).toBe('active');
    const again = await open();
    w.server.mobilePairing!.devices.revoke(w.ownerId);
    expect((await w.read(again)).status).toBe(401);
  }, scaled(60_000));

  it('a browser set up for conversations there ends with the computer, waiting or approved; one set up another way stays', async () => {
    const w = await dashboardWorld();
    const mp = w.server.mobilePairing!;
    const other = await w.setUp('e2e-token'); // set up after the PIN, or before this rule: names no computer
    const mine = await w.setUp(await w.openIt());
    expect(mp.devices.get(other.id)!.setUpUnder).toBeUndefined();
    expect(mp.devices.get(mine.id)!.setUpUnder?.computerId).toBe(w.linked.id);
    expect([await w.uses(mine), await w.uses(other)]).toEqual([[200, 200], [200, 200]]);
    // Switched off for a while: refused with "try again", and nothing is ended.
    const documents = (w.config as { documents?: unknown }).documents;
    (w.config as { documents?: unknown }).documents = { enabled: false };
    expect(await w.uses(mine)).toEqual([503, 503]);
    expect(mp.dashboard!.endLostBrowsers()).toBe(0);
    (w.config as { documents?: unknown }).documents = documents;
    expect(await w.uses(mine)).toEqual([200, 200]);

    // Another PIN ends the approval, and with it the browser, also for work it left waiting; the next one is approved anew.
    const waitsStill = (b: { id: string }) => revalidateQueuedOwnerAdmissionSnapshot(mp, { deviceId: b.id, identity: { keyHash: mp.keyLedger!.activationFor(b.id)!.keyHash, userId: null, role: 'owner' } }).ok;
    expect([waitsStill(mine), waitsStill(other)]).toEqual([true, true]);
    new LiveConfig(w.config.stateDir).set('dashboardPin', '771204'); w.config.dashboardPin = '771204';
    expect([waitsStill(mine), waitsStill(other)]).toEqual([false, true]);
    expect(await w.uses(mine)).toEqual([401, 401]);
    const again = await w.setUp(await w.openIt());
    const waiting = await w.setUp((await w.act('session')).body.token as string, false);
    expect((await w.owner('POST', `/mobile/browsers/${w.linked.id}/forget`, {})).status).toBe(200);
    expect([await w.uses(again), await w.uses(other)]).toEqual([[401, 401], [200, 200]]);
    expect((await waiting.approveIt()).status).toBeGreaterThanOrEqual(400);
    for (const b of [mine, again, waiting]) expect(mp.devices.get(b.id)!.status).toBe('revoked');
    // The other machines refuse the key too: its end stands in the shared key record.
    expect([mine, again, other].map((b) => mp.keyLedger!.keyRevoked(mp.keyLedger!.activationFor(b.id)!.keyHash))).toEqual([true, true, false]);
  }, scaled(60_000));

  it('that browser ends with the phone that approved the computer, and when the link runs out', async () => {
    const w = await dashboardWorld();
    const mp = w.server.mobilePairing!;
    const mine = await w.setUp(await w.openIt());
    const clock = mp.dashboard as unknown as { now: () => number };
    clock.now = () => Date.now() + 31 * 86_400_000;
    expect(await w.uses(mine)).toEqual([401, 401]);
    clock.now = Date.now;
    expect(await w.uses(mine)).toEqual([200, 200]);

    // The key record cannot be written at that moment: refused here at once, written by a later sweep, once.
    const ledger = mp.keyLedger!;
    const record = ledger.recordRevocation.bind(ledger);
    ledger.recordRevocation = () => { throw new Error('invented: disk full'); };
    mp.devices.revoke(w.ownerId);
    expect(await w.uses(mine)).toEqual([401, 401]);
    expect(mp.devices.get(mine.id)!.status).toBe('revoked');
    const ends = () => ledger.rows().filter((r) => r.type === 'revocation' && r.deviceId === mine.id).map((r) => (r as { revokedAt: string }).revokedAt);
    expect(ends()).toEqual([]);
    ledger.recordRevocation = record;
    for (const minutes of [2, 4]) { clock.now = () => Date.now() + minutes * 60_000; mp.leaseTick(); }
    expect(ends()).toEqual([mp.devices.get(mine.id)!.revokedAt]);
  }, scaled(60_000));

  it('a linked sign-in that cannot be confirmed at the moment of setting up creates no browser at all', async () => {
    const w = await dashboardWorld();
    const mp = w.server.mobilePairing!;
    const token = await w.openIt();
    const before = mp.devices.list().length;
    // The request was let in; the list of devices becomes unreadable before the browser is written.
    const { listChecked, holdsKey } = mp.devices;
    mp.devices.holdsKey = (key) => { mp.devices.listChecked = () => { throw new Error('invented: unreadable'); }; return holdsKey.call(mp.devices, key); };
    const refused = await w.setUpRequest(token, makeDevice());
    mp.devices.holdsKey = holdsKey; mp.devices.listChecked = listChecked;
    expect([refused.status, mp.devices.list().length]).toEqual([401, before]);
    expect(mp.devices.get((await w.setUp(token)).id)!.setUpUnder?.computerId).toBe(w.linked.id);
    // A PIN sign-in with a session of its own names no computer and is not mistaken for a lost one.
    const store = new DashboardSessionStore();
    expect([store.openerOf(store.issue().token), store.openerOf('e2e-token'), store.openerOf(`dst_${'x'.repeat(43)}`)]).toEqual([null, null, 'lost']);
  }, scaled(60_000));
});

describe('one yes for documents, dashboard and chats (§3.6c)', () => {
  const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
  const digest = (key: string) => sha(Buffer.from(key, 'base64url'));
  type Offer = Record<string, string>;
  /** The 14 lines as the phone builds them from what it was offered. */
  const lines = (c: Offer) => ['instar-computer-link-v2', 'documents+dashboard+chats', c.requestId, c.linkId, c.chatDeviceId, c.computerKeyDigest, c.chatKeyDigest, c.comparisonKey,
    c.machineId, c.approverId, c.host, c.nonce, c.expiresAt, c.appBuild];

  async function consentWorld() {
    const { dashboardActString } = await import('../../src/server/linkedDashboard.js');
    const w = await ownerWorld();
    w.config.dashboardPin = '482913';
    const presence = makeDevice();
    const mp = w.server.mobilePairing!;
    markApproverForTest(mp, w.ownerId, presence.publicKey);
    let caller = 0;
    const page = (url: string, body: unknown, ip = '203.0.113.1', app = w.app) => request(app).post(url).set('Host', HOST).set('X-Instar-Request', '1').set('cf-connecting-ip', ip).set('User-Agent', 'Mozilla/5.0 (Macintosh) Firefox/132.0').send(body as object);
    /** A code on the computer's screen, with both of its keys proven unless told otherwise. */
    const code = async (keys = true) => {
      const comp = makeDevice();
      const chat = makeDevice();
      const n = await page('/docs/_link/nonce', { browserPublicKey: comp.publicKey }, `203.0.113.${++caller}`);
      const { nonce, machineId } = n.body as { nonce: string; machineId: string };
      const text = ['instar-link-keys-v2', HOST, machineId, nonce, digest(comp.publicKey), digest(chat.publicKey)].join('\n');
      const sendKeys = (over: Record<string, unknown> = {}) => page('/docs/_link/v2/keys', { nonce, chatPublicKey: chat.publicKey, proofComputer: comp.sign(text), proofChat: chat.sign(text), ...over });
      if (keys) expect((await sendKeys()).body).toMatchObject({ state: 'ready' });
      const look = (consent: unknown = { version: 2, appBuild: '151' }) => w.owner('POST', '/mobile/browsers/link/lookup', { nonce, browserPublicKey: comp.publicKey, consent });
      const approveBody = (c: Offer, over: Record<string, unknown> = {}, statement = lines(c).join('\n')) =>
        ({ version: 2, appBuild: c.appBuild, requestId: c.requestId, browserPublicKey: comp.publicKey, expiresAt: c.expiresAt, statement, presenceSig: presence.sign(statement), ...over });
      const status = async (app = w.app) => (await page('/docs/_link/status', { nonce }, undefined, app)).body as Record<string, unknown>;
      return { comp, chat, nonce, machineId, text, sendKeys, look, approveBody, status };
    };
    const yes = (body: unknown) => w.owner('POST', '/mobile/browsers/link/v2/approve', body);
    const became = (requestId: string) => w.owner('POST', '/mobile/browsers/link/v2/status', { requestId });
    /** What the computer can do: a dashboard session, reading its chats, starting one. */
    const uses = async (c: Awaited<ReturnType<typeof code>>, ids: { linkId: string; chatDeviceId: string }, app = w.app) => {
      const timeMs = String(Date.now());
      const nonce = rid();
      const session = await page('/docs/_dashboard/session', { deviceId: ids.linkId, timeMs, nonce, sig: c.comp.sign(dashboardActString('session', ids.linkId, HOST, timeMs, nonce)) }, undefined, app);
      const chat = client(app, ids.chatDeviceId, c.chat);
      return [session.status, (await chat('GET', '/mobile/conversations')).status, (await chat('POST', '/mobile/conversations', { requestId: rid(), title: 'Invented' })).status];
    };
    const link = async () => {
      const c = await code();
      const offer = (await c.look()).body.consent as Offer;
      const r = await yes(c.approveBody(offer));
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return { c, offer, ids: r.body as { linkId: string; chatDeviceId: string }, answer: r.body };
    };
    /** Nothing of this code exists anywhere on the agent. */
    const nothing = (c: { comp: Dev; chat: Dev }) => {
      const keys = [c.comp, c.chat].map((d) => digest(d.publicKey));
      return keys.every((k) => !mp.teamLog()!.state().browserLinks.has(k) && !mp.keyLedger!.rows().some((r) => r.keyHash === k)) && ![c.comp, c.chat].some((d) => mp.devices.holdsKey(d.publicKey));
    };
    return { ...w, mp, presence, code, yes, became, uses, link, nothing };
  }

  it('one Face ID yes opens all three, the answer can be asked for again, and Forget ends all three', async () => {
    const w = await consentWorld();
    const c = await w.code();
    // An older phone, or one that names another version, is offered documents only.
    for (const asked of [undefined, null, { version: 1, appBuild: '151' }, { version: 3, appBuild: '151' }, { version: 2 }, { version: 2, appBuild: '1.5' }]) {
      const r = await w.owner('POST', '/mobile/browsers/link/lookup', { nonce: c.nonce, browserPublicKey: c.comp.publicKey, consent: asked });
      expect([r.status, r.body.consent]).toEqual([200, undefined]);
    }
    expect(await c.status()).toEqual({ state: 'waiting', looked: true });
    const offered = await c.look();
    const offer = offered.body.consent as Offer;
    expect(offered.body.fingerprint).toBe(linkFingerprint(c.comp.publicKey)); // today's field, for documents only
    expect(offer).toMatchObject({ version: 2, scope: 'documents+dashboard+chats', computerKeyDigest: digest(c.comp.publicKey), chatKeyDigest: digest(c.chat.publicKey),
      machineId: c.machineId, approverId: w.ownerId, host: HOST, nonce: c.nonce, appBuild: '151', computerName: 'Firefox on macOS' });
    expect(offer.comparisonKey).toBe(sha(`instar-link-compare-v2\n${offer.computerKeyDigest}\n${offer.chatKeyDigest}`).slice(0, 16).toUpperCase().match(/.{4}/g)!.join('-'));
    for (const t of [offer.expiresAt, offer.answerBy]) expect(t).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(Date.parse(offer.expiresAt)).toBeLessThanOrEqual(Date.now() + 30 * 86_400_000);
    expect((await c.look()).body.consent).toEqual(offer); // asked again: the same request
    expect((await c.look({ version: 2, appBuild: '152' })).body.error).toBe('consent-changed');
    expect(await c.status()).toEqual({ state: 'waiting', consent: 2 });
    expect((await w.became(offer.requestId)).body).toEqual({ state: 'waiting', requestId: offer.requestId, answerBy: offer.answerBy });
    expect(w.nothing(c)).toBe(true);

    const body = c.approveBody(offer);
    const [first, second] = await Promise.all([w.yes(body), w.yes(body)]); // two taps at once: one approval, one answer
    const answer = { version: 2, requestId: offer.requestId, linkId: offer.linkId, chatDeviceId: offer.chatDeviceId, scope: 'documents+dashboard+chats', expiresAt: offer.expiresAt };
    expect([first.status, first.body, second.status, second.body]).toEqual([201, answer, 201, answer]);
    expect((await w.became(offer.requestId)).body).toEqual({ state: 'approved', ...answer });
    expect(await c.status()).toEqual({ state: 'linked', deviceId: offer.linkId, chatDeviceId: offer.chatDeviceId });
    expect(await w.uses(c, offer as never)).toEqual([200, 200, 200]);
    expect((await w.owner('GET', '/mobile/browsers')).body.browsers).toEqual([expect.objectContaining({ id: offer.linkId, host: HOST, expiresAt: offer.expiresAt, fingerprint: linkFingerprint(c.comp.publicKey) })]);
    // Documents, here and on a machine that holds no record of the computer and reads only the phone's signed yes.
    const doc = (await w.auth(request(w.app).post('/docs')).send({ title: 'Invented plan', markdown: '# Plan\n\nA line.\n', primary: 'telegram:7' })).body.id as string;
    const page = docpage(w.app, offer.linkId, c.comp);
    expect(await page.open(doc)).toBeTruthy();
    const remoteView = w.server as unknown as { documentBrowserLinkValid(hash: string): unknown };
    expect(remoteView.documentBrowserLinkValid(offer.computerKeyDigest)).toEqual({ personKey: OWNER_LINKED, scope: 'documents' });

    expect((await w.owner('POST', `/mobile/browsers/${offer.linkId}/forget`, {})).status).toBe(200);
    expect(await w.uses(c, offer as never)).toEqual([401, 401, 401]);
    expect(await page.open(doc)).toBeNull();
    expect(remoteView.documentBrowserLinkValid(offer.computerKeyDigest)).toBeNull();
    // The old answer says what was decided then; it opens nothing again.
    expect((await w.yes(body)).body).toEqual(answer);
    expect(await w.uses(c, offer as never)).toEqual([401, 401, 401]);
  }, scaled(60_000));

  it('a change in any of the 14 lines, or another key\'s signature, opens nothing', async () => {
    // A phone may answer 12 times a minute; each changed line takes two of them here.
    for (const from of [0, 5, 10]) {
      const w = await consentWorld();
      for (let i = from; i < Math.min(from + 5, 14); i++) {
        const c = await w.code();
        const offer = (await c.look()).body.consent as Offer;
        const changed = lines(offer).map((l, n) => (n === i ? `${l}0` : l)).join('\n');
        const r = await w.yes(c.approveBody(offer, {}, changed));
        expect([i, r.status, r.body.reason, w.nothing(c)]).toEqual([i, 409, 'terms-changed', true]);
        expect((await w.became(offer.requestId)).body).toEqual({ state: 'refused', requestId: offer.requestId, reason: 'terms-changed' });
        expect((await w.yes(c.approveBody(offer))).status).toBe(410); // that request is over, also for the right text
      }
      const c = await w.code();
      const offer = (await c.look()).body.consent as Offer;
      const r = await w.yes(c.approveBody(offer, { presenceSig: makeDevice().sign(lines(offer).join('\n')) }));
      expect([r.status, r.body.reason, w.nothing(c)]).toEqual([401, 'presence-invalid', true]);
    }
  }, scaled(90_000));

  it('offers all three only for two proven keys and a phone that approves; one code gives one of the two choices', async () => {
    const w = await consentWorld();
    const c = await w.code(false);
    expect((await c.look()).body.consent).toBeUndefined();
    const other = makeDevice();
    expect((await c.sendKeys({ proofChat: other.sign(c.text) })).status).toBe(401);
    expect((await c.sendKeys({ proofComputer: other.sign(c.text) })).status).toBe(401);
    expect((await c.sendKeys({ chatPublicKey: c.comp.publicKey })).status).toBe(400);
    expect((await c.sendKeys()).status).toBe(200);
    expect((await c.sendKeys()).status).toBe(200);
    const text = c.text.split('\n').slice(0, 5).concat(digest(other.publicKey)).join('\n');
    expect((await c.sendKeys({ chatPublicKey: other.publicKey, proofComputer: c.comp.sign(text), proofChat: other.sign(text) })).body.error).toBe('key-in-use');

    // Documents only takes the code: the request for all three is over, and a later yes opens nothing.
    const offer = (await c.look()).body.consent as Offer;
    const only = await w.owner('POST', '/mobile/browsers/link', { browserPublicKey: c.comp.publicKey, nonce: c.nonce, machineId: c.machineId, host: HOST, expiresAt: offer.expiresAt });
    expect(only.status, JSON.stringify(only.body)).toBe(201);
    expect((await w.became(offer.requestId)).body).toEqual({ state: 'ended', requestId: offer.requestId, reason: 'documents-only' });
    expect((await w.yes(c.approveBody(offer))).status).toBe(410);
    expect(await w.uses(c, { linkId: only.body.id, chatDeviceId: offer.chatDeviceId })).toEqual([403, 401, 401]);
    // The page learns that the dashboard was offered and not taken, also when it missed the wait or was loaded again.
    expect(await c.status()).toEqual({ state: 'linked', deviceId: only.body.id, consent: 2 });
    // The reverse: after the yes for all three the code links nothing more. A computer already linked proves no second pair.
    const done = await w.link();
    expect((await w.owner('POST', '/mobile/browsers/link', { browserPublicKey: done.c.comp.publicKey, nonce: done.c.nonce, machineId: done.c.machineId, host: HOST, expiresAt: offer.expiresAt })).status).toBe(410);

    // A request nobody here made is not known, and a phone without a Face ID key is offered documents only.
    expect((await w.became(crypto.randomUUID())).status).toBe(404);
    const plain = await ownerWorld();
    plain.config.dashboardPin = '482913';
    expect((await plain.owner('POST', '/mobile/browsers/link/v2/approve', {})).body.error).toBe('approver-required');
  }, scaled(60_000));

  it('ends with Remove of the computer, another PIN and removal of the phone; a yes after a new PIN or too late opens nothing', async () => {
    const w = await consentWorld();
    const removed = await w.link();
    const kept = await w.link();
    expect((await w.owner('POST', `/mobile/devices/${removed.ids.linkId}/revoke`, {})).status).toBe(200);
    expect(await w.uses(removed.c, removed.ids)).toEqual([401, 401, 401]);
    expect(await w.uses(kept.c, kept.ids)).toEqual([200, 200, 200]);
    const before = await w.code();
    const offer = (await before.look()).body.consent as Offer;
    w.config.dashboardPin = '593024';
    expect((await w.yes(before.approveBody(offer))).body.reason).toBe('pin-changed');
    expect(w.nothing(before)).toBe(true);
    expect((await w.uses(kept.c, kept.ids)).slice(1)).toEqual([401, 401]);
    const last = await w.link();
    const late = await w.code();
    const lateOffer = (await late.look()).body.consent as Offer;
    expect(await late.status()).toEqual({ state: 'waiting', consent: 2 });
    const real = Date.now;
    Date.now = () => real() + 5 * 60_000 + 1_000;
    try {
      expect((await late.look()).body.consent).toBeUndefined();
      // The code lives on without the offer: a page loaded again asks for a new code instead of staying on this one.
      expect(await late.status()).toEqual({ state: 'waiting', looked: true });
      expect((await w.became(lateOffer.requestId)).body).toEqual({ state: 'ended', requestId: lateOffer.requestId, reason: 'expired' });
      expect((await w.yes(late.approveBody(lateOffer))).status).toBe(410);
      expect(w.nothing(late)).toBe(true);
      w.mp.devices.revoke(w.ownerId);
      expect(await w.uses(last.c, last.ids)).toEqual([401, 401, 401]);
    } finally { Date.now = real; lastSignedAt = 0; /* the next world signs with the real time again */ }
  }, scaled(60_000));

  it('a stop between the writes ends with all of it or none of it, and a removal in between wins', async () => {
    const w = await consentWorld();
    const { devices, dashboard } = w.mp;
    const add = devices.addApprovedTogether.bind(devices);
    const file = path.join(w.mp.deps.stateDir, 'state', 'computer-consents.json');
    const rewind = (requestId: string) => {
      const all = JSON.parse(fs.readFileSync(file, 'utf8')) as { consents: Array<{ requestId: string; phase: string }> };
      for (const r of all.consents) if (r.requestId === requestId) r.phase = 'writing';
      fs.writeFileSync(file, JSON.stringify(all));
    };
    // One of the writes fails: everything already written is taken back, and the phone is told so.
    const c = await w.code();
    const offer = (await c.look()).body.consent as Offer;
    devices.addApprovedTogether = () => { throw new Error('invented: disk full'); };
    const failed = await w.yes(c.approveBody(offer));
    devices.addApprovedTogether = add;
    expect([failed.status, failed.body.reason]).toEqual([503, 'not-recorded']);
    expect((await w.became(offer.requestId)).body).toEqual({ state: 'refused', requestId: offer.requestId, reason: 'not-recorded' });
    expect(await w.uses(c, offer as never)).toEqual([404, 401, 401]);
    expect([offer.computerKeyDigest, offer.chatKeyDigest].map((k) => w.mp.keyLedger!.keyRevoked(k))).toEqual([true, true]);

    // Stopped after the record was written: the next pass finishes it, and a second pass changes nothing.
    const done = await w.link();
    const rows = () => [w.mp.keyLedger!.rows().length, devices.list().length, w.mp.teamLog()!.allRows().length];
    const stood = rows();
    rewind(done.offer.requestId);
    dashboard!.settleApprovals!();
    expect((await w.became(done.offer.requestId)).body).toEqual({ state: 'approved', ...done.answer });
    expect(rows()).toEqual(stood);
    expect(await w.uses(done.c, done.ids)).toEqual([200, 200, 200]);
    // Removed while it was half done: it stays removed, all of it.
    devices.revoke(done.ids.chatDeviceId);
    rewind(done.offer.requestId);
    dashboard!.settleApprovals!();
    expect(await w.uses(done.c, done.ids)).toEqual([401, 401, 401]);
    expect((await w.became(done.offer.requestId)).body.state).toBe('refused');
    // A record that cannot be read is never taken for "nothing was approved".
    fs.writeFileSync(file, '{');
    expect((await w.became(done.offer.requestId)).status).toBe(503);
  }, scaled(60_000));

  it('a yes that is finished later still reaches the page: after a restart in the middle, and in the same run', async () => {
    const w = await consentWorld();
    const { devices } = w.mp;
    const add = devices.addApprovedTogether.bind(devices);
    const stateDir = w.mp.deps.stateDir;
    // The agent stops in the middle: this is its disk with the yes written down and no device stored yet.
    const c = await w.code();
    const offer = (await c.look()).body.consent as Offer;
    const disk = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'doclink-disk-'));
    dirs.push(disk);
    devices.addApprovedTogether = (...a) => { fs.cpSync(stateDir, disk, { recursive: true }); return add(...a); };
    expect((await w.yes(c.approveBody(offer))).status).toBe(201);
    devices.addApprovedTogether = add;
    const started = await boot({ from: disk });
    started.config.dashboardPin = w.config.dashboardPin;
    expect(started.server.mobilePairing!.devices.get(offer.linkId)).toBeNull();
    expect(await c.status(started.app)).toEqual({ state: 'waiting', consent: 2 });
    started.server.mobilePairing!.dashboard!.settleApprovals!();
    expect(await c.status(started.app)).toEqual({ state: 'linked', deviceId: offer.linkId, chatDeviceId: offer.chatDeviceId });
    expect(await w.uses(c, offer as never, started.app)).toEqual([200, 200, 200]);

    // In the same run: the record cannot be written twice in a row, and the next pass finishes the yes.
    const c2 = await w.code();
    const offer2 = (await c2.look()).body.consent as Offer;
    const blocked = path.join(stateDir, 'state', `computer-consents.json.${process.pid}.tmp`);
    devices.addApprovedTogether = (...a) => { fs.mkdirSync(blocked); return add(...a); };
    expect((await w.yes(c2.approveBody(offer2))).status).toBe(503);
    devices.addApprovedTogether = add;
    expect(await c2.status()).toEqual({ state: 'waiting', consent: 2 });
    SafeFsExecutor.safeRmdirSync(blocked, { operation: 'tests/e2e/documents-link-boundaries.test.ts' });
    w.mp.dashboard!.settleApprovals!();
    expect(await c2.status()).toEqual({ state: 'linked', deviceId: offer2.linkId, chatDeviceId: offer2.chatDeviceId });
    expect(await w.uses(c2, offer2 as never)).toEqual([200, 200, 200]);
  }, scaled(60_000));

  it('a half-finished yes is taken back when the computer was forgotten elsewhere, or when the stored devices are not the approved ones', async () => {
    const w = await consentWorld();
    const { devices, dashboard } = w.mp;
    const file = path.join(w.mp.deps.stateDir, 'state', 'computer-consents.json');
    const { c, offer, ids } = await w.link();
    // The same two rows again are fine, also with another label. Another key or another approval is not.
    const rows = [ids.linkId, ids.chatDeviceId].map((id) => devices.get(id)!);
    const other = makeDevice().publicKey;
    expect(devices.addApprovedTogether(rows, 'again')).toBe(true);
    expect(devices.addApprovedTogether([{ ...rows[0]!, label: 'Desk' }, rows[1]!], 'again')).toBe(true);
    expect(devices.addApprovedTogether([rows[0]!, { ...rows[1]!, browserPublicKey: other }], 'again')).toBe(false);
    expect(devices.addApprovedTogether([rows[0]!, { ...rows[1]!, setUpUnder: { computerId: ids.linkId, grantId: crypto.randomUUID() } }], 'again')).toBe(false);
    // Forget on another machine: its row in the team log is here before the row that ends the key.
    w.mp.teamLog()!.appendMachineEvents([{ type: 'browser-unbind', keyHash: digest(c.comp.publicKey), deviceId: ids.linkId }]);
    expect(w.mp.keyLedger!.keyRevoked(digest(c.comp.publicKey))).toBe(false);
    const all = JSON.parse(fs.readFileSync(file, 'utf8')) as { consents: Array<{ phase: string }> };
    for (const r of all.consents) r.phase = 'writing';
    fs.writeFileSync(file, JSON.stringify(all));
    dashboard!.settleApprovals!();
    expect((await w.became(offer.requestId)).body.state).toBe('refused');
    expect(await c.status()).toEqual({ state: 'expired' });
    expect(await w.uses(c, ids)).toEqual([401, 401, 401]);
  }, scaled(60_000));
});
