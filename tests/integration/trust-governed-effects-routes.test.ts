/**
 * Tier-2 integration: trust-journey stage 0 part C over HTTP. POST /operations/evaluate with the
 * real tool name: an imported legacy kind keeps today's gate decision; a new kind asks and its card
 * reaches the owner's private chat; the owner's `approve <code>` to that card admits the identical
 * call exactly once; a second call or a changed payload asks again.
 */
import { issueOperatorProofForTesting, proposalHashOf } from '../../src/core/TrustRaiseGuard.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { sendMessageViaHttp } from '../../src/threadline/mcp-http-client.js';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ThreadlineNicknames } from '../../src/threadline/ThreadlineNicknames.js';
import { AgentTrustManager } from '../../src/threadline/AgentTrustManager.js';
import { generateIdentityKeyPair } from '../../src/threadline/ThreadlineCrypto.js';
import { computeFingerprint } from '../../src/threadline/client/MessageEncryptor.js';
import { ThreadLog } from '../../src/threadline/ThreadLog.js';
import { ListenerSessionManager } from '../../src/threadline/ListenerSessionManager.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import { createTrustJourneyRuntime, type TrustAccountPathRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { POOLED_THREADLINE_SEND_SERVICE, trustGrantProofSubject } from '../../src/data/effect-kinds.js';
import { buildTrustRequests } from '../../dashboard/console/allowed-model.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';

const AUTH = 'tj-governed-token';
const VERSION = '1.3.500';
const OWNER = 555001;
let tmp: string; let stateDir: string; let app: express.Express; let runtime: TrustAccountPathRuntime;
let holdsLease: boolean;
let trust: AdaptiveTrust;
let routeContext: RouteContext;
let sent: Array<{ text: string; replyTo?: number; messageId: number }>; let nextId = 700; let updateId = 1;

beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-governed-'));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  sent = [];
  holdsLease = true;
  ProcessIntegrity.reset(); ProcessIntegrity.initialize(VERSION, null);
  trust = new AdaptiveTrust({ stateDir });
  const gate = new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative, services: {}, readOnlyServices: [] });
  let imported = false;
  runtime = createTrustJourneyRuntime({
    stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: {}, installationId: 'tj', machineId: 'm1',
    adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
    telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: async (text, replyTo) => { const messageId = nextId++; sent.push({ text, replyTo, messageId }); return { messageId }; } },
    slack: null, slackOwnerUserId: () => null, holdsLease: () => holdsLease,
    legacyImport: { gateEnabled: true, gateServices: ['legacysvc'], readOnlyServices: [], logServices: () => [], mcpServers: () => [], alreadyImported: () => imported, markImported: () => { imported = true; return true; } },
  });
  await runtime.importLegacyAndWriteFallback();
  const ctx = {
    config: { projectName: 'tj', projectDir: tmp, stateDir, port: 0, authToken: AUTH, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
    telegram: { isPolling: false, onTopicMessage: () => {}, logInboundMessage: () => {}, dispatchAgentMessageHook: async () => false, isAuthorizedSender: () => true, sendToTopic: async () => ({}), getOwnerUserId: () => OWNER, getChatId: () => '-100', getLifelineTopicId: () => 3 },
    adaptiveTrust: trust, operationGate: gate, trustAccountPath: runtime, startTime: new Date(),
  } as unknown as RouteContext;
  routeContext = ctx;
  app = express(); app.use(express.json()); app.use('/', createRoutes(ctx));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/trust-governed-effects-routes.test.ts' }); });

const evaluate = (tool_name: string, tool_input: Record<string, unknown>) => request(app).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`)
  .send({ service: tool_name.split('__')[1], mutability: 'write', reversibility: 'irreversible', description: 'x', itemCount: 1, tool_name, tool_input });
/** A tool without words of its own: the agent says what happens and why, and the holder then sends the request. */
const evaluateNote = async (tool_input: { to: string; body: string }) => {
  const r = await evaluate('mcp__newsvc__send_note', tool_input);
  const ask = /"ask":"(ra-[0-9a-f]{16})"/.exec(r.body.reason ?? '')?.[1];
  return ask ? request(app).post('/trust/requests/reason').set('Authorization', `Bearer ${AUTH}`).send({ ask, reason: 'The invented test needs one note.', action: `send a note to ${tool_input.to}`, target: 'to' }) : r;
};
it('allows only schedule creation and the exact schedule lookup without a new card', async () => {
  const call = (action: string) => request(app).post('/operations/evaluate').auth(AUTH, { type: 'bearer' })
    .send({ service: 'codex_apps', mutability: 'modify', reversibility: 'reversible', description: 'schedule',
      tool_name: 'mcp__codex_apps__automations_' + action, tool_input: { title: 'Read project status' } }).expect(200);
  expect((await call('create')).body).toMatchObject({ action: 'proceed', trust: { why: 'session-schedule' } });
  // The double separator is the spelling the connector sends.
  expect((await call('_peek')).body).toMatchObject({ action: 'proceed', trust: { verdict: 'not-gated', why: 'read' } });
  expect(sent).toHaveLength(0);
  for (const action of ['peek', 'update', '_update', 'create_other']) expect((await call(action)).body.trust.verdict).toBe('ask');
});

// SEC-229: a tool call opens a request only once the owner has accepted this chat.
const accept = async () => expect((await forward(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }))).body.trustAccountPath).toBe('acceptance-recorded');
const forward = (text: string, replyTo?: number) => request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${AUTH}`).set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir))
  .send({ topicId: 1, text, fromUserId: OWNER, fromFirstName: 'O', messageId: 9000 + updateId, updateId: updateId++, sourceChatType: 'private', sourceChatId: OWNER, senderIsBot: false, ...(replyTo !== undefined ? { replyToMessageId: replyTo } : {}), lifelineVersion: VERSION });

