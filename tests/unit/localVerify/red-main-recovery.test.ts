/**
 * Red-main recovery (Chief b9a0d6c3, 2026-12-09: main was red three hours, one of them after the
 * repair had merged). (a) the hold lifts for a red head once its repair landed on the exact
 * verified tree; (b) on green only failures against the red main re-run, once; (c) a repair
 * whose green record was built on an older base is verified again on the current one.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';

import { decideMainRedHold } from '../../../src/localVerify/mainRedHold.js';

const REPO = 'JKHeadley/instar';
const FILE = 'tests/unit/no-silent-fallbacks.test.ts';
const sha = (c: string) => c.repeat(40);
/** A distinct valid head per PR number. */
const head = (pr: number, v = 0) => `${'d'.repeat(34)}${v.toString(16).padStart(2, '0')}${pr.toString(16).padStart(4, '0')}`;
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'red-main-recovery.test.ts' }); });

const view = (pr: number, over: Partial<PrView> = {}): PrView => ({
  author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: `echo/pr-${pr}`, headRefOid: head(pr), baseRefName: 'main', baseRefOid: sha('b'),
  title: 'chore: unrelated', body: 'nothing about the check', files: [{ path: 'src/core/Foo.ts' }], ...over,
});

function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: REPO, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
    lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
    nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-11-07T10:00:00.000Z', finishedAt: '2026-11-07T10:40:00.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: computePolicyHash(), ...over,
  };
}
const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });
const mainRecord = (h: string, outcome: 'success' | 'failure'): LocalVerifyRecord => record({ kind: 'main', pr: 0, headSha: h, baseSha: h, outcome });
const redMain = (h: string): VerifyRunResult => ({
  kind: 'record', record: mainRecord(h, 'failure'), overlaps: [], keptWorktree: null,
  reasons: ['lane-failed:unit:1', `file-failed:${FILE}:1`],
  failures: [{ file: FILE, lane: 'unit', failed: 1, message: 'expected 495 to be less than or equal to 494' }],
});

function setup(opts: { views: Record<number, PrView>; stateDir?: string; startAt?: number; isAncestor?: (a: string, b: string) => Promise<boolean | null> }) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvrecover-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-11-07T00:00:00.000Z',
    }));
  }
  const open: Record<number, boolean> = {};
  const spawned: Array<{ inputPath: string; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  let t = opts.startAt ?? Date.parse('2026-11-07T12:00:00.000Z');
  const seams: LocalVerifyServiceSeams = {
    prView: async (pr) => opts.views[pr] ?? null,
    isPrOpen: async (pr) => open[pr] ?? true,
    spawnRun: (a) => {
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ inputPath: a.args[a.args.indexOf('--input') + 1], resultPath: a.args[a.args.indexOf('--result') + 1], resolve });
      return { pid: 7000 + spawned.length, exited };
    },
    isGroupAlive: () => false,
    killGroup: () => {},
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    isAncestor: opts.isAncestor ?? (async () => false),
    signal: () => {},
    clearSignal: () => {},
    now: () => t,
    setTimer: () => {},
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/x/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
  }, seams);
  const flush = async () => { await new Promise((r) => setImmediate(r)); await svc.settle(); await new Promise((r) => setImmediate(r)); };
  const finish = async (i: number, result: VerifyRunResult) => {
    fs.writeFileSync(spawned[i].resultPath, JSON.stringify(result));
    spawned[i].resolve({ status: 0, signal: null });
    await flush();
  };
  const inputOf = (i: number) => JSON.parse(fs.readFileSync(spawned[i].inputPath, 'utf-8')) as { pr: number; headSha: string; kind?: string };
  const audit = () => fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
  const prQueue = () => svc.snapshot().queue.filter((e) => e.kind !== 'main').map((e) => e.pr);
  /** Finish whichever PR run is in flight (green), freeing one queue slot as the next starts. */
  const finishCurrent = async () => {
    const i = spawned.length - 1;
    const input = inputOf(i);
    await finish(i, ok(record({ pr: input.pr, headSha: input.headSha })));
  };
  return { svc, stateDir, open, spawned, finish, finishCurrent, inputOf, audit, prQueue, advance: (ms: number) => { t += ms; }, now: () => t };
}


const RED = sha('b');

