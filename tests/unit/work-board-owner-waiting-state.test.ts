/**
 * Who a card is waiting on, for B26's card facts (docs/specs/waiting-in-app-checked-links.md §2), against the
 * REAL Work Board service: the mapping table row by row, agreement with the owner's lane on every card, the
 * owner's waiting count unchanged, and the readiness switch that keeps an outbound review off the disk.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal, type CardView } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, isAgentInternalCard, type UnionEntry } from '../../src/core/WorkCardStore.js';

const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true };
const AGENT: WorkPrincipal = { kind: 'agent' };

function makeService() {
  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-12-04T20:00:00Z');
  let logical = 0;
  const settings = resolveWorkBoardSettings({ maxAgentCardsPerDay: 200, softOpenCards: 30 });
  const svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: clock, logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal,
    now: () => clock,
    settings: () => settings,
    ownerPersonKey: () => 'justin',
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
  });
  return { svc };
}

const base = { title: 'Pick a venue', need: 'Choose one', doneWhen: [{ id: 'd1', text: 'Booked', certify: 'agent-may-certify' }], outward: false };
function create(svc: WorkBoardService, input: Record<string, unknown>): string {
  const r = svc.createCard(AGENT, input);
  if (!r.ok) throw new Error(`create: ${JSON.stringify(r)}`);
  return r.cardId;
}
const ownerLane = (svc: WorkBoardService, v: CardView) => svc.lane(v, { isOwner: true, personKey: 'justin' });

describe('ownerWaitingState: the mapping table', () => {
  it('an outward card waiting for approval waits on the owner', () => {
    const { svc } = makeService();
    const id = create(svc, { ...base, outward: true });
    const v = svc.view(id)!;
    expect(v.status).toBe('needs-approval');
    expect(ownerLane(svc, v)).toBe('waiting-on-you');
    expect(svc.ownerWaitingState(v)).toBe('owner');
  });

  it('an inward agent card that is not started reads by its own lane (internal ones never wait on the owner)', () => {
    const { svc } = makeService();
    const id = create(svc, base);
    const v = svc.view(id)!;
    expect(v.status).toBe('not-started');
    const expected = isAgentInternalCard(v.card) ? 'nobody' : ownerLane(svc, v) === 'waiting-on-you' ? 'owner' : 'nobody';
    expect(svc.ownerWaitingState(v)).toBe(expected);
  });

  it('an archived card waits on nobody', () => {
    const { svc } = makeService();
    const id = create(svc, { ...base, outward: true });
    expect(svc.tap(OWNER, id, { action: 'archive', closeAs: 'not-important', note: 'not now' }).ok).toBe(true);
    const v = svc.view(id)!;
    expect(['done', 'archived']).toContain(ownerLane(svc, v));
    expect(svc.ownerWaitingState(v)).toBe('nobody');
  });

  it('a removed card waits on nobody; an agent-internal card waits on nobody; an uncreated card has no state', () => {
    const { svc } = makeService();
    const id = create(svc, { ...base, outward: true });
    const v = svc.view(id)!;
    expect(svc.ownerWaitingState({ ...v, card: { ...v.card, redacted: { by: { kind: 'agent' }, at: '2026-12-04T20:00:00Z' } } } as CardView)).toBe('nobody');
    expect(svc.ownerWaitingState({ ...v, card: { ...v.card, created: false } } as CardView)).toBeNull();
    const internal = { ...v, card: { ...v.card, outward: false, requester: undefined, carrier: 'agent', waitingOn: undefined, openQuestion: null, currentClaim: null, createdBy: { kind: 'agent' } } } as unknown as CardView;
    expect(isAgentInternalCard(internal.card)).toBe(true);
    expect(svc.ownerWaitingState(internal)).toBe('nobody');
  });
});

describe('ownerWaitingState agrees with the owner lane, and the count is unchanged', () => {
  it('for every card on a mixed board, owner exactly when created, not internal, not removed and lane waiting-on-you', () => {
    const { svc } = makeService();
    const ids = [
      create(svc, { ...base, outward: true }),
      create(svc, base),
      create(svc, { ...base, title: 'Second inward' }),
      create(svc, { ...base, outward: true, title: 'Approved one' }),
      create(svc, { ...base, outward: true, title: 'Closed one' }),
    ];
    const approved = svc.view(ids[3])!;
    expect(svc.tap(OWNER, ids[3], { action: 'approve', materialHash: (approved.card as { materialHash?: string }).materialHash }).ok).toBe(true);
    expect(svc.tap(OWNER, ids[4], { action: 'archive', closeAs: 'done', note: 'Done.' }).ok).toBe(true);
    // Pinned values, not derived from the lane: waiting for approval, approved (back with the agent), closed.
    expect(svc.ownerWaitingState(svc.view(ids[0])!)).toBe('owner');
    expect(svc.ownerWaitingState(svc.view(ids[3])!)).toBe('nobody');
    expect(svc.ownerWaitingState(svc.view(ids[4])!)).toBe('nobody');
    let ownerCount = 0;
    for (const id of ids) {
      const v = svc.view(id)!;
      const lane = ownerLane(svc, v);
      const owner = v.card.created && !v.card.redacted && !isAgentInternalCard(v.card) && lane === 'waiting-on-you';
      expect(svc.ownerWaitingState(v) === 'owner').toBe(owner);
      expect(svc.ownerWaitingState(v) === 'someone-else').toBe(v.card.created && !v.card.redacted && !isAgentInternalCard(v.card) && lane === 'waiting-on-others');
      if (lane === 'waiting-on-you') ownerCount++;
    }
    // The count keeps its own loop (uncreated folds included, as before); it equals the lane count.
    expect(svc.waitingOnOwnerCount()).toBe(ownerCount);
  });
});

describe('stopped-app readiness (no disk read inside a review)', () => {
  it('reads ready when no check is wired, and follows the source when one is', () => {
    const { svc } = makeService();
    expect(svc.stoppedAppCheckReady()).toBe(true);
    let built = false; let warmed = 0;
    svc.setStoppedAppCardCheck(() => false, { ready: () => built, warm: () => { warmed++; built = true; } });
    expect(svc.stoppedAppCheckReady()).toBe(false);
    svc.warmStoppedAppCheck();
    expect(warmed).toBe(1);
    expect(svc.stoppedAppCheckReady()).toBe(true);
  });

  it('a throwing readiness reads cold and a throwing warm never escapes', () => {
    const { svc } = makeService();
    svc.setStoppedAppCardCheck(() => false, { ready: () => { throw new Error('x'); }, warm: () => { throw new Error('y'); } });
    expect(svc.stoppedAppCheckReady()).toBe(false);
    expect(() => svc.warmStoppedAppCheck()).not.toThrow();
  });

  it('a check wired without readiness (older wiring) reads ready, as before', () => {
    const { svc } = makeService();
    svc.setStoppedAppCardCheck(() => false);
    expect(svc.stoppedAppCheckReady()).toBe(true);
  });
});

describe('ownerStartDecision stays in step with the owner board (spec §2)', () => {
  it('no server code passes an owner start decision yet; wiring one into the board must also wire B26\'s card facts', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = path.resolve(__dirname, '../../src/server');
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) walk(f);
        else if (f.endsWith('.ts') && /ownerStartDecision/.test(fs.readFileSync(f, 'utf8'))) hits.push(path.relative(root, f));
      }
    };
    walk(root);
    // When this fails: pass the same decision to ownerWaitingState in gatherWaitingAskFacts (routes.ts)
    // as the owner's board view passes to cardJson, then list the file here.
    expect(hits).toEqual([]);
  });
});
