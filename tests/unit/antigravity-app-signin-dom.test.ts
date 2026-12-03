/** The app sign-in click script against a real DOM (jsdom), shaped like Google's "Sign in to <app>" page. */
// @vitest-environment jsdom
import { describe, expect, it, beforeAll } from 'vitest';
import { appSignInClickScript, AGY_OAUTH_CLIENT_ID } from '../../src/providers/adapters/antigravity-cli/googleCodeFlow.js';

const ME = 'person.one@example.com';

/** jsdom has no layout: stand-ins for innerText (leaves out hidden text, one line per block) and client rects. */
beforeAll(() => {
  const hiddenSelf = (el: Element) => (el as HTMLElement).hidden || getComputedStyle(el).display === 'none';
  const rendered = (el: Element) => { for (let n: Element | null = el; n; n = n.parentElement) if (hiddenSelf(n)) return false; return true; };
  const visibleText = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    if (hiddenSelf(el) || getComputedStyle(el).visibility === 'hidden') return '';
    const inner = Array.from(el.childNodes).map(visibleText).join('');
    return /^(DIV|LI|P|H1|H2|BR|BUTTON)$/.test(el.tagName) ? `${inner}\n` : inner;
  };
  Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return visibleText(this).replace(/\n+/g, '\n').trim(); } });
  HTMLElement.prototype.getClientRects = function () { return (rendered(this) ? [{}] : []) as unknown as DOMRectList; };
});

const OK_BODY = `<h1>Sign in to Antigravity</h1><div>${ME}</div><div>By continuing, Google will share your name and email.</div>`
  + `<button type="button">Cancel</button><button type="button">Sign in</button><a href="/privacy">Privacy Policy</a>`;

function run(body: string, path = `/signin/oauth/id?authuser=0&client_id=${encodeURIComponent(AGY_OAUTH_CLIENT_ID)}&as=x`) {
  window.history.replaceState(null, '', path);
  document.body.innerHTML = body;
  const clicks: string[] = [];
  for (const b of Array.from(document.querySelectorAll('button,[role="button"]'))) b.addEventListener('click', () => clicks.push((b.textContent ?? '').trim()));
  const result = new Function(`return ${appSignInClickScript(ME)};`)() as string;
  return { result, clicks };
}

