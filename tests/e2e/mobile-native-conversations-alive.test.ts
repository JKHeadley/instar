/**
 * Feature-is-alive proof for native app conversations (docs/specs/mobile-native-conversations.md,
 * increment 1): an AgentServer booted on a development agent with NO Telegram and NO Slack
 * constructs the conversation service on its production path, a phone paired through the existing
 * redeem/confirm path creates a conversation, sends a signed message, the session manager
 * receives the `[app:…]`-tagged bootstrap with a bind token scoped to the conversation, the
 * session's reply through POST /app/session-reply is accepted, and history shows both.
 * Increment 2: the operator message reads `originVerified: "verified"` on a real boot (the
 * machine identity signer, the signing-key history and the device-key ledger are wired), and the
 * session tag carries "📱 signed".
 * Wiring integrity: the service, its store, the dispatch, the request store, the signer and the
 * ledger are real.
 */
import { describe, it, expect, afterAll, onTestFinished, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { ConversationReadMarkerStore } from '../../src/core/ConversationReadMarkers.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';
import { buildTreePut, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { installPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';

const HOST = 'echo-native-e2e.example.dev';
const servers: AgentServer[] = [];
const dirs: string[] = [];

afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/mobile-native-conversations-alive.test.ts' });
});

async function boot(developmentAgent: boolean, telegram?: object, chiefOfStaffLoop?: object, live = false, peerUrl?: string, kept?: (stateDir: string) => object) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'native-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  // Every agent gets a machine identity at `instar init`; the receipt signer reads it.
  await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  const config = {
    projectName: 'native-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent, workBoard: { enabled: false },
    mobilePairing: { multiRoute: { enabled: false } }, // the single-host path; multi-route has its own e2e
    tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    threadline: { ownerName: 'Justin' },
    ...(kept ? { projects: { home: 'oak' } } : {}),
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const spawned: Array<{ message: string; options: { bootstrapConversationIds?: number[] } }> = [];
  sessionManager.spawnInteractiveSession = async (message: string, _name: string | undefined, options: { bootstrapConversationIds?: number[] }) => {
    spawned.push({ message, options });
    return 'app-session-1';
  };
  sessionManager.injectMessage = () => true;
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as any;
  const tracker = new InitiativeTracker(stateDir);
  const readMarkers = new ConversationReadMarkerStore({ stateDir });
  readMarkers.markCatchUpSettled();
  const server = new AgentServer({ config, sessionManager, telegram: telegram as never, state: new StateManager(stateDir), initiativeTracker: tracker, tunnel, workBoard: () => null, chiefOfStaffLoop: chiefOfStaffLoop as never, ...(live ? { liveConfig: new LiveConfig(stateDir), readMarkers } : {}),
    ...(peerUrl ? { resolvePeerUrls: () => [{ machineId: 'm_second', url: peerUrl, kind: 'lan' as const }] } : {}), ...(kept?.(stateDir) ?? {}) } as never);
  servers.push(server);
  return { server, stateDir, spawned, tracker };
}

/** Asks again until it holds. Seldom enough for the request limit, and it ends with the check's own words. */
const until = (check: () => void | Promise<void>): Promise<void> => vi.waitFor(check, { timeout: 15_000, interval: 250 });

describe('native app conversations — production wiring', () => {
  it('a chat under a recorded project says so in the list, paused projects too, and a closed project does not', async () => {
    const topics = [201, 202, 203, 204, 205, 206].map((topicId) => ({ topicId, topicName: `Invented topic ${topicId}` }));
    const last = { messageId: 5, timestamp: new Date(Date.now() + 3_600_000).toISOString(), text: 'Invented line', fromUser: false };
    const telegram = { on: () => undefined, getAllTopicMappings: () => topics, getTopicHistory: () => [], latestTopicEntries: () => new Map(topics.map(({ topicId }) => [topicId, last])),
      getTopicContentVersion: () => 1, humanTopicHistory: { has: () => false, remember: () => undefined }, topicHasHuman: () => false, topicWorkEvidence: (id: number) => id === 206 };
    const nodes = new Map<string, object>([
      ['telegram:202', { conversationKey: 'telegram:202', parentConversationKey: 'telegram:201' }],
      ['telegram:204', { conversationKey: 'telegram:204', parentConversationKey: 'telegram:203' }],
      ['telegram:206', { conversationKey: 'telegram:206', parentConversationKey: null, importKind: 'test' }],
      ['telegram:207', { conversationKey: 'telegram:207', parentConversationKey: 'telegram:201' }], // only the second machine holds it
    ]);
    const second = http.createServer((req, res) => {
      res.statusCode = req.url?.startsWith('/mobile/conversations?') ? 200 : 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(res.statusCode === 404 ? {} : { conversations: [{ id: 207, platform: 'telegram', title: 'Invented topic 207', lastActivity: '2026-01-02T03:04:05.000Z', lastPreview: null }], nextCursor: null, listCoverageComplete: true, ownerProjectionVersion: 1 }));
    });
    await new Promise<void>((ready) => { second.listen(0, '127.0.0.1', ready); });
    onTestFinished(() => { second.close(); });
    const parents = new Map([...nodes].map(([key, node]) => [key, (node as { parentConversationKey: string | null }).parentConversationKey]));
    const closed = new Map<string, number>();
    const { server, stateDir, tracker } = await boot(true, telegram, {
      tree: () => nodes, creationPlacementSnapshot: () => ({ version: 'v1', complete: true, parents, confirmedProjects: new Set() }),
      closedProjects: () => closed, closedProjectTimes: () => closed,
    }, true, `http://127.0.0.1:${(second.address() as { port: number }).port}`);
    for (const id of [201, 203, 205]) {
      await tracker.create({ id: `invented-${id}`, title: `Invented project ${id}`, kind: 'project', description: 'Invented', phases: [{ id: 'first', name: 'First' }], telegramTopicId: String(id) });
    }
    await tracker.update('invented-203', { status: 'paused' });
    const read = async () => {
      const list = await request(server.getApp()).get('/mobile/conversations').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
      expect(list.status).toBe(200);
      return Object.fromEntries(list.body.conversations.map((row: { id: number; projectConversationKey?: string; importKind?: string }) => [row.id, row.importKind ?? row.projectConversationKey]));
    };
    expect(await read()).toEqual({ 201: 'telegram:201', 202: 'telegram:201', 203: 'telegram:203', 204: 'telegram:203', 205: 'telegram:205', 206: 'test' });
    // The owner's paired app gets the project chats of the later pages with the first one; the agent's own read does not.
    const dev = makeDevice();
    const devices = server.mobilePairing!.devices;
    const made = devices.createPending({ deviceName: 'e2e phone', label: null, publicKey: dev.publicKey, host: HOST });
    if (!made.ok) throw new Error('setup');
    const code = server.mobilePairing!.confirm.issue(made.device.id, Date.now() + 60_000);
    const send = (method: 'GET' | 'POST', p: string, body?: unknown) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const time = String(Date.now());
      const q = (method === 'GET' ? request(server.getApp()).get(p) : request(server.getApp()).post(p).set('Content-Type', 'application/json'))
        .set('Host', HOST).set('X-Instar-Device', made.device.id).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', dev.sign(canonicalString(made.device.id, HOST, method, p, time, raw)));
      return raw ? q.send(raw.toString()) : q;
    };
    expect((await send('POST', '/mobile/device/confirm', { code })).body.status).toBe('active');
    const page = (await send('GET', '/mobile/conversations?limit=1')).body;
    const given = [...page.conversations, ...(page.pinnedRows ?? [])].map((r: { id: number }) => r.id).sort();
    expect(page.conversations).toHaveLength(1);
    const beside = ((page.pinnedRows ?? []) as Array<{ id: number; hasUnread?: boolean; unreadCount?: number }>).filter((r) => r.id !== 206);
    // The mark comes from the newest message: counted from the empty history here, it would say read.
    expect(beside.map((r) => [r.hasUnread, r.unreadCount])).toEqual(beside.map(() => [true, undefined]));
    expect(given.filter((id) => id !== 206)).toEqual([201, 202, 203, 204, 205]);
    // The projects' own chats lead, and nothing is said to be missing when all found room.
    const ofProjects = beside.map((r) => [201, 203, 205].includes(r.id));
    expect(ofProjects).toEqual([...ofProjects].sort((a, b) => Number(b) - Number(a)));
    expect(page.projectRowsLeft).toBeUndefined();
    // A project chat that only the second machine holds comes too, once that machine was asked in the background.
    await until(async () => { expect(((await send('GET', '/mobile/conversations?scope=pool&limit=1')).body.pinnedRows ?? []).map((r: { id: number }) => r.id)).toContain(207); });
    const own = await request(server.getApp()).get('/mobile/conversations?limit=1').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
    expect(own.body.pinnedRows).toBeUndefined();
    // The switch acts on the running server.
    new LiveConfig(stateDir).set('mobilePairing.native.projectRows.enabled', false);
    expect((await send('GET', '/mobile/conversations?limit=1')).body.pinnedRows ?? []).toEqual([]);
    closed.set('telegram:205', Date.now() + 60_000);
    expect(await read()).toMatchObject({ 202: 'telegram:201', 205: undefined });
  });

  it('the first list after a write to the project record keeps every chat under its project, a moved one under the new', async () => {
    const topics = [401, 402, 403, 404].map((topicId) => ({ topicId, topicName: `Invented topic ${topicId}` }));
    const telegram = { on: () => undefined, getAllTopicMappings: () => topics, getTopicHistory: () => [], latestTopicEntries: () => new Map(),
      getTopicContentVersion: () => 1, humanTopicHistory: { has: () => false, remember: () => undefined }, topicHasHuman: () => false, topicWorkEvidence: () => false };
    const entries: UnionEntry[] = [];
    const place = (chat: number, parent: number) => {
      const hlc = { physical: entries.length + 1, logical: 0, node: 'm_e2e' };
      entries.push({ data: { ...buildTreePut(`telegram:${chat}`, `telegram:${parent}`)(hlc, 'm_e2e')!, hlc }, origin: 'm_e2e' });
    };
    place(402, 401); place(404, 401);
    const loop = new ChiefOfStaffLoop({
      now: () => Date.now(), machineId: 'm_e2e', enabled: () => true, holdsLease: () => true, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      journal: { emit: () => ({ outcome: 'emitted', seq: 1 }), loadUnion: () => entries.slice(), loadUnionCompleteReadOnly: () => entries.slice(), creationSourceVersion: () => `v${entries.length}` },
      verifyRenewal: () => false, gather: async () => { throw new Error('n/a'); }, judge: async () => null,
      protocol: { claim: async () => ({ outcome: 'rejected', reason: 'n/a' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => false } as never,
      mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 0,
    });
    const { server, tracker } = await boot(true, telegram, loop, true);
    for (const id of [401, 403]) await tracker.create({ id: `invented-${id}`, title: `Invented project ${id}`, kind: 'project', description: 'Invented', phases: [{ id: 'first', name: 'First' }], telegramTopicId: String(id) });
    const app = '5e0c1a52-0000-4000-8000-000000000401';
    server.appConversations!.store.append({ kind: 'created', eventId: 'invented-created', conversationKey: app, title: 'Invented app chat', at: new Date().toISOString(), machineId: 'm_e2e',
      creationContext: { v: 1, source: { kind: 'session', requestId: 'invented-request', originMachineId: 'm_e2e' }, parentConversationKey: 'telegram:401', parentBasis: 'explicit' } });
    const read = async () => {
      const list = await request(server.getApp()).get('/mobile/conversations').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
      expect(list.status).toBe(200);
      return Object.fromEntries(list.body.conversations.map((row: { id: number | string; projectConversationKey?: string; parentConversationKey?: string }) =>
        [row.id, row.id === app ? `${row.projectConversationKey} ${row.parentConversationKey}` : row.projectConversationKey]));
    };
    await read(); // the first read of all asks for the records
    await expect.poll(read).toEqual({ 401: 'telegram:401', 402: 'telegram:401', 403: 'telegram:403', 404: 'telegram:401', [app]: 'telegram:401 telegram:401' });
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3_000); // past the two seconds the newest records are remembered
    try {
      place(404, 403);
      expect(await read()).toEqual({ 401: 'telegram:401', 402: 'telegram:401', 403: 'telegram:403', 404: 'telegram:403', [app]: 'telegram:401 telegram:401' });
    } finally { vi.restoreAllMocks(); }
  });

  it('after a takeover a chat stands under its project from the kept copy, for the owner only', async () => {
    const topics = [401, 402].map((topicId) => ({ topicId, topicName: `Invented topic ${topicId}` }));
    const telegram = { on: () => undefined, getAllTopicMappings: () => topics, getTopicHistory: () => [], latestTopicEntries: () => new Map(),
      getTopicContentVersion: () => 1, humanTopicHistory: { has: () => false, remember: () => undefined }, topicHasHuman: () => false, topicWorkEvidence: () => false };
    const parents = new Map([['telegram:402', 'telegram:401']]);
    const time = new Date().toISOString();
    const joinedAs = { status: 'active', role: 'standby', pairedAt: time, lastSeen: time };
    const machines = { oak: { ...joinedAs, name: 'Oak' }, elm: { ...joinedAs, name: 'Elm' } };
    const { server } = await boot(true, telegram, {
      tree: () => new Map([['telegram:402', { conversationKey: 'telegram:402', parentConversationKey: 'telegram:401' }]]),
      creationPlacementSnapshot: () => ({ version: 'v1', complete: true, parents, confirmedProjects: new Set() }), closedProjects: () => new Map(), closedProjectTimes: () => new Map(),
    }, false, undefined, (stateDir) => ({ meshSelfId: 'elm', coordinator: { enabled: false, isLeaseObserveOnly: false,
      managers: { identityManager: Object.assign(new MachineIdentityManager(stateDir), { loadRegistry: () => ({ version: 1, machines }) }) } },
      meshSignedRead: async () => ({ status: 200, ok: true, result: { home: 'oak', at: Date.now(), rows: [{ id: 'orchard', kind: 'project', status: 'active', title: 'Orchard', description: 'Plant',
        telegramTopicId: '401', links: [], createdAt: time, updatedAt: time }] } }) }));
    const own = await request(server.getApp()).get('/mobile/conversations').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
    expect(Object.fromEntries(own.body.conversations.map((row: { id: number; projectConversationKey?: string }) => [row.id, row.projectConversationKey]))).toEqual({ 401: 'telegram:401', 402: 'telegram:401' });
    // A phone that has lost its place gets nothing of the copy.
    const dev = makeDevice(), devices = server.mobilePairing!.devices;
    const made = devices.createPending({ deviceName: 'e2e phone', label: null, publicKey: dev.publicKey, host: HOST });
    if (!made.ok) throw new Error('setup');
    const code = server.mobilePairing!.confirm.issue(made.device.id, Date.now() + 60_000);
    const send = (method: 'GET' | 'POST', p: string, body?: unknown) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body)), at = String(Date.now());
      const q = (method === 'GET' ? request(server.getApp()).get(p) : request(server.getApp()).post(p).set('Content-Type', 'application/json'))
        .set('Host', HOST).set('X-Instar-Device', made.device.id).set('X-Instar-Device-Time', at).set('X-Instar-Device-Sig', dev.sign(canonicalString(made.device.id, HOST, method, p, at, raw)));
      return raw ? q.send(raw.toString()) : q;
    };
    expect((await send('POST', '/mobile/device/confirm', { code })).body.status).toBe('active');
    expect(JSON.stringify((await send('GET', '/mobile/conversations')).body)).toContain('"projectConversationKey":"telegram:401"');
    expect(devices.revoke(made.device.id)).toBe(true);
    const gone = await send('GET', '/mobile/conversations');
    expect(gone.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(gone.body)).not.toMatch(/telegram:401|Orchard/);
  });

  it('a chat without a person\'s message stands folded in the owner\'s list; a project, a fixed chat, one in use and one not read do not', async () => {
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const topics = [301, 302, 303, 304, 305, 306].map((topicId) => ({ topicId, topicName: `Invented topic ${topicId}` }));
    let scan: object | null = null;
    const telegram = { on: () => undefined, getAllTopicMappings: () => topics, getTopicHistory: () => [], latestTopicEntries: () => new Map(), getChatId: () => '-1001234567890', getLifelineTopicId: () => undefined,
        getTopicForSession: (name: string) => (name === 'invented-session' ? 306 : null),
      humanTopicHistory: { has: () => false, remember: () => undefined }, topicHasHuman: () => false, topicWorkEvidence: () => false, topicHistoryScan: () => scan };
    const read = { noPersonFound: { checkedAt: days(2), source: 'logs' } };
    const nodes = new Map<string, object>([[301, read], [302, {}], [303, read], [304, read], [305, read], [306, read]].map(([id, facts]) =>
      [`telegram:${id}`, { conversationKey: `telegram:${id}`, parentConversationKey: null, ...(facts as object) }]));
    const { server, stateDir, tracker } = await boot(true, telegram, {
      tree: () => nodes, creationPlacementSnapshot: () => ({ version: 'v1', complete: true, parents: new Map(), confirmedProjects: new Set() }),
      closedProjects: () => new Map(), closedProjectTimes: () => new Map(),
    }, false, 'http://127.0.0.1:1');
    await tracker.create({ id: 'invented-303', title: 'Invented project 303', kind: 'project', description: 'Invented', phases: [{ id: 'first', name: 'First' }], telegramTopicId: '303' });
    const state = new StateManager(stateDir);
    state.set('agent-updates-topic', 304);
    state.saveSession({ id: 'invented-1', name: 'invented-session', tmuxSession: 'invented-session', status: 'running', startedAt: days(1) });
    state.saveSession({ id: 'invented-2', name: 'over', tmuxSession: 'over', status: 'completed', startedAt: days(3), telegramTopicId: 301 });
    const folded = async () => {
      const list = await request(server.getApp()).get('/mobile/conversations?scope=pool').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
      expect(list.status).toBe(200);
      expect(list.body.conversations).toHaveLength(6);
      return list.body.conversations.filter((r: { quietAgentChat?: boolean }) => r.quietAgentChat).map((r: { id: number }) => r.id).sort();
    };
    // A second machine: first it refuses, then it sleeps and only its tunnel answers.
    let second: { ok: false; status: number; reason?: string } = { ok: false, status: 403, reason: 'bad-signature' };
    installPoolRouteGet(async () => second);
    try {
      expect(await folded()).toEqual([]); // the log is not read through yet
      scan = { humans: new Set([305]), from: days(60) };
      expect(await folded()).toEqual([]); // a refusal hides nothing
      second = { ok: false, status: 530 };
      expect(await folded()).toEqual([301]);
    } finally { installPoolRouteGet(null); }
  });

  it('the owner\'s app is not named the folded chats in the topics answer; one with an open question stays', async () => {
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const topics = [311, 312, 313].map((topicId) => ({ topicId, topicName: `Invented topic ${topicId}` }));
    const telegram = { on: () => undefined, getAllTopicMappings: () => topics, getTopicHistory: () => [], latestTopicEntries: () => new Map(topics.map((t) => [t.topicId, null])), getChatId: () => '-1001234567890', getLifelineTopicId: () => undefined,
      getTopicForSession: () => null, getAttentionItems: () => [{ id: 'invented', status: 'OPEN', topicId: 312 }],
      humanTopicHistory: { has: () => false, remember: () => undefined }, topicHasHuman: () => false, topicWorkEvidence: () => false, topicHistoryScan: () => ({ humans: new Set(), from: days(60) }) };
    const nodes = new Map([311, 312].map((id) => [`telegram:${id}`, { conversationKey: `telegram:${id}`, parentConversationKey: null, noPersonFound: { checkedAt: days(2), source: 'logs' } }]));
    const { server } = await boot(true, telegram, {
      tree: () => nodes, creationPlacementSnapshot: () => ({ version: 'v1', complete: true, parents: new Map(), confirmedProjects: new Set() }),
      closedProjects: () => new Map(), closedProjectTimes: () => new Map(),
    });
    const app = server.getApp(), pairing = server.mobilePairing!, dev = makeDevice();
    const c = pairing.devices.createPending({ deviceName: 'e2e phone', label: null, publicKey: dev.publicKey, host: HOST });
    if (!c.ok) throw new Error('setup');
    const signed = (method: 'GET' | 'POST', p: string, body?: unknown) => {
      const raw = body === undefined ? undefined : JSON.stringify(body), time = String(Date.now());
      const q = (method === 'GET' ? request(app).get(p) : request(app).post(p).set('Content-Type', 'application/json')).set('X-Instar-Device', c.device.id)
        .set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', dev.sign(canonicalString(c.device.id, HOST, method, p, time, raw === undefined ? undefined : Buffer.from(raw))));
      return raw === undefined ? q : q.send(raw);
    };
    expect((await signed('POST', '/mobile/device/confirm', { code: pairing.confirm.issue(c.device.id, Date.now() + 60_000) })).body.status).toBe('active');
    const named = async (q = '') => {
      const answer = await signed('GET', `/telegram/topics?scope=pool${q}`);
      expect(answer.status).toBe(200);
      return answer.body.topics.map((t: { topicId: number; quietAgentChat?: boolean }) => (t.quietAgentChat ? `folded ${t.topicId}` : t.topicId));
    };
    await until(async () => { expect(await named()).toEqual([312, 313]); });
    expect(await named('&foldMark=1')).toEqual(['folded 311', 312, 313]);
    const agent = await request(app).get('/telegram/topics?scope=pool').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
    expect(agent.body.topics).toHaveLength(3);
  });

  it('keeps the original app conversation reachable when an owner joins a worker after an index rebuild', async () => {
    const { server } = await boot(true);
    const store = server.appConversations!.store;
    const key = crypto.randomUUID();
    const base = { conversationKey: key, at: new Date().toISOString(), machineId: 'm1' };
    store.append({ ...base, kind: 'created', eventId: crypto.randomUUID(), title: 'Check the trail' });
    const add = (role: 'agent' | 'operator') => store.append({ ...base, kind: 'message', eventId: crypto.randomUUID(), messageId: crypto.randomUUID(), role, text: 'Checking the gate.' });
    const read = async () => {
      const answer = await request(server.getApp()).get('/mobile/conversations')
        .set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
      expect(answer.status).toBe(200);
      return answer.body.conversations.find((r: { id: string }) => r.id === key);
    };
    add('agent');
    store.rebuildIndex();
    expect(await read()).toMatchObject({ id: key, agentWorkOnly: true });
    const search = await request(server.getApp()).get('/mobile/conversations/search?q=gate')
      .set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
    expect(search.status).toBe(200);
    expect(search.body.results).toContainEqual(expect.objectContaining({ ref: 'app:' + key }));
    add('operator');
    add('agent');
    const ordinary = await read();
    expect(ordinary.id).toBe(key);
    expect(ordinary.agentWorkOnly).toBeUndefined();
    expect(store.browseMessages(key, null).messages).toHaveLength(3);
  });

  it('is alive on a development agent with no Telegram and no Slack: create, send, session tag, reply, history', async () => {
    const { server, stateDir, spawned } = await boot(true);
    const app = server.getApp();
    // Wiring integrity: real, non-null components on the production path.
    expect(server.mobilePairing).not.toBeNull();
    expect(server.mobilePairing!.nativeOn).toBe(true);
    expect(server.appConversations).not.toBeNull();
    expect(server.appConversations!.store).toBeTruthy();
    expect(server.appConversations!.deps.dispatch()).toBeTypeOf('function');
    expect(server.appConversations!.deps.requests).toBe(server.mobilePairing!.chatRequests());
    expect(server.appConversations!.deps.onEmergencyStop).toBeTypeOf('function'); // the Telegram path's stop side effects
    expect(fs.existsSync(path.join(stateDir, 'scripts', 'app-reply.sh'))).toBe(true); // boot-time relay install
    // Signed records (increment 2): the signer, the key history and the ledger are wired, and the
    // pairing service writes activations to the same ledger.
    expect(server.appConversations!.deps.signer).toBeTruthy();
    expect(server.appConversations!.deps.keyLookup).toBeTypeOf('function');
    expect(server.appConversations!.deps.keyLedger).toBeTruthy();
    expect(server.mobilePairing!.keyLedger).toBe(server.appConversations!.deps.keyLedger);

    // Pair through the existing path (mint → redeem → owner code → confirm), owner DM stubbed.
    server.mobilePairing!.deps.fetchFn = (async (url: string) => {
      const u = new URL(url);
      const r = await request(app).get(u.pathname + u.search).set('Host', HOST);
      return { ok: r.status === 200, status: r.status, json: async () => r.body } as unknown as Response;
    }) as unknown as typeof fetch;
    const auth = (q: request.Test) => q.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
    const m = await auth(request(app).post('/mobile/pairing-codes')).send({});
    expect(m.status).toBe(200);
    const dms: string[] = [];
    server.mobilePairing!.deps.ownerDM = async (text) => { dms.push(text); return 1; };
    server.mobilePairing!.deps.telegramOwnerPresent = () => true; // the Telegram path (no owner ⇒ the dashboard path, §4.4)
    const dev = makeDevice();
    const r = await request(app).post('/mobile/pairing-codes/redeem').set('Host', HOST).send({ code: m.body.code, deviceName: 'e2e phone', devicePublicKey: dev.publicKey });
    expect(r.status).toBe(200);
    const deviceId = r.body.deviceId as string;
    const code = /is (\d{3}) (\d{3})\./.exec(dms[0]!)!.slice(1).join('');
    const send = (method: 'GET' | 'POST', p: string, body?: unknown) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const time = String(Date.now());
      const sig = dev.sign(canonicalString(deviceId, HOST, method, p, time, raw));
      const q = method === 'GET' ? request(app).get(p) : request(app).post(p).set('Content-Type', 'application/json');
      q.set('X-Instar-Device', deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
      return raw ? q.send(raw.toString()) : q;
    };
    expect((await send('POST', '/mobile/device/confirm', { code })).body.status).toBe('active');

    // Create a native conversation and send a signed message.
    const created = await send('POST', '/mobile/conversations', { title: 'Plans', requestId: `${Date.now()}-${crypto.randomUUID()}` });
    expect(created.status).toBe(200);
    const key = created.body.conversationKey as string;
    const ownerList = await send('GET', '/mobile/conversations');
    expect(ownerList.status).toBe(200);
    expect(ownerList.body.conversations.some((c: { id: string }) => c.id === key)).toBe(true);
    const sent = await send('POST', `/mobile/chat/app/${key}`, { text: 'What is on for Saturday?', requestId: `${Date.now()}-${crypto.randomUUID()}` });
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({ ok: true, outcome: 'delivered' });

    // The session manager received the tagged bootstrap with a bind token scoped to the alias.
    expect(spawned).toHaveLength(1);
    const alias = spawned[0]!.options.bootstrapConversationIds![0]!;
    expect(alias).toBeLessThan(0);
    expect(spawned[0]!.message).toContain(`[app:${alias} "Plans" from Justin (📱 signed)] What is on for Saturday?`);
    // The confirm path wrote the activation to the ledger first.
    expect(server.mobilePairing!.keyLedger!.rows().map((r) => r.type)).toEqual(['activation']);

    // The session answers through app-reply.sh's route with its bind token.
    const token = createConversationBindAuth(stateDir).mint('app-session-1', [alias]);
    const reply = await auth(request(app).post('/app/session-reply')).set('X-Instar-Bind-Token', token)
      .send({ conversationId: alias, text: 'Saturday is the farmers market at nine.' });
    expect(reply.status).toBe(200);
    // The reply's notification preview is served on the production server (chat-media §4.11).
    const preview = await send('GET', `/mobile/chat/app/${key}/preview/${reply.body.messageId as string}`);
    expect(preview.status).toBe(200);
    expect(preview.body.body).toBe('Saturday is the farmers market at nine.');

    // History shows both, the operator message verified against the ledger and the machine receipt.
    const hist = await send('GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.status).toBe(200);
    expect(hist.body.messages.map((x: { role: string; text: string }) => [x.role, x.text])).toEqual([
      ['operator', 'What is on for Saturday?'],
      ['agent', 'Saturday is the farmers market at nine.'],
    ]);
    expect(hist.body.messages[0].originVerified).toBe('verified');
    expect(hist.body.messages[1].originVerified).toBe('none');
    // The approval method rides the verified row (spec §4.6 display).
    expect(hist.body.messages[0].originApprovedVia).toBe('telegram-dm');
    // Pool reads are wired on the production server: a single machine answers with an empty
    // pool.failed, the same rows, and one list cursor across every kind.
    const poolHist = await send('GET', `/mobile/chat/app/${key}/messages?scope=pool`);
    expect(poolHist.status).toBe(200);
    expect(poolHist.body.pool).toEqual({ failed: [] });
    expect(poolHist.body.messages.map((x: { text: string }) => x.text)).toEqual(hist.body.messages.map((x: { text: string }) => x.text));
    const poolList = await send('GET', '/mobile/conversations?scope=pool');
    expect(poolList.status).toBe(200);
    expect(poolList.body).toMatchObject({ conversations: [expect.objectContaining({ id: key, platform: 'app' })], nextCursor: null, pool: { failed: [] } });
    const health = await auth(request(app).get('/health'));
    expect(health.body.appConversations).toMatchObject({ count: 1 });

    // A ledger revocation alone refuses the phone at once on the production auth path, even if
    // the registry write after it failed (the registry still says active here).
    server.mobilePairing!.keyLedger!.recordRevocation(server.mobilePairing!.devices.get(deviceId)!, new Date().toISOString());
    expect(server.mobilePairing!.devices.get(deviceId)!.status).toBe('active');
    const refused = await send('GET', `/mobile/chat/app/${key}/messages`);
    expect(refused.status).toBe(401);
  });

  it('uses only mapped Attention history with local evidence and respects a changed current topic', async () => {
    const telegram = {
      getAllTopicMappings: () => [77, 55, 44, 66].map(topicId => ({ topicId, topicName: topicId === 77 ? 'Renamed' : 'Attention' })),
      getTopicHistory: () => [],
    };
    const { server, stateDir } = await boot(true, telegram);
    const state = new StateManager(stateDir);
    const read = () => request(server.getApp()).get('/mobile/conversations')
      .set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
    state.set('agent-attention-topic', 77);
    const before = await read();
    expect(before.status).toBe(200);
    expect(before.body.attention).toBeUndefined();
    fs.writeFileSync(path.join(stateDir, 'state', 'agent-attention-history.json'), '{');
    const damaged = await read();
    expect(damaged.status).toBe(200);
    expect(damaged.body.attention).toBeUndefined();
    expect(damaged.body.conversations).toEqual(before.body.conversations);
    state.set('agent-attention-history', [
      { topicId: 55, evidence: 'original greeting' }, { topicId: 66, evidence: 'archived hub' },
      { topicId: 55, evidence: 'duplicate' }, { topicId: 44, evidence: ' ' },
      { topicId: 77, evidence: 'active' }, { topicId: 88, evidence: 'unmapped' },
    ]);
    const result = await read();
    expect(result.status).toBe(200);
    expect(result.body.attention).toEqual({ current: 'telegram:77', earlier: ['telegram:55', 'telegram:66'] });
    expect(result.body.conversations).toEqual(before.body.conversations);
    expect(result.text).not.toContain('original greeting');
    state.set('agent-attention-topic', 66);
    expect((await read()).body.attention).toEqual({ current: 'telegram:66', earlier: ['telegram:55', 'telegram:77'] });
    state.set('agent-attention-topic', 88);
    expect((await read()).body.attention).toBeUndefined();
  });

  it('a long read keeps the chats of a second machine that gives no answer, and says that it is incomplete', async () => {
    let answers = true;
    const peer = http.createServer((req, res) => {
      if (!answers) { req.socket.destroy(); return; }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ownerProjectionVersion: 1, listCoverageComplete: true, nextCursor: null,
        conversations: [{ id: 77, platform: 'telegram', title: 'Garden plan', lastActivity: '2031-01-01T08:00:00.000Z', lastPreview: null }] }));
    });
    await new Promise<void>((resolve) => peer.listen(0, '127.0.0.1', resolve));
    try {
      const { server } = await boot(true, undefined, undefined, false, `http://127.0.0.1:${(peer.address() as { port: number }).port}`);
      const read = async () => (await request(server.getApp()).get('/mobile/conversations?scope=pool&limit=500')
        .set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e').expect(200)).body;
      const ids = (b: { conversations: Array<{ id: unknown }> }) => b.conversations.map((c) => c.id);
      expect(ids(await read())).toEqual([77]);
      answers = false;
      const late = await read();
      expect(ids(late)).toEqual([77]);
      expect(late).toMatchObject({ listCoverageComplete: false, pool: { failed: [{ machineId: 'm_second' }] } });
    } finally { await new Promise<void>((resolve) => { peer.close(() => resolve()); peer.closeAllConnections(); }); }
  });

  it('is off on a fleet agent: the routes answer 503', async () => {
    const { server, stateDir } = await boot(false);
    expect(server.appConversations).toBeNull();
    const res = await request(server.getApp()).get('/mobile/conversations').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ error: 'native-conversations-off', emptyLocalList: true });
    // Switching off after earlier use must not erase a machine from coverage.
    for (const name of ['slack-messages.jsonl', 'agent-telegram', 'app-conversations']) {
      const entry = path.join(stateDir, name);
      if (name.endsWith('.jsonl')) fs.writeFileSync(entry, '{}');
      else fs.mkdirSync(entry, { recursive: true });
      const prior = await request(server.getApp()).get('/mobile/conversations').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'native-e2e');
      expect(prior.status).toBe(503);
      expect(prior.body).not.toHaveProperty('emptyLocalList');
      fs.renameSync(entry, path.join(stateDir, 'fixture-' + name));
    }
  });
});
