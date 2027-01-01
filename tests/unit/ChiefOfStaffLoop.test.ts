/**
 * Chief of Staff check-in loop (docs/specs/chief-of-staff-topic.md §2.1–§2.9, §3, §4) with every
 * seam faked: scheduling (due by cadence / dirty gap), progress vs activity, judge skip, the
 * authority floors over the judge signal, every verdict's action through the protocol, the
 * brakes and per-tick cap, the lease gate (paused ⇒ no action, needs-you line), done
 * verification (deterministic vs judgment items), the note (sections, caps, silent day, the
 * pre-pause line), immediate-message budget, owner taps, and lease renewal + derivation.
 */
import { createHash } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, buildCheckEvent, buildBackgroundLiveEvent, backgroundLiveRecordKey, buildOwnerNeedsCompletion, ownerNeedsCompletionRecordKey, buildOwnerNeedsWithdrawal, buildRenewal, foldIntentState, type UnionEntry, buildLastTick, buildIntent, buildOutcome, buildNoteSent, deliveredNoteCount, buildLifecycleEvent, buildOwnerPauseEvent } from '../../src/core/ChiefOfStaffStore.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, applyVerdictFloors, detectProgress, planDue, composeNote, boundProjects, evidenceHash, type ChiefOfStaffLoopDeps, type EvidenceBundle, type JudgeOutput, type NoteItem, outcomeStarted, rejectionReason } from '../../src/core/ChiefOfStaffLoop.js';

import { resolveOwnerNeedsWaitIdentity } from '../../src/core/ChiefOfStaffWaitCards.js';
import { ownerNeedsAskKey } from '../../src/core/OwnerNeedsWithdrawal.js';
import { chiefOfStaffRestartList } from '../../src/core/chiefOfStaffOwner.js';
// @ts-expect-error — plain-JS console module
import { chiefOfStaffNeedRows } from '../../dashboard/console/needs-model.js';

const CK = 'telegram:141014';
const T0 = Date.parse('2026-11-10T08:05:00Z'); // 08:xx so the note clock is "due" when localHour says 8
const H = 3_600_000;
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });

class FakeJournal {
  entries: UnionEntry[] = []; clock = 1; seq = 0;
  emit(origin: string) {
    return (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
      const hlc: HlcTimestamp = { physical: ++this.clock, logical: 0, node: origin };
      const data = build(hlc, origin); if (!data) return { outcome: 'dropped' };
      const v = chiefOfStaffRecordStoreSchema.validate(data, ctx()); if (!v) return { outcome: 'dropped:schema' };
      this.entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin }, origin }); return { outcome: 'emitted', seq: ++this.seq };
    };
  }
}

interface World {
  j: FakeJournal; now: number; holds: boolean; enabled: boolean;
  bundle: Partial<EvidenceBundle>; judge: JudgeOutput | null | 'throw';
  claims: Array<{ conversationKey: string; action: string; text?: string }>; claimOutcome: 'started' | 'rejected';
  notes: string[]; noteActions: Array<Array<{ label: string; id: string }>>; immediates: string[]; mirrored: Array<[string, string]>; hour: number; settled: string[];
}

function bundle(w: World): EvidenceBundle {
  return { conversationKey: CK, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }, { id: 'tail', source: 'owner-message', ageMs: 1000, value: 'x', unknown: false, conversation: true }], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: { pr: 'fail' }, liveSession: false, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null, overdueCommitments: 0, ...w.bundle };
}

function world(over: Partial<World> = {}): World {
  return { j: new FakeJournal(), now: T0, holds: true, enabled: true, bundle: {}, judge: null, claims: [], claimOutcome: 'started', notes: [], noteActions: [], immediates: [], mirrored: [], hour: 8, settled: [], ...over };
}

function loop(w: World, cfg: Partial<typeof CHIEF_OF_STAFF_LOOP_DEFAULTS> = {}, extra: Partial<ChiefOfStaffLoopDeps> = {}): ChiefOfStaffLoop {
  const config = clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS, ...cfg });
  const deps: ChiefOfStaffLoopDeps = {
    now: () => w.now, machineId: 'm_a', enabled: () => w.enabled, holdsLease: () => w.holds, config: () => config,
    journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice() },
    verifyRenewal: (r) => String(r.machineSignature).startsWith('sig:'),
    gather: async () => bundle(w),
    judge: async () => { if (w.judge === 'throw') throw new Error('llm down'); return w.judge; },
    protocol: {
      claim: async ({ conversationKey, action, payload }) => { w.claims.push({ conversationKey, action, text: payload.text }); return w.claimOutcome === 'started' ? { outcome: 'started', runId: 'r' } : { outcome: 'rejected', reason: 'stand-down' }; },
      standDown: () => null,
      settleOpenIntent: async (st) => { w.settled.push(st.intentKey); return 'lost'; },
      operatorLeaseLive: () => true,
    } as unknown as ChiefOfStaffLoopDeps['protocol'],
    mirrorInitiativeStatus: (id, s) => { w.mirrored.push([id, s]); },
    sendNote: async (t, a) => { w.notes.push(t); w.noteActions.push(a); },
    sendImmediate: async (t) => { w.immediates.push(t); },
    statusUrl: () => 'https://x/chief-of-staff',
    localHour: () => w.hour,
    ...extra,
  };
  return new ChiefOfStaffLoop(deps);
}

function bind(w: World, over: Record<string, unknown> = {}) {
  w.j.emit('m_a')(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Ship the thing', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString(), initiativeId: 'init-1', ...over } as never));
}
function renew(w: World, atMs: number, ok = true) {
  w.j.emit('m_a')(`renewal:${atMs}`, buildRenewal({ renewedAt: new Date(atMs).toISOString(), renewedVia: 'telegram', principal: 'owner:1', machine: 'm_a', machineSignature: ok ? 'sig:good' : 'bad' }));
}
const checks = (w: World) => w.j.entries.filter((e) => e.data.recordType === 'check-event').map((e) => e.data.verdict);

describe('tick derives the lease from the union it loaded', () => {
  it('has read the union once, not twice, by the time its checks begin', async () => {
    const w = world();
    let loads = 0; let loadsAtRoot: number | null = null;
    // rootConversationKey is the first seam the tick calls after its union read and lease derivation.
    const l = loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => { loads++; return w.j.entries.slice(); } }, rootConversationKey: () => { loadsAtRoot ??= loads; return null; } });
    await l.tick();
    expect(loadsAtRoot).toBe(1);
  });
  it('an unreadable union still leaves the status showing an expired lease', async () => {
    const w = world(); renew(w, T0 - 60_000);
    let broken = false;
    const l = loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => { if (broken) throw new Error('disk'); return w.j.entries.slice(); } } });
    await l.tick(); expect(l.status().lease.live).toBe(true);
    broken = true; w.now += 3_000; await l.tick(); // 3 s: past the 2 s status memo, so status falls back to the tick's record
    const s = l.status();
    expect(s.lease.live).toBe(false); expect(s.lastError).toContain('union-unreadable');
  });
});

describe('owner request withdrawal reads', () => {
  it('finds an archived withdrawal and distinguishes an incomplete read from an absent record', () => {
    const w = world();
    const ask = { project: CK, bindingVersion: 'v1', episode: 'e1', requestVersion: 'r1' };
    const key = ownerNeedsAskKey(ask);
    const withdrawal = { kind: 'owner-ask-withdrawal' as const, key, ask, coordinator: 'm_a', leaseEpoch: 1 };
    const emit = w.j.emit('m_a');
    emit('owner-ask-withdrawal:' + key, buildOwnerNeedsWithdrawal(withdrawal));
    const journal = { emit, loadUnion: () => [] };
    const complete = loop(w, {}, { journal: { ...journal, loadUnionCompleteReadOnly: () => w.j.entries } });
    expect(complete.ownerNeedsWithdrawal(ask)).toEqual({ available: true, record: withdrawal });
    expect(complete.ownerNeedsWithdrawal({ ...ask, requestVersion: 'r2' })).toEqual({ available: true, record: null });

    const incomplete = loop(w, {}, { journal: { ...journal, loadUnionCompleteReadOnly: () => null } });
    expect(incomplete.ownerNeedsWithdrawal(ask)).toEqual({ available: false });
  });
});

describe('owner request completion receipt recovery', () => {
  it('recovers an exact archived receipt after restart and refuses conflicting records', () => {
    const w = world();
    const binding = { physical: 1, logical: 0, node: 'm_a' };
    const ask = { project: CK, bindingVersion: '1.0.m_a', episode: 'e1', requestVersion: 'r1' };
    const recordKey = ownerNeedsCompletionRecordKey(ask);
    const recordedAt = new Date(T0).toISOString();
    const evidenceHash = 'a'.repeat(64);
    const emit = w.j.emit('m_a');
    emit(recordKey, buildOwnerNeedsCompletion(ask, binding, 4, { evidenceHash, evidenceIds: ['pr'], machine: 'm_a', at: recordedAt }));
    const archived: UnionEntry[] = JSON.parse(JSON.stringify(w.j.entries));
    const journal = { emit, loadUnion: () => [], loadUnionCompleteReadOnly: () => archived };
    const restarted = loop(w, {}, { journal });

    archived.push(archived[0]);
    expect(restarted.ownerNeedsCompletion(ask)).toEqual({
      available: true, record: { recordKey, recordedAt, evidenceHash, leaseEpoch: 4 },
    });
    expect(restarted.ownerNeedsCompletion({ ...ask, requestVersion: 'r2' })).toEqual({ available: true, record: null });

    const [original] = archived;
    archived.push({ ...original, data: { ...original.data, evidenceHash: 'b'.repeat(64) } });
    expect(restarted.ownerNeedsCompletion(ask)).toEqual({ available: false });
    expect(loop(w, {}, { journal: { ...journal, loadUnionCompleteReadOnly: () => null } }).ownerNeedsCompletion(ask))
      .toEqual({ available: false });
  });
});

describe('owner request decision snapshot', () => {
  it('distinguishes pending, stale and resolved requests and refuses contradictory outcomes', () => {
    const w = world();
    bind(w);
    const binding = w.j.entries[0].data.hlc as HlcTimestamp;
    const disclosure = { revision: 'd1', action: 'approve' };
    const emit = w.j.emit('m_a');
    const at = new Date(T0).toISOString();
    const evidenceHash = 'a'.repeat(64);
    emit('waiting-check', buildCheckEvent({
      conversationKey: CK, verdict: 'waiting-on-user', evidenceHash, evidenceIds: [], progressSeen: false, machine: 'm_a', at,
    }));
    const ask = resolveOwnerNeedsWaitIdentity(w.j.entries, CK, disclosure)!;
    let reads = 0;
    const l = loop(w, {}, { journal: { emit, loadUnion: () => [], loadUnionCompleteReadOnly: () => { reads++; return w.j.entries; } } });
    expect(l.ownerNeedsDecision(ask, disclosure)).toEqual({ available: true, record: { status: 'pending', ask } });
    expect(reads).toBe(1);
    expect(l.ownerNeedsDecision(ask, { ...disclosure, revision: 'd2' })).toEqual({ available: true, record: { status: 'stale' } });

    emit(ownerNeedsCompletionRecordKey(ask), buildOwnerNeedsCompletion(ask, binding, 4, { evidenceHash, evidenceIds: [], machine: 'm_a', at }));
    expect(l.ownerNeedsDecision(ask, disclosure)).toMatchObject({ available: true, record: { status: 'completed' } });
    const completion = w.j.entries.pop()!;
    const key = ownerNeedsAskKey(ask);
    emit('owner-ask-withdrawal:' + key, buildOwnerNeedsWithdrawal({ kind: 'owner-ask-withdrawal', key, ask, coordinator: 'm_a', leaseEpoch: 4 }));
    expect(l.ownerNeedsDecision(ask, disclosure)).toMatchObject({ available: true, record: { status: 'withdrawn' } });
    w.j.entries.push(completion);
    expect(l.ownerNeedsDecision(ask, disclosure)).toEqual({ available: false });
  });
});

