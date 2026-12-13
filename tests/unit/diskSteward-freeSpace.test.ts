/** Free space that counts macOS purgeable space for Disk Steward levels and the upload floor. */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFreeSpaceReader, parseImportantUsage, type ImportantUsageProbe } from '../../src/monitoring/diskSteward/freeSpace.js';
import { DiskSteward, type DiskStewardDeps } from '../../src/monitoring/DiskSteward.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const GB = 1e9;
const TOTAL = 994 * GB;

/** A probe the test answers by hand, so the asynchronous refresh is explicit. */
function manualProbe() {
  const calls: Array<{ path: string; done: (b: number | null) => void }> = [];
  const probe: ImportantUsageProbe = (p, done) => { calls.push({ path: p, done }); };
  return { probe, calls };
}

function reader(o: { platform?: NodeJS.Platform; plain?: number | null; probe: ImportantUsageProbe; now?: () => number }) {
  return createFreeSpaceReader({
    platform: o.platform ?? 'darwin',
    now: o.now ?? (() => 1_000),
    freshMs: 10 * 60_000,
    statfs: () => (o.plain === null ? null : { free: o.plain ?? 48 * GB, total: TOTAL }),
    probe: o.probe,
  });
}

describe('parseImportantUsage', () => {
  it('accepts a positive byte count, with or without a fraction', () => {
    expect(parseImportantUsage('201234567890\n')).toBe(201234567890);
    expect(parseImportantUsage('201234567890.0')).toBe(201234567890);
  });
  it('refuses empty, zero, negative and non-numeric output', () => {
    for (const raw of ['', '0', '-5', 'NaN', 'Error: nope', '12 GB']) expect(parseImportantUsage(raw)).toBeNull();
  });
});

describe('createFreeSpaceReader', () => {
  it('outside macOS: plain statfs only, never probes', () => {
    const m = manualProbe();
    const r = reader({ platform: 'linux', probe: m.probe })('/x');
    expect(r).toEqual({ free: 48 * GB, total: TOTAL, plainFree: 48 * GB, source: 'plain' });
    expect(m.calls).toHaveLength(0);
  });

  it('first macOS read answers plain at once and starts one background probe', () => {
    const m = manualProbe();
    const read = reader({ probe: m.probe });
    expect(read('/x')).toMatchObject({ free: 48 * GB, plainFree: 48 * GB, source: 'plain' });
    read('/x');
    expect(m.calls).toHaveLength(1); // a second read while the probe is out does not start another
  });

  it('after the probe answers, levels see the important-usage figure and plain stays alongside', () => {
    const m = manualProbe();
    const read = reader({ probe: m.probe });
    read('/x');
    m.calls[0].done(201 * GB);
    expect(read('/x')).toEqual({ free: 201 * GB, total: TOTAL, plainFree: 48 * GB, source: 'important-usage' });
  });

  it('a failed probe falls back to plain and tries again on the next read', () => {
    const m = manualProbe();
    const read = reader({ probe: m.probe });
    read('/x');
    m.calls[0].done(null);
    expect(read('/x')).toMatchObject({ free: 48 * GB, source: 'plain' });
    expect(m.calls).toHaveLength(2);
  });

  it('a stale reading is not used: plain until a fresh probe answers', () => {
    let now = 1_000;
    const m = manualProbe();
    const read = reader({ probe: m.probe, now: () => now });
    read('/x');
    m.calls[0].done(201 * GB);
    now += 10 * 60_000; // exactly the freshness limit: stale
    expect(read('/x')).toMatchObject({ free: 48 * GB, source: 'plain' });
    expect(m.calls).toHaveLength(2);
    m.calls[1].done(150 * GB);
    expect(read('/x')).toMatchObject({ free: 150 * GB, source: 'important-usage' });
  });

  it('a lower important-usage figure is used as-is (it is the system answer, not a maximum)', () => {
    const m = manualProbe();
    const read = reader({ probe: m.probe, plain: 60 * GB });
    read('/x');
    m.calls[0].done(55 * GB);
    expect(read('/x')).toMatchObject({ free: 55 * GB, plainFree: 60 * GB, source: 'important-usage' });
  });

  it('an impossible reading (more than the whole disk) is ignored', () => {
    const m = manualProbe();
    const read = reader({ probe: m.probe });
    read('/x');
    m.calls[0].done(TOTAL + GB);
    expect(read('/x')).toMatchObject({ free: 48 * GB, source: 'plain' });
  });

  it('volumes are cached separately', () => {
    const m = manualProbe();
    const read = reader({ probe: m.probe });
    read('/a'); read('/b');
    expect(m.calls.map((c) => c.path)).toEqual(['/a', '/b']);
    m.calls[0].done(201 * GB);
    expect(read('/a')).toMatchObject({ source: 'important-usage' });
    expect(read('/b')).toMatchObject({ source: 'plain' });
  });

  it('an unreadable volume is null, whatever the cache holds', () => {
    const m = manualProbe();
    expect(reader({ probe: m.probe, plain: null })('/x')).toBeNull();
    expect(m.calls).toHaveLength(0);
  });
});

