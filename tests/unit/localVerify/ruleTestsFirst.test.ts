/**
 * Tier-1 tests for the rule-tests-first list rules (spec docs/specs/local-verify-rule-tests-first.md):
 * the TypeScript port must parse tests/rule-tests.json exactly like scripts/lib/rule-tests.mjs,
 * and the step's selection caps at 12 files and skips an unusable or empty list.
 */
import { describe, expect, it } from 'vitest';
import { effectiveRuleTestsMode, parseRuleTestList, RULE_TESTS_LIMITS, selectRuleTests } from '../../../src/localVerify/ruleTestsFirst.js';
import { parseRuleTestList as parseMjs } from '../../../scripts/lib/rule-tests.mjs';

const entry = (file: string, why = 'a reason') => ({ file, why });
const list = (...tests: unknown[]) => JSON.stringify({ version: 1, tests });

describe('effectiveRuleTestsMode', () => {
  it('reads only observe or enforce; anything else is off, and main never runs it', () => {
    expect(effectiveRuleTestsMode('observe', 'pr')).toBe('observe');
    expect(effectiveRuleTestsMode('enforce', 'pr')).toBe('enforce');
    for (const v of ['off', 'on', 'OBSERVE', true, 1, null, undefined, {}]) expect(effectiveRuleTestsMode(v, 'pr')).toBe('off');
    expect(effectiveRuleTestsMode('observe', 'main')).toBe('off');
    expect(effectiveRuleTestsMode('enforce', 'main')).toBe('off');
  });
});

describe('parseRuleTestList (port of scripts/lib/rule-tests.mjs)', () => {
  const cases: Array<[string, string, ((f: string) => boolean) | undefined]> = [
    ['valid', list(entry('tests/unit/a.test.ts'), entry('tests/integration/b.test.ts')), undefined],
    ['invalid JSON', '{nope', undefined],
    ['no tests array', JSON.stringify({ tests: 'x' }), undefined],
    ['null document', 'null', undefined],
    ['non-test paths', list(entry('src/a.ts'), entry('tests/e2e/c.test.ts'), entry('tests/unit/../x.test.ts'), entry('/abs/tests/unit/a.test.ts')), undefined],
    ['missing file and why', list({}, { file: '' }, entry('tests/unit/a.test.ts', '  '), 'str', null), undefined],
    ['duplicates', list(entry('tests/unit/a.test.ts'), entry('tests/unit/a.test.ts')), undefined],
    ['nonexistent', list(entry('tests/unit/a.test.ts'), entry('tests/unit/gone.test.ts')), (f) => f !== 'tests/unit/gone.test.ts'],
  ];
  it.each(cases)('agrees with the .mjs rules: %s', (_name, text, exists) => {
    const opts = exists ? { exists } : {};
    expect(parseRuleTestList(text, opts)).toEqual(parseMjs(text, opts));
  });
  it('keeps usable entries beside problems', () => {
    const r = parseRuleTestList(list(entry('src/x.ts'), entry('tests/unit/a.test.ts')));
    expect(r).toMatchObject({ usable: true, files: ['tests/unit/a.test.ts'] });
    expect(r.problems).toHaveLength(1);
  });
});

describe('selectRuleTests', () => {
  const all = () => true;
  it('skips a missing list', () => {
    expect(selectRuleTests(null, all)).toEqual({ ok: false, listLength: 0, reason: 'list-missing' });
  });
  it('skips invalid JSON or a document without a tests array', () => {
    expect(selectRuleTests('{nope', all)).toMatchObject({ ok: false, reason: 'list-invalid' });
    expect(selectRuleTests('{}', all)).toMatchObject({ ok: false, reason: 'list-invalid' });
  });
  it('skips an empty list, and a list whose every entry is unusable', () => {
    expect(selectRuleTests(list(), all)).toMatchObject({ ok: false, listLength: 0, reason: 'list-empty' });
    expect(selectRuleTests(list(entry('src/a.ts'), entry('tests/e2e/c.test.ts')), all)).toMatchObject({ ok: false, reason: 'list-empty' });
  });
  it('drops a listed file that does not exist in the merged tree', () => {
    expect(selectRuleTests(list(entry('tests/unit/a.test.ts'), entry('tests/unit/gone.test.ts')), (f) => f === 'tests/unit/a.test.ts'))
      .toEqual({ ok: true, listLength: 1, files: ['tests/unit/a.test.ts'], truncated: false });
  });
  it('skips an oversized list without parsing it', () => {
    expect(selectRuleTests(' '.repeat(RULE_TESTS_LIMITS.maxListBytes + 1), all)).toMatchObject({ ok: false, reason: 'list-too-large' });
  });
  it('runs the first 12 of a longer list and records truncation', () => {
    const files = Array.from({ length: 15 }, (_, n) => `tests/unit/r${n}.test.ts`);
    const r = selectRuleTests(list(...files.map((f) => entry(f))), all);
    expect(r).toEqual({ ok: true, listLength: 15, files: files.slice(0, 12), truncated: true });
    const exact = selectRuleTests(list(...files.slice(0, 12).map((f) => entry(f))), all);
    expect(exact).toMatchObject({ ok: true, listLength: 12, truncated: false });
  });
  it('reads the repository list as usable', () => {
    // The shipped list's entries are test files under tests/unit or tests/integration.
    const r = selectRuleTests(list(entry('tests/unit/no-silent-fallbacks.test.ts'), entry('tests/unit/feature-ladders-coverage.test.ts')), all);
    expect(r).toMatchObject({ ok: true, files: ['tests/unit/no-silent-fallbacks.test.ts', 'tests/unit/feature-ladders-coverage.test.ts'] });
  });
});
