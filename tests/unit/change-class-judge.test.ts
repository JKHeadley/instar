import { describe, it, expect } from 'vitest';
import { judgeClass, ladderEntryFor } from '../../scripts/lib/change-class.mjs';

const entries = [
  { id: 'foo', flag: { path: 'foo.enabled' }, aliases: [], disposition: 'ladder' },
  { id: 'bar', flag: { path: 'bar.enabled' }, aliases: [], disposition: 'ladder' },
  { id: 'done', flag: { path: 'done.enabled' }, aliases: [], disposition: 'finished' },
];
const measured = (added: string[] = [], left: string[] = []) => ({ status: 'measured', added, left });
const unmeasurable = { status: 'unmeasurable', added: [], left: [] };
const correction = { cls: 'correction' };
const nbc = { cls: 'no-behaviour-change' };
const cap = (...routes: object[]) => ({ cls: 'capability', routes });
const dark = (key: string) => ({ kind: 'dark', key });

describe('the set guard (spec §4)', () => {
  it.each([['correction', correction], ['no-behaviour-change', nbc]])('%s: added, left and unmeasurable each refuse; unchanged passes', (_n, d) => {
    expect(judgeClass({ declaration: d, set: measured(['foo']) }).verdict).toBe('policy');
    expect(judgeClass({ declaration: d, set: measured([], ['old']) }).verdict).toBe('policy');
    expect(judgeClass({ declaration: d, set: unmeasurable }).verdict).toBe('policy');
    expect(judgeClass({ declaration: d, set: measured() }).verdict).toBe('pass');
  });
  it('capability is not refused by the set guard', () => {
    expect(judgeClass({ declaration: cap({ kind: 'not-applicable', reason: 'x' }), set: measured(['foo'], ['old']) }).verdict).toBe('pass');
  });
});

describe('dark: routes (spec §5)', () => {
  it('two keys: both declared passes, either omitted fails', () => {
    expect(judgeClass({ declaration: cap(dark('foo'), dark('bar')), set: measured(['foo', 'bar']), ladderEntries: entries }).verdict).toBe('pass');
    expect(judgeClass({ declaration: cap(dark('foo')), set: measured(['foo', 'bar']), ladderEntries: entries }).verdict).toBe('policy');
  });
  it('a key the set did not gain is refused, whatever else the PR does', () => {
    expect(judgeClass({ declaration: cap(dark('foo')), set: measured([]), ladderEntries: entries }).verdict).toBe('policy');
  });
  it('an entry created as finished, or no entry, is refused', () => {
    expect(judgeClass({ declaration: cap(dark('done')), set: measured(['done']), ladderEntries: entries }).verdict).toBe('policy');
    expect(judgeClass({ declaration: cap(dark('ghost')), set: measured(['ghost']), ladderEntries: entries }).verdict).toBe('policy');
  });
  it('dark: needs a measured set', () => {
    expect(judgeClass({ declaration: cap(dark('foo')), set: unmeasurable, ladderEntries: entries }).verdict).toBe('policy');
  });
  it('matches keys the way the coverage test does (flag path without .enabled, aliases)', () => {
    expect(ladderEntryFor('foo', entries)?.id).toBe('foo');
    expect(ladderEntryFor('x.y', [{ id: 'z', aliases: ['x.y.enabled'], disposition: 'ladder' }])?.id).toBe('z');
  });
});

describe('the challenge (spec §6)', () => {
  it('entry: and not applicable: are refused when challenged', () => {
    expect(judgeClass({ declaration: cap({ kind: 'entry', id: 'foo' }), set: measured(), challenge: 'challenged', ladderEntries: entries }).verdict).toBe('policy');
    expect(judgeClass({ declaration: cap({ kind: 'not-applicable', reason: 'r' }), set: measured(), challenge: 'challenged' }).verdict).toBe('policy');
  });
  it('a challenged correction is refused; a challenged all-dark measured capability with nothing left passes', () => {
    expect(judgeClass({ declaration: correction, set: measured(), challenge: 'challenged' }).verdict).toBe('policy');
    expect(judgeClass({ declaration: cap(dark('foo')), set: measured(['foo']), challenge: 'challenged', ladderEntries: entries }).verdict).toBe('pass');
  });
  it('a challenged PR that leaves a key is refused', () => {
    expect(judgeClass({ declaration: cap(dark('foo')), set: measured(['foo'], ['old']), challenge: 'challenged', ladderEntries: entries }).verdict).toBe('policy');
  });
  it('unknown is transient, except the all-dark measured route with nothing left', () => {
    expect(judgeClass({ declaration: correction, set: measured(), challenge: 'unknown' }).verdict).toBe('transient');
    expect(judgeClass({ declaration: cap({ kind: 'not-applicable', reason: 'r' }), set: measured(), challenge: 'unknown' }).verdict).toBe('transient');
    expect(judgeClass({ declaration: cap(dark('foo')), set: measured(['foo'], ['old']), challenge: 'unknown', ladderEntries: entries }).verdict).toBe('transient');
    expect(judgeClass({ declaration: cap(dark('foo')), set: measured(['foo']), challenge: 'unknown', ladderEntries: entries }).verdict).toBe('pass');
  });
  it('an unchallenged capability with keys left passes (the ladder review governs graduation)', () => {
    expect(judgeClass({ declaration: cap({ kind: 'entry', id: 'foo' }), set: measured([], ['foo']), ladderEntries: entries })).toMatchObject({ verdict: 'pass', rule: expect.stringMatching(/left recorded/) });
    expect(judgeClass({ declaration: cap({ kind: 'entry', id: 'nope' }), set: measured(), ladderEntries: entries }).verdict).toBe('policy');
  });
});
