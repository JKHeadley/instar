/** A report sent with its owner's yes reaches the sorting, and nothing of it stays there. All words here are invented. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { agreedView, readAgreedTexts, takenBack } from '../../../src/feedback-factory/agreedReports.js';
import { FeedbackProcessingService } from '../../../src/feedback-factory/processing/FeedbackProcessingService.js';
import { JsonlFeedbackStore } from '../../../src/feedback-factory/store/JsonlFeedbackStore.js';
import { REPORT_TEXT_KEEP_MS, ReportTextInbox } from '../../../src/threadline/ReportTextInbox.js';
import { REPORT_TEXT_WITHDRAW_OP } from '../../../src/threadline/reportTextWire.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { keepAgreedText, reportNumber } from '../../fixtures/agreedReports.js';
import { createHarness, decisionRow } from '../../fixtures/feedbackTriageHarness.js';

const cleanups: Array<() => void> = [];
afterEach(() => { for (const c of cleanups.splice(0)) c(); });

function setup() {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agreed-arrival-'));
  cleanups.push(() => SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'agreed-arrival.test.ts' }));
  const dataDir = path.join(stateDir, 'state', 'feedback-factory', 'store');
  fs.mkdirSync(dataDir, { recursive: true });
  const start = () => new FeedbackProcessingService({ dataDir });
  const seen = (service = start()) => agreedView(service.activeClusters(), service.feedbackByCluster(), readAgreedTexts(stateDir));
  const onDisk = () => fs.readdirSync(dataDir).map((name) => fs.readFileSync(path.join(dataDir, name), 'utf8')).join('\n');
  const takeBack = (reportId: string, digest: string) => new ReportTextInbox(stateDir).take('a'.repeat(32), REPORT_TEXT_WITHDRAW_OP, { reportId, digest });
  return { stateDir, dataDir, start, seen, onDisk, takeBack, admit: (service = start()) => service.admitAgreed?.(readAgreedTexts(stateDir)) };
}

describe('a report sent with a yes', () => {
  it('gets one entry and one group, also after a restart, and the store holds no word of it', () => {
    const s = setup();
    keepAgreedText(s.stateDir, reportNumber('lamp'), 'Lamp HEADING', 'The lamp PLUMAGE.');
    keepAgreedText(s.stateDir, reportNumber('door'), 'Lamp HEADING', 'The door PLUMAGE.');
    expect(s.admit()).toBe(2);
    expect(s.admit()).toBe(0);
    const view = s.seen();
    // The same heading twice makes two groups: nobody compared the reports yet.
    expect(view.clusters.map((c) => [c.title, c.reportCount])).toEqual([['Lamp HEADING', 1], ['Lamp HEADING', 1]]);
    expect([...view.reports.values()].flat().map((r) => r.description).sort()).toEqual(['The door PLUMAGE.', 'The lamp PLUMAGE.']);
    expect(s.onDisk()).not.toMatch(/HEADING|PLUMAGE/i);
    expect(s.onDisk()).not.toContain('a'.repeat(32));
  });

  it('is finished at the next start when the first one stopped between its group and its entry', () => {
    const s = setup();
    keepAgreedText(s.stateDir, reportNumber('lamp'), 'Lamp', 'Dark.');
    s.admit();
    fs.writeFileSync(path.join(s.dataDir, 'feedback.jsonl'), '');
    expect(s.admit()).toBe(1);
    expect(s.seen().clusters.map((c) => c.reportCount)).toEqual([1]);
  });

  it('gets nothing without a valid yes, or when it was taken back before', () => {
    const s = setup();
    keepAgreedText(s.stateDir, reportNumber('no-ai'), 'Door', 'Sticks.', { aiMayRead: false });
    keepAgreedText(s.stateDir, reportNumber('other-use'), 'Clock', 'Late.', { use: 'An AI reads it to sort it.' });
    s.takeBack(reportNumber('back'), keepAgreedText(s.stateDir, reportNumber('back'), 'Chair', 'Short.'));
    expect(s.admit()).toBe(0);
    expect(s.start().activeClusters()).toEqual([]);
  });

  it('taken back later, its entry stays without words, no model sees it, and a new yes under its number is a new entry', () => {
    const s = setup();
    const digest = keepAgreedText(s.stateDir, reportNumber('lamp'), 'Lamp HEADING', 'The lamp PLUMAGE.');
    s.admit();
    s.takeBack(reportNumber('lamp'), digest);
    expect(s.seen().clusters).toEqual([]);
    expect(s.start().activeClusters()).toHaveLength(1);
    expect(s.onDisk()).not.toMatch(/HEADING|PLUMAGE/i);
    // Another sender uses the number again: the old entry stays empty.
    const old = s.start().activeClusters()[0].clusterId;
    SafeFsExecutor.safeUnlinkSync(path.join(new ReportTextInbox(s.stateDir).dir, `${'a'.repeat(32)}.${reportNumber('lamp')}.json`), { operation: 'agreed-arrival.test.ts' });
    keepAgreedText(s.stateDir, reportNumber('lamp'), 'Chair', 'One leg is short.', { from: 'b'.repeat(32) });
    expect(s.admit()).toBe(1);
    expect(s.seen().clusters.map((c) => c.title)).toEqual(['Chair']);
    expect(s.seen().clusters[0].clusterId).not.toBe(old);
  });

  it('never lends its words to an older report with the same number, and that one never joins its group', () => {
    const s = setup();
    const older = (id: string) => ({ feedbackId: id, title: 'Lamp', description: 'older words', type: 'bug', receivedAt: '2026-09-01T00:00:00Z' });
    new JsonlFeedbackStore(s.dataDir).addFeedback(older(reportNumber('lamp')));
    s.start().processNow();
    keepAgreedText(s.stateDir, reportNumber('lamp'), 'Lamp', 'The lamp stays dark.');
    expect(s.admit()).toBe(1);
    new JsonlFeedbackStore(s.dataDir).addFeedback({ ...older(reportNumber('later')), title: s.start().activeClusters().at(-1)!.title });
    s.start().processNow();
    const view = s.seen();
    expect(view.clusters).toHaveLength(1);
    expect([...view.reports.values()].flat().map((r) => r.description)).toEqual(['The lamp stays dark.']);
    expect(s.start().activeClusters()).toHaveLength(3);
    expect(view.clusters[0].reportCount).toBe(1);
  });
});

describe('what the sorting keeps about a report sent with a yes', () => {
  it('is its decision and none of the words the model wrote about it', async () => {
    const h = await createHarness({ config: { maxBatchChars: 200_000 } });
    cleanups.push(() => h.cleanup());
    const id = await h.addItem('cluster_agreed_0123456789abcdef01234567', { title: 'Lamp' });
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { summary: 'summary WORDS', brief: { component: 'WORDS', symptom: 'WORDS', expected: 'WORDS', reproduction: 'WORDS' } }));
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'work', severity: expect.any(String), summary: expect.stringContaining('locked place') });
    expect(JSON.stringify([h.store.get(id), h.store.latestDecisionFor(id)])).not.toContain('WORDS');
  });
});

describe('a report taken back while a sorting run works with it', () => {
  it('is not asked about again, and an answer that was on its way is not kept', async () => {
    const h = await createHarness({ config: { maxBatchChars: 200_000 } });
    cleanups.push(() => h.cleanup());
    const id = await h.addItem('a');
    h.decide.fn = (packets) => { h.notAgreed.add('fb-a-0'); return packets.map((p) => decisionRow(p.clusterId, { summary: 'summary of WORDS' })); };
    expect(await h.service.tick()).toMatchObject({ reason: 'agreed-texts-changed', calls: 1, decided: 0 });
    expect(h.store.get(id)!.state).toBe('untriaged');
    expect(JSON.stringify(h.store.get(id))).not.toContain('WORDS');
  });

  it('is not sent a second time after an unusable answer', async () => {
    const h = await createHarness({ config: { maxBatchChars: 200_000 } });
    cleanups.push(() => h.cleanup());
    await h.addItem('a');
    h.decide.fn = () => { h.notAgreed.add('fb-a-0'); return 'not an answer'; };
    expect((await h.service.tick()).reason).toBe('agreed-texts-changed');
    expect(h.calls).toHaveLength(1);
  });

  it('is not sent for a second opinion', async () => {
    const h = await createHarness({ config: { maxBatchChars: 200_000 } });
    cleanups.push(() => h.cleanup());
    await h.addItem('a', { title: 'Lamp stays dark' });
    await h.service.tick();
    const twin = await h.addItem('b', { title: 'Lamp stays dark again' });
    h.decide.fn = (packets) => { h.notAgreed.add('fb-b-0'); return packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'duplicate', severity: 'high', duplicateOf: p.neighbours[0]?.clusterId ?? null })); };
    h.now.value += 3_600_000;
    await h.service.tick();
    expect(h.secondCalls).toBe(0);
    expect(h.store.get(twin)!.state).toBe('untriaged');
  });

  it('is not graded by the weekly check, which asks nothing more and goes on with the next run', async () => {
    const h = await createHarness({ config: { maxBatchChars: 200_000 } });
    cleanups.push(() => h.cleanup());
    for (const id of ['a', 'b']) await h.addItem(id, { title: `Low value ${id}` });
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'low-value', severity: 'low' }));
    h.second.available = false;
    await h.service.tick();
    h.second.available = true;
    const asked = h.secondCalls;
    h.second.during = () => { h.notAgreed.add('fb-a-0').add('fb-b-0'); };
    h.now.value += 3_600_000;
    expect((await h.service.tick()).reason).toBe('agreed-texts-changed');
    expect(h.secondCalls).toBe(asked + 1);
    expect(h.store.gradeCounts()).toEqual([]);
    expect(h.store.metaJson('grade_sample_progress')).toMatchObject({ done: 0, complete: false });
  });
});

describe('a text whose ninety days are over', () => {
  it('is read until the last moment and not after it, also while it still lies in the folder', () => {
    const s = setup();
    keepAgreedText(s.stateDir, reportNumber('lamp'), 'Lamp', 'Dark.');
    const received = Date.parse(new ReportTextInbox(s.stateDir).kept().texts[0].receivedAt);
    const at = (age: number) => readAgreedTexts(s.stateDir, () => received + age);
    const before = at(REPORT_TEXT_KEEP_MS - 1);
    expect(before.size).toBe(1);
    expect(at(REPORT_TEXT_KEEP_MS).size).toBe(0);
    expect(new ReportTextInbox(s.stateDir).kept().texts).toHaveLength(1);
    // A run that began before the end finds it gone when the answer is there.
    expect(takenBack?.(before, at(REPORT_TEXT_KEEP_MS))).toBe(true);
    expect(takenBack?.(before, at(REPORT_TEXT_KEEP_MS - 1))).toBe(false);
  });
});
