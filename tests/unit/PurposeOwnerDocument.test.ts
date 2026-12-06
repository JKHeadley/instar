/** Project Momentum S11 owner and shadow documents (docs/specs/project-momentum-s11-purpose-review.md §10, §5, F8). */
import { describe, it, expect } from 'vitest';
import { ownerDocumentExtension, buildOwnerDocument, verdictSentence, pairedRunActive, plain } from '../../src/core/PurposeOwnerDocument.js';
import type { PurposePassContext, PurposeProjectResult } from '../../src/core/PurposeReviewService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { SlotPlan } from '../../src/core/PurposeSchedule.js';

const A = 'telegram:1'; const B = 'telegram:2';
const OPEN = { kind: 'all-bearers' }; const PRIVATE = { kind: 'restricted', sources: ['app:x'] };
const slot: SlotPlan = { slotId: 'daily-20261129', kind: 'daily', scheduledAt: 1, windowStart: 0, windowEnd: 1, timezone: 'America/Los_Angeles', folderDate: '20261129' };
const rec = (type: string, conversationKey: string, body: Record<string, unknown>): MomentumUnionEntry => ({ origin: 'm', data: { recordType: type, writerRole: 'server', conversationKey, recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm' }, body } });
function result(key: string, verdict: string, over: Partial<PurposeProjectResult['outcome']> = {}, access: Record<string, unknown> = OPEN): PurposeProjectResult {
  return {
    slot, key, verdictRef: 'v', reviewerNote: 'run `rm -rf /tmp/x` in session echo-foo',
    facts: { couldntCheck: null, recordRef: 'r', revision: 1, direction: [{ messageId: '149878', text: 'make it a built-in standing project', verified: true, access }], deliverables: [], access },
    evidence: { couldntCheck: null, shipped: [], inProgress: [], earlierContext: [], truncations: [], coverage: { unattributed: [] }, lifecycle: 'active', baseline: { prs: [], worktrees: [] }, inputChars: 0 },
    outcome: { verdict: verdict as never, couldntCheck: null, held: [verdict], supportOnly: false, items: [], ...over },
  };
}
const titles: Record<string, string> = { [A]: 'Scaling the Test Line', [B]: 'Private Work' };
const base = { ownersFor: () => ['owner-1'], mayRead: (_o: string, acc: unknown) => (acc as { kind?: string }).kind === 'all-bearers', titleOf: (k: string) => titles[k] ?? null };

describe('S11 owner document (§10)', () => {
  it('S11 case 47: a report never includes a project its reader has no share for, nor anything from a source they cannot read', () => {
    const doc = buildOwnerDocument({ ...base, owner: 'teammate', ownersFor: (k) => (k === A ? ['owner-1', 'teammate'] : ['owner-1']), slot, results: [result(A, 'aligned'), result(B, 'drifted')], entries: [], slotVerdicts: [] })!;
    expect(doc.markdown).toContain('Scaling the Test Line');
    expect(doc.markdown).not.toContain('Private Work');
    const hidden = buildOwnerDocument({ ...base, owner: 'owner-1', slot, results: [result(B, 'drifted', {}, PRIVATE)], entries: [], slotVerdicts: [] });
    expect(hidden).toBeNull(); // no placeholder, no date, no count
  });

  it('S11 case 78: the document carries no decision ask, no commands, paths or session names; during the paired run it goes to Project Alignment', async () => {
    const published: Array<{ owner: string; title: string; markdown: string }> = []; const notices: string[] = [];
    const held = rec('purpose-held-decision', A, { conversationKey: A, decisionId: 'd1', leaseEpoch: 1, action: 'close', targets: [A], cardId: 'c1', at: 1 });
    const ext = ownerDocumentExtension({ ...base, publishDoc: (i) => { published.push(i); return { ok: true }; }, shadowRecipient: () => 'project-alignment', notify: (_c, t) => notices.push(t) });
    const ctx = { epoch: 1, mode: 'observe', now: 1, entries: [held], write: () => ({ outcome: 'emitted' }), ask: async () => ({ kind: 'refused', why: 'error' }), registry: [] } as unknown as PurposePassContext;
    await ext.afterSlot!(ctx, slot, [result(A, 'drifted')]);
    expect(published).toHaveLength(1);
    expect(published[0].owner).toBe('project-alignment');
    const md = published[0].markdown;
    expect(md).toContain('Nothing here needs an answer');
    expect(md).toContain('waiting on its own card (close)');
    expect(md).not.toMatch(/\?\s*$/m); // no question to the owner
    expect(md).not.toMatch(/rm -rf|\/tmp|echo-foo|`/);
    expect(notices).toEqual([]); // the shadow document is not announced in the owner's feed
    // After cutover the owner gets it and the feed gets one summary.
    const cut = rec('momentum-state', 'momentum:agent', { kind: 'cutover', mode: 'builtin', at: '2026-12-01T00:00:00Z', lastDailySlot: 'daily-20261130' });
    published.length = 0;
    await ext.afterSlot!({ ...ctx, entries: [cut] }, slot, [result(A, 'aligned')]);
    expect(published[0].owner).toBe('owner-1');
    expect(notices[0]).toMatch(/purpose review is ready: 1 project on purpose, 0 drifting/);
    expect(pairedRunActive([cut])).toBe(false);
  });

  it('S11 case 11 (document half): a day where every project is couldn\'t-check says so and that yesterday is still read', () => {
    const v = { conversationKey: A, slotId: slot.slotId, verdict: 'couldnt-check', access: OPEN };
    const doc = buildOwnerDocument({ ...base, owner: 'owner-1', slot, results: [], entries: [], slotVerdicts: [v] })!;
    expect(doc.markdown).toContain('could not judge any project');
    expect(doc.markdown).toContain('more than 36 hours old');
  });

  it('S11 case 35 (document half): a routed requester finding names the Chief of Staff', () => {
    const items = [{ ref: 'm1', kind: 'in-progress' as const, source: 'message' as const, class: 'side-quest' as const, requestedBy: 'chief-of-staff' }];
    const doc = buildOwnerDocument({ ...base, owner: 'owner-1', slot, results: [result(A, 'drifted', { items, held: ['drifted'] })], entries: [], slotVerdicts: [] })!;
    expect(doc.markdown).toContain('Requests from the Chief of Staff pulled this project off its purpose');
  });

  it('S11 case 93 and case 123 (wording): drifted though some on-purpose work shipped; only support work shipped', () => {
    expect(verdictSentence('drifted', ['drifted', 'partly'], false)).toBe('Drifting, though some on-purpose work shipped.');
    expect(verdictSentence('aligned', ['aligned'], true)).toBe('On purpose. Only support work shipped.');
  });

  it('a trend against yesterday and unattributed work are listed', () => {
    const prev = rec('purpose-verdict', A, { conversationKey: A, slotId: 'daily-20261128', verdict: 'aligned', items: [], access: OPEN });
    const r = result(A, 'drifted', { items: [{ ref: 'm', kind: 'in-progress', source: 'message', class: 'side-quest' }] });
    (r.evidence.coverage as { unattributed: number[] }).unattributed = [4120];
    const md = buildOwnerDocument({ ...base, owner: 'owner-1', slot, results: [r], entries: [prev], slotVerdicts: [] })!.markdown;
    expect(md).toContain('This is worse than yesterday.');
    expect(md).toContain('1 merged change in this period could not be credited to any project.');
  });

  it('plain(): strips commands, paths and code marks', () => {
    expect(plain('see `x` at /Users/a/b.ts and run git push now')).toBe('see x at and run now');
  });

  it('S11 case 140 (document half): with commitments unknown, a partly slot names no requester and reports no worsening or growth; readable commitments still do', () => {
    const items = [
      { ref: 'pr:1', kind: 'shipped' as const, source: 'merged-pr' as const, class: 'serves-purpose' as const },
      { ref: 'm1', kind: 'in-progress' as const, source: 'message' as const, class: 'side-quest' as const, requestedBy: 'chief-of-staff' },
      { ref: 'm2', kind: 'in-progress' as const, source: 'message' as const, class: 'side-quest' as const, requestedBy: 'chief-of-staff' },
    ];
    const prev = rec('purpose-verdict', A, { conversationKey: A, slotId: 'daily-20261128', verdict: 'aligned', items: [], access: OPEN });
    const doc = (held: string[]) => buildOwnerDocument({ ...base, owner: 'owner-1', slot, results: [result(A, 'partly', { items, held })], entries: [prev], slotVerdicts: [] })!.markdown;
    const unknown = doc(['drifted-unconfirmed', 'partly', 'commitments-unknown']);
    expect(unknown).not.toContain('pulled this project off its purpose');
    expect(unknown).not.toContain('This is worse than yesterday.');
    expect(unknown).not.toContain('Side work grew since yesterday.');
    // Positive control: the same slot with its commitments read routes the finding and reports the trend.
    const known = doc(['partly']);
    expect(known).toContain('Requests from the Chief of Staff pulled this project off its purpose');
    expect(known).toContain('This is worse than yesterday.');
    expect(known).toContain('Side work grew since yesterday.');
  });
});
