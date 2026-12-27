/**
 * A stopped conversation is found again by the link between its topic and its session.
 * The end of a session must therefore never remove that link. This runs what server.ts
 * really does before a session ends, with a real adapter and the real restart.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionRefresh, type SessionRefreshDeps } from '../../src/core/SessionRefresh.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';

let dir = '';
const home = (): string => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keeps-link-'));
  return dir;
};
afterEach(() => {
  vi.restoreAllMocks();
  if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/stopped-conversation-keeps-its-link.test.ts' });
  dir = '';
});

/** Every handler server.ts runs before a session ends, as plain JavaScript. */
function handlersBeforeEnd(): string[] {
  const text = fs.readFileSync('src/commands/server.ts', 'utf-8');
  const file = ts.createSourceFile('server.ts', text, ts.ScriptTarget.ES2022, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(file) === 'sessionManager.on'
      && ts.isStringLiteral(node.arguments[0]) && node.arguments[0].text === 'beforeSessionKill') {
      const js = ts.transpileModule(`run = ${node.arguments[1].getText(file)}`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
      found.push(js.outputText.replace(/^\s*run = /, '').replace(/;\s*$/, ''));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe('the end of a session', () => {
  it('leaves the link in place, so the stopped conversation comes back once with one session', async () => {
    const root = home();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const failed = vi.spyOn(console, 'error').mockImplementation(() => {});
    const telegram = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root, { suppressLifelineAutoCreate: true });
    telegram.registerTopicSession(42, 'demo-garden');
    const save = vi.fn();
    // Every name the handlers use. A handler that uses a new name fails here: add the name.
    const scope: Record<string, unknown> = {
      telegram, console,
      CODEX_CLI_FRAMEWORK: 'codex-cli', contextExhaustionKills: new Set<string>(), _slackAdapter: null,
      _topicResumeMap: { findUuidForSession: () => 'saved-id', save },
    };
    const handlers = handlersBeforeEnd();
    expect(handlers.length).toBeGreaterThan(0);
    const ended = { id: 'one', name: 'garden', tmuxSession: 'demo-garden', framework: 'claude-code' };
    for (const source of handlers) {
      expect(source, 'a session\'s end must not remove the link').not.toMatch(/unregisterTopic|BindingCleanup/);
      const handler = new Function(...Object.keys(scope), `return ${source}`)(...Object.values(scope)) as (s: typeof ended) => void;
      handler(ended);
    }
    expect(failed).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith(42, 'saved-id', 'demo-garden');

    let running: Array<{ id: string; tmuxSession: string }> = [];
    const respawner = vi.fn(async (name: string, topicId: number) => {
      telegram.registerTopicSession(topicId, name);
      running = [{ id: 'two', tmuxSession: name }];
      return name;
    });
    const refresh = new SessionRefresh({
      sessionManager: { isSessionAlive: (name: string) => running.some(s => s.tmuxSession === name) },
      state: { listSessions: () => running }, telegram, topicResumeMap: null, respawner,
    } as unknown as SessionRefreshDeps);

    expect(await refresh.respawnDeadBound({ sessionName: 'demo-garden' })).toEqual({ ok: true, newSessionName: 'demo-garden', topicId: 42 });
    expect(await refresh.respawnDeadBound({ sessionName: 'demo-garden' })).toMatchObject({ ok: false, code: 'session_not_found' });
    expect(respawner).toHaveBeenCalledTimes(1);
    expect(telegram.getSessionForTopic(42)).toBe('demo-garden');

    // Why the link matters: without it the same stopped conversation is not found.
    running = [];
    telegram.unregisterTopic(42);
    expect(await refresh.respawnDeadBound({ sessionName: 'demo-garden' })).toMatchObject({ ok: false, code: 'session_not_found' });
    expect(respawner).toHaveBeenCalledTimes(1);
  });
});
