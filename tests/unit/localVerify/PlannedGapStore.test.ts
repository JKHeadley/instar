// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Planned gaps (src/localVerify/PlannedGapStore.ts), Tier 1.
 *  - Record: overlap refusal, the sizing fields stored, atomic write, an unreadable file never overwritten;
 *  - Approval: unresolvable, undelivered, wrong-sender, wrong-machine and wrong-body approvals are
 *    ignored and logged; holdsMain needs a resolvable Chief basis naming the record;
 *  - Expiry: release takes effect at releasedAt, clamped to endAt; prune drops rows older than 7 days;
 *  - Decision: both sides of every boundary of decideAdmission (drain, startAt, endAt, release, main);
 *  - Daily alarm: more than 240 minutes in a day is reported, never refused;
 *  - the message-store resolver and the deferral reader.
 * Real fs in temp state dirs; the approval resolver and the clock are fakes.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import {
  PLANNED_GAP_LIMITS,
  PlannedGapStore,
  bodyHasToken,
  computeDailyGapMinutes,
  daysOverlapped,
  decideAdmission,
  messageStoreApprovalResolver,
  readPlannedGapDeferrals,
  readPlannedGapDeferralsWithMeta,
  validateGap,
  writeFileAtomicFsync,
  type BookInput,
  type PlannedGap,
  type PlannedGapPolicy,
  type ResolvedApproval,
} from '../../../src/localVerify/PlannedGapStore.js';

const MIN = 60_000;
const START = Date.parse('2026-12-05T14:00:00.000Z');
const END = START + 20 * MIN; // 15 minutes + 5 margin
const DRAIN = START - 55 * MIN;
const NOW = START - 3 * 60 * MIN;
const BOOKER = 'turns-session';
const BOOKER_MACHINE = 'm_studio';
const CHIEF = 'chief-session';
const M1 = 'm_peer1';
const M2 = 'm_peer2';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'PlannedGapStore.test.ts' }); });

function tmpState(): string {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvgaps-')));
  dirs.push(d);
  return d;
}

const iso = (t: number) => new Date(t).toISOString();
const bodyFor = (id: string, machine: string, s: number, e: number, action = 'BOOK', drain = DRAIN) => `${action} ${id}\nBooked ${id} on ${machine}, window ${iso(s)} to ${iso(e)}, drain from ${iso(drain)}.`;

function harness(opts: { policy?: PlannedGapPolicy; now?: number } = {}) {
  const stateDir = tmpState();
  const messages = new Map<string, ResolvedApproval>();
  let now = opts.now ?? NOW;
  const policy = opts.policy ?? { bookerSession: BOOKER, bookerMachine: BOOKER_MACHINE, chiefSession: CHIEF };
  const store = new PlannedGapStore({ stateDir, resolveApproval: (id) => messages.get(id) ?? null, policy: () => policy, now: () => now });
  const approve = (msgId: string, id: string, machine: string, s: number, e: number, over: Partial<ResolvedApproval> = {}) => {
    // Name the drain start the row actually carries (the booked one, or the 60-minute default).
    const row = store.rows().find((g) => (g as { id?: unknown })?.id === id) as { drainFrom?: string } | undefined;
    const drain = row?.drainFrom ? Date.parse(row.drainFrom) : s - 60 * MIN;
    messages.set(msgId, { delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: bodyFor(id, machine, s, e, 'BOOK', drain), ...over });
  };
  const log = () => {
    try { return fs.readFileSync(store.logPath, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>); } catch { return []; }
  };
  return { stateDir, store, messages, approve, log, setNow: (t: number) => { now = t; } };
}

function input(over: Partial<BookInput> = {}): BookInput {
  return {
    id: 'PG-20261205-1400-fixture',
    machine: M1,
    startAt: iso(START),
    drainFrom: iso(DRAIN),
    drainBasis: 'measured: median of queued PR runs 55 min',
    purpose: 'Fixture window',
    bookedBy: BOOKER,
    approvalMessageId: 'msg-1',
    durationMinutes: 15,
    durationSource: 'measured: last three runs',
    marginMinutes: 5,
    ...over,
  };
}

function gap(over: Partial<PlannedGap> = {}): PlannedGap {
  return {
    id: 'PG-g1', machine: M1, startAt: iso(START), endAt: iso(END), drainFrom: iso(DRAIN), holdsMain: false,
    purpose: 'p', bookedBy: BOOKER, approvalMessageId: 'msg-g1', chiefBasisMessageId: null,
    durationMinutes: 15, durationSource: 'declared', marginMinutes: 5, drainBasis: 'b', createdAt: iso(NOW), releasedAt: null,
    ...over,
  };
}

describe('Record: booking', () => {
  it('stores the window sized from duration plus margin, with both numbers and their sources', () => {
    const h = harness();
    const r = h.store.book(input());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.gap.endAt).toBe(iso(END));
    expect(r.gap.durationMinutes).toBe(15);
    expect(r.gap.durationSource).toBe('measured: last three runs');
    expect(r.gap.marginMinutes).toBe(5);
    expect(r.gap.drainFrom).toBe(iso(DRAIN));
    expect(r.gap.drainBasis).toContain('measured');
    expect(r.gap.releasedAt).toBeNull();
    const onDisk = JSON.parse(fs.readFileSync(h.store.filePath, 'utf-8')) as { gaps: PlannedGap[] };
    expect(onDisk.gaps).toHaveLength(1);
    expect(onDisk.gaps[0]).toMatchObject({ durationMinutes: 15, durationSource: 'measured: last three runs', marginMinutes: 5, endAt: iso(END) });
    expect(h.log().some((row) => row.event === 'booked')).toBe(true);
  });

  it('refuses an endAt that is not startAt + duration + margin, and a missing duration source', () => {
    const h = harness();
    const bad = h.store.book(input({ endAt: iso(END + MIN) }));
    expect(bad).toMatchObject({ ok: false, reason: 'window-size-mismatch' });
    const ok = h.store.book(input({ endAt: iso(END) }));
    expect(ok.ok).toBe(true);
    const noSource = harness().store.book(input({ durationSource: '  ' }));
    expect(noSource).toMatchObject({ ok: false, reason: 'bad-duration-source' });
  });

  it('defaults the drain to 60 minutes before the start when none is given', () => {
    const h = harness();
    const r = h.store.book(input({ drainFrom: undefined, drainBasis: undefined }));
    expect(r.ok && r.gap.drainFrom).toBe(iso(START - 60 * MIN));
    expect(r.ok && r.gap.drainBasis).toBe('default-60-minutes');
  });

  it("refuses an overlapping window on the same machine, allows another machine and another booker's adjacent window", () => {
    const h = harness();
    expect(h.store.book(input()).ok).toBe(true);
    const overlap = h.store.book(input({ id: 'PG-b', startAt: iso(START + 10 * MIN), drainFrom: undefined, drainBasis: undefined }));
    expect(overlap).toMatchObject({ ok: false, reason: 'overlap', conflictWith: 'PG-20261205-1400-fixture' });
    const other = h.store.book(input({ id: 'PG-c', machine: M2, startAt: iso(START + 10 * MIN), drainFrom: undefined, drainBasis: undefined }));
    expect(other.ok).toBe(true);
    const adjacent = h.store.book(input({ id: 'PG-d', startAt: iso(END), drainFrom: undefined, drainBasis: undefined, bookedBy: 'other-booker' }));
    expect(adjacent.ok).toBe(true);
    const dup = h.store.book(input({ startAt: iso(START + 300 * MIN), drainFrom: undefined, drainBasis: undefined }));
    expect(dup).toMatchObject({ ok: false, reason: 'duplicate-id' });
    expect(h.log().some((row) => row.event === 'book-refused' && row.reason === 'overlap')).toBe(true);
  });

  it('a released gap no longer blocks a new booking after its release time', () => {
    const h = harness();
    expect(h.store.book(input()).ok).toBe(true);
    expect(h.store.release('PG-20261205-1400-fixture', iso(START + 5 * MIN)).ok).toBe(true);
    // Ten minutes after the release: the spacing rule counts from the effective end.
    expect(h.store.book(input({ id: 'PG-after', startAt: iso(START + 15 * MIN), drainFrom: undefined, drainBasis: undefined })).ok).toBe(true);
  });

  it('refuses holdsMain without a Chief basis id', () => {
    const r = harness().store.book(input({ holdsMain: true }));
    expect(r).toMatchObject({ ok: false, reason: 'holds-main-needs-chief-basis' });
  });
});

