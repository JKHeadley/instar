#!/usr/bin/env node
/**
 * post-publish-smoke.mjs — regression gate that a freshly-published instar
 * tarball actually installs + runs.
 *
 * Track A of MULTI-MACHINE-BOOTSTRAP-ROBUSTNESS (re-scoped). The 2026-05-27
 * "empty dist" scare turned out to be self-inflicted (an rsync --delete), NOT a
 * publish bug — the published tarball was complete. So this is NOT fixing an
 * active bug; it's cheap regression insurance: if the publish pipeline EVER
 * ships a tarball missing its compiled output, this catches it within minutes
 * of release instead of when an agent's fresh install fails in the wild.
 *
 * What it does (in CI, right after `npm publish`):
 *   1. `npm install instar@<version>` into a throwaway prefix, tried again until
 *      npm has the version and all its files (bounded).
 *   2. Run the installed `dist/cli.js --version`.
 *   3. Assert it reports <version>. Exit 1 (fail the release workflow) otherwise.
 *
 * Usage:  node scripts/post-publish-smoke.mjs <version>
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** Pure: does the `instar --version` output report the expected version? */
export function versionMatches(cliOutput, expected) {
  // cli prints the bare version (commander default) possibly with surrounding whitespace/newlines.
  return cliOutput.split(/\s+/).map((s) => s.trim()).includes(expected);
}

/**
 * npm lists a new version, and then serves each of its files, some time after it accepted the
 * publish: 12 minutes as a rule, but 54 to 55 minutes for 1.3.2421, 1.3.2473, 1.3.2694 and 1.3.2698.
 * Keep trying with visible progress, so a slow registry does not call a good release broken.
 */
export const READY_DEADLINE_MS = 75 * 60_000;

async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/**
 * npm answers E404 or ETARGET while a version, or one of its files, is still on its way to the
 * registry. A broken connection or a busy registry says nothing about the release either.
 */
export function notThereYet(npmError) {
  return /npm (?:error|ERR!) code (?:E404|ETARGET|E429|E5\d\d|ECONN[A-Z]+|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ERR_SOCKET_TIMEOUT)\b/.test(npmError);
}

/**
 * Try `install` until it works. Only an answer that says nothing about the release is tried again, until the deadline: npm lists a
 * version before every file of it can be downloaded. Any other error ends the wait at once.
 */
export async function installWhenReady(version, deadlineMs, { install, now = Date.now, wait = sleep, log = console.log }) {
  const startedAt = now();
  let nextNoticeAt = startedAt + 60_000;
  for (;;) {
    const error = install();
    if (error === null) return;
    const waited = Math.floor((now() - startedAt) / 60_000);
    if (!notThereYet(error)) throw new Error(`npm install failed: ${error}`);
    if (now() - startedAt >= deadlineMs) throw new Error(`instar@${version} could not be installed from npm within ${waited}m: ${error}`);
    if (now() >= nextNoticeAt) {
      log(`[smoke] instar@${version} is not complete on npm yet (${waited}m elapsed)…`);
      nextNoticeAt = now() + 60_000;
    }
    await wait(20_000);
  }
}

async function main() {
  const version = process.argv[2];
  if (!version) { console.error('Usage: post-publish-smoke.mjs <version>'); process.exit(2); }

  const prefix = mkdtempSync(path.join(tmpdir(), 'instar-smoke-'));
  console.log(`[smoke] clean-installing instar@${version} into ${prefix} without dependency scripts, as soon as npm has it…`);
  await installWhenReady(version, READY_DEADLINE_MS, {
    install() {
      // Match UpdateChecker.applyUpdate(): optional dependency postinstall downloads
      // (notably cloudflared) are unrelated to the package/dist check and can hang.
      const r = spawnSync('npm', ['install', '--ignore-scripts', '--prefer-online', '--prefix', prefix, `instar@${version}`], {
        encoding: 'utf-8', stdio: ['ignore', 'inherit', 'pipe'], timeout: 15 * 60_000,
      });
      return r.status === 0 ? null : `${r.stderr ?? ''}${r.error?.message ?? ''}` || `exit ${r.status ?? r.signal}`;
    },
  });

  const cli = path.join(prefix, 'node_modules', 'instar', 'dist', 'cli.js');
  if (!existsSync(cli)) {
    console.error(`[smoke] FAIL: ${cli} missing — the published tarball shipped without its compiled dist.`);
    process.exit(1);
  }

  const out = execFileSync('node', [cli, '--version'], { encoding: 'utf-8' });
  if (!versionMatches(out, version)) {
    console.error(`[smoke] FAIL: \`instar --version\` reported "${out.trim()}", expected "${version}".`);
    process.exit(1);
  }

  console.log(`[smoke] ✓ instar@${version} clean-installs and runs (--version → ${version}).`);
  process.exit(0);
}

// Only run main() when invoked directly (not when imported by the unit test).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(`[smoke] error: ${err?.message ?? err}`); process.exit(1); });
}
