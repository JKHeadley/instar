// safe-git-allow: teardown removes only the private mkdtemp fixture created by this test.
// Deterministic: git and npx are synthetic scripts on PATH inside a disposable fixture.
// No push, no real Vitest run, no nested suite. Every npx call is logged with its argv
// so the tests check the exact arguments, the call count and the exit status.
//
// These fixtures exercise runner selection. The verifier plan has its own unit tests.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { waitDeadlineMs } from '../../helpers/loadScale.js';
import { writeStandInScript } from '../../helpers/standInScript.js';

const MERGE_BASE = 'a'.repeat(40);
const DISCOVERY = /^PRE_PUSH_SMOKE_DISCOVERY mode=(\S+) outcome=(\S+) elapsed_ms=\d+ changed=(\S+) files=(\S+) cases=(\S+)$/m;

// Synthetic npx. Behaviour comes from FIXTURE_* variables:
//   list --filesOnly  -> FIXTURE_RELATED (comma-separated paths relative to cwd)
//   list              -> FIXTURE_CASES cases for every absolute .test.ts argument;
//                        FIXTURE_CASE_LIST=malformed writes broken JSON and =missing writes
//                        no report, both with exit 0 (the files-only listing is unaffected)
//   run with a report -> marks FIXTURE_FAILED files failed (FIXTURE_REPORT=none writes
//                        no report, truncated drops the closing brace, duplicate repeats
//                        failed rows), exits FIXTURE_FIRST_EXIT
//   run, no report    -> the focused retry; exits FIXTURE_RETRY_EXIT
const NPX = `
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.FIXTURE_CALLS, JSON.stringify(args) + '\\n');
const csv = (name) => (process.env[name] || '').split(',').filter(Boolean);
const listOut = args.find(a => a.startsWith('--json='));
const runOut = args.find(a => a.startsWith('--outputFile.json='));
if (args[1] === 'list') {
  let entries;
  if (args.includes('--filesOnly')) {
    entries = csv('FIXTURE_RELATED').map(f => ({ file: path.resolve(f) }));
  } else {
    if (process.env.FIXTURE_CASE_LIST === 'missing') process.exit(0);
    if (process.env.FIXTURE_CASE_LIST === 'malformed') {
      fs.writeFileSync(listOut.slice('--json='.length), '[{"file":');
      process.exit(0);
    }
    const cases = Number(process.env.FIXTURE_CASES || '1');
    entries = args.filter(a => path.isAbsolute(a) && a.endsWith('.test.ts'))
      .flatMap(file => Array.from({ length: cases }, (_, i) => ({ file, name: 'case ' + i })));
  }
  fs.writeFileSync(listOut.slice('--json='.length), JSON.stringify(entries));
  process.exit(0);
}
if (runOut) {
  const failed = new Set(csv('FIXTURE_FAILED').map(f => path.resolve(f)));
  if (process.env.FIXTURE_REPORT !== 'none') {
    const files = args.filter(a => path.isAbsolute(a) && a.endsWith('.test.ts'));
    const testResults = files.flatMap(name => {
      const status = failed.has(name) ? 'failed' : 'passed';
      const row = { name, status, assertionResults: [{ status }] };
      return process.env.FIXTURE_REPORT === 'duplicate' && failed.has(name) ? [row, row] : [row];
    });
    const report = JSON.stringify({ testResults });
    fs.writeFileSync(runOut.slice('--outputFile.json='.length),
      process.env.FIXTURE_REPORT === 'truncated' ? report.slice(0, -1) : report);
  }
  process.exit(Number(process.env.FIXTURE_FIRST_EXIT || '0'));
}
process.exit(Number(process.env.FIXTURE_RETRY_EXIT || '0'));
`;

let root: string;
let cwd: string;
let calls: string;

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pre-push-direct-')));
  cwd = path.join(root, 'checkout');
  calls = path.join(root, 'npx-calls.jsonl');
  fs.mkdirSync(cwd);
  fs.writeFileSync(path.join(root, 'npx.cjs'), NPX);
  writeStandInScript(path.join(root, 'npx'), `#!/bin/sh\nexec '${process.execPath}' '${root}/npx.cjs' "$@"\n`);
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function changed(files: string[]) {
  writeStandInScript(path.join(root, 'git'), `#!/bin/sh
case "$1" in
  diff) printf '%s\\000' ${files.map(f => `'${f}'`).join(' ')} ;;
  merge-base) echo ${MERGE_BASE} ;;
  rev-parse) echo fixture-ref ;;
  *) ;;
esac
`);
}

