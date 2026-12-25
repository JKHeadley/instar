/**
 * The real safe-merge CLI retries its OPENING PR read (`gh pr view`) with the checks read's
 * short backoff, strictly inside the deadline (a wait starts only if it ends before it), and still
 * ends as error:pr-unreadable when the read keeps failing.
 * On 14 Dec the Studio's path to GitHub was slow for about ten minutes (4-6 s TLS handshakes);
 * a single failed opening read ended a green hand-off while the next read passed.
 * Runs the script as a process with a fake `gh` on PATH that records every call and fails
 * `pr view` a set number of times. No merge call is ever made in either case.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';
import { parseResultDetail } from '../../src/monitoring/MergeRunner.js';
import { readOpeningWithRetry } from '../../scripts/safe-merge.mjs';

const SAFE_MERGE = path.resolve(__dirname, '../../scripts/safe-merge.mjs');

describe('safe-merge CLI: the opening PR read is retried, bounded, before any merge call', () => {
  let dir: string;
  let log: string;
  let count: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-merge-open-read-'));
    log = path.join(dir, 'gh-calls.log');
    count = path.join(dir, 'pr-view-count');
    // Fake gh: records every argv; `pr view` fails with a TLS-timeout error for the first
    // $FAKE_VIEW_FAILS calls, then answers $FAKE_PR_VIEW; everything else answers an empty array.
    const fake = `const fs = require('fs');
const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + '\\n');
if (a[0] === 'pr' && a[1] === 'view') {
  const n = fs.existsSync(${JSON.stringify(count)}) ? Number(fs.readFileSync(${JSON.stringify(count)}, 'utf-8')) : 0;
  fs.writeFileSync(${JSON.stringify(count)}, String(n + 1));
  if (n < Number(process.env.FAKE_VIEW_FAILS)) { process.stderr.write('Get "https://api.github.com/graphql": net/http: TLS handshake timeout\\n'); process.exit(1); }
  process.stdout.write(process.env.FAKE_PR_VIEW); process.exit(0);
}
if (a[0] === 'api' && (a[1] || '').split('/').at(-2) === 'pulls') { process.stdout.write(JSON.stringify({ head: { sha: 'a'.repeat(40) }, base: { ref: 'main' }, body: '', labels: [] })); process.exit(0); }
if (a[0] === 'api' && (a[1] || '').endsWith('/commits/main')) { process.stdout.write(JSON.stringify({ sha: 'b'.repeat(40) })); process.exit(0); }
process.stdout.write('[]');
`;
    fs.writeFileSync(path.join(dir, 'gh.cjs'), fake);
    writeStandInScript(path.join(dir, 'gh'), `#!/bin/sh\nexec node '${dir}/gh.cjs' "$@"\n`);
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/safe-merge-opening-read-retry.test.ts:afterEach' });
  });

  function run(viewFails: number, deadlineMs: number) {
    const view = {
      state: 'OPEN', mergedAt: null, headRefOid: 'a'.repeat(40), baseRefName: 'main',
      reviewDecision: '', isDraft: false, author: { login: 'EchoOfDawn' }, isCrossRepository: false,
    };
    const r = spawnSync(process.execPath, [SAFE_MERGE, '2142', '--auto', '--squash', '--deadline-ms', String(deadlineMs)], {
      encoding: 'utf-8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, FAKE_PR_VIEW: JSON.stringify(view), FAKE_VIEW_FAILS: String(viewFails), INSTAR_MERGE_FLOOR: 'actions' },
      timeout: 60_000,
    });
    const calls = fs.existsSync(log)
      ? fs.readFileSync(log, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as string[])
      : [];
    const line = (r.stdout ?? '').split('\n').filter((l) => l.startsWith('safe-merge-result: ')).pop() ?? '';
    const resultObj = line ? JSON.parse(line.slice('safe-merge-result: '.length)) : null;
    return { r, calls, resultObj, stdout: r.stdout ?? '' };
  }

  it('an opening read that fails once is read again after the short backoff and the run goes on', () => {
    const { calls, resultObj } = run(1, 60_000);
    expect(resultObj?.result).not.toBe('error:pr-unreadable');
    // Past the opening read: with no Actions checks reported, the floor defers (proof the PR was read).
    expect(resultObj?.result).toBe('deferred:checks-pending');
    expect(calls.slice(0, 2).map((c) => c.slice(0, 2).join(' '))).toEqual(['pr view', 'pr view']);
    expect(calls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
  }, 60_000);

  it('an opening read that keeps failing ends as error:pr-unreadable, with only a category kept; a 1 s deadline allows no wait', () => {
    const t0 = Date.now();
    const { r, calls, resultObj, stdout } = run(99, 1_000);
    expect(r.status).toBe(2);
    expect(resultObj?.result).toBe('error:pr-unreadable');
    // A 5 s wait would reach the 1 s deadline, so none starts: one read, and no 5 s sleep.
    expect(calls.filter((c) => c[0] === 'pr' && c[1] === 'view')).toHaveLength(1);
    expect(Date.now() - t0).toBeLessThan(5_000);
    expect(calls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    // The runner keeps a fixed category, never gh's raw text.
    expect(parseResultDetail(stdout)).toBe('unclassified-read-error');
  }, 60_000);

  it('an 8 s deadline allows the 5 s wait but not the 10 s one: two reads, all before the deadline', () => {
    // On a made clock: with the real program a slow first start on a busy machine used up the 3 s left beside the wait.
    let t = 0;
    const readAt: number[] = [];
    const waits: number[] = [];
    const read = () => { readAt.push(t); t += 1_000; throw new Error('unreadable'); };
    expect(() => readOpeningWithRetry(read, (ms: number) => { waits.push(ms); t += ms; }, undefined, 8_000, () => t)).toThrow('unreadable');
    expect(waits).toEqual([5_000]);
    expect(readAt).toEqual([0, 6_000]);
  });
});
