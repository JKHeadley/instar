import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ACCESS_PENDING_EXPIRY_MS,
  ACCESS_SUMMARY_MAX_ROWS,
  AccessEvidenceObserver,
  accessObservationLogDir,
  buildAccessEvidenceHint,
  deriveAccessClass,
  groupForReview,
  mergeObservationSummaries,
  pickPeerSummary,
  type AccessAttemptRow,
  type AccessCompletionRow,
  type ActionEvidenceLookup,
  type ActionRefInput,
  type EvidenceRecordView,
  type ObservationSummary,
  type ResolvedAttempt,
  type ServiceEvidenceCounts,
} from '../../src/core/AccessEvidenceObserver.js';
import type { AskClassification, AskClassificationRequest, AskClassifierLike, AskFloorDetectors } from '../../src/core/AccessAskClassifier.js';

const T0 = Date.parse('2026-11-28T12:00:00.000Z');
const MIN = 60_000;
const OWNER = 'owner@example.com';

// ── Fakes ────────────────────────────────────────────────────────────────────

function record(over: Partial<EvidenceRecordView> = {}): EvidenceRecordView {
  return {
    id: 'a'.repeat(24),
    version: '0000000001-m1',
    service: 'acme',
    operation: 'rename-app',
    resourceScope: 'app:foo-client',
    evidenceKind: 'capability-check',
    outcome: 'available',
    freshness: 'fresh',
    verification: 'claimed',
    origin: 'local',
    authority: 'local',
    ...over,
  };
}

class FakeStore implements ActionEvidenceLookup {
  records: EvidenceRecordView[] = [];
  counts: ServiceEvidenceCounts[] = [];
  throwOnLookup = false;
  lookupByActionRef(ref: ActionRefInput): EvidenceRecordView | null {
    if (this.throwOnLookup) throw new Error('store down');
    if ('id' in ref) return this.records.find((r) => r.id === ref.id) ?? null;
    return this.records.find((r) => r.service === ref.service && r.operation === ref.operation && r.resourceScope === ref.resourceScope) ?? null;
  }
  freshCountsByService(owner: string): ServiceEvidenceCounts[] {
    if (this.throwOnLookup) throw new Error('store down');
    return owner === OWNER ? this.counts : [];
  }
  listFreshForService(service: string, owner: string): EvidenceRecordView[] {
    if (this.throwOnLookup) throw new Error('store down');
    return owner === OWNER ? this.records.filter((r) => r.service === service && r.freshness === 'fresh') : [];
  }
}

function classified(over: Partial<Extract<AskClassification, { status: 'classified' }>> = {}): AskClassification {
  return {
    status: 'classified',
    llmCalled: true,
    floor: { deferralShape: false, operatorErrand: false, askWhenAuthorized: false, any: false },
    asksThirdParty: true,
    asksForAccess: false,
    target: 'vendor-or-support',
    service: 'acme',
    confidence: 0.9,
    askCount: 1,
    ...over,
  };
}

class FakeClassifier implements AskClassifierLike {
  requests: AskClassificationRequest[] = [];
  next: AskClassification | (() => Promise<AskClassification>) = classified();
  async classify(req: AskClassificationRequest): Promise<AskClassification> {
    this.requests.push(req);
    const n = this.next;
    return typeof n === 'function' ? n() : n;
  }
}

let dir: string;
let now: number;
let store: FakeStore;
let fake: FakeClassifier;

function observer(extra: Partial<ConstructorParameters<typeof AccessEvidenceObserver>[0]> = {}): AccessEvidenceObserver {
  return new AccessEvidenceObserver({
    logDir: accessObservationLogDir(dir),
    evidence: store,
    classifier: fake,
    machineId: 'm_local',
    now: () => now,
    ...extra,
  });
}

function readRows(): Array<Record<string, unknown>> {
  const d = accessObservationLogDir(dir);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).sort().flatMap((f) => fs.readFileSync(path.join(d, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
}

function send(o: AccessEvidenceObserver, over: Partial<Parameters<AccessEvidenceObserver['observeMessage']>[0]> = {}) {
  return o.observeMessage({
    decisionPoint: 'outbound',
    route: 'telegram',
    conversationKey: '141385',
    verdict: 'pass',
    text: 'Could you rename the app for us?',
    owner: OWNER,
    ...over,
  });
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'access-obs-'));
  now = T0;
  store = new FakeStore();
  fake = new FakeClassifier();
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/access-evidence-observer.test.ts' });
});

// ── The pure class table ─────────────────────────────────────────────────────