function present(...files: string[]) {
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    fs.writeFileSync(path.join(cwd, file), '');
  }
}

/** Writes a source or test file with the given content (relative imports for the static scan). */
function source(file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), content);
}

const abs = (file: string) => path.join(cwd, file);

// FIXTURE_* from the outer environment never reach the runner: only the values a case passes.
const inheritedEnv = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('FIXTURE_')));

function smoke(env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [path.resolve('scripts/pre-push-smoke.mjs')], {
    cwd, encoding: 'utf8', timeout: waitDeadlineMs(20_000),
    env: { ...inheritedEnv(), PATH: root + path.delimiter + process.env.PATH, FIXTURE_CALLS: calls, ...env },
  });
  const invocations = fs.existsSync(calls)
    ? fs.readFileSync(calls, 'utf8').trim().split('\n').map(line => JSON.parse(line) as string[])
    : [];
  const discovery = DISCOVERY.exec(result.stdout)?.slice(1) ?? null;
  const discoveryLines = result.stdout.split('\n').filter(line => line.startsWith('PRE_PUSH_SMOKE_DISCOVERY '));
  return { ...result, invocations, discovery, discoveryLines };
}

/** The argv with the per-run temp report path replaced by a stable marker. */
function shape(args: string[]) {
  return args.map(a => a.replace(/^(--json=|--outputFile\.json=).*$/, '$1<report>'));
}

const LIST = ['vitest', 'list', '--config', 'vitest.push.config.ts'];
const RUN = ['vitest', 'run', '--config', 'vitest.push.config.ts'];
const REPORTERS = ['--reporter=default', '--reporter=json', '--outputFile.json=<report>'];

describe('direct selection (shared input or test-only change)', () => {
  it('a shared server input selects exactly the changed tests that exist; E2E is deferred and missing files dropped', () => {
    const unit = 'tests/unit/localVerify/worker.test.ts';
    const integration = 'tests/integration/local-verify-routes.test.ts';
    present(unit, integration);
    changed(['src/commands/server.ts', unit, 'tests/unit/localVerify/gone.test.ts', integration, 'tests/e2e/local-verify.test.ts']);
    const result = smoke({ FIXTURE_CASES: '2' });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Local smoke: shared input src/commands/server.ts; related coverage deferred to CI.');
    expect(result.stdout).toContain('Local smoke: 1 directly changed E2E files deferred to the CI E2E job.');
    expect(result.stdout).toContain('Local smoke direct selection: 2 test files / 4 test cases.');
    expect(result.invocations.map(shape)).toEqual([
      [...LIST, abs(unit), abs(integration), '--json=<report>'],
      [...RUN, abs(unit), abs(integration), ...REPORTERS],
    ]);
    expect(result.invocations.flat().some(a => a === '--changed' || a === '--filesOnly')).toBe(false);
    expect(result.discovery).toEqual(['direct', 'selected', '5', '2', '4']);
  });

  it('a test-only change selects exactly its changed unit and integration tests and skips the related scan', () => {
    const unit = 'tests/unit/a.test.ts';
    const integration = 'tests/integration/b.test.ts';
    present(unit, integration);
    changed([unit, 'docs/notes.md', integration]);
    const result = smoke();

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toContain('shared input');
    expect(result.invocations.map(shape)).toEqual([
      [...LIST, abs(unit), abs(integration), '--json=<report>'],
      [...RUN, abs(unit), abs(integration), ...REPORTERS],
    ]);
    expect(result.discovery).toEqual(['direct', 'selected', '3', '2', '2']);
  });

  it('a test-only change of only E2E and missing files selects nothing and never starts Vitest', () => {
    changed(['tests/e2e/x.test.ts', 'tests/unit/deleted.test.ts']);
    const result = smoke();

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Local smoke: 1 directly changed E2E files deferred to the CI E2E job.');
    expect(result.stdout).toContain('Local smoke: zero test files selected. CI supplies full coverage.');
    expect(result.invocations).toEqual([]);
    expect(result.discovery).toEqual(['direct', 'zero-tests', '2', '0', '0']);
  });
});

