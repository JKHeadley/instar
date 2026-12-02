import type { Message, ScopedInboundMessage } from './types.js';

/** Preserve authenticated adapter identity before bootstrap or history shaping. */
export function slackScopedInbound(message: Message, routingKey: string): ScopedInboundMessage {
  if (!message.id || !routingKey) throw new Error('original-slack-message-identity-required');
  const userId = typeof message.metadata?.slackUserId === 'string' ? message.metadata.slackUserId : message.userId;
  const firstName = typeof message.metadata?.senderName === 'string' ? message.metadata.senderName : undefined;
  return { platform: 'slack', conversationKey: routingKey, messageId: message.id, body: message.content,
    senderEnvelope: { userId, ...(firstName ? { firstName } : {}) } };
}
