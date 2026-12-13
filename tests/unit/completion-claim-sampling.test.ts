/**
 * CMT-2205 — while the completion-claim check blocks nothing (dryRun), its
 * general observation runs on a deterministic sample of turns, not every turn.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extractTurnEvidenceFromRows } from '../../src/monitoring/TurnEvidence.js';
import { CompletionClaimVerifier, generalSampleBucket } from '../../src/monitoring/CompletionClaimVerifier.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const user = JSON.stringify({ type: 'user', message: { role: 'user', content: 'do it' } });
const evidence = extractTurnEvidenceFromRows([user]);

function withVerifier(opts: { dryRun: boolean; generalObservation?: boolean; rate?: number }, fn: (v: CompletionClaimVerifier) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claim-sample-'));
  try {
    // A provider that never settles: these tests only exercise admission.
    const provider = { evaluate: vi.fn(() => new Promise<string>(() => {})) } as never;
    const v = new CompletionClaimVerifier({ intelligence: provider, stateDir: dir, enabled: true, dryRun: opts.dryRun,
      generalObservation: opts.generalObservation ?? true, maxQueued: 10_000, maxQueuedPerTopic: 10_000,
      ...(opts.rate === undefined ? {} : { generalObservationSampleRate: opts.rate }) });
    fn(v);
  } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'claim-sample-test' }); }
}

const messages = Array.from({ length: 400 }, (_, i) => `Status ${i}: the server is healthy and the report was sent.`);
// Each message on its own topic: the admission queue caps each topic at 30 admissions an hour.
const enqueueAll = (v: CompletionClaimVerifier, list: string[]) => list.map((m, i) => v.enqueue(m, evidence, undefined, { topicId: 1000 + i }));

describe('completion-claim general-observation sampling (CMT-2205)', () => {
  it('the bucket is the first 32 bits of SHA-256 as a fraction (pinned vectors)', () => {
    expect(generalSampleBucket('hello world')).toBeCloseTo(0.7238335444126278, 12);
    expect(generalSampleBucket('Status 0: the server is healthy and the report was sent.')).toBeCloseTo(0.5189327939879149, 12);
  });

  it('the bucket is deterministic and in [0, 1)', () => {
    for (const m of messages.slice(0, 20)) {
      const b = generalSampleBucket(m);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(1);
      expect(generalSampleBucket(m)).toBe(b);
    }
  });

  it('in dry run, admits exactly the sampled share and counts the rest as unsampled', () => {
    withVerifier({ dryRun: true, rate: 0.25 }, (v) => {
      const results = enqueueAll(v, messages);
      const admitted = results.filter((r) => r.accepted).length;
      // 101 of these 400 fixed messages fall in the 25% sample (computed from the pinned hash).
      expect(admitted).toBe(101);
      expect(results.filter((r) => !r.accepted).every((r) => r.reason === 'not-sampled')).toBe(true);
      expect(v.stats().unsampledTurns).toBe(400 - admitted);
      // The same message always gets the same answer.
      for (const m of messages.slice(0, 50)) expect(v.inObserveOnlySample(m)).toBe(generalSampleBucket(m) < 0.25);
    });
  });

  it('lifting dry run keeps sampling while the failure gate still keeps the check observe-only', () => {
    withVerifier({ dryRun: false, rate: 0.25 }, (v) => {
      expect(v.isObserveOnly()).toBe(true); // a fresh failure ledger has not graduated

      const results = enqueueAll(v, messages);
      expect(results.filter((r) => r.accepted).length).toBe(101); // same sample as dry run
      expect(v.stats().unsampledTurns).toBe(400 - 101);
    });
  });

  it('once the check can act (dry run off and failure gate met), every turn is admitted', () => {
    withVerifier({ dryRun: false, rate: 0.25 }, (v) => {
      vi.spyOn(v, 'isObserveOnly').mockReturnValue(false);

      expect(enqueueAll(v, messages.slice(0, 100)).every((r) => r.accepted)).toBe(true);
      expect(v.stats().unsampledTurns).toBe(0);
    });
  });

  it('no rate (or rate 1) keeps today\'s behaviour; rate 0 admits nothing', () => {
    withVerifier({ dryRun: true }, (v) => expect(enqueueAll(v, messages.slice(0, 100)).every((r) => r.accepted)).toBe(true));
    withVerifier({ dryRun: true, rate: 1 }, (v) => expect(enqueueAll(v, messages.slice(0, 100)).every((r) => r.accepted)).toBe(true));
    withVerifier({ dryRun: true, rate: 0 }, (v) => expect(enqueueAll(v, messages.slice(0, 100)).some((r) => r.accepted)).toBe(false));
  });

  it('an oversized message is an input-bound miss, not an unsampled turn', () => {
    withVerifier({ dryRun: true, rate: 0 }, (v) => {
      expect(v.enqueue('x'.repeat(40_000), evidence)).toEqual({ accepted: false, reason: 'input-bound' });
      expect(v.stats().unsampledTurns).toBe(0);
    });
  });

  it('with general observation off, the completion prefilter alone decides (sampling does not apply)', () => {
    withVerifier({ dryRun: true, generalObservation: false, rate: 0 }, (v) => {
      expect(v.enqueue('I pushed feature-x', evidence)).toEqual({ accepted: true });
      expect(v.enqueue('A question for you about colours', evidence)).toEqual({ accepted: false, reason: 'prefilter-skip' });
    });
  });
});
