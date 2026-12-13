import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import Reporter, { FILE_CAUSES_MAX, FILE_CAUSES_SUFFIX, PROGRESS_MAX_FILES, fileCausesOf, readFileCauses, readProgress, readTaskUpdateTimeouts, readUnhandledErrors } from '../../../src/localVerify/unhandledErrorsReporter.js';

// Deadline forensics (throughput brainstorm 2026-11-12 E2): the lane reporter keeps a snapshot
// of the files still running, so a deadline kill can name them.
describe('lane reporter — in-flight progress snapshot', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-progress-'));
  let n = 0;
  let out = '';
  beforeEach(() => { out = path.join(dir, `integration-${++n}.progress.json`); });
  const prev = process.env.LOCAL_VERIFY_PROGRESS_FILE;
  afterEach(() => {
    if (prev === undefined) delete process.env.LOCAL_VERIFY_PROGRESS_FILE; else process.env.LOCAL_VERIFY_PROGRESS_FILE = prev;
  });
  const ctx = (tasks: Record<string, object>) => ({ state: { idMap: new Map(Object.entries(tasks)) } });

  it('lists a started file until its file task finishes, then counts it finished', () => {
    process.env.LOCAL_VERIFY_PROGRESS_FILE = out;
    const r = new Reporter();
    r.onInit(ctx({
      f1: { type: 'suite', filepath: '/run/tests/integration/slow.test.ts' },
      t1: { type: 'test', file: { filepath: '/run/tests/integration/slow.test.ts' } },
      f2: { type: 'suite', filepath: '/run/tests/integration/fast.test.ts' },
    }));
    r.onTaskUpdate([['t1', { state: 'run' }, {}], ['f2', { state: 'run' }, {}]]);
    let p = readProgress(fs.readFileSync(out, 'utf8'), '/run', Date.now());
    expect(p?.running.map((x) => x.file).sort()).toEqual(['tests/integration/fast.test.ts', 'tests/integration/slow.test.ts']);
    expect(p?.finishedFiles).toBe(0);
    // The fast file's file task passes; the snapshot is throttled, so force a later write.
    (r as unknown as { lastWrite: number }).lastWrite = 0;
    r.onTaskUpdate([['f2', { state: 'pass' }, {}]]);
    p = readProgress(fs.readFileSync(out, 'utf8'), '/run', Date.now());
    expect(p?.running.map((x) => x.file)).toEqual(['tests/integration/slow.test.ts']);
    expect(p?.finishedFiles).toBe(1);
  });

  it('the end of the process writes a last snapshot outside the throttle: nothing running, every started file finished', () => {
    process.env.LOCAL_VERIFY_PROGRESS_FILE = out;
    const prevErr = process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
    delete process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
    try {
      const r = new Reporter();
      r.onInit(ctx({
        f1: { type: 'suite', filepath: '/run/tests/e2e/a.test.ts' },
        f2: { type: 'suite', filepath: '/run/tests/e2e/b.test.ts' },
      }));
      r.onTaskUpdate([['f1', { state: 'run' }, {}], ['f2', { state: 'run' }, {}]]);
      // Both finish inside the throttle window: the snapshot on disk still lists them as running.
      r.onTaskUpdate([['f1', { state: 'pass' }, {}]]);
      let p = readProgress(fs.readFileSync(out, 'utf8'), '/run', Date.now());
      expect(p?.running).toHaveLength(2);
      expect(p?.finishedFiles).toBe(0);
      r.onFinished([], []);
      p = readProgress(fs.readFileSync(out, 'utf8'), '/run', Date.now());
      expect(p?.running).toEqual([]);
      expect(p?.finishedFiles).toBe(2); // b never reported its own end; the process ending ends it
    } finally {
      if (prevErr === undefined) delete process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE; else process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE = prevErr;
    }
  });

  it('the end of the process writes no progress file without the env variable', () => {
    delete process.env.LOCAL_VERIFY_PROGRESS_FILE;
    const prevErr = process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
    delete process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
    try {
      const r = new Reporter();
      r.onInit(ctx({}));
      expect(() => r.onFinished([], [])).not.toThrow();
      expect(fs.existsSync(out)).toBe(false);
    } finally {
      if (prevErr === undefined) delete process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE; else process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE = prevErr;
    }
  });

  it('writes nothing without the env variable, and never throws on unknown task ids', () => {
    delete process.env.LOCAL_VERIFY_PROGRESS_FILE;
    const r = new Reporter();
    r.onInit(ctx({}));
    expect(() => r.onTaskUpdate([['nope', { state: 'run' }, {}], 'garbage'])).not.toThrow();
    expect(fs.existsSync(out)).toBe(false);
  });

  it('readProgress: malformed is null (unknown), and the list is bounded', () => {
    expect(readProgress(null, '/run', 0)).toBeNull();
    expect(readProgress('{', '/run', 0)).toBeNull();
    expect(readProgress(JSON.stringify({ v: 2, running: [], finishedFiles: 0 }), '/run', 0)).toBeNull();
    const many = Array.from({ length: 30 }, (_, i) => ({ file: `/run/tests/x${i}.test.ts`, startedAt: 0 }));
    const p = readProgress(JSON.stringify({ v: 1, writtenAt: 0, finishedFiles: 3, running: many }), '/run', 61_000);
    expect(p?.running).toHaveLength(PROGRESS_MAX_FILES);
    expect(p?.running[0]).toEqual({ file: 'tests/x0.test.ts', seconds: 61 });
  });
});

