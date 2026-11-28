/**
 * Project Momentum read route (docs/specs/project-momentum-registry-additions.md §7, step-1 slice S1).
 *
 * `GET /work/projects/:key/momentum` returns the folded momentum state for one project.
 * - It answers 503 `project-momentum-off` while `projectMomentum.enabled` is off.
 * - Only the owner, or the agent's bearer token, gets the view. Others get an empty, complete
 *   answer, the same rule as the Work page's project names (§7 Read).
 * - When the union read is incomplete, the answer says so in `couldNotCheck` and never reports
 *   a project as stalled or empty.
 *
 * This route only reads. The write routes, judge, wait checks and wakes come in later slices.
 */
import type { Request, Response, Router } from 'express';
import { isValidConversationKey } from '../core/ChiefOfStaffStore.js';
import { foldProjectMomentum, type ProjectMomentumView } from '../core/ProjectMomentumFold.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import { needsViewer } from './needsRoutes.js';

export const PROJECT_MOMENTUM_SCHEMA_VERSION = 1;

export interface ProjectMomentumRouteDeps {
  enabled: () => boolean;
  readUnion: () => MomentumUnionRead;
  bearerOk: (req: Request) => boolean;
}

export interface ProjectMomentumAnswer {
  schemaVersion: number;
  conversationKey: string;
  complete: boolean;
  couldNotCheck: string[];
  momentum: ProjectMomentumView | null;
}

export function mountProjectMomentumRoutes(router: Router, deps: ProjectMomentumRouteDeps): void {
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
    const role = needsViewer(req, deps.bearerOk);
    if (!role) {
      res.status(403).json({ error: 'momentum-viewer-unknown', detail: 'This phone is not linked to a person on this agent.' });
      return;
    }
    if (role !== 'owner') {
      res.json({ schemaVersion: PROJECT_MOMENTUM_SCHEMA_VERSION, conversationKey: key, complete: true, couldNotCheck: [], momentum: null } satisfies ProjectMomentumAnswer);
      return;
    }
    const read = deps.readUnion();
    const momentum = foldProjectMomentum(key, read.entries);
    res.json({
      schemaVersion: PROJECT_MOMENTUM_SCHEMA_VERSION,
      conversationKey: key,
      complete: read.complete,
      couldNotCheck: read.complete ? [] : [read.reason ?? 'read-failed'],
      momentum,
    } satisfies ProjectMomentumAnswer);
  });
}
