// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Keyword search over conversations (docs/specs/conversation-search.md) through the production
 * auth middleware, the real device allowlist and team log, the real conversation store and the
 * real TopicMemory index: the owner finds hits in all three channels, a team member never sees a
 * hit from a conversation they were not given, `ref=` restricts, the errors, the off switch, and a
 * pool read that names a machine that did not answer.
 */
import { describe, it, expect, afterAll, beforeAll, afterEach, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import http, { type Server } from 'node:http';
import express from 'express';
import request from 'supertest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { createConversationSearchRouter } from '../../src/server/mobileConversationSearchRoutes.js';
import { createTeamRouter } from '../../src/server/teamRoutes.js';
import { attachmentIdFor } from '../../src/core/appMediaTypes.js';
import { platformMediaMessageId } from '../../src/core/AppConversationStore.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { identityKeyLookup, loadMachineSigner } from '../../src/core/AppRecordSignatures.js';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { createPoolRouteGetHandler } from '../../src/core/poolRouteGet.js';
import { installPoolRouteGet, poolPeerFetch } from '../../src/server/poolPeerFetch.js';
import { generateSigningKeyPair, sign, verify, MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { BackupManager } from '../../src/core/BackupManager.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ConversationEmbeddingFeeder, ConversationEmbeddingIndex } from '../../src/memory/ConversationEmbeddingIndex.js';
import { conversationIndexSources } from '../../src/server/conversationMeaningSearch.js';
import type { ConversationSearchRouteDeps, SlackSearchRow } from '../../src/server/mobileConversationSearchRoutes.js';
import { FakeEmbedder } from '../helpers/fakeEmbedder.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';

const HOST = 'echo.example.dev';
const GRANTED = 50;
const OTHER = 51;
const dirs: string[] = [];
const services: MobilePairingService[] = [];
const memories: TopicMemory[] = [];
const indexes: ConversationEmbeddingIndex[] = [];
const servers: Server[] = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterAll(() => {
  ProcessIntegrity.reset();
  for (const s of services) s.stop();
  for (const m of memories) m.close();
  for (const i of indexes) i.close();
  for (const s of servers) s.close();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/conversation-search.test.ts' });
});

type Peer = { machineId: string; url: string; kind: 'lan' };
async function setup(opts: { slackRows?: SlackSearchRow[]; machine?: string; token?: string; dispatcher?: MeshRpcDispatcher; peers?: () => Peer[]; searchOff?: boolean; meaning?: boolean; meaningOff?: boolean; restored?: (dir: string) => void } = {}) {
  const machine = opts.machine ?? 'm1';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-search-int-'));
  dirs.push(dir);
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify([{ id: 'mo', name: 'Mo', channels: [], permissions: ['user'] }]));
  await new MachineIdentityManager(dir).generateIdentity({ name: 'test' });
  const config = {
    projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: opts.token ?? 'tok-1', developmentAgent: true,
    sessions: {}, scheduler: {}, threadline: { ownerName: 'Ann' }, tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST },
    mobilePairing: { enabled: true, multiRoute: { enabled: false }, native: { enabled: true, ...(opts.searchOff ? { search: { enabled: false } } : {}), ...(opts.meaningOff ? { search: { meaning: { enabled: false } } } : {}) } },
  };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => machine, isRecordingEnabled: () => true });
  const deps = {
    config: config as never, stateDir: dir, holdsLease: () => true, selfMachineId: machine, teamGate: () => 'ok',
    tunnel: () => ({ lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' } }), ownerDM: async () => 1, telegramOwnerId: () => 777,
  } as unknown as MobilePairingDeps;
  const pairing = new MobilePairingService(deps);
  services.push(pairing);
  pairing.nativeOn = true;
  const signer = loadMachineSigner(dir)!;
  pairing.keyLedger = new MobileDeviceKeyLedger({ stateDir: dir, signer, keyLookup: identityKeyLookup(dir) });
  pairing.push = { onAppReply: () => undefined } as never;
  const svc = new AppConversationService({
    stateDir: dir, machineId: () => machine, registry, requests: pairing.chatRequests()!, holdsLease: () => true, ownerName: () => 'Ann',
    killSession: () => true, dispatch: () => async (input) => { svc.channels.register(String(input.alias), 'sess-app'); return 'delivered'; },
  });
  pairing.useAppConversationStore(svc.store);
  opts.restored?.(dir);
  const tm = new TopicMemory(dir); memories.push(tm);
  await tm.open();
  if (!opts.restored) tm.insertMessages([
    { messageId: 11, topicId: GRANTED, text: `the rocket launch for topic ${GRANTED}`, fromUser: true, timestamp: '2026-11-09T10:00:00.000Z', sessionName: null },
    { messageId: 12, topicId: OTHER, text: `secret rocket plans in topic ${OTHER}`, fromUser: false, timestamp: '2026-11-09T10:01:00.000Z', sessionName: null },
    // A paraphrase: about the same thing, with none of the same words (meaning search finds it, keyword does not).
    { messageId: 13, topicId: GRANTED, text: 'the spaceship liftoff happened at dawn', fromUser: false, timestamp: '2026-11-09T10:02:00.000Z', sessionName: null },
  ]);
  const topics = () => [GRANTED, OTHER].map((topicId) => ({ topicId, topicName: `Topic ${topicId}`, sessionName: null }));
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: machine, meshRpcDispatcher: opts.dispatcher, mobilePairingService: pairing,
    sessionManager: { listRunningSessions: () => [], killSession: () => true, isSessionAlive: () => true, captureOutput: () => '' },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined, listSessions: () => [], get: () => undefined },
    topicOperatorStore: { setAuthenticatedOperator: () => undefined }, conversationRegistry: registry, appConversations: svc,
    telegram: { getOwnerUserId: () => 777, getTopicHistory: () => [], getAllTopicMappings: topics, isAuthorizedSender: () => true },
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => config.authToken, 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(createTeamRouter(pairing, {
    signer: () => signer, applyConversationChange: async (_r, c) => c(), isSystemTopic: () => false, isJobTopic: () => false,
    ownerProfile: () => ({ userId: 'owner-1', several: false, links: {} }), logsDir: path.join(dir, 'logs'), stateDir: dir, conversationTitle: () => null,
    restoreRefs: () => ({ teamRefs: [], allRefs: () => [] }), requireMemoryPrivacy: () => true,
  }));
  app.use(createRoutes(ctx));
  const pool = { config: config as never, resolvePeerUrls: opts.peers ?? (() => []), recordRopeResult: null };
  app.use(createMobileConversationRouter({ config: config as never, pairing, service: svc, machineId: () => machine, pool }));
  const searchDeps: ConversationSearchRouteDeps = {
    config: config as never, pairing, service: svc, machineId: () => machine, topicMemory: () => tm,
    telegramTopics: () => topics().map((t) => ({ topicId: t.topicId, topicName: t.topicName })),
    slack: () => ({
      conversations: () => [{ id: -7, title: '#general' }],
      history: (_id, limit) => opts.slackRows?.slice(-limit) ?? [{ ts: '1700000000.000100', text: 'rocket talk in slack', fromUser: true, at: '2026-11-09T11:00:00.000Z' }],
    }),
    pool,
  };
  const embedder = new FakeEmbedder();
  let feeder: ConversationEmbeddingFeeder | null = null;
  if (opts.meaning) {
    const index = new ConversationEmbeddingIndex({ dbPath: path.join(dir, 'state', 'conversation-embeddings.db') });
    index.open();
    indexes.push(index);
    feeder = new ConversationEmbeddingFeeder({ index, embedder: () => embedder, sources: () => conversationIndexSources(searchDeps), enabled: () => true, busy: () => false });
    searchDeps.meaning = () => ({ index, embedder, coverage: () => feeder!.coverage() });
  }
  app.use(createConversationSearchRouter(searchDeps));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  /** Run the background embedder until it has nothing left to do. */
  const feed = async () => { for (let i = 0; i < 5; i++) await feeder!.tick(); };
  return { app, pairing, svc, machine, embedder, feed, dir };
}
type Env = Awaited<ReturnType<typeof setup>>;
type Phone = { dev: ReturnType<typeof makeDevice>; id: string };

