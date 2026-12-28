/** Verdicts of judged samples (S1874): what is stored, what is refused, and that no winning grade moves. */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { FeatureMetricsLedger, type JudgedSampleVerdict } from '../../src/monitoring/FeatureMetricsLedger.js';
import { conversationOf, parseJudgedSample } from '../../src/core/DecisionQualityRecorderImpl.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const open: FeatureMetricsLedger[] = [];
let dir: string | null = null;
const ledger = (dbPath = ':memory:') => { const l = new FeatureMetricsLedger({ dbPath }); open.push(l); return l; };
const decide = (l: FeatureMetricsLedger, correlationId: string, conversation?: string) =>
  l.recordDecision({ correlationId, decisionPoint: 'messaging-tone-gate', conversation });
const verdict = (correlationId: string, v: JudgedSampleVerdict['verdict'] = 'right', certain = true): JudgedSampleVerdict =>
  ({ correlationId, rule: 'sample-reading-v1', verdict: v, certain });
const counts = (l: FeatureMetricsLedger) => l.judgedSampleCounts().get('messaging-tone-gate');

afterEach(() => {
  for (const l of open.splice(0)) l.close();
  if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/decision-judged-samples.test.ts' });
  dir = null;
});

describe('judged samples of model decisions', () => {
  it('stores a verdict once: an exact repeat after a restart adds nothing, a different one is refused and the first stays', () => {
    const l = ledger();
    decide(l, 'd-1'); decide(l, 'd-2');
    expect(l.addJudgedSample('telegram:topic:7', 'session-before', [verdict('d-1')])).toEqual({ ok: true, added: 1, repeated: 0 });
    // The answer got lost, the session restarted under a new id, and the call now carries one more verdict.
    expect(l.addJudgedSample('telegram:topic:7', 'session-after', [verdict('d-1'), verdict('d-2', 'wrong')]))
      .toEqual({ ok: true, added: 1, repeated: 1 });
    expect(l.addJudgedSample('telegram:topic:7', 'session-after', [verdict('d-1', 'wrong')]))
      .toEqual({ ok: false, reason: 'different-verdict', ids: ['d-1'] });
    expect(counts(l)!.stated).toEqual({ right: 1, wrong: 1, unknown: 0, disputed: 0, doubtful: 0, judges: 1 });
  });

  it('takes all or none: one id that is not in the record refuses the whole sample', () => {
    const l = ledger();
    decide(l, 'd-1');
    expect(l.addJudgedSample('telegram:topic:7', null, [verdict('d-1'), verdict('d-missing')]))
      .toEqual({ ok: false, reason: 'unknown-decisions', ids: ['d-missing'] });
    expect(counts(l)).toBeUndefined();
  });

  it('refuses a decision about the judge\'s own conversation, and keeps shown and stated apart', () => {
    const l = ledger();
    decide(l, 'd-old');
    expect(l.addJudgedSample('telegram:topic:7', null, [verdict('d-old')]).ok).toBe(true);
    // From here on the place names its conversation. The older verdict stays "stated".
    decide(l, 'd-own', 'telegram:topic:7'); decide(l, 'd-other', 'telegram:topic:8');
    expect(l.addJudgedSample('telegram:topic:7', null, [verdict('d-own')]))
      .toEqual({ ok: false, reason: 'own-conversation', ids: ['d-own'] });
    expect(l.addJudgedSample('telegram:topic:7', null, [verdict('d-other', 'wrong', false)]).ok).toBe(true);
    expect(counts(l)).toEqual({
      shown: { right: 0, wrong: 1, unknown: 0, disputed: 0, doubtful: 1, judges: 1 },
      stated: { right: 1, wrong: 0, unknown: 0, disputed: 0, doubtful: 0, judges: 1 },
    });
  });

  it('counts a decision once when two judges disagree', () => {
    const l = ledger();
    decide(l, 'd-1');
    l.addJudgedSample('telegram:topic:7', null, [verdict('d-1')]);
    l.addJudgedSample('telegram:topic:8', null, [verdict('d-1', 'wrong')]);
    expect(counts(l)!.stated).toEqual({ right: 0, wrong: 0, unknown: 0, disputed: 1, doubtful: 0, judges: 2 });
  });

  it('leaves the winning grade as it was', () => {
    const l = ledger();
    decide(l, 'd-1');
    l.upsertOutcome({ correlationId: 'd-1', gradedBy: 'DecisionGrading', ruleId: 'tone-window-unknown-v1',
      rung: 'deterministic-ground-truth', evidenceStrength: 'negative-evidence', grade: 'unknown' });
    const before = [l.getWinningGrades(['d-1']), l.decisionGradeBreakdown()];
    l.addJudgedSample('telegram:topic:7', null, [verdict('d-1', 'wrong')]);
    expect([l.getWinningGrades(['d-1']), l.decisionGradeBreakdown()]).toEqual(before);
  });

  it('works on a database made before these tables existed, and stores one row from two connections', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'judged-samples-'));
    const dbPath = path.join(dir, 'feature-metrics.db');
    const old = new Database(dbPath);
    old.exec(`CREATE TABLE decision_quality (correlation_id TEXT PRIMARY KEY, decision_point TEXT NOT NULL, feature TEXT,
      ts INTEGER NOT NULL, verdict_class TEXT, minted_by TEXT, volume_class TEXT, content_class TEXT, machine_id TEXT, model TEXT,
      framework TEXT, prompt_id TEXT, recheck_count INTEGER NOT NULL DEFAULT 0, next_recheck_ts INTEGER)`);
    old.prepare('INSERT INTO decision_quality (correlation_id, decision_point, ts) VALUES (?, ?, ?)').run('d-1', 'messaging-tone-gate', Date.now());
    old.close();
    const a = ledger(dbPath); const b = ledger(dbPath);
    expect(a.addJudgedSample('telegram:topic:7', null, [verdict('d-1')])).toEqual({ ok: true, added: 1, repeated: 0 });
    expect(b.addJudgedSample('telegram:topic:7', null, [verdict('d-1')])).toEqual({ ok: true, added: 0, repeated: 1 });
    expect(counts(b)!.stated.right).toBe(1);
  });

  it('reads the conversation where a place names it, in the form a calling session has', () => {
    expect(conversationOf({ topicId: 8 })).toBe('telegram:topic:8');
    expect(conversationOf({ conversationKey: 'telegram:8' })).toBe('telegram:topic:8');
    expect(conversationOf({ other: 8 })).toBeUndefined();
    expect(conversationOf(undefined)).toBeUndefined();
  });

  it('refuses a body with any further field, without "own", or with "own": true', () => {
    const entry = { id: 'd-1', verdict: 'right', certain: true, own: false };
    const body = (v: unknown, more = {}) => parseJudgedSample({ rule: 'sample-reading-v1', verdicts: [v], ...more });
    expect(body(entry)).toEqual([verdict('d-1')]);
    expect(body({ ...entry, note: 'words of a message' })).toMatch(/exactly id, verdict, certain and own/);
    expect(body(entry, { judge: 'somebody' })).toMatch(/exactly rule and verdicts/);
    expect(body({ id: 'd-1', verdict: 'right', certain: true })).toMatch(/own must be false/);
    expect(body({ ...entry, own: true })).toMatch(/own must be false/);
    expect(parseJudgedSample({ rule: 'words of a message', verdicts: [entry] })).toMatch(/short name with its version/);
    expect(parseJudgedSample({ rule: 'sample-reading-v1', verdicts: [entry, entry] })).toMatch(/stands twice/);
    expect(parseJudgedSample({ rule: 'sample-reading-v1', verdicts: Array(101).fill(entry) })).toMatch(/1 to 100/);
  });
});
