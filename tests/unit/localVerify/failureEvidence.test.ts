// safe-fs-allow: test fixture cleanup through SafeFsExecutor.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { realSeams, readRegularBounded } from '../../../src/localVerify/orchestratorSeams.js';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { FailureEvidence, FAILURE_EVIDENCE_BYTES, keepRawReports, RAW_REPORTS_DIR, RAW_REPORT_MAX_BYTES, RAW_REPORTS_TOTAL_BYTES } from '../../../src/localVerify/failureEvidence.js';
import { parseVitestJson } from '../../../src/localVerify/laneReport.js';

function report(message: string, collection = false) {
  return parseVitestJson(JSON.stringify({ testResults: [{
    name: '/run/tests/e2e/job-launch.test.ts', status: 'failed',
    message: collection ? message : '',
    assertionResults: collection ? [] : [{ status: 'failed', fullName: 'waits for complete argv', failureMessages: [message] }],
  }] }), '/run');
}

describe('bounded failed verification evidence', () => {
  it('discloses a failed assertion whose name exceeded the parser limit', () => {
    const parsed = parseVitestJson(JSON.stringify({ testResults: [{ name: '/run/tests/unit/a.test.ts', status: 'failed', message: '', assertionResults: [
      { status: 'failed', fullName: 'known test', failureMessages: ['expected false'] },
      { status: 'failed', fullName: 'x'.repeat(301), failureMessages: ['omitted name'] },
    ] }] }), '/run');
    const evidence = new FailureEvidence();
    evidence.capture('unit', parsed);
    const result = JSON.parse(evidence.serialize());
    expect(result.truncated).toBe(true);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0].test).toBe('known test');
  });

  it('writes a private artifact and refuses an existing symlink through the real filesystem seam', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-evidence-'));
    try {
      const seam = realSeams(() => {}, dir).fs;
      const target = path.join(dir, 'diagnostic.json');
      seam.writeFile(target, '{}', { mode: 0o600, flag: 'wx' });
      expect(fs.statSync(target).mode & 0o777).toBe(0o600);
      const link = path.join(dir, 'link.json');
      fs.symlinkSync(target, link);
      expect(() => seam.writeFile(link, 'changed', { mode: 0o600, flag: 'wx' })).toThrow();
      expect(fs.readFileSync(target, 'utf8')).toBe('{}');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'failureEvidence.test.ts' });
    }
  });

  it('retains the actual assertion even after the parsed report is later changed', () => {
    const evidence = new FailureEvidence();
    const parsed = report('AssertionError: expected argv to contain --model');
    evidence.capture('e2e', parsed);
    parsed.files.clear();
    expect(JSON.parse(evidence.serialize())).toMatchObject({ truncated: false, failures: [{
      lane: 'e2e', file: 'tests/e2e/job-launch.test.ts', test: 'waits for complete argv',
      message: 'AssertionError: expected argv to contain --model',
    }] });
  });

  it('keeps collection errors that have no named failed assertion', () => {
    const evidence = new FailureEvidence();
    evidence.capture('integration', report('Error: import failed', true));
    expect(JSON.parse(evidence.serialize()).failures[0].message).toContain('import failed');
  });

  it('bounds the complete UTF-8 JSON and discloses omitted evidence', () => {
    const evidence = new FailureEvidence();
    for (let i = 0; i < 100; i++) evidence.capture('unit', report('🚀'.repeat(4000)));
    const text = evidence.serialize();
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(FAILURE_EVIDENCE_BYTES);
    const result = JSON.parse(text);
    expect(result.truncated).toBe(true);
    expect(result.failures.length).toBeGreaterThan(0);
  });

  it('keeps a unit exit even when named failures have filled the artifact', () => {
    const evidence = new FailureEvidence();
    for (let i = 0; i < 100; i++) evidence.capture('e2e', report('x'.repeat(1000)));
    const initialCount = JSON.parse(evidence.serialize()).failures.length;
    evidence.captureUnitExit({ step: 'unit', status: null, signal: 'SIGKILL', stdout: '', stderr: 'x'.repeat(3000) + 'worker stopped' }, null);
    const text = evidence.serialize();
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(FAILURE_EVIDENCE_BYTES);
    expect(JSON.parse(text).failures.length).toBeLessThan(initialCount);
    expect(JSON.parse(text)).toMatchObject({
      truncated: true,
      processFailures: [{ step: 'unit', status: null, signal: 'SIGKILL', stderr: expect.stringMatching(/worker stopped$/) }],
    });
  });

  it('does not retain successful test output', () => {
    const evidence = new FailureEvidence();
    evidence.capture('unit', parseVitestJson(JSON.stringify({ testResults: [{
      name: '/run/tests/unit/pass.test.ts', status: 'passed', message: '',
      assertionResults: [{ status: 'passed', fullName: 'passes' }],
    }] }), '/run'));
    expect(JSON.parse(evidence.serialize()).failures).toEqual([]);
  });
});

