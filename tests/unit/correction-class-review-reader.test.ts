/**
 * A correction's class review is decided by a named reader (docs/specs/correction-class-review-and-verify-before-done.md):
 * the model only proposes, one collected handoff a day, and no closing without a name, both answers and a reason.
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ClassReviewStore } from '../../src/monitoring/ClassReviewStore.js';
import { CorrectionClassReview, type CorrectionClassReviewOptions } from '../../src/monitoring/CorrectionClassReview.js';
import { evaluateCorrectionInstanceFix } from '../../src/monitoring/CorrectionInstanceFixGate.js';
import { CorrectionLedger } from '../../src/monitoring/CorrectionLedger.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const proposal = (standard: string, process: string, relaxation = false) => JSON.stringify({
  standardReview: { verdict: standard, standardRef: 'Close the Loop', isPolicyRelaxation: relaxation },
  processReview: { verdict: process }, rationale: 'why', confidence: 'high',
});
const answers = { reader: 'reader-one', standard: 'covered', process: 'process-gap', reason: 'the check was missing' };

function setup(reply: string | Error = proposal('covered', 'covered'), more: Partial<CorrectionClassReviewOptions> = {}, dbPath = ':memory:') {
  const ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 'm1' });
  const store = new ClassReviewStore({ dbPath, machineId: 'm1' });
  const evaluate = vi.fn(async () => { if (reply instanceof Error) throw reply; return reply; });
  const sendToReader = vi.fn(async (_session: string, _subject: string, _body: string) => true);
  const engine = new CorrectionClassReview({ store, dryRun: false, intelligence: { evaluate } as any,
    readerSession: () => 'reader-one', sendToReader, ...more });
  /** The same sentence again keeps its id in the ledger; only its time moves. */
  const add = (text: string, detectedAt?: string) => {
    const record = ledger.record({ kind: 'infra-gap', learning: text, scrubbedSummary: text, deterministicWeight: 3, llmConfidence: 1, topicId: 1, detectedAt })!;
    engine.record(record, 'operator-attributed');
    return record.dedupeKey;
  };
  const filled = async (text: string) => { const key = add(text); await vi.waitFor(() => expect(store.get(key)?.fillState).toBe('filled')); return key; };
  const daily = () => engine.daily((id) => ledger.get(id));
  return { ledger, store, engine, evaluate, sendToReader, add, filled, daily };
}

describe('the model only proposes', () => {
  it('a review stays open when the model calls both questions covered or not applicable', async () => {
    for (const verdict of ['covered', 'not-applicable']) {
      const t = setup(proposal(verdict, verdict)); const key = await t.filled('the list was read from the wrong place');
      expect(t.store.get(key)?.reviewLifecycle).toBe('open');
    }
  });
});

