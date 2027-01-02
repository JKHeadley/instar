/**
 * Rung 6 part B: a delivered message counts as read only once its id is in the
 * recipient session's transcript. Not there after 5 minutes: one resend. Still
 * not there 5 minutes after the resend: failed, and the sender is told. Unknown:
 * today's behaviour.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageDelivery, type TmuxOperations } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { resolveSessionTarget, type ResolverSession } from '../../src/messaging/sessionAddressResolver.js';
import {
  DeliveryRetryManager, READ_CHECK_AFTER_MS, UNREAD_RESEND_REASON, UNREAD_FAIL_REASON,
} from '../../src/messaging/DeliveryRetryManager.js';
import { transcriptHolds, findLiveClaudeTranscript, findLiveCodexRollout, findSessionTranscript, recipientReadVerdict, type ReadCheckSession } from '../../src/messaging/recipientTranscriptRead.js';
import { resolveFrameworkTranscriptPath } from '../../src/core/FrameworkSessionStore.js';
import type { MessageEnvelope, MessageType } from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/unit/delivered-means-read.test.ts';
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

function delivered(opts: { deliveredMsAgo?: number; type?: MessageType; resent?: boolean; reason?: string } = {}): MessageEnvelope {
  const at = ago(opts.deliveredMsAgo ?? READ_CHECK_AFTER_MS + 60_000);
  const transitions: MessageEnvelope['delivery']['transitions'] = [{ from: 'created', to: 'sent', at: ago(20 * 60_000) }];
  if (opts.resent) {
    transitions.push({ from: 'sent', to: 'delivered', at: ago(12 * 60_000) });
    transitions.push({ from: 'delivered', to: 'queued', at: ago(11 * 60_000), reason: UNREAD_RESEND_REASON });
    transitions.push({ from: 'queued', to: 'delivered', at, reason: 'Retry attempt 1' });
  } else {
    transitions.push({ from: 'sent', to: 'delivered', at, ...(opts.reason ? { reason: opts.reason } : {}) });
  }
  return {
    schemaVersion: 1,
    message: {
      id: crypto.randomUUID(),
      from: { agent: 'test-agent', session: 'sender-session', machine: 'm1' },
      to: { agent: 'test-agent', session: 'target-session', machine: 'local' },
      type: opts.type ?? 'handoff', priority: 'high', subject: 'GO', body: 'publish now',
      createdAt: ago(20 * 60_000), ttlMinutes: 120,
    },
    transport: { relayChain: [], originServer: 'http://localhost:1', nonce: `${crypto.randomUUID()}:x`, timestamp: ago(20 * 60_000) },
    delivery: { phase: 'delivered', transitions, attempts: 1 },
  };
}

describe('delivered means read (rung 6 part B)', () => {
  let dir: string;
  let store: MessageStore;
  let typed: number;
  let deadLetters: Array<{ id: string; reason: string }>;
  let readAnswer: boolean | null;
  let readCalls: number;
  let manager: DeliveryRetryManager;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-read-test-'));
    store = new MessageStore(dir);
    await store.initialize();
    typed = 0; deadLetters = []; readAnswer = null; readCalls = 0;
    const tmux: TmuxOperations = {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => { typed++; return true; }, getOutputLineCount: () => 100,
    };
    manager = new DeliveryRetryManager(store, new MessageDelivery(new MessageFormatter(), tmux), {
      agentName: 'test-agent',
      onDeadLetter: (e, reason) => deadLetters.push({ id: e.message.id, reason }),
      readByRecipient: () => { readCalls++; return readAnswer; },
    });
  });
  afterEach(() => {
    manager.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
  });

  it('checks once more at expiry and records a late transcript find without typing again', async () => {
    const env = delivered({ deliveredMsAgo: 1000 });
    env.delivery.expiresAt = Date.now() - 1;
    await store.save(env);
    readAnswer = true;
    await manager.tick();
    expect((await store.get(env.message.id))?.delivery.phase).toBe('read');
    expect(typed).toBe(0);
    expect(deadLetters).toEqual([]);
  });

  it.each([false, null])('archives an expired delivery without retry when the last look is %s', async (answer) => {
    const env = delivered({ resent: true });
    env.delivery.expiresAt = Date.now() - 1;
    await store.save(env);
    readAnswer = answer;
    await manager.tick();
    expect((await store.getArchived(env.message.id))?.delivery.phase).toBe('delivered');
    expect(typed).toBe(0);
    expect(deadLetters).toEqual([]);
  });

  it('marks a message read when its id is in the recipient transcript', async () => {
    const env = delivered(); await store.save(env); readAnswer = true;
    await manager.tick();
    const got = (await store.get(env.message.id))!;
    expect(got.delivery.phase).toBe('read');
    expect(got.delivery.transitions.at(-1)?.reason).toBe('found in the recipient session transcript');
    expect(deadLetters).toEqual([]);
  });

  it('resends once when the message is not in the transcript 5 minutes after delivery', async () => {
    const env = delivered(); await store.save(env); readAnswer = false;
    await manager.tick();
    const queued = (await store.get(env.message.id))!;
    expect(queued.delivery.phase).toBe('queued');
    expect(queued.delivery.transitions.at(-1)?.reason).toBe(UNREAD_RESEND_REASON);
    await manager.tick();
    expect((await store.get(env.message.id))!.delivery.phase).toBe('delivered');
    expect(typed).toBeGreaterThan(0);
    expect(deadLetters).toEqual([]);
  });

  it('resends a message that had waited for its session before it was typed', async () => {
    const env = delivered();
    env.delivery.holderRetryState = { attempts: 1, lastAttemptAt: Date.now() - READ_CHECK_AFTER_MS - 60_000, firstAttemptAt: Date.now() - READ_CHECK_AFTER_MS - 65_000 };
    await store.save(env); readAnswer = false;
    await manager.tick();
    await manager.tick();
    expect((await store.get(env.message.id))?.delivery.phase).toBe('delivered');
    expect(typed).toBeGreaterThan(0);
    expect(deadLetters).toEqual([]);
  });

  it('fails and tells the sender when it is still not read 5 minutes after the resend', async () => {
    const env = delivered({ resent: true }); await store.save(env); readAnswer = false;
    await manager.tick();
    const got = (await store.get(env.message.id))!;
    expect(got.delivery).toMatchObject({ phase: 'failed', failureReason: UNREAD_FAIL_REASON });
    expect(deadLetters).toEqual([{ id: env.message.id, reason: UNREAD_FAIL_REASON }]);
    expect(typed).toBe(0);
  });

  it('changes nothing when the transcript cannot be read', async () => {
    const env = delivered(); await store.save(env); readAnswer = null;
    await manager.tick();
    expect((await store.get(env.message.id))!.delivery.phase).toBe('delivered');
    expect(readCalls).toBe(1);
    expect(deadLetters).toEqual([]);
  });

  it('asks again a minute after the transcript could not tell, not on every tick', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const env = delivered(); await store.save(env); readAnswer = null;
      const get = vi.spyOn(store, 'get');
      for (let tick = 0; tick < 4; tick++) { await manager.tick(); vi.setSystemTime(Date.now() + 15_000); }
      expect({ looks: readCalls, reads: get.mock.calls.length }).toEqual({ looks: 1, reads: 1 });
      readAnswer = true;
      await manager.tick();
      expect(readCalls).toBe(2);
      expect((await store.get(env.message.id))!.delivery.phase).toBe('read');
    } finally { vi.useRealTimers(); }
  });

  it('asks at once after a restart, and leaves alone a message acknowledged in between', async () => {
    const env = delivered(); await store.save(env); readAnswer = null;
    await manager.tick();
    const restarted = new DeliveryRetryManager(store, new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => { typed++; return true; },
    }), { agentName: 'test-agent', readByRecipient: () => { readCalls++; return null; } });
    await restarted.tick();
    restarted.stop();
    expect(readCalls).toBe(2);
    const answered = (await store.get(env.message.id))!; answered.delivery.phase = 'read';
    await store.updateEnvelope(answered);
    await manager.tick();
    expect((await store.get(env.message.id))!.delivery.phase).toBe('read');
    expect({ readCalls, typed, deadLetters }).toEqual({ readCalls: 2, typed: 0, deadLetters: [] });
  });

  it('keeps asking on every tick while the answer is a clear not read', async () => {
    const env = delivered({ reason: 'queued for session target-session: accepted by its delivery queue, not typed yet' });
    await store.save(env); readAnswer = false;
    await manager.tick();
    await manager.tick();
    expect(readCalls).toBe(2);
  });

  it('ends a message whose time runs out between two looks on the next tick', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const env = delivered(); env.message.ttlMinutes = 21; // 20 minutes old: one minute left
      await store.save(env); readAnswer = null;
      vi.setSystemTime(Date.now() + 30_000);
      await manager.tick();
      vi.setSystemTime(Date.now() + 31_000);
      expect((await manager.tick()).expired).toBe(1);
      expect(readCalls).toBe(2); // The final look bypasses the earlier unknown result.
      expect(await store.get(env.message.id)).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('does not check a message delivered less than 5 minutes ago', async () => {
    const env = delivered({ deliveredMsAgo: 60_000 }); await store.save(env); readAnswer = false;
    await manager.tick();
    expect(readCalls).toBe(0);
    expect((await store.get(env.message.id))!.delivery.phase).toBe('delivered');
  });

  it('never checks a delivery notice, so a bounce cannot bounce', async () => {
    const env = delivered({ type: 'delivery-notice' }); await store.save(env); readAnswer = false;
    await manager.tick();
    expect(readCalls).toBe(0);
  });

  it('does not resend a message still waiting in the session queue (not typed yet)', async () => {
    const env = delivered({ reason: 'queued for session target-session: accepted by its delivery queue, not typed yet' });
    await store.save(env); readAnswer = false;
    await manager.tick();
    expect((await store.get(env.message.id))!.delivery.phase).toBe('delivered');
    expect(typed).toBe(0);
  });

  describe('accepted while something else was in the way, and not typed yet', () => {
    let held: boolean;
    let skew: number;
    let holding: DeliveryRetryManager;
    let id: string;
    const ticks = async (...minutes: number[]) => { for (const m of minutes) { skew += m * 60_000; await holding.tick(); } };
    const resends = async () => (await store.get(id))!.delivery.transitions.filter((t) => t.reason === UNREAD_RESEND_REASON).length;
    beforeEach(async () => {
      held = true; skew = 0; readAnswer = false;
      const real = Date.now;
      vi.spyOn(Date, 'now').mockImplementation(() => real() + skew);
      holding = new DeliveryRetryManager(store, new MessageDelivery(new MessageFormatter(), {
        getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
        sendKeys: () => { typed++; return true; },
      }), {
        agentName: 'test-agent', readByRecipient: () => readAnswer, stillHeld: () => held,
        onDeadLetter: (e, reason) => deadLetters.push({ id: e.message.id, reason }),
      });
      const env = delivered({ reason: 'queued for session target-session: accepted by its delivery queue, not typed yet' });
      env.message.ttlMinutes = 600; id = env.message.id;
      await store.save(env);
    });
    afterEach(() => { holding.stop(); vi.restoreAllMocks(); });

    it('is not sent again while it is still held, however long that takes', async () => {
      await ticks(0, 30, 60, 120);
      expect({ typed, resends: await resends(), phase: (await store.get(id))!.delivery.phase }).toEqual({ typed: 0, resends: 0, phase: 'delivered' });
    });

    it('is sent again once when nothing is held any more and nobody read it, and then its sender is told', async () => {
      await ticks(0);
      held = false;
      await ticks(1, 4);
      expect(await resends()).toBe(0);
      await ticks(1, 1);
      expect(await resends()).toBe(1);
      expect(typed).toBe(1);
      await ticks(6, 1);
      expect((await store.get(id))!.delivery).toMatchObject({ phase: 'failed', failureReason: UNREAD_FAIL_REASON });
      expect(deadLetters).toEqual([{ id, reason: UNREAD_FAIL_REASON }]);
      expect(typed).toBe(1);
    });

    it('is not typed a second time when it went in and its transcript shows it a little later', async () => {
      await ticks(0);
      held = false;
      await ticks(1, 2);
      readAnswer = true;
      await ticks(1, 10);
      expect({ typed, resends: await resends(), phase: (await store.get(id))!.delivery.phase }).toEqual({ typed: 0, resends: 0, phase: 'read' });
    });

    it('waits anew when something is held for its session again', async () => {
      held = false;
      await ticks(0, 4);
      held = true;
      await ticks(2);
      held = false;
      await ticks(1, 4);
      expect({ typed, resends: await resends() }).toEqual({ typed: 0, resends: 0 });
    });
  });

  it('bounces to the sender a message typed into a session that has since ended', async () => {
    // The recipient restarted or was moved to another account: a new session id.
    const gone = new DeliveryRetryManager(store, new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => { typed++; return true; }, getOutputLineCount: () => 100,
    }), {
      agentName: 'test-agent',
      onDeadLetter: (e, reason) => deadLetters.push({ id: e.message.id, reason }),
      readByRecipient: () => false,
      isPinnedSessionLive: () => false,
    });
    const env = delivered(); env.delivery.resolvedSession = 'target-session'; env.delivery.resolvedSessionId = 'old-id';
    await store.save(env);
    await gone.tick();
    expect((await store.get(env.message.id))!.delivery.transitions.at(-1)?.reason).toBe(UNREAD_RESEND_REASON);
    await gone.tick();
    gone.stop();
    expect((await store.get(env.message.id))!.delivery).toMatchObject({ phase: 'failed', failureReason: 'resolved-session-ended' });
    expect(deadLetters).toEqual([{ id: env.message.id, reason: 'resolved-session-ended' }]);
    expect(typed).toBe(0);
  });

  describe('typed into a session that ended before reading it', () => {
    const OLD = { id: 'old-id', name: 'talk', tmuxSession: 'target-session', status: 'completed', startedAt: ago(60 * 60_000), telegramTopicId: 42 };
    const NEXT = { ...OLD, id: 'next-id', status: 'running', startedAt: ago(2 * 60_000) };
    let sessions: ResolverSession[];
    let gone: DeliveryRetryManager;

    const start = async (list: ResolverSession[]) => {
      sessions = list;
      const live = (name: string, id: string) => sessions.some((s) => s.tmuxSession === name && s.id === id && s.status === 'running');
      const delivery = new MessageDelivery(new MessageFormatter(), {
        getForegroundProcess: () => 'bash', isSessionAlive: () => true, isSessionGeneration: live, hasActiveHumanInput: () => false,
        sendKeys: () => { typed++; return true; }, getOutputLineCount: () => 100,
      });
      const router = new MessageRouter(store, delivery, {
        localAgent: 'test-agent', localMachine: 'm1', serverUrl: 'http://x', isOwnSession: () => true,
        resolveSession: (target, asOf) => resolveSessionTarget(target, { sessions, sessionNameForTopic: () => null, isStandingDown: () => false, prefix: 'test-agent', asOf }),
      });
      gone = new DeliveryRetryManager(store, delivery, {
        agentName: 'test-agent', readByRecipient: () => readAnswer, isPinnedSessionLive: live,
        redeliverUnresolved: (e, claim) => router.redeliverSameAgentLocal(e, claim),
        onDeadLetter: (e, reason) => deadLetters.push({ id: e.message.id, reason }),
      });
      const env = delivered(); env.delivery.resolvedSession = 'target-session'; env.delivery.resolvedSessionId = 'old-id';
      await store.save(env);
      return env.message.id;
    };
    afterEach(() => { gone.stop(); vi.restoreAllMocks(); });

    it('reaches the next session of the same conversation, once', async () => {
      readAnswer = false;
      const id = await start([OLD, NEXT]);
      await gone.tick(); await gone.tick();
      const once = typed;
      await gone.tick(); await gone.tick();
      expect((await store.get(id))!.delivery).toMatchObject({ phase: 'delivered', resolvedSessionId: 'next-id' });
      expect(once).toBeGreaterThan(0);
      expect(typed).toBe(once);
      expect(deadLetters).toEqual([]);
    });

    it('waits for a conversation that is not back yet', async () => {
      readAnswer = false;
      const id = await start([OLD]);
      const real = Date.now; let skew = 0;
      vi.spyOn(Date, 'now').mockImplementation(() => real() + skew);
      await gone.tick(); await gone.tick();
      expect((await store.get(id))!.delivery).toMatchObject({ phase: 'received', holderPending: true });
      expect(deadLetters).toEqual([]);
      sessions = [OLD, NEXT]; skew = 31_000;
      await gone.tick();
      expect((await store.get(id))!.delivery).toMatchObject({ phase: 'delivered', resolvedSessionId: 'next-id' });
      expect(deadLetters).toEqual([]);
    });

    it('tells the sender once when the conversation never comes back', async () => {
      readAnswer = false;
      const id = await start([OLD]);
      const real = Date.now; let skew = 0;
      vi.spyOn(Date, 'now').mockImplementation(() => real() + skew);
      await gone.tick(); await gone.tick();
      expect(deadLetters).toEqual([]);
      skew = 6 * 60_000;
      await gone.tick(); await gone.tick();
      expect(deadLetters.map((d) => d.id)).toEqual([id]);
      expect(typed).toBe(0);
    });

    it('is not typed again when the old session had read it', async () => {
      readAnswer = true;
      const id = await start([OLD, NEXT]);
      await gone.tick(); await gone.tick();
      expect((await store.get(id))!.delivery.phase).toBe('read');
      expect(typed).toBe(0);
    });

    it('still fails for a job run and for a session without a conversation of its own', async () => {
      readAnswer = false;
      for (const own of [{ telegramTopicId: undefined }, { telegramTopicId: undefined, jobSlug: 'nightly' }]) {
        deadLetters = [];
        const id = await start([{ ...OLD, ...own }, { ...NEXT, ...own, startedAt: ago(30 * 60_000) }]);
        await gone.tick(); await gone.tick();
        expect((await store.get(id))!.delivery).toMatchObject({ phase: 'failed', failureReason: 'resolved-session-ended' });
        expect(deadLetters).toEqual([{ id, reason: 'resolved-session-ended' }]);
        expect(typed).toBe(0);
        gone.stop();
      }
    });
  });

  it('neither resends nor bounces a message whose ended session cannot tell (another framework)', async () => {
    // A Gemini recipient restarted: the read check cannot tell, as while it ran.
    const gone = new DeliveryRetryManager(store, new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => { typed++; return true; }, getOutputLineCount: () => 100,
    }), {
      agentName: 'test-agent',
      onDeadLetter: (e, reason) => deadLetters.push({ id: e.message.id, reason }),
      // The real verdict: the session it was typed into ended and ran Gemini.
      readByRecipient: () => recipientReadVerdict({
        name: 'target-session', pin: 'old-id', running: [],
        pinnedRecord: () => ({ id: 'old-id', tmuxSession: 'target-session', framework: 'gemini-cli', claudeSessionId: crypto.randomUUID() }),
        transcriptRead: () => false,
      }),
      isPinnedSessionLive: () => false,
    });
    const env = delivered(); env.delivery.resolvedSession = 'target-session'; env.delivery.resolvedSessionId = 'old-id';
    await store.save(env);
    await gone.tick();
    await gone.tick();
    gone.stop();
    const after = (await store.get(env.message.id))!.delivery;
    expect(after.phase).toBe('delivered');
    expect(after.transitions.some((t) => t.reason === UNREAD_RESEND_REASON)).toBe(false);
    expect(deadLetters).toEqual([]);
    expect(typed).toBe(0);
  });
});

describe('recipientReadVerdict', () => {
  const claude = (id: string, tmux = 'target'): ReadCheckSession => ({ id, tmuxSession: tmux, claudeSessionId: crypto.randomUUID() });
  const ask = (o: Partial<Parameters<typeof recipientReadVerdict>[0]>) => recipientReadVerdict({
    name: 'target', pin: 'p1', running: [], pinnedRecord: () => null, transcriptRead: () => false, ...o,
  });

  it('asks the transcript of the session it was typed into while that session runs', () => {
    expect(ask({ running: [claude('p1')], transcriptRead: () => true })).toBe(true);
    expect(ask({ running: [claude('p1')], transcriptRead: () => null })).toBeNull();
  });

  it('cannot tell for a running session of another framework', () => {
    let asked = false;
    const gemini: ReadCheckSession = { id: 'p1', tmuxSession: 'target', framework: 'gemini-cli', claudeSessionId: crypto.randomUUID() };
    expect(ask({ running: [gemini], transcriptRead: () => { asked = true; return false; } })).toBeNull();
    expect(asked).toBe(false);
  });

  it('asks a running Codex session\'s rollout, as for a Claude one', () => {
    const codex: ReadCheckSession = { id: 'p1', tmuxSession: 'target', framework: 'codex-cli', claudeSessionId: crypto.randomUUID() };
    expect(ask({ running: [codex], transcriptRead: () => true })).toBe(true);
    // Absent mid-turn proves nothing: Codex writes input typed during a turn only
    // when the turn ends, so a running Codex session never answers not read.
    expect(ask({ running: [codex], transcriptRead: () => false })).toBeNull();
    expect(ask({ running: [codex], transcriptRead: () => null })).toBeNull();
    // A running Claude session still answers not read.
    expect(ask({ running: [claude('p1')], transcriptRead: () => false })).toBe(false);
    // A Codex session with no thread id recorded cannot tell.
    expect(ask({ running: [{ ...codex, claudeSessionId: undefined }], transcriptRead: () => false })).toBeNull();
  });

  it('answers not read when the pinned session was replaced and its old transcript lacks the message', () => {
    expect(ask({ running: [claude('p2')], pinnedRecord: () => claude('p1') })).toBe(false);
  });

  it('answers read when the replaced session had already taken the message in', () => {
    expect(ask({ running: [claude('p2')], pinnedRecord: () => claude('p1'), transcriptRead: () => true })).toBe(true);
  });

  it('answers not read when the pinned session ended and its record is missing or unreadable', () => {
    expect(ask({})).toBe(false);
    expect(ask({ pinnedRecord: () => { throw new Error('bad key'); } })).toBe(false);
  });

  it('cannot tell when the pinned session that ended ran another framework, as while it ran', () => {
    const geminiEnded: ReadCheckSession = { id: 'p1', tmuxSession: 'target', framework: 'gemini-cli', claudeSessionId: crypto.randomUUID() };
    let asked = false;
    expect(ask({ running: [claude('p2')], pinnedRecord: () => geminiEnded, transcriptRead: () => { asked = true; return false; } })).toBeNull();
    expect(ask({ pinnedRecord: () => geminiEnded })).toBeNull();
    expect(asked).toBe(false);
  });

  it('answers an ended Codex session from its own rollout; unknown stays unknown', () => {
    const codexEnded: ReadCheckSession = { id: 'p1', tmuxSession: 'target', framework: 'codex-cli', claudeSessionId: crypto.randomUUID() };
    expect(ask({ running: [claude('p2')], pinnedRecord: () => codexEnded, transcriptRead: () => true })).toBe(true);
    expect(ask({ pinnedRecord: () => codexEnded, transcriptRead: () => false })).toBe(false);
    // Rollout not found: cannot tell, never "not read" (the 12 Dec false bounces).
    expect(ask({ pinnedRecord: () => codexEnded, transcriptRead: () => null })).toBeNull();
    expect(ask({ pinnedRecord: () => ({ ...codexEnded, claudeSessionId: undefined }) })).toBeNull();
  });

  it('cannot tell when the ended record was pruned and the session now under that name runs another framework', () => {
    const codexNow: ReadCheckSession = { id: 'p2', tmuxSession: 'target', framework: 'codex-cli', claudeSessionId: crypto.randomUUID() };
    expect(ask({ running: [codexNow] })).toBeNull();
    expect(ask({ running: [codexNow], pinnedRecord: () => { throw new Error('bad key'); } })).toBeNull();
    // A pruned record with a Claude session now under that name still answers not read.
    expect(ask({ running: [claude('p2')] })).toBe(false);
  });

  it('still answers not read for an ended Claude session whose transcript lacks the message or cannot be read', () => {
    expect(ask({ pinnedRecord: () => claude('p1'), transcriptRead: () => false })).toBe(false);
    expect(ask({ pinnedRecord: () => claude('p1'), transcriptRead: () => null })).toBe(false);
  });

  it('cannot tell with no pin and no running session (unchanged)', () => {
    expect(ask({ pin: undefined })).toBeNull();
  });
});

describe('transcriptHolds', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-transcript-test-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP }); });
  const line = (t: string, text: string) => JSON.stringify({ type: 'user', timestamp: t, message: { content: text } }) + '\n';

  it('finds the id in the transcript', () => {
    const f = path.join(dir, 't.jsonl');
    fs.writeFileSync(f, line(ago(60_000), 'hello') + line(ago(1000), '[AGENT MESSAGE] from: echo/x | priority: high\ntype: handoff | id: abc-123\nGO'));
    expect(transcriptHolds(f, 'abc-123', Date.now() - 120_000)).toBe(true);
  });

  it('answers false once it passes entries older than the delivery', () => {
    const f = path.join(dir, 't.jsonl');
    fs.writeFileSync(f, line(ago(3_600_000), 'old') + line(ago(1000), 'other work'));
    expect(transcriptHolds(f, 'abc-123', Date.now() - 60_000)).toBe(false);
  });

  it('answers null when nothing was written to the file since delivery', () => {
    const f = path.join(dir, 't.jsonl');
    fs.writeFileSync(f, line(ago(3_600_000), 'old'));
    const old = new Date(Date.now() - 3_600_000);
    fs.utimesSync(f, old, old);
    expect(transcriptHolds(f, 'abc-123', Date.now() - 60_000)).toBeNull();
  });

  it('finds an id carried in a queued_command attachment (input typed during a turn)', () => {
    const f = path.join(dir, 't.jsonl');
    const id = 'b60a820e-1111-4222-8333-944455556666';
    const entry = { type: 'attachment', timestamp: ago(1000), attachment: { type: 'queued_command', prompt: `[AGENT MESSAGE] from: echo/x\ntype: handoff | id: ${id}\nGO` } };
    fs.writeFileSync(f, line(ago(600_000), 'start') + JSON.stringify(entry) + '\n');
    expect(transcriptHolds(f, id, Date.now() - 120_000)).toBe(true);
  });

  it('picks the most recently written copy when an account move left a stale one', () => {
    const sid = 'd318c317-9bd6-4927-9eee-7b9aa8f7bde9';
    const proj = path.join(dir, 'proj');
    const stale = resolveFrameworkTranscriptPath({ framework: 'claude-code', sessionId: sid, projectDir: proj, homeDir: dir, configHome: path.join(dir, '.claude-a') });
    const live = resolveFrameworkTranscriptPath({ framework: 'claude-code', sessionId: sid, projectDir: proj, homeDir: dir, configHome: path.join(dir, '.claude-b') });
    for (const f of [stale, live]) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, line(ago(1000), 'x')); }
    const old = new Date(Date.now() - 5 * 86_400_000);
    fs.utimesSync(stale, old, old);
    expect(findLiveClaudeTranscript(sid, proj, dir)).toBe(live);
  });

  it('answers null for a missing file', () => {
    expect(transcriptHolds(path.join(dir, 'none.jsonl'), 'abc-123', Date.now())).toBeNull();
  });

  it('finds an id that straddles a 1 MiB chunk boundary', () => {
    const f = path.join(dir, 'big.jsonl');
    const id = '7b76f487-2e44-4493-b548-d8b874bb79eb';
    const tail = 'x'.repeat(1024 * 1024 - 10);
    fs.writeFileSync(f, `${line(ago(1000), 'start')}| id: ${id}${tail}`);
    // The head begins 10 bytes before the last chunk's start.
    expect(transcriptHolds(f, id, Date.now() - 60_000)).toBe(true);
  });

  it('a number in a list the session asked for is no arrival; every form of the typed head is', () => {
    const f = path.join(dir, 't.jsonl');
    const { message } = delivered();
    const list = { type: 'user', timestamp: ago(1000), message: { content: [{ type: 'tool_result', content: `${message.id} 2027-01-02 x -> y | Plan\n{"id": "${message.id}"}` }] } };
    fs.writeFileSync(f, line(ago(600_000), 'start') + JSON.stringify(list) + '\n');
    expect(transcriptHolds(f, message.id, Date.now() - 120_000)).toBe(false);
    const write = new MessageFormatter();
    for (const head of [write.formatInline(message), write.formatWaiting([message]), write.formatPointer(message)]) {
      fs.writeFileSync(f, line(ago(600_000), 'start') + line(ago(1000), head));
      expect(transcriptHolds(f, message.id, Date.now() - 120_000)).toBe(true);
    }
  });

  it('finds a head whose number is cut by the mark between two pasted pieces', () => {
    const f = path.join(dir, 't.jsonl');
    const id = '5f0c2b1e-1111-4222-8333-944455556666';
    for (const mark of ['\n</pasted_content id="1a2b">\n\n\n<pasted_content id="1a2b">\n', '\n</pasted_content id="1a2b">\n\n']) {
      for (const at of [0, 8, 20, 35]) {
        fs.writeFileSync(f, line(ago(600_000), 'start') + line(ago(1000), `type: handoff | id: ${id.slice(0, at)}${mark}${id.slice(at)}\nGO`));
        expect(transcriptHolds(f, id, Date.now() - 120_000), `${at} ${mark}`).toBe(true);
      }
    }
  });
});

describe('findLiveCodexRollout', () => {
  let home: string;
  beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-codex-home-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: OP }); });
  const tid = '01a2691e-c2f4-73c3-a891-a5f529a076e3';
  // A local start time: 23:19 on 11 Dec, so the day folder is 2026/12/11.
  const started = new Date(2026, 11, 11, 23, 19, 13);
  const line = (t: string, text: string) => JSON.stringify({ timestamp: t, type: 'response_item', payload: { role: 'user', content: [{ type: 'input_text', text }] } }) + '\n';
  const put = (codexHome: string, day: Date, body: string, mtime?: Date) => {
    const dir = path.join(home, codexHome, 'sessions', String(day.getFullYear()), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0'));
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `rollout-2026-12-11T23-19-13-${tid}.jsonl`);
    fs.writeFileSync(f, body);
    if (mtime) fs.utimesSync(f, mtime, mtime);
    return f;
  };
  const rec = (): ReadCheckSession & { claudeSessionId: string } => ({ id: 'p1', tmuxSession: 't', framework: 'codex-cli', claudeSessionId: tid, startedAt: started.toISOString() });

  it('finds the rollout in a per-account Codex home, and it answers read when it holds the id', () => {
    const msg = '14ebde24-1111-4222-8333-944455556666';
    const f = put('.codex-acct', started, line(ago(600_000), 'start') + line(ago(1000), `[AGENT MESSAGE] from: echo/x | priority: high\ntype: handoff | id: ${msg}\nGO`));
    expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBe(f);
    const found = findSessionTranscript(rec(), '/nowhere', home)!;
    expect(found).toBe(f);
    expect(transcriptHolds(found, msg, Date.now() - 120_000)).toBe(true);
  });

  it('answers not read when the rollout was written since delivery and lacks the id', () => {
    const f = put('.codex', started, line(ago(3_600_000), 'old') + line(ago(1000), 'other work'));
    expect(transcriptHolds(findSessionTranscript(rec(), '/nowhere', home)!, 'abc-123', Date.now() - 60_000)).toBe(false);
    expect(f).toContain(path.join('.codex', 'sessions'));
  });

  it('answers null when no rollout is found (wrong day, bad id, unknown start)', () => {
    const far = new Date(started.getTime() + 5 * 86_400_000);
    put('.codex-acct', far, line(ago(1000), 'x'));
    expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBeNull();
    expect(findLiveCodexRollout('not-a-uuid', started.toISOString(), home)).toBeNull();
    expect(findLiveCodexRollout(tid, undefined, home)).toBeNull();
    expect(findSessionTranscript({ ...rec(), startedAt: undefined }, '/nowhere', home)).toBeNull();
  });

  it('searches the day before the start day (time-zone and midnight skew)', () => {
    const f = put('.codex-acct', new Date(started.getTime() - 86_400_000), line(ago(1000), 'x'));
    expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBe(f);
  });

  it('finds the conversation of a session that was resumed days after it began', () => {
    const f = put('.codex-acct', started, line(ago(1000), 'x'));
    const resumed = new Date(started.getTime() + 5 * 86_400_000).toISOString();
    expect(findLiveCodexRollout(tid, resumed, home)).toBe(f);
  });

  it('picks the newest copy when a backup home holds an older one', () => {
    const old = put('.codex-backup', started, line(ago(1000), 'x'), new Date(Date.now() - 86_400_000));
    const live = put('.codex-acct', started, line(ago(1000), 'x'));
    expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBe(live);
    expect(old).not.toBe(live);
  });

  it('does not list an unchanged day folder again, and finds a copy that is added later', () => {
    const first = put('.codex-acct', started, line(ago(1000), 'x'), new Date(Date.now() - 3_600_000));
    const other = put('.codex-other', started, line(ago(1000), 'x'));
    SafeFsExecutor.safeUnlinkSync(other, { operation: OP });
    const long = new Date(Date.now() - 600_000);
    const folders = [first, other].map((f) => path.dirname(f));
    for (const dir of folders) fs.utimesSync(dir, long, long);
    const list = vi.spyOn(fs, 'readdirSync');
    const listed = () => list.mock.calls.filter(([d]) => folders.includes(String(d))).length;
    try {
      for (let i = 0; i < 5; i++) expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBe(first);
      expect(listed()).toBe(2); // each folder once, not five times

      // The session moved to the other account: its new copy is found at the next question, and at every one after it.
      put('.codex-other', started, line(ago(1000), 'x'));
      for (let i = 0; i < 3; i++) expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBe(other);
    } finally { list.mockRestore(); }
  });

  it('lists a folder that has just changed again, so a second file in the same moment is not missed', () => {
    const old = put('.codex-acct', started, line(ago(1000), 'x'), new Date(Date.now() - 3_600_000));
    const dir = path.dirname(old);
    const fresh = new Date(Date.now() + 60_000); // ahead of the clock, so a slow machine cannot make it old
    SafeFsExecutor.safeUnlinkSync(old, { operation: OP });
    fs.utimesSync(dir, fresh, fresh);
    expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBeNull();
    const f = put('.codex-acct', started, line(ago(1000), 'x'));
    fs.utimesSync(dir, fresh, fresh); // the same time as before
    expect(findLiveCodexRollout(tid, started.toISOString(), home)).toBe(f);
  });

  it('does not look in Codex homes for a Claude session', () => {
    put('.codex-acct', started, line(ago(1000), 'x'));
    expect(findSessionTranscript({ ...rec(), framework: 'claude-code' }, '/nowhere', home)).toBeNull();
  });
});
