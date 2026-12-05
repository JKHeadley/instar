/**
 * scrubReportText — the one choke point that cleans free text before a
 * degradation report leaves DegradationReporter (CMT-2507).
 *
 * WHY: about 400 call sites build a report `reason` from raw error text. A
 * failed child process's error message is `Command failed: <the whole command
 * line>\n<stderr>`, and for an LLM CLI call the command line IS the prompt (and
 * sometimes the message being judged). The reporter put that text, unchanged,
 * into the console log, the in-memory list served by /health/degradations,
 * degradations.json on disk, the remediation queue, and the feedback report it
 * files upstream. Fixing 400 call sites one by one never finishes; cleaning the
 * text once, where every sink reads it, does.
 *
 * WHAT it does, in order:
 *   1. Finds the first command-failure marker or the first stack-frame line
 *      ("    at fn (file.js:1:2)"). Markers: Node's "Command failed:", the fixed
 *      forms "Command failed (exit code 1, signal SIGTERM):" and "Command failed
 *      with exit code 1:", and the execa forms "Command failed with ENOENT:",
 *      "Command was killed with SIGTERM (Terminated):" and "Command timed out
 *      after 5000 milliseconds:" (one to three spaces or no-break spaces between
 *      words). Everything from there on is dropped: a command line can span many
 *      lines, so cutting to end-of-line is not enough, and stack frames and an
 *      inspected `[cause]:` follow the message they belong to. The marker's own
 *      fixed label is kept. A fixed form already in the text before the cut
 *      ("Command failed (exit code 1)", "cli-exit") is kept because it is before
 *      the cut.
 *   2. From the dropped part, keeps ONLY phrases from a closed vocabulary (exit
 *      code/status, signal, errno codes, SQLITE_* codes, the ABI-mismatch code,
 *      "timed out after N ms", the provider's "auth: <kind>" verdict, the CLI
 *      turn-limit subtype, an LLM error-class label, a handful of fixed OS
 *      storage phrases). Free text never survives this step. The kept phrases
 *      are what storage-error naming (isStorageError) and ErrorCodeExtractor
 *      read, so they still see what they need.
 *   3. Runs the shared credential scrubber (scrubForStore) over what is left.
 *   4. Caps the length (300 characters for a reason by default). The cap cuts
 *      the free-text HEAD first. The fixed suffix (marker label + kept phrases)
 *      is only shortened when it alone exceeds the cap, which needs an unusually
 *      long fixed label: then whole kept phrases are dropped from the end, and
 *      only as a last resort the label itself is shortened. A kept phrase is
 *      never cut in the middle.
 *
 * Pure, synchronous, never throws, and idempotent: scrubbing scrubbed text
 * returns it unchanged. Short ordinary text (no marker, no stack frame, no
 * credential shape, under the cap) is returned byte for byte.
 *
 * LINEAR TIME (review finding, 2026-11-30): this runs synchronously on every
 * report, so every regex here is bounded. Each quantifier has a fixed upper
 * bound or ranges over a class that the next token cannot also match; repeated
 * items need a literal separator; no alternative can start the same way as
 * another. The input is sliced to 20,000 characters first. The timing tests in
 * tests/unit/report-choke-point.test.ts pin hostile inputs under a budget.
 *
 * HONEST COVERAGE: pattern-based. A provider that echoes the prompt WITHOUT a
 * command-failure marker passes through, held only by the length cap. Text a
 * caller puts BEFORE the marker is kept (it is the caller's own words), and a
 * cause appended without any marker is kept too. Per-site fixes that report a
 * structured cause stay the real fix; this is the floor.
 */

import { scrubForStore } from '../core/durableSecretScrub.js';
import { LLM_ERROR_CLASSES } from '../core/llmErrorClass.js';

/** Default cap for a report reason (Chief decision, CMT-2507). */
export const REPORT_REASON_MAX_CHARS = 300;
/** Cap for the descriptive fields (primary / fallback / impact), which are normally fixed prose. */
export const REPORT_FIELD_MAX_CHARS = 1000;
/** Input is sliced to this before any regex work, so a huge blob costs a bounded scan. */
const PRE_SLICE_CHARS = 20_000;
/** Bound on the kept fixed-class list. */
const MAX_KEPT_PHRASES = 8;
const MAX_KEPT_CHARS = 120;

export const COMMAND_TEXT_REMOVED = 'command text removed';
export const STACK_TEXT_REMOVED = 'stack trace removed';

