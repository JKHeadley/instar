/**
 * Governed by: Notice + Solve Inefficiencies — Efficiency Is a Standing Search; Verify the State, Not Its Symbol.
 *
 * Stop-gate shadow verdict replay (CMT-3286, FINDINGS "Savings" 3).
 *
 * Harm prevented: a session that ends a turn with the SAME final message (the
 * same judged input) paid a second UnjustifiedStopGate model call on the one
 * shared Codex login, for a verdict that in shadow mode blocks nothing.
 *
 * Scope, each line a guard:
 *   - Shadow mode only. `keyFor` returns null for any other mode, so live /
 *     enforce never reads or writes this cache (behaviour unchanged there).
 *   - The key is the session id plus a SHA-256 of the whole judged input
 *     (evidence metadata + stop reason + recent turns, after the route's clamp).
 *     An unchanged final message is necessary but not sufficient: any other
 *     change to what the authority would read is a fresh call.
 *   - Only a real authority verdict is remembered; a fail-open never is, so a
 *     timeout or provider error is retried fresh on the next stop.
 *   - Bounded: at most MAX_ENTRIES keys, each living TTL_MS. In memory only;
 *     a restart starts empty (a fresh call, never a stale replay).
 *   - Any doubt (hashing throws, no key) is a fresh call.
 *
 * Signal only: nothing here can block a Stop.
 */
import { createHash } from 'node:crypto';

export const STOP_GATE_SHADOW_REPLAY_MAX_ENTRIES = 64;
export const STOP_GATE_SHADOW_REPLAY_TTL_MS = 5 * 60_000;

export class StopGateShadowReplay<T> {
  private readonly entries = new Map<string, { at: number; verdict: T }>();
  private replayedCount = 0;

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxEntries = STOP_GATE_SHADOW_REPLAY_MAX_ENTRIES,
    private readonly ttlMs = STOP_GATE_SHADOW_REPLAY_TTL_MS,
  ) {}

  /** null = do not replay and do not remember (not shadow, or no usable key). */
  keyFor(mode: string, sessionId: string, input: { evidenceMetadata: unknown; untrustedContent: unknown }): string | null {
    if (mode !== 'shadow' || !sessionId) return null;
    try {
      const json = JSON.stringify([input.evidenceMetadata, input.untrustedContent]);
      if (typeof json !== 'string') return null;
      return `${sessionId}\u0000${createHash('sha256').update(json).digest('hex')}`;
    } catch {
      // @silent-fallback-ok: an unhashable input simply gets a fresh authority call (no replay).
      return null;
    }
  }

  /** The remembered verdict for this exact key, or null (miss, expired, no key). */
  get(key: string | null): T | null {
    if (key === null) return null;
    const hit = this.entries.get(key);
    if (!hit) return null;
    if (this.now() - hit.at >= this.ttlMs) {
      this.entries.delete(key);
      return null;
    }
    this.replayedCount += 1;
    return hit.verdict;
  }

  /** Remember a real verdict. Oldest entry is evicted past the cap. */
  set(key: string | null, verdict: T): void {
    if (key === null) return;
    this.entries.delete(key);
    this.entries.set(key, { at: this.now(), verdict });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  /** Stops answered from a remembered verdict (no model call) since boot. */
  replayed(): number {
    return this.replayedCount;
  }

  size(): number {
    return this.entries.size;
  }
}
