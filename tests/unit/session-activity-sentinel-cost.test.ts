/**
 * Regression tests for the session-activity summariser cost burn (CMT-2677).
 *
 * Studio, 2026-12-03: 12.7k digest calls in 24 h against 2.6k digest files,
 * 187 digests sharing a start with another digest of the same session, 189
 * zero-length windows. Causes pinned here:
 *   1. overlapping periodic scans (a scan outlived the 30-min timer) read the
 *      same stale state and re-digested the same windows;
 *   2. the "new activity?" check compared two fields always written equal;
 *   3. the pane snapshot was a timeline event and landed alone in a
 *      start == end window;
 *   4. a repeat window cost a model call before saveDigest de-duplicated it;
 *   5. a new session in a long topic re-digested the topic's older history.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { Session, IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';
import { SessionActivitySentinel, hashPaneOutput, MAX_FAILED_SCANS, FIRST_DIGEST_LEAD_IN_MS } from '../../src/monitoring/SessionActivitySentinel.js';
import { ActivityPartitioner, type TelegramLogEntry } from '../../src/memory/ActivityPartitioner.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PANE = Array.from({ length: 30 }, (_, i) => `line ${i}: building the parser module and running its tests`).join('\n');
const PANE_2 = PANE + '\nnew work: committed the parser fix and opened a pull request for review';

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: 'sess-cost', name: 'cost-test', status: 'running', tmuxSession: 'cost-tmux',
    startedAt: new Date(Date.now() - 2 * 3600_000).toISOString(), prompt: 'work', ...overrides,
  } as Session;
}

function llm(delayMs = 0, response?: string): IntelligenceProvider & { calls: number } {
  const p = {
    calls: 0,
    evaluate: async (_prompt: string, _o?: IntelligenceOptions) => {
      p.calls++;
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      return response ?? JSON.stringify({ summary: 's', actions: [], learnings: [], significance: 5, themes: [] });
    },
  };
  return p;
}

function msg(id: number, timestamp: string, fromUser = true): TelegramLogEntry {
  return { messageId: id, topicId: 7, text: `message ${id}`, fromUser, timestamp, sessionName: null };
}

describe('SessionActivitySentinel cost regressions (CMT-2677)', () => {
  let dir: string;
  let stateDir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sas-cost-'));
    stateDir = path.join(dir, 'state');
    fs.mkdirSync(stateDir, { recursive: true });
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/session-activity-sentinel-cost.test.ts' });
  });

  it('a scan started while another runs shares it instead of digesting again', async () => {
    const intelligence = llm(30);
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => PANE,
    });
    const [a, b] = await Promise.all([s.scan(), s.scan()]);
    expect(a).toBe(b);
    expect(intelligence.calls).toBe(1);
    const files = fs.readdirSync(path.join(stateDir, 'episodes', 'activities', 'sess-cost'));
    expect(files).toHaveLength(1);
  });

  it('an unchanged pane with no new messages costs no model call; a changed pane is digested', async () => {
    const intelligence = llm();
    let pane = PANE;
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => pane,
    });
    await s.scan();
    expect(intelligence.calls).toBe(1);

    const quiet = await s.scan();
    expect(quiet.sessionsSkipped).toBe(1);
    expect(intelligence.calls).toBe(1);

    pane = PANE_2;
    const busy = await s.scan();
    expect(busy.digestsCreated).toBe(1);
    expect(intelligence.calls).toBe(2);
  });

  it('a ticking timer on an otherwise idle pane is not new activity', () => {
    expect(hashPaneOutput('Working… (3m 12s · esc to interrupt)')).toBe(hashPaneOutput('Working… (4m 40s · esc to interrupt)'));
    expect(hashPaneOutput('idle prompt')).not.toBe(hashPaneOutput('idle prompt\nran the tests'));
  });

  it('a new Telegram message wakes an unchanged pane', async () => {
    const intelligence = llm();
    const messages: TelegramLogEntry[] = [];
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => PANE,
      getTopicForSession: () => 7,
      getTelegramMessages: (_t, since) => messages.filter((m) => !since || m.timestamp > since),
    });
    await s.scan();
    expect(intelligence.calls).toBe(1);
    const t = Date.now() + 1000;
    for (let i = 0; i < 6; i++) messages.push(msg(i, new Date(t + i * 1000).toISOString()));
    await s.scan();
    expect(intelligence.calls).toBe(2);
  });

  it('progress is saved per session and never moves backwards', async () => {
    const intelligence = llm();
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => PANE,
    });
    await s.scan();
    const mem = s.getEpisodicMemory();
    const first = mem.getSentinelState().sessions['sess-cost'];
    expect(first.lastOutputHash).toBe(hashPaneOutput(PANE));

    // A stale writer (the old overlapping-scan failure) cannot regress it.
    const future = new Date(Date.now() + 3600_000).toISOString();
    const st = mem.getSentinelState();
    st.sessions['sess-cost'].lastDigestedAt = future;
    mem.saveSentinelState(st);
    await s.synthesizeSession(session({ id: 'sess-cost' }));
    expect(mem.getSentinelState().sessions['sess-cost'].lastDigestedAt).toBe(future);
  });

  it('a window whose reply does not parse is retried a bounded number of scans, then queued, not lost', async () => {
    const intelligence = llm(0, 'not json at all');
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => PANE,
    });
    await s.scan();
    expect(intelligence.calls).toBe(1);
    // Not marked done: the next scan tries again.
    await s.scan();
    expect(intelligence.calls).toBe(2);
    for (let i = 0; i < 8; i++) await s.scan();
    // 3 tries, then the pending queue (whose own retries back off) — bounded, not one per scan.
    expect(intelligence.calls).toBeLessThanOrEqual(MAX_FAILED_SCANS + 1);
    expect(s.getEpisodicMemory().getPending('sess-cost').length).toBe(1);
  });

  it('at session end a failed last window goes to the pending queue at once', async () => {
    const intelligence = llm(0, 'not json at all');
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [], captureSessionOutput: () => PANE,
    });
    await s.synthesizeSession(session());
    expect(intelligence.calls).toBe(1);
    expect(s.getEpisodicMemory().getPending('sess-cost').length).toBe(1);
  });

  it('a junk reply on an already-digested session keeps the pane un-fingerprinted so it is retried', async () => {
    let reply = JSON.stringify({ summary: 's', actions: [], learnings: [], significance: 5, themes: [] });
    const intelligence = { calls: 0, evaluate: async () => { intelligence.calls++; return reply; } };
    let pane = PANE;
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => pane,
    });
    await s.scan();
    pane = PANE_2;
    reply = 'garbage';
    await s.scan();
    const st = s.getEpisodicMemory().getSentinelState().sessions['sess-cost'];
    expect(st.lastOutputHash).toBe(hashPaneOutput(PANE));
    expect(st.failedScans).toBe(1);
    reply = JSON.stringify({ summary: 'ok', actions: [], learnings: [], significance: 5, themes: [] });
    const r = await s.scan();
    expect(r.digestsCreated).toBe(1);
    expect(s.getEpisodicMemory().getSentinelState().sessions['sess-cost'].failedScans).toBeUndefined();
  });

  it('a message logged after a scan but stamped before it is still digested', async () => {
    const intelligence = llm();
    const messages: TelegramLogEntry[] = [];
    const base = Date.now() - 60 * 60_000;
    for (let i = 0; i < 5; i++) messages.push(msg(i, new Date(base + i * 60_000).toISOString()));
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => PANE,
      getTopicForSession: () => 7,
      getTelegramMessages: (_t, since) => messages.filter((m) => !since || m.timestamp > since),
    });
    await s.scan();
    const st = s.getEpisodicMemory().getSentinelState().sessions['sess-cost'];
    // The cursor is the newest digested message, not the capture time.
    expect(st.lastMessageAt).toBe(messages[4].timestamp);
    // Late-logged: stamped before the scan's capture time, written to the log after it.
    for (let i = 5; i < 11; i++) messages.push(msg(i, new Date(base + 30 * 60_000 + i * 1000).toISOString()));
    await s.scan();
    expect(intelligence.calls).toBe(2);
  });

  it('after a pane-only first digest, a first message stamped earlier but logged later is still digested', async () => {
    const intelligence = llm();
    const started = new Date(Date.now() - 60 * 60_000).toISOString();
    const messages: TelegramLogEntry[] = [];
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session({ startedAt: started })], captureSessionOutput: () => PANE,
      getTopicForSession: () => 7,
      getTelegramMessages: (_t, since) => messages.filter((m) => !since || m.timestamp > since),
    });
    const prompts: string[] = [];
    const orig = intelligence.evaluate;
    intelligence.evaluate = async (p: string, o?: IntelligenceOptions) => { prompts.push(p); return orig(p, o); };
    await s.scan(); // pane only: no message yet
    expect(intelligence.calls).toBe(1);
    const st = s.getEpisodicMemory().getSentinelState().sessions['sess-cost'];
    expect(st.lastMessageAt).toBeDefined();
    expect(st.lastMessageAt! < started).toBe(true);
    // The first message: stamped 10 minutes into the session (before the first capture), logged now.
    messages.push(msg(1, new Date(Date.parse(started) + 10 * 60_000).toISOString()));
    await s.scan();
    expect(intelligence.calls).toBe(2);
    expect(prompts[1]).toContain('message 1');
  });

  it('when a later window fails, its first message is read again on the retry', async () => {
    let call = 0;
    const prompts: string[] = [];
    const intelligence = {
      calls: 0,
      evaluate: async (p: string) => {
        prompts.push(p);
        intelligence.calls++;
        call++;
        return call === 2 ? 'not json at all' : JSON.stringify({ summary: 's', actions: [], learnings: [], significance: 5, themes: [] });
      },
    } as unknown as IntelligenceProvider & { calls: number };
    const started = Date.now() - 3 * 3600_000;
    const at = (min: number) => new Date(started + min * 60_000).toISOString();
    // Two groups 48 minutes apart: the pause makes two windows, the first ending at message 10's stamp.
    const messages = [msg(1, at(10)), msg(2, at(11)), msg(3, at(12)), msg(10, at(60)), msg(11, at(61)), msg(12, at(62))];
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session({ startedAt: new Date(started).toISOString() })], captureSessionOutput: () => PANE,
      getTopicForSession: () => 7,
      getTelegramMessages: (_t, since) => messages.filter((m) => !since || m.timestamp > since),
    });
    await s.scan(); // window 1 ok, window 2 junk: the pass stops after window 1
    expect(intelligence.calls).toBe(2);
    expect(s.getEpisodicMemory().getSentinelState().sessions['sess-cost'].lastMessageAt).toBe(at(12));
    await s.scan(); // retry
    expect(intelligence.calls).toBe(3);
    expect(prompts[2]).toContain('message 10');
  });

  it('state written before the message cursor existed keeps reading from lastDigestedAt', async () => {
    const intelligence = llm();
    const started = new Date(Date.now() - 60 * 60_000).toISOString();
    const digestedAt = new Date(Date.now() - 5 * 60_000).toISOString();
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session({ startedAt: started })], captureSessionOutput: () => PANE,
      getTopicForSession: () => 7,
      getTelegramMessages: (_t, since) => [msg(1, new Date(Date.parse(started) + 10 * 60_000).toISOString())].filter((m) => !since || m.timestamp > since),
    });
    const mem = s.getEpisodicMemory();
    const state = mem.getSentinelState();
    state.sessions['sess-cost'] = { lastDigestedAt: digestedAt, lastActivityAt: digestedAt, digestCount: 3, lastOutputHash: hashPaneOutput(PANE) } as never;
    mem.saveSentinelState(state);
    await s.scan();
    expect(intelligence.calls).toBe(0);
  });

  it('the message that started a session is part of its first digest', async () => {
    const intelligence = llm();
    const started = new Date(Date.now() - 30 * 60_000).toISOString();
    const trigger = msg(1, new Date(Date.parse(started) - 20_000).toISOString());
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session({ startedAt: started })], captureSessionOutput: () => PANE,
      getTopicForSession: () => 7,
      getTelegramMessages: () => [msg(0, new Date(Date.parse(started) - 3 * 3600_000).toISOString()), trigger],
    });
    const prompts: string[] = [];
    const orig = intelligence.evaluate;
    intelligence.evaluate = async (p: string, o?: IntelligenceOptions) => { prompts.push(p); return orig(p, o); };
    await s.scan();
    expect(prompts.join('\n')).toContain('message 1');
    expect(prompts.join('\n')).not.toContain('message 0');
  });

  it('a window already digested is not sent to the model again', async () => {
    const intelligence = llm();
    const s = new SessionActivitySentinel({
      stateDir, intelligence, getActiveSessions: () => [session()], captureSessionOutput: () => PANE,
    });
    const sess = session();
    const now = new Date().toISOString();
    s.getEpisodicMemory().saveDigest({
      sessionId: sess.id, sessionName: sess.name, startedAt: new Date(Date.parse(sess.startedAt) - FIRST_DIGEST_LEAD_IN_MS).toISOString(), endedAt: now,
      summary: 'x', actions: [], entities: [], learnings: [], significance: 5, themes: [], boundarySignal: 'session_end',
    });
    // Freeze "now" so the partitioner produces exactly the stored window.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    try {
      await s.digestActivity(sess);
    } finally {
      vi.useRealTimers();
    }
    expect(intelligence.calls).toBe(0);
  });
});

describe('ActivityPartitioner windows (CMT-2677)', () => {
  const p = new ActivityPartitioner();
  const at = (min: number) => new Date(Date.parse('2026-12-02T10:00:00Z') + min * 60_000).toISOString();

  it('never yields a zero-length window for a pane snapshot', () => {
    const messages = Array.from({ length: 12 }, (_, i) => msg(i, at(i * 10)));
    const units = p.partition({ sessionOutput: PANE, telegramMessages: messages, lastDigestedAt: at(-1), now: at(200) });
    expect(units.length).toBeGreaterThan(0);
    for (const u of units) expect(u.startedAt < u.endedAt).toBe(true);
    expect(units[units.length - 1].sessionContent).toContain('parser');
    expect(units[units.length - 1].endedAt).toBe(at(200));
  });

  it('with no messages the window runs from the last digest to the capture', () => {
    const units = p.partition({ sessionOutput: PANE, lastDigestedAt: at(0), now: at(30) });
    expect(units).toHaveLength(1);
    expect(units[0].startedAt).toBe(at(0));
    expect(units[0].endedAt).toBe(at(30));
  });

  it('a first digest ignores messages from before the session started', () => {
    const messages = [msg(1, at(-300)), msg(2, at(-200)), ...Array.from({ length: 5 }, (_, i) => msg(10 + i, at(i)))];
    const units = p.partition({ sessionOutput: PANE, telegramMessages: messages, windowStart: at(0), now: at(20) });
    const all = units.map((u) => u.telegramContent ?? '').join('\n');
    expect(all).not.toContain('message 1\n');
    expect(all).not.toContain('message 2');
    expect(all).toContain('message 10');
    expect(units[0].startedAt >= at(0)).toBe(true);
  });
});