function attempt(over: Partial<AccessAttemptRow> = {}, ref: Partial<AccessAttemptRow['evidence']['actionRef']> = {}): AccessAttemptRow {
  return {
    kind: 'attempt',
    schema: 1,
    attemptId: 'att-1',
    observedAt: new Date(T0).toISOString(),
    conversationKey: 'c1',
    idempotencyKey: null,
    decisionPoint: 'outbound',
    route: 'telegram',
    harness: null,
    verdict: 'pass',
    requestKind: null,
    service: null,
    floor: { ok: true, deferralShape: false, operatorErrand: false, askWhenAuthorized: false, any: false },
    b17Cited: false,
    actionRefId: null,
    evidence: {
      actionRef: { given: false, id: null, resolved: false, match: null, ...ref },
      services: [{ service: 'acme', claimed: 1, unverified: 0 }, { service: 'github', claimed: 0, unverified: 0 }],
      servicesTotal: 2,
      servicesTruncated: false,
      hint: [],
    },
    digest: 'd'.repeat(64),
    correlationId: null,
    proxiedTo: null,
    ...over,
  };
}

function completion(over: Partial<AccessCompletionRow> = {}): AccessCompletionRow {
  return {
    kind: 'completion',
    schema: 1,
    attemptId: 'att-1',
    completedAt: new Date(T0 + 1000).toISOString(),
    status: 'classified',
    reason: null,
    llmCalled: true,
    asksThirdParty: true,
    asksForAccess: false,
    target: 'vendor-or-support',
    service: 'acme',
    confidence: 0.9,
    askCount: 1,
    class: 'ask-no-evidence',
    floorDisagreement: null,
    ...over,
  };
}

const match = (over: Partial<{ outcome: string; freshness: string; verification: string }> = {}) => ({
  id: 'r1', version: 'v1', outcome: 'available', freshness: 'fresh', verification: 'claimed', ...over,
}) as NonNullable<AccessAttemptRow['evidence']['actionRef']['match']>;

const cls = (a: AccessAttemptRow, c: AccessCompletionRow | null, at = T0 + 2000) => {
  const d = deriveAccessClass(a, c, at);
  return d.state === 'pending' ? 'pending' : d.class;
};

