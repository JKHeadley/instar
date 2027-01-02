/**
 * Records for the agents that the Claude accounts of this machine cannot be read because its keychain
 * refuses, and that it is over once an entry was read again. An agent can often repair this itself, so the
 * owner is told only after half an hour, and only when no other computer and no other provider can do the
 * work: then nothing answers any more, and a restart of the computer is what helps. One line per case; the
 * notice closes by itself. It reads only what the server's own keychain reads reported, and unlocks nothing.
 */
import { keychainAnswer } from '../core/keychainRefusal.js';
import { isLocallyExecutable, type SubscriptionAccount } from '../core/SubscriptionPool.js';
import type { MachineCapacity } from '../core/types.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';
import { DegradationReporter } from './DegradationReporter.js';

/** A keychain that is locked for a moment, as after waking up, is not recorded. */
export const RECORD_AFTER_MS = 3 * 60_000;
/** This long the agents have to repair it before the owner hears of it. */
export const TELL_AFTER_MS = 30 * 60_000;
const LOOK_EVERY_MS = 60_000;
const FEATURE = 'claude-logins-unreadable';

/** The id is one of the server's own outage lines (attentionHubPolicy.ts): sent, not only stored. */
export const UNREADABLE_LOGINS_NOTICE_ID = 'claude-logins-unreadable';

export function unreadableLoginsNotice(computer: string) {
  return {
    id: UNREADABLE_LOGINS_NOTICE_ID,
    conditionKey: UNREADABLE_LOGINS_NOTICE_ID,
    title: `I can't use Claude on ${computer}`,
    summary: "Its saved sign-ins are locked, so I can't answer from there. Please restart it: Apple menu, then Restart. After that I check by myself whether it worked.",
    category: 'degradation',
    priority: 'HIGH' as const,
    sourceContext: FEATURE,
    outage: true,
  };
}

/** The Claude sign-ins of this machine cannot be read, and not only for a moment: no new session on them works here. */
export function claudeLoginsLocked(): boolean {
  const answer = keychainAnswer();
  return answer.state === 'refused' && Date.now() - answer.since >= RECORD_AFTER_MS;
}

/**
 * An account of another provider can be used here, by the rule that chooses accounts for sessions, or another
 * computer of this agent is reachable and says that a new session would work there. A computer whose own
 * sign-ins are locked says it would not (selfQuotaState.ts).
 */
export function canWorkElsewhere(
  accounts: readonly SubscriptionAccount[],
  machines: readonly Pick<MachineCapacity, 'machineId' | 'online' | 'quotaState'>[],
  self: string | null,
): boolean {
  return accounts.some((a) => a.provider !== 'anthropic' && isLocallyExecutable(a))
    || machines.some((m) => m.online && m.machineId !== self && m.quotaState?.blocked !== true);
}

/** False while the notice has not gone out. Without Telegram the record above is all there is. */
export async function tellOwner(telegram: Pick<TelegramAdapter, 'createAttentionItem' | 'attentionDelivery'> | null | undefined, computer: string): Promise<boolean> {
  if (!telegram) return true;
  await telegram.createAttentionItem(unreadableLoginsNotice(computer), { hubOnly: true });
  return !['pending', 'unknown'].includes(telegram.attentionDelivery(UNREADABLE_LOGINS_NOTICE_ID));
}

export interface UnreadableLoginsOwner {
  /** See canWorkElsewhere above. */
  canWorkElsewhere: () => boolean;
  /** Tells the owner. False: it did not go out, so the next look tries again. */
  tell: () => Promise<boolean>;
  /** Closes the notice, also one from before a restart of the server. */
  closeNotice: () => void;
}

let stopsAllWork = false;
/**
 * At the last look the locked sign-ins stopped all work of this agent. The owner hears that from this file, so the
 * warning that no other computer could take over waits (SingleMachineFailoverGapDetector.ts).
 */
export function lockedLoginsStopAllWork(): boolean {
  return stopsAllWork;
}

/** One look; the fault is recorded once, and told at most once, until an entry was read again. */
export function unreadableLoginsLook(hasClaudeAccounts: () => boolean, owner: UnreadableLoginsOwner): () => Promise<void> {
  let recorded = false;
  let told = false;
  let telling = false;
  let noticeMayBeOpen = true;
  return async () => {
    stopsAllWork = false;
    const answer = keychainAnswer();
    if (answer.state === 'read') {
      if (recorded) DegradationReporter.getInstance().resolveFeature(FEATURE);
      if (noticeMayBeOpen && !telling) { owner.closeNotice(); noticeMayBeOpen = false; }
      recorded = told = false;
      return;
    }
    if (answer.state !== 'refused') return;
    const refusedFor = Date.now() - answer.since;
    if (refusedFor < RECORD_AFTER_MS || !hasClaudeAccounts()) return;
    if (!recorded) {
      recorded = true;
      DegradationReporter.getInstance().report({
        feature: FEATURE,
        primary: 'read the Claude sign-ins of this machine from its keychain',
        fallback: 'recorded for agents; no account is marked for a new sign-in',
        reason: 'the login keychain of this machine is locked and refuses every read',
        impact: 'The Claude accounts of this machine cannot be used until its keychain is open again. A restart of the machine may open it.',
      });
    }
    stopsAllWork = !owner.canWorkElsewhere();
    if (told || telling || refusedFor < TELL_AFTER_MS || !stopsAllWork) return;
    telling = noticeMayBeOpen = true;
    try { told = await owner.tell(); } catch { /* @silent-fallback-ok: not told, so the next look tries again */ } finally { telling = false; }
  };
}

export function startUnreadableLoginsLook(hasClaudeAccounts: () => boolean, owner: UnreadableLoginsOwner): NodeJS.Timeout {
  const look = unreadableLoginsLook(hasClaudeAccounts, owner);
  const timer = setInterval(() => {
    void look().catch((error) => console.warn(`[UnreadableLogins] look failed: ${error instanceof Error ? error.message : String(error)}`));
  }, LOOK_EVERY_MS);
  timer.unref();
  return timer;
}
