// Ratchet for tests/whole-src-scan-tests.json (CMT-2858).
//
// Focused screens pick tests by following imports from the changed files (and by which tests
// read a changed file as text). A unit test that LISTS the files under src/ and checks each one
// imports none of them, so no screen picked it: a change passed two focused screens and then
// failed the full run in tests/unit/pipeErrorGuard.test.ts. Screens now add every listed file
// when a change touches src/. This test keeps that list complete: a unit test that walks src/
// but is missing from the list fails here, in the same run that adds it.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LIST = 'tests/whole-src-scan-tests.json';

// A directory listing call.
const WALK = /\b(?:readdirSync|readdir|opendirSync|globSync|glob|fg\.sync)\s*\(/;
// A join/resolve rooted at something other than the repository (a temp dir, a sandbox, a
// worktree fixture). Removed before looking for the src directory, so a test that builds its
// own fixture src folder is not counted.
const FIXTURE_JOIN =
  /\b(?:join|resolve)\(\s*(?!(?:ROOT|REPO|root|repo|process|__dirname|packageRoot|PROJECT|PKG|pkg)\w*)[\w.$]+\s*,[^)]*\)/g;
// The src directory, or a directory inside it, written as a quoted string (optionally with
// leading ../ parts). A quoted file path inside src does not match, and neither does an import
// specifier, because both end in a file name with an extension.
const SRC_DIR = /['"`](?:\.\.\/)*src(?:\/[\w-]+)*\/?['"`]/;
// A single file inside src written as separate join arguments (the src folder, then core, then x.ts): the last
// argument names a file (it has an extension), so this is a one-file read, not a directory. Removed
// before looking for the src directory, like a quoted file path.
const SRC_FILE_ARGS = /['"`](?:\.\.\/)*src['"`](?:\s*,\s*['"`][\w-]+['"`])*\s*,\s*['"`][\w.-]*\.\w+['"`]/g;

function walksSrc(text: string): boolean {
  const t = text.replace(FIXTURE_JOIN, '').replace(SRC_FILE_ARGS, '');
  return WALK.test(t) && SRC_DIR.test(t);
}

function unitTestFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return unitTestFiles(full);
    return e.name.endsWith('.test.ts') ? [path.relative(ROOT, full).split(path.sep).join('/')] : [];
  });
}

// Built from parts so this file is not itself a walker under the rule it checks.
const S = 's' + 'rc';

describe('walksSrc', () => {
  it('counts a listing of the repository src directory', () => {
    expect(walksSrc(`const files = walk(path.join(root, '${S}')); fs.readdirSync(dir);`)).toBe(true);
    expect(walksSrc(`fs.readdirSync(path.resolve(__dirname, '../../${S}'))`)).toBe(true);
    expect(walksSrc(`fs.readdirSync(path.join(ROOT, '${S}/server'))`)).toBe(true);
    expect(walksSrc(`const SCAN_ROOTS = ['${S}', 'tests']; readdirSync(d);`)).toBe(true);
    // Separate join arguments that name a directory (no extension) still count.
    expect(walksSrc(`fs.readdirSync(path.join(ROOT, '${S}', 'server'))`)).toBe(true);
    expect(walksSrc(`fs.readdirSync(path.join(ROOT, '${S}'))`)).toBe(true);
  });

  it('does not count imports, single-file reads, or a fixture src folder', () => {
    expect(walksSrc(`import { x } from '../../${S}/core/x.js'; fs.readdirSync(tmp);`)).toBe(false);
    expect(walksSrc(`fs.readFileSync(path.join(ROOT, '${S}/core/x.ts')); fs.readdirSync(tmp);`)).toBe(false);
    expect(walksSrc(`fs.readdirSync(path.join(wt, '${S}'))`)).toBe(false);
    expect(walksSrc(`const p = path.join(ROOT, '${S}');`)).toBe(false);
    // A temp-folder listing beside one src file read as separate join arguments (#4704's false positive).
    expect(walksSrc(`fs.readdirSync(lvDir); fs.readFileSync(path.join(process.cwd(), '${S}', 'cli.ts'));`)).toBe(false);
    expect(walksSrc(`fs.readdirSync(tmp); fs.readFileSync(path.join(ROOT, '${S}', 'core', 'x.ts'));`)).toBe(false);
  });
});

describe('tests/whole-src-scan-tests.json', () => {
  const listed: string[] = JSON.parse(fs.readFileSync(path.join(ROOT, LIST), 'utf8')).tests;

  it('lists every unit test that walks src/', () => {
    const missing = unitTestFiles(path.join(ROOT, 'tests', 'unit'))
      .filter((f) => !listed.includes(f))
      .filter((f) => walksSrc(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    expect(missing, `add these to ${LIST} so focused screens run them for src/ changes`).toEqual([]);
  });

  it('lists only files that exist, once each', () => {
    expect(listed.filter((f) => !fs.existsSync(path.join(ROOT, f)))).toEqual([]);
    expect(new Set(listed).size).toBe(listed.length);
  });

  it('includes the test whose miss started this list', () => {
    expect(listed).toContain('tests/unit/pipeErrorGuard.test.ts');
  });
});
