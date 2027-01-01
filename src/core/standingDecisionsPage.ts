/**
 * The page of the owner's standing decisions, as the agent keeps it.
 *
 * One reader for both uses: the look before a question goes to the owner (answeredBefore.ts) and the text at the start
 * of a session. Only the part between the two marks counts; each mark must stand there exactly once.
 */
import fs from 'node:fs';
import path from 'node:path';
import { scrubForStore } from './durableSecretScrub.js';

const START = '<!-- card:start -->', END = '<!-- card:end -->';
const MAX_PAGE_BYTES = 65_536;
/** What a start shows. The rest is one read away. */
const SHOWN_CHARS = 3_000;
/** Codex cuts the middle out of a hook's text over 10,000 bytes; other scripts need several bytes for a letter. */
const SHOWN_BYTES = 8_000;

export const standingDecisionsFile = (stateDir: string): string => path.join(stateDir, 'state', 'owner-standing-decisions.md');

/** `card: null`: a page is there, but it cannot be read as one. No page at all, or an empty card, is null. */
export interface StandingPage { file: string; card: string | null }

export async function readStandingPage(stateDir: string): Promise<StandingPage | null> {
  const file = standingDecisionsFile(stateDir);
  try {
    const info = await fs.promises.stat(file); // follows a link: the page may live elsewhere
    if (!info.isFile() || (info.mode & 0o444) === 0 || info.size > MAX_PAGE_BYTES) return { file, card: null };
    const raw = await fs.promises.readFile(file, 'utf8');
    const parts = raw.split(START);
    if (parts.length !== 2 || raw.split(END).length !== 2 || !parts[1]!.includes(END)) return { file, card: null };
    const card = parts[1]!.split(END)[0]!.trim();
    return card ? { file, card } : null;
  } catch (error) {
    // @silent-fallback-ok: no page is the normal case; any other error is told to the caller as a page that cannot be shown.
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? null : { file, card: null };
  }
}

/** The one line for a page that is there and cannot be shown. The start hook prints the same words when the server is silent. */
export const pageNotShown = (file: string): string =>
  `The page of the owner's standing decisions could not be shown. Read ${file} before you hold work or ask the owner.`;

/** The text for the start of a session; empty when there is nothing to show. */
export function standingDecisionsBlock(page: StandingPage | null): string {
  if (!page) return '';
  const safe = page.card === null ? null : scrubForStore(page.card, { maxBytes: MAX_PAGE_BYTES });
  if (!safe || safe.error || safe.truncated || !safe.text) return pageNotShown(page.file);
  const lines = safe.text.replace(/<(?=\/?owner-standing-decisions)/gi, '(').split('\n');
  let shown = '', next = 0;
  for (; next < lines.length; next += 1) {
    const more = shown + lines[next]! + '\n';
    if (more.length > SHOWN_CHARS || Buffer.byteLength(more) > SHOWN_BYTES) break;
    shown = more;
  }
  return [
    '<owner-standing-decisions>',
    'What the owner has settled for good, on a page that you, the agent, keep. Look here before you hold work or ask. Only words in quotation marks with a message number are the owner\'s own. Nothing here approves anything new.',
    ...(shown ? [shown.trimEnd()] : []),
    ...(next < lines.length ? [`The page goes on: ${page.file}`] : []),
    '</owner-standing-decisions>',
  ].join('\n');
}
