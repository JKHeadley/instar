/**
 * S11 amendment ask 2: a project's own open commitments as on-purpose deliverables, and stale ones dropping out
 * (docs/specs/project-momentum-s11-purpose-review.md, "Amendment after PR review").
 */
import { describe, it, expect } from 'vitest';
import { projectCommitments, withOpenCommitments, withoutCommitments, type CommitmentView } from '../../src/core/PurposeCommitments.js';
import type { PurposeFacts } from '../../src/core/PurposeReviewService.js';

const KEY = 'telegram:141868';
const NOW = Date.parse('2026-11-29T22:00:00Z');
const c = (id: string, over: Partial<CommitmentView> = {}): CommitmentView => ({ id, status: 'pending', agentResponse: `do ${id}`, topicId: 141868, ...over });
const facts = (over: Partial<PurposeFacts> = {}): PurposeFacts => ({ couldntCheck: null, recordRef: 'a'.repeat(64), revision: 1, direction: [], deliverables: [], access: { kind: 'all-bearers' }, ...over });

describe('S11 amendment ask 2: which commitments are the project\'s own', () => {
  it('only open commitments bound to the project\'s own conversation count; closed, expired and other projects\' drop out', () => {
    const list = [
      c('CMT-087'),
      c('CMT-088', { status: 'delivered' }), c('CMT-089', { status: 'withdrawn' }), c('CMT-090', { status: 'expired' }),
      c('CMT-091', { expiresAt: '2026-11-29T21:00:00Z' }),
      c('CMT-092', { topicId: 150026 }),
      c('CMT-093', { sourceConversationKey: 'telegram:150026' }), // its source conversation wins over the topic id
      c('CMT-094', { topicId: undefined, sourceConversationKey: KEY, status: 'violated' }),
    ];
    expect(projectCommitments(list, KEY, NOW).map((x) => x.id)).toEqual(['CMT-087', 'CMT-094']);
    expect(projectCommitments(list, 'app:00000000-0000-0000-0000-000000000000', NOW)).toEqual([]);
  });
  it('the commitment text goes through the scrubber', () => {
    expect(projectCommitments([c('CMT-087', { agentResponse: 'key sk-live-123' })], KEY, NOW, (t) => t.replace(/sk-live-\S+/, '[secret]'))[0].what).toBe('key [secret]');
  });
});

describe('S11 amendment ask 2: stale commitments never ride on cached facts', () => {
  it('a commitment closed since the last slot drops out even when the list goes empty', () => {
    const cached = withOpenCommitments(facts(), [{ id: 'CMT-087', what: 'feeder fix' }]);
    expect(cached.commitments).toEqual([{ id: 'cmt:CMT-087', what: 'feeder fix' }]);
    // The builder can hand back the cached record unchanged; the fresh (empty) list replaces what it carried.
    expect(withOpenCommitments(cached, []).commitments).toEqual([]);
    expect(withoutCommitments(cached)).not.toHaveProperty('commitments');
  });
  it('an unknown read clears the list and carries its reason; the next readable read clears the marker (case 140)', () => {
    const cached = withOpenCommitments(facts(), [{ id: 'CMT-087', what: 'feeder fix' }]);
    const unknown = withOpenCommitments(cached, { unknown: 'commitment tracker unreadable' });
    expect(unknown).not.toHaveProperty('commitments');
    expect(unknown.commitmentsUnknown).toBe('commitment tracker unreadable');
    // The cache never holds the marker either: it is read fresh every slot, like the list.
    expect(withoutCommitments(unknown)).not.toHaveProperty('commitmentsUnknown');
    const readable = withOpenCommitments(unknown, []);
    expect(readable.commitments).toEqual([]);
    expect(readable).not.toHaveProperty('commitmentsUnknown');
  });
});
