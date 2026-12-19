/**
 * The short run's pure choices (src/localVerify/shortRun.ts): the switch, whether a change
 * qualifies (fail closed), which tests name a changed file, the folder-scanner rule, and the
 * selection per lane. The run itself is driven in firstPartFlow.test.ts ("short run").
 */

import { describe, expect, it } from 'vitest';
import { FOLDER_SCANNERS, documentsReadBySource, importsChangedTest, looksLikeFolderScanner, namesChangedPath, parseShortRunSetting, qualifiesForShortRun, selectShortRun, sourceReadsDocument } from '../../../src/localVerify/shortRun.js';
import type { Inventory } from '../../../src/localVerify/inventory.js';

const set = (...p: string[]) => new Set(p);

describe('parseShortRunSetting', () => {
  it('is on when absent or exactly on, and off for off or any other value', () => {
    expect(parseShortRunSetting(undefined)).toBe('on');
    expect(parseShortRunSetting(null)).toBe('on');
    expect(parseShortRunSetting('on')).toBe('on');
    for (const v of ['off', 'ON', true, false, 1, '', {}]) expect(parseShortRunSetting(v), String(v)).toBe('off');
  });
});

describe('qualifiesForShortRun (fails closed)', () => {
  it('accepts test files, Markdown documents under docs/ and upgrades/ and at the root, and the change records', () => {
    expect(qualifiesForShortRun(set(
      'tests/unit/a.test.ts', 'tests/e2e/threadline/b.test.ts', 'docs/specs/x.md', 'docs/x.eli16.md', 'upgrades/next/y.md',
      'upgrades/side-effects/y.md', 'README.md', '.instar/instar-dev-traces/2026-12-19T00-00-00-000Z-x-1a2b3c4d.json',
      '.instar/instar-dev-decisions/2026-12-19T00-00-00-000Z-x.json',
    ), false)).toEqual({ ok: true });
  });

  it.each([
    'src/index.ts', 'src/localVerify/x.test.ts', 'tests/helpers/fixturePid.ts', 'tests/unit/helpers/x.test.ts',
    'tests/fixtures/repo/a.test.ts', 'tests/setup/env.test.ts', 'tests/unit/a.ts', 'tests/unit/a.test.mjs', 'package.json',
    'package-lock.json', 'vitest.config.ts', 'scripts/x.mjs', '.github/workflows/ci.yml', 'docs/design/screens.json',
    'docs/specs/x.json', 'skills/instar-dev/SKILL.md', '.claude/skills/x/SKILL.md', 'site/src/content/docs/a.md',
    '.instar/config.json', '.instar/instar-dev-traces/sub/x.json', 'docs/../src/x.md', 'tests/unit/a.test.ts.orig',
  ])('refuses a change that also touches %s', (p) => {
    expect(qualifiesForShortRun(set('tests/unit/a.test.ts', p), false)).toMatchObject({ ok: false, reason: 'path-not-allowed', path: p });
  });

  it('refuses an unreadable list, an empty list and a harness-changing change', () => {
    expect(qualifiesForShortRun(null, false)).toMatchObject({ ok: false, reason: 'changed-files-unreadable' });
    expect(qualifiesForShortRun(set(), false)).toMatchObject({ ok: false, reason: 'no-changed-files' });
    expect(qualifiesForShortRun(set('tests/unit/a.test.ts'), true)).toMatchObject({ ok: false, reason: 'harness-changing' });
  });
});

describe('namesChangedPath', () => {
  it('matches the whole path, or the file name and its folder as separate quoted words', () => {
    expect(namesChangedPath(`read('docs/specs/x.md')`, 'docs/specs/x.md')).toBe(true);
    expect(namesChangedPath(`path.join(root, 'specs', 'x.md')`, 'docs/specs/x.md')).toBe(true);
    expect(namesChangedPath(`path.join(root, "specs", "x.md")`, 'docs/specs/x.md')).toBe(true);
  });
  it('does not match an unquoted name, the name alone, or another file', () => {
    expect(namesChangedPath(`// see x.md in specs`, 'docs/specs/x.md')).toBe(false);
    expect(namesChangedPath(`read('x.md')`, 'docs/specs/x.md')).toBe(false);
    expect(namesChangedPath(`read('docs/specs/y.md')`, 'docs/specs/x.md')).toBe(false);
    expect(namesChangedPath(`read('README.md')`, 'README.md')).toBe(true);
    expect(namesChangedPath(`'README.md'`, 'docs/README.md')).toBe(false);
  });
});

