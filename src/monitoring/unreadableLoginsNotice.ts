/**
 * One notice when the Claude accounts of this machine cannot be read because its keychain refuses, and its
 * silent close when an entry was read again. It reads only what the server's own keychain reads reported.
 */
import { keychainAnswer } from '../core/keychainRefusal.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';

/** A keychain that is locked for a moment, as after waking up, is not told. */
export const TELL_AFTER_MS = 3 * 60_000;
const LOOK_EVERY_MS = 60_000;

export interface UnreadableLoginsNoticeDeps {
  telegram: Pick<TelegramAdapter, 'createAttentionItem' | 'clearAttentionCondition'>;
  machineId: string;
  machineName: () => string;
  hasClaudeAccounts: () => boolean;
}

/** One look. The row has one id per machine, so a repeated look or a restart never tells a second time. */
export function unreadableLoginsLook(deps: UnreadableLoginsNoticeDeps): () => Promise<void> {
  const id = `logins-unreadable:${deps.machineId.replace(/[^\w-]/g, '-').slice(0, 128)}`;
  let told: boolean | null = null; // null: a row from before this start may still be open
  return async () => {
    const answer = keychainAnswer();
    if (answer.state === 'read' && told !== false) {
      deps.telegram.clearAttentionCondition({ id }, 'the accounts can be read again', { reconcile: true });
      told = false;
    }
    if (answer.state !== 'refused' || told === true || Date.now() - answer.since < TELL_AFTER_MS || !deps.hasClaudeAccounts()) return;
    const text = `The Claude accounts on ${deps.machineName()} can't be read right now. Restarting that computer may fix it.`;
    await deps.telegram.createAttentionItem({ id, title: 'Claude accounts can\'t be read', summary: text, description: text,
      category: 'general', priority: 'HIGH', sourceContext: 'unreadable-logins', outage: true });
    told = true;
  };
}

export function startUnreadableLoginsNotice(deps: UnreadableLoginsNoticeDeps): NodeJS.Timeout {
  const look = unreadableLoginsLook(deps);
  const timer = setInterval(() => {
    look().catch(() => console.warn('[unreadable-logins] the notice could not be saved; the next look tries again'));
  }, LOOK_EVERY_MS);
  timer.unref();
  return timer;
}
