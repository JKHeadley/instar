/**
 * Needs-you adapter (c), piece 4 (docs/specs/needs-you-owner-source-adapters.md §7, §3, §4, appendix): a sign-in only the
 * owner's phone can approve. Admitted only for one `waiting-operator-only` episode with class `phone-confirmation`;
 * automatic repair hidden; every other class, every unknown fact and two concurrent prompts kept as today.
 * Real console models (accounts page, NEED_SOURCES), real composer, real admission.
 */
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { accountsSignInCandidate as productionCandidate, SUBSCRIPTION_SIGNIN_PHONE_ADMISSION_HELD, createOwnerNeedsSourceProvider, ownerNeedsSourceDisposition, OWNER_NEEDS_LEGACY, type ReloginRecordReader } from '../../src/server/ownerNeedsSources.js';
import { admitOwnerNeedsCard, OWNER_NEEDS_INSTRUCTION_TEMPLATES, type OwnerNeedsCandidate } from '../../src/core/OwnerNeedsCardAdmission.js';
import { createNeedsComposer, type NeedsSelfRead, type NeedItem } from '../../src/server/needsRoutes.js';
// @ts-expect-error — plain browser module
import { signInMatchLine } from '../../dashboard/console/needs-actions.js';

/** The admission path, with the held switch opened for the test (production keeps it held, tested below). */
const accountsSignInCandidate = (r: Parameters<typeof productionCandidate>[0], c: Parameters<typeof productionCandidate>[1], store?: Parameters<typeof productionCandidate>[2]) =>
  productionCandidate(r, c, store, { admitPhonePrompt: true });
/** The machine repairs sign-ins by itself, as its own setting says. */
const POOL_OK = { failed: [], blockersUnknown: [], episodesUnknown: [], configs: [{ machineId: 'm1', mode: 'unattended' }] };

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const NOW = Date.parse('2026-11-30T15:00:00Z');
const iso = (mins: number) => new Date(NOW + mins * 60000).toISOString();
const RELOGIN = '/subscription-relogin?scope=pool';
const POOL = '/subscription-pool?scope=pool';

type Ep = { id: string; accountId: string; machineId: string; state: string; failureClass?: string | null; remote?: boolean };
const ep = (over: Partial<Ep> = {}): Ep => ({ id: 'ep-luna-m1', accountId: 'luna', machineId: 'm1', state: 'waiting-operator-only', failureClass: 'phone-confirmation', remote: false, ...over });
const acct = (id: string, email: string, machineId = 'm1', machineNickname = 'Mac Studio') =>
  ({ id, nickname: id[0].toUpperCase() + id.slice(1), email, framework: 'claude-code', status: 'needs-reauth', loginCheck: 'ok', machineId, machineNickname });

function reads(episodes: Ep[], accounts = [acct('luna', 'luna@x.io')]): Record<string, NeedsSelfRead> {
  return {
    '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [] } },
    '/commitments?scope=mesh': { status: 200, body: { scope: 'mesh', commitments: [] } },
    '/pool': { status: 200, body: { machines: [], selfMachineId: 'm1' } },
    [POOL]: { status: 200, body: { enabled: true, accounts } },
    [RELOGIN]: { status: 200, body: { enabled: true, scope: 'pool', episodes: episodes.map((e) => ({ ...e, updatedAt: iso(-1), mode: 'approval' })), blockers: [], pool: POOL_OK } },
  };
}

/** A reader that counts how often each path was read (every serve must re-read the relogin record, §4). */
function reader(over: () => Record<string, NeedsSelfRead>) {
  const count: Record<string, number> = {};
  const read = async (p: string): Promise<NeedsSelfRead> => { count[p] = (count[p] ?? 0) + 1; return over()[p] ?? { status: 503, body: { error: 'off' } }; };
  return { read, count };
}

const liveStore = (byId: Record<string, Partial<Ep> | null>): ReloginRecordReader => ({
  get: (id) => {
    const e = byId[id];
    return e === undefined || e === null ? null : { id, accountId: 'luna', machineId: 'm1', state: 'waiting-operator-only', failureClass: 'phone-confirmation', ...e } as never;
  },
});