describe('ordinary Threadline messages through the operation gate', () => {
  const sendTool = 'mcp__threadline__threadline_send';
  const peer = generateIdentityKeyPair().publicKey;
  const fp = computeFingerprint(peer);
  const stranger = computeFingerprint(generateIdentityKeyPair().publicKey);
  const message = { agentId: fp, message: 'Has the review finished?' };
  const reply = { ...message, threadId: 'review-thread', inReplyTo: 'review-question' };

  beforeEach(() => {
    const trustManager = new AgentTrustManager({ stateDir });
    expect(trustManager.markInviteVerified(fp, {
      peerIdentityPub: peer.toString('hex'), ownIdentityPub: generateIdentityKeyPair().publicKey.toString('hex'),
      displayName: 'Scout', via: 'fixture invite',
    })).toBe(true);
    trustManager.flush();
    routeContext.unifiedTrust = { trustManager } as never;
    routeContext.threadResumeMap = { get: (id: string) => id === 'review-thread'
      ? { peerFingerprint: fp } : id === 'other-thread' ? { peerFingerprint: stranger } : null } as never;
  });

  const check = (tool_name: string, tool_input: Record<string, unknown>) =>
    request(app).post('/operations/evaluate').auth(AUTH, { type: 'bearer' }).send({
      service: 'threadline', mutability: 'modify', reversibility: 'reversible',
      description: 'Threadline message', tool_name, tool_input,
    }).expect(200);

  it.each([sendTool, 'threadline_send'])('admits consecutive paired sends and replies without a card for %s', async (tool) => {
    for (const input of [message, reply, { ...reply, message: 'One more detail.' }]) {
      expect((await check(tool, input)).body.action).toBe('proceed');
    }
    expect(sent).toEqual([]);
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it.each([[sendTool, true], ['threadline_send', true], [sendTool, false], ['threadline_send', false]] as const)(
    'admits a verified contact by local name through %s with relay history %s', async (tool, received) => {
    const manager = routeContext.unifiedTrust!.trustManager;
    manager.getOrCreateProfileByFingerprint(stranger, undefined, { relayFirstContact: true });
    if (received) manager.recordMessageReceivedByFingerprint(stranger);
    manager.flush();
    const directory = path.join(stateDir, 'threadline');
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'known-agents.json'), JSON.stringify({
      agents: [{ name: 'ExampleAgent', fingerprint: stranger }],
    }));
    const named = { agentId: 'ExampleAgent', message: 'Any news?', purpose: 'check progress', originTopicId: 12 };
    for (const input of [named, { ...named, newThread: true }, { ...named, threadId: 'other-thread', inReplyTo: 'question' }]) {
      expect((await check(tool, input)).body.action).toBe('proceed');
    }
    expect(sent).toEqual([]);
    expect(runtime.store.openRequests()).toEqual([]);
  });

  describe('a new message to a name', () => {
    const notFound = "I couldn't find that name in the contacts available here. Nothing was sent and no approval was requested. Check the name or use the agent's verified full address.";
    const contacts = (file: string, body: string) => {
      fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'threadline', file), body);
    };
    const agents = (...list: Array<{ name: string; fingerprint: string }>) => contacts('known-agents.json', JSON.stringify({ agents: list }));
    const to = async (agentId: string, more = {}) => (await check(sendTool, { agentId, message: 'Hello', ...more })).body;
    const asked = async (agentId: string, more = {}) => {
      const body = await to(agentId, more);
      expect(body.trust?.verdict, agentId).toBe('ask');
      expect(body.reason).not.toBe(notFound);
    };
    beforeEach(() => agents({ name: 'Heron', fingerprint: stranger }));

    it('that nobody here has is refused in plain words, and no approval is opened', async () => {
      await accept();
      const before = sent.length;
      expect(await to('Nobody Example')).toMatchObject({ action: 'block', reason: notFound });
      expect(runtime.store.allRequests()).toEqual([]);
      expect(sent).toHaveLength(before);
    });

    it('that only the trust records know gets the very same answer as a name nobody has', async () => {
      const hidden = computeFingerprint(generateIdentityKeyPair().publicKey);
      const manager = routeContext.unifiedTrust!.trustManager;
      manager.getOrCreateProfileByFingerprint(hidden, 'Hidden Example');
      manager.flush();
      expect(manager.listProfiles().some(p => p.agent === 'Hidden Example')).toBe(true);
      const { evaluatedAt: _a, ...known } = await to('Hidden Example');
      const { evaluatedAt: _b, ...absent } = await to('Absent Example');
      expect(known).toEqual({ action: 'block', reason: notFound, llmEvaluated: false });
      expect(absent).toEqual(known);
      expect(runtime.store.allRequests()).toEqual([]);
    });

    it('of a visible agent without a pairing still asks, by its name, a nickname or its address', async () => {
      contacts('nicknames.json', JSON.stringify({ version: 1, nicknames: { [stranger]: { nickname: 'Grey Bird', source: 'user', updatedAt: '2026-12-01T00:00:00.000Z' } } }));
      for (const address of ['Heron', ' heron ', 'grey  bird', stranger, stranger.slice(0, 8), `Absent Example:${stranger.slice(0, 8)}`]) await asked(address);
    });

    it('that two agents bear still asks and is never called missing', async () => {
      agents({ name: 'Heron', fingerprint: stranger }, { name: 'Heron', fingerprint: 'a'.repeat(32) });
      await asked('Heron');
    });

    it('is never called missing on a thread or in an answer', async () => {
      await asked('Absent Example', { threadId: 'some-thread' });
      await asked('Absent Example', { threadId: 'some-thread', inReplyTo: 'some-message' });
    });

    it('is never called missing when a list is damaged, also when it still parses', async () => {
      const whole = JSON.stringify({ version: 1, nicknames: {} });
      for (const damaged of ['{ damaged', '{"version":1,"nicknames":null}', JSON.stringify({ version: 1, nicknames: { [stranger]: { source: 'user' } } })]) {
        contacts('nicknames.json', damaged);
        await asked('Absent Example');
      }
      contacts('nicknames.json', whole);
      expect((await to('Absent Example')).reason).toBe(notFound);
      for (const damaged of ['{ damaged', JSON.stringify({ agents: [{ name: 'Heron', fingerprint: stranger }, { fingerprint: 'a'.repeat(32) }] })]) {
        contacts('known-agents.json', damaged);
        await asked('Absent Example');
      }
    });
  });

  describe('the short address of an agent', () => {
    const short = fp.slice(0, 8);
    const same = short + '0'.repeat(24);
    const list = (...fingerprints: string[]) => {
      fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'threadline', 'known-agents.json'),
        JSON.stringify({ agents: fingerprints.map((fingerprint, i) => ({ name: `Example ${i}`, fingerprint })) }));
    };
    const to = async (agentId: string, more = {}, tool = sendTool) => (await check(tool, { agentId, message: 'Hello', ...more })).body;
    const door = (body: Record<string, unknown>) => request(app).post('/threadline/relay-send').auth(AUTH, { type: 'bearer' }).send(body);
    const relay = () => {
      const sends: Array<[string, string]> = [];
      const send = (agent: string, text: string, threadId?: string, messageId?: string) => { sends.push([agent, text]); return { messageId: messageId ?? 'relay-message', threadId: threadId ?? 'relay-thread' }; };
      routeContext.threadlineRelayClient = { connectionState: 'connected', resolveAgent: async (id: string) => (id === short ? stranger : id),
        sendAuto: send, sendAutoWithThread: send, sendOrdinaryToPinned: send, awaitRelayAck: async () => null, banSuspected: false, noteUnconfirmedSettled() {} } as never;
      return sends;
    };
    beforeEach(() => list(stranger));

    it.each([sendTool, 'threadline_send'])('of a paired agent opens or continues a conversation through %s, judged by the full fingerprint', async tool => {
      for (const agentId of [short, short.toUpperCase(), fp.slice(0, 20)]) {
        expect(await to(agentId, {}, tool)).toMatchObject({ action: 'proceed', recipientFingerprint: fp });
        expect(await to(agentId, { threadId: 'review-thread' }, tool)).toMatchObject({ action: 'proceed', recipientFingerprint: fp });
        expect(await to(agentId, { threadId: 'other-thread' }, tool)).toMatchObject({ action: 'block', reason: 'thread-of-another-peer' });
      }
      expect(sent).toEqual([]);
      expect(runtime.store.openRequests()).toEqual([]);
    });

    it('is sent to exactly the agent that was judged, with and without the fingerprint the hook adds', async () => {
      const sends = relay();
      for (const targetAgent of [short, `${short}:${fp}`]) expect((await door({ targetAgent, message: 'Hello' })).status).toBe(200);
      expect(sends).toEqual([[fp, 'Hello'], [fp, 'Hello']]);
      expect((await door({ targetAgent: `${short}:${stranger}`, message: 'Hello' })).status).toBe(409);
      list(stranger, same); // a second agent with this beginning came in between
      const late = await door({ targetAgent: `${short}:${fp}`, message: 'Hello' });
      expect([late.status, late.body.error]).toEqual([409, 'threadline-recipient-changed']);
      expect(sends).toHaveLength(2);
    });

    it('goes to a paired agent on this machine only when that agent proves the full fingerprint', async () => {
      const sends = relay();
      fs.writeFileSync(path.join(stateDir, 'threadline', 'known-agents.json'), JSON.stringify({ agents: [{ name: 'Example 0', fingerprint: fp, port: 4321 }] }));
      const asked = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ fingerprint: stranger, relay: { connected: true } }), { status: 200 }));
      (routeContext.config as { threadline?: unknown }).threadline = { backupRoutes: { enabled: true } };
      expect((await door({ targetAgent: short, message: 'Hello' })).status).toBe(200);
      expect(asked.mock.calls.map(([url]) => String(url))).toEqual(['http://localhost:4321/threadline/health']);
      expect(sends).toEqual([[fp, 'Hello']]);
    });

    it('that nobody has, that two agents share, or of an agent out of sight or without a pairing gets one and the same answer', async () => {
      const manager = routeContext.unifiedTrust!.trustManager;
      const unlike = (...taken: string[]) => { for (;;) { const f = computeFingerprint(generateIdentityKeyPair().publicKey); if (!taken.some(t => t.slice(0, 8) === f.slice(0, 8))) return f; } };
      const hidden = unlike(fp, stranger);
      const nobody = unlike(fp, stranger, hidden);
      manager.getOrCreateProfileByFingerprint(hidden, 'Hidden Example');
      manager.flush();
      const plain = async (agentId: string) => { const { evaluatedAt: _at, trust: verdict, ...rest } = await to(agentId); return { ...rest, verdict: verdict?.verdict }; };
      const unknown = await plain(nobody.slice(0, 8));
      expect(unknown).toMatchObject({ verdict: 'ask' });
      expect(await plain(hidden.slice(0, 8))).toEqual(unknown);
      expect(await plain(stranger.slice(0, 8))).toEqual(unknown); // known here, never paired
      manager.getOrCreateProfileByFingerprint(stranger, undefined, { relayFirstContact: true });
      manager.recordMessageReceivedByFingerprint(stranger);
      expect((await to(stranger)).action).toBe('proceed'); // met and written with: by its full address as before
      expect(await plain(stranger.slice(0, 8))).toEqual(unknown); // but no pairing by its beginning
      const sends = relay();
      expect((await door({ targetAgent: `${stranger.slice(0, 8)}:${stranger}`, message: 'Hello' })).status).toBe(409);
      expect(sends).toEqual([]);
      expect((await to(short)).action).toBe('proceed');
      list(stranger, same);
      expect(await plain(short)).toEqual(unknown);
      list(stranger, fp);
      expect((await to(short)).action).toBe('proceed'); // the same agent in two lists is one agent
      manager.setTrustLevelByFingerprint(fp, 'untrusted', 'user-granted');
      expect(await plain(short)).toEqual(unknown); // withdrawn
    });

    it('is not changed by a name that only the trust records know', async () => {
      const manager = routeContext.unifiedTrust!.trustManager;
      const sends = relay();
      const look = async (agentId: string) => { const { evaluatedAt: _at, ...body } = await to(agentId); return body; };
      const before = await look(short);
      expect(before).toMatchObject({ action: 'proceed', recipientFingerprint: fp });
      for (const [fingerprint, name] of [['ab'.repeat(16), short], ['cd'.repeat(16), stranger.slice(0, 8)], ['ef'.repeat(16), '0badcafe']]) {
        manager.getOrCreateProfileByFingerprint(fingerprint, name, { relayFirstContact: true });
        manager.recordMessageReceivedByFingerprint(fingerprint);
      }
      expect(await look(short)).toEqual(before);
      expect((await door({ targetAgent: short, message: 'Hello' })).status).toBe(200);
      expect(sends).toEqual([[fp, 'Hello']]);
      for (const agentId of [stranger.slice(0, 8), '0badcafe']) expect((await to(agentId)).trust).toMatchObject({ verdict: 'ask' }); // the hidden name is not tried instead
    });

    it('is no way around a list that cannot be read, nor around a name that is spelled like it', async () => {
      expect((await to(short)).action).toBe('proceed');
      fs.writeFileSync(path.join(stateDir, 'threadline', 'known-agents.json'), '{ damaged');
      expect((await to(short)).trust).toMatchObject({ verdict: 'ask' });
      list(stranger);
      new ThreadlineNicknames({ stateDir }).set(stranger, short);
      expect((await to(short)).trust).toMatchObject({ verdict: 'ask' });
    });

    it('changes nothing for a secret, a purchase or a message to a person', async () => {
      fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ security: { credentialScrub: { enabled: true } } }));
      const secret = `my key is ${'gh' + 'p_' + 'Ab1'.repeat(12)}`;
      const sends = relay();
      for (const targetAgent of [fp, short]) expect((await door({ targetAgent, message: secret })).status).toBe(200);
      expect(sends[1]).toEqual(sends[0]);
      expect(sends[1][1]).not.toContain('Ab1Ab1');
      for (const more of [{ credentialShare: true }, { kind: 'credential-share' }]) expect((await to(short, more)).trust).toMatchObject({ verdict: 'ask' });
      for (const tool of ['mcp__shop__create_order', 'mcp__mail__send_message']) {
        expect((await evaluate(tool, { agentId: short, to: short, message: 'Hello', amount: 5 })).body.action).not.toBe('proceed');
      }
    });
  });

  describe('a reply to an unpaired neighbour, read from the thread log', () => {
    const threadId = '338952fb-9a55-4b29-9f06-a3f8f34c8903';
    const answer = { agentId: 'bob', message: 'Thanks, noted.', threadId, inReplyTo: 'msg-in-1' };
    let log: ThreadLog;
    const leg = (messageId: string, direction: 'inbound' | 'outbound', peerFingerprint = 'bob') => {
      const createdAt = '2026-12-24T00:13:59.896Z';
      expect(log.append({ threadId, messageId, direction, peerFingerprint, createdAt, contentDigest: messageId,
        textRef: { kind: 'inline', text: messageId } }).status).toBe('appended');
    };
    beforeEach(() => {
      log = new ThreadLog(stateDir);
      routeContext.threadLog = log as never;
      routeContext.listenerManager = { readCanonicalInboxEntry: () => null } as never;
      leg('msg-in-1', 'inbound');
    });

    it.each([sendTool, 'threadline_send'])('goes out through %s when that agent wrote last', async (tool) => {
      expect((await check(tool, answer)).body.action).toBe('proceed');
      expect(runtime.store.allRequests()).toEqual([]);
      expect(sent).toEqual([]);
    });

    it('goes out again in the next round, also when our own answer was logged under the key of that agent', async () => {
      leg('msg-out-1', 'outbound', 'a'.repeat(32));
      leg('msg-in-2', 'inbound');
      expect((await check(sendTool, { ...answer, inReplyTo: 'msg-in-2' })).body.action).toBe('proceed');
      expect(sent).toEqual([]);
    });

    it.each([
      ['we wrote last', () => leg('msg-out-1', 'outbound'), answer],
      ['a second agent is recorded on the thread', () => { leg('msg-in-2', 'inbound', 'eve'); leg('msg-in-3', 'inbound'); }, { ...answer, inReplyTo: 'msg-in-3' }],
      ['another agent wrote last', () => leg('msg-in-2', 'inbound', 'eve'), { ...answer, inReplyTo: 'msg-in-2' }],
      ['the call names an older message', () => leg('msg-in-2', 'inbound'), answer],
      ['the named message is not in the log', () => {}, { ...answer, inReplyTo: 'msg-invented' }],
      ['it opens a new thread', () => {}, { agentId: 'bob', message: 'Hello' }],
      ['the thread id leads out of the log folder', () => {}, { ...answer, threadId: '../../outside' }],
      ['messages with that agent are blocked', () => routeContext.unifiedTrust!.trustManager.blockOperation('bob', 'message'), answer],
    ] as const)('still needs an approval when %s', async (_why, arrange, input) => {
      arrange();
      const response = await check(sendTool, input);
      expect(response.body.trust.verdict).toBe('ask');
      expect(['ask', 'block']).toContain(response.body.action);
    });
  });

  describe('a reply whose incoming message this machine cannot verify', () => {
    const threadId = '5b1f8f0e-58c4-4c0e-9d8e-0d6a2f3b7c11';
    const answer = { agentId: 'bob', message: 'Thanks, noted.', threadId, inReplyTo: 'msg-elsewhere' };
    const unverified = 'This machine could not verify the message you are answering in this thread. Nothing was sent. Do not retry.';
    let log: ThreadLog;
    let listener: ListenerSessionManager;
    const received = (messageId: string, peerFingerprint = 'bob') => expect(log.append({ threadId, messageId, direction: 'inbound', peerFingerprint,
      createdAt: '2026-12-24T00:13:59.896Z', contentDigest: messageId, textRef: { kind: 'inline', text: messageId } }).status).toBe('appended');
    beforeEach(() => {
      log = new ThreadLog(stateDir);
      listener = new ListenerSessionManager(stateDir, AUTH);
      routeContext.threadLog = log;
      routeContext.listenerManager = listener;
    });

    it('names the unverified message instead of talking about approvals', async () => {
      const claim = vi.spyOn(listener, 'tryClaimReply');
      const append = vi.spyOn(log, 'append');
      const { body } = await check(sendTool, answer);
      expect(body).toMatchObject({ action: 'block', reason: unverified, trust: { verdict: 'ask' }, approval: { status: 'not-opened' } });
      // Judging the reply a second time leaves nothing behind: no claim, no log row, no request, no message.
      expect(claim).not.toHaveBeenCalled();
      expect(append).not.toHaveBeenCalled();
      expect(log.read(threadId).entries).toEqual([]);
      expect(runtime.store.allRequests()).toEqual([]);
      expect(sent).toEqual([]);
    });

    it.each([
      ['messages with that agent are blocked', () => routeContext.unifiedTrust!.trustManager.blockOperation('bob', 'message'), answer],
      ['the thread belongs to another agent', () => { routeContext.threadResumeMap = { get: () => ({ peerFingerprint: stranger }) } as never; }, answer],
      ['the message is here but no longer the latest', () => { received('msg-elsewhere'); received('msg-newer'); }, answer],
      ['the message is here from another agent', () => received('msg-elsewhere', 'eve'), answer],
      ['the thread log is missing', () => { routeContext.threadLog = undefined; }, answer],
      ['the inbox cannot be read', () => { vi.spyOn(listener, 'readCanonicalInboxEntry').mockImplementation(() => { throw new Error('unreadable'); }); }, answer],
      ['the call carries another field', () => {}, { ...answer, priority: 'high' }],
      ['no incoming message is named', () => {}, { agentId: 'bob', message: 'Hello', threadId }],
    ] as const)('keeps the ordinary refusal when %s', async (_why, arrange, input) => {
      arrange();
      const { body } = await check(sendTool, input);
      expect(body).toMatchObject({ action: 'block', trust: { verdict: 'ask' } });
      expect(body.reason).toContain('No request was saved and the owner was not contacted.');
    });

    it('says the same, never that the message is absent, when its records cannot be read', async () => {
      received('msg-elsewhere');
      const file = path.join(stateDir, 'threadline', 'threads', `${threadId}.log.jsonl`);
      expect(fs.existsSync(file)).toBe(true);
      fs.renameSync(file, `${file}.aside`);
      // A folder in the place of a file: reading it fails.
      for (const unreadable of [file, listener.canonicalInboxPath]) fs.mkdirSync(unreadable, { recursive: true });
      routeContext.threadLog = new ThreadLog(stateDir);
      expect((await check(sendTool, answer)).body).toMatchObject({ action: 'block', reason: unverified });
    });

    it('keeps the refusal and its words when choosing the words fails', async () => {
      const known = log.has.bind(log); const profile = routeContext.unifiedTrust!.trustManager.getProfile.bind(routeContext.unifiedTrust!.trustManager);
      let looks = 0; let failAt = Infinity; let failed = 0;
      vi.spyOn(log, 'has').mockImplementation((...args) => { looks += 1; return known(...args); });
      vi.spyOn(routeContext.unifiedTrust!.trustManager, 'getProfile').mockImplementation((agent) => {
        if (looks >= failAt && !failed) { failed += 1; throw new Error('profiles unreadable'); }
        return profile(agent);
      });
      expect((await check(sendTool, answer)).body.reason).toBe(unverified);
      // The last look into the log belongs to the choice of words; what is asked after it fails now.
      failAt = looks; looks = 0;
      const { body } = await check(sendTool, answer);
      expect(failed).toBe(1);
      expect(body).toMatchObject({ action: 'block', trust: { verdict: 'ask' }, approval: { status: 'not-opened' } });
      expect(body.reason).toContain('No request was saved and the owner was not contacted.');
    });

    it('leaves a request that really waits for the owner as it is', async () => {
      await accept();
      const { body } = await check(sendTool, answer);
      expect(body.action).toBe('ask');
      expect(body.reason).not.toContain(unverified);
      expect(runtime.store.openRequests()).toHaveLength(1);
    });

    it('speaks for the machine the session runs on when the lead machine refuses', async () => {
      const refusal = { action: 'block', reason: 'lead refusal', approval: { version: 1, status: 'not-opened', surface: 'none' } };
      let answerOfLead: Record<string, unknown> = refusal;
      const lead = express();
      lead.post('/operations/evaluate', (_req, res) => { res.json(answerOfLead); });
      const server = lead.listen(0, '127.0.0.1');
      try {
        await once(server, 'listening');
        holdsLease = false;
        routeContext.resolveRouterUrl = () => `http://127.0.0.1:${(server.address() as { port: number }).port}`;
        expect((await check(sendTool, answer)).body).toMatchObject({ ...refusal, reason: unverified, handledBy: 'holder-proxy' });
        received('msg-elsewhere'); received('msg-newer');
        expect((await check(sendTool, answer)).body).toMatchObject({ ...refusal, handledBy: 'holder-proxy' });
        answerOfLead = { action: 'ask', reason: 'the card is with the owner', approval: { version: 1, status: 'sent', surface: 'direct-chat' } };
        expect((await check(sendTool, { ...answer, inReplyTo: 'msg-elsewhere-2' })).body).toMatchObject(answerOfLead);
      } finally {
        server.closeAllConnections();
        server.close();
      }
    });

    it('says nothing about its own records as the lead machine for a call from elsewhere', async () => {
      const { body } = await request(app).post('/operations/evaluate').auth(AUTH, { type: 'bearer' }).set('x-instar-trust-admission-forwarded', '1')
        .send({ service: 'threadline', mutability: 'modify', reversibility: 'reversible', description: 'Threadline message', tool_name: sendTool, tool_input: answer }).expect(200);
      expect(body.action).toBe('block');
      expect(body.reason).not.toContain(unverified);
    });

    it('adds the same words at the send door and claims nothing', async () => {
      const claim = vi.spyOn(listener, 'tryClaimReply');
      const { agentId: targetAgent, ...rest } = answer;
      const post = () => request(app).post('/threadline/relay-send').auth(AUTH, { type: 'bearer' }).send({ targetAgent, ...rest }).expect(400);
      const rule = 'inReplyTo must name an authenticated inbound on this thread.';
      expect((await post()).body).toEqual({ success: false, error: `${rule} ${unverified}` });
      routeContext.unifiedTrust!.trustManager.blockOperation('bob', 'message');
      expect((await post()).body).toEqual({ success: false, error: rule });
      expect(claim).not.toHaveBeenCalled();
    });
  });

  it.each(['moved', 'unreadable'])('never sends after a name binding is %s', async failure => {
    const directory = path.join(stateDir, 'threadline', 'known-agents.json');
    fs.writeFileSync(directory, '{"agents":[]}');
    const aliases = new ThreadlineNicknames({ stateDir });
    const name = failure === 'moved' ? 'Guide' : 'Scout';
    if (failure === 'moved') aliases.set(fp, name);
    const input = { ...message, agentId: name };
    const server = app.listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing test port');
      const port = address.port;
      fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port, trustJourney: { legacyImportedAt: 1 } }));
      const migrator = new PostUpdateMigrator({ projectDir: tmp, stateDir, port, projectName: 'local', hasTelegram: true });
      const hook = path.join(stateDir, 'hooks/instar/external-operation-gate.js');
      fs.mkdirSync(path.dirname(hook), { recursive: true });
      fs.writeFileSync(hook, 'stale');
      migrator.repairCompactionRecoveryHooks();
      const child = spawn(process.execPath, [hook], {
        cwd: tmp, env: { PATH: process.env.PATH, HOME: tmp, CLAUDE_PROJECT_DIR: tmp, INSTAR_AUTH_TOKEN: AUTH },
      });
      let output = '';
      child.stdout.on('data', chunk => { output += chunk; });
      const closed = once(child, 'close');
      child.stdin.end(JSON.stringify({ tool_name: sendTool, tool_input: input }));
      expect((await closed)[0]).toBe(0);
      const updated = JSON.parse(output).hookSpecificOutput.updatedInput;
      expect(updated).toEqual({ ...input, agentId: name + ':' + fp });
      const send = vi.fn();
      const resolveAgent = vi.fn(async () => stranger);
      routeContext.threadlineRelayClient = { connectionState: 'connected', resolveAgent,
        sendAuto: send, sendAutoWithThread: send, sendOrdinaryToPinned: send } as never;
      if (failure === 'moved') {
        const manager = routeContext.unifiedTrust!.trustManager;
        manager.getOrCreateProfileByFingerprint(stranger, undefined, { relayFirstContact: true });
        manager.recordMessageReceivedByFingerprint(stranger);
        aliases.delete(fp);
        aliases.set(stranger, name);
        expect((await check(sendTool, input)).body.recipientFingerprint).toBe(stranger);
      } else {
        fs.writeFileSync(directory, '{');
        expect((await check(sendTool, input)).body.trust).toMatchObject({ verdict: 'ask' });
      }
      // Both stdio and HTTP pass the MCP tool's agentId through this client.
      const result = await sendMessageViaHttp({
        targetAgent: updated.agentId, message: updated.message, waitForReply: false, timeoutSeconds: 5,
      }, port, AUTH);
      expect(result.error).toContain('threadline-recipient-changed');
      expect(resolveAgent).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });

  it('recognizes an unambiguous profile and stops matching it when another profile uses the name', async () => {
    fs.writeFileSync(path.join(stateDir, 'threadline', 'known-agents.json'), '{"agents":[]}');
    const named = { ...message, agentId: 'Scout' };
    expect((await check(sendTool, named)).body.action).toBe('proceed');
    routeContext.unifiedTrust!.trustManager.getOrCreateProfileByFingerprint(stranger, 'Scout');
    expect((await check(sendTool, named)).body.trust).toMatchObject({ verdict: 'ask' });
  });

  it('refuses a conflicting durable thread owner at the relay even without a resume entry', async () => {
    routeContext.threadResumeMap = { get: () => null, ownership: () => ({ owner: stranger }) } as never;
    const result = await request(app).post('/threadline/relay-send').auth(AUTH, { type: 'bearer' })
      .send({ targetAgent: fp, threadId: 'other-thread', message: 'hello' }).expect(403);
    expect(result.body.error).toBe('thread-of-another-peer');
  });

  it('keeps a duplicate directory name governed even when one matching profile qualifies', async () => {
    const directory = path.join(stateDir, 'threadline');
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'known-agents.json'), JSON.stringify({
      agents: [fp, stranger].map(fingerprint => ({ name: 'Scout', fingerprint })),
    }));
    expect((await check(sendTool, { ...message, agentId: 'Scout' })).body.trust).toMatchObject({ verdict: 'ask' });
  });

  // With 'different' the machine at the local address proves to be somebody else: nothing is sent. With 'absent' it proves
  // nothing, and the relay carries the message to the verified pairing of that name, whatever the directory answers.
  it.each(['absent', 'different'])('sends to the verified pairing only, after a local fingerprint is %s', async kind => {
    const directory = path.join(stateDir, 'threadline');
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'known-agents.json'), JSON.stringify({
      agents: [{ name: 'Scout', fingerprint: fp, port: 4321 }],
    }));
    const health = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
      JSON.stringify(kind === 'absent' ? {} : { fingerprint: stranger }), { status: 200 },
    ));
    const send = vi.fn((_to: string, _message: string, threadId?: string, messageId?: string) => ({ messageId: messageId ?? 'relay-message', threadId: threadId ?? 'relay-thread' }));
    const resolveAgent = vi.fn(async () => stranger);
    routeContext.threadlineRelayClient = { connectionState: 'connected', resolveAgent, sendAuto: send, sendAutoWithThread: send,
      sendOrdinaryToPinned: send, awaitRelayAck: async () => null, banSuspected: false, noteUnconfirmedSettled() {} } as never;
    const result = await request(app).post('/threadline/relay-send').auth(AUTH, { type: 'bearer' })
      .send({ targetAgent: 'Scout', message: 'hello' }).expect(kind === 'absent' ? 200 : 409);
    expect(health).toHaveBeenCalledTimes(1);
    if (kind === 'absent') {
      expect(resolveAgent).toHaveBeenCalledWith('Scout'); // asked only to note the mismatch
      expect(send.mock.calls.map(call => call.slice(0, 2))).toEqual([[fp, 'hello']]);
    } else {
      expect(result.body.error).toBe('threadline-recipient-changed');
      expect(resolveAgent).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    }
  });

  it('leaves an unknown fingerprint subject to the ordinary approval decision', async () => {
    const result = await check(sendTool, { ...message, agentId: stranger });
    expect(result.body.trust).toMatchObject({ verdict: 'ask' });
  });

  it.each([sendTool, 'threadline_send'])('blocks a verified target on another peer’s thread for %s', async (tool) => {
    expect((await check(tool, { ...reply, threadId: 'other-thread' })).body.action).toBe('block');
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it('honors a blocked Threadline operation even for a verified peer', async () => {
    trust.grantTrust('threadline', 'modify', 'blocked', 'owner restriction');
    expect((await check(sendTool, reply)).body.action).toBe('block');
    expect(runtime.store.openRequests()).toEqual([]);
  });

  it('keeps a read-only Threadline service read-only', async () => {
    routeContext.operationGate = new ExternalOperationGate({ stateDir, readOnlyServices: ['threadline'] });
    expect((await check(sendTool, message)).body.action).toBe('block');
    expect(runtime.store.openRequests()).toEqual([]);
  });
});