describe('owner request journal write preparation', () => {
  it('prepares one completion entry only after the fenced writer accepts the epoch and rereads the request', async () => {
    const w = world();
    bind(w);
    const bindingHlc = w.j.entries[0].data.hlc as HlcTimestamp;
    const initial = { revision: 'd1', action: 'approve' };
    let current = initial;
    const emit = w.j.emit('m_a');
    const check = { evidenceHash: 'a'.repeat(64), evidenceIds: [], machine: 'm_a', at: new Date(T0).toISOString() };
    emit('waiting-check', buildCheckEvent({ ...check, conversationKey: CK, verdict: 'waiting-on-user', progressSeen: false }));
    const ask = resolveOwnerNeedsWaitIdentity(w.j.entries, CK, initial)!;
    let epoch = 4;
    const appendOwnerNeedsDecision: NonNullable<ChiefOfStaffLoopDeps['journal']['appendOwnerNeedsDecision']> =
      async (expected, prepare) => {
        await Promise.resolve();
        if (epoch !== expected) return false;
        const plan = prepare();
        return plan ? emit(plan.key, plan.build).outcome === 'emitted' : false;
      };
    const l = loop(w, {}, { journal: { emit, loadUnion: () => [], loadUnionCompleteReadOnly: () => w.j.entries, appendOwnerNeedsDecision } });
    const disclosure = vi.fn(() => current);
    const approve = () => l.appendOwnerNeedsDecision(ask, 4, disclosure, { kind: 'completion', bindingHlc, check });
    const revisionRace = approve();
    current = { ...initial, revision: 'd2' };
    await expect(revisionRace).resolves.toBe(false);

    current = initial;
    const leaseRace = approve();
    epoch = 5;
    await expect(leaseRace).resolves.toBe(false);
    expect(disclosure).toHaveBeenCalledTimes(1);
    expect(w.j.entries).toHaveLength(2);

    epoch = 4;
    w.holds = false;
    await expect(approve()).resolves.toBe(false);
    w.holds = true;
    await expect(approve()).resolves.toBe(true);
    await expect(approve()).resolves.toBe(false);
    expect(w.j.entries).toHaveLength(3);
    expect(l.ownerNeedsDecision(ask, initial)).toMatchObject({ available: true, record: { status: 'completed' } });
  });
});

describe('clampLoopConfig', () => {
  it('applies the floors and the breaker upper bound', () => {
    const c = clampLoopConfig({ tickMinutes: 1, minCadenceHours: 0.1, breakerRestartsPerWeek: 9999, maxRunHours: 0, noteTime: 'bogus' });
    expect(c.tickMinutes).toBe(5); expect(c.minCadenceHours).toBe(1); expect(c.breakerRestartsPerWeek).toBe(Math.floor((7 * 24 * 60) / 5 / 10)); expect(c.maxRunHours).toBe(0.25); expect(c.noteTime).toBe('08:00');
    // Not set, or not a list: every project, as before. A list keeps only its text entries.
    expect(c.restartProjects).toBeNull(); expect(clampLoopConfig({ restartProjects: 'all' as never }).restartProjects).toBeNull();
    expect(clampLoopConfig({ restartProjects: ['telegram:1', 5 as never] }).restartProjects).toEqual(['telegram:1']);
    expect(clampLoopConfig({ restartProjects: ['telegram:1@2026-12-25', 'telegram:2', 'telegram:3@soon'] })).toMatchObject({ restartProjects: ['telegram:1', 'telegram:2', 'telegram:3'], restartedOn: { 'telegram:1': '2026-12-25' } });
  });
});

describe('pure pieces', () => {
  it('applyVerdictFloors: no judge ⇒ unknown; unresolvable citation ⇒ unknown; stalled on conversation-only evidence ⇒ unknown; done-verified from a judge ⇒ claims-done', () => {
    const w = world(); const b = bundle(w);
    expect(applyVerdictFloors(null, b, H).verdict).toBe('unknown');
    expect(applyVerdictFloors({ verdict: 'stalled', citedIds: ['nope'], reason: 'r' }, b, H).floored).toBe('unresolvable-citation');
    expect(applyVerdictFloors({ verdict: 'stalled', citedIds: ['tail'], reason: 'r' }, b, H).verdict).toBe('unknown');
    expect(applyVerdictFloors({ verdict: 'stalled', citedIds: ['run'], reason: 'r' }, b, H).verdict).toBe('stalled');
    expect(applyVerdictFloors({ verdict: 'done-verified', citedIds: ['run'], reason: 'r' }, b, H).verdict).toBe('claims-done');
    expect(applyVerdictFloors({ verdict: 'moving', citedIds: [], reason: 'r' }, b, H).verdict).toBe('moving');
  });
  it('detectProgress: merged PR, done flip, or net diff past the high-water mark; churn and shrink are activity', () => {
    const w = world(); const b = bundle(w);
    expect(detectProgress({ ...b, netDiffLines: 25 }, null, 20, null).progress).toBe(true);
    expect(detectProgress({ ...b, netDiffLines: 25 }, { netDiffHighWater: 30 } as never, 20, null).progress).toBe(false);
    expect(detectProgress({ ...b, mergedPrsSinceLastCheck: 1 }, null, 20, null).progress).toBe(true);
    expect(detectProgress({ ...b, doneItems: { pr: 'pass' } }, null, 20, { pr: 'fail' }).progress).toBe(true);
    expect(detectProgress({ ...b, doneItems: { pr: 'pass' } }, null, 20, { pr: 'pass' }).progress).toBe(false);
  });
  it('planDue: never-checked projects are due; cadence due; dirty due only past the gap', () => {
    const p = { conversationKey: CK } as never;
    expect(planDue([p], new Map(), new Set(), T0, 30)).toHaveLength(1);
    const st = { lastCheckAt: new Date(T0 - 2 * H).toISOString(), nextCheckAt: new Date(T0 + 20 * H).toISOString() } as never;
    expect(planDue([p], new Map([[CK, st]]), new Set(), T0, 30)).toHaveLength(0);
    expect(planDue([p], new Map([[CK, st]]), new Set([CK]), T0, 30)).toHaveLength(1);
    const recent = { lastCheckAt: new Date(T0 - 10 * 60_000).toISOString(), nextCheckAt: new Date(T0 + 20 * H).toISOString() } as never;
    expect(planDue([p], new Map([[CK, recent]]), new Set([CK]), T0, 30)).toHaveLength(0);
  });
  it('composeNote: sections capped with +N more; empty ⇒ null; the one pre-pause line', () => {
    const items: NoteItem[] = Array.from({ length: 7 }, (_, i) => ({ kind: 'needs-you' as const, text: `item ${i}` }));
    const t = composeNote(items, 5, 'https://x', null)!;
    expect(t).toContain('Needs you'); expect(t).toContain('+2 more: https://x'); expect(t).not.toContain('item 6');
    expect(composeNote([], 5, 'https://x', null)).toBeNull();
    expect(composeNote([], 5, 'https://x', 10 * H)).toMatch(/pause in about 10h/);
    expect(composeNote([], 5, 'https://x', 30 * H)).toBeNull();
  });
  it('boundProjects: only confirmed, open bindings', () => {
    const w = world(); bind(w); expect(boundProjects(w.j.entries)).toHaveLength(1);
    const w2 = world(); bind(w2, { confirmedBy: undefined, confirmedAt: undefined }); expect(boundProjects(w2.j.entries)).toHaveLength(0);
  });
});

describe('ChiefOfStaffLoop — a check that could not read the evidence', () => {
  it('is on record, is never the last check, and is tried again after 30 minutes', async () => {
    const w = world(); bind(w); renew(w, T0 - H); w.judge = { verdict: 'moving', citedIds: ['run'], reason: 'The first part is in review.' };
    let broken = false; let tries = 0;
    const l = loop(w, {}, { gather: async () => { tries++; if (broken) throw new Error('cannot read'); return bundle(w); } });
    await l.tick();
    broken = true; w.now += 27 * H; await l.tick();
    expect(checks(w)).toEqual(['moving', 'unknown']);
    expect(l.projectsSummary()[0]).toMatchObject({ lastVerdict: 'moving', lastCheckAt: new Date(T0).toISOString() });
    expect(l.projectsOverview()![0]).toMatchObject({ lastCheckUnreadable: true, lastNote: 'gather-failed' });
    expect(l.projectsSummary()[0]).toMatchObject({ activity: null, progressWords: 'The last check could not read the evidence.' });
    w.now += 29 * 60_000; await l.tick();
    expect(tries).toBe(2);
    for (const expected of [3, 4]) { w.now += 30 * 60_000; await l.tick(); expect(tries).toBe(expected); }
    expect(checks(w)).toEqual(['moving', 'unknown', 'unknown']); // the third try in a row stores nothing more today
    broken = false; w.now += 30 * 60_000; await l.tick();
    expect(checks(w).at(-1)).toBe('moving');
    expect(l.projectsOverview()![0]).toMatchObject({ lastCheckUnreadable: false, lastNote: 'The first part is in review.' });
    broken = true; w.now += H;
    expect(await l.checkNow(CK, 'chief-of-staff', { now: true })).toEqual({ ok: false, reason: 'unreadable' });
    expect(w.claims).toEqual([]);
  });
  it('landing while a verified project closes does not take it off the finished list', async () => {
    const w = world({ bundle: { doneItems: { pr: 'pass' } } }); bind(w); renew(w, T0 - H);
    const l = loop(w); await l.tick();
    expect(l.verifiedClosings().map((c) => c.key)).toEqual([CK]);
    const verified = w.j.entries.find((e) => e.data.verdict === 'done-verified')!.data;
    w.j.entries.push({ origin: 'm_b', data: { ...verified, recordKey: 'check:late', verdict: 'unknown', note: 'gather-failed', evidenceHash: '0'.repeat(64), hlc: { ...(verified.hlc as HlcTimestamp), logical: 1 } } });
    expect(l.verifiedClosings().map((c) => c.key)).toEqual([CK]);
  });
});

describe('ChiefOfStaffLoop — gates', () => {
  it('does nothing when disabled or not the lease holder', async () => {
    const w = world({ enabled: false }); bind(w); const l = loop(w); await l.tick(); expect(checks(w)).toEqual([]);
    const w2 = world({ holds: false }); bind(w2); await loop(w2).tick(); expect(checks(w2)).toEqual([]);
  });
  it('lease: no renewals ⇒ paused; a stalled verdict then produces a needs-you line and NO claim', async () => {
    const w = world({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'nothing moved' } }); bind(w);
    const l = loop(w); await l.tick();
    expect(w.claims).toEqual([]); expect(checks(w)).toEqual(['stalled']);
    expect(l.status().lease.live).toBe(false);
    // The note (clock is at 08) carries the paused line.
    expect(w.notes.join('\n')).toMatch(/paused; check in here/);
  });
  it('lease: a signature-valid renewal makes it live; an invalid one does not', async () => {
    const w = world(); renew(w, T0 - H, false); expect(loop(w).lease(T0).live).toBe(false);
    renew(w, T0 - H, true); expect(loop(w).lease(T0).live).toBe(true);
    expect(loop(w).lease(T0 + 72 * H).live).toBe(false);
  });
  it('the one line before a pause goes out only while a project is tracked', async () => {
    const run = async (tracked: boolean) => {
      const w = world({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'work goes on' } });
      if (tracked) bind(w);
      renew(w, T0 - 60 * H); // 72 h lease: 12 h are left
      const l = loop(w); await l.tick();
      expect(l.status().lease.live).toBe(true);
      return w.notes;
    };
    expect(await run(true)).toEqual([expect.stringMatching(/^Nothing new needs you\. I pause in about 12h/)]);
    expect(await run(false)).toEqual([]);
  });
  it('recordRenewal writes a renewal signed by this machine', async () => {
    const w = world(); const l = loop(w);
    expect(l.recordRenewal({ renewedVia: 'telegram', principal: 'owner:1', sign: (c) => `sig:${c.length}` })).toBe(true);
    expect(l.lease(T0).live).toBe(true);
  });
});