describe('Record: atomic write', () => {
  it('leaves no temp file behind and the file always parses', () => {
    const h = harness();
    h.store.book(input());
    h.store.book(input({ id: 'PG-2', machine: M2 }));
    const left = fs.readdirSync(path.dirname(h.store.filePath)).filter((f) => f.includes('.tmp.'));
    expect(left).toEqual([]);
    expect((JSON.parse(fs.readFileSync(h.store.filePath, 'utf-8')) as { gaps: unknown[] }).gaps).toHaveLength(2);
  });

  it('a failed rename throws, cleans its temp file and leaves the target untouched', () => {
    const dir = tmpState();
    const target = path.join(dir, 'target');
    fs.mkdirSync(path.join(target, 'inner'), { recursive: true }); // a non-empty directory: rename onto it fails
    expect(() => writeFileAtomicFsync(target, '{"gaps":[]}')).toThrow();
    expect(fs.readdirSync(dir).filter((f) => f.includes('.tmp.'))).toEqual([]);
    expect(fs.statSync(target).isDirectory()).toBe(true);
  });

  it('refuses to book over an unreadable record rather than overwrite it', () => {
    const h = harness();
    fs.mkdirSync(path.dirname(h.store.filePath), { recursive: true });
    fs.writeFileSync(h.store.filePath, '{not json');
    const r = h.store.book(input());
    expect(r).toMatchObject({ ok: false, reason: 'file-malformed' });
    expect(fs.readFileSync(h.store.filePath, 'utf-8')).toBe('{not json');
  });
});

describe('Record: an unreadable record is visible, never silent', () => {
  for (const [label, content, reason] of [['malformed JSON', '{not json', 'file-malformed'], ['a record without gaps', '{"rows":[]}', 'file-malformed']] as const) {
    it(`list() and the admission decision name ${label}, and admission continues`, () => {
      const h = harness();
      fs.mkdirSync(path.dirname(h.store.filePath), { recursive: true });
      fs.writeFileSync(h.store.filePath, content);
      expect(h.store.list(START)).toEqual({ gaps: [], ignored: [], recordError: reason });
      expect(h.store.isAdmissionBlocked({ machine: M1, now: START + MIN })).toEqual({ blocked: false, recordError: reason });
      expect(h.log().filter((row) => row.event === 'gap-ignored' && row.id === 'file' && row.reason === reason)).toHaveLength(1);
    });
  }

  it('a readable record carries recordError null and no recordError on the decision', () => {
    const h = harness();
    h.store.book(input());
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    expect(h.store.list(START).recordError).toBeNull();
    expect(h.store.isAdmissionBlocked({ machine: M1, now: END })).toEqual({ blocked: false });
  });
});

describe('Record: duplicate ids', () => {
  it('two rows with the same id are both ignored (duplicate-id) and block nothing', () => {
    const h = harness();
    const g1 = gap({ id: 'PG-dup', approvalMessageId: 'msg-dup' });
    const g2 = gap({ id: 'PG-dup', machine: M2, approvalMessageId: 'msg-dup' });
    fs.mkdirSync(path.dirname(h.store.filePath), { recursive: true });
    fs.writeFileSync(h.store.filePath, JSON.stringify({ gaps: [g1, g2] }));
    h.approve('msg-dup', 'PG-dup', M1, START, END);
    expect(h.store.isAdmissionBlocked({ machine: M1, now: START + MIN })).toEqual({ blocked: false });
    const l = h.store.list(START + MIN);
    expect(l.gaps).toEqual([]);
    expect(l.ignored.map((i) => i.reason)).toEqual(['duplicate-id', 'duplicate-id']);
    expect(h.log().filter((row) => row.event === 'gap-ignored' && row.reason === 'duplicate-id')).toHaveLength(1);
  });
});

describe('Approval: gap id and machine match on token boundaries', () => {
  it('bodyHasToken finds whole tokens only', () => {
    expect(bodyHasToken('booked on m_peer1, window', 'm_peer1')).toBe(true);
    expect(bodyHasToken('booked on m_peer1.', 'm_peer1')).toBe(true);
    expect(bodyHasToken('machine: m_peer1 ok', 'm_peer1')).toBe(true);
    expect(bodyHasToken('rack:m_peer1 ok', 'm_peer1')).toBe(false);
    expect(bodyHasToken('booked on m_peer10', 'm_peer1')).toBe(false);
    expect(bodyHasToken('booked on xm_peer1', 'm_peer1')).toBe(false);
    expect(bodyHasToken('gap PG-ab booked', 'PG-a')).toBe(false);
    expect(bodyHasToken('gap PG-a.b booked', 'PG-a')).toBe(false);
    expect(bodyHasToken('gap PG-a: booked', 'PG-a')).toBe(true);
    expect(bodyHasToken('gap (PG-a) booked', 'PG-a')).toBe(true);
  });

  it('an approval naming a longer machine or gap id does not bind', () => {
    const h = harness();
    h.store.book(input());
    h.approve('msg-1', 'PG-20261205-1400-fixture', 'm_peer10', START, END);
    expect(h.store.isAdmissionBlocked({ machine: M1, now: START + MIN })).toEqual({ blocked: false });
    expect(h.store.list(START + MIN).ignored[0].reason).toBe('approval-body-mismatch');
    h.approve('msg-1', 'PG-20261205-1400-fixture-2', M1, START, END);
    expect(h.store.list(START + MIN).ignored[0].reason).toBe('approval-body-mismatch');
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    expect(h.store.isAdmissionBlocked({ machine: M1, now: START + MIN }).blocked).toBe(true);
  });
});

