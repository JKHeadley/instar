/**
 * EmbeddingProvider — Shared local embedding service using Transformers.js (ONNX).
 *
 * Loads all-MiniLM-L6-v2 (384-dim) once and provides embeddings to any memory
 * system (SemanticMemory, MemoryIndex, TopicMemory). Also handles loading the
 * sqlite-vec extension into better-sqlite3 connections.
 *
 * Design decisions:
 *   - Singleton: Model (~80MB) is loaded once, shared across all consumers
 *   - Lazy init: Model downloads on first embed() call, not on construction
 *   - Graceful degradation: If model fails to load, embed() throws but callers
 *     can catch and fall back to FTS5-only search
 *   - Batch support: embedBatch() is more efficient than sequential embed() calls
 */

import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import {
  currentInstarVersion,
  healBudgetUnused,
  prepareModelCacheDir,
  recordHeal,
  reportCacheDegradation,
  withCacheLock,
} from '../core/externalCaches.js';

type Database = import('better-sqlite3').Database;

/**
 * ONNX Runtime session options for the embedding pipeline. Caps the intra/inter-op
 * thread pools to 1: all-MiniLM-L6 is tiny and memory embeds are sporadic, so one
 * thread is plenty — and it stops the multi-thread ORT pool from busy-spinning
 * ~50% of a core while the model sits RESIDENT between embeds. This is the
 * fleet-wide idle-CPU root (task #17): profiled on a live agent server, the
 * default (unbounded) pool kept ~6 extra threads busy-spinning; verified via a
 * thread-count probe that this cap drops the resident pool (18→12 threads) with
 * identical 384-dim output. The existing idle-unload only helps a truly-idle
 * agent; this fixes the resident case (semantic-search queries re-arm the timer).
 */
export const ONNX_SESSION_OPTIONS = { intraOpNumThreads: 1, interOpNumThreads: 1 } as const;

export interface EmbeddingProviderConfig {
  /** Model name for @huggingface/transformers (default: 'Xenova/all-MiniLM-L6-v2') */
  modelName?: string;
  /** Embedding dimension (default: 384 for all-MiniLM-L6-v2) */
  dimensions?: number;
  /** Maximum text length to embed in characters (default: 8192) */
  maxTextLength?: number;
  /**
   * Idle-unload window in ms. After this long with no embed() call, the loaded
   * ONNX pipeline is disposed to free its thread pool, which busy-spins even
   * when idle (measured: ~3.6% of a core on a quiet box, up to ~44% on a
   * contended one — pure waste while an agent isn't doing memory work). The
   * next embed() lazily reloads (~1-3s, verified-identical output). Default
   * 300000 (5 min). Set 0 to disable (keep the model resident forever — the
   * prior behavior).
   */
  idleUnloadMs?: number;
  /**
   * Test/advanced seam: factory that produces the feature-extraction pipeline.
   * Defaults to the real `@huggingface/transformers` import. Tests inject a mock
   * (a callable with a `dispose()`) to exercise the idle-unload lifecycle
   * without loading the 80MB model. Receives the same options the real pipeline
   * would (including `cache_dir` when `cacheDir` is set).
   */
  pipelineFactory?: (modelName: string, options?: Record<string, unknown>) => Promise<any>;
  /**
   * Where the model files are cached (docs/specs/caches-outside-install-folder.md). Production
   * passes `modelCacheDir(stateDir)` = `<stateDir>/state/caches/models`, outside the install
   * folder so an update no longer throws the ~90 MB model away. When set, the library's
   * process-wide `env.cacheDir` is pointed here AND `cache_dir` is passed to the pipeline
   * (transformers 4.x drops the call's `cache_dir` in two lookups). Unset = today's behaviour.
   */
  cacheDir?: string;
  /** Test seam: the instar version the once-per-version heal budget is keyed on. */
  instarVersion?: string;
}

async function pathExists(p: string): Promise<boolean> {
  try { await fsp.access(p); return true; } catch { return false; } // @silent-fallback-ok — an existence probe: absent is the answer
}

export class EmbeddingProvider {
  private pipeline: any = null;
  private loading: Promise<void> | null = null;
  private lastFailure: { error: unknown; retryAt: number } | null = null;
  private readonly modelName: string;
  readonly dimensions: number;
  private readonly maxTextLength: number;
  private readonly idleUnloadMs: number;
  private readonly pipelineFactory?: (modelName: string, options?: Record<string, unknown>) => Promise<any>;
  private readonly cacheDir?: string;
  private readonly instarVersionOverride?: string;
  private vecExtensionLoaded = new WeakSet<object>();

