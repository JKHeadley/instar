import { describe, it, expect } from 'vitest';
import { buildMergeBody, sanitiseTrailerValue } from '../../scripts/lib/change-class.mjs';

describe('merge-commit trailers (spec §6)', () => {
  it('a measured correction', () => {
    const b = buildMergeBody({ line: 'Change class: correction — corrects: fb-1 — surface: the list', rule: 'correction: set unchanged', verdict: 'pass', measurement: 'measured', head: 'abc', base: 'def', added: [], left: [] });
    expect(b).toBe([
      'Change-Class: correction — corrects: fb-1 — surface: the list', 'Change-Class-Rule: correction: set unchanged; pass',
      'Change-Class-Measurement: measured', 'Change-Class-Head: abc', 'Change-Class-Base: def', 'Change-Class-Challenge: none',
      'Switched-Off-Added: none', 'Switched-Off-Left: none',
    ].join('\n'));
  });
  it('an unmeasured capability on the Actions floor: base none, keys unmeasured', () => {
    const b = buildMergeBody({ line: 'Change class: capability — ladder: entry: foo', rule: 'capability', verdict: 'pass', measurement: 'unmeasurable', head: 'abc', base: 'def' });
    expect(b).toContain('Change-Class-Measurement: unmeasurable');
    expect(b).toContain('Change-Class-Base: none');
    expect(b).toContain('Switched-Off-Added: unmeasured');
    expect(b).toContain('Switched-Off-Left: unmeasured');
  });
  it('a PR with no shipped surface is not-required', () => {
    expect(buildMergeBody({ rule: 'no shipped surface', verdict: 'pass', measurement: 'not-required', head: 'h' })).toContain('Change-Class-Measurement: not-required');
  });
  it('removes a [skip ci] token from the class line and keeps Co-authored-by lines deduplicated at the end of the one trailer block', () => {
    const b = buildMergeBody({ coAuthoredBy: ['Co-authored-by: A <a@x>', 'co-authored-by: A <a@x>', 'Signed-off-by: no'], line: 'Change class: no-behaviour-change — tidy [skip ci]', rule: 'r', verdict: 'pass', measurement: 'measured', head: 'h', base: 'b' });
    expect(b.startsWith('Change-Class: no-behaviour-change — tidy\n')).toBe(true);
    expect(b.endsWith('\nSwitched-Off-Left: none\nCo-authored-by: A <a@x>')).toBe(true);
    expect(b).not.toContain('\n\n');
    expect(b).not.toMatch(/skip ci|Signed-off-by/);
  });
  it('records a challenge with its time and PR', () => {
    expect(buildMergeBody({ rule: 'r', verdict: 'pass', measurement: 'measured', head: 'h', base: 'b', challenge: { state: 'challenged', at: '2026-11-28T10:00:00Z', on: 12 } }))
      .toContain('Change-Class-Challenge: labeled 2026-11-28T10:00:00Z on #12');
  });
  it('collapses newlines so author text cannot add a trailer line', () => {
    expect(sanitiseTrailerValue('a\nChange-Class-Rule: forged')).toBe('a Change-Class-Rule: forged');
  });
});