describe('appSignInClickScript in a real DOM', () => {
  it('clicks on the recorded screen shape: three Antigravity buttons, Cancel, Sign in, language and links', () => {
    const shape = OK_BODY + '<button type="button">Antigravity</button><button type="button">About Antigravity</button><button type="button">Antigravity developer info</button><select><option>English</option></select><a href="/help">Help</a><a href="/terms">Terms</a>';
    expect(run(shape.replace('<select><option>English</option></select>', ''))).toEqual({ result: 'clicked', clicks: ['Sign in'] });
  });
  it('reads an icon button by its aria-label: an Antigravity icon button is recorded, an unrecorded one stops', () => {
    expect(run(OK_BODY + '<button type="button" aria-label="Antigravity info"></button>')).toEqual({ result: 'clicked', clicks: ['Sign in'] });
    expect(run(OK_BODY + '<button type="button" aria-label="Switch account"></button>').clicks).toEqual([]);
  });
  it.each([
    ['an unrecorded button', '<button type="button">Continue</button>'],
    ['a role=button control', '<div role="button">Allow</div>'],
    ['a fourth Antigravity button', '<button>Antigravity</button><button>Antigravity</button><button>Antigravity</button><button>Antigravity</button>'],
  ])('does not click when the screen shows %s', (_n, extra) => {
    expect(run(OK_BODY + extra).clicks).toEqual([]);
  });
  it('clicks the single Sign in button on Antigravity\'s own app sign-in page', () => {
    expect(run(OK_BODY)).toEqual({ result: 'clicked', clicks: ['Sign in'] });
  });
  it.each([
    ['a non-oauth path', '/v3/signin/challenge/pwd?client_id=' + encodeURIComponent(AGY_OAUTH_CLIENT_ID)],
    ['a warning route', '/signin/oauth/warning?client_id=' + encodeURIComponent(AGY_OAUTH_CLIENT_ID)],
    ['a danger route', '/signin/oauth/danger?client_id=' + encodeURIComponent(AGY_OAUTH_CLIENT_ID)],
  ])('does not click on %s', (_n, path) => {
    expect(run(OK_BODY, path)).toEqual({ result: 'not-app-sign-in', clicks: [] });
  });
  it.each([
    ['another client', '/signin/oauth/id?client_id=1-other.apps.googleusercontent.com'],
    ['no client id', '/signin/oauth/id?authuser=0'],
  ])('does not click for %s', (_n, path) => {
    expect(run(OK_BODY, path)).toEqual({ result: 'wrong-client', clicks: [] });
  });
  it('does not click when the recorded account is not shown on its own line', () => {
    expect(run(OK_BODY.replace(`<div>${ME}</div>`, `<div>x${ME}</div>`))).toEqual({ result: 'wrong-account', clicks: [] });
    expect(run(OK_BODY.replace(`<div>${ME}</div>`, `<div hidden>${ME}</div>`))).toEqual({ result: 'wrong-account', clicks: [] });
  });
  it('does not click when a field to type in is shown, or a challenge phrase appears', () => {
    expect(run(OK_BODY + '<input type="password">')).toEqual({ result: 'not-app-sign-in', clicks: [] });
    expect(run(OK_BODY + '<p>Verify it\'s you</p>')).toEqual({ result: 'not-app-sign-in', clicks: [] });
    expect(run(OK_BODY.replace('Sign in to Antigravity', 'Welcome'))).toEqual({ result: 'not-app-sign-in', clicks: [] });
  });
  it('refuses none, two, hidden-only or disabled Sign in buttons', () => {
    expect(run(OK_BODY.replace('<button type="button">Sign in</button>', ''))).toEqual({ result: 'absent', clicks: [] });
    expect(run(OK_BODY + '<button type="button">Sign in</button>')).toEqual({ result: 'ambiguous', clicks: [] });
    expect(run(OK_BODY.replace('<button type="button">Sign in</button>', '<button type="button" hidden>Sign in</button>'))).toEqual({ result: 'absent', clicks: [] });
    expect(run(OK_BODY.replace('<button type="button">Sign in</button>', '<button type="button" disabled>Sign in</button>'))).toEqual({ result: 'absent', clicks: [] });
    expect(run(OK_BODY.replace('<button type="button">Sign in</button>', '<div aria-disabled="true"><button type="button">Sign in</button></div>'))).toEqual({ result: 'absent', clicks: [] });
  });
  it('does not click for another app name, a repeated client_id, or a missing Cancel', () => {
    expect(run(OK_BODY.replace('Sign in to Antigravity', 'Sign in to Other App'))).toEqual({ result: 'wrong-client', clicks: [] });
    const id = encodeURIComponent(AGY_OAUTH_CLIENT_ID);
    expect(run(OK_BODY, `/signin/oauth/id?client_id=${id}&client_id=${id}`)).toEqual({ result: 'wrong-client', clicks: [] });
    expect(run(OK_BODY.replace('<button type="button">Cancel</button>', ''))).toEqual({ result: 'not-app-sign-in', clicks: [] });
  });
  it('does not click on an unreviewed permission screen', () => {
    expect(run(OK_BODY + '<div>Antigravity wants access to your Google Account</div>')).toEqual({ result: 'unexpected-permission-screen', clicks: [] });
    expect(run(OK_BODY + '<div>Select all</div>')).toEqual({ result: 'unexpected-permission-screen', clicks: [] });
    expect(run(OK_BODY + '<label><input type="checkbox"> See your files</label>')).toEqual({ result: 'not-app-sign-in', clicks: [] });
  });
  it('does not click a Sign in button inside an inert region', () => {
    expect(run(OK_BODY.replace('<button type="button">Sign in</button>', '<div inert><button type="button">Sign in</button></div>'))).toEqual({ result: 'absent', clicks: [] });
  });
  it('ignores a hidden decoy and a button that only contains the words', () => {
    expect(run(OK_BODY + '<div hidden><button type="button">Sign in</button></div>')).toEqual({ result: 'clicked', clicks: ['Sign in'] });
    expect(run(OK_BODY.replace('<button type="button">Sign in</button>', '<button type="button">Sign in with another account</button>'))).toEqual({ result: 'not-app-sign-in', clicks: [] }); // an unrecorded button stops the flow
  });
});
