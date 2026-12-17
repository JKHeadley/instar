import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  CAUSES_FILE_MAX_BYTES, FailureEvidence, keepRawReports, OVERSIZE_SUMMARIES_MAX, OVERSIZE_SUMMARY_MAX_BYTES, OVERSIZE_SUMMARY_SUFFIX,
  RAW_REPORT_MAX_BYTES, RAW_REPORTS_DIR, RAW_REPORTS_TOTAL_BYTES, summarizeOversizeReport,
} from '../../../src/localVerify/failureEvidence.js';
import type { FileCounts, ParsedLaneReport } from '../../../src/localVerify/laneReport.js';

const counts = (over: Partial<FileCounts> = {}): FileCounts => ({ passed: 1, failed: 0, skipped: 0, todo: 0, ...over });
const parsed = (entries: Array<[string, FileCounts]>): ParsedLaneReport => ({ files: new Map(entries) });
/** Every file of the report is assigned to it (the usual lane case). */
const all = (r: ParsedLaneReport): Set<string> => new Set(r.files.keys());
const summarize = (entries: Array<[string, FileCounts]>, trusted?: readonly string[]) => { const r = parsed(entries); return summarizeOversizeReport(r, trusted ? new Set(trusted) : all(r)); };
const lineBytes = (v: unknown): number => Buffer.byteLength(JSON.stringify(v)) + 1;

function memFs(files: Record<string, string>, failWrite?: (p: string) => boolean) {
  const store = new Map(Object.entries(files));
  const reads: string[] = [];
  return {
    store, reads,
    exists: (p: string) => store.has(p),
    mkdirp: () => {},
    writeFile: (p: string, data: string | Uint8Array) => {
      if (failWrite?.(p)) { store.set(p, 'partial'); throw new Error('injected write fault'); }
      if (store.has(p)) throw new Error('exists');
      store.set(p, typeof data === 'string' ? data : Buffer.from(data).toString('utf-8'));
    },
    removeTree: async (p: string) => { for (const k of [...store.keys()]) if (k.startsWith(p + '/')) store.delete(k); },
    readRegularBounded: (p: string, max: number) => {
      reads.push(p);
      const t = store.get(p);
      if (t === undefined) return { skipped: 'unreadable' as const };
      const data = Buffer.from(t);
      return data.byteLength > max ? { skipped: 'over' as const } : { data, bytes: data.byteLength };
    },
  };
}

