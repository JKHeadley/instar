import { describe, it, expect } from 'vitest';
import {
  validateNodeRevision,
  validateWait,
  acceptanceHash,
  momentumRecordKey,
  projectMomentumStoreSchema,
  buildMomentumRecordData,
  projectMomentumEnabled,
  MomentumValidationError,
  WRITERS_BY_TYPE,
  SESSION_WRITABLE_TYPES,
  PROJECT_MOMENTUM_KIND_REGISTRATION,
  S12_RECORD_TYPES,
  isS12RecordType,
  PROJECT_MOMENTUM_S12_CAPABILITY,
  s12GateOpen,
  gatedMomentumWrite,
  validateWaitJudgmentBody,
  validateWaitJudgmentAnswers,
  validateOwnerAction,
  validateAgentFixable,
  validateS12Body,
  S12_ANSWER_CAPS,
} from '../../src/core/ProjectMomentumRecords.js';

const KEY = 'telegram:150870';

function node(over: Record<string, unknown> = {}) {
  return {
    conversationKey: KEY,
    nodeId: 'n1',
    parentId: null,
    title: 'Prove the Mac path',
    result: 'A new agent replies on the Mac',
    check: { type: 'pr-merged', spec: '4100' },
    target: '2026-11-29T19:00:00Z',
    forecast: 'Nov 29, 1 p.m., if the console clears',
    status: 'active',
    confidence: 'medium',
    dependsOn: [],
    ...over,
  };
}

function wait(over: Record<string, unknown> = {}) {
  return {
    conversationKey: KEY,
    waitId: 'w1',
    objective: 'Run the Windows walkthrough',
    accountableParty: 'shared-resource',
    reason: 'internal-turn',
    holds: ['n1'],
    evidence: [{ type: 'test-slot', ref: 'booking-77' }],
    reviewDeadline: '2026-11-29T20:00:00Z',
    ...over,
  };
}

const ctx = { countDroppedField: () => {}, countJailReject: () => {} };

describe('ProjectMomentumRecords — reserved wait ids', () => {
  it('refuses a written wait under a synthetic id (dep. or idle.), which would shadow the ruling', () => {
    expect(() => validateWait(wait({ waitId: 'dep.0123456789ab' }))).toThrow(/reserved/);
    expect(() => validateWait(wait({ waitId: 'idle.0123456789ab' }))).toThrow(/reserved/);
    expect(validateWait(wait({ waitId: 'w.dep' })).waitId).toBe('w.dep');
  });
});

describe('ProjectMomentumRecords — node validation', () => {
  it('accepts a well-formed node revision', () => {
    const n = validateNodeRevision(node());
    expect(n.nodeId).toBe('n1');
    expect(n.check.type).toBe('pr-merged');
  });

  it('refuses a session writing status done (derived, §3.1)', () => {
    expect(() => validateNodeRevision(node({ status: 'done' }))).toThrow(/done is derived/);
  });

  it('refuses a session writing checkAccepted (derived, §3.1)', () => {
    expect(() => validateNodeRevision(node({ checkAccepted: true }))).toThrow(/checkAccepted/);
  });

  it('refuses an over-cap title and names the limit instead of truncating', () => {
    try {
      validateNodeRevision(node({ title: 'x'.repeat(201) }));
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(MomentumValidationError);
      expect((e as MomentumValidationError).limit).toBe('at most 200 characters');
    }
  });

  it('requires an artifact for a command check (§5.2)', () => {
    expect(() => validateNodeRevision(node({ check: { type: 'command', spec: 'npm test -- tests/unit/a.test.ts' } }))).toThrow(/artifact/);
    expect(validateNodeRevision(node({ check: { type: 'command', spec: 'npx vitest run tests/unit/a.test.ts', artifact: 'tests/unit/a.test.ts' } })).check.artifact).toBe('tests/unit/a.test.ts');
  });

  it('refuses a self-dependency and a self-parent', () => {
    expect(() => validateNodeRevision(node({ dependsOn: ['n1'] }))).toThrow(/depend on itself/);
    expect(() => validateNodeRevision(node({ parentId: 'n1' }))).toThrow(/own parent/);
  });

  it('refuses an invalid conversation key', () => {
    expect(() => validateNodeRevision(node({ conversationKey: 'bogus' }))).toThrow(/conversationKey/);
  });
});