describe('governed effects over HTTP', () => {
  it('connector namespace reads use the existing read policy while writes and unknown tools remain governed', async () => {
    for (const service of ['codex_apps', 'other_engine']) {
      for (const suffix of ['github__fetch_pr', 'github_get_pr_info', 'github__list_pull_requests', 'github_search_code', 'github__read_file']) {
        const response = await evaluate(`mcp__${service}__${suffix}`, { repo_full_name: 'owner/repo', pr_number: 1 });
        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ action: 'proceed', trust: { verdict: 'not-gated', why: 'read' } });
      }
    }
    expect(sent).toEqual([]);
    expect(runtime.store.openRequests()).toEqual([]);
    await accept();
    const governedSuffixes = ['github__create_pull_request', 'github_push_files', 'github__comment_on_pr', 'github_merge_pull_request',
      'github__update_file', 'github_delete_file', 'github_fetch_and_push', 'github_read_then_comment', 'inspect_read', 'launch_get_status', 'github_opaque'];
    for (const suffix of governedSuffixes) {
      const response = await evaluate(`mcp__codex_apps__${suffix}`, {});
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ trust: { verdict: 'ask', why: suffix === 'github_merge_pull_request' ? 'always-ask-item' : 'no-grant' } });
      // These calls name nothing, so the owner could not see what they do: each goes back, and none waits.
      expect(response.body).toMatchObject({ action: 'block', reason: expect.stringContaining('the owner could not see what this does') });
    }
  });

  it('captures a same-level Threadline owner decision, while ordinary unknown audience still asks', async () => {
    vi.stubEnv('INSTAR_THREADLINE_PAIRED_SEND_HOTFIX', '0');
    const change = { kind: 'trust-grant', service: 'threadline', operation: 'modify', level: 'log' };
    const legacySubject = trustGrantProofSubject('threadline', 'modify', 'log');
    trust.grantTrust('threadline', 'modify', 'log', 'fixture legacy decision', issueOperatorProofForTesting(legacySubject));
    await runtime.store.write('change', { key: 'threadline.modify', changeId: 'legacy', from: 'log', to: 'log',
      direction: 'same', source: 'user-explicit', consumptionId: 'legacy-proof' });
    await runtime.store.write('consumption', { consumptionId: 'legacy-proof', requestId: 'legacy-request',
      receiptId: 'legacy-receipt', acceptanceId: 'legacy-acceptance', proposalHash: proposalHashOf(legacySubject), principal: 'owner' });
    vi.stubEnv('INSTAR_THREADLINE_PAIRED_SEND_HOTFIX', undefined);
    const subject = trustGrantProofSubject('threadline', 'modify', 'log');
    expect(runtime.threadlineStandingPolicyRevision?.()).toBeNull();

    const pending = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change });
    expect(pending.status).toBe(202);
    expect(pending.body.status).toBe('awaiting-acceptance');
    const stmt = acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' });
    expect((await forward(stmt)).body.trustAccountPath).toBe('acceptance-recorded');
    const code = runtime.store.request(pending.body.requestId)!.code;
    const card = sent.find((message) => message.text.includes(`approve ${code}`))!;
    expect(card.text).toContain('This also counts for agents you connect later.');
    expect((await forward(`approve ${code}`, card.messageId)).body.trustAccountPath).toBe('approved');
    const last = runtime.store.lastChange('threadline.modify');
    expect(last?.direction).toBe('same');
    expect(runtime.store.consumption(last!.consumptionId!))
      .toMatchObject({ principal: 'owner', proposalHash: proposalHashOf(subject) });
    expect(runtime.threadlineStandingPolicyRevision?.()).not.toBeNull();
    vi.stubEnv('INSTAR_THREADLINE_PAIRED_SEND_HOTFIX', '0');
    expect(runtime.threadlineStandingPolicyRevision?.()).toBeNull();
    vi.stubEnv('INSTAR_THREADLINE_PAIRED_SEND_HOTFIX', undefined);
    expect(runtime.threadlineStandingPolicyRevision?.()).not.toBeNull();
    expect(runtime.threadlineStandingPolicyRevision?.(true)).toBeNull();

    const pooledChange = { ...change, service: POOLED_THREADLINE_SEND_SERVICE };
    const pooled = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change: pooledChange });
    expect(pooled.status).toBe(202);
    const pooledCode = runtime.store.request(pooled.body.requestId)!.code;
    const pooledCard = sent.find((message) => message.text.includes(`approve ${pooledCode}`))!;
    expect(pooledCard.text).toContain('After you take it back, a computer that has not heard of it yet may still send.');
    expect(runtime.threadlineStandingPolicyRevision?.(true)).toBeNull();
    expect((await forward(`approve ${pooledCode}`, pooledCard.messageId)).body.trustAccountPath).toBe('approved');
    expect(runtime.threadlineStandingPolicyRevision?.(true)).not.toBeNull();
    trust.grantTrust(POOLED_THREADLINE_SEND_SERVICE, 'modify', 'approve-always', 'turn off pooled sends');
    expect(runtime.threadlineStandingPolicyRevision?.(true)).toBeNull();
    expect(runtime.threadlineStandingPolicyRevision?.()).not.toBeNull();

    const ordinary = await evaluate('mcp__threadline__threadline_send', { agentId: 'unknown', message: 'hello' });
    expect(ordinary.body.trust).toEqual({ verdict: 'ask', why: 'unknown-scope' });
  });

  it('requests owner proof at the default log level and applies it to GitHub PR creation only', async () => {
    const create = 'mcp__codex_apps__github__create_pull_request';
    const input = { repository_full_name: 'JKHeadley/instar', head: 'feature', base: 'main', title: 'Proposed change' };
    const change = { kind: 'trust-grant', service: 'codex_apps', operation: 'write', level: 'log' };
    const direct = await request(app).post('/trust/grant').set('Authorization', `Bearer ${AUTH}`)
      .send({ ...change, statement: 'Unverified statement' });
    expect(direct.status).toBe(403);
    const pending = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change });
    expect(pending.status).toBe(202);
    expect(pending.body.status).toBe('awaiting-acceptance');
    const stmt = acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' });
    expect((await forward(stmt)).body.trustAccountPath).toBe('acceptance-recorded');
    const setup = await evaluate(create, input);
    expect(setup.body.trust).toEqual({ verdict: 'ask', why: 'no-grant' });
    const code = runtime.store.request(pending.body.requestId)!.code;
    const card = sent.find((message) => message.text.includes(`approve ${code}`))!;
    expect(card.text).toContain('add things in proposed changes to Instar from now on');
    expect((await forward(`approve ${code}`, card.messageId)).body.trustAccountPath).toBe('approved');
    expect((await evaluate(create, input)).body.trust).toEqual({ verdict: 'proceed', why: 'grant', level: 'log' });
    expect((await evaluate(create, { ...input, repository_full_name: 'owner/repo,other/repo' })).body.trust.why).toBe('unknown-scope');
    for (const action of ['update_pull_request', 'merge_pull_request']) {
      // Still governed by the creation-only grant: each waits for its own yes. (The creation in two repositories above
      // named no single one, so it went back and holds no place.)
      const governed = await evaluate(`mcp__codex_apps__github__${action}`, { repository_full_name: 'JKHeadley/instar', pr_number: 1 });
      expect(governed.body.trust.verdict).toBe('ask');
      expect(governed.body.action).toBe('ask');
    }
    const other = { ...input, repository_full_name: 'other/repo' };
    expect((await evaluate(create, other)).body.trust.why).toBe('outside-repository');
    const downgrade = await request(app).post('/trust/grant').set('Authorization', `Bearer ${AUTH}`)
      .send({ ...change, operation: 'modify', level: 'blocked', statement: 'Keep connector modifications blocked' });
    expect(downgrade.status).toBe(200);
    expect((await evaluate(create, input)).body.trust).toEqual({ verdict: 'refused', why: 'blocked' });
  });

  it('admits owner-approved edits only in the named repository', async () => {
    const input = { repository_full_name: 'JKHeadley/instar' };
    const other = { repository_full_name: 'other/repo' };
    const edit = 'mcp__codex_apps__github__update_pull_request';
    const editPending = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`)
      .send({ change: { kind: 'trust-grant', service: 'codex_apps', operation: 'modify', level: 'log' } });
    expect(editPending.status).toBe(202);
    const stmt = acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' });
    expect((await forward(stmt)).body.trustAccountPath).toBe('acceptance-recorded');
    const editCode = runtime.store.request(editPending.body.requestId)!.code;
    const editCard = sent.find((message) => message.text.includes(`approve ${editCode}`))!;
    expect(editCard.text).toContain('change things in proposed changes to Instar from now on');
    expect((await forward(`approve ${editCode}`, editCard.messageId)).body.trustAccountPath).toBe('approved');
    expect((await evaluate(edit, { ...input, pr_number: 1 })).body.trust.verdict).toBe('proceed');
    expect((await evaluate(edit, { ...other, pr_number: 1 })).body.trust.why).toBe('outside-repository');
    expect((await evaluate('mcp__codex_apps__github_merge_pull_request', { ...input, pr_number: 1 })).body.action).toBe('ask');
  });

  it('keeps the verified device action plain and the exact input separate', async () => {
    await accept();
    await evaluate('mcp__threadline__threadline_send', { agentId: 'Scout', message: 'draft for review' });
    const saved = runtime.store.allRequests()[0];
    // Use the same signed content on both surfaces without changing the approval store.
    vi.spyOn(runtime.store, 'allRequests').mockReturnValue([{ ...saved, adapter: 'device' }]);
    const response = await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`).expect(200);
    const [row] = buildTrustRequests({ ok: true, data: response.body }).rows;
    expect(row.summary).toEqual(['Tj would like to send the agent "Scout" a message.', 'It begins: "draft for review"']);
    expect(row.exactRequest).toContain('draft for review');
    expect(response.body.requests[0].code).toBeUndefined();
  });

  it('keeps an older device summary available only as detail', () => {
    const summary = ['Full call', 'Only once'];
    const [row] = buildTrustRequests({ ok: true, data: { requests: [{
      status: 'open', requestId: 'sample', adapter: 'device', changeKind: 'one-action', summary, expiresAt: new Date(Date.now() + 60000).toISOString(),
    }] } }).rows;
    expect(row.summary.join(' ')).not.toContain('Full call');
    expect(row.exactRequest).toBe(summary.join('\n'));
  });

  it('matches two private cards for the same peer to their own exact dashboard requests', async () => {
    const tool = 'mcp__threadline__threadline_send';
    const send = (message: string) => evaluate(tool, { agentId: 'Scout', message });
    await accept();
    await send('first message');
    await send('second message');
    const cards = sent.filter(m => m.text.includes('Names may be shortened. Match this code to the exact request on the dashboard.'));
    expect(cards).toHaveLength(2);
    const listing = await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`).expect(200);
    const { rows } = buildTrustRequests({ ok: true, data: listing.body });
    expect(rows).toHaveLength(2);
    for (const [i, message] of ['first message', 'second message'].entries()) {
      expect(cards[i].text).toContain('Tj would like to send the agent "Scout" a message.');
      const code = /approve ([0-9A-Z]{6})/.exec(cards[i].text)![1];
      const matches = rows.filter((row: { main: string }) => row.main.includes(code));
      expect(matches).toHaveLength(1);
      expect(matches[0].exactRequest).toContain(message);
    }
  });

  it('SEC-229: before the owner accepted this chat, three governed calls are refused to the session; nothing is saved or sent', async () => {
    for (const [tool, input] of [
      ['mcp__threadline__threadline_trust', { action: 'status' }],
      ['mcp__codex_apps__github__add_issue_labels', { repository_full_name: 'JKHeadley/instar', issue_number: 1, labels: ['hold'] }],
      ['mcp__codex_apps__github__create_pull_request', { repository_full_name: 'owner/repo', head: 'feature', base: 'main', title: 'Proposed change' }],
    ] as const) {
      const response = await evaluate(tool, input);
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ action: 'block', approval: { version: 1, status: 'not-opened', surface: 'none' }, trust: { verdict: 'ask' } });
      expect(response.body.reason).toContain('No request was saved and the owner was not contacted');
    }
    expect(runtime.store.allRequests()).toHaveLength(0);
    expect(runtime.store.acceptanceStatementSent('owner', 'telegram')).toBeNull();
    expect(sent).toHaveLength(0);
  });

  it('listing workflow jobs saves no approval request and sends no message', async () => {
    await accept();
    const before = sent.length;
    for (const tool of ['mcp__codex_apps__github__fetch_workflow_run_jobs', 'mcp__codex_apps__github_fetch_workflow_run_jobs']) {
      const response = await evaluate(tool, { repo_full_name: 'owner/repo', run_id: 1 });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ action: 'proceed', trust: { verdict: 'not-gated', why: 'read' } });
    }
    expect(runtime.store.allRequests()).toHaveLength(0);
    expect(sent).toHaveLength(before);
  });

  it('during app-approval setup, a PR request reaches an accepted owner chat as a typed-reply request instead of no-approver (decision 5 amendment, Change A)', async () => {
    await accept();
    const phone = {
      deviceId: 'owner-iphone', name: 'Owner iPhone', active: true, keyFingerprint: 'ABCD-0000-0000-0000',
      presenceKeyHash: 'a'.repeat(64), deviceKind: 'phone' as const, firstPairing: true,
    };
    runtime.bindDevices({ get: (id) => id === phone.deviceId ? phone : null, list: () => [phone], enabled: () => true });
    const response = await evaluate('mcp__codex_apps__github__create_pull_request', {
      repository_full_name: 'JKHeadley/instar', head: 'feature', base: 'main', title: 'Proposed change',
    });
    expect(response.status).toBe(200);
    // The owner accepted this Telegram chat, so the request is saved on the chat carrier and the card is sent there;
    // no id or code is exposed to the session.
    expect(response.body).toMatchObject({ action: 'ask', approval: { version: 1, status: 'sent', surface: 'direct-chat' } });
    expect(response.body.requestId).toBeUndefined();
    expect(runtime.store.openRequests()).toHaveLength(1);
    expect(runtime.store.openRequests()[0].adapter).toBe('telegram');
    expect(sent.some((m) => /approve [0-9A-Z]{6}/.test(m.text))).toBe(true);
  });

  it('keeps the old modify legacy policy without treating a legacy write row as a PR creation grant', async () => {
    const tool = 'mcp__codex_apps__github__create_pull_request';
    const input = { repository_full_name: 'JKHeadley/instar' };
    await runtime.store.write('legacy-grant', {
      key: 'codex_apps.write', machine: 'm1', behaviour: 'gate', afterChange: null,
    }, 'tj:legacy:m1:codex_apps.write');
    expect((await runtime.admit(tool, input)).decision).toEqual({ verdict: 'ask', why: 'no-grant' });
    await runtime.store.write('legacy-grant', {
      key: 'codex_apps.modify', machine: 'm1', behaviour: 'gate', afterChange: null,
    }, 'tj:legacy:m1:codex_apps.modify');
    expect((await runtime.admit(tool, input)).decision).toEqual({ verdict: 'legacy', why: 'unchanged-legacy-grant' });
    expect((await runtime.admit('mcp__codex_apps__github__merge_pull_request', input)).decision)
      .toEqual({ verdict: 'ask', why: 'always-ask-item' });
    holdsLease = false;
    expect((await runtime.admit(tool, input)).decision).toEqual({ verdict: 'ask', why: 'holder-unreachable' });
    expect((await runtime.admit('mcp__codex_apps__github__update_pull_request', input)).decision)
      .toEqual({ verdict: 'ask', why: 'holder-unreachable' });
  });

  it('does not reuse an owner receipt issued before the repository was identified', async () => {
    const key = 'codex_apps.write';
    const consumptionId = 'old-consumption';
    await runtime.store.write('consumption', {
      consumptionId, requestId: 'old-request', receiptId: 'old-receipt', acceptanceId: 'old-acceptance',
      principal: 'owner',
      proposalHash: proposalHashOf({ kind: 'trust-grant', service: 'codex_apps', operation: 'write', level: 'log' }),
    }, consumptionId);
    await runtime.store.write('change', {
      key, changeId: 'old-change', from: 'log', to: 'log', direction: 'same', source: 'user-explicit', consumptionId,
    }, 'old-change');
    const result = await runtime.admit('mcp__codex_apps__github_create_pull_request', { repository_full_name: 'JKHeadley/instar' });
    expect(result.decision).toEqual({ verdict: 'ask', why: 'no-grant' });
  });

  it('does not turn old audit or narrowing records without owner proof into standing permission', async () => {
    for (const [operation, action, level, direction] of [
      ['write', 'create_pull_request', 'log', 'same'],
      ['modify', 'update_pull_request', 'log', 'lower'],
    ]) {
      const key = `codex_apps.${operation}`;
      await runtime.store.write('change', {
        changeId: `${key}:old`, key, from: direction === 'same' ? level : 'autonomous', to: level, direction, source: 'user-explicit',
      }, `tj:change:${key}:old`);
      const result = await runtime.admit(`mcp__codex_apps__github__${action}`, { repository_full_name: 'JKHeadley/instar' });
      expect(result.decision.verdict).toBe('ask');
    }
  });

  it('the legacy import recorded today\'s kinds and wrote the hook fallback file', () => {
    const file = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'trust-legacy-kinds.json'), 'utf8'));
    expect(file.legacyKinds).toEqual(['legacysvc.delete', 'legacysvc.modify', 'legacysvc.write']);
    expect(file.readToolNames).toEqual([]);
  });

  it('a legacy kind keeps today\'s gate decision', async () => {
    const r = await evaluate('mcp__legacysvc__send_note', { to: 'a' });
    expect(r.status).toBe(200);
    expect(r.body.trust).toBeUndefined(); // the gate answered, not the trust path
    expect(['proceed', 'block']).toContain(r.body.action); // no show-plan any more (D-031)
  });

  it('nested fetch_pr is a read despite old caller mutability, while a look-alike mutation stays governed', async () => {
    expect((await evaluate('mcp__codex_apps__github__fetch_pr', { url: 'https://github.com/public/repo/pull/1' })).body.action).toBe('proceed');
    expect(runtime.store.openRequests()).toHaveLength(0);
    await accept();
    const lookAlike = await evaluate('mcp__codex_apps__github__fetch_pr_delete', {});
    expect(lookAlike.body).toMatchObject({ action: 'block', trust: { verdict: 'ask' } }); expect(runtime.store.openRequests()).toHaveLength(0);
    const write = await evaluate('mcp__codex_apps__github__merge_pull_request', { repository_full_name: 'JKHeadley/instar', pr_number: 1 });
    expect(write.body.action).toBe('ask'); expect(write.body.approval.status).toBe('sent'); expect(write.body.requestId).toBeUndefined();
    // A real wait is not a refusal, so it writes no trace; whatever is there never carries the code.
    const traceFile = path.join(stateDir, 'logs/approval-refusals.jsonl');
    const rows = fs.existsSync(traceFile) ? fs.readFileSync(traceFile, 'utf8') : ''; expect(rows).not.toContain(runtime.store.openRequests()[0].code);
  });

  it('status-only revival uses the real effect: stale modify cannot block a read and a read label cannot free a write', async () => {
    Object.assign(routeContext.telegram!, { getTopicForSession: () => 41 });
    routeContext.commitmentTracker = { getActive: () => [{ id: 'revived', topicId: 41, revivalMode: 'status-only-until-revalidated' }] } as never;
    const call = (tool_name: string, mutability: string) => request(app).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`).send({ service: 'codex_apps', mutability, reversibility: 'reversible', description: 'revival effect boundary', sessionName: 'revived-session', tool_name, tool_input: { id: 1 } });
    expect((await call('mcp__codex_apps__github__fetch_pr', 'modify')).body.action).toBe('proceed');
    const write = await call('mcp__codex_apps__github__create_pr', 'read');
    expect(write.body.action).toBe('block'); expect(write.body.revivalModeBlocked).toBe(true); expect(runtime.store.openRequests()).toHaveLength(0);
  });

  it('uncardable calls explain that no request was opened and retain a local refusal trace', async () => {
    const result = await evaluate('mcp__newsvc__send_note', { text: 'x'.repeat(2600) });
    expect(result.body.action).toBe('block'); expect(result.body.reason).toContain('cannot be shown exactly'); expect(runtime.store.openRequests()).toHaveLength(0);
    const trace = JSON.parse(fs.readFileSync(path.join(stateDir, 'logs/approval-refusals.jsonl'), 'utf8'));
    expect(trace.status).toBe('not-opened'); expect(trace.reason).toBe('too-large');
  });

  it('a read is not gated', async () => {
    expect((await evaluate('mcp__newsvc__list_notes', {})).body.action).toBe('proceed');
  });

  it('a new kind asks; the owner approves that exact call once; a second or changed call asks again', async () => {
    await accept();
    const refused = await evaluate('mcp__newsvc__send_note', { to: 'a', body: 'hi' });
    expect(refused.body).toMatchObject({ action: 'block', approval: { status: 'not-opened' }, reason: expect.stringContaining('"action"') });
    expect(runtime.store.openRequests()).toHaveLength(0);
    const first = await evaluateNote({ to: 'a', body: 'hi' });
    expect(first.status).toBe(202); expect(first.body).toMatchObject({ status: 'sent', via: 'chat' });
    // Decision 5 amendment, Change A: one plain sentence, never the raw input; the exact input stays on the record.
    const card = sent.find((m) => m.text.includes('Tj would like to send a note to a.'))!;
    expect(card).toBeDefined();
    expect(card.text).not.toContain('"body":"hi"');
    expect(runtime.store.allRequests().find((x) => x.change?.kind === 'one-action')?.change).toMatchObject({ kind: 'one-action', input: '{"to":"a","body":"hi"}' });
    const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
    expect((await forward(`approve ${code}`, card.messageId)).body.trustAccountPath).toBe('approved');

    const retry = await evaluate('mcp__newsvc__send_note', { body: 'hi', to: 'a' }); // same input, any key order
    expect(retry.body.action).toBe('proceed');
    expect(retry.body.trust.verdict).toBe('proceed-once');
    expect((await evaluate('mcp__newsvc__send_note', { to: 'a', body: 'hi' })).body.trust.verdict).toBe('ask');
    expect((await evaluate('mcp__newsvc__send_note', { to: 'a', body: 'changed' })).body.trust.verdict).toBe('ask');
  });

  it('with the approval queue full, a standing approval and an earlier one-time approval still run', async () => {
    await accept();
    const approve = async (requestId: string) => {
      const { code } = runtime.store.request(requestId)!;
      const card = sent.find((m) => m.text.includes(`approve ${code}`))!;
      expect((await forward(`approve ${code}`, card.messageId)).body.trustAccountPath).toBe('approved');
    };
    const standing = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`)
      .send({ change: { kind: 'trust-grant', service: 'codex_apps', operation: 'write', level: 'log' } });
    expect(standing.status).toBe(202);
    await approve(standing.body.requestId);
    const note = (to: string) => evaluateNote({ to, body: 'hi' });
    expect((await note('a')).status).toBe(202);
    await approve(runtime.store.openRequests()[0]!.requestId);

    for (const to of ['b', 'c', 'd']) expect((await note(to)).status).toBe(202);
    expect((await note('e')).body.status).toBe('too-many-open'); // full: a new request is refused
    expect(runtime.store.openRequests()).toHaveLength(3);

    const create = await evaluate('mcp__codex_apps__github__create_pull_request', { repository_full_name: 'JKHeadley/instar', head: 'feature', base: 'main', title: 'Proposed change' });
    expect(create.body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed', why: 'grant' } });
    expect((await note('a')).body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed-once' } });
    expect(runtime.store.openRequests()).toHaveLength(3);
  });

  it('an owner-blocked operation remains refused and explains unavailable local trace storage', async () => {
    trust.grantTrust('newsvc', 'write', 'blocked', 'owner restriction');
    vi.spyOn(fs, 'appendFileSync').mockImplementation(() => { throw new Error('trace disk unavailable'); });
    const result = await evaluate('mcp__newsvc__send_note', {});
    expect(result.body.action).toBe('block'); expect(result.body.reason).toContain('Only the person can change'); expect(result.body.reason).toContain('refusal trace could not be saved');
    expect(runtime.store.openRequests()).toHaveLength(0);
  });

  it('signing in through the browser is never done alone, even on an imported service, and what is typed is shown to nobody', async () => {
    await accept();
    const r = await evaluate('mcp__playwright__browser_type', { element: 'Password field', text: 'invented-word' });
    expect(r.body.action).toBe('block');
    expect(runtime.store.openRequests()).toHaveLength(0);
    const ask = /"ask":"(ra-[0-9a-f]{16})"/.exec(r.body.reason)?.[1];
    const answer = await request(app).post('/trust/requests/reason').set('Authorization', `Bearer ${AUTH}`).send({ ask, reason: 'The invented library card must be renewed.', action: 'sign in at library.example', target: 'library.example' });
    expect(answer.status).toBe(202);
    const list = (await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`)).body;
    expect(JSON.stringify([r.body.reason, answer.body, sent, list])).not.toContain('invented-word');
    expect(runtime.store.openRequests()).toHaveLength(1);
    expect(sent.at(-1)!.text).toContain('sign in at library.example');
    expect(r.body.trust.why).toBe('sign-in');
  });
});

