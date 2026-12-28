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
 *
 * On the shared server the same step also makes a plain `tmux kill-server` a refused command (below).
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
  /** Which socket counts as the shared one (tests: their own private server). */
  isSharedSocket?: (socket: string) => boolean;
}

/**
 * `kill-server` on the SHARED server ends every session of every agent on the machine. On 26 December 2026 the
 * clean-up line of a trial did that: inside a session TMUX is set and wins over TMUX_TMPDIR, so the plain command
 * reached the shared server. tmux lets a server give a command another meaning (`command-alias`); here kill-server
 * becomes a name tmux does not know, so the whole command line is refused with an error code and this sentence.
 * It stops an accident, not an intention: a shortened spelling still works, and
 * `tmux set-option -su 'command-alias[90]'` takes it off. Any other server (-L, -S, TMUX_TMPDIR) stays as it is.
 */
const STOP_ALIAS = 'command-alias[90]';
const STOP_REFUSED = 'kill-server="refused: this tmux server holds every session on this machine. For your own server: tmux -L NAME kill-server. For one session: tmux kill-session -t NAME"';

interface TmuxServerState { exitEmpty: string; socket: string; stopAlias: string }

/** What the server answers in one read, or null when no server answered (none running, or no answer in time). */
function readServer(tmuxPath: string, timeoutMs: number): TmuxServerState | null {
  let out: string;
  try {
    out = withSyncOp(() => execFileSync(tmuxPath, ['show-options', '-gv', 'exit-empty', ';', 'display-message', '-p', '#{socket_path}', ';', 'show-options', '-sqv', STOP_ALIAS], { encoding: 'utf-8', timeout: timeoutMs, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] }), 'tmux.server-check');
  } catch (err) {
    // A server that answers the first question but not the other two (an older tmux) has answered; it is only not protected.
    const { status, stdout } = err as { status?: number | null; stdout?: string };
    // @silent-fallback-ok: not silent. null means "not proven"; the caller starts a server or refuses the spawn.
    if (typeof status !== 'number' || !stdout) return null;
    out = stdout;
  }
  const [exitEmpty = '', socket = '', stopAlias = ''] = String(out).split('\n').map((line) => line.trim());
  return { exitEmpty, socket, stopAlias };
}

/** The socket every plain `tmux` of this user reaches: `default` in tmux's own folder under /tmp. */
function isSharedSocket(socket: string): boolean {
  return new RegExp(`^(/private)?/tmp/tmux-${process.getuid?.() ?? -1}/default$`).test(socket);
}

/** One log line per run of failures; the next session start tries again, because the server may have been slow or may be a new one. */
let stopRefusalLogged = false;

/** Never a condition for a spawn: when it cannot be set, the log says so and the session starts all the same. */
function refuseStopOnSharedServer(tmuxPath: string, server: TmuxServerState, opts: CleanTmuxServerOptions, timeoutMs: number): void {
  // Somebody's own alias at this place stays; so does ours.
  if (server.stopAlias || !(opts.isSharedSocket ?? isSharedSocket)(server.socket)) return;
  try {
    withSyncOp(() => execFileSync(tmuxPath, ['set-option', '-s', STOP_ALIAS, STOP_REFUSED], { encoding: 'utf-8', timeout: timeoutMs, killSignal: 'SIGKILL', stdio: ['ignore', 'ignore', 'pipe'] }), 'tmux.server-refuse-stop');
    stopRefusalLogged = false;
  } catch (err) {
    if (stopRefusalLogged) return;
    stopRefusalLogged = true;
    console.warn(`[tmux] the shared server could not be told to refuse kill-server; one such command would end every session on this machine (${err instanceof Error ? err.message.split('\n')[0] : String(err)})`);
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
  const first = readServer(tmuxPath, timeoutMs);
  if (first?.exitEmpty === 'off') return refuseStopOnSharedServer(tmuxPath, first, opts, timeoutMs);
  if (first === null) runTmux(tmuxPath, ['start-server', ';', 'set-option', '-g', 'exit-empty', 'off'], timeoutMs, 'tmux.server-start');
  else runTmux(tmuxPath, ['set-option', '-g', 'exit-empty', 'off'], timeoutMs, 'tmux.server-persist');
  const second = readServer(tmuxPath, timeoutMs);
  if (second?.exitEmpty === 'off') return refuseStopOnSharedServer(tmuxPath, second, opts, timeoutMs);
  throw new TmuxCleanServerUnavailableError(second === null ? 'no server answered after the clean start' : `exit-empty reads ${JSON.stringify(second.exitEmpty.slice(0, 16))}`);
}

/**
 * True only when tmux itself answered that the session, or the whole server, is not there.
 * "no current target" is its answer when the server is up without any session, which `exit-empty off`
 * allows. It counts only as the whole answer, never as words inside another one. "(No such file or
 * directory)" means there is no socket, so no server. A socket that cannot be reached (permission
 * denied, connection refused) says nothing about the session, and so does every other answer.
 */
export function tmuxSaysSessionGone(answer: unknown): boolean {
  const e = answer && typeof answer === 'object' ? (answer as { stderr?: unknown; message?: unknown }) : {};
  const tmuxAnswer = String(e.stderr || e.message || answer).trim();
  return tmuxAnswer === 'no current target'
    || /can't find session|no such session|no server running|session not found|error connecting to .*\(No such file or directory\)/i.test(tmuxAnswer);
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
