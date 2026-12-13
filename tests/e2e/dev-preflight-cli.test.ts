// safe-git-allow: read-only `git merge-base` probe to learn whether this checkout has a main ref.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** True when `git merge-base HEAD <ref>` resolves in `cwd`. */
function hasMergeBase(cwd: string, ref: string): boolean {
  try {
    execFileSync('git', ['merge-base', 'HEAD', ref], { cwd, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

describe('dev preflight CLI', () => {
  it('runs from dist/cli.js and exits clean on the current tree', { timeout: 180000 }, () => {
    const cli = path.join(process.cwd(), 'dist', 'cli.js');
    if (!fs.existsSync(cli)) {
      return;
    }

    // A full repository run deliberately exercises self-disable fixtures.
    // Give this nested preflight its own empty host-test ledger so those
    // fixture events cannot masquerade as a real host-wide disable pattern.
    const ledgerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-preflight-ledger-'));

    // A sandbox checkout (a test-machine screen copy) can have neither
    // origin/main nor main. lint-deferral-carrier-resolvable then cannot scope
    // its ratchet and refuses under --enforce, which failed this test on every
    // such machine regardless of the change. Only in that case, name HEAD as
    // the base: the ratchet then reports "no specs in scope (merge-base:HEAD)"
    // and every other check still runs on its merits. With a main ref present
    // nothing is set and the lint uses it as before.
    const noMainRef = !hasMergeBase(process.cwd(), 'origin/main') && !hasMergeBase(process.cwd(), 'main');

    let output: string;
    try {
      output = execFileSync(process.execPath, [cli, 'dev:preflight'], {
        cwd: process.cwd(),
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 180000,
        maxBuffer: 20 * 1024 * 1024,
        env: {
          ...process.env,
          INSTAR_HOST_TEST_BASE_DIR: ledgerDir,
          ...(noMainRef ? { INSTAR_DEFERRAL_LINT_BASE: 'HEAD' } : {}),
        },
      });
    } finally {
      SafeFsExecutor.safeRmSync(ledgerDir, {
        recursive: true,
        force: true,
        operation: 'tests/e2e/dev-preflight-cli.test.ts:cleanup',
      });
    }

    expect(output).toContain('Instar dev preflight');
    expect(output).toContain('Preflight complete: no blocking failures.');
  });
});
