// safe-fs-allow: test fixture cleanup through SafeFsExecutor.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { realSeams } from '../../../src/localVerify/orchestratorSeams.js';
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
  function memFs(files: Record<string, string>) {
    const store = new Map(Object.entries(files));
    const writes: Array<{ p: string; mode?: number; flag?: string }> = [];
    const removed: string[] = [];
    return {
      store, writes, removed,
      exists: (p: string) => store.has(p),
      mkdirp: () => {},
      writeFile: (p: string, data: string, o?: { mode: number; flag: 'wx' }) => {
        if (store.has(p)) throw new Error('exists');
        store.set(p, data); writes.push({ p, mode: o?.mode, flag: o?.flag });
      },
      readFile: (p: string) => store.get(p) ?? null,
      size: (p: string) => (store.has(p) ? Buffer.byteLength(store.get(p)!) : null),
      removeTree: async (p: string) => { removed.push(p); for (const k of [...store.keys()]) if (k.startsWith(p + '/')) store.delete(k); },
    };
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
    expect(out.skipped[0]).toMatch(/^big\.json: \d+ bytes, over /);
    expect(out.skipped[1]).toMatch(/^d\.json: total would pass /);
  });
});
