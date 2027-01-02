import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createListReads, readListMomentum, withProjectListHistory } from '../../src/server/projectListMomentum.js';
import { latestAssessment, latestFreshness } from '../../src/core/MomentumCaptureService.js';
import { latestHeartbeat } from '../../src/core/MomentumStopgapBridge.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal, type JournalFs } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { createMomentumUnionReader } from '../../src/core/ProjectMomentumUnion.js';
import {
  PROJECT_MOMENTUM_KIND_REGISTRATION as project, buildMomentumRecordData, momentumRecordKey,
} from '../../src/core/ProjectMomentumRecords.js';

const self = 'm_' + 'a'.repeat(32);
const peer = 'm_' + 'b'.repeat(32);
const key = 'telegram:42';
let root: string;
let dir: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'momentum-archive-'));
  dir = path.join(root, 'state', 'coherence-journal');
  fs.mkdirSync(path.join(dir, 'peers'), { recursive: true });
});
afterEach(() => SafeFsExecutor.safeRmSync(root, {
  recursive: true, force: true, operation: 'tests/unit/project-momentum-archive-reads.test.ts',
}));

function file(machine: string, end?: number) {
  return path.join(dir, machine === self ? '' : 'peers', machine + '.' + project.kind + (end ? '.' + end : '') + '.jsonl');
}

function line(seq: number, machine = peer, waitId = 'review', time = seq) {
  const physical = Date.UTC(2024, 0, 1) + time;
  const data = buildMomentumRecordData({
    type: 'wait-judgment', conversationKey: key, writerRole: 'judge',
    recordKey: momentumRecordKey('wait-judgment', key, [waitId, 'judge']),
    body: { waitId, waitRevision: 'v' + seq, dispositions: { task: 'blocks' } },
  })({ physical, logical: 0, node: machine }, machine);
  return JSON.stringify({ seq, machine, ts: new Date(physical).toISOString(), kind: project.kind, data }) + '\n';
}

function setup(onRead?: () => void) {
  const registry = new ReplicatedKindRegistry();
  registry.register(project);
  const reads: string[] = [];
  const io = { ...fs } as unknown as JournalFs;
  io.openSync = ((...args: Parameters<typeof fs.openSync>) => {
    reads.push(String(args[0]));
    onRead?.();
    return fs.openSync(...args);
  }) as JournalFs['openSync'];
  io.readFileSync = ((f: string, encoding: 'utf8') => {
    reads.push(f);
    return fs.readFileSync(f, encoding);
  }) as JournalFs['readFileSync'];
  const journal = new CoherenceJournal({ stateDir: root, machineId: self, fsImpl: io });
  const peers = new ReplicatedPeerStreamReader({ stateDir: root, registry, selfMachineId: self, fsImpl: io });
  const read = createMomentumUnionReader({
    journal: { flush() {}, readKindComplete: () => journal.readKindComplete('project-momentum-record') },
    peers, selfMachineId: self,
  });
  return { read, reads, journal };
}

describe('project journal archive reads', () => {
  it('reads no unchanged peer file above 32 MiB and only the current file after an append', () => {
    for (let i = 1; i <= 4; i++) {
      fs.writeFileSync(file(peer, i), line(i).trimEnd().padEnd(8 * 1024 * 1024 - 1) + '\n');
    }
    fs.writeFileSync(file(peer), line(5, peer, 'second'));
    const { read, reads } = setup();
    const cold = read();
    expect(cold.complete).toBe(true);
    expect(cold.entries).toHaveLength(2);
    reads.length = 0;
    expect(read()).toEqual(cold);
    expect(reads).toEqual([]);
    fs.appendFileSync(file(peer), line(6));
    expect(read().entries.map(e => (e.data.body as { waitRevision: string }).waitRevision)).toContain('v6');
    expect(reads).toEqual([file(peer)]);
  }, 20000);

  it('keeps all local rows in order after an append without rereading the archive', () => {
    fs.writeFileSync(file(self, 2), line(1, self) + line(2, self));
    fs.writeFileSync(file(self), line(3, self));
    const { read, reads, journal } = setup();
    expect(read().entries).toHaveLength(3);
    reads.length = 0;
    expect(read().entries).toHaveLength(3);
    expect(reads).toEqual([]);
    fs.appendFileSync(file(self), line(4, self));
    const warm = read();
    expect(warm).toEqual(setup().read());
    expect(warm.entries).toHaveLength(4);
    expect(reads).toEqual([file(self)]);
    expect(journal.readKindComplete('project-momentum-record', 1).complete).toBe(false);
    fs.writeFileSync(file(self, 2), 'broken\n');
    expect(read().complete).toBe(false);
  });

  it('reuses the current peer file while noticing archive replacement, corruption and repair', () => {
    const part = file(peer, 1);
    fs.writeFileSync(part, line(1));
    fs.writeFileSync(file(peer), line(2, peer, 'second'));
    const { read, reads } = setup();
    expect(read().complete).toBe(true);
    reads.length = 0;
    fs.writeFileSync(part + '.new', line(3));
    fs.renameSync(part + '.new', part);
    expect(read()).toEqual(setup().read());
    expect(reads).toEqual([part]);
    fs.writeFileSync(part, 'broken\n');
    expect(read()).toMatchObject({ complete: false, reason: 'peer-stream-incomplete' });
    expect(read().complete).toBe(false);
    fs.writeFileSync(part, line(1));
    expect(read().complete).toBe(true);
    fs.renameSync(file(peer), file(peer, 2));
    fs.writeFileSync(file(peer), line(3, peer, 'third'));
    expect(read().entries).toHaveLength(3);
    fs.appendFileSync(file(peer), 'broken\n');
    expect(read().complete).toBe(false);
  });

  it('refuses a peer archive replaced during the read even when the name stays the same', () => {
    const part = file(peer, 1);
    fs.writeFileSync(part, line(1));
    fs.writeFileSync(file(peer), line(2));
    let changed = false;
    const { read } = setup(() => {
      if (changed) return;
      changed = true;
      fs.writeFileSync(part + '.new', line(3));
      fs.renameSync(part + '.new', part);
    });
    expect(read().complete).toBe(false);
    expect(read()).toEqual(setup().read());
  });
});