describe('ChiefOfStaffLoop — verdicts → actions (lease live)', () => {
  const live = (over: Partial<World> = {}) => { const w = world(over); bind(w); renew(w, T0 - H); return w; };

  function stalledWorld() {
    const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'No verified change' } });
    const emit = w.j.emit('m_a');
    const bindingHlc = boundProjects(w.j.entries)[0].binding.bindingHlc;
    const notices: string[] = [];
    const deps: Partial<ChiefOfStaffLoopDeps> = {
      momentumPacing: () => ({}), momentumOwnedLocally: () => true,
      journal: { emit, awaitDurable: async () => {}, loadUnion: () => w.j.entries.slice(), loadUnionComplete: () => w.j.entries.slice(), loadMomentumEvidence: () => w.j.entries.slice() },
      sendStallToChief: async (text: string) => { notices.push(text); return true; },
    };
    const at = (h: number) => new Date(T0 + h * H).toISOString();
    const check = (h: number, progress = false, verdict: 'stalled' | 'unknown' | 'drifting' | 'moving' = 'stalled') => emit('check:' + h, buildCheckEvent({ conversationKey: CK,
      verdict: progress ? 'moving' : verdict, note: 'The review step has no accepted result.', evidenceHash: 'a'.repeat(64), evidenceIds: [], progressSeen: progress, machine: 'm_a', at: at(h) }));
    function wake(s: number, h: number) {
      const intentKey = CK + ':1:' + s;
      const rec = { intentKey, writer: 'ownership-machine' as const, machine: 'm_a', at: at(h) };
      emit(intentKey, buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: s, claimedAt: at(h), machine: 'm_a', holderSignature: 's' }));
      emit(intentKey + ':outcome:executing', buildOutcome({ ...rec, transition: 'executing', bindingHlc }));
      emit(intentKey + ':outcome:started', buildOutcome({ ...rec, transition: 'started', runId: 'run-' + s }));
    }
    check(0); wake(1, 0);
    return { w, deps, check, wake, notices, bindingHlc, at };
  }
  it('withholds the direct alarm and retry while output rises or is unknown and finds an actionable stall later', async () => {
    const { w, deps, wake, notices } = stalledWorld();
    wake(2, 0.5); wake(3, 1.5);
    let evidence: 'movement' | 'unknown' | 'actionable' = 'movement';
    const times: number[] = [];
    deps.momentumPacing = () => ({ observation: { state: 'stalled', at: w.now, reason: 'Review' },
      retryEvidence: after => { times.push(after); return evidence; } });
    w.now = T0 + 3.5 * H;
    await loop(w, {}, deps).tick();
    expect(notices).toEqual([]);
    expect(w.claims).toHaveLength(0);
    expect(times).toContain(T0 + 1.5 * H);
    w.now += H;
    evidence = 'unknown';
    await loop(w, {}, deps).tick();
    expect(notices).toEqual([]);
    expect(w.claims).toHaveLength(0);
    w.now += H;
    evidence = 'actionable';
    await loop(w, {}, deps).tick();
    expect(notices).toHaveLength(1);
    expect(w.claims).toHaveLength(1);
  });

  it('holds the Momentum service repeat at the action gate after three deliveries until a child can act', async () => {
    const { MomentumWakeService, actionableStall } = await import('../../src/core/MomentumCaptureService.js');
    const { w, deps, wake } = stalledWorld();
    wake(2, 0.5); wake(3, 1.5);
    w.now = T0 + 4 * H;
    const at = w.now - 60_000;
    const entry = (recordType: string, body: Record<string, unknown>, writerRole = 'server') => ({
      origin: 'm1', data: { recordType, writerRole, conversationKey: CK, body, op: 'put',
        recordKey: recordType + String(body.nodeId ?? ''), hlc: { physical: at - 1, logical: 0, node: 'm1' } },
    });
    const step = (nodeId: string, parentId: string, type: string) => entry('milestone-node', {
      conversationKey: CK, nodeId, parentId, title: 'Water garden', result: 'Plants watered',
      check: { type, spec: '["node","water.js"]', artifact: 'water.js' },
      target: new Date(w.now + 24 * H).toISOString(), forecast: 'tomorrow', status: 'active',
      confidence: 'medium', dependsOn: [],
    }, 'project-session');
    const entries = [
      step('garden', 'root', 'owner-confirms'),
      entry('momentum-freshness', { at, conversationKey: CK, verdict: 'stalled', stalledNodes: ['water'],
        eventId: 'garden-turn', lastTurnEndAt: at - H, fingerprintScope: 'unbound' }),
      entry('stop-record', { episodeKey: 'garden-stop', conversationKey: CK, lastEventId: 'garden-turn',
        idleStartMs: at - H, lastTurnEndMs: at - H, turnEnds: 1, stalledNodes: ['water'], closedAtMs: null }),
    ];
    let rising = true;
    deps.momentumPacing = () => ({
      observation: { state: 'stalled', at, reason: 'Review' },
      retryEvidence: after => rising ? 'movement' : actionableStall(entries, CK, after, w.now) ? 'actionable' : 'unknown',
    });
    const chief = loop(w, {}, deps);
    const sent: string[] = [];
    const service = new MomentumWakeService({
      now: () => w.now, intervalMs: 180_000, enabled: () => true, holdsLease: () => true,
      readUnion: () => ({ complete: true, entries }), linkedProgressAttempt: () => ({ key: 'unbound', attemptKey: null }),
      isOwnerPaused: () => false, isParked: () => false, retryHeld: key => !!chief.actionGate(key).retryHeld,
      s10: { gateOpen: () => true, mode: () => 's10' },
      write: () => ({ outcome: 'emitted' }),
      claim: async i => { sent.push(i.payload.text); return { outcome: 'started' }; },
    });
    entries.push(step('water', 'garden', 'command'));
    expect(chief.actionGate(CK).retryHeld).toBe(true);
    expect(chief.actionGate(CK).newestCheckAgeMs).not.toBe(Infinity);
    expect(await service.tick()).toMatchObject({ sent: 0 });
    expect(sent).toEqual([]);
    rising = false;
    entries.pop();
    expect(chief.actionGate(CK).retryHeld).toBe(true);
    entries.push(step('water', 'garden', 'command'));
    expect(await service.tick()).toMatchObject({ sent: 1 });
    expect(sent[0]).toContain('Water garden');
  });

  it('shows the gate time after two wakes with an unknown verdict and respects a filed wait', async () => {
    const { w, deps, check, wake, at, bindingHlc } = stalledWorld();
    wake(2, 0.5);
    check(0.6, false, 'unknown');
    w.now = T0 + 0.65 * H;
    for (const state of ['stalled', 'waiting'] as const) {
      const observation = { state, at: w.now, reason: '' };
      const entries = w.j.entries;
      const snapshot = { complete: entries, recent: entries, momentumProjects: [CK], localCount: entries.length, momentumObservations: { [CK]: observation } };
      const l = loop(w, {}, { ...deps, momentumPacing: () => ({ observation }), dashboardMomentumPacing: () => ({}),
        journal: { ...deps.journal!, readDashboard: async () => snapshot } });
      const gate = l.actionGate(CK);
      expect(gate.nextActionAllowedAt).toBe(at(state === 'stalled' ? 1.5 : 24.5));
      expect((await l.dashboardSnapshot()).projects[0].nextActionAllowedAt).toBe(gate.nextActionAllowedAt);
    }

    // Background work excuses the second attempt, but its delivery still sets
    // a minimum pause once the observation of a released step expires.
    const attempt = CK + ':1:2';
    w.j.emit('m_a')(backgroundLiveRecordKey(CK, attempt, false),
      buildBackgroundLiveEvent(CK, bindingHlc, attempt, false, at(0.55)));
    const seen = { state: 'stalled' as const, at: w.now, reason: '', released: true };
    const entries = w.j.entries;
    for (const offset of [0, 1]) {
      w.now = seen.at + 15 * 60_000 + offset;
      const observation = offset === 0 ? seen : { state: 'other' as const, at: seen.at, reason: '' };
      const snapshot = { complete: entries, recent: entries, momentumProjects: [CK], localCount: entries.length, momentumObservations: { [CK]: seen } };
      const l = loop(w, {}, { ...deps, momentumPacing: () => ({ observation, s10GateOpen: true }),
        dashboardMomentumPacing: () => ({ s10GateOpen: true }), journal: { ...deps.journal!, readDashboard: async () => snapshot } });
      const gate = l.actionGate(CK);
      expect(gate.nextActionAllowedAt).toBe(at(offset === 0 ? 0.5 : 1));
      expect((await l.dashboardSnapshot()).projects[0].nextActionAllowedAt).toBe(gate.nextActionAllowedAt);
    }
    expect(w.claims).toEqual([]);
  });

  it.each(['stalled', 'waiting'] as const)('keeps the %s inspection deadline separate from wake permission on every view', async (state) => {
    const { w, deps, at } = stalledWorld();
    w.now = T0 + 0.75 * H;
    const emit = w.j.emit('m_a');
    emit('project-inspection:recent', buildCheckEvent({ conversationKey: CK, verdict: 'unknown',
      note: 'The step was inspected.', evidenceHash: 'b'.repeat(64), evidenceIds: [],
      progressSeen: false, machine: 'm_a', at: at(0.5) }, true));
    expect(w.j.entries.at(-1)?.data.recordType).toBe('project-inspection');
    const local = w.j.entries.slice();
    const observation = { state, at: w.now, reason: 'Review' };
    // Exercise both the identity fast path and a complete view with a remote inspection.
    for (const remote of [false, true]) {
      const complete = local.slice();
      if (remote) complete.push({ ...local.at(-1)!, origin: 'm_b',
        data: { ...local.at(-1)!.data, at: at(0.7), recordKey: 'project-inspection:remote' } });
      const snapshot = { complete, recent: complete, localCount: local.length,
        momentumProjects: [CK], momentumObservations: { [CK]: observation } };
      const l = loop(w, {}, { ...deps, momentumPacing: () => ({ observation }),
        dashboardMomentumPacing: () => ({}), journal: { ...deps.journal!, readDashboard: async () => snapshot } });
      const detail = l.projectDetail(CK)!.state as { lastCheckAt: string; nextCheckAt: string };
      const summary = (await l.dashboardSnapshot()).projects[0];
      expect(detail.lastCheckAt).toBe(at(0.5));
      expect(summary.lastCheckAt).toBe(at(remote ? 0.7 : 0.5));
      expect(summary.nextCheckAt).toBe(detail.nextCheckAt);
      expect(l.projectsSummary()[0].nextCheckAt).toBe(detail.nextCheckAt);
      expect(l.projectsOverview()![0].nextCheckAt).toBe(detail.nextCheckAt);
      expect(summary.nextActionAllowedAt).toBe(l.actionGate(CK).nextActionAllowedAt);
      expect(summary.nextCheckAt).not.toBe(summary.nextActionAllowedAt);
      const due = Date.parse(detail.nextCheckAt);
      const projects = boundProjects(local);
      for (const offset of [-1, 0, 1]) {
        const states = new Map([[CK, l.projectDetail(CK)!.state as never]]);
        expect(planDue(projects, states, new Set(), due + offset, 30).length).toBe(offset < 0 ? 0 : 1);
      }
    }
    expect(w.claims).toEqual([]);
  });

  it('leaves times unknown when the dashboard cannot establish local evidence or an observation', async () => {
    const { w, deps } = stalledWorld();
    const entries = w.j.entries;
    for (const missing of ['observation', 'local', 'owner', 'coverage']) {
      const snapshot = {
        complete: missing === 'local' ? null : entries, recent: entries, localCount: entries.length,
        momentumProjects: missing === 'coverage' ? undefined : [CK],
        momentumObservations: missing === 'observation' ? {} : { [CK]: { at: w.now, state: 'stalled' as const, reason: '' } },
      };
      const l = loop(w, {}, { ...deps, dashboardMomentumPacing: () => ({}), momentumOwnedLocally: () => missing !== 'owner',
        journal: { ...deps.journal!, readDashboard: async () => snapshot } });
      expect((await l.dashboardSnapshot()).projects[0]).toMatchObject({ timing: 'not-known', nextActionAllowedAt: null, nextCheckAt: null });
    }
  });

  it('projects thirty dashboard rows with no per-project evidence reads', async () => {
    const { w, deps } = stalledWorld();
    const keys = [CK];
    for (let i = 1; i < 30; i++) {
      const key = 'telegram:' + (20000 + i);
      keys.push(key);
      w.j.emit('m_a')('binding:' + key, buildBindingPut({ conversationKey: key, goal: 'Project ' + i, checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR' }], linked: {}, confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString() }));
    }
    const entries = w.j.entries;
    const momentumObservations = Object.fromEntries(keys.map(k => [k, { at: w.now, state: 'stalled' as const, reason: '' }]));
    const snapshot = { complete: entries, recent: entries, localCount: entries.length, momentumProjects: keys, momentumObservations };
    let reads = 0;
    const l = loop(w, {}, { ...deps, dashboardMomentumPacing: () => ({}), momentumPacing: () => { reads++; return null; },
      journal: { ...deps.journal!, readDashboard: async () => ({ ...snapshot }), loadMomentumEvidence: () => { reads++; return null; } } });
    expect((await l.dashboardSnapshot()).projects).toHaveLength(30);
    expect(reads).toBe(0);
    expect(w.claims).toEqual([]);
  });

  it('matches the gate for an unenrolled project with two machines and distinguishes unbounded time', async () => {
    const { w, deps } = stalledWorld();
    const entries = w.j.entries;
    const snapshot = { complete: entries, recent: entries, localCount: entries.length, momentumProjects: [] };
    const l = loop(w, {}, { ...deps, momentumPacing: () => 'inspect-only', dashboardMomentumPacing: () => ({}),
      dashboardMachines: () => [{ machineId: 'm_a' }, { machineId: 'm_b' }],
      journal: { ...deps.journal!, readDashboard: async () => snapshot } });
    expect(l.actionGate(CK).nextActionAllowedAt).toBeNull();
    expect((await l.dashboardSnapshot()).projects[0]).toMatchObject({ timing: 'not-known', nextActionAllowedAt: l.actionGate(CK).nextActionAllowedAt });
    const startup = loop(w, {}, { ...deps, dashboardMomentumPacing: () => 'unknown',
      journal: { ...deps.journal!, readDashboard: async () => snapshot } });
    expect((await startup.dashboardSnapshot()).projects[0].timing).toBe('not-known');
    const fresh = live();
    const complete = fresh.j.entries;
    const single = loop(fresh, {}, { dashboardMomentumPacing: () => ({}), dashboardMachines: () => [{ machineId: 'm_a' }],
      journal: { ...deps.journal!, readDashboard: async () => ({ complete, recent: complete, momentumProjects: [], localCount: complete.length }) } });
    expect((await single.dashboardSnapshot()).projects[0]).toMatchObject({ timing: 'known', nextActionAllowedAt: null });
  });
  it('actually attempts a fourth wake on the two hour boundary without waiting for a daily check', async () => {
    const { w, deps, wake } = stalledWorld();
    wake(2, 0.5); wake(3, 1.5);
    w.now = T0 + 3.5 * H - 1;
    await loop(w, {}, deps).tick(); expect(w.claims).toHaveLength(0);
    w.now++;
    await loop(w, {}, deps).tick(); expect(w.claims).toHaveLength(1);
  });
  it('alerts only the Chief once at three delivered wakes across loop restarts and rearms after progress', async () => {
    const { w, deps, check, wake, notices } = stalledWorld();
    const tick = async (h: number) => { w.now = T0 + h * H; await loop(w, {}, deps).tick(); };
    wake(2, 0.5); await tick(0.6); expect(notices).toHaveLength(0);
    wake(3, 1.5); await tick(1.6); expect(notices).toHaveLength(1);
    expect(notices[0]).toMatch(/progress/i);
    wake(4, 3.5); await tick(3.6); expect(notices).toHaveLength(1);
    check(4, true); check(5); wake(5, 5); wake(6, 5.5); await tick(5.6); expect(notices).toHaveLength(1);
    wake(7, 6.5); await tick(6.6); expect(notices).toHaveLength(2);
    expect(w.notes.join(' ')).not.toMatch(/parked|without verified progress/i);
    expect(w.immediates).toEqual([]);
  });
  it('keeps a stalled run through unknown, drifting and moving checks without asking the owner to unpark', async () => {
    for (const verdict of ['unknown', 'drifting', 'moving'] as const) {
      const { w, deps, check, wake } = stalledWorld();
      wake(2, 0.5); wake(3, 1.5); wake(4, 3.5); check(4, false, verdict);
      w.now = T0 + 4 * H;
      const l = loop(w, {}, deps);
      expect(l.projectsSummary()[0].parked).toBe(false);
      await l.tick();
      expect(w.notes.join(' ')).not.toMatch(/unpark/i);
      check(5); w.now = T0 + 7.5 * H;
      await loop(w, {}, deps).tick(); expect(w.claims).toHaveLength(1);
      expect(loop(w, { restartProjects: [] }, deps).projectsSummary()[0].parked).toBe(true);
    }
  });
  it('reserves the exact third wake before delivery and refuses an incomplete or stale takeover', async () => {
    const { w, deps, wake } = stalledWorld();
    wake(2, 0.5); wake(3, 1.5); w.now += 1.6 * H;
    const keys: string[] = [];
    let flushed = false;
    const normal = deps.journal!;
    const stale = w.j.entries.slice();
    const sender = async (text: string, key: string) => {
      keys.push(key);
      if (flushed && text.includes('review step')) keys.push('reason and durable key');
      throw new Error('crash after delivery');
    };
    const send = (complete: () => UnionEntry[] | null) => loop(w, {}, { ...deps, sendStallToChief: sender,
      journal: { ...normal, loadUnion: () => stale, loadUnionComplete: complete, awaitDurable: async () => { flushed = true; } } }).tick();
    await send(() => null); expect(keys).toEqual([]);
    await send(() => w.j.entries.slice());
    expect(keys).toEqual([expect.stringMatching(/^[a-f0-9]{64}$/), 'reason and durable key']);
    await send(() => stale); await send(() => w.j.entries.slice());
    expect(keys).toHaveLength(2);
  });
  it('uses live Momentum to time a delivered wake before the first useful Chief check', async () => {
    const { w, deps, check, at } = stalledWorld();
    check(0.1, false, 'unknown');
    deps.momentumPacing = () => ({ observation: { state: 'stalled', at: w.now, reason: 'The review step has no accepted result.' } });
    const l = loop(w, {}, deps);
    w.now = T0 + H / 4;
    expect(l.actionGate(CK).nextActionAllowedAt).toBe(at(0.5));
    w.now += H / 4;
    await l.tick();
    expect(w.claims).toHaveLength(1);
  });
  it('keeps a named wait and an explicit pause ahead of a stalled retry', async () => {
    const { w, deps, bindingHlc, at } = stalledWorld();
    w.now += H;
    await loop(w, {}, { ...deps, momentumFacet: () => ({ facet: 'all-held', coveredNodes: ['review'], uncoveredNodes: [] }) }).tick();
    expect(checks(w).at(-1)).toBe('moving');
    w.j.emit('m_a')('lc:pause', buildOwnerPauseEvent(CK, 'owner-pause', bindingHlc!, { who: 'owner:1', at: at(2), quote: 'pause', messageRef: 'telegram:1:2' }, 'a'.repeat(16)));
    w.now += 30 * H;
    await loop(w, {}, deps).tick(); expect(w.claims).toEqual([]);
  });

  it('stalled with no live session ⇒ restart-run claim with the goal and remaining items', async () => {
    const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' } }); await loop(w).tick();
    expect(w.claims).toHaveLength(1); expect(w.claims[0].action).toBe('restart-run'); expect(w.claims[0].text).toContain('Ship the thing'); expect(w.claims[0].text).toContain('PR merged');
  });
  it('stalled with a live session ⇒ restart-inject', async () => {
    const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' }, bundle: { liveSession: true } }); await loop(w).tick();
    expect(w.claims[0].action).toBe('restart-inject');
  });
  it('drifting ⇒ redirect carrying the goal, the remaining items and the cited evidence ids — never the judge\'s free text (§2.6)', async () => {
    const w = live({ judge: { verdict: 'drifting', citedIds: ['run'], reason: 'working on docs instead' } }); await loop(w).tick();
    expect(w.claims[0].action).toBe('redirect'); expect(w.claims[0].text).toContain('Ship the thing'); expect(w.claims[0].text).toContain('run'); expect(w.claims[0].text).not.toContain('working on docs instead');
  });
  it('restartProjects names the projects whose work may start again: the others are judged as before, nothing is started and nobody is asked', async () => {
    for (const verdict of ['stalled', 'drifting', 'claims-done'] as const) {
      const judge = { verdict, citedIds: ['run'], reason: 'quiet' };
      const outside = live({ judge }); const l = loop(outside, { restartProjects: ['telegram:1'] }); await l.tick();
      outside.now += 25 * H; await l.tick(); // the second check is where a refuted "done" used to go to the owner
      expect(outside.claims, verdict).toEqual([]); expect(checks(outside)).toEqual([verdict, verdict]); expect(outside.notes.join('\n')).not.toMatch(/Needs you/);
      const named = live({ judge }); await loop(named, { restartProjects: [CK] }).tick();
      expect(named.claims, verdict).toHaveLength(1);
      const unset = live({ judge }); await loop(unset).tick();
      expect(unset.claims, verdict).toHaveLength(1);
    }
  });
  it('switched on by hand on an ordinary agent: nothing is started; naming or resuming one project starts only that one', async () => {
    const OTHER = 'telegram:77';
    const started = async (list: string[] | undefined, act: (w: World) => void = () => {}) => {
      const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' } });
      w.j.emit('m_a')(`binding:${OTHER}`, buildBindingPut({ conversationKey: OTHER, goal: 'Another thing', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: {}, confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString(), initiativeId: 'init-2' } as never));
      act(w);
      await loop(w, { restartProjects: chiefOfStaffRestartList(list, false) ?? null }).tick();
      expect(checks(w)).toEqual(['stalled', 'stalled']); // both are still checked
      return w.claims.map((c) => c.conversationKey);
    };
    expect(await started(undefined)).toEqual([]);
    expect(await started([OTHER])).toEqual([OTHER]);
    const rec = { who: 'owner:1', at: new Date(T0 - H).toISOString(), quote: 'please go on', messageRef: 'telegram:1:2' };
    expect(await started(undefined, (w) => {
      const h = boundProjects(w.j.entries).find((p) => p.conversationKey === OTHER)!.binding.bindingHlc!;
      w.j.emit('m_a')('lc:1', buildOwnerPauseEvent(OTHER, 'owner-resume', h, rec, 'a'.repeat(16)));
    })).toEqual([OTHER]);
  });
  it('an owner who resumes or reopens a project needs no entry in restartProjects; a pause alone opens nothing', async () => {
    const judge: JudgeOutput = { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' };
    const at = new Date(T0 - H).toISOString(); const rec = { who: 'owner:1', at, quote: 'please go on', messageRef: 'telegram:1:2' };
    const claimsAfter = async (act: (w: World, hlc: HlcTimestamp) => void) => {
      const w = live({ judge }); act(w, boundProjects(w.j.entries)[0]!.binding.bindingHlc!);
      await loop(w, { restartProjects: [] }).tick(); return w.claims.length;
    };
    const pause = (w: World, h: HlcTimestamp) => w.j.emit('m_a')('lc:1', buildOwnerPauseEvent(CK, 'owner-pause', h, rec, 'a'.repeat(16)));
    expect(await claimsAfter(() => {})).toBe(0);
    expect(await claimsAfter(pause)).toBe(0);
    expect(await claimsAfter((w, h) => { pause(w, h); w.j.emit('m_a')('lc:2', buildOwnerPauseEvent(CK, 'owner-resume', h, rec, 'b'.repeat(16))); })).toBe(1);
    expect(await claimsAfter((w, h) => { w.j.emit('m_a')('lc:1', buildLifecycleEvent(CK, 'closed', h, 'owner-tap', at)); w.j.emit('m_a')('lc:2', buildLifecycleEvent(CK, 'reopened', h, 'owner-tap', at)); })).toBe(1);
  });
  it('moving ⇒ no claim, check recorded', async () => {
    const w = live({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'pr opened' } }); await loop(w).tick();
    expect(w.claims).toEqual([]); expect(checks(w)).toEqual(['moving']);
  });
  it('judge unavailable ⇒ unknown, no claim; three in a row are logged and never sent to the owner', async () => {
    const lines: string[] = [];
    const w = live({ judge: 'throw' }); const l = loop(w, {}, { log: (x) => { lines.push(x); } });
    for (let i = 0; i < 3; i++) { w.bundle = { netDiffLines: i }; await l.tick(); w.now += 25 * H; }
    expect(w.claims).toEqual([]); expect(checks(w)).toEqual(['unknown', 'unknown', 'unknown']);
    expect(w.notes.join('\n')).not.toContain('evidence'); // the one line before the pause may stand here
    expect(lines.join('\n')).toContain('3 checks in a row could not see enough evidence');
  });
  it('unchanged evidence carries the previous verdict forward without calling the judge', async () => {
    let calls = 0; const w = live({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'r' } });
    const l = loop(w); (l as unknown as { d: ChiefOfStaffLoopDeps }).d.judge = async () => { calls++; return w.judge as JudgeOutput; };
    await l.tick(); w.now += 25 * H; await l.tick();
    expect(calls).toBe(1); expect(checks(w)).toEqual(['moving', 'moving']);
  });
  it('every deterministic item passing and no judgment items ⇒ done-verified: closed, mirrored, result line (no judge call)', async () => {
    const w = live({ bundle: { doneItems: { pr: 'pass' } } }); await loop(w).tick();
    expect(checks(w)).toEqual(['done-verified']); expect(w.mirrored).toEqual([['init-1', 'completed']]);
    expect(boundProjects(w.j.entries)).toHaveLength(0); // closed bindings are no longer bound
    expect(w.notes.join('\n')).toMatch(/Finished and verified/);
  });
  it('judgment item marked owner-confirms ⇒ waiting-on-user with a Confirm done action, nothing closed', async () => {
    const w = world({ bundle: { doneItems: { pr: 'pass' } } }); renew(w, T0 - H);
    bind(w, { doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'ok', kind: 'judgment', text: 'Owner happy' }] });
    await loop(w).tick();
    expect(checks(w)).toEqual(['waiting-on-user']); expect(w.mirrored).toEqual([]); expect(w.notes.join('\n')).toContain('Is Ship the thing finished?'); expect(w.notes.join('\n')).toContain('“Owner happy”'); expect(w.noteActions[0]).toEqual([{ label: 'Done', id: expect.stringMatching(new RegExp(`^cos:confirm-done:${CK}~[0-9a-f]{8}$`)) }]);
  });
  it('claims-done with a failing deterministic item ⇒ redirect; a second refutation ⇒ needs-you', async () => {
    const w = live({ judge: { verdict: 'claims-done', citedIds: ['run'], reason: 'says done' } }); const l = loop(w);
    await l.tick(); expect(w.claims[0]?.action).toBe('redirect');
    w.now += 25 * H; w.bundle = { netDiffLines: 1 }; await l.tick();
    expect(w.claims).toHaveLength(1); expect(w.notes.join('\n')).toMatch(/still fail/);
  });
  it('per-tick restart cap: a third stalled project waits for the next tick', async () => {
    const w = world({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'q' } }); renew(w, T0 - H);
    for (const k of ['telegram:1', 'telegram:2', 'telegram:3']) w.j.emit('m_a')(`binding:${k}`, buildBindingPut({ conversationKey: k, goal: `g ${k}`, checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR' }], linked: {}, confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString() }));
    const l = loop(w, { restartsPerTick: 2 }); await l.tick();
    expect(w.claims).toHaveLength(2);
    w.now += 16 * 60_000; await l.tick(); // dirty ⇒ due after the gap? gap is 30 min: not yet
    expect(w.claims).toHaveLength(2);
    w.now += 20 * 60_000; await l.tick();
    expect(w.claims).toHaveLength(3);
  });
  it('a parked project is never restarted and the note asks nothing; an owner tap still unparks', async () => {
    const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'q' } });
    // Three prior attempts without progress: write intents + started outcomes by hand.
    const { buildIntent, buildOutcome } = await import('../../src/core/ChiefOfStaffStore.js');
    for (let s = 1; s <= 3; s++) {
      w.j.emit('m_a')(`${CK}:1:${s}`, buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: s, claimedAt: new Date(T0 - (4 - s) * H).toISOString(), machine: 'm_a', holderSignature: 's' }));
      w.j.emit('m_a')(`${CK}:1:${s}:outcome:executing`, buildOutcome({ intentKey: `${CK}:1:${s}`, transition: 'executing', writer: 'ownership-machine', machine: 'm_a', at: new Date(T0).toISOString() }));
      w.j.emit('m_a')(`${CK}:1:${s}:outcome:started`, buildOutcome({ intentKey: `${CK}:1:${s}`, transition: 'started', writer: 'ownership-machine', machine: 'm_a', at: new Date(T0).toISOString(), runId: `r${s}` }));
    }
    const l = loop(w); await l.tick();
    expect(w.claims).toEqual([]); expect(w.notes.join('\n')).not.toMatch(/park/i);
    expect(await l.ownerTap(`cos:unpark:${CK}`, 'owner-tap')).toBe('ok');
    expect(w.j.entries.some((e) => e.data.recordType === 'binding-lifecycle' && e.data.event === 'unpark' && e.data.by === 'owner-tap')).toBe(true);
  });
  it('open intents older than a tick are settled before acting', async () => {
    const w = live({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'r' } });
    const { buildIntent } = await import('../../src/core/ChiefOfStaffStore.js');
    w.j.emit('m_a')(`${CK}:1:9`, buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: 9, claimedAt: new Date(T0 - H).toISOString(), machine: 'm_a', holderSignature: 's' }));
    await loop(w).tick();
    expect(w.settled).toEqual([`${CK}:1:9`]);
  });
});

