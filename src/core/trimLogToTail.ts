import fs from 'node:fs';

/**
 * Cut a log over `maxBytes` down to about its last `keepBytes`, reading only
 * that tail. Reading the whole file to keep 1 MB held server start for up to
 * 5 s on a 126 MB log, and a log too large for one string was never trimmed.
 * Throws when the file is missing or unreadable; the caller decides.
 */
export function trimLogToTail(logPath: string, maxBytes: number, keepBytes: number): void {
  const size = fs.statSync(logPath).size;
  if (size <= maxBytes) return;
  const tail = Buffer.alloc(keepBytes);
  const fd = fs.openSync(logPath, 'r');
  let read: number;
  try {
    read = fs.readSync(fd, tail, 0, keepBytes, size - keepBytes);
  } finally {
    fs.closeSync(fd);
  }
  // The byte offset can land inside a line or a multi-byte character: start at the next full line.
  fs.writeFileSync(logPath, tail.subarray(tail.indexOf(0x0a) + 1, read));
}
