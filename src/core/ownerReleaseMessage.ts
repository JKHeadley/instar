/** Is this message, as this machine recorded it, the owner's own? Only Telegram and the owner's app can answer yes. */
import { checkEligibility } from './attribution/recordEligibility.js';
import type { LocalReader } from './attribution/SourceResolver.js';
import { isOwnersOwnWords, type MaybeOwnerWords } from './ownerWords.js';

export type ConfirmedOwnerMessage = { ok: true; atMs: number } | { ok: false; reason: 'no-such-message' | 'not-the-owner' };

const OWNER = 'owner';

export function ownerMessageReader(deps: { readLocal: LocalReader; ownerId: () => number | undefined }): (conversation: string, message: string) => Promise<ConfirmedOwnerMessage> {
  return async (key, message) => {
    const at = key.indexOf(':');
    const channel = key.slice(0, at), conversation = key.slice(at + 1);
    if (channel !== 'telegram' && channel !== 'app') return { ok: false, reason: 'no-such-message' };
    const found = await deps.readLocal({ channel, conversation, message, date: '' });
    if (!found.row || found.removed || found.pinned || found.strength) return { ok: false, reason: 'no-such-message' };
    const row = found.row;
    const ownerId = deps.ownerId();
    const verdict = checkEligibility({
      channel, conversation, row, person: OWNER, authorship: found.authorship,
      identity: (_channel, id) => (channel === 'app' ? (id === 'app-owner' ? OWNER : null) : ownerId !== undefined && id === String(ownerId) ? OWNER : null),
    });
    // A Telegram message counts only when it is proven that a person wrote it; one from the app came from the owner's own phone.
    const fromPhone = row.via === 'mobile-device' || channel === 'app';
    if (!verdict.eligible || (!fromPhone && verdict.strength !== 'verified')) return { ok: false, reason: 'not-the-owner' };
    if (channel === 'telegram' && !isOwnersOwnWords(row as unknown as MaybeOwnerWords, ownerId)) return { ok: false, reason: 'not-the-owner' };
    return { ok: true, atMs: Date.parse(String(row.timestamp)) };
  };
}