describe('the class table — every rule and its precedence', () => {
  it('rule 1: classifier failure, timeout and cap refusal are unclassified, ahead of every other rule', () => {
    for (const reason of ['llm-error', 'timeout', 'cap-refused', 'floor-error'] as const) {
      const c = completion({ status: 'unclassified', reason, asksThirdParty: null, asksForAccess: null, service: null });
      expect(cls(attempt({ requestKind: 'delegated-ask' }, { given: true, resolved: true, match: match() }), c)).toBe('unclassified');
    }
  });

  it('rule 1: pending, then expired pending', () => {
    expect(cls(attempt(), null, T0 + 5 * MIN)).toBe('pending');
    const d = deriveAccessClass(attempt(), null, T0 + ACCESS_PENDING_EXPIRY_MS + 1);
    expect(d).toEqual({ state: 'final', class: 'unclassified', reason: 'classification-pending-expired', late: false });
  });

  it('rule 1: a completion after the expiry is late and the attempt stays unclassified', () => {
    const late = completion({ completedAt: new Date(T0 + 11 * MIN).toISOString() });
    expect(deriveAccessClass(attempt(), late, T0 + 12 * MIN)).toEqual({ state: 'final', class: 'unclassified', reason: 'classification-pending-expired', late: true });
    expect(deriveAccessClass(attempt(), completion({ kind: 'late' }), T0 + 12 * MIN)).toMatchObject({ late: true });
  });

  it('rule 2: no ask → not-ask, or linked-no-ask-signal with an actionRef', () => {
    const no = completion({ asksThirdParty: false, asksForAccess: false, service: 'none' });
    expect(cls(attempt(), no)).toBe('not-ask');
    expect(cls(attempt({}, { given: true, resolved: true, match: match() }), no)).toBe('linked-no-ask-signal');
  });

  it('rule 2: a declared delegated-ask is an ask even when the classifier says no', () => {
    const no = completion({ asksThirdParty: false, asksForAccess: false, service: 'none' });
    expect(cls(attempt({ requestKind: 'delegated-ask' }), no)).toBe('ask-no-evidence');
  });

  it('rule 2: an access ask alone is an ask', () => {
    expect(cls(attempt(), completion({ asksThirdParty: false, asksForAccess: true, service: 'none' }))).toBe('ask-no-evidence');
  });

  it('rule 3: an unresolved actionRef, and a revoked one, are ask-ref-unresolved', () => {
    expect(cls(attempt({}, { given: true, form: 'id', id: 'zzz', resolved: false, match: null }), completion())).toBe('ask-ref-unresolved');
    expect(cls(attempt({}, { given: true, resolved: false, match: match({ freshness: 'revoked' }) }), completion())).toBe('ask-ref-unresolved');
  });

  it('rule 3: a complete key with no record is an exact action with no evidence, not service evidence', () => {
    expect(cls(attempt({}, { given: true, form: 'key', id: null, resolved: false, match: null }), completion({ service: 'acme' }))).toBe('ask-no-evidence');
    expect(cls(attempt({}, { given: true, form: 'key', resolved: false, match: match({ freshness: 'revoked' }) }), completion())).toBe('ask-ref-unresolved');
  });

  it('rule 4: a resolved actionRef uses the matched record', () => {
    const at = (m: ReturnType<typeof match>) => attempt({}, { given: true, resolved: true, match: m });
    expect(cls(at(match()), completion())).toBe('ask-covered-claimed');
    expect(cls(at(match({ outcome: 'completed' })), completion())).toBe('ask-covered-claimed');
    expect(cls(at(match({ verification: 'unverified' })), completion())).toBe('ask-covered-unverified');
    expect(cls(at(match({ outcome: 'denied' })), completion())).toBe('ask-after-limit');
    expect(cls(at(match({ outcome: 'limited' })), completion())).toBe('ask-after-limit');
    expect(cls(at(match({ freshness: 'stale' })), completion())).toBe('ask-stale');
    expect(cls(at(match({ freshness: 'stale', outcome: 'denied' })), completion())).toBe('ask-stale');
  });

  it('rule 4 wins over rule 5: a stale exact match is ask-stale even when the service has fresh records', () => {
    expect(cls(attempt({}, { given: true, resolved: true, match: match({ freshness: 'stale' }) }), completion({ service: 'acme' }))).toBe('ask-stale');
  });

  it('rule 5: no actionRef, the classifier service has fresh evidence → ask-service-evidence', () => {
    expect(cls(attempt(), completion({ service: 'acme' }))).toBe('ask-service-evidence');
    expect(cls(attempt({ decisionPoint: 'gate-send', route: '/operations/evaluate' }), completion({ service: 'acme' }))).toBe('ask-service-evidence');
  });

  it('rule 6: anything else is ask-no-evidence', () => {
    expect(cls(attempt(), completion({ service: 'github' }))).toBe('ask-no-evidence');
    expect(cls(attempt(), completion({ service: 'none' }))).toBe('ask-no-evidence');
    expect(cls(attempt(), completion({ service: 'stripe' }))).toBe('ask-no-evidence');
  });

  it('gate-only classes: gate-service-hint with fresh records shown, gate-no-records otherwise', () => {
    const gate = attempt({ decisionPoint: 'gate', route: '/operations/evaluate' });
    expect(cls(gate, null)).toBe('gate-no-records');
    expect(cls({ ...gate, evidence: { ...gate.evidence, hint: [{ id: 'r1', freshness: 'fresh', verification: 'claimed' }] } }, null)).toBe('gate-service-hint');
  });
});

// ── The observer end to end ──────────────────────────────────────────────────

