/**
 * Git-backed signal sources for the AgentWorktreeReaper. Kept separate from the
 * classifier so the reaper stays unit-testable with fakes; the merged-detection
 * is itself a standalone, fake-git-testable function.
 *
 * All queries are read-only (SafeGitExecutor.readSync). The single destructive
 * op — `git worktree remove` — goes through SafeGitExecutor.execSync.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { withSyncOp } from '../core/InFlightSyncOpMarker.js';
import { classifyPorcelain } from '../core/worktreeDirtyCheck.js';
import type { AgentWorktreeReaperDeps, WorktreeInfo } from './AgentWorktreeReaper.js';
import { type WorktreeEnumeration, summarizeEnumerationError } from './worktreeEnumeration.js';
import { GENERATED_STANDARDS_REGISTRY_OUTPUTS } from '../core/standardsRegistryPath.js';
import { KEY_MATERIAL_PATHS, KEY_MATERIAL_FILES, KEY_MATERIAL_ROOT_NAME_PREFIXES } from '../core/keyMaterialPaths.js';

/**
 * Reaper-specific residue denylist (spec: worktree-reaper-untracked-blindspot).
 * Empty by design. This gates an irreversible `git worktree remove`, and even
 * cache/marker names can hold unique user-authored bytes. Keep any such file
 * until it is explicitly inspected or archived by a separate cleanup path.
 * We do NOT mutate DEFAULT_RESIDUE_DENYLIST (it feeds the separate yield-safety
 * config list + other consumers); the reaper carries its own list.
 */
export const REAPER_RESIDUE_DENYLIST: readonly string[] = [];

/**
 * The reaper's trash folder directly under `.worktrees/` (spec
 * reaper-removal-out-of-process §2). Nothing in it is a live worktree; every walk
 * and listing of `.worktrees/*` skips it.
 */
export const WORKTREE_TRASH_DIRNAME = '.trash';

/** Read-only git executor signature (injected so this module is testable). */
export type ReadGit = (args: string[], cwd: string) => string;

/**
 * The commit gate's own per-change records. Only names the gate itself writes
 * match (ISO timestamp prefix, directly in the record folder, `.json`): a
 * hand-named file there is still treated as work and keeps the checkout.
 */
const GATE_RECORD_PATH = /^\.instar\/instar-dev-(?:decisions|traces)\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[^/]+\.json$/;

export function isGateRecordPath(relPath: string): boolean {
  return GATE_RECORD_PATH.test(relPath);
}

/**
 * Ignored entries a merged, clean checkout can lose without losing work
 * (spec docs/specs/disk-steward.md §4). Each class is corroborated by the
 * checkout itself, never by the name alone:
 *   - a `node_modules` SYMLINK (any depth): removed as a link by
 *     `git worktree remove`, never followed, so its target (often an install
 *     many checkouts share) is untouched. A real `node_modules` directory stays
 *     `work`: nothing in the checkout proves it holds no hand edits, and other
 *     checkouts may link into it.
 *   - root `dist/`: only when every file in it maps back to a source file
 *     the checkout's own tsconfig compiles into it (see distIsBuildOutput).
 *   - the registry copy (`GENERATED_STANDARDS_REGISTRY_OUTPUTS[0]`): only when its git blob hash equals
 *     `HEAD:docs/STANDARDS-REGISTRY.md`, so its exact bytes are in a commit
 *     (spec reaper-generated-files-regenerable §1).
 * `archived-residue` (spec reaper-generated-files-regenerable §2-3): the closed
 * list of the repo's own generated files below, regular files only. Not proven,
 * so their bytes are archived and verified before removal, like gate records.
 * Anything else ignored stays `work`, as before (a hand-made `notes/dist/`
 * or an `audit-data/` folder keeps the checkout).
 */
export type IgnoredEntryClass = 'gate-record' | 'regenerable' | 'archived-residue' | 'work';

/**
 * The repo's own generated files (spec docs/specs/reaper-generated-files-regenerable.md §2).
 * A closed list: each entry names the step that writes it. These are NOT proven
 * regenerable, so `preserveGateRecords` archives their bytes and verifies the
 * copy before the checkout can be removed. A path is added here only with a
 * named writer and a measurement, never by a judgment at deletion time.
 */
export const ARCHIVED_RESIDUE_FILES: Readonly<Record<string, string>> = {
  [GENERATED_STANDARDS_REGISTRY_OUTPUTS[1]]: 'scripts/generate-standards-registry-asset.mjs',
  'src/data/standards-guard-index.json': 'scripts/generate-standards-registry-asset.mjs',
  'src/data/standards-guard-index.meta.json': 'scripts/generate-standards-registry-asset.mjs',
  'src/data/builtin-manifest.json': 'scripts/generate-builtin-manifest.cjs',
  '.instar/standards-coverage.json': 'scripts/standards-coverage.mjs',
  '.instar/dup-build-cache.json': 'scripts/lib/duplicate-build-check.mjs',
  '.instar/docs-coverage.json': 'scripts/docs-coverage.mjs',
  '.instar/docs-coverage.md': 'scripts/docs-coverage.mjs',
};

/**
 * Folders whose direct children are archived residue (one level only; a
 * subfolder, a link or a name off the rule makes the whole folder `work`).
 *   - `.husky/_/`: husky's install in `npm run prepare` (hook stubs, `h`, `husky.sh`, `.gitignore`).
 *   - `.instar/audit/`: the per-checkout SafeGitExecutor / SafeFsExecutor audit trails.
 */
export const ARCHIVED_RESIDUE_DIRS: Readonly<Record<string, { writer: string; child: RegExp }>> = {
  '.husky/_': { writer: 'husky install (npm run prepare)', child: /^[^/]+$/ },
  '.instar/audit': { writer: 'SafeGitExecutor / SafeFsExecutor audit trail', child: /^[^/]+\.jsonl(?:\.1)?$/ },
};

/** The generator writes a verbatim byte copy of this tracked file (scripts/generate-standards-registry-asset.mjs). */
export const REGISTRY_COPY_PATH: string = GENERATED_STANDARDS_REGISTRY_OUTPUTS[0];
export const REGISTRY_SOURCE_PATH = 'docs/STANDARDS-REGISTRY.md';

/** All compiler outputs of one build are written within this window. */
export const DIST_BUILD_WINDOW_MS = 15 * 60_000;

/** dist/ subfolders the repo's own `build` script writes beside tsc output. */
export const BUILD_GENERATED_DIST_DIRS = ['data', 'keys', 'native'] as const;

function readTsconfigDirs(checkout: string): { outDir?: string; rootDir?: string } | null {
  try {
    const raw = fs.readFileSync(path.join(checkout, 'tsconfig.json'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    const co = (JSON.parse(raw) as { compilerOptions?: { outDir?: unknown; rootDir?: unknown } }).compilerOptions ?? {};
    const norm = (v: unknown) => (typeof v === 'string' ? path.normalize(v).replace(/[\\/]+$/, '') : undefined);
    return { outDir: norm(co.outDir), rootDir: norm(co.rootDir) };
  } catch {
    return null; // @silent-fallback-ok — no readable build config ⇒ dist/ is not corroborated ⇒ work (KEEP)
  }
}

/**
 * Root `dist/` is build output only when (a) the checkout's own tsconfig builds
 * `rootDir` into `outDir: dist`, and (b) every file under it is either a
 * compiler output of a source file present in `rootDir` (`x.js`, `x.d.ts` and
 * their maps for `x.ts`/`x.tsx`/`x.mts`/`x.cts`/`x.js`) or lives in a folder the
 * build script generates. Any other file (a hand-placed `dist/hotfix.js`) means
 * `work`. The checkout is clean and merged when this runs, so a present source
 * file is tracked source.
 */
function distIsBuildOutput(checkout: string): boolean {
  const dirs = readTsconfigDirs(checkout);
  if (!dirs || dirs.outDir !== 'dist' || !dirs.rootDir) return false;
  const distRoot = path.join(checkout, 'dist');
  const srcRoot = path.join(checkout, dirs.rootDir);
  try {
    if (fs.lstatSync(distRoot).isSymbolicLink()) return true; // removed as a link, never followed
    const stack = [''];
    let minMtime = Infinity;
    let maxMtime = -Infinity;
    while (stack.length) {
      const rel = stack.pop()!;
      for (const ent of fs.readdirSync(path.join(distRoot, rel), { withFileTypes: true })) {
        const childRel = rel ? path.join(rel, ent.name) : ent.name;
        if (ent.isDirectory()) { stack.push(childRel); continue; }
        const top = childRel.split(path.sep)[0];
        if ((BUILD_GENERATED_DIST_DIRS as readonly string[]).includes(top) && childRel !== top) {
          // Written by the build script in the same build: only the window check applies.
          const gm = fs.lstatSync(path.join(distRoot, childRel)).mtimeMs;
          if (gm < minMtime) minMtime = gm;
          if (gm > maxMtime) maxMtime = gm;
          continue;
        }
        const m = /^(.*)\.(?:d\.ts\.map|d\.ts|js\.map|js|d\.mts|mjs|d\.cts|cjs)(?:\.map)?$/.exec(childRel);
        if (!m) return false;
        const stem = path.join(srcRoot, m[1]);
        if (!['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs'].some((ext) => fs.existsSync(stem + ext))) return false;
        const mt = fs.lstatSync(path.join(distRoot, childRel)).mtimeMs;
        if (mt < minMtime) minMtime = mt;
        if (mt > maxMtime) maxMtime = mt;
      }
    }
    // The compiler rewrites every output on each build, so all outputs share one
    // build window. A file edited by hand afterwards falls outside it ⇒ work.
    return maxMtime === -Infinity || maxMtime - minMtime <= DIST_BUILD_WINDOW_MS;
  } catch {
    return false; // @silent-fallback-ok — unreadable output ⇒ not corroborated ⇒ work (KEEP)
  }
}

export function classifyIgnoredEntry(relPath: string, checkout: string, readGit?: ReadGit): IgnoredEntryClass {
  if (isGateRecordPath(relPath)) return 'gate-record';
  const segments = relPath.replace(/\/+$/, '').split('/');
  if (segments.some((s) => s === '' || s === '..' || s === '.')) return 'work';
  const nm = segments.indexOf('node_modules');
  if (nm >= 0) return isSymlink(path.join(checkout, ...segments.slice(0, nm + 1))) ? 'regenerable' : 'work';
  if (segments[0] === 'dist' && distIsBuildOutput(checkout)) return 'regenerable';
  const rel = segments.join('/');
  if (rel === REGISTRY_COPY_PATH) return readGit && registryCopyIsCommitted(checkout, readGit) ? 'regenerable' : 'work';
  if (Object.prototype.hasOwnProperty.call(ARCHIVED_RESIDUE_FILES, rel)) {
    return isPlainFileInCheckout(checkout, segments) ? 'archived-residue' : 'work';
  }
  if (Object.prototype.hasOwnProperty.call(ARCHIVED_RESIDUE_DIRS, rel)) {
    // A wholly ignored folder git reports as one entry: read exactly one level.
    return expandResidueDir(checkout, rel) ? 'archived-residue' : 'work';
  }
  const parent = segments.slice(0, -1).join('/');
  if (segments.length > 1 && Object.prototype.hasOwnProperty.call(ARCHIVED_RESIDUE_DIRS, parent)) {
    // One child of a listed folder, reported by name.
    return ARCHIVED_RESIDUE_DIRS[parent].child.test(segments[segments.length - 1]) && isPlainFileInCheckout(checkout, segments)
      ? 'archived-residue' : 'work';
  }
  return 'work';
}

/**
 * The registry copy is provably in a commit only when its git blob hash equals
 * the blob of its tracked source at HEAD. Any failure ⇒ not proven ⇒ work.
 */
function registryCopyIsCommitted(checkout: string, readGit: ReadGit): boolean {
  const segments = REGISTRY_COPY_PATH.split('/');
  if (!isPlainFileInCheckout(checkout, segments)) return false;
  try {
    const source = readGit(['-C', checkout, 'rev-parse', '--verify', '--quiet', `HEAD:${REGISTRY_SOURCE_PATH}`], checkout).trim();
    if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/.test(source)) return false;
    // The copy's git blob id, computed in-process (git's own formula: "blob <size>\0" + bytes,
    // SHA-1 or SHA-256 by the repo's object format). `git hash-object` is refused by the
    // source-tree guard inside every agent worktree, which made this proof fail for every
    // checkout in production (the unit fixture was not a source-tree checkout).
    const bytes = fs.readFileSync(path.join(checkout, ...segments));
    const copy = crypto.createHash(source.length === 64 ? 'sha256' : 'sha1')
      .update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes])).digest('hex');
    return copy === source;
  } catch {
    return false; // @silent-fallback-ok — no proof ⇒ work (KEEP)
  }
}

