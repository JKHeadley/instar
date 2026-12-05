/**
 * Project Momentum S11 routes (docs/specs/project-momentum-s11-purpose-review.md §6, §9).
 *
 * - POST /work/projects/:key/momentum/purpose/pr-link {pr, headSha}: session-authenticated with the session's own bind
 *   token. The calling session and its project binding are stamped from the route, never from the body; the forge's
 *   `createdAt` is read by the server. Writes one `purpose-pr-link` record naming THIS machine. Acceptance (the
 *   unpushed-in-a-bound-reading and 10-minute rules) is decided later from the records (PurposePrCredit), never here.
 * - POST /work/projects/:key/momentum/purpose/pre-push-reading: the same authentication; this machine writes an immediate
 *   worktree reading (prOpener: true) so the head commit is recorded while still unpushed.
 * - GET /work/projects/momentum/purpose/coverage: bearer; the purpose review's coverage and health from the service.
 *
 * - POST /work/projects/momentum/purpose/adjudications {subjectRef, adjudication, adjudicator}: bearer; one adjudicated
 *   `requestedBy` sample item (§5). A party to the assignment, or anyone but the assigned adjudicator, is refused.
 * - GET /work/projects/momentum/purpose/attribution: bearer; disagreement and the adjudicated wrong-attribution estimate per
 *   reply path, apart, with requester coverage (Threadline named as uninstrumented).
 *
 * Every route answers 503 (or `enabled: false`) while the purpose-review capability gate is closed.
 */
import crypto from 'node:crypto';
import type { Router, Request, Response } from 'express';
import { resolveSessionBinding, type SessionBindingLookups } from '../core/ProjectMomentumSessionBinding.js';
import { buildMomentumRecordData, PROJECT_MOMENTUM_STORE_KEY } from '../core/ProjectMomentumRecords.js';
import { purposeRecordKey } from '../core/PurposeReviewRecords.js';
import { purposeReviewHub } from './purposeReviewRuntime.js';

export interface PurposeReviewRouteDeps {
  bearerOk: (req: Request) => boolean;
  lookups: SessionBindingLookups;
  selfMachineId: string;
  emit: (store: string, recordKey: string, build: ReturnType<typeof buildMomentumRecordData>) => { outcome: string };
  /** The forge's createdAt for a PR (ms), or null when unreadable. Never taken from the caller. */
  prCreatedAt: (pr: number) => Promise<number | null>;
  /** Ask this machine's worktree reader for an immediate reading of the session's worktrees (prOpener: true). */
  prePushReading?: (tmuxSession: string, conversationKey: string) => Promise<{ outcome: string }>;
  /** The service's coverage and health report (§9), or null when the review isn't running here. */
  coverage?: () => Record<string, unknown> | null;
  /** The gate; defaults to the hub's. */
  gateOpen?: () => boolean;
  /** Record one adjudication (PurposeAttributionJob.recordAdjudication over the union and the gated writer). */
  recordAdjudication?: (body: { subjectRef: unknown; adjudication: unknown; adjudicator: unknown }) => { status: number; body: Record<string, unknown> };
  /** The attribution report (PurposeAttributionJob.attributionSummary). */
  attribution?: () => Record<string, unknown> | null;
  /** The running review's further bearer operations (owner assessment, tree mismatches, cutover, rollback). */
  routeOps?: () => import('./purposeReviewRuntime.js').PurposeRouteOps | null;
  now?: () => number;
}

const SHA = /^[0-9a-f]{7,64}$/;

