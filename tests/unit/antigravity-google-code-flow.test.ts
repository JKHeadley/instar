import { describe, it, expect } from 'vitest';
import {
  obtainAgyCodeViaChrome, classifyGoogleAccountsPage, chooserClickScript, isValidRecordedEmail, checkAgySignInUrl,
  appSignInClickScript, AGY_CODE_PAGE_ORIGIN, GOOGLE_ACCOUNTS_ORIGIN, AGY_OAUTH_CLIENT_ID, AGY_OAUTH_REDIRECT_URI,
  AGY_OAUTH_ALLOWED_SCOPES, AGY_CALLBACK_READ_SCRIPT, judgeAgyCallback, type GoogleCodeFlowPorts,
} from '../../src/providers/adapters/antigravity-cli/googleCodeFlow.js';
import { makeAgyRecordedIdentitySignIn } from '../../src/providers/adapters/antigravity-cli/agyServerWiring.js';

const CODE = '4/0AbCdEfGhIjKlMnOpQrStUvWxYz123';
const EMAIL = 'Person.One@example.com';
/** The shape of agy 1.5.21's real sign-in link (state and challenge values are placeholders). */
function signInUrl(over: Record<string, string | null> = {}): string {
  const u = new URL('https://accounts.google.com/o/oauth2/auth');
  const q: Record<string, string | null> = { access_type: 'offline', client_id: AGY_OAUTH_CLIENT_ID, code_challenge: 'xyz', code_challenge_method: 'S256',
    prompt: 'consent', redirect_uri: AGY_OAUTH_REDIRECT_URI, response_type: 'code', scope: AGY_OAUTH_ALLOWED_SCOPES.join(' '), state: 'abc', ...over };
  for (const [k, v] of Object.entries(q)) if (v !== null) u.searchParams.set(k, v);
  return u.toString();
}
const URL_OK = signInUrl();

/** Scripted pages: each poll consumes one frame. `code` text becomes a well-formed callback read (state 'abc');
 *  `cb` gives the raw callback-read output directly. */
function harness(frames: Array<{ code?: string; cb?: string; accounts?: string }>, js: (script: string) => string = () => 'clicked') {
  let t = 0; let i = -1;
  const calls: string[] = [];
  const timeouts: number[] = [];
  const callback = (f: { code?: string; cb?: string } | undefined): string => {
    if (f?.cb !== undefined) return f.cb;
    const m = /4\/[A-Za-z0-9_-]{20,}/.exec(f?.code ?? '');
    return m ? JSON.stringify({ path: '/oauth-callback', navOrigin: 'https://antigravity.google', navPath: '/oauth-callback', navType: 'navigate', states: ['abc'], urlCodes: [m[0]], pageCodes: [m[0]] }) : '';
  };
  const ports: GoogleCodeFlowPorts = {
    open: async (_u, ms) => { calls.push('open'); timeouts.push(ms); },
    readPage: async (origin, ms) => {
      timeouts.push(ms);
      calls.push('read-accounts'); return frames[Math.min(i, frames.length - 1)]?.accounts ?? '';
    },
    runJs: async (script, origin, ms) => {
      timeouts.push(ms);
      if (script === AGY_CALLBACK_READ_SCRIPT) { i++; calls.push('read-code'); expect(origin).toBe(AGY_CODE_PAGE_ORIGIN); return callback(frames[Math.min(i, frames.length - 1)]); }
      calls.push(`js@${origin}`); return js(script);
    },
    sleep: async (ms) => { t += ms; },
    now: () => t,
  };
  return { ports, calls, timeouts, clock: () => t, advance: (ms: number) => { t += ms; } };
}

describe('classifyGoogleAccountsPage', () => {
  it('names the chooser, challenges, and everything else', () => {
    expect(classifyGoogleAccountsPage('Choose an account\nto continue to Antigravity')).toBe('chooser');
    expect(classifyGoogleAccountsPage('Verify it\'s you')).toBe('challenge');
    expect(classifyGoogleAccountsPage('2-Step Verification\nCheck your phone')).toBe('challenge');
    expect(classifyGoogleAccountsPage('Choose an account\nTry another way')).toBe('challenge');
    expect(classifyGoogleAccountsPage('Antigravity wants to access your Google Account')).toBe('other');
    expect(classifyGoogleAccountsPage('')).toBe('other');
  });
  it('names the app sign-in page, below challenge and chooser', () => {
    expect(classifyGoogleAccountsPage('Sign in to Antigravity\nperson.one@example.com\nCancel\nSign in')).toBe('app-sign-in');
    expect(classifyGoogleAccountsPage('Sign in to Antigravity\nVerify it\'s you')).toBe('challenge');
    expect(classifyGoogleAccountsPage('Choose an account\nto continue to Antigravity\nSign in to x')).toBe('chooser');
    expect(classifyGoogleAccountsPage('Sign in\nto continue to Antigravity')).toBe('other');
  });
});

