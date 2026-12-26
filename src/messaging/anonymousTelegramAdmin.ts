import { inboundTopicId } from './telegramTopicSpace.js';

interface GroupPost {
  chat: { id: number; type?: string };
  from?: { id: number };
  sender_chat?: { id: number };
  message_thread_id?: number;
  text?: string;
  pinned_message?: unknown;
  forum_topic_created?: unknown;
  forum_topic_edited?: unknown;
}

export const anonymousAdminNotice = 'Telegram shows me the group name instead of yours. To talk to me here, send the message again as yourself.';

// Telegram's shared group identity cannot identify a person, even if previously registered.
// null continues normal polling, 'silent' consumes the update, a topic receives the explanation.
export function anonymousAdminTopic(
  msg: GroupPost | undefined, config: { chatId: string; issuesChatId?: string }, last: Map<number, number>,
): number | 'silent' | null {
  if (msg?.chat?.type !== 'group' && msg?.chat?.type !== 'supergroup') return null;
  if (msg.sender_chat ? msg.sender_chat.id !== msg.chat.id : msg.from?.id !== 1087968824) return null;
  if (msg.pinned_message || msg.forum_topic_created || msg.forum_topic_edited) return null;
  if (![config.chatId, config.issuesChatId].some(id => String(id) === String(msg.chat.id))) return 'silent';
  const media = ['photo', 'document', 'voice', 'audio', 'video', 'sticker', 'animation', 'video_note', 'location', 'contact', 'poll', 'venue', 'dice'];
  if (!msg.text && !media.some(key => key in msg)) return 'silent';
  // Internal topic numbers already distinguish the main and issues groups.
  const topic = inboundTopicId(msg.chat.id, msg.message_thread_id, config);
  const now = Date.now();
  for (const [id, at] of last) if (now - at >= 60_000) last.delete(id);
  if (last.has(topic)) return 'silent';
  last.set(topic, now);
  return topic;
}
