/** Project Momentum S11 window evidence (docs/specs/project-momentum-s11-purpose-review.md §5, §6). */
import { describe, it, expect } from 'vitest';
import { readRotatedSpan, gatherEvidence, readingsFromUnion, type EvidenceSources } from '../../src/core/PurposeEvidence.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const W = { start: 1_000, end: 2_000 };
const rec = (type: string, body: Record<string, unknown>, origin = 'm1', conversationKey = 'momentum:purpose'): MomentumUnionEntry => ({ origin, data: { recordType: type, writerRole: 'server', conversationKey, recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: origin }, body } });
const sources = (over: Partial<EvidenceSources> = {}): EvidenceSources => ({
  mergedPrs: () => [], openPrs: () => [], outgoing: () => [], checks: () => [], lifecycle: () => 'active', machines: () => ['m1'], ...over,
});
const reading = (machineId: string, readAt: number, commits: Array<{ id: string; pushed: boolean; patchId?: string }>, extra: Record<string, unknown> = {}) =>
  rec('purpose-worktree-reading', { machineId, readAt, page: 0, pages: 1, prOpener: false, entries: [{ pathHash: 'a'.repeat(64), conversationKey: KEY, head: commits[0]?.id ?? null, commits, truncated: false, leftOut: 0, ...extra }], at: readAt }, machineId);

describe('S11 rotated sources (§6)', () => {
  const f = (name: string, from: number, to: number, text: string | null) => ({ name, from, to, read: () => text });
  it('S11 case 49: every rotated file the window spans is read; one unreadable file makes it couldn\'t-check, never "no output"', () => {
    expect(readRotatedSpan([f('a', 0, 1_500, 'x'), f('b', 1_500, 3_000, 'y')], W)).toEqual(['x', 'y']);
    expect(readRotatedSpan([f('a', 0, 1_500, null), f('b', 1_500, 3_000, 'y')], W)).toBeNull();
  });
  it('S11 case 50: a coalesced window across two rotations reads all three files; an unreadable middle file is couldn\'t-check', () => {
    const wide = { start: 0, end: 9_000 };
    expect(readRotatedSpan([f('a', 0, 3_000, '1'), f('b', 3_000, 6_000, '2'), f('c', 6_000, 9_000, '3')], wide)).toEqual(['1', '2', '3']);
    expect(readRotatedSpan([f('a', 0, 3_000, '1'), f('b', 3_000, 6_000, null), f('c', 6_000, 9_000, '3')], wide)).toBeNull();
  });
});