/** A regular file (never a link) whose every folder on the way from the checkout is a real folder. */
function isPlainFileInCheckout(checkout: string, segments: string[]): boolean {
  try {
    for (let i = 1; i < segments.length; i++) {
      if (!fs.lstatSync(path.join(checkout, ...segments.slice(0, i))).isDirectory()) return false;
    }
    return fs.lstatSync(path.join(checkout, ...segments)).isFile();
  } catch {
    return false; // @silent-fallback-ok — unreadable ⇒ not proven a plain file ⇒ work (KEEP)
  }
}

/**
 * The children of a listed residue folder, as checkout-relative paths, or null
 * when the folder (or any folder above it) is a link, or any child is not a
 * regular file matching the folder's rule.
 */
function expandResidueDir(checkout: string, relDir: string): string[] | null {
  const rule = ARCHIVED_RESIDUE_DIRS[relDir];
  if (!rule) return null;
  const segments = relDir.split('/');
  try {
    for (let i = 1; i <= segments.length; i++) {
      if (!fs.lstatSync(path.join(checkout, ...segments.slice(0, i))).isDirectory()) return null;
    }
    const out: string[] = [];
    for (const ent of fs.readdirSync(path.join(checkout, ...segments), { withFileTypes: true })) {
      if (!ent.isFile() || !rule.child.test(ent.name)) return null;
      out.push(`${relDir}/${ent.name}`);
    }
    return out;
  } catch {
    return null; // @silent-fallback-ok — unreadable ⇒ work (KEEP)
  }
}

/** True only for a symbolic link (lstat; the link is never followed). */
function isSymlink(p: string): boolean {
  try { return fs.lstatSync(p).isSymbolicLink(); }
  catch { return false; } // @silent-fallback-ok — unreadable ⇒ not proven a link ⇒ work (KEEP)
}

/**
 * Checkouts under `worktreesDir` that some symlink OUTSIDE them points into
 * (disk-steward §4). On Echo's Studio worktrees chain their node_modules
 * through each other and the 2.0 pipeline links into checkouts, so removing a
 * link target breaks every checkout behind it. Walks, without blocking the
 * event loop: each checkout's top levels (not inside node_modules), the agent
 * home's top level, `.worktrees-deps/` and `.instar/lanes/` in full. Each link
 * is resolved both lexically (catches a target that is itself a link) and by
 * realpath. null when any walk fails or runs out of time (callers then keep
 * every checkout).
 */
export interface InboundLinkIndex {
  /** Realpaths of checkouts something outside them links into. */
  linked: Set<string>;
  /** Unreadable folders owned by another account (skipped; their links cannot be used by this agent's processes). */
  skippedForeign: string[];
}

/**
 * Walk `root` for symlinks without following them. maxDepth counts levels below
 * root; `pruneName` folders are not entered. Returns null when a folder this
 * account owns cannot be read (unknown ⇒ callers keep everything). A folder
 * owned by another account that this account cannot read is skipped and
 * listed: no process running as this account can traverse it to use its links.
 */
async function walkLinks(root: string, maxDepth: number, pruneName: string | null, out: string[], skipped: string[], deadline: number, skipTopNames: ReadonlySet<string> = new Set()): Promise<boolean> {
  const uid = typeof process.getuid === 'function' ? process.getuid() : -1;
  const stack: Array<[string, number]> = [[root, 0]];
  while (stack.length) {
    if (Date.now() > deadline) return false;
    const [dir, depth] = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (err) {
      // @silent-fallback-ok — an unreadable folder makes the index unknown (false), which keeps every checkout
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' && dir !== root) continue; // vanished mid-walk
      if (code === 'ENOENT') return true;
      if (code === 'EACCES' || code === 'EPERM') {
        try {
          const st = await fs.promises.lstat(dir);
          if (uid >= 0 && st.uid !== uid) { skipped.push(dir); continue; }
        } catch { /* @silent-fallback-ok — unknown owner ⇒ unknown index, which keeps every checkout */ }
      }
      return false;
    }
    for (const e of entries) {
      if (depth === 0 && skipTopNames.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isSymbolicLink()) out.push(full);
      else if (e.isDirectory() && depth < maxDepth && e.name !== pruneName) stack.push([full, depth + 1]);
    }
  }
  return true;
}

export async function buildInboundLinkIndex(agentHome: string, worktreesDir: string, opts?: { timeoutMs?: number }): Promise<InboundLinkIndex | null> {
  const deadline = Date.now() + (opts?.timeoutMs ?? 300_000);
  const worktreesReal = (() => { try { return fs.realpathSync(worktreesDir); } catch { return worktreesDir; } })(); // @silent-fallback-ok — unresolvable ⇒ compare the literal path
  const links: string[] = [];
  const skippedForeign: string[] = [];
  // The trash holds only renamed-away checkouts (reaper-removal-out-of-process §2): never walked.
  const noTrash = new Set([WORKTREE_TRASH_DIRNAME]);
  const walks: Array<[string, number, string | null, ReadonlySet<string>]> = [
    [worktreesDir, 3, 'node_modules', noTrash],
    [agentHome, 0, null, new Set()],
    [path.join(agentHome, '.worktrees-deps'), Number.MAX_SAFE_INTEGER, null, new Set()],
    [path.join(agentHome, '.instar', 'lanes'), Number.MAX_SAFE_INTEGER, null, new Set()],
  ];
  for (const [root, depth, prune, skipTop] of walks) {
    if (!(await walkLinks(root, depth, prune, links, skippedForeign, deadline, skipTop))) return null;
  }
  const owner = (p: string): string | null => {
    const norm = p === worktreesDir || p.startsWith(worktreesDir + path.sep) ? worktreesReal + p.slice(worktreesDir.length) : p;
    if (!norm.startsWith(worktreesReal + path.sep)) return null;
    const slug = norm.slice(worktreesReal.length + 1).split(path.sep)[0];
    return slug ? path.join(worktreesReal, slug) : null;
  };
  const linked = new Set<string>();
  for (const link of links) {
    let target: string;
    try { target = await fs.promises.readlink(link); }
    catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue; // removed mid-walk
      return null; // @silent-fallback-ok — unreadable link ⇒ unknown index ⇒ every checkout kept
    }
    const from = owner(link);
    const lexical = owner(path.resolve(path.dirname(link), target));
    if (lexical && lexical !== from) linked.add(lexical);
    try {
      const real = owner(await fs.promises.realpath(link));
      if (real && real !== from) linked.add(real);
    } catch { /* dangling link: the lexical target is what matters */ }
  }
  return { linked, skippedForeign };
}

/**
 * Untracked files under the agent state folder (spec
 * docs/specs/reaper-archive-untracked-state-files.md). Tools and sessions leave
 * logs, run reports and scratch notes there; until now each one kept its whole
 * checkout forever. Such a file is archived (copied and verified, like a gate
 * record) and then removed, so a non-forced `git worktree remove` can proceed.
 * It qualifies only when:
 *   - git reports it as untracked (`?? `), never a tracked edit, deletion or rename;
 *   - it is a regular file, with every folder on its way a real folder (no link);
 *   - no file tracked at HEAD shares its first folder under `.instar/` (so a new,
 *     uncommitted file beside tracked source such as `.instar/hooks/` stays work).
 */
export const STATE_FOLDER = '.instar';

/** Above this many bytes of untracked state files, the checkout is kept (bounded archive growth). */
export const UNTRACKED_STATE_ARCHIVE_MAX_BYTES = 256 * 1024 * 1024;

/**
 * The cumulative cap check for one checkout's archive folder. Bytes already
 * archived with identical content at the same place (an earlier attempt that was
 * kept and put back) are reused by archiveFile, so they do not count twice.
 * Returns the folder's current size, the bytes this attempt would add, and
 * whether the sum passes the cap; `prior: null` (unmeasurable) never passes.
 */
export function stateArchiveCapCheck(p: string, archiveRoot: string, statePaths: string[]): { prior: number | null; add: number; over: boolean } {
  const folder = path.join(archiveRoot, path.basename(p));
  const prior = fs.existsSync(folder) ? apparentBytes(folder) : 0;
  let add = 0;
  for (const relPath of statePaths) {
    const src = path.join(p, relPath);
    const size = fs.lstatSync(src).size;
    const dest = path.join(folder, relPath);
    let reused = false;
    try {
      const d = fs.lstatSync(dest);
      if (d.isFile() && d.size === size) reused = hashFile(dest).sha256 === hashFile(src).sha256;
    } catch { /* @silent-fallback-ok — no earlier copy: the bytes are new */ }
    if (!reused) add += size;
  }
  return { prior, add, over: prior === null || add > UNTRACKED_STATE_ARCHIVE_MAX_BYTES || (add > 0 && prior + add > UNTRACKED_STATE_ARCHIVE_MAX_BYTES) };
}

/**
 * A state file changed this recently may still have a writer (one the process
 * scans cannot see, such as a detached logger): it counts as work, so the
 * checkout is kept and looked at again on a later pass.
 */
export const UNTRACKED_STATE_QUIET_MS = 30 * 60 * 1000;

/** Credential-shaped names: a secret is never copied into the permanent archive, so it keeps the checkout. */
const SECRET_BASENAME_RE = /^(?:\.env(?:\..*)?|\.npmrc|\.netrc|\.pgpass|.*\.(?:key|pem|p8|p12|pfx|age|enc|keystore|jks|kdbx|ppk|secret)|.*-secret|auth(?:[._-].*)?|id_(?:rsa|ed25519|ecdsa|dsa)(?:[._-].*)?|.*(?:token|secret|credential|password|passwd|cookie|storage-?state|authkey).*)$/i;

/** True when a path under the state folder names key material or a credential-shaped file. */
export function isSecretShapedStatePath(segments: string[]): boolean {
  const stateRel = segments.slice(1).join('/');
  const lower = stateRel.toLowerCase();
  if (KEY_MATERIAL_FILES.some((k) => lower === k.toLowerCase())) return true;
  if (KEY_MATERIAL_PATHS.some((k) => lower.startsWith(k.toLowerCase()))) return true;
  if (KEY_MATERIAL_ROOT_NAME_PREFIXES.some((k) => segments.length === 2 && lower.startsWith(k.toLowerCase()))) return true;
  if (segments.slice(1, -1).some((seg) => /^(?:secrets?|machine|credentials?)$/i.test(seg))) return true;
  return SECRET_BASENAME_RE.test(segments[segments.length - 1]);
}