  /** In-flight embed() calls — the idle-unload timer never disposes while > 0. */
  private inFlight = 0;
  /** Rolling idle-unload timer (reset on every embed); unref'd so it can't keep the process alive. */
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(config?: EmbeddingProviderConfig) {
    this.modelName = config?.modelName ?? 'Xenova/all-MiniLM-L6-v2';
    this.dimensions = config?.dimensions ?? 384;
    this.maxTextLength = config?.maxTextLength ?? 8192;
    this.idleUnloadMs = config?.idleUnloadMs ?? 300_000;
    this.pipelineFactory = config?.pipelineFactory;
    this.cacheDir = config?.cacheDir;
    this.instarVersionOverride = config?.instarVersion;
  }

  /** The model cache folder this provider loads from, or undefined for the library default. */
  getCacheDir(): string | undefined {
    return this.cacheDir;
  }

  // ─── Lifecycle ──────────────────────────────────────────────────

  /**
   * Ensure the model is loaded. Safe to call multiple times — only loads once.
   */
  async initialize(): Promise<void> {
    if (this.pipeline) return;
    if (this.loading) return this.loading;
    if (this.lastFailure && performance.now() < this.lastFailure.retryAt) throw this.lastFailure.error;

    const attempt = this.loadModel();
    this.loading = attempt;
    try {
      await attempt;
      this.lastFailure = null;
    } catch (error) {
      // Allow one immediate retry. After repeated failures even frequent searches
      // can start at most one load per minute. Only the initiating caller counts it.
      this.lastFailure = { error, retryAt: this.lastFailure ? performance.now() + 60_000 : 0 };
      throw error;
    } finally {
      if (this.loading === attempt) this.loading = null;
    }
  }

  private async loadModel(): Promise<void> {
    if (!this.cacheDir) {
      await this.loadModelUnlocked();
      return;
    }
    const cacheDir = this.cacheDir;
    await prepareModelCacheDir(cacheDir);
    // One critical section covers the whole attempt (load, heal, retry). The lock is shared by
    // every provider in the process on this folder and is NOT re-entrant: the heal's retry calls
    // loadModelUnlocked directly. Held only around loading and file steps, never around embedding.
    await withCacheLock(cacheDir, async () => {
      await this.recoverInterruptedHealUnlocked(cacheDir);
      try {
        await this.loadModelUnlocked();
      } catch (err) {
        await this.healAndRetryUnlocked(cacheDir, err);
      }
    });
  }

  /** Build the pipeline. Callers that use a cacheDir must hold the model lock. */
  private async loadModelUnlocked(): Promise<void> {
    const options: Record<string, unknown> = {
      dtype: 'fp32',
      session_options: ONNX_SESSION_OPTIONS,
    };
    if (this.cacheDir) {
      options.cache_dir = this.cacheDir;
      const { env } = await import('@huggingface/transformers');
      env.cacheDir = this.cacheDir;
    }
    if (this.pipelineFactory) {
      this.pipeline = await this.pipelineFactory(this.modelName, options);
      return;
    }
    const { pipeline: createPipeline } = await import('@huggingface/transformers');
    this.pipeline = await createPipeline(
      'feature-extraction',
      this.modelName,
      options as Parameters<typeof createPipeline>[2],
    );
  }

  private modelFolder(cacheDir: string): string {
    return path.join(cacheDir, this.modelName);
  }

  /** A crash mid-heal can leave only `<model>.broken`: put it back before loading. */
  private async recoverInterruptedHealUnlocked(cacheDir: string): Promise<void> {
    const folder = this.modelFolder(cacheDir);
    const broken = `${folder}.broken`;
    if (!(await pathExists(broken)) || (await pathExists(folder))) return;
    try {
      await fsp.rename(broken, folder);
    } catch {
      // @silent-fallback-ok — the load below proceeds; a missing folder downloads as today
    }
  }

