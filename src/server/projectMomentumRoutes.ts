/**
 * Project Momentum read route (docs/specs/project-momentum-registry-additions.md §7, step-1 slice S1).
 *
 * `GET /work/projects/:key/momentum` returns the folded momentum state for one project.
 * - It answers 503 `project-momentum-off` while `projectMomentum.enabled` is off.
 * - The owner gets the full view from the owner's paired app session or the PIN-unlocked dashboard
 *   session (`res.locals.dashboardScopedSession`, set only after the dashboard PIN unlock).
 * - A bearer agent token gets the neutral view: statuses, targets and structure, with no
 *   free text (titles, results, check specs, objectives, notes, evidence refs) (§7 Read).
 * - Anyone else is refused explicitly (403 `momentum-not-permitted`), never handed an empty
 *   answer that looks complete. A scoped view per conversation audience is a later slice.
 * - When the union read is incomplete, or replication is switched off, the answer says so in
 *   `couldNotCheck` and never reports the project as empty or stalled.
 *
 * This route only reads. The write routes, judge, wait checks and wakes come in later slices.
 */
import type { Request, Response, Router } from 'express';
import { isValidConversationKey } from '../core/ChiefOfStaffStore.js';
import { latestAssessment } from '../core/MomentumCaptureService.js';
import { foldProjectMomentum, type ProjectMomentumView } from '../core/ProjectMomentumFold.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import { projectWatch, type WatchSources } from './projectMomentumWatch.js';
import { needsViewer } from './needsRoutes.js';
import { computeWaitStates, type ProjectWaitStates } from '../core/MomentumWaitStates.js';
import { fixViews, type FixView } from '../core/MomentumOwnerFix.js';
import { resolveSessionConversations, type SessionBindingLookups } from '../core/ProjectMomentumSessionBinding.js';

export const PROJECT_MOMENTUM_SCHEMA_VERSION = 1;

export interface ProjectMomentumRouteDeps {
  enabled: () => boolean;
  /** False when `multiMachine.stateSync.projectMomentum.enabled` is false: peer data cannot be current. */
  syncOn: () => boolean;
  readUnion: () => MomentumUnionRead;
  bearerOk: (req: Request) => boolean;
  /** The proof this server issued when the owner typed the dashboard PIN. Beside the bearer it makes this one read the owner's screen. */
  writtenChoice?: (key: string) => Promise<import('../core/WrittenProjectChoice.js').WrittenChoice | null>;
  ownerScreen?: (req: Request) => boolean;
  /** The wait-check service's last pass, or null when the service isn't running. */
  lastJudgmentSkips?: () => import('../core/MomentumJudgeService.js').JudgePassResult['skipped'];
  waitCheckStatus?: () => import('../core/MomentumWaitCheckService.js').MomentumWaitCheckStatus | null;
  /**
   * s12 S12b: the owner-wait and agent-fixable pass, for the Chief of Staff's and the owning sessions' acknowledgement
   * routes and the fix view. Absent or null: neither route answers and the read carries no fixes (S12a exactly).
   */
  ownerFix?: () => Pick<import('../core/MomentumOwnerFixService.js').MomentumOwnerFixService, 'ackRequest' | 'ackHandoff'> &
    Partial<Pick<import('../core/MomentumOwnerFixService.js').MomentumOwnerFixService, 'alarmCauses'>> | null;
  /** The S12b version gate: closed (or absent), the read carries no `fixes` at all, byte-identical to S12a. */
  s12bGateOpen?: () => boolean;
  /** S1: the bind-token lookups, so only the receiving conversation's own session can acknowledge. Absent: refused. */
  bindLookups?: Pick<SessionBindingLookups, 'verifyBindToken' | 'runningSession' | 'conversationKeyForId'>;
  /**
   * s10 §2, §4.3, §7.4: the S10 runtime's binding view (mode, held delivery) and the stall measure. Absent, or the gate
   * closed with the binding in `s7` mode: the read carries no `continuation` (S12b exactly).
   */
  s10?: () => { active(): boolean; bindingView(k: string): { mode: string; held: unknown }; stallsFor(k: string): unknown } | null;
}

