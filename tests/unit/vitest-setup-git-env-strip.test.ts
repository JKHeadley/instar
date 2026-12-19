/**
 * Regression test: vitest-setup.ts strips the GIT_DIR family from
 * process.env before any test loads.
 *
 * Context: when git invokes a hook (e.g. .husky/pre-push runs the test
 * suite), it sets GIT_DIR / GIT_WORK_TREE / GIT_INDEX_FILE /
 * GIT_OBJECT_DIRECTORY / GIT_COMMON_DIR in the child env. Those vars
 * override cwd-based git repo resolution, so any test that spawns
 * `git init` / `git commit` in a tmpdir ends up committing into the
 * real parent repo on whichever branch is checked out.
 *
 * That's how the "# Test Project" README clobber landed on main
 * (PRs #130 and #277). The vitest-setup.ts strip is the structural
 * fix. This test pins it so it can't silently drift.
 */
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { GIT_ENV_OVERRIDE_KEYS, sanitizedGitEnv } from '../helpers/git-test-env.js';

describe('vitest-setup git env strip', () => {
  it('GIT_DIR family is absent from process.env at test time', () => {
    for (const key of GIT_ENV_OVERRIDE_KEYS) {
      expect(process.env[key], `${key} should be stripped by vitest-setup`).toBeUndefined();
    }
  });

  // Discriminating when the parent exports any other GIT_* name (a git hook
  // exports GIT_PREFIX and friends): only names vitest-setup sets itself may
  // be present, the test identity and the two maintenance settings.
  it('no inherited GIT_* variable survives, only the names vitest-setup sets itself', () => {
    const identity = new Set(['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL']);
    // Reason: vitest-setup sets these two after its strip, on purpose, so every test
    // git repo starts with automatic maintenance off (guard:
    // tests/unit/test-setup-git-template.test.ts). Each is pinned to the exact value
    // the setup writes below, so an inherited value under either name still fails.
    const setupOwned = new Set(['GIT_TEST_MAINT_AUTO_DETACH', 'GIT_TEMPLATE_DIR']);
    const left = Object.keys(process.env).filter((k) => k.startsWith('GIT_') && !identity.has(k) && !setupOwned.has(k));
    expect(left).toEqual([]);
    expect(process.env.GIT_TEST_MAINT_AUTO_DETACH).toBe('false');
    const templateDir = process.env.GIT_TEMPLATE_DIR ?? '';
    expect(path.dirname(templateDir)).toBe(os.tmpdir());
    expect(path.basename(templateDir)).toMatch(/^instar-vitest-git-template-[A-Za-z0-9]{6}$/);
    // Exactly this worker's own folder, recorded by vitest-setup when it made it.
    expect(templateDir).toBe((globalThis as { __instarVitestGitTemplateDir?: string }).__instarVitestGitTemplateDir);
  });

  it('sanitizedGitEnv() drops the override keys from a polluted base', () => {
    const polluted = {
      ...process.env,
      GIT_DIR: '/fake/.git',
      GIT_WORK_TREE: '/fake',
      GIT_INDEX_FILE: '/fake/.git/index',
      GIT_OBJECT_DIRECTORY: '/fake/.git/objects',
      GIT_COMMON_DIR: '/fake/.git',
    } satisfies NodeJS.ProcessEnv;
    const clean = sanitizedGitEnv(polluted);
    for (const key of GIT_ENV_OVERRIDE_KEYS) {
      expect(clean[key], `${key} should be removed by sanitizedGitEnv`).toBeUndefined();
    }
    // Other keys pass through unchanged.
    expect(clean.PATH).toBe(polluted.PATH);
  });
});
