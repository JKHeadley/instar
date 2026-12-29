/**
 * backupSnapshotJob — a state snapshot whose bulk copy runs OFF the server's
 * main thread.
 *
 * Why: BackupManager.createSnapshot() is synchronous. On the development agent
 * the hourly feedback checkpoint copies about 400 MB in about 1,200 files and
 * then deletes the oldest snapshot. On a quiet disk that is about a second; on
 * a disk busy with a test run it took over a minute, the server answered no
 * health check for that minute, and its supervisor killed it together with the
 * test run in progress (2026-11-13 01:35 PST, logs/server-freeze).
 *
 * Shape: the caller's thread stages the few files that must come from one
 * moment (BackupManager.stageSqliteFiles), then a worker thread copies
 * everything else, writes the manifest, prunes, and removes the staging
 * directory. The worker entry (backupSnapshot.worker.ts) holds no logic.
 */
import { Worker } from 'node:worker_threads';
import { BackupManager, type StagedBackupSources } from './BackupManager.js';
import { beforeBackup } from '../documents/backup.js';
import type { BackupConfig, BackupSnapshot } from './types.js';

export interface BackupSnapshotJobInput {
  stateDir: string;
  config?: Partial<BackupConfig>;
  trigger: BackupSnapshot['trigger'];
  staged: StagedBackupSources;
}

/** The whole off-thread half. Pure and synchronous, so a test can run it in-process. */
export function runBackupSnapshotJob(input: BackupSnapshotJobInput): BackupSnapshot {
  const manager = new BackupManager(input.stateDir, input.config);
  try {
    return manager.createSnapshot(input.trigger, { stagedSources: input.staged.sources });
  } finally {
    manager.removeStaging(input.staged.dir);
    manager.sweepStaleStaging();
  }
}

export interface BackupSnapshotWorkerOptions {
  stateDir: string;
  config?: Partial<BackupConfig>;
  trigger: BackupSnapshot['trigger'];
  /** Test seam: where the compiled worker entry lives. */
  workerUrl?: URL;
}

function workerEnv(): NodeJS.ProcessEnv {
  // The copy needs no credential, so the worker is given none (the allowlist of
  // the store-snapshot build worker, plus where destructive-fs audit lines go).
  const env: NodeJS.ProcessEnv = {};
  for (const key of ['PATH', 'HOME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'SystemRoot', 'TEMP', 'TMP', 'INSTAR_AUDIT_LOG_DIR', 'INSTAR_AUDIT_LOG_DISABLED']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

/**
 * Stage on this thread, then snapshot in a worker. Resolves with the manifest.
 * Rejects when staging or the worker's snapshot fails; the staging directory is
 * removed either way. There is deliberately no timer that kills a slow worker:
 * a killed copy leaves a snapshot directory with no manifest, and slowness is
 * exactly the condition this exists to survive. The caller keeps one job in
 * flight and reports a long-running one.
 */
export async function createBackupSnapshotInWorker(options: BackupSnapshotWorkerOptions): Promise<BackupSnapshot> {
  const manager = new BackupManager(options.stateDir, options.config);
  const staged = manager.stageSqliteFiles();
  await beforeBackup(options.stateDir);
  const input: BackupSnapshotJobInput = { stateDir: options.stateDir, config: options.config, trigger: options.trigger, staged };
  return runInBackupWorker<BackupSnapshot>(input, () => manager.removeStaging(staged.dir), options.workerUrl);
}

/** One job in the backup worker (backupSnapshot.worker.ts). `onFailure` runs before the rejection. */
export function runInBackupWorker<T>(input: unknown, onFailure: () => void = () => {}, workerUrl?: URL): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(workerUrl ?? new URL('./backupSnapshot.worker.js', import.meta.url), { workerData: input, env: workerEnv() });
    } catch (error) {
      onFailure();
      reject(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    let settled = false;
    const settle = (error: Error | null, snapshot?: T): void => {
      if (settled) return;
      settled = true;
      if (error) { onFailure(); reject(error); } else resolve(snapshot!);
    };
    worker.once('message', (message: { ok: boolean; snapshot?: T; error?: string }) => {
      if (message.ok && message.snapshot) settle(null, message.snapshot);
      else settle(new Error(`backup snapshot worker failed: ${message.error ?? 'no snapshot returned'}`));
    });
    worker.once('error', (error) => settle(error instanceof Error ? error : new Error(String(error))));
    worker.once('exit', (code) => settle(new Error(`backup snapshot worker exited (code ${code}) before reporting a snapshot`)));
  });
}

/**
 * POST /backups, off the server's main thread (2026-11-29 Studio freeze).
 *
 * The route used to call BackupManager.createSnapshot('manual') directly on the
 * request thread. On the Mac Studio's large state directory that synchronous copy
 * held the event loop until the supervisor's six health checks failed and it
 * restarted the server (11:27:49 PT, the last log line before the restart was the
 * copy's own "Skipping blocked file in directory copy"). Every agent's
 * instructions say to take a backup before a risky change, so any session doing
 * that could freeze its server.
 *
 * Now the copy runs in the same worker as the hourly feedback checkpoint. One
 * manual snapshot is in flight at a time: a second request while one is copying
 * receives that same snapshot rather than starting another copy.
 */
let manualSnapshotInFlight: Promise<BackupSnapshot> | null = null;

export function createManualSnapshotOffThread(
  options: { stateDir: string; config?: Partial<BackupConfig> },
  create: (o: BackupSnapshotWorkerOptions) => Promise<BackupSnapshot> = createBackupSnapshotInWorker,
): Promise<BackupSnapshot> {
  if (manualSnapshotInFlight) return manualSnapshotInFlight;
  let pending: Promise<BackupSnapshot>;
  try {
    pending = create({ stateDir: options.stateDir, config: options.config, trigger: 'manual' });
  } catch (error) {
    // @silent-fallback-ok: not a fallback; a synchronous throw from the creator is returned as the rejection the caller awaits (the route answers 500)
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
  const tracked = pending.finally(() => { if (manualSnapshotInFlight === tracked) manualSnapshotInFlight = null; });
  manualSnapshotInFlight = tracked;
  return tracked;
}

/** Test seam: forget any in-flight manual snapshot. */
export function __resetManualSnapshotInFlight(): void { manualSnapshotInFlight = null; }
