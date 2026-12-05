import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, it } from 'vitest';
import { AGENT_NAME, AGENT_TOKEN, startHarness } from '../../integration/threadline/_mcp-http-harness.js';

it.each(['127.0.0.1', '::1'] as const)(
  'routes trust from the real stdio entry through the running server on %s',
  async (listenHost) => {
    const h = await startHarness({}, { skipProbe: true, listenHost });
    const client = new Client({ name: 'test-stdio', version: '1.0.0' });
    try {
      const listener = { meshTransport: { bindHost: listenHost } };
      fs.writeFileSync(path.join(h.stateDir, 'config.json'), JSON.stringify({
        port: h.port, multiMachine: listener,
      }));
      await client.connect(new StdioClientTransport({
        command: process.execPath,
        args: [
          path.resolve('node_modules/vite-node/vite-node.mjs'),
          path.resolve('src/threadline/mcp-stdio-entry.ts'), '--',
          '--state-dir', h.stateDir, '--agent-name', AGENT_NAME,
        ],
        env: {
          INSTAR_AUTH_TOKEN: AGENT_TOKEN,
          INSTAR_SESSION_NAME: 'test-stdio',
          THREADLINE_REGISTRY: 'false',
        },
        stderr: 'pipe',
      }));
      expect(h.trustManager.setTrustLevel('peer', 'trusted', 'user-granted')).toBe(true);
      const result = await client.callTool({
        name: 'threadline_trust', arguments: { action: 'revoke', agent: 'peer' },
      });
      expect(result.isError).toBeFalsy();
      expect(h.trustManager.getProfile('peer')).toMatchObject({
        level: 'untrusted', source: 'agent-proposal',
      });
    } finally {
      await client.close();
      await h.close();
    }
  },
);
