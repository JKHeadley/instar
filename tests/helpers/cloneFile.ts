/**
 * Copy a file for a test, without writing its bytes again when the file is large and the host is a Mac.
 *
 * Node's COPYFILE_FICLONE asks for an instant clone, but on macOS Node (libuv 1.51) has none: it writes
 * a full copy and says nothing, and COPYFILE_FICLONE_FORCE answers ENOSYS. Fixtures that copy the
 * 113 MB Node program therefore wrote it in full before every test. `cp -c` makes the real APFS clone,
 * and makes a normal copy itself where the file system cannot clone.
 *
 * The result is a separate file either way: changing its mode or content never reaches the source.
 * Small files keep Node's copy, which is cheaper than starting a process.
 */
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';

// Loaded with require, so a suite's vi.mock('node:child_process') does not stand in for it.
const { execFileSync } = createRequire(import.meta.url)('node:child_process') as typeof import('node:child_process');
// os.type() reads the kernel's name; these suites redefine process.platform.
const REAL_MAC = os.type() === 'Darwin';

export const CLONE_FROM_BYTES = 8 * 1024 * 1024;

/** Copies `source` to `target`, which must not exist yet. Returns how it was done. */
export function cloneFileSync(source: string, target: string): 'clone' | 'copy' {
  if (REAL_MAC && fs.statSync(source).size >= CLONE_FROM_BYTES) {
    if (fs.existsSync(target)) throw Object.assign(new Error('EEXIST: clone target exists: ' + target), { code: 'EEXIST' });
    execFileSync('/bin/cp', ['-c', source, target], { stdio: ['ignore', 'ignore', 'pipe'] });
    return 'clone';
  }
  fs.copyFileSync(source, target, fs.constants.COPYFILE_FICLONE | fs.constants.COPYFILE_EXCL);
  return 'copy';
}
