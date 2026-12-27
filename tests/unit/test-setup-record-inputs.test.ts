/**
 * Guard for tests/setup/record-inputs.cjs and scripts/compare-test-inputs.mjs. The record is only worth something when
 * nothing a test read is missing from it, so each case runs the real file in a real Node program inside a small
 * stand-in checkout. A read, a "not there" or a started program that is lost here would later look like "unchanged".
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
// @ts-expect-error — .mjs script, no type declarations
import { compare, readRun, treeOf, whyRun } from '../../scripts/compare-test-inputs.mjs';
import { scrubbedEnv } from '../../src/localVerify/serviceSeams.js';
import { RECORD_INPUTS, withTestRunnerBound } from '../setup/test-runner-bound.config-eval.js';

type Grouped = Record<string, string[]>;
interface Line { v: number; file: string; tests: number; failed: number; seconds: number; always: string[]; programs: string[]; modules: Grouped; files: Grouped; missing: Grouped; folders: Grouped; trees: Grouped }

let checkout: string;
let preload: string;
beforeAll(() => {
  checkout = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'instar-record-inputs-')));
  preload = path.join(checkout, 'tests', 'setup', 'record-inputs.cjs');
  fs.mkdirSync(path.dirname(preload), { recursive: true });
  fs.copyFileSync(RECORD_INPUTS, preload);
  fs.mkdirSync(path.join(checkout, 'lib', 'deep'), { recursive: true });
  for (const name of ['sync', 'callback', 'promise', 'stream', 'url', 'looked', 'child']) fs.writeFileSync(path.join(checkout, 'lib', `${name}.txt`), name);
  fs.writeFileSync(path.join(checkout, 'lib', 'native.mjs'), 'export const native = true;');
  fs.writeFileSync(path.join(checkout, 'lib', 'child.cjs'), `
    const fs = require('node:fs');
    fs.readFileSync(__dirname + '/child.txt');
    fs.existsSync(__dirname + '/child-not-there.txt');
    console.log(JSON.stringify([process.env.NODE_OPTIONS ?? null, Object.keys(process.env).filter((name) => name.includes('INPUTS'))]));`);
});
afterAll(() => { SafeFsExecutor.safeRmSync(checkout, { recursive: true, force: true, operation: 'tests/unit/test-setup-record-inputs.test.ts:cleanup' }); });

let runs = 0;
/** Runs `body` as a test worker would: recorder first, the test runner's module list in place, one passed test. */
function record(body: string, setUp: (outDir: string) => void = () => {}): { status: number | null; stdout: string; stderr: string; line: Line | undefined } {
  const outDir = path.join(checkout, '..', `${path.basename(checkout)}-out`, String(++runs));
  fs.mkdirSync(path.dirname(outDir), { recursive: true });
  setUp(outDir);
  const file = path.join(checkout, `case-${runs}.test.mjs`);
  fs.writeFileSync(file, `
    import fs, { readFileSync } from 'node:fs';
    import { readFile, readdir } from 'node:fs/promises';
    import path from 'node:path';
    import { execFile, execFileSync, execSync, fork, spawn, spawnSync } from 'node:child_process';
    import { once } from 'node:events';
    import { Worker } from 'node:worker_threads';
    const lib = path.join(import.meta.dirname, 'lib');
    const modules = new Map([[import.meta.filename, {}]]);
    globalThis.__vitest_worker__ = { filepath: import.meta.filename, moduleCache: modules };
    ${body}
    globalThis[Symbol.for('instar.test.inputs')]?.finish({ tasks: [{ result: { state: 'pass' } }] });
    console.log('the test ended');`);
  const env: NodeJS.ProcessEnv = { ...process.env, INSTAR_TEST_INPUTS: outDir };
  delete env.LOCAL_VERIFY_PROGRESS_FILE;
  // Through env: in a run that is recorded itself, the outer recorder would else go into this program first and ours not start.
  const ended = spawnSync('/usr/bin/env', [process.execPath, '--require', preload, file], { cwd: checkout, env, encoding: 'utf8', timeout: 20_000 });
  let line: Line | undefined;
  try { line = readRun(fs.readFileSync(path.join(outDir, 'inputs.jsonl'), 'utf8')).get(path.basename(file)) as Line | undefined; } catch { /* no record */ }
  return { ...ended, line };
}
afterAll(() => { SafeFsExecutor.safeRmSync(`${checkout}-out`, { recursive: true, force: true, operation: 'tests/unit/test-setup-record-inputs.test.ts:cleanup' }); });

