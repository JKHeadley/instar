// safe-git-allow: teardown removes only the private mkdtemp fixture created by this test.
// Deterministic: git and npx are fake shell scripts on PATH. No push, no real Vitest run.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDiscoveryReporter, DISCOVERY_OUTCOMES } from '../../../scripts/lib/pre-push-scope.mjs';

const LINE = /^PRE_PUSH_SMOKE_DISCOVERY mode=(\S+) outcome=(\S+) elapsed_ms=(\d+) changed=(\S+) files=(\S+) cases=(\S+)$/;

function fakeClock(...readings: number[]) {
  let i = 0;
  return () => readings[Math.min(i++, readings.length - 1)];
}

describe('createDiscoveryReporter', () => {
  it('reports elapsed time from the injected monotonic clock with mode, outcome and counts', () => {
    const lines: string[] = [];
    const reporter = createDiscoveryReporter({ now: fakeClock(1000, 1234.6), log: l => lines.push(l) });
    reporter.setMode('related');
    expect(reporter.report('selected', { changed: 3, files: 2, cases: 17 })).toBe(true);
    expect(lines).toEqual(['PRE_PUSH_SMOKE_DISCOVERY mode=related outcome=selected elapsed_ms=235 changed=3 files=2 cases=17']);
  });

  it('reports at most once; later outcomes are ignored', () => {
    const lines: string[] = [];
    const reporter = createDiscoveryReporter({ now: fakeClock(0, 5, 9), log: l => lines.push(l) });
    expect(reporter.report('broad-skip', { changed: 40 })).toBe(true);
    expect(reporter.reported).toBe(true);
    expect(reporter.report('selected', { changed: 1, files: 1, cases: 1 })).toBe(false);
    expect(reporter.report('discovery-failed')).toBe(false);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('outcome=broad-skip');
  });

  it('prints unknown counts as unavailable and real zeros as zero', () => {
    const lines: string[] = [];
    const reporter = createDiscoveryReporter({ now: fakeClock(0, 0), log: l => lines.push(l) });
    reporter.report('zero-tests', { changed: 0, files: 0, cases: undefined });
    expect(lines[0]).toMatch(/changed=0 files=0 cases=unavailable$/);

    const failed: string[] = [];
    createDiscoveryReporter({ now: fakeClock(0, 0), log: l => failed.push(l) }).report('discovery-failed');
    expect(failed[0]).toMatch(/mode=undetermined outcome=discovery-failed elapsed_ms=0 changed=unavailable files=unavailable cases=unavailable$/);
  });

  it('never prints values outside the fixed vocabulary', () => {
    const lines: string[] = [];
    const reporter = createDiscoveryReporter({ now: fakeClock(10, 4), log: l => lines.push(l) });
    reporter.setMode('/secret/path.ts');
    reporter.report('Error: ENOENT /home/x', { changed: -1, files: 1.5, cases: Number.NaN });
    const match = LINE.exec(lines[0]);
    expect(match).not.toBeNull();
    expect(match!.slice(1)).toEqual(['undetermined', 'discovery-failed', '0', 'unavailable', 'unavailable', 'unavailable']);
    expect(DISCOVERY_OUTCOMES).toEqual(['no-changes', 'broad-skip', 'zero-tests', 'discovery-failed', 'selected']);
  });
});

describe('pre-push-smoke discovery line (fake git and npx)', () => {
  let root: string;
  let cwd: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-push-discovery-'));
    cwd = path.join(root, 'checkout');
    fs.mkdirSync(cwd);
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  function fakeGit(lines: string[]) {
    fs.writeFileSync(path.join(root, 'git'), `#!/bin/sh
case "$1" in
  branch) echo fixture ;;
  rev-parse) echo origin/main ;;
  diff)
    [ "$*" = 'diff --no-renames --name-only -z origin/main...HEAD' ] || exit 1
    printf '%s\\000' ${lines.map(l => `'${l}'`).join(' ')} ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  }
  function fakeNpx(body: string) {
    fs.writeFileSync(path.join(root, 'npx'), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  }
  function runSmoke(env: Record<string, string> = {}) {
    return spawnSync(process.execPath, [path.resolve('scripts/pre-push-smoke.mjs')], {
      cwd, encoding: 'utf8', env: { ...process.env, ...env, PATH: root + path.delimiter + process.env.PATH },
    });
  }
  function discoveryLines(stdout: string) {
    return stdout.split('\n').filter(l => l.startsWith('PRE_PUSH_SMOKE_DISCOVERY'));
  }

  it('reports a related discovery failure once and keeps the exit code and verify message', () => {
    fakeGit(['fixture.ts']);
    fakeNpx('kill -TERM $$');
    const result = runSmoke();
    expect(result.status).toBe(75);
    expect(result.stderr).toContain('PRE_PUSH_SMOKE_RESULT=VERIFY');
    const lines = discoveryLines(result.stdout);
    expect(lines).toHaveLength(1);
    expect(LINE.exec(lines[0])!.slice(1)).toEqual(['related', 'discovery-failed', expect.any(String), '1', 'unavailable', 'unavailable']);
    expect(lines[0]).not.toContain('fixture');
  });

  it('reports a broad skip before any listing', () => {
    fakeGit(['src/a.ts', 'src/b.ts']);
    fakeNpx('echo NPX_CALLED; exit 99');
    const result = runSmoke({ INSTAR_PRE_PUSH_SMOKE_MAX_CHANGED_FILES: '1' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Local smoke too broad');
    expect(result.stdout).not.toContain('NPX_CALLED');
    const lines = discoveryLines(result.stdout);
    expect(lines).toHaveLength(1);
    expect(LINE.exec(lines[0])!.slice(1)).toEqual(['undetermined', 'broad-skip', expect.any(String), '2', 'unavailable', 'unavailable']);
  });

  it('reports zero tests for a direct change with no test files', () => {
    fakeGit(['README.md']);
    fakeNpx('echo NPX_CALLED; exit 99');
    const result = runSmoke();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('zero test files selected');
    const lines = discoveryLines(result.stdout);
    expect(lines).toHaveLength(1);
    expect(LINE.exec(lines[0])!.slice(1)).toEqual(['direct', 'zero-tests', expect.any(String), '1', '0', '0']);
  });

  it('reports a successful selection once, before the tests start', () => {
    const testFile = 'tests/unit/a.test.ts';
    fakeGit([testFile]);
    fs.mkdirSync(path.join(cwd, 'tests/unit'), { recursive: true });
    fs.writeFileSync(path.join(cwd, testFile), '');
    const abs = path.join(fs.realpathSync(cwd), testFile);
    const listJson = JSON.stringify([{ file: abs, name: 'one' }, { file: abs, name: 'two' }]);
    fakeNpx([
      'if [ "$2" = list ]; then',
      '  for a in "$@"; do case "$a" in --json=*) printf \'%s\' \'' + listJson + '\' > "${a#--json=}";; esac; done',
      '  exit 0',
      'fi',
      'echo TESTS_STARTED',
      'exit 0',
    ].join('\n'));
    const result = runSmoke();
    expect(result.status).toBe(0);
    const lines = discoveryLines(result.stdout);
    expect(lines).toHaveLength(1);
    expect(LINE.exec(lines[0])!.slice(1)).toEqual(['direct', 'selected', expect.any(String), '1', '1', '2']);
    expect(lines[0]).not.toContain('a.test.ts');
    expect(result.stdout.indexOf('PRE_PUSH_SMOKE_DISCOVERY')).toBeLessThan(result.stdout.indexOf('TESTS_STARTED'));
  });
});
