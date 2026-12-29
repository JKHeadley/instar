/**
 * Photos or files sent together in Telegram arrive as one message each, and the log keeps no mark that
 * they belong together. This names the rows of one such album, so a reader gets one message.
 */

/** Telegram's own limit for one album. */
const ALBUM_MAX = 10;
/** How a photo or file stands at the front of a row: `historyTextFor` writes `[photo]` and `[file: <name>]`, older rows hold a path. */
const FILE_TAG = /^\[(?:photo|(?:file|image|document):[^\]\n]*)\]\s*/;

/** The fields read here; everything else on a row is left alone. */
export interface AlbumRowLike {
  messageId?: unknown; timestamp?: unknown; fromUser?: unknown; text?: unknown; eventId?: unknown;
  telegramUserId?: unknown; senderName?: unknown; forwarded?: unknown;
}

/** What was written under a photo or file: the row's text without its leading mark. */
export function captionOf(text: string): string { return text.replace(FILE_TAG, '').trim(); }

/**
 * The albums among `rows` (oldest first), each as the row indexes of its members in order. Members have
 * consecutive message numbers, the same sender and the same second, and at most one of them has a caption;
 * Telegram's times are whole seconds. Rows of others may lie between two members. Anything else stays a message of its own.
 */
export function photoAlbums(rows: ReadonlyArray<AlbumRowLike>): number[][] {
  const groups: number[][] = [];
  rows.forEach((row, i) => {
    if (row.fromUser !== true || row.eventId || typeof row.messageId !== 'number' || typeof row.text !== 'string' || !FILE_TAG.test(row.text)) return;
    const at = Date.parse(String(row.timestamp));
    if (!Number.isFinite(at) || at % 1000 !== 0) return;
    const group = groups.at(-1);
    const last = group && rows[group.at(-1)!];
    if (group && last && group.length < ALBUM_MAX && row.messageId === Number(last.messageId) + 1 && at === Date.parse(String(last.timestamp))
      && row.telegramUserId === last.telegramUserId && row.senderName === last.senderName && row.forwarded === last.forwarded) group.push(i);
    else groups.push([i]);
  });
  return groups.filter((g) => g.length > 1 && g.filter((i) => captionOf(String(rows[i]!.text))).length <= 1);
}
