import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { threadlineMcpUrlForListen } from '../core/threadlineMcpSpawn.js';
import { readLocalMcpSecret } from './ThreadlineMcpHttpService.js';
import type { CallServerOwnedTrustTool } from './ThreadlineMCPServer.js';

interface Options {
  stateDir: string;
  agentName: string;
  serverPort: number;
  listenHost?: string;
  sessionName?: string;
}

export function createServerOwnedTrustClient(options: Options): CallServerOwnedTrustTool {
  return async (name, args) => {
    const target = threadlineMcpUrlForListen(options.listenHost, options.serverPort);
    const secret = readLocalMcpSecret(options.stateDir);
    if (!target || !secret) return unavailable();

    const transport = new StreamableHTTPClientTransport(new URL(target.url), {
      requestInit: {
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${secret}`,
          'X-Instar-Session': options.sessionName ?? '',
          'X-Instar-AgentId': options.agentName,
        },
      },
    });
    const client = new Client({ name: 'instar-threadline-stdio-trust', version: '1.0.0' });
    let mutationDispatched = false;
    try {
      await client.connect(transport, { timeout: 4000 });
      mutationDispatched = name === 'threadline_trust' &&
        (args.action === 'grant' || args.action === 'revoke');
      const result = await client.callTool({ name, arguments: args }, CallToolResultSchema, { timeout: 4000 });
      return CallToolResultSchema.parse(result);
    } catch {
      // A dispatched write might have landed. Never replay it or fall back to disk.
      return unavailable(mutationDispatched);
    } finally {
      await client.close().catch(() => { /* @silent-fallback-ok — the completed tool result still stands */ });
    }
  };
}

function unavailable(mutationDispatched = false) {
  return {
    isError: true,
    content: [{
      type: 'text' as const,
      text: mutationDispatched
        ? 'Threadline trust result is unknown. Check current trust before repeating the change.'
        : 'Threadline trust is unavailable from the local agent server.',
    }],
  };
}
