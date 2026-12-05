#!/usr/bin/env node
/**
 * report-reason-raw-error-scan.mjs — the scanner behind the report-reason ratchet
 * (CMT-2507, tests/unit/report-reason-raw-error-ratchet.test.ts).
 *
 * A `reason:` built from raw error text (`err.message`, `errMsg`, `String(err)`,
 * `${err}`, `err.stack`) is how prompt and message text reached degradation
 * reports: a failed child process's message repeats its whole command line. The
 * reporter now cleans every report at one choke point (src/monitoring/
 * scrubReportText.ts), but a call site that reports a structured cause is still
 * the real fix. This scan records today's raw-error `reason:` sites as a FROZEN
 * baseline; the ratchet test fails on any site not in it, so the set can only
 * shrink.
 *
 * What counts as a site: a non-comment line under src/ with a `reason:` key
 * whose value (that line, or the next line when the value starts there) holds a
 * raw-error read OUTSIDE a safe helper call (safeErrorDetail, scrubReportText,
 * classifyLlmError, redactSpawnError; see SAFE_CALL). A line can opt out
 * with an inline `// report-reason-ok: <why>` comment.
 *
 * COVERAGE HONESTY: a line scan, not a type-aware one. It misses a reason built
 * in a variable first (`const reason = err.message; ... { reason }`) and values
 * that span more than two lines. It is a forward ratchet, not a proof.
 *
 * Keys are `<file>::<trimmed reason line>[ ⏎ <next line>]::<occurrence>`, so a
 * line moving within its file does not change its key; editing the line does.
 *
 * Usage:
 *   node scripts/report-reason-raw-error-scan.mjs                   # list current sites
 *   node scripts/report-reason-raw-error-scan.mjs --write-baseline  # (re)generate the baseline
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BASELINE_PATH = path.join(ROOT, 'scripts', 'report-reason-raw-error-baseline.json');

const EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs']);
const REASON_KEY = /(?:^|[{,\s])reason\s*:\s*(.*)$/;
const RAW_ERROR = [
  /\.message\b/,
  /\berrMsg\b/,
  /\.stack\b/,
  /\bString\(\s*(?:err|e|error|ex|exc|cause)\s*\)/,
  /\$\{\s*(?:err|e|error|ex|exc|cause)\s*\}/,
];
/**
 * Calls whose result is safe to put in a reason, so raw reads INSIDE their
 * argument list do not count.
 *
 * - `safeErrorDetail` does not exist on this base: it comes from the unmerged
 *   leak change (PR 4167, src/core/safeErrorDetail.ts). It is listed now so
 *   that change's call sites pass once it lands. If that helper ships under a
 *   different name, its call sites read as raw (`.message` inside the call) and
 *   this ratchet fails on them, loudly, until the new name is added here; it can
 *   never silently allow anything.
 * - `describeExecFailure` is deliberately NOT listed: it returns the raw message
 *   unchanged when the message does not start with "Command failed:", so it is
 *   only safe for execFile errors and allowing it wholesale would be generous.
 *   (No reason site on this base uses it.)
 *
 * Linear: `[^()]*` runs are separated by literal parentheses, one nesting level.
 */
const SAFE_CALL = /\b(?:safeErrorDetail|scrubReportText|classifyLlmError|redactSpawnError)\s{0,8}\([^()]*(?:\([^()]*\)[^()]*)*\)/g;
const OPT_OUT = /report-reason-ok:/;

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return; // an unreadable directory has nothing to scan
  }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (EXTENSIONS.has(path.extname(e.name)) && !e.name.endsWith('.d.ts') && !e.name.endsWith('.test.ts')) out.push(full);
  }
}

/** True when the value text reads raw error text outside every safe helper call. */
export function isRawErrorValue(value) {
  const outsideHelpers = value.replace(SAFE_CALL, 'SAFE()');
  return RAW_ERROR.some((re) => re.test(outsideHelpers));
}

/** Scan one file's content. Returns the site keys (without occurrence suffix resolution). */
export function scanContent(rel, content) {
  const lines = content.split('\n');
  const keys = [];
  const seen = new Map();
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (/^(\/\/|\*|\/\*)/.test(trimmed)) continue;
    const m = REASON_KEY.exec(raw);
    if (!m) continue;
    let value = m[1];
    let keyText = trimmed;
    if (value.trim() === '' && i + 1 < lines.length) {
      value = lines[i + 1];
      keyText = `${trimmed} ⏎ ${lines[i + 1].trim()}`;
    }
    if (OPT_OUT.test(raw) || OPT_OUT.test(value)) continue;
    if (!isRawErrorValue(value)) continue;
    const n = seen.get(keyText) ?? 0;
    seen.set(keyText, n + 1);
    keys.push(`${rel}::${keyText}::${n}`);
  }
  return keys;
}

/** Every raw-error `reason:` site under <root>/src, sorted. */
export function scanReasonSites(root = ROOT) {
  const files = [];
  walk(path.join(root, 'src'), files);
  const keys = [];
  for (const abs of files) {
    const rel = path.relative(root, abs).split(path.sep).join('/');
    let content;
    try {
      content = fs.readFileSync(abs, 'utf-8');
    } catch {
      continue; // unreadable file: nothing to scan
    }
    keys.push(...scanContent(rel, content));
  }
  return keys.sort();
}

export function readBaseline(p = BASELINE_PATH) {
  return JSON.parse(fs.readFileSync(p, 'utf-8'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const keys = scanReasonSites();
  if (process.argv.includes('--write-baseline')) {
    const body = {
      note:
        'FROZEN baseline of `reason:` values built from raw error text (err.message / errMsg / String(err) / ${err} / err.stack) ' +
        'outside a safe helper (CMT-2507). May only SHRINK: tests/unit/report-reason-raw-error-ratchet.test.ts fails on a site not listed here ' +
        'and on a baseline larger than its pinned maximum. Regenerate with: node scripts/report-reason-raw-error-scan.mjs --write-baseline',
      generatedAt: new Date().toISOString().slice(0, 10),
      count: keys.length,
      keys,
    };
    fs.writeFileSync(BASELINE_PATH, `${JSON.stringify(body, null, 2)}\n`);
    console.log(`wrote ${keys.length} sites to ${path.relative(ROOT, BASELINE_PATH)}`);
  } else {
    for (const k of keys) console.log(k);
    console.log(`${keys.length} sites`);
  }
}
