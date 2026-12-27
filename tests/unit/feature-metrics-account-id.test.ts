// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * CMT-2876 — each per-feature metrics row names the pool account that served the call
 * (when the provider named one), so "which account were the gate calls that missed their
 * deadline on" is answerable per component. The failure kind is the existing errorClass.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import Database from 'better-sqlite3';
import {
  CircuitBreakingIntelligenceProvider,
  setFeatureMetricsRecorder,
  type FeatureMetricsRecorder,
} from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';
import { _resetDecisionQualityForTest } from '../../src/core/decisionQualityTypes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

function fakeBreaker(): any {
  return {
    acquire: () => ({ allow: true, retryAfterMs: 1000 }),
    acquireOrWait: vi.fn(async () => ({ allow: true, retryAfterMs: 1000 })),
    onResolved: vi.fn(),
    onRateLimited: vi.fn(),
    release: vi.fn(),
  };
}

const recorded: Array<Record<string, unknown>> = [];
const recorder: FeatureMetricsRecorder = { record: (e) => { recorded.push(e as Record<string, unknown>); } };

afterEach(() => {
  setFeatureMetricsRecorder(null);
  _resetDecisionQualityForTest();
  recorded.length = 0;
});

describe('metrics row carries the serving account (CMT-2876)', () => {
  it('a success names the account the provider reported last (the one that answered)', async () => {
    setFeatureMetricsRecorder(recorder);
    const inner: IntelligenceProvider = {
      evaluate: async (_p, o) => {
        o?.onModel?.({ model: 'gpt-x', framework: 'codex-cli', accountId: 'a' });
        o?.onModel?.({ model: 'gpt-x', framework: 'codex-cli', accountId: 'b' }); // failover
        return 'ok';
      },
    };
    await new CircuitBreakingIntelligenceProvider(inner, fakeBreaker())
      .evaluate('x', { attribution: { component: 'CoherenceReviewer' } });
    expect(recorded[0]).toMatchObject({ feature: 'CoherenceReviewer', framework: 'codex-cli', accountId: 'b' });
  });

  it('an error row names the account and keeps its error class', async () => {
    setFeatureMetricsRecorder(recorder);
    const inner: IntelligenceProvider = {
      evaluate: async (_p, o) => {
        o?.onModel?.({ model: 'gpt-x', framework: 'codex-cli', accountId: 'a' });
        throw Object.assign(new Error('timed out'), { killed: true });
      },
    };
    await expect(
      new CircuitBreakingIntelligenceProvider(inner, fakeBreaker())
        .evaluate('x', { attribution: { component: 'UnjustifiedStopGate' } }),
    ).rejects.toThrow();
    expect(recorded[0]).toMatchObject({ outcome: 'error', accountId: 'a', errorClass: 'timeout' });
  });

  it('no account named ⇒ no accountId on the row', async () => {
    setFeatureMetricsRecorder(recorder);
    const inner: IntelligenceProvider = {
      evaluate: async (_p, o) => { o?.onModel?.({ model: 'haiku', framework: 'claude-code' }); return 'ok'; },
    };
    await new CircuitBreakingIntelligenceProvider(inner, fakeBreaker()).evaluate('x', { attribution: { component: 'G' } });
    expect(recorded[0]).not.toHaveProperty('accountId');
  });

  it('the ledger stores account_id (null when absent) and adds the column to an old DB', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-account-'));
    const dbPath = path.join(dir, 'old.db');
    try {
      const seed = new Database(dbPath);
      seed.exec(`CREATE TABLE feature_metrics (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, feature TEXT NOT NULL,
        kind TEXT NOT NULL, outcome TEXT NOT NULL, tokens_in INTEGER, tokens_out INTEGER,
        latency_ms INTEGER, model TEXT, waited INTEGER NOT NULL DEFAULT 0, wait_ms INTEGER, verdict_id TEXT)`);
      seed.close();
      for (let open = 0; open < 2; open++) {
        const l = new FeatureMetricsLedger({ dbPath });
        if (open === 0) {
          l.record({ feature: 'G', outcome: 'error', errorClass: 'rate-limit', accountId: 'codex-a' });
          l.record({ feature: 'G', outcome: 'unclassified' });
        }
        l.close();
      }
      const raw = new Database(dbPath, { readonly: true });
      const vals = (raw.prepare(`SELECT account_id FROM feature_metrics ORDER BY id`).all() as Array<{ account_id: string | null }>)
        .map((r) => r.account_id);
      raw.close();
      expect(vals).toEqual(['codex-a', null]);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/feature-metrics-account-id.test.ts' });
    }
  });

  it('FINDING 3: a refused account_id ALTER keeps the prior insert shape; the ledger opens and records', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-account-refused-'));
    const dbPath = path.join(dir, 'refused.db');
    try {
      const l = new FeatureMetricsLedger({
        dbPath,
        // A real database whose account_id ALTER is refused (a locked or read-only schema).
        databaseFactory: (p: string) => {
          const db = new Database(p);
          const exec = db.exec.bind(db);
          (db as unknown as { exec: (sql: string) => unknown }).exec = (sql: string) => {
            if (/ADD COLUMN account_id/.test(sql)) throw new Error('ALTER refused');
            return exec(sql);
          };
          return db;
        },
      });
      l.record({ feature: 'G', outcome: 'error', errorClass: 'rate-limit', accountId: 'codex-a' });
      l.close();
      const raw = new Database(dbPath, { readonly: true });
      const cols = (raw.prepare(`PRAGMA table_info(feature_metrics)`).all() as Array<{ name: string }>).map((c) => c.name);
      const rows = raw.prepare(`SELECT feature, error_class FROM feature_metrics`).all();
      raw.close();
      expect(cols).not.toContain('account_id');
      expect(rows).toEqual([{ feature: 'G', error_class: 'rate-limit' }]);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/feature-metrics-account-id.test.ts' });
    }
  });
});