describe('checkAgySignInUrl', () => {
  it('accepts agy\'s own link, with its scopes in any order', () => {
    expect(checkAgySignInUrl(URL_OK)).toBeNull();
    expect(checkAgySignInUrl(signInUrl({ scope: [...AGY_OAUTH_ALLOWED_SCOPES].reverse().join(' ') }))).toBeNull();
  });
  it.each([
    ['not a URL', 'nope'],
    ['another host', URL_OK.replace('accounts.google.com', 'accounts.google.com.evil.net')],
    ['another path', URL_OK.replace('/o/oauth2/auth', '/signin/x')],
    ['another client', signInUrl({ client_id: '1-other.apps.googleusercontent.com' })],
    ['no client', signInUrl({ client_id: null })],
    ['another redirect', signInUrl({ redirect_uri: 'https://evil.example/cb' })],
    ['a token response', signInUrl({ response_type: 'token' })],
    ['an extra Drive scope', signInUrl({ scope: `${AGY_OAUTH_ALLOWED_SCOPES.join(' ')} https://www.googleapis.com/auth/drive` })],
    ['no scope', signInUrl({ scope: null })],
    ['a repeated scope', signInUrl({ scope: `${AGY_OAUTH_ALLOWED_SCOPES.join(' ')} openid` })],
    ['a removed scope', signInUrl({ scope: AGY_OAUTH_ALLOWED_SCOPES.slice(1).join(' ') })],
    ['a lone openid scope', signInUrl({ scope: 'openid' })],
    ['a plain code challenge', signInUrl({ code_challenge_method: 'plain' })],
    ['no state', signInUrl({ state: null })],
    ['no consent prompt', signInUrl({ prompt: 'none' })],
    ['an extra parameter', signInUrl({ login_hint: 'x@example.com' })],
    ['a repeated client_id', `${URL_OK}&client_id=${encodeURIComponent(AGY_OAUTH_CLIENT_ID)}`],
    ['a repeated redirect', `${URL_OK}&redirect_uri=${encodeURIComponent('https://evil.example/cb')}`],
  ])('refuses %s', (_n, url) => {
    expect(checkAgySignInUrl(url)).toEqual(expect.any(String));
  });
});

