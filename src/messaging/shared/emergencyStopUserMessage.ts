/**
 * emergencyStopUserMessage — the ONE source of the text a person is shown
 * after an emergency stop, keyed on what actually HAPPENED.
 *
 * W26 lane 1 (addendum). Both emergency-stop paths — the lifeline route
 * (`POST /internal/telegram-forward` in routes.ts) and the conversational
 * path (TelegramAdapter.processUpdate) — used to branch this text on whether
 * a session NAME resolved, not on whether the kill LANDED. So when a kill
 * failed, the API answered `killed:false` and the log said `KILL FAILED`
 * (both correct) while the operator was told "Session terminated." A stop
 * that lies to the operator is worse than a stop that lies to a log: the
 * person acts on it.
 *
 * Three states, three truths. Plain English only — no session names, no
 * paths, no internal identifiers ever reach this text.
 */
import { commandsLeftSentence, type StoppedCommands } from '../../core/stoppedCommands.js';

export type EmergencyStopOutcome = 'no-session' | 'killed' | 'kill-failed';

/**
 * The stop's SCOPE, reported separately from its outcome
 * (reaper-open-work-revival-cmt2813 D1.3). A stop ends exactly one
 * conversation; it no longer pauses revivals for every other one. It names no
 * whole-agent lever on purpose: no chat phrase reaches a whole-agent halt today
 * (CMT-2884).
 */
export const EMERGENCY_STOP_SCOPE_SENTENCE =
  'The stop applied only to this conversation; other conversations keep running.';

export const EMERGENCY_STOP_USER_MESSAGES: Readonly<Record<EmergencyStopOutcome, string>> = Object.freeze({
  'no-session': 'No active session to stop.',
  'killed': 'Session terminated.\n\nSend a new message to start a fresh session.\n\n' + EMERGENCY_STOP_SCOPE_SENTENCE,
  'kill-failed':
    'Stop failed — the session is still running.\n\n'
    + 'Your stop request was recorded, but the session itself could not be halted. '
    + 'Send stop again, or close the session from the dashboard.\n\n'
    + EMERGENCY_STOP_SCOPE_SENTENCE,
});

/** "Session terminated." stays only where it is the whole truth: the session AND its commands have ended. */
export function withCommandsLeft(text: string, commands: StoppedCommands | null | undefined): string {
  const left = commandsLeftSentence(commands);
  return left && text.startsWith('Session terminated.') ? left + text.slice('Session terminated.'.length) : text;
}

/**
 * Resolve the outcome from the two facts the stop paths actually hold:
 * whether a session was bound to the topic, and whether the kill returned
 * true. An unset/false outcome NEVER reads as success.
 */
export function emergencyStopOutcome(sessionName: string | null | undefined, killed: boolean): EmergencyStopOutcome {
  if (!sessionName) return 'no-session';
  return killed === true ? 'killed' : 'kill-failed';
}

export function emergencyStopUserMessage(sessionName: string | null | undefined, killed: boolean, originalMessage?: string,
  commands?: StoppedCommands | null): string {
  const outcome = withCommandsLeft(EMERGENCY_STOP_USER_MESSAGES[emergencyStopOutcome(sessionName, killed)], commands);
  return originalMessage === undefined ? outcome : `${outcome}\n\nYour message:\n${originalMessage}`;
}
