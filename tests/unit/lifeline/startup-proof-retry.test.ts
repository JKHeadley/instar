/**
 * The lifeline tells a newly started server that it is alive (`/internal/lifeline-proof`).
 * That report was sent once; a server still busy starting lost it, and the next one went
 * out 15 minutes later, after the server's restart check had already recorded "no lifeline".
 * Now a lost report is sent again on the next 15-second round, and only a lost one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

type Lifeline = { proveIngressSecretIfDue(): Promise<void>; supervisor: { healthy: boolean; emit(e: string): boolean } };
type Answer = () => Promise<Response>;
const ok: Answer = async () => new Response('{"ok":true}', { status: 200 });
const status = (code: number, body = '{}'): Answer => async () => new Response(body, { status: code });
const noAnswer: Answer = async () => { throw new DOMException('too slow', 'TimeoutError'); };
const settle = () => new Promise((r) => setImmediate(r));

describe('the startup proof is repeated until the server answered', () => {
  let dir: string; let savedHome: string | undefined; let now: number;
  let answers: Answer[]; let warn: ReturnType<typeof vi.spyOn>; let log: ReturnType<typeof vi.spyOn>;
  let sent: number; let ll: Lifeline;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-proof-'));
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({
      agentName: 'test', port: 4999, authToken: 'tok', stateDir: path.join(dir, '.instar', 'state'),
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:test-token', chatId: '-100123' } }],
    }));
    const cliDir = path.join(dir, 'home', '.claude', 'local');
    fs.mkdirSync(cliDir, { recursive: true });
    fs.writeFileSync(path.join(cliDir, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    savedHome = process.env['HOME']; process.env['HOME'] = path.join(dir, 'home');
    sent = 0; answers = []; now = Date.parse('2026-01-05T10:00:00Z');
    vi.stubGlobal('fetch', vi.fn(async (url: unknown) => {
      if (!String(url).endsWith('/internal/lifeline-proof')) return ok();
      sent++;
      return (answers.shift() ?? ok)();
    }));
    const { _resetFrameworkBinaryCache } = await import('../../../src/core/Config.js');
    _resetFrameworkBinaryCache();
    const { TelegramLifeline } = await import('../../../src/lifeline/TelegramLifeline.js');
    ll = new TelegramLifeline(dir) as unknown as Lifeline;
    Object.defineProperty(ll.supervisor, 'healthy', { get: () => true, configurable: true });
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (savedHome === undefined) delete process.env['HOME']; else process.env['HOME'] = savedHome;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'lifeline proof retry test cleanup' });
  });

  const round = async () => { now += 15_000; await ll.proveIngressSecretIfDue(); };
  const serverUp = async () => { ll.supervisor.emit('serverUp'); await settle(); };
  const lostLines = () => warn.mock.calls.filter((c) => String(c[0]).includes('Startup proof did not reach')).length;
  const arrivedLines = () => log.mock.calls.filter((c) => String(c[0]).includes('Startup proof reached')).length;

  it('a report lost while the server starts goes out again on the next round, then rests 15 minutes', async () => {
    answers = [noAnswer, ok];
    await serverUp();
    expect(sent).toBe(1);
    await round();
    expect(sent).toBe(2);
    for (let i = 0; i < 59; i++) await round();
    expect(sent).toBe(2);
    await round(); await round();
    expect(sent).toBe(3);
  });

  it('a server that came back is told at once and retried, although the last report is fresh', async () => {
    await serverUp();
    expect(sent).toBe(1);
    now += 60_000;
    answers = [noAnswer];
    await serverUp();
    expect(sent).toBe(2);
    await round();
    expect(sent).toBe(3);
  });

  it('a server error is lost, any other answer has arrived', async () => {
    answers = [status(503)];
    await serverUp();
    await round();
    expect(sent).toBe(2);
    for (const code of [404, 401]) {
      sent = 0;
      answers = [status(code)];
      await serverUp();
      await round();
      expect(sent, `HTTP ${code}`).toBe(1);
    }
  });

  it('rests 15 minutes after 40 lost reports in a row, then tries again', async () => {
    answers = Array.from({ length: 45 }, () => noAnswer);
    await serverUp();
    for (let i = 0; i < 39; i++) await round();
    expect(sent).toBe(40);
    for (let i = 0; i < 60; i++) await round();
    expect(sent).toBe(40);
    await round();
    expect(sent).toBe(41);
  });

  it('gives a new server all its tries, however many the old one lost', async () => {
    answers = Array.from({ length: 41 }, () => noAnswer);
    await serverUp();
    for (let i = 0; i < 38; i++) await round();
    expect(sent).toBe(39);
    await serverUp();
    await round();
    await round();
    expect(sent).toBe(42);
  });

  it('never sends two reports at the same time', async () => {
    let release: () => void = () => {};
    answers = [() => new Promise((r) => { release = () => r(new Response('{}', { status: 200 })); })];
    await serverUp();
    await round(); await round();
    expect(sent).toBe(1);
    release();
    await settle();
    await round();
    expect(sent).toBe(1);
  });

  it('writes one line when reports start to be lost and one when they arrive again', async () => {
    answers = Array.from({ length: 6 }, () => noAnswer);
    await serverUp();
    for (let i = 0; i < 5; i++) await round();
    expect([lostLines(), arrivedLines()]).toEqual([1, 0]);
    await round(); await round();
    expect([lostLines(), arrivedLines()]).toEqual([1, 1]);
  });
});
