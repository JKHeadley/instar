/**
 * A stop written in Slack ends the conversation it was written in, and no other one. Both ways in
 * are the server's own lines: the Slack message handler from commands/server.ts and the bridge
 * for the phone app from server/AgentServer.ts. The stop record, the held messages, the setup
 * states, the run files and the minute check are the real ones over an invented folder. Sessions
 * are entries in a table, and Slack is a stand-in: nothing is started, ended or sent. One case
 * does the same for a stop in the app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { stopAutonomousTopic } from '../../src/core/AutonomousSessions.js';
import { PERSON_STOPPED_TEXT, SlackRefusedHold, activeSlackRefusedHold, setActiveSlackRefusedHold } from '../../src/core/SlackRefusedHold.js';
import type { Message } from '../../src/core/types.js';
import type { StoppedCommands } from '../../src/core/stoppedCommands.js';
import { slackSyntheticTopicId } from '../../src/memory/topicRowCarrier.js';
import { EMERGENCY_STOP_USER_MESSAGES, emergencyStopUserMessage } from '../../src/messaging/shared/emergencyStopUserMessage.js';
import { OperatorStopTimes } from '../../src/messaging/wakeForMessage.js';
import { SessionMonitor } from '../../src/monitoring/SessionMonitor.js';
import * as setups from '../../src/recommended/setupState.js';
import { buildMobileSlackBridge, type MobileSlackBridge } from '../../src/server/mobileSlackRoutes.js';

const STOP = 'stop everything', PAUSE = 'pause', GUESS = 'please stop painting, write a list first', TELEGRAM_TOPIC = 71;
const CHANNEL = 'C0DEMO1', OTHER = 'C0DEMO2', ROOT = '100.000001', THREAD = `${CHANNEL}:${ROOT}`;

const stopFile = path.join(process.cwd(), 'src/core/slackConversationStop.ts');
const stopSlackConversation = fs.existsSync(stopFile)
  ? ((await import(/* @vite-ignore */ pathToFileURL(stopFile).href)) as Record<string, unknown>).stopSlackConversation : undefined;
const commandsFile = path.join(process.cwd(), 'src/core/stoppedCommands.ts');
const commandsLeftSentence = fs.existsSync(commandsFile)
  ? ((await import(/* @vite-ignore */ pathToFileURL(commandsFile).href)) as Record<string, unknown>).commandsLeftSentence : undefined;

const cut = (file: string, from: string, to: string): string => {
  const source = fs.readFileSync(path.join(process.cwd(), file), 'utf8');
  const a = source.indexOf(from), b = source.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`not found in ${file}: ${a < 0 ? from : to}`);
  return source.slice(a, b);
};
const run = (code: string, names: Record<string, unknown>): unknown => new Function(...Object.keys(names), ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText)(...Object.values(names));
const handlerLines = `${cut('src/commands/server.ts', 'slackAdapter.onMessage(async (message) => {', 'await slackRouteAndDispatch(message, slackDispatchOrHold);')}
  await slackRouteAndDispatch(message, slackDispatchOrHold); });`;
const bridgeLines = `return ${cut('src/server/AgentServer.ts', 'buildMobileSlackBridge({\n        adapter: options.slack', '\n      : null;')};`;

