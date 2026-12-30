/**
 * The import walk the isolation re-run uses to ask "can this failed test file reach a file the
 * change edited?" (orchestrator `ineligibleFor`; docs/specs/local-verify-import-related-rerun.md).
 *
 * It differs from `localImportGraph` (verifierVersion.ts, which feeds the `vh3` verifier
 * fingerprint and is left as it is) in one way: an edge is dropped only when the TypeScript
 * parser proves it is erased before the test runs. That is:
 * - an `ImportTypeNode`: `import('./x').Y` or `typeof import('./x')` written in a TYPE position
 *   (a type alias, an annotation, an interface member). The same text in an expression is a
 *   `CallExpression` and stays an edge;
 * - a whole `import type ...` / `export type ... from` statement (the parser's `isTypeOnly`).
 *
 * Every other module reference is an edge: value and mixed imports (`import { type A, b }`),
 * side-effect imports, `export * from`, `import x = require()`, `require('./x')`, and every
 * `import(...)` call, whether awaited, assigned, chained or under a runtime `typeof`.
 *
 * Fail closed: an unreadable file, a parse with diagnostics, a missing compiler or an
 * `import()`/`require()` whose target is not a plain string literal throws. The caller treats a throw as
 * "cannot rule the change out" (the file gets no re-run), never as "unrelated".
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type * as TS from 'typescript';
import { lex } from './borrowedEligibility.js';
import { loadTypescript } from './skipRatchet.js';

export type TsModule = typeof TS;

const MODULE_EXT = /\.(js|mjs|cjs|ts|mts|cts|tsx)$/;
const CODE_EXT = /\.(js|mjs|cjs|jsx|ts|mts|cts|tsx)$/;

/** Same resolution as localImportGraph: a relative specifier, `.js` → `.ts`, bare → index. */
function resolveSpecifier(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base];
  if (base.endsWith('.js')) candidates.push(base.slice(0, -3) + '.ts');
  if (!MODULE_EXT.test(base)) candidates.push(base + '.js', base + '.ts', path.join(base, 'index.js'), path.join(base, 'index.ts'));
  for (const c of candidates) {
    if (fs.statSync(c, { throwIfNoEntry: false })?.isFile()) return c; // any other stat error throws: refuse
  }
  return null;
}

type TestAlias = { spec: string; target: string };
const THREADLINE_CORE: TestAlias = { spec: '@sagemindai/threadline-core', target: 'packages/threadline-core/src/index.ts' };
/** The supertest wrapper: an exact alias of the bare `supertest` only; `supertest/index.js` stays the external package. */
const SUPERTEST: TestAlias = { spec: 'supertest', target: 'tests/setup/supertest-with-retry.ts' };

/**
 * Each lane's module aliases (`resolve.alias` in vitest.config.ts, vitest.e2e.config.ts and
 * vitest.integration.config.ts), mirrored exactly; a unit test pins this table to the config texts. A test's lane
 * is chosen by its path, as the configs' `include` lists choose it. A path no lane claims gets no aliases.
 */
export const LANE_ALIASES: ReadonlyArray<{ prefixes: readonly string[]; aliases: readonly TestAlias[] }> = [
  { prefixes: ['tests/unit/', 'tests/real-world-state/'], aliases: [THREADLINE_CORE, SUPERTEST] },
  { prefixes: ['tests/e2e/'], aliases: [THREADLINE_CORE, SUPERTEST] },
  { prefixes: ['tests/integration/'], aliases: [SUPERTEST] },
];

/** The aliases every root's lane applies (a walk from roots in two lanes follows only what both alias). */
function walkAliases(roots: readonly string[]): readonly TestAlias[] {
  let common: readonly TestAlias[] | null = null;
  for (const r of roots) {
    const root = checkoutRoot(r);
    const rel = root === null ? null : path.relative(root, r).split(path.sep).join('/');
    const lane = rel === null ? undefined : LANE_ALIASES.find((l) => l.prefixes.some((p) => rel.startsWith(p)));
    const own = lane?.aliases ?? [];
    common = common === null ? own : common.filter((a) => own.includes(a));
  }
  return common ?? [];
}

