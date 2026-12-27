// One owner act, with the least asking (docs/specs/mobile-console-device-signin.md §3.3a the work board, §3.3b every other page).
// The page sends the act with the sign-in it already holds. The server alone decides whether that is enough; when it
// is not, it says what is missing: a sign-in (asked once, then remembered for 15 minutes) or the PIN for this one act.

import { askPin, cardProofHeaders, forgetCardProof, rememberCardProof } from './ui.js';
import { redeemTicket } from './ticket-model.js';

export const SIGNED_IN_WORDS = 'After this, everyday cards need no PIN for 15 minutes while this page stays open.';
/** The same for the other pages. */
export const PAGE_SIGNED_IN_WORDS = 'After this, everyday things need no PIN for 15 minutes while this page stays open.';
/** One line why this act needs the PIN itself; the keys are the server's PinReason and PagePinReason. */
export const PIN_WORDS = {
  outward: 'This one sends something outside or costs money, so it needs your PIN.',
  removes: 'This cannot be undone, so it needs your PIN.',
  'stops-asking': 'This records that you do not want to be asked again, so it needs your PIN.',
  'sensitive-act': 'This card asks for more than everyday work, so it needs your PIN.',
  'gives-more': 'This allows more than before, so it needs your PIN.',
  harmed: 'This skill was stopped before and may have done harm, so it needs your PIN.',
};

const PHONE_WAIT_MS = 60_000;
// The work board says `person-required`, sometimes without naming the proof; the other pages always name it.
const wants = (res, proof) => res.status === 403 && (res.data?.proof || (res.data?.error === 'person-required' ? 'pin' : null)) === proof;

/**
 * Inside the Instar app a tap can use the unlock of the phone instead of the PIN: the app gives one single-use ticket or
 * null, and it is redeemed like the one at the start of the page. No app, an older app, a refusal or no answer = false,
 * and the PIN is asked as before. Taps at the same moment share one ticket.
 */
let asking = null;
export function signInWithPhone() {
  asking ||= freshSignIn().catch(() => false).finally(() => { asking = null; }); // @silent-fallback-ok: the PIN sheet follows
  return asking;
}
async function freshSignIn() {
  const app = globalThis.window?.webkit?.messageHandlers?.instarFreshSignIn;
  if (!app) return false;
  let timer;
  const ticket = await Promise.race([app.postMessage({}), new Promise((r) => { timer = setTimeout(r, PHONE_WAIT_MS, null); })]).finally(() => clearTimeout(timer));
  if (typeof ticket !== 'string' || !ticket || ticket.length > 128) return false;
  let kept = false;
  // The proof counts only together with the sign-in it came with. When that is not the one this page uses, the PIN is asked.
  await redeemTicket((path, options) => fetch(path, options), ticket, (data) => {
    if (data.token !== localStorage.getItem('instar_token')) return;
    rememberCardProof(data); kept = !!cardProofHeaders();
  });
  return kept;
}

/**
 * `post(extraBody, headers)` sends the act and resolves to { status, data }. Resolves to that answer, or to null when
 * the person closed the PIN sheet. `signInFirst`: never send without a proof, for a request that would count as the
 * agent's own without one (making a card). `stillWanted`: false once the person closed the form;
 * asked before and after each question to the phone. A PIN sheet takes the form's place itself: from then on closing that sheet is the no.
 * `refused(res)`: true for an answer that means the sign-in did not count, where a route says so in its own words.
 * `onPhone(res, pin)`: asked first when the server says a phone can decide this act. Resolves to the answer to go on with, to null when
 * the person closed it, or to 'pin' for the PIN after all; `pin`: false where the server takes no PIN for it.
 * `isCurrent`: false once the place the question belongs to is gone; then no PIN sheet opens and an open one closes.
 */
