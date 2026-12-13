/**
 * scripts/landing-preflight.mjs: the decisions the preflight makes itself (not the
 * judges it borrows from the landing tool and the verifier, which have their own tests).
 * A preflight that says "nothing would refuse" when a check refused, crashed or never ran
 * sends a change into a full run it cannot land from; a secret scan read as clean when it
 * did not finish lets a credential be published.
 */

import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { runChecks, report, judgeGitleaks, closestTraceFirst, mergeableRow, floorReadAnotherHome } from '../../scripts/landing-preflight.mjs';

const SCRIPT = fileURLToPath(new URL('../../scripts/landing-preflight.mjs', import.meta.url));
const HEAD = 'a'.repeat(40);

type Row = { id: string; status: string; detail: string; fix?: string };
const print = (rows: Row[]) => {
  const lines: string[] = [];
  const code = report(rows, { title: 'PR #1', head: HEAD, log: (l: string) => lines.push(l) });
  const last = lines[lines.length - 1];
  return { code, lines, result: JSON.parse(last.slice(last.indexOf('{'))) };
};
const okRow = (id: string): Row => ({ id, status: 'OK', detail: 'passes' });

describe('runChecks: every check runs', () => {
  it('runs the checks after a refusal and after a check that throws', async () => {
    const ran: string[] = [];
    const rows = await runChecks([
      ['one', () => { ran.push('one'); return { status: 'REFUSAL', detail: 'no', fix: 'do this' }; }],
      ['two', () => { ran.push('two'); throw new Error('the read failed'); }],
      ['three', async () => { ran.push('three'); return { status: 'OK', detail: 'passes' }; }],
    ]);
    expect(ran).toEqual(['one', 'two', 'three']);
    expect(rows.map((r: Row) => [r.id, r.status])).toEqual([['one', 'REFUSAL'], ['two', 'COULD NOT RUN'], ['three', 'OK']]);
    expect(rows[1].detail).toContain('the read failed');
  });

  it('keeps one row per result when a check returns several, each under its own name', async () => {
    const rows = await runChecks([['description', () => [{ id: 'eli16', status: 'OK', detail: 'passes' }, { id: 'release-fragment', status: 'REFUSAL', detail: 'missing' }]]]);
    expect(rows.map((r: Row) => [r.id, r.status])).toEqual([['eli16', 'OK'], ['release-fragment', 'REFUSAL']]);
  });
});

describe('report: the exit code and what is printed', () => {
  it('a clean change exits 0, and a warning does not change that', () => {
    const clean = print([okRow('one'), { id: 'two', status: 'NOT APPLICABLE', detail: 'no PR yet' }]);
    expect(clean.code).toBe(0);
    expect(clean.result).toMatchObject({ ok: true, refusals: 0, couldNotRun: 0, head: HEAD });
    const warned = print([okRow('one'), { id: 'two', status: 'WARNING', detail: 'main is red' }]);
    expect(warned.code).toBe(0);
    expect(warned.result).toMatchObject({ ok: true, warnings: 1 });
  });

  it('a refusal exits 1 and every refusal is printed with its fix, not only the first', () => {
    const r = print([
      { id: 'one', status: 'REFUSAL', detail: 'first reason', fix: 'first fix' },
      okRow('two'),
      { id: 'three', status: 'REFUSAL', detail: 'second reason', fix: 'second fix' },
    ]);
    expect(r.code).toBe(1);
    const text = r.lines.join('\n');
    for (const want of ['first reason', 'first fix', 'second reason', 'second fix']) expect(text).toContain(want);
    expect(r.result).toMatchObject({ ok: false, refusals: 2 });
    expect(text).not.toContain('nothing here would refuse');
  });

  it('a check that could not run exits 1 and is never printed as a pass', async () => {
    const rows = await runChecks([['one', () => { throw new Error('gh could not start'); }], ['two', () => okRow('two')]]);
    const r = print(rows);
    expect(r.code).toBe(1);
    expect(r.result).toMatchObject({ ok: false, refusals: 0, couldNotRun: 1 });
    const line = r.lines.find((l) => l.includes(' one: '))!;
    expect(line).toContain('COULD NOT RUN');
    expect(line).not.toMatch(/^\s*OK\b/);
    expect(r.lines.join('\n')).not.toContain('nothing here would refuse');
  });
});

