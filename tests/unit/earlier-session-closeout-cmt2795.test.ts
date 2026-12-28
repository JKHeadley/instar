/**
 * CMT-2795: a queued message closed (never typed) because it was queued for an
 * earlier session is reported to its sender: an agent message whose envelope was
 * queued for that session is marked failed with the reason; anything else is
 * owed a conversation notice. Only confirmed closes count, and nothing retypes.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  agentMessageIdIn, attributeEarlierSessionCloseout, queuedForSession, earlierSessionCloseoutNotice, recordCloseoutNoticesSent,
  recordEarlierSessionCloseout, replayEarlierSessionCloseouts, scanCloseLog,
} from '../../src/messaging/earlierSessionCloseout.js';
import { VALID_TRANSITIONS, type MessageEnvelope, type DeliveryPhase } from '../../src/messaging/types.js';

const ID = '0f6c2a9e-1b2c-4d3e-8f90-123456789abc';
function env(phase: DeliveryPhase, queuedFor = 'codex-x'): MessageEnvelope {
  const at = new Date().toISOString();
  return {
    schemaVersion: 1,
    message: { id: ID, from: { agent: 'a', session: 's', machine: 'm' }, to: { agent: 'a', session: 't', machine: 'm' },
      type: 'info', priority: 'low', subject: 'x', body: 'y', createdAt: at, ttlMinutes: 60 },
    transport: { relayChain: [], originServer: 'http://localhost', nonce: `n:${at}`, timestamp: at },
    delivery: { phase, transitions: [{ from: 'received', to: phase, at, reason: `queued for session ${queuedFor}: accepted by its delivery queue, not typed yet` }], attempts: 1 },
  } as MessageEnvelope;
}
function store(initial: MessageEnvelope | null) {
  let saved: MessageEnvelope | null = initial;
  return { get: async () => saved, updateEnvelope: async (e: MessageEnvelope) => { saved = e; }, read: () => saved };
}
const close = (over: Partial<{ conversationId: string; deliveryId: string; incarnation: string; messageId: string | null }> = {}) =>
  ({ conversationId: 'c', deliveryId: 'd', incarnation: 'codex-x', messageId: ID, ...over });

describe('agentMessageIdIn', () => {
  it('finds the id line MessageFormatter writes', () => {
    expect(agentMessageIdIn(`[AGENT MESSAGE]\nsubject\nMessage ID: ${ID}\nReply: ...`)).toBe(ID);
  });
  it('returns null for text without one', () => {
    expect(agentMessageIdIn('Are you there?')).toBeNull();
    expect(agentMessageIdIn(null)).toBeNull();
    expect(agentMessageIdIn(`quoted Message ID: ${ID} inside a sentence`)).toBeNull();
  });
});

describe('attributeEarlierSessionCloseout', () => {
  it('marks the message queued for that session failed with a plain reason, once', async () => {
    const s = store(env('delivered'));
    expect(await attributeEarlierSessionCloseout(s, close())).toBe('recorded');
    const out = s.read()!;
    expect(out.delivery.phase).toBe('failed');
    expect(out.delivery.failureReason).toMatch(/^closed, never typed: it was queued for an earlier session of codex-x/);
    expect(out.delivery.transitions.at(-1)).toMatchObject({ from: 'delivered', to: 'failed' });
    expect(VALID_TRANSITIONS.some(([f, t]) => f === 'delivered' && t === 'failed')).toBe(true);
    expect(await attributeEarlierSessionCloseout(s, close())).toBe('already');
    expect(await recordEarlierSessionCloseout(s, close())).toBe(false);
  });

  it('tells the sender of a letter it closes, once, and nobody about a letter that is not ours', async () => {
    const told: string[] = [];
    const tellSender = (e: MessageEnvelope, reason: string) => { told.push(`${e.message.from.session}: ${reason}`); };
    const s = { ...store(env('delivered')), tellSender };
    await attributeEarlierSessionCloseout(s, close());
    expect(s.read()!.delivery.noticePending).toBe(true); // kept for a server that stops before it could tell
    await attributeEarlierSessionCloseout(s, close());
    await attributeEarlierSessionCloseout({ ...store(env('read')), tellSender }, close());
    expect(told).toEqual(['s: closed, never typed: it was queued for an earlier session of codex-x, which has been replaced; resend it if it is still needed']);
  });
  it('refuses an id that is not the message queued for that session (quoted id, typed, read, other session)', async () => {
    expect(await attributeEarlierSessionCloseout(store(env('delivered', 'another-session')), close())).toBe('not-ours');
    for (const phase of ['read', 'queued'] as DeliveryPhase[]) {
      const s = store(env(phase));
      expect(await attributeEarlierSessionCloseout(s, close())).toBe('not-ours');
      expect(s.read()!.delivery.phase).toBe(phase);
    }
    expect(await attributeEarlierSessionCloseout(store(null), close())).toBe('not-ours');
    expect(await attributeEarlierSessionCloseout(store(env('delivered')), close({ messageId: null }))).toBe('not-ours');
  });
});

function logDir(lines: object[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'closeout-replay-'));
  fs.mkdirSync(path.join(dir, 'logs'));
  fs.writeFileSync(path.join(dir, 'logs', 'stale-prepared-closeout.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\nnot json\n');
  return dir;
}
const rm = (dir: string) => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/earlier-session-closeout-cmt2795.test.ts' });
const states = (m: Record<string, string>) => (_c: string, d: string) => m[d] ?? null;
const intent = (deliveryId: string, conversationId = 'c', messageId: string | null = null) =>
  ({ source: 'prepared-drain', phase: 'intent', conversationId, deliveryId, incarnation: 'codex-x', messageId });
const closedLine = (deliveryId: string, conversationId = 'c') => ({ source: 'prepared-drain', phase: 'closed', conversationId, deliveryId });

describe('scanCloseLog', () => {
  it('confirms only intent + closed + a dispatch-failed row; an intent alone on a failed row is unattributed', () => {
    const dir = logDir([
      intent('a'), closedLine('a'),
      intent('b'),                      // stop after the intent, row later failed some other way (gone pane)
      intent('c'), closedLine('c'),     // row not failed (state lost): ignored
      intent('p'),                      // row still waiting
    ]);
    try {
      const scan = scanCloseLog(dir, states({ a: 'dispatch-failed', b: 'dispatch-failed', c: 'prepared', p: 'prepared' }));
      expect(scan.confirmed.map((r) => r.deliveryId)).toEqual(['a']);
      expect(scan.unattributed.map((r) => r.deliveryId)).toEqual(['b']);
    } finally { rm(dir); }
  });
});

describe('replayEarlierSessionCloseouts (boot)', () => {
  it('records confirmed agent-message closes, owes notices for the rest once, and reports unattributed closes', async () => {
    const dir = logDir([
      intent('m', 'c', ID), closedLine('m'),
      intent('t', '154487'), closedLine('t', '154487'),
      intent('q', '154487', 'ffffffff-1b2c-4d3e-8f90-123456789abc'), closedLine('q', '154487'), // quoted id, no such envelope
      intent('u'),
    ]);
    try {
      const st = states({ m: 'dispatch-failed', t: 'dispatch-failed', q: 'dispatch-failed', u: 'dispatch-failed' });
      const s = { get: async (id: string) => (id === ID ? saved : null), updateEnvelope: async (e: MessageEnvelope) => { saved = e; } };
      let saved: MessageEnvelope | null = env('delivered');
      const first = await replayEarlierSessionCloseouts(dir, s, st);
      expect(first.recorded).toBe(1);
      expect(saved!.delivery.phase).toBe('failed');
      expect(first.notices).toEqual([{ sessionKey: '154487', deliveryId: 't' }, { sessionKey: '154487', deliveryId: 'q' }]);
      expect(first.unattributed.map((r) => r.deliveryId)).toEqual(['u']);
      recordCloseoutNoticesSent(dir, first.notices.map((n) => n.deliveryId));
      const second = await replayEarlierSessionCloseouts(dir, s, st);
      expect(second).toMatchObject({ recorded: 0, notices: [] });
    } finally { rm(dir); }
  });

  it('never fails a message whose row is still waiting (stop after the intent, before the close)', async () => {
    const dir = logDir([intent('d', 'c', ID)]);
    try {
      const s = store(env('delivered'));
      expect(await replayEarlierSessionCloseouts(dir, s, states({ d: 'prepared' }))).toMatchObject({ recorded: 0, notices: [], unattributed: [] });
      expect(s.read()!.delivery.phase).toBe('delivered');
    } finally { rm(dir); }
  });

  it('does nothing when no close was ever logged', async () => {
    expect(await replayEarlierSessionCloseouts(path.join(os.tmpdir(), 'no-such-dir-cmt2795'), store(env('delivered')), states({})))
      .toEqual({ recorded: 0, notices: [], unattributed: [] });
  });
});

describe('earlierSessionCloseoutNotice', () => {
  it('groups closes into one plain notice with the count', () => {
    expect(earlierSessionCloseoutNotice(1)).toMatch(/^A message sent before this conversation restarted/);
    expect(earlierSessionCloseoutNotice(3)).toMatch(/^3 messages sent before this conversation restarted/);
  });
});

describe('queuedForSession (both writers, exact session name)', () => {
  it('matches the MessageRouter reason and the retry-lane reason', () => {
    expect(queuedForSession('queued for session echo-a: accepted by its delivery queue, not typed yet', 'echo-a')).toBe(true);
    expect(queuedForSession('queued for session echo-a (redirected from x via y): accepted by its delivery queue, not typed yet', 'echo-a')).toBe(true);
    expect(queuedForSession('Retry attempt 3: queued for session echo-a, not typed yet', 'echo-a')).toBe(true);
  });
  it('never matches a session whose name only starts the same, or other text', () => {
    expect(queuedForSession('queued for session echo-ab: accepted by its delivery queue, not typed yet', 'echo-a')).toBe(false);
    expect(queuedForSession('Retry attempt 3: queued for session echo-ab, not typed yet', 'echo-a')).toBe(false);
    expect(queuedForSession('injected into session echo-a', 'echo-a')).toBe(false);
    expect(queuedForSession('note: someone queued for session echo-a.x', 'echo-a')).toBe(false);
    expect(queuedForSession(undefined, 'echo-a')).toBe(false);
  });
  it('a retry-lane queued message closed for an earlier session is marked failed', async () => {
    const e = env('delivered', 'unused');
    e.delivery.transitions = [{ from: 'queued', to: 'delivered', at: new Date().toISOString(), reason: 'Retry attempt 2: queued for session codex-x, not typed yet' }];
    const s = store(e);
    expect(await attributeEarlierSessionCloseout(s, close())).toBe('recorded');
    expect(s.read()!.delivery.phase).toBe('failed');
    const other = env('delivered', 'unused');
    other.delivery.transitions = [{ from: 'queued', to: 'delivered', at: new Date().toISOString(), reason: 'Retry attempt 2: queued for session codex-xy, not typed yet' }];
    expect(await attributeEarlierSessionCloseout(store(other), close())).toBe('not-ours');
  });
});
