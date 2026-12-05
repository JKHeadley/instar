/** The chooser click script against a real DOM (jsdom), shaped like Google's account chooser. */
// @vitest-environment jsdom
import { describe, expect, it, beforeAll } from 'vitest';
import { chooserClickScript } from '../../src/providers/adapters/antigravity-cli/googleCodeFlow.js';

const ME = 'person.one@example.com';

/**
 * jsdom has no layout: it lacks innerText and returns no client rects. These stand-ins follow the
 * browser rules the script relies on: innerText leaves out text under hidden/display:none/
 * visibility:hidden nodes, and a node is rendered unless it or an ancestor is hidden/display:none.
 */
beforeAll(() => {
  const hiddenSelf = (el: Element) => {
    if ((el as HTMLElement).hidden) return true;
    const st = getComputedStyle(el);
    return st.display === 'none';
  };
  const rendered = (el: Element) => { for (let n: Element | null = el; n; n = n.parentElement) if (hiddenSelf(n)) return false; return true; };
  const visibleText = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    if (hiddenSelf(el) || getComputedStyle(el).visibility === 'hidden') return '';
    const inner = Array.from(el.childNodes).map(visibleText).join('');
    return /^(DIV|LI|P|H1|H2|BR)$/.test(el.tagName) ? `${inner}\n` : inner;
  };
  Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return visibleText(this).replace(/\n+/g, '\n').trim(); } });
  HTMLElement.prototype.getClientRects = function () { return (rendered(this) ? [{}] : []) as unknown as DOMRectList; };
});

function page(tiles: string, heading = '<h1>Choose an account</h1>', extraBody = '') {
  document.body.innerHTML = `${heading}<div>to continue to Antigravity</div><ul>${tiles}</ul>${extraBody}`;
  const clicks: string[] = [];
  for (const el of Array.from(document.querySelectorAll('[data-identifier]'))) {
    const c = el.closest('[role="link"],a,button') ?? el;
    c.addEventListener('click', () => clicks.push(el.getAttribute('data-identifier') ?? ''));
  }
  const result = new Function(`return ${chooserClickScript(ME)};`)() as string;
  return { result, clicks };
}

const tile = (id: string, shown = id, attrs = '') =>
  `<li><div role="link" tabindex="0" ${attrs}><div data-identifier="${id}"><div>Person One</div><div>${shown}</div></div></div></li>`;

describe('chooserClickScript in a real DOM', () => {
  it('clicks the account control of the single exact, shown match', () => {
    expect(page(tile('other@example.com') + tile(ME))).toEqual({ result: 'clicked', clicks: [ME] });
  });
  it('refuses a shown address that contains the email', () => {
    expect(page(tile(ME, `x${ME}`))).toEqual({ result: 'absent', clicks: [] });
  });
  it('refuses when the email is only in a hidden label', () => {
    const t = `<li><div role="link"><div data-identifier="${ME}"><div>Person One</div><div hidden>${ME}</div></div></div></li>`;
    expect(page(t)).toEqual({ result: 'absent', clicks: [] });
  });
  it.each([
    ['aria-disabled control', 'aria-disabled="true"'], ['inert control', 'inert'], ['aria-hidden control', 'aria-hidden="true"'],
    ['zero-opacity control', 'style="opacity:0"'], ['display:none control', 'style="display:none"'], ['visibility:hidden control', 'style="visibility:hidden"'],
  ])('refuses an %s', (_n, attrs) => {
    expect(page(tile(ME, ME, attrs))).toEqual({ result: 'absent', clicks: [] });
  });
  it('refuses a button inside a disabled fieldset', () => {
    const t = `<fieldset disabled><button type="button"><div data-identifier="${ME}"><div>Person One</div><div>${ME}</div></div></button></fieldset>`;
    expect(page(t)).toEqual({ result: 'absent', clicks: [] });
  });
  it('refuses a control inside an aria-disabled or inert ancestor', () => {
    expect(page(`<div aria-disabled="true">${tile(ME)}</div>`)).toEqual({ result: 'absent', clicks: [] });
    expect(page(`<div inert>${tile(ME)}</div>`)).toEqual({ result: 'absent', clicks: [] });
  });
  it('refuses two shown matches, and ignores a hidden duplicate', () => {
    expect(page(tile(ME) + tile(ME))).toEqual({ result: 'ambiguous', clicks: [] });
    expect(page(tile(ME) + `<div hidden>${tile(ME)}</div>`)).toEqual({ result: 'clicked', clicks: [ME] });
  });
  it('clicks the account control 3 levels up, and refuses one 4 levels up', () => {
    const at = (depth: number) => `<li><div role="link">${'<span>'.repeat(depth - 1)}<div data-identifier="${ME}"><div>${ME}</div></div>${'</span>'.repeat(depth - 1)}</div></li>`;
    expect(page(at(3))).toEqual({ result: 'clicked', clicks: [ME] });
    expect(page(at(4))).toEqual({ result: 'absent', clicks: [] });
  });
  it('refuses with no account control around the match', () => {
    expect(page(`<li><div data-identifier="${ME}"><div>${ME}</div></div></li>`)).toEqual({ result: 'absent', clicks: [] });
  });
  it.each([
    ['no heading', ''], ['a hidden heading', '<h1 hidden>Choose an account</h1>'], ['another heading', '<h1>Choose an account to share</h1>'],
  ])('does not click with %s', (_n, heading) => {
    expect(page(tile(ME), heading)).toEqual({ result: 'not-chooser', clicks: [] });
  });
  it('does not click when a challenge shows on the same page', () => {
    expect(page(tile(ME), undefined, '<p>2-Step Verification</p>')).toEqual({ result: 'not-chooser', clicks: [] });
  });
});
