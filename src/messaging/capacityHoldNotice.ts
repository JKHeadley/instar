/**
 * host-wide-spawn-cap D2 — the capacity-hold notice, a fixed template.
 *
 * When a reply to a person is HELD because the gate's LLM call found no free spawn slot, the person
 * is told so at once, in Instar's own deterministic voice: no spawn is needed to say it, so the line
 * goes out under any contention. Two lines exist — the hold itself, and the "still waiting" line the
 * retrier sends when its attempts are exhausted. Both are grammar-bounded: the only variable slots are
 * a reason from a closed vocabulary and two integers, never text read from a file, so
 * `matchesSystemTemplate` can recognise a genuine line and nothing else can borrow the system path.
 */

/** The refusal vocabulary the line may name (the semaphore's reasons plus the poller bound). */
export const CAPACITY_HOLD_REASONS = [
  'cap-full', 'lock-timeout', 'pressure-frozen', 'lane-ceiling', 'waiters-full', 'holders-unreadable', 'recount', 'acquire-timeout',
] as const;
export type CapacityHoldReason = typeof CAPACITY_HOLD_REASONS[number];

/** A reason outside the vocabulary renders as `busy`: the line never carries unknown text. */
export function capacityHoldReason(raw: unknown): CapacityHoldReason | 'busy' {
  return typeof raw === 'string' && (CAPACITY_HOLD_REASONS as readonly string[]).includes(raw) ? raw as CapacityHoldReason : 'busy';
}

const int = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(9999, Math.floor(n)) : 0);

/** The hold line: sent by the reply route's hold path, once per (conversation, waiting message). */
export function capacityHoldLine(input: { capacityReason?: unknown; held?: unknown; cap?: unknown }): string {
  return `Your message reached me. The check I run before answering is waiting for a free slot (${capacityHoldReason(input.capacityReason)}, ${int(input.held)} of ${int(input.cap)} held). I will send my reply as soon as one frees.`;
}

/** The exhaustion line: sent by the retrier when its attempts are used up, once per held reply. */
export function capacityHoldStillWaitingLine(): string {
  return 'My reply is still waiting for a free slot. It will follow when one frees; you may resend your message if you prefer.';
}

const REASONS_RE = CAPACITY_HOLD_REASONS.join('|') + '|busy';
const HOLD_RE = new RegExp(`^Your message reached me\\. The check I run before answering is waiting for a free slot \\((?:${REASONS_RE}), \\d{1,4} of \\d{1,4} held\\)\\. I will send my reply as soon as one frees\\.$`);
const STILL_WAITING = capacityHoldStillWaitingLine();

/** True only for a line the two renderers above can produce (the system-template membership check). */
export function matchesCapacityHoldLine(body: string): boolean {
  if (typeof body !== 'string' || body.length > 300) return false;
  return body === STILL_WAITING || HOLD_RE.test(body);
}