/** The checkout a file belongs to: the nearest directory holding vitest.config.ts. Cached for one walk. */
const rootCache = new Map<string, string | null>();
function checkoutRoot(file: string): string | null {
  let dir = path.dirname(file);
  const visited: string[] = [];
  for (;;) {
    const hit = rootCache.get(dir);
    if (hit !== undefined) { for (const v of visited) rootCache.set(v, hit); return hit; }
    visited.push(dir);
    if (fs.statSync(path.join(dir, 'vitest.config.ts'), { throwIfNoEntry: false })?.isFile()) {
      for (const v of visited) rootCache.set(v, dir);
      return dir;
    }
    const up = path.dirname(dir);
    if (up === dir) { for (const v of visited) rootCache.set(v, null); return null; }
    dir = up;
  }
}

/** The names of the checkout's workspace packages (packages/<dir>/package.json), for one walk. An unreadable one throws: refuse. */
const workspaceCache = new Map<string, Set<string>>();
function workspacePackages(root: string): Set<string> {
  let names = workspaceCache.get(root);
  if (names) return names;
  names = new Set<string>();
  const dir = path.join(root, 'packages');
  if (fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    for (const entry of fs.readdirSync(dir)) {
      const manifest = path.join(dir, entry, 'package.json');
      if (!fs.statSync(manifest, { throwIfNoEntry: false })?.isFile()) continue;
      const name = (JSON.parse(fs.readFileSync(manifest, 'utf8')) as { name?: unknown }).name;
      if (typeof name === 'string') names.add(name);
    }
  }
  workspaceCache.set(root, names);
  return names;
}

/** The package a bare specifier names: `@scope/name` or `name`, without a subpath. */
function packageName(spec: string): string {
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

/**
 * Where a non-relative specifier leads inside the checkout: an alias target to follow, null for a package
 * outside it (`node:fs`, `typescript`, `supertest/index.js`, a workspace package installed at a registry version),
 * and a throw (refuse) for a workspace import the lane does not alias and that cannot be proven external: any
 * subpath (an exact alias does not apply to it), or a package not declared at a registry version.
 */
function resolveBare(fromFile: string, spec: string, aliases: readonly TestAlias[]): string | null {
  if (spec.startsWith('node:')) return null;
  const root = checkoutRoot(fromFile);
  if (root === null) return null;
  const alias = aliases.find((a) => a.spec === spec);
  if (alias) {
    const target = path.join(root, alias.target);
    if (!fs.statSync(target, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`import-scan-failed: aliased import ${spec} resolves to no file in ${fromFile}`);
    }
    return target;
  }
  const name = packageName(spec);
  if (!workspacePackages(root).has(name)) return null;
  // Not aliased in this lane, so it resolves through node_modules. The exact name declared at a registry version is
  // the installed package, not this checkout's source (the integration lane's threadline-core): external. A subpath,
  // or a package declared as a link into the checkout or not declared, cannot be proven: refuse.
  if (spec === name && isRegistryVersion(rootDependencies(root)[name])) return null;
  throw new Error(`import-scan-failed: workspace package import ${spec} is not aliased exactly in this lane, in ${fromFile}`);
}

/** A plain registry version or range (`0.1.0`, `^1.2.0`), not `file:`, `link:`, `workspace:`, a path, a URL or a tag. */
function isRegistryVersion(range: string | undefined): boolean {
  return typeof range === 'string' && /^[\^~]?\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(range);
}

/** The checkout's declared dependencies (package.json), for one walk. An unreadable one throws: refuse. */
const dependencyCache = new Map<string, Record<string, string>>();
function rootDependencies(root: string): Record<string, string> {
  let deps = dependencyCache.get(root);
  if (deps) return deps;
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
  deps = {};
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    const table = manifest[field];
    if (table && typeof table === 'object') Object.assign(deps, table);
  }
  dependencyCache.set(root, deps);
  return deps;
}

