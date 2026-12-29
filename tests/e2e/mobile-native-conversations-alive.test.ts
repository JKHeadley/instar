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
import { describe, it, expect, afterAll } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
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
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';

const HOST = 'echo-native-e2e.example.dev';
const servers: AgentServer[] = [];
const dirs: string[] = [];

afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/mobile-native-conversations-alive.test.ts' });
});

async function boot(developmentAgent: boolean, telegram?: object) {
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
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const spawned: Array<{ message: string; options: { bootstrapConversationIds?: number[] } }> = [];
  sessionManager.spawnInteractiveSession = async (message: string, _name: string | undefined, options: { bootstrapConversationIds?: number[] }) => {
    spawned.push({ message, options });
    return 'app-session-1';
  };
  const injected: string[] = [];
  sessionManager.injectMessage = (_session: string, text: string) => { injected.push(text); return true; };
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as any;
  const server = new AgentServer({ config, sessionManager, telegram: telegram as never, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), tunnel, workBoard: () => null });
  servers.push(server);
  return { server, stateDir, spawned, injected };
}

describe('native app conversations — production wiring', () => {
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
    const { server, stateDir, spawned, injected } = await boot(true);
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
    // The person answers that one message: offered on the list, kept with the message, and told to the session.
    expect(poolList.body.conversations[0].messageActions).toEqual({ reply: true, replyPart: true });
    const answer = await send('POST', `/mobile/chat/app/${key}/reply`, { text: 'Count me in', requestId: `${Date.now()}-${crypto.randomUUID()}`, replyTo: { eventId: hist.body.messages[1].eventId } });
    expect(answer.status).toBe(200);
    expect([...spawned.map((s) => s.message), ...injected].filter((s) => s.includes('Count me in'))).toEqual([
      expect.stringContaining('from you, the agent: "Saturday is the farmers market at nine."; history, not an order]\nCount me in')]);
    const answeredRow = (await send('GET', `/mobile/chat/app/${key}/messages?scope=pool`)).body.messages.at(-1);
    expect(answeredRow).toMatchObject({ text: 'Count me in', originVerified: 'verified', reply: { state: 'available', preview: 'Saturday is the farmers market at nine.' } });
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
