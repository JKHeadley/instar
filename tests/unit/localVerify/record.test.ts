/**
 * Tier-1 tests for the local-verify record: validation, keys and the
 * commit-status description (spec local-verify-merge-authority.md §2 steps 6–7, Keys).
 */

import { describe, it, expect } from 'vitest';
import {
  FLAKY_RETRIED_MAX, validateRecord, recordKey, executionKey, statusDescription, stateLabel, type LocalVerifyRecord,
} from '../../../src/localVerify/record.js';
import { LOCAL_VERIFY_LIMITS } from '../../../src/localVerify/policy.js';

const H = 'a'.repeat(40);
const B = 'b'.repeat(40);
const T = 'c'.repeat(40);

function rec(over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord {
  return {
    repo: 'JKHeadley/instar', pr: 2190, headSha: H, baseSha: B, baseRefName: 'main', mergeTree: T,
    lanes: [
      { name: 'unit', gating: true, files: 1800, tests: 48211, passed: 48000, failed: 0, skipped: 200, todo: 11, seconds: 540 },
      { name: 'integration', gating: true, files: 400, tests: 6120, passed: 6100, failed: 0, skipped: 20, todo: 0, seconds: 1500 },
      { name: 'e2e', gating: true, files: 210, tests: 1980, passed: 1970, failed: 0, skipped: 10, todo: 0, seconds: 900 },
    ],
    nodeVersion: 'v24.1.0', machineId: 'm_studio', startedAt: '2026-10-21T10:00:00.000Z', finishedAt: '2026-10-21T10:47:12.000Z',
    outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
    verifierVersion: '1.3.1204', policyHash: 'f'.repeat(64), ...over,
  };
}

describe('validateRecord', () => {
  it('accepts a well-formed record', () => {
    expect(validateRecord(rec())).toMatchObject({ ok: true });
  });
  it.each([
    ['headSha', { headSha: 'A'.repeat(40) }],
    ['headSha', { headSha: 'a'.repeat(39) }],
    ['baseSha', { baseSha: 'xyz' }],
    ['mergeTree', { mergeTree: '' }],
    ['pr', { pr: 0 }],
    ['pr', { pr: -3 }],
    ['pr', { pr: 1.5 }],
    ['pr', { pr: '12' as never }],
    ['repo', { repo: 'not a repo' }],
    ['baseRefName', { baseRefName: 'bad..ref' }],
    ['baseRefName', { baseRefName: 'has space' }],
    ['outcome', { outcome: 'passed' as never }],
    ['harnessChanging', { harnessChanging: 'no' as never }],
    ['startedAt', { startedAt: 'yesterday' }],
    ['finishedAt<startedAt', { finishedAt: '2026-10-21T09:00:00.000Z' }],
    ['lanes', { lanes: [{ name: 'unit' } as never] }],
    ['policyHash', { policyHash: '' }],
  ])('rejects bad %s', (field, over) => {
    const v = validateRecord(rec(over as Partial<LocalVerifyRecord>));
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors).toContain(field);
  });
  it('an error that stopped before the merge tree may carry an empty mergeTree; nothing else may', () => {
    expect(validateRecord(rec({ outcome: 'error', errorStep: 'fetch', mergeTree: '' })).ok).toBe(true);
    expect(validateRecord(rec({ outcome: 'failure', mergeTree: '' })).ok).toBe(false);
  });
  it('an independent review is optional; when present it must name a trace path and concur', () => {
    expect(validateRecord(rec({ protectedPath: true, independentReview: { trace: '.instar/instar-dev-traces/t.json', concurred: true } })).ok).toBe(true);
    for (const bad of [{ trace: 'docs/t.json', concurred: true }, { trace: '.instar/instar-dev-traces/t.json', concurred: false }, null, 'x']) {
      const v = validateRecord({ ...rec(), independentReview: bad } as unknown);
      expect(v.ok).toBe(false);
      expect(!v.ok && v.errors).toContain('independentReview');
    }
  });

  it('preserves bounded observe evidence but rejects an early red as green authority', () => {
    const evidence = {
      mode: 'observe' as const, outcome: 'red' as const, reason: 'stable-red-observed', elapsedMs: 1200,
      changedFiles: 2, selectedFiles: ['tests/unit/example.test.ts'], selectedCases: 3,
      headSha: H, baseSha: B, repeatedFailedFile: 'tests/unit/example.test.ts',
    };
    expect(validateRecord(rec({ preflight: evidence })).ok).toBe(true); // full lanes decide green
    const enforced = { ...evidence, mode: 'enforce' as const, reason: 'preflight-red' };
    expect(validateRecord(rec({ preflight: enforced })).ok).toBe(false);
    expect(validateRecord(rec({ outcome: 'failure', lanes: [], preflight: enforced })).ok).toBe(true);
    const malformed = validateRecord({ ...rec({ outcome: 'failure', preflight: enforced }), lanes: null });
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.errors).toContain('lanes');
  });

  it('refuses malformed or mismatched preflight evidence before peer import', () => {
    const valid = {
      mode: 'enforce' as const, outcome: 'red' as const, reason: 'preflight-red', elapsedMs: 1200,
      changedFiles: 2, selectedFiles: ['tests/unit/example.test.ts'], selectedCases: 3,
      headSha: H, baseSha: B, repeatedFailedFile: 'tests/unit/example.test.ts',
    };
    const base = rec({ outcome: 'failure', lanes: [] });
    for (const bad of [
      { ...valid, baseSha: T },
      { ...valid, repeatedFailedFile: '../outside.test.ts' },
      { ...valid, selectedFiles: ['/tmp/fake.test.ts'] },
      { ...valid, selectedFiles: Array(6).fill('tests/unit/example.test.ts') },
      { ...valid, elapsedMs: 90_001 },
      { ...valid, selectedCases: 0 },
    ]) {
      const result = validateRecord({ ...base, preflight: bad });
      expect(result.ok, JSON.stringify(bad)).toBe(false);
      if (!result.ok) expect(result.errors).toContain('preflight');
    }
  });

  it('accepts bounded rule-tests evidence on a PR record and refuses malformed or mismatched evidence (peer import path)', () => {
    const valid = {
      mode: 'observe' as const, enforced: false as const, outcome: 'red' as const, reason: 'observed-stable-red', elapsedMs: 8_000,
      listLength: 4, filesRun: ['tests/unit/no-silent-fallbacks.test.ts', 'tests/unit/feature-ladders-coverage.test.ts'],
      truncated: false, listChanged: false, headSha: H, baseSha: B, repeatedFailedFile: 'tests/unit/no-silent-fallbacks.test.ts',
    };
    // A red here never changes the outcome: the full lanes decide green.
    expect(validateRecord(rec({ ruleTests: valid })).ok).toBe(true);
    expect(validateRecord(rec({ ruleTests: { ...valid, mode: 'enforce' } })).ok).toBe(true);
    const { repeatedFailedFile: _r, ...pass } = valid;
    void _r;
    expect(validateRecord(rec({ ruleTests: { ...pass, outcome: 'pass', reason: 'first-run-green' } })).ok).toBe(true);
    expect(validateRecord(rec({ ruleTests: { ...pass, outcome: 'skip', reason: 'list-missing', listLength: 0, filesRun: [] } })).ok).toBe(true);
    const twelve = Array.from({ length: 12 }, (_, n) => `tests/unit/r${n}.test.ts`);
    expect(validateRecord(rec({ ruleTests: { ...pass, outcome: 'pass', listLength: 13, filesRun: twelve, truncated: true } })).ok).toBe(true);
    for (const bad of [
      { ...valid, baseSha: T },
      { ...valid, headSha: T },
      { ...valid, mode: 'off' },
      { ...valid, enforced: true },
      { ...valid, outcome: 'green' },
      { ...valid, elapsedMs: 60_001 },
      { ...valid, elapsedMs: -1 },
      { ...valid, repeatedFailedFile: 'tests/unit/other.test.ts' },
      { ...pass, outcome: 'red' },
      { ...valid, outcome: 'pass' },
      { ...valid, filesRun: ['/tmp/abs.test.ts'] },
      { ...valid, filesRun: ['tests/unit/../x.test.ts'] },
      { ...valid, filesRun: ['tests/e2e/x.test.ts'] },
      { ...pass, outcome: 'pass', listLength: 13, filesRun: [...twelve, 'tests/unit/r12.test.ts'] },
      { ...pass, outcome: 'pass', truncated: true },
      { ...valid, listLength: 1 },
      { ...valid, listChanged: 'yes' },
      { ...valid, extra: 1 },
      null,
      'x',
    ]) {
      const result = validateRecord({ ...rec(), ruleTests: bad } as unknown);
      expect(result.ok, JSON.stringify(bad)).toBe(false);
      if (!result.ok) expect(result.errors).toContain('ruleTests');
    }
    // Never on a main record.
    const main = validateRecord(rec({ kind: 'main', pr: 0, headSha: B, baseSha: B, ruleTests: { ...valid, headSha: B } }));
    expect(main.ok).toBe(false);
    if (!main.ok) expect(main.errors).toContain('ruleTests');
  });

  it('accepts only a complete, bounded, sorted PR failed-file set', () => {
    const files = ['tests/integration/b.test.ts', 'tests/unit/a.test.ts'];
    expect(validateRecord(rec({ outcome: 'failure', failedFiles: files })).ok).toBe(true);
    for (const bad of [
      [], [...files].reverse(), [files[0], files[0]],
      ['tests/unit/../fixtures/a.test.ts'], ['tests/unit/./a.test.ts'], ['src/outside.test.ts'],
      ['tests/unit/a.test.ts', 'tests/unit/b.test.ts', 'tests/unit/c.test.ts', 'tests/unit/d.test.ts'],
    ]) {
      const v = validateRecord(rec({ outcome: 'failure', failedFiles: bad }));
      expect(!v.ok && v.errors).toContain('failedFiles');
    }
    expect(validateRecord(rec({ failedFiles: [files[0]] })).ok).toBe(false);
    expect(validateRecord(rec({ kind: 'main', pr: 0, headSha: B, outcome: 'failure', failedFiles: [files[0]] })).ok).toBe(false);
  });

  it('a main record may carry the peer attempt it answers (a peer ran it for the coordinator); a malformed one is still refused', () => {
    const attempt = { id: 'a'.repeat(32), coordinatorMachineId: 'coord', leaseEpoch: 7 };
    expect(validateRecord(rec({ kind: 'main', pr: 0, headSha: B, attempt })).ok).toBe(true);
    const bad = validateRecord(rec({ kind: 'main', pr: 0, headSha: B, attempt: { ...attempt, id: 'nope' } }));
    expect(!bad.ok && bad.errors).toContain('attempt');
  });

  it('rejects non-objects', () => {
    expect(validateRecord(null)).toEqual({ ok: false, errors: ['not-an-object'] });
  });
});

