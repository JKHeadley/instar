/**
 * Tier-1 unit tests for CollaborationRedriveEngine.
 *
 * Covers BOTH sides of every eligibility boundary, the durable reply-
 * independent cap (the round-1 adversarial fix), and restart-survival.
 * Spec: docs/specs/collaboration-redrive-on-counterpart-silence.md §2.4 + §2.7.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CollaborationRedriveEngine,
  DEFAULT_REDRIVE_CONFIG,
  jaccard3gram,
  referenceMs,
} from '../../src/monitoring/CollaborationRedriveEngine.js';
import { CommitmentTracker, type Commitment } from '../../src/monitoring/CommitmentTracker.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { CompletionEvaluator } from '../../src/core/CompletionEvaluator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { EncryptToPinnedSendError } from '../../src/threadline/client/ThreadlineClient.js';
import { FeatureEvidenceLog, setFeatureEvidenceLog } from '../../src/monitoring/FeatureEvidenceLog.js';

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'collab-redrive-test-'));
}

function makeStubIntelligence(verdict: 'MET' | 'NOT_MET' = 'NOT_MET'): IntelligenceProvider {
  return {
    evaluate: vi.fn(async () => `${verdict}\nstub verdict for unit test`),
  } as unknown as IntelligenceProvider;
}

function makeKnownAgents(dir: string, agents: Array<{ name: string; publicKey: string }>): string {
  const p = path.join(dir, 'known-agents.json');
  fs.writeFileSync(p, JSON.stringify({ agents }, null, 2));
  return p;
}

function setupTracker(dir: string): CommitmentTracker {
  return new CommitmentTracker({ stateDir: dir, autoStartLoop: false });
}

function makeRelayStub(): {
  client: { sendPlaintext: (fp: string, text: string, threadId?: string) => string };
  sent: Array<{ fingerprint: string; text: string; threadId?: string }>;
} {
  const sent: Array<{ fingerprint: string; text: string; threadId?: string }> = [];
  return {
    client: {
      sendPlaintext: (fingerprint: string, text: string, threadId?: string) => {
        sent.push({ fingerprint, text, threadId });
        return `msg-${Date.now()}`;
      },
    },
    sent,
  };
}

function recordThreadlineReplyCommitment(
  tracker: CommitmentTracker,
  opts: { relatedAgent?: string; relatedThreadId?: string; lastReplyAt?: string } = {},
): Commitment {
  const c = tracker.record({
    userRequest: 'Dawn, please deploy /api/instar/read to Vercel',
    agentResponse: 'On it — will check back when deployed',
    type: 'one-time-action',
    topicId: 12476,
    verificationMethod: 'threadline-reply',
    relatedAgent: opts.relatedAgent ?? 'dawn',
    relatedThreadId: opts.relatedThreadId ?? 'thread-test-1',
  });
  if (opts.lastReplyAt) {
    tracker.markReplyArrived(c.id, opts.lastReplyAt);
  }
  return tracker.get(c.id)!;
}

describe('CollaborationRedriveEngine — eligibility (both sides of every boundary)', () => {
  let dir: string;
  let tracker: CommitmentTracker;
  let engine: CollaborationRedriveEngine;

  beforeEach(() => {
    dir = makeTmpDir();
    tracker = setupTracker(dir);
    engine = new CollaborationRedriveEngine(
      {
        commitmentTracker: tracker,
        completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence() }),
        knownAgentsPath: makeKnownAgents(dir, [{ name: 'dawn', publicKey: 'fp-dawn-1' }]),
        now: () => Date.parse('2026-05-28T20:00:00Z'),
      },
      { ...DEFAULT_REDRIVE_CONFIG, enabled: true },
    );
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
  });

  it('rejects non-threadline-reply', () => {
    const c = tracker.record({
      userRequest: 'do thing', agentResponse: 'ok', type: 'one-time-action',
    });
    expect(engine.checkEligibility(c, Date.parse('2026-05-28T20:00:00Z')))
      .toEqual({ eligible: false, reason: 'not-threadline-reply' });
  });

  it('rejects terminal status (delivered)', async () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    await tracker.mutate(c.id, (prev) => ({ ...prev, status: 'delivered' as const, resolvedAt: '2026-05-28T19:00:00Z' }));
    const updated = tracker.get(c.id)!;
    expect(engine.checkEligibility(updated, Date.parse('2026-05-28T20:00:00Z')).eligible).toBe(false);
  });

  it('rejects invalid (NaN) reference timestamp', () => {
    const c = recordThreadlineReplyCommitment(tracker);
    const bad = { ...c, lastReplyAt: 'not-a-date' } as Commitment;
    expect(engine.checkEligibility(bad, Date.parse('2026-05-28T20:00:00Z')))
      .toEqual({ eligible: false, reason: 'invalid-reference-timestamp' });
  });

  it('rejects future reference timestamp (clock skew)', () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2027-01-01T00:00:00Z' });
    expect(engine.checkEligibility(c, Date.parse('2026-05-28T20:00:00Z')))
      .toEqual({ eligible: false, reason: 'future-reference-timestamp' });
  });

  it('rejects silence below threshold', () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T19:50:00Z' });
    expect(engine.checkEligibility(c, Date.parse('2026-05-28T20:00:00Z')))
      .toEqual({ eligible: false, reason: 'not-silent-yet' });
  });

  it('rejects cap-reached', async () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    await tracker.mutate(c.id, (prev) => ({ ...prev, redriveCount: 2 } as Commitment));
    const updated = tracker.get(c.id)!;
    expect(engine.checkEligibility(updated, Date.parse('2026-05-28T20:00:00Z')))
      .toEqual({ eligible: false, reason: 'cap-reached' });
  });

  it('rejects spacing-window (re-drive too recent)', async () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    await tracker.mutate(c.id, (prev) => ({
      ...prev,
      redriveCount: 1,
      lastRedriveAt: '2026-05-28T19:50:00Z',
    } as Commitment));
    const updated = tracker.get(c.id)!;
    expect(engine.checkEligibility(updated, Date.parse('2026-05-28T20:00:00Z')))
      .toEqual({ eligible: false, reason: 'spacing-window' });
  });

  it('rejects no-related-agent', () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    const bad = { ...c, relatedAgent: undefined } as Commitment;
    expect(engine.checkEligibility(bad, Date.parse('2026-05-28T20:00:00Z')))
      .toEqual({ eligible: false, reason: 'no-related-agent' });
  });

  it('ACCEPTS the positive case (silence past threshold + no cap + has peer)', () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    expect(engine.checkEligibility(c, Date.parse('2026-05-28T20:00:00Z'))).toEqual({ eligible: true });
  });
});

describe('CollaborationRedriveEngine — reply-independent durable cap (the round-1 adversarial fix)', () => {
  let dir: string;
  let tracker: CommitmentTracker;
  let engine: CollaborationRedriveEngine;
  let relay: ReturnType<typeof makeRelayStub>;

  beforeEach(() => {
    dir = makeTmpDir();
    tracker = setupTracker(dir);
    relay = makeRelayStub();
    engine = new CollaborationRedriveEngine(
      {
        commitmentTracker: tracker,
        completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
        relayClient: relay.client as never,
        knownAgentsPath: makeKnownAgents(dir, [{ name: 'dawn', publicKey: 'fp-dawn-1' }]),
        now: () => Date.parse('2026-05-28T20:00:00Z'),
        log: { log: () => undefined, warn: () => undefined },
      },
      { ...DEFAULT_REDRIVE_CONFIG, enabled: true, maxRedrives: 2, maxRedrivesPerTick: 10 },
    );
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
  });

  it('after the last reminder one entry says who decides, and nothing is handed to the owner', async () => {
    const raised: Array<{ title: string; body: string }> = [];
    (engine as unknown as { deps: { raiseAttention: unknown } }).deps.raiseAttention = async (item: { title: string; body: string }) => { raised.push(item); };
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    await tracker.mutate(c.id, (p) => ({ ...p, redriveCount: 1 } as Commitment));
    await engine.tick();
    expect(relay.sent).toHaveLength(1);
    expect(raised).toHaveLength(1);
    expect(raised[0].title).toBe('No answer yet from dawn');
    expect(raised[0].body).toContain('Reminders tried without an answer: 2. No further reminder goes out by itself.');
    expect(raised[0].body).toContain('The conversation that made the promise decides');
    expect(`${raised[0].title} ${raised[0].body} ${relay.sent[0].text}`).not.toMatch(/your call|operator/i);
  });

  it('a reminder that repeats the last one is held back, and the entry does not say reminders have ended', async () => {
    const raised: Array<{ title: string; body: string }> = [];
    const inner = engine as unknown as { deps: { raiseAttention: unknown }; buildNudge: (c: unknown, n: number) => string };
    inner.deps.raiseAttention = async (item: { title: string; body: string }) => { raised.push(item); };
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    await tracker.mutate(c.id, (p) => ({ ...p, redriveCount: 1, lastRedriveText: inner.buildNudge(c, 2) } as Commitment));
    await engine.tick();
    expect(relay.sent).toHaveLength(0);
    expect(raised).toHaveLength(1);
    expect(raised[0].body).toContain('held back because it repeats the last one');
    expect(raised[0].body).toContain('The conversation that made the promise decides');
    expect(raised[0].body).not.toMatch(/No further reminder|tried without an answer/);
  });

  it('quotes a long ask with an in-band disclosure the peer can read, and a short ask whole (bounded-input review)', () => {
    const build = (userRequest: string) =>
      (engine as unknown as { buildNudge: (c: unknown, n: number) => string }).buildNudge({ relatedAgent: 'dawn', userRequest }, 1);
    expect(build('Please review the spec.')).toContain('Please review the spec.');
    const long = `Please review ${'section and its notes, '.repeat(30)}and SIGN OFF ON PART 3.`;
    const nudge = build(long);
    expect(nudge).toContain(long.slice(0, 240));
    expect(nudge).not.toContain('SIGN OFF ON PART 3.');
    expect(nudge).toContain('LATER content was omitted');
  });

  it('a counterpart reply RESETS lastReplyAt but does NOT reset redriveCount (mutual-drive termination)', async () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });

    let result = await engine.tick();
    expect(result.sent).toBe(1);
    let updated = tracker.get(c.id)!;
    expect(updated.redriveCount).toBe(1);

    const replyAt = '2026-05-28T20:01:00Z';
    tracker.markReplyArrived(c.id, replyAt);
    updated = tracker.get(c.id)!;
    expect(updated.lastReplyAt).toBe(replyAt);
    expect(updated.redriveCount).toBe(1);

    const laterEngine = new CollaborationRedriveEngine(
      {
        commitmentTracker: tracker,
        completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
        relayClient: relay.client as never,
        knownAgentsPath: makeKnownAgents(dir, [{ name: 'dawn', publicKey: 'fp-dawn-1' }]),
        now: () => Date.parse('2026-05-28T22:00:00Z'),
        log: { log: () => undefined, warn: () => undefined },
      },
      { ...DEFAULT_REDRIVE_CONFIG, enabled: true, maxRedrives: 2, maxRedrivesPerTick: 10 },
    );
    result = await laterEngine.tick();
    expect(result.sent).toBe(1);
    updated = tracker.get(c.id)!;
    expect(updated.redriveCount).toBe(2);

    tracker.markReplyArrived(c.id, '2026-05-28T22:01:00Z');
    const evenLaterEngine = new CollaborationRedriveEngine(
      {
        commitmentTracker: tracker,
        completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
        relayClient: relay.client as never,
        knownAgentsPath: makeKnownAgents(dir, [{ name: 'dawn', publicKey: 'fp-dawn-1' }]),
        now: () => Date.parse('2026-05-29T00:30:00Z'),
        log: { log: () => undefined, warn: () => undefined },
      },
      { ...DEFAULT_REDRIVE_CONFIG, enabled: true, maxRedrives: 2, maxRedrivesPerTick: 10 },
    );
    result = await evenLaterEngine.tick();
    expect(result.sent).toBe(0);
    expect(result.skipped[c.id]).toContain('cap-reached');
  });

  it('restart-survival: redriveCount persists on disk via mutate() and is read back', async () => {
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    const result = await engine.tick();
    expect(result.sent).toBe(1);

    const tracker2 = setupTracker(dir);
    const reloaded = tracker2.get(c.id);
    expect(reloaded?.redriveCount).toBe(1);
    expect(reloaded?.lastRedriveAt).toBeTruthy();
  });
});

describe('CollaborationRedriveEngine — name → fingerprint resolution', () => {
  let dir: string;

  beforeEach(() => {
    dir = makeTmpDir();
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
  });

  it('an unresolvable name SKIPS without sending and without incrementing the cap', async () => {
    const tracker = setupTracker(dir);
    const relay = makeRelayStub();
    const engine = new CollaborationRedriveEngine(
      {
        commitmentTracker: tracker,
        completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
        relayClient: relay.client as never,
        knownAgentsPath: makeKnownAgents(dir, [{ name: 'someone-else', publicKey: 'fp-other' }]),
        now: () => Date.parse('2026-05-28T20:00:00Z'),
        log: { log: () => undefined, warn: () => undefined },
      },
      { ...DEFAULT_REDRIVE_CONFIG, enabled: true },
    );
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    const result = await engine.tick();
    expect(result.sent).toBe(0);
    expect(result.skipped[c.id]).toContain('unresolved-name');
    expect(relay.sent.length).toBe(0);
    const updated = tracker.get(c.id)!;
    expect(updated.redriveCount ?? 0).toBe(0);
  });
});

describe('CollaborationRedriveEngine — disabled mode', () => {
  it('tick is a no-op when enabled:false (the ship-OFF default)', async () => {
    const dir = makeTmpDir();
    try {
      const tracker = setupTracker(dir);
      const engine = new CollaborationRedriveEngine(
        {
          commitmentTracker: tracker,
          completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence() }),
          knownAgentsPath: makeKnownAgents(dir, []),
          log: { log: () => undefined, warn: () => undefined },
        },
        { ...DEFAULT_REDRIVE_CONFIG, enabled: false },
      );
      recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2020-01-01T00:00:00Z' });
      const result = await engine.tick();
      expect(result.disabled).toBe(true);
      expect(result.sent).toBe(0);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
    }
  });
});

describe('jaccard3gram', () => {
  it('returns 0 for non-overlapping phrases', () => {
    expect(jaccard3gram('one two three', 'four five six')).toBe(0);
  });
  it('returns 1 for identical phrases (when n-grams form)', () => {
    expect(jaccard3gram('one two three four', 'one two three four')).toBe(1);
  });
  it('returns 0 when texts are shorter than n', () => {
    expect(jaccard3gram('hi', 'hello')).toBe(0);
  });
});

describe('referenceMs', () => {
  it('uses lastReplyAt when present', () => {
    const c = { lastReplyAt: '2026-05-28T18:00:00Z', createdAt: '2026-05-28T10:00:00Z' } as Commitment;
    expect(referenceMs(c)).toBe(Date.parse('2026-05-28T18:00:00Z'));
  });
  it('falls back to createdAt when lastReplyAt missing', () => {
    const c = { createdAt: '2026-05-28T10:00:00Z' } as Commitment;
    expect(referenceMs(c)).toBe(Date.parse('2026-05-28T10:00:00Z'));
  });
  it('returns +Infinity for an unparseable reference (sorts last)', () => {
    const c = { lastReplyAt: 'not-a-date', createdAt: 'also-not' } as Commitment;
    expect(referenceMs(c)).toBe(Number.POSITIVE_INFINITY);
  });
});

// ── Fingerprint-as-relatedAgent (dogfood-surfaced 2026-05-28) ────────

describe('CollaborationRedriveEngine — fingerprint-as-relatedAgent (dogfood fix)', () => {
  it('looksLikeFingerprint accepts 32-char lowercase hex', () => {
    expect(CollaborationRedriveEngine.looksLikeFingerprint('8c7928aa9f04fbda947172a2f9b2d81a')).toBe(true);
  });
  it('looksLikeFingerprint accepts 32-char uppercase hex', () => {
    expect(CollaborationRedriveEngine.looksLikeFingerprint('8C7928AA9F04FBDA947172A2F9B2D81A')).toBe(true);
  });
  it('looksLikeFingerprint rejects non-hex strings', () => {
    expect(CollaborationRedriveEngine.looksLikeFingerprint('dawn')).toBe(false);
    expect(CollaborationRedriveEngine.looksLikeFingerprint('not-a-fingerprint-123456789abcdef')).toBe(false);
  });
  it('looksLikeFingerprint rejects wrong-length hex (31 or 33 chars)', () => {
    expect(CollaborationRedriveEngine.looksLikeFingerprint('8c7928aa9f04fbda947172a2f9b2d81')).toBe(false);
    expect(CollaborationRedriveEngine.looksLikeFingerprint('8c7928aa9f04fbda947172a2f9b2d81a1')).toBe(false);
  });

  it('a commitment with relatedAgent already set to a fingerprint hex resolves DIRECTLY and the engine sends', async () => {
    const dir = makeTmpDir();
    try {
      const tracker = setupTracker(dir);
      const relay = makeRelayStub();
      const engine = new CollaborationRedriveEngine(
        {
          commitmentTracker: tracker,
          completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
          relayClient: relay.client as never,
          // known-agents.json is intentionally EMPTY — the engine must
          // resolve from the fingerprint pattern alone.
          knownAgentsPath: makeKnownAgents(dir, []),
          now: () => Date.parse('2026-05-28T22:00:00Z'),
          log: { log: () => undefined, warn: () => undefined },
        },
        { ...DEFAULT_REDRIVE_CONFIG, enabled: true },
      );
      const c = recordThreadlineReplyCommitment(tracker, {
        relatedAgent: '8C7928AA9F04FBDA947172A2F9B2D81A', // uppercase fingerprint
        lastReplyAt: '2026-05-28T19:00:00Z',
      });
      const result = await engine.tick();
      expect(result.sent).toBe(1);
      expect(relay.sent.length).toBe(1);
      // case-normalised lowercase used as the routing fingerprint
      expect(relay.sent[0].fingerprint).toBe('8c7928aa9f04fbda947172a2f9b2d81a');
      const updated = tracker.get(c.id)!;
      expect(updated.redriveCount).toBe(1);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
    }
  });
});

// ── Per-peer unreachable-escalation cooldown (the "noise flood" fix) ────

describe('CollaborationRedriveEngine — unreachable-escalation cooldown (flood fix)', () => {
  it('an unresolvable peer escalates ONCE then stays silent for the cooldown window', async () => {
    const dir = makeTmpDir();
    try {
      const tracker = setupTracker(dir);
      const escalations: Array<{ title: string }> = [];
      const knownAgentsPath = makeKnownAgents(dir, []); // empty — "dawn" won't resolve
      const buildEngine = (nowMs: number) => new CollaborationRedriveEngine(
        {
          commitmentTracker: tracker,
          completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
          knownAgentsPath,
          escalationLogPath: path.join(dir, 'escalation-log.json'),
          raiseAttention: async (item) => { escalations.push({ title: item.title }); return undefined; },
          now: () => nowMs,
          log: { log: () => undefined, warn: () => undefined },
        },
        { ...DEFAULT_REDRIVE_CONFIG, enabled: true, unreachableEscalationCooldownMs: 24 * 60 * 60 * 1000 },
      );
      recordThreadlineReplyCommitment(tracker, { relatedAgent: 'dawn', lastReplyAt: '2026-05-28T18:00:00Z' });

      // Tick #1 — first time hitting unresolvable dawn → ONE escalation.
      await buildEngine(Date.parse('2026-05-28T20:00:00Z')).tick();
      expect(escalations.length).toBe(1);
      expect(escalations[0].title).toContain('dawn');

      // Tick #2 (5 min later, same day) — still unresolvable, but cooldown not elapsed → ZERO new escalations.
      await buildEngine(Date.parse('2026-05-28T20:05:00Z')).tick();
      expect(escalations.length).toBe(1);

      // Tick #3 (12 h later) — still in cooldown window → ZERO new escalations.
      await buildEngine(Date.parse('2026-05-29T08:00:00Z')).tick();
      expect(escalations.length).toBe(1);

      // Tick #4 (25 h later) — past cooldown → ONE more escalation (the renewed warning).
      await buildEngine(Date.parse('2026-05-29T21:00:00Z')).tick();
      expect(escalations.length).toBe(2);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
    }
  });

  it('multiple commitments to the SAME unresolvable peer in one tick still produce just ONE escalation', async () => {
    const dir = makeTmpDir();
    try {
      const tracker = setupTracker(dir);
      const escalations: Array<{ title: string }> = [];
      const knownAgentsPath = makeKnownAgents(dir, []);
      const engine = new CollaborationRedriveEngine(
        {
          commitmentTracker: tracker,
          completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
          knownAgentsPath,
          escalationLogPath: path.join(dir, 'escalation-log.json'),
          raiseAttention: async (item) => { escalations.push({ title: item.title }); return undefined; },
          now: () => Date.parse('2026-05-28T20:00:00Z'),
          log: { log: () => undefined, warn: () => undefined },
        },
        { ...DEFAULT_REDRIVE_CONFIG, enabled: true },
      );
      // Five commitments, same unresolvable peer.
      for (let i = 0; i < 5; i++) {
        recordThreadlineReplyCommitment(tracker, {
          relatedAgent: 'ai-guy',
          relatedThreadId: `thread-${i}`,
          lastReplyAt: '2026-05-28T18:00:00Z',
        });
      }
      await engine.tick();
      // The cooldown check happens BEFORE escalating, so the first
      // commitment triggers + records; the next four see the recorded
      // timestamp and skip silently. Exactly ONE escalation for the peer.
      expect(escalations.length).toBe(1);
      expect(escalations[0].title).toContain('ai-guy');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
    }
  });

  it('escalation cooldown is DURABLE across a process restart (a fresh engine reads the log)', async () => {
    const dir = makeTmpDir();
    try {
      const tracker = setupTracker(dir);
      const escalations: Array<{ title: string }> = [];
      const knownAgentsPath = makeKnownAgents(dir, []);
      const logPath = path.join(dir, 'escalation-log.json');
      const makeEngine = () => new CollaborationRedriveEngine(
        {
          commitmentTracker: tracker,
          completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
          knownAgentsPath,
          escalationLogPath: logPath,
          raiseAttention: async (item) => { escalations.push({ title: item.title }); return undefined; },
          now: () => Date.parse('2026-05-28T20:00:00Z'),
          log: { log: () => undefined, warn: () => undefined },
        },
        { ...DEFAULT_REDRIVE_CONFIG, enabled: true },
      );
      recordThreadlineReplyCommitment(tracker, { relatedAgent: 'codey', lastReplyAt: '2026-05-28T18:00:00Z' });
      await makeEngine().tick();
      expect(escalations.length).toBe(1);
      // Brand-new engine instance reads the SAME log → still in cooldown.
      await makeEngine().tick();
      expect(escalations.length).toBe(1);
      // And the log file is present + correct on disk.
      expect(fs.existsSync(logPath)).toBe(true);
      const onDisk = JSON.parse(fs.readFileSync(logPath, 'utf-8'));
      expect(onDisk.codey).toBeTruthy();
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
    }
  });
});

describe('CollaborationRedriveEngine — a nudge refused by encrypt-to-pinned is not a redrive (spec threadline-standalone-pairing D9)', () => {
  let dir: string;
  beforeEach(() => { dir = makeTmpDir(); });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts cleanup' });
  });

  function engineWith(tracker: CommitmentTracker, sendPlaintext: (fp: string, text: string, threadId?: string) => string) {
    return new CollaborationRedriveEngine(
      {
        commitmentTracker: tracker,
        completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence('NOT_MET') }),
        relayClient: { sendPlaintext } as never,
        knownAgentsPath: makeKnownAgents(dir, [{ name: 'dawn', publicKey: 'fp-dawn-1' }]),
        now: () => Date.parse('2026-05-28T20:00:00Z'),
        log: { log: () => undefined, warn: () => undefined },
      },
      { ...DEFAULT_REDRIVE_CONFIG, enabled: true, maxRedrives: 2, maxRedrivesPerTick: 10 },
    );
  }

  it('EncryptToPinnedSendError: the increment is undone, nothing counted as sent, retried on a later tick', async () => {
    const tracker = setupTracker(dir);
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    const refused = engineWith(tracker, (fp) => { throw new EncryptToPinnedSendError(fp, new Error('pinned key unavailable (lookup-failed)'), 'lookup-failed'); });
    const result = await refused.tick();
    expect(result.sent).toBe(0);
    expect(result.skipped[c.id]).toBe('encrypted-send-refused');
    const after = tracker.get(c.id)!;
    expect(after.redriveCount ?? 0).toBe(0);
    expect(after.lastRedriveAt).toBeUndefined();
    expect(after.lastRedriveText).toBeUndefined();
    // Survives a restart (the undo went through mutate, i.e. to disk).
    expect(setupTracker(dir).get(c.id)!.redriveCount ?? 0).toBe(0);
    // Once the pinned send works again, the same commitment is nudged and counted normally.
    const sent: string[] = [];
    const ok = await engineWith(tracker, (_fp, text) => { sent.push(text); return 'm'; }).tick();
    expect(ok.sent).toBe(1);
    expect(sent).toHaveLength(1);
    expect(tracker.get(c.id)!.redriveCount).toBe(1);
  });

  it('control: any OTHER send error keeps the spec behaviour (count already incremented)', async () => {
    const tracker = setupTracker(dir);
    const c = recordThreadlineReplyCommitment(tracker, { lastReplyAt: '2026-05-28T18:00:00Z' });
    const result = await engineWith(tracker, () => { throw new Error('socket closed'); }).tick();
    expect(result.sent).toBe(1);
    expect(tracker.get(c.id)!.redriveCount).toBe(1);
  });
});

describe('CollaborationRedriveEngine — ladder evidence', () => {
  const NOW = Date.parse('2026-05-28T20:00:00Z');
  let dir: string;
  let tracker: CommitmentTracker;
  let log: FeatureEvidenceLog;
  const rows = () => fs.existsSync(log.filePath)
    ? fs.readFileSync(log.filePath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l))
    : [];
  const engine = (
    relayClient: unknown,
    cfg: Partial<typeof DEFAULT_REDRIVE_CONFIG> = {},
    known: Array<{ name: string; publicKey: string }> = [{ name: 'dawn', publicKey: 'fp-dawn-1' }],
  ) => new CollaborationRedriveEngine(
    {
      commitmentTracker: tracker,
      completionEvaluator: new CompletionEvaluator({ intelligence: makeStubIntelligence() }),
      knownAgentsPath: makeKnownAgents(dir, known),
      relayClient: relayClient as never,
      now: () => NOW,
      log: { log: () => {}, warn: () => {} },
    },
    { ...DEFAULT_REDRIVE_CONFIG, enabled: true, ...cfg },
  );
  const open = (relatedAgent = 'dawn') => recordThreadlineReplyCommitment(tracker, { relatedAgent, lastReplyAt: '2026-05-28T18:00:00Z' });

  beforeEach(() => {
    dir = makeTmpDir();
    tracker = setupTracker(dir);
    log = new FeatureEvidenceLog({ projectDir: dir, machine: 'm', instarVersion: '0' });
    setFeatureEvidenceLog(log);
  });
  afterEach(() => {
    setFeatureEvidenceLog(null);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/CollaborationRedriveEngine.test.ts' });
  });

  it('a sent nudge writes one fired row that names the commitment and holds no message text', async () => {
    const c = open();
    const relay = makeRelayStub();
    await engine(relay.client).tick();
    expect(relay.sent).toHaveLength(1);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({
      featureId: 'monitoring.collaborationRedrive', kind: 'fired',
      context: { commitmentId: c.id, peer: 'dawn', attempt: 1, maxRedrives: 2 },
    });
    expect(typeof rows()[0].eventId).toBe('string');
    expect(JSON.stringify(rows()[0])).not.toContain('deploy /api/instar/read');
  });

  it('a failed send writes error and no fired row, and the send behaviour is unchanged', async () => {
    const c = open();
    const result = await engine({ sendPlaintext: () => { throw new Error('relay down'); } }).tick();
    expect(rows().map((r) => r.kind)).toEqual(['error']);
    expect(rows()[0].reason).toContain('relay down');
    expect(result.sent).toBe(1); // existing behaviour: the count stands per spec
    expect(tracker.get(c.id)!.redriveCount).toBe(1);
  });

  it('no relay client writes error, not fired', async () => {
    open();
    await engine(undefined).tick();
    expect(rows().map((r) => r.kind)).toEqual(['error']);
  });

  it('a refused encrypted send writes error once however many sweeps retry it', async () => {
    const c = open();
    const e = engine({ sendPlaintext: (fp: string) => { throw new EncryptToPinnedSendError(fp as never, new Error('no key')); } });
    expect((await e.tick()).skipped[c.id]).toBe('encrypted-send-refused');
    await e.tick();
    await e.tick();
    expect(rows().map((r) => r.kind)).toEqual(['error']);
  });

  it('a per-peer cap writes held at most once a day, with no fired row', async () => {
    const a = open();
    await tracker.mutate(a.id, (p) => ({ ...p, lastRedriveAt: new Date(NOW - 60_000).toISOString() } as Commitment));
    open();
    const relay = makeRelayStub();
    const e = engine(relay.client, { perPeerDailyCap: 1 });
    await e.tick();
    await e.tick();
    expect(relay.sent).toEqual([]);
    expect(rows().map((r) => [r.kind, r.reason])).toEqual([['held', 'per-peer daily cap']]);
  });

  it('routine skips (not silent yet, spacing, cap already reached) write nothing', async () => {
    recordThreadlineReplyCommitment(tracker, { relatedAgent: 'dawn', lastReplyAt: new Date(NOW - 60_000).toISOString() });
    const done = open();
    await tracker.mutate(done.id, (p) => ({ ...p, redriveCount: 2 } as Commitment));
    await engine(makeRelayStub().client).tick();
    expect(rows()).toEqual([]);
  });

  it('a disabled engine writes nothing', async () => {
    open();
    await engine(makeRelayStub().client, { enabled: false }).tick();
    expect(rows()).toEqual([]);
  });
});
