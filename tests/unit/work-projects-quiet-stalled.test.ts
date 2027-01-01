/**
 * Every project has a plain state (owner, 2026-11-19, topic 134088): a check the judge could not call reads
 * "Quiet since …" or "Stalled since …" from what the checks did read, and "unknown" only when the newest check
 * could not read the project at all, with the reason in the words. Pure functions, then the real
 * ChiefOfStaffLoop.projectsOverview over an in-memory journal feeding the real composeProjects.
 */
import { describe, it, expect } from 'vitest';
import { composeProjects, projectRefusal, settleState, dayWords, stalledAfterMs, PROJECT_STATE_WORDS, type CosProjectRow, type ProjectsContext } from '../../src/server/workProjectsRoutes.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, evidenceChange, type ChiefOfStaffLoopDeps } from '../../src/core/ChiefOfStaffLoop.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, buildCheckEvent, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';

const NOW = Date.parse('2026-11-19T16:00:00.000Z');
const H = 3_600_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const ctx: ProjectsContext = { here: true, tickMs: 15 * 60_000, now: NOW, timeZone: 'America/Los_Angeles' };
const proj = (over: Partial<CosProjectRow> = {}): CosProjectRow => ({
  conversationKey: 'telegram:138345', title: 'Remote Desktop: Locked Screen', goal: 'Locked-screen support on every Mac.', lastVerdict: 'unknown', lastCheckAt: iso(1 * H), parked: false,
  doneDefinition: [{ id: 'a', text: 'The six in-person tests pass.', kind: 'deterministic' }], doneItems: { a: 'unknown' },
  lastProgressAt: null, lastEvidenceChangeAt: iso(6 * 24 * H), lastCheckUnreadable: false, cadenceHours: 24, ...over,
});
const row = (r: CosProjectRow) => composeProjects([r], null, ctx).projects[0]!;

describe('evidenceChange', () => {
  it('keeps the newest check whose evidence differed, skipping unread checks', () => {
    const c = (at: string, hash: string, note = 'no new evidence') => ({ at, hash, note });
    expect(evidenceChange([])).toEqual({ lastChangeAt: null, newestUnreadable: false });
    // First readable check counts (tracking began), identical later hashes do not move it.
    expect(evidenceChange([c('2026-11-13T00:00:00Z', 'h1', 'judged'), c('2026-11-14T00:00:00Z', 'h1'), c('2026-11-15T00:00:00Z', 'h1')]).lastChangeAt).toBe('2026-11-13T00:00:00Z');
    // A failed gather between two equal reads is not a change, and is not counted as one after it either.
    const fail = c('2026-11-14T00:00:00Z', 'x'.repeat(64), 'gather-failed');
    expect(evidenceChange([c('2026-11-13T00:00:00Z', 'h1', 'judged'), fail, c('2026-11-15T00:00:00Z', 'h1', 'judged')])).toEqual({ lastChangeAt: '2026-11-13T00:00:00Z', newestUnreadable: false });
    expect(evidenceChange([c('2026-11-13T00:00:00Z', 'h1', 'judged'), c('2026-11-15T00:00:00Z', 'h2', 'judged')]).lastChangeAt).toBe('2026-11-15T00:00:00Z');
    expect(evidenceChange([c('2026-11-13T00:00:00Z', 'h1', 'judged'), { ...fail, at: '2026-11-16T00:00:00Z' }])).toEqual({ lastChangeAt: '2026-11-13T00:00:00Z', newestUnreadable: true });
  });
});

describe('dayWords and the stalled threshold', () => {
  it('says today as a time, then yesterday, then a date, in the owner zone', () => {
    expect(dayWords(iso(2 * H), NOW, 'America/Los_Angeles')).toBe('6:00 AM');
    expect(dayWords(iso(24 * H), NOW, 'America/Los_Angeles')).toBe('yesterday');
    expect(dayWords('2026-11-13T16:29:18.532Z', NOW, 'America/Los_Angeles')).toBe('Nov 13');
    expect(dayWords('not a time', NOW)).toBe('an unknown time');
    // An invalid zone falls back to this machine's, never throws.
    expect(() => dayWords(iso(2 * H), NOW, 'Not/AZone')).not.toThrow();
  });
  it('is two cadences, never under two days', () => {
    expect(stalledAfterMs(24)).toBe(48 * H);
    expect(stalledAfterMs(6)).toBe(48 * H);
    expect(stalledAfterMs(72)).toBe(144 * H);
    expect(stalledAfterMs(undefined)).toBe(48 * H);
  });
});

