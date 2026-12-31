// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Peer verifiers (spec docs/specs/local-verify-capacity.md Part D): the pure checks in
 * peer.ts, the peer side of LocalVerifyService (accept, run, report, cancel, restart) and
 * the coordinator side (dispatch, poll, import, reclaim, bounds). Real fs in temp state
 * dirs; the child process, gh, the peer HTTP client, the lease and the clock are fakes.
 */

import { peerAttemptHoldUntil, scaledPeerLimits } from '../../../src/localVerify/peerDeadlineScale.js';
import fs from 'node:fs';
import { PairCredit } from '../../../src/localVerify/pairCredit.js';
import * as smallPeerMemory from '../../../src/localVerify/smallPeerMemory.js';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView } from '../../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../../src/localVerify/policy.js';
import { LANES } from '../../../src/localVerify/inventory.js';
import { parseRoutineMainDispatchPolicy } from '../../../src/localVerify/routineMainDispatch.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';
import type { VerifyRunResult } from '../../../src/localVerify/orchestrator.js';
import {
  PEER_LIMITS, importRefusal, noteFailure, peerBreakerNote, parsePeerMainRun, parsePeerRunRequest, parsePeers, peerHealthy,
  type PeerClient, type PeerHealth, type PeerResult, type PeerRunAnswer, type PeerRunRequest, type PeerStatus, type RemoteMarker,
} from '../../../src/localVerify/peer.js';

const REPO = 'JKHeadley/instar';
const sha = (c: string) => c.repeat(40);
const ATT = 'a'.repeat(32);
const POLICY = computePolicyHash();
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'peerVerifier.test.ts' }); });

function view(over: Partial<PrView> = {}): PrView {
  return { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b'), ...over };
}

function record(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: REPO, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
    lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
    nodeVersion: 'v24', machineId: 'peer1', startedAt: '2026-10-21T12:00:30.000Z', finishedAt: '2026-10-21T12:20:00.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.0.0', policyHash: POLICY, ...over,
  };
}

function marker(over: Partial<RemoteMarker> = {}): RemoteMarker {
  return {
    machineId: 'peer1', attemptId: ATT, leaseEpoch: 7, sentAt: Date.parse('2026-10-21T12:00:00.000Z'), state: 'accepted',
    dispatched: { pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY }, ...over,
  };
}

function runReq(over: Partial<PeerRunRequest> = {}): PeerRunRequest {
  return {
    attemptId: ATT, pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY,
    coordinatorMachineId: 'coord', leaseEpoch: 7, ...over,
  };
}

// ── pure checks ────────────────────────────────────────────────────────

describe('parsePeerRunRequest', () => {
  it('binds the confirmation request to an ordinary full check of main', () => {
    const req = runReq({ confirmationFull: true });
    expect(parsePeerRunRequest(req)).toEqual(req);
    expect(requestDigest(req)).not.toBe(requestDigest(runReq()));
    for (const extra of [{ confirmationFull: false }, { slotId: 0 }, { baseRefName: 'dev' },
      { kind: 'main', pr: 0, headSha: req.baseSha }, { deadlineScale: 2 }]) {
      expect(parsePeerRunRequest({ ...req, ...extra })).toBeNull();
    }
  });

  it('accepts exactly the request fields (plus an optional isolation block)', () => {
    expect(parsePeerRunRequest(runReq())).toEqual(runReq());
    expect(parsePeerRunRequest({ ...runReq(), isolation: { allowed: true, notCleanOnGreenMain: ['tests/x.test.ts'] } })).toBeTruthy();
  });
  it('refuses a missing field, an extra field, a bad attempt id, a bad sha or a bad isolation block', () => {
    const { pr: _p, ...noPr } = runReq(); void _p;
    for (const bad of [noPr, { ...runReq(), extra: 1 }, runReq({ attemptId: 'XYZ' }), runReq({ headSha: 'nope' }), { ...runReq(), isolation: { allowed: 'yes' } }, null, []]) {
      expect(parsePeerRunRequest(bad)).toBeNull();
    }
  });
});

describe('importRefusal', () => {
  const ctx = { repo: REPO, verifierVersion: '1.0.0', policyHash: POLICY, holdsLease: true, leaseEpoch: 7, coordinatorMachineId: 'coord' };
  const withAttempt = (over: Partial<LocalVerifyRecord> = {}) => record({ attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 }, ...over });
  it('imports a record that answers exactly the dispatched attempt', () => {
    expect(importRefusal(withAttempt(), marker(), ctx)).toBeNull();
  });
  it('accepts only a signed answer for the same stacked reservation after JSON recovery', () => {
    const stackPin = { basePr: 2, baseHeadSha: sha('b'), headSha: sha('a'), observedMainSha: sha('c') };
    const req = runReq({ stackPin });
    expect(parsePeerRunRequest(req)).toEqual(req);
    const digest = requestDigest(req);
    const recovered: RemoteMarker = JSON.parse(JSON.stringify(marker({
      dispatched: { ...marker().dispatched, stackPin }, requestDigest: digest,
    })));
    expect(recovered.dispatched.stackPin).toEqual(stackPin);
    const body = { record: withAttempt(), requestDigest: digest };
    const sig = signPeerResult(peerSigner('peer1'), body);
    const verify = (returned: typeof body, expected: string) =>
      verifyPeerResult({ ...returned, sig }, { peerMachineId: 'peer1', requestDigest: expected }, pinnedPeerKeys(), 0);
    expect(verify(body, recovered.requestDigest!)).toBeNull();
    for (const replay of [runReq(), ...[{ basePr: 3 }, { observedMainSha: sha('d') }, { baseHeadSha: sha('d') }, { headSha: sha('d') }]
      .map((change) => runReq({ headSha: change.headSha ?? req.headSha, baseSha: change.baseHeadSha ?? req.baseSha, stackPin: { ...stackPin, ...change } }))]) {
      const other = requestDigest(replay);
      expect(verify(body, other)).toBe('request-mismatch');
      expect(verify({ ...body, requestDigest: other }, other)).toBe('signature-bad');
    }
    for (const change of [{ basePr: 1 }, { basePr: 0 }, { stackPin }, { observedMainSha: null }, { headSha: sha('e') }, { baseHeadSha: sha('e') }]) {
      expect(parsePeerRunRequest({ ...runReq(), stackPin: { ...stackPin, ...change } })).toBeNull();
    }
  });
  it('preserves a peer early red only with valid, exact-head preflight evidence', () => {
    const preflight = { mode: 'enforce', outcome: 'red', reason: 'preflight-red', elapsedMs: 1200,
      changedFiles: 1, selectedFiles: ['tests/unit/example.test.ts'], selectedCases: 1,
      repeatedFailedFile: 'tests/unit/example.test.ts', headSha: sha('a'), baseSha: sha('b') } as const;
    const earlyRed = withAttempt({ outcome: 'failure', lanes: [], preflight: { ...preflight, selectedFiles: [...preflight.selectedFiles] } });
    expect(importRefusal(earlyRed, marker(), ctx)).toBeNull();
    expect(importRefusal({ ...earlyRed, preflight: { ...earlyRed.preflight!, headSha: sha('c') } }, marker(), ctx)).toMatch(/^invalid-record/);
  });
  it('refuses every mismatch, each with its reason', () => {
    const cases: Array<[unknown, Partial<RemoteMarker> | null, Partial<typeof ctx> | null, string]> = [
      [record(), null, null, 'no-attempt'],
      [withAttempt({ attempt: { id: 'b'.repeat(32), coordinatorMachineId: 'coord', leaseEpoch: 7 } }), null, null, 'wrong-attempt'],
      [withAttempt({ machineId: 'other' }), null, null, 'wrong-peer'],
      [withAttempt({ attempt: { id: ATT, coordinatorMachineId: 'someone-else', leaseEpoch: 7 } }), null, null, 'wrong-coordinator'],
      [withAttempt({ pr: 2 }), null, null, 'wrong-pr'],
      [withAttempt({ headSha: sha('c') }), null, null, 'wrong-head'],
      [withAttempt({ baseSha: sha('c') }), null, null, 'wrong-base'],
      [withAttempt({ verifierVersion: '2.0.0' }), null, null, 'verifier-mismatch'],
      [withAttempt({ policyHash: 'f'.repeat(64) }), null, null, 'policy-mismatch'],
      [withAttempt(), null, { holdsLease: false }, 'not-lease-holder'],
      [withAttempt(), null, { leaseEpoch: 8 }, 'lease-epoch-changed'],
      [withAttempt({ startedAt: '2026-10-21T11:00:00.000Z' }), null, null, 'started-before-dispatch'],
      [{ nope: true }, null, null, 'invalid-record'],
    ];
    for (const [rec, m, c, want] of cases) {
      expect(importRefusal(rec, marker(m ?? {}), { ...ctx, ...(c ?? {}) })).toMatch(new RegExp(`^${want}`));
    }
  });
});

describe('parsePeerRunRequest — import-related re-run fields', () => {
  const HASH = 'ab'.repeat(32);
  const t = (over: Record<string, unknown> = {}) => ({ test: 's one', at: '2026-11-16T10:00:00.000Z', line: 'Error: x', setHash: HASH, runLog: 'a'.repeat(32) + '.log', ...over });
  const iso = (over: Record<string, unknown> = {}) => ({ allowed: true, notCleanOnGreenMain: [], importRelatedRerun: true, flakyOnMain: [{ file: 'tests/unit/a.test.ts', tests: [t()] }], ...over });
  const parse = (isolation: unknown) => parsePeerRunRequest({ ...runReq(), isolation });
  it('accepts the new fields, with the optional cut markers', () => {
    expect(parse(iso())).toBeTruthy();
    expect(parse(iso({ importRelatedRerun: false, flakyOnMain: [] }))).toBeTruthy();
    expect(parse(iso({ flakyOnMain: [{ file: 'tests/unit/a.test.ts', tests: [t({ lineCut: true })], namesCut: true }] }))).toBeTruthy();
    expect(parse(iso({ flakyOnMain: [{ file: 'tests/unit/a.test.ts', tests: [], namesCut: true }] }))).toBeTruthy();
  });
  it('refuses each malformed shape and each bound, whole', () => {
    const files = (n: number) => Array.from({ length: n }, (_, i) => ({ file: `tests/unit/f${i}.test.ts`, tests: [t()] }));
    const bad: unknown[] = [
      iso({ importRelatedRerun: 'yes' }),
      iso({ flakyOnMain: 'x' }),
      iso({ flakyOnMain: undefined }), // the switch without its list
      iso({ flakyOnMain: files(201) }),
      iso({ flakyOnMain: [{ file: '', tests: [] }] }),
      iso({ flakyOnMain: [{ file: 'f'.repeat(301), tests: [] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: Array.from({ length: 41 }, (_, i) => t({ test: `t${i}` })) }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ test: '' })] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ test: 'n'.repeat(301) })] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ at: 'yesterday' })] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ line: 'x'.repeat(401) })] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ setHash: 'nope' })] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ runLog: '../../etc/passwd' })] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ lineCut: false })] }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t()], namesCut: false }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t()], extra: 1 }] }),
      iso({ flakyOnMain: [{ file: 'a', tests: [t({ extra: 1 })] }] }),
      iso({ flakyOnMain: [null] }),
    ];
    for (const b of bad) expect(parse(b), JSON.stringify(b).slice(0, 100)).toBeNull();
    expect(parse(iso({ flakyOnMain: files(200) }))).toBeTruthy();
  });
  it('strict keys inside isolation only when importRelatedRerun is present; without it the block parses as today', () => {
    expect(parse(iso({ surprise: 1 }))).toBeNull();
    expect(parse({ allowed: true, notCleanOnGreenMain: [], surprise: 1 })).toBeTruthy();
    expect(parse({ allowed: true, notCleanOnGreenMain: [], flakyOnMain: [] })).toBeTruthy(); // not read without the switch field (as today: unknown keys pass)
  });
  it('deadlineScale (CMT-2085): finite [1, 2] or absent; refused otherwise and for main kinds', () => {
    for (const ok of [1, 1.5, 2]) expect(parsePeerRunRequest({ ...runReq(), deadlineScale: ok })).toBeTruthy();
    expect(parsePeerRunRequest(runReq())).toBeTruthy();
    for (const bad of [0.5, 2.5, 3, Number.NaN, Number.POSITIVE_INFINITY, '2', null]) {
      expect(parsePeerRunRequest({ ...runReq(), deadlineScale: bad })).toBeNull();
    }
    for (const kind of ['main', 'main-arbitration'] as const) {
      const req = { ...runReq({ pr: 0, baseSha: sha('a'), kind }) };
      expect(parsePeerRunRequest({ ...req, deadlineScale: 1 })).toBeTruthy();
      expect(parsePeerRunRequest({ ...req, deadlineScale: 2 })).toBeNull();
    }
  });

  it('isolation stays refused on both main kinds', () => {
    for (const kind of ['main', 'main-arbitration'] as const) {
      const req = { ...runReq({ pr: 0, baseSha: sha('a'), kind }) };
      expect(parsePeerRunRequest(req)).toBeTruthy();
      expect(parsePeerRunRequest({ ...req, isolation: iso() })).toBeNull();
      expect(parsePeerRunRequest({ ...req, isolation: { allowed: true, notCleanOnGreenMain: [] } })).toBeNull();
    }
  });
});

describe('importRefusal — a clear the coordinator did not offer', () => {
  const ctx = { repo: REPO, verifierVersion: '1.0.0', policyHash: POLICY, holdsLease: true, leaseEpoch: 7, coordinatorMachineId: 'coord' };
  const HASH = 'ab'.repeat(32);
  const ev = (test: string) => ({ test, mainAt: '2026-10-20T10:00:00.000Z', mainLine: 'Error: x', prLine: 'Error: x', mainRunLog: 'a'.repeat(32) + '.log' });
  const cleared = (file: string, tests: string[]) => record({
    attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 },
    flakyRetried: [{ file, lane: 'unit', firstMessage: 'boom', importRelated: true, failedTests: tests, failedTestsTotal: tests.length, soloPassedByName: tests, testSetHash: HASH, soloPasses: 3, soloSeconds: [1, 1, 1], evidence: tests.map(ev) } as never],
  });
  const offered = [{ file: 'tests/unit/a.test.ts', tests: ['s one', 's two'] }];
  it('accepts an offered clear', () => {
    expect(importRefusal(cleared('tests/unit/a.test.ts', ['s one']), marker({ offeredFlakyOnMain: offered } as never), ctx)).toBeNull();
    expect(importRefusal(cleared('tests/unit/a.test.ts', ['s one', 's two']), marker({ offeredFlakyOnMain: offered } as never), ctx)).toBeNull();
  });
  it('refuses an unoffered file, an unoffered test name, and any clear when the marker has no valid list', () => {
    expect(importRefusal(cleared('tests/unit/other.test.ts', ['s one']), marker({ offeredFlakyOnMain: offered } as never), ctx)).toBe('import-related-not-offered');
    expect(importRefusal(cleared('tests/unit/a.test.ts', ['s one', 's three']), marker({ offeredFlakyOnMain: offered } as never), ctx)).toBe('import-related-not-offered');
    expect(importRefusal(cleared('tests/unit/a.test.ts', ['s one']), marker(), ctx)).toBe('import-related-not-offered');
    for (const broken of ['x', [{ file: 1, tests: [] }], [{ file: 'tests/unit/a.test.ts', tests: 'all' }], { file: 'tests/unit/a.test.ts' }]) {
      expect(importRefusal(cleared('tests/unit/a.test.ts', ['s one']), marker({ offeredFlakyOnMain: broken } as never), ctx)).toBe('import-related-not-offered');
    }
  });
  it('a record without an import-related clear is imported whatever the marker holds (plain flaky entries are not bound to the list)', () => {
    const plain = record({ attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 }, flakyRetried: [{ file: 'tests/unit/z.test.ts', lane: 'unit', firstMessage: 'boom', failedTests: ['q'], failedTestsTotal: 1, soloPassedByName: ['q'], testSetHash: HASH } as never] });
    expect(importRefusal(plain, marker(), ctx)).toBeNull();
    expect(importRefusal(plain, marker({ offeredFlakyOnMain: 'x' } as never), ctx)).toBeNull();
  });
});

describe('peer breaker and peer list', () => {
  it('opens after the configured consecutive failures and closes after its window', () => {
    const h: PeerHealth = { consecutiveFailures: 0, openUntil: null, status: null, statusAt: 0 };
    expect(noteFailure(h, 0)).toBe(false);
    expect(noteFailure(h, 0)).toBe(false);
    expect(noteFailure(h, 0)).toBe(true);
    expect(peerHealthy(h, 1)).toBe(false);
    expect(peerHealthy(h, PEER_LIMITS.breakerOpenMs + 1)).toBe(true);
  });
  it('parsePeers keeps at most the limit, drops self, bad urls and duplicates', () => {
    const peers = parsePeers([
      { machineId: 'self', url: 'http://a:1' }, { machineId: 'p1', url: 'http://192.168.0.2:4042/' }, { machineId: 'p1', url: 'http://x:1' },
      { machineId: 'p2', url: 'ftp://nope' }, { machineId: 'p3', url: 'https://p3.example' },
      { machineId: 'p4', url: 'http://p4:1' }, { machineId: 'p5', url: 'https://p5.example' },
    ], 'self');
    expect(peers).toEqual([
      { machineId: 'p1', url: 'http://192.168.0.2:4042' },
      { machineId: 'p3', url: 'https://p3.example' },
      { machineId: 'p4', url: 'http://p4:1' },
    ]);
  });
  it('parsePeers carries takesWorkWhenBusy only when it is exactly true', () => {
    const peers = parsePeers([
      { machineId: 'p1', url: 'http://p1:1', takesWorkWhenBusy: true },
      { machineId: 'p2', url: 'http://p2:1', takesWorkWhenBusy: 'true' },
      { machineId: 'p3', url: 'http://p3:1', takesWorkWhenBusy: 1 },
    ], 'self');
    expect(peers).toEqual([
      { machineId: 'p1', url: 'http://p1:1', takesWorkWhenBusy: true },
      { machineId: 'p2', url: 'http://p2:1' },
      { machineId: 'p3', url: 'http://p3:1' },
    ]);
  });
  // One input per call: parsePeers stops at PEER_LIMITS.maxPeers (3), so a longer list would never reach the later entries.
  it.each([
    { label: 'valid', value: 0.85, want: 0.85 },
    { label: 'upper boundary', value: 1, want: 1 },
    { label: 'just above zero', value: 0.001, want: 0.001 },
    { label: 'zero (lower boundary, excluded)', value: 0, want: null },
    { label: 'above one', value: 1.5, want: null },
    { label: 'negative', value: -0.2, want: null },
    { label: 'numeric string', value: '0.85', want: null },
    { label: 'NaN', value: Number.NaN, want: null },
    { label: 'Infinity', value: Number.POSITIVE_INFINITY, want: null },
    { label: 'null', value: null, want: null },
  ])('parsePeers maxLoadPerCore: $label', ({ value, want }) => {
    const peers = parsePeers([{ machineId: 'p1', url: 'http://p1:1', maxLoadPerCore: value }], 'self');
    expect(peers).toHaveLength(1);
    expect(peers[0].maxLoadPerCore).toBe(want);
  });
  it('parsePeers leaves maxLoadPerCore out when absent, and carries each value in a batch within the peer cap', () => {
    expect(parsePeers([{ machineId: 'p1', url: 'http://p1:1' }], 'self')).toEqual([{ machineId: 'p1', url: 'http://p1:1' }]);
    const batch = parsePeers([
      { machineId: 'p1', url: 'http://p1:1', maxLoadPerCore: 0.85 },
      { machineId: 'p2', url: 'http://p2:1' },
      { machineId: 'p3', url: 'http://p3:1', maxLoadPerCore: 0 },
    ], 'self');
    expect(batch).toHaveLength(PEER_LIMITS.maxPeers);
    expect(batch.map((p) => ('maxLoadPerCore' in p ? p.maxLoadPerCore : 'absent'))).toEqual([0.85, 'absent', null]);
  });
});

// ── service harness ────────────────────────────────────────────────────

interface Spawned { pid: number; args: string[]; resultPath: string; inputPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }

const pairPermission={activationId:'test',generation:1,enabled:true,repairs:[],coordinator:'coord',
  machineId:'peer1',leaseEpoch:7,policyHash:POLICY,verifierVersion:'1.0.0'};

function harness(opts: { localOrdered?:boolean; ordered?: 1 | 2; pair?: boolean; peerOnly?: boolean; machineId?: string; stateDir?: string; views?: Record<number, PrView>; spawnThrows?: boolean; watermark?: Record<string, unknown>; onDegradation?: LocalVerifyServiceSeams['onDegradation'] } = {}) {
  const stateDir = opts.stateDir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvpeer-')));
  if (!opts.stateDir) {
    dirs.push(stateDir);
    if (opts.ordered) {
      const dir=path.join(stateDir,'state','local-verify','ordered-credit');
      fs.mkdirSync(dir,{recursive:true});
      fs.writeFileSync(path.join(dir,'permission.json'),JSON.stringify({
        ...pairPermission,orderedPeerId:'peer2',predecessors:opts.ordered,
      }));
    }
    if (opts.pair) {
      const dir=path.join(stateDir,'state','local-verify','pair-credit');
      fs.mkdirSync(dir,{recursive:true});
      fs.writeFileSync(path.join(dir,'permission.json'),JSON.stringify(pairPermission));
    }
    fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
      v: 1, machineId: opts.machineId ?? 'coord', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z', ...(opts.watermark ?? {}),
    }));
  }
  const views: Record<number, PrView> = opts.views ?? { 1: view(), 2: view({ headRefOid: sha('c') }), 3: view({ headRefOid: sha('e') }) };
  const spawned: Spawned[] = [];
  const killed: Array<{ pgid: number; signal: string }> = [];
  const timers: Array<() => void> = [];
  const signals: string[] = [];
  const priorities: boolean[] = [];
  let t = Date.parse('2026-10-21T12:00:00.000Z');
  let pid = 7000;
  let prOpen = true;
  let foreignHolders: Array<{ pid: number }> = [];
  const seams: LocalVerifyServiceSeams = {
    ...(opts.localOrdered ? {orderedTrial:{localHelper:true,machineId:'peer1',maxOpenings:1,maxElapsedMs:3900000}} : {}),
    ...(opts.ordered ? {orderedTrial:{maxOpenings:4,maxElapsedMs:1800000}} : {}),
    prView: async (pr) => views[pr] ?? null,
    isPrOpen: async () => prOpen,
    baseHead: async () => sha('b'),
    spawnRun: (a) => {
      if (opts.spawnThrows) throw new Error('spawn EAGAIN');
      const p = ++pid;
      let resolve!: Spawned['resolve'];
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      spawned.push({ pid: p, args: [a.command, ...a.args], resultPath: a.args[a.args.indexOf('--result') + 1], inputPath: a.args[a.args.indexOf('--input') + 1], resolve });
      return { pid: p, exited };
    },
    isGroupAlive: () => false,
    killGroup: (pgid, signal) => { killed.push({ pgid, signal }); },
    readProcessArgs: async () => null,
    orderedSlotVacant: () => foreignHolders.length === 0,
    foreignSuiteHolders: () => foreignHolders,
    ...(opts.onDegradation ? { onDegradation: opts.onDegradation } : {}),
    setSuitePriority: (active) => { priorities.push(active); },
    signal: (key) => { signals.push(key); },
    now: () => t,
    setTimer: (fn) => { timers.push(fn); },
  };
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: opts.machineId ?? 'coord', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, ...(opts.peerOnly ? { peerOnly: true } : {}),
  }, seams);
  const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
  const runTimers = async () => { for (let k = 0; k < 5; k++) { const ts = timers.splice(0); for (const f of ts) f(); await flush(); } };
  const finish = async (i: number, result: VerifyRunResult | null) => {
    if (result) fs.writeFileSync(spawned[i].resultPath, JSON.stringify(result));
    spawned[i].resolve({ status: 0, signal: null });
    await flush();
  };
  const queueFile = () => JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'local-verify', 'queue.json'), 'utf-8')) as { entries: Array<Record<string, unknown>> };
  return { svc, seams, stateDir, views, spawned, killed, timers, signals, priorities, flush, runTimers, finish, queueFile, setPrOpen: (v: boolean) => { prOpen = v; }, setForeignHolders: (pids: number[]) => { foreignHolders = pids.map((pid) => ({ pid })); }, advance: (ms: number) => { t += ms; }, now: () => t };
}

const ok = (r: LocalVerifyRecord): VerifyRunResult => ({ kind: 'record', record: r, reasons: [], overlaps: [], keptWorktree: null });

/** The fake peer's machine key, pinned on the coordinator (SEC-113 D1). */
const PEER_KEYS = generateSigningKeyPair();
const PEER_KEY_HASH = signerKeyHashOf(PEER_KEYS.publicKey);
const peerSigner = (machineId = 'peer1'): MachineSigner => ({
  machineId: () => machineId,
  signerKeyHash: () => PEER_KEY_HASH,
  sign: (payload) => ({ machineId, signerKeyHash: PEER_KEY_HASH, sig: edSign(payload, PEER_KEYS.privateKey) }),
});
/** The coordinator's pinned-key lookup: every peer machine id signs with PEER_KEYS. */
const pinnedPeerKeys = (): MachineKeyLookup => (_machineId, hash) => hash === PEER_KEY_HASH ? { status: 'ok', publicKeyPem: PEER_KEYS.publicKey } : { status: 'unknown' };

/** A fake peer the coordinator talks to. Like a real peer, it signs each finished answer over the request it received. */
function fakePeer() {
  const calls: Array<{ kind: string; arg?: unknown }> = [];
  const received = new Map<string, PeerRunRequest>();
  let signAs: string | null = 'peer1';
  let status: PeerStatus | null = { inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH };
  let runAnswer: (req: PeerRunRequest) => PeerRunAnswer | null = (req) => ({ ok: true, attemptId: req.attemptId });
  let resultFor: (id: string) => PeerResult | null | Promise<PeerResult | null> = () => ({ state: 'running' });
  let queueAtSend: unknown = null;
  let readQueue: (() => unknown) | null = null;
  const client: PeerClient = {
    status: async () => { calls.push({ kind: 'status' }); return status; },
    run: async (_p, req) => { calls.push({ kind: 'run', arg: req }); received.set(req.attemptId, JSON.parse(JSON.stringify(req))); queueAtSend = readQueue?.(); return runAnswer(req); },
    result: async (p, id) => {
      calls.push({ kind: 'result', arg: id });
      const r = await resultFor(id);
      const req = received.get(id);
      if (!r || r.state !== 'done' || !req || !signAs || r.sig) return r;
      const digest = requestDigest(req);
      return { ...r, requestDigest: digest, sig: signPeerResult(peerSigner(signAs === 'self' ? p.machineId : signAs), { record: r.record, run: r.run, requestDigest: digest }) };
    },
    cancel: async (_p, id) => { calls.push({ kind: 'cancel', arg: id }); return true; },
  };
  return {
    client, calls,
    setStatus: (s: PeerStatus | null) => { status = s; },
    setRun: (f: typeof runAnswer) => { runAnswer = f; },
    setResult: (f: typeof resultFor) => { resultFor = f; },
    /** Who signs answers: a machine id, 'self' (the peer it was asked as), or null (unsigned). */
    signAs: (m: string | null) => { signAs = m; },
    /** A peer that already received this request before a restart (its persisted digest). */
    prime: (req: PeerRunRequest) => { received.set(req.attemptId, JSON.parse(JSON.stringify(req))); },
    watchQueue: (f: () => unknown) => { readQueue = f; },
    queueAtSend: () => queueAtSend,
    runs: () => calls.filter((c) => c.kind === 'run').map((c) => c.arg as PeerRunRequest),
  };
}

import { generateSigningKeyPair, sign as edSign } from '../../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../../src/core/AppRecordSignatures.js';
import { requestDigest, signPeerResult, verifyPeerResult } from '../../../src/localVerify/peerResultSignature.js';
import { maskedPeerPrRun, stackImportProblem } from '../../../src/localVerify/LocalVerifyService.js';
import { hasPassingRecord, registerLocalVerifyRestartHold, updatePendingFromAutoUpdater } from '../../../src/localVerify/localVerifyWiring.js';
import { AutoUpdater } from '../../../src/core/AutoUpdater.js';
import type { UpdateChecker } from '../../../src/core/UpdateChecker.js';
import type { StateManager } from '../../../src/core/StateManager.js';

/**
 * SEC-113 D2.3: a coordinator that has run main itself before: a local anchor on an earlier head and
 * ten measured local main runs (10 minutes each), so peers may serve main until the refresh age.
 */
function seedLocalAnchor(stateDir: string, epoch = 7): void {
  const file = path.join(stateDir, 'state', 'local-verify', 'peer-trust.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ v: 1, holding: { holder: 'coord', epoch }, anchor: { head: 'f'.repeat(40), finishedAt: '2026-10-21T11:00:00.000Z' },
    notLocallyVerifiedAt: null, locallyVerified: ['f'.repeat(40)], peerMainGreens: [], quarantine: {}, arbitration: null, durations: Array.from({ length: 10 }, () => 10 * 60_000) }));
}

function coordinator(opts: { ordered?: 1 | 2; pair?:boolean; stateDir?:string; epoch?: number; holds?: boolean; mainOnPeers?: boolean; noAnchor?: boolean; watermark?: Record<string, unknown>; peerIds?: string[]; peerExtra?: Record<string, unknown> } = {}) {
  const h = harness({ watermark: opts.watermark,pair:opts.pair,ordered:opts.ordered,stateDir:opts.stateDir });
  if (!opts.noAnchor) seedLocalAnchor(h.stateDir, opts.epoch ?? 7);
  // These routing fixtures begin in an established lease with a recent local baseline.
  // Boot and lease acquisition still reset the runtime budget.
  (h.svc as unknown as { localMainBaselineAt: number }).localMainBaselineAt = Date.parse('2026-10-21T12:00:00.000Z');
  const peer = fakePeer();
  let epoch = opts.epoch ?? 7;
  let holds = opts.holds ?? true;
  let mainOnPeers = opts.mainOnPeers ?? false;
  h.svc.setPeerWiring({
    peers: () => (opts.peerIds ?? ['peer1']).map((machineId) => ({ machineId, url: `http://${machineId}:4042`, ...(opts.peerExtra ?? {}) })),
    client: peer.client,
    lease: { holdsLease: () => holds, leaseEpoch: () => epoch, holderMachineId: () => 'coord' },
    mainOnPeers: () => mainOnPeers,
    keyLookupFactory: pinnedPeerKeys,
  });
  peer.watchQueue(() => h.queueFile());
  return { ...h, peer, setEpoch: (e: number) => { epoch = e; }, setHolds: (v: boolean) => { holds = v; }, setMainOnPeers: (v: boolean) => { mainOnPeers = v; } };
}

// ── coordinator ────────────────────────────────────────────────────────

describe('coordinator — a second lane beside the preferred peer', () => {
  const base = { enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true };
  const START = sha('b');
  const lanes = LANES.filter((l) => l.gating).map((l) => ({ name: l.name, gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }));
  const head = (pr: number) => String(pr).repeat(40);

  /** Changes 1..5 wait, and main really moves: each hand-off that acts lands its change as one new commit. */
  async function lane(opts: { second?: string | null; files?: Record<number, string[] | undefined>; prs?: number[]; stateDir?: string; pair?: boolean } = {}) {
    const second = opts.second === undefined ? 'coord' : opts.second;
    const c = coordinator({ peerIds: ['peer1', 'peer2'], watermark: { lastGreenHead: START, lastGreenAt: '2026-10-21T12:00:00.000Z' }, ...(opts.stateDir ? { stateDir: opts.stateDir } : {}), ...(opts.pair ? { pair: true } : {}) });
    const policy: Record<string, unknown> = { ...base, ...(second ? { secondLaneMachineId: second } : {}) };
    const files = (pr: number) => (opts.files && pr in opts.files ? opts.files[pr] : [`src/part${pr}.ts`]);
    for (const pr of [1, 2, 3, 4, 5, 6, 7]) c.views[pr] = view({ headRefOid: head(pr), title: `change ${pr}`, body: '', ...(files(pr) ? { files: files(pr)!.map((f) => ({ path: f })) } : {}) });
    const main = [START];
    const landed: number[] = [];
    c.seams.baseHead = async () => main.at(-1)!;
    c.seams.commitInfo = async (x) => (main.indexOf(x) > 0 ? { subject: 'fix: a landing', parents: [main[main.indexOf(x) - 1]], tree: x, files: null } as never : { subject: 'start', parents: [], tree: x, files: null } as never);
    c.seams.changedPaths = async (_from, to) => files(main.includes(to) ? landed[main.indexOf(to) - 1] : Number(to[0])) ?? null;
    c.seams.mergedPrOnMain = async (pr, at) => landed.indexOf(pr) >= 0 && landed.indexOf(pr) < main.indexOf(at);
    c.svc.setRoutineMainDispatch(() => policy);
    const github = { answer: Promise.resolve() };
    c.svc.setMergeHandoff(async (r) => {
      await github.answer;
      landed.push(r.pr);
      main.push(`${r.pr}f`.repeat(20));
      return { acted: true, reason: 'merged' };
    });
    c.svc.noteMainHead(START, false);
    for (const pr of opts.prs ?? [1, 2, 3, 4]) { await c.svc.request(pr); await c.runTimers(); }
    // A hand-off after a moved main re-reads twice, 250 ms apart in real time: wait for it before the fake clock goes on.
    const handedOver = () => vi.waitFor(() => { expect((c.svc as unknown as { mergeHold: unknown }).mergeHold).toBeNull(); }, { timeout: 5_000, interval: 20 });
    const settle = async () => { for (let i = 0; i < 3; i++) { c.advance(31_000); await c.svc.tick(); await c.flush(); await handedOver(); await c.runTimers(); await handedOver(); } };
    const pass = (r: { pr: number; baseSha: string }, machineId: string) => record({ pr: r.pr, headSha: head(r.pr), baseSha: r.baseSha, machineId, lanes,
      startedAt: new Date(c.now() - 60_000).toISOString(), finishedAt: new Date(c.now()).toISOString() });
    const done = new Map<string, LocalVerifyRecord>();
    c.peer.signAs('self');
    c.peer.setResult((id) => (done.has(id) ? { state: 'done', record: done.get(id)! } : { state: 'running' }));
    const peerEnds = (i: number) => { const r = c.peer.runs()[i]; done.set(r.attemptId, { ...pass(r, 'peer1'), attempt: { id: r.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 } }); };
    const peerDone = async (i: number) => { peerEnds(i); await settle(); };
    const localEnds = async (over: Partial<LocalVerifyRecord> = {}, i = 0) => {
      const { pr, baseSha } = JSON.parse(fs.readFileSync(c.spawned[i].inputPath, 'utf-8')) as { pr: number; baseSha: string };
      await c.finish(i, { kind: 'record', record: { ...pass({ pr, baseSha }, 'coord'), ...over }, reasons: [], overlaps: [], keptWorktree: null });
    };
    const localDone = async () => { await localEnds(); await settle(); };
    const events = (name: string) => fs.readFileSync(c.svc.auditPath, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>).filter((l) => l.event === name);
    const local = () => c.spawned.map((x) => (JSON.parse(fs.readFileSync(x.inputPath, 'utf-8')) as { pr: number }).pr);
    const passes = (pr: number) => hasPassingRecord(c.svc, pr, head(pr), 'main');
    return { ...c, policy, main, landed, github, settle, handedOver, peerEnds, peerDone, localEnds, localDone, events, local, passes, peerRuns: () => c.peer.runs().map((r) => r.pr) };
  }

  describe('between two runs on the preferred peer', () => {
    const LOAD = { cpuIdlePctWindow: 4, loadPerCore: 3.2, chargePts: 0, loadThreshold: 1 };
    const saturated = (over: Record<string, unknown> = {}) => ({ eligible: false, reason: 'machine-saturated', score: 3.2,
      reading: { ...LOAD, verdict: 'saturated', signals: ['cpu-idle-low', 'load-high'], ...over } });
    /** Changes 1 and 2 for one peer that may take work when busy; what its load report says is `fit.now`. */
    async function onePeer(late: ReturnType<typeof saturated> = saturated()) {
      const c = await lane({ second: null, prs: [1, 2] });
      const fit: { now: Record<string, unknown> } = { now: { eligible: true, reason: 'fits', score: 0.2 } };
      c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true as const }], peerFit: () => fit.now as never });
      expect(c.peerRuns()).toEqual([1]);
      /** Run 1 ends green and lands while the load report still says `late`; the clock then stands still. */
      const lands = async () => {
        fit.now = late;
        c.peerEnds(0);
        c.advance(31_000);
        await c.svc.tick();
        await c.flush();
        await c.handedOver();
        await c.runTimers();
        await c.flush();
        expect(c.landed).toEqual([1]);
      };
      return { ...c, fit, lands };
    }

    it.each([
      ['still shows the run that just ended', ['cpu-idle-low', 'load-high']],
      ['reads saturated although its newest sample is calm again', []],
    ])('sends the next change right behind the landing although the load report %s', async (_name, signals) => {
      const c = await onePeer(saturated({ signals }));
      try {
        await c.lands();
        expect(c.peerRuns()).toEqual([1, 2]);
        expect(c.events('landing-pass-offered-nothing')).toEqual([]);
      } finally { c.svc.shutdown(); }
    });

    it.each([
      ['an impaired machine', { verdict: 'impaired' }],
      ['a slow server', { signals: ['load-high', 'loop-lag-high'] }],
      ['short memory', { signals: ['cpu-idle-low', 'memory-short'] }],
      ['signals that cannot be read', { signals: null }],
    ])('sends nothing to %s and says so in one line', async (_name, over) => {
      const c = await onePeer(saturated(over));
      try {
        await c.lands();
        expect(c.peerRuns()).toEqual([1]);
        expect(c.events('landing-pass-offered-nothing')).toEqual([expect.objectContaining({ pr: 1, waiting: 1, leftOut: { peer1: 'machine-saturated' }, signals: { peer1: saturated(over).reading.signals } })]);
      } finally { c.svc.shutdown(); }
    });

    it.each([[89_000, [1, 2]], [90_000, [1]]])('reads the load as our own for less than ninety seconds: %i ms later the peer ran %j', async (later, runs) => {
      const c = await onePeer(saturated({ verdict: 'impaired' }));
      try {
        await c.lands();
        c.fit.now = saturated();
        c.advance(later);
        await c.svc.tick();
        await c.runTimers();
        expect(c.peerRuns()).toEqual(runs);
      } finally { c.svc.shutdown(); }
    });

    const RELEASE = sha('7');
    const DELTA = '4'.repeat(64);
    /** A release lands while change 1 tests; `proofs` are the calculations asked for, `answer` gives each result. */
    async function releaseInRun(answer: (n: number) => Promise<unknown>) {
      const c = await lane({ second: null, prs: [1] });
      const proofs: unknown[] = [];
      const good = { ok: true, testedTree: sha('d'), prospectiveTree: sha('8'), delta: DELTA, usedAlternates: true, fetched: true, ms: 3000 };
      c.main.push(RELEASE);
      c.seams.commitInfo = async (x) => (x === RELEASE ? { subject: 'chore: release v1.2.3 [skip ci]', parents: [START], tree: x,
        files: [{ filename: 'package-lock.json' }], releaseDelta: DELTA } : { subject: 'start', parents: [], tree: x, files: [] }) as never;
      const reads = { preview: 0 };
      c.seams.prospectiveMergeTree = async () => (reads.preview++, { state: 'OPEN', baseRefName: 'main', baseSha: START, headSha: head(1), mergeable: 'MERGEABLE',
        commitSha: sha('f'), parents: [sha('c'), head(1)], tree: sha('6') }) as never;
      c.seams.releaseProof = async (i) => { proofs.push(i); return (await answer(proofs.length) ?? good) as never; };
      c.svc.noteMainHead(RELEASE, false);
      await c.settle();
      return { ...c, proofs, reads };
    }

    it('makes the release calculation while the change still tests and does not make it again at the end', async () => {
      const c = await releaseInRun(async () => null);
      try {
        expect(c.proofs).toEqual([{ testedBase: START, mainSha: RELEASE, headSha: head(1) }]);
        await c.peerDone(0);
        expect(c.landed).toEqual([1]);
        expect(c.proofs).toHaveLength(1);
        expect(c.events('merge-handoff-release-proof')).toEqual([expect.objectContaining({ credit: true, ahead: true, release: RELEASE })]);
      } finally { c.svc.shutdown(); }
    });

    it('waits for an early calculation that is still going, and never starts a second beside it', async () => {
      let end = () => {};
      const c = await releaseInRun(() => new Promise((resolve) => { end = () => resolve(null); }));
      try {
        c.peerEnds(0);
        c.advance(31_000);
        await c.svc.tick();
        // The hand-off has read the change and now needs the calculation.
        await vi.waitFor(() => { expect(c.reads.preview).toBeGreaterThan(0); expect(c.proofs).toHaveLength(1); }, { timeout: 5_000, interval: 20 });
        expect(c.landed).toEqual([]);
        end();
        await c.settle();
        expect(c.landed).toEqual([1]);
        expect(c.proofs).toHaveLength(1);
      } finally { c.svc.shutdown(); }
    });

    it('calculates again at the end when the early one failed', async () => {
      const c = await releaseInRun(async (n) => (n === 1 ? { ok: false, reason: 'fetch-failed', ms: 5 } : null));
      try {
        await c.peerDone(0);
        expect(c.landed).toEqual([1]);
        expect(c.proofs).toHaveLength(2);
        expect(c.events('merge-handoff-release-proof').at(-1)).not.toHaveProperty('ahead');
      } finally { c.svc.shutdown(); }
    });
  });

  it('is off without the setting: one change at a time, and the parsed policy has no new field', async () => {
    const c = await lane({ second: null });
    try {
      await c.settle();
      expect(c.peerRuns()).toEqual([1]);
      expect(c.local()).toEqual([]);
      expect(Object.keys(parseRoutineMainDispatchPolicy(base)!).sort()).toEqual(['allowPeerStackOnLocal', 'expectedReadyAt', 'groupPr', 'preferredPeerMachineId', 'reserveOrdinaryForPreferredPeer']);
      for (const bad of ['peer1', '', 'a b', 7, null]) expect(parseRoutineMainDispatchPolicy({ ...base, secondLaneMachineId: bad })).toEqual(parseRoutineMainDispatchPolicy(base));
      expect(parseRoutineMainDispatchPolicy({ ...base, reserveOrdinaryForPreferredPeer: false, secondLaneMachineId: 'coord' })).not.toHaveProperty('secondLaneMachineId');
    } finally { c.svc.shutdown(); }
  });

  it.each([['this machine', 'coord'], ['another peer', 'peer2']])('runs one independent change beside the preferred peer on %s', async (_name, second) => {
    const c = await lane({ second });
    try {
      await c.settle();
      const beside = second === 'coord' ? c.local() : c.peerRuns().slice(1);
      expect(c.peerRuns()[0]).toBe(1);
      expect(beside).toEqual([2]);
      expect([...c.peerRuns(), ...c.local()]).toHaveLength(2);
    } finally { c.svc.shutdown(); }
  });

  it.each([
    ['shares a file with the running change', { files: { 2: ['src/part1.ts'], 3: ['src/part1.ts'], 4: ['src/part1.ts'] } }],
    ['shares a file with the next waiting changes', { files: { 2: ['src/x.ts'], 3: ['src/x.ts'], 4: ['src/x.ts'] } }],
    ['touches what every test uses', { files: { 2: ['package.json'], 3: ['package.json'], 4: ['package.json'] } }],
    ['has no readable file list', { files: { 2: undefined, 3: undefined, 4: undefined } }],
    ['has a list that may be cut short', { files: { 2: Array.from({ length: 100 }, (_, i) => `src/a${i}.ts`), 3: undefined, 4: undefined } }],
    ['would leave fewer than two for the preferred peer', { prs: [1, 2, 3] }],
  ])('keeps a change for the preferred peer when it %s', async (_name, opts) => {
    const c = await lane(opts);
    try {
      await c.settle();
      expect(c.peerRuns()).toEqual([1]);
      expect(c.local()).toEqual([]);
      expect(c.events('second-lane-idle').at(-1)).toMatchObject({ reason: opts.prs ? 'fewer-than-three-waiting' : 'no-independent-change', machineId: 'coord' });
    } finally { c.svc.shutdown(); }
  });

  it('says once in the log why it starts nothing while an old pair state is loaded, and nothing when it is off or runs', async () => {
    const reasons = (c: Awaited<ReturnType<typeof lane>>) => c.events('second-lane-idle').map((e) => e.reason);
    const held = await lane({ pair: true });
    const off = await lane({ second: null });
    const runs = await lane();
    try {
      for (const c of [held, off, runs]) { await c.settle(); await c.settle(); }
      expect(held.local()).toEqual([]);
      expect(reasons(held)).toEqual(['pair-credit-loaded']);
      expect(reasons(off)).toEqual([]);
      expect(runs.local()).toEqual([2]);
      expect(reasons(runs)).not.toContain('no-independent-change');
    } finally { for (const c of [held, off, runs]) c.svc.shutdown(); }
  });

  it('starts when two of all waiting changes are apart, and the preferred peer takes those first', async () => {
    const c = await lane({ prs: [1, 2, 3, 4, 5], files: { 3: ['scripts/list.json'] } });
    try {
      await c.settle();
      expect(c.local()).toEqual([2]);
      await c.peerDone(0);
      expect(c.peerRuns()).toEqual([1, 4]); // 3 would cost the second lane its run
      expect(c.events('second-lane-passed-over')).toMatchObject([{ pr: 3, beside: 2, instead: 4 }]);
      await c.localDone();
      await c.peerDone(1);
      expect(c.landed).toEqual([1, 4, 2]);
      expect(c.peerRuns()).toEqual([1, 4, 3]); // back in its place
      expect(c.events('merge-handoff-stale-base')).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it('never passes over a change that stands in front on purpose, and does not start beside one', async () => {
    const files = { 3: ['scripts/list.json'] };
    const late = await lane({ prs: [1, 2, 4, 5], files });
    const early = await lane({ prs: [1], files });
    try {
      for (const c of [late, early]) c.views[3].labels = [{ name: 'merge-throughput' }];
      await late.settle();
      expect(late.local()).toEqual([2]);
      await late.svc.request(3);
      await late.peerDone(0);
      expect(late.peerRuns()).toEqual([1, 3]);
      expect(late.events('second-lane-passed-over')).toEqual([]);
      for (const pr of [3, 2, 4, 5]) await early.svc.request(pr);
      await early.settle();
      expect(early.local()).toEqual([]);
    } finally { late.svc.shutdown(); early.svc.shutdown(); }
  });

  describe('tested on borrowed machines', () => {
    const program = path.join(os.tmpdir(), `outside-${process.pid}.mjs`);
    beforeEach(() => fs.writeFileSync(program, '')); // it is there while a server is
    afterAll(() => SafeFsExecutor.safeRmSync(program, { force: true, operation: 'peerVerifier.test' }));
    const note = { run: 'run-7', files: 3, home: 2, again: 0 };
    const back = (reason: 'outside-red' | 'outside-incomplete'): VerifyRunResult => ({ kind: 'requeue', reason, overlaps: [] });
    /** The setting is on: one other waiting change is enough then. */
    async function outside(opts: Parameters<typeof lane>[0] = {}, more: Record<string, unknown> = {}) {
      const c = await lane({ prs: [1, 2, 3], second: null, ...opts });
      Object.assign(c.policy, { secondLaneOutside: program, ...more });
      await c.settle();
      return c;
    }

    it('takes a change beside the first machine and keeps the answer like any own run', async () => {
      const c = await outside();
      try {
        expect(c.local()).toEqual([2]);
        const input = JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf-8')) as Record<string, unknown>;
        expect(input).toMatchObject({ outside: program });
        expect(input).not.toHaveProperty('shortRun');
        await c.localEnds({ outside: note });
        await c.settle();
        expect(c.events('second-lane-green-waits')).toMatchObject([{ pr: 2 }]); // for the gap between two runs, like any own run
        expect(c.landed).toEqual([]);
        await c.peerDone(0);
        expect(c.landed).toEqual([1, 2]); // main moved meanwhile, and it lands all the same
        expect(c.events('merge-handoff-landing-apart').map((e) => [e.pr, e.survives])).toContainEqual([2, true]);
        // The two were never tested together, and an outside run does not count as the one that did.
        expect((c.svc as unknown as { trust(): { openSurvivors?: number[] } }).trust().openSurvivors).toEqual([2]);
      } finally { c.svc.shutdown(); }
    });

    it.each<[string, Array<'red' | 'new leader'>, number[]]>([
      ['only another machine led meanwhile', ['new leader'], [2]],
      ['main had failed before the lead changed', ['red', 'new leader'], []],
      ['main fails after the lead changed', ['new leader', 'red'], []],
    ])('main is suspect: %s', async (_name, steps, taken) => {
      const c = await lane({ prs: [1, 2, 3], second: null });
      try {
        for (const step of steps) {
          if (step === 'new leader') c.svc.onLeaseAcquired({ foreignHolder: true });
          else await (c.svc as unknown as { health: { onVerify(head: string, outcome: 'failure'): Promise<unknown> } }).health.onVerify(START, 'failure');
        }
        Object.assign(c.policy, { secondLaneOutside: program });
        await c.settle();
        expect(c.svc.mainHealth()).toMatchObject({ state: 'main-suspect', redHead: steps.includes('red') ? START : null });
        expect(c.local()).toEqual(taken);
        if (taken.length) expect(JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf-8'))).toMatchObject({ outside: program });
        else expect(c.events('second-lane-idle')).toMatchObject([{ reason: 'main-not-healthy' }]);
      } finally { c.svc.shutdown(); }
    });

    it('without its program every change goes to the first machine at once, nothing is paused, and with it the lane works at the next look', async () => {
      SafeFsExecutor.safeRmSync(program, { operation: 'peerVerifier.test' });
      const c = await outside({ prs: [1, 2, 3, 4] });
      try {
        expect([c.peerRuns(), c.local()]).toEqual([[1], []]);
        await c.peerDone(0);
        expect([c.peerRuns(), c.local(), c.landed]).toEqual([[1, 2], [], [1]]);
        expect(c.events('second-lane-idle').at(-1)).toMatchObject({ reason: 'no-outside-program' });
        fs.writeFileSync(program, '');
        await c.settle();
        expect(c.local()).toEqual([3]);
        expect(c.events('outside-paused')).toEqual([]);
        SafeFsExecutor.safeRmSync(program, { operation: 'peerVerifier.test' }); // taken away during a run: that run still counts
        await c.localEnds({ outside: note });
        await c.peerDone(1);
        expect(c.landed).toEqual([1, 2, 3]);
      } finally { c.svc.shutdown(); }
    });

    it('a program left behind without its server costs two changes at most until it is put there anew', async () => {
      const c = await outside({ prs: [1, 2, 3, 4, 5, 6, 7] });
      const pauses = () => c.events('outside-paused').map((e) => Math.round((Number(e.untilMs) - Date.parse(String(e.ts))) / 3_600_000));
      try {
        await c.finish(0, back('outside-incomplete'));
        await c.settle();
        c.advance(61 * 60_000);
        await c.settle();
        expect(c.spawned).toHaveLength(2);
        await c.finish(1, back('outside-incomplete'));
        await c.settle();
        expect(pauses()).toEqual([1, 24]);
        fs.utimesSync(program, new Date(), new Date(Date.now() + 5_000)); // the next server
        await c.settle();
        expect(c.spawned).toHaveLength(3);
      } finally { c.svc.shutdown(); }
    });

    it.each<[string, unknown, string | undefined]>([
      ['named', '/tools/mac.mjs', '/tools/mac.mjs'],
      ['no absolute path', 'mac.mjs', undefined],
    ])('the program for the other Mac goes along when it is %s', async (_name, value, expected) => {
      const c = await outside({}, { secondLaneOutsideMac: value });
      try {
        const input = JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf-8')) as Record<string, unknown>;
        expect([input.outside, input.outsideMac]).toEqual([program, expected]);
      } finally { c.svc.shutdown(); }
    });

    it('its landing waits as well while an earlier one was not tested together with main yet', async () => {
      const c = await outside();
      try {
        expect(c.local()).toEqual([2]);
        await c.localEnds({ outside: note });
        (c.svc as unknown as { trust(): { openSurvivors?: number[] } }).trust().openSurvivors = [9];
        await c.peerDone(0);
        expect(c.landed).toEqual([1]);
        expect(c.events('merge-handoff-landing-apart')).toMatchObject([{ pr: 2, survives: false, reason: 'earlier-survivor-untested' }]);
      } finally { c.svc.shutdown(); }
    });

    it('never ends the wait of another landing: only a full run of our own machines does', async () => {
      const c = await outside({ prs: [1, 2, 3, 4, 5] });
      c.seams.landingOf = async (pr) => (c.landed.includes(pr) ? { state: 'merged', sha: c.main[c.landed.indexOf(pr) + 1] } : { state: 'open' });
      const open = () => (c.svc as unknown as { trust(): { openSurvivors?: number[] } }).trust().openSurvivors;
      try {
        expect(c.local()).toEqual([2]);
        await c.localEnds({ outside: note });
        await c.peerDone(0);
        expect([c.landed, open()]).toEqual([[1, 2], [2]]);
        // 4 is tested outside on the very main that holds 1 and 2, and ends first.
        expect(JSON.parse(fs.readFileSync(c.spawned[1].inputPath, 'utf-8'))).toMatchObject({ pr: 4, baseSha: c.main[2], outside: program });
        await c.localEnds({ outside: note }, 1);
        await c.settle();
        expect([open(), c.events('landing-apart-settled')]).toEqual([[2], []]);
        await c.peerDone(1); // 3, a full run on the same main
        // Now 2 is tested, so 4 may land. With 2 still open it would have been refused, as in the case before.
        expect([c.landed, open()]).toEqual([[1, 2, 3, 4], [4]]);
      } finally { c.svc.shutdown(); }
    });

    it.each<[string, Parameters<typeof lane>[0], Record<string, unknown>]>([
      ['the changes need our own machines', { prs: [1, 2, 3, 4], files: { 2: ['src/localVerify/a.ts'], 3: ['src/localVerify/b.ts'], 4: ['tools/c.sh'] } }, {}],
      ['the setting asks for three waiting ones', {}, { secondLaneOutsideWaiting: 3 }],
      ['the program is no absolute path', {}, { secondLaneOutside: 'outside.mjs' }],
    ])('starts nothing when %s', async (_name, opts, more) => {
      const c = await outside(opts, more);
      try {
        expect(c.peerRuns()).toEqual([1]);
        expect(c.local()).toEqual([]);
      } finally { c.svc.shutdown(); }
    });

    describe('the preferred peer rests, so this machine tests every change', () => {
      const rests = async (more: Record<string, unknown> = {}, files?: Record<number, string[] | undefined>) => {
        const c = await lane({ prs: [], second: null, ...(files ? { files } : {}) });
        Object.assign(c.policy, { reserveOrdinaryForPreferredPeer: false, secondLaneOutside: program, ...more });
        c.svc.setPeerWiring({ peers: () => [] });
        for (const pr of [1, 2, 3]) await c.svc.request(pr);
        await c.runTimers();
        return c;
      };
      const input = (c: Awaited<ReturnType<typeof rests>>, i: number) => JSON.parse(fs.readFileSync(c.spawned[i].inputPath, 'utf-8')) as Record<string, unknown>;

      it('each one is tested outside with no other run beside it, one after the other, and its green lands like any', async () => {
        const c = await rests();
        try {
          expect(c.local()).toEqual([1]);
          expect(input(c, 0)).toMatchObject({ pr: 1, outside: program });
          c.advance(60_000); // the run takes its time: main moves after the next one's base was read
          await c.localEnds({ outside: note });
          await c.settle();
          expect(c.landed).toEqual([1]);
          expect(c.events('second-lane-green-waits')).toEqual([]);
          const next = input(c, 1);
          expect([next.pr, c.main.indexOf(String(next.baseSha)), next.outside]).toEqual([2, 1, program]);
          expect([c.spawned.length, c.peerRuns()]).toEqual([2, []]);
        } finally { c.svc.shutdown(); }
      });

      it('while that machine still answers it gets the change, as before, and nothing goes out', async () => {
        const c = await lane({ prs: [], second: null });
        Object.assign(c.policy, { reserveOrdinaryForPreferredPeer: false, secondLaneOutside: program });
        try {
          for (const pr of [1, 2]) await c.svc.request(pr);
          await c.runTimers();
          expect(c.peerRuns()).toEqual([1]);
          expect(c.local()).toEqual([]);
        } finally { c.svc.shutdown(); }
      });

      it.each(['outside-red', 'outside-incomplete'] as const)('after %s this machine tests the change itself, once', async (reason) => {
        const c = await rests();
        try {
          await c.finish(0, back(reason));
          await c.settle();
          expect(input(c, 1).pr).toBe(1);
          expect(input(c, 1)).not.toHaveProperty('outside');
          await c.localEnds({}, 1);
          await c.settle();
          expect(c.landed).toEqual([1]);
          // The next one goes out again after a red; after silence nothing does for an hour.
          expect(input(c, 2).pr).toBe(2);
          expect(input(c, 2).outside).toBe(reason === 'outside-red' ? program : undefined);
        } finally { c.svc.shutdown(); }
      });

      it('after a first error of the run itself, before any verdict, the repeat goes outside; after a second one nothing does', async () => {
        const c = await rests();
        try {
          for (const i of [0, 1]) {
            expect(input(c, i)).toMatchObject({ pr: 1, outside: program });
            await c.localEnds({ outcome: 'error', errorStep: 'rule-tests-cleanup', lanes: [] }, i);
            await c.settle();
          }
          expect(input(c, 2)).toMatchObject({ pr: 2, outside: program });
          expect([c.spawned.length, c.landed, c.events('error-auto-retry').length]).toEqual([3, [], 1]);
        } finally { c.svc.shutdown(); }
      });

      it('after an error behind the verdict of a lane, the repeat runs here', async () => {
        const c = await rests();
        try {
          await c.localEnds({ outcome: 'error', errorStep: 'crash' }, 0);
          await c.settle();
          expect(input(c, 1).pr).toBe(1);
          expect(input(c, 1)).not.toHaveProperty('outside');
        } finally { c.svc.shutdown(); }
      });

      it.each<[string, Record<string, unknown>, string[]]>([
        ['no program is named', { secondLaneOutside: undefined }, ['src/part1.ts']],
        ['it is not said plainly that the peer rests', { reserveOrdinaryForPreferredPeer: undefined }, ['src/part1.ts']],
        ['the change is one of the test program itself', {}, ['src/localVerify/a.ts']],
      ])('runs here as before when %s', async (_name, more, files) => {
        const c = await rests(more, { 1: files });
        try {
          expect(c.local()).toEqual([1]);
          expect(input(c, 0)).not.toHaveProperty('outside');
        } finally { c.svc.shutdown(); }
      });
    });

    it('after silence the first machine tests the change, once, and nothing goes out for an hour', async () => {
      const c = await outside({ prs: [1, 2, 3, 4] });
      try {
        expect(c.local()).toEqual([2]);
        const at = c.now();
        await c.finish(0, back('outside-incomplete'));
        await c.settle();
        expect(c.peerRuns()).toEqual([1]); // it went on meanwhile
        await c.peerDone(0);
        expect(c.peerRuns()).toEqual([1, 2]);
        expect(c.spawned).toHaveLength(1);
        const [pause] = c.events('outside-paused');
        expect(pause.reason).toBe('outside-incomplete');
        expect(Number(pause.untilMs) - at).toBeGreaterThanOrEqual(60 * 60_000);
        expect(c.events('second-lane-idle').map((e) => e.reason)).toContain('outside-paused');
      } finally { c.svc.shutdown(); }
    });

    it('goes outside once: the same change started here again is an ordinary run', async () => {
      const c = await outside({ files: { 3: ['tools/a.sh'] } }); // 3 stays home, so this machine is free afterwards
      try {
        expect(c.local()).toEqual([2]);
        await c.finish(0, back('outside-red'));
        await c.settle();
        const s = c.svc as unknown as { queue: Array<{ pr: number }>; start(e: unknown): void };
        s.start(s.queue.splice(s.queue.findIndex((e) => e.pr === 2), 1)[0]);
        const input = JSON.parse(fs.readFileSync(c.spawned.at(-1)!.inputPath, 'utf-8')) as Record<string, unknown>;
        expect(input).toMatchObject({ pr: 2 });
        expect(input).not.toHaveProperty('outside');
      } finally { c.svc.shutdown(); }
    });

    it('refuses an answer that comes after the setting was removed', async () => {
      const c = await outside();
      try {
        expect(c.local()).toEqual([2]);
        delete c.policy.secondLaneOutside;
        await c.localEnds({ outside: note });
        expect(c.passes(2)).toBe(false);
        await c.peerDone(0);
        expect(c.peerRuns()).toEqual([1, 2]);
      } finally { c.svc.shutdown(); }
    });

    it('stops for a day when three of the last ten reds were none', async () => {
      const c = await outside({ prs: [1, 2, 3, 4, 5, 6, 7] });
      try {
        expect(c.local()).toEqual([2]);
        const sent: number[] = []; // read while each runs: its input is removed at the end
        const now = () => sent.push((JSON.parse(fs.readFileSync(c.spawned.at(-1)!.inputPath, 'utf-8')) as { pr: number }).pr);
        now();
        for (let i = 0; i < 3; i++) {
          await c.finish(i, back('outside-red'));
          await c.settle();
          await c.peerDone(i);
          now();
        }
        expect(sent).toEqual([2, 3, 4, 5]);
        expect(c.events('outside-paused')).toEqual([]);
        await c.peerDone(3);
        expect(c.passes(4)).toBe(true);
        expect(c.events('outside-paused')).toMatchObject([{ reason: 'false-reds' }]);
      } finally { c.svc.shutdown(); }
    });
  });

  it('leaves the order alone while main is red', async () => {
    const c = await lane({ prs: [1, 2, 3, 4, 5], files: { 3: ['scripts/list.json'] } });
    try {
      await c.settle();
      expect(c.local()).toEqual([2]);
      (c.svc as unknown as { health: { isHealthy(): boolean } }).health.isHealthy = () => false;
      await c.peerDone(0);
      expect(c.peerRuns()).toEqual([1, 3]);
      expect(c.events('second-lane-passed-over')).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it('passes a change over for one run of the second lane, not for the next', async () => {
    const c = await lane({ prs: [1, 2, 3, 4, 5, 6, 7], files: { 3: ['scripts/list.json'] } });
    try {
      await c.settle();
      await c.peerDone(0);
      expect(c.peerRuns()).toEqual([1, 4]);
      await c.localEnds({ outcome: 'failure' });
      await c.settle();
      expect(c.spawned).toHaveLength(1); // 5 is apart from 4, 6 and 7, but 3 has waited once
      await c.peerDone(1);
      expect(c.peerRuns()).toEqual([1, 4, 3]);
    } finally { c.svc.shutdown(); }
  });

  it('never keeps the preferred peer idle: with no change apart it takes the next one', async () => {
    const c = await lane({ prs: [1, 2, 3, 4, 5], files: { 5: ['scripts/list.json'] } });
    try {
      await c.settle();
      expect(c.local()).toEqual([2]);
      for (const i of [0, 1, 2]) await c.peerDone(i);
      expect(c.peerRuns()).toEqual([1, 3, 4, 5]);
    } finally { c.svc.shutdown(); }
  });

  it('lands its green only between two runs, and refuses or repeats no run of the preferred peer', async () => {
    const c = await lane();
    try {
      await c.settle();
      await c.localDone(); // 2 is green while 1 still runs
      expect(c.landed).toEqual([]);
      expect(c.passes(2)).toBe(false); // nor may the merge watcher's own round take it
      expect(c.events('second-lane-green-waits')).toMatchObject([{ pr: 2 }]);
      await c.peerDone(0);
      expect(c.landed).toEqual([1, 2]);
      expect(c.peer.runs()[1]).toMatchObject({ pr: 3, baseSha: c.main[2] }); // the next run tests both
      expect((c.svc as unknown as { trust(): { openSurvivors?: number[] } }).trust().openSurvivors).toEqual([2]);
      await c.peerDone(1);
      expect(c.landed).toEqual([1, 2, 3]);
      expect(c.peerRuns()).toEqual([1, 3, 4]); // each once
      expect(c.events('merge-handoff-stale-base')).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it('gives the preferred peer its next change while the second lane still runs', async () => {
    const c = await lane({ prs: [1, 2, 3, 4, 5] });
    try {
      await c.settle();
      expect(c.local()).toEqual([2]);
      await c.peerDone(0);
      await c.peerDone(1);
      expect(c.landed).toEqual([1, 3]);
      expect(c.peerRuns()).toEqual([1, 3, 4]);
      await c.localDone();
      expect(c.landed).toEqual([1, 3]);
      await c.peerDone(2);
      expect(c.landed).toEqual([1, 3, 4, 2]);
      expect(c.events('merge-handoff-stale-base')).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it('waits as well when it ends while a change of the preferred peer is landing', async () => {
    const c = await lane();
    try {
      await c.settle();
      let answer!: () => void;
      c.github.answer = new Promise<void>((resolve) => { answer = resolve; });
      c.peerEnds(0);
      c.advance(31_000);
      await c.svc.tick();
      await c.flush();
      c.advance(21 * 60_000); // longer than the green of 1 counts by its age: only the open hand-off holds 2 back
      await c.localEnds(); // GitHub has not answered for change 1 yet
      expect(c.landed).toEqual([]);
      expect(c.events('second-lane-green-waits')).toMatchObject([{ pr: 2 }]);
      answer();
      await c.flush();
      await c.handedOver();
      await c.settle();
      expect(c.landed).toEqual([1, 2]);
      expect(c.events('merge-handoff-stale-base-reverify')).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it('waits for a green of the preferred peer that has not landed yet, but not for ever', async () => {
    const c = await lane({ prs: [1, 2, 3, 4] });
    try {
      await c.settle();
      const index = (c.svc as unknown as { index: Map<string, LocalVerifyRecord> }).index;
      index.set('left for the watcher', record({ pr: 7, headSha: head(7), machineId: 'peer1', finishedAt: new Date(c.now()).toISOString() }));
      await c.localDone();
      c.peer.setStatus({ inFlight: null, slotBusy: true, verifierVersion: '1.0.0', policyHash: POLICY, signerKeyHash: PEER_KEY_HASH });
      await c.peerDone(0);
      expect(c.landed).toEqual([1]);
      c.advance(20 * 60_000); // the merge watcher landed 7 in one of its rounds, or it is stuck
      await c.settle();
      expect(c.landed).toEqual([1, 2]);
    } finally { c.svc.shutdown(); }
  });

  it('is not landed over a green of the preferred peer whose hand-off timed out, until the late answer', async () => {
    const c = await lane();
    try {
      await c.settle();
      await c.localDone();
      let answer!: () => void;
      c.github.answer = new Promise<void>((resolve) => { answer = resolve; });
      c.peer.setStatus({ inFlight: null, slotBusy: true, verifierVersion: '1.0.0', policyHash: POLICY, signerKeyHash: PEER_KEY_HASH });
      c.peerEnds(0);
      c.advance(31_000);
      await c.svc.tick();
      await c.flush();
      c.advance(30 * 60_000);
      await c.runTimers(); // the hand-off of 1 gives up; GitHub has still not answered
      expect(c.events('merge-handoff-result')).toMatchObject([{ pr: 1, outcome: 'timeout', acted: false }]);
      await c.settle();
      expect(c.events('second-lane-green-offered')).toEqual([]);
      answer();
      await c.flush();
      await c.settle();
      expect(c.landed).toEqual([1, 2]);
    } finally { c.svc.shutdown(); }
  });

  it('leaves a repair to the merge watcher while main is red, and starts nothing beside', async () => {
    const c = await lane();
    try {
      await c.settle();
      const health = (c.svc as unknown as { health: { isHealthy(): boolean } }).health;
      health.isHealthy = () => false;
      await c.localEnds(); // 2 turns out to be the repair
      expect(c.passes(2)).toBe(true);
      expect(c.events('second-lane-green-waits')).toEqual([]);
      expect((c.svc as unknown as { secondLaneTakes(e: unknown, m: string): boolean }).secondLaneTakes(c.svc.snapshot().queue[1], 'coord')).toBe(false);
    } finally { c.svc.shutdown(); }
  });

  it('keeps a green waiting for the gap when the setting is removed meanwhile', async () => {
    const c = await lane();
    try {
      await c.settle();
      await c.localDone();
      delete c.policy.secondLaneMachineId;
      await c.settle();
      expect(c.landed).toEqual([]);
      expect(c.passes(2)).toBe(false);
      await c.peerDone(0);
      expect(c.landed).toEqual([1, 2]);
    } finally { c.svc.shutdown(); }
  });

  it('keeps the green for the gap as well when the setting is removed while the second machine still tests', async () => {
    const c = await lane();
    try {
      await c.settle();
      delete c.policy.secondLaneMachineId;
      await c.settle();
      await c.localDone();
      await c.settle();
      expect(c.landed).toEqual([]);
      expect(c.passes(2)).toBe(false);
      await c.peerDone(0);
      expect(c.landed).toEqual([1, 2]);
    } finally { c.svc.shutdown(); }
  });

  it('lets the preferred peer go on when the setting is removed while the second machine still tests', async () => {
    const c = await lane();
    try {
      await c.settle();
      expect(c.local()).toEqual([2]);
      delete c.policy.secondLaneMachineId;
      await c.peerDone(0);
      expect(c.peerRuns()).toEqual([1, 3]);
      expect(c.local()).toEqual([2]);
      await c.localDone();
      expect(c.landed).toEqual([1]);
      await c.peerDone(1);
      expect(c.landed).toEqual([1, 3, 2]);
    } finally { c.svc.shutdown(); }
  });

  it('never puts a second untested combination on main: the green is tested again instead', async () => {
    const c = await lane();
    try {
      await c.settle();
      await c.localDone();
      (c.svc as unknown as { trust(): { openSurvivors?: number[] } }).trust().openSurvivors = [9];
      await c.peerDone(0);
      expect(c.landed).toEqual([1]);
      expect(c.events('merge-handoff-landing-apart')).toMatchObject([{ pr: 2, survives: false, reason: 'earlier-survivor-untested' }]);
      expect(c.events('merge-handoff-stale-base-reverify')).toMatchObject([{ pr: 2 }]);
    } finally { c.svc.shutdown(); }
  });

  it('finds a waiting green again after a restart lost it, and lands it by the same way', async () => {
    const c = await lane();
    try {
      await c.settle();
      await c.localDone();
      (c.svc as unknown as { secondLaneGreens: Map<number, unknown> }).secondLaneGreens.clear();
      await c.peerDone(0);
      expect(c.landed).toEqual([1]);
      expect(c.passes(2)).toBe(false);
      expect(await c.svc.request(2, { explicit: false })).toMatchObject({ ok: true });
      await c.peerDone(1);
      expect(c.landed).toEqual([1, 3, 2]);
    } finally { c.svc.shutdown(); }
  });
});

describe('coordinator — reserving ordinary changes for the preferred peer', () => {
  const policy = { enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true };
  const busy: PeerStatus = { inFlight: null, slotBusy: true, verifierVersion: '1.0.0', policyHash: POLICY, signerKeyHash: PEER_KEY_HASH };

  it('waits through 94 busy seconds despite a free second peer, then dispatches once to the preferred peer', async () => {
    const c = coordinator({ peerIds: ['peer2', 'peer1'] });
    c.svc.setRoutineMainDispatch(() => policy);
    let occupied = true;
    c.peer.client.status = async (p) => ({ ...busy, slotBusy: p.machineId === 'peer1' && occupied });
    try {
      await c.svc.request(1);
      await c.runTimers();
      c.advance(3_000); // The old two-second offer would have expired.
      await c.svc.tick();
      await c.runTimers();
      expect(c.spawned).toHaveLength(0);
      expect(c.peer.runs()).toHaveLength(0);
      expect(c.svc.snapshot().queue).toMatchObject([{ pr: 1, attempts: 0 }]);
      occupied = false;
      c.advance(91_000);
      await c.svc.tick();
      await c.runTimers();
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ peer: 'peer1', pr: 1, state: 'accepted' }]);
      expect(c.peer.runs().map(r => r.pr)).toEqual([1]);
      expect(c.spawned).toHaveLength(0);
    } finally { c.svc.shutdown(); }
  });

  it('keeps main off a small trial peer and reserves the change for the designated machine', async () => {
    const landing = 'm_' + 'b'.repeat(32);
    const mini = 'm_' + 'a'.repeat(32);
    const trial = smallPeerMemory.parseSmallPeerTrialPolicy({
      version: 1, machineId: mini, collector: smallPeerMemory.SMALL_PEER_COLLECTOR,
      floorBytes: 5500000000, startFloorBytes: 7500000000, reserveBytes: 4294967296,
      recoveryMs: 3000, unitWorkers: 1, integration: 1, e2e: 1,
    })!;
    expect(trial).not.toBeNull();
    const c = coordinator({ peerIds: [mini, landing], mainOnPeers: true,
      watermark: { oldestUnverifiedAt: Date.parse('2026-10-21T12:00:00.000Z') } });
    c.svc.setRoutineMainDispatch(() => ({ ...policy, preferredPeerMachineId: landing }));
    c.svc.setPeerWiring({ smallPeerTrial: () => trial, peerFit: id => ({
      eligible: true, reason: 'fits', score: id === mini ? 0.1 : 0.2, smallPeerHeadroom: id === mini,
    }) });
    let occupied = true;
    c.peer.client.status = async p => p.machineId === mini
      ? { ...busy, slotBusy: false, smallPeerTrial: trial }
      : { ...busy, slotBusy: occupied };
    try {
      c.setForeignHolders([9001]);
      c.svc.noteMainHead(sha('d'));
      await c.svc.request(1);
      await c.runTimers();
      expect(c.peer.runs()).toEqual([]);
      expect(c.svc.mainHealth().pendingMainHead).toBe(sha('d'));
      occupied = false;
      c.advance(94_000);
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ peer: landing, pr: 1, state: 'accepted' }]);
      expect(c.peer.runs().map(r => r.pr)).toEqual([1]);
      expect(c.peer.runs()[0].smallPeerTrial).toBeUndefined();
    } finally { c.svc.shutdown(); }
  });

  it('does not reclaim a cancelled local change when it is requested again one second later', async () => {
    const c = coordinator();
    try {
      await c.svc.request(1);
      const { attemptRef } = c.svc.snapshot().inFlight!;
      c.svc.setRoutineMainDispatch(() => policy);
      c.peer.setStatus(busy);
      expect(c.svc.operatorCancelRun({ pr: 1, attemptRef, by: 'owner', reason: 'transfer to preferred peer' })).toMatchObject({ ok: true });
      await c.finish(0, null);
      c.advance(1_000);
      await c.svc.request(1);
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      expect(c.svc.snapshot().inFlight).toBeNull();
      expect(c.svc.snapshot().queue).toMatchObject([{ pr: 1 }]);
      expect(c.peer.runs()).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it('retains the waiting change across restart and refreshes its base before peer acceptance', async () => {
    const c = coordinator();
    c.svc.setRoutineMainDispatch(() => policy);
    c.peer.setStatus(busy);
    try {
      await c.svc.request(1);
      await c.runTimers();
      expect(c.spawned).toHaveLength(0);
      expect(c.queueFile().entries).toMatchObject([{ pr: 1, baseSha: sha('b') }]);
    } finally { c.svc.shutdown(); }

    const h = harness({ stateDir: c.stateDir });
    const peer = fakePeer();
    h.svc.setRoutineMainDispatch(() => policy);
    h.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }], client: peer.client,
      lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' }, keyLookupFactory: pinnedPeerKeys });
    h.advance(5 * 60_000);
    h.seams.baseHead = async () => sha('e');
    try {
      await h.svc.boot();
      await h.svc.tick();
      await h.runTimers();
      expect(h.spawned).toHaveLength(0);
      expect(peer.runs()).toMatchObject([{ pr: 1, baseSha: sha('e') }]);
    } finally { h.svc.shutdown(); }
  });

  it('rechecks the nomination after an awaited base read before reserving the old peer', async () => {
    const c = coordinator();
    let target = 'peer1';
    c.svc.setRoutineMainDispatch(() => ({ ...policy, preferredPeerMachineId: target }));
    try {
      await c.svc.request(1);
      c.advance(5 * 60_000);
      let reads = 0;
      c.seams.baseHead = async () => {
        reads++;
        target = 'peer2';
        return sha('e');
      };
      await c.runTimers();
      expect(reads).toBe(1);
      expect(c.peer.runs()).toHaveLength(0);
      expect(c.spawned).toHaveLength(0);
      expect(c.svc.snapshot().peers.reserved).toEqual([]);
      expect(c.svc.snapshot().queue).toMatchObject([{ pr: 1, baseSha: sha('e') }]);
      c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer2', url: 'http://peer2:4042' }] });
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ peer: 'peer2', pr: 1, state: 'accepted' }]);
      expect(c.peer.runs()).toMatchObject([{ pr: 1, baseSha: sha('e') }]);
    } finally { c.svc.shutdown(); }
  });

  it('counts only continuous peer loss after a busy period and a planned gap, then notifies once', async () => {
    const c = coordinator();
    c.svc.setRoutineMainDispatch(() => policy);
    const notices: string[] = [];
    c.svc.setOperatorNotifier(async message => { notices.push(message.body); return { sent: true }; });
    const advance = async (ms: number) => {
      c.advance(ms);
      await c.svc.tick();
      await c.runTimers();
    };
    try {
      c.peer.setStatus(busy);
      await c.svc.request(1);
      await c.runTimers();
      // Each tick outlasts the 30-second status cache. The fresh busy observation must win.
      for (let n = 0; n < 10; n++) await advance(31_000);
      expect(notices).toEqual([]);
      expect(c.signals).not.toContain('local-verify:preferred-peer-reservation');
      c.peer.setStatus({ ...busy, slotBusy: false });
      const start = c.now();
      const end = start + 11 * 31_000;
      c.seams.plannedGapAdmission = ({ machine }) => machine === 'peer1' && c.now() < end
        ? { blocked: true, gapId: 'maintenance', phase: 'window', startAt: new Date(start).toISOString(),
            endAt: new Date(end).toISOString(), purpose: 'maintenance' }
        : { blocked: false };
      for (let n = 0; n < 10; n++) await advance(31_000);
      expect(notices).toEqual([]);
      expect(c.signals).not.toContain('local-verify:preferred-peer-reservation');
      c.peer.setStatus(null);
      await advance(31_000);
      await advance(299_999);
      expect(notices).toEqual([]);
      await advance(1);
      await advance(31_000);
      expect(notices).toEqual([expect.stringContaining('peer1')]);
      expect(c.signals.filter(k => k === 'local-verify:preferred-peer-reservation')).toHaveLength(1);
      expect(c.peer.runs()).toHaveLength(0);
      expect(c.spawned).toHaveLength(0);
      expect(c.svc.snapshot().queue).toMatchObject([{ pr: 1 }]);
    } finally { c.svc.shutdown(); }
  });

  it('alerts once after five minutes without the nominated peer, allowing a local start only after explicit undo', async () => {
    const c = coordinator({ peerIds: [] });
    c.svc.setRoutineMainDispatch(() => policy);
    const notices: string[] = [];
    c.svc.setOperatorNotifier(async message => { notices.push(message.body); return { sent: true }; });
    const alerts = () => fs.readFileSync(c.svc.auditPath, 'utf8').split('\n').filter(line => line.includes('"event":"preferred-peer-reservation-stalled"'));
    try {
      await c.svc.request(1);
      await c.runTimers();
      c.advance(299_999);
      await c.svc.tick();
      await c.runTimers();
      expect(alerts()).toHaveLength(0);
      expect(notices).toEqual([]);
      c.advance(1);
      await c.svc.tick();
      await c.runTimers();
      await c.svc.tick();
      await c.runTimers();
      expect(alerts()).toHaveLength(1);
      expect(notices).toEqual([expect.stringContaining('peer1')]);
      expect(c.spawned).toHaveLength(0);
      expect(c.svc.snapshot().queue).toMatchObject([{ pr: 1 }]);
      c.svc.setRoutineMainDispatch(() => ({ enabled: false, preferredPeerMachineId: '', reserveOrdinaryForPreferredPeer: false }));
      await c.svc.tick();
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      expect(c.svc.snapshot().inFlight?.pr).toBe(1);
    } finally { c.svc.shutdown(); }
  });

  it('keeps a peer drain binding while the coordinator starts main', async () => {
    const c = coordinator();
    c.svc.setRoutineMainDispatch(() => policy);
    c.seams.plannedGapAdmission = ({ machine }) => machine === 'peer1'
      ? { blocked: true, gapId: 'maintenance', phase: 'window', startAt: new Date(c.now()).toISOString(),
          endAt: new Date(c.now() + 60_000).toISOString(), purpose: 'maintenance' }
      : { blocked: false };
    try {
      await c.svc.request(1);
      await c.runTimers();
      c.svc.noteMainHead(sha('d'));
      await c.runTimers();
      expect(c.svc.snapshot().inFlight?.kind).toBe('main');
      expect(c.svc.snapshot().queue).toMatchObject([{ pr: 1 }]);
      expect(c.peer.runs()).toHaveLength(0);
    } finally { c.svc.shutdown(); }
  });
});

describe('coordinator — dispatch', () => {
  it('reserves distinct runs on three peers and leaves a fourth configured peer unused', async () => {
    const c = coordinator({ peerIds: ['peer1', 'peer2', 'peer3', 'peer4'] });
    c.views[4] = view({ headRefOid: sha('f') });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.svc.request(2);
    await c.svc.request(3);
    expect(await c.svc.request(4)).toMatchObject({ ok: true });
    await c.runTimers();
    expect(c.spawned).toHaveLength(0);
    expect(c.peer.runs().map((r) => r.pr)).toEqual([1, 2, 3]);
    expect(c.svc.snapshot().peers.reserved).toEqual([
      expect.objectContaining({ pr: 1, peer: 'peer1', state: 'accepted' }),
      expect.objectContaining({ pr: 2, peer: 'peer2', state: 'accepted' }),
      expect.objectContaining({ pr: 3, peer: 'peer3', state: 'accepted' }),
    ]);
  });

  it('hands the next entry to an idle peer after local work starts, with the intent persisted before the send', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.runTimers();
    expect(c.spawned).toHaveLength(1); // PR 1 runs locally
    expect(c.peer.runs()).toHaveLength(0); // nothing else queued yet
    await c.svc.request(2);
    await c.runTimers();
    const sent = c.peer.runs();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ pr: 2, headSha: sha('c'), baseSha: sha('b'), coordinatorMachineId: 'coord', leaseEpoch: 7, verifierVersion: '1.0.0', policyHash: POLICY });
    // Durable intent BEFORE the send: the queue file already carried the marker when run() was called.
    const atSend = c.peer.queueAtSend() as { entries: Array<{ pr: number; remote?: { attemptId: string; state: string } }> };
    expect(atSend.entries.find((e) => e.pr === 2)?.remote).toMatchObject({ attemptId: sent[0].attemptId, state: 'sending' });
    expect(c.svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 2, peer: 'peer1', state: 'accepted' })]);
  });

  it('uses an idle peer while an unrelated suite holds the local slot', async () => {
    const c = coordinator();
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    expect(c.spawned).toHaveLength(0);
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([1]);
    expect(c.svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 1, state: 'accepted' })]);
    expect(c.priorities.at(-1)).toBe(false); // no local work remains after the remote reservation
  });

  it('keeps main for the coordinator while dispatching a PR past a busy local slot', async () => {
    const c = coordinator();
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(sha('d'));
    await c.svc.request(1);
    await c.runTimers();
    expect(c.spawned).toHaveLength(0);
    expect(c.peer.runs().map((r) => r.pr)).toEqual([1]);
    expect(c.svc.snapshot().queue.some((e) => e.kind === 'main')).toBe(true);
    expect(c.priorities.at(-1)).toBe(true); // main still owns Studio's next slot
  });

  it.each(['rejected', 'malformed', 'expired'])('defers a %s peer base read without spending an attempt', async (failure) => {
    const c = coordinator();
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    const firstQueuedAt = c.svc.snapshot().queue[0].firstQueuedAt;
    c.advance(5 * 60_000);
    let reads = 0;
    c.seams.baseHead = async () => {
      reads++;
      if (failure === 'rejected') throw new Error('offline');
      if (failure === 'malformed') return 'invalid';
      c.advance(5 * 60_000);
      return sha('b');
    };
    await c.runTimers();
    expect(reads).toBe(1);
    expect(c.peer.runs()).toEqual([]);
    expect(c.svc.snapshot().queue[0]).toMatchObject({ pr: 1, firstQueuedAt, attempts: 0 });
    expect(c.svc.snapshot().queue[0].remoteAttempts ?? 0).toBe(0);
    expect(c.svc.snapshot().peers.reserved).toEqual([]);
    c.seams.baseHead = async () => sha('e');
    c.advance(60_000);
    await c.svc.tick();
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(1);
    expect(c.peer.runs()[0]).toMatchObject({ pr: 1, baseSha: sha('e') });
  });

  it('releases the Studio claim when base refresh finds the sole queued PR closed', async () => {
    const c = coordinator();
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    expect(c.priorities.at(-1)).toBe(true);
    c.advance(5 * 60_000); // require the dispatcher's pre-send base refresh
    c.setPrOpen(false);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(0);
    expect(c.svc.snapshot().queue).toEqual([]);
    expect(c.priorities.at(-1)).toBe(false);
  });

  it('a reserved entry is never started locally, even when the local slot frees', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([2]);
    await c.finish(0, ok(record({ pr: 1, machineId: 'coord' })));
    await c.runTimers();
    expect(c.spawned).toHaveLength(1); // PR 2 belongs to the peer
  });

  it('peer-busy is backpressure: the attempt does not count and no breaker opens', async () => {
    const c = coordinator();
    c.peer.setRun(() => ({ ok: false, reason: 'peer-busy' }));
    await c.svc.request(1);
    await c.svc.request(2);
    for (let i = 0; i < 5; i++) { c.advance(PEER_LIMITS.statusMs); c.svc.snapshot(); await c.svc.tick(); await c.runTimers(); }
    expect(c.peer.runs().length).toBeGreaterThanOrEqual(3);
    expect(c.signals.filter((s) => s.startsWith('local-verify:peer-breaker'))).toEqual([]);
    expect(c.svc.snapshot().queue.find((e) => e.pr === 2)?.remoteAttempts ?? 0).toBe(0);
  });

  it('other refusals count, and after the per-entry bound the entry is only run locally', async () => {
    const c = coordinator();
    c.peer.setRun(() => ({ ok: false, reason: 'head-moved' }));
    await c.svc.request(1);
    await c.svc.request(2);
    for (let i = 0; i < 4; i++) { c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); await c.runTimers(); }
    expect(c.peer.runs()).toHaveLength(PEER_LIMITS.maxAttemptsPerEntry);
    await c.finish(0, ok(record({ pr: 1, machineId: 'coord' })));
    await c.runTimers();
    expect(c.spawned).toHaveLength(2); // PR 2 now runs here
  });

  it('a version mismatch or a busy peer status means no dispatch', async () => {
    const c = coordinator();
    c.peer.setStatus({ inFlight: null, verifierVersion: '2.0.0', policyHash: POLICY, slotBusy: false });
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(0);
  });

  it('a disabled (fenced) peer takes no work, opens no skew row and never counts toward the breaker', async () => {
    const c = coordinator();
    const inner = c.svc as unknown as { peerHealth: Map<string, { statusAt: number; consecutiveFailures: number; openUntil: number | null }>; dispatchOnce(): Promise<void> };
    c.peer.setStatus({ enabled: false, inFlight: null, verifierVersion: '2.0.0', policyHash: POLICY, slotBusy: true });
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    for (let i = 0; i < PEER_LIMITS.breakerFailures + 1; i++) { inner.peerHealth.forEach((h) => { h.statusAt = 0; }); await inner.dispatchOnce(); }
    expect(c.peer.runs()).toHaveLength(0);
    const h = inner.peerHealth.get('peer1')!;
    expect(h.consecutiveFailures).toBe(0);
    expect(h.openUntil).toBeNull();
    const rows = fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(rows.filter((e) => e.event === 'peer-skipped-skew' || e.event === 'peer-breaker-open')).toHaveLength(0);
  });

  it('a skipped peer leaves one audit row per version change, and one when the skew ends', async () => {
    const c = coordinator();
    const rows = (event: string) => {
      const f = path.join(c.stateDir, 'logs', 'local-verify.jsonl');
      return fs.readFileSync(f, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>).filter((e) => e.event === event);
    };
    const inner = c.svc as unknown as { peerHealth: Map<string, { statusAt: number }>; dispatchOnce(): Promise<void> };
    const pollAgain = async () => { inner.peerHealth.forEach((h) => { h.statusAt = 0; }); await inner.dispatchOnce(); };
    c.peer.setStatus({ inFlight: null, verifierVersion: '2.0.0', policyHash: POLICY, slotBusy: false });
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    await pollAgain();
    expect(rows('peer-skipped-skew')).toHaveLength(1);
    expect(rows('peer-skipped-skew')[0]).toMatchObject({ peerVerifierVersion: '2.0.0', verifierVersion: '1.0.0', policyMatches: true });

    c.peer.setStatus({ inFlight: null, verifierVersion: '3.0.0', policyHash: POLICY, slotBusy: false });
    await pollAgain();
    expect(rows('peer-skipped-skew')).toHaveLength(2);
    expect(rows('peer-skew-cleared')).toHaveLength(0);

    c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false });
    await pollAgain();
    expect(rows('peer-skew-cleared')).toHaveLength(1);
    expect(rows('peer-skipped-skew')).toHaveLength(2);
  });

  it('a peer that was never skewed leaves no skew rows', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    const log = fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8');
    expect(log).not.toContain('peer-skipped-skew');
    expect(log).not.toContain('peer-skew-cleared');
  });

  it('no lease, no dispatch', async () => {
    const c = coordinator({ holds: false });
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(0);
  });

  it('does not dispatch another PR while a pending update waits for the local verifier', async () => {
    const c = coordinator();
    await c.svc.request(1);
    c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.now(), otherBlockers: false }));
    await c.svc.request(2);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(0);
    expect(c.svc.snapshot().queue.find((e) => e.pr === 2)?.remote).toBeUndefined();
    c.svc.setUpdatePendingProvider(() => null);
    await c.svc.tick();
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([2]);
  });

  it('rechecks the update pause after the peer status read', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    const status = c.peer.client.status;
    c.peer.client.status = async (p) => {
      c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.now(), otherBlockers: false }));
      return status(p);
    };
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(0);
  });
});

describe('coordinator — results', () => {
  async function dispatched() {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    const req = c.peer.runs()[0];
    return { c, req };
  }
  const peerRecord = (req: PeerRunRequest, over: Partial<LocalVerifyRecord> = {}) => record({
    pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt: new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString(),
    attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, ...over,
  });

  it('a matching record is imported through the one completion path and the entry leaves the queue', async () => {
    const { c, req } = await dispatched();
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1' });
    expect(c.svc.snapshot().queue.some((e) => e.pr === 2)).toBe(false);
  });

  describe('a finished result and a slow "is this change still open?" read', () => {
    const missed = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean)
      .map((l) => JSON.parse(l) as { event: string; phase?: string })
      .filter((l) => l.event === 'peer-base-timeout' && l.phase === 'completion-open').length;

    /** One pass asks twice: the base check beside the poll (its own 6 s limit) and the read before the import. */
    const ONE_PASS = 2;
    /** The peer has finished; the open read answers `true` only after `ms`. */
    async function finished(ms: number) {
      const { c, req } = await dispatched();
      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
      let reads = 0;
      c.seams.isPrOpen = async () => { reads++; return new Promise<boolean>((resolve) => { setTimeout(() => resolve(true), ms); }); };
      const pass = async (by: number) => { c.advance(by); await vi.advanceTimersByTimeAsync(by); await c.flush(); };
      return { c, req, pass, reads: () => reads, imported: () => c.svc.getRecord(2, sha('c'), 'main') };
    }
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
    afterEach(() => { vi.useRealTimers(); });

    it('takes the result in when the answer comes after 20 seconds', async () => {
      const f = await finished(20_000);
      const polling = f.c.svc.tick();
      await f.c.flush();
      expect(f.reads()).toBe(ONE_PASS);
      await f.pass(19_000);
      expect(f.imported()).toBeNull();
      await f.pass(1_000);
      await polling;
      expect(f.imported()).toMatchObject({ outcome: 'success', machineId: 'peer1' });
      expect(missed(f.c.stateDir)).toBe(0);
      expect(f.reads()).toBe(ONE_PASS);
    });

    it.each(['a newer request for the change', 'another attempt', 'another machine behind the peer'])('does not take the result in when the wait saw %s', async (why) => {
      const f = await finished(20_000);
      const svc = f.c.svc as unknown as { queue: Array<{ pr: number; remote?: RemoteMarker }>; peerPrRevision: WeakMap<RemoteMarker, number>;
        configuredPeers(): Array<{ machineId: string; url: string }> };
      const polling = f.c.svc.tick();
      await f.c.flush();
      expect(f.reads()).toBe(ONE_PASS);
      const entry = svc.queue.find((e) => e.pr === 2)!;
      const marker = entry.remote!;
      if (why.startsWith('a newer')) svc.peerPrRevision.set(marker, (svc.peerPrRevision.get(marker) ?? 0) + 1);
      else if (why === 'another attempt') entry.remote = { ...marker, attemptId: '9'.repeat(32) };
      else {
        const peers = svc.configuredPeers();
        vi.spyOn(svc, 'configuredPeers').mockReturnValue(peers.map((x) => ({ ...x, url: `${x.url}/reassigned` })));
      }
      await f.pass(20_000);
      await polling;
      expect(f.imported()).toBeNull();
      expect(svc.queue.some((e) => e.pr === 2 && !!e.remote)).toBe(true);
    });

    it.each(['stopped', 'restoring'])('a service %s during the wait takes nothing in, and the reservation stays saved', async (why) => {
      const f = await finished(20_000);
      const saved = () => f.c.queueFile().entries.find((e) => e.pr === 2)?.remote as { attemptId?: string } | undefined;
      const polling = f.c.svc.tick();
      await f.c.flush();
      expect(f.reads()).toBe(ONE_PASS);
      if (why === 'stopped') f.c.svc.shutdown();
      else (f.c.svc as unknown as { restoring: Promise<void> | null }).restoring = Promise.resolve();
      await f.pass(20_000);
      await polling;
      expect(f.imported()).toBeNull();
      expect(saved()?.attemptId).toBe(f.req.attemptId);
    });

    it('never applies an answer that comes after the limit, and takes the result in on the following try', async () => {
      const f = await finished(PEER_LIMITS.completionOpenMs + 5_000);
      const polling = f.c.svc.tick();
      await f.c.flush();
      await f.pass(PEER_LIMITS.completionOpenMs);
      await polling;
      expect(missed(f.c.stateDir)).toBe(1);
      await f.pass(5_000); // the late answer arrives, and nothing is waiting for it
      expect(f.imported()).toBeNull();
      f.c.seams.isPrOpen = async () => true;
      await f.c.svc.tick();
      expect(f.imported()).toMatchObject({ outcome: 'success' });
    });

    it('the wait holds one poll only: later ticks finish, and ask nothing twice', async () => {
      const f = await finished(20_000);
      const polling = f.c.svc.tick();
      await f.c.flush();
      await f.c.svc.tick(); // would hang here if the wait held every tick
      expect(f.reads()).toBe(ONE_PASS);
      await f.pass(20_000);
      await polling;
      expect(f.imported()).toMatchObject({ outcome: 'success' });
    });

    it('a second peer\'s finished result is taken in while the first still waits', async () => {
      const c = coordinator({ peerIds: ['peer1', 'peer2'] });
      c.setForeignHolders([9001]);
      await c.svc.request(1);
      await c.svc.request(2);
      await c.runTimers();
      const [slow, fast] = c.peer.runs();
      c.peer.signAs('self');
      const at = c.svc.snapshot().peers.reserved;
      c.peer.setResult((id) => {
        const req = id === slow.attemptId ? slow : fast;
        return { state: 'done', record: peerRecord(req, { machineId: at.find((r) => r.attemptId === id)!.peer }) };
      });
      c.seams.isPrOpen = async (pr) => pr === slow.pr
        ? new Promise<boolean>((resolve) => { setTimeout(() => resolve(true), 20_000); }) : true; // fixed-wait-ok: fake clock, no real wait
      const polling = c.svc.tick();
      await c.flush();
      expect(c.svc.getRecord(fast.pr, fast.headSha, 'main')).toMatchObject({ outcome: 'success' });
      expect(c.svc.getRecord(slow.pr, slow.headSha, 'main')).toBeNull();
      c.advance(20_000);
      await vi.advanceTimersByTimeAsync(20_000);
      await polling;
      expect(c.svc.getRecord(slow.pr, slow.headSha, 'main')).toMatchObject({ outcome: 'success' });
    });

    it('the reads that judge a run still in progress keep their 6 second limit', async () => {
      const f = await finished(20_000);
      const svc = f.c.svc as unknown as { queue: Array<{ pr: number; remote: RemoteMarker }>;
        onePeerRead(m: RemoteMarker, phase: string, read: () => Promise<boolean>, until: number): Promise<boolean | null> };
      const marker = svc.queue.find((e) => e.pr === 2)!.remote;
      let answer: boolean | null | undefined;
      void svc.onePeerRead(marker, 'open', () => f.c.seams.isPrOpen(2) as Promise<boolean>, f.c.now() + 25_000).then((v) => { answer = v; });
      await f.pass(5_999);
      expect(answer).toBeUndefined();
      await f.pass(1);
      expect(answer).toBeNull();
    });
  });

  it('a red PR answer with failure detail writes it to the coordinator\'s audit log; an answer without it writes none', async () => {
    const detail = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean)
      .map((l) => JSON.parse(l) as { event: string; source?: string; pr?: number; peer?: string; failures?: Array<{ file: string; message: string }> })
      .filter((l) => l.event === 'run-detail' && l.source === 'peer-import');
    const { c, req } = await dispatched();
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { outcome: 'failure' }),
      run: { reasons: ['file-failed:tests/unit/x.test.ts'], failures: [{ file: 'tests/unit/x.test.ts', lane: 'unit', failed: 1, message: 'expected 1 to be 2' }] } }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'failure', machineId: 'peer1' });
    expect(detail(c.stateDir)).toMatchObject([{ pr: 2, peer: 'peer1', attemptId: req.attemptId, outcome: 'failure',
      reasons: ['file-failed:tests/unit/x.test.ts'], failures: [{ file: 'tests/unit/x.test.ts', message: 'expected 1 to be 2' }] }]);

    // An older peer sends a red record with no run: imported as before, and no detail line.
    const old = await dispatched();
    old.c.peer.setResult(() => ({ state: 'done', record: peerRecord(old.req, { outcome: 'failure' }) }));
    await old.c.svc.tick();
    expect(old.c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'failure' });
    expect(detail(old.c.stateDir)).toEqual([]);
  });

  describe('signed answers (SEC-113 D1)', () => {
    const entry2 = (c: Awaited<ReturnType<typeof dispatched>>['c']) => c.queueFile().entries.find(e => e.pr === 2) as { remote?: unknown; remoteAttempts?: number } | undefined;

    it('an unsigned answer is refused, counted against the peer, and the PR is not sent to a peer again', async () => {
      const { c, req } = await dispatched();
      c.peer.signAs(null);
      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
      await c.svc.tick();
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      expect(entry2(c)?.remote).toBeUndefined();
      expect(entry2(c)?.remoteAttempts).toBe(PEER_LIMITS.maxAttemptsPerEntry);
      await c.runTimers();
      expect(c.peer.runs().filter((r) => r.pr === 2)).toHaveLength(1);
    });

    it('an answer signed by another machine, or with an outcome edited after signing, is refused and raises one item', async () => {
      const { c, req } = await dispatched();
      c.peer.signAs('m_intruder');
      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
      await c.svc.tick();
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      expect(c.signals.filter((k) => k.startsWith('local-verify:peer-result-unverified'))).toHaveLength(0); // wrong machine is a fault, not a failed check
    });

    it('a tampered answer (flaky list added after the peer signed) opens the breaker at once and raises the unverified item', async () => {
      const { c, req } = await dispatched();
      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
      const inner = c.peer.client.result;
      c.peer.client.result = async (p, id) => {
        const r = await inner(p, id);
        return r && r.state === 'done' ? { ...r, record: { ...r.record, flakyRetried: [{ file: 'tests/unit/x.test.ts', lane: 'unit', firstMessage: 'm' }] } } : r;
      };
      await c.svc.tick();
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      expect(c.signals).toContain('local-verify:peer-result-unverified:peer1');
    });

    it('a request loosened on the way is refused even when the peer signs honestly', async () => {
      const { c, req } = await dispatched();
      c.peer.prime({ ...req, preflightRediscoverable: true });
      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
      await c.svc.tick();
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      expect(c.signals).toContain('local-verify:peer-result-unverified:peer1');
    });

    it('a peer whose signing key is not pinned here is never sent work', async () => {
      const c = coordinator();
      c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: 'f'.repeat(64) });
      await c.svc.request(1);
      await c.svc.request(2);
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(0);
    });

    it('a verifier-version skew across an upgrade is refused without counting against the peer', async () => {
      const { c, req } = await dispatched();
      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { verifierVersion: '2.0.0' }) }));
      await c.svc.tick();
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      const lines = fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { event: string; why?: string });
      expect(lines.some((e) => e.event === 'peer-breaker-open')).toBe(false);
    });
  });

  it('a PR closed during a peer-result fetch is dequeued and its late success is not imported', async () => {
    const { c, req } = await dispatched();
    let release!: (result: PeerResult) => void;
    c.peer.setResult(() => new Promise<PeerResult>((resolve) => { release = resolve; }));
    const polling = c.svc.tick();
    await c.flush();
    c.setPrOpen(false);
    expect(await c.svc.request(2)).toEqual({ ok: false, code: 'pr-closed' });
    // The result is still outstanding. The reservation must survive until the peer proves exit.
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(req.attemptId);
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    release({ state: 'done', record: peerRecord(req) });
    await polling;
    await c.flush();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    expect(c.svc.snapshot().queue.some((e) => e.pr === 2)).toBe(false);
  });

  it('keeps an imported peer record\'s flaky list on the record, but out of flaky history and flaky items (SEC-113 D2.1)', async () => {
    const { c, req } = await dispatched();
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, {
      flakyRetried: [{ file: 'tests/e2e/unstable.test.ts', lane: 'e2e', firstMessage: 'intermittent failure' }],
    }) }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')?.flakyRetried).toHaveLength(1);
    expect(c.signals).not.toContain('local-verify:flaky:tests/e2e/unstable.test.ts');
    expect(Object.keys(c.svc.flakyFiles())).not.toContain('tests/e2e/unstable.test.ts');
  });

  it('a record for another attempt or another base is rejected; the entry stays and the attempt counts', async () => {
    const { c, req } = await dispatched();
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { baseSha: sha('f') }) }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    const e = c.svc.snapshot().queue.find((x) => x.pr === 2)!;
    expect(e.remote).toBeUndefined();
    expect(e.remoteAttempts).toBe(1);
  });

  it('an error record is not recorded; the PR goes back to scheduling', async () => {
    const { c, req } = await dispatched();
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { outcome: 'error', errorStep: 'npm-ci', mergeTree: '', lanes: [] }) }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    expect(c.svc.snapshot().queue.find((x) => x.pr === 2)?.remote).toBeUndefined();
    expect(c.svc.peersInfo().configured[0].consecutiveFailures).toBe(1);
  });

  it('a PR merge conflict spends its peer attempts without degrading a healthy peer', async () => {
    const { c } = await dispatched();
    c.peer.setResult((attemptId) => {
      const req = c.peer.runs().find((r) => r.attemptId === attemptId)!;
      return { state: 'done', record: peerRecord(req, { outcome: 'error', errorStep: 'conflict', mergeTree: '', lanes: [] }) };
    });
    for (let i = 0; i < PEER_LIMITS.maxAttemptsPerEntry; i++) {
      await c.svc.tick();
      await c.runTimers();
    }
    expect(c.peer.runs()).toHaveLength(PEER_LIMITS.maxAttemptsPerEntry);
    expect(c.svc.peersInfo().configured[0]).toMatchObject({ healthy: true, consecutiveFailures: 0 });
    expect(c.signals.filter((s) => s.startsWith('local-verify:peer-breaker'))).toEqual([]);
    expect(c.svc.snapshot().queue.find((x) => x.pr === 2)?.remoteAttempts).toBe(PEER_LIMITS.maxAttemptsPerEntry);
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
  });

  it('a conflict does not erase an earlier peer execution failure', async () => {
    const { c, req } = await dispatched();
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { outcome: 'error', errorStep: 'npm-ci', mergeTree: '', lanes: [] }) }));
    await c.svc.tick();
    expect(c.svc.peersInfo().configured[0].consecutiveFailures).toBe(1);
    await c.runTimers();
    const retry = c.peer.runs()[1];
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(retry, { outcome: 'error', errorStep: 'conflict', mergeTree: '', lanes: [] }) }));
    await c.svc.tick();
    expect(c.svc.peersInfo().configured[0]).toMatchObject({ healthy: true, consecutiveFailures: 1 });
  });

  it.each([false, true])('keeps a peer preflight cleanup retry local and bypasses preflight (reservation %s)', async (reserveOrdinaryForPreferredPeer) => {
    const { c, req } = await dispatched();
    if (reserveOrdinaryForPreferredPeer) c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer }));
    c.svc.setPreflightMode(() => 'enforce');
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, {
      outcome: 'error', errorStep: 'preflight-dirty-tree', lanes: [],
    }) }));
    await c.svc.tick();
    expect(c.svc.snapshot().queue.find((x) => x.pr === 2)?.remote).toBeUndefined();
    const saved = c.queueFile() as { entries: Array<{ pr: number; preflightBypassRetry?: boolean }> };
    expect(saved.entries.find((e) => e.pr === 2)?.preflightBypassRetry).toBe(true);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(1);
    await c.finish(0, ok(record({ machineId: 'coord' })));
    expect(c.spawned).toHaveLength(2);
    const input = JSON.parse(fs.readFileSync(c.spawned[1].inputPath, 'utf8')) as { preflightMode: string };
    expect(input.preflightMode).toBe('off');
  });

  it('a rule-tests error retries without rule tests but keeps the focused preflight (flags are separate)', async () => {
    const { c, req } = await dispatched();
    c.svc.setPreflightMode(() => 'enforce');
    c.svc.setRuleTestsFirst(() => 'observe');
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, {
      outcome: 'error', errorStep: 'rule-tests-cleanup', lanes: [],
    }) }));
    await c.svc.tick();
    const saved = c.queueFile() as { entries: Array<{ pr: number; preflightBypassRetry?: boolean; ruleTestsBypassRetry?: boolean }> };
    const row = saved.entries.find((e) => e.pr === 2);
    expect(row?.ruleTestsBypassRetry).toBe(true);
    expect(row?.preflightBypassRetry).toBeUndefined();
    await c.runTimers();
    await c.finish(0, ok(record({ machineId: 'coord' })));
    const input = JSON.parse(fs.readFileSync(c.spawned[c.spawned.length - 1].inputPath, 'utf8')) as { preflightMode: string; ruleTestsFirst?: string };
    expect(input.preflightMode).toBe('enforce');
    expect(input.ruleTestsFirst).toBeUndefined();
  });

  it('a preflight error retries without the preflight but keeps rule tests (flags are separate)', async () => {
    const { c, req } = await dispatched();
    c.svc.setPreflightMode(() => 'enforce');
    c.svc.setRuleTestsFirst(() => 'observe');
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, {
      outcome: 'error', errorStep: 'preflight-dirty-tree', lanes: [],
    }) }));
    await c.svc.tick();
    const saved = c.queueFile() as { entries: Array<{ pr: number; preflightBypassRetry?: boolean; ruleTestsBypassRetry?: boolean }> };
    const row = saved.entries.find((e) => e.pr === 2);
    expect(row?.preflightBypassRetry).toBe(true);
    expect(row?.ruleTestsBypassRetry).toBeUndefined();
    await c.runTimers();
    await c.finish(0, ok(record({ machineId: 'coord' })));
    const input = JSON.parse(fs.readFileSync(c.spawned[c.spawned.length - 1].inputPath, 'utf8')) as { preflightMode: string; ruleTestsFirst?: string };
    expect(input.preflightMode).toBe('off');
    expect(input.ruleTestsFirst).toBe('observe');
  });

  it('`unknown` past the grace reclaims (and cancels) the attempt; within the grace it waits', async () => {
    const { c } = await dispatched();
    c.peer.setResult(() => ({ state: 'unknown' }));
    await c.svc.tick();
    expect(c.svc.snapshot().queue.find((x) => x.pr === 2)?.remote).toBeTruthy();
    c.advance(PEER_LIMITS.unknownGraceMs + PEER_LIMITS.pollMs);
    await c.svc.tick();
    expect(c.svc.snapshot().queue.find((x) => x.pr === 2)?.remote).toBeUndefined();
    expect(c.peer.calls.some((x) => x.kind === 'cancel')).toBe(true);
  });

  it('asks a running peer again on the next round, and after a failed or unknown answer only after a minute', async () => {
    const { c, req } = await dispatched();
    const asked = () => c.peer.calls.filter((x) => x.kind === 'result').length;
    const round = async (ms: number) => { c.advance(ms); const before = asked(); await c.svc.tick(); return asked() - before; };
    c.peer.setResult(() => ({ state: 'running' }));
    expect(await round(0)).toBe(1);
    expect(await round(PEER_LIMITS.runningPollMs - 1)).toBe(0);
    expect(await round(30_000)).toBe(1); // the service's own round is 30 s

    for (const miss of [() => ({ state: 'unknown' as const }), () => null]) { // `unknown` first: it ends an attempt after 2 min
      c.peer.setResult(miss);
      expect(await round(30_000)).toBe(1); // the answer before this one was `running`
      c.peer.setResult(() => ({ state: 'running' }));
      expect(await round(30_000)).toBe(0); // the last one failed: a full minute, so failures never add up faster
      expect(await round(30_000)).toBe(1);
    }

    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    expect(await round(30_000)).toBe(1);
    expect(c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ machineId: 'peer1' });
  });

  it('a slow answer is waited for: no second question goes out beside it', async () => {
    const { c } = await dispatched();
    const asked = () => c.peer.calls.filter((x) => x.kind === 'result').length;
    c.peer.setResult(() => ({ state: 'running' }));
    await c.svc.tick();
    let answer!: (r: PeerResult) => void;
    c.peer.setResult(() => new Promise<PeerResult>((resolve) => { answer = resolve; }));
    c.advance(30_000);
    void c.svc.tick();
    await c.flush();
    const open = asked();
    for (let i = 0; i < 3; i++) { c.advance(30_000); void c.svc.tick(); await c.flush(); }
    expect(asked()).toBe(open);
    answer({ state: 'running' });
    await c.flush();
  });

  describe('between two rounds (fetchRunningResults, every 5 s)', () => {
    const counting = async () => {
      const { c, req } = await dispatched();
      let github = 0;
      c.seams.isPrOpen = async () => { github++; return true; };
      c.seams.baseHead = async () => { github++; return sha('b'); };
      const asked = () => c.peer.calls.filter((x) => x.kind === 'result').length;
      const between = async (ms = 5_000) => { c.advance(ms); const before = asked(); await c.svc.fetchRunningResults(); return asked() - before; };
      return { c, req, asked, between, github: () => github };
    };

    it('asks a running peer every 5 s without a GitHub read, and takes a finished result at once', async () => {
      const { c, req, between, github } = await counting();
      c.peer.setResult(() => ({ state: 'running' }));
      expect(await between()).toBe(0); // the first question belongs to the round
      await c.svc.tick();
      await c.flush();
      const before = github();
      for (let i = 0; i < 4; i++) expect(await between()).toBe(1);
      expect(await between(1_000)).toBe(0);
      expect(github()).toBe(before);

      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
      expect(await between()).toBe(1);
      expect(c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1' });
      expect(c.svc.snapshot().queue.some((e) => e.pr === 2)).toBe(false);
      expect(await between()).toBe(0);
    });

    it('starts the next change after a red result too, without waiting for the round', async () => {
      const { c, req, between } = await counting();
      await c.svc.request(3);
      await c.runTimers();
      c.peer.setResult(() => ({ state: 'running' }));
      await c.svc.tick();
      await c.runTimers();
      expect(c.peer.runs().map((r) => r.pr)).toEqual([2]); // nothing scheduled before the red result starts it
      c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { outcome: 'failure', failedFiles: ['tests/unit/a.test.ts'] }) }));
      expect(await between()).toBe(1);
      await c.runTimers(); // the start itself is scheduled; no round runs here
      expect(c.peer.runs().map((r) => r.pr)).toEqual([2, 3]);
    });

    it('waits the full minute after an explicit unknown inside grace', async () => {
      const { c, between } = await counting();
      c.peer.setResult(() => ({ state: 'running' }));
      await c.svc.tick();
      c.peer.setResult(() => ({ state: 'unknown' }));
      expect(await between()).toBe(1);
      for (let i = 0; i < 11; i++) expect(await between()).toBe(0);
    });

    it('takes a finished result five seconds after silence or a wrong slot following a running reply', async () => {
      for (const miss of [() => ({ state: 'running' as const, slotId: 1 as const }), () => null]) {
        const { c, req, between } = await counting();
        c.peer.setResult(() => ({ state: 'running' }));
        await c.svc.tick();
        c.advance(PEER_LIMITS.unknownGraceMs);
        c.peer.setResult(miss);
        expect(await between()).toBe(1);
        c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
        expect(await between(1_000)).toBe(0);
        expect(await between(4_000)).toBe(1);
        expect(c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1' });
        expect(await between()).toBe(0);
      }
    });

    it('skips the extra read when an operator holds a running change before or after the miss', async () => {
      for (const beforeMiss of [true, false]) {
        const { c, between } = await counting();
        c.svc.setQueueControlsEnabled(() => true);
        c.peer.setResult(() => ({ state: 'running' }));
        await c.svc.tick();
        const hold = async () => {
          expect(await c.svc.operatorHold({ pr: 2, by: 'test-operator', reason: 'wait for review' }))
            .toMatchObject({ ok: true, held: true, running: true });
        };
        if (beforeMiss) await hold();
        c.peer.setResult(() => null);
        expect(await between()).toBe(1);
        if (!beforeMiss) await hold();
        expect(await between()).toBe(0);
      }
    });

    it('logs both misses but counts only the first and keeps the minute anchored there', async () => {
      const { c, req, between, asked } = await counting();
      const state = c.svc as unknown as {
        remoteMisses: Map<string, number>;
        remoteSilence: Map<string, { since: number; lastAt: number }>;
        peerHealth: Map<string, { consecutiveFailures: number }>;
      };
      c.peer.setResult(() => ({ state: 'running' }));
      await c.svc.tick();
      c.peer.setResult(() => null);
      expect(await between()).toBe(1);
      const first = c.now();
      const failures = state.peerHealth.get('peer1')!.consecutiveFailures;
      c.peer.setResult(() => { c.advance(25); return { state: 'unknown' }; });
      expect(await between()).toBe(1);
      expect(state.remoteMisses.get(req.attemptId)).toBe(1);
      expect(state.remoteSilence.get(req.attemptId)).toEqual({ since: first, lastAt: first });
      expect(state.peerHealth.get('peer1')!.consecutiveFailures).toBe(failures);
      const log = fs.readFileSync(c.svc.auditPath, 'utf-8');
      const misses = log.trim().split('\n').map(line => JSON.parse(line) as Record<string, unknown>)
        .filter(row => row.event === 'peer-result-miss');
      expect(misses).toMatchObject([
        { attemptId: req.attemptId, kind: 'unreachable', waitedMs: 0, extra: false },
        { attemptId: req.attemptId, kind: 'unknown', waitedMs: 25, extra: true },
      ]);
      expect(JSON.stringify(misses)).not.toContain('peer1');
      expect(await between()).toBe(0);
      const before = asked();
      c.advance(first + PEER_LIMITS.pollMs - c.now() - 1);
      await c.svc.tick();
      expect(asked()).toBe(before);
      c.advance(1);
      await c.svc.tick();
      expect(asked()).toBe(before + 1);
    });

    it('does not probe an attempt without a running answer, a stack, an open breaker or an expired run', async () => {
      for (const mode of ['waiting', 'stack', 'breaker', 'expired']) {
        const { c, between } = await counting();
        c.peer.setResult(() => mode === 'waiting' ? null : { state: 'running' });
        await c.svc.tick();
        if (mode === 'waiting') {
          expect(await between()).toBe(0);
          continue;
        }
        if (mode === 'expired') c.advance(PEER_LIMITS.maxRunMs - 7_000);
        c.peer.setResult(() => null);
        expect(await between()).toBe(1);
        const state = c.svc as unknown as {
          queue: Array<{ pr: number; stack?: unknown }>;
          peerHealth: Map<string, { openUntil: number | null }>;
        };
        if (mode === 'stack') state.queue.find(e => e.pr === 2)!.stack = {};
        if (mode === 'breaker') state.peerHealth.get('peer1')!.openUntil = c.now() + 60_000;
        expect(await between()).toBe(0);
      }
    });

    it('single misses here never open the breaker, but a peer that stays away is still noticed by the round', async () => {
      const { c, between } = await counting();
      const opened = () => fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').includes('peer-breaker-open');
      const running = () => ({ state: 'running' as const });
      for (let i = 0; i <= PEER_LIMITS.breakerFailures; i++) {
        c.peer.setResult(running);
        c.advance(PEER_LIMITS.pollMs);
        await c.svc.tick();
        c.peer.setResult(() => null);
        expect(await between()).toBe(1);
      }
      expect(opened()).toBe(false);
      for (let i = 0; i < PEER_LIMITS.breakerFailures; i++) {
        c.advance(PEER_LIMITS.pollMs);
        const before = c.peer.calls.length;
        await c.svc.fetchRunningResults(); // after a miss the question is the round's
        expect(c.peer.calls.length).toBe(before);
        await c.svc.tick();
      }
      expect(opened()).toBe(true);
    });

    it('sends no second question beside an open one, and an open one does not stop the round', async () => {
      const { c, asked, github } = await counting();
      c.peer.setResult(() => ({ state: 'running' }));
      await c.svc.tick();
      let answer!: (r: PeerResult) => void;
      c.peer.setResult(() => new Promise<PeerResult>((resolve) => { answer = resolve; }));
      c.advance(5_000);
      void c.svc.fetchRunningResults();
      await c.flush();
      const open = asked();
      c.advance(5_000);
      void c.svc.fetchRunningResults();
      c.advance(25_000);
      await c.svc.tick(); // ends, although the question is still open
      expect(asked()).toBe(open);
      const before = github();
      answer({ state: 'running' }); // the round's own look at GitHub follows the answer
      await c.flush();
      expect(github()).toBeGreaterThan(before);
    });

    it('the server starts the 5 s timer beside the round and stops it with the server', () => {
      const src = fs.readFileSync(path.resolve(__dirname, '../../../src/commands/server.ts'), 'utf-8');
      expect(src).toMatch(/localVerifyResultTimer = setInterval\([^\n]*svc\.fetchRunningResults\(\)[^\n]*, 5_000\);/);
      expect(src).toContain('clearInterval(localVerifyResultTimer)');
      expect(PEER_LIMITS.runningPollMs).toBeLessThan(5_000);
    });
  });

  it('past the run bound a running peer is asked once a minute again', async () => {
    const { c } = await dispatched();
    const s = c.svc as unknown as { resultPollMs(m: unknown, now: number): number };
    c.peer.setResult(() => ({ state: 'running' }));
    await c.svc.tick();
    const m = (c.svc as unknown as { queue: Array<{ pr: number; remote?: { sentAt: number } }> }).queue.find((e) => e.pr === 2)!.remote!;
    expect(s.resultPollMs(m, m.sentAt + PEER_LIMITS.maxRunMs)).toBe(PEER_LIMITS.runningPollMs);
    expect(s.resultPollMs(m, m.sentAt + PEER_LIMITS.maxRunMs + 1)).toBe(PEER_LIMITS.pollMs);
  });

  it('a reserved row shows the peer\'s last answer (state, files finished, lanes running) and loses it when the attempt ends', async () => {
    const { c } = await dispatched();
    const row = () => c.svc.snapshot().peers.reserved.find((r) => r.pr === 2);
    const answers = () => (c.svc as unknown as { remoteLastAnswer: Map<string, unknown> }).remoteLastAnswer;
    const finishedAt = c.now() - 5_000;
    c.peer.setResult(() => ({ state: 'running', progress: { finishedFiles: 12, lastFinishedAt: finishedAt, slowdown: 1, running: [
      { file: 'tests/unit/a.test.ts', seconds: 4, lane: 'unit', recordedMs: null },
      { file: 'tests/unit/b.test.ts', seconds: 2, lane: 'unit', recordedMs: 900 },
      { file: 'tests/integration/c.test.ts', seconds: 9, lane: 'integration', recordedMs: null },
    ] } }));
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    expect(row()).toMatchObject({ state: 'accepted', peerState: 'running', finishedFiles: 12,
      lastAnswerAt: new Date(c.now()).toISOString(), lastFinishedAt: new Date(finishedAt).toISOString(), runningLanes: ['unit', 'integration'] });

    // A bare running answer (progress off on the peer) still says when the peer last answered.
    c.peer.setResult(() => ({ state: 'running' }));
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    expect(row()).toMatchObject({ peerState: 'running', finishedFiles: null, lastFinishedAt: null, runningLanes: [], lastAnswerAt: new Date(c.now()).toISOString() });

    // The attempt ends: the row goes, and so does its kept answer.
    c.peer.setResult(() => ({ state: 'unknown' }));
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    c.advance(PEER_LIMITS.unknownGraceMs + PEER_LIMITS.pollMs);
    await c.svc.tick();
    expect(row()).toBeUndefined();
    expect(answers().size).toBe(0);
  });

  it('a lease epoch change abandons the attempt and imports nothing', async () => {
    const { c, req } = await dispatched();
    c.setEpoch(8);
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    expect(c.svc.snapshot().queue.find((x) => x.pr === 2)?.remote).toBeUndefined();
  });

  it('a run past the run bound is abandoned', async () => {
    const { c } = await dispatched();
    c.advance(PEER_LIMITS.maxRunMs + 1);
    await c.svc.tick();
    expect(c.svc.snapshot().queue.find((x) => x.pr === 2)?.remote).toBeUndefined();
  });

  it('a new head for a reserved PR abandons the attempt and keeps the place', async () => {
    const { c } = await dispatched();
    c.views[2] = view({ headRefOid: sha('9') });
    await c.svc.request(2);
    const e = c.svc.snapshot().queue.find((x) => x.pr === 2)!;
    expect(e.headSha).toBe(sha('9'));
    expect(e.remote).toBeUndefined();
  });

  it('a restart keeps the reservation and resumes polling the same attempt', async () => {
    const { c, req } = await dispatched();
    c.svc.shutdown();
    const saved = c.queueFile().entries.find((e) => e.pr === 2) as { remote?: { attemptId: string } };
    expect(saved.remote?.attemptId).toBe(req.attemptId);
    const h2 = harness({ stateDir: c.stateDir });
    const peer2 = fakePeer();
    peer2.prime(req);
    peer2.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    h2.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }], client: peer2.client, lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' }, keyLookupFactory: pinnedPeerKeys });
    await h2.svc.boot();
    await h2.svc.tick();
    expect(h2.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ machineId: 'peer1' });
  });
});

// ── peer side ──────────────────────────────────────────────────────────

describe('coordinator — heartbeat for a planned restart', () => {
  async function dispatched() {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    const req = c.peer.runs()[0];
    const file = path.join(c.stateDir, 'state', 'local-verify', 'peer-hold.json');
    const read = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) as { v: number; writtenAt: number; leaseEpoch: number; attempts: Array<{ attemptId: string; pr: number; sentAt: number; lastPollOkAt: number }> } : null);
    const audits = () => fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { event: string; reason?: string; attemptId?: string });
    const requestRestart = (over: Record<string, unknown> = {}) => fs.writeFileSync(path.join(c.stateDir, 'state', 'restart-requested.json'), JSON.stringify({
      plannedRestart: true, requestedBy: 'update', requestedAt: new Date(c.seams.now!()).toISOString(), expiresAt: new Date(c.seams.now!() + 3_600_000).toISOString(), ...over,
    }));
    return { c, req, file, read, audits, requestRestart };
  }
  const done = (req: PeerRunRequest) => ({ state: 'done', record: record({
    pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt: new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString(),
    attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
  }) }) as PeerResult;

  it('publishes an attempt the moment it is accepted, before any tick', async () => {
    const { req, read } = await dispatched();
    expect(read()).toMatchObject({ attempts: [{ attemptId: req.attemptId }] });
  });

  it('clears the heartbeat in the same poll that imports the record', async () => {
    const { c, req, read } = await dispatched();
    c.peer.setResult(() => done(req));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ machineId: 'peer1' });
    expect(read()).toBeNull();
  });

  it('lists an accepted reservation before its first poll, with no restart pending', async () => {
    const { c, req, read } = await dispatched();
    c.peer.setResult(() => new Promise<PeerResult>(() => {})); // nothing has been polled yet and nothing will answer
    void c.svc.tick();
    expect(read()).toMatchObject({ v: 1, leaseEpoch: 7, attempts: [{ attemptId: req.attemptId, pr: req.pr }] });
    expect(c.peer.calls.filter((x) => x.kind === 'result')).toHaveLength(1);
  });

  it('a hanging poll does not delay the heartbeat on the next tick', async () => {
    const { c, file, read } = await dispatched();
    c.peer.setResult(() => new Promise<PeerResult>(() => {}));
    void c.svc.tick();
    await c.flush();
    SafeFsExecutor.safeRmSync(file, { force: true, operation: 'peerVerifier.test' });
    void c.svc.tick();
    expect(read()).not.toBeNull();
  });

  it('drops an attempt on an epoch change or a lost lease', async () => {
    for (const change of ['epoch', 'lease'] as const) {
      const { c, read } = await dispatched();
      await c.svc.tick();
      expect(read()).not.toBeNull();
      if (change === 'epoch') c.setEpoch(8); else c.setHolds(false);
      await c.svc.tick();
      expect(read()).toBeNull();
    }
  });

  it('excludes a marker still in sending, and a peer with no successful poll in two minutes', async () => {
    const { c, read } = await dispatched();
    c.peer.setResult(() => ({ state: 'running' }));
    await c.svc.tick();
    expect(read()).not.toBeNull();
    c.peer.setResult(() => null); // from here the peer answers nothing
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    c.advance(1);
    await c.svc.tick();
    expect(read()).toBeNull();

    const s = coordinator();
    s.peer.setRun(() => null); // sent, never answered: the marker stays sending
    await s.svc.request(1);
    await s.svc.request(2);
    await s.runTimers();
    await s.svc.tick();
    expect(fs.existsSync(path.join(s.stateDir, 'state', 'local-verify', 'peer-hold.json'))).toBe(false);
  });

  it('an unknown answer does not count as contact', async () => {
    const { c, read } = await dispatched();
    c.peer.setResult(() => ({ state: 'unknown' }));
    await c.svc.tick();
    const seeded = read()!.attempts[0].lastPollOkAt;
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    await c.flush();
    c.advance(1);
    await c.svc.tick();
    expect(read()!.attempts[0].lastPollOkAt).toBe(seeded);
  });

  it('import removes the attempt and the file goes away on the next tick', async () => {
    const { c, req, read } = await dispatched();
    await c.svc.tick();
    expect(read()).not.toBeNull();
    c.peer.setResult(() => done(req));
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ machineId: 'peer1' });
    expect(read()).toBeNull();
  });

  it('holds off a new dispatch while a planned restart waits on the attempt', async () => {
    const { c, requestRestart } = await dispatched();
    await c.svc.request(3);
    requestRestart();
    const before = c.peer.runs().length;
    c.peer.setResult(() => ({ state: 'running' }));
    await c.svc.tick();
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(before);
  });

  it('a stop of the server names each accepted peer attempt not yet imported in restart-interrupted-runs, and none once imported', async () => {
    const rows = (audits: () => unknown[]) => (audits() as Array<Record<string, unknown>>).filter((e) => e.event === 'restart-interrupted-runs');
    const a = await dispatched();
    a.c.advance(11 * 60_000);
    a.c.svc.shutdown();
    expect(rows(a.audits)).toHaveLength(1);
    expect(rows(a.audits)[0]).toMatchObject({
      planned: null, bypassHolds: null,
      localRuns: [expect.objectContaining({ pr: 1, ranMs: 11 * 60_000, finishedResult: 'none' })],
      peerAttempts: [{ pr: 2, attemptId: a.req.attemptId, sentAgoMs: 11 * 60_000 }],
      peerAttemptsTotal: 1,
    });
    // Imported before the stop: the attempt is no longer something a restart can cost.
    const b = await dispatched();
    b.c.peer.setResult(() => done(b.req));
    b.c.advance(PEER_LIMITS.pollMs + 1);
    await b.c.svc.tick();
    b.c.svc.shutdown();
    expect(rows(b.audits)[0]).toMatchObject({ peerAttempts: [], peerAttemptsTotal: 0 });
  });

  it('audits the hold once per attempt per request, then why it ended', async () => {
    const { c, req, audits, requestRestart } = await dispatched();
    requestRestart();
    await c.svc.tick();
    await c.svc.tick();
    expect(audits().filter((e) => e.event === 'restart-held-for-peer' && e.attemptId === req.attemptId)).toHaveLength(1);
    c.peer.setResult(() => done(req));
    c.advance(PEER_LIMITS.pollMs + 1);
    await c.svc.tick();
    expect(audits().filter((e) => e.event === 'restart-peer-hold-ended').map((e) => e.reason)).toEqual(['imported']);
  });

  describe('the update restart, which never writes its request while a hold is named', () => {
    const deferred = (c: { svc: { setUpdatePendingProvider(fn: () => { pending: boolean; pendingSinceMs: number | null; otherBlockers: boolean; restartHeldForPeer?: boolean }): void } }, heldForPeer: boolean) => {
      let since = 1_000;
      c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: since++, otherBlockers: false, ...(heldForPeer ? { restartHeldForPeer: true } : {}) }));
    };

    // PR 1 runs locally in this harness and keeps its own hold; these are about the peer's.
    const peerHolds = (c: { svc: LocalVerifyService }, maxDeferralMs = 4 * 3_600_000) => c.svc.restartHolds(maxDeferralMs).filter((h) => h.name.startsWith('local-verify:peer-'));

    it('names an accepted attempt as a restart hold, bounded by the attempt and the ceiling', async () => {
      const { c, req } = await dispatched();
      const sentAt = c.seams.now!();
      // CMT-2085 D1: each attempt holds to its own run bound + 5 min import grace + one poll (66 min unscaled).
      expect(peerHolds(c, 4 * 3_600_000)).toEqual([expect.objectContaining({ name: `local-verify:peer-pr-${req.pr}`, until: peerAttemptHoldUntil(sentAt) })]);
      expect(peerHolds(c, 60_000)[0].until).toBe(sentAt + 60_000);
    });

    it('stops naming it when the peer goes quiet, the lease moves or the attempt ends', async () => {
      const quiet = await dispatched();
      quiet.c.peer.setResult(() => null);
      quiet.c.advance(2 * PEER_LIMITS.pollMs + 1);
      expect(peerHolds(quiet.c)).toEqual([]);

      const moved = await dispatched();
      moved.c.setEpoch(8);
      expect(peerHolds(moved.c)).toEqual([]);

      const ended = await dispatched();
      ended.c.peer.setResult(() => done(ended.req));
      await ended.c.svc.tick();
      expect(peerHolds(ended.c)).toEqual([]);
    });

    it('rechecks the deferred restart as soon as the attempt is imported or abandoned', async () => {
      const imported = await dispatched();
      let calls = 0;
      imported.c.svc.setRunEndedListener(() => { calls++; });
      imported.c.peer.setResult(() => done(imported.req));
      await imported.c.svc.tick();
      expect(calls).toBeGreaterThan(0);

      const abandoned = await dispatched();
      let abandonedCalls = 0;
      abandoned.c.svc.setRunEndedListener(() => { abandonedCalls++; });
      abandoned.c.setEpoch(8);
      await abandoned.c.svc.tick();
      expect(abandonedCalls).toBeGreaterThan(0);
    });

    it('audits the hold once across retries while the restart is deferred, then why it ended', async () => {
      const { c, req, audits } = await dispatched();
      deferred(c, true);
      await c.svc.tick();
      await c.svc.tick();
      expect(audits().filter((e) => e.event === 'restart-held-for-peer' && e.attemptId === req.attemptId)).toHaveLength(1);
      c.peer.setResult(() => done(req));
      c.advance(PEER_LIMITS.pollMs + 1);
      await c.svc.tick();
      expect(audits().filter((e) => e.event === 'restart-peer-hold-ended').map((e) => e.reason)).toEqual(['imported']);
    });

    it('rechecks when a peer goes quiet, not only when its attempt ends', async () => {
      const { c } = await dispatched();
      let calls = 0;
      c.svc.setRunEndedListener(() => { calls++; });
      c.peer.setResult(() => null);
      c.advance(2 * PEER_LIMITS.pollMs + 1);
      await c.svc.tick();
      expect(calls).toBeGreaterThan(0);
    });

    it('audits nothing while an update is deferred for something other than a peer attempt', async () => {
      const { c, audits } = await dispatched();
      deferred(c, false);
      await c.svc.tick();
      expect(audits().filter((e) => e.event === 'restart-held-for-peer')).toEqual([]);
    });

    it('through the real AutoUpdater: no restart request is written while the attempt runs, and one is once it is imported', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {});
      const c = coordinator();
      c.advance(Date.now() - c.seams.now!()); // the AutoUpdater reads the real clock: dispatch on it, so the attempt's bound is live
      await c.svc.request(1);
      await c.svc.request(2);
      await c.runTimers();
      const req = c.peer.runs()[0];
      const audits = () => fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { event: string; attemptId?: string });
      c.peer.setResult(() => ({ state: 'running' }));
      await c.svc.tick();
      await c.finish(0, ok(record()));
      await c.svc.tick();
      const checker = { getInstalledVersion: vi.fn().mockReturnValue('0.9.8'), check: vi.fn(), applyUpdate: vi.fn(), getLastCheck: vi.fn().mockReturnValue(null) } as unknown as UpdateChecker;
      const state = { get: vi.fn().mockReturnValue(997), set: vi.fn() } as unknown as StateManager;
      const u = new AutoUpdater(checker, state, c.stateDir, { preRestartDelaySecs: 0 });
      const flag = path.join(c.stateDir, 'state', 'restart-requested.json');
      try {
        u.setSessionDeps({ listRunningSessions: () => [] });
        registerLocalVerifyRestartHold(u, c.svc);
        const gated = () => (u as unknown as { gatedRestart(v: string, b?: boolean): Promise<void> }).gatedRestart('0.9.9', false);
        await gated();
        expect(fs.existsSync(flag)).toBe(false);
        expect(u.getStatus().restartDeferral).toMatchObject({ active: true, currentBlockers: [`local-verify:peer-pr-${req.pr}`] });
        await c.svc.tick();
        expect(audits().filter((e) => e.event === 'restart-held-for-peer' && e.attemptId === req.attemptId)).toHaveLength(1);
        c.peer.setResult(() => done(req));
        c.advance(PEER_LIMITS.pollMs + 1);
        await c.svc.tick();
        expect(c.svc.restartHolds(4 * 3_600_000)).toEqual([]);
        // No manual retry: the import's recheck alone brings the restart forward.
        for (let i = 0; i < 80 && !fs.existsSync(flag); i++) await new Promise((r) => setTimeout(r, 100));
        expect(fs.existsSync(flag)).toBe(true);
      } finally {
        u.stop();
        vi.restoreAllMocks();
      }
    });

    it('an update waiting only on the peer hold counts as this verifier\'s own hold', () => {
      const status = { config: { autoApply: true }, restartDeferral: { active: true, firstDeferredAt: '2026-10-21T12:00:00.000Z', currentBlockers: ['local-verify:peer-pr-2'] } };
      expect(updatePendingFromAutoUpdater(status, ['hold:local-verify:peer-pr-2'])).toMatchObject({ pending: true, otherBlockers: false, restartHeldForPeer: true });
      const forSessions = { ...status, restartDeferral: { ...status.restartDeferral, currentBlockers: ['echo-topic-1'] } };
      expect(updatePendingFromAutoUpdater(forSessions, ['echo-topic-1'])).not.toHaveProperty('restartHeldForPeer');
      expect(updatePendingFromAutoUpdater({ config: { autoApply: true } }, [])).not.toHaveProperty('restartHeldForPeer');
    });
  });

  it('records the other ways a hold ends: abandoned, bypass and the bound', async () => {
    const a = await dispatched();
    a.requestRestart();
    await a.c.svc.tick();
    a.c.setEpoch(8);
    await a.c.svc.tick();
    expect(a.audits().filter((e) => e.event === 'restart-peer-hold-ended').map((e) => e.reason)).toEqual(['abandoned']);

    const b = await dispatched();
    b.requestRestart();
    await b.c.svc.tick();
    b.c.advance(1_000); // the bypass writer stamps a new requestedAt
    b.requestRestart({ bypassHolds: true });
    await b.c.svc.tick();
    expect(b.audits().filter((e) => e.event === 'restart-peer-hold-ended').map((e) => e.reason)).toEqual(['bypass']);

    const d = await dispatched();
    d.requestRestart();
    await d.c.svc.tick();
    d.c.advance(peerAttemptHoldUntil(0) + 1); // CMT-2085 D1: the per-attempt hold end (66 min unscaled)
    await d.c.svc.tick();
    expect(d.audits().filter((e) => e.event === 'restart-peer-hold-ended').map((e) => e.reason)).toEqual(['bound-reached']);

    const f = await dispatched(); // the guard released at the bound and the request was consumed before this tick
    f.requestRestart();
    await f.c.svc.tick();
    f.c.advance(peerAttemptHoldUntil(0) + 1); // CMT-2085 D1: the per-attempt hold end
    SafeFsExecutor.safeRmSync(path.join(f.c.stateDir, 'state', 'restart-requested.json'), { force: true, operation: 'peerVerifier.test' });
    await f.c.svc.tick();
    expect(f.audits().filter((e) => e.event === 'restart-peer-hold-ended').map((e) => e.reason)).toEqual(['bound-reached']);

    const g = await dispatched(); // the peer went silent, so the guard no longer holds for it
    g.requestRestart();
    g.c.peer.setResult(() => null);
    await g.c.svc.tick();
    g.c.advance(2 * PEER_LIMITS.pollMs + 1);
    await g.c.svc.tick();
    expect(g.audits().filter((e) => e.event === 'restart-peer-hold-ended').map((e) => e.reason)).toEqual(['no-longer-qualifies']);
  });
});

describe('import-related re-run across two machines (spec local-verify-import-related-rerun.md, Peer safety)', () => {
  const X = 'tests/unit/x.test.ts';
  const HASH = 'ab'.repeat(32);
  const NOW = '2026-10-21T12:00:00.000Z';
  const seedEvidence = (stateDir: string) => {
    const file = path.join(stateDir, 'state', 'local-verify', 'flaky-history.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ v: 1, greenMain: { headSha: sha('9'), finishedAt: NOW, notClean: [], origin: 'local' },
      files: { [X]: { seen: [NOW], escalatedAt: null, mainSeen: [
        { test: 's flaky', at: NOW, line: 'Error: main boom', setHash: HASH, runLog: 'cd'.repeat(16) + '.log' },
        { test: 's other', at: NOW, line: 'Error: other', setHash: HASH, runLog: 'cd'.repeat(16) + '.log' },
      ] } } }));
  };
  async function dispatchedWith(on: boolean) {
    const c = coordinator();
    seedEvidence(c.stateDir);
    c.svc.setImportRelatedRerunEnabled(() => on);
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    return { c, req: c.peer.runs()[0] };
  }
  const ev = (test: string) => ({ test, mainAt: NOW, mainLine: 'Error: main boom', prLine: 'Error: pr boom', mainRunLog: 'cd'.repeat(16) + '.log' });
  const clearOf = (req: PeerRunRequest, file: string, tests: string[]) => record({
    pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt: new Date(Date.parse(NOW) + 60_000).toISOString(),
    attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
    flakyRetried: [{ file, lane: 'unit', firstMessage: 'boom', importRelated: true, failedTests: tests, failedTestsTotal: tests.length, soloPassedByName: tests, testSetHash: HASH, soloPasses: 3, soloSeconds: [1, 1, 1], evidence: tests.map(ev) } as never],
  });
  const audit = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);

  it('the dispatch carries the switch and the list, and the marker holds the same files and names before it is persisted', async () => {
    const { c, req } = await dispatchedWith(true);
    expect(parsePeerRunRequest(JSON.parse(JSON.stringify(req)))).toBeTruthy(); // what is sent is what the peer parser accepts
    expect(req.isolation).toMatchObject({ allowed: true, importRelatedRerun: true });
    expect(req.isolation!.flakyOnMain).toEqual([{ file: X, tests: [expect.objectContaining({ test: 's flaky', setHash: HASH }), expect.objectContaining({ test: 's other' })] }]);
    const atSend = c.peer.queueAtSend() as { entries: Array<{ pr: number; remote?: { state: string; offeredFlakyOnMain?: unknown; dispatched: Record<string, unknown> } }> };
    const remote = atSend.entries.find((e) => e.pr === 2)!.remote!;
    expect(remote.state).toBe('sending');
    expect(remote.offeredFlakyOnMain).toEqual([{ file: X, tests: ['s flaky', 's other'] }]); // names only, no failure lines
    expect(Object.keys(remote.dispatched)).not.toContain('offeredFlakyOnMain'); // beside `dispatched`, never inside it
  });

  it('switch off on the coordinator: the block says off, the list is empty and the marker keeps none', async () => {
    const { c, req } = await dispatchedWith(false);
    expect(req.isolation).toEqual({ allowed: true, notCleanOnGreenMain: [], importRelatedRerun: false, flakyOnMain: [] });
    const atSend = c.peer.queueAtSend() as { entries: Array<{ pr: number; remote?: Record<string, unknown> }> };
    expect(atSend.entries.find((e) => e.pr === 2)!.remote!.offeredFlakyOnMain).toBeUndefined();
  });

  it('an offered clear is imported; a clear of an unoffered test or file is rejected, the attempt abandoned and the PR verified again', async () => {
    const good = await dispatchedWith(true);
    good.c.peer.setResult(() => ({ state: 'done', record: clearOf(good.req, X, ['s flaky']) }));
    await good.c.svc.tick();
    expect(good.c.svc.getRecord(2, sha('c'), 'main')?.flakyRetried?.[0]).toMatchObject({ importRelated: true, failedTests: ['s flaky'] });

    for (const [file, tests] of [[X, ['s flaky', 's invented']], ['tests/unit/elsewhere.test.ts', ['s flaky']]] as Array<[string, string[]]>) {
      const bad = await dispatchedWith(true);
      bad.c.peer.setResult(() => ({ state: 'done', record: clearOf(bad.req, file, tests) }));
      await bad.c.svc.tick();
      expect(bad.c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      expect(audit(bad.c.stateDir).find((l) => l.event === 'peer-record-rejected')).toMatchObject({ pr: 2, reason: 'import-related-not-offered' });
      const e = bad.c.svc.snapshot().queue.find((x) => x.pr === 2)!;
      expect(e.remote).toBeUndefined(); // back in the queue: it is verified again
    }
  });

  it('a coordinator with its switch off imports no import-related clear at all (nothing was offered)', async () => {
    const { c, req } = await dispatchedWith(false);
    c.peer.setResult(() => ({ state: 'done', record: clearOf(req, X, ['s flaky']) }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    expect(audit(c.stateDir).find((l) => l.event === 'peer-record-rejected')).toMatchObject({ reason: 'import-related-not-offered' });
  });

  describe('peer side', () => {
    const notHolder = { holdsLease: false, holderMachineId: 'coord' };
    const sent = { allowed: true, notCleanOnGreenMain: [], importRelatedRerun: true, flakyOnMain: [{ file: X, tests: [{ test: 's flaky', at: NOW, line: 'Error: main boom', setHash: HASH, runLog: 'cd'.repeat(16) + '.log' }] }] };
    const childIso = async (peerSwitch: boolean | null, isolation: unknown) => {
      const h = harness({ peerOnly: true, machineId: 'peer1' });
      h.svc.setPeerWiring({ peerRoleEnabled: () => true });
      if (peerSwitch !== null) h.svc.setImportRelatedRerunEnabled(() => peerSwitch);
      expect(await h.svc.peerRun(parsePeerRunRequest({ ...runReq({ baseSha: sha('7') }), isolation })!, notHolder)).toEqual({ ok: true, attemptId: ATT });
      return (JSON.parse(fs.readFileSync(h.spawned[0].inputPath, 'utf-8')) as { isolation: unknown }).isolation;
    };
    it('applies the rule only when the received block enables it AND its own switch is on', async () => {
      expect(await childIso(true, sent)).toEqual(sent);
      // Own switch off, or never wired: the rule is passed off with an empty list.
      expect(await childIso(false, sent)).toEqual({ allowed: true, notCleanOnGreenMain: [], importRelatedRerun: false, flakyOnMain: [] });
      expect(await childIso(null, sent)).toEqual({ allowed: true, notCleanOnGreenMain: [], importRelatedRerun: false, flakyOnMain: [] });
      // Own switch on but the coordinator's off: off. The peer never computes a list of its own.
      expect(await childIso(true, { ...sent, importRelatedRerun: false })).toEqual({ allowed: true, notCleanOnGreenMain: [], importRelatedRerun: false, flakyOnMain: [] });
      // A block in the older shape is passed through as it came.
      expect(await childIso(true, { allowed: true, notCleanOnGreenMain: ['tests/e2e/a.test.ts'] })).toEqual({ allowed: true, notCleanOnGreenMain: ['tests/e2e/a.test.ts'] });
    });
  });
});

describe('peer — accepting and running', () => {
  function peerSide() {
    const h = harness({ peerOnly: true, machineId: 'peer1' });
    h.svc.setPeerWiring({ peerRoleEnabled: () => true });
    return h;
  }
  const notHolder = { holdsLease: false, holderMachineId: 'coord' };

  it('reserves diagnosis capacity during trial sampling and checks it again before launch', async () => {
    const policy = smallPeerMemory.parseSmallPeerTrialPolicy({
      version: 1, machineId: 'm_' + 'a'.repeat(32), collector: smallPeerMemory.SMALL_PEER_COLLECTOR,
      floorBytes: 5500000000, startFloorBytes: 7500000000, reserveBytes: 4294967296,
      recoveryMs: 3000, unitWorkers: 1, integration: 1, e2e: 1,
    })!;
    const h = harness({ peerOnly: true, machineId: policy.machineId });
    h.svc.setPeerWiring({
      peerRoleEnabled: () => true, smallPeerTrial: () => policy,
      lease: { holdsLease: () => false, leaseEpoch: () => 7, holderMachineId: () => 'coord' },
    });
    const peer = h.svc as unknown as {
      trialPolicyCurrent: () => boolean;
      failedFileDiagnosisPeer: { busy: () => boolean };
    };
    // This admission interleaving is independent of the host's OS or telemetry.
    const policyCurrent = vi.spyOn(peer, 'trialPolicyCurrent').mockReturnValue(true);
    let diagnosisBusy = false;
    peer.failedFileDiagnosisPeer = { busy: () => diagnosisBusy };
    let finishSampling!: (ready: boolean) => void;
    const sample = vi.spyOn(smallPeerMemory, 'smallPeerStartHasHeadroom').mockImplementation(
      () => new Promise<boolean>((resolve) => { finishSampling = resolve; }),
    );
    try {
      const result = h.svc.peerRun(runReq({ smallPeerTrial: policy }), notHolder);
      await h.flush();
      expect(sample).toHaveBeenCalledOnce();
      expect(h.svc.isDiagnosisCapacityBusy()).toBe(true);
      // Simulate work that was already being admitted when the reservation was taken.
      diagnosisBusy = true;
      finishSampling(true);
      expect(await result).toEqual({ ok: false, reason: 'peer-busy' });
      expect(h.svc.isDiagnosisCapacityBusy()).toBe(false);
      expect(h.spawned).toHaveLength(0);
    } finally {
      sample.mockRestore();
      policyCurrent.mockRestore();
    }
  });

  it('refuses each condition with its reason', async () => {
    const h = peerSide();
    expect(await h.svc.peerRun(runReq(), { holdsLease: true, holderMachineId: 'peer1' })).toEqual({ ok: false, reason: 'is-lease-holder' });
    expect(await h.svc.peerRun(runReq({ coordinatorMachineId: 'someone' }), notHolder)).toEqual({ ok: false, reason: 'not-coordinator' });
    expect(await h.svc.peerRun(runReq({ verifierVersion: '9' }), notHolder)).toEqual({ ok: false, reason: 'verifier-mismatch' });
    expect(await h.svc.peerRun(runReq({ headSha: sha('c'), pr: 1 }), notHolder)).toEqual({ ok: false, reason: 'head-moved' });
    h.views[5] = view({ author: { login: 'stranger' } });
    expect(await h.svc.peerRun(runReq({ pr: 5 }), notHolder)).toEqual({ ok: false, reason: 'untrusted-head' });
    expect(await h.svc.peerRun(runReq({ pr: 99 }), notHolder)).toEqual({ ok: false, reason: 'pr-unreadable' });
    h.svc.setPeerWiring({ peerRoleEnabled: () => false });
    expect(await h.svc.peerRun(runReq(), notHolder)).toEqual({ ok: false, reason: 'peer-disabled' });
  });

  it('checks the live peer base and suppresses short selection only for a confirmation offer', async () => {
    for (const spare of [true, false]) {
      const h = peerSide();
      h.svc.setShortRunTestsDocs(() => 'on');
      const req = spare ? runReq({ confirmationFull: true }) : runReq();
      if (spare) {
        h.seams.baseHead = async () => sha('c');
        expect(await h.svc.peerRun(req, notHolder)).toMatchObject({ ok: false, reason: 'head-moved' });
        expect(h.spawned).toHaveLength(0);
        h.seams.baseHead = async () => sha('b');
      }
      expect(await h.svc.peerRun(req, notHolder)).toMatchObject({ ok: true });
      expect(JSON.parse(fs.readFileSync(h.spawned[0].inputPath, 'utf8')).shortRun).toBe(spare ? undefined : 'on');
      h.svc.shutdown();
    }
  });

  it('accepts once (idempotent), runs against exactly the dispatched base, refuses a second attempt as busy', async () => {
    const h = peerSide();
    expect(await h.svc.peerRun(runReq({ baseSha: sha('7') }), notHolder)).toEqual({ ok: true, attemptId: ATT });
    expect(h.priorities.at(-1)).toBe(true);
    await h.svc.tick();
    expect(h.priorities.at(-1)).toBe(true);
    h.seams.foreignSuiteHolders = () => [{ pid: h.spawned[0].pid }];
    await h.svc.tick();
    expect(h.priorities.at(-1)).toBe(false);
    expect(await h.svc.peerRun(runReq({ baseSha: sha('7') }), notHolder)).toEqual({ ok: true, attemptId: ATT });
    expect(h.spawned).toHaveLength(1);
    const input = JSON.parse(fs.readFileSync(h.spawned[0].inputPath, 'utf-8'));
    expect(input).toMatchObject({ pr: 1, headSha: sha('a'), baseSha: sha('7'), attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
    expect(await h.svc.peerRun(runReq({ attemptId: 'b'.repeat(32), pr: 2, headSha: sha('c') }), notHolder)).toEqual({ ok: false, reason: 'peer-busy' });
    expect(h.svc.peerStatus()).toMatchObject({ inFlight: { attemptId: ATT, pr: 1 }, slotBusy: true });
    expect(h.svc.peerResult(ATT)).toEqual({ state: 'running' });
  });

  it('refuses a new handoff during an update pause, including one that begins during the PR read', async () => {
    const h = peerSide();
    h.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: h.now(), otherBlockers: false }));
    expect(h.svc.peerStatus().slotBusy).toBe(true);
    expect(await h.svc.peerRun(runReq(), notHolder)).toEqual({ ok: false, reason: 'peer-busy' });
    h.svc.setUpdatePendingProvider(() => null);
    const read = h.seams.prView;
    h.seams.prView = async (pr) => {
      h.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: h.now(), otherBlockers: false }));
      return read(pr);
    };
    expect(await h.svc.peerRun(runReq(), notHolder)).toEqual({ ok: false, reason: 'peer-busy' });
    expect(h.spawned).toHaveLength(0);
  });

  it('a failed peer run writes why it failed to this machine\'s audit log; a green one writes no detail', async () => {
    const lines = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean)
      .map((l) => JSON.parse(l) as { event: string; source?: string; attemptId?: string; pr?: number; outcome?: string; reasons?: string[]; failures?: Array<{ file: string; message: string }> });
    const attempt = { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 };

    const red = peerSide();
    await red.svc.peerRun(runReq(), notHolder);
    await red.finish(0, {
      kind: 'record', record: record({ machineId: 'peer1', attempt, outcome: 'failure' }), overlaps: [], keptWorktree: null,
      reasons: ['lane-failed:unit:1'], failures: [{ file: 'tests/unit/x.test.ts', lane: 'unit', failed: 0, message: 'Unhandled Rejection: boom' }],
    } as unknown as VerifyRunResult);
    const detail = lines(red.stateDir).filter((l) => l.event === 'run-detail');
    expect(detail).toHaveLength(1);
    expect(detail[0]).toMatchObject({ source: 'peer-run', attemptId: ATT, pr: 1, outcome: 'failure', reasons: ['lane-failed:unit:1'] });
    expect(detail[0].failures?.[0]).toMatchObject({ file: 'tests/unit/x.test.ts', message: 'Unhandled Rejection: boom' });

    // A crash (no result) is an error record: detail is written, with nothing to name.
    const crashed = peerSide();
    await crashed.svc.peerRun(runReq(), notHolder);
    await crashed.finish(0, null);
    expect(lines(crashed.stateDir).filter((l) => l.event === 'run-detail')).toMatchObject([{ source: 'peer-run', outcome: 'error', reasons: [], failures: [] }]);

    const green = peerSide();
    await green.svc.peerRun(runReq(), notHolder);
    await green.finish(0, ok(record({ machineId: 'peer1', attempt })));
    expect(lines(green.stateDir).some((l) => l.event === 'run-detail')).toBe(false);
  });

  it('a red PR run hands its reasons and each failed file\'s first error back in the answer, masked; a green one hands none', async () => {
    const attempt = { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 };
    const red = peerSide();
    await red.svc.peerRun(runReq(), notHolder);
    const rec = record({ machineId: 'peer1', attempt, outcome: 'failure' });
    await red.finish(0, {
      kind: 'record', record: rec, overlaps: [], keptWorktree: null, reasons: ['file-failed:tests/unit/x.test.ts'],
      failures: [{ file: 'tests/unit/x.test.ts', lane: 'unit', failed: 1, message: 'expected 1 to be 2\n-----BEGIN RSA PRIVATE KEY-----\nTOPSECRETBODY' }],
    } as unknown as VerifyRunResult);
    const res = red.svc.peerResult(ATT) as { state: string; run?: { reasons: string[]; failures: Array<{ file: string; message: string }> } };
    expect(res.state).toBe('done');
    expect(res.run?.reasons).toEqual(['file-failed:tests/unit/x.test.ts']);
    expect(res.run?.failures).toHaveLength(1);
    expect(res.run?.failures[0].file).toBe('tests/unit/x.test.ts');
    expect(res.run?.failures[0].message).toContain('expected 1 to be 2');
    expect(res.run?.failures[0].message).not.toContain('TOPSECRETBODY');

    const green = peerSide();
    await green.svc.peerRun(runReq(), notHolder);
    await green.finish(0, ok(record({ machineId: 'peer1', attempt })));
    expect((green.svc.peerResult(ATT) as { run?: unknown }).run).toBeUndefined();
  });

  it('maskedPeerPrRun masks and bounds like a main run, and drops malformed entries', () => {
    expect(maskedPeerPrRun({ reasons: [], failures: [] })).toBeUndefined();
    const run = maskedPeerPrRun({ reasons: ['lane-failed:unit:1', 7], failures: [null, { file: '' }, { file: 'tests/unit/a.test.ts', lane: 'unit', failed: 2, message: 'm', rerunMessage: 'r -----BEGIN PRIVATE KEY-----\nKEYBODY' }] })!;
    expect(run.reasons).toEqual(['lane-failed:unit:1']);
    expect(run.failures).toHaveLength(1);
    // The normal path is unchanged: plain file, lane and message pass through as they are.
    expect(run.failures[0]).toMatchObject({ file: 'tests/unit/a.test.ts', lane: 'unit', failed: 2, message: 'm' });
    expect(run.failures[0].rerunMessage).not.toContain('KEYBODY');
  });

  it('maskedPeerPrRun drops a file name the masking would change and masks the lane before cutting it', () => {
    const run = maskedPeerPrRun({ reasons: ['r'], failures: [
      { file: 'tests/unit/-----BEGIN PRIVATE KEY-----FILEBODY.test.ts', lane: 'unit', failed: 1, message: 'm' },
      { file: 'tests/unit/b.test.ts', lane: 'unit -----BEGIN PRIVATE KEY-----LANEBODY', failed: 1, message: 'm' },
    ] })!;
    expect(run.failures.map((f) => f.file)).toEqual(['tests/unit/b.test.ts']);
    expect(run.failures[0].lane).not.toContain('LANEBODY');
    expect(JSON.stringify(run)).not.toContain('FILEBODY');
  });

  it('maskedPeerPrRun cuts an oversized list to the main-run limits before masking', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ file: `tests/unit/f${i}.test.ts`, lane: 'unit', failed: 1, message: 'm' }));
    const run = maskedPeerPrRun({ reasons: Array.from({ length: 5000 }, (_, i) => `r${i}`), failures: many })!;
    expect(run.failures).toHaveLength(30);
    expect(run.reasons).toHaveLength(50);
    expect(run.failures[0].file).toBe('tests/unit/f0.test.ts');
  });

  it('the result is kept for the coordinator and never enters this machine\'s own index or queue file', async () => {
    const h = peerSide();
    await h.svc.peerRun(runReq(), notHolder);
    expect(h.priorities.at(-1)).toBe(true);
    await h.finish(0, ok(record({ machineId: 'peer1', attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 } })));
    expect(h.priorities.at(-1)).toBe(false);
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'done', record: { outcome: 'success', attempt: { id: ATT } } });
    expect(h.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    const qf = path.join(h.stateDir, 'state', 'local-verify', 'queue.json');
    if (fs.existsSync(qf)) expect(JSON.parse(fs.readFileSync(qf, 'utf-8')).entries).toEqual([]);
    expect(h.svc.peerStatus().inFlight).toBeNull();
  });

  it('a green written before its folders are gone is answered at once; the next run is taken only when the program has ended', async () => {
    const h = peerSide();
    await h.svc.peerRun(runReq(), notHolder);
    const next = runReq({ attemptId: 'b'.repeat(32), pr: 2, headSha: sha('c') });
    const attempt = { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 };
    // A red one keeps what it needs beside the run: it is answered at the end, as before.
    fs.writeFileSync(h.spawned[0].resultPath, JSON.stringify(ok(record({ outcome: 'failure', machineId: 'peer1', attempt }))));
    expect(h.svc.peerResult(ATT)).toEqual({ state: 'running' });
    const green = ok(record({ machineId: 'peer1', attempt }));
    fs.writeFileSync(h.spawned[0].resultPath, JSON.stringify(green));
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'done', record: { outcome: 'success', attempt: { id: ATT } } });
    expect(h.svc.peerStatus()).toMatchObject({ inFlight: null, slotBusy: true });
    expect(await h.svc.peerRun(next, notHolder)).toEqual({ ok: false, reason: 'peer-busy' });
    await h.finish(0, green);
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'done', record: { outcome: 'success', attempt: { id: ATT } } });
    const done = fs.readFileSync(path.join(h.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter((l) => l.includes('"peer-attempt-done"'));
    expect(done).toHaveLength(1);
    expect(h.svc.peerStatus().slotBusy).toBe(false);
  });

  it('a crashed run answers an error record for that attempt (the coordinator re-schedules it)', async () => {
    const h = peerSide();
    await h.svc.peerRun(runReq(), notHolder);
    await h.finish(0, null);
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'done', record: { outcome: 'error', attempt: { id: ATT } } });
  });

  it('cancel tombstones the id: a delayed peer-run for it is refused', async () => {
    const h = peerSide();
    h.svc.peerCancel(ATT);
    expect(await h.svc.peerRun(runReq(), notHolder)).toEqual({ ok: false, reason: 'attempt-cancelled' });
  });

  it('a restart mid-run tombstones the interrupted attempt and answers unknown for it', async () => {
    const h = peerSide();
    await h.svc.peerRun(runReq(), notHolder);
    h.svc.shutdown();
    const h2 = harness({ peerOnly: true, machineId: 'peer1', stateDir: h.stateDir });
    h2.svc.setPeerWiring({ peerRoleEnabled: () => true });
    await h2.svc.boot();
    expect(h2.svc.peerResult(ATT)).toEqual({ state: 'unknown' });
    expect(await h2.svc.peerRun(runReq(), notHolder)).toEqual({ ok: false, reason: 'attempt-cancelled' });
  });

  it('a peer-only service refuses ordinary verify requests', async () => {
    const h = peerSide();
    expect(await h.svc.request(1)).toEqual({ ok: false, code: 'peer-only' });
  });
});

describe('code review round 1 fixes', () => {
  const peerRecordFor = (req: PeerRunRequest) => record({
    pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt: new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString(),
    attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
  });

  it('the lease is read again after the result fetch: a lease moved during the fetch imports nothing', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    const req = c.peer.runs()[0];
    c.peer.setResult(() => { c.setEpoch(9); return { state: 'done', record: peerRecordFor(req) }; });
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
  });

  it('the breaker note claims only what the queue and the reservation show', () => {
    const note = (outstanding: boolean, reserved: boolean) => peerBreakerNote('peer1', 'result-unreachable', { outstanding, reserved });
    for (const outstanding of [true, false]) for (const reserved of [true, false]) {
      expect(note(outstanding, reserved)).toContain('offered no new verify for up to 30 minutes');
      expect(note(outstanding, reserved).includes('An outstanding attempt is still assigned to this peer.')).toBe(outstanding);
      expect(note(outstanding, reserved).includes('Changes reserved for this peer wait while that reservation applies.')).toBe(reserved);
      expect(note(outstanding, reserved).includes('New work follows normal placement rules.')).toBe(!reserved);
    }
  });

  it('a peer whose attempts keep failing opens the breaker across entries (acceptance does not reset it)', async () => {
    const c = coordinator();
    for (const pr of [1, 2, 3]) await c.svc.request(pr);
    c.views[4] = view({ headRefOid: sha('4') });
    c.views[5] = view({ headRefOid: sha('5') });
    await c.svc.request(4);
    await c.svc.request(5);
    c.peer.setResult((id) => {
      const req = c.peer.runs().find((r) => r.attemptId === id)!;
      return { state: 'done', record: { ...peerRecordFor(req), outcome: 'error', errorStep: 'npm-ci', mergeTree: '', lanes: [] } };
    });
    for (let i = 0; i < 8 && !c.signals.some((x) => x.startsWith('local-verify:peer-breaker')); i++) {
      await c.runTimers();
      c.advance(PEER_LIMITS.pollMs + PEER_LIMITS.statusMs);
      await c.svc.tick();
    }
    expect(c.signals).toContain('local-verify:peer-breaker:peer1');
  });

  describe('a paused peer that answers again', () => {
    const ready: PeerStatus = { inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH };
    type Inner = { peerHealth: Map<string, PeerHealth>; notePeerResultTampered(p: { machineId: string }, h: PeerHealth, why: string): void; peerFailure(p: { machineId: string }, h: PeerHealth, why: string): void };
    const health = (c: ReturnType<typeof coordinator>) => (c.svc as unknown as Inner).peerHealth.get('peer1')!;
    const round = async (c: ReturnType<typeof coordinator>, ms: number) => { c.advance(ms); await c.svc.tick(); await c.runTimers(); };
    const reserved = () => {
      const c = coordinator();
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true }));
      return c;
    };
    /** Paused after three unanswered status reads, with change 1 waiting for this peer. */
    const silent = async () => {
      const c = reserved();
      c.peer.setStatus(null);
      await c.svc.request(1);
      await c.runTimers();
      for (let i = 0; i < 6 && !c.signals.includes('local-verify:peer-breaker:peer1'); i++) await round(c, PEER_LIMITS.statusMs);
      expect(c.signals).toContain('local-verify:peer-breaker:peer1');
      return c;
    };

    it('gets work again 40 seconds later, not after 30 minutes', async () => {
      const c = await silent();
      try {
        c.peer.setStatus(ready);
        await round(c, 40_000);
        await round(c, 1_000);
        expect(c.peer.runs().map((r) => r.pr)).toEqual([1]);
        expect(health(c).openUntil).toBeNull();
      } finally { c.svc.shutdown(); }
    });

    it('stays paused while it does not answer, is asked at most once per interval, and is reported once', async () => {
      const c = await silent();
      try {
        const asked = () => c.peer.calls.filter((x) => x.kind === 'status').length;
        const before = asked();
        for (let i = 0; i < 10; i++) await round(c, PEER_LIMITS.statusMs / 2);
        expect(asked() - before).toBeGreaterThan(0);
        expect(asked() - before).toBeLessThanOrEqual(5);
        expect(c.peer.runs()).toHaveLength(0);
        expect(health(c).openUntil).not.toBeNull();
        expect(c.signals.filter((s) => s === 'local-verify:peer-breaker:peer1')).toHaveLength(1);
      } finally { c.svc.shutdown(); }
    });

    it('a pause after a failed result check is not ended by an answer', async () => {
      const c = await silent();
      try {
        (c.svc as unknown as Inner).notePeerResultTampered({ machineId: 'peer1' }, health(c), 'signature-bad');
        c.peer.setStatus(ready);
        for (let i = 0; i < 4; i++) await round(c, 40_000);
        expect(c.peer.runs()).toHaveLength(0);
        expect(health(c).openUntil).not.toBeNull();
      } finally { c.svc.shutdown(); }
    });

    it('a pause after refused work is not ended by an answer', async () => {
      const c = reserved();
      try {
        const h: PeerHealth = { consecutiveFailures: 0, openUntil: null, status: null, statusAt: 0 };
        const inner = c.svc as unknown as Inner;
        inner.peerHealth.set('peer1', h);
        for (let i = 0; i < PEER_LIMITS.breakerFailures; i++) inner.peerFailure({ machineId: 'peer1' }, h, 'refused:verifier-mismatch');
        expect(c.signals).toContain('local-verify:peer-breaker:peer1');
        c.peer.setStatus(ready);
        await c.svc.request(1);
        for (let i = 0; i < 4; i++) await round(c, 40_000);
        expect(c.peer.runs()).toHaveLength(0);
        expect(health(c).openUntil).not.toBeNull();
      } finally { c.svc.shutdown(); }
    });
  });

  it.each([true, false])('the note of a breaker opened by a silent peer matches where the change went (reserved: %s)', async (reserved) => {
    const c = coordinator();
    c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: reserved }));
    const notes: string[] = [];
    const record = c.seams.signal;
    c.seams.signal = (key, detail) => { record?.(key, detail); if (key === 'local-verify:peer-breaker:peer1') notes.push(String(detail.note)); };
    c.peer.setStatus(null);
    try {
      await c.svc.request(1);
      for (let i = 0; i <= PEER_LIMITS.breakerFailures; i++) {
        await c.runTimers();
        c.advance(PEER_LIMITS.statusMs);
        await c.svc.tick();
      }
      expect(notes).toHaveLength(1);
      expect(notes[0].includes('Changes reserved for this peer wait while that reservation applies.')).toBe(reserved);
      expect(notes[0]).not.toContain('outstanding attempt');
      expect(c.peer.runs()).toHaveLength(0);
      expect(c.spawned).toHaveLength(reserved ? 0 : 1); // reserved: the change waits, as the note says
    } finally { c.svc.shutdown(); }
  });

  it('dispatch is skipped (nothing sent) when the queue cannot be written', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    const dir = path.join(c.stateDir, 'state', 'local-verify');
    fs.chmodSync(dir, 0o500);
    try {
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(0);
    } finally {
      fs.chmodSync(dir, 0o700);
    }
  });

  it('peer: a spawn failure answers an error record for the attempt and touches neither index nor queue', async () => {
    const h = harness({ peerOnly: true, machineId: 'peer1', spawnThrows: true });
    h.svc.setPeerWiring({ peerRoleEnabled: () => true });
    expect(await h.svc.peerRun(runReq(), { holdsLease: false, holderMachineId: 'coord' })).toEqual({ ok: true, attemptId: ATT });
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'done', record: { outcome: 'error', attempt: { id: ATT } } });
    expect(h.svc.getRecord(1, sha('a'), 'main')).toBeNull();
    expect(h.svc.snapshot().queue).toEqual([]);
  });

  it('peer: a running attempt cancels itself past the run bound, and when this machine becomes the lease holder', async () => {
    for (const trigger of ['run-bound', 'lease'] as const) {
      const h = harness({ peerOnly: true, machineId: 'peer1' });
      let holds = false;
      h.svc.setPeerWiring({ peerRoleEnabled: () => true, lease: { holdsLease: () => holds, leaseEpoch: () => 7, holderMachineId: () => (holds ? 'peer1' : 'coord') } });
      await h.svc.peerRun(runReq(), { holdsLease: false, holderMachineId: 'coord' });
      if (trigger === 'run-bound') h.advance(PEER_LIMITS.maxRunMs + 1); else holds = true;
      await h.svc.tick();
      expect(h.svc.peerResult(ATT)).toEqual({ state: 'unknown' });
      expect(await h.svc.peerRun(runReq(), { holdsLease: false, holderMachineId: 'coord' })).toEqual({ ok: false, reason: 'attempt-cancelled' });
    }
  });

  it('peer: a lease change while the PR read is pending refuses the attempt', async () => {
    const h = harness({ peerOnly: true, machineId: 'peer1' });
    let holds = false;
    h.svc.setPeerWiring({ peerRoleEnabled: () => true, lease: { holdsLease: () => holds, leaseEpoch: () => 7, holderMachineId: () => (holds ? 'peer1' : 'coord') } });
    const orig = h.views[1];
    Object.defineProperty(h.views, 1, { get: () => { holds = true; return orig; }, configurable: true });
    expect(await h.svc.peerRun(runReq(), { holdsLease: false, holderMachineId: 'coord' })).toEqual({ ok: false, reason: 'is-lease-holder' });
    expect(h.spawned).toHaveLength(0);
  });
});

describe('code review round 2 fixes', () => {
  it('peer: a run-setup failure before the child exists ends the attempt with an error record (not a phantom running attempt)', async () => {
    const h = harness({ peerOnly: true, machineId: 'peer1' });
    h.svc.setPeerWiring({ peerRoleEnabled: () => true });
    // The runs directory path is occupied by a FILE: mkdir/write of the run input fails inside start().
    const runs = path.join(h.stateDir, 'state', 'local-verify', 'runs');
    fs.writeFileSync(runs, 'not a dir');
    expect(await h.svc.peerRun(runReq(), { holdsLease: false, holderMachineId: 'coord' })).toEqual({ ok: true, attemptId: ATT });
    expect(h.svc.peerResult(ATT)).toMatchObject({ state: 'done', record: { outcome: 'error', attempt: { id: ATT } } });
    expect(h.svc.peerStatus().inFlight).toBeNull();
  });

  it('peer: a write failure after spawn keeps the child tracked until it exits', async () => {
    const h = harness({ peerOnly: true, machineId: 'peer1' });
    h.svc.setPeerWiring({ peerRoleEnabled: () => true });
    const original = fs.renameSync.bind(fs);
    let writes = 0;
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (String(to).endsWith('inflight.json') && ++writes === 2) throw new Error('disk write failed');
      return original(from, to);
    });
    try {
      expect(await h.svc.peerRun(runReq(), { holdsLease: false, holderMachineId: 'coord' })).toEqual({ ok: true, attemptId: ATT });
    } finally {
      spy.mockRestore();
    }
    expect(h.spawned).toHaveLength(1);
    expect(h.svc.peerStatus().inFlight).toMatchObject({ attemptId: ATT });
    expect(h.killed).toContainEqual({ pgid: h.spawned[0].pid, signal: 'SIGTERM' });
    expect(fs.existsSync(h.svc.inFlightPath)).toBe(true);
    await h.finish(0, null);
    expect(h.svc.peerStatus().inFlight).toBeNull();
    expect(fs.existsSync(h.svc.inFlightPath)).toBe(false);
  });

  it('coordinator: a merge hold that begins during the dispatch awaits stops the dispatch', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.svc.request(2);
    // The peer status read is the await; the local run finishes green during it and opens a merge hold.
    c.svc.setMergeHandoff(() => new Promise(() => {}));
    const realStatus = c.peer.client.status;
    c.peer.client.status = async (p) => {
      await c.finish(0, { kind: 'record', record: record({ pr: 1, machineId: 'coord' }), reasons: [], overlaps: [], keptWorktree: null });
      return realStatus(p);
    };
    // Run only the dispatch that is scheduled now (not the merge hand-off's own timeout timer).
    for (const f of c.timers.splice(0)) f();
    await c.flush();
    expect(c.peer.calls.some((x) => x.kind === 'status')).toBe(true);
    expect(c.svc.snapshot().mergeLine.hold).toBeTruthy();
    expect(c.peer.runs()).toHaveLength(0);
  });
});

// ── resource-aware placement §4: peers respect size and load ───────────

// ── per-peer offer ceiling (maxLoadPerCore; PR #4028 rebuilt on CMT-2085 D2b) ──

describe('coordinator — per-peer load ceiling at offer time', () => {
  type Fit = { eligible: boolean; reason: string; score: number | null };
  // `flipTo`: the configured ceiling changes to this value right after the first fit reading of mini
  // (the dispatch ordering), i.e. while the offer is being reserved.
  function ceilingPeers(peerFit: (id: string) => Fit, ceiling: unknown, opts: { optIn?: true; onDegradation?: LocalVerifyServiceSeams['onDegradation']; flipTo?: unknown } = {}) {
    const h = harness({ onDegradation: opts.onDegradation });
    let current = ceiling;
    let flipped = false;
    const fit = (id: string): Fit => {
      const reading = peerFit(id);
      if (id === 'mini' && 'flipTo' in opts && !flipped) { flipped = true; current = opts.flipTo; }
      return reading;
    };
    const peer = fakePeer();
    const sentTo: string[] = [];
    const client: PeerClient = { ...peer.client, run: async (p, req) => { sentTo.push(p.machineId); return peer.client.run(p, req); } };
    h.svc.setPeerWiring({
      peers: () => [
        { machineId: 'mini', url: 'http://mini:4042', maxLoadPerCore: current, ...(opts.optIn ? { takesWorkWhenBusy: true as const } : {}) },
        { machineId: 'm5pro', url: 'http://m5pro:4042' },
      ],
      client,
      lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' },
      peerFit: fit,
      keyLookupFactory: pinnedPeerKeys,
    });
    return { ...h, sentTo, flipped: () => flipped };
  }
  const ceilingSkips = (c: { stateDir: string }) => fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8')
    .trim().split('\n').map((line) => JSON.parse(line)).filter((event) => event.event === 'peer-skipped-ceiling');

  // The other peer reads busy, so a held mini means nothing is sent: the ceiling alone decides.
  it.each([
    { score: 0.834, ceiling: 0.85, sent: ['mini'] },
    { score: 0.85, ceiling: 0.85, sent: [] },
    { score: 0.9, ceiling: 0.85, sent: [] },
    { score: null, ceiling: 0.85, sent: [] },
    { score: 0.1, ceiling: '0.85', sent: [] },
  ])('holds or offers by the strict ceiling (score $score, ceiling $ceiling)', async ({ score, ceiling, sent }) => {
    const c = ceilingPeers((id) => (id === 'mini' ? { eligible: true, reason: 'fits', score } : { eligible: false, reason: 'machine-busy', score: null }), ceiling);
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual(sent);
  });

  it('a peer held by its ceiling leaves the work to another peer, which has no ceiling', async () => {
    const c = ceilingPeers((id) => ({ eligible: true, reason: 'fits', score: id === 'mini' ? 0.85 : 0.95 }), 0.85);
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual(['m5pro']);
  });

  it.each([
    { score: 0.85, ceiling: 0.85, reason: 'over-ceiling' },
    { score: 0.1, ceiling: '0.85', reason: 'ceiling-invalid' },
    { score: null, ceiling: 0.85, reason: 'load-unknown' },
  ])('audits $reason once inside the peer skip window; only an invalid value raises a degradation', async ({ score, ceiling, reason }) => {
    const onDegradation = vi.fn();
    const c = ceilingPeers((id) => (id === 'mini' ? { eligible: true, reason: 'fits', score } : { eligible: false, reason: 'machine-busy', score: null }), ceiling, { onDegradation });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    await c.svc.request(2);
    await c.runTimers();
    expect(c.sentTo).toEqual([]);
    expect(ceilingSkips(c)).toEqual([expect.objectContaining({
      machineId: 'mini', reason,
      score: reason === 'over-ceiling' ? score : null,
      ceiling: typeof ceiling === 'number' ? ceiling : null,
    })]);
    if (reason === 'ceiling-invalid') {
      expect(onDegradation).toHaveBeenCalledTimes(1);
      expect(onDegradation).toHaveBeenCalledWith(expect.objectContaining({ feature: 'local-verify-peer-load-ceiling', reason: 'Invalid maxLoadPerCore for mini' }));
    } else {
      expect(onDegradation).not.toHaveBeenCalled();
    }
  });

  // A throwing reader: fitPeers and the D2b re-check keep the peer (their own unreadable fallbacks), so the
  // throw reaches the ceiling check, which fails closed: held, one load-unreadable row, no raw error text.
  it.each([
    { label: 'every reading throws', throwFrom: 1 },
    { label: 'only the ceiling reading throws', throwFrom: 3 },
  ])('holds the offer and audits load-unreadable once when the load reading throws ($label)', async ({ throwFrom }) => {
    const onDegradation = vi.fn();
    let miniReads = 0;
    const c = ceilingPeers((id): Fit => {
      if (id !== 'mini') return { eligible: false, reason: 'machine-busy', score: null };
      miniReads++;
      if (miniReads >= throwFrom) throw new Error('secret-ish reader failure /private/path');
      return { eligible: true, reason: 'fits', score: 0.1 };
    }, 0.85, { onDegradation });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    await c.svc.request(2);
    await c.runTimers();
    expect(miniReads).toBeGreaterThanOrEqual(3);
    expect(c.sentTo).toEqual([]);
    const skips = ceilingSkips(c);
    expect(skips).toEqual([expect.objectContaining({ machineId: 'mini', reason: 'load-unreadable', score: null, ceiling: 0.85 })]);
    expect(skips[0]).not.toHaveProperty('detail');
    expect(JSON.stringify(skips)).not.toContain('reader failure');
    expect(onDegradation).not.toHaveBeenCalled();
  });

  it('only narrows: a busy opted-in peer below its ceiling is still offered work, and above it is held', async () => {
    const busy = (s: number) => (id: string): Fit => (id === 'mini' ? { eligible: false, reason: 'machine-busy', score: s } : { eligible: false, reason: 'machine-busy', score: null });
    const below = ceilingPeers(busy(0.5), 0.85, { optIn: true });
    below.setForeignHolders([9001]);
    await below.svc.request(1);
    await below.runTimers();
    expect(below.sentTo).toEqual(['mini']);
    const above = ceilingPeers(busy(0.9), 0.85, { optIn: true });
    above.setForeignHolders([9001]);
    await above.svc.request(1);
    await above.runTimers();
    expect(above.sentTo).toEqual([]);
    expect(ceilingSkips(above)).toEqual([expect.objectContaining({ machineId: 'mini', reason: 'over-ceiling', score: 0.9, ceiling: 0.85 })]);
  });

  it.each([
    { from: 0.85, to: 0.4, sent: [] as string[], audited: [{ reason: 'over-ceiling', score: 0.5, ceiling: 0.4 }] },
    { from: 0.4, to: 0.85, sent: ['mini'], audited: [] },
    { from: 0.85, to: 'bad', sent: [] as string[], audited: [{ reason: 'ceiling-invalid', score: null, ceiling: null }] },
  ])('reads the ceiling live while reserving: $from changed to $to', async ({ from, to, sent, audited }) => {
    const c = ceilingPeers((id) => (id === 'mini' ? { eligible: true, reason: 'fits', score: 0.5 } : { eligible: false, reason: 'machine-busy', score: null }), from, { flipTo: to });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.flipped()).toBe(true);
    expect(c.sentTo).toEqual(sent);
    expect(ceilingSkips(c)).toEqual(audited.map((a) => expect.objectContaining({ machineId: 'mini', ...a })));
  });

  it('an ineligible peer without the opt-in stays held by the fit check, not reported as a ceiling hold', async () => {
    const c = ceilingPeers((id) => (id === 'mini' ? { eligible: false, reason: 'machine-too-small', score: 0.1 } : { eligible: false, reason: 'machine-busy', score: null }), 0.85);
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual([]);
    expect(ceilingSkips(c)).toEqual([]);
  });
});

describe('coordinator — peer fit (resource-aware placement)', () => {
  function twoPeers(peerFit?: (id: string) => { eligible: boolean; reason: string; score: number | null; reading?: { cpuIdlePctWindow: number | null; loadPerCore: number | null; chargePts: number; loadThreshold: number; verdict?: string; signals?: string[] } }, optIn: { mini?: true; m5pro?: true } = {}) {
    const h = harness();
    const peer = fakePeer();
    const sentTo: string[] = [];
    const client: PeerClient = { ...peer.client, run: async (p, req) => { sentTo.push(p.machineId); return peer.client.run(p, req); } };
    h.svc.setPeerWiring({
      peers: () => [
        { machineId: 'mini', url: 'http://mini:4042', ...(optIn.mini ? { takesWorkWhenBusy: true as const } : {}) },
        { machineId: 'm5pro', url: 'http://m5pro:4042', ...(optIn.m5pro ? { takesWorkWhenBusy: true as const } : {}) },
      ],
      client,
      lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' },
      ...(peerFit ? { peerFit } : {}),
      keyLookupFactory: pinnedPeerKeys,
    });
    return { ...h, peer, sentTo };
  }

  it('without the seam, the configured order is kept (today\'s behaviour)', async () => {
    const c = twoPeers();
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo[0]).toBe('mini');
  });

  it('a peer below the floor is skipped and the skip is audited', async () => {
    const c = twoPeers((id) => (id === 'mini' ? { eligible: false, reason: 'machine-too-small', score: null } : { eligible: true, reason: 'fits', score: 0.7 }));
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual(['m5pro']);
    const audit = fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8');
    expect(audit).toContain('"event":"peer-skipped-resource"');
    expect(audit).toContain('"reason":"machine-too-small"');
  });

  it('every peer ineligible → nothing is handed off (the entry waits for the local slot)', async () => {
    const c = twoPeers(() => ({ eligible: false, reason: 'machine-busy', score: null }));
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual([]);
  });

  it('eligible peers are tried least-loaded first', async () => {
    const c = twoPeers((id) => ({ eligible: true, reason: 'fits', score: id === 'mini' ? 0.9 : 0.3 }));
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo[0]).toBe('m5pro');
  });

  it('a fit seam that throws keeps that peer (no silent drop)', async () => {
    const c = twoPeers(() => { throw new Error('registry gone'); });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo[0]).toBe('mini');
  });

  // ── the per-peer opt-in: `takesWorkWhenBusy: true` ───────────────────
  const auditText = (c: { stateDir: string }) => fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8');

  it('an opted-in peer is still offered work when it reads busy, and the override is audited', async () => {
    const c = twoPeers(() => ({ eligible: false, reason: 'machine-busy', score: 4.1 }), { mini: true });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual(['mini']);
    expect(auditText(c)).toContain('"event":"peer-fit-decision","machineId":"mini","decision":"admitted-busy-optin"');
    expect(auditText(c)).toContain('"reason":"machine-busy"');
    expect(auditText(c)).toContain('"loadPerCore":4.1');
    // The peer WITHOUT the opt-in is still skipped, and that skip is still audited.
    expect(auditText(c)).toMatch(/"event":"peer-skipped-resource","machineId":"m5pro"/);
  });

  it('an opted-in peer with no fresh load reading is still offered work', async () => {
    const c = twoPeers(() => ({ eligible: false, reason: 'load-unknown', score: null }), { mini: true });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual(['mini']);
    expect(auditText(c)).toContain('"event":"peer-fit-decision","machineId":"mini","decision":"admitted-busy-optin"');
  });

  // CMT-2085 D2b: the processor-idle busy reason is overridable like machine-busy; a saturated or impaired
  // machine (its own reason since CMT-2085) is not: a recorded change from when both read machine-busy.
  it('an opted-in peer reading machine-busy-cpu is still offered work, with the reading in the audit row', async () => {
    const c = twoPeers(() => ({ eligible: false, reason: 'machine-busy-cpu', score: 0.4, reading: { cpuIdlePctWindow: 12, loadPerCore: 0.4, chargePts: 0, loadThreshold: 1 } }), { mini: true });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual(['mini']);
    expect(auditText(c)).toContain('"decision":"admitted-busy-optin","reason":"machine-busy-cpu","cpuIdlePctWindow":12');
  });

  it('a peer whose reading turns ineligible between the pick and the reservation is not reserved (skipped-at-reserve)', async () => {
    let calls = 0;
    const c = twoPeers((id) => (id === 'mini' ? (++calls <= 1 ? { eligible: true, reason: 'fits', score: 0.2 } : { eligible: false, reason: 'machine-saturated', score: null }) : { eligible: false, reason: 'memory-pressure', score: null }));
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual([]);
    expect(auditText(c)).toContain('"decision":"skipped-at-reserve","reason":"machine-saturated"');
  });

  it.each(['memory-pressure', 'machine-too-small', 'not-in-pool', 'machine-saturated'])('the opt-in never overrides %s', async (reason) => {
    const c = twoPeers(() => ({ eligible: false, reason, score: null }), { mini: true, m5pro: true });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual([]);
    expect(auditText(c)).not.toContain('admitted-busy-optin');
    expect(auditText(c)).toContain('"event":"peer-skipped-resource"');
  });

  it('a saturated refusal logs the verdict and the signals behind it (CMT-2085, Pipeline follow-up)', async () => {
    const c = twoPeers(() => ({ eligible: false, reason: 'machine-saturated', score: 20, reading: { cpuIdlePctWindow: 57, loadPerCore: 20, chargePts: 0, loadThreshold: 1, verdict: 'saturated', signals: ['load-high', 'loop-lag-high'] } }), { mini: true });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual([]);
    const row = auditText(c).split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>).find((r) => r.event === 'peer-skipped-resource' && r.machineId === 'mini');
    expect(row).toMatchObject({ reason: 'machine-saturated', decision: 'skipped', cpuIdlePctWindow: 57, verdict: 'saturated', signals: ['load-high', 'loop-lag-high'] });
  });

  it('a peer with measured headroom is tried before an opted-in busy one, whatever the configured order or raw score', async () => {
    // `mini` is first in the configured list AND reports the lower raw score (a saturated verdict
    // can read busy at a low load figure). It must still sort behind the peer with real headroom.
    const c = twoPeers((id) => (id === 'mini' ? { eligible: false, reason: 'machine-busy', score: 0.2 } : { eligible: true, reason: 'fits', score: 0.9 }), { mini: true });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo[0]).toBe('m5pro');
  });

  it('without the opt-in a busy peer is skipped exactly as before', async () => {
    const c = twoPeers(() => ({ eligible: false, reason: 'machine-busy', score: 4.1 }));
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.sentTo).toEqual([]);
    expect(auditText(c)).not.toContain('admitted-busy-optin');
  });
});

// ── a `main` verify on a peer ──────────────────────────────────────────

describe('a main verify on whichever host is free', () => {
  const HEAD = sha('d');
  const mainReq = (over: Partial<PeerRunRequest> = {}): PeerRunRequest => runReq({ pr: 0, headSha: HEAD, baseSha: HEAD, kind: 'main', ...over });
  const mainRecord = (req: PeerRunRequest, over: Partial<LocalVerifyRecord> = {}) => record({
    pr: 0, kind: 'main', headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1',
    startedAt: new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString(),
    attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, ...over,
  });
  /** main queued while another suite holds the coordinator's slot, then handed to the idle peer. */
  /**
   * A stored age for the unverified head: first seen when these tests start. Without one, a boot
   * that finds an unverified head reads its age as unknown (due at once), which has its own tests.
   */
  const KNOWN_AGE = { oldestUnverifiedAt: Date.parse('2026-10-21T12:00:00.000Z') };
  async function mainOnPeer(watermark?: Record<string, unknown>) {
    const c = coordinator({ mainOnPeers: true, watermark });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(HEAD);
    await c.runTimers();
    return { c, req: c.peer.runs()[0] };
  }

  it('a peer kept only by its busy opt-in is never sent main, and still takes a pull request', async () => {
    const c = coordinator({ mainOnPeers: true });
    c.svc.setPeerWiring({
      peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true }],
      peerFit: () => ({ eligible: false, reason: 'machine-busy', score: 3 }),
    });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(HEAD);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(0);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(1);
    expect(c.peer.runs()[0]).toMatchObject({ pr: 1 });
    // Control: the same peer with room (no opt-in needed) is sent main.
    const room = coordinator({ mainOnPeers: true });
    room.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true }], peerFit: () => ({ eligible: true, reason: 'fits', score: 0.2 }) });
    room.setForeignHolders([9001]);
    room.svc.noteMainHead(HEAD);
    await room.runTimers();
    expect(room.peer.runs().filter((r) => r.kind === 'main')).toHaveLength(1);
  });

  it('an opted-in peer that reads machine-offline is offered nothing, not even a status call', async () => {
    const c = coordinator();
    c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true }], peerFit: () => ({ eligible: false, reason: 'machine-offline', score: null }) });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.peer.runs()).toHaveLength(0);
    expect(c.peer.calls.filter((x) => x.kind === 'status')).toEqual([]);
    // Control: the same peer, unmeasured but heard from, is sent the pull request.
    const u = coordinator();
    u.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true }], peerFit: () => ({ eligible: false, reason: 'load-unknown', score: null }) });
    u.setForeignHolders([9001]);
    await u.svc.request(1);
    await u.runTimers();
    expect(u.peer.runs()).toHaveLength(1);
  });

  it.each([[true, 0], [false, 1]] as const)('a peer whose fit cannot be read, opt-in %s: main sent %i time(s)', async (optIn, sent) => {
    const c = coordinator({ mainOnPeers: true });
    c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', ...(optIn ? { takesWorkWhenBusy: true as const } : {}) }], peerFit: () => { throw new Error('unreadable'); } });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(HEAD);
    await c.runTimers();
    expect(c.peer.runs().filter((r) => r.kind === 'main')).toHaveLength(sent);
  });

  it('an opted-in peer whose fit cannot be read is still offered the pull request waiting behind main', async () => {
    const c = coordinator({ mainOnPeers: true });
    c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true }], peerFit: () => { throw new Error('unreadable'); } });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(HEAD);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.peer.runs().map((r) => [r.kind, r.pr])).toEqual([[undefined, 1]]);
  });

  it('an opted-in peer whose fit becomes unreadable at the reservation is not sent main', async () => {
    const c = coordinator({ mainOnPeers: true });
    let calls = 0;
    c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true }], peerFit: () => { if (++calls > 1) throw new Error('unreadable'); return { eligible: true, reason: 'fits', score: 0.2 }; } });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(HEAD);
    await c.runTimers();
    expect(calls).toBeGreaterThanOrEqual(2);
    expect(c.peer.runs().filter((r) => r.kind === 'main')).toHaveLength(0);
  });

  // CMT-2085 D2b reserve-time case: fits at the first fit, busy at the re-check, main chosen -> not sent.
  it('an opted-in peer that fits at the pick but reads busy at the reservation is not sent main', async () => {
    const c = coordinator({ mainOnPeers: true });
    let calls = 0;
    c.svc.setPeerWiring({
      peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042', takesWorkWhenBusy: true }],
      peerFit: () => (++calls === 1 ? { eligible: true, reason: 'fits', score: 0.2 } : { eligible: false, reason: 'machine-busy', score: 3 }),
    });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(HEAD);
    await c.runTimers();
    expect(c.peer.runs().filter((r) => r.kind === 'main')).toHaveLength(0);
    // It was the re-check that stopped it, not the first fit.
    expect(calls).toBeGreaterThanOrEqual(2);
    const rows = fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { event: string; decision?: string });
    expect(rows.some((r) => r.event === 'peer-fit-decision' && r.decision === 'skipped-at-reserve')).toBe(true);
  });

  describe('bounded peer authority (SEC-113 D2)', () => {
    const trustFile = (dir: string) => path.join(dir, 'state', 'local-verify', 'peer-trust.json');
    const trustOf = (dir: string) => JSON.parse(fs.readFileSync(trustFile(dir), 'utf-8')) as { anchor: { head: string } | null; quarantine: Record<string, unknown>; notLocallyVerifiedAt: number | null };
    const auditsOf = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { event: string; peer?: string });
    const H = 60 * 60_000;
    /** A peer green on HEAD imported; main healthy; only the second clock remains (HEAD is not this machine's own). */
    async function peerGreen() {
      const { c, req } = await mainOnPeer();
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req) }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: HEAD });
      return { c, req };
    }
    const mainRun = (c: Awaited<ReturnType<typeof peerGreen>>['c'], i: number, outcome: 'success' | 'failure') => {
      const input = JSON.parse(fs.readFileSync(c.spawned[i]!.inputPath, 'utf-8')) as { headSha: string };
      return c.finish(i, { kind: 'record', record: record({ pr: 0, kind: 'main', headSha: input.headSha, baseSha: input.headSha, machineId: 'coord', outcome,
        startedAt: new Date(c.now() - 10 * 60_000).toISOString(), finishedAt: new Date(c.now()).toISOString() }),
        reasons: outcome === 'failure' ? ['lane-failed:unit:1'] : [], overlaps: [], keptWorktree: null,
        ...(outcome === 'failure' ? { failures: [{ file: 'tests/unit/broken.test.ts', lane: 'unit', failed: 1, message: 'x' }] } : {}) } as unknown as VerifyRunResult);
    };

    describe('main failed once and has moved on since: the failed files are asked about first, on the newest main', () => {
      const NEXT = sha('7');
      const FILE = 'tests/unit/broken.test.ts';
      type Lane = ReturnType<typeof coordinator>;
      const input = (c: Lane, i: number) => JSON.parse(fs.readFileSync(c.spawned[i]!.inputPath, 'utf-8')) as { headSha: string; mainFailureFiles?: string[] };
      /** The complete check of HEAD ends red while `newest` is already on main; its checks by day are left to the clock. */
      const failedOnce = async (o: { newest?: string; files?: string[]; reasons?: string[]; clock?: boolean; checkedHoursAgo?: number } = {}) => {
        const c = coordinator({ watermark: KNOWN_AGE });
        if (o.checkedHoursAgo) (c.svc as unknown as { localMainBaselineAt: number }).localMainBaselineAt = c.now() - o.checkedHoursAgo * 60 * 60_000;
        c.svc.setMainCheckByClock(() => o.clock ?? true);
        (c.svc as unknown as { enqueueMain(sha: string, why: 'rerun'): void }).enqueueMain(HEAD, 'rerun');
        c.svc.noteMainHead(HEAD);
        await c.runTimers();
        expect(input(c, 0).headSha).toBe(HEAD);
        const newest = o.newest ?? NEXT;
        c.seams.baseHead = async () => newest;
        c.svc.noteMainHead(newest);
        const files = o.files ?? [FILE];
        await c.finish(0, { kind: 'record', record: record({ pr: 0, kind: 'main', headSha: HEAD, baseSha: HEAD, machineId: 'coord', outcome: 'failure',
          startedAt: new Date(c.now() - 10 * 60_000).toISOString(), finishedAt: new Date(c.now()).toISOString() }),
          reasons: o.reasons ?? ['lane-failed:unit:1', ...files.map((f) => `file-failed:${f}:1`)], overlaps: [], keptWorktree: null,
          failures: files.map((file) => ({ file, lane: 'unit', failed: 1, message: 'x' })) } as unknown as VerifyRunResult);
        await c.svc.tick(); await c.runTimers(); await c.flush();
        return c;
      };
      const answer = async (c: Lane, outcome: 'passed' | 'failed' | 'inconclusive', over: Record<string, unknown> = {}) => {
        const { headSha, mainFailureFiles } = input(c, 1);
        await c.finish(1, { kind: 'main-focus', headSha, files: mainFailureFiles, outcome, ...over } as unknown as VerifyRunResult);
        await c.flush(); await c.svc.tick(); await c.runTimers(); await c.flush();
      };

      it('green there ends the doubt: no repeat of the whole check, and no head is called green by it', async () => {
        const c = await failedOnce();
        expect(c.svc.mainHealth()).toMatchObject({ state: 'main-suspect', redHead: HEAD, reason: 'first-failure' });
        expect(input(c, 1)).toMatchObject({ headSha: NEXT, mainFailureFiles: [FILE] });
        const before = c.svc.mainHealth().lastGreenHead;
        await answer(c, 'passed');
        expect(c.svc.mainHealth()).toMatchObject({ state: 'healthy', redHead: null, lastGreenHead: before });
        expect(c.spawned).toHaveLength(2);
        expect((c.svc as unknown as { health: { unverifiedAge(): { oldestUnverifiedAt: number | null } } }).health.unverifiedAge().oldestUnverifiedAt).not.toBeNull();
        expect(auditsOf(c.stateDir).filter((e) => e.event === 'main-failed-files-result')).toMatchObject([{ failedHead: HEAD, headSha: NEXT, files: [FILE], outcome: 'passed', ended: true }]);
        c.svc.shutdown();
      });

      it.each<[string, 'passed' | 'failed' | 'inconclusive', Record<string, unknown>]>([
        ['red', 'failed', {}],
        ['no clear answer', 'inconclusive', {}],
        ['green for other files than asked', 'passed', { files: ['tests/unit/other.test.ts'] }],
      ])('%s: the whole check is repeated on the old head, as before', async (_name, outcome, over) => {
        const c = await failedOnce();
        await answer(c, outcome, over);
        expect(c.svc.mainHealth()).toMatchObject({ state: 'main-suspect', redHead: HEAD });
        expect(input(c, 2).headSha).toBe(HEAD);
        expect(input(c, 2)).not.toHaveProperty('mainFailureFiles');
        await mainRun(c, 2, 'failure');
        expect(c.svc.mainHealth()).toMatchObject({ state: 'main-red', redHead: HEAD });
        c.svc.shutdown();
      });

      it('a full check of our own is due, and the clock brings it: the files are asked about all the same', async () => {
        const c = await failedOnce({ checkedHoursAgo: 20 });
        expect(input(c, 1)).toMatchObject({ headSha: NEXT, mainFailureFiles: [FILE] });
        await answer(c, 'passed');
        expect(c.svc.mainHealth()).toMatchObject({ state: 'healthy', redHead: null });
        expect(c.spawned).toHaveLength(2);
        c.svc.shutdown();
      });

      it('a full check of our own is due and no clock brings it: it is the whole repeat on the old head, and it starts again after a run without a result', async () => {
        const c = await failedOnce({ clock: false, checkedHoursAgo: 20 });
        expect(auditsOf(c.stateDir).filter((e) => e.event === 'main-failed-files-first')).toHaveLength(1);
        expect(input(c, 1).headSha).toBe(HEAD);
        expect(input(c, 1)).not.toHaveProperty('mainFailureFiles');
        await c.finish(1, { kind: 'requeue', reason: 'foreign-suite-at-start' } as unknown as VerifyRunResult);
        c.advance(30 * 60_000);
        await c.svc.tick(); await c.runTimers(); await c.flush();
        expect(c.spawned).toHaveLength(3);
        expect(input(c, 2).headSha).toBe(HEAD);
        await mainRun(c, 2, 'success');
        expect(c.svc.mainHealth()).toMatchObject({ state: 'healthy', redHead: null });
        c.svc.shutdown();
      });

      it.each<[string, Parameters<typeof failedOnce>[0]]>([
        ['main has not moved on', { newest: HEAD }],
        ['a file did not run at all', { reasons: ['lane-failed:unit:1', `file-failed:${FILE}:1`, 'file-not-run:tests/e2e/x.test.ts'] }],
        ['another kind of test failed without naming a file', { reasons: ['lane-failed:unit:1', `file-failed:${FILE}:1`, 'lane-failed:e2e:1'] }],
        ['more than five files failed', { files: Array.from({ length: 6 }, (_, i) => `tests/unit/broken${i}.test.ts`) }],
      ])('is not asked when %s', async (_name, how) => {
        const c = await failedOnce(how);
        expect(input(c, 1).headSha).toBe(HEAD);
        expect(input(c, 1)).not.toHaveProperty('mainFailureFiles');
        c.svc.shutdown();
      });
    });

    async function localConfirmation(known = true) {
      const c = coordinator();
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true }));
      for (const pr of [1, 2]) {
        Object.assign(c.views[pr], { title: 'ordinary change', body: '', files: known ? [{ path: 'src/other.ts' }] : null });
      }
      let busy = true;
      c.peer.client.status = async () => ({ inFlight: null, slotBusy: busy, verifierVersion: '1.0.0', policyHash: POLICY, signerKeyHash: PEER_KEY_HASH });
      c.svc.noteMainHead(HEAD);
      await c.runTimers();
      c.seams.baseHead = async () => HEAD;
      await c.svc.request(1);
      await c.svc.request(2);
      await mainRun(c, 0, 'failure');
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.snapshot().inFlight).toMatchObject({ kind: 'main', headSha: HEAD });
      expect(c.svc.mainRedHold()?.heldPrs).toEqual([1, 2]);
      expect(c.peer.runs()).toHaveLength(0);
      busy = false;
      c.advance(PEER_LIMITS.statusMs + 1);
      return c;
    }

    it.each(['queued', 'fresh', 'empty', 'capped', 'malformed'] as const)('requires known file evidence (%s)', async how => {
      const c = await localConfirmation(how !== 'queued');
      for (const pr of [1, 2]) {
        c.views[pr].files = how === 'queued' ? [{ path: 'src/other.ts' }] : how === 'fresh' ? null
          : how === 'empty' ? [] : how === 'malformed' ? [{ path: '' }]
          : Array.from({ length: 100 }, (_, i) => ({ path: `src/${i}.ts` }));
      }
      await c.svc.tick();
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(0);
      expect(c.svc.mainRedHold()?.heldPrs).toEqual([1, 2]);
      c.svc.shutdown();
    });

    it.each(['files', 'title', 'body'] as const)('returns a repair discovered in fresh %s to normal selection', async field => {
      const c = await localConfirmation();
      const file = 'tests/unit/broken.test.ts';
      if (field === 'files') c.views[1].files = [{ path: file }];
      else c.views[1][field] = 'Fix ' + file;
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.mainRedHold()?.repairPrs).toContain(1);
      expect(c.peer.runs().some(r => r.confirmationFull || r.pr !== 1)).toBe(false);
      expect(JSON.parse(fs.readFileSync(path.join(c.stateDir, 'state/local-verify/main-failure.json'), 'utf8')).spent).toBeUndefined();
      c.svc.shutdown();
    });

    it('imports the signed full result on the new live main while confirming the earlier failure', async () => {
      const c = await localConfirmation();
      const live = sha('f');
      expect(c.svc.snapshot().queue.find(q => q.pr === 1)?.baseSha).toBe(HEAD);
      c.seams.baseHead = async () => live;
      c.svc.noteMainHead(live);
      await c.svc.tick();
      await c.runTimers();
      expect(c.peer.runs()).toMatchObject([{ pr: 1, baseSha: live, confirmationFull: true }]);
      const req = c.peer.runs()[0];
      const lanes: LocalVerifyRecord['lanes'] = (['unit', 'integration', 'e2e'] as const)
        .map(name => ({ ...record().lanes[0], name }));
      const result = record({ baseSha: live, lanes, startedAt: new Date(c.now()).toISOString(),
        attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
      c.peer.setResult(() => ({ state: 'done', record: result }));
      c.advance(PEER_LIMITS.pollMs + 1);
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.getRecord(1, sha('a'), 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1', baseSha: live, lanes });
      expect(c.svc.snapshot().inFlight).toMatchObject({ kind: 'main', headSha: HEAD });
      expect(c.peer.runs()).toHaveLength(1);
      c.svc.shutdown();
    });

    it('keeps the confirming run pinned while the preferred peer holds the one full attempt', async () => {
      const c = await localConfirmation();
      await c.svc.tick();
      await c.runTimers();
      expect(c.peer.runs()).toMatchObject([{ pr: 1, confirmationFull: true, baseSha: HEAD }]);
      expect(c.svc.mainRedHold()?.heldPrs).toEqual([2]);
      expect(c.svc.mainRedHold()?.detail).toContain('#1 was accepted by the peer');
      expect(c.svc.snapshot().inFlight).toMatchObject({ kind: 'main', headSha: HEAD });
      expect(c.svc.snapshot().queue.find(q => q.pr === 1)?.held).toBeUndefined();
      c.svc.shutdown();
    });

    it.each([true, false])('does not restore a spare on another boot (spent %s)', async spent => {
      const c = await localConfirmation();
      if (spent) {
        c.peer.setRun(() => ({ ok: false, reason: 'peer-busy' }));
        await c.svc.tick();
        await c.runTimers();
        expect(c.peer.runs()).toHaveLength(1);
      }
      c.svc.shutdown();
      const h = harness({ stateDir: c.stateDir, views: c.views });
      const other = fakePeer();
      h.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true }));
      h.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }], client: other.client,
        lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' }, keyLookupFactory: pinnedPeerKeys });
      h.seams.baseHead = async () => HEAD;
      await h.svc.boot();
      h.svc.noteMainHead(HEAD);
      await h.svc.tick();
      await h.runTimers();
      expect(h.svc.mainRedHold()?.heldPrs).toEqual([1, 2]);
      if (spent) expect(h.svc.mainRedHold()?.detail).toContain('spent on #1');
      expect(other.runs()).toHaveLength(0);
      h.svc.shutdown();
    });

    it.each(['refused', 'unanswered'])('spends the only offer before sending (%s)', async response => {
      const c = await localConfirmation();
      c.peer.setRun(() => response === 'unanswered' ? null : { ok: false, reason: 'peer-busy' });
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.mainRedHold()?.detail).toContain(response === 'unanswered' ? 'unconfirmed' : 'spent on #1');
      c.advance(PEER_LIMITS.pollMs + 1);
      for (let i = 0; i < 3; i++) {
        await c.svc.tick();
        await c.runTimers();
        c.advance(PEER_LIMITS.statusMs + 1);
      }
      expect(c.peer.runs()).toMatchObject([{ pr: 1, confirmationFull: true, baseSha: HEAD }]);
      expect(c.peer.queueAtSend()).toMatchObject({ entries: expect.arrayContaining([
        expect.objectContaining({ remote: expect.objectContaining({ dispatched: expect.objectContaining({ confirmationFull: true }) }) }),
      ]) });
      expect(JSON.parse(fs.readFileSync(path.join(c.stateDir, 'state/local-verify/main-failure.json'), 'utf8')).spent).toBe(1);
      expect(c.svc.mainRedHold()?.detail).toContain(response === 'unanswered' ? 'accepted by the peer' : 'spent on #1');
      c.svc.shutdown();
    });

    it.each(['repair', 'base', 'lease', 'closed', 'red'] as const)('refuses the spare if %s changes during refresh', async reason => {
      const c = await localConfirmation();
      let changed = false;
      c.seams.isPrOpen = async () => {
        if (!changed) {
          changed = true;
          if (reason === 'repair') {
            c.views[3] = view({ headRefOid: sha('e'), files: [{ path: 'tests/unit/broken.test.ts' }] });
            await c.svc.request(3);
          }
          if (reason === 'lease') c.setEpoch(8);
          if (reason === 'base') c.svc.noteMainHead(sha('f'));
          if (reason === 'red') await mainRun(c, 1, 'failure');
        }
        return reason !== 'closed';
      };
      await c.svc.tick();
      await c.runTimers();
      expect(changed).toBe(true);
      expect(c.peer.runs().filter(r => r.pr === 1 || r.pr === 2)).toHaveLength(0);
      if (reason === 'red') expect(c.svc.mainHealth().state).toBe('main-red');
      if (reason === 'repair') expect(c.svc.mainRedHold()?.repairPrs).toContain(3);
      c.svc.shutdown();
    });

    it('a coordinator with no local anchor (fresh lease holder) never sends main to a peer', async () => {
      const c = coordinator({ mainOnPeers: true, noAnchor: true });
      c.setForeignHolders([9001]);
      c.svc.noteMainHead(HEAD);
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(0);
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => !!e.remote)).toEqual([false]);
    });

    it('peer greens alone never carry main past 6 h after the first merge this machine has not verified', async () => {
      const { c } = await peerGreen();
      const pass = async (steps: number) => { for (let i = 0; i < steps; i++) { c.advance(50 * 60_000); await c.svc.tick(); await c.flush(); } };
      await pass(7);
      expect(c.svc.mainHealth().state).toBe('healthy');
      await pass(1);
      expect(c.svc.mainHealth().state).toBe('main-suspect');
    });

    it('past the refresh age the coordinator queues its own check of a head a peer already called green', async () => {
      const { c } = await peerGreen();
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => [e.headSha, !!e.remote])).toEqual([[HEAD, false]]);
      expect(auditsOf(c.stateDir).some((e) => e.event === 'main-local-corroboration')).toBe(true);
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      expect(JSON.parse(fs.readFileSync(c.spawned[0]!.inputPath, 'utf-8'))).toMatchObject({ kind: 'main', headSha: HEAD });
      await mainRun(c, 0, 'success');
      await c.flush();
      expect(trustOf(c.stateDir)).toMatchObject({ anchor: { head: HEAD }, notLocallyVerifiedAt: null });
    });

    it('mainCheckByClock on: no own check by day, then the daily one stays here and never goes to a peer', async () => {
      const { c } = await peerGreen();
      c.svc.setMainCheckByClock(() => true);
      const seen = trustOf(c.stateDir).notLocallyVerifiedAt as number;
      const night = new Date(seen); night.setHours(2, 0, 0, 0); if (night.getTime() <= seen) night.setDate(night.getDate() + 1);
      const mains = () => c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => [e.headSha, !!e.remote]);
      c.advance(night.getTime() - 60_000 - c.now()); await c.svc.tick(); await c.flush();
      expect(mains()).toEqual([]);
      expect(c.svc.mainHealth().state).toBe('healthy');
      c.advance(2 * 60_000); await c.svc.tick();
      expect(mains()).toEqual([[HEAD, false]]);
      c.setForeignHolders([]); await c.svc.tick(); await c.runTimers();
      expect(JSON.parse(fs.readFileSync(c.spawned[0]!.inputPath, 'utf-8'))).toMatchObject({ kind: 'main', headSha: HEAD });
    });

    describe('a landing no complete run has seen together with the one before it', () => {
      const MIN = 60_000;
      /** Main is green, nothing waits, and the landing of #7 is on it, handed over just now. */
      async function landed() {
        const { c } = await peerGreen();
        c.peer.setResult(() => ({ state: 'running' })); // its green was for that one run; the next ones are under way until a case says so
        c.views[7] = view({ headRefOid: sha('7') });
        c.seams.landingOf = async () => ({ state: 'merged', sha: HEAD });
        c.seams.mergedPrOnMain = async (pr, main) => pr === 7 && main === HEAD;
        const trust = (c.svc as unknown as { trust(): { openSurvivors?: number[] | null; survivorLandings?: Record<string, { at: number; mainSha: string | null }> } }).trust();
        const land = (at = c.now(), mainSha: string | null = HEAD) => { trust.openSurvivors = [7]; trust.survivorLandings = { 7: { at, mainSha } }; };
        land();
        const wait = async (minutes: number) => { c.advance(minutes * MIN); await c.svc.tick(); await c.runTimers(); };
        const mainRuns = () => auditsOf(c.stateDir).filter((e) => e.event === 'main-landing-proof').length;
        return { c, trust, land, wait, mainRuns };
      }

      it('gets one run of main after ten minutes, on the other machine too, and a green one takes it off the list', async () => {
        const { c, trust, wait, mainRuns } = await landed();
        await wait(9);
        expect(mainRuns()).toBe(0);
        await wait(1);
        await wait(1);
        expect(mainRuns()).toBe(1);
        const sent = c.peer.runs().filter((r) => r.kind === 'main');
        expect(sent.map((r) => r.headSha)).toEqual([HEAD, HEAD]); // the first one is the green before the landing
        const lanes = LANES.filter((l) => l.gating).map((l) => ({ ...record().lanes[0]!, name: l.name }));
        const at = (minutes: number) => new Date(c.now() + minutes * MIN).toISOString();
        const done = mainRecord(sent[1]!, { lanes, startedAt: at(0), finishedAt: at(1) });
        c.peer.setResult((id) => (id === sent[1]!.attemptId ? { state: 'done', record: done } : { state: 'running' }));
        await wait(2);
        expect(trust.openSurvivors).toEqual([]);
        await wait(60);
        expect(mainRuns()).toBe(1);
      });

      it('by day starts on no machine: GitHub\'s next green run over it takes it off the list', async () => {
        const { c, trust, land, wait, mainRuns } = await landed();
        c.svc.setMainCheckByClock(() => true);
        const day = new Date(c.now()); day.setDate(day.getDate() + 1); day.setHours(10, 0, 0, 0);
        const seen = (trust as { notLocallyVerifiedAt?: number | null });
        c.advance(day.getTime() - c.now());
        let run = { id: 1, sha: sha('3'), red: false, at: c.now() }; // the newest full answer is about an older commit
        c.seams.hostMainRun = async () => run;
        trust.openSurvivors = [];
        seen.notLocallyVerifiedAt = c.now();
        await wait(0); // GitHub is read every five minutes
        land();
        c.setForeignHolders([]);
        const before = [c.peer.runs().length, c.spawned.length];
        await wait(11);
        await wait(30);
        expect(mainRuns()).toBe(1);
        expect([c.peer.runs().length, c.spawned.length]).toEqual(before);
        expect(trust.openSurvivors).toEqual([7]);
        run = { id: 2, sha: HEAD, red: false, at: c.now() };
        await wait(5);
        await wait(1);
        expect(trust.openSurvivors).toEqual([]);
        expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main')).toEqual([]);
        expect([c.peer.runs().length, c.spawned.length]).toEqual(before);
      });

      it('by day a third landing meanwhile: a green run over the pair settles the pair, and the proof of the third goes on waiting', async () => {
        const { c, trust, land, wait, mainRuns } = await landed();
        c.svc.setMainCheckByClock(() => true);
        const day = new Date(c.now()); day.setDate(day.getDate() + 1); day.setHours(10, 0, 0, 0);
        c.advance(day.getTime() - c.now());
        const third = sha('9');
        let run = { id: 1, sha: sha('3'), red: false, at: c.now() };
        c.seams.hostMainRun = async () => run;
        c.seams.compareMainHeads = async (from, to) => from === to || (from === HEAD && to === third);
        trust.openSurvivors = [];
        (trust as { notLocallyVerifiedAt?: number | null }).notLocallyVerifiedAt = c.now();
        await wait(0);
        land();
        c.setForeignHolders([]);
        const before = [c.peer.runs().length, c.spawned.length];
        await wait(11);
        expect(mainRuns()).toBe(1);
        const p = c.svc as unknown as { enqueueMain(sha: string, why: 'head-changed'): void; mainObs: { head: string | null } };
        p.mainObs.head = third;
        p.enqueueMain(third, 'head-changed');
        const waiting = () => c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => e.headSha);
        expect(waiting()).toEqual([third]);
        expect(trust.openSurvivors).toEqual([7]);
        run = { id: 2, sha: HEAD, red: false, at: c.now() };
        await wait(5);
        await wait(1);
        expect(trust.openSurvivors).toEqual([]);
        expect(waiting()).toEqual([third]);
        expect(c.svc.mainHealth().lastGreenHead).toBe(HEAD); // the third landing counts as seen by nobody
        run = { id: 3, sha: third, red: false, at: c.now() };
        await wait(5);
        await wait(1);
        expect(waiting()).toEqual([]);
        expect([c.peer.runs().length, c.spawned.length]).toEqual(before);
      });

      it.each([['answers', false], ['is away', true]] as const)('goes to the machine changes are kept for although both are free, also with main\'s own check two hours old; that machine %s', async (_what, away) => {
        const { c, trust, wait, mainRuns } = await landed();
        c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true }));
        Object.assign(trust, { notLocallyVerifiedAt: c.now() - 120 * MIN });
        c.setForeignHolders([]);
        if (away) c.peer.setStatus(null);
        const before = [c.peer.runs().length, c.spawned.length];
        const started = () => [c.peer.runs().length - before[0]!, c.spawned.length - before[1]!];
        await wait(10);
        await wait(1);
        expect(mainRuns()).toBe(1);
        expect(started()).toEqual(away ? [0, 0] : [1, 0]);
        await wait(18);
        expect(started()).toEqual(away ? [0, 0] : [1, 0]);
        await wait(2); // twenty minutes in the line: this machine takes it, once
        await wait(1);
        expect(started()).toEqual(away ? [0, 1] : [1, 0]);
        expect(mainRuns()).toBe(1);
      });

      it('waits for a complete run that began after the landing, and not for one that began before it', async () => {
        const { c, land, wait, mainRuns } = await landed();
        await wait(1);
        await c.svc.request(1);
        await c.runTimers(); // it goes to the other machine now, one minute after the landing
        expect(c.peer.runs().at(-1)).toMatchObject({ pr: 1 });
        await wait(24);
        expect(mainRuns()).toBe(0);
        land(c.now());
        await wait(10);
        expect(mainRuns()).toBe(1);
      });

      it.each([
        ['ten minutes more for a change that waits', 'src/other.ts', 0],
        ['not at all for a change of documents only, whose run is short', 'docs/other.md', 1],
      ] as const)('waits %s', async (_what, file, atTen) => {
        const { c, wait, mainRuns } = await landed();
        c.svc.setShortRunTestsDocs(() => 'on');
        c.views[1] = { ...c.views[1]!, files: [{ path: file }] };
        c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: true, signerKeyHash: PEER_KEY_HASH });
        await c.svc.request(1); // both machines are busy: it stays in the line
        await wait(10);
        expect(mainRuns()).toBe(atTen);
        await wait(10);
        expect(mainRuns()).toBe(1);
      });

      // 28 Dec 2026: the change behind the landing was green on a main that held it, but GitHub's answer came
      // 1.3 seconds after this machine had begun to test the whole of main once more.
      it.each([
        ['is the proof when its main held the landing', { holds: true }, 0],
        ['is none when its main did not hold it', { holds: false }, 1],
        ['is none when it is red', { holds: true, outcome: 'failure' }, 1],
        ['is none when GitHub cannot say what became of the landing', { holds: true, unread: true }, 1],
        ['is none when GitHub does not answer for twenty minutes', { holds: true, silent: true }, 1],
      ] as const)('a complete run that began after the landing and has ended %s', async (_what, run, runsOfMain) => {
        const o: { holds: boolean; outcome?: 'failure'; unread?: boolean; silent?: boolean } = run;
        const { c, trust, wait, mainRuns } = await landed();
        let answer = (): void => {};
        const asked = new Promise<void>((resolve) => { answer = resolve; });
        c.seams.landingOf = async () => { await asked; return o.unread ? null : { state: 'merged', sha: HEAD }; };
        await wait(1);
        await c.svc.request(1);
        await c.runTimers();
        const sent = c.peer.runs().at(-1)!;
        expect(sent).toMatchObject({ pr: 1 });
        c.seams.mergedPrOnMain = async (pr, main) => o.holds && pr === 7 && main === sent.baseSha;
        await wait(10);
        expect(mainRuns()).toBe(0); // it is still under way
        const lanes = LANES.filter((l) => l.gating).map((l) => ({ ...record().lanes[0]!, name: l.name }));
        const at = (minutes: number) => new Date(c.now() + minutes * MIN).toISOString();
        const done = record({
          pr: sent.pr, headSha: sent.headSha, baseSha: sent.baseSha, lanes, startedAt: at(-9), finishedAt: at(0),
          attempt: { id: sent.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, ...(o.outcome ? { outcome: o.outcome } : {}),
        });
        c.peer.setResult((id) => (id === sent.attemptId ? { state: 'done', record: done } : { state: 'running' }));
        await wait(1);
        await wait(1);
        expect(c.svc.getRecord(1, sent.headSha, 'main')).toMatchObject({ outcome: o.outcome ?? 'success' });
        expect(mainRuns()).toBe(o.outcome ? 1 : 0); // a green one: GitHub is asked first
        if (!o.silent) answer();
        await c.flush();
        await wait(1);
        if (o.silent) {
          expect(mainRuns()).toBe(0);
          await wait(6);
        }
        expect(mainRuns()).toBe(runsOfMain);
        expect(trust.openSurvivors).toEqual(runsOfMain ? [7] : []);
        await wait(60);
        expect(mainRuns()).toBe(runsOfMain);
      });

      it('starts nothing while the landing\'s commit is not named or the list cannot be read, and writes the second down once', async () => {
        const { c, trust, land, wait, mainRuns } = await landed();
        land(c.now(), null);
        c.seams.landingOf = async () => null;
        await wait(30);
        trust.openSurvivors = null;
        await wait(30);
        await wait(1);
        expect(mainRuns()).toBe(0);
        expect(auditsOf(c.stateDir).filter((e) => e.event === 'main-landing-proof-unreadable')).toHaveLength(1);
      });
    });

    it('this machine\'s own red on the head a peer called green quarantines that peer and, with no third machine, tells the owner', async () => {
      const { c } = await peerGreen();
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      c.seams.readMainForDispatch = async () => sha('e');
      await mainRun(c, 0, 'failure'); // first strike: suspect, rerun queued
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      expect(JSON.parse(fs.readFileSync(c.spawned[1]!.inputPath, 'utf-8')))
        .toMatchObject({ kind: 'main', headSha: HEAD, baseSha: HEAD });
      await mainRun(c, 1, 'failure'); // second strike: red
      await c.flush();
      expect(c.svc.mainHealth().state).toBe('main-red');
      expect(Object.keys(trustOf(c.stateDir).quarantine)).toEqual(['peer1']);
      expect(c.signals).toContain('local-verify:peer-main-disagreement:peer1');
      // The owner clears it.
      expect(c.svc.clearMainQuarantine('peer1', 'owner')).toEqual({ cleared: true });
      expect(trustOf(c.stateDir).quarantine).toEqual({});
    });

    it('when two peers called the same red head green, both are kept off main and the second is told to the owner at once', async () => {
      const { c } = await peerGreen();
      const t = (c.svc as unknown as { trust(): { peerMainGreens: Array<Record<string, unknown>> } }).trust();
      const g = t.peerMainGreens[0]!;
      t.peerMainGreens.push({ ...g, peer: 'peer2' });
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 0, 'failure');
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 1, 'failure');
      await c.flush();
      expect(Object.keys(trustOf(c.stateDir).quarantine).sort()).toEqual(['peer1', 'peer2']);
      expect(c.signals).toContain('local-verify:peer-main-disagreement:peer2');
    });

    // CMT-2085 D2b: an arbiter always runs at scale 1, so a scaled peer is never one.
    it('a peer with deadlineScale 2 is never chosen as arbiter: no arbitration is sent and the owner is told', async () => {
      const { c } = await peerGreen();
      c.peer.signAs('self');
      c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }, { machineId: 'peer2', url: 'http://peer2:4042', deadlineScale: 2 }] });
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 0, 'failure');
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 1, 'failure');
      await c.flush();
      expect(c.peer.runs().filter((r) => r.kind === 'main-arbitration')).toHaveLength(0);
      expect(c.signals).toContain('local-verify:peer-main-disagreement:peer1');
    });

    // Planned gaps: an arbitration is a full main run, so a gap on the arbiter that holds main keeps it from arbitrating.
    it.each([[true, 0], [false, 1]] as const)('an arbiter inside a planned gap that holds main: %s -> %i arbitration(s) sent', async (holdsMain, sent) => {
      const { c } = await peerGreen();
      c.peer.signAs('self');
      c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }, { machineId: 'peer2', url: 'http://peer2:4042' }] });
      // A live window on peer2 for the whole test; it holds main only when holdsMain is true.
      c.seams.plannedGapAdmission = (q) => (q.machine === 'peer2' && (!q.isMain || holdsMain)
        ? { blocked: true, gapId: 'PG-arb', phase: 'window', startAt: new Date(c.now() - 60_000).toISOString(), endAt: new Date(c.now() + 10 * H).toISOString(), purpose: 'install' }
        : { blocked: false });
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 0, 'failure');
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 1, 'failure');
      await c.flush();
      expect(c.peer.runs().filter((r) => r.kind === 'main-arbitration')).toHaveLength(sent);
      if (sent === 0) {
        // The one-shot behaviour is kept: no arbiter, so the owner is told once, and the episode is marked arbitrated.
        expect(c.signals).toContain('local-verify:peer-main-disagreement:peer1');
        expect((trustOf(c.stateDir).quarantine['peer1'] as { arbitrated?: boolean }).arbitrated).toBe(true);
      }
    });

    // Throughput's condition on amendment 1: a peer admitted only by its busy opt-in never arbitrates.
    it.each([
      ['machine-busy', true, 0], ['machine-busy-cpu', true, 0], ['load-unknown', true, 0],
      // Worse than busy must not read as better: the opt-in never waives these.
      ['machine-saturated', true, 0], ['memory-pressure', true, 0], ['not-in-pool', true, 0], ['machine-too-small', true, 0], ['machine-offline', true, 0],
      ['fits', true, 1], // opted in but measured with room: still an arbiter
      ['machine-busy', false, 1], // no opt-in: arbiter choice is unchanged
    ] as const)('arbiter whose fit reads %s, opt-in %s: %i arbitration(s) sent', async (reason, optIn, sent) => {
      const { c } = await peerGreen();
      c.peer.signAs('self');
      c.svc.setPeerWiring({
        peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }, { machineId: 'peer2', url: 'http://peer2:4042', ...(optIn ? { takesWorkWhenBusy: true } : {}) }],
        peerFit: (id) => (id === 'peer2' && reason !== 'fits' ? { eligible: false, reason, score: 4 } : { eligible: true, reason: 'fits', score: 0.2 }),
      });
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 0, 'failure');
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 1, 'failure');
      await c.flush();
      expect(c.peer.runs().filter((r) => r.kind === 'main-arbitration')).toHaveLength(sent);
    });

    it.each([[true, 0], [false, 1]] as const)('an arbiter that fits when chosen; busy when sent: %s -> %i arbitration(s) sent', async (turnsBusy, sent) => {
      const { c } = await peerGreen();
      c.peer.signAs('self');
      let reads = 0;
      c.svc.setPeerWiring({
        peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }, { machineId: 'peer2', url: 'http://peer2:4042', takesWorkWhenBusy: true }],
        // Counts only peer2's reads made once the arbitration has begun; the first is the candidate filter.
        peerFit: (id) => {
          const q = trustOf(c.stateDir).quarantine['peer1'] as { arbitrated?: boolean } | undefined;
          if (id === 'peer2' && q?.arbitrated && ++reads > 1 && turnsBusy) return { eligible: false, reason: 'machine-busy', score: 4 };
          return { eligible: true, reason: 'fits', score: 0.2 };
        },
      });
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 0, 'failure');
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 1, 'failure');
      await c.flush();
      expect(reads).toBeGreaterThanOrEqual(2);
      expect(c.peer.runs().filter((r) => r.kind === 'main-arbitration')).toHaveLength(sent);
    });

    it('an arbitration past its bound is cancelled on the arbiter (CMT-2085 D2b)', async () => {
      const { c } = await peerGreen();
      c.peer.signAs('self');
      c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }, { machineId: 'peer2', url: 'http://peer2:4042' }] });
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 0, 'failure');
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 1, 'failure');
      await c.flush();
      const arb = c.peer.runs().find((r) => r.kind === 'main-arbitration');
      expect(arb).toBeTruthy();
      c.peer.setResult(() => ({ state: 'running' }));
      c.advance(PEER_LIMITS.maxRunMs + 60_000);
      await c.svc.tick();
      await c.flush();
      expect(c.peer.calls.filter((x) => x.kind === 'cancel').map((x) => x.arg)).toContain(arb!.attemptId);
    });

    it('a third machine\'s green on the same head lifts the quarantine without telling the owner, and never touches main health', async () => {
      const { c } = await peerGreen();
      c.peer.signAs('self');
      c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }, { machineId: 'peer2', url: 'http://peer2:4042' }] });
      c.advance(4 * H + 60_000);
      await c.svc.tick();
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 0, 'failure');
      await c.flush();
      await c.svc.tick();
      await c.runTimers();
      await mainRun(c, 1, 'failure');
      await c.flush();
      expect(Object.keys(trustOf(c.stateDir).quarantine)).toEqual(['peer1']);
      const arb = c.peer.runs().find((r) => r.kind === 'main-arbitration');
      expect(arb).toMatchObject({ pr: 0, headSha: HEAD, baseSha: HEAD });
      // The arbitration answer names flaky tests: it settles the disagreement and reaches no flaky history (never main evidence).
      c.peer.setResult((id) => (id === arb!.attemptId ? { state: 'done', record: record({ pr: 0, kind: 'main', headSha: HEAD, baseSha: HEAD, machineId: 'peer2',
        attempt: { id: arb!.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
        flakyRetried: [{ file: 'tests/unit/arb.test.ts', lane: 'unit', firstMessage: 'boom', failedTests: ['s flaky'], failedTestsTotal: 1, soloPassedByName: ['s flaky'], testSetHash: 'ab'.repeat(32) }] as never }) } : { state: 'running' }));
      await c.svc.tick();
      await c.flush();
      const histFile = path.join(c.stateDir, 'state', 'local-verify', 'flaky-history.json');
      const histFiles = fs.existsSync(histFile) ? (JSON.parse(fs.readFileSync(histFile, 'utf-8')) as { files: Record<string, unknown> }).files : {};
      expect(histFiles['tests/unit/arb.test.ts']).toBeUndefined();
      expect(Object.keys(c.svc.flakyFiles())).not.toContain('tests/unit/arb.test.ts');
      expect(trustOf(c.stateDir).quarantine).toEqual({});
      expect(c.signals).not.toContain('local-verify:peer-main-disagreement:peer1');
      expect(c.svc.mainHealth().state).toBe('main-red'); // the coordinator's own red stands
    });

    it('a restart while holding (epoch + 1) keeps the anchor; an epoch gap of 2 (another holder in between) resets it', async () => {
      const c = coordinator({ mainOnPeers: true });
      await c.svc.tick();
      c.setEpoch(8);
      await c.svc.tick();
      expect(trustOf(c.stateDir).anchor).not.toBeNull();
      c.setEpoch(10);
      await c.svc.tick();
      expect(trustOf(c.stateDir).anchor).toBeNull();
      expect(auditsOf(c.stateDir).some((e) => e.event === 'peer-trust-holding-lost')).toBe(true);
    });
  });

  describe('the request and the record (pure)', () => {
    it('accepts a main request only in its exact shape', () => {
      expect(parsePeerRunRequest(mainReq())).not.toBeNull();
      expect(parsePeerRunRequest(mainReq({ pr: 1 }))).toBeNull();
      expect(parsePeerRunRequest(mainReq({ baseSha: sha('b') }))).toBeNull();
      expect(parsePeerRunRequest(mainReq({ baseRefName: 'release' }))).toBeNull();
      expect(parsePeerRunRequest(mainReq({ preflightRediscoverable: true }))).toBeNull();
      expect(parsePeerRunRequest(mainReq({ isolation: { allowed: true, notCleanOnGreenMain: [] } }))).toBeNull();
      expect(parsePeerRunRequest({ ...mainReq(), kind: 'other' })).toBeNull();
      // A PR request still needs a real PR number, with or without the new key.
      expect(parsePeerRunRequest(runReq({ pr: 0 }))).toBeNull();
      expect(parsePeerRunRequest(runReq())).not.toBeNull();
    });
    it('imports a main record only for a main dispatch, and a PR record only for a PR dispatch', () => {
      const ctx = { repo: REPO, verifierVersion: '1.0.0', policyHash: POLICY, holdsLease: true, leaseEpoch: 7, coordinatorMachineId: 'coord' };
      const m = marker({ dispatched: { pr: 0, headSha: HEAD, baseSha: HEAD, baseRefName: 'main', verifierVersion: '1.0.0', policyHash: POLICY, kind: 'main' } });
      const rec = mainRecord(mainReq());
      expect(importRefusal(rec, m, ctx)).toBeNull();
      expect(importRefusal({ ...rec, attempt: undefined }, m, ctx)).toBe('no-attempt');
      expect(importRefusal(record({ attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 } }), m, ctx)).toBe('wrong-kind');
      expect(importRefusal(rec, marker(), ctx)).toBe('wrong-kind');
    });
    it('bounds and shape-checks the failure detail a peer sends with a red main', () => {
      expect(parsePeerMainRun(undefined)).toBeUndefined();
      expect(parsePeerMainRun({ reasons: [], failures: [] })).toBeUndefined();
      const many = Array.from({ length: 80 }, (_, i) => ({ file: `tests/unit/f${i}.test.ts`, lane: 'unit', failed: 1, message: 'x'.repeat(5000) }));
      const run = parsePeerMainRun({ reasons: ['unit lane failed', 7, ''], failures: [...many, { file: 5 }, null, { file: '' }] })!;
      expect(run.reasons).toEqual(['unit lane failed']);
      expect(run.failures).toHaveLength(30);
      expect(run.failures[0]).toEqual({ file: 'tests/unit/f0.test.ts', lane: 'unit', failed: 1, message: 'x'.repeat(2000) });
    });
  });

  describe('coordinator', () => {
    it('hands a waiting main verify to an idle peer when its own slot is taken, with the reservation saved before the send', async () => {
      const { c, req } = await mainOnPeer();
      expect(c.spawned).toHaveLength(0);
      expect(req).toMatchObject({ pr: 0, kind: 'main', headSha: HEAD, baseSha: HEAD, baseRefName: 'main', coordinatorMachineId: 'coord' });
      expect(req.isolation).toBeUndefined(); // a main verify has no isolation input
      const atSend = c.peer.queueAtSend() as { entries: Array<{ kind?: string; pr: number; remote?: { attemptId: string; state: string; dispatched: { kind?: string } } }> };
      expect(atSend.entries).toEqual([expect.objectContaining({ kind: 'main', pr: 0, remote: expect.objectContaining({ attemptId: req.attemptId, state: 'sending', dispatched: expect.objectContaining({ kind: 'main' }) }) })]);
      expect(c.svc.mainHealth()).toMatchObject({ mainInFlight: HEAD, pendingMainHead: null });
    });

    it.each([44, 45])('reserves local main at the independent clock boundary (%i minutes)', async minutes => {
      const c = coordinator({ mainOnPeers: true, watermark: KNOWN_AGE });
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true }));
      try {
        c.setForeignHolders([9001]);
        c.svc.noteMainHead(HEAD);
        c.advance(minutes * 60_000);
        await c.runTimers();
        expect(c.peer.runs().map(r => r.kind)).toEqual(minutes === 44 ? ['main'] : []);
        expect(c.spawned).toHaveLength(0);
        if (minutes === 45) {
          c.setForeignHolders([]);
          await c.svc.tick();
          await c.runTimers();
          expect(c.spawned).toHaveLength(1);
          expect(c.peer.runs()).toHaveLength(0);
        }
      } finally { c.svc.shutdown(); }
    });

    it('keeps reserved main local and queued until disk space can be confirmed at the minimum', async () => {
      const c = coordinator({ mainOnPeers: true, watermark: KNOWN_AGE });
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer: true }));
      let free: number | null = 99;
      c.seams.localStartDisk = { minimumKiB: 100, availableKiB: () => {
        if (free === null) throw new Error('space unreadable');
        return free;
      } };
      try {
        c.setForeignHolders([9001]);
        c.svc.noteMainHead(HEAD);
        c.advance(45 * 60_000);
        await c.runTimers();
        c.setForeignHolders([]);
        for (const sample of [99, null]) {
          free = sample;
          await c.svc.tick();
          await c.runTimers();
          expect(c.spawned).toHaveLength(0);
          expect(c.peer.runs()).toHaveLength(0);
          expect(c.svc.mainHealth().pendingMainHead).toBe(HEAD);
        }
        free = 100;
        await c.svc.tick();
        await c.runTimers();
        expect(c.spawned).toHaveLength(1);
        expect(c.peer.runs()).toHaveLength(0);
      } finally { c.svc.shutdown(); }
    });

    it('fair share holds on the peer too: a waiting PR goes first until main is due, then main goes', async () => {
      const early = coordinator({ mainOnPeers: true, watermark: KNOWN_AGE });
      early.setForeignHolders([9001]);
      early.svc.noteMainHead(HEAD);
      await early.svc.request(1);
      await early.runTimers();
      expect(early.peer.runs().map((r) => r.pr)).toEqual([1]); // main not due: the PR takes the free peer

      const due = coordinator({ mainOnPeers: true, watermark: KNOWN_AGE });
      due.setForeignHolders([9001]);
      due.svc.noteMainHead(HEAD);
      await due.svc.request(1);
      due.advance(91 * 60_000); // past the fair-share window
      await due.runTimers();
      expect(due.peer.runs().map((r) => r.kind ?? r.pr)).toEqual(['main']);
      expect(due.svc.snapshot().queue.some((e) => e.pr === 1 && !e.remote)).toBe(true); // the PR keeps its place
    });

    it('holds a routine main on both dispatch paths during grace while a peer can still take a waiting PR', async () => {
      const c = coordinator({ mainOnPeers: true, watermark: KNOWN_AGE });
      c.svc.setRoutineMainDispatch(() => ({
        enabled: true, groupPr: 12, expectedReadyAt: '2026-10-21T12:01:00.000Z',
      }));
      try {
        c.svc.noteMainHead(HEAD);
        await c.runTimers();
        expect(fs.readFileSync(c.svc.auditPath, 'utf8')).toContain('"event":"routine-main-grace"');
        expect(c.spawned).toHaveLength(0);
        expect(c.peer.runs()).toHaveLength(0);
        expect(c.svc.mainHealth().pendingMainHead).toBe(HEAD);

        c.setForeignHolders([9001]);
        await c.svc.request(1);
        await c.runTimers();
        expect(c.peer.runs().map((run) => run.pr)).toEqual([1]);
        expect(c.svc.mainHealth().pendingMainHead).toBe(HEAD);
      } finally { c.svc.shutdown(); }
    });

    it.each(['free', 'busy', 'nominated-local'] as const)(
      'offers an ordinary ready change to the selected peer once (%s)',
      async (scenario) => {
        const c = coordinator();
        c.svc.setRoutineMainDispatch(() => ({
          enabled: true, preferredPeerMachineId: 'peer1', ...(scenario === 'nominated-local' ? { groupPr: 1 } : {}),
        }));
        if (scenario === 'busy') c.peer.setStatus({
          inFlight: null, slotBusy: true, verifierVersion: '1.0.0', policyHash: POLICY, signerKeyHash: PEER_KEY_HASH,
        });
        try {
          await c.svc.request(1);
          expect(c.spawned).toHaveLength(scenario === 'nominated-local' ? 1 : 0);
          await c.runTimers();
          expect(c.peer.runs().map((run) => run.pr)).toEqual(scenario === 'free' ? [1] : []);
          expect(c.spawned).toHaveLength(scenario === 'free' ? 0 : 1);
        } finally { c.svc.shutdown(); }
      },
    );

    it('keeps an independent peer change waiting while the nominated Studio change runs', async () => {
      const c = coordinator();
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, groupPr: 1, preferredPeerMachineId: 'peer1' }));
      try {
        await c.svc.request(1);
        expect(c.spawned).toHaveLength(1);
        await c.svc.request(2);
        await c.runTimers();
        expect(c.peer.runs()).toEqual([]);
        expect(c.svc.snapshot().queue).toEqual(expect.arrayContaining([
          expect.objectContaining({ pr: 2 }),
        ]));
      } finally { c.svc.shutdown(); }
    });

    it('keeps even a correctly pinned peer dependent waiting behind a Studio change', async () => {
      const c = coordinator({ watermark: { lastGreenHead: sha('b'), lastGreenAt: '2026-10-21T12:00:00.000Z' } });
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, groupPr: 1, preferredPeerMachineId: 'peer1' }));
      try {
        // Observe the base without triggering the separate startup-main run.
        c.svc.noteMainHead(sha('b'), false);
        await c.svc.request(1);
        await c.runTimers();
        expect(c.spawned).toHaveLength(1);
        expect(JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf8'))).toMatchObject({ pr: 1 });
        expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
        await c.runTimers();
        expect(c.peer.runs()).toEqual([]);
        expect(c.svc.stackedInfo()).toEqual([expect.objectContaining({ pr: 2, basePr: 1 })]);
      } finally { c.svc.shutdown(); }
    });

    it.each([false, true])('starts only a dependent pinned to the active peer attempt on the Studio (reservation %s)', async (reserveOrdinaryForPreferredPeer) => {
      const c = coordinator({ watermark: { lastGreenHead: sha('b'), lastGreenAt: '2026-10-21T12:00:00.000Z' } });
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1', reserveOrdinaryForPreferredPeer }));
      try {
        // Observe the base without triggering the separate startup-main run.
        c.svc.noteMainHead(sha('b'), false);
        await c.svc.request(1);
        await c.runTimers();
        expect(c.peer.runs().map((run) => run.pr)).toEqual([1]);
        await c.svc.request(3);
        await c.runTimers();
        expect(c.spawned).toHaveLength(0);
        expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
        await c.runTimers();
        expect(c.spawned).toHaveLength(1);
        expect(JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf8'))).toMatchObject({ pr: 2 });
        expect(c.peer.runs().map((run) => run.pr)).toEqual([1]);
      } finally { c.svc.shutdown(); }
    });

    it('falls back locally after the short offer expires during a status read', async () => {
      const c = coordinator();
      c.svc.setRoutineMainDispatch(() => ({ enabled: true, preferredPeerMachineId: 'peer1' }));
      const status = c.peer.client.status;
      let release!: () => void;
      const wait = new Promise<void>((resolve) => { release = resolve; });
      c.peer.client.status = async (peer) => { await wait; return status(peer); };
      try {
        await c.svc.request(1);
        await c.runTimers();
        expect(c.spawned).toHaveLength(0);
        c.advance(2_001);
        await c.runTimers();
        expect(c.spawned).toHaveLength(1);
        release();
        await c.flush();
        expect(c.peer.runs()).toHaveLength(0);
      } finally { release(); c.svc.shutdown(); }
    });

    it('a green main record from the peer feeds main health, never the PR index', async () => {
      const { c, req } = await mainOnPeer();
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req) }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: HEAD, mainInFlight: null });
      expect(c.svc.snapshot().queue).toEqual([]);
      expect(c.svc.getRecord(0, HEAD, 'main')).toBeNull();
      expect(fs.existsSync(path.join(c.stateDir, 'state', 'local-verify', 'journal.jsonl'))).toBe(false);
    });

    it('a green main record from a peer never becomes the isolation baseline (SEC-113 D2.1)', async () => {
      const { c, req } = await mainOnPeer();
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req) }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth().lastGreenHead).toBe(HEAD);
      expect(c.svc.isolationInput()).toEqual({ allowed: false, notCleanOnGreenMain: [], importRelatedRerun: false, flakyOnMain: [] });
    });

    it('a green main record from a peer that names flaky tests writes no main evidence (S2): nothing a peer returns can make a test eligible', async () => {
      const { c, req } = await mainOnPeer();
      c.svc.setImportRelatedRerunEnabled(() => true);
      const named = [{ file: 'tests/unit/x.test.ts', lane: 'unit', firstMessage: 'boom', failedTests: ['s flaky'], failedTestsTotal: 1, soloPassedByName: ['s flaky'], testSetHash: 'ab'.repeat(32) }];
      c.peer.setResult(() => ({ state: 'done', record: { ...mainRecord(req), flakyRetried: named as never } }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth().lastGreenHead).toBe(HEAD); // the record itself was imported
      const file = path.join(c.stateDir, 'state', 'local-verify', 'flaky-history.json');
      const hist = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) as { files: Record<string, { mainSeen?: unknown }> } : { files: {} };
      expect(hist.files['tests/unit/x.test.ts']?.mainSeen).toBeUndefined();
      // Even with a local green baseline in place, the offered list stays empty.
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ v: 1, files: hist.files, greenMain: { headSha: HEAD, finishedAt: '2026-10-21T12:00:00.000Z', notClean: [], origin: 'local' } }));
      expect(c.svc.isolationInput()).toMatchObject({ allowed: true, importRelatedRerun: true, flakyOnMain: [] });
    });

    it('a green-main record written by older code (no origin) never enables isolation, even after later flaky writes (SEC-113 D2.1)', async () => {
      const c = coordinator();
      const file = path.join(c.stateDir, 'state', 'local-verify', 'flaky-history.json');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ v: 1, files: {}, greenMain: { headSha: HEAD, finishedAt: '2026-10-21T12:00:00.000Z', notClean: [] } }));
      expect(c.svc.isolationInput().allowed).toBe(false);
      fs.writeFileSync(file, JSON.stringify({ v: 1, files: {}, greenMain: { headSha: HEAD, finishedAt: '2026-10-21T12:00:00.000Z', notClean: [], origin: 'local' } }));
      expect(c.svc.isolationInput().allowed).toBe(true);
    });

    it('a green peer run covers merges by the coordinator\'s own clock and the first newer head, never the peer\'s clock', async () => {
      const { c, req } = await mainOnPeer(KNOWN_AGE);
      const obs = (c.svc as unknown as { mainObs: { oldestUnverifiedAt: number | null } }).mainObs;
      const dispatchedAt = Date.parse('2026-10-21T12:00:00.000Z');
      expect(obs.oldestUnverifiedAt).toBe(dispatchedAt);
      c.advance(60_000);
      c.svc.noteMainHead(sha('e')); // a merge the peer run does not contain, first seen one minute after dispatch
      c.advance(60_000);
      // The peer's clock runs an hour ahead.
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req, { startedAt: new Date(dispatchedAt + 60 * 60_000).toISOString(), finishedAt: new Date(dispatchedAt + 61 * 60_000).toISOString() }) }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth().lastGreenHead).toBe(HEAD);
      // Unverified since the newer head was first seen: not cleared, and not the peer's future time.
      expect(obs.oldestUnverifiedAt).toBe(dispatchedAt + 60_000);
    });

    it('a red main record from the peer turns main suspect, keeps the failing files, and queues the re-run', async () => {
      const { c, req } = await mainOnPeer();
      c.peer.setResult(() => ({
        state: 'done', record: mainRecord(req, { outcome: 'failure' }),
        run: { reasons: ['unit lane failed'], failures: [{ file: 'tests/unit/broken.test.ts', lane: 'unit', failed: 1, message: 'expected 1 to be 2' }] },
      }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth().state).toBe('main-suspect');
      const saved = JSON.parse(fs.readFileSync(path.join(c.stateDir, 'state', 'local-verify', 'main-failure.json'), 'utf-8')) as { detail: { headSha: string; files: string[] } };
      expect(saved.detail).toMatchObject({ headSha: HEAD, files: ['tests/unit/broken.test.ts'] });
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => e.headSha)).toEqual([HEAD]); // the re-run of the failed head
      // The confirming re-run is the coordinator's own: a peer can make main suspect, never red.
      for (let i = 0; i < 4; i++) { c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); await c.runTimers(); }
      expect(c.peer.runs()).toHaveLength(1);
      expect(c.svc.snapshot().peers.reserved).toEqual([]);
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf-8'))).toMatchObject({ kind: 'main', headSha: HEAD });
    });

    it('a record that arrives after main stopped being healthy is not judged in either direction: the coordinator runs it itself', async () => {
      for (const outcome of ['failure', 'success'] as const) {
        const { c, req } = await mainOnPeer();
        // Main turns suspect while the peer runs (here: the state file says so, as after a boot or a too-long-unverified alarm).
        const health = (c.svc as unknown as { health: { snapshot(): { state: string }; isHealthy(): boolean } }).health;
        const real = health.isHealthy.bind(health);
        health.isHealthy = () => false;
        c.peer.setResult(() => ({ state: 'done', record: mainRecord(req, { outcome }) }));
        await c.svc.tick();
        await c.flush();
        health.isHealthy = real;
        expect(c.svc.mainHealth().lastGreenHead).toBeNull(); // nothing was recorded
        expect(c.svc.mainHealth().state).toBe('healthy'); // and nothing turned suspect or red from it
        expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => [e.headSha, !!e.remote])).toEqual([[HEAD, false]]);
        expect(fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8')).toContain('"event":"peer-main-unjudged"');
      }
    });

    it('when main stops being healthy while a peer runs its verify, the run is taken back at the next poll and cancelled', async () => {
      const { c, req } = await mainOnPeer();
      const health = (c.svc as unknown as { health: { isHealthy(): boolean } }).health;
      health.isHealthy = () => false;
      c.advance(PEER_LIMITS.pollMs);
      await c.svc.tick(); // the peer answers "running"
      expect(c.svc.snapshot().peers.reserved).toEqual([]);
      expect(c.peer.calls.some((x) => x.kind === 'cancel' && x.arg === req.attemptId)).toBe(true);
      expect(c.signals.some((k) => k.startsWith('local-verify:peer-breaker:'))).toBe(false);
      // Not offered to the peer again while unhealthy: it waits for the coordinator's own slot.
      for (let i = 0; i < 3; i++) { await c.runTimers(); c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); }
      expect(c.peer.runs()).toHaveLength(1);
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => [e.headSha, !!e.remote])).toEqual([[HEAD, false]]);
    });

    it('a red main record whose failure detail is missing or malformed still turns main suspect, with no files named', async () => {
      const { c, req } = await mainOnPeer();
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req, { outcome: 'failure' }) }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth().state).toBe('main-suspect');
      const saved = JSON.parse(fs.readFileSync(path.join(c.stateDir, 'state', 'local-verify', 'main-failure.json'), 'utf-8')) as { detail: { files: string[] } };
      expect(saved.detail.files).toEqual([]);
    });

    it('the switch is off unless set: main stays on the coordinator, and turning it off live stops new hand-outs', async () => {
      const off = coordinator();
      off.setForeignHolders([9001]);
      off.svc.noteMainHead(HEAD);
      for (let i = 0; i < 3; i++) { await off.runTimers(); off.advance(PEER_LIMITS.statusMs); await off.svc.tick(); }
      expect(off.peer.runs()).toHaveLength(0);
      expect(off.svc.snapshot().queue.filter((e) => e.kind === 'main' && !e.remote)).toHaveLength(1);

      const { c, req } = await mainOnPeer();
      c.setMainOnPeers(false); // a reserved attempt finishes as usual
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req) }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth().lastGreenHead).toBe(HEAD);
      c.advance(60_000); c.svc.noteMainHead(sha('e')); c.advance(10 * 60_000); c.svc.noteMainHead(sha('e'));
      for (let i = 0; i < 3; i++) { await c.runTimers(); c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); }
      expect(c.peer.runs()).toHaveLength(1); // nothing new went out
    });

    it('main is not offered to a peer while the coordinator runs a main verify itself', async () => {
      const c = coordinator({ mainOnPeers: true });
      c.svc.noteMainHead(HEAD); // free local slot: it starts here
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      c.advance(60_000); c.svc.noteMainHead(sha('e')); c.advance(10 * 60_000); c.svc.noteMainHead(sha('e'));
      for (let i = 0; i < 3; i++) { await c.runTimers(); c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); }
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => e.headSha)).toEqual([sha('e')]);
      expect(c.peer.runs()).toHaveLength(0);
    });

    it('a peer that cannot confirm main three times in a row is offered no main verify for a while, with one signal', async () => {
      const c = coordinator({ mainOnPeers: true });
      c.setForeignHolders([9001]);
      c.peer.setRun((r) => (r.kind === 'main' ? { ok: false, reason: 'pr-unreadable' } : { ok: true, attemptId: r.attemptId }));
      c.svc.noteMainHead(HEAD);
      for (let i = 0; i < 4; i++) { await c.runTimers(); c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); }
      expect(c.peer.runs()).toHaveLength(2); // the entry's two peer attempts
      // A newer head is a fresh entry: its first refusal is the third in a row.
      c.advance(60_000); c.svc.noteMainHead(sha('e')); c.advance(10 * 60_000); c.svc.noteMainHead(sha('e'));
      for (let i = 0; i < 4; i++) { await c.runTimers(); c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); }
      expect(c.peer.runs()).toHaveLength(3);
      expect(c.signals.filter((k) => k === 'local-verify:peer-main-unconfirmed:peer1')).toHaveLength(1);
      expect(c.signals.some((k) => k.startsWith('local-verify:peer-breaker:'))).toBe(false);
      // Paused: the peer still takes PRs.
      await c.svc.request(1);
      for (let i = 0; i < 2; i++) { await c.runTimers(); c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); }
      expect(c.peer.runs().map((r) => r.kind ?? r.pr)).toEqual(['main', 'main', 'main', 1]);
    });

    it('a second main reservation found in the saved queue is dropped and audited, never restored', async () => {
      const { c, req } = await mainOnPeer();
      c.svc.shutdown();
      const file = path.join(c.stateDir, 'state', 'local-verify', 'queue.json');
      const q = JSON.parse(fs.readFileSync(file, 'utf-8')) as { v: number; entries: Array<Record<string, unknown>> };
      const second = JSON.parse(JSON.stringify(q.entries[0])) as { headSha: string; baseSha: string; remote: { attemptId: string; dispatched: { headSha: string; baseSha: string } } };
      second.headSha = second.baseSha = second.remote.dispatched.headSha = second.remote.dispatched.baseSha = sha('e');
      second.remote.attemptId = 'f'.repeat(32);
      fs.writeFileSync(file, JSON.stringify({ v: 1, entries: [...q.entries, second] }));
      const h2 = harness({ stateDir: c.stateDir });
      h2.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }], client: fakePeer().client, lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' }, mainOnPeers: () => true });
      await h2.svc.boot();
      expect(h2.svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 0, attemptId: req.attemptId })]);
      const audit = fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8');
      expect(audit).toContain('"event":"queue-restore-dropped","kind":"main"');
    });

    it('a newer head never cancels the peer run: it queues behind it and does not start beside it', async () => {
      const { c, req } = await mainOnPeer();
      c.setForeignHolders([]); // the coordinator's own slot is free again
      c.advance(60_000);
      c.svc.noteMainHead(sha('e'));
      c.advance(10 * 60_000);
      c.svc.noteMainHead(sha('e'));
      await c.svc.tick();
      await c.runTimers();
      expect(c.peer.calls.some((x) => x.kind === 'cancel')).toBe(false);
      const mains = c.svc.snapshot().queue.filter((e) => e.kind === 'main');
      expect(mains.find((e) => e.remote)?.headSha).toBe(HEAD);
      expect(c.spawned).toHaveLength(0); // one main verify at a time, on either host
      // When the peer run ends green, the pending one may start.
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req) }));
      c.advance(PEER_LIMITS.pollMs);
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.mainHealth().lastGreenHead).toBe(HEAD);
      // ... and it does: the newer head now runs here (the peer is asked for nothing more).
      await c.flush();
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf-8'))).toMatchObject({ kind: 'main', headSha: sha('e') });
    });

    it('a peer that goes silent gives the main verify back within minutes, not at the run bound', async () => {
      const { c, req } = await mainOnPeer();
      c.peer.setResult(() => null); // unreachable
      c.peer.setStatus(null);
      for (let i = 0; i < 4; i++) { c.advance(PEER_LIMITS.pollMs); await c.svc.tick(); }
      expect(c.svc.snapshot().peers.reserved).toHaveLength(1); // four minutes: still the peer's
      for (let i = 0; i < 2; i++) { c.advance(PEER_LIMITS.pollMs); await c.svc.tick(); }
      expect(c.svc.snapshot().peers.reserved).toEqual([]);
      expect(c.peer.calls.some((x) => x.kind === 'cancel' && x.arg === req.attemptId)).toBe(true);
      // The entry is the coordinator's again and starts as soon as its slot is free.
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf-8'))).toMatchObject({ kind: 'main', headSha: HEAD });
    });

    it('a peer that keeps answering "running" keeps a long main verify', async () => {
      const { c } = await mainOnPeer();
      for (let i = 0; i < 20; i++) { c.advance(PEER_LIMITS.pollMs); await c.svc.tick(); }
      expect(c.svc.snapshot().peers.reserved).toHaveLength(1);
      expect(c.peer.calls.some((x) => x.kind === 'cancel')).toBe(false);
    });

    it('an error record from the peer hands the main verify back; it is not judged and not lost', async () => {
      const { c, req } = await mainOnPeer();
      c.peer.setResult(() => ({ state: 'done', record: mainRecord(req, { outcome: 'error', errorStep: 'peer-crash' }) }));
      c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: true }); // no second hand-out in this test
      c.advance(PEER_LIMITS.statusMs);
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: null });
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => [e.headSha, !!e.remote])).toEqual([[HEAD, false]]);
    });

    it('a main verify taken back beside a newer pending head is dropped: the newer one covers it', async () => {
      const { c } = await mainOnPeer();
      c.advance(60_000);
      c.svc.noteMainHead(sha('e'));
      c.advance(10 * 60_000);
      c.svc.noteMainHead(sha('e')); // debounced enqueue of the newer head
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main')).toHaveLength(2);
      c.setHolds(false); // the lease moves: the reservation is abandoned
      await c.svc.tick();
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main').map((e) => [e.headSha, !!e.remote])).toEqual([[sha('e'), false]]);
    });

    it('a peer that cannot confirm the head is not counted as a failing peer', async () => {
      const c = coordinator({ mainOnPeers: true });
      c.setForeignHolders([9001]);
      c.peer.setRun(() => ({ ok: false, reason: 'head-moved' }));
      c.svc.noteMainHead(HEAD);
      for (let i = 0; i < 6; i++) { await c.runTimers(); c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); }
      expect(c.signals.some((k) => k.startsWith('local-verify:peer-breaker:'))).toBe(false);
      // The attempts are spent: after the limit the entry is the coordinator's own.
      expect(c.peer.runs()).toHaveLength(PEER_LIMITS.maxAttemptsPerEntry);
      expect(c.svc.snapshot().queue.filter((e) => e.kind === 'main' && !e.remote)).toHaveLength(1);
    });

    it('a restart keeps the main reservation and imports the same attempt', async () => {
      const { c, req } = await mainOnPeer();
      c.svc.shutdown();
      const saved = c.queueFile().entries as Array<{ kind?: string; remote?: { attemptId: string } }>;
      expect(saved).toEqual([expect.objectContaining({ kind: 'main', remote: expect.objectContaining({ attemptId: req.attemptId }) })]);
      const h2 = harness({ stateDir: c.stateDir });
      const peer2 = fakePeer();
      peer2.prime(req);
      peer2.setResult(() => ({ state: 'done', record: mainRecord(req) }));
      h2.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }], client: peer2.client, lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' }, mainOnPeers: () => true, keyLookupFactory: pinnedPeerKeys });
      await h2.svc.boot();
      expect(h2.svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 0, attemptId: req.attemptId })]);
      await h2.svc.tick();
      await h2.flush();
      expect(h2.svc.mainHealth().lastGreenHead).toBe(HEAD);
    });

    it('an unreserved main entry is still never saved (it is re-derived)', async () => {
      const c = coordinator({ mainOnPeers: true });
      c.setForeignHolders([9001]);
      c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: true });
      c.svc.noteMainHead(HEAD);
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(0);
      expect(c.queueFile().entries).toEqual([]);
    });
  });

  describe('peer', () => {
    function peerSide(mainHead: string) {
      const h = harness({ peerOnly: true, machineId: 'peer1' });
      h.svc.setPeerWiring({ peerRoleEnabled: () => true });
      h.seams.baseHead = async () => mainHead;
      return h;
    }
    const notHolder = { holdsLease: false, holderMachineId: 'coord' };

    it('runs main at its head, as a main verify that carries the attempt, and returns the failing files with a red result', async () => {
      const h = peerSide(HEAD);
      expect(await h.svc.peerRun(mainReq(), notHolder)).toEqual({ ok: true, attemptId: ATT });
      const input = JSON.parse(fs.readFileSync(h.spawned[0].inputPath, 'utf-8'));
      expect(input).toMatchObject({ pr: 0, kind: 'main', headSha: HEAD, baseSha: HEAD, attempt: { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
      expect(input.isolation).toBeUndefined();
      expect(input.preflightMode).toBeUndefined();
      const rec = mainRecord(mainReq(), { outcome: 'failure' });
      await h.finish(0, { kind: 'record', record: rec, reasons: ['unit lane failed'], overlaps: [], keptWorktree: null,
        failures: [{ file: 'tests/unit/broken.test.ts', lane: 'unit', failed: 1, message: 'expected 1 to be 2' }] });
      expect(h.svc.peerResult(ATT)).toEqual({ state: 'done', record: rec,
        run: { reasons: ['unit lane failed'], failures: [{ file: 'tests/unit/broken.test.ts', lane: 'unit', failed: 1, message: 'expected 1 to be 2' }] } });
      // The peer never judges main itself.
      expect(h.svc.mainHealth().state).toBe('healthy');
    });

    it('a crashed main run still answers with a valid error record for the attempt', async () => {
      const h = peerSide(HEAD);
      await h.svc.peerRun(mainReq(), notHolder);
      await h.finish(0, null);
      const res = h.svc.peerResult(ATT);
      expect(res).toMatchObject({ state: 'done', record: { kind: 'main', pr: 0, outcome: 'error', attempt: { id: ATT } } });
    });

    it('accepts the commit directly under main (a release commit on top), refuses a head main does not contain', async () => {
      const under = peerSide(sha('f'));
      under.seams.commitInfo = async (s) => (s === sha('f') ? { subject: 'chore: release v1', parents: [HEAD], files: null } : null);
      expect(await under.svc.peerRun(mainReq(), notHolder)).toEqual({ ok: true, attemptId: ATT });

      const stranger = peerSide(sha('f'));
      stranger.seams.commitInfo = async () => ({ subject: 'x', parents: [sha('9')], files: null });
      stranger.seams.isAncestor = async () => false;
      expect(await stranger.svc.peerRun(mainReq(), notHolder)).toEqual({ ok: false, reason: 'head-moved' });
      expect(stranger.spawned).toHaveLength(0);

      const blind = peerSide(HEAD);
      blind.seams.baseHead = async () => null;
      expect(await blind.svc.peerRun(mainReq(), notHolder)).toEqual({ ok: false, reason: 'pr-unreadable' });
    });
  });
});

// ── borrowed helpers through the peer exchange (docs/specs/local-verify-borrowed-slices-count.md, F) ──

import { parsePeerBorrowedExtras } from '../../../src/localVerify/peer.js';
import type { BorrowedRunSeam } from '../../../src/localVerify/mainRunObserver.js';

describe('borrowed helpers through the peer exchange', () => {
  const HEAD = sha('d');
  const D64 = 'b'.repeat(64);
  const COUNTS = { 'tests/unit/a.test.ts': [3, 0, 1, 0, D64], 'tests/integration/b.test.ts': [7, 0, 0, 2, D64] };
  const BORROWED = { helper: 'm_winpc', assigned: 'counting' as const, lanes: [{ lane: 'integration' as const, files: 240, filesDigest: D64 }] };
  const ctx = { repo: REPO, verifierVersion: '1.0.0', policyHash: POLICY, holdsLease: true, leaseEpoch: 7, coordinatorMachineId: 'coord' };
  const attempt = { id: ATT, coordinatorMachineId: 'coord', leaseEpoch: 7 };
  const mainReq = (over: Partial<PeerRunRequest> = {}): PeerRunRequest => runReq({ pr: 0, headSha: HEAD, baseSha: HEAD, kind: 'main', ...over });

  function seam(over: Partial<BorrowedRunSeam> = {}) {
    const calls: Array<{ name: string; arg?: unknown }> = [];
    const s: BorrowedRunSeam = {
      onVerifyStart: () => {}, onVerifyEnd: () => {}, wantsMainFileCounts: () => true,
      onGreenMain: (e) => { calls.push({ name: 'green', arg: e }); },
      peerStatusExtras: () => ({}), onPeerStatus: (p, x) => { calls.push({ name: 'peer-status', arg: { p, x } }); },
      knownHelper: () => false, tick: () => {}, info: () => null,
      proxy: async () => ({ status: 200, body: {} }), decide: () => ({ status: 200, body: {} }), dryRun: () => ({ status: 202, body: {} }),
      helperHere: () => ({ status: 200, body: {} }), acceptPeerBaseline: () => ({ status: 200, body: {} }),
      childInput: () => null, helperFor: () => null, acceptPeerMainRed: () => ({ status: 200, body: {} }), peerHelpersSeen: () => [], onVerifyResult: () => {}, onMainRed: () => {}, ...over,
    };
    return { s, calls };
  }

  describe('pure checks', () => {
    it('a peer-run request may ask for per-file counts only of a main verify, and only as true', () => {
      expect(parsePeerRunRequest(mainReq({ fileCounts: true }))).not.toBeNull();
      expect(parsePeerRunRequest(mainReq())).not.toBeNull();
      expect(parsePeerRunRequest(runReq({ fileCounts: true }))).toBeNull(); // a PR verify
      expect(parsePeerRunRequest(mainReq({ kind: 'main-arbitration', fileCounts: true }))).toBeNull();
      expect(parsePeerRunRequest({ ...mainReq(), fileCounts: false })).toBeNull();
      expect(parsePeerRunRequest({ ...mainReq(), fileCounts: 'yes' })).toBeNull();
    });

    it('a peer\'s per-file counts are taken strictly: whole and bounded, or not at all', () => {
      expect(parsePeerMainRun({ fileCounts: COUNTS })).toEqual({ reasons: [], failures: [], fileCounts: COUNTS });
      expect(parsePeerMainRun({ fileCounts: { 'tests/unit/a.test.ts': [3, 0, 1, 0, 'short'] } })).toBeUndefined();
      expect(parsePeerMainRun({ fileCounts: { '../x.test.ts': [1, 0, 0, 0, D64] } })).toBeUndefined();
      expect(parsePeerMainRun({ fileCounts: [[1, 0, 0, 0, D64]] })).toBeUndefined();
      // A red run's detail is unchanged, and a malformed map beside it is dropped alone.
      expect(parsePeerMainRun({ reasons: ['unit lane failed'], failures: [], fileCounts: 'all' })).toEqual({ reasons: ['unit lane failed'], failures: [] });
      expect(parsePeerMainRun({ reasons: [], failures: [] })).toBeUndefined();
    });

    it('a peer status\'s borrowed extras are shaped strictly or left out', () => {
      expect(parsePeerBorrowedExtras({ wantsBaseline: true, helpers: ['m_winpc'], helperEvents: [] })).toEqual({ wantsBaseline: true, helpers: ['m_winpc'], helperEvents: [] });
      expect(parsePeerBorrowedExtras({})).toEqual({});
      expect(parsePeerBorrowedExtras({ wantsBaseline: 'true', helpers: 'm_winpc', helperEvents: 'none' })).toEqual({});
      expect(parsePeerBorrowedExtras({ helpers: ['m_a', 'm_b', 'm_c'] })).toEqual({}); // more than two
      expect(parsePeerBorrowedExtras({ helpers: ['m_a', 'm_a'] })).toEqual({});
      expect(parsePeerBorrowedExtras({ helpers: ['bad id with spaces'] })).toEqual({});
      expect(parsePeerBorrowedExtras({ helperEvents: Array.from({ length: 51 }, () => ({})) })).toEqual({});
    });

    it('the record field passes a peer import only when the helper is one the peer reported as its own', () => {
      const rec = record({ attempt, borrowed: BORROWED });
      expect(importRefusal(rec, marker(), { ...ctx, knownHelpers: ['m_winpc'] })).toBeNull();
      expect(importRefusal(rec, marker(), { ...ctx, knownHelpers: ['m_laptop'] })).toBe('borrowed-helper-unknown');
      expect(importRefusal(rec, marker(), { ...ctx, knownHelpers: [] })).toBe('borrowed-helper-unknown');
      expect(importRefusal(rec, marker(), ctx)).toBe('borrowed-helper-unknown'); // the peer reported no helper at all
      expect(importRefusal(record({ attempt }), marker(), ctx)).toBeNull(); // no field: nothing to know
      // The shape is the record check's: a malformed field never reaches the helper check.
      expect(importRefusal(record({ attempt, borrowed: { ...BORROWED, lanes: [{ lane: 'integration', files: 20_001, filesDigest: D64 }] } as never }), marker(), { ...ctx, knownHelpers: ['m_winpc'] })).toBe('invalid-record:borrowed');
    });

    it('the peer\'s existing signature covers the field: it verifies unchanged, and any change to it after signing does not', () => {
      const rec = record({ attempt, borrowed: BORROWED });
      const digest = requestDigest(runReq());
      const sig = signPeerResult(peerSigner('peer1'), { record: rec, requestDigest: digest });
      const expected = { peerMachineId: 'peer1', requestDigest: digest };
      // As received over the wire.
      const raw = JSON.parse(JSON.stringify({ record: rec, requestDigest: digest, sig })) as { record: LocalVerifyRecord; requestDigest: string; sig: unknown };
      expect(verifyPeerResult(raw, expected, pinnedPeerKeys(), Date.now())).toBeNull();
      expect(raw.record.borrowed).toEqual(BORROWED);
      for (const changed of [{ ...BORROWED, assigned: 'compare-only' as const }, { ...BORROWED, helper: 'm_laptop' }, { ...BORROWED, lanes: [{ ...BORROWED.lanes[0], files: 241 }] }, undefined]) {
        expect(verifyPeerResult({ ...raw, record: { ...raw.record, borrowed: changed } }, expected, pinnedPeerKeys(), Date.now())).toBe('signature-bad');
      }
    });
  });

  describe('peer side', () => {
    const notHolder = { holdsLease: false, holderMachineId: 'coord' };
    function peerSide() {
      const h = harness({ peerOnly: true, machineId: 'peer1' });
      h.svc.setPeerWiring({ peerRoleEnabled: () => true });
      h.seams.baseHead = async () => HEAD;
      return h;
    }
    const greenMain = (req: PeerRunRequest) => record({ pr: 0, kind: 'main', headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', attempt });

    it('a main verify the coordinator asked counts of runs with fileCounts on and returns them with its green record', async () => {
      const h = peerSide();
      expect(await h.svc.peerRun(mainReq({ fileCounts: true }), notHolder)).toEqual({ ok: true, attemptId: ATT });
      expect(JSON.parse(fs.readFileSync(h.spawned[0].inputPath, 'utf-8'))).toMatchObject({ kind: 'main', fileCounts: true });
      const rec = greenMain(mainReq());
      await h.finish(0, { ...ok(rec), fileCounts: COUNTS } as unknown as VerifyRunResult);
      expect(h.svc.peerResult(ATT)).toEqual({ state: 'done', record: rec, run: { reasons: [], failures: [], fileCounts: COUNTS } });
    });

    it('without the request\'s flag nothing is computed or returned, even if a child reports counts', async () => {
      const h = peerSide();
      await h.svc.peerRun(mainReq(), notHolder);
      expect('fileCounts' in JSON.parse(fs.readFileSync(h.spawned[0].inputPath, 'utf-8'))).toBe(false);
      const rec = greenMain(mainReq());
      await h.finish(0, { ...ok(rec), fileCounts: COUNTS } as unknown as VerifyRunResult);
      expect(h.svc.peerResult(ATT)).toEqual({ state: 'done', record: rec });
    });

    it('a red main verify returns its failing files as before and no counts; a malformed counts map is dropped', async () => {
      const red = peerSide();
      await red.svc.peerRun(mainReq({ fileCounts: true }), notHolder);
      const rec = { ...greenMain(mainReq()), outcome: 'failure' as const };
      await red.finish(0, { kind: 'record', record: rec, reasons: ['unit lane failed'], overlaps: [], keptWorktree: null, failures: [{ file: 'tests/unit/x.test.ts', lane: 'unit', failed: 1, message: 'm' }], fileCounts: COUNTS } as unknown as VerifyRunResult);
      expect(red.svc.peerResult(ATT)).toEqual({ state: 'done', record: rec, run: { reasons: ['unit lane failed'], failures: [{ file: 'tests/unit/x.test.ts', lane: 'unit', failed: 1, message: 'm' }] } });
      const bad = peerSide();
      await bad.svc.peerRun(mainReq({ fileCounts: true }), notHolder);
      await bad.finish(0, { ...ok(greenMain(mainReq())), fileCounts: { 'tests/unit/a.test.ts': 'three' } } as unknown as VerifyRunResult);
      expect(bad.svc.peerResult(ATT)).toEqual({ state: 'done', record: greenMain(mainReq()) });
    });

    it('a waiting change\'s record keeps its borrowed field unchanged in the peer\'s answer', async () => {
      const h = harness({ peerOnly: true, machineId: 'peer1' });
      h.svc.setPeerWiring({ peerRoleEnabled: () => true });
      await h.svc.peerRun(runReq(), notHolder);
      const rec = record({ attempt, borrowed: BORROWED });
      await h.finish(0, ok(rec));
      const res = h.svc.peerResult(ATT) as { state: string; record: LocalVerifyRecord };
      expect(res.record.borrowed).toEqual(BORROWED);
      expect(res.record).toEqual(rec);
    });
  });

  describe('coordinator side', () => {
    const KNOWN_AGE = { oldestUnverifiedAt: Date.parse('2026-10-21T12:00:00.000Z') };
    const startedAt = new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString();

    it('asks a peer for per-file counts only when someone keeps baselines, and hands a peer\'s green counts to the seam', async () => {
      const plain = coordinator({ mainOnPeers: true, watermark: KNOWN_AGE });
      plain.setForeignHolders([9001]);
      plain.svc.noteMainHead(HEAD);
      await plain.runTimers();
      expect('fileCounts' in plain.peer.runs()[0]).toBe(false); // no seam wired: the request is what it was

      const c = coordinator({ mainOnPeers: true, watermark: KNOWN_AGE });
      const { s, calls } = seam();
      c.svc.setBorrowedRunSeam(s);
      c.setForeignHolders([9001]);
      c.svc.noteMainHead(HEAD);
      await c.runTimers();
      const req = c.peer.runs()[0];
      expect(req).toMatchObject({ kind: 'main', fileCounts: true });
      const rec = record({ pr: 0, kind: 'main', headSha: HEAD, baseSha: HEAD, machineId: 'peer1', startedAt, attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
      c.peer.setResult(() => ({ state: 'done', record: rec, run: { reasons: [], failures: [], fileCounts: COUNTS as never } }));
      await c.svc.tick();
      await c.flush();
      expect(c.svc.mainHealth()).toMatchObject({ state: 'healthy', lastGreenHead: HEAD });
      expect(calls.find((x) => x.name === 'green')!.arg).toEqual({ commit: HEAD, finishedAt: rec.finishedAt, machineId: 'peer1', fileCounts: COUNTS });
    });

    it('what a peer\'s status carries about its helper reaches the seam', async () => {
      const c = coordinator();
      const { s, calls } = seam();
      c.svc.setBorrowedRunSeam(s);
      c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH, wantsBaseline: true, helpers: ['m_winpc'], helperEvents: [] });
      await c.svc.request(1);
      await c.svc.request(2);
      await c.runTimers();
      expect(calls.find((x) => x.name === 'peer-status')!.arg).toEqual({ p: { machineId: 'peer1', url: 'http://peer1:4042' }, x: { helperEvents: [], wantsBaseline: true, helpers: ['m_winpc'] } });
    });

    async function dispatchedWithHelpers(helpers: string[] | undefined) {
      const c = coordinator();
      c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH, ...(helpers ? { helpers } : {}) });
      await c.svc.request(1);
      await c.svc.request(2);
      await c.runTimers();
      const req = c.peer.runs()[0];
      const rec = record({ pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt, attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, borrowed: BORROWED });
      c.peer.setResult(() => ({ state: 'done', record: rec }));
      await c.svc.tick();
      return { c, rec };
    }

    it('a peer record with a borrowed field is imported unchanged when the helper is one the peer reported', async () => {
      const { c, rec } = await dispatchedWithHelpers(['m_winpc']);
      expect(c.svc.getRecord(2, sha('c'), 'main')).toEqual(rec);
      expect(c.svc.getRecord(2, sha('c'), 'main')?.borrowed).toEqual(BORROWED);
    });

    it('and refused when the peer reported no such helper', async () => {
      for (const helpers of [['m_laptop'], undefined]) {
        const { c } = await dispatchedWithHelpers(helpers);
        expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
        const audit = fs.readFileSync(path.join(c.stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { event: string; reason?: string });
        expect(audit.find((e) => e.event === 'peer-record-rejected')).toMatchObject({ reason: 'borrowed-helper-unknown' });
      }
    });
  });
});


// ── CMT-2085 D1: a peer held to scaled limits ────────────────────────────

describe('coordinator — a peer with deadlineScale (CMT-2085 D1)', () => {
  const recFor = (req: PeerRunRequest, over: Partial<LocalVerifyRecord> = {}) => record({
    pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt: new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString(),
    attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, ...over,
  });
  async function scaledDispatch(scale: number | string = 2) {
    const c = coordinator({ peerExtra: { deadlineScale: scale } });
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    return { c, req: c.peer.runs()[0] };
  }
  const audits = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
  const marker2 = (c: Awaited<ReturnType<typeof scaledDispatch>>['c']) => (c.queueFile().entries.find(e => e.pr === 2) as { remote?: { deadlineScale?: number; doneObservedAt?: number } } | undefined)?.remote;

  it('the request and the durable marker carry the scale; an unscaled peer sends neither', async () => {
    const { c, req } = await scaledDispatch(2);
    expect(req).toMatchObject({ pr: 2, deadlineScale: 2 });
    expect(marker2(c)?.deadlineScale).toBe(2);
    const plain = coordinator();
    await plain.svc.request(1); await plain.svc.request(2); await plain.runTimers();
    expect(plain.peer.runs()[0]).not.toHaveProperty('deadlineScale');
  });

  it('an out-of-range scale keeps the peer unscaled and is audited once', async () => {
    const { c, req } = await scaledDispatch(3);
    expect(req).not.toHaveProperty('deadlineScale');
    await c.svc.tick(); await c.runTimers();
    expect(audits(c.stateDir).filter((e) => e.event === 'peer-config-ignored' && e.field === 'deadlineScale')).toHaveLength(1);
  });

  it('a scaled attempt still running past 60 min is kept, and ended at its 120-minute bound', async () => {
    const { c, req } = await scaledDispatch(2);
    c.peer.setResult(() => ({ state: 'running' }));
    c.advance(90 * 60_000);
    await c.svc.tick();
    expect(marker2(c)?.deadlineScale).toBe(2);
    c.advance(31 * 60_000);
    await c.svc.tick();
    expect(marker2(c)).toBeUndefined();
    expect(audits(c.stateDir).some((e) => e.attemptId === req.attemptId && String(e.reason ?? '').includes('run-bound'))).toBe(true);
  });

  it('a signed record with the matching limits imports; one without them is a scale mismatch that opens no breaker', async () => {
    const ok = await scaledDispatch(2);
    ok.c.peer.setResult(() => ({ state: 'done', record: recFor(ok.req, { effectiveLimits: { scale: 2, deadlines: scaledPeerLimits(2).deadlines } }) }));
    await ok.c.svc.tick();
    expect(ok.c.svc.getRecord(2, sha('c'), 'main')).toMatchObject({ outcome: 'success', machineId: 'peer1' });

    const bad = await scaledDispatch(2);
    bad.c.peer.setResult(() => ({ state: 'done', record: recFor(bad.req) }));
    await bad.c.svc.tick();
    expect(bad.c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    expect(audits(bad.c.stateDir).filter((e) => e.event === 'peer-record-scale-mismatch').map((e) => e.reason)).toEqual(['limits-missing']);
    expect(bad.c.signals.filter((s) => s.startsWith('local-verify:peer-breaker'))).toEqual([]);
  });

  it('a scaled peer is never offered main, even with main on peers', async () => {
    const c = coordinator({ mainOnPeers: true, peerExtra: { deadlineScale: 2 } });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(sha('d'));
    await c.runTimers();
    expect(c.peer.runs().filter((r) => r.kind === 'main')).toHaveLength(0);
    // Control: the same setup with an unscaled peer does send main, so the zero above is the scale's doing.
    const plain = coordinator({ mainOnPeers: true });
    plain.setForeignHolders([9001]);
    plain.svc.noteMainHead(sha('d'));
    await plain.runTimers();
    expect(plain.peer.runs().filter((r) => r.kind === 'main')).toHaveLength(1);
  });
});

// ── signed-import provenance ───────────────────────────────────────────

describe('coordinator — signed-import provenance', () => {
  const KEY2 = { repo: REPO, pr: 2, headSha: sha('c'), baseSha: sha('b'), baseRefName: 'main' };
  async function dispatched(views?: Record<number, PrView>) {
    const c = coordinator();
    if (views) Object.assign(c.views, views);
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    const req = c.peer.runs()[0];
    return { c, req };
  }
  const peerRecord = (req: PeerRunRequest, over: Partial<LocalVerifyRecord> = {}) => record({
    pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt: new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString(),
    attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, ...over,
  });
  const proofLines = (c: { svc: LocalVerifyService }) => (fs.existsSync(c.svc.signedImportProofsPath) ? fs.readFileSync(c.svc.signedImportProofsPath, 'utf-8').split('\n').filter(Boolean) : []);
  async function imported() {
    const d = await dispatched();
    d.c.peer.setResult(() => ({ state: 'done', record: peerRecord(d.req) }));
    await d.c.svc.tick();
    return d;
  }
  function restarted(stateDir: string, opts: { prOpen?: boolean } = {}) {
    const h2 = harness({ stateDir });
    if (opts.prOpen === false) h2.setPrOpen(false);
    h2.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://peer1:4042' }], client: fakePeer().client, lease: { holdsLease: () => true, leaseEpoch: () => 7, holderMachineId: () => 'coord' }, keyLookupFactory: pinnedPeerKeys });
    return h2;
  }

  it('an original signed import writes one proof bound to the request digest, and the record qualifies', async () => {
    const { c, req } = await imported();
    const rec = c.svc.getRecord(2, sha('c'), 'main')!;
    expect(rec).toMatchObject({ machineId: 'peer1', attempt: { id: req.attemptId } });
    expect(proofLines(c)).toHaveLength(1);
    const v = c.svc.signedImportProvenance(rec);
    expect(v.qualifies).toBe(true);
    if (v.qualifies) expect(v.proof).toMatchObject({ attemptId: req.attemptId, requestDigest: requestDigest(req), mergeTree: rec.mergeTree, peerMachineId: 'peer1', coordinatorMachineId: 'coord' });
    expect(c.svc.retainedSignedImport(KEY2)?.verdict.qualifies).toBe(true);
  });

  it('a signed import stays the exact signed record although the coordinator observed that head first', async () => {
    const d = await dispatched();
    const entry = (d.c.svc as unknown as { queue: Array<{ pr: number; firstObservedAt?: number }> }).queue.find(e => e.pr === 2);
    expect(entry?.firstObservedAt).toEqual(expect.any(Number));
    const signed = peerRecord(d.req);
    d.c.peer.setResult(() => ({ state: 'done', record: signed }));
    await d.c.svc.tick();
    const rec = d.c.svc.getRecord(2, sha('c'), 'main')!;
    expect(rec).not.toHaveProperty('firstObservedAt');
    expect(d.c.svc.signedImportProvenance(rec).qualifies).toBe(true);
  });

  it('the proof is already readable when record listeners run (before the merge handoff reads it)', async () => {
    const d = await dispatched();
    const seen: unknown[] = [];
    d.c.seams.onRecord = (r) => { if (r.pr === 2) seen.push(d.c.svc.signedImportProvenance(r)); };
    d.c.peer.setResult(() => ({ state: 'done', record: peerRecord(d.req) }));
    await d.c.svc.tick();
    expect(seen).toEqual([expect.objectContaining({ qualifies: true })]);
  });

  it('after a restart the same record still qualifies', async () => {
    const { c } = await imported();
    c.svc.shutdown();
    const h2 = restarted(c.stateDir);
    await h2.svc.boot();
    const rec = h2.svc.getRecord(2, sha('c'), 'main')!;
    expect(rec).not.toBeNull();
    expect(h2.svc.signedImportProvenance(rec).qualifies).toBe(true);
  });

  it('a PR closed (merged) before the restart is left out of the index but found and qualified in the retained journal', async () => {
    const { c } = await imported();
    c.svc.shutdown();
    const h2 = restarted(c.stateDir, { prOpen: false });
    await h2.svc.boot();
    expect(h2.svc.getRecord(2, sha('c'), 'main')).toBeNull(); // not in the active index
    const found = h2.svc.retainedSignedImport(KEY2);
    expect(found?.record).toMatchObject({ pr: 2, machineId: 'peer1' });
    expect(found?.verdict.qualifies).toBe(true);
    expect(proofLines(h2)).toHaveLength(1); // compaction kept the proof for the retained row
    expect(h2.svc.retainedSignedImport({ ...KEY2, baseSha: sha('e') })).toBeNull(); // exact key only
  });

  it('a derived copy for another queued PR with the same head and base carries the attempt but does not qualify', async () => {
    const { c, req } = await dispatched({ 3: view({ headRefOid: sha('c') }) });
    await c.svc.request(3);
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await c.svc.tick();
    const copy = c.svc.getRecord(3, sha('c'), 'main');
    expect(copy).toMatchObject({ pr: 3, attempt: { id: req.attemptId } });
    expect(c.svc.signedImportProvenance(copy!)).toEqual({ qualifies: false, reason: 'derived-copy' });
    expect(proofLines(c)).toHaveLength(1); // only the original import wrote a proof
  });

  it('a missing proof (a legacy row with an attempt), a malformed proof and a conflicting duplicate are all ineligible', async () => {
    const { c, req } = await imported();
    const rec = c.svc.getRecord(2, sha('c'), 'main')!;
    const [line] = proofLines(c);
    fs.writeFileSync(c.svc.signedImportProofsPath, '');
    expect(c.svc.signedImportProvenance(rec)).toEqual({ qualifies: false, reason: 'no-proof' });
    fs.writeFileSync(c.svc.signedImportProofsPath, JSON.stringify({ ...JSON.parse(line), mergeTree: 'not-a-tree' }) + '\n');
    expect(c.svc.signedImportProvenance(rec)).toEqual({ qualifies: false, reason: 'proof-malformed' });
    fs.writeFileSync(c.svc.signedImportProofsPath, line + '\n' + JSON.stringify({ ...JSON.parse(line), recordDigest: 'e'.repeat(64) }) + '\n');
    expect(c.svc.signedImportProvenance(rec)).toEqual({ qualifies: false, reason: 'proof-ambiguous' });
    expect(req.attemptId).toBe(rec.attempt?.id);
  });

  it('an answer refused at the signature check writes no proof', async () => {
    const { c, req } = await dispatched();
    c.peer.signAs(null);
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req) }));
    await c.svc.tick();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    expect(proofLines(c)).toHaveLength(0);
  });

  it('an answer refused at the field checks (wrong head) writes no proof', async () => {
    const { c, req } = await dispatched();
    c.peer.setResult(() => ({ state: 'done', record: peerRecord(req, { headSha: sha('9') }) }));
    await c.svc.tick();
    expect(proofLines(c)).toHaveLength(0);
  });

  it('a coordinator-local run carries no attempt and is not a signed import', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.runTimers();
    await c.finish(0, ok(record({ machineId: 'coord' })));
    const rec = c.svc.getRecord(1, sha('a'), 'main')!;
    expect(rec).not.toBeNull();
    expect(c.svc.signedImportProvenance(rec)).toEqual({ qualifies: false, reason: 'no-attempt' });
  });
});

describe('protected-main read immediately before dispatch', () => {
  const oldHead = sha('d');
  const newHead = sha('e');

  it.each(['healthy', 'main-suspect', 'main-red'] as const)(
    'retargets a queued %s main run before local start',
    async (state) => {
      const c = coordinator({ watermark: { state, redHead: state === 'healthy' ? null : oldHead } });
      c.setForeignHolders([9001]);
      c.seams.readMainForDispatch = async () => newHead;
      c.svc.noteMainHead(oldHead);
      expect(c.svc.snapshot().queue).toEqual(expect.arrayContaining([expect.objectContaining({ headSha: oldHead })]));
      c.setForeignHolders([]);
      await c.svc.tick();
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(c.spawned[0].inputPath, 'utf-8')))
        .toMatchObject({ kind: 'main', headSha: newHead, baseSha: newHead });
    },
  );

  it.each([true, false])('uses exact local evidence before offering a retargeted main to the peer (tree matches: %s)', async (matches) => {
    const parent = sha('b');
    const c = coordinator({ mainOnPeers: true, watermark: { lastGreenHead: parent } });
    const fixture = JSON.parse(fs.readFileSync(path.join(__dirname,
      '../../fixtures/local-verify-equal-tree/pr4339-4346.json'), 'utf8')) as { records: LocalVerifyRecord[] };
    const local = record({ machineId: 'coord', baseSha: parent, mergeTree: matches ? sha('f') : sha('0'),
      startedAt: '2026-10-21T11:00:00.000Z', finishedAt: '2026-10-21T11:50:00.000Z',
      lanes: fixture.records[1].lanes });
    fs.appendFileSync(c.svc.journalPath, JSON.stringify({ v: 1, writtenAt: local.finishedAt, source: 'run', record: local }) + '\n');
    try {
      c.setForeignHolders([9001]);
      c.seams.readMainForDispatch = async () => newHead;
      c.svc.noteMainHead(oldHead);
      expect(c.svc.snapshot().queue.map(entry => entry.headSha)).toEqual([oldHead]);
      c.seams.commitInfo = async head => head === newHead
        ? { subject: 'Squash landing', parents: [parent], tree: sha('f'), files: [] } : null;
      c.seams.squashLanding = async () => ({ pr: local.pr, headSha: local.headSha });
      c.seams.squashAuditInputsUnchanged = async () => true;
      c.seams.baseHead = async () => newHead;
      await c.runTimers();
      expect(c.spawned).toHaveLength(0);
      if (matches) {
        expect(c.svc.mainHealth().lastGreenHead).toBe(newHead);
        expect(c.peer.runs()).toEqual([]);
        expect(c.svc.snapshot().queue).toEqual([]);
      } else {
        expect(c.svc.mainHealth().lastGreenHead).toBe(parent);
        expect(c.peer.runs()).toEqual([expect.objectContaining({ kind: 'main', headSha: newHead, baseSha: newHead })]);
      }
    } finally { c.svc.shutdown(); }
  });

  it('keeps work pending after an unreadable ref and only offers the freshly read head to the peer', async () => {
    const c = coordinator({ mainOnPeers: true });
    c.setForeignHolders([9001]);
    let live: string | null = null;
    c.seams.readMainForDispatch = async () => live;
    c.svc.noteMainHead(oldHead);
    await c.runTimers();
    expect(c.peer.runs()).toEqual([]);
    expect(c.svc.snapshot().queue).toEqual(expect.arrayContaining([expect.objectContaining({ headSha: oldHead })]));

    live = newHead;
    c.advance(61_000);
    await c.svc.tick();
    await c.runTimers();
    expect(c.peer.runs()).toEqual([expect.objectContaining({ kind: 'main', headSha: newHead, baseSha: newHead })]);
  });
});

// ── stacked start, peer lane ───────────────────────────────────────────

describe('stacked start — peer lane', () => {
  const notHolder = { holdsLease: false, holderMachineId: 'coord' };
  const PIN = { basePr: 1, baseHeadSha: sha('a'), headSha: sha('c'), observedMainSha: sha('b') };
  const auditOf = (dir: string) => fs.readFileSync(path.join(dir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);

  async function localParent(peerIds = ['peer1']) {
    const c = coordinator({ peerIds, watermark: { lastGreenHead: sha('b'), lastGreenAt: '2026-10-21T12:00:00.000Z' } });
    const policy = { enabled: true, groupPr: 1, preferredPeerMachineId: 'peer1', allowPeerStackOnLocal: true };
    c.svc.setRoutineMainDispatch(() => policy);
    c.svc.noteMainHead(sha('b'), false);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.spawned).toHaveLength(1);
    expect(c.peer.runs()).toEqual([]);
    return { ...c, policy };
  }

  it('counts pause time only while the peer eligible for the stacked child is idle', async () => {
    const c = await localParent(['peer2', 'peer1']);
    try {
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      c.svc.setUpdatePendingProvider(() => ({ pending: true, pendingSinceMs: c.now(), otherBlockers: false }));
      const state = c.svc as unknown as {
        peerHealth: Map<string, PeerHealth>;
        noteRestartEpisode(): { peerIdleMs: number } | null;
        noteEpisodeProgress(paused: boolean): void;
      };
      const episode = state.noteRestartEpisode();
      const idle: PeerHealth = { consecutiveFailures: 0, openUntil: null, statusAt: c.now(),
        status: { inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH } };
      state.peerHealth.clear();
      state.peerHealth.set('peer2', idle);
      c.advance(500);
      state.noteEpisodeProgress(true);
      expect(episode?.peerIdleMs).toBe(0);
      state.peerHealth.set('peer1', idle);
      c.advance(500);
      state.noteEpisodeProgress(true);
      expect(episode?.peerIdleMs).toBe(500);
    } finally { c.svc.shutdown(); }
  });

  it('passes the earlier idle peer and sends only the pinned child to the preferred peer', async () => {
    const c = await localParent(['peer2', 'peer1']);
    try {
      await c.svc.request(3);
      await c.runTimers();
      expect(c.peer.runs()).toEqual([]);
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      await c.runTimers();
      expect(c.peer.runs()).toMatchObject([{ pr: 2, stackPin: PIN }]);
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ pr: 2, peer: 'peer1' }]);
    } finally { c.svc.shutdown(); }
  });

  it.each(['off', 'peer changed', 'gap', 'parent replaced', 'parent cancelled', 'main changed',
    'parent head changed', 'child head changed', 'pin lost'])('refuses overlap at reservation if %s', async reason => {
    const c = await localParent();
    try {
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      const state = c.svc as unknown as { inFlight: { cancelled: boolean }; localStackChild: WeakMap<object, unknown> };
      let checked = false;
      c.seams.baseHead = async () => {
        checked = true;
        if (reason === 'off') c.policy.allowPeerStackOnLocal = false;
        if (reason === 'peer changed') c.policy.preferredPeerMachineId = 'peer2';
        if (reason === 'parent replaced') state.inFlight = { ...state.inFlight };
        if (reason === 'parent cancelled') state.inFlight.cancelled = true;
        if (reason === 'pin lost') state.localStackChild.delete(state.inFlight);
        if (reason === 'gap') c.seams.plannedGapAdmission = ({ machine }) => machine === 'peer1'
          ? { blocked: true, gapId: 'maintenance', phase: 'window', startAt: new Date(c.now()).toISOString(),
              endAt: new Date(c.now() + 60_000).toISOString(), purpose: 'maintenance' }
          : { blocked: false };
        return reason === 'main changed' ? sha('f') : sha('b');
      };
      if (reason === 'parent head changed') c.views[1] = view({ headRefOid: sha('f') });
      if (reason === 'child head changed') c.views[2] = view({ headRefOid: sha('f') });
      await c.runTimers();
      expect(checked).toBe(true);
      expect(c.peer.runs()).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it('does not pin a same-head replacement during admission or repin a repeated request', async () => {
    const c = await localParent();
    try {
      const state = c.svc as unknown as { inFlight: object };
      const read = c.seams.prView;
      c.seams.prView = async pr => {
        if (pr === 2) state.inFlight = { ...state.inFlight };
        return read(pr);
      };
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      c.seams.prView = read;
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'already-queued' });
      await c.runTimers();
      expect(c.peer.runs()).toEqual([]);
    } finally { c.svc.shutdown(); }
  });

  it.each(['cancel', 'replace'])('keeps the reservation exclusive through a late acceptance after parent %s', async action => {
    const c = await localParent();
    let accept!: (answer: PeerRunAnswer) => void;
    const pending = new Promise<PeerRunAnswer>(resolve => { accept = resolve; });
    try {
      const run = c.peer.client.run;
      c.peer.client.run = async (peer, request) => {
        await run(peer, request);
        return pending;
      };
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(1);
      const state = c.svc as unknown as { inFlight: { cancelled: boolean } };
      if (action === 'cancel') state.inFlight.cancelled = true;
      else state.inFlight = { ...state.inFlight };
      const attemptId = c.peer.runs()[0].attemptId;
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ pr: 2, attemptId }]);
      accept({ ok: true, attemptId });
      await c.runTimers();
      await c.svc.request(3);
      await c.runTimers();
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ pr: 2, attemptId }]);
      expect(c.peer.runs()).toHaveLength(1);
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    } finally { c.svc.shutdown(); }
  });

  /** Base PR 1 runs on the coordinator; dependent PR 2 is stacked on it and dispatched to the peer. */
  async function stackedDispatch() {
    const c = coordinator();
    await c.svc.request(1);
    await c.runTimers();
    expect(c.spawned).toHaveLength(1); // the base runs here
    expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true, status: 'queued' });
    await c.runTimers();
    return { c, req: c.peer.runs()[0] };
  }

  /** An exact green: every gating lane complete, as the promotion precheck requires (hasCompleteGreenGatingLanes). */
  const GREEN_LANES: LocalVerifyRecord['lanes'] = [
    { name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 },
    { name: 'integration', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
    { name: 'e2e', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
  ];

  /**
   * The peer answers the stacked run green and the production tick imports it. The same tick then
   * tries to promote it (tickStacked), so the fixture must be a coordinator that CAN prove a stack:
   * the four proof seams wired (baseHead comes from the harness) and an exact green record. The base
   * PR is held open, so the proof waits ("base-not-merged") and the signed green stays provisional.
   * Without these the tick ends the stack (record-not-exact-green, then proof-seams-missing) and
   * nothing is held: that was run-625.
   */
  async function stackedGreenHeld(pair?: Awaited<ReturnType<typeof stackedDispatch>>) {
    const { c, req } = pair ?? await stackedDispatch();
    c.seams.mergedPr = async () => false; // the base PR has not landed
    c.seams.commitInfo = async () => null;
    c.seams.prospectiveMergeTree = async () => null;
    c.setPrOpen(true); // the base PR stays open for the whole test
    const green = record({ pr: 2, headSha: sha('c'), baseSha: sha('a'), lanes: GREEN_LANES, attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
    c.peer.setResult(() => ({ state: 'done', record: green }));
    await c.svc.tick();
    await c.runTimers();
    // The tick imported the signed green and kept it: the stack is open and waits only on the base merge.
    const audit = auditOf(c.stateDir);
    expect(audit.filter((l) => l.event === 'stacked-start-discarded' || l.event === 'stacked-start-fallback')).toEqual([]);
    expect(audit.find((l) => l.event === 'stacked-start-pending')).toMatchObject({ pr: 2, basePr: 1, reason: 'base-not-merged' });
    expect(c.svc.stackedInfo()).toEqual([expect.objectContaining({ pr: 2, basePr: 1, provisional: true })]);
    return { c };
  }

  it('keeps the signed child reservation when its parent lands on main', async () => {
    const { c, req } = await stackedDispatch();
    try {
      expect(req.stackPin).toEqual(PIN);
      c.peer.setResult(() => ({ state: 'running' }));
      const parent = record({ machineId: 'coord', lanes: GREEN_LANES });
      await c.finish(0, ok(parent));
      const landing = sha('e');
      c.seams.baseHead = async () => landing;
      c.seams.commitInfo = async head => ({
        subject: 'parent landing', parents: [sha('b')], tree: head === landing ? parent.mergeTree : sha('f'), files: [],
      });
      c.seams.isPrOpen = async pr => pr !== PIN.basePr;
      c.svc.noteMainHead(landing, false);
      c.advance(30_000);
      await c.svc.tick();
      await c.flush();
      await c.runTimers();
      expect(c.peer.calls.filter(call => call.kind === 'cancel')).toEqual([]);
      expect(c.svc.snapshot().peers.reserved).toContainEqual(expect.objectContaining({ pr: 2, attemptId: req.attemptId, state: 'accepted' }));
      expect(c.svc.getRecord(2, PIN.headSha, 'main')).toBeNull();
    } finally { c.svc.shutdown(); }
  });

  it('persists the failed parent before cancelling its peer child and waits for a free slot', async () => {
    const { c, req } = await stackedDispatch();
    try {
      const calls = () => c.peer.calls.filter(x => x.kind === 'cancel').map(x => x.arg);
      const status = { inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, signerKeyHash: PEER_KEY_HASH };
      c.peer.setStatus({ ...status, slotBusy: true });
      c.peer.setResult(() => calls().length ? { state: 'unknown' } : { state: 'running' });
      const beforeCancel: unknown[] = [];
      const cancel = c.peer.client.cancel;
      c.peer.client.cancel = async (peer, id) => {
        beforeCancel.push(JSON.parse(fs.readFileSync(c.svc.stackIntentsPath, 'utf8')).intents[0]);
        await cancel(peer, id);
      };
      const red = record({ machineId: 'coord', outcome: 'failure', lanes: [{ ...GREEN_LANES[0], passed: 2, failed: 1 }] });
      await c.finish(0, ok(red));
      expect(beforeCancel).toMatchObject([{ pr: 2, basePr: 1, retirementReason: 'parent-failed', parentAttemptId: expect.stringMatching(/^[a-f0-9]{16}$/) }]);
      expect(calls()).toEqual([req.attemptId]);
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ pr: 2, attemptId: req.attemptId }]);
      expect(c.queueFile().entries).toContainEqual(expect.objectContaining({ pr: 2, remote: expect.objectContaining({ attemptId: req.attemptId }) }));
      expect(await c.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
      c.peer.setStatus({ ...status, slotBusy: false });
      await c.runTimers();
      expect(calls()).toEqual([req.attemptId]);
      expect(c.svc.snapshot().peers.reserved).toEqual([]);
      expect(c.svc.getRecord(2, PIN.headSha, 'main')).toBeNull();
      expect(c.spawned).toHaveLength(1);
      expect(auditOf(c.stateDir)).toContainEqual(expect.objectContaining({ event: 'stacked-start-fallback', pr: 2, reason: 'parent-failed' }));
    } finally { c.svc.shutdown(); }
  });

  it('reconciles an attempt mismatch on restore and retains the child if its endpoint has changed', async () => {
    const { c, req } = await stackedDispatch();
    try {
      const svc = c.svc as unknown as {
        queue: Array<{ pr: number; stack?: { parentAttemptId?: string } }>;
        reconcileStackIntentsAtBoot(): void;
        configuredPeers(): Array<{ machineId: string; url: string }>;
      };
      const child = svc.queue.find(e => e.pr === 2)!;
      child.stack!.parentAttemptId = '2'.repeat(32);
      const endpoints = svc.configuredPeers();
      const alternate = vi.spyOn(svc, 'configuredPeers').mockReturnValue(endpoints.map(p => ({ ...p, url: p.url + '/different' })));
      svc.reconcileStackIntentsAtBoot();
      await c.svc.tick();
      await c.flush();
      expect(JSON.parse(fs.readFileSync(c.svc.stackIntentsPath, 'utf8')).intents[0].retirementReason).toBe('parent-attempt-mismatch');
      expect(c.peer.calls.filter(x => x.kind === 'cancel')).toHaveLength(0);
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ pr: 2, attemptId: req.attemptId }]);
      alternate.mockRestore();
      c.peer.setResult(() => c.peer.calls.some(x => x.kind === 'cancel') ? { state: 'unknown' } : { state: 'running' });
      await c.svc.tick();
      await c.flush();
      expect(c.peer.calls.filter(x => x.kind === 'cancel').map(x => x.arg)).toEqual([req.attemptId]);
      expect(c.svc.snapshot().peers.reserved).toEqual([]);
      expect(c.svc.getRecord(2, PIN.headSha, 'main')).toBeNull();
    } finally { c.svc.shutdown(); }
  });

  it('does not signal a peer if the failed parent cannot be written durably', async () => {
    const { c, req } = await stackedDispatch();
    try {
      const writer = vi.spyOn(c.svc as unknown as { persistStackIntents(): boolean }, 'persistStackIntents').mockReturnValue(false);
      await c.finish(0, ok(record({ machineId: 'coord', outcome: 'failure', lanes: [{ ...GREEN_LANES[0], passed: 2, failed: 1 }] })));
      await c.svc.tick();
      await c.runTimers();
      expect(c.peer.calls.filter(x => x.kind === 'cancel')).toHaveLength(0);
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ pr: 2, attemptId: req.attemptId }]);
      writer.mockRestore();
    } finally { c.svc.shutdown(); }
  });

  it('never signals the child for a different failed attempt of the same parent', async () => {
    const { c, req } = await stackedDispatch();
    try {
      const svc = c.svc as unknown as { parentFailed(record: LocalVerifyRecord, attempt: string): void };
      svc.parentFailed(record({ machineId: 'coord', outcome: 'failure' }), '1'.repeat(32));
      await c.svc.tick();
      await c.runTimers();
      expect(c.peer.calls.filter(x => x.kind === 'cancel')).toEqual([]);
      expect(c.svc.snapshot().peers.reserved).toMatchObject([{ pr: 2, attemptId: req.attemptId }]);
    } finally { c.svc.shutdown(); }
  });

  it('a verified peer parent failure stops exactly the local child, with fallback only on exit', async () => {
    const c = coordinator();
    try {
      c.setForeignHolders([9001]);
      await c.svc.request(1);
      await c.runTimers();
      const [req] = c.peer.runs();
      c.setForeignHolders([]);
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      await c.runTimers();
      expect(c.spawned).toHaveLength(1);
      c.peer.setResult(() => ({ state: 'done', record: record({ outcome: 'failure',
        lanes: [{ ...GREEN_LANES[0], passed: 2, failed: 1 }],
        attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 } }) }));
      c.advance(60_000);
      await c.svc.tick();
      await c.flush();
      expect(c.killed).toContainEqual({ pgid: c.spawned[0].pid, signal: 'SIGTERM' });
      expect(auditOf(c.stateDir).some(row => row.event === 'stacked-start-fallback')).toBe(false);
      await c.finish(0, null);
      expect(auditOf(c.stateDir)).toContainEqual(expect.objectContaining({ event: 'stacked-start-fallback', pr: 2, reason: 'parent-failed' }));
      expect(c.svc.getRecord(2, PIN.headSha, 'main')).toBeNull();
      expect(c.spawned).toHaveLength(1);
    } finally { c.svc.shutdown(); }
  });

  it('retains the one-child limit after a signed provisional green leaves the queue', async () => {
    const c = await localParent();
    try {
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      await c.runTimers();
      await stackedGreenHeld({ c, req: c.peer.runs()[0] });
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      expect(await c.svc.requestStacked(3, 1)).toMatchObject({ ok: true });
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(1);
    } finally { c.svc.shutdown(); }
  });

  it('never promotes a signed child after its parent fails', async () => {
    const c = await localParent();
    try {
      expect(await c.svc.requestStacked(2, 1)).toMatchObject({ ok: true });
      await c.runTimers();
      await stackedGreenHeld({ c, req: c.peer.runs()[0] });
      const red = record({ machineId: 'coord', outcome: 'failure',
        lanes: [{ ...GREEN_LANES[0], passed: 2, failed: 1 }] });
      await c.finish(0, { kind: 'record', record: red, reasons: ['lane-failed:unit:1'], overlaps: [], keptWorktree: null });
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
      expect(auditOf(c.stateDir)).toContainEqual(expect.objectContaining({
        event: 'stacked-start-fallback', pr: 2, reason: 'base-red',
      }));
    } finally { c.svc.shutdown(); }
  });

  it('the coordinator pins the dispatched request: base = the base PR head, with the stack pin the peer signs back', async () => {
    const { c, req } = await stackedDispatch();
    expect(req).toMatchObject({ pr: 2, headSha: sha('c'), baseSha: sha('a'), stackPin: PIN });
    expect(parsePeerRunRequest(JSON.parse(JSON.stringify(req)))).toBeTruthy();
    const atSend = c.peer.queueAtSend() as { entries: Array<{ pr: number; baseSha: string; stack?: unknown; remote?: { dispatched: Record<string, unknown>; requestDigest?: string } }> };
    const e = atSend.entries.find((x) => x.pr === 2)!;
    expect(e).toMatchObject({ baseSha: sha('a'), stack: { basePr: 1, baseHeadSha: sha('a'), observedMainSha: sha('b') } });
    expect(e.remote!.dispatched.stackPin).toEqual(PIN);
    expect(e.remote!.requestDigest).toBe(requestDigest(req)); // the signed digest covers the pin
  });

  it('the peer child runs on the pinned base head and classifies main→head; a moved base head is refused', async () => {
    const { req } = await stackedDispatch();
    const h = harness({ peerOnly: true, machineId: 'peer1' });
    h.svc.setPeerWiring({ peerRoleEnabled: () => true });
    expect(await h.svc.peerRun(parsePeerRunRequest(JSON.parse(JSON.stringify(req)))!, notHolder)).toEqual({ ok: true, attemptId: req.attemptId });
    const input = JSON.parse(fs.readFileSync(h.spawned[0].inputPath, 'utf-8')) as Record<string, unknown>;
    expect(input).toMatchObject({ pr: 2, headSha: sha('c'), baseSha: sha('a'), stackReviewBaseSha: sha('b') });

    const moved = harness({ peerOnly: true, machineId: 'peer1', views: { 1: view({ headRefOid: sha('9') }), 2: view({ headRefOid: sha('c') }) } });
    moved.svc.setPeerWiring({ peerRoleEnabled: () => true });
    expect(await moved.svc.peerRun(parsePeerRunRequest(JSON.parse(JSON.stringify(req)))!, notHolder)).toEqual({ ok: false, reason: 'head-moved' });
    expect(moved.spawned).toHaveLength(0);
  });

  it('a red stacked answer is discarded and cannot start an ordinary verify before the parent lands', async () => {
    const { c, req } = await stackedDispatch();
    const red = record({ pr: 2, headSha: sha('c'), baseSha: sha('a'), outcome: 'failure',
      lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 2, failed: 1, skipped: 0, todo: 0, seconds: 1 }],
      attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 } });
    c.peer.setResult(() => ({ state: 'done', record: red }));
    await c.svc.tick();
    await c.runTimers();
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    expect(auditOf(c.stateDir).find((l) => l.event === 'stacked-start-discarded')).toMatchObject({ pr: 2, reason: 'stacked-run-failure' });
    expect(c.svc.stackedInfo()).toEqual([]);
    expect(c.peer.runs().slice(1).some(r => r.pr === 2)).toBe(false);
    expect(c.svc.snapshot().queue.some(e => e.pr === 2)).toBe(false);
    expect(await c.svc.request(2)).toEqual({ ok: false, code: 'stack-dependency-held' });
  });

  it('a green stacked answer is held with its exact signed evidence, unindexed, and restores from its own file on the same bytes', async () => {
    const { c } = await stackedGreenHeld();
    const key = `2:${sha('c')}`;
    type Prov = { record: unknown; source: string; signedImport?: { res: { record: unknown }; m: { dispatched: { stackPin?: unknown } } } };
    const held = (c.svc as unknown as { stackProvisional: Map<string, Prov> }).stackProvisional.get(key)!;
    expect(held.source).toBe('peer');
    expect(held.record).toBe(held.signedImport!.res.record); // the signed object itself, never a copy
    expect(held.signedImport!.m.dispatched.stackPin).toEqual(PIN);
    expect(c.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    const file = path.join(c.stateDir, 'state', 'local-verify', 'stacked-provisional.json');
    const stored = JSON.parse(fs.readFileSync(file, 'utf-8')) as { items: Array<Record<string, unknown>> };
    expect(stored.items).toHaveLength(1);
    expect(stored.items[0]).toMatchObject({ key, source: 'peer', signedImport: { m: { dispatched: { stackPin: PIN } } } });
    expect(stored.items[0]).not.toHaveProperty('record'); // only the signed answer, as received
    // A second service on the same state reads the intents and the store: the held record is the stored signed record.
    const again = harness({ stateDir: c.stateDir });
    const internals = again.svc as unknown as { loadStackIntents(): void; loadStackProvisional(): void; stackProvisional: Map<string, Prov> };
    internals.loadStackIntents();
    internals.loadStackProvisional();
    const restored = internals.stackProvisional.get(key)!;
    expect(restored.record).toBe(restored.signedImport!.res.record);
    expect(restored.record).toEqual(JSON.parse(JSON.stringify(held.record)));
    expect(again.svc.getRecord(2, sha('c'), 'main')).toBeNull();
    again.svc.shutdown();
  });

  it('before promotion a restored peer green is checked again: pins and signature under current trust; a changed or unverifiable receipt is refused', async () => {
    const { c } = await stackedGreenHeld();
    const key = `2:${sha('c')}`;
    const file = path.join(c.stateDir, 'state', 'local-verify', 'stacked-provisional.json');
    const saved = fs.readFileSync(file, 'utf-8');
    type Internals = {
      loadStackIntents(): void; loadStackProvisional(): void;
      stackIntents: Map<string, unknown>; stackProvisional: Map<string, unknown>;
      stackSignedEvidenceProblem(intent: unknown, prov: unknown): string | null;
    };
    /** A fresh coordinator on the same state (a restart), with the given key lookup, reading the given saved file. */
    const restarted = (fileText: string, keyLookupFactory: (() => MachineKeyLookup) | null) => {
      fs.writeFileSync(file, fileText);
      const r = harness({ stateDir: c.stateDir });
      r.svc.setPeerWiring({ keyLookupFactory });
      const i = r.svc as unknown as Internals;
      i.loadStackIntents();
      i.loadStackProvisional();
      const prov = i.stackProvisional.get(key);
      const why = prov ? i.stackSignedEvidenceProblem(i.stackIntents.get(key), prov) : 'not-restored';
      r.svc.shutdown();
      return why;
    };
    // The saved green survives the restart and its signed evidence still holds, checked fresh.
    expect(restarted(saved, pinnedPeerKeys)).toBeNull();
    // Changed receipt: the record bytes no longer match the peer's signature.
    const o = JSON.parse(saved) as { items: Array<{ signedImport: { res: { record: Record<string, unknown> }; m: { dispatched: { stackPin: Record<string, unknown> } } } }> };
    const tampered = JSON.parse(JSON.stringify(o));
    tampered.items[0].signedImport.res.record.finishedAt = '2026-10-21T12:25:00.000Z';
    expect(restarted(JSON.stringify(tampered), pinnedPeerKeys)).toBe('signed-evidence-signature-bad');
    // Changed pin in the saved marker (still shape-valid, so the load keeps it): refused against the open intent.
    const repinned = JSON.parse(JSON.stringify(o));
    repinned.items[0].signedImport.m.dispatched.stackPin.observedMainSha = sha('e');
    expect(restarted(JSON.stringify(repinned), pinnedPeerKeys)).toBe('stack-pin-mismatch');
    // Unverifiable: the peer's key is no longer pinned here (revoked or rotated since the import).
    expect(restarted(saved, () => () => ({ status: 'unknown' }))).toBe('signed-evidence-signature-unknown-key');
    // No key lookup wired yet: never promoted on unchecked evidence (the precheck waits, bounded by provisionalMaxMs).
    expect(restarted(saved, null)).toBe('signed-evidence-lookup-unavailable');
  });

  it('never attaches a stack to an ordinary dependent already running on a peer', async () => {
    const c = coordinator();
    await c.svc.request(1);
    await c.runTimers();
    await c.svc.request(2); // ordinary, reserved by the peer
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([2]);
    expect(await c.svc.requestStacked(2, 1)).toEqual({ ok: false, code: 'stack-dependent-active' });
    expect(c.peer.runs()[0].stackPin).toBeUndefined();
    expect(c.svc.stackedInfo()).toEqual([]);
  });

  it('stackImportProblem accepts only the exact pinned inputs', () => {
    const entry = { headSha: sha('c'), stack: { basePr: 1, baseHeadSha: sha('a'), observedMainSha: sha('b') } };
    const m = { dispatched: { ...marker().dispatched, pr: 2, headSha: sha('c'), baseSha: sha('a'), stackPin: PIN } };
    const rec = { headSha: sha('c'), baseSha: sha('a') };
    expect(stackImportProblem(entry, m, rec)).toBeNull();
    expect(stackImportProblem({ headSha: sha('c') }, m, rec)).toBe('stack-pin-missing');
    expect(stackImportProblem(entry, { dispatched: { ...m.dispatched, stackPin: undefined } }, rec)).toBe('stack-pin-missing');
    for (const change of [{ basePr: 3 }, { baseHeadSha: sha('d') }, { observedMainSha: sha('d') }, { headSha: sha('d') }]) {
      expect(stackImportProblem(entry, { dispatched: { ...m.dispatched, stackPin: { ...PIN, ...change } } }, rec)).toBe('stack-pin-mismatch');
    }
    expect(stackImportProblem(entry, { dispatched: { ...m.dispatched, baseSha: sha('b') } }, rec)).toBe('stack-pin-mismatch');
    expect(stackImportProblem(entry, m, { headSha: sha('c'), baseSha: sha('b') })).toBe('stacked-base-not-pinned');
  });
});

// ── lead view of a busy or draining peer (upgrades/next/lead-peer-status-fresh.md) ──

describe('coordinator — the lead view of a peer running its attempt stays fresh', () => {
  type PeerRow = { machineId: string; status: PeerStatus | null; statusAgeMs: number | null; outstandingAttemptId: string | null; consecutiveFailures: number };
  const row = (c: ReturnType<typeof coordinator>): PeerRow => c.svc.snapshot().peers.configured.find((p) => p.machineId === 'peer1') as PeerRow;
  const statusCalls = (c: ReturnType<typeof coordinator>) => c.peer.calls.filter((x) => x.kind === 'status').length;
  const DRAIN = { until: null, reason: 'owner needs the machine', setAt: '2026-10-21T12:00:30.000Z', setBy: 'owner' };

  /** PR 1 handed to peer1 (the local slot is held by another suite); returns the attempt id. */
  async function busyPeer() {
    const c = coordinator();
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    expect(c.peer.runs().map((r) => r.pr)).toEqual([1]);
    return { c, attemptId: c.peer.runs()[0].attemptId };
  }

  it('re-reads the busy peer after statusMs and shows its inFlight and drain; no read within statusMs', async () => {
    const { c, attemptId } = await busyPeer();
    const before = statusCalls(c);
    // The peer now runs our attempt and its owner drained it.
    c.peer.setStatus({ inFlight: { attemptId, pr: 1 }, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: true, signerKeyHash: PEER_KEY_HASH, draining: DRAIN });
    c.advance(PEER_LIMITS.statusMs - 1);
    await c.svc.tick();
    await c.runTimers();
    expect(statusCalls(c)).toBe(before); // still within the throttle: no extra read
    expect(row(c).status?.inFlight).toBeNull(); // the pre-dispatch snapshot, with its age shown
    expect(row(c).statusAgeMs).toBe(PEER_LIMITS.statusMs - 1);
    c.advance(1);
    await c.svc.tick();
    await c.runTimers();
    expect(statusCalls(c)).toBe(before + 1);
    const r = row(c);
    expect(r.status?.inFlight).toEqual({ attemptId, pr: 1 });
    expect(r.status?.slotBusy).toBe(true);
    expect(r.status?.draining).toMatchObject({ reason: 'owner needs the machine', setBy: 'owner' });
    expect(r.statusAgeMs).toBe(0);
    expect(r.outstandingAttemptId).toBe(attemptId);
  });

  it('never dispatches to the busy peer, even when its fresh status reads idle', async () => {
    const { c, attemptId } = await busyPeer();
    await c.svc.request(2);
    for (let i = 0; i < 4; i++) { c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); await c.runTimers(); }
    expect(c.peer.runs().map((r) => r.pr)).toEqual([1]); // one outstanding attempt per peer, as before
    expect(c.svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 1, peer: 'peer1', attemptId })]);
    expect(c.svc.snapshot().queue.find((e) => e.pr === 2)?.remote).toBeUndefined();
  });

  it('a failed status read on the busy peer counts nothing and leaves its attempt alone', async () => {
    const { c, attemptId } = await busyPeer();
    c.peer.setStatus(null); // the status endpoint stops answering; the result poll still answers "running"
    for (let i = 0; i < PEER_LIMITS.breakerFailures + 2; i++) { c.advance(PEER_LIMITS.statusMs); await c.svc.tick(); await c.runTimers(); }
    expect(c.signals.filter((s) => s.startsWith('local-verify:peer-breaker'))).toEqual([]);
    expect(c.peer.calls.filter((x) => x.kind === 'cancel')).toEqual([]);
    expect(c.peer.runs()).toHaveLength(1);
    expect(c.svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 1, attemptId })]);
    const r = row(c);
    expect(r.status).toBeNull(); // shown as unread, with its age, never as idle
    expect(r.statusAgeMs).toBe(0);
    expect(r.consecutiveFailures).toBe(0);
    expect(r.outstandingAttemptId).toBe(attemptId);
  });

  it('a never-read peer shows a null age; a peer with no attempt of ours shows no attempt marker', async () => {
    const fresh = coordinator();
    expect(row(fresh)).toMatchObject({ status: null, statusAgeMs: null, outstandingAttemptId: null });
    const c = coordinator({ peerIds: ['peer1', 'peer2'] });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    const rows = c.svc.snapshot().peers.configured as PeerRow[];
    expect(rows.find((p) => p.machineId === 'peer1')).toMatchObject({ outstandingAttemptId: c.peer.runs()[0].attemptId, statusAgeMs: 0 });
    expect(rows.find((p) => p.machineId === 'peer2')).toMatchObject({ outstandingAttemptId: null });
  });

  it('a status read taken while busy is re-read before the peer is offered work again, and the next PR then goes to it', async () => {
    const { c, attemptId } = await busyPeer();
    const req = c.peer.runs()[0];
    // Time T: a pump (no tick, so no result poll) runs the dispatch; its busy-time read sees our attempt running.
    c.advance(PEER_LIMITS.statusMs);
    c.peer.setStatus({ inFlight: { attemptId, pr: 1 }, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: true, signerKeyHash: PEER_KEY_HASH });
    const beforeBusy = statusCalls(c);
    await c.svc.request(2); // stays queued: the local slot is held by another suite and peer1 holds PR 1
    await c.runTimers();
    expect(statusCalls(c)).toBe(beforeBusy + 1);
    expect(c.peer.runs().map((r) => r.pr)).toEqual([1]);
    // Before T + statusMs: the attempt finishes while the cached status still shows it in flight.
    c.advance(1);
    expect(row(c).status?.inFlight).toEqual({ attemptId, pr: 1 });
    c.peer.setStatus({ inFlight: null, verifierVersion: '1.0.0', policyHash: POLICY, slotBusy: false, signerKeyHash: PEER_KEY_HASH });
    c.peer.setResult(() => ({ state: 'done', record: record({
      pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, machineId: 'peer1', startedAt: new Date(Date.parse('2026-10-21T12:00:00.000Z') + 60_000).toISOString(),
      attempt: { id: req.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
    }) }));
    const beforeEnd = statusCalls(c);
    await c.svc.tick(); // the result poll imports PR 1; the dispatch that follows re-reads peer1 although its read is 1 ms old
    await c.runTimers();
    expect(c.svc.snapshot().queue.some((e) => e.pr === 1)).toBe(false);
    expect(statusCalls(c)).toBe(beforeEnd + 1);
    expect(c.peer.runs().map((r) => r.pr)).toEqual([1, 2]);
    expect(c.svc.snapshot().peers.reserved).toEqual([expect.objectContaining({ pr: 2, peer: 'peer1' })]);
    expect(row(c).status?.inFlight).toBeNull();
  });
});

describe('coordinator peer base retirement', () => {
  async function active() {
    const c = coordinator();
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.runTimers();
    const [request] = c.peer.runs();
    expect(request.baseSha).toBe(sha('b'));
    let main = request.baseSha;
    c.seams.baseHead = async () => main;
    c.seams.commitInfo = async head => ({ subject: 'landing', parents: [sha('b')], tree: head, files: [] });
    const cancelled = () => c.peer.calls.filter(x => x.kind === 'cancel').map(x => x.arg);
    c.peer.setResult(id => cancelled().includes(id) ? { state: 'unknown' } : { state: 'running' });
    const tick = async () => { await c.svc.tick(); await c.flush(); await c.runTimers(); };
    await tick();
    return { c, request, cancelled, tick, move: (next = sha('d')) => { main = next; } };
  }

  it('keeps the original endpoint across a legacy result lookup', async () => {
    const { c, request } = await active();
    const marker = (c.svc as unknown as { queue: Array<{ remote?: RemoteMarker }> })
      .queue.find(e => e.remote?.attemptId === request.attemptId)!.remote!;
    delete marker.endpointDigest;
    const read = vi.fn(async () => true);
    c.seams.completionOpen = read;
    c.peer.setResult(() => {
      c.svc.setPeerWiring({ peers: () => [{ machineId: 'peer1', url: 'http://changed:4042' }] });
      return { state: 'done', record: record({ attempt: { id: request.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 } }) };
    });
    c.advance(90_000);
    await c.svc.tick();
    expect(read).toHaveBeenCalledOnce();
    expect(c.svc.getRecord(1, request.headSha, 'main')).toBeNull();
    c.svc.shutdown();
  });

  it.each(['success', 'closed', 'unknown', 'lease', 'revision', 'main', 'replacement', 'endpoint', 'shutdown', 'expired', 'unsigned'])(
    'bounds a delayed completion and rechecks ownership on %s', async scenario => {
      const { c, request } = await active();
      const svc = c.svc as unknown as {
        tickWaitingList(): Promise<void>;
        queue: Array<{ remote?: RemoteMarker }>;
        peerPrRevision: WeakMap<RemoteMarker, number>;
        retriedMainHeadRevision: number;
      };
      const progress = vi.spyOn(svc, 'tickWaitingList');
      const entry = svc.queue.find(e => e.remote?.attemptId === request.attemptId)!;
      const marker = entry.remote!;
      let finish!: (value: boolean | null) => void;
      const read = vi.fn(() => new Promise<boolean | null>(resolve => { finish = resolve; }));
      c.seams.completionOpen = read;
      if (scenario === 'unsigned') c.peer.signAs(null);
      c.peer.setResult(() => ({ state: 'done', record: record({
        startedAt: new Date(c.now()).toISOString(),
        attempt: { id: request.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
      }) }));
      c.advance(90_000);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        let returned = false;
        const polling = c.svc.tick().then(() => { returned = true; });
        await c.flush();
        expect(read).toHaveBeenCalledTimes(1);
        c.advance(6000);
        await vi.advanceTimersByTimeAsync(6000);
        await c.flush();
        expect(returned).toBe(true);
        await polling;
        expect(read).toHaveBeenCalledWith(1);
        progress.mockClear();
        await c.svc.tick();
        expect(progress).toHaveBeenCalledTimes(1);
        expect(read).toHaveBeenCalledTimes(1);
        expect(c.svc.getRecord(1, request.headSha, 'main')).toBeNull();
        if (scenario === 'lease') c.setEpoch(8);
        if (scenario === 'revision') svc.peerPrRevision.set(marker, 42);
        if (scenario === 'main') svc.retriedMainHeadRevision++;
        if (scenario === 'replacement') entry.remote = { ...marker, attemptId: '9'.repeat(32) };
        if (scenario === 'endpoint') c.svc.setPeerWiring({
          peers: () => [{ machineId: 'peer1', url: 'http://changed:4042' }],
        });
        if (scenario === 'shutdown') c.svc.shutdown();
        const remaining = scenario === 'expired' ? 39_000 : 32_000;
        c.advance(remaining);
        await vi.advanceTimersByTimeAsync(remaining);
        if (scenario === 'expired') {
          const late = finish;
          // The controller expired, but the command has not called back yet.
          for (let i = 0; i < 2; i++) {
            c.advance(30_000);
            await c.svc.tick();
            expect(read).toHaveBeenCalledTimes(1);
          }
          late(true);
          await c.flush();
          expect(c.svc.getRecord(1, request.headSha, 'main')).toBeNull();
          c.advance(30_000);
          const next = c.svc.tick();
          await c.flush();
          expect(read).toHaveBeenCalledTimes(2);
          finish(true);
          await next;
          expect(c.svc.getRecord(1, request.headSha, 'main')?.outcome).toBe('success');
          return;
        }
        finish(scenario === 'unknown' ? null : scenario !== 'closed');
        await c.flush();
        const imported = c.svc.getRecord(1, request.headSha, 'main');
        if (scenario === 'success') expect(imported?.outcome).toBe('success');
        else expect(imported).toBeNull();
      } finally { vi.useRealTimers(); c.svc.shutdown(); }
    });

  it.each(['wrong-attempt', 'unsigned', 'wrong-signer'])('retains a closed reservation after a %s completion', async fault => {
    const { c, request, cancelled, tick } = await active();
    c.setPrOpen(false);
    if (fault !== 'wrong-attempt') c.peer.signAs(fault === 'unsigned' ? null : 'peer2');
    c.peer.setResult(() => ({ state: 'done', record: record({
      startedAt: new Date(c.now()).toISOString(),
      attempt: { id: fault === 'wrong-attempt' ? '9'.repeat(32) : request.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
    }) }));
    c.advance(30_000);
    await tick();
    expect(cancelled()).toEqual([]);
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(request.attemptId);
    expect(c.svc.getRecord(1, request.headSha, 'main')).toBeNull();
  });

  it.each(['hold', 'endpoint'])('checks a changed %s after the final running answer', async fault => {
    const { c, request, cancelled, tick } = await active();
    c.setPrOpen(false);
    const svc = c.svc as unknown as { operatorHeld(pr: number): boolean; configuredPeers(): Array<{ machineId: string; url: string }> };
    const targets = svc.configuredPeers();
    c.peer.setResult(() => {
      if (fault === 'hold') vi.spyOn(svc, 'operatorHeld').mockReturnValue(true);
      else vi.spyOn(svc, 'configuredPeers').mockReturnValue(targets.map(p => ({ ...p, url: p.url + '/reassigned' })));
      return { state: 'running' };
    });
    await tick();
    expect(cancelled()).toEqual([]);
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(request.attemptId);
  });

  it('leaves a slow peer reserved while a second peer confirms closure', async () => {
    const c = coordinator({ peerIds: ['peer1', 'peer2'] });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    const [slow, fast] = c.peer.runs();
    let release!: (open: boolean) => void;
    let reads = 0;
    c.seams.isPrOpen = async pr => pr === slow.pr
      ? new Promise<boolean>(resolve => { reads++; release = resolve; }) : false;
    c.peer.setResult(id => c.peer.calls.some(x => x.kind === 'cancel' && x.arg === id) ? { state: 'unknown' } : { state: 'running' });
    await c.svc.tick();
    await c.flush();
    await c.svc.tick();
    await c.flush();
    expect(reads).toBe(1);
    expect(c.peer.calls.filter(x => x.kind === 'cancel').map(x => x.arg)).toEqual([fast.attemptId]);
    expect(c.svc.snapshot().peers.reserved.map(x => x.attemptId)).toEqual([slow.attemptId]);
    release(true);
    await c.flush();
  });

  it.each(['epoch', 'wrong-attempt', 'unsigned', 'legacy-unknown', 'legacy-missing'])('retains a disputed reservation after %s', async fault => {
    const { c, request, cancelled, tick, move } = await active();
    const svc = c.svc as unknown as { queue: Array<{ remote: RemoteMarker }>; configuredPeers(): unknown[] };
    const marker = svc.queue[0].remote;
    if (fault.startsWith('legacy')) {
      delete marker.endpointDigest;
      if (fault === 'legacy-missing') vi.spyOn(svc, 'configuredPeers').mockReturnValue([]);
      c.peer.setResult(() => ({ state: 'unknown' }));
    } else {
      c.peer.setResult(() => ({ state: 'running' }));
      move();
      await tick();
      expect(c.queueFile().entries[0].remote).toMatchObject({ staleRetiring: sha('d') });
      if (fault === 'epoch') {
        c.setEpoch(8);
        c.peer.setResult(() => null);
      } else {
        if (fault === 'unsigned') c.peer.signAs(null);
        c.peer.setResult(() => ({ state: 'done', record: record({
          attempt: { id: fault === 'wrong-attempt' ? '9'.repeat(32) : request.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 },
        }) }));
      }
    }
    const before = cancelled();
    c.advance(4 * 60 * 60_000);
    await tick();
    expect(cancelled()).toEqual(before);
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(request.attemptId);
    expect(c.peer.runs()).toHaveLength(1);
  });

  it('starts slow completion checks together', async () => {
    const c = coordinator({ peerIds: ['peer1', 'peer2'] });
    c.setForeignHolders([9001]);
    await c.svc.request(1);
    await c.svc.request(2);
    await c.runTimers();
    c.peer.setResult(() => ({ state: 'done', record: record() }));
    const reads = new Map<number, number>();
    const pending: Array<() => void> = [];
    c.seams.isPrOpen = async pr => {
      reads.set(pr, (reads.get(pr) ?? 0) + 1);
      if (reads.get(pr) === 1) return true;
      return new Promise<boolean>(resolve => pending.push(() => resolve(true)));
    };
    const polling = c.svc.tick();
    await c.flush();
    expect(pending).toHaveLength(2);
    pending.forEach(resolve => resolve());
    await polling;
  });

  it('rechecks a landing that arrived during a result read', async () => {
    const { c, request, move, cancelled } = await active();
    let release!: (value: PeerResult) => void;
    c.peer.setResult(() => new Promise<PeerResult>(resolve => { release = resolve; }));
    c.advance(300_000);
    const polling = c.svc.tick();
    await c.flush();
    move();
    (c.svc as unknown as { checkPeerBases(): void }).checkPeerBases();
    c.peer.setResult(id => cancelled().includes(id) ? { state: 'unknown' } : { state: 'running' });
    release({ state: 'running' });
    await polling;
    await c.flush();
    expect(cancelled()).toEqual([request.attemptId]);
  });

  it('refreshes inside the ordinary poll interval after a landing just after the last scan', async () => {
    const { c, request, cancelled, tick, move } = await active();
    move();
    c.advance(30_000);
    await tick();
    expect(cancelled()).toEqual([request.attemptId]);
    expect(c.peer.runs()).toHaveLength(2);
    expect(c.peer.runs()[1]).toMatchObject({ pr: 1, headSha: request.headSha, baseSha: sha('d') });
    expect(c.peer.runs()[1].attemptId).not.toBe(request.attemptId);
    expect(c.queueFile().entries).toHaveLength(1);
  });

  it.each(['release', 'equal', 'unreadable', 'held', 'lease', 'finished'])('keeps %s evidence', async why => {
    const { c, cancelled, tick, move } = await active();
    move();
    if (why === 'held') vi.spyOn(c.svc as unknown as { operatorHeld(pr: number): boolean }, 'operatorHeld').mockReturnValue(true);
    if (why === 'finished') c.peer.setResult(() => ({ state: 'done', record: record() }));
    c.seams.commitInfo = async head => {
      if (why === 'lease') c.setEpoch(8);
      if (why === 'unreadable') return null;
      if (why === 'release' && head === sha('d')) return {
        subject: 'chore: release v1.2.3 [skip ci]', parents: [sha('b')], tree: head,
        files: [{ filename: 'package-lock.json' }], releaseDelta: '4'.repeat(64),
      };
      return { subject: 'landing', parents: [], tree: why === 'equal' ? sha('f') : head, files: [] };
    };
    await tick();
    expect(cancelled()).toEqual([]);
    expect(c.peer.runs()).toHaveLength(1);
  });

  it.each([['src/other.ts', true], ['src/own.ts', false]])('a landing that changes %s: the peer run is kept = %s', async (filename, kept) => {
    const { c, cancelled, tick, move, request } = await active();
    c.seams.commitInfo = async head => ({ subject: 'fix: a landing (#2)', parents: [sha('b')], tree: head, files: null });
    c.seams.changedPaths = async (_from, to) => [to === sha('d') ? filename : 'src/own.ts'];
    move();
    await tick();
    expect(cancelled()).toEqual(kept ? [] : [request.attemptId]);
  });

  // 26 Dec, #5320: two landings 26 seconds apart made two releases, and the second one cut the run after seven minutes.
  it.each([
    ['two certified releases', true, {}],
    ['a release, then one without its certificate', false, { releaseDelta: undefined }],
    ['a release, then one that touches another path', false, { files: [{ filename: 'src/other.ts' }] }],
    ['a release, then a commit that shares a file', false, { subject: 'fix: a landing (#2)', releaseDelta: undefined }],
  ])('main moves by %s: the peer run is kept = %s', async (_name, kept, second) => {
    const { c, cancelled, tick, move, request } = await active();
    const release = { subject: 'chore: release v1.2.3 [skip ci]', files: [{ filename: 'package-lock.json' }], releaseDelta: '4'.repeat(64) };
    c.seams.commitInfo = async head => ({ tree: head, ...(head === sha('d') ? { ...release, ...second, parents: [sha('7')] }
      : head === sha('7') ? { ...release, parents: [sha('b')] } : { subject: 'parent', parents: [], files: [] }) }) as never;
    c.seams.changedPaths = async () => ['src/own.ts'];
    move();
    await tick();
    expect(cancelled()).toEqual(kept ? [] : [request.attemptId]);
    expect(c.peer.runs()).toHaveLength(kept ? 1 : 2);
  });

  it('checks completion after reading the protected head', async () => {
    const { c, cancelled, tick, move } = await active();
    let reads = 0;
    move();
    c.seams.baseHead = async () => {
      if (++reads === 2) c.peer.setResult(() => ({ state: 'done', record: record() }));
      return sha('d');
    };
    await tick();
    expect(reads).toBeGreaterThanOrEqual(2);
    expect(cancelled()).toEqual([]);
  });

  it('holds the original reservation if the replacement cannot be saved', async () => {
    const { c, cancelled, tick, move, request } = await active();
    const target = c.svc as unknown as { persistQueue(): boolean };
    const persist = target.persistQueue.bind(target);
    const spy = vi.spyOn(target, 'persistQueue').mockImplementation(() => cancelled().length === 0 && persist());
    move();
    await tick();
    expect(c.queueFile().entries[0].remote).toMatchObject({ staleRetiring: sha('d') });
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(request.attemptId);
    spy.mockRestore();
    await tick();
    expect(cancelled()).toEqual([request.attemptId]);
    expect(c.peer.runs()).toHaveLength(2);
  });

  it('waits through the kill grace for a fresh free slot without another tick', async () => {
    const { c, tick, move, cancelled, request } = await active();
    const real = c.peer.client.status;
    const before = c.now();
    let busy = 10;
    c.peer.client.status = async peer => {
      const status = await real(peer);
      if (busy-- > 0 && status) {
        c.advance(1000);
        return { ...status, slotBusy: true };
      }
      return status;
    };
    move();
    await tick();
    expect(c.peer.runs()).toHaveLength(1);
    await c.runTimers();
    await c.runTimers();
    expect(c.now() - before).toBe(10_000);
    expect(cancelled()).toEqual([request.attemptId]);
    expect(c.peer.runs()[1]?.baseSha).toBe(sha('d'));
  });

  it('clears unconfirmed cancellation intent when the attempt is still running on current main', async () => {
    const { c, tick, move, request, cancelled } = await active();
    c.peer.setResult(() => ({ state: 'running' }));
    move();
    await tick();
    expect(c.queueFile().entries[0].remote).toMatchObject({ staleRetiring: sha('d') });
    move(sha('b'));
    await tick();
    expect(c.queueFile().entries[0].remote).not.toHaveProperty('staleRetiring');
    expect(cancelled()).toEqual([request.attemptId]);
    expect(c.peer.runs()).toHaveLength(1);
  });

  it.each([false, true])('binds closure reads and cancellation to slot zero while a sibling runs (wrong=%s)', async wrong => {
    const c = coordinator({peerExtra: {slots: 2}});
    c.setForeignHolders([9001]);
    c.svc.setPeerWiring({peerFit: () => ({ eligible: true, reason: 'ok', score: 1,
      reading: { cpuIdlePctWindow: 50, loadPerCore: 0.5, chargePts: 0, loadThreshold: 1 } })});
    const reads: unknown[][] = [], cancels: unknown[][] = [];
    const other = {pr: 2, attemptId: '9'.repeat(32)};
    const status = c.peer.client.status;
    c.peer.client.status = async target => {
      const req = c.peer.runs()[0];
      const active = req && !cancels.length ? {attemptId: req.attemptId, pr: req.pr} : null;
      return { ...(await status(target))!, inFlight: active ?? (req ? other : null), slotBusy: !!req,
        slots: [{slotId: 0, busy: !!req, inFlight: active, ...(!active ? {vacant: true as const} : {})},
          {slotId: 1, busy: !!req, inFlight: req ? other : null}] };
    };
    c.peer.setRun(req => ({ok: true, slotId: req.slotId, attemptId: req.attemptId}));
    c.peer.client.result = async (_peer, id, slot) => {
      reads.push([id, slot]);
      return cancels.length ? {state: 'unknown'} : {state: 'running', slotId: wrong ? 1 : 0};
    };
    c.peer.client.cancel = async (_peer, id, slot) => { cancels.push([id, slot]); };
    try {
      await c.svc.request(1);
      await c.runTimers();
      const req = c.peer.runs()[0];
      expect(req.slotId).toBe(0);
      c.seams.baseHead = async () => null;
      c.setPrOpen(false);
      c.advance(30_000);
      await c.svc.tick();
      await c.flush();
      await c.runTimers();
      expect(reads.length).toBeGreaterThan(0);
      for (const read of reads) expect(read).toEqual([req.attemptId, 0]);
      expect(cancels).toEqual(wrong ? [] : [[req.attemptId, 0]]);
      expect(c.svc.snapshot().peers.reserved).toHaveLength(wrong ? 1 : 0);
    } finally { c.svc.shutdown(); }
  });

  it('retires a closed PR even without a main answer and never dispatches it again', async () => {
    const { c, request, cancelled, tick } = await active();
    c.seams.baseHead = async () => null;
    c.setPrOpen(false);
    c.advance(30_000);
    await tick();
    expect(cancelled()).toEqual([request.attemptId]);
    expect(c.queueFile().entries).toEqual([]);
    expect(c.peer.runs()).toHaveLength(1);
    expect(c.svc.snapshot().peers.reserved).toEqual([]);
  });

  it('holds the reservation across concurrent closure requests until teardown', async () => {
    const { c, request, cancelled, tick } = await active();
    c.setPrOpen(false);
    const real = c.peer.client.status;
    c.peer.client.status = async () => null;
    await Promise.all([c.svc.request(1), c.svc.request(1)]);
    await c.flush();
    expect(c.queueFile().entries[0].remote).toMatchObject({ staleRetiring: 'closed' });
    expect(cancelled()).toEqual([request.attemptId]);
    c.peer.client.status = real;
    await tick();
    expect(c.peer.runs()).toHaveLength(1);
    expect(c.queueFile().entries).toEqual([]);
  });

  it('never interprets a failed lookup or reopening as permission to cancel', async () => {
    const { c, cancelled, tick } = await active();
    c.seams.isPrOpen = async () => null;
    await tick();
    let reads = 0;
    c.seams.isPrOpen = async () => ++reads > 1;
    await tick();
    expect(reads).toBeGreaterThanOrEqual(2);
    expect(cancelled()).toEqual([]);
  });

  it('keeps uncertain retirement out of the ordinary run-bound path', async () => {
    const { c, request, move, tick } = await active();
    c.peer.setResult(() => ({ state: 'running' }));
    move();
    await tick();
    c.advance(4 * 60 * 60_000);
    c.seams.isPrOpen = async () => null;
    await tick();
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(request.attemptId);
  });

  it('observing reopening while a running response is delayed invalidates the closure decision', async () => {
    const { c, cancelled } = await active();
    let finish!: (result: PeerResult) => void;
    c.peer.setResult(() => new Promise<PeerResult>(resolve => { finish = resolve; }));
    c.setPrOpen(false);
    await c.svc.tick();
    await c.flush();
    c.setPrOpen(true);
    await c.svc.request(1);
    finish({ state: 'running' });
    await c.flush();
    expect(cancelled()).toEqual([]);
    expect(c.peer.runs()).toHaveLength(1);
  });

  it('confirms a closed PR that finished during inspection without waiting another tick', async () => {
    const { c, request, cancelled, tick } = await active();
    c.setPrOpen(false);
    c.peer.setResult(() => ({ state: 'done', record: record({ attempt: { id: request.attemptId, coordinatorMachineId: 'coord', leaseEpoch: 7 }, startedAt: new Date(c.now()).toISOString() }) }));
    c.advance(30_000);
    await tick();
    expect(cancelled()).toEqual([]);
    expect(c.peer.runs()).toHaveLength(1);
    expect(c.queueFile().entries).toEqual([]);
    expect(c.svc.getRecord(1, sha('a'), 'main')).toBeNull();
  });

  it('retains the exact marker through an unsuccessful intent write', async () => {
    const { c, request, tick, move, cancelled } = await active();
    vi.spyOn(c.svc as unknown as { persistQueue(): boolean }, 'persistQueue').mockReturnValue(false);
    move();
    await tick();
    expect(cancelled()).toEqual([]);
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(request.attemptId);
  });

  it.each([sha('b'), sha('e')])('recovers pending exit after another main move to %s without another cancel', async target => {
    const { c, request, tick, move, cancelled } = await active();
    const real = c.peer.client.status;
    c.peer.client.status = async () => null;
    move();
    await tick();
    expect(cancelled()).toEqual([request.attemptId]);
    expect(c.queueFile().entries[0].remote).toMatchObject({ staleRetiring: sha('d') });
    c.advance(181_000);
    await tick();
    expect(c.svc.snapshot().peers.reserved[0]?.attemptId).toBe(request.attemptId);
    move(target);
    c.peer.client.status = real;
    await tick();
    expect(cancelled()).toEqual([request.attemptId]);
    expect(c.peer.runs()[1]?.baseSha).toBe(target);
  });
});

describe('ordered train dispatch', () => {
  it.each([[true, false], [false, false], [true, true], [false, true]])(
    'binds ordered offers to slots with routine=%s and repair during read=%s', async (enabled, repairing) => {
    const c = coordinator({ peerExtra: { slots: 2 }, watermark: {lastGreenHead:sha('b'),lastGreenAt:'2026-10-21T12:00:00.000Z'} });
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(sha('b'),false);
    c.svc.setRoutineMainDispatch(() => ({enabled,preferredPeerMachineId:'peer1',
      train:{enabled:true,machineId:'peer1',predict:true}}));
    c.seams.isAncestor = async () => false;
    c.seams.predictTrain = async s => ({...s,prefix:[
      {...s.cars[0],baseSha:s.mainSha,commit:sha('4'),tree:sha('5')},
      {...s.cars[1],baseSha:sha('4'),commit:sha('6'),tree:sha('7')},
    ]});
    c.svc.setPeerWiring({ peerFit: () => ({ eligible: true, reason: 'ok', score: 1,
      reading: { cpuIdlePctWindow: 50, loadPerCore: 0.5, chargePts: 0, loadThreshold: 1 } }) });
    const status = c.peer.client.status;
    c.peer.client.status = async target => {
      const slots = ([0,1] as const).map(slotId => {
        const run = c.peer.runs().find(r => r.slotId === slotId);
        return { slotId, busy: !!run, inFlight: run ? { attemptId: run.attemptId, pr: run.pr } : null };
      });
      const reply = await status(target);
      if (repairing && slots[0].inFlight) {
        const state = c.svc as unknown as { repairingBase: Set<LocalVerifyRecord> };
        state.repairingBase.add(record({}));
      }
      return { ...reply!, slots, inFlight: slots[0].inFlight, slotBusy: slots.some(s => s.busy) };
    };
    c.peer.setRun(req => ({ ok: true, slotId: req.slotId, attemptId: req.attemptId }));
    try {
      await c.svc.request(1);
      await c.runTimers();
      await c.svc.request(2);
      await c.runTimers();
      const [parent, child] = c.peer.runs();
      expect(parent).toMatchObject({pr: 1, slotId: 0});
      if (repairing) {
        expect(c.peer.runs()).toHaveLength(1);
        return;
      }
      expect(child).toMatchObject({pr: 2, slotId: 1});
      expect(child.stackPin?.train?.prefix[1].tree).toBe(sha('7'));
      await c.svc.request(3);
      await c.runTimers();
      expect(c.peer.runs()).toHaveLength(2);
    } finally { c.svc.shutdown(); }
  });
  it.each([true,false])('only the pinned child can share a peer with its parent (routine=%s)', async enabled => {
    const c = coordinator({watermark:{lastGreenHead:sha('b'),lastGreenAt:'2026-10-21T12:00:00.000Z'}});
    c.setForeignHolders([9001]);
    c.svc.noteMainHead(sha('b'),false);
    c.svc.setRoutineMainDispatch(() => ({enabled,preferredPeerMachineId:'peer1',
      train:{enabled:true,machineId:'peer1',predict:true}}));
    c.seams.isAncestor = async () => false;
    c.seams.predictTrain = async s => ({...s,prefix:[
      {...s.cars[0],baseSha:s.mainSha,commit:sha('4'),tree:sha('5')},
      {...s.cars[1],baseSha:sha('4'),commit:sha('6'),tree:sha('7')},
    ]});
    try {
      await c.svc.request(1);
      await c.runTimers();
      expect(c.peer.runs()[0]?.pr).toBe(1);
      await c.svc.request(2);
      await c.runTimers();
      const state = c.svc as unknown as {queue: import('../../../src/localVerify/LocalVerifyService.js').QueueEntry[];
        parallelChangeAllowed(e:unknown,placement:'peer',peer:string):boolean};
      const child = state.queue.find(e => e.pr === 2)!;
      expect(child.stack?.train?.prefix[1].tree).toBe(sha('7'));
      expect(child.stack?.parentAttemptId).toBe(c.peer.runs()[0].attemptId);
      const allowed = (e:unknown) => state.parallelChangeAllowed(e,'peer','peer1');
      expect(allowed(child)).toBe(true);
      expect(allowed({...child,stack:undefined})).toBe(false);
      expect(allowed({...child,pr:3})).toBe(false);
      c.setEpoch(8);
      expect(allowed(child)).toBe(false);
    } finally { c.svc.shutdown(); }
  });
});

it('settle observation names the durable peer reservation without changing dispatch', async () => {
  const c = coordinator();
  c.setForeignHolders([9001]);
  try {
    const close = c.svc.observeMergeWrite({ repo: REPO, writer: 'periodic', mergePr: 8, mergeHead: sha('d'), expectedMain: sha('b') });
    await c.svc.request(1);
    await c.runTimers();
    await c.svc.tick();
    await c.runTimers();
    close!('unknown');
    expect(c.peer.runs()).toHaveLength(1);
    const rows = fs.readFileSync(c.svc.auditPath, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    const sent = rows.find(r => r.event === 'peer-dispatch');
    expect(rows.filter(r => r.event === 'settle-overlap')).toMatchObject([{ lane: 'peer', attemptId: sent.attemptId, epoch: 7 }]);
  } finally { c.svc.shutdown(); }
});

describe('credited pair openings', () => {
  function start(stateDir?:string) {
    const c=coordinator({stateDir,pair:true,peerExtra:{slots:2},
      watermark:{lastGreenHead:sha('b'),lastGreenAt:'2026-10-21T12:00:00.000Z'}});
    c.setForeignHolders([9001]);
    if (!stateDir) c.svc.noteMainHead(sha('b'),false);
    c.svc.setRoutineMainDispatch(()=>({enabled:true,preferredPeerMachineId:'peer1',reserveOrdinaryForPreferredPeer:true,
      train:{enabled:true,machineId:'peer1',predict:false}}));
    c.seams.isAncestor=async()=>false;
    c.seams.predictTrain=async s=>({...s,prefix:[
      {...s.cars[0],baseSha:s.mainSha,commit:sha('4'),tree:sha('5')},
      {...s.cars[1],baseSha:sha('4'),commit:sha('6'),tree:sha('7')},
    ]});
    c.svc.setPeerWiring({peerFit:()=>({eligible:true,reason:'ok',score:1,
      reading:{cpuIdlePctWindow:50,loadPerCore:0.5,chargePts:0,loadThreshold:1}})});
    const retired=new Set<string>();
    const status=c.peer.client.status;
    c.peer.client.status=async target=>{
      const slots=([0,1] as const).map(slotId=>{
        const run=c.peer.runs().find(r=>r.slotId===slotId && !retired.has(r.attemptId));
        return {slotId,busy:!!run,...(!run ? {vacant:true as const}:{}),
          inFlight:run?{attemptId:run.attemptId,pr:run.pr}:null};
      });
      return {...(await status(target))!, slots, inFlight:slots[0].inFlight,slotBusy:slots.some(s=>s.busy)};
    };
    c.peer.setRun(req=>({ok:true,slotId:req.slotId,attemptId:req.attemptId}));
    const file=(name:string)=>path.join(c.stateDir,'state','local-verify','pair-credit',name+'.json');
    const pause=()=>fs.writeFileSync(file('permission'),JSON.stringify({...pairPermission,repairs:[3],generation:2}));
    const submit=async (pr:number)=>{ await c.svc.request(pr); await c.runTimers(); };
    return {...c,submit,pause,file,retired};
  }
  it.each(['reservation','queue','armed','torn'])('recovers the actual %s write boundary without another send',async point=>{
    const c=start();
    const copy=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'lvpeer-')));
    dirs.push(copy);
    const snapshot=()=>fs.cpSync(c.stateDir,copy,{recursive:true});
    const arm=PairCredit.prototype.arm;
    const write=SafeFsExecutor.atomicWriteJsonSync;
    const intercept=vi.spyOn(c.svc['pairs'],'arm').mockImplementation(function(this:PairCredit,r,p){
      if (point==='queue') snapshot();
      const result=arm.call(this,r,p);
      if (point==='armed' || point==='torn') snapshot();
      return result;
    });
    const before=vi.spyOn(SafeFsExecutor,'atomicWriteJsonSync').mockImplementation((...args)=>{
      if (point==='reservation' && args[0]===c.file('outcome-1') && !fs.existsSync(args[0])) snapshot();
      return write.apply(SafeFsExecutor,args);
    });
    try {
      await c.submit(1);
      await c.submit(2);
      expect(c.peer.runs()).toHaveLength(2);
    } finally {
      before.mockRestore();
      intercept.mockRestore();
      c.svc.shutdown();
    }
    const dir=path.join(copy,'state','local-verify','pair-credit');
    expect(fs.existsSync(path.join(dir,'reservation-1.json'))).toBe(true);
    if(point==='torn') fs.writeFileSync(path.join(dir,'outcome-1.json'),'{');
    const restored=start(copy);
    try {
      restored.peer.setResult(()=>({state:'unknown'}));
      await restored.svc.boot();
      restored.advance(120_000);
      await restored.svc.tick();
      await restored.runTimers();
      const info=restored.svc.peersInfo();
      expect(info.pairCredit?.spent).toBe(1);
      if (point==='queue') {
        expect(info.reserved.map(r=>r.pr)).toEqual([1]);
        expect(JSON.parse(fs.readFileSync(restored.file('outcome-1'),'utf8'))).toMatchObject({
          childNotSent:true,disposition:'fallback',stopped:'child-not-sent',
        });
        expect(restored.queueFile().entries).toEqual(expect.arrayContaining([expect.objectContaining({pr:2})]));
        expect(restored.queueFile().entries.some(e=>e.pr===2 && (e.stack || e.remote))).toBe(false);
      } else if(point==='armed') {
        expect(info.reserved).toHaveLength(2);
        expect(restored.signals).toContain('local-verify:pair-reconciliation');
      } else {
        expect(info.pairCredit?.blocked).toBe('journal-unavailable');
        expect(restored.signals).toContain('local-verify:pair-journal-unavailable');
        await restored.submit(3);
        expect(restored.spawned).toHaveLength(0);
      }
      expect(restored.peer.runs()).toHaveLength(0);
      expect(restored.peer.calls.some(call=>call.kind==='cancel')).toBe(false);
    } finally { restored.svc.shutdown(); }
  }, 20_000);

  it('holds unrelated starts on lost identity and resumes ordinary service after verified restoration',async()=>{
    const c=start();
    try {
      c.svc.shutdown();
      const damaged=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'lvpeer-')));
      dirs.push(damaged);
      fs.cpSync(c.stateDir,damaged,{recursive:true});
      fs.writeFileSync(path.join(damaged,'state','local-verify','pair-credit','reservation-1.json'),'{');
      const held=start(damaged);
      try {
        await held.svc.boot();
        await held.submit(3);
        await held.svc.tick();
        await held.runTimers();
        expect(held.svc.peersInfo().pairCredit?.blocked).toBe('journal-unavailable');
        expect(held.signals).toContain('local-verify:pair-journal-unavailable');
        expect(held.peer.runs()).toHaveLength(0);
        expect(held.spawned).toHaveLength(0);
      } finally { held.svc.shutdown(); }
      // Separate clean control. An operator must never rewind a real spent count.
      const clean=start(c.stateDir);
      try {
        await clean.svc.boot();
        clean.svc.noteMainHead(sha('b'),false);
        await clean.submit(3);
        expect(clean.peer.runs().map(r=>r.pr)).toEqual([3]);
      } finally { clean.svc.shutdown(); }
    } finally { c.svc.shutdown(); }
  });

  it.each([true,false])('retires old-epoch reservations without credit and coalesces alarms, delayed=%s',async delayed=>{
    const c=start();
    try {
      await c.submit(1);
      await c.submit(2);
      const [a,b]=c.peer.runs();
      const tick=async()=>{ c.advance(PEER_LIMITS.pollMs+1); await c.svc.tick(); await c.runTimers(); };
      c.setEpoch(8);
      const alarms=()=>c.signals.filter(k=>k==='local-verify:pair-reconciliation').length;
      if (delayed) {
        c.peer.setResult(()=>({state:'unknown'}));
        const reads=()=>c.peer.calls.filter(call=>call.kind==='result').length;
        const before=reads();
        for(let n=0;n<4;n++) await tick();
        expect(reads()-before).toBe(8);
        expect(c.svc.peersInfo().reserved).toHaveLength(2);
        expect(alarms()).toBe(2);
      }
      let wrong=delayed;
      c.peer.setResult(id=>{
        const req=id===a.attemptId?a:b;
        const r=record({pr:req.pr,headSha:req.headSha,baseSha:req.baseSha,mergeTree:sha(req===a?'5':'7'),
          outcome:req===a?'failure':'success',attempt:{id,coordinatorMachineId:'coord',leaseEpoch:7}});
        const body={slotId:req.slotId,record:r,requestDigest:requestDigest(req)};
        return {state:'done',...body,sig:signPeerResult(peerSigner(wrong?'foreign':'peer1'),body)};
      });
      if (delayed) {
        await tick();
        expect(c.svc.peersInfo().reserved).toHaveLength(2);
        for(const req of [a,b]) c.retired.add(req.attemptId);
        await tick(); // Vacancy cannot make a foreign signature authoritative.
        expect(c.svc.peersInfo().reserved).toHaveLength(2);
        c.retired.clear();
        wrong=false;
        await tick();
        expect(c.svc.peersInfo().reserved).toHaveLength(2);
        for(const req of [a,b]) c.retired.add(req.attemptId);
        c.setHolds(false);
        await tick();
        expect(c.svc.peersInfo().reserved).toHaveLength(2);
      } else {
        for(const req of [a,b]) c.retired.add(req.attemptId);
      }
      c.setHolds(true);
      await tick();
      expect(alarms()).toBe(delayed?2:0);
      const notices=fs.readFileSync(c.svc.auditPath,'utf8').split('\n').filter(line=>line.includes('pair-credit-reconciliation-needed'));
      expect(notices).toHaveLength(delayed?2:0);
      const o=JSON.parse(fs.readFileSync(c.file('outcome-1'),'utf8'));
      expect(o).toMatchObject({disposition:'fallback',parent:{outcome:'failure'},child:{outcome:'success'}});
      expect(c.svc.getRecord(1,a.headSha,'main')).toBeNull();
      expect(c.svc.getRecord(2,b.headSha,'main')).toBeNull();
      expect(c.svc.peersInfo().reserved.some(r=>[a.attemptId,b.attemptId].includes(r.attemptId))).toBe(false);
      await tick();
      expect(c.peer.runs().slice(2)).toHaveLength(1);
      expect(c.peer.runs().slice(2).every(req=>!req.stackPin && req.leaseEpoch===8 && ![a.attemptId,b.attemptId].includes(req.attemptId))).toBe(true);
    } finally { c.svc.shutdown(); }
  });
  it('persists both attempts before sending a labelled ordinary next head',async()=>{
    const c=start();
    try {
      c.views[2].labels=[{name:'merge-throughput'}];
      await c.submit(1);
      await c.submit(2);
      const [a,b]=c.peer.runs();
      expect(c.peer.runs()).toHaveLength(2);
      expect(b.stackPin?.train?.prefix[1].tree).toBe(sha('7'));
      expect(JSON.parse(fs.readFileSync(c.file('reservation-1'),'utf8'))).toMatchObject({
        parent:{attemptId:a.attemptId,slotId:0},child:{attemptId:b.attemptId,slotId:1},
      });
      expect(c.peer.queueAtSend()).toMatchObject({entries:expect.arrayContaining([
        expect.objectContaining({remote:expect.objectContaining({attemptId:b.attemptId})}),
        expect.objectContaining({remote:expect.objectContaining({attemptId:a.attemptId})}),
      ])});
      await c.submit(3);
      expect(c.peer.runs()).toHaveLength(2);
    } finally {c.svc.shutdown();}
  });
  it.each(['before','predict','final'])('honors a repair pause at %s without touching accepted work',async when=>{
    const c=start();
    try {
      if (when==='before') c.pause();
      await c.submit(1);
      const predict=c.seams.predictTrain!;
      if (when==='predict') c.seams.predictTrain=async (...args)=>{ const p=await predict(...args); c.pause(); return p; };
      if (when==='final') {
        const status=c.peer.client.status;
        c.peer.client.status=async p=>{
          const result=await status(p);
          if(c.queueFile().entries.some(e=>e.stack)) c.pause();
          return result;
        };
      }
      await c.submit(2);
      expect(c.peer.runs().map(r=>r.pr)).toEqual([1]);
      expect(fs.existsSync(c.file('reservation-1'))).toBe(false);
      expect(c.peer.calls.some(call=>call.kind==='cancel')).toBe(false);
    } finally {c.svc.shutdown();}
  });
  it('keeps unknown attempts reserved past ordinary expiry even with vacant slots',async()=>{
    const c=start();
    try {
      await c.submit(1);
      c.peer.setRun(()=>null);
      await c.submit(2);
      expect(c.peer.runs()).toHaveLength(2);
      for(const req of c.peer.runs()) c.retired.add(req.attemptId);
      c.peer.setResult(()=>({state:'unknown'}));
      c.advance(5*60_000);
      await c.svc.tick();
      await c.runTimers();
      expect(c.svc.peersInfo().reserved).toHaveLength(2);
      expect(c.peer.runs()).toHaveLength(2);
    } finally {c.svc.shutdown();}
  });
  it('retains both original markers across closure, replacement, unknown receipt and restart',async()=>{
    const c=start();
    try {
      await c.submit(1);
      c.peer.setRun(()=>null);
      await c.submit(2);
      const sent=c.peer.runs();
      expect(sent).toHaveLength(2);
      c.views[2].headRefOid=sha('e');
      await c.submit(2);
      c.seams.isPrOpen=async()=>false;
      await c.submit(1);
      await c.submit(2);
      expect(c.svc.peersInfo().reserved).toHaveLength(2);
      c.svc.shutdown();
      const restored=start(c.stateDir);
      try {
        for(const req of sent) restored.peer.prime(req);
        restored.peer.setResult(()=>({state:'unknown'}));
        restored.views[2].headRefOid=sha('e');
        restored.seams.isPrOpen=async()=>false;
        expect(restored.queueFile().entries).toHaveLength(2);
        await restored.svc.boot();
        restored.svc.noteMainHead(sha('b'),false);
        restored.advance(120_000);
        await restored.svc.tick();
        await restored.runTimers();
        expect(restored.svc.peersInfo().reserved,fs.readFileSync(restored.svc.auditPath,'utf8').slice(-2200)).toHaveLength(2);
        expect(restored.svc.peersInfo().pairCredit?.spent).toBe(1);
        expect(restored.peer.runs()).toHaveLength(0);
        expect(restored.peer.calls.some(call=>call.kind==='cancel')).toBe(false);
      } finally { restored.svc.shutdown(); }
    } finally { c.svc.shutdown(); }
  });
  it.each(['exact','changed-tree','different-attempt','parent-red','child-red','parent-closed','replacement','closed-child'])('rechecks signed credit at the real landing, %s',async scenario=>{
    const c=start();
    try {
      await c.submit(1);
      await c.submit(2);
      const [a,b]=c.peer.runs();
      expect(c.peer.runs()).toHaveLength(2);
      const done=(req:PeerRunRequest):PeerResult=>{
        const failed=req===a ? scenario==='parent-red' : scenario==='child-red';
        const result=record({pr:req.pr,headSha:req.headSha,baseSha:req.baseSha,
          mergeTree:sha(req===a?'5':'7'),outcome:failed?'failure':'success',
          lanes:(['unit','integration','e2e'] as const).map(name=>({
            name,gating:true,files:1,tests:1,passed:failed?0:1,failed:failed?1:0,skipped:0,todo:0,seconds:1,
          })),attempt:{id:req.attemptId,coordinatorMachineId:'coord',leaseEpoch:7}});
        const body={slotId:req.slotId,record:result,requestDigest:requestDigest(req)};
        return {state:'done',...body,sig:signPeerResult(peerSigner(),body)};
      };
      const landed=sha('8');
      c.seams.mergedPr=async (pr,base,head)=>pr===a.pr && base===landed && head===a.headSha;
      c.seams.commitInfo=async ()=>({subject:'first landing',parents:[a.baseSha],tree:sha('5'),files:[]});
      c.seams.prospectiveMergeTree=async ()=>({state:'OPEN',baseRefName:'main',baseSha:landed,headSha:b.headSha,
        mergeable:'MERGEABLE',commitSha:sha('9'),parents:[landed,b.headSha],tree:sha(scenario==='changed-tree'?'0':'7')});
      c.peer.setResult(id=>{
        const req=id===a.attemptId?a:b;
        return c.retired.has(id)?done(req):{state:'running',slotId:req.slotId};
      });
      const tick=async()=>{ c.advance(60_000); await c.svc.tick(); await c.runTimers(); };
      c.retired.add(b.attemptId);
      await tick();
      expect(c.svc.getRecord(2,b.headSha,'main')).toBeNull();
      const replaced=scenario==='replacement' || scenario==='closed-child';
      if (replaced) {
        c.views[2].headRefOid=sha('d');
        c.seams.isPrOpen=async pr=>pr===b.pr?null:true;
      }
      c.retired.add(a.attemptId);
      if (scenario==='parent-closed') c.seams.isPrOpen=async pr=>pr!==a.pr;
      await tick();
      if (scenario==='parent-closed') {
        expect(c.svc.getRecord(2,b.headSha,'main')).toBeNull();
        expect(JSON.parse(fs.readFileSync(c.file('outcome-1'),'utf8')).disposition).toBe('fallback');
        expect(c.svc.peersInfo().reserved.every(e=>e.pr!==a.pr)).toBe(true);
        return;
      }
      const parent=c.svc.getRecord(1,a.headSha,'main')!;
      expect(parent?.outcome,fs.readFileSync(c.svc.auditPath,'utf8').slice(-1800)).toBe(scenario==='parent-red'?'failure':'success');
      if (scenario==='different-attempt') {
        expect(parent.attempt).toBeDefined();
        parent.attempt={...parent.attempt!,id:'9'.repeat(32)};
      }
      if (scenario!=='parent-red') {
        c.seams.baseHead=async()=>landed;
        c.seams.isPrOpen=async pr=>pr===b.pr && replaced ? null : pr!==a.pr;
        await tick();
      }
      if (replaced) {
        const outcome=()=>JSON.parse(fs.readFileSync(c.file('outcome-1'),'utf8'));
        c.seams.isPrOpen=async pr=>pr===b.pr?null:false;
        await tick();
        expect(outcome().disposition).toBe('fallback');
        if (scenario==='closed-child') c.views[2].headRefOid=b.headSha;
        c.seams.isPrOpen=async pr=>pr===b.pr && scenario!=='closed-child';
        await tick();
        expect(outcome().disposition).toBe('obsolete');
        expect(c.svc.getRecord(2,b.headSha,'main')).toBeNull();
        return;
      }
      if (scenario==='exact') expect(c.svc.getRecord(2,b.headSha,'main')?.attempt?.id).toBe(b.attemptId);
      else expect(c.svc.getRecord(2,b.headSha,'main')).toBeNull();
      const o=JSON.parse(fs.readFileSync(c.file('outcome-1'),'utf8'));
      expect(o.disposition).toBe(scenario==='exact'?'credited':'fallback');
      expect(o.child.outcome).toBe(scenario==='child-red'?'failure':'success');
      expect(o.parent.attempt.id).toBe(a.attemptId);
    } finally { c.svc.shutdown(); }
  });
});

describe('ordered verification across distinct full workers',()=>{
  function start(predecessors:1|2, stateDir?:string) {
    const c=coordinator({ordered:predecessors,stateDir,peerExtra:{slots:2},peerIds:['peer1','peer2'],
      watermark:{lastGreenHead:sha('b'),lastGreenAt:'2026-10-21T12:00:00.000Z'}});
    c.setForeignHolders([9001]);
    if (!stateDir) c.svc.noteMainHead(sha('b'),false);
    c.svc.setRoutineMainDispatch(()=>({enabled:true,preferredPeerMachineId:'peer1',reserveOrdinaryForPreferredPeer:true,
      train:{enabled:true,machineId:'peer1',predict:false}}));
    c.seams.isAncestor=async()=>false;
    const file=(name:string)=>path.join(c.stateDir,'state','local-verify','ordered-credit',name+'.json');
    const childKeys=generateSigningKeyPair();
    const childHash=signerKeyHashOf(childKeys.publicKey);
    const jobs=new Map<string,PeerRunRequest>();
    const switches={pause:false,busy:false,refuse:false,moved:false};
    c.svc.setPeerWiring({peerFit:()=>({eligible:true,reason:'ok',score:1,
      reading:{cpuIdlePctWindow:50,loadPerCore:0.5,chargePts:0,loadThreshold:1}}),
      keyLookupFactory:()=>((id,hash)=>id==='peer2' && hash===childHash
        ? {status:'ok',publicKeyPem:childKeys.publicKey} : id==='peer1' && hash===PEER_KEY_HASH
        ? {status:'ok',publicKeyPem:PEER_KEYS.publicKey} : {status:'unknown'})});
    c.peer.client.status=async peer=>{
      const run=jobs.get(peer.machineId);
      const busy=peer.machineId==='peer2' && switches.busy;
      const inFlight=run?{attemptId:run.attemptId,pr:run.pr}:null;
      return {inFlight,slotBusy:busy || !!run,policyHash:POLICY,verifierVersion:'1.0.0',
        signerKeyHash:peer.machineId==='peer2'?childHash:PEER_KEY_HASH,
        slots:([0,1] as const).map(slotId=>slotId===run?.slotId?{slotId,busy:true,inFlight}
          :{slotId,busy,vacant:true as const,inFlight:null})};
    };
    const realRun=c.peer.client.run;
    c.peer.client.run=async (peer,req)=>{
      jobs.set(peer.machineId,req);
      return realRun(peer,req);
    };
    c.peer.setRun(req=>switches.refuse && req.stackPin ? {ok:false,reason:'peer-busy'}
      : {ok:true,attemptId:req.attemptId,slotId:req.slotId});
    c.seams.predictTrain=async s=>{
      if (switches.pause) fs.writeFileSync(file('permission'),JSON.stringify({
        ...pairPermission,orderedPeerId:'peer2',predecessors,generation:2,repairs:[3],
      }));
      if (switches.moved) c.views[2].headRefOid=sha('f');
      return {...s,prefix:s.cars.map((car,i)=>({...car,baseSha:i===0?s.mainSha:sha(String(2*i+2)),
        commit:sha(String(2*i+4)),tree:sha(String(2*i+5))}))};
    };
    const submit=async (pr:number)=> { await c.svc.request(pr); await c.runTimers(); };
    return {...c,jobs,switches,file,submit};
  }

  it.each([1,2] as const)('uses one slot per worker and preserves %i earlier heads',async count=>{
    const c=start(count);
    try {
      for(let pr=1;pr<=count+1;pr++) await c.submit(pr);
      expect(c.peer.runs().map(r=>r.pr)).toEqual([1,count+1]);
      expect(c.jobs.get('peer1')?.pr).toBe(1);
      expect(c.jobs.get('peer2')?.stackPin?.train?.cars.map(car=>car.pr)).toEqual(
        count===1 ? [1,2] : [1,2,3]);
      const row=JSON.parse(fs.readFileSync(c.file('reservation-1'),'utf8'));
      expect(row).toMatchObject({orderedPeerId:'peer2',orderedLimits:{maxOpenings:4,maxElapsedMs:1800000},
        parent:{slotId:0},child:{slotId:0}});
    } finally { c.svc.shutdown(); }
  });

  it.each(['pause','busy','moved'] as const)('leaves the leader alone on %s before the helper starts',async flag=>{
    const c=start(2);
    try {
      await c.submit(1);
      c.switches[flag]=true;
      await c.submit(2);
      await c.submit(3);
      expect(c.peer.runs().map(r=>r.pr)).toEqual([1]);
      expect(fs.existsSync(c.file('reservation-1'))).toBe(false);
    } finally { c.svc.shutdown(); }
  });

  it.each(['eligible','dependent','reverse','next','unknown','unavailable','studio-main','pause','idle'] as const)('handles catch-up on the live queue with %s work',async scenario=>{
    const c=start(1);
    try {
      await c.submit(1);
      await c.submit(2);
      const [a,b]=c.peer.runs();
      const tick=async()=>{ c.advance(60_000); await c.svc.tick(); await c.runTimers(); };
      const result=record({pr:a.pr,headSha:a.headSha,baseSha:a.baseSha,mergeTree:sha('5'),
        lanes:(['unit','integration','e2e'] as const).map(name=>({
          name,gating:true,files:1,tests:1,passed:1,failed:0,skipped:0,todo:0,seconds:1,
        })),attempt:{id:a.attemptId,coordinatorMachineId:'coord',leaseEpoch:7}});
      c.jobs.delete('peer1');
      c.peer.setResult(id=>{
        if(id!==a.attemptId) return {state:'running',slotId:b.slotId};
        const body={slotId:a.slotId,record:result,requestDigest:requestDigest(a)};
        return {state:'done',...body,sig:signPeerResult(peerSigner(),body)};
      });
      await tick();
      expect(c.svc.getRecord(a.pr,a.headSha,'main')?.outcome).toBe('success');
      const landed=sha('8');
      c.seams.baseHead=async()=>landed;
      c.seams.isPrOpen=async pr=>pr!==a.pr;
      c.seams.mergedPr=async (pr,base,head)=>pr===a.pr && base===landed && head===a.headSha;
      c.seams.commitInfo=async ()=>({subject:'first landing',parents:[a.baseSha],tree:sha('5'),files:[]});
      c.views[3].baseRefOid=landed;
      c.views[4]=view({headRefOid:sha('f'),baseRefOid:landed});
      if (scenario==='studio-main') c.setForeignHolders([]);
      c.svc.noteMainHead(landed,scenario==='studio-main');
      const read=()=>JSON.parse(fs.readFileSync(c.file('outcome-1'),'utf8'));
      if (scenario==='studio-main') {
        await c.runTimers();
        expect(c.svc.snapshot().inFlight?.kind).toBe('main');
      }
      if (scenario!=='idle') {
        c.seams.isAncestor=async(parent,child)=>{
          if (scenario==='unavailable') return null;
          if (scenario==='reverse') return parent===c.views[3].headRefOid && child===b.headSha;
          return (scenario==='dependent' || scenario==='next')
            && parent===b.headSha && child===c.views[3].headRefOid;
        };
        c.seams.proveIndependent=async(parent,child)=>{
          if (scenario==='pause') fs.writeFileSync(c.file('permission'),JSON.stringify({
            ...pairPermission,orderedPeerId:'peer2',predecessors:1,generation:2,repairs:[3],
          }));
          if (child===c.views[4].headRefOid) return true;
          return (scenario==='eligible' || scenario==='studio-main' || scenario==='pause')
            && parent===b.headSha && child===c.views[3].headRefOid;
        };
        await c.submit(3);
        if (scenario==='next' || scenario==='unknown' || scenario==='unavailable') {
          c.advance(1);
          await c.submit(4);
        }
      }
      await tick();
      await tick();
      if (scenario==='idle' || scenario==='dependent' || scenario==='reverse') {
        expect(read().idleMs).toBe(60_000);
      } else if (scenario==='unknown' || scenario==='unavailable') {
        expect(read().idleMs).toBeUndefined();
      }
      const ordinary=scenario==='next'?4:scenario==='eligible'||scenario==='studio-main'?3:null;
      expect(c.peer.runs().map(q=>q.pr)).toEqual(ordinary?[1,2,ordinary]:[1,2]);
      if (scenario==='studio-main') expect(c.svc.snapshot().inFlight?.kind).toBe('main');
      if (ordinary) {
        expect(c.jobs.get('peer1')).toMatchObject({pr:ordinary,baseSha:landed});
        expect(c.jobs.get('peer1')?.stackPin).toBeUndefined();
        expect(read().fast).toBeUndefined();
      }
      expect(c.jobs.get('peer2')?.attemptId).toBe(b.attemptId);
      expect(c.svc.getRecord(2,b.headSha,'main')).toBeNull();
      expect(c.svc.peersInfo().pairCredit?.spent).toBe(1);
    } finally { c.svc.shutdown(); }
  });

  it('restores a committed fallback after interruption before the helper intent was retired',async()=>{
    const c=start(1);
    try {
      await c.submit(1);
      await c.submit(2);
      const [a,b]=c.peer.runs();
      c.svc.shutdown();
      const file=c.file('outcome-1');
      fs.writeFileSync(file,JSON.stringify({...JSON.parse(fs.readFileSync(file,'utf8')),disposition:'fallback'}));
      const restored=start(1,c.stateDir);
      try {
        restored.peer.setResult(()=>({state:'unknown'}));
        await restored.svc.boot();
        restored.svc.noteMainHead(sha('b'),false);
        restored.advance(120_000);
        await restored.svc.tick();
        await restored.runTimers();
        expect(JSON.parse(fs.readFileSync(restored.svc.stackIntentsPath,'utf8')).intents)
          .toContainEqual(expect.objectContaining({parentAttemptId:a.attemptId,retirementReason:'parent-attempt-mismatch'}));
        expect(restored.svc.peersInfo().pairCredit?.disposition).toBe('fallback');
        expect(restored.svc.peersInfo().reserved).toHaveLength(2);
        expect(restored.svc.getRecord(2,b.headSha,'main')).toBeNull();
        expect(restored.peer.runs()).toHaveLength(0);
      } finally { restored.svc.shutdown(); }
    } finally { c.svc.shutdown(); }
  });

  it('does not replay a refused helper after restart with only vacant slots',async()=>{
    const c=start(1);
    try {
      await c.submit(1);
      c.switches.refuse=true;
      await c.submit(2);
      expect(c.peer.runs()).toHaveLength(2);
      c.svc.shutdown();
      const restored=start(1,c.stateDir);
      try {
        restored.peer.setResult(()=>({state:'unknown'}));
        await restored.svc.boot();
        restored.svc.noteMainHead(sha('b'),false);
        restored.advance(120000);
        await restored.svc.tick();
        await restored.runTimers();
        expect(restored.peer.runs()).toHaveLength(0);
        expect(restored.svc.peersInfo().reserved).toHaveLength(2);
        expect(restored.svc.peersInfo().pairCredit).toMatchObject({mode:'ordered',spent:1});
      } finally { restored.svc.shutdown(); }
    } finally { c.svc.shutdown(); }
  });
});

import { signLocalExit, signLocalReceipt, verifyLocalExit, verifyLocalReceipt } from '../../../src/localVerify/orderedLocal.js';

describe('Studio supervisor ownership and separate receipt and exit evidence',()=>{
  function spend() {
    const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'local-credit-'));
    dirs.push(stateDir);
    const root=path.join(stateDir,'state','local-verify');
    const dir=path.join(root,'ordered-credit');
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const p={...pairPermission,predecessors:3 as const,orderedPeerId:'coord'};
    const permission=path.join(dir,'permission.json');
    fs.writeFileSync(permission,JSON.stringify(p));
    const a=marker({endpointDigest:'a'.repeat(64),requestDigest:'b'.repeat(64)});
    const cars=[1,2,3,4].map((pr,i)=>({pr,headSha:sha('acde'[i])}));
    const plan={mainSha:sha('b'),leaseHolder:'coord',leaseEpoch:7,policyHash:POLICY,verifierVersion:'1.0.0',
      cars,prefix:cars.map((c,i)=>({...c,baseSha:i?sha(String(i)):sha('b'),
        tree:sha(String(i+5)),commit:sha(String(i+1))}))};
    const child={...marker({machineId:'coord',attemptId:'d'.repeat(32),state:'sending',requestDigest:'c'.repeat(64),
      dispatched:{pr:4,headSha:sha('e'),baseSha:sha('a'),baseRefName:'main',policyHash:POLICY,verifierVersion:'1.0.0',
        stackPin:{basePr:1,headSha:sha('e'),baseHeadSha:sha('a'),observedMainSha:sha('b'),train:plan}}}),kind:'local' as const};
    let t=a.sentAt+500;
    const open=()=>new PairCredit(root,()=>{},()=>t,{localHelper:true,machineId:'peer1',maxOpenings:1,maxElapsedMs:3900000});
    const store=open();
    const r=store.reserve(p,plan,a,child)!;
    expect(r).toBeTruthy();
    const answer=record({pr:4,headSha:sha('e'),baseSha:sha('a'),machineId:'coord',mergeTree:sha('8'),
      attempt:{id:child.attemptId,leaseEpoch:7,coordinatorMachineId:'coord'},
      lanes:(['unit','integration','e2e'] as const).map(name=>({
        name,gating:true,files:1,tests:1,passed:1,failed:0,skipped:0,todo:0,seconds:1,
      }))});
    return {stateDir,store,open,p,r,answer,permission,time:(delta:number)=>t=a.sentAt+delta};
  }

  it.each(['receipt-interrupted','revoked','no-exit-at-deadline'] as const)(
    'fences the occupied local helper on %s even after the process list empties',async why=>{
      const {store,r,p,answer,open,time,permission,stateDir}=spend();
      expect(r.parent.slotId).toBeUndefined();
      expect(store.arm(r,p)).toBe(true);
      time(1200001);
      if (why==='receipt-interrupted') {
        expect(store.localResult(r,signLocalReceipt(peerSigner('coord'),r,answer),answer)).toBe(true);
      } else {
        if (why==='revoked') fs.writeFileSync(permission,JSON.stringify({...p,enabled:false}));
        else time(3900000);
        expect(store.continuing(r)).toBeNull();
        expect(store.finish(r,'fallback',why)).toBe(true);
      }
      const restored=open();
      expect(restored.unreadable).toBe(false);
      expect(restored.uncertain(4)).toBe(true);
      expect(restored.outcome(restored.latest!).localExit).toBeUndefined();
      expect(restored.claimLocal(restored.latest!)).toBe(false);
      const c=harness({stateDir,localOrdered:true});
      try {
        c.advance(3900001);
        expect(c.seams.orderedSlotVacant?.()).toBe(true);
        expect(c.seams.foreignSuiteHolders()).toEqual([]);
        expect(c.seams.isGroupAlive(77)).toBe(false);
        expect(await c.svc.reapOrphan()).toBe('incomplete');
        expect(c.svc.snapshot().blocked).toBe(true);
        expect(c.svc.peerStatus().slotBusy).toBe(true);
        expect(c.spawned).toHaveLength(0);
        expect(c.killed).toHaveLength(0);
      } finally { c.svc.shutdown(); }
    });

  it('links a late failed helper to exactly one fresh unnumbered solo and never credits the late result',()=>{
    const {store,r,p,answer,open,time}=spend();
    expect(store.arm(r,p)).toBe(true);
    time(3900000);
    expect(store.continuing(r)).toBeNull();
    expect(store.finish(r,'fallback','deadline')).toBe(true);
    expect(store.uncertain(4)).toBe(true);
    const now=time(3900001);
    const signer=peerSigner('coord');
    const failed={...answer,outcome:'failure' as const,finishedAt:new Date(now).toISOString(),
      failedFiles:['tests/unit/example.test.ts'],
      lanes:answer.lanes.map(l=>l.name==='unit'?{...l,passed:0,failed:1}:l)};
    expect(store.localResult(r,signLocalReceipt(signer,r,failed),failed)).toBe(true);
    expect(store.uncertain(4)).toBe(true);
    const exit=signLocalExit(signer,r,77,now,0,null,failed);
    expect(store.localTerminal(r,exit,failed)).toBe(true);
    expect(store.localTerminal(r,exit,failed)).toBe(false);
    expect(store.uncertain(4)).toBe(false);
    expect(store.finish(r,'credited','late')).toBe(false);
    const restored=open(), row=restored.latest!;
    expect(restored.unreadable).toBe(false);
    expect(restored.outcome(row).disposition).toBe('fallback');
    const m=marker({attemptId:'e'.repeat(32),sentAt:time(3900002),requestDigest:'e'.repeat(64),
      endpointDigest:r.parent.endpointDigest,dispatched:{...marker().dispatched,pr:4,headSha:sha('e'),baseSha:sha('9')}});
    expect(restored.armRepeat(row,m)).toBe(true);
    expect(restored.armRepeat(row,m)).toBe(false);
    const solo=record({pr:4,headSha:sha('e'),baseSha:sha('9'),mergeTree:failed.mergeTree,lanes:answer.lanes,
      startedAt:new Date(m.sentAt).toISOString(),finishedAt:new Date(time(5100002)).toISOString(),
      attempt:{id:m.attemptId,leaseEpoch:7,coordinatorMachineId:'coord'}});
    expect(restored.completeRepeat(row,solo)).toBe(true);
    expect(restored.completeRepeat(row,solo)).toBe(false);
    const done=open();
    expect(done.outcome(done.latest!)).toMatchObject({disposition:'ordinary-complete',repeatAttempts:[m.attemptId],
      repeat:{category:'clean-repeat',speculative:{attemptId:r.child.attemptId},solo:{attemptId:m.attemptId}}});
    expect(done.completeRepeat(done.latest!,{...solo,attempt:{...solo.attempt!,id:'f'.repeat(32)}})).toBe(false);
    expect(done.outcome(done.latest!).repeatAttempts).toEqual([m.attemptId]);
  });

  it('cannot arm a restored reservation even with its original permission',()=>{
    const {open,p}=spend();
    const restored=open();
    expect(restored.status()).toMatchObject({spent:1,disposition:'fallback'});
    expect(restored.arm(restored.latest!,p)).toBe(false);
    expect(restored.permit(pairPermission)).toBeNull();
  });

  it.each(['revoke','deadline','rollback'] as const)('keeps ownership on %s until actual exit',why=>{
    const {store,r,p,open,permission,time}=spend();
    expect(store.arm(r,p)).toBe(true);
    time(1000);
    expect(store.observeClock(r)).toBe(true);
    if (why==='revoke') fs.writeFileSync(permission,JSON.stringify({...p,enabled:false}));
    else time(why==='deadline'?3900000:999);
    const restored=open();
    expect(restored.continuing(restored.latest!)).toBeNull();
    expect(restored.uncertain(4)).toBe(true);
    expect(restored.permit(pairPermission)).toBeNull();
  });

  it('requires matching supervisor evidence after the receipt is durable across restart',()=>{
    const {store,r,p,answer,open,time}=spend();
    expect(store.arm(r,p)).toBe(true);
    const now=time(1200001), signer=peerSigner('coord'),lookup=pinnedPeerKeys();
    const receipt=signLocalReceipt(signer,r,answer);
    expect(verifyLocalReceipt(lookup,r,receipt,now,answer)).toBe(true);
    expect(verifyLocalReceipt(lookup,r,receipt,now,{...answer,policyHash:'a'.repeat(64)})).toBe(false);
    expect(store.localResult(r,receipt,answer)).toBe(true);
    const restored=open();
    expect(restored.unreadable).toBe(false);
    expect(restored.uncertain(4)).toBe(true);
    const exit=signLocalExit(signer,r,77,now,0,null,answer);
    expect(verifyLocalExit(lookup,r,{...exit,pgid:99},now,answer)).toBe(false);
    expect(verifyLocalExit(lookup,r,exit,now,answer)).toBe(true);
    expect(restored.localTerminal(restored.latest!,{...exit,attemptId:ATT},answer)).toBe(false);
    expect(restored.uncertain(4)).toBe(true);
    expect(restored.localTerminal(restored.latest!,exit,answer)).toBe(true);
    expect(open().uncertain(4)).toBe(false);
    expect(restored.localTerminal(restored.latest!,exit,answer)).toBe(false);
  });
});
