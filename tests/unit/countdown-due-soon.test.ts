import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { dueWithin, dueSoonLine } from '../../scripts/lib/countdown-due-soon.mjs';

const c = (deadline: string) => ({ article: `A ${deadline}`, deadline });

describe('countdown seven-day warning', () => {
  it('names countdowns from today through seven days ahead, soonest first', () => {
    const due = dueWithin([c('2026-12-21'), c('2026-12-14'), c('2026-12-22'), c('2027-02-26')], '2026-12-14');
    expect(due.map((d) => d.deadline)).toEqual(['2026-12-14', '2026-12-21']);
  });

  it('leaves out expired dates, which the check already fails on, and unparseable ones', () => {
    expect(dueWithin([c('2026-12-13'), c('not-a-date')], '2026-12-14')).toEqual([]);
  });

  it('crosses a month and a year boundary', () => {
    expect(dueWithin([c('2027-01-04'), c('2027-01-05')], '2026-12-28').map((d) => d.deadline)).toEqual(['2027-01-04']);
  });

  it('prints nothing when none are due, and one line grouping by date when some are', () => {
    expect(dueSoonLine([], '2026-12-14')).toBe('');
    const line = dueSoonLine([c('2026-12-21'), c('2026-12-21'), c('2026-12-15')], '2026-12-14');
    expect(line).toContain('3 countdown(s) expire within 7 days of 2026-12-14');
    expect(line).toContain('2026-12-21 (2)');
    expect(line).toContain('2026-12-15 (1)');
  });

  it('the check reports dueSoon in its JSON report', () => {
    const root = path.resolve(__dirname, '../..');
    let out: string;
    try {
      out = execFileSync('node', [path.join(root, 'scripts/lint-documented-only-countdown.mjs'), '--json'], { cwd: root, encoding: 'utf8' });
    } catch (err) {
      out = String((err as { stdout?: string }).stdout ?? ''); // a failing check still prints its report
    }
    const report = JSON.parse(out);
    expect(Array.isArray(report.dueSoon)).toBe(true);
    expect(report.dueSoon).toEqual(dueWithin([...report.countdowns, ...report.subCountdowns], report.today));
  });
});
