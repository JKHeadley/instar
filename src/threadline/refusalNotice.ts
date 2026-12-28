/**
 * The signed notice "I refused your message" between two agents (`type: 'delivery-refused'`).
 *
 * It is shown, never acted on: attempts, state, acknowledgment, pairing, trust and repeats stay
 * as they are. It counts only when the key we pinned for that peer signed all seven values, it is
 * addressed to us, and it names a message we really sent to that peer.
 */
import type { EventEmitter } from 'node:events';
import type { AgentTrustManager } from './AgentTrustManager.js';
import type { A2ADeliveryTracker } from './A2ADeliveryTracker.js';
import { isValidMessageId } from './InboundIdLedger.js';
import { sign, verify } from './ThreadlineCrypto.js';

export const REFUSAL_NOTICE_TYPE = 'delivery-refused';
/**
 * The form of the notice, and the mark on our own unencrypted chat: "I understand this notice."
 * An older version would take the notice for a message and start a session. The mark is only a
 * hint for that; it proves nothing about the sender.
 */
export const REFUSAL_NOTICE_VERSION = 1;
/** The one reason we know. The peer's own words are never shown. */
export const ENCRYPTION_REQUIRED_REASON = 'plaintext from a paired agent that has sent encrypted messages before (possible downgrade)';
export type RefusalReason = 'encryption-required' | 'other';

export const REFUSED_NOTE = 'The other agent reported refusing this message.';
export const REFUSED_COPY_NOTE = 'The other agent reported refusing a copy of this message. Another copy arrived.';

/** The signed bytes: these seven values in this order, one line break between them, none at the end. */
function signedBytes(values: string[]): Buffer {
  return Buffer.from(values.join('\n'), 'utf-8');
}

/** A notice for one refused message, signed with this agent's identity key. `content` is what an older version shows. */
export function buildRefusalNotice(privateKey: Buffer, n: { from: string; to: string; refusedMessageId: string; text: string; now?: Date }) {
  const sentAt = (n.now ?? new Date()).toISOString();
  const noticeSignature = sign(privateKey, signedBytes([REFUSAL_NOTICE_TYPE, '1', n.from, n.to, n.refusedMessageId, ENCRYPTION_REQUIRED_REASON, sentAt])).toString('base64');
  return {
    type: REFUSAL_NOTICE_TYPE, version: REFUSAL_NOTICE_VERSION, from: n.from, to: n.to, refusedMessageId: n.refusedMessageId,
    reason: ENCRYPTION_REQUIRED_REASON, sentAt, noticeSignature, content: n.text, text: n.text,
  };
}

/** The proven notice, or null for anything that fails one condition. `pinnedKey` never comes with the message. */
export function readRefusalNotice(
  body: unknown,
  expect: { envelopeFrom: string; self: string; pinnedKey: Buffer | null },
): { refusedMessageId: string; reason: RefusalReason } | null {
  try {
    const b = body as Record<string, unknown>;
    if (!expect.pinnedKey || !expect.self || b.type !== REFUSAL_NOTICE_TYPE || b.version !== REFUSAL_NOTICE_VERSION) return null;
    const { from, to, refusedMessageId, reason, sentAt, noticeSignature } = b;
    const values = [from, to, refusedMessageId, reason, sentAt];
    if (!values.every((v): v is string => typeof v === 'string' && v.length <= 1024 && !/[\r\n]/.test(v))) return null;
    if (typeof noticeSignature !== 'string' || from !== expect.envelopeFrom || to !== expect.self) return null;
    if (!isValidMessageId(refusedMessageId) || Number.isNaN(Date.parse(sentAt as string))) return null;
    if (!verify(expect.pinnedKey, signedBytes([REFUSAL_NOTICE_TYPE, '1', ...values as string[]]), Buffer.from(noticeSignature, 'base64'))) return null;
    return { refusedMessageId: refusedMessageId as string, reason: reason === ENCRYPTION_REQUIRED_REASON ? 'encryption-required' : 'other' };
  } catch {
    return null; // @silent-fallback-ok: a notice that cannot be checked proves nothing and is dropped
  }
}

/** The key of a finished pairing. A key that only waits for its confirmation proves nothing yet. */
function pairedKey(trust: Pick<AgentTrustManager, 'getProfileByFingerprint'> | null | undefined, fp: string): Buffer | null {
  const p = trust?.getProfileByFingerprint(fp);
  if (!p?.peerIdentityPub || (p.pairingState !== 'mutual-verified' && p.pairingState !== 'identity-verified')) return null;
  return Buffer.from(p.peerIdentityPub, 'hex');
}

export const UNPAIRED_PLAINTEXT_NOTE = 'This agent isn’t paired with us. It may refuse this unencrypted message.';

/** The sentence for a message that went out unencrypted to a contact we trust but never paired with, else undefined. */
export function unpairedPlaintextNote(trust: Pick<AgentTrustManager, 'getProfileByFingerprint'> | null | undefined, fp: string): string | undefined {
  try {
    const level = trust?.getProfileByFingerprint(fp)?.level;
    return level && level !== 'untrusted' && !pairedKey(trust, fp) ? UNPAIRED_PLAINTEXT_NOTE : undefined;
  } catch {
    return undefined; // @silent-fallback-ok: the message is already out; its own answer stands
  }
}

/** Record the proven notices the relay client takes out of the stream. Never throws into the client. */
export function wireRefusalNotices(
  client: EventEmitter & { fingerprint?: string | null },
  trust: Pick<AgentTrustManager, 'getProfileByFingerprint'> | null | undefined,
  tracker: () => A2ADeliveryTracker | null | undefined,
): void {
  client.on('refusal-notice', ({ from, body }: { from: string; body: unknown }) => {
    try {
      const notice = readRefusalNotice(body, { envelopeFrom: from, self: String(client.fingerprint ?? ''), pinnedKey: pairedKey(trust, from) });
      if (notice) tracker()?.recordPeerRefusal(from, notice.refusedMessageId, notice.reason);
    } catch (err) {
      // @silent-fallback-ok: a display record must never touch the connection it hears from. Logged.
      console.warn(`[threadline] a refusal notice was not recorded: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}
