import type { SpawnSyncReturns } from 'node:child_process';

/** Exact spawn error codes reported by name; any other code is 'other'. */
const SPAWN_ERROR_CODES = new Set(['ETIMEDOUT', 'ENOENT', 'EACCES', 'EAGAIN', 'ENOBUFS', 'ENOMEM', 'EPERM', 'EPIPE']);

/** One line naming the CLI's outcome (status, signal, error category, elapsed time, output sizes),
 *  never its output text or a path, so a failed assertion says whether the CLI answered or was cut. */
export function cliOutcome(
  result: Pick<SpawnSyncReturns<string>, 'status' | 'signal' | 'error' | 'stdout' | 'stderr'>,
  elapsedMs: number,
): string {
  const code = (result.error as NodeJS.ErrnoException | undefined)?.code;
  const category = result.error ? (typeof code === 'string' && SPAWN_ERROR_CODES.has(code) ? code : 'other') : 'none';
  return `cli outcome: status=${result.status} signal=${result.signal ?? 'none'} error=${category} elapsedMs=${Math.round(elapsedMs)}`
    + ` stdoutBytes=${Buffer.byteLength(result.stdout ?? '')} stderrBytes=${Buffer.byteLength(result.stderr ?? '')}`;
}