describe('keys', () => {
  it('record key is (repo, pr, headSha, baseRefName)', () => {
    const k = recordKey('JKHeadley/instar', 5, H, 'main');
    expect(k).not.toBe(recordKey('JKHeadley/instar', 5, H, 'release'));
    expect(k).not.toBe(recordKey('JKHeadley/instar', 6, H, 'main'));
    expect(k).not.toBe(recordKey('JKHeadley/instar', 5, B, 'main'));
    expect(k).toBe(recordKey('JKHeadley/instar', 5, H, 'main'));
  });
  it('record key refuses invalid parts', () => {
    expect(() => recordKey('JKHeadley/instar', 0, H, 'main')).toThrow();
    expect(() => recordKey('JKHeadley/instar', 5, 'abc', 'main')).toThrow();
    expect(() => recordKey('nope', 5, H, 'main')).toThrow();
  });
  it('execution key is (head, base)', () => {
    expect(executionKey(H, B)).toBe(`${H}:${B}`);
    expect(() => executionKey(H, 'x')).toThrow();
  });
});

describe('statusDescription', () => {
  it('puts the state label first, then wall time and lane counts', () => {
    expect(statusDescription(rec())).toBe('verified · 47m12s · unit 48211t/0f integration 6120t/0f e2e 1980t/0f');
  });
  it('labels each operator-routing flag', () => {
    expect(stateLabel(rec({ harnessChanging: true }))).toBe('harness-changing');
    expect(stateLabel(rec({ skipsAdded: true, testsRemoved: true }))).toBe('skips-added+tests-removed');
    expect(stateLabel(rec({ protectedPath: true }))).toBe('protected-path');
    expect(statusDescription(rec({ harnessChanging: true }))).toMatch(/^harness-changing · /);
  });
  it('failure and error labels win over flags; error names the step', () => {
    expect(stateLabel(rec({ outcome: 'failure', harnessChanging: true }))).toBe('failed');
    expect(stateLabel(rec({ outcome: 'error', errorStep: 'npm-ci' }))).toBe('error:npm-ci');
    expect(stateLabel(rec({ outcome: 'error' }))).toBe('error');
  });
  it('is cut to 140 characters with the label kept', () => {
    const lanes = Array.from({ length: 12 }, (_, i) => ({ name: `lane${i}` as never, gating: true, files: 99999, tests: 999999, passed: 1, failed: 99999, skipped: 0, todo: 0, seconds: 1 }));
    const d = statusDescription(rec({ outcome: 'error', errorStep: 'integration-lane-deadline', lanes }));
    expect(d.length).toBe(140);
    expect(d.startsWith('error:integration-lane-deadline · ')).toBe(true);
    expect(d.endsWith('…')).toBe(true);
  });
  it('hours are shown for long runs', () => {
    expect(statusDescription(rec({ finishedAt: '2026-10-21T12:05:00.000Z' }))).toMatch(/^verified · 2h5m · /);
  });
});

