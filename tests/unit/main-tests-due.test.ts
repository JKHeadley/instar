/** When main's long tests at GitHub start: .github/workflows/main-tests.yml asks .github/scripts/main-tests-due.mjs. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { afterEach, describe, expect, it } from 'vitest';
import { answers, decide, EVERY_MS, landings, summary } from '../../.github/scripts/main-tests-due.mjs';
import { newestHostMainRun } from '../../src/localVerify/hostMain.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const sha = (c: string) => c.repeat(40);
const run = (conclusion: string, minutesAgo: number, head = sha('a'), id = 1) => ({ id, head_sha: head, conclusion, run_started_at: new Date(NOW - minutesAgo * 60_000).toISOString() });
/** `untested`: ids of runs whose tests never started. */
const ask = ({ runs = [run('success', 90)], untested = [], ...over }: { runs?: Array<ReturnType<typeof run>>; untested?: number[]; [k: string]: unknown }) =>
  decide({ event: 'push', onMain: true, now: NOW, since: () => ['fix: a landing'], ...over, runs: answers(runs, (id: number) => !untested.includes(id)) }) as { go: boolean; base: string };

describe('decide', () => {
  it.each(['push', 'schedule'])('%s: once an hour, and only when something has landed', (event) => {
    expect(ask({ event })).toMatchObject({ go: true, base: sha('a') });
    expect(ask({ event, runs: [run('success', 20)] }).go).toBe(false);
    expect(ask({ event, since: () => [] }).go).toBe(false);
    expect(ask({ event, runs: [run('success', EVERY_MS / 60_000)] }).go).toBe(true);
    expect(ask({ event, runs: [run('success', EVERY_MS / 60_000 - 1)] }).go).toBe(false);
  });

  it.each(['failure', 'timed_out'])('after a run that ended as %s: at once with a newer landing, never the same commit again', (conclusion) => {
    expect(ask({ runs: [run(conclusion, 5)] })).toMatchObject({ go: true, base: sha('a') });
    expect(ask({ runs: [run(conclusion, 500)], since: () => [] }).go).toBe(false);
    expect(ask({ runs: [run(conclusion, 500)], since: () => null }).go).toBe(false); // an older commit than the tested one
  });

  it('a cancelled run is no answer: the one before it counts', () => {
    expect(ask({ runs: [run('cancelled', 1, sha('b')), run('success', 20)] }).go).toBe(false);
    expect(ask({ runs: [run('cancelled', 1, sha('b')), run('failure', 20)] })).toMatchObject({ go: true, base: sha('a') });
    expect(ask({ runs: [run('cancelled', 1)] })).toMatchObject({ go: true, base: '' });
  });

  it('a run that is red in its first job only tested nothing: its commit is still to be tested, from the last real answer on', () => {
    const newest = run('failure', 1, sha('b'), 9);
    const since = (from: string) => (from === sha('b') ? [] : ['fix: a landing']);
    expect(ask({ runs: [newest], untested: [9], since })).toMatchObject({ go: true, base: '' });
    expect(ask({ runs: [newest, run('success', 90)], untested: [9], since })).toMatchObject({ go: true, base: sha('a') });
    expect(ask({ runs: [newest, run('success', 90)], since }).go).toBe(false);
  });

  it('by hand always, and on another branch without a commit of main as the start', () => {
    const none = { since: () => [], runs: [run('success', 1)], event: 'workflow_dispatch' };
    expect(ask(none)).toMatchObject({ go: true, base: sha('a') });
    expect(ask({ ...none, onMain: false })).toMatchObject({ go: true, base: '' });
  });
});

it('a release commit is no landing', () => {
  const commit = (message: string) => ({ commit: { message } });
  expect(landings([commit('fix: a (#1)\n\nbody [skip ci] in the body'), commit('chore: release v1.3.1 [skip ci]')])).toEqual(['fix: a (#1)']);
});

it('a run names every landing since the last green one, not only since the last red one', () => {
  const since = (from: string) => (from === sha('a') ? ['fix: first (#1)', 'fix: second (#2)'] : ['fix: second (#2)']);
  const text = summary({ go: true, why: 'x' }, sha('c'), [run('failure', 5, sha('b')), run('success', 70)], since);
  expect(text).toContain('- fix: first (#1)\n- fix: second (#2)');
});

describe('the program, with a stand-in for gh', () => {
  const made: string[] = [];
  afterEach(() => { for (const d of made.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/main-tests-due.test.ts' }); });
  const start = (cancel: string) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'main-tests-due-'));
    made.push(d);
    const at = (name: string) => path.join(d, name);
    fs.writeFileSync(at('gh'), `#!/bin/sh
echo "$*" >> "${at('calls')}"
case "$*" in
  *workflows/main-tests.yml/runs*) echo '${JSON.stringify([{ ...run('success', 0), run_started_at: new Date().toISOString() }])}';;
  *compare/*) echo '{"status":"ahead","commits":[{"commit":{"message":"fix: a landing"}}]}';;
  "run cancel"*) ${cancel};;
  *) exit 1;;
esac
`, { mode: 0o755 });
    const r = spawnSync(process.execPath, ['.github/scripts/main-tests-due.mjs'], {
      encoding: 'utf8', timeout: 20_000,
      env: { PATH: `${d}:/usr/bin:/bin`, GITHUB_REPOSITORY: 'o/r', GITHUB_SHA: sha('c'), GITHUB_REF: 'refs/heads/main', GITHUB_EVENT_NAME: 'push', GITHUB_RUN_ID: '77', GITHUB_OUTPUT: at('out'), GITHUB_STEP_SUMMARY: at('summary') },
    });
    return { r, out: fs.readFileSync(at('out'), 'utf8'), calls: fs.readFileSync(at('calls'), 'utf8') };
  };

  it('with nothing to do it cancels its own run and does not end as a success when that fails', () => {
    const { r, out, calls } = start('exit 1');
    expect(calls).toContain('run cancel 77 --repo o/r');
    expect(out).toBe(`go=false\nbase=${sha('a')}\n`);
    expect(r.status).toBe(1);
  });
});

describe('main-tests.yml', () => {
  type Job = { needs?: string; if?: string; permissions?: Record<string, string> };
  const w = yaml.load(fs.readFileSync('.github/workflows/main-tests.yml', 'utf8')) as { on: Record<string, unknown>; permissions: unknown; jobs: Record<string, Job> };

  it('every test job waits for the answer; only the first job may write, and only to cancel its run', () => {
    const { due, ...tests } = w.jobs;
    expect(Object.keys(tests)).toEqual(['unit', 'integration', 'e2e']);
    for (const job of Object.values(tests)) expect(job).toMatchObject({ needs: 'due', if: "needs.due.outputs.go == 'true'" });
    expect(Object.values(tests).filter((job) => job.permissions)).toEqual([]);
    expect(w.permissions).toEqual({ contents: 'read' });
    expect(due.permissions).toEqual({ contents: 'read', actions: 'write' });
    expect(Object.keys(w.on)).toEqual(['push', 'schedule', 'workflow_dispatch']);
  });

  it('a run that tested nothing is no answer for the reader of main', () => {
    const rows = [{ id: 2, sha: sha('b'), conclusion: 'cancelled' }, { id: 1, sha: sha('a'), conclusion: 'failure' }];
    expect(newestHostMainRun(rows)).toEqual({ id: 1, sha: sha('a'), red: true });
  });
});
