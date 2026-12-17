import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { readSample, sampleWriter } from '../../src/lifeline/currentPolling.js';

let dir: string;
let l: any;
const lock = (ms: number) => fs.writeFileSync(path.join(dir, 'lifeline.lock'),
  JSON.stringify({ pid: process.pid, startedAt: new Date(ms).toISOString() }));
const sample = () => readSample(dir, Date.now());
function waitForRelease() {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  return { wait, release };
}
const drain = () => new Promise<void>(resolve => setImmediate(resolve));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poll-sample-'));
  lock(Date.now() - 1000);
  l = Object.assign(Object.create(TelegramLifeline.prototype), {
    projectConfig: { stateDir: dir }, config: { token: 'fixture' }, pollLoopId: 0,
    pollStartGen: 0, flushCount: 0, polling: false, bootPollHeldSinceMs: 0,
    reportSample: sampleWriter(dir, '1.3.2222'), conflict409EvidenceWritten: true,
  });
});
afterEach(() => {
  clearTimeout(l.pollTimeout);
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'current polling fixture' });
});

describe('lifeline sample', () => {
  it('distinguishes unresolved boot and lease wait from explicit inactive standby', () => {
    l.publishPollSample();
    expect(sample()).toBeNull();
    l.pollBootComplete = true;
    l.bootPollHeldSinceMs = Date.now();
    l.publishPollSample();
    expect(sample()).toBeNull();
    l.bootPollHeldSinceMs = 0;
    l.publishPollSample();
    expect(sample()?.polling).toBe(false);
    expect(fs.existsSync(path.join(dir, 'lifeline-poll-active.json'))).toBe(false);
  });

  it('checks both time boundaries and rejects a replaced lock even at the same PID', () => {
    l.reportSample(true);
    const ts = sample()!.ts;
    expect(readSample(dir, ts - 1)).toBeNull();
    expect(readSample(dir, ts + 30000)?.polling).toBe(true);
    expect(readSample(dir, ts + 30001)).toBeNull();
    lock(ts - 10);
    l.reportSample(false);
    expect(sample()).toBeNull();
  });

  it.each([
    ['lifeline-poll-sample.json', '"polling":true'],
    ['lifeline-poll-sample.json', '"polling":null'],
    ['lifeline-poll-sample.json', '"poll\\u0069ng":true'],
    ['lifeline-poll-sample.json', '"pid":-1'],
    ['lifeline-poll-sample.json', '"p\\u0069d":-1'],
    ['lifeline.lock', '"pid":-1'],
    ['lifeline.lock', '"p\\u0069d":-1'],
  ])('rejects a duplicate in %s even when the last value looks valid (%s)', (file, first) => {
    l.reportSample(false);
    const target = path.join(dir, file);
    const original = fs.readFileSync(target, 'utf8');
    expect(sample()?.polling).toBe(false);
    fs.writeFileSync(target, '{' + first + ',' + original.slice(1));
    expect(sample()).toBeNull();
    if (file === 'lifeline.lock') expect(sampleWriter(dir, '1.3.2222')).toBeUndefined();
    fs.writeFileSync(target, original);
    expect(sample()?.polling).toBe(false);
  });

  it('rejects unreadable, oversized, malformed and non-boolean observations', () => {
    const file = path.join(dir, 'lifeline-poll-sample.json');
    expect(sample()).toBeNull();
    l.reportSample(false);
    const original = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const bytes of ['{', ' '.repeat(1025), JSON.stringify({ ...original, polling: 'false' }),
      JSON.stringify({ ...original, version: 'private text' }), JSON.stringify({ ...original, pid: -1 })]) {
      fs.writeFileSync(file, bytes);
      expect(sample()).toBeNull();
    }
  });

  it('keeps each cancelled flush outstanding until both direct requests settle', async () => {
    l.pollBootComplete = true;
    const a = waitForRelease(), b = waitForRelease();
    const calls = [a.wait, b.wait];
    l.apiCall = vi.fn((method: string) => method === 'getUpdates' ? calls.shift() : Promise.resolve());
    for (let i = 0; i < 2; i++) {
      l.startPollAfterFlush(dir);
      await drain();
      l.cancelPollStart();
    }
    expect(calls).toHaveLength(0);
    b.release();
    await drain();
    l.publishPollSample();
    expect(sample()).toBeNull();
    a.release();
    await drain();
    expect(sample()?.polling).toBe(false);
  });

  it.each([false, true])('keeps retired batch uncertain through processing, replacement=%s', async replacement => {
    l.pollBootComplete = l.polling = true;
    const batch = waitForRelease();
    l.getUpdates = async () => [{ update_id: 1 }];
    l.processUpdate = () => batch.wait;
    l.saveOffset = vi.fn();
    const old = l.poll();
    await drain();
    l.polling = replacement;
    if (replacement) l.pollLoopId++;
    l.publishPollSample();
    expect(sample()).toBeNull();
    batch.release();
    await old;
    expect(l.saveOffset).toHaveBeenCalledOnce();
    expect(sample()?.polling).toBe(replacement);
  });

  it('retains uncertainty for the direct 409 recovery call', async () => {
    l.pollBootComplete = l.polling = true;
    l.consecutive409s = 19;
    const recovery = waitForRelease();
    l.getUpdates = async () => { throw new Error('409 Conflict'); };
    l.apiCall = vi.fn((method: string) => method === 'getUpdates' ? recovery.wait : Promise.resolve());
    const old = l.poll();
    await drain();
    expect(l.apiCall).toHaveBeenCalledWith('getUpdates', expect.anything());
    l.polling = false;
    l.publishPollSample();
    expect(sample()).toBeNull();
    recovery.release();
    await old;
    expect(sample()?.polling).toBe(false);
  });

  it('rejects a stopped server adapter while a tick drains', async () => {
    const pending = waitForRelease();
    const adapter = Object.assign(Object.create(TelegramAdapter.prototype), {
      polling: true, getUpdates: async () => { await pending.wait; return []; }, config: {},
    });
    const tick = adapter.poll();
    adapter.polling = false;
    expect(adapter.pollRetiring).toBe(true);
    pending.release();
    await tick;
    clearTimeout(adapter.pollTimeout);
    expect(adapter.pollRetiring).toBe(false);
  });
});
