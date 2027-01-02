/**
 * A stop still counts after the server was started again. The server's own lines (the stop record
 * and the shared question) are taken from commands/server.ts and run twice over one state folder:
 * the second run has an empty memory, as after a restart. The five parts that ask the question
 * are the real ones; what they would start is a stand-in, and nothing is really started.
 */
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import express from 'express';
import request from 'supertest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import * as store from '../../src/core/ChiefOfStaffStore.js';
import { decideStandDown } from '../../src/core/ChiefOfStaffActionProtocol.js';
import { STARTUP_DEATH_REASON, STARTUP_DEATH_RETRY_DELAYS_MS, wireStartupDeathRestart } from '../../src/core/startupDeathRestart.js';
import * as wake from '../../src/messaging/wakeForMessage.js';
import { AutonomousLivenessReconciler } from '../../src/monitoring/AutonomousLivenessReconciler.js';
import { CheckInReminderReconciler } from '../../src/monitoring/CheckInReminderReconciler.js';
import type { Commitment } from '../../src/monitoring/CommitmentTracker.js';
import { ResumeQueue } from '../../src/monitoring/ResumeQueue.js';
import { ResumeQueueDrainer } from '../../src/monitoring/ResumeQueueDrainer.js';
import { buildTopicStartPath } from '../../src/orders/orderBridge.js';
import { createRoutes } from '../../src/server/routes.js';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const TOPIC = 71, OTHER = 72;
const UUID = '11111111-1111-4111-8111-111111111111';
const iso = (ms: number) => new Date(ms).toISOString();
type Ask = (topicId: number, sinceIso: string) => boolean;
interface Row { fromUser: boolean; timestamp: string; teamPhone?: string; forwarded?: boolean }
interface Server { recordOperatorStop: (topicId: number | null) => void; recordStopAll: () => void; asked: Ask; promiseStopHolds?: Ask }

const source = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
const between = (from: string, to: string): string => {
  const a = source.indexOf(from), b = source.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`not found in server.ts: ${a < 0 ? from : to}`);
  return source.slice(a, b);
};
const lines = ts.transpileModule(
  between('const operatorStopsByTopic = new Map', '// Captured before the stop hooks bind')
  + between('// D3: the shared operator-stop check reads only', '_sharedOperatorStopSince = sharedOperatorStopSince;')
  + '\nreturn { recordOperatorStop, recordStopAll, asked: sharedOperatorStopSince, promiseStopHolds: typeof promiseStopHolds === "function" ? promiseStopHolds : undefined };',
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } },
).outputText;