describe('ProjectMomentumRecords — wait validation', () => {
  it('accepts a wait with typed evidence', () => {
    expect(validateWait(wait()).evidence[0].type).toBe('test-slot');
  });

  it('refuses an evidence type outside the closed list (§4.1)', () => {
    expect(() => validateWait(wait({ evidence: [{ type: 'url', ref: 'http://127.0.0.1/' }] }))).toThrow(/evidence\[0\]\.type/);
  });

  it('accepts a note-only wait (marked unverifiable later, never refused for it)', () => {
    expect(validateWait(wait({ evidence: [], note: 'App Store review pending' })).note).toBe('App Store review pending');
  });

  it('accepts a wait with no evidence field at all (note-only)', () => {
    const { evidence: _e, ...noEvidence } = wait({ note: 'vendor email pending' });
    void _e;
    expect(validateWait(noEvidence).evidence).toEqual([]);
  });

  it('refuses a wait that holds no node', () => {
    expect(() => validateWait(wait({ holds: [] }))).toThrow(/holds/);
  });
});

describe('ProjectMomentumRecords — acceptance hash (§5.2)', () => {
  it('changes when the result changes, so an old acceptance cannot certify a new claim', () => {
    const a = validateNodeRevision(node());
    const b = validateNodeRevision(node({ result: 'A different result' }));
    expect(acceptanceHash(a)).not.toBe(acceptanceHash(b));
  });

  it('changes when the check or the done item changes, and is stable otherwise', () => {
    const a = validateNodeRevision(node());
    expect(acceptanceHash(a)).toBe(acceptanceHash(validateNodeRevision(node({ title: 'renamed' }))));
    expect(acceptanceHash(a)).not.toBe(acceptanceHash(validateNodeRevision(node({ check: { type: 'ci-green', spec: '4100' } }))));
    expect(acceptanceHash(a)).not.toBe(acceptanceHash(validateNodeRevision(node({ doneItemId: 'd2' }))));
  });
});

