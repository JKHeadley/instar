/**
 * quietSession: has a session taken a message and then simply stopped, without an answer?
 *
 * The facts come first and cost no model: the screen, the session's own record and its programs. Only when all of
 * them are still, a model that reads the screen decides. Whatever cannot be read counts as "not quiet": a session
 * that is left alone costs a wait, a working one that is restarted loses its work.
 */
import { paneShowsOpenMenu } from '../core/openMenu.js';
import { JEV_CONFIDENT_AT, type SilenceVerdict } from './neverSilent/ConversationSilenceJudge.js';

/** The screen and the session's own record must both have been still for this long. */
export const QUIET_FOR_MS = 5 * 60_000;
/** For one message the model is asked at most this often, this far apart. */
export const QUIET_ASKS = 3;
export const QUIET_ASK_WAIT_MS = 10 * 60_000;

export interface QuietSessionReads {
  screen: (sessionName: string) => Promise<string | null>;
  /** A session the owner protects from being ended. */
  isProtected: (sessionName: string) => boolean;
  workState: (sessionName: string) => Promise<'working' | 'idle' | 'indeterminate'>;
  /** When the session last wrote to its own record (ms), or null when that cannot be read. */
  recordChangedAt: (sessionName: string) => number | null;
  judge: (sessionName: string, acceptedAt: number, pane: string, measured: string[]) => Promise<SilenceVerdict | null>;
  /** The ordinary restart: the conversation goes on, the waiting message is handed over with it. */
  restart: (sessionName: string, stillWanted: () => boolean) => Promise<boolean>;
}

/** The screen when every fact says "still", else null. */
export async function stillScreen(reads: QuietSessionReads, sessionName: string, now: number): Promise<string | null> {
  if (reads.isProtected(sessionName)) return null;
  const changedAt = reads.recordChangedAt(sessionName);
  if (changedAt === null || now - changedAt < QUIET_FOR_MS) return null;
  if (await reads.workState(sessionName) !== 'idle') return null;
  const screen = await reads.screen(sessionName);
  return screen?.trim() && !paneShowsOpenMenu(screen) ? screen : null;
}

/** Idle with the message, or idle without a trace of it: in both nobody is working on an answer. Unsure is no. */
export function saysQuiet(v: SilenceVerdict | null): boolean {
  return !!v && !v.truncated && v.confidence >= JEV_CONFIDENT_AT
    && (v.silenceClass === 'gone-quiet' || v.silenceClass === 'message-not-delivered');
}
