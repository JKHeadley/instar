/** Same real pinned model, dtype and thread settings as production; no hook downloads. */
import { EmbeddingProvider, ONNX_SESSION_OPTIONS } from '../../src/memory/EmbeddingProvider.js';
import { MODEL, requireEmbeddingCache } from '../setup/real-embedding-cache.mjs';

/**
 * `cacheDir` mirrors production (`modelCacheDir(stateDir)`): the provider records and reports it,
 * while the pipeline below still loads the pinned bytes (no downloads in tests).
 */
export function createRealEmbeddingProvider(opts: { cacheDir?: string } = {}): EmbeddingProvider {
  const cache = requireEmbeddingCache();
  return new EmbeddingProvider({
    modelName: MODEL,
    ...(opts.cacheDir ? { cacheDir: opts.cacheDir, instarVersion: '0.0.0-test' } : {}),
    pipelineFactory: async modelName => {
      const { pipeline, env } = await import('@huggingface/transformers');
      // @huggingface/transformers 4.x makes two lookups that drop the call's cache_dir and
      // local_files_only: get_tokenizer_files(modelId) checks tokenizer_config.json with empty
      // options, and get_model_files -> get_config(modelId) fetches config.json. Both look only
      // in env.cacheDir and env.localModelPath, then go to huggingface.co. So a suite with the model fully local still reached the network on
      // every load, and a network blip failed the whole file ("fetch failed", every test
      // skipped). Point the library's default cache at the pinned model and turn remote
      // models off while the pipeline loads; restore both afterwards.
      const previous = { cacheDir: env.cacheDir, allowRemoteModels: env.allowRemoteModels };
      env.cacheDir = cache;
      env.allowRemoteModels = false;
      try {
        return await pipeline('feature-extraction', modelName, {
          dtype: 'fp32', session_options: ONNX_SESSION_OPTIONS,
          cache_dir: cache, local_files_only: true,
        });
      } finally {
        env.cacheDir = previous.cacheDir;
        env.allowRemoteModels = previous.allowRemoteModels;
      }
    },
  });
}