describe('bounded summary of an oversize raw lane report', () => {
  it('lists failed files first with counts only, then the slowest files, and the totals', () => {
    const s = summarize(([
      ['tests/unit/a.test.ts', counts({ passed: 3, ms: 1200.4 })],
      ['tests/unit/b.test.ts', counts({ passed: 2, failed: 1, ms: 40, message: 'secret-looking text', failedTests: [{ name: 'n', line: 'l', full: 'f' }] })],
      ['tests/unit/c.test.ts', counts({ passed: 0, failed: 0, fileLevelFailure: true, message: 'import error' })],
    ]));
    expect(s.totals).toEqual({ files: 3, passed: 5, failed: 1, skipped: 0, todo: 0, timedFiles: 2, timedMs: 1240 });
    expect(s.failedFiles).toEqual([
      { file: 'tests/unit/b.test.ts', passed: 2, failed: 1, skipped: 0, todo: 0, ms: 40 },
      { file: 'tests/unit/c.test.ts', passed: 0, failed: 0, skipped: 0, todo: 0, fileLevelFailure: true },
    ]);
    expect(s.slowestFiles).toEqual([{ file: 'tests/unit/a.test.ts', ms: 1200 }, { file: 'tests/unit/b.test.ts', ms: 40 }]);
    expect(s.truncated).toBe(false);
    // No message, test name or assertion text, ever.
    expect(JSON.stringify(s)).not.toMatch(/secret-looking|import error|"name"|"full"|"line"/);
  });

  it('never keeps a path outside tests/, a parent step, a control character or a masked credential, and counts each', () => {
    const s = summarize(([
      ['/Users/someone/run/tests/x.test.ts', counts({ failed: 1 })],
      ['tests/../etc/x.test.ts', counts({ failed: 1 })],
      ['tests/a\u0007.test.ts', counts({ failed: 1 })],
      ['tests/ghp_' + 'A'.repeat(36) + '.test.ts', counts({ failed: 1 })],
      ['tests/ok.test.ts', counts({ failed: 1 })],
    ]));
    expect(s.failedFiles.map(f => f.file)).toEqual(['tests/ok.test.ts']);
    expect(s.omitted.unsafePaths).toBe(4);
    expect(s.truncated).toBe(true);
  });

  it('keeps no path the run did not assign to the report, even a plausible tests/ path holding a private value', () => {
    const privateLooking = 'tests/unit/zq7Kp2Xv9Lm4Rt8Wn3Bd6Hs1.test.ts';
    const s = summarize([['tests/unit/a.test.ts', counts({ failed: 1, ms: 5 })], [privateLooking, counts({ failed: 1, ms: 9 })]], ['tests/unit/a.test.ts']);
    expect(JSON.stringify(s)).not.toContain('zq7Kp2Xv9Lm4');
    expect(s.failedFiles.map(f => f.file)).toEqual(['tests/unit/a.test.ts']);
    expect(s.slowestFiles.map(f => f.file)).toEqual(['tests/unit/a.test.ts']);
    expect(s.omitted.unsafePaths).toBe(1);
    expect(s.totals).toMatchObject({ files: 2, failed: 2, timedFiles: 2, timedMs: 14 });
  });

  it('a solo re-run keeps only its own file', () => {
    const s = summarize([['tests/e2e/own.test.ts', counts({ failed: 1 })], ['tests/e2e/other.test.ts', counts({ failed: 1 })]], ['tests/e2e/own.test.ts']);
    expect(s.failedFiles.map(f => f.file)).toEqual(['tests/e2e/own.test.ts']);
    expect(s.omitted.unsafePaths).toBe(1);
  });

  it('counts a withheld path once, whether it failed and was timed or passed and was timed', () => {
    const token = 'tests/ghp_' + 'B'.repeat(36) + '.test.ts';
    const failedTimed = summarize([[token, counts({ failed: 1, ms: 50 })], ['tests/a.test.ts', counts({ ms: 1 })]]);
    expect(failedTimed.omitted.unsafePaths).toBe(1);
    expect(failedTimed.failedFiles).toEqual([]);
    expect(failedTimed.slowestFiles).toEqual([{ file: 'tests/a.test.ts', ms: 1 }]);
    const passingTimed = summarize([['/abs/tests/slow.test.ts', counts({ ms: 9000 })], ['tests/a.test.ts', counts({ ms: 1 })]]);
    expect(passingTimed.omitted.unsafePaths).toBe(1);
    expect(passingTimed.slowestFiles).toEqual([{ file: 'tests/a.test.ts', ms: 1 }]);
    expect(passingTimed.truncated).toBe(true);
  });

  it('treats a malformed count or time as zero or absent', () => {
    const s = summarize([['tests/a.test.ts', counts({ passed: -1, failed: 1.5, skipped: Number.NaN, ms: Number.POSITIVE_INFINITY, fileLevelFailure: true })]]);
    expect(s.totals).toMatchObject({ passed: 0, failed: 0, skipped: 0, timedFiles: 0, timedMs: 0 });
    expect(s.failedFiles).toEqual([{ file: 'tests/a.test.ts', passed: 0, failed: 0, skipped: 0, todo: 0, fileLevelFailure: true }]);
  });

  it('stays within its byte cap at the largest lists and longest paths, counting the failed files past the limit', () => {
    const long = (i: number) => `tests/${'d'.repeat(178)}/${String(i).padStart(5, '0')}.test.ts`;
    expect(long(0).length).toBe(198);
    const big = 999_999_999;
    const entries: Array<[string, FileCounts]> = Array.from({ length: 400 }, (_, i) => [long(i), counts({ passed: big, failed: big, skipped: big, todo: big, ms: 3_600_000 + i, fileLevelFailure: true })]);
    const s = summarize(entries);
    expect(lineBytes(s)).toBeLessThanOrEqual(OVERSIZE_SUMMARY_MAX_BYTES);
    expect(s.truncated).toBe(true);
    expect(s.totals.files).toBe(400);
    expect(s.failedFiles.length + s.omitted.failedFiles).toBe(400);
    expect(s.failedFiles[0].file).toBe(long(0));
    expect(s.slowestFiles.length + s.omitted.slowestFiles).toBe(20);
  });

  it('measures the real final line on both sides of the cap: exactly 65,536 bytes stays whole and untruncated, one byte more is cut', () => {
    // 200 untimed failed files, no omissions. Two-byte characters in the paths add one byte each.
    const build = (extra: number) => {
      const entries: Array<[string, FileCounts]> = Array.from({ length: 200 }, (_, i) => {
        const take = Math.max(0, Math.min(180, extra - i * 180));
        return [`tests/${'\u00e9'.repeat(take)}${'d'.repeat(180 - take)}/${String(i).padStart(3, '0')}.test.ts`, counts({ passed: 0, failed: 1 })];
      });
      return summarize(entries);
    };
    const base = lineBytes(build(0));
    expect(base).toBeLessThan(OVERSIZE_SUMMARY_MAX_BYTES);
    const deficit = OVERSIZE_SUMMARY_MAX_BYTES - base;
    expect(deficit).toBeLessThanOrEqual(200 * 180);
    const fits = build(deficit);
    expect(lineBytes(fits)).toBe(OVERSIZE_SUMMARY_MAX_BYTES);
    expect(fits.truncated).toBe(false);
    expect(fits.failedFiles).toHaveLength(200);
    const over = build(deficit + 1);
    expect(lineBytes(over)).toBeLessThanOrEqual(OVERSIZE_SUMMARY_MAX_BYTES);
    expect(over.truncated).toBe(true);
    expect(over.failedFiles).toHaveLength(199);
    expect(over.omitted.failedFiles).toBe(1);
  });

  it('keeps the summary in place of a report over the per-file limit, never reading it again, within the total', async () => {
    const fsm = memFs({ '/r/unit.json': 'x'.repeat(RAW_REPORT_MAX_BYTES + 1), '/r/unit.errors.json': '[]' });
    const evidence = new FailureEvidence();
    evidence.noteReport('/r/unit.json', parsed([['tests/unit/b.test.ts', counts({ failed: 1 })]]), ['tests/unit/b.test.ts']);
    const out = await keepRawReports(fsm, '/run', ['/r/unit.json', '/r/unit.errors.json'], evidence.reportSummaries().summaries);
    expect(out).toMatchObject({ kept: 1, summarized: 1, skipped: [`unit.json: over ${RAW_REPORT_MAX_BYTES} bytes (bounded summary kept)`] });
    expect(fsm.reads.filter(p => p === '/r/unit.json')).toHaveLength(1);
    const kept = JSON.parse(fsm.store.get(path.join('/run', RAW_REPORTS_DIR, 'unit.json' + OVERSIZE_SUMMARY_SUFFIX))!);
    expect(kept).toMatchObject({ v: 1, kind: 'oversize-report-summary', failedFiles: [{ file: 'tests/unit/b.test.ts', failed: 1 }] });
    expect(out.bytes).toBe(Buffer.byteLength(fsm.store.get(path.join('/run', RAW_REPORTS_DIR, 'unit.json' + OVERSIZE_SUMMARY_SUFFIX))!) + 2);
  });

  it('a summary that cannot be written never stops the reports after it, and its bytes are still counted', async () => {
    const fsm = memFs({ '/r/unit.json': 'x'.repeat(RAW_REPORT_MAX_BYTES + 1), '/r/e2e.json': '{"testResults":[]}' }, p => p.endsWith(OVERSIZE_SUMMARY_SUFFIX));
    const evidence = new FailureEvidence();
    evidence.noteReport('/r/unit.json', parsed([['tests/unit/b.test.ts', counts({ failed: 1 })]]), ['tests/unit/b.test.ts']);
    const summaryBytes = lineBytes(evidence.reportSummaries().summaries.get('unit.json'));
    const out = await keepRawReports(fsm, '/run', ['/r/unit.json', '/r/e2e.json'], evidence.reportSummaries().summaries);
    expect(out).toMatchObject({ kept: 1, summarized: 0, skipped: [`unit.json: over ${RAW_REPORT_MAX_BYTES} bytes (bounded summary could not be written)`] });
    expect(fsm.store.get(path.join('/run', RAW_REPORTS_DIR, 'e2e.json'))).toBe('{"testResults":[]}');
    expect(out.bytes).toBe(summaryBytes + Buffer.byteLength('{"testResults":[]}'));
  });

  it('keeps a summary that exactly fills the room left under the total, and not one a byte larger', async () => {
    const evidence = new FailureEvidence();
    evidence.noteReport('/r/big.json', parsed([['tests/unit/b.test.ts', counts({ failed: 1 })]]), ['tests/unit/b.test.ts']);
    const summaries = evidence.reportSummaries().summaries;
    const summaryBytes = lineBytes(summaries.get('big.json'));
    const eight = 'y'.repeat(RAW_REPORT_MAX_BYTES);
    for (const spare of [0, 1]) {
      const third = 'z'.repeat(RAW_REPORTS_TOTAL_BYTES - 2 * RAW_REPORT_MAX_BYTES - summaryBytes + spare);
      const fsm = memFs({ '/r/a.json': eight, '/r/b.json': eight, '/r/c.json': third, '/r/big.json': 'x'.repeat(RAW_REPORT_MAX_BYTES + 1) });
      const out = await keepRawReports(fsm, '/run', ['/r/a.json', '/r/b.json', '/r/c.json', '/r/big.json'], summaries);
      expect(out.kept).toBe(3);
      expect(out.bytes).toBeLessThanOrEqual(RAW_REPORTS_TOTAL_BYTES);
      if (spare === 0) {
        expect(out.summarized).toBe(1);
        expect(out.bytes).toBe(RAW_REPORTS_TOTAL_BYTES);
      } else {
        expect(out.summarized).toBe(0);
        expect(out.skipped).toEqual([`big.json: total would pass ${RAW_REPORTS_TOTAL_BYTES}`]);
      }
    }
  });

  it('names the oversize report as before when no summary is held', async () => {
    const fsm = memFs({ '/r/e2e.json': 'x'.repeat(RAW_REPORT_MAX_BYTES + 1) });
    const out = await keepRawReports(fsm, '/run', ['/r/e2e.json']);
    expect(out).toMatchObject({ kept: 0, summarized: 0, skipped: [`e2e.json: over ${RAW_REPORT_MAX_BYTES} bytes`] });
  });

  it('holds at most the summary limit, counts the rest, and lets a later report of the same name replace its summary', () => {
    const evidence = new FailureEvidence();
    for (let i = 0; i < OVERSIZE_SUMMARIES_MAX + 3; i++) evidence.noteReport(`/r/p${i}.json`, parsed([]), []);
    evidence.noteReport('/r/p0.json', parsed([['tests/a.test.ts', counts({ failed: 1 })]]), ['tests/a.test.ts']);
    const held = evidence.reportSummaries();
    expect(held.summaries.size).toBe(OVERSIZE_SUMMARIES_MAX);
    expect(held.dropped).toBe(3);
    expect(held.summaries.get('p0.json')!.totals.failed).toBe(1);
  });
});

