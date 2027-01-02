/**
 * Gaps found by an app builder against a real server with no Telegram configured
 * (docs/specs/mobile-native-conversations.md), over the real HTTP pipeline:
 *  1. GET /mobile/conversations pages losslessly across app conversations and Telegram topics
 *     (one cursor for every kind; nothing cut and never reached).
 *  2. `?scope=pool` on the list and the browse read merges every answering machine and names a
 *     dark one in `pool.failed`; a row only a peer holds reads `originVerified: "unknown"`.
 *  3. POST /mobile/chat/:topicId with native conversations on removes invite / desktop tokens and
 *     only signals credential-shaped text (§4.2, §4.9), instead of refusing; the mirror hides it.
 *  5. History says how the signing phone was approved (`originApprovedVia`), so the app can show
 *     "approved on dashboard" (§4.6).
 */
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import { TelegramHumanHistory } from '../../src/messaging/TelegramHumanHistory.js';
import { createPoolRouteGetHandler } from '../../src/core/poolRouteGet.js';
import { installPoolRouteGet, type PoolRouteSignedRead } from '../../src/server/poolPeerFetch.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import type { Server } from 'node:http';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware, buildRequestTimeoutOverrides, requestTimeout, resolveRequestTimeout, MOBILE_MEDIA_TIMEOUT_MS } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileConversationRouter, type MobileConversationRouteDeps } from '../../src/server/mobileConversationRoutes.js';
import { attachmentIdFor } from '../../src/core/appMediaTypes.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { identityKeyLookup, loadMachineSigner } from '../../src/core/AppRecordSignatures.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ConversationPageCopies } from '../../src/server/conversationPageCopies.js';