/** The first-level names under `.instar/` that hold a file tracked at HEAD; null when unreadable. */
function trackedStateTops(p: string, readGit: ReadGit): Set<string> | null {
  try {
    const out = readGit(['-C', p, 'ls-tree', '-z', '--name-only', 'HEAD', '--', `${STATE_FOLDER}/`], p);
    const tops = new Set<string>();
    for (const rel of out.split('\0').filter(Boolean)) {
      const segs = rel.split('/');
      if (segs[0] === STATE_FOLDER && segs[1]) tops.add(segs[1]);
    }
    return tops;
  } catch {
    return null; // @silent-fallback-ok — unknown tracked layout ⇒ no state file qualifies ⇒ work (KEEP)
  }
}

export function isUntrackedStateResidue(relPath: string, checkout: string, trackedTops: ReadonlySet<string> | null): boolean {
  if (!trackedTops || relPath.startsWith('"') || relPath.endsWith('/')) return false;
  const segments = relPath.split('/');
  if (segments[0] !== STATE_FOLDER || segments.length < 2) return false;
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return false;
  // Case-folded: on a case-insensitive disk `.instar/Hooks/x` is the tracked `hooks/` folder.
  const top = segments[1].toLowerCase();
  for (const t of trackedTops) if (t.toLowerCase() === top) return false;
  if (isSecretShapedStatePath(segments)) return false;
  if (!isPlainFileInCheckout(checkout, segments)) return false;
  try {
    // ctime too: a copy tool can set an old mtime, but not the change time.
    const st = fs.lstatSync(path.join(checkout, ...segments));
    if (Date.now() - Math.max(st.mtimeMs, st.ctimeMs) < UNTRACKED_STATE_QUIET_MS) return false;
  } catch {
    return false; // @silent-fallback-ok — unreadable ⇒ not proven quiet ⇒ work (KEEP)
  }
  return true;
}

/**
 * An untracked status line the archive step may copy and then remove: a gate
 * record or a state-folder residue file. Untracked only. A staged record is
 * someone's in-progress commit, and a locally edited tracked file cannot be put
 * back here (the source-tree guard refuses `git restore`, deliberately), so both
 * keep the checkout.
 */
function untrackedArchivable(line: string, p: string, tops: () => ReadonlySet<string> | null): boolean {
  if (!line.startsWith('?? ')) return false;
  const rel = line.slice(3);
  // The prefix test first: no tracked-folder read for a line outside the state folder.
  return isGateRecordPath(rel) || (rel.startsWith(`${STATE_FOLDER}/`) && isUntrackedStateResidue(rel, p, tops()));
}

/** Memoised tracked-tops reader for one checkout evaluation. */
function lazyTops(p: string, readGit: ReadGit): () => ReadonlySet<string> | null {
  let done = false;
  let tops: Set<string> | null = null;
  return () => {
    if (!done) { tops = trackedStateTops(p, readGit); done = true; }
    return tops;
  };
}

function statusLines(porcelain: string): string[] {
  return porcelain.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.length > 0);
}

/** `--untracked-files=all` so a wholly-untracked record folder lists each file, not the folder. */
const statusArgs = (p: string): string[] => ['-C', p, 'status', '--porcelain', '--untracked-files=all'];
const ignoredArgs = (p: string): string[] => ['-C', p, 'ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z'];

/** One file the archive step copies: its checkout-relative path, size and sha256. */
export interface ResidueManifestEntry { relPath: string; size: number; sha256: string }

/** What `preserveGateRecords` archived, for the final re-check before removal. */
export interface ResidueManifest {
  /** Files still in the checkout after the archive step (ignored gate records + archived residue), sorted. */
  entries: ResidueManifestEntry[];
  /** How many files were archived (gate records + residue). */
  archived: number;
  /** Untracked gate records and state files the archive step deleted (their folders may now collapse into one ignored entry). */
  removedUntracked: string[];
  /** Untracked state files the archive step deleted, with their verified archive copy, so a later failure can put them back. */
  removedState?: Array<{ relPath: string; archived: string; size: number; sha256: string; mode?: number }>;
}

interface ArchivableListing {
  /** Untracked gate records and state-folder files (deleted after archiving, so a non-forced remove succeeds). */
  untracked: string[];
  /** The subset of `untracked` that is state-folder residue (not gate records), for the size cap. */
  untrackedState: string[];
  /** Ignored gate records. */
  ignoredRecords: string[];
  /** Archived residue files (folder entries expanded one level). */
  residue: string[];
}

/**
 * Everything the checkout holds beyond its commits, sorted into what may be
 * archived. Throws on anything that is work (tracked change, untracked non-record,
 * ignored work), so the caller keeps the checkout BEFORE changing anything.
 */
function listArchivable(p: string, readGit: ReadGit, expandable: ReadonlySet<string> = new Set()): ArchivableListing {
  const untracked: string[] = [];
  const untrackedState: string[] = [];
  const tops = lazyTops(p, readGit);
  for (const line of statusLines(readGit(statusArgs(p), p))) {
    if (!untrackedArchivable(line, p, tops)) throw new Error(`not gate-records-only: ${line}`);
    untracked.push(line.slice(3));
    if (!isGateRecordPath(line.slice(3))) untrackedState.push(line.slice(3));
  }
  const ignoredRecords: string[] = [];
  const residue: string[] = [];
  const entries = readGit(ignoredArgs(p), p).split('\0').filter(Boolean);
  // git can report a folder AND the files inside it; each path is classified once.
  const seen = new Set<string>();
  for (let i = 0; i < entries.length; i++) {
    const relPath = entries[i];
    if (seen.has(relPath)) continue;
    seen.add(relPath);
    const kind = classifyIgnoredEntry(relPath, p, readGit);
    if (kind === 'work' && relPath.endsWith('/') && expandable.has(relPath.replace(/\/+$/, ''))) {
      // A folder that only collapsed into one entry because the archive step
      // deleted the untracked records beside its ignored files: list its files
      // by name and classify each, exactly as before the deletion.
      entries.push(...readGit(['-C', p, 'ls-files', '--others', '--ignored', '--exclude-standard', '-z', '--', relPath], p).split('\0').filter(Boolean));
      continue;
    }
    // Regenerable entries go with the checkout (git worktree remove deletes ignored
    // files); they are neither archived nor a reason to keep it.
    if (kind === 'regenerable') continue;
    if (kind === 'gate-record') { ignoredRecords.push(relPath); continue; }
    if (kind === 'archived-residue') {
      const rel = relPath.replace(/\/+$/, '');
      if (Object.prototype.hasOwnProperty.call(ARCHIVED_RESIDUE_DIRS, rel)) {
        const children = expandResidueDir(p, rel);
        if (!children) throw new Error(`not gate-records-only: ${relPath}`);
        residue.push(...children);
      } else {
        residue.push(rel);
      }
      continue;
    }
    throw new Error(`not gate-records-only: ${relPath}`);
  }
  return { untracked, untrackedState, ignoredRecords: [...new Set(ignoredRecords)], residue: [...new Set(residue)] };
}

const COPY_CHUNK_BYTES = 1024 * 1024;

/** sha256 + size of a file, read in bounded memory. */
function hashFile(file: string): { size: number; sha256: string } {
  const h = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(COPY_CHUNK_BYTES);
  const fd = fs.openSync(file, 'r');
  let size = 0;
  try {
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n === 0) break;
      h.update(buf.subarray(0, n));
      size += n;
    }
  } finally { fs.closeSync(fd); }
  return { size, sha256: h.digest('hex') };
}

/**
 * Copy one file into the archive in bounded memory: stream to a temporary name
 * in the destination folder while hashing the bytes read, fsync, re-hash the
 * copy, then link into place without overwriting. A failed or mismatched copy
 * is unlinked, so no partial file is ever left looking archived. The source is
 * opened without following a link; the copy is owner-only (0600) and new
 * archive folders are owner-only (0700), so a private file never becomes
 * readable by others in the archive. Identical bytes already archived are kept
 * as they are; different bytes get a hash suffix, then a counter, and an
 * existing archived file is never replaced. With `exact`, the copy must land at
 * `dest` itself (put-back): any file already there refuses. Returns the
 * source's hash and size (taken from the same read that wrote the copy).
 */
