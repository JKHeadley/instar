// safe-fs-allow: test fixture cleanup uses SafeFsExecutor.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runtimeImportGraph, runtimeSpecifiers, opaqueRuntimeReach, testSideRuntimeReach, testsReaching, LANE_ALIASES } from '../../../src/localVerify/runtimeImportGraph.js';
import { localImportGraph } from '../../../src/localVerify/verifierVersion.js';
import { loadTypescript } from '../../../src/localVerify/skipRatchet.js';

const ts = loadTypescript();

let dir: string;
const write = (rel: string, text: string) => {
  const f = path.join(dir, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  return f;
};
/** The graph from `root`, repo-relative, without the root itself. */
const reach = (root: string) => runtimeImportGraph([path.join(dir, root)], ts).map((g) => path.relative(dir, g)).filter((g) => g !== root);
const specs = (text: string) => runtimeSpecifiers(ts, '/virtual/a.ts', text);

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-import-graph-'));
  for (const n of ['x', 'y', 'z']) write(`src/${n}.ts`, `export const ${n} = 1;\nexport interface Y { a: number }\n`);
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/localVerify/runtimeImportGraph.test.ts:afterEach' }); });

describe('runtimeSpecifiers: erased only when the parser proves a type position', () => {
  it.each([
    ['a type alias', "type T = import('./x.js').Y;"],
    ['a parameter annotation', "export function f(c: import('./x.js').Y): void { void c; }"],
    ['a return type', "export function f(): import('./x.js').Y[] { return []; }"],
    ['an interface member', "export interface I { m: import('./x.js').Y }"],
    ['typeof import in a type position', "type M = typeof import('./x.js');"],
    ['a whole import type statement', "import type { Y } from './x.js';"],
    ['a whole export type statement', "export type { Y } from './x.js';"],
    ['a namespace import type', "import type * as X from './x.js';"],
  ])('skipped: %s', (_name, text) => {
    expect(specs(text)).toEqual([]);
  });

  it.each([
    ['typeof import in a runtime expression', "const s = typeof import('./x.js');"],
    ['import().then', "import('./x.js').then((m) => m.x);"],
    ['await import', "const m = await import('./x.js');"],
    ['an assigned import, awaited later', "const p = import('./x.js'); export const later = async () => (await p).x;"],
    ['a property of an awaited import', "export const g = async () => (await import('./x.js')).x;"],
    ['a mixed import', "import { type Y, x } from './x.js'; void x;"],
    ['an import with only inline type specifiers', "import { type Y } from './x.js';"],
    ['a side-effect import', "import './x.js';"],
    ['export star', "export * from './x.js';"],
    ['a named re-export', "export { x } from './x.js';"],
    ['require', "const m = require('./x.js');"],
    ['import = require', "import m = require('./x.js');"],
    ['a no-substitution template specifier', 'const m = await import(`./x.js`);'],
  ])('kept as a runtime edge: %s', (_name, text) => {
    expect(specs(text)).toEqual(['./x.js']);
  });

  it('an exported type alias followed by a real import keeps the import (the old lazy pattern swallowed it)', () => {
    const text = "export type Alias = string;\nconst a = 1;\nimport { y } from './y.js';\nvoid a; void y;\n";
    expect(specs(text)).toEqual(['./y.js']);
    const f = write('src/alias.ts', text);
    expect(localImportGraph([f]).map((g) => path.relative(dir, g))).toContain('src/y.ts'); // the old walk keeps it too since #4688
    expect(reach('src/alias.ts')).toEqual(['src/y.ts']);
  });

  it.each([
    ['a computed import() target', 'const n = "./x.js"; await import(n);'],
    ['a template specifier with a substitution', 'const n = "x"; await import(`./${n}.js`);'],
    ['a computed require target', 'const n = "./x.js"; require(n);'],
  ])('throws on %s (refuse, never unrelated)', (_name, text) => {
    expect(() => specs(text)).toThrow(/import-scan-failed: computed/);
  });

  it('throws on a parse with diagnostics even though a tree comes back', () => {
    expect(() => specs("import { x } from './x.js';\nconst = ;\n")).toThrow(/import-scan-failed: \d+ parse diagnostic/);
  });

  it('an import() inside a string or a comment is not code: no edge, no throw', () => {
    expect(specs("const s = 'await import(process.env.X)'; // import(foo)\n")).toEqual([]);
  });
});

describe('a computed import() target always refuses (only a plain literal is an edge)', () => {
  it.each([
    ['a fixed URL relative to import.meta.url through a const', "export async function f() {\n  const moduleURL = new URL('../core/Held.js', import.meta.url);\n  return import(moduleURL.href);\n}\n"],
    ['the same URL written inline', "export const f = () => import(new URL('./x.js', import.meta.url).href);\n"],
    ['a const URL whose pathname is changed before the import', "export async function f() { const u = new URL('./x.js', import.meta.url); u.pathname = '/y.js'; return import(u.href); }"],
    ['a shadowed URL constructor', "class URL { href = './y.js'; constructor(_a: string, _b: string) {} }\nexport const f = () => import(new URL('./x.js', import.meta.url).href);"],
    ['an override parameter', "export async function f(safeMergePath: string) { return import(safeMergePath); }"],
    ['an injected directory', "import path from 'node:path';\nexport async function f(dir: string) { return import(path.join(dir, 'needs-model.js')); }"],
    ['an external package through a variable', "export async function f() { const specifier = 'localtunnel'; return import(specifier); }"],
    ['generated output through a variable', "const fullCli = './cli-full.js';\nawait import(fullCli);"],
  ])('refused: %s', (_name, text) => {
    expect(() => specs(text)).toThrow(/import-scan-failed: computed import\(\) target/);
  });
});

describe('runtimeImportGraph', () => {
  it('the M5 shape: a test reaches the changed types file only through inline import() types, so no edge', () => {
    write('src/types.ts', "export interface MeshEndpoint { url: string }\nexport interface Cfg { a: number }\n");
    write('src/Config.ts', "export function load(c: import('./types.js').Cfg): import('./types.js').Cfg { return c; }\n");
    write('src/MachineIdentity.ts', "import type { MeshEndpoint } from './types.js';\nexport function eps(e: import('./types.js').MeshEndpoint[]): MeshEndpoint[] { return e; }\n");
    write('tests/a.test.ts', "import { load } from '../src/Config.js';\nconst m = await import('../src/MachineIdentity.js');\nvoid load; void m;\n");
    expect(reach('tests/a.test.ts')).toEqual(['src/Config.ts', 'src/MachineIdentity.ts']);
  });

  it('a types file that also exports a runtime value, reached by a plain import, stays an edge', () => {
    write('src/types.ts', "export interface Cfg { a: number }\nexport const DEFAULTS = { a: 1 };\n");
    write('src/Config.ts', "import { DEFAULTS, type Cfg } from './types.js';\nexport const c: Cfg = DEFAULTS;\n");
    write('tests/a.test.ts', "import { c } from '../src/Config.js';\nvoid c;\n");
    expect(reach('tests/a.test.ts')).toEqual(['src/Config.ts', 'src/types.ts']);
  });

  it('a JSON file is reached as a leaf, not parsed', () => {
    write('src/data/list.json', '{ "a": [1, 2] }\n');
    write('tests/a.test.ts', "import list from '../src/data/list.json' with { type: 'json' };\nvoid list;\n");
    expect(reach('tests/a.test.ts')).toEqual(['src/data/list.json']);
  });

  it('follows .js specifiers to .ts sources and directory index files, and skips package specifiers', () => {
    write('src/dir/index.ts', 'export const d = 1;\n');
    write('tests/a.test.ts', "import fs from 'node:fs';\nimport { x } from '../src/x.js';\nimport { d } from '../src/dir';\nvoid fs; void x; void d;\n");
    expect(reach('tests/a.test.ts')).toEqual(['src/dir/index.ts', 'src/x.ts']);
  });

  it('a relative import that resolves to no file refuses (an unknown edge, not a missing one)', () => {
    write('tests/a.test.ts', "import { gone } from '../src/gone.js';\nvoid gone;\n");
    expect(() => reach('tests/a.test.ts')).toThrow(/relative import \.\.\/src\/gone\.js resolves to no file/);
  });

  it('throws when a reached file cannot be parsed cleanly, and when the root is unreadable', () => {
    write('src/bad.ts', 'export const = ;\n');
    write('tests/a.test.ts', "import '../src/bad.js';\n");
    expect(() => reach('tests/a.test.ts')).toThrow(/import-scan-failed/);
    expect(() => reach('tests/missing.test.ts')).toThrow(/ENOENT/);
  });

  it('a file whose content changed is parsed again (the cache is keyed by content)', () => {
    const f = write('tests/a.test.ts', "import { x } from '../src/x.js';\nvoid x;\n");
    const before = fs.statSync(f);
    expect(reach('tests/a.test.ts')).toEqual(['src/x.ts']);
    fs.writeFileSync(f, "import { y } from '../src/y.js';\nvoid y;\n");
    fs.utimesSync(f, before.atime, before.mtime); // same size and mtime, different bytes
    expect(reach('tests/a.test.ts')).toEqual(['src/y.ts']);
  });

  it('loads the compiler from the root checkout when none is passed', () => {
    fs.symlinkSync(path.resolve('node_modules'), path.join(dir, 'node_modules'));
    write('tests/a.test.ts', "import { x } from '../src/x.js';\nvoid x;\n");
    expect(runtimeImportGraph([path.join(dir, 'tests/a.test.ts')]).map((g) => path.relative(dir, g))).toEqual(['src/x.ts', 'tests/a.test.ts']);
  });
});

describe('opaqueRuntimeReach: runtime reach no import walk can see', () => {
  const changed = new Set(['src/server/AgentServer.ts', 'src/core/types.ts']);
  it.each([
    ['built-output', "const CLI = path.join(ROOT, 'dist', 'cli.js');"],
    ['built-output', "spawn(process.execPath, ['dist/core/ConversationGraphLocalErasure.js']);"],
    ['built-output', '// needs a build: dist/ must exist'],
    ['runnable-entry', "run('cli.js');"],
    ['spawns-process', "import { execFileSync } from 'node:child_process';\nexecFileSync('npx', ['tsx', 'src/commands/server.ts']);"],
    ['spawns-process', "import { spawn } from 'node:child_process';\nconst c = spawn('bash', [script]);"],
    ['spawns-process', "import cp from 'child_process';\ncp.execFileSync(process.execPath, [helper]);"],
    ['spawns-process', "import { fork } from 'node:child_process';\nconst c = fork(worker);"],
    ['spawns-process', "await execa('node', [x]);"],
    ['names-changed-file', "const text = fs.readFileSync(path.join(ROOT, 'src/core/types.ts'), 'utf8');"],
    ['names-changed-file', "const text = fs.readFileSync(path.join(ROOT, 'src', 'core', 'types.ts'), 'utf8');"],
    ['names-changed-file', "// AgentServer.ts wires this route"],
  ] as const)('%s: %s', (reason, text) => {
    expect(opaqueRuntimeReach(text, changed)).toBe(reason);
  });

  it('a plain unit test with none of them: null', () => {
    expect(opaqueRuntimeReach("import { x } from '../src/x.js';\nexpect(x).toBe(1);\n", changed)).toBeNull();
  });

  it('a RegExp exec in a file without child_process is not a spawn; a relative src import is not an entry', () => {
    expect(opaqueRuntimeReach("const m = /a(b)/.exec(s);\nimport { x } from '../src/x.js';\n", changed)).toBeNull();
  });

  it('not a reach: distribution, a system bin path, a src file read as text that the change did not edit', () => {
    expect(opaqueRuntimeReach("const d = 'distribution'; const sh = '/usr/bin/env'; const b = '/bin/bash';", changed)).toBeNull();
    expect(opaqueRuntimeReach("const text = fs.readFileSync(path.join(ROOT, 'src/commands/server.ts'), 'utf8');", changed)).toBeNull();
  });
});

describe('testSideRuntimeReach', () => {
  const changed = new Set(['src/server/AgentServer.ts']);
  it('finds a reached test helper that runs built output (graph-source-paged-history-held shape)', () => {
    write('tests/helpers/privacy.ts', "import { spawnSync } from 'node:child_process';\nexport const run = () => spawnSync(process.execPath, [path.join(ROOT, 'dist', 'core', 'Erasure.js')]);\n");
    write('tests/integration/held.test.ts', "import { run } from '../helpers/privacy.js';\nrun();\n");
    expect(testSideRuntimeReach(dir, ['src/x.ts', 'tests/helpers/privacy.ts', 'tests/integration/held.test.ts'], changed))
      .toEqual({ file: 'tests/helpers/privacy.ts', reason: 'built-output' });
  });

  it('reads only test-side files: a src file that spawns is not a reach', () => {
    write('src/spawner.ts', "export const s = () => spawn('tmux', []);\n");
    write('tests/a.test.ts', "import { s } from '../src/spawner.js';\nvoid s;\n");
    expect(testSideRuntimeReach(dir, ['src/spawner.ts', 'tests/a.test.ts'], changed)).toBeNull();
  });

  it('a src module naming a changed non-module file (a .sh script) reaches it', () => {
    write('src/runner.ts', "export const script = 'src/templates/scripts/convergence-check.sh';\n");
    write('tests/a.test.ts', "import { script } from '../src/runner.js';\nvoid script;\n");
    expect(testSideRuntimeReach(dir, ['src/runner.ts', 'tests/a.test.ts'], new Set(['src/templates/scripts/convergence-check.sh'])))
      .toEqual({ file: 'src/runner.ts', reason: 'names-changed-file' });
  });

  it('a src module naming a changed module file is not a reach by name (its import edge decides)', () => {
    write('src/runner.ts', "// see AgentServer.ts\nexport const n = 1;\n");
    write('tests/a.test.ts', "import { n } from '../src/runner.js';\nvoid n;\n");
    expect(testSideRuntimeReach(dir, ['src/runner.ts', 'tests/a.test.ts'], changed)).toBeNull();
  });

  it('throws on an unreadable test-side file', () => {
    expect(() => testSideRuntimeReach(dir, ['tests/missing.ts'], changed)).toThrow(/ENOENT/);
  });
});

describe('runtimeImportGraph: the aliases of each lane (workspace packages and the supertest wrapper)', () => {
  const repo = process.cwd();
  /** A fixture checkout: a vitest.config.ts marks its root; packages/ holds the workspace; the real wrapper's shape. */
  const checkout = () => {
    write('vitest.config.ts', 'export default {};\n');
    write('packages/threadline-core/package.json', JSON.stringify({ name: '@sagemindai/threadline-core' }));
    write('packages/threadline-core/src/index.ts', "export { core } from './core.js';\n");
    write('packages/threadline-core/src/core.ts', 'export const core = 1;\n');
    write('packages/witness/package.json', JSON.stringify({ name: 'instar-witness' }));
    write('packages/witness/src/index.ts', 'export const w = 1;\n');
    write('tests/setup/supertest-with-retry.ts', "import supertest from 'supertest/index.js';\nexport default supertest;\n");
  };
  const realGraph = (t: string) => runtimeImportGraph([path.join(repo, t)], ts).map((g) => path.relative(repo, g));

  it('pins the lane table to the three lane configs: a change in any of them must update the walk', () => {
    const aliasOf = (config: string) => /resolve:\s*\{\s*alias:\s*\[(.*)\]\s*\}/.exec(fs.readFileSync(path.join(repo, config), 'utf8'))?.[1];
    const both = "{ find: '@sagemindai/threadline-core', replacement: new URL('./packages/threadline-core/src/index.ts', import.meta.url).pathname }, supertestRetryAlias";
    expect(aliasOf('vitest.config.ts')).toBe(both);
    expect(aliasOf('vitest.e2e.config.ts')).toBe(both);
    expect(aliasOf('vitest.integration.config.ts')).toBe('supertestRetryAlias');
    const supertest = fs.readFileSync(path.join(repo, 'tests/setup/supertest-alias.ts'), 'utf8');
    expect(supertest).toContain('find: /^supertest$/');
    expect(supertest).toContain("new URL('./supertest-with-retry.ts', import.meta.url)");
    const core = { spec: '@sagemindai/threadline-core', target: 'packages/threadline-core/src/index.ts' };
    const wrapper = { spec: 'supertest', target: 'tests/setup/supertest-with-retry.ts' };
    expect(LANE_ALIASES).toEqual([
      { prefixes: ['tests/unit/', 'tests/real-world-state/'], aliases: [core, wrapper] },
      { prefixes: ['tests/e2e/'], aliases: [core, wrapper] },
      { prefixes: ['tests/integration/'], aliases: [wrapper] },
    ]);
  });

  it('the real checkout\'s integration lane: threadline-core is declared at a registry version, so a route test is not refused', () => {
    const graph = realGraph('tests/integration/account-add-face-id.test.ts');
    expect(graph.some((g) => g.startsWith('src/threadline/'))).toBe(true);
    expect(graph).not.toContain('packages/threadline-core/src/index.ts');
  });

  it('the real supertest wrapper: unit, integration and e2e tests reach it, and its own supertest/index.js stays external', () => {
    for (const t of ['tests/unit/anti-replay-receiver.test.ts', 'tests/integration/account-add-face-id.test.ts', 'tests/e2e/context-layer-topic-intent-alive.test.ts']) {
      expect(realGraph(t)).toContain('tests/setup/supertest-with-retry.ts');
    }
    expect(realGraph('tests/setup/supertest-with-retry.ts')).not.toContain('node_modules/supertest/index.js');
  });

  it('the two threadline-core tests Throughput found reach the package source on this checkout (13 Dec 2026)', () => {
    for (const t of ['tests/unit/threadline-core/pair-tools.test.ts', 'tests/unit/threadline-core/approval-page-pairing.test.ts']) {
      expect(realGraph(t)).toContain('packages/threadline-core/src/index.ts');
    }
  });

  it('a unit test follows an aliased workspace package through its relative imports, and the wrapper', () => {
    checkout();
    write('tests/unit/pair.test.ts', "import { core } from '@sagemindai/threadline-core';\nimport request from 'supertest';\nvoid core; void request;\n");
    expect(reach('tests/unit/pair.test.ts')).toEqual(['packages/threadline-core/src/core.ts', 'packages/threadline-core/src/index.ts', 'tests/setup/supertest-with-retry.ts']);
  });

  it('the integration lane does not alias threadline-core: installed at a registry version it is external; linked or undeclared it refuses', () => {
    checkout();
    write('tests/integration/pair.test.ts', "import { core } from '@sagemindai/threadline-core';\nvoid core;\n");
    write('package.json', JSON.stringify({ dependencies: { '@sagemindai/threadline-core': '0.1.0' } }));
    expect(reach('tests/integration/pair.test.ts')).toEqual([]);
    write('package.json', JSON.stringify({ dependencies: { '@sagemindai/threadline-core': 'file:packages/threadline-core' } }));
    expect(() => reach('tests/integration/pair.test.ts')).toThrow(/import-scan-failed: workspace package import @sagemindai\/threadline-core is not aliased exactly in this lane/);
    write('package.json', JSON.stringify({}));
    expect(() => reach('tests/integration/pair.test.ts')).toThrow(/is not aliased exactly in this lane/);
    write('tests/integration/route.test.ts', "import request from 'supertest';\nvoid request;\n");
    expect(reach('tests/integration/route.test.ts')).toEqual(['tests/setup/supertest-with-retry.ts']);
  });

  it('refuses an unaliased workspace package and any subpath of one, in every lane; a path no lane claims gets no aliases', () => {
    checkout();
    write('package.json', JSON.stringify({ dependencies: { '@sagemindai/threadline-core': '0.1.0' } }));
    write('tests/unit/w.test.ts', "import { w } from 'instar-witness';\nvoid w;\n");
    expect(() => reach('tests/unit/w.test.ts')).toThrow(/workspace package import instar-witness is not aliased/);
    write('tests/e2e/sub.test.ts', "import { core } from '@sagemindai/threadline-core/src/core.js';\nvoid core;\n");
    expect(() => reach('tests/e2e/sub.test.ts')).toThrow(/workspace package import @sagemindai\/threadline-core\/src\/core\.js is not aliased/);
    write('tests/contract/c.test.ts', "import { core } from '@sagemindai/threadline-core';\nvoid core;\n");
    expect(reach('tests/contract/c.test.ts')).toEqual([]);
    write('tests/contract/s.test.ts', "import { core } from '@sagemindai/threadline-core/dist/core.js';\nvoid core;\n");
    expect(() => reach('tests/contract/s.test.ts')).toThrow(/is not aliased exactly in this lane/);
  });

  it('refuses an alias whose target is missing', () => {
    write('vitest.config.ts', 'export default {};\n');
    write('tests/unit/pair.test.ts', "import { core } from '@sagemindai/threadline-core';\nvoid core;\n");
    expect(() => reach('tests/unit/pair.test.ts')).toThrow(/import-scan-failed: aliased import @sagemindai\/threadline-core resolves to no file/);
  });

  it('still skips packages outside the checkout, and bare specifiers in a file outside any checkout', () => {
    checkout();
    write('tests/unit/plain.test.ts', "import fs from 'node:fs';\nimport ts from 'typescript';\nimport { x } from '../../src/x.js';\nvoid fs; void ts; void x;\n");
    expect(reach('tests/unit/plain.test.ts')).toEqual(['src/x.ts']);
    write('loose/a.ts', "import { w } from 'instar-witness';\nvoid w;\n");
    SafeFsExecutor.safeRmSync(path.join(dir, 'vitest.config.ts'), { force: true, operation: 'tests/unit/localVerify/runtimeImportGraph.test.ts:no-checkout' });
    expect(() => runtimeImportGraph([path.join(dir, 'loose/a.ts')], ts)).not.toThrow();
  });
});

describe('testsReaching: which of many tests can reach a source', () => {
  it('finds the test of a source that is only started by its place, and of what only that one imports; a list of file names starts nothing', () => {
    write('src/scan.worker.ts', "import './deep.js';");
    write('src/deep.ts', 'export const d = 1;');
    write('src/scanMain.ts', 'export {};');
    write('src/list.ts', "import './starts.js'; export const files = ['src/x.ts', 'src/scanMain.ts'];");
    write('src/starts.ts', "new Worker(new URL('./scan.worker.js', import.meta.url));");
    write('src/other/runs.ts', "fork(path.join(here, '..', 'scanMain.js')); // see './list.worker.js'");
    const tests = ['starts', 'other/runs', 'list', 'x'].map((n) => write(`tests/unit/${path.basename(n)}.test.ts`, `import '../../src/${n}.js';`)).map((f) => path.relative(dir, f));
    const names = (source: string) => testsReaching(dir, tests, [source], ts).map((f) => path.basename(f, '.test.ts'));
    expect(names('src/scan.worker.ts')).toEqual(['starts', 'list']);
    expect(names('src/deep.ts')).toEqual(['starts', 'list']);
    expect(names('src/scanMain.ts')).toEqual(['runs']);
    expect(names('src/x.ts')).toEqual(['x']);
  });

  it('answers nothing for a source that no test reaches, also beside one that is reached', () => {
    write('src/nobody.ts', 'export const n = 1;');
    const tests = [write('tests/unit/x.test.ts', "import '../../src/x.js';")].map((f) => path.relative(dir, f));
    expect(() => testsReaching(dir, tests, ['src/x.ts', 'src/nobody.ts'], ts)).toThrow('no test reaches src/nobody.ts');
  });

  const tests = { direct: "import '../../src/x.js';", second: "import './helper.js';", other: "import '../../src/y.js';", type: "import type { Y } from '../../src/x.js';" };
  const ask = (more: Record<string, string> = {}) => {
    for (const [name, text] of Object.entries({ ...tests, ...more })) write(`tests/unit/${name}.test.ts`, text);
    write('tests/unit/helper.ts', "export * from '../../src/between.js';");
    write('src/between.ts', "import { x } from './x.js'; export const b = x;");
    return testsReaching(dir, Object.keys({ ...tests, ...more }).map((n) => `tests/unit/${n}.test.ts`), ['src/x.ts'], ts).map((f) => path.basename(f, '.test.ts'));
  };

  it('finds it directly and through other files, and no test that only names a type or another source', () => {
    expect(ask()).toEqual(['direct', 'second']);
  });

  it('counts what it cannot rule out: an import nobody can follow, also in a source, and the built program', () => {
    write('src/loads.ts', 'export const load = (n: string) => import(n);');
    expect(ask({ computed: 'const n = process.argv[2]; await import(n);', behind: "import '../../src/loads.js';", built: "const cli = join(root, 'dist', 'cli.js');", gone: "import './nowhere.js';", comment: '// the server writes dist/cli.js' }))
      .toEqual(['direct', 'second', 'computed', 'behind', 'built', 'gone']);
  });
});
