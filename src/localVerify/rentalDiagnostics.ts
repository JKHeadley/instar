import fs from 'node:fs';
import path from 'node:path';

type Event =
  | { phase: 'prepare' | 'run'; exitCode: number | null; signal: NodeJS.Signals | null }
  | { op: string; status: number; stage: string; reason: string };

/** Local metadata only. Never serialize requests, packets, stderr or exception text. */
export function rentalDiagnostic(dir: string, start: number, event: Event): void {
  try {
    const file = path.join(dir, 'rental-diagnostics.jsonl');
    const line = JSON.stringify({ at: new Date().toISOString(), elapsedMs: Math.round(performance.now() - start), ...event }) + '\n';
    const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_APPEND | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK, 0o600);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.nlink !== 1 || (st.mode & 0o077)) return;
      if (st.size + line.length > 1024 * 1024) fs.ftruncateSync(fd, 0);
      fs.writeSync(fd, line); /* state-registry: local-verify-rental-diagnostics */
    } finally { fs.closeSync(fd); }
  } catch { /* @silent-fallback-ok: diagnostics cannot change a worker result or an HTTP response */ }
}
