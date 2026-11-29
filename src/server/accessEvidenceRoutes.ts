/**
 * Access evidence routes, slice 1 (docs/specs/access-evidence-observe.md §3).
 * Bearer-authenticated like every route (the router's auth middleware runs first).
 *
 *   POST /access-evidence                       write one record (201: durable in this machine's live store)
 *   GET  /access-evidence?service=&account=&operation=&resource=&id=   the merged local + replica read
 *   POST /access-evidence/:id/revoke {reason}   a tombstone at a new version
 *   GET  /access-evidence/observations/summary?since=&scope=local|pool&rows=0|1
 *
 * With `scope=pool` the summary fans out to each live peer with the bearer token (the
 * GET /decision-quality?scope=pool pattern): the peer-URL credential guard, a per-peer
 * timeout, the observer's field allowlist (pickPeerSummary, rows capped at 500 per machine,
 * inside mergeObservationSummaries) and an `unavailable` list naming every machine that did
 * not answer. When the feature is off every route answers 503 `access-evidence-off`.
 *
 * Also exports the two helpers routes.ts uses at the checkpoints: the informational
 * `accessEvidence` field and the caller's `actionRef` / `requestKind` read from a body.
 * SIGNAL ONLY: nothing here changes a gate or review decision.
 */
import type { Router, Request } from 'express';
import type { ActionEvidenceStore, ActionEvidenceRefusalCode } from '../core/ActionEvidenceStore.js';
import {
  mergeObservationSummaries,
  type AccessEvidenceHint,
  type AccessEvidenceObserver,
  type ActionRefInput,
  type PeerSummaryResult,
} from '../core/AccessEvidenceObserver.js';
import { isPeerUrlAllowedForCredentials, type PeerEndpointKind } from './peerUrlGuard.js';
import { poolPeerFetch, type RopeResultRecorder } from './poolPeerFetch.js';

export const ACCESS_EVIDENCE_OFF = 'access-evidence-off';
const PEER_WAIT_MS = 5_000;
/** The session header every session's curl sends; the name is claimed, never proven. */
export const SESSION_HEADER = 'X-Instar-Session';

export interface AccessEvidenceRouteDeps {
  store: ActionEvidenceStore;
  observer: AccessEvidenceObserver;
  machineId: string | null;
  /** The owner the checkpoints read for (ACCESS_EVIDENCE_ALL_OWNERS on a one-owner agent). */
  owner: () => string;
}

export interface AccessEvidencePoolDeps {
  peers: () => Array<{ machineId: string; url: string; kind: PeerEndpointKind; ropes?: Array<{ url: string; kind: PeerEndpointKind }> }>;
  authToken: () => string | undefined;
  peerUrlAllowlist?: () => string[] | undefined;
  recordRopeResult?: () => RopeResultRecorder | undefined;
  fetchImpl?: typeof fetch;
}

/** The informational field on every checkpoint answer (the hook reads `freshCount` and `service`). */
export interface AccessEvidenceField {
  service: string | null;
  freshCount: number;
  truncated: boolean;
  informational: true;
  records: AccessEvidenceHint['records'];
}

export function accessEvidenceField(hint: AccessEvidenceHint | null, service: string | null): AccessEvidenceField {
  if (hint) return { service: hint.service, freshCount: hint.freshCount, truncated: hint.truncated, informational: true, records: hint.records };
  const s = typeof service === 'string' ? service.trim().toLowerCase() : '';
  return { service: /^[a-z0-9][a-z0-9._-]{0,63}$/.test(s) ? s : null, freshCount: 0, truncated: false, informational: true, records: [] };
}

/** The session name from the request's session header, bounded; null when absent. */
export function sessionNameOf(req: Pick<Request, 'get'>): string | null {
  const raw = typeof req.get === 'function' ? req.get(SESSION_HEADER) : undefined;
  if (typeof raw !== 'string') return null;
  const v = raw.trim();
  return v ? v.slice(0, 256) : null;
}

/**
 * The caller's observe-only fields, top-level or in `metadata` (how the relay scripts send
 * them). A string `actionRef` is a record id; an object is an id or a complete key.
 */
export function readAccessRequestFields(body: unknown): { actionRef: ActionRefInput | null; requestKind: string | null } {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {};
  const meta = b.metadata && typeof b.metadata === 'object' && !Array.isArray(b.metadata) ? b.metadata as Record<string, unknown> : {};
  const rawRef = b.actionRef ?? meta.actionRef;
  const rawKind = b.requestKind ?? meta.requestKind;
  let actionRef: ActionRefInput | null = null;
  if (typeof rawRef === 'string' && rawRef.length > 0 && rawRef.length <= 128) actionRef = { id: rawRef };
  else if (rawRef && typeof rawRef === 'object' && !Array.isArray(rawRef)) {
    const o = rawRef as Record<string, unknown>;
    if (typeof o.id === 'string' && o.id.length > 0 && o.id.length <= 128) actionRef = { id: o.id };
    else if (o.accountRef && typeof o.accountRef === 'object' && typeof o.service === 'string'
      && typeof o.operation === 'string' && typeof o.resourceScope === 'string') {
      actionRef = { accountRef: o.accountRef as Record<string, string>, service: o.service, operation: o.operation, resourceScope: o.resourceScope };
    }
  }
  const requestKind = typeof rawKind === 'string' && /^[a-z-]{1,32}$/.test(rawKind) ? rawKind : null;
  return { actionRef, requestKind };
}