describe('DiskSteward with a purgeable-aware reading', () => {
  function steward(reading: () => ReturnType<DiskStewardDeps['statfs']>) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-free-'));
    const deps: DiskStewardDeps = {
      machineId: 'm_m5', machineName: () => 'M5', agentHome: dir, stateFile: path.join(dir, 'state.json'), now: () => 1_800_000_000_000,
      statfs: reading, isHolder: () => true,
      runner: { start: () => null, running: () => null },
      pruneEnabled: () => false, pruneDryRun: () => false, reaperArmed: () => false,
      thresholds: () => ({ warnPercent: 15, warnMinGiB: 100, escalatePercent: 10, escalateMinGiB: 60, forecastEscalateDays: 3 }),
      pruneMinIntervalMs: () => 6 * 3_600_000, peers: async () => [], send: async () => 'posted', log: () => {}, degrade: () => {},
    };
    return { s: new DiskSteward(deps), cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/diskSteward-freeSpace.test.ts' }) };
  }

  it('the level follows the important-usage figure, and status reports both readings', async () => {
    // 48 GB plain is under the 5% floor of a 994 GB disk (49.7 GB): plain alone would call it critical.
    const { s, cleanup } = steward(() => ({ free: 201 * GB, total: TOTAL, plainFree: 48 * GB, source: 'important-usage' }));
    try {
      await s.tick();
      const st = s.status();
      expect(st.freeBytes).toBe(201 * GB);
      expect(st.plainFreeBytes).toBe(48 * GB);
      expect(st.freeSource).toBe('important-usage');
      expect(st.critical).toBe(false);
      expect(st.level).toBe('ok');
    } finally { cleanup(); }
  });

  it('the same machine on plain free space alone is critical (the case the change fixes)', async () => {
    const { s, cleanup } = steward(() => ({ free: 48 * GB, total: TOTAL, plainFree: 48 * GB, source: 'plain' }));
    try {
      await s.tick();
      expect(s.status().critical).toBe(true);
      expect(s.status().freeSource).toBe('plain');
    } finally { cleanup(); }
  });

  it('a reader without the extra fields reports plain = free', async () => {
    const { s, cleanup } = steward(() => ({ free: 300 * GB, total: TOTAL }));
    try {
      await s.tick();
      expect(s.status()).toMatchObject({ freeBytes: 300 * GB, plainFreeBytes: 300 * GB, freeSource: 'plain' });
    } finally { cleanup(); }
  });

  it('before any measurement both extra fields are null', () => {
    const { s, cleanup } = steward(() => null);
    try { expect(s.status()).toMatchObject({ plainFreeBytes: null, freeSource: null }); } finally { cleanup(); }
  });
});

describe('readFreeSpace (the shared reader the steward and the upload floor use)', () => {
  it('reads the real volume: plain figure now, source named, free never empty', async () => {
    const { readFreeSpace } = await import('../../src/monitoring/diskSteward/freeSpace.js');
    const r = readFreeSpace(os.tmpdir());
    expect(r).not.toBeNull();
    expect(r!.total).toBeGreaterThan(0);
    expect(r!.plainFree).toBeGreaterThan(0);
    expect(['plain', 'important-usage']).toContain(r!.source);
    expect(r!.free).toBeGreaterThan(0);
  });
});
