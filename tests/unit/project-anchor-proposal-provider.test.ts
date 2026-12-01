import { describe, expect, it } from 'vitest';
import { createProjectAnchorProposalProvider } from '../../src/core/ProjectAnchorProposalProvider.js';

const source = { conversationKey: 'telegram:1', messageId: '100', at: '2026-11-26T15:00:00Z' };
const other = { ...source, messageId: '101' };
const unverified = { ...source, messageId: '102' };

function provider() {
  return createProjectAnchorProposalProvider({
    readCandidates: () => [
      { projectId: 'first', sources: [source, other, unverified] },
      { projectId: 'second', sources: [other] },
    ],
    readProject: projectId => ({ projectId, projectVersion: 1, conversationKey: 'telegram:1', title: projectId }),
    readVerifiedOwnerText: candidate => candidate.messageId === '102' ? null : `Verified quote ${candidate.messageId}`,
  });
}

describe('project anchor proposal provider', () => {
  it('keeps excluded rows and matches request order even when it differs from the manifest', () => {
    const reader = provider();
    expect(reader.initial().rows[0]?.alternatives).toEqual([{ source: other, purpose: 'Verified quote 101' }]);
    const selection = [
      { projectId: 'second', source: other, included: false },
      { projectId: 'first', source, included: true },
    ];
    const review = reader.refresh(selection);
    expect(review.rows).toMatchObject(selection);
    const projectFields = ({ title, projectVersion, conversationKey }: typeof review.rows[number]) => ({ title, projectVersion, conversationKey });
    expect(review.rows.map(projectFields)).toEqual(reader.initial().rows.reverse().map(projectFields));
    expect(review.rows.map(row => row.purpose)).toEqual(['Verified quote 101', 'Verified quote 100']);
    expect(review.reviewId).not.toBe(reader.refresh([...selection].reverse()).reviewId);
  });

  it('refuses unverified sources and verified sources outside the project’s manifest entry', () => {
    const reader = provider();
    for (const candidate of [unverified, source]) {
      expect(() => reader.refresh([{ projectId: 'second', source: candidate, included: true }]))
        .toThrow('project-anchor-source-unavailable');
    }
  });
});
