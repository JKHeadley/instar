/**
 * graph-owner-groups-recreate §2.4: the genesis hold, as one fail-closed predicate.
 *
 * `createPublication` is the only code that creates a Conversations publication. While a re-creation is being
 * prepared, nothing may start a fresh publication except the owner-approved run. This module decides, from the
 * machine's own state, whether one call to `createPublication` may proceed. It never grants anything else.
 *
 * - neither the hold file nor the config marker present → not held;
 * - hold file present, no marker → every call refused, an approved one included (the time before approval);
 * - marker present → admitted only with a verified approval whose manifest hash equals the marker, whose creator
 *   is this machine, whose members equal genesisMembers, while this machine holds the current lease epoch;
 * - config unreadable → refused.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Written by undo; refuses any later approved genesis on this machine. */
export const UNDONE_FILE = path.join('state', 'graph-owner-recreate', 'undone.json');
/** Was this run (or, when the run is unnamed or the record unreadable, any run) undone here? Fails closed. */
function undoneFor(stateDir: string, runId: string | undefined): boolean {
  const file = path.join(stateDir, UNDONE_FILE);
  if (!fs.existsSync(file)) return false;
  try { const r = JSON.parse(fs.readFileSync(file, 'utf8')) as { runId?: unknown }; return !runId || typeof r.runId !== 'string' || r.runId === runId; } catch { return true; } // @silent-fallback-ok: unreadable undo record refuses the approved genesis (fail closed)
}
export const GENESIS_HOLD_FILE = path.join('state', 'graph-genesis-hold.json');

/** What the run passes when it calls createPublication. The caller has already re-verified the stored signature (§2.3 item 4). */
export interface VerifiedRecreateApproval {
  manifestHash: string;
  creatorMachineId: string;
  memberIds: readonly string[];
  /** True only when the stored presence signature, acceptance chain, device rules and lifetime all re-verified just now. */
  verified: boolean;
  /** The run this genesis belongs to; createPublication records it with the publication so a resume can identify its own. */
  runId?: string;
}

export interface GenesisHoldInput {
  stateDir: string;
  machineId: string;
  /** Reads `multiMachine.conversationGraph` from the loaded config; throws if it cannot be read. */
  readGraphConfig(): { genesisApprovalManifestHash?: unknown; genesisMembers?: unknown } | undefined;
  /** Whether this machine holds the current lease epoch, read under the same lock as the creation. */
  holdsCurrentLease(): boolean;
  approval?: VerifiedRecreateApproval | null;
}

export type GenesisHoldVerdict =
  | { held: false }
  | { held: true; admitted: true }
  | { held: true; admitted: false; reason: 'graph-genesis-held' | 'graph-genesis-hold-config-unreadable' | 'graph-genesis-undone' };

const sameMembers = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

export function genesisHoldVerdict(input: GenesisHoldInput): GenesisHoldVerdict {
  let config: { genesisApprovalManifestHash?: unknown; genesisMembers?: unknown } | undefined;
  try { config = input.readGraphConfig(); } catch { return { held: true, admitted: false, reason: 'graph-genesis-hold-config-unreadable' }; }
  const marker = typeof config?.genesisApprovalManifestHash === 'string' && config.genesisApprovalManifestHash.length > 0 ? config.genesisApprovalManifestHash : null;
  const file = fs.existsSync(path.join(input.stateDir, GENESIS_HOLD_FILE));
  // A machine where this run's preparation was undone never admits the run's genesis again (the stopped
  // server may still hold the marker in memory). Ordinary owner visits are unaffected once the hold is lifted.
  if (input.approval && undoneFor(input.stateDir, input.approval.runId)) return { held: true, admitted: false, reason: 'graph-genesis-undone' };
  if (!marker && !file) return { held: false };
  if (!marker) return { held: true, admitted: false, reason: 'graph-genesis-held' };
  const a = input.approval;
  const members = Array.isArray(config?.genesisMembers) && config.genesisMembers.every(v => typeof v === 'string') ? config.genesisMembers as string[] : null;
  const ok = !!a && a.verified === true && a.manifestHash === marker && a.creatorMachineId === input.machineId
    && !!members && sameMembers(a.memberIds, members) && input.holdsCurrentLease();
  return ok ? { held: true, admitted: true } : { held: true, admitted: false, reason: 'graph-genesis-held' };
}
