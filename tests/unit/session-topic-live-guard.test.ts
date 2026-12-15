// safe-fs-allow: test file — tmpdir fixtures only.

/**
 * One session per topic, and the live session cap.
 *
 * - SessionManager.liveSessionForTopic: the shared check both start paths use. It matches the
 *   running-session records on the topic id, never on the tmux name, and counts only a session
 *   that is alive.
 * - SessionManager.routeTargetForTopic: where an inbound topic message goes when a live session
 *   already serves the topic under a name the registry does not point at.
 * - createSpawnForTopic: the dashboard start refuses on the same check.
 * - SessionManager.setMaxSessions: the cap a running manager enforces changes without a restart.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SESSION_CAP_MAX, SESSION_CAP_MIN, isValidSessionCap } from '../../src/core/configuredMaxSessions.js';
import { createSpawnForTopic } from '../../src/core/dashboardTopicProfile.js';
import type { Session } from '../../src/core/types.js';

const TOPIC = 4711;
const OTHER_TOPIC = 4712;

let tmp: string;
let manager: SessionManager;
let records: Session[];
let live: Set<string>;
let probes: string[];
let starting: Set<string>;

function record(name: string, telegramTopicId?: number, startedAt: string = new Date().toISOString()): Session {
  return {
    id: randomUUID(), name, tmuxSession: `fixture-${name}`, status: 'running',
    startedAt, ...(telegramTopicId !== undefined ? { telegramTopicId } : {}),
  } as Session;
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-live-guard-'));
  fs.mkdirSync(path.join(tmp, '.instar'), { recursive: true });
  manager = new SessionManager({
    projectName: 'topic-live-guard', projectDir: tmp, maxSessions: 2, protectedSessions: [], completionPatterns: [],
    tmuxPath: '/unused/tmux', claudePath: '/unused/claude',
  } as ConstructorParameters<typeof SessionManager>[0], new StateManager(path.join(tmp, '.instar')));
  records = [];
  live = new Set();
  probes = [];
  starting = new Set();
  vi.spyOn(manager, 'listRunningSessions').mockImplementation(() => records);
  // A tmux session exists when its agent is alive, or while it is still starting.
  vi.spyOn(manager, 'tmuxSessionExists').mockImplementation((name: string) => live.has(name) || starting.has(name));
  vi.spyOn(manager, 'isSessionAlive').mockImplementation((name: string) => { probes.push(name); return live.has(name); });
  // The registered-path consistency check reads the cached record by tmux name.
  const state = (manager as unknown as { state: StateManager }).state;
  vi.spyOn(state, 'findSessionByTmux').mockImplementation((name: string) => records.find((r) => r.tmuxSession === name));
});

afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/session-topic-live-guard.test.ts' });
});

describe('SessionManager.liveSessionForTopic', () => {
  it('finds a live session for the topic under a name that has nothing to do with the topic', () => {
    const named = record('a-named-session', TOPIC);
    records.push(named);
    live.add(named.tmuxSession);
    expect(manager.liveSessionForTopic(TOPIC)).toBe(named);
  });

  it('a different topic is not blocked', () => {
    const named = record('a-named-session', TOPIC);
    records.push(named);
    live.add(named.tmuxSession);
    expect(manager.liveSessionForTopic(OTHER_TOPIC)).toBeNull();
  });

  it('a dead session for the topic does not block', () => {
    records.push(record('gone', TOPIC)); // a running record whose tmux session is not alive
    expect(manager.liveSessionForTopic(TOPIC)).toBeNull();
  });

  it('skips a dead record and returns the live one behind it', () => {
    const dead = record('gone', TOPIC);
    const alive = record('still-here', TOPIC);
    records.push(dead, alive);
    live.add(alive.tmuxSession);
    expect(manager.liveSessionForTopic(TOPIC)).toBe(alive);
  });

  it('a session with no topic never matches, and a name that looks like the topic does not either', () => {
    const untopiced = record(`topic-${TOPIC}`); // the name carries the number; the record has no topic id
    records.push(untopiced);
    live.add(untopiced.tmuxSession);
    expect(manager.liveSessionForTopic(TOPIC)).toBeNull();
  });

  it('`except` leaves the named session out', () => {
    const only = record('only', TOPIC);
    records.push(only);
    live.add(only.tmuxSession);
    expect(manager.liveSessionForTopic(TOPIC, only.tmuxSession)).toBeNull();
    expect(manager.liveSessionForTopic(TOPIC, 'fixture-some-other-name')).toBe(only);
  });

  it('a topic id that is not a whole number matches nothing', () => {
    const named = record('a-named-session', TOPIC);
    records.push(named);
    live.add(named.tmuxSession);
    expect(manager.liveSessionForTopic(Number.NaN)).toBeNull();
    expect(manager.liveSessionForTopic(TOPIC + 0.5)).toBeNull();
    expect(manager.liveSessionForTopic(String(TOPIC) as unknown as number)).toBeNull();
  });

  it('a session the spawn route started is seen through the topic registry, though its record has no topic id', () => {
    const headless = record('spawned-by-route'); // headless record: no telegramTopicId
    records.push(headless);
    live.add(headless.tmuxSession);
    vi.spyOn(manager, 'sessionNameForTopic').mockImplementation((t: number) => (t === TOPIC ? headless.tmuxSession : null));
    expect(manager.liveSessionForTopic(TOPIC)).toBe(headless);
    expect(manager.liveSessionForTopic(OTHER_TOPIC)).toBeNull();
    expect(manager.liveSessionForTopic(TOPIC, headless.tmuxSession)).toBeNull();
    live.delete(headless.tmuxSession);
    expect(manager.liveSessionForTopic(TOPIC)).toBeNull(); // a dead registry binding does not block
  });

  it('probes only sessions recorded for this topic', () => {
    const mine = record('mine', TOPIC);
    const other = record('other', OTHER_TOPIC);
    const none = record('none');
    records.push(other, none, mine);
    live.add(mine.tmuxSession); live.add(other.tmuxSession); live.add(none.tmuxSession);
    manager.liveSessionForTopic(TOPIC);
    expect(probes).toEqual([mine.tmuxSession]);
  });
});

describe('SessionManager.liveSessionForTopic ignores job and helper sessions', () => {
  it('a live job or headless session stamped with the topic does not count as serving it', () => {
    const job = { ...record('a-job', TOPIC), jobSlug: 'some-job' } as Session;
    const helper = { ...record('a-helper', TOPIC), launchLane: 'headless' } as Session;
    records.push(job, helper);
    live.add(job.tmuxSession); live.add(helper.tmuxSession);
    expect(manager.liveSessionForTopic(TOPIC)).toBeNull();
  });
});

describe('SessionManager.routeTargetForTopic (the topic-message path)', () => {
  it('no registered session and a live one under another name: the message goes to the live one', () => {
    const named = record('a-named-session', TOPIC);
    records.push(named);
    live.add(named.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, null)).toEqual({ session: named.tmuxSession, rebound: true });
    expect(manager.routeTargetForTopic(TOPIC, undefined)).toEqual({ session: named.tmuxSession, rebound: true });
  });

  it('the registry points at a dead session and a newer live one serves the topic: the message goes to the live one', () => {
    const dead = record('registered-but-gone', TOPIC, '2026-12-14T10:00:00.000Z');
    const alive = record('a-named-session', TOPIC, '2026-12-14T10:05:00.000Z');
    records.push(dead, alive);
    live.add(alive.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, dead.tmuxSession)).toEqual({ session: alive.tmuxSession, rebound: true });
  });

  it('the registered session is alive: it stays the target even when a second live session exists', () => {
    const registered = record('registered', TOPIC);
    const second = record('second', TOPIC);
    records.push(registered, second);
    live.add(registered.tmuxSession); live.add(second.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, registered.tmuxSession)).toEqual({ session: registered.tmuxSession, rebound: false });
  });

  it('nothing live for the topic: the registered name comes back unchanged (the caller respawns or starts)', () => {
    const dead = record('registered-but-gone', TOPIC);
    records.push(dead);
    expect(manager.routeTargetForTopic(TOPIC, dead.tmuxSession)).toEqual({ session: dead.tmuxSession, rebound: false });
    expect(manager.routeTargetForTopic(TOPIC, null)).toEqual({ session: null, rebound: false });
  });

  it('a live session for a different topic is never a target', () => {
    const other = record('other', OTHER_TOPIC);
    records.push(other);
    live.add(other.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, null)).toEqual({ session: null, rebound: false });
  });

  it('the ordinary case: one liveness check of the registered session and no roster scan', () => {
    const registered = record('registered', TOPIC);
    records.push(registered, record('a', OTHER_TOPIC), record('b'));
    live.add(registered.tmuxSession);
    const roster = vi.mocked(manager.listRunningSessions);
    roster.mockClear();
    expect(manager.routeTargetForTopic(TOPIC, registered.tmuxSession)).toEqual({ session: registered.tmuxSession, rebound: false });
    expect(probes).toEqual([registered.tmuxSession]);
    expect(roster).not.toHaveBeenCalled();
  });

  it('a swap mid-start: the registered session exists but its agent is not running yet, so it keeps the message', () => {
    const fresh = record('swapped-in', TOPIC, '2026-12-14T10:05:00.000Z');
    const old = record('being-ended', TOPIC, '2026-12-14T10:00:00.000Z');
    records.push(fresh, old);
    starting.add(fresh.tmuxSession); live.add(old.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, fresh.tmuxSession)).toEqual({ session: fresh.tmuxSession, rebound: false });
  });

  it('a live session that started before the registered one is never chosen (in a swap it is the one being ended)', () => {
    const fresh = record('swapped-in', TOPIC, '2026-12-14T10:05:00.000Z');
    const old = record('being-ended', TOPIC, '2026-12-14T10:00:00.000Z');
    records.push(fresh, old);
    live.add(old.tmuxSession); // the registered one died outright: no tmux session at all
    expect(manager.routeTargetForTopic(TOPIC, fresh.tmuxSession)).toEqual({ session: fresh.tmuxSession, rebound: false });
  });

  // Registered-path consistency (security review, 14 Dec): the registered name is checked
  // against its own record before delivery, on both sides of the line.
  it('a live registered session stamped for ANOTHER topic does not get the message; a live one for this topic does', () => {
    const crossed = record('crossed', OTHER_TOPIC);
    const own = record('own', TOPIC);
    records.push(crossed, own);
    live.add(crossed.tmuxSession); live.add(own.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, crossed.tmuxSession)).toEqual({ session: own.tmuxSession, rebound: true });
  });

  it('a registered session stamped for another topic, with nothing live for this one: no target (the caller starts one)', () => {
    const crossed = record('crossed', OTHER_TOPIC);
    records.push(crossed);
    live.add(crossed.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, crossed.tmuxSession)).toEqual({ session: null, rebound: false });
  });

  it('a registered session for another topic that is only starting is not kept either', () => {
    const crossed = record('crossed', OTHER_TOPIC);
    records.push(crossed);
    starting.add(crossed.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, crossed.tmuxSession)).toEqual({ session: null, rebound: false });
  });

  it('a registered scheduled job run never takes the topic message', () => {
    const job = { ...record('nightly'), jobSlug: 'nightly-job', triggeredBy: 'scheduler:cron' } as Session;
    records.push(job);
    live.add(job.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, job.tmuxSession)).toEqual({ session: null, rebound: false });
  });

  it('a registered session with NO topic stamp keeps its messages: one still starting, and one the spawn route started (job name, headless)', () => {
    const startingUp = record('starting-up');
    records.push(startingUp);
    starting.add(startingUp.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, startingUp.tmuxSession)).toEqual({ session: startingUp.tmuxSession, rebound: false });
    const spawned = { ...record('spawned'), jobSlug: 'asked-for-work', launchLane: 'headless', triggeredBy: 'api' } as Session;
    records.push(spawned);
    live.add(spawned.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, spawned.tmuxSession)).toEqual({ session: spawned.tmuxSession, rebound: false });
  });

  it('a registered name with no record at all (still being written) keeps its messages', () => {
    live.add('fixture-unrecorded');
    expect(manager.routeTargetForTopic(TOPIC, 'fixture-unrecorded')).toEqual({ session: 'fixture-unrecorded', rebound: false });
  });

  it('a finished record that reused the name does not count against a live registered session', () => {
    const old = { ...record('reused', OTHER_TOPIC), status: 'completed' } as Session;
    records.push(old);
    live.add(old.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, old.tmuxSession)).toEqual({ session: old.tmuxSession, rebound: false });
  });

  it('a job or headless session stamped with the topic never takes its messages', () => {
    const job = { ...record('a-job', TOPIC), jobSlug: 'some-job' } as Session;
    const headless = { ...record('a-helper', TOPIC), launchLane: 'headless' } as Session;
    records.push(job, headless);
    live.add(job.tmuxSession); live.add(headless.tmuxSession);
    expect(manager.routeTargetForTopic(TOPIC, null)).toEqual({ session: null, rebound: false });
  });
});

describe('createSpawnForTopic refuses when a live session already serves the topic', () => {
  function guard() {
    const held = new Map<number, string>();
    let n = 0;
    return {
      has: (t: number) => held.has(t),
      add: (t: number) => { const tok = `t${++n}`; held.set(t, tok); return tok; },
      clear: (t: number, tok: string) => { if (held.get(t) === tok) held.delete(t); },
    };
  }
  function adapter(mapped: Record<number, string> = {}) {
    const registered: Array<[number, string, string | undefined]> = [];
    return {
      registered,
      getSessionForTopic: (t: number) => mapped[t] ?? null,
      registerTopicSession: (t: number, s: string, name?: string) => { registered.push([t, s, name]); },
    };
  }

  it('two starts for one topic: the second refuses; a different topic still starts', async () => {
    const g = guard();
    const t = adapter(); // the adapter's mapping stays empty: the registry never learned the first name
    const started: Array<[number, string]> = [];
    const start = createSpawnForTopic({
      guard: () => g,
      telegram: () => t,
      isSessionAlive: (name) => manager.isSessionAlive(name),
      liveSessionForTopic: (topicId) => manager.liveSessionForTopic(topicId)?.tmuxSession ?? null,
      spawn: async (topicId, name) => {
        const session = record(name, topicId);
        records.push(session);
        live.add(session.tmuxSession);
        started.push([topicId, session.tmuxSession]);
        return session.tmuxSession;
      },
    });

    expect(await start(TOPIC, 'first')).toEqual({ ok: true, session: 'fixture-first', registered: true });
    expect(await start(TOPIC, 'second-name')).toEqual({ ok: false, code: 'topic-has-session' });
    expect(await start(OTHER_TOPIC, 'neighbour')).toEqual({ ok: true, session: 'fixture-neighbour', registered: true });
    expect(started).toEqual([[TOPIC, 'fixture-first'], [OTHER_TOPIC, 'fixture-neighbour']]);
  });

  it('a dead session for the topic does not block the start', async () => {
    const g = guard();
    const t = adapter();
    records.push(record('gone', TOPIC)); // recorded as running, not alive
    const start = createSpawnForTopic({
      guard: () => g,
      telegram: () => t,
      isSessionAlive: (name) => manager.isSessionAlive(name),
      liveSessionForTopic: (topicId) => manager.liveSessionForTopic(topicId)?.tmuxSession ?? null,
      spawn: async () => 'fixture-fresh',
    });
    expect(await start(TOPIC, 'fresh')).toEqual({ ok: true, session: 'fixture-fresh', registered: true });
    expect(t.registered).toEqual([[TOPIC, 'fixture-fresh', 'fresh']]);
  });

  it('without the check wired, behaviour is what it was', async () => {
    const g = guard();
    const start = createSpawnForTopic({ guard: () => g, telegram: () => adapter(), spawn: async () => 'fixture-plain' });
    expect(await start(TOPIC, 'plain')).toEqual({ ok: true, session: 'fixture-plain', registered: true });
  });
});

describe('SessionManager.setMaxSessions', () => {
  type LaunchBoundary = { spawnSessionInternal(options: Parameters<SessionManager['spawnSession']>[0]): Promise<Session> };

  it('the next spawn obeys a lowered cap, and a raised cap admits it again, with no new manager', async () => {
    const launch = vi.spyOn(manager as unknown as LaunchBoundary, 'spawnSessionInternal').mockResolvedValue(record('worker'));
    records.push(record('occupied'));
    const options = { name: 'worker', prompt: 'Check the fixture.' };

    await manager.spawnSession(options); // cap 2, one running: admitted
    expect(launch).toHaveBeenCalledTimes(1);

    manager.setMaxSessions(1);
    expect(manager.getMaxSessions()).toBe(1);
    await expect(manager.spawnSession(options)).rejects.toMatchObject({ code: 'session-capacity-refused', running: 1, limit: 1 });
    expect(launch).toHaveBeenCalledTimes(1);

    manager.setMaxSessions(3);
    await manager.spawnSession(options);
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('the absolute cap (three times the cap) follows the new number', () => {
    records.push(record('a'), record('b'), record('c'));
    expect(manager.interactiveSpawnCapacity()).toEqual({ ok: true }); // cap 2: absolute 6
    manager.setMaxSessions(1); // absolute 3
    expect(manager.interactiveSpawnCapacity()).toMatchObject({ ok: false });
    manager.setMaxSessions(2);
    expect(manager.interactiveSpawnCapacity()).toEqual({ ok: true });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, SESSION_CAP_MAX + 1, '3', null, undefined])(
    'refuses %j and keeps the cap it had',
    (value) => {
      expect(() => manager.setMaxSessions(value as number)).toThrow(RangeError);
      expect(manager.getMaxSessions()).toBe(2);
    },
  );

  it('accepts both ends of the range', () => {
    expect(isValidSessionCap(SESSION_CAP_MIN)).toBe(true);
    expect(isValidSessionCap(SESSION_CAP_MAX)).toBe(true);
    expect(isValidSessionCap(SESSION_CAP_MIN - 1)).toBe(false);
    manager.setMaxSessions(SESSION_CAP_MAX);
    expect(manager.getMaxSessions()).toBe(SESSION_CAP_MAX);
  });
});
