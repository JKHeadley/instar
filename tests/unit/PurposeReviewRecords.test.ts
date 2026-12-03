/** Project Momentum S11 records (docs/specs/project-momentum-s11-purpose-review.md §1, §7, §11). */
import { describe, it, expect } from 'vitest';
import {
  validatePurposeBody, purposeKeyOk, pageHash, purposeGateOpen, poolPosture, effectiveMode, readPurposeReviewConfig,
  validatePurposeStateKind, gatedPurposeWrite, highestEpochWins, tiedEpochs, PURPOSE_AGENT_KEY, PURPOSE_RECORD_TYPES,
  PURPOSE_REVIEW_CAPABILITY, PurposeRecordError,
} from '../../src/core/PurposeReviewRecords.js';
import { projectMomentumStoreSchema, WRITERS_BY_TYPE, validateNodeRevision } from '../../src/core/ProjectMomentumRecords.js';

const ctx = (origin?: string) => ({ countDroppedField: () => undefined, countJailReject: () => undefined, ...(origin ? { origin } : {}) });
const KEY = 'telegram:150870';
const envelope = (type: string, conversationKey: string, body: Record<string, unknown>, origin = 'm-studio') => ({ recordType: type, writerRole: 'server', conversationKey, body, recordKey: `${type}:x`, origin });
const reading = (machineId: string) => ({ machineId, readAt: 1, page: 0, pages: 1, prOpener: false, entries: [{ pathHash: 'a'.repeat(64), conversationKey: KEY, head: 'abcdef1', commits: [{ id: 'abcdef1', pushed: false }], truncated: false, leftOut: 0 }], at: 1 });

describe('S11 record validation (§11)', () => {
  it('every S11 type is server-written only', () => {
    for (const t of PURPOSE_RECORD_TYPES) expect(WRITERS_BY_TYPE[t]).toEqual(['server']);
  });

  it('S11 case 102: a lease-claim or worktree reading whose body machine id differs from the entry origin is refused', () => {
    expect(() => validatePurposeBody('lease-claim', { machineId: 'm-laptop', epoch: 12, at: 1 }, 'm-studio')).toThrow(PurposeRecordError);
    expect(validatePurposeBody('lease-claim', { machineId: 'm-studio', epoch: 12, at: 1 }, 'm-studio')).toMatchObject({ machineId: 'm-studio', epoch: 12 });
    // Through the replicated-store schema too (the envelope's origin rides on the context).
    expect(projectMomentumStoreSchema.validate(envelope('purpose-worktree-reading', PURPOSE_AGENT_KEY, reading('m-laptop')), ctx('m-studio'))).toBeNull();
    expect(projectMomentumStoreSchema.validate(envelope('purpose-worktree-reading', PURPOSE_AGENT_KEY, reading('m-studio')), ctx('m-studio'))).not.toBeNull();
  });

  it('S11 case 51 (refusal half): a worktree reading under a project key, or naming another machine, is refused', () => {
    expect(projectMomentumStoreSchema.validate(envelope('purpose-worktree-reading', KEY, reading('m-studio')), ctx('m-studio'))).toBeNull();
    expect(purposeKeyOk('purpose-worktree-reading', PURPOSE_AGENT_KEY)).toBe(true);
    expect(purposeKeyOk('purpose-verdict', PURPOSE_AGENT_KEY)).toBe(false);
    expect(purposeKeyOk('purpose-verdict', KEY)).toBe(true);
  });

  it('S11 case 48 (record half): a body over 64 KB is refused naming the limit; large evidence goes to pages', () => {
    const big = { conversationKey: KEY, slotId: 'daily-20261129', leaseEpoch: 7, verdict: 'aligned', predicates: {}, verdictWhy: 'x', items: [{ ref: 'r', excerpt: 'e'.repeat(70 * 1024) }], coverage: {}, access: { kind: 'all-bearers' }, at: 1 };
    expect(() => validatePurposeBody('purpose-verdict', big)).toThrow(/at most 65536 bytes/);
  });

  it('S11 case 86: one content under two access scopes gives two page hashes, each verified on receipt', () => {
    const open = { kind: 'all-bearers', sources: [KEY] };
    const narrow = { kind: 'restricted', sources: ['app:11111111-1111-1111-1111-111111111111'] };
    const h1 = pageHash('same content', open); const h2 = pageHash('same content', narrow);
    expect(h1).not.toBe(h2);
    expect(validatePurposeBody('purpose-page', { hash: h1, leaseEpoch: 1, access: open, content: 'same content', referencedBy: 'v', at: 1 })).toMatchObject({ hash: h1 });
    // A page claiming the open scope's hash for the narrow scope is refused.
    expect(() => validatePurposeBody('purpose-page', { hash: h1, leaseEpoch: 1, access: narrow, content: 'same content', referencedBy: 'v', at: 1 })).toThrow(/hash/);
  });

  it('only listed fields replicate; a missing required field refuses the record', () => {
    const v = validatePurposeBody('purpose-intake-seen', { machineId: 'm', briefId: 'b1', slotId: 's1', expiresAt: 5, at: 1, extra: 'dropped' }, 'm');
    expect(v).not.toHaveProperty('extra');
    expect(() => validatePurposeBody('purpose-intake-seen', { machineId: 'm', slotId: 's1', expiresAt: 5, at: 1 }, 'm')).toThrow(/briefId/);
  });

  it('the momentum-state record gains the cutover, purpose-timezone and purpose-pool kinds', () => {
    expect(validatePurposeStateKind({ kind: 'purpose-timezone', zone: 'America/Los_Angeles', effectiveFrom: 0 })).toEqual({ kind: 'purpose-timezone', zone: 'America/Los_Angeles', effectiveFrom: 0 });
    expect(validatePurposeStateKind({ kind: 'purpose-pool', size: 'several', effectiveFrom: 9, machineId: 'm1' })).toMatchObject({ size: 'several' });
    expect(validatePurposeStateKind({ kind: 'cutover', mode: 'builtin', at: '2026-11-29T00:00:00Z', lastDailySlot: 'daily-20261128' })).toMatchObject({ mode: 'builtin' });
    expect(() => validatePurposeStateKind({ kind: 'purpose-pool', size: 'many', effectiveFrom: 1 })).toThrow();
    expect(validatePurposeStateKind({ kind: 'heartbeat' })).toBeNull();
  });
});