describe('lane reporter causes files kept after every report (CMT-5043)', () => {
  const cause = JSON.stringify({ v: 1, complete: true, fileCauses: [{ file: 'tests/unit/a.test.ts', cause: 'boom' }] });

  it('copies causes files after every report and summary, private and write-once, counted in the total', async () => {
    const fsm = memFs({ '/r/unit.json': 'report', '/r/unit.errors.json': 'errors', '/r/unit.errors.json.causes.json': cause });
    const writes: Array<{ p: string; mode: unknown }> = [];
    const write = fsm.writeFile;
    fsm.writeFile = (p: string, data: string | Uint8Array, mode?: unknown) => { writes.push({ p, mode }); write(p, data); };
    const out = await keepRawReports(fsm, '/run', ['/r/unit.json', '/r/unit.errors.json'], new Map(), ['/r/unit.errors.json.causes.json']);
    expect(out).toMatchObject({ kept: 2, causesKept: 1, bytes: 'report'.length + 'errors'.length + cause.length });
    expect(writes.map(w => path.basename(w.p))).toEqual(['unit.json', 'unit.errors.json', 'unit.errors.json.causes.json']);
    expect(writes[2].mode).toEqual({ mode: 0o600, flag: 'wx' });
    expect(fsm.store.get(path.join('/run', RAW_REPORTS_DIR, 'unit.errors.json.causes.json'))).toBe(cause);
  });

  it('never takes room a report needs: a report that fills the total is kept and the causes file is left out', async () => {
    const eight = 'y'.repeat(RAW_REPORT_MAX_BYTES);
    const fsm = memFs({ '/r/a.json': eight, '/r/b.json': eight, '/r/c.json': 'z'.repeat(RAW_REPORTS_TOTAL_BYTES - 2 * RAW_REPORT_MAX_BYTES), '/r/a.errors.json.causes.json': cause });
    const out = await keepRawReports(fsm, '/run', ['/r/a.json', '/r/b.json', '/r/c.json'], new Map(), ['/r/a.errors.json.causes.json']);
    expect(out).toMatchObject({ kept: 3, causesKept: 0, bytes: RAW_REPORTS_TOTAL_BYTES });
    expect(out.skipped).toEqual([`a.errors.json.causes.json: total would pass ${RAW_REPORTS_TOTAL_BYTES}`]);
    expect(fsm.reads).not.toContain('/r/a.errors.json.causes.json');
  });

  it('leaves out a causes file over its ceiling, or one that only partly fits the room left', async () => {
    const big = memFs({ '/r/u.errors.json.causes.json': 'x'.repeat(CAUSES_FILE_MAX_BYTES + 1) });
    expect(await keepRawReports(big, '/run', [], new Map(), ['/r/u.errors.json.causes.json'])).toMatchObject({
      causesKept: 0, bytes: 0, skipped: [`u.errors.json.causes.json: over ${CAUSES_FILE_MAX_BYTES} bytes`],
    });
    const eight = 'y'.repeat(RAW_REPORT_MAX_BYTES);
    const tight = memFs({ '/r/a.json': eight, '/r/b.json': eight, '/r/c.json': 'z'.repeat(RAW_REPORTS_TOTAL_BYTES - 2 * RAW_REPORT_MAX_BYTES - 10), '/r/a.errors.json.causes.json': cause });
    const out = await keepRawReports(tight, '/run', ['/r/a.json', '/r/b.json', '/r/c.json'], new Map(), ['/r/a.errors.json.causes.json']);
    expect(out).toMatchObject({ kept: 3, causesKept: 0, skipped: [`a.errors.json.causes.json: total would pass ${RAW_REPORTS_TOTAL_BYTES}`] });
  });

  it('skips a missing or not-regular causes file silently or by name, and a write fault on one keeps the next', async () => {
    const fsm = memFs({ '/r/a.errors.json.causes.json': cause, '/r/b.errors.json.causes.json': cause, '/r/unit.json': 'report' }, (p) => p.endsWith('a.errors.json.causes.json'));
    fsm.store.set('/r/fifo.errors.json.causes.json', '');
    const seam: Parameters<typeof keepRawReports>[0] = {
      ...fsm,
      readRegularBounded: (p: string, max: number) => (p.endsWith('fifo.errors.json.causes.json') ? { skipped: 'not-regular' as const } : fsm.readRegularBounded(p, max)),
    };
    const out = await keepRawReports(seam, '/run', ['/r/unit.json'], new Map(),
      ['/r/gone.errors.json.causes.json', '/r/fifo.errors.json.causes.json', '/r/a.errors.json.causes.json', '/r/b.errors.json.causes.json']);
    expect(out.kept).toBe(1);
    expect(out.causesKept).toBe(1);
    expect(out.skipped).toEqual(['fifo.errors.json.causes.json: not-regular', 'a.errors.json.causes.json: could not be kept']);
    // The failed write's bytes are counted (a part may be on disk).
    expect(out.bytes).toBe('report'.length + 2 * cause.length);
    expect(fsm.store.get(path.join('/run', RAW_REPORTS_DIR, 'b.errors.json.causes.json'))).toBe(cause);
  });
});
