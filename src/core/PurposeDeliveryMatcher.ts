/**
 * Project Momentum S11: S11's own delivery matcher (docs/specs/project-momentum-s11-purpose-review.md §6 "The match, for
 * both engines").
 *
 * It reads the destination session's own record of what it received (the Claude Code transcript's user message, or
 * the Codex rollout's user message) and compares it with the brief's envelope hash. It does not depend on Codex Stage
 * B: it reads the files directly. Both sides are normalized the same way, so text that the terminal wrapped across
 * lines, or surrounded with bracketed-paste markers, still matches; different text with the same visible start does
 * not, because the WHOLE normalized message is hashed. A later assistant turn after the matched message is a reply
 * (`responded`). Terminal text never counts either way.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';

export type MatchFramework = typeof CLAUDE_CODE_FRAMEWORK | typeof CODEX_CLI_FRAMEWORK;
export type MatchResult = 'unseen' | 'consumed' | 'responded' | 'unreadable';

/** The bound on how much of a transcript the matcher reads (its newest bytes). */
export const MATCH_MAX_BYTES = 8 * 1024 * 1024;

// eslint-disable-next-line no-control-regex
const PASTE_MARKERS = /\u001b\[20[01]~/g;
// eslint-disable-next-line no-control-regex
const OTHER_ESCAPES = /\u001b\[[0-9;?]*[A-Za-z]/g;

/** Normalize an envelope or a received message identically on both sides (§6). */
export function normalizeEnvelope(text: string): string {
  return String(text ?? '')
    .replace(PASTE_MARKERS, '')
    .replace(OTHER_ESCAPES, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The brief's envelope hash: sha256 of the normalized text. */
export function envelopeHash(text: string): string {
  return crypto.createHash('sha256').update(`purpose-envelope\u0000${normalizeEnvelope(text)}`).digest('hex');
}

/** Frameworks whose received-message record this matcher can read; a brief for any other is refused at intake (§6). */
export function matcherSupports(framework: string | null | undefined): framework is MatchFramework {
  return framework === CLAUDE_CODE_FRAMEWORK || framework === CODEX_CLI_FRAMEWORK;
}

interface Turn { role: 'user' | 'assistant'; text: string }

function claudeTurn(r: Record<string, unknown>): Turn | null {
  if ((r.type !== 'user' && r.type !== 'assistant') || !r.message || typeof r.message !== 'object') return null;
  if (r.isMeta === true || r.isSidechain === true) return null;
  const content = (r.message as Record<string, unknown>).content;
  if (typeof content === 'string') return { role: r.type, text: content };
  if (!Array.isArray(content)) return null;
  const parts = (content as Array<Record<string, unknown>>).filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => String(b.text));
  // A user record holding only tool results is not a received message, and an assistant record of only tool calls is
  // still a reply turn.
  if (r.type === 'user' && parts.length === 0) return null;
  return { role: r.type, text: parts.join('\n') };
}

function codexTurn(r: Record<string, unknown>): Turn | null {
  if (r.type !== 'response_item' || !r.payload || typeof r.payload !== 'object') return null;
  const p = r.payload as Record<string, unknown>;
  if (p.type !== 'message' || (p.role !== 'user' && p.role !== 'assistant') || !Array.isArray(p.content)) return null;
  const text = (p.content as Array<Record<string, unknown>>).map((c) => (typeof c?.text === 'string' ? c.text : '')).join('');
  return { role: p.role, text };
}

/** Read the newest bounded tail of a JSONL file as parsed records (a cut first line is dropped). Null when unreadable. */
function readTail(file: string): Array<Record<string, unknown>> | null {
  let fd: number | null = null;
  try {
    const size = fs.statSync(file).size;
    const start = Math.max(0, size - MATCH_MAX_BYTES);
    const buf = Buffer.alloc(size - start);
    fd = fs.openSync(file, 'r');
    fs.readSync(fd, buf, 0, buf.length, start);
    const lines = buf.toString('utf8').split('\n');
    if (start > 0) lines.shift();
    const out: Array<Record<string, unknown>> = [];
    for (const l of lines) {
      if (!l.trim()) continue;
      try { out.push(JSON.parse(l) as Record<string, unknown>); } catch { /* @silent-fallback-ok: a torn or partial line is skipped; the next pass re-reads the file */ }
    }
    return out;
  } catch (err) {
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.deliveryMatch', primary: 'Read the destination session transcript to match a delivered brief', fallback: 'Leave the delivery row unchanged (unreadable this pass)', reason: `transcript read failed: ${safeFailureClass(err)}`, impact: 'The brief stays handed-off rather than delivered until a later pass can read the transcript.' }, file);
    return null;
  } finally { if (fd !== null) { try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: closing a read-only descriptor */ } } }
}

/**
 * Match one brief against the destination's received-message record: `consumed` when a user message's normalized hash
 * equals the envelope hash, `responded` when an assistant turn follows it, `unseen` otherwise, `unreadable` when the
 * file cannot be read.
 */
export function matchDelivery(input: { framework: MatchFramework; transcriptPath: string | null; envelopeHash: string }): MatchResult {
  if (!input.transcriptPath) return 'unreadable';
  const records = readTail(input.transcriptPath);
  if (!records) return 'unreadable';
  const parse = input.framework === CLAUDE_CODE_FRAMEWORK ? claudeTurn : codexTurn;
  let consumed = false;
  for (const r of records) {
    const t = parse(r);
    if (!t) continue;
    if (!consumed) {
      if (t.role === 'user' && envelopeHash(t.text) === input.envelopeHash) consumed = true;
      continue;
    }
    if (t.role === 'assistant') return 'responded';
  }
  return consumed ? 'consumed' : 'unseen';
}
