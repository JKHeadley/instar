// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier 3 — overdue-promise follow-through is ALIVE on the production path
 * (docs/specs/overdue-promise-follow-through.md).
 *
 * Real AgentServer, real server timer (CheckInReminderTicker), real
 * CommitmentTracker file store, real TelegramAdapter; only Telegram's HTTP
 * endpoint is stubbed. Nothing calls the pass route for the timer test: the
 * claim is that a promise whose own time passed reaches the person by itself,
 * exactly once, and an old backlog promise does not.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { PromiseBeacon } from '../../src/monitoring/PromiseBeacon.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { StateManager } from '../../src/core/StateManager.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'test-e2e-overdue-promise';
const TICK_MS = 1000;
const dirs: string[] = [];

afterEach(() => {
  vi.unstubAllGlobals();
  for (const d of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/overdue-promise-follow-through-alive.test.ts' });
  }
});

function makeHome() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'overdue-promise-e2e-'));
  dirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  return { tmpDir, stateDir };
}

function makeConfig(tmpDir: string, stateDir: string, checkInReminder: Record<string, unknown>): InstarConfig {
  return {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
    requestTimeoutMs: 10000, version: '0.0.0', developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
    messaging: [], monitoring: {}, updates: {},
    commitments: { checkInReminder: { tickIntervalMs: TICK_MS, ...checkInReminder } },
  } as unknown as InstarConfig;
}

function stubTelegramHttp() {
  const sends: Array<{ thread: unknown; text: string }> = [];
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
    if (!String(url).startsWith('https://api.telegram.org/')) return realFetch(url, init);
    if (String(url).endsWith('/sendMessage')) {
      const body = JSON.parse(String(init?.body));
      sends.push({ thread: body.message_thread_id, text: body.text });
    }
    return new Response(JSON.stringify({ ok: true, result: { message_id: sends.length + 1 } }), { status: 200 });
  }));
  return sends;
}

async function boot(config: InstarConfig, stateDir: string, telegram?: TelegramAdapter, ordersBridge?: object) {
  const events = new EventEmitter();
  const sendPromiseReport = vi.fn(async (): Promise<boolean> => true);
  const spawnSession = vi.fn();
  const tracker = new CommitmentTracker({ stateDir, liveConfig: () => config as never });
  tracker.start();
  const server = new AgentServer({
    config,
    messageRouter: { sendPromiseReport },
    sessionManager: { on: events.on.bind(events), memoryAudienceKind: () => 'owner', listRunningSessions: () => [], getSession: () => null, spawnSession, spawnInteractiveSession: spawnSession, isSessionAlive: () => false } as never,
    state: new StateManager(stateDir),
    ordersBridge,
    commitmentTracker: tracker,
    ...(telegram ? { telegram } : {}),
  } as never);
  await server.start();
  return { server, tracker, spawnSession, events, sendPromiseReport, stop: async () => { tracker.stop(); await server.stop(); } };
}

const promise = (tracker: CommitmentTracker, topicId: number, agentResponse: string, softDeadlineAt: string) =>
  tracker.record({
    type: 'one-time-action', userRequest: 'the scaling plan', agentResponse, topicId, source: 'agent',
    beaconEnabled: true, softDeadlineAt,
  } as never);

