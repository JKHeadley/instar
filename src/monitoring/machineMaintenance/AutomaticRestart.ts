/**
 * A restart the machine starts by itself (docs/specs/machine-self-maintenance.md, Part D and E).
 *
 * After ONE yes of the owner for this machine, a planned restart that is due, or a machine the
 * judge calls stuck, restarts without a new tap. This module decides whether it may, from facts
 * read fresh. It is asked twice: before the countdown starts, and again inside the host lock
 * directly before the command. It never says yes to a fact that could not be read.
 *
 * The four cases in which a machine never restarts by itself:
 *  1. a person is at it, another person is logged in, or it is shared with other people;
 *  2. an update or a disk operation runs, or it is on battery under 50 percent;
 *  3. it cannot come back alone (the mode is read again every time, never taken from the record);
 *  4. there is no valid yes for this machine, the yes was taken back, or this is a test copy.
 * And for an agent with several machines: never two at once, and a planned restart only while
 * another one is well and could take over. One that does not answer is not well, and stops nothing.
 */

import type { Readiness } from './enrolmentReadiness.js';
import { readSafetyHolds, type MachineSignals } from './readings.js';

const MIN = 60_000;
/** Time to save the place. The owner's own tap keeps its 5 minutes. */
export const AUTOMATIC_DRAIN_MS = 10 * MIN;
/** The one thing that moves the time is a landing in its last step, and only this far. */
export const AUTOMATIC_MOVE_MAX_MS = 30 * MIN;
export const AUTOMATIC_MOVE_LOOK_MS = MIN;

export type AutomaticMode = 'off' | 'dry-run' | 'on';
export type AutomaticKind = 'scheduled' | 'wedge';

/** `machineMaintenance.byItself`, read live. Anything but the three words is `dry-run`: it acts on nothing. */
export function automaticMode(raw: unknown): AutomaticMode {
  return raw === 'on' || raw === 'off' ? raw : 'dry-run';
}

export type AutomaticRefusalId =
  | 'off' | 'test-copy' | 'no-yes' | 'person' | 'shared' | 'update-or-disk' | 'battery' | 'cannot-return' | 'other-machine' | 'unread';

export interface AutomaticFacts {
  mode: AutomaticMode;
  throwaway: boolean;
  /** Null when the yes stands; else why it does not. */
  grantRefusal: string | null;
  signals: MachineSignals | null;
  ownUser: string;
  /** Every other person logged in, idle or not. Null: unread. */
  otherUsers: string[] | null;
  shared: boolean;
  readiness: Readiness | null;
  kind: AutomaticKind;
  /** The machine's own id: of two in a countdown the smaller one goes on. */
  machineId: string;
  /** The other machines of this agent, asked now. Null: the list itself could not be read. */
  peers: PeerMachine[] | null;
  /** Asked again directly before the command, while this machine is in a countdown itself. */
  counting: boolean;
}

/** Another machine of this agent. `well`: it answered now and could take over. */
export interface PeerMachine {
  machineId: string; well: boolean; countdown: boolean;
  /** Set while a restart by itself runs there: to say so when it does not come back. */
  name?: string; restartAt?: number;
}

export interface AutomaticRefusal { id: AutomaticRefusalId; reason: string }

/** The readings a restart by itself needs and that were not made. */
export function unreadSignals(s: MachineSignals, platform: NodeJS.Platform = process.platform): string[] {
  const out: string[] = [];
  if (s.processes === null || s.processes.length === 0) out.push('running programs');
  if (platform === 'darwin' && s.inputIdleMs === null) out.push('keyboard and mouse');
  if (s.ttyUsersRead !== true) out.push('people logged in');
  if (s.onBattery === null || (s.onBattery && s.batteryPercent === null)) out.push('power');
  return out;
}

/** Why this machine may not restart by itself now, or null. */
export function automaticRefusal(f: AutomaticFacts, platform: NodeJS.Platform = process.platform): AutomaticRefusal | null {
  if (f.mode === 'off') return { id: 'off', reason: 'restarting by itself is switched off' };
  if (f.throwaway) return { id: 'test-copy', reason: 'this is a test copy' };
  if (f.grantRefusal) return { id: 'no-yes', reason: f.grantRefusal };
  if (!f.signals) return { id: 'unread', reason: 'the machine could not be read' };
  const holds = readSafetyHolds(f.signals, f.ownUser);
  const active = (id: string) => holds.find((h) => h.id === id && h.active);
  const hard = active('S1') ?? active('S2');
  if (hard) return { id: 'update-or-disk', reason: hard.label.toLowerCase() };
  const person = active('S3');
  if (person) return { id: 'person', reason: person.label.toLowerCase() };
  if (f.otherUsers?.length) return { id: 'person', reason: 'another person is logged in' };
  if (f.shared) return { id: 'shared', reason: 'other people work on this machine' };
  const battery = active('S4');
  if (battery) return { id: 'battery', reason: battery.label.toLowerCase() };
  const unread = unreadSignals(f.signals, platform);
  if (f.otherUsers === null && !unread.includes('people logged in')) unread.push('people logged in');
  if (unread.length) return { id: 'unread', reason: `not readable: ${unread.join(', ')}` };
  if (!f.readiness) return { id: 'unread', reason: 'the settings for coming back could not be read' };
  if (f.readiness.mode !== 'unattended') return { id: 'cannot-return', reason: 'it cannot come back by itself after a restart' };
  if (f.peers === null) return { id: 'unread', reason: 'the list of the other machines could not be read' };
  if (f.peers.some((p) => p.countdown && (!f.counting || p.machineId < f.machineId))) return { id: 'other-machine', reason: 'another machine is about to restart' };
  if (f.kind === 'scheduled' && f.peers.length > 0 && !f.peers.some((p) => p.well && !p.countdown)) return { id: 'other-machine', reason: 'no other machine is well enough to take over' };
  return null;
}
