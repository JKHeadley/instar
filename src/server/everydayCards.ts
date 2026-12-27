/**
 * Which acts on the work board may rest on the sign-in the dashboard page already holds, instead of a PIN typed
 * again for each card (docs/specs/mobile-console-device-signin.md §3.3a). The server decides, from the stored
 * card and the act; the page only learns the answer. Everything that is not listed here keeps the PIN.
 */
import type { Request } from 'express';
import { ASK_KIND_ACTS } from '../core/WorkCardStore.js';
import type { OwnerAct } from '../core/ownerActionLevels.js';

/** Why an act needs the PIN itself. The page turns each into one plain sentence. */
export type PinReason = 'removes' | 'stops-asking' | 'phone-only' | 'outward' | 'sensitive-act' | 'not-everyday';

const EVERYDAY_TAPS: ReadonlySet<unknown> = new Set(['approve', 'answer', 'hold', 'unhold', 'retry', 'confirm-done', 'archive', 'unarchive', 'reopen', 'withdraw-approval']);

/** The two facts that decide it: whether the card sends something out or spends, and what it asks the owner to allow. */
export interface CardScope { outward?: unknown; act?: unknown }

/** Anything but an explicit `outward: false` counts as outward, and a named act must be one of the everyday ones. */
function scopeReason(c: CardScope): PinReason | null {
  if (c.outward !== false) return 'outward';
  if (c.act !== undefined && c.act !== null && !ASK_KIND_ACTS.includes(c.act as OwnerAct)) return 'sensitive-act';
  return null;
}

/** Null when this one tap may rest on the page's sign-in. The exclusions come before the list of taps. */
export function tapPinReason(card: CardScope, phoneOnly: boolean, body: Record<string, unknown>): PinReason | null {
  if (body.action === 'redact') return 'removes';
  if (body.stopAskingAbout !== undefined || body.askKindShown !== undefined) return 'stops-asking';
  if (phoneOnly) return 'phone-only';
  return scopeReason(card) ?? (EVERYDAY_TAPS.has(body.action) ? null : 'not-everyday');
}

/** A new card: only with `outward: false` said in the request, because a person's card is outward when nothing is said. */
export function createPinReason(body: Record<string, unknown>): PinReason | null { return scopeReason(body); }

/** A change is judged by the card as it is AND as it would be, so it crosses the border in neither direction. */
export function editPinReason(card: CardScope, fields: Record<string, unknown>): PinReason | null {
  return scopeReason(card) ?? scopeReason({ outward: fields.outward ?? card.outward, act: fields.act ?? card.act });
}

/** What the page sent along: a sign-in with the PIN, one with the owner's phone, one that no longer counts, or none. */
export type PageProof = 'pin' | 'presence' | 'expired' | null;

export function pageProofOf(req: Request, verify: {
  /** The proof a PIN unlock hands out (X-Instar-Operator-Session). */
  unlock: (token: string) => boolean;
  /** The everyday-card proof of a sign-in from the owner's phone (X-Instar-Everyday-Proof), bound to that sign-in's bearer. */
  phone: (token: string, bearer: string) => boolean;
}): PageProof {
  const unlock = req.headers['x-instar-operator-session'];
  const phone = req.headers['x-instar-everyday-proof'];
  if (unlock === undefined && phone === undefined) return null;
  if (typeof unlock === 'string' && verify.unlock(unlock)) return 'pin';
  const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
  if (typeof phone === 'string' && bearer && verify.phone(phone, bearer)) return 'presence';
  return 'expired';
}