describe('chooserClickScript', () => {
  type N = {
    tagName?: string; attrs?: Record<string, string>; hidden?: boolean; disabled?: boolean; innerText?: string;
    rects?: number; style?: { display?: string; visibility?: string; opacity?: string }; parent?: N;
  };
  const el = (n: N, clicks: string[]) => {
    const node: Record<string, unknown> = {
      tagName: n.tagName ?? 'DIV', hidden: !!n.hidden, disabled: !!n.disabled, innerText: n.innerText ?? '',
      getAttribute: (k: string) => n.attrs?.[k] ?? null, hasAttribute: (k: string) => !!n.attrs && k in n.attrs,
      getClientRects: () => ({ length: n.rects ?? 1 }), click: () => clicks.push(n.attrs?.['data-identifier'] ?? n.attrs?.role ?? 'x'),
      __style: { display: 'block', visibility: 'visible', opacity: '1', ...(n.style ?? {}) },
    };
    return node;
  };
  /** Builds body > list > tiles (each tile is a role=link control by default) plus one heading. */
  function run(opts: {
    tiles: Array<N & { id: string; wrapAsChild?: boolean }>; heading?: N | null; body?: string; list?: N;
  }) {
    const clicks: string[] = [];
    const body = el({ tagName: 'BODY', innerText: opts.body ?? 'Choose an account\nto continue to Antigravity' }, clicks);
    const list = el({ tagName: 'UL', ...(opts.list ?? {}) }, clicks); list.parentElement = body;
    const tiles = opts.tiles.map((t) => {
      const attrs = { 'data-identifier': t.id, ...(t.wrapAsChild ? {} : { role: 'link' }), ...(t.attrs ?? {}) };
      const node = el({ ...t, attrs, innerText: t.innerText ?? `Person One\n${t.id}` }, clicks);
      node.parentElement = list;
      return node;
    });
    const h = opts.heading === null ? [] : [el({ tagName: 'H1', innerText: 'Choose an account', ...(opts.heading ?? {}) }, clicks)];
    for (const x of h) x.parentElement = body;
    const document = { body, querySelectorAll: (sel: string) => (sel === '[data-identifier]' ? tiles : sel.startsWith('h1') ? h : []) };
    const getComputedStyle = (n: { __style: unknown }) => n.__style;
    const result = new Function('document', 'getComputedStyle', `return ${chooserClickScript(EMAIL)};`)(document, getComputedStyle) as string;
    return { result, clicks };
  }
  const ME = 'person.one@example.com';

  it('clicks the single shown, enabled tile whose identifier and one full shown line equal the email', () => {
    expect(run({ tiles: [{ id: 'other@example.com' }, { id: ME, innerText: `Person One\n${ME.toUpperCase()}` }] })).toEqual({ result: 'clicked', clicks: [ME] });
  });
  it('never clicks a near-miss identifier', () => {
    expect(run({ tiles: [{ id: `${ME}.evil` }, { id: `x${ME}` }] })).toEqual({ result: 'absent', clicks: [] });
  });
  it('never accepts a shown address that merely contains the email (superstring)', () => {
    expect(run({ tiles: [{ id: ME, innerText: `Person One\nx${ME}` }] })).toEqual({ result: 'absent', clicks: [] });
    expect(run({ tiles: [{ id: ME, innerText: `Person One ${ME} (work)` }] })).toEqual({ result: 'absent', clicks: [] });
  });
  it('needs the email in rendered text: a hidden descendant label (absent from innerText) does not count', () => {
    expect(run({ tiles: [{ id: ME, innerText: 'Person One' }] })).toEqual({ result: 'absent', clicks: [] });
  });
  it('refuses when two shown tiles qualify', () => {
    expect(run({ tiles: [{ id: ME }, { id: ME.toUpperCase(), innerText: `P\n${ME}` }] })).toEqual({ result: 'ambiguous', clicks: [] });
  });
  it.each([
    ['hidden', { hidden: true }], ['aria-hidden', { attrs: { 'aria-hidden': 'true' } }], ['inert', { attrs: { inert: '' } }],
    ['aria-disabled', { attrs: { 'aria-disabled': 'true' } }], ['disabled', { disabled: true }], ['unrendered', { rects: 0 }],
    ['display none', { style: { display: 'none' } }], ['visibility hidden', { style: { visibility: 'hidden' } }], ['opacity 0', { style: { opacity: '0' } }],
  ] as Array<[string, N]>)('never clicks a %s tile', (_n, extra) => {
    expect(run({ tiles: [{ id: ME, ...extra, attrs: { role: 'link', ...(extra.attrs ?? {}) } }] })).toEqual({ result: 'absent', clicks: [] });
  });
  it.each([
    ['hidden', { hidden: true }], ['inert', { attrs: { inert: '' } }], ['aria-hidden', { attrs: { 'aria-hidden': 'true' } }], ['opacity 0', { style: { opacity: '0' } }],
  ] as Array<[string, N]>)('never clicks inside a %s ancestor', (_n, list) => {
    expect(run({ tiles: [{ id: ME }], list })).toEqual({ result: 'absent', clicks: [] });
  });
  it('needs an actual account control (role link/button, a or button)', () => {
    expect(run({ tiles: [{ id: ME, wrapAsChild: true }] })).toEqual({ result: 'absent', clicks: [] });
  });
  it('a hidden duplicate does not make a shown match ambiguous', () => {
    expect(run({ tiles: [{ id: ME }, { id: ME, hidden: true }] })).toEqual({ result: 'clicked', clicks: [ME] });
  });
  it.each([
    ['no heading', { heading: null }],
    ['a hidden heading', { heading: { hidden: true } }],
    ['a different heading', { heading: { innerText: 'Verify it\'s you' } }],
    ['a challenge in the page', { body: 'Choose an account\n2-Step Verification' }],
  ] as Array<[string, { heading?: N | null; body?: string }]>)('re-checks the page in the click task: no click with %s', (_n, o) => {
    expect(run({ tiles: [{ id: ME }], ...o })).toEqual({ result: 'not-chooser', clicks: [] });
  });
  it('embeds the email as a JSON string literal, so quotes cannot break out', () => {
    expect(chooserClickScript('a"b@example.com')).toContain(JSON.stringify('a"b@example.com'));
  });
});