function archiveFile(src: string, dest: string, opts: { exact?: boolean } = {}): { size: number; sha256: string; target: string } {
  fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
  const tmp = path.join(path.dirname(dest), `.${path.basename(dest)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  const h = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(COPY_CHUNK_BYTES);
  let size = 0;
  try {
    const inFd = fs.openSync(src, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      if (!fs.fstatSync(inFd).isFile()) throw new Error(`not a plain file: ${src}`);
      const outFd = fs.openSync(tmp, 'wx', 0o600);
      try {
        for (;;) {
          const n = fs.readSync(inFd, buf, 0, buf.length, null);
          if (n === 0) break;
          h.update(buf.subarray(0, n));
          let off = 0;
          while (off < n) off += fs.writeSync(outFd, buf, off, n - off);
          size += n;
        }
        fs.fsyncSync(outFd);
      } finally { fs.closeSync(outFd); }
    } finally { fs.closeSync(inFd); }
    const sha256 = h.digest('hex');
    const copy = hashFile(tmp);
    if (copy.sha256 !== sha256 || copy.size !== size) throw new Error(`archive verification failed: ${src}`);
    const candidates = opts.exact
      ? [dest]
      : [dest, `${dest}.${sha256.slice(0, 8)}`, ...Array.from({ length: 50 }, (_, i) => `${dest}.${sha256.slice(0, 8)}.${i + 1}`)];
    let target: string | null = null;
    for (const c of candidates) {
      try {
        try {
          fs.linkSync(tmp, c); // fails with EEXIST instead of replacing an archived file
        } catch (le) {
          const code = (le as NodeJS.ErrnoException).code;
          if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'EOPNOTSUPP') throw le;
          // A volume without hard links: an exclusive copy, verified, never replacing.
          fs.copyFileSync(tmp, c, fs.constants.COPYFILE_EXCL);
          fs.chmodSync(c, 0o600);
          const placed = hashFile(c);
          if (placed.sha256 !== sha256 || placed.size !== size) throw new Error(`archive verification failed after copy: ${src}`);
        }
        target = c;
        break;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        if (!opts.exact) {
          const st = fs.lstatSync(c);
          if (st.isFile() && hashFile(c).sha256 === sha256) {
            if ((st.mode & 0o077) !== 0) fs.chmodSync(c, 0o600); // an older copy made before owner-only archiving
            target = c;
            break;
          } // identical bytes already archived
        }
      }
    }
    if (!target) throw new Error(`no free archive name for ${dest}`);
    SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'src/monitoring/agentWorktreeGit.ts:archiveFile' });
    return { size, sha256, target };
  } catch (err) {
    try { if (fs.existsSync(tmp)) SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'src/monitoring/agentWorktreeGit.ts:archiveFile' }); }
    catch { /* @silent-fallback-ok — a stray temp name never reads as archived (it is dot-prefixed + .tmp); the throw below keeps the checkout */ }
    throw err;
  }
}

/** True when `child` is `parent` or inside it (both resolved through realpath where possible). */
function isWithin(child: string, parent: string): boolean {
  const real = (x: string) => { try { return fs.realpathSync(x); } catch { return path.resolve(x); } }; // @silent-fallback-ok — unresolvable ⇒ compare the resolved literal
  const c = real(child);
  const pr = real(parent);
  return c === pr || c.startsWith(pr + path.sep);
}

/** Free bytes on the volume that holds `dir` (or its nearest existing parent); null when unreadable. */
function freeBytesAt(dir: string): number | null {
  let d = path.resolve(dir);
  for (;;) {
    try {
      const st = fs.statfsSync(d);
      return Number(st.bavail) * Number(st.bsize);
    } catch {
      const up = path.dirname(d);
      if (up === d) return null; // @silent-fallback-ok — unknown free space ⇒ caller keeps the checkout
      d = up;
    }
  }
}

/**
 * Copy a checkout's gate records and archived residue out to
 * `<archiveRoot>/<worktree>/<relative path>`, verify each copy, and delete the
 * untracked gate records, which would otherwise make a non-forced
 * `git worktree remove` refuse. Throws (the reaper then keeps the checkout) on
 * anything that is work, BEFORE changing the checkout. Order (spec
 * reaper-generated-files-regenerable §4): gate records are archived and the
 * untracked ones unlinked BEFORE the residue is archived, so nothing this step
 * does can land in residue after its copy. Returns the manifest the final
 * re-check compares against.
 */
export function preserveGateRecords(p: string, archiveRoot: string, readGit: ReadGit): ResidueManifest {
  const { untracked, untrackedState, ignoredRecords, residue } = listArchivable(p, readGit);
  const records = [...untracked, ...ignoredRecords];
  const all = [...records, ...residue];
  const stateSet = new Set(untrackedState);
  let totalBytes = 0;
  let stateBytes = 0;
  for (const relPath of all) {
    const st = fs.lstatSync(path.join(p, relPath));
    if (!st.isFile()) throw new Error(`not a regular file: ${relPath}`);
    totalBytes += st.size;
    if (stateSet.has(relPath)) stateBytes += st.size;
  }
  // Bounded archive growth: a checkout holding more untracked state than this is kept.
  if (stateBytes > UNTRACKED_STATE_ARCHIVE_MAX_BYTES) {
    throw new Error(`untracked state files exceed the archive cap (${stateBytes} > ${UNTRACKED_STATE_ARCHIVE_MAX_BYTES} bytes)`);
  }
  // Cumulative: a checkout kept after an earlier archive (and archived again) must not
  // grow its never-pruned archive folder past the cap across attempts.
  // Identical copies an earlier kept attempt left are reused, so they do not count twice.
  if (stateBytes > 0) {
    const cap = stateArchiveCapCheck(p, archiveRoot, untrackedState);
    if (cap.over) {
      throw new Error(`archive folder for this checkout would exceed the cap (${cap.prior ?? 'unknown'} + ${cap.add} > ${UNTRACKED_STATE_ARCHIVE_MAX_BYTES} bytes)`);
    }
  }
  // A locked checkout will refuse removal, so leave its records where they are.
  if (fs.existsSync(path.join(readGit(['-C', p, 'rev-parse', '--absolute-git-dir'], p).trim(), 'locked'))) {
    throw new Error('checkout is locked');
  }
  // The executors' audit trail must not be written into the checkout being removed.
  const auditDir = process.env.INSTAR_AUDIT_LOG_DIR;
  if (process.env.INSTAR_AUDIT_LOG_DISABLED !== '1') {
    if (auditDir && isWithin(auditDir, p)) throw new Error('INSTAR_AUDIT_LOG_DIR points inside the checkout');
    if (!auditDir && isWithin(process.cwd(), p)) throw new Error('this process works inside the checkout (its audit trail would land there)');
  }
  // The copy must physically fit on the archive's volume.
  if (all.length > 0) {
    const free = freeBytesAt(archiveRoot);
    if (free === null || free <= totalBytes) throw new Error(`archive volume has too little free space (${free ?? 'unknown'} <= ${totalBytes} bytes)`);
  }
  const worktreeArchive = path.join(archiveRoot, path.basename(p));
  // A journal kept from an earlier put-back that could not finish still names files
  // to put back: a new pass must not write over it (second-pass review, 2026-12-08).
  if (untrackedState.length > 0 && fs.existsSync(path.join(worktreeArchive, PUTBACK_JOURNAL))) {
    throw new Error('an earlier put-back journal for this checkout is still kept');
  }
  const ensureIgnoreFile = (): void => {
    // Machine-local, like the ignored traces it holds: state sync must not pick it up.
    fs.mkdirSync(archiveRoot, { recursive: true });
    const ignoreFile = path.join(archiveRoot, '.gitignore');
    if (!fs.existsSync(ignoreFile)) fs.writeFileSync(ignoreFile, '*\n');
  };
  if (all.length > 0) ensureIgnoreFile();
  // 1) Gate records: archived (on disk, verified) before the untracked originals are deleted.
  // Keep each record's hash from the same read that wrote its archive copy: a record
  // rewritten after the copy must fail the final re-check (second-pass review, 2026-11-18).
  const recordHashes = new Map<string, { size: number; sha256: string; target: string }>();
  for (const relPath of records) recordHashes.set(relPath, archiveFile(path.join(p, relPath), path.join(worktreeArchive, relPath)));
  // Each untracked file is re-hashed immediately before its own unlink: a log
  // appended to after its copy must never lose the appended bytes (second-pass
  // review, 2026-12-08). On any failure, state files already removed are put back.
  const removedState: NonNullable<ResidueManifest['removedState']> = [];
  // The whole planned list goes to the durable put-back journal before the first unlink.
  const planned: NonNullable<ResidueManifest['removedState']> = untracked.filter((r) => stateSet.has(r)).map((relPath) => {
    const c = recordHashes.get(relPath)!;
    return { relPath, archived: c.target, size: c.size, sha256: c.sha256, mode: fs.lstatSync(path.join(p, relPath)).mode & 0o777 };
  });
  if (planned.length > 0) writePutBackJournal(worktreeArchive, { checkout: p, ino: fs.lstatSync(p).ino, at: Date.now(), removedState: planned });
  const putBack = (err: unknown): never => {
    const failed = restoreRemovedState(p, { entries: [], archived: 0, removedUntracked: [], removedState });
    if (failed.length === 0) clearPutBackJournal(archiveRoot, p);
    else if (err instanceof Error) err.message += ` (put-back failed, archive copies kept: ${failed.join(', ')})`;
    throw err;
  };
  const plannedMode = new Map(planned.map((f) => [f.relPath, f.mode]));
  try {
    for (const relPath of untracked) {
      const copied = recordHashes.get(relPath);
      const mode = plannedMode.get(relPath) ?? (fs.lstatSync(path.join(p, relPath)).mode & 0o777);
      // No link may have appeared on the path since listing (a swapped folder would
      // send the unlink outside the checkout).
      if (!isPlainFileInCheckout(p, relPath.split('/'))) throw new Error(`path changed since listing: ${relPath}`);
      const now = hashFile(path.join(p, relPath));
      if (!copied || now.sha256 !== copied.sha256 || now.size !== copied.size) {
        throw new Error(`residue changed since archive: ${relPath}`);
      }
      // The archive copy on disk must still hold these bytes (nothing replaced it since).
      const kept = hashFile(copied.target);
      if (kept.sha256 !== copied.sha256 || kept.size !== copied.size) throw new Error(`archive copy changed: ${relPath}`);
      SafeFsExecutor.safeUnlinkSync(path.join(p, relPath), { operation: 'src/monitoring/agentWorktreeGit.ts:preserveGateRecords' });
      if (stateSet.has(relPath)) removedState.push({ relPath, archived: copied.target, size: copied.size, sha256: copied.sha256, mode });
    }
  } catch (err) { putBack(err); }
  // 2) Residue: archived last; the final re-check compares against these hashes.
  const entries: ResidueManifestEntry[] = [];
  for (const relPath of ignoredRecords) {
    const h = recordHashes.get(relPath) ?? hashFile(path.join(p, relPath));
    entries.push({ relPath, size: h.size, sha256: h.sha256 });
  }
  try {
    for (const relPath of residue) {
      const h = archiveFile(path.join(p, relPath), path.join(worktreeArchive, relPath));
      entries.push({ relPath, size: h.size, sha256: h.sha256 });
    }
  } catch (err) { putBack(err); }
  entries.sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));
  // Ignored records and residue are archived above; `git worktree remove` takes them with the checkout.
  return { entries, archived: all.length, removedUntracked: untracked, removedState };
}

/** The put-back journal's name inside a checkout's archive folder. */
export const PUTBACK_JOURNAL = '.reaper-pending-putback.json';

interface PutBackJournal { checkout: string; ino: number; at: number; removedState: NonNullable<ResidueManifest['removedState']> }

/**
 * Written (and fsynced) into the checkout's archive folder BEFORE the first state
 * file is unlinked, so a process killed at any point after that can be put right:
 * the next reclaim run reads it and puts the files back if the checkout still
 * sits at its path. Cleared once the checkout is removed or its files are back.
 */
function writePutBackJournal(worktreeArchive: string, journal: PutBackJournal): void {
  fs.mkdirSync(worktreeArchive, { recursive: true, mode: 0o700 });
  const file = path.join(worktreeArchive, PUTBACK_JOURNAL);
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const fd = fs.openSync(tmp, 'wx', 0o600); // never through a planted link
  try { fs.writeSync(fd, JSON.stringify(journal)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
  // The rename itself must survive a power loss too.
  const dfd = fs.openSync(worktreeArchive, 'r');
  try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); }
}

/**
 * A journal is acted on only when every field matches what this code itself
 * would have written: its folder names its checkout; the checkout sits directly
 * under the worktrees folder (never in trash) and is the same folder (inode) the
 * journal was written for; every path is a state path; every archive copy is a
 * plain file inside this checkout's own archive folder; modes carry no special
 * bits; sizes are within the cap. Anything else is reported and never acted on.
 */
function validatePutBackJournal(j: unknown, name: string, archiveRoot: string, worktreesDir: string): string | null {
  if (!j || typeof j !== 'object') return 'not an object';
  const o = j as Partial<PutBackJournal>;
  if (typeof o.checkout !== 'string' || !path.isAbsolute(o.checkout)) return 'checkout not an absolute path';
  if (path.basename(o.checkout) !== name) return 'folder does not name its checkout';
  // A gone path resolves through its parent, so a checkout already renamed away still compares truly.
  const real = (x: string): string => {
    try { return fs.realpathSync(x); } catch { /* @silent-fallback-ok — resolved through the parent below */ }
    try { return path.join(fs.realpathSync(path.dirname(x)), path.basename(x)); } catch { return path.resolve(x); } // @silent-fallback-ok — compared literally (stricter)
  };
  if (path.dirname(real(o.checkout)) !== real(worktreesDir)) return 'checkout not directly under the worktrees folder';
  if (typeof o.ino !== 'number') return 'no folder identity';
  if (!Array.isArray(o.removedState)) return 'no file list';
  const own = real(path.join(archiveRoot, name)) + path.sep;
  for (const f of o.removedState) {
    if (!f || typeof f.relPath !== 'string' || typeof f.archived !== 'string' || typeof f.sha256 !== 'string' || typeof f.size !== 'number') return 'malformed entry';
    const segs = f.relPath.split('/');
    if (segs[0] !== STATE_FOLDER || segs.length < 2 || segs.some((s) => s === '' || s === '.' || s === '..')) return `not a state path: ${f.relPath}`;
    if (isSecretShapedStatePath(segs)) return `credential-shaped path: ${f.relPath}`;
    if (!real(f.archived).startsWith(own)) return `archive copy outside this checkout's archive folder: ${f.relPath}`;
    try { if (!fs.lstatSync(f.archived).isFile()) return `archive copy not a plain file: ${f.relPath}`; }
    catch { return `archive copy missing: ${f.relPath}`; } // @silent-fallback-ok — reported, never acted on
    if (f.size < 0 || f.size > UNTRACKED_STATE_ARCHIVE_MAX_BYTES) return `size out of range: ${f.relPath}`;
    if (f.mode !== undefined && (typeof f.mode !== 'number' || (f.mode & ~0o777) !== 0)) return `mode carries special bits: ${f.relPath}`;
  }
  return null;
}

