/**
 * Tier 1 — the check-in reminder reconciler (the stateful half).
 * Spec: docs/specs/dated-commitment-reminder.md (ACT-724).
 *
 * The pure due-predicate is covered in check-in-reminder-core.test.ts. What is
 * tested HERE is everything that can go wrong once real state and a real
 * transport are involved: exactly-once under repetition, the stamp-before-send
 * ordering, what happens when the send fails, and the bounded blast radius.
 */
import { describe, it, expect, vi } from 'vitest';
import { CheckInReminderReconciler } from '../../src/monitoring/CheckInReminderReconciler.js';
import type { Commitment } from '../../src/monitoring/CommitmentTracker.js';
import * as handoff from '../../src/monitoring/promiseHandoff.js';
import * as lateCore from '../../src/monitoring/lateNoticeCore.js';
import { sleepWork } from '../../src/monitoring/SleepController.js';
import { CHECK_IN_MAX_ATTEMPTS } from '../../src/monitoring/checkInReminderCore.js';

const NOW = Date.parse('2026-07-25T12:00:00.000Z');
const PAST = '2026-07-25T11:00:00.000Z';
const FUTURE = '2026-07-25T13:00:00.000Z';

function commitment(over: Partial<Commitment> = {}): Commitment {
  return {
    id: 'CMT-1',
    userRequest: 'report back on the benchmark refresh',
    status: 'pending',
    topicId: 33368,
    checkInAt: PAST,
    ...over,
  } as Commitment;
}

/** A store with the real CAS shape: mutate applies fn and persists. */
function fakeTracker(initial: Commitment[]) {
  const rows = new Map(initial.map((c) => [c.id, { ...c }]));
  return {
    getAll: () => [...rows.values()],
    mutate: vi.fn(async (id: string, fn: (c: Commitment) => Commitment) => {
      const cur = rows.get(id);
      if (!cur) throw new Error(`no such commitment ${id}`);
      const next = fn({ ...cur });
      rows.set(id, next);
      return next;
    }),
    _rows: rows,
  };
}

function make(
  initial: Commitment[],
  over: { dryRun?: boolean; enabled?: boolean; maxPerPass?: number; send?: any } = {},
) {
  const tracker = fakeTracker(initial);
  const send = over.send ?? vi.fn(async () => undefined);
  const r = new CheckInReminderReconciler(
    { tracker: tracker as any, send, now: () => NOW, log: () => {} },
    {
      enabled: over.enabled ?? true,
      dryRun: over.dryRun ?? false,
      ...(over.maxPerPass !== undefined ? { maxPerPass: over.maxPerPass } : {}),
    },
  );
  return { r, tracker, send };
}

describe('the happy path', () => {
  it('sends one reminder to the commitment topic and stamps it', async () => {
    const { r, tracker, send } = make([commitment()]);
    const rep = await r.runPass();

    expect(rep.ran).toBe(true);
    expect(rep.due).toBe(1);
    expect(rep.sent).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe(33368);
    expect(send.mock.calls[0][1]).toContain('report back on the benchmark refresh');
    expect(tracker._rows.get('CMT-1')?.checkInReminderSentAt).toBe(new Date(NOW).toISOString());
  });
});

