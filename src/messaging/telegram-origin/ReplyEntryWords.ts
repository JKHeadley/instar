// What the attention list says of a reply that did not arrive: one set of words for every way a reply can end.
// A file of its own: a running server may load a newer reporter beside modules it already holds.

/** Where a reply was meant to go, for the attention list. A conversation without a known name is told by the
 * time the reply was written, when the time zone is set. */
export function conversationWords(name: string | null, writtenAt?: number, timeZone?: string): { where: string; when: string } {
  if (name) return { where: `\u201c${name}\u201d`, when: '' };
  const where = 'one of our conversations';
  if (!writtenAt || !timeZone) return { where, when: '' };
  try {
    return { where, when: ` (${new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone }).format(writtenAt).replace(' at ', ', ').replace(/\s/g, ' ')})` };
  } catch { return { where, when: '' }; /* @silent-fallback-ok: an unknown zone name means no clock time. */ }
}

/** A reply still under way is no news for the person before this. */
export const LATE_ENTRY_AFTER_MS = 30 * 60_000;

export type ReplyTrouble = 'lost' | 'uncertain' | 'late';
/** `told`: the session that wrote it knows. `automatic`: written by the program, not an answer. */
export function entryWords(trouble: ReplyTrouble, input: { where: string; when: string; told?: boolean; automatic?: boolean }): { title: string; summary: string } {
  const what = `${input.automatic ? 'An automatic message' : 'An answer'} in ${input.where}`;
  if (trouble === 'uncertain') return { title: `${what} may be missing${input.when}`,
    summary: "We can't tell whether it arrived, so we didn't send it twice. If something is missing there, just write." };
  if (trouble === 'lost') return { title: `${what} was lost${input.when}`,
    summary: input.told ? "It didn't arrive. The session that wrote it knows and sends it again if it's still needed."
      : input.automatic ? "It didn't arrive." : "It didn't arrive. If you still need it, write there again." };
  return { title: `${what} is late${input.when}`, summary: "It hasn't arrived yet. We're still trying." };
}
