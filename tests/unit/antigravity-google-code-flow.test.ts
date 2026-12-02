import { describe, it, expect } from 'vitest';
import {
  obtainAgyCodeViaChrome, classifyGoogleAccountsPage, chooserClickScript, isValidRecordedEmail,
  AGY_CODE_PAGE_ORIGIN, GOOGLE_ACCOUNTS_ORIGIN, type GoogleCodeFlowPorts,
} from '../../src/providers/adapters/antigravity-cli/googleCodeFlow.js';
import { makeAgyRecordedIdentitySignIn } from '../../src/providers/adapters/antigravity-cli/agyServerWiring.js';

const CODE = '4/0AbCdEfGhIjKlMnOpQrStUvWxYz123';
const EMAIL = 'Person.One@example.com';

/** Scripted pages: each poll consumes one frame per origin read. */
function harness(frames: Array<{ code?: string; accounts?: string }>, js: (script: string) => string = () => 'clicked') {
  let t = 0; let i = -1;
  const calls: string[] = [];
  const timeouts: number[] = [];
  const ports: GoogleCodeFlowPorts = {
    open: async (_u, ms) => { calls.push('open'); timeouts.push(ms); },
    readPage: async (origin, ms) => {
      timeouts.push(ms);
      if (origin === AGY_CODE_PAGE_ORIGIN) { i++; calls.push('read-code'); return frames[Math.min(i, frames.length - 1)]?.code ?? ''; }
      calls.push('read-accounts'); return frames[Math.min(i, frames.length - 1)]?.accounts ?? '';
    },
    runJs: async (script, origin, ms) => { calls.push(`js@${origin}`); timeouts.push(ms); return js(script); },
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
  const input = { url: 'https://accounts.google.com/o/oauth2/auth?x', email: EMAIL, physicalAction: 'do the step' };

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

describe('makeAgyRecordedIdentitySignIn wiring', () => {
  it('routes obtainCode through the chooser flow with the account\'s own profile and the accounts origin', async () => {
    const execs: Array<{ cmd: string; args: readonly string[]; ms: number }> = [];
    let reads = 0;
    const exec = async (cmd: string, args: readonly string[], ms: number) => {
      execs.push({ cmd, args, ms });
      if (cmd.endsWith('chrome-js.sh') && args[1] === '--read-page') {
        if (args[2] === 'https://codeassist.google.com') { reads++; return { code: 0, stdout: JSON.stringify({ text: reads > 1 ? CODE : '' }) }; }
        return { code: 0, stdout: JSON.stringify({ text: 'Choose an account' }) };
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
        outcome = await i.ports.obtainCode({ url: 'https://accounts.google.com/o/oauth2/auth?x', email: EMAIL, accountId: 'acct-1' });
        return { ok: false, step: 'no-url', detail: '' };
      }) as never,
    });
    await signIn({ home: '/tmp/home', accountId: 'acct-1' } as never);
    expect(outcome).toEqual({ kind: 'code', code: CODE });
    const js = execs.filter((e) => e.cmd.endsWith('chrome-js.sh') && e.args[1] !== '--read-page');
    expect(js).toHaveLength(1);
    expect(js[0]!.args[0]).toBe('p-one');
    expect(js[0]!.args[2]).toBe('https://accounts.google.com');
    expect(js[0]!.args[1]).toContain('"person.one@example.com"');
  });
});