// ── flakyRetried name fields (spec local-verify-import-related-rerun.md, Recording) ──

describe('validateRecord — flakyRetried name fields', () => {
  const HASH = 'ab'.repeat(32);
  const entry = (over: Record<string, unknown> = {}) => ({ file: 'tests/unit/a.test.ts', lane: 'unit', firstMessage: 't: boom', ...over });
  const withEntry = (e: Record<string, unknown>) => validateRecord(rec({ flakyRetried: [e as never] }));

  it('caps named recovery across all files in a signed record', () => {
    const named = (file: string, failedTests: string[]) => entry({
      file, namedRetry: true, failedTests, failedTestsTotal: failedTests.length,
      soloPassedByName: failedTests, testSetHash: HASH,
    });
    const first = named('tests/unit/first.test.ts', ['a', 'b']);
    expect(validateRecord(rec({ flakyRetried: [first, named('tests/unit/second.test.ts', ['c'])] as never })).ok).toBe(true);
    // The cap counts named FILES (10, the re-run budget), not names: 2 + 2 names is fine, an eleventh file is not.
    expect(validateRecord(rec({ flakyRetried: [first, named('tests/unit/second.test.ts', ['c', 'd'])] as never })).ok).toBe(true);
    expect(LOCAL_VERIFY_LIMITS.isolationRerunBudget).toBeLessThanOrEqual(FLAKY_RETRIED_MAX); // else a green run loses names
    const ten = Array.from({ length: 10 }, (_, k) => named(`tests/unit/f${k}.test.ts`, ['a', 'b', 'c']));
    expect(validateRecord(rec({ flakyRetried: ten as never })).ok).toBe(true);
    expect(validateRecord(rec({ flakyRetried: [...ten, named('tests/unit/f10.test.ts', ['a'])] as never })).ok).toBe(false);
    expect(validateRecord(rec({ flakyRetried: [named('tests/unit/many.test.ts', ['a', 'b', 'c', 'd'])] as never })).ok).toBe(false); // per entry still 3
  });
  const ev = (test: string) => ({ test, mainAt: '2026-11-16T10:00:00.000Z', mainLine: 'Error: x', prLine: 'Error: x', mainRunLog: 'a'.repeat(32) + '.log' });
  const clear = (over: Record<string, unknown> = {}) => entry({
    importRelated: true, failedTests: ['s one', 's two'], failedTestsTotal: 2, soloPassedByName: ['s one', 's two'], testSetHash: HASH,
    soloPasses: 3, soloSeconds: [1, 2, 3], evidence: [ev('s one'), ev('s two')], ...over,
  });

  it('shared fields: allowed on any entry, each with its refusals', () => {
    expect(withEntry(entry({ failedTests: ['a', 'b'], failedTestsTotal: 3, soloPassedByName: ['b'], testSetHash: HASH })).ok).toBe(true);
    expect(validateRecord(rec({ kind: 'main', pr: 0, baseSha: H, flakyRetried: [entry({ failedTests: ['a'], failedTestsTotal: 1, soloPassedByName: [], testSetHash: HASH }) as never] })).ok).toBe(true);
    expect(withEntry(entry({ failedTests: [], failedTestsTotal: 2 })).ok).toBe(true); // every name was left out for length: disclosed by the total
    const bad: Array<Record<string, unknown>> = [
      { failedTests: Array.from({ length: 21 }, (_, i) => `t${i}`), failedTestsTotal: 21 },
      { failedTests: ['x'.repeat(301)], failedTestsTotal: 1 },
      { failedTests: [''], failedTestsTotal: 1 },
      { failedTests: 'a' },
      { failedTests: ['a', 'b'], failedTestsTotal: 1 }, // the total may not be below the list
      { failedTests: ['a'], failedTestsTotal: 1.5 },
      { failedTests: ['a'], failedTestsTotal: 1, soloPassedByName: ['b'] }, // not a subset
      { soloPassedByName: ['a'] }, // nothing to be a subset of
      { testSetHash: 'nope' },
      { testSetHash: HASH.toUpperCase() },
    ];
    for (const b of bad) {
      const v = withEntry(entry(b));
      expect(v.ok, JSON.stringify(b).slice(0, 80)).toBe(false);
      if (!v.ok) expect(v.errors).toContain('flakyRetried');
    }
  });

  it('clearance fields: only with importRelated, and then complete, each with its refusals', () => {
    expect(withEntry(clear()).ok).toBe(true);
    expect(withEntry(clear({ evidence: [{ ...ev('s one'), mainLineCut: true, prLineCut: true }, ev('s two')] })).ok).toBe(true);
    const { importRelated: _i, ...noFlag } = clear(); void _i;
    const bad: Array<Record<string, unknown>> = [
      noFlag, // clearance fields without importRelated
      entry({ soloPasses: 3 }),
      entry({ soloSeconds: [1, 2, 3] }),
      entry({ evidence: [] }),
      clear({ importRelated: false }),
      clear({ soloPasses: 2 }),
      clear({ soloSeconds: [1, 2] }),
      clear({ soloSeconds: [1, 2, -1] }),
      clear({ failedTestsTotal: 3 }), // a name was left out: not the whole truth
      clear({ failedTests: [], failedTestsTotal: 0, soloPassedByName: [], evidence: [] }), // no vacuous clear
      clear({ soloPassedByName: ['s one'] }),
      clear({ evidence: [ev('s one')] }),
      clear({ evidence: [ev('s one'), ev('other')] }),
      clear({ evidence: [ev('s one'), { ...ev('s two'), mainAt: 'yesterday' }] }),
      clear({ evidence: [ev('s one'), { ...ev('s two'), prLine: 'x'.repeat(401) }] }),
      clear({ evidence: [ev('s one'), { ...ev('s two'), mainLineCut: false }] }),
      clear({ testSetHash: undefined }),
      entry({ importRelated: true }), // the flag alone
    ];
    for (const b of bad) {
      const v = withEntry(b);
      expect(v.ok, JSON.stringify(b).slice(0, 120)).toBe(false);
      if (!v.ok) expect(v.errors).toContain('flakyRetried');
    }
  });
});