function render() {
  const source = setup();
  const reader = withProjectListHistory(source.read, root, self, () => source.journal.flush({ wait: false }));
  return createListReads().run(() => ({ view: readListMomentum(reader), full: reader() }));
}

it('keeps the exact later assessment after delivery while direct reads retain every row', () => {
  const fresh = (seq: number, at: number, extra: object = {}) => JSON.stringify({
    seq, machine: self, kind: project.kind,
    data: { recordType: 'momentum-freshness', conversationKey: key, writerRole: 'server',
      recordKey: 'momentum-freshness:sample', origin: self, op: 'put', hlc: { physical: at, logical: 0, node: self },
      body: { at, verdict: 'stalled', nextAssessmentAt: at + 50, turnRef: 'turn-' + seq, captureMachineId: self,
        turnSeq: seq, eventId: 'event-' + seq, receiptScan: 'written', assessment: { at, first: 1, count: seq, owner: false, chief: false }, ...extra } },
  }) + '\n';
  const event = (seq: number, type: string, body: object) => JSON.stringify({
    seq, machine: self, kind: project.kind, data: { recordType: type, conversationKey: 'momentum:agent',
      writerRole: 'server', recordKey: type, origin: self, op: 'put', hlc: { physical: seq, logical: 0, node: self }, body },
  }) + '\n';
  fs.writeFileSync(file(self, 4), fresh(1, 10) + fresh(2, 5) + fresh(3, 20, { fingerprints: {} })
    + event(4, 'wake-intent', { phase: 'sent' }));
  expect(render().view.complete).toBe(true);
  fs.writeFileSync(file(self), fresh(5, 30) + fresh(6, 30, { fingerprints: {} })
    + fresh(7, 25, { receiptScan: 'unknown' }) + event(8, 'momentum-state', { kind: 'heartbeat', passComplete: false })
    + event(9, 'momentum-state', { kind: 'heartbeat', passComplete: true })
    + event(10, 'momentum-state', { kind: 'heartbeat', passComplete: false }));
  fs.renameSync(file(self), file(self, 10));
  render();
  const { view, full } = render();
  expect(view.complete && full.complete).toBe(true);
  expect(full.entries).toHaveLength(10);
  expect(view.entries).toEqual(full.entries.filter((_, index) => index !== 5 && index !== 8));
  expect(latestFreshness(view.entries, key)).toEqual(latestFreshness(full.entries, key));
  expect(latestFreshness(view.entries, key)).not.toHaveProperty('fingerprints');
  expect(latestAssessment(view.entries, key)).toEqual(latestAssessment(full.entries, key));
  expect(latestHeartbeat(view.entries)).toEqual(latestHeartbeat(full.entries));
});

it('preserves the first equal peer clock and sees late replicas after restart', () => {
  fs.writeFileSync(file(peer, 3), line(1, peer, 'review', 7) + line(2, peer, 'review', 7) + line(3, peer, 'review', 7));
  render();
  fs.writeFileSync(file(peer), line(4, peer, 'another'));
  const { view, full } = render();
  expect(view.complete).toBe(true);
  expect(view.entries).toEqual(full.entries);
  expect(view.entries.map(e => (e.data.body as { waitRevision: string }).waitRevision)).toContain('v3');
});

it('detects a vanished peer stream even when the local sequence advances', () => {
  fs.writeFileSync(file(self), line(1, self));
  fs.writeFileSync(file(peer), line(1, peer));
  expect(render().view.complete).toBe(true);
  fs.appendFileSync(file(self), line(2, self));
  fs.renameSync(file(peer), file(peer) + '.away');
  expect(render().view.complete).toBe(false);
  fs.renameSync(file(peer) + '.away', file(peer, 1));
  expect(render().view.complete).toBe(true);
});