const HOST = 'echo.example.dev';
const TOPIC = 77;
const dirs: string[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterAll(() => {
  ProcessIntegrity.reset();
  for (const c of cleanups) c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/mobile-native-conversations-gaps.test.ts' });
});

interface Opts {
  work?: Partial<MobileConversationRouteDeps>;
  attention?: { current: number; earlier: Array<{ topicId: number; evidence: string }> }; topics?: Array<{ topicId: number; topicName: string; lastActivity: string | null; lastPreview?: string }>; peerUrls?: string[]; nativeOff?: boolean; attachmentBrowse?: boolean; mediaOff?: boolean; beforeRoutes?: express.RequestHandler; meshSignedRead?: RouteContext['meshSignedRead'] }

async function setup(opts: Opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgaps-'));
  dirs.push(dir);
  await new MachineIdentityManager(dir).generateIdentity({ name: 'test machine' });
  const config = { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true, mobilePairing: { multiRoute: { enabled: false }, native: {
    ...(opts.attachmentBrowse === undefined ? {} : { attachmentBrowse: { enabled: opts.attachmentBrowse } }),
    ...(opts.mediaOff ? { media: { enabled: false } } : {}),
  } }, sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' } };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => 'm1', isRecordingEnabled: () => true });
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease: () => true };
  const pairing = new MobilePairingService(deps);
  pairing.nativeOn = !opts.nativeOff;
  cleanups.push(() => pairing.stop());
  const signer = loadMachineSigner(dir)!;
  const keyLookup = identityKeyLookup(dir);
  const keyLedger = new MobileDeviceKeyLedger({ stateDir: dir, signer, keyLookup });
  pairing.keyLedger = keyLedger;
  const svc: AppConversationService = new AppConversationService({
    stateDir: dir, machineId: () => 'm1', registry, requests: pairing.chatRequests()!, holdsLease: () => true, ownerName: () => 'Justin',
    signer, keyLookup, keyLedger,
    dispatch: () => async (input) => { svc.channels.register(String(input.alias), 'sess-app'); return 'delivered'; },
  });
  const tgRows: Array<Record<string, unknown>> = [];
  const mirrors: string[] = [];
  const ingested: string[] = [];
  const topics = opts.topics ?? [{ topicId: TOPIC, topicName: 'Lifeline', lastActivity: null }];
  const telegram = {
    getOwnerUserId: () => 4242,
    getAllTopicMappings: () => topics.map((t) => ({ topicId: t.topicId, topicName: t.topicName })),
    getTopicHistory: (id: number, limit: number) => tgRows.filter((r) => r.topicId === id).slice(-limit),
    getTopicHistoryBefore: (id: number, beforeMs: number, limit: number) =>
      tgRows.filter((r) => r.topicId === id && Date.parse(String(r.timestamp)) < beforeMs).slice(-limit),
    sendToTopic: async (_id: number, text: string) => { mirrors.push(text);  return { messageId: 1, topicId: Number(_id) }; },
  };
  const resolvePeerUrls = () => (opts.peerUrls ?? []).map((url, i) => ({ machineId: `m_peer${i}`, url, kind: 'lan' }));
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: 'm1', resolvePeerUrls, meshSignedRead: opts.meshSignedRead,
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, conversationBindAuth: createConversationBindAuth(dir), appConversations: svc, telegram,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(requestTimeout(30_000, buildRequestTimeoutOverrides()));
  if (opts.beforeRoutes) app.use(opts.beforeRoutes);
  app.use(createRoutes(ctx));
  app.use(createMobileConversationRouter({
    config: config as never, pairing, service: svc, mediaEnabled: !opts.mediaOff, machineId: () => 'm1', pool: { config: config as never, resolvePeerUrls } as never,
    telegramTopics: () => topics.map((t) => ({ topicId: t.topicId, topicName: t.topicName, lastActivity: t.lastActivity, lastPreview: t.lastPreview ?? null })),
    foldedTopicsReader: (read) => { ctx.foldedTopics = read; },
    ...opts.work,
    ...(opts.attention ? { attentionTopics: () => opts.attention! } : {}),
  }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  ctx.mobileInbound = {
    ingest: async (req: { body: Record<string, unknown> }, res: { status(c: number): { json(b: unknown): unknown } }, trust: { deviceId: string; eventId: string }) => {
      ingested.push(String(req.body.text));
      tgRows.push({ messageId: req.body.messageId, topicId: req.body.topicId, text: req.body.text, fromUser: true, timestamp: req.body.timestamp, sessionName: null, via: 'mobile-device', deviceId: trust.deviceId, eventId: trust.eventId });
      res.status(200).json({ ok: true });
    },
  };
  const dev = makeDevice();
  const c = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
  if (!c.ok) throw new Error('setup');
  const code = pairing.confirm.issue(c.device.id, Date.now() + 60_000);
  const e = { app, dir, svc, dev, deviceId: c.device.id, tgRows, mirrors, ingested, pairing, keyLedger };
  expect((await signed(e, 'POST', '/mobile/device/confirm', { code })).body.status).toBe('active');
  return e;
}

type Env = Awaited<ReturnType<typeof setup>>;
let tick = 0;
function signed(e: Pick<Env, 'app' | 'dev' | 'deviceId'>, method: 'GET' | 'POST' | 'DELETE', p: string, body?: unknown) {
  const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, method, p, time, raw));
  const base = method === 'GET' ? request(e.app).get(p) : method === 'POST' ? request(e.app).post(p) : request(e.app).delete(p);
  const q = base.set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return raw ? q.set('Content-Type', 'application/json').send(raw.toString()) : q;
}
const bearer = (e: Env, p: string) => request(e.app).get(p).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;

function listen(app: express.Express): Promise<Server> {
  return new Promise((r) => { const sv = app.listen(0, '127.0.0.1', () => r(sv)); });
}
const urlOf = (s: Server) => `http://127.0.0.1:${(s.address() as { port: number }).port}`;

/** Asks again until it holds. Seldom enough for the request limit, and it ends with the check's own words. */
const until = (check: () => void | Promise<void>): Promise<void> => vi.waitFor(check, { timeout: 15_000, interval: 250 });

describe('gap 1 — the list pages losslessly across app conversations and Telegram topics', () => {
  it('250 newer Telegram topics never push the app conversations out of reach', async () => {
    const topics = Array.from({ length: 250 }, (_, i) => ({ topicId: 1000 + i, topicName: `T${i}`, lastActivity: new Date(Date.UTC(2030, 0, 1, 0, 0, i)).toISOString() }));
    const e = await setup({ topics });
    const keys: string[] = [];
    for (let i = 0; i < 5; i++) keys.push((await signed(e, 'POST', '/mobile/conversations', { title: `App ${i}`, requestId: rid() })).body.conversationKey);
    const seen: Array<string | number> = [];
    let cursor: string | null = null;
    for (let pages = 0; pages < 10; pages++) {
      const q = `/mobile/conversations?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const r = await bearer(e, q);
      expect(r.status).toBe(200);
      seen.push(...r.body.conversations.map((c: { id: string | number }) => c.id));
      cursor = r.body.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toHaveLength(255);
    expect(new Set(seen).size).toBe(255);
    for (const k of keys) expect(seen).toContain(k);
    // Newest first: every Telegram topic (2030) before the app conversations (now).
    expect(seen.slice(0, 250).every((x) => typeof x === 'number')).toBe(true);
  });

  it('pages interleaved kinds in one total order, with small pages', async () => {
    const now = Date.now();
    const topics = Array.from({ length: 7 }, (_, i) => ({ topicId: 10 + i, topicName: `T${i}`, lastActivity: new Date(now + (i % 2 ? 1 : -1) * 60_000 * (i + 1)).toISOString() }));
    topics.push({ topicId: 99, topicName: 'never used', lastActivity: null });
    const e = await setup({ topics });
    for (let i = 0; i < 6; i++) await signed(e, 'POST', '/mobile/conversations', { title: `App ${i}`, requestId: rid() });
    const all = (await bearer(e, '/mobile/conversations?limit=200')).body.conversations as Array<{ id: string | number; lastActivity: string | null }>;
    expect(all).toHaveLength(14);
    const seen: Array<string | number> = [];
    let cursor: string | null = null;
    do {
      const r = await bearer(e, `/mobile/conversations?limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      seen.push(...r.body.conversations.map((c: { id: string | number }) => c.id));
      cursor = r.body.nextCursor;
    } while (cursor);
    expect(seen).toEqual(all.map((c) => c.id));
    expect(all[all.length - 1]!.id).toBe(99); // no activity sorts last
  });
});

describe('gap 2 — scope=pool on the list and the browse read', () => {
  it('discloses no row, count or history reference for a denied topic', async () => {
    const e = await setup({ topics: [77, 55].map(topicId => ({ topicId, topicName: 'Attention', lastActivity: null })),
      attention: { current: 77, earlier: [{ topicId: 55, evidence: 'hub record' }] } });
    const read = () => signed(e, 'GET', '/mobile/conversations?scope=pool');
    expect((await read()).body.attention).toEqual({ current: 'telegram:77', earlier: ['telegram:55'] });
    const allowed = e.pairing.mayUse.bind(e.pairing);
    e.pairing.mayUse = (who, ref, op) => ref !== 'telegram:55' && allowed(who, ref, op);
    const result = await read();
    expect(result.status).toBe(200);
    expect(result.body.conversations.map((r: { id: number }) => r.id)).toEqual([77]);
    expect(result.body.attention).toBeUndefined();
    expect(result.text).not.toContain('telegram:55');
  });

  it('retains local and fast peer rows when another peer exceeds its deadline', async () => {
    const fast = express();
    const slow = express();
    const peerKey = crypto.randomUUID();
    fast.get('/mobile/conversations', (_req, res) => res.json({
      conversations: [{ id: peerKey, platform: 'app', title: 'Fast peer', lastActivity: '2031-01-01T00:00:00.000Z' }],
    }));
    slow.get('/mobile/conversations', (_req, _res) => {});
    const fastServer = await listen(fast);
    const slowServer = await listen(slow);
    try {
      const e = await setup({ peerUrls: [urlOf(fastServer), urlOf(slowServer)] });
      const mine = (await signed(e, 'POST', '/mobile/conversations', { title: 'Local', requestId: rid() })).body.conversationKey;
      const result = await signed(e, 'GET', '/mobile/conversations?scope=pool').timeout({ deadline: 4500 });
      expect(result.status).toBe(200);
      expect(result.body.conversations.map((row: { id: string }) => row.id)).toEqual(expect.arrayContaining([mine, peerKey]));
      expect(result.body.pool.failed).toEqual([{ machineId: 'm_peer1', reason: 'deadline' }]);
    } finally {
      fastServer.closeAllConnections();
      slowServer.closeAllConnections();
      fastServer.close();
      slowServer.close();
    }
  }, 10_000);

  it('merges a peer\'s rows, tags machines, collapses duplicates and names a dark peer', async () => {
    const peerKey = crypto.randomUUID();
    const peer = express();
    let seenAuth = '';
    peer.get('/mobile/conversations', (req, res) => {
      seenAuth = String(req.headers.authorization);
      res.json({ conversations: [
        { id: peerKey, platform: 'app', title: 'Made on the laptop', lastActivity: '2031-01-01T00:00:00.000Z', lastPreview: 'hi' },
        { id: TOPIC, platform: 'telegram', title: 'Lifeline', lastActivity: '2031-01-02T00:00:00.000Z', lastPreview: null },
        { id: 'not-a-key', platform: 'app', title: 'junk', lastActivity: null, lastPreview: null },
      ], nextCursor: null });
    });
    const server = await listen(peer);
    try {
      const e = await setup({ peerUrls: [urlOf(server), 'http://127.0.0.1:1'] });
      const mine = (await signed(e, 'POST', '/mobile/conversations', { title: 'Mine', requestId: rid() })).body.conversationKey;
      const r = await signed(e, 'GET', '/mobile/conversations?scope=pool');
      expect(r.status).toBe(200);
      expect(seenAuth).toBe('Bearer tok-1');
      const rows = r.body.conversations as Array<{ id: string | number; machine: string }>;
      expect(rows.map((x) => `${x.machine}:${x.id}`)).toEqual([`m_peer0:${TOPIC}`, `m_peer0:${peerKey}`, `m1:${mine}`]);
      expect(r.body.pool.failed.map((f: { machineId: string }) => f.machineId)).toEqual(['m_peer1']);
      expect((await bearer(e, '/mobile/conversations?scope=everything')).status).toBe(400);
    } finally { server.close(); }
  });

  it('uses the leader history through a silence and remembers a returning human report across restarts', async () => {
    const peer = express();
    let state = 'silent';
    const at = '2026-12-28T12:00:00.000Z';
    peer.get('/mobile/conversations', (_req, res) => {
      if (state === 'silent') { res.sendStatus(500); return; }
      const agentWorkHuman = state === 'human';
      res.json({ conversations: [TOPIC, 78].map(id => ({ platform: 'telegram', id, title: 'Ridge',
        lastActivity: '2026-12-27T12:00:00.000Z', agentWorkHuman })), nextCursor: null, listCoverageComplete: true, ownerProjectionVersion: 1 });
    });
    const server = await listen(peer);
    try {
      const known = new Map<number, string>();
      const start = () => setup({ peerUrls: [urlOf(server)], topics: [{ topicId: TOPIC, topicName: 'Trail', lastActivity: at }],
        work: {
          telegramLeader: () => true, telegramAgentWork: () => () => true,
          telegramHumanHistory: { has: id => known.has(id), remember: rows => rows.forEach(({ id, machine }) => known.set(id, machine)) },
          creationHierarchySource: () => ({ version: 'first', complete: true, parents: new Map(), confirmedProjects: new Set(),
            cardEvidence: [], resolveRef: raw => raw === 'telegram:77' ? raw : null }),
        } });
      const read = async (env: Env) => {
        const answer = await signed(env, 'GET', '/mobile/conversations?scope=pool');
        expect(answer.status).toBe(200);
        expect(JSON.stringify(answer.body)).not.toContain('agentWorkHuman');
        const row = answer.body.conversations.find((r: { id: number }) => r.id === TOPIC);
        expect(row).toBeDefined();
        return row.agentWorkOnly;
      };
      const e = await start();
      expect(await read(e)).toBe(true);
      state = 'older';
      expect(await read(e)).toBe(true);
      state = 'human';
      expect(await read(e)).toBeUndefined();
      expect([...known]).toEqual([[TOPIC, 'm_peer0']]);
      state = 'silent';
      expect(await read(e)).toBeUndefined();
      expect(await read(await start())).toBeUndefined();
    } finally { server.close(); }
  });

  describe('old chats of the agent itself, folded for display', () => {
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const OLD = 501;
    const scan = (over: Record<string, unknown> = {}) => ({ humans: new Set<number>(), from: days(60), ...over }) as never;
    const start = async (over: { peerUrls?: string[]; last?: string | null; checkedAt?: string | null; known?: Map<number, string>;
      work?: Record<string, unknown>; projects?: string[]; pinned?: boolean; beforeRoutes?: Opts['beforeRoutes'] } = {}, also: number[] = []) => {
      const known = over.known ?? new Map<number, string>();
      return setup({ peerUrls: over.peerUrls ?? [], beforeRoutes: over.beforeRoutes, topics: [{ topicId: OLD, topicName: 'Ridge', lastActivity: over.last === undefined ? null : over.last },
        ...also.map((topicId) => ({ topicId, topicName: `T${topicId}`, lastActivity: null }))],
        work: {
          telegramLeader: () => true, telegramAgentWork: () => () => false, telegramInUse: () => new Set(),
          telegramHistoryScan: () => scan(), telegramFixedTopic: () => () => false,
          telegramHumanHistory: { has: id => known.has(id), remember: rows => rows.forEach(({ id, machine }) => known.set(id, machine)) },
          chiefOfStaff: () => ({ pinnedKey: null, parents: new Map([[`telegram:${OLD}`, null]]), noPersonFound: new Map(over.checkedAt === null ? [] : [[`telegram:${OLD}`, over.checkedAt ?? days(2)]]) }),
          creationHierarchySource: () => ({ version: 'first', complete: true, parents: new Map(), confirmedProjects: new Set(over.projects ?? []),
            cardEvidence: [], resolveRef: raw => (raw === `telegram:${OLD}` ? raw : null) }),
          ...(over.pinned ? { listPins: { pinnedFor: () => [{ ref: `telegram:${OLD}`, atMs: 1 }], mutedFor: () => [] } as never } : {}),
          ...over.work,
        } });
    };
    // For the topics answer: BROOK is folded in every case and goes first, so a case can tell "stays" from "not read yet".
    const BROOK = 502, GLEN = 503;
    const fold = (over: NonNullable<Parameters<typeof start>[0]> = {}) => start({ ...over, work: {
      chiefOfStaff: () => ({ pinnedKey: null, parents: new Map(), noPersonFound: new Map([OLD, BROOK].map((id) => [`telegram:${id}`, days(2)])) }),
      topicsKeptOpen: async () => new Set<number>(), ...over.work } }, [BROOK, GLEN]);
    const topicIds = async (e: Env, q = '') => {
      const answer = await signed(e, 'GET', `/telegram/topics?scope=pool${q}`);
      expect(answer.status).toBe(200);
      return answer.body.topics.map((t: { topicId: number }) => t.topicId);
    };
    const row = async (e: Env, p = '/mobile/conversations?scope=pool') => {
      const answer = await signed(e, 'GET', p);
      expect(answer.status).toBe(200);
      expect(answer.text).not.toContain('telegramHistory');
      const found = answer.body.conversations.filter((r: { id: number }) => r.id === OLD);
      expect(found).toHaveLength(1);
      expect(found[0].agentWorkOnly).toBeUndefined();
      return found[0].quietAgentChat;
    };

    it('folds one in whose records no message of a person was found, and none that was not read', async () => {
      expect(await row(await start())).toBe(true);
      expect(await row(await start({ last: days(3) }))).toBe(true);
      expect(await row(await start({ checkedAt: null }))).toBeUndefined();
      expect(await row(await start(), '/mobile/conversations')).toBeUndefined(); // one machine alone cannot say it
      const other = await signed(await start({ work: { telegramLeader: () => false } }), 'GET', '/mobile/conversations?scope=pool');
      expect(other.body.foldsQuietChats).toBeUndefined();
    });

    it.each<[string, Parameters<typeof start>[0]]>([
      ['a new message', { last: days(1) }],
      ['a person\'s line in this log', { work: { telegramHistoryScan: () => scan({ humans: new Set([OLD]) }) } }],
      ['a session that runs in it', { work: { telegramInUse: () => new Set([OLD]) } }],
      ['an unreadable list of sessions', { work: { telegramInUse: () => null } }],
      ['a remembered line of a person', { known: new Map([[OLD, 'm_peer0']]) }],
      ['a log that is not read through', { work: { telegramHistoryScan: () => null } }],
      ['a log that begins after the record was read', { work: { telegramHistoryScan: () => scan({ from: days(1) }) } }],
      ['a machine that does not receive the messages', { work: { telegramLeader: () => false } }],
      ['a project', { projects: [`telegram:${OLD}`] }],
      ['a pin of the owner', { pinned: true }],
      ['a fixed chat', { work: { telegramFixedTopic: () => () => true } }],
      ['an unreadable list of fixed chats', { work: { telegramFixedTopic: () => null } }],
      ['a reading dated in the future', { checkedAt: days(-1) }],
    ])('keeps it visible for %s', async (_why, over) => {
      expect(await row(await start(over))).toBeUndefined();
    });

    it('waits for no silent machine, but for the log of every one that answers, and remembers what it brings', async () => {
      const peer = express();
      let answer: unknown = null;
      peer.get('/mobile/conversations', (_req, res) => {
        if (answer === 500) { res.sendStatus(500); return; }
        res.json({ conversations: [], nextCursor: null, listCoverageComplete: true, ownerProjectionVersion: 1, ...(answer as object) });
      });
      const server = await listen(peer);
      try {
        const known = new Map<number, string>();
        expect(await row(await start({ peerUrls: ['http://127.0.0.1:1'] }))).toBe(true);
        const e = await start({ peerUrls: [urlOf(server)], known });
        expect(await row(e)).toBe(true);             // an older version, which knows no such question, counts like a silent one
        answer = { telegramHistory: null };
        expect(await row(e)).toBeUndefined();        // it knows the question and could not read its log
        const elsewhere = new Map<number, string>();
        const old = await start({ peerUrls: [urlOf(server)], known: elsewhere });
        answer = { conversations: [{ id: OLD, platform: 'telegram', title: 'Ridge', lastActivity: null, lastPreview: null, agentWorkHuman: true }] };
        expect(await row(old)).toBeUndefined();      // a person's line that an older version names on the row
        answer = {};
        expect(await row(old)).toBeUndefined();      // stays known without it
        answer = { telegramHistory: { humans: [], inUse: [] } };
        expect(await row(e)).toBe(true);
        answer = { telegramHistory: { humans: [], inUse: [OLD] } };
        expect(await row(e)).toBeUndefined();        // a session there works in it
        answer = { telegramHistory: { humans: [], inUse: [] }, conversations: [{ id: OLD, platform: 'telegram', title: 'Ridge', lastActivity: null, lastPreview: null, hasUnread: true, unreadCount: 1 }] };
        expect(await row(e)).toBeUndefined();        // unread there
        answer = { telegramHistory: { humans: [OLD, 9999], inUse: [] } };
        expect(await row(e)).toBeUndefined();        // it came back with a person's line
        expect([...known]).toEqual([[OLD, 'm_peer0']]);
        answer = { telegramHistory: { humans: [], inUse: [] } };
        expect(await row(e)).toBeUndefined();        // and that line stays known
        answer = 500;
        expect(await row(await start({ peerUrls: [urlOf(server)] }))).toBeUndefined(); // it answered, but could not read
      } finally { server.close(); }
    });

    it.each<[string, true | undefined, Awaited<ReturnType<PoolRouteSignedRead>>]>([
      ['only its tunnel answers', true, { ok: false, status: 530 }],
      ['it refuses the signed read', undefined, { ok: false, status: 403, reason: 'bad-signature' }],
      ['it could not read its own list', undefined, { ok: true, status: 200, result: { ok: false, reason: 'local-read-failed' } }],
    ])('keeps its mark while a machine is asleep, and only then: %s', async (_what, folded, said) => {
      installPoolRouteGet(async () => said);
      try {
        const e = await start({ peerUrls: ['http://127.0.0.1:1'] });
        expect(await row(e)).toBe(folded);
        expect(await row(e, '/mobile/conversations?scope=pool&limit=100')).toBe(folded); // the read that waits for every machine
      } finally { installPoolRouteGet(null); }
    });

    it.each<[string, (says: boolean) => object]>([
      ['an older version', (says) => ({ conversations: [{ id: 502, platform: 'telegram', title: 'Ridge', lastActivity: null, lastPreview: null, ...(says ? { agentWorkHuman: true } : {}) }] })],
      ['a version that reads its log', (says) => ({ conversations: [{ id: 502, platform: 'telegram', title: 'Ridge', lastActivity: null, lastPreview: null }], telegramHistory: { humans: says ? [502, 9999] : [], inUse: [] } })],
    ])('remembers a person\'s line in a chat that only another machine lists, told by %s', async (_who, said) => {
      let says = false;
      const peer = express();
      peer.get('/mobile/conversations', (_req, res) => { res.json({ nextCursor: null, listCoverageComplete: true, ownerProjectionVersion: 1, ...said(says) }); });
      const server = await listen(peer);
      try {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-gaps-'));
        dirs.push(dir);
        const again = () => start({ peerUrls: [urlOf(server)], work: { telegramHumanHistory: new TelegramHumanHistory(path.join(dir, 'seen.json')),
          chiefOfStaff: () => ({ pinnedKey: null, parents: new Map(), noPersonFound: new Map([['telegram:502', days(2)]]) }) } });
        const read = async (e: Env) => (await signed(e, 'GET', '/mobile/conversations?scope=pool')).body.conversations.find((r: { id: number }) => r.id === 502).quietAgentChat;
        const e = await again();
        expect(await read(e)).toBe(true);
        says = true;
        expect(await read(e)).toBeUndefined();
        says = false;
        expect(await read(e)).toBeUndefined();
        expect(await read(await again())).toBeUndefined(); // started again
        expect(JSON.parse(fs.readFileSync(path.join(dir, 'seen.json'), 'utf8'))).toEqual([{ id: 502, machine: 'm_peer0' }]); // 9999 is no chat known here
      } finally { server.close(); }
    });

    it('says the same of a chat on a later page, where another machine lists it again without a date', async () => {
      const theirs = (id: number, n: number | null) => ({ id, platform: 'telegram', title: 'Ridge', lastPreview: null, lastActivity: n === null ? null : days(n) });
      // 501 stands here too, 502 and 503 only on the two others. Something new was written in 503.
      const lists = [[theirs(503, 1), theirs(OLD, 20), theirs(502, 21)], [theirs(503, null), theirs(502, null), theirs(OLD, null)]];
      const servers = await Promise.all(lists.map((list) => {
        const peer = express();
        peer.get('/mobile/conversations', (req, res) => {
          const [at, key] = req.query.cursor ? String(req.query.cursor).split('|') : ['9', ''];
          const [first, ...more] = list.filter((r) => (r.lastActivity ?? '') < at || ((r.lastActivity ?? '') === at && `telegram:${r.id}` < key)); // every page here asks for one row
          res.json({ conversations: first ? [first] : [], nextCursor: more.length ? `${first.lastActivity ?? ''}|telegram:${first.id}` : null, listCoverageComplete: true, ownerProjectionVersion: 1, telegramHistory: { humans: [], inUse: [] } });
        });
        return listen(peer);
      }));
      try {
        const e = await start({ peerUrls: servers.map(urlOf), last: null, work: { chiefOfStaff: () => ({ pinnedKey: null, parents: new Map(),
          noPersonFound: new Map([OLD, 502, 503].map((id) => [`telegram:${id}`, days(2)])) }) } });
        const seen: Array<[number, boolean | undefined]> = [];
        let cursor: string | null = null;
        for (let page = 0; page < 9; page++) {
          const { body } = await signed(e, 'GET', `/mobile/conversations?scope=pool&limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
          expect(body.foldsQuietChats).toBe(true); // also on a page without a folded chat
          seen.push(...body.conversations.map((r: { id: number; quietAgentChat?: boolean }) => [r.id, r.quietAgentChat]));
          cursor = body.nextCursor;
          if (!cursor) break;
        }
        expect(seen).toEqual([[503, undefined], [OLD, true], [502, true]]);
      } finally { servers.forEach((s) => s.close()); }
    });

    it('are not named to the owner\'s app in the topics answer, and named with their mark to one that asks for it', async () => {
      let on = true;
      let asOther = (_req: { instarDevicePerson?: object }): void => undefined;
      const e = await fold({ work: { foldedTopics: () => on }, beforeRoutes: (req, _res, next) => { asOther(req as { instarDevicePerson?: object }); next(); } }); // here the signature is checked already
      const before = (await bearer(e, '/telegram/topics?scope=pool')).text;
      expect((await signed(e, 'GET', '/telegram/topics?scope=pool')).text).toBe(before); // the first answer waits for nothing
      for (const q of ['', '&waiting=1', '&foldMark=0', '&foldMark=true']) {
        await until(async () => { expect(await topicIds(e, q)).toEqual([GLEN]); });
        expect((await signed(e, 'GET', `/telegram/topics?scope=pool${q}`)).text).not.toMatch(/quietAgentChat|foldsQuietChats/);
      }
      for (const q of ['&foldMark=1', '&waiting=1&foldMark=1']) {
        const { body } = await signed(e, 'GET', `/telegram/topics?scope=pool${q}`);
        expect(body.foldsQuietChats).toBe(true);
        expect(body.topics.map((t: { topicId: number; quietAgentChat?: boolean }) => [t.topicId, t.quietAgentChat])).toEqual([[OLD, true], [BROOK, true], [GLEN, undefined]]);
      }
      // Everybody else reads what they read before, also with the mark asked for.
      for (const q of ['', '&foldMark=1']) expect((await bearer(e, `/telegram/topics?scope=pool${q}`)).text).toBe(before);
      expect((await signed(e, 'GET', '/telegram/topics')).body.topics).toHaveLength(3);
      const get = e.pairing.devices.get.bind(e.pairing.devices);
      let spy: { mockRestore(): void } | undefined;
      for (const other of [(req: { instarDevicePerson?: object }) => { req.instarDevicePerson = { ...req.instarDevicePerson, role: 'msp', userId: 'visitor' }; },
        () => { spy ??= vi.spyOn(e.pairing.devices, 'get').mockImplementation((id) => ({ ...get(id)!, client: 'browser' })); }]) {
        asOther = other;
        expect((await signed(e, 'GET', '/telegram/topics?scope=pool&foldMark=1')).text).toBe(before);
      }
      spy?.mockRestore();
      asOther = () => undefined;
      expect(await topicIds(e)).toEqual([GLEN]);
      on = false;
      expect((await signed(e, 'GET', '/telegram/topics?scope=pool&foldMark=1')).text).toBe(before);
    });

    it.each<[string, Parameters<typeof start>[0]]>([
      ['a new message', { last: days(1) }],
      ['an open question to the owner or a place the owner gave it', { work: { topicsKeptOpen: async () => new Set([OLD]) } }],
      ['a person\'s line in this log', { work: { telegramHistoryScan: () => scan({ humans: new Set([OLD]) }) } }],
      ['a remembered line of a person', { known: new Map([[OLD, 'm_peer0']]) }],
      ['a session that runs in it', { work: { telegramInUse: () => new Set([OLD]) } }],
      ['a project', { projects: [`telegram:${OLD}`] }],
      ['a pin of the owner', { pinned: true }],
      ['a fixed chat', { work: { telegramFixedTopic: () => (id: number) => id === OLD } }],
      ['something unread', { work: { unread: { enabled: () => true, resolveReader: () => ({ key: 'owner' }), rowMark: (_r: unknown, id: number) => ({ hasUnread: id === OLD, readUpTo: null }) } } }],
      ['a mark that is not known yet', { work: { unread: { enabled: () => true, resolveReader: () => ({ key: 'owner' }), rowMark: (_r: unknown, id: number) => (id === OLD ? 'later' : { hasUnread: false, readUpTo: null }) } } }],
    ])('are still named in the topics answer with %s', async (_why, over) => {
      const e = await fold(over);
      await until(async () => { expect(await topicIds(e)).toEqual([OLD, GLEN]); });
    });

    it('are all named in the topics answer while something about them cannot be read', async () => {
      const partial = Object.assign([{ topicId: OLD, topicName: 'Ridge', lastActivity: null, lastPreview: null }], { partial: true as const });
      const asked = vi.fn(async () => null);
      for (const work of [{ topicsKeptOpen: asked }, { telegramTopics: () => partial }, { telegramInUse: () => null }, { telegramHistoryScan: () => null }, { telegramLeader: () => false }]) {
        const e = await fold({ work });
        for (let i = 0; i < 3; i++) expect(await topicIds(e)).toEqual([OLD, BROOK, GLEN]);
      }
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('are asked of another machine beside the topics answer, once in ten minutes, and what it said last stays', async () => {
      let at = Date.now(), reads = 0, silent = false, free = (): void => undefined;
      const held = new Promise<void>((r) => { free = r; });
      const peer = express();
      const theirs = (id: number, unread = false) => ({ id, platform: 'telegram', title: `T${id}`, lastActivity: days(20), lastPreview: null, ...(unread ? { hasUnread: true, unreadCount: 1 } : {}) });
      peer.get('/telegram/topics', (_req, res) => { res.json({ topics: [], serving: false }); });
      peer.get('/mobile/conversations', async (req, res) => {
        reads++;
        await held;
        if (silent) { res.sendStatus(500); return; }
        // Something unread stands behind the first page, so the second one is read too.
        const [rows, next] = req.query.cursor ? [[theirs(OLD, true)], null] : [[theirs(BROOK)], 'next'];
        res.json({ conversations: rows, nextCursor: next, unreadBeyondPage: next !== null, listCoverageComplete: true, ownerProjectionVersion: 1, telegramHistory: { humans: [], inUse: [] } });
      });
      const server = await listen(peer);
      try {
        const e = await fold({ peerUrls: [urlOf(server)], work: { now: () => at } });
        for (const _ of [1, 2, 3]) expect(await topicIds(e)).toEqual([OLD, BROOK, GLEN]); // it has not answered: nobody waits
        await until(() => { expect(reads).toBe(1); });
        free();
        await until(async () => { expect(await topicIds(e)).toEqual([OLD, GLEN]); });
        const said = (await signed(e, 'GET', '/telegram/topics?scope=pool')).text;
        expect(reads).toBe(2);
        silent = true;
        at += 10 * 60_000;
        expect((await signed(e, 'GET', '/telegram/topics?scope=pool')).text).toBe(said);
        await until(() => { expect(reads).toBe(3); });
        for (const _ of [1, 2, 3]) expect((await signed(e, 'GET', '/telegram/topics?scope=pool')).text).toBe(said);
        expect(reads).toBe(3);
      } finally { free(); server.close(); }
    });

    it('tells who wrote where only to another machine of the agent, by number', async () => {
      const e = await start({ work: { telegramHistoryScan: () => scan({ humans: new Set([OLD, 777]) }), telegramInUse: () => new Set([OLD, 778]) } });
      const server = await listen(e.app);
      try {
        const asked = createPoolRouteGetHandler({ baseUrl: urlOf(server), token: 'tok-1', clean: text => text });
        const read = async (p: string, sender?: string) => JSON.parse(((await asked(p, sender)) as { body: string }).body).telegramHistory;
        expect(await read('/mobile/conversations?limit=50', 'm_peer0')).toEqual({ humans: [OLD], inUse: [OLD] }); // 777 and 778 are not in its list
        expect(await read('/mobile/conversations?limit=50')).toBeNull();
        expect(await read('/mobile/conversations?limit=50&reader=team%3Avisitor', 'm_peer0')).toBeUndefined();
      } finally { server.close(); }
      for (const p of ['/mobile/conversations', '/mobile/conversations?limit=50', '/mobile/conversations?scope=pool']) {
        for (const guess of ['a', '\u00e9']) {
          const answer = await bearer(e, p).set('X-Instar-Peer-Read', guess.repeat(64)).set('X-Instar-Machine-Id', 'm_peer0');
          expect(answer.status).toBe(200);
          expect(answer.body.telegramHistory ?? null).toBeNull();
        }
      }
      expect((await signed(e, 'GET', '/mobile/conversations')).body.telegramHistory).toBeUndefined();
    });

    it('remembers a person\'s line of its own log although another machine could not read its log', async () => {
      const peer = express();
      peer.get('/mobile/conversations', (_req, res) => { res.sendStatus(500); });
      const server = await listen(peer);
      try {
        const known = new Map<number, string>();
        const e = await start({ peerUrls: [urlOf(server)], known, work: { telegramHistoryScan: () => scan({ humans: new Set([OLD, 777]) }) } });
        expect(await row(e)).toBeUndefined();
        expect([...known]).toEqual([[OLD, 'm1']]);
        expect(await row(await start({ known }))).toBeUndefined(); // started again, the line gone from the shortened log
      } finally { server.close(); }
    });

    it('keeps a chat unread here visible although a newer copy elsewhere is read, and one whose new message came while paging', async () => {
      const peer = express();
      let theirs: Record<string, unknown> = { lastActivity: days(20), hasUnread: false, unreadCount: 0 };
      peer.get('/mobile/conversations', (req, res) => {
        res.json({ conversations: req.query.cursor ? [] : [{ id: OLD, platform: 'telegram', title: 'Ridge', lastPreview: 'Done.', ...theirs }],
          nextCursor: null, listCoverageComplete: true, ownerProjectionVersion: 1, telegramHistory: { humans: [], inUse: [] } });
      });
      const server = await listen(peer);
      try {
        let hasUnread = true;
        const unread = { enabled: () => true, resolveReader: () => ({ key: 'owner' }), touchBaseline: () => undefined, readUpTo: () => null,
          rowFields: () => ({ hasUnread, unreadCount: hasUnread ? 1 : 0, readUpTo: null }) };
        const e = await start({ peerUrls: [urlOf(server)], last: days(30), work: { unread: unread as never } });
        expect(await row(e)).toBeUndefined();
        hasUnread = false;
        expect(await row(e)).toBe(true);
        theirs = { lastActivity: new Date().toISOString() };
        const f = await start({ peerUrls: [urlOf(server)] });
        const page = await signed(f, 'GET', '/mobile/conversations?scope=pool&limit=1');
        expect(page.body.conversations.map((r: { id: number; quietAgentChat?: boolean }) => [r.id, r.quietAgentChat])).toEqual([[OLD, undefined]]);
        expect(await row(f, `/mobile/conversations?scope=pool&limit=1&cursor=${encodeURIComponent(page.body.nextCursor ?? `${theirs.lastActivity}|telegram:${OLD}`)}`)).toBeUndefined();
      } finally { server.close(); }
    });
  });

  it('brings every project chat with the first page of an app of the owner, beside the pins, and never to a browser', async () => {
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const peer = express(), newer = days(10);
    peer.get('/mobile/conversations', (_req, res) => { // it knows a newer date of 702
      res.json({ conversations: [{ id: 702, platform: 'telegram', title: 'Ridge', lastActivity: newer, lastPreview: null }], nextCursor: null, listCoverageComplete: true, ownerProjectionVersion: 1 });
    });
    const server = await listen(peer);
    try {
      let key = '';
      let asOther = (_req: { instarDevicePerson?: object }): void => undefined;
      let on = false;
      const rowFields = (_reader: unknown, row: { id: unknown }) => { const has = row.id === 702 || row.id === key; return { hasUnread: has, unreadCount: has ? 3 : 0, readUpTo: null }; };
      const rowMark = (_reader: unknown, id: number) => ({ hasUnread: id === 702, readUpTo: null });
      const e = await setup({
        peerUrls: [urlOf(server)], beforeRoutes: (req, _res, next) => { asOther(req as { instarDevicePerson?: object }); next(); }, // here the signature is checked already
        topics: ([[700, -0.1], [701, 1], [705, 2], [702, 20], [703, 30], [704, 40]] as const).map(([topicId, n]) => ({ topicId, topicName: 'Trail', lastActivity: days(n) })),
        work: {
          unread: { enabled: () => true, resolveReader: () => ({ key: 'owner' }), touchBaseline: () => undefined, readUpTo: () => null, rowFields, rowMark } as never,
          listPins: { pinnedFor: () => [{ ref: 'telegram:704', atMs: 1 }], mutedFor: () => [] } as never, projectRowsBeside: () => on,
          creationHierarchySource: () => ({ version: 'first', complete: true, parents: new Map([['telegram:702', 'telegram:701'], ['telegram:704', 'telegram:701']]),
            confirmedProjects: new Set(['telegram:701', `app:${key}`]), cardEvidence: [], resolveRef: (raw) => raw }),
        },
      });
      key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Harbour', requestId: rid() })).body.conversationKey;
      const read = async (more = '') => (await signed(e, 'GET', `/mobile/conversations?scope=pool&limit=${more || '1'}`)).body;
      const ids = (rows: Array<{ id: unknown }>) => rows.map((r) => r.id);
      const without = await read();
      expect([ids(without.conversations), ids(without.pinnedRows)]).toEqual([[700], [704]]);
      on = true;
      const first = await read();
      expect({ ...first, pinnedRows: first.pinnedRows.slice(0, 1) }).toEqual(without); // the page, its cursor, the unread total and what is pinned
      expect(ids(first.pinnedRows)).toEqual([704, key, 701, 702]);
      const [, harbour, , ridge] = first.pinnedRows;
      expect(ridge).toMatchObject({ projectConversationKey: 'telegram:701', hasUnread: true });
      expect(ridge.unreadCount).toBeUndefined();
      expect(harbour.hasUnread).toBe(true);
      expect(harbour.unreadCount).toBeUndefined(); // the number on the icon is added up from the app chats
      const later = await read(`50&cursor=${encodeURIComponent(first.nextCursor)}`);
      expect(later.pinnedRows).toBeUndefined();
      const again = later.conversations.find((r: { id: unknown }) => r.id === 702);
      expect([again.projectConversationKey, again.lastActivity]).toEqual(['telegram:701', newer]);
      expect(ridge.lastActivity).toBe(newer);
      const get = e.pairing.devices.get.bind(e.pairing.devices);
      let spy: { mockRestore(): void } | undefined;
      asOther = () => { spy ??= vi.spyOn(e.pairing.devices, 'get').mockImplementation((id) => ({ ...get(id)!, client: 'browser' })); };
      expect(ids((await read()).pinnedRows)).toEqual([704]);
      spy?.mockRestore();
      for (const role of ['msp', 'team']) {
        asOther = (req) => { req.instarDevicePerson = { ...req.instarDevicePerson, role, userId: 'visitor' }; };
        expect(ids((await read()).pinnedRows ?? []).filter((id) => id !== 704)).toEqual([]);
      }
      asOther = () => undefined;
      expect(ids((await read()).pinnedRows)).toEqual([704, key, 701, 702]);
      e.svc.store.hiddenConversationKeys = () => new Set([key]);
      expect(ids((await read()).pinnedRows)).toEqual([704, 701, 702]);
    } finally { server.close(); }
  });

  it('brings the project chats only another machine holds as it listed them last, without waiting for it', async () => {
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const words = 'The paint on the gate is dry now and the second coat can go on';
    const theirs = (id: number, n: number, more = {}) => ({ id, platform: 'telegram', title: 'Trail', lastActivity: days(n), lastPreview: words, ...more });
    let at = Date.now(), says: 'held' | 'rows' | 'silent' | 'refuses' = 'held', long = 0, free = (): void => undefined;
    const held = new Promise<void>((r) => { free = r; });
    const peer = express();
    peer.get('/mobile/conversations', async (req, res) => {
      if (req.query.limit !== '200') { res.json({ conversations: [theirs(809, 3)], nextCursor: 'next', listCoverageComplete: true, ownerProjectionVersion: 1 }); return; }
      long++;
      if (says === 'held') await held;
      if (says === 'silent') { res.sendStatus(500); return; }
      if (says === 'refuses') { res.sendStatus(403); return; }
      const [rows, next] = req.query.cursor // the project's own chat is the oldest; 809 stands under no project, 701 is here too
        ? [[theirs(801, 50), theirs(803, 60, { hasUnread: false, unreadCount: 0 }), theirs(810, 90)], null]
        : [[theirs(809, 3), theirs(701, 35), theirs(802, 40, { hasUnread: true, unreadCount: 3 })], `${days(40)}|telegram:802`];
      res.json({ conversations: rows, nextCursor: next, listCoverageComplete: true, ownerProjectionVersion: 1, telegramHistory: { humans: [], inUse: [] } });
    });
    const server = await listen(peer);
    try {
      let asBrowser = false, readTo: { atMs: number; id: string } | null = null;
      const copies = copiesOf({ rows: [{ ...theirs(809, 3), machine: 'm_peer0' }], more: false }, at);
      const e = await setup({
        peerUrls: [urlOf(server)], topics: [{ topicId: 700, topicName: 'Trail', lastActivity: days(0.1) }, { topicId: 701, topicName: 'Trail', lastActivity: days(30) }],
        beforeRoutes: (_req, _res, next) => { if (asBrowser) browser(); next(); }, // here the signature is checked already
        work: { now: () => at, chatCopies: copies,
          unread: { enabled: () => true, resolveReader: () => ({ key: 'owner' }), touchBaseline: () => undefined, readUpTo: (_r: unknown, ref: string) => (ref === 'telegram:802' ? readTo : null),
            rowFields: () => ({ hasUnread: false, unreadCount: 0, readUpTo: null }), rowMark: () => ({ hasUnread: false, readUpTo: null }) } as never,
          creationHierarchySource: () => ({ version: 'first', complete: true, parents: new Map([701, 802, 803].map((id) => [`telegram:${id}`, 'telegram:801'])),
            confirmedProjects: new Set(['telegram:801', 'telegram:810']), cardEvidence: [], resolveRef: (raw) => raw }) },
      });
      const get = e.pairing.devices.get.bind(e.pairing.devices);
      let spy: { mockRestore(): void } | undefined;
      const browser = () => { spy ??= vi.spyOn(e.pairing.devices, 'get').mockImplementation((id) => ({ ...get(id)!, client: 'browser' })); };
      type Row = { id: number; lastPreview: string | null; hasUnread?: boolean; unreadCount?: number; machine: string };
      const beside = async (scope = 'scope=pool&') => ((await signed(e, 'GET', `/mobile/conversations?${scope}limit=1`)).body.pinnedRows ?? []) as Row[];
      const ids = async (scope?: string) => (await beside(scope)).map((r) => r.id);
      expect(await ids()).toEqual([701]); // the other machine still thinks: nobody waits for it
      says = 'rows';
      free();
      await until(async () => { expect(await ids()).toEqual([701, 801, 810, 802, 803]); }); // this computer's own chats lead
      const rows = await beside();
      expect(rows.find((r) => r.id === 802)).toMatchObject({ hasUnread: true, machine: 'm_peer0', lastPreview: 'The paint on the gate is dry now and the second coat can go…' });
      expect(rows.map((r) => r.unreadCount)).toEqual(rows.map(() => undefined)); // that something is unread, not how much
      expect(rows.find((r) => r.id === 701)!.machine).toBe('m1');
      expect(await ids('')).toEqual([701]); // a list of this computer alone
      readTo = { atMs: Date.now(), id: '9' };
      expect((await beside()).find((r) => r.id === 802)!.hasUnread).toBe(false); // read here since
      asBrowser = true;
      expect(await ids()).toEqual([]);
      asBrowser = false;
      spy?.mockRestore();
      expect(long).toBe(2);
      for (const [now, left] of [['silent', [701, 801, 810, 802, 803]], ['refuses', [701]]] as const) {
        says = now;
        at += 10 * 60_000;
        const before = long;
        await ids();
        await until(() => { expect(long).toBe(before + 1); });
        await until(async () => { expect(await ids()).toEqual(left); });
        expect(copies.takenAt('m_peer0', 'list') === null).toBe(now === 'refuses'); // its list on this disk goes with its rows
      }
    } finally { free(); server.close(); }
  });

  it('brings at most 400 of them, the chat of the project first and then the newest, says how many are missing, and fewer when they are long', async () => {
    const at = (n: number) => new Date(Date.UTC(2030, 0, 1) - n * 60_000).toISOString();
    const said = 'The paint on the gate is dry now and the second coat can go on';
    const topics = Array.from({ length: 430 }, (_, i) => ({ topicId: 1000 + i, topicName: 'Trail', lastActivity: at(i), lastPreview: said }));
    topics[11].lastPreview = `${'a'.repeat(57)}👩‍👩‍👧 and more`; // the family is one character and does not fit whole
    topics[12].lastPreview = 'b'.repeat(60);
    topics[13].lastPreview = `${'c'.repeat(58)}e\u0301 and more`; // e with its accent
    const oldest = topics[429].topicId;
    const projects = new Set([`telegram:${oldest}`]);
    const e = await setup({ topics, work: {
      creationHierarchySource: () => ({ version: 'first', complete: true, parents: new Map(topics.slice(0, 429).map((t) => [`telegram:${t.topicId}`, `telegram:${oldest}`])), confirmedProjects: projects, cardEvidence: [], resolveRef: (raw) => raw }) } });
    const read = async () => (await signed(e, 'GET', '/mobile/conversations?limit=10')).body as { conversations: Array<{ lastPreview: string }>; pinnedRows?: Array<{ id: number; lastPreview: string }>; projectRowsLeft?: Record<string, number> };
    const first = await read();
    expect(first.pinnedRows!.map((r) => r.id)).toEqual([oldest, ...topics.slice(10, 409).map((t) => t.topicId)]);
    expect(first.projectRowsLeft).toEqual({ [`telegram:${oldest}`]: 20 });
    expect(first.conversations.every((r) => r.lastPreview === said)).toBe(true);
    expect(first.pinnedRows!.slice(0, 5).map((r) => r.lastPreview)).toEqual(['The paint on the gate is dry now and the second coat can go…', 'The paint on the gate is dry now and the second coat can go…', `${'a'.repeat(57)}…`, 'b'.repeat(60), `${'c'.repeat(58)}…`]);
    for (const t of topics) t.topicName = 'A long title. '.repeat(20);
    const long = (await read()).pinnedRows!;
    expect(long.length).toBeGreaterThan(100);
    expect(long.length).toBeLessThan(400);
    const size = Buffer.byteLength(JSON.stringify(long));
    expect(size).toBeLessThanOrEqual(160_000);
    expect(size + Buffer.byteLength(JSON.stringify(long[0])) + 1).toBeGreaterThan(160_000);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      projects.clear();
      expect((await read()).pinnedRows).toBeUndefined();
      expect(log.mock.calls.flat().filter((line) => String(line).startsWith('[mobile] project chats'))).toEqual(['[mobile] project chats left out of the first list page (this computer, phone app): no projects known']);
    } finally { log.mockRestore(); }
  });

  it('outside the first page a project chat has the same short last message however it comes, and a browser the whole one', async () => {
    const said = 'The paint on the gate is dry now and the second coat can go on';
    const short = 'The paint on the gate is dry now and the second coat can go…';
    const topics = Array.from({ length: 60 }, (_, i) => ({ topicId: 1000 + i, topicName: 'Trail', lastActivity: new Date(Date.UTC(2030, 0, 1) - i * 60_000).toISOString(), lastPreview: said }));
    let signedIn = (): void => undefined;
    const e = await setup({ topics, beforeRoutes: (_req, _res, next) => { signedIn(); next(); }, work: { // here the signature is checked already
      unread: { enabled: () => true, resolveReader: () => ({ key: 'owner' }), touchBaseline: () => undefined, readUpTo: () => null, rowFields: () => ({ hasUnread: true, unreadCount: 2, readUpTo: null }), rowMark: () => ({ hasUnread: true, readUpTo: null }) } as never,
      listPins: { pinnedFor: () => [{ ref: 'telegram:1050', atMs: 1 }, { ref: 'telegram:1001', atMs: 1 }], mutedFor: () => [] } as never,
      creationHierarchySource: () => ({ version: 'first', complete: true, parents: new Map(), confirmedProjects: new Set(topics.slice(0, 59).map((t) => `telegram:${t.topicId}`)), cardEvidence: [], resolveRef: (raw) => raw }) } });
    type Row = { id: number; lastPreview: string };
    const read = async (limit: number, cursor = '') => {
      const { body } = await signed(e, 'GET', `/mobile/conversations?limit=${limit}${cursor && `&cursor=${encodeURIComponent(cursor)}`}`);
      return { next: body.nextCursor as string, page: body.conversations as Row[], pinned: (body.pinnedRows ?? []) as Row[] };
    };
    const texts = (rows: Row[]) => [...new Set(rows.map((r) => r.lastPreview))];
    for (const limit of [10, 20]) {
      const first = await read(limit);
      expect(texts(first.page)).toEqual([said]);
      expect(first.pinned.slice(0, 2).map((r) => [r.id, r.lastPreview])).toEqual([[1050, short], [1001, said]]);
      expect(texts(first.pinned.slice(2))).toEqual([short]);
      const later = await read(60, first.next);
      expect(later.page.filter((r) => r.lastPreview !== short).map((r) => r.id)).toEqual([1059]); // it stands under no project
      expect(await read(limit)).toEqual(first);
    }
    // Something new in a chat that still stands beside the page: told once, and not in other words at the next look.
    Object.assign(topics[30], { lastActivity: new Date(Date.UTC(2030, 0, 1) - 14.5 * 60_000).toISOString(), lastPreview: `New: ${said}` });
    const news = await read(10);
    expect(news.pinned.find((r) => r.id === 1030)).toMatchObject({ hasUnread: true, lastActivity: topics[30].lastActivity, lastPreview: 'New: The paint on the gate is dry now and the second coat c…' });
    for (let i = 0; i < 2; i++) expect(await read(10)).toEqual(news);
    topics[40].lastActivity = new Date(Date.UTC(2030, 0, 2)).toISOString();
    expect((await read(10)).page[0]).toMatchObject({ id: 1040, lastPreview: said });
    const get = e.pairing.devices.get.bind(e.pairing.devices);
    let spy: { mockRestore(): void } | undefined;
    signedIn = () => { spy = vi.spyOn(e.pairing.devices, 'get').mockImplementation((id) => ({ ...get(id)!, client: 'browser' })); };
    const browser = async (cursor = '') => { try { return await read(cursor ? 60 : 10, cursor); } finally { spy?.mockRestore(); } };
    const first = await browser();
    expect(texts([...first.pinned, ...(await browser(first.next)).page])).toEqual([said, `New: ${said}`]);
  });

  it('right after a start 206 of them say whether something is unread and none is counted; one not known yet comes with the next read', async () => {
    const topics = Array.from({ length: 217 }, (_, i) => ({ topicId: 1000 + i, topicName: 'Trail', lastActivity: new Date(Date.UTC(2030, 0, 1) - i * 60_000).toISOString() }));
    const counted: number[] = [];
    let known = false;
    const e = await setup({ topics, work: {
      unread: { enabled: () => true, resolveReader: () => ({ key: 'owner' }), touchBaseline: () => undefined, readUpTo: () => null,
        rowFields: (_reader: unknown, row: { id: number }) => { counted.push(row.id); return { hasUnread: true, unreadCount: 2, readUpTo: null }; },
        rowMark: (_reader: unknown, id: number) => id === 1100 && !known ? 'later' : { hasUnread: id % 2 === 0, readUpTo: null } } as never,
      creationHierarchySource: () => ({ version: 'first', complete: true, parents: new Map(), confirmedProjects: new Set(topics.map((t) => `telegram:${t.topicId}`)), cardEvidence: [], resolveRef: (raw) => raw }) } });
    let left: unknown;
    const beside = async () => {
      const { body } = await signed(e, 'GET', '/mobile/conversations?limit=10');
      left = body.projectRowsLeft;
      return body.pinnedRows as Array<{ id: number; hasUnread?: boolean; unreadCount?: number }>;
    };
    const first = await beside();
    expect(left).toEqual({ 'telegram:1100': 1 });
    expect(first).toHaveLength(206);
    expect(first.some((r) => r.id === 1100)).toBe(false);
    expect(first.every((r) => r.hasUnread === (r.id % 2 === 0) && r.unreadCount === undefined)).toBe(true);
    expect(counted.filter((id) => id > 1010)).toEqual([]); // the page, and the one look whether anything follows it
    known = true;
    expect((await beside()).find((r) => r.id === 1100)).toMatchObject({ hasUnread: true });
    expect(left).toBeUndefined();
  });

  it('lists a chat once, at the newest date any machine gave, on every page', async () => {
    const peer = express();
    const at = (n: number) => new Date(Date.UTC(2030, 0, n)).toISOString();
    const theirs = [{ id: 601, lastActivity: at(9) }, { id: 602, lastActivity: null }]
      .map(r => ({ ...r, platform: 'telegram', title: 'Trail', lastPreview: r.lastActivity ? 'Done.' : null }));
    let up = true;
    peer.get('/mobile/conversations', (req, res) => {
      if (!up) { req.socket.destroy(); return; }
      const after = req.query.cursor ? theirs.slice(1) : theirs;
      res.json({ conversations: after, nextCursor: null, listCoverageComplete: true, ownerProjectionVersion: 1 });
    });
    const server = await listen(peer);
    try {
      const e = await setup({ peerUrls: [urlOf(server)], topics: [{ topicId: 601, topicName: 'Trail', lastActivity: null },
        { topicId: 602, topicName: 'Trail', lastActivity: at(5) }, { topicId: 603, topicName: 'Trail', lastActivity: at(7) }] });
      const read = async (limit = 2) => {
        const seen: string[] = [];
        for (let cursor: string | null = null, pages = 0; pages < 6; pages++) {
          const r = await signed(e, 'GET', `/mobile/conversations?scope=pool&limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
          expect(r.status).toBe(200);
          seen.push(...r.body.conversations.map((x: { id: number; lastActivity: string | null; machine: string }) => `${x.id} ${x.lastActivity} ${x.machine}`));
          cursor = r.body.nextCursor;
          if (!cursor) break;
        }
        return seen;
      };
      const once = [`601 ${at(9)} m_peer0`, `603 ${at(7)} m1`, `602 ${at(5)} m1`];
      expect(await read()).toEqual(once); // the first reading of all, page by page
      expect(await read(1)).toEqual(once);
      up = false; // the other machine is away: its last known row stands in
      expect(await read(3)).toEqual(once);
    } finally { server.close(); }
  });

  /** A copy folder that holds one list page of m_peer0, taken at `at`. */
  const copiesOf = (list: unknown, at: number, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgaps-copies-'))) => {
    dirs.push(dir);
    const copies = new ConversationPageCopies(dir, undefined, () => at);
    if (list) copies.put('m_peer0', 'list', list);
    return copies;
  };

  it.each([
    ['refuses the list', (res: express.Response) => { res.sendStatus(401); }, []],
    ['holds no chat any more', (res: express.Response) => { res.json({ ownerProjectionVersion: 1, conversations: [], nextCursor: null, listCoverageComplete: true }); }, []],
    ['could not read all of its own list', (res: express.Response) => { res.json({ ownerProjectionVersion: 1, conversations: [], nextCursor: null, listCoverageComplete: false }); }, [78]],
  ] as const)('a machine that %s and then falls silent: after a restart its old list is gone unless nothing was said about it', async (_name, answer, left) => {
    let silent = false;
    const peer = express();
    peer.get('/mobile/conversations', (_req, res) => { if (silent) res.sendStatus(500); else answer(res); });
    const server = await listen(peer);
    try {
      const at = Date.parse('2031-01-01T00:10:00.000Z'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgaps-copies-'));
      const copies = copiesOf({ rows: [{ id: 78, platform: 'telegram', title: 'Garden', lastActivity: '2031-01-01T00:03:00.000Z', lastPreview: null, machine: 'm_peer0' }], more: false }, at, dir);
      const before = await setup({ topics: [], peerUrls: [urlOf(server)], work: { chatCopies: copies } });
      await signed(before, 'GET', '/mobile/conversations?scope=pool');
      silent = true;
      const again = await setup({ topics: [], peerUrls: [urlOf(server)], work: { chatCopies: copiesOf(null, at, dir) } });
      const { body } = await signed(again, 'GET', '/mobile/conversations?scope=pool');
      expect(body.conversations.map((c: { id: number }) => c.id)).toEqual(left);
    } finally { server.close(); }
  });

  it.each([
    ['comes in late and nothing newer was said', '', false, 200, [78], 0],
    ['comes in late and the machine has refused or emptied it since', 'taken back', false, 200, [], 1],
    ['comes in late and the machine has left the pool', 'left', false, 200, [], 1],
    ['comes in late and the machine has left the pool, with a copy on this disk', 'left', true, 200, [], 1],
    ['never comes in and the machine has left the pool, with a copy on this disk', 'left', true, 500, [], 1],
    ['never comes in and the machine is still there, with a copy on this disk', '', true, 500, [78], 1],
  ] as const)('a list that was asked for %s', async (_name, gone, onDisk, status, left, failed) => {
    const held: Array<() => void> = [];
    const garden = { id: 78, platform: 'telegram', title: 'Garden', lastActivity: '2031-01-01T00:03:00.000Z', lastPreview: null };
    let silent = false;
    const peer = express();
    peer.get('/mobile/conversations', (_req, res) => {
      if (silent) res.sendStatus(500);
      else held.push(() => { res.status(status).json(status !== 200 ? {} : { ownerProjectionVersion: 1, conversations: [garden], nextCursor: null, listCoverageComplete: true }); });
    });
    const server = await listen(peer);
    try {
      const copies = copiesOf(onDisk ? { rows: [{ ...garden, machine: 'm_peer0' }], more: false } : null, Date.parse('2031-01-01T00:10:00.000Z'));
      const peerUrls = [urlOf(server)];
      const e = await setup({ topics: [], peerUrls, work: { chatCopies: copies } });
      const read = async () => { const { body } = await signed(e, 'GET', '/mobile/conversations?scope=pool'); return { ids: body.conversations.map((c: { id: number }) => c.id), failed: body.pool.failed.length, complete: body.listCoverageComplete }; };
      const waiting = read();
      await vi.waitFor(() => { expect(held).toHaveLength(1); });
      if (gone === 'taken back') copies.remove('m_peer0', 'list'); // what the reading ahead does with such an answer
      if (gone === 'left') peerUrls.pop();
      held[0]();
      expect(await waiting).toEqual({ ids: left, failed, complete: failed === 0 });
      silent = true;
      expect((await read()).ids).toEqual(left);
    } finally { server.close(); }
  });

  it('after a restart lists the chats of a silent machine from the copy on this disk, once each, and hides what a reader may not see', async () => {
    const dark = express();
    dark.get('/mobile/conversations', (_req, res) => res.sendStatus(500));
    const server = await listen(dark);
    try {
      const row = (id: number, title: string, minute: number) => ({ id, platform: 'telegram' as const, title, lastActivity: `2031-01-01T00:0${minute}:00.000Z`, lastPreview: null, machine: 'm_peer0' });
      const at = Date.parse('2031-01-01T00:10:00.000Z');
      const e = await setup({ peerUrls: [urlOf(server)], work: { chatCopies: copiesOf({ rows: [row(78, 'Garden', 3), row(TOPIC, 'Lifeline', 2), row(79, 'Shed', 1)], more: false }, at) } });
      const ids = async (q: string) => { const { body } = await signed(e, 'GET', `/mobile/conversations?scope=pool${q}`); return { ids: body.conversations.map((c: { id: number }) => c.id), body }; };
      const first = await ids('&waiting=1');
      expect(first.ids).toEqual([78, TOPIC, 79]);
      expect(first.body.pool.failed).toEqual([expect.objectContaining({ machineId: 'm_peer0' })]);
      expect(first.body.pool.waiting).toEqual([{ machineId: 'm_peer0', state: 'failed', rowsAt: new Date(at).toISOString() }]);
      const short = await ids('&limit=2');
      expect(short.ids).toEqual([78, TOPIC]);
      expect((await ids(`&limit=2&cursor=${encodeURIComponent(short.body.nextCursor)}`)).ids).toEqual([79]);
      const allowed = e.pairing.mayUse.bind(e.pairing);
      e.pairing.mayUse = (who, ref, op) => ref !== 'telegram:78' && allowed(who, ref, op);
      const denied = await ids('');
      expect(denied.ids).toEqual([TOPIC, 79]);
      expect(JSON.stringify(denied.body)).not.toContain('Garden');
    } finally { server.close(); }
  });

  it('keeps a native chat visible when the nonleading machine accepting a message goes silent', async () => {
    const peer = await setup({ topics: [] });
    const key = crypto.randomUUID();
    const base = { conversationKey: key, machineId: 'm1', at: '2026-01-02T00:00:00.000Z' };
    peer.svc.store.append({ ...base, kind: 'created', eventId: crypto.randomUUID(), title: 'Trail' });
    peer.svc.deps.holdsLease = () => false;
    const saved = await signed(peer, 'POST', '/mobile/chat/app/' + key, { requestId: rid(), text: 'Check the trail' });
    expect(saved.body.error).toBe('owner-unavailable');
    expect(peer.svc.store.browseMessages(key, null).messages.some(m => m.role === 'operator')).toBe(true);
    const dark = express();
    dark.get('/mobile/conversations', (_req, res) => res.sendStatus(500));
    const server = await listen(dark);
    try {
      const e = await setup({ topics: [], peerUrls: [urlOf(server)] });
      e.svc.store.append({ ...base, kind: 'created', eventId: crypto.randomUUID(), title: 'Trail' });
      e.svc.store.append({ ...base, kind: 'message', role: 'agent', eventId: crypto.randomUUID(), messageId: crypto.randomUUID(), text: 'Checked.' });
      const answer = await signed(e, 'GET', '/mobile/conversations?scope=pool');
      expect(answer.body.conversations[0].id).toBe(key);
      expect(answer.body.conversations[0].agentWorkOnly).toBeUndefined();
    } finally { server.close(); }
  });

  it('requires every peer to confirm the same agent history and never takes a peer hint by itself', async () => {
    const peer = express();
    let body: Record<string, unknown> = {};
    peer.get('/mobile/conversations', (_req, res) => res.json(body));
    const server = await listen(peer);
    try {
      const e = await setup({ peerUrls: [urlOf(server)], topics: [] });
      const key = crypto.randomUUID();
      const at = '2026-12-28T12:00:00.000Z';
      const base = { conversationKey: key, machineId: 'm1', at };
      e.svc.store.append({ ...base, kind: 'created', eventId: crypto.randomUUID(), title: 'Trail' });
      const add = (role: 'agent' | 'operator') => e.svc.store.append({ ...base, role, kind: 'message',
        eventId: crypto.randomUUID(), messageId: crypto.randomUUID(), text: 'Checking.' });
      add('agent');
      const row = { id: key, platform: 'app', title: 'Trail', lastActivity: at, agentWorkOnly: true };
      const read = async (conversations: unknown[], complete = true) => {
        body = { ownerProjectionVersion: 1, listCoverageComplete: complete, conversations, nextCursor: null };
        const result = await signed(e, 'GET', '/mobile/conversations?scope=pool');
        expect(result.status).toBe(200);
        expect(result.body.conversations[0].id).toBe(key);
        return result.body.conversations[0].agentWorkOnly;
      };
      expect(await read([row])).toBe(true);
      expect(await read([{ ...row, agentWorkOnly: false }])).toBeUndefined();
      expect(await read([])).toBeUndefined();
      expect(await read([row], false)).toBeUndefined();
      add('operator');
      expect(await read([row])).toBeUndefined();
    } finally { server.close(); }
  });

  it('counts a disabled peer only with positive proof of an empty conversation list', async () => {
    const peer = express();
    let body: Record<string, unknown> = { error: 'native-conversations-off', emptyLocalList: true };
    peer.get('/mobile/conversations', (_req, res) => res.status(503).json(body));
    const server = await listen(peer);
    try {
      const e = await setup({ peerUrls: [urlOf(server)] });
      const read = async () => (await signed(e, 'GET', '/mobile/conversations?scope=pool')).body;
      expect(await read()).toMatchObject({ listCoverageComplete: true, pool: { failed: [] } });
      body = { error: 'native-conversations-off' };
      expect(await read()).toMatchObject({ listCoverageComplete: false, pool: { failed: [{ reason: 'off' }] } });
      body = { error: 'service-unavailable', emptyLocalList: true };
      expect(await read()).toMatchObject({ listCoverageComplete: false, pool: { failed: [{ reason: 'http-503' }] } });
    } finally { server.close(); }
  });

  it('browse with scope=pool merges by eventId; a peer-only row reads "unknown", never the peer\'s verdict', async () => {
    const e0 = await setup();
    const key = (await signed(e0, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    const sent = await signed(e0, 'POST', `/mobile/chat/app/${key}`, { text: 'local message', requestId: rid() });
    expect(sent.status).toBe(200);
    const peer = express();
    peer.get('/mobile/chat/app/:key/messages', (_req, res) => {
      res.json({ messages: [
        { eventId: sent.body.eventId, messageId: sent.body.messageId, role: 'operator', text: 'tampered copy', at: '2000-01-01T00:00:00.000Z', machineId: 'mx', deliveryState: 'delivered', originVerified: 'verified' },
        { eventId: 'agent-ev-1', messageId: 'agent-msg-1', role: 'agent', text: 'reply written on the laptop', at: '2099-01-01T00:00:00.000Z', machineId: 'm_peer0', deliveryState: 'delivered', originVerified: 'verified' },
      ], nextBefore: null });
    });
    const server = await listen(peer);
    try {
      // A second router over the same store, with the peer list pointing at the stub (the peer
      // URL is only known once the stub listens).
      const e = e0;
      const app2 = express();
      app2.use(express.json());
      app2.use((req, _res, next) => { (req as unknown as { instarPrincipal: unknown }).instarPrincipal = { kind: 'token' }; next(); });
      app2.use(createMobileConversationRouter({
        config: { authToken: 'tok-1' } as never, pairing: e.pairing, service: e.svc, machineId: () => 'm1',
        pool: { config: { authToken: 'tok-1' }, resolvePeerUrls: () => [{ machineId: 'm_peer0', url: urlOf(server), kind: 'lan' }, { machineId: 'm_dark', url: 'http://127.0.0.1:1', kind: 'lan' }] } as never,
      }));
      const r = await request(app2).get(`/mobile/chat/app/${key}/messages?scope=pool`);
      expect(r.status).toBe(200);
      const msgs = r.body.messages as Array<{ text: string; originVerified: string; machine: string }>;
      expect(msgs.map((m) => [m.machine, m.text, m.originVerified])).toEqual([
        ['m1', 'local message', 'verified'],
        ['m_peer0', 'reply written on the laptop', 'unknown'],
      ]);
      expect(r.body.pool.failed.map((f: { machineId: string }) => f.machineId)).toEqual(['m_dark']);
      // Without scope the read is unchanged (this machine only, no pool block).
      const plain = await request(app2).get(`/mobile/chat/app/${key}/messages`);
      expect(plain.body.messages).toHaveLength(1);
      expect(plain.body.pool).toBeUndefined();
    } finally { server.close(); }
  });
});

describe('signed Telegram older history', () => {
  it('keeps recovered App rows on the safe side of a truncated peer page', async () => {
    let cutoff = 0;
    const e = await setup({
      peerUrls: ['https://signed-peer.example.invalid'],
      meshSignedRead: async (_machine, command) => {
        if (command.type !== 'topic-history-pull') throw new Error('unexpected peer read');
        const page = command.before === undefined;
        return { ok: true, status: 200, result: { ok: true, shape: 'pool',
          messages: [{ messageId: page ? 43 : 42, fromUser: true, text: page ? 'Peer cutoff' : 'Peer older',
            timestamp: new Date(page ? cutoff : cutoff - 2).toISOString() }],
          ...(page ? { truncated: true, oldest: { before: cutoff, beforeMessageId: 43 } } : {}) } };
      },
    });
    expect((await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'Recovered App message', requestId: rid() })).status).toBe(200);
    const [stored] = e.svc.store.browseMessages(`telegram:${TOPIC}`, null).messages;
    cutoff = Date.parse(stored.at) + 1;
    e.tgRows.length = 0;
    const route = `/telegram/topics/${TOPIC}/messages?scope=pool`;
    const first = await signed(e, 'GET', route);
    expect(first.status).toBe(200);
    expect(first.body.pool.truncated).toHaveLength(1);
    expect(first.body.messages.map((m: { text: string }) => m.text)).toEqual(['Peer cutoff']);
    const next = await signed(e, 'GET', `${route}&before=${cutoff}&beforeMessageId=43`);
    expect(next.status).toBe(200);
    expect(next.body.messages.map((m: { text: string }) => m.text))
      .toEqual(['Peer older', 'Recovered App message']);
  });

  it('keeps recovered App messages strictly before the requested time', async () => {
    const e = await setup();
    const route = `/telegram/topics/${TOPIC}/messages`;
    const send = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'Recovered App message', requestId: rid() });
    expect(send.status).toBe(200);
    const [stored] = e.svc.store.browseMessages(`telegram:${TOPIC}`, null).messages;
    const before = Date.parse(stored.at);
    e.tgRows.length = 0;
    e.tgRows.push({ messageId: 42, topicId: TOPIC, text: 'Older Telegram message',
      fromUser: true, timestamp: new Date(before - 1).toISOString() });
    for (const scope of ['', '&scope=pool']) {
      const current = await signed(e, 'GET', `${route}?limit=20${scope}`);
      expect(current.status).toBe(200);
      expect(current.body.messages.map((m: { text: string }) => m.text))
        .toEqual(['Older Telegram message', 'Recovered App message']);
      const older = await signed(e, 'GET', `${route}?before=${before}&beforeMessageId=43${scope}`);
      expect(older.status).toBe(200);
      expect(older.body.messages.map((m: { text: string }) => m.text)).toEqual(['Older Telegram message']);
      const recoveredOlder = await signed(e, 'GET', `${route}?before=${before + 1}${scope}`);
      expect(recoveredOlder.status).toBe(200);
      expect(recoveredOlder.body.messages.map((m: { text: string }) => m.text))
        .toEqual(['Older Telegram message', 'Recovered App message']);
    }
  });
});

describe('gap 3 — the Telegram send route removes tokens and signals credentials (native on)', () => {
  it('delivers an invite or desktop code with the token removed, reads "redacted", and keeps the token off disk', async () => {
    const e = await setup();
    const token = `tlinv1:${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(12).toString('base64url')}`;
    const r = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: `pair with ${token} please`, requestId: rid() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, outcome: 'delivered', redacted: true, removed: ['pairing-invite'] });
    expect(e.ingested).toEqual(['pair with [pairing invite removed] please']);
    expect(e.mirrors[0]).toContain('[pairing invite removed]');
    const hist = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(hist.body.messages[0]).toMatchObject({ text: 'pair with [pairing invite removed] please', originVerified: 'redacted' });
    const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? files(path.join(d, x.name)) : [path.join(d, x.name)]));
    for (const f of files(e.dir)) expect(fs.readFileSync(f).includes(Buffer.from(token)), f).toBe(false);
    const d = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: '/desktop abc 123456', requestId: rid() });
    expect(d.body).toMatchObject({ ok: true, redacted: true, removed: ['desktop-code'] });
    expect(e.ingested[1]).toBe('[desktop code removed]');
  });

  it('delivers credential-shaped text unchanged with a signal, and the mirror hides it', async () => {
    const e = await setup();
    const secret = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH';
    const r = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: `my key is ${secret}`, requestId: rid() });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, outcome: 'delivered', credentialShaped: true });
    expect(r.body.redacted).toBeUndefined();
    expect(e.ingested).toEqual([`my key is ${secret}`]);
    expect(e.mirrors[0]).toContain('[credential hidden]');
    expect(e.mirrors[0]).not.toContain(secret);
    const hist = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(hist.body.messages[0].originVerified).toBe('verified');
  });

  it('with native conversations off the route still refuses, exactly as before', async () => {
    const e = await setup({ nativeOff: true });
    expect((await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'tlinv1:abcDEF123.ghiJKL456', requestId: rid() })).body.error).toBe('not-from-the-app');
    expect((await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'my key is sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH', requestId: rid() })).body.error).toBe('credential-refused');
    expect(e.ingested).toEqual([]);
  });
});

