/** Starts the project metrics on a running server and holds the one instance (server.ts starts it, the routes read it). */
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { ProjectMetricsService, type ProjectMetricsDeps, type ProjectMetricsView, type PeerMeasurement } from './ProjectMetricsService.js';
import { poolFanOut, type FanOutCtx } from './poolFanOut.js';

/** One reader may ask its source several times; a hung one ends here and reads as unreadable. */
export const READER_LIMIT_MS = 100_000;
let running: ProjectMetricsService | null = null;
export const getProjectMetrics = (): ProjectMetricsService | null => running;

/** Runs a reader without a shell. It gets this server's address and key, and no other part of the server's environment. */
export function readerRunner(o: { cwd: string; port: number; authToken: string; limitMs?: number }): ProjectMetricsDeps['run'] {
  return (file, args) => new Promise((resolve) => {
    const child = execFile(path.extname(file) === '.py' ? 'python3' : process.execPath, [file, ...args], {
      cwd: o.cwd, timeout: o.limitMs ?? READER_LIMIT_MS, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG, INSTAR_AUTH_TOKEN: o.authToken, INSTAR_SERVER_URL: `http://127.0.0.1:${o.port}` },
    }, (error, stdout) => resolve({ stdout: String(stdout), ...(error ? { error: error.killed ? 'The reader took too long.' : `The reader ended with ${error.code ?? 'an error'}.` } : {}) }));
    // The apps come first: a reader only takes what they leave.
    try { if (child.pid) os.setPriority(child.pid, 10); } catch { /* @silent-fallback-ok — already ended, or not allowed: it runs at ordinary priority */ }
  });
}

/** Only a successful local listing can confirm a file is gone. A restarting peer can answer 503. */
export function otherMachines(ctx: FanOutCtx): NonNullable<ProjectMetricsDeps['elsewhere']> {
  return async () => {
    const views: PeerMeasurement[] = []; const away: string[] = [];
    await poolFanOut(ctx, {
      path: '/work/projects/metrics?scope=local', peerTimeoutMs: 4_000, fanOutDeadlineMs: 6_000, maxBytes: 4 * 1024 * 1024,
      accept: (body, peer) => {
        if (!Array.isArray(body.projects) || body.projects.some((v) => !v || typeof v.key !== 'string' || (v.state !== 'ok' && v.state !== 'definition-refused') ||
          !Array.isArray(v.metrics) || v.metrics.some((m: ProjectMetricsView['metrics'][number]) => !m?.verdict || !Number.isFinite(m.freshForMinutes)))) return 'invalid-body';
        for (const v of body.projects as ProjectMetricsView[]) views.push({ machineId: peer.machineId, view: v });
        return null;
      },
      onResult: (peer, ok) => { if (!ok) away.push(peer.machineId); },
    });
    return { views, away };
  };
}

export function startProjectMetrics(d: Omit<ProjectMetricsDeps, 'run'> & { port: number; authToken: string }): ProjectMetricsService {
  running?.stop();
  const { port, authToken, ...deps } = d;
  const s = new ProjectMetricsService({ ...deps, run: readerRunner({ cwd: d.projectDir, port, authToken }) });
  running = s; // before the first onReading: it reads the summary through getProjectMetrics()
  s.start();
  // Numbers from before a restart: whatever hangs on a good summary (the pin) hears of them once.
  for (const { key, paused } of deps.projects()) if (!paused && s.summary(key).state === 'ok') deps.onReading?.(key);
  return s;
}
