/**
 * RULE 3.1 RATIONALE
 * - Criticality: high; credential/destination observations are load-bearing.
 * - Frequency: startup, configuration invalidation, and the consumer's five-second refresh.
 * - Stability: stable owned JSON and SecretMigrator/SecretStore contracts.
 * - Fallback: bounded fresh reads reject malformed, changed, timed-out or unreadable
 *   sources; old resolved credentials cannot substitute for current authority.
 * - Verdict: deterministic validation with real filesystem/crypto controls;
 *   forced-state canary enrollment is tracked in the Rule 3 detector registry.
 *   Never rederive credentials or permission through an LLM or stale cache.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { OriginSourceHealth } from './OriginDetectorHealth.js';
import { OriginSourcePoller } from './OriginSourcePoller.js';

export interface OriginConfigObservation {
  config: Record<string, any>; observedAt: number; version: string; revision: number;
}
// Nothing waits on a read: sends consult the last snapshot and its 30 s bound,
// which counts from before the bytes were read, so a slower read is never staler.
// 2 s was too short for a saturated host, where 46 reads timed out in 3 hours on
// the Studio (2026-11-05) and each one refused every send for about 6 s. 10 s was
// too short too (2026-11-18): the read is ~6 event-loop hops, and with the loop
// running back-to-back 2-5 s tasks each hop waits behind one, so two reads in a
// row ran out of time, the snapshot passed its 30 s bound and replies were held.
const CONFIG_READ_BUDGET_MS = 25_000;
// The thread that resolves the secrets is kept between reads: a new one remembers no key, so every read started the
// key program of the Mac again. It ends after this time, so that a key locked in the key store alone is noticed: with
// the longest read on top, no thread holds a key for more than a minute, on any system.
const WORKER_KEEP_MS = 30_000;
/** The read ran out of time. It says nothing about what the config now holds. */
export function isOriginConfigReadTimeout(error: unknown): boolean {
  return error instanceof Error && error.message === 'origin-config-reader-timeout';
}
interface ConfigReadAttempt { cancelled: boolean; deadline: number; abort: AbortController; worker: Worker | null; cancel: (() => void) | null; }

/** Real config plus the existing SecretMigrator authority, read afresh. No
 * authority from a cached merged config. Only one bounded read may be pending. */
