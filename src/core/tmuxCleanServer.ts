/**
 * CMT-169 (car 1 of CMT-136): a tmux server keeps the argv of the client that started it for its
 * whole life, and every spawn's `new-session` argv carries `-e` secrets (INSTAR_AUTH_TOKEN and
 * others). So a spawn must never be the client that starts the server.
 *
 * Before each spawn, ensureCleanTmuxServer PROVES that a persistent server is already up: it reads
 * `exit-empty` back from the server (a read that never starts one) and accepts only `off`. When no
 * server answers, it starts one from a clean argv (`start-server ; set-option -g exit-empty off`);
 * when a server answers with `exit-empty on`, it turns that off so the server cannot exit between
 * this check and `new-session`. Then it reads the option back again. Anything other than `off` (no
 * server, no answer within the timeout, a failed start, a failed set) throws
 * TmuxCleanServerUnavailableError, and the caller refuses the spawn BEFORE `new-session` runs.
 * This fails closed: the secret-bearing argv can never start a server (Identity 6bafe147).
 *
 * Residuals, accepted (Chief ee43449d, Identity 6ab6910a): the spawn's own client argv for
 * milliseconds, and same-user `show-environment` access. A server that was already running before
 * this check is used as it is: this check proves it persistent, not how it was first started.
 */
import { execFileSync } from 'node:child_process';
import { withSyncOp } from './InFlightSyncOpMarker.js';

export class TmuxCleanServerUnavailableError extends Error {
  readonly code = 'tmux-clean-server-unavailable';
  constructor(detail: string) {
    super(`tmux server could not be proven clean and persistent (${detail}); spawn refused so the server never starts from a secret-bearing argv`);
    this.name = 'TmuxCleanServerUnavailableError';
  }
}

export interface CleanTmuxServerOptions {
  /** Per-call tmux timeout. Default 5 s, the same as other tmux calls. */
  timeoutMs?: number;
}

/** The server's `exit-empty` value, or null when no server answered (none running, or no answer in time). */
function readExitEmpty(tmuxPath: string, timeoutMs: number): string | null {
  try {
    const out = withSyncOp(() => execFileSync(tmuxPath, ['show-options', '-gv', 'exit-empty'], { encoding: 'utf-8', timeout: timeoutMs, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] }), 'tmux.server-check');
    return String(out).trim();
  } catch {
    // @silent-fallback-ok: not silent. null means "not proven"; the caller starts a server or refuses the spawn.
    return null;
  }
}

function runTmux(tmuxPath: string, args: string[], timeoutMs: number, op: string): void {
  try {
    withSyncOp(() => execFileSync(tmuxPath, args, { encoding: 'utf-8', timeout: timeoutMs, killSignal: 'SIGKILL', stdio: ['ignore', 'ignore', 'ignore'] }), op);
  } catch {
    // @silent-fallback-ok: not silent. The readback that follows decides; a failed step leaves it unproven and the spawn is refused.
  }
}

/** Throws TmuxCleanServerUnavailableError unless a persistent (`exit-empty off`) server is proven up. */
export function ensureCleanTmuxServer(tmuxPath: string, opts: CleanTmuxServerOptions = {}): void {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const first = readExitEmpty(tmuxPath, timeoutMs);
  if (first === 'off') return;
  if (first === null) runTmux(tmuxPath, ['start-server', ';', 'set-option', '-g', 'exit-empty', 'off'], timeoutMs, 'tmux.server-start');
  else runTmux(tmuxPath, ['set-option', '-g', 'exit-empty', 'off'], timeoutMs, 'tmux.server-persist');
  const second = readExitEmpty(tmuxPath, timeoutMs);
  if (second === 'off') return;
  throw new TmuxCleanServerUnavailableError(second === null ? 'no server answered after the clean start' : `exit-empty reads ${JSON.stringify(second.slice(0, 16))}`);
}

let activeCheck: (tmuxPath: string) => void = (tmuxPath) => ensureCleanTmuxServer(tmuxPath);

/** The check SessionManager runs before every `new-session`. */
export function runCleanTmuxServerCheck(tmuxPath: string): void {
  activeCheck(tmuxPath);
}

/**
 * Test seam, set once in tests/vitest-setup.ts: unit tests fake child_process and answer '' to tmux
 * commands they do not model, which can never read back `off`. null restores the real check.
 */
export function setCleanTmuxServerCheckForTests(check: ((tmuxPath: string) => void) | null): void {
  // Test-only, enforced: outside a vitest worker the setter refuses, so production code cannot lift the check.
  if (!process.env.VITEST) throw new Error('setCleanTmuxServerCheckForTests is test-only (VITEST is not set); the clean tmux server check cannot be lifted in production');
  activeCheck = check ?? ((tmuxPath) => ensureCleanTmuxServer(tmuxPath));
}