/** Remove a checkout's put-back journal (its files are back, or the checkout is gone). */
export function clearPutBackJournal(archiveRoot: string, checkout: string): void {
  const file = path.join(archiveRoot, path.basename(checkout), PUTBACK_JOURNAL);
  try { if (fs.existsSync(file)) SafeFsExecutor.safeUnlinkSync(file, { operation: 'src/monitoring/agentWorktreeGit.ts:clearPutBackJournal' }); }
  catch { /* @silent-fallback-ok — a stale journal only makes the next run re-check files that already exist (put-back skips them) */ }
}

/**
 * Finish every put-back a killed run left behind. For each journal under the
 * archive root: if its checkout still sits at its path, copy the files back from
 * their verified archive copies (existing files are left alone); then clear the
 * journal. Returns what was done, for the caller's durable record.
 */
export function recoverPutBackJournals(archiveRoot: string, worktreesDir: string): Array<{ checkout: string; restored: boolean; failed: string[] }> {
  const done: Array<{ checkout: string; restored: boolean; failed: string[] }> = [];
  let names: string[] = [];
  try { names = fs.readdirSync(archiveRoot); } catch { return done; } // @silent-fallback-ok — no archive yet
  for (const name of names) {
    const file = path.join(archiveRoot, name, PUTBACK_JOURNAL);
    if (!fs.existsSync(file)) continue;
    let raw: unknown;
    try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch { done.push({ checkout: name, restored: false, failed: ['(unreadable journal kept, not acted on)'] }); continue; } // @silent-fallback-ok — reported to the caller
    const invalid = validatePutBackJournal(raw, name, archiveRoot, worktreesDir);
    if (invalid) { done.push({ checkout: name, restored: false, failed: [`(journal refused, kept: ${invalid})`] }); continue; }
    const j = raw as PutBackJournal;
    let st: fs.Stats | null = null;
    try { st = fs.lstatSync(j.checkout); } catch { st = null; } // @silent-fallback-ok — gone ⇒ nothing to put back
    if (!st) { clearPutBackJournal(archiveRoot, j.checkout); done.push({ checkout: j.checkout, restored: false, failed: [] }); continue; }
    // A different folder now at that path (removed by hand, re-created) never receives old files.
    if (!st.isDirectory() || st.ino !== j.ino) {
      // Retired, not left in place: a kept journal would block the new folder on every
      // pass. The retired file and the archive copies stay (second-pass review, round 3).
      try { fs.renameSync(file, path.join(archiveRoot, name, `.reaper-retired-putback.${Date.now()}.json`)); }
      catch { /* @silent-fallback-ok — reported below; the journal stays and the checkout is kept */ }
      done.push({ checkout: j.checkout, restored: false, failed: ['(journal retired: a different folder now sits at the checkout path; archive copies kept)'] });
      continue;
    }
    const failed = restoreRemovedState(j.checkout, { entries: [], archived: 0, removedUntracked: [], removedState: j.removedState });
    if (failed.length === 0) clearPutBackJournal(archiveRoot, j.checkout);
    done.push({ checkout: j.checkout, restored: true, failed });
  }
  return done;
}

/**
 * Put back the untracked state files the archive step removed, from their
 * verified archive copies, when a later step keeps the checkout. A file that
 * reappeared meanwhile is left as it is. Best effort: each copy is verified, and
 * the archive copy stays in place either way.
 */
export function restoreRemovedState(p: string, manifest: ResidueManifest): string[] {
  const failed: string[] = [];
  for (const f of manifest.removedState ?? []) {
    const dest = path.join(p, f.relPath);
    try {
      try { fs.lstatSync(dest); continue; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
      // Never write through a link: every existing folder above the file must be a plain folder.
      const segs = f.relPath.split('/');
      for (let i = 1; i < segs.length; i++) {
        const dir = path.join(p, ...segs.slice(0, i));
        let ds: fs.Stats | null = null;
        try { ds = fs.lstatSync(dir); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
        if (ds && !ds.isDirectory()) throw new Error('link on the put-back path');
      }
      const back = archiveFile(f.archived, dest, { exact: true });
      if (back.sha256 !== f.sha256 || back.size !== f.size) throw new Error('restored copy differs');
      if (f.mode !== undefined) fs.chmodSync(back.target, f.mode & 0o777);
    } catch {
      failed.push(f.relPath); // @silent-fallback-ok — the verified archive copy remains; the caller reports the list
    }
  }
  return failed;
}

/**
 * The final re-check's file half (spec §4): re-list the checkout's full residue
 * with the same enumeration and classification, re-hash every file, and throw
 * when anything differs from what was archived: a file added, removed, renamed,
 * replaced or changed type, or any size or hash change. Untracked gate records
 * were deleted by the archive step, so any untracked entry now is new.
 */
export function recheckResidueManifest(p: string, archived: ResidueManifest, readGit: ReadGit): void {
  // Folders above the archived files may now be reported whole (see listArchivable).
  const expandable = new Set<string>();
  for (const rel of [...archived.entries.map((e) => e.relPath), ...archived.removedUntracked]) {
    const segs = rel.split('/');
    for (let i = 1; i < segs.length; i++) expandable.add(segs.slice(0, i).join('/'));
  }
  const now = listArchivable(p, readGit, expandable);
  if (now.untracked.length > 0) throw new Error(`residue changed since archive: new untracked ${now.untracked[0]}`);
  const rels = [...now.ignoredRecords, ...now.residue].sort();
  const want = archived.entries.map((e) => e.relPath);
  if (rels.length !== want.length || rels.some((r, i) => r !== want[i])) {
    throw new Error('residue changed since archive: the file list differs');
  }
  for (const e of archived.entries) {
    const file = path.join(p, e.relPath);
    if (!fs.lstatSync(file).isFile()) throw new Error(`residue changed since archive: ${e.relPath} is no longer a regular file`);
    const h = hashFile(file);
    if (h.size !== e.size || h.sha256 !== e.sha256) throw new Error(`residue changed since archive: ${e.relPath}`);
  }
}

/** Sum of apparent file sizes under `root`, never following links; null when unreadable or past `maxEntries`. */
export function apparentBytes(root: string, maxEntries = 500_000): number | null {
  let total = 0;
  let seen = 0;
  let top: fs.Stats;
  try { top = fs.lstatSync(root); }
  catch (err) { return (err as NodeJS.ErrnoException).code === 'ENOENT' ? 0 : null; } // @silent-fallback-ok — absent ⇒ 0 bytes; unreadable ⇒ unknown
  if (!top.isDirectory()) return top.size;
  const stack = [root];
  try {
    while (stack.length) {
      const dir = stack.pop()!;
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (++seen > maxEntries) return null;
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) { stack.push(full); continue; }
        total += fs.lstatSync(full).size;
      }
    }
    return total;
  } catch {
    return null; // @silent-fallback-ok — an unmeasurable size reads as unknown, never zero
  }
}

/**
 * Dry-run projection for one eligible checkout (spec §5): the residue bytes the
 * archive step would copy (gate records + archived residue) and the apparent
 * bytes removal would reclaim. null when it cannot be measured.
 */
export function projectReclaim(p: string, readGit: ReadGit): { residueBytes: number; apparentBytes: number } | null {
  try {
    const { untracked, ignoredRecords, residue } = listArchivable(p, readGit);
    let residueBytes = 0;
    for (const rel of [...untracked, ...ignoredRecords, ...residue]) residueBytes += fs.lstatSync(path.join(p, rel)).size;
    const apparent = apparentBytes(p);
    return apparent === null ? null : { residueBytes, apparentBytes: apparent };
  } catch {
    return null; // @silent-fallback-ok — unknown projection, reported as null
  }
}

/** What the checkout's root `node_modules` is, for the report's counts. */
export function nodeModulesKind(p: string): 'real' | 'symlink' | 'none' | 'unknown' {
  try {
    const st = fs.lstatSync(path.join(p, 'node_modules'));
    return st.isSymbolicLink() ? 'symlink' : st.isDirectory() ? 'real' : 'unknown';
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'ENOENT' ? 'none' : 'unknown';
  }
}

/**
 * True when any command line names the checkout. The path counts when a
 * delimiter precedes it: start, whitespace, a quote, `=`, `/` (file:// URLs) or
 * `:` (PATH-style lists); also the `.worktrees/<slug>` token with any prefix
 * (relative, `~`, another spelling of the home). More matches only keep more.
 */
function commandsName(commands: string[], p: string, real: string): boolean {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = (x: string) => new RegExp(`(^|[\\s'"=/:])${esc(x)}(/|[\\s'":]|$)`);
  const rel = new RegExp(`(^|[\\s'"=/:~.])\\.worktrees/${esc(path.basename(real))}(/|[\\s'":]|$)`);
  const patterns = [names(real), names(p), rel];
  return commands.some((c) => patterns.some((re) => re.test(c)));
}

const defaultReadGit: ReadGit = (args, cwd) =>
  SafeGitExecutor.readSync(args, {
    cwd,
    encoding: 'utf-8',
    timeout: 30_000,
    operation: 'src/monitoring/agentWorktreeGit.ts',
    // The agent home IS a checkout of the instar source tree, so every read the
    // reaper makes (worktree list, status, cherry, rev-parse) trips the
    // SourceTreeGuard without these. readSync still rejects any destructive shape,
    // so the flags only widen the SOURCE-TREE bypass for genuine reads.
    sourceTreeReadOk: true,
    sourceTreeWorktreeManagerOk: true,
  });

/**
 * Resolve the canonical default branch ref that exists locally, preferring the
 * upstream remote. Returns null when none resolve (→ callers treat merged as
 * unknown and KEEP).
 */
export function resolveBaseRef(readGit: ReadGit, repo: string): string | null {
  for (const ref of ['JKHeadley/main', 'upstream/main', 'origin/main', 'main']) {
    try {
      readGit(['-C', repo, 'rev-parse', '--verify', '--quiet', `refs/remotes/${ref}`], repo);
      return ref;
    } catch { /* try next */ }
    try {
      readGit(['-C', repo, 'rev-parse', '--verify', '--quiet', `refs/heads/${ref}`], repo);
      return ref;
    } catch { /* try next */ }
  }
  return null;
}

/**
 * True when EVERY commit unique to `branchSha` already has an equivalent patch
 * in `baseRef` — i.e. the branch's content is in the default branch. Uses
 * `git cherry` (patch-id equivalence), which catches fast-forward, merge-commit,
 * rebased, and single-commit-squash merges. A multi-commit squash-merge is NOT
 * detected (its commits' individual patch-ids differ from the squashed commit) →
 * reported NOT merged → KEPT. Conservative by design: it never false-positives
 * "merged", so the reaper never deletes unmerged work.
 */
