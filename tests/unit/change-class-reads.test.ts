import { describe, it, expect } from 'vitest';
import { resolveReads } from '../../scripts/lib/change-class.mjs';

const ok = { ownCommits: { complete: true, count: 3 }, commitLookups: { complete: true, maxPrsForOneCommit: 1 }, supersedes: [], inheritedCount: 1, labels: [{ pr: 1, complete: true }] };

describe('order of outcomes (spec §6)', () => {
  it('a rate limit at any step is rate-limited, before every other rule', () => {
    expect(resolveReads({ ...ok, rateLimited: true, ownCommits: { complete: true, count: 999 } }).outcome).toBe('rate-limited');
  });
  it('a partial commit lookup or an unconfirmed Supersedes: target is transient for every route', () => {
    expect(resolveReads({ ...ok, commitLookups: { complete: false } }).outcome).toBe('transient');
    expect(resolveReads({ ...ok, supersedes: [{ pr: 5, status: 'error' }] }).outcome).toBe('transient');
    expect(resolveReads({ ...ok, ownCommits: { complete: false } }).outcome).toBe('transient');
  });
  it('an incomplete read outranks a definite policy fact (both refuse)', () => {
    expect(resolveReads({ ...ok, supersedes: [{ pr: 5, status: 'missing' }, { pr: 6, status: 'error' }] }).outcome).toBe('transient');
  });
  it('more than 50 commits, more than 20 inherited PRs, a missing Supersedes: target: policy', () => {
    expect(resolveReads({ ...ok, ownCommits: { complete: true, count: 51 } }).outcome).toBe('policy');
    expect(resolveReads({ ...ok, inheritedCount: 21 }).outcome).toBe('policy');
    expect(resolveReads({ ...ok, supersedes: [{ pr: 5, status: 'missing' }] })).toMatchObject({ outcome: 'policy', reason: expect.stringMatching(/#5 does not exist/) });
    expect(resolveReads({ ...ok, commitLookups: { complete: true, maxPrsForOneCommit: 101 } }).outcome).toBe('policy');
  });
  it('a challenge found in the pages read settles it, even if another PR read was partial', () => {
    expect(resolveReads({ ...ok, labels: [{ pr: 1, complete: false }, { pr: 2, complete: true, challengedAt: '2026-11-28T10:00:00Z' }] }))
      .toMatchObject({ outcome: 'ok', challenge: 'challenged', challengedOn: 2 });
  });
  it('over the label cap with no challenge: policy naming the PR and the way out', () => {
    expect(resolveReads({ ...ok, labels: [{ pr: 7, complete: true, overCap: true }] }))
      .toMatchObject({ outcome: 'policy', reason: expect.stringMatching(/#7 .*fresh PR without Supersedes/) });
  });
  it('a partial label read on a confirmed set is unknown; a full one with no challenge is none', () => {
    expect(resolveReads({ ...ok, labels: [{ pr: 1, complete: false }] })).toMatchObject({ outcome: 'ok', challenge: 'unknown' });
    expect(resolveReads(ok)).toMatchObject({ outcome: 'ok', challenge: 'none' });
  });
});
