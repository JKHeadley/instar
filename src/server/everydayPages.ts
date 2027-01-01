/**
 * Which acts on the dashboard's other pages may rest on the sign-in the page already holds
 * (docs/specs/mobile-console-device-signin.md §3.3b). The work board has its own rules in everydayCards.ts; this is
 * the ONE list for every other page, so no page and no route decides it alone. An act that is not listed, or whose
 * facts are unclear, keeps the PIN.
 */
import type { Request, Response } from 'express';
import { pageProofOf, type PageProof } from './everydayCards.js';
import type { MandatePinOptions } from './mandatePin.js';

/** Why an act keeps the PIN. The page turns each into one plain sentence. */
export type PagePinReason = 'removes' | 'harmed' | 'gives-more' | 'not-everyday';

/** What the server itself knows about the act: the stored record or the bound plan, never a sentence from the page. */
export type PageActFacts = Readonly<Record<string, unknown>>;

const EVERYDAY_IDEAS: ReadonlySet<unknown> = new Set(['decline', 'later', 'start-spec', 'split', 'watchlist-add']);
const always = (): null => null;

const RULES = {
  // Learned
  'skill.verdict': always,
  'correction.words': always,
  'skill.pending': (f) => (f.harm === false ? null : 'harmed'),
  'skill.unlock': always,
  'skill.lifecycle': () => 'not-everyday',
  'skill.restore': (f) => (f.harm === false ? null : 'harmed'),
  // Ideas and Development
  'idea.plan': (f) => (EVERYDAY_IDEAS.has(f.action) ? null : 'gives-more'),
  'triage.plan': (f) => (f.action === 'ignore-live' && f.enabled === false ? null : 'gives-more'),
  'model.authority': (f) => (f.action === 'revoke' ? null : 'gives-more'),
  'verify.peer-counts-again': always,
  'verify.out-of-line-seen': always,
  // What he may look at and what reaches him
  'conversations.look': always,
  'messages.log': always,
  'messages.footer': always,
  'usage.look': always,
  'notifications.choose': always,
  // Work that goes on
  'chief.still-here': always,
  'project.page': always,
  'project.app': (f) => (f.answer === 'detach' || f.answer === 'decline' ? null : 'gives-more'),
  'machine.care': always,
  // Permissions: a no, or less than before
  'request.decline': always,
  'slip.end': (f) => (f.destroys === false ? null : 'removes'),
  'guard.risk-ended': always,
  'pairing.not-them': always,
  'sign-in-repair': (f) => ((f.action === undefined || f.action === 'configure') && f.mode === 'approval' ? null : 'gives-more'),
} satisfies Record<string, (facts: PageActFacts) => PagePinReason | null>;

export type PageAct = keyof typeof RULES;

/** What let an act through: a PIN sent with it, the PIN sign-in of the page, or the sign-in from the owner's phone. */
export type PageProven = 'pin' | 'page' | 'phone';
/** How a record names it. */
export const PAGE_PROOF_REF: Record<PageProven, string> = { pin: 'dashboard-pin', page: 'dashboard-sign-in', phone: 'phone-sign-in' };

/** Null when the act may rest on the page's sign-in. */
export function pagePinReason(act: PageAct, facts: PageActFacts = {}): PagePinReason | null {
  const rule = Object.hasOwn(RULES, act) ? RULES[act] as (f: PageActFacts) => PagePinReason | null : null;
  return rule ? rule(facts) : 'not-everyday';
}

export interface PageGateDeps {
  verifyDashboardOperatorSession?: (token: string | undefined) => boolean;
  verifyEverydayCardProof?: (token: string, bearer: string) => boolean;
}

export interface PageGate {
  /**
   * For a page that asks once and stays open: a PIN sign-in counts for all of it, as before; the sign-in from the
   * owner's phone counts for the everyday acts only.
   */
  signedIn(req: Request, act: PageAct, facts?: PageActFacts): boolean;
  /** The same, and which sign-in it was, for a record that names it. */
  signedInBy(req: Request, act: PageAct, facts?: PageActFacts): Exclude<PageProven, 'pin'> | false;
  /**
   * For one act that carried a PIN of its own. A PIN in the request is checked exactly as before. Without one, an
   * everyday act rests on the page's sign-in, and any other act is told that it needs the PIN and why. Answers what
   * proved it. False: the refusal is already written.
   */
  allowed(req: Request, res: Response, act: PageAct, facts: PageActFacts, checkPin: (opts: MandatePinOptions) => boolean): PageProven | false;
}

export function createPageGate(deps: PageGateDeps): PageGate {
  const proofOf = (req: Request): PageProof => pageProofOf(req, {
    unlock: (token) => deps.verifyDashboardOperatorSession?.(token) === true,
    phone: (token, bearer) => deps.verifyEverydayCardProof?.(token, bearer) === true,
  });
  const signedInBy: PageGate['signedInBy'] = (req, act, facts) => {
    const proof = proofOf(req);
    return proof === 'pin' ? 'page' : proof === 'presence' && pagePinReason(act, facts) === null ? 'phone' : false;
  };
  return {
    signedInBy,
    signedIn: (req, act, facts) => signedInBy(req, act, facts) !== false,
    allowed(req, res, act, facts, checkPin) {
      if (((req.body ?? {}) as { pin?: unknown }).pin !== undefined) return checkPin({}) && 'pin';
      const why = pagePinReason(act, facts);
      const proof = why ? null : proofOf(req);
      if (proof === 'expired') {
        res.status(401).json({ error: 'operator-session-expired', message: 'The sign-in of this page ran out. Enter your PIN once more.' });
        return false;
      }
      if (proof) return proof === 'pin' ? 'page' : 'phone';
      return checkPin({ missing: why ? { proof: 'pin', why } : { proof: 'sign-in' } }) && 'pin';
    },
  };
}
