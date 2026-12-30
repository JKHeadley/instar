/**
 * Conversations hierarchy read routes (docs/specs/conversation-effort-hierarchy-v3.md §7.1–7.5).
 *
 *   GET /conversation-graph/roots?view=overview|all&q=&cursor=
 *   GET /conversation-graph/nodes/:ref?cursor=         (:ref = base64url canonical JSON NodeRef)
 *   GET /mobile/conversation-graph/roots …              (same bodies; device-signed)
 *   GET /mobile/conversation-graph/nodes/:ref …
 *   GET /{mobile/}conversation-graph/tree?cursor=        (owner: root efforts with children nested)
 *
 * Owner-only in v1. The caller supplies `resolveViewer`, which turns an authenticated request into
 * the owner's GraphViewer (dashboard owner proof, or a device signature resolved to the owner) or
 * null — and null is 403 `hierarchy-owner-only`, never a narrower view. This module never decides
 * who the viewer is, and never reads graph state except through the read model.
 *
 * Readiness comes from the read model's source (the increment-A proof runtime): until it is ready
 * every request is 503. Mounting this router does not make the feature available.
 *
 * AgentServer composes this router only behind the explicit read release
 * switch. Storage initialization does not expose it. Device-signed HTTP tests
 * cover the verifier admission; full AgentServer alive acceptance remains a
 * separate release gate, not an exemption claimed by this module.
 */
import { Router } from 'express';
import type { Request, Response } from 'express';
import { decodeRouteRef } from '../core/conversationGraph.js';
import type { ConversationGraphReadModel, GraphViewer, ReadResult, TreeProject } from '../core/conversationGraphRead.js';
import type { ChatMovePlaces } from './chatMovePlaces.js';

export interface ConversationGraphRouteDeps {
  model: ConversationGraphReadModel;
  /** The owner's viewer for this request, or null (not the owner, or not authenticated as such). */
  resolveViewer: (req: Request, surface: 'dashboard' | 'mobile') => GraphViewer | null;
  /**
   * The projects the Chief of Staff tracks, for the tree's Project label (work-front-doors §3.1). Absent, or
   * throwing, means the tree says `projects: 'unknown'` and labels nothing.
   */
  projects?: () => TreeProject[];
  /** What the Chief of Staff tree can say about the chats while the graph is not ready. */
  chatPlaces?: ChatMovePlaces;
}

function send(res: Response, r: ReadResult): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(r.status).json(r.body);
}

/**
 * A query value: absent → null; one string within bounds → the string; anything else (repeated,
 * array, object, too long) → INVALID_QUERY. Invalid values are refused, never treated as absent.
 */
const INVALID_QUERY = Symbol('invalid-query');
function param(v: unknown, max: number): string | null | typeof INVALID_QUERY {
  if (v === undefined) return null;
  return typeof v === 'string' && v.length <= max ? v : INVALID_QUERY;
}

/** The projects for one tree, or null when they cannot be read. */
export function readTreeProjects(read: (() => TreeProject[]) | undefined): TreeProject[] | null {
  if (!read) return null;
  try { const rows = read(); return Array.isArray(rows) ? rows : null; } catch {
    // @silent-fallback-ok — unreadable projects are reported in the body as projects:'unknown'; nothing is labelled.
    return null;
  }
}

/** The graph's own answer, unless it is not ready and the tree has one. */
function unlessPending(r: ReadResult, fromTree: () => ReadResult | null | undefined): ReadResult {
  return r.status === 503 && r.body.code === 'conversation-graph-pending' ? fromTree() ?? r : r;
}

