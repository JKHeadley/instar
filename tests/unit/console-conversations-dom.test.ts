import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
const flush = () => new Promise((r) => setTimeout(r, 0));
const row = (n: number) => ({ ref: { kind: 'effort', id: `effort-${n}` }, title: `Effort ${n}`, kind: 'effort', role: 'front-door', visibleChildCount: 1, primaryPath: [] });
const page = (items: unknown[], nextCursor: string | null = null) => ({ revision: 'r1', asOf: '2026-11-05T09:00:00Z', partial: false, items, nextCursor });

afterEach(async () => {
  if (dom) { const { closeSheet } = await import('../../dashboard/console/ui.js'); closeSheet(); }
  dom?.window.close(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});

function openPage(hash: string) {
  vi.resetModules();
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: `http://localhost:4040/dashboard/console/${hash}` });
  for (const key of ['window', 'document', 'location', 'history', 'localStorage', 'sessionStorage']) vi.stubGlobal(key, (dom.window as any)[key]);
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 0));
  dom.window.scrollTo = vi.fn();
  dom.window.localStorage.setItem('instar_token', 'bearer');
  return dom.window.document.querySelector('main')!;
}

async function boot(hash: string, handler: (url: string, options?: any) => { status?: number; body: unknown } | Promise<{status?:number;body:unknown}>, ctx?: { selfRefreshing: () => void }) {
  const main = openPage(hash);
  const requests: Array<{ url: string; headers: Record<string, string>; method?:string; body?:string }> = [];
  vi.stubGlobal('fetch', async (url: string, options: any = {}) => {
    if (url === '/health') return new Response('{}');
    requests.push({ url, headers: options.headers || {}, method:options.method,body:options.body });
    const response = await (url === '/dashboard/unlock-check' ? { body: { accepted: true } }
      : url === '/dashboard/unlock' ? { body: { token: 'bearer', operatorSessionToken: 'human-proof', operatorSessionExpiresAt: new Date(Date.now() + 900000).toISOString() } }
        : handler(url,options));
    const status = response.status || 200;
    return { status, ok: status < 400, json: async () => response.body };
  });
  const { renderConversations } = await import('../../dashboard/console/conversations.js');
  const render = () => renderConversations(main, ctx as any);
  await render();
  expect(requests).toHaveLength(0); // No owner read before PIN proof.
  (main.querySelector('button') as HTMLButtonElement).click();
  await flush();
  const input = dom.window.document.querySelector('.pin-input') as HTMLInputElement;
  input.value = '123456';
  dom.window.document.querySelector('.pin-form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  for (let i = 0; i < 8; i++) await flush();
  return { main, requests, render };
}

describe('reaching saved chats from Conversations', () => {
  const saved = [{ title: 'Hidden orchard' }];
  async function screen(signedIn = false) {
    const main = openPage('#/work/conversations');
    const history = await import('../../dashboard/console/saved-chats.js');
    const list = vi.fn(async () => saved), dispose = vi.fn();
    vi.spyOn(history, 'savedChats').mockReturnValue({ list, dispose } as unknown as ReturnType<typeof history.savedChats>);
    const { renderConversations } = await import('../../dashboard/console/conversations.js');
    if (signedIn) {
      const { rememberOperatorSession } = await import('../../dashboard/console/ui.js');
      rememberOperatorSession({ operatorSessionToken: 'fixture', operatorSessionExpiresAt: new Date(Date.now() + 900000).toISOString() });
    }
    const render = () => renderConversations(main, undefined);
    return { main, render, list, dispose };
  }

  function offline(main: HTMLElement, link = true) {
    expect(main.textContent).toContain('The agent could not be reached.');
    expect(main.textContent).not.toContain('Hidden orchard');
    expect(main.textContent).not.toContain('Unlock');
    expect(main.querySelector('button')?.textContent).toBe('Try again');
    const links = main.querySelectorAll('a');
    expect(links).toHaveLength(link ? 1 : 0);
    if (link) {
      expect(links[0].textContent).toBe('Chats saved in this browser');
      expect(links[0].getAttribute('href')).toBe('#/work/chats');
    }
  }

  it('offers saved chats when the wrapper returns an earlier health answer', async () => {
    const { main, render } = await screen();
    const { createNetState } = await import('../../dashboard/console/net-state.js');
    const raw = vi.fn().mockResolvedValueOnce(new Response('{}')).mockRejectedValue(new TypeError('offline'));
    const net = createNetState({ fetchFn: raw, storage: localStorage, origin: location.origin, getToken: () => 'fixture' });
    // Only bearer reads are cacheable. Replay that path inside the fixture while
    // keeping the page probe public. Require the real wrapper to supply the header.
    const headers = { Authorization: 'Bearer fixture' };
    try {
      await net.fetch('/health', { headers });
      let replayed = false;
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        const response = await net.fetch(url, { ...init, headers });
        replayed = response.headers.has('X-Instar-Saved-At');
        return response;
      });
      await render();
      await flush();
      expect(replayed).toBe(true);
      offline(main);
    } finally { net.clear(); }
  });

  it.each([200, 500, 503, 401, 403, 404])('keeps the original unlock button after a public health answer of %i', async status => {
    const { main, render, list } = await screen();
    const probe = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status }));
    vi.stubGlobal('fetch', probe);
    const work = render();
    const button = main.querySelector('button');
    expect(button?.textContent).toBe('Unlock');
    await work;
    await flush();
    expect(main.querySelector('button')).toBe(button);
    expect(list).not.toHaveBeenCalled();
    expect(probe).toHaveBeenCalledTimes(1);
    const [url, init] = probe.mock.calls[0];
    expect(url).toBe('/health');
    expect(init.cache).toBe('no-store');
    expect(init.credentials).toBe('omit');
    expect(init.headers).toBeUndefined();
  });

  it.each([502, 530])('offers saved chats for a health response of %i', async status => {
    const { main, render } = await screen();
    vi.stubGlobal('fetch', async () => new Response(null, { status }));
    await render();
    await flush();
    offline(main);
  });

  it.each([502, 530])('offers saved chats for a signed graph response of %i', async status => {
    const { main, render } = await screen(true);
    vi.stubGlobal('fetch', async () => new Response('{}', { status }));
    await render();
    await flush();
    offline(main);
  });

  it('rejects a saved graph response even when its model is valid', async () => {
    const { main, render } = await screen(true);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(page([row(1)])), { headers: { 'X-Instar-Saved-At': '1' } }));
    await render();
    await flush();
    offline(main);
  });

  it.each(['empty', 'unreadable'])('omits the link and closes an %s store offline', async mode => {
    const { main, render, list, dispose } = await screen();
    if (mode === 'empty') list.mockResolvedValue([]);
    else list.mockRejectedValue(new Error('storage unavailable'));
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    await render();
    await flush();
    offline(main, false);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('returns to unlock when Try again reaches the server', async () => {
    const { main, render, dispose } = await screen();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(new Response('{}')));
    await render();
    await flush();
    offline(main);
    expect(dispose).toHaveBeenCalledTimes(1);
    main.querySelector('button')!.click();
    await flush();
    expect(main.querySelector('button')?.textContent).toBe('Unlock');
    expect(main.querySelector('a')).toBeNull();
  });

  it.each([5000, 20000])('offers saved chats at the request deadline of %i ms', async limit => {
    const { main, render, dispose } = await screen(limit === 20000);
    let unlockButton: Element | null = null;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(new DOMException('timeout', 'AbortError')));
    }));
    vi.useFakeTimers();
    try {
      const work = render();
      unlockButton = main.querySelector('button');
      await vi.advanceTimersByTimeAsync(limit - 1);
      expect(main.textContent).not.toContain('The agent could not be reached.');
      expect(main.querySelector('a')).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      await work;
      if (limit === 20000) { offline(main); return; }
      // The agent may only be slow: the step with the PIN stays, and the saved chats stand beside it.
      await vi.advanceTimersByTimeAsync(0);
      expect(main.querySelector('button')).toBe(unlockButton);
      expect(unlockButton?.textContent).toBe('Unlock');
      expect(main.textContent).not.toContain('The agent could not be reached.');
      expect([...main.querySelectorAll('a')].map(a => [a.textContent, a.getAttribute('href')]))
        .toEqual([['Chats saved in this browser', '#/work/chats']]);
      expect(dispose).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it.each(['navigation', 'redraw'])('ignores a late failed probe after %s', async change => {
    const { main, render, list } = await screen();
    let finish!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }))
      .mockResolvedValue(new Response('{}')));
    await render();
    if (change === 'navigation') location.hash = '#/work/chats';
    else await render();
    const button = main.querySelector('button');
    finish(new Response(null, { status: 530 }));
    await flush();
    expect(main.querySelector('button')).toBe(button);
    expect(list).not.toHaveBeenCalled();
  });

  it('closes a late saved list without adding a link after navigation', async () => {
    const { main, render, list, dispose } = await screen();
    let finish!: (rows: typeof saved) => void;
    list.mockReturnValue(new Promise<typeof saved>(resolve => { finish = resolve; }));
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    await render();
    await flush();
    offline(main, false);
    location.hash = '#/work/chats';
    finish(saved);
    await flush();
    expect(main.querySelector('a')).toBeNull();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('keeps the loading error for a malformed graph answer', async () => {
    const { main, render, list } = await screen(true);
    vi.stubGlobal('fetch', async () => new Response('{}'));
    await render();
    expect(main.textContent).toContain('Conversations could not be loaded. Try again.');
    expect(list).not.toHaveBeenCalled();
  });
});

