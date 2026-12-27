/**
 * The words of ONE report, from its agent to the agent that collects reports.
 *
 * Every message of this kind is sealed by the sender for one receiver: encrypted to the receiver's identity key and
 * signed with the sender's. The outer form carries the sender's public key, because the two may never have met; the
 * relay fingerprint proves that key. There is no unsealed form. The outer type is readable, so every reader of the
 * relay can take the message out before a history, an inbox or a session sees it.
 */
import { createHash } from 'node:crypto';
import { edPublicToX25519 } from '@sagemindai/threadline-core';
import type { MessageEncryptor } from './client/MessageEncryptor.js';
import type { MessageEnvelope } from './relay/types.js';
import { decodePlaintextPayload } from './autoAck.js';

export const REPORT_TEXT_OP = 'report-text';
export const REPORT_TEXT_WITHDRAW_OP = 'report-text-withdraw';
export const REPORT_TEXT_RECEIPT_OP = 'report-text-receipt';
export const REPORT_TEXT_OPS: ReadonlySet<string> = new Set([REPORT_TEXT_OP, REPORT_TEXT_WITHDRAW_OP, REPORT_TEXT_RECEIPT_OP]);

/** What the owner saw and approved with one tap. */
export interface ApprovedReport {
  title: string;
  text: string;
  /** The sentence about who gets it and what for, exactly as shown above the button. */
  use: string;
  /** That sentence said that an AI reads it. Without it no model may. */
  aiMayRead: boolean;
}

/** The mark of one approval: another title, text or use gives another one. */
export function approvalDigest(r: ApprovedReport): string {
  return createHash('sha256').update(JSON.stringify([r.title, r.text, r.use, r.aiMayRead])).digest('hex');
}

/** True for a relay envelope that carries one of these messages, read without opening it. */
export function isReportTextEnvelope(envelope: { payload?: unknown }): boolean {
  const type = decodePlaintextPayload(envelope.payload)?.type;
  return typeof type === 'string' && REPORT_TEXT_OPS.has(type);
}

const isKey = (hex: unknown): hex is string => typeof hex === 'string' && /^[0-9a-f]{64}$/.test(hex);

/** The text of the outer message. */
export function sealReportMessage(encryptor: MessageEncryptor, ownKeyHex: string, receiverKeyHex: string, op: string, body: Record<string, unknown>): string {
  if (!REPORT_TEXT_OPS.has(op) || !isKey(ownKeyHex) || !isKey(receiverKeyHex)) throw new Error('report text: unknown kind or key');
  const receiver = Buffer.from(receiverKeyHex, 'hex');
  const sealed = encryptor.encrypt(receiver, edPublicToX25519(receiver), op, { content: JSON.stringify(body), type: op });
  return JSON.stringify({ key: ownKeyHex, sealed });
}

/**
 * Opens one. Null unless the key belongs to the sender the relay names, the signature is that sender's, it was sealed
 * for this agent, and the inner kind is the outer one.
 */
export function openReportMessage(encryptor: MessageEncryptor, from: string, op: string, outer: unknown): { keyHex: string; body: Record<string, unknown> } | null {
  try {
    const { key, sealed } = JSON.parse(String(outer)) as { key: unknown; sealed: MessageEnvelope };
    if (!isKey(key) || key.slice(0, 32) !== from.toLowerCase() || sealed.from !== from || sealed.to !== encryptor.fingerprint) return null;
    const sender = Buffer.from(key, 'hex');
    const inner = encryptor.decrypt(sealed, sender, edPublicToX25519(sender));
    const body: unknown = inner.type === op ? JSON.parse(inner.content) : null;
    return body && typeof body === 'object' && !Array.isArray(body) ? { keyHex: key, body: body as Record<string, unknown> } : null;
  } catch {
    return null; // @silent-fallback-ok: what cannot be opened is not kept and not answered; the caller counts it
  }
}
