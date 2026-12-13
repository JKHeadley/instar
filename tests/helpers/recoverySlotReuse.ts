/**
 * Test-only reuse of a built recovery runtime slot inside one test file.
 *
 * The recovery-installation suites give every test a fresh temp directory, so each
 * test's setup used to run the real slot builder again (copy the module graph and the
 * packages, cold-start the copied Node as a smoke check, hash everything twice) for
 * inputs that were byte-identical to the previous test's. This helper keeps that work
 * to one real build per distinct input:
 *
 *  - The first request for an input runs the real builder, smoke check included, and
 *    the finished slot is copied into a template folder owned by this helper.
 *  - A later request for the same input copies the template into the requesting test's
 *    own slot folder, then runs production's own path for an already-installed slot
 *    (`prepareRecoveryRuntimeSlot` given the slot's entrypoint), which verifies the
 *    ownership, the manifest and every file's content.
 *
 * What it never does:
 *  - share a folder: every test gets its own copy, and the template is never handed out;
 *  - keep a refused build: a builder that throws leaves nothing behind here;
 *  - copy anything but the slot folder itself (no config, no sibling slots, no state);
 *  - serve a full slot root: at capacity the real builder decides, so its refusal stays real;
 *  - serve an input the real builder would refuse on ownership: before every reuse, each
 *    source file the build copied (module graph, package files, the interpreter) is checked
 *    again against production's rule (owner is this user or root, not writable by group or
 *    others, a regular file of the recorded size). Any miss, or any source that cannot be
 *    found again, goes to the real builder, so its `recovery-runtime-source-invalid` is the
 *    answer the test sees. The check is made fresh each time, not folded into the key: a
 *    chmod leaves the bytes equal, and the interpreter and packages sit outside the key's walk.
 *  - guess which copy of a package the build read: when a slot package's name can be found
 *    in more than one source folder (the same package at the root and nested under another
 *    one), the request goes to the real builder, eligible or not. Reuse is for inputs whose
 *    every package has exactly one possible source.
 *
 * "Same input" means the same bytes: every file under the staged source root, the
 * interpreter's bytes and the entrypoint's path. A `node_modules` link is keyed by its
 * target path, on the assumption that the installed packages do not change while one
 * test file runs.
 *
 * It also records how long slot work took (`noteSlotTiming`), next to phaseTiming.
 * To remove the reuse, make the mocked `prepareRecoveryRuntimeSlot` call `build` directly.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

export interface ReusableSlot {
  version: 1;
  directory: string;
  node: string;
  entrypoint: string;
  updateEntrypoint: string;
  digest: string;
}

export interface SlotRequest {
  entrypoint: string;
  stateDir: string;
  /** The interpreter the real builder runs under and copies into the slot. */
  interpreter: string;
  /** The real builder: copy, smoke start, manifest and verification. */
  build: (entrypoint: string, stateDir: string) => ReusableSlot;
  /** Production's `prepareRecoveryRuntimeSlot`, used only on an entrypoint inside an installed slot. */
  verifyInstalled: (installedEntrypoint: string, stateDir: string) => ReusableSlot;
  /** Production's `RECOVERY_RUNTIME_SLOT_CAPACITY`. */
  capacity: number;
}

export interface SlotPhaseTiming {
  builds: number;
  buildMs: number;
  reuses: number;
  reuseMs: number;
}

type SlotEvent = { kind: 'build' | 'reuse'; ms: number };
const HASH = /^[a-f0-9]{64}$/;
const round = (ms: number): number => Math.round(ms * 10) / 10;
const byName = (a: fs.Dirent, b: fs.Dirent): number => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

// One read buffer for every file: the input digest reads a few thousand files per request.
const readBuffer = Buffer.allocUnsafe(1 << 20);

