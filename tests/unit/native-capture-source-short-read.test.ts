import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NativeCaptureSource } from '../../src/import/nativeCaptureSource.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// 12 Dec 2026: native-capture-receiver failed its first pass with "The downloaded archive is empty" and
// nothing said why the reader came back short. A short read now logs the reader's exit code, signal and
// byte counts (never the capture id or file content), and throws exactly what it threw before.
describe.skipIf(process.platform !== 'darwin')('NativeCaptureSource short read', () => {
  const roots: string[] = [];
  afterEach(() => {
    vi.restoreAllMocks();
    for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: 'tests/unit/native-capture-source-short-read.test.ts' });
  });
  const capture = (bytes: number) => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ncs-')));
    roots.push(root);
    const id = crypto.randomUUID();
    const dir = path.join(root, 'Instar', 'acquisition', id);
    fs.mkdirSync(path.join(root, 'Instar'), { mode: 0o755 });
    fs.mkdirSync(path.join(root, 'Instar', 'acquisition'), { mode: 0o700 });
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.writeFileSync(path.join(dir, 'export.zip'), Buffer.alloc(bytes, 1), { mode: 0o600 });
    return { root, id };
  };
  const drain = async (stream: NodeJS.ReadableStream) => { let n = 0; for await (const c of stream) n += (c as Buffer).length; return n; };

  it('a size mismatch still throws capture-file-unavailable, and the log names the exit code and byte counts', async () => {
    const { root, id } = capture(10);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const source = new NativeCaptureSource(root);
    await expect(drain(source.read(id, 11, new AbortController().signal))).rejects.toThrow('capture-file-unavailable');
    const line = warn.mock.calls.map((c) => String(c[0])).find((l) => l.startsWith('[native-capture] read ended short'));
    expect(line).toBe('[native-capture] read ended short: exit=65 signal=none spawnError=none bytes=0 expected=11');
    expect(line).not.toContain(id);
  });

  it('a whole read logs nothing', async () => {
    const { root, id } = capture(10);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const source = new NativeCaptureSource(root);
    expect(await drain(source.read(id, 10, new AbortController().signal))).toBe(10);
    expect(warn.mock.calls.some((c) => String(c[0]).startsWith('[native-capture]'))).toBe(false);
  });
});
