// safe-fs-allow: test file — temporary cleanup uses SafeFsExecutor.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import request from 'supertest'; import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildMergeLeadHandover, isAnalyzableGreenPrRepo } from '../../src/monitoring/greenPrAutomergeWiring.js';
import { exactHandoffFixture } from '../helpers/merge-line-exact-handoff-fixture.js';
const clean: Array<() => void> = []; afterEach(() => { for (const fn of clean.splice(0)) fn(); });
it('production watcher start and rebuilt disk state retain exact lookup wiring and refuse a moved verified head', async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'exact-handoff-alive-'))), f = exactHandoffFixture(home);
  clean.push(() => { f.watcher.stop(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'exact-handoff-alive' }); });
  f.watcher.start(); expect(f.watcher.configurationView().ok).toBe(true);
  expect((await request(f.app).post('/green-pr-automerge/tick')).status).toBe(200);
  expect(await f.watcher.tick({ handoff: { pr: 3714, head: 'a'.repeat(40) } })).toEqual({ acted: true, reason: 'merged' });
  f.watcher.stop(); const restored = exactHandoffFixture(home); restored.watcher.start(); clean.push(() => restored.watcher.stop());
  restored.move();
  expect(await restored.watcher.tick({ handoff: { pr: 3714, head: 'a'.repeat(40) } })).toEqual({ acted: false, reason: 'handoff-not-eligible:head-moved' });
  expect(restored.lookupCount()).toBe(1); expect(restored.attempts).toEqual([]);
  expect((await request(restored.app).get('/green-pr-automerge')).status).toBe(200);
});

// A reserve machine has no source checkout. It gets a merge watcher because it led at server start;
// what it may land is decided by the lead it holds NOW, asked before the round and again before the merge.
describe('a machine without a source checkout that led at server start', () => {
  const LEAD = { leading: true, peers: [{ machineId: 'm_tester', url: 'http://127.0.0.1:1' }] };
  const HANDOFF = { handoff: { pr: 3714, head: 'a'.repeat(40) } };
  async function build() {
    const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lead-lost-')));
    const safeMerge = path.join(home, 'safe-merge.mjs');
    fs.writeFileSync(safeMerge, '// stand-in\n');
    expect(fs.existsSync(path.join(home, '.git'))).toBe(false);
    expect(isAnalyzableGreenPrRepo(home, safeMerge, { ...LEAD, leading: false })).toBe(false); // the helper gets no watcher
    expect(isAnalyzableGreenPrRepo(home, safeMerge, LEAD)).toBe(true);
    const lead = { holds: () => true };
    const f = exactHandoffFixture(home, { holds: () => lead.holds() });
    clean.push(() => { f.watcher.stop(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'lead-lost' }); });
    // The first round of a new lead only observes; from the second on it lands.
    expect((await request(f.app).post('/green-pr-automerge/tick')).body.reason).toBe('warm-up');
    f.calls.length = 0;
    return { f, lead };
  }

  it('lands a finished change while it holds the lead', async () => {
    const { f } = await build();
    expect(await f.watcher.tick(HANDOFF)).toEqual({ acted: true, reason: 'merged' });
    expect(f.attempts).toHaveLength(1);
  });

  it('lands nothing once the lead is lost, neither handed over nor in its own round', async () => {
    const { f, lead } = await build();
    lead.holds = () => false;
    expect(await f.watcher.tick(HANDOFF)).toEqual({ acted: false, reason: 'not-lease-holder' });
    expect((await request(f.app).post('/green-pr-automerge/tick')).body).toMatchObject({ acted: false, reason: 'not-lease-holder' });
    expect(f.attempts).toEqual([]);
    expect(f.calls).toEqual([]); // not even a read on GitHub
  });

  it('lands nothing when the lead is lost between the start of the round and the merge', async () => {
    const { f, lead } = await build();
    let asked = 0;
    lead.holds = () => ++asked === 1;
    expect((await f.watcher.tick(HANDOFF)).acted).toBe(false);
    expect(asked).toBeGreaterThan(1);
    expect(f.attempts).toEqual([]);
  });
});

// The machine that led before may have stopped merging. The real watcher, store and handover on real files:
// only the lease and the other machine's journal rows are written by hand, as the journal's replication writes them.
describe('a reserve that took the lead asks the last leader\'s record before it lands', () => {
  const HANDOFF = { handoff: { pr: 3714, head: 'a'.repeat(40) } };
  const row = (seq: number, at: number, latchKind: string, latchId: string, reason: string) => JSON.stringify({
    seq, ts: new Date(at).toISOString(), kind: 'guard-latch', data: { latchKind, latchId, action: 'set', epoch: 7, seq, reason } });

  async function takeOver(rows: string[] | null) {
    const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lead-state-')));
    const stateDir = path.join(home, '.instar'), peers = path.join(stateDir, 'state', 'coherence-journal', 'peers');
    fs.mkdirSync(peers, { recursive: true });
    if (rows) fs.writeFileSync(path.join(peers, 'm_studio.guard-latch.jsonl'), rows.map((r) => `${r}\n`).join(''));
    let holder = 'm_studio';
    let store: ReturnType<typeof exactHandoffFixture>['latches'] | null = null;
    const handover = buildMergeLeadHandover({
      peers: [{ machineId: 'm_tester', url: 'http://127.0.0.1:1' }], repoPath: home, stateDir, machineId: 'm_handoff',
      lease: () => ({ holdsLease: () => holder === 'm_handoff', currentEpoch: () => (holder === 'm_handoff' ? 8 : 7), currentLease: () => ({ holder }) }),
      store: () => store, service: () => null, watcher: () => null, auditPath: path.join(home, 'logs/green-pr-automerge.jsonl'),
    })!;
    handover.tick(); // as a helper it notes who leads
    holder = 'm_handoff';
    const f = exactHandoffFixture(home, { holds: () => holder === 'm_handoff' }, handover);
    store = f.latches;
    clean.push(() => { f.watcher.stop(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'lead-state' }); });
    await request(f.app).post('/green-pr-automerge/tick'); // the first round only observes
    return f;
  }

  it('not stopped there: the finished change lands', async () => {
    const f = await takeOver([row(1, Date.now() - 60_000, 'lead-view', 'now', 'stops=0 holds=0')]);
    expect(await f.watcher.tick(HANDOFF)).toEqual({ acted: true, reason: 'merged' });
  });

  it('stopped there: nothing lands here either', async () => {
    const f = await takeOver([row(1, Date.now() - 90_000, 'rollback', 'm_studio:9', 'stop'), row(2, Date.now() - 60_000, 'lead-view', 'now', 'stops=1 holds=0')]);
    expect(await f.watcher.tick(HANDOFF)).toEqual({ acted: false, reason: 'disabled:rollback' });
    expect(f.attempts).toEqual([]);
  });

  it('no record: nothing lands, and the status says why', async () => {
    const f = await takeOver(null);
    expect(await f.watcher.tick(HANDOFF)).toEqual({ acted: false, reason: 'disabled:lead-state-unknown' });
    expect(f.attempts).toEqual([]);
    expect((await request(f.app).get('/green-pr-automerge')).body.gate).toMatchObject({
      mergeAllowed: false, reason: 'lead-state-unknown', detail: 'no readable record of m_studio, which led before', lead: { takenFrom: 'm_studio', lastKnownAt: null } });
  });
});
