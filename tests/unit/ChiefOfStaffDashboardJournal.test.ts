import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHIEF_OF_STAFF_RECORD_KIND } from '../../src/core/ChiefOfStaffStore.js';
import { readChiefOfStaffDashboardJournal } from '../../src/core/ChiefOfStaffDashboardJournal.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const machineId = 'own';
let stateDir: string;
let root: string;

beforeEach(() => {
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chief-dashboard-journal-'));
  root = path.join(stateDir, 'state', 'coherence-journal');
  fs.mkdirSync(path.join(root, 'peers'), { recursive: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(stateDir, {
    recursive: true, force: true, operation: 'ChiefOfStaffDashboardJournal.test:cleanup',
  });
});

function row(seq: number) {
  return JSON.stringify({
    seq, kind: CHIEF_OF_STAFF_RECORD_KIND, machine: machineId,
    data: { recordType: 'future-event', origin: machineId, eventId: seq },
  }) + '\n';
}

function read(knownVersion: string | null = null) {
  return readChiefOfStaffDashboardJournal({ stateDir, machineId, knownVersion });
}

describe('Chief of Staff dashboard journal', () => {
  it('includes current and archived records in coverage and keeps the recent status view', () => {
    fs.writeFileSync(path.join(root, `own.${CHIEF_OF_STAFF_RECORD_KIND}.1.jsonl`), row(1));
    fs.writeFileSync(path.join(root, `own.${CHIEF_OF_STAFF_RECORD_KIND}.jsonl`), row(2));
    const loaded = read();
    expect(loaded.unchanged).toBe(false);
    if (loaded.unchanged) throw new Error('first read must produce a snapshot');
    expect(loaded.version).toEqual(expect.any(String));
    expect(loaded.union.complete?.map(({ data }) => data.eventId)).toEqual([1, 2]);
    expect(loaded.union.recent.map(({ data }) => data.eventId)).toEqual([2]);
    expect(read(loaded.version)).toEqual({ unchanged: true });
  });

  it('rechecks changed bytes and keeps a partial archive out of coverage', () => {
    const current = path.join(root, `own.${CHIEF_OF_STAFF_RECORD_KIND}.jsonl`);
    fs.writeFileSync(current, row(1));
    const first = read();
    if (first.unchanged) throw new Error('first read must produce a snapshot');

    fs.appendFileSync(current, row(2));
    const second = read(first.version);
    if (second.unchanged) throw new Error('append must invalidate the snapshot');
    expect(second.union.complete?.map(({ data }) => data.eventId)).toEqual([1, 2]);

    fs.writeFileSync(path.join(root, `own.${CHIEF_OF_STAFF_RECORD_KIND}.10.jsonl`), 'corrupt\n');
    const partial = read(second.version);
    if (partial.unchanged) throw new Error('archive must invalidate the snapshot');
    expect(partial.version).toBeNull();
    expect(partial.union.complete).toBeNull();
    expect(partial.union.recent.map(({ data }) => data.eventId)).toEqual([2, 1]);
  });

  it('does not cache coverage when a file open fails despite identical metadata', () => {
    const peer = path.join(root, 'peers', `peer.a.${CHIEF_OF_STAFF_RECORD_KIND}.jsonl`);
    fs.writeFileSync(peer, row(1));
    const original = fs.openSync;
    const failed = vi.spyOn(fs, 'openSync').mockImplementation((...args) => {
      if (args[0] === peer) throw Object.assign(new Error('temporary I/O error'), { code: 'EIO' });
      return original(...args);
    });
    const partial = read();
    if (partial.unchanged) throw new Error('the first read must produce a snapshot');
    expect(partial.version).toBeNull();
    expect(partial.union.complete).toBeNull();

    failed.mockRestore();
    const recovered = read();
    if (recovered.unchanged) throw new Error('the failed view must not be reused');
    expect(recovered.version).toEqual(expect.any(String));
    expect(recovered.union.complete).toEqual([]);
  });

  it('refuses oversized selected journal input before loading it', () => {
    const peer = path.join(root, 'peers', `peer.${CHIEF_OF_STAFF_RECORD_KIND}.jsonl`);
    fs.writeFileSync(peer, '');
    fs.truncateSync(peer, 64 * 1024 * 1024 + 1);
    const open = vi.spyOn(fs, 'openSync');
    expect(() => read()).toThrow('dashboard journal coverage is unavailable');
    expect(open).not.toHaveBeenCalled();
  });

  it('ignores unrelated journal writes and checks new peer streams', () => {
    const first = read();
    if (first.unchanged) throw new Error('first read must produce a snapshot');
    fs.writeFileSync(path.join(root, 'own.project-momentum-record.jsonl'), row(3));
    expect(read(first.version)).toEqual({ unchanged: true });

    fs.writeFileSync(path.join(root, 'peers', `peer.a.${CHIEF_OF_STAFF_RECORD_KIND}.jsonl`), 'corrupt\n');
    const partial = read(first.version);
    if (partial.unchanged) throw new Error('new peer stream must invalidate the snapshot');
    expect(partial.union.complete).toBeNull();
  });
});
