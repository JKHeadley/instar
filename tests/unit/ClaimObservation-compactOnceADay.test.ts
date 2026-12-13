import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ClaimObservationRecorder, type ClaimObservationRecordInput } from '../../src/monitoring/ClaimObservation.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('ClaimObservationRecorder corpus compaction runs once a day', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claim-compact-'));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-01T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ClaimObservation-compactOnceADay.test.ts' });
  });

  function input(attempt: string): ClaimObservationRecordInput {
    return {
      messageAttemptId: attempt,
      claim: {
        clauseId: 0, kind: 'completion', subjectKind: 'tool-action', predicate: 'tool-action.completed',
        operand: { type: 'none' }, comparator: 'eq', subjectSelector: { type: 'unresolved' },
        consequence: { relation: 'none', actionClass: 'none' }, sourceStartByte: 0, sourceEndByte: 4,
        referencedEntityHints: [], endorsed: true, negated: false, hedged: false, quoted: false,
        suggestedCriticality: 'low', confidence: 0.9, tenseScope: 'past',
      },
      assessment: { claimId: attempt, verdict: 'unverifiable', reasonCode: 'no-source', sourceKind: 'none',
        observedAt: new Date().toISOString(), latencyMs: 1 },
      finalCriticality: 'low', dryRun: true, bootId: 'boot',
    };
  }

  it('keeps an expired row on the same day, drops it on the next day, and keeps the row count right', () => {
    const corpusPath = path.join(dir, 'state', 'claim-verification', 'claim-benchmark-v1.jsonl');
    const lines = (): Array<{ observedAt: string }> =>
      fs.readFileSync(corpusPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
    const recorder = new ClaimObservationRecorder({ stateDir: dir, pseudonymKey: Buffer.alloc(32, 1) });
    const rowCount = (): number => (recorder as unknown as { corpusRows: number }).corpusRows;

    expect(recorder.record(input('a'))).toBe(true);
    expect(rowCount()).toBe(1);

    // A row past the 90-day pending window, appended behind the recorder's back.
    const expired = '2025-01-01T00:00:00.000Z';
    fs.appendFileSync(corpusPath, `${JSON.stringify({ observedAt: expired, labelTrustClass: 'none' })}\n`);

    expect(recorder.record(input('b'))).toBe(true);
    expect(lines().map((row) => row.observedAt)).toContain(expired); // same day: file not rewritten
    expect(lines()).toHaveLength(3);
    expect(rowCount()).toBe(2);

    vi.setSystemTime(new Date('2026-03-02T00:30:00.000Z'));
    expect(recorder.record(input('c'))).toBe(true);
    expect(lines().map((row) => row.observedAt)).not.toContain(expired); // new day: compacted
    expect(lines()).toHaveLength(3);
    expect(rowCount()).toBe(3);
    expect(fs.existsSync(`${corpusPath}.tmp`)).toBe(false);
  });
});
