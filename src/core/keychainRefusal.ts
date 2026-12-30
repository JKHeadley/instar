/**
 * What this process last heard from the macOS keychain: whether it is refused, and since when.
 *
 * `security` ends with 36 and no text while the keychain is locked, and with 44 for an entry that does not
 * exist, locked or not. So 36 is the only answer that says "refused", and only an entry that was READ says
 * the keychain is open again. Both keychain readers of the server report here. No program is started and
 * nothing is unlocked; no name and no value is kept.
 */
export const KEYCHAIN_REFUSED_EXIT = 36;

let refusedSince: number | null = null;
let readOnce = false;

/** The exit code of a failed `security` run (`status` from the blocking call, `code` from the other). */
export function isKeychainRefusal(error: unknown): boolean {
  const { status, code } = (error ?? {}) as { status?: unknown; code?: unknown };
  return status === KEYCHAIN_REFUSED_EXIT || code === KEYCHAIN_REFUSED_EXIT;
}

export function noteKeychainAnswer(answer: 'refused' | 'read'): void {
  if (answer === 'read') { refusedSince = null; readOnce = true; } else refusedSince ??= Date.now();
}

/** `refused` with its start, `read` once an entry was read and nothing was refused since, else `unknown`. */
export function keychainAnswer(): { state: 'refused'; since: number } | { state: 'read' | 'unknown' } {
  return refusedSince !== null ? { state: 'refused', since: refusedSince } : { state: readOnce ? 'read' : 'unknown' };
}