export function createConversationGraphRouter(deps: ConversationGraphRouteDeps): Router {
  const router = Router();
  const authorizedSend = (req: Request, res: Response, surface: 'dashboard' | 'mobile', viewer: GraphViewer, result: ReadResult) => {
    const current = deps.resolveViewer(req, surface);
    if (!current) return void res.status(403).json({ code: 'hierarchy-owner-only' });
    if (current.principalKey !== viewer.principalKey || current.grantVersion !== viewer.grantVersion) {
      return void res.status(409).json({ code: 'cursor-stale', reason: 'grant-changed' });
    }
    if (result.status === 200 && 'correction' in result.body && current.hasFullCorrectionScope?.() !== true) {
      return void res.status(409).json({ code: 'cursor-stale', reason: 'grant-changed' });
    }
    send(res, result);
  };

  const refOf = (param: string) => decodeRouteRef(param) ?? deps.chatPlaces?.refOf(param) ?? null;

  for (const [prefix, surface] of [['/conversation-graph', 'dashboard'], ['/mobile/conversation-graph', 'mobile']] as const) {
    router.get(`${prefix}/roots`, (req: Request, res: Response) => {
      const viewer = deps.resolveViewer(req, surface);
      if (!viewer) return void res.status(403).json({ code: 'hierarchy-owner-only' });
      const view = req.query.view === 'all' ? 'all' : req.query.view === undefined || req.query.view === 'overview' ? 'overview' : null;
      if (!view) return void res.status(400).json({ code: 'invalid-view' });
      const q = param(req.query.q, 200);
      if (q === INVALID_QUERY) return void res.status(400).json({ code: 'invalid-query' });
      const cursor = param(req.query.cursor, 2048);
      if (cursor === INVALID_QUERY) return void res.status(409).json({ code: 'cursor-stale', reason: 'cursor-invalid' });
      authorizedSend(req, res, surface, viewer, unlessPending(deps.model.roots(viewer, { view, q, cursor }), () => deps.chatPlaces?.roots(viewer, { view, q, cursor })));
    });

    router.get(`${prefix}/nodes/:ref`, (req: Request, res: Response) => {
      const viewer = deps.resolveViewer(req, surface);
      if (!viewer) return void res.status(403).json({ code: 'hierarchy-owner-only' });
      const ref = refOf(req.params.ref);
      if (!ref) return void res.status(404).json({ code: 'not-found' });
      const cursor = param(req.query.cursor, 2048);
      if (cursor === INVALID_QUERY) return void res.status(409).json({ code: 'cursor-stale', reason: 'cursor-invalid' });
      authorizedSend(req, res, surface, viewer, unlessPending(deps.model.node(viewer, ref, { cursor }), () => deps.chatPlaces?.node(viewer, ref, cursor)));
    });

    router.get(`${prefix}/nodes/:ref/destinations`, (req: Request, res: Response) => {
      const viewer = deps.resolveViewer(req, surface);
      if (!viewer) return void res.status(403).json({ code: 'hierarchy-owner-only' });
      const ref = refOf(req.params.ref);
      if (!ref) return void res.status(404).json({ code: 'not-found' });
      const q = param(req.query.q, 200);
      if (q === INVALID_QUERY) return void res.status(400).json({ code: 'invalid-query' });
      const cursor = param(req.query.cursor, 2048);
      if (cursor === INVALID_QUERY) return void res.status(409).json({ code: 'cursor-stale', reason: 'cursor-invalid' });
      authorizedSend(req, res, surface, viewer, unlessPending(deps.model.destinations(viewer, ref, { q, cursor }), () => deps.chatPlaces?.destinations(viewer, ref, q, cursor)));
    });

    router.get(`${prefix}/tree`, (req: Request, res: Response) => {
      const viewer = deps.resolveViewer(req, surface);
      if (!viewer) return void res.status(403).json({ code: 'hierarchy-owner-only' });
      const cursor = param(req.query.cursor, 2048);
      if (cursor === INVALID_QUERY) return void res.status(409).json({ code: 'cursor-stale', reason: 'cursor-invalid' });
      const projects = readTreeProjects(deps.projects);
      authorizedSend(req, res, surface, viewer, unlessPending(deps.model.tree(viewer, { cursor, projects }), () => deps.chatPlaces?.tree(viewer, { cursor, projects })));
    });
  }

  return router;
}