describe('gap 5 — history says how the signing phone was approved', () => {
  it('a Telegram-approved phone reads telegram-dm; a dashboard-approved phone reads dashboard-pin', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'from the first phone', requestId: rid() });

    const dev2 = makeDevice();
    const c = e.pairing.devices.createPending({ deviceName: 'iPad', label: null, publicKey: dev2.publicKey, host: HOST });
    if (!c.ok) throw new Error('setup');
    const approvedAt = new Date(Date.now() - 1000).toISOString();
    const active = e.pairing.devices.applyConfirm(c.device.id, { ok: true, approvedVia: 'dashboard-pin', approvedAt })!;
    e.keyLedger.recordActivation(active, 'dashboard-pin', approvedAt);
    const e2 = { app: e.app, dev: dev2, deviceId: c.device.id };
    expect((await signed(e2, 'POST', `/mobile/chat/app/${key}`, { text: 'from the dashboard-approved phone', requestId: rid() })).status).toBe(200);

    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    const by = Object.fromEntries(hist.body.messages.map((m: { text: string; originVerified: string; originApprovedVia?: string }) => [m.text, [m.originVerified, m.originApprovedVia]]));
    expect(by).toEqual({
      'from the first phone': ['verified', 'telegram-dm'],
      'from the dashboard-approved phone': ['verified', 'dashboard-pin'],
    });
    const sync = await signed(e, 'GET', `/mobile/chat/app/${key}/events`);
    const vias = sync.body.events.filter((x: { kind: string }) => x.kind === 'message').map((x: { originApprovedVia?: string }) => x.originApprovedVia);
    expect(vias.sort()).toEqual(['dashboard-pin', 'telegram-dm']);

    // A Telegram send from the app carries it on the device's history read too.
    await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'into Telegram', requestId: rid() });
    const tg = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(tg.body.messages[0]).toMatchObject({ originVerified: 'verified', originApprovedVia: 'telegram-dm' });
  });

  it('a record that does not check out carries no approval method', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'Transfer the files on Monday', requestId: rid() });
    const dir = path.join(e.dir, 'app-conversations');
    const file = fs.readdirSync(dir).map((n) => path.join(dir, n)).find((f) => f.endsWith('.jsonl') && fs.readFileSync(f, 'utf8').includes('Transfer the files'))!;
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('Transfer the files on Monday', 'Delete the files on Monday'));
    e.svc.store.rebuildIndex();
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages[0].originVerified).toBe('failed');
    expect(hist.body.messages[0].originApprovedVia).toBeUndefined();
  });
});

