import { createServer } from 'node:http';
import { once } from 'node:events';
import { it, expect } from 'vitest';
import { postOriginAutomationReply, automationReplyOutcome } from '../../src/messaging/telegram-origin/OriginAutomationReply.js';
import { createConversationDelivery } from '../../src/core/deliverToConversation.js';
import type { ConversationRegistry } from '../../src/core/ConversationRegistry.js';

it('keeps a quiet Telegram receipt distinct from a delivery and a transport failure across the funnel', async () => {
  let attempts = 0;
  const server = createServer((req, res) => {
    req.resume();
    attempts++;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, delivered: false, recorded: true, quietId: 'test-quiet' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test listener did not open');
    expect(typeof automationReplyOutcome).toBe('function');
    const send = createConversationDelivery({
      registry: {} as ConversationRegistry, // positive topic IDs never consult the Slack registry
      followThrough: () => ({ enabled: true, dryRun: false }),
      sendTelegram: async (topicId, text) => {
        const response = await postOriginAutomationReply({ port: address.port, authToken: 'fixture',
          producerId: 'conversation-funnel', topicId, body: { text } });
        const receipt = await automationReplyOutcome(response, 'conversation-funnel');
        return receipt.outcome === 'recorded' ? { delivered: false, outcome: 'recorded' } : response.ok;
      },
      sendSlack: async () => { throw new Error('Unexpected escalation'); },
      auditWouldDeliver: () => {},
    });
    expect(await send(77, 'Water the garden')).toEqual({ delivered: false, outcome: 'recorded' });
    expect(attempts).toBe(1);
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
