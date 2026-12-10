/**
 * Rung 6 (cross-machine session names): a same-agent message addressed to this
 * machine (or to no machine) failed because no session here holds the name. When
 * exactly one other pool machine reports a running session of that name, the
 * sender's notice names that machine, so the sender resends in one step instead
 * of finding the machine id by hand. Nothing is forwarded: the message stays
 * failed, only the notice's words change. Zero or several holders: notice as today.
 */

/** The router's refusal reason for "no session on this machine holds that name". */
export const NO_HOLDER_REASON = 'no-session-holds-this-role';

/** One peer's answer to "do you run this session?" (same shape as the phone terminal's). */
export type HolderAnswer = { machineId: string; found: boolean } | { machineId: string; failed: true };

/** The single machine that reported the name, or null when none or several did. */
export function soleHolderMachine(answers: readonly HolderAnswer[]): string | null {
  const hits = answers.filter((a): a is { machineId: string; found: boolean } => 'found' in a && a.found);
  return hits.length === 1 ? hits[0].machineId : null;
}

/** The notice wording. Short enough that the sender notice does not cut the id. */
export function heldElsewhereReason(machineId: string): string {
  return `held on machine ${machineId}, not this one: resend with to.machine set to it`;
}
