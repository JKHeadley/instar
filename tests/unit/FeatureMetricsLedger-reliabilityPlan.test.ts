/**
 * The health check asks for reliability({ sinceHours: 24 }) every 15 seconds on the server's own thread.
 * It must read only the rows of the window. Pins the plan of the SQL that really runs, not a time limit.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';

const HOUR = 3_600_000;
let ledger: FeatureMetricsLedger | null = null;
afterEach(() => { vi.restoreAllMocks(); ledger?.close(); ledger = null; });

describe('FeatureMetricsLedger.reliability reads only its window', () => {
  it('searches by time and never walks the whole table', () => {
    const l = (ledger = new FeatureMetricsLedger({ dbPath: ':memory:' }));
    const db = (l as unknown as { db: Database.Database }).db;
    const prepare = vi.spyOn(db, 'prepare');
    l.reliability({ sinceHours: 24 });
    const statements = prepare.mock.calls.map(([sql]) => String(sql));
    prepare.mockRestore();
    expect(statements).toHaveLength(1);
    const plan = (db.prepare(`EXPLAIN QUERY PLAN ${statements[0]}`).all(0) as Array<{ detail: string }>).map((r) => r.detail);
    expect(plan.some((d) => d.includes('SEARCH feature_metrics USING INDEX idx_feature_metrics_ts (ts>?)'))).toBe(true);
    expect(plan.some((d) => d.startsWith('SCAN feature_metrics'))).toBe(false);
  });

  it('counts each feature and error class inside the window only', () => {
    let now = 100 * HOUR;
    const l = (ledger = new FeatureMetricsLedger({ dbPath: ':memory:', now: () => now }));
    for (let i = 0; i < 40; i++) l.record({ feature: 'Gate', outcome: 'error', errorClass: 'timeout' });
    now += 25 * HOUR;
    // Mixed order, so the groups are not already sorted by time.
    for (let i = 0; i < 25; i++) {
      l.record({ feature: 'Gate', outcome: 'error', errorClass: i % 5 === 0 ? 'timeout' : 'auth' });
      l.record({ feature: 'Healthy', outcome: 'noop' });
    }
    for (let i = 0; i < 5; i++) l.record({ feature: 'Gate', outcome: 'noop' });
    l.recordEvent('Gate', 'fired');
    const { components } = l.reliability({ sinceHours: 24 });
    expect(components).toHaveLength(1);
    expect(components[0]).toMatchObject({ feature: 'Gate', errors: 25, realCalls: 30, errorClasses: { auth: 20, timeout: 5 } });
  });
});