describe('ProjectMomentumRecords — envelope schema', () => {
  const base = (over: Record<string, unknown> = {}) => ({
    recordType: 'milestone-node',
    writerRole: 'project-session',
    conversationKey: KEY,
    body: node(),
    recordKey: momentumRecordKey('milestone-node', KEY, ['n1', 'r1']),
    op: 'put',
    ...over,
  });

  it('accepts a valid replicated node record', () => {
    expect(projectMomentumStoreSchema.validate(base(), ctx)).not.toBeNull();
  });

  it('refuses a session writing a server-only type (§7)', () => {
    for (const type of ['check-result', 'stop-record', 'wake-intent', 'momentum-state'] as const) {
      expect(projectMomentumStoreSchema.validate(base({ recordType: type, recordKey: momentumRecordKey(type, KEY, ['x']), body: {} }), ctx)).toBeNull();
    }
  });

  it('replicates only the validated body, dropping unknown fields', () => {
    const out = projectMomentumStoreSchema.validate(base({ body: { ...node(), acceptanceHash: 'forged', runnable: true } }), ctx) as Record<string, unknown>;
    expect(out).not.toBeNull();
    expect((out.body as Record<string, unknown>).acceptanceHash).toBeUndefined();
    expect((out.body as Record<string, unknown>).runnable).toBeUndefined();
  });

  it('accepts a spend block only under the agent-wide key, with a strict body', () => {
    const spend = { day: '2026-11-29', blockId: 'b-1', holder: 'm1', component: 'momentum-wait-check', reservedCents: 10, usedCents: null, settled: false };
    const rec = (over: Record<string, unknown> = {}) => ({ recordType: 'momentum-spend', writerRole: 'server', conversationKey: 'momentum:spend', recordKey: 'momentum-spend:2026-11-29:b-1', op: 'put', body: spend, ...over });
    expect(projectMomentumStoreSchema.validate(rec(), ctx)).not.toBeNull();
    expect(projectMomentumStoreSchema.validate(rec({ conversationKey: KEY }), ctx)).toBeNull();
    expect(projectMomentumStoreSchema.validate(rec({ body: { ...spend, reservedCents: -1 } }), ctx)).toBeNull();
    expect(projectMomentumStoreSchema.validate(rec({ body: { ...spend, component: 'other' } }), ctx)).toBeNull();
    expect(((projectMomentumStoreSchema.validate(rec({ body: { ...spend, extra: 1 } }), ctx) as Record<string, unknown>).body as Record<string, unknown>).extra).toBeUndefined();
    // and no other type may use the agent-wide key
    expect(projectMomentumStoreSchema.validate(base({ conversationKey: 'momentum:spend', body: node({ conversationKey: undefined as never }) }), ctx)).toBeNull();
  });

  it('validates the S7 heartbeat strictly', () => {
    const env = (body: Record<string, unknown>) => ({ recordType: 'momentum-state', writerRole: 'server', conversationKey: 'momentum:agent', recordKey: 'momentum-state:h', op: 'put', body });
    const ok = projectMomentumStoreSchema.validate(env({ kind: 'heartbeat', at: '2026-11-29T04:00:00.000Z', passComplete: true, machine: 'm1', extra: 1 }), ctx) as Record<string, unknown>;
    expect(ok.body).toEqual({ kind: 'heartbeat', at: '2026-11-29T04:00:00.000Z', passComplete: true, machine: 'm1' });
    expect(projectMomentumStoreSchema.validate(env({ kind: 'heartbeat', at: 'soon', passComplete: true }), ctx)).toBeNull();
    expect(projectMomentumStoreSchema.validate(env({ kind: 'heartbeat', at: '2026-11-29T04:00:00.000Z' }), ctx)).toBeNull();
  });

  it('validates the S6 server records strictly and drops unknown fields', () => {
    const env = (recordType: string, body: Record<string, unknown>) => ({ recordType, writerRole: 'server', conversationKey: KEY, recordKey: `${recordType}:x`, op: 'put', body: { conversationKey: KEY, ...body } });
    const fresh = { at: 1, lastTurnEndAt: 1, verdict: 'stalled', stalledNodes: ['n1'], nextAssessmentAt: 2, fingerprints: { 'pr:1': 'OPEN:a' }, extra: 1 };
    const out = projectMomentumStoreSchema.validate(env('momentum-freshness', fresh), ctx) as Record<string, unknown>;
    expect((out.body as Record<string, unknown>).extra).toBeUndefined();
    expect(projectMomentumStoreSchema.validate(env('momentum-freshness', { ...fresh, at: 'x' }), ctx)).toBeNull();
    const stop = { episodeKey: 'e', idleStartMs: 1, turnEnds: 1, lastTurnEndMs: 1, stalledNodes: [], closedAtMs: null, excerpt: 'x', checkpointRef: null };
    expect(projectMomentumStoreSchema.validate(env('stop-record', stop), ctx)).not.toBeNull();
    expect(projectMomentumStoreSchema.validate(env('stop-record', { ...stop, excerpt: 'x'.repeat(20_000) }), ctx)).toBeNull();
    const w = { id: 'w1', episodeKey: 'e', attempt: 1, mintedAt: 1, checkBackAt: 2, state: 'sent', reason: null };
    expect(projectMomentumStoreSchema.validate(env('wake-intent', w), ctx)).not.toBeNull();
    expect(projectMomentumStoreSchema.validate(env('wake-intent', { ...w, state: 'done' }), ctx)).toBeNull();
    // A session can never write them.
    expect(projectMomentumStoreSchema.validate({ ...env('wake-intent', w), writerRole: 'project-session' }, ctx)).toBeNull();
  });

  it('refuses deletes (compaction is additive, §1)', () => {
    expect(projectMomentumStoreSchema.validate(base({ op: 'delete' }), ctx)).toBeNull();
  });

  it('refuses a body whose conversation key differs from the envelope', () => {
    expect(projectMomentumStoreSchema.validate(base({ body: node({ conversationKey: 'telegram:1' }) }), ctx)).toBeNull();
  });

  it('refuses a replicated node that a route would refuse (status done)', () => {
    expect(projectMomentumStoreSchema.validate(base({ body: node({ status: 'done' }) }), ctx)).toBeNull();
  });

  it('only lets session roles write session-writable types', () => {
    for (const [type, writers] of Object.entries(WRITERS_BY_TYPE)) {
      if (!SESSION_WRITABLE_TYPES.has(type as never) && type !== 'wait-judgment' && type !== 'done-judgment') {
        expect(writers).not.toContain('project-session');
      }
    }
  });

  it('the builder refuses a writer the type does not allow', () => {
    const build = buildMomentumRecordData({ type: 'stop-record', writerRole: 'project-session', conversationKey: KEY, recordKey: momentumRecordKey('stop-record', KEY, ['e']), body: {} });
    expect(build({ physical: 1, logical: 0, node: 'm' } as never, 'm')).toBeNull();
  });

  it('record keys are deterministic and type-prefixed', () => {
    expect(momentumRecordKey('momentum-wait', KEY, ['w1'])).toBe(momentumRecordKey('momentum-wait', KEY, ['w1']));
    expect(momentumRecordKey('momentum-wait', KEY, ['w1'])).toMatch(/^momentum-wait:[0-9a-f]{40}$/);
  });

  it('registers the right kind and store key', () => {
    expect(PROJECT_MOMENTUM_KIND_REGISTRATION.kind).toBe('project-momentum-record');
    expect(PROJECT_MOMENTUM_KIND_REGISTRATION.store).toBe('projectMomentum');
  });
});