  /**
   * A broken cached model heals itself without ever losing a good copy: once per instar
   * version, set the folder aside as `<model>.broken`, retry the load once (which downloads);
   * success deletes `.broken`, failure deletes the partial download and renames `.broken` back.
   * Always rethrows on final failure so all waiting callers see the same error.
   */
  private async healAndRetryUnlocked(cacheDir: string, firstErr: unknown): Promise<void> {
    const folder = this.modelFolder(cacheDir);
    const broken = `${folder}.broken`;
    const root = path.dirname(path.resolve(cacheDir));
    const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    const degrade = (reason: string) => reportCacheDegradation({
      feature: 'SemanticMemory.embeddingModel',
      primary: 'load the cached embedding model',
      fallback: 'semantic memory uses text search until the model loads',
      reason,
      impact: 'semantic search falls back to keyword search until the model loads',
    });

    if (!(await pathExists(folder))) {
      degrade(`the embedding model could not be loaded or downloaded: ${firstMsg}`);
      throw firstErr;
    }
    // A `.broken` copy beside a folder that just failed to load means an earlier heal was cut off:
    // either a crash mid-download (the folder is partial, `.broken` is the good original) or a
    // successful heal whose `.broken` cleanup failed. Either way the folder that just failed is the
    // bad one. Remove it, put `.broken` back and try it once (no download, no budget spent); if that
    // loads, we are done. If not, `.broken` is now the folder and the ordinary heal below proceeds,
    // so a leftover `.broken` can never make the set-aside rename fail forever.
    if (await pathExists(broken)) {
      try {
        await SafeFsExecutor.safeRm(folder, { recursive: true, force: true, operation: 'EmbeddingProvider.healRemoveFailedBesideBroken' });
        await fsp.rename(broken, folder);
      } catch (restoreErr) {
        degrade(`the embedding model failed to load (${firstMsg}) and a leftover set-aside copy could not be put back: ${(restoreErr as Error).message}`);
        throw firstErr;
      }
      try {
        await this.loadModelUnlocked();
        return;
      } catch {
        // @silent-fallback-ok — the restored copy is also bad; the once-per-version heal below handles it
      }
    }
    const version = this.instarVersionOverride ?? await currentInstarVersion();
    if (!(await healBudgetUnused(root, 'model', version))) {
      degrade(`the embedding model failed to load and this version already used its one heal: ${firstMsg}`);
      throw firstErr;
    }
    await recordHeal(root, 'model', version);
    try {
      await fsp.rename(folder, broken);
    } catch (renameErr) {
      degrade(`the embedding model failed to load (${firstMsg}) and could not be set aside: ${(renameErr as Error).message}`);
      throw firstErr;
    }
    try {
      await this.loadModelUnlocked();
    } catch (retryErr) {
      try {
        if (await pathExists(folder)) {
          await SafeFsExecutor.safeRm(folder, { recursive: true, force: true, operation: 'EmbeddingProvider.healRemovePartial' });
        }
        await fsp.rename(broken, folder);
      } catch (restoreErr) {
        degrade(`the embedding model heal failed and the original copy could not be restored: ${(restoreErr as Error).message}`);
        throw retryErr;
      }
      const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
      degrade(`the embedding model failed to load (${firstMsg}); a fresh download also failed (${retryMsg}); the original copy was restored`);
      throw retryErr;
    }
    try {
      await SafeFsExecutor.safeRm(broken, { recursive: true, force: true, operation: 'EmbeddingProvider.healRemoveBroken' });
    } catch {
      // @silent-fallback-ok — the healed model is loaded; a leftover .broken is cleared by the next heal's restore-first step
    }
  }

  /**
   * Whether the model is loaded and ready for embedding.
   */
  get isReady(): boolean {
    return this.pipeline !== null;
  }

