/**
 * Tier-1 tests for the bounded rule-tests-first runner (spec docs/specs/local-verify-rule-tests-first.md)
 * with fake seams, in the style of runFocusedPreflight.test.ts: nothing is spawned.
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { runRuleTestsFirst } from '../../../src/localVerify/runRuleTestsFirst.js';
import type { OrchestratorSeams } from '../../../src/localVerify/orchestrator.js';

const root = '/tmp/lv-rule-tests-run';
const A = 'tests/unit/rule-a.test.ts';
const B = 'tests/unit/rule-b.test.ts';
const listText = (...files: string[]) => JSON.stringify({ version: 1, tests: files.map((file) => ({ file, why: 'a rule' })) });
const report = (byFile: Record<string, 'passed' | 'failed'>) => JSON.stringify({
  testResults: Object.entries(byFile).map(([rel, status]) => ({ name: path.join(root, rel), status, assertionResults: [{ status }] })),
});
const noErrors = JSON.stringify({ v: 1, unhandledErrors: 0, messages: [] });

interface Run { status: number | null; json?: string; errors?: string | null; quiescent?: boolean; deadlineKilled?: boolean; signal?: NodeJS.Signals | null; aborted?: boolean; ms?: number }

function harness(runs: Run[], opts: { list?: string | null; existing?: string[]; removeFails?: boolean } = {}) {
  const files = new Map<string, string>();
  const existing = new Set((opts.existing ?? [A, B]).map((f) => path.join(root, f)));
  if (opts.list !== null) files.set(path.join(root, 'tests/rule-tests.json'), opts.list ?? listText(A, B));
  const calls: string[][] = [];
  const removed: string[] = [];
  const pids: number[] = [];
  let now = 0;
  const seams = {
    now: () => now,
    exec: async (_cmd: string, args: string[], o: { env: NodeJS.ProcessEnv; isolatedGroup?: boolean; deadlineMs: number; onPid?: (pid: number) => void; cwd: string }) => {
      calls.push(args);
      expect(o.isolatedGroup).toBe(true);
      expect(o.cwd).toBe(root);
      expect(o.env.TMPDIR).toMatch(/lv-tmp-/);
      expect(o.env.TMUX_TMPDIR).toMatch(/lv-tmux-/);
      expect(o.deadlineMs).toBeLessThanOrEqual(50_000);
      o.onPid?.(77);
      const next = runs.shift()!;
      const output = args.find((a) => a.startsWith('--outputFile.json='))!.split('=')[1];
      if (next.json !== undefined) files.set(output, next.json);
      if (o.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE && next.errors !== null) files.set(o.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE, next.errors ?? noErrors);
      now += next.ms ?? 1000;
      return { status: next.status, signal: next.signal ?? null, aborted: next.aborted ?? false,
        stdout: '', stderr: '', deadlineKilled: next.deadlineKilled ?? false, pid: 77, quiescent: next.quiescent ?? true };
    },
    fs: {
      exists: (p: string) => existing.has(p),
      mkdtemp: (prefix: string) => `/tmp/${prefix}${Math.random()}`,
      readFile: (p: string) => files.get(p) ?? null,
      removeTree: async (p: string) => {
        if (opts.removeFails && p.includes('lv-tmp-')) throw new Error('EBUSY');
        removed.push(p); files.delete(p);
      },
    },
  } as unknown as OrchestratorSeams;
  const run = (mode: 'observe' | 'enforce' = 'observe', startedAtMs?: number) => runRuleTestsFirst({
    seams, runDir: root, reportsDir: path.join(root, 'reports'), binDir: '/tmp/bin', baseEnv: {},
    baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40), mode, startedAtMs, listChanged: false,
    reporter: '/trusted/reporter.js', activeRemainingMs: () => 600_000, onPid: (pid) => { pids.push(pid); },
  });
  return { run, calls, removed, pids, files };
}

describe('rule tests first: list handling', () => {
  it('skips a missing list without running anything', async () => {
    const h = harness([], { list: null });
    expect(await h.run()).toMatchObject({ outcome: 'skip', reason: 'list-missing', filesRun: [], listLength: 0 });
    expect(h.calls).toHaveLength(0);
  });
  it('skips an invalid or empty list', async () => {
    expect(await harness([], { list: '{nope' }).run()).toMatchObject({ outcome: 'skip', reason: 'list-invalid' });
    expect(await harness([], { list: listText() }).run()).toMatchObject({ outcome: 'skip', reason: 'list-empty' });
  });
  it('runs only listed files that exist in the merged tree, through the push config with both reporters', async () => {
    const h = harness([{ status: 0, json: report({ [A]: 'passed' }) }], { existing: [A] });
    expect(await h.run()).toMatchObject({ outcome: 'pass', reason: 'first-run-green', filesRun: [A], listLength: 1, truncated: false });
    const args = h.calls[0];
    expect(args.slice(0, 5)).toEqual(['run', '--config', 'vitest.push.config.ts', '--allowOnly=false', '--reporter=json']);
    expect(args).toContain('--reporter=/trusted/reporter.js');
    expect(args[args.length - 1]).toBe(A);
    expect(h.pids).toEqual([77]);
  });
  it('caps a longer list at 12 files and records truncation', async () => {
    const many = Array.from({ length: 14 }, (_, n) => `tests/unit/r${n}.test.ts`);
    const h = harness([{ status: 0, json: report(Object.fromEntries(many.slice(0, 12).map((f) => [f, 'passed' as const]))) }], { list: listText(...many), existing: many });
    expect(await h.run()).toMatchObject({ outcome: 'pass', listLength: 14, truncated: true, filesRun: many.slice(0, 12) });
    expect(h.calls[0].filter((a) => a.startsWith('tests/'))).toEqual(many.slice(0, 12));
  });
});

describe('rule tests first: runner outcomes', () => {
  it('red only when the same file fails assertions on both attempts; the retry runs only the failed file', async () => {
    const h = harness([
      { status: 1, json: report({ [A]: 'failed', [B]: 'passed' }) },
      { status: 1, json: report({ [A]: 'failed' }) },
    ]);
    const r = await h.run();
    expect(r).toMatchObject({ outcome: 'red', reason: 'observed-stable-red', repeatedFailedFile: A, enforced: false });
    expect(h.calls).toHaveLength(2);
    expect(h.calls[1].filter((a) => a.startsWith('tests/'))).toEqual([A]);
  });
  it('slice 1: enforce records the configured mode but stays observation-only', async () => {
    const h = harness([{ status: 1, json: report({ [A]: 'failed', [B]: 'passed' }) }, { status: 1, json: report({ [A]: 'failed' }) }]);
    expect(await h.run('enforce')).toMatchObject({ mode: 'enforce', enforced: false, outcome: 'red', reason: 'observed-stable-red' });
  });
  it('a red followed by a pass is a pass', async () => {
    const h = harness([{ status: 1, json: report({ [A]: 'failed', [B]: 'passed' }) }, { status: 0, json: report({ [A]: 'passed' }) }]);
    const r = await h.run();
    expect(r).toMatchObject({ outcome: 'pass', reason: 'retry-green' });
    expect(r.repeatedFailedFile).toBeUndefined();
  });
  it('a run killed at its deadline is a timeout, never a red', async () => {
    const h = harness([{ status: null, deadlineKilled: true, signal: 'SIGTERM' }]);
    expect(await h.run()).toMatchObject({ outcome: 'timeout', reason: 'first-run-timeout' });
    const retry = harness([{ status: 1, json: report({ [A]: 'failed', [B]: 'passed' }) }, { status: null, deadlineKilled: true, signal: 'SIGTERM' }]);
    expect(await retry.run()).toMatchObject({ outcome: 'timeout', reason: 'retry-timeout' });
  });
  it('the whole step is bounded at 60 seconds including time already spent', async () => {
    const h = harness([]);
    expect(await h.run('observe', -60_001)).toMatchObject({ outcome: 'timeout', elapsedMs: 60_000 });
    expect(h.calls).toHaveLength(0);
    const slow = harness([{ status: 0, json: report({ [A]: 'passed', [B]: 'passed' }), ms: 61_000 }]);
    expect(await slow.run()).toMatchObject({ outcome: 'timeout', reason: 'aggregate-timeout', elapsedMs: 60_000 });
  });
  it('unhandled errors (or an unknown count) make it an error, never a red', async () => {
    const h = harness([{ status: 1, json: report({ [A]: 'failed', [B]: 'passed' }), errors: JSON.stringify({ v: 1, unhandledErrors: 2, messages: [] }) }]);
    expect(await h.run()).toMatchObject({ outcome: 'error', reason: 'first-unhandled-unknown-or-nonzero' });
    expect(h.calls).toHaveLength(1);
    const unknown = harness([{ status: 1, json: report({ [A]: 'failed', [B]: 'passed' }), errors: null }]);
    expect(await unknown.run()).toMatchObject({ outcome: 'error', reason: 'first-unhandled-unknown-or-nonzero' });
    const retry = harness([
      { status: 1, json: report({ [A]: 'failed', [B]: 'passed' }) },
      { status: 1, json: report({ [A]: 'failed' }), errors: JSON.stringify({ v: 1, unhandledErrors: 1, messages: [] }) },
    ]);
    expect(await retry.run()).toMatchObject({ outcome: 'error', reason: 'not-stable-assertion-red' });
  });
  it('a missing or partial report is an error', async () => {
    expect(await harness([{ status: 1 }]).run()).toMatchObject({ outcome: 'error', reason: 'first-report-indeterminate' });
    expect(await harness([{ status: 0, json: report({ [A]: 'passed' }) }]).run()).toMatchObject({ outcome: 'error', reason: 'first-report-indeterminate' });
  });
  it('an interrupted run is an error', async () => {
    expect(await harness([{ status: null, signal: 'SIGTERM', json: report({ [A]: 'failed', [B]: 'passed' }) }]).run())
      .toMatchObject({ outcome: 'error', reason: 'first-run-interrupted' });
  });
  it('removes its reports and temp directories', async () => {
    const h = harness([{ status: 0, json: report({ [A]: 'passed', [B]: 'passed' }) }]);
    await h.run();
    expect(h.removed.some((p) => p.endsWith('rule-tests-first.json'))).toBe(true);
    expect(h.removed.some((p) => p.endsWith('rule-tests-first.json.errors.json'))).toBe(true);
    expect(h.removed.filter((p) => /lv-tmp-|lv-tmux-/.test(p))).toHaveLength(2);
  });
  it('throws when cleanup cannot be confirmed (dirty cleanup stops the run before the lanes)', async () => {
    await expect(harness([{ status: 0, json: report({ [A]: 'passed', [B]: 'passed' }), quiescent: false }]).run()).rejects.toThrow('process group did not exit');
    await expect(harness([{ status: 0, json: report({ [A]: 'passed', [B]: 'passed' }) }], { removeFails: true }).run()).rejects.toThrow('temporary files could not be removed');
  });
});
