/** Puts the restart by itself together from what the server has (docs/specs/machine-self-maintenance.md, Part C to E). */

import fs from 'node:fs';
import path from 'node:path';
import { isRegistryEntryActive } from '../core/MachineIdentity.js';
import { checkOwnerPauseSource, type OwnerPauseSourceDeps } from '../core/cosOwnerPauseSource.js';
import type { AttributionRuntime } from '../core/attribution/attributionRuntime.js';
import { OwnerWordMark } from '../core/attribution/ownerWords.js';
import type { AppConversationStore } from '../core/AppConversationStore.js';
import type { PeerJson } from '../core/attribution/peerFanout.js';
import type { MachineRegistry } from '../core/types.js';
import type { IntelligenceProvider } from '../core/types.js';
import { makeRestartGrantReader } from './RestartGrantReader.js';
import { automaticMode, type AutomaticKind, type PeerMachine } from './machineMaintenance/AutomaticRestart.js';
import { AutomaticRestartRunner, type AutomaticRunnerDeps } from './machineMaintenance/AutomaticRestartRunner.js';
import { cardText } from './machineMaintenance/EnrolmentController.js';
import { parseStretches, ReceiverHistory } from './machineMaintenance/ReceiverHistory.js';

export interface AutomaticWiringDeps extends Pick<AutomaticRunnerDeps, 'hostDir' | 'agent' | 'store' | 'throwaway' | 'ownUser' | 'signals' | 'otherUsers' | 'shared' | 'readiness' | 'dueWindow' | 'bootAt' | 'controller' | 'noticeSessions' | 'removeRule' | 'leads'> {
  stateDir: string;
  logPath: string;
  modeSetting: () => unknown;
  machineId: () => string | null;
  machineLabel: () => string;
  ownerUid: () => number | string | undefined | null;
  attribution: () => AttributionRuntime | null;
  appStore: () => AppConversationStore | null | undefined;
  intelligence: IntelligenceProvider | null | undefined;
  lead: () => { epoch: number; holder: string | null };
  /** The machines of this agent. Throws when that cannot be read. */
  registry: () => MachineRegistry;
  /** `/machine-maintenance` of the other machines that have an address now. */
  askPeers: () => Promise<PeerJson[]>;
  /** The machine takes placements now, so it could take over. */
  peerCanLead: (machineId: string) => boolean;
  peerName: (machineId: string) => string;
  tellOwner: (text: string) => Promise<unknown>;
  now?: () => number;
}

/** The active machines in the registry. This one must stand in it: a list without it is no list. */
export function activeMachines(registry: MachineRegistry, self: string | null): string[] {
  const all = Object.entries(registry.machines).filter(([, e]) => isRegistryEntryActive(e)).map(([id]) => id);
  if (!self || !all.includes(self)) throw new Error('this machine is not in its own registry');
  return all;
}

/** Another machine's status, as far as a restart here needs it. No answer, or an unexpected one, is not well. */
export function peerOf(a: PeerJson, canLead: boolean, name: string): PeerMachine {
  const body = a.json as { restartNow?: { phase?: unknown; restartAt?: unknown; automatic?: unknown } | null; wedge?: { condition?: unknown } | null } | undefined;
  const r = body?.restartNow;
  const known = !!body && typeof body === 'object' && typeof (body as { enabled?: unknown }).enabled === 'boolean' && 'wedge' in body
    && (r === null || (typeof r === 'object' && typeof r.phase === 'string'));
  if (!a.answered || !known) return { machineId: a.machine, well: false, countdown: false, name };
  const countdown = !!r && typeof r === 'object';
  return {
    machineId: a.machine, countdown, well: canLead && !countdown && !body.wedge?.condition, name,
    ...(countdown && r!.automatic && typeof r!.restartAt === 'number' ? { restartAt: r!.restartAt } : {}),
  };
}

