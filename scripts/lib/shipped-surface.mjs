// Shipped surface (docs/specs/fix-classification.md §3): which changed paths make a
// `Change class:` line required. One definition, shared by safe-merge and the commit gate.
// Standard-library imports plus the commit gate's own scope module.
import { isInstarDevInScope } from './instar-dev-scope.mjs';

/** The commit gate's existing scope, read from here so both use one definition (§3). */
export const inScope = isInstarDevInScope;

const LOCKFILES = new Set(['package-lock.json', 'pnpm-lock.yaml', 'npm-shrinkwrap.json', 'yarn.lock']);

/** Test files never make the line required (§3, "minus test files"). */
export function isTestPath(p) {
  return p.startsWith('tests/') || /(^|\/)__tests__\//.test(p) || /\.(test|spec)\.(c|m)?[jt]sx?$/.test(p);
}

/**
 * The ordinary entries of `package.json#files` from current main and the PR head, unioned.
 * `!` negations are ignored, so a negation cannot drop a shipped path (§3, round 6).
 */
export function filesEntriesUnion(...lists) {
  const out = new Set();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const e of list) {
      if (typeof e !== 'string') continue;
      const v = e.trim().replace(/^\.\//, '').replace(/\/+$/, '');
      if (!v || v.startsWith('!')) continue;
      out.add(v);
    }
  }
  return [...out].sort();
}

/** Is `p` inside one of the `files` entries (an exact file or a folder prefix)? */
export function inFilesEntries(p, entries) {
  return entries.some((e) => p === e || p.startsWith(e + '/'));
}

/**
 * Does a `package.json` change need the line? Any change other than the `version` field does
 * (§3: scripts such as postinstall, bin, exports, files, dependencies). An unreadable side is
 * treated as a change, the safe direction.
 */
export function packageJsonNeedsLine(beforeText, afterText) {
  let a; let b;
  try { a = JSON.parse(beforeText); b = JSON.parse(afterText); } catch { return true; }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return true;
  const strip = (o) => { const { version: _v, ...rest } = o; return rest; };
  return stableStringify(strip(a)) !== stableStringify(strip(b));
}

function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/**
 * §3: is the line required for this PR?
 * - `paths`: the PR's changed paths (its GitHub file list).
 * - `filesEntries`: filesEntriesUnion(main's files, head's files).
 * - `packageJson`: { before, after } texts when package.json changed, else undefined.
 * Returns { required, because: [paths or reasons] } so a refusal can name what triggered it.
 */
export function lineRequired({ paths, filesEntries = [], packageJson } = {}) {
  const because = [];
  for (const p of paths ?? []) {
    if (p === 'package.json') {
      if (!packageJson || packageJsonNeedsLine(packageJson.before, packageJson.after)) because.push('package.json (a change other than version)');
      continue;
    }
    if (LOCKFILES.has(p)) { because.push(p); continue; }
    if (isTestPath(p)) continue;
    if (inFilesEntries(p, filesEntries) || inScope(p)) because.push(p);
  }
  return { required: because.length > 0, because };
}
