import { describe, it, expect } from 'vitest';
import { planCommandCheck, buildCheckEnv, classifyFailure, readTestCount, pathProblem } from '../../src/core/MomentumCommandPolicy.js';

const DIR = '/work/project';
const plan = (...argv: string[]) => planCommandCheck({ argv }, DIR);

describe('planCommandCheck — an allowlist of exact shapes', () => {
  it('accepts a focused vitest run, appends a JSON reporter, and marks it heavy', () => {
    expect(plan('npx', 'vitest', 'run', 'tests/unit/a.test.ts')).toMatchObject({ ok: true, tool: 'vitest', args: ['run', 'tests/unit/a.test.ts', '--reporter=json'], testFiles: ['tests/unit/a.test.ts'], heavy: true, lane: 'targeted', requiresTestCount: true });
    expect(plan('vitest', 'run', 'a.test.ts', '-t', 'my case')).toMatchObject({ ok: true, args: ['run', 'a.test.ts', '-t', 'my case', '--reporter=json'] });
    expect(plan('npx', 'jest', 'src/a.spec.ts')).toMatchObject({ ok: true, tool: 'jest', args: ['src/a.spec.ts', '--json'] });
  });
  it('accepts tsc --noEmit and eslint on paths', () => {
    expect(plan('npx', 'tsc', '--noEmit', '-p', '.')).toMatchObject({ ok: true, tool: 'tsc', requiresTestCount: false });
    expect(plan('npx', 'eslint', 'src', '--max-warnings=0')).toMatchObject({ ok: true, tool: 'eslint' });
  });
  it('refuses everything else, including the bypasses a denylist missed', () => {
    for (const argv of [
      ['git', '-C', '.', 'push', '--force', 'origin', 'main'], ['git', '-c', 'alias.z=!touch pwned', 'z'], ['git', 'checkout', '.'],
      ['gh', 'auth', 'token'], ['security', 'find-generic-password', '-w'], ['env', 'rm', '-rf', 'src'], ['find', '.', '-delete'],
      ['node', 'scripts/x.mjs'], ['make', 'all'], ['bash', '-c', 'x'], ['rm', '-rf', 'x'], ['npm', 'test'], ['pnpm', 'exec', 'vitest', 'run', 'a.test.ts'], ['yarn', 'jest'],
    ]) expect(planCommandCheck({ argv }, DIR).ok, argv.join(' ')).toBe(false);
  });
  it('refuses npx flags (no network fetch) and npx paths', () => {
    expect(plan('npx', '--package=evil', 'vitest', 'run', 'a.test.ts')).toEqual({ ok: false, reason: 'npx-flags-refused' });
    expect(plan('npx', '-y', 'vitest', 'run', 'a.test.ts')).toEqual({ ok: false, reason: 'npx-flags-refused' });
    expect(plan('npx', './anything/vitest', 'run', 'a.test.ts')).toMatchObject({ ok: false });
  });
  it('refuses flags outside each tool’s short list, including pass-with-no-tests and config overrides', () => {
    for (const f of ['--passWithNoTests', '--config=x.ts', '-c', '--root=/', '--dir=..', '--project=x', '--watch', '--fix', '--outDir=src']) {
      expect(plan('npx', 'vitest', 'run', 'a.test.ts', f).ok, f).toBe(false);
    }
    expect(plan('npx', 'eslint', 'src', '--fix')).toMatchObject({ ok: false });
    expect(plan('npx', 'tsc', '--noEmit', '--outDir', 'src')).toMatchObject({ ok: false });
    expect(plan('npx', 'tsc', '-p', '.')).toEqual({ ok: false, reason: 'tsc-needs-noEmit' });
  });
  it('refuses an empty test list and non-test files', () => {
    expect(plan('npx', 'vitest', 'run')).toEqual({ ok: false, reason: 'empty-test-file-list' });
    expect(plan('npx', 'vitest', 'run', '-t', 'x')).toEqual({ ok: false, reason: 'empty-test-file-list' });
    expect(plan('npx', 'vitest', 'run', 'src/a.ts')).toEqual({ ok: false, reason: 'not-a-test-file' });
    expect(plan('npx', 'vitest', 'tests/a.test.ts')).toEqual({ ok: false, reason: 'vitest-needs-run' });
  });
  it('refuses paths outside the tree, globs and the agent’s secret and config files', () => {
    expect(plan('npx', 'vitest', 'run', '../x/a.test.ts')).toEqual({ ok: false, reason: 'path-outside-project' });
    expect(plan('npx', 'vitest', 'run', '/etc/a.test.ts')).toEqual({ ok: false, reason: 'path-outside-project' });
    expect(plan('npx', 'vitest', 'run', 'tests/*.test.ts')).toEqual({ ok: false, reason: 'glob-or-shell-character' });
    expect(plan('npx', 'eslint', '.instar/config.json')).toEqual({ ok: false, reason: 'secret-path-refused' });
    expect(plan('npx', 'eslint', 'src/../.env.local')).toEqual({ ok: false, reason: 'secret-path-refused' });
    expect(pathProblem('src/a.ts')).toBeNull();
  });
  it('refuses a malformed spec or an unknown project dir', () => {
    expect(planCommandCheck('npm test', DIR)).toEqual({ ok: false, reason: 'command-not-an-argv-array' });
    expect(planCommandCheck({ argv: [] }, DIR)).toEqual({ ok: false, reason: 'command-not-an-argv-array' });
    expect(planCommandCheck({ argv: ['npx', 'tsc', '--noEmit'] }, 'relative/dir')).toEqual({ ok: false, reason: 'project-dir-unknown' });
  });
});

describe('buildCheckEnv', () => {
  it('passes only allowlisted names plus a minimal base, never secret-like or loader names', () => {
    const env = buildCheckEnv(['NODE_ENV', 'GITHUB_TOKEN', 'INSTAR_X', 'NODE_OPTIONS', 'DYLD_INSERT_LIBRARIES', 'bad name'], { PATH: '/bin', HOME: '/h', NODE_ENV: 'test', GITHUB_TOKEN: 'x', INSTAR_X: 'y', NODE_OPTIONS: '--require x', DYLD_INSERT_LIBRARIES: 'z' });
    expect(env).toEqual({ PATH: '/bin', HOME: '/h', NODE_ENV: 'test', CI: '1' });
  });
});

describe('test counts and failure classes', () => {
  it('reads the JSON reporter’s counts', () => {
    expect(readTestCount('{"numTotalTests":3,"numFailedTests":0}')).toEqual({ total: 3, failed: 0 });
    expect(readTestCount('no report')).toBeNull();
  });
  it('a credential failure is couldn’t-check only with a known tool auth line and no test report', () => {
    expect(classifyFailure(1, 'AssertionError: expected 401 to be 200', null)).toBe('failed');
    expect(classifyFailure(1, 'fatal: Authentication failed for x', null)).toBe('couldnt-check:environment');
    expect(classifyFailure(1, 'fatal: Authentication failed for x', { total: 2, failed: 1 })).toBe('failed');
    expect(classifyFailure(null, '', null)).toBe('couldnt-check:timeout');
  });
});
