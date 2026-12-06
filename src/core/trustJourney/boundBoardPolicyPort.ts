/**
 * The Work Board side of the bound board-policy approval (docs/specs/bound-board-policy-approval.md).
 *
 * Built by the server and handed to the trust runtime. Every method reads the live board through
 * `getBoard` when called, so a board that starts after the trust runtime is still found, and a
 * board that is off answers plainly instead of approving anything.
 */
import { createHash } from 'node:crypto';
import type { WorkBoardService } from '../WorkBoardService.js';
import { cohortDigestOf } from '../WorkCardStore.js';
import type { TrustChange } from './TrustJourneyStore.js';
import { boundBoardPolicyCardText, type BoundCardFacts } from './boundBoardPolicyCard.js';

export type BoundChange = Extract<TrustChange, { kind: 'board-policy-bound' }>;

/** The card facts the sender chooses (row 2): the owner's quoted words and the window. Counts come from the board. */
export type BoundSendFacts = Omit<BoundCardFacts, 'startNow' | 'pausedOther'>;

/** Row 9: the default request window and its ceiling. */
export const BOUND_TTL_DEFAULT_MINUTES = 120;
export const BOUND_TTL_MAX_MINUTES = 720;
/** Row 1: a request or record larger than this is refused at proposal (replicated kinds cap at 80 KB). */
export const BOUND_MAX_BYTES = 72 * 1024;

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const sameList = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

export interface BoundPolicyPort {
  build(facts: BoundSendFacts): { ok: true; change: BoundChange } | { ok: false; reason: string; message: string };
  check(change: BoundChange): { ok: true } | { ok: false; stale: boolean; detail: string };
  /** `uncertain`: the record may still become durable, so no outcome may be written yet (recovery decides). */
  apply(change: BoundChange, c: { requestId: string; consumptionId: string }): Promise<{ ok: boolean; detail?: string; uncertain?: boolean }>;
  voidConsumption(consumptionId: string): Promise<boolean>;
  hasBound(consumptionId: string): boolean;
  /** Whether this consumption's bound record is the approval in force now (saved is not enough: a newer setting may supersede it). */
  inForce(consumptionId: string): boolean;
  rebuild(): BoundChange | null;
  ttlMs(): number;
}

export function createBoundPolicyPort(getBoard: () => WorkBoardService | null, now: () => number = Date.now): BoundPolicyPort {
  let lastFacts: BoundSendFacts | null = null;

  const build: BoundPolicyPort['build'] = (facts) => {
    const svc = getBoard();
    if (!svc) return { ok: false, reason: 'board-off', message: 'The work board is not running here, so no card was built.' };
    const base = svc.policyBase();
    if (!base.plainStrict) return { ok: false, reason: 'base-not-strict', message: 'The board setting is not the plain ask-every-card setting, so no card was built.' };
    const ttlMinutes = Math.min(Math.max(Math.round(facts.ttlMinutes || BOUND_TTL_DEFAULT_MINUTES), 1), BOUND_TTL_MAX_MINUTES);
    const cohort = svc.cardsReleasedUnder('outward-only');
    if (!cohort.length) return { ok: false, reason: 'nothing-waiting', message: 'No waiting agent-only card would start, so no card was built.' };
    const pausedIds = svc.pausedCardIds();
    const cardText = boundBoardPolicyCardText({ ...facts, ttlMinutes, startNow: cohort.length, pausedOther: pausedIds.length });
    const change: BoundChange = {
      kind: 'board-policy-bound', basePolicyRecordId: base.id, cohort, cohortDigest: cohortDigestOf(cohort), pausedIds,
      count: cohort.length, cardText, cardTextSha: sha(cardText),
    };
    if (Buffer.byteLength(JSON.stringify(change)) > BOUND_MAX_BYTES) {
      return { ok: false, reason: 'too-large', message: `${cohort.length} cards are too many to approve on one card. Nothing was sent.` };
    }
    lastFacts = { ...facts, ttlMinutes };
    return { ok: true, change };
  };

  return {
    build,
    check(change) {
      const svc = getBoard();
      if (!svc) return { ok: false, stale: false, detail: 'the work board is not running' };
      const base = svc.policyBase();
      if (base.id !== change.basePolicyRecordId || !base.plainStrict) return { ok: false, stale: true, detail: 'the board setting changed since this was shown' };
      if (cohortDigestOf(change.cohort) !== change.cohortDigest) return { ok: false, stale: false, detail: 'the card does not match its list' };
      if (!sameList(svc.cardsReleasedUnder('outward-only'), [...change.cohort].sort())) return { ok: false, stale: true, detail: 'the cards changed since this was shown' };
      return { ok: true };
    },
    async apply(change, c) {
      const svc = getBoard();
      if (!svc) return { ok: false, detail: 'the work board is not running' };
      const personKey = svc.ownerKey();
      if (!personKey) return { ok: false, detail: 'the team owner is not known on this machine' };
      const w = await svc.writeBoundPolicy({
        personKey, at: new Date(now()).toISOString(), requestId: c.requestId, consumptionId: c.consumptionId,
        basePolicyRecordId: change.basePolicyRecordId, cohortDigest: change.cohortDigest, cohort: change.cohort, pausedIds: change.pausedIds,
      });
      // Queued but not confirmed durable: it may still take effect. Not a failure; recovery settles it (apply or cancel).
      if (!w.ok && w.error === 'not-durable') return { ok: false, uncertain: true, detail: 'the approval may not be saved yet' };
      if (!w.ok) return { ok: false, detail: 'the approval could not be saved' };
      if (!w.inForce) return { ok: false, detail: 'superseded by a newer board setting' };
      return { ok: true, detail: `${change.count} cards may start` };
    },
    async voidConsumption(consumptionId) {
      const svc = getBoard();
      const personKey = svc?.ownerKey();
      if (!svc || !personKey) return false;
      return (await svc.writeVoid({ personKey, consumptionId })).ok;
    },
    hasBound(consumptionId) { return getBoard()?.hasBoundFor(consumptionId) ?? false; },
    inForce(consumptionId) { return getBoard()?.boundInForce()?.consumptionId === consumptionId; },
    rebuild() {
      if (!lastFacts) return null;
      const r = build(lastFacts);
      return r.ok ? r.change : null;
    },
    ttlMs() { return (lastFacts?.ttlMinutes ?? BOUND_TTL_DEFAULT_MINUTES) * 60_000; },
  };
}
