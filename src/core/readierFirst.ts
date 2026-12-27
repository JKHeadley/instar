/**
 * Before a machine takes the lead: does it have what it needs to answer the owner? If something is missing
 * and another machine is ready, that one goes first, for at most twice the ordinary wait. Then this machine
 * claims anyway and says what is missing. It never ends in nobody leading. Pure and injected.
 */
import type { TakeoverPart, TakeoverReading } from './takeoverReadiness.js';

export interface ReadierFirstDeps {
  /** What this machine is KNOWN to lack; a part it could not check holds nothing back. */
  lacks: () => readonly TakeoverPart[];
  /** The other machines, from their last reports. Nothing known (after a start, an older version) = nobody is ready. */
  others: () => readonly TakeoverReading[];
  /** One lease lifetime: how long a machine waits before it takes over a lead that is not renewed. */
  ordinaryWaitMs: () => number;
  log: (line: string) => void;
}

export class ReadierFirst {
  /** The epoch of the ended lead it was last asked about; a new claim moves it, a renewal does not. */
  private epoch: number | null = null;
  private sinceMs: number | null = null;
  private said = '';

  constructor(private readonly deps: ReadierFirstDeps, private readonly monotonicNow: () => number) {}

  /** True: let the other machine go first this time. Asked only when every other rule allows the claim. */
  holdsBack(epoch: number): boolean {
    if (this.epoch !== epoch) { this.over(); this.epoch = epoch; }
    const lacks = this.deps.lacks();
    if (lacks.length === 0) return false;
    const missing = lacks.join(', ');
    const ready = this.deps.others().filter((o) => o.ready === 'yes');
    if (ready.length === 0) {
      this.say(`claims without ${missing}: no other machine is ready`);
      return false;
    }
    this.sinceMs ??= this.monotonicNow();
    if (this.monotonicNow() - this.sinceMs < 2 * this.deps.ordinaryWaitMs()) {
      this.say(`lets ${ready.map((o) => o.name).join(', ')} go first: ${missing} missing here`);
      return true;
    }
    this.say(`claims without ${missing}: the ready machine did not take the lead`);
    return false;
  }

  /** Somebody is seen leading: the next gap starts a new wait. Not on a renewal alone, a holder that must be replaced renews too. */
  over(): void { this.sinceMs = null; this.said = ''; }

  private say(line: string): void {
    if (line !== this.said) this.deps.log(`readier-first: ${line}`);
    this.said = line;
  }
}