describe('judgeGitleaks: a scan that did not finish is never clean', () => {
  it('reads the finding exit code as found and a quiet exit 0 as clean', () => {
    expect(judgeGitleaks({ status: 42, stdout: '', stderr: '9:00PM WRN leaks found: 1' })).toBe('found');
    expect(judgeGitleaks({ status: 0, stdout: '', stderr: '9:00PM INF no leaks found' })).toBe('clean');
  });

  it.each([
    ['exit 0 with an ERR line (a commit range git could not read)', { status: 0, stderr: '9:00PM ERR [git] fatal: Invalid revision range\n9:00PM INF no leaks found' }],
    ['exit 1 (a crash)', { status: 1, stderr: '9:00PM FTL unable to load gitleaks config' }],
    ['a process that never started', { status: null, error: new Error('spawn gitleaks ENOENT') }],
  ])('%s is neither clean nor found', (_n, r) => {
    const v = judgeGitleaks(r);
    expect(v).not.toBe('clean');
    expect(v).not.toBe('found');
    expect(v).toContain('did not finish');
  });
});

describe('floorReadAnotherHome: --agent-home never borrows another home\'s floor', () => {
  it('a landing tool that does not say which home it read, from another folder, is a reason not to answer', () => {
    const why = floorReadAnotherHome({ asked: '/agents/a', read: undefined, own: '/tmp/copy' });
    expect(why).toContain('did not reach the landing tool');
    expect(floorReadAnotherHome({ asked: '/agents/a', read: '/agents/b', own: '/agents/a' })).toContain('/agents/b');
  });

  it('is silent when the tool read the home asked for, when its own home is that folder, or when none was asked', () => {
    expect(floorReadAnotherHome({ asked: '/agents/a', read: '/agents/a', own: '/tmp/copy' })).toBeNull();
    expect(floorReadAnotherHome({ asked: '/agents/a', read: undefined, own: '/agents/a' })).toBeNull();
    expect(floorReadAnotherHome({ asked: null, read: undefined, own: null })).toBeNull();
  });
});

describe('closestTraceFirst: the trace nearest to counting is named, however many there are', () => {
  it('leads with the trace covering the most flagged paths and its exact condition, then counts the rest', () => {
    const far = Array.from({ length: 15 }, (_, i) => ({ path: `.instar/instar-dev-traces/far-${i}.json`, problem: 'not-covered:docs/a.json', covered: 0 }));
    const near = { path: '.instar/instar-dev-traces/near.json', problem: 'second-pass-reviewer-missing', covered: 1, artifactPath: 'upgrades/side-effects/near.md' };
    const text = closestTraceFirst([...far.slice(0, 11), near, ...far.slice(11)], 1);
    expect(text).toContain('Closest: .instar/instar-dev-traces/near.json covers 1 of 1');
    expect(text).toContain('**Reviewer:**');
    expect(text).toContain('upgrades/side-effects/near.md');
    expect(text).toContain('15 other trace(s)');
    expect(text).not.toContain('far-0.json');
  });

  it('between two traces covering every path, the one failing only commit order comes first', () => {
    const text = closestTraceFirst([
      { path: 't/unconcurred.json', problem: 'no-concurring-second-pass', covered: 3 },
      { path: 't/order.json', problem: 'flagged-changed-after-trace:9b8c1ed82c28', covered: 3 },
      { path: 't/partial.json', problem: 'not-covered:src/a.ts,src/b.ts', covered: 1 },
    ], 3);
    expect(text).toContain('Closest: t/order.json covers 3 of 3');
    expect(text).toContain('commit order: commit 9b8c1ed82c28');
    expect(text).toContain('2 other trace(s)');
  });

  it('says so when the head has no trace at all', () => {
    expect(closestTraceFirst([], 2)).toContain('adds or changes no trace');
  });
});