describe('a stop in Slack ends its own conversation', () => {
  let dir: string, alive: Set<string>, bound: Map<string, string>, escaped: string[], passedOn: string[], endFails: boolean;
  let said: Array<{ channel: string; text: string; thread?: string }>, told: Array<[string, string]>;
  let waiting: string[], threadsAlone: boolean, hold: SlackRefusedHold, stops: OperatorStopTimes, bridge: MobileSlackBridge;
  let onMessage: (message: unknown) => Promise<void>;
  let commands: StoppedCommands | null, ended: unknown[];

  const running = () => [...alive].sort();
  const slackSays = (text: string, channel = CHANNEL, thread?: string) => onMessage({
    id: 'm', content: text, channel: { type: 'slack', identifier: channel }, metadata: { ts: '200.000001', ...(thread ? { threadTs: thread } : {}) },
  });
  const phoneStops = (channelId: string, threadTs: string | null = null) =>
    (bridge.emergencyStop as (conv: unknown) => { stopped: boolean })({ id: -1, channelId, threadTs });
  const held = (id: string) => ({ id, content: `text ${id}`, metadata: {} }) as unknown as Message;
  const runFile = (topicId: number) => path.join(dir, 'autonomous', `${topicId}.local.md`);

  /** The memory of the server is gone, the file of the stops is still there. */
  const serverStartsAgain = () => { stops = new OperatorStopTimes(path.join(dir, 'state', 'operator-stop-times.json')); };
  /** The real minute check with the server's own question about a stop, over one conversation. */
  const minuteCheck = (id: number, name: string) => {
    const started: number[] = [];
    const history: Array<{ text: string; fromUser: boolean; timestamp: string }> = [];
    const personWrites = (text: string) => { history.push({ text, fromUser: true, timestamp: new Date(Date.now()).toISOString() }); };
    personWrites('an invented task');
    vi.advanceTimersByTime(60_000);
    const asks = run(`return { ${cut('src/commands/server.ts', 'operatorStoppedSince: (topicId, sinceMs) => {\n            let saved = 0;', 'sendToTopic: async (topicId, text) => {')} };`, {
      operatorStopTimes: { lastStop: (topicId: number) => stops.lastStop(topicId) }, _sharedOperatorStopSince: null,
    }) as { operatorStoppedSince: (topicId: number, sinceMs: number) => boolean };
    const monitor = new SessionMonitor({
      ...asks, getActiveTopicSessions: () => new Map([[id, name]]), captureSessionOutput: () => '',
      isSessionAlive: (n) => alive.has(n), getTopicHistory: () => history, sendToTopic: async () => ({}),
      sessionRecovery: { checkAndRecover: async () => ({ recovered: false }), restartStoppedConversation: async (topicId: number) => { started.push(topicId); return true; } } as never,
    }, { notificationCooldownMinutes: 0 });
    return { started, personWrites, twice: async () => { for (let i = 0; i < 2; i++) { vi.advanceTimersByTime(60_000); await monitor.poll(); } } };
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse('2030-01-01T00:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-stop-'));
    alive = new Set(['demo-channel', 'demo-thread', 'demo-other', 'demo-telegram']);
    bound = new Map([[CHANNEL, 'demo-channel'], [THREAD, 'demo-thread'], [OTHER, 'demo-other']]);
    commands = null; ended = []; escaped = []; passedOn = []; said = []; told = []; endFails = false; waiting = [CHANNEL, OTHER]; threadsAlone = true;
    stops = new OperatorStopTimes(path.join(dir, 'state', 'operator-stop-times.json'));
    hold = new SlackRefusedHold({
      stateFile: path.join(dir, 'hold.json'), redispatch: async () => 'refused', notifyConversation: async (key, text) => { told.push([key, text]); return true; },
      notifyOperator: async () => true, report: () => undefined, logger: { log: () => undefined, warn: () => undefined }, manualTimers: true,
    });
    setActiveSlackRefusedHold(hold);
    const end = (name: string, opts?: unknown) => { ended.push(opts); return !endFails && alive.delete(name); };
    const sessionManager = {
      listRunningSessions: () => running().map((name) => ({ id: name, tmuxSession: name })),
      isSessionAlive: (name: string) => alive.has(name), killSession: end, killSessionByTmuxName: end,
      sendKey: (name: string, key: string) => { escaped.push(`${name} ${key}`); },
      commandsAfterStop: async () => commands,
    };
    const slack = {
      onMessage: (handler: typeof onMessage) => { onMessage = handler; },
      resolveRoutingKey: (channel: string, thread?: string, own?: string) => (threadsAlone && thread && thread !== own ? `${channel}:${thread}` : channel),
      getSessionForChannel: (key: string) => bound.get(key) ?? null,
      sendToChannel: async (channel: string, text: string, o?: { thread_ts?: string }) => { said.push({ channel, text, ...(o?.thread_ts ? { thread: o.thread_ts } : {}) }); },
    };
    const dropWaiting = (key: string) => { waiting = waiting.filter((k) => k !== key); };
    const shared = { stopSlackConversation, commandsLeftSentence, holdAllSetups: (setups as Record<string, unknown>).holdAllSetups, activeSlackRefusedHold };
    run(handlerLines, {
      ...shared, slackAdapter: slack, sessionManager, config: { stateDir: dir }, emergencyStopUserMessage, _slackRefusedHold: hold,
      sentinel: { decideInboundDisposition: async (text: string) => ({ disposition: text === STOP ? 'kill' : text === PAUSE ? 'pause' : text === GUESS ? 'interrupt' : 'deliver' }) },
      recordOperatorStop: (id: number | null) => stops.record(id), slackDispatchOrHold: null, _inboundQueue: { onOperatorStop: dropWaiting },
      slackRouteAndDispatch: async (message: { content: string }) => { passedOn.push(message.content); },
    });
    bridge = run(bridgeLines, {
      ...shared, buildMobileSlackBridge, routeCtx: { conversationRegistry: { list: () => [] } },
      options: { slack, sessionManager, config: { stateDir: dir }, operatorStopRecorder: (id: number | null) => stops.record(id), dropWaitingMessages: dropWaiting },
    }) as MobileSlackBridge;
  });
  afterEach(() => {
    setActiveSlackRefusedHold(null);
    vi.restoreAllMocks();
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'slack-stop:cleanup' });
  });

  const ways: Record<string, (channel: string, thread?: string) => Promise<unknown>> = {
    'a Slack message': (channel, thread) => slackSays(STOP, channel, thread),
    'the phone app': async (channel, thread) => phoneStops(channel, thread ?? null),
  };
  describe.each(Object.entries(ways))('written as %s', (_way, stop) => {
    it('in a channel: only the session of that channel ends', async () => {
      await stop(CHANNEL);
      expect(running()).toEqual(['demo-other', 'demo-telegram', 'demo-thread']);
    });

    it('in a thread: the channel around it and the other conversations go on', async () => {
      await stop(CHANNEL, ROOT);
      expect(running()).toEqual(['demo-channel', 'demo-other', 'demo-telegram']);
    });

    it('with nothing running there: every other session goes on', async () => {
      alive.delete('demo-other');
      await stop(OTHER);
      expect(running()).toEqual(['demo-channel', 'demo-telegram', 'demo-thread']);
    });

    it('is recorded for that conversation, not for another one', async () => {
      await stop(CHANNEL, ROOT);
      expect(stops.lastStop(slackSyntheticTopicId(THREAD))).toBe(Date.now());
      expect(stops.lastStop(slackSyntheticTopicId(CHANNEL))).toBe(0);
      expect(stops.lastStop(TELEGRAM_TOPIC)).toBe(0);
    });

    it('drops the messages held for that conversation, tells that person, and keeps the others', async () => {
      await hold.hold(CHANNEL, held('a'), 'relay');
      await hold.hold(OTHER, held('b'), 'relay');
      told = [];
      await stop(CHANNEL);
      await vi.advanceTimersByTimeAsync(0);
      expect(hold.held().map((c) => c.routingKey)).toEqual([OTHER]);
      expect(told).toEqual([[CHANNEL, PERSON_STOPPED_TEXT]]);
    });

    it('drops the messages waiting in the queue for that conversation, and keeps the others', async () => {
      await stop(CHANNEL);
      expect(waiting).toEqual([OTHER]);
    });

    it('in a thread that has no session of its own: ends the session of its channel, which does the work', async () => {
      threadsAlone = false;
      await stop(CHANNEL, ROOT);
      expect(running()).toEqual(['demo-other', 'demo-telegram', 'demo-thread']);
      expect(stops.lastStop(slackSyntheticTopicId(CHANNEL))).toBe(Date.now());
    });

    it('holds the setup its session was running, not the setup of another conversation', async () => {
      setups.updateSetupState(dir, 'demo-one', { sessionName: 'demo-channel' });
      setups.updateSetupState(dir, 'demo-two', { sessionName: 'demo-telegram' });
      await stop(CHANNEL);
      const states = setups.readSetupStates(dir);
      expect([states['demo-one'].held, states['demo-two'].held]).toEqual([true, undefined]);
    });

    it('ends the run of that conversation only', async () => {
      fs.mkdirSync(path.join(dir, 'autonomous'), { recursive: true });
      const slackRun = runFile(slackSyntheticTopicId(CHANNEL)), telegramRun = runFile(TELEGRAM_TOPIC);
      for (const f of [slackRun, telegramRun]) fs.writeFileSync(f, '---\nactive: true\n---\nInvented goal.\n');
      await stop(CHANNEL);
      expect(fs.existsSync(slackRun) && /^active: true$/m.test(fs.readFileSync(slackRun, 'utf8'))).toBe(false);
      expect(fs.readFileSync(telegramRun, 'utf8')).toMatch(/^active: true$/m);
    });

    it('the minute check does not start it again, also after a restart, until the person writes there', async () => {
      const id = slackSyntheticTopicId(CHANNEL), check = minuteCheck(id, 'demo-channel');
      await stop(CHANNEL);
      serverStartsAgain();
      await check.twice();
      expect(alive.has('demo-channel')).toBe(false);
      expect(check.started).toEqual([]);
      check.personWrites('please go on');
      await check.twice();
      expect(check.started).toEqual([id]);
    });
  });

  it('a stop in the app holds after a restart too, under the number of its own conversation', async () => {
    const appTopic = -4711, check = minuteCheck(appTopic, 'demo-app');
    const lines = `return { ${cut('src/server/AgentServer.ts', 'onEmergencyStop: (alias, _scope) => {', 'mediaMaxStoreBytes:')} };`;
    const app = run(lines, { stopAutonomousTopic, options: { config: { stateDir: dir }, operatorStopRecorder: (id: number) => stops.record(id) } }) as { onEmergencyStop: (alias: number) => void };
    app.onEmergencyStop(appTopic);
    serverStartsAgain();
    await check.twice();
    expect(check.started).toEqual([]);
    check.personWrites('please go on');
    await check.twice();
    expect(check.started).toEqual([appTopic]);
  });

  it('the answer says what happened, with the words Telegram uses', async () => {
    await slackSays(STOP);
    expect(said).toEqual([{ channel: CHANNEL, text: EMERGENCY_STOP_USER_MESSAGES.killed }]);
  });

  it('the answer to a stop in a thread stands in that thread', async () => {
    await slackSays(STOP, CHANNEL, ROOT);
    expect(said).toEqual([{ channel: CHANNEL, text: EMERGENCY_STOP_USER_MESSAGES.killed, thread: ROOT }]);
  });

  it('says so when nothing was running there', async () => {
    await slackSays(STOP, 'C0DEMO3');
    expect(said).toEqual([{ channel: 'C0DEMO3', text: EMERGENCY_STOP_USER_MESSAGES['no-session'] }]);
    expect(phoneStops('C0DEMO3')).toEqual({ stopped: false });
  });

  it('says so when the session could not be ended', async () => {
    endFails = true;
    await slackSays(STOP);
    expect(said).toEqual([{ channel: CHANNEL, text: EMERGENCY_STOP_USER_MESSAGES['kill-failed'] }]);
    expect(phoneStops(CHANNEL)).toEqual({ stopped: false });
  });

  it('ends the session although the stop could not be recorded', async () => {
    stops.record = () => { throw new Error('no room on the disk'); };
    await slackSays(STOP);
    expect(alive.has('demo-channel')).toBe(false);
    expect(phoneStops(OTHER)).toEqual({ stopped: true });
    expect(running()).toEqual(['demo-telegram', 'demo-thread']);
  });

  it('a stop that a model only suspects interrupts that session, which lives and gets the message', async () => {
    await slackSays(GUESS);
    expect([escaped, passedOn, said]).toEqual([['demo-channel Escape'], [GUESS], []]);
    expect(running()).toHaveLength(4);
  });

  it('a command that goes on after the stop is named, whichever way the stop came', async () => {
    commands = { state: 'running', names: ['preview'] };
    const sentence = 'The session has ended, but something it started is still running: preview.';
    await slackSays(STOP);
    await vi.advanceTimersByTimeAsync(0);
    phoneStops(CHANNEL, ROOT);
    await vi.advanceTimersByTimeAsync(0);
    expect(said).toEqual([
      { channel: CHANNEL, text: EMERGENCY_STOP_USER_MESSAGES.killed.replace('Session terminated.', sentence) },
      { channel: CHANNEL, text: sentence, thread: ROOT },
    ]);
    expect(ended).toEqual([{ endCommands: true }, { endCommands: true }]);
  });

  it('a pause and an ordinary message do what they did', async () => {
    await slackSays(PAUSE);
    await slackSays('an ordinary message');
    expect(escaped).toEqual(['demo-channel Escape']);
    expect(passedOn).toEqual(['an ordinary message']);
    expect(running()).toHaveLength(4);
  });
});
