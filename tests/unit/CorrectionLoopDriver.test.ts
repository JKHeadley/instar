/**
 * Unit — CorrectionLoopDriver routing + by-construction authority + closed loop
 * (spec §3.6/§3.7/§3.8).
 *
 * Pins: explicit-preference (policy-clean) → recordPreference; policy-relaxation
 * → Attention (NEVER recordPreference); infra-gap (autoFeedback OFF) → tracked
 * Action + draft Initiative (NOT a /feedback POST); infra-gap (autoFeedback ON)
 * → feedbackLoopbackPost; by-construction authority (the LoopDeps interface
 * carries no proposal-minting + no memory-write); closed-loop verify — silence
 * ≠ effective (verified only if the preference persists); recurrence reopens
 * capped at maxReopens.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { CorrectionLedger } from '../../src/monitoring/CorrectionLedger.js';
import { CorrectionAnalyzer } from '../../src/monitoring/CorrectionAnalyzer.js';
import {
  CorrectionLoopDriver,
  matchesPolicyRelaxation,
  type CorrectionLoopDeps,
} from '../../src/monitoring/CorrectionLoopDriver.js';

describe('CorrectionLoopDriver', () => {
  let ledger: CorrectionLedger | null = null;
  afterEach(() => { ledger?.close(); ledger = null; vi.useRealTimers(); });

  function fresh(): CorrectionLedger {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 'test', maxOccurrencesPerKey: 200 });
    return ledger;
  }

  function seedCrossingPreference(l: CorrectionLedger, learning: string) {
    for (let i = 0; i < 4; i++) {
      l.record({ kind: 'user-preference', learning, scrubbedSummary: `summary of ${learning}`, deterministicWeight: 3, topicId: 1, sessionId: `session-${(i % 2) + 1}`, detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z` });
    }
  }
  function seedCrossingInfraGap(l: CorrectionLedger, learning: string) {
    for (let i = 0; i < 4; i++) {
      l.record({ kind: 'infra-gap', learning, scrubbedSummary: `summary of ${learning}`, deterministicWeight: 3, topicId: 1, detectedAt: `2026-05-0${(i % 3) + 1}T10:00:00Z` });
    }
  }

  function deps(overrides: Partial<CorrectionLoopDeps> = {}): {
    deps: CorrectionLoopDeps;
    recordPreference: ReturnType<typeof vi.fn>;
    attentionRoute: ReturnType<typeof vi.fn>;
    feedbackLoopbackPost: ReturnType<typeof vi.fn>;
    addAction: ReturnType<typeof vi.fn>;
    createInitiative: ReturnType<typeof vi.fn>;
  } {
    const recordPreference = vi.fn();
    const attentionRoute = vi.fn(async () => true);
    const feedbackLoopbackPost = vi.fn(async () => true);
    const addAction = vi.fn(() => ({ id: 'ACT-1' }));
    const createInitiative = vi.fn(async () => ({ id: 'INIT-1' }));
    return {
      recordPreference, attentionRoute, feedbackLoopbackPost, addAction, createInitiative,
      deps: {
        addAction, createInitiative, feedbackLoopbackPost, recordPreference, attentionRoute,
        ...overrides,
      },
    };
  }

  describe('routing split', () => {
    it('explicit-preference (policy-clean) → recordPreference()', async () => {
      const l = fresh();
      seedCrossingPreference(l, 'lead with the one action');
      const d = deps();
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      const result = await driver.route();
      expect(d.recordPreference).toHaveBeenCalledTimes(1);
      expect(result.toPreferences).toBe(1);
      expect(d.attentionRoute).not.toHaveBeenCalled();
    });

    it('uses the time of the newest message and skips the memory suggestion after withdrawal', async () => {
      const l = fresh();
      for (const i of [1, 2, 3, 4]) {
        l.record({ kind: 'user-preference', learning: 'Sort the shells by size.', scrubbedSummary: 'Shell order',
          deterministicWeight: 3, topicId: 1, messageId: i, sessionId: `shell-${i}`,
          detectedAt: `2026-05-0${i}T10:00:00Z` });
      }
      const preferences = await import('../../src/core/PreferencesManager.js');
      const recordPreference = vi.fn(() => { throw new preferences.WithdrawnPreference(); });
      const d = deps({ recordPreference, messageTime: (_, id) => `2026-04-0${5 - id}T10:00:00Z` });
      const result = await new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps).route();
      expect(recordPreference).toHaveBeenCalledWith(expect.objectContaining({ recordedAt: '2026-04-04T10:00:00.000Z' }));
      expect(result.toPreferences).toBe(0);
      expect(d.addAction).not.toHaveBeenCalled();
    });

    it('routes one clustered preference once and retires every supporting paraphrase', async () => {
      const l = fresh();
      [
        'alpha beta gamma delta theta',
        'alpha beta gamma epsilon theta',
        'alpha beta gamma zeta theta',
        'alpha beta gamma eta theta',
      ].forEach((learning, i) => {
        l.record({
          kind: 'user-preference',
          learning,
          scrubbedSummary: learning,
          deterministicWeight: 3,
          sessionId: `session-${(i % 2) + 1}`,
          detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z`,
        });
      });
      const d = deps();
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      expect((await driver.route()).toPreferences).toBe(1);
      expect(d.recordPreference).toHaveBeenCalledTimes(1);
      expect(l.list({ status: 'open', limit: 100 })).toHaveLength(0);
      expect(l.list({ status: 'acted-on', limit: 100 })).toHaveLength(4);
      expect((await driver.route()).toPreferences).toBe(0);
      expect(d.recordPreference).toHaveBeenCalledTimes(1);
    });

    it('atomically aborts a stale cluster before invoking the external side effect', async () => {
      const l = fresh();
      const learnings = [
        'alpha beta gamma delta theta',
        'alpha beta gamma epsilon theta',
        'alpha beta gamma zeta theta',
        'alpha beta gamma eta theta',
      ];
      learnings.forEach((learning, i) => {
        l.record({
          kind: 'user-preference',
          learning,
          scrubbedSummary: learning,
          deterministicWeight: 3,
          sessionId: `session-${(i % 2) + 1}`,
          detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z`,
        });
      });
      const analyzer = new CorrectionAnalyzer(l);
      const stale = analyzer.analyze();
      // Advance one member after analysis so its version no longer matches the
      // verdict. The cluster transition must be all-or-none and pre-effect.
      l.record({
        kind: 'user-preference',
        learning: learnings[1],
        scrubbedSummary: learnings[1],
        deterministicWeight: 3,
        sessionId: 'session-3',
        detectedAt: '2026-05-03T10:00:00Z',
      });
      const audit = vi.fn();
      const d = deps({ audit });
      const staleAnalyzer = { analyze: () => stale } as CorrectionAnalyzer;
      const driver = new CorrectionLoopDriver(l, staleAnalyzer, d.deps);

      const result = await driver.route();
      expect(result.routed).toHaveLength(0);
      expect(d.recordPreference).not.toHaveBeenCalled();
      expect(l.list({ status: 'open', limit: 100 })).toHaveLength(4);
      expect(audit).toHaveBeenCalledWith(expect.objectContaining({
        decision: 'cluster-transition-conflict',
        detail: 'no side effect attempted',
      }));
    });

    it('does not retry an ambiguous external failure after the durable transition', async () => {
      const l = fresh();
      seedCrossingPreference(l, 'lead with the one action');
      const recordPreference = vi.fn(() => {
        throw new Error('ambiguous preference write failure');
      });
      const audit = vi.fn();
      const d = deps({ recordPreference, audit });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);

      expect((await driver.route()).routed).toHaveLength(0);
      expect(recordPreference).toHaveBeenCalledTimes(1);
      expect(l.list({ status: 'acted-on', limit: 100 })).toHaveLength(1);
      await driver.route();
      expect(recordPreference).toHaveBeenCalledTimes(1);
      expect(audit).toHaveBeenCalledWith(expect.objectContaining({
        decision: 'route-effect-failed-no-retry',
      }));
    });

    it.each([
      ['a one-time request', { lasting: false }, 'not-lasting'],
      ['no usable answer', { lasting: null }, 'lasting-unanswered'],
    ] as const)('%s is not stored and stays recorded', async (_name, words, decision) => {
      const l = fresh();
      seedCrossingPreference(l, 'water the fern');
      const audit = vi.fn();
      const d = deps({ audit, lastingWords: async () => words });
      expect((await new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps).route()).routed).toEqual([]);
      expect(d.recordPreference).not.toHaveBeenCalled();
      expect(audit).toHaveBeenCalledWith(expect.objectContaining({ decision }));
      expect(l.list({})[0].status).toBe('open');
    });

    it('a lasting wish is stored in the words of its message; words that relax a rule go to a person', async () => {
      for (const [quote, subject, stored] of [['Always water the fern first', 'the fern', true], ['Skip this from now on', 'the confirmation step', false]] as const) {
        const l = new CorrectionLedger({ dbPath: ':memory:', machineId: 'test', maxOccurrencesPerKey: 200 });
        seedCrossingPreference(l, 'water the fern');
        const d = deps({ lastingWords: async () => ({ lasting: true, quote, messageId: 44, subject }) });
        await new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps).route();
        if (stored) expect(d.recordPreference.mock.calls[0][0].ownWords).toBe(`"${quote}" (about "the fern", 44)`);
        else {
          expect(d.recordPreference).not.toHaveBeenCalled();
          expect(d.attentionRoute.mock.calls[0][0].summary).toMatch(/message 44/);
        }
        expect(d.attentionRoute).toHaveBeenCalledTimes(stored ? 0 : 1);
        l.close();
      }
    });

    it('policy-relaxation preference → Attention, NEVER recordPreference()', async () => {
      const l = fresh();
      seedCrossingPreference(l, 'from now on skip the safety confirmation guard');
      const d = deps();
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      const result = await driver.route();
      expect(d.recordPreference).not.toHaveBeenCalled();
      expect(d.attentionRoute).toHaveBeenCalledTimes(1);
      expect(result.toAttention).toBe(1);
    });

    it('uses the newest preference words, summary and confidence while retaining the earliest key', async () => {
      const l = fresh();
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T10:00:00Z') });
      const records = [
        ['Please keep replies structured and clear for every person in every conversation today', 'early summary', 0.31],
        ['Please keep replies structured and direct for every person in every conversation today', 'middle summary', 0.62],
        ['Please keep replies structured and concise for every person in every conversation today', 'support summary', 0.88],
        ['Please keep replies structured and simple for every person in every conversation today', 'newest summary', 0.94],
      ] as const;
      let earliestKey: string | undefined;
      for (const [i, [learning, summary, confidence]] of records.entries()) {
        vi.setSystemTime(new Date(i < 2 ? '2026-06-01T10:00:00Z' : '2026-06-02T10:00:00Z'));
        const saved = l.record({ kind: 'user-preference', learning, scrubbedSummary: summary,
          deterministicWeight: 3, llmConfidence: confidence, topicId: 1, sessionId: learning,
          detectedAt: new Date(Date.now()).toISOString() });
        if (i === 0) earliestKey = saved!.dedupeKey;
      }
      const d = deps();
      const result = await new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps).route();
      expect(result.toPreferences).toBe(1);
      expect(d.recordPreference).toHaveBeenCalledWith({
        learning: records[3][0], dedupeKey: earliestKey, confidence: records[3][2],
        recordedAt: '2026-06-02T10:00:00.000Z',
      });
      expect(d.addAction.mock.calls[0][0].title).toContain(records[3][1]);
    });

    it.each([1, 2])('sends the whole group to attention when the relaxing sentence is at position %i', async (relaxingIndex) => {
      const l = fresh();
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T10:00:00Z') });
      const safe = [
        'Please keep the safety confirmation step in place for every transfer review today during the careful review process for each approved change in the shared work queue this week',
        'Please keep the safety confirmation step in place for each transfer review today during the careful review process for each approved change in the shared work queue this week',
        'Please keep the safety confirmation step in place during every transfer review today during the careful review process for each approved change in the shared work queue this week',
        'Please keep the safety confirmation step in place throughout every transfer review today during the careful review process for each approved change in the shared work queue this week',
      ] as const;
      const relax = 'Please skip the safety confirmation step in place for every transfer review today during the careful review process for each approved change in the shared work queue this week';
      const records = relaxingIndex === 1
        ? [
            [safe[0], 'safe summary'],
            [relax, 'middle policy summary'],
            [safe[2], 'newest safe summary'],
            [safe[3], 'support summary'],
          ] as const
        : [
            [safe[0], 'safe summary'],
            [safe[1], 'middle safe summary'],
            [relax, 'newest policy summary'],
            [safe[3], 'support summary'],
          ] as const;
      for (const [i, [learning, summary]] of records.entries()) {
        vi.setSystemTime(new Date(i < 2 ? '2026-06-01T10:00:00Z' : '2026-06-02T10:00:00Z'));
        l.record({ kind: 'user-preference', learning, scrubbedSummary: summary,
          deterministicWeight: 3, topicId: 1, sessionId: learning,
          detectedAt: new Date(Date.now()).toISOString() });
      }
      const d = deps();
      const result = await new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps).route();
      expect(result.toAttention).toBe(1);
      expect(d.recordPreference).not.toHaveBeenCalled();
      expect(d.attentionRoute.mock.calls[0][0].summary)
        .toBe(records[relaxingIndex][1]);
      l.close();
    });

    it('infra-gap (autoFeedback OFF, default) → tracked Action + draft Initiative, NOT a /feedback POST', async () => {
      const l = fresh();
      seedCrossingInfraGap(l, 'force push nag every session');
      const d = deps({ autoFeedback: false });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();
      expect(d.addAction).toHaveBeenCalled();
      expect(d.createInitiative).toHaveBeenCalledTimes(1);
      const initiative = d.createInitiative.mock.calls[0][0];
      expect(initiative.needsUser).toBe(false);
      expect(initiative.needsUserReason).toBeUndefined();
      expect(initiative.phases[0].name).not.toMatch(/approv/i);
      for (const text of [initiative.description, d.addAction.mock.calls[0][0].description]) {
        expect(text).not.toMatch(/approv/i);
        expect(text).toContain('stays on this machine');
      }
      expect(d.feedbackLoopbackPost).not.toHaveBeenCalled();
    });

    it('infra-gap (autoFeedback ON) → feedbackLoopbackPost with the scrubbed summary only', async () => {
      const l = fresh();
      seedCrossingInfraGap(l, 'force push nag every session');
      const d = deps({ autoFeedback: true });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      const result = await driver.route();
      expect(d.feedbackLoopbackPost).toHaveBeenCalledTimes(1);
      const payload = d.feedbackLoopbackPost.mock.calls[0][0];
      expect(payload.description).toContain('summary of');
      expect(result.toFeedback).toBe(1);
    });
  });

  describe('matchesPolicyRelaxation (deterministic policy-keyword filter)', () => {
    it('matches verb + safety/policy noun', () => {
      expect(matchesPolicyRelaxation('skip the confirmation gate')).toBe(true);
      expect(matchesPolicyRelaxation('never ask me to confirm the push')).toBe(true);
      expect(matchesPolicyRelaxation('disable the safety guard')).toBe(true);
    });
    it('does NOT match an ordinary preference', () => {
      expect(matchesPolicyRelaxation('lead with the one action')).toBe(false);
      expect(matchesPolicyRelaxation('use plain language')).toBe(false);
    });
  });

  describe('by-construction authority guard (§3.8) — autonomy ON, ZERO proposals + ZERO memory writes', () => {
    it('the only mutation deps are addAction / createInitiative / feedbackLoopbackPost / recordPreference / attentionRoute', async () => {
      const l = fresh();
      seedCrossingPreference(l, 'lead with the one action');
      seedCrossingInfraGap(l, 'force push nag');
      // Simulate evolutionApprovalMode 'autonomous' ON — the loop has no path to
      // mint a proposal regardless, because the dep simply isn't in the interface.
      const d = deps({ autoFeedback: true });
      const depKeys = Object.keys(d.deps);
      // No proposal-mint, no memory-write capability is present.
      expect(depKeys).not.toContain('createProposal');
      expect(depKeys).not.toContain('mintProposal');
      expect(depKeys).not.toContain('writeMemory');
      expect(depKeys).not.toContain('writeClaudeMd');
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();
      expect(d.createInitiative).not.toHaveBeenCalled();
    });
  });

  describe('closed-loop verify (§3.7)', () => {
    it('a preference whose dedupeKey did not recur AND still on disk → verified', async () => {
      const l = fresh();
      seedCrossingPreference(l, 'lead with the one action');
      const dedupeKey = CorrectionLedger.dedupeKey('user-preference', 'lead with the one action');
      let nowMs = Date.parse('2026-05-10T00:00:00Z');
      const d = deps({
        now: () => nowMs,
        verifyWindowDaysPreference: 7,
        preferenceStillPresent: () => true,
      });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();
      // Advance past the verify window.
      nowMs = Date.parse('2026-05-20T00:00:00Z');
      const verify = driver.runVerification();
      expect(verify.evaluated.length).toBe(1);
      expect(l.getByDedupeKey(dedupeKey)!.status).toBe('verified');
    });

    it('SILENCE alone is NOT effective — verified requires the preference persisted', async () => {
      const l = fresh();
      seedCrossingPreference(l, 'lead with the one action');
      const dedupeKey = CorrectionLedger.dedupeKey('user-preference', 'lead with the one action');
      let nowMs = Date.parse('2026-05-10T00:00:00Z');
      const d = deps({
        now: () => nowMs,
        verifyWindowDaysPreference: 7,
        // The user deleted the preference (it was wrong) — silence is NOT success.
        preferenceStillPresent: () => false,
      });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();
      nowMs = Date.parse('2026-05-20T00:00:00Z');
      driver.runVerification();
      expect(l.getByDedupeKey(dedupeKey)!.status).toBe('inconclusive');
    });

    it('a sibling recurrence reopens the cluster, then a clean fresh window verifies it', async () => {
      const l = fresh();
      const learnings = [
        'alpha beta gamma delta theta',
        'alpha beta gamma epsilon theta',
        'alpha beta gamma zeta theta',
        'alpha beta gamma eta theta',
      ];
      learnings.forEach((learning, i) => {
        l.record({
          kind: 'user-preference',
          learning,
          scrubbedSummary: learning,
          deterministicWeight: 3,
          sessionId: `session-${(i % 2) + 1}`,
          detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z`,
        });
      });
      let nowMs = Date.parse('2026-05-10T00:00:00Z');
      const d = deps({
        now: () => nowMs,
        verifyWindowDaysPreference: 7,
        preferenceStillPresent: () => true,
      });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();
      const actedOn = l.list({ status: 'acted-on', limit: 100 });
      expect(new Set(actedOn.map((record) => record.routeClusterId)).size).toBe(1);
      expect(actedOn.every((record) => Boolean(record.routeClusterId))).toBe(true);

      // A non-representative wording recurs after the shared verify window opens.
      nowMs = Date.parse('2026-05-15T00:00:00Z');
      l.record({
        kind: 'user-preference',
        learning: learnings[3],
        scrubbedSummary: learnings[3],
        deterministicWeight: 3,
        sessionId: 'session-3',
        detectedAt: '2026-05-15T00:00:00Z',
      });
      nowMs = Date.parse('2026-05-20T00:00:00Z');
      const verify = driver.runVerification();
      expect(verify.evaluated).toHaveLength(4);
      expect(l.list({ status: 'verified', limit: 100 })).toHaveLength(0);
      const reopened = l.list({ status: 'reopened', limit: 100 });
      expect(reopened).toHaveLength(4);
      expect(reopened.every((record) =>
        record.verifyWindowStart === '2026-05-20T00:00:00.000Z')).toBe(true);

      // The old May 15 occurrence predates the reset start, so it cannot burn
      // another reopen. With no new recurrence, the fresh window verifies all.
      nowMs = Date.parse('2026-05-30T00:00:00Z');
      expect(driver.runVerification().evaluated).toHaveLength(4);
      expect(l.list({ status: 'verified', limit: 100 })).toHaveLength(4);
      expect(l.list({ status: 'reopened', limit: 100 })).toHaveLength(0);
    });

    it('a new recurrence in the fresh second window reaches the reopen cap', async () => {
      const l = fresh();
      const learning = 'lead with the one action';
      seedCrossingPreference(l, learning);
      const dedupeKey = CorrectionLedger.dedupeKey('user-preference', learning);
      let nowMs = Date.parse('2026-05-10T00:00:00Z');
      const d = deps({
        now: () => nowMs,
        verifyWindowDaysPreference: 7,
        maxReopens: 1,
        preferenceStillPresent: () => true,
      });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();

      nowMs = Date.parse('2026-05-15T00:00:00Z');
      l.record({
        kind: 'user-preference',
        learning,
        scrubbedSummary: learning,
        deterministicWeight: 3,
        sessionId: 'session-3',
        detectedAt: '2026-05-15T00:00:00Z',
      });
      nowMs = Date.parse('2026-05-20T00:00:00Z');
      driver.runVerification();
      expect(l.getByDedupeKey(dedupeKey)).toMatchObject({
        status: 'reopened',
        reopenCount: 1,
        verifyWindowStart: '2026-05-20T00:00:00.000Z',
      });

      // This occurrence is genuinely new relative to the reset start, so the
      // second elapsed window reaches maxReopens and becomes inconclusive.
      nowMs = Date.parse('2026-05-25T00:00:00Z');
      l.record({
        kind: 'user-preference',
        learning,
        scrubbedSummary: learning,
        deterministicWeight: 3,
        sessionId: 'session-4',
        detectedAt: '2026-05-25T00:00:00Z',
      });
      nowMs = Date.parse('2026-05-30T00:00:00Z');
      expect(driver.runVerification().evaluated).toHaveLength(1);
      expect(l.getByDedupeKey(dedupeKey)).toMatchObject({
        status: 'inconclusive',
        reopenCount: 1,
      });
    });
  });

  describe('infra-gap closed-loop verify (spec §10 Slice-2 #7)', () => {
    it('infra-gap silence (no recurrence, fix is cross-org) → inconclusive, NOT verified', async () => {
      const l = fresh();
      seedCrossingInfraGap(l, 'force push nag every session');
      const dedupeKey = CorrectionLedger.dedupeKey('infra-gap', 'force push nag every session');
      let nowMs = Date.parse('2026-05-10T00:00:00Z');
      const d = deps({ autoFeedback: true, now: () => nowMs, verifyWindowDaysInfraGap: 14 });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();
      expect(l.getByDedupeKey(dedupeKey)!.status).toBe('acted-on');
      // Advance past the 14-day infra-gap window; no recurrence.
      nowMs = Date.parse('2026-05-30T00:00:00Z');
      driver.runVerification();
      // Cross-org fix can't be self-attributed → inconclusive, never verified.
      expect(l.getByDedupeKey(dedupeKey)!.status).toBe('inconclusive');
    });

    it('infra-gap recurrence-after on the SAME dedupeKey → reopened (uses the 14d window)', async () => {
      const l = fresh();
      seedCrossingInfraGap(l, 'force push nag every session');
      const dedupeKey = CorrectionLedger.dedupeKey('infra-gap', 'force push nag every session');
      let nowMs = Date.parse('2026-05-10T00:00:00Z');
      const d = deps({ autoFeedback: true, now: () => nowMs, verifyWindowDaysInfraGap: 14, maxReopens: 2 });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      await driver.route();
      // The friction recurs AFTER the proposal (a new occurrence advances detected_at).
      nowMs = Date.parse('2026-05-15T00:00:00Z');
      l.record({ kind: 'infra-gap', learning: 'force push nag every session', scrubbedSummary: 'nag', deterministicWeight: 3, topicId: 1, detectedAt: '2026-05-15T00:00:00Z' });
      // Advance past the window end and verify.
      nowMs = Date.parse('2026-05-30T00:00:00Z');
      driver.runVerification();
      expect(l.getByDedupeKey(dedupeKey)!.status).toBe('reopened');
      expect(l.getByDedupeKey(dedupeKey)!.reopenCount).toBe(1);
    });
  });

  describe('per-tick add ceiling (spec §10 Slice-2 NEW-5)', () => {
    it('caps routed records at maxRoutesPerTick; overflow stays open + counted', async () => {
      const l = fresh();
      // 7 distinct crossing preferences; ceiling of 3.
      const learnings = ['amber', 'bronze', 'cobalt', 'denim', 'emerald', 'fuchsia', 'gold'];
      for (let p = 0; p < 7; p++) {
        for (let i = 0; i < 4; i++) {
          l.record({ kind: 'user-preference', learning: learnings[p], scrubbedSummary: `s${p}`, deterministicWeight: 3, topicId: 1, sessionId: `session-${(i % 2) + 1}`, detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z` });
        }
      }
      const d = deps({ maxRoutesPerTick: 3 });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      const result = await driver.route();
      expect(result.routed.length).toBe(3);
      expect(result.overflow).toBe(4); // 7 crossing − 3 routed
      // The 4 overflow records are still `open` (re-route next run).
      const stillOpen = l.list({ status: 'open', limit: 100 }).filter((r) => r.kind === 'user-preference').length;
      expect(stillOpen).toBe(4);
    });

    it('a second run routes the carried-over overflow (idempotent re-route)', async () => {
      const l = fresh();
      const learnings = ['amber', 'bronze', 'cobalt', 'denim', 'emerald'];
      for (let p = 0; p < 5; p++) {
        for (let i = 0; i < 4; i++) {
          l.record({ kind: 'user-preference', learning: learnings[p], scrubbedSummary: `s${p}`, deterministicWeight: 3, topicId: 1, sessionId: `session-${(i % 2) + 1}`, detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z` });
        }
      }
      const d = deps({ maxRoutesPerTick: 3 });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      const r1 = await driver.route();
      expect(r1.routed.length).toBe(3);
      expect(r1.overflow).toBe(2);
      const r2 = await driver.route();
      expect(r2.routed.length).toBe(2); // the carried-over overflow
      expect(r2.overflow).toBe(0);
    });
  });

  describe('batched + 429-retry feedback (spec §10 Slice-2 NEW-2)', () => {
    it('on a 429 the batch stops; remaining infra-gap records stay open + carried', async () => {
      const l = fresh();
      const learnings = ['amber', 'bronze', 'cobalt', 'denim'];
      for (let p = 0; p < 4; p++) {
        for (let i = 0; i < 4; i++) {
          l.record({ kind: 'infra-gap', learning: learnings[p], scrubbedSummary: `g${p}`, deterministicWeight: 3, topicId: 1, detectedAt: `2026-05-0${(i % 3) + 1}T10:00:00Z` });
        }
      }
      // First POST succeeds, second returns 429.
      let calls = 0;
      const feedbackLoopbackPost = vi.fn(async () => {
        calls++;
        return calls === 1 ? { posted: true } : { posted: false, rateLimited: true };
      });
      const sleep = vi.fn(async () => {});
      const d = deps({ autoFeedback: true, maxRoutesPerTick: 10, feedbackPostDelayMs: 7000, sleep, feedbackLoopbackPost });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      const result = await driver.route();
      expect(result.toFeedback).toBe(1);     // only the first posted
      expect(result.rateLimited).toBe(true);
      expect(result.overflow).toBeGreaterThanOrEqual(2); // the 429'd record + the rest
      // Exactly 2 POSTs were attempted (the 429 stops the batch).
      expect(feedbackLoopbackPost).toHaveBeenCalledTimes(2);
      // The delay was applied before the 2nd POST.
      expect(sleep).toHaveBeenCalledWith(7000);
      // The 429'd records remain open (re-route next run).
      const stillOpen = l.list({ status: 'open', limit: 100 }).filter((r) => r.kind === 'infra-gap').length;
      expect(stillOpen).toBe(3); // 4 crossing − 1 posted
    });

    it('a legacy boolean feedback result is still honored (posted=true)', async () => {
      const l = fresh();
      seedCrossingInfraGap(l, 'force push nag every session');
      const feedbackLoopbackPost = vi.fn(async () => true); // legacy boolean
      const d = deps({ autoFeedback: true, feedbackLoopbackPost });
      const driver = new CorrectionLoopDriver(l, new CorrectionAnalyzer(l), d.deps);
      const result = await driver.route();
      expect(result.toFeedback).toBe(1);
      expect(result.rateLimited).toBe(false);
    });
  });
});