describe('raw lane reports kept beside a red run (Studio main 1680e43f, 2026-12-05)', () => {
  function memFs(files: Record<string, string>, opts: { notRegular?: string[]; noReader?: boolean } = {}) {
    const store = new Map(Object.entries(files));
    const writes: Array<{ p: string; mode?: number; flag?: string }> = [];
    const removed: string[] = [];
    const reads: string[] = [];
    const fsm = {
      store, writes, removed, reads,
      exists: (p: string) => store.has(p) || (opts.notRegular ?? []).includes(p),
      mkdirp: () => {},
      writeFile: (p: string, data: string | Uint8Array, o?: { mode: number; flag: 'wx' }) => {
        if (store.has(p)) throw new Error('exists');
        store.set(p, typeof data === 'string' ? data : Buffer.from(data).toString('utf-8')); writes.push({ p, mode: o?.mode, flag: o?.flag });
      },
      removeTree: async (p: string) => { removed.push(p); for (const k of [...store.keys()]) if (k.startsWith(p + '/')) store.delete(k); },
      readRegularBounded: (p: string, max: number) => {
        reads.push(p);
        if ((opts.notRegular ?? []).includes(p)) return { skipped: 'not-regular' as const };
        const t = store.get(p);
        if (t === undefined) return { skipped: 'unreadable' as const };
        const data = Buffer.from(t);
        return data.byteLength > max ? { skipped: 'over' as const } : { data, bytes: data.byteLength };
      },
    };
    if (opts.noReader) delete (fsm as { readRegularBounded?: unknown }).readRegularBounded;
    return fsm;
  }
  it('copies the reports that exist, private and write-once, and skips absent ones', async () => {
    const fsm = memFs({ '/r/e2e.json': '{"testResults":[]}', '/r/e2e.errors.json': '[]' });
    const out = await keepRawReports(fsm, '/run', ['/r/e2e.json', '/r/e2e.errors.json', '/r/unit.json', '/r/e2e.json']);
    expect(out).toMatchObject({ dir: `/run/${RAW_REPORTS_DIR}`, kept: 2, skipped: [] });
    expect(fsm.store.get(`/run/${RAW_REPORTS_DIR}/e2e.json`)).toBe('{"testResults":[]}');
    expect(fsm.writes.every((w) => w.mode === 0o600 && w.flag === 'wx')).toBe(true);
    expect(fsm.removed).toEqual([`/run/${RAW_REPORTS_DIR}`]);
  });
  it('leaves out one report over the per-file limit and stops at the total limit, naming each', async () => {
    const big = 'x'.repeat(RAW_REPORT_MAX_BYTES + 1);
    const part = 'y'.repeat(7 * 1024 * 1024); // under the per-file limit; three fit the total, a fourth does not
    expect(part.length).toBeLessThan(RAW_REPORT_MAX_BYTES);
    expect(3 * part.length).toBeLessThanOrEqual(RAW_REPORTS_TOTAL_BYTES);
    expect(4 * part.length).toBeGreaterThan(RAW_REPORTS_TOTAL_BYTES);
    const fsm = memFs({ '/r/big.json': big, '/r/a.json': part, '/r/b.json': part, '/r/c.json': part, '/r/d.json': part });
    const out = await keepRawReports(fsm, '/run', ['/r/big.json', '/r/a.json', '/r/b.json', '/r/c.json', '/r/d.json']);
    expect(out.kept).toBe(3);
    expect(out.bytes).toBeLessThanOrEqual(RAW_REPORTS_TOTAL_BYTES);
    expect(out.skipped).toHaveLength(2);
    expect(out.skipped[0]).toBe(`big.json: over ${RAW_REPORT_MAX_BYTES} bytes`);
    expect(out.skipped[1]).toMatch(/^d\.json: total would pass /);
  });
  it('skips a non-regular source, and reads nothing at all without the bounded reader', async () => {
    const fsm = memFs({ '/r/a.json': '{}' }, { notRegular: ['/r/fifo.json'] });
    const out = await keepRawReports(fsm, '/run', ['/r/fifo.json', '/r/a.json']);
    expect(out.kept).toBe(1);
    expect(out.skipped).toEqual(['fifo.json: not-regular']);
    const none = memFs({ '/r/a.json': '{}' }, { noReader: true });
    const out2 = await keepRawReports(none, '/run', ['/r/a.json']);
    expect(out2).toMatchObject({ kept: 0, skipped: ['a.json: no bounded reader'] });
    expect(none.reads).toEqual([]);
  });
  it('asks the reader for no more than the room left under the total', async () => {
    const part = 'y'.repeat(7 * 1024 * 1024);
    const fsm = memFs({ '/r/a.json': part, '/r/b.json': part, '/r/c.json': part, '/r/d.json': '{}' });
    const asked: number[] = [];
    const read = fsm.readRegularBounded;
    fsm.readRegularBounded = (p: string, max: number) => { asked.push(max); return read(p, max); };
    const out = await keepRawReports(fsm, '/run', ['/r/a.json', '/r/b.json', '/r/c.json', '/r/d.json']);
    // 24 MB room: 8, 8, then 10 MB left (still capped at 8), then 3 MB left for the last one.
    expect(asked).toEqual([RAW_REPORT_MAX_BYTES, RAW_REPORT_MAX_BYTES, RAW_REPORT_MAX_BYTES, RAW_REPORTS_TOTAL_BYTES - 3 * part.length]);
    expect(out.kept).toBe(4);
    expect(out.bytes).toBeLessThanOrEqual(RAW_REPORTS_TOTAL_BYTES);
  });
});