describe('related selection (product change outside the shared inputs)', () => {
  it.each(['tests/unit/unrelated.test.ts', 'docs/README.md', 'src/core/moved.ts'])(
    'uses related discovery when verifier code changes alongside %s', other => {
      changed(['src/localVerify/worker.ts', other]);
      const result = smoke({ FIXTURE_RELATED: 'tests/unit/core/narrow.test.ts', FIXTURE_CASES: '1' });
      expect(result.status, result.stderr).toBe(0);
      expect(result.invocations[0]).toContain('--changed');
      expect(result.discovery).toEqual(['related', 'selected', '2', '1', '1']);
    },
  );

  it('lists related files once against the merge-base, then lists and runs exactly that set', () => {
    const related = 'tests/unit/core/narrow.test.ts';
    changed(['src/core/narrow.ts']);
    const result = smoke({ FIXTURE_RELATED: related, FIXTURE_CASES: '3' });

    expect(result.status, result.stderr).toBe(0);
    expect(result.invocations.map(shape)).toEqual([
      ['vitest', 'list', '--filesOnly', '--config', 'vitest.push.config.ts', '--changed', MERGE_BASE, '--json=<report>'],
      [...LIST, abs(related), '--json=<report>'],
      [...RUN, abs(related), ...REPORTERS],
    ]);
    expect(result.stdout).toContain('Local smoke related selection: 1 test files / 3 test cases.');
    expect(result.discovery).toEqual(['related', 'selected', '1', '1', '3']);
  });
});

describe('failed-file retry (today: once, on the failed subset, judged by exit status only)', () => {
  const a = 'tests/unit/a.test.ts';
  const b = 'tests/unit/b.test.ts';
  beforeEach(() => {
    present(a, b);
    changed([a, b]);
  });

  it.each([
    ['passes', '0', 0],
    ['fails', '3', 3],
  ])('retries only the failed file once and keeps the retry exit status when the retry %s', (_label, retryExit, expected) => {
    const result = smoke({ FIXTURE_FAILED: a, FIXTURE_FIRST_EXIT: '1', FIXTURE_RETRY_EXIT: retryExit });

    expect(result.status).toBe(expected);
    expect(result.stdout).toContain('Attempt 1 failed — retrying 1 failed test file once.');
    expect(result.invocations.map(shape)).toEqual([
      [...LIST, abs(a), abs(b), '--json=<report>'],
      [...RUN, abs(a), abs(b), ...REPORTERS],
      // The retry names the failed subset relative to the checkout and asks for no report.
      [...RUN, a],
    ]);
  });

  it('keeps the first failure when the execution report ends after the failed rows but before the closing brace', () => {
    const result = smoke({ FIXTURE_REPORT: 'truncated', FIXTURE_FAILED: a, FIXTURE_FIRST_EXIT: '7', FIXTURE_RETRY_EXIT: '0' });

    expect(result.status).toBe(7);
    expect(result.stderr).toContain('could not read failed test files from Vitest JSON');
    expect(result.stderr).toContain('preserving original failure');
    expect(result.invocations.map(shape)).toEqual([
      [...LIST, abs(a), abs(b), '--json=<report>'],
      [...RUN, abs(a), abs(b), ...REPORTERS],
    ]);
  });

  it('retries a duplicated failed file once and excludes the passing file', () => {
    const result = smoke({ FIXTURE_REPORT: 'duplicate', FIXTURE_FAILED: a, FIXTURE_FIRST_EXIT: '1', FIXTURE_RETRY_EXIT: '3' });

    expect(result.status).toBe(3);
    expect(result.stdout).toContain('Attempt 1 failed — retrying 1 failed test file once.');
    expect(result.invocations.map(shape)).toEqual([
      [...LIST, abs(a), abs(b), '--json=<report>'],
      [...RUN, abs(a), abs(b), ...REPORTERS],
      [...RUN, a],
    ]);
  });

  it.each([
    ['the first report names no failed file', {}],
    ['the first run wrote no report', { FIXTURE_REPORT: 'none' }],
  ])('preserves the original failure without a retry when %s', (_label, env) => {
    const result = smoke({ FIXTURE_FIRST_EXIT: '7', FIXTURE_RETRY_EXIT: '0', ...env });

    expect(result.status).toBe(7);
    expect(result.stderr).toContain('no failed test files were found for focused retry; preserving original failure.');
    expect(result.stdout).not.toContain('Attempt 1 failed');
    expect(result.invocations).toHaveLength(2);
    expect(result.invocations.map(args => args[1])).toEqual(['list', 'run']);
  });
});