export function isBranchMerged(readGit: ReadGit, repo: string, baseRef: string, branchSha: string): boolean {
  let out: string;
  try {
    out = readGit(['-C', repo, 'cherry', baseRef, branchSha], repo);
  } catch {
    return false; // cannot determine → treat as unmerged (KEEP)
  }
  const lines = out.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return true; // no commits ahead of base ⇒ merged
  return lines.every((l) => l.startsWith('-'));
}

/** Run `gh` and return stdout, or null on ANY failure (gh missing, not authed,
 *  not a GitHub repo, timeout). Null is the conservative signal → caller keeps. */
export type RunGh = (args: string[], cwd: string) => string | null;

const defaultRunGh: RunGh = (args, cwd) => {
  try {
    // Funnel through withSyncOp so the in-flight marker sees this blocking spawn
    // (event-loop-resilience spec): the reaper runs in-process on a timer, and a
    // bounded gh call must not read as a "stuck" event loop to the watchdogs.
    return withSyncOp(() => execFileSync('gh', args, { cwd, encoding: 'utf-8', timeout: 30_000, maxBuffer: 16 * 1024 * 1024 }));
  } catch {
    return null; // @silent-fallback-ok — gh unavailable ⇒ no PR signal ⇒ KEEP (conservative)
  }
};

/**
 * Fetch a map of `headRefName → headRefOid` for MERGED PRs, to detect
 * MULTI-COMMIT squash-merges that `git cherry` (patch-id) cannot — the
 * disk-accumulation root cause: a multi-commit branch squash-merged into one
 * commit on main has different commit SHAs/patch-ids, so cherry reports it
 * UNMERGED and the worktree is kept forever. A merged PR is the authoritative
 * "the content is in main" signal; pairing it with an EXACT head-OID match (in
 * the caller) ensures a branch with commits ADDED AFTER the merge is still kept.
 *
 * ONE `gh` call per sweep (bounded `--limit`); fail-safe to an EMPTY map on any
 * error so the reaper degrades to exactly today's cherry-only behavior (KEEP).
 */
export function fetchMergedPrHeadOids(repo: string, opts?: { runGh?: RunGh; limit?: number }): Map<string, string> {
  const runGh = opts?.runGh ?? defaultRunGh;
  const limit = opts?.limit ?? 500;
  const map = new Map<string, string>();
  const out = runGh(['pr', 'list', '--state', 'merged', '--json', 'headRefName,headRefOid', '--limit', String(limit)], repo);
  if (!out) return map; // conservative: no signal
  let arr: unknown;
  try { arr = JSON.parse(out); } catch { return map; }
  if (!Array.isArray(arr)) return map;
  for (const row of arr) {
    if (!row || typeof row !== 'object') continue;
    const name = (row as { headRefName?: unknown }).headRefName;
    const oid = (row as { headRefOid?: unknown }).headRefOid;
    if (typeof name === 'string' && typeof oid === 'string' && name && oid) {
      // Latest merged PR for a (reused) branch name wins — gh returns newest first.
      if (!map.has(name)) map.set(name, oid);
    }
  }
  return map;
}

/** A PR closed on GitHub: its number, head commit and merge time (null = closed without merge). */
export interface ClosedPr { number: number; headRefOid: string; mergedAt: string | null }

/**
 * Closed PRs by head branch name (spec reaper-removal-out-of-process §5): one
 * `gh pr list --state closed` call with `number`, `headRefOid` and `mergedAt`.
 * Fail-safe to an empty map (no signal ⇒ unmerged ⇒ KEEP).
 */
export function fetchClosedPrHeads(repo: string, opts?: { runGh?: RunGh; limit?: number }): Map<string, ClosedPr[]> {
  const runGh = opts?.runGh ?? defaultRunGh;
  const limit = opts?.limit ?? 500;
  const map = new Map<string, ClosedPr[]>();
  const out = runGh(['pr', 'list', '--state', 'closed', '--json', 'number,headRefName,headRefOid,mergedAt', '--limit', String(limit)], repo);
  if (!out) return map;
  let arr: unknown;
  try { arr = JSON.parse(out); } catch { return map; } // @silent-fallback-ok — unreadable ⇒ no signal ⇒ KEEP
  if (!Array.isArray(arr)) return map;
  for (const row of arr) {
    if (!row || typeof row !== 'object') continue;
    const r = row as { number?: unknown; headRefName?: unknown; headRefOid?: unknown; mergedAt?: unknown };
    if (typeof r.number !== 'number' || !Number.isInteger(r.number) || r.number <= 0) continue;
    if (typeof r.headRefName !== 'string' || !r.headRefName || typeof r.headRefOid !== 'string' || !r.headRefOid) continue;
    const mergedAt = typeof r.mergedAt === 'string' && r.mergedAt ? r.mergedAt : null;
    const list = map.get(r.headRefName) ?? [];
    list.push({ number: r.number, headRefOid: r.headRefOid, mergedAt });
    map.set(r.headRefName, list);
  }
  return map;
}

/** The SHA `refs/pull/<n>/head` has on the remote, or null when it cannot be read. */
export type LsRemotePrHead = (prNumber: number) => string | null;

export function lsRemotePrHead(readGit: ReadGit, repo: string, prNumber: number): string | null {
  if (!Number.isInteger(prNumber) || prNumber <= 0) return null;
  try {
    const out = readGit(['-C', repo, 'ls-remote', 'origin', `refs/pull/${prNumber}/head`], repo);
    const first = out.split('\n').map((l) => l.trim()).find(Boolean);
    const sha = first?.split(/\s+/)[0] ?? '';
    return /^[0-9a-f]{40,64}$/.test(sha) ? sha : null;
  } catch {
    return null; // @silent-fallback-ok — no proof the commits survive ⇒ unmerged ⇒ KEEP
  }
}

/**
 * A closed-unmerged PR's branch counts as merged only when its `headRefOid`
 * exactly equals the worktree's head AND `git ls-remote origin refs/pull/<n>/head`
 * returns that same SHA: the commits then survive on GitHub's PR ref
 * (spec reaper-removal-out-of-process §5). A head mismatch, a missing ref, or no
 * PR ⇒ unmerged (KEEP).
 */
export function closedUnmergedPrPreserves(headSha: string, prs: readonly ClosedPr[] | undefined, lsRemote: LsRemotePrHead): boolean {
  if (!headSha || !prs) return false;
  for (const pr of prs) {
    if (pr.mergedAt !== null) continue;
    if (pr.headRefOid !== headSha) continue;
    if (lsRemote(pr.number) === headSha) return true;
  }
  return false;
}

/**
 * The extra operations the out-of-process reclaim child needs beyond the
 * reaper's classifier deps (spec reaper-removal-out-of-process §1-2).
 */
export interface AgentWorktreeReclaimOps {
  /** PR 3480's archive + final re-check (fresh process scans). Throws ⇒ keep. Returns the archived manifest's sha256. */
  prepareRemoval: (path: string) => string;
  /** After prepareRemoval, when the checkout is kept after all: put its removed state files back from the archive. */
  restorePrepared?: (path: string) => void;
  /** After prepareRemoval: the state files it removed, written into the durable `archived` row so a killed run can be put right. */
  preparedRemovedState?: (path: string) => NonNullable<ResidueManifest['removedState']>;
  /** After prepareRemoval and the fresh merged + lock checks, immediately before the rename: the same final re-check again. Throws ⇒ keep. */
  recheckPrepared?: (path: string) => void;
  /** After the rename into trash: the put-back journal for this checkout is done. */
  clearPrepared?: (path: string) => void;
  /** Finish every put-back a killed run left behind (journals in the archive). */
  recoverPutBacks?: () => Array<{ checkout: string; restored: boolean; failed: string[] }>;
  /** The merged check with a fresh remote read, for the final re-check. */
  isMergedFresh: (info: WorktreeInfo) => boolean;
  /** True unless `git rev-parse --git-common-dir` resolves to `<projectDir>/.git`. Unknown ⇒ true (KEEP). */
  isOtherRepo: (path: string) => boolean;
  /** git's own lock for this worktree, from `git worktree list --porcelain`. */
  worktreeLockState: (path: string) => 'locked' | 'unlocked' | 'unknown';
  /** `git -C <projectDir> worktree prune` through SafeGitExecutor. */
  pruneWorktrees: () => void;
}

/**
 * Build the production git/fs-backed deps for the AgentWorktreeReaper.
 * `worktreesDir` bounds which `git worktree list` entries are considered (the
 * agent's `.worktrees/`); the main checkout and any out-of-tree worktrees are
 * excluded.
 */