describe('looksLikeFolderScanner', () => {
  it('finds a folder walk over a repository folder a qualifying change can touch', () => {
    expect(looksLikeFolderScanner(`for (const n of fs.readdirSync(path.join(process.cwd(), 'docs', 'specs'))) {}`)).toBe(true);
    expect(looksLikeFolderScanner(`walk('tests', out)`)).toBe(true);
    expect(looksLikeFolderScanner(`fs.readdirSync(ROOT_DIR); const d = 'upgrades/next/';`)).toBe(true);
    expect(looksLikeFolderScanner(`readdirSync(x); const p = '.instar/instar-dev-traces';`)).toBe(true);
  });
  it('ignores a temporary-folder walk, a named file, and a folder named without a walk', () => {
    expect(looksLikeFolderScanner(`fs.readdirSync(tmpDir); path.join(tmp, '.instar', 'state')`)).toBe(false);
    expect(looksLikeFolderScanner(`fs.readdirSync(tmp); fs.readFileSync('docs/specs/x.md')`)).toBe(false);
    expect(looksLikeFolderScanner(`const p = 'docs/specs';`)).toBe(false);
  });
});

describe('selectShortRun', () => {
  const inv = (byLane: Inventory['byLane']): Inventory => ({
    files: Object.entries(byLane).flatMap(([lane, fs]) => fs.map((p) => ({ path: p, lane: lane as 'unit' }))), errors: [], byLane,
  });
  const scanner = FOLDER_SCANNERS[0]!;
  const texts: Record<string, string> = {
    'tests/unit/a.test.ts': 'x', 'tests/unit/b.test.ts': `read('docs/specs/x.md')`, 'tests/unit/c.test.ts': 'x',
    'tests/integration/i1.test.ts': 'x', 'tests/integration/i2.test.ts': 'x', 'tests/e2e/e2.test.ts': 'x', 'tests/e2e/e1.test.ts': 'x',
  };
  const base = inv({
    unit: ['tests/unit/a.test.ts', 'tests/unit/b.test.ts', 'tests/unit/c.test.ts'],
    integration: ['tests/integration/i1.test.ts', 'tests/integration/i2.test.ts', scanner],
    e2e: ['tests/e2e/e2.test.ts', 'tests/e2e/e1.test.ts'],
  });

  it('keeps own test files, tests naming a changed path and the scanners, and one presence file in an empty lane', () => {
    const sel = selectShortRun({ inventory: base, changed: set('tests/unit/a.test.ts', 'docs/specs/x.md'),
      readText: (p) => texts[p] ?? null, durations: {} })!;
    expect(sel.byLane.unit).toEqual(['tests/unit/a.test.ts', 'tests/unit/b.test.ts']);
    expect(sel.byLane.integration).toEqual([scanner]);
    expect(sel.byLane.e2e).toEqual(['tests/e2e/e1.test.ts']); // the first by path when no times are recorded
    expect(sel.why).toEqual({
      unit: { own: 1, readers: 1, scanners: 0, presence: 0 },
      integration: { own: 0, readers: 0, scanners: 1, presence: 0 },
      e2e: { own: 0, readers: 0, scanners: 0, presence: 1 },
    });
  });

  it('picks the fastest recorded file as the presence file', () => {
    const sel = selectShortRun({ inventory: base, changed: set('tests/unit/a.test.ts'),
      readText: (p) => texts[p] ?? null, durations: { 'tests/e2e/e2.test.ts': 500, 'tests/e2e/e1.test.ts': 9000 } })!;
    expect(sel.byLane.e2e).toEqual(['tests/e2e/e2.test.ts']);
  });

  it('returns null (the caller runs in full) when a test it must read is unreadable', () => {
    expect(selectShortRun({ inventory: base, changed: set('docs/specs/x.md'),
      readText: (p) => (p === 'tests/unit/c.test.ts' ? null : texts[p] ?? null), durations: {} })).toBeNull();
  });

  it('leaves an empty lane empty', () => {
    const sel = selectShortRun({ inventory: inv({ unit: ['tests/unit/a.test.ts'], integration: [], e2e: [] }),
      changed: set('tests/unit/a.test.ts'), readText: (p) => texts[p] ?? null, durations: {} })!;
    expect(sel.byLane).toEqual({ unit: ['tests/unit/a.test.ts'], integration: [], e2e: [] });
  });
});

