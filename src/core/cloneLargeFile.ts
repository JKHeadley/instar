/**
 * cloneLargeFile — copy a file without writing its bytes again, where the host can.
 *
 * Node's COPYFILE_FICLONE asks for an instant clone, and on Linux it gets one where the
 * filesystem can. On macOS Node (libuv 1.51) has no clone: it writes a full copy and says
 * nothing, and COPYFILE_FICLONE_FORCE answers ENOSYS. Measured on 2026-12-20 with a 113 MiB
 * file: nine of nine Node copies wrote 121 to 129 MiB; nine of nine `cp -c` copies wrote
 * about nothing.
 *
 * The result is a separate file either way: a later write to one never reaches the other.
 */
import { execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { withSyncOp } from './InFlightSyncOpMarker.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** Below this, writing the bytes costs less than starting a process. */
export const CLONE_FROM_BYTES = 8 * 1024 * 1024;

/** Copies `source` to `target`. Fails exactly as copyFileSync does. */
export function copyFileCloningLarge(source: string, target: string): void {
  if (process.platform === 'darwin' && fs.statSync(source).size >= CLONE_FROM_BYTES) {
    // Under its own name until it is whole: a cp that dies half way must not leave part of a file
    // at `target`, where it would stay if the source is gone by the time of the copy below.
    const unfinished = path.join(path.dirname(target), `.clone-${randomUUID()}`);
    try {
      withSyncOp(() => execFileSync('/bin/cp', ['-c', source, unfinished], { stdio: 'ignore', env: {}, timeout: 5_000 }));
      fs.renameSync(unfinished, target);
      return;
    } catch {
      // @silent-fallback-ok: not a lost copy; the full copy below makes it, or throws the real error.
      SafeFsExecutor.safeRmSync(unfinished, { force: true, operation: 'src/core/cloneLargeFile.ts:unfinished' });
    }
  }
  fs.copyFileSync(source, target, fs.constants.COPYFILE_FICLONE);
}

/** Runs `/bin/cp -c` beside this process, which goes on with its work meanwhile. */
function cloneInChild(from: string[], to: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile('/bin/cp', ['-c', ...from, to], { env: {}, timeout: 30_000 }, (error) => (error ? reject(error) : resolve()));
  });
}

/** A clone keeps the time of its source; a written copy has the time of the copy, and readers judge a record's age by it. */
async function asJustWritten(file: string): Promise<void> {
  const now = new Date();
  await fsp.utimes(file, now, now);
}

/** As copyFileCloningLarge, for callers that must not stand still while the copy is made. */
export async function copyFileCloningLargeAsync(source: string, target: string): Promise<void> {
  if (process.platform === 'darwin' && (await fsp.stat(source)).size >= CLONE_FROM_BYTES) {
    const unfinished = path.join(path.dirname(target), `.clone-${randomUUID()}`);
    try {
      await cloneInChild([source], unfinished);
      await asJustWritten(unfinished);
      await fsp.rename(unfinished, target);
      return;
    } catch {
      // @silent-fallback-ok: not a lost copy; the full copy below makes it, or throws the real error.
      await SafeFsExecutor.safeRm(unfinished, { force: true, operation: 'src/core/cloneLargeFile.ts:unfinished-async' });
    }
  }
  await fsp.copyFile(source, target, fs.constants.COPYFILE_FICLONE);
}

/** So many files go to one `cp`: full paths of this many stay far below the longest command a Mac takes. */
export const CLONE_FILES_PER_CALL = 200;

/**
 * Copies the named plain files of one folder into another, readable by the owner only. A file that
 * the target already has is never touched, and a file that cannot be copied is passed over.
 *
 * On a Mac one `cp -c` clones many files at once, so small ones cost no process each. They are made
 * in a folder of their own and get their names by a link, which refuses a name that is taken (a
 * rename would replace the file there).
 */