function phone(e: Env, person?: { userId: string; role: 'msp' | 'team' }): Phone {
  const dev = makeDevice();
  const c = e.pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST, ...(person ?? {}) });
  if (!c.ok) throw new Error('setup');
  e.pairing.devices.applyConfirm(c.device.id, { ok: true });
  e.pairing.keyLedger!.recordActivation(e.pairing.devices.get(c.device.id)!, 'telegram-dm', new Date(Date.now() - 60_000).toISOString());
  markApproverForTest(e.pairing, c.device.id, makeDevice().publicKey);
  return { dev, id: c.device.id };
}
let tick = 0;
function send(e: Env, p: Phone, method: 'GET' | 'POST', url: string, body?: unknown) {
  const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = p.dev.sign(canonicalString(p.id, HOST, method, url, time, raw));
  const q = (method === 'GET' ? request(e.app).get(url) : request(e.app).post(url).set('Content-Type', 'application/json'))
    .set('X-Instar-Device', p.id).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return raw ? q.send(raw.toString()) : q;
}
const bearer = (e: Env, url: string) => request(e.app).get(url).set('Authorization', 'Bearer tok-1').set('X-Instar-AgentId', 'echo');
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;

/** An app conversation with two messages, created by `by`. */
async function appConversation(e: Env, by: Phone, title: string, words: string): Promise<string> {
  const r = await send(e, by, 'POST', '/mobile/conversations', { title, requestId: rid() });
  expect(r.status).toBe(200);
  const key = r.body.conversationKey as string;
  e.svc.store.append({ eventId: `${title}-1`, kind: 'message', conversationKey: key, at: '2026-11-09T12:00:00.000Z', machineId: e.machine, messageId: `${title}-m1`, role: 'agent', text: words } as never);
  return key;
}

