/**
 * The fixed texts of one yes for documents, dashboard and chats (docs/specs/instar-document-viewer.md §3.6c).
 * The computer, the phone and every machine of the agent build these same lines from what they know
 * themselves and never take them from each other. One LF between the lines, none at the end.
 */
import crypto from 'node:crypto';
import { deviceKeyHashOf } from './AppRecordSignatures.js';

export const CONSENT_DOMAIN = 'instar-computer-link-v2';
export const CONSENT_SCOPE = 'documents+dashboard+chats';
export const CONSENT_PATH = '/mobile/browsers/link/v2/approve';

export interface ConsentTerms {
  requestId: string; linkId: string; chatDeviceId: string;
  computerKeyDigest: string; chatKeyDigest: string; comparisonKey: string;
  machineId: string; approverId: string; host: string; nonce: string;
  /** UTC, whole seconds: the end of all three rights. */
  expiresAt: string;
  appBuild: string;
}

/** The lines joined, or null when one is empty or holds a line break: such a text is never signed or checked. */
function lines(parts: string[]): string | null {
  return parts.every((p) => typeof p === 'string' && p.length > 0 && !/[\r\n]/.test(p)) ? parts.join('\n') : null;
}

/** What each of the computer's two keys signs, so nobody can join two keys that are not in one browser. */
export function linkKeysText(host: string, machineId: string, nonce: string, computerKeyDigest: string, chatKeyDigest: string): string | null {
  return lines(['instar-link-keys-v2', host, machineId, nonce, computerKeyDigest, chatKeyDigest]);
}

/** The key both screens show for the two keys together. */
export function comparisonKeyOf(computerKeyDigest: string, chatKeyDigest: string): string {
  const hash = crypto.createHash('sha256').update(`instar-link-compare-v2\n${computerKeyDigest}\n${chatKeyDigest}`).digest('hex');
  return hash.slice(0, 16).toUpperCase().match(/.{4}/g)!.join('-');
}

/** The 14 lines Face ID signs. */
export function consentStatement(t: ConsentTerms): string | null {
  return lines([CONSENT_DOMAIN, CONSENT_SCOPE, t.requestId, t.linkId, t.chatDeviceId, t.computerKeyDigest, t.chatKeyDigest, t.comparisonKey,
    t.machineId, t.approverId, t.host, t.nonce, t.expiresAt, t.appBuild]);
}

/** A moment as the text carries it: UTC, whole seconds, rounded down. */
export function wholeSeconds(ms: number): string {
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');
}

/**
 * What another machine reads in a phone's signed yes: the host the computer is on, or null when the
 * text is not this kind or names another key, computer, phone or end than the row that carries it.
 */
export function consentHostIn(body: { statement?: unknown; browserPublicKey?: unknown; expiresAt?: unknown }, row: { deviceId: string; linkedByDeviceId: string }): string | null {
  if (typeof body.statement !== 'string' || typeof body.browserPublicKey !== 'string') return null;
  const s = body.statement.split('\n');
  const ok = s.length === 14 && s[0] === CONSENT_DOMAIN && s[1] === CONSENT_SCOPE && s[3] === row.deviceId && s[5] === deviceKeyHashOf(body.browserPublicKey)
    && s[7] === comparisonKeyOf(s[5]!, s[6]!) && s[9] === row.linkedByDeviceId && s[12] === body.expiresAt;
  return ok ? s[10]! : null;
}
