import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { lineRequired, filesEntriesUnion, packageJsonNeedsLine, isTestPath, inScope } from '../../scripts/lib/shipped-surface.mjs';
import { isInstarDevInScope } from '../../scripts/lib/instar-dev-scope.mjs';

const realFiles = JSON.parse(fs.readFileSync('package.json', 'utf8')).files as string[];
const entries = filesEntriesUnion(realFiles);

describe('shipped surface (spec §3)', () => {
  it.each([
    ['src/templates/x.md'], ['src/core/Foo.ts'], ['.claude/hooks/a.sh'], ['playbook-scripts/b.py'],
    ['dashboard/index.html'], ['skills/build/SKILL.md'], ['scripts/safe-merge.mjs'], ['src/data/foo.json'],
  ])('requires the line for %s', (p) => {
    expect(lineRequired({ paths: [p], filesEntries: entries }).required).toBe(true);
  });
  it.each([['tests/unit/a.test.ts'], ['docs/specs/x.md'], ['README.md'], ['.github/workflows/ci.yml'], ['src/core/__tests__/a.ts']])(
    'does not require it for %s', (p) => {
      expect(lineRequired({ paths: [p], filesEntries: entries }).required).toBe(false);
    });
  it('counts a folder main added to files after the branch point (union of main and head)', () => {
    const head = ['dist'];
    const main = ['dist', 'newpkg'];
    expect(lineRequired({ paths: ['newpkg/a.js'], filesEntries: filesEntriesUnion(main, head) }).required).toBe(true);
    expect(lineRequired({ paths: ['newpkg/a.js'], filesEntries: filesEntriesUnion(head) }).required).toBe(false);
  });
  it('ignores ! negations, so a stale negation cannot drop a shipped path', () => {
    expect(filesEntriesUnion(['dist', '!dist/secret'], ['./scripts/'])).toEqual(['dist', 'scripts']);
  });
  it('package.json: version alone needs no line; scripts, bin, exports, files and dependencies do', () => {
    const base = { name: 'instar', version: '1.0.0', scripts: { build: 'tsc' }, files: ['dist'] };
    const t = (o: object) => JSON.stringify(o);
    expect(packageJsonNeedsLine(t(base), t({ ...base, version: '1.0.1' }))).toBe(false);
    expect(packageJsonNeedsLine(t(base), t({ ...base, scripts: { build: 'tsc', postinstall: 'x' } }))).toBe(true);
    expect(packageJsonNeedsLine(t(base), t({ ...base, bin: { instar: 'x' } }))).toBe(true);
    expect(packageJsonNeedsLine(t(base), t({ ...base, files: ['dist', 'new'] }))).toBe(true);
    expect(packageJsonNeedsLine(t(base), t({ ...base, dependencies: { a: '1' } }))).toBe(true);
    expect(packageJsonNeedsLine('{bad', t(base))).toBe(true);
    expect(lineRequired({ paths: ['package.json'], packageJson: { before: t(base), after: t({ ...base, version: '2' }) } }).required).toBe(false);
  });
  it('a lockfile change needs the line', () => {
    expect(lineRequired({ paths: ['package-lock.json'] }).required).toBe(true);
  });
  it('names what made the line required', () => {
    expect(lineRequired({ paths: ['docs/a.md', 'src/x.ts'], filesEntries: entries }).because).toEqual(['src/x.ts']);
  });
  it('re-exports the commit gate scope unchanged', () => {
    expect(inScope).toBe(isInstarDevInScope);
    expect(isTestPath('src/a.spec.mjs')).toBe(true);
  });
});