describe('ProjectMomentumRecords — feature switch', () => {
  it('is off unless explicitly true', () => {
    expect(projectMomentumEnabled({})).toBe(false);
    expect(projectMomentumEnabled({ projectMomentum: { enabled: 'true' } })).toBe(false);
    expect(projectMomentumEnabled({ projectMomentum: { enabled: true } })).toBe(true);
  });
});


// ── S12 (docs/specs/project-momentum-s12-states.md §0, Version gate) ──
const L32 = 'c'.repeat(32);
const S12_BODIES: Record<string, Record<string, unknown>> = {
  'owner-card': { cardId: 'momentum-owner:telegram:150870:x', lineage: L32, waitId: 'w1', waitRevision: '1.0.m', service: 'apple-developer', state: 'open', instruction: 'Approve the review on your phone', at: 1 },
  'cos-request': { requestId: 'r1', kind: 'approval', lineage: L32, sendAttempts: 0, state: 'pending', at: 1 },
  'cos-request-ack': { requestId: 'r1', at: 1 },
  'machine-away': { machineId: 'm-laptop', firstFailedAt: 1, at: 1 },
  'resource-registry': { entries: [{ resourceId: 'studio-test-slots', kind: 'test-slot-queue', probes: { 'book-through-queue': 'booking-registered' }, owners: { 'book-through-queue': 'telegram:150871' } }], digest: 'b'.repeat(64), at: 1 },
  'source-probe': { lineage: L32, sourceId: 'pr:4078', slot: 1, outcome: 'failed', at: 1 },
  'fix-episode': { episodeId: 'e1', lineage: L32, fixKind: 'handoff-to-owning-session', resourceId: 'mama-pc', deadline: 2, probe: 'independent-stop-registered', registryDigest: 'b'.repeat(64), affectedNodes: ['n1'], at: 1 },
  'fix-unresolved': { lineage: L32, reason: 'unlisted-resource', at: 1 },
  'remedy-not-started': { lineage: L32, reason: 'cap-reached', at: 1 },
  'fix-wake-delivered': { episodeId: 'e1', at: 1 },
  'handoff-ack': { episodeId: 'e1', at: 1 },
  'owner-reported-done': { cardId: 'c1', lineage: L32, at: 1 },
};
const sctx = { countDroppedField: () => {}, countJailReject: () => {} } as never;
const env = (type: string, writerRole: string, body: Record<string, unknown>) => ({ recordType: type, writerRole, conversationKey: KEY, recordKey: `${type}:k`, op: 'put', body: { conversationKey: KEY, ...body } });

describe('S12 record types: server-only, each with its own body validator', () => {
  it('twelve new types, none session-writable, every one written by the server only', () => {
    expect(S12_RECORD_TYPES).toHaveLength(12);
    for (const t of S12_RECORD_TYPES) {
      expect(WRITERS_BY_TYPE[t]).toEqual(['server']);
      expect(SESSION_WRITABLE_TYPES.has(t)).toBe(false);
      expect(isS12RecordType(t)).toBe(true);
    }
    expect(isS12RecordType('wait-judgment')).toBe(false);
  });
  it('a server write with a valid body is accepted; a session write of the same body is refused', () => {
    for (const t of S12_RECORD_TYPES) {
      expect(projectMomentumStoreSchema.validate(env(t, 'server', S12_BODIES[t]), sctx), t).not.toBeNull();
      expect(projectMomentumStoreSchema.validate(env(t, 'project-session', S12_BODIES[t]), sctx), t).toBeNull();
      expect(projectMomentumStoreSchema.validate(env(t, 'judge', S12_BODIES[t]), sctx), t).toBeNull();
    }
  });
  it('a missing required field or an out-of-list value refuses the record; an unknown field never replicates', () => {
    const { at: _at, ...noAt } = S12_BODIES['source-probe']; void _at;
    expect(() => validateS12Body('source-probe', noAt)).toThrow(MomentumValidationError);
    expect(() => validateS12Body('source-probe', { ...S12_BODIES['source-probe'], outcome: 'maybe' })).toThrow(MomentumValidationError);
    expect(() => validateS12Body('fix-unresolved', { ...S12_BODIES['fix-unresolved'], reason: 'dunno' })).toThrow(MomentumValidationError);
    expect(() => validateS12Body('cos-request', { ...S12_BODIES['cos-request'], sendAttempts: 4 })).toThrow(MomentumValidationError);
    expect(validateS12Body('cos-request', { ...S12_BODIES['cos-request'], sendAttempts: 3 })).toMatchObject({ sendAttempts: 3 });
    expect(() => validateS12Body('resource-registry', { ...S12_BODIES['resource-registry'], entries: [{ resourceId: 'x', kind: 'k', probes: { 'fix-anything': 'p' }, owners: {} }] })).toThrow(MomentumValidationError);
    expect(() => validateS12Body('resource-registry', { ...S12_BODIES['resource-registry'], entries: [{ resourceId: 'x', kind: 'k', probes: {}, owners: { 'book-through-queue': 'echo-studio-turns' } }] })).toThrow(MomentumValidationError); // an owner is a conversation key, never a tmux name
    expect(validateS12Body('handoff-ack', { ...S12_BODIES['handoff-ack'], url: 'https://x' })).not.toHaveProperty('url');
    expect(() => validateS12Body('owner-card', { ...S12_BODIES['owner-card'], instruction: 'x'.repeat(S12_ANSWER_CAPS.instruction + 1) })).toThrow(MomentumValidationError);
    expect(validateS12Body('owner-card', { ...S12_BODIES['owner-card'], instruction: 'x'.repeat(S12_ANSWER_CAPS.instruction) })).toBeTruthy();
  });
});

