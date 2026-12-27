/**
 * A notice about interrupted work must not be dropped for want of a Telegram
 * topic.
 *
 * The main conversation is a Telegram topic. On an agent that talks on Slack it is
 * always null, so the notices whose entire job is to say "your work was
 * interrupted" were recorded as
 * `no-topic` and discarded. The indra agent's own records show that outcome
 * repeating with the detail "lifeline topic not configured": the layer existed,
 * ran, and spoke into a channel that did not exist.
 *
 * These tests pin both branches: the gateway that knows the agent's real
 * platforms is used, and the total absence of any destination is reported rather than swallowed.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ReapNotifier } from '../../src/monitoring/ReapNotifier.js';
import type { Session } from '../../src/core/types.js';

function sess(name: string): Pick<Session, 'name' | 'tmuxSession' | 'slackChannelId'> {
  return { name, tmuxSession: name, slackChannelId: 'C-1' };
}

function makeNotifier(opts: { main: number | null; fallbackDelivers?: boolean | 'throws' }) {
  const sends: Array<{ topicId: number; text: string }> = [];
  const fallbacks: string[] = [];
  const records: Array<{ topicId: number | null; outcome: string; detail?: string }> = [];
  const gaps: string[] = [];
  const n = new ReapNotifier(
    {
      // A Slack conversation: no topic resolves — exactly the class that was being dropped.
      resolveTopic: () => null,
      mainConversation: () => opts.main,
      send: (topicId, text) => { sends.push({ topicId, text }); },
      recordNotify: (e) => { records.push({ topicId: e.topicId, outcome: e.outcome, detail: e.detail }); },
      ...(opts.fallbackDelivers === undefined ? {} : {
        fallbackNotify: (text: string) => {
          if (opts.fallbackDelivers === 'throws') throw new Error('gateway exploded');
          fallbacks.push(text);
          return opts.fallbackDelivers === true;
        },
      }),
      raiseNoDestination: (detail: string) => { gaps.push(detail); },
    },
    { drainEnabled: false },
  );
  return { n, sends, fallbacks, records, gaps };
}

describe('reap notices reach a destination on any platform', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('tells work in a Slack conversation through the gateway, also when a main conversation exists', async () => {
    const { n, sends, fallbacks, gaps } = makeNotifier({ main: 999, fallbackDelivers: true });
    n.onReaped({ session: sess('s1'), reason: 'resource-pressure', disposition: 'terminal', origin: 'autonomous', midWork: true });
    await n.flush();
    expect(sends).toEqual([]);
    expect(fallbacks).toEqual([expect.stringContaining('in a Slack conversation')]);
    expect(gaps).toHaveLength(0);
  });

  it('with no main conversation, falls back to the gateway and records it as SENT', async () => {
    const { n, fallbacks, records, gaps } = makeNotifier({ main: null, fallbackDelivers: true });
    n.onReaped({ session: sess('s1'), reason: 'resource-pressure', disposition: 'terminal', origin: 'autonomous', midWork: true });
    await n.flush();
    expect(fallbacks).toHaveLength(1);
    const rec = records.find(r => r.topicId === null);
    expect(rec?.outcome).toBe('sent');
    expect(rec?.detail).toContain('notification gateway');
    expect(gaps).toHaveLength(0);
  });

  it('with no destination at all, records no-topic AND reports the gap once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { n, records, gaps } = makeNotifier({ main: null, fallbackDelivers: false });
    n.onReaped({ session: sess('s1'), reason: 'resource-pressure', disposition: 'terminal', origin: 'autonomous', midWork: true });
    await n.flush();
    const rec = records.find(r => r.topicId === null);
    expect(rec?.outcome).toBe('no-topic');
    expect(rec?.detail).toContain('no fallback destination');
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toContain('nowhere to go');
    // Loud in the log too: on an agent with no Telegram adapter the attention
    // item cannot be raised either, so the log is the last trace.
    expect(warn).toHaveBeenCalled();
  });

  it('a throwing gateway still records the notice and reports the gap', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { n, records, gaps } = makeNotifier({ main: null, fallbackDelivers: 'throws' });
    n.onReaped({ session: sess('s1'), reason: 'resource-pressure', disposition: 'terminal', origin: 'autonomous', midWork: true });
    await expect(n.flush()).resolves.not.toThrow();
    expect(records.find(r => r.topicId === null)?.outcome).toBe('no-topic');
    expect(gaps).toHaveLength(1);
  });

  it('an install with no fallback wired behaves exactly as before', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { n, records } = makeNotifier({ main: null });
    n.onReaped({ session: sess('s1'), reason: 'resource-pressure', disposition: 'terminal', origin: 'autonomous', midWork: true });
    await n.flush();
    expect(records.find(r => r.topicId === null)?.outcome).toBe('no-topic');
  });
});
