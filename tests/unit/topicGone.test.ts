import { describe, it, expect } from 'vitest';
import { classifyTopicSendError, isTopicGoneText } from '../../src/messaging/topicGone.js';

describe('classifyTopicSendError (never-silent-notice-delivery §2.2)', () => {
  it.each([
    ['Telegram API error 400: Bad Request: message thread not found', 'thread-gone'],
    ['400: Bad Request: TOPIC_DELETED', 'thread-gone'],
    ['400: Bad Request: TOPIC_CLOSED', 'topic-closed'],
    ['is_archived', 'topic-closed'],
    ['400: Bad Request: chat not found', 'chat-not-found'],
    ['channel_not_found', 'chat-not-found'],
    ['fetch failed', null],
    ['429: Too Many Requests', null],
  ])('%s → %s', (text, cls) => {
    expect(classifyTopicSendError(text)).toBe(cls);
  });

  it('the old topic-gone test for the lifeline sentinel and burn alerts is unchanged', () => {
    for (const t of ['message thread not found', 'TOPIC_DELETED', 'TOPIC_CLOSED', 'chat not found']) expect(isTopicGoneText(t)).toBe(true);
    for (const t of ['is_archived', 'channel_not_found', 'fetch failed']) expect(isTopicGoneText(t)).toBe(false);
  });
});
