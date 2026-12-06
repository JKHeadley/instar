/**
 * Project Momentum S11 runtime hub (docs/specs/project-momentum-s11-purpose-review.md).
 *
 * server.ts main() is at the compiler's control-flow limit, so every S11 seam the server needs is reached through this
 * one module-level hub: the mesh command handlers (`purposeBrief`, `purposeBriefCurrent`, `purposeSpendHeld`), the mesh
 * sender, the capability gate, the use-time access filter and the reply-link stamping. Each slot is filled when the S11
 * runtime starts (startPurposeReviewRuntime, called from startProjectMomentumRuntime). Until then every seam answers its
 * safe default: the gate is closed, a mesh command is refused with `purpose-review-off`, the access filter withholds
 * every rating read from S11's own dispatch folder (the record is not held), and nothing is stamped.
 */
import path from 'node:path';
import type { MeshCommand, MeshCommandHandler, MachineId, MeshEnvelope } from '../core/MeshRpc.js';
import type { PurposeReview } from '../core/MomentumPurposeReview.js';

/** The S11 mesh command types (router-only family, §8, §12). */
export const PURPOSE_MESH_COMMANDS = ['purposeBrief', 'purposeBriefCurrent', 'purposeSpendHeld'] as const;
export type PurposeMeshCommandType = typeof PURPOSE_MESH_COMMANDS[number];

export type PurposeMeshSend = (machineId: MachineId, command: MeshCommand, opts?: { timeoutMs?: number }) => Promise<{ ok: boolean; result?: unknown; reason?: string; status?: number }>;

/** The reply-link seam the three instrumented reply paths call (§5). Metadata only: never refuses or changes a send. */
export interface PurposeReplyLinkSeam {
  /** A message was delivered to a session (records it in the session's current turn; mints a request id for an owner message). */
  delivered(input: { sessionName: string; messageId: string; conversationKey: string | null; fromOwner: boolean; requestId?: string | null; at?: number }): void;
  /** The parent's turn-end capture for a session: the next delivered message starts a new turn. */
  turnEnded(sessionName: string, at?: number): void;
  /** The id to stamp as `purposeReplyOf` on an outgoing reply, or null. Never throws. */
  stampFor(input: { sessionName: string | null; candidate?: unknown; path: 'telegram-reply' | 'app-reply' | 'messages-send' }): string | null;
  /**
   * Record a stamp on the stored outgoing message, keyed by that message's own stored id (S11's reply-link sidecar, so
   * the send pipeline itself is never changed). Optional; never throws.
   */
  attach?(input: { path: 'telegram-reply' | 'app-reply' | 'messages-send'; conversationKey: string | null; outgoingMessageId: string; sessionName: string | null; purposeReplyOf: string; at?: number }): void;
}

export type RouteAnswer = { status: number; body: Record<string, unknown> };
export interface PurposeRouteOps {
  recordAdjudication(body: { subjectRef: unknown; adjudication: unknown; adjudicator: unknown }): RouteAnswer;
  attribution(): Record<string, unknown> | null;
  /** The owner's verified assessment of a verdict, relayed by the Chief of Staff (§10 Accuracy over time). */
  ownerAssessment(body: Record<string, unknown>): RouteAnswer;
  /** The Chief of Staff accepts, or re-raises for one more cycle, an ordinary node's tree mismatch (§8). */
  mismatch(body: Record<string, unknown>): RouteAnswer;
  cutover(body: Record<string, unknown>): Promise<RouteAnswer>;
  rollback(body: Record<string, unknown>): RouteAnswer;
}

export interface PurposeReviewHubSlots {
  gateOpen: (() => boolean) | null;
  handlers: Partial<Record<PurposeMeshCommandType, MeshCommandHandler>>;
  send: PurposeMeshSend | null;
  accessFilter: ((review: PurposeReview, dir: string | null) => PurposeReview | null) | null;
  replyLink: PurposeReplyLinkSeam | null;
  /** The S11 dispatch folder for this agent, so the filter is keyed on the configured dir (§7), not on the flag. */
  dispatchDir: string | null;
  /** The purpose coverage report (§9) and this machine's pre-push worktree reading (§6), for the routes. */
  coverage: (() => Record<string, unknown>) | null;
  prePushReading: ((tmuxSession: string) => Promise<{ outcome: string }>) | null;
  /** Bearer route operations the running review answers (adjudications, owner assessments, mismatches, cutover). */
  routeOps: PurposeRouteOps | null;
  /** The documents feature (DocumentService.create as the owner-reach bearer), set where the service is built. */
  publishDoc: ((input: { title: string; markdown: string; primary: string }) => { ok: boolean; id?: string }) | null;
}

const slots: PurposeReviewHubSlots = { gateOpen: null, handlers: {}, send: null, accessFilter: null, replyLink: null, dispatchDir: null, coverage: null, prePushReading: null, publishDoc: null, routeOps: null };

/**
 * §5 Request ids: the id the Chief of Staff's request path mints for a request it sends a session. A Momentum wake or
 * Momentum brief travels the same path and is minted as Momentum's (`momentum-`); every other request is the Chief of
 * Staff's (`cos-`). Owner messages are minted `req-` at intake (PurposeReplyLink). The prefix names the requester.
 */
