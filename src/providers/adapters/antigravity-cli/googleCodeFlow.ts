/**
 * The browser half of the agy sign-in: open agy's sign-in link in the account's OWN normal-Chrome
 * profile and read back the one-time code agy asks for.
 *
 * Found live on 2026-12-02: Google first shows its "Choose an account" screen. The old ports only
 * waited for the code, so the sign-in could never finish without a person at the screen. This
 * flow answers that chooser ONCE, and only by clicking the single visible, enabled tile whose
 * identifier and displayed email both exactly equal the recorded email (re-checked in the click's own task). Anything else (no such tile, more than one, a verification
 * or phone challenge, the chooser shown again) stops at a physical step. It never types, never
 * answers a challenge and never clicks twice.
 *
 * The whole browser step runs on one monotonic budget; every wait and page read is capped to what
 * is left, so it cannot overrun (a 30 x (2 s + 20 s) loop could run about 11 minutes).
 */
import type { AgyCodeOutcome } from './signInHandOff.js';

export const AGY_CODE_PAGE_ORIGIN = 'https://codeassist.google.com';
export const GOOGLE_ACCOUNTS_ORIGIN = 'https://accounts.google.com';
export const AGY_BROWSER_BUDGET_MS = 60_000;

const CODE_RE = /\b(4\/[A-Za-z0-9_-]{20,})\b/;
const CHOOSER_RE = /choose an account/i;
const CHALLENGE_RE = /(verify it'?s you|confirm it'?s you|2-step verification|two-step verification|unusual activity|recaptcha|i'?m not a robot|check your phone|try another way)/i;

export type GoogleAccountsPage = 'challenge' | 'chooser' | 'other';

/** Classify the accounts.google.com page text. A challenge wins over the chooser. */
export function classifyGoogleAccountsPage(text: string): GoogleAccountsPage {
  const t = String(text ?? '');
  if (CHALLENGE_RE.test(t)) return 'challenge';
  if (CHOOSER_RE.test(t)) return 'chooser';
  return 'other';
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
  let chooserAnswered = false;
  /** Time left for one call, read ONCE: 0 means stop (never passed on, since exec treats 0 as no timeout). */
  const cap = (max: number) => Math.min(max, left());
  let ms = cap(20_000);
  if (ms > 0) await ports.open(input.url, ms);
  while (left() > 0) {
    ms = cap(2_000); if (ms <= 0) break;
    await ports.sleep(ms);
    ms = cap(20_000); if (ms <= 0) break;
    const code = (await ports.readPage(AGY_CODE_PAGE_ORIGIN, ms)).match(CODE_RE);
    if (code) return { kind: 'code', code: code[1]! };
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
  }
  return stop('no code within the browser budget');
}
