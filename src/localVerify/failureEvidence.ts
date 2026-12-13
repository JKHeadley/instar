import path from 'node:path';
import type { ParsedLaneReport } from './laneReport.js';
import { scrubForStore } from '../core/durableSecretScrub.js';

/** One private diagnostic per kept failed checkout; never used to decide a verdict. */
export const FAILURE_EVIDENCE_BYTES = 64 * 1024;
export const FAILURE_EVIDENCE_FILE = '.local-verify-failures.json';
/** Room kept for the envelope and the truncation flag. */
const ENTRY_LIMIT = FAILURE_EVIDENCE_BYTES - 512;
/** At most this much of the end of a process's output is masked before the tail is cut from it. */
export const MASK_WINDOW = 32 * 1024;
/** A process output tail kept in the evidence, in characters. */
export const PROCESS_TAIL_CHARS = 2048;

/**
 * A step label (a build or lint command, an npm step, a re-run name) with credentials masked, then
 * cut to `max`. Masking comes first, so a cut never leaves the start of a key too short to match.
 * The shared scrubber fails closed: a fault replaces the whole label with a marker.
 */
export function maskedLabel(text: string, max: number): string {
  return scrubForStore(maskKeyBlocks(text)).text.slice(0, max);
}

const KEY_MARKER = /-----(BEGIN|END)[A-Z ]{0,64}PRIVATE KEY-----/g;
export const KEY_BLOCK_MASK = '[REDACTED:pem-private-key]';

/**
 * Masks every private key block by its markers alone, in one linear pass with no body length limit.
 * The shared scrubber matches only a complete BEGIN..END pair with a body of at most 8192 characters,
 * so output that stopped before the END line, a tail that kept only the END line, or an overlong block
 * would pass through it. Here a BEGIN with no END is masked to the end of the text, an END with no
 * BEGIN is masked back to the end of the last mask (or the start of the text), and a complete block
 * of any length is masked whole. With `openAtStart`, the text is treated as starting inside a block,
 * so everything up to the first END (or the whole text, if there is none) is masked.
 */
export function maskKeyBlocks(text: string, openAtStart = false): string {
  let out = '';
  let kept = 0;
  // openAtStart: the text begins inside a block whose BEGIN was cut away before it (see maskedTail).
  let open = openAtStart ? 0 : -1;
  for (const m of text.matchAll(KEY_MARKER)) {
    const at = m.index ?? 0;
    if (m[1] === 'BEGIN') {
      if (open === -1) open = at;
      continue;
    }
    out += text.slice(kept, open === -1 ? kept : open) + KEY_BLOCK_MASK;
    kept = at + m[0].length;
    open = -1;
  }
  return open === -1 ? out + text.slice(kept) : out + text.slice(kept, open) + KEY_BLOCK_MASK;
}

/**
 * Whether a private key block is still open at `end`: the last key marker that starts before `end`
 * is a BEGIN. Markers hold no line end and `end` is a line start, so none spans it. One pass
 * over the markers with no copy of the text, so working memory stays bounded on large output.
 */
function blockOpenBefore(text: string, end: number): boolean {
  let open = false;
  for (const m of text.matchAll(KEY_MARKER)) {
    if ((m.index ?? 0) >= end) break;
    open = m[1] === 'BEGIN';
  }
  return open;
}

/**
 * The last `max` characters of a process's output with credentials masked. A window of whole lines
 * is masked first and only then cut, so a key that straddles a cut is never kept in part: the first,
 * partial line of a cut window is dropped, and every private key block is masked by maskKeyBlocks,
 * whole or in part, before anything is stored; a block opened before the cut and not closed inside
 * the window is masked from the window's start. The shared scrubber fails closed on a fault.
 */
export function maskedTail(text: string, max: number = PROCESS_TAIL_CHARS): { text: string; cut: boolean } {
  let window = text;
  let cut = false;
  let openAtCut = false;
  if (window.length > MASK_WINDOW) {
    cut = true;
    window = window.slice(-MASK_WINDOW);
    const newline = window.indexOf('\n');
    if (newline === -1) {
      // One unbroken line longer than the window cannot be cut safely, so none of it is kept.
      window = '[output cut: no line end in its last 32 KB]';
    } else {
      const start = text.length - MASK_WINDOW + newline + 1;
      // A block whose BEGIN lies before the cut and whose END is not in the window would show neither
      // marker in the window, so the marker state at the cut is carried over: the window starts inside
      // a block when the last marker before the cut is a BEGIN. The scan only reads markers (no copy).
      openAtCut = blockOpenBefore(text, start);
      window = window.slice(newline + 1);
    }
  }
  // Key blocks are masked by their markers first: missing END, missing BEGIN, or a body too long for the shared pattern.
  let masked = scrubForStore(maskKeyBlocks(window, openAtCut)).text;
  if (masked.length > max) {
    cut = true;
    masked = masked.slice(-max);
  }
  return { text: masked, cut };
}

const entryBytes = (entry: unknown): number => Buffer.byteLength(JSON.stringify(entry)) + 1;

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
        const size = entryBytes(entry);
        // A named test failure outranks process output: when the budget is full, process entries
        // leave first, whichever arrived first. Never slice serialized JSON.
        while (this.bytes + size > ENTRY_LIMIT && this.processFailures.length) {
          this.bytes -= entryBytes(this.processFailures.pop()!);
          this.truncated = true;
        }
        if (this.bytes + size > ENTRY_LIMIT) { this.truncated = true; continue; }
        this.failures.push(entry);
        this.bytes += size;
      }
    }
  }

  /**
   * The output tail of a process that failed without a failing test file to explain it: a unit or
   * other lane process that exited non-zero, an isolation re-run, npm ci, or a build/lint command.
   * Before, only a unit lane exit kept its output; an npm ci or build failure left "exit 1" and the
   * command, and an e2e worker crash left nothing to read. The step label, both output tails and the
   * unhandled-error messages are credential-masked before they are cut or kept. A process entry never
   * pushes out a named test failure: when the budget is full it is left out and truncated is set.
   */
  captureProcessExit(process: ProcessExit, reporterJson: string | null = null): void {
    const tail = (output: string): string => {
      const kept = maskedTail(output);
      if (kept.cut) this.truncated = true;
      return kept.text;
    };
    const entry: ProcessFailure = { ...process, step: maskedLabel(process.step, 200), stdout: tail(process.stdout), stderr: tail(process.stderr) };
    if (reporterJson && reporterJson.length <= 16 * 1024) {
      try {
        const report = JSON.parse(reporterJson);
        if (report?.v === 1 && Number.isSafeInteger(report.unhandledErrors) && report.unhandledErrors > 0) {
          const messages = Array.isArray(report.messages)
            ? report.messages.slice(0, 5).filter((message: unknown): message is string => typeof message === 'string').map((message: string) => maskedLabel(message, 400))
            : [];
          entry.unhandled = { count: report.unhandledErrors, messages };
        }
      } catch { /* A malformed optional reporter file cannot erase the process evidence. */ }
    }
    const size = entryBytes(entry);
    if (this.bytes + size > ENTRY_LIMIT) {
      this.truncated = true;
      return;
    }
    this.processFailures.push(entry);
    this.bytes += size;
  }

  serialize(): string {
    return JSON.stringify({ version: 1, truncated: this.truncated, failures: this.failures, ...(this.processFailures.length ? { processFailures: this.processFailures } : {}) }) + '\n';
  }
}
