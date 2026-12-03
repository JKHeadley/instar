/**
 * deadlineExec — run a child process with a time limit that is enforced OUTSIDE this process.
 *
 * Why this exists (Studio update incident, 2026-11-29): `execFile(..., { timeout })` enforces the
 * limit with a JavaScript timer in the parent. While the agent server's event loop is blocked (these
 * servers freeze for tens of seconds), that timer cannot fire, so a 120 s limit let one npm install
 * run 4.5 to 5.8 minutes. The kill also went to npm only, not to its children (node-gyp and friends),
 * so they could keep running and loading the disk.
 *
 * What it does instead:
 *   - The child is started detached, as the leader of its own process group.
 *   - A tiny `sh` watchdog, itself a separate process, sleeps for the limit and then signals the whole
 *     group (SIGTERM, then SIGKILL after a grace period). It does not depend on this process's event
 *     loop, so it fires on time even when the loop is frozen, and it still fires if this process dies.
 *   - An in-process timer does the same kill as a second path and, together with the exit, decides
 *     whether the error is reported as a timeout.
 *   - When the child exits, the watchdog's own group is killed so it never outlives the step.
 *   - The error names the step and the limit, so the update log says which step hit which limit.
 *
 * Windows has no process groups in this sense: it falls back to the plain execFile timeout.
 */

import { execFile, spawn, type ChildProcess } from 'node:child_process';

// Timer functions and a monotonic clock captured when this module loads. A caller (or a test) that
// later replaces the global timers or Date, for example with fake timers, must not make a REAL child
// process look like it overran its limit: the limit is measured against real elapsed time.
const realSetTimeout = globalThis.setTimeout.bind(globalThis);
const realClearTimeout = globalThis.clearTimeout.bind(globalThis);
const nowMs = (): number => Number(process.hrtime.bigint() / 1_000_000n);

export interface DeadlineExecOptions {
  /** Hard limit in milliseconds, enforced by a separate watchdog process. */
  timeoutMs: number;
  /** Max combined size of stdout or stderr in bytes before the group is killed. Default 1 MiB. */
  maxBuffer?: number;
  env?: NodeJS.ProcessEnv;
  /** Step name used in logs and errors, for example "npm install". Default: the command and its first argument. */
  label?: string;
  /** Wait between SIGTERM and SIGKILL, in milliseconds. Default 5000. */
  graceMs?: number;
}

export type DeadlineExecCode = 'ETIMEDOUT' | 'EMAXBUFFER' | 'ESPAWN' | 'EEXIT';

export class DeadlineExecError extends Error {
  readonly code: DeadlineExecCode;
  readonly label: string;
  readonly timeoutMs: number;
  readonly elapsedMs: number;
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  stderr: string;

  constructor(code: DeadlineExecCode, message: string, info: {
    label: string; timeoutMs: number; elapsedMs: number; exitCode: number | null; signal: NodeJS.Signals | null; stderr: string;
  }) {
    super(message);
    this.name = 'DeadlineExecError';
    this.code = code;
    this.label = info.label;
    this.timeoutMs = info.timeoutMs;
    this.elapsedMs = info.elapsedMs;
    this.exitCode = info.exitCode;
    this.signal = info.signal;
    this.stderr = info.stderr;
  }
}

function seconds(ms: number): string {
  const s = ms / 1000;
  return Number.isInteger(s) ? String(s) : s.toFixed(1);
}

function tail(text: string, max = 600): string {
  const t = text.trim();
  return t.length > max ? `…${t.slice(-max)}` : t;
}

/** Signal a whole process group; a group that is already gone is not an error. */
function killGroup(pid: number | undefined, signal: NodeJS.Signals): void {
  if (!pid || pid <= 0) return;
  try {
    process.kill(-pid, signal);
  } catch { /* @silent-fallback-ok — the group is already gone or not ours; nothing left to kill */ }
}

/**
 * Run `cmd args` and resolve with its trimmed stdout. Rejects with a DeadlineExecError that names the
 * step and the limit when the limit is hit, and with the child's stderr when the command fails.
 */
