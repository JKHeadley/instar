/**
 * agent-work-cards-default §2/§3 — the runtime: notes land in the conversation first (emit reserved, nothing written
 * on a refused emit), the holder's paced pointer drain reconciled by event id (and coalescing above the daily ceiling),
 * the pickup hold (no card session while the recording conversation is live; one lift per tick; the lift is the cause),
 * the one automatic re-pickup before the quiet row (and the park that makes the row), and the holder pass being
 * synchronous so a boot tick never swallows the first poke.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, onTestFinished } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StateManager } from '../../src/core/StateManager.js';
import { WorkBoardRuntime, RecordingSessionElsewhere, isRecordingSessionLive, type WorkBoardRuntimeSeams } from '../../src/core/WorkBoardRuntime.js';
import { workCardRecordStoreSchema, requestCardId, requestTextHashOf, NOTE_EVENT_PREFIX, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { boardJson, cardJson, needLine } from '../../src/core/workBoardViews.js';
import { plainParkReason } from '../../src/core/WorkBoardService.js';
import type { WorkPrincipal } from '../../src/core/WorkBoardService.js';

const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true };
const AGENT: WorkPrincipal = { kind: 'agent' };
const SERVER: WorkPrincipal = { kind: 'agent', server: true };
const TEXT = 'Please fix the venue list before Friday.';

function machine(opts: { timezone?: string; machineId?: string; live?: (ck: string) => boolean | null | 'asking'; letter?: () => 'told' | 'waiting' | 'lost'; rateLimit?: () => boolean; settings?: Record<string, unknown>; holder?: string } = {}) {
  const machineId = opts.machineId ?? 'm1';
  const journal: UnionEntry[] = [];
  const world = { clock: Date.parse('2026-11-20T20:00:00Z'), logical: 0 };
  const events = new Map<string, Array<{ eventId: string; text: string; at: string; writer: string }>>();
  const briefs: Array<{ ck: string; text: string }> = [];
  const lines: string[] = [];
  const logs: string[] = [];
  const letters: Array<{ to: string; subject: string; text: string }> = [];
  let holder = opts.holder ?? 'm1';
  const seams: WorkBoardRuntimeSeams = {
    machineId, enabled: () => true, rawSettings: () => opts.settings ?? {}, saveSettings: () => true,
    emit: (_k, build) => {
      const hlc: HlcTimestamp = { physical: world.clock, logical: world.logical++, node: machineId };
      const data = build(hlc, machineId); if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: machineId }); return { outcome: 'emitted', seq: journal.length, hlc };
    },
    awaitDurable: async () => {}, loadUnion: () => journal, journalBytes: () => 0,
    conversation: {
      create: () => {}, exists: () => true, appendSystemLine: (_ck, _id, line) => { lines.push(line); }, remove: () => {}, serves: () => true, aliasFor: () => 7, hasLiveSession: () => false,
      dispatchSystem: async (i) => { briefs.push({ ck: i.conversationKey, text: i.text }); return { outcome: 'spawned' }; },
      injectLive: () => false, attachment: () => null, lastPersonMessageAt: () => null,
      appendNoteEvent: (ck, eventId, text, writer) => {
        if (opts.rateLimit?.()) return 'rate-limited';
        const list = events.get(ck) ?? []; if (list.some((e) => e.eventId === eventId)) return 'duplicate';
        list.push({ eventId, text, at: new Date(world.clock).toISOString(), writer }); events.set(ck, list); return 'appended';
      },
      noteEvent: (ck, eventId) => { const e = events.get(ck)?.find((x) => x.eventId === eventId); return e ? { text: e.text, at: e.at } : null; },
      noteEventIds: (ck) => (events.get(ck) ?? []).map((e) => ({ eventId: e.eventId, at: e.at })),
      recordingSessionLive: (ck) => (opts.live ? opts.live(ck) : false) ?? (ck ? null : null),
      letterToRecordingSession: async (ck, subject, text) => { letters.push({ to: ck, subject, text }); return `letter-${letters.length}`; },
      letterState: async () => opts.letter?.() ?? 'told',
    },
    relayReady: () => true, capacityProbe: () => ({ ok: true }), ownerPersonKey: () => 'justin', displayName: () => 'Justin', timezone: () => 'UTC',
    detectCredential: (t) => (/sk-ant-[A-Za-z0-9]{10,}/.test(t) ? 'anthropic-api-key' : null), ledgerNote: () => {}, degradation: () => {},
    leaseHolder: () => holder, now: () => world.clock, log: (e, d) => logs.push(`${e} ${JSON.stringify(d)}`),
  };
  if (opts.timezone) seams.timezone = () => opts.timezone;
  const rt = new WorkBoardRuntime(seams); rt.start();
  const ownerCard = (id = 'CMT-001', conversationKey = 'telegram:42') => {
    const r = rt.svc.createCard(SERVER, { title: 'Fix the venue list', need: TEXT, doneWhen: [{ id: 'd1', text: 'Tidy', certify: 'agent-may-certify' }], outward: false, source: { conversationKey, messageId: '1001' }, requester: { personKey: 'justin', isOwner: true }, requestTextHash: requestTextHashOf(TEXT), recordedAsHash: requestTextHashOf(TEXT), pickupHold: { kind: 'recording-session', conversationKey }, refs: [{ kind: 'commitment', id: `m1:${id}` }] }, { cardId: requestCardId('m1', id) });
    if (!r.ok) throw new Error(r.error); return r.cardId;
  };
  return { rt, seams, lines, journal, events, briefs, logs, letters, world, ownerCard, advance: (ms: number) => { world.clock += ms; }, setHolder: (h: string) => { holder = h; } };
}

describe('progress notes', () => {
  it('a note lands in the card\'s conversation at once with the prefix and the writer\'s binding; the holder\'s pointer follows on the tick; the card read shows it as the last note', async () => {
    const m = machine();
    const id = m.ownerCard();
    const ck = m.rt.svc.view(id)!.card.conversationKey;
    const w = m.rt.writeNote(AGENT, id, 'Started on the list', 'bearer:agent');
    expect(w.ok).toBe(true); if (!w.ok) return;
    expect(m.events.get(ck)![0]).toMatchObject({ eventId: w.eventId, text: `${NOTE_EVENT_PREFIX}Started on the list`, writer: 'bearer:agent' });
    expect(m.rt.svc.notedEventIds(id).size).toBe(0);
    expect(m.rt.pendingNoteCount()).toBe(1);
    expect(m.rt.lastNote(id)).toMatchObject({ text: 'Started on the list', eventId: w.eventId });
    await m.rt.controller.tick();
    expect(m.rt.svc.notedEventIds(id).has(w.eventId)).toBe(true);
    expect(m.rt.pendingNoteCount()).toBe(0);
    expect(m.rt.svc.view(id)!.card.notes).toHaveLength(1);
    // a pointer counts as agent activity; a note is never evidence
    expect(m.rt.svc.view(id)!.card.newestAgentRecordId).toBe(m.rt.svc.view(id)!.card.notes[0].id);
    expect(m.rt.svc.view(id)!.card.evidence).toHaveLength(0);
  });
  it('a rate-limited emit writes nothing anywhere and is returned to retry; a not-started card refuses a note; the scoped session bound to the card\'s own conversation may write', () => {
    let limited = true;
    const m = machine({ rateLimit: () => limited });
    const id = m.ownerCard();
    const ck = m.rt.svc.view(id)!.card.conversationKey;
    expect(m.rt.writeNote(AGENT, id, 'x', 'bearer:agent')).toMatchObject({ ok: false, status: 503, error: 'rate-limited' });
    expect(m.events.get(ck) ?? []).toHaveLength(0);
    expect(m.rt.pendingNoteCount()).toBe(0);
    limited = false;
    expect(m.rt.writeNote({ kind: 'session', conversationKey: ck }, id, 'x', 'session:app:' + ck).ok).toBe(true);
    const member = m.rt.svc.createCard(SERVER, { title: 'm', need: 'n', doneWhen: [{ id: 'd1', text: 't', certify: 'agent-may-certify' }], outward: false, requester: { personKey: 'adriana', isOwner: false }, requestTextHash: requestTextHashOf('n'), recordedAsHash: requestTextHashOf('n') }, { cardId: requestCardId('m1', 'CMT-009') });
    if (!member.ok) throw new Error(member.error);
    expect(m.rt.writeNote(AGENT, member.cardId, 'x', 'bearer:agent')).toMatchObject({ ok: false, error: 'not-started' });
    expect(m.rt.writeNote(OWNER, id, 'x', 'pin')).toMatchObject({ ok: false, error: 'agent-only' });
    expect(m.rt.writeNote(AGENT, id, 'has sk-ant-abcdefghijklmnop', 'bearer:agent')).toMatchObject({ ok: false, error: 'credential-refused' });
  });
  it('the pending set is reconciled by event id across a takeover (a boot seed scan), at most noteDrainPerTick per tick, oldest first; above the daily ceiling pointers coalesce per interval and no text is dropped', async () => {
    const m = machine({ settings: { noteDrainPerTick: 2, maxNotesPerCardPerDay: 3, noteCoalesceMinutes: 1 } });
    const id = m.ownerCard();
    const ck = m.rt.svc.view(id)!.card.conversationKey;
    for (let i = 0; i < 6; i++) { const w = m.rt.writeNote(AGENT, id, `note ${i}`, 'bearer:agent'); expect(w.ok).toBe(true); m.advance(1000); }
    expect(m.events.get(ck)).toHaveLength(6);
    await m.rt.controller.tick();
    expect(m.rt.svc.view(id)!.card.notes).toHaveLength(2); // paced
    await m.rt.controller.tick();
    expect(m.rt.svc.view(id)!.card.notes).toHaveLength(3); // the daily ceiling
    await m.rt.controller.tick();
    expect(m.rt.svc.view(id)!.card.notes).toHaveLength(3); // the coalesce interval has not passed
    m.advance(61_000);
    await m.rt.controller.tick();
    const notes = m.rt.svc.view(id)!.card.notes;
    expect(notes).toHaveLength(4);
    expect(notes[3].eventIds).toHaveLength(3); // the remaining three in one pointer
    expect(m.rt.pendingNoteCount()).toBe(0);
    // a second runtime (a takeover) seeds its pending set from the conversation by event id: nothing is re-pointed, nothing missed
    const takeover = new WorkBoardRuntime({ ...(m.rt as unknown as { seams: WorkBoardRuntimeSeams }).seams, machineId: 'm2' });
    takeover.start();
    expect(takeover.pendingNoteCount()).toBe(0);
    await takeover.controller.tick();
    expect(takeover.pendingNoteCount()).toBe(0);
    expect(takeover.svc.notedEventIds(id).size).toBe(6);
  });
});

describe('the pickup hold', () => {
  function promiseFor(m: ReturnType<typeof machine>, dates: { nextUpdateDueAt?: string; checkInAt?: string; hardDeadlineAt?: string }) {
    const row = { id: 'CMT-001', originMachineId: 'm1', status: 'pending', userRequest: TEXT, agentResponse: 'Will check',
      createdAt: new Date(m.world.clock).toISOString(), ...dates };
    m.rt.attachRequestGate({
      commitments: { list: () => [row], annotate: () => {}, supersedeSentinels: () => [] },
      operatorConversation: () => ({ ok: false }), teamKey: () => 'team', deviceRecord: () => null,
      telegramOwnerId: () => null, teamPersonForTelegramId: () => null,
    });
    return row;
  }

  it('starts a fresh reminder period after the promised update moves without a card note', async () => {
    const hour = 3_600_000;
    const m = machine({ live: () => true, settings: { quietAfterHours: 1 } });
    const id = m.ownerCard();
    const row = promiseFor(m, {});
    const look = async () => { await m.rt.controller.tick(); await new Promise(r => setImmediate(r)); };
    m.advance(2 * hour);
    await look();
    expect(m.letters).toHaveLength(1);
    row.nextUpdateDueAt = new Date(m.world.clock + 26 * hour).toISOString();
    row.hardDeadlineAt = new Date(m.world.clock + 80 * hour).toISOString();
    m.advance(25 * hour);
    await look();
    expect(m.letters).toHaveLength(1);
    m.advance(2 * hour);
    await look();
    expect(m.letters).toHaveLength(2);
    expect(m.letters[1].text).not.toContain('Your hold ends');
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(true);
    m.advance(25 * hour);
    await look();
    expect(m.letters[2].text).toContain('Your hold ends');
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(false);
  });

  it('waits for a check-in when it is the only date', async () => {
    const m = machine({ live: () => true, settings: { quietAfterHours: 1 } });
    m.ownerCard();
    promiseFor(m, { checkInAt: new Date(m.world.clock + 3 * 3_600_000).toISOString() });
    m.advance(2 * 3_600_000);
    await m.rt.controller.tick();
    expect(m.letters).toHaveLength(0);
  });

  it('keeps a future promise held until its update and asks about delivered work', async () => {
    let live = true;
    const m = machine({ live: () => live, settings: { quietAfterHours: 1 } });
    const id = m.ownerCard();
    const row = promiseFor(m, { nextUpdateDueAt: new Date(m.world.clock + 3 * 3_600_000).toISOString() });
    m.advance(2 * 3_600_000);
    await m.rt.controller.tick();
    expect(m.letters).toHaveLength(0);
    live = false;
    await m.rt.controller.tick();
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(true);
    live = true;
    m.advance(2 * 3_600_000);
    await m.rt.controller.tick();
    // The tick starts the reminder. Let its send finish before advancing the clock.
    await new Promise(resolve => setImmediate(resolve));
    expect(m.letters).toHaveLength(1);
    row.status = 'delivered';
    expect(m.rt.writeNote(AGENT, id, 'Proof is ready', 'bearer:agent').ok).toBe(true);
    await m.rt.controller.tick();
    m.advance(25 * 3_600_000);
    await m.rt.controller.tick();
    expect(m.letters[1].text).toContain('Is everything the person asked for done?');
  });

  it('groups due cards by session and waits for the shared receipt', async () => {
    let receipt: 'waiting' | 'told' = 'waiting';
    const m = machine({ live: () => true, letter: () => receipt, settings: { quietAfterHours: 1 } });
    const ids = ['001', '002', '003', '004', '005'].map(n => m.ownerCard('CMT-' + n));
    const other = m.ownerCard('CMT-006', 'telegram:43');
    const look = async () => { await m.rt.controller.tick(); await new Promise(r => setImmediate(r)); };
    m.advance(2 * 3_600_000);
    await look();
    expect(m.letters).toHaveLength(2);
    const first = m.letters.find(l => l.to === 'telegram:42')!;
    expect(first.text.split('\n')).toHaveLength(5);
    for (const id of ids) expect(first.text).toContain(id);
    expect(m.letters.find(l => l.to === 'telegram:43')!.text).toContain(other);
    const late = m.ownerCard('CMT-007');
    m.advance(2 * 3_600_000);
    await look();
    expect(m.letters).toHaveLength(2);
    m.advance(23 * 3_600_000);
    await look();
    expect(m.letters).toHaveLength(4);
    const last = m.letters.slice(2).find(l => l.to === 'telegram:42')!;
    expect(last.text.split('\n')).toHaveLength(6);
    for (const id of ids) expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(true);
    receipt = 'told';
    await look();
    for (const id of ids) expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(false);
    expect(m.rt.svc.view(late)!.card.pickupHeld).toBe(true);
    expect(m.letters).toHaveLength(4);
  });

  it('a held card is not handed to a card session while the recording conversation is live; the quiet lift comes after quietAfterHours with no agent record and the lift is the pickup\'s cause; one lift per tick', async () => {
    let live = true;
    const m = machine({ live: () => live, settings: { quietAfterHours: 1 } });
    const a = m.ownerCard('CMT-001'); m.advance(1000); const b = m.ownerCard('CMT-002');
    await m.rt.controller.tick();
    expect(m.briefs).toHaveLength(0);
    expect(m.rt.svc.view(a)!.card.pickupHeld).toBe(true);
    m.advance(2 * 3_600_000);
    await m.rt.controller.tick(); // the live session still owns it: no lift while the session is live (a long silent tool run is not a dead session)
    expect(m.rt.svc.view(a)!.card.pickupHeld).toBe(true);
    live = false;
    await m.rt.controller.tick();
    expect(m.rt.svc.view(a)!.card.pickupHeld).toBe(false); // oldest first
    expect(m.rt.svc.view(b)!.card.pickupHeld).toBe(true); // one per tick, and a work pickup is now pending
    expect(m.briefs).toHaveLength(1);
    expect(m.briefs[0].text).toContain('no longer carrying it');
    expect(m.rt.holderStats.holdsLifted).toBe(1);
    await m.rt.controller.tick();
    expect(m.rt.svc.view(b)!.card.pickupHeld).toBe(false);
    expect(m.briefs).toHaveLength(2);
  });
  it('a running session gets one reminder that names the card; after a second quiet time it is told that the hold ends, and only then another session gets the card', async () => {
    let letter: 'told' | 'waiting' = 'waiting';
    const m = machine({ live: () => true, letter: () => letter, settings: { quietAfterHours: 1, quietParkLetters: true } });
    const id = m.ownerCard();
    const look = async () => { await m.rt.controller.tick(); await new Promise((r) => setImmediate(r)); };
    await look();
    expect(m.letters).toHaveLength(0);
    m.advance(61 * 60_000);
    await look(); await look();
    expect(m.letters).toHaveLength(1);
    expect(m.letters[0]).toMatchObject({ to: 'telegram:42', text: expect.stringContaining(id) });
    // a restart on another holder does not repeat it
    const after = new WorkBoardRuntime({ ...(m.rt as unknown as { seams: WorkBoardRuntimeSeams }).seams });
    after.start(); await after.controller.tick();
    expect(m.letters).toHaveLength(1);
    // a note starts the quiet time anew: a new reminder, not the end of the hold
    expect(m.rt.writeNote(AGENT, id, 'Half of the list is done', 'bearer:agent').ok).toBe(true);
    await look();
    m.advance(25 * 3_600_000);
    await look();
    expect(m.letters).toHaveLength(2);
    expect(m.letters[1].subject).toBe(m.letters[0].subject);
    m.advance(25 * 3_600_000);
    await look(); await look();
    expect(m.letters).toHaveLength(3); // one letter that the hold ends, sent once while it is on its way
    expect(m.letters[2].text).toContain('do not answer the person');
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(true);
    expect(m.briefs).toHaveLength(0);
    letter = 'told';
    await look();
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(false);
    expect(m.letters).toHaveLength(3);
    await look();
    expect(m.briefs).toHaveLength(1);
  });
  it('keeps the hold when the session writes while that letter is on its way, and leaves a card alone that waits for a person', async () => {
    let letter: 'told' | 'waiting' = 'waiting';
    const m = machine({ live: () => true, letter: () => letter, settings: { quietAfterHours: 1 } });
    const look = async () => { await m.rt.controller.tick(); await new Promise((r) => setImmediate(r)); };
    const id = m.ownerCard();
    for (let i = 0; i < 2; i++) { m.advance(25 * 3_600_000); await look(); }
    expect(m.letters).toHaveLength(2);
    expect(m.rt.writeNote(AGENT, id, 'Still on it', 'bearer:agent').ok).toBe(true);
    letter = 'told';
    await look();
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(true);
    expect(m.rt.svc.setWaitingOn(AGENT, id, { principal: { personKey: 'justin' }, question: { text: 'Which hall?' } }).ok).toBe(true);
    for (let i = 0; i < 3; i++) { m.advance(25 * 3_600_000); await look(); }
    expect(m.letters).toHaveLength(2);
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(true);
  });
  it('a last letter that never arrives holds up no other card, and one that is lost is written again after a day, not at every look', async () => {
    let letter: 'waiting' | 'lost' = 'waiting';
    const m = machine({ live: (ck) => ck === 'telegram:42', letter: () => letter, settings: { quietAfterHours: 1 } });
    const look = async () => { await m.rt.controller.tick(); await new Promise((r) => setImmediate(r)); };
    const older = m.ownerCard();
    for (let i = 0; i < 2; i++) { m.advance(25 * 3_600_000); await look(); }
    expect(m.letters).toHaveLength(2);
    const newer = m.ownerCard('CMT-002', 'telegram:43'); // its session has ended
    m.advance(61 * 60_000);
    await look();
    expect(m.rt.svc.view(newer)!.card.pickupHeld).toBe(false);
    expect(m.rt.svc.view(older)!.card.pickupHeld).toBe(true);
    letter = 'lost';
    for (let i = 0; i < 119; i++) { m.advance(60_000); await look(); }
    expect(m.letters).toHaveLength(2);
    m.advance(23 * 3_600_000);
    await look();
    expect(m.letters).toHaveLength(3);
    expect(m.rt.svc.view(older)!.card.pickupHeld).toBe(true);
  });
  it('sees the session on the paired machine that owns the conversation; no answer stays unknown, never "not running"', async () => {
    let now = 0; let rows: unknown = [{ conversationRef: 'telegram:42', tmuxSession: 'example-hall' }];
    const other = new RecordingSessionElsewhere(async () => { if (rows instanceof Error) throw rows; return rows; }, () => now);
    const look = async () => { const first = other.look('telegram:42', 'm2'); await new Promise((r) => setImmediate(r)); return [first, other.look('telegram:42', 'm2')]; };
    expect(await look()).toEqual([{ live: 'asking' }, { live: true, session: 'example-hall' }]);
    now += 11 * 60_000; rows = [{ conversationRef: 'telegram:43', tmuxSession: 'example-garden' }];
    expect((await look())[1]).toEqual({ live: false });
    now += 11 * 60_000; rows = new Error('no answer');
    expect((await look())[1]).toEqual({ live: null });
  });
  it('stays while the stored list of sessions shows the recording conversation running, and is lifted once it does not', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recording-session-'));
    onTestFinished(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/agent-work-cards-runtime.test.ts' }));
    const state = new StateManager(dir);
    const running = () => state.listSessions({ status: 'running' });
    const topics = new Map<string, number>();
    const look = (key: string) => isRecordingSessionLive(key, running(), { topicOf: (name) => topics.get(name), appSessionOf: (k) => (k === 'app:garden' ? 'made-up-app' : null) });
    const session = { id: 'made-up-1', name: 'garden', tmuxSession: 'made-up-garden', status: 'running' as const, startedAt: '2026-11-20T19:00:00Z', telegramTopicId: 42 };
    state.saveSession(session);
    const m = machine({ live: () => look('telegram:42'), settings: { quietAfterHours: 24 } });
    const id = m.ownerCard();
    m.advance(25 * 3_600_000);
    await m.rt.controller.tick();
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(true);
    expect(m.briefs).toHaveLength(0);

    expect([look('telegram:7'), look('slack:C1:2'), look('app:garden')]).toEqual([false, null, false]);
    topics.set('made-up-garden', 7); // the terminal is registered for a topic its record does not name
    expect(look('telegram:7')).toBe(true);
    state.saveSession({ ...session, id: 'made-up-2', tmuxSession: 'made-up-app', telegramTopicId: undefined });
    expect(look('app:garden')).toBe(true);

    state.saveSession({ ...session, status: 'completed' });
    await m.rt.controller.tick();
    expect(m.rt.svc.view(id)!.card.pickupHeld).toBe(false);
    expect(m.briefs).toHaveLength(1);
  });
  it('a person\'s cause (an approve on a not-started gate card) lifts the hold only when no live session can take it; the agent\'s own records never lift it', async () => {
    let live = true;
    const m = machine({ live: () => live });
    const member = m.rt.svc.createCard(SERVER, { title: 'm', need: 'n', doneWhen: [{ id: 'd1', text: 't', certify: 'agent-may-certify' }], outward: false, requester: { personKey: 'adriana', isOwner: false }, requestTextHash: requestTextHashOf('n'), recordedAsHash: requestTextHashOf('n'), pickupHold: { kind: 'recording-session', conversationKey: 'telegram:42' } }, { cardId: requestCardId('m1', 'CMT-005') });
    if (!member.ok) throw new Error(member.error);
    expect(m.rt.svc.view(member.cardId)!.status).toBe('not-started');
    m.rt.svc.tap(OWNER, member.cardId, { action: 'approve', materialHash: m.rt.svc.view(member.cardId)!.card.materialHash });
    await m.rt.controller.tick();
    expect(m.rt.svc.view(member.cardId)!.card.pickupHeld).toBe(true); // live: the recording conversation carries the approval (injection is slice 2)
    expect(m.briefs).toHaveLength(0);
    live = false;
    await m.rt.controller.tick();
    expect(m.rt.svc.view(member.cardId)!.card.holdLifted).toMatchObject({ reason: 'person-cause' });
    expect(m.briefs).toHaveLength(1);
    // the agent's own edit never lifts a hold
    const other = m.ownerCard('CMT-006');
    m.rt.svc.edit(AGENT, other, { title: 'Renamed' });
    await m.rt.controller.tick();
    expect(m.rt.svc.view(other)!.card.pickupHeld).toBe(true);
  });
  it('the holder pass is synchronous: the boot tick does not swallow a poke that arrives right after start', async () => {
    const m = machine();
    const o = m.rt.svc.createCard(OWNER, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }], outward: false }); if (!o.ok) throw new Error(o.error);
    for (let i = 0; i < 3; i++) await m.rt.controller.tick();
    expect(m.briefs).toHaveLength(1);
    expect(m.rt.svc.view(o.cardId)!.pickups[0].closed).toBe('spawned');
    expect(m.rt.holderStats.lastPassAt).not.toBeNull();
  });
  it('a non-holder machine runs no pass', async () => {
    const m = machine({ holder: 'm9' });
    m.ownerCard();
    await m.rt.controller.tick();
    expect(m.rt.holderStats.lastPassAt).toBeNull();
  });
});

describe('quiet, with one self-heal first', () => {
  const hour = 3_600_000;
  const viewer = { isOwner: true, isAgent: false, personKey: 'owner' };
  async function parkedCard(projectKey: string | null, live: (key: string) => boolean | 'asking', failFirst = false, enabled = true,
    route: 'normal' | 'no-supervisor' | 'unwired' = 'normal') {
    const settings = { quietAfterHours: 1, quietParkLetters: enabled };
    const m = machine({ settings, live });
    m.world.clock = Date.parse('2034-05-10T20:00:00Z');
    Object.assign(m.seams.conversation, {
      supervisorConversation: () => route === 'no-supervisor' ? null : 'telegram:8',
      quietRouterReady: () => route !== 'unwired',
    });
    const attempts: string[] = [];
    const send = m.seams.conversation.letterToRecordingSession!;
    m.seams.conversation.letterToRecordingSession = async (to, subject, words) => {
      attempts.push(to);
      return failFirst && attempts.length === 1 ? null : send(to, subject, words);
    };
    const created = m.rt.svc.createCard(OWNER, { title: 'Lantern map', projectKey, need: 'Mark the path',
      doneWhen: [{ id: 'd', text: 'Drawn' }], outward: false });
    if (!created.ok) throw Error(created.error);
    const tick = async () => { await m.rt.controller.tick(); await new Promise<void>(resolve => setImmediate(resolve)); };
    await tick();
    m.advance(2 * hour);
    await tick();
    m.advance(2 * hour);
    await tick();
    return { m, id: created.cardId, tick, attempts, settings };
  }

  it('sends the project one private letter across restart and takeover without prompting the requester', async () => {
    const { m, id, tick, settings } = await parkedCard('telegram:7', () => true);
    await tick();
    expect(m.letters.map(l => l.to)).toEqual(['telegram:7']);
    expect(m.letters[0].text).toContain('Do not message the requester because of this letter, unless a promise to them will not hold.');
    for (const part of [id, 'Lantern map', '2034-05-10', 'next update date', 'proof', 'close']) expect(m.letters[0].text).toContain(part);
    expect(m.lines.some(line => line.includes('No progress'))).toBe(false);
    expect(needLine(m.rt.svc.view(id)!)).toBe('No progress has been written here since May 10.');
    m.rt.stop();
    const restart = new WorkBoardRuntime(m.seams);
    restart.start();
    await restart.controller.tick();
    restart.stop();
    expect(m.letters).toHaveLength(1);
    const peer = machine({ settings, machineId: 'm2', holder: 'm2', live: () => true });
    peer.world.clock = m.world.clock + 24 * hour;
    peer.rt.svc.apply(m.journal);
    peer.rt.noteJournalExchange('m1', {}, {});
    await peer.rt.controller.tick();
    expect(peer.letters).toEqual([]);
    expect(peer.briefs).toEqual([]);
    expect(peer.rt.svc.view(id)!.status).toBe('quiet');
  });

  it('waits for the project lookup and retries a refused supervisor letter only until accepted', async () => {
    let asking = true;
    const { m, tick, attempts } = await parkedCard('telegram:7', key => key === 'telegram:8' || (asking ? 'asking' : false), true);
    expect(attempts).toEqual([]);
    asking = false;
    await tick();
    expect(attempts).toEqual(['telegram:8']);
    expect(m.letters).toEqual([]);
    m.advance(15 * 60_000);
    await tick();
    await tick();
    expect(attempts).toEqual(['telegram:8', 'telegram:8']);
    expect(m.letters.map(l => l.to)).toEqual(['telegram:8']);
    expect(m.lines.some(line => line.includes('No progress'))).toBe(false);
  });

  it('keeps the chat line without a destination or without a working letter route', async () => {
    const general = await parkedCard('general', () => true, false, true, 'no-supervisor');
    const unassigned = await parkedCard(null, () => true, false, true, 'no-supervisor');
    const unwired = await parkedCard('telegram:7', () => true, false, true, 'unwired');
    const slack = await parkedCard('slack:C0LANTERN1', () => true, false, true, 'no-supervisor');
    const whatsapp = await parkedCard('whatsapp:15550100', () => true, false, true, 'no-supervisor');
    for (const { m, attempts } of [general, unassigned, unwired, slack, whatsapp]) {
      expect(attempts).toEqual([]);
      expect(m.lines).toContain('No progress has been written on "Lantern map" since May 10.');
    }
  });

  it('waits without a chat line until the supervising session starts', async () => {
    let running = false;
    const { m, id, tick } = await parkedCard('general', key => key === 'telegram:8' && running);
    await tick();
    expect(needLine(m.rt.svc.view(id)!)).toBe('No progress has been written here since May 10.');
    expect(m.letters).toEqual([]);
    expect(m.lines.filter(line => line.includes('No progress'))).toEqual([]);
    expect(m.briefs).toHaveLength(2);
    running = true;
    await tick();
    await tick();
    expect(m.letters.map(l => l.to)).toEqual(['telegram:8']);
  });

  function quietBacklog(live: (key: string) => boolean | 'asking') {
    const m = machine({ live, settings: { quietParkLetters: true } });
    const add = (projectKey: string) => {
      const made = m.rt.svc.createCard(OWNER, { title: 'Path signs', projectKey, need: 'List the signs',
        doneWhen: [{ id: 'd', text: 'Listed' }], outward: false });
      if (!made.ok) throw Error(made.error);
      const cause = m.rt.svc.quietRepickup(made.cardId);
      if (!cause.ok) throw Error(cause.error);
      expect(m.rt.svc.writeSystem('dispatched', made.cardId,
        { for: cause.recordId, outcome: 'parked', reason: 'decision:agent-churn' }).ok).toBe(true);
    };
    for (const projectKey of ['telegram:3', 'telegram:4', 'telegram:5']) add(projectKey);
    m.advance(2 * hour);
    const tick = async () => { await m.rt.controller.tick(); await new Promise<void>(resolve => setImmediate(resolve)); };
    return { m, tick, add };
  }

  it('hands over only one quiet letter per tick past an idle project and a pending lookup', async () => {
    let pending = false;
    const { m, tick } = quietBacklog(key => key !== 'telegram:3' || (pending ? 'asking' : false));
    await tick();
    expect(m.letters.map(l => l.to)).toEqual(['telegram:4']);
    pending = true;
    await tick();
    expect(m.letters.map(l => l.to)).toEqual(['telegram:4', 'telegram:5']);
  });

  it('uses the same turn for another card after a refused quiet letter', async () => {
    const { m, tick } = quietBacklog(() => true);
    const send = m.seams.conversation.letterToRecordingSession!;
    const attempts: string[] = [];
    m.seams.conversation.letterToRecordingSession = async (key, subject, words) => {
      attempts.push(key);
      return attempts.length === 1 ? null : send(key, subject, words);
    };
    await tick();
    expect(attempts).toEqual(['telegram:3', 'telegram:4']);
    expect(m.letters.map(l => l.to)).toEqual(['telegram:4']);
    m.advance(15 * 60_000);
    await tick();
    expect(m.letters.map(l => l.to)).toEqual(['telegram:4', 'telegram:3']);
  });

  it('waits 15 minutes before it tries a refused quiet letter again and lets another card go out', async () => {
    const { m, tick, add } = quietBacklog(() => true);
    const attempts: string[] = [];
    m.seams.conversation.letterToRecordingSession = async (key) => {
      attempts.push(key);
      if (key === 'telegram:4') throw new Error('refused');
      return key === 'telegram:6' ? 'accepted' : null;
    };
    const refused = ['telegram:3', 'telegram:4', 'telegram:5'];
    await tick();
    expect(attempts).toEqual(refused);
    expect(m.logs.filter(line => line.startsWith('work-board-quiet-letter-refused'))).toHaveLength(3);
    await tick();
    expect(attempts).toEqual(refused);
    add('telegram:6');
    await tick();
    expect(attempts).toEqual([...refused, 'telegram:6']);
    m.advance(15 * 60_000);
    await tick();
    expect(attempts).toEqual([...refused, 'telegram:6', ...refused]);
  });

  it('clears the park on progress and defers another project letter until the next board day', async () => {
    const app = '12345678-1234-4123-8123-123456789abc';
    const { m, id, tick } = await parkedCard('app:' + app, key => key === app);
    expect(m.letters.map(l => l.to)).toEqual([app]);
    expect(m.rt.svc.notePointer(id, ['map-drawn']).ok).toBe(true);
    expect(m.rt.svc.view(id)!.status).toBe('with-agent');
    m.advance(2 * hour);
    await tick();
    expect(m.rt.svc.view(id)!.status).toBe('quiet');
    expect(m.letters).toHaveLength(1);
    m.advance(22 * hour);
    await tick();
    await tick();
    expect(m.letters.map(l => l.to)).toEqual([app, app]);
    expect(m.briefs).toHaveLength(2);
  });

  it('keeps the dated chat line and sends no letter with private routing switched off', async () => {
    const { m } = await parkedCard('telegram:7', () => true, false, false);
    expect(m.letters).toEqual([]);
    expect(m.lines).toContain('No progress has been written on "Lantern map" since May 10.');
  });

  function setup(timezone = 'UTC') {
    const m = machine({ timezone, settings: { quietAfterHours: 1 } });
    m.world.clock = Date.parse('2032-04-09T20:00:00Z');
    const { svc, controller } = m.rt;
    const rows = ['first', 'second'].map((id, i) => ({
      id, originMachineId: 'm1', status: 'pending', userRequest: 'Check the orchard map', agentResponse: 'Checking',
      createdAt: new Date(m.world.clock).toISOString(), nextUpdateDueAt: new Date(m.world.clock + (i ? 4 : 1) * hour).toISOString(),
    }));
    let reads = 0;
    m.rt.attachRequestGate({
      commitments: { list: () => { reads++; return rows; }, annotate: () => {}, supersedeSentinels: () => [] },
      operatorConversation: () => ({ ok: false }), teamKey: () => 'team', deviceRecord: () => null,
      telegramOwnerId: () => null, teamPersonForTelegramId: () => null,
    });
    function create(ids: string[]) {
      const result = svc.createCard(OWNER, { title: 'Orchard', need: 'Map', doneWhen: [{ id: 'd', text: 'Drawn' }],
        outward: false, refs: ids.map(id => ({ kind: 'commitment', id: 'm1:' + id })) });
      if (!result.ok) throw new Error(result.error);
      return result.cardId;
    }
    const id = create(['first', 'second']);
    const view = () => svc.view(id)!;
    const tick = () => controller.tick();
    return { m, svc, rows, id, create, view, tick, reads: () => reads };
  }

  it('reads the promises once across the board and waits for the later open update', async () => {
    const { m, svc, create, view, tick, reads } = setup();
    create(['second']);
    await tick();
    m.advance(2 * hour);
    const before = reads();
    const board = boardJson(svc, viewer, () => true, key => key, { softOpenCards: 10 });
    expect(reads() - before).toBe(1);
    expect(board).toMatchObject({ waitingOnYou: 0 });
    expect(view().status).toBe('with-agent');
    await tick();
    expect(m.rt.holderStats.quietRepickups).toBe(0);
  });

  it('shows the local promised day only after silence and follows a moved update', async () => {
    const { m, rows, tick, view } = setup('Etc/GMT+4');
    await tick();
    expect(needLine(view())).toBe('The agent is working on this');
    m.advance(2 * hour);
    // Midnight UTC is still the previous evening on this board.
    expect(needLine(view())).toBe('Next update promised for April 9.');
    rows[1].nextUpdateDueAt = '2032-04-12T00:00:00Z';
    await Promise.resolve();
    expect(needLine(view())).toBe('Next update promised for April 11.');
  });

  it('waits through silence then resumes the ordinary quiet cycle at the promised instant', async () => {
    const { m, tick, view } = setup();
    await tick();
    m.advance(4 * hour - 1);
    await tick();
    expect(view().card.quietRepickups).toHaveLength(0);
    m.advance(1);
    expect(view().status).toBe('quiet');
    expect(needLine(view())).toBe('No progress has been written here since April 9.');
    await tick();
    expect(m.briefs).toHaveLength(2);
    m.advance(2 * hour);
    await tick();
    expect(view().status).toBe('quiet');
    expect(m.briefs).toHaveLength(2);
  });

  it('hides an existing quiet park only while the new date belongs to an open promise', async () => {
    const { m, rows, tick, view } = setup();
    await tick();
    m.advance(4 * hour);
    await tick();
    m.advance(2 * hour);
    await tick();
    expect(view().status).toBe('quiet');
    rows[1].nextUpdateDueAt = new Date(m.world.clock + hour).toISOString();
    await Promise.resolve();
    expect(view().status).toBe('with-agent');
    expect(view().pickups.some(p => p.status === 'parked')).toBe(false);
    expect(needLine(view())).toBe('Next update promised for April 10.');
    await tick();
    expect(m.briefs).toHaveLength(2);
    for (const status of ['delivered', 'withdrawn']) {
      rows[1].status = status;
      await Promise.resolve();
      expect(view().status).toBe('quiet');
    }
  });

  it('ignores a late older note but a newer note clears the park until silence returns', async () => {
    const { m, svc, id, tick, view } = setup();
    await tick();
    m.advance(4 * hour);
    await tick();
    const other = machine({ machineId: 'm2' });
    other.rt.svc.apply(m.journal);
    other.world.clock = m.world.clock + hour;
    expect(other.rt.svc.notePointer(id, ['earlier']).ok).toBe(true);
    m.advance(2 * hour);
    await tick();
    svc.apply(other.journal);
    expect(view().card.notes).toHaveLength(1);
    expect(view().status).toBe('quiet');
    // Same millisecond, later logical clock.
    expect(svc.notePointer(id, ['later']).ok).toBe(true);
    expect(view().status).toBe('with-agent');
    expect(view().pickups.some(p => p.status === 'parked')).toBe(false);
    expect(svc.graduationMetrics(1).metrics.parks).toMatchObject([{ ended: 'closed' }]);
    await tick();
    expect(m.briefs).toHaveLength(2);
    m.advance(2 * hour);
    await tick();
    expect(view().status).toBe('quiet');
    expect(m.rt.holderStats.quietRepickups).toBe(3);
    expect(m.briefs).toHaveLength(2);
  });

  it('dates the last progress in chat and on the card only for a quiet churn park', async () => {
    const { m, svc, rows, tick, view } = setup();
    rows[1].status = 'withdrawn';
    await tick();
    m.advance(2 * hour);
    await tick();
    m.advance(2 * hour);
    await tick();
    const line = 'No progress has been written here since April 9.';
    expect(m.lines).toContain('No progress has been written on "Orchard" since April 9.');
    expect(needLine(view())).toBe(line);
    expect(cardJson(svc, view(), viewer, key => key)).toMatchObject({ pickups: [{ parkReason: line }] });
    expect(plainParkReason('decision:agent-churn')).toBe('the agent keeps changing this card');
  });

  it('writes no silence into the chat when a promised day arrives just before the park', async () => {
    const { m, svc, rows, id, tick, view } = setup();
    rows[1].status = 'withdrawn';
    await tick();
    m.advance(2 * hour);
    await tick();
    m.advance(2 * hour);
    expect(svc.quietRepickup(id).ok).toBe(true);
    rows[1].status = 'pending';
    rows[1].nextUpdateDueAt = new Date(m.world.clock + 3 * hour).toISOString();
    await tick();
    expect(svc.recordsOf(id).some(r => r.d.outcome === 'parked' && r.d.reason === 'decision:agent-churn')).toBe(true);
    expect(m.lines.filter(line => line.includes('No progress has been written'))).toEqual([]);
    expect(needLine(view())).toBe('Next update promised for April 10.');
  });

  it('keeps failure and uncertain delivery parks on quiet pickups after progress', async () => {
    for (const reason of ['failure: no capacity', 'decision:uncertain delivery']) {
      const { m, svc, id, tick, view } = setup();
      await tick();
      m.advance(4 * hour);
      m.seams.rawSettings = () => ({ quietAfterHours: 1, quietParkLetters: true });
      Object.assign(m.seams.conversation, { supervisorConversation: () => 'telegram:8', recordingSessionLive: () => true });
      const cause = svc.quietRepickup(id);
      if (!cause.ok) throw new Error(cause.error);
      expect(svc.writeSystem('dispatched', id, { for: cause.recordId, outcome: 'parked', reason }).ok).toBe(true);
      await tick();
      expect(m.letters).toEqual([]);
      m.advance(hour);
      expect(svc.notePointer(id, ['progress']).ok).toBe(true);
      expect(view().status).toBe('parked');
      expect(view().pickups.some(p => p.status === 'parked' && p.closedReason === reason)).toBe(true);
    }
  });

  it('a workable unheld card with no agent record for quietAfterHours gets one automatic re-pickup with the recovery brief; a second quiet period parks into the quiet row; a Try again restarts', async () => {
    const m = machine({ settings: { quietAfterHours: 1 } });
    const o = m.rt.svc.createCard(OWNER, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }], outward: false }); if (!o.ok) throw new Error(o.error);
    await m.rt.controller.tick();
    expect(m.briefs).toHaveLength(1);
    m.advance(2 * 3_600_000);
    await m.rt.controller.tick(); // writes quiet-repickup → a pending work cause
    await m.rt.controller.tick(); // and delivers it
    expect(m.briefs).toHaveLength(2);
    expect(m.briefs[1].text).toContain('went quiet');
    expect(m.rt.svc.view(o.cardId)!.status).toBe('with-agent');
    expect(m.rt.holderStats.quietRepickups).toBe(1);
    m.advance(2 * 3_600_000);
    await m.rt.controller.tick(); await m.rt.controller.tick();
    expect(m.briefs).toHaveLength(2); // the second re-pickup parks: no third brief
    const v = m.rt.svc.view(o.cardId)!;
    expect(v.status).toBe('quiet');
    expect(m.rt.controller.status().parked).toBe(0); // held back on purpose, not a failed hand-over
    expect(v.pickups.some((p) => p.status === 'parked' && p.cause.repickup && /agent-churn/.test(p.closedReason ?? ''))).toBe(true);
    await m.rt.controller.tick();
    expect(m.rt.holderStats.quietRepickups).toBe(2); // none written while the park stands
    // the owner's Try again on the park releases it: one recovery pickup
    const park = v.pickups.find((p) => p.status === 'parked')!;
    expect(m.rt.svc.tap(OWNER, o.cardId, { action: 'retry', retryOf: park.parkId! }).ok).toBe(true);
    await m.rt.controller.tick();
    expect(m.briefs).toHaveLength(3);
    expect(m.rt.svc.view(o.cardId)!.status).toBe('with-agent');
  });
});