describe('settleState: a verdict the judge could not call', () => {
  it('reads Stalled since … when nothing happened for the threshold and the done list is open', () => {
    const p = row(proj());
    expect(p.state).toBe('stalled');
    expect(p.stateWords).toBe('Stalled since Nov 13');
    expect(p.stateSince).toBe(iso(6 * 24 * H));
  });
  it('reads Quiet since … inside the threshold, and when nothing on the done list is open', () => {
    const recent = row(proj({ lastEvidenceChangeAt: iso(30 * H) }));
    expect(recent.state).toBe('quiet');
    expect(recent.stateWords).toBe('Quiet since yesterday');
    const allPass = row(proj({ doneItems: { a: 'pass' } }));
    expect(allPass.state).toBe('quiet');
    expect(allPass.stateWords).toBe('Quiet since Nov 13');
    // Just under vs at the threshold.
    expect(row(proj({ lastEvidenceChangeAt: iso(48 * H - 1) })).state).toBe('quiet');
    expect(row(proj({ lastEvidenceChangeAt: iso(48 * H) })).state).toBe('stalled');
  });
  it('does not call a project stalled from old evidence while its session is at work', () => {
    const at = (workedAt: number | null, over: Partial<CosProjectRow> = {}) =>
      composeProjects([proj(over)], null, { ...ctx, workedAt: () => workedAt }).projects[0]!;
    expect(at(NOW - H)).toMatchObject({ state: 'moving', stateWords: PROJECT_STATE_WORDS.moving, stateSince: null });
    expect(at(NOW - 24 * H + 1).state).toBe('moving');
    for (const worked of [NOW - 24 * H, NOW - 25 * H, NOW + H, NaN, null]) {
      expect(at(worked)).toMatchObject({ state: 'stalled', stateWords: 'Stalled since Nov 13' });
    }
    // What the check itself judged, a pause, a question and a check that could not read all keep their place.
    expect(at(NOW - H, { lastVerdict: 'stalled' }).state).toBe('stalled');
    expect(at(NOW - H, { pausedBy: { who: 'owner', at: iso(H), quote: 'hold it', messageRef: 'telegram:1:2' } }).state).toBe('paused');
    expect(at(NOW - H, { lastVerdict: 'waiting-on-user' }).state).toBe('waiting-on-you');
    expect(at(NOW - H, { lastCheckUnreadable: true }).state).toBe('unknown');
    expect(at(NOW - H, { lastCheckAt: iso(48 * H) }).state).toBe('unknown');
  });
  it('dates quiet from the newer of progress and a change in evidence', () => {
    const p = row(proj({ lastProgressAt: iso(30 * H), lastEvidenceChangeAt: iso(6 * 24 * H) }));
    expect(p.state).toBe('quiet');
    expect(p.stateSince).toBe(iso(30 * H));
  });
  it('an item the owner checked is not open', () => {
    const r = proj({ doneDefinition: [{ id: 'j', text: 'Looks right', kind: 'judgment', certify: 'owner-confirms' }], doneItems: {}, ownerChecks: { j: { at: iso(H), who: 'owner' } } });
    expect(row(r).state).toBe('quiet');
    expect(row({ ...r, ownerChecks: {} }).state).toBe('stalled');
  });
  it('stays unknown only when the check could not read, and says why', () => {
    expect(row(proj({ lastCheckUnreadable: true }))).toMatchObject({ state: 'unknown', stateWords: "Couldn't check: the last check could not read the project's evidence", stateSince: null });
    expect(row(proj({ lastCheckAt: null }))).toMatchObject({ state: 'unknown', stateWords: 'Not checked yet: the first check runs on the next round' });
    expect(row(proj({ lastCheckAt: iso(47 * H) })).state).toBe('stalled');
    expect(row(proj({ lastCheckAt: iso(48 * H) }))).toMatchObject({ state: 'unknown', stateWords: "Couldn't check: no check has run since Nov 17" });
    expect(row(proj({ lastEvidenceChangeAt: null }))).toMatchObject({ state: 'unknown', stateWords: "Couldn't check: no check has been able to read the project's evidence" });
  });
  it('says so when the very first check could not read, with a reason a person can use', () => {
    const first = row(proj({ lastCheckAt: null, lastCheckUnreadable: true, lastNote: 'Momentum evidence is unknown here' }));
    expect(first).toMatchObject({ stateWords: "Couldn't check: the last check could not read the project's evidence", why: "The last check could not read the project's evidence." });
    expect(row(proj({ lastCheckUnreadable: true, lastNote: 'Momentum enrollment could not be checked' })).why).toBe("The last check could not read the project's settings.");
  });
  it('stops saying Moving once checks have failed for a day; one failed check does not', () => {
    const failing = (read: number) => row(proj({ lastVerdict: 'moving', lastCheckAt: iso(read), lastProgressAt: iso(read), lastEvidenceChangeAt: iso(read), lastCheckUnreadable: true }));
    expect(failing(2 * H).state).toBe('moving');
    expect(failing(24 * H - 1).state).toBe('moving');
    expect(failing(3 * 24 * H)).toMatchObject({ state: 'unknown', stateWords: "Couldn't check: the last check could not read the project's evidence" });
    // Read as moving, but with nothing new: one failed check leaves it Quiet as well.
    expect(row(proj({ lastVerdict: 'moving', lastCheckAt: iso(2 * H), lastEvidenceChangeAt: iso(30 * H), lastCheckUnreadable: true })).state).toBe('quiet');
    // A stall that was read stays on the page until a check reads something else.
    expect(row(proj({ lastVerdict: 'stalled', lastCheckAt: iso(3 * 24 * H), lastCheckUnreadable: true })).state).toBe('stalled');
    expect(projectRefusal('unreadable').body.detail).toMatch(/tried again by itself/);
  });
  it('an older loop that sends none of the new facts keeps the old words', () => {
    const old = proj(); delete old.lastEvidenceChangeAt; delete old.lastProgressAt; delete old.lastCheckUnreadable; delete old.cadenceHours;
    expect(row(old)).toMatchObject({ state: 'unknown', stateWords: PROJECT_STATE_WORDS.unknown, stateSince: null });
  });
  it('leaves every other state as it was, and dates the judge\'s own stalled', () => {
    for (const [verdict, state] of [['moving', 'moving'], ['waiting-on-user', 'waiting-on-you'], ['claims-done', 'claims-done'], ['drifting', 'drifting'], ['done-verified', 'done']] as const) {
      // The newest check found something new (a `moving` without that is settled below).
      expect(row(proj({ lastVerdict: verdict, lastEvidenceChangeAt: iso(1 * H) }))).toMatchObject({ state, stateWords: PROJECT_STATE_WORDS[state], stateSince: null });
    }
    expect(row(proj({ lastVerdict: 'unknown', pausedBy: { who: 'owner', at: iso(H), quote: 'hold it', messageRef: 'telegram:1:2' } })).state).toBe('paused');
    expect(row(proj({ lastVerdict: 'unknown', parked: true })).state).toBe('stopped-retrying');
    expect(row(proj({ lastVerdict: 'stalled' }))).toMatchObject({ state: 'stalled', stateWords: 'Stalled since Nov 13' });
    expect(settleState(proj({ lastVerdict: 'stalled', lastEvidenceChangeAt: null }), 'stalled', [], ctx).stateWords).toBe('Stalled');
  });
  it('orders recent work after stalled projects and keeps both retry explanations', () => {
    const pot = proj({ conversationKey: 'telegram:13', title: 'Pots', goal: 'Paint pots', parked: true,
      breakerTripped: true, lastEvidenceChangeAt: iso(12 * H), restartsWithoutProgress: 2 });
    const bed = proj({ conversationKey: 'telegram:14', title: 'Beds', goal: 'Build beds', lastVerdict: 'stalled' });
    expect(composeProjects([pot, bed], null, ctx).projects).toMatchObject([
      { title: 'Beds', state: 'stalled' },
      { title: 'Pots', state: 'moving', stateWords: 'Last work · yesterday', chatActivity: null,
        stopped: { reason: 'breaker', restarts: 2, words: expect.any(String) } },
    ]);
    expect(row({ ...pot, breakerTripped: false, lastProgressAt: iso(2 * H) })).toMatchObject({
      state: 'moving', stateWords: 'Last work · 6:00 AM', stopped: { reason: 'no-progress', restarts: 2 },
    });
    for (const at of [null, 'invalid', iso(-H), iso(24 * H)]) {
      expect(row({ ...pot, lastEvidenceChangeAt: at, lastMessageAt: iso(H) })).toMatchObject({
        state: 'stopped-retrying', stateWords: PROJECT_STATE_WORDS['stopped-retrying'],
      });
    }
    expect(row({ ...pot, lastCheckUnreadable: true }).state).toBe('stopped-retrying');
  });

  it('keeps owner decisions ahead of fresh work when retries stop', () => {
    const pot = proj({ conversationKey: 'telegram:15', title: 'Pots', goal: 'Paint pots', parked: true,
      breakerTripped: true, lastProgressAt: iso(H) });
    expect(row({ ...pot, pausedBy: { who: 'owner', at: iso(H), quote: 'Wait for clay.', messageRef: 'telegram:15:1' } }).state).toBe('paused');
    expect(row({ ...pot, lastVerdict: 'done-verified' }).state).toBe('done');
    expect(row({ ...pot, lastVerdict: 'waiting-on-user' })).toMatchObject({ state: 'waiting-on-you', chatNeedsOwner: true });
    expect(row({ ...pot, lastWaitFacet: 'owner', lastReport: { at: iso(H), verdict: 'moving', note: 'Which glaze do you want?' } as CosProjectRow['lastReport'] }))
      .toMatchObject({ state: 'waiting-on-you', waitingOnYou: { why: 'Which glaze do you want?' } });
    const judged = { ...pot, doneDefinition: [{ id: 'glaze', text: 'Choose a glaze', kind: 'judgment' as const, certify: 'owner-confirms' as const }], doneItems: {} };
    expect(row(judged)).toMatchObject({ state: 'waiting-on-you', stateWords: PROJECT_STATE_WORDS['waiting-on-you'],
      waitingOnYou: { items: ['glaze'] }, stopped: { reason: 'breaker' } });
    expect(row({ ...judged, lastVerdict: 'done-verified' }).state).toBe('done');
    const board = { status: 200, body: { lanes: [{ lane: 'waiting-on-you', cards: [{ id: 'c1', title: 'Pick a colour', lane: 'waiting-on-you', projectKey: pot.conversationKey }] }] } };
    expect(composeProjects([pot], board, ctx).projects[0]).toMatchObject({ state: 'waiting-on-you', waitingOnYou: null,
      cards: [{ id: 'c1' }], stopped: { reason: 'breaker' } });
    expect(composeProjects([pot], null, ctx, { topics: [{ conversationKey: pot.conversationKey, title: null,
      paused: { at: iso(2 * H) } }], couldNotCheck: [] }).projects[0].state).toBe('paused');
    // A recorded pause asks the owner nothing, whatever the last verdict was.
    const pausedRow = (project: CosProjectRow, cards: Parameters<typeof composeProjects>[1] = null) => composeProjects([project], cards, ctx, {
      topics: [{ conversationKey: pot.conversationKey, title: null, paused: { at: iso(2 * H) } }], couldNotCheck: [] }).projects[0];
    for (const project of [{ ...pot, lastVerdict: 'waiting-on-user' }, { ...pot, lastWaitFacet: 'owner' }, judged]) {
      expect(pausedRow(project as CosProjectRow)).toMatchObject({ state: 'paused', waitingOnYou: null, chatNeedsOwner: false });
    }
    // A card waits for its own answer, paused or not.
    expect(pausedRow(pot, board)).toMatchObject({ state: 'paused', chatNeedsOwner: true });
  });

  it('a pause in the project\'s own record is no stall: stalled and quiet read "Paused since …", moving stays moving', () => {
    const words = (over: Partial<CosProjectRow>, paused?: { at: string | null }) => composeProjects([proj(over)], null, ctx,
      { topics: [{ conversationKey: 'telegram:138345', title: null, ...(paused ? { paused } : {}) }], couldNotCheck: [] }).projects.map((p) => [p.state, p.stateWords]);
    const at = { at: '2026-11-10T18:00:00.000Z' };
    expect(words({ lastVerdict: 'stalled' }, at)).toEqual([['paused', 'Paused since Nov 10']]);
    expect(words({ lastEvidenceChangeAt: iso(30 * H) }, at)).toEqual([['paused', 'Paused since Nov 10']]);
    expect(words({ lastVerdict: 'stalled' })).toEqual([['stalled', 'Stalled since Nov 13']]);
    expect(words({ lastEvidenceChangeAt: iso(3 * H) }, at)).toEqual([['moving', 'Moving']]);
  });

  it('moving needs evidence: a verdict only carried forward reads Quiet since …, then Stalled since …', () => {
    const moving = (over: Partial<CosProjectRow>) => row(proj({ lastVerdict: 'moving', ...over }));
    expect(moving({ lastEvidenceChangeAt: iso(1 * H) }).stateWords).toBe('Moving'); // the newest check itself saw it
    expect(moving({ lastEvidenceChangeAt: iso(30 * H) })).toMatchObject({ state: 'quiet', stateWords: 'Quiet since yesterday' });
    expect(moving({ lastEvidenceChangeAt: iso(48 * H) }).state).toBe('stalled');
    expect(moving({ lastEvidenceChangeAt: iso(30 * H), lastMessageAt: iso(H / 2) }).stateWords).toBe('Moving'); // a message newer than the check: not judged yet
    // What says something of its own keeps its words, and so does an older loop.
    const old = iso(30 * H);
    expect(moving({ lastEvidenceChangeAt: old, lastWaitFacet: 'all-held' }).stateWords).toBe('All steps waiting');
    expect(moving({ lastEvidenceChangeAt: old, agentWait: { itemId: 'a', until: iso(-72 * H), reason: 'the tests run first' } }).stateWords).toMatch(/^Waiting on us until /);
    const measured = [{ id: 'j', state: 'measuring', moved: true, condition: 'c', why: 'w', deadline: null, report: null, designatedAt: old, designatedBy: 'agent', reviewedIn: 'r', noticeDelivered: true }] as unknown as CosProjectRow['measured'];
    expect(moving({ lastEvidenceChangeAt: old, measured, doneDefinition: [{ id: 'j', text: 'Feels right', kind: 'judgment', certify: 'owner-confirms' }], doneItems: {} }).stateWords).toBe('Agents are measuring it');
    // Other work is still open beside the measurement: the project moves.
    const both = (c: string) => moving({ lastEvidenceChangeAt: old, measured, doneItems: { c } as CosProjectRow['doneItems'], doneDefinition: [
      { id: 'j', text: 'Feels right', kind: 'judgment', certify: 'owner-confirms' }, { id: 'c', text: 'The kiln fires.', kind: 'deterministic' }] }).stateWords;
    expect([both('fail'), both('pass')]).toEqual(['Moving', 'Agents are measuring it']);
    expect(moving({ lastEvidenceChangeAt: undefined }).stateWords).toBe('Moving');
  });
  it('names the day of the last message in its conversation; what the checks saw still decides quiet or stalled', () => {
    const message = iso(6 * 24 * H);
    expect(row(proj({ lastEvidenceChangeAt: iso(3 * H), lastProgressAt: iso(3 * H), lastMessageAt: message }))).toMatchObject({ state: 'quiet', stateWords: 'Quiet since Nov 13', stateSince: message });
    expect(row(proj({ lastEvidenceChangeAt: iso(72 * H), lastMessageAt: message }))).toMatchObject({ state: 'stalled', stateWords: 'Stalled since Nov 13' });
    expect(row(proj({ lastEvidenceChangeAt: iso(72 * H), lastMessageAt: iso(30 * H) }))).toMatchObject({ state: 'quiet', stateWords: 'Quiet since yesterday' });
    expect(row(proj({ lastVerdict: 'stalled', lastEvidenceChangeAt: iso(3 * H), lastMessageAt: message })).stateWords).toBe('Stalled since Nov 13');
  });
  it('reads Moving for a day after something happened, and Quiet since that day afterwards', () => {
    const words = (over: Partial<CosProjectRow>) => { const r = row(proj(over)); return [r.state, r.stateWords, r.stateSince]; };
    expect(words({ lastEvidenceChangeAt: iso(5 * H) })).toEqual(['moving', 'Moving', null]);
    expect(words({ lastEvidenceChangeAt: iso(5 * H), lastMessageAt: iso(24 * H - 1) })).toEqual(['moving', 'Moving', null]);
    expect(words({ lastEvidenceChangeAt: iso(5 * H), lastMessageAt: iso(24 * H) })).toEqual(['quiet', 'Quiet since yesterday', iso(24 * H)]);
    // An old wait reason belongs to a check that said moving, not to this one.
    expect(row(proj({ lastEvidenceChangeAt: iso(5 * H), lastWaitFacet: 'all-held' }))).toMatchObject({ stateWords: 'Moving', waitFacet: null });
  });
  it('names the day the owner started a project again, whatever its state, until it is paused or done', () => {
    const words = (over: Partial<CosProjectRow>, day = '2026-11-18') => composeProjects([proj(over)], null, { ...ctx, restartedOn: { 'telegram:138345': day } }).projects[0]!.stateWords;
    expect(words({ lastEvidenceChangeAt: iso(5 * H) })).toBe('Moving · Restarted by you, Nov 18');
    expect(words({})).toBe('Stalled since Nov 13 · Restarted by you, Nov 18');
    expect(words({ lastVerdict: 'done-verified' })).not.toContain('Restarted');
    expect(words({ pausedBy: { who: 'Owner', at: iso(H), quote: 'wait', messageRef: 'telegram:1/2' } })).not.toContain('Restarted');
    expect(words({}, 'soon')).toBe('Stalled since Nov 13');
  });
  it('orders real work before waiting projects without changing pause or finish', () => {
    const held = proj({ conversationKey: 'telegram:11', title: 'Ash', lastVerdict: 'moving', lastWaitFacet: 'all-held' });
    const active = proj({ conversationKey: 'telegram:12', title: 'Oak', lastVerdict: 'moving', lastProgressAt: iso(H) });
    const result = composeProjects([held, active], null, ctx);
    expect(result.projects).toMatchObject([
      { title: 'Oak', stateWords: 'Moving' },
      { title: 'Ash', state: 'moving', stateWords: 'All steps waiting' },
    ]);
    // What needs the person never sinks behind the others.
    expect(composeProjects([{ ...held, lastWaitFacet: 'owner' }, active], null, ctx).projects.map((p) => p.title)).toEqual(['Ash', 'Oak']);
    expect(row({ ...held, pausedBy: { who: 'owner', at: iso(H), quote: 'Hold planting.', messageRef: 'telegram:11:1' } }).state).toBe('paused');
    expect(row({ ...held, lastVerdict: 'done-verified' }).state).toBe('done');
    expect(row({ ...held, lastWaitFacet: null, agentWait: { itemId: 'a', until: '', reason: 'The soil must dry.' } }).stateWords)
      .toBe('Waiting on us: The soil must dry.');
  });
  it('sorts quiet after moving and before unknown', () => {
    const a = composeProjects([
      proj({ conversationKey: 'telegram:1', title: 'U', lastCheckUnreadable: true }),
      proj({ conversationKey: 'telegram:2', title: 'Q', lastEvidenceChangeAt: iso(30 * H) }),
      proj({ conversationKey: 'telegram:3', title: 'M', lastVerdict: 'moving', lastEvidenceChangeAt: iso(H) }),
      proj({ conversationKey: 'telegram:4', title: 'S' }),
    ], null, ctx);
    expect(a.projects.map((p) => p.state)).toEqual(['stalled', 'moving', 'quiet', 'unknown']);
  });
});