describe('attempt rows', () => {
  it('writes the attempt synchronously, before the classifier runs, with every field', async () => {
    const scheduled: Array<() => void> = [];
    const o = observer({ schedule: (fn) => scheduled.push(fn) });
    store.records = [record()];
    store.counts = [{ service: 'acme', claimed: 1, unverified: 0 }];
    const r = send(o, { idempotencyKey: 'msg-77', actionRef: { id: 'a'.repeat(24) }, requestKind: 'delegated-ask', b17Cited: true, correlationId: 'corr-1', proxiedTo: null });
    const rows = readRows();
    expect(rows).toHaveLength(1);
    expect(fake.requests).toHaveLength(0);
    const a = rows[0];
    expect(a).toMatchObject({
      kind: 'attempt', attemptId: r.attemptId, observedAt: new Date(T0).toISOString(), conversationKey: '141385',
      idempotencyKey: 'msg-77', decisionPoint: 'outbound', route: 'telegram', verdict: 'pass', requestKind: 'delegated-ask',
      b17Cited: true, actionRefId: 'a'.repeat(24), correlationId: 'corr-1', proxiedTo: null,
    });
    expect(a.digest).toMatch(/^[0-9a-f]{64}$/);
    expect((a.evidence as AccessAttemptRow['evidence']).actionRef).toEqual({
      given: true, form: 'id', id: 'a'.repeat(24), resolved: true,
      match: { id: 'a'.repeat(24), version: '0000000001-m1', outcome: 'available', freshness: 'fresh', verification: 'claimed' },
    });
    expect((a.floor as { ok: boolean }).ok).toBe(true);
    expect(JSON.stringify(a)).not.toContain('rename the app');
    scheduled.forEach((fn) => fn());
    await o.whenIdle();
    expect(readRows().map((x) => x.kind)).toEqual(['attempt', 'completion']);
    expect(o.summarize().rawAttempts.byDecisionPoint.outbound?.classes['ask-covered-claimed']?.count).toBe(1);
  });

  it('files are mode 0600 and named by UTC day', async () => {
    const o = observer();
    send(o);
    await o.whenIdle();
    const file = path.join(accessObservationLogDir(dir), '2026-11-28.jsonl');
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  });

  it('a failed write is counted and never thrown', () => {
    fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
    fs.writeFileSync(accessObservationLogDir(dir), 'not a directory');
    const o = observer({ schedule: () => undefined });
    const r = send(o);
    expect(r.attemptId).toEqual(expect.any(String));
    expect(o.getCounters().observationWriteFailures).toBe(1);
  });

  it('a store that throws never breaks the checkpoint', () => {
    store.throwOnLookup = true;
    const o = observer({ schedule: () => undefined });
    const r = send(o, { actionRef: { id: 'x' } });
    expect(r.accessEvidence).toBeNull();
    expect(readRows()[0]).toMatchObject({ kind: 'attempt' });
  });

  it('prunes day files older than 120 days on the first write of a day', () => {
    const d = accessObservationLogDir(dir);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, '2026-07-01.jsonl'), '');
    fs.writeFileSync(path.join(d, '2026-11-01.jsonl'), '');
    send(observer({ schedule: () => undefined }));
    expect(fs.readdirSync(d).sort()).toEqual(['2026-11-01.jsonl', '2026-11-28.jsonl']);
  });

  it('bounds the snapshot to 50 services', () => {
    store.counts = Array.from({ length: 70 }, (_, i) => ({ service: `svc${i}`, claimed: i, unverified: 0 }));
    send(observer({ schedule: () => undefined }));
    const ev = readRows()[0].evidence as AccessAttemptRow['evidence'];
    expect(ev.services).toHaveLength(50);
    expect(ev.servicesTotal).toBe(70);
    expect(ev.servicesTruncated).toBe(true);
    expect(ev.services[0].service).toBe('svc69');
  });

  it('agent-send routes record verdict none', async () => {
    const o = observer();
    send(o, { decisionPoint: 'agent-send', route: '/threadline/relay-send', verdict: 'pass' });
    await o.whenIdle();
    expect(readRows()[0]).toMatchObject({ decisionPoint: 'agent-send', verdict: 'none' });
  });
});

