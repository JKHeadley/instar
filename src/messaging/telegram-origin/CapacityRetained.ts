/**
 * host-wide-spawn-cap D2 — the retrier's ledger for replies retained on a CAPACITY refusal.
 *
 * A reply to a person that the outbound check could not review for want of a spawn slot is admitted
 * into the origin store and refused with `CAPACITY_UNAVAILABLE`; the classifier reads that as `retain`
 * (never a verdict on the text), so the ordinary recovery pass replays it on its own ladder
 * (30 s, 60 s, 2 min, 5 min, then every 15 min) until the operation's deadline. This ledger counts the
 * refused replays per operation so that, after the third, the person is told once more that the reply
 * is still waiting; a delivery clears the entry. Bounded: at most 256 operations are tracked.
 */
export interface CapacityRetainedInput { operationId: string; chatId: string | null; topicId: string | null; deadlineAt: number }

export const STILL_WAITING_AFTER_ATTEMPTS = 3;
const MAX_TRACKED = 256;

export class CapacityRetainedLedger {
  private readonly rows = new Map<string, CapacityRetainedInput & { attempts: number; firstAt: number; stillWaitingToldAt: number | null }>();
  constructor(private readonly now: () => number = Date.now) {}

  /**
   * One more refused replay. Returns the attempt count and whether THIS refusal is the one that
   * earns the "still waiting" line (exactly once per operation).
   */
  note(input: CapacityRetainedInput): { attempts: number; tellStillWaiting: boolean } {
    let row = this.rows.get(input.operationId);
    if (!row) {
      if (this.rows.size >= MAX_TRACKED) {
        const oldest = this.rows.keys().next().value;
        if (oldest !== undefined) this.rows.delete(oldest);
      }
      row = { ...input, attempts: 0, firstAt: this.now(), stillWaitingToldAt: null };
      this.rows.set(input.operationId, row);
    }
    row.attempts++;
    const tell = row.attempts >= STILL_WAITING_AFTER_ATTEMPTS && row.stillWaitingToldAt === null;
    if (tell) row.stillWaitingToldAt = this.now();
    return { attempts: row.attempts, tellStillWaiting: tell };
  }

  /** The reply went out (or the operation ended): nothing left to tell. */
  clear(operationId: string): void { this.rows.delete(operationId); }

  has(operationId: string): boolean { return this.rows.has(operationId); }

  /** The `/spawn-limiter → capacityHolds` view: bounded, no text. */
  view(): { channels: ['telegram']; retained: number; oldestDeadline: number | null; operations: Array<{ operationId: string; topicId: string | null; attempts: number; deadlineAt: number }> } {
    const ops = [...this.rows.values()];
    return {
      channels: ['telegram'],
      retained: ops.length,
      oldestDeadline: ops.length ? Math.min(...ops.map((o) => o.deadlineAt)) : null,
      operations: ops.slice(0, 16).map((o) => ({ operationId: o.operationId, topicId: o.topicId, attempts: o.attempts, deadlineAt: o.deadlineAt })),
    };
  }
}
