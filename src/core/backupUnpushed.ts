/** Runs only inside the second-copy worker. Only reviewed artifacts enter the snapshot directory. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeniedForBackup, isPointInTimeFile } from './BackupManager.js';
import { excludedBackupName, isKeyFile, spareCopyNames } from './jobFilesForBackup.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { SafeGitExecutor } from './SafeGitExecutor.js';
import { detectOutboundCredential } from '../messaging/outbound-credential-guard.js';
import type { RepoView } from '../monitoring/ownedRepos/OwnedRepoRegistry.js';

type Repo = Pick<RepoView, 'machineId' | 'class' | 'state' | 'path' | 'displayPath'> & { remotes: { name: string }[] };
export interface BackupRepos {
  machineId: string;
  roots: string[];
  agentHomes: string[];
  repos: Repo[];
  /** Tests can exercise eviction without a large fixture. */
  maxBundleBytes?: number;
}
type Reason = 'shallow' | 'borrowed objects' | 'no time' | 'size' | 'credential or excluded name' | 'staged version' | 'not readable';
type Reasons = Partial<Record<Reason, number>>;
export interface CopyCounts { repositories: number; copied: number; leftOut: number; reasons: Reasons }
interface Copy {
  number: number;
  base: string;
  patch?: string;
  omitted?: Reason;
  untracked: { name: string; bytes: number }[];
  extraNames: number;
  excludedNames: number;
}
interface Row {
  path: string;
  copies: Copy[];
  omitted?: Reason;
  reasons: Reasons;
  refusedBranches: number;
  bundle?: string;
  bytes?: number;
  branches?: { ref: string; head: string }[];
  requiresFromRemote?: string[];
}
const operation = 'src/core/backupUnpushed.ts';
const limitBytes = 10_000_000;
const excluded = 'credential or excluded name';
class Omission extends Error {
  constructor(readonly reason: Reason) { super(reason); }
}
function reason(error: unknown): Reason {
  if (error instanceof Omission) return error.reason;
  const code = (error as NodeJS.ErrnoException)?.code;
  return code === 'ETIMEDOUT' ? 'no time' : code === 'ENOBUFS' ? 'size' : 'not readable';
}
function omit(row: Row, why: Reason): void {
  row.omitted ??= why;
  row.reasons[why] = (row.reasons[why] ?? 0) + 1;
}
const hash = /^[a-f0-9]{40}$/;
const remove = (file: string) => SafeFsExecutor.safeRmSync(file, { operation, recursive: true, force: true });
function requireSafe(ok: boolean, why: Reason = 'not readable'): asserts ok { if (!ok) throw new Omission(why); }
function check(text: string): void {
  requireSafe(text.length <= limitBytes, 'size');
  requireSafe(!detectOutboundCredential(text, { throwOnFailure: true, backupObject: true }).detected, excluded);
}
// Names a job copy merely has no use for do not cost a repository its history; names that protect something do.
function checkPath(name: string): void {
  check(name);
  const parts = name.replaceAll('\\', '/').split('/');
  requireSafe(!parts.some((p) => !p || p === '.' || p === '..'));
  // Every part may be a spare copy, a folder too: secrets.bak/note is looked at as secrets/note.
  let names = [''];
  for (const part of parts) {
    const spare = spareCopyNames(part);
    requireSafe(!spare.some(isKeyFile) && names.length * spare.length <= 64, excluded);
    names = names.flatMap((before) => spare.map((p) => before + '/' + p));
  }
  for (const full of names) {
    const own = full.slice(1).split('/');
    for (let i = 0; i < own.length; i++) {
      const rel = own.slice(i).join('/');
      requireSafe(!isDeniedForBackup(rel) && !isPointInTimeFile(rel), excluded);
    }
  }
}
const resolve = (p: string) => fs.existsSync(p) ? real(p) : path.resolve(p);
const within = (root: string, p: string) => p === root || p.startsWith(root + path.sep);
const real = (p: string) => fs.realpathSync(p);
const decode = (b: Buffer) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);
type Git = (args: string[], input?: string) => Buffer;

