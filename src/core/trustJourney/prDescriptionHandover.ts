/**
 * Round 11, Cross-Machine Coherence: evidence, not a clock, that a new lease holder has applied the previous holder's
 * last trust-journal entry before it admits a description dispatch.
 *
 * The previous holder is fenced out of new dispatches the moment the epoch moves (the store refuses a dispatch or claim
 * under an old epoch), so its trust-journal stream stops growing at a last entry. A journal exchange with that machine
 * that completes AFTER this machine began holding the lease carries its advertised `lastSeq` for the trust record kind;
 * once this machine holds that incarnation at or past that seq, every claim and dispatch the previous holder wrote has
 * been applied here, and the baseline claim is unique agent-wide. Same rule as the Work Board's takeover check
 * (WorkBoardRuntime.caughtUpWith). No imports: a leaf the runtime and the server both use.
 */

export interface JournalAdvert { incarnation: string; lastSeq: number }

interface Exchange { atMs: number; advert: JournalAdvert | null; held: JournalAdvert | null }

export class PrDescriptionHandover {
  private readonly exchanges = new Map<string, Exchange>();
  private lastOtherHolder: string | null = null;

  constructor(private readonly kind: string, private readonly now: () => number = () => Date.now()) {}

  /** Every lease observation: remembers the last holder that was not this machine (the predecessor at a takeover). */
  noteLeaseHolder(holder: string | null, selfId: string): void {
    if (holder && holder !== selfId) this.lastOtherHolder = holder;
  }

  /** Every completed journal exchange with a peer: what it advertised for the trust kind, and what this machine holds of it. */
  noteJournalExchange(machineId: string, peerAdvert: Record<string, JournalAdvert>, held: Record<string, JournalAdvert>): void {
    const a = peerAdvert?.[this.kind]; const h = held?.[this.kind];
    this.exchanges.set(machineId, { atMs: this.now(), advert: a ? { incarnation: a.incarnation, lastSeq: a.lastSeq } : null, held: h ? { incarnation: h.incarnation, lastSeq: h.lastSeq } : null });
  }

  /** The machine whose records must be applied first: the last other holder seen. Null: none seen by this process. */
  predecessor(): string | null { return this.lastOtherHolder; }

  /**
   * True once the predecessor's last trust-journal entry is applied here: an exchange with it completed after `sinceMs`
   * (when this machine began holding the lease), and this machine holds the same incarnation at or past its advertised
   * seq, or it advertised no trust stream at all. False while that is not yet shown. With no predecessor seen (a restart
   * forgot it), every peer that has exchanged must meet the same rule. Round 14 (independent review): no peer known at all
   * (no exchange since boot) is false, pending, never the timer: this object exists only where trust records replicate,
   * so silence is missing evidence, not evidence of nothing to apply. A predecessor that never exchanges again is bounded
   * by the runtime's escalation (`lastHeardMs`), not by dispatching. Pure over the noted state.
   */
  caughtUp(sinceMs: number): boolean {
    const peers = this.lastOtherHolder ? [this.lastOtherHolder] : [...this.exchanges.keys()];
    if (peers.length === 0) return false;
    return peers.every((p) => {
      const e = this.exchanges.get(p);
      if (!e || e.atMs <= sinceMs) return false;
      if (e.advert === null) return true;
      return e.held !== null && e.held.incarnation === e.advert.incarnation && e.held.lastSeq >= e.advert.lastSeq;
    });
  }

  /**
   * Round 14: when the machines the handover waits on were last heard (a completed journal exchange): the predecessor's
   * last exchange, or with no predecessor seen the stalest peer's. Null when none has exchanged since boot. The runtime
   * raises a kept request once this is older than its bound, so a dead predecessor never holds one without a word.
   */
  lastHeardMs(): number | null {
    const peers = this.lastOtherHolder ? [this.lastOtherHolder] : [...this.exchanges.keys()];
    const times = peers.map((p) => this.exchanges.get(p)?.atMs).filter((t): t is number => typeof t === 'number');
    if (times.length === 0 || times.length < peers.length) return null;
    return Math.min(...times);
  }
}
