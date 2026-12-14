/**
 * Bounded, non-blocking, no-follow file reads for the held-copy pass and the swap lock
 * (docs/specs/held-in-service-copy.md). A plain open of a FIFO with no writer blocks forever,
 * O_NOFOLLOW or not, and a synchronous one freezes the server. Every read here:
 *   - opens with O_RDONLY | O_NOFOLLOW | O_NONBLOCK (a FIFO opens at once; a link, dangling or
 *     not, is refused with ELOOP, so only a missing file reads as absent);
 *   - checks the OPENED descriptor is a regular file no larger than `maxBytes`;
 *   - allocates and reads at most its observed size + 1 bytes (a file that grew since its stat is unsafe);
 *   - always closes the descriptor.
 */
import fs from 'node:fs';

export type BoundedRead =
  | { kind: 'absent' }
  | { kind: 'ok'; data: Buffer }
  | { kind: 'unsafe'; why: string };

const FLAGS = fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK;
const code = (err: unknown) => (err as NodeJS.ErrnoException | null)?.code ?? String(err);

/** Only a missing file (ENOENT) is absent; ENOTDIR (a parent that is not a folder) is unsafe. */
function openError(err: unknown): BoundedRead {
  return code(err) === 'ENOENT' ? { kind: 'absent' } : { kind: 'unsafe', why: `open:${code(err)}` };
}

export function readBoundedSync(file: string, maxBytes: number): BoundedRead {
  let fd: number;
  try { fd = fs.openSync(file, FLAGS); } catch (err) { return openError(err); }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return { kind: 'unsafe', why: 'not-a-regular-file' };
    if (st.size > maxBytes) return { kind: 'unsafe', why: 'too-large' };
    // Sized to the observed file (not the bound): a small package.json never costs a large buffer.
    const buf = Buffer.alloc(st.size + 1);
    let n = 0;
    for (;;) {
      if (n === buf.length) return { kind: 'unsafe', why: 'too-large' }; // grew past its stat size
      const r = fs.readSync(fd, buf, n, buf.length - n, null);
      if (r === 0) break;
      n += r;
    }
    return { kind: 'ok', data: buf.subarray(0, n) };
  } catch (err) {
    return { kind: 'unsafe', why: `read:${code(err)}` };
  } finally {
    try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: closing a read-only descriptor */ }
  }
}

export async function readBounded(file: string, maxBytes: number): Promise<BoundedRead> {
  let fh: fs.promises.FileHandle;
  try { fh = await fs.promises.open(file, FLAGS); } catch (err) { return openError(err); }
  try {
    const st = await fh.stat();
    if (!st.isFile()) return { kind: 'unsafe', why: 'not-a-regular-file' };
    if (st.size > maxBytes) return { kind: 'unsafe', why: 'too-large' };
    const buf = Buffer.alloc(st.size + 1);
    let n = 0;
    for (;;) {
      if (n === buf.length) return { kind: 'unsafe', why: 'too-large' }; // grew past its stat size
      const { bytesRead } = await fh.read(buf, n, buf.length - n, null);
      if (bytesRead === 0) break;
      n += bytesRead;
    }
    return { kind: 'ok', data: buf.subarray(0, n) };
  } catch (err) {
    return { kind: 'unsafe', why: `read:${code(err)}` };
  } finally {
    await fh.close().catch(() => { /* @silent-fallback-ok: closing a read-only descriptor */ });
  }
}

/** Text of a small file, or null when absent or unsafe (callers that must tell those apart use readBoundedSync). */
export function readSmallTextSync(file: string, maxBytes = 64 * 1024): string | null {
  const r = readBoundedSync(file, maxBytes);
  return r.kind === 'ok' ? r.data.toString('utf8') : null;
}
