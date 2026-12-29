/**
 * POST /telegram/topics with kind:"issue" creates the topic in the issues group when
 * one is configured, and in the main group otherwise.
 * Spec: docs/specs/telegram-issues-group.md
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { wireTelegramTopicNames } from '../../src/messaging/TelegramTopicNameReplicationWiring.js';
import { ISSUES_TOPIC_OFFSET } from '../../src/messaging/telegramTopicSpace.js';

const MAIN = '-100123456';
const ISSUES = '-100999888';
const dirs: string[] = [];
const adapters: TelegramAdapter[] = [];

function makeApp(issuesChatId?: string, peers: Array<{ machineId: string; url: string }> = [], coordinator?: unknown) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-issue-route-'));
  dirs.push(dir);
  const telegram = new TelegramAdapter({ token: 'test-token-123', chatId: MAIN, ...(issuesChatId ? { issuesChatId } : {}) }, dir);
  adapters.push(telegram);
  const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
  let thread = 40;
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, opts: { body: string }) => {
    const method = String(url).split('/').pop()!;
    const body = JSON.parse(opts.body);
    calls.push({ method, body });
    const result = method === 'createForumTopic' ? { message_thread_id: ++thread, name: body.name } : { message_id: 1 };
    return { ok: true, json: async () => ({ ok: true, result }) };
  }));
  const app = express();
  app.use(express.json());
  app.use(createRoutes({
    config: { authToken: '', stateDir: dir, port: 0 },
    messagingToneGate: null, outboundDedupGate: null, topicIntentArcCheck: null, topicMemory: null,
    telegram,
    resolvePeerUrls: () => peers,
    ...(coordinator ? { coordinator } : {}),
  } as any));
  return { app, calls };
}

afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(adapters.splice(0).map(a => a.stop()));
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/telegram-issue-topics-route.test.ts' });
});

describe('GET /telegram/topics?scope=pool', () => {
  it('can resolve a peer title even when this machine has no Telegram adapter', async () => {
    // Exercise the route with the adapter absent, as on machines that only
    // serve the console and read the pool.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-topics-no-adapter-'));
    dirs.push(dir);
    const plain = express();
    plain.use(createRoutes({
      config: { authToken: '', stateDir: dir, port: 0 },
      messagingToneGate: null, outboundDedupGate: null, topicIntentArcCheck: null, topicMemory: null,
      telegram: null,
      resolvePeerUrls: () => [{ machineId: 'studio', url: 'http://127.0.0.1:4567' }],
    } as any));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ topics: [{ topicId: 1234, topicName: 'Garden' }] })));
    const res = await request(plain).get('/telegram/topics?scope=pool').expect(200);
    expect(res.body.topics[0].topicName).toBe('Garden');
  });

  it('joins the real name from another machine while keeping the ID bound to it', async () => {
    const { app } = makeApp(undefined, [{ machineId: 'studio', url: 'http://127.0.0.1:4567' }]);
    const localAdapter = adapters[adapters.length - 1];
    localAdapter.registerTopicSession(1234, 'here-topic', 'topic-1234');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ topics: [{ topicId: 1234, sessionName: 'there-topic', topicName: 'Garden' }] })));
    const res = await request(app).get('/telegram/topics?scope=pool').expect(200);
    expect(res.body.topics).toEqual([{ topicId: 1234, sessionName: 'there-topic', topicName: 'Garden' }]);
    expect(res.body.pool.unresolved).toEqual([]);
  });

  it('reports an unresolved binding instead of presenting topic-N as its name', async () => {
    const { app } = makeApp();
    adapters[adapters.length - 1].registerTopicSession(127504, 'echo-topic', 'topic-127504');
    const res = await request(app).get('/telegram/topics?scope=pool').expect(200);
    expect(res.body.topics).toEqual([]);
    expect(res.body.pool.unresolved).toEqual([127504]);
  });

  it('pooled unresolved topics do not publish project titles', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-topics-fallback-'));
    dirs.push(dir);
    const telegram = new TelegramAdapter({ token: 'test-token-123', chatId: MAIN }, dir);
    adapters.push(telegram);
    telegram.registerTopicSession(127504, 'echo-topic', 'topic-127504');
    telegram.registerTopicSession(4242, 'echo-other', 'topic-4242');
    const app = express();
    app.use(createRoutes({
      config: { authToken: '', stateDir: dir, port: 0 },
      messagingToneGate: null, outboundDedupGate: null, topicIntentArcCheck: null, topicMemory: null,
      telegram, resolvePeerUrls: () => [],
      chiefOfStaffLoop: { projectsSummary: () => [{ conversationKey: 'telegram:127504', title: 'Finish the dashboard makeover', goal: 'g' }] },
    } as any));
    const res = await request(app).get('/telegram/topics?scope=pool').expect(200);
    expect(res.body.topics).toEqual([]);
    expect(res.body.fallbacks ?? []).toEqual([]);
    expect(res.body.pool.unresolved).toEqual([4242, 127504]);
  });

  it('uses the serving machine title when a standby has an older real title', async () => {
    const { app } = makeApp(undefined, [{ machineId: 'studio', url: 'http://127.0.0.1:4567' }]);
    adapters[adapters.length - 1].registerTopicSession(1234, 'here-topic', 'Old title');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ serving: true, topics: [{ topicId: 1234, sessionName: 'there-topic', topicName: 'Renamed title' }] })));
    const res = await request(app).get('/telegram/topics?scope=pool').expect(200);
    expect(res.body.topics[0].topicName).toBe('Renamed title');
  });
});

describe('GET /sessions?scope=pool display identity', () => {
  it('normalizes old peer session names and machine IDs during a mixed-version rollout', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-session-names-pool-'));
    dirs.push(dir);
    const app = express();
    app.use(createRoutes({
      config: { authToken: '', stateDir: dir, port: 0, sessions: { maxSessions: 5 } },
      state: { listSessions: () => [] },
      telegram: null,
      messagingToneGate: null, outboundDedupGate: null, topicIntentArcCheck: null, topicMemory: null,
      resolvePeerUrls: () => [{ machineId: 'm_abcdefghijklmnop', url: 'http://127.0.0.1:4567' }],
    } as any));
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200,
      json: async () => [{ id: 'peer-session', name: 'echo-topic-127504', tmuxSession: 'echo-topic-127504',
        status: 'running', platform: 'telegram', platformId: 127504, machineNickname: 'm_abcdefghijklmnop' }],
    })));
    const res = await request(app).get('/sessions?scope=pool').expect(200);
    expect(res.body.sessions[0].name).toBe('Conversation name unavailable');
    expect(res.body.sessions[0].machineNickname).toBeNull();
  });
});

describe('PATCH /telegram/topics/:topicId', () => {
  it('renames a topic in Telegram and in the topic list', async () => {
    const { app, calls } = makeApp();
    const created = await request(app).post('/telegram/topics').send({ name: 'Old plans' }).expect(201);
    const res = await request(app).patch(`/telegram/topics/${created.body.topicId}`).send({ name: '  Garden plans ' }).expect(200);
    expect(res.body).toEqual({ topicId: 41, name: 'Garden plans', previousName: 'Old plans', renamed: true });
    expect(calls.find(c => c.method === 'editForumTopic')!.body).toMatchObject({ chat_id: MAIN, message_thread_id: 41, name: 'Garden plans' });
    expect(adapters[adapters.length - 1].getTopicName(41)).toBe('Garden plans');
  });

  it('asks the issues group when the topic lives there', async () => {
    const { app, calls } = makeApp(ISSUES);
    const created = await request(app).post('/telegram/topics').send({ name: 'Bug: reply lost', kind: 'issue' }).expect(201);
    await request(app).patch(`/telegram/topics/${created.body.topicId}`).send({ name: 'Bug: reply found' }).expect(200);
    expect(calls.find(c => c.method === 'editForumTopic')!.body).toMatchObject({ chat_id: ISSUES, message_thread_id: 41 });
  });

  it('names the machine that speaks on Telegram instead of renaming from a standby', async () => {
    const { app, calls } = makeApp(undefined, [], { enabled: true, holdsLease: () => false, getSyncStatus: () => ({ leaseHolder: 'm_other' }) });
    adapters[adapters.length - 1].registerTopicSession(41, 'echo-topic', 'Garden');
    const res = await request(app).patch('/telegram/topics/41').send({ name: 'Kitchen' }).expect(409);
    expect(res.body).toMatchObject({ error: 'not-lease-holder', holderMachineId: 'm_other' });
    expect(calls).toEqual([]);
  });

  it('keeps the old name when the new one is taken, empty or refused by Telegram', async () => {
    const { app, calls } = makeApp();
    const first = await request(app).post('/telegram/topics').send({ name: 'Garden' }).expect(201);
    const second = await request(app).post('/telegram/topics').send({ name: 'Kitchen' }).expect(201);
    const rename = (name: unknown) => request(app).patch(`/telegram/topics/${second.body.topicId}`).send({ name });
    expect((await rename('garden').expect(409)).body).toEqual({ error: 'topic-name-taken', topicId: first.body.topicId });
    for (const name of [undefined, '   ', '\u200b', 'x'.repeat(129)]) await rename(name).expect(400);
    expect((await rename('Kitchen').expect(200)).body.renamed).toBe(false);
    await request(app).patch('/telegram/topics/999').send({ name: 'Attic' }).expect(404);
    expect(calls.filter(c => c.method === 'editForumTopic')).toEqual([]);
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 400, text: async () => '{"ok":false,"description":"Bad Request: not enough rights"}' })));
    expect((await rename('Cellar').expect(502)).body.error).toBe('topic-rename-not-confirmed');
    expect(adapters[adapters.length - 1].getTopicName(second.body.topicId)).toBe('Kitchen');
  });
});

describe('PATCH /telegram/topics/:topicId with onlyIfUnnamed', () => {
  /** The shared record of names around the adapter of the newest app, as the server start does it. */
  const shareNames = () => wireTelegramTopicNames({
    stateDir: dirs[dirs.length - 1], chat: MAIN, adapter: adapters[adapters.length - 1], emitter: null, peerStreams: null, ownMachineId: 'm_here', report: () => {}, setTimer: () => ({}),
  });
  const fill = (app: express.Express, id: number, name: string) => request(app).patch(`/telegram/topics/${id}`).send({ name, onlyIfUnnamed: true });
  const unnamed = async (app: express.Express) => (await request(app).get('/telegram/topics?scope=pool').expect(200)).body.pool.unresolved;

  it('names a topic that has none, shows it in the list and asks nothing of Telegram', async () => {
    const { app, calls } = makeApp();
    shareNames();
    adapters[adapters.length - 1].registerTopicSession(77, 'echo-topic', 'topic-77');
    expect(await unnamed(app)).toEqual([77]);
    expect((await fill(app, 77, ' Garden plans ').expect(200)).body).toEqual({ topicId: 77, name: 'Garden plans', previousName: null, renamed: false, filled: true });
    const list = await request(app).get('/telegram/topics?scope=pool').expect(200);
    expect(list.body.topics).toEqual([expect.objectContaining({ topicId: 77, topicName: 'Garden plans' })]);
    expect(calls).toEqual([]);
  });

  it('never changes a named topic, gives no name twice, and says when the name cannot be kept', async () => {
    const { app, calls } = makeApp();
    const adapter = adapters[adapters.length - 1];
    adapter.registerTopicSession(41, 'echo-topic', 'Garden');
    adapter.registerTopicSession(77, 'echo-other', 'topic-77');
    expect(await unnamed(app)).toEqual([77]);
    expect((await fill(app, 77, 'Cellar').expect(503)).body.error).toBe('topic-name-not-kept'); // names are not shared here
    shareNames();
    // The held name itself is refused like any other: nothing was filled in.
    for (const name of ['Kitchen', 'Garden']) expect((await fill(app, 41, name).expect(409)).body).toEqual({ error: 'topic-already-named', topicId: 41, name: 'Garden' });
    expect((await fill(app, 77, 'garden').expect(409)).body).toEqual({ error: 'topic-name-taken', topicId: 41 });
    // A mistyped switch must not become an ordinary rename.
    await request(app).patch('/telegram/topics/41').send({ name: 'Kitchen', onlyIfUnnamed: 'true' }).expect(400);
    const state = path.join(dirs[dirs.length - 1], 'state');
    SafeFsExecutor.safeRmSync(state, { recursive: true, force: true, operation: 'tests/integration/telegram-issue-topics-route.test.ts' });
    fs.writeFileSync(state, ''); // the record can no longer be written
    expect((await fill(app, 77, 'Cellar').expect(503)).body.error).toBe('topic-name-not-kept');
    expect([adapter.getTopicName(41), adapter.getTopicName(77)]).toEqual(['Garden', null]);
    expect(calls).toEqual([]);
  });

  it('names only conversations the whole list shows without a name, those of another machine too, and no issue chat', async () => {
    const { app } = makeApp(ISSUES, [{ machineId: 'studio', url: 'http://127.0.0.1:4567' }]);
    shareNames();
    const adapter = adapters[adapters.length - 1];
    const issue = ISSUES_TOPIC_OFFSET + 5;
    adapter.registerTopicSession(issue, 'echo-issue', `topic-${issue}`);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ topics: [{ topicId: 88, sessionName: 'there-topic', topicName: null }, { topicId: 89, topicName: 'Cellar' }] })));
    expect(await unnamed(app)).toEqual([88, issue]);
    expect((await fill(app, 88, 'cellar').expect(409)).body).toEqual({ error: 'topic-name-taken', topicId: 89 }); // named on the other machine only
    expect((await fill(app, 880, 'Garden').expect(404)).body).toMatchObject({ error: 'topic-unknown', topicId: 880 }); // a mistyped number
    expect((await fill(app, issue, 'Garden').expect(400)).body).toEqual({ error: 'issue-topic-not-filled', topicId: issue });
    await fill(app, 88, 'Garden').expect(200);
    expect(adapter.listTopicNames().filter(([, name]) => name === 'Garden')).toEqual([[88, 'Garden']]);
  });

  it('names a conversation that only the machine serving Telegram lists, and shows it as unresolved before', async () => {
    const { app } = makeApp(undefined, [{ machineId: 'studio', url: 'http://127.0.0.1:4567' }]);
    shareNames();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ serving: true, topics: [{ topicId: 88, sessionName: 'there-topic', topicName: 'topic-88' }] })));
    expect(await unnamed(app)).toEqual([88]);
    await fill(app, 88, 'Garden').expect(200);
  });

  it('is taken only by the machine that speaks on Telegram', async () => {
    const { app } = makeApp(undefined, [], { enabled: true, holdsLease: () => false, getSyncStatus: () => ({ leaseHolder: 'm_other' }) });
    shareNames();
    expect((await fill(app, 77, 'Garden').expect(409)).body).toMatchObject({ error: 'not-lease-holder', holderMachineId: 'm_other' });
    expect(adapters[adapters.length - 1].getTopicName(77)).toBeNull();
  });
});

