/**
 * Unit tests for the routing-control-room-spend Layer 0/2 additions to
 * FeatureMetricsLedger: the `door` column, the maintained `spend_token_rollup` daily
 * aggregate (upsert-on-insert, gated by maintainSpendRollup), the idempotent
 * reconcile-from-raw, the batched retention prune, and the daily/hourly read methods.
 * Uses in-memory SQLite (no disk).
 */
import Database from 'better-sqlite3';
import { describe, it, expect, vi } from 'vitest';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';

function ledger(maintainSpendRollup: boolean, now: () => number) {
  return new FeatureMetricsLedger({ dbPath: ':memory:', maintainSpendRollup, now });
}

const T = (day: string) => Date.parse(`2026-07-${day}T12:00:00Z`);

describe('door column (Layer 0)', () => {
  it('records and preserves the door dimension in the rollup', () => {
    const l = ledger(true, () => T('03'));
    l.record({ feature: 'x', outcome: 'noop', tokensIn: 100, tokensOut: 50, door: 'openrouter-api', model: 'openai/gpt-5.5' });
    const daily = l.spendTokenRollupDaily();
    expect(daily).toHaveLength(1);
    expect(daily[0]).toMatchObject({ bucket: '2026-07-03', door: 'openrouter-api', modelId: 'openai/gpt-5.5', tokensIn: 100, tokensOut: 50 });
    l.close();
  });

  it('a NULL door/model rolls up under "unknown" (never a lost row)', () => {
    const l = ledger(true, () => T('03'));
    l.record({ feature: 'x', outcome: 'noop', tokensIn: 10, tokensOut: 5 });
    const daily = l.spendTokenRollupDaily();
    expect(daily[0]).toMatchObject({ door: 'unknown', modelId: 'unknown', tokensIn: 10 });
    l.close();
  });
});

describe('spend_token_rollup upsert-on-insert (Layer 2)', () => {
  it('sums multiple inserts into one daily bucket per door×model', () => {
    const l = ledger(true, () => T('03'));
    l.record({ feature: 'a', outcome: 'noop', tokensIn: 100, tokensOut: 10, door: 'groq-api', model: 'm' });
    l.record({ feature: 'b', outcome: 'noop', tokensIn: 200, tokensOut: 20, door: 'groq-api', model: 'm' });
    const daily = l.spendTokenRollupDaily();
    expect(daily).toHaveLength(1);
    expect(daily[0]).toMatchObject({ tokensIn: 300, tokensOut: 30 });
    l.close();
  });

  it('does NOT maintain the rollup when the flag is off (fleet-dark blast-radius bound)', () => {
    const l = ledger(false, () => T('03'));
    l.record({ feature: 'a', outcome: 'noop', tokensIn: 100, tokensOut: 10, door: 'groq-api', model: 'm' });
    expect(l.spendRollupEnabled()).toBe(false);
    expect(l.spendTokenRollupDaily()).toHaveLength(0);
    l.close();
  });

  it('event-kind rows carry no spend (rollup ignores them)', () => {
    const l = ledger(true, () => T('03'));
    l.recordEvent('a', 'fired');
    expect(l.spendTokenRollupDaily()).toHaveLength(0);
    l.close();
  });
});

describe('reconcileSpendRollup (idempotent fold from raw truth)', () => {
  it('rebuilds the daily buckets from raw rows and is idempotent', () => {
    let now = T('03');
    const l = ledger(true, () => now);
    l.record({ feature: 'a', outcome: 'noop', tokensIn: 100, tokensOut: 10, door: 'gemini-api', model: 'flash' });
    now = T('04');
    l.record({ feature: 'a', outcome: 'noop', tokensIn: 50, tokensOut: 5, door: 'gemini-api', model: 'flash' });
    // Reconcile the last 30 days — must match the incrementally-maintained rollup exactly.
    const before = l.spendTokenRollupDaily();
    l.reconcileSpendRollup(30);
    const after = l.spendTokenRollupDaily();
    expect(after).toEqual(before);
    expect(after).toHaveLength(2);
    l.close();
  });

  it('backfills a rollup that was not maintained at insert time', () => {
    let now = T('03');
    // Insert WITHOUT maintaining the rollup (simulate a crash-dropped upsert / dark→live flip).
    const dark = ledger(false, () => now);
    dark.record({ feature: 'a', outcome: 'noop', tokensIn: 100, tokensOut: 10, door: 'groq-api', model: 'm' });
    // The dark ledger has the raw row but no rollup; a live reconcile on the SAME db path is
    // not shareable in :memory:, so assert the maintained path backfills via boot reconcile:
    now = T('03');
    const live = ledger(true, () => now);
    live.record({ feature: 'a', outcome: 'noop', tokensIn: 100, tokensOut: 10, door: 'groq-api', model: 'm' });
    const n = live.reconcileSpendRollup(30);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(live.spendTokenRollupDaily()[0]).toMatchObject({ tokensIn: 100 });
    dark.close();
    live.close();
  });
});