describe('native console Conversations', () => {
  it('a hierarchy switched off here offers Chats instead of a dead end', async () => {
    const f = await boot('#/work/conversations', () => ({ status: 503, body: { code: 'conversation-graph-off' } }));
    expect(f.main.textContent).toContain('This view of your conversations is not switched on here yet.');
    const open = [...f.main.querySelectorAll('a')].find((a) => a.textContent === 'Open Chats') as HTMLAnchorElement;
    expect(open.getAttribute('href')).toBe('#/work/chats');
  });

  // "Watch the session" (Justin, topic 140618, 2026-11-14): a conversation's page links to the session answering it.
  it('a conversation page links to its running session, and says so plainly when none is running', async () => {
    const node = { ref: { kind: 'conversation', platform: 'telegram', chatId: '-100123', topicId: 42 }, title: 'Worker', kind: 'conversation' };
    const graph = (url: string) => url.endsWith('/pending') ? { body: { items: [] } } : { body: { partial: false, node, children: { items: [], nextCursor: null } } };
    const running = { sessions: [{ tmuxSession: 'echo-topic-42', status: 'running', conversationRef: 'telegram:42', startedAt: new Date(Date.now() - 7_200_000).toISOString() }], pool: { selfMachineNickname: 'Mac Studio' } };
    const f = await boot('#/work/conversations?node=opaque-node', (url) => url.startsWith('/sessions?scope=pool') ? { body: running } : graph(url));
    const link = f.main.querySelector('.conversation-live-session a') as HTMLAnchorElement;
    expect(link?.textContent).toBe('Watch the session');
    expect(link.getAttribute('href')).toBe('#/work/sessions?s=echo-topic-42');
    expect(f.main.querySelector('.conversation-live-session')!.textContent).toContain('Running on Mac Studio, started 2 h ago.');
    dom.window.close();
    const g = await boot('#/work/conversations?node=opaque-node', (url) => url.startsWith('/sessions?scope=pool') ? { body: { sessions: [], pool: {} } } : graph(url));
    expect(g.main.querySelector('.conversation-live-session a')).toBeNull();
    expect(g.main.querySelector('.conversation-live-session')!.textContent).toBe('No session is running for this conversation right now. The next message in it starts one.');
  });

  it('Review suggestions refreshes itself: the 30 s page re-run never reloads it or cancels an Accept', async () => {
    const calls: string[] = [];
    const ctx = { selfRefreshing: vi.fn() };
    let release!: () => void;
    const startGate = new Promise<void>((r) => { release = r; });
    const f = await boot('#/work/conversations?view=suggestions', async (url) => {
      calls.push(url);
      if (url.endsWith('/conversation-graph/suggestions')) return { body: { state: 'ready', items: [{ id: 'sg-0123456789abcdef0123', title: 'Project one', reason: '', frontDoor: { kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId: 5 }, members: [{ ref: { kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId: 5 }, title: 'Five' }] }] } };
      if (url.endsWith('/accept')) { await startGate; return { status: 404, body: {} }; }
      return { status: 404, body: {} };
    }, ctx);
    expect(ctx.selfRefreshing).toHaveBeenCalled();
    const { refreshHeld } = await import('../../dashboard/console/ui.js');
    expect(refreshHeld(f.main)).toBe(false);
    ([...f.main.querySelectorAll('button')].find((b) => b.textContent === 'Accept') as HTMLButtonElement).click();
    for (let i = 0; i < 4; i++) await flush();
    expect(refreshHeld(f.main)).toBe(true); // an Accept in progress holds any page refresh
    release();
    for (let i = 0; i < 8; i++) await flush();
    expect(refreshHeld(f.main)).toBe(false);
    expect(f.main.textContent).toContain('no longer available'); // the stop is said in words, never silent
  });

  // "Accept all N projects" (topic 141385, 2026-11-16): the button sat greyed out with no words while the
  // first project waited on a change, and one stuck project held up every other one.
  const tgRef = (topicId: number) => ({ kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId });
  const project = (n: number) => ({ id: `sg-0123456789abcdef012${n}`, title: `Project ${n}`, reason: '', frontDoor: tgRef(n), members: [{ ref: tgRef(n), title: `Conversation ${n}` }] });
  const effortFor = (n: number) => ({ kind: 'effort', id: `effort-000${n}` });
  /** A server whose one-call Accept groups each project at once, except what `override` answers itself. */
  function acceptServer(projects: number[], override: (url: string, body: any) => any = () => null) {
    const accepted: number[] = [];
    const handler = async (url: string, options: any = {}) => {
      const body = options.body ? JSON.parse(options.body) : undefined;
      const special = await override(url, body); if (special) return special;
      if (url.endsWith('/conversation-graph/suggestions')) return { body: { state: 'ready', items: projects.map(project) } };
      const n = Number(url.match(/sg-0123456789abcdef012(\d)/)?.[1]);
      if (url.endsWith('/accept')) { accepted.push(n); return { body: { id: project(n).id, state: 'accepted', group: effortFor(n), moved: 1, skipped: 0, placedElsewhere: false } }; }
      return { status: 404, body: {} };
    };
    return { handler, accepted };
  }
  const allButton = (main: Element) => [...main.querySelectorAll('button')].find((b) => /projects/.test(b.textContent || '')) as HTMLButtonElement;
  const progressLine = (main: Element) => main.querySelector('.conversation-suggestion-progress')!.textContent || '';

  it('Accept all says which project it is on beside the button, goes past one that cannot finish, and re-enables a retry', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const server = acceptServer([1, 2, 3], async (url) => {
      if (url.endsWith('sg-0123456789abcdef0122/accept')) { await gate; return { status: 404, body: {} }; }
      return null;
    });
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    const all = allButton(f.main);
    expect(all.textContent).toBe('Accept all 3 projects');
    expect(progressLine(f.main)).toBe('');
    all.click();
    for (let i = 0; i < 40; i++) await flush();
    // Held on project 2: the button is disabled, and the line beside it says what is running.
    expect(all.disabled).toBe(true);
    expect(progressLine(f.main)).toContain('Accepting 2 of 3: Project 2.');
    expect(progressLine(f.main)).toContain('Starting…');
    release();
    for (let i = 0; i < 40; i++) await flush();
    expect(server.accepted).toEqual([1, 3]); // project 3 was not held up by project 2
    expect(progressLine(f.main)).toBe('2 of 3 projects accepted. 1 did not finish; its card says why. Tap Continue to try again.');
    expect(all.disabled).toBe(false);
    expect(all.textContent).toBe('Continue accepting projects');
    expect(f.main.textContent).toContain('no longer available'); // the card of the one that stopped says why
  });

  it('Accept all shows what a slow change is waiting for, and stops with words when changes are not being confirmed', async () => {
    const pending = { status: 202, body: { state: 'working', step: 'creating', text: 'Creating the group… Saved here. Waiting for Laptop to confirm.', waitingMachines: [{ machineId: 'm_laptop', name: 'Laptop' }], agentNotAnswering: false, retryAfterMs: 2500 } };
    const server = acceptServer([1, 2, 3], (url) => url.endsWith('/accept') ? pending : null);
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    const all = allButton(f.main);
    vi.useFakeTimers();
    try {
      all.click();
      await vi.advanceTimersByTimeAsync(11000);
      expect(all.disabled).toBe(true);
      expect(progressLine(f.main)).toMatch(/^Accepting 1 of 3: Project 1\. Creating the group… Saved here\. Waiting for Laptop to confirm\. \(\d+ s\)$/);
      // Each change waits 150 s for the other machines (ACCEPT_CHANGE_CONFIRM_WAIT_MS), so at 151 s the first
      // project counts as still waiting and the second is running; Accept all has not stopped.
      await vi.advanceTimersByTimeAsync(140000);
      expect(all.disabled).toBe(true);
      expect(progressLine(f.main)).toContain('Accepting 2 of 3: Project 2.');
      // It stops only after three projects in a row are still waiting (ACCEPT_ALL_STOP_AFTER_WAITING).
      await vi.advanceTimersByTimeAsync(320000);
      expect(progressLine(f.main)).toBe('Stopped at 3 of 3: changes are not being confirmed right now. 0 of 3 accepted. Tap Continue to try again; nothing is lost.');
      expect(all.disabled).toBe(false);
      expect(all.textContent).toBe('Continue accepting projects');
      expect(server.accepted).toEqual([]);
    } finally { vi.useRealTimers(); }
  });

  it('Accept all never stays disabled without words when the page itself fails', async () => {
    const server = acceptServer([1, 2]);
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    const all = allButton(f.main);
    // A storage failure inside the page (private window, blocked site data) while an Accept runs.
    vi.spyOn(dom.window.Storage.prototype, 'getItem').mockImplementation(() => { throw new TypeError('boom'); });
    vi.spyOn(JSON, 'stringify').mockImplementationOnce(() => { throw new TypeError('boom'); });
    all.click();
    for (let i = 0; i < 40; i++) await flush();
    expect(all.disabled).toBe(false);
    expect(progressLine(f.main)).not.toBe('');
  });

  // Round 2 (topic 144007, 2026-11-16): the 15-minute unlock ran out part-way through Accept all, the page was
  // cleared to Unlock, and after the PIN the list reloaded ("Loading suggestions…") with the button reset.
  const submitPin = async () => {
    const input = dom.window.document.querySelector('.pin-input') as HTMLInputElement;
    input.value = '123456';
    input.closest('form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    for (let i = 0; i < 8; i++) await flush();
  };
  it('Accept all asks for the PIN in a sheet when the unlock would run out, and the page and its run carry on', async () => {
    const server = acceptServer([1, 2, 3]);
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    const all = allButton(f.main);
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start + 11 * 60000); // 4 minutes of the unlock left
    all.click();
    for (let i = 0; i < 8; i++) await flush();
    // A sheet asks for the PIN; the list, the button and the cards are all still on the page.
    expect(dom.window.document.querySelector('.pin-input')).not.toBeNull();
    expect(allButton(f.main)).toBe(all);
    expect(f.main.textContent).toContain('Project 3');
    expect(server.accepted).toEqual([]);
    await submitPin();
    for (let i = 0; i < 60; i++) await flush();
    expect(server.accepted).toEqual([1, 2, 3]);
    expect(progressLine(f.main)).toBe('All 3 projects accepted.');
    // Finished cards keep their words and link but no Accept/Reject buttons (round 3: one still read "Accept").
    const left = [...f.main.querySelectorAll('.conversation-suggestion button')].map((b) => b.textContent);
    expect(left.filter((t) => t === 'Accept' || t === 'Continue' || t === 'Reject')).toEqual([]);
    expect(f.requests.filter((r) => r.url === '/conversation-graph/suggestions')).toHaveLength(1); // never reloaded
    clock.mockRestore();
  });

  it('closing that PIN sheet leaves words and a button that works, never a reload', async () => {
    const server = acceptServer([1, 2]);
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    const all = allButton(f.main);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 12 * 60000);
    all.click();
    for (let i = 0; i < 8; i++) await flush();
    const { closeSheet } = await import('../../dashboard/console/ui.js');
    closeSheet();
    for (let i = 0; i < 8; i++) await flush();
    expect(progressLine(f.main)).toBe('Accept all did not start: it needs your PIN.');
    expect(all.disabled).toBe(false);
    expect(all.textContent).toBe('Continue accepting projects');
    expect(server.accepted).toEqual([]);
    clock.mockRestore();
  });

  it('a list with a project part-way accepted offers to continue, not to start again', async () => {
    const server = acceptServer([1, 2], (url) => url.endsWith('/conversation-graph/suggestions')
      ? { body: { state: 'ready', items: [{ ...project(1), accepting: true }, project(2)] } } : null);
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    expect(allButton(f.main).textContent).toBe('Continue accepting projects');
  });

  it('a list that does not load says so and offers Try again, and a slow one says it is still loading', async () => {
    let fail = true; let release!: () => void;
    const server = acceptServer([1, 2], async (url) => {
      if (!url.endsWith('/conversation-graph/suggestions')) return null;
      if (fail) { fail = false; return { status: 500, body: {} }; }
      await new Promise<void>((r) => { release = r; });
      return null;
    });
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    expect(f.main.textContent).toContain('Suggestions could not be loaded. Nothing is lost. Tap Try again.');
    const again = [...f.main.querySelectorAll('button')].find((b) => b.textContent === 'Try again') as HTMLButtonElement;
    expect(again).toBeTruthy();
    vi.useFakeTimers();
    try {
      again.click();
      await vi.advanceTimersByTimeAsync(6000);
      expect(f.main.textContent).toContain('Still loading suggestions. Your agent is busy; this can take up to 20 seconds.');
      release();
      await vi.advanceTimersByTimeAsync(10);
    } finally { vi.useRealTimers(); }
    for (let i = 0; i < 8; i++) await flush();
    expect(allButton(f.main).textContent).toBe('Accept all 2 projects');
  });

  it('a graph that is not open yet (after a restart) says what is happening and tries again by itself', async () => {
    // Accept-all round 3: after a restart the page said "Your agent did not answer in time. Try again." for
    // half an hour, with nothing happening unless the owner kept tapping.
    let pending = 2;
    const server = acceptServer([1, 2], (url) => {
      if (!url.endsWith('/conversation-graph/suggestions')) return null;
      if (pending > 0) { pending -= 1; return { status: 503, body: { code: 'conversation-graph-pending' } }; }
      return null;
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
      for (let i = 0; i < 8; i++) await flush();
      expect(f.main.textContent).toContain('Your agent is still getting your conversations ready. This can take a few minutes after it restarts. Trying again by itself in 15 seconds.');
      expect([...f.main.querySelectorAll('button')].some((b) => b.textContent === 'Try again')).toBe(true);
      await vi.advanceTimersByTimeAsync(15000);
      for (let i = 0; i < 8; i++) await flush();
      expect(f.main.textContent).toContain('Trying again by itself in 15 seconds.');
      await vi.advanceTimersByTimeAsync(15000);
      for (let i = 0; i < 8; i++) await flush();
      expect(allButton(f.main).textContent).toBe('Accept all 2 projects');
    } finally { vi.useRealTimers(); }
  });

  it('tapping Try again while an automatic retry is pending loads once, not twice', async () => {
    let reads = 0;
    const server = acceptServer([1, 2], (url) => {
      if (!url.endsWith('/conversation-graph/suggestions')) return null;
      reads += 1;
      return reads === 1 ? { status: 503, body: { code: 'conversation-graph-pending' } } : null;
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
      for (let i = 0; i < 8; i++) await flush();
      const again = [...f.main.querySelectorAll('button')].find((b) => b.textContent === 'Try again') as HTMLButtonElement;
      again.click();
      for (let i = 0; i < 8; i++) await flush();
      expect(allButton(f.main).textContent).toBe('Accept all 2 projects');
      await vi.advanceTimersByTimeAsync(20000);
      for (let i = 0; i < 8; i++) await flush();
      expect(reads).toBe(2);
    } finally { vi.useRealTimers(); }
  });

  it('suggestionsUnavailable: joining is not retried; a long wait stops retrying and says so', async () => {
    const { suggestionsUnavailable } = await import('../../dashboard/console/conversation-suggestions.js');
    expect(suggestionsUnavailable({ status: 503, data: { awaitingJoin: true } }, 0)).toEqual({ text: 'Suggestions are not available until your machines finish joining.', retryInMs: 0 });
    expect(suggestionsUnavailable({ status: 0 }, 0).retryInMs).toBe(15000);
    expect(suggestionsUnavailable({ status: 503, data: {} }, 4 * 60000 + 59000).retryInMs).toBe(15000);
    const late = suggestionsUnavailable({ status: 0 }, 5 * 60000);
    expect(late.retryInMs).toBe(0);
    expect(late.text).toBe('Your agent is still getting your conversations ready after 5 minutes of trying. Nothing is lost. Tap Try again, or come back in a few minutes.');
    expect(suggestionsUnavailable({ status: 500, data: {} }, 0)).toEqual({ text: 'Suggestions could not be loaded. Nothing is lost. Tap Try again.', retryInMs: 0 });
  });

  it('when the server hands the decision back, the card offers Accept again AND Reject; a closed one leaves the card', async () => {
    const server = acceptServer([1, 2], (url) => {
      if (/sg-0123456789abcdef0121\/accept$/.test(url)) return { status: 409, body: { id: 'x', state: 'refused', step: 'naming', code: 'group-not-found', text: 'The group cannot be found on this machine right now. Tap Accept again later, or Reject to drop this suggestion.' } };
      if (/sg-0123456789abcdef0122\/accept$/.test(url)) return { status: 409, body: { id: 'y', state: 'refused', step: 'moving', code: 'group-gone', text: 'The group for this suggestion was removed, so this suggestion is closed. Nothing else was changed.' } };
      return null;
    });
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    for (let i = 0; i < 10; i++) await flush();
    const cardButtons = (label: RegExp) => [...f.main.querySelectorAll('button')].filter((b) => label.test(b.textContent || '')) as HTMLButtonElement[];
    for (const b of cardButtons(/^Accept$/)) b.click();
    for (let i = 0; i < 30; i++) await flush();
    expect(cardButtons(/^Accept again$/)).toHaveLength(1);
    expect(cardButtons(/^Reject$/).some((b) => !b.disabled)).toBe(true);
    expect(f.main.textContent).toContain('this suggestion is closed');
  });

  it('a project the agent does not answer for is a wait with plain words, never "no longer available"', async () => {
    // Real two-machine run (accept-all round 2): with the M5 frozen, the Studio's requests timed out and the
    // cards said "This suggestion is no longer available" — untrue, nothing was refused.
    const silentFor = (url: string) => /sg-0123456789abcdef012[23]\/accept$/.test(url);
    const server = acceptServer([1, 2, 3], (url) => silentFor(url) ? { status: 408, body: {} } : null);
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    allButton(f.main).click();
    for (let i = 0; i < 60; i++) await flush();
    expect(server.accepted).toEqual([1]);
    // Two projects in a row without an answer no longer stop the run early (the stop needs three:
    // ACCEPT_ALL_STOP_AFTER_WAITING); the run ends and says how many did not finish.
    expect(progressLine(f.main)).toBe('1 of 3 projects accepted. 2 did not finish; their cards say why. Tap Continue to try again.');
    expect(f.main.textContent).not.toContain('no longer available');
    expect(f.main.textContent).toContain('The agent did not answer. Tap Continue to try again; nothing is lost.');
    expect(allButton(f.main).disabled).toBe(false);
  });

  it('three projects in a row without an answer stop Accept all with plain words', async () => {
    const silentFor = (url: string) => /sg-0123456789abcdef012[234]\/accept$/.test(url);
    const server = acceptServer([1, 2, 3, 4, 5], (url) => silentFor(url) ? { status: 408, body: {} } : null);
    const f = await boot('#/work/conversations?view=suggestions', server.handler, { selfRefreshing: vi.fn() });
    allButton(f.main).click();
    for (let i = 0; i < 80; i++) await flush();
    expect(server.accepted).toEqual([1]); // project 5 is not tried after three in a row did not answer
    expect(progressLine(f.main)).toBe('Stopped at 4 of 5: your agent is not answering right now. 1 of 5 accepted. Tap Continue to try again; nothing is lost.');
    expect(allButton(f.main).disabled).toBe(false);
  });

  it('the ordinary Conversations list keeps the console page refresh', async () => {
    const ctx = { selfRefreshing: vi.fn() };
    await boot('#/work/conversations', (url) => ({ body: url.includes('/pending') ? { items: [] } : { ...page([row(1)]), capabilities: {} } }), ctx);
    expect(ctx.selfRefreshing).not.toHaveBeenCalled();
  });

  it('clears private DOM on PIN-proof expiry without waiting for page refresh or sheet dismissal', async()=>{
    const f=await boot('#/work/conversations',url=>({body:url.includes('/pending')?{items:[]}:{...page([{...row(0),title:'PRIVATE-EXPIRY-CANARY'}]),capabilities:{ownerCorrections:true}}}));
    expect(f.main.textContent).toContain('PRIVATE-EXPIRY-CANARY');
    const create=[...f.main.querySelectorAll('button')].find(button=>button.textContent==='Create group')!;
    create.click();for(let i=0;i<4;i++)await flush();
    expect(document.querySelector('[role=dialog]')).not.toBeNull();
    const before=f.requests.length,actualNow=Date.now();vi.spyOn(Date,'now').mockReturnValue(actualNow+901000);
    for(let i=0;i<80&&!f.main.textContent?.includes('Unlock to see');i++)await new Promise(resolve=>setTimeout(resolve,10));
    expect(f.main.textContent).not.toContain('PRIVATE-EXPIRY-CANARY');expect(f.main.textContent).toContain('Unlock to see');
    expect(document.querySelector('[role=dialog]')).toBeNull();expect(f.requests.length).toBe(before);
  });

  it.each([false,true,'true'])('keeps privacy erasure separate from unavailable ordinary correction capability (%s)',async ownerErasure=>{
    const {main,requests}=await boot('#/work/conversations?node=retained-effort',()=>({body:{partial:true,replicationState:'pending',node:row(1),children:{items:[],nextCursor:null},capabilities:{ownerCorrections:false,ownerErasure},erasure:{headerForgotten:false}}}));
    expect([...main.querySelectorAll('button')].some(b=>b.textContent==='Forget name')).toBe(ownerErasure===true);expect([...main.querySelectorAll('button')].some(b=>['Move','Rename group','Choose front door'].includes(b.textContent||''))).toBe(false);
    if(ownerErasure===true){([...main.querySelectorAll('button')].find(b=>b.textContent==='Forget name') as HTMLButtonElement).click();expect(document.querySelector('[role=dialog]')?.textContent).toContain('Original messages stay');expect(requests.some(r=>r.method==='POST'&&r.url==='/conversation-graph/forget-header')).toBe(false);}
  });

  it.each([false,true])('mounts root effort creation only with actual server capability (%s)',async enabled=>{
    const {main}=await boot('#/work/conversations',()=>({body:{...page([]),capabilities:{ownerCorrections:enabled}}}));
    expect([...main.querySelectorAll('button')].some(b=>b.textContent==='Create group')).toBe(enabled);
  });
  it.each(['effort','conversation'])('mounts effort controls only on an effort node (%s)',async kind=>{
    const node=kind==='effort'?row(1):{ref:{kind:'conversation',platform:'telegram',chatId:'-100123',topicId:42},title:'Worker'};
    const {main}=await boot('#/work/conversations?node=opaque-node',url=>url.endsWith('/pending')?{body:{items:[]}}:{body:{partial:false,node,children:{items:[],nextCursor:null},correction:{moveEligible:true,replacesPlacementEventIds:[],replacesFrontDoorEventIds:[],headerVersion:0}}});
    expect([...main.querySelectorAll('button')].some(b=>b.textContent==='Rename group')).toBe(kind==='effort');
    expect([...main.querySelectorAll('button')].some(b=>b.textContent==='Choose front door')).toBe(kind==='effort');
  });
  it('synchronously clears an actual mounted naming sheet when owner proof is forgotten',async()=>{
    await boot('#/work/conversations?node=opaque-node',url=>url.endsWith('/pending')?{body:{items:[]}}:{body:{partial:false,node:row(1),children:{items:[],nextCursor:null},correction:{moveEligible:true,replacesPlacementEventIds:[],replacesFrontDoorEventIds:[],headerVersion:0}}});
    ([...document.querySelectorAll('button')].find(b=>b.textContent==='Rename group') as HTMLButtonElement).click();for(let i=0;i<5;i++)await flush();
    const input=document.querySelector('[role=dialog] input') as HTMLInputElement;input.value='private mounted draft';
    const {forgetOperatorSession}=await import('../../dashboard/console/ui.js');forgetOperatorSession();
    expect(input.value).toBe('');expect(document.querySelector('[role=dialog]')).toBeNull();expect(document.querySelector('main')?.textContent).toContain('Unlock');
  });

  it.each([undefined,'not-recorded'])('retains uncertain request IDs and clears only an authoritative pre-admission rejection (%s)',async(requestState)=>{
    await boot('#/work/conversations?node=effort-1',url=>{
      if(url.endsWith('/pending'))return{body:{items:[]}};
      if(url.includes('/destinations?'))return{body:page([row(2)])};
      if(url.endsWith('/preview'))return{body:{eligible:true}};
      if(url.endsWith('/changes'))return{status:409,body:{code:'placement-conflict',...(requestState?{requestState}:{})}};
      return{body:{partial:false,node:row(1),children:{items:[],nextCursor:null},path:[],links:[],correction:{moveEligible:true,replacesPlacementEventIds:[]}}};
    });
    const button=(label:string)=>[...dom.window.document.querySelectorAll('button')].find(button=>button.textContent===label) as HTMLButtonElement;
    button('Move').click();for(let i=0;i<5;i++)await flush();button('Effort 2').click();for(let i=0;i<5;i++)await flush();
    button('Confirm move').click();for(let i=0;i<5;i++)await flush();
    const tracked=JSON.parse(dom.window.sessionStorage.getItem(dom.window.sessionStorage.key(0)!)!);
    expect(tracked).toHaveLength(requestState==='not-recorded'?0:1);
  });
  it.each([null,'prior-request-0001'])('blocks destination search until pending restoration finishes (%s)',async(requestId)=>{
    let release!:(value:{body:unknown})=>void;
    const pending=new Promise<{body:unknown}>(resolve=>{release=resolve;});
    const {requests}=await boot('#/work/conversations?node=effort-1',url=>{
      if(url.endsWith('/pending'))return pending;
      if(url.includes('/changes/'))return{status:202,body:{state:'saved-pending'}};
      if(url.includes('/destinations?'))return{body:page([row(2)])};
      return{body:{partial:false,node:row(1),children:{items:[],nextCursor:null},path:[],links:[],correction:{moveEligible:true,replacesPlacementEventIds:[]}}};
    });
    ([...dom.window.document.querySelectorAll('button')].find(button=>button.textContent==='Move') as HTMLButtonElement).click();
    const search=dom.window.document.querySelector('[role=dialog] input') as HTMLInputElement;
    expect(search.disabled).toBe(true);search.value='other';search.dispatchEvent(new dom.window.Event('change'));
    for(let i=0;i<3;i++)await flush();
    expect(requests.some(request=>request.url.includes('/destinations?'))).toBe(false);
    release({body:{items:[{subject:row(1).ref,requestId}]}});for(let i=0;i<5;i++)await flush();
    search.dispatchEvent(new dom.window.Event('change'));for(let i=0;i<3;i++)await flush();
    expect(search.disabled).toBe(true);
    expect(requests.some(request=>request.url.includes('/destinations?'))).toBe(false);
    expect(requests.some(request=>request.url==='/conversation-graph/changes')).toBe(false);
  });
  it('previews a move, leaves canonical content unchanged while Saved Pending, and confirms cancellation by status',async()=>{
    const {main,requests}=await boot('#/work/conversations?node=effort-1',(url)=>{
      if(url.endsWith('/pending'))return{body:{items:[]}};
      if(url.includes('/destinations?'))return{body:page([row(2)])};
      if(url.endsWith('/preview'))return{body:{eligible:true}};
      if(url.endsWith('/cancel'))return{status:202,body:{state:'cancel-pending'}};
      if(url.includes('/changes/'))return{body:{state:'canceled',requestId:decodeURIComponent(url.split('/').at(-1)!)}};
      if(url.endsWith('/changes'))return{status:202,body:{state:'saved-pending',custody:{kind:'external-custody'},eventId:'graph-event:change-abcdefgh',waitingMachines:[{machineId:'peer',name:'Sleeping laptop'}],cancelEligible:true}};
      return{body:{partial:false,node:row(1),children:{items:[],nextCursor:null},path:[],links:[],correction:{moveEligible:true,replacesPlacementEventIds:[]}}};
    });
    const button=(label:string)=>[...dom.window.document.querySelectorAll('button')].find(button=>button.textContent===label) as HTMLButtonElement;
    button('Move').click();for(let i=0;i<5;i++)await flush();button('Effort 2').click();for(let i=0;i<5;i++)await flush();
    expect(dom.window.document.querySelector('[role=dialog]')?.textContent).toContain('Move from Unassigned to Effort 2');
    button('Confirm move').click();for(let i=0;i<5;i++)await flush();
    expect(dom.window.document.querySelector('[role=dialog]')?.textContent).toContain('Saved independently, waiting for sync with Sleeping laptop');
    expect(main.querySelector('h1')?.textContent).toBe('Effort 1');
    const write=requests.find(request=>request.url==='/conversation-graph/changes')!;
    expect(JSON.parse(write.body!).change).toMatchObject({kind:'set-primary-placement',subject:row(1).ref,parent:row(2).ref,replacesPlacementEventIds:[]});
    button('Cancel change').click();for(let i=0;i<5;i++)await flush();
    expect(dom.window.document.querySelector('[role=dialog]')?.textContent).toContain('Cancellation is waiting');
    button('Check status').click();for(let i=0;i<5;i++)await flush();
    expect(dom.window.document.querySelector('[role=dialog]')?.textContent).toContain('Canceled. The agreed placement stays as it was.');
  });
  it('retries the exact request identity after an uncertain response',async()=>{
    let writes=0;
    const {requests}=await boot('#/work/conversations?node=effort-1',(url)=>{
      if(url.endsWith('/pending'))return{body:{items:[]}};
      if(url.includes('/destinations?'))return{body:page([row(2)])};
      if(url.endsWith('/preview'))return{body:{eligible:true}};
      if(url.endsWith('/changes')){if(++writes===1)throw new Error('connection interrupted');return{body:{state:'committed'}};}
      if(url.includes('/changes/'))return{status:404,body:{code:'not-found'}};
      return{body:{partial:false,node:row(1),children:{items:[],nextCursor:null},path:[],links:[],correction:{moveEligible:true,replacesPlacementEventIds:[]}}};
    });
    const button=(label:string)=>[...dom.window.document.querySelectorAll('button')].find(button=>button.textContent===label) as HTMLButtonElement;
    button('Move').click();for(let i=0;i<5;i++)await flush();button('Effort 2').click();for(let i=0;i<5;i++)await flush();
    button('Confirm move').click();for(let i=0;i<5;i++)await flush();
    expect(dom.window.document.querySelector('[role=dialog]')?.textContent).toContain('save has not been confirmed');
    const entry=JSON.parse(dom.window.sessionStorage.getItem(dom.window.sessionStorage.key(0)!)!)[0];
    expect(Object.keys(entry).sort()).toEqual(['requestId','subject']);
    (dom.window.document.querySelector('.sheet-close') as HTMLButtonElement).click();
    button('Move').click();for(let i=0;i<5;i++)await flush();
    expect(requests.filter(request=>request.url==='/conversation-graph/changes')).toHaveLength(1);
    expect(requests.some(request=>request.url===`/conversation-graph/changes/${entry.requestId}`)).toBe(true);
    button('Retry same request').click();for(let i=0;i<5;i++)await flush();
    const intents=requests.filter(request=>request.url==='/conversation-graph/changes');
    expect(intents).toHaveLength(2);expect(intents[0].body).toBe(intents[1].body);
    expect(dom.window.document.querySelector('[role=dialog]')?.textContent).toContain('Placement updated.');
  });
  it('requires human unlock and shows five safe text rows with All and search reachable', async () => {
    const { main, requests } = await boot('#/work/conversations', () => ({ body: page(Array.from({ length: 7 }, (_, n) => row(n))) }));
    expect(main.querySelectorAll('.conversation-row')).toHaveLength(5);
    expect(main.textContent).toContain('All conversations');
    expect(main.querySelector('input[type=search]')).not.toBeNull();
    const graph = requests.find((r) => r.url.startsWith('/conversation-graph/'))!;
    expect(graph.headers).toMatchObject({ Authorization: 'Bearer bearer', 'X-Instar-Operator-Session': 'human-proof' });
    expect(dom.window.localStorage.getItem('human-proof')).toBeNull();
  });
  it('search is server scoped, paging preserves query, and title text cannot inject markup', async () => {
    const { main, requests } = await boot('#/work/conversations?view=all&q=ship', (url) => ({ body: url.includes('cursor=')
      ? page([{ ...row(2), title: '<img src=x onerror=alert(1)>' }]) : page([row(1)], 'next+/=') }));
    expect(requests.some((r) => r.url === '/conversation-graph/roots?view=all&q=ship')).toBe(true);
    ([...main.querySelectorAll('button')].find((b) => b.textContent === 'Show more') as HTMLButtonElement).click();
    for (let i = 0; i < 5; i++) await flush();
    expect(requests.some((r) => r.url.includes('q=ship&cursor=next%2B%2F%3D'))).toBe(true);
    expect(main.querySelectorAll('.conversation-row')).toHaveLength(2);
    expect(main.querySelector('img')).toBeNull();
    expect(main.textContent).toContain('<img src=x');
  });
  it('drops private rows on expired operator proof instead of retaining a cached owner view', async () => {
    let expired = false;
    const { main, render } = await boot('#/work/conversations', () => expired ? { status: 403, body: { code: 'operator-session-expired' } } : { body: page([row(1)]) });
    expect(main.textContent).toContain('Effort 1');
    expired = true;
    await render();
    expect(main.textContent).not.toContain('Effort 1');
    expect(main.textContent).toContain('Unlock');
  });
  it('deep worker opens source before More and preserves search origin in Back', async () => {
    const { main } = await boot('#/work/conversations?view=all&q=worker&node=opaque-source', () => ({ body: {
      partial: false, node: { ...row(1), ref: { kind: 'conversation', platform: 'telegram', chatId: '-100123', topicId: 456 }, kind: 'conversation', title: 'Worker', platform: 'telegram', openUrl: 'https://t.me/c/123/456' },
      path: [row(0)], children: { items: [], nextCursor: null }, links: [], provenance: [],
    } }));
    const more = main.querySelector('details')!;
    const platform = more.querySelector('a.btn-quiet');
    expect(platform?.getAttribute('href')).toBe('https://t.me/c/123/456');
    expect(platform?.textContent).toBe('Open in Telegram');
    expect(main.querySelector('a.btn-primary')).toBeNull();
    expect(more.textContent).toContain('Front door');
    expect(main.querySelector('details')?.open).toBe(false);
    expect(main.querySelector('a')?.getAttribute('href')).toBe('#/work/conversations?view=all&q=worker');
  });
  it('a dark or missing route is an honest unavailable state', async () => {
    const { main } = await boot('#/work/conversations', () => ({ status: 503, body: { code: 'conversation-graph-off' } }));
    expect(main.textContent).toContain('not switched on');
    expect(main.textContent).not.toContain('No groups');
  });
  it.each([200,404])('resolves a worker front door only from an authorized ancestor effort read (%s)',async(status)=>{
    const worker={kind:'conversation',platform:'telegram',chatId:'-100123',topicId:456};
    const frontDoor={kind:'conversation',platform:'telegram',chatId:'-100123',topicId:789};
    const effort=row(1).ref;
    const {encodeNodeRef}=await import('../../dashboard/console/conversations-model.js');
    const ancestorRoute=`/conversation-graph/nodes/${encodeNodeRef(effort)}`;
    const {main,requests}=await boot('#/work/conversations?view=all&q=worker&node=worker',url=>{
      if(url===ancestorRoute)return{status,body:{partial:false,node:{...row(1),metadata:{frontDoor}},path:[],children:{items:[],nextCursor:null},links:[]}};
      return{body:{partial:false,node:{ref:worker,title:'Worker',openUrl:'https://t.me/c/123/456'},path:[{ref:effort,title:'Effort'}],children:{items:[],nextCursor:null},links:[]}};
    });
    expect(requests.filter(r=>r.url===ancestorRoute)).toHaveLength(0);
    const details=main.querySelector('details')!;details.open=true;details.dispatchEvent(new dom.window.Event('toggle'));
    for(let i=0;i<5;i++)await flush();
    expect(requests.filter(r=>r.url===ancestorRoute)).toHaveLength(1);
    const shortcut=[...details.querySelectorAll('a')].find(a=>a.textContent==='Go to front door');
    expect(!!shortcut).toBe(status===200);
    if(shortcut)expect(shortcut.getAttribute('href')).toContain(encodeNodeRef(frontDoor));
    expect([...main.querySelectorAll('a')].find(a=>a.textContent==='Back to results')?.getAttribute('href')).toBe('#/work/conversations?view=all&q=worker');
  });
});