describe('a stop still counts after a server restart', () => {
  let dir: string, rows: Row[], reports: Array<{ feature: string }>, server: Server, reads: number;
  const stopFile = () => path.join(dir, 'state', 'operator-stop-times.json');
  const serverStarts = (): Server => new Function(
    'path', 'fs', 'config', '_projectDir', 'telegram', 'OperatorStopTimes', 'savedStopHolds', 'DegradationReporter', lines,
  )(path, fs, { stateDir: dir }, dir,
    { getTopicHistory: (topicId: number, limit: number) => { reads++; return topicId === TOPIC ? rows.slice(-limit) : []; } },
    wake.OperatorStopTimes, (wake as Record<string, unknown>).savedStopHolds,
    { getInstance: () => ({ report: (r: { feature: string }) => reports.push(r) }) }) as Server;
  const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
  const personWrites = (over: Partial<Row> = {}) => rows.push({ fromUser: true, timestamp: iso(Date.now()), ...over });
  /** The stop message itself is in the history too. */
  const personStops = () => { personWrites(); server.recordOperatorStop(TOPIC); };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse('2030-01-01T00:00:00Z'));
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saved-stop-'));
    rows = []; reports = []; reads = 0; server = serverStarts();
  });
  afterEach(() => {
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'saved-stop:cleanup' });
  });

  // Exercise the server's dispatch through injection. The fallback stands in
  // for ordinary message startup after the existing-session branch.
  function slackFixture() {
    const calls: string[] = [];
    const live = new Map<string, string>();
    const adapter = {
      getSessionForChannel(key: string) { calls.push('read ' + key); return live.get(key); },
      trackMessageInjection: vi.fn(),
    };
    const sessions = {
      listRunningSessions: () => [...live.values()].map(tmuxSession => ({ tmuxSession })),
      waitForClaudeReady: async (name: string) => { calls.push('ready ' + name); return true; },
      injectMessage: (name: string, brief: string) => calls.push(name + ' ' + brief),
    };
    const dispatch = between('const bootstrapMessage = await buildSlackSessionText(', '// Readiness gates actual spawn only.');
    const code = between('const _slackSpawningChannels = new Map', '// Module-level reference for session resume mapping.')
      + '\nasync function inbound(routingKey, bootstrapMessage) {'
      + 'const channelId = routingKey.split(":")[0], message = { content: bootstrapMessage }, conversationId = 1;'
      + dispatch.slice(dispatch.indexOf('\n')) + 'return "spawn"; }'
      + 'return { inbound, startSlackPickup: typeof startSlackPickup === "function" ? startSlackPickup : undefined, spawning: _slackSpawningChannels };';
    const fixture = new Function('slackAdapter', 'sessionManager', ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText)(adapter, sessions) as {
      inbound(key: string, brief: string): Promise<string>;
      startSlackPickup(key: string, start: () => Promise<string>): Promise<boolean>;
      spawning: Map<string, number>;
    };
    return { ...fixture, live, calls };
  }

  it('only the matching Slack message waits for pickup and reaches the registered session', async () => {
    const f = slackFixture();
    const key = 'CDEMO:1.2';
    let finish!: () => void;
    const start = f.startSlackPickup(key, () => new Promise(resolve => {
      finish = () => { f.live.set(key, 'new'); resolve('new'); };
    }));
    const incoming = f.inbound(key, 'clay');
    expect(await f.inbound('CDEMO', 'sand')).toBe('spawn');
    expect(f.calls).toEqual(['read CDEMO']);
    finish();
    expect(await start).toBe(true);
    expect(await incoming).toBe('delivered');
    expect(f.calls).toEqual(['read CDEMO', 'read ' + key, 'ready new', 'new clay']);
  });

  it('two ordinary Slack messages both check readiness before either injects', async () => {
    const f = slackFixture();
    f.live.set('CDEMO', 'here');
    const first = f.inbound('CDEMO', 'one');
    const second = f.inbound('CDEMO', 'two');
    const prefix = ['read CDEMO', 'ready here', 'read CDEMO', 'ready here'];
    expect(f.calls).toEqual(prefix);
    await Promise.all([first, second]);
    expect(f.calls).toEqual([...prefix, 'here one', 'here two']);
  });

  it('a Slack message starting a session prevents a pickup in its channel', async () => {
    const f = slackFixture();
    f.spawning.set('CDEMO', 1);
    const spawn = vi.fn(async () => 'duplicate');
    expect(await f.startSlackPickup('CDEMO:1.2', spawn)).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
  });

  it('a failed Slack pickup releases messages immediately and a stalled one within thirty seconds', async () => {
    const f = slackFixture();
    const failed = f.startSlackPickup('CDEMO', async () => { throw new Error('offline'); });
    const first = f.inbound('CDEMO', 'one');
    await expect(failed).rejects.toThrow('offline');
    expect(await first).toBe('spawn');
    f.calls.length = 0;
    void f.startSlackPickup('CDEMO', () => new Promise<string>(() => {}));
    const second = f.inbound('CDEMO', 'two');
    await vi.advanceTimersByTimeAsync(29_999);
    expect(f.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(await second).toBe('spawn');
  });

  // Run the actual resolver and Slack respawner together, with only their external services replaced.
  function pickupFixture() {
    const live = new Map<string, string>();
    const killed = vi.fn(() => true);
    const record = vi.fn();
    const appStart = vi.fn(async () => true);
    const state = { hidden: false, other: false, reachable: true, remote: false };
    let finish!: (name: string) => void;
    const slack = {
      getChannelResume: () => undefined,
      getSessionForChannel: (key: string) => live.get(key),
      registerChannelSession: (key: string, name: string) => live.set(key, name),
      isConnected: () => true,
    };
    const deps = {
      slackRef: slack, slackAdapter: slack, slackSyntheticTopicId: () => -5,
      slackRespawnBootstrapIds: () => [-5], repairedSlackRelayReadiness: () => ({ ready: true }),
      conversationSpawnProfile: () => ({ options: {} }), recordConversationSpawn: record, sessionLaunchedOn: () => null,
      sessionManager: {
        memoryAudienceKind: () => 'owner', isSessionAlive: (name: string) => name === 'inbound',
        spawnInteractiveSession: () => new Promise<string>(resolve => { finish = resolve; }),
        killSessionByTmuxName: killed,
      },
      conversationRegistry: { resolveByKey: (key: string) => ({
        key, platform: key.split(':')[0], id: -4, reachability: state.reachable ? 'ok' : 'unknown',
      }) },
      _appConversationService: {
        liveConversation: () => ({ ownerPerson: state.other }), store: { isHiddenConversation: () => state.hidden },
        sessionFor: () => null, serves: () => true,
      },
      _appSessionStarter: appStart, _spawnAdmission: null, config: {},
      operatorStopTimes: { lastStop: () => 0 }, processStopAt: () => 0, savedStopHolds: wake.savedStopHolds,
      _standDownRegistryRef: () => null, _standDownEnabled: false, _cosProtocol: null, _cosLoop: null,
      _orchestratorSpawnInFlight: new Set(), scopeVerifier: { loadTopicBindings: () => ({}) },
      _meshSelfId: 'east', _ownershipReadForDrain: () => ({ status: 'active', ownerMachineId: state.remote ? 'west' : 'east' }),
    };
    const code = between('const _slackSpawningChannels = new Map', '// Module-level reference for session resume mapping.')
      + 'let _slackConversationRespawner; const _ordersBridge = {'
      + between('slackRespawner: (_slackConversationRespawner = slackRef', 'respawner: async (sessionName: string, topicId:')
      + '};' + between('_ordersBridge.pickupTarget =', '_ordersBridge.startConversation =')
      + 'return { pickupTarget: _ordersBridge.pickupTarget, spawning: _slackSpawningChannels };';
    const fixture = new Function(...Object.keys(deps), ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText)(...Object.values(deps));
    const start = buildTopicStartPath({
      pickupTarget: fixture.pickupTarget, sessionForTopic: () => null, isAlive: () => false,
      claim: () => 'error', respawn: async () => {}, spawn: async () => {},
    });
    return {
      state, live, killed, record, appStart, spawning: fixture.spawning as Map<string, number>,
      start: (key: string) => start(key, 'Check the kiln.', { since: iso(Date.now()) }),
      finish: () => finish('pickup'),
    };
  }

  it('the server refuses hidden, other, unreachable and remotely owned conversations before starting', async () => {
    const f = pickupFixture();
    const app = 'app:' + UUID;
    f.state.hidden = true;
    expect((await f.start(app)).started).toBe(false);
    f.state.hidden = false;
    f.state.other = true;
    expect((await f.start(app)).started).toBe(false);
    f.state.other = false;
    f.state.reachable = false;
    expect((await f.start('slack:TDEMO:CDEMO')).reason).toBe('conversation unavailable');
    f.state.reachable = true;
    f.state.remote = true;
    expect((await f.start(app)).reason).toContain('owned-elsewhere');
    expect(f.appStart).not.toHaveBeenCalled();
    f.state.remote = false;
    expect((await f.start(app)).started).toBe(true);
    expect(f.appStart).toHaveBeenCalledOnce();
  });

  it('a failed app pickup logs the error code once without the conversation or brief', async () => {
    const f = pickupFixture();
    f.appStart.mockRejectedValueOnce(Object.assign(new Error(UUID + ' Check the kiln.'), { code: 'EAGAIN' }));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect((await f.start('app:' + UUID)).started).toBe(false);
      expect(log.mock.calls).toEqual([['[pickup] app conversation check or start failed (EAGAIN).']]);
    } finally {
      log.mockRestore();
    }
  });

  it('a late Slack pickup ends only its own session when inbound work wins', async () => {
    for (const registered of [true, false]) {
      const f = pickupFixture();
      const start = f.start('slack:TDEMO:CDEMO');
      await vi.advanceTimersByTimeAsync(30_000);
      if (registered) f.live.set('CDEMO', 'inbound');
      else f.spawning.set('CDEMO', 1);
      f.finish();
      expect((await start).started).toBe(false);
      expect(f.killed.mock.calls).toEqual([['pickup', { endCommands: true }]]);
      expect(f.record).not.toHaveBeenCalled();
      expect(f.live.get('CDEMO')).toBe(registered ? 'inbound' : undefined);
    }
  });

  it('Slack keeps an uncontested late pickup and an on-time pickup beside another thread', async () => {
    for (const late of [true, false]) {
      const f = pickupFixture();
      const start = f.start('slack:TDEMO:CDEMO');
      if (late) await vi.advanceTimersByTimeAsync(30_000);
      else f.spawning.set('CDEMO', 1);
      f.finish();
      expect((await start).started).toBe(true);
      expect(f.live.get('CDEMO')).toBe('pickup');
      expect(f.record).toHaveBeenCalledOnce();
      expect(f.killed).not.toHaveBeenCalled();
    }
  });

  it('only a later person in the same app or Slack conversation lifts the pickup stop', () => {
    const since = iso(Date.now());
    later(MINUTE);
    server.recordOperatorStop(-4);
    const stop = Date.now();
    const saved = new wake.OperatorStopTimes(stopFile());
    const appRows = [{ role: 'agent', at: iso(stop + 2 * MINUTE) }];
    const slackRows = [
      { thread_ts: '1.2', ts: String(stop / 1000 + 120), user: 'bot' },
      { thread_ts: '1.3', ts: String(stop / 1000 + 120), user: 'person' },
    ];
    const store = { browseMessages: () => ({ messages: [...appRows], nextBefore: null, incomplete: false }) };
    const slack = {
      getChannelMessages: () => slackRows,
      resolveRoutingKey: (channel: string, thread: string) => channel + ':' + thread,
      isMessageFromUser: (row: { user: string }) => row.user === 'person',
    };
    const code = 'return ({ ' + between('stopped: since => {', 'standDown: () => {') + ' }).stopped;';
    const read = new Function('app', 'id', 'stopId', 'operatorStopTimes', 'processStopAt',
      'savedStopHolds', '_appConversationService', 'slackAdapter',
      ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText);
    for (const app of [true, false]) {
      const stopped = read(app, app ? UUID : 'CDEMO:1.2', -4, saved, () => stop, wake.savedStopHolds, { store }, slack);
      expect(stopped(since)).toBe(true);
      const write = (ms: number) => {
        if (app) appRows.push({ role: 'operator', at: iso(ms) });
        else slackRows.push({ thread_ts: '1.2', ts: String(ms / 1000), user: 'person' });
      };
      write(stop + MINUTE);
      expect(stopped(since)).toBe(true);
      write(stop + MINUTE + 1);
      expect(stopped(since)).toBe(false);
      if (app) store.browseMessages = () => ({ messages: appRows, nextBefore: null, incomplete: true });
      else slackRows.length = 0;
      expect(stopped(since)).toBe(true);
    }
  });

  it('a saved negative stop survives restart and a damaged time refuses pickup', () => {
    const before = Date.now();
    later(MINUTE);
    server.recordOperatorStop(-4);
    const restarted = new wake.OperatorStopTimes(stopFile());
    expect(restarted.lastStop(-4, true)).toBeGreaterThan(before);
    expect(restarted.lastStop(-5, true)).toBe(0);
    fs.writeFileSync(stopFile(), JSON.stringify({ '-4': null }));
    expect(() => restarted.lastStop(-4, true)).toThrow();
  });

  function promise(made: number, topicId = TOPIC) {
    const initial = { id: 'p1', topicId, externalKey: 'promised-update:71:1', status: 'pending',
      createdAt: iso(made), checkInAt: iso(made + 2 * MINUTE), agentResponse: 'I will check the parcel.' } as Commitment;
    let row = { ...initial };
    const send = vi.fn(async () => undefined), resume = vi.fn();
    const pass = () => new CheckInReminderReconciler({
      tracker: { getAll: () => [row], mutate: async (_, fn) => (row = await fn(row)) },
      send, resumePromisedUpdate: resume, promiseStopHolds: server.promiseStopHolds,
    }, { enabled: true, dryRun: false }).runPass();
    return { pass, send, resume, unchanged: () => expect(row).toEqual(initial) };
  }

  it.each(['topic', 'all'])('a %s stop holds a due promise until the person writes, before and after restart', async scope => {
    for (const restart of [false, true]) {
      const p = promise(Date.now());
      later(MINUTE);
      if (scope === 'all') server.recordStopAll();
      else personStops();
      if (restart) server = serverStarts();
      later(MINUTE); personWrites();
      await p.pass();
      p.unchanged();
      expect(p.send).not.toHaveBeenCalled();
      expect(p.resume).not.toHaveBeenCalled();
      later(1); personWrites();
      await p.pass();
      expect(p.send).toHaveBeenCalledTimes(1);
      expect(p.resume).toHaveBeenCalledTimes(1);
    }
  });

  it('allows a later promise, another topic and a negative conversation number', async () => {
    const other = promise(Date.now(), OTHER);
    later(MINUTE); personStops();
    later(1);
    const newer = promise(Date.now());
    later(2 * MINUTE);
    for (const p of [other, newer]) {
      await p.pass();
      expect(p.resume).toHaveBeenCalledOnce();
    }
    const app = promise(Date.now(), -71);
    later(MINUTE); server.recordStopAll();
    later(MINUTE); await app.pass();
    expect(app.resume).toHaveBeenCalledOnce();
  });

  it('holds promises on unreadable stops, reports once and retries after repair', async () => {
    const p = promise(Date.now());
    later(HOUR);
    fs.writeFileSync(stopFile(), 'not a record');
    await p.pass(); await p.pass();
    p.unchanged();
    expect(p.send).not.toHaveBeenCalled();
    expect(p.resume).not.toHaveBeenCalled();
    expect(reports).toHaveLength(1);
    fs.writeFileSync(stopFile(), '{}');
    await p.pass();
    expect(p.resume).toHaveBeenCalledOnce();
  });

  it('connects the saved stop check to the reminder routes through AgentServer', () => {
    expect(source).toMatch(/new AgentServer\(\{ config,[^\n]*\n(?:[^\n]+\n){0,4}\s+promiseStopHolds,/);
    expect(fs.readFileSync(path.join(process.cwd(), 'src/server/AgentServer.ts'), 'utf8'))
      .toContain('promiseStopHolds: options.promiseStopHolds');
  });

  /** Does this part start the conversation, given work that began at `began`? */
  const parts: Record<string, (ask: Ask, began: number) => Promise<boolean>> = {
    'an overdue order': async (ask, began) => (await buildTopicStartPath({
      sessionForTopic: () => null, isAlive: () => false, claim: () => 'claimed', operatorStoppedSince: ask,
      respawn: async () => {}, spawn: async () => {},
    })(`telegram:${TOPIC}`, 'A made-up brief', { since: iso(began) })).started,

    'a session that died while starting': async (ask, began) => {
      const emitter = new EventEmitter(), respawn = vi.fn(async () => {});
      const handle = wireStartupDeathRestart(emitter, {
        topicForSession: () => TOPIC, hasLiveSessionForTopic: () => false, operatorStoppedSince: ask,
        isStandingDown: () => false, respawn, raiseExhausted: () => {}, log: { log: () => {}, warn: () => {} },
      });
      emitter.emit('sessionExited', { session: { name: 'part', tmuxSession: 'demo-part', startedAt: iso(began) }, reason: STARTUP_DEATH_REASON });
      await vi.advanceTimersByTimeAsync(STARTUP_DEATH_RETRY_DELAYS_MS[0]);
      handle.dispose();
      return respawn.mock.calls.length > 0;
    },

    'the Chief of Staff': async (ask) => decideStandDown({
      runState: 'none', reconcilerCondition: null, resumeQueueHolds: false, moveInProgress: false,
      operatorStopped: ask(TOPIC, iso(Date.now() - 7 * DAY)), otherOpenIntents: [],
    }) === null,

    'a run without a session': async (ask, began) => {
      const respawn = vi.fn(async () => {});
      const reconciler = new AutonomousLivenessReconciler({
        now: () => Date.now(), queuePaused: () => false, topicInResumeQueue: () => false, operatorStoppedSince: ask,
        listActiveRuns: () => [{ topicId: TOPIC, remainingSeconds: 3600, paused: false, movedTo: null, moveSuspended: false, startedAtMs: began }],
        liveTopicSnapshot: () => new Set<number>(), topicOwnerElsewhere: () => false, holdsLease: () => true,
        currentGenerationMs: () => null, quotaOk: () => true, sessionCountOk: () => true, migrationInFlight: () => false,
        pressureTier: () => 'normal', inflightSpawnStatus: () => ({ state: 'none' }), resolveResumeUuid: () => UUID,
        resolveCwd: () => dir, bindingUnambiguous: () => true, respawn, claimInflight: () => true, releaseClaim: () => {},
        settleKill: async () => {}, notifyTopic: async () => {}, raiseAggregated: () => {}, audit: () => {},
        queueResurrectionCount: () => 0, saveCapState: () => {},
      }, { enabled: true, dryRun: false, debounceTicks: 1, debounceWindowSec: 0 });
      await reconciler.tick();
      return respawn.mock.calls.length > 0;
    },

    'the revival queue': async (ask, began) => {
      const at = Date.now(), respawnTopic = vi.fn(async () => 'demo-again');
      vi.setSystemTime(began);
      const queue = new ResumeQueue({ stateDir: fs.mkdtempSync(path.join(dir, 'queue-')), audit: () => {}, raiseAggregated: () => {}, now: () => Date.now() }, { dryRun: false });
      queue.start();
      queue.considerEnqueue({ sessionName: 'part', tmuxSession: 'demo-part', topicId: TOPIC, resumeUuid: UUID, cwd: dir, reason: 'quota-shed',
        disposition: 'terminal', origin: 'autonomous', workEvidence: ['build-or-autonomous-active'] });
      vi.setSystemTime(at);
      await new ResumeQueueDrainer({
        queue, pressureTier: () => 'normal', canSpawnSession: () => true, sessionCountOk: () => true, migrationInFlight: () => false,
        liveSessionForTopic: () => false, currentResumeUuid: () => UUID, topicOwnerElsewhere: () => false, topicBindingMatches: () => true,
        operatorStopSince: ask, jobCheck: () => ({ ok: true }), pathExists: () => true, respawnTopic, triggerJob: async () => 'triggered',
        spawnAliveAfterGrace: async () => true, notifyResumed: () => {}, raiseAggregated: () => {}, audit: () => {}, now: () => Date.now(),
      }, { requiredCalmTicks: 1 }).tick();
      return respawnTopic.mock.calls.length > 0;
    },
  };

  describe.each(Object.keys(parts))('%s', (name) => {
    const starts = (began: number) => parts[name](server.asked, began);

    it('stays closed after a stop and a restart, and comes back once the person writes again', async () => {
      const began = Date.now();
      later(10 * MINUTE); personStops();
      later(10 * MINUTE); server = serverStarts();
      expect(await starts(began)).toBe(false);
      later(10 * MINUTE); personWrites();
      expect(await starts(began)).toBe(true);
    });

    it('starts when nobody stopped this conversation', async () => {
      const began = Date.now();
      later(10 * MINUTE); server.recordOperatorStop(OTHER);
      later(10 * MINUTE); server = serverStarts();
      expect(await starts(began)).toBe(true);
    });
  });

  describe('the owner resumes the project from another conversation', () => {
    const KEY = `telegram:${TOPIC}`;
    const chiefAsks = new Function('topicOf', '_sharedOperatorStopSince', '_cosLoop', ts.transpileModule(
      `return ({ ${between('operatorStoppedSince: (conversationKey, sinceIso) => {', '// PR 3 derives the operator check-in lease')} }).operatorStoppedSince;`,
      { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText);
    let entries: store.UnionEntry[], bindingHlc: { physical: number; logical: number; node: string };
    const add = (build: ReturnType<typeof store.buildBindingPut>) => {
      const hlc = { physical: Date.now(), logical: entries.length, node: 'here' };
      entries.push({ data: build(hlc, 'here')!, origin: 'here' });
      return hlc;
    };
    const decides = (event: 'owner-pause' | 'owner-resume') => add(store.buildOwnerPauseEvent(KEY, event, bindingHlc,
      { who: 'owner', at: iso(Date.now()), quote: 'made-up words', messageRef: 'made-up' }, `ask-${entries.length}`));
    const changes = (event: 'closed' | 'reopened') => add(store.buildLifecycleEvent(KEY, event, bindingHlc, 'owner-tap', iso(Date.now())));
    const goalIsSaved = () => { bindingHlc = add(store.buildBindingPut({ conversationKey: KEY, goal: 'A made-up goal', doneDefinition: [], checkCadenceHours: 24, linked: {}, confirmedBy: 'owner', confirmedAt: iso(Date.now()) })); };
    const held = () => chiefAsks(() => TOPIC, server.asked,
      { ownerGoOnAt: () => (store as unknown as Record<string, (e: unknown, k: string) => string>).ownerGoOnTime(entries, KEY) },
    )(KEY, iso(Date.now() - 7 * DAY)) as boolean;

    beforeEach(() => {
      entries = [];
      goalIsSaved();
      later(MINUTE); personStops();
      later(MINUTE); server = serverStarts();
    });

    it('a resume or a reopening after the stop lifts it for the Chief of Staff, a pause or a closing does not', () => {
      expect(held()).toBe(true);
      later(MINUTE); decides('owner-pause');
      expect(held()).toBe(true);
      later(MINUTE); decides('owner-resume');
      expect(held()).toBe(false);
      later(MINUTE); changes('closed');
      expect(held()).toBe(true);
      later(MINUTE); changes('reopened');
      expect(held()).toBe(false);
      later(MINUTE); changes('closed');
      later(MINUTE); goalIsSaved();
      expect(held()).toBe(true);
    });

    it('a new stop after the resume holds again', () => {
      later(MINUTE); decides('owner-pause');
      later(MINUTE); decides('owner-resume');
      later(MINUTE); personStops();
      expect(held()).toBe(true);
    });
  });

  it('a stop of everything holds after a restart, until the person writes in this conversation', () => {
    const began = Date.now();
    later(MINUTE); server.recordStopAll();
    later(MINUTE); server = serverStarts();
    expect([server.asked(TOPIC, iso(began)), server.asked(OTHER, iso(began))]).toEqual([true, true]);
    later(HOUR); personWrites();
    expect([server.asked(TOPIC, iso(began)), server.asked(OTHER, iso(began))]).toEqual([false, true]);
  });

  it('an app or Slack conversation is held within one server life only: its messages could not lift a saved stop', () => {
    const began = Date.now();
    later(MINUTE); server.recordOperatorStop(-71); server.recordStopAll();
    expect(server.asked(-71, iso(began))).toBe(true);
    later(MINUTE); server = serverStarts();
    expect(server.asked(-71, iso(began))).toBe(false);
  });

  it('only a later message of the person lifts it: not the stop itself, not a team member, not a copy, not the agent', () => {
    const began = Date.now();
    later(MINUTE); personStops();
    server = serverStarts();
    later(30_000); personWrites();
    later(HOUR); personWrites({ teamPhone: 'made-up' }); personWrites({ forwarded: true }); personWrites({ fromUser: false });
    expect(server.asked(TOPIC, iso(began))).toBe(true);
  });

  it('finds the person\'s message behind many later lines of the agent', () => {
    const began = Date.now();
    later(MINUTE); personStops();
    server = serverStarts();
    later(HOUR); personWrites();
    for (let i = 0; i < 900; i++) personWrites({ fromUser: false });
    expect(server.asked(TOPIC, iso(began))).toBe(false);
  });

  it('work that began after the stop is not held, and the history is not read for it', () => {
    personStops();
    later(HOUR); server = serverStarts();
    expect(server.asked(TOPIC, iso(Date.now()))).toBe(false);
    expect(reads).toBe(0);
  });

  it('within one server life a stop holds as before, a new message does not lift it', () => {
    const began = Date.now();
    later(MINUTE); personStops();
    later(HOUR); personWrites();
    expect(server.asked(TOPIC, iso(began))).toBe(true);
  });

  it('a record that cannot be read leaves the stops of this server life, and is reported once', () => {
    const began = Date.now();
    fs.writeFileSync(stopFile(), 'not a record');
    server = serverStarts();
    expect([server.asked(TOPIC, iso(began)), server.asked(TOPIC, iso(began))]).toEqual([false, false]);
    expect(reports.map((r) => r.feature)).toEqual(['operator-stop.saved']);
  });

  it.each([['slack:CMADEUP:made-up-thread', []], ['0', []], ['-71', [-71]], [String(TOPIC), [TOPIC]]])('stopping the run %s records %j and never a stop of everything', async (key, recorded) => {
    vi.useRealTimers();
    const stops: Array<number | null> = [];
    const app = express();
    app.use(createRoutes({
      config: { projectName: 'test', projectDir: dir, stateDir: dir, port: 0 }, startTime: new Date(), sessionManager: { listRunningSessions: () => [] }, telegram: null, sentinel: null,
      state: { getCoherenceJournal: () => undefined, getJobState: () => null, getSession: () => null, queryEvents: () => [] },
      operatorStopRecorder: (topicId: number | null) => { stops.push(topicId); },
    } as never));
    const res = await request(app).post(`/autonomous/sessions/${key}/stop`);
    expect(res.body).toEqual({ ok: false, topic: key });
    expect(stops).toEqual(recorded);
  });

  const here = { 'X-Instar-Session-Id': 'oak', 'X-Session-Name': 'demo-oak' };
  const other = { 'X-Instar-Session-Id': 'elm', 'X-Session-Name': 'demo-elm' };
  const stopPath = `/continuation/${TOPIC}/stop`;
  const sourceFile = () => path.join(dir, 'state', 'operator-stop-sources.json');
  const sourceForTopic = () => JSON.parse(fs.readFileSync(sourceFile(), 'utf8'))[TOPIC];
  const api = () => {
    vi.useRealTimers();
    server = serverStarts();
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectName: 'test', projectDir: dir, stateDir: dir, port: 0,
        autonomousSessions: { codexTaskContinuation: { enabled: true, maxDurationSeconds: 3600, maxContinuations: 3 } } },
      startTime: new Date(),
      sessionManager: { listRunningSessions: () => [
        { id: 'oak', tmuxSession: 'demo-oak', telegramTopicId: TOPIC },
        { id: 'elm', tmuxSession: 'demo-elm', telegramTopicId: OTHER },
        { id: 'ash', tmuxSession: 'demo-ash', telegramTopicId: 73 },
      ] },
      state: { getCoherenceJournal: () => undefined, getJobState: () => null, getSession: () => null, queryEvents: () => [] },
      operatorStopRecorder: server.recordOperatorStop,
      verifyDashboardOperatorSession: (token: string) => token === 'demo-page',
      telegram: {
        getVerifiedOwner: () => 8,
        findTopicMessage: (topic: number, id: number) => ({
          entry: topic !== (id === 4 ? OTHER : TOPIC) ? null : {
            fromUser: true, forwarded: id === 5, telegramUserId: id === 2 ? 9 : 8,
            timestamp: iso(Date.now() - (id === 3 ? DAY + MINUTE : MINUTE)),
          },
        }),
      },
    } as never));
    return request(app);
  };

  it('a letter uses the real start path after a self-stop but stays held after a verified owner stop', async () => {
    const client = api();
    await client.post('/continuation/start').send({ topicId: String(TOPIC), tasks: ['Check the draft'] }).expect(201);
    const began = Date.now() - HOUR;
    const times = new wake.OperatorStopTimes(stopFile());
    const starts: number[] = [];
    const start = buildTopicStartPath({
      sessionForTopic: () => 'demo-oak', isAlive: () => false, claim: () => 'claimed', operatorStoppedSince: server.asked,
      respawn: async (_, topic) => { starts.push(topic); }, spawn: async () => { throw new Error('expected a restart'); },
    });
    const letter = () => new wake.MessageWaker({
      file: path.join(dir, 'state', 'wakes.json'), prefix: 'demo',
      sessions: () => [{ id: 'oak', name: 'oak', tmuxSession: 'demo-oak', telegramTopicId: TOPIC,
        status: 'completed', startedAt: iso(began), endedAt: iso(Date.now()), endedReason: 'reaped-idle' }],
      machineStartMs: () => 0, serverUptimeMs: () => HOUR, project: () => ({ paused: false, closed: false }),
      lastStop: t => times.lastStop(t), operatorWroteAt: () => 0, places: () => ({ max: 20, running: 1 }),
      tellChief: () => undefined, start: () => start,
    }).consider({ message: { id: 'letter', type: 'handoff', to: { session: 'demo-oak' } }, delivery: {} } as never);
    await client.post(stopPath).set(here).expect(200);
    expect(letter()).toContain('being started');
    expect(starts).toEqual([TOPIC]);
    await client.post(stopPath).set(here).send({ ownerMessageId: 1 }).expect(200);
    expect(sourceForTopic()).toEqual({ at: times.lastStop(TOPIC), by: 'owner-chat' });
    await client.delete(stopPath).set(here).expect(403);
    expect(letter()).toContain('The owner stopped');
    expect(starts).toEqual([TOPIC]);
  });

  it('rejects another writer, stale, other-topic and forwarded evidence after ending the run', async () => {
    const client = api();
    fs.mkdirSync(path.join(dir, 'autonomous'), { recursive: true });
    const file = path.join(dir, 'autonomous', `${TOPIC}.local.md`);
    for (const ownerMessageId of [2, 3, 4, 5]) {
      fs.writeFileSync(file, `---\nactive: true\npaused: false\ngoal: "draft"\nreport_topic: "${TOPIC}"\n---\n\ntask\n`);
      await client.post(`/autonomous/sessions/${TOPIC}/stop`).set(here).send({ ownerMessageId }).expect(400);
      expect(fs.readFileSync(file, 'utf8')).toContain('active: false');
      expect(new wake.OperatorStopTimes(stopFile()).lastStop(TOPIC)).toBe(0);
    }
  });

  it('keeps unnamed, mismatched and page stops protected even after another session posts', async () => {
    const client = api();
    await client.post(stopPath).expect(200);
    expect(sourceForTopic().by).toBe('unnamed');
    await client.delete(stopPath).set(here).expect(403);
    await client.post(stopPath).set({ ...here, 'X-Session-Name': 'demo-elm' }).expect(200);
    expect(sourceForTopic().by).toBe('unnamed');
    await client.post(stopPath).set(here).set('X-Instar-Operator-Session', 'demo-page').expect(200);
    expect(sourceForTopic().by).toBe('owner-page');
    await client.delete(stopPath).set(here).expect(403);
    await client.post(stopPath).set(other).expect(200);
    await client.delete(stopPath).set(other).expect(403);
    expect(serverStarts().asked(TOPIC, iso(0))).toBe(true);
  });

  it('only the setter or target session can lift a session stop in memory and on disk', async () => {
    const client = api();
    for (const caller of [other, here]) {
      await client.post(stopPath).set(other).expect(200);
      const at = JSON.parse(fs.readFileSync(stopFile(), 'utf8'))[TOPIC];
      expect(typeof at).toBe('number');
      expect(sourceForTopic()).toEqual({ at, by: 'session:demo-elm' });
      await client.delete(stopPath).expect(403);
      await client.delete(stopPath).set({ 'X-Instar-Session-Id': 'ash', 'X-Session-Name': 'demo-ash' }).expect(403);
      expect(server.asked(TOPIC, iso(0))).toBe(true);
      await client.delete(stopPath).set(caller).expect(200);
      expect(server.asked(TOPIC, iso(0))).toBe(false);
      expect(serverStarts().asked(TOPIC, iso(0))).toBe(false);
    }
  });

  it('refuses stale or broken attribution and keeps a stop written by an older server', async () => {
    const client = api();
    fs.writeFileSync(stopFile(), JSON.stringify({ [TOPIC]: Date.now() }));
    await client.delete(stopPath).set(here).expect(403);
    fs.writeFileSync(sourceFile(), JSON.stringify({ [TOPIC]: { at: 1, by: 'session:demo-elm' } }));
    await client.delete(stopPath).set(other).expect(403);
    fs.writeFileSync(sourceFile(), '{');
    await client.delete(stopPath).set(here).expect(403);
    expect(serverStarts().asked(TOPIC, iso(0))).toBe(true);
  });

  it('a stop that cannot be saved is answered as an error; the wish to stop is recorded and queued starts are cancelled', async () => {
    vi.useRealTimers();
    const file = path.join(dir, 'autonomous', `${TOPIC}.local.md`);
    const record = `---\nactive: true\npaused: false\ngoal: "an invented goal"\nreport_topic: "${TOPIC}"\n---\n\ntask\n`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, record);
    const stops: Array<number | null> = [], cancelled: number[] = [];
    const app = express();
    app.use(createRoutes({
      config: { projectName: 'test', projectDir: dir, stateDir: dir, port: 0 }, startTime: new Date(), sessionManager: { listRunningSessions: () => [] }, telegram: null, sentinel: null,
      state: { getCoherenceJournal: () => undefined, getJobState: () => null, getSession: () => null, queryEvents: () => [] },
      operatorStopRecorder: (topicId: number | null) => { stops.push(topicId); },
      resumeQueue: { cancelByTopic: (topicId: number) => { cancelled.push(topicId); } },
    } as never));
    // Only the writes to the run's record are cut short: 20 bytes, then the disk is full.
    const real = { open: fs.openSync, write: fs.writeSync as (...a: unknown[]) => number };
    let record0 = -1, first = true;
    const open = vi.spyOn(fs, 'openSync').mockImplementation(((p: fs.PathLike, ...rest: never[]) => {
      const fd = real.open(p, ...rest);
      if (String(p).includes(`${TOPIC}.local.md`) && rest[0] === 'w') record0 = fd;
      return fd;
    }) as typeof fs.openSync);
    const write = vi.spyOn(fs, 'writeSync').mockImplementation(((fd: number, data: string | Uint8Array, ...rest: unknown[]) => {
      if (fd !== record0) return real.write(fd, data, ...rest);
      if (!first) throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
      first = false;
      return real.write(fd, Buffer.from(data as Uint8Array), 0, 20);
    }) as typeof fs.writeSync);
    let res: request.Response;
    try { res = await request(app).post(`/autonomous/sessions/${TOPIC}/stop`); } finally { write.mockRestore(); open.mockRestore(); }
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ ok: false, topic: String(TOPIC) });
    expect([stops, cancelled]).toEqual([[TOPIC], [TOPIC]]);
    expect(fs.readFileSync(file, 'utf8')).toBe(record);
  });
});
