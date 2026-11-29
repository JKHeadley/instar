/**
 * S11 use-time access filter (docs/specs/project-momentum-s11-purpose-review.md §7, F20).
 */
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { purposeReviewAccessFilter, narrowest, type AccessFilterDeps, type WithholdReason } from '../../src/core/PurposeReviewAccessFilter.js';
import { renderFolder, publishFolder, type RenderProject } from '../../src/core/PurposeResultRenderer.js';
import { readPurposeReview, PURPOSE_REVIEW_MAX_AGE_MS } from '../../src/core/MomentumPurposeReview.js';

const NOW = Date.parse('2026-11-30T06:00:00Z');
function project(slug: string, topic: number, sources: string[], over: Partial<RenderProject> = {}): RenderProject {
  const key = `telegram:${topic}`;
  return {
    conversationKey: key, slug, verdict: 'drifted', verdictWhy: 'side quests',
    rating: { verdict: 'drifted', registry: 'active', mergedInto: null, stallStanding: false, blockerOnIntended: false, onPurposeInProgress: false, confirmedDeliverableNotPastDate: false },
    quotes: [{ kind: 'origin', messageId: 1, date: '2026-11-20', text: 'Do the real work here.', verified: true, sourceTopicId: topic, sourceConversationKey: key }],
    deliverables: [], access: { kind: 'all-bearers', sources }, recordRef: `rec-${slug}`.padEnd(64, '0'), verdictRef: `ver-${slug}`, leaseEpoch: 3, ...over,
  };
}

function world(projects: RenderProject[], folderDate = '20261129', at = Date.parse('2026-11-30T05:10:00Z')) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-access-'));
  const dispatchDir = path.join(stateDir, 'state', 'purpose-review');
  fs.mkdirSync(dispatchDir, { recursive: true });
  publishFolder(dispatchDir, folderDate, renderFolder({ slotId: 's', projects }), at);
  const records = new Map(projects.map((p) => [p.recordRef, { access: p.access }]));
  const verdicts = new Map(projects.map((p) => [p.verdictRef, { access: p.access }]));
  const open = new Map<string, boolean>();
  for (const p of projects) for (const s of (p.access.sources ?? [])) open.set(s, true);
  const counts: WithholdReason[] = [];
  const deps: AccessFilterDeps = {
    configuredDir: dispatchDir, dispatchDir,
    readFile: (abs) => { try { return fs.readFileSync(abs, 'utf8'); } catch { return null; } },
    recordByHash: (r) => records.get(r) ?? null, verdictByRef: (r) => verdicts.get(r) ?? null,
    sourceOpenToAllBearers: (k) => open.get(k) ?? null, count: (r) => counts.push(r),
  };
  return { stateDir, dispatchDir, deps, records, verdicts, open, counts };
}

describe('S11 purposeReviewAccessFilter', () => {
  it('S11 case 92: a project resting on a private conversation never reaches the bearer register', () => {
    const w = world([project('open', 111, ['telegram:111']), project('private', 222, ['telegram:222', 'app:secret'], { access: { kind: 'restricted', sources: ['app:secret'] } })]);
    const rev = readPurposeReview(w.dispatchDir, NOW)!;
    // the writer already left it out of S8's input
    expect(rev.results.has('telegram:222')).toBe(false);
    const filtered = purposeReviewAccessFilter(rev, w.deps);
    expect([...filtered.results.keys()]).toEqual(['telegram:111']);
  });

  it('S11 case 121: a source that narrows minutes after publication withholds the rating at the next read; the folder is unchanged', () => {
    const w = world([project('p', 111, ['telegram:111', 'telegram:500']), project('q', 222, ['telegram:222'])]);
    const before = fs.readFileSync(path.join(w.dispatchDir, 'alignment-20261129', 'p.json'), 'utf8');
    const rev = readPurposeReview(w.dispatchDir, NOW)!;
    expect(purposeReviewAccessFilter(rev, w.deps).results.has('telegram:111')).toBe(true);
    w.open.set('telegram:500', false);
    const after = purposeReviewAccessFilter(readPurposeReview(w.dispatchDir, NOW)!, w.deps);
    expect(after.results.has('telegram:111')).toBe(false);
    expect(after.results.has('telegram:222')).toBe(true);
    expect(w.counts).toContain('source-narrowed');
    expect(fs.readFileSync(path.join(w.dispatchDir, 'alignment-20261129', 'p.json'), 'utf8')).toBe(before);
  });

  it('S11 case 122: revocation during the fallback, a record not held, a removed or unparseable file, no recordRef — all withheld; other folders pass', () => {
    const projects = [project('q', 111, ['telegram:111', 'telegram:600']), project('r', 222, ['telegram:222']), project('s', 333, ['telegram:333']), project('t', 444, ['telegram:444']), project('u', 555, ['telegram:555'])];
    // yesterday's folder is what S8 reads today (an all-couldn't-check day)
    const w = world(projects, '20261128', Date.parse('2026-11-29T05:10:00Z'));
    w.open.set('telegram:600', false);
    w.records.delete(projects[1].recordRef);
    const folder = path.join(w.dispatchDir, 'alignment-20261128');
    const rev = readPurposeReview(w.dispatchDir, NOW)!;
    SafeFsExecutor.safeRmSync(path.join(folder, 's.json'), { operation: 'tests/unit/PurposeReviewAccessFilter.test.ts:remove-result' });
    fs.writeFileSync(path.join(folder, 't.json'), '{not json');
    const u = JSON.parse(fs.readFileSync(path.join(folder, 'u.json'), 'utf8')); delete u.recordRef; fs.writeFileSync(path.join(folder, 'u.json'), JSON.stringify(u));
    // Rewriting a file stamps it with the wall clock; put back the fixture's completion time so the reader's 36-hour
    // staleness check below sees the folder as published (the published-folder rule, §7: every mtime is the final's time).
    const fixtureAt = new Date(Date.parse('2026-11-29T05:10:00Z'));
    for (const f of ['t.json', 'u.json']) fs.utimesSync(path.join(folder, f), fixtureAt, fixtureAt);
    const out = purposeReviewAccessFilter(rev, w.deps);
    expect(out.results.size).toBe(0);
    expect([...w.counts].sort()).toEqual(['file-missing', 'no-record-ref', 'record-not-held', 'source-narrowed', 'unparseable']);
    // a file at a source outside the configured dir is refused
    const odd = { ...rev, results: new Map([['telegram:999', { ...rev.results.get('telegram:111')!, source: '../../escape.json' }]]) };
    expect(purposeReviewAccessFilter(odd, w.deps).results.size).toBe(0);
    // another configured review folder (Echo's prototype before cutover) passes unchanged
    const proto = { ...w.deps, configuredDir: path.join(w.stateDir, 'prototype') };
    expect(purposeReviewAccessFilter(rev, proto)).toBe(rev);
    // after 36 hours the reader itself reports no review
    expect(readPurposeReview(w.dispatchDir, Date.parse('2026-11-29T05:10:00Z') + PURPOSE_REVIEW_MAX_AGE_MS + 1)).toBeNull();
  });

  it('narrowest: any restricted or unknown scope is restricted; sources are merged', () => {
    expect(narrowest({ kind: 'all-bearers', sources: ['b'] }, { kind: 'all-bearers', sources: ['a'] })).toEqual({ kind: 'all-bearers', sources: ['a', 'b'] });
    expect(narrowest({ kind: 'all-bearers' }, { kind: 'restricted', sources: ['x'] }).kind).toBe('restricted');
    expect(narrowest({ kind: 'all-bearers' }, null).kind).toBe('restricted');
  });
});
