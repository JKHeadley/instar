/**
 * S11 result files (docs/specs/project-momentum-s11-purpose-review.md §7), checked against the UNCHANGED S8 reader.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  renderFolder, publishFolder, mapRating, folderDateFor, folderNameFor, renderReady, trimToFit, RESULT_FILE_MAX_BYTES,
  QUOTE_WITHHELD_TEXT, type RenderProject, type RatingInput,
} from '../../src/core/PurposeResultRenderer.js';
import { readPurposeReview, reviewConcern, PURPOSE_REVIEW_MAX_AGE_MS } from '../../src/core/MomentumPurposeReview.js';
import { highestEpochWins } from '../../src/core/PurposeReviewRecords.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-render-'));
const R0: RatingInput = { verdict: 'aligned', registry: 'active', mergedInto: null, stallStanding: false, blockerOnIntended: false, onPurposeInProgress: false, confirmedDeliverableNotPastDate: false };
const COS = 'telegram:141385';
function project(slug: string, topic: number, over: Partial<RenderProject> = {}): RenderProject {
  const key = `telegram:${topic}`;
  return {
    conversationKey: key, slug, title: slug, verdict: 'aligned', verdictWhy: 'shipped on-purpose work', rating: { ...R0 },
    quotes: [{ kind: 'origin', messageId: 100 + topic, date: '2026-11-20', text: 'Build the thing for real.', verified: true, sourceTopicId: topic, sourceConversationKey: key }],
    deliverables: [{ what: 'ship part one', proposedDate: '2026-12-01', confirmed: true, targetDate: '2026-12-01', open: true }],
    access: { kind: 'all-bearers', sources: [key] }, recordRef: 'r'.repeat(64), verdictRef: `v-${slug}`, leaseEpoch: 7, ...over,
  };
}
const NOW = Date.parse('2026-11-30T06:00:00Z');
const completedAt = Date.parse('2026-11-30T05:10:00Z');

describe('S11 result folder', () => {
  it('S11 case 1: a published folder maps every project to its own conversation with rating, verdict and next deliverable', () => {
    const dir = tmp();
    const r = renderFolder({ slotId: 's', projects: [project('alpha', 111), project('beta', 222, { verdict: 'drifted', verdictWhy: 'side quests' })] });
    expect(publishFolder(dir, '20261129', r, completedAt).outcome).toBe('published');
    const rev = readPurposeReview(dir, NOW)!;
    expect(rev.folder).toBe('alignment-20261129');
    expect(rev.results.get('telegram:111')).toMatchObject({ id: 'alpha', rating: 'on-goal', verdict: 'aligned', nextDeliverable: { what: 'ship part one', date: '2026-12-01' } });
    expect(rev.results.get('telegram:222')).toMatchObject({ id: 'beta', rating: 'drifting', verdict: 'drifted' });
  });

  it('S11 case 2: each rating comes from its inputs in the stated order', () => {
    expect(mapRating({ ...R0, registry: 'closed', verdict: 'drifted' })).toBe('closed');
    expect(mapRating({ ...R0, mergedInto: 'telegram:9', verdict: 'drifted' })).toBe('merged');
    expect(mapRating({ ...R0, verdict: 'finished', stallStanding: true })).toBe('finished');
    expect(mapRating({ ...R0, registry: 'paused', verdict: 'drifted' })).toBe('paused');
    expect(mapRating({ ...R0, verdict: 'drifted', stallStanding: true })).toBe('drifting');
    expect(mapRating({ ...R0, verdict: 'aligned', stallStanding: true })).toBe('stalled');
    expect(mapRating({ ...R0, verdict: 'aligned', blockerOnIntended: true })).toBe('blocked');
    expect(mapRating({ ...R0, verdict: 'partly' })).toBe('on-goal');
    expect(mapRating({ ...R0, verdict: 'no-delivery-observed', onPurposeInProgress: true, confirmedDeliverableNotPastDate: true })).toBe('on-goal');
    expect(mapRating({ ...R0, verdict: 'no-delivery-observed', onPurposeInProgress: true, confirmedDeliverableNotPastDate: false })).toBe('unconfirmed');
    expect(mapRating({ ...R0, verdict: 'not-started' })).toBe('unconfirmed');
    expect(mapRating({ ...R0, verdict: 'couldnt-check', registry: 'closed' })).toBeNull();
  });

  it('S11 case 3: a couldn\'t-check project has no file and the reader reports no review for it', () => {
    const dir = tmp();
    const r = renderFolder({ slotId: 's', projects: [project('alpha', 111), project('gamma', 333, { verdict: 'couldnt-check' })] });
    expect(r.omissions).toEqual([{ conversationKey: 'telegram:333', slug: 'gamma', reason: 'couldnt-check' }]);
    publishFolder(dir, '20261129', r, completedAt);
    const rev = readPurposeReview(dir, NOW)!;
    expect(rev.results.has('telegram:333')).toBe(false);
    expect(rev.results.has('telegram:111')).toBe(true);
  });

  it('S11 case 4: two projects sharing one topic get neither file, both recorded', () => {
    const r = renderFolder({ slotId: 's', projects: [project('alpha', 111), project('alpha-two', 111)] });
    expect(r.files).toHaveLength(0);
    expect(r.omissions.map((o) => o.reason)).toEqual(['couldnt-check (shared conversation)', 'couldnt-check (shared conversation)']);
  });

  it('S11 case 5: an oversize file is trimmed in order and still read; verdict fields unchanged', () => {
    const dir = tmp();
    const big = 'x'.repeat(2_000);
    const items = Array.from({ length: 400 }, (_, i) => ({ ref: `pr:${i}`, class: 'side-quest', excerpt: big }));
    const p = project('alpha', 111, { verdict: 'partly', inProgress: items, shipped: items.slice(0, 50), sourcesSearched: [big, big], gaps: [big] });
    const r = renderFolder({ slotId: 's', projects: [p] });
    const content = r.files[0].content;
    expect(Buffer.byteLength(content)).toBeLessThanOrEqual(RESULT_FILE_MAX_BYTES);
    const f = JSON.parse(content);
    expect(f).toMatchObject({ id: 'alpha', rating: 'on-goal', verdict: 'partly', verdictWhy: 'shipped on-purpose work', nextDeliverable: { what: 'ship part one', date: '2026-12-01' }, trimmed: true });
    expect(f.sourcesSearched).toBeUndefined();
    expect(f.inProgress[0]).toEqual({ ref: 'pr:0', class: 'side-quest' });
    publishFolder(dir, '20261129', r, completedAt);
    expect(readPurposeReview(dir, NOW)!.results.get('telegram:111')?.rating).toBe('on-goal');
    // the change-quote step keeps the latest per conversation
    const t = trimToFit({ id: 'a', rating: 'on-goal', verdict: 'aligned', verdictWhy: 'w', nextDeliverable: null, purposeQuotes: [
      { kind: 'origin', text: 'o', topicId: 1 }, { kind: 'change', date: '2026-11-01', text: big, sourceConversationKey: COS, messageId: 1 }, { kind: 'change', date: '2026-11-02', text: big, sourceConversationKey: COS, messageId: 2 },
    ] }, 3_000);
    expect(t.purposeQuotes).toMatchObject([{ kind: 'origin', topicId: 1 }, { kind: 'change', messageId: 1 }, { kind: 'change', messageId: 2, text: big }]);
    expect((t.purposeQuotes as Array<Record<string, unknown>>)[1].text).toBeUndefined();
  });

  it('S11 case 6: an app-bound project carries no topicId and the reader skips it without error', () => {
    const dir = tmp();
    const key = 'app:11111111-2222-3333-4444-555555555555';
    const p = project('appy', 1, { conversationKey: key, quotes: [{ kind: 'origin', messageId: 'm1', date: '2026-11-20', text: 'Build it now please.', verified: true, sourceTopicId: null, sourceConversationKey: key }] });
    const r = renderFolder({ slotId: 's', projects: [p, project('alpha', 111)] });
    const f = JSON.parse(r.files.find((x) => x.name === 'appy.json')!.content);
    expect(f.conversationKey).toBe(key);
    expect(f.purposeQuotes.every((q: Record<string, unknown>) => q.topicId === undefined)).toBe(true);
    publishFolder(dir, '20261129', r, completedAt);
    const rev = readPurposeReview(dir, NOW)!;
    expect([...rev.results.keys()]).toEqual(['telegram:111']);
  });

  it('S11 case 7: origin quotes in the Chief of Staff topic still map to each project\'s own topic, without collisions', () => {
    const dir = tmp();
    const cosQuote = (id: number) => [{ kind: 'origin' as const, messageId: id, date: '2026-11-20', text: 'This project should do its work.', verified: true, sourceTopicId: 141385, sourceConversationKey: COS }];
    const r = renderFolder({ slotId: 's', projects: [project('alpha', 111, { quotes: cosQuote(1) }), project('beta', 222, { quotes: cosQuote(2) })] });
    publishFolder(dir, '20261129', r, completedAt);
    const rev = readPurposeReview(dir, NOW)!;
    expect([...rev.results.keys()].sort()).toEqual(['telegram:111', 'telegram:222']);
    const f = JSON.parse(r.files[0].content);
    expect(f.purposeQuotes[0]).toMatchObject({ topicId: 111, sourceTopicId: 141385 });
  });

  it('S11 case 8: a withheld origin quote keeps its placeholder first entry and still maps through the binding', () => {
    const dir = tmp();
    const p = project('alpha', 111, { quotes: [
      { kind: 'change', messageId: 2, date: '2026-11-21', text: 'Later change from another topic.', verified: true, sourceTopicId: 999, sourceConversationKey: 'telegram:999' },
      { kind: 'origin', messageId: 1, date: '2026-11-20', text: 'bad', verified: false, sourceTopicId: 141385, sourceConversationKey: COS },
    ] });
    const r = renderFolder({ slotId: 's', projects: [p] });
    const f = JSON.parse(r.files[0].content);
    expect(f.purposeQuotes[0]).toMatchObject({ kind: 'origin', text: QUOTE_WITHHELD_TEXT, topicId: 111 });
    expect(f.purposeQuotes[1].topicId).toBeUndefined();
    expect(f.quotesWithheld).toBe(1);
    publishFolder(dir, '20261129', r, completedAt);
    expect([...readPurposeReview(dir, NOW)!.results.keys()]).toEqual(['telegram:111']);
  });

  it('S11 case 9: two machines publish byte-identical folders; a lower epoch is refused', () => {
    const projects = [project('alpha', 111), project('beta', 222)];
    const a = tmp(); const b = tmp();
    publishFolder(a, '20261129', renderFolder({ slotId: 's', projects }), completedAt);
    publishFolder(b, '20261129', renderFolder({ slotId: 's', projects: [...projects].reverse() }), completedAt);
    for (const name of ['alpha.json', 'beta.json']) {
      const fa = path.join(a, 'alignment-20261129', name); const fb = path.join(b, 'alignment-20261129', name);
      expect(fs.readFileSync(fa, 'utf8')).toBe(fs.readFileSync(fb, 'utf8'));
      expect(fs.statSync(fa).mtimeMs).toBe(fs.statSync(fb).mtimeMs);
      expect(Math.round(fs.statSync(fa).mtimeMs)).toBe(completedAt);
    }
    const kept = highestEpochWins([{ k: 'telegram:111', leaseEpoch: 8, v: 'new' }, { k: 'telegram:111', leaseEpoch: 7, v: 'old' }], (r) => r.k);
    expect(kept.get('telegram:111')?.v).toBe('new');
  });

  it('S11 case 10: a published folder is never changed by a later render (window checks never touch it)', () => {
    const dir = tmp();
    publishFolder(dir, '20261129', renderFolder({ slotId: 's', projects: [project('alpha', 111)] }), completedAt);
    const before = fs.readFileSync(path.join(dir, 'alignment-20261129', 'alpha.json'), 'utf8');
    const again = publishFolder(dir, '20261129', renderFolder({ slotId: 's', projects: [project('alpha', 111, { verdict: 'drifted' })] }), completedAt + 1);
    expect(again.outcome).toBe('already-published');
    expect(fs.readFileSync(path.join(dir, 'alignment-20261129', 'alpha.json'), 'utf8')).toBe(before);
  });

  it('S11 case 11: an all-couldn\'t-check day publishes the status marker only; the reader falls back, then ages out', () => {
    const dir = tmp();
    const yesterday = Date.parse('2026-11-29T05:10:00Z');
    publishFolder(dir, '20261128', renderFolder({ slotId: 'y', projects: [project('alpha', 111)] }), yesterday);
    const r = renderFolder({ slotId: 't', projects: [project('alpha', 111, { verdict: 'couldnt-check' }), project('beta', 222, { verdict: 'couldnt-check' })] });
    expect(r.files).toHaveLength(0);
    expect(JSON.parse(r.statusMarker!.content)).toMatchObject({ allCouldntCheck: true, resultFiles: 0 });
    publishFolder(dir, '20261129', r, completedAt);
    expect(fs.existsSync(path.join(dir, 'alignment-20261129', 'status.json'))).toBe(true);
    expect(readPurposeReview(dir, NOW)!.folder).toBe('alignment-20261128');
    expect(readPurposeReview(dir, yesterday + PURPOSE_REVIEW_MAX_AGE_MS + 1)).toBeNull();
  });

  it('S11 case 12: an unconfirmed deliverable has date null; its proposed date stays in deliverables[]', () => {
    const dir = tmp();
    const p = project('alpha', 111, { verdict: 'no-delivery-observed', deliverables: [{ what: 'first step', proposedDate: '2026-11-01', confirmed: false, targetDate: null, open: true }] });
    const r = renderFolder({ slotId: 's', projects: [p] });
    const f = JSON.parse(r.files[0].content);
    expect(f.nextDeliverable).toEqual({ what: 'first step', date: null });
    expect(f.deliverables[0].proposedDate).toBe('2026-11-01');
    publishFolder(dir, '20261129', r, completedAt);
    const res = readPurposeReview(dir, NOW)!.results.get('telegram:111')!;
    expect(reviewConcern(res, '2026-11-30')).toBeNull();
  });

  it('S11 case 17: consecutive evenings and a late finish keep the scheduled date', () => {
    const tz = 'America/Los_Angeles';
    expect(folderNameFor(folderDateFor(Date.parse('2026-11-29T05:00:00Z'), tz))).toBe('alignment-20261128'); // 21:00 PT 28 Nov
    expect(folderNameFor(folderDateFor(Date.parse('2026-11-30T05:00:00Z'), tz))).toBe('alignment-20261129'); // 21:00 PT 29 Nov
    const dir = tmp();
    const lateFinish = Date.parse('2026-11-30T08:40:00Z'); // 00:40 PT 30 Nov
    publishFolder(dir, folderDateFor(Date.parse('2026-11-30T05:00:00Z'), tz), renderFolder({ slotId: 's', projects: [project('alpha', 111)] }), lateFinish);
    expect(fs.readdirSync(dir).filter((d) => d.startsWith('alignment-'))).toEqual(['alignment-20261129']);
  });

  it('S11 case 18: a missing page holds the publish until it arrives', () => {
    const base = { acceptedFinal: true, manifestHeld: true, verdictRefs: ['v1'], heldVerdicts: new Set(['v1']), pageHashes: ['p1', 'p2'] };
    expect(renderReady({ ...base, heldPages: new Set(['p1']) })).toEqual({ ready: false, missing: ['page:p2'] });
    expect(renderReady({ ...base, heldPages: new Set(['p1', 'p2']) }).ready).toBe(true);
    expect(renderReady({ ...base, acceptedFinal: false, heldPages: new Set(['p1', 'p2']) }).ready).toBe(false);
  });

  it('S11 case 100: a repeated date after a zone change never writes a second folder', () => {
    const dir = tmp();
    publishFolder(dir, '20261129', renderFolder({ slotId: 'a', projects: [project('alpha', 111)] }), completedAt);
    const before = fs.readFileSync(path.join(dir, 'alignment-20261129', 'alpha.json'), 'utf8');
    expect(publishFolder(dir, '20261129', renderFolder({ slotId: 'b', projects: [project('beta', 222)] }), completedAt + 5).outcome).toBe('already-published');
    expect(fs.readdirSync(path.join(dir, 'alignment-20261129'))).toEqual(['alpha.json']);
    expect(fs.readFileSync(path.join(dir, 'alignment-20261129', 'alpha.json'), 'utf8')).toBe(before);
  });

  it('restricted-source projects get no file in either folder', () => {
    const r = renderFolder({ slotId: 's', projects: [project('alpha', 111, { access: { kind: 'restricted', sources: ['app:x'] } })] });
    expect(r.files).toHaveLength(0);
    expect(r.omissions[0].reason).toBe('restricted source');
  });
});
