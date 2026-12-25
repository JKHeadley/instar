/**
 * TakeoverWitness — a machine takes over ANOTHER machine's lapsed lead only with a witness.
 * Pure: no I/O and no clock, so every boundary is unit-testable.
 *
 * The harm: on 2026-12-24 a power cut took down both machines that may lead, and for 11
 * minutes nobody led, because the third one is set to watch only. Letting it lead by settings alone is not
 * safe: a machine whose own line is cut also sees a lapsed lead, and would lead beside a healthy one.
 *
 * The rule, on top of every existing one (it can only withhold a claim, never make one):
 *  - another machine answered within `witnessWindowMs`, none of the answers names a live leader, and
 *    it has been so for `graceMs`: a machine that may lead without a witness is first, and so is a
 *    main machine that has just come back and is itself the first to answer;
 *  - or nobody answers, but Telegram has held messages nobody fetched for `unfetchedForMs` without
 *    a break: then no machine is reading them, so nobody is leading. Count 0 or unknown: stay out.
 */
import type { LeaseRecord } from './types.js';

export interface TakeoverWitnessSettings {
  enabled: boolean;
  graceMs: number;
  witnessWindowMs: number;
  unfetchedForMs: number;
}

export const DEFAULT_TAKEOVER_WITNESS: Omit<TakeoverWitnessSettings, 'enabled'> = {
  graceMs: 120_000,
  witnessWindowMs: 60_000,
  unfetchedForMs: 300_000,
};

/** Off everywhere: only an explicit `multiMachine.takeoverReadyPool.takeoverWitness.enabled: true` turns it on. */
export function resolveTakeoverWitness(config: {
  multiMachine?: { takeoverReadyPool?: { enabled?: boolean; takeoverWitness?: { enabled?: boolean } } };
} | undefined): TakeoverWitnessSettings {
  const pool = config?.multiMachine?.takeoverReadyPool;
  return { ...DEFAULT_TAKEOVER_WITNESS, enabled: pool?.enabled !== false && pool?.takeoverWitness?.enabled === true };
}

export interface TakeoverWitnessVerdict {
  claim: boolean;
  rule: 'live-leader-named' | 'witness-too-new' | 'witness' | 'messages-unfetched' | 'nobody-answers';
}

export function judgeTakeoverWitness(input: {
  nowMs: number;
  /** What each other machine last answered, and when. */
  answers: ReadonlyMap<string, { lease: LeaseRecord | null; observedAtMs: number }>;
  /** Since when there has been a witness for this lapsed lead; null when there was none a moment ago. */
  witnessSinceMs: number | null;
  /** Since when Telegram has held unfetched messages without a break; null for none or unknown. */
  unfetchedSinceMs: number | null;
  settings: TakeoverWitnessSettings;
}): TakeoverWitnessVerdict {
  const { nowMs, answers, witnessSinceMs, unfetchedSinceMs, settings } = input;
  const live = (l: LeaseRecord | null): boolean => !!l && !l.released && Date.parse(l.expiresAt) > nowMs;
  const recent = [...answers.values()].filter((a) => nowMs - a.observedAtMs <= settings.witnessWindowMs);
  if (recent.some((a) => live(a.lease))) return { claim: false, rule: 'live-leader-named' };
  if (recent.length > 0) {
    const old = witnessSinceMs !== null && nowMs - witnessSinceMs >= settings.graceMs;
    return { claim: old, rule: old ? 'witness' : 'witness-too-new' };
  }
  if (unfetchedSinceMs !== null && nowMs - unfetchedSinceMs >= settings.unfetchedForMs) return { claim: true, rule: 'messages-unfetched' };
  return { claim: false, rule: 'nobody-answers' };
}

/** A reading older than this no longer proves the wait was unbroken. */
const UNBROKEN_GAP_MS = 180_000;
const READ_EVERY_MS = 30_000;

/**
 * Remembers since when Telegram has held messages nobody fetched. The question (getWebhookInfo)
 * does not take the reader's place. A 0, a failed question or a gap in the readings starts over.
 */
export class UnfetchedMessagesWatch {
  private sinceMs: number | null = null;
  private lastReadAtMs: number | null = null;

  constructor(private readonly read: () => Promise<number | null>, private readonly now: () => number = Date.now) {}

  async since(): Promise<number | null> {
    const asked = this.now();
    if (this.lastReadAtMs !== null && asked - this.lastReadAtMs < READ_EVERY_MS) return this.sinceMs;
    if (this.lastReadAtMs !== null && asked - this.lastReadAtMs > UNBROKEN_GAP_MS) this.sinceMs = null;
    this.lastReadAtMs = asked;
    let count: number | null = null;
    try { count = await this.read(); } catch { count = null; /* @silent-fallback-ok: unknown is judged as "stay out", the safe side */ }
    this.sinceMs = count !== null && count > 0 ? (this.sinceMs ?? asked) : null;
    return this.sinceMs;
  }
}
