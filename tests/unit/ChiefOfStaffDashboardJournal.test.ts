import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHIEF_OF_STAFF_RECORD_KIND } from '../../src/core/ChiefOfStaffStore.js';
import { readChiefOfStaffDashboardJournal } from '../../src/core/ChiefOfStaffDashboardJournal.js';
import { PROJECT_MOMENTUM_RECORD_KIND } from '../../src/core/ProjectMomentumRecords.js';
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

  it('counts local and peer project files together at the 128 MiB boundary', () => {
    const own = path.join(root, `own.${PROJECT_MOMENTUM_RECORD_KIND}.jsonl`);
    const peer = path.join(root, 'peers', `other.${PROJECT_MOMENTUM_RECORD_KIND}.jsonl`);
    fs.writeFileSync(own, '');
    fs.writeFileSync(peer, '\n');
    const stat = new Proxy(fs.statSync, {
      apply(target, receiver, args) {
        const result = Reflect.apply(target, receiver, args);
        if (args[0] === own) result.size = 128 * 1024 * 1024 - 1;
        return result;
      },
    });
    vi.spyOn(fs, 'statSync').mockImplementation(stat);
    const projects = () => {
      const result = readChiefOfStaffDashboardJournal({ stateDir, machineId, knownVersion: null, includeMomentum: true });
      if (result.unchanged) throw new Error('expected a fresh snapshot');
      return result.union.momentumProjects;
    };
    expect(projects()).toEqual([]);
    fs.appendFileSync(peer, '\n');
    expect(projects()).toBeUndefined();
  });

  it('hands on what Momentum found for each project, and nothing when that journal is not whole', () => {
    const at = Date.now() - 60_000;
    const line = (seq: number, recordType: string, key: string, body: Record<string, unknown>) => JSON.stringify({
      seq, kind: PROJECT_MOMENTUM_RECORD_KIND, machine: machineId,
      data: { recordType, writerRole: recordType === 'momentum-freshness' ? 'server' : 'project-session', conversationKey: key, body, recordKey: `${recordType}:${seq}`, hlc: { physical: at + seq, logical: 0, node: machineId }, op: 'put', origin: machineId },
    }) + '\n';
    const step = (seq: number, key: string, title: string) => line(seq, 'milestone-node', key, { conversationKey: key, nodeId: 'n1', parentId: 'root', title, result: 'r', check: { type: 'command', spec: '["npx","vitest"]', artifact: 'a.ts' }, target: '2030-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] });
    const file = path.join(root, `own.${PROJECT_MOMENTUM_RECORD_KIND}.jsonl`);
    fs.writeFileSync(file, step(1, 'telegram:901', 'Review sample') + step(2, 'telegram:902', 'Other sample') + step(3, 'telegram:903', 'Never assessed')
      + line(4, 'momentum-freshness', 'telegram:901', { conversationKey: 'telegram:901', at, verdict: 'stalled', stalledNodes: ['n1'] })
      + line(5, 'momentum-freshness', 'telegram:902', { conversationKey: 'telegram:902', at, verdict: 'progress', stalledNodes: [] }));
    const all = () => readChiefOfStaffDashboardJournal({ stateDir, machineId, knownVersion: null, includeMomentum: true });
    const loaded = all();
    if (loaded.unchanged) throw new Error('first read must produce a snapshot');
    expect([...loaded.union.momentumProjects ?? []].sort()).toEqual(['telegram:901', 'telegram:902', 'telegram:903']);
    expect(loaded.union.momentumObservations?.['telegram:901']).toMatchObject({ at, state: 'stalled' });
    expect(loaded.union.momentumObservations?.['telegram:901']?.reason).toBe('');
    expect(loaded.union.momentumObservations?.['telegram:902']).toMatchObject({ at, state: 'other' });
    expect(loaded.union.momentumObservations).not.toHaveProperty(['telegram:903']);

    fs.writeFileSync(path.join(root, `own.${PROJECT_MOMENTUM_RECORD_KIND}.10.jsonl`), 'corrupt\n');
    const partial = all();
    if (partial.unchanged) throw new Error('archive must invalidate the snapshot');
    expect([partial.union.momentumProjects, partial.union.momentumObservations]).toEqual([undefined, undefined]);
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

it('carries a project observation from the complete worker journal without sending its reason', () => {
  const key = 'telegram:20123';
  const at = Date.now();
  const records = [
    { recordType: 'milestone-node', writerRole: 'project-session', body: {
      conversationKey: key, nodeId: 'review', parentId: null, title: 'Private review', result: 'Published',
      check: { type: 'pr-merged', spec: '7' }, target: new Date(at + 86400000).toISOString(),
      forecast: 'soon', status: 'active', confidence: 'medium', dependsOn: [],
    } },
    { recordType: 'momentum-freshness', writerRole: 'server', body: { at, verdict: 'stalled', stalledNodes: [] } },
  ];
  fs.writeFileSync(path.join(root, 'own.' + CHIEF_OF_STAFF_RECORD_KIND + '.jsonl'), row(1));
  fs.writeFileSync(path.join(root, 'own.' + PROJECT_MOMENTUM_RECORD_KIND + '.jsonl'), records.map((record, i) => JSON.stringify({
    seq: i + 1, kind: PROJECT_MOMENTUM_RECORD_KIND, machine: machineId,
    data: { ...record, conversationKey: key, recordKey: 'entry' + i, hlc: { physical: at + i, logical: 0, node: machineId }, op: 'put', origin: machineId },
  }) + '\n').join(''));
  const result = readChiefOfStaffDashboardJournal({ stateDir, machineId, knownVersion: null, includeMomentum: true });
  if (result.unchanged) throw new Error('Expected a fresh read');
  expect(result.union.momentumObservations?.[key]).toEqual({ state: 'waiting', at, reason: '' });
  expect(result.union.localCount).toBe(1);
});
