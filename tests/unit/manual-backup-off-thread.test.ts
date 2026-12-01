/**
 * POST /backups must not copy the state directory on the server's main thread
 * (2026-11-29 Studio freeze at 11:27 PT). The route goes through
 * createManualSnapshotOffThread, which runs the copy in the backup worker and
 * keeps one manual snapshot in flight.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createManualSnapshotOffThread, __resetManualSnapshotInFlight } from '../../src/core/backupSnapshotJob.js';
import type { BackupSnapshot } from '../../src/core/types.js';

const snap = (id: string): BackupSnapshot => ({ id, createdAt: new Date().toISOString(), trigger: 'manual', files: [], totalBytes: 0 } as unknown as BackupSnapshot);

describe('createManualSnapshotOffThread', () => {
  beforeEach(() => __resetManualSnapshotInFlight());

  it('delegates to the worker creator with the manual trigger', async () => {
    const calls: unknown[] = [];
    const out = await createManualSnapshotOffThread({ stateDir: '/tmp/x' }, async (o) => { calls.push(o); return snap('a'); });
    expect(out.id).toBe('a');
    expect(calls).toEqual([{ stateDir: '/tmp/x', config: undefined, trigger: 'manual' }]);
  });

  it('a second request while one is copying gets the same snapshot, with no second copy', async () => {
    let resolve!: (s: BackupSnapshot) => void; let calls = 0;
    const create = () => { calls++; return new Promise<BackupSnapshot>((r) => { resolve = r; }); };
    const p1 = createManualSnapshotOffThread({ stateDir: '/tmp/x' }, create);
    const p2 = createManualSnapshotOffThread({ stateDir: '/tmp/x' }, create);
    resolve(snap('one'));
    expect((await p1).id).toBe('one'); expect((await p2).id).toBe('one'); expect(calls).toBe(1);
    const p3 = createManualSnapshotOffThread({ stateDir: '/tmp/x' }, async () => { calls++; return snap('two'); });
    expect((await p3).id).toBe('two'); expect(calls).toBe(2);
  });

  it('a failed copy clears the in-flight slot and rejects', async () => {
    await expect(createManualSnapshotOffThread({ stateDir: '/tmp/x' }, async () => { throw new Error('disk'); })).rejects.toThrow('disk');
    expect((await createManualSnapshotOffThread({ stateDir: '/tmp/x' }, async () => snap('after'))).id).toBe('after');
  });

  it('a creator that throws synchronously rejects instead of throwing', async () => {
    await expect(createManualSnapshotOffThread({ stateDir: '/tmp/x' }, () => { throw new Error('stage'); })).rejects.toThrow('stage');
  });

  it('the POST /backups route uses the off-thread path, not a synchronous createSnapshot', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/server/routes.ts'), 'utf8');
    const start = src.indexOf("router.post('/backups', async");
    const block = src.slice(start, src.indexOf('});', start));
    expect(start).toBeGreaterThan(-1);
    expect(block).toContain('createManualSnapshotOffThread');
    expect(block).not.toMatch(/\.createSnapshot\(/);
  });
});
