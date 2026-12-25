// safe-git-allow: teardown removes only the private mkdtemp fixture created by this test.
// The real .husky/pre-push under sh, with fake node, npm, npx and git on PATH. No push, no real Vitest run.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeStandInScript } from '../../helpers/standInScript.js';

const HOOK = path.resolve('.husky/pre-push');
const SMOKE = path.resolve('scripts/pre-push-smoke.mjs');

describe('what the push check says when it stops a push', () => {
  let root: string;
  let cwd: string;
  const fake = (name: string, body: string) => writeStandInScript(path.join(root, name), `#!/bin/sh\n${body}\n`);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-push-not-verified-'));
    cwd = path.join(root, 'checkout');
    fs.mkdirSync(path.join(cwd, '.husky'), { recursive: true });
    fs.writeFileSync(path.join(cwd, '.husky/instar-runtime.sh'), ':\n');
    fake('node', 'exit 0'); // every other gate of the hook passes
    fake('git', `case "$1" in\n  diff) printf '%s\\000' 'fixture.ts' ;;\n  fetch) ;;\n  *) echo fake-ref ;;\nesac`);
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  function push(extra: Record<string, string> = {}) {
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: root + path.delimiter + process.env.PATH };
    for (const key of Object.keys(env)) if (key.startsWith('INSTAR_PRE_PUSH_')) delete env[key];
    return spawnSync('sh', [HOOK, 'origin', 'fixture'], { cwd, encoding: 'utf8', env: { ...env, ...extra } });
  }

  it('says that nothing was verified, not that tests failed, when the listing was cut off', () => {
    fake('npm', `exec "${process.execPath}" "${SMOKE}"`);
    fake('npx', 'kill -TERM $$'); // what the listing time limit does
    const result = push();
    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain('tests_run=0');
    expect(result.stdout).toContain('NOT VERIFIED');
    expect(result.stdout).toContain('0 tests ran, so none failed');
    expect(result.stdout).not.toContain('Tests failed');
    expect(result.stdout).not.toContain('retrying');
  });

  it.each([1, 3])('still says that tests failed when the smoke runner exits %i', (code) => {
    fake('npm', `exit ${code}`);
    const result = push();
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Tests failed after smoke runner retry');
    expect(result.stdout).not.toContain('NOT VERIFIED');
  });

  it('lets a passing push through', () => {
    fake('npm', 'exit 0');
    expect(push().status).toBe(0);
  });

  it('the full suite keeps its one repeat and its own message, whatever it exits with', () => {
    fake('npm', 'echo ran; exit 75');
    const result = push({ INSTAR_PRE_PUSH_FULL: '1' });
    expect(result.status).toBe(1);
    expect(result.stdout.match(/^ran$/gm)).toHaveLength(2);
    expect(result.stdout.match(/retrying once/g)).toHaveLength(1);
    expect(result.stdout).toContain('Tests failed on both attempts');
  });
});
