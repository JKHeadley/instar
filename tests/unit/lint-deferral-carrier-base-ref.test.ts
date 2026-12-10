// safe-git-allow: the test builds a throwaway git repository in a temporary directory to give the lint a merge base (or none) to scope against.
/**
 * scripts/lint-deferral-carrier-resolvable.mjs --staged --enforce: how the
 * ratchet scopes itself when nothing is staged.
 *
 * - a main ref exists          -> scope is the merge base with it (passes)
 * - no main ref, no override   -> "could not determine scope" and exit 1 (unchanged)
 * - no main ref, override HEAD -> scope is HEAD, nothing in scope (passes)
 * - a main ref and an override -> the main ref wins; the override is ignored
 * - override names a bad ref   -> still "could not determine scope", exit 1
 *   (the override can never turn an undeterminable scope into a pass)
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(ROOT, 'scripts', 'lint-deferral-carrier-resolvable.mjs');

let repo: string;

function git(...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=Lint Test', '-c', 'user.email=lint-test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, stdio: 'ignore' });
}

function initRepo(branch: string): void {
  git('init', '-q', '-b', branch);
  fs.mkdirSync(path.join(repo, 'docs', 'specs'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'specs', 'example.md'), '# Example spec\n\nNo deferrals here.\n');
  git('add', '-A');
  git('commit', '-q', '--no-verify', '-m', 'base');
}

function run(base?: string): { status: number | null; out: string } {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.INSTAR_DEFERRAL_LINT_BASE;
  if (base !== undefined) env.INSTAR_DEFERRAL_LINT_BASE = base;
  const r = spawnSync(process.execPath, [SCRIPT, '--staged', '--enforce'], { cwd: repo, encoding: 'utf-8', env });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

beforeEach(() => { repo = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-deferral-base-')); });
afterEach(() => {
  SafeFsExecutor.safeRmSync(repo, { recursive: true, force: true, operation: 'tests/unit/lint-deferral-carrier-base-ref.test.ts' });
});

describe('lint-deferral-carrier-resolvable base ref', () => {
  it('scopes against main when a main ref exists', () => {
    initRepo('main');
    const r = run();
    expect(r.out).toContain('no specs in scope (merge-base:main)');
    expect(r.status).toBe(0);
  });

  it('refuses when no main ref exists and no base is named (unchanged behavior)', () => {
    initRepo('work');
    const r = run();
    expect(r.out).toContain('could not determine scope (no-merge-base)');
    expect(r.status).toBe(1);
  });

  it('uses INSTAR_DEFERRAL_LINT_BASE when no main ref exists', () => {
    initRepo('work');
    const r = run('HEAD');
    expect(r.out).toContain('no specs in scope (merge-base:HEAD)');
    expect(r.status).toBe(0);
  });

  it('still refuses when INSTAR_DEFERRAL_LINT_BASE names a ref that does not resolve', () => {
    initRepo('work');
    const r = run('no-such-ref');
    expect(r.out).toContain('could not determine scope (no-merge-base)');
    expect(r.status).toBe(1);
  });

  it('ignores INSTAR_DEFERRAL_LINT_BASE when a main ref exists (it can never narrow a real scope)', () => {
    initRepo('main');
    const r = run('HEAD');
    expect(r.out).toContain('no specs in scope (merge-base:main)');
    expect(r.out).not.toContain('merge-base:HEAD');
    expect(r.status).toBe(0);
  });
});
