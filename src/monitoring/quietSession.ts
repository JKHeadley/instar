/**
 * quietSession: has a session taken a message and then simply stopped, without an answer?
 *
 * The facts come first and cost no model: the screen, the session's own record and its programs. Only when all of
 * them are still, a model that reads the screen decides. Whatever cannot be read counts as "not quiet": a session
 * that is left alone costs a wait, a working one that is restarted loses its work.
 */
import { paneShowsOpenMenu } from '../core/openMenu.js';
import type { SilenceVerdict } from './neverSilent/ConversationSilenceJudge.js';

/** The screen and the session's own record must both have been still for this long. */
export const QUIET_FOR_MS = 5 * 60_000;
/** Ending a session asks for a surer answer than telling a person why it is silent. */
const QUIET_CONFIDENT_AT = 0.8;
/** For one message the model answers at most this often, this far apart. A call without an answer is asked again after the same time. */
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
  /** The ordinary restart: the conversation goes on, the waiting message is handed over with it. False = no new session was started. */
  restart: (sessionName: string, stillWanted: () => boolean) => Promise<boolean>;
}

/** Whether the session's own record has stood still long enough; also asked right before the session is ended. */
export function recordStill(reads: QuietSessionReads, sessionName: string, now: number): boolean {
  const changedAt = reads.recordChangedAt(sessionName);
  return changedAt !== null && now - changedAt >= QUIET_FOR_MS;
}

/** The screen when every fact says "still", else null. */
export async function stillScreen(reads: QuietSessionReads, sessionName: string, now: number): Promise<string | null> {
  if (reads.isProtected(sessionName) || !recordStill(reads, sessionName, now)) return null;
  if (await reads.workState(sessionName) !== 'idle') return null;
  const screen = await reads.screen(sessionName);
  return screen?.trim() && !paneShowsOpenMenu(screen) ? screen : null;
}

/** Idle with the message, or idle without a trace of it: in both nobody is working on an answer. Unsure is no. */
export function saysQuiet(v: SilenceVerdict | null): boolean {
  return !!v && !v.truncated && v.confidence >= QUIET_CONFIDENT_AT
    && (v.silenceClass === 'gone-quiet' || v.silenceClass === 'message-not-delivered');
}