describe('isValidRecordedEmail', () => {
  it('accepts a plain address and refuses empty or malformed ones', () => {
    expect(isValidRecordedEmail('person.one@example.com')).toBe(true);
    for (const bad of ['', '   ', 'no-at-sign', 'a@b', 'a b@example.com', '"@example.com', null, undefined, 42]) expect(isValidRecordedEmail(bad)).toBe(false);
  });
});

describe('obtainAgyCodeViaChrome', () => {
  const input = { url: URL_OK, email: EMAIL, physicalAction: 'do the step' };

  it('refuses a link that is not Antigravity\'s own before opening any browser', async () => {
    const h = harness([{ code: CODE }]);
    const r = await obtainAgyCodeViaChrome(h.ports, { ...input, url: signInUrl({ client_id: '1-x.apps.googleusercontent.com' }) });
    expect(r.kind).toBe('physical-step');
    expect(h.calls).toEqual([]);
  });

  it('chooser, then app sign-in, then the code: one click on each page', async () => {
    const scripts: string[] = [];
    const h = harness([{ accounts: 'Choose an account' }, { accounts: 'Sign in to Antigravity' }, { code: `code ${CODE}` }], (s) => { scripts.push(s); return 'clicked'; });
    expect(await obtainAgyCodeViaChrome(h.ports, input)).toEqual({ kind: 'code', code: CODE });
    expect(scripts).toHaveLength(2);
    expect(scripts[0]).toBe(chooserClickScript(EMAIL));
    expect(scripts[1]).toBe(appSignInClickScript(EMAIL));
    expect(scripts[1]).toContain(JSON.stringify(AGY_OAUTH_CLIENT_ID));
  });

  it('stops if the app sign-in page comes back after its click (never a second click)', async () => {
    let n = 0;
    const h = harness([{ accounts: 'Sign in to Antigravity' }, { accounts: 'Sign in to Antigravity' }], () => { n++; return 'clicked'; });
    expect((await obtainAgyCodeViaChrome(h.ports, input)).kind).toBe('physical-step');
    expect(n).toBe(1);
  });

  it.each(['not-app-sign-in', 'wrong-client', 'wrong-account', 'absent', 'ambiguous', '', '{"kind":"account-action-review"}'])('stops when the app sign-in script returns %j', async (out) => {
    const h = harness([{ accounts: 'Sign in to Antigravity' }, { code: CODE }], () => out);
    expect((await obtainAgyCodeViaChrome(h.ports, input)).kind).toBe('physical-step');
  });

  it('an app sign-in click call that throws stops and is never retried', async () => {
    let n = 0;
    const h = harness([{ accounts: 'Sign in to Antigravity' }, { accounts: 'Sign in to Antigravity' }], () => { n++; throw new Error('lost'); });
    expect((await obtainAgyCodeViaChrome(h.ports, input)).kind).toBe('physical-step');
    expect(n).toBe(1);
  });

  it('reads the code from Antigravity\'s own callback site', () => {
    expect(AGY_CODE_PAGE_ORIGIN).toBe('https://antigravity.google');
    expect(new URL(AGY_OAUTH_REDIRECT_URI).origin).toBe(AGY_CODE_PAGE_ORIGIN);
  });

  it('returns the code when it is already shown, with no chooser click', async () => {
    const h = harness([{ code: `code ${CODE}` }]);
    expect(await obtainAgyCodeViaChrome(h.ports, input)).toEqual({ kind: 'code', code: CODE });
    expect(h.calls).not.toContain(`js@${GOOGLE_ACCOUNTS_ORIGIN}`);
  });

  it('answers the chooser once for the recorded account, then reads the code', async () => {
    let script = '';
    const h = harness([{ accounts: 'Choose an account' }, { code: CODE }], (s) => { script = s; return 'clicked'; });
    expect(await obtainAgyCodeViaChrome(h.ports, input)).toEqual({ kind: 'code', code: CODE });
    expect(h.calls.filter((c) => c.startsWith('js@'))).toEqual([`js@${GOOGLE_ACCOUNTS_ORIGIN}`]);
    expect(script).toContain('"person.one@example.com"');
  });

  it('stops at a physical step if the chooser comes back after the click (never a second click)', async () => {
    const h = harness([{ accounts: 'Choose an account' }, { accounts: 'Choose an account' }]);
    const r = await obtainAgyCodeViaChrome(h.ports, input);
    expect(r).toEqual({ kind: 'physical-step', action: 'do the step', url: input.url });
    expect(h.calls.filter((c) => c.startsWith('js@'))).toHaveLength(1);
  });

  it.each(['absent', 'ambiguous', 'not-chooser', '', 'clicked-maybe', '{"kind":"account-action-review"}'])('stops when the click script returns %j', async (out) => {
    const h = harness([{ accounts: 'Choose an account' }, { code: CODE }], () => out);
    expect((await obtainAgyCodeViaChrome(h.ports, input)).kind).toBe('physical-step');
    expect(h.calls.filter((c) => c === 'read-code')).toHaveLength(1);
  });

  it.each(['', '  ', 'not-an-email'])('never clicks without a valid recorded email (%j)', async (email) => {
    const h = harness([{ accounts: 'Choose an account' }, { code: CODE }]);
    expect((await obtainAgyCodeViaChrome(h.ports, { ...input, email })).kind).toBe('physical-step');
    expect(h.calls.some((c) => c.startsWith('js@'))).toBe(false);
  });

  it('marks the click before dispatch: a click call that throws stops and is never retried', async () => {
    let n = 0;
    const h = harness([{ accounts: 'Choose an account' }, { accounts: 'Choose an account' }], () => { n++; throw new Error('apple event lost'); });
    expect((await obtainAgyCodeViaChrome(h.ports, input)).kind).toBe('physical-step');
    expect(n).toBe(1);
  });

  it('stops immediately on a verification challenge and never clicks', async () => {
    const h = harness([{ accounts: 'Choose an account\n2-Step Verification' }, { code: CODE }]);
    expect((await obtainAgyCodeViaChrome(h.ports, input)).kind).toBe('physical-step');
    expect(h.calls.some((c) => c.startsWith('js@'))).toBe(false);
  });

  it('keeps polling through other pages and stops at the budget', async () => {
    const h = harness([{ accounts: 'Antigravity wants to access your Google Account' }]);
    const r = await obtainAgyCodeViaChrome(h.ports, { ...input, budgetMs: 10_000 });
    expect(r.kind).toBe('physical-step');
    expect(h.clock()).toBeLessThanOrEqual(10_000);
  });

  it('caps every wait and read to the time left', async () => {
    const h = harness([{}]);
    const slow: GoogleCodeFlowPorts = { ...h.ports, readPage: async (o, ms) => { h.advance(ms); return h.ports.readPage(o, ms); } };
    await obtainAgyCodeViaChrome(slow, { ...input, budgetMs: 30_000 });
    expect(h.clock()).toBeLessThanOrEqual(30_000);
    expect(Math.max(...h.timeouts)).toBeLessThanOrEqual(20_000);
  });
});

