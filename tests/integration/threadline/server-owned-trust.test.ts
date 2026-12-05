import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { AgentDiscovery } from '../../../src/threadline/AgentDiscovery.js';
import { ThreadlineMCPServer } from '../../../src/threadline/ThreadlineMCPServer.js';
import { createServerOwnedTrustClient } from '../../../src/threadline/serverOwnedTrustClient.js';
import { AGENT_NAME, startHarness, type Harness } from './_mcp-http-harness.js';

let harness: Harness | undefined;
const clients: Client[] = [];
const helpers: ThreadlineMCPServer[] = [];

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close();
  for (const helper of helpers.splice(0)) await helper.getServer().close();
  await harness?.close();
  harness = undefined;
});

async function connectHelper(h: Harness, sessionName: string, serverPort = h.port): Promise<Client> {
  const helper = new ThreadlineMCPServer(
    { agentName: AGENT_NAME, protocolVersion: '1.0.0', transport: 'stdio', requireAuth: false },
    {
      discovery: new AgentDiscovery({ stateDir: h.stateDir, selfPath: h.projectDir, selfName: AGENT_NAME, selfPort: h.port }),
      threadResumeMap: h.threadResumeMap,
      trustManager: null,
      callServerOwnedTrustTool: createServerOwnedTrustClient({
        agentName: AGENT_NAME, stateDir: h.stateDir, serverPort, sessionName,
      }),
      auth: null,
      sendMessage: async () => { throw new Error('Unexpected send'); },
      getThreadHistory: async () => { throw new Error('Unexpected history read'); },
      registry: null,
    },
  );
  helpers.push(helper);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await helper.getServer().connect(serverTransport);
  const client = new Client({ name: sessionName, version: '1.0.0' });
  clients.push(client);
  await client.connect(clientTransport);
  return client;
}

describe('server-owned trust tools', () => {
  it('shares trust changes between independent helpers and preserves them after another server write', async () => {
    const h = harness = await startHarness({}, { skipProbe: true });
    h.enabled.value = false;
    const first = await connectHelper(h, 'first-stdio');
    const second = await connectHelper(h, 'second-stdio');

    expect(h.trustManager.setTrustLevel('peer', 'trusted', 'user-granted')).toBe(true);
    const revoked = await first.callTool({ name: 'threadline_trust', arguments: { action: 'revoke', agent: 'peer' } });
    expect(revoked.isError).toBeFalsy();
    expect(h.trustManager.getProfile('peer')).toMatchObject({ level: 'untrusted', source: 'agent-proposal' });
    expect(h.trustManager.setTrustLevel('another-peer', 'trusted', 'user-granted')).toBe(true);

    const read = await second.callTool({ name: 'threadline_trust', arguments: { action: 'get', agent: 'peer' } });
    expect(read).toMatchObject({
      content: [{ type: 'text', text: expect.stringContaining('"level": "untrusted"') }],
    });
    const pairing = await second.callTool({ name: 'threadline_pair', arguments: { action: 'status' } });
    expect(pairing.isError).toBeFalsy();
  });

  it('fails closed when a helper cannot reach its server', async () => {
    const h = harness = await startHarness({}, { skipProbe: true });
    const client = await connectHelper(h, 'unreachable-stdio', 0);
    expect(h.trustManager.setTrustLevel('peer', 'trusted', 'user-granted')).toBe(true);

    const result = await client.callTool({ name: 'threadline_trust', arguments: { action: 'revoke', agent: 'peer' } });
    expect(result).toMatchObject({ isError: true });
    expect(h.trustManager.getProfile('peer')).toMatchObject({ level: 'trusted' });
  });
});
