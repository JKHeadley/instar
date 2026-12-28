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
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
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
