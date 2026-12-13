import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Record each reader child so the test can wait on its real 'close' event (no timers).
const spawned = vi.hoisted(() => [] as ChildProcess[]);
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const spawn = ((...args: Parameters<typeof actual.spawn>) => {
    const child = actual.spawn(...args);
    spawned.push(child);
    return child;
  }) as typeof actual.spawn;
  return { ...actual, default: { ...actual, spawn }, spawn };
});

import { NativeCaptureSource } from '../../src/import/nativeCaptureSource.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// 12 Dec 2026 main check: native-capture-receiver failed its first pass with "The downloaded archive is
// empty". read() returned a lazy stream; when the reader exited before the caller's first pull, Node's
// exit-time flushStdio resumed the untouched stdout and dropped its bytes. A caller that pulls only after
// the reader has fully closed must still get every byte.
describe.skipIf(process.platform !== 'darwin')('NativeCaptureSource reader exits before the first pull', () => {
  const roots: string[] = [];
  afterEach(() => {
    vi.restoreAllMocks();
    spawned.splice(0);
    for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: 'tests/unit/native-capture-source-early-exit.test.ts' });
  });

  it('keeps the whole capture when the reader has closed before anything reads it', async () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ncs-exit-')));
    roots.push(root);
    const id = crypto.randomUUID();
    const dir = path.join(root, 'Instar', 'acquisition', id);
    fs.mkdirSync(path.join(root, 'Instar'), { mode: 0o755 });
    fs.mkdirSync(path.join(root, 'Instar', 'acquisition'), { mode: 0o700 });
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.writeFileSync(path.join(dir, 'export.zip'), Buffer.alloc(10, 1), { mode: 0o600 });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const source = new NativeCaptureSource(root);
    const stream = source.read(id, 10, new AbortController().signal);
    expect(spawned).toHaveLength(1);
    const child = spawned[0];
    // 'close' fires only after the exit and every stdio stream has ended, so flushStdio has already run.
    await new Promise<void>((resolve) => child.once('close', () => resolve()));
    expect(child.exitCode).toBe(0);

    let bytes = 0;
    for await (const chunk of stream) bytes += (chunk as Buffer).length;
    expect(bytes).toBe(10);
    source.close();
  });

  it('a reader output error before the first pull reaches the consumer as a rejection, not an uncaught error', async () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ncs-exit-')));
    roots.push(root);
    const id = crypto.randomUUID();
    const dir = path.join(root, 'Instar', 'acquisition', id);
    fs.mkdirSync(path.join(root, 'Instar'), { mode: 0o755 });
    fs.mkdirSync(path.join(root, 'Instar', 'acquisition'), { mode: 0o700 });
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.writeFileSync(path.join(dir, 'export.zip'), Buffer.alloc(10, 1), { mode: 0o600 });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const source = new NativeCaptureSource(root);
    const stream = source.read(id, 10, new AbortController().signal);
    expect(spawned).toHaveLength(1);
    const failure = new Error('reader-stdout-failed');
    spawned[0].stdout!.destroy(failure);
    // Let the error propagate to the buffer before anything pulls (one full turn of the event loop).
    await new Promise<void>((resolve) => setImmediate(resolve));
    await expect((async () => { for await (const _chunk of stream) { /* drain */ } })()).rejects.toBe(failure);
    source.close();
  });
});
