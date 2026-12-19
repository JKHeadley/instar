/**
 * Guard: every git repo a test creates starts with auto-maintenance off.
 *
 * tests/vitest-setup.ts sets GIT_TEST_MAINT_AUTO_DETACH=false and points
 * GIT_TEMPLATE_DIR at a per-worker folder whose config sets maintenance.auto=false,
 * both AFTER its GIT_* strip (which deleted the switch until 19 Dec 2026). Without it, git runs auto-maintenance in
 * the background after a commit, creating and deleting objects/maintenance.lock
 * while a test may be copying or deleting the repo.
 */

import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function isUnder(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

const OP = 'tests/unit/test-setup-git-template.test.ts';
let repo: string | null = null;

afterEach(() => {
  if (repo) SafeFsExecutor.safeRmSync(repo, { recursive: true, force: true, operation: `${OP}:cleanup` });
  repo = null;
});

describe('per-worker git template for every test repo', () => {
  it('both settings survive the setup\'s GIT_* strip', () => {
    expect(process.env.GIT_TEST_MAINT_AUTO_DETACH).toBe('false');
    expect(process.env.GIT_TEMPLATE_DIR).toBeTruthy();
  });

  it('the setup sets a template folder in the temp dir with maintenance.auto=false', () => {
    const dir = process.env.GIT_TEMPLATE_DIR;
    expect(dir).toBeTruthy();
    expect(path.isAbsolute(dir!)).toBe(true);
    expect(isUnder(dir!, os.tmpdir())).toBe(true);
    expect(fs.readFileSync(path.join(dir!, 'config'), 'utf8')).toBe('[maintenance]\n\tauto = false\n');
    expect(fs.statSync(path.join(dir!, 'hooks')).isDirectory()).toBe(true);
  });

  it('a repo created through SafeGitExecutor reads maintenance.auto=false and keeps hooks and info/exclude', () => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'git-template-guard-'));
    SafeGitExecutor.execSync(['init', '-b', 'main'], { cwd: repo, operation: `${OP}:init` });
    const value = SafeGitExecutor.run(['config', '--get', 'maintenance.auto'], {
      cwd: repo,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      operation: `${OP}:read-config`,
    }).trim();
    expect(value).toBe('false');
    expect(fs.statSync(path.join(repo, '.git', 'hooks')).isDirectory()).toBe(true);
    expect(fs.readFileSync(path.join(repo, '.git', 'info', 'exclude'), 'utf8')).toContain('--exclude-from=.git/info/exclude');
  });
});
