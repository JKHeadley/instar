/**
 * What the computer that holds a conversation says about a longer piece of work there, asked before the
 * conversation is moved away. "No answer" is a state of its own: it is never shown as a run, and never
 * counts as "no run" either.
 */
export interface OwnerRun { goal: string | null; remainingMinutes: number | null; runKey?: string | null; unknown?: true }

/** Asks one machine about one conversation. Throws when that machine gives no usable answer. */
export type OwnerRunProbe = (machineId: string, topic: string, timeoutMs?: number) => Promise<OwnerRun | null>;

export const RUN_UNKNOWN: OwnerRun = { goal: null, remainingMinutes: null, runKey: 'unknown', unknown: true };

const PAUSE_MS = 700;
const SECOND_ASK_MS = 2_500;

/** The owner's answer; without one, a second short ask; still none: unknown. */
export async function ownerRunOrUnknown(ask: (timeoutMs?: number) => Promise<OwnerRun | null>): Promise<OwnerRun | null> {
  try { return await ask(); } catch { /* @silent-fallback-ok: asked once more below */ }
  await new Promise((r) => setTimeout(r, PAUSE_MS));
  try { return await ask(SECOND_ASK_MS); } catch { return RUN_UNKNOWN; } // @silent-fallback-ok: the person is told that the state is unknown, and decides
}
