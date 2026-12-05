/**
 * The pinned embedding model is fully local before any worker starts (real-embedding-model
 * globalSetup), so loading it must not touch the network at all.
 *
 * @huggingface/transformers 4.x makes two lookups that drop the call's cache_dir and
 * local_files_only (get_tokenizer_files -> tokenizer_config.json, get_config -> config.json)
 * and then go to huggingface.co. Every real-model suite therefore reached the network on
 * every load, and a network blip failed the whole file ("fetch failed", all tests skipped).
 * Found replaying #4306 on the Mac Mini, 5 Dec 2026.
 *
 * This file loads the model on its own: the library remembers those lookups for the life of
 * the process, so an earlier load in the same file would hide a regression. Without the fix
 * this test fails whenever the library's default cache (node_modules/@huggingface/transformers/
 * .cache) lacks those two files, as on fresh npm-ci worktrees and CI runners.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { env } from '@huggingface/transformers';
import { createRealEmbeddingProvider } from '../helpers/realEmbeddingProvider.js';

const originalEnvFetch = env.fetch;
afterEach(() => {
  env.fetch = originalEnvFetch;
  vi.unstubAllGlobals();
});

describe('real embedding provider loads offline', () => {
  it('loads the pinned model and embeds without any network request', async () => {
    const fetchSpy = vi.fn(async (input: unknown) => {
      throw new Error(`network access during a local model load: ${String(input)}`);
    });
    // The library keeps its own copy of fetch (env.fetch), so replace both that and the global.
    env.fetch = fetchSpy as unknown as typeof env.fetch;
    vi.stubGlobal('fetch', fetchSpy);
    const provider = createRealEmbeddingProvider();
    try {
      await provider.initialize();
      expect(provider.isReady).toBe(true);
      const vector = await provider.embed('offline load check');
      expect(vector.length).toBe(384);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      await provider.dispose();
    }
  }, 120_000);
});