describe('S12 judge answers on wait-judgment (§0): closed lists and caps, on write and on receive', () => {
  const base = { waitId: 'w1', waitRevision: '1.0.m', dispositions: { n1: 'blocks' }, category: 'external', reason: 'r' };
  it('the owner confirmation is one of confirmed, not-confirmed, couldnt-check', () => {
    for (const v of ['confirmed', 'not-confirmed', 'couldnt-check']) expect(projectMomentumStoreSchema.validate(env('wait-judgment', 'judge', { ...base, ownerConfirm: v }), sctx)).not.toBeNull();
    expect(projectMomentumStoreSchema.validate(env('wait-judgment', 'judge', { ...base, ownerConfirm: 'probably' }), sctx)).toBeNull();
  });
  it('a corrected accountable party only with not-confirmed, and from its list', () => {
    expect(validateWaitJudgmentAnswers({ ownerConfirm: 'not-confirmed', correctedAccountableParty: 'outside-party' }).answers).toEqual({ ownerConfirm: 'not-confirmed', correctedAccountableParty: 'outside-party' });
    expect(() => validateWaitJudgmentAnswers({ ownerConfirm: 'confirmed', correctedAccountableParty: 'outside-party' })).toThrow(MomentumValidationError);
    expect(() => validateWaitJudgmentAnswers({ ownerConfirm: 'not-confirmed', correctedAccountableParty: 'the-intern' })).toThrow(MomentumValidationError);
  });
  it('an owner action only for a confirmed wait; its kind, operation and terms from closed lists; no URL, target or account', () => {
    expect(validateOwnerAction({ kind: 'instruction', service: 'apple-developer', instruction: 'Scan your passport on your phone' })).toEqual({ kind: 'instruction', service: 'apple-developer', instruction: 'Scan your passport on your phone' });
    expect(() => validateOwnerAction({ kind: 'instruction', service: 'apple-developer' })).toThrow(MomentumValidationError); // the one step is required
    expect(() => validateOwnerAction({ kind: 'instruction', service: 'apple-developer', instruction: 'a\nb' })).toThrow(MomentumValidationError);
    expect(validateOwnerAction({ kind: 'approval', service: 'stripe', operation: 'spend', amountCents: 2500 })).toMatchObject({ amountCents: 2500 });
    expect(() => validateOwnerAction({ kind: 'approval', service: 'stripe', operation: 'spend' })).toThrow(MomentumValidationError);
    expect(() => validateOwnerAction({ kind: 'approval', service: 'stripe', operation: 'spend', amountCents: 1.5 })).toThrow(MomentumValidationError);
    expect(validateOwnerAction({ kind: 'approval', service: 'play-console', operation: 'accept-terms', termsRef: 'developer-distribution-agreement-2026' })).toMatchObject({ operation: 'accept-terms' });
    expect(() => validateOwnerAction({ kind: 'approval', service: 'stripe', operation: 'wire-money' })).toThrow(MomentumValidationError);
    expect(() => validateOwnerAction({ kind: 'credential', service: 'stripe', url: 'https://x' })).toThrow(MomentumValidationError);
    expect(() => validateOwnerAction({ kind: 'credential', service: 'stripe', account: 'justin@x' })).toThrow(MomentumValidationError);
    expect(() => validateOwnerAction({ kind: 'credential', service: 'https://stripe.com/login' })).toThrow(MomentumValidationError);
    expect(() => validateWaitJudgmentAnswers({ ownerAction: { kind: 'credential', service: 'stripe' } })).toThrow(MomentumValidationError); // not confirmed
  });
  it('the instruction and fix step are capped at 200 characters', () => {
    expect(validateOwnerAction({ kind: 'instruction', service: 's', instruction: 'x'.repeat(200) }).instruction).toHaveLength(200);
    expect(() => validateOwnerAction({ kind: 'instruction', service: 's', instruction: 'x'.repeat(201) })).toThrow(MomentumValidationError);
    const fix = (fixStep: string) => ({ fixKind: 'handoff-to-owning-session', fixStep, expectedMinutes: 15, securityCategory: 'none' });
    expect(validateAgentFixable(fix('x'.repeat(200)))).toMatchObject({ fixKind: 'handoff-to-owning-session' });
    expect(() => validateAgentFixable(fix('x'.repeat(201)))).toThrow(MomentumValidationError);
  });
  it('agent-fixable: null is a real "no"; fix kind and security category from closed lists; minutes bounded', () => {
    expect(validateAgentFixable(null)).toBeNull();
    const good = { fixKind: 'book-through-queue', fixStep: 'Book the Studio slot through the queue', expectedMinutes: 10, securityCategory: 'none' };
    expect(validateAgentFixable(good)).toEqual(good);
    expect(() => validateAgentFixable({ ...good, fixKind: 'just-do-it' })).toThrow(MomentumValidationError);
    expect(() => validateAgentFixable({ ...good, securityCategory: 'minor' })).toThrow(MomentumValidationError);
    expect(() => validateAgentFixable({ ...good, expectedMinutes: 0 })).toThrow(MomentumValidationError);
    expect(() => validateAgentFixable({ ...good, target: 'mama-pc' })).toThrow(MomentumValidationError);
  });
  it('answers count only from the judge: any answer on a session-written record refuses it', () => {
    expect(projectMomentumStoreSchema.validate(env('wait-judgment', 'project-session', { ...base, selfJudged: true, outageId: 1 }), sctx)).not.toBeNull();
    expect(projectMomentumStoreSchema.validate(env('wait-judgment', 'project-session', { ...base, selfJudged: true, outageId: 1, agentFixable: null }), sctx)).toBeNull();
    expect(() => validateWaitJudgmentBody('project-session', { ...base, ownerConfirm: 'confirmed' })).toThrow(MomentumValidationError);
    expect(validateWaitJudgmentBody('judge', { ...base, ownerConfirm: 'confirmed' })).toMatchObject({ ownerConfirm: 'confirmed' });
  });
  it('only the answer fields are newly checked: base fields and a later build\'s extra fields pass as before (no stalled stream)', () => {
    const wide = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`n${i}`, 'blocks']));
    expect(validateWaitJudgmentBody('judge', { ...base, dispositions: wide })).toMatchObject({ waitId: 'w1' });
    expect(projectMomentumStoreSchema.validate(env('wait-judgment', 'judge', { ...base, waitRevision: 'r'.repeat(400) }), sctx)).not.toBeNull();
    expect(validateWaitJudgmentBody('judge', { ...base, inventory: { digest: 'x' } })).toMatchObject({ inventory: { digest: 'x' } });
  });
  it('the lenient read (the judge-output parser) drops each bad answer and names it', () => {
    expect(validateWaitJudgmentAnswers({ ownerConfirm: 'probably', agentFixable: null }, { lenient: true })).toEqual({ answers: { agentFixable: null }, dropped: ['ownerConfirm'] });
  });
});

