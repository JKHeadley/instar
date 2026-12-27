/**
 * CMT-2795: a message the target session's delivery queue accepted but has not
 * typed yet is recorded as queued, not as "injected" (46 messages on 5 Dec 2026
 * read "injected into session X" and were never typed). Custody still passes to
 * the queue, so the phase stays delivered and nothing retries it a second time.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageDelivery, type TmuxOperations } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { createMessageDeliveryTmuxOps } from '../../src/messaging/messageDeliveryTmuxOps.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function tmuxOps(queued: boolean): TmuxOperations & { consumeQueuedNotTyped: ReturnType<typeof vi.fn> } {
  return {
    getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
    sendKeys: vi.fn().mockReturnValue(true), getOutputLineCount: () => 100,
    consumeQueuedNotTyped: vi.fn().mockReturnValue(queued),
  };
}

let dir: string; let store: MessageStore;
beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-queued-label-'));
  vi.spyOn(os, 'homedir').mockReturnValue(dir);
  vi.stubEnv('INSTAR_TEST_REGISTRY_DIR', path.join(dir, '.instar'));
  store = new MessageStore(dir);
  await store.initialize();
});
afterEach(async () => {
  await store.destroy();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/queued-not-typed-label-cmt2795.test.ts' });
});

async function sendVia(tmux: TmuxOperations) {
  const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux), {
    localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
  });
  const result = await r.send(
    { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
    { agent: 'my-agent', session: 'codex-session', machine: 'local' },
    'handoff', 'medium', 'Subject', 'Body',
  );
  const stored = await store.get(result.messageId);
  const asked = await r.getMessage(result.messageId);
  return { result, last: stored!.delivery.transitions.at(-1)!, storedPhase: stored!.delivery.phase, askedPhase: asked!.delivery.phase };
}

describe('queued, not typed', () => {
  it('records a queued message as queued for the session, never as injected', async () => {
    const tmux = tmuxOps(true);
    const { result, last } = await sendVia(tmux);
    expect(result.phase).toBe('delivered');
    expect(last.to).toBe('delivered');
    expect(last.reason).toMatch(/^queued for session codex-session: accepted by its delivery queue, not typed yet/);
    expect(last.reason).not.toContain('injected');
    expect(tmux.consumeQueuedNotTyped).toHaveBeenCalledWith('codex-session');
  });

  it('tells a sender who asks that a queued message waits, and keeps the stored phase that no retry lane touches', async () => {
    const waiting = await sendVia(tmuxOps(true));
    expect([waiting.result.waitsInQueue, waiting.askedPhase, waiting.storedPhase]).toEqual([true, 'queued', 'delivered']);
    const typed = await sendVia(tmuxOps(false));
    expect([typed.result.waitsInQueue, typed.askedPhase, typed.storedPhase]).toEqual([undefined, 'delivered', 'delivered']);
  });

  it('two messages to one session, one queued then one typed, each get their own label', async () => {
    const tmux = tmuxOps(true);
    tmux.consumeQueuedNotTyped.mockReset().mockReturnValueOnce(true).mockReturnValueOnce(false);
    const first = await sendVia(tmux);
    const second = await sendVia(tmux);
    expect(first.last.reason).toMatch(/^queued for session codex-session/);
    expect(second.last.reason).toBe('injected into session codex-session');
  });

  it('a typed message still reads injected', async () => {
    const { last } = await sendVia(tmuxOps(false));
    expect(last.reason).toBe('injected into session codex-session');
  });

  it('a tmux layer without the queued read keeps the injected wording', async () => {
    const tmux: TmuxOperations = {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => true, getOutputLineCount: () => 100,
    };
    const { last } = await sendVia(tmux);
    expect(last.reason).toBe('injected into session codex-session');
  });

  it('a failed send never asks whether it was queued', async () => {
    const tmux = tmuxOps(true);
    tmux.sendKeys.mockReturnValue(false);
    await sendVia(tmux);
    expect(tmux.consumeQueuedNotTyped).not.toHaveBeenCalled();
  });

  it('the production tmux operations read the flag from SessionManager', () => {
    const consume = vi.fn().mockReturnValue(true);
    const ops = createMessageDeliveryTmuxOps({
      tmuxBin: '/usr/bin/false',
      sessionManager: {
        listRunningSessions: () => [], isSessionAlive: () => true, isConfinedWriteRefused: () => false,
        frameworkForSession: () => 'codex-cli', sendInput: () => true, consumeQueuedNotTyped: consume,
      },
    });
    expect(ops.consumeQueuedNotTyped?.('s1')).toBe(true);
    expect(consume).toHaveBeenCalledWith('s1');
  });
});
