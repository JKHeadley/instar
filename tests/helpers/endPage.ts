import type { JSDOM } from 'jsdom';
import { vi } from 'vitest';

/**
 * The end of a test that drew a console page. The page is closed first, then what it had already started
 * (an answer on its way) gets its turn, and only then does `document` go. The other way round a late answer
 * draws without a document, and the whole run is red although no test failed.
 */
export async function endPage(dom: JSDOM | undefined): Promise<void> {
  dom?.window.close();
  await new Promise((resolve) => setTimeout(resolve, 0));
  vi.unstubAllGlobals();
}
