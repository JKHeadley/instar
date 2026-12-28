/** The sorting reads nothing a report's owner did not agree to. All words here are invented. */
import { afterEach, describe, expect, it } from 'vitest';
import { FeedbackTriageService, type FeedbackTriageServiceOptions } from '../../../src/feedback-factory/triage/FeedbackTriageService.js';
import { createHarness, decisionRow, setReports, type Harness } from '../../fixtures/feedbackTriageHarness.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const cleanups: Array<() => void> = [];
afterEach(() => { for (const c of cleanups.splice(0)) c(); });
const harness = async (): Promise<Harness> => { const h = await createHarness({ config: { maxBatchChars: 200_000 } }); cleanups.push(() => h.cleanup()); return h; };

describe('the sorting', () => {
  it('sends no word of a report without permission, not as a neighbour either, and leaves its group where it is', async () => {
    const h = await harness();
    const agreed = await h.addItem('a', { title: 'Lamp stays dark', description: 'agreed words' });
    const mixed = await h.addItem('m', { reports: 2, title: 'Lamp stays dark at night', description: 'mixed words' });
    const without = await h.addItem('n', { title: 'Lamp stays dark SEALED-HEADING', description: 'SEALED-WORDS' });
    h.reports.get('m')![0] = { ...h.reports.get('m')![0], title: 'SEALED-HEADING', description: 'SEALED-WORDS' };
    h.clusters.set('m', { ...h.clusters.get('m')!, title: 'SEALED-HEADING', description: 'SEALED-WORDS' });
    h.notAgreed.add('fb-m-0').add('fb-n-0');
    await h.service.tick();
    expect(h.calls.join('\n')).toContain('agreed words');
    expect(h.calls.join('\n')).toContain('mixed words');
    expect(h.calls.join('\n')).not.toContain('SEALED');
    expect([agreed, mixed, without].map((id) => h.store.get(id)!.state)).toEqual(['work', 'work', 'untriaged']);
  });

  it('a permission taken back ends every later reading: the held group stays held and the weekly check passes it over', async () => {
    const h = await harness();
    const id = await h.addItem('a');
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'low-value', severity: 'low' }));
    await h.service.tick();
    expect(h.store.get(id)!.state).toBe('hold');
    const before = [h.calls.length, h.secondCalls];
    h.notAgreed.add('fb-a-0');
    h.now.value += 40 * DAY;
    await h.service.tick();
    expect([h.calls.length, h.secondCalls]).toEqual(before);
    expect(h.store.get(id)!.state).toBe('hold');
  });

  it('reads at most 50 reports a day', async () => {
    const h = await harness();
    for (let i = 0; i < 30; i++) await h.addItem(`c${String(i).padStart(2, '0')}`, { reports: 2 });
    const seen = () => h.store.inState('untriaged').length;
    await h.service.tick();
    expect(seen()).toBe(5);
    h.now.value += 60_000;
    const calls = h.calls.length;
    expect((await h.service.tick()).reason).toBe('report-cap-reached');
    expect(h.calls.length).toBe(calls);
    h.now.value += DAY;
    await h.service.tick();
    expect(seen()).toBe(0);
  });

  it('keeps the limit after a restart, and reads nothing while the approved texts cannot be read', async () => {
    const h = await harness();
    for (let i = 0; i < 26; i++) await h.addItem(`c${String(i).padStart(2, '0')}`, { reports: 2 });
    await h.service.tick();
    const calls = h.calls.length;
    const restarted = (agreedTexts?: () => never) => new FeedbackTriageService({ ...(h.service as unknown as { opts: FeedbackTriageServiceOptions }).opts, ...(agreedTexts ? { agreedTexts } : {}) });
    h.now.value += 60_000;
    expect((await restarted().tick()).reason).toBe('report-cap-reached');
    h.now.value += DAY;
    expect(await restarted(() => { throw new Error('texts unreadable'); }).tick()).toMatchObject({ result: 'degraded', reason: 'texts unreadable', calls: 0 });
    expect(h.calls.length).toBe(calls);
    expect(h.store.inState('untriaged')).toHaveLength(1);
  });

  it('names no group by its number, which holds heading words: not to the sorting, the second opinion or the weekly check', async () => {
    const h = await harness();
    const id = await h.addItem('cluster-sealed-heading', { title: 'Lamp stays dark', description: 'first words' });
    await h.service.tick();
    const twin = await h.addItem('cluster-sealed-twin', { title: 'Lamp stays dark again', description: 'twin words' });
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'duplicate', severity: 'high', duplicateOf: p.neighbours[0]?.clusterId ?? null }));
    h.now.value += HOUR;
    await h.service.tick();
    expect(h.store.get(id)!.state).toBe('work');
    expect(h.store.get(twin)).toMatchObject({ state: 'hold', duplicateOf: 'cluster-sealed-heading' });
    expect(h.secondPrompts).toHaveLength(1);
    h.now.value += 8 * DAY;
    await h.service.tick();
    expect(h.secondPrompts).toHaveLength(2);
    const all = [...h.calls, ...h.secondPrompts].join('\n');
    expect(all).toContain('first words');
    expect(all).toContain('twin words');
    expect(all).not.toMatch(/sealed/i);
  });

  it('one of two permissions taken back: the next reading holds only the words still allowed', async () => {
    const h = await harness();
    const id = await h.addItem('p', { reports: 2, title: 'Lamp stays dark', description: 'taken-back words' });
    h.reports.get('p')![1].description = 'allowed words';
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'hold', reason: 'needs-evidence', summary: 'summary of taken-back words' }));
    await h.service.tick();
    expect(h.calls.join('\n')).toContain('taken-back words');
    const before = h.calls.length;
    h.notAgreed.add('fb-p-0');
    setReports(h, 'p', 3);
    h.now.value += HOUR;
    await h.service.tick();
    expect(h.calls.length).toBe(before + 1);
    expect(h.calls.at(-1)).toContain('allowed words');
    expect(h.calls.at(-1)).not.toContain('taken-back');
    expect(h.store.get(id)!.state).toBe('hold');
  });
});
