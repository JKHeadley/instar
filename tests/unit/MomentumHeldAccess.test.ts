/**
 * Project Momentum S12b: the held-access inventory and the away-machine rule (docs/specs/project-momentum-s12-states.md §0).
 * Both sides of every boundary: the 10-minute time-to-live, a lead's age, masking, the 6-hour hold (only machines whose
 * last listing held the service), a never-read machine measured from join time, one reassessment, the presence digest.
 */
import { describe, it, expect } from 'vitest';
import {
  HeldAccessInventory, maskIdentity, relevantItems, presenceDigest, itemName, inventoryPromptLines, awayMachines, awayHoldFor, planAwayWrites,
  clampAwayHoldMs, holdStart, INVENTORY_TTL_MS, type MachineListing, type InventorySnapshot,
} from '../../src/core/MomentumHeldAccess.js';
import { projectMomentumStoreSchema, MOMENTUM_AGENT_KEY } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const H = 3_600_000;
const T0 = Date.parse('2026-11-29T08:00:00Z');
let seq = 0;
function rec(type: string, body: Record<string, unknown>, at: number, key = MOMENTUM_AGENT_KEY): MomentumUnionEntry {
  const data = { recordType: type, writerRole: 'server', conversationKey: key, recordKey: `${type}:${++seq}`, op: 'put', hlc: { physical: at, logical: seq, node: 'm' }, body: { conversationKey: key, ...body } };
  const ok = projectMomentumStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never);
  if (!ok) throw new Error(`refused ${type}`);
  return { origin: 'm', data: { ...data, ...(ok as Record<string, unknown>) } };
}

function inv(listings: () => MachineListing[], now: () => number, accessOk = false) {
  let reads = 0;
  const i = new HeldAccessInventory({
    profileListings: async () => { reads++; return listings(); },
    vaultItemNames: async () => [{ source: 'vault', service: 'apple-developer', name: 'apple-totp' }],
    capabilityRegistry: async () => [], accessHeld: async () => (accessOk ? [{ source: 'access', service: 'anthropic', name: 'justin@example.com' }] : null),
  }, { now });
  return { i, reads: () => reads };
}

describe('HeldAccessInventory: one read per pass, 10-minute time-to-live', () => {
  it('reuses the snapshot inside the TTL and reads again after it', async () => {
    let now = T0;
    const { i, reads } = inv(() => [{ machineId: 'm-studio', ok: true, items: [{ source: 'profile', service: 'apple-developer', name: 'justin@example.com' }] }], () => now);
    await i.snapshot(); now += INVENTORY_TTL_MS - 1; await i.snapshot();
    expect(reads()).toBe(1);
    now += 1; await i.snapshot();
    expect(reads()).toBe(2);
  });
  it('masks profile identities, never keeps a value, and marks an unreadable source', async () => {
    const { i } = inv(() => [{ machineId: 'm-studio', ok: true, items: [{ source: 'profile', service: 'apple-developer', name: 'justin@example.com' }] }], () => T0);
    const s = await i.snapshot();
    expect(s.items.find((x) => x.source === 'profile')?.name).toBe('j***@example.com');
    expect(s.couldNotRead).toEqual(['access']);
    expect(maskIdentity('EchoOfDawn')).toBe('E***n');
  });
  it('S7: every identity-like name is masked: a held subscription\'s email, and any name carrying an @', async () => {
    const { i } = inv(() => [{ machineId: 'm-studio', ok: true, items: [] }], () => T0, true);
    const s = await i.snapshot();
    expect(s.items.find((x) => x.source === 'access')?.name).toBe('j***@example.com');
    expect(s.items.find((x) => x.source === 'vault')?.name).toBe('apple-totp'); // a plain item name is kept
    expect(s.items.some((x) => x.name.includes('justin@'))).toBe(false);
  });
  it('an away machine contributes its last-known listing as an aged lead; a never-read one contributes none', async () => {
    let now = T0; let ok = true;
    const { i } = inv(() => [{ machineId: 'm-win', ok, items: ok ? [{ source: 'profile', service: 'microsoft', name: 'pc@example.com' }] : [] }, { machineId: 'm-new', ok: false, items: [], joinedAt: T0 - H }], () => now);
    await i.snapshot();
    ok = false; now += INVENTORY_TTL_MS;
    const s = await i.snapshot();
    const win = s.machines.find((m) => m.machineId === 'm-win')!;
    expect(win).toMatchObject({ ok: false, lead: true, ageMs: INVENTORY_TTL_MS, services: ['microsoft'] });
    expect(s.items.some((x) => x.service === 'microsoft' && x.machineId === 'm-win')).toBe(true);
    expect(s.machines.find((m) => m.machineId === 'm-new')).toMatchObject({ ok: false, lead: false, ageMs: null, services: null, joinedAt: T0 - H });
    expect(inventoryPromptLines(s, s.items)).toMatch(/last-known listing, 10 min old/);
  });
});