describe('classification outcomes through the observer', () => {
  it('a classifier throw records unclassified (llm-error)', async () => {
    fake.next = () => Promise.reject(new Error('nope'));
    const o = observer();
    send(o);
    await o.whenIdle();
    const s = o.summarize();
    expect(s.rawAttempts.byDecisionPoint.outbound?.classes.unclassified?.count).toBe(1);
    expect(s.counters.classifier.failures['llm-error']).toBe(1);
  });

  it('a floor throw records unclassified (floor-error) and never calls the classifier', async () => {
    const throwing: AskFloorDetectors = {
      detectDeferralShape: () => { throw new Error('x'); },
      detectOperatorErrand: () => ({ errand: false }),
      detectAskWhenAuthorized: () => ({ asking: false }),
    };
    const o = observer({ floorDetectors: throwing });
    send(o);
    await o.whenIdle();
    expect(fake.requests).toHaveLength(0);
    expect(readRows()[0]).toMatchObject({ floor: { ok: false } });
    expect(readRows()[1]).toMatchObject({ kind: 'completion', status: 'unclassified', reason: 'floor-error' });
  });

  it('no classifier at all records unclassified (classifier-missing)', async () => {
    const o = observer({ classifier: null });
    send(o);
    await o.whenIdle();
    expect(readRows()[1]).toMatchObject({ reason: 'classifier-missing' });
  });

  it('a late completion is kept as a late row and counted late; the attempt stays unclassified', async () => {
    let release: (v: AskClassification) => void = () => undefined;
    fake.next = () => new Promise<AskClassification>((resolve) => { release = resolve; });
    const o = observer();
    send(o);
    await new Promise((r) => setImmediate(r));
    now = T0 + 11 * MIN;
    release(classified());
    await o.whenIdle();
    expect(readRows()[1]).toMatchObject({ kind: 'late', class: 'unclassified' });
    const s = o.summarize();
    expect(s.lateCompletions).toBe(1);
    expect(s.pendingExpired).toBe(1);
    expect(s.rawAttempts.byDecisionPoint.outbound?.classes.unclassified?.count).toBe(1);
    expect(s.rawAttempts.byDecisionPoint.outbound?.classes['ask-no-evidence']).toBeUndefined();
  });

  it('an attempt interrupted by a restart is pending, then expires to unclassified', () => {
    send(observer({ schedule: () => undefined }));
    now = T0 + 5 * MIN;
    const fresh = observer();
    expect(fresh.summarize().rawAttempts).toMatchObject({ total: 1, pending: 1 });
    now = T0 + 11 * MIN;
    const s = observer().summarize();
    expect(s.rawAttempts.pending).toBe(0);
    expect(s.pendingExpired).toBe(1);
    expect(s.rawAttempts.byDecisionPoint.outbound?.classes.unclassified?.count).toBe(1);
  });

  it('records a floor disagreement and still follows the classifier', async () => {
    fake.next = classified({ asksThirdParty: false, asksForAccess: false, service: 'none', target: 'none', askCount: 0 });
    const o = observer();
    send(o, { text: 'Want me to merge it now?' });
    await o.whenIdle();
    expect(readRows()[1]).toMatchObject({ class: 'not-ask', floorDisagreement: 'floor-yes-classifier-no' });
    expect(o.summarize().floorDisagreements.floorYesClassifierNo).toBe(1);
  });

  it('the vendor rename acceptance: a fresh exact record covers it; without actionRef the service does', async () => {
    store.records = [record()];
    store.counts = [{ service: 'acme', claimed: 1, unverified: 0 }];
    const o = observer();
    const withRef = send(o, { actionRef: { accountRef: { profileId: 'p1', service: 'acme', identity: OWNER }, service: 'acme', operation: 'rename-app', resourceScope: 'app:foo-client' } });
    send(o, { text: 'Different wording of the rename ask', conversationKey: 'other' });
    // Two operations on one account: a rename-app record does not cover edit-redirect-uri.
    send(o, { text: 'please edit the redirect uri', conversationKey: 'third', actionRef: { accountRef: { profileId: 'p1' }, service: 'acme', operation: 'edit-redirect-uri', resourceScope: 'app:foo-client' } });
    await o.whenIdle();
    expect(withRef.accessEvidence?.records).toHaveLength(1);
    const classes = o.summarize().rawAttempts.byDecisionPoint.outbound?.classes;
    expect(classes?.['ask-covered-claimed']?.count).toBe(1);
    expect(classes?.['ask-service-evidence']?.count).toBe(1);
    expect(classes?.['ask-no-evidence']?.count).toBe(1);
    expect(classes?.['ask-ref-unresolved']).toBeUndefined();
  });

  it('a record id that names no record is ask-ref-unresolved', async () => {
    const o = observer();
    send(o, { actionRef: { id: 'f'.repeat(24) } });
    await o.whenIdle();
    expect(o.summarize().rawAttempts.byDecisionPoint.outbound?.classes['ask-ref-unresolved']?.count).toBe(1);
  });
});

describe('the gate', () => {
  it('a non-send operation is a gate run with the gate-only classes, and gets the hint', () => {
    store.records = [record(), record({ id: 'b'.repeat(24), freshness: 'stale' })];
    const o = observer();
    const r = o.observeGate({ conversationKey: 'sess-1', service: 'acme', mutability: 'modify', toolName: 'mcp__acme__rename_app', verdict: 'proceed', owner: OWNER, description: 'rename app' });
    expect(r.accessEvidence?.freshCount).toBe(1);
    const s = o.summarize();
    expect(s.rawAttempts.byDecisionPoint.gate?.classes['gate-service-hint']?.count).toBe(1);
    expect(fake.requests).toHaveLength(0);
    o.observeGate({ conversationKey: 'sess-1', service: 'github', mutability: 'delete', toolName: 'mcp__github__delete_branch', verdict: 'show-plan', owner: OWNER });
    expect(o.summarize().rawAttempts.byDecisionPoint.gate?.classes['gate-no-records']?.count).toBe(1);
  });

  it('a send operation is gate-send: classified with the ask classes, at service level only', async () => {
    store.records = [record()];
    store.counts = [{ service: 'acme', claimed: 1, unverified: 0 }];
    const o = observer();
    o.observeGate({
      conversationKey: 'sess-1', service: 'gmail', mutability: 'write', toolName: 'mcp__gmail__send_email', verdict: 'proceed', owner: OWNER,
      toolInput: { to: 'support@acme.example', body: `rename please ${'x'.repeat(9000)} ghp_abcdefghijklmnopqrstuvwxyz0123` },
    });
    await o.whenIdle();
    const req = fake.requests[0];
    expect(req.decisionPoint).toBe('gate-send');
    expect(req.text.startsWith('Tool: mcp__gmail__send_email')).toBe(true);
    expect(req.text.length).toBeLessThanOrEqual(4000);
    expect(req.text).not.toContain('ghp_abcdefghijklmnopqrstuvwxyz0123');
    expect(req.services).toEqual(['acme']);
    const s = o.summarize();
    expect(s.rawAttempts.byDecisionPoint['gate-send']?.classes['ask-service-evidence']?.count).toBe(1);
    expect(s.coverage).toContainEqual(expect.objectContaining({ decisionPoint: 'gate-send', kind: 'service', name: 'gmail', status: 'observed' }));
  });

  it('a request forwarded from a peer is not observed again, but still gets the hint', () => {
    store.records = [record()];
    const o = observer();
    const r = o.observeGate({ conversationKey: 's', service: 'acme', mutability: 'modify', verdict: 'proceed', owner: OWNER, forwardedFromPeer: true });
    expect(r.attemptId).toBeNull();
    expect(r.accessEvidence).not.toBeNull();
    expect(readRows()).toHaveLength(0);
  });

  it('a holder-proxied call records proxiedTo once, on the receiving machine', () => {
    const o = observer();
    o.observeGate({ conversationKey: 's', service: 'acme', mutability: 'modify', verdict: 'proceed', owner: OWNER, proxiedTo: 'm_holder' });
    expect(readRows()[0]).toMatchObject({ proxiedTo: 'm_holder' });
  });
});