describe('S12 version gate', () => {
  const adv = (id: string, s12: boolean | undefined) => ({ machineId: id, stateSyncReceive: s12 === undefined ? undefined : { projectMomentum: true, [PROJECT_MOMENTUM_S12_CAPABILITY]: s12 } });
  it('open only when every pool machine, this one included, advertises the capability', () => {
    expect(s12GateOpen([adv('a', true), adv('b', true)], { machineId: 'a', advertises: true })).toBe(true);
    expect(s12GateOpen([], { machineId: 'a', advertises: true })).toBe(true); // a single machine
    expect(s12GateOpen([adv('a', true), adv('b', false)], { machineId: 'a', advertises: true })).toBe(false);
    expect(s12GateOpen([adv('a', true), adv('b', undefined)], { machineId: 'a', advertises: true })).toBe(false); // an older peer: no advert
    expect(s12GateOpen([adv('a', true), { machineId: 'b', stateSyncReceive: { projectMomentum: true } }], { machineId: 'a', advertises: true })).toBe(false); // parts 1 to 9 advertise only this
    expect(s12GateOpen([adv('a', true)], { machineId: 'a', advertises: false })).toBe(false);
  });
  it('the gated writer re-reads the gate on every S12 write and never touches other types', () => {
    let open = false; const written: string[] = [];
    const write = gatedMomentumWrite(() => open, (r: { type: string }) => { written.push(r.type); return { outcome: 'emitted' }; });
    expect(write({ type: 'source-probe' }).outcome).toBe('gated:projectMomentumS12');
    expect(write({ type: 'wait-judgment' }).outcome).toBe('emitted');
    open = true;
    expect(write({ type: 'source-probe' }).outcome).toBe('emitted');
    const throwing = gatedMomentumWrite(() => { throw new Error('pool'); }, () => ({ outcome: 'emitted' }));
    expect(throwing({ type: 'owner-card' }).outcome).toBe('gated:projectMomentumS12');
    expect(written).toEqual(['wait-judgment', 'source-probe']);
  });
});

