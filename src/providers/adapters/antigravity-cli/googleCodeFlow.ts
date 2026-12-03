/**
 * The browser half of the agy sign-in: open agy's sign-in link in the account's OWN normal-Chrome
 * profile and read back the one-time code agy asks for.
 *
 * Found live on 2026-12-02 (three diagnostic runs): Google first shows its "Choose an account" screen, then its
 * app sign-in confirmation ("Sign in to <app>", a /signin/oauth/ route with Cancel and Sign in, no fields), then
 * redirects to https://antigravity.google/oauth-callback, where the code is shown. The sign-in link is checked
 * BEFORE the browser opens: Antigravity's own client id, its redirect, and only its known scopes.
 *
 * The old ports only waited for the code, so the sign-in could never finish without a person at the screen.
 * This flow answers each of the two Google pages at most ONCE, every check re-run in the click's own task:
 * - the chooser: only the single visible, enabled tile whose identifier and displayed email both exactly
 *   equal the recorded email;
 * - the app sign-in page: only a single "Sign in" button, on a /signin/oauth/ page whose own client_id is
 *   Antigravity's, that names the recorded account and shows no fields.
 * Anything else (no such control, more than one, a verification or phone challenge, a page shown again, a
 * warning or unverified-app route) stops at a physical step. It never types, never answers a challenge and
 * never clicks the same page twice.
 *
 * The whole browser step runs on one monotonic budget; every wait and page read is capped to what
 * is left, so it cannot overrun (a 30 x (2 s + 20 s) loop could run about 11 minutes).
 */
import type { AgyCodeOutcome } from './signInHandOff.js';

/** agy 1.5.21's OAuth redirect lands here (read from the sign-in link agy prints, 2026-12-02). */
export const AGY_CODE_PAGE_ORIGIN = 'https://antigravity.google';
/** Antigravity CLI's own Google OAuth client and redirect (agy 1.5.21 sign-in link). */
export const AGY_OAUTH_CLIENT_ID = '1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com';
export const AGY_OAUTH_REDIRECT_URI = 'https://antigravity.google/oauth-callback';
/** The exact scope set agy 1.5.21 asks for (the reviewed grant). A link asking for more, fewer or different scopes is never confirmed. */
export const AGY_OAUTH_ALLOWED_SCOPES: readonly string[] = Object.freeze([
  'https://www.googleapis.com/auth/cloud-platform', 'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile', 'https://www.googleapis.com/auth/cclog',
  'https://www.googleapis.com/auth/experimentsandconfigs', 'https://www.googleapis.com/auth/aicode', 'openid',
]);
export const GOOGLE_ACCOUNTS_ORIGIN = 'https://accounts.google.com';
export const AGY_BROWSER_BUDGET_MS = 60_000;