describe('related selection with the import-scan candidates', () => {
  const FILES_ONLY = ['vitest', 'list', '--filesOnly', '--config', 'vitest.push.config.ts', '--changed', MERGE_BASE];

  it('passes only the test reached through a .js import of a .ts source, then lists and runs exactly that file', () => {
    const reached = 'tests/unit/core/widget.test.ts';
    const unrelated = 'tests/unit/core/other.test.ts';
    source('src/core/widget.ts', 'export function widget() { return 1; }\n');
    // Transitive: the test imports the barrel, which imports the changed source by its .js name.
    source('src/core/barrel.ts', "export { widget } from './widget.js';\n");
    source('src/core/other.ts', 'export const other = 2;\n');
    source(reached, "import { widget } from '../../../src/core/barrel.js';\nwidget();\n");
    source(unrelated, "import { other } from '../../../src/core/other.js';\nvoid other;\n");
    changed(['src/core/widget.ts']);
    const result = smoke({ FIXTURE_RELATED: reached, FIXTURE_CASES: '2' });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Local smoke: related listing over 1 candidate test files from the import scan.');
    expect(result.invocations.map(shape)).toEqual([
      [...FILES_ONLY, abs(reached), '--json=<report>'],
      [...LIST, abs(reached), '--json=<report>'],
      [...RUN, abs(reached), ...REPORTERS],
    ]);
    expect(result.invocations.flat()).not.toContain(abs(unrelated));
    expect(result.discovery).toEqual(['related', 'selected', '1', '1', '2']);
  });

  it('a reached setup file forces the whole-suite listing despite a reachable candidate, then runs exactly the listed selection', () => {
    const candidate = 'tests/unit/core/shared.test.ts';
    const listedA = 'tests/unit/core/shared.test.ts';
    const listedB = 'tests/unit/core/elsewhere.test.ts';
    source('src/core/shared.ts', 'export const shared = 1;\n');
    source(candidate, "import { shared } from '../../../src/core/shared.js';\nvoid shared;\n");
    source('tests/setup/env.ts', "import { shared } from '../../src/core/shared.js';\nvoid shared;\n");
    source(listedB, '\n');
    changed(['src/core/shared.ts']);
    const result = smoke({ FIXTURE_RELATED: `${listedA},${listedB}` });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Local smoke: related listing over the whole suite (the import scan found no candidate).');
    expect(result.invocations.map(shape)).toEqual([
      [...FILES_ONLY, '--json=<report>'],
      [...LIST, abs(listedA), abs(listedB), '--json=<report>'],
      [...RUN, abs(listedA), abs(listedB), ...REPORTERS],
    ]);
    expect(result.discovery).toEqual(['related', 'selected', '1', '2', '2']);
  });

  it.each([
    ['malformed', /^pre-push smoke: could not determine the affected test set from Vitest JSON \(Vitest list JSON is malformed: [^\n]+\) — refusing a reassuring local pass\.$/m],
    ['missing', /^pre-push smoke: could not determine the affected test set from Vitest JSON \(ENOENT: no such file or directory, open '[^'\n]+vitest-list\.json'\) — refusing a reassuring local pass\.$/m],
  ])('a %s second listing with exit 0 fails discovery with status 1, runs no test and reports one failure', (mode, warning) => {
    const reached = 'tests/unit/core/widget.test.ts';
    source('src/core/widget.ts', 'export function widget() { return 1; }\n');
    source(reached, "import { widget } from '../../../src/core/widget.js';\nwidget();\n");
    changed(['src/core/widget.ts']);
    const result = smoke({ FIXTURE_RELATED: reached, FIXTURE_CASE_LIST: mode });

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(warning);
    expect(result.invocations.map(shape)).toEqual([
      [...FILES_ONLY, abs(reached), '--json=<report>'],
      [...LIST, abs(reached), '--json=<report>'],
    ]);
    expect(result.invocations.some(args => args[1] === 'run')).toBe(false);
    expect(result.discoveryLines).toHaveLength(1);
    expect(result.discovery).toEqual(['related', 'discovery-failed', '1', '1', 'unavailable']);
  });
});
