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
import { SessionRefresh } from '../../src/core/SessionRefresh.js';
import { restartRefusalText } from '../../src/core/restartRefusalText.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  while (dirs.length) SafeFsExecutor.safeRmSync(dirs.pop()!, { recursive: true, force: true, operation: 'tests/e2e/restart-refused-answer-lifecycle.test.ts' });
});

/** Runs the server's own assignment of telegram.onRestartSession, unchanged. */
function wireAsTheServerDoes(telegram: TelegramAdapter, refresh: SessionRefresh | null): void {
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
  new Function('telegram', '_sessionRefresh', 'restartRefusalText', js)(telegram, refresh, restartRefusalText);
}

function setUp(ready: boolean) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'restart-answer-'));
  dirs.push(dir);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const telegram = new TelegramAdapter({ token: 'test', chatId: '-1001', authorizedUserIds: [1] } as never, dir);
  const sent: string[] = [];
  vi.spyOn(telegram, 'sendToTopic').mockImplementation((async (_topic: number, text: string) => { sent.push(text); return 1; }) as never);
  vi.spyOn(telegram, 'getSessionForTopic').mockReturnValue('demo-session');
  vi.spyOn(telegram, 'getTopicForSession').mockReturnValue(42);
  const respawner = vi.fn(async () => 'demo-session');
  const refresh = new SessionRefresh({
    sessionManager: { killSession: vi.fn(() => true), isSessionAlive: vi.fn(() => false) } as never,
    state: { listSessions: vi.fn(() => [{ id: 'record-1', tmuxSession: 'demo-session', status: 'running' }]) } as never,
    telegram,
    topicResumeMap: { findUuidForSession: vi.fn(() => 'conversation-1'), save: vi.fn(), remove: vi.fn() } as never,
    respawner,
    rateLimit: { maxPerWindow: 1, windowMs: 60_000 },
  });
  wireAsTheServerDoes(telegram, ready ? refresh : null);
  return { telegram, sent, respawner };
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

  it('says that it is still starting up when restarts are not ready yet', async () => {
    const { telegram, sent, respawner } = setUp(false);
    await telegram.handleCommand('/restart', 42, 1);
    expect(respawner).not.toHaveBeenCalled();
    expect(sent.at(-1)).toMatch(/^Not restarted: I am still starting up/);
  });
});
