/**
 * The silent receipt between two agents on one machine.
 *
 * `POST /messages/relay-agent` answers "accepted" before any session has the message, so
 * the sender never learned that it arrived and sent it again. When the message has reached
 * a live session, the receiving server now tells the sending server once, with the id only.
 *
 * A receipt ends the repeats of that one message. It is no reply, no sign of life and no
 * proof that anybody read it: the sender's record keeps waiting for an answer, and the
 * silent-agent warning keeps its time.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { getAgentToken } from '../messaging/AgentTokenManager.js';
import { selectFingerprintTarget } from './backupRoutes.js';
import type { ThreadlineHandleResult } from './ThreadlineRouter.js';

export const LOCAL_HANDOFF_RECEIPT_VERSION = 1;
const SEND_TIMEOUT_MS = 5000;

/** The sender's stamp, inside the signed message: "I understand handoff receipts." */
export function wantsHandoffReceipt(message: unknown): boolean {
  return (message as { localHandoffReceiptVersion?: unknown } | null)?.localHandoffReceiptVersion === LOCAL_HANDOFF_RECEIPT_VERSION;
}

/** Any body that carries the marker is a receipt and goes nowhere else, also when it is malformed. */
export function isHandoffReceiptBody(body: unknown): boolean {
  return typeof body === 'object' && body !== null && 'localHandoffReceiptVersion' in body;
}

/** A receipt this version understands. */
export function isHandoffReceipt(body: unknown): boolean {
  return wantsHandoffReceipt(body) && (body as { type?: unknown }).type === 'ack';
}

/** Did the message reach a live session? A message typed into a busy one is known only later. */
async function reachedSession(result: ThreadlineHandleResult): Promise<boolean> {
  if (result.deliveryPending) return (await result.deliveryPending).delivered === true;
  return result.delivered === true;
}

interface HandoffReceiptTarget {
  /** Proven by the signature of the message this answers. */
  peerFp: string;
  messageId: string;
  /** The thread as the sender wrote it; this end may have filed the message under another one. */
  threadId: string;
}

/**
 * One attempt, never throws. The address comes from our own list of neighbours, found by the
 * proven fingerprint; no match or two matches send nothing. A lost receipt only means that the
 * message is sent again, as before.
 */
export async function sendHandoffReceiptWhenReached(
  result: ThreadlineHandleResult,
  target: HandoffReceiptTarget,
  self: { projectName: string; stateDir: string; port: number; sign: (envelope: object) => string | null | undefined },
): Promise<boolean> {
  try {
    if (!await reachedSession(result)) return false;
    const known = JSON.parse(fs.readFileSync(path.join(self.stateDir, 'threadline', 'known-agents.json'), 'utf-8')) as { agents?: Array<{ name: string; port: number }> };
    const found = selectFingerprintTarget(known.agents ?? [], target.peerFp);
    if (found.kind !== 'one' || !found.entry.port) return false;
    const token = getAgentToken(found.entry.name);
    if (!token) return false;
    const now = new Date().toISOString();
    const envelope: Record<string, unknown> = {
      schemaVersion: 1,
      message: {
        id: randomUUID(),
        from: { agent: self.projectName, session: 'threadline', machine: 'local' },
        to: { agent: found.entry.name, session: 'best', machine: 'local' },
        type: 'request', priority: 'low', subject: 'Handoff receipt',
        body: { type: 'ack', localHandoffReceiptVersion: LOCAL_HANDOFF_RECEIPT_VERSION },
        threadId: target.threadId,
        inReplyTo: target.messageId,
        createdAt: now,
      },
      transport: { relayChain: ['local'], originServer: `http://localhost:${self.port}`, nonce: `${randomUUID()}:${now}`, timestamp: now },
      delivery: { phase: 'received', transitions: [], attempts: 1 },
    };
    const signature = self.sign(envelope);
    if (!signature) return false; // the sender believes only a proven receipt
    envelope.signature = signature;
    const res = await fetch(`http://localhost:${found.entry.port}/messages/relay-agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(envelope),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return res.ok;
  } catch (err) {
    // @silent-fallback-ok: the sender repeats an unconfirmed message, as it always did. Logged.
    console.warn(`[handoff-receipt] not sent: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}
