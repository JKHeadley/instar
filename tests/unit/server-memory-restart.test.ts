import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ResourceSampler } from '../../src/monitoring/ResourceSampler.js';
import { ResourceLedger } from '../../src/monitoring/ResourceLedger.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ForegroundRestartWatcher } from '../../src/core/ForegroundRestartWatcher.js';
import { onRestartRequested } from '../../src/core/restartRequestSignal.js';
import { removeActiveRestartRequestFile } from '../../src/core/restartRequestFile.js';
import { mergeHoldPath } from '../../src/core/PlannedRestartVerifyGuard.js';
import { ServerSupervisor } from '../../src/lifeline/ServerSupervisor.js';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { MessageQueue } from '../../src/lifeline/MessageQueue.js';
import * as locks from '../../src/lifeline/lifelineLock.js';

let dir: string;
let flag: string;
const updater = () => new AutoUpdater({ getInstalledVersion: () => '0.0.0' } as any, {} as any, dir);
const supervised = () => vi.spyOn(locks, 'provenLifelineRecords').mockReturnValue([{ pid: 42 }]);

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-limit-'));
  flag = path.join(dir, 'state', 'restart-requested.json');
  fs.mkdirSync(path.join(dir, 'state', 'local-verify'), { recursive: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/server-memory-restart.test.ts' });
});

it('asks for a memory restart while a healthy session keeps working', async () => {
  supervised();
  const service = updater();
  service.setSessionDeps({ listRunningSessions: () => [{ name: 'orbit' }] });
  expect(service.getRestartBlockers()).toContain('orbit');
  expect(await service.requestMemoryRestart()).toBe(true);
  expect(fs.existsSync(flag)).toBe(true);
});

it('ignores a known version with automatic installation off but waits for an installation', async () => {
  supervised();
  const service = updater();
  service.setAutoApply(false);
  Object.assign(service, { pendingUpdate: '0.0.1', isApplying: true });
  expect(await service.requestMemoryRestart()).toBe('an update');
  expect(fs.existsSync(flag)).toBe(false);
  Object.assign(service, { isApplying: false });
  expect(await service.requestMemoryRestart()).toBe(true);
  expect(JSON.parse(fs.readFileSync(flag, 'utf8')).targetVersion).toBeUndefined();
});

it('records the active hold on reading ten and revises the same quiet finding until publication', async () => {
  supervised();
  const service = updater();
  let kind = 'pairing';
  service.setRestartHold('fixture', () => kind ? [{ name: kind, until: Date.now() + 60_000, reason: 'pending' }] : []);
  const ledger = new ResourceLedger({ dbPath: ':memory:' });
  const sampler = new ResourceSampler({
    ledger, getSessionPids: () => [], totalMemoryFn: () => 48 * 1024 ** 3,
    memoryUsageFn: () => ({ rss: 12 * 1024 ** 3 + 1, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 }),
    requestMemoryRestart: () => service.requestMemoryRestart(),
  });
  const reporter = DegradationReporter.getInstance();
  const feedback = vi.fn(async () => {});
  const feature = 'ResourceSampler.memoryRestart';
  const rows = () => reporter.getEvents().filter(row => row.feature === feature);
  try {
    reporter.configure({ stateDir: dir, agentName: 'Glider', instarVersion: '0.0.0' });
    reporter.connectDownstream({ feedbackSubmitter: feedback });
    for (let i = 0; i < 9; i++) await sampler.tick();
    expect(rows()).toHaveLength(0);
    await sampler.tick();
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ recordOnly: true, internalOnly: true, reported: true, alerted: false });
    expect(rows()[0].reason).toContain('restart held by pairing');
    const opened = rows()[0].timestamp;
    await sampler.tick();
    kind = 'transfer';
    await sampler.tick();
    expect(fs.existsSync(flag)).toBe(false);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].reason).toContain('restart held by transfer');
    kind = '';
    await sampler.tick();
    expect(fs.existsSync(flag)).toBe(true);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].reason).toContain('restart asked for');
    const disk = JSON.parse(fs.readFileSync(path.join(dir, 'degradations.json'), 'utf8'))
      .filter((row: { feature: string }) => row.feature === feature);
    expect(disk).toHaveLength(1);
    expect(disk[0]).toMatchObject({ timestamp: opened, reason: rows()[0].reason });
    expect(feedback).not.toHaveBeenCalled();
  } finally {
    ledger.close();
    DegradationReporter.resetForTesting();
  }
});