export interface ScrubReportTextResult {
  /** The cleaned text. */
  text: string;
  /** A command-failure marker was found and the text after it dropped. */
  command: boolean;
  /** A stack-frame line was found and it and everything after it dropped. */
  stack: boolean;
  /** Credential spans the shared scrubber replaced (or it withheld the field). */
  credentials: number;
  /** The text was longer than the cap and was shortened. */
  capped: boolean;
  /** Any of the above happened (the text differs from the input). */
  changed: boolean;
}

export interface ScrubReportTextOptions {
  /** Length cap. Default REPORT_REASON_MAX_CHARS. Never below 40. */
  maxChars?: number;
}

// ── Patterns. Case-SENSITIVE throughout unless noted: a code alphabet such as
// [A-Z0-9_] must not also match the lowercase words of a neighbouring
// alternative (with /i, "code [A-Z…]" swallowed "killed", which made the item
// loop ambiguous and the match exponential).

/** One to three spaces or no-break spaces between the words of a marker. */
const SP = '[ \\u00A0]{1,3}';
/** One fixed fact inside "Command failed (…)". Every alternative starts with a different literal. */
const ITEM =
  `(?:exit${SP}(?:code|status)${SP}-?\\d{1,5}` +
  `|signal${SP}SIG[A-Z0-9]{2,10}` +
  `|killed` +
  `|code${SP}[A-Z][A-Z0-9_]{1,29}\\b)`;
/** "(ITEM, ITEM, …)": a literal ", " is REQUIRED between items, and at most 7 items. */
const FIXED_PAREN = `${SP}\\(${ITEM}(?:,${SP}${ITEM}){0,6}\\)`;

/**
 * A command-failure marker; group 1 is the fixed label that is kept. Every
 * branch is a fixed phrase with bounded numbers / codes, then optional spaces
 * and the colon that introduces the echoed command line.
 */
const COMMAND_MARKER = new RegExp(
  `([Cc]ommand${SP}(?:` +
    `failed(?:${SP}with${SP}(?:exit${SP}code${SP}-?\\d{1,5}|[A-Z][A-Z0-9_]{1,29}\\b))?(?:${FIXED_PAREN})?` +
    `|was${SP}killed${SP}with${SP}SIG[A-Z0-9]{2,10}(?:${SP}\\([A-Za-z][A-Za-z ]{0,29}\\))?` +
    `|timed${SP}out${SP}after${SP}\\d{1,9}${SP}milliseconds` +
  `))[ \\u00A0]{0,3}:`,
);

/**
 * A V8 stack-frame line: indented "at", then (within 400 characters) a location
 * ending in <name>:line:column ("provider.js:10:5", "node:internal/vm:209:10",
 * "[eval]:4:13"). The character before ":line:column" must not be a digit, so an
 * indented prose line such as "  at 10:30:45 the job ran" is not a frame. All
 * quantifiers are bounded; the lazy run stops at a newline.
 */
const STACK_FRAME = /\n[ \t]{1,16}at [^\n]{0,400}?[A-Za-z_\]/.)-]:\d{1,7}:\d{1,7}/;

const LLM_CLASS_ALT = [...LLM_ERROR_CLASSES]
  .sort((a, b) => b.length - a.length)
  .map((c) => c.replace(/[-]/g, '\\-'))
  .join('|');

/**
 * The closed vocabulary that may survive from the dropped part. Each entry is a
 * fixed phrase shape — a bounded number, a code from a fixed alphabet, or a
 * word from a fixed list — never free text. All quantifiers are bounded.
 */
const KEEP_PATTERNS: readonly RegExp[] = [
  /\bexit (?:code|status) -?\d{1,5}\b/gi,
  /\bsignal SIG[A-Z0-9]{2,10}\b/g,
  /\bSIG(?:TERM|KILL|INT|HUP|ABRT|SEGV|PIPE|BUS|QUIT)\b/g,
  /\bE(?:NOSPC|DQUOT|IO|ROFS|ACCES|PERM|NOENT|NOTDIR|ISDIR|FBIG|MFILE|NFILE|NOTEMPTY|XDEV|CONNREFUSED|CONNRESET|TIMEDOUT|PIPE|2BIG|AGAIN|BUSY|NOMEM|ADDRINUSE|HOSTUNREACH|NOTFOUND)\b/g,
  /\bSQLITE_[A-Z0-9_]{2,30}\b/g,
  /\bNODE_MODULE_VERSION \d{1,4}\b/g,
  /\btimed out after \d{1,9} ?(?:ms|milliseconds|s|seconds)\b/gi,
  /\bauth: (?:expired|no-auth|rejected|signed-out|not-logged-in)\b/g,
  /\bsubtype: error_max_turns\b/g,
  new RegExp(`\\b(?:error ?class|class)[=: ]{1,3}(?:${LLM_CLASS_ALT})\\b`, 'gi'),
  /\b(?:no space left on device|database is locked|database disk image is malformed|disk I\/O error|read-only file system|permission denied|out of memory)\b/gi,
];