describe('mergeableRow: a head that conflicts with its base is a refusal', () => {
  it('refuses on GitHub CONFLICTING and tells the session not to book a run', () => {
    const r = mergeableRow({ mergeable: 'CONFLICTING', base: 'origin/main' });
    expect(r.status).toBe('REFUSAL');
    expect(r.fix).toContain('do not book a run');
    expect(mergeableRow({ mergeable: 'MERGEABLE' }).status).toBe('OK');
  });

  it('without an answer from GitHub, reads the trial merge: exit 1 refuses and names the files, exit 0 passes', () => {
    const conflict = mergeableRow({ mergeTree: { status: 1, stdout: 'abc123\nsrc/a.ts\nsrc/b.ts\n\nCONFLICT (content): Merge conflict in src/a.ts\n' } });
    expect(conflict.status).toBe('REFUSAL');
    expect(conflict.detail).toContain('src/a.ts, src/b.ts');
    expect(conflict.detail).not.toContain('CONFLICT (content)');
    expect(mergeableRow({ mergeable: 'UNKNOWN', mergeTree: { status: 0, stdout: 'abc123\n' } }).status).toBe('OK');
  });

  it('a trial merge that did not run or crashed is NOT APPLICABLE, never a pass', () => {
    expect(mergeableRow({ mergeable: 'UNKNOWN' }).status).toBe('NOT APPLICABLE');
    expect(mergeableRow({ mergeTree: { status: 129, stdout: '' } }).status).toBe('NOT APPLICABLE');
    expect(mergeableRow({ mergeTree: { status: null, error: new Error('spawn git ENOENT') } }).status).toBe('NOT APPLICABLE');
  });
});

describe('started from the command line', () => {
  const run = (script: string, ...args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf-8', timeout: 30_000 });

  it.each(['--help', '-h'])('%s prints the usage and exits 0', (flag) => {
    const r = run(SCRIPT, flag);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('usage:');
    expect(r.stderr).not.toContain('unknown argument');
  });

  it('with no arguments prints the usage and exits 2', () => {
    const r = run(SCRIPT);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('usage:');
  });

  it('runs the same way through a symlinked path (it once printed nothing and exited 0)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-preflight-test-'));
    try {
      const link = path.join(dir, 'landing-preflight.mjs');
      fs.symlinkSync(SCRIPT, link);
      const r = run(link);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('usage:');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'landing-preflight.test.ts:cleanup' });
    }
  });
});

describe('squash audit credit before booking', () => {
  it('compares tree objects, including changes below docs/audits, without changing the exit code', async () => {
    const { squashAuditRow, checkSquashAudit } = await import('../../scripts/landing-preflight.mjs');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-audit-'));
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
    const git = (...args: string[]) => SafeGitExecutor.run(args, {
      cwd: dir, env, operation: 'landing-preflight.test.ts:audit-fixture',
    }).trim();
    const write = (file: string) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), file);
      git('add', '--', file);
      return git('write-tree');
    };
    try {
      git('init', '-q');
      const inputs = [
        'docs/audits/one.md', 'docs/STANDARDS-REGISTRY.md', 'scripts/write-audit-convergence.mjs',
        'scripts/audit-secret-patterns.mjs', 'scripts/standards-registry-article-core.mjs',
        'tests/unit/audit-convergence-reports.test.ts',
      ];
      const incomplete = write(inputs[0]);
      const base = inputs.slice(1).map(write).at(-1)!;
      const unrelated = write('docs/audits-other/one.md');
      const changed = write('docs/audits/nested/two.md');
      const compare = (tree: string) => squashAuditRow(base, tree, dir);
      expect(compare(unrelated).status).toBe('OK');
      const warning = compare(changed);
      expect(warning.status).toBe('WARNING');
      expect(warning.detail).toContain('docs/audits');
      expect(print([{ id: 'squash-audit', ...warning }]).code).toBe(0);
      const trial = { status: 0, stdout: changed + '\n' };
      const ctx = { headLocal: true, head: HEAD, trialBase: base, trial };
      expect(checkSquashAudit({ ...ctx, mode: 'branch' }, dir)).toEqual(warning);
      expect(checkSquashAudit({ ...ctx, mode: 'pr', view: { baseRefOid: base } }, dir)).toEqual(warning);
      expect(checkSquashAudit({ ...ctx, mode: 'pr', view: {} }, dir).detail).toMatch(/could not/i);
      expect(checkSquashAudit({ ...ctx, trial: { status: 1 } }, dir).status).toBe('NOT APPLICABLE');
      git('add', '--chmod=+x', '--', inputs[2]);
      expect(compare(git('write-tree')).detail).toContain(inputs[2]);
      for (const tree of [incomplete, 'f'.repeat(40), null]) {
        const unknown = squashAuditRow(base, tree, dir);
        expect(unknown.status).toBe('WARNING');
        expect(unknown.detail).toMatch(/could not/i);
        expect(print([{ id: 'squash-audit', ...unknown }]).code).toBe(0);
      }
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'landing-preflight.test.ts:cleanup' });
    }
  });
});