// 2026-12-12 main checks: two e2e files went red with every test passed and no message, because
// vitest's JSON report carries only the file's own error. The lane reporter now names the cause.
describe('lane reporter — causes the JSON report leaves out', () => {
  const ok = { type: 'test', result: { state: 'pass' } };
  it('names a hook error inside a describe on a red file whose tests all passed', () => {
    const files = [{
      type: 'suite', filepath: '/run/tests/e2e/a.test.ts', result: { state: 'fail' },
      tasks: [{ type: 'suite', name: 'lifecycle', result: { state: 'fail', errors: [{ name: 'Error', message: 'server did not stop\n    at x' }] }, tasks: [ok] }],
    }];
    expect(fileCausesOf(files, [])).toEqual([{ file: '/run/tests/e2e/a.test.ts', cause: 'hook or suite error in "lifecycle": Error: server did not stop' }]);
  });
  it('names an unhandled error vitest attributed to a file; skips passing files and files with a failed test', () => {
    const files = [
      { type: 'suite', filepath: '/run/tests/a.test.ts', result: { state: 'pass' }, tasks: [ok] },
      { type: 'suite', filepath: '/run/tests/b.test.ts', result: { state: 'fail' }, tasks: [{ type: 'test', result: { state: 'fail' } }] },
    ];
    const errors = [{ name: 'TypeError', message: 'x is undefined', type: 'Unhandled Rejection', VITEST_TEST_PATH: 'tests/c.test.ts' }, { message: 'no file' }];
    expect(fileCausesOf(files, errors)).toEqual([{ file: 'tests/c.test.ts', cause: 'Unhandled Rejection: TypeError: x is undefined' }]);
  });
  it('a red file with no error anywhere says so; output is bounded', () => {
    expect(fileCausesOf([{ type: 'suite', filepath: '/run/tests/a.test.ts', result: { state: 'fail' }, tasks: [ok] }], []))
      .toEqual([{ file: '/run/tests/a.test.ts', cause: 'no error on the file or any suite' }]);
    const many = Array.from({ length: 20 }, (_, i) => ({ message: 'y'.repeat(1000), VITEST_TEST_PATH: `tests/${i}.test.ts` }));
    const out = fileCausesOf([], many);
    expect(out).toHaveLength(FILE_CAUSES_MAX);
    expect(out.every((c) => c.cause.length <= 240)).toBe(true);
  });
  it('readFileCauses: root-relative map, first cause per file; null when unknown, empty when none', () => {
    const text = JSON.stringify({ v: 1, complete: true, fileCauses: [
      { file: '/run/tests/a.test.ts', cause: 'first' }, { file: 'tests/a.test.ts', cause: 'second' }, { file: 'tests/b.test.ts', cause: 'b' }] });
    expect([...readFileCauses(text, '/run')!.causes]).toEqual([['tests/a.test.ts', 'first'], ['tests/b.test.ts', 'b']]);
    expect(readFileCauses(text, '/run')!.complete).toBe(true);
    expect(readFileCauses(JSON.stringify({ v: 1, complete: true, fileCauses: [] }), '/run')).toEqual({ causes: new Map(), complete: true });
    expect(readFileCauses(JSON.stringify({ v: 1, fileCauses: [] }), '/run')!.complete).toBe(false);
    expect(readFileCauses(JSON.stringify({ v: 1, unhandledErrors: 0, messages: [] }), '/run')).toBeNull();
    expect(readFileCauses(null, '/run')).toBeNull();
    expect(readFileCauses('{', '/run')).toBeNull();
  });
  it('a real cause wins over the placeholder for the same file (an unhandled error tied to a red file with no suite error)', () => {
    const files = [{ type: 'suite', filepath: '/run/tests/e2e/a.test.ts', result: { state: 'fail' }, tasks: [ok] }];
    const errors = [{ name: 'Error', message: 'late socket', type: 'Unhandled Rejection', VITEST_TEST_PATH: 'tests/e2e/a.test.ts' }];
    expect(fileCausesOf(files, errors)).toEqual([{ file: 'tests/e2e/a.test.ts', cause: 'Unhandled Rejection: Error: late socket' }]);
  });
  it('leaves out a path over the length cap instead of cutting it, and says the list is incomplete', () => {
    const seen = { complete: true };
    const out = fileCausesOf([], [{ message: 'x', VITEST_TEST_PATH: `tests/${'d/'.repeat(800)}a.test.ts` }, { message: 'y', VITEST_TEST_PATH: 'tests/b.test.ts' }], seen);
    expect(out).toEqual([{ file: 'tests/b.test.ts', cause: 'Unhandled error: y' }]);
    expect(seen.complete).toBe(false);
  });
  it('causes go to their own file: the errors file is unchanged and still read as a worker RPC timeout under saturation', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-causes-'));
    const errFile = path.join(dir, 'unit.errors.json');
    const prevErr = process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
    const prevProg = process.env.LOCAL_VERIFY_PROGRESS_FILE;
    process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE = errFile;
    delete process.env.LOCAL_VERIFY_PROGRESS_FILE;
    try {
      const timeout = { message: '[vitest-worker]: Timeout calling "onTaskUpdate"' };
      // Ten long paths (left out) and twelve distinct valid ones (ten kept, two over the entry cap).
      const red = (filepath: string) => ({ type: 'suite', filepath, result: { state: 'fail', errors: [{ message: 'y'.repeat(1000) }] }, tasks: [ok] });
      const many = [
        ...Array.from({ length: 10 }, (_, i) => red(`/run/${'p'.repeat(1500)}/${i}.test.ts`)),
        ...Array.from({ length: 12 }, (_, i) => red(`/run/tests/v${i}.test.ts`)),
      ];
      const r = new Reporter();
      r.onFinished(many, [timeout]);
      const errorsText = fs.readFileSync(errFile, 'utf8');
      expect(JSON.parse(errorsText)).toEqual({ v: 1, unhandledErrors: 1, messages: [timeout.message] });
      expect(readTaskUpdateTimeouts(errorsText)).toBe(1);
      expect(readUnhandledErrors(errorsText)).toBe(1);
      const causes = readFileCauses(fs.readFileSync(`${errFile}${FILE_CAUSES_SUFFIX}`, 'utf8'), '/run');
      expect([...causes!.causes.keys()]).toEqual(Array.from({ length: FILE_CAUSES_MAX }, (_, i) => `tests/v${i}.test.ts`));
      expect(causes!.complete).toBe(false);
    } finally {
      if (prevErr === undefined) delete process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE; else process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE = prevErr;
      if (prevProg === undefined) delete process.env.LOCAL_VERIFY_PROGRESS_FILE; else process.env.LOCAL_VERIFY_PROGRESS_FILE = prevProg;
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/localVerify/unhandledErrorsReporter-progress.test.ts:cleanup' });
    }
  });
});