export interface NeutralMomentumView {
  conversationKey: string;
  nodes: Array<{ nodeId: string; parentId: string | null; status: string; doneProvisional: boolean; completedAt: string | null; target: string; confidence: string; checkType: string; checkAccepted: boolean; dependenciesMet: boolean; inCycle: boolean; runnable: boolean; dependsOn: string[] }>;
  waits: Array<{ ended: boolean; unjudged: boolean; waitId: string; reason: string; accountableParty: string; holds: string[]; evidenceTypes: string[]; reviewDeadline: string }>;
  cycleNodes: string[];
  roots: string[];
}

export interface ProjectMomentumAnswer {
  unreadableAssessments: number | null;
  writtenChoice?: import('../core/WrittenProjectChoice.js').WrittenChoice;
  schemaVersion: number;
  conversationKey: string;
  view: 'full' | 'neutral';
  complete: boolean;
  couldNotCheck: string[];
  momentum: ProjectMomentumView | NeutralMomentumView;
  /**
   * s12 §1, §4, §5: the wait facet, which nodes are covered, "last verified at T", "not rechecked (budget)" and `unknown`.
   * Structural only (ids, flags, times); the bearer view also drops the evidence source ids.
   */
  states: ProjectWaitStates;
  /** s10: the binding's mode (`s7`, `s10`, `draining`), its held delivery, and the stall-to-next-step measure. */
  continuation?: { mode: string; held: unknown; stalls: unknown };
  /**
   * s12 §3 (S12b): the project's fixes. The bearer view shows fixed server text for the fix kind only; the judge's
   * `fixStep` is shown only on the owner's dashboard screen. Absent when S12b is not built.
   */
  fixes?: FixView[];
  alarmCauses?: Array<{ cause: string | null; state: string }>;
}

/** The bearer projection of the wait states: no evidence references. */
export function neutralStates(st: ProjectWaitStates): ProjectWaitStates {
  return { ...st, unknownSources: [], waits: st.waits.map((w) => ({ ...w, sourceIds: [] })) };
}

/** The bearer projection: structure and status only, no free text a session wrote. */
export function neutralView(v: ProjectMomentumView): NeutralMomentumView {
  return {
    conversationKey: v.conversationKey,
    nodes: v.nodes.map((n) => ({
      nodeId: n.nodeId, parentId: n.parentId, status: n.status, doneProvisional: n.doneProvisional, completedAt: n.completedAt, target: n.target, confidence: n.confidence,
      checkType: n.check.type, checkAccepted: n.checkAccepted, dependenciesMet: n.dependenciesMet, inCycle: n.inCycle,
      runnable: n.runnable, dependsOn: [...n.dependsOn],
    })),
    waits: v.waits.map((w) => ({
      waitId: w.waitId, reason: w.reason, accountableParty: w.accountableParty, holds: [...w.holds],
      evidenceTypes: [...new Set(w.evidence.map((e) => e.type))], reviewDeadline: w.reviewDeadline, ended: w.standing.ended, unjudged: w.standing.unjudged,
    })),
    cycleNodes: [...v.cycleNodes],
    roots: [...v.roots],
  };
}

