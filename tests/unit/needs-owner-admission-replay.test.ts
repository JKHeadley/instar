/**
 * Needs-you read-only replay (docs/specs/needs-you-owner-source-adapters.md §9): what the owner-admission gate would do
 * with the live rows, for every client contract, without switching it on. Bearer only; built whatever the flag says;
 * one set of source reads for every projection; no cache, flag or source written; no request id or account address in
 * the output. Real console models, real composer, real provider.
 */
import express from 'express';
import request from 'supertest';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { mountNeedsRoutes, type NeedsDeps, type NeedsSelfRead, type ReplayAnswer, type ReplayRow } from '../../src/server/needsRoutes.js';
import { createOwnerNeedsSourceProvider } from '../../src/server/ownerNeedsSources.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const NOW = Date.parse('2026-11-30T15:00:00Z');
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
  service: { hasPendingOwnerDeviceApproval: () => true, openDeviceApprovalDisclosure: () => { throw new Error('the replay must never open a disclosure'); } },
}) as never;
const openTrust = (requestId: string, changeKind: string) => ({ requestId, changeKind, status: 'open', adapter: 'telegram', delivered: true, summary: ['A change.'], expiresAt: iso(60) });

/** The 29 Nov live shape: noise the gate must hide, and the real asks it must keep. */
const live = (): Record<string, NeedsSelfRead> => ({
  '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [
    { id: 'att-raw-17', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'decision', title: 'Pick a logo for luna@x.io', updatedAt: iso(-5) },
  ] } },
  '/commitments?scope=mesh': { status: 200, body: { scope: 'mesh', commitments: [] } },
  '/pool': { status: 200, body: { machines: [], selfMachineId: 'm_self' } },
  '/chief-of-staff': { status: 200, body: { lease: { live: false }, projects: [
    { conversationKey: 'telegram:100', title: 'Looks done project', lastVerdict: 'waiting-on-user', waitKind: 'confirm' },
    { conversationKey: 'telegram:142440', title: 'Real question project', lastVerdict: 'waiting-on-user', waitKind: 'answer' },
  ] } },
  '/work-board': { status: 200, body: lanes([
    waitCard('wc_1000000000000000', 'telegram:100', 'Looks done project looks done and needs your OK', 'confirm'),
    waitCard('wc_ddb230fb7f79c504', 'telegram:142440', 'Real question project is waiting on you', 'answer'),
    card('wc_b473f0d3db7fa5ab', 'Stop duplicate facts (EVO-001)'),
    card('wc_2000000000000000', 'Internal cleanup', { agentInternal: true, ownerAction: false }),
  ]) },
  '/repos?scope=pool': { status: 200, body: { defects: [{ key: 'repos:no-remote:m_self', machineId: 'm_self', title: 'Repository without a backup copy', kind: 'no-remote', repos: ['example'] }] } },
  '/trust/requests': { status: 200, body: { requests: [openTrust('tr-coord', 'one-action'), openTrust('tr-policy', 'board-policy')] } },
});
const provider = () => createOwnerNeedsSourceProvider(trustRuntime({ 'tr-coord': 'one-action', 'tr-policy': 'board-policy' }));

function app(extra: Partial<NeedsDeps> = {}, over: () => Record<string, NeedsSelfRead> = live) {
  const count: Record<string, number> = {};
  const a = express();
  mountNeedsRoutes(a, {
    read: async (p) => { count[p] = (count[p] ?? 0) + 1; return over()[p] ?? { status: 503, body: { error: 'off' } }; },
    bearerOk: () => true, boardFor: () => { throw new Error('unexpected team read'); }, consoleDir: CONSOLE,
    agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW, replayCandidate: provider(), ...extra,
  });
  return { a, count };
}
const replay = async (a: express.Express) => (await request(a).get('/needs/owner-admission/replay').expect(200)).body as ReplayAnswer;
const find = (r: ReplayAnswer, source: string, pred: (row: ReplayRow) => boolean = () => true) => r.rows.filter((x) => x.source === source && pred(x));