/** Team access on, Mia a member holding topic GRANTED. */
async function withMember(e: Env) {
  const owner = phone(e);
  const r = await send(e, owner, 'POST', '/mobile/team/invites', { events: [
    { type: 'team-on' }, { type: 'owner-pin', personKey: 'owner-1' }, { type: 'person-add', personKey: 'mia', name: 'Mia', role: 'member' },
    { type: 'grant', personKey: 'mia', ref: `telegram:${GRANTED}`, access: 'use' },
  ] });
  expect(r.status).toBe(200);
  return { owner, mia: phone(e, { userId: 'mia', role: 'team' }) };
}

function photo(messageId: string) {
  return { attachmentId: attachmentIdFor(messageId, 0), index: 0, sha256: 'a'.repeat(64), size: 8,
    declaredKind: 'photo' as const, kind: 'photo' as const, mediaType: 'image/png', declaredType: 'image/png', filename: 'sample.png' };
}

describe('the owner', () => {
  it('includes a late evening photo on a short local day and excludes the next midnight', async () => {
    const e = await setup({ meaning: true });
    const key = await appConversation(e, phone(e), 'Album', 'rocket launch [photo]');
    // Spring forward. Local midnight moves from UTC minus eight to UTC minus seven.
    for (const [id, at] of [['early', '2025-03-09T07:59:59.999Z'], ['first', '2025-03-09T08:00:00.000Z'],
      ['late', '2025-03-10T06:59:59.999Z'], ['next', '2025-03-10T07:00:00.000Z']] as const) {
      e.svc.store.append({ kind: 'media-message', eventId: id, messageId: id, conversationKey: key,
        at, machineId: e.machine, role: 'agent', text: 'rocket launch sample', attachments: [photo(id)] });
    }
    await e.feed();
    for (const mode of ['keyword', 'meaning']) {
      const url = '/mobile/conversations/search?q=rocket&kind=app&mode=' + mode;
      const day = '&startAt=2025-03-09T08:00:00.000Z&before=2025-03-10T07:00:00.000Z';
      const page = await bearer(e, url + day + '&media=photo&limit=1');
      expect(page.body).toMatchObject({ count: 2, more: true, results: [{ messageId: 'late' }] });
      const all = await bearer(e, url + '&media=photo');
      expect(all.body.count).toBe(4);
      expect((await bearer(e, url + '&media=voice')).body.results).toEqual([]);
    }
  });

  it('finds hits in app conversations, Telegram topics and Slack, each with the id the history uses', async () => {
    const e = await setup();
    const owner = phone(e);
    const key = await appConversation(e, owner, 'Trip', 'pack the rocket fuel');
    const r = await send(e, owner, 'GET', '/mobile/conversations/search?q=rocket');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ query: 'rocket', mode: 'keyword', ref: null, partial: false, failedMachines: [] });
    const refs = (r.body.results as Array<{ ref: string; messageId: string; platform: string; snippet: string; marks: Array<{ start: number; length: number }> }>);
    expect(refs.map((h) => `${h.ref} ${h.messageId}`).sort()).toEqual([
      `app:${key} Trip-1`, 'slack:m1:-7 slack:1700000000.000100', `telegram:${GRANTED} in:11`, `telegram:${OTHER} out:12`,
    ].sort());
    for (const h of refs) expect(h.snippet.slice(h.marks[0].start, h.marks[0].start + h.marks[0].length).toLowerCase()).toBe('rocket');
    // The agent's own token reads as the owner.
    expect((await bearer(e, '/mobile/conversations/search?q=rocket')).body.results).toHaveLength(4);
  });

  it('ref= searches inside one conversation', async () => {
    const e = await setup();
    const owner = phone(e);
    await appConversation(e, owner, 'Trip', 'pack the rocket fuel');
    const r = await send(e, owner, 'GET', `/mobile/conversations/search?q=rocket&ref=telegram:${GRANTED}`);
    expect(r.status).toBe(200);
    expect(r.body.ref).toBe(`telegram:${GRANTED}`);
    expect(r.body.results.map((h: { ref: string }) => h.ref)).toEqual([`telegram:${GRANTED}`]);
  });
});