it('mounts source cards beside the original history after owner unlock', async () => {
  const ref={kind:'conversation',platform:'telegram',chatId:'-1001',topicId:42};
  const token=Buffer.from(JSON.stringify({chatId:'-1001',kind:'conversation',platform:'telegram',topicId:42})).toString('base64url');
  const {main,requests}=await boot('#/work/conversations?node='+token,url=>{
    if(url.includes('/messages?'))return {body:{messages:[{messageId:1,text:'Choose the launch date',timestamp:'2026-11-17T12:00:00Z',fromUser:true}]}};
    if(url.startsWith('/conversation-graph/nodes/'))return {body:{node:{ref,title:'Website launch',source:{platform:'telegram',conversationId:42}},partial:false,children:{items:[]}}};
    if(url.startsWith('/work-board?'))return {body:{cards:[{id:'wc_1234567890abcdef',title:'Choose the launch date',needLine:'Yours to do',source:{conversationKey:'telegram:42',messageId:'1'}}],total:1,nextPage:null,newestHlc:{physical:1,logical:0,node:'m'},sourceRevision:'a'.repeat(64),behind:null}};
    if(url==='/conversation-graph/pending')return {body:{items:[],total:0,nextOffset:null}};
    return {status:404,body:{}};
  });
  expect(main.querySelector('.conversation-transcript')?.textContent).toContain('Choose the launch date');
  const tile=main.querySelector('.conversation-source-cards a');expect(tile?.textContent).toContain('Choose the launch date');
  expect(tile?.getAttribute('href')).toBe('#/work/board?card=wc_1234567890abcdef');
  const read=requests.find(r=>r.url.startsWith('/work-board?'));expect(read?.headers['X-Instar-Operator-Session']).toBe('human-proof');
  expect(read?.url).toContain('sourceConversationKey=telegram%3A42');
});