  /**
   * Arm (or re-arm) the rolling idle-unload timer. Called after every embed so
   * the window restarts on each use — an actively-embedding agent keeps the
   * model resident; one that goes quiet for `idleUnloadMs` unloads it.
   */
  private scheduleIdleUnload(): void {
    if (this.idleUnloadMs <= 0) return; // disabled — keep resident
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      void this.maybeUnload();
    }, this.idleUnloadMs);
    // Never let the idle timer hold the process open on its own.
    this.idleTimer.unref?.();
  }

  /**
   * Dispose the loaded pipeline if it's idle — frees the ONNX thread pool that
   * busy-spins even when no embedding is happening. Guarded on inFlight so a
   * long-running batch that outlasts the window is never disposed mid-flight;
   * its completion re-arms the timer.
   */
  private async maybeUnload(): Promise<void> {
    if (this.inFlight > 0 || !this.pipeline) return;
    const p = this.pipeline;
    this.pipeline = null;
    this.loading = null;
    try {
      await p?.dispose?.();
    } catch {
      // @silent-fallback-ok — dispose is best-effort cleanup; failing to free
      // the session is not fatal (the next embed reloads a fresh pipeline).
    }
  }

  /**
   * Explicitly release the model + cancel the idle timer (shutdown / tests).
   * Idempotent.
   */
  async dispose(): Promise<void> {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.pipeline) {
      const p = this.pipeline;
      this.pipeline = null;
      this.loading = null;
      try {
        await p?.dispose?.();
      } catch { /* @silent-fallback-ok — best-effort cleanup */ }
    }
  }

  // ─── Embedding ──────────────────────────────────────────────────

  /**
   * Generate a normalized embedding for a single text string.
   * Lazy-initializes the model on first call.
   */
  async embed(text: string): Promise<Float32Array> {
    this.inFlight++;
    try {
      await this.initialize();

      const truncated = text.slice(0, this.maxTextLength);
      const output = await this.pipeline(truncated, {
        pooling: 'mean',
        normalize: true,
      });

      // output.data is a Float32Array from the ONNX model
      return new Float32Array(output.data);
    } finally {
      this.inFlight--;
      this.scheduleIdleUnload();
    }
  }

  /**
   * Generate normalized embeddings for multiple texts.
   * More efficient than sequential embed() calls for large batches.
   */
  async embedBatch(texts: string[]): Promise<Float32Array[]> {
    if (texts.length === 0) return [];
    // Single-text delegates to embed(), which owns its own inFlight + idle-timer
    // bookkeeping — don't double-count here.
    if (texts.length === 1) return [await this.embed(texts[0])];

    this.inFlight++;
    try {
      await this.initialize();

      const truncated = texts.map(t => t.slice(0, this.maxTextLength));
      const results: Float32Array[] = [];

      // Process in batches of 32 to avoid memory pressure
      const batchSize = 32;
      for (let i = 0; i < truncated.length; i += batchSize) {
        const batch = truncated.slice(i, i + batchSize);
        for (const text of batch) {
          const output = await this.pipeline(text, {
            pooling: 'mean',
            normalize: true,
          });
          results.push(new Float32Array(output.data));
        }
      }

      return results;
    } finally {
      this.inFlight--;
      this.scheduleIdleUnload();
    }
  }

  // ─── sqlite-vec Extension ───────────────────────────────────────

  /**
   * Load the sqlite-vec extension into a better-sqlite3 database connection.
   * Safe to call multiple times on the same connection — tracks loaded state.
   *
   * @returns true if loaded successfully, false if sqlite-vec unavailable
   */
  loadVecExtension(db: Database): boolean {
    // Use db object identity to track whether extension is already loaded
    if (this.vecExtensionLoaded.has(db as any)) return true;

    // sqlite-vec must be pre-loaded via loadVecExtensionAsync() first
    if (!this._sqliteVecModule) return false;

    try {
      this._sqliteVecModule.load(db);
      this.vecExtensionLoaded.add(db as any);
      return true;
    } catch { // @silent-fallback-ok: graceful degradation to FTS5-only when sqlite-vec fails
      return false;
    }
  }

  private _sqliteVecModule: { load: (db: any) => void } | null = null;

  /**
   * Pre-load the sqlite-vec module. Must be called before loadVecExtension().
   * Safe to call multiple times — only loads once.
   *
   * @returns true if sqlite-vec is available, false if not installed
   */
  async loadVecModule(): Promise<boolean> {
    if (this._sqliteVecModule) return true;

    try {
      const mod = await import('sqlite-vec');
      this._sqliteVecModule = mod;
      return true;
    } catch { // @silent-fallback-ok: sqlite-vec is optional dependency, FTS5-only when not installed
      return false;
    }
  }

  // ─── Utilities ──────────────────────────────────────────────────

  /**
   * Serialize a Float32Array to a Buffer for sqlite-vec storage.
   * sqlite-vec expects embeddings as raw binary blobs.
   */
  static toBuffer(embedding: Float32Array): Buffer {
    return Buffer.from(embedding.buffer, embedding.byteOffset, embedding.byteLength);
  }

  /**
   * Deserialize a Buffer back to a Float32Array.
   */
  static fromBuffer(buffer: Buffer): Float32Array {
    const copy = new ArrayBuffer(buffer.length);
    const view = new Uint8Array(copy);
    view.set(buffer);
    return new Float32Array(copy);
  }

  /**
   * Compute cosine similarity between two embeddings.
   * Assumes both are already L2-normalized (as produced by embed()).
   */
  static cosineSimilarity(a: Float32Array, b: Float32Array): number {
    if (a.length !== b.length) {
      throw new Error(`Dimension mismatch: ${a.length} vs ${b.length}`);
    }
    let dot = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
    }
    return dot;
  }
}
