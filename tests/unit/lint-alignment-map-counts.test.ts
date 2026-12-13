/**
 * lint-alignment-map-counts recounts the alignment map's hand-kept summary
 * figures from the map's own tables and from the registry, and refuses a map
 * whose summary has drifted (as it had on 2026-12-12: three 1.x-only where the
 * table held four).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
// @ts-expect-error — plain .mjs script with no type declarations
import { checkAlignmentMapCounts } from '../../scripts/lint-alignment-map-counts.mjs';

const registry = (articles: number, listed: number) => [
  '**Proposed 2.0 amendments** — these 1.x articles have no counterpart:',
  '',
  ...Array.from({ length: listed }, (_, i) => `- [Article ${i + 1}](#article-${i + 1}) — proposed.`),
  '',
  ...Array.from({ length: articles }, (_, i) => `### Article ${i + 1}\n**Rule.** Text ${i + 1}.\n`),
].join('\n');

const map = (o: { inRegistry: number; haveRow: number; result: [number, number, number]; word: string; header: string; statuses: string[]; numbers?: number[]; classes: string[]; breakdown: string; more: string; twoOnly: number; twoRows: number; purpose: [number, number]; purposeStatuses: string[] }) => [
  '| Item | Count |',
  '|---|---|',
  `| 1.x articles with a \`**Rule.**\` line | ${o.inRegistry} in the registry; all ${o.haveRow} have a row below (list). |`,
  '',
  `Map result: **${o.result[0]} aligned, ${o.result[1]} differs, ${o.result[2]} 1.x-only**, plus ${o.twoOnly} rule rows 2.0-only and ${o.purpose[0]} purpose rules 2.0-only (${o.purpose[1]} partial).`,
  '',
  `Of the differs rows: ${o.breakdown}.`,
  '',
  `**One-sided additions** are the ${o.word} 1.x-only articles, and the 2.0-only tables.`,
  '',
  '| # | 1.x article | 2.0 | Status | Class | Difference | Evidence |',
  '|---|---|---|---|---|---|---|',
  ...o.statuses.map((s, i) => `| ${o.numbers ? o.numbers[i] : i + 1} | Article ${i + 1} | ${i + 1} | ${s} | ${o.classes[i] ?? '—'} | — | — |`),
  '',
  '| R | Rule | Status | Note |',
  '|---|---|---|---|',
  ...Array.from({ length: o.twoRows }, (_, i) => `| ${90 + i} | Rule ${90 + i} | 2.0-only | — |`),
  '',
  '| Purpose rule | Status | Note |',
  '|---|---|---|',
  ...o.purposeStatuses.map((s, i) => `| purpose ${i + 1} | ${s} | — |`),
  '',
  `- The registry header lists ${o.header} proposed amendments: #1. ${o.more} more articles have no 2.0 counterpart and are not on that list.`,
  '',
].join('\n');

const good = {
  inRegistry: 4, haveRow: 4, result: [2, 1, 1] as [number, number, number], word: 'one', header: 'one',
  statuses: ['aligned', 'differs', 'aligned', '1.x-only'], classes: ['—', 'minor', '—', '—'], breakdown: '1 `minor`',
  more: 'Zero', twoOnly: 2, twoRows: 2,
  purpose: [2, 1] as [number, number], purposeStatuses: ['2.0-only', 'partial: #99', '2.0-only'],
};

describe('lint-alignment-map-counts', () => {
  it('passes a map whose summary equals its table and the registry', () => {
    const r = checkAlignmentMapCounts(map(good), registry(4, 1));
    expect(r.problems).toEqual([]);
    expect(r.missing).toEqual([]);
    expect(r.tally).toEqual({ aligned: 2, differs: 1, '1.x-only': 1 });
  });

  it('refuses a Map result figure that differs from the table (the 2026-12-12 drift)', () => {
    const r = checkAlignmentMapCounts(map({ ...good, result: [2, 1, 0] }), registry(4, 1));
    expect(r.problems).toEqual(['Map result says 0 1.x-only; the table has 1']);
  });

  it('refuses a number word that differs from the table', () => {
    const r = checkAlignmentMapCounts(map({ ...good, word: 'three' }), registry(4, 1));
    expect(r.problems).toEqual(['the map says "the three 1.x-only articles"; the table has 1, so it should read "the one 1.x-only articles"']);
  });

  it('refuses a registry article with no row, in both the count cell and the table', () => {
    const r = checkAlignmentMapCounts(map(good), registry(5, 1));
    expect(r.problems).toEqual([
      'count cell says 4 in the registry; the registry has 5 Rule lines',
      'the table has 4 rows; the registry has 5 Rule lines',
    ]);
  });

  it('refuses a header figure that differs from the registry list', () => {
    const r = checkAlignmentMapCounts(map({ ...good, header: 'three' }), registry(4, 1));
    expect(r.problems).toEqual(['map says the registry header lists three proposed amendments; the registry lists 1 (one)']);
  });

  it('refuses a gap or duplicate in the row numbers and an unknown status', () => {
    const r = checkAlignmentMapCounts(map({ ...good, numbers: [1, 2, 2, 5], statuses: ['aligned', 'differs', 'aligned', 'unsure'] }), registry(4, 1));
    expect(r.problems).toContain('row 5: status "unsure" is not aligned, differs or 1.x-only');
    expect(r.problems).toContain('table row 3 is numbered 2; rows must run 1..N with no gap or duplicate');
    expect(r.problems).toContain('table row 4 is numbered 5; rows must run 1..N with no gap or duplicate');
  });

  it('reports a summary line it cannot find instead of passing', () => {
    const r = checkAlignmentMapCounts(map(good).replace('Map result:', 'Result:'), registry(4, 1));
    expect(r.missing).toEqual(['the "Map result" line']);
  });

  it('refuses a "more articles have no 2.0 counterpart" figure that is not 1.x-only minus listed', () => {
    const r = checkAlignmentMapCounts(map({ ...good, more: 'One' }), registry(4, 1));
    expect(r.problems).toEqual(['map says One more articles have no 2.0 counterpart; 1.x-only (1) minus listed amendments (1) is 0']);
  });

  it('refuses a Class breakdown figure that differs from the table, and one that leaves a class out', () => {
    const wrong = checkAlignmentMapCounts(map({ ...good, breakdown: '2 `minor`' }), registry(4, 1));
    expect(wrong.problems).toEqual(['"Of the differs rows" says 2 minor; the table has 1', '"Of the differs rows" figures sum to 2; the table has 1 differs rows']);
    const left = checkAlignmentMapCounts(map({ ...good, statuses: ['differs', 'differs', 'aligned', '1.x-only'], classes: ['CONFLICT', 'minor', '—', '—'], result: [1, 2, 1] }), registry(4, 1));
    expect(left.problems).toEqual(['"Of the differs rows" figures sum to 1; the table has 2 differs rows']);
  });

  it('refuses a 2.0-only rule-row figure that differs from the 2.0-only table', () => {
    const r = checkAlignmentMapCounts(map({ ...good, twoOnly: 3 }), registry(4, 1));
    expect(r.problems).toEqual(['Map result says plus 3 rule rows 2.0-only; the 2.0-only table has 2']);
  });

  it('refuses purpose-rule figures that differ from the purpose-rule table (exact 2.0-only, partial by prefix)', () => {
    const r = checkAlignmentMapCounts(map({ ...good, purpose: [1, 2] }), registry(4, 1));
    expect(r.problems).toEqual([
      'Map result says 1 purpose rules 2.0-only; the purpose-rule table has 2 rows with Status 2.0-only',
      'Map result says 2 partial purpose rules; the purpose-rule table has 1 rows with Status partial',
    ]);
  });

  it('reports a purpose-rule row with no Status cell instead of throwing', () => {
    const r = checkAlignmentMapCounts(map(good).replace('| purpose 3 | 2.0-only | — |', '| purpose 3'), registry(4, 1));
    expect(r.problems[0]).toMatch(/^purpose-rule table line \d+ has no Status cell$/);
    expect(r.problems.slice(1)).toEqual(['Map result says 2 purpose rules 2.0-only; the purpose-rule table has 1 rows with Status 2.0-only']);
  });

  it('reports a missing purpose-rule table instead of passing', () => {
    const r = checkAlignmentMapCounts(map(good).replace('| Purpose rule | Status | Note |', '| Purpose | Status | Note |'), registry(4, 1));
    expect(r.missing).toEqual(['the purpose-rule table header (| Purpose rule | Status | Note |)']);
  });

  it('the map and registry in this repository agree', () => {
    const root = process.cwd();
    const r = checkAlignmentMapCounts(
      fs.readFileSync(path.join(root, 'docs/constitution-alignment-map.md'), 'utf8'),
      fs.readFileSync(path.join(root, 'docs/STANDARDS-REGISTRY.md'), 'utf8'),
    );
    expect(r.missing).toEqual([]);
    expect(r.problems).toEqual([]);
  });
});
