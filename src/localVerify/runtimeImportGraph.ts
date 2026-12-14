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
 * Every file reachable through relative runtime edges from `roots` (roots included). Sorted,
 * absolute. Package specifiers (`node:fs`, `typescript`) are not followed, as in
 * localImportGraph. `tsModule` is for tests; otherwise the compiler is loaded from the root's
 * own checkout (the run worktree), then the verifier install.
 */
export function runtimeImportGraph(roots: readonly string[], tsModule?: TsModule): string[] {
  const ts = tsModule ?? loadTypescript(roots.map((r) => path.dirname(path.resolve(r))));
  const seen = new Set<string>();
  const stack = roots.map((r) => path.resolve(r));
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    // A data file (`.json`) is reached but has no imports of its own: it is a leaf, not parsed.
    if (!CODE_EXT.test(f)) continue;
    for (const spec of cachedSpecifiers(ts, f)) {
      if (!spec.startsWith('./') && !spec.startsWith('../')) continue;
      const r = resolveSpecifier(f, spec);
      // A relative import that resolves to no file is an unknown edge, not a missing one.
      if (r === null) throw new Error(`import-scan-failed: relative import ${spec} resolves to no file in ${f}`);
      if (!seen.has(r)) stack.push(r);
    }
  }
  return [...seen].sort();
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
