/**
 * Tier-1 tests: which landings on main leave a run alone (src/localVerify/landingApart.ts), and that an
 * open survivor outlives a broken holding (peerTrust.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { landingLeavesRunAlone, mayTestOutside, openSurvivorsMax } from '../../../src/localVerify/landingApart.js';
import { wireLocalVerifySwitches } from '../../../src/localVerify/localVerifyWiring.js';
import { emptyPeerTrust, readOpenSurvivors, resetHoldingState } from '../../../src/localVerify/peerTrust.js';

const own = ['src/core/A.ts', 'tests/unit/a.test.ts', 'upgrades/next/a.md'];
const landing = ['src/core/B.ts', 'tests/unit/b.test.ts', 'upgrades/next/b.md'];

describe('a landing leaves the run alone', () => {
  it('when the two share no file and neither changes shared ground', () => {
    expect(landingLeavesRunAlone(own, landing)).toBe(true);
  });

  it('never when they share a file', () => {
    expect(landingLeavesRunAlone(own, [...landing, 'src/core/A.ts'])).toBe(false);
    expect(landingLeavesRunAlone(own, [...landing, './src/core/A.ts'])).toBe(false);
  });

  it.each([
    'package.json', 'packages/x/package.json', 'package-lock.json', 'tsconfig.json', 'vitest.config.ts', 'scripts/any.mjs',
    '.github/workflows/publish.yml', '.husky/pre-push', 'src/monitoring/GreenPrAutoMerger.ts',
    'tests/helpers/x.ts', 'tests/fixtures/x.ts', 'tests/setup/x.ts', 'tests/unit/support.ts',
  ])('never when either side changes shared ground: %s', (shared) => {
    expect(landingLeavesRunAlone(own, [...landing, shared])).toBe(false);
    expect(landingLeavesRunAlone([...own, shared], landing)).toBe(false);
  });

  it.each([
    ['updater and templates', 'src/core/PostUpdateMigrator.ts', 'src/scaffold/templates.ts', 'src/templates/hooks/a.sh'],
    ['release files', 'CHANGELOG.md', 'upgrades/NEXT.md'],
    ['lists over the whole code', 'docs/one-baseline.json', 'docs/STANDARDS-REGISTRY.md', 'src/data/registry.json'],
  ])('never when both add to the same kind (%s); one alone leaves the other alone', (_kind, first, ...others) => {
    for (const other of others) {
      expect(landingLeavesRunAlone([...own, first], [...landing, other])).toBe(false);
      expect(landingLeavesRunAlone([...own, other], [...landing, first])).toBe(false);
    }
    expect(landingLeavesRunAlone([...own, first], landing)).toBe(true);
    expect(landingLeavesRunAlone(own, [...landing, first])).toBe(true);
  });

  it('two kinds, or a note of its own beside a list, leave each other alone', () => {
    expect(landingLeavesRunAlone([...own, 'src/scaffold/templates.ts'], [...landing, 'docs/one-baseline.json'])).toBe(true);
    expect(landingLeavesRunAlone([...own, 'src/data/awareness/a.md'], [...landing, 'src/data/awareness/b.md', 'src/data/registry.json'])).toBe(true);
  });

  it('the verifier\'s own source is an ordinary file', () => {
    const file = 'src/localVerify/peer.ts';
    expect(landingLeavesRunAlone(own, [...landing, file])).toBe(true);
    expect(landingLeavesRunAlone([...own, file], [...landing, file])).toBe(false);
  });

  // The reason src/localVerify may be ordinary: nothing that sets up every test loads it from the checkout.
  it('no vitest config or setup file imports the verifier', () => {
    const root = path.resolve(__dirname, '../../..');
    const files = [...fs.readdirSync(root).filter((f) => /^vitest.*\.config\.ts$/.test(f)), 'tests/vitest-setup.ts',
      ...fs.readdirSync(path.join(root, 'tests/setup')).filter((f) => /\.[cm]?[jt]s$/.test(f)).map((f) => `tests/setup/${f}`)];
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) expect(fs.readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/from\s+['"][^'"]*localVerify\/|import\(\s*['"][^'"]*localVerify\//);
  });

  it('never when a list is unreadable or empty', () => {
    for (const bad of [null, undefined, []]) {
      expect(landingLeavesRunAlone(bad, landing)).toBe(false);
      expect(landingLeavesRunAlone(own, bad)).toBe(false);
    }
  });
});

describe('a change may be tested on borrowed Linux machines', () => {
  const nothing = { tests: [], sources: [] };
  const read = (texts: Record<string, string | null>) => (p: string) => (p in texts ? texts[p] : 'export const a = 1;');

  it('when nothing in it needs a Mac', () => {
    expect(mayTestOutside(own, read({}))).toEqual(nothing);
    expect(mayTestOutside([...own, 'docs/a.md'], read({ 'docs/a.md': null }))).toEqual(nothing); // a text is not read
  });

  it.each([
    'package.json', '.github/workflows/publish.yml', 'tests/helpers/x.ts', 'src/localVerify/peer.ts',
    'src/templates/scripts/a.sh', 'src/templates/hooks/a.js', 'tools/a.sh', 'src/native/a.plist',
  ])('never with %s, whatever it says', (path) => {
    expect(mayTestOutside([...own, path])).toBeNull();
    expect(mayTestOutside([...own, path], read({}))).toBeNull();
  });

  it.each([
    ['a branch for macOS', 'src/core/A.ts', "  if (process.platform === 'darwin') open();"],
    ['a removed branch for macOS', 'src/core/A.ts', "   run();\n-  if (mac) execFileSync('launchctl', args);\n   end();"],
    ['the first line of a script', 'src/core/A.ts', '+  const hook = `#!/bin/bash'],
    ['a line inside a script it writes', 'src/core/A.ts', '+  if [ -f "$FILE" ]; then\n+    cat "$FILE"\n+  fi'],
    ['a shell variable in such a script', 'src/core/A.ts', '+  echo "\\${NAME}"'],
    ['a test that starts a shell', 'tests/unit/a.test.ts', "spawnSync('bash', [hook]);"],
    ['a test that starts a script', 'tests/unit/a.test.ts', "execFileSync(path.join(dir, 'reply.sh'));"],
  ])('names only the file with %s', (_what, path, text) => {
    expect(mayTestOutside([...own, 'src/core/B.ts'], read({ [path]: text }))).toEqual(path.startsWith('tests/') ? { tests: [path], sources: [] } : { tests: [], sources: [path] });
  });

  it.each([
    ['a file that cannot be read', 'src/core/A.ts', null],
    ['a deleted source for macOS', 'src/core/A.ts', "--- a/src/core/A.ts\n+++ /dev/null\n-if (process.platform === 'darwin') open();"],
    ['a text among the sources that names macOS', 'src/data/a.md', '+Works on darwin only.'],
  ])('never with %s', (_what, path, text) => {
    expect(mayTestOutside([...own, path], read({ [path]: text }))).toBeNull();
  });

  it('ordinary code and a removed test hold nothing back', () => {
    const code = '+  if (list[0]) {\n+    done(`${name}`);\n+  }\n+  promise\n+    .then(() => run());';
    expect(mayTestOutside(own, read({ 'src/core/A.ts': code, 'tests/unit/a.test.ts': '' }))).toEqual(nothing);
  });

  it('never when the list is unreadable, empty, or as long as GitHub cuts it', () => {
    for (const bad of [null, undefined, [], Array.from({ length: 100 }, (_, i) => `docs/${i}.md`)]) expect(mayTestOutside(bad, read({}))).toBeNull();
  });
});

it('a broken holding keeps the open survivor: main still holds it', () => {
  for (const openSurvivors of [[7], null]) {
    expect(resetHoldingState({ ...emptyPeerTrust(), openSurvivors }, { holder: 'm1', epoch: 9 }).openSurvivors).toEqual(openSurvivors);
  }
});

it('saved survivors: none yet reads as none, anything malformed as unknown', () => {
  expect(readOpenSurvivors(emptyPeerTrust())).toEqual([]);
  expect(readOpenSurvivors({ ...emptyPeerTrust(), openSurvivors: [7] })).toEqual([7]);
  for (const bad of [null, 'x', [7, 'x'], [0], [{}]]) expect(readOpenSurvivors({ ...emptyPeerTrust(), openSurvivors: bad as never })).toBeNull();
});

it('the number of open survivors is the live setting: 1 to 5, anything else is 1', () => {
  const wired: Record<string, () => unknown> = {};
  const values: Record<string, unknown> = {};
  wireLocalVerifySwitches(new Proxy({}, { get: (_t, name: string) => (fn: () => unknown) => { wired[name] = fn; } }) as never,
    { get: <T,>(key: string, fallback: T): T => (key in values ? values[key] as T : fallback) });
  const now = () => openSurvivorsMax(wired.setOpenSurvivorsMax());
  expect(now()).toBe(1);
  for (const [value, want] of [[3, 3], [5, 5], [1, 1], [0, 1], [6, 1], [2.5, 1], ['3', 1], [null, 1]]) {
    values['monitoring.localVerify.openSurvivorsMax'] = value;
    expect(now(), String(value)).toBe(want);
  }
});
