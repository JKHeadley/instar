// App messages and button replies get random numbers starting here (TelegramAdapter).
export const APP_MESSAGE_BASE = 2 ** 52;

/** Telegram numbers survive clock skew. Across app rows only record order can break a time tie. */
export function topicMessagePrecedes(
  first: number, second: number, firstAt: number, secondAt: number,
  earlierRow?: () => boolean | null,
): boolean {
  if (first === second) return false;
  if (Math.max(first, second) < APP_MESSAGE_BASE || !Number.isFinite(firstAt) || !Number.isFinite(secondAt)) {
    return first < second;
  }
  return firstAt === secondAt ? earlierRow?.() === true : firstAt < secondAt;
}
