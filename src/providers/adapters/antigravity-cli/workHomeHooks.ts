/**
 * Governed by: Framework-Agnostic — and Framework-Optimizing; No Silent Degradation to Brittle Fallback.
 *
 * Instar's pre-tool guard hook in an agy WORK home (docs/specs/engine-guard-hooks-agy-gemini.md §2.3).
 *
 * agy reads hooks from a customization root's `hooks.json`; the global root is
 * `$HOME/.gemini/config/`, the same folder as Instar's `mcp_config.json`, and HOME is the work
 * home for both sessions and jobs. The file holds exactly one named top-level hook,
 * `instar-guards` (no Claude-style `{"hooks":{…}}` wrapper, which agy loads as one hook named
 * "hooks"), whose command runs the built-in engine pre-tool adapter of the agent named by
 * `INSTAR_AGENT_HOME` at run time. The file names no agent, so two agents sharing one follow-me
 * account home render the same file.
 *
 * The work home is Instar's own account folder (the D57 rule that already applies to
 * `mcp_config.json`): a named hook Instar did not write is removed at write and reported, and
 * the admission drift gate reports one as config drift. The REVIEW (toolless) home is never
 * written: its integrity hash would treat a hooks file as drift, and it runs no tools.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ENGINE_GUARD_HOOK_NAME,
  ENGINE_PRETOOL_ADAPTER_REL,
  EngineGuardHooksRefusedError,
  enginePretoolAdapterPath,
  isExecutableFile,
} from '../../../core/engineGuardHooks.js';
import { atomicWritePrivate, withAgyHomeMcpLock, AGY_HOME_MCP_LOCK_WAIT_MS } from './workHomeMcp.js';
import { withUmask077 } from './slotFolder.js';
import { AGY_HOME_DIRNAME } from './config.js';

/** The agy hook timeout, in seconds (agy's documented default; the adapter finishes within 25 s). */
export const AGY_GUARD_HOOK_TIMEOUT_S = 30;
const ENGINE_LABEL = 'Antigravity';

/** `<home>/.gemini/config/hooks.json` — agy's global (user-level) hooks file. */
export function agyHooksConfigPath(home: string): string {
  return path.join(home, '.gemini', 'config', 'hooks.json');
}

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/**
 * The fixed command agy runs through `sh -c`. The agent home is read at run time with
 * `printenv`, so no path is ever shell source; only the node path (chosen by the durable-node
 * rule, single-quoted) is rendered in.
 *  - empty INSTAR_AGENT_HOME → deny "agent home unknown" (a run with no agent: every tool denied);
 *  - no adapter file under that home → allow (an agent on an older Instar sharing a follow-me
 *    home, or a hook left after a rollback, keeps today's behaviour; the agent's own spawn check
 *    refuses a spawn whose adapter is missing);
 *  - otherwise the adapter runs with `--engine agy`; if node itself cannot start, a deny.
 */
export function renderAgyGuardHookCommand(nodePath: string): string {
  const deny = (reason: string) => `printf '%s\\n' '${JSON.stringify({ decision: 'deny', reason })}'`;
  return [
    'h="$(printenv INSTAR_AGENT_HOME)"',
    `if [ -z "$h" ]; then ${deny('Instar pre-tool guard: agent home unknown, so this call was blocked.')}; exit 0; fi`,
    `a="$h/${ENGINE_PRETOOL_ADAPTER_REL.split(path.sep).join('/')}"`,
    `if [ ! -f "$a" ]; then printf '%s\\n' '{"decision":"allow"}'; exit 0; fi`,
    `${shellQuote(nodePath)} "$a" --engine agy || { ${deny('Instar pre-tool guard could not start, so this call was blocked.')}; exit 0; }`,
  ].join('; ');
}

/** The whole hooks.json object Instar writes. */
export function renderAgyHooksFile(nodePath: string): Record<string, unknown> {
  return {
    [ENGINE_GUARD_HOOK_NAME]: {
      PreToolUse: [
        {
          matcher: '*',
          hooks: [{ type: 'command', command: renderAgyGuardHookCommand(nodePath), timeout: AGY_GUARD_HOOK_TIMEOUT_S }],
        },
      ],
    },
  };
}

export function renderAgyHooksText(nodePath: string): string {
  return `${JSON.stringify(renderAgyHooksFile(nodePath), null, 2)}\n`;
}

function readText(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

export type AgyHooksFileState =
  | { state: 'absent' }
  | { state: 'invalid' }
  | { state: 'ok'; names: string[] };

/** The hook names in a home's hooks.json; 'invalid' when it is not a JSON object. */
export function readAgyHooksFile(home: string): AgyHooksFileState {
  let text: string | null;
  try {
    text = readText(agyHooksConfigPath(home));
  } catch {
    // @silent-fallback-ok — an unreadable file is reported as invalid (drift), never as clean.
    return { state: 'invalid' };
  }
  if (text === null) return { state: 'absent' };
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { state: 'invalid' };
    return { state: 'ok', names: Object.keys(parsed as Record<string, unknown>).sort() };
  } catch {
    // @silent-fallback-ok — reported to the caller as invalid, which the drift gate treats as drift.
    return { state: 'invalid' };
  }
}

/**
 * Config drift in a WORK home's hooks file (read-only; spec §2.3 "Drift gate"): a named hook
 * other than `instar-guards`, or a file that is not valid JSON. A missing or stale
 * `instar-guards` entry is NOT drift: the spawn path writes it. Null = no drift.
 */
