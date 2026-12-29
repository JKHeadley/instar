/**
 * Which sessions count as a one-shot run is read from the REAL start records here (S1550): the real
 * SessionManager starts a run and an interactive session, the real delivery layer reads the records,
 * and the real start manager starts the conversation again. Only tmux is a stand-in.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const live = new Set<string>();
const typed: string[] = [];
vi.mock('node:child_process', () => {
  const answer = (args?: string[]): string => {
    if (!args) return '';
    const target = (args[args.indexOf('-t') + 1] ?? '').replace(/^=/, '').replace(/:$/, '');
    if (args[0] === 'new-session') live.add(args[args.indexOf('-s') + 1]);
    if (args[0] === 'kill-session') live.delete(target);
    if (args[0] === 'has-session' && !live.has(target)) throw new Error('no session');
    if (args[0] === 'send-keys') typed.push(target);
    if (args[0] === 'display-message') return 'claude||claude||0';
    if (args[0] === 'list-panes') return 'claude';
    return '';
  };
  return {
    execFileSync: vi.fn((_c: string, args?: string[]) => answer(args)),
    execFile: vi.fn((_c: string, args: string[], o: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
      const done = typeof o === 'function' ? (o as typeof cb) : cb;
      try { done?.(null, { stdout: answer(args) }); } catch (e) { done?.(e as Error, { stdout: '' }); }
    }),
  };
});

import { SessionManager } from '../../../src/core/SessionManager.js';
import { StateManager } from '../../../src/core/StateManager.js';
import { MessageDelivery } from '../../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../../src/messaging/MessageFormatter.js';
import { createMessageDeliveryTmuxOps } from '../../../src/messaging/messageDeliveryTmuxOps.js';
import { SpawnRequestManager } from '../../../src/messaging/SpawnRequestManager.js';
import { ThreadlineRouter } from '../../../src/threadline/ThreadlineRouter.js';
import type { Session, SessionManagerConfig } from '../../../src/core/types.js';
import type { MessageEnvelope } from '../../../src/messaging/types.js';

const THREAD = 'thread-green';
const sender = { trust: { kind: 'verified' as const, senderFingerprint: 'peer-a' }, senderFingerprint: 'peer-a', senderName: 'Peer A', trustLevel: 'trusted' as const };
const message = (id: string, body: string): MessageEnvelope => ({
  message: {
    id, threadId: THREAD, body, subject: 'Garden plan', type: 'query', priority: 'medium', createdAt: new Date().toISOString(),
    from: { agent: 'peer-a', session: 'relay', machine: 'relay' }, to: { agent: 'local', session: 'best', machine: 'local' },
  },
  transport: {}, delivery: { phase: 'received', transitions: [], attempts: 1 },
} as unknown as MessageEnvelope);
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };

describe('messages for a conversation, by the kind of its session', () => {
  let dir: string;
  let manager: SessionManager;
  let state: StateManager;
  let delivery: MessageDelivery;

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'one-shot-hold-')));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    live.clear(); typed.length = 0;
    state = new StateManager(path.join(dir, 'state'));
    manager = new SessionManager({
      tmuxPath: '/usr/bin/tmux', claudePath: '/usr/bin/claude', projectDir: dir, projectName: 'proof',
      maxSessions: 9, protectedSessions: [], completionPatterns: [], framework: 'claude-code',
    } as unknown as SessionManagerConfig, state);
    vi.spyOn(manager as unknown as { handleReadyAndInject(): Promise<void> }, 'handleReadyAndInject').mockResolvedValue(undefined);
    delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({ sessionManager: manager, tmuxBin: '/usr/bin/tmux' }));
  });
  afterEach(() => {
    manager.stopMonitoring();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/threadline/one-shot-run-holds-messages.test.ts' });
  });

  it('the start record says "one-shot" for a run and never for an interactive, kept-alive session', async () => {
    const run = await manager.spawnSession({ name: 'msg-spawn-1', prompt: 'answer the peer', triggeredBy: 'spawn-request' });
    const kept = await manager.spawnInteractiveSession('answer the peer', 'msg-warm-1');
    expect(state.getSession(run.id)?.launchLane).toBe('headless');
    expect(manager.listRunningSessions().find((s) => s.tmuxSession === kept)).toBeDefined();
    expect(manager.listRunningSessions().find((s) => s.tmuxSession === kept)?.launchLane).toBeUndefined();
    expect(delivery.isOneShotRun(run.tmuxSession)).toBe(true);
    expect(delivery.isOneShotRun(kept)).toBe(false);
  });

  it('a follow-up to a run is not typed and not started beside it; its end starts the conversation once', async () => {
    const run = await manager.spawnSession({ name: 'msg-spawn-1', prompt: 'answer the peer', triggeredBy: 'spawn-request' });
    const entries = new Map<string, Record<string, unknown>>([[THREAD, {
      uuid: '3f0c9a52-0000-4000-8000-000000000001', sessionName: run.tmuxSession, remoteAgent: 'peer-a', subject: 'Garden plan', state: 'active', messageCount: 1,
    }]]);
    const prompts: string[] = [];
    const starts = new SpawnRequestManager({
      maxSessions: 9, cooldownMs: 0, getActiveSessions: () => manager.listRunningSessions() as never,
      spawnSession: async (prompt, o) => {
        prompts.push(prompt);
        const s: Session = await manager.spawnSession({ name: `msg-spawn-${prompts.length + 1}`, prompt, resumeSessionId: o?.resumeSessionId });
        return { sessionId: s.id, tmuxSession: s.tmuxSession };
      },
    });
    const router = new ThreadlineRouter(
      { getThread: async () => null } as never, starts,
      {
        get: (id: string) => entries.get(id) ?? null, save: (id: string, e: Record<string, unknown>) => { entries.set(id, e); },
        getBySessionName: () => [], getBySessionUuid: () => [], listActive: () => [],
      } as never, {} as never, { localAgent: 'local', localMachine: 'here' }, delivery,
    );
    (router as { keepHeldMessages?: (o: { stateDir: string; askSenderNow: () => { admit: true } }) => void }).keepHeldMessages?.({ stateDir: dir, askSenderNow: () => ({ admit: true }) });
    manager.on('sessionComplete', (s: Session) => router.onSessionComplete(s.tmuxSession, s.claudeSessionId));

    typed.length = 0;
    const first = await router.handleInboundMessage(message('m1', 'first follow-up'), sender);
    const second = await router.handleInboundMessage(message('m2', 'second follow-up'), sender);
    expect(typed).toEqual([]);
    expect(prompts).toEqual([]);
    for (const answer of [first, second]) expect(answer).toMatchObject({ accepted: true, delivered: false, path: 'held' });

    const ended: Session = { ...state.getSession(run.id)!, status: 'completed' };
    state.saveSession(ended);
    manager.emit('sessionComplete', ended);
    await settle();
    await expect(first.deliveryPending).resolves.toMatchObject({ delivered: true });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toMatch(/first follow-up[\s\S]*second follow-up/);
    expect(entries.get(THREAD)?.sessionName).not.toBe(run.tmuxSession);
  });

  it('a refused start of held messages is not put into the start queue as well', async () => {
    const full = new SpawnRequestManager({ maxSessions: 0, cooldownMs: 0, getActiveSessions: () => [], spawnSession: async () => 'never' });
    const ask = (keptByCaller?: boolean) => full.evaluate({
      requester: { agent: 'peer-a', session: 's', machine: 'm' }, target: { agent: 'local', machine: 'here' }, reason: 'r', context: 'text', priority: 'medium',
      ...(keptByCaller ? { keptByCaller } as object : {}),
    });
    expect(await ask()).toMatchObject({ approved: false, queued: true });
    expect(await ask(true)).toMatchObject({ approved: false, queued: false });
  });
});
