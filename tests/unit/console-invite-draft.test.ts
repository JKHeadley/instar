/**
 * Other agents page, "I was sent one": a good check clears only the invite that was checked,
 * and its delayed closing never takes away newer text or another form. Runs the shipped page
 * in jsdom; the 0.9 s timer is run by hand. All text is made up; nothing is paired.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const FIRST = 'tlinv1:made-up-first', SECOND = 'tlinv1:made-up-second';
type Reply = { status: number; body: unknown };
type Box = { value: string };
type Button = { click(): void; disabled: boolean };

let dom: JSDOM;
let sent: unknown[];
let drawn: number;
let give: (r: Reply) => void;
let later: (() => void) | undefined;

const wait = (fn: () => unknown) => vi.waitFor(fn, { timeout: 10_000, interval: 10 });
const find = <T,>(q: string) => dom.window.document.querySelector(q) as unknown as T;
const box = () => find<Box>('.sheet textarea[aria-label="The invite you were sent"]');
const check = () => [...dom.window.document.querySelectorAll('.sheet button')].find((b) => b.textContent === 'Check it') as unknown as Button;
const said = () => dom.window.document.querySelector('.sheet')!.textContent!;

/** Paste the first invite and press "Check it"; the answer waits for give(). */
async function submit() {
  box().value = FIRST;
  check().click();
  await wait(() => expect(sent).toHaveLength(1));
}
async function accepted() {
  give({ status: 200, body: {} });
  await wait(() => expect(said()).toContain('Got it. Approve or decline it at the top of this page.'));
}

beforeEach(async () => {
  sent = []; drawn = 0; later = undefined;
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/people/agents?connect=paste', pretendToBeVisual: true });
  const bodies: Record<string, unknown> = {
    '/threadline/health': { agentRelay: { state: 'connected', recoverable: true }, relay: { state: 'connected' } },
    '/threadline/pairing': { pairings: [] },
    '/threadline/pairing/invites': { invites: [], pendingAccepts: [], knownPeers: [], restartNotices: [], handshake: [] },
  };
  const answer = (r: Reply) => ({ ok: r.status === 200, status: r.status, json: async () => r.body });
  for (const [k, value] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
    fetch: async (url: string, opts?: { method?: string; body?: string }) => {
      if (opts?.method === 'POST') { sent.push([url, JSON.parse(opts.body!)]); return answer(await new Promise<Reply>((r) => { give = r; })); }
      if (url === '/threadline/pairing') drawn++;
      return url in bodies ? answer({ status: 200, body: bodies[url] }) : answer({ status: 404, body: {} });
    } })) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number, ...rest: unknown[]) => {
    if (ms === 900) { later = fn; return 0; }
    return (real as any)(fn, ms, ...rest);
  }) as typeof setTimeout);
  vi.resetModules();
  const { renderAgents } = await import('../../dashboard/console/agents.js');
  await renderAgents(find('main'), {});
  await wait(() => expect(box()).not.toBeNull());
});

afterEach(() => { vi.restoreAllMocks(); find<Button | null>('.sheet-close')?.click(); dom.window.close(); });

describe('the invite form of the Other agents page', () => {
  it('a good check sends just that invite, clears it, closes the form and draws the page again', async () => {
    await submit();
    expect(sent).toEqual([['/threadline/pairing/invites/inspect', { invite: FIRST }]]);
    await accepted();
    expect(box().value).toBe('');
    later!();
    expect(find('.sheet')).toBeNull();
    await wait(() => expect(drawn).toBe(2));
  });

  it('an invite pasted while the first is checked stays, with its form, and can be checked', async () => {
    await submit();
    box().value = SECOND;
    give({ status: 200, body: {} });
    await wait(() => expect(said()).not.toContain('Checking…'));
    expect(box().value).toBe(SECOND);
    expect(said()).toContain('This one is not checked yet.'); // at once, never "Got it." beside an unchecked invite
    expect(said()).not.toContain('Got it.');
    expect(later).toBeUndefined();
    expect(check().disabled).toBe(false);
    check().click();
    await wait(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual(['/threadline/pairing/invites/inspect', { invite: SECOND }]);
  });

  it('an invite pasted just before the form would close keeps it open', async () => {
    await submit();
    await accepted();
    box().value = SECOND;
    later!();
    expect(box()?.value).toBe(SECOND);
    expect(check().disabled).toBe(false);
    expect(said()).toContain('This one is not checked yet.');
  });

  it('another form opened meanwhile is not closed', async () => {
    await submit();
    await accepted();
    find<Button>('.sheet-close').click();
    find<Button>('.connect-btn').click();
    box().value = SECOND;
    later!();
    expect(box()?.value).toBe(SECOND);
    expect(drawn).toBe(1);
  });

  it('the form closed by hand: the page is still drawn again', async () => {
    await submit();
    await accepted();
    find<Button>('.sheet-close').click();
    later!();
    await wait(() => expect(drawn).toBe(2));
  });

  it('a refused invite keeps its text and says why', async () => {
    await submit();
    give({ status: 400, body: { error: 'made-up reason' } });
    await wait(() => expect(said()).toContain('I can’t use that invite: made-up reason.'));
    expect(box().value).toBe(FIRST);
    expect(check().disabled).toBe(false);
    expect(later).toBeUndefined();
  });
});