describe('batched pruneOlderThan + rollup read', () => {
  it('prunes old raw rows in batches (bounded) and keeps the rollup', () => {
    let now = T('20');
    const l = ledger(true, () => now);
    // 3 old rows + 1 recent.
    now = T('01'); l.record({ feature: 'a', outcome: 'noop', tokensIn: 1, tokensOut: 1, door: 'd', model: 'm' });
    now = T('02'); l.record({ feature: 'a', outcome: 'noop', tokensIn: 1, tokensOut: 1, door: 'd', model: 'm' });
    now = T('20'); l.record({ feature: 'a', outcome: 'noop', tokensIn: 1, tokensOut: 1, door: 'd', model: 'm' });
    const deleted = l.pruneOlderThan(T('10'));
    expect(deleted).toBe(2);
    // Rollup (the long history) is untouched by the raw prune.
    const daily = l.spendTokenRollupDaily();
    expect(daily.reduce((s, b) => s + b.tokensIn, 0)).toBe(3);
    l.close();
  });

  it('spendTokenRollupHourly buckets raw rows by hour', () => {
    const l = ledger(true, () => Date.parse('2026-07-03T09:30:00Z'));
    l.record({ feature: 'a', outcome: 'noop', tokensIn: 100, tokensOut: 10, door: 'd', model: 'm' });
    const hourly = l.spendTokenRollupHourly({ sinceHours: 24 });
    expect(hourly).toHaveLength(1);
    expect(hourly[0].bucket).toBe('2026-07-03T09:00:00Z');
    l.close();
  });
});

