/**
 * Tier-2 integration test for the calm "🩺 Agent Health" lane — exercises the
 * REAL TelegramAdapter.createAttentionItem with the Telegram HTTP layer (apiCall)
 * stubbed, so we observe exactly how many forum topics self-health notices spawn.
 *
 * Regression for the 2026-06-04 incident: StaleSessionBackstop raised one HIGH
 * "Session topic-X is stale but unkillable" attention item per stall episode, and
 * because HIGH bypasses the flood guard, each spawned a brand-new forum topic → a
 * wall of "stale but unkillable" topics. Routine notices now stay in the
 * attention record. Only notices marked needsUser use the one named lane topic.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StaleSessionBackstop, type Liveness } from '../../src/monitoring/StaleSessionBackstop.js';
import type { Session } from '../../src/core/types.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

interface Recorder {
  forumTopicsCreated: number;
  topicTitles: string[];
  messagesByThread: Map<number, number>;
}

function installApiStub(adapter: TelegramAdapter): Recorder {
  const rec: Recorder = { forumTopicsCreated: 0, topicTitles: [], messagesByThread: new Map() };
  let threadSeq = 2000;
  vi.spyOn(adapter as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> }, 'apiCall')
    .mockImplementation(async (method: string, params: Record<string, unknown>) => {
      if (method === 'createForumTopic') {
        rec.forumTopicsCreated++;
        rec.topicTitles.push(String(params.name ?? ''));
        return { message_thread_id: ++threadSeq, name: params.name };
      }
      if (method === 'sendMessage') {
        const tid = typeof params.message_thread_id === 'number' ? params.message_thread_id : 0;
        rec.messagesByThread.set(tid, (rec.messagesByThread.get(tid) ?? 0) + 1);
        return { message_id: Math.floor(threadSeq * 10 + 1) };
      }
      return { ok: true };
    });
  return rec;
}

describe('Agent-Health lane (integration with real TelegramAdapter)', () => {
  let adapter: TelegramAdapter;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-agent-health-lane-'));
    adapter = new TelegramAdapter(
      { token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100 },
      tmpDir,
    );
  });

  afterEach(async () => {
    await adapter.stop();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'agent-health-lane cleanup' });
  });

  function monitor() {
    const rec = installApiStub(adapter);
    const session = { id: 'session-a', name: 'work', tmuxSession: 'pane' } as Session;
    const state = { running: true, reachable: true, live: 'alive' as Liveness, frame: 'idle', now: 0 };
    const start = () => new StaleSessionBackstop({
      attention: adapter,
      now: () => state.now,
      listRunningSessions: () => state.running ? [session] : [],
      probeLiveness: () => ({ reachable: state.reachable, liveness: new Map([['pane', state.live]]) }),
      snapshot: () => ({
        transcriptResolved: false, transcriptSize: 0, transcriptTailHash: null, mainProcessActive: false,
        idleStateToken: state.frame, descendantCpuSeconds: 0, isJobSession: false,
      }),
      raiseAttention: async item => {
        await adapter.createAttentionItem({ ...item, category: 'degradation', priority: 'NORMAL' });
        return true;
      },
    });
    const backstop = start();
    const stall = async () => {
      await backstop.tick();
      state.now += 181 * 60_000;
      await backstop.tick();
      expect(adapter.getAttentionItem('stale-session-a-1')?.status).toBe('OPEN');
    };
    return { rec, state, start, backstop, stall };
  }

  it('keeps a stalled notice open until progress and closes it without sending', async () => {
    const { rec, state, backstop, stall } = monitor();
    await stall();
    await backstop.tick();
    expect(adapter.getAttentionItem('stale-session-a-1')?.status).toBe('OPEN');
    state.frame = 'working';
    await backstop.tick();
    expect(adapter.getAttentionItem('stale-session-a-1')?.status).toBe('DONE');
    expect(rec.messagesByThread.size).toBe(0);
  });

  it('closes an ended session notice silently after a fresh monitor starts', async () => {
    const { rec, state, start, stall } = monitor();
    await stall();
    state.running = false;
    const restarted = start();
    state.reachable = false;
    await restarted.tick();
    expect(adapter.getAttentionItem('stale-session-a-1')?.status).toBe('OPEN');
    const beforeClose = [...rec.messagesByThread];
    state.reachable = true;
    await restarted.tick();
    expect(adapter.getAttentionItem('stale-session-a-1')?.status).toBe('DONE');
    expect(adapter.getAttentionItem('stale-tmux-unreachable-1')?.status).toBe('OPEN');
    expect([...rec.messagesByThread]).toEqual(beforeClose);
  });

  it('keeps an indeterminate session open and closes it on confirmed death', async () => {
    const { state, start, stall } = monitor();
    await stall();
    const restarted = start();
    await restarted.tick();
    state.live = 'indeterminate';
    await restarted.tick();
    expect(adapter.getAttentionItem('stale-session-a-1')?.status).toBe('OPEN');
    state.live = 'dead';
    await restarted.tick();
    expect(adapter.getAttentionItem('stale-session-a-1')?.status).toBe('DONE');
  });

  it('records N routine self-health notices without a Telegram topic or message', async () => {
    const rec = installApiStub(adapter);

    const N = 8;
    const items = [];
    for (let i = 0; i < N; i++) {
      items.push(await adapter.createAttentionItem({
        id: `stale-sess-${i}-1`,
        healthKey: `stale-sess-${i}`,
        lane: 'agent-health',
        title: `Heads-up on the "Session ${i}" session`,
        summary: `It hasn't shown progress. Reply "check Session ${i}".`,
        category: 'degradation',
        priority: 'NORMAL',
      }));
    }

    expect(rec.forumTopicsCreated).toBe(0);
    expect(rec.messagesByThread.size).toBe(0);
    expect(items.every(a => a.topicId === undefined)).toBe(true);
    expect(items.every(a => a.coalesced === true)).toBe(true);
    // No item dropped — all recorded in the store.
    expect(adapter.getAttentionItems().filter(a => a.lane === 'agent-health').length).toBe(N);
  });

  it('HIGH priority alone does not make a self-health notice user-actionable', async () => {
    const rec = installApiStub(adapter);
    const item = await adapter.createAttentionItem({
      id: 'stale-x-1', healthKey: 'stale-x', lane: 'agent-health',
      title: 'Heads-up on the "X" session', summary: 'maybe stuck. Reply "check X".',
      category: 'degradation', priority: 'HIGH',
    });
    expect(rec.forumTopicsCreated).toBe(0);
    expect(rec.messagesByThread.size).toBe(0);
    expect(item.topicId).toBeUndefined();
    expect(item.coalesced).toBe(true);
  });

  it('suppression-dedup: same healthKey re-escalating within the window does NOT repost', async () => {
    const rec = installApiStub(adapter);
    const laneOf = async (episode: number) => adapter.createAttentionItem({
      id: `stale-dup-${episode}`, healthKey: 'stale-dup', lane: 'agent-health',
      title: 'Heads-up on the "Dup" session', summary: 'still maybe stuck. Reply "check Dup".',
      category: 'degradation', priority: 'NORMAL', needsUser: true,
    });
    await laneOf(1);
    await laneOf(2);
    await laneOf(3);
    const laneThread = Array.from(rec.messagesByThread.keys()).find(t => t !== 0)!;
    // One lane topic; the intro + exactly ONE notice line (episodes 2 & 3 suppressed).
    expect(rec.forumTopicsCreated).toBe(1);
    expect(rec.messagesByThread.get(laneThread)).toBe(2); // intro + 1 notice
    // The suppressed episodes are still in the store + audit trail.
    expect(adapter.getAttentionItems().filter(a => a.healthKey === 'stale-dup').length).toBe(3);
    const auditPath = path.join(tmpDir, 'state', 'attention-suppressed.jsonl');
    expect(fs.existsSync(auditPath)).toBe(true);
    expect(fs.readFileSync(auditPath, 'utf-8').trim().split('\n').filter(Boolean).length).toBe(2);
  });

  it('a normal (non-lane) attention item routes to the "🔔 Attention" hub, never the health lane', async () => {
    const rec = installApiStub(adapter);
    const normal = await adapter.createAttentionItem({
      id: 'user-facing-1', title: 'A real user escalation', summary: 'please look',
      category: 'general', priority: 'HIGH', sourceContext: 'agent', // agent-raised: passes the hub filter
    });
    expect(rec.forumTopicsCreated).toBe(1);
    expect(rec.topicTitles[0]).not.toContain('Agent Health');
    expect(rec.topicTitles[0]).toContain('Attention');
    expect(normal.coalesced).toBe(true);
    expect(typeof normal.topicId).toBe('number');
  });

  it("in LEGACY per-item mode a normal (non-lane) attention item still gets its own topic", async () => {
    await adapter.stop();
    adapter = new TelegramAdapter(
      { token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100, attentionRouting: { mode: 'per-item' } },
      tmpDir,
    );
    const rec = installApiStub(adapter);
    const normal = await adapter.createAttentionItem({
      id: 'user-facing-2', title: 'A real user escalation', summary: 'please look',
      category: 'general', priority: 'HIGH', sourceContext: 'user',
    });
    expect(rec.forumTopicsCreated).toBe(1);
    expect(rec.topicTitles[0]).toContain('A real user escalation');
    expect(normal.coalesced).toBeUndefined();
    expect(typeof normal.topicId).toBe('number');
  });
});
