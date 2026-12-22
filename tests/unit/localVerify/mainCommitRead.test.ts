import { releaseCollapsesInto } from '../../../src/localVerify/mainHealth.js';
import { expect, it, vi } from 'vitest';
import { readMainCommit } from '../../../src/localVerify/mainCommitRead.js';

const sha = '64311b977153ff94181c49b9f5a907ab13fadffa';
const row = { sha, tree: 'f2c9dae489aba06cf8f27b5c7b59784f14b5ab55', parents: ['fcc6c10c1f39e3cb4fc88b394d7ef4fabe36a9b0'], subject: 'chore: release v1.3.2222 [skip ci]' };
const good = JSON.stringify(row);
const fault = { code: 1, stderr: 'gh: Bad Gateway (HTTP 502)\n', stdout: 'PRIVATE' };
function exercise(values: unknown[], costs: number[] = [], staleAt = 3) {
  const timeouts: number[] = [];
  const reports: unknown[][] = [];
  let clock = 0;
  const result = readMainCommit(sha, {
    current: () => timeouts.length < staleAt,
    report: (...args) => reports.push(args),
  }, async timeout => {
    const i = timeouts.length;
    timeouts.push(timeout);
    clock += costs[i] ?? 1;
    const value = values[i];
    if (value === null || typeof value === 'string') return value;
    throw value;
  }, () => clock);
  return { result, timeouts, reports };
}

it('uses the remainder of one budget and reports only category, attempt and elapsed time', async () => {
  const s = exercise([fault, good], [29_950, 20]);
  expect(await s.result).toBe(good);
  expect(s.timeouts).toEqual([30_000, 50]);
  expect(s.reports).toEqual([['gateway', 1, 29_950], ['recovered', 2, 29_970]]);
});

it('bounds persistent failures, slow completions and stale observations', async () => {
  for (const [costs, staleAt, expected] of [
    [[30_000], 3, [30_000]], [[1, 2001], 3, [30_000, 2000]], [[1, 30_000], 3, [30_000, 2000]],
    [[1], 1, [30_000]], [[1], 2, [30_000, 2000]],
  ] as const) {
    const s = exercise([fault, good], [...costs], staleAt);
    expect(await s.result).toBeNull();
    expect(s.timeouts).toEqual(expected);
  }
  const persistent = exercise([fault, fault, good]);
  expect(await persistent.result).toBeNull();
  expect(persistent.timeouts).toEqual([30_000, 2000]);
  expect(persistent.reports).toEqual([['gateway', 1, 1], ['gateway', 2, 2]]);
});

it('only retries a positive transport failure or an exact gateway diagnostic', async () => {
  const transport = { code: 1, stderr: 'Get "https://api.github.com/repos/o/r/commits/' + sha + '": net/http: TLS handshake timeout' };
  const s = exercise([transport, good]);
  expect(await s.result).toBe(good);
  expect(s.reports[0]).toEqual(['transport', 1, 1]);
  for (const bad of [null, '', 'PRIVATE', '{}', JSON.stringify({ ...row, sha: row.tree }),
    JSON.stringify({ ...row, parents: [false] }), JSON.stringify({ ...row, tree: null }),
    { ...fault, killed: true }, { ...fault, signal: 'SIGTERM' }, { ...fault, code: 2 },
    { code: 1, stderr: 'gh: Forbidden (HTTP 403)' }, { code: 1, stderr: 'gh: rate limit (HTTP 429)' },
    { ...fault, stderr: fault.stderr + 'PRIVATE' }, new Error('PRIVATE')]) {
    const f = exercise([bad, good]);
    expect(await f.result).toBeNull();
    expect(f.timeouts).toEqual([30_000]);
    expect(f.reports).toHaveLength(1);
    expect(JSON.stringify(f.reports)).not.toContain('PRIVATE');
  }
});

// 64311b97 as reported with and without Git's R050 rename detection.
it.each([true, false])('retains the release proof requirement after recovery (rename %s)', async renamed => {
  const files = [
    { filename: 'package.json', patch: '-  "version": "1.3.2221",\n+  "version": "1.3.2222",' },
    { filename: 'package-lock.json' }, { filename: 'upgrades/1.3.2222.md' },
    ...['main-failure-focus', 'public-attribution-privacy', 'verify-idle-advice',
      ...(renamed ? [] : ['kept-approver-first-acceptance'])].map(name => ({ filename: 'upgrades/next/' + name + '.md' })),
  ];
  const s = exercise([fault, JSON.stringify({ ...row, files })]);
  const recovered = JSON.parse((await s.result)!);
  expect(recovered.files).toHaveLength(renamed ? 6 : 7);
  const covered = new Set(row.parents);
  expect(releaseCollapsesInto(recovered, covered)).toBeNull();
  const proved = { ...recovered, releaseDelta: '51c2af5e28faf6764212ffd052c572fa9e0f064cdcf4adefa6910a9dcd0ab1a0' };
  expect(releaseCollapsesInto(proved, new Set())).toBeNull();
  expect(releaseCollapsesInto(proved, covered)).toBe(row.parents[0]);
});

it('spaces late child retries, recovers once and stops after two minutes', async () => {
  vi.useFakeTimers();
  try {
    const reports: string[] = [];
    const observation = { lateChild: true as const, current: () => true, report: (category: string) => reports.push(category) };
    const read = vi.fn().mockRejectedValueOnce(fault).mockRejectedValueOnce({ killed: true }).mockResolvedValue(good);
    const result = readMainCommit(sha, observation, read, Date.now);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBe(good);
    expect(reports).toEqual(['gateway', 'timeout', 'recovered']);
    const slow = vi.fn(async (ms: number) => {
      await new Promise(resolve => setTimeout(resolve, ms));
      throw { killed: true };
    });
    const expired = readMainCommit(sha, observation, slow, Date.now);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await expired).toBeNull();
    expect(slow.mock.calls).toEqual(Array(4).fill([30_000]));
  } finally { vi.useRealTimers(); }
});

it('stops a late child retry on loss of ownership during the wait or invalid evidence', async () => {
  vi.useFakeTimers();
  try {
    let live = true;
    const observation = { lateChild: true as const, current: () => live, report: vi.fn() };
    const read = vi.fn().mockRejectedValueOnce(fault).mockResolvedValue(good);
    const pending = readMainCommit(sha, observation, read, Date.now);
    await vi.advanceTimersByTimeAsync(1);
    live = false;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await pending).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
    live = true;
    const invalid = vi.fn().mockResolvedValue('{}');
    expect(await readMainCommit(sha, observation, invalid)).toBeNull();
    expect(invalid).toHaveBeenCalledTimes(1);
  } finally { vi.useRealTimers(); }
});
