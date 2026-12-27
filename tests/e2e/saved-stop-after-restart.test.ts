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