describe('review follow-ups — peer rows are re-validated, and pool browse covers unreplicated conversations', () => {
  /** A router over an env's store whose pool points at the given peers, read with the Bearer principal. */
  function poolApp(e: Env, peers: Array<{ machineId: string; url: string }>) {
    const app2 = express();
    app2.use(express.json());
    app2.use((req, _res, next) => { (req as unknown as { instarPrincipal: unknown }).instarPrincipal = { kind: 'token' }; next(); });
    app2.use(createMobileConversationRouter({
      config: { authToken: 'tok-1' } as never, pairing: e.pairing, service: e.svc, machineId: () => 'm1',
      pool: { config: { authToken: 'tok-1' }, resolvePeerUrls: () => peers.map((p) => ({ ...p, kind: 'lan' })) } as never,
    }));
    return app2;
  }

  it('a peer row\'s odd lastActivity ("0") is dropped, so it cannot become a cursor that ends paging early', async () => {
    const e = await setup({ topics: [] });
    const keys: string[] = [];
    for (let i = 0; i < 4; i++) keys.push((await signed(e, 'POST', '/mobile/conversations', { title: `App ${i}`, requestId: rid() })).body.conversationKey);
    const peer = express();
    peer.get('/mobile/conversations', (_req, res) => {
      res.json({ conversations: [
        { id: crypto.randomUUID(), platform: 'app', title: 'offset', lastActivity: '2035-01-01T02:00:00+02:00', lastPreview: null },
        { id: crypto.randomUUID(), platform: 'app', title: 'odd', lastActivity: '0', lastPreview: null },
        { id: crypto.randomUUID(), platform: 'app', title: 'loose date', lastActivity: 'Mon, 01 Jan 2035 00:00:00 GMT', lastPreview: null },
      ], nextCursor: null });
    });
    const server = await listen(peer);
    try {
      const app2 = poolApp(e, [{ machineId: 'm_peer0', url: urlOf(server) }]);
      const seen: Array<{ id: string; title: string; lastActivity: string | null }> = [];
      let cursor: string | null = null;
      do {
        const r = await request(app2).get(`/mobile/conversations?scope=pool&limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
        seen.push(...r.body.conversations);
        cursor = r.body.nextCursor;
        if (cursor) expect(cursor).toMatch(/^\d{4}-\d{2}-\d{2}T[^|]*Z\|/);
      } while (cursor);
      expect(seen.map((x) => x.title)).not.toContain('odd');
      expect(seen.map((x) => x.title)).not.toContain('loose date');
      expect(seen.find((x) => x.title === 'offset')!.lastActivity).toBe('2035-01-01T00:00:00.000Z');
      for (const k of keys) expect(seen.map((x) => x.id)).toContain(k); // every local conversation reached
    } finally { server.close(); }
  });

  it('a peer-only browse row carries no peer attachment data and a strict ISO time', async () => {
    const e = await setup();
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;
    const peer = express();
    peer.get('/mobile/chat/app/:key/messages', (_req, res) => {
      res.json({ messages: [
        { eventId: 'agent-ev-1', messageId: 'agent-msg-1', role: 'agent', text: 'here is the file', at: '2099-01-01T01:00:00+01:00', machineId: 'm_peer0', deliveryState: 'delivered',
          attachments: [{ attachmentId: '../../etc/passwd', sha256: 'x', size: -1, filename: '<script>', url: 'http://evil.example/' }, { junk: true }] },
        { eventId: 'agent-ev-2', messageId: 'agent-msg-2', role: 'agent', text: 'bad time', at: '0', machineId: 'm_peer0', deliveryState: 'delivered' },
        { eventId: 'agent-ev-3', messageId: 'agent-msg-3', role: 'agent', text: 'odd state', at: '2099-01-02T00:00:00.000Z', machineId: 'm_peer0', deliveryState: '<b>' },
      ], nextBefore: null });
    });
    const server = await listen(peer);
    try {
      const r = await request(poolApp(e, [{ machineId: 'm_peer0', url: urlOf(server) }])).get(`/mobile/chat/app/${key}/messages?scope=pool`);
      expect(r.status).toBe(200);
      const byText = Object.fromEntries(r.body.messages.map((m: Record<string, unknown>) => [m.text, m]));
      expect(byText['bad time']).toBeUndefined();
      expect(byText['here is the file'].at).toBe('2099-01-01T00:00:00.000Z');
      expect(byText['here is the file'].attachments).toBeUndefined();
      expect(byText['here is the file'].filesOnOtherMachine).toBe(2);
      expect(JSON.stringify(r.body)).not.toContain('passwd');
      expect(byText['odd state'].deliveryState).toBe('unknown');
    } finally { server.close(); }
  });

  it('pool browse reads a conversation this machine has not seen yet from the peers; a deleted one stays 404', async () => {
    const e = await setup();
    const unseen = crypto.randomUUID();
    const peer = express();
    peer.get('/mobile/chat/app/:key/messages', (req, res) => {
      if (req.params.key !== unseen) { res.status(404).json({ error: 'unknown-conversation' }); return; }
      res.json({ messages: [{ eventId: 'ev-x', messageId: 'msg-x', role: 'operator', text: 'made on the laptop', at: '2030-01-01T00:00:00.000Z', machineId: 'm_peer0', deliveryState: 'delivered' }], nextBefore: null });
    });
    const server = await listen(peer);
    try {
      const app2 = poolApp(e, [{ machineId: 'm_peer0', url: urlOf(server) }]);
      const r = await request(app2).get(`/mobile/chat/app/${unseen}/messages?scope=pool`);
      expect(r.status).toBe(200);
      expect(r.body.messages).toEqual([expect.objectContaining({ text: 'made on the laptop', originVerified: 'unknown', machine: 'm_peer0' })]);
      // Without scope=pool it is still unknown here.
      expect((await request(app2).get(`/mobile/chat/app/${unseen}/messages`)).status).toBe(404);
      // Nobody has it: 404.
      expect((await request(app2).get(`/mobile/chat/app/${crypto.randomUUID()}/messages?scope=pool`)).status).toBe(404);
      // A machine did not answer: not a 404, the gap is named.
      const dark = poolApp(e, [{ machineId: 'm_dark', url: 'http://127.0.0.1:1' }]);
      const d = await request(dark).get(`/mobile/chat/app/${crypto.randomUUID()}/messages?scope=pool`);
      expect(d.status).toBe(200);
      expect(d.body.pool.failed.map((f: { machineId: string }) => f.machineId)).toEqual(['m_dark']);
      // A conversation this machine knows is deleted stays 404 even in a pool read.
      const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Gone', requestId: rid() })).body.conversationKey as string;
      expect((await signed(e, 'DELETE', `/mobile/conversations/${key}`, { requestId: rid() })).status).toBe(200);
      expect((await request(app2).get(`/mobile/chat/app/${key}/messages?scope=pool`)).status).toBe(404);
      // A key that is not an app conversation key is never forwarded.
      expect((await request(app2).get('/mobile/chat/app/..%2F..%2Fhealth/messages?scope=pool')).status).toBe(404);
    } finally { server.close(); }
  });

  it('the Telegram route: a key with a zero-width space is flagged and the mirror shows none of it; a later-line desktop code is removed', async () => {
    const e = await setup();
    const key = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH';
    const split = `${key.slice(0, 20)}\u200B${key.slice(20)}`;
    const r = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: `use ${split} for now`, requestId: rid() });
    expect(r.body).toMatchObject({ ok: true, credentialShaped: true });
    expect(e.mirrors[0]).toBe('📱 Justin (from the app): [credential hidden]');
    const d = await signed(e, 'POST', `/mobile/chat/${TOPIC}`, { text: 'approve this one\n/desktop\u00A0abc 123456', requestId: rid() });
    expect(d.body).toMatchObject({ ok: true, redacted: true, removed: ['desktop-code'] });
    expect(e.ingested[1]).toBe('approve this one\n[desktop code removed]');
  });
});


function appendBrowseFile(e: Env, conversationKey: string, i: number, sha256 = 'b'.repeat(64), size = 123): string {
  const messageId = 'attachment-message-' + i;
  const attachmentId = attachmentIdFor(messageId, 0);
  e.svc.store.append({
    kind: 'media-message', eventId: 'attachment-event-' + i, conversationKey, messageId,
    role: 'operator', text: 'private caption', at: new Date(Date.UTC(2026, 10, 23, 5, 0, i)).toISOString(), machineId: 'm1',
    attachments: [{
      attachmentId, index: 0, sha256, size,
      kind: 'photo', declaredKind: 'photo', mediaType: 'image/jpeg', declaredType: 'image/jpeg', filename: 'photo.jpg',
    }],
  });
  return attachmentId;
}

describe('attachment browse signed route', () => {
  it('is dark by default and respects existing media-off and bearer boundaries', async () => {
    const dark = await setup();
    const darkKey = (await signed(dark, 'POST', '/mobile/conversations', { title: 'Dark', requestId: rid() })).body.conversationKey;
    const url = (key: string) => '/mobile/chat/app/' + key + '/attachments?kind=photo';
    expect((await signed(dark, 'GET', url(darkKey))).body.error).toBe('attachment-browse-off');

    const off = await setup({ attachmentBrowse: true, mediaOff: true });
    const offKey = (await signed(off, 'POST', '/mobile/conversations', { title: 'Files off', requestId: rid() })).body.conversationKey;
    expect((await signed(off, 'GET', url(offKey))).body.error).toBe('media-off');
    expect((await bearer(off, url(offKey))).body.error).toBe('owner-device-required');
  });

  it('serves exact local metadata and binds continuation to the signed scope', async () => {
    const e = await setup({ attachmentBrowse: true });
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Photos', requestId: rid() })).body.conversationKey;
    for (let i = 0; i < 16; i++) appendBrowseFile(e, key, i);
    const route = '/mobile/chat/app/' + key + '/attachments';
    const first = await signed(e, 'GET', route + '?kind=photo');
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('private, no-store');
    expect(first.body).toMatchObject({ v: 1, scope: 'local', kind: 'photo', coverage: 'local' });
    expect(first.body.rows).toHaveLength(15);
    expect(first.body.rows[0]).toMatchObject({ eventId: 'attachment-event-15', attachments: [{ kind: 'photo', filename: 'photo.jpg' }] });
    expect(JSON.stringify(first.body)).not.toMatch(/private caption|sha256|declaredType/);
    const tail = '&cursor=' + first.body.nextCursor;
    expect((await signed(e, 'GET', route + '?kind=file' + tail)).body.error).toBe('invalid-cursor');
    const older = await signed(e, 'GET', route + '?kind=photo' + tail);
    expect(older.body).toMatchObject({ rows: [{ eventId: 'attachment-event-0' }], nextCursor: null });
    const browser = makeDevice();
    const pending = e.pairing.devices.createPendingBrowser({
      browserPublicKey: browser.publicKey, host: HOST, deviceName: 'Browser', enrollmentId: rid(),
      session: 'browser-approval', maxBrowsers: 10, maxSetupsPerHour: 6,
    });
    if (!pending.ok) throw new Error('test browser setup refused');
    const approvedAt = new Date().toISOString();
    expect(e.pairing.devices.setActivating(pending.device.id, {
      approvedVia: 'dashboard-pin', at: approvedAt, effects: [],
    }, { ownRequest: true })).toBe(true);
    e.keyLedger.recordActivation(pending.device, 'dashboard-pin', approvedAt);
    expect(e.pairing.devices.activateBrowser(pending.device.id)?.status).toBe('active');
    const browserEnv = { app: e.app, dev: browser, deviceId: pending.device.id };
    expect((await signed(browserEnv, 'GET', route + '?kind=photo')).status).toBe(200);
    expect((await signed(browserEnv, 'GET', route + '?kind=photo' + tail)).body.error).toBe('invalid-cursor');
    for (const query of ['kind=PHOTO', 'kind=photo&kind=voice', 'kind%5B%5D=photo', 'kind=photo&scope=pool']) {
      expect((await signed(e, 'GET', route + '?' + query)).body.error).toBe('invalid-attachment-query');
    }
  });

  it('withholds private results when the signed owner is revoked during a read', async () => {
    const e = await setup({ attachmentBrowse: true });
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Photos', requestId: rid() })).body.conversationKey;
    appendBrowseFile(e, key, 0);
    const original = e.svc.store.readExactAttachmentEvent.bind(e.svc.store);
    const reader = vi.spyOn(e.svc.store, 'readExactAttachmentEvent').mockImplementationOnce(async (...args) => {
      const event = await original(...args);
      e.pairing.devices.revoke(e.deviceId, new Date().toISOString());
      return event;
    });
    try {
      const response = await signed(e, 'GET', '/mobile/chat/app/' + key + '/attachments?kind=photo');
      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: 'owner-device-required' });
      expect(reader).toHaveBeenCalledTimes(1);
    } finally {
      reader.mockRestore();
    }
  });

  it('returns retryable index pending without starting a scan or repairing the index', async () => {
    const e = await setup({ attachmentBrowse: true });
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Photos', requestId: rid() })).body.conversationKey;
    appendBrowseFile(e, key, 0);
    const name = crypto.createHash('sha256').update('app:' + key).digest('hex') + '.jsonl';
    fs.appendFileSync(path.join(e.dir, 'app-conversations', name), 'unindexed committed frame\n');
    const scan = vi.spyOn(e.svc.store, 'attachmentIndexWindow');
    const repair = vi.spyOn(e.svc.store, 'catchUp');
    try {
      const url = '/mobile/chat/app/' + key + '/attachments?kind=photo';
      const pending = await signed(e, 'GET', url);
      expect(pending.status).toBe(503);
      expect(pending.body).toEqual({ error: 'attachment-index-pending' });
      expect(scan).not.toHaveBeenCalled();
      expect(repair).not.toHaveBeenCalled();
      await e.svc.store.reconcileAttachmentIndexBatch(new AbortController().signal);
      expect(repair).not.toHaveBeenCalled();
      const recovered = await signed(e, 'GET', url);
      expect(recovered.status).toBe(200);
      expect(recovered.body.coverage).toBe('incomplete');
      expect(scan).toHaveBeenCalledTimes(1);
    } finally {
      scan.mockRestore();
      repair.mockRestore();
    }
  });

  it('withholds an assembled page if an earlier match is purged during a later read', async () => {
    const e = await setup({ attachmentBrowse: true });
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Photos', requestId: rid() })).body.conversationKey;
    appendBrowseFile(e, key, 0);
    const firstMatch = appendBrowseFile(e, key, 1);
    const original = e.svc.store.readExactAttachmentEvent.bind(e.svc.store);
    let reads = 0;
    const reader = vi.spyOn(e.svc.store, 'readExactAttachmentEvent').mockImplementation(async (...args) => {
      const event = await original(...args);
      if (++reads === 2) e.svc.store.append({
        kind: 'purge', conversationKey: 'app:' + key, eventId: 'held-page-purge',
        at: new Date().toISOString(), machineId: 'local', attachmentIds: [firstMatch],
      });
      return event;
    });
    try {
      const page = await signed(e, 'GET', '/mobile/chat/app/' + key + '/attachments?kind=photo');
      expect(page.status).toBe(503);
      expect(page.body).toEqual({ error: 'attachment-page-changed' });
      expect(reads).toBeGreaterThanOrEqual(2);
    } finally {
      reader.mockRestore();
    }
  });

  it('keeps a timed-out device slot through a late descriptor close', async () => {
    const e = await setup({ attachmentBrowse: true });
    const key = (await signed(e, 'POST', '/mobile/conversations', { title: 'Photos', requestId: rid() })).body.conversationKey;
    appendBrowseFile(e, key, 0);
    const url = '/mobile/chat/app/' + key + '/attachments?kind=photo';
    const filename = crypto.createHash('sha256').update('app:' + key).digest('hex') + '.jsonl';
    const exactPath = path.join(e.dir, 'app-conversations', filename);
    let entered!: () => void;
    let release!: () => void;
    let closed!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const lateClosed = new Promise<void>(resolve => { closed = resolve; });
    const original = fs.promises.open.bind(fs.promises);
    let holdFirstOpen = true;
    let closeCount = 0;
    const opener = vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
      if (String(args[0]) !== exactPath || !holdFirstOpen) return original(...args);
      holdFirstOpen = false;
      entered();
      await blocked;
      const handle = await original(...args);
      const close = handle.close.bind(handle);
      vi.spyOn(handle, 'close').mockImplementation(async () => {
        await close();
        closeCount++;
        closed();
      });
      return handle;
    });
    try {
      const held = signed(e, 'GET', url).then(response => response);
      await started;
      expect((await signed(e, 'GET', url)).body.error).toBe('attachment-browse-busy');
      expect((await held).body.error).toBe('attachment-browse-unavailable');
      expect((await signed(e, 'GET', url)).body.error).toBe('attachment-browse-busy');
      release();
      await lateClosed;
      expect(closeCount).toBe(1);
      expect((await signed(e, 'GET', url)).status).toBe(200);
    } finally {
      release();
      opener.mockRestore();
    }
  });
});


async function contentFixture(beforeRoutes?: express.RequestHandler) {
  const e = await setup({ attachmentBrowse: true, beforeRoutes });
  const created = await signed(e, 'POST', '/mobile/conversations', { title: 'Photos', requestId: rid() });
  const key = created.body.conversationKey as string;
  const bytes = Buffer.from('local attachment bytes\n', 'utf8');
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const first = appendBrowseFile(e, key, 0, sha, bytes.length);
  const second = appendBrowseFile(e, key, 1, sha, bytes.length);
  const temp = path.join(e.dir, 'fixture-blob');
  fs.writeFileSync(temp, bytes);
  expect(e.svc.media.publishPulled(temp, sha)).toBe(true);
  const contentFor = async (owner: Pick<Env, 'app' | 'dev' | 'deviceId'>) => {
    const page = await signed(owner, 'GET', '/mobile/chat/app/' + key + '/attachments?kind=photo');
    expect(page.status).toBe(200);
    const tokens = new Map<string, string>();
    for (const row of page.body.rows) {
      for (const item of row.attachments) tokens.set(item.attachmentId, item.openToken);
    }
    return (id: string) => '/mobile/chat/app/' + key + '/attachments/' + id + '/content?'
      + new URLSearchParams({ replicaBinding: page.body.replicaBinding, openToken: tokens.get(id)! });
  };
  const content = await contentFor(e);
  return { e, key, bytes, sha, first, second, content, contentFor };
}

describe('exact attachment content signed route', () => {
  it('withholds a previously listed attachment when a durable purge is waiting to be indexed', async () => {
    const { e, key, first, content, bytes } = await contentFixture();
    const name = crypto.createHash('sha256').update('app:' + key).digest('hex') + '.jsonl';
    const purge = JSON.stringify({
      kind: 'purge', eventId: 'pending-exact-purge', conversationKey: key, machineId: 'm1',
      at: new Date().toISOString(), attachmentIds: [first], ingestSeq: 4,
    }) + '\n';
    const verify = e.svc.media.openExactLocalAttachment.bind(e.svc.media);
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment').mockImplementationOnce(async (...args) => {
      const descriptor = await verify(...args);
      fs.appendFileSync(path.join(e.dir, 'app-conversations', name), purge);
      return descriptor;
    });
    try {
      const route = content(first);
      const late = await signed(e, 'GET', route).set('Range', `bytes=${bytes.length}-`);
      expect(late.status).toBe(503);
      expect(late.body.error).toBe('attachment-open-retry');
      expect(late.header['content-range']).toBeUndefined();
      expect((await signed(e, 'GET', route)).body.error).toBe('attachment-open-retry');
      expect(open).toHaveBeenCalledTimes(1);
      await e.svc.store.reconcileAttachmentIndexBatch(new AbortController().signal);
      expect((await signed(e, 'GET', route)).body.error).toBe('attachment-unavailable');
    } finally {
      open.mockRestore();
    }
  });

  it('rejects a missing replica binding and a valid token for a different occurrence before opening bytes', async () => {
    const { e, first, second, content } = await contentFixture();
    const url = content(first);
    const raw = url.split('?')[0];
    const otherOccurrence = content(second).replace('/' + second + '/content', '/' + first + '/content');
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment');
    try {
      expect((await signed(e, 'GET', raw)).body.error).toBe('attachment-replica-changed');
      expect((await signed(e, 'GET', otherOccurrence)).body.error).toBe('attachment-unavailable');
      expect(open).not.toHaveBeenCalled();
    } finally {
      open.mockRestore();
    }
  });

  it('serves the exact verified bytes and a signed single range, without broadening history timeout', async () => {
    const { e, content, first, bytes } = await contentFixture();
    const route = content(first);
    const response = await signed(e, 'GET', route);
    expect(response.status).toBe(200);
    expect(response.headers).toMatchObject({
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes',
      'content-length': String(bytes.length),
    });
    expect(response.body).toEqual(bytes);
    const part = await signed(e, 'GET', route).set('Range', 'bytes=2-7');
    expect(part.status).toBe(206);
    expect(part.header['content-range']).toBe('bytes 2-7/' + bytes.length);
    expect(part.body).toEqual(bytes.subarray(2, 8));
    const overrides = buildRequestTimeoutOverrides();
    const routePath = route.split('?')[0];
    expect(resolveRequestTimeout(routePath, 30_000, overrides)).toBe(MOBILE_MEDIA_TIMEOUT_MS);
    expect(resolveRequestTimeout(route.replace(/\/attachments\/.*/, '/messages'), 30_000, overrides)).toBe(30_000);
    expect(resolveRequestTimeout(routePath, 30_000, overrides, 'POST')).toBe(30_000);
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment');
    try {
      expect((await signed(e, 'GET', route).set('Range', 'bytes=0-1,4-5')).status).toBe(416);
      expect(open).not.toHaveBeenCalled();
      const unsatisfied = await signed(e, 'GET', route).set('Range', `bytes=${bytes.length}-`);
      expect(unsatisfied.status).toBe(416);
      expect(unsatisfied.header['content-range']).toBe(`bytes */${bytes.length}`);
      expect(open).toHaveBeenCalledTimes(1);

      open.mockResolvedValueOnce(null);
      const missing = await signed(e, 'GET', route).set('Range', `bytes=${bytes.length}-`);
      expect(missing.status).toBe(404);
      expect(missing.header['content-range']).toBeUndefined();
    } finally {
      open.mockRestore();
    }
  });

  it.each([
    ['owner revoked', 403, 'owner-device-required'],
    ['conversation deleted', 404, 'unknown-conversation'],
    ['attachment purged', 404, 'attachment-unavailable'],
  ])('withholds size for an unsatisfiable range when %s during the record read', async (change, status, error) => {
    const { e, key, content, first, bytes } = await contentFixture();
    let markHeld!: () => void;
    let resumeRead!: () => void;
    const held = new Promise<void>(resolve => { markHeld = resolve; });
    const resume = new Promise<void>(resolve => { resumeRead = resolve; });
    const readRecord = e.svc.store.readExactAttachmentEvent.bind(e.svc.store);
    const reader = vi.spyOn(e.svc.store, 'readExactAttachmentEvent').mockImplementationOnce(async (...args) => {
      const event = await readRecord(...args);
      markHeld();
      await resume;
      return event;
    });
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment');
    try {
      const response = signed(e, 'GET', content(first)).set('Range', `bytes=${bytes.length}-`).then(result => result);
      await held;
      const at = new Date().toISOString();
      if (change === 'owner revoked') e.pairing.devices.revoke(e.deviceId, at);
      else if (change === 'conversation deleted') {
        e.svc.store.append({ kind: 'tombstone', eventId: 'exact-content-delete', conversationKey: key, machineId: 'm1', at });
      } else {
        e.svc.store.append({ kind: 'purge', eventId: 'exact-content-held-purge', conversationKey: key, machineId: 'm1', at, attachmentIds: [first] });
      }
      resumeRead();
      const denied = await response;
      expect(denied.status).toBe(status);
      expect(denied.body).toEqual({ error });
      expect(denied.header['content-range']).toBeUndefined();
      expect(open).not.toHaveBeenCalled();
    } finally {
      resumeRead();
      open.mockRestore();
      reader.mockRestore();
    }
  });

  it('does not substitute another same-hash message for a purged reference or trust stale verification', async () => {
    const { e, key, content, first, second, sha, bytes } = await contentFixture();
    const fetchPeer = vi.spyOn(e.svc.replicator, 'want');
    e.svc.store.append({
      kind: 'purge', eventId: 'exact-content-purge', conversationKey: key, machineId: 'm1',
      attachmentIds: [first], at: new Date().toISOString(),
    });
    try {
      expect((await signed(e, 'GET', content(first))).body).toEqual({ error: 'attachment-unavailable' });
      expect((await signed(e, 'GET', content(second))).status).toBe(200);
      expect((await bearer(e, content(second))).status).toBe(403);
      const file = e.svc.media.locateBlob(sha)!;
      fs.writeFileSync(file, Buffer.alloc(bytes.length, 'X'));
      expect((await signed(e, 'GET', content(second))).body).toEqual({ error: 'attachment-unavailable' });
      expect(e.svc.media.locateBlob(sha)).toBe(file);
      expect(fetchPeer).not.toHaveBeenCalled();
    } finally {
      fetchPeer.mockRestore();
    }
  });

  it('closes the verified descriptor once when device admission disappears during hashing', async () => {
    const { e, content, first } = await contentFixture();
    const original = e.svc.media.openExactLocalAttachment.bind(e.svc.media);
    let closeCount = 0;
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment').mockImplementationOnce(async (...args) => {
      const verified = await original(...args);
      if (!verified) throw new Error('fixture descriptor unavailable');
      const close = verified.handle.close.bind(verified.handle);
      vi.spyOn(verified.handle, 'close').mockImplementation(async () => { await close(); closeCount++; });
      e.pairing.devices.revoke(e.deviceId, new Date().toISOString());
      return verified;
    });
    try {
      const denied = await signed(e, 'GET', content(first));
      expect(denied.status).toBe(403);
      expect(denied.body).toEqual({ error: 'owner-device-required' });
      await vi.waitFor(() => expect(closeCount).toBe(1));
    } finally {
      open.mockRestore();
    }
  });

  it('answers a refused open only after its file is closed, so an immediate repeat is not busy', async () => {
    let refused!: express.Response;
    const { e, content, first } = await contentFixture((req, res, next) => {
      if (req.path.endsWith('/content')) refused ??= res;
      next();
    });
    const verify = e.svc.media.openExactLocalAttachment.bind(e.svc.media);
    let release!: () => void;
    let entered!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const closing = new Promise<void>(resolve => { entered = resolve; });
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment').mockImplementationOnce(async (...args) => {
      const verified = await verify(...args);
      if (!verified) throw new Error('fixture descriptor unavailable');
      const close = verified.handle.close.bind(verified.handle);
      vi.spyOn(verified.handle, 'close').mockImplementation(async () => { entered(); await held; await close(); });
      return { ...verified, isCurrent: async () => false };
    });
    try {
      const url = content(first);
      const answer = signed(e, 'GET', url).then(response => response);
      await closing;
      expect(refused.headersSent).toBe(false);
      expect((await signed(e, 'GET', url)).body).toEqual({ error: 'attachment-open-busy' });
      release();
      expect((await answer).body).toEqual({ error: 'attachment-unavailable' });
      expect((await signed(e, 'GET', url)).status).toBe(200);
    } finally {
      release();
      open.mockRestore();
    }
  });

  it.each([
    ['a refusal', 'hangs past the deadline'],
    ['a refusal', 'fails'],
    ['a download', 'hangs past the deadline'],
    ['a download', 'fails'],
  ])('ends %s once and frees the slot after one close when the close %s', async (kind, fault) => {
    let observed: express.Response | undefined;
    let answers = 0;
    let writes = 0;
    const { e, content, first } = await contentFixture((req, res, next) => {
      if (req.path.endsWith('/content') && !observed) {
        observed = res;
        const json = res.json.bind(res);
        const write = res.write.bind(res) as (chunk: Buffer) => boolean;
        res.json = ((body: unknown) => { answers++; return json(body); }) as typeof res.json;
        res.write = ((chunk: Buffer) => { writes++; return write(chunk); }) as typeof res.write;
      }
      next();
    });
    let triggerDeadline!: () => void;
    const realTimer = globalThis.setTimeout;
    const timer = vi.spyOn(globalThis, 'setTimeout').mockImplementation((callback, delay, ...args) => {
      if (delay === 120_000) triggerDeadline = () => callback(...args);
      return realTimer(callback, delay, ...args);
    });
    let release!: () => void;
    let entered!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const closing = new Promise<void>(resolve => { entered = resolve; });
    let closes = 0;
    const verify = e.svc.media.openExactLocalAttachment.bind(e.svc.media);
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment').mockImplementationOnce(async (...args) => {
      const verified = await verify(...args);
      if (!verified) throw new Error('fixture descriptor unavailable');
      const close = verified.handle.close.bind(verified.handle);
      vi.spyOn(verified.handle, 'close').mockImplementation(async () => {
        closes++;
        entered();
        await held;
        await close();
        if (fault === 'fails') throw new Error('fixture close failure');
      });
      return kind === 'a refusal' ? { ...verified, isCurrent: async () => false } : verified;
    });
    try {
      const url = content(first);
      const outcome = signed(e, 'GET', url).then(response => response.body as unknown, (failure: Error) => failure);
      await closing;
      if (fault === 'fails') release();
      else triggerDeadline();
      const result = await outcome;
      if (kind === 'a refusal') expect(result).toEqual({ error: 'attachment-open-retry' });
      else expect(result).toBeInstanceOf(Error);
      if (fault !== 'fails') {
        expect((await signed(e, 'GET', url)).body).toEqual({ error: 'attachment-open-busy' });
        release();
      }
      await vi.waitFor(async () => expect((await signed(e, 'GET', url)).status).toBe(200));
      expect({ answers, writes, closes }).toEqual({ answers: kind === 'a refusal' ? 1 : 0, writes: 0, closes: 1 });
    } finally {
      release();
      open.mockRestore();
      timer.mockRestore();
    }
  });

  it('closes a served file before its last bytes leave, so the next open is not busy', async () => {
    let closes = 0;
    const closesAtWrite: number[] = [];
    const { e, content, first, second, bytes } = await contentFixture((req, res, next) => {
      if (req.path.endsWith('/content')) {
        const write = res.write.bind(res) as (chunk: Buffer) => boolean;
        res.write = ((chunk: Buffer) => { closesAtWrite.push(closes); return write(chunk); }) as typeof res.write;
      }
      next();
    });
    const verify = e.svc.media.openExactLocalAttachment.bind(e.svc.media);
    const open = vi.spyOn(e.svc.media, 'openExactLocalAttachment').mockImplementation(async (...args) => {
      const verified = await verify(...args);
      if (!verified) throw new Error('fixture descriptor unavailable');
      const close = verified.handle.close.bind(verified.handle);
      vi.spyOn(verified.handle, 'close').mockImplementation(async () => { await close(); closes++; });
      return verified;
    });
    try {
      expect((await signed(e, 'GET', content(first))).body).toEqual(bytes);
      expect((await signed(e, 'GET', content(second))).body).toEqual(bytes);
      expect(closesAtWrite).toEqual([1, 2]);
      expect(closes).toBe(2); // once per file
    } finally {
      open.mockRestore();
    }
  });

  it('keeps the content slot through a late local open after its response deadline', async () => {
    const { e, content, first, sha } = await contentFixture();
    const url = content(first);
    const expected = fs.realpathSync(e.svc.media.locateBlob(sha)!);
    const realOpen = fs.promises.open.bind(fs.promises);
    const realTimer = globalThis.setTimeout;
    let triggerDeadline!: () => void;
    let started!: () => void;
    let release!: () => void;
    const opened = new Promise<void>(resolve => { started = resolve; });
    const hold = new Promise<void>(resolve => { release = resolve; });
    let heldOnce = false;
    let closeCount = 0;
    const timer = vi.spyOn(globalThis, 'setTimeout').mockImplementation((callback, delay, ...args) => {
      if (delay === 120_000) triggerDeadline = () => callback(...args);
      return realTimer(callback, delay, ...args);
    });
    const open = vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
      if (String(args[0]) !== expected || heldOnce) return realOpen(...args);
      heldOnce = true;
      started();
      await hold;
      const handle = await realOpen(...args);
      const close = handle.close.bind(handle);
      vi.spyOn(handle, 'close').mockImplementation(async () => { await close(); closeCount++; });
      return handle;
    });
    try {
      const firstResponse = signed(e, 'GET', url).then(response => response);
      await opened;
      triggerDeadline();
      expect((await firstResponse).body).toEqual({ error: 'attachment-open-retry' });
      expect((await signed(e, 'GET', url)).body).toEqual({ error: 'attachment-open-busy' });
      release();
      await vi.waitFor(() => expect(closeCount).toBe(1));
      expect((await signed(e, 'GET', url)).status).toBe(200);
    } finally {
      release();
      open.mockRestore();
      timer.mockRestore();
    }
  });

  it('interrupts a stalled published response and reclaims the descriptor and device slot', async () => {
    let entered!: () => void;
    const backingUp = new Promise<void>(resolve => { entered = resolve; });
    let stallFirstContent = true;
    const { e, content, first } = await contentFixture((req, res, next) => {
      if (req.path.endsWith('/content') && stallFirstContent) {
        stallFirstContent = false;
        // The mounted route sees a socket that never drains its first chunk.
        res.write = () => { entered(); return false; };
      }
      next();
    });
    let triggerDeadline!: () => void;
    let closes = 0;
    const realTimer = globalThis.setTimeout;
    const timer = vi.spyOn(globalThis, 'setTimeout').mockImplementation((callback, delay, ...args) => {
      if (delay === 120_000) triggerDeadline = () => callback(...args);
      return realTimer(callback, delay, ...args);
    });
    const realVerify = e.svc.media.openExactLocalAttachment.bind(e.svc.media);
    const verify = vi.spyOn(e.svc.media, 'openExactLocalAttachment').mockImplementationOnce(async (...args) => {
      const descriptor = await realVerify(...args);
      if (!descriptor) throw new Error('test expected verified attachment');
      const close = descriptor.handle.close.bind(descriptor.handle);
      vi.spyOn(descriptor.handle, 'close').mockImplementation(async () => { await close(); closes++; });
      return descriptor;
    });
    const url = content(first);
    try {
      const stalled = signed(e, 'GET', url).then(() => null, (failure: Error) => failure);
      await backingUp;
      expect((await signed(e, 'GET', url)).body).toEqual({ error: 'attachment-open-busy' });
      triggerDeadline();
      expect(await stalled).toBeInstanceOf(Error);
      await vi.waitFor(() => expect(closes).toBe(1));
      expect((await signed(e, 'GET', url)).status).toBe(200);
    } finally {
      verify.mockRestore();
      timer.mockRestore();
    }
  });

  it('rejects a fifth distinct signed device before opening a file', async () => {
    const { e, contentFor, first } = await contentFixture();
    const owners = [e];
    for (let i = 0; i < 4; i++) {
      const dev = makeDevice();
      const pending = e.pairing.devices.createPending({ deviceName: 'Owner ' + i, label: null, publicKey: dev.publicKey, host: HOST });
      if (!pending.ok) throw new Error('test device setup refused');
      const confirmed = e.pairing.devices.applyConfirm(pending.device.id, { ok: true });
      if (!confirmed) throw new Error('test device missing');
      e.keyLedger.recordActivation(confirmed, 'telegram-dm', new Date().toISOString());
      owners.push({ ...e, dev, deviceId: pending.device.id });
    }
    const realOpen = e.svc.media.openExactLocalAttachment.bind(e.svc.media);
    const releases: Array<() => void> = [];
    let closes = 0;
    let allFourEntered!: () => void;
    const allFour = new Promise<void>(resolve => { allFourEntered = resolve; });
    const file = vi.spyOn(e.svc.media, 'openExactLocalAttachment').mockImplementation(async (...args) => {
      if (releases.length < 4) {
        await new Promise<void>(resolve => {
          releases.push(resolve);
          if (releases.length === 4) allFourEntered();
        });
      }
      const opened = await realOpen(...args);
      if (!opened) throw new Error('test expected a verified attachment');
      const close = opened.handle.close.bind(opened.handle);
      vi.spyOn(opened.handle, 'close').mockImplementation(async () => { await close(); closes++; });
      return opened;
    });
    const urls: string[] = [];
    for (const owner of owners) urls.push((await contentFor(owner))(first));
    const running = owners.slice(0, 4).map((owner, index) => signed(owner, 'GET', urls[index]).then(response => response));
    try {
      await allFour;
      expect((await signed(owners[4], 'GET', urls[4])).body).toEqual({ error: 'attachment-open-busy' });
      expect(file).toHaveBeenCalledTimes(4);
      releases[0]();
      expect((await Promise.race(running)).status).toBe(200);
      await vi.waitFor(() => expect(closes).toBe(1));
      expect((await signed(owners[4], 'GET', urls[4])).status).toBe(200);
    } finally {
      for (const release of releases) release();
      await Promise.all(running);
      file.mockRestore();
    }
  });
});
