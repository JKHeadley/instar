import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../../src/core/SafeGitExecutor.js';
import {
  classifySmokeInputs,
  classifyVitestListRun,
  evaluateAffectedSmokeSelection,
  evaluateSmokeBreadth,
  failedTestFilesFromVitestJson,
  resolvePrePushBase,
  smokeListBase,
  estimateRelatedTestFiles,
  relatedCandidateTests,
  evaluateStaticBreadth,
  STATIC_BREADTH_MARGIN,
  decideStaticSkip,
  hasRuntimeExport,
  changedFilesSince,
  summarizeVitestFilesOnlyJson,
  summarizeVitestListJson,
  withoutGitEnv,
} from '../../../scripts/lib/pre-push-scope.mjs';

function fakeGit(outputs: Record<string, string | Error>) {
  return (args: string[]) => {
    const key = args.join(' ');
    const value = outputs[key];
    if (value instanceof Error) throw value;
    if (value === undefined) throw new Error(`unexpected git call: ${key}`);
    return value;
  };
}

describe('pre-push smoke scope helpers', () => {
  it('selects directly changed tests without a related graph for a shared verifier input', () => {
    expect(classifySmokeInputs(['src/localVerify/peer.ts', 'tests/unit/localVerify/peerVerifier.test.ts'])).toMatchObject({
      directTests: ['tests/unit/localVerify/peerVerifier.test.ts'],
      sharedInput: 'src/localVerify/peer.ts',
    });
  });

  it.each([
    'src/server/routes/x.ts', 'tests/setup/x.ts', 'tests/vitest-setup.ts', 'packages/x/package.json',
    'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'vitest.push.config.ts',
  ])(
    'classifies %s as a shared input before launching related discovery',
    (file) => expect(classifySmokeInputs([file]).sharedInput).toBe(file),
  );

  it('keeps E2E changes visible and does not widen matching to lookalike paths', () => {
    expect(classifySmokeInputs(['tests/e2e/x.test.ts', 'docs/x.mdx'])).toEqual({
      directTests: [], deferredE2e: ['tests/e2e/x.test.ts'], sharedInput: null, hasSourceChange: false,
    });
    for (const file of ['src/commands/server.tsx', 'src/server/routesFoo.ts', 'packages/a/b/package.json']) {
      expect(classifySmokeInputs([file]).sharedInput).toBeNull();
    }
  });

  it.skipIf(process.platform === 'win32')('reuses a single related scan in the smoke CLI', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-smoke-cli-'));
    try {
      const bin = path.join(dir, 'bin');
      fs.mkdirSync(bin);
      const selected = path.join(dir, 'tests/unit/one.test.ts');
      const calls = path.join(dir, 'calls.jsonl');
      fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh
case "$1 $2" in
  'branch --show-current') echo 'fixture';;
  'rev-parse --abbrev-ref') echo 'origin/main';;
  'rev-parse --verify') echo 'base';;
  'diff --no-renames')
    [ "$*" = 'diff --no-renames --name-only -z origin/main...HEAD' ] || exit 1
    printf '%s\\000' 'src/core/narrow.ts';;
  *) exit 1;;