export function runWithDeadline(cmd: string, args: string[], opts: DeadlineExecOptions): Promise<string> {
  const label = opts.label ?? [cmd, args[0]].filter(Boolean).join(' ');
  const timeoutMs = opts.timeoutMs;
  const maxBuffer = opts.maxBuffer ?? 1024 * 1024;
  const graceMs = opts.graceMs ?? 5000;

  if (process.platform === 'win32') {
    // No process groups: keep the old in-process limit. The step name is still reported.
    const started = nowMs();
    return new Promise((resolve, reject) => {
      const child = execFile(cmd, args, {
        encoding: 'utf-8', timeout: timeoutMs, maxBuffer, ...(opts.env ? { env: opts.env } : {}),
      }, (err, stdout, stderr) => {
        if (!err) { resolve((stdout || '').trim()); return; }
        const timedOut = (err as NodeJS.ErrnoException & { killed?: boolean }).killed === true;
        reject(new DeadlineExecError(
          timedOut ? 'ETIMEDOUT' : 'EEXIT',
          timedOut
            ? `${label} hit its ${seconds(timeoutMs)} s limit and was stopped`
            : `Command failed: ${label}${stderr ? `\n${tail(String(stderr))}` : ''}`,
          { label, timeoutMs, elapsedMs: nowMs() - started, exitCode: null, signal: null, stderr: String(stderr || '') },
        ));
      });
      child.unref?.();
    });
  }

  return new Promise((resolve, reject) => {
    const started = nowMs();
    let stdout = '';
    let stderr = '';
    let settled = false;
    let overflow = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const killTimers: Array<ReturnType<typeof setTimeout>> = [];
    let child: ChildProcess;
    let watchdog: ChildProcess | undefined;

    try {
      child = spawn(cmd, args, {
        detached: true, // own process group: the leader's pid is the group id
        stdio: ['ignore', 'pipe', 'pipe'],
        ...(opts.env ? { env: opts.env } : {}),
      });
    } catch (err) {
      reject(new DeadlineExecError('ESPAWN', `${label} could not start: ${err instanceof Error ? err.message : String(err)}`, {
        label, timeoutMs, elapsedMs: 0, exitCode: null, signal: null, stderr: '',
      }));
      return;
    }

    const pid = child.pid;

    // The watchdog is a separate process: it fires even when this process's event loop is frozen,
    // and even if this process dies. `kill -- -PID` signals the child's whole group.
    if (pid) {
      try {
        watchdog = spawn('/bin/sh', [
          '-c',
          // `kill -s SIG -- -PGID` is the form dash, bash and macOS sh all parse (`kill -TERM -- -PGID` fails in dash).
          'sleep "$1"; kill -s TERM -- "-$2" 2>/dev/null; sleep "$3"; kill -s KILL -- "-$2" 2>/dev/null',
          'deadline-watchdog',
          (timeoutMs / 1000).toFixed(3),
          String(pid),
          (graceMs / 1000).toFixed(3),
        ], { detached: true, stdio: 'ignore' });
        watchdog.unref();
        watchdog.on('error', () => { /* the in-process timer below is the second path */ });
      } catch { /* @silent-fallback-ok — no /bin/sh: the in-process timer below still enforces the limit */ }
    }

    const cancelWatchdog = () => {
      if (watchdog?.pid) killGroup(watchdog.pid, 'SIGKILL'); // its own group: the sh and its sleep
    };

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) realClearTimeout(timer);
      for (const t of killTimers) realClearTimeout(t); // no delayed signal may outlive the step (pid reuse)
      cancelWatchdog();
      fn();
    };

    // Second path: the same kill from inside this process (works whenever the loop is running).
    timer = realSetTimeout(() => {
      killGroup(pid, 'SIGTERM');
      killTimers.push(realSetTimeout(() => killGroup(pid, 'SIGKILL'), graceMs));
    }, timeoutMs);
    timer.unref?.();

    const onData = (which: 'out' | 'err') => (chunk: Buffer | string) => {
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf-8');
      if (which === 'out') stdout += text; else stderr += text;
      if (!overflow && (stdout.length > maxBuffer || stderr.length > maxBuffer)) {
        overflow = true;
        killGroup(pid, 'SIGTERM');
        killTimers.push(realSetTimeout(() => killGroup(pid, 'SIGKILL'), graceMs));
      }
    };
    child.stdout?.on('data', onData('out'));
    child.stderr?.on('data', onData('err'));

    child.on('error', (err) => {
      finish(() => reject(new DeadlineExecError('ESPAWN', `${label} could not run: ${err.message}`, {
        label, timeoutMs, elapsedMs: nowMs() - started, exitCode: null, signal: null, stderr,
      })));
    });

    child.on('close', (exitCode, signal) => {
      const elapsedMs = nowMs() - started;
      // Reported as a timeout when the stop came at or after the limit (from the watchdog or the
      // in-process timer). The 100 ms allowance covers timer rounding.
      // A leader that traps SIGTERM and exits 143, or a tool that exits non-zero when stopped, has no
      // `signal`: it still counts when the stop came at the limit. A clean exit 0 is a success, and a
      // kill or crash BEFORE the limit stays an ordinary failure.
      const atLimit = elapsedMs >= timeoutMs - 100;
      const killedAtLimit = atLimit && (signal === 'SIGTERM' || signal === 'SIGKILL' || (exitCode !== null && exitCode !== 0));
      // Final sweep after a forced stop: a child of the command that ignored SIGTERM must not survive.
      // The group id cannot be reused while any member is alive, so this cannot hit someone else.
      if (overflow || killedAtLimit) killGroup(pid, 'SIGKILL');
      finish(() => {
        if (overflow) {
          reject(new DeadlineExecError('EMAXBUFFER', `${label} produced more than ${maxBuffer} bytes of output and was stopped`, {
            label, timeoutMs, elapsedMs, exitCode, signal, stderr,
          }));
        } else if (killedAtLimit) {
          reject(new DeadlineExecError('ETIMEDOUT',
            `${label} hit its ${seconds(timeoutMs)} s limit after ${seconds(elapsedMs)} s; its process group was stopped${stderr.trim() ? `\n${tail(stderr)}` : ''}`, {
              label, timeoutMs, elapsedMs, exitCode, signal, stderr,
            }));
        } else if (exitCode === 0) {
          resolve(stdout.trim());
        } else {
          reject(new DeadlineExecError('EEXIT',
            `Command failed: ${label} (${signal ? `signal ${signal}` : `exit ${exitCode}`})${stderr.trim() ? `\n${tail(stderr)}` : ''}`, {
              label, timeoutMs, elapsedMs, exitCode, signal, stderr,
            }));
        }
      });
    });
  });
}
