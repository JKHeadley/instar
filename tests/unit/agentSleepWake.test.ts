/**
 * Unit tests — agent hard-sleep wake-trigger helper (the lifeline side of the
 * stop+wake handshake). Both sides: marker present → wake-request written; marker
 * absent → cancel any pending stop (steady-state awake never writes).
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeWakeRequestIfSlept } from '../../src/lifeline/agentSleepWake.js';

function tmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wake-helper-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  return dir;
}

describe('writeWakeRequestIfSlept', () => {
  it('propagates a failed sleep cancellation so polling cannot confirm the update', () => {
    const dir = tmp();
    const request = path.join(dir, 'state', 'sleep-requested.json');
    fs.writeFileSync(request, '{}');
    const unlink = vi.spyOn(SafeFsExecutor, 'safeUnlinkSync').mockImplementationOnce(() => {
      throw Object.assign(new Error('read-only state'), { code: 'EROFS' });
    });
    try {
      expect(() => writeWakeRequestIfSlept(dir, new Date().toISOString())).toThrow('read-only state');
      expect(fs.existsSync(request)).toBe(true);
    } finally {
      unlink.mockRestore();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' });
    }
  });

  it.each([
    ['wakes the server for a photo that was still downloading when the server was stopped', true],
    ['wakes the server for a queued message when it was stopped between two replays', false],
  ])('%s', async (_name, photo) => {
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const { MessageQueue } = await import('../../src/lifeline/MessageQueue.js');
    const dir = tmp();
    const has = (name: string) => fs.existsSync(path.join(dir, 'state', name));
    const supervisor = { healthy: true };
    const stop = () => { fs.writeFileSync(path.join(dir, 'state', 'slept-marker.json'), '{}'); supervisor.healthy = false; };
    const queue = new MessageQueue(dir);
    let reachable = photo;
    const delivered: string[] = [];
    const lifeline = Object.assign(Object.create(TelegramLifeline.prototype), {
      config: { chatId: '42' }, projectConfig: { stateDir: dir }, supervisor, queue,
      secretRefusedLastAt: 0, shouldSendQueueAck: () => false, sendFixedNotice: async () => {},
      downloadPhoto: async () => { stop(); return path.join(dir, 'made-up.jpg'); },
      forwardToServerClassified: async (_topic: number, text: string) => {
        if (!reachable) return 'transient';
        delivered.push(text);
        return 'ok';
      },
    });
    try {
      expect(lifeline.replayWaiting).toBeTypeOf('function');
      await lifeline.processUpdateAdmitted({ update_id: 1, message: {
        message_id: 7, message_thread_id: 9, date: 1_767_225_600, from: { id: 8, first_name: 'Test' }, chat: { id: 42, type: 'supergroup' },
        ...(photo ? { photo: [{ file_id: 'made-up', width: 1, height: 1 }] } : { text: 'hello' }),
      } });
      if (!photo) stop();
      expect(queue.length).toBe(1);
      expect(has('wake-requested.json')).toBe(false);
      lifeline.replayWaiting();
      expect(has('wake-requested.json')).toBe(true);
      expect(delivered).toEqual([]);

      // The server is back: the message goes out once, and an empty queue asks for nothing.
      for (const name of ['wake-requested.json', 'slept-marker.json']) SafeFsExecutor.safeUnlinkSync(path.join(dir, 'state', name), { operation: 'test-wake' });
      Object.assign(supervisor, { healthy: true }); reachable = true;
      for (let i = 0; i < 2; i++) { lifeline.replayWaiting(); await vi.waitFor(() => expect(queue.length).toBe(0)); }
      expect(delivered).toHaveLength(1);
      stop();
      lifeline.replayWaiting();
      expect(has('wake-requested.json')).toBe(false);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' });
    }
  });

  it('withdraws a sleep request that waits while a message lies in the queue', async () => {
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const dir = tmp();
    const request = path.join(dir, 'state', 'sleep-requested.json');
    fs.writeFileSync(request, '{}');
    const replay = vi.fn(async () => {});
    const lifeline = Object.assign(Object.create(TelegramLifeline.prototype), {
      projectConfig: { stateDir: dir }, supervisor: { healthy: true }, queue: { length: 1 }, replayQueue: replay,
    });
    try {
      expect(lifeline.replayWaiting).toBeTypeOf('function');
      lifeline.replayWaiting();
      expect(fs.existsSync(request)).toBe(false);
      expect(replay).toHaveBeenCalledTimes(1);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' });
    }
  });

  // Seen in reading: the check before the forward cannot know of a request the server writes during it.
  it.each([
    ['withdraws a sleep request written while a message was being handed over', 'sleep-requested.json', false],
    ['wakes a server that was stopped while a message was being handed over', 'slept-marker.json', true],
  ])('%s', async (_name, written, wakes) => {
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const dir = tmp();
    const lifeline = Object.assign(Object.create(TelegramLifeline.prototype), {
      config: { token: 'made-up' }, projectConfig: { stateDir: dir, port: 1 }, legacyStrictServer: false,
      addIngressSecretHeader: () => {},
    });
    const sent = vi.fn(async () => {
      fs.writeFileSync(path.join(dir, 'state', written), '{}');
      return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', sent);
    try {
      const outcome = await lifeline.forwardToServerClassified(9, 'hello', {
        message_id: 7, message_thread_id: 9, date: 1_767_225_600, from: { id: 8, first_name: 'Test' }, chat: { id: 42, type: 'supergroup' }, text: 'hello',
      });
      expect(outcome).toBe('ok');
      expect(sent).toHaveBeenCalledTimes(1);
      expect(fs.existsSync(path.join(dir, 'state', 'sleep-requested.json'))).toBe(false);
      expect(fs.existsSync(path.join(dir, 'state', 'wake-requested.json'))).toBe(wakes);
    } finally {
      vi.unstubAllGlobals();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' });
    }
  });

  it('no-op when the server is NOT asleep (no slept-marker)', () => {
    const dir = tmp();
    try {
      expect(writeWakeRequestIfSlept(dir, new Date().toISOString())).toBe(false);
      expect(fs.existsSync(path.join(dir, 'state', 'wake-requested.json'))).toBe(false);
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' }); }
  });

  it('writes wake-requested.json when a slept-marker is present', () => {
    const dir = tmp();
    try {
      fs.writeFileSync(path.join(dir, 'state', 'slept-marker.json'), JSON.stringify({ sleptAt: new Date().toISOString() }));
      const iso = new Date().toISOString();
      expect(writeWakeRequestIfSlept(dir, iso)).toBe(true);
      const p = path.join(dir, 'state', 'wake-requested.json');
      expect(fs.existsSync(p)).toBe(true);
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      expect(data.requestedBy).toBe('TelegramLifeline');
      expect(data.requestedAt).toBe(iso);
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' }); }
  });
});
