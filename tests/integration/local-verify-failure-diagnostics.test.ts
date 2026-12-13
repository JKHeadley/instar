// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
// Ported from PR #3739 (head bf8a2dd1) to the landed #4669 failure evidence: named suite failures in
// `failures`, process tails in `processFailures`, raw lane reports in `.local-verify-reports/`.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { verificationDiagnosticsFixture, NATIVE_STDERR, SUITE_MESSAGE, UNHANDLED_MESSAGE } from '../helpers/verificationDiagnosticsFixture.js';
import { FAILURE_EVIDENCE_BYTES, FAILURE_EVIDENCE_FILE, RAW_REPORTS_DIR } from '../../src/localVerify/failureEvidence.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'verify-diagnostics:integration-cleanup' }); });
const home = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'verify-diagnostics-'))); dirs.push(dir); return dir; };

const readEvidence = (runDir: string) => {
  const file = path.join(runDir, FAILURE_EVIDENCE_FILE);
  const text = fs.readFileSync(file, 'utf8');
  expect(Buffer.byteLength(text)).toBeLessThanOrEqual(FAILURE_EVIDENCE_BYTES);
  expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  return JSON.parse(text) as {
    truncated: boolean;
    failures: Array<{ lane: string; file: string; test?: string; message: string }>;
    processFailures?: Array<{ step: string; status: number | null; stderr: string; unhandled?: { count: number; messages: string[] } }>;
  };
};
const rawReport = (runDir: string, name: string) => fs.readFileSync(path.join(runDir, RAW_REPORTS_DIR, name), 'utf8');

describe('verification failure diagnostics — real filesystem and owned child output', () => {
  it('a suite failure keeps its message, and the raw suite and reporter files survive the temporary report cleanup', async () => {
    const fixture = verificationDiagnosticsFixture(home(), 'suite');
    const result = await fixture.run();
    expect(result.kind === 'record' && result.record.outcome).toBe('failure');
    const evidence = readEvidence(fixture.paths.runDir);
    expect(evidence.failures).toContainEqual(expect.objectContaining({ lane: 'unit', file: 'tests/unit/a.test.ts', message: expect.stringContaining('HookInitializationError') }));
    // A failing file explains the lane exit, so no process tail is kept for it (landed #4669 rule).
    expect((evidence.processFailures ?? []).some(x => x.step.startsWith('unit'))).toBe(false);
    // The raw copies are byte copies of what the child wrote: the suite context the parser drops and the reporter's count.
    expect(rawReport(fixture.paths.runDir, 'unit.json')).toContain(SUITE_MESSAGE);
    const reporter = JSON.parse(rawReport(fixture.paths.runDir, 'unit.errors.json'));
    expect(reporter).toMatchObject({ v: 1, unhandledErrors: 1, messages: [UNHANDLED_MESSAGE] });
    expect(fs.statSync(path.join(fixture.paths.runDir, RAW_REPORTS_DIR, 'unit.json')).mode & 0o777).toBe(0o600);
    expect(fs.existsSync(fixture.paths.reportsDir)).toBe(false);
    expect(JSON.parse(fs.readFileSync(fixture.paths.keptListFile, 'utf8'))).toContain(fixture.paths.runDir);
    const allLogs = JSON.stringify(fixture.logs);
    expect(allLogs).not.toContain('NativeFixtureError');
    expect(allLogs).not.toContain('OwnedUnhandledError');
    expect(allLogs).not.toContain('HookInitializationError');
  });

  it('a process that dies after its file passed keeps its native stderr and unhandled count, and a known zero stays visible as zero', async () => {
    const fixture = verificationDiagnosticsFixture(home(), 'crash');
    const result = await fixture.run();
    expect(result.kind === 'record' && result.record.outcome).toBe('failure');
    const evidence = readEvidence(fixture.paths.runDir);
    expect(evidence.failures).toEqual([]);
    expect(evidence.processFailures).toContainEqual(expect.objectContaining({
      step: 'e2e', status: 1, stderr: expect.stringContaining(NATIVE_STDERR),
      unhandled: { count: 1, messages: [UNHANDLED_MESSAGE] },
    }));
    // Passing lanes that exited 0 keep no process entry.
    expect((evidence.processFailures ?? []).some(x => x.step.startsWith('unit') || x.step.startsWith('integration'))).toBe(false);
    // Zero versus unknown: the capsule records an unhandled count only when it is above zero, so a
    // known zero is read from the raw reporter copy, which says 0 rather than being absent.
    expect(JSON.parse(rawReport(fixture.paths.runDir, 'unit.errors.json'))).toMatchObject({ v: 1, unhandledErrors: 0, messages: [] });
    expect(fs.existsSync(fixture.paths.reportsDir)).toBe(false);
    const allLogs = JSON.stringify(fixture.logs);
    expect(allLogs).not.toContain('NativeFixtureError');
    expect(allLogs).not.toContain('OwnedUnhandledError');
  });

  it('keeps a missing reporter count unknown when the e2e process exits after its file passed', async () => {
    const fixture = verificationDiagnosticsFixture(home(), 'crash-without-reporter');
    const result = await fixture.run();
    expect(result.kind === 'record' && result.record.outcome).toBe('failure');
    const { runDir, reportsDir } = fixture.paths;
    const evidence = readEvidence(runDir);
    expect(evidence.failures).toEqual([]);
    const crash = evidence.processFailures?.find(entry => entry.step === 'e2e');
    expect(crash).toMatchObject({ status: 1, stderr: expect.stringContaining(NATIVE_STDERR) });
    expect(crash).not.toHaveProperty('unhandled');

    // The summary omits zero counts too. Only a real raw reporter file establishes a zero.
    expect(JSON.parse(rawReport(runDir, 'e2e.json')).testResults).toEqual([
      expect.objectContaining({ status: 'passed' }),
    ]);
    expect(fs.existsSync(path.join(runDir, RAW_REPORTS_DIR, 'e2e.errors.json'))).toBe(false);
    expect(JSON.parse(rawReport(runDir, 'unit.errors.json'))).toMatchObject({ v: 1, unhandledErrors: 0, messages: [] });
    expect(fs.existsSync(reportsDir)).toBe(false);
    expect(JSON.stringify(fixture.logs)).not.toContain('NativeFixtureError');
  });

  it('successful verification keeps no diagnostic capsule, raw report copy or temporary report tree', async () => {
    const fixture = verificationDiagnosticsFixture(home(), 'pass');
    const result = await fixture.run();
    expect(result.kind === 'record' && result.record.outcome).toBe('success');
    expect(fs.existsSync(fixture.paths.runDir)).toBe(false);
    expect(fs.existsSync(fixture.paths.reportsDir)).toBe(false);
  });
});
