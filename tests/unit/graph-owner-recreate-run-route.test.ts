import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { describe, it, expect, beforeEach } from 'vitest';
import { proofSubject } from '../../src/core/trustJourney/AccountPathService.js';
import { proposalHashOf } from '../../src/core/TrustRaiseGuard.js';
import { approvedManifest, createRecreateRunRouter, RECREATE_FEATURE_ID } from '../../src/server/GraphOwnerRecreateRunRoute.js';
import { PLAN_RECEIVED_FILE } from '../../src/server/GraphOwnerRecreatePlanIntake.js';
import type { TrustJourneyStore } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { FeatureEvidenceLog, setFeatureEvidenceLog, FEATURE_EVIDENCE_FILE } from '../../src/monitoring/FeatureEvidenceLog.js';

const manifest = { purpose: 'graph-owner-recreate', agentId: 'echo', sourceHash: 'a'.repeat(64), entries: [], creatorMachineId: 'm_creator', members: [{ machineId: 'm_creator', name: 'Studio' }] };
const change = { kind: 'graph-owner-recreate', manifest };
const hash = proposalHashOf(proofSubject(change as never));

function fakeStore(over: { record?: boolean; change?: unknown } = {}): TrustJourneyStore {
  const record = over.record === false ? null : { approvalId: 'ap-1', requestId: 'tr-1', manifestHash: hash };
  return {
    recreateApproval: (h: string) => (record && h === hash ? record : null),
    allRequests: () => [{ requestId: 'tr-1', change: over.change ?? change }],
  } as unknown as TrustJourneyStore;
}

describe('graph-owner-groups-recreate run route', () => {
  let stateDir: string;
  beforeEach(() => { stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-route-')); });

  it('takes the manifest only from the approved trust request, checking its proposal hash', () => {
    expect(approvedManifest(fakeStore(), hash)).toEqual({ ok: true, manifest });
    expect(approvedManifest(fakeStore({ record: false }), hash)).toEqual({ ok: false, reason: 'recreate-approval-missing' });
    expect(approvedManifest(fakeStore({ change: { kind: 'device-approve' } }), hash)).toEqual({ ok: false, reason: 'recreate-request-missing' });
    // a request whose manifest differs from what the owner signed
    expect(approvedManifest(fakeStore({ change: { kind: 'graph-owner-recreate', manifest: { ...manifest, creatorMachineId: 'm_other' } } }), hash))
      .toEqual({ ok: false, reason: 'recreate-manifest-hash-mismatch' });
  });

  const app = (store: TrustJourneyStore | null, deps: unknown) => {
    const a = express(); a.use(express.json());
    a.use(createRecreateRunRouter({ stateDir, store: () => store, runDeps: () => deps as never, now: () => new Date('2026-12-01T10:00:00Z'), log: () => {} }));
    return a;
  };

  it('the approver pre-check answers the verdict, and 503 without the trust reads', async () => {
    const a = express(); a.use(express.json());
    a.use(createRecreateRunRouter({ stateDir, store: () => null, runDeps: () => null, now: () => new Date(), log: () => {},
      approverVerdict: (id) => (id === 'phone' ? { ok: true } : id === 'mac' ? { ok: false, reason: 'recreate-approver-not-phone' } : null) }));
    expect((await request(a).get('/internal/graph-owner-recreate/approver-check?deviceId=phone')).body).toEqual({ ok: true });
    expect((await request(a).get('/internal/graph-owner-recreate/approver-check?deviceId=mac')).body).toEqual({ ok: false, reason: 'recreate-approver-not-phone' });
    expect((await request(a).get('/internal/graph-owner-recreate/approver-check?deviceId=x')).status).toBe(503);
    expect((await request(a).get('/internal/graph-owner-recreate/approver-check')).status).toBe(400);
  });

  it('refuses a bad hash, a missing store or deps, a missing approval, and a missing plan', async () => {
    expect((await request(app(fakeStore(), {})).post('/internal/graph-owner-recreate/run').send({ manifestHash: 'x' })).status).toBe(400);
    expect((await request(app(null, {})).post('/internal/graph-owner-recreate/run').send({ manifestHash: hash })).status).toBe(503);
    expect((await request(app(fakeStore(), null)).post('/internal/graph-owner-recreate/run').send({ manifestHash: hash })).status).toBe(503);
    expect((await request(app(fakeStore({ record: false }), {})).post('/internal/graph-owner-recreate/run').send({ manifestHash: hash })).body).toEqual({ error: 'recreate-approval-missing' });
    expect((await request(app(fakeStore(), {})).post('/internal/graph-owner-recreate/run').send({ manifestHash: hash })).body).toEqual({ error: 'graph-owner-recreate-plan-missing' });
  });

  it('starts once the plan is present, writes a stopped report when the run refuses, and reads state back', async () => {
    const file = path.join(stateDir, PLAN_RECEIVED_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ entries: [] }));
    // deps whose approval re-verification fails at once: the run must stop and record why, starting nothing
    const deps = { device: () => null, currentAcceptance: () => null, acceptanceHistory: () => [], deviceApproval: () => null };
    const evidenceHome = fs.mkdtempSync(path.join(os.tmpdir(), 'run-route-evidence-'));
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: evidenceHome, machine: 'm', instarVersion: '0' }));
    try {
    const a = app(fakeStore(), deps);
    expect((await request(a).post('/internal/graph-owner-recreate/run').send({ manifestHash: hash })).status).toBe(202);
    for (let i = 0; i < 50 && !(await request(a).get('/internal/graph-owner-recreate/run')).body.report; i++) await new Promise(r => setTimeout(r, 10));
    const state = (await request(a).get('/internal/graph-owner-recreate/run')).body;
    expect(state.running).toBe(false);
    expect(state.report.ok).toBe(false);
    expect(state.run).toBeNull();
    // a refused run leaves one held row (not harm) for its ladder entry, and nothing else
    const rows = fs.readFileSync(path.join(evidenceHome, FEATURE_EVIDENCE_FILE), 'utf-8').trim().split('\n').map(l => JSON.parse(l));
    expect(rows.map(r => [r.featureId, r.kind, r.reason])).toEqual([[RECREATE_FEATURE_ID, 'held', 'run-refused']]);
    expect(rows[0].context.code).toMatch(/^[a-z0-9-]+$/);
    } finally {
      setFeatureEvidenceLog(null);
    }
  });
});
