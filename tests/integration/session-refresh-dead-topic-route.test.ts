/**
 * POST /sessions/refresh on a DEAD-but-still-mapped topic session (2026-10-14:
 * the 2.0 desk was reaped and the route answered `session_not_found`, so only an
 * inbound user message could bring it back). The route now respawns it directly
 * through the real SessionRefresh + respawner, synchronously (200); every other
 * refusal is unchanged.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SessionRefresh, type SessionRefreshDeps } from '../../src/core/SessionRefresh.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import type { StateManager } from '../../src/core/StateManager.js';
import type { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import type { TopicResumeMap } from '../../src/core/TopicResumeMap.js';

const AUTH = { Authorization: 'Bearer t', 'Content-Type': 'application/json' };

describe('POST /sessions/refresh — dead mapped topic session (integration)', () => {
  let srv: import('node:http').Server | null = null;
  let dir = '';

  afterEach(async () => {
    if (srv) await new Promise<void>((r) => srv!.close(() => r()));
    srv = null;
    if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/session-refresh-dead-topic-route.test.ts:cleanup' });
    dir = '';
  });

  async function boot(opts: { alive: boolean; mappedTo: string; running: boolean; placement?: SessionRefreshDeps['deadTopicPlacement'] }) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-dead-'));
    const respawner = vi.fn(async (_n: string, _t: number, _p: string | undefined) => 'echo-desk');
    const killSession = vi.fn().mockReturnValue(true);
    const remove = vi.fn();
    const refresh = new SessionRefresh({
      deadTopicPlacement: opts.placement,
      sessionManager: { killSession, isSessionAlive: vi.fn().mockReturnValue(opts.alive) } as unknown as SessionManager,
      state: {
        listSessions: vi.fn().mockReturnValue(opts.running ? [{ id: 'st-1', tmuxSession: 'echo-desk' }] : []),
      } as unknown as StateManager,
      telegram: {
        getTopicForSession: vi.fn().mockReturnValue(52075),
        getSessionForTopic: vi.fn().mockReturnValue(opts.mappedTo),
      } as unknown as TelegramAdapter,
      topicResumeMap: { findUuidForSession: vi.fn(), save: vi.fn(), remove } as unknown as TopicResumeMap,
      respawner,
    });
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: 't', stateDir: dir, port: 0 }, startTime: new Date(), sessionRefresh: refresh } as never));
    const url = await new Promise<string>((resolve) => {
      srv = app.listen(0, () => resolve(`http://127.0.0.1:${(srv!.address() as AddressInfo).port}`));
    });
    return { url, respawner, killSession, remove };
  }

  const post = (url: string, body: Record<string, unknown>) =>
    fetch(`${url}/sessions/refresh`, { method: 'POST', headers: AUTH, body: JSON.stringify(body) });

  const dead = { alive: false, mappedTo: 'echo-desk', running: false };
  const local = () => ({
    self: () => 'local',
    activeOwner: vi.fn((_key: string): string | null => 'local'),
    hardPin: vi.fn((_key: string): string | null => null),
    displayName: (id: string) => id === 'peer-id' ? 'Pine' : 'Oak',
  });

  it('forwards a fresh restart only to the live holder and names it in the answer', async () => {
    const placement = local();
    placement.activeOwner.mockReturnValue(null);
    const send = vi.fn(async (id: string, cmd: { type: string; restartTopic?: number; topicId?: number }) => {
      if (cmd.type === 'session-status') {
        if (id === 'absent') throw new Error('offline');
        return { ok: true, result: { restartStatus: { topic: cmd.restartTopic, recordId: 'pine-record' } } };
      }
      return { ok: true, result: { ok: true, newSessionName: 'pine-new', topicId: cmd.topicId } };
    });
    const mesh = { ...placement, peers: () => ['absent', 'peer-id'], send, profileAt: () => '2025-02-01T10:00:00Z' };
    const { url, respawner, remove } = await boot({ ...dead, placement: mesh });
    const opts = { fresh: true, followUpPrompt: 'Continue the sketch', reason: 'new settings' };
    const res = await post(url, { sessionName: dead.mappedTo, ...opts });
    expect(await res.json()).toMatchObject({ ok: true, restartedOn: 'Pine', newSessionName: 'pine-new' });
    expect(send).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenLastCalledWith('peer-id', expect.objectContaining({
      type: 'refresh-live-topic', recordId: 'pine-record', profileAt: mesh.profileAt(), ...opts,
    }), expect.any(Number));
    expect(remove).not.toHaveBeenCalled();
    expect(respawner).not.toHaveBeenCalled();
  });

  it('cannot turn missing status into permission by repeating an HTTP request', async () => {
    const placement = local();
    placement.activeOwner.mockReturnValue(null);
    const mesh = { ...placement, peers: () => ['pine'], send: async () => ({ ok: true, result: {} }) };
    const { url, respawner } = await boot({ ...dead, placement: mesh });
    for (const messageId of [1, 2]) {
      const res = await post(url, { sessionName: dead.mappedTo, force: true, reason: 'telegram-/restart', messageId });
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ code: 'restart_waiting' });
    }
    expect(respawner).not.toHaveBeenCalled();
  });

  it('restarts on the active owner without consulting a remote pin at either check', async () => {
    const placement = local();
    placement.hardPin.mockReturnValue('peer-id');
    const { url, respawner, remove } = await boot({ ...dead, placement });
    const res = await post(url, { sessionName: 'echo-desk' });
    expect(res.status).toBe(200);
    expect(placement.activeOwner).toHaveBeenCalledTimes(2);
    expect(placement.hardPin).not.toHaveBeenCalled();
    expect(respawner).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('still refuses a remote pin when the active owner cannot be read', async () => {
    const placement = local();
    placement.activeOwner.mockImplementation(() => { throw new Error('unavailable'); });
    placement.hardPin.mockReturnValue('peer-id');
    const { url, respawner, remove } = await boot({ ...dead, placement });
    const res = await post(url, { sessionName: 'echo-desk', fresh: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'topic_elsewhere', error: expect.stringMatching(/Pine.*It was not restarted here\. Restart it there, or move the conversation here first\.$/) });
    expect(placement.hardPin).toHaveBeenCalledWith('52075');
    expect(respawner).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('restarts an unowned conversation whose remote pin is suspended', async () => {
    const placement = { ...local(), pinSuspended: vi.fn((_key: string) => true) };
    placement.activeOwner.mockReturnValue(null);
    placement.hardPin.mockReturnValue('peer-id');
    const { url, respawner } = await boot({ ...dead, placement });
    expect((await post(url, { sessionName: 'echo-desk' })).status).toBe(200);
    expect(placement.pinSuspended).toHaveBeenCalledWith('52075');
    expect(respawner).toHaveBeenCalledTimes(1);
  });

  it.each(['hardPin', 'activeOwner'] as const)('refuses a remote %s before clearing a saved conversation', async source => {
    const placement = local();
    if (source === 'hardPin') placement.activeOwner.mockReturnValue(null);
    placement[source].mockReturnValue('peer-id');
    const { url, respawner, killSession, remove } = await boot({ ...dead, placement });
    const res = await post(url, { sessionName: 'echo-desk', fresh: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'topic_elsewhere', error: expect.stringMatching(/Pine.*It was not restarted here\. Restart it there, or move the conversation here first\.$/) });
    expect(placement[source]).toHaveBeenCalledTimes(1);
    expect(placement[source]).toHaveBeenCalledWith('52075');
    expect(respawner).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(killSession).not.toHaveBeenCalled();
  });

  it('checks again before spending the rate allowance or forgetting the saved conversation', async () => {
    const placement = local();
    placement.activeOwner.mockReturnValueOnce('local').mockReturnValueOnce('peer-id');
    const { url, respawner, remove } = await boot({ ...dead, placement });
    const res = await post(url, { sessionName: 'echo-desk', fresh: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'topic_elsewhere', error: expect.stringMatching(/Pine.*It was not restarted here\. Restart it there, or move the conversation here first\.$/) });
    expect(placement.activeOwner).toHaveBeenCalledTimes(2);
    expect(respawner).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect((await post(url, { sessionName: 'echo-desk' })).status).toBe(200);
  });

  it.each(['local', 'unreadable'])('keeps the existing revival for %s placement', async mode => {
    const placement = local();
    if (mode === 'local') placement.hardPin.mockReturnValue('local');
    else placement.activeOwner.mockImplementation(() => { throw new Error('unavailable'); });
    const { url, respawner } = await boot({ ...dead, placement });
    expect((await post(url, { sessionName: 'echo-desk' })).status).toBe(200);
    expect(respawner).toHaveBeenCalledTimes(1);
  });

  it('a dead session the topic still maps to is respawned synchronously (200), no kill', async () => {
    const { url, respawner, killSession } = await boot({ alive: false, mappedTo: 'echo-desk', running: false });
    const res = await post(url, { sessionName: 'echo-desk', followUpPrompt: 'rebuild' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, respawnedDead: true, topicId: 52075, newSessionName: 'echo-desk' });
    expect(respawner).toHaveBeenCalledWith('echo-desk', 52075, 'rebuild');
    expect(killSession).not.toHaveBeenCalled();
  });

  it('a topic now mapped to another session keeps the old 409 session_not_found', async () => {
    const { url, respawner } = await boot({ alive: false, mappedTo: 'echo-desk-2', running: false });
    const res = await post(url, { sessionName: 'echo-desk' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'session_not_found' });
    expect(respawner).not.toHaveBeenCalled();
  });

  it('a running session still takes the normal 202 kill-and-respawn path', async () => {
    const placement = local();
    placement.activeOwner.mockReturnValue('peer-id');
    const { url } = await boot({ alive: true, mappedTo: 'echo-desk', running: true, placement });
    const res = await post(url, { sessionName: 'echo-desk' });
    expect(res.status).toBe(202);
    expect(placement.activeOwner).not.toHaveBeenCalled();
    expect(await res.json()).toMatchObject({ ok: true, message: 'Refresh scheduled' });
  });
});