const until = async (cond: () => boolean, ms: number) => {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
  expect(cond()).toBe(true);
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A clock time three hours ahead in this machine's zone, e.g. "4:07 PM" — always inside the detector's horizon. */
const inThreeHours = () => new Date(Date.now() + 3 * 3600_000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

describe('overdue promise follow-through (feature is alive)', () => {
  it('the timer can pick up an app promise without a Telegram transport', async () => {
    const { tmpDir, stateDir } = makeHome();
    const key = 'app:abcdabcd-abcd-4abc-8abc-abcdabcdabcd';
    const transport = globalThis.fetch;
    vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) =>
      String(input).endsWith('/sessions?scope=pool')
        ? Promise.resolve(Response.json({ sessions: [], pool: { failed: [] } })) : transport(input, init));
    const startConversation = vi.fn(async () => ({ started: true, reason: 'started' }));
    const running = await boot(makeConfig(tmpDir, stateDir, { dryRun: false }), stateDir, undefined, {
      startConversation, pickupTarget: () => ({ session: () => null, stopped: () => false, standDown: () => null }),
    });
    try {
      const nextUpdateDueAt = new Date(Date.now() + 23 * 3600_000).toISOString();
      const c = running.tracker.record({
        type: 'one-time-action', userRequest: 'Study the clay.', agentResponse: 'Inspect the glaze.',
        sourceConversationKey: key, sourceVerified: true, source: 'agent', nextUpdateDueAt,
      } as never);
      await until(() => startConversation.mock.calls.length > 0, 8 * TICK_MS);
      await wait(2 * TICK_MS);
      expect(startConversation).toHaveBeenCalledTimes(1);
      expect(startConversation).toHaveBeenCalledWith(key, expect.stringContaining(nextUpdateDueAt), { since: c.createdAt });
    } finally { await running.stop(); }
  });

  it('the hourly sweep gives only the longest waiting topic a start with check-in reminders disabled', async () => {
    const { tmpDir, stateDir } = makeHome();
    const sends = stubTelegramHttp();
    const transport = globalThis.fetch;
    vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) =>
      String(input).endsWith('/sessions?scope=pool')
        ? Promise.resolve(Response.json({ sessions: [], pool: { failed: [] } }))
        : transport(input, init));
    const startConversation = vi.fn(async () => ({ started: true, reason: 'started' }));
    const telegram = new TelegramAdapter({ token: 't', chatId: '-1' } as never, stateDir);
    const running = await boot(makeConfig(tmpDir, stateDir, { enabled: false, tickEnabled: false }), stateDir, telegram, { startConversation });
    const standby = { holdsLease: () => false };
    const beacon = new PromiseBeacon({
      ...standby, stateDir, commitmentTracker: running.tracker, __dev_timerMultiplier: 1 / 3600,
      llmQueue: new LlmQueue({ maxDailyCents: 100 }), proxyCoordinator: new ProxyCoordinator(),
      getSessionForTopic: () => null, isSessionAlive: () => false, captureSessionOutput: () => '',
      sendMessage: async (thread, text) => { sends.push({ thread, text }); },
    });
    try {
      const old = new Date(Date.now() - 25 * 3600_000).toISOString();
      for (const topicId of [7, 8, 9, 10]) {
        const row = running.tracker.record({
          type: 'one-time-action', userRequest: 'Inspect a sample', agentResponse: `Check tray ${topicId}`,
          topicId, owner: 'agent', blockedOn: 'external', beaconEnabled: false,
        });
        await running.tracker.mutate(row.id, c => ({
          ...c, createdAt: topicId === 9 ? old : new Date(Date.now() - 48 * 3600_000).toISOString(),
          externalWaitHandedAt: topicId === 9 ? undefined : new Date(Date.now() - 24.5 * 3600_000).toISOString(),
        }));
      }
      beacon.start();
      await until(() => startConversation.mock.calls.length >= 1, 8 * TICK_MS);
      await wait(2 * TICK_MS);
      expect(startConversation).toHaveBeenCalledTimes(1);
      expect(startConversation).toHaveBeenCalledWith('telegram:9', expect.stringContaining('/probe'), { since: old });
      const picked = running.tracker.getActive().filter(c => c.promisePickups?.length);
      expect(picked).toHaveLength(1);
      expect(picked[0].externalWaitHandedAt).toBeTruthy();
      expect(sends).toEqual([]);
      expect(running.sendPromiseReport).not.toHaveBeenCalled();
    } finally {
      beacon.stop();
      await running.stop();
    }
  }, 25_000);

  it('the timer silently starts a session once for a next update without a beacon or session epoch', async () => {
    const { tmpDir, stateDir } = makeHome();
    const sends = stubTelegramHttp();
    const transport = globalThis.fetch;
    vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) =>
      String(input).endsWith('/sessions?scope=pool')
        ? Promise.resolve(Response.json({ sessions: [], pool: { failed: [] } }))
        : transport(input, init));
    const startConversation = vi.fn(async () => ({ started: true, reason: 'started' }));
    const telegram = new TelegramAdapter({ token: 't', chatId: '-1' } as never, stateDir);
    const running = await boot(makeConfig(tmpDir, stateDir, { dryRun: false }), stateDir, telegram, { startConversation });
    try {
      const nextUpdateDueAt = new Date(Date.now() + 23 * 3600_000).toISOString();
      const c = running.tracker.record({
        type: 'one-time-action', userRequest: 'Check the kiln.', agentResponse: 'Inspect the glaze.',
        topicId: 8, source: 'agent', beaconEnabled: false, nextUpdateDueAt,
      } as never);
      expect(c.sessionEpoch).toBeUndefined();
      await until(() => startConversation.mock.calls.length > 0, 8 * TICK_MS);
      await wait(2 * TICK_MS);
      expect(startConversation).toHaveBeenCalledTimes(1);
      expect(startConversation).toHaveBeenCalledWith('telegram:8', expect.stringContaining(nextUpdateDueAt), { since: c.createdAt });
      expect(sends).toEqual([]);
    } finally {
      await running.stop();
    }
  }, 25_000);

  it('the server timer tells the person once when a promised time passes; an old backlog promise is left alone; no session is spawned', async () => {
    const { tmpDir, stateDir } = makeHome();
    const sends = stubTelegramHttp();
    const config = makeConfig(tmpDir, stateDir, { dryRun: false });
    const telegram = new TelegramAdapter({ token: 't', chatId: '-1001' } as never, stateDir);
    const running = await boot(config, stateDir, telegram);

    const late = promise(running.tracker, 4242, 'Trial the Mac Mini as a third helper and tell you the run time.', new Date(Date.now() - 2 * 3600_000).toISOString());
    const backlog = promise(running.tracker, 4343, 'An old promise from last week.', new Date(Date.now() - 5 * 24 * 3600_000).toISOString());

    await until(() => !!running.tracker.get(late.id)?.lateNoticeFor, 6 * TICK_MS);
    const toTopic = sends.filter((s) => s.thread === 4242);
    expect(toTopic).toHaveLength(1);
    expect(toTopic[0].text).toContain('https://t.me/c/1/4242');
    expect(toTopic[0].text).toContain("That time has passed and it isn't marked done");
    expect(toTopic[0].text).toContain('Trial the Mac Mini');

    await wait(2.5 * TICK_MS);
    expect(sends.filter((s) => s.thread === 4242)).toHaveLength(1); // exactly once across ticks
    expect(sends.filter((s) => s.thread === 4343)).toHaveLength(0); // backlog before the epoch
    expect(running.tracker.get(backlog.id)?.lateNoticeFor).toBeUndefined();
    expect(running.spawnSession).not.toHaveBeenCalled(); // the handoff never starts a session
    expect(fs.existsSync(path.join(stateDir, 'state', 'late-notice-epoch.json'))).toBe(true);
    await running.stop();
  }, 25_000);

  it('dry-run (the fleet default) sends nothing, stamps nothing, and reports would-send', async () => {
    const { tmpDir, stateDir } = makeHome();
    const sends = stubTelegramHttp();
    const telegram = new TelegramAdapter({ token: 't', chatId: '-1001' } as never, stateDir);
    const running = await boot(makeConfig(tmpDir, stateDir, { tickEnabled: false }), stateDir, telegram);
    const late = promise(running.tracker, 4444, 'soak me', new Date(Date.now() - 3600_000).toISOString());
    const res = await request(running.server.getApp()).post('/commitments/check-in-reminder/pass').set({ Authorization: `Bearer ${AUTH}` }).send({});
    expect(res.status).toBe(200);
    expect(res.body.dryRun).toBe(true);
    expect(res.body.late).toMatchObject({ ran: true, wouldSendTopics: 1, topicsSent: 0 });
    expect(sends).toHaveLength(0);
    expect(running.tracker.get(late.id)?.lateNoticeFor).toBeUndefined();
    await running.stop();
  }, 15_000);

  it('POST /commitments returns dateMissing when the words name a time but no promised time is set, and the PATCH it suggests is accepted', async () => {
    const { tmpDir, stateDir } = makeHome();
    const running = await boot(makeConfig(tmpDir, stateDir, { tickEnabled: false }), stateDir);
    const app = running.server.getApp();
    const auth = { Authorization: `Bearer ${AUTH}` };
    const created = await request(app).post('/commitments').set(auth).send({
      type: 'one-time-action', userRequest: 'the scaling plan', agentResponse: `I'll have it done before ${inThreeHours()}.`,
      topicId: 4545, followThroughOptOutReason: 'test fixture',
    });
    expect(created.status).toBe(201);
    expect(created.body.dateMissing?.found).toMatch(/^before \d{1,2}:\d{2} (AM|PM)$/i);
    const iso = created.body.dateMissing.suggestedSoftDeadlineAt as string;
    const patched = await request(app).patch(`/commitments/${created.body.id}`).set(auth).send({ softDeadlineAt: iso });
    expect(patched.status).toBe(200);
    expect(patched.body.softDeadlineAt).toBe(iso);
    expect(patched.body.followThroughOptOutReason).toBeUndefined(); // a promised time IS follow-through
    await running.stop();
  }, 15_000);
});