function runner(cwd: string, deadline: number): Git {
  return (args, input) => {
    const timeout = Math.min(20_000, deadline - Date.now());
    requireSafe(timeout > 0, 'no time');
    const sourceTreeReadOk = args[0] === 'rev-list' || (args[0] === '--git-dir' &&
      (args[2] === 'for-each-ref' || (args[2] === '--work-tree' && ['status', 'diff'].includes(args[4]))));
    const result = SafeGitExecutor.run(['--no-pager', '--no-replace-objects',
      '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'core.attributesFile=/dev/null',
      '-c', 'submodule.recurse=false', ...args], {
      operation, cwd, timeout, input, sourceTreeReadOk, encoding: 'latin1', maxBuffer: 32_000_000,
      stdio: ['pipe', 'pipe', 'ignore'], env: { GIT_ALLOW_PROTOCOL: '', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    });
    return Buffer.from(result, 'latin1');
  };
}

// Inspect raw commit objects including messages, and the full before and after blobs of every change.
// Reading by immutable id also covers a credential removed again before the tip and binary deltas.
function inspect(git: Git, raw: string, objects: string[] = [], seen = new Map<string, Reason | null>()): void {
  const ids = new Set(objects);
  requireSafe(!raw || raw.endsWith('\0'));
  const fields = raw.split('\0').filter(Boolean);
  requireSafe(fields.length % 2 === 0);
  for (let i = 0; i < fields.length; i += 2) {
    const m = /^:(000000|100644|100755) (000000|100644|100755) ([0-9a-f]{40}) ([0-9a-f]{40}) [AMD]$/.exec(fields[i].trim());
    requireSafe(!!m);
    checkPath(fields[i + 1]);
    for (const id of [m[3], m[4]]) if (!/^0+$/.test(id)) ids.add(id);
  }
  const pending: string[] = [];
  for (const id of ids) {
    const failure = seen.get(id);
    if (failure) throw new Omission(failure);
    if (failure === undefined) pending.push(id);
  }
  // Size before reading so even mixed batches leave room for Git's framing.
  for (let i = 0; i < pending.length; i += 512) {
    const group = pending.slice(i, i + 512);
    const sizes = decode(git(['cat-file', '--batch-check'], group.join('\n') + '\n')).trimEnd().split('\n');
    requireSafe(sizes.length === group.length);
    let batch: string[] = [];
    let bytes = 0;
    for (const [n, id] of group.entries()) {
      const [got, , value] = sizes[n].split(' ');
      const size = Number(value);
      requireSafe(got === id && Number.isSafeInteger(size) && size >= 0);
      if (size > limitBytes) seen.set(id, 'size');
      requireSafe(size <= limitBytes, 'size');
      if (bytes + size > 30_000_000) {
        inspectBatch(git, batch, seen);
        batch = [];
        bytes = 0;
      }
      batch.push(id);
      bytes += size;
    }
    if (batch.length) inspectBatch(git, batch, seen);
  }
}

function inspectBatch(git: Git, ids: string[], seen: Map<string, Reason | null>): void {
  const data = git(['cat-file', '--batch'], ids.join('\n') + '\n');
  let offset = 0;
  for (const id of ids) {
    const end = data.indexOf(10, offset);
    const [got, kind, size] = data.toString('ascii', offset, end).split(' ');
    requireSafe(end >= offset && got === id && (kind === 'blob' || kind === 'commit' || kind === 'tree'));
    offset = end + 1 + Number(size);
    requireSafe(data[offset] === 10 && Number(size) <= limitBytes);
    try {
      check(data.subarray(end + 1, offset).toString('utf8'));
      seen.set(id, null);
    } catch (error) {
      seen.set(id, reason(error));
      throw error;
    }
    offset++;
  }
  requireSafe(offset === data.length);
}

const diffFlags = ['--no-ext-diff', '--no-textconv', '--no-renames', '--no-abbrev', '--raw', '-z'];
function edits(git: Git, root: string, copy: Copy, file: string, allowed: (p: string) => boolean, until: number): void {
  const run = (...args: string[]) => git(['--git-dir', path.join(path.dirname(file), '.git'), '--work-tree', root, ...args]);
  // One comparison gives both columns and loose names. Only dirty copies need the binary diff.
  const status = run('status', '--porcelain=v1', '--no-renames', '--ignore-submodules=all', '-uall', '-z');
  let dirty = false;
  let start = 0;
  while (start < status.length) {
    requireSafe(Date.now() < until, 'no time');
    const end = status.indexOf(0, start);
    requireSafe(end >= start + 4);
    const entry = status.subarray(start, end);
    start = end + 1;
    const flags = entry.toString('ascii', 0, 2);
    if (flags !== '??') {
      dirty = true;
      if (!flags.includes(' ')) copy.omitted = 'staged version';
      continue;
    }
    try {
      const name = decode(entry.subarray(3));
      checkPath(name);
      requireSafe(!name.split('/').some(excludedBackupName));
      const p = path.join(root, name);
      requireSafe(allowed(real(path.dirname(p))));
      const stat = fs.lstatSync(p);
      requireSafe(stat.isFile() && within(root, real(p)));
      if (copy.untracked.length < 200) copy.untracked.push({ name, bytes: stat.size });
      else copy.extraNames++;
    } catch { copy.excludedNames++; }
  }
  if (!dirty) return;
  const bytes = run('diff', '--ignore-submodules=all', ...diffFlags, '--patch-with-raw', '--binary', copy.base, '--');
  if (!bytes.length) return;
  const split = bytes.indexOf('\0\0');
  requireSafe(split > 0);
  const raw = decode(bytes.subarray(0, split + 1));
  inspect(git, raw);
  const patch = bytes.subarray(split + 2);
  requireSafe(patch.length <= limitBytes, 'size');
  const patchText = patch.toString('utf8');
  check(patchText);
  requireSafe(patch.length > 0);
  // Pair each compressed hunk with its full postimage by Git blob id. A concurrent edit,
  // a conversion or a file we cannot read in full costs this patch, never the snapshot.
  if (/^GIT binary patch$/m.test(patchText)) {
    const checked = new Set<string>(['0'.repeat(40)]);
    const fields = raw.split('\0');
    for (let i = 0; i < fields.length - 1; i += 2) {
      if (fields[i].endsWith(' D')) continue;
      const file = path.join(root, fields[i + 1]);
      const stat = fs.lstatSync(file);
      requireSafe(stat.isFile() && stat.nlink === 1 && real(file) === file);
      requireSafe(stat.size <= limitBytes, 'size');
      const data = fs.readFileSync(file);
      requireSafe(data.length <= limitBytes, 'size');
      check(data.toString('utf8'));
      checked.add(createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex'));
    }
    const hunks = [...patchText.matchAll(/^index [a-f0-9]{40}\.\.([a-f0-9]{40})(?: [0-7]+)?\nGIT binary patch$/gm)];
    requireSafe(hunks.length === patchText.match(/^GIT binary patch$/gm)?.length && hunks.every((m) => checked.has(m[1])));
  }
  fs.writeFileSync(file, patch, { mode: 0o600 });
  copy.patch = path.basename(file);
}

function history(room: string, row: Row, refs: string[], shallow: Set<string>, deadline: number): void {
  const file = path.join(room, path.basename(room) + '.bundle');
  const packed = path.join(room, '.git', 'packed-refs');
  const approved = refs.filter((line) => line.slice(41).startsWith('refs/remotes/'));
  const writeRefs = () => fs.writeFileSync(packed, approved.sort((a, b) =>
    Buffer.compare(Buffer.from(a.slice(41)), Buffer.from(b.slice(41)))).join('\n') + '\n');
  // Walk immutable tips. Only frozen remote refs may serve as negative revisions.
  if (approved.length) writeRefs();
  const seen = new Map<string, Reason | null>();
  const commits = new Map<string, Reason | null>();
  const tips = new Set<string>();
  const basesChecked = new Set<string>();
  const git = runner(room, deadline - 20_000); // keep time to write the branches already accepted
  // One question for all branches first. A tip missing from the answer is already at a remote and needs nothing.
  const heads = new Set(refs.filter((line) => line.slice(41).startsWith('refs/heads/')).map((line) => line.slice(0, 40)));
  let own: Set<string> | undefined;
  try {
    if (heads.size) own = new Set(decode(git(['rev-list', '--stdin', '--not', '--remotes'], [...heads].join('\n') + '\n')).split('\n'));
  } catch { /* @silent-fallback-ok: each branch is then asked for itself below, and its own reason is counted */ }
  for (const line of refs) {
    const ref = line.slice(41);
    if (!ref.startsWith('refs/heads/')) continue;
    const tip = line.slice(0, 40);
    if (own && !own.has(tip)) continue;
    try {
      requireSafe(Date.now() < deadline - 20_000, 'no time');
      check(ref);
      if (!tips.has(tip)) {
        const range = [tip, '--not', '--remotes'];
        const ancestry = decode(git(['rev-list', '--boundary', ...range])).split('\n').filter(Boolean);
        if (!ancestry.length) continue;
        requireSafe(ancestry.includes(tip));
        for (const entry of ancestry) {
          const id = entry.replace(/^-/, '');
          requireSafe(hash.test(id));
          requireSafe(!shallow.has(id), 'shallow');
          const failure = commits.get(id);
          if (failure) throw new Omission(failure);
          if (entry.startsWith('-') && !basesChecked.has(id)) {
            // Prerequisite subjects also appear in the bundle header.
            check(decode(git(['log', '-1', '--format=%s', id])));
            basesChecked.add(id);
          }
        }
        const objects = decode(git(['rev-list', '--objects', '--no-object-names', ...range])).split('\n').filter(Boolean);
        requireSafe(objects.includes(tip) && objects.every((id) => hash.test(id)));
        inspect(git, '', objects, seen);
        for (const id of ancestry) {
          if (id.startsWith('-') || commits.has(id)) continue;
          try {
            inspect(git, decode(git(['log', '-1', '--format=', '--root', '-m', ...diffFlags, id])), [], seen);
            commits.set(id, null);
          } catch (error) {
            commits.set(id, reason(error));
            throw error;
          }
        }
        tips.add(tip);
      }
      approved.push(line);
    } catch (error) {
      row.refusedBranches++;
      omit(row, reason(error));
    }
  }
  if (!tips.size) return;
  writeRefs();
  runner(room, deadline)(['bundle', 'create', file, '--branches', '--not', '--remotes']);
  const header = Buffer.alloc(1_000_000);
  const fd = fs.openSync(file, 'r');
  try { requireSafe(fs.readSync(fd, header) > 0); } finally { fs.closeSync(fd); }
  const end = header.indexOf('\n\n');
  requireSafe(end > 0);
  const text = decode(header.subarray(0, end));
  check(text); // prerequisite subjects are in the bundle too
  const branches: NonNullable<Row['branches']> = [];
  const bases: string[] = [];
  for (const line of text.split('\n').slice(1)) {
    if (line.startsWith('-')) bases.push(line.slice(1, 41));
    else {
      requireSafe(/^[a-f0-9]{40} refs\/heads\//.test(line));
      branches.push({ ref: line.slice(41), head: line.slice(0, 40) });
    }
  }
  const expected = new Set(approved.filter((line) => line.slice(41).startsWith('refs/heads/')));
  requireSafe(branches.length === expected.size && branches.every(({ ref, head }) => expected.delete(head + ' ' + ref)));
  requireSafe(bases.every((base) => basesChecked.has(base)));
  row.bytes = fs.statSync(file).size;
  row.branches = branches;
  row.requiresFromRemote = bases;
  row.bundle = path.basename(file);
}

interface PendingEdit { changed: number; save: (until: number) => void }
function collect(repo: Repo, root: string, allowed: (p: string) => boolean, row: Row, room: string,
  deadline: number, pending: PendingEdit[]): void {
  const store = path.join(root, '.git');
  const objects = path.join(store, 'objects');
  requireSafe(allowed(store) && real(store) === store && real(objects) === objects && !/[\r\n]/.test(objects));
  requireSafe(!fs.existsSync(path.join(objects, 'info/alternates')), 'borrowed objects');
  requireSafe(!fs.existsSync(path.join(store, 'commondir')) && real(path.join(store, 'refs')) === path.join(store, 'refs'));
  // Only enumerate refs in the original. No working-tree command ever reads its config, hooks or filters.
  check(root);
  const refs = decode(runner(root, deadline)(['--git-dir', store, 'for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/remotes']));
  const tips = new Map<string, string>();
  for (const line of refs.split('\n').filter(Boolean)) {
    requireSafe(/^[a-f0-9]{40} refs\/(heads|remotes)\/\S+$/.test(line));
    if (repo.remotes.length || line.slice(41).startsWith('refs/heads/')) tips.set(line.slice(41), line.slice(0, 40));
  }
  const shadow = path.join(room, '.git');
  fs.mkdirSync(path.join(shadow, 'objects/info'), { recursive: true });
  fs.mkdirSync(path.join(shadow, 'refs/heads'), { recursive: true });
  fs.writeFileSync(path.join(shadow, 'objects/info/alternates'), objects + '\n');
  const shallow = new Set<string>();
  const boundary = path.join(store, 'shallow');
  if (fs.existsSync(boundary)) {
    requireSafe(real(boundary) === boundary);
    for (const id of decode(fs.readFileSync(boundary)).split('\n').filter(Boolean)) {
      requireSafe(hash.test(id));
      shallow.add(id);
    }
    if (shallow.size) fs.writeFileSync(path.join(shadow, 'shallow'), [...shallow].join('\n') + '\n');
  }
  const linked = path.join(store, 'worktrees');
  fs.writeFileSync(path.join(shadow, 'HEAD'), 'ref: refs/heads/main\n');
  const foreign = new Set<string>();
  let separable = false;
  let all = true;
  const entries = fs.existsSync(linked) ? fs.readdirSync(linked).map((n) => path.join(linked, n)) : [];
  for (const [number, meta] of [store, ...entries].entries()) {
    try {
      separable = false;
      requireSafe(real(meta) === meta);
      if (number) requireSafe(real(path.join(meta, 'gitdir')) === path.join(meta, 'gitdir'));
      const work = number ? resolve(path.dirname(fs.readFileSync(path.join(meta, 'gitdir'), 'utf8').trim())) : root;
      requireSafe(real(path.join(meta, 'HEAD')) === path.join(meta, 'HEAD'));
      const head = decode(fs.readFileSync(path.join(meta, 'HEAD'))).trim();
      requireSafe(hash.test(head) || /^ref: refs\/heads\/[^\s]+$/.test(head));
      const branch = hash.test(head) ? undefined : head.slice(5);
      if (!allowed(work) || !allowed(meta)) {
        if (branch) foreign.add(branch);
        separable = true;
        throw new Omission(excluded);
      }
      separable = true;
      if (number) {
        const pointer = fs.readFileSync(path.join(work, '.git'), 'utf8').trim();
        requireSafe(pointer.startsWith('gitdir: ') && real(path.resolve(work, pointer.slice(8))) === meta);
      }
      const base = branch ? tips.get(branch) : head;
      requireSafe(!!base && hash.test(base));
      if (!branch) {
        let name = 'refs/heads/recovered-detached-' + number;
        while (tips.has(name)) name += '-copy';
        tips.set(name, head);
      }
      const copy: Copy = { number, base, untracked: [], extraNames: 0, excludedNames: 0 };
      row.copies.push(copy);
      const index = path.join(meta, 'index');
      const changed = Math.max(fs.statSync(work).mtimeMs, fs.statSync(index, { throwIfNoEntry: false })?.mtimeMs ?? 0,
        fs.statSync(path.join(meta, 'HEAD')).mtimeMs);
      pending.push({ changed, save(until) {
        try {
          requireSafe(Date.now() < until, 'no time');
          requireSafe(real(index) === index && real(work) === work && allowed(work));
          fs.writeFileSync(path.join(shadow, 'HEAD'), base + '\n');
          // Git reads a file again when its time is not older than the index. A newer copy of the index would hide an edit.
          const { atime, mtime } = fs.statSync(index);
          fs.copyFileSync(index, path.join(shadow, 'index'));
          fs.utimesSync(path.join(shadow, 'index'), atime, mtime);
          edits(runner(room, until), work, copy, path.join(room, path.basename(room) + '-' + number + '.patch'), allowed, until);
        } catch (error) {
          // @silent-fallback-ok: left out by name and counted with its reason.
          if (copy.omitted) omit(row, copy.omitted);
          copy.omitted = reason(error);
        }
        if (copy.omitted) omit(row, copy.omitted);
      } });
    } catch (error) { omit(row, reason(error)); all &&= separable; } // @silent-fallback-ok: counted with its reason
  }
  requireSafe(all);
  for (const ref of foreign) if (tips.delete(ref)) row.refusedBranches++;
  history(room, row, [...tips].map(([ref, id]) => id + ' ' + ref), shallow, deadline);
}

/** Keep the smallest bundles that fit. A partial repository is counted as left out. */
export function addUnpushedTo(input: BackupRepos | undefined, stateDir: string, dir: string): { bytes: number; counts?: CopyCounts } {
  if (!input) return { bytes: 0 };
  const rows: Row[] = [];
  let staging: string | undefined;
  try {
    const deadline = Date.now() + 90_000;
    const home = real(path.dirname(stateDir));
    const roots = [home, ...input.roots.filter(path.isAbsolute).filter((r) => fs.existsSync(r)).map(real)];
    const others = input.agentHomes.map(resolve).filter((p) => p !== home);
    const backups = real(path.dirname(dir));
    const allowed = (p: string) => roots.some((r) => within(r, p))
      && !others.some((r) => within(r, p) && !(within(r, home) && within(home, p)))
      && !within(backups, p)
      && !detectOutboundCredential(p, { throwOnFailure: true }).detected;
    staging = fs.mkdtempSync(path.join(path.dirname(dir), '.work-'));
    const ready = path.join(staging, 'ready');
    fs.mkdirSync(ready, { mode: 0o700 });
    let bytes = 0;
    const bundles: Row[] = [];
    const pending: PendingEdit[] = [];
    const collected: { row: Row; room: string }[] = [];
    let bundleBytes = 0;
    const limit = Math.min(200_000_000, input.maxBundleBytes ?? Infinity);
    for (const [number, repo] of input.repos.entries()) {
      if (repo.machineId !== input.machineId || repo.class !== 'owned' || repo.state !== 'ok') continue;
      const row: Row = { path: 'repository ' + number, copies: [], reasons: {}, refusedBranches: 0 };
      const room = path.join(staging, String(number));
      try {
        const root = real(repo.path);
        if (!allowed(root)) continue;
        requireSafe(!others.some((other) => within(root, other)));
        check(repo.displayPath);
        row.path = repo.displayPath;
        fs.mkdirSync(room, { mode: 0o700 });
        collect(repo, root, allowed, row, room, deadline, pending);
      } catch (error) { omit(row, reason(error)); }
      collected.push({ row, room });
      if (row.bundle) {
        fs.renameSync(path.join(room, row.bundle), path.join(ready, row.bundle));
        bundles.push(row);
        bundleBytes += row.bytes!;
        while (bundleBytes > limit && bundles.length) {
          const largest = bundles.sort((a, b) => a.bytes! - b.bytes!).pop()!;
          remove(path.join(ready, largest.bundle!));
          bundleBytes -= largest.bytes!;
          omit(largest, 'size');
          delete largest.bundle;
        }
      }
    }
    const until = Date.now() + 600_000;
    for (const edit of pending.sort((a, b) => b.changed - a.changed)) edit.save(until);
    for (const { room, row } of collected) {
      for (const copy of row.copies) if (copy.patch) {
        const target = path.join(ready, copy.patch);
        fs.renameSync(path.join(room, copy.patch), target);
        bytes += fs.statSync(target).size;
      }
      if (fs.existsSync(room)) remove(room);
      if (row.bundle || row.omitted || row.copies.some((c) => c.patch || c.untracked.length || c.excludedNames)) rows.push(row);
    }
    bytes += bundleBytes;
    const reasons: Reasons = {};
    for (const row of rows) for (const why of Object.keys(row.reasons) as Reason[]) {
      reasons[why] = (reasons[why] ?? 0) + row.reasons[why]!;
    }
    const leftOut = rows.filter((r) => r.omitted || (!r.bundle && !r.copies.some((c) => c.patch) &&
      r.copies.some((c) => c.untracked.length))).length;
    // Names that must not be written down are no work saved and none left out: the sheet alone keeps their count.
    const held = rows.filter((r) => r.bundle || r.omitted || r.copies.some((c) => c.patch || c.untracked.length)).length;
    const counts = { repositories: held, copied: held - leftOut, leftOut, reasons };
    const sheet = JSON.stringify({ counts, repositories: rows });
    fs.writeFileSync(path.join(ready, 'index.json'), sheet, { mode: 0o600 });
    fs.renameSync(ready, path.join(dir, 'unpushed'));
    return { bytes: bytes + Buffer.byteLength(sheet), counts };
  } catch {
    console.warn('[backup-copy] could not stage repository work');
    return { bytes: 0 };
  } finally {
    try { if (staging) remove(staging); }
    catch { console.warn('[backup-copy] repository staging cleanup failed'); }
  }
}