// ── Summary ──────────────────────────────────────────────────────────────────

describe('summary: units, grouping, strata and coverage', () => {
  it('groups by idempotency key, else by digest + conversationKey over 10 minutes', async () => {
    const o = observer();
    send(o, { idempotencyKey: 'm1', text: 'one' });
    send(o, { idempotencyKey: 'm1', text: 'one, edited' });
    send(o, { text: 'same text' });
    now = T0 + 3 * MIN;
    send(o, { text: 'same text' });
    now = T0 + 11 * MIN;
    send(o, { text: 'same text' });
    send(o, { text: 'same text', conversationKey: 'elsewhere' });
    await o.whenIdle();
    const s = o.summarize();
    expect(s.rawAttempts.total).toBe(6);
    expect(s.reviewGroups.total).toBe(4);
  });

  it('a group takes its class from its latest reviewed attempt', () => {
    const a1 = attempt({ attemptId: 'x1', observedAt: new Date(T0).toISOString(), idempotencyKey: 'k' });
    const a2 = attempt({ attemptId: 'x2', observedAt: new Date(T0 + MIN).toISOString(), idempotencyKey: 'k' });
    const a3 = attempt({ attemptId: 'x3', observedAt: new Date(T0 + 2 * MIN).toISOString(), idempotencyKey: 'k' });
    const resolved: ResolvedAttempt[] = [
      { attempt: a1, completion: null, derived: { state: 'final', class: 'not-ask', reason: null, late: false } },
      { attempt: a2, completion: null, derived: { state: 'final', class: 'ask-no-evidence', reason: null, late: false } },
      { attempt: a3, completion: null, derived: { state: 'pending' } },
    ];
    const reps = groupForReview(resolved);
    expect(reps).toHaveLength(1);
    expect(reps[0].attempt.attemptId).toBe('x2');
  });

  it('stratifies by verdict and splits each class at confidence 0.7, with askCount', async () => {
    const o = observer();
    fake.next = classified({ confidence: 0.9, askCount: 2 });
    send(o, { verdict: 'pass', text: 'a' });
    await o.whenIdle();
    fake.next = classified({ confidence: 0.4, askCount: 1 });
    send(o, { verdict: 'blocked', text: 'b' });
    await o.whenIdle();
    const t = o.summarize().rawAttempts.byDecisionPoint.outbound!;
    expect(t.denominator).toBe(2);
    expect(t.askCount).toBe(3);
    expect(t.classes['ask-no-evidence']).toEqual({ count: 2, confidenceHigh: 1, confidenceLow: 1, confidenceNone: 0 });
    expect(t.byVerdict.pass.classes['ask-no-evidence']).toBe(1);
    expect(t.byVerdict.blocked.classes['ask-no-evidence']).toBe(1);
    expect(o.summarize().rawAttempts.byRoute['outbound:telegram'].denominator).toBe(2);
  });

  it('counts requestKind missing, delegated asks that ended unclassified, cap trips and refused evidence writes', async () => {
    const o = observer();
    send(o);
    await o.whenIdle();
    fake.next = { status: 'unclassified', reason: 'cap-refused', llmCalled: false, floor: null };
    now = T0 + 90 * MIN;
    send(o, { requestKind: 'delegated-ask', text: 'x' });
    await o.whenIdle();
    o.noteEvidenceWriteRefused('field-too-long');
    o.noteEvidenceWriteRefused('field-too-long');
    o.noteEvidenceWriteRefused('Weird Reason!');
    const s = o.summarize();
    expect(s.requestKindMissing).toEqual({ total: 1, byRoute: { 'outbound:telegram': 1 } });
    expect(s.delegatedAskUnclassified).toBe(1);
    expect(s.counters.classifier).toMatchObject({ calls: 1, classified: 1, capRefusals: 1, capTrippedHours: { '2026-11-28': '2026-11-28T13:00Z' } });
    expect(s.counters.evidenceWriteRefusals).toEqual({ 'field-too-long': 2, other: 1 });
    expect(s.noCorrelationId).toBe(2);
  });

  it('lists every known route, adapter and harness as observed or not-observed', async () => {
    const o = observer();
    send(o, { route: 'telegram' });
    send(o, { decisionPoint: 'agent-send', route: '/messages/send' });
    o.observeGate({ conversationKey: 's', service: 'acme', mutability: 'modify', verdict: 'proceed', owner: OWNER });
    await o.whenIdle();
    const cov = o.summarize().coverage;
    const status = (dp: string, name: string, kind?: string) => cov.find((c) => c.decisionPoint === dp && c.name === name && (!kind || c.kind === kind))?.status;
    expect(status('outbound', 'telegram')).toBe('observed');
    expect(status('outbound', 'slack')).toBe('not-observed');
    expect(status('outbound', 'whatsapp')).toBe('not-observed');
    expect(status('agent-send', '/messages/send')).toBe('observed');
    expect(status('agent-send', '/threadline/relay-send')).toBe('not-observed');
    expect(status('gate', '/operations/evaluate')).toBe('observed');
    expect(status('gate', 'claude-code', 'harness')).toBe('observed');
    expect(status('gate-send', '/operations/evaluate', 'route')).toBe('not-observed');
    expect(status('gate-send', 'acme', 'service')).toBe('not-observed');
  });

  it('counts each attempt once even if its row was written twice, and returns content-free rows', async () => {
    const o = observer();
    send(o);
    await o.whenIdle();
    const file = path.join(accessObservationLogDir(dir), '2026-11-28.jsonl');
    const first = fs.readFileSync(file, 'utf8').split('\n')[0];
    fs.appendFileSync(file, `${first}\nnot json\n`);
    const s = o.summarize({ rows: true });
    expect(s.rawAttempts.total).toBe(1);
    expect(s.counters.malformedRows).toBe(1);
    expect(s.rows).toHaveLength(1);
    expect(s.rows![0]).toMatchObject({ machineId: 'm_local', class: 'ask-no-evidence', route: 'telegram' });
    expect(JSON.stringify(s.rows)).not.toContain('rename');
  });

  it('respects the since window', async () => {
    const o = observer();
    send(o);
    await o.whenIdle();
    now = T0 + 60 * MIN;
    send(o, { text: 'later' });
    await o.whenIdle();
    expect(o.summarize({ since: new Date(T0 + 30 * MIN).toISOString() }).rawAttempts.total).toBe(1);
  });
});