it('a refused letter waits on disk and reaches the Chief after server restart without spawning', async () => {
  const { tmpDir, stateDir } = makeHome();
  const config = Object.assign(makeConfig(tmpDir, stateDir, { tickEnabled: false }), {
    followThrough: { chiefOfStaffConversation: 'telegram:6' },
  });
  const real = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => String(url).endsWith('/sessions?scope=pool')
    ? Promise.resolve(Response.json({ sessions: [{
      conversationRef: 'telegram:6', remote: true, machineId: 'peer', tmuxSession: 'garden',
    }] })) : real(url, init));
  const first = await boot(config, stateDir);
  const c = promise(first.tracker, 4, 'Count the saplings', new Date(Date.now() + 7200000).toISOString());
  try {
    first.sendPromiseReport.mockResolvedValue(false);
    first.events.emit('conversationEnded', { id: 'spring', telegramTopicId: 4, startedAt: 'morning' }, true);
    await until(() => first.sendPromiseReport.mock.calls.length === 1, 2000);
    expect(first.spawnSession).not.toHaveBeenCalled();
  } finally {
    await first.stop();
  }
  const next = await boot(config, stateDir);
  const realNow = Date.now;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 6 * 60_000);
  try {
    next.tracker.verify();
    await until(() => next.sendPromiseReport.mock.calls.length === 1, 2000);
    expect(next.sendPromiseReport).toHaveBeenCalledWith(expect.objectContaining({ session: 'garden' }),
      expect.any(String), expect.stringContaining(c.id));
    next.tracker.verify();
    expect(next.sendPromiseReport).toHaveBeenCalledTimes(1);
    expect(next.spawnSession).not.toHaveBeenCalled();
  } finally {
    clock.mockRestore();
    await next.stop();
  }
}, 25000);

