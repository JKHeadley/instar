/**
 * A stop of merging and held changes move with the lead of the test line.
 *
 * Two (or three) machines, each with its own folder, its own real GuardLatchStore and its own journal
 * rows; `carry(a, b)` does what the journal's replication does: machine b gets a's rows on its disk.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { GuardLatchStore } from '../../src/monitoring/GuardLatchStore.js';
import { MergeLeadHandover, VIEW_EVERY_MS, VIEW_MAX_AGE_MS, foldLeadPicture } from '../../src/monitoring/MergeLeadHandover.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MIN = 60_000;
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/merge-lead-handover' }); });

/** The one clock and the one lease of the pool. */
class Pool { now = Date.parse('2026-12-30T10:00:00Z'); epoch = 0; holder = ''; lead(m: Machine) { this.holder = m.id; this.epoch++; } }

class Machine {
  readonly dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lead-handover-'));
  readonly rows: string[] = [];
  readonly holds = new Map<number, string>();
  readonly audit: Array<Record<string, unknown>> = [];
  readonly told: Array<string | null> = [];
  refuseHolds = false;
  controls = true;
  /** The queue service is built a while after the server started. */
  serviceBuilt = true;
  /** A standby without a source folder has no merge watcher, so no store either. */
  built = true;
  store!: GuardLatchStore;
  lead!: MergeLeadHandover;

  constructor(readonly pool: Pool, readonly id: string, readonly mustKnow: boolean) { dirs.push(this.dir); this.start(); }

  /** A server start: everything in memory is gone, the disk stays. */
  start(): void {
    this.lead = new MergeLeadHandover({
      stateDir: this.dir, machineId: this.id, mustKnow: this.mustKnow,
      leading: () => this.pool.holder === this.id, epoch: () => this.pool.epoch, holder: () => this.pool.holder || null,
      store: () => (this.built ? this.store : null),
      holdsRead: () => this.serviceBuilt,
      holds: () => (this.controls && this.serviceBuilt ? {
        list: () => [...this.holds].map(([pr, reason]) => ({ pr, reason })),
        hold: async (pr, _by, reason) => { if (this.refuseHolds) return false; this.holds.set(pr, reason); return true; },
        release: async (pr) => { this.holds.delete(pr); return true; },
      } : null),
      audit: (e) => this.audit.push(e), tell: (why) => this.told.push(why), now: () => this.pool.now,
    });
    this.store = new GuardLatchStore({
      stateDir: this.dir, machineId: this.id, leaseEpoch: () => this.pool.epoch, leadState: this.lead, now: () => new Date(this.pool.now),
      journal: { emitGuardLatch: (data: Record<string, unknown>) => { this.rows.push(JSON.stringify({ seq: this.rows.length + 1, ts: new Date(this.pool.now).toISOString(), kind: 'guard-latch', data })); } } as never,
    });
  }

  peerFile(of: string, archive = ''): string { return path.join(this.dir, 'state', 'coherence-journal', 'peers', `${of}.guard-latch${archive}.jsonl`); }
  allowed() { return this.store.isMergeAllowed(); }
}

function carry(from: Machine, to: Machine, rows = from.rows): void {
  fs.mkdirSync(path.dirname(to.peerFile(from.id)), { recursive: true });
  fs.writeFileSync(to.peerFile(from.id), rows.map((r) => `${r}\n`).join(''));
}
const settle = () => new Promise((r) => setImmediate(r));

/** Studio leads (source folder), the reserve watches; both have looked once and the reserve has the rows. */
function pair() {
  const pool = new Pool();
  const studio = new Machine(pool, 'm_studio', false);
  const mini = new Machine(pool, 'm_mini', true);
  mini.built = false;
  pool.lead(studio);
  studio.lead.tick();
  mini.lead.tick();
  carry(studio, mini);
  const look = () => { studio.lead.tick(); carry(studio, mini); };
  /** The reserve stays on and looks every half minute, but gets nothing from the Studio any more. */
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 30_000) { pool.now += 30_000; mini.lead.tick(); } };
  /** The Studio falls silent; `after` later the reserve leads and has restarted once. */
  const takeOver = (after = 3 * MIN) => { wait(after); pool.lead(mini); mini.built = true; mini.start(); };
  const giveBack = () => { carry(mini, studio); pool.lead(studio); studio.start(); };
  return { pool, studio, mini, look, wait, takeOver, giveBack };
}