/** This machine's live store agreeing with the pooled read (the episode still waits for the phone). */
const AGREES: ReloginRecordReader = { get: (id) => ({ id, accountId: id === 'ep-sol-m1' ? 'sol' : 'luna', machineId: 'm1', state: 'waiting-operator-only', failureClass: 'phone-confirmation' }) as never };

function compose(over: () => Record<string, NeedsSelfRead>, contract: 'v1' | 'v2' | null, store: ReloginRecordReader | null = AGREES, production = false) {
  const r = reader(over);
  const inner = createOwnerNeedsSourceProvider(null, undefined, () => store ?? null);
  // The admission path opened for the test; `production` keeps the shipped (held) provider.
  const provider: typeof inner = production ? inner : (item, req, context) => (item.source === 'accounts'
    ? accountsSignInCandidate(context?.row, context, () => store ?? null) : inner(item, req, context));
  const c = createNeedsComposer({ read: r.read, consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm1', now: () => NOW,
    ...(contract ? { ownerCardCandidate: provider } : {}) });
  return { serve: () => c.owner(undefined, contract ?? 'v1'), count: r.count };
}
const accountRows = (items: NeedItem[]) => items.filter((i) => i.source === 'accounts');

/** The raw accounts need row the console builds, and this read's results, for direct provider calls. */
const row = (over: Record<string, unknown> = {}) => ({ key: 'need:account:luna::m1', main: 'Sign in', relogin: { episodeId: 'ep-luna-m1', accountId: 'luna', machineId: 'm1', action: 'start', independent: false, account: 'luna@x.io', machine: 'Mac Studio', ...over } });
const ctxWith = (r: Record<string, unknown>, episodes: Ep[] | null, pool: Record<string, unknown> = POOL_OK) => ({
  row: r, rows: [{ row: r, source: 'accounts' }],
  results: episodes === null ? {} : { accounts: { relogin: { ok: true, data: { episodes, pool } }, pool: { ok: true, data: {} } } },
});

describe('adapter (c): disposition and the closed template', () => {
  it('accounts is an adapter source; the template map holds the reviewed sign-in steps', () => {
    expect(ownerNeedsSourceDisposition('accounts')).toBe('adapter');
    expect(OWNER_NEEDS_INSTRUCTION_TEMPLATES['subscription-signin-phone']).toEqual([
      'Open the sign-in prompt on your phone.', 'Approve it.', 'Wait here; this item clears by itself.',
    ]);
  });
});