describe('exactly once — the property the whole feature rests on', () => {
  it('a second pass over the same state sends nothing', async () => {
    const { r, send } = make([commitment()]);
    await r.runPass();
    const second = await r.runPass();

    expect(send).toHaveBeenCalledTimes(1);
    expect(second.sent).toBe(0);
    expect(second.due).toBe(0);
    expect(second.skippedByReason['already-reminded']).toBe(1);
  });

  it('ten consecutive passes still send exactly one', async () => {
    const { r, send } = make([commitment()]);
    for (let i = 0; i < 10; i++) await r.runPass();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a commitment already stamped by another machine is never re-sent', async () => {
    const { r, send } = make([commitment({ checkInReminderSentAt: '2026-07-25T11:30:00.000Z' })]);
    const rep = await r.runPass();
    expect(send).not.toHaveBeenCalled();
    expect(rep.sent).toBe(0);
  });

  it('a crash between send and stamp re-sends, and the relay absorbs the duplicate', async () => {
    // The cost of send-then-stamp, stated honestly: the reminder can be sent
    // twice if the process dies before stamping. That is ACCEPTED here because
    // the relay's content dedup drops an identical message to the same topic
    // inside its window — the platform already solves it. What must NOT happen
    // is the reverse trade: a failed send marked as delivered.
    const { r, tracker, send } = make([commitment()]);
    // First pass: send succeeds, stamping fails (the crash window).
    tracker.mutate
      .mockImplementationOnce(async (id: string, fn: any) => {
        const cur = tracker._rows.get(id)!;
        const next = fn({ ...cur });
        tracker._rows.set(id, next);
        return next;
      }) // attempts++
      .mockImplementationOnce(async () => {
        throw new Error('died before stamping');
      });
    const first = await r.runPass();
    expect(send).toHaveBeenCalledTimes(1);
    expect(first.sent).toBe(1);
    expect(first.errors.some((e) => e.error.includes('sent-but-unstamped'))).toBe(true);

    // Second pass re-sends because no stamp exists — correct, and deduped downstream.
    await r.runPass();
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('teardown needs no teardown', () => {
  it.each(['delivered', 'withdrawn', 'expired'] as const)(
    'a %s commitment past its date is never reminded',
    async (status) => {
      const { r, send } = make([commitment({ status: status as any })]);
      const rep = await r.runPass();
      expect(send).not.toHaveBeenCalled();
      expect(rep.skippedByReason['not-open']).toBe(1);
    },
  );

  it('a future-dated commitment waits', async () => {
    const { r, send } = make([commitment({ checkInAt: FUTURE })]);
    const rep = await r.runPass();
    expect(send).not.toHaveBeenCalled();
    expect(rep.skippedByReason['not-yet-due']).toBe(1);
  });
});

describe('when the send fails', () => {
  it('does NOT mark it sent — the failure that would silently drop the promise', async () => {
    // THE regression test for the review finding. An earlier draft stamped
    // before sending, so a transport failure left the commitment marked
    // delivered and permanently ineligible: a reminder the user never got,
    // recorded as one they did.
    const send = vi.fn(async () => {
      throw new Error('telegram down');
    });
    const { r, tracker } = make([commitment()], { send });
    const rep = await r.runPass();

    expect(rep.failed).toBe(1);
    expect(rep.sent).toBe(0);
    const row = tracker._rows.get('CMT-1')!;
    expect(row.checkInReminderSentAt, 'a failed send must NEVER read as sent').toBeUndefined();
    expect(row.checkInReminderAttempts).toBe(1);
    expect(row.checkInReminderFailedAt, 'not given up yet — retries remain').toBeUndefined();
  });

  it('retries on later passes, then gives up LOUDLY at the cap', async () => {
    const send = vi.fn(async () => {
      throw new Error('telegram down');
    });
    const lines: string[] = [];
    const tracker = fakeTracker([commitment()]);
    const r = new CheckInReminderReconciler(
      { tracker: tracker as any, send, now: () => NOW, log: (l) => lines.push(l) },
      { enabled: true, dryRun: false },
    );

    for (let i = 0; i < CHECK_IN_MAX_ATTEMPTS; i++) await r.runPass();

    expect(send).toHaveBeenCalledTimes(CHECK_IN_MAX_ATTEMPTS);
    const row = tracker._rows.get('CMT-1')!;
    expect(row.checkInReminderAttempts).toBe(CHECK_IN_MAX_ATTEMPTS);
    expect(row.checkInReminderFailedAt, 'exhaustion is recorded, not hidden').toBeTruthy();
    expect(row.checkInReminderSentAt, 'still never claims delivery').toBeUndefined();
    expect(lines.some((l) => l.includes('GIVING UP') && l.includes('UNDELIVERED'))).toBe(true);

    // And it stops — a broken transport is not hammered forever.
    const after = await r.runPass();
    expect(send).toHaveBeenCalledTimes(CHECK_IN_MAX_ATTEMPTS);
    expect(after.skippedByReason['retries-exhausted']).toBe(1);
  });

  it('a transient failure followed by success delivers, and marks sent only then', async () => {
    let calls = 0;
    const send = vi.fn(async () => {
      calls++;
      if (calls === 1) throw new Error('blip');
      return undefined;
    });
    const { r, tracker } = make([commitment()], { send });
    await r.runPass();
    expect(tracker._rows.get('CMT-1')?.checkInReminderSentAt).toBeUndefined();
    const second = await r.runPass();
    expect(second.sent).toBe(1);
    expect(tracker._rows.get('CMT-1')?.checkInReminderSentAt).toBeTruthy();
  });

  it('one failing commitment does not strand the others in the batch', async () => {
    const send = vi.fn(async (topicId: number) => {
      if (topicId === 1) throw new Error('boom');
      return undefined;
    });
    const { r } = make(
      [
        commitment({ id: 'A', topicId: 1 }),
        commitment({ id: 'B', topicId: 2 }),
        commitment({ id: 'C', topicId: 3 }),
      ],
      { send },
    );
    const rep = await r.runPass();
    expect(rep.sent).toBe(2);
    expect(rep.failed).toBe(1);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('a mutate failure is contained and reported, never thrown out of the pass', async () => {
    const { r, tracker, send } = make([commitment({ id: 'A' }), commitment({ id: 'B', topicId: 2 })]);
    tracker.mutate.mockImplementationOnce(async () => {
      throw new Error('store locked');
    });
    const rep = await r.runPass();
    expect(rep.errors.some((e) => e.error.includes('store locked'))).toBe(true);
    // B still gets its reminder.
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('bounded blast radius', () => {
  it('caps a pass and says so, deferring the rest', async () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      commitment({ id: `CMT-${i}`, topicId: 1000 + i }),
    );
    const { r, send } = make(many, { maxPerPass: 3 });
    const rep = await r.runPass();
    expect(rep.sent).toBe(3);
    expect(rep.capped).toBe(7);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('the deferred remainder is picked up by later passes, each exactly once', async () => {
    const many = Array.from({ length: 5 }, (_, i) => commitment({ id: `CMT-${i}`, topicId: 1000 + i }));
    const { r, send } = make(many, { maxPerPass: 2 });
    await r.runPass();
    await r.runPass();
    await r.runPass();
    expect(send).toHaveBeenCalledTimes(5);
    const ids = send.mock.calls.map((c: any[]) => c[0]).sort();
    expect(new Set(ids).size).toBe(5); // no duplicates
  });
});

describe('gating', () => {
  it('disabled: does nothing at all', async () => {
    const { r, send } = make([commitment()], { enabled: false });
    const rep = await r.runPass();
    expect(rep.ran).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('dryRun: decides and counts, but sends nothing and stamps nothing', async () => {
    const { r, tracker, send } = make([commitment()], { dryRun: true });
    const rep = await r.runPass();
    expect(rep.ran).toBe(true);
    expect(rep.dryRun).toBe(true);
    expect(rep.wouldSend).toBe(1);
    expect(rep.sent).toBe(0);
    expect(send).not.toHaveBeenCalled();
    // Critically: no stamp, so flipping dryRun off later still delivers.
    expect(tracker._rows.get('CMT-1')?.checkInReminderSentAt).toBeUndefined();
  });
});

describe('silent pickup before a promise falls due', () => {
  const at = (hours: number) => new Date(NOW + hours * 3600_000).toISOString();
  const row = (topicId: number, fields: Partial<Commitment>) => commitment({
    id: `promise-${topicId}`, topicId, checkInAt: undefined, createdAt: at(-2),
    agentResponse: 'Check the clay samples.', ownerMachineId: 'east', ...fields,
  });
  function setup(rows: Commitment[]) {
    const tracker = fakeTracker(rows);
    const pickup = {
      inspect: vi.fn(async (_topic: number | string): Promise<'none' | 'live' | 'unknown' | 'paused'> => 'none'),
      visible: () => true,
      stopped: () => false,
      manualClose: vi.fn((): number | null => null),
      start: vi.fn(async (_topic: number | string, _brief: string) => ({ started: true })),
      startBlocked: vi.fn((_key: string): string | null => null),
      tellChief: vi.fn(async (_lines: string[]) => {}),
    };
    const send = vi.fn();
    const hold = vi.fn((_topic: number) => false);
    const handOffPromise = vi.fn(async (_topic: number, _brief: string) => true);
    const pass = (selfMachineId = 'east', dryRun = false, now = NOW) => new CheckInReminderReconciler({
      tracker: tracker as never, pickup, send, handOffPromise, promiseStopHolds: hold, now: () => now,
      lateEpoch: { read: () => NOW, writeOnce: ms => ms },
    }, { enabled: true, dryRun, selfMachineId }).runPass();
    return { tracker, pickup, send, hold, pass, handOffPromise };
  }

  it('reports hidden, unverified and team promises once without naming their conversations', async () => {
    const due = at(24);
    const app = { sourceConversationKey: 'app:abcdabcd-abcd-4abc-8abc-abcdabcdabcd', sourceVerified: true, hardDeadlineAt: due };
    const { pickup, pass, send } = setup([
      row(-1, app),
      row(-2, { ...app, sourceConversationKey: 'slack:TDEMO:CDEMO', sourceVerified: false }),
      row(-3, { ...app, requesterIsOwner: false }),
      row(-4, { topicId: undefined, hardDeadlineAt: due }),
    ]);
    pickup.visible = () => false;
    await pass();
    expect(pickup.start).not.toHaveBeenCalled();
    pickup.visible = () => true;
    await pass();
    expect(pickup.tellChief.mock.calls).toEqual([[[1, 2, 3].map(n =>
      `Promise promise--${n} is due at ${due}. Its conversation cannot be started or named here. Look at the record.`,
    )]]);
    expect(pickup.start.mock.calls.map(([key]) => key)).toEqual([app.sourceConversationKey]);
    expect(pickup.start.mock.calls[0][1]).toContain('promise--1');
    expect(send).not.toHaveBeenCalled();
  });

  it('replaces a collected line if its Slack conversation disappears before delivery', async () => {
    const due = at(24);
    const { pickup, pass } = setup([
      row(-1, { sourceConversationKey: 'slack:TDEMO:CDEMO', sourceVerified: true, hardDeadlineAt: due }),
    ]);
    pickup.stopped = () => true;
    pickup.inspect.mockImplementation(async () => {
      pickup.visible = () => false;
      return 'none' as const;
    });
    await pass();
    await pass();
    expect(pickup.tellChief.mock.calls).toEqual([[[
      `Promise promise--1 is due at ${due}. Its conversation cannot be started or named here. Look at the record.`,
    ]]]);
    expect(pickup.start).not.toHaveBeenCalled();
  });

  it('only a verified source matching the pinned Slack thread may start it', async () => {
    const threadTs = '1'.repeat(10) + '.' + '2'.repeat(6);
    const key = 'slack:TDEMO:CDEMO:' + threadTs;
    const pinned = {
      sourceVerified: true, sourceConversationKey: key, hardDeadlineAt: at(24),
      boundTuple: { platform: 'slack' as const, channelId: 'CDEMO', threadTs },
    };
    const { pickup, pass, send } = setup([
      row(-1, { ...pinned, sourceVerified: false }),
      row(-2, { ...pinned, sourceConversationKey: 'slack:TDEMO:CDEMO' }),
      row(-3, pinned),
    ]);
    await pass();
    await pass();
    expect(pickup.start.mock.calls.map(([address]) => address)).toEqual([key]);
    expect(pickup.start.mock.calls[0][1]).toContain('promise--3');
    expect(send).not.toHaveBeenCalled();
  });

  it('retries a refused live handoff and counts each accepted pickup time once', async () => {
    const { pickup, pass, tracker, send, handOffPromise } = setup([
      row(1, { beaconEnabled: false, nextUpdateDueAt: at(1), hardDeadlineAt: at(-1) }),
    ]);
    pickup.inspect.mockResolvedValue('live');
    handOffPromise.mockResolvedValueOnce(false);
    await pass();
    expect(handOffPromise).not.toHaveBeenCalled();
    await pass('east', false, Date.parse(at(0.5)));
    expect(handOffPromise).toHaveBeenCalledTimes(1);
    expect(tracker._rows.get('promise-1')?.dueSoonNudgeFor).toBeUndefined();
    await pass('east', false, Date.parse(at(1)));
    await pass('east', false, Date.parse(at(2)));
    expect(handOffPromise).toHaveBeenCalledTimes(2);
    expect(handOffPromise).toHaveBeenLastCalledWith(1, expect.stringContaining(at(1)));
    await tracker.mutate('promise-1', c => ({ ...c, nextUpdateDueAt: at(25) }));
    await pass('east', false, Date.parse(at(25)));
    expect(handOffPromise).toHaveBeenCalledTimes(3);
    expect(handOffPromise).toHaveBeenLastCalledWith(1, expect.stringContaining(at(25)));
    expect(send).not.toHaveBeenCalled();
  });

  it('tells the Chief once after a full day open in a live session', async () => {
    const { pickup, pass, handOffPromise, send } = setup([row(2, { hardDeadlineAt: at(0) })]);
    pickup.inspect.mockResolvedValue('live');
    await pass();
    const tomorrow = Date.parse(at(24));
    await pass('east', false, tomorrow - 1);
    expect(pickup.tellChief).not.toHaveBeenCalled();
    await pass('east', false, tomorrow);
    await pass('east', false, tomorrow + 1);
    expect(pickup.tellChief.mock.calls).toEqual([[[expect.stringContaining('promise-2')]]]);
    expect(handOffPromise).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it('nudges a session started earlier without reviving stopped or completed work', async () => {
    const { pickup, pass, hold, tracker, handOffPromise } = setup([
      row(1, { nextUpdateDueAt: at(2) }),
      row(2, { nextUpdateDueAt: at(2), status: 'delivered' }),
    ]);
    await pass();
    pickup.inspect.mockResolvedValue('live');
    const near = () => pass('east', false, Date.parse(at(1.75)));
    hold.mockReturnValue(true);
    await near();
    hold.mockReturnValue(false);
    pickup.manualClose.mockReturnValue(NOW);
    await near();
    expect(handOffPromise).not.toHaveBeenCalled();
    pickup.manualClose.mockReturnValue(null);
    await near();
    expect(handOffPromise).toHaveBeenCalledTimes(1);
    expect(handOffPromise).toHaveBeenCalledWith(1, expect.stringContaining(at(2)));
    await tracker.mutate('promise-1', c => ({ ...c, nextUpdateDueAt: at(3) }));
    pickup.inspect.mockImplementationOnce(async () => {
      await tracker.mutate('promise-1', c => ({ ...c, status: 'delivered' }));
      return 'live' as const;
    });
    await pass('east', false, Date.parse(at(3)));
    expect(handOffPromise).toHaveBeenCalledTimes(1);
    expect(pickup.start).toHaveBeenCalledTimes(1);
  });

  it('reserves the earliest three starts across passes and defers a later next update', async () => {
    const { pickup, pass, send } = setup([
      row(4, { checkInAt: at(9) }), row(3, { softDeadlineAt: at(8) }),
      row(2, { hardDeadlineAt: at(7), checkInAt: at(6), softDeadlineAt: at(5) }),
      row(1, { nextUpdateDueAt: at(4) }), row(5, { nextUpdateDueAt: at(25), hardDeadlineAt: at(1) }),
    ]);
    await pass();
    await pass();
    expect(pickup.start.mock.calls.map(([id]) => id)).toEqual([1, 2, 3]);
    expect(pickup.start.mock.calls[1][1]).toContain(at(5));
    expect(pickup.inspect).not.toHaveBeenCalledWith(5);
    expect(send).not.toHaveBeenCalled();
  });

  it('only the owning machine picks up a hard deadline at the day boundary', async () => {
    const original = row(8, { hardDeadlineAt: at(24) });
    const east = setup([original]), west = setup([original]);
    await east.pass('east', true);
    expect(east.pickup.start).not.toHaveBeenCalled();
    await Promise.all([east.pass(), west.pass('west')]);
    expect(west.pickup.start).not.toHaveBeenCalled();
    expect(east.pickup.start).toHaveBeenCalledTimes(1);
    expect(east.send).not.toHaveBeenCalled();
  });

  it('leaves a saved stop open and retries an unknown conversation only after it clears', async () => {
    const { pickup, pass, tracker, hold } = setup([row(6, { nextUpdateDueAt: at(1) }), row(7, { checkInAt: at(2) })]);
    hold.mockImplementation(topic => topic === 6);
    pickup.inspect.mockImplementation(async topic => topic === 7 ? 'unknown' as const : 'none' as const);
    await pass();
    pickup.inspect.mockImplementation(async topic => topic === 7 ? 'live' as const : 'none' as const);
    await pass();
    pickup.inspect.mockResolvedValue('none');
    expect(pickup.start).not.toHaveBeenCalled();
    expect(pickup.tellChief).toHaveBeenCalledTimes(1);
    expect(pickup.tellChief.mock.calls[0][0]).toEqual([expect.stringContaining('A person ended this. Leave it ended; the promise is still open.')]);
    expect(tracker.getAll()[0].status).toBe('pending');
    await pass();
    expect(pickup.start.mock.calls.map(([id]) => id)).toEqual([7]);
    hold.mockReturnValue(false);
    await pass();
    expect(pickup.start.mock.calls.map(([id]) => id)).toEqual([7, 6]);
  });

  it('changing the time within the same due day cannot start a second session', async () => {
    const { pickup, pass, tracker } = setup([row(8, { nextUpdateDueAt: at(1) })]);
    await pass();
    await tracker.mutate('promise-8', c => ({ ...c, nextUpdateDueAt: at(2) }));
    await pass();
    expect(pickup.start).toHaveBeenCalledTimes(1);
    await tracker.mutate('promise-8', c => ({ ...c, nextUpdateDueAt: at(24) }));
    await pass();
    expect(pickup.start).toHaveBeenCalledTimes(2);
  });

  it('a refused start reaches the chief once even when the pass runs again', async () => {
    const { pickup, pass, send } = setup([row(9, { hardDeadlineAt: at(3) })]);
    pickup.start.mockResolvedValue({ started: false });
    await pass();
    await pass();
    expect(pickup.tellChief).toHaveBeenCalledTimes(1);
    expect(pickup.tellChief.mock.calls[0][0]).toEqual([expect.stringContaining('The session could not be started.')]);
    expect(send).not.toHaveBeenCalled();
  });

  it('groups the fourth and fifth promises in one limit letter across repeated passes', async () => {
    const { pickup, pass } = setup([5, 4, 3, 2, 1].map(n => row(n, { nextUpdateDueAt: at(n) })));
    await pass();
    await pass();
    expect(pickup.start.mock.calls.map(([id]) => id)).toEqual([1, 2, 3]);
    expect(pickup.tellChief).toHaveBeenCalledTimes(1);
    expect(pickup.tellChief.mock.calls[0][0]).toEqual([
      expect.stringMatching(/promise-4 .*limit/), expect.stringMatching(/promise-5 .*limit/),
    ]);
  });

  it('rechecks unread and blocked conversations until the final tick without spending a start', async () => {
    const { pickup, pass, tracker } = setup([row(1, { nextUpdateDueAt: at(1) }), row(2, { nextUpdateDueAt: at(1) })]);
    pickup.inspect.mockImplementation(async topic => topic === 1 ? 'unknown' as const : 'none' as const);
    pickup.startBlocked.mockReturnValue('the scheduler is paused');
    await pass();
    expect(pickup.tellChief).not.toHaveBeenCalled();
    for (const c of tracker.getAll()) await tracker.mutate(c.id, p => ({ ...p, nextUpdateDueAt: at(1 / 12) }));
    await pass();
    await pass();
    expect(pickup.start).not.toHaveBeenCalled();
    expect(pickup.tellChief).toHaveBeenCalledTimes(1);
    expect(pickup.tellChief.mock.calls[0][0]).toEqual([
      expect.stringContaining('could not be located'), expect.stringContaining('scheduler is paused'),
    ]);
    pickup.inspect.mockResolvedValue('none');
    pickup.startBlocked.mockReturnValue(null);
    await pass();
    expect(pickup.start).toHaveBeenCalledTimes(2);
  });

  it('reports missed dates once through seven days back without waking old conversations', async () => {
    const { pickup, pass, send } = setup([-169, -168, -1].map((h, n) => row(n + 1, { nextUpdateDueAt: at(h), createdAt: at(-192) })));
    await pass();
    await pass();
    expect(pickup.tellChief).toHaveBeenCalledTimes(1);
    expect(pickup.tellChief.mock.calls[0][0]).toEqual([
      expect.stringMatching(/promise-2 .*The due time has passed and no session is running\./), expect.stringMatching(/promise-3 .*passed/),
    ]);
    expect(pickup.start).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('a start that ended without keeping the promise brings one letter once the time has passed', async () => {
    const { pickup, pass, tracker } = setup([row(8, { nextUpdateDueAt: at(1) }), row(9, { nextUpdateDueAt: at(1) })]);
    await pass();
    await tracker.mutate('promise-9', c => ({ ...c, status: 'delivered' }));
    await pass();
    expect(pickup.tellChief).not.toHaveBeenCalled();
    await tracker.mutate('promise-8', c => ({ ...c, nextUpdateDueAt: at(-1 / 60) }));
    await pass();
    await pass();
    expect(pickup.start).toHaveBeenCalledTimes(2);
    expect(pickup.tellChief).toHaveBeenCalledTimes(1);
    expect(pickup.tellChief.mock.calls[0][0]).toEqual([expect.stringMatching(/promise-8 .*The due time has passed and no session is running\./)]);
  });

  it('retries a refused letter after a failed start without spending another start', async () => {
    const { pickup, pass } = setup([row(8, { hardDeadlineAt: at(3) })]);
    pickup.start.mockResolvedValue({ started: false });
    pickup.tellChief.mockRejectedValueOnce(new Error('no destination'));
    const first = await pass();
    expect(first.errors).toEqual([{ id: 'promise-pickup', error: expect.stringMatching(/no destination.*promise-8/) }]);
    await pass();
    await pass();
    expect(pickup.start).toHaveBeenCalledTimes(1);
    expect(pickup.tellChief).toHaveBeenCalledTimes(2);
    expect(pickup.tellChief.mock.calls[0]).toEqual(pickup.tellChief.mock.calls[1]);
  });
});

describe('internal pickup defaults', () => {
  it('chooses a configured receiver, chief, main chat or sole owner conversation in order', () => {
    const only = { canonicalKey: 'app:kiln', ownerPerson: null };
    const conversations = [only];
    const app = { store: { listConversations: () => ({ conversations, nextCursor: null }) } };
    expect(handoff.promiseReceiver('telegram:3', 4, () => 5, app)).toBe('telegram:3');
    expect(handoff.promiseReceiver('', 4, () => 5, app)).toBe('telegram:4');
    expect(handoff.promiseReceiver(null, null, () => 5, app)).toBe('telegram:5');
    expect(handoff.promiseReceiver(null, null, () => null, app)).toBe('app:kiln');
    conversations.push({ ...only, canonicalKey: 'app:glaze' });
    expect(handoff.promiseReceiver(null, null, () => null, app)).toBeNull();
  });

  it('keeps chat practice separate from pickup, and the timer switch stops only the timer', () => {
    const dev = { developmentAgent: true };
    expect(handoff.promisePassMode(undefined, {})).toMatchObject({ chat: false, pickupLive: true, dryRun: true });
    expect(handoff.promisePassMode({}, dev)).toMatchObject({ chat: true, dryRun: true, pickupLive: true });
    expect(handoff.promisePassMode({ dryRun: false }, dev)).toMatchObject({ chat: true, dryRun: false, pickupLive: true });
    expect(handoff.promisePassMode({ dryRun: true }, dev).pickupLive).toBe(false);
    expect(handoff.promisePassMode({ enabled: false, dryRun: false }, dev)).toMatchObject({ enabled: false, pickupLive: false });
    const timerOff = { tickEnabled: false, dryRun: false };
    expect(handoff.promisePassMode(timerOff, dev)).toMatchObject({ enabled: true, pickupLive: true });
  });

  it('gives the real cause once somebody can receive the letter', async () => {
    const date = (hours: number) => new Date(NOW + hours * 3600_000).toISOString();
    const tracker = fakeTracker([commitment({ id: 'promise-1', topicId: 7, checkInAt: undefined,
      beaconEnabled: false, createdAt: date(-48), nextUpdateDueAt: date(1) })]);
    let receiver = false;
    const tellChief = vi.fn(async (_lines: string[]) => undefined);
    const pass = (now: number) => new CheckInReminderReconciler({
      tracker, now: () => now, send: vi.fn(async () => ({ ok: true })), pickupOnly: false,
      handOffPromise: vi.fn(async () => true), promiseStopHolds: () => false,
      pickup: { manualClose: () => null, startBlocked: () => null, inspect: async () => 'none' as const,
        start: vi.fn(async () => ({ started: false })), hasReceiver: () => receiver, tellChief },
    } as never, { enabled: true, dryRun: true, pickupLive: true, chatDisabled: true }).runPass();
    await pass(NOW);
    expect(tracker._rows.get('promise-1')?.pickupLetters?.[0]).toMatchObject({ sent: false, reason: 'no receiver' });
    await pass(NOW + 2 * 3600_000);
    receiver = true;
    await pass(NOW + 2 * 3600_000 + 300_000);
    expect(tellChief).toHaveBeenCalledTimes(1);
    expect(tellChief.mock.calls[0][0][0]).toContain('The due time has passed and no session is running.');
    expect(tellChief.mock.calls[0][0][0]).not.toContain('no receiver');
  });

  it('wakes for the start window and the lead time without a chat check-in', () => {
    const due = NOW + 48 * 3600_000;
    const rows = [commitment({ checkInAt: undefined, nextUpdateDueAt: new Date(due).toISOString() })];
    const wake = (now: number) => sleepWork({ now, commitments: [], runs: [], jobAt: null, beaconAt: null,
      pickupAt: lateCore.nextPickupAt(rows, now) }).nextScheduledJobAt;
    expect(wake(NOW)).toBe(due - 24 * 3600_000);
    expect(wake(due - 3600_000)).toBe(due - 30 * 60_000);
    expect(wake(due + 1)).toBeNull();
  });
});
