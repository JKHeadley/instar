// safe-fs-allow: test file — tmpdir only.
/**
 * /restart from the typed command to the answer the person reads: the real
 * Telegram command handler, the handler taken out of the real server file, and
 * the real SessionRefresh with its real limit. Telegram and the terminal are
 * stand-ins.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import ts from 'typescript';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { buildWriteDomainRegistry } from '../../src/core/WriteDomainRegistry.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InMemorySessionOwnershipStore, SessionOwnershipRegistry } from '../../src/core/SessionOwnershipRegistry.js';
import { SessionRefresh } from '../../src/core/SessionRefresh.js';
import { restartRefusalText } from '../../src/core/restartRefusalText.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  while (dirs.length) SafeFsExecutor.safeRmSync(dirs.pop()!, { recursive: true, force: true, operation: 'tests/e2e/restart-refused-answer-lifecycle.test.ts' });
});

let handlerJs: string | undefined;

/** Runs the server's own assignment of telegram.onRestartSession, unchanged. */
function wireAsTheServerDoes(telegram: TelegramAdapter, refresh: SessionRefresh | null): void {
  if (handlerJs) {
    new Function('telegram', '_sessionRefresh', 'restartRefusalText', handlerJs)(telegram, refresh, restartRefusalText);
    return;
  }
  const file = path.join(__dirname, '../../src/commands/server.ts');
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf-8'), ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isExpressionStatement(node) && node.getText(source).startsWith('telegram.onRestartSession =')) found.push(node.getText(source));
    ts.forEachChild(node, visit);
  };
  visit(source);
  expect(found).toHaveLength(1);
  const js = ts.transpileModule(found[0], { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  handlerJs = js;
  new Function('telegram', '_sessionRefresh', 'restartRefusalText', js)(telegram, refresh, restartRefusalText);
}

function setUp(ready: boolean, missing = false, options: { home?: string; shared?: boolean; stoppedAt?: number; online?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'restart-answer-'));
  dirs.push(dir);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const telegram = new TelegramAdapter({ token: 'test', chatId: '-1001', authorizedUserIds: [1], ownerUserId: 1 } as never, dir);
  const sent: string[] = [];
  vi.spyOn(telegram, 'sendToTopic').mockImplementation((async (_topic: number, text: string) => { sent.push(text); return 1; }) as never);
  vi.spyOn(telegram, 'getSessionForTopic').mockReturnValue('demo-session');
  vi.spyOn(telegram, 'getTopicForSession').mockReturnValue(42);
  const respawner = vi.fn(async () => 'demo-session');
  const state = new StateManager(options.home ?? dir);
  const seen = new Set<string>();
  const registry = new SessionOwnershipRegistry({
    store: new InMemorySessionOwnershipStore(), seenNonce: key => seen.has(key), recordNonce: key => { seen.add(key); },
  });
  const send = vi.fn(async () => options.online
    ? { ok: true, result: { restartStatus: { topic: 42, recordId: null } } }
    : { ok: false });
  const refresh = new SessionRefresh({
    sessionManager: { killSession: vi.fn(() => true), isSessionAlive: vi.fn(() => false) } as never,
    ...(missing ? { deadTopicPlacement: {
      self: () => 'oak', activeOwner: () => null, hardPin: () => null, displayName: () => 'Pine',
      peers: () => ['pine'], send,
      ownership: () => ({ registry, shared: options.shared ?? false, emit: vi.fn() }),
      stopped: (_topic, since, direct) => !!options.stoppedAt && (!direct || options.stoppedAt >= since),
    } } : {}),
    state: missing ? state : { listSessions: vi.fn(() => [{ id: 'record-1', tmuxSession: 'demo-session', status: 'running' }]) } as never,
    telegram,
    topicResumeMap: { findUuidForSession: vi.fn(() => 'conversation-1'), save: vi.fn(), remove: vi.fn() } as never,
    respawner,
    rateLimit: { maxPerWindow: 1, windowMs: 60_000 },
  });
  wireAsTheServerDoes(telegram, ready ? refresh : null);
  return { telegram, sent, respawner, dir, refresh, send, registry };
}

