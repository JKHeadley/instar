/**
 * Project Momentum S11, lesson 8 (docs/specs/project-momentum-s11-purpose-review.md §6 "Stranded Codex drafts").
 *
 * The session-to-session MessageDelivery path types text into a session and presses Enter, but recorded no
 * stranded-draft marker, so the existing StuckInputSentinel (whose only authority to touch a Codex composer is that
 * marker) never knew a Codex draft was there. This helper records the SAME marker `SessionManager.rawInject` records,
 * from the sanitized text that was actually typed, for `codex-cli` sessions only. It adds no trigger, timer or key:
 * the sentinel handles the draft exactly as it handles one from rawInject. Never throws.
 */
import { CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';

export interface DraftMarkerDeps {
  /** The session's framework, looked up at the moment of delivery (null when the session is not known). */
  frameworkOf: (tmuxSession: string) => string | null | undefined;
  /** SessionManager.recordStrandedDraftMarker. */
  record: (tmuxSession: string, text: string, framework: string) => void;
}

/** Record the marker for a Codex session; returns whether one was recorded. */
export function recordMessageDeliveryDraftMarker(d: DraftMarkerDeps, tmuxSession: string, typedText: string): boolean {
  try {
    const framework = d.frameworkOf(tmuxSession);
    if (framework !== CODEX_CLI_FRAMEWORK) return false;
    d.record(tmuxSession, typedText, framework);
    return true;
  } catch {
    // @silent-fallback-ok: the message was already typed and sent; a missing marker leaves today's behaviour (no recovery), never a lost send
    return false;
  }
}
