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
