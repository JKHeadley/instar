import { describe, it, expect } from 'vitest';
import { buildFeedbackReceipt, normalizeReportNumber } from '../../src/core/feedbackReceipt.js';
import type { FeedbackItem } from '../../src/core/types.js';

const ID = 'fb-135e3043-add';
const local = (over: Partial<FeedbackItem> = {}): FeedbackItem => ({
  id: ID, type: 'bug', title: 'The lead does not stay', description: 'Details', agentName: 'agent', instarVersion: '1.3.1944',
  nodeVersion: 'v24.0.0', os: 'darwin arm64', submittedAt: '2026-11-21T09:54:18.000Z', forwarded: false, ...over,
});
const build = (s: Partial<Parameters<typeof buildFeedbackReceipt>[1]>) => buildFeedbackReceipt(ID, { local: null, intake: null, sendingOn: true, allowed: true, fixedIn: null, running: null, ...s });

describe('normalizeReportNumber', () => {
  it.each([['fb-135e3043-add', ID], ['  FB-135E3043-ADD ', ID], ['135e3043-add', ID]])('reads %j', (raw, id) => expect(normalizeReportNumber(raw)).toBe(id));
  it.each(['', '   ', 'fb-', '../secrets', 'fb-1 2', 'fb-a/b', `fb-${'a'.repeat(80)}`, undefined, 7])('refuses %j', (raw) => expect(normalizeReportNumber(raw)).toBeNull());
});

describe('buildFeedbackReceipt', () => {
  it('has no receipt when neither source holds the report', () => expect(build({})).toBeNull());

  it.each([
    ['stored only', { local: local() }, 'stored-here', 'waiting'],
    ['stored, and it may not be sent', { local: local(), allowed: false }, 'stored-here', 'stays-here'],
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

  it.each([
    ['running the fixed version', '1.3.1944', '1.3.1952', '1.3.1952', 'fixed-here'],
    ['running a later one', '1.3.1944', '1.3.1952', '1.3.2471', 'fixed-here'],
    ['installed, not running yet', '1.3.1944', '1.3.1952', '1.3.1951', 'starts-with-restart'],
    ['filed on the fixed version: seen again', '1.3.1952', '1.3.1952', '1.3.2471', 'not-confirmed'],
    ['filed later than the fix', '1.3.2000', '1.3.1952', '1.3.2471', 'not-confirmed'],
    ['no fix declared', '1.3.1944', null, '1.3.2471', 'not-confirmed'],
    ['running version not known', '1.3.1944', '1.3.1952', null, 'not-confirmed'],
    ['filed version not known', '0.0.0', '1.3.1952', '1.3.2471', 'not-confirmed'],
    ['filed version unreadable', 'latest', '1.3.1952', '1.3.2471', 'not-confirmed'],
  ])('fix: %s', (_name, filed, fixedIn, running, state) => {
    expect(build({ intake: { instarVersion: filed }, fixedIn, running })!.fix.state).toBe(state);
  });

  it('names the version of the fix and the version that runs', () => {
    const at = (running: string) => build({ intake: { instarVersion: '1.3.1944' }, fixedIn: '1.3.1952', running })!.fix.text;
    expect(at('1.3.2471')).toBe('Fixed in Instar 1.3.1952, according to its release note. This machine runs 1.3.2471, which includes it.');
    expect(at('1.3.1951')).toBe('Not active here yet. The fix is installed (Instar 1.3.1952, according to its release note) and starts when Instar next restarts. 1.3.1951 is still running.');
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