// ── S12b (docs/specs/project-momentum-s12-states.md §0, §3) ──
import { validateSessionWait, REMEDY_NODE_PREFIX, validateInventoryProvenance, AGENT_WIDE_S12_TYPES, MOMENTUM_AGENT_KEY as AGENT_KEY, s12bGateOpen, PROJECT_MOMENTUM_S12B_CAPABILITY } from '../../src/core/ProjectMomentumRecords.js';

describe('S12b version gate (B1): an S12a peer advertises projectMomentumS12 only, and refuses S12b shapes', () => {
  const both = { projectMomentum: true, projectMomentumS12: true, [PROJECT_MOMENTUM_S12B_CAPABILITY]: true };
  it('open only when every machine advertises both capabilities, this one included', () => {
    expect(s12bGateOpen([{ machineId: 'a', stateSyncReceive: both }, { machineId: 'b', stateSyncReceive: both }], { machineId: 'a', advertises: true })).toBe(true);
    expect(s12bGateOpen([{ machineId: 'a', stateSyncReceive: both }, { machineId: 'b', stateSyncReceive: { projectMomentum: true, projectMomentumS12: true } }], { machineId: 'a', advertises: true })).toBe(false); // a mixed S12a/S12b pool
    expect(s12bGateOpen([{ machineId: 'b', stateSyncReceive: { [PROJECT_MOMENTUM_S12B_CAPABILITY]: true } }], { machineId: 'a', advertises: true })).toBe(false); // S12b without S12 is not enough
    expect(s12bGateOpen([{ machineId: 'b', stateSyncReceive: null }], { machineId: 'a', advertises: true })).toBe(false);
    expect(s12bGateOpen([], { machineId: 'a', advertises: false })).toBe(false);
    // The S12 gate alone stays open for the same mixed pool (S12a behaviour continues).
    expect(s12GateOpen([{ machineId: 'b', stateSyncReceive: { projectMomentum: true, projectMomentumS12: true } }], { machineId: 'a', advertises: true })).toBe(true);
  });
});

describe('S12b: the reserved remedy prefix (§3 A remedy step)', () => {
  it('a remedy. node id is refused on the session write route (the default) but accepted on receive, so no stream stalls', () => {
    expect(() => validateNodeRevision(node({ nodeId: `${REMEDY_NODE_PREFIX}0123456789abcdef` }))).toThrow(/reserved/);
    const env = { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY, recordKey: 'milestone-node:x', op: 'put', body: node({ nodeId: 'remedy.0123456789abcdef' }) };
    expect(projectMomentumStoreSchema.validate(env, ctx)).toMatchObject({ body: { nodeId: 'remedy.0123456789abcdef' } });
    expect(validateNodeRevision(node({ nodeId: 'remedy.0123456789abcdef' }), { allowReserved: true }).nodeId).toBe('remedy.0123456789abcdef');
    expect(validateNodeRevision(node({ nodeId: 'remedyish' })).nodeId).toBe('remedyish');
  });
});

describe('S12b: resource evidence is accepted from a session only under the version gate (§3)', () => {
  const w = wait({ evidence: [{ type: 'resource', ref: 'windows-pc' }] });
  it('gate open: accepted; gate closed or unreadable: refused, naming the field', () => {
    expect(validateSessionWait(w, { s12GateOpen: () => true }).evidence).toEqual([{ type: 'resource', ref: 'windows-pc' }]);
    expect(() => validateSessionWait(w, { s12GateOpen: () => false })).toThrow(/evidence\[0\]\.type/);
    expect(() => validateSessionWait(w, { s12GateOpen: () => { throw new Error('pool'); } })).toThrow(MomentumValidationError);
  });
  it('other evidence is untouched by the gate', () => {
    expect(validateSessionWait(wait(), { s12GateOpen: () => false }).evidence).toEqual([{ type: 'test-slot', ref: 'booking-77' }]);
  });
});

