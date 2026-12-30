import { createHash } from 'node:crypto';

/**
 * Which chats a list that is read page by page has shown already. A page ends with a cursor and the next page brings it
 * back; the cursor carries a short mark that names what was shown up to there, so two lists that end at the same chat
 * are never taken for one. A chat whose date changed meanwhile then comes once: it is left out only when it was really
 * shown, never because it should have been.
 *
 * Memory only and bounded. A list this server knows nothing of (after a restart, or begun on another machine) counts as
 * having shown nothing: a chat may then come twice, never not at all.
 */
/** `before`: the mark of the page before. A page that is no longer kept ends the chain. */
interface Page { reader: string; keys: ReadonlySet<string>; before: string | null }

const MARK = /~([0-9a-f]{16})$/;

export class ConversationListShown {
  private readonly pages = new Map<string, Page>();

  constructor(private readonly maxPages = 1_000) {}

  /** The cursor without its mark, and what the pages before this one showed. */
  open(reader: string, marked: string | null): { cursor: string | null; shown: ReadonlySet<string>; before: string | null } {
    const mark = marked === null ? undefined : MARK.exec(marked)?.[1];
    const before = mark !== undefined && this.pages.get(mark)?.reader === reader ? mark : null;
    const shown = new Set<string>();
    for (let p = this.pages.get(before ?? ''); p; p = this.pages.get(p.before ?? '')) for (const k of p.keys) shown.add(k);
    return { cursor: marked === null ? null : marked.replace(MARK, ''), shown, before };
  }

  /** The page gave the reader `keys`; returns the cursor for the next one. */
  close(reader: string, before: string | null, keys: ReadonlySet<string>, nextCursor: string | null): string | null {
    if (nextCursor === null) return null;
    const mark = createHash('sha256').update(JSON.stringify([reader, before ?? '', [...keys].sort()])).digest('hex').slice(0, 16);
    this.pages.delete(mark);
    this.pages.set(mark, { reader, keys, before });
    if (this.pages.size > this.maxPages) this.pages.delete(this.pages.keys().next().value as string);
    return `${nextCursor}~${mark}`;
  }
}