describe('judgeAgyCallback', () => {
  // The real page moves every query parameter out of its address on load; the read takes state and code from the
  // document's own navigation entry, which keeps the address it was loaded from.
  const cb = (o: Record<string, unknown>) => JSON.stringify({ path: '/oauth-callback', navOrigin: 'https://antigravity.google', navPath: '/oauth-callback', navType: 'navigate', states: ['S1'], urlCodes: [CODE], pageCodes: [CODE], ...o });
  it('returns the single code of this transaction, bound to the state of the same navigation', () => {
    expect(judgeAgyCallback(cb({}), 'S1')).toEqual({ code: CODE });
    expect(judgeAgyCallback(cb({ pageCodes: [] }), 'S1')).toEqual({ code: CODE }); // the page text need not show it
  });
  it('waits until the live page is the callback path', () => {
    expect(judgeAgyCallback('', 'S1')).toBe('wait');
    expect(judgeAgyCallback(cb({ path: '/' }), 'S1')).toBe('wait');
    expect(judgeAgyCallback(cb({ path: '/oauth-callback/' }), 'S1')).toBe('wait');
  });
  it.each([
    ['another transaction', cb({ states: ['S2'] })],
    ['a code with no state', cb({ states: [] })],
    ['no state and no code in the navigation (nothing binds a shown code)', cb({ states: [], urlCodes: [] })],
    ['a state with no code in the navigation (an error redirect; a shown code is not bound)', cb({ urlCodes: [] })],
    ['two states', cb({ states: ['S1', 'S1'] })],
    ['two codes in the address', cb({ urlCodes: [CODE, `${CODE}X`] })],
    ['a page code that differs from the address code', cb({ pageCodes: [`${CODE}X`] })],
    ['a malformed code', cb({ urlCodes: ['4/short'] })],
    ['a reload (replays an older callback)', cb({ navType: 'reload' })],
    ['a back/forward revisit', cb({ navType: 'back_forward' })],
    ['no navigation entry', cb({ navType: null, navOrigin: null, navPath: null })],
    ['a document entered at another path, then moved to the callback path', cb({ navPath: '/' })],
    ['a document from another origin', cb({ navOrigin: 'https://evil.example' })],
    ['unreadable output', 'not json'],
  ])('stops on %s', (_n, raw) => {
    expect(judgeAgyCallback(raw, 'S1')).toEqual({ stop: expect.any(String) });
  });
});

