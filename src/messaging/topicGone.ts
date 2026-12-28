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
 * How Telegram itself refused (400) a message for its topic, or null. With the durable send store the
 * error carries only this class, never Telegram's words; without the store it is read from the text.
 * `telegram-400` alone says nothing: a 400 has many other reasons.
 */
export function topicRefusal(err: unknown): TopicSendErrorClass | null {
  const known = (err as { topicRefusal?: TopicSendErrorClass } | null | undefined)?.topicRefusal;
  if (known) return known;
  const text = err instanceof Error ? err.message : String(err);
  return text.startsWith('Telegram API error') && text.includes('(400)') ? classifyTopicSendError(text) : null;
}

/** The topic no longer exists: the message was refused, so it cannot have arrived. */
export function refusedAsGone(err: unknown): boolean {
  return topicRefusal(err) === 'thread-gone';
}

/** Put a new Lifeline topic into the saved Telegram settings and keep the numbers it had before, so replies to those still arrive after a restart. */
export function replaceLifelineTopic(settings: { lifelineTopicId?: unknown; lifelineFormerTopicIds?: unknown }, topicId: number): void {
  const former = [...(Array.isArray(settings.lifelineFormerTopicIds) ? settings.lifelineFormerTopicIds : []), settings.lifelineTopicId]
    .filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 1 && id !== topicId);
  settings.lifelineTopicId = topicId;
  if (former.length) settings.lifelineFormerTopicIds = [...new Set(former)];
  else delete settings.lifelineFormerTopicIds;
}

/**
 * The "topic gone" test used by the lifeline sentinel and burn alerts, kept exactly as it was
 * (deleted, closed, or chat not found all count as gone for those Telegram-only callers).
 */
export function isTopicGoneText(text: string): boolean {
  return /message thread not found|thread not found|topic[ _-]?deleted|topic[ _-]?closed|chat not found/i.test(text);
}
