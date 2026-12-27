/**
 * What a conversation is for, as one line for its standing packet.
 *
 * First the purpose the operator approved (the project registry). Otherwise a sentence of the operator's own that an
 * agent chose, named as chosen and not approved, and only while it stands in the operator's own message. Otherwise
 * nothing: the first message of a conversation is often a greeting or a go-ahead, so no rule guesses from it.
 *
 * `state/purpose-sentences.json` holds the chosen ones, one for a conversation:
 * [{ "topicId": 12, "messageTopicId": 7, "messageId": 345, "words": "..." }]
 * The file is read anew each time, so a row taken out counts at once. Nothing here writes the approved purpose.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { ProjectAnchorLookup } from '../../core/ProjectAnchorRegistry.js';
import { DEFAULT_ZONE } from '../../core/PurposeSchedule.js';
import { scrubSecrets } from '../scrubSecrets.js';
import { mayHoldPaste, PASTED_ARTIFACT_CHARS } from './userCorpus.js';

interface Chosen { topicId: number; messageTopicId: number; messageId: number; words: string }

export interface PurposeSources {
  stateDir: string;
  approved?: (conversationKey: string) => ProjectAnchorLookup;
  /** One message, only when it is the operator's own. */
  operatorMessage: (topicId: number, messageId: number) => { text: string; timestamp: string } | null;
  timezone?: string;
}

/** Longer words are refused, never cut: a cut sentence may say something else. */
export const PURPOSE_WORDS_MAX_CHARS = 400;
/** An approved purpose is the operator's whatever its length; past this the line says where the rest stands. */
export const PURPOSE_APPROVED_MAX_CHARS = 1_000;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Typographic quotes and line breaks differ between the places a sentence is copied from; the letters may not. */
const plain = (s: string) => oneLine(s.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'"));

function dayOf(at: string, timeZone: string): string {
  const day = (zone: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(at));
  try { return day(timeZone); } catch { return day(DEFAULT_ZONE); /* @silent-fallback-ok — an unknown zone name in the config */ }
}

function chosenFor(stateDir: string, topicId: number): Chosen | null {
  let rows: unknown;
  try { rows = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'purpose-sentences.json'), 'utf8')); } catch { return null; /* @silent-fallback-ok — no file is the usual case; an unreadable one shows nothing */ }
  const row = Array.isArray(rows) ? (rows as Array<Chosen | null>).find((r) => r?.topicId === topicId) : null;
  return row && typeof row.words === 'string' ? row : null;
}

/** The line to show, or why a chosen sentence is not shown, or null when nothing is recorded. */
export function purposeLine(topicId: number, s: PurposeSources): { line: string } | { problem: string } | null {
  const zone = s.timezone ?? DEFAULT_ZONE;
  const found = s.approved?.(`telegram:${topicId}`);
  if (found?.status === 'resolved') {
    const purpose = oneLine(found.anchor.purpose);
    const cut = purpose.length > PURPOSE_APPROVED_MAX_CHARS;
    return { line: `Approved by the operator as the purpose: "${cut ? purpose.slice(0, PURPOSE_APPROVED_MAX_CHARS) : purpose}"${cut ? ` … (${purpose.length - PURPOSE_APPROVED_MAX_CHARS} more characters: GET /projects/${found.projectId})` : ''}` };
  }
  const row = chosenFor(s.stateDir, topicId);
  if (!row) return null;
  const message = s.operatorMessage(row.messageTopicId, row.messageId);
  const words = plain(row.words);
  // The words are shown as they stand in the message (quote marks have one length in both), and never from the middle of a word.
  const said = message ? oneLine(message.text) : '';
  const from = words ? plain(said).indexOf(words) : -1;
  const letter = /[\p{L}\p{N}]/u;
  const whole = from >= 0 && !(letter.test(said[from - 1] ?? '') && letter.test(words[0])) && !(letter.test(said[from + words.length] ?? '') && letter.test(words.at(-1)!));
  if (!message || !whole || words.length > PURPOSE_WORDS_MAX_CHARS || scrubSecrets(words) !== words) {
    return { problem: `the sentence chosen for it does not stand in message #${row.messageId} of the operator` };
  }
  if (message.text.length > PASTED_ARTIFACT_CHARS || mayHoldPaste(message.text)) return { problem: `message #${row.messageId} may hold pasted text, so the sentence chosen from it may not be the operator's` };
  // Part of a sentence can say something else than the whole: "…" marks where his goes on.
  const before = said.slice(0, from).trimEnd();
  const after = said.slice(from + words.length);
  const shown = `${before && !/[.!?]$/.test(before) ? '…' : ''}${said.slice(from, from + words.length)}${/[.!?]$/.test(words) || !after || /^[.!?]/.test(after) ? '' : '…'}`;
  return { line: `"${shown}" (the operator's own words, message ${row.messageId} of ${dayOf(message.timestamp, zone)}${row.messageTopicId === topicId ? '' : ` in conversation ${row.messageTopicId}`}; chosen by an agent, not approved by the operator as the purpose)` };
}
