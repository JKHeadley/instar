/** Prepare the real model once, before workers; never fetch from a suite hook. */
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
import { analyzeVitestArgv } from '../../src/core/testRunnerRunClassifier.js';

/** MODEL_REFUSED of src/localVerify/hostMain.ts, said again: nothing that sets up a test loads the verifier. */
const MODEL_REFUSED = 'Not tested: test model download refused';

export const REAL_MODEL_TESTS = [
  'tests/unit/vector-search.test.ts',
  'tests/unit/real-embedding-offline.test.ts',
  'tests/integration/hybrid-search.test.ts',
  'tests/integration/embedding-cache-dir-real-transformers.test.ts',
  'tests/e2e/hybrid-search-lifecycle.test.ts',
];
export function needsEmbeddingModel(argv: string[]): boolean {
  const analysis = analyzeVitestArgv(argv);
  if (analysis.isList) return false;
  if (analysis.subcommand === 'related' || analysis.unknownFlags.some(flag => /^--(changed|related|shard)(=|$)/.test(flag))) return true;
  if (analysis.positionals.length === 0) return true;
  return analysis.positionals.some(filter => {
    if (/[*?\[\]{}]/.test(filter)) return true; // Conservative for glob selections.
    const normalized = path.isAbsolute(filter) ? path.relative(ROOT, filter) : filter.replace(/^\.\//, '');
    return REAL_MODEL_TESTS.some(file => file.includes(normalized.replaceAll('\\', '/')));
  });
}
/**
 * The note for GitHub when the model's host refused the download to the end: no test began, so the red says
 * nothing about main (src/localVerify/hostMain.ts reads it). Null for every other failure.
 */
export function refusedNote(stderr: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const why = /^Error: (Real embedding model download failed: \S+ HTTP (?:429|5\d\d))$/m.exec(stderr);
  return env.GITHUB_ACTIONS === 'never' && why ? `::error title=${MODEL_REFUSED.replace(':', '%3A')}::${why[1]}\n` : null;
}
export default async function setup(): Promise<void> {
  if (!needsEmbeddingModel(process.argv)) return;
  await new Promise<void>((resolve, reject) => {
    execFile(process.execPath, [fileURLToPath(new URL('./real-embedding-cache.mjs', import.meta.url)), '--prepare'], {
      // Download preparation has a separate finite budget. A failed acquisition
      // fails setup; it cannot turn native semantic assertions into skipped tests.
      timeout: 600_000, killSignal: 'SIGKILL', maxBuffer: 1_000_000,
    }, (err, stdout, stderr) => {
      if (stdout) process.stdout.write(stdout);
      if (stderr) process.stderr.write(stderr);
      const note = err && refusedNote(stderr);
      if (note) process.stdout.write(note);
      if (err) reject(new Error(`Real embedding test-model preparation failed before workers: ${err.message}`));
      else resolve();
    });
  });
}
