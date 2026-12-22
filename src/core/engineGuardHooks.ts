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
 *  - the stable node path the hook commands name (the existing durable-node rule).
 */
import fs from 'node:fs';
import path from 'node:path';
import { selectDurableNode } from './durableNode.js';

/** The built-in adapter, relative to an agent home. */
export const ENGINE_PRETOOL_ADAPTER_REL = path.join('.instar', 'hooks', 'instar', 'engine-pretool-adapter.js');

/** The name every engine's hook entry carries. */
export const ENGINE_GUARD_HOOK_NAME = 'instar-guards';

export function enginePretoolAdapterPath(agentHome: string): string {
  return path.join(agentHome, ENGINE_PRETOOL_ADAPTER_REL);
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
