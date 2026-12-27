/**
 * Which acts on the work board may rest on the sign-in the dashboard page already holds, instead of a PIN typed
 * again for each card (docs/specs/mobile-console-device-signin.md §3.3a). The server decides, from the stored
 * card and the act; the page only learns the answer. Everything that is not listed here keeps the PIN.
 */
import type { Request } from 'express';
import { ASK_KIND_ACTS } from '../core/WorkCardStore.js';
import { isOwnerAct, type OwnerAct } from '../core/ownerActionLevels.js';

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

/** What a card that spends or goes outside names in its own `need`, one line each: the approval binds `need` and the phone shows it. */
const LABELS = ['action', 'amount', 'to'];
/** Any line a reader would take for one of them, however it is spaced, marked or written, so no second one can hide. */
const LABEL_LINE = /^[^\p{L}\p{N}]*(action|amount|to)\s*:(.*)$/iu;
/** One definite sum with the currency's three letters, so "$" or a bare number never has to be guessed: "USD 40.00", "0.65 EUR". */
const SUM = /^(?:[A-Z]{3} \d{1,9}(?:\.\d{1,2})?|\d{1,9}(?:\.\d{1,2})? [A-Z]{3})$/;
/**
 * The one answer to "does this card say what a yes on the phone would allow?", used for the offer, for the notice and
 * for the approval itself. Null: it does, or it needs no details (work inside the team). `spending`: it spends and lacks
 * a line or a definite sum, so no phone may approve it. `unknown`: it goes outside and does not say that nothing is
 * paid, so the page offers no phone for it. "Amount: none" counts only when the act is named and is not spending.
 */
export function missingForPhone(card: CardScope & { need: string }): 'spending' | 'unknown' | null {
  const spends = card.act === 'spend-over-budget';
  if (!spends && scopeReason(card) !== 'outward') return null;
  const missing = spends ? 'spending' : 'unknown';
  const lines = card.need.normalize('NFKC').replace(/\p{Cf}/gu, '').split(/[\n\r\v\f\u0085\u2028\u2029]/).map((l) => LABEL_LINE.exec(l));
  const named = LABELS.map((k) => lines.flatMap((m) => (m && m[1].toLowerCase() === k ? [m[2].trim()] : [])));
  if (named.some((n) => n.length !== 1 || !n[0])) return missing;
  const amount = named[1][0];
  if (SUM.test(amount) && /[1-9]/.test(amount)) return null;
  return amount === 'none' && !spends && isOwnerAct(card.act) ? null : missing;
}
export const MISSING_FOR_PHONE_WORDS = 'To let the owner decide this on the phone, name in `need`, one line each: "Action: …", "Amount: USD 40.00" (or "Amount: none" with an `act` that does not spend) and "To: …".';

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