it('waits for supervision, automatic updates, verification and landing without reserving the day', async () => {
  const service = updater();
  expect(await service.requestMemoryRestart()).toBe('missing supervisor');
  supervised();
  Object.assign(service, { pendingUpdate: '0.0.1' });
  expect(await service.requestMemoryRestart()).toBe('an update');
  Object.assign(service, { pendingUpdate: null });
  const run = path.join(dir, 'state', 'local-verify', 'inflight.json');
  fs.writeFileSync(run, JSON.stringify({ pid: null, startedAt: Date.now(), attemptToken: 'fixture' }));
  expect(await service.requestMemoryRestart()).toBe('verification or merge');
  fs.writeFileSync(run, '{}');
  fs.writeFileSync(mergeHoldPath(dir), JSON.stringify({ v: 1, phase: 'handoff', since: Date.now() }));
  expect(await service.requestMemoryRestart()).toBe('verification or merge');
  fs.writeFileSync(mergeHoldPath(dir), '{}');
  expect(fs.existsSync(flag)).toBe(false);
  expect(await service.requestMemoryRestart()).toBe(true);
});

it('leaves an update alone even if it arrives during lease renewal', async () => {
  supervised();
  const service = updater();
  const update = JSON.stringify({ requestedBy: 'auto-updater', targetVersion: '0.0.1', plannedRestart: true });
  const detach = onRestartRequested(() => {
    fs.writeFileSync(flag, update);
    return Promise.resolve('confirmed' as const);
  });
  try {
    expect(await service.requestMemoryRestart()).toBe('another planned restart');
    expect(fs.readFileSync(flag, 'utf8')).toBe(update);
  } finally { detach(); }
  expect(await service.requestMemoryRestart()).toBe('another planned restart');
  expect(fs.readFileSync(flag, 'utf8')).toBe(update);
  expect(removeActiveRestartRequestFile(flag, update)).toBe(true);
  expect(await service.requestMemoryRestart()).toBe(true);
});

it('a leading supervisor waits for admission and replays one arrival once across a daily restart', async () => {
  supervised();
  const announced = vi.fn(() => Promise.resolve('confirmed' as const));
  const detach = onRestartRequested(announced);
  try {
    expect(await updater().requestMemoryRestart()).toBe(true);
  } finally { detach(); }
  const data = JSON.parse(fs.readFileSync(flag, 'utf8'));
  expect(data).toMatchObject({ plannedRestart: true, bypassHolds: false, requestedBy: 'server-memory' });
  expect(data.targetVersion).toBeUndefined();
  expect(announced).toHaveBeenCalledWith({ requestedBy: data.requestedBy, requestedAt: data.requestedAt, reason: data.reason });
  const notify = vi.fn();
  const watcher = new ForegroundRestartWatcher({ stateDir: dir, exitOnRestart: false, onRestartDetected: notify });
  await (watcher as any).check();
  expect(notify).not.toHaveBeenCalled();
  const queue = new MessageQueue(dir, { credentialScrubEnabled: () => false });
  const arrival = { id: 'tg-7', topicId: 4, text: 'Is the kite ready?', fromUserId: 5,
    fromFirstName: 'Glider', timestamp: new Date().toISOString() };
  let ready = false;
  const restart = vi.fn(() => queue.enqueue(arrival));
  const supervisor = Object.assign(Object.create(ServerSupervisor.prototype), {
    stateDir: dir, plannedLeaseAdmission: () => ready ? 'ready' : 'wait', performGracefulRestart: restart,
  });
  await supervisor.checkRestartRequest();
  expect(restart).not.toHaveBeenCalled();
  ready = true;
  await supervisor.checkRestartRequest();
  await supervisor.checkRestartRequest();
  expect(restart).toHaveBeenCalledTimes(1);
  expect(fs.existsSync(flag)).toBe(false);
  const answer = vi.fn(async (_topic: number, _text: string) => 'ok');
  const lifeline = Object.assign(Object.create(TelegramLifeline.prototype), {
    queue, config: { chatId: '4' }, secretRefusedLastAt: 0, forwardToServerClassified: answer, sendFixedNotice: vi.fn(),
  });
  await lifeline.replayQueue();
  expect(queue.enqueue(arrival)).toBe(false);
  await lifeline.replayQueue();
  expect(answer).toHaveBeenCalledTimes(1);
  expect(answer.mock.calls[0].slice(0, 2)).toEqual([arrival.topicId, arrival.text]);
  expect(queue.peek()).toHaveLength(0);
  const at = JSON.parse(fs.readFileSync(path.join(dir, 'state', 'auto-updater.json'), 'utf8')).memoryRestartAt;
  const clock = vi.spyOn(Date, 'now').mockReturnValue(at + 24 * 60 * 60_000 - 1);
  expect(await updater().requestMemoryRestart()).toBe('the 24-hour limit');
  clock.mockReturnValue(at + 24 * 60 * 60_000);
  expect(await updater().requestMemoryRestart()).toBe(true);
});
