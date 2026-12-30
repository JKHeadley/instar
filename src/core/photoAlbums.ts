/** Group incoming Telegram media for display without changing the log. */

/** Telegram's own limit for one album. */
const ALBUM_MAX = 10;
/** How a photo or file stands at the front of a row: `historyTextFor` writes `[photo]` and `[file: <name>]`, older rows hold a path. */
const FILE_TAG = /^\[(?:photo|(?:file|image|document):[^\]\n]*)\]\s*/;

/** The fields read here; everything else on a row is left alone. */
export interface AlbumRowLike {
  messageId?: unknown; timestamp?: unknown; fromUser?: unknown; text?: unknown; eventId?: unknown;
  albumId?: unknown; topicId?: unknown; channelId?: unknown; platformUserId?: unknown;
  telegramUserId?: unknown; senderName?: unknown; forwarded?: unknown;
}

/** What was written under a photo or file: the row's text without its leading mark. */
export function captionOf(text: string): string { return text.replace(FILE_TAG, '').trim(); }

/**
 * Return row indexes in arrival order. A Telegram album can cross seconds and skip numbers.
 * Unmarked rows retain the old time, sequence, sender and caption checks.
 */
export function photoAlbums(rows: ReadonlyArray<AlbumRowLike>): number[][] {
  const groups: number[][] = [];
  const marked = new Map<string, number[]>();
  let legacy: number[] | undefined;
  rows.forEach((row, i) => {
    if (row.fromUser !== true || row.eventId || typeof row.messageId !== 'number' || typeof row.text !== 'string' || !FILE_TAG.test(row.text)) return;
    if (row.albumId !== undefined) {
      legacy = undefined;
      if (typeof row.albumId !== 'string' || !/^\d{1,32}$/.test(row.albumId)) return;
      const sender = row.telegramUserId ?? row.platformUserId;
      const key = JSON.stringify([row.topicId ?? row.channelId, sender, sender == null ? row.senderName : null, row.albumId]);
      const album = marked.get(key);
      if (album) album.push(i);
      else {
        const first = [i];
        marked.set(key, first);
        groups.push(first);
      }
      return;
    }
    const at = Date.parse(String(row.timestamp));
    if (!Number.isFinite(at) || at % 1000 !== 0) return;
    const group = legacy;
    const last = group && rows[group.at(-1)!];
    if (group && last && group.length < ALBUM_MAX && row.messageId === Number(last.messageId) + 1 && at === Date.parse(String(last.timestamp))
      && row.telegramUserId === last.telegramUserId && row.senderName === last.senderName && row.forwarded === last.forwarded) group.push(i);
    else { legacy = [i]; groups.push(legacy); }
  });
  return groups.filter((g) => g.length > 1 && (rows[g[0]!]!.albumId !== undefined || g.filter((i) => captionOf(String(rows[i]!.text))).length <= 1));
}