export class OriginConfigReader {
  readonly #boot = randomUUID();
  readonly #listeners = new Set<() => void>();
  readonly #sourcePoller: OriginSourcePoller;
  #resolvedDigest: string | null = null;
  #revision = 0; #sequence = 0; #closed = false; #healthy = false;
  #pending: Promise<OriginConfigObservation> | null = null;
  #active: ConfigReadAttempt | null = null;
  #worker: Worker | null = null;
  #workerEnded: Promise<unknown> = Promise.resolve();
  #attemptedAt: number | null = null;
  #succeededAt: number | null = null;
  #reason = 'source-not-read';
  constructor(readonly stateDir: string, readonly workerUrl = new URL('./OriginConfigReader.worker.js', import.meta.url),
    readonly readBudgetMs = CONFIG_READ_BUDGET_MS) {
    this.#sourcePoller = new OriginSourcePoller([
      path.join(stateDir, 'config.json'),
      path.join(stateDir, 'secrets', 'config.secrets.enc'),
      path.join(stateDir, 'machine', 'secrets-master.key'),
    ], () => { this.#endWorker(); this.#invalidate(); });
  }
  get revision(): number { return this.#revision; }
  getHealth(now = Date.now()): OriginSourceHealth {
    const stale = this.#succeededAt !== null && (now < this.#succeededAt || now - this.#succeededAt >= 30_000);
    return { state: this.#closed ? 'closed' : !this.#healthy ? (this.#attemptedAt === null ? 'pending' : 'unavailable') : stale ? 'stale' : 'healthy',
      reason: this.#closed ? 'source-closed' : stale && this.#healthy ? 'source-stale' : this.#reason,
      attemptedAt: this.#attemptedAt, succeededAt: this.#succeededAt, busy: this.#active !== null, revision: this.#revision };
  }
  onInvalidated(listener: () => void): () => void { this.#listeners.add(listener); return () => this.#listeners.delete(listener); }
  #invalidate(): void { this.#healthy = false; this.#reason = 'source-invalidated'; this.#revision++; for (const listener of this.#listeners) listener(); }
  /** The next read starts a new thread and with it reads the key afresh. A thread at work is ended by its own read. */
  #endWorker(): void {
    const worker = this.#worker; this.#worker = null;
    if (worker && this.#active?.worker !== worker) this.#workerEnded = worker.terminate();
  }
  async #watch(): Promise<void> {
    await this.#sourcePoller.start();
  }
  read(): Promise<OriginConfigObservation> {
    if (this.#closed) return Promise.reject(new Error('origin-config-reader-closed'));
    if (this.#pending) return this.#pending;
    this.#attemptedAt = Date.now();
    const attempt: ConfigReadAttempt = { cancelled: false, deadline: Date.now() + this.readBudgetMs,
      abort: new AbortController(), worker: null, cancel: null };
    this.#active = attempt;
    this.#pending = this.#read(attempt).then(result => { this.#healthy = true; this.#succeededAt = result.observedAt; this.#reason = 'source-observed'; return result; })
      .catch(error => {
        // A real refusal revokes at once. A timeout leaves the last observation
        // to age out under the consumers' freshness bound; a change on disk still
        // revokes through the source poller, which does not depend on this read.
        this.#endWorker();
        if (this.#healthy && !isOriginConfigReadTimeout(error)) this.#invalidate();
        this.#reason = 'source-read-unavailable'; throw error;
      });
    return this.#pending;
  }
  #assertCurrent(attempt: ConfigReadAttempt): void {
    if (this.#closed || attempt.cancelled || this.#active !== attempt || Date.now() >= attempt.deadline) {
      throw new Error('origin-config-reader-timeout');
    }
  }
  async #read(attempt: ConfigReadAttempt): Promise<OriginConfigObservation> {
    const revision = this.#revision;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const source = this.#readSources(revision, attempt);
    // Keep the sole source-work slot until even an unabortable stat/watch has
    // settled. Timed-out callers can fail promptly without starting more work.
    const release = () => {
      if (timeout) clearTimeout(timeout);
      if (this.#active === attempt) { this.#active = null; this.#pending = null; }
    };
    try {
      const observation = await Promise.race([source, new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          attempt.cancelled = true; attempt.abort.abort(); attempt.cancel?.();
          reject(new Error('origin-config-reader-timeout'));
        }, this.readBudgetMs);
      })]);
      this.#assertCurrent(attempt);
      if (revision !== this.#revision) throw new Error('origin-config-source-changed');
      const digest = createHash('sha256').update(JSON.stringify(observation.config)).digest('hex');
      // Secret authority can change without a config-file write. Observing a
      // different resolved source revokes every older consumer snapshot too.
      if (this.#resolvedDigest !== null && this.#resolvedDigest !== digest) this.#invalidate();
      this.#resolvedDigest = digest;
      return { ...observation, revision: this.#revision };
    } finally {
      // Register only after this read's result checks: a successful source must
      // still own its attempt while those checks run.
      void source.then(release, release);
    }
  }
  async #readSources(revision: number, attempt: ConfigReadAttempt): Promise<OriginConfigObservation> {
    // Freshness counts from before the bytes were read, not from when the read finished.
    const observedAt = Date.now();
    await this.#watch(); this.#assertCurrent(attempt);
    const configPath = path.join(this.stateDir, 'config.json');
    if ((await stat(configPath)).size > 1024 * 1024) throw new Error('origin-config-size');
    this.#assertCurrent(attempt);
    const bytes = await readFile(configPath, { encoding: 'utf8', signal: attempt.abort.signal });
    this.#assertCurrent(attempt);
    if (Buffer.byteLength(bytes) > 1024 * 1024) throw new Error('origin-config-size');
    let config = JSON.parse(bytes);
    let hasVault = false;
    try { const vault = await stat(path.join(this.stateDir, 'secrets/config.secrets.enc'));
      if (vault.size > 1024 * 1024) throw new Error('origin-config-secret-size'); hasVault = true;
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    this.#assertCurrent(attempt);
    if (revision !== this.#revision) throw new Error('origin-config-source-changed');
    if (hasVault) { await this.#workerEnded; config = await this.#merge(config, attempt); }
    this.#assertCurrent(attempt);
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('origin-config-shape');
    const version = createHash('sha256').update(JSON.stringify(config)).digest('hex');
    return { config, observedAt, version: `${this.#boot}:${++this.#sequence}:${version}`, revision };
  }
  #merge(config: Record<string, unknown>, attempt: ConfigReadAttempt): Promise<Record<string, unknown>> {
    this.#assertCurrent(attempt);
    const worker = this.#worker ??= this.#startWorker();
    attempt.worker = worker; worker.ref();
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (value?: Record<string, unknown>) => {
        if (settled) return; settled = true;
        worker.off('message', onMessage); worker.off('error', onEnd); worker.off('exit', onEnd);
        const complete = (ready: boolean) => {
          attempt.cancel = null; attempt.worker = null;
          if (ready && value && !attempt.cancelled && this.#active === attempt && !this.#closed && Date.now() < attempt.deadline) resolve(value);
          else reject(new Error(attempt.cancelled || Date.now() >= attempt.deadline ? 'origin-config-reader-timeout' : 'origin-config-secret-source-unavailable'));
        };
        // Only a thread that answered in time is kept, never one that was to end meanwhile.
        if (value && !attempt.cancelled && this.#worker === worker) { worker.unref(); complete(true); return; }
        if (this.#worker === worker) this.#worker = null;
        // Source ownership includes worker termination; another read cannot
        // accumulate a second worker while the old one is still winding down.
        this.#workerEnded = worker.terminate();
        void this.#workerEnded.then(() => complete(true), () => complete(false));
      };
      const onMessage = (message: { config?: Record<string, unknown> }) => finish(message.config);
      const onEnd = () => finish();
      attempt.cancel = onEnd;
      worker.on('message', onMessage); worker.on('error', onEnd); worker.on('exit', onEnd);
      worker.postMessage({ id: 1, stateDir: this.stateDir, config });
    });
  }
  #startWorker(): Worker {
    const env: NodeJS.ProcessEnv = {};
    for (const key of ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'VITEST', 'NODE_ENV']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const worker = new Worker(this.workerUrl, { env, execArgv: [], stdout: true, stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: 192 } });
    // What it prints is caught and left unread: reading along would keep a program alive that is about to end.
    // Also between reads: a thread that failed or ended by itself is never used again.
    const age = setTimeout(() => { if (this.#worker === worker) this.#endWorker(); }, WORKER_KEEP_MS); age.unref();
    const gone = () => { clearTimeout(age); if (this.#worker === worker) this.#worker = null; };
    worker.on('error', gone); worker.on('exit', gone);
    return worker;
  }
  close(): void {
    this.#closed = true;
    if (this.#active) { this.#active.cancelled = true; this.#active.abort.abort(); this.#active.cancel?.(); void this.#active.worker?.terminate(); }
    this.#endWorker();
    this.#sourcePoller.close(); this.#invalidate(); this.#listeners.clear();
  }
}