describe('ChiefOfStaffLoop — note + immediate budget + owner tap', () => {
  it('a quiet day sends no note; the note goes out only at the configured hour', async () => {
    const w = world({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'r' }, hour: 13 }); bind(w); renew(w, T0 - H);
    const l = loop(w); await l.tick(); expect(w.notes).toEqual([]);
    w.hour = 8; w.now += 25 * H; await l.tick(); expect(w.notes).toEqual([]); // moving ⇒ nothing to say, lease has 46h left
  });
  it('immediate messages are budgeted; overflow goes to the note', async () => {
    const w = world(); const l = loop(w, { immediateMessagesPerDay: 2 });
    expect(await l.immediate('a')).toBe(true); expect(await l.immediate('b')).toBe(true); expect(await l.immediate('c')).toBe(false);
    expect(w.immediates).toEqual(['a', 'b']);
  });
  it('a non-owner tap is ignored; a confirm-done tap (lease live, deterministic items passing) closes and mirrors', async () => {
    const w = world(); bind(w); renew(w, T0 - H); w.bundle = { doneItems: { pr: 'pass' } }; const l = loop(w);
    expect(await l.ownerTap(`cos:confirm-done:${CK}`, 'member' as never)).toBe('ignored');
    expect(await l.ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).toBe('ok');
    expect(w.mirrored).toEqual([['init-1', 'completed']]); expect(boundProjects(w.j.entries)).toHaveLength(0);
  });
  it('evidenceHash is stable for equal bundles and differs when evidence changes', () => {
    const w = world(); const a = evidenceHash(bundle(w)); const b = evidenceHash(bundle(w)); expect(a).toBe(b);
    expect(evidenceHash({ ...bundle(w), netDiffLines: 3 })).not.toBe(a);
  });
  it('status() reports the tick, lease and project count', async () => {
    const w = world({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'r' } }); bind(w); renew(w, T0 - H);
    const l = loop(w); await l.tick(); const s = l.status();
    expect(s.ticks).toBe(1); expect(s.projects).toBe(1); expect(s.lease.live).toBe(true); expect(s.lastTickMachine).toBe('m_a');
    expect(foldIntentState(w.j.entries).size).toBe(0);
  });
});

