/**
 * The wait for a one-shot run in the installed shape (S1550): the server hands the router its folder,
 * the messages outlive a server that is replaced in between, and the recovery of a stopped session
 * neither starts the same conversation a second time nor blocks its later answer.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ListenerSessionManager } from '../../../src/threadline/ListenerSessionManager.js';
import { createThreadlineReapRecovery } from '../../../src/threadline/ThreadlineReapRecovery.js';
import { ThreadlineRouter } from '../../../src/threadline/ThreadlineRouter.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const THREAD = 'thread-red';
let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-shot-alive-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/threadline/one-shot-run-hold-alive.test.ts' }); });

describe('server.ts', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../../src/commands/server.ts'), 'utf8');
  it('gives the router the folder, the question about the window and the fault report', () => {
    const at = src.indexOf('threadlineRouter.keepHeldMessages({');
    expect(at).toBeGreaterThan(src.indexOf('const threadlineRouter = new ThreadlineRouter('));
    const call = src.slice(at, src.indexOf('\n    });\n', at));
    expect(call).toContain('stateDir: config.stateDir');
    expect(call).toContain('isWindowGone: (name) => !sessionManager.isSessionAlive(name)');
    expect(call).toContain("feature: 'Threadline.heldForRun'");
    expect(call).toContain('askSenderNow: (sender) => askHeldSender({');
  });
  it('every door names itself, so that its own rule is asked again', () => {
    const read = (file: string) => fs.readFileSync(path.resolve(__dirname, '../../../src', file), 'utf8');
    expect(src.match(/handleInboundMessage\(envelope, relayContext, \{\s+door,/g)).toHaveLength(2);
    expect(read('server/routes.ts')).toMatch(/handleInboundMessage\(envelope, undefined, \{\s+door: 'local',/);
    expect(read('threadline/ThreadlineEndpoints.ts')).toMatch(/handleInboundMessage\(envelope, undefined, \{\s+door: 'http',/);
  });
  it('queues no second start for a conversation that holds messages, and asks before typing into a remembered session', () => {
    expect(src).toContain('!threadlineRouterForResume?.holdsMessagesFor(threadMatch.threadId)');
    expect(src).toContain('isOneShotRun: (sessionName: string) => messageDelivery.isOneShotRun(sessionName)');
  });
});

describe('across a server restart, with the real recovery', () => {
  it('a message that the recovery brings back waits too, starts once, and can be answered', async () => {
    const entries = new Map<string, Record<string, unknown>>([[THREAD, {
      uuid: 'uuid-1', sessionName: 'run-0', remoteAgent: 'peer-fp', subject: 'Garden plan', state: 'active', messageCount: 1,
    }]]);
    const oneShot = new Set(['run-0']);
    const deliverToSession = vi.fn().mockResolvedValue({ success: true, phase: 'delivered', shouldRetry: false });
    const evaluate = vi.fn(async (_q: { context: string }) => ({ approved: true, sessionId: 's', tmuxSession: 'run-1', reason: 'ok' }));
    const server = () => {
      const r = new ThreadlineRouter(
        { getThread: async () => null } as never, { evaluate, handleDenial: vi.fn() } as never,
        {
          get: (id: string) => entries.get(id) ?? null, save: (id: string, e: Record<string, unknown>) => { entries.set(id, e); },
          getBySessionName: () => [], getBySessionUuid: () => [], listActive: () => [],
        } as never, {} as never, { localAgent: 'self', localMachine: 'here' },
        { deliverToSession, isOneShotRun: (n: string) => oneShot.has(n) } as never,
      ) as ThreadlineRouter & { keepHeldMessages?(o: { stateDir: string; askSenderNow: () => { admit: true } }): void; lookAtHeldMessages?(): Promise<void> };
      r.keepHeldMessages?.({ stateDir: dir, askSenderNow: () => ({ admit: true }) });
      return r;
    };
    const listener = new ListenerSessionManager(dir, 'token');
    listener.appendCanonicalInboxEntry({ from: 'peer-fp', senderName: 'Peer', trustLevel: 'trusted', threadId: THREAD, text: 'is the gate shut?', messageId: 'msg-1' });
    const before = server();
    const recovery = createThreadlineReapRecovery({ localAgent: 'self', manager: () => listener, router: () => before });

    await recovery.respawn({ id: 'rq-1', threadId: THREAD, threadlineMessageId: 'msg-1' } as never);
    expect(deliverToSession).not.toHaveBeenCalled();
    expect(evaluate).not.toHaveBeenCalled();
    expect(listener.tryClaimReply('msg-1', 'run-1')).toBe(true); // the session that starts later may answer

    oneShot.delete('run-0');
    await server().lookAtHeldMessages?.();
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(evaluate.mock.calls[0][0].context).toContain('is the gate shut?');
    await server().lookAtHeldMessages?.();
    expect(evaluate).toHaveBeenCalledTimes(1);
  });
});