function fileSha256(file: string): string {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buffer = readBuffer;
  try {
    for (;;) {
      const read = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (!read) break;
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

/** A digest of everything the real builder reads from the staged source root. */
export function recoverySlotInputDigest(entrypoint: string, interpreter: string): string {
  const sourceRoot = fs.realpathSync(path.resolve(path.dirname(entrypoint), '..'));
  const hash = crypto.createHash('sha256');
  const add = (...parts: string[]): void => {
    hash.update(JSON.stringify(parts));
    hash.update('\n');
  };
  add('entrypoint', path.relative(sourceRoot, fs.realpathSync(entrypoint)));
  add('interpreter', fileSha256(interpreter));
  const walk = (dir: string): void => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true }).sort(byName)) {
      const full = path.join(dir, item.name);
      const relative = path.relative(sourceRoot, full);
      if (item.isSymbolicLink()) add('link', relative, fs.realpathSync(full));
      else if (item.isDirectory()) {
        add('dir', relative);
        walk(full);
      } else if (item.isFile()) add('file', relative, fileSha256(full), fs.statSync(full).mode & 0o111 ? 'x' : '-');
      else add('other', relative);
    }
  };
  walk(sourceRoot);
  return hash.digest('hex');
}

/** Production's rule for one source file (`owned` and `copy` in src/recovery/RecoveryRuntimeSlot.ts). */
function sourceFileEligible(file: string, size: number, followLink: boolean): boolean {
  const st = followLink ? fs.statSync(file, { throwIfNoEntry: false }) : fs.lstatSync(file, { throwIfNoEntry: false });
  return !!st && st.isFile() && [0, process.getuid?.()].includes(st.uid) && !(st.mode & 0o022) && st.size === size;
}

/** Node's own package lookup: the nearest `node_modules/<name>` at or above a folder. */
function lookupPackage(from: string, name: string): string | null {
  for (let dir = from; ; dir = path.dirname(dir)) {
    if (path.basename(dir) !== 'node_modules') {
      const candidate = path.join(dir, 'node_modules', name);
      if (fs.statSync(candidate, { throwIfNoEntry: false })?.isDirectory()) return fs.realpathSync(candidate);
    }
    if (dir === path.dirname(dir)) return null;
  }
}

/**
 * Where the builder read a slot's package files from: slot package folder to source folder.
 * The builder never copies a folder named `node_modules` out of a package, so the last such
 * segment in a slot path is followed by the package's name.
 *
 * This does not replay the builder's resolution. It gathers every folder a package name
 * could have come from: Node's lookup from each staged folder the slot took a file from,
 * and from every package folder found that way, until nothing new turns up. Every source
 * the builder used is in that set. A name with exactly one folder in it has only one
 * possible source, so that folder is the one checked. A name with two or more (the same
 * package at the root and nested under another package, say) is ambiguous: sizes cannot
 * tell the copies apart, and the wrong one could pass while the one the builder really
 * copies would be refused. Null means ambiguous, not found, or not holding the slot's
 * files at their recorded sizes; the caller treats null as not eligible, so the real
 * builder answers.
 */
function packageSourceRoots(sourceRoot: string, files: ReadonlyArray<{ path: string; size: number }>): Map<string, string> | null {
  const packages = new Map<string, { name: string; files: Array<{ rest: string; size: number }> }>();
  // Importers: the staged root and each staged folder a slot file sits in (a nearer
  // `node_modules` beside a bundle file would shadow the root one for that file).
  const importers = new Set<string>([sourceRoot]);
  for (const file of files) {
    const parts = file.path.split(path.sep);
    if (parts[0] !== 'node_modules') {
      if (file.path !== path.join('bin', 'node')) importers.add(path.dirname(path.join(sourceRoot, file.path)));
      continue;
    }
    const at = parts.lastIndexOf('node_modules') + 1;
    const end = at + (parts[at]?.startsWith('@') ? 2 : 1);
    if (parts.length <= end) return null;
    const directory = parts.slice(0, end).join(path.sep);
    const known = packages.get(directory) ?? { name: parts.slice(at, end).join(path.sep), files: [] };
    known.files.push({ rest: parts.slice(end).join(path.sep), size: file.size });
    packages.set(directory, known);
  }
  const names = new Set([...packages.values()].map(known => known.name));
  const candidates = new Map<string, Set<string>>();
  // A Set visits entries added while it is being walked, so this runs to a fixed point.
  for (const from of importers) {
    for (const name of names) {
      const found = lookupPackage(from, name);
      if (!found) continue;
      const seen = candidates.get(name) ?? new Set<string>();
      seen.add(found);
      candidates.set(name, seen);
      importers.add(found);
    }
  }
  const roots = new Map<string, string>();
  for (const [directory, wanted] of packages) {
    const found = candidates.get(wanted.name);
    // None: cannot be found again. Two or more: ambiguous, so the real builder decides.
    const root: string | undefined = found?.size === 1 ? [...found][0] : undefined;
    if (root === undefined) return null;
    const holds = wanted.files.every(file => {
      const st = fs.statSync(path.join(root, file.rest), { throwIfNoEntry: false });
      return !!st && st.isFile() && st.size === file.size;
    });
    if (!holds) return null;
    roots.set(directory, root);
  }
  return roots;
}

