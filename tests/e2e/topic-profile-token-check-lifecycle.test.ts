import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { Server } from 'node:http';
import { once } from 'node:events';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { profileTokenServers, PROFILE_TEST_AUTH } from '../helpers/profileTokenServers.js';
import { bindFixtureOperator, TOPIC_KEY } from '../helpers/profileTokenCheck.js';
let root: string;
let f: ReturnType<typeof profileTokenServers>;
let listeners: Server[];
let targetUrl: string;

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-token-live-'));
  f = profileTokenServers(root);
  listeners = [f.source.getApp().listen(0, '127.0.0.1'), f.target.getApp().listen(0, '127.0.0.1')];
  await Promise.all(listeners.map(s => once(s, 'listening')));
  const url = (s: Server) => `http://127.0.0.1:${(s.address() as { port: number }).port}`;
  f.setSourceUrl(url(listeners[0])); targetUrl = url(listeners[1]);
});
afterEach(async () => {
  await Promise.all(listeners.map(s => new Promise<void>((resolve, reject) => s.close(e => e ? reject(e) : resolve()))));
  await f.source.stop(); await f.target.stop();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'profile-token-live' });
});
const headers = { Authorization: `Bearer ${PROFILE_TEST_AUTH}`, 'X-Instar-Request': '1', 'Content-Type': 'application/json' };

describe('cross-machine engine control through two real AgentServers', () => {
  it('uses A’s verified record while applying the engine on B, without creating an identity there', async () => {
    bindFixtureOperator(f.source.getTopicOperatorStore()!);
    const alive = await fetch(`${targetUrl}/topic-profile/${TOPIC_KEY}`, { headers });
    expect(alive.status, await alive.clone().text()).toBe(200);
    expect(f.target.getTopicOperatorStore()!.getOperator(TOPIC_KEY)).toBeNull();
    const r = await fetch(`${targetUrl}/topic-profile/${TOPIC_KEY}`, { method: 'POST', headers, body: JSON.stringify({ framework: 'codex-cli', updatedBy: 'telegram:77001' }) });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    const pin = f.b.store.resolve(TOPIC_KEY);
    expect(pin).toMatchObject({ framework: 'codex-cli', updatedBy: 'api-token' });
    expect(f.respawns).toEqual([`B:${TOPIC_KEY}`]);
    expect(f.a.store.resolve(TOPIC_KEY)).toBeNull();
    expect(f.target.getTopicOperatorStore()!.getOperator(TOPIC_KEY)).toBeNull();
    expect(fs.readFileSync(path.join(f.b.config.stateDir, 'state', 'topic-profiles.json'), 'utf8')).toContain('codex-cli');
    const clear = await fetch(`${targetUrl}/topic-profile/${TOPIC_KEY}/clear`, { method: 'POST', headers, body: '{}' });
    expect(clear.status).toBe(200);
  });

  it('keeps settings unchanged when the authoritative machine cannot answer', async () => {
    bindFixtureOperator(f.source.getTopicOperatorStore()!); f.offline();
    const r = await fetch(`${targetUrl}/topic-profile/${TOPIC_KEY}`, { method: 'POST', headers, body: JSON.stringify({ framework: 'codex-cli' }) });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ ok: false, reason: 'no-bound-operator' });
    expect(f.b.store.resolve(TOPIC_KEY)).toBeNull(); expect(f.respawns).toEqual([]);
  });

  it('does not treat a member or guest body as API authentication, or bypass the intent header', async () => {
    bindFixtureOperator(f.source.getTopicOperatorStore()!);
    for (const role of ['member', 'guest']) {
      const r = await fetch(`${targetUrl}/topic-profile/${TOPIC_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Instar-Request': '1' }, body: JSON.stringify({ framework: 'codex-cli', role }) });
      expect(r.status).toBe(401);
    }
    const r = await fetch(`${targetUrl}/topic-profile/${TOPIC_KEY}`, { method: 'POST', headers: { Authorization: headers.Authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ framework: 'codex-cli' }) });
    expect(r.status).toBe(403); expect(f.b.store.resolve(TOPIC_KEY)).toBeNull();
  });
});