describe('installed version on model calls', () => {
  it('records the package version on new calls and leaves ordinary events alone', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-version-'));
    const dbPath = path.join(dir, 'calls.db');
    const ledger = new FeatureMetricsLedger({ dbPath });
    try {
      setFeatureMetricsRecorder(ledger);
      const inner: IntelligenceProvider = { evaluate: async () => 'ok' };
      await new CircuitBreakingIntelligenceProvider(inner, fakeBreaker()).evaluate('test', { attribution: { component: 'G' } });
      ledger.record({ feature: 'G', outcome: 'error' });
      ledger.record({ feature: 'G', kind: 'event', outcome: 'fired' });
      const raw = new Database(dbPath, { readonly: true });
      try {
        const version = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
        expect(raw.prepare('SELECT instar_version FROM feature_metrics ORDER BY id').pluck().all()).toEqual([version, version, null]);
      } finally { raw.close(); }
    } finally {
      ledger.close();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/feature-metrics-account-id.test.ts' });
    }
  });

  it('adds the version once without dating old calls or breaking the old reader', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-version-old-'));
    const dbPath = path.join(dir, 'old.db');
    const old = new Database(dbPath);
    try {
      old.exec(`CREATE TABLE feature_metrics (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, feature TEXT NOT NULL,
        kind TEXT NOT NULL, outcome TEXT NOT NULL, tokens_in INTEGER, tokens_out INTEGER,
        latency_ms INTEGER, model TEXT, waited INTEGER NOT NULL DEFAULT 0, wait_ms INTEGER, verdict_id TEXT, account_id TEXT);
        INSERT INTO feature_metrics (ts, feature, kind, outcome) VALUES (1, 'old', 'llm', 'fired')`);
      const reader = old.prepare('SELECT feature FROM feature_metrics ORDER BY id').pluck();
      const first = new FeatureMetricsLedger({ dbPath });
      first.record({ feature: 'new', outcome: 'fired' });
      first.close();
      const schema = old.pragma('schema_version', { simple: true });
      new FeatureMetricsLedger({ dbPath }).close();
      expect(old.pragma('schema_version', { simple: true })).toBe(schema);
      expect(reader.all()).toEqual(['old', 'new']);
      expect(old.prepare('SELECT instar_version FROM feature_metrics ORDER BY id').pluck().all()).toEqual([null, expect.any(String)]);
    } finally {
      old.close();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/feature-metrics-account-id.test.ts' });
    }
  });
});