/** The files a finished slot was built from, as its manifest lists them. */
function slotSourceFiles(slotDirectory: string): Array<{ path: string; size: number }> {
  const manifest = JSON.parse(fs.readFileSync(path.join(slotDirectory, 'slot-manifest.json'), 'utf8')) as { files: Array<{ path: string; size: number }> };
  return manifest.files.map(entry => ({ path: entry.path, size: entry.size }));
}

/**
 * Would the real builder still accept, on ownership and mode, every source file it copied
 * for this slot? Bytes are the input key's job; this is the part of the builder's check
 * that equal bytes do not show.
 */
export function recoverySlotSourcesEligible(entrypoint: string, interpreter: string, files: ReadonlyArray<{ path: string; size: number }>): boolean {
  const sourceRoot = fs.realpathSync(path.resolve(path.dirname(entrypoint), '..'));
  const interpreterRelative = path.join('bin', 'node');
  const packagePrefix = 'node_modules' + path.sep;
  const packageRoots = packageSourceRoots(sourceRoot, files);
  if (!packageRoots) return false;
  for (const file of files) {
    if (file.path === interpreterRelative) {
      // The builder copies the real path of the interpreter it runs under.
      if (!sourceFileEligible(fs.realpathSync(interpreter), file.size, false)) return false;
    } else if (file.path.startsWith(packagePrefix)) {
      // A link inside a package is copied from its target, so follow it as the builder does.
      const root = [...packageRoots].find(([directory]) => file.path.startsWith(directory + path.sep) && !file.path.slice(directory.length + 1).split(path.sep).includes('node_modules'));
      if (!root || !sourceFileEligible(path.join(root[1], file.path.slice(root[0].length + 1)), file.size, true)) return false;
    } else if (!sourceFileEligible(path.join(sourceRoot, file.path), file.size, false)) return false;
  }
  return true;
}

/** Copy a slot folder: regular files and folders only, each with its source mode. */
function copySlot(source: string, destination: string): void {
  const st = fs.lstatSync(source);
  if (!st.isDirectory()) throw new Error('recovery-slot-reuse: slot folder expected at ' + source);
  fs.mkdirSync(destination, { mode: 0o700 });
  for (const item of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, item.name);
    const to = path.join(destination, item.name);
    if (item.isDirectory()) copySlot(from, to);
    else if (item.isFile()) {
      fs.copyFileSync(from, to, fs.constants.COPYFILE_FICLONE | fs.constants.COPYFILE_EXCL);
      fs.chmodSync(to, fs.statSync(from).mode & 0o777);
    } else throw new Error('recovery-slot-reuse: unexpected entry in a slot: ' + from);
  }
  fs.chmodSync(destination, st.mode & 0o777);
}

export class RecoverySlotReuse {
  private readonly templates = new Map<string, { digest: string; directory: string; sources: Array<{ path: string; size: number }> }>();
  private events: SlotEvent[] = [];
  private store: string | null = null;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** The folder holding the templates, or null before the first real build. */
  get storeDirectory(): string | null {
    return this.store;
  }

  /** Where the template for an input sits, or null when that input was never built here. */
  templateDirectory(inputDigest: string): string | null {
    return this.templates.get(inputDigest)?.directory ?? null;
  }

