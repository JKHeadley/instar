// @vitest-environment jsdom
/** A picture a document carries in its own text is shown above its caption. Drives the real page script on the real render tree. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPageTree } from '../../src/documents/render.js';

const DOC = '3f0c1d52-8a3e-4c57-9b1e-6f2f3a4b5c6d';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function open(markdown: string) {
  vi.resetModules();
  document.body.innerHTML = '<main id="doc"></main>';
  window.history.replaceState(null, '', `/docs/${DOC}`);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const ready: string[] = [];
  vi.stubGlobal('webkit', { messageHandlers: { instarDocs: { postMessage: (m: { type: string }) => { ready.push(m.type); } } } });
  const page = {
    title: 'A plan', agentName: 'Echo', me: { key: 'owner', canComment: true }, primary: { name: 'Plans' }, comments: [], versions: [{ id: 'v1', label: '1' }],
    version: { id: 'v1', label: '1', latest: true }, blocks: renderPageTree(markdown),
  };
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(page), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  // @ts-expect-error a plain browser module without types
  await import('../../dashboard/docs/doc-page.js');
  await vi.waitFor(() => expect(ready).toContain('ready'));
  return document.getElementById('doc-body')!;
}

describe('pictures on the document page', () => {
  afterEach(async () => {
    // The page places its comments in the next frame: let that frame run while matchMedia is still there.
    await new Promise((done) => requestAnimationFrame(done));
    vi.unstubAllGlobals();
  });

  it('shows the picture once, above its caption, and leaves the caption as text', async () => {
    const body = await open(`Before.\n\n![Merges per day](${PNG})\n\nAfter.`);
    const pictures = [...body.querySelectorAll('img')];
    expect(pictures.map((i) => i.getAttribute('src'))).toEqual([PNG]);
    expect(pictures[0].nextElementSibling!.textContent).toBe('Merges per day');
    expect([...body.children].map((n) => n.textContent)).toEqual(['Before.', 'Merges per day', 'After.']);
  });

  it('loads nothing from another address', async () => {
    const body = await open('![Merges per day](https://x.y/a.png)');
    expect(body.querySelector('img')).toBeNull();
    expect(body.textContent).toBe('Merges per day');
  });
});
