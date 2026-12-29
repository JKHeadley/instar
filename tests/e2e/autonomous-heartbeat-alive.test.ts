/**
 * The message "my work here has stopped" over real run files, the real lookup of the running session,
 * the real lasting store and the real one-voice lease. Sessions and the send are stand-ins.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StateManager } from '../../src/core/StateManager.js';
import { AutonomousProgressHeartbeat, endedByAPerson, openRunsWithSession } from '../../src/monitoring/AutonomousProgressHeartbeat.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { AutonomousHeartbeatRunStateStore } from '../../src/monitoring/AutonomousHeartbeatRunStateStore.js';
import { readAutonomousRunMarkers } from '../../src/core/AutonomousSessions.js';
import { RUN_STOPPED_NOTICE } from '../../src/messaging/userNotices.js';

const MIN = 60_000;
const TOPIC = 7777;

describe('an open run in the files of the agent', () => {
  let stateDir: string, now: number, hour: number, running: Array<{ tmuxSession: string; telegramTopicId?: number }>;
  let state: StateManager, recorded: string, sent: Array<{ topicId: number; text: string }>, hb: AutonomousProgressHeartbeat;

  const runFile = (extra: string[] = [], startedMinutesAgo = 120) => {
    fs.mkdirSync(path.join(stateDir, 'autonomous'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'autonomous', `${TOPIC}.local.md`), ['---', 'active: true', 'paused: false',
      `report_topic: ${TOPIC}`, 'goal: "a made-up goal"', `started_at: "${new Date(now - startedMinutesAgo * MIN).toISOString()}"`,
      'duration_seconds: 86400', ...extra, '---', ''].join('\n'));
  };
  const ended = (id: string, startedMinutesAgo: number, endedReason: string) => state.saveSession({ id, name: id, status: 'killed',
    tmuxSession: 'demo-closed', telegramTopicId: TOPIC, startedAt: new Date(now - startedMinutesAgo * MIN).toISOString(), endedReason });
  /** What a start of the server builds. */
  const serverStarts = () => {
    state = new StateManager(stateDir);
    hb = new AutonomousProgressHeartbeat({
      listActiveAutonomousRuns: (heldStop) => openRunsWithSession(stateDir, running as never, {
        getTopicForSession: (name) => (name === recorded ? TOPIC : null),
        getSessionForTopic: () => recorded,
        registerTopicSession: (_topic, name) => { recorded = name; },
      }, heldStop),
      getRunMarkers: (topicId) => readAutonomousRunMarkers(stateDir, topicId),
      isSessionAlive: (name) => running.some((s) => s.tmuxSession === name),
      endedByPerson: (topicId, name) => endedByAPerson(state.listSessions(), topicId, name),
      getTopicHistory: () => [],
      localHour: () => hour,
      proxyCoordinator: new ProxyCoordinator(),
      runStateStore: new AutonomousHeartbeatRunStateStore(path.join(stateDir, 'state', 'autonomous-heartbeat.json'), () => now),
      sendMessage: async (topicId, text) => { sent.push({ topicId, text }); },
      now: () => now,
    }, { enabled: true, dryRun: false });
  };
  const minutes = async (n: number) => { for (let i = 0; i < n; i++) { await hb.tick(); now += MIN; } };

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-stopped-'));
    now = Date.now(); hour = 12; sent = []; recorded = 'demo-closed'; running = [];
    runFile(); serverStarts();
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/autonomous-heartbeat-alive.test.ts' });
  });

  it('whose session is gone is told once, also across a start of the server', async () => {
    await minutes(30);
    serverStarts();
    await minutes(30);
    expect(sent).toEqual([{ topicId: TOPIC, text: RUN_STOPPED_NOTICE }]);
  });

  it('that stops at night is told in the morning also when its own time is over by then, but not when it worked again', async () => {
    const night = async (worksAgain: boolean) => {
      runFile();
      hour = 22;
      await minutes(30);
      serverStarts();
      if (worksAgain) running = [{ tmuxSession: 'demo-closed', telegramTopicId: TOPIC }];
      await minutes(5);
      // The files are read by the real clock, so the end of its time comes by a shorter time: started two hours ago, one allowed.
      const file = path.join(stateDir, 'autonomous', `${TOPIC}.local.md`);
      fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('duration_seconds: 86400', 'duration_seconds: 3600'));
      running = [];
      await minutes(90);
      expect(sent).toEqual([]);
      hour = 8;
      await minutes(60);
    };
    await night(true);
    expect(sent).toEqual([]);
    await night(false);
    expect(sent).toEqual([{ topicId: TOPIC, text: RUN_STOPPED_NOTICE }]);
  });

  it('whose session a person ended is never told, also after the record of that session is gone; a later one that breaks off is', async () => {
    ended('demo-by-hand', 60, 'operator-kill');
    await minutes(30);
    state.removeSession('demo-by-hand');
    serverStarts();
    await minutes(60);
    expect(sent).toEqual([]);
    running = [{ tmuxSession: 'demo-closed', telegramTopicId: TOPIC }];
    await minutes(5);
    running = [];
    ended('demo-by-hand', 60, 'operator-kill');
    ended('demo-broke-off', 5, 'process-exited');
    await minutes(30);
    expect(sent).toEqual([{ topicId: TOPIC, text: RUN_STOPPED_NOTICE }]);
  });

  it('that a session under another name works on is not told as stopped, and the topic finds that session again', async () => {
    running = [{ tmuxSession: 'demo-at-work', telegramTopicId: TOPIC }];
    await minutes(60);
    expect(sent).toEqual([]);
    expect(recorded).toBe('demo-at-work');
  });

  it('that is over by its own time is not told, also when a move of its conversation was left unfinished', async () => {
    const left = [`move_suspended_at: "${new Date(now).toISOString()}"`];
    runFile(left, 25 * 60); // the run had 24 hours
    await minutes(60);
    expect(sent).toEqual([]);
    runFile(left);
    await minutes(60);
    expect(sent).toHaveLength(1); // within its time the unfinished move is told
  });

  it('that somebody stopped is not told', async () => {
    runFile([`stopped_at: "${new Date(now).toISOString()}"`]);
    await minutes(60);
    expect(sent).toEqual([]);
  });
});