esac
`, { mode: 0o755 });
      fs.writeFileSync(path.join(bin, 'npx'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.SMOKE_FIXTURE_CALLS, JSON.stringify(args) + '\\n');
const out = args.find(a => a.startsWith('--json='));
if (out) {
  const entry = { file: process.env.SMOKE_FIXTURE_SELECTED };
  if (!args.includes('--filesOnly')) entry.name = 'fixture case';
  fs.writeFileSync(out.slice(7), JSON.stringify([entry]));
}
`, { mode: 0o755 });
      const script = fileURLToPath(new URL('../../../scripts/pre-push-smoke.mjs', import.meta.url));
      const result = spawnSync(process.execPath, [script], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 20_000,
        env: {
          ...process.env,
          PATH: [bin, path.dirname(process.execPath), process.env.PATH].join(path.delimiter),
          SMOKE_FIXTURE_CALLS: calls,
          SMOKE_FIXTURE_SELECTED: selected,
        },
      });
      expect(result.status, result.stderr).toBe(0);
      const invocations = fs.readFileSync(calls, 'utf8').trim().split('\n').map(line => JSON.parse(line) as string[]);
      expect(invocations.map(args => args[1])).toEqual(['list', 'list', 'run']);
      expect(invocations.filter(args => args.includes('--changed'))).toHaveLength(1);
      expect(invocations[0]).toContain('--filesOnly');
      expect(invocations[1]).toContain(selected);
      expect(invocations[2]).toContain(selected);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pre-push-scope.test.ts:cleanup' });
    }
  }, 30_000);

  it.skipIf(process.platform === 'win32')('passes the import-scan candidates to the single related listing as file filters', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-smoke-cli-'));
    try {
      const bin = path.join(dir, 'bin');
      fs.mkdirSync(bin);
      const selected = path.join(dir, 'tests/unit/one.test.ts');
      const calls = path.join(dir, 'calls.jsonl');
      fs.mkdirSync(path.join(dir, 'src/core'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'tests/unit'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'src/core/narrow.ts'), 'export const narrow = 1;\n');
      fs.writeFileSync(selected, "import { narrow } from '../../src/core/narrow.js';\n");
      fs.writeFileSync(path.join(dir, 'tests/unit/other.test.ts'), "import { x } from 'vitest';\n");
      fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh
case "$1 $2" in
  'branch --show-current') echo 'fixture';;
  'rev-parse --abbrev-ref') echo 'origin/main';;
  'rev-parse --verify') echo 'base';;
  'diff --no-renames')
    [ "$*" = 'diff --no-renames --name-only -z origin/main...HEAD' ] || exit 1
    printf '%s\\000' 'src/core/narrow.ts';;
  *) exit 1;;
