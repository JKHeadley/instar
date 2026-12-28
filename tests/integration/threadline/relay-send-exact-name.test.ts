/**
 * "name:fingerprint-prefix" reaches exactly the agent it names, through the real
 * /threadline/relay-send route: exactly one known agent of that name must match. Otherwise the
 * send is refused before anything is recorded or sent, and the relay is not asked. Every agent
 * here is made up; the receiving side is a small server of this file.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createRoutes } from '../../../src/server/routes.js';
import { StateManager } from '../../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { generateAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import { ConversationStore } from '../../../src/threadline/ConversationStore.js';
import { RELAY_FORWARD_HEADER, createForwardSecret } from '../../../src/threadline/relayForward.js';
import type { InstarConfig } from '../../../src/core/types.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

// HOME → temp: the agent tokens live under it.
useHermeticHome();

const NAME = 'made-up-peer';
const FP_A = 'aaaa1'.padEnd(32, '0');
const FP_A2 = 'aaaa2'.padEnd(32, '0');
const FP_B = 'bbbb1'.padEnd(32, '0');
type Row = { name: string; port?: number; fingerprint?: string; publicKey?: string };

describe('relay-send to "name:fingerprint-prefix"', () => {
  let dir: string;
  let stateDir: string;
  let ports: { first: number; second: number };
  let received: Array<{ at: 'first' | 'second'; text: string }>;
  let answersAs: { first?: string; second?: string };
  const servers: Server[] = [];

  const threads = vi.fn(async (i: { mintedThreadId: string }) => ({ threadId: i.mintedThreadId, decision: 'minted' }));
  const record = vi.fn();
  const captured = vi.fn();
  const claimOwner = vi.fn();
  const resolveAgent = vi.fn(async (address: string): Promise<string | null> => address);
  const relaySend = vi.fn((_to: string, _text: string, threadId?: string) => ({ messageId: 'relay-message', threadId: threadId ?? 'relay-thread' }));

  const listen = async (app: express.Express): Promise<number> => {
    const s = await new Promise<Server>(resolve => { const l: Server = app.listen(0, '127.0.0.1', () => resolve(l)); });
    servers.push(s);
    return (s.address() as AddressInfo).port;
  };
  const neighbour = (at: 'first' | 'second') => {
    const app = express();
    app.use(express.json());
    app.get('/threadline/health', (_req, res) => { res.json({ protocol: 'threadline', agent: NAME, fingerprint: answersAs[at] }); });
    app.post('/messages/relay-agent', (req, res) => {
      received.push({ at, text: (req.body as { message: { body: string } }).message.body });
      res.json({ ok: true, accepted: true, delivered: false, threadline: { accepted: true, delivered: false, async: true } });
    });
    return listen(app);
  };
  const threadlineFile = (name: string, content: unknown) => fs.writeFileSync(path.join(stateDir, 'threadline', name), JSON.stringify(content));
  const nickname = (fp: string) => threadlineFile('nicknames.json', { version: 1, nicknames: { [fp]: { nickname: NAME, source: 'user', updatedAt: '2026-01-01T00:00:00Z' } } });
  const list = (...agents: Row[]) => threadlineFile('known-agents.json', { agents });

  let url: string;
  let config: Record<string, unknown>;
  let ctx: Record<string, unknown>;
  let conversationStore: ConversationStore;
  const notice = vi.fn((_to: string, _text: string, _threadId?: string) => 'notice');
  const secret = createForwardSecret();
  const send = async (targetAgent: string, more: Record<string, unknown> = {}, headers: Record<string, string> = {}) => {
    const r = await fetch(`${url}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ targetAgent, message: 'hello', originTopicId: 7, ...more }),
    });
    return { status: r.status, body: await r.json() as Record<string, unknown> };
  };
  const expectRefused = async (address: string) => {
    const r = await send(address);
    expect(r.status).toBe(409);
    expect(r.body.success).toBe(false);
    expect(r.body.error).toContain('full fingerprint');
    expectNothingDone();
  };
  const expectNothingDone = () => {
    expect(received).toEqual([]);
    for (const touched of [resolveAgent, relaySend, notice, threads, record, captured, claimOwner]) expect(touched).not.toHaveBeenCalled();
  };

  beforeAll(async () => {
    ports = { first: await neighbour('first'), second: await neighbour('second') };
    generateAgentToken(NAME);
  });

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-exact-name-'));
    stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    received = [];
    answersAs = { first: FP_A, second: FP_B };
    vi.clearAllMocks();
    config = { projectDir: dir, stateDir, projectName: 'sending-agent', port: 4042 };
    conversationStore = new ConversationStore(stateDir);
    const app = express();
    app.use(express.json());
    ctx = {
      config: config as unknown as InstarConfig, conversationStore, meshSelfId: 'this-machine',
      sessionManager: { getCachedRunningSessions: () => ({ count: 2, sessions: [{ tmuxSession: 'owner-session' }, { tmuxSession: 'other-session' }] }), listRunningSessions: () => [] },
      state: new StateManager(stateDir), startTime: new Date(),
      a2aRelayForward: { secret, relaySuppressedByStandby: false, forward: null },
      threadMessageRecorder: { record, resolveOutboundThread: threads },
      topicLinkageHandler: { captureOriginOnSend: captured },
      threadResumeMap: { get: () => null, place: () => null, claimOwner, markOwnerless: () => {} },
      threadlineRelayClient: { connectionState: 'connected', resolveAgent, sendAutoWithThread: relaySend, sendAuto: notice, awaitRelayAck: async () => null, banSuspected: false, noteUnconfirmedSettled() {} },
    };
    app.use(createRoutes(ctx as never));
    url = `http://127.0.0.1:${await listen(app)}`;
    return () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'relay-send-exact-name:cleanup' });
  });

  afterAll(async () => {
    for (const s of servers) {
      s.closeAllConnections();
      await new Promise<void>(resolve => s.close(() => resolve()));
    }
  });

  it('the only agent of the name has another fingerprint: refused, although the relay knows a namesake that fits', async () => {
    list({ name: NAME, port: ports.first, fingerprint: FP_A });
    await expectRefused(`${NAME}:bbbb`);
  });

  it('the only agent of the name has no usable fingerprint: refused', async () => {
    for (const row of [{}, { fingerprint: 'bbbb-not-a-fingerprint' }]) {
      list({ name: NAME, port: ports.first, ...row });
      await expectRefused(`${NAME}:bbbb`);
    }
  });

  it('two agents of the name fit the prefix: refused, both are named', async () => {
    list({ name: NAME, port: ports.first, fingerprint: FP_A }, { name: NAME, port: ports.second, fingerprint: FP_A2 });
    await expectRefused(`${NAME}:aaaa`);
    expect((await send(`${NAME}:aaaa`)).body.error).toMatch(new RegExp(`${FP_A}.*${FP_A2}`));
  });

  it('one fingerprint at two addresses: refused', async () => {
    list({ name: NAME, port: ports.first, fingerprint: FP_A }, { name: NAME, port: ports.second, fingerprint: FP_A });
    await expectRefused(`${NAME}:aaaa`);
  });

  it('several agents of the name, none fits: refused', async () => {
    list({ name: NAME, port: ports.first, fingerprint: FP_A }, { name: NAME, port: ports.second, fingerprint: FP_A2 });
    await expectRefused(`${NAME}:bbbb`);
  });

  it('the list is there and cannot be read: refused', async () => {
    for (const content of ['{ "agents": [', '{ "agents": "none" }', '{ "agents": null }', '{}', 'null']) {
      fs.writeFileSync(path.join(stateDir, 'threadline', 'known-agents.json'), content);
      await expectRefused(`${NAME}:bbbb`);
    }
  });

  it('a nickname that points elsewhere does not carry the message past the rule', async () => {
    nickname(FP_A2);
    list({ name: NAME, port: ports.first, fingerprint: FP_A });
    await expectRefused(`${NAME}:bbbb`);
  });

  it('exactly one among namesakes fits: it gets the message, in capital letters too', async () => {
    list({ name: NAME, port: ports.first, fingerprint: FP_A }, { name: NAME, port: ports.second, fingerprint: FP_B.toUpperCase() });
    for (const address of [`${NAME}:bbbb`, `${NAME.toUpperCase()}:BBBB1`]) {
      expect((await send(address)).body).toMatchObject({ success: true, deliveryPath: 'local' });
    }
    expect(received.map(r => r.at)).toEqual(['second', 'second']);
    // A name from the directory does not make the peer the owner of the thread.
    expect(claimOwner).not.toHaveBeenCalled();
  });

  it('a row with only a public key, and the same row twice, still count as that one agent', async () => {
    list({ name: NAME, port: ports.first, publicKey: 'aaaa1'.padEnd(64, '0') }, { name: NAME, port: ports.first, fingerprint: FP_A });
    expect((await send(`${NAME}:aaaa`)).body).toMatchObject({ success: true, deliveryPath: 'local' });
    expect(received.map(r => r.at)).toEqual(['first']);
  });

  it('a name without a prefix is sent and refused as before', async () => {
    list({ name: NAME, port: ports.first });
    expect((await send(NAME)).body).toMatchObject({ success: true, deliveryPath: 'local' });
    list({ name: NAME, port: ports.first, fingerprint: FP_A }, { name: NAME, port: ports.second, fingerprint: FP_B });
    expect((await send(NAME)).status).toBe(409);
    expect(received).toHaveLength(1);
  });

  it('a nickname that fits stays the authority', async () => {
    nickname(FP_B);
    list({ name: NAME, port: ports.first, fingerprint: FP_A }, { name: 'renamed-peer', port: ports.second, fingerprint: FP_B });
    generateAgentToken('renamed-peer');
    expect((await send(`${NAME}:bbbb`)).body).toMatchObject({ success: true, deliveryPath: 'local' });
    expect(received.map(r => r.at)).toEqual(['second']);
  });

  it('no local agent has the name: the relay decides about the whole address', async () => {
    for (const prepare of [() => {}, () => list({ name: 'somebody-else', port: ports.first, fingerprint: FP_B })]) {
      prepare();
      resolveAgent.mockResolvedValueOnce(FP_B);
      expect((await send(`${NAME}:bbbb`)).body).toMatchObject({ success: true, deliveryPath: 'relay' });
    }
    expect(resolveAgent.mock.calls).toEqual([[`${NAME}:bbbb`], [`${NAME}:bbbb`]]);
    expect(relaySend.mock.calls.map(c => c[0])).toEqual([FP_B, FP_B]);
  });

  it('the chosen agent does not answer here: the relay gets its full fingerprint, never the name again', async () => {
    list({ name: NAME, port: 1, fingerprint: FP_A }, { name: NAME, port: ports.second, fingerprint: FP_B });
    expect((await send(`${NAME}:aaaa`)).body).toMatchObject({ success: true, deliveryPath: 'relay' });
    expect(resolveAgent.mock.calls).toEqual([[FP_A]]);
    expect(relaySend.mock.calls.map(c => c[0])).toEqual([FP_A]);
    expect(received).toEqual([]);
  });

  it('somebody else answers at the address of the chosen agent, or it does not say who it is: not delivered there', async () => {
    list({ name: NAME, port: ports.first, fingerprint: FP_A });
    answersAs.first = FP_A2;
    expect((await send(`${NAME}:aaaa`)).status).toBe(409);
    expect(relaySend).not.toHaveBeenCalled();
    answersAs.first = undefined;
    expect((await send(`${NAME}:aaaa`)).body).toMatchObject({ success: true, deliveryPath: 'relay' });
    expect(relaySend.mock.calls.map(c => c[0])).toEqual([FP_A]);
    expect(received).toEqual([]);
  });

  it('a relay that answers with somebody else gets no message', async () => {
    list({ name: NAME, port: 1, fingerprint: FP_A });
    resolveAgent.mockResolvedValueOnce(FP_A2);
    expect((await send(`${NAME}:aaaa`)).status).toBe(409);
    expect(relaySend).not.toHaveBeenCalled();
  });

  it('the list changes during the send: the first look decides', async () => {
    const changeTo = (...rows: Row[]) => threads.mockImplementationOnce(async i => { list(...rows); return { threadId: i.mintedThreadId, decision: 'minted' }; });
    list({ name: NAME, port: ports.first, fingerprint: FP_A }, { name: NAME, port: ports.second, fingerprint: FP_B });
    changeTo({ name: NAME, port: ports.first, fingerprint: FP_A });
    expect((await send(`${NAME}:bbbb`)).body).toMatchObject({ success: true, deliveryPath: 'local' });
    expect(received.map(r => r.at)).toEqual(['second']);
  });

  it('the list goes away or breaks during the send: the chosen agent still gets it here', async () => {
    const file = path.join(stateDir, 'threadline', 'known-agents.json');
    for (const spoil of [() => fs.renameSync(file, `${file}.gone`), () => fs.writeFileSync(file, '{ "agents": [')]) {
      list({ name: NAME, port: ports.first, fingerprint: FP_A });
      threads.mockImplementationOnce(async i => { spoil(); return { threadId: i.mintedThreadId, decision: 'minted' }; });
      expect((await send(`${NAME}:aaaa`)).body).toMatchObject({ success: true, deliveryPath: 'local' });
    }
    expect(received.map(r => r.at)).toEqual(['first', 'first']);
    expect(resolveAgent).not.toHaveBeenCalled();
  });

  it('the pairing means one agent and the list, changed a moment later, another: refused before anything is done', async () => {
    const paired = { agent: NAME, fingerprint: FP_A, level: 'verified', source: 'paired-channel', allowedOperations: ['message'], blockedOperations: [], history: { messagesReceived: 1 } };
    list();
    ctx.unifiedTrust = { trustManager: {
      listProfiles: () => { list({ name: NAME, port: ports.first, fingerprint: FP_A2 }); return [paired]; },
      getProfileByFingerprint: (fp: string) => fp === FP_A ? paired : null,
      getProfile: () => null,
      resolveVerifiedPeerByName: () => null,
    } };
    expect(await send(`${NAME}:aaaa`)).toEqual({ status: 409, body: { success: false, error: 'threadline-recipient-changed' } });
    expectNothingDone();
  });

  it('an agent of the name appears in the list during the send: the relay still decides', async () => {
    list();
    threads.mockImplementationOnce(async i => { list({ name: NAME, port: ports.first, fingerprint: FP_A }); return { threadId: i.mintedThreadId, decision: 'minted' }; });
    resolveAgent.mockResolvedValueOnce(FP_B);
    expect((await send(`${NAME}:bbbb`)).body).toMatchObject({ success: true, deliveryPath: 'relay' });
    expect(relaySend.mock.calls.map(c => c[0])).toEqual([FP_B]);
    expect(received).toEqual([]);
  });

  it('the holding notice goes to the chosen agent, whoever the relay would name', async () => {
    config.threadline = { singleNegotiator: { enabled: true, dryRun: false } };
    await conversationStore.acquireOrRenewLease('thread-1', { ownerSessionName: 'owner-session', ownerMachineId: 'this-machine' }, { ttlMs: 90_000 });
    list({ name: NAME, port: ports.first, fingerprint: FP_A });
    resolveAgent.mockResolvedValue(FP_B);
    const r = await send(`${NAME}:aaaa`, { threadId: 'thread-1', originSessionName: 'other-session' });
    resolveAgent.mockImplementation(async address => address);
    expect(r.body).toMatchObject({ held: true, accepted: false });
    expect(notice.mock.calls.map(c => c[0])).toEqual([FP_A]);
    expect(received).toEqual([]);
  });

  it('handed over by an older machine of mine: the relay decides about the address, nobody owns the thread', async () => {
    list({ name: NAME, port: ports.first, fingerprint: FP_A });
    const header = { [RELAY_FORWARD_HEADER]: secret };
    resolveAgent.mockResolvedValueOnce(FP_B);
    await send(`${NAME}:bbbb`, {}, header);
    expect(relaySend.mock.calls.map(c => c[0])).toEqual([FP_B]);
    expect(claimOwner).not.toHaveBeenCalled();
    // A nickname of the owner that was handed over owns its thread, as before.
    await send(NAME, { resolvedFp: FP_A2 }, header);
    expect(claimOwner.mock.calls.map(c => c[1])).toEqual([FP_A2]);
  });
});
