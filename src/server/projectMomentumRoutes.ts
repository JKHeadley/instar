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
import { foldProjectMomentum, type ProjectMomentumView } from '../core/ProjectMomentumFold.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import { needsViewer } from './needsRoutes.js';
import { computeWaitStates, type ProjectWaitStates } from '../core/MomentumWaitStates.js';

export const PROJECT_MOMENTUM_SCHEMA_VERSION = 1;

export interface ProjectMomentumRouteDeps {
  enabled: () => boolean;
  /** False when `multiMachine.stateSync.projectMomentum.enabled` is false: peer data cannot be current. */
  syncOn: () => boolean;
  readUnion: () => MomentumUnionRead;
  bearerOk: (req: Request) => boolean;
  /** The wait-check service's last pass, or null when the service isn't running. */
  waitCheckStatus?: () => import('../core/MomentumWaitCheckService.js').MomentumWaitCheckStatus | null;
}

export interface NeutralMomentumView {
  conversationKey: string;
  nodes: Array<{ nodeId: string; parentId: string | null; status: string; doneProvisional: boolean; target: string; confidence: string; checkType: string; checkAccepted: boolean; dependenciesMet: boolean; inCycle: boolean; runnable: boolean; dependsOn: string[] }>;
  waits: Array<{ ended: boolean; unjudged: boolean; waitId: string; reason: string; accountableParty: string; holds: string[]; evidenceTypes: string[]; reviewDeadline: string }>;
  cycleNodes: string[];
  roots: string[];
}

export interface ProjectMomentumAnswer {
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
      nodeId: n.nodeId, parentId: n.parentId, status: n.status, doneProvisional: n.doneProvisional, target: n.target, confidence: n.confidence,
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
  // The wait-check service's last pass (spec §4.2). Registered before the `:key` routes. Agent bearer or owner only;
  // it carries wait ids, source ids and reasons, never a message body.
  router.get('/work/projects/momentum/wait-check', (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.enabled()) { res.status(503).json({ error: 'project-momentum-off' }); return; }
    if (needsViewer(req, deps.bearerOk) !== 'owner') { res.status(403).json({ error: 'momentum-not-permitted' }); return; }
    const s = deps.waitCheckStatus ? deps.waitCheckStatus() : null;
    if (!s) { res.status(503).json({ error: 'wait-check-not-running', detail: 'The wait-check service runs on the Chief of Staff lease holder once the feature is on.' }); return; }
    res.json({ ...s, lastPassAt: s.lastPassAt ? new Date(s.lastPassAt).toISOString() : null });
  });
  router.get('/work/projects/:key/momentum', (req: Request, res: Response) => {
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
    const dashboardOwner = res.locals.dashboardScopedSession === true;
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
    const momentum = foldProjectMomentum(key, read.entries, now);
    const states = computeWaitStates(momentum, read.entries, now);
    res.json({
      schemaVersion: PROJECT_MOMENTUM_SCHEMA_VERSION,
      conversationKey: key,
      view: bearer ? 'neutral' : 'full',
      complete: couldNotCheck.length === 0,
      couldNotCheck,
      momentum: bearer ? neutralView(momentum) : momentum,
      states: bearer ? neutralStates(states) : states,
    } satisfies ProjectMomentumAnswer);
  });
}
