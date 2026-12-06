import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readPurposeReview, reviewConcern, PURPOSE_REVIEW_MAX_AGE_MS } from '../../src/core/MomentumPurposeReview.js';

function dirWith(folders: Record<string, Record<string, unknown>>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-pr-'));
  for (const [folder, files] of Object.entries(folders)) {
    fs.mkdirSync(path.join(dir, folder));
    for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, folder, f), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
const result = (id: string, topicId: number, rating: string, date = '2026-11-30') => ({ id, rating, verdict: 'partly', purposeQuotes: [{ topicId, text: 'q' }], nextDeliverable: { what: 'w', date } });

describe('MomentumPurposeReview', () => {
  it('reads the newest dated folder, mapping each result to its topic', () => {
    const dir = dirWith({ 'alignment-20261127': { 'a.json': result('a', 1, 'stalled') }, 'alignment-20261128': { 'a.json': result('a', 1, 'on-goal'), 'b.json': result('b', 2, 'drifting'), 'status.json': { x: 1 }, 'bad.json': 'nope', 'c.json': { id: 'c', rating: 'weird', purposeQuotes: [{ topicId: 3 }] } } });
    const r = readPurposeReview(dir, Date.now())!;
    expect(r.folder).toBe('alignment-20261128');
    expect([...r.results.keys()].sort()).toEqual(['telegram:1', 'telegram:2']);
    expect(r.results.get('telegram:1')!.rating).toBe('on-goal');
    expect(r.results.get('telegram:2')!.source).toBe(path.join('alignment-20261128', 'b.json'));
  });

  it('missing, empty or stale is no review, never an old verdict', () => {
    expect(readPurposeReview(null, Date.now())).toBeNull();
    expect(readPurposeReview('/nonexistent/dir', Date.now())).toBeNull();
    const dir = dirWith({ 'alignment-20261128': { 'a.json': result('a', 1, 'stalled') } });
    expect(readPurposeReview(dir, Date.now() + PURPOSE_REVIEW_MAX_AGE_MS + 60_000)).toBeNull();
  });

  it('concerns: drifting or stalled, or a missed deliverable date; on-goal on time is none', () => {
    const dir = dirWith({ 'alignment-20261128': { 'a.json': result('a', 1, 'stalled'), 'b.json': result('b', 2, 'on-goal', '2026-11-20'), 'c.json': result('c', 3, 'on-goal') } });
    const r = readPurposeReview(dir, Date.now())!;
    expect(reviewConcern(r.results.get('telegram:1')!, '2026-11-29')).toBe('the daily purpose review rates it stalled');
    expect(reviewConcern(r.results.get('telegram:2')!, '2026-11-29')).toContain('was due 2026-11-20');
    expect(reviewConcern(r.results.get('telegram:3')!, '2026-11-29')).toBeNull();
  });
});
