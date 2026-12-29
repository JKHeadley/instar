/**
 * Project Momentum write routes for project sessions
 * (docs/specs/project-momentum-registry-additions.md §7 Write, step-1 slice S2).
 *
 *   POST /work/projects/:key/momentum/nodes   one milestone node revision
 *   POST /work/projects/:key/momentum/waits   one wait record
 *
 * - The caller is identified only by its per-session bind token (`X-Instar-Bind-Token`, the
 *   `INSTAR_BIND_TOKEN` the server minted at spawn into that session's own environment). The token
 *   is HMAC-verified and names the session and its own conversations. A client-chosen id, a
 *   session-name header or the agent bearer token alone is never enough.
 * - `:key` must be one of the token's own conversations, a confirmed and open Chief of Staff
 *   project, and the token's session must still be running.
 * - The server stamps the writer role and the conversation key, so body values for either are ignored.
 * - Node dependencies inside the project must point at nodes that exist, and a write that would
 *   close a cycle is refused (§1 Bounds).
 * - Writes are rate-limited per session. A rate-limited emit is reported as not written (retryable).
 */
import crypto from 'node:crypto';
import type { Request, Response, Router } from 'express';
import {
  validateNodeRevision,
  validateSessionWait,
  momentumRecordKey,
  buildMomentumRecordData,
  MomentumValidationError,
  PROJECT_MOMENTUM_STORE_KEY,
} from '../core/ProjectMomentumRecords.js';
import { cycleMembers } from '../core/ProjectMomentumFold.js';
import { resolveSessionConversations, resolveSessionBinding, type SessionBindingLookups } from '../core/ProjectMomentumSessionBinding.js';
import { parseSelfJudgmentRequest, type SelfJudgmentPlan, type SelfJudgmentRequest } from '../core/MomentumSelfJudge.js';

export interface MomentumEmitResult { outcome: string; seq?: number }

export interface ProjectMomentumWriteDeps {
  enabled: () => boolean;
  lookups: SessionBindingLookups;
  registerSessionWait?: import('../core/SessionWaits.js').SessionWaits['register'];
  writtenMilestone?: {
    selected(key: string): Promise<boolean>;
    closed(key: string): boolean;
  };
  /** Current node id → dependsOn for a project, from a complete read; null when it can't be read completely. */
  projectEdges: (conversationKey: string) => Map<string, string[]> | null;
  emit: (store: string, recordKey: string, build: ReturnType<typeof buildMomentumRecordData>) => MomentumEmitResult;
  onWritten?: (conversationKey: string) => void;
  /** Plan a self-judged verdict under a server-recorded outage (§5.3); absent until the judge runs. */
  selfJudgment?: (conversationKey: string, req: SelfJudgmentRequest) => SelfJudgmentPlan;
  /** Ask for a node's typed check to run (§5.2); absent while the check service isn't running. */
  requestCheck?: (conversationKey: string, nodeId: string) => boolean;
  /** Store the project's environment allowlist (variable names only), machine-local, mode 0600. */
  setEnvAllowlist?: (conversationKey: string, names: string[]) => void;
  /**
   * S11 §8, §11: the purpose-review capability gate. A node carrying `purposeDeliverableId` is accepted only while it
   * holds; absent or false refuses the field (an older peer's validator would not keep it).
   */
  purposeGateOpen?: () => boolean;
  /** A node checked by `metric-reached` needs every pool machine on a build that knows the type. Absent: closed. */
  metricGateOpen?: () => boolean;
  now?: () => number;
  /** The S12b version gate (every pool machine advertises `stateSync.projectMomentumS12b`); a session's `resource` evidence needs it. Absent: closed. */
  s12GateOpen?: () => boolean;
}

const MAX_BODY_BYTES = 32 * 1024;
/** Per-session write budget: a starting value (spec Numeric defaults); a session writes a tree a few nodes at a time. */
export const MOMENTUM_WRITES_PER_MINUTE = 60;

