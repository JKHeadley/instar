/**
 * One classifier for "this topic/channel cannot take the message" send errors, shared so the
 * callers stay in step (docs/specs/never-silent-notice-delivery.md §2.2).
 *
 * - `thread-gone`: the topic was deleted (Telegram "message thread not found" / TOPIC_DELETED).
 * - `topic-closed`: the topic or channel still exists but is closed or archived (people can read it).
 * - `chat-not-found`: the whole chat is unreachable for the bot (bot removed, wrong chat id).
 *
 * Telegram's and Slack's own error texts; never message content.
 */
export type TopicSendErrorClass = 'thread-gone' | 'topic-closed' | 'chat-not-found';

export function classifyTopicSendError(text: string): TopicSendErrorClass | null {
  if (/message thread not found|thread not found|topic[ _-]?deleted/i.test(text)) return 'thread-gone';
  if (/topic[ _-]?closed|is_archived|channel[ _-]?archived/i.test(text)) return 'topic-closed';
  if (/chat not found|channel_not_found/i.test(text)) return 'chat-not-found';
  return null;
}

/**
 * The "topic gone" test used by the lifeline sentinel and burn alerts, kept exactly as it was
 * (deleted, closed, or chat not found all count as gone for those Telegram-only callers).
 */
export function isTopicGoneText(text: string): boolean {
  return /message thread not found|thread not found|topic[ _-]?deleted|topic[ _-]?closed|chat not found/i.test(text);
}
