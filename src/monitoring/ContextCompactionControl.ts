import { detectContextExhaustion } from './QuotaExhaustionDetector.js';
import { CLAUDE_WORKING_INDICATORS } from '../core/claudeActivityIndicators.js';

export type TurnScreenState = 'busy' | 'idle' | 'unknown';

/** Lines captured for the turn check: enough to hold a long pasted draft and the busy line above it. */
export const TURN_SCREEN_LINES = 200;

/** Lines of the same capture in which the context wall is looked for (the window used before the turn check). */
export const WALL_CHECK_LINES = 40;

const RULE = /^\s*─{12,}/;
const PROMPT = /^\s*[❯›>]/;
/** Codex/Claude activity line: a glyph, a verb, then "(<elapsed> …" — e.g. "• Working (4m 21s • esc to interrupt) · 1 background terminal running". */
const ACTIVITY_LINE = /^\s*\S\s+\S[^()]*\(\s*(\d+h\s*)?(\d+m\s*)?\d+s\b[^()]*(\)|$)/;

/**
 * Whether a captured screen shows a turn in flight, read by position relative to the input box,
 * never by a phrase anywhere on screen (a quote in message text must not read as busy, and a long
 * draft in the box must not hide a real busy line).
 *   - The input box is the last prompt line (❯ › >) directly under a horizontal rule; it ends at the
 *     next rule. Draft text inside it is ignored.
 *   - Busy if the status lines under the box carry a working hint (Claude: "esc to interrupt" in the
 *     bottom bar; message text never renders there), or if the line just above the box, skipping a
 *     Codex "Queued follow-up inputs" block, is an activity line with an elapsed time.
 *   - A readable screen without a recognisable box falls back to a working hint in its last 8
 *     non-empty lines; if those show a box edge (a rule) but no prompt line, a draft taller than
 *     the capture is hiding the box, and the answer is 'unknown'.
 *   - null, blank, or a capture that threw is 'unknown': callers never act on it.
 */
export function classifyTurnScreen(pane: string | null | undefined): TurnScreenState {
  if (typeof pane !== 'string' || !pane.trim()) return 'unknown';
  const lines = pane.split('\n').map((line) => line.replace(/\s+$/, ''));
  const hasHint = (line: string): boolean => CLAUDE_WORKING_INDICATORS.some((ind) => line.includes(ind));
  let prompt = -1;
  for (let i = lines.length - 1; i > 0; i -= 1) {
    if (PROMPT.test(lines[i]) && RULE.test(lines[i - 1])) { prompt = i; break; }
  }
  if (prompt < 0) {
    const tail = lines.filter((line) => line.trim()).slice(-8);
    if (tail.some(hasHint)) return 'busy';
    // The bottom edge of an input box is on screen but its prompt line is not: a draft taller
    // than the capture hides both the box's top and any busy line above it. Not known.
    if (tail.some((line) => RULE.test(line))) return 'unknown';
    return 'idle';
  }
  let lowerRule = lines.length;
  for (let i = prompt + 1; i < lines.length; i += 1) {
    if (RULE.test(lines[i])) { lowerRule = i; break; }
  }
  if (lines.slice(lowerRule + 1).some(hasHint)) return 'busy';
  // Walk up from the box's upper rule to the nearest output line, skipping a queued-input block.
  let i = prompt - 2;
  const nextNonEmptyUp = (): void => { while (i >= 0 && !lines[i].trim()) i -= 1; };
  nextNonEmptyUp();
  let queued = -1;
  for (let j = i; j >= 0 && j >= i - 400; j -= 1) {
    if (/^\s*•\s+Queued follow-up inputs/.test(lines[j])) { queued = j; break; }
    if (!/^\s{2,}\S/.test(lines[j]) && lines[j].trim()) break;
  }
  if (queued >= 0) { i = queued - 1; nextNonEmptyUp(); }
  return i >= 0 && ACTIVITY_LINE.test(lines[i]) ? 'busy' : 'idle';
}

/** Read a screen for the turn check; a capture that throws is 'unknown'. */
export function readTurnScreen(capture: () => string | null | undefined): TurnScreenState {
  try {
    return classifyTurnScreen(capture());
  } catch {
    // @silent-fallback-ok — an unreadable screen is reported as 'unknown', and every caller holds its action on it.
    return 'unknown';
  }
}