describe('a stop of merging moves with the lead', () => {
  it('lands on the reserve when the last leader was not stopped, and says from when it knows that', () => {
    const { mini, takeOver, pool } = pair();
    const known = new Date(pool.now).toISOString();
    takeOver();
    expect(mini.allowed()).toMatchObject({ allowed: true });
    expect(mini.store.snapshot().lead).toMatchObject({ takenFrom: 'm_studio', lastKnownAt: known });
  });

  it.each([['rollback'], ['emergency-pause']] as const)('a %s the reserve has read holds there', (family) => {
    const { studio, mini, look, takeOver } = pair();
    const id = studio.store.set(family, 'stop all merging');
    look(); takeOver();
    expect(mini.allowed()).toMatchObject({ allowed: false, reason: family, activeLatchIds: { [family]: [id] } });
  });

  it('a stop lifted on the old leader is lifted on the reserve too', () => {
    const { studio, mini, look, takeOver } = pair();
    const id = studio.store.set('rollback', 'x');
    look();
    studio.store.clear('rollback', [id]);
    look(); takeOver();
    expect(mini.allowed().allowed).toBe(true);
  });

  it('counts a stop written after the last view (it needs no view of its own)', () => {
    const { studio, mini, takeOver } = pair();
    studio.store.set('rollback', 'in the last seconds');
    carry(studio, mini); takeOver();
    expect(mini.allowed()).toMatchObject({ allowed: false, reason: 'rollback' });
  });

  it('a stop lifted on the reserve is lifted on the old leader when it returns', () => {
    const { studio, mini, look, takeOver, giveBack } = pair();
    const id = studio.store.set('rollback', 'x');
    look(); takeOver();
    expect(mini.allowed().allowed).toBe(false);
    mini.store.clear('rollback', [id]);
    expect(mini.allowed().allowed).toBe(true);
    giveBack();
    expect(studio.allowed().allowed).toBe(true);
  });

  it('a stop set on the reserve while it leads holds on the old leader when it returns', () => {
    const { studio, mini, takeOver, giveBack } = pair();
    takeOver();
    mini.lead.tick();
    const id = mini.store.set('rollback', 'set on the reserve');
    giveBack();
    expect(studio.allowed()).toMatchObject({ allowed: false, activeLatchIds: { rollback: [id] } });
  });

  it('takes rows over that arrive only after the old leader leads again', () => {
    const { pool, studio, mini, takeOver } = pair();
    takeOver();
    mini.lead.tick();
    mini.store.set('rollback', 'late');
    pool.lead(studio); studio.start();
    expect(studio.allowed().allowed).toBe(true);
    carry(mini, studio);
    expect(studio.allowed().allowed).toBe(false);
  });

  it('does not bring back a stop this machine lifted after it took it over', () => {
    const { studio, mini, look, takeOver } = pair();
    const id = studio.store.set('rollback', 'x');
    look(); takeOver(); mini.allowed();
    mini.store.clear('rollback', [id]);
    mini.start();
    expect(mini.allowed().allowed).toBe(true);
  });

  it('on a tie between two machines the stop wins', () => {
    const { pool, studio, mini, takeOver, giveBack } = pair();
    takeOver(); mini.lead.tick();
    // Set on the Studio and lifted on the reserve under ONE lease epoch: nobody can say which came last.
    studio.store.adopt('rollback', 'both', 'set', 'x');
    mini.store.adopt('rollback', 'both', 'clear');
    giveBack();
    expect(pool.epoch).toBe(3);
    expect(studio.allowed()).toMatchObject({ allowed: false, activeLatchIds: { rollback: ['both'] } });
  });
});