describe('a team member', () => {
  it('counts only readable matches before paging in both search modes', async () => {
    const e = await setup({ meaning: true });
    const { owner, mia } = await withMember(e);
    await appConversation(e, owner, 'Hidden', 'rocket launch sample');
    await appConversation(e, mia, 'Visible', 'rocket launch sample');
    await e.feed();
    for (const mode of ['keyword', 'meaning']) {
      const url = '/mobile/conversations/search?q=rocket%20launch&scope=pool&limit=1&mode=' + mode;
      const day = '&from=2026-11-09&through=2026-11-09';
      const both = await send(e, mia, 'GET', url + day);
      // Meaning also finds the granted topic's paraphrase. All app samples meet MIN_WORDS.
      expect(both.body).toMatchObject({ scope: 'machine', count: mode === 'meaning' ? 3 : 2, more: true });
      expect(both.body.results).toHaveLength(1);
      const app = await send(e, mia, 'GET', url + day + '&kind=app&sender=agent');
      expect(app.body).toMatchObject({ count: 1, results: [{ messageId: 'Visible-1' }] });
      for (const filter of ['&kind=app&sender=user', '&kind=slack', '&from=2026-11-10', '&through=2026-11-08']) {
        expect((await send(e, mia, 'GET', url + filter)).body).toMatchObject({ count: 0, results: [] });
      }
    }
  });

  it('gets hits only from what they were given', async () => {
    const e = await setup();
    const { owner, mia } = await withMember(e);
    const ownerKey = await appConversation(e, owner, 'Private', 'rocket budget numbers');
    const miaKey = await appConversation(e, mia, 'Mine', 'my rocket notes');
    const r = await send(e, mia, 'GET', '/mobile/conversations/search?q=rocket');
    expect(r.status).toBe(200);
    const text = JSON.stringify(r.body);
    expect(r.body.results.map((h: { ref: string }) => h.ref).sort()).toEqual([`app:${miaKey}`, `telegram:${GRANTED}`].sort());
    expect(text).not.toContain(`topic ${OTHER}`);
    expect(text).not.toContain('budget');
    expect(text).not.toContain('slack');
    // Naming a conversation they were not given is the same 404 a missing one gets.
    expect((await send(e, mia, 'GET', `/mobile/conversations/search?q=rocket&ref=telegram:${OTHER}`)).status).toBe(404);
    expect((await send(e, mia, 'GET', `/mobile/conversations/search?q=rocket&ref=app:${ownerKey}`)).body.error).toBe('unknown-conversation');
  });
});

describe('conversations that came back from a backup', () => {
  it('the owner finds them; a team member finds none without the team records, and then only what they were given', async () => {
    const old = await setup();
    const { id } = new BackupManager(old.dir).createSnapshot('manual');
    const e = await setup({ restored: (dir) => { fs.cpSync(path.join(old.dir, 'backups', id), path.join(dir, 'backups', id), { recursive: true }); new BackupManager(dir).restoreSnapshot(id); } });
    const search = '/mobile/conversations/search?q=rocket'; const refs = (r: { body: { results?: Array<{ ref: string }> } }) => (r.body.results ?? []).map((h) => h.ref).filter((x) => x.startsWith('telegram:')).sort();
    expect(refs(await send(e, phone(e), 'GET', search))).toEqual([`telegram:${GRANTED}`, `telegram:${OTHER}`].sort());
    // Who may see what is no part of a backup: until the owner says it again, nobody else sees anything.
    const early = await send(e, phone(e, { userId: 'mia', role: 'team' }), 'GET', search);
    expect(refs(early)).toEqual([]); expect(JSON.stringify(early.body)).not.toContain('launch');
    const { mia } = await withMember(e);
    expect(refs(await send(e, mia, 'GET', search))).toEqual([`telegram:${GRANTED}`]);
  });
});

describe('the answers that refuse', () => {
  it('rejects ambiguous filters instead of widening the search', async () => {
    const e = await setup();
    for (const filter of ['kind=other', 'sender=other', 'from=2025-02-29', 'through=bad', 'media=other',
      'startAt=2025-03-01', 'before=bad', 'from=2025-03-01&before=2025-03-02T00:00:00.000Z',
      'startAt=2025-03-01T00:00:00.000Z&before=2025-03-01T00:00:00.000Z',
      'from=2025-03-01&through=2025-02-28', 'sender=user&sender=agent']) {
      const r = await bearer(e, '/mobile/conversations/search?q=rocket&' + filter);
      expect([r.status, r.body.error]).toEqual([400, 'bad-filters']);
    }
  });

  it('validates the query, the ref, the mode and the scope', async () => {
    const e = await setup();
    const owner = phone(e);
    expect((await send(e, owner, 'GET', '/mobile/conversations/search?q=%20%20')).body.error).toBe('bad-query');
    expect((await send(e, owner, 'GET', `/mobile/conversations/search?q=${'a'.repeat(201)}`)).body.error).toBe('bad-query');
    expect((await send(e, owner, 'GET', '/mobile/conversations/search?q=x&ref=nope')).body.error).toBe('bad-ref');
    const fuzzy = await send(e, owner, 'GET', '/mobile/conversations/search?q=x&mode=fuzzy');
    expect([fuzzy.status, fuzzy.body.error]).toEqual([400, 'mode-unsupported']);
    // No embedding index on this machine: meaning search is unavailable (the app searches by words instead).
    const meaning = await send(e, owner, 'GET', '/mobile/conversations/search?q=x&mode=meaning');
    expect([meaning.status, meaning.body.error, meaning.body.reason]).toEqual([503, 'meaning-unavailable', 'no-index']);
    expect((await send(e, owner, 'GET', '/mobile/conversations/search?q=x&scope=all')).body.error).toBe('invalid-scope');
    expect((await send(e, owner, 'GET', '/mobile/conversations/search?q=x&ref=telegram:999')).status).toBe(404);
    expect((await send(e, owner, 'GET', '/mobile/conversations/search?q=%3F%21')).body.results).toEqual([]);
  });

  it('the off switch answers 503 search-off', async () => {
    const e = await setup({ searchOff: true });
    const r = await send(e, phone(e), 'GET', '/mobile/conversations/search?q=rocket');
    expect([r.status, r.body.error]).toEqual([503, 'search-off']);
  });
});