describe('validateRecord — the borrowed field (spec local-verify-borrowed-slices-count.md, F "The record")', () => {
  const D = 'd'.repeat(64);
  const good = { helper: 'm_laptop', assigned: 'counting', lanes: [{ lane: 'integration', files: 240, filesDigest: D }] };
  const errs = (borrowed: unknown, over: Partial<LocalVerifyRecord> = {}) => {
    const v = validateRecord({ ...rec(over), borrowed });
    return v.ok ? [] : v.errors;
  };

  it('accepts a helper, an assignment, and up to three lanes with a count and a digest; a record without the field is unchanged', () => {
    expect(errs(good)).toEqual([]);
    expect(errs({ ...good, assigned: 'compare-only' })).toEqual([]);
    expect(errs({ ...good, lanes: [] })).toEqual([]); // a helper that was asked and sent nothing
    expect(errs({ ...good, lanes: [{ lane: 'unit', files: 0, filesDigest: D }, { lane: 'integration', files: 20_000, filesDigest: D }, { lane: 'e2e', files: 1, filesDigest: D }] })).toEqual([]);
    expect(validateRecord(rec())).toMatchObject({ ok: true });
    const v = validateRecord({ ...rec(), borrowed: good });
    expect(v.ok && v.record.borrowed).toEqual(good); // carried as it is
  });

  it.each([
    ['a helper id that is not a machine id by format', { ...good, helper: 'my laptop' }],
    ['an empty helper id', { ...good, helper: '' }],
    ['a helper id over 64 characters', { ...good, helper: 'm'.repeat(65) }],
    ['a missing assignment', { helper: good.helper, lanes: good.lanes }],
    ['an unknown assignment', { ...good, assigned: 'trusted' }],
    ['more than three lanes', { ...good, lanes: [{ lane: 'unit', files: 1, filesDigest: D }, { lane: 'integration', files: 1, filesDigest: D }, { lane: 'e2e', files: 1, filesDigest: D }, { lane: 'unit', files: 1, filesDigest: D }] }],
    ['a lane named twice', { ...good, lanes: [{ lane: 'unit', files: 1, filesDigest: D }, { lane: 'unit', files: 2, filesDigest: D }] }],
    ['an unknown lane', { ...good, lanes: [{ lane: 'smoke', files: 1, filesDigest: D }] }],
    ['20,001 files', { ...good, lanes: [{ lane: 'unit', files: 20_001, filesDigest: D }] }],
    ['a count that is not a whole number', { ...good, lanes: [{ lane: 'unit', files: 1.5, filesDigest: D }] }],
    ['a negative count', { ...good, lanes: [{ lane: 'unit', files: -1, filesDigest: D }] }],
    ['a 63-character digest', { ...good, lanes: [{ lane: 'unit', files: 1, filesDigest: 'd'.repeat(63) }] }],
    ['an upper-case digest', { ...good, lanes: [{ lane: 'unit', files: 1, filesDigest: 'D'.repeat(64) }] }],
    ['a file list in place of a count', { ...good, lanes: [{ lane: 'unit', files: ['tests/unit/a.test.ts'], filesDigest: D }] }],
    ['an extra key on a lane', { ...good, lanes: [{ lane: 'unit', files: 1, filesDigest: D, names: [] }] }],
    ['an extra key', { ...good, url: 'http://x' }],
    ['lanes that are not a list', { ...good, lanes: {} }],
    ['a string', 'm_laptop'],
    ['null', null],
  ])('refuses %s', (_name, borrowed) => {
    expect(errs(borrowed)).toEqual(['borrowed']);
  });

  it('never rides a main record: a main verify does not count a helper\'s results', () => {
    expect(errs(good, { kind: 'main', pr: 0, baseSha: H })).toEqual(['borrowed']);
  });
});