function refusalStatus(code: ActionEvidenceRefusalCode): number {
  switch (code) {
    case 'store-full': return 507;
    case 'stale-version':
    case 'already-revoked': return 409;
    case 'not-found': return 404;
    case 'persist-failed': return 500;
    default: return 400;
  }
}

function str(v: unknown, max = 512): string | undefined {
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : undefined;
}

export function mountAccessEvidenceRoutes(router: Router, get: () => AccessEvidenceRouteDeps | null, pool: AccessEvidencePoolDeps): void {
  const off = (res: import('express').Response) => res.status(503).json({ error: ACCESS_EVIDENCE_OFF });

  router.post('/access-evidence', async (req, res) => {
    const d = get();
    if (!d) { off(res); return; }
    try {
      const session = sessionNameOf(req);
      const r = await d.store.write(req.body, session ? { sessionName: session } : {});
      if (!r.ok) {
        try { d.observer.noteEvidenceWriteRefused(r.code); } catch { /* @silent-fallback-ok — a counter */ }
        res.status(refusalStatus(r.code)).json({ error: r.code, ...(r.field ? { field: r.field } : {}), droppedFields: r.droppedFields });
        return;
      }
      res.status(201).json({
        record: r.record,
        freshness: r.record.freshness,
        verification: r.record.verification ?? 'unverified',
        replication: r.record.replication ?? d.store.replicationStatus(r.record.id) ?? 'emit-pending',
        droppedFields: r.droppedFields,
        notes: 'ownerAction, expiryReason and revocationReason are replicated short notes; every record is self-attested and never authorizes an action.',
      });
    } catch (err) { // @silent-fallback-ok — answered as a 500 persist-failed and counted, never hidden
      try { d.observer.noteEvidenceWriteRefused('persist-failed'); } catch { /* @silent-fallback-ok — a counter */ }
      res.status(500).json({ error: 'persist-failed', detail: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/access-evidence/observations/summary', async (req, res) => {
    const d = get();
    if (!d) { off(res); return; }
    const since = str(req.query.since, 64) ?? null;
    const rows = req.query.rows === '1' || req.query.rows === 'true';
    const local = d.observer.summarize({ since, rows });
    if (req.query.scope !== 'pool') { res.json({ ...local, evidenceStore: d.store.getStats() }); return; }
    const peers = (() => { try { return pool.peers() ?? []; } catch { return []; } })(); // @silent-fallback-ok — no peer list is a one-machine pool, still answered
    const allow = pool.peerUrlAllowlist?.();
    const token = pool.authToken();
    const qs = `?scope=local&rows=${rows ? 1 : 0}${since ? `&since=${encodeURIComponent(since)}` : ''}`;
    const results: PeerSummaryResult[] = await Promise.all(peers.filter((p) => p.machineId !== d.machineId).map(async (p): Promise<PeerSummaryResult> => {
      if (!isPeerUrlAllowedForCredentials({ url: p.url, kind: p.kind }, allow).ok) return { machineId: p.machineId, ok: false, reason: 'url-rejected' };
      try {
        const r = await poolPeerFetch(pool.recordRopeResult?.(), p, `/access-evidence/observations/summary${qs}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: AbortSignal.timeout(PEER_WAIT_MS),
        }, pool.fetchImpl ?? fetch);
        if (r.status === 503) return { machineId: p.machineId, ok: false, reason: 'switched-off' };
        if (!r.ok) return { machineId: p.machineId, ok: false, reason: `http-${r.status}` };
        return { machineId: p.machineId, ok: true, body: await r.json() };
      } catch (err) { // @silent-fallback-ok — an unreachable peer is named in `unavailable`, never silently left out
        return { machineId: p.machineId, ok: false, reason: err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'unreachable' };
      }
    }));
    res.json({ ...mergeObservationSummaries(local, results), evidenceStore: d.store.getStats() });
  });

  router.get('/access-evidence', (req, res) => {
    const d = get();
    if (!d) { off(res); return; }
    const records = d.store.query({
      service: str(req.query.service, 64),
      account: str(req.query.account, 320),
      operation: str(req.query.operation, 128),
      resource: str(req.query.resource, 512),
      id: str(req.query.id, 64),
    });
    res.json({ records, count: records.length, informational: true });
  });

  router.post('/access-evidence/:id/revoke', async (req, res) => {
    const d = get();
    if (!d) { off(res); return; }
    try {
      const session = sessionNameOf(req);
      const r = await d.store.revoke(String(req.params.id), req.body?.reason, session ? { sessionName: session } : {});
      if (!r.ok) {
        try { d.observer.noteEvidenceWriteRefused(r.code); } catch { /* @silent-fallback-ok — a counter */ }
        res.status(refusalStatus(r.code)).json({ error: r.code, ...(r.field ? { field: r.field } : {}) });
        return;
      }
      res.status(201).json({ record: r.record, freshness: r.record.freshness, replication: r.record.replication ?? d.store.replicationStatus(r.record.id) ?? 'emit-pending' });
    } catch (err) { // @silent-fallback-ok — answered as a 500 persist-failed and counted, never hidden
      try { d.observer.noteEvidenceWriteRefused('persist-failed'); } catch { /* @silent-fallback-ok — a counter */ }
      res.status(500).json({ error: 'persist-failed', detail: err instanceof Error ? err.message : String(err) });
    }
  });
}
