/** A model reads only report words whose owner agreed to exactly this. All words here are invented. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { agreedEntry, agreedView, readAgreedTexts } from '../../../src/feedback-factory/agreedReports.js';
import { ReportTextInbox } from '../../../src/threadline/ReportTextInbox.js';
import { REPORT_TEXT_USE } from '../../../src/threadline/ReportTextQuestion.js';
import { REPORT_TEXT_WITHDRAW_OP } from '../../../src/threadline/reportTextWire.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { keepAgreedText, reportNumber } from '../../fixtures/agreedReports.js';

const cleanups: Array<() => void> = [];
afterEach(() => { for (const c of cleanups.splice(0)) c(); });
const stateDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agreed-reports-'));
  cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'agreed-reports.test.ts' }));
  return dir;
};

describe('which report texts a model may read', () => {
  it('only a kept text whose owner agreed to an AI, until it is taken back; one number from two senders is nobody\'s', () => {
    const dir = stateDir();
    const [yes, noAi, back, twice] = ['yes', 'no-ai', 'back', 'twice'].map(reportNumber);
    keepAgreedText(dir, yes, 'Lamp', 'The lamp stays dark.');
    keepAgreedText(dir, noAi, 'Door', 'The door sticks.', { aiMayRead: false });
    const digest = keepAgreedText(dir, back, 'Clock', 'The clock is late.');
    keepAgreedText(dir, twice, 'Chair', 'One leg is short.', { from: 'b'.repeat(32) });
    keepAgreedText(dir, twice, 'Table', 'It wobbles.', { from: 'c'.repeat(32) });
    const numbers = () => [...readAgreedTexts(dir).values()].map((t) => t.reportId).sort();
    expect(numbers()).toEqual([yes, back].sort());
    new ReportTextInbox(dir).take('a'.repeat(32), REPORT_TEXT_WITHDRAW_OP, { reportId: back, digest });
    expect(numbers()).toEqual([yes]);
    expect([...readAgreedTexts(dir).values()][0]).toMatchObject({ title: 'Lamp', text: 'The lamp stays dark.' });
    expect(readAgreedTexts(stateDir()).size).toBe(0);
  });

  it('a yes to another sentence than ours is no yes, whatever it allows', () => {
    const dir = stateDir();
    const [ours, sorting, longer] = ['ours', 'sorting', 'longer'].map(reportNumber);
    keepAgreedText(dir, ours, 'Lamp', 'The lamp stays dark.');
    keepAgreedText(dir, sorting, 'Door', 'The door sticks.', { use: 'An AI reads it to sort it.' });
    keepAgreedText(dir, longer, 'Clock', 'The clock is late.', { use: `${REPORT_TEXT_USE} And more.` });
    expect(new ReportTextInbox(dir).kept().texts.map((t) => t.aiMayRead)).toEqual([true, true, true]);
    expect([...readAgreedTexts(dir).values()].map((t) => t.reportId)).toEqual([ours]);
  });

  it('a record that was changed or cannot be read gives no words, and a folder that cannot be read is an error, not an empty answer', () => {
    const dir = stateDir();
    const folder = new ReportTextInbox(dir).dir;
    const [changed, broken] = ['changed', 'broken'].map(reportNumber);
    keepAgreedText(dir, changed, 'Lamp', 'The lamp stays dark.');
    keepAgreedText(dir, broken, 'Door', 'The door sticks.');
    const file = (id: string) => path.join(folder, `${'a'.repeat(32)}.${id}.json`);
    fs.writeFileSync(file(changed), fs.readFileSync(file(changed), 'utf8').replace('stays dark', 'was never agreed'));
    fs.writeFileSync(file(broken), '{');
    expect(readAgreedTexts(dir).size).toBe(0);
    const other = stateDir();
    fs.mkdirSync(path.dirname(new ReportTextInbox(other).dir), { recursive: true });
    fs.writeFileSync(new ReportTextInbox(other).dir, 'not a folder');
    expect(() => readAgreedTexts(other)).toThrow();
  });

  it('a group speaks in the words of its agreed reports; without one it is not there', () => {
    const report = (feedbackId: string) => ({ feedbackId, title: 'stored heading', description: 'stored words', type: 'bug', agentName: 'somebody' });
    const view = agreedView(
      [{ clusterId: 'mixed', title: 'stored heading', description: 'stored words', reportCount: 2, note: 'stored note' }, { clusterId: 'none', title: 'stored heading', description: '' }],
      new Map([['mixed', [report('fb-1'), report('fb-2')]], ['none', [report('fb-3')]]]),
      new Map([['fb-2', { title: 'Lamp', text: 'The lamp stays dark.' }]]));
    expect(view.clusters.map((c) => [c.clusterId, c.title, c.reportCount])).toEqual([['mixed', 'Lamp', 2]]);
    expect(JSON.stringify([view.clusters, [...view.reports]])).not.toMatch(/stored|somebody/);
  });

  it('an entry belongs to one sender, one report and one exact text', () => {
    const one = { from: 'a'.repeat(32), reportId: reportNumber('one'), digest: '1'.repeat(64) };
    const names = [one, { ...one, from: 'b'.repeat(32) }, { ...one, reportId: reportNumber('two') }, { ...one, digest: '2'.repeat(64) }].map((t) => agreedEntry?.(t));
    expect(new Set(names).size).toBe(4);
    for (const name of names) expect(name).toMatch(/^agreed_[0-9a-f]{24}$/);
    expect(agreedEntry?.({ ...one })).toBe(names[0]);
  });
});
