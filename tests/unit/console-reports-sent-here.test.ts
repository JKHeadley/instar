/**
 * Other agents page: reports other owners sent to this agent. The words are asked for only with the
 * PIN and shown as plain text. Runs the shipped page in jsdom. Every report here is invented.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Button = { click(): void };
let dom: JSDOM;
let sent: unknown[];
let show: unknown;
let reply: { status: number; body: unknown };

const wait = (fn: () => unknown) => vi.waitFor(fn, { timeout: 10_000, interval: 10 });
const page = () => dom.window.document.body.textContent!;
const sheet = () => dom.window.document.querySelector('.sheet')!;
const press = (words: string) => ([...dom.window.document.querySelectorAll('button')].find((b) => b.textContent!.includes(words)) as unknown as Button).click();
const FP = 'ab'.repeat(16);
const words = (n: number) => ({ from: FP, reportId: `fb-0000000${n}-0a1`, state: 'kept', receivedAt: `2030-01-0${n}T10:00:00.000Z`, digest: '0'.repeat(64), title: `Invented title ${n}`,
  text: `Invented words ${n} <img src=x>\nand a second line`, use: 'People read it. An AI does not.', aiMayRead: false, type: 'feature', instarVersion: '9.9.9' });

async function open() {
  const { renderAgents } = await import('../../dashboard/console/agents.js');
  await renderAgents(dom.window.document.querySelector('main') as any, {});
}
async function typePin() {
  press('Read reports received here');
  await wait(() => expect(dom.window.document.querySelector('.pin-input')).not.toBeNull());
  (dom.window.document.querySelector('.pin-input') as unknown as { value: string }).value = '000111';
  (dom.window.document.querySelector('form') as any).dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
}

beforeEach(() => {
  sent = []; show = { show: true }; reply = { status: 200, body: { texts: [words(2), words(1)], more: false, unreadable: 1 } };
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/people/agents', pretendToBeVisual: true });
  const bodies: Record<string, unknown> = {
    '/threadline/health': { agentRelay: { state: 'connected', recoverable: true }, relay: { state: 'connected' } },
    '/threadline/pairing': { pairings: [] },
    '/threadline/pairing/invites': { invites: [], pendingAccepts: [], knownPeers: [], restartNotices: [], handshake: [] },
    '/dashboard/unlock-check': { accepted: true },
  };
  const answer = (r: { status: number; body: unknown }) => ({ ok: r.status === 200, status: r.status, json: async () => r.body });
  for (const [k, value] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
    fetch: async (url: string, opts?: { method?: string; body?: string }) => {
      if (opts?.method === 'POST') { sent.push([url, JSON.parse(opts.body!)]); return answer(reply); }
      if (url === '/threadline/report-texts') return show ? answer({ status: 200, body: show }) : answer({ status: 404, body: {} });
      return url in bodies ? answer({ status: 200, body: bodies[url] }) : answer({ status: 404, body: {} });
    } })) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  vi.resetModules();
});
afterEach(() => { (dom.window.document.querySelector('.sheet-close') as unknown as Button | null)?.click(); dom.window.close(); });

describe('reports sent to this agent', () => {
  it('shows nothing where there is nothing to read, also when the server does not know the question', async () => {
    for (show of [{ show: false }, null]) { await open(); expect(page()).toContain('Connect another agent'); expect(page()).not.toContain('Read reports'); }
  });

  it('asks for the PIN, then lists the titles and shows one text as it was written', async () => {
    await open();
    expect(page()).not.toContain('Invented');
    await typePin();
    await wait(() => expect(sheet().textContent).toContain('Invented title 2'));
    expect(sent).toEqual([['/threadline/report-texts/read', { pin: '000111' }]]);
    expect([...sheet().querySelectorAll('.row-title')].map((r) => r.textContent)).toEqual(['Invented title 2', 'Invented title 1']);
    expect(sheet().textContent).toContain('Agent abababab');
    expect(sheet().textContent).toContain('One record could not be read.');
    expect(sheet().textContent).not.toContain('Invented words');
    press('Invented title 1');
    expect(sheet().querySelector('.report-words')!.textContent).toBe('Invented words 1 <img src=x>\nand a second line');
    expect(sheet().querySelector('img')).toBeNull();
    expect(sheet().textContent).toContain('People read it. An AI does not.');
    press('Back to the list');
    expect(sheet().querySelectorAll('.row-title')).toHaveLength(2);
  });

  it('says why when the PIN is wrong and opens nothing', async () => {
    reply = { status: 403, body: { error: 'Incorrect PIN' } };
    await open(); await typePin();
    await wait(() => expect(page()).toContain('Incorrect PIN'));
    expect(dom.window.document.querySelector('.sheet')).toBeNull();
  });
});
