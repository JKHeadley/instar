/**
 * SpawningTopicsRegistry — F7 Piece 1
 * (docs/specs/verify-after-reachability.md §Piece 1).
 *
 * Replaces the closure-local `Set<number>` that `onTopicMessage` used to guard against
 * double-spawning a topic. The Set was cleared ONLY in the spawn promise's `.finally`,
 * so a HUNG spawn left the flag set forever → every subsequent inbound for that topic
 * was silently skipped (the single-machine black-hole F7 surfaces). It carried no
 * timestamp and no token.
 *
 * This component is the SAFE minimum (round-2 review proved any external auto-CLEAR of
 * the flag relocates the double-spawn race, because the spawn body is non-cancellable):
 *  - `add(topic)` returns a unique TOKEN and stamps `startedAtMs`.
 *  - `clear(topic, token)` is TOKEN-GUARDED: it deletes ONLY if the live entry's token
 *    still matches — so a late `.finally` from a superseded spawn cannot delete a newer
 *    entry (the ABA fix). The `.finally` on a spawn's own settle remains the SOLE
 *    clearer; NO timeout and NO sweep clear the flag here.
 *  - `stuckSinceMs(topic, now)` lets the TopicReachabilityVerifier SURFACE a spawn that
 *    has been in flight past a threshold (it is never cleared — surfaced, not raced).
 *
 * The mechanical auto-recovery of a hung spawn (cancellable spawn) is a tracked
 * follow-up — see the spec.
 */

export interface SpawningEntry {
  /** Unique per-add token (NOT the topic — the ABA guard). */
  token: string;
  /** ms epoch when this spawn entered the registry. */
  startedAtMs: number;
  /** The platform's number of the message this start began with, where there is one. */
  messageId?: number | null;
}

/** A person's message that arrived while their conversation's session was starting. */
export interface KeptMessage {
  /** The platform's number of the message; null when it has none. */
  messageId: number | null;
  keptAtMs: number;
  /** The history the running start was given holds the words of this message in full. */
  inHistory: boolean;
  /** Told whether the history holds the words: what the session gets beyond them (a file, a quote, a label) must still be typed. */
  handOver: (inHistory: boolean) => Promise<unknown>;
}

export class SpawningTopicsRegistry {
  private readonly map = new Map<number, SpawningEntry>();
  private readonly kept = new Map<number, KeptMessage[]>();
  private readonly now: () => number;
  private readonly onClear?: (topic: number) => void;
  private seq = 0;

  constructor(deps: { now?: () => number; onClear?: (topic: number) => void } = {}) {
    this.now = deps.now ?? (() => Date.now());
    this.onClear = deps.onClear;
  }

  /** Keep a message until the start is over. The same message forwarded twice, or the one the start began with, is not kept again. */
  keep(topic: number, message: Pick<KeptMessage, 'messageId' | 'handOver'>): void {
    const list = this.kept.get(topic) ?? [];
    if (message.messageId !== null && (this.map.get(topic)?.messageId === message.messageId || list.some((m) => m.messageId === message.messageId))) return;
    list.push({ ...message, keptAtMs: this.now(), inHistory: false });
    this.kept.set(topic, list);
  }

  hasKept(topic: number): boolean {
    return this.kept.has(topic);
  }

  /** The oldest kept message, taken out of the list. One written before a stop of the conversation is left out. */
  takeKept(topic: number, stoppedSince?: (sinceIso: string) => boolean): KeptMessage | undefined {
    const list = this.kept.get(topic) ?? [];
    let first = list.shift();
    while (first && stoppedSince?.(new Date(first.keptAtMs).toISOString())) {
      console.log('[telegram→session] A message kept during a start is not handed over: the conversation was stopped');
      first = list.shift();
    }
    if (list.length === 0) this.kept.delete(topic);
    return first;
  }

  /**
   * The history a starting session is given has just been read. Compared by message number, never by
   * text; a message the history cuts at `maxChars` is not in it in full. `rows` is read only when
   * something is kept.
   */
  noteHistory(topic: number, maxChars: number, rows: () => ReadonlyArray<{ messageId?: number | string; text?: string }>): void {
    const list = this.kept.get(topic);
    if (!list) return;
    const whole = new Set(rows().filter((r) => (r.text ?? '').length <= maxChars).map((r) => Number(r.messageId)));
    for (const m of list) if (m.messageId !== null && whole.has(m.messageId)) m.inHistory = true;
  }

  /**
   * Mark `topic` as spawning. Returns a unique token the caller passes back to
   * `clear`. If an entry already exists (a retry that already landed), it is REPLACED
   * with a fresh token+timestamp — the new spawn supersedes the old, and the old
   * spawn's later `clear(old token)` becomes a no-op (ABA-safe).
   */
  add(topic: number, messageId?: number | null, mode?: 'retry'): string {
    const token = `spawn:${topic}:${this.now().toString(36)}:${(this.seq++).toString(36)}`;
    this.map.set(topic, { token, startedAtMs: this.now(), messageId });
    // A retry reuses the original prompt. Only a fresh start reads history again.
    if (mode !== 'retry') {
      for (const m of this.kept.get(topic) ?? []) m.inHistory = false;
    }
    return token;
  }

  /**
   * Token-guarded clear. Deletes the entry ONLY if its live token equals `token`.
   * A late `.finally` from a superseded spawn (whose token no longer matches) is a
   * no-op, so it can never delete a newer spawn's entry.
   */
  clear(topic: number, token: string): void {
    const e = this.map.get(topic);
    if (!e || e.token !== token) return;
    this.map.delete(topic);
    if (this.kept.has(topic)) this.onClear?.(topic);
  }

  /** Is `topic` currently marked spawning? (The hot-path double-spawn guard read.) */
  has(topic: number): boolean {
    return this.map.has(topic);
  }

  /**
   * If `topic` has been spawning since longer than now-startedAtMs, return that age in
   * ms; else undefined. The verifier uses this to detect a wedged spawn. NEVER clears.
   */
  stuckSinceMs(topic: number, nowMs: number = this.now()): number | undefined {
    const e = this.map.get(topic);
    if (!e) return undefined;
    return Math.max(0, nowMs - e.startedAtMs);
  }

  /**
   * Wait until `topic` is no longer marked spawning, polling every `pollMs`, for
   * at most `boundMs`. Resolves true when clear, false when the bound passed
   * with the entry still present (a wedged spawn — the caller decides). Never
   * clears the entry itself. ACT-091: a second topic-bound reply arriving
   * while the first one's respawn is in flight waits here, then types itself
   * into the now-live session instead of being dropped as spawn-in-progress.
   */
  async waitUntilClear(
    topic: number,
    opts: { boundMs: number; pollMs?: number; sleep?: (ms: number) => Promise<void> },
  ): Promise<boolean> {
    const pollMs = Math.max(1, opts.pollMs ?? 500);
    const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const deadline = this.now() + Math.max(0, opts.boundMs);
    while (this.map.has(topic)) {
      if (this.now() >= deadline) return false;
      await sleep(Math.min(pollMs, Math.max(1, deadline - this.now())));
    }
    return true;
  }

  /** Snapshot of currently-spawning topics (for the verifier / status). */
  entries(): Array<{ topic: number; startedAtMs: number }> {
    return [...this.map.entries()].map(([topic, e]) => ({ topic, startedAtMs: e.startedAtMs }));
  }

  /** Count of in-flight spawns (naturally tiny — one per concurrent spawn). */
  size(): number {
    return this.map.size;
  }
}