describe('conversation row state', () => {
  const activity = '2026-12-16T10:45:00Z';
  const conversation = (topicId: number, title = 'Market') => ({
    ref: { kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId }, title, sourceFreshness: activity,
  });
  const project = (id: number, title: string, state = 'moving', stateWords = 'Moving') => ({
    conversationKey: 'telegram:' + id, title, state, stateWords,
  });
  const answer = (projects: unknown[], role = 'owner') => ({ body: { projects, viewer: { role }, complete: true } });
  const pending = { body: { items: [], total: 0, nextOffset: null } };

  it('draws first rows before one project answer, then enriches by key across Show more without replacing links', async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const { main, requests } = await boot('#/work/conversations?view=all', async url => {
      if (url.endsWith('/pending')) return pending;
      if (url === '/work/projects') {
        await gate;
        return answer([
          project(3, 'Market', 'waiting-on-you', 'Waiting on you'),
          project(2, '<b>Meadow</b>', 'quiet', 'Quiet since Dec 16'),
          { ...project(1, 'Orchard'), chatNeedsOwner: true },
        ]);
      }
      return { body: url.includes('cursor=') ? page([conversation(3)]) : page([conversation(1), conversation(2)], 'next') };
    });
    const first = main.querySelector('a.conversation-row')!;
    expect(first.querySelector('time')?.dateTime).toBe(activity);
    expect(first.textContent).not.toContain('Orchard');
    release();
    await flush();
    expect(main.querySelector('a.conversation-row')).toBe(first);
    expect(first.textContent).toMatch(/Waiting on you.*Moving.*Orchard/);
    const second = main.querySelectorAll('.conversation-row')[1];
    expect(second.textContent).toContain('Quiet since Dec 16');
    expect(second.textContent).toContain('<b>Meadow</b>');
    expect(second.querySelector('b')).toBeNull();
    expect(second.textContent).not.toContain('Waiting on you');
    [...main.querySelectorAll('button')].find(b => b.textContent === 'Show more')!.click();
    await flush();
    const third = main.querySelectorAll('.conversation-row')[2];
    expect(third.textContent?.match(/Market/g)).toHaveLength(1);
    expect(third.textContent?.match(/Waiting on you/g)).toHaveLength(1);
    expect(requests.filter(r => r.url === '/work/projects')).toMatchObject([
      { method: 'GET', headers: { 'X-Instar-Operator-Session': 'human-proof' } },
    ]);
  });

  it('uses the visible front door on Overview and never guesses from a matching title', async () => {
    const root = conversation(1);
    const group = { ...row(2), metadata: { frontDoor: conversation(2).ref } };
    const unrelated = { ...row(3), title: 'Willow' };
    const { main } = await boot('#/work/conversations', url => {
      if (url === '/work/projects') return answer([project(1, 'Forest'), project(2, 'Willow', 'paused', 'Paused by you since Dec 16')]);
      if (url.startsWith('/conversation-graph/roots')) return { body: { ...page([group, unrelated]), root } };
      return pending;
    });
    const [top, linked, plain] = main.querySelectorAll('.conversation-row');
    expect(top.textContent).toContain('Forest');
    expect(linked.textContent).toContain('Paused by you since Dec 16');
    expect(linked.querySelector('time')).toBeNull();
    expect(plain.textContent).toBe('Willow›');
  });

  it('shares the effort read with children and keeps Proposed in the same detail line', async () => {
    const { main, requests } = await boot('#/work/conversations?node=effort', url => {
      if (url === '/work/projects') return answer([project(1, 'Daisies'), project(2, 'Tulips')]);
      if (url.endsWith('/pending')) return pending;
      return { body: { partial: false, node: row(1), children: page([conversation(1)]), proposed: page([conversation(2)]) } };
    });
    const [child, proposed] = main.querySelectorAll('.conversation-row');
    expect(child.textContent).toContain('Daisies');
    expect(proposed.textContent).toContain('Tulips');
    expect(proposed.textContent).toContain('Proposed');
    expect(proposed.querySelectorAll('.row-sub')).toHaveLength(1);
    expect(requests.filter(r => r.url === '/work/projects')).toHaveLength(1);
  });

  it('shows a known request for the owner even when project state is unknown', async () => {
    const { main } = await boot('#/work/conversations?view=all', url => {
      if (url === '/work/projects') return answer([{ ...project(1, 'Orchard', 'unknown', 'Not known yet'), chatNeedsOwner: true }]);
      if (url.endsWith('/pending')) return pending;
      return { body: page([conversation(1)]) };
    });
    await flush();
    expect(main.querySelector('.conversation-row .row-sub')?.textContent).toBe('Waiting on you · Orchard');
  });

  it.each([
    answer([project(1, 'Hidden', 'unknown', 'Not known yet')]),
    answer([project(1, 'Hidden')], 'member'),
    answer([project(9, 'Market')]),
    { status: 403, body: { error: 'projects-viewer-unknown' } },
    { status: 503, body: { error: 'unavailable' } },
    { body: { projects: {}, viewer: { role: 'owner' } } },
  ])('leaves unknown, missing and unreadable data silent (%#)', async result => {
    const { main } = await boot('#/work/conversations?view=all', url => {
      if (url === '/work/projects') return result;
      if (url.endsWith('/pending')) return pending;
      return { body: page([{ ...conversation(1), sourceFreshness: 'invalid' }]) };
    });
    expect(main.querySelector('.conversation-row')?.textContent).toBe('Market›');
  });

  it('does not apply a project answer to a replacement sign-in on the same page', async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const { main, requests } = await boot('#/work/conversations?view=all', async url => {
      if (url.endsWith('/pending')) return pending;
      if (url !== '/work/projects') return { body: page([conversation(1)]) };
      await gate;
      return answer([project(1, 'First reader only')]);
    });
    expect(requests.some(r => r.url === '/work/projects')).toBe(true);
    const { rememberOperatorSession } = await import('../../dashboard/console/ui.js');
    rememberOperatorSession({ operatorSessionToken: 'replacement', operatorSessionExpiresAt: new Date(Date.now() + 900000).toISOString() });
    release();
    await flush();
    expect(main.textContent).not.toContain('First reader only');
  });

  it('discards a late project answer after navigation even if the next list has the same key', async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let count = 0;
    const { main, render } = await boot('#/work/conversations?view=all', async url => {
      if (url.endsWith('/pending')) return pending;
      if (url !== '/work/projects') return { body: page([conversation(1)]) };
      if (++count === 1) { await gate; return answer([project(1, 'Old name')]); }
      return answer([project(1, 'New name')]);
    });
    const oldRow = main.querySelector('.conversation-row')!;
    location.hash = '#/work/conversations?view=all&q=Market';
    await render();
    release();
    await flush();
    expect(main.textContent).toContain('New name');
    expect(main.textContent).not.toContain('Old name');
    expect(oldRow.textContent).not.toContain('Old name');
  });
});
