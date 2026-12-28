import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { describe, expect, it } from 'vitest';
import { MobilePerformance, parsePerformance } from '../../src/monitoring/MobilePerformance.js';

const now = Date.UTC(2026, 11, 26, 15);
const sample = { moment: 'openChat', count: 2, p50Ms: 0, p95Ms: 4.5, maxMs: 600000 };
const body = { platform: 'ios', version: '1.0', build: '61', hour: new Date(now).toISOString(), samples: [sample] };

describe('app reports', () => {
  it('keeps known moments and only the named measurements', () => {
    expect(parsePerformance({ ...body, title: 'hidden', samples: [{ moment: 'unknown' }, { ...sample, text: 'hidden' }] }, now)?.samples).toEqual([sample]);
  });
  it('accepts only whole recent UTC hours and release numbers', () => {
    expect(parsePerformance({ ...body, hour: new Date(now - 47 * 3600000).toISOString() }, now)).toBeTruthy();
    for (const change of [{ hour: new Date(now - 48 * 3600000).toISOString() }, { hour: new Date(now + 3600000).toISOString() },
      { hour: new Date(now + 1).toISOString() }, { hour: 'not a date' }, { platform: 'other' }, { version: 'a title' }, { build: 'private' }]) {
      expect(parsePerformance({ ...body, ...change }, now)).toBeNull();
    }
  });
  it('rejects the entire batch when one known measurement is invalid', () => {
    for (const change of [{ count: 0 }, { count: 1.1 }, { count: '1' }, { p50Ms: -1 }, { p50Ms: 5 },
      { p95Ms: Infinity }, { maxMs: 4 }, { maxMs: 600001 }, { maxMs: null }]) {
      expect(parsePerformance({ ...body, samples: [sample, { ...sample, ...change }] }, now)).toBeNull();
    }
  });
});

it('replaces one device report, keeps the other, and expires only owned hours', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'app-report-'));
  try {
    let clock = now;
    const store = new MobilePerformance(dir, () => clock);
    const report = parsePerformance({ ...body, samples: [{ ...sample, title: 'private title' }] }, now)!;
    await Promise.all([store.save('device-A', report), store.save('device-B', report)]);
    const next = new MobilePerformance(dir, () => clock);
    await next.save('device-A', { ...report, samples: [{ ...sample, count: 4, p50Ms: 3 }] });
    expect((await next.read(48)).rows).toMatchObject([{ count: 6, p50Ms: 2, maxMs: 600000 }]);
    const folder = path.join(dir, 'state', 'mobile-performance');
    const file = path.join(folder, report.hour + '.json');
    expect(await fs.readFile(file, 'utf8')).not.toMatch(/device-A|device-B|private title/);
    await fs.writeFile(path.join(folder, 'other.json'), '{}');
    clock += 720 * 3600000;
    expect((await next.read(720)).rows).toEqual([]);
    expect(await fs.readdir(folder)).toEqual(['other.json']);
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/mobile-performance.test.ts' });
  }
});
