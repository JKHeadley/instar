#!/usr/bin/env node
// safe-git-allow: read-only git (diff, show, merge-base) in a lint; SafeGitExecutor is not importable from a standalone .mjs.
// Governed by (docs/STANDARDS-REGISTRY.md cites this file as enforcement of):
//   *Maturation Path — Test Agent → Development Agent → Fleet*
/**
 * lint-unladdered-code-default.mjs — a new config read with an off or practice default needs a
 * ladder row. Spec: docs/specs/gap-fix-ladder-truth.md section 2.3.
 *
 * The coverage ratchet (tests/unit/feature-ladders-coverage.test.ts) sees off and practice
 * defaults declared in ConfigDefaults. This check sees the ones written in code: an
 * `=== true` opt-in, a `dryRun !== false` default, a DEFAULT object with `enabled: false`, a
 * dev-gate read of a path outside the dev-gated registry.
 *
 * It judges only reads whose expression overlaps a line the change adds or modifies
 * (`git diff -M -w`), in TypeScript under src/ (tests, ConfigDefaults.ts and
 * devGatedFeatures.ts skipped).
 *   - BLOCKS a read the scanner traced to the agent config (see scripts/lib/config-read-scan.mjs)
 *     whose path no ladder entry covers and the coverage ratchet does not already own; and a
 *     `// ladder: <id>` comment naming an entry that does not exist or, on a traced read, an
 *     entry that does not cover that path.
 *   - ADVISES (prints, does not fail) on the same forms when the read could not be traced.
 *   - `// ladder-exempt: <reason>` (any non-empty reason) on the line or the line above accounts
 *     for a read. Every exemption and advisory is printed for the change's reviewer.
 *
 * Usage:
 *   node scripts/lint-unladdered-code-default.mjs            # staged diff, else merge base with origin/main
 *   node scripts/lint-unladdered-code-default.mjs --staged   # staged diff only
 * With no merge base: prints `unchecked: no merge base`; exits 1 when CI is set, 0 otherwise.
 * Exit 1 on any block.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { devGatedPaths, instarConfigKeys, literalKeyPaths, scanSource, stripSwitch } from './lib/config-read-scan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BLOCKING_FORMS = new Set(['opt-in', 'practice-unless-false', 'default-object']);
const SKIP = [/^src\/config\/ConfigDefaults\.ts$/, /^src\/core\/devGatedFeatures\.ts$/, /\.test\.ts$/, /\.d\.ts$/];

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** Which diff to judge: the staged one, or the branch against its merge base. */
export function diffBasis(stagedOnly, env = process.env) {
  try {
    const staged = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']).split('\n').filter(Boolean);
    if (staged.length > 0 || stagedOnly) return { range: ['--cached'], source: 'staged' };
  } catch { return { range: null, source: 'git-unavailable' }; } // @silent-fallback-ok — reported as unchecked by the caller
  for (const base of ['origin/main', 'main']) {
    try {
      const mb = git(['merge-base', base, 'HEAD']).trim();
      if (mb) return { range: [`${mb}...HEAD`], source: `merge-base:${base}` };
    } catch { /* @silent-fallback-ok — try the next base name */ }
  }
  void env;
  return { range: null, source: 'no-merge-base' };
}

/** Added or modified line numbers per changed src file. */
export function addedLines(range) {
  const out = new Map();
  const diff = git(['diff', ...range, '-M', '-w', '-U0', '--', 'src']);
  let file = null;
  for (const line of diff.split('\n')) {
    const f = line.match(/^\+\+\+ b\/(.+)$/);
    if (f) { file = f[1]; if (!out.has(file)) out.set(file, new Set()); continue; }
    if (line.startsWith('+++ /dev/null')) { file = null; continue; }
    const h = line.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/);
    if (h && file) {
      const start = Number(h[1]);
      const count = h[2] === undefined ? 1 : Number(h[2]);
      for (let i = 0; i < count; i++) out.get(file).add(start + i);
    }
  }
  return out;
}