export function mountPurposeReviewRoutes(router: Router, d: PurposeReviewRouteDeps): void {
  const gate = () => (d.gateOpen ? d.gateOpen() === true : purposeReviewHub.gateOpen());
  const now = () => (d.now ? d.now() : Date.now());

  const bound = (req: Request, res: Response): { conversationKey: string; tmuxSession: string } | null => {
    res.set('Cache-Control', 'no-store');
    if (!gate()) { res.status(503).json({ error: 'purpose-review-off' }); return null; }
    const token = String(req.header('x-instar-bind-token') ?? '').trim();
    if (!token) { res.status(401).json({ error: 'bind-token-required' }); return null; }
    let b: ReturnType<typeof resolveSessionBinding>;
    try { b = resolveSessionBinding(token, String(req.params.key ?? ''), d.lookups); } catch {
      // @silent-fallback-ok: an unreadable binding refuses the call (retryable); it never records a link for an unbound session
      res.status(503).json({ error: 'project-binding-unreadable', retryable: true });
      return null;
    }
    if (!b.ok) { res.status(b.reason === 'bad-token' ? 401 : 403).json({ error: b.reason === 'bad-token' ? 'bind-token-invalid' : 'not-this-sessions-project', reason: b.reason }); return null; }
    return { conversationKey: b.conversationKey, tmuxSession: b.tmuxSession };
  };

  router.post('/work/projects/:key/momentum/purpose/pr-link', async (req, res) => {
    const who = bound(req, res); if (!who) return;
    const body = (req.body ?? {}) as { pr?: unknown; headSha?: unknown };
    const pr = Number(body.pr);
    if (!Number.isInteger(pr) || pr < 1 || pr > 10_000_000) { res.status(400).json({ error: 'purpose-pr-link-invalid', field: 'pr' }); return; }
    if (typeof body.headSha !== 'string' || !SHA.test(body.headSha)) { res.status(400).json({ error: 'purpose-pr-link-invalid', field: 'headSha' }); return; }
    let createdAt: number | null = null;
    try { createdAt = await d.prCreatedAt(pr); } catch {
      // @silent-fallback-ok: an unreadable forge leaves createdAt unknown; the link is still recorded and judged later (no createdAt ⇒ refused then)
      createdAt = null;
    }
    const linkedAt = now();
    const recBody = { machineId: d.selfMachineId, pr, headSha: body.headSha, sessionName: who.tmuxSession, conversationKey: who.conversationKey, linkedAt, at: linkedAt };
    const recordKey = purposeRecordKey('purpose-pr-link', who.conversationKey, [String(pr), who.tmuxSession, String(linkedAt), crypto.randomUUID()]);
    let outcome = 'error';
    try {
      outcome = d.emit(PROJECT_MOMENTUM_STORE_KEY, recordKey, buildMomentumRecordData({ type: 'purpose-pr-link', writerRole: 'server', conversationKey: who.conversationKey, recordKey, body: recBody })).outcome;
    } catch {
      // @silent-fallback-ok: a failed write answers 503 to the opener (retryable); the PR then falls back to link-free credit
      outcome = 'error';
    }
    if (outcome !== 'emitted' && outcome !== 'accepted') { res.status(503).json({ error: 'not-recorded', outcome, retryable: true }); return; }
    res.status(202).json({ recorded: true, pr, conversationKey: who.conversationKey, forgeCreatedAt: createdAt === null ? null : new Date(createdAt).toISOString(), note: 'credit is decided from worktree readings, not from this call' });
  });

  router.post('/work/projects/:key/momentum/purpose/pre-push-reading', async (req, res) => {
    const who = bound(req, res); if (!who) return;
    if (!d.prePushReading) { res.status(503).json({ error: 'worktree-reader-not-running' }); return; }
    let out: { outcome: string };
    try { out = await d.prePushReading(who.tmuxSession, who.conversationKey); } catch {
      // @silent-fallback-ok: a failed reading answers 503; the opener still pushes, and the PR may read unattributed (counted, never guessed)
      res.status(503).json({ error: 'reading-failed', retryable: true });
      return;
    }
    if (out.outcome !== 'emitted' && out.outcome !== 'accepted') { res.status(503).json({ error: 'not-recorded', outcome: out.outcome }); return; }
    res.json({ recorded: true });
  });

  router.get('/work/projects/momentum/purpose/coverage', (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!gate()) { res.json({ enabled: false }); return; }
    let cov: Record<string, unknown> | null = null;
    try { cov = d.coverage ? d.coverage() : null; } catch {
      // @silent-fallback-ok: an unreadable report answers 503 (unknown), never "healthy"
      res.status(503).json({ error: 'coverage-unreadable' });
      return;
    }
    if (!cov) { res.status(503).json({ error: 'purpose-review-not-running-here' }); return; }
    res.json({ enabled: true, ...cov });
  });

  router.post('/work/projects/momentum/purpose/adjudications', (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!gate()) { res.status(503).json({ error: 'purpose-review-off' }); return; }
    if (!d.recordAdjudication) { res.status(503).json({ error: 'purpose-review-not-running-here' }); return; }
    const b = (req.body ?? {}) as Record<string, unknown>;
    let out: { status: number; body: Record<string, unknown> };
    try { out = d.recordAdjudication({ subjectRef: b.subjectRef, adjudication: b.adjudication, adjudicator: b.adjudicator }); } catch {
      // @silent-fallback-ok: an unrecordable adjudication answers 503 (retryable); the item stays awaiting, never graded
      res.status(503).json({ error: 'not-recorded', retryable: true });
      return;
    }
    res.status(out.status).json(out.body);
  });

  router.get('/work/projects/momentum/purpose/attribution', (req, res) => {
    if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!gate()) { res.json({ enabled: false }); return; }
    let rep: Record<string, unknown> | null = null;
    try { rep = d.attribution ? d.attribution() : null; } catch {
      // @silent-fallback-ok: an unreadable report answers 503 (unknown), never an empty or zero-error report
      res.status(503).json({ error: 'attribution-unreadable' });
      return;
    }
    if (!rep) { res.status(503).json({ error: 'purpose-review-not-running-here' }); return; }
    res.json({ enabled: true, ...rep });
  });

  // The Chief of Staff relays the owner's verified assessment of a verdict, accepts or re-raises an ordinary node's tree
  // mismatch, and runs the dispatch cutover or its rollback (§7, §8, §10, §Retirement step 3). Bearer only; gated.
  const op = (path: string, run: (ops: import('./purposeReviewRuntime.js').PurposeRouteOps, body: Record<string, unknown>) => Promise<{ status: number; body: Record<string, unknown> }> | { status: number; body: Record<string, unknown> }, opts: { ungated?: boolean } = {}) => {
    router.post(path, async (req, res) => {
      if (!d.bearerOk(req)) { res.status(401).json({ error: 'unauthorized' }); return; }
      // Rollback is the one operation that must work with the review switched off (§Rollback).
      if (!opts.ungated && !gate()) { res.status(503).json({ error: 'purpose-review-off' }); return; }
      const ops = d.routeOps?.() ?? null;
      if (!ops) { res.status(503).json({ error: 'purpose-review-not-running-here' }); return; }
      let out: { status: number; body: Record<string, unknown> };
      try { out = await run(ops, (req.body ?? {}) as Record<string, unknown>); } catch {
        // @silent-fallback-ok: a failed operation answers 503 (retryable) and changes nothing
        res.status(503).json({ error: 'not-recorded', retryable: true });
        return;
      }
      res.status(out.status).json(out.body);
    });
  };
  op('/work/projects/momentum/purpose/owner-assessments', (ops, b) => ops.ownerAssessment(b));
  op('/work/projects/momentum/purpose/tree-mismatches', (ops, b) => ops.mismatch(b));
  op('/work/projects/momentum/purpose/cutover', (ops, b) => ops.cutover(b));
  op('/work/projects/momentum/purpose/rollback', (ops, b) => ops.rollback(b), { ungated: true });
}
