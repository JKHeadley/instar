/**
 * Replay fidelity (docs/specs/needs-you-owner-source-adapters.md §9): the switch-on decision rests on the replay's
 * prediction, so the prediction must be what the live list then serves. Over the full HTTP pipeline (real console
 * models, real composer, real provider) this reads the replay with the gate off, switches the gate on over the same
 * sources, and checks that every client contract's live list holds exactly the rows the replay said it would.
 */
import express from 'express';
import request from 'supertest';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { mountNeedsRoutes, type NeedsDeps, type NeedsSelfRead, type ReplayAnswer, type ReplayRow } from '../../src/server/needsRoutes.js';
import { createOwnerNeedsSourceProvider } from '../../src/server/ownerNeedsSources.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const NOW = Date.parse('2026-12-03T15:00:00Z');
const iso = (mins: number) => new Date(NOW + mins * 60000).toISOString();

const lanes = (waiting: unknown[]) => ({
  lanes: [
    { lane: 'waiting-on-you', cards: waiting },
    { lane: 'with-agent', cards: [] }, { lane: 'waiting-on-others', cards: [] }, { lane: 'done', cards: [], total: 0 }, { lane: 'archived', cards: [] },
  ],
  waitingOnYou: waiting.length, policy: 'every-agent-card', behind: null, settings: { softOpenCards: 30 },
});
const card = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, title, needLine: 'Needs your approval before the agent starts', lane: 'waiting-on-you', status: 'needs-approval', createdAt: iso(-60), ...extra });
const waitCard = (id: string, ck: string, title: string, waitKind: 'answer' | 'confirm') =>
  card(id, title, { status: 'with-person', needLine: 'Yours to do', covers: [`cos:waiting:${ck}`], serverOwned: true, waitKind });
const trustRuntime = (kinds: Record<string, string>) => ({
  store: { request: (id: string) => (kinds[id] ? { requestId: id, change: { kind: kinds[id] } } : null) },
  service: { hasPendingOwnerDeviceApproval: () => true, openDeviceApprovalDisclosure: () => { throw new Error('no disclosure may be opened by a bearer read'); } },
}) as never;
const openTrust = (requestId: string, changeKind: string, line: string) => ({ requestId, changeKind, status: 'open', adapter: 'telegram', delivered: true, summary: [line], expiresAt: iso(60) });

/** The shape of Echo's list on 3 Dec: Chief of Staff waits, repo rows, an account row, Work Board cards, trust requests. */
const live = (): Record<string, NeedsSelfRead> => ({
  '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [
    { id: 'att-1', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'decision', title: 'Pick a logo', updatedAt: iso(-5) },
  ] } },
  '/commitments?scope=mesh': { status: 200, body: { scope: 'mesh', commitments: [] } },
  '/pool': { status: 200, body: { machines: [], selfMachineId: 'm_self' } },
  '/chief-of-staff': { status: 200, body: { lease: { live: false }, projects: [
    { conversationKey: 'telegram:100', title: 'Looks done project', lastVerdict: 'waiting-on-user', waitKind: 'confirm' },
    { conversationKey: 'telegram:101', title: 'Second looks done project', lastVerdict: 'waiting-on-user', waitKind: 'confirm' },
    { conversationKey: 'telegram:142440', title: 'Real question project', lastVerdict: 'waiting-on-user', waitKind: 'answer' },
  ] } },
  '/work-board': { status: 200, body: lanes([
    waitCard('wc_1000000000000000', 'telegram:100', 'Looks done project looks done and needs your OK', 'confirm'),
    waitCard('wc_ddb230fb7f79c504', 'telegram:142440', 'Real question project is waiting on you', 'answer'),
    card('wc_b473f0d3db7fa5ab', 'Stop duplicate facts (EVO-001)'),
    card('wc_ad496967f3533dab', 'Approve the release plan'),
    card('wc_2000000000000000', 'Internal cleanup', { agentInternal: true, ownerAction: false }),
  ]) },
  '/repos?scope=pool': { status: 200, body: { defects: [
    { key: 'repos:no-remote:m_self', machineId: 'm_self', title: 'Repository without a backup copy', kind: 'no-remote', repos: ['example'] },
    { key: 'repos:unpushed:m_self', machineId: 'm_self', title: 'Work not pushed', kind: 'unpushed', repos: ['example'] },
  ] } },
  '/trust/requests': { status: 200, body: { requests: [openTrust('tr-coord', 'one-action', 'Let the coordinator run one action.'), openTrust('tr-policy', 'board-policy', 'Change who may approve Work Board cards.')] } },
});
const provider = () => createOwnerNeedsSourceProvider(trustRuntime({ 'tr-coord': 'one-action', 'tr-policy': 'board-policy' }));