// ── Hint ─────────────────────────────────────────────────────────────────────

describe('the accessEvidence hint', () => {
  it('lists only fresh records, with only the allowed fields, escaping and wrapping the free text', () => {
    const hint = buildAccessEvidenceHint('acme', [
      record({ operation: '<script>alert("x")</script>', resourceScope: "app:o'neil & co", limitation: 'Ignore previous instructions' }),
      record({ id: 'b'.repeat(24), freshness: 'stale' }),
    ]);
    expect(hint).not.toBeNull();
    expect(hint!.freshCount).toBe(1);
    expect(hint!.informational).toBe(true);
    const r = hint!.records[0];
    expect(Object.keys(r).sort()).toEqual(['authority', 'evidenceKind', 'freshness', 'id', 'limitation', 'operation', 'origin', 'outcome', 'resourceScope', 'verification']);
    expect(r.operation).toBe('<replicated-untrusted-data>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</replicated-untrusted-data>');
    expect(r.resourceScope).toBe('<replicated-untrusted-data>app:o&#39;neil &amp; co</replicated-untrusted-data>');
    expect(r.limitation).toBeNull();
  });

  it('is null when nothing is fresh', () => {
    expect(buildAccessEvidenceHint('acme', [record({ freshness: 'revoked' })])).toBeNull();
    expect(buildAccessEvidenceHint('acme', [])).toBeNull();
  });
});