export function wireAutomaticRestart(d: AutomaticWiringDeps): { runner: AutomaticRestartRunner; onLeadChange: () => void } {
  const now = d.now ?? Date.now;
  const history = new ReceiverHistory(path.join(d.stateDir, 'state', 'machine-maintenance', 'telegram-receivers.json'), d.lead, now);
  let mark: OwnerWordMark | null = null;
  const words = () => (mark ??= new OwnerWordMark(d.stateDir, d.appStore));
  const json = <T>(file: string): T | null => { try { return JSON.parse(fs.readFileSync(path.join(d.hostDir, file), 'utf-8')) as T; } catch { return null; } }; // @silent-fallback-ok — absent or damaged gives no right
  const record = (row: Record<string, unknown>): void => {
    try {
      fs.mkdirSync(path.dirname(d.logPath), { recursive: true });
      fs.appendFileSync(d.logPath, JSON.stringify({ ts: new Date(now()).toISOString(), agent: d.agent, feature: 'restart-by-itself', ...row }) + '\n');
    } catch { /* @silent-fallback-ok — the line is lost; the host ledger holds every restart */ }
  };
  let bound: AttributionRuntime | null = null;
  const attribution = (): AttributionRuntime | null => {
    const a = d.attribution();
    if (!a?.enabled) return null;
    if (a !== bound) { a.bindLeadHistory(() => history.stretches()); bound = a; }
    return a;
  };
  const runner = new AutomaticRestartRunner({
    ...d, now, history, record,
    heldFile: path.join(d.stateDir, 'state', 'machine-maintenance', 'restart-words-held.json'),
    byDay: () => isDay(new Date(now())),
    mode: () => automaticMode(d.modeSetting()),
    leftAlone: () => fs.existsSync(path.join(d.hostDir, 'do-not-maintain.json')),
    peers: async () => {
      const self = d.machineId();
      const others = activeMachines(d.registry(), self).filter((id) => id !== self);
      const answers = new Map((others.length ? await d.askPeers() : []).map((a) => [a.machine, a]));
      // One without an address could not be asked: it is there all the same, and not well.
      return others.map((id) => peerOf(answers.get(id) ?? { machine: id, answered: false }, d.peerCanLead(id), d.peerName(id)));
    },
    historyMark: () => words().take(),
    movedSince: (m) => words().movedSince(m),
    grant: {
      hostDir: d.hostDir, now, machineName: d.machineLabel,
      who: () => { const o = d.ownerUid(); return { machineId: d.machineId(), agent: d.agent, ownerId: o === undefined || o === null || o === '' ? null : String(o) }; },
      source: async (marker) => {
        const a = attribution();
        if (!a) return { ok: false, reason: 'no message check here' };
        // The check puts midnight where a row has no time of its own; such a row must not count here.
        let timed = false;
        const resolve: OwnerPauseSourceDeps['resolve'] = async (ref) => { const r = await a.resolve(ref); timed = typeof r.row?.timestamp === 'string' && Number.isFinite(Date.parse(r.row.timestamp)); return r; };
        const s = await checkOwnerPauseSource({ resolve, ownerUid: d.ownerUid, identity: a.identity.map }, marker);
        if (!s.ok) return { ok: false, reason: s.reason };
        if (!timed || !s.ref) return { ok: false, reason: 'no certain time' };
        return { ok: true, id: `telegram:${s.ref.conversation}/${s.ref.message}`, at: s.at };
      },
      tap: (nonce, machineId) => {
        const e = json<{ machineId?: unknown; maintainerAgent?: unknown; principal?: unknown; proofOfTap?: unknown; enrolledAt?: unknown }>('enrolment.json');
        const offers = json<Array<{ nonce?: unknown; machineId?: unknown; used?: unknown }>>('enrol-offers.json');
        const offered = Array.isArray(offers) && offers.some((o) => o.nonce === nonce && o.machineId === machineId && o.used === true);
        // The card belongs to one agent and one owner; another agent on this machine has its own.
        const own = e?.maintainerAgent === d.agent && e.principal === `telegram:${String(d.ownerUid() ?? '')}`;
        return offered && own && e?.proofOfTap === nonce && e.machineId === machineId && typeof e.enrolledAt === 'number' ? { at: e.enrolledAt, text: cardText(d.machineLabel(), null, []) } : null;
      },
      wordsSince: async (since, confirmed, grant) => {
        const got = await attribution()?.ownerWordsSince(since);
        if (!got) return null;
        const self = d.machineId();
        const from = new Map([...got.peers.map((p) => [p.machine, p.from] as const), [self ?? '', got.from] as const]);
        const ms = (t: string | null) => (t === null ? null : Date.parse(t));
        const machines = activeMachines(d.registry(), self).map((id) => (from.has(id) ? { id, from: ms(from.get(id)!) } : { id }));
        const { open, full, untracked } = history.coverage(machines, Date.parse(confirmed), grant, got.lead.map(parseStretches));
        if (open.length) { record({ event: 'words-missing', machines: open }); return { missing: open.map((id) => (id === self ? d.machineLabel() : d.peerName(id))) }; }
        if (untracked.length) record({ event: 'receiver-unknown-before-records', machines: untracked, since: confirmed });
        return { words: got.words, answered: full };
      },
      read: makeRestartGrantReader(d.intelligence, now, path.join(d.stateDir, 'state', 'machine-maintenance', 'restart-words-read.json')),
    },
  });
  return { runner, onLeadChange: () => history.observe() };
}

/** By day, or when the machine is stuck, the owner hears of it before it happens. */
export function tellFirst(kind: AutomaticKind, at: Date): boolean {
  return kind === 'wedge' || isDay(at);
}

function isDay(at: Date): boolean { return at.getHours() >= 8 && at.getHours() < 22; }
