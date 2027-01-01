/**
 * Tier-1 tests for formatForwardedTopicContext (bug #2): a session moved to a standby
 * has no local history, so the router relays the prior conversation; this formats it.
 */
import { describe, it, expect } from 'vitest';
import { formatForwardedTopicContext } from '../../src/core/ForwardedTopicContext.js';
import { formatLocalTimestamp } from '../../src/utils/localTime.js';

describe('formatForwardedTopicContext (moved-session context relay — bug #2)', () => {
  it('returns empty string for null / empty history (nothing to inject)', () => {
    expect(formatForwardedTopicContext(undefined)).toBe('');
    expect(formatForwardedTopicContext(null)).toBe('');
    expect(formatForwardedTopicContext([])).toBe('');
  });

  it('formats a multi-message thread with sender attribution + the continue-not-restart guard', () => {
    const out = formatForwardedTopicContext([
      { fromUser: true, text: 'what is the deploy status?', senderName: 'Justin', timestamp: '2026-05-31T12:00:05Z' },
      { fromUser: false, text: 'Shipped v1.3.165.', timestamp: '2026-05-31T12:00:30Z' },
    ], 'deploys');
    expect(out).toContain('Thread History (last 2 messages, relayed from the previous machine)');
    expect(out).toContain('continue THIS conversation, not start something new');
    expect(out).toContain('history excerpt');
    expect(out).toContain('Topic: deploys');
    // Local-tz rendering (2026-06-05 time-incoherency fix): timestamps are
    // rendered in the HOST's local timezone with an explicit tz label.
    expect(out).toContain(`[${formatLocalTimestamp('2026-05-31T12:00:05Z')}] Justin: what is the deploy status?`);
    expect(out).toContain(`[${formatLocalTimestamp('2026-05-31T12:00:30Z')}] Agent: Shipped v1.3.165.`);
    expect(out.trimEnd().endsWith('--- End Thread History ---')).toBe(true);
  });

  it('falls back sender names + timestamps gracefully', () => {
    const out = formatForwardedTopicContext([
      { fromUser: true, text: 'hi' }, // no senderName, no timestamp
      { fromUser: false, text: 'hello' },
    ]);
    expect(out).toContain('[??:??] User: hi');
    expect(out).toContain('[??:??] Agent: hello');
  });

  it('caps a very long message at 2000 chars (no unbounded prompt bloat)', () => {
    const long = 'x'.repeat(5000);
    const out = formatForwardedTopicContext([{ fromUser: true, text: long, timestamp: 0 }]);
    const line = out.split('\n').find((l) => l.includes('User:'))!;
    expect(line.length).toBeLessThan(2100); // capped well under the raw 5000
  });
});

describe('cross-machine reply evidence', () => {
  it('finds the previous owner reply after a specific inbound', async () => {
    const { replyEvidenceForInbound } = await import('../../src/core/ForwardedTopicContext.js');
    const messages = [
      { messageId: 136473, fromUser: true, timestamp: '2026-11-03T05:19:55Z', text: 'Please look into this' },
      { messageId: 136475, fromUser: false, timestamp: '2026-11-03T05:20:18Z', text: 'Got it' },
    ];
    const received = '2026-11-03T05:19:57Z';
    expect(replyEvidenceForInbound(messages, received, true)).toBe('answered');
    expect(replyEvidenceForInbound(messages.slice(0, 1), '2026-11-03T05:19:00Z', false)).toBe('unknown'); // the read starts after it
    expect(replyEvidenceForInbound(messages.slice(0, 1), received, true)).toBe('unknown');
    expect(replyEvidenceForInbound(messages.slice(0, 1), received, false)).toBe('unanswered');
    expect(replyEvidenceForInbound([messages[0]!, { ...messages[1]!, provenance: 'automation' }], received, false)).toBe('unanswered');
  });
});

it('permits a genuinely unanswered local topic after a complete self-only placement read', async () => {
  const { crossMachineReplyEvidence } = await import('../../src/core/ForwardedTopicContext.js');
  const messages = [{ messageId: 100, fromUser: true, timestamp: '2026-11-04T18:00:00Z' }];
  expect(crossMachineReplyEvidence(messages, '2026-11-04T18:00:01Z', [], [], [], true)).toBe('unanswered');
  expect(crossMachineReplyEvidence(messages, '2026-11-04T18:00:01Z', [], [], [], false)).toBe('unknown');
});