export function mountProjectMomentumRoutes(router: Router, deps: ProjectMomentumRouteDeps): void {
  // s12 §2a, §3 (S12b): a Chief of Staff request or a handoff is acknowledged by the session that took it. S1: the
  // caller proves which session it is with its own bind token (X-Instar-Bind-Token), and that session's conversation
  // must be the one the request (or handoff) was delivered to. The server writes the acknowledgement itself, keyed by the
  // id (a resend after a restart never writes a second one), naming who acknowledged. Registered before the `:key` routes.
  const ack = (kind: 'request' | 'handoff') => (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.enabled()) { res.status(503).json({ error: 'project-momentum-off' }); return; }
    const svc = deps.ownerFix ? deps.ownerFix() : null;
    if (!svc || !deps.bindLookups) { res.status(503).json({ error: 'momentum-s12b-not-running' }); return; }
    const token = String(req.header('x-instar-bind-token') ?? '').trim();
    if (!token) { res.status(401).json({ error: 'bind-token-required', detail: 'Send the session’s own INSTAR_BIND_TOKEN as X-Instar-Bind-Token.' }); return; }
    let who: ReturnType<typeof resolveSessionConversations>;
    try { who = resolveSessionConversations(token, deps.bindLookups); } catch { res.status(503).json({ error: 'session-unreadable', retryable: true }); return; } // @silent-fallback-ok: an unreadable session refuses the ack (retryable), never accepts it
    if (!who.ok) { res.status(who.reason === 'bad-token' ? 401 : 403).json({ error: who.reason === 'bad-token' ? 'bind-token-invalid' : 'not-this-session', reason: who.reason }); return; }
    const id = String(req.params.id ?? '');
    if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(id)) { res.status(400).json({ error: 'invalid-id' }); return; }
    const by = { conversationKeys: who.conversationKeys, session: who.tmuxSession };
    const r = kind === 'request' ? svc.ackRequest(id, by) : svc.ackHandoff(id, by);
    if (r.outcome === 'acked' || r.outcome === 'already') { res.json({ acknowledged: true, outcome: r.outcome }); return; }
    if (r.outcome === 'unknown-request' || r.outcome === 'unknown-episode') { res.status(404).json({ error: r.outcome }); return; }
    if (r.outcome === 'wrong-recipient') { res.status(403).json({ error: 'not-the-recipient', detail: 'Only the conversation this was delivered to can acknowledge it.' }); return; }
    if (r.outcome === 'not-sent') { res.status(409).json({ error: 'not-sent', detail: 'This was never delivered, so there is nothing to acknowledge yet.' }); return; }
    res.status(503).json({ error: r.outcome, retryable: r.outcome === 'gated' });
  };
  router.post('/work/projects/momentum/requests/:id/ack', ack('request'));
  router.post('/work/projects/momentum/handoffs/:id/ack', ack('handoff'));
  // The wait-check service's last pass (spec §4.2). Registered before the `:key` routes. Agent bearer or owner only;
  // it carries wait ids, source ids and reasons, never a message body.
  router.get('/work/projects/momentum/wait-check', (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.enabled()) { res.status(503).json({ error: 'project-momentum-off' }); return; }
    if (needsViewer(req, deps.bearerOk) !== 'owner') { res.status(403).json({ error: 'momentum-not-permitted' }); return; }
    const s = deps.waitCheckStatus ? deps.waitCheckStatus() : null;
    if (!s) { res.status(503).json({ error: 'wait-check-not-running', detail: 'The wait-check service runs on the Chief of Staff lease holder once the feature is on.' }); return; }
    const allowanceWaits = (deps.lastJudgmentSkips?.() ?? []).flatMap(({ what, why, nextLookAt }) =>
      why === 'no-spend-block' && nextLookAt && what.startsWith('wait ')
        ? [{ wait: what.slice(5), reason: 'The daily allowance cannot cover this check.', nextLookAt }] : []);
    res.json({ ...s, allowanceWaits, lastPassAt: s.lastPassAt ? new Date(s.lastPassAt).toISOString() : null });
  });
  router.get('/work/projects/:key/momentum', async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.enabled()) {
      res.status(503).json({ error: 'project-momentum-off', detail: 'Project Momentum is switched off on this agent.' });
      return;
    }
    const key = String(req.params.key ?? '');
    if (!isValidConversationKey(key)) {
      res.status(400).json({ error: 'invalid-conversation-key' });
      return;
    }
    // A dashboard session (PIN-unlocked) is the owner's own screen: full view. The master bearer token is the agent: neutral.
    // Without the short-lived dashboard token the browser holds the plain bearer; then only the PIN proof tells the two apart.
    const dashboardOwner = res.locals.dashboardScopedSession === true || (deps.bearerOk(req) && deps.ownerScreen?.(req) === true);
    const bearer = !dashboardOwner && deps.bearerOk(req);
    const role = dashboardOwner || bearer ? 'owner' : needsViewer(req, deps.bearerOk);
    if (!role) {
      res.status(403).json({ error: 'momentum-viewer-unknown', detail: 'This phone is not linked to a person on this agent.' });
      return;
    }
    if (role !== 'owner') {
      res.status(403).json({ error: 'momentum-not-permitted', detail: 'Only the owner can see a project’s momentum view for now.' });
      return;
    }
    const read = deps.readUnion();
    const couldNotCheck: string[] = [];
    if (!read.complete) couldNotCheck.push(read.reason ?? 'read-failed');
    if (!deps.syncOn()) couldNotCheck.push('sync-off');
    const now = Date.now();
    if (req.query.review === '1') {
      if (bearer) { res.json({}); return; }
      const sources = res.locals.projectReviewSources as { watch?: WatchSources; paused?: (key: string) => boolean } | undefined;
      const unreadable = { source: 'unreadable' };
      if (!sources?.watch || couldNotCheck.length) { res.json(unreadable); return; }
      const visible = () => {
        try { return /^telegram:[1-9]\d{0,14}$/.test(key) && sources.watch?.visible(Number(key.slice(9))); }
        catch { return undefined; } // @silent-fallback-ok: no project details when the audience is unknown
      };
      if (visible() !== true) { res.json({}); return; }
      const watch = await projectWatch(sources.watch, req, sources.paused, read.entries, new Set([key]), now, key);
      if (!res.locals.dashboardScopedSession && dashboardOwner && !deps.ownerScreen?.(req)) {
        res.status(403).json({ error: 'unlock-expired' });
        return;
      }
      if (visible() !== true) { res.json({}); return; }
      const row = watch.projects.find(p => p.key === key) as
        { source: string; step?: { words?: string; nodeId?: string } | null; lastAssessmentAt?: number | null } | undefined;
      if (!row) { res.json(watch.couldNotCheck.length ? unreadable : {}); return; }
      if (!row.step) { res.json({ source: row.source }); return; }
      const step = row.step;
      const words = step.words
        ?? foldProjectMomentum(key, read.entries, now).nodes.find(n => n.nodeId === step.nodeId)?.title;
      res.json(words ? { source: row.source, words, lastAssessmentAt: row.lastAssessmentAt } : unreadable);
      return;
    }
    const momentum = foldProjectMomentum(key, read.entries, now);
    const states = computeWaitStates(momentum, read.entries, now);
    // s12 §3 audiences: the bearer view never carries `fixStep`; the owner's dashboard screen does.
    let gateB = false;
    try { gateB = deps.s12bGateOpen?.() === true; } catch { gateB = false; } // @silent-fallback-ok: an unreadable pool reads as closed: the S12a answer exactly
    const service = gateB ? deps.ownerFix?.() : null;
    const alarmCauses = read.complete && deps.syncOn() ? service?.alarmCauses?.(read.entries, key) : undefined;
    const fixes = service ? fixViews(momentum, read.entries, now, bearer ? 'neutral' : 'full') : null;
    let continuation: { mode: string; held: unknown; stalls: unknown } | null = null;
    try {
      const s10 = deps.s10?.() ?? null;
      if (s10) { const bv = s10.bindingView(key); if (s10.active() || bv.mode !== 's7') continuation = { mode: bv.mode, held: bv.held, stalls: s10.stallsFor(key) }; }
    } catch { continuation = { mode: 'unknown', held: null, stalls: null }; } // @silent-fallback-ok: the screen reports an unknown wait while the rest of the project stays readable.
    let writtenChoice = null;
    if (dashboardOwner && !couldNotCheck.length && momentum.nodes.length && deps.writtenChoice) {
      try { writtenChoice = await deps.writtenChoice(key); }
      catch { couldNotCheck.push('written-choice-unavailable'); }
      if (!res.locals.dashboardScopedSession && !deps.ownerScreen?.(req)) {
        res.status(403).json({ error: 'unlock-expired' });
        return;
      }
    }
    res.json({
      ...(writtenChoice ? { writtenChoice } : {}),
      schemaVersion: PROJECT_MOMENTUM_SCHEMA_VERSION,
      conversationKey: key,
      view: bearer ? 'neutral' : 'full',
      complete: couldNotCheck.length === 0,
      couldNotCheck,
      unreadableAssessments: read.complete && deps.syncOn() ? latestAssessment(read.entries, key)?.count ?? 0 : null,
      momentum: bearer ? neutralView(momentum) : momentum,
      states: bearer ? neutralStates(states) : states,
      ...(fixes ? { fixes } : {}),
      ...(alarmCauses?.length ? { alarmCauses } : {}),
      ...(continuation ? { continuation } : {}),
    } satisfies ProjectMomentumAnswer);
  });
}