describe('relevantItems and the presence digest (§0 Provenance)', () => {
  const snap: InventorySnapshot = { at: T0, machines: [], couldNotRead: [], items: [{ source: 'profile', service: 'apple-developer', name: 'j***@x.com', machineId: 'm' }, { source: 'vault', service: 'stripe', name: 'stripe-key' }] };
  it('keeps the items naming the service (all, capped, when none is named yet)', () => {
    expect(relevantItems(snap, ['Apple-Developer']).map(itemName)).toEqual(['profile:apple-developer:j***@x.com']);
    expect(relevantItems(snap, [])).toHaveLength(2);
  });
  it('the digest is over presence only: unchanged when an item stays, changed when it goes', () => {
    const names = relevantItems(snap, ['apple-developer']).map(itemName);
    const d1 = presenceDigest(names, snap);
    expect(presenceDigest(names, { ...snap, at: T0 + H })).toBe(d1); // read times never count
    expect(presenceDigest(names, { ...snap, items: snap.items.slice(1) })).not.toBe(d1);
  });
});

describe('the away-machine rule (§0 An away machine)', () => {
  const holdMs = clampAwayHoldMs(undefined);
  it('the hold is 6 h by default, clamped to [1, 24 h]', () => {
    expect(holdMs).toBe(6 * H);
    expect(clampAwayHoldMs(0)).toBe(H);
    expect(clampAwayHoldMs(48)).toBe(24 * H);
  });
  it('a machine whose last listing held the service holds the card inside the hold, and not after it', () => {
    const e = [rec('machine-away', { machineId: 'm-win', firstFailedAt: T0, services: ['microsoft'], state: 'away', at: T0 }, T0)];
    const away = awayMachines(e);
    expect(awayHoldFor('microsoft', away, T0 + 6 * H - 1, holdMs)).toEqual({ held: true, machines: ['m-win'], expired: [] });
    expect(awayHoldFor('microsoft', away, T0 + 6 * H, holdMs)).toEqual({ held: false, machines: [], expired: ['m-win'] });
  });
  it('a machine whose last listing held nothing for the service does not hold the card', () => {
    const e = [rec('machine-away', { machineId: 'm-win', firstFailedAt: T0, services: ['microsoft'], state: 'away', at: T0 }, T0)];
    expect(awayHoldFor('apple-developer', awayMachines(e), T0 + H, holdMs).held).toBe(false);
  });
  it('a never-read machine holds every service, its clock starting when it joined the pool', () => {
    const e = [rec('machine-away', { machineId: 'm-new', firstFailedAt: T0, joinedAt: T0 - 5 * H, state: 'away', at: T0 }, T0)];
    const a = awayMachines(e).get('m-new')!;
    expect(holdStart(a)).toBe(T0 - 5 * H);
    expect(awayHoldFor('anything', awayMachines(e), T0 + 59 * 60_000, holdMs).held).toBe(true);
    expect(awayHoldFor('anything', awayMachines(e), T0 + H, holdMs).held).toBe(false);
  });
  it('a machine that is back holds nothing', () => {
    const e = [rec('machine-away', { machineId: 'm-win', firstFailedAt: T0, services: ['microsoft'], state: 'away', at: T0 }, T0), rec('machine-away', { machineId: 'm-win', firstFailedAt: T0, state: 'back', at: T0 + H }, T0 + H)];
    expect(awayHoldFor('microsoft', awayMachines(e), T0 + 2 * H, holdMs).held).toBe(false);
  });
  it('planAwayWrites: a first failure opens an episode; the end of the hold is one reassessment; a readable machine closes it', () => {
    const snapAway: InventorySnapshot = { at: T0, items: [], couldNotRead: [], machines: [{ machineId: 'm-win', ok: false, ageMs: 600_000, lead: true, services: ['microsoft'], joinedAt: null }] };
    const first = planAwayWrites(snapAway, new Map(), T0, holdMs);
    expect(first).toHaveLength(1);
    expect(first[0].body).toMatchObject({ machineId: 'm-win', firstFailedAt: T0, state: 'away', services: ['microsoft'] });
    const e = [rec('machine-away', first[0].body, T0)];
    expect(planAwayWrites(snapAway, awayMachines(e), T0 + H, holdMs)).toEqual([]); // still inside the hold: nothing new
    const end = planAwayWrites(snapAway, awayMachines(e), T0 + 6 * H, holdMs);
    expect(end).toHaveLength(1);
    expect(end[0]).toMatchObject({ reassess: 'm-win', body: { state: 'reassessed' } });
    e.push(rec('machine-away', end[0].body, T0 + 6 * H));
    expect(planAwayWrites(snapAway, awayMachines(e), T0 + 7 * H, holdMs)).toEqual([]); // exactly once
    const back = planAwayWrites({ ...snapAway, machines: [{ ...snapAway.machines[0], ok: true }] }, awayMachines(e), T0 + 8 * H, holdMs);
    expect(back[0].body).toMatchObject({ state: 'back', firstFailedAt: T0 });
  });
});