describe('ChiefOfStaffLoop — second-pass review fixes (2026-11-09)', () => {
  const live = (over: Partial<World> = {}) => { const w = world(over); bind(w); renew(w, T0 - H); return w; };
  it('a judgment item marked agent-may-certify still pends on the owner: waiting-on-user, nothing closed, no mirror', async () => {
    const w = live({ bundle: { doneItems: { pr: 'pass' } } });
    bind(w, { doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'ok', kind: 'judgment', text: 'owner happy', certify: 'agent-may-certify' }] });
    await loop(w).tick();
    expect(checks(w)).toEqual(['waiting-on-user']); expect(w.mirrored).toEqual([]); expect(w.claims).toEqual([]);
    expect(w.j.entries.some((e) => e.data.recordType === 'binding-lifecycle')).toBe(false);
  });
  it('detectProgress: no durable baseline ⇒ a passing item is NOT a flip (restart caps survive a process restart)', () => {
    const b = { ...bundle(world()), doneItems: { pr: 'pass' as const } };
    expect(detectProgress(b, null, 20, null).progress).toBe(false);
    expect(detectProgress(b, null, 20, { pr: 'fail' }).progress).toBe(true);
    expect(detectProgress(b, null, 20, { pr: 'pass' }).progress).toBe(false);
  });
  it('the check-event carries doneItems and the next tick reads the baseline from the FOLD, not memory', async () => {
    const w = live({ judge: { verdict: 'moving', citedIds: ['run'], reason: 'r' }, bundle: { doneItems: { pr: 'fail' } } });
    await loop(w).tick();
    const first = w.j.entries.find((e) => e.data.recordType === 'check-event')!;
    expect(first.data.doneItems).toEqual({ pr: 'fail' });
    w.now += 25 * H; w.bundle = { doneItems: { pr: 'pass' } }; w.judge = { verdict: 'moving', citedIds: ['run'], reason: 'r2' };
    await loop(w).tick(); // a NEW loop instance: no in-memory baseline
    const second = w.j.entries.filter((e) => e.data.recordType === 'check-event').pop()!;
    expect(second.data.progressSeen).toBe(true);
  });
  it('applyVerdictFloors: an item with unknown age cannot make stalled fresh', () => {
    const b = { ...bundle(world()), items: [{ id: 'run', source: 'run' as const, ageMs: null, value: 'none', unknown: false }] };
    expect(applyVerdictFloors({ verdict: 'stalled', citedIds: ['run'], reason: 'r' }, b, H).verdict).toBe('unknown');
  });
  it('outcomeStarted / rejectionReason: routed counts only when the owner actually started; rejections surface', () => {
    expect(outcomeStarted({ outcome: 'routed', result: { outcome: 'started', runId: 'r' } } as never)).toBe(true);
    expect(outcomeStarted({ outcome: 'routed', result: { outcome: 'rejected', reason: 'lagging-fold' } } as never)).toBe(false);
    expect(rejectionReason({ outcome: 'routed', result: { outcome: 'rejected', reason: 'lagging-fold' } } as never)).toBe('lagging-fold');
    expect(rejectionReason({ outcome: 'started', runId: 'r' } as never)).toBeNull();
  });
  it('a routed claim the other machine rejected is not a restart; it stands in the log and is never sent to the owner', async () => {
    const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' } }); const lines: string[] = [];
    const l = loop(w, {}, { log: (x) => { lines.push(x); } });
    (l as unknown as { d: { protocol: { claim: unknown } } }).d.protocol.claim = async () => ({ outcome: 'routed', owner: 'm_b', result: { outcome: 'rejected', reason: 'lagging-fold' } });
    await l.tick();
    w.now += 1; w.hour = 8; await l.tick();
    expect(lines.join('\n')).toContain('lagging-fold'); expect(w.notes.join('\n')).not.toContain('lagging-fold');
  });
  it('grace tick: when the newest last-tick was another machine\'s, the first tick checks but does not act; the next tick acts', async () => {
    const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' } });
    w.j.emit('m_b')('last-tick:m_b', buildLastTick('m_b', new Date(T0 - 15 * 60_000).toISOString()));
    const l = loop(w);
    await l.tick();
    expect(checks(w)).toEqual(['stalled']); expect(w.claims).toEqual([]);
    w.now += 25 * H; await l.tick();
    expect(w.claims).toHaveLength(1);
  });
  it('a check the journal did not accept ⇒ no action this tick', async () => {
    const w = live({ judge: { verdict: 'stalled', citedIds: ['run'], reason: 'quiet' } });
    const l = loop(w);
    const realEmit = (l as unknown as { d: { journal: { emit: (k: string, b: never) => { outcome: string; seq?: number } } } }).d.journal.emit;
    (l as unknown as { d: { journal: { emit: unknown } } }).d.journal.emit = (k: string, b: never) => (k.startsWith('check:') ? { outcome: 'dropped:schema' } : realEmit(k, b));
    await l.tick();
    expect(w.claims).toEqual([]);
  });
  it('the note goes out on the first tick AT OR AFTER the note hour, not only inside it', async () => {
    const w = live({ judge: { verdict: 'waiting-on-user', citedIds: ['run'], reason: 'needs a decision' }, hour: 11 });
    await loop(w).tick();
    expect(w.notes).toHaveLength(1);
  });
});

describe('ChiefOfStaffLoop — PR 4 surfaces', () => {
  it('writes the root tree record for the CoS conversation once it exists, and only once', async () => {
    const w = world(); const l = loop(w);
    (l as unknown as { d: { rootConversationKey?: () => string | null } }).d.rootConversationKey = () => 'telegram:9';
    await l.tick(); w.now += H; await l.tick();
    const roots = w.j.entries.filter((e) => e.data.recordType === 'tree' && e.data.conversationKey === 'telegram:9');
    expect(roots).toHaveLength(1); expect(roots[0].data.role).toBe('chief-of-staff'); expect(roots[0].data.parentConversationKey).toBeNull();
  });
  it('an unresolvable owner id puts one needs-you line in the note', async () => {
    const w = world({ hour: 8 }); bind(w); renew(w, T0 - H); const l = loop(w);
    (l as unknown as { d: { ownerResolvable?: () => boolean } }).d.ownerResolvable = () => false;
    w.judge = { verdict: 'moving', citedIds: ['run'], reason: 'r' };
    await l.tick();
    expect(w.notes.join('\n')).toContain('No owner id is configured');
  });
  it('status() derives the lease from the records now, not from the last tick', async () => {
    const w = world(); bind(w); const l = loop(w);
    expect(l.status().lease.live).toBe(false);
    renew(w, w.now - H); // written by another machine (not through this loop) ⇒ visible once the 2 s read memo lapses
    w.now += 3_000;
    expect(l.status().lease.live).toBe(true);
  });
});

