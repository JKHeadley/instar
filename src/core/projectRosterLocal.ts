/**
 * The local read behind the project roster inventory (docs/specs/project-roster-shadow-inventory.md): both sources
 * read on this machine, the registry bracketed by two snapshots with one retry, and the roster read in between. The
 * inventory route and the daily record use this one function, so they can never read differently.
 */
import { buildRosterInventory, type RegistryProject, type RosterBinding, type SourceState, type InventoryResult } from './projectRosterInventory.js';

export interface LocalRosterDeps {
  tracker?: {
    list(filter: { kind: 'project' }): Array<{ id: string; status: string; version?: number; telegramTopicId?: string; title?: string }>;
    readStatus(): { store: string; loadError: string | null; dropped: number };
  } | null;
  loop?: { rosterBindingsComplete?: () => RosterBinding[] | null } | null;
  selfId: string | null;
  holder: string | null;
  epoch: number | null;
  holdsHere: boolean;
  /** Overrides the holder label (for example holder-not-self or holder-expired). */
  holderCode?: string;
  /** When set, the registry is not read at all and is reported failed with this reason. */
  registryRefused?: string;
  warn?: (message: string, err: unknown) => void;
  now?: () => Date;
}

export interface LocalRosterAnswer extends InventoryResult {
  generatedAt: string;
  coverage: {
    holder: { code: string; machineId: string | null; epoch: number | null };
    registryMachine: string | null;
    registry: { state: SourceState; store: string | null; reason: string | null };
    roster: { state: SourceState; reason: string | null };
  };
}

export interface LocalRosterRead {
  answer: LocalRosterAnswer;
  /** The exact inputs the answer was built from, for an independent cross-check (the daily record's comparator). */
  inputs: { projects: RegistryProject[]; bindings: RosterBinding[] };
}

export function readLocalRosterInventory(d: LocalRosterDeps): LocalRosterRead {
  const tracker = d.registryRefused ? undefined : d.tracker ?? undefined;
  const snapshot = () => {
    const list = tracker!.list({ kind: 'project' });
    return { list, key: JSON.stringify(list.map((p) => [p.id, p.status, p.version ?? null, p.telegramTopicId ?? null]).sort()) };
  };
  let registryState = 'off' as SourceState; // widened: reassigned inside closures
  let registryReason: string | null = 'registry-not-configured';
  let projects: RegistryProject[] = [];
  let rosterState = 'off' as SourceState;
  let bindings: RosterBinding[] = [];
  let store: string | null = null;
  const readRoster = () => {
    const loop = d.loop;
    if (!loop || typeof loop.rosterBindingsComplete !== 'function') { rosterState = 'off'; bindings = []; return; }
    let b: RosterBinding[] | null = null;
    try { b = loop.rosterBindingsComplete(); } catch (err) { b = null; d.warn?.('roster read failed', err); }
    if (b === null) { rosterState = 'failed'; bindings = []; } else { rosterState = 'current'; bindings = b; }
  };
  if (tracker) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let before: ReturnType<typeof snapshot> | null = null; let after: ReturnType<typeof snapshot> | null = null;
      let healthy = true;
      try { before = snapshot(); const st = tracker.readStatus(); store = st.store; healthy = !st.loadError && st.dropped === 0; } catch (err) { before = null; d.warn?.('registry read failed', err); }
      readRoster();
      try { after = snapshot(); const st = tracker.readStatus(); store = st.store; healthy = healthy && !st.loadError && st.dropped === 0; } catch (err) { after = null; d.warn?.('registry read failed', err); }
      if (!before || !after || !healthy) {
        // @silent-fallback-ok: a registry read that throws or reports a partial load is failed in coverage, never an empty list.
        registryState = 'failed'; registryReason = 'registry-load-failed'; projects = []; break;
      }
      if (before.key === after.key) { registryState = 'current'; registryReason = null; projects = after.list; break; }
      registryState = 'changed'; registryReason = 'registry-changed-during-read'; projects = [];
    }
  } else {
    readRoster();
    if (d.registryRefused) { registryState = 'failed'; registryReason = d.registryRefused; }
  }
  const result = buildRosterInventory({ registry: { state: registryState, projects }, roster: { state: rosterState, bindings } });
  const answer: LocalRosterAnswer = {
    ...result,
    generatedAt: (d.now?.() ?? new Date()).toISOString(),
    coverage: {
      holder: { code: d.holderCode ?? (d.holdsHere ? 'self' : d.holder ? 'not-holder' : 'none'), machineId: d.holdsHere ? d.selfId : d.holder, epoch: d.epoch },
      registryMachine: d.registryRefused ? null : d.selfId,
      registry: { state: registryState, store, reason: registryReason },
      roster: { state: rosterState, reason: rosterState === 'off' ? 'chief-of-staff-off' : rosterState === 'failed' ? 'roster-failed' : null },
    },
  };
  return { answer, inputs: { projects: registryState === 'current' ? projects : [], bindings: rosterState === 'current' ? bindings : [] } };
}