export const CODE_EXACT_RE = /^4\/[A-Za-z0-9_-]{20,}$/;
const CHOOSER_RE = /choose an account/i;
const CHALLENGE_RE = /(verify it'?s you|confirm it'?s you|2-step verification|two-step verification|unusual activity|recaptcha|i'?m not a robot|check your phone|try another way)/i;

export type GoogleAccountsPage = 'challenge' | 'chooser' | 'app-sign-in' | 'other';
const APP_SIGN_IN_RE = /sign in to\s/i;

/** Classify the accounts.google.com page text. challenge > chooser > app sign-in > other. */
export function classifyGoogleAccountsPage(text: string): GoogleAccountsPage {
  const t = String(text ?? '');
  if (CHALLENGE_RE.test(t)) return 'challenge';
  if (CHOOSER_RE.test(t)) return 'chooser';
  if (APP_SIGN_IN_RE.test(t)) return 'app-sign-in';
  return 'other';
}

/**
 * Checks agy's sign-in link BEFORE any browser step: Google's OAuth endpoint, Antigravity's own client, its own
 * redirect, a code response, and only known scopes. Returns why it is refused, or null when it may be used.
 */
/** The exact parameter set agy 1.5.21's link carries; a link with any other, missing or repeated parameter is refused. */
export const AGY_SIGN_IN_PARAMS: readonly string[] = Object.freeze([
  'access_type', 'client_id', 'code_challenge', 'code_challenge_method', 'prompt', 'redirect_uri', 'response_type', 'scope', 'state',
]);

export function checkAgySignInUrl(url: string): string | null {
  let u: URL; try { u = new URL(String(url)); } catch { return 'the sign-in link is not a valid address'; }
  if (u.origin !== GOOGLE_ACCOUNTS_ORIGIN || !/^\/o\/oauth2\/(v2\/)?auth$/.test(u.pathname)) return 'the sign-in link is not Google\'s sign-in address';
  const q = u.searchParams;
  const keys = Array.from(q.keys());
  if (keys.length !== AGY_SIGN_IN_PARAMS.length || [...new Set(keys)].sort().join(',') !== [...AGY_SIGN_IN_PARAMS].sort().join(',')) return 'the sign-in link carries a different or repeated set of parameters';
  if (q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge')) return 'the sign-in link does not use a S256 code challenge';
  if (q.get('access_type') !== 'offline' || q.get('prompt') !== 'consent' || !q.get('state')) return 'the sign-in link differs from Antigravity\'s reviewed request';
  if (q.get('client_id') !== AGY_OAUTH_CLIENT_ID) return 'the sign-in link is not for Antigravity\'s own Google app';
  if (q.get('redirect_uri') !== AGY_OAUTH_REDIRECT_URI) return 'the sign-in link returns somewhere other than Antigravity';
  if (q.get('response_type') !== 'code') return 'the sign-in link asks for something other than a sign-in code';
  const scopes = String(q.get('scope') ?? '').split(/\s+/).filter(Boolean);
  if (scopes.length !== AGY_OAUTH_ALLOWED_SCOPES.length || new Set(scopes).size !== scopes.length || scopes.some((x) => !AGY_OAUTH_ALLOWED_SCOPES.includes(x))) return 'the sign-in link asks for different access than the reviewed request';
  return null;
}

/**
 * Read-only script for Antigravity's callback page (origin-pinned to antigravity.google). Node decides; the script
 * embeds no secret, so nothing sensitive is ever in a process argument.
 *
 * The real callback page moves EVERY query parameter out of its address in a synchronous head script
 * (history.replaceState) before any outside read can run, then shows the code in the page. So the state and code are
 * read from this document's own navigation entry (performance.getEntriesByType('navigation')[0].name), which keeps
 * the address the document was loaded from: the state is observed for the SAME navigation that delivered the code,
 * not inferred from page text. It also returns the live path and the navigation type, so a reload or a back/forward
 * revisit (a replay of an old callback) is told apart from the one fresh redirect.
 */
export const AGY_CALLBACK_READ_SCRIPT = `(() => { const n = (performance.getEntriesByType('navigation') || [])[0];`
  + ` let u = null; try { u = n ? new URL(String(n.name)) : null; } catch { u = null; } const q = u ? u.searchParams : new URLSearchParams('');`
  + ` const re = /(?<![A-Za-z0-9_-])(4\\/[A-Za-z0-9_-]{20,})(?![A-Za-z0-9_-])/g; const page = document.body ? String(document.body.innerText || '') : '';`
  + ` return JSON.stringify({ path: String(location.pathname), navOrigin: u ? u.origin : null, navPath: u ? u.pathname : null, navType: n ? String(n.type) : null,`
  + ` states: q.getAll('state'), urlCodes: q.getAll('code'),`
  + ` pageCodes: Array.from(new Set(Array.from(page.matchAll(re), (m) => m[1]))).slice(0, 5) }); })()`;

/**
 * Judges the callback read. Waits until the live path is exactly /oauth-callback. Then the document must have been
 * entered by one fresh navigation (type 'navigate') to that exact origin and path; a reload or back/forward revisit
 * stops (it replays an older callback). The navigation's address must carry exactly one state equal to the launch's
 * state, and every code (the navigation address's and any shown in the page) must be one distinct, well-formed code.
 * Returns the code, or 'wait' (not the callback yet), or a stop reason.
 */
export function judgeAgyCallback(raw: string, launchState: string): { code: string } | 'wait' | { stop: string } {
  if (!raw) return 'wait';
  let p: { path?: unknown; navOrigin?: unknown; navPath?: unknown; navType?: unknown; states?: unknown; urlCodes?: unknown; pageCodes?: unknown };
  try { p = JSON.parse(raw); } catch { return { stop: 'the callback page could not be read' }; }
  if (!p || typeof p !== 'object') return { stop: 'the callback page could not be read' };
  const cb = new URL(AGY_OAUTH_REDIRECT_URI);
  if (p.path !== cb.pathname) return 'wait';
  if (p.navOrigin !== cb.origin || p.navPath !== cb.pathname) return { stop: 'the callback page was not opened by the sign-in redirect' };
  if (p.navType !== 'navigate') return { stop: 'the callback page was reloaded or revisited, not freshly opened' };
  const states = Array.isArray(p.states) ? p.states : [];
  const urlCodes = Array.isArray(p.urlCodes) ? p.urlCodes : [];
  if (states.length === 0 && urlCodes.length === 0) return { stop: 'the callback carried no sign-in state' };
  if (states.length !== 1 || states[0] !== launchState) return { stop: 'the callback does not belong to this sign-in' };
  const all = [...urlCodes, ...(Array.isArray(p.pageCodes) ? p.pageCodes : [])];
  if (all.some((c) => typeof c !== 'string' || !CODE_EXACT_RE.test(c))) return { stop: 'the callback carried an unexpected code' };
  const codes = [...new Set(all as string[])];
  if (urlCodes.length !== 1) return { stop: 'the callback address did not carry exactly one code' };
  if (codes.length > 1) return { stop: 'the callback carried more than one code' };
  return { code: codes[0]! };
}

/** A recorded email the chooser step may act on: nonempty, one @, no spaces or quotes-only junk. */
export function isValidRecordedEmail(email: unknown): email is string {
  return typeof email === 'string' && /^[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+$/.test(email.trim());
}

/**
 * The script run in the chooser page (Chrome's isolated world, origin-pinned to
 * accounts.google.com by chrome-js.sh). Everything is re-checked in the SAME task as the click,
 * because a same-origin navigation could have replaced the chooser since it was read:
 * - a VISIBLE heading must read "Choose an account", and the visible page text must hold none of
 *   the challenge phrases;
 * - exactly one candidate must qualify: its `data-identifier` equals the recorded email, ONE
 *   complete line of its rendered text (innerText, which leaves out hidden text) equals the
 *   recorded email, it sits in an enabled account control (role link/button, <a> or <button>,
 *   the candidate itself or up to 3 ancestors; not disabled, :disabled (a disabled fieldset) or
 *   inside aria-disabled), and neither it nor any ancestor is hidden, inert,
 *   aria-hidden, display:none, visibility hidden/collapse or opacity 0, and it has client rects.
 * Only then does it click that control. It prints `clicked`, `not-chooser`, `absent` or `ambiguous`.
 */
export function chooserClickScript(email: string): string {
  const want = JSON.stringify(String(email).trim().toLowerCase());
  const challenge = JSON.stringify(CHALLENGE_RE.source);
  return `(() => { const want = ${want};`
    + ` const style = (el) => (typeof getComputedStyle === 'function' ? getComputedStyle(el) : null);`
    + ` const shown = (el) => { if (!el.getClientRects || el.getClientRects().length === 0) return false;`
    + ` for (let n = el; n; n = n.parentElement) { if (n.hidden || (n.hasAttribute && n.hasAttribute('inert')) || (n.getAttribute && n.getAttribute('aria-hidden') === 'true')) return false;`
    + ` const st = style(n); if (st && (st.display === 'none' || st.visibility === 'hidden' || st.visibility === 'collapse' || Number(st.opacity) === 0)) return false; } return true; };`
    + ` const text = (el) => String(el.innerText || '');`
    + ` const body = document.body ? text(document.body) : '';`
    + ` const heading = Array.from(document.querySelectorAll('h1,h2,[role="heading"]')).some((h) => shown(h) && /^\\s*choose an account\\s*$/i.test(text(h)));`
    + ` if (!heading || new RegExp(${challenge}, 'i').test(body)) return 'not-chooser';`
    + ` const controlOf = (el) => { let n = el; for (let i = 0; n && i <= 3; i++, n = n.parentElement) {`
    + ` const role = n.getAttribute ? n.getAttribute('role') : null; const tag = String(n.tagName || '').toUpperCase();`
    + ` if (role === 'link' || role === 'button' || tag === 'A' || tag === 'BUTTON') return n; } return null; };`
    + ` const enabled = (c) => !c.disabled && !(c.matches && c.matches(':disabled'))`
    + ` && !(c.closest ? c.closest('[aria-disabled="true"]') : c.getAttribute('aria-disabled') === 'true');`
    + ` const picks = [];`
    + ` for (const el of Array.from(document.querySelectorAll('[data-identifier]'))) {`
    + ` if (String(el.getAttribute('data-identifier') || '').trim().toLowerCase() !== want) continue;`
    + ` if (!text(el).split(/\\r?\\n/).some((l) => l.trim().toLowerCase() === want)) continue;`
    + ` const c = controlOf(el); if (!c || !enabled(c) || !shown(el) || !shown(c)) continue; picks.push(c); }`
    + ` if (picks.length === 0) return 'absent'; if (picks.length > 1) return 'ambiguous';`
    + ` picks[0].click(); return 'clicked'; })()`;
}

/**
 * The script run on Google's app sign-in confirmation (origin-pinned to accounts.google.com). Everything is
 * re-checked in the SAME task as the click:
 * - the path is a /signin/oauth/ route that is not a warning, danger or unverified-app route;
 * - the page carries exactly one client_id and it is Antigravity's, and the page shows the name "Antigravity";
 * - the page shows "Sign in to", no challenge phrase and no unreviewed permission wording (wants access, allow,
 *   select all, "see, edit", make sure you trust, choose what);
 * - no input of any kind is shown, and the recorded account is named on one complete shown line;
 * - the screen signature holds (the controls diag5 recorded on 2026-12-02): every shown button is Cancel, Sign in,
 *   or one of at most three naming Antigravity (the app's own info buttons); exactly one shown Cancel, and exactly
 *   one shown "Sign in" button that is enabled and not inert. Any other shown button stops the flow.
 * Only then does it click that button. It prints `clicked`, `not-app-sign-in`, `wrong-client`, `wrong-account`,
 * `unexpected-permission-screen`, `absent` or `ambiguous`.
 */
export function appSignInClickScript(email: string): string {
  const want = JSON.stringify(String(email).trim().toLowerCase());
  const client = JSON.stringify(AGY_OAUTH_CLIENT_ID);
  const challenge = JSON.stringify(CHALLENGE_RE.source);
  return `(() => { const want = ${want}; const client = ${client};`
    + ` const style = (el) => (typeof getComputedStyle === 'function' ? getComputedStyle(el) : null);`
    + ` const shown = (el) => { if (!el.getClientRects || el.getClientRects().length === 0) return false;`
    + ` for (let n = el; n; n = n.parentElement) { if (n.hidden || (n.hasAttribute && n.hasAttribute('inert')) || (n.getAttribute && n.getAttribute('aria-hidden') === 'true')) return false;`
    + ` const st = style(n); if (st && (st.display === 'none' || st.visibility === 'hidden' || st.visibility === 'collapse' || Number(st.opacity) === 0)) return false; } return true; };`
    + ` const text = (el) => String(el.innerText || '');`
    + ` const path = String(location.pathname);`
    + ` if (!/^\\/signin\\/oauth\\//.test(path) || /^\\/signin\\/oauth\\/(warning|danger|unverified)/.test(path)) return 'not-app-sign-in';`
    + ` const ids = new URLSearchParams(location.search).getAll('client_id'); if (ids.length !== 1 || ids[0] !== client) return 'wrong-client';`
    + ` const body = document.body ? text(document.body) : '';`
    + ` if (!/sign in to\\s/i.test(body) || new RegExp(${challenge}, 'i').test(body)) return 'not-app-sign-in';`
    + ` if (!/\\bantigravity\\b/i.test(body)) return 'wrong-client';`
    + ` if (/wants (additional )?access|\\ballow\\b|select all|see, edit|make sure (that )?you trust|choose what/i.test(body)) return 'unexpected-permission-screen';`
    + ` if (Array.from(document.querySelectorAll('input,textarea,select')).some((el) => shown(el) && String(el.type || '').toLowerCase() !== 'hidden')) return 'not-app-sign-in';`
    + ` if (!body.split(/\\r?\\n/).some((l) => l.trim().toLowerCase() === want)) return 'wrong-account';`
    + ` const enabled = (c) => !c.disabled && !(c.matches && c.matches(':disabled')) && !(c.closest ? c.closest('[aria-disabled="true"]') : c.getAttribute('aria-disabled') === 'true');`
    + ` const label = (c) => (text(c) || String((c.getAttribute && c.getAttribute('aria-label')) || '')).replace(/\\s+/g, ' ').trim().toLowerCase();`
    + ` const buttons = Array.from(document.querySelectorAll('button,[role="button"]')).filter((c) => shown(c));`
    + ` if (buttons.filter((c) => label(c) === 'cancel').length !== 1) return 'not-app-sign-in';`
    + ` const known = (c) => label(c) === 'cancel' || label(c) === 'sign in' || /\\bantigravity\\b/.test(label(c));`
    + ` if (buttons.some((c) => !known(c)) || buttons.filter((c) => /\\bantigravity\\b/.test(label(c))).length > 3) return 'not-app-sign-in';`
    + ` const named = buttons.filter((c) => label(c) === 'sign in'); const picks = named.filter((c) => enabled(c));`
    + ` if (named.length > 1) return 'ambiguous'; if (picks.length === 0) return 'absent';`
    + ` picks[0].click(); return 'clicked'; })()`;
}

export interface GoogleCodeFlowPorts {
  open: (url: string, timeoutMs: number) => Promise<void>;
  /** Page text of the active tab, or '' when the tab is not on `origin` or unreadable. */
  readPage: (origin: string, timeoutMs: number) => Promise<string>;
  /** Runs `js` only if the active tab is on `origin`; returns its printed result ('' on refusal). */
  runJs: (js: string, origin: string, timeoutMs: number) => Promise<string>;
  sleep: (ms: number) => Promise<void>;
  /** Monotonic milliseconds (performance.now in production). */
  now: () => number;
  log?: (line: string) => void;
}

const STOP_REASONS: Record<string, string> = {
  ambiguous: 'more than one shown account matched the recorded email',
  absent: 'the recorded account was not shown on the chooser',
  'not-chooser': 'the page changed before the click',
  uncertain: 'the click call failed',
};
const APP_STOP_REASONS: Record<string, string> = {
  'not-app-sign-in': 'the app sign-in page changed before the click',
  'wrong-client': 'the app sign-in page is not for Antigravity\'s own Google app',
  'wrong-account': 'the app sign-in page does not show the recorded account',
  'unexpected-permission-screen': 'Google showed a permission screen that was not reviewed',
  absent: 'no single Sign in button was shown',
  ambiguous: 'more than one Sign in button was shown',
  uncertain: 'the click call failed',
};

export async function obtainAgyCodeViaChrome(
  ports: GoogleCodeFlowPorts,
  input: { url: string; email: string; budgetMs?: number; physicalAction: string },
): Promise<AgyCodeOutcome> {
  const deadline = ports.now() + (input.budgetMs ?? AGY_BROWSER_BUDGET_MS);
  const left = () => Math.max(0, Math.floor(deadline - ports.now()));
  const stop = (why: string): AgyCodeOutcome => {
    ports.log?.(`agy sign-in browser step stopped: ${why}`);
    return { kind: 'physical-step', action: input.physicalAction, url: input.url };
  };
  const refused = checkAgySignInUrl(input.url);
  if (refused) return stop(refused);
  const launchState = new URL(input.url).searchParams.get('state')!;
  let chooserAnswered = false;
  let appSignInAnswered = false;
  /** Time left for one call, read ONCE: 0 means stop (never passed on, since exec treats 0 as no timeout). */
  const cap = (max: number) => Math.min(max, left());
  let ms = cap(20_000);
  if (ms > 0) await ports.open(input.url, ms);
  while (left() > 0) {
    ms = cap(2_000); if (ms <= 0) break;
    await ports.sleep(ms);
    ms = cap(20_000); if (ms <= 0) break;
    let cb = '';
    try { cb = String(await ports.runJs(AGY_CALLBACK_READ_SCRIPT, AGY_CODE_PAGE_ORIGIN, ms)).trim(); }
    catch { cb = ''; } // @silent-fallback-ok — an unreadable tab is polled again within the budget
    const verdict = judgeAgyCallback(cb.startsWith('{"path"') ? cb : '', launchState);
    if (verdict !== 'wait') return 'code' in verdict ? { kind: 'code', code: verdict.code } : stop(verdict.stop);
    ms = cap(20_000); if (ms <= 0) break;
    const page = classifyGoogleAccountsPage(await ports.readPage(GOOGLE_ACCOUNTS_ORIGIN, ms));
    if (page === 'challenge') return stop('Google showed a verification step');
    if (page === 'chooser') {
      if (chooserAnswered) return stop('Google showed the account chooser again');
      if (!isValidRecordedEmail(input.email)) return stop('no valid recorded email to pick on the chooser');
      ms = cap(20_000); if (ms <= 0) break;
      chooserAnswered = true; // marked BEFORE dispatch: an uncertain or failed click is never retried
      let r = '';
      try { r = String(await ports.runJs(chooserClickScript(input.email), GOOGLE_ACCOUNTS_ORIGIN, ms)).trim(); }
      catch { r = 'uncertain'; } // @silent-fallback-ok — an uncertain click is a stop (physical step), never a retry
      if (r !== 'clicked') return stop((Object.hasOwn(STOP_REASONS, r) ? STOP_REASONS[r] : undefined) ?? (r.startsWith('{') ? 'the account-page safety check asked for a review' : 'the click result was unclear'));
      ports.log?.('agy sign-in: picked the recorded account on Google\'s chooser');
    }
    if (page === 'app-sign-in') {
      if (appSignInAnswered) return stop('Google showed the app sign-in page again');
      if (!isValidRecordedEmail(input.email)) return stop('no valid recorded email to confirm on the app sign-in page');
      ms = cap(20_000); if (ms <= 0) break;
      appSignInAnswered = true; // marked BEFORE dispatch: an uncertain or failed click is never retried
      let r = '';
      try { r = String(await ports.runJs(appSignInClickScript(input.email), GOOGLE_ACCOUNTS_ORIGIN, ms)).trim(); }
      catch { r = 'uncertain'; } // @silent-fallback-ok — an uncertain click is a stop (physical step), never a retry
      if (r !== 'clicked') return stop((Object.hasOwn(APP_STOP_REASONS, r) ? APP_STOP_REASONS[r] : undefined) ?? (r.startsWith('{') ? 'the account-page safety check asked for a review' : 'the click result was unclear'));
      ports.log?.('agy sign-in: confirmed Antigravity on Google\'s app sign-in page');
    }
  }
  return stop('no code within the browser budget');
}