function keptPhrases(dropped: string): string[] {
  const found: Array<{ at: number; phrase: string }> = [];
  for (const re of KEEP_PATTERNS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(dropped)) !== null) {
      found.push({ at: m.index, phrase: m[0] });
      if (m[0].length === 0) re.lastIndex++;
      if (found.length > 400) break; // bounded work on a flood of keep-list words
    }
  }
  found.sort((a, b) => a.at - b.at);
  const out: string[] = [];
  const seen = new Set<string>();
  let chars = 0;
  for (const { phrase } of found) {
    const key = phrase.toLowerCase();
    if (seen.has(key)) continue;
    if (out.length >= MAX_KEPT_PHRASES || chars + phrase.length > MAX_KEPT_CHARS) break;
    seen.add(key);
    out.push(phrase);
    chars += phrase.length + 2;
  }
  return out;
}

/**
 * Build the fixed suffix so that it fits in `maxChars`: drop whole kept phrases
 * from the end first, and only if the label alone is still too long, shorten
 * the label (fixed vocabulary, so a shortened label carries no free text).
 */
function fitSuffix(label: string, removed: string, kept: string[], maxChars: number): string {
  const list = [...kept];
  const build = (l: string) => `${l}[${removed}${list.length ? `; kept: ${list.join(', ')}` : ''}]`;
  let s = build(label);
  while (s.length > maxChars && list.length > 0) {
    list.pop();
    s = build(label);
  }
  if (s.length > maxChars) {
    const room = maxChars - (s.length - label.length) - 1;
    s = build(room > 0 ? `${label.slice(0, room)}…` : '');
  }
  return s;
}

function toText(input: unknown): string {
  if (typeof input === 'string') return input;
  if (input === null || input === undefined) return '';
  try {
    return String(input);
  } catch { // @silent-fallback-ok — a hostile toString must not make report() throw; the reason becomes empty rather than raw.
    return '';
  }
}

/**
 * Clean one piece of report text. See the module comment for the steps.
 */
export function scrubReportText(input: unknown, options: ScrubReportTextOptions = {}): ScrubReportTextResult {
  const original = toText(input);
  const maxChars = Math.max(40, options.maxChars ?? REPORT_REASON_MAX_CHARS);
  const boundedReport = original.length > PRE_SLICE_CHARS ? original.slice(0, PRE_SLICE_CHARS) : original;

  // ── 1 + 2. Cut at the first command marker or stack frame; keep fixed phrases.
  const marker = COMMAND_MARKER.exec(boundedReport);
  const frame = STACK_FRAME.exec(boundedReport);
  let head = boundedReport;
  let suffix = '';
  let command = false;
  let stack = false;
  if (marker && (!frame || marker.index < frame.index)) {
    command = true;
    head = boundedReport.slice(0, marker.index);
    const kept = keptPhrases(boundedReport.slice(marker.index + marker[0].length));
    suffix = fitSuffix(`${marker[1]}: `, COMMAND_TEXT_REMOVED, kept, maxChars);
  } else if (frame) {
    stack = true;
    head = boundedReport.slice(0, frame.index).replace(/[ \t\r\n]{1,64}$/, '');
    const kept = keptPhrases(boundedReport.slice(frame.index));
    suffix = fitSuffix(head ? ' ' : '', STACK_TEXT_REMOVED, kept, maxChars);
  }

  // ── 3. Credential scrub over the free-text head (the suffix is fixed vocabulary).
  const scrubbed = scrubForStore(head);
  const credentials = scrubbed.redactions.length;
  head = scrubbed.text;

  // ── 4. Cap: the head is cut first; the suffix already fits (fitSuffix).
  let capped = original.length > PRE_SLICE_CHARS;
  const budget = maxChars - suffix.length;
  if (head.length > budget) {
    head = budget > 1 ? `${head.slice(0, budget - 1)}…` : '';
    capped = true;
  }
  const out = head + suffix;

  return {
    text: out,
    command,
    stack,
    credentials,
    capped,
    changed: out !== original,
  };
}
