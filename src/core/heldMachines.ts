/**
 * When the owner removes a machine, the machines this one only knows through it wait for the owner's answer.
 *
 * The answer is worked out from two files each time the list of machines is read: the registry, which may be
 * merged with another machine's older copy, and the identity epochs, which never leave this machine. So a
 * merge or a restart cannot undo a hold, and a time written in the shared registry proves no pairing here.
 */
import type { MachineRegistry, MachineRegistryEntry } from './types.js';

/** One removal: the machine that was removed, and when. A later removal of the same machine is another one. */
export interface Removal {
  machineId: string;
  revokedAt?: string;
}

/** What this machine itself knows about how another one came onto its list. */
export interface MachineTrust {
  /** The machine whose list this one came from. */
  learnedFrom?: string;
  /** When it was paired here directly, or the owner said to keep it. */
  trustedAt?: string;
  /** The removal it waits for; kept even if that machine is paired again. */
  heldFor?: Removal;
}

type Trust = Record<string, MachineTrust | undefined>;
const isGone = (entry: MachineRegistryEntry) => entry.status === 'revoked' || !!entry.revokedAt;

/** Adds to `found` every machine that rests, over any number of steps, on a removal that `counts`; a pairing of its own ends the chain. */
function follow(registry: MachineRegistry, trust: Trust, found: Map<string, Removal>, counts: (removed: MachineRegistryEntry) => boolean): Map<string, Removal> {
  for (let before = -1; before !== found.size;) {
    before = found.size;
    for (const [id, entry] of Object.entries(registry.machines)) {
      const source = trust[id]?.learnedFrom ?? entry.learnedFrom;
      if (found.has(id) || trust[id]?.trustedAt || !source || !Object.hasOwn(registry.machines, source)) continue;
      const from = registry.machines[source];
      const removal = isGone(from) && counts(from) ? { machineId: source, revokedAt: from.revokedAt } : found.get(source);
      if (removal) found.set(id, removal);
    }
  }
  return found;
}

/** The machines that wait, each with the removal it goes back to. Pure. */
export function heldMachines(registry: MachineRegistry, trust: Trust): Map<string, Removal> {
  const waiting = Object.keys(registry.machines).flatMap((id): Array<[string, Removal]> => {
    const known = trust[id];
    return known?.heldFor && !known.trustedAt ? [[id, known.heldFor]] : [];
  });
  const held = follow(registry, trust, new Map(waiting), (from) => from.removedAs === 'removal');
  for (const id of [...held.keys()]) if (isGone(registry.machines[id])) held.delete(id);
  return held;
}

/**
 * Machines that stay active although the one they were only known through is gone. It was removed before a removal
 * was told apart from a swap, so why is unknown: nothing is held, the owner is only told. Pure.
 */
export function unclearMachines(registry: MachineRegistry, trust: Trust): Map<string, Removal> {
  const held = heldMachines(registry, trust);
  const unclear = follow(registry, trust, new Map(), (from) => !from.removedAs);
  for (const id of [...unclear.keys()]) {
    const entry = registry.machines[id];
    if (held.has(id) || isGone(entry) || entry.status !== 'active') unclear.delete(id);
  }
  return unclear;
}

/** Write the holds into `registry`: a waiting machine is `pending`, one that no longer waits is active again. */
export function applyHolds(registry: MachineRegistry, trust: Trust): Map<string, Removal> {
  const held = heldMachines(registry, trust);
  for (const [id, entry] of Object.entries(registry.machines)) {
    const removal = held.get(id);
    if (removal) {
      entry.status = 'pending';
      entry.role = 'standby';
      entry.heldFor = removal;
    } else if (entry.heldFor) {
      if (entry.status === 'pending' && !entry.revokedAt) entry.status = 'active';
      delete entry.heldFor;
    }
  }
  return held;
}