describe('the read-only replay (§9)', () => {
  it('only this agent\'s own token may run it; without a provider it says so', async () => {
    await request(app({ bearerOk: () => false }).a).get('/needs/owner-admission/replay').expect(403);
    await request(app({ replayCandidate: undefined }).a).get('/needs/owner-admission/replay').expect(503);
  });

  it('with the flag off, shows what the gate would hide and keep, for every contract', async () => {
    const r = await replay(app().a);
    expect(r).toMatchObject({ replay: true, flagOn: false, principal: 'no-device' });
    expect(r.projections.today.complete).toBe(true);
    // Noise: the repo backup row, the internal card, a coordination trust request.
    // A looks-done wait is the owner's sign-off on a project the owner judges: never hidden (needs-you-with-person-never-hidden).
    const looksDone = find(r, 'chief-of-staff', (x) => x.id === 'need:cos:waiting:telegram:100')[0];
    expect(looksDone).toMatchObject({ today: 'shown', v1: 'shown', v2: 'kept-as-today' });
    expect(find(r, 'workBoard', (x) => x.facts.cardId === 'wc_1000000000000000')[0]).toMatchObject({ v2: 'kept-as-today', facts: { boardWithPerson: true } });
    expect(r.summary).toMatchObject({ withPersonHiddenV1: 0, withPersonHiddenV2: 0 });
    expect(find(r, 'repos')[0]).toMatchObject({ today: 'shown', v1: 'hidden', v2: 'hidden' });
    expect(find(r, 'trust-requests', (x) => x.v1 === 'hidden')).toHaveLength(1);
    // Real asks stay visible on every contract: the answer wait, EVO-001, the policy trust request, the attention ask.
    const kept = (row: ReplayRow | undefined) => {
      expect(row).toBeTruthy();
      expect(row!.v1).toBe('shown');
      expect(['admitted', 'kept-as-today']).toContain(row!.v2);
    };
    kept(find(r, 'chief-of-staff', (x) => x.id === 'need:cos:waiting:telegram:142440')[0] ?? find(r, 'workBoard', (x) => x.facts.cardId === 'wc_ddb230fb7f79c504')[0]);
    kept(find(r, 'workBoard', (x) => /EVO-001/.test(x.title))[0]);
    kept(find(r, 'trust-requests', (x) => x.v1 === 'shown')[0]);
    kept(find(r, 'attention')[0]);
    // Nothing shown today disappears from schema 1 except a row with a recorded hiding verdict.
    for (const row of r.rows.filter((x) => x.today === 'shown' && x.v1 !== 'shown')) expect(String(row.facts.v1Verdict), row.id).toMatch(/^hidden: /);
    expect(r.summary.hiddenInV1).toBeGreaterThanOrEqual(2);
  });

  it('the 20 Dec trial: every with-person project wait survives both replays, shown once per project (needs-you-with-person-never-hidden)', async () => {
    // The six live "looks done and needs your OK" projects, each with its Chief of Staff row and its own wait card on one episode.
    const projects = [['137342', 'c7d931034cdc1056'], ['128732', 'c78494b3dd74d5fc'], ['9210', '3829e1c7cf8a3474'], ['134088', '8f659303ca7f7b04'], ['136110', 'cce52b7d2efd41e9'], ['61449', '4c56811963a06351']] as const;
    const trial = (): Record<string, NeedsSelfRead> => ({
      ...live(),
      '/chief-of-staff': { status: 200, body: { lease: { live: true, expiresAt: iso(60 * 24 * 5) }, projects: projects.map(([n, ep]) => ({ conversationKey: `telegram:${n}`, title: `Project ${n}`, lastVerdict: 'waiting-on-user', waitKind: 'confirm', waitEpisode: ep })) } },
      '/work-board': { status: 200, body: lanes(projects.map(([n, ep], i) => ({ ...waitCard(`wc_${String(i + 1).repeat(16)}`, `telegram:${n}`, `Project ${n} looks done and needs your OK`, 'confirm'), waitEpisode: ep }))) },
    });
    const r = await replay(app({}, trial).a);
    expect(r.summary).toMatchObject({ withPersonHiddenV1: 0, withPersonHiddenV2: 0, unexplainedAbsentV1: 0, unexplainedAbsentV2: 0 });
    for (const [n] of projects) {
      const cos = find(r, 'chief-of-staff', (x) => x.id === `need:cos:waiting:telegram:${n}`)[0];
      // Schema 1: today's one combined row, unchanged. Schema 2: shown once, through its card.
      expect(cos, n).toMatchObject({ today: 'shown', v1: 'shown', v2: 'covered' });
    }
    const cards = find(r, 'workBoard', (x) => x.facts.boardWithPerson === true);
    expect(cards).toHaveLength(projects.length);
    for (const c of cards) expect(c.v2, c.id).toBe('kept-as-today');
  });

  it('is read-only: one read per source path, and the live list and its cache are unchanged', async () => {
    const { a, count } = app();
    const before = (await request(a).get('/needs').expect(200)).text;
    for (const k of Object.keys(count)) delete count[k];
    await replay(a);
    // Every projection shares one set of reads.
    for (const [p, n] of Object.entries(count)) expect(n, p).toBe(1);
    const after = (await request(a).get('/needs').expect(200)).text;
    expect(after).toBe(before);
    expect(JSON.parse(after).schemaVersion).toBe(1); // the flag stays off: no gate on the live list
  });

  it('carries no request id and no account address; a device-bound admission is never attempted', async () => {
    const text = JSON.stringify(await replay(app().a));
    expect(text).not.toMatch(/tr-policy|tr-coord/);
    expect(text).not.toMatch(/luna@x\.io/);
    expect(text).toMatch(/\[account\]/);
    // The trust runtime above throws if a disclosure is opened: the replay passed no request, so none was.
  });

  it('on the live shape, no row shown today is unexplained on either contract', async () => {
    const r = await replay(app().a);
    expect(r.summary).toMatchObject({ unexplainedAbsentV1: 0, unexplainedAbsentV2: 0 });
    for (const row of r.rows) expect(row.v2 === 'absent' && row.today === 'shown', `${row.source} ${row.id}`).toBe(false);
    expect(r.notes.length).toBeGreaterThan(0);
  });

  it('a duplicated row id stays one row (the schema 2 clash suffix is removed)', async () => {
    const dup = () => {
      const l = live();
      l['/work-board'] = { status: 200, body: lanes([card('wc_b473f0d3db7fa5ab', 'Stop duplicate facts (EVO-001)'), card('wc_b473f0d3db7fa5ab', 'Stop duplicate facts (EVO-001)')]) };
      return l;
    };
    const r = await replay(app({}, dup).a);
    expect(r.rows.some((x) => x.id.includes('#'))).toBe(false);
    expect(r.summary.unexplainedAbsentV2).toBe(0);
  });

  it('a Chief of Staff wait shown once through its card reads covered, not absent', async () => {
    const ep = '0123456789abcdef';
    const covered = () => {
      const l = live();
      l['/chief-of-staff'] = { status: 200, body: { lease: { live: false }, projects: [
        { conversationKey: 'telegram:142440', title: 'Real question project', lastVerdict: 'waiting-on-user', waitKind: 'answer', waitEpisode: ep },
      ] } };
      l['/work-board'] = { status: 200, body: lanes([{ ...waitCard('wc_ddb230fb7f79c504', 'telegram:142440', 'Real question project is waiting on you', 'answer'), waitEpisode: ep }]) };
      return l;
    };
    const r = await replay(app({}, covered).a);
    const cos = find(r, 'chief-of-staff', (x) => x.id === 'need:cos:waiting:telegram:142440')[0];
    const cardRow = find(r, 'workBoard', (x) => x.facts.cardId === 'wc_ddb230fb7f79c504')[0];
    expect(cardRow.v2).toBe('kept-as-today');
    expect(cos.v2).toBe('covered');
    expect(r.summary.unexplainedAbsentV2).toBe(0);
  });

  it('a provider that answers null for a row does not break the replay', async () => {
    const inner = provider();
    // Trust rows reach the provider (repo rows stop at the composer floor first).
    const { a } = app({ replayCandidate: (item, req, ctx) => (item.source === 'trust-requests' ? null as never : inner(item, req, ctx)) });
    const r = await replay(a);
    const trust = find(r, 'trust-requests');
    expect(trust).toHaveLength(2);
    for (const t of trust) expect(t.facts.v2Verdict).toBe('kept as today');
  });

  it('a provider failure keeps the row, reads could-not-check, and is never counted as hidden', async () => {
    const inner = provider();
    const { a } = app({ replayCandidate: (item, req, ctx) => { if (item.source === 'trust-requests') throw new Error('trust store unreadable'); return inner(item, req, ctx); } });
    const r = await replay(a);
    const trust = find(r, 'trust-requests');
    expect(trust).toHaveLength(2);
    for (const t of trust) { expect(t.today).toBe('shown'); expect(t.v1).toBe('could-not-check'); expect(t.facts.v1ProviderFailed).toBe(true); }
    expect(r.summary.unexplainedAbsentV1).toBe(0);
    // Only the repo row and the looks-done wait are hidden now; the failed trust rows are not counted.
    expect(find(r, 'trust-requests', (x) => x.v1 === 'hidden')).toHaveLength(0);
  });

  it('with the flag on, reports it and still builds its own projections', async () => {
    const r = await replay(app({ ownerCardCandidate: provider() }).a);
    expect(r.flagOn).toBe(true);
    expect(find(r, 'repos')[0]).toMatchObject({ v1: 'hidden', v2: 'hidden' });
  });
});
