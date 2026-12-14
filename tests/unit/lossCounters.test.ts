/**
 * Unit tests for the test-line loss counters (src/localVerify/lossCounters.ts): each counter on
 * both sides of its boundary, the Pacific-day cut, and the coverage flag.
 */
import { describe, expect, it } from 'vitest';
import { computeLossCounters, pacificDay, pacificDayStartMs, type LossLine } from '../../src/localVerify/lossCounters.js';

const DAY = '2026-12-13';
// 13 Dec 2026 is PST (UTC-8): 12:00 PT = 20:00Z.
const at = (hhmm: string) => `2026-12-13T${hhmm}:00.000Z`;
const NOW = Date.parse('2026-12-14T07:00:00.000Z'); // 23:00 PT on the 13th
const OLD = '2026-12-12T00:00:00.000Z';

describe('Pacific day helpers', () => {
  it('cuts the day at local midnight, not UTC midnight', () => {
    expect(pacificDay(Date.parse('2026-12-14T07:59:00Z'))).toBe('2026-12-13');
    expect(pacificDay(Date.parse('2026-12-14T08:00:00Z'))).toBe('2026-12-14');
    expect(pacificDayStartMs('2026-12-13')).toBe(Date.parse('2026-12-13T08:00:00Z'));
  });
  it('handles a daylight-saving day', () => {
    expect(pacificDayStartMs('2026-07-01')).toBe(Date.parse('2026-07-01T07:00:00Z'));
  });
});

describe('A1 hand-off gap on the faster machine', () => {
  it('times a pass from its landing and a failure from its result, to the next admission', () => {
    const lines: LossLine[] = [
      { ts: at('20:00'), event: 'record', source: 'peer', pr: 1, outcome: 'success', headSha: 'a'.repeat(40) },
      { ts: at('20:02'), event: 'merge-handoff-result', pr: 1, outcome: 'merged' },
      { ts: at('20:07'), event: 'peer-dispatch-accepted', pr: 2 },
      { ts: at('21:00'), event: 'record', source: 'peer', pr: 2, outcome: 'failure' },
      { ts: at('21:12'), event: 'peer-dispatch-accepted', pr: 3 },
    ];
    const c = computeLossCounters(lines, DAY, NOW, OLD);
    expect(c.a1.handoffs.map((h) => [h.pr, h.minutes, h.failed, h.open])).toEqual([[1, 5, false, false], [2, 12, true, false]]);
    expect(c.a1.lastMinutes).toBe(12);
  });
  it('a result with no admission yet runs to now and is open; Studio records and main checks (pr 0) are not hand-offs', () => {
    const lines: LossLine[] = [
      { ts: at('20:00'), event: 'record', pr: 5, outcome: 'success' },            // Studio, no source
      { ts: at('20:10'), event: 'peer-dispatch-accepted', pr: 0 },                // main check
      { ts: at('22:00'), event: 'record', source: 'peer', pr: 6, outcome: 'failure' },
    ];
    const c = computeLossCounters(lines, DAY, Date.parse(at('22:30')), OLD);
    expect(c.a1.handoffs).toEqual([{ at: new Date(at('22:00')).toISOString(), pr: 6, failed: true, minutes: 30, open: true }]);
  });
});

describe('A3 main checks by cause', () => {
  it('counts distinct heads for the timer and for an audits decline only', () => {
    const lines: LossLine[] = [
      { ts: at('18:00'), event: 'main-local-corroboration', headSha: 'h1' },
      { ts: at('18:05'), event: 'main-local-corroboration', headSha: 'h1' },
      { ts: at('19:00'), event: 'main-local-corroboration', headSha: 'h2' },
      { ts: at('19:10'), event: 'main-equal-tree-credit-declined', headSha: 'h3', reason: 'squash-audit-inputs-unproved' },
      { ts: at('19:20'), event: 'main-equal-tree-credit-declined', headSha: 'h4', reason: 'landing-parent-not-last-green' },
      { ts: '2026-12-13T07:59:00.000Z', event: 'main-local-corroboration', headSha: 'h0' }, // 23:59 PT on the 12th
    ];
    expect(computeLossCounters(lines, DAY, NOW, OLD).a3).toEqual({ timer: 2, audits: 1, total: 3 });
  });
});

describe('A4 passes not merged within ten minutes', () => {
  it('a landing at 10 minutes is in time, at 11 is not, none yet and older than 10 is a loss, younger is pending', () => {
    const lines: LossLine[] = [
      { ts: at('18:00'), event: 'record', pr: 1, outcome: 'success' },
      { ts: at('18:10'), event: 'merge-handoff-result', pr: 1, outcome: 'merged' },
      { ts: at('19:00'), event: 'record', pr: 2, outcome: 'success' },
      { ts: at('19:11'), event: 'merge-handoff-result', pr: 2, outcome: 'merged' },
      { ts: at('20:00'), event: 'record', pr: 3, outcome: 'success' },
      { ts: at('20:01'), event: 'merge-handoff-result', pr: 3, outcome: 'refused:checks-pending' },
      { ts: at('22:55'), event: 'record', pr: 4, outcome: 'success' },
      { ts: at('21:00'), event: 'record', pr: 5, outcome: 'failure' },
    ];
    const c = computeLossCounters(lines, DAY, Date.parse(at('23:00')), OLD);
    expect(c.a4).toEqual({ passes: 4, notMergedWithin10: 2, pending: 1, prs: [2, 3] });
  });
});

describe('A5 passes repeated because main moved', () => {
  const head = 'b'.repeat(40);
  it('counts the earlier pass when a stale-base hand-off follows it and the same head passes again', () => {
    const lines: LossLine[] = [
      { ts: at('18:00'), event: 'record', pr: 7, outcome: 'success', headSha: head },
      { ts: at('18:01'), event: 'merge-handoff-stale-base', pr: 7, recordedBase: 'x', currentMainHead: 'y' },
      { ts: at('19:00'), event: 'record', pr: 7, outcome: 'success', headSha: head },
    ];
    expect(computeLossCounters(lines, DAY, NOW, OLD).a5).toEqual({ repeated: 1, repeatedMainMoved: 1 });
  });
  it('a repeat for another cause, or a single pass, is not counted as moved', () => {
    const lines: LossLine[] = [
      { ts: at('18:00'), event: 'record', pr: 8, outcome: 'success', headSha: head },
      { ts: at('18:01'), event: 'merge-handoff-result', pr: 8, outcome: 'refused:held' },
      { ts: at('19:00'), event: 'record', pr: 8, outcome: 'success', headSha: head },
      { ts: at('19:00'), event: 'record', pr: 9, outcome: 'success', headSha: 'c'.repeat(40) },
      { ts: at('19:01'), event: 'merge-handoff-stale-base', pr: 9, recordedBase: 'x', currentMainHead: 'x' },
    ];
    expect(computeLossCounters(lines, DAY, NOW, OLD).a5).toEqual({ repeated: 1, repeatedMainMoved: 0 });
  });
});

describe('coverage', () => {
  it('is complete only when the oldest line read is before the day start and nothing failed to read', () => {
    expect(computeLossCounters([], DAY, NOW, OLD).coverage.complete).toBe(true);
    expect(computeLossCounters([], DAY, NOW, at('10:00')).coverage.complete).toBe(false);
    expect(computeLossCounters([], DAY, NOW, null).coverage.complete).toBe(false);
    expect(computeLossCounters([], DAY, NOW, OLD, 'audit-log-unreadable').coverage.complete).toBe(false);
  });
});