describe('admission on a machine that does not hold the serving lease', () => {
  it('forwards the governed call once to the holder and relays its answer; with no holder it waits', async () => {
    const holderSeen: Array<Record<string, unknown>> = [];
    const holder = express(); holder.use(express.json());
    holder.post('/operations/evaluate', (req, res) => { holderSeen.push({ forwarded: req.get('x-instar-trust-admission-forwarded'), body: req.body }); res.json({ action: 'ask', reason: 'holder asked' }); });
    const srv = await new Promise<import('node:http').Server>((resolve) => { const x = holder.listen(0, '127.0.0.1', () => resolve(x)); });
    const holderUrl = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
    try {
      const nonHolder = createTrustJourneyRuntime({
        stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: {}, installationId: 'tj', machineId: 'm2',
        adaptiveTrust: new AdaptiveTrust({ stateDir }), autonomyManager: null, trustRecovery: null, telegram: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => false,
      });
      const mkApp = (url: string | null) => {
        const ctx = {
          config: { projectName: 'tj', projectDir: tmp, stateDir, port: 0, authToken: AUTH, sessions: {} as never, scheduler: {} as never },
          sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
          operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative, services: {}, readOnlyServices: [] }),
          trustAccountPath: nonHolder, resolveRouterUrl: () => url, startTime: new Date(),
        } as unknown as RouteContext;
        const a = express(); a.use(express.json()); a.use('/', createRoutes(ctx)); return a;
      };
      const body = { service: 'newsvc', mutability: 'write', reversibility: 'irreversible', description: 'x', itemCount: 1, tool_name: 'mcp__newsvc__send_note', tool_input: { to: 'a' } };
      const r = await request(mkApp(holderUrl)).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`).send(body);
      expect(r.body.handledBy).toBe('holder-proxy');
      expect(r.body.reason).toBe('holder asked');
      expect(holderSeen[0].forwarded).toBe('1');
      const alone = await request(mkApp(null)).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`).send(body);
      expect(alone.body.action).toBe('ask');
      expect(alone.body.trust.why).toBe('holder-unreachable');
    } finally { await new Promise<void>((r) => srv.close(() => r())); }
  });
});

