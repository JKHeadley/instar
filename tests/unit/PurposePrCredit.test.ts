/**
 * S11 pull request credit from worktree readings (docs/specs/project-momentum-s11-purpose-review.md §6, F16, F21).
 */
import { describe, it, expect } from 'vitest';
import { evaluateLink, linkFreeCredit, creditFor, directCommitCredit, creditMetrics, PR_LINK_WINDOW_MS, type ReadingView, type PrLink } from '../../src/core/PurposePrCredit.js';

const A = 'telegram:100';
const B = 'telegram:200';
const HEAD = 'abc1234';
const MIN = 60_000;
const reading = (machineId: string, readAt: number, rows: Array<[string | null, boolean]>): ReadingView => ({ machineId, readAt, entries: rows.map(([k, pushed]) => ({ conversationKey: k, commits: [{ id: HEAD, pushed }] })) });
const link = (k: string, at: number): PrLink => ({ pr: 7, headSha: HEAD, conversationKey: k, linkedAt: at, machineId: 'm1' });

describe('S11 case 52: pull request credit', () => {
  it('a link backed by the opener’s pre-push reading credits A; a later reading in B and a second link from B change nothing', () => {
    const created = 10 * MIN;
    const readings = [reading('m1', created - 1000, [[A, false]])];
    let st = creditFor({ state: null, headSha: HEAD, links: [link(A, created + 5_000)], readings, prCreatedAt: created, now: created + 6_000 });
    expect(st.credit).toMatchObject({ state: 'credited', conversationKey: A, via: 'link' });
    readings.push(reading('m2', created + 20 * MIN, [[B, false]]));
    st = creditFor({ state: st, headSha: HEAD, links: [link(B, created + 7_000)], readings, prCreatedAt: created, now: created + 30 * MIN });
    expect(st.credit).toMatchObject({ state: 'credited', conversationKey: A });
    expect(st.refusedLinks.map((r) => r.reason)).toEqual(['second-link']);
  });
  it('a plain gh pr create (no link) goes to the earliest bound unpushed reading once the window closes', () => {
    const readings = [reading('m1', 50, [[B, false]]), reading('m2', 10, [[A, false]])];
    expect(linkFreeCredit(HEAD, readings, false, 0)).toEqual({ state: 'pending' });
    expect(linkFreeCredit(HEAD, readings, true, 99)).toMatchObject({ state: 'credited', conversationKey: A, via: 'reading' });
  });
  it('two equal earliest readings bound to different projects leave it unattributed', () => {
    const readings = [reading('m1', 10, [[A, false]]), reading('m2', 10, [[B, false]])];
    expect(linkFreeCredit(HEAD, readings, true, 99)).toMatchObject({ state: 'unattributed', reason: 'tie' });
  });
  it('a link whose head commit appears in no reading bound to its project is not accepted', () => {
    expect(evaluateLink(link(A, 1000), [reading('m1', 500, [[B, false]])], 900, { state: 'pending' })).toEqual({ accepted: false, reason: 'no-bound-unpushed-reading' });
  });
  it('a Project: line or a branch name credits nothing (no reading means unattributed)', () => {
    expect(linkFreeCredit(HEAD, [], true, 1)).toMatchObject({ state: 'unattributed', reason: 'no-qualifying-reading' });
  });
  it('a direct commit to main is credited only through the earliest bound unpushed reading', () => {
    expect(directCommitCredit(HEAD, [reading('m1', 5, [[A, false]])], 9)).toMatchObject({ state: 'credited', conversationKey: A });
    expect(directCommitCredit(HEAD, [reading('m1', 5, [[A, true]])], 9)).toMatchObject({ state: 'unattributed', reason: 'never-seen-unpushed' });
    expect(directCommitCredit(HEAD, [reading('m1', 5, [[null, false]])], 9)).toMatchObject({ state: 'unattributed' });
  });
});

describe('S11 case 99: a late link', () => {
  it('credit settles to A after the window; a link from B 40 minutes later is refused; A within 10 minutes is accepted', () => {
    const created = 100 * MIN;
    const readings = [reading('m1', created - MIN, [[A, false]])];
    let st = creditFor({ state: null, headSha: HEAD, links: [], readings, prCreatedAt: created, now: created + PR_LINK_WINDOW_MS + 1 });
    expect(st.credit).toMatchObject({ state: 'credited', conversationKey: A, via: 'reading' });
    st = creditFor({ state: st, headSha: HEAD, links: [link(B, created + 40 * MIN)], readings, prCreatedAt: created, now: created + 41 * MIN });
    expect(st.credit).toMatchObject({ conversationKey: A });
    expect(st.refusedLinks[0].reason).toBe('already-settled');
    const fresh = creditFor({ state: null, headSha: HEAD, links: [link(A, created + 9 * MIN)], readings, prCreatedAt: created, now: created + 9 * MIN });
    expect(fresh.credit).toMatchObject({ state: 'credited', conversationKey: A, via: 'link' });
    expect(evaluateLink(link(A, created + 11 * MIN), readings, created, { state: 'pending' })).toEqual({ accepted: false, reason: 'outside-window' });
  });
});

describe('S11 case 115: link theft', () => {
  it('B cannot take a commit only A saw unpushed; A’s own link is accepted; a never-unpushed commit is unattributed even with a link', () => {
    const created = 10 * MIN;
    const readings = [reading('m1', created - 1000, [[A, false]])];
    const st = creditFor({ state: null, headSha: HEAD, links: [link(B, created + 1000), link(A, created + 2000)], readings, prCreatedAt: created, now: created + 3000 });
    expect(st.refusedLinks[0]).toMatchObject({ reason: 'no-bound-unpushed-reading' });
    expect(st.credit).toMatchObject({ state: 'credited', conversationKey: A, via: 'link' });
    const pushedOnly = [reading('m1', created - 1000, [[A, true]])];
    const st2 = creditFor({ state: null, headSha: HEAD, links: [link(A, created + 1000)], readings: pushedOnly, prCreatedAt: created, now: created + PR_LINK_WINDOW_MS + 1 });
    expect(st2.credit).toMatchObject({ state: 'unattributed', reason: 'never-seen-unpushed' });
  });
  it('graduation metrics count unattributed and first-seen-already-pushed per machine', () => {
    const m = creditMetrics([{ headSha: HEAD, credit: { state: 'unattributed', reason: 'never-seen-unpushed', settledAt: 1 } }], [reading('m1', 1, [[A, true]])]);
    expect(m.m1).toEqual({ prs: 1, unattributed: 1, firstSeenPushed: 1 });
  });
});