it('a restart during the first day away preserves the end time and sends only after a day', async () => {
  const { tmpDir, stateDir } = makeHome();
  const config = Object.assign(makeConfig(tmpDir, stateDir, { tickEnabled: false }), {
    followThrough: { chiefOfStaffConversation: 'telegram:6' },
  });
  const real = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => String(url).endsWith('/sessions?scope=pool')
    ? Promise.resolve(Response.json({ sessions: [{
      conversationRef: 'telegram:6', remote: true, machineId: 'peer', tmuxSession: 'garden',
    }] })) : real(url, init));
  const first = await boot(config, stateDir);
  const c = promise(first.tracker, 4, 'Count the pots', new Date(Date.now() + 3 * 86400_000).toISOString());
  const at = Date.now();
  try {
    first.events.emit('conversationEnded', { id: 'summer', telegramTopicId: 4, endedAt: new Date(at).toISOString() }, false);
    expect(first.sendPromiseReport).not.toHaveBeenCalled();
  } finally {
    await first.stop();
  }
  const next = await boot(config, stateDir);
  const realNow = Date.now;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 12 * 3600_000);
  try {
    expect(next.tracker.get(c.id)?.endHandoff?.at).toBe(at);
    next.tracker.verify();
    await new Promise(resolve => setImmediate(resolve));
    expect(next.sendPromiseReport).not.toHaveBeenCalled();
    clock.mockImplementation(() => realNow() + 86400_000);
    next.tracker.verify();
    await until(() => next.sendPromiseReport.mock.calls.length === 1, 2000);
    expect(next.spawnSession).not.toHaveBeenCalled();
  } finally {
    clock.mockRestore();
    await next.stop();
  }
}, 25000);
