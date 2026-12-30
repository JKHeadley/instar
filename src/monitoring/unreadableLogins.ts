/**
 * Records for the agents that the Claude accounts of this machine cannot be read because its keychain
 * refuses, and that it is over once an entry was read again. No person is told: an agent can often repair
 * this itself. It reads only what the server's own keychain reads reported.
 */
import { keychainAnswer } from '../core/keychainRefusal.js';
import { DegradationReporter } from './DegradationReporter.js';

/** A keychain that is locked for a moment, as after waking up, is not recorded. */
export const RECORD_AFTER_MS = 3 * 60_000;
const LOOK_EVERY_MS = 60_000;
const FEATURE = 'claude-logins-unreadable';

/** One look; the fault is recorded once until an entry was read again. */
export function unreadableLoginsLook(hasClaudeAccounts: () => boolean): () => void {
  let recorded = false;
  return () => {
    const answer = keychainAnswer();
    if (answer.state === 'read' && recorded) {
      DegradationReporter.getInstance().resolveFeature(FEATURE);
      recorded = false;
    }
    if (answer.state !== 'refused' || recorded || Date.now() - answer.since < RECORD_AFTER_MS || !hasClaudeAccounts()) return;
    recorded = true;
    DegradationReporter.getInstance().report({
      feature: FEATURE,
      primary: 'read the Claude sign-ins of this machine from its keychain',
      fallback: 'recorded for agents; no account is marked for a new sign-in',
      reason: 'the login keychain of this machine is locked and refuses every read',
      impact: 'The Claude accounts of this machine cannot be used until its keychain is open again. A restart of the machine may open it.',
    });
  };
}

export function startUnreadableLoginsLook(hasClaudeAccounts: () => boolean): NodeJS.Timeout {
  const timer = setInterval(unreadableLoginsLook(hasClaudeAccounts), LOOK_EVERY_MS);
  timer.unref();
  return timer;
}