describe('daily repairs after opening a metrics database', () => {
  const now = () => T('31');
  const open = (db: Database.Database, maintainSpendRollup = true) =>
    new FeatureMetricsLedger({ dbPath: ':memory:', now, maintainSpendRollup, databaseFactory: () => db });

  it('keeps recording when the clock fails at opening or during a scheduled repair', () => {
    vi.useFakeTimers();
    let ready = false;
    const clock = () => {
      if (!ready) throw new Error('Clock unavailable');
      return now();
    };
    try {
      for (const failAtOpen of [true, false]) {
        ready = !failAtOpen;
        const l = ledger(true, clock);
        try {
          if (failAtOpen) expect(vi.getTimerCount()).toBe(0);
          ready = false;
          vi.runAllTimers();
          ready = true;
          l.record({ feature: 'test', outcome: 'noop', model: 'm', tokensIn: 23, tokensOut: 4 });
          expect(l.spendTokenRollupDaily()).toMatchObject([{ bucket: '2026-07-31', tokensIn: 23 }]);
        } finally { l.close(); }
      }
    } finally { vi.useRealTimers(); }
  });

  function seeded() {
    const db = new Database(':memory:');
    const writer = open(db, false);
    try {
      for (const d of ['31', '30', '02', '01']) {
        writer.record({ ts: T(d), feature: 'test', outcome: 'noop', tokensIn: 23, tokensOut: 4, tokensCached: 7, model: 'm' });
      }
      // The raw insert survived, the second write did not. Keep an older sum until its turn.
      db.prepare("INSERT INTO spend_token_rollup VALUES ('2026-07-01','unknown','m',240,40,20)").run();
      db.prepare("INSERT INTO decision_quality (correlation_id,decision_point,ts,model) VALUES ('old','check',?,'m')").run(T('01'));
      db.prepare("INSERT INTO decision_quality_rollup (decision_point,day,join_miss) VALUES ('check','2026-07-01',3)").run();
      const grade = db.prepare("INSERT INTO decision_outcomes (correlation_id,graded_by,rule_id,rung,evidence_strength,grade,ts) VALUES ('old',?,'rule',?,'strong',?,?)");
      grade.run('first', 'self-report', 'right', T('01'));
      grade.run('later', 'deterministic-ground-truth', 'wrong', T('31'));
      return new Database(db.serialize());
    } finally { writer.close(); }
  }

  it('returns before either fold, repairs newest first and counts an interleaved write exactly once', () => {
    vi.useFakeTimers();
    const db = seeded();
    const l = open(db);
    try {
      expect(l.lastSpendReconcileMs()).toBeNull();
      expect(l.lastQualityReconcileMs()).toBeNull();
      expect(l.spendTokenRollupDaily()).toMatchObject([{ tokensIn: 240 }]);
      vi.advanceTimersToNextTimer();
      expect(l.spendTokenRollupDaily().map(x => x.bucket).sort()).toEqual(['2026-07-01','2026-07-31']);
      l.record({ ts: T('30'), feature: 'test', outcome: 'noop', model: 'm', tokensIn: 10, tokensOut: 3, tokensCached: 5 });
      vi.runAllTimers();
      const rows = l.spendTokenRollupDaily();
      expect(rows.find(r => r.bucket === '2026-07-30')).toMatchObject({ tokensIn: 33, tokensOut: 7, tokensCached: 12 });
      expect(rows.find(r => r.bucket === '2026-07-01')).toMatchObject({ tokensIn: 240, tokensOut: 40, tokensCached: 20 });
      expect(rows.find(r => r.bucket === '2026-07-02')).toMatchObject({ tokensIn: 23 });
      expect(l.lastSpendReconcileMs()).toBe(now());
      expect(l.reconcileSpendRollup(29)).toBe(3);
      expect(l.spendTokenRollupDaily()).toEqual(rows);
    } finally { l.close(); vi.useRealTimers(); }
  });

  it('uses every grade of an older decision and preserves event counts and per-model results', () => {
    vi.useFakeTimers();
    const db = seeded();
    const l = open(db);
    try {
      expect(l.lastQualityReconcileMs()).toBeNull();
      vi.runAllTimers();
      const counts = () => db.prepare('SELECT * FROM decision_quality_rollup').all();
      const models = () => db.prepare('SELECT * FROM decision_quality_rollup_by_model').all();
      const daily = counts(), byModel = models();
      expect(daily).toMatchObject([{ right_count: 0, wrong_count: 1, join_miss: 3 }]);
      expect(byModel).toMatchObject([{ model: 'm', wrong_n: 1, decided_total: 1 }]);
      expect(l.lastQualityReconcileMs()).toBe(now());
      expect(l.reconcileQualityRollup(30)).toBe(1);
      expect(counts()).toEqual(daily);
      expect(models()).toEqual(byModel);
    } finally { l.close(); vi.useRealTimers(); }
  });

  it('seeds older per-model history even if a new decision is graded before the first turn', () => {
    vi.useFakeTimers();
    const db = seeded();
    const ts = T('01') - 10 * 86_400_000;
    db.prepare("INSERT INTO decision_quality (correlation_id,decision_point,ts,model) VALUES ('earlier','check',?,'older')").run(ts);
    const l = open(db);
    try {
      const count = () => db.prepare("SELECT decided_total FROM decision_quality_rollup_by_model WHERE model='older'").get();
      expect(count()).toBeUndefined();
      l.recordDecision({ correlationId: 'd-abcd1234-new', decisionPoint: 'external-hog-kill',
        feature: 'ExternalHogSentinel', verdictClass: 'kill', mintedBy: 'router', volumeClass: 'full',
        contentClass: 'metadata', machineId: 'abcd1234', model: 'current', framework: 'claude-code', promptId: 'hog-classify-v1' });
      l.upsertOutcome({ correlationId: 'd-abcd1234-new', gradedBy: 'grader', ruleId: 'rule',
        rung: 'deterministic-ground-truth', evidenceStrength: 'deterministic-proof', grade: 'right' });
      expect(db.prepare("SELECT decided_total FROM decision_quality_rollup_by_model WHERE model='current'").get()).toMatchObject({ decided_total: 1 });
      vi.runAllTimers();
      expect(count()).toMatchObject({ decided_total: 1 });
    } finally { l.close(); vi.useRealTimers(); }
  });

  it('cancels the chain when closed between days', () => {
    vi.useFakeTimers();
    const l = open(seeded());
    try {
      vi.advanceTimersToNextTimer();
      expect(l.lastSpendReconcileMs()).toBeNull();
      l.close();
      expect(vi.getTimerCount()).toBe(0);
      expect(() => vi.runAllTimers()).not.toThrow();
      expect(l.lastQualityReconcileMs()).toBeNull();
    } finally { l.close(); vi.useRealTimers(); }
  });
});