describe('Approval: only a delivered, exact booking message makes a gap bind', () => {
  function booked(over: Partial<ResolvedApproval> | null, policy?: PlannedGapPolicy) {
    const h = harness({ policy });
    const r = h.store.book(input());
    expect(r.ok).toBe(true);
    if (over !== null) h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END, over);
    return h;
  }
  const inWindow = { machine: M1, now: START + MIN };

  it('binds when the approval resolves, was delivered from the booking session and names id, machine and window', () => {
    const h = booked({});
    expect(h.store.isAdmissionBlocked(inWindow)).toMatchObject({ blocked: true, gapId: 'PG-20261205-1400-fixture', phase: 'window' });
    expect(h.store.list(START + MIN).gaps.map((g) => g.id)).toEqual(['PG-20261205-1400-fixture']);
  });

  it('accepts the window named without milliseconds', () => {
    const h = booked({ body: 'BOOK PG-20261205-1400-fixture\non m_peer1 2026-12-05T14:00:00Z to 2026-12-05T14:20:00Z, drain from 2026-12-05T13:05:00Z' });
    expect(h.store.isAdmissionBlocked(inWindow).blocked).toBe(true);
  });

  const cases: Array<[string, Partial<ResolvedApproval> | null, string]> = [
    ['an unresolvable approval id', null, 'approval-unresolved'],
    ['an undelivered approval', { delivered: false }, 'approval-not-delivered'],
    ['an approval from another session', { fromSession: 'someone-else' }, 'approval-wrong-sender'],
    ['an approval from another machine', { fromMachine: 'm_other' }, 'approval-wrong-machine'],
    ['a body without the window', { body: 'BOOK PG-20261205-1400-fixture on m_peer1' }, 'approval-body-mismatch'],
    ['a body that names the window but books nothing', { body: `Cancelled: do not BOOK PG-20261205-1400-fixture on m_peer1 ${iso(START)} to ${iso(END)} drain ${iso(DRAIN)}` }, 'approval-body-mismatch'],
    ['a conditional action line', { body: `BOOK PG-20261205-1400-fixture only if the fixture passes\non m_peer1 ${iso(START)} to ${iso(END)} drain ${iso(DRAIN)}` }, 'approval-body-mismatch'],
    ['a body without the drain start', { body: `BOOK PG-20261205-1400-fixture\non m_peer1 ${iso(START)} to ${iso(END)}` }, 'approval-body-mismatch'],
    ['a body naming another machine', { body: bodyFor('PG-20261205-1400-fixture', M2, START, END) }, 'approval-body-mismatch'],
    ['a body naming another gap id', { body: bodyFor('PG-other', M1, START, END) }, 'approval-body-mismatch'],
  ];
  for (const [label, over, reason] of cases) {
    it(`ignores and logs ${label}`, () => {
      const h = booked(over);
      expect(h.store.isAdmissionBlocked(inWindow)).toEqual({ blocked: false });
      const l = h.store.list(START + MIN);
      expect(l.gaps).toEqual([]);
      expect(l.ignored).toEqual([expect.objectContaining({ id: 'PG-20261205-1400-fixture', reason })]);
      const ignoredRows = h.log().filter((row) => row.event === 'gap-ignored' && row.reason === reason);
      expect(ignoredRows).toHaveLength(1); // logged once, not on every read
    });
  }

  it('no gap binds when no booking session is configured', () => {
    const h = booked({}, { bookerSession: null });
    expect(h.store.isAdmissionBlocked(inWindow)).toEqual({ blocked: false });
    expect(h.store.list(START + MIN).ignored[0].reason).toBe('no-booking-session-configured');
  });

  it('a resolver that throws reads as unresolved', () => {
    const v = validateGap(gap(), () => { throw new Error('boom'); }, { bookerSession: BOOKER });
    expect(v).toEqual({ binding: false, reason: 'approval-unresolved' });
  });

  it('holdsMain binds only with a resolvable Chief basis naming the record', () => {
    const g = gap({ holdsMain: true, chiefBasisMessageId: 'chief-1' });
    const msgs = new Map<string, ResolvedApproval>([
      ['msg-g1', { delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-g1', M1, START, END) }],
    ]);
    const policy = { bookerSession: BOOKER, bookerMachine: BOOKER_MACHINE, chiefSession: CHIEF };
    const res = (id: string) => msgs.get(id) ?? null;
    expect(validateGap(g, res, policy)).toEqual({ binding: false, reason: 'chief-basis-unresolved' });
    expect(validateGap({ ...g, chiefBasisMessageId: null }, res, policy)).toEqual({ binding: false, reason: 'chief-basis-missing' });
    msgs.set('chief-1', { delivered: true, fromSession: 'not-chief', fromMachine: BOOKER_MACHINE, body: bodyFor('PG-g1', M1, START, END) });
    expect(validateGap(g, res, policy)).toEqual({ binding: false, reason: 'chief-basis-wrong-sender' });
    msgs.set('chief-1', { delivered: true, fromSession: CHIEF, fromMachine: BOOKER_MACHINE, body: 'hold main please' });
    expect(validateGap(g, res, policy)).toEqual({ binding: false, reason: 'chief-basis-body-mismatch' });
    msgs.set('chief-1', { delivered: true, fromSession: CHIEF, fromMachine: BOOKER_MACHINE, body: `Keep main eligible during ${bodyFor('PG-g1', M1, START, END)}` });
    expect(validateGap(g, res, policy)).toEqual({ binding: false, reason: 'chief-basis-body-mismatch' }); // names the window, holds nothing
    msgs.set('chief-1', { delivered: true, fromSession: CHIEF, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-g1', M1, START, END, 'HOLD-MAIN') });
    expect(validateGap(g, res, policy)).toEqual({ binding: true });
  });
});

describe('Expiry: release and prune', () => {
  it('release takes effect at releasedAt', () => {
    const h = harness();
    h.store.book(input());
    const r = h.store.release('PG-20261205-1400-fixture', iso(START + 8 * MIN));
    expect(r).toMatchObject({ ok: true, clamped: false });
    expect(r.ok && r.gap.releasedAt).toBe(iso(START + 8 * MIN));
    expect(h.log().some((row) => row.event === 'released')).toBe(true);
  });

  it('a release later than endAt is clamped to endAt', () => {
    const h = harness();
    h.store.book(input());
    const r = h.store.release('PG-20261205-1400-fixture', iso(END + 30 * MIN));
    expect(r).toMatchObject({ ok: true, clamped: true });
    expect(r.ok && r.gap.releasedAt).toBe(iso(END));
  });

  it('refuses a second release, an unknown id and a bad time', () => {
    const h = harness();
    h.store.book(input());
    expect(h.store.release('PG-20261205-1400-fixture', iso(START)).ok).toBe(true);
    expect(h.store.release('PG-20261205-1400-fixture', iso(START))).toMatchObject({ ok: false, reason: 'already-released' });
    expect(h.store.release('PG-nope', iso(START))).toMatchObject({ ok: false, reason: 'not-found' });
    expect(h.store.release('PG-20261205-1400-fixture', 'not a time')).toMatchObject({ ok: false, reason: 'bad-released-at' });
  });

  it('prune drops rows ended more than 7 days ago and keeps younger ones', () => {
    const h = harness();
    h.store.book(input());
    h.store.book(input({ id: 'PG-later', startAt: iso(START + 2 * 24 * 60 * MIN), drainFrom: undefined, drainBasis: undefined }));
    const r = h.store.prune(END + 7 * 24 * 60 * MIN + MIN);
    expect(r.removed).toEqual(['PG-20261205-1400-fixture']);
    const ids = (JSON.parse(fs.readFileSync(h.store.filePath, 'utf-8')) as { gaps: PlannedGap[] }).gaps.map((g) => g.id);
    expect(ids).toEqual(['PG-later']);
    expect(h.store.prune(END + 7 * 24 * 60 * MIN + MIN).removed).toEqual([]);
    expect(h.log().some((row) => row.event === 'pruned')).toBe(true);
  });

  it('a row exactly 7 days past its end is kept; one minute later it goes', () => {
    const h = harness();
    h.store.book(input());
    expect(h.store.prune(END + 7 * 24 * 60 * MIN).removed).toEqual([]);
    expect(h.store.prune(END + 7 * 24 * 60 * MIN + 1).removed).toEqual(['PG-20261205-1400-fixture']);
  });

  it('list drops a gap at its end and shows live, draining and upcoming states', () => {
    const h = harness();
    h.store.book(input());
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    expect(h.store.list(DRAIN - MIN).gaps[0].state).toBe('upcoming');
    expect(h.store.list(DRAIN).gaps[0].state).toBe('draining');
    expect(h.store.list(START).gaps[0].state).toBe('live');
    expect(h.store.list(END).gaps).toEqual([]);
  });
});

describe('Decision: decideAdmission boundaries', () => {
  const g = gap();
  it('drain: a run expected to end 1 minute before startAt is admitted; 1 minute after is deferred', () => {
    const now = START - 30 * MIN;
    expect(decideAdmission([g], { machine: M1, now, expectedFinishAt: START - MIN })).toEqual({ blocked: false });
    expect(decideAdmission([g], { machine: M1, now, expectedFinishAt: START + MIN })).toMatchObject({ blocked: true, phase: 'drain', gapId: 'PG-g1' });
    expect(decideAdmission([g], { machine: M1, now, expectedFinishAt: START })).toEqual({ blocked: false });
  });

  it('drain starts at drainFrom: one minute before it a run with no estimate is admitted, at it the run is held', () => {
    expect(decideAdmission([g], { machine: M1, now: DRAIN - MIN })).toEqual({ blocked: false });
    expect(decideAdmission([g], { machine: M1, now: DRAIN })).toMatchObject({ blocked: true, phase: 'drain' });
  });

  it('an unknown run length counts as 60 minutes', () => {
    expect(decideAdmission([g], { machine: M1, now: START - 61 * MIN + 10 * MIN })).toMatchObject({ blocked: true, phase: 'drain' });
    const g2 = gap({ drainFrom: iso(START - 120 * MIN) });
    expect(decideAdmission([g2], { machine: M1, now: START - 61 * MIN })).toEqual({ blocked: false });
    expect(decideAdmission([g2], { machine: M1, now: START - 59 * MIN })).toMatchObject({ blocked: true, phase: 'drain' });
  });

  it('refused at startAt (whatever the run length), allowed at endAt', () => {
    expect(decideAdmission([g], { machine: M1, now: START - 1, expectedFinishAt: START - 1 })).toEqual({ blocked: false });
    expect(decideAdmission([g], { machine: M1, now: START, expectedFinishAt: START + 1 })).toMatchObject({ blocked: true, phase: 'window' });
    expect(decideAdmission([g], { machine: M1, now: END - 1 })).toMatchObject({ blocked: true, phase: 'window' });
    expect(decideAdmission([g], { machine: M1, now: END })).toEqual({ blocked: false });
  });

  it('releasedAt ends the gap early, at its own time', () => {
    const rel = gap({ releasedAt: iso(START + 5 * MIN) });
    expect(decideAdmission([rel], { machine: M1, now: START + 5 * MIN - 1 })).toMatchObject({ blocked: true, endAt: iso(START + 5 * MIN) });
    expect(decideAdmission([rel], { machine: M1, now: START + 5 * MIN })).toEqual({ blocked: false });
    const before = gap({ releasedAt: iso(START - 10 * MIN) });
    expect(decideAdmission([before], { machine: M1, now: START - 5 * MIN, expectedFinishAt: START + 60 * MIN })).toEqual({ blocked: false });
    expect(decideAdmission([before], { machine: M1, now: START + MIN })).toEqual({ blocked: false });
  });

  it('a gap released at or before its start never opens, so it has no drain', () => {
    const relAt = START - 10 * MIN;
    const rel = gap({ releasedAt: iso(relAt) });
    const long = START + 30 * MIN;
    // inside the drain, a run ending after startAt is admitted: the window will never open
    expect(decideAdmission([rel], { machine: M1, now: relAt - MIN, expectedFinishAt: long })).toEqual({ blocked: false });
    expect(decideAdmission([rel], { machine: M1, now: relAt, expectedFinishAt: long })).toEqual({ blocked: false });
    const atStart = gap({ releasedAt: iso(START) });
    expect(decideAdmission([atStart], { machine: M1, now: START - 5 * MIN, expectedFinishAt: long })).toEqual({ blocked: false });
    // released one minute after start: the drain before it still holds
    const after = gap({ releasedAt: iso(START + MIN) });
    expect(decideAdmission([after], { machine: M1, now: START - 5 * MIN, expectedFinishAt: long })).toMatchObject({ blocked: true, phase: 'drain' });
  });

  it('list() does not show a gap released before its start as draining', () => {
    const h = harness();
    h.store.book(input());
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    expect(h.store.list(START - 10 * MIN).gaps[0].state).toBe('draining');
    h.store.release('PG-20261205-1400-fixture', iso(START - 20 * MIN));
    expect(h.store.list(START - 10 * MIN).gaps).toEqual([]);
    expect(h.store.list(START - 10 * MIN).ignored).toEqual([]);
  });

  it('a released time after endAt changes nothing (never later than endAt)', () => {
    const late = gap({ releasedAt: iso(END + 60 * MIN) });
    expect(decideAdmission([late], { machine: M1, now: END })).toEqual({ blocked: false });
  });

  it('main is unaffected during the drain and the window unless the gap holds main', () => {
    expect(decideAdmission([g], { machine: M1, now: START + MIN, isMain: true })).toEqual({ blocked: false });
    expect(decideAdmission([g], { machine: M1, now: START - 10 * MIN, expectedFinishAt: START + 30 * MIN, isMain: true })).toEqual({ blocked: false });
    const hm = gap({ holdsMain: true, chiefBasisMessageId: 'c' });
    expect(decideAdmission([hm], { machine: M1, now: START + MIN, isMain: true })).toMatchObject({ blocked: true, phase: 'window' });
    expect(decideAdmission([hm], { machine: M1, now: START - 10 * MIN, expectedFinishAt: START + 30 * MIN, isMain: true })).toMatchObject({ blocked: true, phase: 'drain' });
  });

  it('another machine is not blocked; the earliest blocking gap is named', () => {
    expect(decideAdmission([g], { machine: M2, now: START + MIN })).toEqual({ blocked: false });
    const second = gap({ id: 'PG-g2', startAt: iso(END), endAt: iso(END + 30 * MIN), drainFrom: iso(START) });
    expect(decideAdmission([second, g], { machine: M1, now: START + MIN })).toMatchObject({ gapId: 'PG-g1', phase: 'window' });
    // once g ends, the next gap (which starts at g's end) is the one named
    expect(decideAdmission([second, g], { machine: M1, now: END, expectedFinishAt: END + MIN })).toMatchObject({ gapId: 'PG-g2', phase: 'window' });
  });

  it('a malformed row never blocks', () => {
    const broken = { ...gap(), endAt: 'soon' } as unknown as PlannedGap;
    expect(decideAdmission([broken], { machine: M1, now: START + MIN })).toEqual({ blocked: false });
  });
});

describe('Daily alarm: reported, never refused', () => {
  it('flags more than 240 minutes in a day; 240 exactly is not an alarm', () => {
    const h = harness();
    const day = Date.parse('2026-12-06T00:00:00.000Z');
    const book = (id: string, startMin: number, minutes: number, msgId: string) => {
      h.approve(msgId, id, M1, day + startMin * MIN, day + (startMin + minutes) * MIN);
      return h.store.book(input({ id, startAt: iso(day + startMin * MIN), durationMinutes: minutes, marginMinutes: 0, drainFrom: undefined, drainBasis: undefined, approvalMessageId: msgId }));
    };
    // Eight 30-minute gaps, each 10 minutes after the last (the spacing rule): 240 minutes.
    const ids: string[] = [];
    let last: ReturnType<typeof book> | null = null;
    for (let i = 0; i < 8; i++) {
      const id = `PG-a${i}`;
      ids.push(id);
      last = book(id, 60 + i * 40, 30, `a${i}`);
      expect(last.ok).toBe(true);
    }
    expect(last && last.ok && last.daily).toMatchObject({ minutes: 240, alarm: false });
    const third = book('PG-c', 60 + 8 * 40, 10, 'c');
    expect(third.ok).toBe(true); // never refused
    expect(third.ok && third.daily).toMatchObject({ minutes: 250, alarm: true });
    expect(h.store.dailyGapMinutes(M1, '2026-12-06')).toMatchObject({ minutes: 250, alarm: true, gapIds: [...ids, 'PG-c'] });
    expect(h.store.dailyGapMinutes(M2, '2026-12-06')).toMatchObject({ minutes: 0, alarm: false });
    expect(h.log().find((row) => row.event === 'booked' && (row.gap as PlannedGap).id === 'PG-c')).toMatchObject({ dailyAlarm: true });
  });

  it('counts only binding (approved) gaps', () => {
    const h = harness();
    const day = Date.parse('2026-12-06T00:00:00.000Z');
    const r = h.store.book(input({ id: 'PG-unapproved', startAt: iso(day + 60 * MIN), durationMinutes: 30, marginMinutes: 0, drainFrom: undefined, drainBasis: undefined, approvalMessageId: 'none' }));
    expect(r.ok && r.daily).toMatchObject({ minutes: 0, alarm: false });
    expect(h.store.dailyGapMinutes(M1, '2026-12-06')).toMatchObject({ minutes: 0, alarm: false, gapIds: [] });
    h.approve('none', 'PG-unapproved', M1, day + 60 * MIN, day + 90 * MIN);
    expect(h.store.dailyGapMinutes(M1, '2026-12-06')).toMatchObject({ minutes: 30, alarm: false });
  });

  it('daysOverlapped names each UTC day a gap crosses', () => {
    const day = Date.parse('2026-12-06T00:00:00.000Z');
    expect(daysOverlapped(gap({ startAt: iso(day - 30 * MIN), endAt: iso(day + 30 * MIN), drainFrom: iso(day - 60 * MIN) }))).toEqual(['2026-12-05', '2026-12-06']);
    expect(daysOverlapped(gap({ startAt: iso(day - 30 * MIN), endAt: iso(day), drainFrom: iso(day - 60 * MIN) }))).toEqual(['2026-12-05']);
    expect(daysOverlapped(gap({ startAt: iso(day), endAt: iso(day + 30 * MIN), drainFrom: iso(day - 60 * MIN), releasedAt: iso(day - MIN) }))).toEqual([]);
  });

  it('counts only the part of a gap inside the day, and a released gap up to its release', () => {
    const day = Date.parse('2026-12-06T00:00:00.000Z');
    const g = gap({ startAt: iso(day - 30 * MIN), endAt: iso(day + 30 * MIN), drainFrom: iso(day - 60 * MIN) });
    expect(computeDailyGapMinutes([g], M1, '2026-12-06').minutes).toBe(30);
    expect(computeDailyGapMinutes([{ ...g, releasedAt: iso(day + 10 * MIN) }], M1, '2026-12-06').minutes).toBe(10);
    expect(computeDailyGapMinutes([g], M1, 'not-a-day').minutes).toBe(0);
  });
});

describe('messageStoreApprovalResolver', () => {
  function writeMessage(stateDir: string, sub: 'store' | 'store/ab' | 'archive', id: string, phase: string, from: { session: string; machine: string }, body: string) {
    const dir = path.join(stateDir, 'messages', sub);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({
      schemaVersion: 1,
      message: { id, from: { agent: 'a', ...from }, to: { agent: 'a', session: 'x', machine: 'local' }, type: 'handoff', priority: 'high', subject: 'Booked', body, createdAt: iso(NOW) },
      delivery: { phase, transitions: [], attempts: 1 },
    }));
  }

  it('resolves a delivered message from the store, then the archive', () => {
    const stateDir = tmpState();
    writeMessage(stateDir, 'store', 'm-1', 'delivered', { session: BOOKER, machine: BOOKER_MACHINE }, 'body one');
    writeMessage(stateDir, 'archive', 'm-2', 'read', { session: BOOKER, machine: BOOKER_MACHINE }, 'body two');
    writeMessage(stateDir, 'store', 'm-3', 'sent', { session: BOOKER, machine: BOOKER_MACHINE }, 'body three');
    const r = messageStoreApprovalResolver(stateDir);
    expect(r('m-1')).toEqual({ delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: 'body one\nBooked' });
    expect(r('m-2')).toMatchObject({ delivered: true, body: 'body two\nBooked' });
    expect(r('m-3')).toMatchObject({ delivered: false });
    expect(r('missing')).toBeNull();
    expect(r('../etc/passwd')).toBeNull();
  });

  it('reads a message that moved to its subfolder with the same checks as before', () => {
    const stateDir = tmpState();
    const booking = bodyFor('PG-g1', M1, START, END);
    writeMessage(stateDir, 'store/ab', 'ab-1', 'read', { session: BOOKER, machine: BOOKER_MACHINE }, booking);
    writeMessage(stateDir, 'store/ab', 'ab-2', 'read', { session: BOOKER, machine: BOOKER_MACHINE }, 'Not approved.');
    writeMessage(stateDir, 'store/ab', 'ab-3', 'read', { session: 'someone-else', machine: BOOKER_MACHINE }, booking);
    const r = messageStoreApprovalResolver(stateDir);
    const verdict = (approvalMessageId: string) => validateGap({ ...gap(), approvalMessageId }, r, { bookerSession: BOOKER });
    expect(verdict('ab-1')).toEqual({ binding: true });
    expect(verdict('ab-2')).toEqual({ binding: false, reason: 'approval-body-mismatch' });
    expect(verdict('ab-3').binding).toBe(false);
    expect(r('ab')).toBeNull();
  });
});

describe('readPlannedGapDeferrals', () => {
  it('reads planned-gap-deferred rows from the audit log, filtered to known gaps', () => {
    const stateDir = tmpState();
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    const rows = [
      { ts: iso(START), event: 'queue', pr: 1 },
      { ts: iso(START), event: 'planned-gap-deferred', gapId: 'PG-a', pr: 4245, head: 'a'.repeat(40) },
      { ts: iso(START), event: 'planned-gap-deferred', gapId: 'PG-gone', pr: 9, head: 'b'.repeat(40) },
    ];
    fs.writeFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'torn line\n' + rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    expect(readPlannedGapDeferrals(stateDir, { gapIds: new Set(['PG-a']) })).toEqual([{ ts: iso(START), gapId: 'PG-a', pr: 4245, head: 'a'.repeat(40) }]);
    expect(readPlannedGapDeferrals(stateDir)).toHaveLength(2);
    expect(readPlannedGapDeferrals(tmpState())).toEqual([]);
  });
});

describe('Review round 1: tighter approval, sizing and visibility', () => {
  it('holdsMain never binds without a configured Chief session, nor on the booking message itself', () => {
    const g = gap({ holdsMain: true, chiefBasisMessageId: 'chief-1' });
    const msgs = new Map<string, ResolvedApproval>([
      ['msg-g1', { delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-g1', M1, START, END) }],
      ['chief-1', { delivered: true, fromSession: CHIEF, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-g1', M1, START, END, 'HOLD-MAIN') }],
    ]);
    const res = (id: string) => msgs.get(id) ?? null;
    expect(validateGap(g, res, { bookerSession: BOOKER })).toEqual({ binding: false, reason: 'chief-not-configured' });
    expect(validateGap({ ...g, chiefBasisMessageId: 'msg-g1' }, res, { bookerSession: BOOKER, chiefSession: CHIEF })).toEqual({ binding: false, reason: 'chief-basis-same-as-approval' });
    expect(validateGap(g, res, { bookerSession: BOOKER, chiefSession: CHIEF })).toEqual({ binding: true });
    expect(validateGap(g, res, { bookerSession: BOOKER, chiefSession: BOOKER })).toEqual({ binding: false, reason: 'chief-same-as-booker' });
  });

  it('booking refuses a Chief basis equal to the approval and a local-time start', () => {
    const h = harness();
    expect(h.store.book(input({ holdsMain: true, chiefBasisMessageId: 'msg-1' }))).toMatchObject({ ok: false, reason: 'chief-basis-same-as-approval' });
    expect(h.store.book(input({ startAt: '2026-12-05 14:00' }))).toMatchObject({ ok: false, reason: 'bad-start' });
    expect(h.store.book(input()).ok).toBe(true);
    expect(h.store.release('PG-20261205-1400-fixture', '2026-12-05 14:05')).toEqual({ ok: false, reason: 'bad-released-at' });
  });

  it('an action line ending in CRLF still counts', () => {
    const h = harness();
    h.store.book(input());
    h.messages.set('msg-1', { delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-20261205-1400-fixture', M1, START, END).replace('\n', '\r\n') });
    expect(h.store.isAdmissionBlocked({ machine: M1, now: START + MIN }).blocked).toBe(true);
  });

  it('a run whose own estimate crosses the window start is held even before the drain begins', () => {
    const g = gap();
    const before = DRAIN - 30 * MIN;
    expect(decideAdmission([g], { machine: M1, now: before, expectedFinishAt: START + MIN })).toMatchObject({ blocked: true, phase: 'drain', gapId: 'PG-g1' });
    expect(decideAdmission([g], { machine: M1, now: before, expectedFinishAt: START })).toEqual({ blocked: false });
    expect(decideAdmission([g], { machine: M1, now: before })).toEqual({ blocked: false }); // no estimate: the 60-minute guess applies only inside the drain
  });

  it('a gap released before its start holds no time, so a replacement over it books', () => {
    const h = harness();
    expect(h.store.book(input({ id: 'PG-first' })).ok).toBe(true);
    expect(h.store.release('PG-first', iso(START - 10 * MIN)).ok).toBe(true);
    const r = h.store.book(input({ id: 'PG-second', startAt: iso(START - 15 * MIN), drainFrom: undefined, drainBasis: undefined, durationMinutes: 25, marginMinutes: 5 }));
    expect(r.ok).toBe(true);
  });

  it('refuses a window longer than 30 minutes and overlong text instead of cutting it', () => {
    const h = harness();
    expect(PLANNED_GAP_LIMITS.maxWindowMs).toBe(30 * MIN);
    const long = h.store.book(input({ durationMinutes: 30, marginMinutes: 1 }));
    expect(long).toMatchObject({ ok: false, reason: 'window-too-long' });
    expect(long.ok === false && long.detail).toContain('30 minutes');
    expect(h.log().some((row) => row.event === 'book-refused' && row.reason === 'window-too-long')).toBe(true);
    expect(h.store.book(input({ durationMinutes: 25, marginMinutes: 5 })).ok).toBe(true);
    const h2 = harness();
    expect(h2.store.book(input({ purpose: 'p'.repeat(301) }))).toMatchObject({ ok: false, reason: 'text-too-long' });
    expect(h2.store.book(input({ purpose: 'p'.repeat(300) })).ok).toBe(true);
  });

  it('a stored row with a numeric or local-time start is malformed', () => {
    expect(validateGap({ ...gap(), startAt: START } as unknown as PlannedGap, () => null, { bookerSession: BOOKER })).toEqual({ binding: false, reason: 'malformed' });
    expect(validateGap({ ...gap(), startAt: '2026-12-05 14:00' }, () => null, { bookerSession: BOOKER })).toEqual({ binding: false, reason: 'malformed' });
  });

  it('a message whose sender claim the router overrode names no sender', () => {
    const stateDir = tmpState();
    const dir = path.join(stateDir, 'messages', 'store');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'm-r.json'), JSON.stringify({
      schemaVersion: 1,
      message: { id: 'm-r', from: { agent: 'a', session: BOOKER, machine: BOOKER_MACHINE, requested: { agent: 'other-agent', machine: 'm_x' } }, to: { agent: 'a', session: 'x', machine: 'local' }, type: 'handoff', priority: 'high', subject: 'Booked', body: 'b', createdAt: iso(NOW) },
      delivery: { phase: 'delivered', transitions: [], attempts: 1 },
    }));
    expect(messageStoreApprovalResolver(stateDir)('m-r')).toMatchObject({ delivered: true, fromSession: null });
  });

  it('only the first line decides: a reply quoting the BOOK line further down does not count', () => {
    const h = harness();
    h.store.book(input());
    h.messages.set('msg-1', { delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: `Declined, see below.\n${bodyFor('PG-20261205-1400-fixture', M1, START, END)}` });
    expect(h.store.isAdmissionBlocked({ machine: M1, now: START + MIN })).toEqual({ blocked: false });
    expect(h.store.list(START + MIN).ignored[0].reason).toBe('approval-body-mismatch');
  });

  it('an edited window size, or two overlapping rows from an edited or restored file, do not bind', () => {
    const h = harness();
    h.store.book(input());
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    const [row] = h.store.rows() as PlannedGap[];
    fs.writeFileSync(h.store.filePath, JSON.stringify({ gaps: [{ ...row, startAt: iso(START - 10 * MIN) }] }));
    expect(h.store.list(START + MIN).ignored[0].reason).toBe('window-size-mismatch');
    const other = { ...row, id: 'PG-other', approvalMessageId: 'msg-2', startAt: iso(START + 10 * MIN), endAt: iso(END + 10 * MIN) };
    h.approve('msg-2', 'PG-other', M1, START + 10 * MIN, END + 10 * MIN);
    fs.writeFileSync(h.store.filePath, JSON.stringify({ gaps: [row, other] }));
    expect(h.store.isAdmissionBlocked({ machine: M1, now: START + 11 * MIN })).toEqual({ blocked: false });
    expect(h.store.list(START + 11 * MIN).ignored.map((g) => g.reason)).toEqual(['overlapping-rows', 'overlapping-rows']);
  });

  it('a drain start edited onto the window start does not bind: the message names a time the row no longer has', () => {
    const h = harness();
    h.store.book(input());
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    const [row] = h.store.rows() as PlannedGap[];
    fs.writeFileSync(h.store.filePath, JSON.stringify({ gaps: [{ ...row, drainFrom: row.startAt }] }));
    expect(h.store.list(START + MIN).ignored[0].reason).toBe('approval-body-mismatch');
  });

  it('the daily alarm compares the exact time: 240 minutes and 20 seconds is an alarm', () => {
    const day = Date.parse('2026-12-07T00:00:00.000Z');
    const g = gap({ startAt: iso(day), endAt: iso(day + 240 * MIN + 20_000), drainFrom: iso(day - MIN) });
    expect(computeDailyGapMinutes([g], M1, '2026-12-07')).toMatchObject({ minutes: 240, alarm: true });
  });

  it('a held write lock refuses the call; a stale one is cleared', () => {
    const h = harness();
    fs.mkdirSync(path.dirname(h.store.filePath), { recursive: true });
    const lock = `${h.store.filePath}.lock`;
    fs.writeFileSync(lock, '1');
    expect(h.store.book(input())).toEqual({ ok: false, reason: 'record-busy' });
    const old = (Date.now() - 10 * 60_000) / 1000; // older than the 5-minute stale age
    fs.utimesSync(lock, old, old);
    expect(h.store.book(input()).ok).toBe(true);
    expect(fs.existsSync(lock)).toBe(false);
  });

  it('a write is refused when the record changed after it was read', () => {
    const h = harness();
    expect(h.store.book(input()).ok).toBe(true);
    const w = (h.store as unknown as { writeRows(g: unknown[], raw: string | null): boolean }).writeRows.bind(h.store);
    expect(w([], 'stale text')).toBe(false);
    expect(w([], null)).toBe(false); // the file exists now
    expect(h.store.rows()).toHaveLength(1);
  });

  it('snapshot classifies once and lists every binding gap; the held-back read says when it may be short', () => {
    const h = harness();
    h.store.book(input());
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    const snap = h.store.snapshot(START + MIN);
    expect(snap.binding.map((g) => g.id)).toEqual(['PG-20261205-1400-fixture']);
    expect(snap.list).toEqual(h.store.list(START + MIN));
    const stateDir = tmpState();
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    const row = (n: number) => JSON.stringify({ ts: iso(START), event: 'planned-gap-deferred', gapId: 'PG-a', pr: n, head: 'c'.repeat(40) });
    fs.writeFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), [1, 2, 3].map(row).join('\n') + '\n');
    expect(readPlannedGapDeferralsWithMeta(stateDir).truncated).toBe(false);
    expect(readPlannedGapDeferralsWithMeta(stateDir, { limit: 2 })).toMatchObject({ truncated: true, rows: [expect.objectContaining({ pr: 2 }), expect.objectContaining({ pr: 3 })] });
    expect(readPlannedGapDeferralsWithMeta(stateDir, { tailBytes: 50 }).truncated).toBe(true);
    expect(readPlannedGapDeferralsWithMeta(tmpState())).toEqual({ rows: [], truncated: false, readError: null });
    const dirLog = tmpState();
    fs.mkdirSync(path.join(dirLog, 'logs', 'local-verify.jsonl'), { recursive: true }); // a directory: exists but cannot be read as a log
    expect(readPlannedGapDeferralsWithMeta(dirLog)).toMatchObject({ rows: [], readError: 'audit-log-unreadable' });
  });
});

describe('Size and spacing limits', () => {
  it('a hand-written row longer than 30 minutes never binds', () => {
    const long = gap({ endAt: iso(START + 40 * MIN), durationMinutes: 35, marginMinutes: 5 });
    const resolver = () => ({ delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-g1', M1, START, START + 40 * MIN) });
    expect(validateGap(long, resolver, { bookerSession: BOOKER, bookerMachine: BOOKER_MACHINE })).toEqual({ binding: false, reason: 'window-too-long' });
    const ok = gap({ endAt: iso(START + 30 * MIN), durationMinutes: 25, marginMinutes: 5 });
    const okResolver = () => ({ delivered: true, fromSession: BOOKER, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-g1', M1, START, START + 30 * MIN) });
    expect(validateGap(ok, okResolver, { bookerSession: BOOKER, bookerMachine: BOOKER_MACHINE })).toEqual({ binding: true });
  });

  it("refuses a gap starting within 10 minutes of the end of the same booker's previous gap on the machine", () => {
    expect(PLANNED_GAP_LIMITS.minGapBetweenOwnBookingsMs).toBe(10 * MIN);
    const h = harness();
    expect(h.store.book(input()).ok).toBe(true); // [START, END)
    const soon = h.store.book(input({ id: 'PG-soon', startAt: iso(END + 9 * MIN), drainFrom: undefined, drainBasis: undefined }));
    expect(soon).toMatchObject({ ok: false, reason: 'too-soon-after-own-gap', conflictWith: 'PG-20261205-1400-fixture' });
    expect(soon.ok === false && soon.detail).toContain('10 minutes');
    // Booked in the other order: the earlier gap may not end within 10 minutes of the later one's start.
    const before = h.store.book(input({ id: 'PG-before', startAt: iso(START - 25 * MIN), drainFrom: undefined, drainBasis: undefined, durationMinutes: 15, marginMinutes: 5 }));
    expect(before).toMatchObject({ ok: false, reason: 'too-soon-after-own-gap' });
    // Exactly 10 minutes, another machine, or another booker: allowed.
    expect(h.store.book(input({ id: 'PG-ten', startAt: iso(END + 10 * MIN), drainFrom: undefined, drainBasis: undefined })).ok).toBe(true);
    expect(h.store.book(input({ id: 'PG-m2', machine: M2, startAt: iso(END), drainFrom: undefined, drainBasis: undefined })).ok).toBe(true);
    expect(h.store.book(input({ id: 'PG-other', startAt: iso(END + 60 * MIN), drainFrom: undefined, drainBasis: undefined, bookedBy: 'other-booker' })).ok).toBe(true);
    expect(h.log().some((row) => row.event === 'book-refused' && row.reason === 'too-soon-after-own-gap')).toBe(true);
  });

  it("a too-soon gap books with the Chief's basis id, and binds only when that basis checks out", () => {
    const h = harness();
    expect(h.store.book(input()).ok).toBe(true);
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    const s2 = END + 5 * MIN;
    const e2 = s2 + 20 * MIN;
    const r = h.store.book(input({ id: 'PG-chief', startAt: iso(s2), drainFrom: undefined, drainBasis: undefined, approvalMessageId: 'msg-2', chiefBasisMessageId: 'msg-chief' }));
    expect(r.ok).toBe(true);
    h.approve('msg-2', 'PG-chief', M1, s2, e2);
    // No Chief message yet: the later gap does not bind, the earlier one does.
    expect(h.store.list(START - MIN).gaps.map((g) => g.id)).toEqual(['PG-20261205-1400-fixture']);
    expect(h.store.list(START - MIN).ignored).toEqual([expect.objectContaining({ id: 'PG-chief', reason: 'too-soon-after-own-gap' })]);
    h.messages.set('msg-chief', { delivered: true, fromSession: CHIEF, fromMachine: BOOKER_MACHINE, body: bodyFor('PG-chief', M1, s2, e2, 'HOLD-MAIN', s2 - 60 * MIN) });
    expect(h.store.list(START - MIN).gaps.map((g) => g.id)).toEqual(['PG-20261205-1400-fixture', 'PG-chief']);
  });

  it('a hand-written too-soon row from the same booker does not bind', () => {
    const h = harness();
    expect(h.store.book(input()).ok).toBe(true);
    h.approve('msg-1', 'PG-20261205-1400-fixture', M1, START, END);
    const s2 = END + 2 * MIN;
    const row = gap({ id: 'PG-hand', startAt: iso(s2), endAt: iso(s2 + 20 * MIN), drainFrom: iso(s2 - 60 * MIN), approvalMessageId: 'msg-hand' });
    const file = JSON.parse(fs.readFileSync(h.store.filePath, 'utf-8')) as { gaps: unknown[] };
    fs.writeFileSync(h.store.filePath, JSON.stringify({ gaps: [...file.gaps, row] }));
    h.approve('msg-hand', 'PG-hand', M1, s2, s2 + 20 * MIN);
    expect(h.store.isAdmissionBlocked({ machine: M1, now: s2 + MIN })).toEqual({ blocked: false });
    expect(h.store.isAdmissionBlocked({ machine: M1, now: START + MIN })).toMatchObject({ blocked: true, gapId: 'PG-20261205-1400-fixture' });
  });

  it('windowOnly (a ladder car): the drain never holds it, the window does', () => {
    const g = gap();
    expect(decideAdmission([g], { machine: M1, now: START - 10 * MIN })).toMatchObject({ blocked: true, phase: 'drain' });
    expect(decideAdmission([g], { machine: M1, now: START - 10 * MIN, windowOnly: true })).toEqual({ blocked: false });
    expect(decideAdmission([g], { machine: M1, now: START - 10 * MIN, windowOnly: true, expectedFinishAt: START + 30 * MIN })).toEqual({ blocked: false });
    expect(decideAdmission([g], { machine: M1, now: START + MIN, windowOnly: true })).toMatchObject({ blocked: true, phase: 'window' });
    expect(decideAdmission([g], { machine: M1, now: END, windowOnly: true })).toEqual({ blocked: false });
  });
});
