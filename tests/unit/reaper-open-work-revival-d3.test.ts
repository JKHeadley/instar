/**
 * reaper-open-work-revival-cmt2813 D3 — a disabled revival queue retries by
 * itself: the per-tick lock check and signature, the backoff, the async
 * single-flight `df` cache, the start path at the first acquire (load failure
 * keeps the lock), reads while disabled (GET fields, the Chief of Staff
 * check), the disabled-enqueue trace, the built-once late steps, and the
 * drainer's disabled branch.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ResumeQueue,
  DISABLED_REASON_TEXT,
  LEGACY_EMERGENCY_PAUSE_REASON,
  decodeResumeQueueState,
  type ResumeQueueDeps,
  type ResumeQueueConfig,
  type ResumeCandidateInput,
} from '../../src/monitoring/ResumeQueue.js';
import { ResumeQueueDrainer, type ResumeQueueDrainerDeps } from '../../src/monitoring/ResumeQueueDrainer.js';
import { ResumeQueueLateInit } from '../../src/monitoring/resumeQueueLateInit.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { fixturePid } from '../helpers/fixturePid.js';

let tmpDir: string;
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-revival-d3-'));
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/reaper-open-work-revival-d3.test.ts' });
});

const TICK = 60_000;
const lockPath = () => path.join(tmpDir, 'state', 'resume-queue.lock');
const statePath = () => path.join(tmpDir, 'state', 'resume-queue.json');

function writeLock(rec: Record<string, unknown>, mtimeMs?: number): void {
  fs.mkdirSync(path.dirname(lockPath()), { recursive: true });
  fs.writeFileSync(lockPath(), JSON.stringify(rec));
  if (mtimeMs !== undefined) fs.utimesSync(lockPath(), new Date(mtimeMs), new Date(mtimeMs));
}
function removeLock(): void {
  SafeFsExecutor.safeUnlinkSync(lockPath(), { operation: 'test: release foreign lock' });
}
function writeState(state: unknown): void {
  fs.mkdirSync(path.dirname(statePath()), { recursive: true });
  fs.writeFileSync(statePath(), typeof state === 'string' ? state : JSON.stringify(state));
}

function candidate(over: Partial<ResumeCandidateInput> = {}): ResumeCandidateInput {
  return {
    sessionName: 'sess', tmuxSession: 'tmux-1', topicId: 42,
    resumeUuid: '11111111-1111-4111-8111-111111111111', cwd: '/tmp/project',
    reason: 'quota-shed', disposition: 'terminal', origin: 'autonomous',
    workEvidence: ['build-or-autonomous-active'], midWork: true, ...over,
  };
}

function makeQueue(over: { deps?: Partial<ResumeQueueDeps>; cfg?: Partial<ResumeQueueConfig>; start?: number } = {}) {
  const clock = { ms: over.start ?? Date.now() };
  const audits: Array<Record<string, unknown>> = [];
  const aggregated: Array<{ kind: string; detail: string }> = [];
  const degradations: Array<{ feature: string; count: number }> = [];
  const q = new ResumeQueue(
    {
      stateDir: tmpDir,
      audit: (e) => audits.push(e),
      raiseAggregated: (kind, detail) => aggregated.push({ kind, detail }),
      now: () => clock.ms,
      hostname: () => 'this-host',
      pidAlive: () => false,
      isStateDirHostLocal: () => true,
      isStateDirHostLocalAsync: async () => true,
      statDev: () => 7,
      allowSecondInstance: () => false,
      reportDegradation: (e) => degradations.push(e),
      retryTickMs: TICK,
      ...over.deps,
    },
    { dryRun: false, autoHealStaleHostLock: false, ...over.cfg },
  );
  return { q, audits, aggregated, degradations, clock };
}

const flush = () => new Promise((r) => setImmediate(r));

// ── The retry loop ─────────────────────────────────────────────────

describe('disabled branch: retry by itself (D3)', () => {
  it('a released lock is taken on the next tick (absent-lock create is exempt from the 5-minute floor)', () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q, audits } = makeQueue();
    expect(q.start()).toBe(false);
    expect(q.isInitialized()).toBe(false);
    removeLock();
    expect(q.retryInitialize()).toBe(true);
    expect(q.isInitialized()).toBe(true);
    expect(q.isDisabled()).toBeNull();
    expect(audits.some((a) => a.event === 'lock-reacquired')).toBe(true);
    q.stop();
  });

  it('a runtime acquire needs fsLocal cached true: with it unknown the async df runs first and nothing is acquired', async () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    let resolveDf!: (v: boolean | null) => void;
    let dfCalls = 0;
    const { q } = makeQueue({
      deps: {
        isStateDirHostLocal: () => null, // boot df: unknown
        isStateDirHostLocalAsync: () => { dfCalls++; return new Promise((r) => { resolveDf = r; }); },
      },
    });
    expect(q.start()).toBe(false);
    removeLock();
    expect(q.retryInitialize()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.retryingDiskUnconfirmed);
    expect(fs.existsSync(lockPath())).toBe(false);
    // Single-flight: a second tick while pending starts no second df.
    q.retryInitialize();
    expect(dfCalls).toBe(1);
    resolveDf(true);
    await flush();
    // The local result arrived: the next tick makes one immediate attempt.
    expect(q.retryInitialize()).toBe(true);
  });

  it('a df that reports shared storage acquires nothing, even after the lock disappears', async () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    let resolveDf!: (v: boolean | null) => void;
    const { q, clock } = makeQueue({
      deps: { isStateDirHostLocal: () => null, isStateDirHostLocalAsync: () => new Promise((r) => { resolveDf = r; }) },
    });
    q.start();
    removeLock();
    q.retryInitialize();
    resolveDf(false);
    await flush();
    for (let i = 0; i < 5; i++) {
      clock.ms += 16 * 60_000;
      expect(q.retryInitialize()).toBe(false);
    }
    expect(fs.existsSync(lockPath())).toBe(false);
  });

  it('only a success is cached, and only for the st_dev it was measured on (a remount discards it)', async () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    let dev = 7;
    let dfCalls = 0;
    const { q } = makeQueue({
      deps: { statDev: () => dev, isStateDirHostLocalAsync: async () => { dfCalls++; return true; } },
    });
    q.start(); // boot df success cached for dev 7
    dev = 8; // remounted
    removeLock();
    expect(q.retryInitialize()).toBe(false); // the cache no longer applies
    expect(dfCalls).toBe(1);
    await flush();
    expect(q.retryInitialize()).toBe(true);
  });

  it('a live holder never triggers an immediate attempt; the backoff doubles to a 15-minute cap', () => {
    writeLock({ pid: fixturePid(4242), hostname: 'this-host' });
    const { q, clock } = makeQueue({ deps: { pidAlive: (p) => p === fixturePid(4242) } });
    q.start();
    const attempts = () => (q as unknown as { acquireBackoff: { attempts: number } }).acquireBackoff.attempts;
    // Heartbeats from the live holder change the signature but never make it takeable.
    for (let i = 0; i < 3; i++) {
      const before = attempts();
      writeLock({ pid: fixturePid(4242), hostname: 'this-host' });
      clock.ms += 1000;
      expect(q.retryInitialize()).toBe(false);
      expect(attempts()).toBe(before);
    }
    const delays: number[] = [];
    let last = clock.ms - 3000;
    for (let minute = 0; minute < 90; minute++) {
      clock.ms += TICK;
      const before = attempts();
      q.retryInitialize();
      if (attempts() !== before) { delays.push(clock.ms - last); last = clock.ms; }
    }
    expect(delays.slice(0, 5).map((d) => Math.round(d / TICK))).toEqual([1, 2, 4, 8, 15]);
    expect(Math.max(...delays)).toBeLessThanOrEqual(15 * 60_000);
    expect(q.isInitialized()).toBe(false);
  });

  it('a present-record takeover by signature runs at most once per 5 minutes (alternating signatures)', () => {
    const start = Date.now();
    const { q, clock, audits } = makeQueue({ start });
    writeLock({ pid: fixturePid(4242), hostname: 'this-host' });
    const alive = { v: true };
    (q as unknown as { deps: ResumeQueueDeps }).deps.pidAlive = () => alive.v;
    q.start();
    let takeovers = 0;
    (q as unknown as { acquireLock: (o: unknown) => boolean }).acquireLock = () => { takeovers++; return false; };
    alive.v = false; // the holder died: its record is takeable
    for (let i = 0; i < 4; i++) {
      // Two alternating records (a flapping writer).
      writeLock({ pid: i % 2 === 0 ? fixturePid(5001) : fixturePid(5002), hostname: 'this-host' });
      clock.ms += 1000;
      q.retryInitialize();
    }
    expect(takeovers).toBe(1);
    expect(audits).toBeDefined();
  });

  it('the stale bit is inclusive at exactly 5 minutes (one predicate for classification and signature)', () => {
    const start = Math.floor(Date.now() / 1000) * 1000; // whole seconds: an exact mtime
    writeLock({ pid: fixturePid(4242), hostname: 'other-host' }, start - 5 * 60_000);
    const { q } = makeQueue({ start, cfg: { autoHealStaleHostLock: true } });
    // Foreign, dead, local, stale at exactly 5 minutes → healed at boot.
    expect(q.start()).toBe(true);
    q.stop();
  });

  it('INSTAR_ALLOW_SECOND_INSTANCE limits runtime retries to an absent lock', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'this-host' });
    const { q, clock } = makeQueue({ deps: { allowSecondInstance: () => true, pidAlive: () => true } });
    expect(q.start()).toBe(false);
    (q as unknown as { deps: ResumeQueueDeps }).deps.pidAlive = () => false; // holder died
    clock.ms += 16 * 60_000;
    expect(q.retryInitialize()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.restartOnly);
    removeLock();
    expect(q.retryInitialize()).toBe(true);
  });

  it('retries are quiet: no aggregated notice from a runtime attempt', () => {
    writeLock({ pid: fixturePid(4242), hostname: 'this-host' });
    const { q, clock, aggregated } = makeQueue({ deps: { pidAlive: () => true } });
    q.start();
    const atBoot = aggregated.length;
    for (let i = 0; i < 20; i++) { clock.ms += 16 * 60_000; q.retryInitialize(); }
    expect(aggregated.length).toBe(atBoot);
  });
});

// ── Start path ─────────────────────────────────────────────────────

describe('start path at the first acquire (D3)', () => {
  it('an unreadable state file keeps the lock, writes nothing, retries load on the backoff, then recovers', () => {
    writeState({ version: 1, paused: false, entries: [], tombstones: [] });
    fs.chmodSync(statePath(), 0o000);
    if (process.getuid?.() === 0) return; // root reads anything
    const { q, clock } = makeQueue();
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.stateUnreadable);
    expect(JSON.parse(fs.readFileSync(lockPath(), 'utf-8')).pid).toBe(process.pid); // lock kept
    expect(q.pause('autonomous stop-all')).toBe('not-applied');
    fs.chmodSync(statePath(), 0o600);
    expect(q.retryInitialize()).toBe(false); // backoff not due yet
    clock.ms += TICK;
    expect(q.retryInitialize()).toBe(true);
    expect(q.isInitialized()).toBe(true);
    q.stop();
  });

  it('an unparseable state file at a RUNTIME re-acquire is left byte-for-byte, then recovers when repaired', () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q, clock } = makeQueue();
    q.start();
    writeState('{"entries":null}');
    removeLock();
    expect(q.retryInitialize()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.stateUnparseable);
    expect(fs.readFileSync(statePath(), 'utf-8')).toBe('{"entries":null}');
    expect(fs.readdirSync(path.dirname(statePath())).some((n) => n.includes('corrupt'))).toBe(false);
    writeState({ version: 1, paused: false, entries: [], tombstones: [] });
    clock.ms += TICK;
    expect(q.retryInitialize()).toBe(true);
  });

  it('a legacy pause found at a runtime acquire is lifted, and a starting entry is settled', () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q, clock } = makeQueue();
    q.start();
    writeState({
      version: 1, paused: true, pausedAt: new Date(clock.ms - 3600_000).toISOString(), pauseReason: LEGACY_EMERGENCY_PAUSE_REASON,
      entries: [{ id: 'a', queuedAt: new Date(clock.ms - 7200_000).toISOString(), stableKey: 'topic:1', sessionName: 's', tmuxSession: 't', topicId: 1, cwd: '/tmp', priorityClass: 'interactive', reason: 'r', workEvidence: [], attempts: 0, status: 'starting' }],
      tombstones: [],
    });
    removeLock();
    expect(q.retryInitialize()).toBe(true);
    expect(q.isPaused()).toBe(false);
    expect(q.get('a')!.status).toBe('queued');
  });

  it('invalid entries are kept on disk untouched, never drained, and hold every topic for the Chief of Staff', () => {
    writeState({ version: 1, paused: false, entries: [42, { id: 'no-status' }], tombstones: [] });
    const { q } = makeQueue();
    expect(q.start()).toBe(true);
    expect(q.nextCandidates()).toHaveLength(0);
    expect(q.chiefOfStaffHolds(999)).toBe(true);
    q.considerEnqueue(candidate());
    const onDisk = JSON.parse(fs.readFileSync(statePath(), 'utf-8'));
    expect(onDisk.entries).toContain(42);
    expect(onDisk.entries.some((e: { id?: string }) => e?.id === 'no-status')).toBe(true);
    q.stop();
  });

  it('decodeResumeQueueState applies the file-level rule', () => {
    expect(decodeResumeQueueState('{"entries":null}')).toEqual({ ok: false, reason: 'shape' });
    expect(decodeResumeQueueState('nope')).toEqual({ ok: false, reason: 'parse' });
    expect(decodeResumeQueueState('{"version":1,"entries":[]}').ok).toBe(true);
  });
});

// ── Reads while disabled ───────────────────────────────────────────

describe('reads while disabled (D3)', () => {
  it('GET reports what is on disk, with an asOf time, and maps the pause reason', () => {
    writeState({ version: 1, paused: true, pauseReason: 'something-else', entries: [{ id: 'a', status: 'queued', topicId: 1 }], tombstones: [] });
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q } = makeQueue();
    q.start();
    const snap = q.snapshot();
    expect(snap.entriesUnloaded).toBe(true);
    expect(snap.onDiskEntryCount).toBe(1);
    expect(snap.onDiskPaused).toBe(true);
    expect(snap.onDiskPauseReason).toBe('other');
    expect(typeof snap.asOf).toBe('string');
    expect(snap.entries).toEqual([]);
  });

  it('GET is cached for 10 seconds, then re-read', () => {
    writeState({ version: 1, paused: false, entries: [], tombstones: [] });
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q, clock } = makeQueue();
    q.start();
    expect(q.snapshot().onDiskEntryCount).toBe(0);
    writeState({ version: 1, paused: false, entries: [{ id: 'a', status: 'queued' }], tombstones: [] });
    expect(q.snapshot().onDiskEntryCount).toBe(0);
    clock.ms += 10_000;
    expect(q.snapshot().onDiskEntryCount).toBe(1);
  });

  it('an oversized or non-regular state file is unreadable for GET and holds the Chief of Staff', () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    fs.writeFileSync(statePath(), 'x'.repeat(5 * 1024 * 1024 + 1));
    const { q } = makeQueue();
    q.start();
    const snap = q.snapshot();
    expect(snap.unreadable).toBe(true);
    expect(snap.reason).toBe('oversized');
    expect(q.chiefOfStaffHolds(1)).toBe(true);
    expect(q.snapshot().chiefOfStaffHold).toBe('state-oversized');
  });

  it('the Chief of Staff check reads fresh (never GET\'s snapshot); only queued and starting hold', () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    writeState({ version: 1, paused: false, entries: [{ id: 'a', status: 'respawned', topicId: 1 }], tombstones: [] });
    const { q } = makeQueue();
    q.start();
    q.snapshot(); // prime GET's cache
    expect(q.chiefOfStaffHolds(1)).toBe(false);
    writeState({ version: 1, paused: false, entries: [{ id: 'a', status: 'queued', topicId: 1 }], tombstones: [] });
    expect(q.chiefOfStaffHolds(1)).toBe(true);
    expect(q.chiefOfStaffHolds(2)).toBe(false);
    SafeFsExecutor.safeUnlinkSync(statePath(), { operation: 'test' });
    expect(q.chiefOfStaffHolds(1)).toBe(false); // a missing file holds nothing
  });

  it('a reap offered while disabled is not kept but leaves an audit-only trace and a count', () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q, audits, aggregated } = makeQueue();
    q.start();
    const atBoot = aggregated.length;
    expect(q.considerEnqueue(candidate()).why).toBe('queue-disabled');
    const row = audits.find((a) => a.event === 'enqueue-skipped' && a.why === 'queue-disabled');
    expect(row).toMatchObject({ session: 'sess', topicId: 42, midWork: true, evidence: ['build-or-autonomous-active'] });
    expect(q.refusedWhileDisabledCount()).toBe(1);
    expect(q.snapshot().refusedWhileDisabled).toBe(1);
    expect(aggregated.length).toBe(atBoot); // no notice
  });

  it('cancel-by-topic on a queue that never acquired reads no file', () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q } = makeQueue();
    q.start();
    const lstat = vi.spyOn(fs, 'lstatSync');
    const read = vi.spyOn(fs, 'readFileSync');
    expect(q.cancelByTopic(3)).toEqual({ cancelled: 0, refused: 0, unavailable: true });
    expect(lstat).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it('a stop-all on a holding queue whose write fails holds in memory, and a later written persist carries it', () => {
    const { q, clock } = makeQueue();
    q.start();
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    expect(q.pause('autonomous stop-all')).toBe('memory-only');
    rename.mockRestore();
    expect(q.isPaused()).toBe(true);
    clock.ms += TICK;
    q.retryPendingWrites();
    expect(JSON.parse(fs.readFileSync(statePath(), 'utf-8')).paused).toBe(true);
    q.stop();
  });
});

// ── Late init + drainer ────────────────────────────────────────────

function drainerDeps(queue: ResumeQueue, over: Partial<ResumeQueueDrainerDeps> = {}): ResumeQueueDrainerDeps {
  return {
    queue,
    pressureTier: () => 'normal',
    canSpawnSession: () => true,
    sessionCountOk: () => true,
    migrationInFlight: () => false,
    liveSessionForTopic: () => false,
    currentResumeUuid: () => '11111111-1111-4111-8111-111111111111',
    topicOwnerElsewhere: () => false,
    topicBindingMatches: () => true,
    operatorStopSince: () => false,
    jobCheck: () => ({ ok: true }),
    pathExists: () => true,
    respawnTopic: async (e) => `respawned-${e.tmuxSession}`,
    triggerJob: async () => 'triggered',
    spawnAliveAfterGrace: async () => true,
    raiseAggregated: () => {},
    audit: () => {},
    ...over,
  };
}

describe('ResumeQueueLateInit (built once, D3)', () => {
  it('runs each step once; a failed step is retried on its backoff without repeating completed steps', async () => {
    const clock = { ms: 0 };
    const runs: string[] = [];
    let failOnce = true;
    const degradations: string[] = [];
    const li = new ResumeQueueLateInit([
      { name: 'a', blocksDrain: true, run: () => { runs.push('a'); } },
      { name: 'b', blocksDrain: false, run: async () => { runs.push('b'); if (failOnce) { failOnce = false; throw new Error('import failed'); } } },
    ], { now: () => clock.ms, baseMs: TICK, reportDegradation: (e) => degradations.push(e.feature) });
    await li.runAll();
    expect(runs).toEqual(['a', 'b']);
    expect(li.pending()).toEqual([]);
    await li.runAll(); // b is backing off
    expect(runs).toEqual(['a', 'b']);
    clock.ms += TICK;
    await li.runAll();
    expect(runs).toEqual(['a', 'b', 'b']);
    expect(li.notBuilt()).toEqual([]);
    expect(degradations).toEqual(['resume-queue.late-init.b']);
  });

  it('single-flight: a pending async step is skipped by later runs; after close it starts nothing', async () => {
    let release!: () => void;
    let builds = 0;
    let stopped = 0;
    const li = new ResumeQueueLateInit([
      { name: 'r', blocksDrain: false, run: () => new Promise<void>((r) => { builds++; release = r; }), onClosedAfterBuild: () => { stopped++; } },
    ]);
    li.run();
    li.run();
    await flush();
    expect(builds).toBe(1);
    li.close();
    release();
    await flush();
    expect(li.isDone('r')).toBe(false);
    expect(stopped).toBe(1);
    li.run();
    expect(builds).toBe(1);
  });
});

describe('drainer disabled branch (D3)', () => {
  it('ticks retry the lock; the acquiring tick builds the late steps and does not drain; the next tick drains', async () => {
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q } = makeQueue();
    expect(q.start()).toBe(false);
    let assigned = false;
    const li = new ResumeQueueLateInit([{ name: 'consumer-assignments', blocksDrain: true, run: () => { assigned = true; } }]);
    const respawned: string[] = [];
    const drainer = new ResumeQueueDrainer(
      drainerDeps(q, { lateInit: { run: () => li.run(), pending: () => li.pending() }, respawnTopic: async (e) => { respawned.push(e.id); return 'tmux-new'; } }),
      { requiredCalmTicks: 0 },
    );
    expect((await drainer.tick()).blocked).toBe('queue-disabled');
    expect(assigned).toBe(false);
    removeLock();
    expect((await drainer.tick()).blocked).toBe('initializing');
    await flush();
    expect(assigned).toBe(true);
    q.considerEnqueue(candidate());
    const r = await drainer.tick({ skipCalmTicks: true });
    expect(r.resumed).toBe(true);
    expect(respawned).toHaveLength(1);
    expect(drainer.status().drainBlockedBy).toEqual([]);
    q.stop();
  });

  it('draining waits for the consumer assignments; GET names them in drainBlockedBy', async () => {
    const { q } = makeQueue();
    q.start();
    const drainer = new ResumeQueueDrainer(
      drainerDeps(q, { lateInit: { run: () => {}, pending: () => ['consumer-assignments'] } }),
      { requiredCalmTicks: 0 },
    );
    expect((await drainer.tick()).blocked).toBe('initializing');
    expect(drainer.status().drainBlockedBy).toEqual(['consumer-assignments']);
    q.stop();
  });

  it('a spawn runs only when the starting mark was written', async () => {
    const { q } = makeQueue();
    q.start();
    q.considerEnqueue(candidate());
    const respawned: string[] = [];
    const drainer = new ResumeQueueDrainer(drainerDeps(q, { respawnTopic: async (e) => { respawned.push(e.id); return 't'; } }), { requiredCalmTicks: 0 });
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    expect((await drainer.tick({ skipCalmTicks: true })).blocked).toBe('persist-failed');
    rename.mockRestore();
    expect(respawned).toHaveLength(0);
    expect(q.list()[0].status).toBe('queued');
    q.stop();
  });

  it('a disabled drainer tick runs no df and no child process', async () => {
    writeLock({ pid: fixturePid(4242), hostname: 'this-host' });
    let syncDf = 0;
    const { q, clock } = makeQueue({ deps: { pidAlive: () => true, isStateDirHostLocal: () => { syncDf++; return true; } } });
    q.start();
    const atBoot = syncDf;
    const drainer = new ResumeQueueDrainer(drainerDeps(q), { requiredCalmTicks: 0 });
    for (let i = 0; i < 10; i++) { clock.ms += TICK; await drainer.tick(); }
    expect(syncDf).toBe(atBoot);
  });
});
