/**
 * Report-reason ratchet (CMT-2507) — no NEW `reason:` built from raw error text.
 *
 * A failed child process's error message repeats its whole command line, and
 * for an LLM CLI call that command line is the prompt. ~400 sites built a
 * report `reason` from `err.message` / `errMsg` / `String(err)`. The reporter
 * now cleans every report at one choke point (src/monitoring/scrubReportText.ts),
 * but that is the floor; a site that reports a structured cause is the fix.
 *
 * This ratchet records today's sites as a FROZEN baseline
 * (scripts/report-reason-raw-error-baseline.json) and fails on:
 *   1. a site not in the baseline (a new one, or an existing line edited), and
 *   2. a baseline bigger than MAX_BASELINE below, so regenerating the file
 *      cannot quietly grow it: raising the number is a visible two-file edit.
 *
 * Fixing a NEW site: report a fixed cause (an exit code, an error class label
 * such as classifyLlmError(err)) instead of the
 * message, or wrap it in scrubReportText(...).text, or, when the value really
 * is not error text, add `// report-reason-ok: <why>` on that line.
 *
 * After FIXING or editing baselined sites, regenerate the baseline and lower
 * MAX_BASELINE to the new count:
 *   node scripts/report-reason-raw-error-scan.mjs --write-baseline
 *
 * Pure file scan: no server, no CLI.
 */
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  scanReasonSites,
  scanContent,
  isRawErrorValue,
  readBaseline,
} from '../../scripts/report-reason-raw-error-scan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Pinned 2026-11-30 at the choke point's introduction. ONLY LOWER THIS. */
const MAX_BASELINE = 388;

describe('report-reason ratchet: no new reason built from raw error text', () => {
  const baseline = readBaseline() as { count: number; keys: string[] };

  it('the baseline is well-formed and no larger than the pinned maximum', () => {
    expect(Array.isArray(baseline.keys)).toBe(true);
    expect(baseline.count).toBe(baseline.keys.length);
    expect(new Set(baseline.keys).size).toBe(baseline.keys.length);
    expect(
      baseline.keys.length,
      `The baseline grew past ${MAX_BASELINE}. It may only shrink: fix the new site instead of regenerating over it.`,
    ).toBeLessThanOrEqual(MAX_BASELINE);
  });

  it('every raw-error reason site in src/ is in the frozen baseline', () => {
    const known = new Set(baseline.keys);
    const fresh = scanReasonSites(ROOT).filter((k: string) => !known.has(k));
    expect(
      fresh,
      'New `reason:` values built from raw error text (err.message / errMsg / String(err) / ${err} / err.stack).\n' +
        'Error text can carry a whole command line, which is the prompt. Report a fixed cause instead ' +
        '(an exit code, classifyLlmError(err)), or wrap it in scrubReportText(...).text, ' +
        'or mark a non-error value with `// report-reason-ok: <why>`.\n' +
        'If you only edited or fixed baselined lines: node scripts/report-reason-raw-error-scan.mjs --write-baseline, ' +
        'then lower MAX_BASELINE in this test.',
    ).toEqual([]);
  });

  describe('the scanner itself (both sides of the boundary)', () => {
    it('flags raw error reads', () => {
      for (const v of [
        ' err.message,',
        ' `failed: ${(err as Error).message}`,',
        ' errMsg,',
        ' String(err),',
        ' `x ${err}`,',
        ' error.stack ?? "",',
        // describeExecFailure is NOT a safe helper: it returns a non-execFile message unchanged.
        ' describeExecFailure({ message: err.message }),',
      ]) expect(isRawErrorValue(v), v).toBe(true);
    });

    it('does not flag fixed causes or reads inside a safe helper', () => {
      for (const v of [
        " 'timeout',",
        ' `exit code ${code}`,',
        ' classifyLlmError(err),',
        ' scrubReportText(err.message).text,',
        ' redactSpawnError(err),',
        ' `PromptGate failed (${classifyLlmError(err)})`,',
        ' string;',
      ]) expect(isRawErrorValue(v), v).toBe(false);
    });

    it('reads a value that starts on the next line, skips comments, and honours the opt-out', () => {
      const src = [
        'reporter.report({',
        '  reason:',
        '    `failed: ${err.message}`,',
        '});',
        '// reason: err.message in a comment',
        'x({ reason: err.message }); // report-reason-ok: test fixture',
        'y({ reason: err.message });',
        'y({ reason: err.message });',
      ].join('\n');
      expect(scanContent('src/x.ts', src)).toEqual([
        'src/x.ts::reason: ⏎ `failed: ${err.message}`,::0',
        'src/x.ts::y({ reason: err.message });::0',
        'src/x.ts::y({ reason: err.message });::1',
      ]);
    });
  });
});