describe('validateRecord — the shortRun field (src/localVerify/shortRun.ts)', () => {
  const good = { files: { unit: 3, integration: 1, e2e: 1 } };
  const errs = (shortRun: unknown, over: Partial<LocalVerifyRecord> = {}) => {
    const v = validateRecord({ ...rec(over), shortRun });
    return v.ok ? [] : v.errors;
  };

  it('accepts per-lane file counts and carries them unchanged; a record without the field is unchanged', () => {
    expect(errs(good)).toEqual([]);
    expect(errs({ files: { unit: 0, integration: 0, e2e: 0 } })).toEqual([]);
    const v = validateRecord({ ...rec(), shortRun: good });
    expect(v.ok && v.record.shortRun).toEqual(good);
    expect(validateRecord(rec())).toMatchObject({ ok: true });
  });

  it.each([
    ['a missing lane', { files: { unit: 3, integration: 1 } }],
    ['an extra lane', { files: { unit: 3, integration: 1, e2e: 1, browser: 1 } }],
    ['a negative count', { files: { unit: -1, integration: 1, e2e: 1 } }],
    ['a fractional count', { files: { unit: 1.5, integration: 1, e2e: 1 } }],
    ['a string count', { files: { unit: '3', integration: 1, e2e: 1 } }],
    ['an extra key', { ...good, reason: 'docs' }],
    ['true instead of an object', true],
    ['an array', [good]],
  ])('refuses %s', (_label, value) => {
    expect(errs(value)).toContain('shortRun');
  });

  it('refuses the field on a main record', () => {
    expect(errs(good, { kind: 'main', pr: 0, headSha: B, baseSha: B })).toContain('shortRun');
  });
});
