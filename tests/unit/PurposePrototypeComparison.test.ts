/**
 * S11 amendment ask 4: the observe-mode comparison with Project Alignment's verdict files, and the match rule
 * (docs/specs/project-momentum-s11-purpose-review.md, "Amendment after PR review").
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { planCutover } from '../../src/core/PurposeCutover.js';
import {
  parsePrototypeVerdict, s11Class, compareVerdicts, topicOfActivity, prototypeFolders, pairFolder, prototypeComparisonExtension,
  graduationEvidence, recordedComparisons, PROTOTYPE_GRACE_MS, resolvePrototypeComparison, hasPrototypeCheckFolders, DEFAULT_PROTOTYPE_VERDICTS_REL, type PrototypeReader,
} from '../../src/core/PurposePrototypeComparison.js';
import { zonedInstant } from '../../src/core/PurposeSchedule.js';
import { validatePurposeBody } from '../../src/core/PurposeReviewRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { PurposePassContext, PurposeWrite } from '../../src/core/PurposeReviewService.js';

const ZONE = 'America/Los_Angeles';
const rec = (type: string, body: Record<string, unknown>, conversationKey = 'momentum:purpose'): MomentumUnionEntry => ({ origin: 'm1', data: { recordType: type, writerRole: 'server', conversationKey, recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body } });

describe('S11 amendment ask 4: reading the prototype\'s verdict files (match rule 3)', () => {
  it('reads every format the prototype has written, taking the first verdict word on its section-3 line', () => {
    expect(parsePrototypeVerdict('# engine-optimization verdict (window)\n\n## 3. Verdict: drifted\n## 4. Drift: ...')?.cls).toBe('drifted');
    expect(parsePrototypeVerdict('# Verdict: increasing-throughput (29 Nov check)\n\n## 3. Verdict: aligned (with the Laptop deliverable at risk)')?.cls).toBe('aligned');
    expect(parsePrototypeVerdict('# x verdict\n3. Verdict: partly. Merges 33/24h vs target 120')?.cls).toBe('partly');
    expect(parsePrototypeVerdict('## 3. Verdict today\n\n**partly.** It advanced the purpose (drifted later)')?.cls).toBe('partly');
    expect(parsePrototypeVerdict('## 3. Verdict: partly (drifted toward the #133 side quest)')?.cls).toBe('partly');
    expect(parsePrototypeVerdict('## 3. Verdict: blocked (on the shared test line)')?.cls).toBe('quiet');
    expect(parsePrototypeVerdict('## 3. Verdict: unreachable (session on the Laptop)')?.cls).toBe('unreachable');
    expect(parsePrototypeVerdict('# title only\nno verdict section here')).toBeNull();
    expect(parsePrototypeVerdict('## 3. Verdict: see below\n\nnothing usable')).toBeNull();
  });
  it('names the project from the activity file\'s first line', () => {
    expect(topicOfActivity('# Engine Feature Optimization (topic 141868): activity Sun 09:00 PT to now\n')).toBe(141868);
    expect(topicOfActivity('# no topic here')).toBeNull();
  });
});

describe('S11 amendment ask 4: the match rule (rules 1 and 4)', () => {
  it('a date-only folder pairs with the daily slot of that date; a timed folder with the nearest window slot within 90 minutes', () => {
    const folders = prototypeFolders(['purpose-check-20261128', 'purpose-check-20261129-0709', 'purpose-check-20261129-0900', 'purpose-check-20261129-1300', 'alignment-20261128', 'BRIEF.md']);
    expect(folders).toHaveLength(4);
    expect(pairFolder({ slotId: 'daily-20261128', kind: 'daily', scheduledAt: 0, windowEnd: 0 }, folders, ZONE)?.name).toBe('purpose-check-20261128');
    const nine = zonedInstant(2026, 11, 29, '09:00', ZONE);
    expect(pairFolder({ slotId: 'window-20261129-0900', kind: 'window', scheduledAt: nine, windowEnd: nine }, folders, ZONE)?.name).toBe('purpose-check-20261129-0900');
    const five = zonedInstant(2026, 11, 29, '17:00', ZONE);
    expect(pairFolder({ slotId: 'window-20261129-1700', kind: 'window', scheduledAt: five, windowEnd: five }, folders, ZONE)).toBeNull();
  });
  it('maps both sides to classes; couldn\'t-check and an unparsed file are not comparable', () => {
    expect(s11Class('no-delivery-observed')).toBe('quiet');
    expect(s11Class('not-started')).toBe('quiet');
    expect(s11Class('couldnt-check')).toBeNull();
    expect(compareVerdicts('aligned', { cls: 'aligned' })).toBe('agree');
    expect(compareVerdicts('no-delivery-observed', { cls: 'quiet' })).toBe('agree');
    expect(compareVerdicts('unreachable', { cls: 'quiet' })).toBe('disagree');
    expect(compareVerdicts('drifted', { cls: 'partly' })).toBe('disagree');
    expect(compareVerdicts('couldnt-check', { cls: 'aligned' })).toBe('not-comparable:s11-couldnt-check');
    expect(compareVerdicts('aligned', null)).toBe('not-comparable:prototype-unparsed');
  });
});

describe('S11 amendment ask 4: the comparison step in observe mode', () => {
  const nine = zonedInstant(2026, 11, 29, '09:00', ZONE);
  const slot = rec('purpose-slot', { slotId: 'window-20261129-0900', kind: 'window', state: 'complete', scheduledAt: nine, windowStart: nine - 4 * 3_600_000, windowEnd: nine, leaseEpoch: 3 });
  const verdict = (key: string, v: string) => rec('purpose-verdict', { conversationKey: key, slotId: 'window-20261129-0900', leaseEpoch: 3, verdict: v }, key);
  const files: Record<string, string> = {
    'engine-optimization-activity.md': '# Engine (topic 141868): activity\n', 'engine-optimization-verdict.md': '## 3. Verdict: aligned (trial running)\n',
    'pipeline-strategy-activity.md': '# Pipeline (topic 150026): activity\n', 'pipeline-strategy-verdict.md': '3. Verdict: aligned.\n',
  };
  const reader = (over: Partial<PrototypeReader> = {}): PrototypeReader => ({
    list: () => ['purpose-check-20261129-0900'], files: () => Object.keys(files), read: (_f, file) => files[file] ?? null, ...over,
  });
  const run = async (entries: MomentumUnionEntry[], now: number, mode: 'observe' | 'dispatch' = 'observe', r: PrototypeReader | null = reader()) => {
    const writes: PurposeWrite[] = [];
    const ctx: PurposePassContext = { epoch: 3, mode, now, entries, write: (w) => { writes.push(w); return { outcome: 'emitted' }; }, ask: async () => ({ kind: 'refused', why: 'error' }), registry: [] };
    await prototypeComparisonExtension({ reader: () => r, zone: () => ZONE }).onTick!(ctx);
    return writes;
  };

  it('S11 case 136: records one valid row per verdict, agree or disagree, read-only from the prototype folder', async () => {
    const writes = await run([slot, verdict('telegram:141868', 'aligned'), verdict('telegram:150026', 'drifted')], nine + 3_600_000);
    expect(writes.map((w) => [w.conversationKey, w.body.outcome])).toEqual([['telegram:141868', 'agree'], ['telegram:150026', 'disagree']]);
    expect(writes[1].body).toMatchObject({ subjectType: 'prototype-comparison', s11Verdict: 'drifted', prototypeVerdict: 'aligned', prototypeRef: 'purpose-check-20261129-0900/pipeline-strategy-verdict.md' });
    for (const w of writes) expect(() => validatePurposeBody('purpose-outcome', w.body)).not.toThrow();
    // Once recorded, never recorded again.
    const recorded = writes.map((w) => rec(w.type, w.body, w.conversationKey));
    expect(await run([slot, verdict('telegram:141868', 'aligned'), verdict('telegram:150026', 'drifted'), ...recorded], nine + 3_600_000)).toEqual([]);
    expect(recordedComparisons(recorded).size).toBe(2);
  });

  it('a missing prototype verdict waits out its grace period, then is recorded not comparable; nothing runs in dispatch mode or without a folder', async () => {
    const key = 'telegram:145097';
    expect(await run([slot, verdict(key, 'aligned')], nine + 3_600_000)).toEqual([]);
    const late = await run([slot, verdict(key, 'aligned')], nine + PROTOTYPE_GRACE_MS + 1);
    expect(late.map((w) => w.body.outcome)).toEqual(['not-comparable:no-prototype-verdict']);
    expect(await run([slot, verdict('telegram:141868', 'aligned')], nine + 3_600_000, 'dispatch')).toEqual([]);
    expect(await run([slot, verdict('telegram:141868', 'aligned')], nine + 3_600_000, 'observe', null)).toEqual([]);
    // An unlistable folder records nothing (never "no prototype verdict"), and is retried next tick.
    expect(await run([slot, verdict(key, 'aligned')], nine + PROTOTYPE_GRACE_MS + 1, 'observe', reader({ list: () => null }))).toEqual([]);
    // A folder whose listing fails, or with a file that exists but cannot be read, is unknown: nothing is recorded,
    // even past the grace period, and the next tick retries.
    expect(await run([slot, verdict(key, 'aligned')], nine + PROTOTYPE_GRACE_MS + 1, 'observe', reader({ files: () => null }))).toEqual([]);
    expect(await run([slot, verdict('telegram:141868', 'aligned')], nine + PROTOTYPE_GRACE_MS + 1, 'observe', reader({ read: (_f, file) => (file === 'pipeline-strategy-verdict.md' ? { failed: 'EACCES' } : files[file] ?? null) }))).toEqual([]);
  });

  it('graduation evidence counts slots and comparable pairs only', () => {
    const rows = [
      rec('purpose-outcome', { subjectType: 'prototype-comparison', slotId: 'w1', outcome: 'agree' }, 'telegram:1'),
      rec('purpose-outcome', { subjectType: 'prototype-comparison', slotId: 'w1', outcome: 'disagree' }, 'telegram:2'),
      rec('purpose-outcome', { subjectType: 'prototype-comparison', slotId: 'w1', outcome: 'not-comparable:s11-couldnt-check' }, 'telegram:3'),
      slot, rec('purpose-slot', { slotId: 'daily-20261129', kind: 'daily', state: 'complete' }), rec('purpose-slot', { slotId: 'daily-20261130', kind: 'daily', state: 'claimed' }),
    ];
    expect(graduationEvidence(rows)).toEqual({ dailyReviews: 1, windowChecks: 1, comparable: 2, agreed: 1, agreement: 0.5, notComparable: { 'not-comparable:s11-couldnt-check': 1 } });
  });
});

describe('S11 amendment ask 4: the comparison is required whenever prototype verdicts exist', () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-proto-'));
  const clean = (d: string) => SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/PurposePrototypeComparison.test.ts:cleanup' });
  it('S11 case 139: an agent with no config whose default-path verdict folders exist is gated on the comparison', () => {
    const dir = tmp();
    try {
      fs.mkdirSync(path.join(dir, DEFAULT_PROTOTYPE_VERDICTS_REL, 'purpose-check-20261129-0900'), { recursive: true });
      const c = resolvePrototypeComparison({ configuredDir: undefined, projectDir: dir, waiver: undefined });
      expect(c).toEqual({ dir: path.join(dir, DEFAULT_PROTOTYPE_VERDICTS_REL), required: true, waived: false });
      const slots = (kind: string, n: number) => Array.from({ length: n }, (_, i) => rec('purpose-slot', { slotId: `${kind}-${i}`, kind, state: 'complete', scheduledAt: i + 1 }));
      const entries = [...slots('daily', 7), ...slots('window', 21), rec('momentum-state', { kind: 'purpose-close-policy', policy: 'hold', at: 1, cardId: 'wc' }, 'momentum:agent')];
      const plan = planCutover({ entries, configuredDir: null, dispatchDir: '/d', observeDir: '/o', prototypeDir: null, prototypeVerdictsDir: c.dir, prototypeVerdictsRequired: c.required, prototypeComparisonWaived: c.waived, now: 1 });
      expect(plan).toEqual({ ok: false, reason: 'comparison-too-few-pairs' });
      // Only an explicit waiver lifts it.
      const waived = resolvePrototypeComparison({ configuredDir: undefined, projectDir: dir, waiver: 'none' });
      expect(waived).toMatchObject({ required: false, waived: true });
      expect(planCutover({ entries, configuredDir: null, dispatchDir: '/d', observeDir: '/o', prototypeDir: null, prototypeVerdictsDir: waived.dir, prototypeVerdictsRequired: waived.required, prototypeComparisonWaived: true, now: 1 }).ok).toBe(true);
      // Any other waiver value is not a waiver.
      expect(resolvePrototypeComparison({ configuredDir: undefined, projectDir: dir, waiver: 'off' }).required).toBe(true);
    } finally { clean(dir); }
  });
  it('a relative configured folder resolves against the project directory; no folder anywhere is not required', () => {
    const dir = tmp();
    try {
      expect(resolvePrototypeComparison({ configuredDir: 'alignment', projectDir: dir, waiver: undefined })).toEqual({ dir: path.join(dir, 'alignment'), required: true, waived: false });
      expect(resolvePrototypeComparison({ configuredDir: '/abs/x', projectDir: dir, waiver: undefined }).dir).toBe('/abs/x');
      expect(resolvePrototypeComparison({ configuredDir: undefined, projectDir: dir, waiver: undefined })).toEqual({ dir: null, required: false, waived: false });
      // A default folder with no check folders in it holds no prototype verdicts.
      fs.mkdirSync(path.join(dir, DEFAULT_PROTOTYPE_VERDICTS_REL), { recursive: true });
      expect(hasPrototypeCheckFolders(path.join(dir, DEFAULT_PROTOTYPE_VERDICTS_REL))).toBe(false);
    } finally { clean(dir); }
  });
});
