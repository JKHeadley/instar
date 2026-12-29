/**
 * Two real agent servers on one machine, no relay. The sender knows one agent of the name.
 * "name:prefix" arrives when the prefix is that agent's, and is refused when it is another one's.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { HandshakeManager } from '../../../src/threadline/HandshakeManager.js';
import { IdentityManager } from '../../../src/threadline/client/IdentityManager.js';
import { MessageStore } from '../../../src/messaging/MessageStore.js';
import { MessageFormatter } from '../../../src/messaging/MessageFormatter.js';
import { MessageDelivery } from '../../../src/messaging/MessageDelivery.js';
import { MessageRouter } from '../../../src/messaging/MessageRouter.js';
import { generateAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import { createTempProject, createMockSessionManager } from '../../helpers/setup.js';
import type { TempProject } from '../../helpers/setup.js';
import type { InstarConfig } from '../../../src/core/types.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';
import { AgentTrustManager } from '../../../src/threadline/AgentTrustManager.js';
import { ExternalOperationGate } from '../../../src/core/ExternalOperationGate.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { computeFingerprint } from '../../../src/threadline/client/MessageEncryptor.js';

// HOME → temp: the machine's registry and the agent tokens live under it.
useHermeticHome();

const SENDER = 'exact-name-sender';
const RECEIVER = 'exact-name-receiver';
const portOf = (s: AgentServer) => (s as unknown as { server: { address(): { port: number } } }).server.address().port;

describe('"name:prefix" between two running agents', () => {
  const projects: TempProject[] = [];
  const servers: AgentServer[] = [];
  const stores: MessageStore[] = [];
  const handed = vi.fn(async () => ({ handled: true, accepted: true, delivered: true, spawned: true, threadId: 't', path: 'cold' }));

  const start = async (name: string, more: (stateDir: string) => object = () => ({})) => {
    const project = createTempProject();
    projects.push(project);
    const dir = path.join(project.stateDir, 'messages');
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(path.join(project.stateDir, 'threadline'), { recursive: true });
    const store = new MessageStore(dir);
    await store.initialize();
    stores.push(store);
    const delivery = new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false, sendKeys: () => true,
    });
    generateAgentToken(name);
    const identity = new IdentityManager(project.stateDir).getOrCreate();
    const server = new AgentServer({
      config: {
        projectName: name, projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: `${name}-auth`, requestTimeoutMs: 5000, version: '0.0.1',
        sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
        scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {}, users: [],
      } as unknown as InstarConfig,
      sessionManager: createMockSessionManager() as never,
      state: project.state,
      messageRouter: new MessageRouter(store, delivery, { localAgent: name, localMachine: 'test-machine', serverUrl: 'http://localhost:0' }),
      handshakeManager: new HandshakeManager(project.stateDir, name),
      threadlineRouter: { handleInboundMessage: handed } as never,
      ...more(project.stateDir),
    } as never);
    await server.start();
    servers.push(server);
    return { project, port: portOf(server), fingerprint: identity.fingerprint };
  };

  let sender: Awaited<ReturnType<typeof start>>;
  let receiver: Awaited<ReturnType<typeof start>>;

  beforeAll(async () => {
    receiver = await start(RECEIVER);
    sender = await start(SENDER);
  }, 60_000);

  afterAll(async () => {
    for (const s of servers) await s.stop();
    for (const s of stores) await s.destroy();
    for (const p of projects) p.cleanup();
  });

  const send = async (targetAgent: string) => {
    const r = await fetch(`http://127.0.0.1:${sender.port}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SENDER}-auth` },
      body: JSON.stringify({ targetAgent, message: 'hello' }),
    });
    return { status: r.status, body: await r.json() as Record<string, unknown> };
  };

  it('another agent\'s prefix is refused and nothing arrives; the right prefix arrives', async () => {
    fs.writeFileSync(path.join(sender.project.stateDir, 'threadline', 'known-agents.json'), JSON.stringify({
      agents: [{ name: RECEIVER, port: receiver.port, path: receiver.project.dir, fingerprint: receiver.fingerprint }],
    }));
    const other = (receiver.fingerprint.startsWith('0') ? '1' : '0') + receiver.fingerprint.slice(1, 8);
    const refused = await send(`${RECEIVER}:${other}`);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toContain(receiver.fingerprint);
    expect(handed).not.toHaveBeenCalled();

    expect(await send(`${RECEIVER}:${receiver.fingerprint.slice(0, 8)}`)).toMatchObject({ status: 200, body: { success: true, deliveryPath: 'local', resolvedAgent: RECEIVER } });
    await vi.waitFor(() => expect(handed).toHaveBeenCalledTimes(1));
  });

  it('a running server reads the short address of a paired agent and holds the send to that agent', async () => {
    const paired = generateIdentityKeyPair().publicKey;
    const fingerprint = computeFingerprint(paired);
    const other = (fingerprint.startsWith('0') ? '1' : '0') + fingerprint.slice(1);
    const agent = await start('short-address-sender', stateDir => {
      const trustManager = new AgentTrustManager({ stateDir });
      trustManager.markInviteVerified(fingerprint, {
        peerIdentityPub: paired.toString('hex'), ownIdentityPub: generateIdentityKeyPair().publicKey.toString('hex'),
        displayName: 'Paired Example', via: 'fixture invite',
      });
      return { unifiedTrust: { trustManager }, operationGate: new ExternalOperationGate({ stateDir, services: {}, readOnlyServices: [] }) };
    });
    const post = async (route: string, body: object) => {
      const r = await fetch(`http://127.0.0.1:${agent.port}${route}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer short-address-sender-auth' }, body: JSON.stringify(body),
      });
      return { status: r.status, body: await r.json() as Record<string, unknown> };
    };
    const short = fingerprint.slice(0, 8);
    expect(await post('/operations/evaluate', {
      service: 'threadline', mutability: 'modify', reversibility: 'reversible', description: 'Threadline message',
      tool_name: 'threadline_send', tool_input: { agentId: short, message: 'hello' },
    })).toMatchObject({ status: 200, body: { action: 'proceed', recipientFingerprint: fingerprint } });
    expect(await post('/threadline/relay-send', { targetAgent: `${short}:${other}`, message: 'hello' }))
      .toMatchObject({ status: 409, body: { error: 'threadline-recipient-changed' } });
  });
});