/**
 * Result of one /compact attempt. `sent` says whether /compact reached the session:
 * 'no' (withheld, nothing typed), 'yes', or 'maybe' (the send was refused or threw, and a queued
 * send may still have been typed).
 */
export interface CompactionOutcome {
  cleared: boolean;
  reason?: string;
  sent?: 'no' | 'yes' | 'maybe';
}

export interface ContextCompactionSessionControl {
  injectInternalControlCommand(sessionName: string, conversationId: string, command: '/compact' | '/clear'): boolean;
  captureOutput(sessionName: string, lines: number): string | null;
}

export interface ContextCompactionAttemptOptions {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  pollMs?: number;
  resolveConversationId?: (sessionName: string, topicId: number) => string | null;
}

/**
 * Production composition for SessionRecovery's non-destructive context-wall
 * rung. The triggering topic ID remains authoritative all the way to the
 * action-time control fence; it is never reverse-derived from a tmux name.
 */
export function createContextCompactionAttempt(
  sessionControl: ContextCompactionSessionControl,
  options: ContextCompactionAttemptOptions = {},
): (sessionName: string, topicId: number) => Promise<CompactionOutcome> {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const timeoutMs = options.timeoutMs ?? 30_000;
  const pollMs = options.pollMs ?? 3_000;
  return async (sessionName, topicId) => {
    const conversationId = options.resolveConversationId
      ? options.resolveConversationId(sessionName, topicId)
      : String(topicId);
    if (!conversationId) return { cleared: false, reason: 'conversation-authority-unavailable', sent: 'no' };
    // Never type /compact unless a readable screen shows no turn in flight. Codex refuses it
    // mid-task and the command stays in the input box, where every later message piles up behind
    // it (16 Dec 2026: 12 messages held in one session). Nothing is sent either way.
    const before = readTurnScreen(() => sessionControl.captureOutput(sessionName, TURN_SCREEN_LINES));
    if (before === 'busy') return { cleared: false, reason: 'withheld-working', sent: 'no' };
    if (before === 'unknown') return { cleared: false, reason: 'withheld-unreadable', sent: 'no' };
    let injected: boolean;
    try {
      injected = sessionControl.injectInternalControlCommand(sessionName, conversationId, '/compact');
    } catch {
      // @silent-fallback-ok — reported as an uncertain send; the caller checks the screen again before any restart.
      return { cleared: false, reason: 'inject-failed', sent: 'maybe' };
    }
    if (!injected) return { cleared: false, reason: 'inject-failed', sent: 'maybe' };
    const deadline = now() + timeoutMs;
    // Success needs a readable, idle screen without the wall. A busy or unreadable poll is never
    // success; if polling ends on one, the outcome is unknown, never a failed compaction.
    let last: TurnScreenState = 'unknown';
    while (now() < deadline) {
      await sleep(pollMs);
      let out: string | null = null;
      try {
        out = sessionControl.captureOutput(sessionName, TURN_SCREEN_LINES);
      } catch {
        // @silent-fallback-ok — an unreadable screen is treated as 'unknown': the loop keeps waiting and never acts on it.
        out = null;
      }
      last = classifyTurnScreen(out);
      if (last === 'unknown' || !out) continue;
      const tail = out.split('\n').map((line) => line.trim()).filter(Boolean).slice(-12).join('\n');
      // Codex's refusal of /compact during a task: nothing was compacted.
      if (/disabled while a task is in progress/i.test(tail)) {
        return { cleared: false, reason: 'session-working', sent: 'yes' };
      }
      if (/error during compaction|compaction failed/i.test(tail)) {
        return { cleared: false, reason: 'compaction-error', sent: 'yes' };
      }
      if (last === 'busy') continue;
      // The wall is judged on the recent window only, as before the turn check widened the capture:
      // an old warning further up in the history must not make a cleared session look stuck.
      const recent = out.split('\n').slice(-WALL_CHECK_LINES).join('\n');
      if (!detectContextExhaustion(recent).matched) return { cleared: true, sent: 'yes' };
    }
    if (last !== 'idle') return { cleared: false, reason: 'session-working', sent: 'yes' };
    return { cleared: false, reason: 'timeout', sent: 'yes' };
  };
}