function scriptKind(ts: TsModule, file: string): TS.ScriptKind {
  if (file.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (/\.(ts|mts|cts)$/.test(file)) return ts.ScriptKind.TS;
  return ts.ScriptKind.JS;
}

/** A literal module specifier, or null when the argument is computed. */
function literalSpecifier(ts: TsModule, node: TS.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

/**
 * The module specifiers of one file that are still there when the test runs. Throws on a parse
 * with diagnostics or a computed `import()`/`require()` target.
 */
export function runtimeSpecifiers(ts: TsModule, file: string, text: string): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const diags = (sf as unknown as { parseDiagnostics?: readonly unknown[] }).parseDiagnostics;
  if (!Array.isArray(diags)) throw new Error(`import-scan-failed: no parse diagnostics for ${file}`);
  if (diags.length > 0) throw new Error(`import-scan-failed: ${diags.length} parse diagnostic(s) in ${file}`);
  const out: string[] = [];
  const visit = (node: TS.Node): void => {
    if (ts.isImportTypeNode(node)) return; // a type position: erased
    if (ts.isImportDeclaration(node)) {
      if (!node.importClause?.isTypeOnly) {
        const s = literalSpecifier(ts, node.moduleSpecifier);
        if (s !== null) out.push(s);
      }
      return;
    }
    if (ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && !node.isTypeOnly) {
        const s = literalSpecifier(ts, node.moduleSpecifier);
        if (s !== null) out.push(s);
      }
      return;
    }
    if (ts.isImportEqualsDeclaration(node)) {
      if (!node.isTypeOnly && ts.isExternalModuleReference(node.moduleReference)) {
        const s = literalSpecifier(ts, node.moduleReference.expression);
        if (s === null) throw new Error(`import-scan-failed: computed import = require() in ${file}`);
        out.push(s);
      }
      return;
    }
    if (ts.isCallExpression(node)) {
      const isImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if (isImport || isRequire) {
        const s = literalSpecifier(ts, node.arguments[0]);
        // Only a plain literal target is an edge. Any computed target refuses (Chief 16:57:15, Momentum
        // 136be3b7): even a fixed `new URL('./x.js', import.meta.url)` can be changed before the import,
        // or built by a shadowed constructor.
        if (s === null) throw new Error(`import-scan-failed: computed ${isImport ? 'import()' : 'require()'} target in ${file}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
        out.push(s);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/**
 * Parsed specifiers keyed by the file's path and content hash: one verify walks up to three
 * failed files whose graphs share most of src/, and a file whose bytes changed is parsed again
 * whatever its size or mtime. A failed parse is never cached.
 */
const specCache = new Map<string, string[]>();
const SPEC_CACHE_MAX = 20_000;

function cachedSpecifiers(ts: TsModule, file: string): string[] {
  const text = fs.readFileSync(file, 'utf-8'); // throws: an unreadable file is an unknown scan
  const key = `${file}\0${crypto.createHash('sha256').update(text).digest('hex')}`;
  const hit = specCache.get(key);
  if (hit) return hit;
  const specs = runtimeSpecifiers(ts, file, text);
  if (specCache.size >= SPEC_CACHE_MAX) specCache.clear();
  specCache.set(key, specs);
  return specs;
}

/**
 * Every file reachable through relative runtime edges, and through the roots' lane aliases, from `roots`
 * (roots included). Sorted, absolute. Package specifiers outside the checkout (`node:fs`, `typescript`) are not
 * followed; a workspace package or alias subpath that cannot be followed exactly throws (refuse). `tsModule` is for tests; otherwise the compiler is loaded from the root's
 * own checkout (the run worktree), then the verifier install.
 */
export function runtimeImportGraph(roots: readonly string[], tsModule?: TsModule): string[] {
  const ts = tsModule ?? loadTypescript(roots.map((r) => path.dirname(path.resolve(r))));
  // Checkout roots and workspace names are read fresh for each walk: a worktree can be removed and made again.
  rootCache.clear();
  workspaceCache.clear();
  dependencyCache.clear();
  const aliases = walkAliases(roots.map((r) => path.resolve(r)));
  const seen = new Set<string>();
  const stack = roots.map((r) => path.resolve(r));
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const r of importedFiles(ts, f, aliases)) if (!seen.has(r)) stack.push(r);
  }
  return [...seen].sort();
}

/** The files one file imports when it runs. Throws when one of them cannot be known. */
function importedFiles(ts: TsModule, f: string, aliases: readonly TestAlias[]): string[] {
  // A data file (`.json`) is reached but has no imports of its own: it is a leaf, not parsed.
  if (!CODE_EXT.test(f)) return [];
  const out: string[] = [];
  for (const spec of cachedSpecifiers(ts, f)) {
    if (!spec.startsWith('./') && !spec.startsWith('../')) {
      const target = resolveBare(f, spec, aliases);
      if (target !== null) out.push(target);
      continue;
    }
    const r = resolveSpecifier(f, spec);
    // A relative import that resolves to no file is an unknown edge, not a missing one.
    if (r === null) throw new Error(`import-scan-failed: relative import ${spec} resolves to no file in ${f}`);
    out.push(r);
  }
  return out;
}

/**
 * A source file started by its place, not imported: `new URL('./x.js', import.meta.url)`, or the name of a worker or of a
 * second program in quotes. `cli.js` is left out: it starts everything, and the tests of the built program count anyway.
 */
const STARTED = /new URL\(\s*['"`]\.{1,2}\/(?:[^'"`\s]*\/)?([\w.-]+)\.[cm]?[jt]s['"`]\s*,\s*import\.meta\.url|['"`](?:[^'"`\s]*\/)?([\w.-]+(?:[Ww]orker|Main|Cli))\.[cm]?js['"`]/g;

/**
 * Of `tests`, those that can reach one of `sources` when they run, directly or through other files (all repo-relative,
 * under `runDir`). What cannot be ruled out counts: a file with an import nobody can follow, and a test-side file that
 * names the built program, reach every source. A worker or a second program that is started by its place
 * counts as imported. Throws when no test at all reaches one of the sources: then nobody knows what tests it.
 * Each file is parsed once, also for thousands of tests.
 */
export function testsReaching(runDir: string, tests: readonly string[], sources: readonly string[], tsModule?: TsModule): string[] {
  const root = path.resolve(runDir);
  const ts = tsModule ?? loadTypescript([root]);
  rootCache.clear();
  workspaceCache.clear();
  dependencyCache.clear();
  const groups = new Map<string, string[]>();
  for (const t of tests) {
    const key = JSON.stringify(walkAliases([path.join(root, t)]));
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const testSide = path.join(root, 'tests') + path.sep;
  const named = new Map<string, string[]>();
  for (const name of fs.readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' })) {
    if (!CODE_EXT.test(name)) continue;
    const stem = path.basename(name).replace(CODE_EXT, '');
    named.set(stem, [...(named.get(stem) ?? []), path.join(root, 'src', name)]);
  }
  const texts = new Map<string, { built: boolean; starts: string[] }>();
  const read = (f: string) => {
    let said = texts.get(f);
    if (said) return said;
    const code = CODE_EXT.test(f) ? lex(fs.readFileSync(f, 'utf-8')).noComments : ''; // a comment starts nothing
    const starts = f.startsWith(testSide) ? [] : [...code.matchAll(STARTED)].flatMap((m) => named.get(m[1] ?? m[2]) ?? []);
    said = { built: f.startsWith(testSide) && (BUILT_OUTPUT.test(code) || RUNNABLE_ENTRY.test(code)), starts };
    texts.set(f, said);
    return said;
  };
  const reached = new Set<string>();
  const found = new Set<string>();
  for (const [key, group] of groups) {
    const aliases = JSON.parse(key) as TestAlias[];
    const importers = new Map<string, string[]>();
    const reaching = sources.map((s) => path.join(root, s));
    const seen = new Set<string>();
    const stack = group.map((t) => path.join(root, t));
    while (stack.length) {
      const f = stack.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      try {
        const { built, starts } = read(f);
        if (built) reaching.push(f);
        for (const to of [...starts, ...importedFiles(ts, f, aliases)]) {
          const from = importers.get(to);
          if (from) from.push(f); else importers.set(to, [f]);
          stack.push(to);
        }
      } catch { reaching.push(f); } // @silent-fallback-ok — what cannot be read counts as reaching: its tests stay on the Mac
    }
    for (const s of sources) if (seen.has(path.join(root, s))) reached.add(s);
    const known = new Set<string>();
    while (reaching.length) {
      const f = reaching.pop()!;
      if (known.has(f)) continue;
      known.add(f);
      reaching.push(...(importers.get(f) ?? []));
    }
    for (const t of group) if (known.has(path.join(root, t))) found.add(t);
  }
  const alone = sources.find((s) => !reached.has(s));
  if (alone !== undefined) throw new Error(`no test reaches ${alone}`);
  return tests.filter((t) => found.has(t));
}

/** Why a test-side file can reach changed code at runtime without an import edge. */
export type OpaqueReach = 'built-output' | 'runnable-entry' | 'spawns-process' | 'names-changed-file';

/** A `dist` path segment: quoted alone (`path.join(ROOT, 'dist', ...)`) or followed by a slash, in code or a comment. */
const BUILT_OUTPUT = /['"`]dist['"`]|\bdist[/\\]/;
/**
 * A runnable entry: `cli.js` (the built CLI, however its path is assembled). The repo has no
 * `bin/` folder, and a src file only runs through a spawned process, which SPAWN catches; reading
 * a changed src file is caught by its name. A system path such as `/usr/bin/env` is not an entry.
 */
const RUNNABLE_ENTRY = /\bcli\.js\b/;
/** Starts a process: a spawn-family call in a file that loads child_process, or any execa use. A bare `.exec(` on a RegExp alone is not one. */
const SPAWN_CALL = /\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(/;
const PROCESS_MODULE = /['"`](?:node:)?child_process['"`]/;
const EXECA = /\bexeca\b/;

/**
 * Can this test-side file (a test, or a test helper its runtime graph reaches) run changed code
 * in a way no import walk sees? It names the built output (a `dist` path segment: the built CLI
 * or server carries every src change), names the built CLI (`cli.js`), starts a process (a spawned script loads repo code at run time), or
 * names a changed file by its repo path or file name (it reads it, runs it or passes it on).
 * Text match on purpose: any hit, a comment included, counts as a reach, so a mistake here costs
 * a re-run and never hides a failure.
 */
export function opaqueRuntimeReach(text: string, changed: ReadonlySet<string>): OpaqueReach | null {
  if (BUILT_OUTPUT.test(text)) return 'built-output';
  if (RUNNABLE_ENTRY.test(text)) return 'runnable-entry';
  if (EXECA.test(text) || (PROCESS_MODULE.test(text) && SPAWN_CALL.test(text))) return 'spawns-process';
  return namesChanged(text, changed);
}

function namesChanged(text: string, changed: ReadonlySet<string>): OpaqueReach | null {
  for (const c of changed) {
    if (text.includes(c) || text.includes(path.posix.basename(c))) return 'names-changed-file';
  }
  return null;
}

/**
 * The first file of a walked graph (`rel`: repo-relative paths) that reaches changed code without
 * an import edge, with its reason; null when none does. A test-side file (under `tests/`) is
 * checked against every rule. Any other file (src included) is checked only for naming a changed
 * file that is not a walkable module (a `.sh` script, a template, a `.md` or an unimported
 * `.json`): src code that runs or reads such a file reaches the change, while src code starting
 * processes is its normal job and its module edges are already walked. Throws on an unreadable
 * file (the caller refuses).
 */
export function testSideRuntimeReach(runDir: string, rel: readonly string[], changed: ReadonlySet<string>): { file: string; reason: OpaqueReach } | null {
  const nonModule = new Set([...changed].filter((c) => !CODE_EXT.test(c)));
  for (const r of rel) {
    const testSide = r.startsWith('tests/');
    if (!testSide && nonModule.size === 0) continue;
    const text = fs.readFileSync(path.join(runDir, r), 'utf-8');
    const reason = testSide ? opaqueRuntimeReach(text, changed) : namesChanged(text, nonModule);
    if (reason) return { file: r, reason };
  }
  return null;
}
