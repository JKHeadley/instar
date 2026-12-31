import type { JSDOM } from 'jsdom';
import { vi } from 'vitest';

/**
 * The end of a test that drew a console page. The page is closed first, then what it had already started
 * (an answer on its way) gets its turn, and only then does `document` go. The other way round a late answer
 * draws without a document, and the whole run is red although no test failed. Name every page the test opened:
 * a page left open keeps its timers, and one of them can fire after `location` is gone.
 */
export async function endPage(...pages: (JSDOM | undefined)[]): Promise<void> {
  for (const page of pages) page?.window.close();
  await new Promise((resolve) => setTimeout(resolve, 0));
  vi.unstubAllGlobals();
}