describe('what a test file read', () => {
  it('has every way of reading, looking and listing, in the test itself and in a Node program it starts', () => {
    const { status, stderr, stdout, line } = record(`
      readFileSync(lib + '/sync.txt');
      await new Promise((done) => fs.readFile(lib + '/callback.txt', done));
      await readFile('lib/promise.txt');
      await once(fs.createReadStream(lib + '/stream.txt').resume(), 'close');
      fs.statSync(new URL('./lib/url.txt', import.meta.url));
      fs.accessSync(lib + '/deep/../looked.txt');
      fs.existsSync(lib + '/not-there.txt');
      await readFile(lib + '/not-there-either.txt').catch(() => {});
      await readdir(lib);
      fs.readdirSync(lib + '/deep', { recursive: true });
      await import('./lib/native.mjs');
      await import('./lib/absent.mjs').catch(() => {});
      modules.set(lib + '/from-the-runner.ts?raw', {}).set('mock:' + lib + '/mocked.ts', {}).set('node:fs', {});
      fs.existsSync('/usr/bin');
      console.log(execFileSync(process.execPath, [lib + '/child.cjs'], { encoding: 'utf8', env: { PATH: '/usr/bin' } }).trim());`);
    expect(status, stderr).toBe(0);
    // The program saw none of the recording: neither the option nor a variable.
    expect(stdout.split('\n')[0]).toBe('[null,[]]');
    expect(line).toMatchObject({ tests: 1, failed: 0, always: [], programs: ['node'] });
    expect(line?.files.lib).toEqual(['callback.txt', 'child.txt', 'looked.txt', 'promise.txt', 'stream.txt', 'sync.txt', 'url.txt']);
    expect(line?.missing).toEqual({ lib: ['child-not-there.txt', 'not-there-either.txt', 'not-there.txt'] });
    expect(line?.folders).toEqual({ '.': ['lib'] });
    expect(line?.trees).toEqual({ lib: ['deep'] });
    expect(line?.modules.lib).toEqual(['absent.mjs', 'child.cjs', 'from-the-runner.ts', 'mocked.ts', 'native.mjs']);
    expect(JSON.stringify(line)).not.toMatch(/usr|\.\.\//);
  }, 30_000);

  it('says "always run" for everything it cannot see into: programs, a shell, threads, a Node program that goes on', () => {
    expect(record("spawnSync('/bin/ls', ['-d', lib]); await once(execFile('/usr/bin/true'), 'exit');").line)
      .toMatchObject({ always: ['program:ls', 'program:true'], programs: ['ls', 'true'] });
    expect(record("execSync('true');").line?.always).toEqual(['program:sh']);
    // Only the test runner's own count of the processors is left out, and only word for word.
    expect(record("await import('tinypool');", (outDir) => { fs.mkdirSync(outDir); if (!fs.existsSync(path.join(checkout, 'node_modules'))) fs.symlinkSync(path.join(path.dirname(RECORD_INPUTS), '..', '..', 'node_modules'), path.join(checkout, 'node_modules')); }).line).toMatchObject({ always: [], programs: [] });
    expect(record("try { execSync('sysctl -n hw.physicalcpu_max; true'); } catch {}").line?.always).toEqual(['program:sh']);
    expect(record("await once(new Worker('0', { eval: true }), 'exit');").line?.always).toEqual(['thread']);
    expect(record("await once(fork(lib + '/child.cjs', { stdio: 'ignore' }), 'exit');").line).toMatchObject({ always: [], missing: { lib: ['child-not-there.txt'] } });
    expect(record("spawn(process.execPath, ['-e', 'setTimeout(() => {}, 1500)'], { stdio: 'ignore' }).unref();").line?.always).toHaveLength(1);
    expect(record("fs.symlinkSync(lib, lib + '-link');").line?.always).toEqual(['link-into-checkout']);
  }, 60_000);

  it('a fault of the recorder never reaches the test: no line, or a line that says so', () => {
    const noFolder = record("readFileSync(lib + '/sync.txt');", (outDir) => fs.writeFileSync(outDir, 'a file where the folder should be'));
    expect(noFolder).toMatchObject({ status: 0, stderr: '', stdout: 'the test ended\n', line: undefined });
    const noModuleList = record('globalThis.__vitest_worker__.moduleCache = null;');
    expect(noModuleList).toMatchObject({ status: 0, stderr: '', stdout: 'the test ended\n', line: { always: ['recorder-fault'] } });
  }, 60_000);

  it('is loaded only when a run asks for it, and a Local Verify run passes the question on', () => {
    expect(scrubbedEnv({ INSTAR_TEST_INPUTS: checkout })).toEqual({ INSTAR_TEST_INPUTS: checkout });
    const saved = [process.env.INSTAR_TEST_INPUTS, process.env.LOCAL_VERIFY_PROGRESS_FILE];
    const execArgv = () => JSON.stringify((withTestRunnerBound('unit', {}) as { test?: Record<string, unknown> }).test?.poolOptions ?? {});
    try {
      delete process.env.INSTAR_TEST_INPUTS;
      expect(execArgv()).not.toContain('record-inputs');
      process.env.INSTAR_TEST_INPUTS = checkout;
      for (const progress of [undefined, path.join(checkout, 'progress.json')]) {
        if (progress === undefined) delete process.env.LOCAL_VERIFY_PROGRESS_FILE; else process.env.LOCAL_VERIFY_PROGRESS_FILE = progress;
        expect(execArgv()).toContain(JSON.stringify(['--require', RECORD_INPUTS]).slice(1, -1));
      }
    } finally {
      for (const [at, name] of ['INSTAR_TEST_INPUTS', 'LOCAL_VERIFY_PROGRESS_FILE'].entries()) {
        if (saved[at] === undefined) delete process.env[name]; else process.env[name] = saved[at];
      }
    }
  });
});

describe('which test files would have been left out', () => {
  const old = ['lib/a.ts', 'lib/routes/one.ts', 'lib/routes/deep/x.ts', 'tests/t.test.ts'];
  const line = (more: Partial<Line> = {}): Line => ({
    v: 1, file: 'tests/t.test.ts', tests: 1, failed: 0, seconds: 2, always: [], programs: [],
    modules: { tests: ['t.test.ts'], lib: ['a.ts'] }, files: {}, missing: {}, folders: {}, trees: {}, ...more,
  });
  const change = (changes: [string, string][], everyTest?: string) => ({
    changes, everyTest, oldTree: treeOf(old),
    newTree: treeOf([...old.filter((file) => !changes.some(([s, f]) => s === 'D' && f === file)), ...changes.filter(([s]) => s === 'A').map(([, f]) => f)]),
  });

  it.each<[string, Partial<Line>, [string, string][], string | null]>([
    ['nothing it read', {}, [['M', 'lib/routes/one.ts']], null],
    ['a module', {}, [['M', 'lib/a.ts']], 'changed:lib/a.ts'],
    ['a new file that an import could now mean', {}, [['A', 'lib/a.js']], 'other-file-of-this-name:lib/a.ts'],
    ['a file it looked for in vain', { missing: { lib: ['b.json'] } }, [['A', 'lib/b.json']], 'now-there:lib/b.json'],
    // A test that lists a folder and reads each file in it as text, as the storage error ratchet does.
    ['a file read as text', { folders: { lib: ['routes'] }, files: { 'lib/routes': ['one.ts'] } }, [['M', 'lib/routes/one.ts']], 'changed:lib/routes/one.ts'],
    ['a new file in a listed folder', { folders: { lib: ['routes'] } }, [['A', 'lib/routes/two.ts']], 'folder:lib/routes'],
    ['a file below a listed folder, whose names stay', { folders: { lib: ['routes'] } }, [['A', 'lib/routes/deep/y.ts']], null],
    ['a file below a folder read as a whole', { trees: { lib: ['routes'] } }, [['M', 'lib/routes/deep/x.ts']], 'folder:lib/routes'],
    ['nothing, but it read a built file', { files: { dist: ['a.js'] } }, [], 'not-in-the-commit:dist/a.js'],
    ['nothing, but it started a program', { always: ['program:git'] }, [], 'program:git'],
    ['nothing, but it was red', { failed: 1 }, [], 'was-red'],
  ])('%s changed', (_name, more, changes, why) => {
    expect(whyRun(line(more), change(changes))).toBe(why);
  });

  it('runs a file without a record, and names a file that would have been kept although it was red', () => {
    expect(whyRun(undefined, change([]))).toBe('no-record');
    expect(whyRun(line(), change([], 'vitest.config.ts'))).toBe('for-every-test:vitest.config.ts');
    const text = JSON.stringify(line());
    expect(readRun(`${text}\n${text}\n`).get('tests/t.test.ts')?.always).toEqual(['ran-twice']);
    const run = (failed: number, red: string[] = []) => compare({ before: readRun(text), after: readRun(JSON.stringify(line({ failed }))), red: new Set(red), ...change([['M', 'lib/routes/one.ts']]) });
    expect(run(0)).toMatchObject({ kept: [{ file: 'tests/t.test.ts', alike: true }], wrong: [] });
    expect(run(1).wrong).toMatchObject([{ file: 'tests/t.test.ts' }]);
    expect(run(0, ['tests/t.test.ts']).wrong).toHaveLength(1);
  });
});
