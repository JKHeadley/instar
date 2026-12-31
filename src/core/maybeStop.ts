import type { SessionManager } from './SessionManager.js';

export function maybeStop(reason: string) {
  return { category: 'maybe-stop', action: { type: 'deliver-now' }, reason } as const;
}
export type MaybeStop = ReturnType<typeof maybeStop>;

/** Who sent this message, where and when, as the ingress path verified it. */
export interface StopOrigin { chatId: number; messageId: number; fromUserId: number; sentAt: number }

// Only the two verified ingress paths can mark the actual Message. Neither
// text nor copied metadata can authorize a key press. Keep the original text
// intact for logging, signature verification and command handling.
const pending = new WeakMap<object, StopOrigin | null>();
export function deliverMaybeStop(message: object, origin: StopOrigin | null = null): void {
  pending.set(message, origin);
}

export function maybeStopText(message: object, text: string): string {
  return pending.has(message) ? 'This may be a stop. Read it first. If it is one, stop, and end the commands you started that are still running. If it is not, answer it, leave running commands alone and go on with your work.\n' + text : text;
}

/** For a session on another machine: that machine presses the key, right before the message goes there. */
export function interruptOrigin(message: object): StopOrigin | null {
  return pending.get(message) ?? null;
}

// Only after local routing has selected a live target. Escape goes into the
// same pane queue before submit. Idle and unreadable panes need no key.
export async function interruptMaybeStop(
  message: object, session: string, manager: Pick<SessionManager, 'checkSessionWorkState' | 'sendKey'>,
): Promise<void> {
  if (!pending.delete(message)) return;
  try {
    const state = await manager.checkSessionWorkState(session, { residentHelpersIdle: true, ownBackgroundIdle: true });
    if (state === 'working') manager.sendKey(session, 'Escape');
  } catch {
    // @silent-fallback-ok — a failed probe or key must never prevent delivery with the warning.
  }
}