export function makeAgentWorktreeReaperDeps(opts: {
  instarRepo: string;
  worktreesDir: string;
  readGit?: ReadGit;
  /** Override the process-cwd scanner (testing). Returns the set of worktree
   *  ROOT paths that currently have a live process cwd inside them. */
  cwdRoots?: () => Set<string> | null;
  /** Override the inbound-link index builder (testing). null = scan failed. */
  inboundLinks?: () => Promise<Set<string> | null>;
  /** Override the running-process command-line scan (testing). null = scan failed. */
  commandLines?: () => string[] | null;
  /** When true (default), `isMerged` falls back to GitHub merged-PR state to
   *  detect multi-commit squash-merges that `git cherry` cannot. Fail-safe:
   *  any gh error degrades to cherry-only (KEEP). Set false to disable the
   *  network call entirely (the legacy cherry-only behavior). */
  githubMergeCheck?: boolean;
  /** Override the merged-PR map source (testing). Returns headRefName→headRefOid. */
  mergedPrMap?: () => Map<string, string>;
  /** Override the closed-PR source (testing). Returns headRefName→closed PRs. */
  closedPrMap?: () => Map<string, ClosedPr[]>;
  /** Override the remote PR-ref read (testing). */
  lsRemotePrHead?: LsRemotePrHead;
  /** Where gate records go before a checkout is removed. Default: `<agent home>/.instar/instar-dev-decisions-archive`. */
  gateRecordArchiveDir?: string;
  now?: () => number;
}): AgentWorktreeReaperDeps & AgentWorktreeReclaimOps {
  const readGit = opts.readGit ?? defaultReadGit;
  const gateRecordArchiveDir = opts.gateRecordArchiveDir
    ?? path.join(path.dirname(opts.worktreesDir), '.instar', 'instar-dev-decisions-archive');
  const repo = opts.instarRepo;
  const githubMergeCheck = opts.githubMergeCheck ?? true;
  const worktreesReal = (() => { try { return fs.realpathSync(opts.worktreesDir); } catch { return opts.worktreesDir; } })(); // @silent-fallback-ok — unresolvable folder ⇒ compare the literal path (stricter, never wider)
  const within = (p: string): boolean => {
    const real = (() => { try { return fs.realpathSync(p); } catch { return p; } })(); // @silent-fallback-ok — unresolvable path ⇒ compare it literally; a missing folder is not inside the root
    return real === worktreesReal || real.startsWith(worktreesReal + path.sep);
  };
  // A registration whose folder sits in the trash is never a live worktree (§2).
  const inTrash = (p: string): boolean => {
    for (const base of [opts.worktreesDir, worktreesReal]) {
      const t = path.join(base, WORKTREE_TRASH_DIRNAME);
      if (p === t || p.startsWith(t + path.sep)) return true;
    }
    return false;
  };

  // Process-cwd scan, memoized for a short TTL so a single reap pass runs `lsof`
  // ONCE, not once per worktree. Maps every process cwd under `.worktrees/` to
  // its worktree root (the immediate child dir). lsof failure ⇒ empty set (fall
  // back to lock files; the reaper still ships dark + dry-run + reviewed).
  const defaultCwdRoots = (): Set<string> | null => {
    const roots = new Set<string>();
    let out: string;
    // lint-allow-blocking-scan: AgentWorktreeReaper ships dark + dry-run + reviewed
    // (off by default), so this full-cwd `lsof` is not on any live agent's hot path;
    // bounded by a 15s timeout. Async conversion is tracked as a post-mortem
    // follow-up (docs/postmortems/2026-06-07-server-temporarily-down.md, root cause #4).
    try {
      out = execFileSync('lsof', ['-w', '-d', 'cwd', '-Fn'], { encoding: 'utf-8', timeout: 15_000, maxBuffer: 32 * 1024 * 1024 });
    } catch { return null; } // @silent-fallback-ok — no cwd signal ⇒ isInUse keeps every checkout (disk-steward §4)
    for (const line of out.split('\n')) {
      if (line.charCodeAt(0) !== 110 /* 'n' */) continue;
      const p = line.slice(1);
      if (!p.startsWith(worktreesReal + path.sep)) continue;
      const rest = p.slice(worktreesReal.length + 1);
      const slug = rest.split(path.sep)[0];
      if (slug) roots.add(path.join(worktreesReal, slug));
    }
    return roots;
  };
  const cwdRootsFn = opts.cwdRoots ?? defaultCwdRoots;
  let cwdCache: Set<string> | null = null;
  let cwdCacheAt = 0;
  const cwdRootsCached = (): Set<string> | null => {
    const t = Date.now();
    if (cwdCacheAt === 0 || t - cwdCacheAt > 10_000) { cwdCache = cwdRootsFn(); cwdCacheAt = t; }
    return cwdCache;
  };

  // Every running process's command line, memoized like the cwd scan. null =
  // the scan failed (treated as in use by isInUse).
  const commandLinesFn = opts.commandLines ?? ((): string[] | null => {
    try {
      // lint-allow-blocking-scan: the reaper's pass is already synchronous and off by default (like its lsof scan above); memoized 10 s, bounded 15 s.
      return withSyncOp(() => execFileSync('ps', ['-axww', '-o', 'command='], { encoding: 'utf-8', timeout: 15_000, maxBuffer: 64 * 1024 * 1024 }))
        .split('\n').filter(Boolean);
    } catch {
      return null; // @silent-fallback-ok — no process list ⇒ isInUse reports in use (KEEP)
    }
  });
  let commandCache: string[] | null = null;
  let commandCacheAt = 0;
  const commandLinesCached = (): string[] | null => {
    const t = Date.now();
    if (commandCacheAt === 0 || t - commandCacheAt > 10_000) { commandCache = commandLinesFn(); commandCacheAt = t; }
    return commandCache;
  };

  // Inbound-link index, rebuilt by preparePass at the start of every pass and
  // before each snapshot. undefined = never built, null = the scan failed:
  // both keep every checkout.
  let inboundLinks: Set<string> | null | undefined;
  let skippedForeignDirs: string[] = [];
  let prepareSeq = 0;
  let appliedSeq = 0;
  const inboundLinksFn = opts.inboundLinks ?? (async (): Promise<Set<string> | null> => {
    const idx = await buildInboundLinkIndex(path.dirname(opts.worktreesDir), opts.worktreesDir);
    skippedForeignDirs = idx?.skippedForeign ?? [];
    if (skippedForeignDirs.length) console.warn(`[agent-worktree-reaper] link scan skipped ${skippedForeignDirs.length} folder(s) owned by another account: ${skippedForeignDirs.slice(0, 3).join(', ')}`);
    return idx ? idx.linked : null;
  });

  // Merged-PR map (headRefName→headRefOid), cached for a short TTL so a single
  // reap pass makes ONE `gh` call, not one per worktree. The map only fixes the
  // multi-commit-squash blind spot in `git cherry`; it is consulted lazily (only
  // when cherry says unmerged) so a fully cherry-detectable repo never calls gh.
  const mergedPrMapFn = opts.mergedPrMap ?? (() => fetchMergedPrHeadOids(repo));
  let prMapCache: Map<string, string> | null = null;
  let prMapCacheAt = 0;
  const mergedPrMapCached = (): Map<string, string> => {
    const t = Date.now();
    if (!prMapCache || t - prMapCacheAt > 60_000) { prMapCache = mergedPrMapFn(); prMapCacheAt = t; }
    return prMapCache;
  };

  // Closed-PR map (§5), same 60 s cache, consulted only when cherry and the
  // merged-PR map both say unmerged. The remote PR-ref read is cached per PR for
  // the evaluation, and read fresh by the final re-check.
  const closedPrMapFn = opts.closedPrMap ?? (() => fetchClosedPrHeads(repo));
  let closedCache: Map<string, ClosedPr[]> | null = null;
  let closedCacheAt = 0;
  const closedPrMapCached = (): Map<string, ClosedPr[]> => {
    const t = Date.now();
    if (!closedCache || t - closedCacheAt > 60_000) { closedCache = closedPrMapFn(); closedCacheAt = t; }
    return closedCache;
  };
  const lsRemoteFn: LsRemotePrHead = opts.lsRemotePrHead ?? ((n) => lsRemotePrHead(readGit, repo, n));
  const lsRemoteCache = new Map<number, { at: number; sha: string | null }>();
  const lsRemoteCached: LsRemotePrHead = (n) => {
    const t = Date.now();
    const hit = lsRemoteCache.get(n);
    if (hit && t - hit.at <= 60_000) return hit.sha;
    const sha = lsRemoteFn(n);
    lsRemoteCache.set(n, { at: t, sha });
    return sha;
  };

  const isMergedWith = (info: WorktreeInfo, lsRemote: LsRemotePrHead): boolean => {
    const base = resolveBaseRef(readGit, repo);
    if (!base || !info.headSha) return false;
    // 1) Patch-id equivalence (fast, offline): fast-forward / merge / rebase /
    //    single-commit-squash. Never false-positives "merged".
    if (isBranchMerged(readGit, repo, base, info.headSha)) return true;
    // 2) Multi-commit squash-merge: `git cherry` cannot see it (SHAs differ).
    //    Consult GitHub merged-PR state — but require an EXACT head-OID match so
    //    a branch with commits ADDED AFTER the merge is still KEPT (those would
    //    be unmerged work). Fail-safe: an empty/missing map ⇒ KEEP.
    if (githubMergeCheck && info.branch) {
      const oid = mergedPrMapCached().get(info.branch);
      if (oid && oid === info.headSha) return true;
      // 3) Closed without merge (§5): only when the closed PR's head is exactly
      //    this checkout's head AND the remote PR ref still holds that SHA.
      if (closedUnmergedPrPreserves(info.headSha, closedPrMapCached().get(info.branch), lsRemote)) return true;
    }
    return false;
  };

  const realOrSelf = (p: string): string => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }; // @silent-fallback-ok — unresolvable ⇒ compare the resolved literal

  /** PR 3480's archive + final re-check, shared by removeWorktree and the reclaim child. */
  // The last archive manifest per checkout, so a later keep can put state files back.
  const preparedManifests = new Map<string, ResidueManifest>();
  // Fresh process scans (never the 10 s memo isInUse uses). Run BEFORE the
  // archive step removes anything, and again right before the irreversible step.
  const processCheckFor = (p: string): void => {
    const real = (() => { try { return fs.realpathSync(p); } catch { return p; } })(); // @silent-fallback-ok — unresolvable ⇒ compare the literal path
    const cwds = cwdRootsFn();
    if (cwds === null) throw new Error('final re-check: working-folder scan failed');
    if (cwds.has(real) || cwds.has(p)) throw new Error('final re-check: a process now works inside the checkout');
    const commands = commandLinesFn();
    if (commands === null) throw new Error('final re-check: process list unreadable');
    if (commandsName(commands, p, real)) throw new Error('final re-check: a running process names the checkout');
  };
  const overStateCap = new Set<string>();
  const putBackKept = new Set<string>();
  const prepareRemovalWithManifest = (p: string): { hash: string; manifest: ResidueManifest } => {
    preparedManifests.delete(p);
    const processCheck = (): void => processCheckFor(p);
    processCheck();
    // Gate records and state files go to the archive first; if that fails this
    // throws and the reaper keeps the checkout.
    const manifest = preserveGateRecords(p, gateRecordArchiveDir, readGit);
    try {
      // FINAL RE-CHECK (spec reaper-generated-files-regenerable §4), right before
      // the irreversible step: the residue must be exactly what was archived, and
      // no process may have started in the checkout. A throw keeps the checkout.
      recheckResidueManifest(p, manifest, readGit);
      processCheck();
    } catch (err) {
      // The checkout is kept: put its state files back from their verified copies.
      const failed = restoreRemovedState(p, manifest);
      if (failed.length === 0) clearPutBackJournal(gateRecordArchiveDir, p);
      else if (err instanceof Error) err.message += ` (put-back failed, archive copies kept: ${failed.join(', ')})`;
      throw err;
    }
    preparedManifests.set(p, manifest);
    return { hash: crypto.createHash('sha256').update(JSON.stringify(manifest.entries)).digest('hex'), manifest };
  };
  const prepareRemoval = (p: string): string => prepareRemovalWithManifest(p).hash;

  return {
    preparePass: async (): Promise<void> => {
      // Last-started wins, never last-finished: an older walk that ends late
      // must not replace a newer index that saw a fresh link.
      const startedAt = ++prepareSeq;
      let next: Set<string> | null;
      try { next = await inboundLinksFn(); }
      catch { next = null; } // @silent-fallback-ok — failed index ⇒ isInUse keeps every checkout
      if (startedAt >= appliedSeq) { appliedSeq = startedAt; inboundLinks = next; }
    },

    listWorktrees: (): WorktreeEnumeration<WorktreeInfo> => {
      let porcelain: string;
      // REPORT the failure as a state, do not swallow it. `catch { return [] }`
      // here made an enumeration FAILURE indistinguishable from "this agent has no
      // worktrees", so a mis-wired `repo` produced a permanent clean bill of health
      // (2026-07-29: `reclaimable: 0` reported against 73 real worktrees because
      // `git -C <repo>` was failing outright).
      //
      // Returning `{ ok: false }` rather than throwing is the structural half: a
      // caller cannot reach the list without narrowing on `ok`, so "forgot to
      // handle failure" is a compile error instead of a silent zero.
      try { porcelain = readGit(['-C', repo, 'worktree', 'list', '--porcelain'], repo); }
      catch (err) {
        // @silent-fallback-ok — this is a typed failure result, not a fallback:
        // the caller records the failure event/history and enters on-blind posture.
        return {
          ok: false,
          error: summarizeEnumerationError(
            new Error(`worktree enumeration failed for repo "${repo}": ${err instanceof Error ? err.message : String(err)}`),
          ),
        };
      }
      const out: WorktreeInfo[] = [];
      let cur: Partial<WorktreeInfo> = {};
      for (const line of porcelain.split('\n')) {
        if (line.startsWith('worktree ')) {
          cur = { path: line.slice('worktree '.length).trim() };
        } else if (line.startsWith('HEAD ')) {
          cur.headSha = line.slice('HEAD '.length).trim();
        } else if (line.startsWith('branch ')) {
          cur.branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
        } else if (line.startsWith('detached')) {
          cur.branch = null;
        } else if (line.trim() === '') {
          if (cur.path && within(cur.path) && !inTrash(cur.path)) {
            out.push({ path: cur.path, branch: cur.branch ?? null, headSha: cur.headSha ?? '' });
          }
          cur = {};
        }
      }
      if (cur.path && within(cur.path) && !inTrash(cur.path)) {
        out.push({ path: cur.path, branch: cur.branch ?? null, headSha: cur.headSha ?? '' });
      }
      return { ok: true, worktrees: out };
    },

    isClean: (p: string): boolean => {
      // ANY change — tracked, untracked, or ignored — is dirty, because even a
      // marker name may hold unique bytes. The exceptions are the commit gate's
      // own records and untracked state-folder files (isUntrackedStateResidue):
      // removeWorktree archives and verifies those before anything is deleted.
      // FAIL-CLOSED on any error: cannot determine cleanliness → treat as dirty
      // (KEEP). This is the deletion-safe direction (spec
      // worktree-reaper-untracked-blindspot, convergence BLOCKER): a transient
      // `git status` failure must never make a worktree look reapable.
      overStateCap.delete(p);
      putBackKept.delete(p);
      try {
        const tops = lazyTops(p, readGit);
        const lines = statusLines(readGit(statusArgs(p), p));
        // Fast path: an untracked file outside the state folder that is not a gate record is
        // work under the empty denylist, so the checkout is dirty with no further reads.
        if (REAPER_RESIDUE_DENYLIST.length === 0 && lines.some((l) => l.startsWith('?? ') && !isGateRecordPath(l.slice(3)) && !l.slice(3).startsWith(`${STATE_FOLDER}/`))) return false;
        const work = lines.filter((line) => !untrackedArchivable(line, p, tops));
        const workSet = new Set(work);
        // Over the archive cap the archive step refuses, so the checkout is kept: say so here too.
        const statePaths: string[] = [];
        for (const line of lines) {
          if (workSet.has(line) || isGateRecordPath(line.slice(3))) continue;
          statePaths.push(line.slice(3));
        }
        if (classifyPorcelain(work.join('\n'), REAPER_RESIDUE_DENYLIST)) return false;
        // The same cumulative check the archive step makes, so an over-cap checkout is
        // reported and kept here rather than failing the removal on every pass.
        if (statePaths.length > 0 && stateArchiveCapCheck(p, gateRecordArchiveDir, statePaths).over) { overStateCap.add(p); return false; }
        // A kept put-back journal makes the archive step refuse: report it, do not retry it.
        if (statePaths.length > 0 && fs.existsSync(path.join(gateRecordArchiveDir, path.basename(p), PUTBACK_JOURNAL))) { putBackKept.add(p); return false; }
        // Archived residue is like a gate record: removeWorktree archives it first.
        return readGit(ignoredArgs(p), p).split('\0').filter(Boolean).every((rel) => classifyIgnoredEntry(rel, p, readGit) !== 'work');
      }
      catch { return false; }
    },

    stateOverArchiveCap: (p: string): boolean => overStateCap.has(p),

    putBackJournalKept: (p: string): boolean => putBackKept.has(p),

    isMerged: (info: WorktreeInfo): boolean => isMergedWith(info, lsRemoteCached),

    isInUse: (p: string): boolean => {
      // A live session lock or a git index lock means in-flight work — KEEP.
      for (const lock of ['.session.lock', path.join('.git', 'index.lock')]) {
        try { if (fs.existsSync(path.join(p, lock))) return true; } catch { /* ignore */ }
      }
      // An inbound-link index that was never built or failed to build keeps every
      // checkout (see below), so answer before the whole-machine `lsof`: a caller
      // that never runs preparePass (the OrphanedWorkSentinel, every 10 minutes)
      // was blocking the server's main thread for seconds to get this fixed answer.
      if (!inboundLinks) return true;
      // A running process whose cwd is inside the worktree — KEEP.
      let real: string;
      try {
        real = fs.realpathSync(p);
        const cwds = cwdRootsCached();
        if (cwds === null || cwds.has(real)) return true;
      } catch { real = p; }
      // Another checkout or a pipeline folder links into this one — KEEP.
      if (inboundLinks.has(real)) return true;
      // A running process started from files inside the worktree (e.g.
      // `node <worktree>/dist/...` launched elsewhere) — KEEP. An unreadable
      // process list reads as in use (disk-steward §4).
      const commands = commandLinesCached();
      if (commands === null) return true;
      return commandsName(commands, p, real);
    },

    currentBranch: (p: string): string | null => {
      // The LIVE checked-out branch, read at RECLAIM time to close the enumerate→reclaim
      // TOCTOU. Format matches listWorktrees' info.branch (short name, no refs/heads/).
      // FAIL-CLOSED: any error → null, which cannot equal a real info.branch, so the
      // reclaimRaceGuard KEEPS (never reap on an unreadable live branch).
      try {
        const b = (readGit(['-C', p, 'rev-parse', '--abbrev-ref', 'HEAD'], p) ?? '').trim();
        return b && b !== 'HEAD' ? b : null; // 'HEAD' = detached → null
      } catch {
        // @silent-fallback-ok: fail-closed — an unreadable live branch returns null,
        // which can never equal a real info.branch, so the reclaim guard KEEPS (never
        // reaps on an uncertain branch). The delete-safe direction, not a swallowed bug.
        return null;
      }
    },

    currentHead: (p: string): string | null => {
      // FAIL-CLOSED: unreadable ⇒ null, which never equals a real head ⇒ the race guard keeps.
      try {
        const h = (readGit(['-C', p, 'rev-parse', '--verify', '--quiet', 'HEAD'], p) ?? '').trim();
        return /^[0-9a-f]{40,64}$/.test(h) ? h : null;
      } catch {
        return null; // @silent-fallback-ok — fail-closed: an unreadable head keeps the checkout
      }
    },

    hasActiveBuildMarker: (p: string): boolean => {
      // Belt-and-suspenders: an in-flight builder's explicit "don't reap me" claim.
      // FAIL-CLOSED: an error reading the marker is treated as PRESENT (KEEP), the
      // deletion-safe direction.
      try { return fs.existsSync(path.join(p, '.instar-build-active')); }
      catch {
        // @silent-fallback-ok: fail-closed — an fs error reading the marker is treated
        // as PRESENT (KEEP), the delete-safe direction. Not a swallowed bug.
        return true;
      }
    },

    removeWorktree: (p: string): void => {
      // Deliberately NOT --force: the non-forced form refuses to remove a worktree
      // with uncommitted changes or a lock, so it can never destroy in-flight work.
      // The SourceTreeGuard mirrors this — it allows `worktree remove` against the
      // source tree only without --force (see isAllowedWorktreeManagerSubcommand).
      const { manifest } = prepareRemovalWithManifest(p);
      try {
        SafeGitExecutor.execSync(['-C', repo, 'worktree', 'remove', p], {
          timeout: 60_000,
          operation: 'src/monitoring/agentWorktreeGit.ts:removeWorktree',
          sourceTreeWorktreeManagerOk: true,
        });
        preparedManifests.delete(p);
        clearPutBackJournal(gateRecordArchiveDir, p);
      } catch (err) {
        // Kept after all: put its state files back from their verified copies.
        preparedManifests.delete(p);
        const failed = fs.existsSync(p) ? restoreRemovedState(p, manifest) : [];
        if (failed.length === 0) clearPutBackJournal(gateRecordArchiveDir, p);
        else if (err instanceof Error) err.message += ` (put-back failed, archive copies kept: ${failed.join(', ')})`;
        throw err;
      }
    },

    // Out-of-process reclaim (spec reaper-removal-out-of-process §1-2, §5).
    prepareRemoval,
    preparedRemovedState: (p: string) => preparedManifests.get(p)?.removedState ?? [],
    // The re-check repeated immediately before the rename, after the fresh merged
    // read and the lock check: a log appended in that window keeps the checkout.
    recheckPrepared: (p: string): void => {
      const m = preparedManifests.get(p);
      if (!m) throw new Error('final re-check: no prepared manifest');
      recheckResidueManifest(p, m, readGit);
      processCheckFor(p);
    },
    restorePrepared: (p: string): void => {
      const m = preparedManifests.get(p);
      preparedManifests.delete(p);
      // The journal is cleared only when this put-back is known complete: a manifest
      // existed and every file came back, or the checkout is gone. A prepare that
      // failed and could not put its files back keeps its journal for the next run.
      if (!fs.existsSync(p)) { clearPutBackJournal(gateRecordArchiveDir, p); return; }
      if (!m) return;
      if (restoreRemovedState(p, m).length === 0) clearPutBackJournal(gateRecordArchiveDir, p);
    },
    // After the rename into trash: the checkout is gone, so its put-back journal is done.
    clearPrepared: (p: string): void => {
      preparedManifests.delete(p);
      clearPutBackJournal(gateRecordArchiveDir, p);
    },
    // Before any new attempt: finish every put-back a killed run left behind.
    recoverPutBacks: () => recoverPutBackJournals(gateRecordArchiveDir, opts.worktreesDir),
    isMergedFresh: (info: WorktreeInfo): boolean => isMergedWith(info, lsRemoteFn),
    isOtherRepo: (p: string): boolean => {
      try {
        const out = readGit(['-C', p, 'rev-parse', '--git-common-dir'], p).trim();
        if (!out) return true;
        return realOrSelf(path.resolve(p, out)) !== realOrSelf(path.join(repo, '.git'));
      } catch {
        return true; // @silent-fallback-ok — unknown repository ⇒ treated as another repo ⇒ KEEP
      }
    },
    worktreeLockState: (p: string): 'locked' | 'unlocked' | 'unknown' => {
      let porcelain: string;
      try { porcelain = readGit(['-C', repo, 'worktree', 'list', '--porcelain'], repo); }
      catch { return 'unknown'; } // @silent-fallback-ok — unknown lock ⇒ caller keeps
      const want = realOrSelf(p);
      let inBlock = false;
      let found = false;
      for (const line of porcelain.split('\n')) {
        if (line.startsWith('worktree ')) {
          const wp = line.slice('worktree '.length).trim();
          inBlock = wp === p || realOrSelf(wp) === want;
          if (inBlock) found = true;
        } else if (line.trim() === '') {
          inBlock = false;
        } else if (inBlock && (line === 'locked' || line.startsWith('locked '))) {
          return 'locked';
        }
      }
      return found ? 'unlocked' : 'unknown';
    },
    pruneWorktrees: (): void => {
      // Prune drops only admin entries whose folder is missing AND that are not
      // locked (a sibling mid-`git worktree add` is locked "initializing"). It never
      // deletes a working folder.
      SafeGitExecutor.execSync(['-C', repo, 'worktree', 'prune'], {
        timeout: 60_000,
        operation: 'src/monitoring/agentWorktreeGit.ts:pruneWorktrees',
        sourceTreeWorktreeManagerOk: true,
      });
    },

    // Report-only measurements (spec reaper-generated-files-regenerable §5).
    projectReclaim: (p: string) => projectReclaim(p, readGit),
    nodeModulesKind: (p: string) => nodeModulesKind(p),
    archiveBytes: () => apparentBytes(gateRecordArchiveDir),

    now: opts.now,
  };
}