describe('a pool read', () => {
  it('merges an answering machine and names the one that did not answer', async () => {
    const peer = await setup({ machine: 'm2' });
    const peerOwner = phone(peer);
    const peerKey = await appConversation(peer, peerOwner, 'Remote', 'rocket on the other machine');
    const server = peer.app.listen(0, '127.0.0.1');
    servers.push(server);
    await new Promise<void>((r) => server.once('listening', () => r()));
    const port = (server.address() as AddressInfo).port;
    const e = await setup({ peers: () => [
      { machineId: 'm2', url: `http://127.0.0.1:${port}`, kind: 'lan' },
      { machineId: 'm3', url: 'http://127.0.0.1:9', kind: 'lan' },
    ] });
    const r = await bearer(e, '/mobile/conversations/search?q=rocket&scope=pool');
    expect(r.status).toBe(200);
    expect(r.body.partial).toBe(true);
    expect(r.body.failedMachines).toEqual(['m3']);
    const refs = r.body.results.map((h: { ref: string; machine?: string }) => h.ref);
    expect(refs).toContain(`app:${peerKey}`);
    expect(refs).toContain('slack:m2:-7');
    // The same Telegram message held on both machines is listed once.
    expect(refs.filter((x: string) => x === `telegram:${GRANTED}`)).toHaveLength(1);
    // Without scope=pool only this machine is searched.
    const local = await bearer(e, '/mobile/conversations/search?q=rocket');
    expect(local.body.results.map((h: { ref: string }) => h.ref)).not.toContain(`app:${peerKey}`);
    expect(local.body.partial).toBe(false);
  });
});

describe('a pool read while a machine is silent', () => {
  it('waits for it twice, then answers with what the others found and names it', async () => {
    let silent = false;
    const quiet = http.createServer((_req, res) => { if (!silent) { res.writeHead(503); res.end('{}'); } });
    servers.push(quiet);
    await new Promise<void>((r) => { quiet.listen(0, '127.0.0.1', () => r()); });
    const e = await setup({ peers: () => [{ machineId: 'm2', url: `http://127.0.0.1:${(quiet.address() as AddressInfo).port}`, kind: 'lan' }] });
    const key = await appConversation(e, phone(e), 'Here', 'rocket on this machine');
    try {
      for (const q of ['garden', 'kitchen']) await bearer(e, `/mobile/conversations/search?q=${q}&scope=pool`);
      silent = true;
      const from = performance.now();
      const r = await bearer(e, '/mobile/conversations/search?q=rocket&scope=pool&waiting=1');
      expect(r.body.pool).toEqual({ waiting: [{ machineId: 'm2', state: 'failed', rowsAt: null }] });
      expect(performance.now() - from).toBeLessThan(3000);
      expect(r.body).toMatchObject({ partial: true, failedMachines: ['m2'] });
      expect(r.body.results.map((h: { ref: string }) => h.ref)).toContain(`app:${key}`);
    } finally { quiet.closeAllConnections(); }
  });
});

