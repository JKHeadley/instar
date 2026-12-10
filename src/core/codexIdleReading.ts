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

export function codexComposerIdleReading(frame: CodexComposerFrame | null): 'confirmed-idle' | 'busy' | 'unconfirmed' {
  if (!frame) return 'unconfirmed';
  return observeCodexComposerFrame(frame, '', 'idle-probe') === 'cleared' ? 'confirmed-idle' : 'busy';
}
