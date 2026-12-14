/**
 * Disk Steward `update-leftovers` (#4163 part B). Real folders in a temp state folder; only
 * the process list is a stand-in. Never touches a live updates folder.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { realPruneSeams, type PruneSeams, type ProcessRow } from '../../src/monitoring/diskSteward/pruneCategories.js';
import { pruneUpdateLeftovers, UPDATE_LEFTOVER_NAME, updateInFlight } from '../../src/monitoring/diskSteward/pruneUpdateLeftovers.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const UUID_A = 'shadow-install.pending-0f9d3a52-1c2b-4e5f-8a9b-0c1d2e3f4a5b';
const UUID_B = 'shadow-install.pending-1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const H = 3_600_000;

describe('update-leftovers', () => {
  let root: string;
  let sd: string;
  let procs: ProcessRow[] | null;
  let seams: PruneSeams;
  const now = Date.now();
  const make = (name: string, ageMs: number) => {
    const p = path.join(sd, name);
    fs.mkdirSync(path.join(p, 'node_modules', 'instar'), { recursive: true });
    fs.writeFileSync(path.join(p, 'package.json'), '{}');
    fs.writeFileSync(path.join(p, 'node_modules', 'instar', 'x.js'), 'x'.repeat(4096));
    const t = (now - ageMs) / 1000;
    for (const q of [path.join(p, 'node_modules', 'instar'), path.join(p, 'node_modules'), path.join(p, 'package.json'), p]) fs.utimesSync(q, t, t);
    return p;
  };
  const run = (o: Partial<{ dryRun: boolean }> = {}) => pruneUpdateLeftovers(seams, { stateDir: sd, dryRun: false, budgetMs: 60_000, ...o });

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ds-update-leftovers-')));
    sd = path.join(root, '.instar');
    fs.mkdirSync(path.join(sd, 'shadow-install'), { recursive: true });
    procs = [];
    seams = { ...realPruneSeams(), processes: async () => procs };
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/diskSteward-updateLeftovers.test.ts' });
  });

  it('matches only the UUID names UpdateChecker makes', () => {
    expect(UPDATE_LEFTOVER_NAME.test(UUID_A)).toBe(true);
    for (const n of ['shadow-install', 'shadow-install.previous', 'shadow-install.pending-sbu-r12j9w', 'shadow-install.pending-x', `${UUID_A}.bak`, `x${UUID_A}`]) {
      expect(UPDATE_LEFTOVER_NAME.test(n)).toBe(false);
    }
  });

  it('removes a pending folder older than 6 h and keeps a fresh one, the active install, previous and sbu folders', async () => {
    const old = make(UUID_A, 7 * H);
    const fresh = make(UUID_B, 1 * H);
    const sbu = make('shadow-install.pending-sbu-r12j9w', 30 * H);
    const prev = make('shadow-install.previous', 30 * H);
    const r = await run();
    expect(r).toMatchObject({ category: 'update-leftovers', plannedItems: 1, removedItems: 1 });
    expect(r.bytesFreed).toBeGreaterThan(0);
    expect(fs.existsSync(old)).toBe(false);
    for (const p of [fresh, sbu, prev, path.join(sd, 'shadow-install')]) expect(fs.existsSync(p)).toBe(true);
  });

  it('a recent write inside an old folder keeps it', async () => {
    const p = make(UUID_A, 7 * H);
    const t = (now - 1 * H) / 1000;
    fs.utimesSync(path.join(p, 'node_modules', 'instar'), t, t);
    expect((await run()).plannedItems).toBe(0);
    expect(fs.existsSync(p)).toBe(true);
  });

  it('skips everything while an update runs, or when the process list is unreadable', async () => {
    const p = make(UUID_A, 7 * H);
    procs = [{ elapsedSec: 30, command: `npm install instar@1.3.9 --ignore-scripts --prefix ${sd}/${UUID_B}` }];
    expect((await run()).skipped).toBe('update-in-flight');
    procs = null;
    expect((await run()).skipped).toBe('process-list-unreadable');
    expect(fs.existsSync(p)).toBe(true);
    expect(updateInFlight([{ command: 'node server.js' }])).toBe(false);
  });

  it('skips when there is no active install: a candidate may be what startup recovery promotes', async () => {
    const p = make(UUID_A, 7 * H);
    SafeFsExecutor.safeRmSync(path.join(sd, 'shadow-install'), { recursive: true, force: true, operation: 'tests/unit/diskSteward-updateLeftovers.test.ts' });
    expect((await run({ dryRun: true })).skipped).toBe('no-active-install');
    expect((await run()).skipped).toBe('no-active-install');
    expect(fs.existsSync(p)).toBe(true);
  });

  it('never follows a link, and a dry run removes nothing', async () => {
    const outside = path.join(root, 'outside');
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'keep.txt'), 'keep');
    fs.symlinkSync(outside, path.join(sd, UUID_B));
    const t = (now - 30 * H) / 1000;
    fs.utimesSync(outside, t, t);
    fs.lutimesSync(path.join(sd, UUID_B), t, t);
    const p = make(UUID_A, 7 * H);
    const dry = await run({ dryRun: true });
    expect(dry).toMatchObject({ plannedItems: 1, removedItems: 0, skipped: 'dry-run' });
    expect(fs.existsSync(p)).toBe(true);
    const real = await run();
    expect(real.removedItems).toBe(1);
    expect(fs.readFileSync(path.join(outside, 'keep.txt'), 'utf-8')).toBe('keep');
    expect(fs.lstatSync(path.join(sd, UUID_B)).isSymbolicLink()).toBe(true);
  });

  it('a linked state folder is refused', async () => {
    const real = path.join(root, 'real-state');
    fs.mkdirSync(path.join(real, 'shadow-install'), { recursive: true });
    fs.symlinkSync(real, path.join(root, 'linked'));
    const r = await pruneUpdateLeftovers(seams, { stateDir: path.join(root, 'linked'), dryRun: false, budgetMs: 60_000 });
    expect(r.skipped).toBe('state-folder-not-plain');
  });
});
