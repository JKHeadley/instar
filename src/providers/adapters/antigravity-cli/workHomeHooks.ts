/**
 * Governed by: Framework-Agnostic — and Framework-Optimizing; No Silent Degradation to Brittle Fallback.
 *
 * Instar's pre-tool guard hook in an agy WORK home (docs/specs/engine-guard-hooks-agy-gemini.md §2.3).
 *
 * agy reads hooks from a customization root's `hooks.json`; the global root is
 * `$HOME/.gemini/config/`, the same folder as Instar's `mcp_config.json`, and HOME is the work
 * home for both sessions and jobs. Instar adds one named top-level hook, `instar-guards` (no
 * Claude-style `{"hooks":{…}}` wrapper, which agy loads as one hook named "hooks"), whose command
 * runs the built-in engine pre-tool adapter of the agent named by `INSTAR_AGENT_HOME` at run time.
 * The entry names no agent, so two agents sharing one follow-me account home render the same one.
 *
 * Any other hook in the file is kept, as Instar keeps a person's own hooks on Claude and Codex.
 * The REVIEW (toolless) home is never written: its integrity hash would treat a hooks file as
 * drift, and it runs no tools.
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

/** The named hooks in a hooks file, or null when Instar cannot read them (agy itself may accept more, such as comments). */
function parseHooks(text: string | null): Record<string, unknown> | null {
  if (!text?.trim()) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null; // @silent-fallback-ok — the writer keeps a copy of such a file and says so
  }
}

/** The file's new text: Instar's own entry set, every other hook Instar can read kept. */
export function renderAgyHooksText(nodePath: string, current: string | null = null): string {
  return `${JSON.stringify({ ...parseHooks(current), ...renderAgyHooksFile(nodePath) }, null, 2)}\n`;
}

function readText(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

export interface AgyHooksWriteOutcome {
  state: 'unchanged' | 'written';
  path: string;
}

function refused(detail: string): EngineGuardHooksRefusedError {
  return new EngineGuardHooksRefusedError(
    ENGINE_LABEL,
    'This Antigravity session could not start because its safety checks could not be set up on this machine. The agent has been told and is fixing it.',
    detail,
  );
}

/**
 * Put Instar's entry into a WORK home's hooks.json, keeping the others (spec §2.3 "Writer"). Renders and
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
  // The same question the hook command asks with `[ -f ]`: anything but a regular file would let every call through.
  if ((opts.requireAdapter ?? true) && !fs.statSync(enginePretoolAdapterPath(opts.agentHome), { throwIfNoEntry: false })?.isFile()) {
    throw refused(`the agent's pre-tool adapter is missing at ${enginePretoolAdapterPath(opts.agentHome)}`);
  }
  const nodePath = opts.nodePath;
  const upToDate = (): boolean => {
    try {
      const now = readText(file);
      return now !== null && now === renderAgyHooksText(nodePath, now);
    } catch { return false; /* @silent-fallback-ok — an unreadable file is stale; the locked write below decides */ }
  };
  if (upToDate()) return { state: 'unchanged', path: file };

  try {
    return withAgyHomeMcpLock(workHome, () => {
      if (upToDate()) return { state: 'unchanged' as const, path: file };
      const current = readText(file);
      if (parseHooks(current) === null) {
        // Possibly a person's own file: never lost, and never a reason to refuse the session.
        const copy = `${file}.unread-${Date.now()}`;
        fs.copyFileSync(file, copy);
        console.warn(`[antigravity] ${file} is not plain JSON, so its other hooks could not be kept; the original is saved at ${copy}`);
      }
      const text = renderAgyHooksText(nodePath, current);
      withUmask077(() => fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }));
      atomicWritePrivate(file, text);
      if (readText(file) !== text) throw refused(`${file} still differs from Instar's rendering after the write`);
      return { state: 'written' as const, path: file };
    }, { waitMs: opts.lockWaitMs ?? AGY_HOME_MCP_LOCK_WAIT_MS });
  } catch (err) {
    if (err instanceof EngineGuardHooksRefusedError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('agy-home-mcp-busy')) {
      // A busy lock is waited on and the file re-read: another writer may have just written it.
      if (upToDate()) return { state: 'unchanged', path: file };
      throw refused(`${file} is being written by another process and is still not Instar's rendering`);
    }
    throw refused(`could not write ${file}: ${msg}`);
  }
}

/**
 * Bring every given WORK home's hooks file up to date at server boot (spec §2.3, §2.6).
 * Homes that do not exist yet (not signed in on this machine) are skipped. The adapter need not exist yet here: the command allows while it is absent, and the
 * spawn path refuses a spawn whose adapter is missing. Never throws.
 */
export function refreshAgyWorkHomesHooks(input: {
  workHomes: readonly string[];
  agentHome: string;
  nodePath: string | null;
}): Array<{ home: string; state: 'unchanged' | 'written' | 'skipped' | 'failed'; detail?: string }> {
  return input.workHomes.map((home) => {
    if (!fs.existsSync(home)) return { home, state: 'skipped' as const };
    try {
      const r = ensureAgyWorkHomeHooks(home, { nodePath: input.nodePath, agentHome: input.agentHome, requireAdapter: false });
      return { home, state: r.state };
    } catch (err) {
      // @silent-fallback-ok — returned to the caller, who reports it to the repair queue.
      return { home, state: 'failed' as const, detail: err instanceof Error ? err.message : String(err) };
    }
  });
}