describe('ChiefOfStaffLoop — durable note state (CMT-1416)', () => {
  /** Three restarts without work: the program parks the project. */
  const park = (w: World) => {
    for (let s = 1; s <= 3; s++) {
      w.j.emit('m_a')(`${CK}:1:${s}`, buildIntent({ conversationKey: CK, action: 'restart-run', leaseEpoch: 1, sequence: s, claimedAt: new Date(T0 - (4 - s) * H).toISOString(), machine: 'm_a', holderSignature: 's' }));
      w.j.emit('m_a')(`${CK}:1:${s}:outcome:executing`, buildOutcome({ intentKey: `${CK}:1:${s}`, transition: 'executing', writer: 'ownership-machine', machine: 'm_a', at: new Date(T0).toISOString() }));
      w.j.emit('m_a')(`${CK}:1:${s}:outcome:started`, buildOutcome({ intentKey: `${CK}:1:${s}`, transition: 'started', writer: 'ownership-machine', machine: 'm_a', at: new Date(T0).toISOString(), runId: `r${s}` }));
    }
  };
  it('reports a pause once across restarts and reports a second pause on the same day', async () => {
    const w = world(); bind(w); renew(w, T0 - H);
    const binding = boundProjects(w.j.entries)[0]!.binding.bindingHlc!;
    const tap = (event: 'owner-pause' | 'owner-resume', id: string) => w.j.emit('m_a')('lc:' + id,
      buildOwnerPauseEvent(CK, event, binding, { who: 'Owner', at: new Date(w.now).toISOString(), quote: event, messageRef: 'telegram:1:2' }, id.repeat(16)));
    const next = async (extra: Partial<ChiefOfStaffLoopDeps> = {}) => {
      await loop(w, { noteCadenceHours: 1 }, { ownerResolvable: () => false, ...extra }).tick();
      w.now += H;
    };
    tap('owner-pause', 'a');
    await next({ ownerResolvable: () => true });
    expect(w.notes).toEqual([]);
    await next();
    await next({ machineId: 'm_b' });
    tap('owner-resume', 'b'); w.now += 1000; tap('owner-pause', 'c');
    await next();
    expect(w.notes.map(n => n.includes('Paused by you'))).toEqual([true, false, true]);
  });

  it('accepts an older note that held only the words, but not one from before this pause', async () => {
    const results: boolean[] = [];
    for (const noteAt of [T0 - 20 * 60_000, T0 - 50 * 60_000]) {
      const w = world(); bind(w, { goal: 'Glass Orchard' }); renew(w, T0 - H);
      const pausedAt = new Date(T0 - 30 * 60_000).toISOString();
      w.j.emit('m_a')('lc:pause', buildOwnerPauseEvent(CK, 'owner-pause', boundProjects(w.j.entries)[0]!.binding.bindingHlc!,
        { who: 'Owner', at: pausedAt, quote: 'Hold', messageRef: 'telegram:1:2' }, 'a'.repeat(16)));
      const words = 'Paused by you: Glass Orchard since ' + pausedAt.slice(0, 10) + '.';
      w.j.emit('m_a')('note:note:old', buildNoteSent({ machine: 'm_a', at: new Date(noteAt).toISOString(), kind: 'note', nonce: 'old',
        itemKeys: [createHash('sha256').update(words).digest('hex').slice(0, 16)] }));
      w.now += 26 * H;
      await loop(w, {}, { ownerResolvable: () => false }).tick();
      expect(w.notes).toHaveLength(1);
      results.push(w.notes[0]!.includes(words));
    }
    expect(results).toEqual([false, true]);
  });

  it('counts a quiet pause after a failed delivery but never credits the failed attempt', async () => {
    const w = world(); bind(w); renew(w, T0 - H);
    const binding = boundProjects(w.j.entries)[0]!.binding.bindingHlc!;
    w.j.emit('m_a')('lc:pause', buildOwnerPauseEvent(CK, 'owner-pause', binding,
      { who: 'Owner', at: new Date(w.now).toISOString(), quote: 'Hold', messageRef: 'telegram:1:2' }, 'a'.repeat(16)));
    for (const mode of ['failed', 'quiet', 'sent']) {
      await loop(w, { noteCadenceHours: 1 }, { ownerResolvable: () => false, sendNote: async words => {
        w.notes.push(words);
        if (mode === 'failed') throw new Error('offline');
        return mode === 'quiet' ? 'recorded' as const : undefined;
      } }).tick();
      w.now += H;
    }
    expect(w.notes.map(n => n.includes('Paused by you'))).toEqual([true, true, false]);
  });

  it('defers a pause hidden by the results limit to the next note', async () => {
    const w = world(); bind(w, { goal: 'Orchid' }); renew(w, T0 - H);
    const key = 'telegram:2';
    w.j.emit('m_a')('binding:' + key, buildBindingPut({ conversationKey: key, goal: 'Clover', checkCadenceHours: 24,
      doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'Ready' }], linked: { repos: ['o/r'], branches: ['b'] },
      confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString() } as never));
    for (const p of boundProjects(w.j.entries)) w.j.emit('m_a')('lc:' + p.conversationKey,
      buildOwnerPauseEvent(p.conversationKey, 'owner-pause', p.binding.bindingHlc!,
        { who: 'Owner', at: new Date(w.now).toISOString(), quote: 'Hold', messageRef: 'telegram:1:2' }, 'c'.repeat(16)));
    for (let n = 0; n < 3; n++) {
      await loop(w, { noteSectionCap: 1, noteCadenceHours: 1 }, { ownerResolvable: () => false }).tick();
      w.now += H;
    }
    expect(w.notes.map(n => n.match(/Paused by you: (\w+)/)?.[1]).sort()).toEqual(['Clover', 'Orchid', undefined]);
  });

  it('hands a park to the supervisor once across a change of machine and keeps the owner out', async () => {
    const w = world(); bind(w, { goal: 'Glass Orchard' }); renew(w, T0 - H); park(w);
    const letters: string[] = [];
    for (const machineId of ['m_a', 'm_b', 'm_b']) {
      await loop(w, {}, { machineId, journal: { emit: w.j.emit(machineId), loadUnion: () => w.j.entries.slice() },
        sendStallToChief: async words => { letters.push(words); return true; } }).tick();
      w.now += H;
    }
    const other = world(); bind(other); renew(other, T0 - H); park(other);
    await loop(other, { restartProjects: ['telegram:9'] }, { sendStallToChief: async words => { letters.push(words); return true; } }).tick();
    expect(letters).toEqual([expect.stringMatching(/Glass Orchard.*3 start attempts.*landed change.*kept order.*report.*reason/)]);
    expect([...w.notes, ...w.immediates]).toEqual([]);
  });

  it('retries an unavailable then refused park letter with the same key until accepted', async () => {
    const w = world(); bind(w); renew(w, T0 - H); park(w);
    const keys: string[] = [];
    let available = false;
    const l = loop(w, {}, { chiefSessionAvailable: () => available,
      sendStallToChief: async (_, key) => { keys.push(key); return keys.length === 2; } });
    await l.tick();
    expect(keys).toHaveLength(0);
    available = true;
    for (let i = 0; i < 3; i++) { w.now += H; await l.tick(); }
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(w.notes).toEqual([]);
  });

  it('drops a queued check-in after renewal but keeps one still due', async () => {
    const results: boolean[] = [];
    for (const renewed of [false, true]) {
      const w = world({ hour: 7, judge: { verdict: 'stalled', citedIds: ['run'], reason: 'No change' } });
      bind(w); const l = loop(w);
      await l.tick();
      if (renewed) renew(w, w.now + 1000);
      w.now += H; w.hour = 8; await l.tick();
      results.push(w.notes.some(n => n.includes('check in here and I')));
    }
    expect(results).toEqual([true, false]);
  });

  it('keeps the actual queued question unless a newer check disproves it', async () => {
    const results: boolean[] = [];
    for (const verdict of ['waiting-on-user', 'unknown', 'moving'] as const) {
      const w = world({ hour: 7, judge: { verdict: 'waiting-on-user', citedIds: ['run'], reason: 'Choose a glaze' } });
      bind(w); renew(w, T0 - H); const l = loop(w);
      await l.tick();
      if (verdict !== 'waiting-on-user') w.j.emit('m_a')('check:later', buildCheckEvent({
        conversationKey: CK, verdict, evidenceHash: 'b'.repeat(64), evidenceIds: [], progressSeen: false,
        netDiffHighWater: 0, machine: 'm_a', at: new Date(w.now + 1000).toISOString(),
      }));
      w.now += H; w.hour = 8; await l.tick();
      results.push(w.notes.some(n => n.includes('Choose a glaze')));
    }
    expect(results).toEqual([true, true, false]);
  });

  it('keeps only unresolved checks after a different machine checks a queued claim', async () => {
    for (const second of ['fail', 'unknown', 'pass'] as const) {
      const w = world({ hour: 7, judge: { verdict: 'claims-done', citedIds: ['run'], reason: 'Ready' } });
      bind(w, { goal: 'Orchard', doneDefinition: [
        { id: 'pr', kind: 'deterministic', text: 'Pick fruit' },
        { id: 'pack', kind: 'deterministic', text: 'Pack crates' },
      ] });
      renew(w, T0 - H);
      const l = loop(w);
      w.bundle = { doneItems: { pr: 'fail', pack: 'fail' } };
      await l.tick();
      w.now += 25 * H; w.bundle.netDiffLines = 1;
      await l.tick();
      expect(checks(w)).toEqual(['claims-done', 'claims-done']);
      w.j.emit('m_b')('check:remote', buildCheckEvent({
        conversationKey: CK, verdict: 'claims-done', evidenceHash: 'c'.repeat(64), evidenceIds: [],
        progressSeen: true, netDiffHighWater: 1, machine: 'm_b', at: new Date(w.now + 1000).toISOString(),
        doneItems: { pr: 'pass', pack: second },
      }));
      w.now += H; w.hour = 8; await l.tick();
      expect(checks(w)).toHaveLength(3);
      expect(w.notes.join(' ')).not.toContain('Pick fruit');
      expect(w.notes.some(n => n.includes('these checks still fail: Pack crates.'))).toBe(second !== 'pass');
    }
  });

  it('carries a capped question past a derived one and sends it only once', async () => {
    const w = world();
    let configured = false;
    const l = loop(w, { noteSectionCap: 1, noteCadenceHours: 1 }, { ownerResolvable: () => configured });
    l.noteFromMomentum('telegram:2', 'Choose a planter');
    await l.tick();
    expect(w.notes[0]).toContain('+1 more');
    configured = true;
    w.now += H; await l.tick();
    w.now += H; await l.tick();
    expect(w.notes.map(n => n.includes('Choose a planter'))).toEqual([false, true]);
  });

  it('keeps a later question while a refused note record holds the cadence in memory', async () => {
    const w = world();
    const l = loop(w, {}, { journal: { loadUnion: () => w.j.entries.slice(),
      emit: (key, build) => key.startsWith('note:') ? { outcome: 'dropped' } : w.j.emit('m_a')(key, build) } });
    l.noteFromMomentum('telegram:2', 'Choose a bowl');
    await l.tick();
    l.noteFromMomentum('telegram:2', 'Choose a vase');
    w.now += H; await l.tick();
    expect(w.notes).toHaveLength(1);
    w.now += 24 * H; await l.tick();
    expect(w.notes).toEqual([expect.stringContaining('Choose a bowl'), expect.stringContaining('Choose a vase')]);
    expect(w.notes[1]).not.toContain('Choose a bowl');
  });

  it('a park asks the owner nothing, in the note or on the list, whether or not the agent may restart the project; a real question stays', async () => {
    for (const restartProjects of [['telegram:1'], [CK], null]) {
      for (const verdict of ['stalled', 'waiting-on-user'] as const) {
        const w = world({ hour: 8 }); bind(w); renew(w, T0 - H); park(w);
        w.judge = { verdict, citedIds: ['run'], reason: 'quiet' };
        const l = loop(w, { restartProjects }); await l.tick();
        expect(w.claims).toEqual([]); expect(w.notes.join('\n')).not.toMatch(/park/i);
        const [row] = l.projectsSummary();
        expect(row!.parked).toBe(true); // Project Momentum brakes on this one
        const needs = (project: object) => chiefOfStaffNeedRows({ ok: true, data: { lease: { live: true }, projects: [project] } }, T0).map((r: { key: string }) => r.key);
        const asked = verdict === 'waiting-on-user' ? ['need:cos:waiting:' + CK] : [];
        expect(needs(row!)).toEqual(asked);
        expect(needs({ ...row, breakerTripped: true })).toEqual(asked);
        expect(w.notes.join('\n').includes('waiting on you')).toBe(asked.length === 1);
      }
    }
  });
  it('the project or the Chief ends a park with a reason; an owner pause and a project that is not parked refuse', async () => {
    for (const by of ['project-session', 'chief-of-staff-session'] as const) {
      const w = world(); bind(w); const l = loop(w);
      const unpark = (m: object) => (l as unknown as { agentUnpark?: (m: object) => Promise<unknown> }).agentUnpark?.(m);
      const end = (reason: unknown) => unpark({ conversationKey: CK, by, reason });
      expect(await end('New plan.')).toMatchObject({ status: 409, error: 'not-parked' });
      park(w);
      for (const reason of [undefined, '  ', 'x'.repeat(301)]) expect(await end(reason)).toMatchObject({ status: 400 });
      expect(await unpark({ conversationKey: 'telegram:5', by, reason: 'New plan.' })).toMatchObject({ status: 404 });
      const binding = boundProjects(w.j.entries)[0]!.binding.bindingHlc!;
      const owner = (event: 'owner-pause' | 'owner-resume', id: string) => w.j.emit('m_a')(`lc:${id}`, buildOwnerPauseEvent(CK, event, binding, { who: 'Owner', at: new Date(w.now).toISOString(), quote: event, messageRef: 'telegram:1:2' }, id.repeat(16)));
      owner('owner-pause', '1');
      const before = w.j.entries.length;
      expect(await end('New plan.')).toMatchObject({ status: 409, error: 'paused' });
      expect(w.j.entries).toHaveLength(before); expect(l.projectsSummary()[0]!.pausedBy).not.toBeNull();
      owner('owner-resume', '2');
      expect(await end(' New \n plan. ')).toEqual({ ok: true });
      expect(w.j.entries.at(-1)!.data).toMatchObject({ event: 'agent-unpark', by, reason: 'New plan.' });
      expect(l.projectsSummary()[0]).toMatchObject({ parked: false, restartsWithoutProgress: 0 });
    }
  });
  it('the note cadence is read from `note` records: a note another instance sent this cadence suppresses a second one', async () => {
    const w = world({ hour: 8 }); bind(w); renew(w, T0 - H);
    w.judge = { verdict: 'waiting-on-user', citedIds: ['run'], reason: 'needs a decision' };
    await loop(w).tick();
    expect(w.notes).toHaveLength(1);
    // One key: written before the send, updated after it.
    const rows = w.j.entries.filter((e) => e.data.recordType === 'note' && e.data.kind === 'note');
    expect(new Set(rows.map((e) => e.data.recordKey)).size).toBe(1); expect(rows.map((e) => e.data.delivered)).toEqual([false, true]);
    w.now += H; w.hour = 9;
    await loop(w).tick(); // a different instance, same cadence window
    expect(w.notes).toHaveLength(1);
    w.now += 24 * H;
    await loop(w).tick();
    expect(w.notes).toHaveLength(2);
  });
  const DAY = 24 * H;
  const ASK = 'is waiting on you';
  const asking = () => { const w = world({ hour: 8 }); bind(w); renew(w, T0 - H); w.judge = { verdict: 'waiting-on-user', citedIds: ['run'], reason: 'needs a decision' }; return w; };
  const day = async (w: World, over: Partial<ChiefOfStaffLoopDeps> = {}) => { await loop(w, {}, over).tick(); w.now += DAY; renew(w, w.now - H); };
  it('consumes a quiet note once without confirming the lines to the owner', async () => {
    const w = asking();
    let calls = 0;
    const quiet = { sendNote: async () => { calls++; return 'recorded' as const; } };
    await loop(w, {}, quiet).tick();
    for (let i = 0; i < 2; i++) { w.now += 15 * 60_000; await loop(w, {}, quiet).tick(); }
    expect(calls).toBe(1);
    const notes = w.j.entries.filter((row) => row.data.recordType === 'note');
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((row) => row.data.delivered === false)).toBe(true);
  });

  it('retires a quiet ask without buttons after two days without claiming delivery', async () => {
    const w = asking();
    const asks: string[] = [];
    const quiet = { ownerResolvable: () => false, sendNote: async (words: string) => {
      if (words.includes(ASK)) asks.push(words);
      return 'recorded' as const;
    } };
    for (const count of [1, 2, 2]) {
      await day(w, quiet);
      expect(asks).toHaveLength(count);
    }
    const records = w.j.entries.filter((e) => e.data.recordType === 'note' && e.data.textHash);
    expect(records.length).toBeGreaterThan(0);
    expect(records.every((e) => e.data.delivered === false)).toBe(true);
  });

  it('keeps the immediate allowance across restarts without claiming quiet lines were heard', async () => {
    const w = asking();
    let calls = 0;
    const quiet = { sendImmediate: async () => { calls++; return 'recorded' as const; } };
    const run = () => loop(w, { immediateMessagesPerDay: 1 }, quiet).immediate('A test notice');
    expect(await run()).toBe(false);
    await run(); await run();
    expect(calls).toBe(1);
    expect(w.j.entries.some((row) => row.data.kind === 'immediate' && row.data.delivered === false)).toBe(true);
  });

  it('2026-12-23: a send that reports failure is not submitted again that day, also not by a fresh instance', async () => {
    const w = asking(); let submitted = 0;
    const held = { sendNote: async () => { submitted++; throw new Error('note-with-buttons-failed'); } };
    const first = loop(w, {}, held); await first.tick();
    for (let i = 0; i < 4; i++) { w.now += 15 * 60_000; await first.tick(); await loop(w, {}, held).tick(); }
    expect(submitted).toBe(1);
    w.now = T0 + DAY; renew(w, w.now - H); await loop(w, {}, held).tick();
    expect(submitted).toBe(2);
  });
  it('an ask leaves the note after two delivered reports; an unconfirmed one does not count; other lines stay', async () => {
    const w = asking();
    const other = { ownerResolvable: () => false } as Partial<ChiefOfStaffLoopDeps>;
    await day(w, { ...other, sendNote: async () => { throw new Error('held'); } });
    await day(w, other); await day(w, other); await day(w, other);
    expect(w.notes.map((n) => n.includes(ASK))).toEqual([true, true, false]);
    expect(w.notes.every((n) => n.includes('No owner id is configured'))).toBe(true);
  });
  it('a dropped ask comes back when the owner acts on the project, or when it stops waiting and waits again', async () => {
    const w = asking(); const asked = () => w.notes.filter((n) => n.includes(ASK)).length;
    await day(w); await day(w); await day(w); await day(w);
    expect(asked()).toBe(2);
    bind(w, { confirmedAt: new Date(w.now - H).toISOString() });
    await day(w); await day(w); await day(w);
    expect(asked()).toBe(4);
    for (const [verdict, ago] of [['moving', 2], ['waiting-on-user', 1]] as const) {
      const at = new Date(w.now - ago * H).toISOString();
      w.j.emit('m_a')(`check:${CK}:${at}`, buildCheckEvent({ conversationKey: CK, verdict, evidenceHash: 'a'.repeat(64), evidenceIds: [], progressSeen: false, netDiffHighWater: 0, machine: 'm_a', at }));
    }
    await day(w);
    expect(asked()).toBe(5);
  });
  // A held note: the send reports failure; `arrives` says whether it reaches the history an hour later. Every day is a fresh instance.
  const lateWorld = () => {
    const w = asking(); const history: Array<{ messageId: number; at: string; text: string }> = []; let id = 100;
    const heldDay = async (arrives: boolean) => {
      let sent = '';
      await day(w, { ownerResolvable: () => false, sentHistory: () => history, sendNote: async (t) => { sent = t; throw new Error('held'); } });
      if (arrives) history.push({ messageId: ++id, at: new Date(w.now - DAY + H).toISOString(), text: sent });
      return sent;
    };
    return { w, history, heldDay };
  };
  const receipts = (w: World) => [...new Map(w.j.entries.filter((e) => e.data.recordType === 'note').map((e) => [e.data.at, e.data.receipt])).values()].filter((r) => r !== undefined);
  it('two late deliveries on separate days count: the third note drops the question and keeps the other lines', async () => {
    const { w, heldDay } = lateWorld();
    expect(await heldDay(true)).toContain(ASK); expect(await heldDay(true)).toContain(ASK);
    const third = await heldDay(true);
    expect(third).not.toContain(ASK); expect(third).toContain('No owner id is configured');
    expect(receipts(w)).toEqual([101, 102]);
  });
  it.each([['late then suppressed', true, false], ['suppressed then late', false, true]])('one message id proves one of two identical notes, also across restarts: %s', async (_n, one, two) => {
    const { w, heldDay } = lateWorld();
    await heldDay(false); // the first day's reason line differs; from the second day on the text is identical
    const a = await heldDay(one); const b = await heldDay(two);
    expect(b).toBe(a);
    for (let i = 0; i < 3; i++) expect(await heldDay(false)).toContain(ASK);
    expect(receipts(w)).toEqual([101]);
  });
  it('a message from before the attempt, or with another text, proves nothing', async () => {
    const { w, history, heldDay } = lateWorld();
    const text = await heldDay(false);
    history.push({ messageId: 50, at: new Date(T0 - H).toISOString(), text }, { messageId: 51, at: new Date(T0 + H).toISOString(), text: `${text} ` });
    await heldDay(false);
    expect(receipts(w)).toEqual([]);
  });
  it('a note record from before the delivered field counts as delivered; a malformed one is refused', () => {
    const w = world(); const rec = { machine: 'm_a', at: new Date(T0).toISOString(), kind: 'note' as const, itemKeys: ['k'] };
    w.j.emit('m_a')('note:note:a', buildNoteSent({ ...rec, nonce: 'a' }));
    w.j.emit('m_a')('note:note:b', buildNoteSent({ ...rec, nonce: 'b', delivered: false }));
    expect(deliveredNoteCount(w.j.entries, 'k', '')).toBe(1);
    expect(w.j.emit('m_a')('note:note:c', buildNoteSent({ ...rec, nonce: 'c', delivered: 'yes' as never })).outcome).toBe('dropped:schema');
  });
  it('the immediate cap counts `note` records, so it holds across loop instances', async () => {
    const w = world(); bind(w); renew(w, T0 - H);
    const cap = CHIEF_OF_STAFF_LOOP_DEFAULTS.immediateMessagesPerDay;
    for (let i = 0; i < cap; i++) expect(await loop(w).immediate(`urgent ${i}`)).toBe(true);
    expect(await loop(w).immediate('one too many')).toBe(false);
    expect(w.immediates).toHaveLength(cap);
    expect(w.j.entries.filter((e) => e.data.recordType === 'note' && e.data.kind === 'immediate')).toHaveLength(cap);
  });
  it('a run of unknown checks sends the owner nothing, also through a fresh instance at the note hour', async () => {
    const w = world({ hour: 7 }); bind(w); renew(w, T0 - H); // before the note hour: checks accumulate, no note yet
    w.judge = null;
    const l = loop(w);
    for (let i = 0; i < CHIEF_OF_STAFF_LOOP_DEFAULTS.unknownStreakForNote; i++) { l.markDirty(CK); await l.tick(); w.now += 61 * 60_000; }
    w.hour = 8; await loop(w).tick();
    expect(w.notes).toEqual([]);
  });
});

