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

describe('project history after rotation', () => {
  const archive = () => path.join(root, 'own.' + PROJECT_MOMENTUM_RECORD_KIND + '.10.jsonl');
  const current = () => path.join(root, 'own.' + PROJECT_MOMENTUM_RECORD_KIND + '.jsonl');
  const saved = () => path.join(stateDir, 'cache', 'project-history', 'own.snapshot');
  const { fstatSync, statSync } = fs; // as they are before a case replaces them
  const isSaved = (f: unknown) => f === saved() || (typeof f === 'number' && fstatSync(f).ino === statSync(saved()).ino);
  const project = (seq: number, key = 'telegram:42', recordKey = 'node') => JSON.stringify({
    seq, machine: machineId, kind: PROJECT_MOMENTUM_RECORD_KIND,
    data: { recordType: 'milestone-node', conversationKey: key, recordKey, op: 'put',
      writerRole: 'project-session', origin: machineId, hlc: { physical: seq, logical: 0, node: machineId },
      body: { conversationKey: key, nodeId: 'n', parentId: null, title: 'Review', result: 'Ready',
        check: { type: 'pr-merged', spec: '7' }, target: '2035-01-01T00:00:00Z', forecast: 'soon',
        status: 'active', confidence: 'medium', dependsOn: [] } },
  }) + '\n';
  function projects() {
    const result = readChiefOfStaffDashboardJournal({ stateDir, machineId, knownVersion: null, includeMomentum: true });
    if (result.unchanged) throw new Error('Expected a new reader');
    return result.union.momentumProjects;
  }

  const milestone = (seq: number) => project(seq, 'telegram:' + seq, 'node-' + seq);

  it('rejects a missing local prefix after snapshot damage and recovers when the archive returns', () => {
    const original = milestone(1) + milestone(2);
    const all = ['telegram:1', 'telegram:2', 'telegram:3'];
    fs.writeFileSync(archive(), original);
    fs.writeFileSync(current(), milestone(3));
    expect(projects()).toEqual(all);
    expect(projects()).toEqual(all);
    fs.writeFileSync(archive(), milestone(2));
    expect(projects()).toBeUndefined();
    fs.writeFileSync(saved(), 'torn');
    expect(projects()).toBeUndefined();
    expect(projects()).toBeUndefined();
    expect(fs.readFileSync(saved(), 'utf8')).toBe('torn');
    fs.writeFileSync(archive(), original);
    expect(projects()).toEqual(all);
    expect(projects()).toEqual(all);
  });

  it('never checkpoints a shortened first archive during bounded catch-up', () => {
    fs.writeFileSync(archive(), milestone(2));
    const later = archive().replace('.10.', '.11.');
    fs.writeFileSync(later, milestone(3));
    fs.writeFileSync(current(), milestone(4));
    const stat = vi.spyOn(fs, 'statSync').mockImplementation(new Proxy(statSync, {
      apply(target, receiver, args) {
        const info = Reflect.apply(target, receiver, args);
        if (args[0] === current() && !args[1]?.bigint) info.size = 128 * 1024 * 1024 - 1;
        return info;
      },
    }));
    expect(projects()).toBeUndefined();
    expect(fs.existsSync(saved())).toBe(false);
    stat.mockRestore();
    expect(projects()).toBeUndefined();
    fs.writeFileSync(archive(), milestone(1) + milestone(2));
    expect(projects()).toEqual(['telegram:1', 'telegram:2', 'telegram:3', 'telegram:4']);
  });

  it('withholds a lost current record until a rotation covers its sequence', () => {
    fs.writeFileSync(archive(), milestone(1) + milestone(2));
    fs.writeFileSync(current(), milestone(3));
    const all = ['telegram:1', 'telegram:2', 'telegram:3'];
    expect(projects()).toEqual(all);
    fs.renameSync(current(), current() + '.away');
    expect(projects()).toBeUndefined();
    expect(projects()).toBeUndefined();
    fs.renameSync(current() + '.away', archive().replace('.10.', '.11.'));
    expect(projects()).toEqual(all);
    fs.writeFileSync(current(), milestone(4));
    expect(projects()).toEqual([...all, 'telegram:4']);
    const cached = fs.readFileSync(saved());
    fs.appendFileSync(current(), milestone(5));
    expect(projects()).toEqual([...all, 'telegram:4', 'telegram:5']);
    expect(fs.readFileSync(saved())).toEqual(cached);
    fs.writeFileSync(current(), '');
    expect(projects()).toBeUndefined();
  });

  it('replays only the current file after restart and detects a missing archive', () => {
    fs.writeFileSync(archive(), project(1));
    expect(projects()).toEqual(['telegram:42']);
    fs.writeFileSync(current(), project(2, 'telegram:43'));
    const reads = vi.spyOn(fs, 'readFileSync');
    expect(projects()).toEqual(['telegram:42', 'telegram:43']);
    expect(reads.mock.calls.map(call => call[0])).not.toContain(archive());
    fs.renameSync(archive(), archive() + '.away');
    expect(projects()).toBeUndefined();
  });

  it('rebuilds a torn snapshot and refuses a corrupt replacement of its source', () => {
    fs.writeFileSync(archive(), project(1));
    expect(projects()).toEqual(['telegram:42']);
    fs.writeFileSync(saved(), 'interrupted');
    expect(projects()).toEqual(['telegram:42']);
    expect(fs.statSync(saved()).size).toBeGreaterThan(65);
    fs.writeFileSync(archive() + '.next', project(1, 'telegram:44'));
    fs.renameSync(archive() + '.next', archive());
    expect(projects()).toEqual(['telegram:44']);
    fs.writeFileSync(archive(), 'broken\n');
    expect(projects()).toBeUndefined();
  });

  it('does not certify a history with a sequence gap across rotation', () => {
    fs.writeFileSync(archive(), project(1));
    expect(projects()).toEqual(['telegram:42']);
    fs.writeFileSync(current(), project(3, 'telegram:43'));
    expect(projects()).toBeUndefined();
  });

  it('serves a covered archive when adding the current tail crosses the raw ceiling', () => {
    fs.writeFileSync(archive(), project(1).trimEnd().padEnd(8191) + '\n');
    expect(projects()).toEqual(['telegram:42']);
    fs.writeFileSync(current(), project(2, 'telegram:43'));
    const original = fs.statSync;
    let room = 4096;
    vi.spyOn(fs, 'statSync').mockImplementation(new Proxy(original, {
      apply(target, receiver, args) {
        const stat = Reflect.apply(target, receiver, args);
        if (args[0] === current() && !args[1]?.bigint) stat.size = 128 * 1024 * 1024 - room;
        return stat;
      },
    }));
    expect(projects()).toEqual(['telegram:42', 'telegram:43']);
    room = 1;
    expect(projects()).toBeUndefined();
  });

  it('keeps a rotated project visible across both historical size limits on disk', () => {
    const bytes = 8 * 1024 * 1024;
    const expected: string[] = [];
    for (let seq = 1; seq <= 17; seq++) {
      const key = 'telegram:' + (30 + seq);
      const closed = path.join(root, 'own.' + PROJECT_MOMENTUM_RECORD_KIND + '.' + seq + '.jsonl');
      fs.writeFileSync(closed, project(seq, key).trimEnd().padEnd(bytes - 1) + '\n');
      expected.push(key);
    }
    const reads = vi.spyOn(fs, 'readFileSync');
    for (let pass = 1; pass <= expected.length; pass++) {
      reads.mockClear();
      expect(projects()).toEqual(pass === expected.length ? expected : undefined);
      const names = reads.mock.calls.map(([name]) => String(name)).filter(f => f.includes(PROJECT_MOMENTUM_RECORD_KIND));
      expect(new Set(names).size).toBe(1);
      expect(names).toHaveLength(2);
    }
    reads.mockClear();
    expect(projects()).toEqual(expected);
    expect(reads.mock.calls.filter(([name]) => String(name).includes(PROJECT_MOMENTUM_RECORD_KIND))).toEqual([]);
  }, 60_000);

  it('keeps the previous checkpoint when syncing the next one fails', () => {
    fs.writeFileSync(archive(), project(1));
    projects();
    const prior = fs.readFileSync(saved());
    fs.writeFileSync(archive().replace('.10.', '.11.'), project(2, 'telegram:43'));
    const sync = vi.spyOn(fs, 'fsyncSync').mockImplementationOnce(() => { throw new Error('storage unavailable'); });
    expect(projects()).toEqual(['telegram:42', 'telegram:43']);
    expect(sync).toHaveBeenCalled();
    expect(fs.readdirSync(path.dirname(saved()))).toEqual(['own.snapshot']);
    expect(fs.readFileSync(saved())).toEqual(prior);
    expect(projects()).toEqual(['telegram:42', 'telegram:43']);
    expect(fs.readFileSync(saved())).not.toEqual(prior);
  });

  it('discards the unpublished file if rotation races publication', () => {
    fs.writeFileSync(archive(), project(1));
    const sync = fs.fsyncSync;
    vi.spyOn(fs, 'fsyncSync').mockImplementationOnce(fd => {
      sync(fd);
      fs.writeFileSync(current(), project(2, 'telegram:43'));
    });
    expect(projects()).toBeUndefined();
    expect(fs.readdirSync(path.dirname(saved()))).toEqual([]);
    expect(projects()).toEqual(['telegram:42', 'telegram:43']);
  });

  it('never lets a slow reader replace what another reader saved meanwhile', () => {
    fs.writeFileSync(archive(), milestone(1));
    const rename = fs.renameSync;
    let other: unknown = 'not asked';
    vi.spyOn(fs, 'renameSync').mockImplementationOnce((from, to) => {
      fs.writeFileSync(current(), milestone(2));
      other = projects();
      rename(from, to);
    });
    expect(projects()).toBeUndefined();
    expect(other).toBeUndefined();
    expect(projects()).toEqual(['telegram:1', 'telegram:2']);
    rename(current(), current() + '.away');
    expect(projects()).toBeUndefined();
  });

  it('reads again when another reader saved before this one could', () => {
    fs.writeFileSync(archive(), milestone(1));
    const sync = fs.fsyncSync;
    let other: unknown = 'not asked';
    vi.spyOn(fs, 'fsyncSync').mockImplementationOnce(fd => {
      sync(fd);
      fs.writeFileSync(current(), milestone(2));
      other = projects();
      fs.renameSync(current(), current() + '.away');
    });
    expect(projects()).toBeUndefined();
    expect(other).toEqual(['telegram:1', 'telegram:2']);
    expect(projects()).toBeUndefined();
    fs.renameSync(current() + '.away', current());
    expect(projects()).toEqual(['telegram:1', 'telegram:2']);
  });

  it('reads again when another reader saved while this one had nothing to save', () => {
    fs.writeFileSync(archive(), milestone(1));
    expect(projects()).toEqual(['telegram:1']);
    let other: unknown;
    const load = fs.readFileSync;
    vi.spyOn(fs, 'readFileSync').mockImplementation(new Proxy(load, {
      apply(target, receiver, args) {
        const result = Reflect.apply(target, receiver, args);
        if (other === undefined && isSaved(args[0])) {
          other = 'asked';
          fs.writeFileSync(current(), milestone(2));
          other = projects();
          fs.renameSync(current(), current() + '.away');
        }
        return result;
      },
    }));
    expect(projects()).toBeUndefined();
    expect(other).toEqual(['telegram:1', 'telegram:2']);
  });

  it('rebuilds an oversized damaged snapshot one closed file at a time', () => {
    fs.writeFileSync(archive(), project(1));
    expect(projects()).toEqual(['telegram:42']);
    expect(fs.existsSync(saved())).toBe(true);
    const fd = fs.openSync(saved(), 'r+');
    try { fs.writeSync(fd, Buffer.from('x'), 0, 1, 129 * 1024 * 1024); }
    finally { fs.closeSync(fd); }
    const later = archive().replace('.10.', '.11.');
    fs.writeFileSync(later, project(2, 'telegram:43'));
    // Leave room for retained records and one raw archive, never both archives.
    const original = fs.statSync;
    vi.spyOn(fs, 'statSync').mockImplementation(new Proxy(original, {
      apply(target, receiver, args) {
        const stat = Reflect.apply(target, receiver, args);
        if (args[0] === current() && !args[1]?.bigint) stat.size = 128 * 1024 * 1024 - 8192;
        return stat;
      },
    }));
    fs.writeFileSync(current(), project(3, 'telegram:44'));
    for (const [file, seq] of [[archive(), 1], [later, 2]] as const) {
      fs.writeFileSync(file, project(seq, 'telegram:' + (41 + seq)).trimEnd().padEnd(6143) + '\n');
    }
    const readFile = fs.readFileSync;
    let savedReads = 0;
    const reads = vi.spyOn(fs, 'readFileSync').mockImplementation(new Proxy(readFile, {
      apply(target, receiver, args) {
        if (isSaved(args[0])) savedReads++;
        return Reflect.apply(target, receiver, args);
      },
    }));
    expect(projects()).toBeUndefined();
    expect(savedReads).toBe(0);
    expect(reads.mock.calls.map(([f]) => f)).not.toContain(later);
    expect(fs.statSync(saved()).size).toBeLessThan(2048);
    expect(projects()).toEqual(['telegram:42', 'telegram:43', 'telegram:44']);
  });

  it('keeps a changed archive range while catching up another archive first', () => {
    const later = archive().replace('.10.', '.11.');
    fs.writeFileSync(archive(), project(1, 'telegram:41'));
    fs.writeFileSync(later, project(2) + project(3, 'telegram:43'));
    expect(projects()).toEqual(['telegram:41', 'telegram:42', 'telegram:43']);
    fs.writeFileSync(archive(), project(1, 'telegram:41').trimEnd().padEnd(8191) + '\n');
    fs.writeFileSync(later, project(2));
    fs.writeFileSync(current(), '');
    const original = fs.statSync;
    const stat = vi.spyOn(fs, 'statSync').mockImplementation(new Proxy(original, {
      apply(target, receiver, args) {
        const info = Reflect.apply(target, receiver, args);
        if (args[0] === current() && !args[1]?.bigint) info.size = 128 * 1024 * 1024 - 4096;
        return info;
      },
    }));
    expect(projects()).toBeUndefined();
    // A second over-budget pass now reaches the truncated archive itself.
    fs.writeFileSync(later, project(2).trimEnd().padEnd(8191) + '\n');
    expect(projects()).toBeUndefined();
    stat.mockRestore();
    const reads = vi.spyOn(fs, 'readFileSync');
    expect(projects()).toBeUndefined();
    expect(reads.mock.calls.map(([f]) => f)).not.toContain(archive());
    expect(projects()).toBeUndefined();
    fs.writeFileSync(later, project(2) + project(3, 'telegram:43'));
    expect(projects()).toEqual(['telegram:41', 'telegram:42', 'telegram:43']);
  });

  it.each(['openSync', 'fstatSync', 'readFileSync'] as const)('keeps a known range when %s fails once on the snapshot', (call) => {
    fs.writeFileSync(archive(), project(1) + project(2, 'telegram:43'));
    expect(projects()).toEqual(['telegram:42', 'telegram:43']);
    const prior = fs.readFileSync(saved());
    fs.writeFileSync(archive(), project(2, 'telegram:43'));
    let failures = 0;
    const original = fs[call] as (...args: unknown[]) => unknown;
    const failing = vi.spyOn(fs, call).mockImplementation(new Proxy(original, {
      apply(target, receiver, args) {
        if (!failures && isSaved(args[0])) {
          failures++;
          throw Object.assign(new Error('temporary I/O error'), { code: 'EIO' });
        }
        return Reflect.apply(target, receiver, args);
      },
    }) as never);
    expect(projects()).toBeUndefined();
    expect(failures).toBe(1);
    failing.mockRestore();
    expect(fs.readFileSync(saved())).toEqual(prior);
    expect(projects()).toBeUndefined();
    fs.writeFileSync(archive(), project(1) + project(2, 'telegram:43'));
    expect(projects()).toEqual(['telegram:42', 'telegram:43']);
  });

  it('rejects an archive replaced during snapshot replay', () => {
    fs.writeFileSync(archive(), project(1));
    projects();
    const readFile = fs.readFileSync;
    vi.spyOn(fs, 'readFileSync').mockImplementation(new Proxy(readFile, {
      apply(target, receiver, args) {
        const result = Reflect.apply(target, receiver, args);
        if (isSaved(args[0])) {
          fs.writeFileSync(archive() + '.next', project(1, 'telegram:44'));
          fs.renameSync(archive() + '.next', archive());
        }
        return result;
      },
    }));
    expect(projects()).toBeUndefined();
  });
});