export function mintPurposeRequestId(text: string, idempotencyKey: string): string {
  const safe = String(idempotencyKey).replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 80) || 'x';
  return /^\s*\[Project Momentum/.test(text) ? `momentum-${safe}` : `cos-${safe}`;
}

/** §5: the id minted at intake for a request one project's session sends another (`prj-<conversationKey>-<message id>`). */
export function projectPurposeRequestId(fromConversationKey: string, messageId: string): string {
  return `prj-${fromConversationKey}-${String(messageId).replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 80) || 'x'}`;
}

/** The S11 dispatch folder under a state directory (§7). */
export function purposeDispatchDir(stateDir: string): string { return path.join(stateDir, 'state', 'purpose-review'); }
/** The S11 observe folder under a state directory (§7). No configuration ever points S8 here. */
export function purposeObserveDir(stateDir: string): string { return path.join(stateDir, 'state', 'purpose-review-observe'); }

export const purposeReviewHub = {
  /** The capability gate (§1). Closed until the runtime starts. Never throws. */
  gateOpen(): boolean {
    try { return slots.gateOpen?.() === true; } catch { return false; } // @silent-fallback-ok: an unreadable gate is closed, so nothing S11 runs
  },
  /** The mesh handlers server.ts spreads into its dispatcher; each refuses until the runtime fills it. */
  meshHandlers(): Partial<Record<MeshCommand['type'], MeshCommandHandler>> {
    const out: Partial<Record<string, MeshCommandHandler>> = {};
    for (const t of PURPOSE_MESH_COMMANDS) {
      out[t] = (cmd: MeshCommand, sender: MachineId, env: MeshEnvelope) => {
        const h = slots.handlers[t];
        if (!h) return { ok: false, reason: 'purpose-review-off' };
        return h(cmd, sender, env);
      };
    }
    return out as Partial<Record<MeshCommand['type'], MeshCommandHandler>>;
  },
  /** server.ts's mesh-client block hands its signed sender over once. */
  setSend(send: PurposeMeshSend | null): void { slots.send = send; },
  send(): PurposeMeshSend | null { return slots.send; },
  /** The priority register and the suggestion pass call this on every read (§7, F20). */
  accessFilter(review: PurposeReview | null, configuredDir: string | null, stateDir: string): PurposeReview | null {
    if (!review) return review;
    try {
      if (slots.accessFilter) return slots.accessFilter(review, configuredDir);
    } catch {
      // @silent-fallback-ok: a filter that throws withholds every rating from S11's folder below (fail closed), never serves one
    }
    // Not started (or failed): files from S11's own dispatch folder are withheld, since no record is held here to check
    // them against; any other configured folder passes as today (§7).
    const dispatch = slots.dispatchDir ?? purposeDispatchDir(stateDir);
    if (configuredDir && path.resolve(configuredDir) === path.resolve(dispatch)) return { ...review, results: new Map() };
    return review;
  },
  replyLink(): PurposeReplyLinkSeam | null { return slots.replyLink; },
  coverage(): Record<string, unknown> | null { return slots.coverage ? slots.coverage() : null; },
  routeOps(): PurposeRouteOps | null { return slots.routeOps; },
  /** Publish one document; refused (ok:false) when the documents feature is not running here. Never throws. */
  publishDoc(input: { title: string; markdown: string; primary: string }): { ok: boolean; id?: string } {
    if (!slots.publishDoc) return { ok: false };
    try { return slots.publishDoc(input); } catch { return { ok: false }; } // @silent-fallback-ok: a refused document is reported by its caller as not published, never as published
  },
  prePushReading(tmuxSession: string): Promise<{ outcome: string }> { return slots.prePushReading ? slots.prePushReading(tmuxSession) : Promise.resolve({ outcome: 'off' }); },
  /** Fill one or more slots (the runtime and tests). */
  register(part: Partial<PurposeReviewHubSlots>): void {
    if (part.handlers) slots.handlers = { ...slots.handlers, ...part.handlers };
    if (part.gateOpen !== undefined) slots.gateOpen = part.gateOpen;
    if (part.send !== undefined) slots.send = part.send;
    if (part.accessFilter !== undefined) slots.accessFilter = part.accessFilter;
    if (part.replyLink !== undefined) slots.replyLink = part.replyLink;
    if (part.dispatchDir !== undefined) slots.dispatchDir = part.dispatchDir;
    if (part.coverage !== undefined) slots.coverage = part.coverage;
    if (part.prePushReading !== undefined) slots.prePushReading = part.prePushReading;
    if (part.publishDoc !== undefined) slots.publishDoc = part.publishDoc;
    if (part.routeOps !== undefined) slots.routeOps = part.routeOps;
  },
  /** Test seam. */
  resetForTests(): void { slots.gateOpen = null; slots.handlers = {}; slots.send = null; slots.accessFilter = null; slots.replyLink = null; slots.dispatchDir = null; slots.coverage = null; slots.prePushReading = null; slots.publishDoc = null; slots.routeOps = null; },
};