describe('a reserve that does not know lands nothing and says why', () => {
  it('no record of the machine that led before', () => {
    const { mini, takeOver } = pair();
    SafeFsExecutor.safeRmSync(mini.peerFile('m_studio'), { force: true, operation: 'tests/unit/merge-lead-handover' });
    takeOver();
    expect(mini.allowed()).toMatchObject({ allowed: false, reason: 'lead-state-unknown', detail: 'no readable record of m_studio, which led before' });
    expect(mini.audit).toContainEqual(expect.objectContaining({ event: 'merge-lead-state-unknown' }));
  });

  it('a machine that never saw another one lead', () => {
    const pool = new Pool();
    const mini = new Machine(pool, 'm_mini', true);
    pool.lead(mini);
    expect(mini.allowed().detail).toMatch(/never saw another machine lead/);
  });

  it('rows of an older version, which writes no view', () => {
    const { studio, mini, takeOver } = pair();
    carry(studio, mini, studio.rows.filter((r) => !r.includes('lead-view')));
    takeOver();
    expect(mini.allowed().reason).toBe('lead-state-unknown');
  });

  it('a stop whose row was pushed out of the journal is missed, not taken for "never stopped"', () => {
    const { studio, mini, look, takeOver } = pair();
    studio.store.set('rollback', 'long ago');
    look();
    carry(studio, mini, studio.rows.filter((r) => !r.includes('"rollback"')));
    takeOver();
    expect(mini.allowed().detail).toMatch(/incomplete: some of its rows are missing/);
  });

  it('a damaged row after the last view; one before it is vouched for by the view', () => {
    const a = pair();
    carry(a.studio, a.mini, [...a.studio.rows, '{"seq": 9, "ts": "20']);
    a.takeOver();
    expect(a.mini.allowed().detail).toMatch(/newest rows are damaged/);
    const b = pair();
    carry(b.studio, b.mini, ['{"seq": 0, "ts": "20', ...b.studio.rows]);
    b.takeOver();
    expect(b.mini.allowed().allowed).toBe(true);
  });

  it('too old is measured when it takes the lead: at the limit it lands, past it not', () => {
    const at = pair(); at.takeOver(VIEW_MAX_AGE_MS);
    expect(at.mini.allowed().allowed).toBe(true);
    const past = pair(); past.takeOver(VIEW_MAX_AGE_MS + MIN);
    expect(past.mini.allowed().detail).toMatch(/already 16 minutes old when this machine took the lead/);
  });

  it('a copy fresh at the takeover stays good: old leader dead for six hours, and a restart in between', () => {
    const { pool, mini, takeOver } = pair();
    takeOver();
    pool.now += 6 * 60 * MIN; // not even asked before
    expect(mini.allowed().allowed).toBe(true);
    pool.now += 60 * MIN; mini.start();
    expect(mini.allowed().allowed).toBe(true);
  });

  it('a copy too old at the takeover does not become good by waiting or by a restart', () => {
    const { pool, mini, takeOver } = pair();
    takeOver(2 * VIEW_MAX_AGE_MS);
    expect(mini.allowed().allowed).toBe(false);
    pool.now += 60 * MIN; mini.start();
    expect(mini.allowed().allowed).toBe(false);
  });

  it('a power cut takes both in the same minute and only the reserve comes back, two hours later: it lands', () => {
    const { pool, studio, mini, look, takeOver } = pair();
    pool.now += MIN; mini.lead.tick();
    pool.now += 120 * MIN; mini.start(); // both were off; the Studio stays off
    takeOver();
    expect(mini.allowed().allowed).toBe(true);
    // The same with a stop in force when the power went: it still holds.
    const b = pair(); const id = b.studio.store.set('rollback', 'x'); b.look(); b.mini.lead.tick();
    b.pool.now += 120 * MIN; b.mini.start(); b.takeOver();
    expect(b.mini.allowed()).toMatchObject({ allowed: false, activeLatchIds: { rollback: [id] } });
    void studio; void look;
  });

  it('time on without news counts, also before and after a power cut', () => {
    const { pool, mini, wait, takeOver } = pair();
    wait(14 * MIN); // cut off from the Studio, but running: something may have been stopped meanwhile
    pool.now += 120 * MIN; mini.start();
    takeOver(3 * MIN);
    expect(mini.allowed().detail).toMatch(/already 17 minutes old/);
  });

  it('off for a night while the Studio went on, and the new rows arrived since: measured from the new view', () => {
    const { pool, studio, mini, look, takeOver } = pair();
    mini.lead.tick();
    pool.now += 480 * MIN; look(); mini.start(); mini.lead.tick();
    takeOver(VIEW_MAX_AGE_MS + MIN);
    expect(mini.allowed().allowed).toBe(false);
    void studio;
  });

  it('settles itself when the earlier leader returns as a standby, with the stop it knows', () => {
    for (const stopped of [false, true]) {
      const { studio, mini, takeOver } = pair();
      if (stopped) studio.store.set('rollback', 'x'); // never reached the reserve
      takeOver(20 * MIN);
      expect(mini.allowed().reason).toBe('lead-state-unknown');
      studio.start(); studio.lead.tick(); carry(studio, mini);
      expect(mini.allowed().reason).toBe(stopped ? 'rollback' : 'allowed');
      const rows = studio.rows.length; studio.lead.tick(); expect(studio.rows.length).toBe(rows); // said once
    }
  });

  it('a hold set or ended in the last seconds is in the state the returning standby writes', async () => {
    for (const ended of [false, true]) {
      const { studio, mini, look, takeOver } = pair();
      if (ended) { studio.holds.set(7, 'x'); look(); studio.holds.delete(7); } else studio.holds.set(7, 'x');
      takeOver(20 * MIN); // went down before its next look: the journal does not have it
      expect(mini.allowed().reason).toBe('lead-state-unknown');
      studio.serviceBuilt = false; studio.start(); studio.lead.tick(); carry(studio, mini);
      expect(mini.allowed().reason).toBe('lead-state-unknown'); // it has not read its own list yet: it vouches for nothing
      studio.serviceBuilt = true; studio.lead.tick(); carry(studio, mini);
      mini.allowed(); await settle();
      expect(mini.allowed().allowed).toBe(true); // other changes land
      expect(mini.holds.has(7)).toBe(!ended);
    }
  });

  it('a saved takeover without a usable time counts as too old, never as fresh', () => {
    const { mini, takeOver } = pair();
    takeOver(20 * MIN); mini.allowed();
    const file = path.join(mini.dir, 'state', 'local-verify', 'lead-handover.json');
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')); delete saved.taken.awakeAt; fs.writeFileSync(file, JSON.stringify(saved));
    mini.start();
    expect(mini.allowed().reason).toBe('lead-state-unknown');
  });

  it('tells the operator once, after ten minutes, and takes it back when settled', () => {
    const { pool, studio, mini, takeOver } = pair();
    takeOver(20 * MIN);
    mini.allowed(); pool.now += 9 * MIN; mini.allowed();
    expect(mini.told).toEqual([]);
    pool.now += MIN; mini.allowed(); mini.start(); mini.allowed();
    expect(mini.told).toEqual([expect.stringMatching(/minutes old/)]);
    studio.lead.tick(); carry(studio, mini); mini.allowed(); mini.allowed();
    expect(mini.told).toEqual([expect.any(String), null]);
    const quiet = pair(); quiet.takeOver(); quiet.mini.allowed(); quiet.pool.now += 60 * MIN; quiet.mini.allowed();
    expect(quiet.mini.told).toEqual([]);
  });

  it('the operator re-arms it: from then on it lands, but not past a stop it can read', () => {
    const { studio, mini, takeOver } = pair();
    takeOver(2 * VIEW_MAX_AGE_MS);
    expect(mini.allowed().allowed).toBe(false);
    mini.store.acceptLeadState();
    expect(mini.allowed().allowed).toBe(true);
    expect(mini.store.snapshot().lead).toMatchObject({ accepted: true });
    const other = pair();
    other.studio.store.set('rollback', 'x'); other.look(); other.takeOver(2 * VIEW_MAX_AGE_MS);
    other.mini.allowed(); other.mini.store.acceptLeadState();
    expect(other.mini.allowed().reason).toBe('rollback');
    void studio;
  });
});

