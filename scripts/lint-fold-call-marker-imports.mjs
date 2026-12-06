#!/usr/bin/env node
// Governed by (docs/STANDARDS-REGISTRY.md cites this file as enforcement of):
//   *Structure beats Willpower*
/**
 * lint-fold-call-marker-imports.mjs — only the fold's three call sites may mark a call as a fold
 * call (docs/specs/internal-call-pool-login.md §2.2).
 *
 * `markFoldCall` routes a Claude call through the pool-login resolver and the locked-down launch
 * (no tools, no setting sources, hooks off). The marker is a module-private Symbol, so a caller
 * cannot forge it by name; this lint closes the other door, importing the function itself. Exactly
 * these five files may import `markFoldCall` or read `foldCallKind`/`isFoldCall`:
 *
 *   - src/monitoring/foldAudit.ts, foldProbe.ts, foldGrade.ts  — the three call sites
 *   - src/core/ClaudeCliIntelligenceProvider.ts                 — reads the marker to launch
 *   - src/core/internalCallLogin.ts                             — defines them
 *
 * The check is per file, not per line, so every import shape is caught: a multi-line import, a
 * dynamic `await import(...)` destructure, a namespace import (`import * as x` then `x.markFoldCall`)
 * and a re-export. A file is flagged when it references the internalCallLogin module in any of
 * those ways AND names a marker identifier anywhere; each naming line is reported. A wildcard
 * re-export (`export * from` the module) is flagged by itself, since it would hand the marker to
 * files that never name the module.
 *
 * Any other import under src/ or scripts/ is a widening the spec reserves for its own step (§8),
 * and must come with a spec change, not a code change. Tests are exempt. A line carrying the
 * marker `// internal-login: deferred(CMT-<id>)` is a tracked, intentional exception.
 *
 * Exit 0 = clean. Exit 1 = at least one offending file (printed).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const ALLOWED_IMPORTERS = new Set([
  path.join('src', 'monitoring', 'foldAudit.ts'),
  path.join('src', 'monitoring', 'foldProbe.ts'),
  path.join('src', 'monitoring', 'foldGrade.ts'),
  path.join('src', 'core', 'ClaudeCliIntelligenceProvider.ts'),
  path.join('src', 'core', 'internalCallLogin.ts'),
]);

// Any static import, re-export, dynamic import() or require() of the internalCallLogin module.
const MODULE_REF = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)['"][^'"]*internalCallLogin(?:\.[cm]?[jt]s)?['"]/;
const MARKER_NAME = /\b(?:markFoldCall|foldCallKind|isFoldCall)\b/;
// A wildcard re-export would let another file import the marker without naming this module.
const STAR_REEXPORT = /\bexport\s*\*\s*(?:as\s+\w+\s*)?from\s*['"][^'"]*internalCallLogin(?:\.[cm]?[jt]s)?['"]/;
const DEFERRED = /\/\/\s*internal-login:\s*deferred\(CMT-[A-Za-z0-9-]+\)/;

function walk(dir, out = []) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
      walk(full, out);
    } else if (/\.(ts|js|mjs|cjs)$/.test(e.name) && !/\.test\.(ts|js|mjs)$/.test(e.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Pure, for tests: the offending lines in one file's text. A file that references the
 * internalCallLogin module and names a marker identifier is flagged at each naming line; a naming
 * line carrying the deferred marker is a tracked exception.
 */
export function scanText(relPath, text) {
  if (ALLOWED_IMPORTERS.has(relPath)) return [];
  if (!MODULE_REF.test(text)) return [];
  const hits = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if ((MARKER_NAME.test(line) || STAR_REEXPORT.test(line)) && !DEFERRED.test(line)) hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
  }
  return hits;
}

export function run(root = ROOT) {
  const files = [...walk(path.join(root, 'src')), ...walk(path.join(root, 'scripts'))];
  const offenders = [];
  for (const f of files) {
    const rel = path.relative(root, f);
    const hits = scanText(rel, fs.readFileSync(f, 'utf8'));
    for (const h of hits) offenders.push({ file: rel, ...h });
  }
  return offenders;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const offenders = run();
  if (offenders.length === 0) {
    console.log('lint-fold-call-marker-imports: clean (marker imported only by the fold\'s three call sites and the Claude provider)');
    process.exit(0);
  }
  console.error('lint-fold-call-marker-imports: the fold-call marker may be imported only by the fold\'s three call sites and the Claude provider (docs/specs/internal-call-pool-login.md §2.2). Offending imports:');
  for (const o of offenders) console.error(`  ${o.file}:${o.line}  ${o.text}`);
  console.error('Widening the set of calls is the spec\'s own step (§8): change the spec, not the allowlist.');
  process.exit(1);
}
