/**
 * graph-owner-groups-recreate §2.6 step 4: the replay engine.
 *
 * Re-creates each planned group in a fixed order: create, title, place its one conversation, set it as the main
 * conversation. Groups run in parallel (at most `maxInFlight`); steps within a group run in order. Everything the
 * engine touches goes through ports, so the rules here are tested on their own:
 *   - every change is exactly the next step of its manifest entry (built here, never taken from outside);
 *   - request ids are logical step ids `planHash:oldGroupId:step`, stable across a resume and a continuation;
 *   - a group's create starts only if enough lifetime remains (the start margin);
 *   - a conversation that already has any placement is skipped before anything is created; at the placement step
 *     and again at commit its heads must be empty or exactly this run's own event; the main-conversation step
 *     requires its placement to still be the sole head;
 *   - named refusals skip a group with a final reason; a missing observation or a slow commit is transient;
 *   - nothing is guessed: a group that cannot be completed is reported with its last committed step.
 */
import type { RecreateEntry } from './GraphOwnerRecreatePlan.js';

export type RecreateStep = 'create' | 'title' | 'place' | 'main';
export const RECREATE_STEPS: readonly RecreateStep[] = ['create', 'title', 'place', 'main'];

export interface ConversationRef { kind: 'conversation'; platform: 'telegram'; chatId: string; topicId: number }
export interface PlacementHead { eventId: string; byThisRun: boolean }

export type StepOutcome =
  | { state: 'committed'; createdEffortId?: string; placementEventId?: string }
  | { state: 'refused'; code: string }
  | { state: 'pending' };

export interface ReplayPorts {
  now(): number;
  /** Submit one exact change under the run's approval (re-verified by the port before recording). */
  submit(requestId: string, change: Record<string, unknown>): Promise<StepOutcome>;
  /** Poll a submitted step's state. */
  poll(requestId: string): Promise<StepOutcome>;
  /** Has the fresh publication observed this conversation yet? */
  observed(conversation: ConversationRef): Promise<boolean>;
  /** Current placement heads of the conversation. */
  /** null: the graph cannot answer right now (not ready); the engine waits, bounded by the no-progress window. */
  placementHeads(conversation: ConversationRef): Promise<PlacementHead[] | null>;
  sleep(ms: number): Promise<void>;
}

export interface ReplayOptions {
  planHash: string;
  entries: RecreateEntry[];
  /** Absolute end of the run's lifetime (ms). */
  lifetimeEndsAt: number;
  /** A group's create needs at least this much lifetime left (4 steps x the no-progress window). */
  startMarginMs: number;
  /** With no progress for this long, a wait gives up and the group is skipped (transient). */
  noProgressMs: number;
  maxInFlight: number;
  /** Steps already committed by an earlier run of this same plan (resume / continuation), by logical id. */
  priorCommitted?: Record<string, { createdEffortId?: string; placementEventId?: string }>;
}

export type GroupResult =
  | { oldGroupId: string; state: 'recreated'; effortId: string }
  | { oldGroupId: string; state: 'skipped'; reason: string; transient: boolean; lastCommittedStep: RecreateStep | null; effortId: string | null };

export const logicalStepId = (planHash: string, oldGroupId: string, step: RecreateStep) => `${planHash.slice(0, 24)}:${oldGroupId}:${step}`;

const conversationOf = (e: RecreateEntry): ConversationRef => ({ kind: 'conversation', platform: 'telegram', chatId: e.conversation.chatId, topicId: e.conversation.topicId });

/** Build the exact change for one step. Nothing else is ever submitted under the approval. */
export function stepChange(step: RecreateStep, e: RecreateEntry, ctx: { effortId?: string; placementEventId?: string }): Record<string, unknown> {
  const effort = () => { if (!ctx.effortId) throw new Error('recreate-step-out-of-order'); return { kind: 'effort', id: ctx.effortId }; };
  switch (step) {
    case 'create': return { kind: 'create-effort', projectScope: [] };
    case 'title': return { kind: 'set-effort-title', effort: effort(), baseVersion: 0, title: e.title };
    case 'place': return { kind: 'set-primary-placement', subject: conversationOf(e), parent: effort(), replacesPlacementEventIds: [] };
    case 'main': {
      if (!ctx.placementEventId) throw new Error('recreate-step-out-of-order');
      return { kind: 'set-front-door', effort: effort(), conversation: conversationOf(e), replacesFrontDoorEventIds: [], observedPlacementEventIds: [ctx.placementEventId] };
    }
  }
}

