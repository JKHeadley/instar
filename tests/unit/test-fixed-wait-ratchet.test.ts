// safe-fs-allow: test file — reads test sources only.

/**
 * Ratchet: fixed real-time waits in test files may only go down.
 *
 * Why: since 9 Dec, 12 of 29 green main runs needed a retry, nearly all from
 * tests that lose a race with the clock on a loaded machine. A fixed sleep
 * ("wait 200 ms and hope the work finished") is the commonest shape. Fixes are
 * shrinking that class; this ratchet stops new ones from being added. Use
 * waitFor() from tests/helpers/setup.ts (it scales with machine load) instead.
 *
 * What is counted, exactly. Every file under tests/ whose name ends .test.ts,
 * except tests/fixtures/ and this file. One count per LINE that:
 *   1. holds either
 *      a. setTimeout(<identifier>, <number>) where the line also contains
 *         `new Promise`, or the identifier is r, res, resolve or done
 *         (e.g. `await new Promise(r => setTimeout(r, 500))`,
 *         `setTimeout(resolve, 1_000)`), or
 *      a2. setTimeout(() => <r|res|resolve|done>(<args without comma or
 *         parenthesis>), <number>) on a line that contains `new Promise`
 *         (e.g. `await new Promise((resolve) => setTimeout(() => resolve(), 500))`,
 *         `new Promise(r => setTimeout(() => r(undefined), 500))`). An arrow that
 *         calls anything else, e.g. `() => reject(new Error('timeout'))` or
 *         `() => controller.abort()`, is a guard timer, not a wait, and is not
 *         counted; neither is any arrow timer on a line without `new Promise`), or
 *      b. a bare sleep(<number>) or delay(<number>) call (not obj.sleep(...),
 *         which is usually a fake clock), e.g. `await sleep(300)`;
 *   2. with that number (underscores allowed) at least 50 (FLOOR_MS);
 *   3. and is not a comment line (trimmed line starts with //, /* or *);
 *   4. and does not carry the marker `fixed-wait-ok:` (write the reason after it);
 *   5. and is not a poll tick: neither the line itself nor any of the 3 lines
 *      before it contains `while (`, `for (` or `do {`.
 * A delay given by a variable or expression (setTimeout(r, ms)) is never counted.
 *
 * Why the 50 ms floor plus the loop rule: poll ticks inside wait loops are
 * harmless (the loop re-checks until a deadline). The shared waitFor() passes
 * its interval as a variable, so it never matches. Local until()/poll helpers
 * on main tick at 1-50 ms (mostly 10-25 ms), occasionally 100-250 ms; the floor
 * drops the short ticks and the loop rule drops the longer ones written in or
 * just under a loop header. Some real fixed waits inside loops are missed; that
 * is chosen over flagging harmless code.
 *
 * Baseline: tests/unit/test-fixed-wait-ratchet.baseline.json, per-file counts
 * generated from origin/main. A file above its baseline, or a file missing from
 * the baseline with any count, fails. A file below its baseline passes; lower
 * its number in the baseline in the same change.
 *
 * Second count, ADVISORY (CMT-5041): fixed real-time DEADLINES (a literal child-process timeout, a literal timeout
 * default, a literal bound on a measured elapsed time, and vi.waitFor with its 1 s default). The rules are in
 * tests/helpers/fixedDeadlineCount.ts. The baseline is tests/unit/test-fixed-deadline.baseline.json, generated from
 * origin/main. A file above it is REPORTED in this test's output, never failed: use waitDeadlineMs() from
 * tests/helpers/loadScale.js, a named margin, or wait on the condition; or mark a deliberate one with
 * // fixed-deadline-ok: <reason>.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { countFixedDeadlines, fixedDeadlineLines } from '../helpers/fixedDeadlineCount.js';

const ROOT = path.resolve(__dirname, '..', '..');
const TESTS = path.join(ROOT, 'tests');
const SELF = 'tests/unit/test-fixed-wait-ratchet.test.ts';
const BASELINE_FILE = path.join(__dirname, 'test-fixed-wait-ratchet.baseline.json');
const DEADLINE_BASELINE_FILE = path.join(__dirname, 'test-fixed-deadline.baseline.json');

const FLOOR_MS = 50;
const SET_TIMEOUT = /setTimeout\(\s*([A-Za-z_$][\w$]*)\s*,\s*(\d[\d_]*)\s*\)/;
const RESOLVE_NAMES = new Set(['r', 'res', 'resolve', 'done']);
const ARROW_RESOLVE = /setTimeout\(\s*\(\)\s*=>\s*(?:r|res|resolve|done)\([^,()]*\)\s*,\s*(\d[\d_]*)\s*\)/;
const SLEEP_CALL = /(?:^|[^\w$.])(?:sleep|delay)\(\s*(\d[\d_]*)\s*\)/;
const LOOP_HEADER = /\b(?:while|for)\s*\(|\bdo\s*\{/;
const LOOKBACK = 3;

function waitMs(line: string): number | null {
  const st = SET_TIMEOUT.exec(line);
  if (st && (line.includes('new Promise') || RESOLVE_NAMES.has(st[1]))) return Number(st[2].replace(/_/g, ''));
  const ar = ARROW_RESOLVE.exec(line);
  if (ar && line.includes('new Promise')) return Number(ar[1].replace(/_/g, ''));
  const sl = SLEEP_CALL.exec(line);
  if (sl) return Number(sl[1].replace(/_/g, ''));
  return null;
}

function countFixedWaits(text: string): number {
  const lines = text.split('\n');
  let n = 0;
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return;
    if (line.includes('fixed-wait-ok:')) return;
    const ms = waitMs(line);
    if (ms === null || ms < FLOOR_MS) return;
    if (lines.slice(Math.max(0, i - LOOKBACK), i + 1).some((l) => LOOP_HEADER.test(l))) return;
    n++;
  });
  return n;
}

function walk(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== 'fixtures' && entry.name !== 'node_modules') walk(full, out); }
    else if (entry.name.endsWith('.test.ts')) out.push(full);
  }
}

describe('fixed real-time waits in tests only go down', () => {
  it('the counter sees fixed sleeps and skips poll ticks, comments and marked lines', () => {
    expect(countFixedWaits('  await new Promise(r => setTimeout(r, 500));')).toBe(1);
    expect(countFixedWaits('  await new Promise((resolve) => setTimeout(resolve, 1_000));')).toBe(1);
    expect(countFixedWaits('  setTimeout(resolve, 200);')).toBe(1);
    expect(countFixedWaits('  await sleep(300);')).toBe(1);
    expect(countFixedWaits('  await delay(50);')).toBe(1);
    expect(countFixedWaits('  await new Promise(r => setTimeout(r, 20));')).toBe(0);
    expect(countFixedWaits('  await new Promise(r => setTimeout(r, ms));')).toBe(0);
    expect(countFixedWaits('  await clock.sleep(31_000);')).toBe(0);
    expect(countFixedWaits('  // await sleep(500);')).toBe(0);
    expect(countFixedWaits('  await sleep(500); // fixed-wait-ok: measures a real idle gap')).toBe(0);
    expect(countFixedWaits('  while (!ready()) await new Promise(r => setTimeout(r, 100));')).toBe(0);
    expect(countFixedWaits('  while (Date.now() < end) {\n    if (check()) return;\n    await new Promise(r => setTimeout(r, 100));\n  }')).toBe(0);
    expect(countFixedWaits('  setTimeout(() => emitter.emit("x"), 500);')).toBe(0);
    expect(countFixedWaits('  await new Promise((resolve) => setTimeout(() => resolve(), 500));')).toBe(1);
    expect(countFixedWaits('  await new Promise<void>(r => setTimeout(() => r(undefined), 500));')).toBe(1);
    expect(countFixedWaits('  const t = setTimeout(() => controller.abort(), 500);')).toBe(0);
    expect(countFixedWaits("  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),")).toBe(0);
  });

  it('no test file has more fixed waits than its baseline', () => {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) as { total: number; perFile: Record<string, number> };
    const files: string[] = [];
    walk(TESTS, files);
    const over: string[] = [];
    const under: string[] = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file).split(path.sep).join('/');
      if (rel === SELF) continue;
      const count = countFixedWaits(fs.readFileSync(file, 'utf8'));
      const base = baseline.perFile[rel] ?? 0;
      if (count > base) over.push(`${rel}: ${count} fixed waits, baseline ${base}`);
      else if (count < base) under.push(`${rel}: ${count} fixed waits, baseline ${base}`);
    }
    if (under.length) console.log(`Fixed waits went down; lower these in ${path.basename(BASELINE_FILE)}:\n${under.join('\n')}`);
    expect(over, 'a fixed sleep loses races on a loaded machine: wait on the condition with waitFor() from tests/helpers/setup.ts, or mark a deliberate wait with // fixed-wait-ok: <reason>').toEqual([]);
  });
});

describe('fixed real-time deadlines in tests (advisory, CMT-5041)', () => {
  it('counts the #4727 and #4732 originals and not their fixes', () => {
    // #4727 claim-intercept-lifecycle (before 51718d1b): a fixed child-process limit and a fixed helper default.
    expect(fixedDeadlineLines("      execFileSync('node', ['--check', stopHook], { timeout: 3000 });")).toEqual([{ line: 1, kind: 'D1' }]);
    expect(countFixedDeadlines("      const stdout = execFileSync('node', [postToolUseHook], {\n        input: '',\n        encoding: 'utf-8',\n        cwd: tmpDir,\n        timeout: 3000,\n      });")).toBe(1);
    expect(fixedDeadlineLines('  const timeout = opts?.timeout ?? 5000;')).toEqual([{ line: 1, kind: 'D2' }]);
    // #4727 dangerous-command-guard-fail-closed: a bound equal to the limit it measures.
    expect(fixedDeadlineLines('    expect(Date.now() - t0).toBeLessThan(5000);')).toEqual([{ line: 1, kind: 'D3' }]);
    // #4732 security-preflight-routes (before CMT-5040): vi.waitFor on its 1 s default, one line and spread over lines.
    expect(fixedDeadlineLines('    await vi.waitFor(() => expect(r.packets()).toHaveLength(1));')).toEqual([{ line: 1, kind: 'D4' }]);
    expect(fixedDeadlineLines('    await vi.waitFor(() => {\n      expect(a).toBe(1);\n    });')).toEqual([{ line: 1, kind: 'D4' }]);
    // The fixes: a load-scaled limit, a scaled default, a named margin, an explicit waitFor timeout.
    expect(countFixedDeadlines("      execFileSync('node', ['--check', stopHook], { timeout: waitDeadlineMs(3000) });")).toBe(0);
    expect(countFixedDeadlines('  const timeout = waitDeadlineMs(opts?.timeout ?? 5000);')).toBe(0);
    expect(countFixedDeadlines('    expect(Date.now() - t0).toBeLessThan(ENGINE_LIMIT_MS + SCHEDULING_MARGIN_MS);')).toBe(0);
    expect(countFixedDeadlines('    await vi.waitFor(() => {\n      expect(a).toBe(1);\n    }, { timeout: 10_000 });')).toBe(0);
  });

  it('skips what is not a fixed deadline on load-bound work', () => {
    expect(countFixedDeadlines('    expect(HANDBACK_CONSENT_TTL_MS).toBeLessThanOrEqual(120_000);')).toBe(0); // a constant, not a measurement
    expect(countFixedDeadlines('    expect(items.length).toBeLessThan(5000);')).toBe(0);
    expect(countFixedDeadlines('  const cfg = { timeout: 3000 };')).toBe(0); // no child process nearby
    expect(countFixedDeadlines("    execFileSync('node', [f], { timeout: 20 });")).toBe(0); // under the 50 ms floor
    expect(countFixedDeadlines('    await waitFor(() => expect(a).toBe(1));')).toBe(0); // the shared load-scaled waitFor
    expect(countFixedDeadlines('    // await vi.waitFor(() => expect(a).toBe(1));')).toBe(0);
    expect(countFixedDeadlines('    expect(Date.now() - t0).toBeLessThan(500); // fixed-deadline-ok: measures a real cache hit')).toBe(0);
    expect(countFixedDeadlines("    execFileSync('node', [f], { timeout: 3000 }); expect(Date.now() - t0).toBeLessThan(5000);")).toBe(1); // one per line
  });

  it('reports files above the deadline baseline (advisory: never fails)', () => {
    const baseline = JSON.parse(fs.readFileSync(DEADLINE_BASELINE_FILE, 'utf8')) as { total: number; perFile: Record<string, number> };
    expect(Object.values(baseline.perFile).reduce((a, b) => a + b, 0)).toBe(baseline.total);
    const files: string[] = [];
    walk(TESTS, files);
    const above: string[] = [];
    const below: string[] = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file).split(path.sep).join('/');
      if (rel === SELF) continue;
      const count = countFixedDeadlines(fs.readFileSync(file, 'utf8'));
      const base = baseline.perFile[rel] ?? 0;
      if (count > base) above.push(`${rel}: ${count} fixed deadlines, baseline ${base}`);
      else if (count < base) below.push(`${rel}: ${count} fixed deadlines, baseline ${base}`);
    }
    if (above.length) console.log(`ADVISORY: new fixed real-time deadlines (a fixed limit on load-bound work fails on a loaded machine; use waitDeadlineMs(), a named margin, or wait on the condition, or mark a deliberate one with // fixed-deadline-ok: <reason>):\n${above.join('\n')}`);
    if (below.length) console.log(`Fixed deadlines went down; lower these in ${path.basename(DEADLINE_BASELINE_FILE)}:\n${below.join('\n')}`);
  });
});