  prepare(request: SlotRequest): ReusableSlot {
    const startedAt = this.now();
    const sourceRoot = fs.realpathSync(path.resolve(path.dirname(request.entrypoint), '..'));
    const root = path.join(path.dirname(request.stateDir), 'runtime-slots');
    const realBuild = (): ReusableSlot => {
      const slot = request.build(request.entrypoint, request.stateDir);
      this.events.push({ kind: 'build', ms: this.now() - startedAt });
      return slot;
    };
    // An entrypoint that already sits inside a slot is production's verify-only path,
    // and a full slot root must be refused by the real builder: neither is reused.
    if (HASH.test(path.basename(sourceRoot))) return realBuild();
    const occupied = fs.existsSync(root)
      ? new Set(fs.readdirSync(root).filter(name => HASH.test(name) || name.startsWith('.staging-')).map(name => name.replace(/\.owner\.json$/, ''))).size
      : 0;
    if (occupied >= request.capacity) return realBuild();

    const input = recoverySlotInputDigest(request.entrypoint, request.interpreter);
    const known = this.templates.get(input);
    if (!known) {
      // A build that throws records no template, so a refusal is never served later.
      const slot = realBuild();
      this.store ??= fs.mkdtempSync(path.join(os.tmpdir(), 'recovery-slot-templates-'));
      const directory = path.join(this.store, input, slot.digest);
      fs.mkdirSync(path.dirname(directory), { recursive: true, mode: 0o700 });
      copySlot(slot.directory, directory);
      this.templates.set(input, { digest: slot.digest, directory, sources: slotSourceFiles(slot.directory) });
      return slot;
    }
    // Equal bytes are not enough: a source the real builder would now refuse (wrong owner,
    // or writable by group or others) must reach the real builder, so the refusal is real.
    if (!recoverySlotSourcesEligible(request.entrypoint, request.interpreter, known.sources)) return realBuild();

    const destination = path.join(root, known.digest);
    let copied = false;
    try {
      // A slot this state folder already holds is verified as it stands, never replaced.
      if (!fs.existsSync(destination)) {
        fs.mkdirSync(root, { recursive: true, mode: 0o700 });
        copied = true;
        copySlot(known.directory, destination);
      }
      const slot = request.verifyInstalled(path.join(destination, 'scripts', 'recovery-entrypoint.mjs'), request.stateDir);
      this.events.push({ kind: 'reuse', ms: this.now() - startedAt });
      return slot;
    } catch (error) {
      // Like the real builder, a failed preparation leaves no slot of its own making behind.
      if (copied && fs.existsSync(destination)) SafeFsExecutor.safeRmSync(destination, { recursive: true, force: true, operation: 'recovery-slot-reuse:discard-unverified-copy' });
      throw error;
    }
  }

  /** Move the slot work recorded since the last call into `task.meta.slotTiming[phase]`. */
  noteTiming(task: { meta: object }, phase: 'setup' | 'body'): void {
    const timing: SlotPhaseTiming = { builds: 0, buildMs: 0, reuses: 0, reuseMs: 0 };
    for (const event of this.events) {
      if (event.kind === 'build') {
        timing.builds += 1;
        timing.buildMs = round(timing.buildMs + event.ms);
      } else {
        timing.reuses += 1;
        timing.reuseMs = round(timing.reuseMs + event.ms);
      }
    }
    this.events = [];
    const meta = task.meta as { slotTiming?: Partial<Record<'setup' | 'body', SlotPhaseTiming>> };
    meta.slotTiming = { ...meta.slotTiming, [phase]: timing };
  }

  /** Remove the templates. Call once, after the file's last test. */
  dispose(): void {
    if (this.store) SafeFsExecutor.safeRmSync(this.store, { recursive: true, force: true, operation: 'recovery-slot-reuse:remove-templates' });
    this.store = null;
    this.templates.clear();
    this.events = [];
  }
}

/** One instance per test file (Vitest gives each file its own module graph). */
export const recoverySlotReuse = new RecoverySlotReuse();

/** Call last in beforeEach with 'setup' and in afterEach with 'body'. */
export function noteSlotTiming(task: { meta: object }, phase: 'setup' | 'body'): void {
  recoverySlotReuse.noteTiming(task, phase);
}
