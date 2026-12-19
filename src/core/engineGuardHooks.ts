/**
 * Governed by: Framework-Agnostic — and Framework-Optimizing; No Silent Degradation to Brittle Fallback.
 *
 * Engine-neutral pieces of the pre-tool guards for engines whose hook contract differs from
 * Claude Code's (docs/specs/engine-guard-hooks-agy-gemini.md). Engine-specific writers and
 * checks live in the adapter tree behind `ENGINE_PRETOOL_GUARDS`
 * (src/providers/adapters/engineSessionHooks.ts, Rule 30); this module holds only what every
 * engine shares:
 *
 *  - the built-in adapter's path under an agent home;
 *  - the typed refusal a spawn throws when an engine's hook cannot be made to run;
 *  - the stable node path the hook commands name (the existing durable-node rule);
 *  - the per-machine rollback record of every folder and work home this machine wrote.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { selectDurableNode } from './durableNode.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** The built-in adapter, relative to an agent home. */
export const ENGINE_PRETOOL_ADAPTER_REL = path.join('.instar', 'hooks', 'instar', 'engine-pretool-adapter.js');

/** The name every engine's hook entry carries. */
export const ENGINE_GUARD_HOOK_NAME = 'instar-guards';

export function enginePretoolAdapterPath(agentHome: string): string {
  return path.join(agentHome, ENGINE_PRETOOL_ADAPTER_REL);
}

/** The adapter's per-call log (metadata only), under the agent home. */
export function enginePretoolAdapterLogPath(agentHome: string): string {
  return path.join(agentHome, '.instar', 'logs', 'engine-pretool-adapter.jsonl');
}

/**
 * A spawn refused because an engine's pre-tool guard hook could not be made to run (the
 * pattern of SessionCapacityRefusedError). `plainReason` is the sentence a conversation is
 * told; `detail` names the file and setting for the degradation report and the blocker.
 */
export class EngineGuardHooksRefusedError extends Error {
  readonly code = 'engine-guard-hooks-refused';
  constructor(
    readonly engineLabel: string,
    readonly plainReason: string,
    readonly detail: string,
  ) {
    super(`engine-guard-hooks-refused: ${engineLabel}: ${detail}`);
    this.name = 'EngineGuardHooksRefusedError';
  }
}

export function isEngineGuardHooksRefusedError(err: unknown): err is EngineGuardHooksRefusedError {
  return err instanceof EngineGuardHooksRefusedError
    || (!!err && typeof err === 'object' && (err as { code?: unknown }).code === 'engine-guard-hooks-refused');
}

/** True when `p` is an existing regular file this process may execute. */
export function isExecutableFile(p: string): boolean {
  try {
    if (!path.isAbsolute(p) || !fs.statSync(p).isFile()) return false;
    fs.accessSync(p, fs.constants.X_OK);
    return true;
  } catch {
    // @silent-fallback-ok — absent or not executable is the answer, not an error.
    return false;
  }
}

/**
 * The node the hook commands run the adapter with, by the existing durable-node rule
 * (`selectDurableNode`): a non-versioned node such as /opt/homebrew/bin/node when one exists,
 * else the versioned path (re-rendered at every spawn, so a moved install heals at the next one).
 * Null when no executable node exists, which refuses the spawn.
 */
export function resolveGuardNodePath(opts: { candidates?: string[]; isExecutable?: (p: string) => boolean } = {}): string | null {
  const isExec = opts.isExecutable ?? isExecutableFile;
  const candidates = opts.candidates ?? [
    process.execPath,
    '/opt/homebrew/bin/node',
    '/usr/local/bin/node',
    '/usr/bin/node',
  ];
  return selectDurableNode([...new Set(candidates)], isExec) ?? null;
}

// ── per-machine rollback record (spec §2.3 "Recorded for rollback", §5) ─────────────────────

export interface EngineGuardWriteRecord {
  version: 1;
  machineId: string;
  /** Real paths of folders whose Gemini project settings Instar wrote. */
  geminiFolders: string[];
  /** Antigravity work homes this machine wrote the hooks file into. */
  agyWorkHomes: string[];
}

const MACHINE_ID_RE = /^[\w-]{1,64}$/;

/** This machine's identity id from `<agentHome>/.instar/machine/identity.json`, or null. */
export function localMachineIdFromDisk(agentHome: string): string | null {
  try {
    const id = (JSON.parse(fs.readFileSync(path.join(agentHome, '.instar', 'machine', 'identity.json'), 'utf8')) as { machineId?: unknown }).machineId;
    return typeof id === 'string' && MACHINE_ID_RE.test(id) ? id : null;
  } catch {
    // @silent-fallback-ok — no machine identity yet (single machine, never paired).
    return null;
  }
}

/**
 * A file-name-safe machine id for the per-machine files: the machine identity on disk when the
 * agent home is given and has one (so the boot path and the spawn path always name the same
 * file), else the given id when valid, else one derived from the host name.
 */
export function engineGuardMachineId(provided?: string | null, agentHome?: string): string {
  const fromDisk = agentHome ? localMachineIdFromDisk(agentHome) : null;
  if (fromDisk) return fromDisk;
  if (typeof provided === 'string' && MACHINE_ID_RE.test(provided)) return provided;
  const host = os.hostname().replace(/[^\w-]/g, '-').slice(0, 59) || 'local';
  return `host-${host}`;
}

export function engineGuardRecordPath(agentHome: string, machineId: string): string {
  return path.join(agentHome, '.instar', 'state', 'engine-guard-hooks', `${engineGuardMachineId(machineId)}.json`);
}

export function readEngineGuardRecord(agentHome: string, machineId: string): EngineGuardWriteRecord {
  const id = engineGuardMachineId(machineId);
  const empty: EngineGuardWriteRecord = { version: 1, machineId: id, geminiFolders: [], agyWorkHomes: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(engineGuardRecordPath(agentHome, id), 'utf8')) as Partial<EngineGuardWriteRecord>;
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    return { version: 1, machineId: id, geminiFolders: list(parsed.geminiFolders), agyWorkHomes: list(parsed.agyWorkHomes) };
  } catch {
    // @silent-fallback-ok — no record yet means nothing written on this machine.
    return empty;
  }
}

function realOrSelf(p: string): string {
  try { return fs.realpathSync(p); } catch { /* @silent-fallback-ok — a path that does not resolve is recorded as given */ return path.resolve(p); }
}

/**
 * Add one written folder or work home to this machine's record (idempotent; an unchanged
 * record is not rewritten). Never throws: the record serves the rollback release, and a
 * failure to write it is returned so the caller can report it.
 */
export function recordEngineGuardWrite(
  agentHome: string,
  machineId: string,
  entry: { kind: 'gemini-folder' | 'agy-work-home'; path: string },
): { recorded: boolean; error?: string } {
  try {
    const rec = readEngineGuardRecord(agentHome, machineId);
    const key = entry.kind === 'gemini-folder' ? 'geminiFolders' : 'agyWorkHomes';
    const real = realOrSelf(entry.path);
    if (rec[key].includes(real)) return { recorded: false };
    rec[key] = [...rec[key], real].sort();
    SafeFsExecutor.atomicWriteFileSync(engineGuardRecordPath(agentHome, rec.machineId), `${JSON.stringify(rec, null, 2)}\n`, {
      operation: 'engineGuardHooks.recordEngineGuardWrite',
      mode: 0o600,
    });
    return { recorded: true };
  } catch (err) {
    // @silent-fallback-ok — returned to the caller, who reports it.
    return { recorded: false, error: err instanceof Error ? err.message : String(err) };
  }
}
