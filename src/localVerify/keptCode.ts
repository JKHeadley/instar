/**
 * Kept code: Node stores the compiled form of the packages a test process loads, so the next run need not compile them again.
 * Every run has a folder of its own, so the store lies beside the runs and each run reaches it through a link inside its
 * `node_modules` (git ignores that folder; the way from the link to a package is the same in every run, which Node needs to find
 * it again). Node itself separates versions and compares each file's content: a changed file is compiled anew. The store never
 * leaves this machine. Any fault here means a run without it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

export const KEPT_CODE_MAX_BYTES = 1024 ** 3;

export function keptCodeEnv(on: boolean, runDir: string, store: string, maxBytes = KEPT_CODE_MAX_BYTES): NodeJS.ProcessEnv {
  if (!on) return {};
  try {
    const size = fs.existsSync(store) ? (fs.readdirSync(store, { recursive: true }) as string[]).reduce((n, f) => n + (fs.lstatSync(path.join(store, f)).size), 0) : 0;
    if (size > maxBytes) SafeFsExecutor.safeRmSync(store, { recursive: true, force: true, operation: 'localVerify/keptCode: store over its size' });
    fs.mkdirSync(store, { recursive: true });
    const link = path.join(fs.realpathSync(runDir), 'node_modules', '.kept-code');
    if (!fs.existsSync(link)) fs.symlinkSync(store, link);
    return { NODE_COMPILE_CACHE: link, NODE_COMPILE_CACHE_PORTABLE: '1' };
  } catch { return {}; } // @silent-fallback-ok: without the store the run only compiles again, as before
}
