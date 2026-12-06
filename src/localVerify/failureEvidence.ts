import path from 'node:path';
import type { ParsedLaneReport } from './laneReport.js';

/** One private diagnostic per kept failed checkout; never used to decide a verdict. */
export const FAILURE_EVIDENCE_BYTES = 64 * 1024;
export const FAILURE_EVIDENCE_FILE = '.local-verify-failures.json';

/**
 * A red run keeps its raw lane reports (vitest JSON and the unhandled-error files) in this folder
 * of the kept checkout, so a reader can see what the parsed record could not. Before this, the
 * reports folder was always deleted at the end of a run: Studio main 1680e43f (2026-12-05) failed
 * one e2e file, its parsed record had an empty message, and nothing else was left to read.
 */
export const RAW_REPORTS_DIR = '.local-verify-reports';
/** One report larger than this is not kept (named in the log). Full unit-lane JSON is a few MB. */
export const RAW_REPORT_MAX_BYTES = 8 * 1024 * 1024;
/** All kept reports together stay under this; at most keepFailedWorktrees runs are kept at once. */
export const RAW_REPORTS_TOTAL_BYTES = 24 * 1024 * 1024;

interface RawReportFs {
  exists(p: string): boolean;
  mkdirp(p: string): void;
  writeFile(p: string, data: string | Uint8Array, options?: { mode: number; flag: 'wx' }): void;
  removeTree(p: string): Promise<void>;
  readRegularBounded?(p: string, maxBytes: number): { data: Uint8Array; bytes: number } | { skipped: 'over' | 'not-regular' | 'unreadable' };
}

/**
 * Copies the run's raw reports that exist into `<runDir>/.local-verify-reports/`, each at most
 * RAW_REPORT_MAX_BYTES and all together at most RAW_REPORTS_TOTAL_BYTES, judged on the bytes
 * actually read, and copied byte for byte. Only regular files are read, through a bounded reader that never blocks on a
 * FIFO or follows a symlink; without that reader nothing is read. Copies are private (0600) and
 * write-once. Diagnostic only: it never decides a verdict, and the caller logs a failure.
 */
export async function keepRawReports(
  fs: RawReportFs, runDir: string, files: readonly string[],
): Promise<{ dir: string; kept: number; bytes: number; skipped: string[] }> {
  const dir = path.join(runDir, RAW_REPORTS_DIR);
  await fs.removeTree(dir);
  let kept = 0;
  let bytes = 0;
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    const name = path.basename(f);
    if (seen.has(name) || !fs.exists(f)) continue;
    seen.add(name);
    if (!fs.readRegularBounded) { skipped.push(`${name}: no bounded reader`); continue; }
    const room = RAW_REPORTS_TOTAL_BYTES - bytes;
    const limit = Math.min(RAW_REPORT_MAX_BYTES, room);
    const r = fs.readRegularBounded(f, limit);
    if ('skipped' in r) {
      if (r.skipped === 'over') skipped.push(limit < RAW_REPORT_MAX_BYTES ? `${name}: total would pass ${RAW_REPORTS_TOTAL_BYTES}` : `${name}: over ${RAW_REPORT_MAX_BYTES} bytes`);
      else skipped.push(`${name}: ${r.skipped}`);
      continue;
    }
    if (kept === 0) fs.mkdirp(dir);
    // Written as the raw bytes read, and counted by their real length: never re-encoded.
    fs.writeFile(path.join(dir, name), r.data, { mode: 0o600, flag: 'wx' });
    kept++;
    bytes += r.data.byteLength;
  }
  return { dir, kept, bytes, skipped };
}

interface ProcessExit {
  step: string;
  status: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
}

interface ProcessFailure extends ProcessExit {
  unhandled?: { count: number; messages: string[] };
}

export class FailureEvidence {
  private failures: Array<{ lane: string; file: string; test?: string; message: string }> = [];
  private processFailures: ProcessFailure[] = [];
  private truncated = false;
  private bytes = 0;

  capture(lane: string, report: ParsedLaneReport): void {
    for (const [file, counts] of report.files) {
      if (!counts.failed) continue;
      const tests = counts.failedTests ?? [];
      if ((counts.assertionFailures ?? 0) > tests.length) this.truncated = true;
      const messages: Array<{ lane: string; file: string; test?: string; message: string }> = tests.map(t => ({ lane, file, test: t.name, message: t.full }));
      if (!tests.length || counts.fileLevelFailure) messages.push({ lane, file, test: undefined, message: counts.message ?? 'File failed without an assertion message' });
      for (const entry of messages) {
        const size = Buffer.byteLength(JSON.stringify(entry)) + 1;
        // Reserve space for the envelope and disclosure. Never slice serialized JSON.
        if (this.bytes + size > FAILURE_EVIDENCE_BYTES - 512) { this.truncated = true; continue; }
        this.failures.push(entry);
        this.bytes += size;
      }
    }
  }

  captureUnitExit(process: ProcessExit, reporterJson: string | null): void {
    const tail = (output: string): string => {
      if (output.length <= 2048) return output;
      this.truncated = true;
      return output.slice(-2048);
    };
    const entry: ProcessFailure = { ...process, stdout: tail(process.stdout), stderr: tail(process.stderr) };
    if (reporterJson && reporterJson.length <= 16 * 1024) {
      try {
        const report = JSON.parse(reporterJson);
        if (report?.v === 1 && Number.isSafeInteger(report.unhandledErrors) && report.unhandledErrors > 0) {
          const messages = Array.isArray(report.messages)
            ? report.messages.slice(0, 5).filter((message: unknown): message is string => typeof message === 'string').map((message: string) => message.slice(0, 400))
            : [];
          entry.unhandled = { count: report.unhandledErrors, messages };
        }
      } catch { /* A malformed optional reporter file cannot erase the process evidence. */ }
    }
    const size = Buffer.byteLength(JSON.stringify(entry)) + 1;
    const processBytes = this.processFailures.reduce((total, item) => total + Buffer.byteLength(JSON.stringify(item)) + 1, 0);
    if (processBytes + size > FAILURE_EVIDENCE_BYTES - 512) {
      this.truncated = true;
      return;
    }
    while (this.bytes + size > FAILURE_EVIDENCE_BYTES - 512) {
      const omitted = this.failures.pop();
      this.truncated = true;
      if (!omitted) return;
      this.bytes -= Buffer.byteLength(JSON.stringify(omitted)) + 1;
    }
    this.processFailures.push(entry);
    this.bytes += size;
  }

  serialize(): string {
    return JSON.stringify({ version: 1, truncated: this.truncated, failures: this.failures, ...(this.processFailures.length ? { processFailures: this.processFailures } : {}) }) + '\n';
  }
}
