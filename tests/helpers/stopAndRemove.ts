/**
 * Teardown for a test that starts a real long-running process (an instar server) and removes the
 * temporary folder it worked in.
 *
 * Seen on the Studio (13 Dec 2026, #4680's stacked run; 6 Dec 2026, a main run): every test in
 * tests/e2e/job-launch-lifecycle.test.ts passed, then the file failed in afterAll with
 * `ENOTEMPTY: directory not empty, rmdir .../instar-e2e-job-launch-*`. The removal already retries
 * for about one second (SafeFsExecutor's default), so something was still adding entries after the
 * server was killed. Two causes this closes: the teardown did not wait for the killed server to
 * exit, and a short retry gives up while a late writer is still finishing.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { ChildProcess } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** SIGTERM, wait up to graceMs, then SIGKILL, and in both cases wait for the exit event. */
export async function stopChildAndWait(child: ChildProcess | null | undefined, graceMs = 6_000): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise<boolean>((r) => child.once('exit', () => r(true)));
  child.kill('SIGTERM');
  if (await Promise.race([exited, pause(graceMs).then(() => false)])) return;
  child.kill('SIGKILL');
  await Promise.race([exited, pause(5_000)]);
}

/** Up to 20 entries left under `dir` (two levels), newest first: names the late writer in the warning. */
function leftover(dir: string): string {
  const rows: Array<{ p: string; m: number }> = [];
  const visit = (d: string, depth: number) => {
    let names: string[] = [];
    try { names = fs.readdirSync(d); } catch { return; } // @silent-fallback-ok — diagnostic listing only
    for (const n of names) {
      const p = path.join(d, n);
      try { rows.push({ p: path.relative(dir, p), m: fs.lstatSync(p).mtimeMs }); } catch { continue; } // @silent-fallback-ok — diagnostic listing only
      if (depth < 1) visit(p, depth + 1);
    }
  };
  visit(dir, 0);
  return rows.sort((a, b) => b.m - a.m).slice(0, 20).map((r) => r.p).join(', ') || '(nothing listed)';
}

/**
 * Remove a test's temporary folder once its processes have ended. While a late writer is still adding
 * entries (ENOTEMPTY, EBUSY), retry every 250 ms for up to budgetMs. If the folder is still not empty
 * then, warn with what was left and return: a temporary folder that outlived the test is not a test
 * result, and the verify run removes its own temporary root afterwards. Any other error still throws.
 */
export async function removeTempTree(dir: string, operation: string, budgetMs = 10_000): Promise<void> {
  const deadline = Date.now() + budgetMs;
  for (;;) {
    try {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation });
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOTEMPTY' && code !== 'EBUSY') throw err;
      if (Date.now() >= deadline) {
        console.warn(`[removeTempTree] ${operation}: ${dir} still had entries after ${budgetMs} ms (${code}); newest left: ${leftover(dir)}`);
        return;
      }
      await pause(250);
    }
  }
}
