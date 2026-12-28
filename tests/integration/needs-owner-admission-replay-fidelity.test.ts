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
  function sample(origins: string[], automatic: string[], present: string[], failed: string[] = [], off = false, error = false) {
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
    return mount({ ownerCardCandidate: off ? undefined : provider(), read: async p => feeds[p] ?? live()[p] ?? { status: 503, body: {} } });
  }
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
  expect((await liveIds(freshApp())).body.items).toContainEqual(expect.objectContaining({
    title: 'Sign-in repair', action: { kind: 'href', href: '#/capacity/accounts?s=needs' },
  }));
});