describe('ChiefOfStaffLoop — confirm-done hardening (PR 5)', () => {
  const closedEvents = (w: World) => w.j.entries.filter((e) => e.data.recordType === 'binding-lifecycle' && e.data.event === 'closed');
  it('a tap while the lease is paused is ignored and closes nothing', async () => {
    const w = world(); bind(w, { doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'ok', kind: 'judgment', text: 'owner happy' }] });
    w.bundle = { doneItems: { pr: 'pass' } };
    expect(await loop(w).ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).toBe('ignored');
    expect(closedEvents(w)).toHaveLength(0);
  });
  it('a tap when a deterministic item still fails at tap time is ignored and the note says which check', async () => {
    const w = world({ hour: 8 }); bind(w, { doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'ok', kind: 'judgment', text: 'owner happy' }] }); renew(w, T0 - H);
    w.bundle = { doneItems: { pr: 'fail' } };
    const l = loop(w);
    expect(await l.ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).toBe('ignored');
    expect(closedEvents(w)).toHaveLength(0);
    w.judge = { verdict: 'moving', citedIds: ['run'], reason: 'r' }; await l.tick();
    expect(w.notes.join('\n')).toContain('not closed — these checks still fail: PR merged');
  });
  it('a tap with the lease live and every deterministic item passing records a done-verified check (owner-confirmed) and then closes + mirrors', async () => {
    const w = world(); bind(w, { doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'ok', kind: 'judgment', text: 'owner happy' }] }); renew(w, T0 - H);
    w.bundle = { doneItems: { pr: 'pass' } };
    expect(await loop(w).ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).toBe('ok');
    const checks = w.j.entries.filter((e) => e.data.recordType === 'check-event');
    expect(checks.at(-1)?.data).toMatchObject({ verdict: 'done-verified', note: 'owner-confirmed' });
    expect(closedEvents(w)).toHaveLength(1);
    expect(w.mirrored).toEqual([['init-1', 'completed']]);
  });
});

describe('ChiefOfStaffLoop — note dedupe keeps every class (PR 5 review #1)', () => {
  it('a project waiting on the owner (derived) and another refuted twice (transient) both reach the note', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H);
    // A: its newest check waits on the owner.
    const bindAs = (key: string, goal: string) => w.j.emit('m_a')(`binding:${key}`, buildBindingPut({ conversationKey: key, goal, checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString() } as never));
    bindAs('telegram:1', 'Project A');
    const waits = () => w.j.emit('m_a')(`check:telegram:1:${w.now}`, buildCheckEvent({ conversationKey: 'telegram:1', verdict: 'waiting-on-user', evidenceHash: 'a'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(w.now).toISOString() }));
    waits();
    // B: claims done with a failing deterministic item, twice (second refutation ⇒ transient needs-you line).
    bindAs('telegram:2', 'Project B');
    w.judge = { verdict: 'claims-done', citedIds: ['run'], reason: 'says done' };
    const l = loop(w);
    await l.tick();
    w.now += H; w.bundle = { netDiffLines: 7 }; l.markDirty('telegram:2'); await l.tick(); // second refutation ⇒ a transient needs-you line, held for the next note
    w.now += 24 * H; await l.tick(); // the next note: derived (A waits) AND transient (B refuted twice) both present
    expect(l.status().lastError).toBeNull();
    const note = w.notes.join('\n');
    expect(note).toContain('Project A is waiting on you');
    expect(note).toContain('Project B says it is done but these checks still fail');
  });
});