describe('three machines, one after the other', () => {
  /** The reserve led after the Studio; now a third machine takes the lead from the reserve. */
  const third = (p: ReturnType<typeof pair>) => {
    const spare = new Machine(p.pool, 'm_spare', true);
    spare.lead.tick(); // sees the reserve lead
    carry(p.studio, spare); carry(p.mini, spare); p.pool.now += MIN; spare.lead.tick();
    p.pool.lead(spare); spare.start();
    return spare;
  };

  it('a stop goes from the first to the second to the third', () => {
    const p = pair(); const id = p.studio.store.set('rollback', 'x');
    p.look(); p.takeOver(); p.mini.allowed();
    expect(third(p).allowed()).toMatchObject({ allowed: false, activeLatchIds: { rollback: [id] } });
  });

  it('a reserve that did not know does not pass on "no stops": the third does not land either', () => {
    const p = pair(); p.studio.store.set('rollback', 'never reached anybody');
    p.takeOver(20 * MIN);
    expect(p.mini.allowed().reason).toBe('lead-state-unknown');
    expect(third(p).allowed()).toMatchObject({ allowed: false, reason: 'lead-state-unknown', detail: expect.stringContaining('did not know itself') });
    // Once the operator has settled it on the reserve, the third knows it too.
    const q = pair(); q.takeOver(20 * MIN); q.mini.allowed(); q.mini.store.acceptLeadState(); q.mini.allowed();
    expect(third(q).allowed().allowed).toBe(true);
  });

  it('a hold the reserve could not set is not passed on as "nothing held"', async () => {
    const p = pair(); p.studio.holds.set(7, 'x'); p.look();
    p.mini.refuseHolds = true; p.takeOver(); p.mini.allowed(); await settle(); p.mini.allowed();
    expect(third(p).allowed().allowed).toBe(false);
  });

  it('a stop set on a reserve that did not know still counts on the Studio when it returns', () => {
    const p = pair(); p.takeOver(20 * MIN); p.mini.allowed();
    const id = p.mini.store.set('rollback', 'set meanwhile'); p.giveBack();
    expect(p.studio.allowed()).toMatchObject({ allowed: false, activeLatchIds: { rollback: [id] } });
  });
});