esac
`, { mode: 0o755 });
      fs.writeFileSync(path.join(bin, 'npx'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.SMOKE_FIXTURE_CALLS, JSON.stringify(args) + '\\n');
const out = args.find(a => a.startsWith('--json='));
if (out) {
  const entry = { file: process.env.SMOKE_FIXTURE_SELECTED };
  if (!args.includes('--filesOnly')) entry.name = 'fixture case';
  fs.writeFileSync(out.slice(7), JSON.stringify([entry]));
}
`, { mode: 0o755 });
      const script = fileURLToPath(new URL('../../../scripts/pre-push-smoke.mjs', import.meta.url));
      const result = spawnSync(process.execPath, [script], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 20_000,
        env: {
          ...process.env,
          PATH: [bin, path.dirname(process.execPath), process.env.PATH].join(path.delimiter),
          SMOKE_FIXTURE_CALLS: calls,
          SMOKE_FIXTURE_SELECTED: selected,
        },
      });
      expect(result.status, result.stderr).toBe(0);
      const invocations = fs.readFileSync(calls, 'utf8').trim().split('\n').map(line => JSON.parse(line) as string[]);
      expect(invocations.map(args => args[1])).toEqual(['list', 'list', 'run']);
      expect(invocations.filter(args => args.includes('--changed'))).toHaveLength(1);
      expect(invocations[0]).toContain('--filesOnly');
      // The listing is limited to the scan's candidate; an unrelated test is not passed.
      // (macOS resolves the temp dir through /private, so match the path's tail.)
      expect(invocations[0].some(a => a.endsWith('/tests/unit/one.test.ts'))).toBe(true);
      expect(invocations[0].some(a => a.endsWith('other.test.ts'))).toBe(false);
      expect(result.stdout).toContain('related listing over 1 candidate test files');
      expect(invocations[1]).toContain(selected);
      expect(invocations[2]).toContain(selected);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pre-push-scope.test.ts:cleanup' });
    }
  }, 30_000);

  it('keeps the normalized unique files for reuse after the first listing', () => {
    const files = [{ file: '/repo/tests/a.test.ts' }, { file: '/repo/tests/a.test.ts' }, { file: '/repo/tests/b.test.ts' }];
    expect(summarizeVitestFilesOnlyJson(JSON.stringify(files), { includeFiles: true })).toEqual({
      testFileCount: 2, files: ['/repo/tests/a.test.ts', '/repo/tests/b.test.ts'],
    });
  });

  it('retains affected discovery for a narrow source change and avoids it for test-only changes', () => {
    expect(classifySmokeInputs(['src/core/example.ts'])).toMatchObject({ sharedInput: null, hasSourceChange: true });
    expect(classifySmokeInputs(['tests/unit/example.test.ts', 'docs/example.md'])).toMatchObject({
      directTests: ['tests/unit/example.test.ts'], sharedInput: null, hasSourceChange: false,
    });
  });

  it('starts no related search for workflows, lists and shell scripts under .github, and keeps it for everything that can be imported', () => {
    const data = ['.github/workflows/ci.yml', '.github/dependabot.yaml', '.github/hosted-short/one.json', '.github/hosted-short/run-pair.sh'];
    expect(classifySmokeInputs([...data, 'upgrades/next/x.md'])).toEqual({ directTests: [], deferredE2e: [], sharedInput: null, hasSourceChange: false });
    // tests/unit/main-tests-due.test.ts imports this program.
    expect(classifySmokeInputs(['.github/scripts/main-tests-due.mjs']).hasSourceChange).toBe(true);
    expect(classifySmokeInputs([...data, 'src/core/example.ts']).hasSourceChange).toBe(true);
    for (const file of ['src/data/x.json', 'scripts/x.sh', 'docs/.github/x.json', '.github/x.js', '.githubx/a.yml']) {
      expect(classifySmokeInputs([file]).hasSourceChange, file).toBe(true);
    }
  });

  it('uses a branch upstream when the upstream branch is main', () => {
    const base = resolvePrePushBase({
      git: fakeGit({
        'branch --show-current': 'codey/fix',
        'rev-parse --abbrev-ref --symbolic-full-name @{u}': 'JKHeadley/main',
        'rev-parse --verify refs/remotes/JKHeadley/main': 'abc123',
      }),
    });

    expect(base).toEqual({ ref: 'JKHeadley/main', reason: 'branch upstream' });
  });

  it('uses the upstream remote main when the branch upstream points at the feature branch', () => {
    const base = resolvePrePushBase({
      git: fakeGit({
        'branch --show-current': 'codey/fix',
        'rev-parse --abbrev-ref --symbolic-full-name @{u}': 'JKHeadley/codey/fix',
        'rev-parse --verify refs/remotes/JKHeadley/main': 'abc123',
      }),
    });

    expect(base).toEqual({ ref: 'JKHeadley/main', reason: 'branch upstream remote main' });
  });

  it('falls back through canonical remotes before origin/main', () => {
    const base = resolvePrePushBase({
      git: fakeGit({
        'branch --show-current': 'codey/fix',
        'rev-parse --abbrev-ref --symbolic-full-name @{u}': new Error('no upstream'),
        'config branch.codey/fix.pushRemote': new Error('unset'),
        'config remote.pushDefault': new Error('unset'),
        'config branch.codey/fix.remote': new Error('unset'),
        'rev-parse --verify refs/remotes/JKHeadley/main': new Error('missing'),
        'rev-parse --verify refs/remotes/upstream/main': 'def456',
      }),
    });

    expect(base).toEqual({ ref: 'upstream/main', reason: 'fallback upstream/main' });
  });

  it('skips local smoke when changed-file count exceeds the cap', () => {
    const result = evaluateSmokeBreadth(
      { changedFileCount: 201, testFileCount: 0, testCaseCount: 0 },
      { maxChangedFiles: 200, maxTestFiles: 80, maxTestCases: 1000 },
    );

    expect(result.skip).toBe(true);
    expect(result.reason).toContain('changed file count 201');
  });

  it('skips local smoke when affected test files exceed the cap', () => {
    const result = evaluateSmokeBreadth(
      { changedFileCount: 5, testFileCount: 81, testCaseCount: 900 },
      { maxChangedFiles: 200, maxTestFiles: 80, maxTestCases: 1000 },
    );

    expect(result.skip).toBe(true);
    expect(result.reason).toContain('affected test file count 81');
  });

  it('summarizes schema-pinned Vitest JSON by entries and unique files', () => {
    const summary = summarizeVitestListJson(JSON.stringify([
      { name: 'suite > case 1', file: '/repo/tests/unit/a.test.ts' },
      { name: 'suite > case 2', file: '/repo/tests/unit/a.test.ts' },
      { name: 'suite > case 1', file: '/repo/tests/integration/b.test.ts' },
    ]));

    expect(summary).toEqual({ testCaseCount: 3, testFileCount: 2 });
  });

  it.each([
    ['empty output', ''],
    ['malformed JSON', '{'],
    ['old rendered output', 'tests/unit/a.test.ts > suite > case 1'],
  ])('refuses %s instead of converting it to zero affected tests', (_label, output) => {
    expect(() => summarizeVitestListJson(output)).toThrow(/Vitest list JSON/);
  });

  it.each([
    ['non-array top level', JSON.stringify({ name: 'case', file: '/repo/tests/a.test.ts' })],
    ['missing file', JSON.stringify([{ name: 'case' }])],
    ['relative file', JSON.stringify([{ name: 'case', file: 'tests/a.test.ts' }])],
    ['unexpected field', JSON.stringify([{ name: 'case', file: '/repo/tests/a.test.ts', status: 'passed' }])],
  ])('fails loudly when the pinned list schema changes: %s', (_label, output) => {
    expect(() => summarizeVitestListJson(output)).toThrow(/Vitest list/);
  });

  it('keeps a genuine structured zero distinct and quiet', () => {
    const summary = summarizeVitestListJson('[]');
    const decision = evaluateAffectedSmokeSelection({ changedFileCount: 1, ...summary });

    expect(summary).toEqual({ testCaseCount: 0, testFileCount: 0 });
    expect(decision).toEqual({ action: 'no-tests', reason: 'structured affected set is empty' });
  });

  it('runs a genuine structured affected set within the caps', () => {
    const summary = summarizeVitestListJson(JSON.stringify([
      { name: 'suite > case 1', file: '/repo/tests/unit/a.test.ts' },
    ]));

    expect(evaluateAffectedSmokeSelection({ changedFileCount: 1, ...summary })).toEqual({
      action: 'run',
      reason: 'structured affected set is within local smoke caps',
    });
  });

  it('keeps the legitimate breadth skip for a large structured affected set', () => {
    const entries = Array.from({ length: 1001 }, (_, index) => ({
      name: `suite > case ${index}`,
      file: '/repo/tests/unit/a.test.ts',
    }));
    const summary = summarizeVitestListJson(JSON.stringify(entries));
    const decision = evaluateAffectedSmokeSelection({ changedFileCount: 1, ...summary });

    expect(decision.action).toBe('skip');
    expect(decision.reason).toContain('affected test case count 1001');
  });

  it('classifies a list timeout as a verification requirement with zero tests run', () => {
    expect(classifyVitestListRun({ status: null, signal: 'SIGTERM' })).toEqual({
      action: 'verify-indeterminate',
      reason: 'affected-test listing timed out',
      testsRun: 0,
    });
  });

  it('parses only a successful list process and fails other process errors', () => {
    expect(classifyVitestListRun({ status: 0, signal: null })).toEqual({ action: 'parse' });
    expect(classifyVitestListRun({ status: 2, signal: null })).toEqual({ action: 'fail', exitCode: 2 });
  });

  it('extracts unique failed files from Vitest JSON output', () => {
    const failed = failedTestFilesFromVitestJson(JSON.stringify({
      testResults: [
        {
          name: '/repo/tests/unit/a.test.ts',
          status: 'passed',
          assertionResults: [{ status: 'passed' }],
        },
        {
          name: '/repo/tests/unit/b.test.ts',
          status: 'failed',
          assertionResults: [{ status: 'failed' }],
        },
        {
          name: '/repo/tests/unit/c.test.ts',
          status: 'passed',
          assertionResults: [{ status: 'failed' }],
        },
        {
          name: '/repo/tests/unit/b.test.ts',
          status: 'failed',
          assertionResults: [{ status: 'failed' }],
        },
      ],
    }), { cwd: '/repo' });

    expect(failed).toEqual(['tests/unit/b.test.ts', 'tests/unit/c.test.ts']);
  });

  it('returns an empty list when Vitest JSON has no failed files', () => {
    const failed = failedTestFilesFromVitestJson(JSON.stringify({
      testResults: [
        {
          name: '/repo/tests/unit/a.test.ts',
          status: 'passed',
          assertionResults: [{ status: 'passed' }],
        },
      ],
    }), { cwd: '/repo' });

    expect(failed).toEqual([]);
  });
  it('summarizes a files-only listing (no test cases) and rejects malformed entries', () => {
    expect(
      summarizeVitestFilesOnlyJson(JSON.stringify([{ file: '/repo/tests/a.test.ts' }, { file: '/repo/tests/b.test.ts' }, { file: '/repo/tests/a.test.ts' }])),
    ).toEqual({ testFileCount: 2 });
    expect(summarizeVitestFilesOnlyJson('[]')).toEqual({ testFileCount: 0 });
    expect(() => summarizeVitestFilesOnlyJson('')).toThrow(/empty/);
    expect(() => summarizeVitestFilesOnlyJson('{')).toThrow(/malformed/);
    expect(() => summarizeVitestFilesOnlyJson('{}')).toThrow(/array/);
    expect(() => summarizeVitestFilesOnlyJson(JSON.stringify([{ file: 'relative.test.ts' }]))).toThrow(/absolute/);
  });

  it('gives vitest the merge-base, not the moved main tip', () => {
    const mb = 'f56a268796dc15377d1ff37e761e1b9cdfd037b7';
    const git = fakeGit({ 'merge-base JKHeadley/main HEAD': mb });
    expect(smokeListBase('JKHeadley/main', { git })).toBe(mb);
  });

  it('keeps the ref when the merge-base cannot be read or is not a full sha', () => {
    expect(smokeListBase('JKHeadley/main', { git: fakeGit({ 'merge-base JKHeadley/main HEAD': new Error('no merge base') }) })).toBe('JKHeadley/main');
    expect(smokeListBase('JKHeadley/main', { git: fakeGit({ 'merge-base JKHeadley/main HEAD': 'fatal: x' }) })).toBe('JKHeadley/main');
  });

  it('in a real repo where main moved on, the listing base sees only the branch files', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-smoke-mb-'));
    // SafeGitExecutor isolates global and system git config (GIT_CONFIG_GLOBAL/SYSTEM=/dev/null),
    // so commit signing or a global hooks path on the host cannot change this test.
    const op = 'tests/unit/scripts/pre-push-scope.test.ts:merge-base-repo';
    const run = (...args: string[]) => SafeGitExecutor.execSync(args, { cwd: dir, operation: op }).trim();
    const read = (...args: string[]) => SafeGitExecutor.readSync(args, { cwd: dir, operation: op }).trim();
    try {
      run('init', '-q', '-b', 'main');
      run('config', 'user.email', 't@example.invalid');
      run('config', 'user.name', 't');
      fs.writeFileSync(path.join(dir, 'base.ts'), 'base\n');
      run('add', '.'); run('commit', '-q', '-m', 'base');
      run('checkout', '-q', '-b', 'topic');
      fs.writeFileSync(path.join(dir, 'mine.ts'), 'mine\n');
      run('add', '.'); run('commit', '-q', '-m', 'mine');
      run('checkout', '-q', 'main');
      for (const f of ['a.ts', 'b.ts', 'c.ts']) fs.writeFileSync(path.join(dir, f), f);
      run('add', '.'); run('commit', '-q', '-m', 'main moved');
      run('checkout', '-q', 'topic');
      const listBase = smokeListBase('main', { cwd: dir });
      // What vitest --changed <ref> asks git: a two-dot diff to the working tree.
      const twoDot = (ref: string) => read('diff', '--name-only', ref).split('\n').filter(Boolean).sort();
      expect(twoDot('main')).toEqual(['a.ts', 'b.ts', 'c.ts', 'mine.ts']);
      expect(twoDot(listBase)).toEqual(['mine.ts']);
      expect(changedFilesSince('main', { cwd: dir })).toEqual(['mine.ts']);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pre-push-scope.test.ts:merge-base-cleanup' });
    }
  });

  describe('static breadth estimate before the exact listing', () => {
    const tree: Record<string, string> = {
      'src/core/leaf.ts': 'export const leaf = 1;\n',
      'src/core/mid.ts': "import { leaf } from './leaf.js';\nexport const mid = leaf;\n",
      'src/core/typesOnly.ts': 'export type T = number;\n',
      'tests/unit/a.test.ts': "import { mid } from '../../src/core/mid.js';\n",
      'tests/unit/b.test.ts': "const m = await import('../../src/core/leaf.js');\n",
      'tests/unit/c.test.ts': "import type { T } from '../../src/core/leaf.js';\nexport type { T } from '../../src/core/mid.js';\n",
      'tests/unit/d.test.ts': "import { x } from 'vitest';\nimport { mid } from '../../src/core/mid';\n",
      'tests/helpers/h.ts': "export { mid } from '../../src/core/mid.js';\n",
      'tests/integration/e.test.ts': "import { mid } from '../helpers/h.js';\n",
    };
    const opts = { files: Object.keys(tree), readFile: (f: string) => tree[f] };

    it('walks importers transitively through value, re-export and dynamic imports, and skips type-only imports', () => {
      // a (via mid), b (dynamic), d (extensionless), e (via helper re-export); c is type-only.
      expect(estimateRelatedTestFiles(['src/core/leaf.ts'], opts)).toEqual({ testFiles: 4, stoppedEarly: false });
      expect(estimateRelatedTestFiles(['src/core/typesOnly.ts'], opts).testFiles).toBe(0);
    });

    it('counts a changed test file itself and stops early once over the bound', () => {
      expect(estimateRelatedTestFiles(['tests/unit/c.test.ts'], opts).testFiles).toBe(1);
      expect(estimateRelatedTestFiles(['src/core/leaf.ts'], { ...opts, stopAbove: 2 })).toEqual({ testFiles: 3, stoppedEarly: true });
    });

    it('skips only well above the cap; near the cap the exact listing decides', () => {
      const limits = { maxChangedFiles: 200, maxTestFiles: 80, maxTestCases: 1000 };
      const threshold = 80 * STATIC_BREADTH_MARGIN;
      expect(evaluateStaticBreadth(threshold, limits).skip).toBe(false);
      expect(evaluateStaticBreadth(threshold + 1, limits).skip).toBe(true);
      expect(evaluateStaticBreadth(81, limits).skip).toBe(false);
      expect(evaluateStaticBreadth(Number.NaN, limits).skip).toBe(false);
    });

    it('a file that cannot be read is left out rather than failing the scan', () => {
      const read = (f: string) => { if (f === 'tests/unit/a.test.ts') throw new Error('EACCES'); return tree[f]; };
      // a's own edge to mid is never recorded, so the walk reaches b, d and e only.
      expect(estimateRelatedTestFiles(['src/core/leaf.ts'], { ...opts, readFile: read }).testFiles).toBe(3);
    });
  
    it('drops brace imports of types only, comments, and the import type{ form', () => {
      const t: Record<string, string> = {
        'src/x.ts': 'export const x = 1;\nexport type X = number;\n',
        'tests/unit/braces.test.ts': "import { type X } from '../../src/x.js';\nimport { type X as Y, type X as Z } from '../../src/x.js';\n",
        'tests/unit/nospace.test.ts': "import type{ X } from '../../src/x.js';\n",
        'tests/unit/comment.test.ts': "// const m = await import('../../src/x.js');\n/* import { x } from '../../src/x.js'; */\n",
        'tests/unit/mixed.test.ts': "import { type X, x } from '../../src/x.js';\n",
        'tests/unit/url.test.ts': "const u = 'https://example.invalid/a'; import { x } from '../../src/x.js';\n",
      };
      const o = { files: Object.keys(t), readFile: (f: string) => t[f] };
      // Only mixed (a value import) and url (a value import after a URL string) reach src/x.ts.
      expect(estimateRelatedTestFiles(['src/x.ts'], o).testFiles).toBe(2);
    });

    it('resolves a .mjs import to an .mts file', () => {
      const t: Record<string, string> = {
        'scripts/lib/a.mts': 'export const a = 1;\n',
        'scripts/b.mjs': "import { a } from './lib/a.mjs';\n",
        'tests/unit/b.test.ts': "import '../../scripts/b.mjs';\n",
      };
      expect(estimateRelatedTestFiles(['scripts/lib/a.mts'], { files: Object.keys(t), readFile: (f: string) => t[f] }).testFiles).toBe(1);
    });
  });

  describe('relatedCandidateTests (file filters for the related listing)', () => {
    const tree: Record<string, string> = {
      'src/core/leaf.ts': 'export const leaf = 1;\n',
      'src/core/typesOnly.ts': 'export type T = number;\n',
      'src/core/mid.ts': "import { leaf } from './leaf.js';\nexport const mid = leaf;\n",
      'src/data/table.json': '{}',
      'src/core/usesJson.ts': "import table from '../data/table.json';\nexport const t = table;\n",
      'src/core/usesTypes.ts': "import { type T } from './typesOnly.js';\nexport const u: T = 1;\n",
      'tests/unit/a.test.ts': "import { mid } from '../../src/core/mid.js';\n",
      'tests/unit/mocked.test.ts': "vi.mock('../../src/core/leaf.js', () => ({ leaf: 2 }));\n",
      'tests/unit/json.test.ts': "import { t } from '../../src/core/usesJson.js';\n",
      'tests/unit/types.test.ts': "import { u } from '../../src/core/usesTypes.js';\n",
      'tests/unit/unrelated.test.ts': "import { x } from 'vitest';\n",
      'tests/helpers/setupUser.ts': "export { mid } from '../../src/core/mid.js';\n",
      'tests/vitest-setup.ts': "import '../src/core/usesTypes.js';\n",
      'dashboard/console/part.js': 'export const part = 1;\n',
      'dashboard/console/app.js': "import { part } from './part.js';\nexport const app = part;\n",
      'tests/unit/console.test.ts': "import { app } from '../../dashboard/console/app.js';\n",
      'dashboard/docs/page.js': "export const load = () => import('/dashboard/console/part.js');\n",
      'tests/unit/docs-page.test.ts': "import { load } from '../../dashboard/docs/page.js';\n",
    };
    const opts = { files: Object.keys(tree).filter(f => !f.endsWith('.json')), readFile: (f: string) => tree[f] };

    it('collects the reached test files, following vi.mock paths, and leaves unrelated tests out', () => {
      expect(relatedCandidateTests(['src/core/leaf.ts'], opts).sort()).toEqual(['tests/unit/a.test.ts', 'tests/unit/mocked.test.ts']);
    });

    it('reaches importers of a changed non-source file such as JSON', () => {
      expect(relatedCandidateTests(['src/data/table.json'], opts)).toEqual(['tests/unit/json.test.ts']);
    });

    it('lists a changed test file itself', () => {
      expect(relatedCandidateTests(['tests/unit/unrelated.test.ts'], opts)).toEqual(['tests/unit/unrelated.test.ts']);
    });

    it('returns no candidates (whole-suite listing) when the walk reaches a setup file', () => {
      // usesTypes is imported by tests/vitest-setup.ts, a dependency of every test.
      expect(relatedCandidateTests(['src/core/usesTypes.ts'], opts)).toEqual([]);
    });

    it('reaches the tests of a changed dashboard script, also through a page that loads it by its served path', () => {
      expect(relatedCandidateTests(['dashboard/console/part.js', 'dashboard/console/console.css'], opts).sort()).toEqual(['tests/unit/console.test.ts', 'tests/unit/docs-page.test.ts']);
    });

    it('returns no candidates (whole-suite listing) for a changed source outside the scanned folders', () => {
      expect(relatedCandidateTests(['src/core/leaf.ts', 'packages/threadline-core/src/index.ts'], opts)).toEqual([]);
    });
  });

  describe('decideStaticSkip (the wiring the smoke runner uses)', () => {
    const limits = { maxChangedFiles: 200, maxTestFiles: 80, maxTestCases: 1000 };
    const runtime = () => 'export const v = 1;\n';

    it('skips when the estimate is far over the cap', () => {
      const d = decideStaticSkip(['src/a.ts'], limits, { readFile: runtime, estimate: () => ({ testFiles: 241, stoppedEarly: true }) });
      expect(d.skip).toBe(true);
    });

    it('a throwing scan never blocks: no skip, error named, exact listing decides', () => {
      const d = decideStaticSkip(['src/a.ts'], limits, { readFile: runtime, estimate: () => { throw new Error('boom'); } });
      expect(d).toMatchObject({ skip: false, error: 'boom' });
    });

    it('stands aside when every changed source exports types only', () => {
      let called = false;
      const d = decideStaticSkip(['src/types.ts'], limits, {
        readFile: () => 'export type A = string;\nexport interface B { a: A }\nexport { type A as C };\n',
        estimate: () => { called = true; return { testFiles: 5000, stoppedEarly: true }; },
      });
      expect(d.skip).toBe(false);
      expect(called).toBe(false);
    });

    it('seeds the walk only from runtime changes when a types file changes alongside', () => {
      let seeds: string[] = [];
      const files: Record<string, string> = { 'src/types.ts': 'export type A = 1;\n', 'src/small.ts': 'export const s = 1;\n' };
      const d = decideStaticSkip(['src/types.ts', 'src/small.ts'], limits, {
        readFile: (f: string) => files[f],
        estimate: (c: string[]) => { seeds = c; return { testFiles: c.includes('src/types.ts') ? 900 : 0, stoppedEarly: false }; },
      });
      expect(seeds).toEqual(['src/small.ts']);
      expect(d.skip).toBe(false);
    });

    it('an unreadable changed source counts as runtime (the scan still applies)', () => {
      const d = decideStaticSkip(['src/gone.ts'], limits, {
        readFile: () => { throw new Error('ENOENT'); },
        estimate: () => ({ testFiles: 300, stoppedEarly: true }),
      });
      expect(d.skip).toBe(true);
    });

    it('recognises runtime exports and ignores ones in comments', () => {
      expect(hasRuntimeExport('export function f() {}')).toBe(true);
      expect(hasRuntimeExport("export * from './x.js';")).toBe(true);
      expect(hasRuntimeExport('export { a, b };')).toBe(true);
      expect(hasRuntimeExport('export type T = 1;\n// export const x = 1;\n')).toBe(false);
      expect(hasRuntimeExport('export declare const x: number;\nexport {};\nexport default interface I {}\n')).toBe(false);
      expect(hasRuntimeExport('export default function f() {}')).toBe(true);
    });
  });

  describe('withoutGitEnv (the environment Vitest starts with)', () => {
    it('drops every GIT_* variable a git hook exports', () => {
      const env = withoutGitEnv({
        GIT_DIR: '/repo/.git',
        GIT_INDEX_FILE: '/repo/.git/index',
        GIT_WORK_TREE: '/repo',
        GIT_COMMON_DIR: '/repo/.git',
        GIT_OBJECT_DIRECTORY: '/repo/.git/objects',
        GIT_PREFIX: '',
        GIT_CONFIG_PARAMETERS: "'core.hookspath'='x'",
      });
      expect(env).toEqual({});
    });

    it('keeps everything else, including names that only contain GIT', () => {
      const env = withoutGitEnv({ PATH: '/bin', HOME: '/h', MY_GIT_DIR: 'kept', git_dir: 'kept', INSTAR_X: '1' });
      expect(env).toEqual({ PATH: '/bin', HOME: '/h', MY_GIT_DIR: 'kept', git_dir: 'kept', INSTAR_X: '1' });
    });

    it('does not change the environment it was given', () => {
      const input = { GIT_DIR: '/repo/.git', PATH: '/bin' };
      withoutGitEnv(input);
      expect(input).toEqual({ GIT_DIR: '/repo/.git', PATH: '/bin' });
    });
  });

  it('keeps the ref when the merge-base read returns an empty string', () => {
    expect(smokeListBase('JKHeadley/main', { git: fakeGit({ 'merge-base JKHeadley/main HEAD': '' }) })).toBe('JKHeadley/main');
  });
});
