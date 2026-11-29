/**
 * graph-owner-groups-recreate §2.6: start the run on the creator, and read its state.
 *
 *   POST /internal/graph-owner-recreate/run  { manifestHash }  → 202 { started: true } (bearer-authenticated; agent only)
 *   GET  /internal/graph-owner-recreate/run                    → { run, report }
 *
 * The manifest is never taken from the caller: it is read from the trust request the owner approved on the phone,
 * and its proposal hash must equal the stored approval's manifest hash. The plan is the one the intake received.
 * One run at a time in this process; a second start answers 409. Off unless ownerRecreateEnabled is true.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { proofSubject } from '../core/trustJourney/AccountPathService.js';
import { proposalHashOf } from '../core/TrustRaiseGuard.js';
import type { TrustJourneyStore } from '../core/trustJourney/TrustJourneyStore.js';
import type { RecreateManifest } from '../core/GraphOwnerRecreateManifest.js';
import { PLAN_RECEIVED_FILE } from './GraphOwnerRecreatePlanIntake.js';
import { runRecreate, RUN_FILE, type RecreateRunDeps, type RecreateRunReport } from './GraphOwnerRecreateRun.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';

/** The ladder id of the switch; the run's evidence rows carry it (src/data/feature-ladders.json). */
export const RECREATE_FEATURE_ID = 'multiMachine.conversationGraph.ownerRecreateEnabled';
/** Every deliberate refusal in the run and its approval check throws a kebab reason code; anything else is an unexpected failure. */
const REFUSAL_CODE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;

export const REPORT_FILE = path.join('state', 'graph-owner-recreate', 'report.json');

export interface RecreateRunRouteOptions {
  stateDir: string;
  store(): TrustJourneyStore | null;
  /** Built per start, once the owner-change service and graph default exist; null → 503. */
  runDeps(): Omit<RecreateRunDeps, 'record' | 'now'> | null;
  now(): Date;
  log(event: string, detail: Record<string, unknown>): void;
  /** Read-only pre-check before asking the owner: would this device be accepted as the approver? null → 503. */
  approverVerdict?(deviceId: string): { ok: true } | { ok: false; reason: string } | null;
}

function readJson(file: string): unknown {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } // @silent-fallback-ok: absent or unreadable state reads as null on a status read; the run itself refuses on a missing plan
}

/** Resolve the approved manifest from the trust store; never from the request body. */
export function approvedManifest(store: TrustJourneyStore, manifestHash: string): { ok: true; manifest: RecreateManifest } | { ok: false; reason: string } {
  const record = store.recreateApproval(manifestHash);
  if (!record) return { ok: false, reason: 'recreate-approval-missing' };
  const request = store.allRequests().find(r => r.requestId === record.requestId);
  const change = request?.change as { kind?: string; manifest?: RecreateManifest } | undefined;
  if (!change || change.kind !== 'graph-owner-recreate' || !change.manifest) return { ok: false, reason: 'recreate-request-missing' };
  if (proposalHashOf(proofSubject(change as never)) !== manifestHash) return { ok: false, reason: 'recreate-manifest-hash-mismatch' };
  return { ok: true, manifest: change.manifest };
}

export function createRecreateRunRouter(o: RecreateRunRouteOptions): Router {
  const router = Router();
  let running = false;
  router.get('/internal/graph-owner-recreate/run', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ running, run: readJson(path.join(o.stateDir, RUN_FILE)), report: readJson(path.join(o.stateDir, REPORT_FILE)) });
  });
  // Pre-check: lets the agent confirm the owner's phone qualifies before the approval card is sent (spec §2.7).
  router.get('/internal/graph-owner-recreate/approver-check', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId : '';
    if (!deviceId || deviceId.length > 200) { res.status(400).json({ error: 'device-id-required' }); return; }
    const verdict = o.approverVerdict?.(deviceId) ?? null;
    if (!verdict) { res.status(503).json({ error: 'graph-owner-recreate-unavailable' }); return; }
    res.json(verdict);
  });
  router.post('/internal/graph-owner-recreate/run', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const manifestHash = (req.body as { manifestHash?: unknown } | undefined)?.manifestHash;
    if (typeof manifestHash !== 'string' || !/^[0-9a-f]{64}$/.test(manifestHash)) { res.status(400).json({ error: 'manifest-hash-required' }); return; }
    if (running) { res.status(409).json({ error: 'graph-owner-recreate-run-in-progress' }); return; }
    const store = o.store(), deps = o.runDeps();
    if (!store || !deps) { res.status(503).json({ error: 'graph-owner-recreate-unavailable' }); return; }
    const resolved = approvedManifest(store, manifestHash);
    if (!resolved.ok) { res.status(409).json({ error: resolved.reason }); return; }
    const received = readJson(path.join(o.stateDir, PLAN_RECEIVED_FILE)) as { entries?: unknown } | null;
    if (!received || !Array.isArray(received.entries)) { res.status(409).json({ error: 'graph-owner-recreate-plan-missing' }); return; }
    running = true;
    res.status(202).json({ started: true });
    const full: RecreateRunDeps = { ...deps, record: (h) => store.recreateApproval(h), now: o.now };
    void runRecreate(resolved.manifest, manifestHash, Buffer.from(JSON.stringify(received.entries)), full)
      .then((report: RecreateRunReport) => { fs.writeFileSync(path.join(o.stateDir, REPORT_FILE), JSON.stringify({ ok: true, at: o.now().toISOString(), ...report }), { mode: 0o600 }); o.log('graph-owner-recreate-run-closed', { runId: report.runId, recreated: report.recreated, skipped: report.skipped.length }); featureEvidence.record(RECREATE_FEATURE_ID, { kind: 'fired', reason: 'run-closed', context: { recreated: report.recreated, skipped: report.skipped.length } }); })
      .catch((err: unknown) => { const reason = err instanceof Error ? err.message : String(err); fs.mkdirSync(path.dirname(path.join(o.stateDir, REPORT_FILE)), { recursive: true }); fs.writeFileSync(path.join(o.stateDir, REPORT_FILE), JSON.stringify({ ok: false, at: o.now().toISOString(), reason }), { mode: 0o600 }); o.log('graph-owner-recreate-run-stopped', { reason }); featureEvidence.record(RECREATE_FEATURE_ID, REFUSAL_CODE_RE.test(reason) ? { kind: 'held', reason: 'run-refused', context: { code: reason } } : { kind: 'error', reason: 'run-failed' }); })
      .finally(() => { running = false; });
  });
  return router;
}