describe('nobody else is stopped by it', () => {
  it('the old stop of a machine that did not lead last counts nowhere', () => {
    const { pool, studio, mini, look, takeOver } = pair();
    const laptop = new Machine(pool, 'm_laptop', false);
    pool.epoch = 0; pool.lead(laptop); laptop.store.set('rollback', 'nobody ends this any more'); laptop.lead.tick();
    pool.lead(studio); studio.start(); look();
    carry(laptop, mini); carry(laptop, studio);
    expect(studio.allowed().allowed).toBe(true);
    takeOver();
    expect(mini.allowed().allowed).toBe(true);
  });

  it('a leader with a source folder is never stopped by another machine\'s damaged or missing record, only told', () => {
    const { studio, mini, takeOver, giveBack } = pair();
    studio.lead.tick(); takeOver(); mini.lead.tick();
    studio.lead.tick(); // the Studio is back as a standby and sees the reserve lead
    giveBack();
    fs.writeFileSync(studio.peerFile('m_mini'), 'not a row\n');
    expect(studio.allowed().allowed).toBe(true);
    expect(studio.audit).toContainEqual(expect.objectContaining({ event: 'merge-lead-state-unknown', holds: false }));
  });

  it('a machine leading on its own, with its own stop and its own restart, works as before', () => {
    const { studio } = pair();
    expect(studio.allowed().allowed).toBe(true);
    const id = studio.store.set('rollback', 'x');
    studio.start();
    expect(studio.allowed().allowed).toBe(false);
    studio.store.clear('rollback', [id]);
    expect(studio.allowed().allowed).toBe(true);
  });
});

