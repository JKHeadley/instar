/**
 * The advisory landing-ownership row of scripts/landing-preflight.mjs (r3). It reads NO commit
 * history and grants no authority: it names who can land a PR after a green full run, so a change
 * the hand-off cannot land is flagged before its full run. It never refuses or reports could-not-run.
 */
import { describe, it, expect } from 'vitest';
import { autoMergeState, landingOwnershipRow } from '../../scripts/lib/landing-ownership.mjs';
import { checkLandingOwnership } from '../../scripts/landing-preflight.mjs';

const ME = 'EchoOfDawn';
const OP = 'JKHeadley';
const HEAD = '4ff05739122e4aff0c36de2fc3d6b8c0cced04c2';
const view = (author: string | null, extra: Record<string, unknown> = {}) => ({ author: author ? { login: author } : null, isCrossRepository: false, headRefOid: HEAD, ...extra });
const amOff = (pr = 4481, head = HEAD) => ({ number: pr, headRefOid: head, autoMergeRequest: null });
const amOn = (pr = 4733, head = HEAD) => ({ number: pr, headRefOid: head, autoMergeRequest: { enabledBy: { login: OP }, enabledAt: '2026-12-16T16:44:55Z' } });
const row = (over: Record<string, unknown>) => landingOwnershipRow({ mode: 'pr', pr: 4481, viewer: ME, operator: OP, view: view(OP), autoMerge: amOff(), ...over });

describe('landing ownership r3 (advisory, no commit reads)', () => {
  it('#4481 shape: the operator\'s own PR stays with the operator until Operations verifies it', () => {
    const r = row({});
    expect(r).toMatchObject({ status: 'WARNING', route: 'operator-or-operations' });
    expect(r.detail).toContain(`stays with ${OP}`);
    expect(r.detail).toContain('current-base pass on the pinned head');
    expect(r.detail).toContain('grants nothing');
  });

  it('#4733 shape: automatic merge on, read for this PR at this head: GitHub lands it', () => {
    const r = row({ pr: 4733, autoMerge: amOn(4733) });
    expect(r).toMatchObject({ status: 'OK', route: 'github-automatic' });
    expect(r.detail).toContain(`enabled by ${OP}`);
  });

  it('same account in the same repository: the auto-merger', () => {
    expect(row({ view: view(ME) })).toMatchObject({ status: 'OK', route: 'auto-merger' });
  });

  it('same account from a fork is not the auto-merger route', () => {
    expect(row({ view: view(ME, { isCrossRepository: true }) })).toMatchObject({ status: 'WARNING', route: 'operator' });
  });

  it('an outside author stays with the operator', () => {
    const r = row({ view: view('outsider') });
    expect(r).toMatchObject({ status: 'WARNING', route: 'operator' });
    expect(r.detail).toContain(`stays with ${OP}`);
  });

  it('a fork, even by the operator, stays with the operator', () => {
    expect(row({ view: view(OP, { isCrossRepository: true }) }).route).toBe('operator');
  });

  it('a missing viewer, author or fork field is unknown', () => {
    expect(row({ viewer: null }).route).toBe('unknown');
    expect(row({ viewer: null }).detail).toContain('the account this machine lands as');
    expect(row({ view: null }).route).toBe('unknown');
    expect(row({ view: { author: { login: OP }, headRefOid: HEAD } }).route).toBe('unknown');
  });

  it('a failed, malformed or mismatched optional read is unknown, never off and never on', () => {
    const cases: Array<[unknown, string]> = [
      [null, 'the read failed'],
      [{ number: 4481, headRefOid: HEAD }, 'malformed'],
      [{ number: 4481, headRefOid: HEAD, autoMergeRequest: 'yes' }, 'malformed'],
      [amOn(9999), 'another PR or head'],
      [amOn(4481, 'f'.repeat(40)), 'another PR or head'], // head drift between the two reads
    ];
    for (const [autoMerge, why] of cases) {
      const s = autoMergeState({ pr: 4481, view: view(OP), autoMerge });
      expect(s.on).toBeNull();
      expect(s.words).toContain(why);
      // A mismatched "on" never makes it GitHub-automatic.
      expect(row({ autoMerge }).route).toBe('operator-or-operations');
    }
    // A view without a head cannot bind the optional read.
    expect(autoMergeState({ pr: 4481, view: view(OP, { headRefOid: undefined }), autoMerge: amOn(4481) }).on).toBeNull();
  });

  it('branch mode is not applicable', () => {
    expect(landingOwnershipRow({ mode: 'branch', viewer: ME, view: null }).status).toBe('NOT APPLICABLE');
  });

  it('never refuses and never reports could-not-run, for any input', () => {
    const views = [null, view(ME), view(OP), view('x'), view(OP, { isCrossRepository: true }), { author: {} }, view(ME, { isCrossRepository: true })];
    const reads = [null, amOff(), amOn(4481), amOn(1), { autoMergeRequest: {} }, 'junk'];
    for (const v of views) for (const a of reads) for (const viewer of [ME, null]) for (const operator of [OP, null]) {
      expect(['OK', 'WARNING']).toContain(landingOwnershipRow({ mode: 'pr', pr: 4481, viewer, operator, view: v, autoMerge: a }).status);
    }
  });

  it('the preflight check binds the read for the CLI\'s text PR number and a numeric one alike', () => {
    const ctx = (pr: string | number, autoMerge: unknown) => ({ mode: 'pr', pr, viewer: ME, operator: OP, view: view(OP), autoMerge });
    for (const pr of ['4733', 4733]) {
      expect(checkLandingOwnership(ctx(pr, amOn(4733))).route).toBe('github-automatic');
      const off = checkLandingOwnership(ctx(pr, amOff(4733)));
      expect(off.route).toBe('operator-or-operations');
      expect(off.detail).toContain('is not on for it');
      expect(checkLandingOwnership(ctx(pr, amOn(4734))).detail).toContain('another PR or head');
      expect(checkLandingOwnership(ctx(pr, amOn(4733, 'f'.repeat(40)))).detail).toContain('another PR or head');
    }
    // Text that is not a plain decimal is never coerced into a match.
    expect(checkLandingOwnership(ctx('4733abc', amOn(4733))).detail).toContain('another PR or head');
  });

  it('an array or an object without who or when enabled it is malformed, even at the right number and head', () => {
    for (const bad of [[], {}, { enabledBy: {} }, { enabledBy: { login: '' } }, 'on', 1]) {
      const s = autoMergeState({ pr: 4481, view: view(OP), autoMerge: { number: 4481, headRefOid: HEAD, autoMergeRequest: bad } });
      expect(s.on).toBeNull();
      expect(s.words).toContain('malformed');
      expect(row({ autoMerge: { number: 4481, headRefOid: HEAD, autoMergeRequest: bad } }).route).toBe('operator-or-operations');
    }
  });
});