describe('adapter (c): the candidate', () => {
  it('admits one phone-confirmation wait as instructions with the template key outside the action and typed detail', () => {
    const c = accountsSignInCandidate(row(), ctxWith(row(), [ep()]) as never, () => AGREES) as OwnerNeedsCandidate;
    expect(c).toMatchObject({ responsibility: 'owner-required', ownerAction: 'physical', presentation: 'subscription-signin-phone', handoffs: [],
      actions: [{ kind: 'instructions', template: 'subscription-signin-phone' }], detail: { account: 'luna@x.io', machine: 'Mac Studio' } });
    const admitted = admitOwnerNeedsCard(c);
    expect(admitted).toEqual({ disposition: 'show', ownerAction: 'physical', template: 'subscription-signin-phone',
      action: { kind: 'instructions', steps: [...OWNER_NEEDS_INSTRUCTION_TEMPLATES['subscription-signin-phone']] } });
  });

  it('an episode in automatic repair is hidden as agent work', () => {
    for (const state of ['approved', 'cli-starting', 'artifact-ready', 'browser-driving', 'cli-finishing', 'identity-verifying', 'auth-verifying']) {
      expect(accountsSignInCandidate(row(), ctxWith(row(), [ep({ state, failureClass: null })]) as never)).toBeUndefined();
    }
  });

  it('any other failure class, or any other owner state, stays as today', () => {
    for (const failureClass of ['captcha', 'passkey-refused', 'wrong-identity', 'automation-permission', null]) {
      expect(accountsSignInCandidate(row(), ctxWith(row(), [ep({ failureClass })]) as never)).toBe(OWNER_NEEDS_LEGACY);
    }
    for (const state of ['suggested', 'failed']) expect(accountsSignInCandidate(row(), ctxWith(row(), [ep({ state })]) as never)).toBe(OWNER_NEEDS_LEGACY);
    // The page offered another action for this row (approve or retry a repair): not this ask.
    expect(accountsSignInCandidate(row({ action: 'approve' }), ctxWith(row({ action: 'approve' }), [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
  });

  it('two concurrent phone-confirmation episodes keep both rows as today', () => {
    const two = [ep(), ep({ id: 'ep-sol-m1', accountId: 'sol' })];
    expect(accountsSignInCandidate(row(), ctxWith(row(), two) as never)).toBe(OWNER_NEEDS_LEGACY);
    const solRow = row({ episodeId: 'ep-sol-m1', accountId: 'sol', account: 'sol@x.io' });
    expect(accountsSignInCandidate(solRow, ctxWith(solRow, two) as never)).toBe(OWNER_NEEDS_LEGACY);
    // A second one on another machine counts too: the owner could not tell the prompts apart.
    expect(accountsSignInCandidate(row(), ctxWith(row(), [ep(), ep({ id: 'ep-luna-m2', machineId: 'm2', remote: true })]) as never)).toBe(OWNER_NEEDS_LEGACY);
  });

  it('a row maps to its episode by the stable id, never by position; every unknown keeps it as today', () => {
    // The row names another episode id than the one in the read.
    expect(accountsSignInCandidate(row({ episodeId: 'ep-gone' }), ctxWith(row({ episodeId: 'ep-gone' }), [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
    // The id matches but the record is for another account or machine.
    expect(accountsSignInCandidate(row(), ctxWith(row(), [ep({ accountId: 'sol' })]) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(accountsSignInCandidate(row(), ctxWith(row(), [ep({ machineId: 'm2' })]) as never)).toBe(OWNER_NEEDS_LEGACY);
    // A row without an episode (a benched device or a lost login) or without names.
    expect(accountsSignInCandidate(row({ episodeId: null }), ctxWith(row({ episodeId: null }), [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(accountsSignInCandidate({ key: 'need:account:luna::m1' }, ctxWith({}, [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(accountsSignInCandidate(row({ machine: '' }), ctxWith(row({ machine: '' }), [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(accountsSignInCandidate(row({ account: 'x'.repeat(201) }), ctxWith(row({ account: 'x'.repeat(201) }), [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
    // The relogin read is not this call's (a grace copy) or failed.
    expect(accountsSignInCandidate(row(), ctxWith(row(), null) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(accountsSignInCandidate(row(), { row: row(), rows: [], results: { accounts: { relogin: { ok: false, reason: 'x' } } } } as never)).toBe(OWNER_NEEDS_LEGACY);
    // A row whose independent sign-in reason is unknown.
    expect(accountsSignInCandidate(row({ independent: null }), ctxWith(row({ independent: null }), [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
    // A duplicated id in the read is not one episode.
    expect(accountsSignInCandidate(row(), ctxWith(row(), [ep(), ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
  });

  it('the verifier re-reads this machine\'s live record: resolved or repairing retires the row, any other change keeps it as today', () => {
    const build = (store: ReloginRecordReader | null) => {
      const c = accountsSignInCandidate(row(), ctxWith(row(), [ep()]) as never, () => store) as OwnerNeedsCandidate;
      return admitOwnerNeedsCard(c);
    };
    // No live store for a local episode: could not check, kept as today (Codex round 4).
    expect(build(null)).toEqual({ disposition: 'hold', reason: 'source-unavailable' });
    expect(build(liveStore({ 'ep-luna-m1': {} })).disposition).toBe('show');
    for (const state of ['succeeded', 'cancelled', 'refused', 'approved', 'browser-driving']) {
      expect(build(liveStore({ 'ep-luna-m1': { state } }))).toEqual({ disposition: 'hold', reason: 'request-unavailable' });
    }
    expect(build(liveStore({ 'ep-luna-m1': null }))).toEqual({ disposition: 'hold', reason: 'request-unavailable' });
    expect(build(liveStore({ 'ep-luna-m1': { state: 'failed' } }))).toEqual({ disposition: 'hold', reason: 'source-unavailable' });
    expect(build(liveStore({ 'ep-luna-m1': { failureClass: 'captcha' } }))).toEqual({ disposition: 'hold', reason: 'source-unavailable' });
    // A store that throws: could not check, kept as today.
    expect(admitOwnerNeedsCard(accountsSignInCandidate(row(), ctxWith(row(), [ep()]) as never, () => { throw new Error('down'); }) as OwnerNeedsCandidate))
      .toEqual({ disposition: 'hold', reason: 'source-unavailable' });
  });

  it('an episode on another machine is checked against this read\'s pooled record only (proxied on read)', () => {
    const c = accountsSignInCandidate(row({ machineId: 'm2', machine: 'Mac Mini' }), ctxWith(row(), [ep({ machineId: 'm2', remote: true })]) as never,
      () => liveStore({ 'ep-luna-m1': { state: 'succeeded' } })) as OwnerNeedsCandidate;
    expect(admitOwnerNeedsCard(c).disposition).toBe('show');
  });
});

describe('adapter (c): an independent sign-in reason, and an incomplete pool view (Codex round 1)', () => {
  it('a row that needs the owner for another reason is never hidden or admitted, whatever its episode does', () => {
    const r = row({ independent: true });
    expect(accountsSignInCandidate(r, ctxWith(r, [ep({ state: 'browser-driving', failureClass: null })]) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(accountsSignInCandidate(r, ctxWith(r, [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
  });

  it('only one phone prompt is proven only from a complete pool view', () => {
    // A machine that did not answer may hold a second prompt.
    expect(accountsSignInCandidate(row(), ctxWith(row(), [ep()], { ...POOL_OK, failed: [{ machineId: 'm2', error: 'timeout' }] }) as never)).toBe(OWNER_NEEDS_LEGACY);
    // A machine that answered without an episode list (Codex round 2), or a holder too old to say.
    expect(accountsSignInCandidate(row(), ctxWith(row(), [ep()], { ...POOL_OK, episodesUnknown: ['m2'] }) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(accountsSignInCandidate(row(), ctxWith(row(), [ep()], { failed: [] }) as never)).toBe(OWNER_NEEDS_LEGACY);
    // No pool block at all: unknown.
    expect(accountsSignInCandidate(row(), { row: row(), rows: [], results: { accounts: { relogin: { ok: true, data: { episodes: [ep()] } } } } } as never)).toBe(OWNER_NEEDS_LEGACY);
    // A machine whose list may be cut at the store's default size (100) may hold an older pending prompt.
    const many = [ep(), ...Array.from({ length: 99 }, (_, i) => ep({ id: `old-${i}`, state: 'succeeded', failureClass: null }))];
    expect(accountsSignInCandidate(row(), ctxWith(row(), many) as never)).toBe(OWNER_NEEDS_LEGACY);
    expect(admitOwnerNeedsCard(accountsSignInCandidate(row(), ctxWith(row(), many.slice(0, 99)) as never, () => AGREES) as OwnerNeedsCandidate).disposition).toBe('show');
  });
});

// Main #3887: where a machine repairs sign-ins by itself, a repair episode describes operations, not a request to this
// owner. The console marks such a row `ownerAction: false`, and the composer floor hides it on both schemas, before any
// provider runs. On any other machine nobody else completes the sign-in, so the row reaches adapter (c) and stays.
const SCENARIOS: Array<[string, () => Record<string, NeedsSelfRead>, number]> = [
  ['one phone wait', () => reads([ep()]), 1],
  ['two concurrent phone waits', () => reads([ep(), ep({ id: 'ep-sol-m1', accountId: 'sol' })], [acct('luna', 'luna@x.io'), acct('sol', 'sol@x.io')]), 2],
  ['a different failure class', () => reads([ep({ failureClass: 'captcha' })]), 1],
  ['a lost login with a repair still driving the browser', () => reads([ep({ state: 'browser-driving', failureClass: null })],
    [{ ...acct('luna', 'luna@x.io'), status: 'active', identityDrifted: true, identityDrift: { actualAccountId: 'missing-local-login', repairState: 'owner-relogin-required', detectedAt: iso(-30) } }]), 1],
  ['a phone wait on a benched device', () => ({ ...reads([ep()]), [RELOGIN]: { status: 200, body: { enabled: true, scope: 'pool', episodes: [{ ...ep(), updatedAt: iso(-1), mode: 'approval' }],
    blockers: [{ accountId: 'luna', machineId: 'm1', reason: 'device-limit-benched' }], pool: POOL_OK } } }), 1],
  ['a peer that did not answer', () => ({ ...reads([ep()]), [RELOGIN]: { status: 200, body: { enabled: true, scope: 'pool', episodes: [{ ...ep(), updatedAt: iso(-1), mode: 'approval' }], blockers: [], pool: { ...POOL_OK, failed: [{ machineId: 'm2', error: 'timeout' }] } } } }), 1],
  ['a machine whose blockers could not be read', () => ({ ...reads([ep()]), [RELOGIN]: { status: 200, body: { enabled: true, scope: 'pool', episodes: [{ ...ep(), updatedAt: iso(-1), mode: 'approval' }],
    blockers: [], pool: { ...POOL_OK, blockersUnknown: ['m1'] } } } }), 1],
];

describe('owner view: a machine that does not repair sign-ins by itself leaves them to the person', () => {
  const LOST = { ...acct('luna', 'luna@x.io'), status: 'active', identityDrifted: true, identityDrift: { actualAccountId: 'missing-local-login', repairState: 'owner-relogin-required', detectedAt: iso(-30) } };
  const withConfigs = (episodes: Ep[], configs: unknown, accounts = [acct('luna', 'luna@x.io')]) => () => ({ ...reads(episodes, accounts),
    [RELOGIN]: { status: 200, body: { enabled: true, scope: 'pool', episodes: episodes.map((e) => ({ ...e, updatedAt: iso(-1), mode: 'approval' })), blockers: [],
      pool: { failed: [], blockersUnknown: [], episodesUnknown: [], ...(configs === undefined ? {} : { configs }) } } } });
  const cases: Array<[string, () => Record<string, NeedsSelfRead>]> = [
    ['repair is off (an ordinary agent) and a login is gone', withConfigs([], [{ machineId: 'm1', mode: 'off' }], [LOST])],
    ['repair only watches', withConfigs([ep({ failureClass: 'captcha' })], [{ machineId: 'm1', mode: 'observe' }])],
    ['repair asks first and waits for the approval', withConfigs([ep({ state: 'suggested', failureClass: null })], [{ machineId: 'm1', mode: 'approval' }])],
    ['the setting was not reported', withConfigs([ep()], undefined)],
    ['only another machine repairs by itself', withConfigs([ep()], [{ machineId: 'm2', mode: 'unattended' }])],
  ];
  for (const [name, over] of cases) {
    it(`${name}: the sign-in stays in the list on both schemas, with its link`, async () => {
      const off = accountRows((await compose(over, null).serve()).items);
      expect(off).toHaveLength(1);
      expect(accountRows((await compose(over, 'v1', AGREES, true).serve()).items)).toEqual(off);
      const v2 = accountRows((await compose(over, 'v2', AGREES, true).serve()).items);
      expect(v2).toHaveLength(1);
      expect(v2[0]).toMatchObject({ title: off[0].title, legacy: true, action: { kind: 'href', href: '#/capacity/accounts?s=needs' } });
    });
  }

  it('a repair the machine is already driving is still not shown', async () => {
    const over = withConfigs([ep({ state: 'browser-driving', failureClass: null })], [{ machineId: 'm1', mode: 'approval' }]);
    for (const contract of ['v1', 'v2'] as const) expect(accountRows((await compose(over, contract, AGREES, true).serve()).items)).toEqual([]);
  });
});

describe('owner view: a sign-in on a machine that repairs by itself is agent work (main #3887), through the real composer', () => {
  for (const [name, over, n] of SCENARIOS) {
    it(`${name}: the gate-off list shows it with its link; the owner view hides it on both schemas`, async () => {
      const off = accountRows((await compose(over, null).serve()).items);
      expect(off).toHaveLength(n);
      for (const r of off) expect(r.action).toEqual({ kind: 'href', href: '#/capacity/accounts?s=needs' });
      for (const production of [true, false]) {
        expect(accountRows((await compose(over, 'v1', AGREES, production).serve()).items)).toEqual([]);
        const v2 = await compose(over, 'v2', AGREES, production).serve();
        expect(accountRows(v2.items)).toEqual([]);
        expect(v2.divertedCount).toBeGreaterThanOrEqual(n);
      }
    });
  }

  it('automatic repair produces no row on either schema, and every serve re-reads the relogin record', async () => {
    const c = compose(() => reads([ep({ state: 'browser-driving', failureClass: null })]), 'v2');
    expect(accountRows((await c.serve()).items)).toHaveLength(0);
    expect(accountRows((await c.serve()).items)).toHaveLength(0);
    expect(c.count[RELOGIN]).toBe(2);
    expect(accountRows((await compose(() => reads([ep({ state: 'browser-driving', failureClass: null })]), 'v1').serve()).items)).toHaveLength(0);
  });

  it('a failed relogin read names the source as not checked; schema 2 composes fresh, so no row comes back', async () => {
    const broken = () => ({ ...reads([ep()]), [RELOGIN]: { status: 500, body: null } });
    const answer = await compose(broken, 'v2').serve();
    expect(accountRows(answer.items)).toHaveLength(0);
    expect(answer.couldNotCheck).toContain('accounts and sign-ins');
  });

  it('a grace copy of a flagged row stays hidden on both schemas while the source is failing, and is never classified', async () => {
    for (const contract of ['v1', 'v2'] as const) {
      let failing = false;
      const seen: Array<unknown> = [];
      const inner = createOwnerNeedsSourceProvider(null, undefined, () => null);
      const provider: typeof inner = (item, req, context) => { if (item.source === 'accounts') seen.push(context?.results?.accounts); return inner(item, req, context); };
      const r = reader(() => (failing ? { ...reads([ep()]), [RELOGIN]: { status: 500, body: null } } : reads([ep()])));
      const c = createNeedsComposer({ read: r.read, consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm1', now: () => NOW, ownerCardCandidate: provider });
      expect(accountRows((await c.owner(undefined, contract)).items)).toHaveLength(0);
      failing = true; seen.length = 0;
      const second = await c.owner(undefined, contract);
      expect(accountRows(second.items)).toHaveLength(0);
      expect(second.couldNotCheck).toContain('accounts and sign-ins');
      expect(seen).toEqual([]);
      // The gate-off list keeps its grace copy exactly as before.
      const off = createNeedsComposer({ read: r.read, consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm1', now: () => NOW });
      failing = false; await off.owner(undefined, 'v1');
      failing = true;
      expect(accountRows((await off.owner(undefined, 'v1')).items)).toHaveLength(1);
    }
  });
});

describe('console strip: the owner can match the prompt', () => {
  it('names the account and machine only for an admitted sign-in row with both names', () => {
    expect(signInMatchLine({ presentation: 'subscription-signin-phone', detail: { account: 'luna@x.io', machine: 'Mac Studio' } })).toBe('luna@x.io on Mac Studio');
    expect(signInMatchLine({ presentation: 'subscription-signin-phone', detail: { account: 'luna@x.io' } })).toBeNull();
    expect(signInMatchLine({ presentation: 'work-card-approval', detail: { account: 'a', machine: 'b' } })).toBeNull();
    expect(signInMatchLine({ legacy: true, detail: 'text' })).toBeNull();
  });
});

describe('production: phone-confirmation admission is held (design question for Machine Stewardship, Codex round 2)', () => {
  it('the shipped candidate keeps the one phone wait as today when called directly', () => {
    expect(SUBSCRIPTION_SIGNIN_PHONE_ADMISSION_HELD).toBe(true);
    expect(productionCandidate(row(), ctxWith(row(), [ep()]) as never)).toBe(OWNER_NEEDS_LEGACY);
  });

  it('the shipped provider hides a row the console flagged as agent work, whatever its episode', () => {
    const provider = createOwnerNeedsSourceProvider(null, undefined, () => AGREES);
    const flagged = { ...row(), ownerAction: false };
    expect(provider({ source: 'accounts' } as never, undefined, ctxWith(flagged, [ep()]) as never)).toBeUndefined();
  });

  it('the shipped candidate still hides automatic repair on a row with no other reason to sign in', () => {
    expect(productionCandidate(row(), ctxWith(row(), [ep({ state: 'browser-driving', failureClass: null })]) as never)).toBeUndefined();
  });
});