describe('(a) the hold lifts when the repair landed on the exact verified tree', () => {
  const failure = { headSha: RED, files: [FILE], reasons: [], messages: {}, recordedAt: 'x' };
  const queue = [{ pr: 9, files: ['src/core/Foo.ts'], text: 'unrelated' }];
  it('a lifted red head holds nothing; any other red head still holds', () => {
    const lifted = decideMainRedHold({ enabled: true, health: { state: 'main-red', redHead: RED }, failure, queue, liftedRedHead: RED });
    expect(lifted).toEqual({ active: false, reason: 'repair-landed' });
    const moved = decideMainRedHold({ enabled: true, health: { state: 'main-red', redHead: RED }, failure, queue, liftedRedHead: sha('c') });
    expect(moved.active).toBe(true);
    expect(decideMainRedHold({ enabled: true, health: { state: 'main-red', redHead: RED }, failure, queue }).active).toBe(true);
  });
});

describe('(b) on green, only failures against the red main re-run, once per red episode', () => {
  it('re-runs a failure whose base was the red head, skips one on another base, and does it once', async () => {
    const s = setup({ views: { 1: view(1), 2: view(2), 3: view(3) } });
    await s.svc.request(1, { explicit: false });
    await s.finish(0, ok(record({ pr: 1, headSha: head(1), baseSha: RED, outcome: 'failure' })));
    await s.svc.request(2, { explicit: false });
    await s.finish(1, ok(record({ pr: 2, headSha: head(2), baseSha: sha('9'), outcome: 'failure', finishedAt: '2026-11-07T10:41:00.000Z' })));
    const rerun = (s.svc as unknown as { rerunFailures: (red: string) => Promise<void> }).rerunFailures.bind(s.svc);
    await rerun(RED);
    expect(s.audit().filter((l) => l.event === 'rerun-after-green').map((l) => l.pr)).toEqual([1]);
    expect(s.audit().filter((l) => l.event === 'rerun-after-green-skipped').map((l) => l.pr)).toEqual([2]);
    await rerun(RED);
    expect(s.audit().filter((l) => l.event === 'rerun-after-green')).toHaveLength(1);
  });
});

describe('(c) a repair verified on an older base is verified again on the current one', () => {
  it('an ordinary request answers from the green record; a stale-repair request queues it', async () => {
    const v: Record<number, PrView> = { 1: view(1, { baseRefOid: sha('b') }) };
    const s = setup({ views: v });
    await s.svc.request(1, { explicit: true });
    await s.finish(0, ok(record({ pr: 1, headSha: head(1), baseSha: sha('b') })));
    v[1] = view(1, { baseRefOid: sha('c') });
    expect(await s.svc.request(1, { explicit: true })).not.toMatchObject({ status: 'queued' });
    const again = await s.svc.request(1, { explicit: true, staleRepair: true });
    expect(again.ok).toBe(true);
    expect(s.spawned.length + s.prQueue().length).toBeGreaterThan(1);
  });
});

describe('(d) confirmed failures against the red main re-run before ones of unknown ancestry', () => {
  it('an older failure whose ancestry cannot be read goes after a newer confirmed one; a known other base is skipped', async () => {
    // PR 1 failed first, on a base whose ancestry read fails (null); PR 2 failed later, on a base built on the red head.
    const s = setup({
      views: { 1: view(1), 2: view(2), 3: view(3) },
      isAncestor: async (_red, base) => (base === sha('7') ? true : base === sha('6') ? null : false),
    });
    await s.svc.request(1, { explicit: false });
    await s.finish(0, ok(record({ pr: 1, headSha: head(1), baseSha: sha('6'), outcome: 'failure', finishedAt: '2026-11-07T10:30:00.000Z' })));
    await s.svc.request(2, { explicit: false });
    await s.finish(1, ok(record({ pr: 2, headSha: head(2), baseSha: sha('7'), outcome: 'failure', finishedAt: '2026-11-07T10:40:00.000Z' })));
    await s.svc.request(3, { explicit: false });
    await s.finish(2, ok(record({ pr: 3, headSha: head(3), baseSha: sha('9'), outcome: 'failure', finishedAt: '2026-11-07T10:50:00.000Z' })));
    const rerun = (s.svc as unknown as { rerunFailures: (red: string) => Promise<void> }).rerunFailures.bind(s.svc);
    await rerun(RED);
    expect(s.audit().filter((l) => l.event === 'rerun-after-green').map((l) => l.pr)).toEqual([2, 1]);
    expect(s.audit().filter((l) => l.event === 'rerun-after-green-skipped').map((l) => l.pr)).toEqual([3]);
  });
});