describe('S12b: the inventory provenance on a judge-written wait-judgment (§0 Provenance)', () => {
  const prov = { items: ['profile:apple-developer:j***@x.com'], digest: 'd'.repeat(64), machines: [{ machineId: 'm-studio', ageMs: null, lead: false }], complete: true, promptVersion: 'momentum-wait-s12b-v1' };
  const base = { waitId: 'w1', waitRevision: '1.0.m', dispositions: { n1: 'blocks' }, category: 'external', reason: 'r' };
  it('the provenance validator is strict; on receive the field passes through like every base field (no stalled stream)', () => {
    expect(validateInventoryProvenance(prov)).toMatchObject({ complete: true });
    expect(validateInventoryProvenance({ ...prov, complete: false, limited: 'aged-leads', heldBy: ['m-win'] })).toMatchObject({ limited: 'aged-leads', heldBy: ['m-win'] });
    expect(() => validateInventoryProvenance({ ...prov, digest: 'nope' })).toThrow(MomentumValidationError);
    expect(() => validateInventoryProvenance({ ...prov, items: ['x'.repeat(201)] })).toThrow(MomentumValidationError);
    expect(() => validateInventoryProvenance({ ...prov, limited: 'some' })).toThrow(MomentumValidationError);
    // Receive: a judge record with any provenance shape (an older or a later build's) is kept; the fold reads it leniently.
    expect(validateWaitJudgmentBody('judge', { ...base, inventory: prov })).toMatchObject({ inventory: prov });
    expect(validateWaitJudgmentBody('judge', { ...base, inventory: { digest: 'nope' } })).toMatchObject({ inventory: { digest: 'nope' } });
  });
});

describe('S12b: agent-wide S12 records and the new optional fields', () => {
  it('the registry and away records may sit under the agent-wide key; no other S12 type may', () => {
    const at = (type: string, body: Record<string, unknown>) => projectMomentumStoreSchema.validate({ recordType: type, writerRole: 'server', conversationKey: AGENT_KEY, recordKey: `${type}:a`, op: 'put', body: { conversationKey: AGENT_KEY, ...body } }, ctx);
    for (const t of AGENT_WIDE_S12_TYPES) expect(at(t, S12_BODIES[t]), t).not.toBeNull();
    expect(at('cos-request', S12_BODIES['cos-request'])).toBeNull();
  });
  it('a security request is marked owner-decision-required; an away record keeps its last listing\'s services; a release wake names its nodes', () => {
    expect(validateS12Body('cos-request', { ...S12_BODIES['cos-request'], kind: 'escalation', cause: 'security-category', ownerDecisionRequired: 'security-trade-off' })).toMatchObject({ ownerDecisionRequired: 'security-trade-off' });
    expect(() => validateS12Body('cos-request', { ...S12_BODIES['cos-request'], ownerDecisionRequired: 'maybe' })).toThrow(MomentumValidationError);
    expect(validateS12Body('machine-away', { ...S12_BODIES['machine-away'], services: ['microsoft'], state: 'away' })).toMatchObject({ services: ['microsoft'] });
    expect(() => validateS12Body('machine-away', { ...S12_BODIES['machine-away'], services: ['https://x'] })).toThrow(MomentumValidationError);
    expect(validateS12Body('fix-wake-delivered', { ...S12_BODIES['fix-wake-delivered'], kind: 'release', nodes: ['n1'], wakeKey: 'release:n1:1' })).toMatchObject({ kind: 'release', nodes: ['n1'] });
    expect(validateS12Body('fix-episode', { ...S12_BODIES['fix-episode'], stage: 'handoff-sent', recipient: 'telegram:2001', handoffAttempts: 1 })).toMatchObject({ stage: 'handoff-sent' });
    expect(() => validateS12Body('fix-episode', { ...S12_BODIES['fix-episode'], recipient: 'echo-stewardship' })).toThrow(MomentumValidationError); // a recipient is a conversation key, never a tmux name
  });
  it('a freshness record keeps at most 8 resource references by id', () => {
    const env = (body: Record<string, unknown>) => ({ recordType: 'momentum-freshness', writerRole: 'server', conversationKey: KEY, recordKey: 'momentum-freshness:x', op: 'put', body: { conversationKey: KEY, at: 1, lastTurnEndAt: 1, verdict: 'stalled', stalledNodes: [], nextAssessmentAt: null, ...body } });
    expect((projectMomentumStoreSchema.validate(env({ resourceRefs: ['windows-pc'] }), ctx) as { body: Record<string, unknown> }).body.resourceRefs).toEqual(['windows-pc']);
    expect(projectMomentumStoreSchema.validate(env({ resourceRefs: Array.from({ length: 9 }, (_, i) => `r${i}`) }), ctx)).toBeNull();
    expect((projectMomentumStoreSchema.validate(env({}), ctx) as { body: Record<string, unknown> }).body).not.toHaveProperty('resourceRefs');
  });
});
