import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** A release as a file with a checked proof, or why the file on offer is not valid. */
export type ReleasedPackage = { path: string; sha512: string; dispose: () => void } | { invalid: string };

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'released-package.mjs');

/**
 * Fetches one release with its signed proof (scripts/released-package.mjs), so that it can be installed before npm
 * lists it. null = not there yet, or the check could not run: the registry is used as before. `invalid` = the file is
 * there and its proof does not fit: nothing may be installed.
 */
export async function fetchReleasedPackage(version: string, sourceSha: string, script = SCRIPT): Promise<ReleasedPackage | null> {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-released-'));
  const dispose = () => SafeFsExecutor.safeRmSync(parent, { recursive: true, force: true, operation: 'releasedPackage:cleanup' });
  const { code, stdout, stderr } = await new Promise<{ code: unknown; stdout: string; stderr: string }>((resolve) => {
    execFile(process.execPath, [script, 'fetch', version, sourceSha, path.join(parent, 'package')], { encoding: 'utf8', timeout: 5 * 60_000 },
      (error, out, err) => resolve({ code: error ? error.code : 0, stdout: out, stderr: err }));
  });
  if (code === 0) {
    try {
      // RULE 3: EXEMPT — the one JSON line of our own scripts/released-package.mjs, shipped in the same package; no engine or foreign program. An unreadable line leads to the registry.
      const said = JSON.parse(stdout.trim().split('\n').at(-1) ?? '') as { file: string; sha512: string };
      if (said.file && said.sha512) return { path: said.file, sha512: said.sha512, dispose };
    } catch { /* @silent-fallback-ok: reported below; the registry is used as before */ }
  }
  dispose();
  if (code === 4) return { invalid: /not valid: ([\w-]+)/.exec(stderr)?.[1] ?? 'proof' };
  console.log(`[releasedPackage] v${version}: ${stderr.trim().split('\n').at(-1)?.slice(0, 200) || 'no answer'}; taking the registry`);
  return null;
}
