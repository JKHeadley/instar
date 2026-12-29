/**
 * The answer to a one-shot run in the installed shape (S1585): the server gives the router its own
 * start records, both roads into a topic's session ask for a one-shot run, and what is remembered
 * outlives a server that is replaced while the run works.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StateManager } from '../../../src/core/StateManager.js';
import { ThreadlineRouter } from '../../../src/threadline/ThreadlineRouter.js';
import * as held from '../../../src/threadline/heldForRun.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import type { Session } from '../../../src/core/types.js';

let dir: string;
beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'asking-alive-'))); fs.mkdirSync(path.join(dir, 'state'), { recursive: true }); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/threadline/asking-run-alive.test.ts' }); });
const settle = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => setImmediate(r)); };

describe('server.ts', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../../src/commands/server.ts'), 'utf8');
  it('gives the router its start records and lets the wake-up of a topic ask for them', () => {
    const at = src.indexOf('threadlineRouter.keepHeldMessages({');
    expect(src.slice(at, src.indexOf('\n    });\n', at))).toContain('runs: oneShotRunsOf(sessionManager, state)');
    const wake = src.indexOf('_threadlineTopicRespawn = createThreadlineTopicRespawn({');
    expect(src.slice(wake, src.indexOf('\n    });\n', wake))).toContain('isOneShotRun: (name) => runningOneShotId(sessionManager, name) !== null');
  });
});

describe('across a server restart, with the real start records', () => {
  it('the answer finds the run that asked, by its record, and resumes it after its end', async () => {
    const known = held as { oneShotRunsOf?(a: unknown, b: unknown): unknown };
    const run = {
      id: 'ask-1', name: 'report', tmuxSession: 'proof-report', status: 'running', startedAt: new Date().toISOString(),
      launchLane: 'headless', framework: 'claude-code', claudeSessionId: '3f0c9a52-0000-4000-8000-000000000007',
    } as Session;
    new StateManager(path.join(dir, 'state')).saveSession(run);
    const entries = new Map<string, Record<string, unknown>>();
    const evaluate = vi.fn(async (_q: { context: string; resumeSessionId?: string }) => ({ approved: true, sessionId: 's', tmuxSession: 'proof-next', reason: 'ok' }));
    const start = () => {
      const state = new StateManager(path.join(dir, 'state'));
      const running = { listRunningSessions: () => state.listSessions({ status: 'running' }) };
      const r = new ThreadlineRouter(
        { getThread: async () => null } as never, { evaluate, handleDenial: vi.fn() } as never,
        {
          get: (id: string) => entries.get(id) ?? null, save: (id: string, e: Record<string, unknown>) => { entries.set(id, e); },
          getBySessionName: () => [], getBySessionUuid: () => [], listActive: () => [],
        } as never, {} as never, { localAgent: 'self', localMachine: 'here' },
        { isOneShotRun: (n: string) => running.listRunningSessions().some((s) => s.tmuxSession === n && s.launchLane === 'headless'), deliverToSession: vi.fn() } as never,
      ) as ThreadlineRouter & { rememberAsker?(t: string, n: string, p: string, q: string): unknown };
      r.keepHeldMessages({ stateDir: dir, askSenderNow: () => ({ admit: true }), lookEveryMs: 3_600_000, runs: known.oneShotRunsOf?.(running, state) } as never);
      return { r, state };
    };
    expect(start().r.rememberAsker?.('thread-asked', 'proof-report', 'peer-fp', 'is the gate shut?')).toBeTypeOf('function');
    await start().r.handleInboundMessage({
      message: {
        id: 'a-1', threadId: 'thread-asked', body: 'the gate is shut', subject: 'Gate', type: 'query', priority: 'medium', createdAt: new Date().toISOString(),
        from: { agent: 'peer-fp', session: 'relay', machine: 'relay' }, to: { agent: 'self', session: 'best', machine: 'here' },
      },
    } as never, { trust: { kind: 'verified', senderFingerprint: 'peer-fp' }, senderFingerprint: 'peer-fp', senderName: 'Peer', trustLevel: 'trusted' });
    expect(evaluate).not.toHaveBeenCalled();
    const last = start();
    last.state.saveSession({ ...run, status: 'completed' });
    await last.r.lookAtHeldMessages(); await settle();
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(evaluate.mock.calls[0][0]).toMatchObject({ resumeSessionId: run.claudeSessionId });
    expect(evaluate.mock.calls[0][0].context).toContain('the gate is shut');
  });
});