describe('callback binding in the flow', () => {
  const input = { url: URL_OK, email: EMAIL, physicalAction: 'do the step' };
  it('stops (no code returned) when the callback belongs to another sign-in', async () => {
    const h = harness([{ cb: JSON.stringify({ path: '/oauth-callback', navOrigin: 'https://antigravity.google', navPath: '/oauth-callback', navType: 'navigate', states: ['other'], urlCodes: [CODE], pageCodes: [CODE] }) }]);
    expect((await obtainAgyCodeViaChrome(h.ports, input)).kind).toBe('physical-step');
  });
  it('the page-text match keeps a code that ends in a hyphen whole', () => {
    expect(AGY_CALLBACK_READ_SCRIPT).toContain('(?<![A-Za-z0-9_-])(4\\/[A-Za-z0-9_-]{20,})(?![A-Za-z0-9_-])');
    const live = /(?<![A-Za-z0-9_-])(4\/[A-Za-z0-9_-]{20,})(?![A-Za-z0-9_-])/g;
    expect(Array.from(`code: ${CODE}- end`.matchAll(live), (m) => m[1])).toEqual([`${CODE}-`]);
  });
  it('the callback read script embeds no state, code or verifier', () => {
    expect(AGY_CALLBACK_READ_SCRIPT).not.toMatch(/abc|4\/0A|code_verifier/);
  });
});

describe('makeAgyRecordedIdentitySignIn wiring', () => {
  it('routes obtainCode through the chooser flow with the account\'s own profile and the accounts origin', async () => {
    const execs: Array<{ cmd: string; args: readonly string[]; ms: number }> = [];
    let reads = 0;
    const exec = async (cmd: string, args: readonly string[], ms: number) => {
      execs.push({ cmd, args, ms });
      if (cmd.endsWith('chrome-js.sh') && args[1] === '--read-page') return { code: 0, stdout: JSON.stringify({ text: 'Choose an account' }) };
      if (cmd.endsWith('chrome-js.sh') && args[1] === AGY_CALLBACK_READ_SCRIPT) {
        reads++; return reads > 1 ? { code: 0, stdout: JSON.stringify({ path: '/oauth-callback', navOrigin: 'https://antigravity.google', navPath: '/oauth-callback', navType: 'navigate', states: ['abc'], urlCodes: [CODE], pageCodes: [CODE] }) } : { code: 3, stdout: 'ERR wrong-origin' };
      }
      if (cmd.endsWith('chrome-js.sh')) return { code: 0, stdout: 'clicked\n' };
      return { code: 0, stdout: '' };
    };
    let outcome: unknown = null;
    let t = 0;
    const signIn = makeAgyRecordedIdentitySignIn({
      launchPath: () => '/bin/agy',
      profileFor: () => ({ profileId: 'p-one', userDataDir: '/tmp/p-one' }),
      browserScriptsDir: '/x/scripts/browser',
      listAccounts: () => [{ id: 'acct-1', email: EMAIL } as never],
      raiseOwnerItem: () => undefined,
      repair: () => undefined,
      exec,
      sleep: async (ms) => { t += ms; },
      now: () => t,
      run: (async (i: { ports: { obtainCode: (x: { url: string; email: string; accountId: string }) => Promise<unknown> } }) => {
        outcome = await i.ports.obtainCode({ url: URL_OK, email: EMAIL, accountId: 'acct-1' });
        return { ok: false, step: 'no-url', detail: '' };
      }) as never,
    });
    await signIn({ home: '/tmp/home', accountId: 'acct-1' } as never);
    expect(outcome).toEqual({ kind: 'code', code: CODE });
    const js = execs.filter((e) => e.cmd.endsWith('chrome-js.sh') && e.args[1] !== '--read-page' && e.args[1] !== AGY_CALLBACK_READ_SCRIPT);
    expect(js).toHaveLength(1);
    expect(js[0]!.args[0]).toBe('p-one');
    expect(js[0]!.args[2]).toBe('https://accounts.google.com');
    expect(js[0]!.args[1]).toContain('"person.one@example.com"');
  });
});
