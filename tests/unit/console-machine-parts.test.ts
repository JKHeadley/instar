/**
 * Machines page, "My parts here": the sheet lists every part the health check reports. It said "All 13 parts
 * working." above a list that ended at the twelfth.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

describe('My parts here', () => {
  let dom: JSDOM;
  afterEach(() => dom?.window.close());

  /** The shipped page with one machine, its sheet open; `status` is the answer of /systems/status. */
  async function openSheet(status: unknown) {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    vi.resetModules();
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const get = async (url: string) => url === '/pool' ? { ok: true, data: { enabled: false, machines: [] } }
      : url === '/systems/status' && status ? { ok: true, data: status } : { ok: false, reason: 'off' };
    const doc = dom.window.document;
    await renderMachines(doc.querySelector('main'), { get });
    (doc.querySelector('.machine-card') as HTMLButtonElement).click();
    // The block is added when the health check has answered, so wait for the block itself.
    return vi.waitFor(() => {
      const text = doc.querySelector('.sheet-body')!.textContent!;
      expect(text).toContain('My parts here');
      return text;
    }, { timeout: 5000, interval: 25 });
  }
  const parts = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `Part-${i + 1}.`, status: 'active' }));

  it('lists all 13 parts it counts, the last one included', async () => {
    const text = await openSheet({ activeCapabilities: parts(13), issues: [] });
    expect(text).toContain('All 13 parts working.');
    for (const p of parts(13)) expect(text).toContain(p.label);
  });

  it('a part that needs a look still comes first, with the rest behind it', async () => {
    const text = await openSheet({ activeCapabilities: [...parts(13), { label: 'Broken part', status: 'degraded' }], issues: [] });
    expect(text).toContain('1 part needs a look.');
    expect(text.indexOf('Broken part')).toBeLessThan(text.indexOf('Part-1.'));
    expect(text).toContain('Part-13.');
  });

  it('a health check that did not answer is still "can’t tell"', async () => {
    expect(await openSheet(null)).toContain('Can’t tell: off.');
  });
});

describe('a link that names one computer', () => {
  let dom: JSDOM;
  afterEach(() => { dom?.window.close(); vi.unstubAllGlobals(); });

  async function arrive(hash: string) {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: `http://localhost:4040/dashboard/console/${hash}` });
    for (const [k, v] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) })) vi.stubGlobal(k, v);
    vi.resetModules();
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const machines = [{ machineId: 'm-1', nickname: 'Cellar', isSelf: true, online: true }, { machineId: 'm&2', nickname: 'Attic', online: false }];
    const get = async (url: string) => (url === '/pool' ? { ok: true, data: { enabled: true, machines } } : { ok: false, reason: 'off' });
    const doc = dom.window.document;
    await renderMachines(doc.querySelector('main'), { get });
    return { doc, again: () => renderMachines(doc.querySelector('main'), { get }) };
  }
  const sheets = (doc: Document) => [...doc.querySelectorAll('.sheet-body')].length;

  it('opens that computer once, and a refresh does not open it again', async () => {
    const { doc, again } = await arrive('#/capacity/machines?m=m%262');
    expect(sheets(doc)).toBe(1);
    expect(doc.body.textContent).toContain('Open Attic');
    expect(dom.window.location.hash).toBe('#/capacity/machines');
    for (const s of doc.querySelectorAll('.sheet-body')) s.remove();
    await again();
    expect(sheets(doc)).toBe(0);
  });

  it('a computer that is gone: the list stays and says so', async () => {
    const { doc } = await arrive('#/capacity/machines?m=m-9');
    expect(sheets(doc)).toBe(0);
    expect(doc.querySelectorAll('.machine-card').length).toBe(2);
    expect(doc.body.textContent).toContain('That computer is no longer listed.');
  });

  it('the links of a stopped repair and of a lost permission open no sheet', async () => {
    expect(sheets((await arrive('#/capacity/machines?ack=m-1')).doc)).toBe(0);
    expect(sheets((await arrive('#/capacity/machines?fix=desktop-permission&m=m-1')).doc)).toBe(0);
  });
});