describe('ChiefOfStaffLoop.bindProject (the owner tap that binds a project)', () => {
  it('writes a confirmed binding and the tree link under the CoS root, marks the project due, and refuses an invalid binding without writing', () => {
    const w = world(); const l = loop(w);
    (l as unknown as { d: { rootConversationKey?: () => string | null } }).d.rootConversationKey = () => 'telegram:9';
    const r = l.bindProject({ conversationKey: 'telegram:1', goal: 'Ship it', doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'] } });
    expect(r).toEqual({ ok: true, conversationKey: 'telegram:1' });
    const b = w.j.entries.find((e) => e.data.recordType === 'binding' && e.data.conversationKey === 'telegram:1')!;
    expect(b.data).toMatchObject({ confirmedBy: 'owner', goal: 'Ship it', checkCadenceHours: CHIEF_OF_STAFF_LOOP_DEFAULTS.defaultCadenceHours });
    expect(w.j.entries.find((e) => e.data.recordType === 'tree' && e.data.conversationKey === 'telegram:1')?.data).toMatchObject({ parentConversationKey: 'telegram:9', role: 'project' });
    expect(boundProjects(w.j.entries).map((p) => p.conversationKey)).toContain('telegram:1');
    const bad = l.bindProject({ conversationKey: 'telegram:2', goal: 'x', doneDefinition: [] });
    expect(bad).toEqual({ ok: false, reason: 'invalid-binding' });
    expect(w.j.entries.some((e) => e.data.conversationKey === 'telegram:2')).toBe(false);
  });
  it('a sub-topic binds under its parent', () => {
    const w = world(); const l = loop(w);
    (l as unknown as { d: { rootConversationKey?: () => string | null } }).d.rootConversationKey = () => 'telegram:9';
    l.bindProject({ conversationKey: 'telegram:3', goal: 'Sub', doneDefinition: [{ id: 'd', kind: 'judgment', text: 'ok' }], parentConversationKey: 'telegram:1' });
    expect(w.j.entries.find((e) => e.data.recordType === 'tree' && e.data.conversationKey === 'telegram:3')?.data).toMatchObject({ parentConversationKey: 'telegram:1', role: 'sub-topic' });
  });
});

describe('ChiefOfStaffLoop — the note a person can read (operator report 2026-11-12)', () => {
  const GOALS = [
    "Emily Ghosh's affiliate intelligence project: confirm the weekly affiliate report reaches Emily and she can act on it",
    'Get Monroe AI ready for public launch: DNS, chat rate limits, and the signup page all live',
    'Keep AI spend under control and accounted for: model costs tracked per client every week',
    "Keep Paul's requests and AI policy decisions moving: each request answered within two days",
  ];
  const JUDGMENT = ['Emily says the report is useful', 'The launch checklist reads complete to you', 'The spend report matches the invoices', 'Paul is happy with the pace'];
  function fourFinished(w: World) {
    GOALS.forEach((goal, i) => w.j.emit('m_a')(`binding:telegram:${i + 1}`, buildBindingPut({ conversationKey: `telegram:${i + 1}`, goal, checkCadenceHours: 24, doneDefinition: [
      ...Array.from({ length: i + 2 }, (_, k) => ({ id: `d${k}`, kind: 'deterministic' as const, text: `check ${k}` })),
      { id: 'j', kind: 'judgment', text: JUDGMENT[i] },
    ], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString() } as never)));
    w.bundle = { doneItems: Object.fromEntries(Array.from({ length: 6 }, (_, k) => [`d${k}`, 'pass' as const])) };
  }
  const names = ["Emily Ghosh's affiliate intelligence project", 'Get Monroe AI ready for public launch', 'Keep AI spend under control and accounted for', "Keep Paul's requests and AI policy decisions moving"];
  const nextDay = (w: World) => { w.now += 24 * H; renew(w, w.now - H); };
  it('four finished projects: one message a day with one project, the most certain first; each is asked twice and then no more', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H); fourFinished(w);
    const l = loop(w, {}, { projectUrl: (k) => `https://cos.example/p?c=${encodeURIComponent(k)}` });
    for (let d = 0; d < 10; d++) { await l.tick(); w.now += H; w.hour = 9; await l.tick(); w.hour = 8; w.now -= H; nextDay(w); }
    const order = w.notes.map((n) => names.findIndex((x) => n.includes(x)));
    expect(order).toEqual([3, 2, 1, 0, 3, 2, 1, 0]); // five passing checks before two, and nobody a second time before all were asked once
    for (const n of w.notes) expect(names.filter((x) => n.includes(x))).toHaveLength(1);
    expect(w.notes[0]).toBe(`Is ${names[3]} finished?\n\nThe last open point:\n“${JUDGMENT[3]}”\nAll 5 automatic checks pass.\n\nDone closes the project. You can reopen it at any time.\n\nDetails: https://cos.example/p?c=telegram%3A4`);
    // No cards here, so there is nowhere to record a "Not yet": the button is not offered.
    expect(w.noteActions[0]).toEqual([{ label: 'Done', id: expect.stringMatching(/^cos:confirm-done:telegram:4~[0-9a-f]{8}$/) }]);
  });
  it('at most one question in 24 hours, also when notes go out more often', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H); fourFinished(w);
    for (let h = 0; h < 20; h += 2) { await loop(w, { noteCadenceHours: 1 }).tick(); w.now += 2 * H; }
    expect(w.notes).toHaveLength(1);
  });
  it('everything else that needs the owner stays in its own note, and a failed question does not hold it back', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H); fourFinished(w);
    const sent: string[] = [];
    await loop(w, {}, { ownerResolvable: () => false, sendNote: async (t) => { sent.push(t); if (t.startsWith('Is ')) throw new Error('held'); } }).tick();
    expect(sent).toHaveLength(2); expect(sent[0]).toMatch(/^Is .+ finished\?/);
    expect(sent[1]).toContain('No owner id is configured'); expect(sent[1]).not.toMatch(/finished|automatic check/);
  });
  it('after a machine change the note waits one tick, so that its cards can arrive and the question is not lost for the day', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H); fourFinished(w);
    w.j.emit('m_b')('last-tick:m_b', buildLastTick('m_b', new Date(T0 - 15 * 60_000).toISOString()));
    let here = false;
    const l = loop(w, {}, { waitCards: { sync: () => { here = true; return {} as never; }, telegramQuestion: () => (here ? { ref: '01234567' } : null) } });
    await l.tick(); expect(w.notes).toEqual([]);
    w.now += 15 * 60_000; await l.tick();
    expect(w.notes).toHaveLength(1); expect(w.noteActions[0].map((a) => a.label)).toEqual(['Done', 'Not yet']);
  });
  it('a conversation with a long key gets a button that fits and works', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H);
    const key = `slack:T${'A'.repeat(20)}:C${'B'.repeat(20)}:1700000000.123456`;
    w.j.emit('m_a')(`binding:${key}`, buildBindingPut({ conversationKey: key, goal: 'Garden plan', checkCadenceHours: 24, doneDefinition: [{ id: 'd0', kind: 'deterministic', text: 'check 0' }, { id: 'j', kind: 'judgment', text: 'The owner likes the beds' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - H).toISOString() } as never));
    w.bundle = { doneItems: { d0: 'pass' } };
    const l = loop(w); await l.tick();
    const button = w.noteActions[0][0]; expect(Buffer.byteLength(button.id)).toBeLessThanOrEqual(64);
    expect(await l.telegramTap(button.id, {})).toMatchObject({ line: 'You said yes: Garden plan is closed.' });
    expect(boundProjects(w.j.entries)).toHaveLength(0);
  });
  it('no public link: no link at all, never a localhost one', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H); fourFinished(w);
    await loop(w, {}, { statusUrl: () => 'http://localhost:4042/chief-of-staff', projectUrl: () => null }).tick();
    expect(w.notes[0]).not.toMatch(/https?:\/\/|Details:/);
  });
  it('a real project title (initiative / conversation name) wins over the goal', async () => {
    const w = world({ hour: 8 }); renew(w, T0 - H); fourFinished(w);
    await loop(w, {}, { projectTitle: (p) => (p.conversationKey === 'telegram:4' ? 'Policy desk' : null) }).tick();
    expect(w.notes[0].split('\n')[0]).toBe('Is Policy desk finished?');
  });
});

describe('project roster daily record hook (project-roster-shadow-inventory spec)', () => {
  const daily = (due = true) => { const calls = { due: 0, record: 0 }; return { calls, dep: { due: () => { calls.due++; return due; }, record: () => { calls.record++; } } }; };

  it('runs at the end of a tick on the holder while the operator lease is live, after the last-tick write is durable', async () => {
    const w = world(); bind(w); renew(w, T0 - 60_000);
    const waited: number[] = [];
    const d = daily();
    let waitedBeforeRecord: number | undefined; let seqAtRecord = -1;
    const l = loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), awaitDurable: async (seq) => { waited.push(seq); } }, rosterDaily: { due: d.dep.due, record: () => { d.calls.record++; waitedBeforeRecord = waited[waited.length - 1]; seqAtRecord = w.j.seq; } } });
    await l.tick();
    expect(d.calls.record).toBe(1);
    // The wait right before the record is for the newest write, the tick's last-tick record.
    expect(waitedBeforeRecord).toBe(seqAtRecord);
    expect(w.j.entries[w.j.entries.length - 1].data.recordType).toBe('last-tick');
  });

  it('does not run while off or not the holder, even with a live operator lease', async () => {
    for (const over of [{ enabled: false }, { holds: false }]) {
      const w = world(over); bind(w); renew(w, T0 - 60_000);
      const d = daily();
      await loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), awaitDurable: async () => {} }, rosterDaily: d.dep }).tick();
      expect(d.calls.record).toBe(0);
    }
  });

  it('does not run while paused (the operator lease is not live)', async () => {
    const w = world(); bind(w); // no renewal
    const d = daily();
    await loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), awaitDurable: async () => {} }, rosterDaily: d.dep }).tick();
    expect(d.calls.record).toBe(0);
  });

  it('a handoff during the durability wait means no write', async () => {
    const w = world(); bind(w); renew(w, T0 - 60_000);
    const d = daily();
    await loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), awaitDurable: async () => { w.holds = false; } }, rosterDaily: d.dep }).tick();
    expect(d.calls.record).toBe(0);
  });

  it('when nothing is due there is no extra durability wait; a due run adds exactly one', async () => {
    const waitsFor = async (due: boolean) => {
      const w = world(); bind(w); renew(w, T0 - 60_000);
      let waits = 0; const d = daily(due);
      await loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), awaitDurable: async () => { waits++; } }, rosterDaily: d.dep }).tick();
      return { waits, records: d.calls.record };
    };
    const off = await waitsFor(false); const on = await waitsFor(true);
    expect(off.records).toBe(0); expect(on.records).toBe(1);
    expect(on.waits - off.waits).toBe(1);
  });

  it('without a durability wait available, nothing is written', async () => {
    const w = world(); bind(w); renew(w, T0 - 60_000);
    const d = daily();
    await loop(w, {}, { rosterDaily: d.dep }).tick(); // the harness journal has no awaitDurable
    expect(d.calls.record).toBe(0);
  });

  it('a failing daily run never fails the tick', async () => {
    const w = world(); bind(w); renew(w, T0 - 60_000);
    const logs: string[] = [];
    const l = loop(w, {}, { journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), awaitDurable: async () => {} }, rosterDaily: { due: () => true, record: () => { throw new Error('disk full'); } }, log: (m) => logs.push(m) });
    await l.tick();
    expect(l.status().lastError).toBeNull();
    expect(logs.some((m) => m.includes('roster daily run failed'))).toBe(true);
  });
});

describe('the one dated maturation record', () => {
  const records = (w: World) => w.j.entries.filter((e) => e.data.recordType === 'graduation');
  const complete = (w: World, read: () => UnionEntry[] | null = () => w.j.entries.slice()) => ({ journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), loadUnionComplete: read } });
  it('is written once from day 14, shown in the status, and tells nobody', async () => {
    const w = world({ hour: 3 }); bind(w);
    const l = loop(w, {}, complete(w));
    await l.tick(); expect(records(w)).toHaveLength(0);
    w.now += 15 * 24 * H; const told = w.immediates.length + w.notes.length;
    await l.tick(); w.now += 7 * H; await l.tick();
    expect(records(w)).toHaveLength(1);
    expect(records(w)[0].data).toMatchObject({ decision: 'incomplete', date: '2026-11-25' });
    expect(l.status().graduation).toMatchObject({ decision: 'incomplete' });
    expect(w.immediates.length + w.notes.length).toBe(told);
    const second = loop(w, {}, complete(w)); w.now += 24 * H; await second.tick();
    expect(records(w)).toHaveLength(1); expect(second.status().graduation).toMatchObject({ date: '2026-11-25' });
  });
  it('is not written from a read that was not complete; a later round tries again', async () => {
    const w = world({ hour: 3 }); bind(w); w.now += 15 * 24 * H;
    let whole = false; const l = loop(w, {}, complete(w, () => (whole ? w.j.entries.slice() : null)));
    await l.tick(); expect(records(w)).toHaveLength(0);
    whole = true; w.now += 7 * H; await l.tick(); expect(records(w)).toHaveLength(1);
  });
});