describe('a named reader decides', () => {
  it('closes with name, both answers and a reason, keeps the proposal beside it and touches no owner outcome', async () => {
    const t = setup(proposal('needs-upgrade', 'process-gap')); const key = await t.filled('the same step was skipped again');
    const before = t.store.get(key)!;
    const result = t.engine.decideAsReader(key, { ...answers, version: before.version });
    expect(result.status).toBe(200);
    expect(t.store.get(key)).toMatchObject({ reviewLifecycle: 'resolved', standardOutcome: before.standardOutcome, processOutcome: before.processOutcome,
      standardReview: before.standardReview, readerDecision: { ...answers, selfReported: true, relaxation: false } });
    expect(await t.daily()).toMatchObject({ considered: 0, handedOver: 0 });
  });

  it('refuses an early closure: a missing name, answer, reason or revision leaves the review open', async () => {
    const t = setup(); const key = await t.filled('a step was forgotten'); const version = t.store.get(key)!.version;
    const full = { ...answers, version };
    for (const field of ['reader', 'standard', 'process', 'reason', 'version'] as const) {
      expect(t.engine.decideAsReader(key, { ...full, [field]: undefined }).status, field).toBe(400);
    }
    for (const blank of [{ reader: '  ' }, { reason: ' \n ' }, { standard: 'approved' }, { process: 'needs-upgrade' }, { relaxation: 'no' }]) {
      expect(t.engine.decideAsReader(key, { ...full, ...blank }).status, JSON.stringify(blank)).toBe(400);
    }
    expect(t.engine.decideAsReader(key, { ...full, reader: 'someone-else' }).status).toBe(403);
    expect(t.store.get(key)).toMatchObject({ reviewLifecycle: 'open', version });
  });

  it('with no reader in the settings nothing is decided and nothing is sent', async () => {
    const t = setup(undefined, { readerSession: () => undefined }); const key = await t.filled('nobody is named yet');
    const correctionId = t.store.get(key)!.observations[0].correctionId;
    expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(409);
    expect(await t.daily()).toMatchObject({ considered: 1, handedOver: 0 });
    expect(t.sendToReader).not.toHaveBeenCalled();
    expect(t.store.get(key)?.reviewLifecycle).toBe('open');
    // The correction itself still stands in the record and is found, answered or not.
    expect(t.ledger.get(correctionId)).toMatchObject({ dedupeKey: key, learning: 'nobody is named yet' });
  });

  it('a review closed without the owner is read again when its correction comes back; one the owner decided is not', async () => {
    const t = setup(); const text = 'the same mistake once more'; const key = await t.filled(text);
    const start = Date.now(); const later = (minutes: number) => new Date(start + minutes * 60_000).toISOString();
    expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(200);
    expect(t.add(text, later(1))).toBe(key);
    expect(t.store.get(key)).toMatchObject({ reviewLifecycle: 'reopened', recurrenceCount: 1 });
    expect(t.store.get(key)?.observations).toHaveLength(1);
    expect(t.engine.decideAsReader(key, { ...answers, reason: 'read again', version: t.store.get(key)!.version }).status).toBe(200);
    for (const arm of ['standard', 'process'] as const) t.store.transitionOutcome(key, arm, 'ratified', 'operator-outcome');
    t.add(text, later(2));
    expect(t.store.get(key)?.reviewLifecycle).toBe('resolved');
    const [{ correctionId }] = t.store.get(key)!.observations;
    t.store.ensureShell({ dedupeKey: key, correctionId, origin: 'agent-self', recordedAt: later(3) });
    expect(t.store.get(key)).toMatchObject({ effectiveOrigin: 'operator-attributed', observations: [{ recordedAt: later(3), correctionOrigin: 'operator-attributed' }] });
  });

  it('of two decisions on the same revision only the first is written', async () => {
    const t = setup(); const key = await t.filled('two answers arrive together'); const version = t.store.get(key)!.version;
    expect(t.engine.decideAsReader(key, { ...answers, version }).status).toBe(200);
    expect(t.engine.decideAsReader(key, { ...answers, version, reason: 'the second one' }).status).toBe(409);
    expect(t.store.get(key)?.readerDecision?.reason).toBe(answers.reason);
  });

  it('refuses an older revision, and a proposal that arrives after the decision is not stored', async () => {
    let release!: (reply: string) => void;
    const late = new Promise<string>((resolve) => { release = resolve; });
    const t = setup(undefined, { intelligence: { evaluate: () => late } as any });
    const key = t.add('the model answers slowly'); const version = t.store.get(key)!.version;
    expect(t.engine.decideAsReader(key, { ...answers, version: version - 1 }).status).toBe(409);
    expect(t.engine.decideAsReader(key, { ...answers, version }).status).toBe(200);
    release(proposal('needs-upgrade', 'covered', true)); await late;
    await new Promise((resolve) => setImmediate(resolve));
    expect(t.store.get(key)).toMatchObject({ reviewLifecycle: 'resolved', fillState: 'pending' });
  });

  it('a relaxation is passed on to the owner, whoever marked it, and only the owner decides it', async () => {
    for (const [marked, own] of [[true, false], [false, true]]) {
      const t = setup(proposal('needs-upgrade', 'covered', marked)); const key = await t.filled('the rule should be softer');
      expect(t.engine.decideAsReader(key, { ...answers, relaxation: own, version: t.store.get(key)!.version }).status).toBe(200);
      expect(t.store.get(key)).toMatchObject({ reviewLifecycle: 'parked', standardOutcome: 'proposed', readerDecision: { relaxation: true } });
      expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(409);
      t.store.transitionOutcome(key, 'standard', 'rejected', 'operator-outcome');
      expect(t.store.get(key)?.reviewLifecycle).toBe('resolved');
    }
  });

  it('the owner\'s answer to a relaxation is written even when the model never proposed anything', async () => {
    const t = setup(new Error('down'), { maxAttempts: 1 }); const key = t.add('a softer rule without a proposal');
    await vi.waitFor(() => expect(t.store.get(key)?.fillState).toBe('dead-lettered'));
    expect(t.engine.decideAsReader(key, { ...answers, relaxation: true, version: t.store.get(key)!.version }).status).toBe(200);
    expect(t.store.get(key)?.reviewLifecycle).toBe('parked');
    t.store.transitionOutcome(key, 'standard', 'rejected', 'operator-outcome');
    expect(t.store.get(key)).toMatchObject({ standardOutcome: 'rejected', reviewLifecycle: 'resolved' });
  });

  it('after its correction came back, one answer of the owner does not close the review on the reader\'s old one', async () => {
    for (const deferFirst of [false, true]) {
      const t = setup(proposal('needs-upgrade', 'process-gap')); const key = await t.filled('back again');
      expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(200);
      t.add('back again', new Date(Date.now() + 60_000).toISOString());
      if (deferFirst) t.store.transitionOutcome(key, 'standard', 'deferred', null);
      t.store.transitionOutcome(key, 'standard', 'rejected', 'operator-outcome');
      expect(t.store.get(key)).toMatchObject({ reviewLifecycle: 'open', standardOutcome: 'rejected' });
      expect(await t.daily()).toMatchObject({ considered: 1, handedOver: 1 });
      expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(200);
      expect(t.store.get(key)?.reviewLifecycle).toBe('resolved');
    }
  });

  it('a relaxation stays parked until the owner answers the question about the standard, not just the other one', async () => {
    for (const verdict of ['covered', 'needs-upgrade']) {
      const t = setup(proposal(verdict, 'process-gap')); const key = await t.filled('soften the rule');
      expect(t.engine.decideAsReader(key, { ...answers, relaxation: true, version: t.store.get(key)!.version }).status).toBe(200);
      t.store.transitionOutcome(key, 'process', 'rejected', 'operator-outcome');
      expect(t.store.get(key)?.reviewLifecycle, verdict).toBe('parked');
      t.store.transitionOutcome(key, 'process', 'shipped', null);
      expect(t.store.get(key)?.reviewLifecycle, verdict).toBe('parked');
      t.store.transitionOutcome(key, 'standard', 'rejected', 'operator-outcome');
      expect(t.store.get(key)?.reviewLifecycle, verdict).toBe('resolved');
    }
  });

  it('a finished action never closes a review that waits for its reader', async () => {
    const t = setup(proposal('covered', 'process-gap')); const key = await t.filled('the action is done');
    t.store.transitionOutcome(key, 'process', 'shipped', null);
    expect(t.store.get(key)).toMatchObject({ processOutcome: 'shipped', reviewLifecycle: 'open' });
    expect(await t.daily()).toMatchObject({ considered: 1 });
  });

  it('with a copy from another machine the revision is this machine\'s own, and a relaxation marked there counts here', async () => {
    const t = setup(new Error('down'), { maxAttempts: 1 }); const key = t.add('seen on two machines');
    await vi.waitFor(() => expect(t.store.get(key)?.fillState).toBe('dead-lettered'));
    const peer = setup(proposal('needs-upgrade', 'covered', true)); await peer.filled('seen on two machines');
    const copy = { ...peer.store.get(key)!, authorityMachineId: 'm2', version: 9 };
    t.store.setRemoteReader({ get: () => [copy], keys: () => [key] });
    const seen = t.store.get(key)!;
    expect([seen.standardReview?.isPolicyRelaxation, seen.version]).toEqual([true, t.store.getAuthoritative(key)!.version]);
    expect(t.engine.decideAsReader(key, { ...answers, version: 9 }).status).toBe(409);
    expect(t.engine.decideAsReader(key, { ...answers, version: seen.version }).status).toBe(200);
    expect(t.store.getAuthoritative(key)).toMatchObject({ reviewLifecycle: 'parked', readerDecision: { relaxation: true } });
  });

  it('a model that fails after the decision changes nothing, and the correction may be worked on', async () => {
    let fail!: (reason: Error) => void;
    const late = new Promise<string>((_resolve, reject) => { fail = reject; });
    const t = setup(undefined, { maxAttempts: 1, intelligence: { evaluate: () => late } as any });
    const key = t.add('answered before the model'); const correctionId = t.store.get(key)!.observations[0].correctionId;
    const admission = () => evaluateCorrectionInstanceFix({ originCorrection: true, correctionId, dryRun: false, correctionLedger: t.ledger, classReviewStore: t.store });
    expect(admission()).toMatchObject({ allow: false, reason: 'review-pending' });
    expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(200);
    const decided = t.store.get(key);
    fail(new Error('down')); await late.catch(() => undefined);
    await new Promise((resolve) => setImmediate(resolve));
    expect(t.store.get(key)).toEqual(decided);
    expect(admission().allow).toBe(true);
  });

  it('owner first: a review the owner closed is not open for the reader; one half-decided needs a fresh read and keeps the owner answer', async () => {
    const t = setup(proposal('needs-upgrade', 'process-gap')); const key = await t.filled('the owner answers first'); const version = t.store.get(key)!.version;
    t.store.transitionOutcome(key, 'standard', 'rejected', 'operator-outcome');
    expect(t.engine.decideAsReader(key, { ...answers, version }).status).toBe(409);
    expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(200);
    expect(t.store.get(key)?.standardOutcome).toBe('rejected');
    const closed = await t.filled('the owner answers both'); 
    t.store.transitionOutcome(closed, 'standard', 'rejected', 'operator-outcome'); t.store.transitionOutcome(closed, 'process', 'shipped', 'operator-outcome');
    expect(t.engine.decideAsReader(closed, { ...answers, version: t.store.get(closed)!.version }).status).toBe(409);
    expect(t.store.get(closed)?.readerDecision).toBeUndefined();
  });
});

