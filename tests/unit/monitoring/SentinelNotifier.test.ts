// safe-git-allow: test file — no git calls.
// safe-fs-allow: test file — no fs mutations.

/**
 * Unit tests for SentinelNotifier — the delivery policy introduced to fix the
 * 2026-05-22 topic-spam flood. Asserts both sides of every decision boundary:
 *
 *   - record() is always log-only — never reaches Telegram.
 *   - escalate() is always logged. When telegramEscalation is OFF (default),
 *     it stays log-only ('escalation-suppressed'); the user sees nothing.
 *   - When ON, escalations within the coalesce window flush as ONE consolidated
 *     message to ONE reused system topic. Never one-message-per-session.
 *   - When a single session escalates, the message preserves its original text;
 *     when multiple coalesce, every sentinel's own text is listed unchanged,
 *     cut into several messages only when one would be too long.
 *   - Send failures land in the audit trail as 'notify-error' (not silent).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SentinelNotifier, type SentinelLogEntry } from '../../../src/monitoring/SentinelNotifier.js';

function makeLog(): { log: (e: SentinelLogEntry) => void; entries: SentinelLogEntry[] } {
  const entries: SentinelLogEntry[] = [];
  return { log: (e) => entries.push(e), entries };
}

describe('SentinelNotifier — record() is always log-only', () => {
  it('writes a structured entry to the audit log on every routine transition', () => {
    const sink = makeLog();
    const n = new SentinelNotifier({ log: sink.log });
    n.record('detected', 'silence', 'agent-1', 'idleMs=900000');
    n.record('nudged', 'silence', 'agent-1');
    n.record('recovered', 'silence', 'agent-1');
    expect(sink.entries.map(e => e.kind)).toEqual(['detected', 'nudged', 'recovered']);
    expect(sink.entries[0].sentinel).toBe('silence');
    expect(sink.entries[0].sessionName).toBe('agent-1');
    expect(sink.entries[0].detail).toBe('idleMs=900000');
  });

  it('never invokes sendConsolidated, even with escalation enabled', async () => {
    const sink = makeLog();
    const sent: string[] = [];
    const n = new SentinelNotifier(
      { log: sink.log, sendConsolidated: async (t) => { sent.push(t); return true; } },
      { telegramEscalation: true, coalesceWindowMs: 1 },
    );
    n.record('detected', 'silence', 'agent-1');
    await n.flushNow();
    expect(sent).toEqual([]);
  });
});

describe('SentinelNotifier — escalate() with telegramEscalation OFF (default)', () => {
  it('records the escalation and logs that it was suppressed, sending nothing', async () => {
    const sink = makeLog();
    const sent: string[] = [];
    const n = new SentinelNotifier({
      log: sink.log,
      sendConsolidated: async (t) => { sent.push(t); return true; },
    });
    expect(n.telegramEnabled).toBe(false);
    n.escalate('silence', 'agent-1', 'something went quiet');
    await n.flushNow();
    expect(sink.entries.map(e => e.kind)).toEqual(['escalated', 'escalation-suppressed']);
    expect(sent).toEqual([]);
  });

  it('stays log-only even when sendConsolidated is absent and the flag is on (no callback wired)', async () => {
    const sink = makeLog();
    const n = new SentinelNotifier({ log: sink.log }, { telegramEscalation: true });
    expect(n.telegramEnabled).toBe(false); // flag on, but no callback → still disabled
    n.escalate('silence', 'agent-1', 'something went quiet');
    await n.flushNow();
    expect(sink.entries.map(e => e.kind)).toEqual(['escalated', 'escalation-suppressed']);
  });
});

describe('SentinelNotifier — escalate() with telegramEscalation ON, coalescing', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a single escalation sends the original message verbatim', async () => {
    const sink = makeLog();
    const sent: string[] = [];
    const n = new SentinelNotifier(
      { log: sink.log, sendConsolidated: async (t) => { sent.push(t); return true; } },
      { telegramEscalation: true, coalesceWindowMs: 100 },
    );
    n.escalate('silence', 'agent-1', 'agent-1 was working and went quiet. Want me to dig in?');
    await vi.advanceTimersByTimeAsync(150);
    expect(sent).toEqual(['agent-1 was working and went quiet. Want me to dig in?']);
  });

  it('three escalations within the coalesce window flush as ONE consolidated message (never three messages)', async () => {
    const sink = makeLog();
    const sent: string[] = [];
    const n = new SentinelNotifier(
      { log: sink.log, sendConsolidated: async (t) => { sent.push(t); return true; } },
      { telegramEscalation: true, coalesceWindowMs: 100 },
    );
    n.escalate('silence', 'agent-1', 'agent-1 went quiet.');
    await vi.advanceTimersByTimeAsync(30);
    n.escalate('context-wedge', 'agent-2', 'agent-2 is stuck. Want me to restart it?');
    await vi.advanceTimersByTimeAsync(30);
    n.escalate('socket-disconnect', 'agent-3', 'agent-3 lost its connection.');
    await vi.advanceTimersByTimeAsync(100);
    // ONE send, listing all three.
    expect(sent.length).toBe(1);
    // Each session keeps its own cause, and the one real question stays word for word.
    expect(sent[0]).toBe('Updates on 3 background sessions:\n• agent-1 went quiet.\n• agent-2 is stuck. Want me to restart it?\n• agent-3 lost its connection.');
  });

  it('deduplicates by sessionName — a session that re-escalates within the window only contributes ONE pending entry', async () => {
    const sink = makeLog();
    const sent: string[] = [];
    const n = new SentinelNotifier(
      { log: sink.log, sendConsolidated: async (t) => { sent.push(t); return true; } },
      { telegramEscalation: true, coalesceWindowMs: 100 },
    );
    n.escalate('silence', 'agent-1', 'agent-1 went quiet; restarting it.');
    n.escalate('silence', 'agent-1', 'agent-1 is back.');
    n.escalate('silence', 'agent-2', 'agent-2 went quiet.');
    await vi.advanceTimersByTimeAsync(150);
    expect(sent.length).toBe(1);
    // Multi-session listing: each session listed exactly once (no duplicate agent-1).
    expect(sent[0]).toMatch(/2 background sessions/);
    expect((sent[0].match(/agent-1/g) || []).length).toBe(1);
    expect((sent[0].match(/agent-2/g) || []).length).toBe(1);
    expect(sent[0]).toContain('agent-1 is back.'); // the later notice of the same sentinel counts
    expect(sent[0]).not.toContain('?'); // notices that only inform ask nothing together either
  });

  it.each([['silence', 'context-wedge'], ['context-wedge', 'silence']])('two sentinels on one session (%s first) keep both notices, one line each', async (first, second) => {
    const sent: string[] = [];
    const sink = makeLog();
    const n = new SentinelNotifier({ log: sink.log, sendConsolidated: async (t) => { sent.push(t); return true; } }, { telegramEscalation: true, coalesceWindowMs: 100 });
    const text: Record<string, string> = { silence: 'agent-1 went quiet.', 'context-wedge': 'agent-1 is stuck. Want me to restart it?' };
    n.escalate(first, 'agent-1', text[first]);
    n.escalate(second, 'agent-1', text[second]);
    await vi.advanceTimersByTimeAsync(150);
    expect(sent).toEqual([`Updates on 1 background session:\n• ${text[first]}\n• ${text[second]}`]);
    expect(sink.entries.find((e) => e.kind === 'escalation-sent')?.sessionName).toBe('agent-1');
  });

  it('a batch too long for Telegram is cut between whole notices, and every part records its own outcome', async () => {
    const sent: string[] = [];
    const sink = makeLog();
    const answers = [true, { recorded: true, delivered: false, quietId: 'quiet-1' } as const, false];
    const n = new SentinelNotifier({ log: sink.log, sendConsolidated: async (t) => { sent.push(t); return answers[sent.length - 1]; } }, { telegramEscalation: true, coalesceWindowMs: 100 });
    const notices = Array.from({ length: 60 }, (_, i) => [`worker-${i + 10}`, `worker-${i + 10} ${'x'.repeat(150)}.`]);
    notices.push(['worker-99', 'worker-99 is stuck. Want me to restart it?']);
    for (const [name, text] of notices) n.escalate('context-wedge', name, text);
    await vi.advanceTimersByTimeAsync(150);
    expect(sent.length).toBe(3);
    for (const part of sent) expect(part.length).toBeLessThanOrEqual(3500);
    // Nothing is lost, doubled or cut: the lines of all parts are the notices in their order.
    expect(sent.flatMap((part) => part.split('\n').slice(1))).toEqual(notices.map(([, text]) => `• ${text}`));
    expect(sent[2].endsWith('worker-99 is stuck. Want me to restart it?')).toBe(true);
    const outcomes = sink.entries.filter((e) => e.sentinel === 'sentinel-notifier');
    expect(outcomes.map((e) => e.kind)).toEqual(['escalation-sent', 'quiet-recorded', 'notify-error']);
    expect(outcomes.flatMap((e) => e.sessionName.split(','))).toEqual(notices.map(([name]) => name));
  });

  it('records escalation-sent on success and notify-error on failure', async () => {
    const sink = makeLog();
    let returnValue = true;
    const n = new SentinelNotifier(
      { log: sink.log, sendConsolidated: async () => returnValue },
      { telegramEscalation: true, coalesceWindowMs: 50 },
    );
    n.escalate('silence', 'agent-1', 'one');
    await vi.advanceTimersByTimeAsync(80);
    expect(sink.entries.some(e => e.kind === 'escalation-sent')).toBe(true);

    sink.entries.length = 0;
    returnValue = false;
    n.escalate('silence', 'agent-2', 'two');
    await vi.advanceTimersByTimeAsync(80);
    expect(sink.entries.some(e => e.kind === 'notify-error')).toBe(true);
  });

  it('flushNow forces an immediate flush without waiting for the debounce', async () => {
    const sink = makeLog();
    const sent: string[] = [];
    const n = new SentinelNotifier(
      { log: sink.log, sendConsolidated: async (t) => { sent.push(t); return true; } },
      { telegramEscalation: true, coalesceWindowMs: 60_000 },
    );
    n.escalate('silence', 'agent-1', 'go');
    await n.flushNow();
    expect(sent.length).toBe(1);
  });

  it('stop() cancels any pending flush — nothing leaks after shutdown', async () => {
    const sink = makeLog();
    const sent: string[] = [];
    const n = new SentinelNotifier(
      { log: sink.log, sendConsolidated: async (t) => { sent.push(t); return true; } },
      { telegramEscalation: true, coalesceWindowMs: 100 },
    );
    n.escalate('silence', 'agent-1', 'go');
    n.stop();
    await vi.advanceTimersByTimeAsync(200);
    expect(sent.length).toBe(0);
  });
});

describe('SentinelNotifier — robustness', () => {
  it('a throwing log sink never crashes the monitoring path', () => {
    const n = new SentinelNotifier({ log: () => { throw new Error('disk full'); } });
    expect(() => n.record('detected', 'silence', 'agent-1')).not.toThrow();
    expect(() => n.escalate('silence', 'agent-1', 'x')).not.toThrow();
  });
});
