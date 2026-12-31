/** Probe, never for main: a page's timer that throws while the page is open must still turn the run red. */
import { setTimeout as wait } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('a timer throws while its page is open', async () => {
  vi.stubGlobal('document', new JSDOM('<main></main>').window.document);
  setTimeout(() => { throw new Error('a fault of the page itself'); }, 5);
  await wait(60);
  expect(document.querySelector('main')).toBeTruthy();
});