describe('one collected handoff a day', () => {
  it('lists every open review once, without the text of a correction, and not again the same day', async () => {
    const t = setup(proposal('covered', 'process-gap')); const one = await t.filled('the first private sentence'); const two = await t.filled('the second private sentence');
    expect(await t.daily()).toMatchObject({ considered: 2, handedOver: 2 });
    const [session, , body] = t.sendToReader.mock.calls[0];
    expect(session).toBe('reader-one');
    expect(body).toContain(one); expect(body).toContain(two); expect(body).not.toContain('private sentence');
    await t.filled('a third one the same day');
    expect(await t.daily()).toMatchObject({ handedOver: 0 });
    expect(t.sendToReader).toHaveBeenCalledOnce();
  });

  it('two daily steps at once send one handoff, and one that did not arrive is sent again', async () => {
    const t = setup(); await t.filled('sent twice at once');
    t.sendToReader.mockResolvedValueOnce(false);
    expect((await t.daily()).handedOver).toBe(0);
    const both = await Promise.all([t.daily(), t.daily()]);
    expect(both.map((r) => r.handedOver).sort()).toEqual([0, 1]);
    expect(t.sendToReader).toHaveBeenCalledTimes(2);
  });

  it('a review the model could not answer is handed over all the same and can be decided', async () => {
    const t = setup(new Error('down'), { maxAttempts: 1 }); const key = t.add('no answer from the model');
    await vi.waitFor(() => expect(t.store.get(key)?.fillState).toBe('dead-lettered'));
    expect(await t.daily()).toMatchObject({ handedOver: 1 });
    expect(t.sendToReader.mock.calls[0][2]).toContain('no proposal from the model');
    expect(t.engine.decideAsReader(key, { ...answers, version: t.store.get(key)!.version }).status).toBe(200);
  });

  it('reviews from before this change are neither handed over nor decided nor changed', async () => {
    const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'class-review-old-'));
    try {
      const dbPath = path.join(dir, 'class-reviews.db');
      const first = new ClassReviewStore({ dbPath, machineId: 'm1' });
      first.ensureShell({ dedupeKey: 'old', correctionId: 'c-old', origin: 'operator-attributed', recordedAt: '2026-01-01T00:00:00.000Z' });
      // The table as it was: without the three new columns.
      const db = new Database(dbPath);
      for (const column of ['awaiting_reader', 'handed_over_at', 'reader_decision_json']) db.exec(`ALTER TABLE class_reviews DROP COLUMN ${column}`);
      db.close();
      const t = setup(undefined, {}, dbPath); const before = t.store.get('old');
      expect(await t.daily()).toEqual({ considered: 0, created: 0, retried: 0, handedOver: 0 });
      expect(t.engine.decideAsReader('old', { ...answers, version: before!.version }).status).toBe(409);
      expect(t.store.get('old')).toEqual(before);
      expect(t.evaluate).not.toHaveBeenCalled();
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/correction-class-review-reader.test.ts' }); }
  });
});
