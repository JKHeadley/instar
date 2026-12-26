/**
 * A send by name to a neighbour that runs on this machine but is missing from known-agents.json,
 * with no relay connected: the real /threadline/relay-send route asks that one neighbour once
 * afresh and then delivers as usual. Without a fresh answer the refusal stays as it was.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createRoutes } from '../../../src/server/routes.js';
import { StateManager } from '../../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { generateAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import type { InstarConfig } from '../../../src/core/types.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

// HOME → temp: the machine's registry and the agent tokens live under it.
const home = useHermeticHome();

const NAME = 'quiet-neighbour';
const OTHER = { name: 'other-agent', port: 1, path: '/projects/other', fingerprint: 'b'.repeat(32) };
type Health = 'answers' | 'silent' | 'refuses' | 'error' | 'other-protocol';

describe('relay-send to a running neighbour without a row', () => {
  let dir: string;
  let stateDir: string;
  let neighbour: Server;
  let neighbourPort: number;
  let health: Health;
  let questions: number;
  let received: string[];
  const servers: Server[] = [];
  const record = vi.fn();

  const listFile = () => path.join(stateDir, 'threadline', 'known-agents.json');
  const rows = () => (JSON.parse(fs.readFileSync(listFile(), 'utf-8')) as { agents: Array<Record<string, unknown>> }).agents;
  const register = (...entries: Array<Record<string, unknown>>) => {
    fs.mkdirSync(path.join(home.dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(home.dir, '.instar', 'registry.json'), JSON.stringify({
      version: 1,
      entries: entries.map(e => ({ type: 'project-bound', pid: process.pid, status: 'running', createdAt: '2026-01-01T00:00:00Z', lastHeartbeat: '2026-01-01T00:00:00Z', ...e })),
    }));
  };
  const listen = async (app: express.Express): Promise<Server> => {
    const s = await new Promise<Server>(resolve => { const l: Server = app.listen(0, '127.0.0.1', () => resolve(l)); });
    servers.push(s);
    return s;
  };
  const sender = async (relay?: unknown) => {
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectDir: dir, stateDir, projectName: 'sending-agent', port: 4042 } as InstarConfig,
      state: new StateManager(stateDir), startTime: new Date(), threadMessageRecorder: { record }, threadlineRelayClient: relay,
    } as never));
    const port = ((await listen(app)).address() as AddressInfo).port;
    return async (targetAgent: string, message: string) => {
      const r = await fetch(`http://127.0.0.1:${port}/threadline/relay-send`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetAgent, message }),
      });
      return { status: r.status, body: await r.json() as Record<string, unknown> };
    };
  };
  const refusal = { success: false, error: 'Relay not connected and local delivery unavailable' };

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.get('/threadline/health', (req, res) => {
      questions++;
      if (health === 'silent') return;
      if (health === 'refuses') { req.socket.destroy(); return; }
      if (health === 'error') { res.status(500).json({ protocol: 'threadline' }); return; }
      res.json({ protocol: health === 'answers' ? 'threadline' : 'something-else', agent: NAME, identityPub: 'a'.repeat(64), fingerprint: 'a'.repeat(32) });
    });
    app.post('/messages/relay-agent', (req, res) => {
      received.push((req.body as { message: { body: string } }).message.body);
      res.json({ ok: true, accepted: true, delivered: false, threadline: { accepted: true, delivered: false, async: true } });
    });
    neighbour = await listen(app);
    neighbourPort = (neighbour.address() as AddressInfo).port;
    generateAgentToken(NAME);
  });

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-missing-neighbour-'));
    stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(listFile(), JSON.stringify({ agents: [OTHER] }));
    health = 'answers';
    questions = 0;
    received = [];
    record.mockReset();
    register({ name: NAME, path: '/projects/quiet', port: neighbourPort });
    return () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'relay-send-missing-neighbour:cleanup' });
  });

  afterAll(async () => {
    for (const s of servers) {
      s.closeAllConnections();
      await new Promise<void>(resolve => s.close(() => resolve()));
    }
  });

  it('delivers once, and the neighbour is back in the list as an ordinary unverified row', async () => {
    const send = await sender();
    const r = await send(NAME, 'are you there');
    expect(r.body).toMatchObject({ success: true, deliveryPath: 'local' });
    expect(received).toEqual(['are you there']);
    expect(rows()[0]).toEqual(OTHER);
    expect(rows()[1]).toMatchObject({ name: NAME, port: neighbourPort, path: '/projects/quiet', status: 'unverified' });
    expect(rows()[1]).not.toHaveProperty('lastVerified');
  });

  it('two sends at the same time both arrive after one question', async () => {
    const send = await sender();
    const both = await Promise.all([send(NAME, 'first'), send(NAME, 'second')]);
    expect(both.map(r => r.body.success)).toEqual([true, true]);
    expect([...received].sort()).toEqual(['first', 'second']);
    // One fresh question, then the check each send makes of a neighbour it is about to deliver to.
    expect(questions).toBe(3);
  });

  it('a neighbour that stays silent twice: refused as before, nothing delivered, nothing recorded, no row', async () => {
    const send = await sender();
    for (const mode of ['silent', 'refuses'] as const) {
      health = mode;
      const r = await send(NAME, 'hello');
      expect(r.status).toBe(503);
      expect(r.body).toEqual(refusal);
    }
    expect(received).toEqual([]);
    expect(record).not.toHaveBeenCalled();
    expect(rows()).toEqual([OTHER]);
  });

  it('two registered agents of one name stay ambiguous, even when only one of them answers', async () => {
    register({ name: NAME, path: '/projects/quiet', port: neighbourPort }, { name: NAME.toUpperCase(), path: '/projects/second', port: 1 });
    const send = await sender();
    expect(await send(NAME, 'hello')).toEqual({ status: 503, body: refusal });
    expect(questions).toBe(0);
    expect(rows()).toEqual([OTHER]);
  });

  it('an error answer, another protocol, a stopped or an unknown agent: refused as before', async () => {
    const send = await sender();
    for (const mode of ['error', 'other-protocol'] as const) {
      health = mode;
      expect(await send(NAME, 'hello')).toEqual({ status: 503, body: refusal });
    }
    health = 'answers';
    register({ name: NAME, path: '/projects/quiet', port: neighbourPort, status: 'stopped' });
    expect((await send(NAME, 'hello')).status).toBe(503);
    expect((await send('nobody-of-that-name', 'hello')).status).toBe(503);
    expect(received).toEqual([]);
    expect(rows()).toEqual([OTHER]);
  });

  it('a name with a prefix and an exact fingerprint are not asked for', async () => {
    const send = await sender();
    expect((await send(`${NAME}:aaaa`, 'hello')).status).toBe(503);
    expect((await send('a'.repeat(32), 'hello')).status).toBe(503);
    expect(questions).toBe(0);
    expect(rows()).toEqual([OTHER]);
  });

  it('with a connected relay nobody is asked: the relay decides as before', async () => {
    const resolveAgent = vi.fn(async () => null);
    const send = await sender({ connectionState: 'connected', resolveAgent });
    expect((await send(NAME, 'hello')).body.success).toBe(false);
    expect(resolveAgent).toHaveBeenCalled();
    expect(questions).toBe(0);
    expect(rows()).toEqual([OTHER]);
  });
});
