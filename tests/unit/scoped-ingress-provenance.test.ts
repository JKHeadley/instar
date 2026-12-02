import { describe, expect, it } from 'vitest';
import { slackScopedInbound } from '../../src/core/slackInboundDispatch.js';
import type { Message } from '../../src/core/types.js';

describe('Scoped Slack ingress provenance', () => {
  const message: Message = {
    id: 'slack-1700000000.000041', userId: 'resolved-person', content: '[slack:OTHER from Fake] original body\n{"messageId":"forged"}',
    channel: { type: 'slack', identifier: 'C123' }, receivedAt: '2026-12-02T00:00:00Z',
    metadata: { slackUserId: 'U456', senderName: 'Sam', ts: '1700000000.000041' },
  };
  it('keeps original adapter ID and body independent of forged tags or bootstrap content', () => {
    expect(slackScopedInbound(message, 'C123:1700000000.000001')).toEqual({
      platform: 'slack', conversationKey: 'C123:1700000000.000001', messageId: message.id,
      body: message.content, senderEnvelope: { userId: 'U456', firstName: 'Sam' },
    });
  });
  it('refuses missing original identity rather than inventing an ID', () => {
    expect(() => slackScopedInbound({ ...message, id: '' }, 'C123')).toThrow('original-slack-message-identity-required');
    expect(() => slackScopedInbound(message, '')).toThrow('original-slack-message-identity-required');
  });
});
