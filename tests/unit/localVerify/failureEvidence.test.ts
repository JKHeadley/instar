// safe-fs-allow: test fixture cleanup through SafeFsExecutor.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { withinLimit } from '../../helpers/elapsedBound.js';
import { realSeams, readRegularBounded } from '../../../src/localVerify/orchestratorSeams.js';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { DURABLE_SECRET_PATTERNS } from '../../../src/core/durableSecretScrub.js';
import { FailureEvidence, FAILURE_EVIDENCE_BYTES, FALLBACK_CAUSE_WITHHELD, FALLBACK_WITHHELD, keepRawReports, KEY_BLOCK_MASK, MASK_WINDOW, maskKeyBlocks, maskedFailureText, TAIL_WITHHELD, maskedLabel, maskedTail, PROCESS_TAIL_CHARS, RAW_REPORTS_DIR, RAW_REPORT_MAX_BYTES, RAW_REPORTS_TOTAL_BYTES } from '../../../src/localVerify/failureEvidence.js';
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

  it('a process exit never pushes out named failures that filled the budget first', () => {
    const evidence = new FailureEvidence();
    for (let i = 0; i < 100; i++) evidence.capture('e2e', report('x'.repeat(1000)));
    const before = JSON.parse(evidence.serialize()).failures;
    evidence.captureProcessExit({ step: 'unit', status: null, signal: 'SIGKILL', stdout: '', stderr: 'x'.repeat(3000) + 'worker stopped' }, null);
    const text = evidence.serialize();
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(FAILURE_EVIDENCE_BYTES);
    const result = JSON.parse(text);
    expect(result.failures).toEqual(before);
    expect(result.truncated).toBe(true);
    expect(result.processFailures).toBeUndefined();
  });

  it('named failures push out process output that arrived first, and stay ahead of it', () => {
    const evidence = new FailureEvidence();
    for (let i = 0; i < 40; i++) {
      evidence.captureProcessExit({ step: `npm-ci-${i}`, status: 1, signal: null, stdout: 'o'.repeat(PROCESS_TAIL_CHARS), stderr: 'e'.repeat(PROCESS_TAIL_CHARS) });
    }
    expect(JSON.parse(evidence.serialize()).processFailures.length).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) evidence.capture('e2e', report('x'.repeat(1000)));
    const text = evidence.serialize();
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(FAILURE_EVIDENCE_BYTES);
    const result = JSON.parse(text);
    expect(result.truncated).toBe(true);
    // As many named failures as a budget holding only named failures would keep.
    const alone = new FailureEvidence();
    for (let i = 0; i < 100; i++) alone.capture('e2e', report('x'.repeat(1000)));
    expect(result.failures).toHaveLength(JSON.parse(alone.serialize()).failures.length);
    expect(text.indexOf('"failures"')).toBeLessThan(text.indexOf('"processFailures"') === -1 ? Infinity : text.indexOf('"processFailures"'));
  });

  it('a full budget of process exits stays under the byte limit and keeps every named failure already held', () => {
    const evidence = new FailureEvidence();
    evidence.capture('unit', report('AssertionError: expected 1 to be 2'));
    for (let i = 0; i < 200; i++) {
      evidence.captureProcessExit({ step: `lane-${i}`, status: 1, signal: null, stdout: '🚀'.repeat(PROCESS_TAIL_CHARS), stderr: 'e'.repeat(PROCESS_TAIL_CHARS) });
    }
    const text = evidence.serialize();
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(FAILURE_EVIDENCE_BYTES);
    const result = JSON.parse(text);
    expect(result.truncated).toBe(true);
    expect(result.failures).toEqual([expect.objectContaining({ message: 'AssertionError: expected 1 to be 2' })]);
    expect(result.processFailures.length).toBeGreaterThan(0);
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

// Synthetic values in the shapes the shared scrubber knows, built at run time: never real keys.
const SYNTH_ANTHROPIC = ['sk', 'ant', 'api03'].join('-') + '-' + 'Q'.repeat(40);
const SYNTH_GITHUB = 'gh' + 'p_' + 'R'.repeat(36);
const SYNTH_LABELED = 'password=' + 'S'.repeat(24);
// Synthetic key markers, built at runtime; the bodies are filler letters, never a real key.
const BEGIN = '-----BEGIN ' + 'RSA PRIVATE KEY-----';
const END = '-----END ' + 'RSA PRIVATE KEY-----';
const leaks = (text: string): boolean => text.includes('sk-ant') || text.includes('Q'.repeat(8)) || text.includes('R'.repeat(8)) || text.includes('S'.repeat(8));

describe('process evidence never keeps a credential (#3739 revision)', () => {
  it('masks the step label, both output tails and the unhandled-error messages', () => {
    const evidence = new FailureEvidence();
    evidence.captureProcessExit({
      step: `build:curl -H "Authorization: x" https://u:${'P'.repeat(12)}@example.invalid ${SYNTH_GITHUB}`,
      status: 1, signal: null,
      stdout: `npm ERR! auth ${SYNTH_ANTHROPIC}\n`, stderr: `lint: ${SYNTH_LABELED}\n`,
    }, JSON.stringify({ v: 1, unhandledErrors: 1, messages: [`Error: rejected ${SYNTH_GITHUB}`] }));
    const text = evidence.serialize();
    expect(leaks(text)).toBe(false);
    expect(text).not.toContain('P'.repeat(12));
    const [entry] = JSON.parse(text).processFailures;
    expect(entry.stdout).toContain('[REDACTED:anthropic-key]');
    expect(entry.stderr).toContain('[REDACTED:labeled-secret]');
    expect(entry.step).toContain('[REDACTED:github-token]');
    expect(entry.unhandled.messages[0]).toContain('[REDACTED:github-token]');
  });

  it('masks before cutting a label, so a cut never keeps the start of a key', () => {
    const label = maskedLabel('x'.repeat(70) + ' ' + SYNTH_ANTHROPIC, 80);
    expect(label.length).toBeLessThanOrEqual(80);
    expect(label).not.toContain('sk-ant');
  });

  it('masks before cutting a tail, so a key straddling the tail cut leaves no part behind', () => {
    // A space ends the key, so the suffix is not part of it; the suffix is PROCESS_TAIL_CHARS - 10 long.
    const suffix = ' ' + 'z'.repeat(PROCESS_TAIL_CHARS - 11);
    expect(suffix).toHaveLength(PROCESS_TAIL_CHARS - 10);
    const output = SYNTH_ANTHROPIC + suffix;
    // Cut without masking, the tail would keep the last ten key characters.
    expect(output.slice(-PROCESS_TAIL_CHARS)).toBe(SYNTH_ANTHROPIC.slice(-10) + suffix);
    const kept = maskedTail(output);
    expect(kept.cut).toBe(true);
    expect(kept.text).toHaveLength(PROCESS_TAIL_CHARS);
    expect(kept.text).toBe('[REDACTED:anthropic-key]'.slice(-10) + suffix);
    expect(leaks(kept.text)).toBe(false);
  });

  it('masks a key that runs straight into key characters as one marker, with no tail cut', () => {
    // The shared pattern takes the z characters as part of the key, so the whole input is one marker.
    const kept = maskedTail(SYNTH_ANTHROPIC + 'z'.repeat(PROCESS_TAIL_CHARS - 10));
    expect(kept.cut).toBe(false);
    expect(kept.text).toBe('[REDACTED:anthropic-key]');
    expect(leaks(kept.text)).toBe(false);
  });

  it('drops the partial first line of a cut window, where the end of a key would be', () => {
    const last = `last line ${SYNTH_GITHUB}\n`;
    const filler = 'b\n'.repeat(Math.floor((MASK_WINDOW - 20 - 'tail\n'.length - last.length) / 2));
    const output = 'a'.repeat(100) + SYNTH_ANTHROPIC + 'tail\n' + filler + last;
    // The window's first character falls inside the key, so a plain cut would keep its end.
    const windowStart = output.length - MASK_WINDOW;
    expect(windowStart).toBeGreaterThan(100);
    expect(windowStart).toBeLessThan(100 + SYNTH_ANTHROPIC.length);
    const kept = maskedTail(output, MASK_WINDOW);
    expect(kept.cut).toBe(true);
    expect(leaks(kept.text)).toBe(false);
    expect(kept.text).toContain('[REDACTED:github-token]');
  });

  it('keeps nothing of one unbroken line longer than the window', () => {
    const kept = maskedTail('x'.repeat(10) + SYNTH_ANTHROPIC + 'Q'.repeat(MASK_WINDOW));
    expect(kept.cut).toBe(true);
    expect(leaks(kept.text)).toBe(false);
  });

  it('masks a private key block whose start was cut off by the window', () => {
    const body = 'M'.repeat(64) + '\n';
    const output = '-----BEGIN ' + 'PRIVATE KEY-----\n' + body.repeat(Math.ceil(MASK_WINDOW / body.length)) + '-----END ' + 'PRIVATE KEY-----\nafter\n';
    const kept = maskedTail(output, MASK_WINDOW);
    expect(kept.text).not.toContain('M'.repeat(16));
    expect(kept.text).toContain('after');
  });

  it('masks a key block whose output stopped before the end line, in a short tail and a label', () => {
    const output = 'before\n' + BEGIN + '\n' + 'K'.repeat(64) + '\n' + 'K'.repeat(20);
    const kept = maskedTail(output);
    expect(kept.text).toBe('before\n' + KEY_BLOCK_MASK);
    expect(kept.text).not.toContain('K'.repeat(8));
    expect(maskedLabel('step ' + BEGIN + ' ' + 'K'.repeat(40), 80)).not.toContain('K'.repeat(8));
  });

  it('masks a short tail that holds only the end of a key, with no start line', () => {
    const kept = maskedTail('K'.repeat(64) + '\n' + 'K'.repeat(30) + '\n' + END + '\nexit 1\n');
    expect(kept.text).toBe(KEY_BLOCK_MASK + '\nexit 1\n');
    expect(maskedLabel('K'.repeat(40) + END + ' done', 80)).toBe(KEY_BLOCK_MASK + ' done');
  });

  it('masks a complete block whose body is longer than the shared pattern allows, inside the window', () => {
    const body = ('K'.repeat(64) + '\n').repeat(200);
    expect(body.length).toBeGreaterThan(8192);
    const kept = maskedTail('start\n' + BEGIN + '\n' + body + END + '\nafter\n', MASK_WINDOW);
    expect(kept.text).toBe('start\n' + KEY_BLOCK_MASK + '\nafter\n');
  });

  it('masks every block when there are several, complete and not', () => {
    const block = BEGIN + '\n' + 'K'.repeat(64) + '\n' + END;
    const text = 'K'.repeat(20) + END + ' a ' + block + ' b ' + block + ' c ' + BEGIN + 'K'.repeat(20);
    expect(maskKeyBlocks(text)).toBe(`${KEY_BLOCK_MASK} a ${KEY_BLOCK_MASK} b ${KEY_BLOCK_MASK} c ${KEY_BLOCK_MASK}`);
    expect(maskedTail(text).text).not.toContain('K'.repeat(8));
  });

  it('masks a block opened before the window cut whose end never came (combined case, r3)', () => {
    const body = ('K'.repeat(64) + '\n').repeat(600);
    expect(body.length).toBeGreaterThan(MASK_WINDOW);
    const kept = maskedTail('before\n' + BEGIN + '\n' + body + 'K'.repeat(20));
    expect(kept.cut).toBe(true);
    expect(kept.text).toBe(KEY_BLOCK_MASK);
    expect(kept.text).not.toContain('K'.repeat(8));
  });

  it('masks up to the end line when a block opened before the cut closes inside the window, and keeps the clean suffix', () => {
    const body = ('K'.repeat(64) + '\n').repeat(600);
    const kept = maskedTail('before\n' + BEGIN + '\n' + body + END + '\nexit 1\n');
    expect(kept).toEqual({ text: KEY_BLOCK_MASK + '\nexit 1\n', cut: true });
  });

  it('does not mask a clean window after a block that closed before the cut', () => {
    const block = BEGIN + '\n' + 'K'.repeat(64) + '\n' + END + '\n';
    const clean = ('line ok\n').repeat(5000);
    expect(clean.length).toBeGreaterThan(MASK_WINDOW);
    const kept = maskedTail(block + clean);
    expect(kept.cut).toBe(true);
    expect(kept.text).toBe(clean.slice(-PROCESS_TAIL_CHARS));
  });

  it('leaves text without key markers unchanged', () => {
    const clean = 'FAIL tests/unit/x.test.ts > keeps order\nAssertionError: expected 2 to be 3\n';
    expect(maskKeyBlocks(clean)).toBe(clean);
    expect(maskedTail(clean)).toEqual({ text: clean, cut: false });
  });

  it('keeps short clean output unchanged and uncut', () => {
    expect(maskedTail('npm ERR! code ERESOLVE')).toEqual({ text: 'npm ERR! code ERESOLVE', cut: false });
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
  // The summary records positive counts only. The separate raw file is the only proof of zero.
  it.each([
    { label: 'missing', raw: null, readable: true, positive: false },
    { label: 'no bounded reader', raw: '{"v":1,"unhandledErrors":0}', readable: false, positive: false },
    { label: 'malformed JSON', raw: '{"unhandledErrors":2', readable: true, positive: false },
    { label: 'unsupported version', raw: '{"v":2,"unhandledErrors":1}', readable: true, positive: false },
    { label: 'invalid count', raw: '{"v":1,"unhandledErrors":1.5}', readable: true, positive: false },
    { label: 'confirmed zero', raw: '{"v":1,"unhandledErrors":0,"messages":[]}', readable: true, positive: false },
    { label: 'positive count', raw: '{"v":1,"unhandledErrors":2,"messages":["worker stopped"]}', readable: true, positive: true },
  ])('keeps process evidence without inventing a reporter count: $label', async ({ raw, readable, positive }) => {
    const source = '/r/unit.errors.json';
    const fsm = memFs(raw === null ? {} : { [source]: raw }, { noReader: !readable });
    const evidence = new FailureEvidence();
    const exit = { step: 'unit', status: 1, signal: null, stdout: '', stderr: 'fixture stopped' };
    evidence.captureProcessExit(exit, readable ? raw : null);
    const { processFailures } = JSON.parse(evidence.serialize());
    expect(processFailures).toEqual([positive
      ? { ...exit, unhandled: { count: 2, messages: ['worker stopped'] } }
      : exit]);

    const copy = await keepRawReports(fsm, '/run', [source]);
    const destination = path.join(copy.dir, 'unit.errors.json');
    if (raw === null || !readable) {
      expect(copy.kept).toBe(0);
      expect(copy.skipped).toEqual(readable ? [] : ['unit.errors.json: no bounded reader']);
      expect(fsm.store.has(destination)).toBe(false);
    } else {
      expect(copy.kept).toBe(1);
      expect(copy.skipped).toEqual([]);
      expect(fsm.store.get(destination)).toBe(raw);
    }
  });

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
      expect(Date.now() - t0).toBeLessThan(withinLimit(2000)); // a read of the pipe would never end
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

describe('named failure text in the private summary is masked (#3739 inventory item 1)', () => {
  // All data is synthetic: filler letters behind assembled prefixes, never a real credential.
  const FULL_CHARS = 8000; // IMPORT_RELATED_RERUN.failureFullChars, the parser's bound on an assertion message.
  const fileReport = (file: { status?: string; message?: string; assertions?: Array<{ title?: string; fullName: string; status?: string; msg: string }> }) =>
    parseVitestJson(JSON.stringify({ testResults: [{
      name: '/run/tests/unit/named.test.ts', status: file.status ?? 'failed', message: file.message ?? '',
      assertionResults: (file.assertions ?? []).map(a => ({ status: a.status ?? 'failed', title: a.title ?? a.fullName, fullName: a.fullName, failureMessages: [a.msg] })),
    }] }), '/run');
  const captured = (parsed: ReturnType<typeof fileReport>) => {
    const evidence = new FailureEvidence();
    evidence.capture('unit', parsed);
    const text = evidence.serialize();
    return { text, result: JSON.parse(text) };
  };

  it('masks credentials in a named assertion message and a test name', () => {
    const { text, result } = captured(fileReport({ assertions: [{ fullName: `sends ${SYNTH_GITHUB}`, msg: `AssertionError: got ${SYNTH_ANTHROPIC}\nexpected ${SYNTH_LABELED}` }] }));
    expect(leaks(text)).toBe(false);
    expect(result.failures[0].test).toBe('sends [REDACTED:github-token]');
    expect(result.failures[0].message).toContain('[REDACTED:anthropic-key]');
    expect(result.failures[0].message).toContain('[REDACTED:labeled-secret]');
    expect(result.failures[0].file).toBe('tests/unit/named.test.ts');
  });

  it('masks a suite (file-level) message with no named failure', () => {
    const { text, result } = captured(fileReport({ message: `Error: hook failed with ${SYNTH_ANTHROPIC}` }));
    expect(leaks(text)).toBe(false);
    expect(result.failures).toEqual([{ lane: 'unit', file: 'tests/unit/named.test.ts', message: 'Error: hook failed with [REDACTED:anthropic-key]' }]);
  });

  it('mixed file-level failure: masks the named entry and the counts.message built from the first title and message', () => {
    const parsed = fileReport({ message: 'Error: afterAll hook failed', assertions: [{ title: `first ${SYNTH_GITHUB}`, fullName: 'suite first', msg: `boom ${SYNTH_ANTHROPIC}` }] });
    // counts.message is the first failing title and message, not the suite text.
    const counts = parsed.files.get('tests/unit/named.test.ts')!;
    expect(counts.fileLevelFailure).toBe(true);
    expect(counts.message).toBe(`first ${SYNTH_GITHUB}: boom ${SYNTH_ANTHROPIC}`);
    const { text, result } = captured(parsed);
    expect(leaks(text)).toBe(false);
    expect(result.failures).toHaveLength(2);
    expect(result.failures[0]).toMatchObject({ test: 'suite first', message: 'boom [REDACTED:anthropic-key]' });
    expect(result.failures[1]).toEqual({ lane: 'unit', file: 'tests/unit/named.test.ts', message: 'first [REDACTED:github-token]: boom [REDACTED:anthropic-key]' });
  });

  it('mixed file-level failure at exactly the 400-character head bound drops the value that may be cut', () => {
    // title + ': ' + message is cut by the parser at FAILURE_MESSAGE_MAX (400) with no marker; the key starts before 400.
    const title = 't'.repeat(10);
    const msg = 'm'.repeat(400 - 10 - 2 - 12) + ' ' + SYNTH_ANTHROPIC.slice(0, 11) + SYNTH_ANTHROPIC.slice(11);
    const parsed = fileReport({ message: 'Error: suite', assertions: [{ title, fullName: 'named', msg }] });
    const head = parsed.files.get('tests/unit/named.test.ts')!.message!;
    expect(head).toHaveLength(400);
    expect(head.endsWith('sk-ant-api0')).toBe(true); // cut mid-value: too short for the pattern
    const { text, result } = captured(parsed);
    expect(text).not.toContain('sk-ant');
    expect(result.failures[1].message).toBe(`${title}: ${'m'.repeat(400 - 24)} [cut at the parser bound: the last partial value is left out]`);
  });

  it('a suite message just under the head bound is whole and only masked', () => {
    const message = 'Error: ' + 'w'.repeat(399 - 7);
    expect(message).toHaveLength(399);
    const { result } = captured(fileReport({ message }));
    expect(result.failures[0].message).toBe(message);
  });

  it('a multi-line suite message at the bound drops only its last partial line', () => {
    const message = 'Error: hook failed\n' + 'x'.repeat(200) + '\n' + 'password=' + 'S'.repeat(400);
    const { text, result } = captured(fileReport({ message }));
    expect(leaks(text)).toBe(false);
    expect(result.failures[0].message).toBe('Error: hook failed\n' + 'x'.repeat(200) + ' [cut at the parser bound: the last partial value is left out]');
  });

  it('an assertion tail cut by the parser is withheld whole, and the parser kept fewer than 8000 characters', () => {
    // The parser keeps the END of a long message behind its leading disclosure; the first kept line
    // starts inside a key whose prefix was cut away, so no pattern could recognize it.
    const keyBody = 'Q'.repeat(40);
    const tailLines = 'line ok\n'.repeat(100) + 'final line\n';
    const msg = 'Error: head\n' + 'p'.repeat(20_000) + ' ' + SYNTH_ANTHROPIC.slice(0, 14) + keyBody + '\n' + tailLines;
    const parsed = fileReport({ assertions: [{ fullName: 'long', msg }] });
    const full = parsed.files.get('tests/unit/named.test.ts')!.failedTests![0].full;
    expect(full.length).toBeLessThanOrEqual(FULL_CHARS);
    expect(full.startsWith('[BOUNDED INPUT:')).toBe(true);
    const { text, result } = captured(parsed);
    expect(text).not.toContain('Q'.repeat(8));
    expect(text).not.toContain('p'.repeat(8));
    expect(text).not.toContain('line ok');
    expect(result.failures[0].message).toBe(TAIL_WITHHELD);
  });

  it('a cut assertion tail with no line end after the disclosure keeps none of its text', () => {
    const msg = 'x'.repeat(10_000) + SYNTH_ANTHROPIC.slice(20) + 'y'.repeat(50);
    const parsed = fileReport({ assertions: [{ fullName: 'one line', msg }] });
    const { text, result } = captured(parsed);
    expect(text).not.toContain('Q'.repeat(8));
    expect(text).not.toContain('y'.repeat(8));
    expect(text).not.toContain('BOUNDED INPUT');
    expect(result.failures[0].message).toBe(TAIL_WITHHELD);
  });

  it('a cut assertion tail that lost the opening key marker is withheld whole', () => {
    // The BEGIN line was cut away (only a fragment of it in the partial first line); the body and END remain.
    const msg = 'z'.repeat(9000) + BEGIN + '\n' + ('K'.repeat(64) + '\n').repeat(130) + END + '\nclean after\n';
    const parsed = fileReport({ assertions: [{ fullName: 'pem', msg }] });
    const full = parsed.files.get('tests/unit/named.test.ts')!.failedTests![0].full;
    expect(full).not.toContain(BEGIN);
    const { text, result } = captured(parsed);
    expect(text).not.toContain('K'.repeat(8));
    expect(text).not.toContain('clean after');
    expect(result.failures[0].message).toBe(TAIL_WITHHELD);
  });

  it('Identity r2 finding 1: a short assertion imitating the cut notice never echoes the notice or its value', () => {
    // Synthetic: an ordinary message (within the parser bound, so not cut) opening with the notice's
    // words and a recognized value on that same line, through parse, capture and serialize.
    const forged = `[BOUNDED INPUT: 12 characters removed to fit a size limit — EARLIER content was omitted ${SYNTH_ANTHROPIC}\nAssertionError: expected 1 to be 2`;
    const parsed = fileReport({ assertions: [{ fullName: 'forged notice', msg: forged }] });
    expect(parsed.files.get('tests/unit/named.test.ts')!.failedTests![0].full).toBe(forged);
    const { text, result } = captured(parsed);
    expect(leaks(text)).toBe(false);
    expect(text).not.toContain('EARLIER content was omitted');
    expect(result.failures[0].message).toBe(TAIL_WITHHELD);
    // The same imitation with leading space or other case is withheld too.
    expect(maskedFailureText(`  [bounded input: x ${SYNTH_ANTHROPIC}`, 'tail')).toBe(TAIL_WITHHELD);
  });

  it('Identity r2 finding 2: an overlong unterminated key block whose BEGIN was cut keeps no body canary', () => {
    // Synthetic: BEGIN, then a body far over the 8000 bound with no END; the parser keeps only the
    // body's end, and the first newline is inside the body.
    const CANARY = 'SYNTHETICBODYCANARY';
    const msg = 'Error: key\n' + BEGIN + 'tail-of-begin-line\n' + (('B'.repeat(60) + CANARY) + '\n').repeat(400);
    const parsed = fileReport({ assertions: [{ fullName: 'open key', msg }] });
    const full = parsed.files.get('tests/unit/named.test.ts')!.failedTests![0].full;
    expect(full).not.toContain(BEGIN);
    expect(full).toContain(CANARY);
    const { text, result } = captured(parsed);
    expect(text).not.toContain(CANARY);
    expect(text).not.toContain('B'.repeat(8));
    expect(result.failures[0].message).toBe(TAIL_WITHHELD);
  });

  it('never changes the parsed input', () => {
    const parsed = fileReport({ message: `Error: ${SYNTH_GITHUB}`, assertions: [{ fullName: `n ${SYNTH_GITHUB}`, msg: `m ${SYNTH_ANTHROPIC}` }] });
    const before = JSON.stringify([...parsed.files.entries()]);
    captured(parsed);
    expect(JSON.stringify([...parsed.files.entries()])).toBe(before);
    expect(parsed.files.get('tests/unit/named.test.ts')!.failedTests![0].name).toBe(`n ${SYNTH_GITHUB}`);
  });

  it('keeps clean named text, the file path and the default file message byte for byte', () => {
    const { result } = captured(fileReport({ assertions: [{ fullName: 'clean name', msg: 'AssertionError: expected 1 to be 2\n    at frame (a.ts:1:1)' }] }));
    expect(result.failures).toEqual([{ lane: 'unit', file: 'tests/unit/named.test.ts', test: 'clean name', message: 'AssertionError: expected 1 to be 2\n    at frame (a.ts:1:1)' }]);
    expect(maskedFailureText('', 'head')).toBe('');
  });

  it('masked named entries stay ahead of process output and inside the byte cap', () => {
    const evidence = new FailureEvidence();
    evidence.captureProcessExit({ step: 'npm ci', status: 1, signal: null, stdout: 'o'.repeat(PROCESS_TAIL_CHARS), stderr: 'e'.repeat(PROCESS_TAIL_CHARS) });
    for (let i = 0; i < 40; i++) evidence.capture('unit', fileReport({ assertions: [{ fullName: `case ${i}`, msg: `${SYNTH_ANTHROPIC} ` + '🚀'.repeat(3000) }] }));
    const text = evidence.serialize();
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(FAILURE_EVIDENCE_BYTES);
    expect(leaks(text)).toBe(false);
    const result = JSON.parse(text);
    expect(result.truncated).toBe(true);
    expect(result.failures.length).toBeGreaterThan(0);
    expect(result.processFailures).toBeUndefined();
  });

  it('fails closed: a fault in the masking path withholds the named text', () => {
    const SENTINEL = 'SYNTHETIC-NAMED-FAULT-SENTINEL-9P';
    const regex = DURABLE_SECRET_PATTERNS[0].regex;
    const prototypeExec = RegExp.prototype.exec;
    const spy = vi.spyOn(regex, 'exec').mockImplementation(function (this: RegExp, input: string) {
      if (typeof input === 'string' && input.includes(SENTINEL)) throw new Error('synthetic fault');
      return prototypeExec.call(this, input);
    });
    let text: string;
    try {
      text = captured(fileReport({ message: `Error: ${SENTINEL} suite`, assertions: [{ fullName: `name ${SENTINEL}`, msg: `msg ${SENTINEL}` }] })).text;
    } finally {
      spy.mockRestore();
      if (Object.prototype.hasOwnProperty.call(regex, 'exec')) delete (regex as unknown as { exec?: unknown }).exec;
    }
    expect(text).not.toContain(SENTINEL);
    expect(text).not.toContain('synthetic fault');
    const result = JSON.parse(text);
    expect(result.failures).toHaveLength(2);
    for (const f of result.failures) expect(f.message).toMatch(/^\[REDACTED:scrub-error\]/);
    expect(result.failures[0].test).toMatch(/^\[REDACTED:scrub-error\]/);
  });

  // A red file with no failed test and no message gets the parser's fallback text; its status words
  // are cut at 40 characters and a lane reporter cause at 240 (with an ellipsis) before the 400 head bound.
  const fallbackReport = (status: string, cause?: string | null, assertions: Array<{ status: string }> = []) =>
    parseVitestJson(JSON.stringify({ testResults: [{
      name: '/run/tests/unit/named.test.ts', status, message: '',
      assertionResults: assertions.map((a, i) => ({ status: a.status, title: `t${i}`, fullName: `t${i}`, failureMessages: [] })),
    }] }), '/run', cause === undefined ? {} : { fileCauses: { causes: new Map(cause === null ? [] : [['tests/unit/named.test.ts', cause]]), complete: true } });
  const HEAD_MARK = ' [cut at the parser bound: the last partial value is left out]';
  const reporterBound = (s: string) => s.length > 240 ? `${s.slice(0, 239)}…` : s; // unhandledErrorsReporter CAUSE_CHARS

  it('Identity r2 finding 3: a reporter cause cut at 240 with an ellipsis is withheld, not echoed', () => {
    const cause = reporterBound('hook or suite error in "suite": Error: ' + 'c'.repeat(240 - 39 - 12) + ' ' + SYNTH_ANTHROPIC);
    expect(cause.endsWith('…')).toBe(true);
    expect(cause).toContain('sk-ant');
    const parsed = fallbackReport('failed', cause, [{ status: 'skipped' }]);
    const head = parsed.files.get('tests/unit/named.test.ts')!.message!;
    expect(head.length).toBeLessThan(400);
    expect(head).toContain('sk-ant');
    const { text, result } = captured(parsed);
    expect(text).not.toContain('sk-ant');
    expect(text).not.toContain('c'.repeat(8));
    expect(result.failures[0].message).toBe('file-level failure (status failed, no message from the reporter): 1 skipped' + FALLBACK_CAUSE_WITHHELD);
  });

  it('a withheld cause points at the kept causes file, where the cause really is (CMT-5043)', () => {
    expect(FALLBACK_CAUSE_WITHHELD).toContain('.errors.json.causes.json');
    expect(FALLBACK_CAUSE_WITHHELD).not.toContain('the raw report copy has it');
  });

  it('Identity r2 finding 3: a file status cut at 40 is withheld behind the fixed reason', () => {
    const parsed = fallbackReport(SYNTH_ANTHROPIC);
    const head = parsed.files.get('tests/unit/named.test.ts')!.message!;
    expect(head).toContain(SYNTH_ANTHROPIC.slice(0, 40));
    expect(head.length).toBeLessThan(400);
    const { text, result } = captured(parsed);
    expect(text).not.toContain('sk-ant');
    expect(result.failures[0].message).toBe(FALLBACK_WITHHELD);
  });

  it('Identity r2 finding 3: an unknown assertion status word in the fallback is withheld behind the fixed reason', () => {
    // A non-failing status the parser counts is cut at 40 too; only the fixed status vocabulary is kept.
    expect(maskedFailureText(`file-level failure (status failed, no message from the reporter): 2 ${'q'.repeat(40)}`, 'head')).toBe(FALLBACK_WITHHELD);
    expect(maskedFailureText('file-level failure (status failed, no message from the reporter): 2 passed, 1 Skipped', 'head')).toBe(FALLBACK_WITHHELD);
  });

  it('a suite message imitating the fallback opening is rebuilt from fixed words only', () => {
    const parsed = fileReport({ message: `file-level failure (status failed, no message from the reporter): 1 passed; cause: ${SYNTH_ANTHROPIC}` });
    const { text, result } = captured(parsed);
    expect(leaks(text)).toBe(false);
    expect(result.failures[0].message).toBe('file-level failure (status failed, no message from the reporter): 1 passed' + FALLBACK_CAUSE_WITHHELD);
    expect(maskedFailureText(`file-level failure (status ${SYNTH_GITHUB}`, 'head')).toBe(FALLBACK_WITHHELD);
  });

  it('clean fallback controls are kept byte for byte', () => {
    const plain = captured(fallbackReport('failed', undefined, [{ status: 'passed' }, { status: 'passed' }, { status: 'skipped' }])).result;
    expect(plain.failures[0].message).toBe('file-level failure (status failed, no message from the reporter): 2 passed, 1 skipped');
    const none = captured(fallbackReport('failed', null)).result;
    expect(none.failures[0].message).toBe('file-level failure (status failed, no message from the reporter): no test results; lane reporter checked suite/hook errors and unhandled errors for this file: none found');
  });

  it('a fallback capture never changes the parsed input', () => {
    const parsed = fallbackReport(SYNTH_ANTHROPIC, reporterBound('x'.repeat(300) + SYNTH_GITHUB));
    const before = JSON.stringify([...parsed.files.entries()]);
    captured(parsed);
    expect(JSON.stringify([...parsed.files.entries()])).toBe(before);
  });

  it('a one-line suite message cut at exactly 400 drops the partial value at its end', () => {
    const message = 'Error: ' + 'a'.repeat(380) + ' ' + SYNTH_ANTHROPIC;
    const parsed = fileReport({ message });
    const head = parsed.files.get('tests/unit/named.test.ts')!.message!;
    expect(head).toHaveLength(400);
    expect(head.endsWith(SYNTH_ANTHROPIC.slice(0, 12))).toBe(true);
    const { text, result } = captured(parsed);
    expect(text).not.toContain('sk-ant');
    expect(result.failures[0].message).toBe('Error: ' + 'a'.repeat(380) + ' [cut at the parser bound: the last partial value is left out]');
  });

  it('a suite message cut at 400 inside an unterminated key block masks the rest of the block', () => {
    const message = 'Error: key\n' + BEGIN + '\n' + ('K'.repeat(60) + '\n').repeat(10);
    const parsed = fileReport({ message });
    expect(parsed.files.get('tests/unit/named.test.ts')!.message!).toHaveLength(400);
    const { text, result } = captured(parsed);
    expect(text).not.toContain('K'.repeat(8));
    expect(result.failures[0].message).toBe('Error: key\n' + KEY_BLOCK_MASK + HEAD_MARK);
  });
});