describe('held changes move with the lead', () => {
  it('held there = held here, and nothing lands before the hold is in place', async () => {
    const { studio, mini, look, takeOver } = pair();
    studio.holds.set(5123, 'waits for its reader');
    look(); takeOver();
    expect(mini.allowed().detail).toMatch(/are being taken over/);
    await settle();
    expect(mini.allowed().allowed).toBe(true);
    expect([...mini.holds]).toEqual([[5123, 'waits for its reader']]);
  });

  it('released there = free here; released here = free there after the return; held here = held there', async () => {
    const { studio, mini, look, takeOver, giveBack } = pair();
    studio.holds.set(1, 'a'); studio.holds.set(2, 'b'); look();
    studio.holds.delete(1); look();
    takeOver(); mini.allowed(); await settle();
    expect([...mini.holds.keys()]).toEqual([2]);
    mini.allowed();
    mini.holds.delete(2); mini.holds.set(3, 'c'); mini.lead.tick();
    giveBack(); studio.allowed(); await settle(); studio.allowed();
    expect([...studio.holds.keys()]).toEqual([3]);
  });

  it('a hold the reserve cannot set, or no queue controls there: it lands nothing and names it', async () => {
    const a = pair(); a.studio.holds.set(7, 'x'); a.look(); a.mini.refuseHolds = true; a.takeOver();
    a.mini.allowed(); await settle();
    expect(a.mini.allowed().detail).toMatch(/could not be held here: pr-7/);
    // The second try fails too: the time of the takeover stays, so a wait counted from it does not start again.
    const { takenAt } = a.mini.lead.status(); a.pool.now += 6 * MIN; a.mini.allowed(); await settle();
    expect(a.mini.allowed().detail).toMatch(/could not be held here: pr-7/);
    expect(a.mini.lead.status().takenAt).toBe(takenAt);
    a.mini.refuseHolds = false; a.pool.now += 6 * MIN; a.mini.allowed(); await settle();
    expect(a.mini.allowed().allowed).toBe(true);
    // Refused, then held by hand here: other changes land again, without a restart.
    const c = pair(); c.studio.holds.set(7, 'x'); c.look(); c.mini.refuseHolds = true; c.takeOver();
    c.mini.allowed(); await settle(); expect(c.mini.allowed().allowed).toBe(false);
    c.mini.holds.set(7, 'by hand'); c.mini.allowed();
    expect(c.mini.allowed().allowed).toBe(true);
    const b = pair(); b.studio.holds.set(7, 'x'); b.look(); b.mini.controls = false; b.takeOver();
    expect(b.mini.allowed().detail).toMatch(/queue controls are off/);
  });
});

describe('the view', () => {
  it('is written at once when something changed, otherwise every two minutes, and only by the leader', () => {
    const { pool, studio, mini } = pair();
    const views = () => studio.rows.filter((r) => r.includes('lead-view')).length;
    expect(views()).toBe(1);
    pool.now += VIEW_EVERY_MS - 1; studio.lead.tick(); expect(views()).toBe(1);
    pool.now += 1; studio.lead.tick(); expect(views()).toBe(2);
    studio.store.set('rollback', 'x'); studio.lead.tick(); expect(views()).toBe(3);
    expect(mini.rows).toEqual([]);
  });

  it('reads archives before the current file, in their order, and no quarantined file', () => {
    const { studio, mini, look, takeOver } = pair();
    const id = studio.store.set('rollback', 'x'); look();
    const early = [...studio.rows];
    studio.store.clear('rollback', [id]); studio.lead.tick();
    carry(studio, mini, studio.rows.slice(early.length));
    fs.writeFileSync(mini.peerFile('m_studio', '.200'), early.slice(1).map((r) => `${r}\n`).join(''));
    fs.writeFileSync(mini.peerFile('m_studio', '.100'), `${early[0]}\n`);
    fs.writeFileSync(mini.peerFile('m_studio', '.quarantine.300'), 'garbage\n');
    takeOver();
    expect(mini.allowed().allowed).toBe(true);
  });

  it('no view at all is no picture', () => { expect(foldLeadPicture('m', [])).toBeNull(); });
});
