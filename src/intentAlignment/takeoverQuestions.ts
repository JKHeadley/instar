/**
 * Questions that only a machine which is gone had taken in. The receipts are copied between the machines
 * (docs/specs/user-intent-alignment.md §3); after a takeover the new leading machine reads them and finds each question
 * without an answer, so that the person is told to send it again. No text is read: the words stay sealed.
 */
import type { IntentStore } from './IntentStore.js';
import type { ReceiptRecord } from './types.js';
import type { SessionOwnershipRecord } from '../core/SessionOwnership.js';

/** Wait this long after the takeover: receipts of answers that other machines gave may still arrive. */
export const TAKEOVER_SETTLE_MS = 2 * 60_000;
/** Look this long: the pool calls a machine offline only after it was silent for a while. */
export const TAKEOVER_LOOK_MS = 30 * 60_000;
/** A question older than this at the takeover is left alone. An answer within this time always leaves a receipt. */
export const QUESTION_AGE_MS = 60 * 60_000;

/** A machine of the pool. `lastHeardAt` is missing when this machine has never heard it: unknown, not gone. */
export interface PoolMachine { machineId: string; online: boolean; lastHeardAt?: number }

/** A conversation written to its machine up to this long after the other one was last heard is not a rescue of a lost one. */
const HANDED_ON_WITHIN_MS = 60_000;

export class TakeoverQuestions {
  private since: number | null = null;
  constructor(private readonly d: {
    store: Pick<IntentStore, 'fold' | 'peerReceipts'>;
    holdsLease: () => boolean;
    machines: () => PoolMachine[];
    /** Which machine runs this conversation (null: not known). */
    ownerOf: (conversationKey: string) => Pick<SessionOwnershipRecord, 'ownerMachineId' | 'status' | 'timestamp'> | null;
    note: (conversationKey: string, questions: ReceiptRecord[]) => void;
    now: () => number;
  }) {}

  step(): void {
    if (!this.d.holdsLease()) { this.since = null; return; }
    const now = this.d.now(), since = this.since ??= now;
    if (now - since < TAKEOVER_SETTLE_MS || now - since > TAKEOVER_LOOK_MS) return;
    // Only a machine known to be offline counts; one that was never heard is unknown, not gone.
    const machines = this.d.machines(), silentSince = new Map(machines.flatMap((m) => (!m.online && m.lastHeardAt ? [[m.machineId, m.lastHeardAt] as const] : [])));
    if (!silentSince.size) return;
    const alive = new Set(machines.filter((m) => m.online).map((m) => m.machineId));
    const fold = this.d.store.fold(true);
    const open = new Map<string, ReceiptRecord[]>();
    for (const { origin, rec } of this.d.store.peerReceipts()) {
      const silent = silentSince.get(origin);
      if (silent === undefined || rec.identity !== 'verified' || rec.backfill || fold.tombstones.has(rec.sourceKey)) continue;
      const at = Date.parse(rec.at);
      if (at < since - QUESTION_AGE_MS) continue;
      // The machine that is gone only passed it on: a living machine ran this conversation already, so it has the question.
      // A conversation that was moved there afterwards has lost it.
      const owner = this.d.ownerOf(rec.conversationKey);
      if (owner?.status === 'active' && alive.has(owner.ownerMachineId) && owner.timestamp <= silent + HANDED_ON_WITHIN_MS) continue;
      if (!fold.replies.some((r) => r.conversationKey === rec.conversationKey && Date.parse(r.at) >= at)) open.set(rec.conversationKey, [...(open.get(rec.conversationKey) ?? []), rec]);
    }
    for (const [conversationKey, questions] of open) this.d.note(conversationKey, questions);
  }
}