describe('S11 gathering evidence (§5, §6)', () => {
  it('S11 case 51: unpushed commits in a reading from a machine without a git checkout of its own appear as in-progress items', () => {
    const e = gatherEvidence([reading('m-mini', 2_500, [{ id: 'abc1234', pushed: false, patchId: 'p1' }])], sources({ machines: () => ['m-mini'] }), KEY, W, 3_000);
    expect(e.inProgress.map((i) => i.source)).toEqual(['worktree-commit']);
    expect(e.truncations).toEqual([]);
  });
  it('S11 case 51 (watermark half): a window ending after the latest reading is incomplete coverage, never stale', () => {
    const e = gatherEvidence([reading('m-mini', 1_500, [])], sources({ machines: () => ['m-mini'] }), KEY, W, 3_000);
    expect(e.truncations[0]).toMatch(/end before the window end/);
  });
  it('S11 case 101 (evidence half): a truncated commit list is incomplete coverage for that worktree', () => {
    const e = gatherEvidence([reading('m1', 2_500, [{ id: 'abc1234', pushed: false }], { truncated: true, leftOut: 300 })], sources(), KEY, W, 3_000);
    expect(e.truncations.some((t) => /truncated/.test(t))).toBe(true);
  });
  it('S11 case 38 and 39: commits already in the previous baseline (same patch id after a rebase) count as nothing new', () => {
    const base = rec('purpose-baseline', { conversationKey: KEY, slotId: 's0', leaseEpoch: 1, prs: [], worktrees: [{ ref: 'wt', head: 'old', commitIds: ['old1'], patchIds: ['p1'] }], at: 500 }, 'm1', KEY);
    const e = gatherEvidence([base, reading('m1', 2_500, [{ id: 'new1', pushed: false, patchId: 'p1' }])], sources(), KEY, W, 3_000);
    expect(e.inProgress).toEqual([]);
  });
  it('S11 case 53: an offline peer whose readings cover the window is judged; a failed reader is couldn\'t-check, never "no session anywhere"', () => {
    const ok = gatherEvidence([reading('m-laptop', 2_500, [])], sources({ machines: () => ['m-laptop'] }), KEY, W, 3_000);
    expect(ok.couldntCheck).toBeNull();
    expect(gatherEvidence([], sources({ outgoing: () => null }), KEY, W, 3_000).couldntCheck).toMatch(/session messages/);
    expect(gatherEvidence([], sources({ mergedPrs: () => null }), KEY, W, 3_000).couldntCheck).toMatch(/merged pull requests/);
  });
  it('a merged PR counts as shipped only when worktree readings credit it to this project; otherwise it is listed unattributed', () => {
    const r = reading('m1', 900, [{ id: 'head123', pushed: false }]);
    const merged = [{ pr: 7, headSha: 'head123', createdAt: 0, mergedAt: 1_500, title: 'ship it' }];
    const e = gatherEvidence([r], sources({ mergedPrs: () => merged, machines: () => [] }), KEY, W, 3_000_000);
    expect(e.shipped.map((s) => s.ref)).toEqual(['pr:7']);
    const other = gatherEvidence([], sources({ mergedPrs: () => merged, machines: () => [] }), KEY, W, 3_000_000);
    expect(other.shipped).toEqual([]);
    expect((other.coverage as { unattributed: number[] }).unattributed).toEqual([7]);
  });
  it('S11 case 40 (evidence half): a session message is in-progress direction only, and Threadline items carry no reply link', () => {
    const e = gatherEvidence([], sources({ outgoing: () => [{ id: '1', at: 1_500, text: 'merged the fix', path: 'telegram-reply' }, { id: '2', at: 1_600, text: 'peer reply', path: 'threadline', replyLink: { requestId: 'cos-1', requester: 'chief-of-staff' } }] }), KEY, W, 3_000);
    expect(e.shipped).toEqual([]);
    expect(e.inProgress.map((i) => i.source)).toEqual(['message', 'threadline']);
    expect(e.inProgress[1].replyLink).toBeNull();
  });
  it('readings whose body machine id differs from the entry origin are ignored', () => {
    const forged = { ...reading('m-a', 2_500, [{ id: 'abc1234', pushed: false }]), origin: 'm-b' };
    expect(readingsFromUnion([forged])).toEqual([]);
  });
});

describe('S11 amendment asks 1 and 3: unknown sources and session reach on the evidence', () => {
  it('S11 case 135: the reach is carried to the verdict and the coverage; a probe that throws reads as not known, never unreachable', () => {
    const e = gatherEvidence([], sources({ sessionMessages: () => [], sessionReach: () => ({ state: 'unreachable', reason: 'its machine m-laptop is marked away' }) }), KEY, W, 3_000);
    expect(e.sessionReach).toEqual({ state: 'unreachable', reason: 'its machine m-laptop is marked away' });
    expect((e.coverage as { sessionReach?: unknown }).sessionReach).toEqual(e.sessionReach);
    const thrown = gatherEvidence([], sources({ sessionMessages: () => [], sessionReach: () => { throw new Error('boom'); } }), KEY, W, 3_000);
    expect(thrown.sessionReach).toEqual({ state: 'unknown', reason: 'probe-failed' });
  });
  it('S11 case 132 (evidence half): an app-bound project\'s topic posts are unknown, not an empty list', () => {
    const e = gatherEvidence([], sources({ sessionMessages: () => [], outgoing: () => ({ unknown: 'an app conversation\'s posts are not read by this review' }) }), 'app:00000000-0000-0000-0000-000000000000', W, 3_000);
    expect(e.couldntCheck).toBeNull();
    expect(e.unknownSources).toEqual(['topic posts (an app conversation\'s posts are not read by this review)']);
  });
});
