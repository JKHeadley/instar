/**
 * Idle reading for a Codex session (CMT-3178). The topic-profile idle reader
 * used Claude Code's prompt patterns only, so a Codex session never read idle
 * and a profile change waited on it forever. Only an empty composer counts:
 * the dim placeholder at the input origin ('cleared'). A typed draft, a turn in
 * flight ("esc to interrupt"), a modal or any frame the adapter cannot read is
 * busy, and no frame at all is unconfirmed. The probe key and the empty
 * expected digest can never match a real envelope, so typed text is never
 * 'present' here. Kept apart from CodexComposerAdapter.ts, which is
 * Stage-B certified code.
 */
import { observeCodexComposerFrame, type CodexComposerFrame } from './CodexComposerAdapter.js';
import { classifyTurnScreen } from '../monitoring/ContextCompactionControl.js';

const BOX_RULE = /^(?:\x1b\[[\d;:]*m)*─{12,}/;
/** The prompt sign, then only dim text: the placeholder. A typed draft is not dim. */
const EMPTY_PROMPT = /^(?:\x1b\[[\d;:]*m)*›\x1b\[0m \x1b\[2m[^\x1b]+\x1b\[0m\s*$/;
/** The working hint, or the header of messages waiting for a running turn to take them. */
const TURN_SIGN = /esc to interrupt|^\s*•\s+(?:Queued\s+follow-up|Messages\s+to\s+be)\b/im;

/**
 * The full-screen layout of Codex 0.177: the prompt stands between two drawn lines on the
 * alternate screen, which the adapter above refuses. Idle needs both the untouched
 * placeholder with the cursor at its start, and no turn running: a turn sign
 * anywhere on screen counts, because Codex can draw a detail line under its working line, and
 * waiting messages can push that line off the screen.
 */
function emptyBoxedComposer(frame: CodexComposerFrame): boolean {
  if (!frame.stableMetadata || frame.paneInMode || frame.cursorX !== 2 || frame.cursorY < 1) return false;
  const lines = frame.ansiViewport.split('\n');
  const y = frame.cursorY;
  return EMPTY_PROMPT.test(lines[y] ?? '') && BOX_RULE.test(lines[y - 1] ?? '') && BOX_RULE.test(lines[y + 1] ?? '')
    && !TURN_SIGN.test(frame.joinedViewport) && classifyTurnScreen(frame.joinedViewport) === 'idle';
}

export function codexComposerIdleReading(frame: CodexComposerFrame | null): 'confirmed-idle' | 'busy' | 'unconfirmed' {
  if (!frame) return 'unconfirmed';
  return observeCodexComposerFrame(frame, '', 'idle-probe') === 'cleared' || emptyBoxedComposer(frame)
    ? 'confirmed-idle' : 'busy';
}
