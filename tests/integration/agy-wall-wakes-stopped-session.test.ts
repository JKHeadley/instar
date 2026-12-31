/**
 * Integration — a running Antigravity session that its usage limit stopped in the middle of
 * work gets one line when the limit ends. Real SessionManager and real log files; tmux is
 * mocked and the typing is observed at the one place every typed text goes through.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const sessions = new Set<string>();
vi.mock('node:child_process', () => ({
  execFileSync: vi.fn().mockImplementation((_cmd: string, args?: string[]) => {
    if (args?.[0] === 'has-session') {
      const t = (args[args.indexOf('-t') + 1] ?? '').replace(/^=/, '').replace(/:$/, '');
      if (!sessions.has(t)) throw new Error('no session');
    }
    return '';
  }),
  execFile: vi.fn().mockImplementation((_c: string, _a: string[], o: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
    (typeof o === 'function' ? (o as typeof cb) : cb)?.(null, { stdout: '' });
  }),
}));

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import { buildAgyInteractiveCommand } from '../../src/providers/adapters/antigravity-cli/transport/agyInteractive.js';
import { AntigravityQuotaGate, antigravityQuotaGate, configureAntigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { installEnginePretoolAdapter } from '../helpers/enginePretoolAdapterFixture.js';

const LINE = 'The usage limit is over, please go on.';
const TOPIC = 9001;
// The kinds of records a real session log holds, with invented contents.
const START = 'I1201 21:00:00.000001     831 server.go:2854] Starting language server process with pid 831';
const TYPED = (t: string) => `I1201 ${t}.000001     831 conversation_manager.go:400] Forwarding user message to conversation 94dcc551-6701-48f8-8dc9-64bbc1e30f8b (items=1, media=0)`;
const TURN = (t: string) => `I1201 ${t}.000001     831 http_helpers.go:811] URL: https://example.invalid/v1internal:streamGenerateContent?alt=sse Trace: 0x1`;
const POLL = (t: string) => `I1201 ${t}.000001     831 http_helpers.go:811] URL: https://example.invalid/v1internal:fetchAvailableModels Trace: 0x2`;
const WALL = (t: string, day = '1201') => `E${day} ${t}.000001     723 errorreport.go:282] agent executor error: generating and executing: transport error (ResourceExhausted, HTTP 429): Individual quota reached. Resets in 44m9s.: RESOURCE_EXHAUSTED (code 429)`;

describe('a session stopped by its usage limit goes on when the limit ends', () => {
  let root: string;
  let manager: SessionManager;
  let config: SessionManagerConfig;
  let typed: Array<{ session: string; text: string }>;

  const watchTyping = (m: SessionManager) => vi.spyOn(m as unknown as { rawInject(s: string, t: string): boolean }, 'rawInject')
    .mockImplementation((session, text) => { typed.push({ session, text }); return true; });
  const newManager = () => {
    const m = new SessionManager(config, new StateManager(path.join(root, 'project', '.instar', 'state')));
    const home = path.join(root, 'home');
    m.setAntigravitySessionPlanner(() => ({ kind: 'antigravity', accountId: 'agy-1', reservationId: 'res-1', home, launch: buildAgyInteractiveCommand({ bin: 'agy', home, cwd: config.projectDir }) }));
    m.setAgyReplayStaggerMs(0);
    vi.spyOn(m as unknown as { handleReadyAndInject(): Promise<void> }, 'handleReadyAndInject').mockResolvedValue();
    watchTyping(m);
    return m;
  };
  const start = async (topic: number, ...records: string[]) => {
    sessions.add(await manager.spawnInteractiveSession('hi', `agy-topic-${topic}`, { telegramTopicId: topic }));
    const log = manager.agyTopicRecord({ telegramTopicId: topic })!.logFile;
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.writeFileSync(log, [START, ...records, ''].join('\n'));
    typed = [];
    return log;
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-limit-wake-'));
    const projectDir = path.join(root, 'project');
    fs.mkdirSync(path.join(projectDir, '.instar', 'state'), { recursive: true });
    fs.mkdirSync(path.join(root, 'home', '.gemini', 'antigravity-cli', 'conversations'), { recursive: true });
    fs.writeFileSync(path.join(root, 'home', '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), 'fixture-not-a-token');
    installEnginePretoolAdapter(projectDir);
    sessions.clear();
    typed = [];
    configureAntigravityQuotaGate({});
    config = {
      tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude', projectDir, projectName: 'agy-it', maxSessions: 5,
      protectedSessions: [], completionPatterns: ['done'], framework: 'antigravity-cli',
      frameworkBinaryPaths: { 'antigravity-cli': '/opt/homebrew/bin/agy' },
    } as SessionManagerConfig;
    manager = newManager();
  });
  afterEach(() => {
    manager.stopMonitoring();
    configureAntigravityQuotaGate({});
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/agy-wall-wakes-stopped-session.test.ts:cleanup' });
  });

  it('gets the line once, although it kept polling after the limit', async () => {
    const log = await start(TOPIC, TYPED('21:01:00'), TURN('21:01:05'), WALL('21:02:00'), POLL('21:08:00'), POLL('21:14:00'));
    await manager.onAgyWallLifted();
    expect(typed.map((t) => t.text)).toEqual([LINE]);
    // The typed line stands in the log as a newer turn, so the next look finds nothing to wake.
    fs.appendFileSync(log, `${TYPED('21:20:00')}\n`);
    await manager.onAgyWallLifted();
    expect(typed).toHaveLength(1);
  });

  it('gets it after a restart of the server too', async () => {
    await start(TOPIC, TYPED('21:01:00'), WALL('21:02:00'));
    manager.stopMonitoring();
    manager = newManager();
    // As in production: right after a restart nothing has opened the record of the conversations.
    expect((manager as unknown as { agyTopicStore?: unknown }).agyTopicStore).toBeUndefined();
    await manager.onAgyWallLifted();
    expect(typed.map((t) => t.text)).toEqual([LINE]);
  });

  it('an old limit read again after a restart does not count as a new one', async () => {
    const past = new Date(Date.now() - 2 * 3_600_000);
    const two = (n: number) => String(n).padStart(2, '0');
    const wall = WALL(`${two(past.getHours())}:${two(past.getMinutes())}:${two(past.getSeconds())}`, `${two(past.getMonth() + 1)}${two(past.getDate())}`);
    await start(TOPIC, wall);
    manager = newManager();
    manager.startMonitoring(20);
    await vi.waitFor(() => expect(typed.map((t) => t.text)).toEqual([LINE]), { timeout: 20_000 });
    expect(antigravityQuotaGate().wallUntil('agy-1', Date.now(), 'gemini')).toBeNull();
  });

  it('a limit that comes back at once gets no line every minute', async () => {
    const real = Date.now.bind(Date);
    let ahead = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + ahead * 60_000);
    try {
      const log = await start(TOPIC, TYPED('21:01:00'), WALL('21:02:00'));
      const at = async (minute: number) => { ahead = minute; await manager.onAgyWallLifted(); return typed.length; };
      const refused = (t: string) => fs.appendFileSync(log, `${TYPED(`${t}:00`)}\n${WALL(`${t}:01`)}\n`);
      expect(await at(0)).toBe(1);
      refused('21:50');
      expect(await at(9)).toBe(1);
      expect(await at(11)).toBe(2);
      refused('22:01'); // nothing but refusals in between: the pause doubles
      expect(await at(29)).toBe(2);
      expect(await at(32)).toBe(3);
      fs.appendFileSync(log, `${TURN('22:22:05')}\n${WALL('22:30:00')}\n`); // it worked in between
      expect(await at(73)).toBe(4);
      refused('23:03');
      expect(await at(84)).toBe(5);
    } finally { clock.mockRestore(); }
  });

  it('a line that was not taken is tried again', async () => {
    await start(TOPIC, WALL('21:02:00'));
    const taken = vi.spyOn(manager as unknown as { injectInternalMessage(): boolean }, 'injectInternalMessage').mockReturnValueOnce(false);
    await manager.onAgyWallLifted();
    expect(typed).toEqual([]);
    await manager.onAgyWallLifted();
    await manager.onAgyWallLifted();
    expect(taken).toHaveBeenCalledTimes(2);
    expect(typed.map((t) => t.text)).toEqual([LINE]);
  });

  it('gets nothing while its owner has paused it, or while the pause cannot be read', async () => {
    await start(TOPIC, WALL('21:02:00'));
    const asked: string[] = [];
    manager.setAgyConversationPaused((key) => { asked.push(key); return true; });
    await manager.onAgyWallLifted();
    manager.setAgyConversationPaused(() => { throw new Error('unreadable'); });
    await manager.onAgyWallLifted();
    expect(typed).toEqual([]);
    expect(asked).toEqual([`telegram:${TOPIC}`]);
  });

  it('gets no key while a menu is open, and the line once it is closed', async () => {
    await start(TOPIC, WALL('21:02:00'));
    const menu = vi.spyOn(manager as unknown as { paneHasOpenMenu(s: string): boolean }, 'paneHasOpenMenu').mockReturnValue(true);
    await manager.onAgyWallLifted();
    expect(typed).toEqual([]);
    menu.mockReturnValue(false);
    await manager.onAgyWallLifted();
    expect(typed.map((t) => t.text)).toEqual([LINE]);
  });

  it('several sessions get it one after the other', async () => {
    await start(TOPIC, WALL('21:02:00'));
    await start(TOPIC + 1, WALL('21:02:00'));
    const before: number[] = [];
    manager.setAgyReplayStaggerMs(1);
    const wait = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => { before.push(typed.length); fn(); return 0; }) as never);
    try { await manager.onAgyWallLifted(); } finally { wait.mockRestore(); }
    expect(typed).toHaveLength(2);
    expect(new Set(typed.map((t) => t.session)).size).toBe(2);
    expect(before).toContain(1); // a wait stood between the first and the second
  });

  it('gets nothing when it has worked since', async () => {
    await start(TOPIC, TYPED('21:01:00'), WALL('21:02:00'), TURN('21:09:00'));
    await manager.onAgyWallLifted();
    expect(typed).toEqual([]);
  });

  it('gets nothing while its account is still at the limit', async () => {
    await start(TOPIC, TYPED('21:01:00'), WALL('21:02:00'));
    const gate: AntigravityQuotaGate = antigravityQuotaGate();
    gate.markWalled('agy-1', Date.now() + 3_600_000, Date.now(), 'gemini');
    await manager.onAgyWallLifted();
    expect(typed).toEqual([]);
  });

  it('a session that never hit a limit is left alone', async () => {
    await start(TOPIC, TYPED('21:01:00'), TURN('21:01:05'), POLL('21:08:00'));
    await manager.onAgyWallLifted();
    expect(typed).toEqual([]);
  });
});