export async function sendAsOwner(post, { title, explain, signInFirst = false, stillWanted = () => true, signedInWords = SIGNED_IN_WORDS, refused = () => false, onPhone = null, isCurrent = () => true }) {
  let pinShown = false;
  const wanted = () => pinShown || stillWanted();
  const signIn = () => { pinShown = true; return askPin({ title, explain: `${explain} ${signedInWords}`, adapter: 'session', isCurrent }); };
  if (signInFirst && !cardProofHeaders()) {
    const byPhone = await signInWithPhone();
    if (!wanted() || (!byPhone && !(await signIn()))) return null;
  }
  const held = cardProofHeaders();
  if (signInFirst && !held) return null;
  let res = await post({}, held || {});
  // Each way once, and only after an answer that says nothing was done; a refusal after the PIN is shown, not repeated.
  for (const way of [signInWithPhone, signIn]) {
    const expired = (res.status === 401 && res.data?.error === 'operator-session-expired') || refused(res);
    if (expired) forgetCardProof();
    if (!expired && !wants(res, 'sign-in')) break;
    if (!wanted()) return null;
    if (way === signIn && onPhone && res.data?.phone) {
      const byPhone = await onPhone(res, true);
      if (byPhone !== 'pin') return byPhone;
      pinShown = true;
    }
    const done = await way();
    if (!wanted()) return null;
    if (!done && way === signIn) return null;
    const headers = done && cardProofHeaders();
    if (headers) res = await post({}, headers);
  }
  if (onPhone && res.data?.phone && (wants(res, 'pin') || res.data.error === 'phone-only-card')) {
    if (!wanted()) return null;
    const byPhone = await onPhone(res, res.data.error !== 'phone-only-card');
    if (byPhone !== 'pin') return byPhone;
  }
  if (wants(res, 'pin')) {
    if (!wanted()) return null;
    const pin = await askPin({ title, explain: [explain, PIN_WORDS[res.data.why]].filter(Boolean).join(' '), isCurrent });
    if (!pin || !pin.pin) return null;
    res = await post({ pin: pin.pin }, {});
    pin.pin = '';
  }
  return res;
}

const place = () => globalThis.location?.hash;
/** The sign-in a page asks for before it shows something: the phone's inside the app, otherwise the PIN once. */
export async function signInToLook({ title, explain }) {
  const at = place(), isCurrent = () => place() === at;
  if (!cardProofHeaders() && await signInWithPhone()) return isCurrent();
  return isCurrent() && !!(await askPin({ title, explain, adapter: 'session', isCurrent }));
}

/**
 * One owner act of any page but the work board. Answers { ok, status, data, reason }, or null when the person closed the
 * PIN sheet or left the page. The server decides what each act needs (everydayPages.ts); nothing here does.
 */
export async function sendPageAct(path, body, { method = 'POST', headers: own = {}, ...ask }) {
  const at = place(), here = () => place() === at;
  const r = await sendAsOwner(async (pin, proof) => {
    try {
      const res = await fetch(path, { method, cache: 'no-store',
        headers: { Authorization: `Bearer ${localStorage.getItem('instar_token') || ''}`, 'Content-Type': 'application/json', 'X-Instar-Request': '1', ...own, ...proof },
        ...(method === 'GET' ? {} : { body: JSON.stringify({ ...body, ...pin }) }) });
      return { status: res.status, data: await res.json().catch(() => ({})) };
    } catch { return { status: 0, data: { error: 'The server could not be reached.' } }; } // @silent-fallback-ok: said on the page in these words
  }, { signedInWords: PAGE_SIGNED_IN_WORDS, stillWanted: here, isCurrent: here, ...ask });
  if (!r) return null;
  const ok = r.status >= 200 && r.status < 300;
  return { ...r, ok, reason: ok ? null : String(r.data?.message || r.data?.error || `The server answered ${r.status}.`) };
}
/** For a route that takes only the sign-in of the page and answers 401 or 403 without it: ask first, then send. */
export const PAGE_SIGN_IN = { signInFirst: true, refused: (res) => res.status === 401 || res.status === 403 };