describe('a message whose conversation went to another machine', () => {
  const since = '2026-12-25T10:00:00Z';
  const row = (minute: number, owner: string, status?: string) => ({ ts: `2026-12-25T10:${String(minute).padStart(2, '0')}:00Z`, data: { owner, ...(status ? { status } : {}) } });

  it('sees a change of owner after the message, also there and back, in any order of the rows', async () => {
    const { ownerChangedSince } = await import('../../src/core/ForwardedTopicContext.js');
    const start = { ts: '2026-12-25T09:00:00Z', data: { owner: 'a' } };
    expect(ownerChangedSince([row(5, 'b'), start], since)).toBe(true);
    expect(ownerChangedSince([start, row(5, 'b')], since)).toBe(true);
    expect(ownerChangedSince([row(9, 'a'), row(5, 'b'), start], since)).toBe(true);
  });

  it('sees none when the owner is the same, the move came before the message, or it is only announced', async () => {
    const { ownerChangedSince } = await import('../../src/core/ForwardedTopicContext.js');
    const start = { ts: '2026-12-25T09:00:00Z', data: { owner: 'a' } };
    expect(ownerChangedSince([], since)).toBe(false);
    expect(ownerChangedSince([row(1, 'a')], since)).toBe(false); // the message itself opened the conversation
    expect(ownerChangedSince([row(5, 'a'), start], since)).toBe(false);
    expect(ownerChangedSince([start, { ts: '2026-12-25T09:30:00Z', data: { owner: 'b' } }], since)).toBe(false);
    expect(ownerChangedSince([row(5, 'b', 'transferring'), start], since)).toBe(false);
  });

  it('a dead earlier owner no longer holds it, but a seen answer and an incomplete read still do', async () => {
    const { crossMachineReplyEvidence } = await import('../../src/core/ForwardedTopicContext.js');
    const asked = [{ messageId: 1, fromUser: true, timestamp: since }];
    const answered = [...asked, { messageId: 2, fromUser: false, timestamp: '2026-12-25T10:01:00Z' }];
    const received = '2026-12-25T10:00:01Z';
    expect(crossMachineReplyEvidence(asked, received, ['dead'], [], ['dead'], true)).toBe('unknown');
    expect(crossMachineReplyEvidence(asked, received, ['dead'], [], ['dead'], true, true)).toBe('unanswered');
    expect(crossMachineReplyEvidence(answered, received, ['dead'], [], ['dead'], true, true)).toBe('answered');
    expect(crossMachineReplyEvidence(asked, received, ['dead'], [], ['dead'], false, true)).toBe('unknown');
  });
});

describe('did a session on the owner answer the last message, when the person writes in the app as well', () => {
  const APP = 4_600_000_000_000_000; // the app gives far higher numbers than Telegram
  const at = (minute: number) => `2026-12-25T10:${String(minute).padStart(2, '0')}:00Z`;
  const asked = (messageId: number, minute: number) => ({ messageId, fromUser: true, text: 'Is the gate shut?', timestamp: at(minute) });
  const answer = (messageId: number, minute: number) => ({ messageId, fromUser: false, provenance: 'agent' as const, text: 'Yes, it is shut.', timestamp: at(minute), origin: { recorded: true, kind: 'session', machine: { value: 'shed', status: 'observed' } } });
  const answered = async (...rows: Array<ReturnType<typeof asked> | ReturnType<typeof answer>>) => (await import('../../src/core/ForwardedTopicContext.js')).ownerAnsweredLastMessage(rows, { machineId: 'm_shed', name: 'shed' }, () => false);

  it('sees the answer to a message from the app', async () => {
    expect(await answered(asked(APP, 1), answer(41, 2))).toBe(true);
    expect(await answered(asked(APP, 1), asked(41, 2), answer(42, 3))).toBe(true);
  });

  it('takes no earlier answer for one, whichever way the last message came', async () => {
    expect(await answered(asked(40, 1), answer(41, 2), asked(APP, 3))).toBe(false);
    expect(await answered(asked(APP, 1), answer(41, 2), asked(42, 3))).toBe(false);
    expect(await answered(answer(41, 2), asked(APP, 2))).toBe(false); // the same second: not known, so no answer
  });
});
