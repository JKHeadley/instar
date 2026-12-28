/**
 * The question before one report's words leave: everything is shown first, the tap counts only for what was shown.
 * Every report is invented; "Telegram" and "the relay" are lists.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Mod = typeof import('../../src/threadline/ReportTextQuestion.js');
type Outbox = InstanceType<typeof import('../../src/threadline/ReportTextOutbox.js').ReportTextOutbox>;
const ID = 'fb-0a1b2c3d-4e5', COLLECTOR = 'ab'.repeat(32), HOUR = 3_600_000, DAY = 24 * HOUR;

describe('the question before a report’s words leave', () => {
  let mod: Mod; let all: Set<string>; let dir: string; let outbox: Outbox; let question: InstanceType<Mod['ReportTextQuestion']>;
  let shown: Array<{ text: string; buttons?: Array<{ text: string; data: string }> }>;
  let left: Array<Record<string, unknown>>;
  let report: { title: string; description: string; type: string; instarVersion?: string } | null;
  let reach: number; let clock: number; let blocked: string | null; let now: number;
  const button = (n: number) => shown.at(-1)!.buttons![n].data;

  beforeEach(async () => {
    mod = await import('../../src/threadline/ReportTextQuestion.js');
    const { ReportTextOutbox } = await import('../../src/threadline/ReportTextOutbox.js');
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-question-')); now = Date.parse('2030-01-01T10:00:00.000Z');
    all = new Set(); clock = now; shown = []; left = []; reach = Infinity; blocked = null;
    report = { title: 'An invented title', description: 'An invented wish for a **greener** button.', type: 'feature', instarVersion: '9.8.7' };
    outbox = new ReportTextOutbox({ stateDir: dir, report: (id) => (id === ID ? report : null), maySend: () => true, receiver: () => COLLECTOR, version: '9.9.9', now: () => now });
    outbox.connect((_key, op, body) => { left.push({ op, ...body }); });
    question = new mod.ReportTextQuestion({
      outbox, blocked: () => blocked,
      now: () => (clock += 1_000),
      // As the real way out does: the same text again within minutes does not arrive.
      send: async (text, buttons) => { if (shown.length >= reach || all.has(text)) return false; all.add(text); shown.push({ text, buttons }); return true; },
    });
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/report-text-question.test.ts' }); });

  it('shows the whole text as it is, then names receiver, use, kind and version, and nothing leaves before the tap', async () => {
    expect(await question.ask(ID)).toMatchObject({ asked: true });
    expect(shown).toHaveLength(2);
    expect(shown[0].text).toContain('An invented title\n\nAn invented wish for a **greener** button.');
    expect(shown[0].buttons).toBeUndefined();
    expect(shown[1].text).toContain(mod.REPORT_TEXT_USE);
    for (const part of [ID, '(feature)', '(9.8.7)', '90 days', 'take it back']) expect(shown[1].text).toContain(part);
    expect(shown[1].buttons!.map((b) => b.text)).toEqual(['Send it', 'Don’t send it']);
    for (const b of shown[1].buttons!) expect(Buffer.byteLength(b.data)).toBeLessThanOrEqual(64);
    expect([left, outbox.list()]).toEqual([[], []]);
    expect(question.tap(button(0))).toMatchObject({ done: true, text: expect.stringContaining('I have sent it') });
    expect(left).toMatchObject([{ op: 'report-text', reportId: ID, text: report!.description, use: mod.REPORT_TEXT_USE, aiMayRead: true, type: 'feature', instarVersion: '9.8.7' }]);
    question.tap(button(0));
    expect(left).toHaveLength(1);
  });

  it('a no sends nothing, and the same report can be asked about again', async () => {
    await question.ask(ID);
    expect(question.tap(button(1)).text).toBe('Not sent. It stays here.');
    expect([left, outbox.list()]).toEqual([[], []]);
    expect(await question.ask(ID)).toMatchObject({ asked: true });
  });

  it('a report, a kind or a version that changed after the question sends nothing', async () => {
    await question.ask(ID);
    const yes = button(0), was = { ...report! };
    for (const change of [{ description: 'Other invented words.' }, { title: 'Another title' }, { type: 'bug' }, { instarVersion: '9.8.8' }]) {
      report = { ...was, ...change };
      expect(question.tap(yes).text).toContain('has changed');
    }
    report = null;
    expect(question.tap(yes).text).toContain('can’t find a report');
    expect(question.tap('rt:y:nonsense')).toEqual({ text: 'That button no longer works.', done: true });
    expect([left, outbox.list()]).toEqual([[], []]);
  });

  it('a later try carries the kind and version the owner saw, also when they changed since', async () => {
    await question.ask(ID); question.tap(button(0));
    report = { ...report!, type: 'bug', instarVersion: '9.9.0' };
    now += 6 * HOUR; outbox.tick();
    expect(left).toHaveLength(2);
    expect(left[1]).toEqual(left[0]);
  });

  it('a long report comes in several messages without losing a character, and without the question when a page fails', async () => {
    const long = '\u{1F331}a'.repeat(3_300);
    report = { ...report!, description: long };
    await question.ask(ID);
    const pages = shown.slice(0, -1).map((s) => s.text);
    expect(pages.length).toBeGreaterThan(2);
    for (const p of pages) { expect(p.length).toBeLessThanOrEqual(4_000); expect(p).not.toMatch(/[\uD800-\uDBFF]$/); }
    expect(pages.map((p) => p.slice(p.indexOf(':\n\n') + 3)).join('')).toContain(long);
    expect(pages[0]).toContain(`part 1 of ${pages.length}`);
    shown = []; reach = 1;
    expect(await question.ask(ID)).toEqual({ asked: false, said: expect.stringContaining('nothing was sent') });
    expect(shown).toHaveLength(1);
    expect(shown[0].buttons).toBeUndefined();
  });

  it('does not ask when this machine cannot send, or when the report may not go', async () => {
    blocked = 'Not from here.';
    expect(await question.ask(ID)).toEqual({ asked: false, said: 'Not from here.' });
    blocked = null;
    expect((await question.ask('fb-ffffffff-fff')).said).toContain('can’t find a report');
    report = { ...report!, description: `see ${['ghp', 'EXAMPLE0'.repeat(5)].join('_')}` }; // Put together here: no real key.
    expect((await question.ask(ID)).said).toContain('looks like a key');
    expect(shown).toEqual([]);
  });

  it('looks again at the tap: not connected any more sends nothing and keeps the button; a try that did not leave is not called sent', async () => {
    await question.ask(ID);
    blocked = 'Not from here.';
    expect(question.tap(button(0))).toEqual({ text: 'Not from here.', done: false });
    expect([left, outbox.list()]).toEqual([[], []]);
    blocked = null;
    outbox.connect(() => { throw new Error('gone'); });
    expect(question.tap(button(0)).text).toContain('leaves as soon as it can');
    expect(mod.reportWordsLine(outbox.find(ID)!).text).toContain('have not left yet');
  });

  it('says truthfully how it stands, and tells each end until it arrived, then never again', async () => {
    const ends: string[] = []; let chat: boolean | null = true;
    outbox.onSettled = async (r) => { if (chat === null) throw new Error('no chat'); if (chat) ends.push(mod.reportWordsLine(r).text); return chat; };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const told = () => vi.waitFor(() => expect(outbox.find(ID)!.told).toBe(true));
    const start = () => { const o = outbox.preview(ID, mod.REPORT_TEXT_USE, true); if (typeof o === 'string') throw new Error(o); outbox.approve({ reportId: ID, use: mod.REPORT_TEXT_USE, aiMayRead: true, mark: o.mark }); };
    start();
    const { digest } = left[0];
    expect(mod.reportWordsLine(outbox.find(ID)!).text).toContain('not confirmed it yet');
    const answer = (state: string) => outbox.receipt(COLLECTOR, { reportId: ID, digest, state });
    chat = false; now += 7 * DAY; outbox.tick();
    await new Promise((r) => setImmediate(r));
    expect([ends, outbox.find(ID)!.told]).toEqual([[], undefined]);
    chat = null; outbox.tick();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('told at the next look')));
    warn.mockRestore();
    chat = true; outbox.tick(); outbox.tick(); await told(); outbox.tick();
    answer('kept'); await told(); answer('kept'); outbox.tick();
    outbox.withdraw(ID); answer('withdrawn'); await told(); answer('withdrawn'); outbox.tick();
    expect(ends).toEqual(['I couldn’t confirm that the words arrived. They may have been kept.', 'The words have arrived.', 'The words are taken back, and the deletion is confirmed.']);
    const r = outbox.find(ID)!;
    expect(mod.reportWordsLine({ ...r, state: 'unconfirmed', lastTriedAt: undefined }).text).toContain('nothing left');
    expect(mod.reportWordsLine({ ...r, state: 'stopped' }).text).toContain('may have arrived');
    expect(mod.reportWordsLine({ ...r, state: 'stopped', lastTriedAt: undefined }).text).toContain('were not sent');
  });
});
