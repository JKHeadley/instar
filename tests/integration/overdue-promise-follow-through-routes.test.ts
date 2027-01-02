// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier 2 — overdue-promise follow-through through the full HTTP pipeline
 * (docs/specs/overdue-promise-follow-through.md). The real router with a real
 * CommitmentTracker and a fake Telegram transport + session manager.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SessionOwnershipRegistry } from '../../src/core/SessionOwnershipRegistry.js';
import { EventEmitter } from 'node:events';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import { PromiseBeacon } from '../../src/monitoring/PromiseBeacon.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** A clock time three hours ahead in this machine's zone, e.g. "4:07 PM" — always inside the detector's horizon. */
const inThreeHours = () => new Date(Date.now() + 3 * 3600_000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

describe('overdue promise follow-through — routes', () => {
  let events: EventEmitter;
  let sendReport: ReturnType<typeof vi.fn>;
  let hidden: Set<number>;
  let destination: number | null;
  let cardFor: ReturnType<typeof vi.fn>;
  let owner: string | null;
  let homeOnline: boolean;
  let sleeping: boolean;
  let truncated: string[];
  let projectOnline: boolean;
  let returned: boolean;
  let boardOn: boolean;
  let dir: string;
  let tracker: CommitmentTracker;
  let url: string;
  let close: () => Promise<void>;
  let sends: Array<{ topicId: number; text: string }>;
  let injected: Array<{ session: string; text: string }>;
  let onTopicMessage: ReturnType<typeof vi.fn>;

  let context: Record<string, unknown>;
  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'overdue-promise-int-'));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ authToken: 'test', commitments: { checkInReminder: { enabled: true, dryRun: false } } }));
    const liveConfig = new LiveConfig(dir);
    tracker = new CommitmentTracker({ stateDir: dir, liveConfig });
    sends = []; injected = [];
    onTopicMessage = vi.fn();
    const telegram = {
      sendToTopic: vi.fn(async (topicId: number, text: string) => { sends.push({ topicId, text }); return { message_id: sends.length }; }),
      getSessionForTopic: (topicId: number) => (topicId === 7 ? 'echo-topic-7' : null),
      onTopicMessage,
      createAttentionItem: vi.fn(async () => undefined),
    };
    events = new EventEmitter();
    hidden = new Set();
    cardFor = vi.fn(() => 'card');
    destination = 8;
    owner = 'home';
    sleeping = true;
    truncated = [];
    projectOnline = true;
    homeOnline = true;
    returned = false;
    boardOn = false;
    sendReport = vi.fn(async () => true);
    const sessionManager = {
      on: events.on.bind(events),
      memoryAudienceKind: ({ telegramTopicId }: { telegramTopicId: number }) => hidden.has(telegramTopicId) ? 'place' : 'owner',
      isSessionAlive: (s: string) => s === 'echo-topic-7',
      injectPasteNotificationObserved: vi.fn(async (session: string, text: string) => { injected.push({ session, text }); return { state: 'submitted' }; }),
    };
    const app = express();
    app.use(express.json());
    const ctx: any = {
      messageRouter: { sendPromiseReport: sendReport },
      sessionOwnershipRegistry: new SessionOwnershipRegistry({
        store: { read: () => owner === null ? null : owner === 'released'
          ? { status: 'released', ownerMachineId: 'former' } : { status: 'owned', ownerMachineId: owner } },
      } as never),
      state: { get: (key: string) => key === 'chief-of-staff-topic' && destination ? 6 : undefined },
      // Only the hand-over cases have a board. This stand-in cannot answer the promise route.
      workBoard: () => !boardOn ? null : ({ gate: { cardFor }, svc: { view: () => ({ card: { created: true, projectKey: destination ? 'telegram:' + destination : null } }) } }),
      commitmentTracker: tracker,
      telegram,
      sessionManager,
      liveConfig,
      config: { authToken: 'test', stateDir: dir, port: 0, commitments: { checkInReminder: { enabled: true, dryRun: false } } },
      stateDir: dir,
    };
    context = ctx;
    app.use(createRoutes(ctx));
    await new Promise<void>((resolve) => {
      const srv = app.listen(0, () => {
        url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
        close = () => new Promise<void>((r) => srv.close(() => r()));
        resolve();
      });
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/overdue-promise-follow-through-routes.test.ts' });
  });

  const api = async (p: string, init?: RequestInit) => {
    const res = await fetch(url + p, { ...init, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test', ...(init?.headers ?? {}) } });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const promise = (topicId: number, agentResponse: string, minutesAgo: number, requesterIsOwner = true) => tracker.record({
    sessionEpoch: 'before-restart', requesterIsOwner,
    type: 'one-time-action', userRequest: 'x', agentResponse, topicId, source: 'agent',
    beaconEnabled: true, softDeadlineAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  } as never);

  const externalBeacon = () => new PromiseBeacon({
    stateDir: dir, commitmentTracker: tracker, userOutputEnabled: true,
    llmQueue: new LlmQueue({ maxDailyCents: 100 }), proxyCoordinator: new ProxyCoordinator(),
    getSessionForTopic: () => null, isSessionAlive: () => false, captureSessionOutput: () => '',
    sendMessage: async (topicId, text) => { sends.push({ topicId, text }); },
  });

  const outside = async (topicId: number) => {
    const c = tracker.record({
      topicId, type: 'one-time-action', userRequest: 'Check the seedlings', agentResponse: 'Inspect the tray',
      owner: 'agent', blockedOn: 'external', beaconEnabled: false,
    });
    return tracker.mutate(c.id, row => ({ ...row, createdAt: new Date(Date.now() - 25 * 3600_000).toISOString() }));
  };

  it('keeps an undated wait closed after history expires and releases it on a live replacement', async () => {
    const wait = await outside(8);
    const { records, startConversation, mark } = await closeGarden();
    records.length = 0;
    const beacon = externalBeacon();
    await beacon.sweepExternalBlocks();
    expect(startConversation).not.toHaveBeenCalled();
    expect(tracker.get(wait.id)?.pickupEndedByHand).toBe(mark());
    Object.assign(context.telegram as object, { getSessionForTopic: () => 'new-garden' });
    Object.assign(context.sessionManager as object, { isSessionAlive: () => true });
    await beacon.sweepExternalBlocks();
    expect(tracker.get(wait.id)?.pickupEndedByHand).toBeNull();
    expect(injected).toHaveLength(1);
    expect(startConversation).not.toHaveBeenCalled();
  });

  it('sends a live peer the wait again after refusal and records only acceptance', async () => {
    const wait = await outside(9);
    const { pool, send, startConversation } = await closeGarden();
    pool.mockImplementation(() => Response.json({ pool: { failed: [] }, sessions: [
      { telegramTopicId: 9, conversationRef: 'telegram:9', tmuxSession: 'tray', remote: true, machineId: 'south' },
    ] }));
    send.mockResolvedValueOnce({ phase: 'failed' }).mockResolvedValue({ phase: 'delivered' });
    const beacon = externalBeacon();
    await beacon.sweepExternalBlocks();
    expect(tracker.get(wait.id)?.externalWaitHandedAt).toBeUndefined();
    await beacon.sweepExternalBlocks();
    await beacon.sweepExternalBlocks();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ machine: 'south', session: 'tray' }),
      'handoff', 'high', expect.any(String), expect.stringContaining('/' + wait.id + '/probe'));
    expect(tracker.get(wait.id)?.externalWaitHandedAt).toBeTruthy();
    expect(startConversation).not.toHaveBeenCalled();
    expect(sends).toEqual([]);
  });

  it('releases the wait reservation on a thrown start and protects the remaining dated starts', async () => {
    const wait = await outside(9);
    const { startConversation, c } = await closeGarden();
    const now = Date.now();
    const recent = { day: new Date(now).toISOString().slice(0, 10), at: now };
    await tracker.mutate(c.id, row => ({ ...row, promisePickups: [recent] }));
    const beacon = externalBeacon();
    await beacon.sweepExternalBlocks();
    expect(startConversation).not.toHaveBeenCalled();
    await tracker.mutate(c.id, row => ({ ...row, promisePickups: [] }));
    startConversation.mockRejectedValueOnce(new Error('start unavailable'));
    await beacon.sweepExternalBlocks();
    expect(startConversation).toHaveBeenCalledTimes(1);
    expect(tracker.externalStartPending).toBe(false);
    expect(tracker.get(wait.id)?.externalWaitHandedAt).toBeUndefined();
    vi.spyOn(tracker, 'mutate').mockRejectedValueOnce(new Error('receipt unavailable'));
    await beacon.sweepExternalBlocks();
    expect(startConversation).toHaveBeenCalledTimes(2);
    expect(tracker.externalStartPending).toBe(false);
    expect(tracker.get(wait.id)?.externalWaitHandedAt).toBeUndefined();
    await beacon.sweepExternalBlocks();
    expect(tracker.externalStartPending).toBe(false);
    expect(tracker.get(wait.id)?.promisePickups).toHaveLength(1);
  });

  it('returns a wait to the live session only after pauses and stops lift and honors the probe route', async () => {
    context.state = { get: () => undefined, listSessions: () => [] };
    let paused = true;
    let stopped = false;
    context.chiefOfStaffLoop = { isOwnerPaused: () => paused };
    context.promiseStopHolds = () => stopped;
    const startConversation = vi.fn(async () => ({ started: true }));
    context.ordersBridge = { startConversation };
    const c = tracker.record({
      topicId: 7, type: 'one-time-action', userRequest: 'Check the glaze', agentResponse: 'Read the display',
      owner: 'agent', blockedOn: 'external',
    });
    const old = new Date(Date.now() - 25 * 3600_000).toISOString();
    await tracker.mutate(c.id, row => ({ ...row, createdAt: old }));
    const beacon = externalBeacon();
    await beacon.sweepExternalBlocks();
    paused = false;
    stopped = true;
    await beacon.sweepExternalBlocks();
    expect(injected).toEqual([]);
    stopped = false;
    const probe = await api(`/commitments/${c.id}/probe`, {
      method: 'POST', body: JSON.stringify({ checked: 'display', readinessSignal: 'cooling' }),
    });
    expect(probe.status).toBe(200);
    await beacon.sweepExternalBlocks();
    expect(injected).toEqual([]);
    await tracker.mutate(c.id, row => ({ ...row, lastProbe: { ...row.lastProbe!, at: old } }));
    await beacon.sweepExternalBlocks();
    expect(injected).toHaveLength(1);
    expect(injected[0].text).toContain(c.id);
    expect(startConversation).not.toHaveBeenCalled();
    expect(onTopicMessage).not.toHaveBeenCalled();
    expect(sends).toEqual([]);
  });

  it('a sleeping peer permits pickup only when the owner answers and a replacement session stays live', async () => {
    const startConversation = vi.fn(async () => ({ started: true }));
    const send = vi.fn(async () => ({ phase: 'delivered' }));
    context.ordersBridge = { startConversation };
    context.meshSelfId = 'east';
    let owner = 'west';
    let pruned = false;
    context.sessionOwnershipRegistry = { ownerOf: () => owner };
    context.chiefOfStaffLoop = { isOwnerPaused: (key: string) => key === 'telegram:3' };
    context.messageRouter = { forceLocalSender: (from: unknown) => from, send };
    context.state = {
      get: (key: string) => key === 'chief-of-staff-topic' ? 5 : undefined,
      listSessions: () => pruned ? [] : [{ telegramTopicId: 4, tmuxSession: 'old', startedAt: new Date().toISOString(), endedReason: 'operator-kill' }],
    };
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      if (!String(input).endsWith('/sessions?scope=pool')) return realFetch(input, init);
      return Response.json({
        pool: { failed: [{ machineId: 'west' }] },
        sessions: [
          { conversationRef: 'telegram:2', tmuxSession: 'replacement', machineId: 'east' },
          { conversationRef: 'telegram:5', tmuxSession: 'chief' },
        ],
      });
    });
    for (const topicId of [2, 3, 4, 6]) tracker.record({
      type: 'one-time-action', userRequest: `Sample ${topicId}`, agentResponse: `Inspect sample ${topicId}.`,
      topicId, ownerMachineId: 'east', source: 'agent', hardDeadlineAt: new Date(Date.now() + 3600_000).toISOString(),
    } as never);
    const run = async () => expect((await api('/commitments/check-in-reminder/pass', { method: 'POST', body: '{}' })).status).toBe(200);
    await run();
    expect(startConversation).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'handoff', 'high',
      expect.any(String), expect.stringContaining('ended by hand. Leave it ended'));
    pruned = true;
    owner = 'east';
    await run();
    await run();
    expect(startConversation).toHaveBeenCalledTimes(1);
    expect(startConversation).toHaveBeenCalledWith('telegram:6', expect.stringContaining('Inspect sample 6.'), expect.anything());
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ session: 'chief' }),
      'handoff', 'high', expect.any(String), expect.stringContaining('telegram:3'));
    expect(sends).toEqual([]);
    expect(onTopicMessage).not.toHaveBeenCalled();
  });

  it('the pass starts verified app and Slack promises once and sends one internal letter for stops', async () => {
    const thread = 'slack:TDEMO:CDEMO:' + '1'.repeat(10) + '.' + '2'.repeat(6);
    const keys = ['app:abcdabcd-abcd-4abc-8abc-abcdabcdabcd', 'slack:TDEMO:CDEMO', thread];
    const removed = 'slack:TDEMO:CGONE';
    const startConversation = vi.fn(async (_key: string, _brief: string) => ({ started: true }));
    const send = vi.fn(async (..._args: unknown[]) => ({ delivered: true }));
    let stopped = true;
    context.ordersBridge = {
      startConversation,
      pickupTarget: ({ ref }: { ref: string }) => ref === removed ? null : {
        session: () => null, standDown: () => null, stopped: () => stopped,
      },
    };
    context.messageRouter = { forceLocalSender: (from: unknown) => from, send };
    const transport = globalThis.fetch;
    vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) =>
      String(input).endsWith('/sessions?scope=pool') ? Promise.resolve(Response.json({
        sessions: [{ conversationRef: 'telegram:6', tmuxSession: 'chief' }], pool: { failed: [] },
      })) : transport(input, init));
    const due = new Date(Date.now() + 23 * 3600_000).toISOString();
    for (const sourceConversationKey of [...keys, removed, 'slack:TDEMO:CUNVERIFIED']) {
      tracker.record({
        type: 'one-time-action', source: 'agent', userRequest: 'Study the clay.', agentResponse: 'Weigh ' + sourceConversationKey,
        sourceConversationKey, sourceVerified: !sourceConversationKey.endsWith('CUNVERIFIED'), nextUpdateDueAt: due,
      } as never);
    }
    const run = async () => expect((await api('/commitments/check-in-reminder/pass', { method: 'POST', body: '{}' })).body.errors).toEqual([]);
    await run();
    await run();
    expect(send).toHaveBeenCalledTimes(1);
    const letter = String(send.mock.calls[0][5]);
    for (const key of keys) expect(letter).toContain('in ' + key + ' is due');
    expect(letter).not.toMatch(/CGONE|CUNVERIFIED|Weigh/);
    expect(letter.split('Its conversation cannot be started or named here.')).toHaveLength(3);
    expect(startConversation).not.toHaveBeenCalled();
    stopped = false;
    await run();
    await run();
    expect(startConversation.mock.calls.map(([key]) => key).sort()).toEqual([...keys].sort());
    for (const [, brief] of startConversation.mock.calls) expect(brief).toContain(due);
    expect(sends).toEqual([]);
  });

  it('closing an app or Slack session retains the marker after its channel mapping disappears', async () => {
    const app = 'app:abcdabcd-abcd-4abc-8abc-abcdabcdabcd';
    const slack = 'slack:TDEMO:CDEMO';
    let current = '';
    const registry = {
      resolve: () => ({ platform: 'app', conversationKey: app.slice(4) }),
      resolveByKey: () => ({ platform: 'slack', key: slack }),
    };
    context.appConversations = { deps: { registry }, channels: { getChannelForSession: () => current === app ? '-4' : null } };
    context.slack = { getChannelForSession: () => current === slack ? 'CDEMO' : null };
    context.state = { getSession: () => ({ id: 'kiln', tmuxSession: 'kiln' }) };
    context.terminateSessionAuthority = async () => { current = ''; return { terminated: true }; };
    for (const key of [app, slack]) {
      current = key;
      const c = tracker.record({
        type: 'one-time-action', source: 'agent', userRequest: 'Check the kiln.', agentResponse: 'Inspect ' + key,
        sourceConversationKey: key, sourceVerified: true, nextUpdateDueAt: new Date(Date.now() + 3600_000).toISOString(),
      } as never);
      expect((await api('/sessions/kiln', { method: 'DELETE' })).status).toBe(200);
      await vi.waitFor(() => expect(tracker.get(c.id)?.pickupEndedByHand).toEqual(expect.any(Number)));
    }
  });

  async function closeGarden(overdue = false) {
    const startConversation = vi.fn(async () => ({ started: true }));
    const send = vi.fn();
    const pool = vi.fn(() => Response.json({ pool: { failed: [] }, sessions: [] }));
    const messages: Array<{ fromUser: boolean; timestamp: string; forwarded?: boolean; teamPhone?: string }> = [];
    const records: Array<{ telegramTopicId: number; startedAt: string; tmuxSession: string }> = [];
    Object.assign(context.telegram as object, { getTopicHistory: () => messages });
    context.ordersBridge = { startConversation };
    context.messageRouter = { forceLocalSender: (from: unknown) => from, send };
    context.terminateSessionAuthority = async () => ({ terminated: true });
    context.state = {
      get: () => undefined, listSessions: () => records,
      getSession: () => ({ id: 'garden', tmuxSession: 'garden', telegramTopicId: 8 }),
    };
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) =>
      String(input).endsWith('/sessions?scope=pool') ? pool() : realFetch(input, init));
    const sample = {
      type: 'one-time-action', userRequest: 'Study the plants.', agentResponse: 'Check the seedlings.',
      topicId: 8, source: 'agent',
    };
    const undated = tracker.record({ ...sample, agentResponse: 'Study the leaves.' } as never);
    const c = tracker.record({
      ...sample, externalKey: 'promised-update:seedlings',
      ...(overdue ? { checkInAt: new Date(Date.now() - 60_000).toISOString() }
        : { nextUpdateDueAt: new Date(Date.now() + 3600_000).toISOString() }),
    } as never);
    expect((await api('/sessions/garden', { method: 'DELETE' })).status).toBe(200);
    const mark = () => (tracker.get(c.id) as { pickupEndedByHand?: number | null }).pickupEndedByHand;
    await vi.waitFor(() => expect(mark()).toEqual(expect.any(Number)));
    expect(tracker.get(undated.id)).not.toHaveProperty('pickupEndedByHand');
    const later = new Date(mark()! + 1).toISOString();
    const run = async () => {
      const result = await api('/commitments/check-in-reminder/pass', { method: 'POST', body: '{}' });
      expect(result.status).toBe(200);
      expect(result.body.errors).toEqual([]);
    };
    return { startConversation, send, pool, messages, records, run, mark, later, c };
  }

  it('a manual close survives pruned history without a chief, a pool lookup or a delivery error', async () => {
    const { run, pool, send, startConversation, c } = await closeGarden();
    await run();
    await run();
    expect(pool).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(tracker.get(c.id)?.status).toBe('pending');
    expect(startConversation).not.toHaveBeenCalled();
    expect(onTopicMessage).not.toHaveBeenCalled();
    expect(sends).toEqual([]);
  });

  it('a configured but unreachable chief keeps the letter pending for the next pass', async () => {
    const { pool, startConversation } = await closeGarden();
    Object.assign(context.state as object, { get: (key: string) => key === 'chief-of-staff-topic' ? 5 : undefined });
    for (let pass = 0; pass < 2; pass++) {
      const result = await api('/commitments/check-in-reminder/pass', { method: 'POST', body: '{}' });
      expect(result.body.errors).toEqual([{ id: 'promise-pickup', error: expect.stringContaining('No Chief of Staff letter destination') }]);
    }
    expect(pool).toHaveBeenCalledTimes(2);
    expect(startConversation).not.toHaveBeenCalled();
  });

  it('only a new message from the person releases a manual close for one start', async () => {
    const { run, messages, later, mark, startConversation } = await closeGarden();
    messages.push({ fromUser: true, timestamp: later, forwarded: true },
      { fromUser: true, timestamp: later, teamPhone: 'team' }, { fromUser: false, timestamp: later });
    await run();
    expect(startConversation).not.toHaveBeenCalled();
    messages.push({ fromUser: true, timestamp: later });
    await run();
    await run();
    expect(mark()).toBeNull();
    expect(startConversation).toHaveBeenCalledTimes(1);
    expect(sends).toEqual([]);
  });

  it('a newer session releases a manual close even if the replacement has already ended', async () => {
    const { run, records, later, mark, startConversation } = await closeGarden();
    records.push({ telegramTopicId: 8, startedAt: later, tmuxSession: 'new-garden' });
    await run();
    expect(mark()).toBeNull();
    expect(startConversation).toHaveBeenCalledTimes(1);
  });

  it('a live replacement clears the manual close without a pool lookup or a second start', async () => {
    const { run, pool, mark, startConversation } = await closeGarden();
    Object.assign(context.telegram as object, { getSessionForTopic: () => 'new-garden' });
    Object.assign(context.sessionManager as object, { isSessionAlive: () => true });
    await run();
    expect(mark()).toBeNull();
    expect(pool).not.toHaveBeenCalled();
    expect(startConversation).not.toHaveBeenCalled();
  });

  it('a manual close leaves the overdue promised update notice and its existing handoff intact', async () => {
    const { run, startConversation } = await closeGarden(true);
    await run();
    await run();
    expect(sends).toHaveLength(1);
    expect(sends[0].topicId).toBe(8);
    expect(onTopicMessage).toHaveBeenCalledTimes(1);
    expect(startConversation).not.toHaveBeenCalled();
  });

  it('a pass tells the person once, and hands the promise to the RUNNING session as a system notice (never the inbound pipeline)', async () => {
    const c = promise(7, 'Laptop run time by noon', 30);
    const r1 = await api('/commitments/check-in-reminder/pass', { method: 'POST', body: '{}' });
    expect(r1.status).toBe(200);
    expect(r1.body.late).toMatchObject({ ran: true, topicsSent: 1, rowsNoticed: 1, handoffsAccepted: 1 });
    expect(sends).toHaveLength(1);
    expect(sends[0]).toMatchObject({ topicId: 7 });
    expect(sends[0].text).toContain("isn't marked done");
    expect(injected).toHaveLength(1);
    expect(injected[0].session).toBe('echo-topic-7');
    expect(injected[0].text).toContain(`[promise overdue: ${c.id}`);
    expect(onTopicMessage).not.toHaveBeenCalled(); // no Chief of Staff gate, no "✓ Delivered", no standby
    const r2 = await api('/commitments/check-in-reminder/pass', { method: 'POST', body: '{}' });
    expect(r2.body.late.topicsSent).toBe(0);
    expect(sends).toHaveLength(1);
  });

  it('two late promises in one conversation → one message; a topic with no running session gets the notice but no handoff', async () => {
    promise(9, 'first', 30);
    promise(9, 'second', 20);
    const r = await api('/commitments/check-in-reminder/pass', { method: 'POST', body: '{}' });
    expect(r.body.late).toMatchObject({ topicsSent: 1, rowsNoticed: 2, handoffsAccepted: 0, handoffsNotAccepted: 2 });
    expect(sends).toHaveLength(1);
    expect(sends[0].text).toContain("These were due and aren't marked done");
    expect(injected).toHaveLength(0);
  });

  it('POST /commitments carries dateMissing for "by <time>" with no promised time; none when one is set', async () => {
    const noDate = await api('/commitments', { method: 'POST', body: JSON.stringify({
      type: 'one-time-action', userRequest: 'x', agentResponse: `I'll have it done before ${inThreeHours()}.`, topicId: 7, followThroughOptOutReason: 'fixture',
    }) });
    expect(noDate.status).toBe(201);
    expect(noDate.body.dateMissing?.suggestedSoftDeadlineAt).toMatch(/Z$/);
    const withDate = await api('/commitments', { method: 'POST', body: JSON.stringify({
      type: 'one-time-action', userRequest: 'x', agentResponse: `I'll have it done before ${inThreeHours()}.`, topicId: 7,
      beaconEnabled: true, softDeadlineAt: new Date(Date.now() + 3600_000).toISOString(),
    }) });
    expect(withDate.status).toBe(201);
    expect(withDate.body.dateMissing).toBeUndefined();
  });

  function pool() {
    boardOn = true;
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => String(url).endsWith('/sessions?scope=pool')
      ? Promise.resolve(Response.json({
        pool: {
          truncated,
          failed: [...(sleeping ? [{ machineId: 'sleeping' }] : []), ...(homeOnline ? [] : [{ machineId: 'home' }])],
        },
        sessions: [6, ...(projectOnline ? [8] : []), ...(returned ? [3] : [])].map(n => ({
          conversationRef: 'telegram:' + n, tmuxSession: 'room-' + n, remote: true, machineId: n === 3 ? 'home' : 'peer',
        })) })) : real(url, init));
  }
  const end = (topic: number, immediate = true, id = 'end-' + topic) => events.emit('conversationEnded', {
    id, tmuxSession: 'room-' + topic, telegramTopicId: topic, startedAt: 'start',
    claudeSessionId: 'after-restart', endedAt: new Date(Date.now()).toISOString(),
  }, immediate);

  it('two open promises from before a restart travel once to the recorded project with dates and a timer warning', async () => {
    pool();
    const first = promise(3, 'Count the blue crates', -120);
    for (const extra of [{ jobSlug: 'packing' }, { launchLane: 'headless' }]) {
      events.emit('conversationEnded', { id: 'helper', telegramTopicId: 3, ...extra }, true);
    }
    expect(tracker.get(first.id)?.endHandoff).toBeUndefined();
    const second = promise(3, 'Label the spare bins', -240);
    tracker.deliver(promise(3, 'Already packed', -180).id);
    end(3);
    end(3);
    await vi.waitFor(() => expect(sendReport).toHaveBeenCalledTimes(1));
    const [to, , body] = sendReport.mock.calls[0];
    expect(to.session).toBe('room-8');
    for (const c of [first, second]) {
      expect(body).toContain(c.id);
      expect(body).toContain(c.agentResponse);
      expect(body).toContain(c.softDeadlineAt!);
    }
    expect(body).toContain('Timers set inside the session may be missing');
    expect(body).not.toContain('Already packed');
    end(3);
    tracker.verify();
    expect((await api('/commitments/' + first.id)).body.handedRevision).toBeTruthy();
    expect(sendReport).toHaveBeenCalledTimes(1);
    expect(sends).toEqual([]);
    expect(onTopicMessage).not.toHaveBeenCalled();
  });

  it('with no destination the open promise stays on record without retries', async () => {
    destination = null;
    pool();
    const c = promise(5, 'Save the seed packets', -60);
    cardFor.mockClear();
    end(5);
    const result = await api('/commitments/' + c.id);
    expect(result.body.id).toBe(c.id);
    expect(result.body.endHandoff).toBeUndefined();
    destination = 8;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3600_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(cardFor).toHaveBeenCalledTimes(1);
    expect(result.body.handedRevision).toBeUndefined();
    expect(sendReport).not.toHaveBeenCalled();
    expect(onTopicMessage).not.toHaveBeenCalled();
  });

  it('one restricted request keeps its words private alongside a quoted promise', async () => {
    pool();
    const secret = promise(3, 'Wrap the violet parcels', -60, false);
    const other = promise(3, 'Check the green tray', -60);
    end(2);
    end(3);
    await vi.waitFor(() => expect(sendReport).toHaveBeenCalledTimes(1));
    const body = sendReport.mock.calls[0][2];
    expect(body).toContain(JSON.stringify([secret.id, secret.softDeadlineAt, 'the words stand in the record']));
    expect(body).not.toContain(secret.agentResponse);
    expect(body).toContain(other.agentResponse);
  });

  it('a hidden conversation sends the day without its name or words', async () => {
    pool();
    hidden.add(3);
    const c = promise(3, 'Sort the linen', -60);
    end(3);
    await vi.waitFor(() => expect(sendReport).toHaveBeenCalledTimes(1));
    const body = sendReport.mock.calls[0][2];
    expect(body).toContain(c.id);
    expect(body).toContain(c.softDeadlineAt);
    expect(body).not.toContain(c.agentResponse);
    expect(body).not.toContain('telegram:3');
  });

  it('idle cleanup followed by a same-day return cancels the pending letter', async () => {
    pool();
    const c = promise(3, 'Pack the maps', -60);
    cardFor.mockClear();
    end(3, false);
    expect(tracker.get(c.id)?.endHandoff).toBeDefined();
    returned = true;
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 3600_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(tracker.get(c.id)?.endHandoff).toBeUndefined();
    expect(cardFor).not.toHaveBeenCalled();
    returned = false;
    clock.mockReturnValue(now + 25 * 3600_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).not.toHaveBeenCalled();
  });

  it('only a full day away and a readable owner permit one letter across repeated ends', async () => {
    pool();
    const c = promise(3, 'Stack the trays', -60);
    end(3, false);
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now');
    const pass = async (minutes: number) => {
      clock.mockReturnValue(now + minutes * 60_000);
      tracker.verify();
      await api('/commitments/' + c.id);
    };
    await pass(1435);
    owner = null;
    await pass(1440);
    owner = 'home';
    homeOnline = false;
    await pass(1445);
    homeOnline = true;
    await pass(1446);
    expect(sendReport).not.toHaveBeenCalled();
    await pass(1450);
    expect(sendReport).toHaveBeenCalledTimes(1);
    end(3, false, 'another');
    await pass(2900);
    expect(sendReport).toHaveBeenCalledTimes(1);
    expect(tracker.get(c.id)?.endHandoff).toBeUndefined();
    await tracker.mutate(c.id, row => ({ ...row, agentResponse: 'Stack the washed trays' }));
    end(3, true, 'revised');
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(2);
    expect(sendReport.mock.calls[1][2]).toContain('Stack the washed trays');
    await tracker.mutate(c.id, row => ({ ...row, nextUpdateDueAt: new Date(now + 4 * 86400_000).toISOString() }));
    end(3, true, 'rescheduled');
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(3);
  });

  it('a missing ownership record allows handoff after a day when every computer answered', async () => {
    owner = null;
    sleeping = false;
    pool();
    const c = promise(3, 'Count the bowls', -6000);
    end(3, false);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 86400_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(1);
    expect(sendReport.mock.calls[0][2]).not.toContain('could not be checked');
  });

  it('released ownership needs complete pages and then permits the letter', async () => {
    owner = 'released';
    sleeping = false;
    truncated = ['peer'];
    pool();
    const c = promise(3, 'Weigh the apples', -6000);
    end(3, false);
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 86400_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).not.toHaveBeenCalled();
    truncated = [];
    clock.mockReturnValue(now + 86400_000 + 300_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(1);
  });

  it('a silent computer without a known owner delays the report until day three', async () => {
    owner = null;
    pool();
    const c = promise(3, 'Sort the pots', -6000);
    cardFor.mockClear();
    end(3, false);
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 86400_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(cardFor).not.toHaveBeenCalled();
    expect(sendReport).not.toHaveBeenCalled();
    clock.mockReturnValue(now + 3 * 86400_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(1);
    expect(sendReport.mock.calls[0][2]).toContain('It could not be checked on every computer whether this conversation runs.');
  });

  it('a known owner that stays silent also gets the three day limit', async () => {
    homeOnline = false;
    sleeping = false;
    pool();
    const c = promise(3, 'Wash the jars', -6000);
    end(3, false);
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 3 * 86400_000 - 300_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).not.toHaveBeenCalled();
    clock.mockReturnValue(now + 3 * 86400_000);
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(1);
    expect(sendReport.mock.calls[0][2]).toContain('could not be checked');
  });

  it('the Chief receives the letter once when the project has no session', async () => {
    projectOnline = false;
    pool();
    const c = promise(3, 'Arrange the baskets', -6000);
    end(3);
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(1);
    expect(sendReport.mock.calls[0][0].session).toBe('room-6');
    projectOnline = true;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3600_000);
    end(3, true, 'later');
    tracker.verify();
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(1);
  });

  it('an unreadable card hides only its own words in a shared letter', async () => {
    pool();
    const c = promise(3, 'Wrap the cups', -6000);
    const other = promise(3, 'Check the plates', -6000);
    cardFor.mockImplementation(({ id }: { id: string }) => {
      if (id === c.id) throw new Error('Card unavailable');
      return 'card';
    });
    end(3);
    await api('/commitments/' + c.id);
    expect(sendReport).toHaveBeenCalledTimes(1);
    const body = sendReport.mock.calls[0][2];
    expect(body).toContain(JSON.stringify([c.id, c.softDeadlineAt, 'the words stand in the record']));
    expect(body).not.toContain(c.agentResponse);
    expect(body).toContain(other.agentResponse);
  });
});