/** Text of a file as staged (commit hook) or as committed/working (merge-base mode). */
function readVersion(file, source) {
  if (source === 'staged') {
    try { return git(['show', `:${file}`]); } catch { return null; } // @silent-fallback-ok — a deleted file has nothing to judge
  }
  try { return fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch { return null; } // @silent-fallback-ok — same
}

/** Everything a decision needs about the registry and the ratchet, from the same version as the diff. */
export function loadContext(read) {
  const registry = JSON.parse(read('src/data/feature-ladders.json'));
  const covered = new Map();
  const ids = new Set();
  for (const e of registry.entries) {
    ids.add(e.id);
    const keys = [e.id, ...(e.aliases ?? []), ...(e.flag ? [e.flag.path, ...(e.flag.dryRunPath ? [e.flag.dryRunPath] : [])] : [])];
    for (const k of keys) covered.set(stripSwitch(k), e.id);
  }
  const topLevelKeys = instarConfigKeys(read('src/core/types.ts'));
  for (const k of covered.keys()) topLevelKeys.add(k.split('.')[0]);
  const exactPaths = new Set(registry.entries.filter(e => e.flag && !/\.(enabled|dryRun)$/.test(e.flag.path)).map(e => e.flag.path));
  const gated = devGatedPaths(read('src/core/devGatedFeatures.ts'));
  // The ratchet owns a path ConfigDefaults sets the very key of.
  const defaultsKeys = literalKeyPaths('ConfigDefaults.ts', read('src/config/ConfigDefaults.ts'));
  return { covered, ids, topLevelKeys, exactPaths, gated, defaultsKeys };
}

const COMMENT_RE = /\/\/\s*ladder(-exempt)?:\s*(.*)$/;

function accountFor(lines, line) {
  for (const n of [line, line - 1]) {
    const m = (lines[n - 1] ?? '').match(COMMENT_RE);
    if (m) return m[1] ? { kind: 'exempt', reason: m[2].trim() } : { kind: 'ladder', id: m[2].trim().split(/\s/)[0] };
  }
  return null;
}

/**
 * Judge the reads of one file. Pure: tests drive it with fixtures.
 * @returns {{ blocks: string[], advisories: string[], exemptions: string[] }}
 */
export function judgeFile(file, text, added, ctx) {
  const blocks = [];
  const advisories = [];
  const exemptions = [];
  const lines = text.split('\n');
  const reads = scanSource(file, text, { topLevelKeys: ctx.topLevelKeys, exactPaths: ctx.exactPaths });
  for (const r of reads) {
    let touched = false;
    for (let l = r.line; l <= r.endLine; l++) if (added.has(l)) { touched = true; break; }
    if (!touched) continue;
    const stripped = r.path ? stripSwitch(r.path) : null;
    // A gate read is a candidate when its path is outside the dev-gated registry, or cannot be traced.
    const gateOutside = r.form === 'dev-gate' && (stripped === null || !ctx.gated.has(stripped));
    const candidate = BLOCKING_FORMS.has(r.form) || gateOutside;
    const where = `${file}:${r.line}`;
    const account = accountFor(lines, r.line);
    if (!candidate) continue;
    if (account?.kind === 'ladder') {
      if (!ctx.ids.has(account.id)) { blocks.push(`${where}: // ladder: ${account.id} names no ladder entry`); continue; }
      if (stripped && ctx.covered.get(stripped) !== account.id) { blocks.push(`${where}: // ladder: ${account.id} does not cover ${stripped}`); continue; }
      continue;
    }
    if (account?.kind === 'exempt') {
      if (!account.reason) { blocks.push(`${where}: // ladder-exempt: needs a reason`); continue; }
      exemptions.push(`${where}: ${r.expr} — exempt: ${account.reason}`);
      continue;
    }
    if (stripped === null) {
      advisories.push(`${where}: possible code default with no row (${r.form}): ${r.expr} — add // ladder: <entry id> or // ladder-exempt: <reason> if it is one`);
      continue;
    }
    if (ctx.covered.has(stripped)) continue;
    // The coverage ratchet owns a dev-gated path and a key ConfigDefaults sets.
    if (ctx.gated.has(stripped) || (r.path && ctx.defaultsKeys.has(r.path))) continue;
    blocks.push(`${where}: ${r.expr} reads ${r.path} (${r.form}) and no ladder entry covers ${stripped}. Add a row to src/data/feature-ladders.json, or // ladder: <entry id>, or // ladder-exempt: <reason>.`);
  }
  return { blocks, advisories, exemptions };
}

function main() {
  const stagedOnly = process.argv.includes('--staged');
  const basis = diffBasis(stagedOnly);
  if (!basis.range) {
    console.log(`lint-unladdered-code-default: unchecked: ${basis.source === 'no-merge-base' ? 'no merge base' : basis.source}`);
    process.exit(process.env.CI ? 1 : 0);
  }
  const added = addedLines(basis.range);
  const read = (f) => readVersion(f, basis.source) ?? '';
  const ctx = loadContext(read);
  const all = { blocks: [], advisories: [], exemptions: [] };
  for (const [file, lines] of added) {
    if (!file.endsWith('.ts') || SKIP.some(re => re.test(file)) || lines.size === 0) continue;
    const text = readVersion(file, basis.source);
    if (text === null) continue;
    const r = judgeFile(file, text, lines, ctx);
    all.blocks.push(...r.blocks); all.advisories.push(...r.advisories); all.exemptions.push(...r.exemptions);
  }
  for (const a of all.advisories) console.log(`advisory: ${a}`);
  for (const e of all.exemptions) console.log(`exemption: ${e}`);
  if (all.blocks.length) {
    console.error('\n❌ lint-unladdered-code-default: a new config read has an off or practice default and no ladder row (docs/specs/gap-fix-ladder-truth.md §2.3):\n');
    for (const b of all.blocks) console.error(`  ${b}`);
    process.exit(1);
  }
  console.log(`lint-unladdered-code-default: clean (${basis.source}; ${all.advisories.length} advisory, ${all.exemptions.length} exempt)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