describe('projectsOverview feeds the settled state (real loop, in-memory journal)', () => {
  const CK = 'telegram:138345';
  function setup(lastMessageAt?: ChiefOfStaffLoopDeps['lastMessageAt']) {
    const entries: UnionEntry[] = []; let clock = 1;
    const emit = (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
      const hlc: HlcTimestamp = { physical: ++clock, logical: 0, node: 'm_self' };
      const data = build(hlc, 'm_self'); if (!data) return { outcome: 'dropped' };
      const v = chiefOfStaffRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never);
      if (!v) throw new Error(`schema refused ${recordKey}`);
      entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin: 'm_self' }, origin: 'm_self' }); return { outcome: 'emitted', seq: clock };
    };
    const cfg = clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS });
    const loop = new ChiefOfStaffLoop({
      ...(lastMessageAt ? { lastMessageAt } : {}), now: () => NOW, machineId: 'm_self', enabled: () => true, holdsLease: () => true, config: () => cfg,
      journal: { emit, loadUnion: () => entries.slice(), awaitDurable: async () => {} }, verifyRenewal: () => true,
      gather: async () => { throw new Error('not used'); }, judge: async () => null,
      protocol: {} as ChiefOfStaffLoopDeps['protocol'], mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 3, sign: (c) => `sig:${c.length}`,
    } as unknown as ChiefOfStaffLoopDeps);
    emit(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Locked-screen support on every Mac.', checkCadenceHours: 24, doneDefinition: [{ id: 'a', kind: 'deterministic', text: 'The six in-person tests pass.' }], linked: { repos: [], branches: [] }, confirmedBy: 'owner', confirmedAt: iso(7 * 24 * H) } as never));
    const check = (msAgo: number, hash: string, note: string) => emit(`check:${msAgo}`, buildCheckEvent({ conversationKey: CK, verdict: 'unknown', evidenceHash: hash, evidenceIds: ['run'], progressSeen: false, netDiffHighWater: 0, machine: 'm_self', at: iso(msAgo), note, doneItems: { a: 'unknown' } }));
    return { loop, check };
  }
  it('a check that read the same evidence for days reads Stalled since the day it last changed', () => {
    const { loop, check } = setup();
    check(6 * 24 * H, 'a'.repeat(64), 'Both completion checks are unreadable.');
    for (const d of [5, 4, 3, 2, 1]) check(d * 24 * H, 'a'.repeat(64), 'no new evidence');
    const o = loop.projectsOverview()!;
    expect(o[0]).toMatchObject({ lastEvidenceChangeAt: iso(6 * 24 * H), lastCheckUnreadable: false, lastProgressAt: null, cadenceHours: 24 });
    const p = composeProjects(o, null, ctx).projects[0]!;
    expect(p).toMatchObject({ state: 'stalled', stateWords: 'Stalled since Nov 13', stateSince: iso(6 * 24 * H) });
  });
  it('the loop hands the last message on; a lookup that knows none or throws changes nothing', () => {
    for (const [lookup, words] of [[(k: string) => (k === CK ? iso(6 * 24 * H) : null), 'Quiet since Nov 13'], [() => null, 'Quiet since yesterday'], [() => { throw new Error('log'); }, 'Quiet since yesterday']] as const) {
      const { loop, check } = setup(lookup);
      check(24 * H, 'b'.repeat(64), 'judged'); check(H, 'b'.repeat(64), 'no new evidence');
      expect(composeProjects(loop.projectsOverview()!, null, ctx).projects[0]!.stateWords).toBe(words);
    }
  });
  it('new evidence yesterday reads Quiet since yesterday', () => {
    const { loop, check } = setup();
    check(3 * 24 * H, 'a'.repeat(64), 'judged');
    check(24 * H, 'b'.repeat(64), 'The conversation reports a fix awaiting tests.');
    check(H, 'b'.repeat(64), 'no new evidence');
    expect(composeProjects(loop.projectsOverview()!, null, ctx).projects[0]).toMatchObject({ state: 'quiet', stateWords: 'Quiet since yesterday', stateSince: iso(24 * H) });
  });
  it('checks that stopped landing read Couldn\'t check, never Stalled from old reads', () => {
    const { loop, check } = setup();
    check(6 * 24 * H, 'a'.repeat(64), 'judged');
    check(3 * 24 * H, 'a'.repeat(64), 'no new evidence');
    expect(composeProjects(loop.projectsOverview()!, null, ctx).projects[0]).toMatchObject({ state: 'unknown', stateWords: "Couldn't check: no check has run since Nov 16" });
  });
});