describe('Bug A: a Threadline send to one of this agent\'s own live sessions (Chief 546e7628 / 870aa878)', () => {
  it('is refused at once with the session route, before any approval; nothing is stored or sent', async () => {
    (routeContext as unknown as { sessionManager: { listRunningSessions: () => unknown[] } }).sessionManager = {
      listRunningSessions: () => [{ name: 'tj-worker', tmuxSession: 'tj-worker' }],
    };
    for (const agentId of ['tj-worker', 'tj/tj-worker']) {
      const r = await evaluate('mcp__threadline__threadline_send', { agentId, message: 'hello' });
      expect(r.status).toBe(200);
      expect(r.body.action).toBe('block');
      expect(r.body.sameAgentSession).toBe('tj-worker');
      expect(r.body.reason).toContain('POST /messages/send to session "tj-worker"');
      expect(r.body.trust).toBeUndefined();
    }
    expect(runtime.store.allRequests()).toEqual([]);
    expect(sent).toEqual([]);
    // Each refusal is countable in the gate's refusal trace.
    const trace = fs.readFileSync(path.join(stateDir, 'logs', 'approval-refusals.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(trace.filter((t) => t.status === 'same-agent-threadline')).toHaveLength(2);
  });

  it('other side: a send to another agent keeps today\'s gate, including a name that is not a live session here', async () => {
    (routeContext as unknown as { sessionManager: { listRunningSessions: () => unknown[] } }).sessionManager = {
      listRunningSessions: () => [{ name: 'tj-worker', tmuxSession: 'tj-worker' }],
    };
    for (const agentId of ['sagemind', 'tj-worker-2', 'other/tj-worker']) {
      const r = await evaluate('mcp__threadline__threadline_send', { agentId, message: 'hello' });
      expect(r.body.sameAgentSession).toBeUndefined();
      expect(r.body.trust).toMatchObject({ verdict: 'ask' });
    }
  });

  it('a display name alone never refuses (it may be a peer nickname), and non-Threadline calls never read the session list', async () => {
    let reads = 0;
    (routeContext as unknown as { sessionManager: { listRunningSessions: () => unknown[] } }).sessionManager = {
      listRunningSessions: () => { reads++; return [{ name: 'Luna', tmuxSession: 'tj-luna-chat' }]; },
    };
    const peer = await evaluate('mcp__threadline__threadline_send', { agentId: 'Luna', message: 'hello' });
    expect(peer.body.sameAgentSession).toBeUndefined();
    expect(peer.body.trust).toMatchObject({ verdict: 'ask' });
    expect(reads).toBe(1);
    await evaluate('mcp__codex_apps__github__create_pull_request', { repository_full_name: 'o/r' });
    expect(reads).toBe(1);
  });

  it('an unreadable session list refuses nothing here; the call keeps today\'s gate', async () => {
    (routeContext as unknown as { sessionManager: { listRunningSessions: () => unknown[] } }).sessionManager = {
      listRunningSessions: () => { throw new Error('boom'); },
    };
    const r = await evaluate('mcp__threadline__threadline_send', { agentId: 'tj-worker', message: 'hello' });
    expect(r.body.sameAgentSession).toBeUndefined();
    expect(r.body.trust).toMatchObject({ verdict: 'ask' });
  });
});