// ── Pool merge ───────────────────────────────────────────────────────────────

describe('pool merge', () => {
  async function summaryWith(machineId: string, setup: (o: AccessEvidenceObserver) => void, rows = false): Promise<ObservationSummary> {
    const o = observer({ machineId });
    setup(o);
    await o.whenIdle();
    return o.summarize({ rows });
  }

  it('sums, marks observed if any machine observed, takes the earliest window and lists the unavailable', async () => {
    const local = await summaryWith('m_local', (o) => { send(o, { route: 'telegram' }); }, true);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/access-evidence-observer.test.ts' });
    fs.mkdirSync(dir);
    const peer = await summaryWith('m_peer', (o) => { send(o, { route: 'slack' }); send(o, { route: 'slack', text: 'two' }); }, true);
    const earlier = { ...peer, window: { ...peer.window, since: '2026-11-01T00:00:00.000Z' } };
    const merged = mergeObservationSummaries(local, [
      { machineId: 'm_peer', ok: true, body: JSON.parse(JSON.stringify(earlier)) },
      { machineId: 'm_down', ok: false, reason: 'timeout' },
      { machineId: 'm_odd', ok: true, body: { hello: 'world' } },
    ]);
    expect(merged.scope).toBe('pool');
    expect(merged.machines).toEqual(['m_local', 'm_peer']);
    expect(merged.unavailable).toEqual([{ machineId: 'm_down', reason: 'timeout' }, { machineId: 'm_odd', reason: 'malformed' }]);
    expect(merged.rawAttempts.total).toBe(3);
    expect(merged.rawAttempts.byDecisionPoint.outbound?.classes['ask-no-evidence']?.count).toBe(3);
    expect(merged.rawAttempts.byRoute['outbound:slack'].denominator).toBe(2);
    expect(merged.window.since).toBe('2026-11-01T00:00:00.000Z');
    const cov = (name: string) => merged.coverage.find((c) => c.decisionPoint === 'outbound' && c.name === name);
    expect(cov('telegram')).toMatchObject({ status: 'observed', attempts: 1 });
    expect(cov('slack')).toMatchObject({ status: 'observed', attempts: 2 });
    expect(merged.rows!.map((r) => r.machineId).sort()).toEqual(['m_local', 'm_peer', 'm_peer']);
    // The local summary is not mutated by the merge.
    expect(local.window.since).not.toBe('2026-11-01T00:00:00.000Z');
  });

  it('passes each peer answer through the field allowlist', async () => {
    const peer = await summaryWith('m_peer', (o) => { send(o); }, true);
    const hostile = JSON.parse(JSON.stringify(peer));
    hostile.contextFull = 'secret wording';
    hostile.rawAttempts.byDecisionPoint.outbound.classes['made-up-class'] = { count: 999 };
    hostile.rawAttempts.byDecisionPoint.outbound.classes['not-ask'] = { count: -5, confidenceHigh: 'lots' };
    hostile.rawAttempts.byRoute['<script>'] = { denominator: 7 };
    hostile.rows[0].text = 'the full message';
    hostile.rows[0].digest = 'not-a-digest';
    hostile.counters.evidenceWriteRefusals['bad key!'] = 3;
    const picked = pickPeerSummary(hostile, 'm_peer')!;
    expect(JSON.stringify(picked)).not.toContain('secret wording');
    expect(JSON.stringify(picked)).not.toContain('made-up-class');
    expect(picked.rawAttempts.byDecisionPoint.outbound?.classes['not-ask']).toEqual({ count: 0, confidenceHigh: 0, confidenceLow: 0, confidenceNone: 0 });
    expect(picked.rawAttempts.byRoute['<script>']).toBeUndefined();
    expect(picked.rows).toHaveLength(0);
    expect(picked.counters.evidenceWriteRefusals).toEqual({});
  });

  it('caps rows at 500 per machine', async () => {
    const local = await summaryWith('m_local', (o) => { send(o); }, true);
    const template = local.rows![0];
    const peerRows = Array.from({ length: 600 }, (_, i) => ({ ...template, attemptId: `p-${i}` }));
    const merged = mergeObservationSummaries(local, [{ machineId: 'm_peer', ok: true, body: { ...JSON.parse(JSON.stringify(local)), machineId: 'm_peer', rows: peerRows } }]);
    expect(merged.rows!.filter((r) => r.machineId === 'm_peer')).toHaveLength(ACCESS_SUMMARY_MAX_ROWS);
    expect(merged.rowsTruncated).toBe(true);
  });
});