export async function copyMissingFiles(sourceDir: string, targetDir: string, names: string[]): Promise<void> {
  const there = new Set(await fsp.readdir(targetDir));
  const missing = names.filter((name) => !there.has(name));
  for (let i = 0; i < missing.length; i += CLONE_FILES_PER_CALL) {
    const part = missing.slice(i, i + CLONE_FILES_PER_CALL);
    const left = process.platform === 'darwin' ? await cloneMissing(sourceDir, targetDir, part) : part;
    for (const name of left) {
      const target = path.join(targetDir, name);
      try {
        await fsp.copyFile(path.join(sourceDir, name), target, fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE);
        await fsp.chmod(target, 0o600);
      } catch {
        // @silent-fallback-ok: EEXIST keeps the target's file; one that cannot be read is passed over.
      }
    }
  }
}

/** Clones the files and gives them their names; returns those that still need a full copy. */
async function cloneMissing(sourceDir: string, targetDir: string, names: string[]): Promise<string[]> {
  const unfinished = path.join(path.dirname(targetDir), `.clone-${randomUUID()}`);
  const left: string[] = [];
  try {
    await fsp.mkdir(unfinished, { mode: 0o700 });
    await cloneInChild(names.map((name) => path.join(sourceDir, name)), unfinished);
    for (const name of names) {
      const made = path.join(unfinished, name);
      try {
        await fsp.chmod(made, 0o600);
        await asJustWritten(made);
        await fsp.link(made, path.join(targetDir, name));
      } catch (error) {
        // @silent-fallback-ok: a file that came there meanwhile stays; any other goes the way of a full copy.
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') left.push(name);
      }
    }
    return left;
  } catch {
    // @silent-fallback-ok: nothing of a broken call is used; the full copy makes every file that is still missing.
    return names;
  } finally {
    await SafeFsExecutor.safeRm(unfinished, { recursive: true, force: true, operation: 'src/core/cloneLargeFile.ts:unfinished-folder' })
      .catch(() => { /* @silent-fallback-ok: the files are in place; what is left is a folder nobody opens */ });
  }
}

/**
 * Copies one file of a SQLite database that this process may have open (the database, its log or
 * its shared-memory file). The copy is made by a separate program, whatever the size: when a process
 * closes any handle of its own on such a file, the system drops every lock SQLite holds on it. The
 * next program that opens the database then takes itself for the only one, removes the log or cuts
 * the shared-memory file, and this process loses writes or dies with a bus error.
 *
 * So a copy that fails is an error here; it is never made inside this process instead.
 */
export function copyDatabaseFile(source: string, target: string): void {
  fs.statSync(source); // a missing source is ENOENT, as with copyFileSync
  if (process.platform === 'win32') { fs.copyFileSync(source, target); return; } // locks there belong to the handle
  const unfinished = path.join(path.dirname(target), `.clone-${randomUUID()}`);
  try {
    withSyncOp(() => execFileSync('/bin/cp', [...(process.platform === 'darwin' ? ['-c'] : []), source, unfinished], { stdio: 'ignore', env: {}, timeout: 60_000 }));
    fs.renameSync(unfinished, target);
  } catch (error) {
    SafeFsExecutor.safeRmSync(unfinished, { force: true, operation: 'src/core/cloneLargeFile.ts:unfinished-database' });
    fs.statSync(source); // gone during the copy: ENOENT, which a backup counts as a file that went away
    // Without the program's own code: its ENOENT (no /bin/cp) would read as a source that went away.
    throw new Error(`the database file ${path.basename(source)} could not be copied`, { cause: error });
  }
}

/** The bytes of a SQLite database file that this process has open, read from a copy (see copyDatabaseFile). */
export function readDatabaseFile(file: string): Buffer {
  const copy = `${file}.${randomUUID()}.read`;
  try {
    copyDatabaseFile(file, copy);
    return fs.readFileSync(copy);
  } finally {
    SafeFsExecutor.safeRmSync(copy, { force: true, operation: 'src/core/cloneLargeFile.ts:read-copy' });
  }
}
