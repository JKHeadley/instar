import { describe, it, expect } from 'vitest';
import { flakyListEligibility, normaliseErrorLine, parseFlakyList, type FlakyList } from '../../../src/localVerify/flakyList.js';
import type { FileCounts } from '../../../src/localVerify/laneReport.js';

const NOW = Date.parse('2026-12-13T12:00:00.000Z');
const X = 'tests/unit/x.test.ts';
const entry = (over: Record<string, unknown> = {}) => ({
  file: X, test: 's flaky', line: 'AssertionError: expected 3 to be 4', owner: 'Small Failures',
  added: '2026-12-10T00:00:00.000Z', expires: '2026-12-20T00:00:00.000Z', subjects: ['src/core/Thing.ts'], ...over,
});
const list = (...entries: Array<Record<string, unknown>>): FlakyList => parseFlakyList(JSON.stringify({ entries }), NOW);
const counts = (failed: Array<{ name: string; line: string }>, over: Partial<FileCounts> = {}): FileCounts => ({
  passed: 1, failed: failed.length, skipped: 0, todo: 0, fileLevelFailure: false, duplicateFailedName: false,
  testSetHash: 'c'.repeat(64), failedTests: failed.map((f) => ({ ...f, full: f.line })), ...over,
});

describe('parseFlakyList', () => {
  it('keeps an owned, current entry of at most 14 days', () => {
    expect(list(entry()).entries).toHaveLength(1);
  });
  it.each([
    ['no owner', { owner: ' ' }, 'owner'],
    ['expired', { expires: '2026-12-12T00:00:00.000Z' }, 'expired'],
    ['not yet added', { added: '2026-12-14T00:00:00.000Z', expires: '2026-12-20T00:00:00.000Z' }, 'not yet added'],
    ['longer than 14 days', { added: '2026-12-01T00:00:00.000Z', expires: '2026-12-15T00:00:01.000Z' }, 'longer than 14 days'],
    ['no subject files', { subjects: [] }, 'subjects'],
    ['an absolute subject path', { subjects: ['/etc/passwd'] }, 'subjects'],
    ['a bad date', { added: 'yesterday' }, 'dates'],
  ])('leaves out an entry with %s', (_n, over, reason) => {
    const l = list(entry(over));
    expect(l.entries).toHaveLength(0);
    expect(l.ignored).toEqual([{ index: 0, reason }]);
  });
  it('throws on a document that is not { entries: [...] }', () => {
    expect(() => parseFlakyList('[]', NOW)).toThrow();
    expect(() => parseFlakyList('{"entries": 1}', NOW)).toThrow();
    expect(() => parseFlakyList('not json', NOW)).toThrow();
  });
});

describe('normaliseErrorLine', () => {
  it('ignores digits, temp paths and spacing, keeps the words', () => {
    expect(normaliseErrorLine('Error: ENOTEMPTY, rmdir /private/var/folders/ab/T/lv-tmp-123  after 40ms'))
      .toBe(normaliseErrorLine('Error: ENOTEMPTY, rmdir /tmp/lv-tmp-9 after 7ms'));
    expect(normaliseErrorLine('AssertionError: expected true')).not.toBe(normaliseErrorLine('TypeError: expected true'));
  });
});

describe('flakyListEligibility', () => {
  const changed = new Set(['src/server/Other.ts']);
  it('every failed test matches by name and normalised line: eligible, with three-pass evidence', () => {
    const v = flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 5 to be 6' }]), list(entry()), changed, 20);
    expect(v).toMatchObject({ eligible: true, evidence: [{ test: 's flaky', at: '2026-12-10T00:00:00.000Z', runLog: 'flaky-list', setHash: 'c'.repeat(64) }] });
  });
  it('one more failure that is not listed refuses the whole file', () => {
    const v = flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }, { name: 's other', line: 'Error: x' }]), list(entry()), changed, 20);
    expect(v).toEqual({ eligible: false, reason: 'noListEntry', test: 's other' });
  });
  it('the same name with a different first error line refuses', () => {
    const v = flakyListEligibility(X, counts([{ name: 's flaky', line: 'TypeError: cannot read x' }]), list(entry()), changed, 20);
    expect(v).toEqual({ eligible: false, reason: 'lineDiffers', test: 's flaky' });
  });
  it('a change that edits a subject file refuses', () => {
    const v = flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }]), list(entry()), new Set(['src/core/Thing.ts']), 20);
    expect(v).toEqual({ eligible: false, reason: 'subjectEdited', test: 's flaky' });
  });
  it('a hook or file-level failure is never rescued', () => {
    const v = flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }], { fileLevelFailure: true }), list(entry()), changed, 20);
    expect(v).toEqual({ eligible: false, reason: 'fileLevelFailure' });
  });
  it('an unnamed failure, a duplicate name or an expired entry refuses', () => {
    expect(flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }], { failed: 2 }), list(entry()), changed, 20)).toMatchObject({ eligible: false, reason: 'namedCountMismatch' });
    expect(flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }], { duplicateFailedName: true }), list(entry()), changed, 20)).toMatchObject({ eligible: false, reason: 'duplicateTestName' });
    expect(flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }]), list(entry({ expires: '2026-12-11T00:00:00.000Z' })), changed, 20)).toEqual({ eligible: false, reason: 'noListEntry' });
  });
  it('an entry for another file, or no list, gives nothing', () => {
    expect(flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }]), list(entry({ file: 'tests/unit/y.test.ts' })), changed, 20)).toEqual({ eligible: false, reason: 'noListEntry' });
    expect(flakyListEligibility(X, counts([{ name: 's flaky', line: 'AssertionError: expected 3 to be 4' }]), null, changed, 20)).toEqual({ eligible: false, reason: 'noListEntry' });
  });
});
