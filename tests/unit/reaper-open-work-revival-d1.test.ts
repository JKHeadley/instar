/**
 * reaper-open-work-revival-cmt2813 — D1: a one-conversation stop no longer
 * pauses the whole revival queue.
 *
 * Covers: the shared topic normalizer (D1.4), the yield-safety key builder and
 * its exact-key withdrawal (D1.2), `cancelByTopic`'s `{cancelled, refused,
 * unavailable}` result and its `cancel-by-topic-incomplete` row (D1.5), the
 * legacy emergency-pause lift at acquire with per-entry credit (D1.7), the
 * scope sentence in the stop replies (D1.3), the liveness reconciler's
 * future-dated-run hardening (D1.3), the server-polling adapter hooks (D1.5),
 * and source-level pins for the removed pause calls and the moved recorder.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ResumeQueue,
  topicStableKey,
  LEGACY_EMERGENCY_PAUSE_REASON,
  type ResumeCandidateInput,
  type ResumeQueueEntry,
} from '../../src/monitoring/ResumeQueue.js';
import { ResumeQueueDrainer, type ResumeQueueDrainerDeps } from '../../src/monitoring/ResumeQueueDrainer.js';
import {
  normalizeStopTopicId,
  withdrawYieldSafetyCommitments,
  yieldSafetyCommitmentKey,
  OPERATOR_STOP_WITHDRAW_REASON,
} from '../../src/monitoring/operatorStopTopic.js';
import {
  EMERGENCY_STOP_SCOPE_SENTENCE,
  EMERGENCY_STOP_USER_MESSAGES,
  emergencyStopUserMessage,
} from '../../src/messaging/shared/emergencyStopUserMessage.js';
import { unverifiedStopReceipt } from '../../src/messaging/EmergencyStopOutcomeStore.js';
import { AutonomousLivenessReconciler } from '../../src/monitoring/AutonomousLivenessReconciler.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-revival-d1-'));
});

afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/reaper-open-work-revival-d1.test.ts' });
});

function candidate(over: Partial<ResumeCandidateInput> = {}): ResumeCandidateInput {
  return {
    sessionName: 'sess',
    tmuxSession: 'tmux-1',
    topicId: 42,
    resumeUuid: '11111111-1111-4111-8111-111111111111',
    cwd: '/tmp/project',
    reason: 'reaped-idle',
    disposition: 'terminal',
    origin: 'autonomous',
    workEvidence: ['uncommitted-worktree-work'],
    ...over,
  };
}

function makeQueue(nowRef: { ms: number }, over?: { hostname?: () => string }) {
  const audits: Array<Record<string, unknown>> = [];
  const q = new ResumeQueue(
    {
      stateDir: tmpDir,
      audit: (e) => audits.push(e),
      raiseAggregated: () => {},
      now: () => nowRef.ms,
      hostname: over?.hostname,
    },
    { dryRun: false },
  );
  return { q, audits };
}

const statePath = () => path.join(tmpDir, 'state', 'resume-queue.json');

function writeState(state: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(statePath()), { recursive: true });
  fs.writeFileSync(statePath(), JSON.stringify(state));
}

function entry(over: Partial<ResumeQueueEntry>): ResumeQueueEntry {
  return {
    id: 'rq-x',
    queuedAt: new Date(0).toISOString(),
    stableKey: 'topic:1',
    sessionName: 's',
    tmuxSession: 't',
    topicId: 1,
    cwd: '/tmp',
    priorityClass: 'interactive',
    reason: 'reaped-idle',
    workEvidence: ['uncommitted-worktree-work'],
    attempts: 0,
    status: 'queued',
    ...over,
  };
}

// ── D1.4 shared normalizer ────────────────────────────────────────────

describe('normalizeStopTopicId (D1.4)', () => {
  it('accepts positive safe-integer numbers and canonical digit strings', () => {
    expect(normalizeStopTopicId(42)).toBe(42);
    expect(normalizeStopTopicId('42')).toBe(42);
    expect(normalizeStopTopicId(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER);
    expect(normalizeStopTopicId(String(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('refuses everything else, on both sides of Number.MAX_SAFE_INTEGER', () => {
    for (const bad of [
      true, false, null, undefined, {}, [], NaN, Infinity, 0, -1, 1.5,
      Number.MAX_SAFE_INTEGER + 1,
      '0', '-1', '01', '0x10', '1e3', ' 42', '42 ', '', 'abc', '../../etc',
      '9007199254740992', '9007199254740993', '12345678901234567',
    ]) {
      expect(normalizeStopTopicId(bad), String(bad)).toBeNull();
    }
  });
});

// ── D1.2 yield-safety key + exact-key withdrawal ─────────────────────

describe('yield-safety commitment key and withdrawal (D1.2)', () => {
  it('the producer key is built from the same stable key the queue stores', () => {
    const now = { ms: 3_000_000_000_000 };
    const { q } = makeQueue(now);
    expect(q.start()).toBe(true);
    const d = q.considerEnqueue(candidate({ topicId: 7 }));
    expect(d.entry!.stableKey).toBe(topicStableKey(7));
    expect(yieldSafetyCommitmentKey(7)).toBe(`yield-safety:${d.entry!.stableKey}`);
    q.stop();
  });

  it('withdraws only the exact key on the stopped topic; a longer id, another topic and user commitments survive', () => {
    const active = [
      { id: 'a', externalKey: 'yield-safety:topic:4', topicId: 4 },
      { id: 'longer', externalKey: 'yield-safety:topic:41', topicId: 41 },
      { id: 'other-topic-same-key', externalKey: 'yield-safety:topic:4', topicId: 9 },
      { id: 'user', topicId: 4 },
      { id: 'user-keyed', externalKey: 'skill:retry-1', topicId: 4 },
    ];
    const withdrawn: Array<[string, string]> = [];
    const tracker = {
      getActive: () => active,
      withdraw: (id: string, reason: string) => { withdrawn.push([id, reason]); return true; },
    };
    expect(withdrawYieldSafetyCommitments(tracker, 4)).toBe(1);
    expect(withdrawn).toEqual([['a', OPERATOR_STOP_WITHDRAW_REASON]]);
  });
});

// ── D1.5 cancelByTopic result + incomplete row ───────────────────────

describe('ResumeQueue.cancelByTopic result (D1.5)', () => {
  it('returns {cancelled, refused, unavailable} and counts only written transitions', () => {
    const now = { ms: 3_000_000_000_000 };
    const { q } = makeQueue(now);
    q.start();
    q.considerEnqueue(candidate({ topicId: 1, tmuxSession: 't1' }));
    q.considerEnqueue(candidate({ topicId: 2, tmuxSession: 't2' }));
    expect(q.cancelByTopic(1)).toEqual({ cancelled: 1, refused: 0, unavailable: false });
    expect(q.cancelByTopic(99)).toEqual({ cancelled: 0, refused: 0, unavailable: false });
    const onDisk = JSON.parse(fs.readFileSync(statePath(), 'utf-8')) as { entries: ResumeQueueEntry[] };
    expect(onDisk.entries.find((e) => e.topicId === 1)?.status).toBe('cancelled');
    expect(onDisk.entries.find((e) => e.topicId === 2)?.status).toBe('queued');
    q.stop();
  });

  it('a cancellation whose write fails is refused, left as it was, and recorded once', () => {
    const now = { ms: 3_000_000_000_000 };
    const { q, audits } = makeQueue(now);
    q.start();
    q.considerEnqueue(candidate({ topicId: 1 }));
    const rename = vi.spyOn(fs, 'renameSync').mockImplementation(() => { throw new Error('EIO'); });
    expect(q.cancelByTopic(1)).toEqual({ cancelled: 0, refused: 1, unavailable: false });
    expect(q.cancelByTopic(1)).toEqual({ cancelled: 0, refused: 1, unavailable: false });
    rename.mockRestore();
    expect(q.list()[0].status).toBe('queued');
    const rows = audits.filter((a) => a.event === 'cancel-by-topic-incomplete');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ topicId: 1, refused: 1, unavailable: false, count: 1 });
    expect(q.cancelIncompleteCounts()).toEqual({ '1:refused': 2 });
    // The write path recovers: the next cancel publishes and ends the episode.
    expect(q.cancelByTopic(1)).toEqual({ cancelled: 1, refused: 0, unavailable: false });
    expect(q.cancelIncompleteCounts()).toEqual({});
    q.stop();
  });

  it('a disabled queue answers unavailable (custody unknown) and records it once per episode', () => {
    const now = { ms: 3_000_000_000_000 };
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'state', 'resume-queue.lock'), JSON.stringify({ pid: 1, hostname: 'other-host' }));
    const { q, audits } = makeQueue(now, { hostname: () => 'this-host' });
    expect(q.start()).toBe(false);
    expect(q.cancelByTopic(5)).toEqual({ cancelled: 0, refused: 0, unavailable: true });
    expect(q.cancelByTopic(5)).toEqual({ cancelled: 0, refused: 0, unavailable: true });
    const rows = audits.filter((a) => a.event === 'cancel-by-topic-incomplete');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ topicId: 5, refused: 0, unavailable: true, count: 1 });
    expect(q.cancelIncompleteCounts()).toEqual({ '5:unavailable': 2 });
  });
});

// ── D1.7 legacy emergency-pause lift at acquire ──────────────────────

describe('legacy emergency-pause lift at acquire (D1.7)', () => {
  const H = 3600_000;
  const NOW = 4_000_000_000_000;
  const PAUSED_AT = NOW - 9 * 24 * H; // a 9-day pause

  function legacyState(over: Record<string, unknown> = {}) {
    return {
      version: 1,
      paused: true,
      pausedAt: new Date(PAUSED_AT).toISOString(),
      pauseReason: LEGACY_EMERGENCY_PAUSE_REASON,
      entries: [
        entry({ id: 'early', topicId: 1, stableKey: 'topic:1', queuedAt: new Date(PAUSED_AT - H).toISOString() }),
        entry({ id: 'late', topicId: 2, stableKey: 'topic:2', queuedAt: new Date(NOW - 24 * H).toISOString() }),
        entry({ id: 'requeued', topicId: 3, stableKey: 'topic:3', queuedAt: new Date(PAUSED_AT - H).toISOString(), requeuedAt: new Date(NOW - 2 * H).toISOString(), frozenMs: 1000 }),
        entry({ id: 'done', topicId: 4, stableKey: 'topic:4', status: 'respawned' }),
        entry({ id: 'starting', topicId: 5, stableKey: 'topic:5', status: 'starting', queuedAt: new Date(NOW - 3 * H).toISOString() }),
      ],
      tombstones: [],
      ...over,
    };
  }

  it('lifts the persisted legacy pause, credits each waiting entry from its own anchor, and leaves terminal entries alone', () => {
    writeState(legacyState());
    const now = { ms: NOW };
    const { q, audits } = makeQueue(now);
    expect(q.start()).toBe(true);
    expect(q.isPaused()).toBe(false);
    expect(q.legacyLiftPending()).toBe(false);
    const byId = new Map(q.list().map((e) => [e.id, e]));
    expect(byId.get('early')!.frozenMs).toBe(9 * 24 * H);
    expect(byId.get('late')!.frozenMs).toBe(24 * H); // one day, not nine
    expect(byId.get('requeued')!.frozenMs).toBe(1000 + 2 * H);
    expect(byId.get('done')!.frozenMs).toBeUndefined();
    expect(byId.get('done')!.status).toBe('respawned');
    // `starting` is credited, then settled by reconcileStartingEntries as after a crash.
    expect(byId.get('starting')!.frozenMs).toBe(3 * H);
    expect(byId.get('starting')!.status).toBe('queued');
    expect(byId.get('starting')!.attempts).toBe(1);
    // No waiting entry is given up by age at the lift.
    expect(q.list().filter((e) => e.status.startsWith('gave-up'))).toHaveLength(0);
    const lifted = audits.filter((a) => a.event === 'legacy-emergency-pause-lifted');
    expect(lifted).toHaveLength(1);
    expect(lifted[0].waiting).toBe(4);
    const onDisk = JSON.parse(fs.readFileSync(statePath(), 'utf-8'));
    expect(onDisk.paused).toBe(false);
    expect(onDisk.pauseReason).toBeUndefined();
    q.stop();
    // Idempotent: a second acquire finds nothing to lift and audits nothing.
    const again = makeQueue(now);
    again.q.start();
    expect(again.audits.some((a) => a.event === 'legacy-emergency-pause-lifted')).toBe(false);
    again.q.stop();
  });

  it('never lifts a deliberate stop-all pause', () => {
    writeState(legacyState({ pauseReason: 'autonomous stop-all' }));
    const { q, audits } = makeQueue({ ms: NOW });
    q.start();
    expect(q.isPaused()).toBe(true);
    expect(q.pauseInfo().reason).toBe('autonomous stop-all');
    expect(audits.some((a) => a.event === 'legacy-emergency-pause-lifted')).toBe(false);
    q.stop();
  });

  it('a legacy pause upgraded by a stop-all ends as a stop-all pause and is not lifted', () => {
    const now = { ms: NOW };
    const first = makeQueue(now);
    first.q.start();
    first.q.pause(LEGACY_EMERGENCY_PAUSE_REASON);
    first.q.pause('autonomous stop-all');
    first.q.stop();
    const second = makeQueue(now);
    second.q.start();
    expect(second.q.isPaused()).toBe(true);
    expect(second.q.pauseInfo().reason).toBe('autonomous stop-all');
    second.q.stop();
  });

  it('an unparseable or future pausedAt gives zero credit and is audited', () => {
    writeState(legacyState({ pausedAt: new Date(NOW + 24 * H).toISOString() }));
    const { q, audits } = makeQueue({ ms: NOW });
    q.start();
    expect(q.isPaused()).toBe(false);
    expect(q.list().find((e) => e.id === 'early')!.frozenMs).toBe(0);
    expect(audits.some((a) => a.event === 'legacy-emergency-pause-unusable-pausedAt')).toBe(true);
    q.stop();
  });

  it('a failed lift write keeps the pause, holds draining and Layer 2, then credits each entry exactly once on retry', async () => {
    writeState(legacyState({
      entries: [
        entry({ id: 'active-run', topicId: 1, stableKey: 'topic:1', reason: 'age-limit (active autonomous run)', queuedAt: new Date(NOW - 2 * H).toISOString() }),
        entry({ id: 'late', topicId: 2, stableKey: 'topic:2', queuedAt: new Date(NOW - 24 * H).toISOString() }),
      ],
    }));
    const now = { ms: NOW };
    const { q, audits } = makeQueue(now);
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    expect(q.start()).toBe(true);
    rename.mockRestore();
    expect(q.isPaused()).toBe(true);
    expect(q.legacyLiftPending()).toBe(true);
    expect(audits.some((a) => a.event === 'legacy-emergency-pause-lifted')).toBe(false);

    const respawns: string[] = [];
    const drainerAudits: Array<Record<string, unknown>> = [];
    const deps: ResumeQueueDrainerDeps = {
      queue: q,
      pressureTier: () => 'normal',
      canSpawnSession: () => true,
      sessionCountOk: () => true,
      migrationInFlight: () => false,
      liveSessionForTopic: () => false,
      currentResumeUuid: () => null,
      topicOwnerElsewhere: () => false,
      topicBindingMatches: () => true,
      operatorStopSince: () => false,
      jobCheck: () => ({ ok: true }),
      pathExists: () => true,
      respawnTopic: async (e) => { respawns.push(e.id); return `respawned-${e.tmuxSession}`; },
      triggerJob: async () => 'triggered',
      spawnAliveAfterGrace: async () => true,
      notifyResumed: () => {},
      raiseAggregated: () => {},
      audit: (e) => drainerAudits.push(e),
      now: () => now.ms,
    };
    const drainer = new ResumeQueueDrainer(deps, {
      requiredCalmTicks: 0, staleEmergencyPauseAutoResumeMin: 0, autoResumeStalePause: true,
    });
    // Before the backoff is due: still initializing, Layer 2 does not unpause.
    expect((await drainer.tick()).blocked).toBe('initializing');
    expect(q.isPaused()).toBe(true);
    expect(respawns).toHaveLength(0);

    now.ms += 60_000; // first retry is due
    await drainer.tick();
    expect(q.legacyLiftPending()).toBe(false);
    expect(q.isPaused()).toBe(false);
    const byId = new Map(q.list().map((e) => [e.id, e]));
    // Credit computed at the successful write, once.
    expect(byId.get('late')!.frozenMs).toBe(now.ms - (NOW - 24 * H));
    expect(audits.filter((a) => a.event === 'legacy-emergency-pause-lifted')).toHaveLength(1);
    // Layer 2 never ran: the lift, not an automatic unpause, released the pause.
    expect(drainerAudits.some((a) => a.event === 'auto-resumed-stale-pause')).toBe(false);
    q.stop();
  });
});

// ── D1.3 reply text ──────────────────────────────────────────────────

describe('stop replies report scope separately from outcome (D1.3)', () => {
  it('killed and kill-failed carry the scope sentence; kill-failed still says the session is running', () => {
    expect(EMERGENCY_STOP_USER_MESSAGES.killed).toContain(EMERGENCY_STOP_SCOPE_SENTENCE);
    expect(EMERGENCY_STOP_USER_MESSAGES.killed).toMatch(/^Session terminated\./);
    expect(EMERGENCY_STOP_USER_MESSAGES['kill-failed']).toContain(EMERGENCY_STOP_SCOPE_SENTENCE);
    expect(EMERGENCY_STOP_USER_MESSAGES['kill-failed']).toMatch(/still running/);
    expect(EMERGENCY_STOP_USER_MESSAGES['no-session']).toBe('No active session to stop.');
    expect(emergencyStopUserMessage('s', true, 'stop')).toContain(EMERGENCY_STOP_SCOPE_SENTENCE);
  });

  it('names no whole-agent lever', () => {
    for (const msg of Object.values(EMERGENCY_STOP_USER_MESSAGES)) {
      expect(msg).not.toMatch(/stop-all|stop all|stop everything|\/autonomous/i);
    }
  });

  it('the unknown-outcome receipt carries the scope sentence only when asked', () => {
    expect(unverifiedStopReceipt('stop', true)).toContain(EMERGENCY_STOP_SCOPE_SENTENCE);
    expect(unverifiedStopReceipt('stop')).not.toContain(EMERGENCY_STOP_SCOPE_SENTENCE);
  });
});

// ── D1.3 liveness reconciler hardening ───────────────────────────────

describe('AutonomousLivenessReconciler future-dated run stop check (D1.3)', () => {
  const NOW = 5_000_000_000_000;
  function reconciler(over: { stopped?: Set<number>; global?: boolean; flagStop?: boolean }) {
    const calls: string[] = [];
    const deps = {
      now: () => NOW,
      // The flag-file/global arm: a stale flag is "older than" any future run,
      // so it would never hold a future-dated run on its own.
      operatorStoppedSince: (_t: number, since: string) => { calls.push(since); return over.flagStop === true; },
      topicHasOperatorStop: (t: number) => (over.stopped?.has(t) ?? false) || over.global === true,
    };
    const rec = new AutonomousLivenessReconciler(deps as never);
    const check = (topic: number, startedAtMs: number | null): boolean =>
      (rec as unknown as { operatorStoppedSinceRun: (t: number, s: number | null) => boolean }).operatorStoppedSinceRun(topic, startedAtMs);
    return { check, calls };
  }

  it('a future-dated run on a never-stopped topic is not held, even with an old flag present', () => {
    const { check, calls } = reconciler({ flagStop: true });
    expect(check(7, NOW + 3600_000)).toBe(false);
    expect(calls).toHaveLength(0); // the flag file age is never consulted for a future run
  });

  it('a future-dated run is held after a per-topic stop or a fresh global stop in this process', () => {
    expect(reconciler({ stopped: new Set([7]) }).check(7, NOW + 3600_000)).toBe(true);
    expect(reconciler({ global: true }).check(7, NOW + 3600_000)).toBe(true);
  });

  it('a past or missing started_at keeps today\'s check', () => {
    const { check, calls } = reconciler({ flagStop: true });
    expect(check(7, NOW - 1000)).toBe(true);
    expect(check(7, null)).toBe(true);
    expect(calls).toEqual([new Date(NOW - 1000).toISOString(), new Date(0).toISOString()]);
  });
});

// ── D1.5 server-polling adapter hooks ────────────────────────────────

describe('TelegramAdapter server-polling stop hooks (D1.5)', () => {
  const SESSION = 'echo-topic-4242-worker';
  let adapter: TelegramAdapter;
  let sent: string[];

  function textUpdate(topic: number, text: string, ageSec = 0) {
    return {
      update_id: 1,
      message: {
        message_id: 1,
        message_thread_id: topic,
        date: Math.floor(Date.now() / 1000) - ageSec,
        text,
        from: { id: 4242, first_name: 'Op', username: 'op' },
        chat: { id: -1001, type: 'supergroup' },
      },
    };
  }

  beforeEach(() => {
    sent = [];
    adapter = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 4242 } as never, tmpDir);
    adapter.sendToTopic = async (_topic: number, text: string) => { sent.push(text); };
    (adapter as unknown as { topicToSession: Map<number, string> }).topicToSession.set(4242, SESSION);
    adapter.onSentinelKillSession = () => true;
  });

  const receive = (u: unknown) => (adapter as unknown as { processUpdate: (u: unknown) => Promise<void> }).processUpdate(u);

  it('an unbound custody hook (the boot window) reports custody unknown, and the stop is still recorded', async () => {
    const recorded: number[] = [];
    adapter.onSentinelStopRecord = (t) => { recorded.push(t); };
    await receive(textUpdate(4242, '/stop'));
    expect(recorded).toEqual([4242]);
    expect(sent[0]).toContain('could not verify whether its queued work was cleared');
    expect(sent[0]).toContain(EMERGENCY_STOP_SCOPE_SENTENCE);
  });

  it('a custody hook answering false reports custody unknown; only an explicit true is clean', async () => {
    adapter.onSentinelStopCustody = () => false;
    await receive(textUpdate(4242, '/stop'));
    expect(sent[0]).toContain('could not verify whether its queued work was cleared');
  });

  it('a clean custody hook gives the plain terminated reply with the scope sentence', async () => {
    adapter.onSentinelStopCustody = () => true;
    await receive(textUpdate(4242, '/stop'));
    expect(sent[0]).toMatch(/^Session terminated\./);
    expect(sent[0]).not.toContain('could not verify');
    expect(sent[0]).toContain(EMERGENCY_STOP_SCOPE_SENTENCE);
  });

  it('a throwing recorder does not stop the cleanup', async () => {
    let cleaned = 0;
    adapter.onSentinelStopRecord = () => { throw new Error('recorder down'); };
    adapter.onSentinelStopCustody = () => { cleaned++; return true; };
    await receive(textUpdate(4242, '/stop'));
    expect(cleaned).toBe(1);
    expect(sent[0]).toMatch(/^Session terminated\./);
  });

  it('a refused (stale) stop records nothing and cleans nothing', async () => {
    const recorded: number[] = [];
    let cleaned = 0;
    adapter.onSentinelStopRecord = (t) => { recorded.push(t); };
    adapter.onSentinelStopCustody = () => { cleaned++; return true; };
    await receive(textUpdate(4242, '/stop', 121));
    expect(recorded).toEqual([]);
    expect(cleaned).toBe(0);
  });
});

// ── Source pins: removed pause calls, separated steps ───────────────

describe('source pins (D1.1 / D1.4 / D1.5)', () => {
  const root = path.join(__dirname, '..', '..', 'src');
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf-8');

  it('no stop path pauses the revival queue with the emergency reason', () => {
    for (const rel of ['server/routes.ts', 'commands/server.ts', 'server/AgentServer.ts']) {
      expect(read(rel), rel).not.toMatch(/resumeQueue\?\.pause\(\s*['"]message-sentinel emergency stop/);
    }
  });

  it('the Telegram forward branch records the stop OUTSIDE the custody guard and keeps cancel + withdraw inside', () => {
    const src = read('server/routes.ts');
    const recorder = src.indexOf('ctx.operatorStopRecorder?.(stopTopic)');
    const guard = src.indexOf('if (custodyKnown && stopTopic !== null) {');
    const cancel = src.indexOf('ctx.resumeQueue?.cancelByTopic(stopTopic)');
    const withdraw = src.indexOf('withdrawYieldSafetyCommitments(ctx.commitmentTracker, stopTopic)');
    expect(recorder).toBeGreaterThan(0);
    expect(guard).toBeGreaterThan(recorder);
    expect(cancel).toBeGreaterThan(guard);
    expect(withdraw).toBeGreaterThan(cancel);
    expect(src).toContain('const stopTopic = normalizeStopTopicId(topicId);');
  });

  it('server.ts binds the stop recorder before Telegram polling starts and above the adapter construction', () => {
    const src = read('commands/server.ts');
    const decl = src.indexOf("const recordOperatorStop: import('../messaging/wakeForMessage.js').StopRecorder =");
    const construct = src.indexOf("if (telegramTopology?.mode === 'server-polling' && telegramConfig) {");
    const bind = src.indexOf('telegram.onSentinelStopRecord = (topicId: number) => {');
    const start = src.indexOf('await telegram.start();');
    expect(decl).toBeGreaterThan(0);
    expect(decl).toBeLessThan(construct);
    expect(bind).toBeGreaterThan(construct);
    expect(bind).toBeLessThan(start);
    // The producer and the withdrawal share one key builder.
    expect(src).toContain('const externalKey = yieldSafetyCommitmentKey(entry.topicId);');
    expect(src).not.toContain('`yield-safety:${entry.stableKey}`');
  });
});

describe('stop reply when queued work could not be confirmed cleared (D1.3)', () => {
  it('adds the could-not-confirm sentence to no-session and not-stopped only when flagged', async () => {
    const { EmergencyStopOutcomeStore, QUEUE_CUSTODY_UNCONFIRMED_SENTENCE } = await import('../../src/messaging/EmergencyStopOutcomeStore.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmt2813-stop-reply-'));
    const store = new EmergencyStopOutcomeStore(dir);
    try {
      const cases: Array<[string, 'no-session' | 'not-stopped' | 'stopped', string | null, boolean, boolean]> = [
        ['k1', 'no-session', null, true, true],
        ['k2', 'not-stopped', 'sess', true, true],
        ['k3', 'no-session', null, false, false],
        ['k4', 'stopped', 'sess', true, false],
      ];
      for (const [key, outcome, sessionName, flagged, expectSentence] of cases) {
        store.reserve({ key, topicId: 2, messageId: key, original: '/stop', sessionName, sessionId: sessionName, judge: 'fast-path', startedAt: Date.now() });
        store.finish(key, outcome, Date.now());
        const stored = store.get(key)!;
        const sent: string[] = [];
        await store.acknowledge(flagged ? { ...stored, queueCustodyUnconfirmed: true } : stored, async (t) => { sent.push(t); return { ok: true }; });
        expect(sent).toHaveLength(1);
        expect(sent[0].includes(QUEUE_CUSTODY_UNCONFIRMED_SENTENCE)).toBe(expectSentence);
      }
    } finally {
      store.close();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/reaper-open-work-revival-d1.test.ts' });
    }
  });
});
