import { describe, it, expect } from 'vitest';
import { buildFeedbackReceipt, normalizeReportNumber } from '../../src/core/feedbackReceipt.js';
import type { FeedbackItem } from '../../src/core/types.js';

const ID = 'fb-135e3043-add';
const local = (over: Partial<FeedbackItem> = {}): FeedbackItem => ({
  id: ID, type: 'bug', title: 'The lead does not stay', description: 'Details', agentName: 'agent', instarVersion: '1.3.1944',
  nodeVersion: 'v24.0.0', os: 'darwin arm64', submittedAt: '2026-11-21T09:54:18.000Z', forwarded: false, ...over,
});
const build = (s: Partial<Parameters<typeof buildFeedbackReceipt>[1]>) => buildFeedbackReceipt(ID, { local: null, intake: null, sendingOn: true, ...s });

describe('normalizeReportNumber', () => {
  it.each([['fb-135e3043-add', ID], ['  FB-135E3043-ADD ', ID], ['135e3043-add', ID]])('reads %j', (raw, id) => expect(normalizeReportNumber(raw)).toBe(id));
  it.each(['', '   ', 'fb-', '../secrets', 'fb-1 2', 'fb-a/b', `fb-${'a'.repeat(80)}`, undefined, 7])('refuses %j', (raw) => expect(normalizeReportNumber(raw)).toBeNull());
});

describe('buildFeedbackReceipt', () => {
  it('has no receipt when neither source holds the report', () => expect(build({})).toBeNull());

  it.each([
    ['stored only', { local: local() }, 'stored-here', 'waiting'],
    ['stored, sending switched off', { local: local(), sendingOn: false }, 'stored-here', 'off'],
    ['stored and sent', { local: local({ forwarded: true }) }, 'stored-here', 'sent'],
    ['stored and received', { local: local({ forwarded: true }), intake: { title: 'x' } }, 'stored-here', 'received'],
    // The local list drops old reports: the example report is only in the intake.
    ['only received', { intake: { title: 'x', instarVersion: '1.3.1944' } }, 'not-in-list', 'received'],
  ] as const)('%s', (_name, sources, storage, delivery) => {
    const r = build(sources)!;
    expect(r.storage.state).toBe(storage);
    expect(r.delivery.state).toBe(delivery);
    expect(r.fix).toEqual({ state: 'not-confirmed', text: 'No fix is confirmed for this report.' });
  });

  it('never reads a fix out of the intake status', () => {
    expect(build({ intake: { title: 'x', status: 'resolved', fixedInVersion: '1.3.1952' } as never })!.fix.state).toBe('not-confirmed');
  });

  it('keeps the version the report was filed on, and says null when unknown', () => {
    expect(build({ local: local(), intake: { instarVersion: '1.3.1950' } })!.instarVersion).toBe('1.3.1944');
    expect(build({ local: local({ instarVersion: '0.0.0' }) })!.instarVersion).toBeNull();
    expect(build({ intake: {} })!.instarVersion).toBeNull();
  });

  it('passes on no other field of the report', () => {
    const r = build({ local: local({ context: 'private' }), intake: { sourceIp: '203.0.113.1' } as never })!;
    expect(Object.keys(r).sort()).toEqual(['delivery', 'fix', 'id', 'instarVersion', 'storage', 'submittedAt', 'title']);
  });
});