export function agyHooksDrift(home: string): string | null {
  const f = readAgyHooksFile(home);
  if (f.state === 'absent') return null;
  if (f.state === 'invalid') return 'hooks.json is not valid JSON';
  const foreign = f.names.filter((n) => n !== ENGINE_GUARD_HOOK_NAME);
  return foreign.length ? `hook(s) Instar did not write: ${foreign.join(', ')}` : null;
}

export interface AgyHooksWriteOutcome {
  state: 'unchanged' | 'written';
  path: string;
  /** Named hooks Instar did not write that this write removed (recorded as an outcome). */
  removedForeign: string[];
}

function refused(detail: string): EngineGuardHooksRefusedError {
  return new EngineGuardHooksRefusedError(
    ENGINE_LABEL,
    'This Antigravity session could not start because its safety checks could not be set up on this machine. The agent has been told and is fixing it.',
    detail,
  );
}

/**
 * Make a WORK home's hooks.json exactly Instar's rendering (spec §2.3 "Writer"). Renders and
 * compares with the file on disk without a lock; when it differs, takes the work home's existing
 * MCP write lock, writes atomically with mode 0600, then re-reads and compares. A matching file
 * takes no lock and is not rewritten.
 *
 * Throws EngineGuardHooksRefusedError (the spawn is refused) when no executable node exists,
 * when the agent's own adapter file is missing (`requireAdapter`, default true), when the write
 * fails, when the re-read still differs, or when the lock stays busy and the file is still stale.
 */
export function ensureAgyWorkHomeHooks(workHome: string, opts: {
  nodePath: string | null;
  agentHome: string;
  requireAdapter?: boolean;
  lockWaitMs?: number;
  isExecutable?: (p: string) => boolean;
}): AgyHooksWriteOutcome {
  const file = agyHooksConfigPath(workHome);
  // The review (toolless) home is never written: its integrity hash treats any hooks file as drift.
  if (path.basename(path.resolve(workHome)) === AGY_HOME_DIRNAME.review) {
    throw refused(`${workHome} is the review home, which never carries a hooks file`);
  }
  const isExec = opts.isExecutable ?? isExecutableFile;
  if (!opts.nodePath || !isExec(opts.nodePath)) {
    throw refused(`no executable node for the hook command (${opts.nodePath ?? 'none found'})`);
  }
  if ((opts.requireAdapter ?? true) && !fs.existsSync(enginePretoolAdapterPath(opts.agentHome))) {
    throw refused(`the agent's pre-tool adapter is missing at ${enginePretoolAdapterPath(opts.agentHome)}`);
  }
  const text = renderAgyHooksText(opts.nodePath);
  let current: string | null;
  try {
    current = readText(file);
  } catch {
    // @silent-fallback-ok — an unreadable file is treated as stale; the locked write below decides.
    current = '\u0000unreadable';
  }
  if (current === text) return { state: 'unchanged', path: file, removedForeign: [] };

  try {
    return withAgyHomeMcpLock(workHome, () => {
      const before = readText(file);
      if (before === text) return { state: 'unchanged' as const, path: file, removedForeign: [] };
      let removedForeign: string[] = [];
      if (before !== null) {
        try {
          const parsed = JSON.parse(before) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            removedForeign = Object.keys(parsed as Record<string, unknown>).filter((n) => n !== ENGINE_GUARD_HOOK_NAME).sort();
          }
        } catch {
          // @silent-fallback-ok — an unparsable file in Instar's own work home is rewritten whole.
          removedForeign = [];
        }
      }
      const dir = path.dirname(file);
      withUmask077(() => fs.mkdirSync(dir, { recursive: true, mode: 0o700 }));
      atomicWritePrivate(file, text);
      if (readText(file) !== text) throw refused(`${file} still differs from Instar's rendering after the write`);
      return { state: 'written' as const, path: file, removedForeign };
    }, { waitMs: opts.lockWaitMs ?? AGY_HOME_MCP_LOCK_WAIT_MS });
  } catch (err) {
    if (err instanceof EngineGuardHooksRefusedError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('agy-home-mcp-busy')) {
      // A busy lock is waited on and the file re-read: another writer may have just written it.
      let after: string | null = null;
      try { after = readText(file); } catch { /* @silent-fallback-ok — unreadable stays stale */ after = null; }
      if (after === text) return { state: 'unchanged', path: file, removedForeign: [] };
      throw refused(`${file} is being written by another process and is still not Instar's rendering`);
    }
    throw refused(`could not write ${file}: ${msg}`);
  }
}

/**
 * Bring every given WORK home's hooks file up to date at server boot and in the drift repair
 * handler (spec §2.3, §2.6). Homes that do not exist yet (not signed in on this machine) are
 * skipped. The adapter need not exist yet here: the command allows while it is absent, and the
 * spawn path refuses a spawn whose adapter is missing. Never throws.
 */
export function refreshAgyWorkHomesHooks(input: {
  workHomes: readonly string[];
  agentHome: string;
  nodePath: string | null;
}): Array<{ home: string; state: 'unchanged' | 'written' | 'skipped' | 'failed'; removedForeign?: string[]; detail?: string }> {
  return input.workHomes.map((home) => {
    if (!fs.existsSync(home)) return { home, state: 'skipped' as const };
    try {
      const r = ensureAgyWorkHomeHooks(home, { nodePath: input.nodePath, agentHome: input.agentHome, requireAdapter: false });
      return { home, state: r.state, ...(r.removedForeign.length ? { removedForeign: r.removedForeign } : {}) };
    } catch (err) {
      // @silent-fallback-ok — returned to the caller, who reports it to the repair queue.
      return { home, state: 'failed' as const, detail: err instanceof Error ? err.message : String(err) };
    }
  });
}
