import path from 'node:path';
import { topFileTimings, type ParsedLaneReport } from './laneReport.js';
import { scrubForStore } from '../core/durableSecretScrub.js';
import { FAILURE_MESSAGE_MAX } from './laneReport.js';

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

/**
 * Any assertion text that opens like a cut notice ("[BOUNDED INPUT"), whether the parser's own
 * leading-cut disclosure from boundedTail or a reporter's imitation of it. The notice text comes
 * with untrusted text and is never echoed.
 */
const CUT_NOTICE_LIKE = /^\s*\[\s*BOUNDED INPUT/i;
export const TAIL_WITHHELD = '[withheld: this assertion message was cut by the parser, or opens like a cut notice, so none of it is kept here; the raw report copy has it]';
export const HEAD_CUT_MARK = ' [cut at the parser bound: the last partial value is left out]';
export const MASK_FAILED = '[REDACTED:failure-text-mask-error]';
/** The start of the parser's file-level fallback message (laneReport fileLevelFallbackMessage). */
const FALLBACK_PREFIX = 'file-level failure (status ';
const FALLBACK_BASE = /^file-level failure \(status ([a-z]+), no message from the reporter\): (no test results|\d+ [a-z]+(?:, \d+ [a-z]+)*)/;
/** The status words the fallback may name and still be kept: every other word may be a 40-character cut and is withheld. */
const FALLBACK_WORDS = new Set(['passed', 'failed', 'skipped', 'pending', 'todo', 'disabled', 'unknown', 'missing']);
const FALLBACK_NONE_FOUND = '; lane reporter checked suite/hook errors and unhandled errors for this file: none found';
/**
 * The cause comes from the lane reporter's causes file (`<lane>.errors.json.causes.json`), never from the JSON report,
 * so the pointer names that file. Keeping it is best effort and happens after this text is written, so the text says
 * "if kept" and what the file holds: the reporter's own bounded first line, not masked (CMT-5043).
 */
export const FALLBACK_CAUSE_WITHHELD = '; cause: [withheld: the lane reporter cause may have been cut before masking; if a red run kept it, the matching .errors.json.causes.json beside the raw report copies holds the reporter\'s bounded, unmasked line]';
export const FALLBACK_WITHHELD = 'file-level failure (no message from the reporter; its status, test outcomes or cause may have been cut before masking, so they are withheld here; a raw report copy, if one was kept, has the status and outcomes, and a matching .errors.json.causes.json, if kept, has the lane reporter cause)';

/**
 * The parser's fallback text, or any message opening like it, built only from fixed words. Its
 * status words were cut at 40 characters and a lane reporter cause at 240 (with an ellipsis), both
 * below the 400-character head bound, so a value cut there has no marker to find. Only the closed
 * status vocabulary and the fixed "none found" sentence are kept; a cause is always withheld, and
 * anything else gives the fixed FALLBACK_WITHHELD reason.
 */
function fallbackSummary(text: string): string {
  const m = FALLBACK_BASE.exec(text);
  if (!m) return FALLBACK_WITHHELD;
  const words = [m[1], ...(m[2] === 'no test results' ? [] : m[2].split(', ').map(part => part.slice(part.indexOf(' ') + 1)))];
  if (!words.every(word => FALLBACK_WORDS.has(word))) return FALLBACK_WITHHELD;
  const rest = text.slice(m[0].length);
  const whole = text.length < FAILURE_MESSAGE_MAX;
  if (rest === '' && whole) return m[0];
  if (rest === FALLBACK_NONE_FOUND && whole) return m[0] + FALLBACK_NONE_FOUND;
  if (rest.startsWith('; cause: ')) return m[0] + FALLBACK_CAUSE_WITHHELD;
  return FALLBACK_WITHHELD;
}

/**
 * Named failure text (a test name, an assertion message, a suite or file-level message) with
 * recognized credentials masked, for the private summary only. The parser bounded this text before
 * it reaches here, and a value cut at a bound can be too short for any pattern to recognize, so:
 * - kind 'tail' (an assertion message kept by boundedTail, at most failureFullChars): text that opens
 *   like a cut notice, the parser's or an imitation, is withheld whole behind TAIL_WITHHELD (a cut can
 *   leave a value or a key block's lost opening line anywhere in it). Other text is whole and is masked.
 * - kind 'head' (a suite, file-level, first-failure or fallback message cut by the parser at
 *   FAILURE_MESSAGE_MAX with no marker): the fallback, or text opening like it, is rebuilt from fixed
 *   words only (fallbackSummary). Other text of exactly that length or more may stop mid-value, so its
 *   last partial line (or, on one line, its last run of non-space characters and the spaces before it)
 *   is dropped and HEAD_CUT_MARK added. A shorter text is whole and is only masked.
 * - kind 'whole' (a test name, which the parser lists only when within its bound): masked only.
 * Then private key blocks are masked by their markers (a BEGIN with no END masks to the end, an END
 * whose BEGIN was cut away masks back to the start) and the shared scrubber runs; both fail closed,
 * and any other fault withholds the text. Text already cut by the parser is never claimed safe beyond
 * these recognized formats.
 */
export function maskedFailureText(text: string, kind: 'tail' | 'head' | 'whole'): string {
  try {
    let kept = text;
    let suffix = '';
    if (kind === 'tail' && CUT_NOTICE_LIKE.test(kept)) return TAIL_WITHHELD;
    if (kind === 'head' && kept.startsWith(FALLBACK_PREFIX)) return fallbackSummary(kept);
    if (kind === 'head' && kept.length >= FAILURE_MESSAGE_MAX) {
      const newline = kept.lastIndexOf('\n');
      kept = newline !== -1 ? kept.slice(0, newline) : kept.replace(/\s*\S*$/, '');
      suffix = HEAD_CUT_MARK;
    }
    return scrubForStore(maskKeyBlocks(kept)).text + suffix;
  } catch {
    return MASK_FAILED;
  }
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

/** The name a bounded summary of an oversize raw report is kept under, beside where the report would be. */
export const OVERSIZE_SUMMARY_SUFFIX = '.summary.json';
/** One oversize-report summary is at most this many bytes. */
export const OVERSIZE_SUMMARY_MAX_BYTES = 64 * 1024;
/** At most this many summaries are held during a run (one per lane process or re-run report). */
export const OVERSIZE_SUMMARIES_MAX = 64;
const SUMMARY_FAILED_FILES_MAX = 200;
const SUMMARY_SLOWEST_FILES_MAX = 20;
const count = (n: unknown): number => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : 0);

/**
 * Whether a reported path may be kept: it is exactly one of the files the run assigned to this
 * report (`trusted`: the lane's inventory, or the one file a solo re-run runs), it is a relative
 * path under tests/ of at most 200 characters with no control character and no '..' part, and the
 * credential masks leave it unchanged. Report text alone never makes a path trusted.
 */
function keepablePath(file: string, trusted: ReadonlySet<string>): boolean {
  if (!trusted.has(file)) return false;
  if (!file.startsWith('tests/') || file.length > 200 || /[\u0000-\u001f\u007f]/.test(file) || file.split('/').some(part => part === '..')) return false;
  return maskedLabel(file, 200) === file;
}

export interface OversizeReportSummary {
  v: 1;
  kind: 'oversize-report-summary';
  /** Every file the parsed report held, and the sums of its test counts. */
  totals: { files: number; passed: number; failed: number; skipped: number; todo: number; timedFiles: number; timedMs: number };
  /** Failed files first, in report order: counts and flags only, never a message or test name. */
  failedFiles: Array<{ file: string; passed: number; failed: number; skipped: number; todo: number; fileLevelFailure?: true; ms?: number }>;
  /** The slowest files after the failed ones (vitest start/end wall time, whole ms). */
  slowestFiles: Array<{ file: string; ms: number }>;
  /** What was left out: failed files past the limit or the byte cap, report files whose path was not kept (each counted once), slowest entries cut for size. */
  omitted: { failedFiles: number; unsafePaths: number; slowestFiles: number };
  /** True whenever anything above was left out. */
  truncated: boolean;
}

/**
 * A bounded summary of a parsed lane report, for when the raw report itself is too large to keep.
 * Built only from the already-parsed counts and times (the oversize file is never read again):
 * failed files before slow files, counts and whole milliseconds only, no test name, assertion
 * text or file-level message, and only paths that pass keepablePath against `trusted`. A path not
 * kept is counted once, before either list is built, so it can neither appear in nor vanish from
 * the slowest list uncounted. The final line (with its newline and its real `truncated` value) is
 * always at most OVERSIZE_SUMMARY_MAX_BYTES; whatever is cut is counted and marks `truncated`.
 */
export function summarizeOversizeReport(report: ParsedLaneReport, trusted: ReadonlySet<string>): OversizeReportSummary {
  const totals = { files: 0, passed: 0, failed: 0, skipped: 0, todo: 0, timedFiles: 0, timedMs: 0 };
  const failedFiles: OversizeReportSummary['failedFiles'] = [];
  const omitted = { failedFiles: 0, unsafePaths: 0, slowestFiles: 0 };
  // Only kept paths go on to either list; a withheld path is counted here, once.
  const keptFiles: ParsedLaneReport = { files: new Map() };
  for (const [file, c] of report.files) {
    totals.files++;
    totals.passed += count(c.passed); totals.failed += count(c.failed); totals.skipped += count(c.skipped); totals.todo += count(c.todo);
    const ms = typeof c.ms === 'number' && Number.isFinite(c.ms) && c.ms >= 0 ? Math.round(c.ms) : undefined;
    if (ms !== undefined) { totals.timedFiles++; totals.timedMs += ms; }
    if (!keepablePath(file, trusted)) { omitted.unsafePaths++; continue; }
    keptFiles.files.set(file, c);
    if (!(count(c.failed) > 0 || c.fileLevelFailure)) continue;
    if (failedFiles.length >= SUMMARY_FAILED_FILES_MAX) { omitted.failedFiles++; continue; }
    failedFiles.push({ file, passed: count(c.passed), failed: count(c.failed), skipped: count(c.skipped), todo: count(c.todo), ...(c.fileLevelFailure ? { fileLevelFailure: true as const } : {}), ...(ms !== undefined ? { ms } : {}) });
  }
  const slowestFiles: OversizeReportSummary['slowestFiles'] = topFileTimings(keptFiles, SUMMARY_SLOWEST_FILES_MAX).map(t => ({ file: t.file, ms: Math.round(t.ms) }));
  const summary: OversizeReportSummary = { v: 1, kind: 'oversize-report-summary', totals, failedFiles, slowestFiles, omitted, truncated: false };
  const sync = (): void => { summary.truncated = omitted.failedFiles + omitted.unsafePaths + omitted.slowestFiles > 0; };
  // The real final line: its actual truncated value and its newline, re-measured after every cut.
  const size = (): number => Buffer.byteLength(JSON.stringify(summary)) + 1;
  sync();
  // Slow files leave before failed files do.
  while (size() > OVERSIZE_SUMMARY_MAX_BYTES && summary.slowestFiles.length) { summary.slowestFiles.pop(); omitted.slowestFiles++; sync(); }
  while (size() > OVERSIZE_SUMMARY_MAX_BYTES && summary.failedFiles.length) { summary.failedFiles.pop(); omitted.failedFiles++; sync(); }
  return summary;
}

interface RawReportFs {
  exists(p: string): boolean;
  mkdirp(p: string): void;
  writeFile(p: string, data: string | Uint8Array, options?: { mode: number; flag: 'wx' }): void;
  removeTree(p: string): Promise<void>;
  readRegularBounded?(p: string, maxBytes: number): { data: Uint8Array; bytes: number } | { skipped: 'over' | 'not-regular' | 'unreadable' };
}

/** Ceiling for one lane reporter causes file. The reporter writes at most 10 bounded causes (FILE_CAUSES_MAX), so a
 *  real one is a few KiB; anything larger is not kept. */
export const CAUSES_FILE_MAX_BYTES = 64 * 1024;

/**
 * Copies the run's raw reports that exist into `<runDir>/.local-verify-reports/`, each at most
 * RAW_REPORT_MAX_BYTES and all together at most RAW_REPORTS_TOTAL_BYTES, judged on the bytes
 * actually read, and copied byte for byte. A report left out for size that has a summary in
 * `summaries` (keyed by its file name) gets `<name>.summary.json` instead, counted in the same
 * total; it is never read again to build one. Only regular files are read, through a bounded reader that never blocks on a
 * FIFO or follows a symlink; without that reader nothing is read. Copies are private (0600) and
 * write-once. Diagnostic only: it never decides a verdict, and the caller logs a failure.
 */
export async function keepRawReports(
  fs: RawReportFs, runDir: string, files: readonly string[],
  summaries: ReadonlyMap<string, OversizeReportSummary> = new Map(),
  causeFiles: readonly string[] = [],
): Promise<{ dir: string; kept: number; bytes: number; skipped: string[]; summarized: number; causesKept: number }> {
  const dir = path.join(runDir, RAW_REPORTS_DIR);
  await fs.removeTree(dir);
  let kept = 0;
  let bytes = 0;
  let summarized = 0;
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
      if (r.skipped !== 'over') { skipped.push(`${name}: ${r.skipped}`); continue; }
      const reason = limit < RAW_REPORT_MAX_BYTES ? `${name}: total would pass ${RAW_REPORTS_TOTAL_BYTES}` : `${name}: over ${RAW_REPORT_MAX_BYTES} bytes`;
      const summary = summaries.get(name);
      const text = summary ? JSON.stringify(summary) + '\n' : null;
      const summaryBytes = text === null ? 0 : Buffer.byteLength(text);
      if (text === null || summaryBytes > OVERSIZE_SUMMARY_MAX_BYTES || bytes + summaryBytes > RAW_REPORTS_TOTAL_BYTES) { skipped.push(reason); continue; }
      // A summary that cannot be written is only a lost diagnostic: it never stops the reports after
      // it. Its bytes are counted either way, since a failed write may have left part of it.
      bytes += summaryBytes;
      try {
        if (kept === 0 && summarized === 0) fs.mkdirp(dir);
        fs.writeFile(path.join(dir, name + OVERSIZE_SUMMARY_SUFFIX), text, { mode: 0o600, flag: 'wx' });
        summarized++;
        skipped.push(`${reason} (bounded summary kept)`);
      } catch {
        skipped.push(`${reason} (bounded summary could not be written)`);
      }
      continue;
    }
    if (kept === 0 && summarized === 0) fs.mkdirp(dir);
    // Written as the raw bytes read, and counted by their real length: never re-encoded.
    fs.writeFile(path.join(dir, name), r.data, { mode: 0o600, flag: 'wx' });
    kept++;
    bytes += r.data.byteLength;
  }
  // Lane reporter causes files (CMT-5043), only after every report and summary, so they never take room
  // a report would have had. Each is read regular and bounded at CAUSES_FILE_MAX_BYTES within the room
  // left; its bytes are counted before the write (a failed write may have left part of it); a fault on
  // one is isolated. Private (0600) and write-once; never read into the masked failure evidence.
  let causesKept = 0;
  for (const f of causeFiles) {
    const name = path.basename(f);
    try {
      if (seen.has(name) || !fs.exists(f)) continue;
      seen.add(name);
      if (!fs.readRegularBounded) { skipped.push(`${name}: no bounded reader`); continue; }
      const room = RAW_REPORTS_TOTAL_BYTES - bytes;
      if (room <= 0) { skipped.push(`${name}: total would pass ${RAW_REPORTS_TOTAL_BYTES}`); continue; }
      const limit = Math.min(CAUSES_FILE_MAX_BYTES, room);
      const r = fs.readRegularBounded(f, limit);
      if ('skipped' in r) {
        skipped.push(r.skipped !== 'over' ? `${name}: ${r.skipped}`
          : limit < CAUSES_FILE_MAX_BYTES ? `${name}: total would pass ${RAW_REPORTS_TOTAL_BYTES}` : `${name}: over ${CAUSES_FILE_MAX_BYTES} bytes`);
        continue;
      }
      bytes += r.data.byteLength;
      if (kept === 0 && summarized === 0 && causesKept === 0) fs.mkdirp(dir);
      fs.writeFile(path.join(dir, name), r.data, { mode: 0o600, flag: 'wx' });
      causesKept++;
    } catch {
      skipped.push(`${name}: could not be kept`);
    }
  }
  return { dir, kept, bytes, skipped, summarized, causesKept };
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
  private summaries = new Map<string, OversizeReportSummary>();
  private summariesDropped = 0;

  /**
   * Keeps a bounded summary of a parsed lane report under its raw file's name, for keepRawReports
   * to use if that raw file is too large to keep. `trusted` is the files the run assigned to that
   * report (the lane's inventory, or the one file of a solo re-run); no other path is kept. At most OVERSIZE_SUMMARIES_MAX are held; a later
   * report of the same name replaces the earlier summary.
   */
  noteReport(reportPath: string, report: ParsedLaneReport, trusted: readonly string[]): void {
    const name = path.basename(reportPath);
    if (!this.summaries.has(name) && this.summaries.size >= OVERSIZE_SUMMARIES_MAX) { this.summariesDropped++; return; }
    this.summaries.set(name, summarizeOversizeReport(report, new Set(trusted)));
  }

  /** The held summaries, by raw report file name, and how many were not held for the limit. */
  reportSummaries(): { summaries: ReadonlyMap<string, OversizeReportSummary>; dropped: number } {
    return { summaries: this.summaries, dropped: this.summariesDropped };
  }

  capture(lane: string, report: ParsedLaneReport): void {
    for (const [file, counts] of report.files) {
      if (!counts.failed) continue;
      const tests = counts.failedTests ?? [];
      if ((counts.assertionFailures ?? 0) > tests.length) this.truncated = true;
      // Names and messages are masked into new entries; the parsed report is never changed.
      const messages: Array<{ lane: string; file: string; test?: string; message: string }> = tests.map(t => ({ lane, file, test: maskedFailureText(t.name, 'whole'), message: maskedFailureText(t.full, 'tail') }));
      if (!tests.length || counts.fileLevelFailure) messages.push({ lane, file, test: undefined, message: counts.message == null ? 'File failed without an assertion message' : maskedFailureText(counts.message, 'head') });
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