describe('meaning search', () => {
  const oldDay = '/mobile/conversations/search?mode=meaning&q=rocket&from=2026-11-09&through=2026-11-09';
  const slackDay = oldDay + '&ref=slack:m1:-7';
  function oldSlackDay(): SlackSearchRow[] {
    return [{ ts: '1', text: 'rocket launch in orbit', fromUser: true, at: '2026-11-09T11:00:00.000Z' }];
  }

  function fillWindow(slackRows: SlackSearchRow[]) {
    for (let i = 0; i < 1000; i++) {
      slackRows.push({ ts: String(i + 2), text: 'lunch menu', fromUser: true, at: new Date(Date.UTC(2026, 10, 10, 0, 0, i)).toISOString() });
    }
  }

  it('reports incomplete Slack history for an older day with no meaning candidates', async () => {
    const slackRows = oldSlackDay();
    const e = await setup({ meaning: true, slackRows });
    const { owner, mia } = await withMember(e);
    fillWindow(slackRows);
    await e.feed(); // The old row was already outside the source when indexing began.
    const result = await send(e, owner, 'GET', slackDay);
    expect(result.body).toMatchObject({ results: [], capped: true, partial: true });
    for (const url of [oldDay + '&media=photo', oldDay + '&kind=telegram']) {
      expect((await send(e, owner, 'GET', url)).body.capped).toBe(false);
    }
    expect((await send(e, mia, 'GET', oldDay)).body.capped).toBe(false);
  });

  it('preserves an indexed Slack match beyond the history window for an older day', async () => {
    const slackRows = oldSlackDay();
    const e = await setup({ meaning: true, slackRows });
    const owner = phone(e);
    await e.feed();
    const before = await send(e, owner, 'GET', slackDay);
    expect(before.body.results).toHaveLength(1);
    fillWindow(slackRows);
    const cut = await send(e, owner, 'GET', slackDay);
    slackRows.pop(); // Exactly 1,000 remain. The old row is readable again without reindexing.
    const restored = await send(e, owner, 'GET', slackDay);
    expect(restored.body.results).toEqual(before.body.results);
    expect(restored.body.capped).toBe(false);
    expect(cut.body).toMatchObject({ results: [], capped: true, partial: true });
  });

  it('finds a paraphrase keyword search misses, in the same shape, with coverage', async () => {
    const e = await setup({ meaning: true });
    const owner = phone(e);
    const key = await appConversation(e, owner, 'Trip', 'remember the pizza for dinner');
    await e.feed();
    const words = await send(e, owner, 'GET', '/mobile/conversations/search?q=rocket%20launch');
    expect(words.body.results.map((h: { messageId: string }) => h.messageId)).not.toContain('out:13');
    const r = await send(e, owner, 'GET', '/mobile/conversations/search?q=rocket%20launch&mode=meaning');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ query: 'rocket launch', mode: 'meaning', ref: null, partial: false, failedMachines: [], capped: false, unsearched: [], coverage: 1 });
    const hits = r.body.results as Array<{ ref: string; messageId: string; rank: number; snippet: string; title: string | null }>;
    const paraphrase = hits.find((h) => h.messageId === 'out:13');
    expect(paraphrase).toMatchObject({ ref: `telegram:${GRANTED}`, platform: 'telegram', title: `Topic ${GRANTED}`, fromUser: false, snippet: 'the spaceship liftoff happened at dawn', marks: [] });
    expect(paraphrase!.rank).toBeGreaterThan(0.3);
    // Not about launches: the dinner message is not a hit.
    expect(hits.map((h) => h.ref)).not.toContain(`app:${key}`);
    for (let i = 1; i < hits.length; i++) expect(hits[i - 1].rank).toBeGreaterThanOrEqual(hits[i].rank);
    // Inside one conversation.
    const inside = await send(e, owner, 'GET', `/mobile/conversations/search?q=food&mode=meaning&ref=app:${key}`);
    expect(inside.body.results.map((h: { messageId: string }) => h.messageId)).toEqual(['Trip-1']);
  });

  it('a team member gets no hit from a conversation they were not given', async () => {
    const e = await setup({ meaning: true });
    const { owner, mia } = await withMember(e);
    const ownerKey = await appConversation(e, owner, 'Private', 'rocket launch budget numbers');
    const miaKey = await appConversation(e, mia, 'Mine', 'my rocket launch notes');
    await e.feed();
    const r = await send(e, mia, 'GET', '/mobile/conversations/search?q=rocket%20launch&mode=meaning');
    expect(r.status).toBe(200);
    const refs = [...new Set(r.body.results.map((h: { ref: string }) => h.ref))].sort();
    expect(refs).toEqual([`app:${miaKey}`, `telegram:${GRANTED}`].sort());
    const text = JSON.stringify(r.body);
    expect(text).not.toContain(ownerKey);
    expect(text).not.toContain(`telegram:${OTHER}`);
    expect(text).not.toContain('slack');
    expect((await send(e, mia, 'GET', `/mobile/conversations/search?q=rocket&mode=meaning&ref=telegram:${OTHER}`)).status).toBe(404);
  });

  it('answers 503 meaning-unavailable when the model fails or meaning is switched off, and keyword is unchanged', async () => {
    const e = await setup({ meaning: true });
    const owner = phone(e);
    await e.feed();
    const before = await bearer(e, '/mobile/conversations/search?q=rocket');
    e.embedder.fail = true;
    const r = await send(e, owner, 'GET', '/mobile/conversations/search?q=rocket&mode=meaning');
    expect([r.status, r.body.error, r.body.reason]).toEqual([503, 'meaning-unavailable', 'model-failed']);
    const after = await bearer(e, '/mobile/conversations/search?q=rocket');
    expect(after.status).toBe(200);
    expect(after.body).toEqual(before.body);
    expect(Object.keys(after.body).sort()).toEqual(['capped', 'failedMachines', 'mode', 'partial', 'query', 'ref', 'results', 'unsearched']);
    const off = await setup({ meaning: true, meaningOff: true });
    const o = await send(off, phone(off), 'GET', '/mobile/conversations/search?q=rocket&mode=meaning');
    expect([o.status, o.body.error, o.body.reason]).toEqual([503, 'meaning-unavailable', 'off']);
    expect((await bearer(off, '/mobile/conversations/search?q=rocket')).status).toBe(200);
  });

  it('a pool read merges a peer and names one that did not answer', async () => {
    const peer = await setup({ machine: 'm2', meaning: true });
    const peerKey = await appConversation(peer, phone(peer), 'Remote', 'the shuttle orbit and liftoff');
    await peer.feed();
    const server = peer.app.listen(0, '127.0.0.1');
    servers.push(server);
    await new Promise<void>((r) => server.once('listening', () => r()));
    const port = (server.address() as AddressInfo).port;
    const e = await setup({ meaning: true, peers: () => [
      { machineId: 'm2', url: `http://127.0.0.1:${port}`, kind: 'lan' },
      { machineId: 'm3', url: 'http://127.0.0.1:9', kind: 'lan' },
    ] });
    await e.feed();
    const r = await bearer(e, '/mobile/conversations/search?q=rocket%20launch&mode=meaning&scope=pool');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ mode: 'meaning', partial: true, failedMachines: ['m3'], coverage: 1 });
    expect(r.body.results.map((h: { ref: string }) => h.ref)).toContain(`app:${peerKey}`);
  });
});