describe('bounded regular-file reader (real filesystem)', () => {
  function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'lv-bounded-')); }
  function cleanup(dir: string) { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'failureEvidence.test.ts' }); }
  it('reads a regular file within the limit and judges the limit on bytes read', () => {
    const dir = tmp();
    try {
      const f = path.join(dir, 'r.json');
      fs.writeFileSync(f, 'x'.repeat(100));
      expect(readRegularBounded(f, 100)).toEqual({ data: Buffer.from('x'.repeat(100)), bytes: 100 });
      expect(readRegularBounded(f, 99)).toEqual({ skipped: 'over' });
      fs.appendFileSync(f, 'more'); // grew after an earlier look: still judged on what is read now
      expect(readRegularBounded(f, 100)).toEqual({ skipped: 'over' });
    } finally { cleanup(dir); }
  });
  it('refuses a FIFO at once, a directory, and a symlink', () => {
    const dir = tmp();
    try {
      const fifo = path.join(dir, 'fifo.json');
      execFileSync('mkfifo', [fifo]);
      const t0 = Date.now();
      expect(readRegularBounded(fifo, 1024)).toEqual({ skipped: 'not-regular' });
      expect(Date.now() - t0).toBeLessThan(2000);
      expect(readRegularBounded(dir, 1024)).toEqual({ skipped: 'not-regular' });
      const target = path.join(dir, 'real.json');
      fs.writeFileSync(target, '{}');
      const link = path.join(dir, 'link.json');
      fs.symlinkSync(target, link);
      expect(readRegularBounded(link, 1024)).toEqual({ skipped: 'unreadable' });
      expect(readRegularBounded(path.join(dir, 'absent.json'), 1024)).toEqual({ skipped: 'unreadable' });
    } finally { cleanup(dir); }
  });
  it('a FIFO among the run reports never stalls keeping the others', async () => {
    const dir = tmp();
    try {
      const reports = path.join(dir, 'reports');
      const run = path.join(dir, 'run');
      fs.mkdirSync(reports); fs.mkdirSync(run);
      execFileSync('mkfifo', [path.join(reports, 'e2e.errors.json')]);
      fs.writeFileSync(path.join(reports, 'e2e.json'), '{"testResults":[]}');
      const seam = {
        exists: (p: string) => fs.existsSync(p),
        mkdirp: (p: string) => { fs.mkdirSync(p, { recursive: true }); },
        writeFile: (p: string, d: string | Uint8Array, o?: { mode: number; flag: 'wx' }) => { fs.writeFileSync(p, d, o); },
        removeTree: async () => {},
        readRegularBounded,
      };
      const out = await keepRawReports(seam, run, [path.join(reports, 'e2e.errors.json'), path.join(reports, 'e2e.json')]);
      expect(out).toMatchObject({ kept: 1, skipped: ['e2e.errors.json: not-regular'] });
      expect(fs.readFileSync(path.join(run, RAW_REPORTS_DIR, 'e2e.json'), 'utf8')).toBe('{"testResults":[]}');
      expect(fs.statSync(path.join(run, RAW_REPORTS_DIR, 'e2e.json')).mode & 0o777).toBe(0o600);
    } finally { cleanup(dir); }
  });
  it('keeps a report cut inside a UTF-8 character byte for byte: same bytes, same digest, true count at the limit', async () => {
    const dir = tmp();
    try {
      const reports = path.join(dir, 'reports');
      const run = path.join(dir, 'run');
      fs.mkdirSync(reports); fs.mkdirSync(run);
      const raw = Buffer.from([0x61, 0x62, 0xc3]); // "ab" then the first byte of a two-byte character
      const src = path.join(reports, 'unit.json');
      fs.writeFileSync(src, raw);
      // The reader at exactly the limit returns the bytes untouched; one byte less is over.
      const at = readRegularBounded(src, 3);
      expect(at).toEqual({ data: raw, bytes: 3 });
      expect(readRegularBounded(src, 2)).toEqual({ skipped: 'over' });
      const seam = {
        exists: (p: string) => fs.existsSync(p),
        mkdirp: (p: string) => { fs.mkdirSync(p, { recursive: true }); },
        writeFile: (p: string, d: string | Uint8Array, o?: { mode: number; flag: 'wx' }) => { fs.writeFileSync(p, d, o); },
        removeTree: async () => {},
        readRegularBounded,
      };
      const out = await keepRawReports(seam, run, [src]);
      const saved = fs.readFileSync(path.join(run, RAW_REPORTS_DIR, 'unit.json'));
      expect(saved.equals(raw)).toBe(true); // not ef bf bd: never decoded and re-encoded
      const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex');
      expect(digest(saved)).toBe(digest(raw));
      expect(out).toMatchObject({ kept: 1, bytes: 3, skipped: [] });
    } finally { cleanup(dir); }
  });
});
