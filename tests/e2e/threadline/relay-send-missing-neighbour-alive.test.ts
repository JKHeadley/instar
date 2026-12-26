/**
 * Two real agent servers on one machine, no relay. The sender's list of known agents has lost the
 * neighbour; the machine's registry still names it as running. A send by name must arrive.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { registerAgent } from '../../../src/core/AgentRegistry.js';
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

// HOME → temp: the machine's registry and the agent tokens live under it.
useHermeticHome();

const SENDER = 'missing-row-sender';
const RECEIVER = 'missing-row-receiver';
const portOf = (s: AgentServer) => (s as unknown as { server: { address(): { port: number } } }).server.address().port;

describe('a running neighbour missing from the list is reachable again', () => {
  const projects: TempProject[] = [];
  const servers: AgentServer[] = [];
  const stores: MessageStore[] = [];
  const handed = vi.fn(async () => ({ handled: true, accepted: true, delivered: true, spawned: true, threadId: 't', path: 'cold' }));

  const start = async (name: string) => {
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
    } as never);
    await server.start();
    servers.push(server);
    registerAgent(project.dir, name, portOf(server));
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

  it('a send by name arrives and puts the neighbour back into the list', async () => {
    const list = path.join(sender.project.stateDir, 'threadline', 'known-agents.json');
    fs.writeFileSync(list, JSON.stringify({ agents: [] }));
    const r = await fetch(`http://127.0.0.1:${sender.port}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SENDER}-auth` },
      body: JSON.stringify({ targetAgent: RECEIVER, message: 'hello again' }),
    });
    expect(await r.json()).toMatchObject({ success: true, deliveryPath: 'local', resolvedAgent: RECEIVER });
    expect(r.status).toBe(200);
    await vi.waitFor(() => expect(handed).toHaveBeenCalledTimes(1));
    const { agents } = JSON.parse(fs.readFileSync(list, 'utf-8')) as { agents: Array<Record<string, unknown>> };
    expect(agents).toHaveLength(1);
    expect(agents[0]).toMatchObject({ name: RECEIVER, port: receiver.port, fingerprint: receiver.fingerprint, status: 'unverified' });
  });
});