describe('signed conversation reads between machines with different tokens', () => {
  let asker: Env;
  let url: string;
  let remote: string;
  let deleted: string;
  let member: Phone;
  let shared: string;
  let listed: string;
  let off = false;
  const paths: string[] = [];
  const requests: string[] = [];
  const key = generateSigningKeyPair();
  const token = 'peer-test-token';
  const seen = new Set<string>();
  const client = new MeshRpcClient({
    selfMachineId: 'm1', sign: c => sign(c, key.privateKey), nonce: () => crypto.randomUUID(), now: () => Date.now(),
  });

  beforeAll(async () => {
    const dispatcher = new MeshRpcDispatcher({
      verify: {
        selfMachineId: 'm2', verify: (c, s, sender) => sender === 'm1' && verify(c, s, key.publicKey),
        isRegisteredPeer: s => s === 'm1', seenNonce: (_, n) => seen.has(n), now: () => Date.now(),
      },
      rbac: { routerHolder: () => 'm2', ownerOf: () => null, placementTargetOf: () => null },
      recordNonce: (_, n) => seen.add(n),
      handlers: {
        'pool-route-get': (c, sender) => createPoolRouteGetHandler({ baseUrl: url, token, clean: t => t })((c as { path: string }).path, sender),
      },
    });
    const peer = await setup({ machine: 'm2', token, dispatcher, meaning: true });
    const owner = phone(peer);
    remote = await appConversation(peer, owner, 'Comet', 'shuttle orbit update');
    deleted = await appConversation(peer, owner, 'Eclipse', 'shuttle liftoff update');
    const conversationKey = 'telegram:' + GRANTED;
    const messageId = platformMediaMessageId(conversationKey, '11');
    peer.svc.store.append({ kind: 'platform-media', conversationKey, eventId: messageId, messageId,
      machineId: peer.machine, platformMessageId: '11', at: '2026-11-09T10:00:00.000Z', attachments: [photo(messageId)] });
    await peer.feed();
    const endpoint = express();
    endpoint.use((req, res, next) => {
      requests.push(req.path);
      if (off && req.path !== '/mesh/rpc') { res.status(503).json({ error: 'native-conversations-off', detail: 'App conversations are turned off on this agent.' }); return; }
      next();
    });
    endpoint.use(peer.app);
    const server = endpoint.listen(0, '127.0.0.1');
    servers.push(server);
    await new Promise<void>(resolve => server.once('listening', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    expect((await bearer(peer, '/mobile/conversations')).status).toBe(403);
    asker = await setup({ meaning: true, peers: () => [{ machineId: 'm2', url: listed, kind: 'lan' }] });
    asker.svc.store.append({ kind: 'created', eventId: 'fixture-created', conversationKey: deleted,
      at: '2026-11-08T12:00:00.000Z', machineId: 'm2', title: 'Eclipse' });
    asker.svc.applyDelete('example', rid(), deleted);
    expect(asker.svc.store.getConversation(deleted)?.tombstoned).toBe(true);
    expect(asker.svc.store.getConversation(remote)).toBeNull();
    member = (await withMember(asker)).mia;
    shared = await appConversation(asker, member, 'Notes', 'weather forecast for tomorrow');
    await asker.feed();
  });

  beforeEach(() => {
    listed = url;
    off = false;
    paths.length = requests.length = 0;
    installPoolRouteGet((machineId, path, timeoutMs) => {
      paths.push(path);
      return client.send({ machineId, url }, { type: 'pool-route-get', path }, 0, { timeoutMs });
    });
  });
  afterEach(() => installPoolRouteGet(null));

  it.each(['keyword', 'meaning'])('searches by %s and omits a stale hit while keeping an unseen one', async mode => {
    const q = mode === 'meaning' ? 'rocket' : 'shuttle';
    const res = await bearer(asker, `/mobile/conversations/search?scope=pool&mode=${mode}&q=${q}`);
    expect(res.status).toBe(200);
    expect(res.body.failedMachines).toEqual([]);
    expect(res.body.results).toContainEqual(expect.objectContaining({ ref: `app:${remote}` }));
    expect(JSON.stringify(res.body)).not.toContain(deleted);
    expect(paths).toHaveLength(1);
    expect(paths[0]).not.toContain('scope=');
  });

  it('forwards filters over signed reads and recounts without deleted or duplicate hits', async () => {
    const day = '&from=2026-11-09&through=2026-11-09';
    const url = '/mobile/conversations/search?scope=pool&mode=';
    const app = await bearer(asker, url + 'keyword&q=shuttle&kind=app&sender=agent' + day);
    expect(app.body).toMatchObject({ failedMachines: [], count: 1, results: [{ ref: 'app:' + remote }] });
    expect(Object.fromEntries(new URL(paths[0], 'http://localhost').searchParams)).toMatchObject({
      kind: 'app', sender: 'agent', startAt: '2026-11-09T00:00:00.000Z', before: '2026-11-10T00:00:00.000Z',
    });
    const telegram = await bearer(asker, url + 'meaning&q=rocket&kind=telegram&sender=user' + day);
    expect(telegram.body).toMatchObject({ failedMachines: [], count: 1, results: [{ messageId: 'in:11' }] });
    for (const mode of ['keyword', 'meaning']) {
      const bounds = '&startAt=2026-11-09T10:00:00.000Z&before=2026-11-09T10:00:00.001Z';
      const media = await bearer(asker, url + mode + '&q=rocket&media=photo' + bounds);
      expect(media.body).toMatchObject({ failedMachines: [], count: 1, results: [{ messageId: 'in:11', media: 'photo' }] });
      expect(paths.at(-1)).toContain('media=photo&startAt=2026-11-09T10%3A00%3A00.000Z&before=2026-11-09T10%3A00%3A00.001Z');
    }
    off = true;
    const incomplete = await bearer(asker, url + 'keyword&q=shuttle&kind=app');
    expect(incomplete.body).toMatchObject({ partial: true, failedMachines: ['m2'], results: [], count: 0 });
  });

  it('lists a peer-only conversation but drops one deleted here before building the page', async () => {
    const res = await bearer(asker, '/mobile/conversations?scope=pool');
    expect(res.status).toBe(200);
    expect(res.body.pool.failed).toEqual([]);
    expect(res.body.conversations).toContainEqual(expect.objectContaining({ id: remote }));
    expect(JSON.stringify(res.body)).not.toContain(deleted);
    expect(paths).toEqual(['/mobile/conversations?limit=50']);
  });

  it('reads a peer-only message without claiming to have verified it here', async () => {
    const res = await bearer(asker, `/mobile/chat/app/${remote}/messages?scope=pool`);
    expect(res.status).toBe(200);
    expect(res.body.pool.failed).toEqual([]);
    expect(res.body.messages).toContainEqual(expect.objectContaining({ text: 'shuttle orbit update', originVerified: 'unknown' }));
    expect(paths).toEqual([`/mobile/chat/app/${remote}/messages?limit=100`]);
  });

  it('uses the signed route even when the listed address cannot receive credentials', async () => {
    listed = 'http://example.invalid';
    const res = await bearer(asker, '/mobile/conversations/search?q=shuttle&scope=pool');
    expect(res.body.failedMachines).toEqual([]);
    expect(res.body.results).toContainEqual(expect.objectContaining({ ref: `app:${remote}` }));
    expect(paths).toHaveLength(1);
  });

  it('returns no text when neither machine has the conversation', async () => {
    const res = await bearer(asker, `/mobile/chat/app/${crypto.randomUUID()}/messages?scope=pool`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'unknown-conversation' });
    expect(paths).toHaveLength(1);
  });

  it('names a switched-off peer', async () => {
    off = true;
    const res = await bearer(asker, '/mobile/conversations?scope=pool');
    expect(res.body.pool.failed).toEqual([{ machineId: 'm2', reason: 'off' }]);
  });

  it('keeps team list and search on this machine', async () => {
    for (const route of ['/mobile/conversations?scope=pool', '/mobile/conversations/search?q=weather&scope=pool']) {
      expect((await send(asker, member, 'GET', route)).status).toBe(200);
    }
    expect(paths).toEqual([]);
    expect(requests).toEqual([]);
  });

  it.each(['keyword', 'meaning'])('tells a team member who searches by %s that only this machine was searched, and nothing about the others', async mode => {
    const search = (q: string) => `/mobile/conversations/search?scope=pool&mode=${mode}&q=${q}`;
    const own = await send(asker, member, 'GET', search('weather'));
    expect(own.body).toMatchObject({ scope: 'machine', failedMachines: [] });
    expect(own.body.results).toContainEqual(expect.objectContaining({ ref: `app:${shared}` }));
    // The other machine holds these words; the answer neither shows nor counts them.
    const elsewhere = await send(asker, member, 'GET', search('shuttle'));
    expect(elsewhere.body).toMatchObject({ scope: 'machine', partial: false, failedMachines: [] });
    expect(JSON.stringify(elsewhere.body)).not.toContain('m2');
    expect(paths).toEqual([]);
    // The owner's search asks every machine and carries no such note.
    expect((await bearer(asker, search('weather'))).body).not.toHaveProperty('scope');
  });

  it('keeps a team member reading their own conversation on this machine', async () => {
    const res = await send(asker, member, 'GET', `/mobile/chat/app/${shared}/messages?scope=pool`);
    expect(res.status).toBe(200);
    expect(paths).toEqual([]);
    expect(requests).toEqual([]);
  });

  it('refuses a deleted conversation before a stale peer can answer', async () => {
    const res = await bearer(asker, `/mobile/chat/app/${deleted}/messages?scope=pool`);
    expect(res.status).toBe(404);
    expect(res.body.messages).toBeUndefined();
    expect(requests).toEqual([]);
  });

  it('refuses recursive scope without sending either a signed request or the local token', async () => {
    await expect(poolPeerFetch(undefined, { machineId: 'm2', url, kind: 'lan' }, '/mobile/conversations?limit=50&scope=pool',
      { headers: { Authorization: 'Bearer tok-1' } })).rejects.toThrow('query shape not allowed');
    expect(paths).toEqual([]);
    expect(requests).toEqual([]);
  });
});
