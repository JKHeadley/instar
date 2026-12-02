/**
 * The project roster daily record writer and its independent cross-check (docs/specs/project-roster-shadow-inventory.md):
 * off by default, one run per UTC date plus one retry after an incomplete run, a marker that survives a restart, previousRunDate and
 * previousWriteFailed, rotation, and a comparator verdict only when both sources were current.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ProjectRosterJournal, rosterHistoryPath, rosterHistoryFiles, readRosterHistorySnapshot } from '../../src/core/projectRosterJournal.js';
import { readHistory, parseHistory, HISTORY_FORMAT_VERSION } from '../../src/core/projectRosterHistory.js';
import { readLocalRosterInventory } from '../../src/core/projectRosterLocal.js';
import { compareRosterInventory } from '../../src/core/projectRosterCompare.js';
import { buildRosterInventory, type RegistryProject, type RosterBinding } from '../../src/core/projectRosterInventory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'project-roster-journal-test' }); });

const projects: RegistryProject[] = [{ id: 'a', status: 'active', telegramTopicId: '1', version: 1, title: 'A' }, { id: 'b', status: 'active', telegramTopicId: '2', version: 1, title: 'B' }];
const bindings: RosterBinding[] = [{ conversationKey: 'telegram:1', initiativeId: 'a', bindingHlc: null, goal: 'g' }, { conversationKey: 'telegram:3', initiativeId: null, bindingHlc: null, goal: 'g' }];

function setup(opts: { enabled?: boolean; rosterFails?: boolean; rotateBytes?: number } = {}) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roster-journal-'));
  dirs.push(stateDir);
  let now = new Date('2026-11-29T08:00:00Z');
  const read = () => readLocalRosterInventory({
    tracker: { list: () => projects.map((p) => ({ ...p, telegramTopicId: p.telegramTopicId as string, title: p.title as string })), readStatus: () => ({ store: 'json', loadError: null, dropped: 0 }) },
    loop: { rosterBindingsComplete: () => (opts.rosterFails ? null : bindings) },
    selfId: 'm_a', holder: 'm_a', epoch: 4, holdsHere: true, now: () => now,
  });
  const make = () => new ProjectRosterJournal({ stateDir, enabled: () => opts.enabled ?? true, machineId: () => 'm_a', epoch: () => 4, read, now: () => now, rotateBytes: opts.rotateBytes });
  return { stateDir, make, setNow: (d: string) => { now = new Date(d); } };
}

describe('ProjectRosterJournal', () => {
  it('writes nothing while switched off', () => {
    const { make, stateDir } = setup({ enabled: false });
    expect(make().record()).toBe('off');
    expect(fs.existsSync(rosterHistoryPath(stateDir))).toBe(false);
  });

  it('records at most one run per UTC date, and the next date names the previous one', () => {
    const { make, setNow, stateDir } = setup();
    const j = make();
    expect(j.record()).toBe('recorded');
    setNow('2026-11-29T20:00:00Z');
    expect(j.record()).toBe('already-recorded');
    setNow('2026-11-30T00:30:00Z');
    expect(j.record()).toBe('recorded');
    const { lines } = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8'));
    expect(lines.map((l) => [l.date, l.seq, l.previousRunDate])).toEqual([['2026-11-29', 1, null], ['2026-11-30', 2, '2026-11-29']]);
    expect(lines[0]).toMatchObject({ writerMachine: 'm_a', writerEpoch: 4, registryMachine: 'm_a', complete: true, comparator: { match: true, mismatches: 0 } });
  });

  it('after a restart, the marker is rebuilt from the file, so the same date is not written twice', () => {
    const { make, setNow, stateDir } = setup();
    expect(make().record()).toBe('recorded');
    expect(make().record()).toBe('already-recorded');
    setNow('2026-11-30T08:00:00Z');
    expect(make().record()).toBe('recorded');
    const { lines } = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8'));
    expect(lines[1]).toMatchObject({ seq: 2, previousRunDate: '2026-11-29' });
  });

  it('the same writer marks the run after a failure with previousWriteFailed', () => {
    const { stateDir, make } = setup();
    let fail = true;
    const logs: string[] = [];
    const good = setup();
    const goodRead = () => readLocalRosterInventory({
      tracker: { list: () => projects.map((p) => ({ ...p, telegramTopicId: p.telegramTopicId as string, title: p.title as string })), readStatus: () => ({ store: 'json', loadError: null, dropped: 0 }) },
      loop: { rosterBindingsComplete: () => bindings }, selfId: 'm_a', holder: 'm_a', epoch: 4, holdsHere: true,
    });
    void make; void good;
    const j = new ProjectRosterJournal({ stateDir, enabled: () => true, machineId: () => 'm_a', epoch: () => 4, read: () => { if (fail) throw new Error('boom'); return goodRead(); }, log: (m) => logs.push(m) });
    expect(j.record()).toBe('write-failed');
    expect(logs.some((m) => m.includes('not recorded'))).toBe(true);
    fail = false;
    expect(j.record()).toBe('recorded');
    const { lines } = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8'));
    expect(lines[0].previousWriteFailed).toBe(true);
  });

  it('a real append failure is reported, and the next successful run carries previousWriteFailed', () => {
    const { make, stateDir } = setup();
    fs.mkdirSync(rosterHistoryPath(stateDir), { recursive: true }); // a directory where the file should be: the append fails
    const j = make();
    expect(j.record()).toBe('write-failed');
    SafeFsExecutor.safeRmdirSync(rosterHistoryPath(stateDir), { operation: 'project-roster-journal-test' });
    expect(j.record()).toBe('recorded');
    const { lines } = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8'));
    expect(lines[0].previousWriteFailed).toBe(true);
  });

  it('due() is true only when switched on and today has no run', () => {
    const { make } = setup();
    const j = make();
    expect(j.due()).toBe(true);
    j.record();
    expect(j.due()).toBe(false);
    expect(setup({ enabled: false }).make().due()).toBe(false);
  });

  it('after a torn last line, a restart retries the date, flags the earlier failure, and never joins the torn line', () => {
    const { make, stateDir } = setup();
    fs.mkdirSync(path.dirname(rosterHistoryPath(stateDir)), { recursive: true });
    fs.writeFileSync(rosterHistoryPath(stateDir), '{"v":1,"runId":"torn","chunkIndex":0,"chunkCount":2'); // a crash mid-append
    const j = make();
    expect(j.due()).toBe(true);
    expect(j.record()).toBe('recorded');
    const r = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8'));
    expect(r.malformed).toBe(1);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].previousWriteFailed).toBe(true);
  });

  it('right after a rotation, a restart rebuilds the marker from the newest archive', () => {
    const { make, stateDir } = setup();
    expect(make().record()).toBe('recorded');
    fs.renameSync(rosterHistoryPath(stateDir), `${rosterHistoryPath(stateDir)}.1`);
    fs.writeFileSync(rosterHistoryPath(stateDir), '');
    expect(make().due()).toBe(false);
  });

  it('an incomplete first run allows one retry the same day, and no more', () => {
    let fail = true;
    const { stateDir } = setup();
    let now = new Date('2026-11-28T08:00:00Z');
    const read = () => readLocalRosterInventory({
      tracker: { list: () => projects.map((p) => ({ ...p, telegramTopicId: p.telegramTopicId as string, title: p.title as string })), readStatus: () => ({ store: 'json', loadError: null, dropped: 0 }) },
      loop: { rosterBindingsComplete: () => (fail ? null : bindings) }, selfId: 'm_a', holder: 'm_a', epoch: 4, holdsHere: true, now: () => now,
    });
    const make = () => new ProjectRosterJournal({ stateDir, enabled: () => true, machineId: () => 'm_a', epoch: () => 4, read, now: () => now });
    fail = false; expect(make().record()).toBe('recorded'); // 28 Nov, complete
    now = new Date('2026-11-29T08:00:00Z'); fail = true;
    const j = make();
    expect(j.record()).toBe('recorded'); // 29 Nov, incomplete
    expect(j.due()).toBe(true);
    expect(make().due()).toBe(true); // also after a restart
    now = new Date('2026-11-29T09:00:00Z');
    expect(j.record()).toBe('recorded'); // the one retry, still incomplete
    expect(j.due()).toBe(false);
    expect(j.record()).toBe('already-recorded');
    const lines = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8')).lines;
    expect(lines.map((l) => [l.date, l.complete, l.previousRunDate])).toEqual([['2026-11-28', true, null], ['2026-11-29', false, '2026-11-28'], ['2026-11-29', false, '2026-11-28']]);
  });

  it('a complete retry the same day wins under the winner rule, and ends the day', () => {
    let fail = true;
    const { stateDir } = setup();
    const now = new Date('2026-11-29T08:00:00Z');
    const read = () => readLocalRosterInventory({
      tracker: { list: () => projects.map((p) => ({ ...p, telegramTopicId: p.telegramTopicId as string, title: p.title as string })), readStatus: () => ({ store: 'json', loadError: null, dropped: 0 }) },
      loop: { rosterBindingsComplete: () => (fail ? null : bindings) }, selfId: 'm_a', holder: 'm_a', epoch: 4, holdsHere: true, now: () => now,
    });
    const j = new ProjectRosterJournal({ stateDir, enabled: () => true, machineId: () => 'm_a', epoch: () => 4, read, now: () => now });
    expect(j.record()).toBe('recorded');
    fail = false;
    expect(j.record()).toBe('recorded');
    expect(j.due()).toBe(false);
    const h = readHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8'));
    expect(h.winners).toHaveLength(1);
    expect(h.winners[0].complete).toBe(true);
  });

  it('a rotation between the first run and the retry still counts both, and keeps the day before', () => {
    let fail = false;
    const { stateDir } = setup();
    let now = new Date('2026-11-28T08:00:00Z');
    const read = () => readLocalRosterInventory({
      tracker: { list: () => projects.map((p) => ({ ...p, telegramTopicId: p.telegramTopicId as string, title: p.title as string })), readStatus: () => ({ store: 'json', loadError: null, dropped: 0 }) },
      loop: { rosterBindingsComplete: () => (fail ? null : bindings) }, selfId: 'm_a', holder: 'm_a', epoch: 4, holdsHere: true, now: () => now,
    });
    const make = (rotateBytes?: number) => new ProjectRosterJournal({ stateDir, enabled: () => true, machineId: () => 'm_a', epoch: () => 4, read, now: () => now, rotateBytes });
    expect(make().record()).toBe('recorded'); // 28 Nov, complete
    now = new Date('2026-11-29T08:00:00Z'); fail = true;
    expect(make().record()).toBe('recorded'); // 29 Nov, incomplete
    now = new Date('2026-11-29T09:00:00Z');
    expect(make(1).record()).toBe('recorded'); // the retry, written after a rotation: the first run is now in .1
    expect(make().due()).toBe(false); // after a restart both runs of the 29th are counted
    const cur = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8')).lines;
    expect(cur[cur.length - 1]).toMatchObject({ date: '2026-11-29', previousRunDate: '2026-11-28' });
  });

  it('with the roster failed, the run is incomplete and the comparator does not run', () => {
    const { make, stateDir } = setup({ rosterFails: true });
    expect(make().record()).toBe('recorded');
    const { lines } = parseHistory(fs.readFileSync(rosterHistoryPath(stateDir), 'utf8'));
    expect(lines[0]).toMatchObject({ complete: false, comparator: null });
  });

  it('rotates at the size limit and the reader sees every file', () => {
    const { make, setNow, stateDir } = setup({ rotateBytes: 200 });
    for (let d = 1; d <= 7; d++) { setNow(`2026-12-0${d}T08:00:00Z`); expect(make().record()).toBe('recorded'); }
    const files = rosterHistoryFiles(stateDir);
    expect(files.length).toBe(5); // the current file and four archives
    const text = files.map((f) => fs.readFileSync(f, 'utf8')).join('');
    expect(readHistory(text).winners.length).toBe(5); // the oldest two runs were rotated away
  });
});

describe('readRosterHistorySnapshot', () => {
  it('a quiet read returns every file once, and is stable', () => {
    const { make, setNow, stateDir } = setup({ rotateBytes: 200 });
    for (let d = 1; d <= 3; d++) { setNow(`2026-12-0${d}T08:00:00Z`); make().record(); }
    const snap = readRosterHistorySnapshot(stateDir);
    expect(snap).toMatchObject({ unstable: false, unreadableFiles: 0 });
    expect(readHistory(snap.text).winners.length).toBe(3);
  });

  it('a rotation during the read is retried, so no run is lost or counted twice', () => {
    const { make, setNow, stateDir } = setup({ rotateBytes: 200 });
    for (let d = 1; d <= 2; d++) { setNow(`2026-12-0${d}T08:00:00Z`); make().record(); }
    const real = fs.readFileSync;
    let rotated = false;
    const spy = vi.spyOn(fs, 'readFileSync').mockImplementation(((file: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
      const out = (real as (...a: unknown[]) => unknown)(file, ...rest);
      // The first archive read is followed by the writer rotating, before the current file is read.
      if (!rotated && String(file).endsWith('.1')) { rotated = true; setNow('2026-12-03T08:00:00Z'); make().record(); }
      return out;
    }) as typeof fs.readFileSync);
    try {
      const snap = readRosterHistorySnapshot(stateDir);
      expect(rotated).toBe(true);
      expect(snap.unstable).toBe(false);
      const h = readHistory(snap.text);
      expect(h.winners.map((w) => w.date).sort()).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    } finally { spy.mockRestore(); }
  });

  it('a file that keeps changing through both attempts is reported unstable', () => {
    const { make, setNow, stateDir } = setup({ rotateBytes: 200 });
    setNow('2026-12-01T08:00:00Z'); make().record();
    const real = fs.readFileSync;
    let day = 2; let busy = false;
    const spy = vi.spyOn(fs, 'readFileSync').mockImplementation(((file: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
      const out = (real as (...a: unknown[]) => unknown)(file, ...rest);
      // The writer's own reads go through the same function; only the snapshot's reads trigger a write.
      if (!busy && day < 9) { busy = true; try { setNow(`2026-12-0${day++}T08:00:00Z`); make().record(); } finally { busy = false; } }
      return out;
    }) as typeof fs.readFileSync);
    try { expect(readRosterHistorySnapshot(stateDir).unstable).toBe(true); } finally { spy.mockRestore(); }
  });
});

describe('compareRosterInventory (independent join)', () => {
  const rowsFor = (p: RegistryProject[], b: RosterBinding[]) => buildRosterInventory({ registry: { state: 'current', projects: p }, roster: { state: 'current', bindings: b } }).rows;

  it('reports a conflict row that lost a project, and counts what it left out', () => {
    const p: RegistryProject[] = [{ id: 'c', status: 'active', telegramTopicId: '5', version: 1 }, { id: 'd', status: 'active', telegramTopicId: '5', version: 1 }, { id: 'odd', status: 'mystery', telegramTopicId: '9', version: 1 }];
    const rows = rowsFor(p, []);
    const cut = rows.map((r) => (r.class === 'conflict' ? { ...r, projects: r.projects.slice(0, 1) } : r));
    expect(compareRosterInventory(p, [], cut)).toMatchObject({ match: false, mismatches: 1 });
    expect(compareRosterInventory(p, [], rows)).toMatchObject({ match: true, skipped: 1 });
  });

  it('checks non-Telegram bindings and projects with no conversation too', () => {
    const p: RegistryProject[] = [{ id: 'lone', status: 'active', version: 1 }];
    const b: RosterBinding[] = [{ conversationKey: 'slack:C1', initiativeId: null, bindingHlc: null, goal: 'g' }];
    const rows = rowsFor(p, b);
    expect(compareRosterInventory(p, b, rows)).toMatchObject({ match: true, compared: 2 });
    expect(compareRosterInventory(p, b, rows.filter((r) => r.class !== 'not-comparable')).match).toBe(false);
    // A duplicated row, or a project attached to a not-comparable row, is a mismatch.
    expect(compareRosterInventory(p, b, [...rows, rows[0]]).match).toBe(false);
    expect(compareRosterInventory(p, b, rows.map((r) => (r.class === 'not-comparable' ? { ...r, projects: [{ id: 'x', status: 'active', version: 1, telegramTopicId: null, title: null }] } : r))).match).toBe(false);
  });

  it('agrees with the main join on ordinary rows, conflicts and closed matches', () => {
    const p: RegistryProject[] = [...projects, { id: 'c', status: 'active', telegramTopicId: '5', version: 1 }, { id: 'd', status: 'active', telegramTopicId: '5', version: 1 }, { id: 'old', status: 'completed', telegramTopicId: '8', version: 1 }];
    const b: RosterBinding[] = [...bindings, { conversationKey: 'telegram:8', initiativeId: 'old', bindingHlc: null, goal: 'g' }, { conversationKey: 'telegram:2', initiativeId: 'zz', bindingHlc: null, goal: 'g' }];
    expect(compareRosterInventory(p, b, rowsFor(p, b))).toMatchObject({ match: true, mismatches: 0 });
  });

  it('reports a mismatch when a row disagrees', () => {
    const rows = rowsFor(projects, bindings).map((r) => (r.conversationKey === 'telegram:2' ? { ...r, class: 'both' as const } : r));
    expect(compareRosterInventory(projects, bindings, rows)).toMatchObject({ match: false, mismatches: 2 }); // the wrong row, and the expected row it replaced
    const missing = rowsFor(projects, bindings).filter((r) => r.conversationKey !== 'telegram:3');
    expect(compareRosterInventory(projects, bindings, missing).match).toBe(false);
  });
});

describe('scripts/project-roster-compare.mjs', () => {
  const script = path.join(__dirname, '..', '..', 'scripts', 'project-roster-compare.mjs');
  it('reports a matching complete run as passing, and refuses a run whose rows were altered', () => {
    const { make, stateDir } = setup();
    make().record();
    const ok = spawnSync(process.execPath, [script, '--state-dir', stateDir, '--json'], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(JSON.parse(ok.stdout)).toMatchObject({ winningRuns: 1, completeCompared: 1, mismatchedRuns: 0, unusableRuns: 0 });
    const f = rosterHistoryPath(stateDir);
    const line = JSON.parse(fs.readFileSync(f, 'utf8').trim()); line.rows[0].key = 'telegram:999';
    fs.writeFileSync(f, JSON.stringify(line) + '\n');
    const bad = spawnSync(process.execPath, [script, '--state-dir', stateDir, '--json'], { encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(JSON.parse(bad.stdout)).toMatchObject({ winningRuns: 0, unusableRuns: 1 });
    // A chunk whose header disagrees with chunk zero makes the run unusable, as on the server.
    const two = setup();
    const j2 = two.make(); j2.record();
    const f2 = rosterHistoryPath(two.stateDir);
    const l2 = JSON.parse(fs.readFileSync(f2, 'utf8').trim());
    const second = { ...l2, chunkIndex: 1, chunkCount: 2, rows: [] }; const first = { ...l2, chunkCount: 2 };
    fs.writeFileSync(f2, `${JSON.stringify(first)}\n${JSON.stringify({ ...second, date: '2020-01-01' })}\n`);
    expect(JSON.parse(spawnSync(process.execPath, [script, '--state-dir', two.stateDir, '--json'], { encoding: 'utf8' }).stdout)).toMatchObject({ unusableRuns: 1 });
  });

  it('applies the server reader\'s line-shape check: a line of another format version is unreadable, not a run', () => {
    const { make, stateDir } = setup();
    make().record();
    const f = rosterHistoryPath(stateDir);
    const line = JSON.parse(fs.readFileSync(f, 'utf8').trim());
    fs.writeFileSync(f, `${JSON.stringify({ ...line, v: 2 })}\n${JSON.stringify({ ...line, runId: 'r-bad-date', date: 'yesterday' })}\n`);
    const out = spawnSync(process.execPath, [script, '--state-dir', stateDir, '--json'], { encoding: 'utf8' });
    expect(out.status).toBe(2);
    expect(JSON.parse(out.stdout)).toMatchObject({ winningRuns: 0, malformedLines: 2 });
    expect(parseHistory(fs.readFileSync(f, 'utf8')).malformed).toBe(2); // the server reader agrees
    // The script writes the format version out (it runs without a build); a version bump must update it too.
    expect(HISTORY_FORMAT_VERSION).toBe(1);
    expect(fs.readFileSync(script, 'utf8')).toContain(`l.v === ${HISTORY_FORMAT_VERSION}`);
  });
});
