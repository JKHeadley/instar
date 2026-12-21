// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-2: change-caused failure marks (docs/specs/local-verify-change-caused-failure-mark.md) through
 * the real router behind the real Bearer middleware: createRoutes + a real LocalVerifyService on a temp
 * state dir. Only the run child and GitHub are fakes; the fake GitHub keeps PR comments in memory.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MARK_SENTENCE, buildFailureMarkSeams, markBody, parseMarkBody, type PrComment } from '../../src/localVerify/changeCausedMarks.js';
import { LocalVerifyService } from '../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../src/localVerify/record.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { waitFor } from '../helpers/setup.js';

const AUTH = 'failure-marks-route-test-token';
const bearer = { Authorization: `Bearer ${AUTH}` };
const REPO = 'JKHeadley/instar';
const AGENT_ID = 7;
const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
const services: LocalVerifyService[] = [];
afterEach(() => {
  for (const s of services.splice(0)) { try { s.shutdown(); } catch { /* already stopped */ } }
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-failure-marks-route.test.ts' });
});

/**
 * GitHub as far as marks need it, answering the raw gh calls, so the REAL seams (buildFailureMarkSeams,
 * with the configured login) are what the service uses. `post`: 'ok'; 'lost' (landed, answer lost);
 * 'late' (answer lost, lands only when `landLate()` runs); 'refused' (a clear 4xx); 'other' (lands as id 99).
 */
