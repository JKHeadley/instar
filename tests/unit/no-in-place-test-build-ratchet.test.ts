/**
 * Ratchet: a test must never rebuild a SHARED build folder in place.
 *
 * Local Verify runs the unit, integration and e2e lanes at the same time in
 * one checkout, and each lane runs files in parallel. A test that runs the
 * TypeScript compiler with its default outDir rewrites every file of a folder
 * the other tests are importing at that moment. The other test then loads a
 * half-written module ("does not provide an export named ...", nuke-c-min,
 * 5 Dec 2026) or sees its code snapshot change under it
 * ("fixture-build-changed-during-snapshot", conversation-graph-live-fixture,
 * the most frequent random failure on the line).
 *
 * A test that needs freshly compiled code compiles into its own folder
 * (`--outDir <its temp dir>`) or type-checks only (`--noEmit`). A call that
 * already runs inside a private copy says so on the call line:
 * `// in-place-build-ok: <why>`.
 *
 * ALLOWED_IN_PLACE lists the files that still rebuild in place. It may only
 * shrink: a new entry is refused, and an entry that no longer rebuilds in
 * place must be removed.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testsRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(testsRoot, '..');

/** Each rebuilds packages/threadline-mcp/dist in its own beforeAll; to be moved to a private outDir. */
const ALLOWED_IN_PLACE = new Set<string>([
  'tests/e2e/threadline/threadline-mcp-approval-page.test.ts',
  'tests/e2e/threadline/threadline-mcp-exits-with-host.test.ts',
  'tests/e2e/threadline/threadline-mcp-identity-guard.test.ts',
  'tests/e2e/threadline/threadline-mcp-proxy-mode.test.ts',
  'tests/e2e/threadline/threadline-mcp-stdio-pairing.test.ts',
  // Build the root dist/ only when it is ABSENT (CI's bare `npm ci`); never on a built checkout.
  'tests/unit/package-completeness.test.ts',
  'tests/unit/standards-registry-asset.test.ts',
  // Rebuilds dist/ in a lane's globalSetup when dist/ is OLDER than src/. Lanes take one lock
  // per checkout and trust only a stamp written after a finished build (tests/setup/distBuildLock.ts),
  // so two lanes never build at once and none starts on a half-built dist/. A source edit made
  // after one lane started still rebuilds under that lane, hence it stays listed.
  'tests/setup/build-dist.globalSetup.ts',
  // Packs the compiled migrator; outside Local Verify it still rebuilds the root dist/ in place
  // first (#3947 skips that rebuild under Local Verify). To move to a private --outDir.
  'tests/integration/PostUpdateMigrator-packageTemplateShape.test.ts',
]);

/**
 * A build invocation: the TypeScript bin path (array or string form), `npx tsc` or
 * `npm run build` in argument-array form. A bare "npm run build" string is not
 * matched: tests use that text as data far more often than they run it.
 */
const COMPILER_CALL = /(typescript(?:-native)?['"]\s*,\s*['"]bin['"]\s*,\s*['"]tsc['"]|typescript(?:-native)?\/bin\/tsc|['"]npx['"]\s*,\s*\[\s*['"]tsc['"]|['"]npm['"]\s*,\s*\[\s*['"]run['"]\s*,\s*['"]build['"])/;

function testFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'fixtures') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) testFiles(full, out);
    // Test files, and the setup files every lane runs (globalSetup, setupFiles).
    else if (/\.(test|spec)\.(ts|mts|js|mjs)$/.test(entry.name) || (path.basename(dir) === 'setup' && /\.(ts|mts|js|mjs)$/.test(entry.name))) out.push(full);
  }
  return out;
}

/** The text of each statement that invokes the compiler (the line plus the next few, for wrapped calls). */
export function compilerCalls(source: string): string[] {
  const lines = source.split('\n');
  const calls: string[] = [];
  lines.forEach((line, i) => {
    if (COMPILER_CALL.test(line)) calls.push(lines.slice(i, i + 4).join('\n'));
  });
  return calls;
}

/** True when a compiler call writes into the shared default outDir. */
export function rebuildsInPlace(call: string): boolean {
  return !/--outDir|--noEmit|in-place-build-ok:/.test(call);
}

describe('no test rebuilds a shared build folder in place', () => {
  const offenders = testFiles(testsRoot)
    .map((file) => path.relative(repoRoot, file).split(path.sep).join('/'))
    // This file's own examples are compiler calls in string form.
    .filter((rel) => rel !== 'tests/unit/no-in-place-test-build-ratchet.test.ts')
    .filter((rel) => compilerCalls(fs.readFileSync(path.join(repoRoot, rel), 'utf-8')).some(rebuildsInPlace));

  it('only the listed files still rebuild in place', () => {
    expect(offenders.filter((rel) => !ALLOWED_IN_PLACE.has(rel))).toEqual([]);
  });

  it('the list only shrinks: every listed file still rebuilds in place', () => {
    expect([...ALLOWED_IN_PLACE].filter((rel) => !offenders.includes(rel))).toEqual([]);
  });

  it('recognises an in-place build and both safe forms', () => {
    const tsc = "execFileSync(process.execPath, [path.join(repoRoot, 'node_modules', 'typescript-native', 'bin', 'tsc')], {";
    expect(compilerCalls(tsc)).toHaveLength(1);
    expect(rebuildsInPlace(compilerCalls(tsc)[0])).toBe(true);
    expect(rebuildsInPlace(compilerCalls("['node_modules', 'typescript-native', 'bin', 'tsc'), '--outDir', out]")[0])).toBe(false);
    expect(rebuildsInPlace(compilerCalls("execFileSync('npx', ['tsc', '--noEmit'], { cwd })")[0])).toBe(false);
    expect(rebuildsInPlace(compilerCalls("execFileSync('npx', ['tsc'], { cwd: pkg })")[0])).toBe(true);
    expect(rebuildsInPlace(compilerCalls("'node_modules/typescript-native/bin/tsc', '-p', 'x.json', // in-place-build-ok: temp copy")[0])).toBe(false);
    expect(rebuildsInPlace(compilerCalls("execFileSync('npm', ['run', 'build'], { cwd: ROOT })")[0])).toBe(true);
  });
});
