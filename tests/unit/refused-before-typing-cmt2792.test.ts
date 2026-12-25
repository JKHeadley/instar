/**
 * CMT-2792: a message the receiving session refuses before typing anything
 * (confined pane, server shutting down, a Codex delivery that cannot be
 * journaled or verified) was reported to its sender as "outcome unknown: ...
 * the message may have arrived". Nothing was typed, so that is a certain
 * refusal. SessionManager now marks such a refusal with a read-once flag, and
 * MessageDelivery reports it as refused. It is still not retried, as before;
 * only the report changes. A physical send that fails stays outcome-unknown.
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
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

function tmuxOps(refused: boolean): TmuxOperations & { sendKeys: ReturnType<typeof vi.fn>; consumeRefusedBeforeTyping: ReturnType<typeof vi.fn> } {
  return {
    getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
    sendKeys: vi.fn().mockReturnValue(false), getOutputLineCount: () => 100,
    consumeRefusedBeforeTyping: vi.fn().mockReturnValue(refused),
  };
}

describe('the sender is told a refusal before typing is certain', () => {
  let dir: string; let store: MessageStore;
  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-refused-before-typing-'));
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    vi.stubEnv('INSTAR_TEST_REGISTRY_DIR', path.join(dir, '.instar'));
    store = new MessageStore(dir);
    await store.initialize();
  });
  afterEach(async () => {
    await store.destroy();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/refused-before-typing-cmt2792.test.ts' });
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
    return { result, delivery: stored!.delivery };
  }

  it('a refusal before typing is reported as refused, never as a possible arrival', async () => {
    const tmux = tmuxOps(true);
    const { result, delivery } = await sendVia(tmux);
    expect(result.phase).toBe('failed');
    expect(delivery.failureReason).toMatch(/^refused before typing: /);
    expect(delivery.failureReason).not.toMatch(/outcome unknown|may have arrived/);
    expect(tmux.consumeRefusedBeforeTyping).toHaveBeenCalledWith('codex-session');
    // Not retried, exactly as before: one attempt.
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
  });

  it('a failed physical send with no refusal flag stays outcome-unknown', async () => {
    const { result, delivery } = await sendVia(tmuxOps(false));
    expect(result.phase).toBe('failed');
    expect(delivery.failureReason).toMatch(/^outcome unknown: /);
  });

  it('a tmux layer without the refusal read keeps the outcome-unknown report', async () => {
    const tmux: TmuxOperations = {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => false, getOutputLineCount: () => 100,
    };
    const { delivery } = await sendVia(tmux);
    expect(delivery.failureReason).toMatch(/^outcome unknown: /);
  });

  it('a typed message never asks whether it was refused', async () => {
    const tmux = tmuxOps(true);
    tmux.sendKeys.mockReturnValue(true);
    const { result } = await sendVia(tmux);
    expect(result.phase).toBe('delivered');
    expect(tmux.consumeRefusedBeforeTyping).not.toHaveBeenCalled();
  });

  it('a one-shot run gets nothing typed: the sender is told at once and the message stays in the inbox', async () => {
    const running = [{ tmuxSession: 'codex-session', id: 's-1', launchLane: 'headless' }];
    const exec = vi.fn(() => 'claude');
    const sendInput = vi.fn().mockReturnValue(true);
    const { result, delivery } = await sendVia(prodOps({ listRunningSessions: () => running, sendInput }, exec));
    expect(result).toMatchObject({ phase: 'failed', delivered: false, failureReason: 'one-shot-run' });
    expect(result.notice).toMatch(/does not read typed messages.*GET \/messages\/inbox/);
    expect(sendInput).not.toHaveBeenCalled();
    expect(exec).not.toHaveBeenCalled();
    expect(delivery.transitions.map((t) => t.to)).not.toContain('delivered');
    expect((await store.queryInbox('my-agent')).map((e) => e.message.id)).toEqual([result.messageId]);
  });

  it.each([undefined, 'rerouted-interactive'])('CONTROL: a session that reads its window is typed into (lane %s)', async (launchLane) => {
    const sendInput = vi.fn().mockReturnValue(true);
    const running = [{ tmuxSession: 'codex-session', id: 's-1', launchLane }, { tmuxSession: 'other', id: 's-2', launchLane: 'headless' }];
    const { result } = await sendVia(prodOps({ listRunningSessions: () => running, sendInput }, () => 'codex'));
    expect(result.phase).toBe('delivered');
    expect(sendInput).toHaveBeenCalledTimes(1);
  });

  function prodOps(over: Record<string, unknown>, exec?: () => string) {
    return createMessageDeliveryTmuxOps({
      tmuxBin: '/usr/bin/false',
      ...(exec ? { exec } : {}),
      sessionManager: {
        listRunningSessions: () => [], isSessionAlive: () => true, isConfinedWriteRefused: () => false,
        frameworkForSession: () => 'codex-cli', sendInput: () => true, ...over,
      } as never,
    });
  }

  it('the production tmux operations take the flag from SessionManager for this send only', () => {
    const consume = vi.fn().mockReturnValue(true);
    const ops = prodOps({ sendInput: () => false, consumeRefusedBeforeTyping: consume });
    expect(ops.sendKeys('s1', 'hello')).toBe(false);
    expect(ops.consumeRefusedBeforeTyping?.('s1')).toBe(true);
    expect(ops.consumeRefusedBeforeTyping?.('s1')).toBe(false);
  });

  it('a confined pane refused by the delivery layer itself is a certain refusal', () => {
    const sendInput = vi.fn();
    const ops = prodOps({ isConfinedWriteRefused: () => true, sendInput });
    expect(ops.sendKeys('s1', 'hello')).toBe(false);
    expect(sendInput).not.toHaveBeenCalled();
    expect(ops.consumeRefusedBeforeTyping?.('s1')).toBe(true);
  });

  it('a physical failure never inherits a stale flag from an unrelated SessionManager call', () => {
    // A non-Codex session whose typing fails: SessionManager still holds a flag from some other caller.
    const ops = prodOps({ frameworkForSession: () => 'claude-code', consumeRefusedBeforeTyping: () => true },
      () => { throw new Error('tmux failed'); });
    expect(ops.sendKeys('s1', 'hello')).toBe(false);
    expect(ops.consumeRefusedBeforeTyping?.('s1')).toBe(false);
  });

  it('a later send clears the flag of an earlier refused one', () => {
    let confined = true;
    const ops = prodOps({ isConfinedWriteRefused: () => confined, sendInput: () => false });
    expect(ops.sendKeys('s1', 'first')).toBe(false);
    confined = false;
    expect(ops.sendKeys('s1', 'second')).toBe(false);
    expect(ops.consumeRefusedBeforeTyping?.('s1')).toBe(false);
  });

  it('a confined refusal leaves the guard first; the next send still drops a stale SessionManager flag', () => {
    // v5: the confined guard is the first statement, so on that branch SessionManager's flag is not
    // read. A flag SessionManager still holds from another caller must not reach the next send.
    let confined = true;
    let stale = true;
    const consume = vi.fn(() => { const was = stale; stale = false; return was; });
    const ops = prodOps({ isConfinedWriteRefused: () => confined, sendInput: () => true, consumeRefusedBeforeTyping: consume });
    expect(ops.sendKeys('s1', 'first')).toBe(false);
    expect(consume).not.toHaveBeenCalled();
    expect(ops.consumeRefusedBeforeTyping?.('s1')).toBe(true);
    confined = false;
    expect(ops.sendKeys('s1', 'second')).toBe(true);
    expect(consume).toHaveBeenCalledTimes(1);
    expect(ops.consumeRefusedBeforeTyping?.('s1')).toBe(false);
  });

});

describe('SessionManager marks each refusal before typing, read once', () => {
  let fixture: ReturnType<typeof codexFollowupFixture> | undefined;
  afterEach(() => { vi.restoreAllMocks(); fixture?.cleanup(); fixture = undefined; });

  function boot(overrides: Record<string, unknown> = {}) {
    fixture = codexFollowupFixture();
    const session = { ...fixture.session, ...overrides };
    fixture.project.state.saveSession(session);
    return fixture.boot();
  }

  it('a confined pane: refused, flagged once, nothing pasted', () => {
    const { manager, paste } = boot();
    vi.spyOn(manager as unknown as { confinedWriteRefused(): boolean }, 'confinedWriteRefused').mockReturnValue(true);
    expect(manager.sendInput('pooled-session', 'refused message')).toBe(false);
    expect(paste).not.toHaveBeenCalled();
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(true);
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(false);
  });

  it('a Codex session with no rollout to verify against: refused before typing and flagged', () => {
    const { manager, paste } = boot({ claudeSessionId: undefined });
    expect(manager.sendInput('pooled-session', 'a message with no pending bootstrap record')).toBe(false);
    expect(paste).not.toHaveBeenCalled();
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(true);
  });

  describe('a restored Codex session (resumed, no conversation id in its new record yet)', () => {
    afterEach(() => { vi.useRealTimers(); });
    function restore() {
      const booted = boot({ claudeSessionId: undefined });
      let ready!: (v: boolean) => void;
      const seam = booted.manager as unknown as {
        waitForClaudeReadyWithRetry(): Promise<boolean>;
        awaitFirstMessagePrompt(): Promise<void>;
        firstMessagePaneState(): string;
        handleReadyAndInject(tmux: string, name: undefined, message: string, timeout: number, options: { resumeSessionId?: string }): Promise<void>;
      };
      vi.spyOn(seam, 'waitForClaudeReadyWithRetry').mockReturnValue(new Promise((r) => { ready = r; }));
      vi.spyOn(seam, 'awaitFirstMessagePrompt').mockResolvedValue();
      vi.spyOn(seam, 'firstMessagePaneState').mockReturnValue('ready'); // the fixture has no pane to read
      const id = () => fixture!.project.state.findSessionByTmux('pooled-session')?.claudeSessionId;
      return { ...booted, seam, ready: () => ready(true), id };
    }

    it('types its first message once the pane is ready, and refuses any other message before that', async () => {
      vi.useFakeTimers();
      const { manager, paste, seam, ready, id } = restore();
      const first = seam.handleReadyAndInject('pooled-session', undefined, 'the first message after a restore', 1_000, { resumeSessionId: 'native-rollout' });
      // Codex is still loading: a message from elsewhere is refused, not typed blind.
      expect(manager.sendInput('pooled-session', 'arrives while it loads')).toBe(false);
      expect(id()).toBeUndefined();
      expect(paste).not.toHaveBeenCalled();
      ready();
      await vi.advanceTimersByTimeAsync(5_000);
      await first;
      expect(id()).toBe('native-rollout');
      expect(paste).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(paste.mock.calls[0])).toContain('the first message after a restore');
    });

    it('records nothing and still refuses when the conversation has no rollout in its home', async () => {
      vi.useFakeTimers();
      const { paste, seam, ready, id } = restore();
      const first = seam.handleReadyAndInject('pooled-session', undefined, 'the first message', 1_000, { resumeSessionId: 'no-such-rollout' });
      const outcome = expect(first).rejects.toThrow('Initial message injection refused');
      ready();
      await vi.advanceTimersByTimeAsync(5_000);
      await outcome;
      expect(id()).toBeUndefined();
      expect(paste).not.toHaveBeenCalled();
    });
  });

  it('a missing rollout baseline (the rollout file is gone): refused before typing and flagged', () => {
    const { manager, paste } = boot();
    vi.spyOn(manager as unknown as { codexRolloutPathForSession(): string | null }, 'codexRolloutPathForSession')
      .mockReturnValue(path.join(fixture!.project.dir, 'no-such-rollout.jsonl'));
    expect(manager.sendInput('pooled-session', 'a message with no baseline')).toBe(false);
    expect(paste).not.toHaveBeenCalled();
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(true);
  });

  it('a throw after the row was prepared stays unknown: the drain may still deliver that row', () => {
    const { manager, store, paste } = boot();
    vi.spyOn(store, 'hasOtherActiveDispatch').mockImplementation(() => { throw new Error('journal read failed'); });
    expect(manager.sendInput('pooled-session', 'prepared then failed')).toBe(false);
    expect(paste).not.toHaveBeenCalled();
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(false);
  });

  it('the journal refusing the row (typed backpressure, nothing written) is a certain refusal', () => {
    const { manager, store, paste } = boot();
    const db = (store as unknown as { db: { prepare(sql: string): { run(...a: unknown[]): unknown } } }).db;
    db.prepare('UPDATE inbound_delivery_control SET breaker_open = 1 WHERE singleton = 1').run();
    expect(manager.sendInput('pooled-session', 'refused by the journal')).toBe(false);
    expect(paste).not.toHaveBeenCalled();
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(true);
  });

  it('a throw from the readback after prepare committed stays unknown, and the row stays prepared', () => {
    const { manager, store, paste } = boot();
    const realGet = store.get.bind(store);
    const realPrepare = store.prepare.bind(store);
    let inPrepare = false;
    let committed: { conversationId: string; deliveryId: string } | null = null;
    // Fail only prepare's own readback, after its transaction has committed the row.
    vi.spyOn(store, 'prepare').mockImplementation(((input: Parameters<typeof store.prepare>[0]) => {
      inPrepare = true;
      try { return realPrepare(input); } finally { inPrepare = false; }
    }) as typeof store.prepare);
    vi.spyOn(store, 'get').mockImplementation(((conversationId: string, deliveryId: string) => {
      if (inPrepare) { committed = { conversationId, deliveryId }; throw new Error('readback failed'); }
      return realGet(conversationId, deliveryId);
    }) as typeof store.get);
    expect(manager.sendInput('pooled-session', 'committed then readback failed')).toBe(false);
    expect(paste).not.toHaveBeenCalled();
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(false);
    expect(committed).not.toBeNull();
    expect(realGet(committed!.conversationId, committed!.deliveryId)?.transportState).toBe('prepared');
  });


  it('a typed message leaves no flag, and a new attempt clears an old one', () => {
    const { manager, paste } = boot();
    const confined = vi.spyOn(manager as unknown as { confinedWriteRefused(): boolean }, 'confinedWriteRefused').mockReturnValue(true);
    expect(manager.sendInput('pooled-session', 'refused message')).toBe(false);
    confined.mockReturnValue(false);
    expect(manager.sendInput('pooled-session', 'typed message')).toBe(true);
    expect(paste).toHaveBeenCalledTimes(1);
    expect(manager.consumeRefusedBeforeTyping('pooled-session')).toBe(false);
  });
});