export function mountProjectMomentumWriteRoutes(router: Router, deps: ProjectMomentumWriteDeps): void {
  const now = () => (deps.now ? deps.now() : Date.now());
  const windows = new Map<string, { start: number; count: number }>();
  const allow = (session: string): boolean => {
    const t = now();
    const w = windows.get(session);
    if (!w || t - w.start >= 60_000) {
      if (windows.size > 1000) for (const [k, v] of windows) if (t - v.start >= 60_000) windows.delete(k); // prune stale windows
      windows.set(session, { start: t, count: 1 });
      return true;
    }
    if (w.count >= MOMENTUM_WRITES_PER_MINUTE) return false;
    w.count++;
    return true;
  };

  const handle = (kind: 'node' | 'wait' | 'self' | 'check' | 'env') => async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.enabled()) { res.status(503).json({ error: 'project-momentum-off' }); return; }
    const token = String(req.header('x-instar-bind-token') ?? '').trim();
    if (!token) { res.status(401).json({ error: 'bind-token-required', detail: 'Send the session’s own INSTAR_BIND_TOKEN as X-Instar-Bind-Token.' }); return; }
    const key = String(req.params.key ?? '');

    const ended = () => res.locals.requestTimedOut || res.destroyed || res.writableEnded || res.headersSent;
    let bound: ReturnType<typeof resolveSessionBinding>;
    try {
      bound = resolveSessionBinding(token, key, deps.lookups);
      const written = deps.writtenMilestone;
      if (!bound.ok && bound.reason === 'not-a-project' && kind === 'node' && written) {
        const selected = await written.selected(key);
        if (ended()) return;
        // The session may have ended or the project may have closed while reading the messages.
        if (!deps.enabled()) { res.status(503).json({ error: 'project-momentum-off' }); return; }
        if (selected) bound = resolveSessionBinding(token, key, {
          ...deps.lookups,
          bindingFor: k => ({ closed: written.closed(k) }),
        });
      }
    } catch (error) {
      if (ended()) return;
      if (error instanceof Error) {
        const code = error.message === 'written-choice-withdrawn' ? 'written-choice-withdrawn'
          : error.message === 'written-choice-not-verified' ? 'written-choice-not-verified' : undefined;
        if (code) {
          res.status(403).json({ error: code, review: (error as Error & { review: string }).review });
          return;
        }
      }
      // @silent-fallback-ok: an unreadable binding refuses the write (retryable); it never lets a session write unbound
      res.status(503).json({ error: 'project-binding-unreadable', retryable: true });
      return;
    }
    if (!bound.ok) {
      res.status(bound.reason === 'bad-token' ? 401 : 403).json({ error: bound.reason === 'bad-token' ? 'bind-token-invalid' : 'not-this-sessions-project', reason: bound.reason });
      return;
    }
    if (!allow(bound.tmuxSession)) { res.status(429).json({ error: 'momentum-write-rate', limit: `${MOMENTUM_WRITES_PER_MINUTE} writes per minute per session`, retryable: true }); return; }

    const raw = req.body as unknown;
    if (Buffer.byteLength(JSON.stringify(raw ?? null), 'utf8') > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'momentum-record-too-large', limit: `${MAX_BODY_BYTES} bytes` });
      return;
    }
    if (kind === 'check' || kind === 'env') {
      const o = (raw ?? {}) as Record<string, unknown>;
      if (kind === 'check') {
        if (typeof o.nodeId !== 'string' || !/^[A-Za-z0-9_.:-]{1,80}$/.test(o.nodeId)) { res.status(400).json({ error: 'momentum-record-invalid', field: 'nodeId' }); return; }
        if (!deps.requestCheck) { res.status(503).json({ error: 'check-service-not-running' }); return; }
        if (!deps.requestCheck(bound.conversationKey, o.nodeId)) { res.status(404).json({ error: 'no-such-node', detail: 'Only a node in this project’s own tree can be checked.' }); return; }
        res.status(202).json({ requested: true, note: 'runs at the next check pass, within the 30-minute floor per node' });
        return;
      }
      const names = Array.isArray(o.names) ? o.names : null;
      if (!names || names.length > 64 || !names.every((n) => typeof n === 'string' && /^[A-Z_][A-Z0-9_]{0,63}$/.test(n))) { res.status(400).json({ error: 'momentum-record-invalid', field: 'names', limit: 'up to 64 environment variable NAMES (A-Z, 0-9, _), never values' }); return; }
      if (!deps.setEnvAllowlist) { res.status(503).json({ error: 'check-service-not-running' }); return; }
      try { deps.setEnvAllowlist(bound.conversationKey, names as string[]); } catch {
        // @silent-fallback-ok: an unwritten allowlist leaves the strict default (base environment only); the caller is told
        res.status(503).json({ error: 'env-allowlist-not-written', retryable: true });
        return;
      }
      res.status(200).json({ stored: names.length });
      return;
    }
    let body: Record<string, unknown>;
    let recordKey: string;
    let recordType: 'milestone-node' | 'momentum-wait' | 'wait-judgment' | 'done-judgment' = kind === 'node' ? 'milestone-node' : 'momentum-wait';
    if (kind === 'self') {
      // A project judges itself only while the outage recorder has an open outage; the planner enforces every rule.
      const parsed = parseSelfJudgmentRequest(raw);
      if (!parsed) { res.status(400).json({ error: 'momentum-record-invalid', field: 'body', limit: '{kind:"wait",waitId,verdict:"keep"|"end"} or {kind:"done",nodeId}' }); return; }
      if (!deps.selfJudgment) { res.status(409).json({ error: 'self-judging-not-allowed', why: 'no-open-outage' }); return; }
      let plan: SelfJudgmentPlan;
      try { plan = deps.selfJudgment(bound.conversationKey, parsed); } catch {
        // @silent-fallback-ok: an unreadable view refuses the verdict (retryable); a project never self-judges blind
        res.status(503).json({ error: 'project-tree-unreadable', retryable: true });
        return;
      }
      if (!plan.ok) { res.status(409).json({ error: 'self-judging-not-allowed', why: plan.why }); return; }
      recordType = plan.type;
      body = { ...plan.body, conversationKey: bound.conversationKey };
      recordKey = momentumRecordKey(plan.type, bound.conversationKey, plan.keyParts);
    } else try {
      const withKey = { ...(raw as Record<string, unknown>), conversationKey: bound.conversationKey };
      if (kind === 'node') {
        const n = validateNodeRevision(withKey);
        if (n.purposeDeliverableId !== undefined && deps.purposeGateOpen?.() !== true) { res.status(400).json({ error: 'momentum-record-invalid', field: 'purposeDeliverableId', limit: 'accepted only while every pool machine runs the purpose review' }); return; }
        if (n.check.type === 'metric-reached' && deps.metricGateOpen?.() !== true) { res.status(400).json({ error: 'momentum-record-invalid', field: 'check.type', limit: 'metric-reached is accepted only while every pool machine knows it' }); return; }
        const edges = deps.projectEdges(bound.conversationKey);
        if (!edges) { res.status(503).json({ error: 'project-tree-unreadable', retryable: true }); return; }
        const missing = n.dependsOn.filter((d) => d !== n.nodeId && !edges.has(d));
        if (missing.length) { res.status(400).json({ error: 'momentum-record-invalid', field: 'dependsOn', limit: `must name nodes that exist in this project (missing: ${missing.join(', ')})` }); return; }
        const next = new Map(edges); next.set(n.nodeId, n.dependsOn);
        if (cycleMembers(next).has(n.nodeId)) { res.status(400).json({ error: 'momentum-record-invalid', field: 'dependsOn', limit: 'would create a dependency cycle' }); return; }
        body = n as unknown as Record<string, unknown>;
        recordKey = momentumRecordKey('milestone-node', bound.conversationKey, [n.nodeId, crypto.randomUUID()]);
      } else {
        // s12 §3: `resource` evidence only while every pool machine is on the S12b build (absent gate: closed).
        const w = validateSessionWait(withKey, { s12GateOpen: () => deps.s12GateOpen?.() === true });
        body = w as unknown as Record<string, unknown>;
        recordKey = momentumRecordKey('momentum-wait', bound.conversationKey, [w.waitId, crypto.randomUUID()]);
      }
    } catch (e) {
      if (e instanceof MomentumValidationError) { res.status(400).json({ error: 'momentum-record-invalid', field: e.field, limit: e.limit }); return; }
      res.status(400).json({ error: 'momentum-record-invalid' });
      return;
    }

    const result = deps.emit(PROJECT_MOMENTUM_STORE_KEY, recordKey, buildMomentumRecordData({
      type: recordType,
      writerRole: 'project-session',
      conversationKey: bound.conversationKey,
      recordKey,
      body,
    }));
    if (result.outcome !== 'emitted') {
      res.status(503).json({ error: 'momentum-record-not-written', outcome: result.outcome, retryable: result.outcome === 'dropped:rate-limited' });
      return;
    }
    try { deps.onWritten?.(bound.conversationKey); } catch { /* @silent-fallback-ok: a stale cache only delays the next read; the write itself succeeded */ }
    res.status(201).json({ written: true, recordKey, seq: result.seq ?? null });
  };
  // Replicated by the existing projectMomentum journal under /work/projects/.
  router.post('/work/projects/:key/momentum/session-waits', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const key = String(req.params.key), token = String(req.header('x-instar-bind-token') ?? '').trim();
    const resolve = () => resolveSessionConversations(token, deps.lookups);
    try {
      if (!token) return void res.sendStatus(401);
      const session = resolve();
      if (!session.ok || !session.conversationKeys.includes(key)) return void res.sendStatus(403);
      if (!allow(session.tmuxSession)) return void res.sendStatus(429);
      if (!deps.enabled() || !deps.registerSessionWait) return void res.sendStatus(503);
      const ok = await deps.registerSessionWait(key, req.body, () => {
        const again = resolve();
        return deps.enabled() && again.ok && again.conversationKeys.includes(key);
      });
      if (!ok) return void res.status(422).json({ error: 'This target cannot be checked for this conversation.' });
      if (typeof ok === 'object') return void res.status(ok.written ? 201 : 200).json(ok);
      res.status(201).json({ written: true });
    } catch { res.status(503).json({ error: 'The wait could not be recorded. Please try again.' }); }
  });
  router.post('/work/projects/:key/momentum/nodes', handle('node'));
  router.post('/work/projects/:key/momentum/waits', handle('wait'));
  router.post('/work/projects/:key/momentum/self-judgments', handle('self'));
  router.post('/work/projects/:key/momentum/checks', handle('check'));
  router.post('/work/projects/:key/momentum/env-allowlist', handle('env'));
}
