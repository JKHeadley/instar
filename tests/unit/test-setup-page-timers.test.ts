/**
 * A page's timers end with the page (tests/vitest-setup.ts). Each pair of cases belongs together: the first one opens
 * a page and leaves timers, the second one looks whether they still fire.
 */
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';

let fired: string[] = [];
let keep = false;
const open = () => { const page = new JSDOM('<main></main>'); vi.stubGlobal('document', page.window.document); return page; };
afterEach(() => { if (!keep) vi.unstubAllGlobals(); });

describe('timers of a page that is gone', () => {
  it('a case leaves a page open, with timers', () => {
    setTimeout(() => fired.push('without a page'), 20);
    open();
    setTimeout(() => fired.push('once'), 20);
    setInterval(() => fired.push('again and again'), 5);
    open(); // a second page over the first one
    setTimeout(() => fired.push('second page'), 20);
  });

  it('the next case sees none of them, only the one started without a page', async () => {
    await wait(80);
    expect(fired).toEqual(['without a page']);
  });

  it('a page that stays for the next case', () => {
    fired = []; keep = true;
    open();
    setTimeout(() => fired.push('still there'), 20);
  });

  it('keeps its timers', async () => {
    await vi.waitFor(() => expect(fired).toEqual(['still there']));
    keep = false;
  });

  it('a timer can be ended, awaited and given a value as before', async () => {
    open();
    const ended = vi.fn();
    clearTimeout(setTimeout(ended, 1)); clearInterval(setInterval(ended, 1));
    expect(await promisify(setTimeout)(5, 'value')).toBe('value');
    expect(await new Promise((resolve) => setTimeout(resolve, 5, 'passed on'))).toBe('passed on');
    expect(ended).not.toHaveBeenCalled();
  });
});