describe('/restart tells the person what happened', () => {
  it('says "Session restarted." after a real restart, and the reason when the next one is refused', async () => {
    const { telegram, sent, respawner } = setUp(true);
    await telegram.handleCommand('/restart', 42, 1);
    expect(respawner).toHaveBeenCalledTimes(1);
    expect(sent.at(-1)).toBe('Session restarted.');

    sent.length = 0;
    await telegram.handleCommand('/restart', 42, 1);
    expect(respawner).toHaveBeenCalledTimes(1);
    expect(sent.at(-1)).toMatch(/^Not restarted: .*already been restarted several times/);
    expect(sent).not.toContain('Session restarted.');
  });

  function inbound(telegram: TelegramAdapter) {
    return (id: number, extra = {}) =>
      (telegram as unknown as { processUpdate(update: unknown): Promise<void> }).processUpdate({
        update_id: id, message: { message_id: id, date: Math.floor(Date.now() / 1000),
          from: { id: 1, is_bot: false, first_name: 'Example' }, chat: { id: -1001, type: 'supergroup' },
          message_thread_id: 42, text: '/restart', ...extra },
      });
  }

  it('restores a direct restart from disk once and respects a later stop', async () => {
    for (const stopped of [false, true]) {
      const first = setUp(true, true, { shared: true });
      await inbound(first.telegram)(4);
      expect(first.sent.at(-1)).toBe("I can't reach the other computer. If it's off, send /restart again and I'll start this chat here.");
      const domains = buildWriteDomainRegistry({ machineId: 'oak' });
      expect(domains.domainForOp('set', 'waiting-restarts-oak').domain).toBe('machine-local');
      expect(domains.domainForOp('set', 'waiting-restarts-pine').domain).toBe('cluster-shared');
      const boot = setUp(true, true, { home: first.dir, shared: true, online: true, stoppedAt: stopped ? Date.now() : undefined });
      await boot.refresh.resumeWaiting({ ownership: true });
      expect(boot.respawner).toHaveBeenCalledTimes(stopped ? 0 : 1);
      expect(boot.sent).toEqual([]);
      const again = setUp(true, true, { home: first.dir, online: true });
      await again.refresh.resumeWaiting({ online: 'pine' });
      expect(again.send).not.toHaveBeenCalled();
    }
  });

  it('accepts a direct restart after an older stop without lifting it for a program', async () => {
    const d = setUp(true, true, { stoppedAt: Date.now() - 1000, online: true });
    await d.telegram.handleCommand('/restart', 42, 1);
    expect(d.respawner).not.toHaveBeenCalled();
    await inbound(d.telegram)(5);
    expect(d.respawner).toHaveBeenCalledTimes(1);
    expect(d.registry.ownerOf('42')).toBe('oak');
  });

  it('delivers ordinary text without polling restart status', async () => {
    const d = setUp(true, true);
    const deliver = vi.fn(async () => {});
    d.telegram.onTopicMessage = deliver;
    await inbound(d.telegram)(7, { text: 'Continue the drawing' });
    expect(deliver).toHaveBeenCalledOnce();
    expect(d.send).not.toHaveBeenCalled();
  });

  it('only a second distinct direct owner message can restart while the peer is silent', async () => {
    const { telegram, sent, respawner } = setUp(true, true);
    const receive = inbound(telegram);
    await receive(4);
    expect(sent.at(-1)).toContain('send /restart again');
    expect(sent.at(-1)).toContain('you may get two answers');
    await receive(4);
    await receive(5, { forward_date: 1 });
    await telegram.handleCommand('/restart', 42, 1);
    expect(respawner).not.toHaveBeenCalled();
    await receive(6);
    expect(respawner).toHaveBeenCalledTimes(1);
    expect(sent.at(-1)).toBe('Session restarted.');
  });

  it('says that it is still starting up when restarts are not ready yet', async () => {
    const { telegram, sent, respawner } = setUp(false);
    await telegram.handleCommand('/restart', 42, 1);
    expect(respawner).not.toHaveBeenCalled();
    expect(sent.at(-1)).toMatch(/^Not restarted: I am still starting up/);
  });
});