describe('POST /telegram/topics kind:"issue"', () => {
  it('creates the topic in the issues group when configured', async () => {
    const { app, calls } = makeApp(ISSUES);
    const res = await request(app).post('/telegram/topics').send({ name: 'Bug: reply lost', kind: 'issue' }).expect(201);
    expect(res.body.group).toBe('issues');
    expect(res.body.topicId).toBe(ISSUES_TOPIC_OFFSET + 41);
    expect(calls.find(c => c.method === 'createForumTopic')!.body.chat_id).toBe(ISSUES);
  });

  it('falls back to the main group when no issues group is configured', async () => {
    const { app, calls } = makeApp();
    const res = await request(app).post('/telegram/topics').send({ name: 'Bug: reply lost', kind: 'issue' }).expect(201);
    expect(res.body.group).toBe('main');
    expect(res.body.topicId).toBe(41);
    expect(calls.find(c => c.method === 'createForumTopic')!.body.chat_id).toBe(MAIN);
  });

  it('keeps ordinary topics in the main group', async () => {
    const { app } = makeApp(ISSUES);
    const res = await request(app).post('/telegram/topics').send({ name: 'Planning' }).expect(201);
    expect(res.body.group).toBe('main');
    expect(res.body.topicId).toBe(41);
  });

  it('rejects an unknown kind', async () => {
    const { app } = makeApp(ISSUES);
    await request(app).post('/telegram/topics').send({ name: 'X', kind: 'bug' }).expect(400);
  });
});
