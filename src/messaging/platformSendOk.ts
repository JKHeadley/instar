/**
 * A reader-visible message just went out successfully on a platform (docs/specs/never-silent-notice-delivery.md
 * §2.2). Emitted from the two egress doors (Telegram `telegramFetch`, Slack `SlackApiClient.call`) so the
 * never-silent watcher can tell a channel works again. A signal only: listeners never affect the send.
 */
export type SendOkPlatform = 'telegram' | 'slack';
const listeners = new Set<(platform: SendOkPlatform) => void>();

export function onPlatformSendOk(listener: (platform: SendOkPlatform) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notePlatformSendOk(platform: SendOkPlatform): void {
  for (const l of listeners) {
    try { l(platform); } catch { /* @silent-fallback-ok — a listener never affects the send that just succeeded */ }
  }
}

/** Telegram methods whose success puts something a reader sees in the chat. */
export const TELEGRAM_READER_VISIBLE = new Set(['sendMessage', 'sendPhoto', 'sendDocument', 'sendVoice', 'sendVideo', 'sendAudio', 'sendAnimation', 'sendMediaGroup']);