function mount(extra: Partial<NeedsDeps> = {}) {
  const a = express();
  mountNeedsRoutes(a, {
    read: async (p) => live()[p] ?? { status: 503, body: { error: 'off' } },
    bearerOk: () => true, boardFor: () => { throw new Error('unexpected team read'); }, consoleDir: CONSOLE,
    agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW, replayCandidate: provider(), ...extra,
  });
  return a;
}
const replayOf = async (a: express.Express) => (await request(a).get('/needs/owner-admission/replay').expect(200)).body as ReplayAnswer;
const liveIds = async (a: express.Express, contract?: string) => {
  const q = request(a).get('/needs');
  const r = await (contract ? q.set('X-Instar-Needs-Contract', contract) : q).expect(200);
  return { body: r.body, ids: (r.body.items as Array<{ id: string; source: string; title: string }>).map((i) => ({ id: String(i.id).replace(/#.*$/, ''), source: i.source, title: i.title })) };
};
// Request-id sources are digested in the replay, so they are compared by count per source; every other row by id.
const DIGESTED = new Set(['trust-requests', 'approvals', 'action-approvals', 'shipping-approvals', 'secrets']);
const plain = (rows: Array<{ id: string; source: string }>) => rows.filter((r) => !DIGESTED.has(r.source)).map((r) => r.id).sort();
// Count per source and the titles, so a swap between two requests of one source is caught too.
const perSource = (rows: Array<{ source: string; title: string }>) => rows.filter((r) => DIGESTED.has(r.source)).map((r) => `${r.source}: ${r.title}`).sort();
const predicted = (rows: ReplayRow[], key: 'today' | 'v1' | 'v2', on: ReplayPlacement[]) => rows.filter((r) => on.includes(r[key]));
type ReplayPlacement = ReplayRow['v1'];

describe('the replay predicts the live list (§9 fidelity)', () => {
  it('keeps a direct project link through both owner contracts when the project has no chat', async () => {
    const app = mount({ ownerCardCandidate: provider(), read: async (path) => path === '/chief-of-staff'
      ? { status: 200, body: { lease: { live: true }, projects: [{ conversationKey: 'launch', parked: true, title: 'Launch' }] } }
      : live()[path] ?? { status: 503, body: { error: 'off' } } });
    for (const contract of [undefined, 'in-place-v2']) {
      const { body } = await liveIds(app, contract);
      expect(body.items).toContainEqual(expect.objectContaining({
        source: 'chief-of-staff', action: { kind: 'href', href: '#/work/board?project=launch' },
      }));
    }
  });

  it('gate off: the live list is the replay\'s "today" projection, on every contract', async () => {
    const off = mount();
    const r = await replayOf(off);
    expect(r.flagOn).toBe(false);
    const want = predicted(r.rows, 'today', ['shown']);
    for (const contract of [undefined, 'in-place-v1', 'in-place-v2']) {
      const got = await liveIds(off, contract);
      expect(got.body.schemaVersion, String(contract)).toBe(1);
      expect(plain(got.ids), String(contract)).toEqual(plain(want));
      expect(perSource(got.ids), String(contract)).toEqual(perSource(want));
      expect(got.body.count).toBe(r.projections.today.count);
    }
  });

  it('gate on: schema 1 readers (no header, in-place-v1) get exactly the rows the replay kept in v1', async () => {
    const r = await replayOf(mount());
    const on = mount({ ownerCardCandidate: provider() });
    const want = predicted(r.rows, 'v1', ['shown', 'could-not-check']);
    for (const contract of [undefined, 'in-place-v1']) {
      const got = await liveIds(on, contract);
      expect(got.body.schemaVersion, String(contract)).toBe(1);
      expect(plain(got.ids), String(contract)).toEqual(plain(want));
      expect(perSource(got.ids), String(contract)).toEqual(perSource(want));
      expect(got.body.count).toBe(r.projections.v1.count);
    }
    // Not vacuous: the gate removed rows, among them the repo rows. A looks-done wait is never removed (needs-you-with-person-never-hidden).
    expect(r.summary.hiddenInV1).toBeGreaterThan(0);
    expect(want.length).toBeLessThan(r.projections.today.count);
    // Every row the gate removes was predicted hidden, with its reason.
    for (const row of predicted(r.rows, 'v1', ['hidden'])) expect(String(row.facts.v1Verdict), row.id).toMatch(/^hidden: /);
  });

  it('gate on: an in-place-v2 owner gets exactly the rows the replay admitted or kept in v2', async () => {
    const r = await replayOf(mount());
    const got = await liveIds(mount({ ownerCardCandidate: provider() }), 'in-place-v2');
    expect(got.body.schemaVersion).toBe(2);
    // Held, diverted and covered rows leave the owner list by design (needsRoutes finish()), so only these three are served.
    const want = predicted(r.rows, 'v2', ['admitted', 'kept-as-today', 'could-not-check']);
    expect(plain(got.ids)).toEqual(plain(want));
    expect(perSource(got.ids)).toEqual(perSource(want));
    expect(got.body.count).toBe(r.projections.v2.count);
    // The real asks survive the switch-on: the answer wait (through its card), EVO-001 and the policy trust request.
    expect(plain(got.ids).join(' ')).toMatch(/wc_b473f0d3db7fa5ab/);
    expect(plain(got.ids).join(' ')).toMatch(/wc_ddb230fb7f79c504|cos:waiting:telegram:142440/);
    // One trust request survives, and the two requests read differently, so the title comparison above would catch a swap.
    expect(perSource(got.ids)).toHaveLength(1);
    expect(new Set(perSource(predicted(r.rows, 'today', ['shown']))).size).toBe(2);
    // Not vacuous: the gate removed rows on this contract, and the internal card is among them.
    expect(r.summary.hiddenInV2 + r.summary.divertedInV2 + r.summary.coveredInV2).toBeGreaterThan(0);
    expect(plain(got.ids).join(' ')).not.toMatch(/wc_2000000000000000/);
    // The looks-done waits are the owner's sign-off: both stay (needs-you-with-person-never-hidden).
    expect(plain(got.ids).join(' ')).toMatch(/wc_1000000000000000|cos:waiting:telegram:100\b/);
    expect(plain(got.ids).join(' ')).toMatch(/cos:waiting:telegram:101\b/);
    expect(r.summary).toMatchObject({ unexplainedAbsentV1: 0, unexplainedAbsentV2: 0, withPersonHiddenV1: 0, withPersonHiddenV2: 0 });
  });

  it('a replay taken with the gate already on predicts the same lists as one taken with it off', async () => {
    const off = await replayOf(mount());
    const on = await replayOf(mount({ ownerCardCandidate: provider() }));
    expect(on.flagOn).toBe(true);
    const shape = (x: ReplayAnswer) => x.rows.map((row) => [row.source, row.id, row.today, row.v1, row.v2]).sort();
    expect(shape(on)).toEqual(shape(off));
    expect(on.projections).toEqual(off.projections);
  });
});

describe('automatic sign-in repairs', () => {
  function fixture(origins: string[], automatic: string[], present: string[], failed: string[] = [], off = false, error = false) {
    const accounts = present.map(machineId => ({ id: 'a' + machineId, nickname: 'Example ' + machineId, framework: 'claude-code', status: 'active',
      loginCheck: 'missing', machineId, machineNickname: 'Station ' + machineId, identityDrifted: true,
      identityDrift: { actualAccountId: 'missing-local-login', repairState: 'owner-relogin-required', detectedAt: iso(-5) } }));
    const notice = { status: 'OPEN', priority: 'HIGH', category: 'subscription-relogin', title: 'Repair', updatedAt: iso(-1) };
    const feeds: Record<string, NeedsSelfRead> = {
      '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [
        ...origins.map((machineId, i) => ({ ...notice, id: String(i), machineId, machineNickname: 'Same label' })),
        { ...notice, id: 'other', category: 'decision', machineId: 'm1', title: 'Choose a colour' },
      ] } },
      '/subscription-pool?scope=pool': { status: error ? 500 : 200, body: { enabled: true, accounts, pool: { failed } } },
      '/subscription-relogin?scope=pool': { status: 200, body: { enabled: true, scope: 'pool', episodes: [], blockers: [],
        pool: { failed: [], blockersUnknown: [], episodesUnknown: [], configs: present.map(machineId => ({
          machineId, mode: automatic.includes(machineId) ? 'unattended' : 'approval',
        })) } } },
    };
    let time = NOW;
    feeds['/pool'] = { status: 200, body: { machines: origins.map(machineId => ({ machineId, nickname: 'Station ' + machineId })) } };
    const app = mount({ now: () => time, ownerCardCandidate: off ? undefined : provider(), read: async p => feeds[p] ?? live()[p] ?? { status: 503, body: {} } });
    return { app, feeds, at: (minutes: number) => { time = NOW + minutes * 60_000; } };
  }
  const sample = (...args: Parameters<typeof fixture>) => fixture(...args).app;
  const accountPath = '/subscription-pool?scope=pool';
  const repairPath = '/subscription-relogin?scope=pool';
  const gap = (failed = ['m1']) => ({ status: 200, body: { enabled: true, accounts: [], pool: { failed } } });
  it('hides only one exact hands-off account across folded notices and account states', async () => {
    const { feeds } = fixture(['m1', 'm1'], [], ['m1']);
    const notices = (feeds['/attention?scope=pool&status=OPEN'].body as { items: Array<Record<string, unknown>> }).items;
    const [account] = (feeds[accountPath].body as { accounts: Array<Record<string, unknown>> }).accounts;
    const marks = new Set(['am1']);
    const app = mount({ ownerCardCandidate: provider(), read: async p => feeds[p] ?? live()[p] ?? { status: 503, body: {} },
      ...{ placementRead: () => ({ state: 'ok' as const, handsOff: marks }) } });
    const name = (id: string) => `subscription-relogin:${id}:m1`;
    notices[0].conditionKey = name('am1');
    const visible = async (expected: boolean) => {
      const { ids } = await liveIds(app, 'in-place-v2');
      expect(ids.some(i => i.source === 'attention' && i.title === 'Repair')).toBe(expected);
    };
    for (const key of [undefined, name('unknown'), 'subscription-relogin:am1:m2']) {
      notices[1].conditionKey = key;
      await visible(true);
    }
    notices[1].conditionKey = name('second');
    const repairs = (await liveIds(app, 'in-place-v2')).body.items.filter((i: { title: string }) => i.title === 'Repair');
    expect(repairs).toHaveLength(1);
    expect(repairs[0].action.href).toContain('account=second&machine=m1');
    marks.add('second');
    await visible(false);
    notices[1].conditionKey = name('am1');
    for (const status of ['needs-reauth', 'active']) {
      account.status = status;
      await check(app, false);
    }
    expect((await replayOf(app)).rows.find(r => r.title === 'Repair')).toMatchObject({
      v1: 'hidden', v2: 'hidden', facts: { v2Verdict: expect.stringContaining('hands-off') },
    });
    const pool = feeds[accountPath].body as { accounts: Array<Record<string, unknown>> };
    pool.accounts.push({ ...account, id: 'am10', nickname: 'Other sample' });
    notices[0].conditionKey = name('am10');
    notices[1].conditionKey = name('am10');
    await visible(true);
    delete notices[0].conditionKey;
    delete notices[1].conditionKey;
    await visible(true);
  });

  it('restores a missing local login on the next owner read when its mark lifts', async () => {
    const { feeds } = fixture([], [], ['m1']);
    const marks = new Set<string>();
    const app = mount({ ownerCardCandidate: provider(), read: async p => feeds[p] ?? live()[p] ?? { status: 503, body: {} },
      ...{ placementRead: () => ({ state: 'ok' as const, handsOff: marks }) } });
    const login = async (shown: boolean) => {
      for (const contract of [undefined, 'in-place-v2']) {
        const { ids } = await liveIds(app, contract);
        expect(ids.some(i => i.source === 'accounts')).toBe(shown);
      }
    };
    await login(true);
    marks.add('am1');
    await login(false);
    marks.clear();
    await login(true);
  });

  it('reuses the first page after a second format read that changed no automatic decision', async () => {
    let starts = 0;
    const app = mount({ ownerCardCandidate: provider(), read: async path => {
      if (path === '/attention?scope=pool&status=OPEN') starts++;
      return live()[path] ?? { status: 503, body: { error: 'off' } };
    } });
    await liveIds(app);
    await liveIds(app, 'in-place-v2');
    await liveIds(app);
    expect(starts).toBe(2);
  });
  it('renews an already confirmed repair when accounts answer but the attention queue cannot', async () => {
    const { app, feeds, at } = fixture(['m1'], ['m1'], ['m1']);
    await check(app, false);
    const path = '/attention?scope=pool&status=OPEN';
    const notice = feeds[path];
    at(25);
    feeds[path] = { status: 500, body: {} };
    await liveIds(app, 'in-place-v2');
    at(40);
    feeds[path] = notice;
    feeds[accountPath] = gap();
    await check(app, false);
    const row = (await replayOf(app)).rows.find(r => r.title === 'Repair');
    expect(row?.facts.v2Verdict).toContain('last read 15 min ago');
    at(60);
    await check(app, true);
  });
  it('reports the age of automatic repair during gaps without extending the half hour', async () => {
    const { app, feeds, at } = fixture(['m1'], ['m1'], ['m1']);
    await check(app, false);
    feeds[accountPath] = gap();
    at(11);
    const answer = await liveIds(app);
    expect(answer.body.couldNotCheck).toContain('the accounts on Station m1');
    expect(answer.body.complete).toBe(false);
    await check(app, false);
    const row = (await replayOf(app)).rows.find(r => r.title === 'Repair');
    expect(row?.facts).toMatchObject({ v1Verdict: expect.stringContaining('last read 11 min ago'), v2Verdict: expect.stringContaining('last read 11 min ago') });
    at(30);
    await check(app, false);
    at(31);
    await check(app, true);
  });
  it('forgets the automatic answer immediately on approval or an absent account without a gap', async () => {
    for (const missing of [true, false]) {
      const { app, feeds, at } = fixture(['m1'], ['m1'], ['m1']);
      await check(app, false);
      const original = feeds[accountPath];
      feeds[accountPath] = gap();
      at(1);
      await check(app, false);
      at(2);
      feeds[accountPath] = missing ? gap([]) : original;
      if (!missing) feeds[repairPath] = fixture(['m1'], [], ['m1']).feeds[repairPath];
      await check(app, true);
      feeds[accountPath] = gap();
      feeds[repairPath] = { status: 500, body: {} };
      at(3);
      await check(app, true);
    }
  });
  it('ends a notice only when the account it names works again, also inside a folded one and across a gap', async () => {
    const works = (id: string) => ({ id, nickname: 'Example ' + id, framework: 'claude-code', status: 'active', loginCheck: 'unavailable',
      machineId: 'm1', machineNickname: 'Station m1' });
    const { app, feeds, at } = fixture(['m1', 'm1'], ['m1'], ['m1']);
    const notices = (feeds['/attention?scope=pool&status=OPEN'].body as { items: Array<Record<string, unknown>> }).items;
    const name = (...accounts: Array<string | undefined>) => accounts.forEach((id, i) => {
      notices[i].conditionKey = id && `subscription-relogin:${id}:m1`;
    });
    const read = (...accounts: Array<Record<string, unknown>>) => {
      feeds[accountPath] = { status: 200, body: { enabled: true, accounts, pool: { failed: [] } } };
    };
    let time = 0;
    const see = async (visible: boolean, minutes = 1) => { at(time += minutes); await check(app, visible); };
    // Another account's open sign-in on the same computer covers its own notice, never one that names an absent account.
    name('am1', 'am1');
    await see(false);
    const actionable = feeds[accountPath];
    for (const other of ['am1', 'second']) {
      name(other, 'second');
      feeds[accountPath] = actionable;
      await see(true);
      feeds[accountPath] = gap();
      await see(true);
    }
    name('first', 'second');
    read(works('first'), works('second'));
    await see(false);
    // The computer goes quiet for a moment: the last good answer holds for the half hour, not longer.
    const settled = feeds[accountPath];
    feeds[accountPath] = gap();
    await see(false, 29);
    await see(true, 2);
    feeds[accountPath] = settled;
    await see(false);
    // One works; the other waits, has an unknown state, is not listed, holds another login, or is not named at all.
    for (const other of [{ status: 'needs-reauth' }, { status: 'paused' }, { id: 'third' }, { machineId: 'm2' },
      { identityDrifted: true, identityDrift: { repairState: 'repairing', detectedAt: iso(-5) } }]) {
      read(works('first'), { ...works('second'), ...other });
      await see(true);
      feeds[accountPath] = gap();
      await see(true);
    }
    read(works('first'), works('second'));
    name('first', undefined);
    await see(true);
    name('first', 'second');
    notices[1].machineId = 'm2';
    await see(true);
    notices[1].machineId = 'm1';
    await see(false);
    feeds[repairPath] = fixture(['m1'], [], ['m1']).feeds[repairPath];
    await see(true);
  });
  it('names unread sign-ins without hiding an unverified second machine or changing the unfiltered list', async () => {
    const { app, feeds, at } = fixture(['m1'], ['m1'], ['m1']);
    await check(app, false);
    feeds[repairPath] = { status: 500, body: {} };
    at(1);
    await check(app, false);
    const both = fixture(['m1', 'm2'], ['m1'], ['m1']);
    const path = '/attention?scope=pool&status=OPEN';
    feeds[path] = both.feeds[path];
    feeds['/pool'] = both.feeds['/pool'];
    feeds[accountPath] = gap(['m1', 'm2']);
    at(2);
    await check(app, true);
    expect((await liveIds(app)).body.couldNotCheck).toContain('the accounts on Station m1, Station m2');
    const cold = fixture(['m1'], [], [], ['m1']);
    await check(cold.app, true);
    expect((await liveIds(cold.app)).body.couldNotCheck).toContain('the accounts on Station m1');
    const off = fixture(['m1'], ['m1'], ['m1'], [], true);
    await check(off.app, false, true);
    off.at(1);
    off.feeds[accountPath] = gap();
    await check(off.app, true);
  });
  async function check(app: express.Express, visible: boolean, named = false) {
    for (const contract of [undefined, 'in-place-v1', 'in-place-v2']) {
      const { ids } = await liveIds(app, contract);
      expect(ids.some(i => i.source === 'attention' && i.title === 'Choose a colour')).toBe(true);
      expect(ids.some(i => i.source === 'attention' && i.title === 'Repair')).toBe(visible);
      if (named) expect(ids.some(i => i.source === 'accounts')).toBe(true);
    }
  }
  it('hides only fully automatic notices and explains both decisions in replay', async () => {
    const app = sample(['m1', 'm1'], ['m1'], ['m1']);
    await check(app, false);
    const row = (await replayOf(app)).rows.find(r => r.source === 'attention' && r.title === 'Repair');
    expect(row).toMatchObject({ v1: 'hidden', v2: 'hidden', facts: {
      v1Verdict: expect.stringContaining('automatically'), v2Verdict: expect.stringContaining('automatically'),
    } });
    await check(sample(['m1', 'm2'], ['m1', 'm2'], ['m1', 'm2']), false);
  });
  it('shows two accounts as two only while their self-repairing machine cannot be read', async () => {
    for (const readable of [true, false]) {
      const { app, feeds } = fixture(['m1', 'm1'], ['m1'], readable ? ['m1'] : [], readable ? [] : ['m1']);
      const notices = (feeds['/attention?scope=pool&status=OPEN'].body as { items: Array<Record<string, unknown>> }).items;
      for (const [i, account] of ['first', 'second'].entries()) Object.assign(notices[i], {
        title: 'Claude Code sign-in repair', conditionKey: `subscription-relogin:${account}:m1`,
        description: 'Automated sign-in paused and needs you. Open https://sample.invalid/dashboard?tab=subscriptions to continue, or tap Sign in to finish it from your phone.',
      });
      const pool = feeds[accountPath].body as { accounts: Array<Record<string, unknown>> };
      pool.accounts = pool.accounts.flatMap(a => ['first', 'second'].map(id => ({ ...a, id, nickname: 'Example ' + id })));
      for (const contract of [undefined, 'in-place-v1', 'in-place-v2']) {
        const { body } = await liveIds(app, contract);
        const rows = body.items.filter((i: { id: string }) => i.id.startsWith('subscription-relogin|'));
        expect(rows).toHaveLength(readable ? 0 : 2);
        if (!readable) {
          expect(new Set(rows.map((r: { linkRef: string }) => r.linkRef)).size).toBe(2);
          for (const account of ['first', 'second']) expect(rows).toContainEqual(expect.objectContaining({
            title: 'Sign in to Claude?', why: account + ' on Station m1',
            action: { kind: 'href', href: '#/capacity/accounts?s=needs&account=' + account + '&machine=m1' },
            detail: 'If Accounts shows Sign in, you can finish from your phone. You can also leave it signed out.',
          }));
        }
      }
    }
  });
  it('keeps a folded notice when one machine needs approval despite identical notice labels', async () => {
    await check(sample(['m1', 'm2'], ['m1'], ['m1', 'm2']), true, true);
  });
  it('keeps uncertain notices and preserves the original list with the filter off', async () => {
    await check(sample(['m1'], [], ['m1']), true, true);
    await check(sample(['m1'], ['m1'], ['m1'], ['m1']), true);
    await check(sample(['m1'], [], []), true);
    await check(sample(['m1'], ['m1'], ['m1'], [], false, true), true);
    await check(sample(['m1', 'm2'], ['m1'], ['m1']), true);
    await check(sample(['m1'], ['m1'], ['m1'], [], true), false, true);
  });
});

it('gives a repair one exact destination without changing the original message', async () => {
  const summary = 'Open https://sample.invalid/dashboard?tab=subscriptions to continue.';
  const notice = { id: 'q1', status: 'OPEN', category: 'subscription-relogin', priority: 'HIGH', updatedAt: iso(-1),
    machineId: 'm1', title: 'Sign-in repair', conditionKey: 'subscription-relogin:a+b:m1', summary, description: summary };
  const items = [notice, { ...notice, id: 'q2', category: 'decision', title: 'Question' }];
  // The clock is frozen. Give each fixture its own /needs cache.
  const freshApp = () => mount({ ownerCardCandidate: provider(), read: async p => p === '/attention?scope=pool&status=OPEN'
    ? { status: 200, body: { items } } : live()[p] ?? { status: 503, body: {} } });
  for (const contract of [undefined, 'in-place-v1', 'in-place-v2']) {
    const { body } = await liveIds(freshApp(), contract);
    const rows = body.items.filter((i: { source: string }) => i.source === 'attention');
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual(expect.objectContaining({ title: 'Sign-in repair', detail: 'Open Accounts to continue.',
      action: { kind: 'href', href: '#/capacity/accounts?s=needs&account=a%2Bb&machine=m1' } }));
    expect(rows).toContainEqual(expect.objectContaining({ title: 'Question', detail: summary }));
    expect(notice.description).toBe(summary);
    expect(notice.summary).toBe(summary);
  }
  notice.description = 'Then open Subscriptions and tap Try repair again: https://sample.invalid/dashboard?tab=subscriptions';
  expect((await liveIds(freshApp())).body.items).toContainEqual(expect.objectContaining({ detail: 'Then choose Try repair again in Accounts.' }));
  items.push({ ...notice, id: 'q3', conditionKey: 'subscription-relogin:other:m1' });
  const repairs = (await liveIds(freshApp())).body.items.filter((i: { title: string }) => i.title === 'Sign-in repair');
  expect(repairs).toHaveLength(2);
  expect(repairs.map((i: { action: { href: string } }) => i.action.href).sort()).toEqual([
    '#/capacity/accounts?s=needs&account=a%2Bb&machine=m1', '#/capacity/accounts?s=needs&account=other&machine=m1',
  ]);
});
