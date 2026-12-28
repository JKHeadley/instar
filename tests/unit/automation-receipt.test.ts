import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { automationReplyOutcome } from '../../src/messaging/telegram-origin/OriginAutomationReply.js';

const quiet = () => Response.json({ delivered: false, recorded: true, quietId: 'garden' });

it('distinguishes an owner setting from a budget hold for a stopped run', async () => {
  expect(typeof automationReplyOutcome).toBe('function');
  for (const owner of [true, false]) {
    expect(await automationReplyOutcome(quiet(), 'autonomous-heartbeat', () => owner))
      .toEqual({ outcome: 'recorded', reason: owner ? 'owner' : 'budget' });
  }
  expect(await automationReplyOutcome(quiet(), 'conversation-funnel')).toEqual({ outcome: 'recorded', reason: 'other' });
});

it('requires a positive message number for proof and preserves ambiguous success separately', async () => {
  expect(typeof automationReplyOutcome).toBe('function');
  for (const messageId of [undefined, 0, -1, 0.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
    expect(await automationReplyOutcome(Response.json({ messageId }), 'test')).toEqual({ outcome: 'accepted' });
  }
  expect(await automationReplyOutcome(new Response(''), 'test')).toEqual({ outcome: 'accepted' });
  expect(await automationReplyOutcome(Response.json({ messageId: 12 }), 'test')).toEqual({ outcome: 'delivered' });
  expect(await automationReplyOutcome(new Response('', { status: 503 }), 'test')).toEqual({ outcome: 'failed' });
});

it('classifies receipts at each of the eight server senders', () => {
  const source = readFileSync(new URL('../../src/commands/server.ts', import.meta.url), 'utf8');
  for (const sender of ['conversation-funnel', 'rate-limit-sentinel', 'silence-sentinel', 'autonomous-heartbeat',
    'presence-proxy', 'promise-beacon', 'usage-wall-rescue', 'chief-of-staff']) {
    const line = source.split('\n').find(s => s.includes('automationReplyOutcome(') && s.includes("'" + sender + "'")
      && (sender !== 'promise-beacon' || !s.includes('conversation-funnel')));
    expect(line, sender).toBeDefined();
  }
});
