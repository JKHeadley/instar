/**
 * The REAL @huggingface/transformers honours EmbeddingProvider's cacheDir
 * (docs/specs/caches-outside-install-folder.md §2, Tests).
 *
 * Production passes `cacheDir = <stateDir>/state/caches/models`. The provider sets the
 * library's process-wide `env.cacheDir` AND passes `cache_dir`, because transformers 4.x drops
 * the call's `cache_dir` in two lookups (get_tokenizer_files, get_config). This loads the pinned
 * model from a temp state cache with remote models off and checks that the library's own
 * package folder is not written to.
 *
 * Uses the pinned real model prepared before workers (tests/setup/real-embedding-model.globalSetup.ts
 * lists this file in REAL_MODEL_TESTS); like every real-model suite it fails rather than skips
 * when that preparation did not happen.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { env } from '@huggingface/transformers';
import { EmbeddingProvider } from '../../src/memory/EmbeddingProvider.js';
import { modelCacheDir } from '../../src/core/externalCaches.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MODEL, MODEL_ASSETS, requireEmbeddingCache } from '../setup/real-embedding-cache.mjs';

const dirs: string[] = [];
const saved = { cacheDir: env.cacheDir, allowRemoteModels: env.allowRemoteModels, fetch: env.fetch };
afterEach(() => {
  env.cacheDir = saved.cacheDir;
  env.allowRemoteModels = saved.allowRemoteModels;
  env.fetch = saved.fetch;
  vi.unstubAllGlobals();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/embedding-cache-dir-real-transformers.test.ts' });
});

/** The installed package folder (walk up from its resolved entry to the folder holding its package.json). */
function transformersPackageDir(): string {
  const require = createRequire(import.meta.url);
  let dir = path.dirname(require.resolve('@huggingface/transformers'));
  for (let i = 0; i < 6; i++) {
    const pkg = path.join(dir, 'package.json');
    if (fs.existsSync(pkg) && JSON.parse(fs.readFileSync(pkg, 'utf-8')).name === '@huggingface/transformers') return dir;
    dir = path.dirname(dir);
  }
  throw new Error('could not locate the @huggingface/transformers package folder');
}

/** Paths, sizes and mtimes of every entry (cheap: the package is large, and any write changes these). */
function treeDigest(dir: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (d: string) => {
    for (const name of fs.readdirSync(d).sort()) {
      const full = path.join(d, name);
      const st = fs.lstatSync(full);
      hash.update(`${path.relative(dir, full)}:${st.size}:${st.mtimeMs}\n`);
      if (st.isDirectory() && !st.isSymbolicLink()) walk(full);
    }
  };
  walk(dir);
  return hash.digest('hex');
}

describe('real transformers + cacheDir', () => {
  it('loads from the state cache with remote models off, leaving the package folder untouched', async () => {
    expect(String(env.version)).toMatch(/^4\./);
    const pinned = requireEmbeddingCache();
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'emb-real-state-'));
    dirs.push(stateDir);
    const cacheDir = modelCacheDir(stateDir);
    // Seed the state cache with the pinned bytes (what a first-boot download leaves there).
    for (const name of Object.keys(MODEL_ASSETS)) {
      const target = path.join(cacheDir, MODEL, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(pinned, MODEL, name), target);
    }

    const pkgDir = transformersPackageDir();
    const before = treeDigest(pkgDir);
    const fetchSpy = vi.fn(async (input: unknown) => { throw new Error(`network access during a local model load: ${String(input)}`); });
    env.fetch = fetchSpy as unknown as typeof env.fetch;
    vi.stubGlobal('fetch', fetchSpy);
    env.allowRemoteModels = false;

    const provider = new EmbeddingProvider({ modelName: MODEL, cacheDir, instarVersion: '0.0.0-test', idleUnloadMs: 0 });
    try {
      await provider.initialize();
      expect(provider.isReady).toBe(true);
      expect(env.cacheDir).toBe(cacheDir);
      const vector = await provider.embed('cache folder check');
      expect(vector.length).toBe(384);
    } finally {
      await provider.dispose();
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    for (const name of ['config.json', 'tokenizer_config.json', 'onnx/model.onnx']) {
      expect(fs.existsSync(path.join(cacheDir, MODEL, name)), name).toBe(true);
    }
    expect(treeDigest(pkgDir)).toBe(before);
  }, 120_000);
});