describe('documents read by source code (Small Failures 8ce7c4e0)', () => {
  const doc = 'docs/frameworks/codex-cli-stall-coverage.md';
  it('finds the full path, the quoted folder, and the folder as joined quoted parts', () => {
    expect(sourceReadsDocument(`read('${doc}')`, doc)).toBe(true);
    expect(sourceReadsDocument(`const dir = 'docs/frameworks/';`, doc)).toBe(true);
    // The stall-coverage validator's shape: it walks docs/frameworks joined from the repository root.
    expect(sourceReadsDocument(`fs.readdirSync(path.join(repoRoot, 'docs', 'frameworks'))`, doc)).toBe(true);
    expect(sourceReadsDocument(`path.join(root, "docs" , "frameworks")`, doc)).toBe(true);
    expect(sourceReadsDocument(`if (name === 'README.md')`, 'README.md')).toBe(true);
  });
  it('does not match another folder, the parent alone, or an unquoted mention', () => {
    expect(sourceReadsDocument(`path.join(root, 'docs', 'specs')`, doc)).toBe(false);
    expect(sourceReadsDocument(`path.join(root, 'docs')`, doc)).toBe(false);
    expect(sourceReadsDocument(`// see docs frameworks`, doc)).toBe(false);
    expect(sourceReadsDocument(`'docs/frameworks-old'`, doc)).toBe(false);
  });
  it('refuses on a reading source file or an unreadable one; a change with no document reads nothing', () => {
    const tree = ['src/core/stallCoverageValidator.ts', 'src/a.ts', 'tests/unit/x.test.ts', 'docs/x.md'];
    const texts: Record<string, string> = { 'src/core/stallCoverageValidator.ts': `path.join(repoRoot, 'docs', 'frameworks')`, 'src/a.ts': 'x' };
    expect(documentsReadBySource(new Set([doc]), tree, (p) => texts[p] ?? null)).toEqual({ ok: false, reason: 'doc-read-by-source', path: doc });
    expect(documentsReadBySource(new Set(['docs/other/y.md']), tree, (p) => texts[p] ?? null)).toEqual({ ok: true });
    expect(documentsReadBySource(new Set(['docs/other/y.md']), tree, (p) => (p === 'src/a.ts' ? null : texts[p] ?? null))).toEqual({ ok: false, reason: 'source-unreadable', path: 'src/a.ts' });
    const read = (p: string) => { throw new Error(`read ${p}`); };
    expect(documentsReadBySource(new Set(['tests/unit/x.test.ts']), tree, read)).toEqual({ ok: true });
  });
});

describe('importsChangedTest (Small Failures 8ce7c4e0)', () => {
  const changed = 'tests/integration/feedback-inbox-pipeline.test.ts';
  it('finds a test importing a changed test file by its module specifier', () => {
    expect(importsChangedTest(`import { FakeBlobServer } from '../integration/feedback-inbox-pipeline.test.js';`, changed)).toBe(true);
    expect(importsChangedTest(`await import("./feedback-inbox-pipeline.test")`, changed)).toBe(true);
  });
  it('does not match another file whose name ends the same way, or a non-test change', () => {
    expect(importsChangedTest(`import x from '../integration/other-feedback-inbox-pipeline.test.js';`, changed)).toBe(false);
    expect(importsChangedTest(`import x from './feedback-inbox-pipeline.test.js';`, 'docs/feedback-inbox-pipeline.md')).toBe(false);
  });
  it('selects the importing test in a short run', () => {
    const e2e = 'tests/e2e/feedback-inbox-lifecycle.test.ts';
    const inventory = { files: [{ path: changed, lane: 'integration' as const }, { path: e2e, lane: 'e2e' as const }], errors: [],
      byLane: { unit: [], integration: [changed], e2e: [e2e] } };
    const sel = selectShortRun({ inventory, changed: set(changed), durations: {},
      readText: (p) => (p === e2e ? `import { FakeBlobServer } from '../integration/feedback-inbox-pipeline.test.js';` : 'x') })!;
    expect(sel.byLane.e2e).toEqual([e2e]);
    expect(sel.why.e2e).toEqual({ own: 0, readers: 1, scanners: 0, presence: 0 });
  });
});