function fakeGitHub(heads: Map<number, string>) {
  const comments = new Map<number, PrComment[]>();
  const posted: string[] = [];
  let nextId = 1;
  let late: (() => void) | null = null;
  let gate: Promise<void> | null = null;
  const st = {
    openerId: AGENT_ID as number | null, listFails: false, listCalls: 0,
    post: 'ok' as 'ok' | 'lost' | 'late' | 'refused' | 'other',
    users: [] as Array<{ id: number; login: string }>, user: { id: AGENT_ID, login: 'EchoOfDawn' },
    /** Credentials the next pinned environments hold (else the current `user`), and a hook run during a pinned identity read. */
    pinUsers: [] as Array<{ id: number; login: string }>, onPinnedUser: null as null | (() => void),
    /** Raw comments served as GitHub sent them (e.g. no readable body), per PR, and a listing with zero pages. */
    raw: new Map<number, unknown[]>(), zeroPages: false,
  };
  const add = (pr: number, userId: number | null, body: string) => {
    const list = comments.get(pr) ?? [];
    list.push({ id: nextId++, userId, body });
    comments.set(pr, list);
  };
  const ok = (v: unknown) => ({ ok: true as const, stdout: typeof v === 'string' ? v : JSON.stringify(v) });
  const fail = (status: number | null, timedOut = false) => ({ ok: false as const, status, timedOut, detail: status ? `HTTP ${status}` : 'timed out' });
  const answer = async (args: string[], cred: { id: number; login: string } | null) => {
    if (args[1] === 'user') {
      if (!cred) return ok(st.users.shift() ?? st.user);
      st.onPinnedUser?.();
      return ok(cred);
    }
    if (args[1] === '-X') {
      const pr = Number(/issues\/(\d+)\//.exec(args[3])![1]);
      const body = args[5].slice('body='.length);
      posted.push(body);
      if (st.post === 'refused') return fail(422);
      if (st.post === 'late') { late = () => add(pr, cred?.id ?? AGENT_ID, body); return fail(null, true); }
      const author = st.post === 'other' ? 99 : (cred?.id ?? AGENT_ID);
      add(pr, author, body);
      return st.post === 'lost' ? fail(null, true) : ok(`${author}\n`);
    }
    const m = /repos\/[^/]+\/[^/]+\/(issues|pulls)\/(\d+)/.exec(args[1])!;
    const pr = Number(m[2]);
    if (m[1] === 'pulls') return ok({ state: 'open', head: heads.get(pr) ?? sha('a'), user: st.openerId });
    st.listCalls++;
    if (gate) await gate;
    if (st.listFails) return fail(502);
    if (st.zeroPages) return ok([]);
    return ok([[...(st.raw.get(pr) ?? []), ...(comments.get(pr) ?? []).map((c) => ({ id: c.id, user: c.userId === null ? null : { id: c.userId }, body: c.body }))]]);
  };
  /** A pinned GitHub environment: one credential, fixed when it is pinned, used for every call through it. */
  const seams = buildFailureMarkSeams(REPO, 'EchoOfDawn', (args) => answer(args, null), () => {
    const cred = st.pinUsers.shift() ?? { ...st.user };
    return (args) => answer(args, cred);
  });
  /** Hold every listing until the returned release runs. */
  const holdListings = () => {
    let release!: () => void;
    gate = new Promise<void>((r) => { release = r; });
    return () => { gate = null; release(); };
  };
  return { seams, comments, posted, st, add, holdListings, landLate: () => { late?.(); late = null; } };
}

function setup(opts: { marks?: boolean; lease?: { epoch: number; holds?: boolean } } = {}) {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvmarksroute-')));
  dirs.push(stateDir);
  const lvDir = path.join(stateDir, 'state', 'local-verify');
  fs.mkdirSync(lvDir, { recursive: true });
  fs.writeFileSync(path.join(lvDir, 'main-health.json'), JSON.stringify({ v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-12-20T00:00:00.000Z' }));
  const heads = new Map<number, string>([[1, sha('a')], [2, sha('c')]]);
  const gh = fakeGitHub(heads);
  const children: Array<{ pr: number; resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  const svc = new LocalVerifyService({
    repo: REPO, stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
  }, {
    prView: async (pr) => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: `echo/${pr}`, headRefOid: heads.get(pr) ?? sha('a'), baseRefName: 'main', baseRefOid: sha('b') }),
    isPrOpen: async () => true, baseHead: async () => sha('b'),
    failureMarks: gh.seams,
    spawnRun: (a) => {
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      const input = JSON.parse(fs.readFileSync(a.args[a.args.indexOf('--input') + 1], 'utf8')) as { pr?: number };
      children.push({ pr: input.pr ?? 0, resultPath: a.args[a.args.indexOf('--result') + 1], resolve });
      return { pid: 93_000 + children.length, exited };
    },
    isGroupAlive: () => false,
    killGroup: () => {},
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    suiteCapacity: () => 1,
    setTimer: () => {},
  });
  services.push(svc);
  svc.setChangeCausedMarksEnabled(() => opts.marks ?? true);
  const lease = opts.lease;
  if (lease) svc.setPeerWiring({ lease: { holdsLease: () => lease.holds !== false, leaseEpoch: () => lease.epoch, holderMachineId: () => 'm1' } });
  const ctx = {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify: svc, startTime: new Date(),
  } as unknown as RouteContext;
  const a = express();
  a.use(express.json());
  a.use(authMiddleware(AUTH));
  a.use(createRoutes(ctx));
  const finish = async (i: number, outcome: 'failure' | 'success') => {
    const c = children[i];
    const pr = c.pr || 1;
    const record: LocalVerifyRecord = {
      repo: REPO, pr, headSha: heads.get(pr)!, baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
      lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: outcome === 'failure' ? 2 : 3, failed: outcome === 'failure' ? 1 : 0, skipped: 0, todo: 0, seconds: 1 }],
      nodeVersion: 'v24', machineId: 'm1', startedAt: `2026-12-20T0${i}:00:00.000Z`, finishedAt: `2026-12-20T0${i}:30:00.000Z`,
      outcome, harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
      verifierVersion: '1.0.0', policyHash: computePolicyHash(),
    };
    fs.writeFileSync(c.resultPath, JSON.stringify({ kind: 'record', record, reasons: [], overlaps: [], keptWorktree: null }));
    c.resolve({ status: 0, signal: null });
    await waitFor(() => svc.snapshot().inFlight === null);
  };
  /** Run PR 1 to a failure and return the failure's reference from the recorded answer. */
  const failPr1 = async (): Promise<string> => {
    expect((await request(a).post('/local-verify').set(bearer).send({ pr: 1 })).status).toBe(202);
    await waitFor(() => children.length === 1);
    await finish(0, 'failure');
    const recorded = await request(a).post('/local-verify').set(bearer).send({ pr: 1 });
    expect(recorded.body).toMatchObject({ ok: true, status: 'recorded' });
    return recorded.body.failureRef as string;
  };
  return { svc, a, gh, heads, children, finish, failPr1, stateDir };
}

const mark = (a: express.Express, body: unknown, auth = true) => {
  const r = request(a).post('/local-verify/failure-marks');
  return (auth ? r.set(bearer) : r).send(body as object);
};
const body1 = (failureRef: string) => ({ pr: 1, headSha: sha('a'), classification: 'CHANGE-TRIGGERED', failureRef });

describe('POST /local-verify/failure-marks and the guard (the real router)', () => {
  it('writes one fixed comment for the exact head; the head is refused after; a repeat posts nothing', async () => {
    const s = setup();
    const ref = await s.failPr1();
    const first = await mark(s.a, body1(ref));
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ ok: true, status: 'marked', pr: 1, headSha: sha('a') });
    expect(s.gh.posted).toHaveLength(1);
    const posted = s.gh.posted[0];
    expect(posted.startsWith(MARK_SENTENCE)).toBe(true);
    expect(posted).not.toContain('@');
    expect(posted).not.toContain(ref); // only a hash of the local reference goes to GitHub
    expect(parseMarkBody(posted)).toMatchObject({ repo: REPO, pr: 1, head: sha('a') });

    const again = await mark(s.a, body1(ref));
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ ok: true, status: 'already-marked' });
    expect(s.gh.posted).toHaveLength(1);

    const refused = await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ ok: false, code: 'change-caused-failure' });
    expect(s.children).toHaveLength(1);
  });

  it('a mark an earlier holder wrote refuses the head; an identical comment by another account is ignored', async () => {
    const s = setup();
    s.gh.add(1, 99, markBody({ repo: REPO, pr: 1, head: sha('a') }, '0123456789abcdef'));
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 })).status).toBe(202); // impostor: admitted as today
    await waitFor(() => s.children.length === 1);
    s.gh.add(2, AGENT_ID, markBody({ repo: REPO, pr: 2, head: sha('c') }, '0123456789abcdef'));
    const r = await request(s.a).post('/local-verify').set(bearer).send({ pr: 2 });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ code: 'change-caused-failure' });
    // New code is a new key: not covered.
    s.heads.set(2, sha('e'));
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 2 })).status).toBe(202);
  });

  it('another author\'s change or an unreadable opener gets no comment and a manual hold request', async () => {
    const s = setup();
    const ref = await s.failPr1();
    s.gh.st.openerId = 99;
    const other = await mark(s.a, body1(ref));
    expect(other.status).toBe(403);
    expect(other.body).toMatchObject({ ok: false, code: 'not-own-change', manualHold: true });
    s.gh.st.openerId = null;
    const unreadable = await mark(s.a, body1(ref));
    expect(unreadable.status).toBe(502);
    expect(unreadable.body).toMatchObject({ ok: false, code: 'opener-unreadable', manualHold: true });
    expect(s.gh.posted).toHaveLength(0);
  });

  it('refuses without a retained failed full run, a wrong class, a moved head, or no Bearer', async () => {
    const s = setup();
    const ref = await s.failPr1();
    expect((await mark(s.a, body1(ref), false)).status).toBe(401);
    expect((await mark(s.a, { ...body1(ref), extra: 1 })).status).toBe(400);
    const wrongRef = await mark(s.a, body1('fedcba9876543210'));
    expect(wrongRef.status).toBe(409);
    expect(wrongRef.body).toMatchObject({ code: 'no-retained-failure', manualHold: true });
    expect((await mark(s.a, { ...body1(ref), classification: 'UNRELATED' })).body).toMatchObject({ code: 'wrong-classification' });
    s.heads.set(1, sha('e'));
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ code: 'head-moved' });
    expect(s.gh.posted).toHaveLength(0);
  });

  it('a lost answer is reconciled by a read, never reposted; two calls at once post once', async () => {
    const s = setup();
    const ref = await s.failPr1();
    s.gh.st.post = 'lost';
    const [x, y] = await Promise.all([mark(s.a, body1(ref)), mark(s.a, body1(ref))]);
    // Both succeed. A second call that starts while the first write runs shares its answer ('marked'); one that
    // starts after it settled reads the mark ('already-marked'). Which happens depends on arrival order, so either.
    expect(x.body).toMatchObject({ ok: true });
    expect(y.body).toMatchObject({ ok: true });
    const statuses = [x.body.status, y.body.status];
    expect(statuses.every((st) => st === 'marked' || st === 'already-marked')).toBe(true);
    expect(statuses).toContain('marked');
    expect(s.gh.posted).toHaveLength(1);
    expect(s.gh.comments.get(1)).toHaveLength(1);
  });

  it('a clear refusal of the post is mark-unwritable with a manual hold request; the head stays unmarked', async () => {
    const s = setup();
    const ref = await s.failPr1();
    s.gh.st.post = 'refused';
    const r = await mark(s.a, body1(ref));
    expect(r.status).toBe(502);
    expect(r.body).toMatchObject({ ok: false, code: 'mark-unwritable', manualHold: true });
  });

  it('an unreadable listing admits as today (unknown) and refuses the write', async () => {
    const s = setup();
    const ref = await s.failPr1();
    s.gh.st.listFails = true;
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ code: 'marks-unreadable', manualHold: true });
    s.gh.add(2, AGENT_ID, markBody({ repo: REPO, pr: 2, head: sha('c') }, '0123456789abcdef'));
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 2 })).status).toBe(202);
  });

  it('a comment without a readable body or a listing of zero pages never shows absence: the write posts nothing; a known mark still blocks', async () => {
    const s = setup();
    const ref = await s.failPr1();
    // A comment whose body cannot be read could be the mark: the write refuses and posts nothing.
    s.gh.st.raw.set(1, [{ id: 900, user: { id: AGENT_ID } }]);
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ ok: false, code: 'marks-unreadable', manualHold: true });
    s.gh.st.raw.set(1, [{ id: 900, user: { id: AGENT_ID }, body: null }]);
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ ok: false, code: 'marks-unreadable', manualHold: true });
    // Zero pages is not an empty listing ([[]] is): the write refuses and posts nothing.
    s.gh.st.raw.delete(1);
    s.gh.st.zeroPages = true;
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ ok: false, code: 'marks-unreadable', manualHold: true });
    expect(s.gh.posted).toHaveLength(0);
    // With a readable empty listing the mark is written once.
    s.gh.st.zeroPages = false;
    expect((await mark(s.a, body1(ref))).status).toBe(201);
    expect(s.gh.posted).toHaveLength(1);
    // A later unreadable comment beside it: the readable mark still counts, a second write posts nothing,
    // and the head stays refused.
    s.gh.st.raw.set(1, [{ id: 901, user: { id: AGENT_ID }, body: 7 }]);
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ ok: true, status: 'already-marked' });
    expect(s.gh.posted).toHaveLength(1);
    const refused = await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'change-caused-failure' });
  });

  it('switched off: the route answers 503 and a marked head is admitted as today', async () => {
    const s = setup({ marks: false });
    s.gh.add(1, AGENT_ID, markBody({ repo: REPO, pr: 1, head: sha('a') }, '0123456789abcdef'));
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 })).status).toBe(202);
    const r = await mark(s.a, body1('0123456789abcdef'));
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ code: 'disabled' });
  });

  it('a new lease holder reads every queued key before it selects: a queued marked head is removed and never started', async () => {
    const s = setup();
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 })).status).toBe(202);
    await waitFor(() => s.children.length === 1);
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 2 })).status).toBe(202); // queued behind PR 1
    s.gh.add(2, AGENT_ID, markBody({ repo: REPO, pr: 2, head: sha('c') }, '0123456789abcdef')); // written by an earlier holder
    (s.svc as unknown as { onLeaseAcquired(o: { foreignHolder: boolean; epoch?: number | null }): void }).onLeaseAcquired({ foreignHolder: true, epoch: 2 });
    await waitFor(() => !s.svc.snapshot().queue.some((e: { pr: number }) => e.pr === 2));
    await s.finish(0, 'success');
    // The queue is empty after PR 1, so nothing more can start.
    expect(s.svc.snapshot().queue.filter((e: { kind?: string }) => e.kind !== 'main')).toHaveLength(0);
    expect(s.children.map((c) => c.pr)).toEqual([1]);
  });
  it('a delayed first commit after an empty read: never posted again, on retry or after; a read that finds it clears', async () => {
    const s = setup();
    const ref = await s.failPr1();
    s.gh.st.post = 'late';
    const first = await mark(s.a, body1(ref));
    expect(first.status).toBe(502);
    expect(first.body).toMatchObject({ ok: false, code: 'mark-unconfirmed', manualHold: true });
    // The pending post is on disk before it was sent, so a restart keeps it too.
    const pending = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'mark-posts-pending.json'), 'utf8')) as { keys: string[] };
    expect(pending.keys).toHaveLength(1);
    s.gh.st.post = 'ok';
    const retry = await mark(s.a, body1(ref));
    expect(retry.body).toMatchObject({ ok: false, code: 'mark-unconfirmed', manualHold: true });
    expect(s.gh.posted).toHaveLength(1);
    s.gh.landLate();
    const settled = await mark(s.a, body1(ref));
    expect(settled.status).toBe(200);
    expect(settled.body).toMatchObject({ ok: true, status: 'already-marked' });
    expect(s.gh.posted).toHaveLength(1);
    expect(s.gh.comments.get(1)).toHaveLength(1);
    const cleared = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'state', 'local-verify', 'mark-posts-pending.json'), 'utf8')) as { keys: string[] };
    expect(cleared.keys).toHaveLength(0);
  });

  it('acts only as the configured login: other credentials whose id matches the opener, or a rotation before the post, post nothing', async () => {
    const s = setup();
    const ref = await s.failPr1();
    s.gh.st.user = { id: AGENT_ID, login: 'someone-else' };
    const wrong = await mark(s.a, body1(ref));
    expect(wrong.status).toBe(503);
    expect(wrong.body).toMatchObject({ ok: false, code: 'identity-unverified', manualHold: true });
    s.gh.st.user = { id: AGENT_ID, login: 'EchoOfDawn' };
    // Rotated between the first check and the post.
    s.gh.st.pinUsers = [{ id: 55, login: 'EchoOfDawn' }];
    const rotated = await mark(s.a, body1(ref));
    expect(rotated.body).toMatchObject({ ok: false, code: 'identity-unverified', manualHold: true });
    expect(s.gh.posted).toHaveLength(0);
    // A comment GitHub reports as written by another account is not a mark.
    s.gh.st.post = 'other';
    const other = await mark(s.a, body1(ref));
    expect(other.body).toMatchObject({ ok: false, code: 'mark-unwritable', manualHold: true });
  });

  it('a recent negative does not survive a takeover; a lease change during the read makes it read again; both selection paths hold', async () => {
    const lease = { epoch: 1 };
    const s = setup({ lease });
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 })).status).toBe(202);
    await waitFor(() => s.children.length === 1);
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 2 })).status).toBe(202); // read now: not marked
    s.gh.add(2, AGENT_ID, markBody({ repo: REPO, pr: 2, head: sha('c') }, '0123456789abcdef')); // an earlier holder, just after
    const release = s.gh.holdListings();
    const calls = s.gh.st.listCalls;
    lease.epoch = 2;
    (s.svc as unknown as { onLeaseAcquired(o: { foreignHolder: boolean; epoch?: number | null }): void }).onLeaseAcquired({ foreignHolder: true, epoch: 2 });
    await waitFor(() => s.gh.st.listCalls > calls); // read again although it is seconds old
    lease.epoch = 3; // the lease moves again while that read is out
    const internals = s.svc as unknown as { queue: Array<{ pr: number }>; dispatchable(e: unknown): boolean; nextRunnableQueuedEntry(): unknown };
    const entry = internals.queue.find((e) => e.pr === 2)!;
    expect(internals.dispatchable(entry)).toBe(false); // peer hand-off holds a key not read in this epoch
    release();
    // The epoch-2 read finishes but cannot count in epoch 3: the guard reads again, finds the mark, removes the entry.
    await waitFor(() => !s.svc.snapshot().queue.some((e: { pr: number }) => e.pr === 2));
    await s.finish(0, 'success');
    expect(s.children.map((c) => c.pr)).toEqual([1]);
  });
  it('a lease transfer during the pinned identity read posts nothing; a credential pinned as another id posts nothing; a rotation after the pin cannot change the author', async () => {
    const lease = { epoch: 1, holds: true };
    const s = setup({ lease });
    const ref = await s.failPr1();
    s.gh.st.onPinnedUser = () => { lease.holds = false; lease.epoch = 2; };
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ ok: false, code: 'lease-lost' });
    expect(s.gh.posted).toHaveLength(0);
    lease.holds = true;
    s.gh.st.onPinnedUser = null;
    s.gh.st.pinUsers = [{ id: 55, login: 'EchoOfDawn' }];
    expect((await mark(s.a, body1(ref))).body).toMatchObject({ ok: false, code: 'identity-unverified', manualHold: true });
    expect(s.gh.posted).toHaveLength(0);
    s.gh.st.onPinnedUser = () => { s.gh.st.user = { id: 55, login: 'someone-else' }; };
    const r = await mark(s.a, body1(ref));
    expect(r.status).toBe(201);
    expect(s.gh.comments.get(1)!.map((c) => c.userId)).toEqual([AGENT_ID]);
  });

  it('a damaged or unreadable pending-post record refuses writes with zero posts, is kept as it is, and leaves admissions alone', async () => {
    for (const damage of ['not json', JSON.stringify({ v: 1, keys: 'x' }), JSON.stringify({ keys: [] }), 'DIRECTORY']) {
      const s = setup();
      const ref = await s.failPr1();
      const file = path.join(s.stateDir, 'state', 'local-verify', 'mark-posts-pending.json');
      if (damage === 'DIRECTORY') fs.mkdirSync(file); else fs.writeFileSync(file, damage);
      const r = await mark(s.a, body1(ref));
      expect(r.status).toBe(502);
      expect(r.body).toMatchObject({ ok: false, code: 'pending-unreadable', manualHold: true });
      expect(s.gh.posted).toHaveLength(0);
      if (damage === 'DIRECTORY') expect(fs.statSync(file).isDirectory()).toBe(true);
      else expect(fs.readFileSync(file, 'utf8')).toBe(damage);
      expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 2 })).status).toBe(202);
    }
  });
});