export async function replayGroups(opts: ReplayOptions, ports: ReplayPorts): Promise<GroupResult[]> {
  const results: GroupResult[] = new Array(opts.entries.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= opts.entries.length) return;
      results[i] = await replayOne(opts.entries[i], opts, ports);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.maxInFlight, opts.entries.length)) }, worker));
  return results;
}

async function waitUntil(pred: () => Promise<boolean>, opts: ReplayOptions, ports: ReplayPorts): Promise<boolean> {
  let delay = 5_000;
  const giveUpAt = Math.min(ports.now() + opts.noProgressMs, opts.lifetimeEndsAt);
  for (;;) {
    if (await pred()) return true;
    if (ports.now() >= giveUpAt) return false;
    await ports.sleep(Math.min(delay, Math.max(0, giveUpAt - ports.now())));
    delay = Math.min(delay * 2, 60_000);
  }
}

async function replayOne(e: RecreateEntry, opts: ReplayOptions, ports: ReplayPorts): Promise<GroupResult> {
  const prior = opts.priorCommitted ?? {};
  const ctx: { effortId?: string; placementEventId?: string } = {};
  let last: RecreateStep | null = null;
  const conversation = conversationOf(e);
  const skip = (reason: string, transient: boolean): GroupResult => ({ oldGroupId: e.oldGroupId, state: 'skipped', reason, transient, lastCommittedStep: last, effortId: ctx.effortId ?? null });
  // A graph that cannot answer right now is waited for, never read as "no placement" (which would be unsafe).
  const headsNow = async (): Promise<PlacementHead[] | null> => {
    let heads: PlacementHead[] | null = null;
    return await waitUntil(async () => { heads = await ports.placementHeads(conversation); return heads !== null; }, opts, ports) ? heads : null;
  };

  for (const step of RECREATE_STEPS) {
    const id = logicalStepId(opts.planHash, e.oldGroupId, step);
    const done = prior[id];
    if (done) { if (done.createdEffortId) ctx.effortId = done.createdEffortId; if (done.placementEventId) ctx.placementEventId = done.placementEventId; last = step; continue; }
    if (ports.now() >= opts.lifetimeEndsAt) return skip('lifetime-ended', true);
    if (step === 'create') {
      if (opts.lifetimeEndsAt - ports.now() < opts.startMarginMs) return skip('start-margin', true);
      if (!await waitUntil(() => ports.observed(conversation), opts, ports)) return skip('conversation-not-observed', true);
      const heads = await headsNow(); if (!heads) return skip('graph-not-ready', true);
      if (heads.length > 0) return skip('placement-by-other', false);
    }
    if (step === 'place') {
      const heads = await headsNow(); if (!heads) return skip('graph-not-ready', true);
      if (heads.some(h => !h.byThisRun)) return skip('placement-changed', false);
    }
    if (step === 'main') {
      const heads = await headsNow(); if (!heads) return skip('graph-not-ready', true);
      if (!(heads.length === 1 && heads[0].eventId === ctx.placementEventId)) return skip('placement-changed', false);
    }
    let outcome = await ports.submit(id, stepChange(step, e, ctx));
    if (outcome.state === 'pending') {
      const ok = await waitUntil(async () => { outcome = await ports.poll(id); return outcome.state !== 'pending'; }, opts, ports);
      if (!ok) return skip('commit-pending', true);
    }
    // Every refusal is final: an unknown code is never retried, so nothing can loop on it. Only a missing
    // observation or a commit still pending is transient (retried by the run's commitment, bounded).
    if (outcome.state === 'refused') return skip(outcome.code, false);
    if (outcome.state !== 'committed') return skip('commit-pending', true);
    if (step === 'create') { if (!outcome.createdEffortId) return skip('create-without-id', false); ctx.effortId = outcome.createdEffortId; }
    if (step === 'place') {
      if (!outcome.placementEventId) return skip('placement-without-id', false);
      ctx.placementEventId = outcome.placementEventId;
      const heads = await headsNow(); if (!heads) return skip('graph-not-ready', true);
      if (!(heads.length === 1 && heads[0].eventId === ctx.placementEventId)) return skip('placement-changed', false);
    }
    last = step;
  }
  return { oldGroupId: e.oldGroupId, state: 'recreated', effortId: ctx.effortId! };
}