describe('S11 gate, flag and pool (§1, F5)', () => {
  const machines = [{ machineId: 'a', stateSyncReceive: { [PURPOSE_REVIEW_CAPABILITY]: true } }, { machineId: 'b', stateSyncReceive: { projectMomentum: true } }];
  it('S11 case 87: with one pool machine not advertising the capability the flag has no effect', () => {
    expect(purposeGateOpen({ momentumEnabled: true, builtinEnabled: true }, machines, { machineId: 'a', advertises: true })).toBe(false);
    expect(purposeGateOpen({ momentumEnabled: true, builtinEnabled: true }, [machines[0]], { machineId: 'a', advertises: true })).toBe(true);
    expect(purposeGateOpen({ momentumEnabled: false, builtinEnabled: true }, [machines[0]], { machineId: 'a', advertises: true })).toBe(false);
    expect(purposeGateOpen({ momentumEnabled: true, builtinEnabled: false }, [machines[0]], { machineId: 'a', advertises: true })).toBe(false);
  });
  it('S11 case 87: a node carrying purposeDeliverableId validates, but the gated writer refuses S11 types while closed', () => {
    const n = validateNodeRevision({ conversationKey: KEY, nodeId: 'n1', parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-12-01T00:00:00Z', forecast: 'f', status: 'active', confidence: 'low', dependsOn: [], purposeDeliverableId: 'pd-1' });
    expect(n.purposeDeliverableId).toBe('pd-1');
    const w = gatedPurposeWrite(() => false, () => ({ outcome: 'emitted' }));
    expect(w({ type: 'purpose-brief' })).toEqual({ outcome: 'gated:projectMomentumPurposeReview' });
    expect(w({ type: 'milestone-node' })).toEqual({ outcome: 'emitted' });
  });
  it('S11 case 103: pool size comes from paired machines; several with no shared medium or no pushes is observe-only', () => {
    expect(poolPosture(1, { hasNoSharedMedium: true, pushesOn: false })).toEqual({ size: 'one', mayFinalize: true, reason: null });
    expect(poolPosture(3, { hasNoSharedMedium: true, pushesOn: true })).toEqual({ size: 'several', mayFinalize: false, reason: 'no-shared-medium' });
    expect(poolPosture(2, { hasNoSharedMedium: false, pushesOn: false }).mayFinalize).toBe(false);
    expect(effectiveMode('dispatch', poolPosture(3, { hasNoSharedMedium: true, pushesOn: false }))).toBe('observe');
    // Two paired machines, one unreachable, is still several: reachability is never counted.
    expect(poolPosture(2, { hasNoSharedMedium: false, pushesOn: true }).size).toBe('several');
  });
  it('the config ships dark and observe-first, and the split stays within the hard ceiling', () => {
    const c = readPurposeReviewConfig({});
    expect(c).toMatchObject({ enabled: false, mode: 'observe', dir: null, maxDailyCents: 500, dailyAt: '21:00', windowsAt: ['09:00', '13:00', '17:00'], selfCheckHours: 3 });
    expect(c.split).toEqual({ 'purpose-records': 100, 'purpose-daily': 250, 'purpose-window': 100, 'purpose-self-review': 50 });
    const tight = readPurposeReviewConfig({ projectMomentum: { purposeReview: { llm: { maxDailyCents: 100 } } } });
    expect(Object.values(tight.split).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(100);
  });
});

describe('S11 epochs (§1, §7 Lease claims)', () => {
  it('S11 case 9 (epoch half): the highest epoch per project and slot wins and a lower one is refused', () => {
    const rows = [{ k: 'p', leaseEpoch: 7, v: 'a' }, { k: 'p', leaseEpoch: 8, v: 'b' }, { k: 'p', leaseEpoch: 6, v: 'c' }];
    expect(highestEpochWins(rows, (r) => r.k).get('p')?.v).toBe('b');
  });
  it('S11 case 16 (claims half): two claims for one epoch tie it, and its ordinary records count for neither machine', () => {
    const tied = tiedEpochs([{ machineId: 'a', epoch: 9 }, { machineId: 'b', epoch: 9 }, { machineId: 'a', epoch: 10 }]);
    expect([...tied]).toEqual([9]);
    const rows = [{ k: 'p', leaseEpoch: 9, v: 'tied' }, { k: 'p', leaseEpoch: 8, v: 'older' }];
    expect(highestEpochWins(rows, (r) => r.k, tied).get('p')?.v).toBe('older');
  });
});
