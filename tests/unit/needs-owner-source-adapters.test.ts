/**
 * Needs-you owner source adapters, piece 1 (docs/specs/needs-you-owner-source-adapters.md §1-§3, appendix):
 * the provider's three results, every composer source's declared disposition, the schema 1 noise filter for
 * in-place-v1 and no-header clients (426 retired), and the in-place-v2 contract plumbing, including the four
 * server checks owed to the Apple app session.
 */
import express from 'express';
import request from 'supertest';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { reminderRef, recordOwnerAskPreservation, type ReplayAnswer, mountNeedsRoutes, NeedsCanary, NEEDS_CONTRACT_V2, type NeedsContract, createNeedsComposer, foldRepeatedLegacyRows, NEEDS_LEGACY_PARSER, type NeedsDeps, type NeedsSelfRead, type NeedItem } from '../../src/server/needsRoutes.js';
import { createOwnerNeedsSourceProvider, OWNER_NEEDS_SOURCE_DISPOSITIONS, ownerNeedsSourceDisposition } from '../../src/server/ownerNeedsSources.js';
import type { OwnerNeedsCandidate } from '../../src/core/OwnerNeedsCardAdmission.js';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { featureEvidence, FeatureEvidenceLog, setFeatureEvidenceLog } from '../../src/monitoring/FeatureEvidenceLog.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const NOW = Date.parse('2026-11-30T15:00:00Z');
const iso = (mins: number) => new Date(NOW + mins * 60000).toISOString();

function reader(over: Record<string, NeedsSelfRead>) {
  return async (p: string): Promise<NeedsSelfRead> => over[p] ?? { status: 503, body: { error: 'off' } };
}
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

/** A trust runtime whose stored change kind is the only fact the provider reads for the hidden case. */
const trustRuntime = (kinds: Record<string, string>) => ({
  store: { request: (id: string) => (kinds[id] ? { requestId: id, change: { kind: kinds[id] } } : null) },
  service: {},
}) as never;
const openTrust = (requestId: string, changeKind: string) => ({ requestId, changeKind, status: 'open', adapter: 'telegram', delivered: true, summary: ['A change.'], expiresAt: iso(60) });

const common = {
  '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [
    { id: 'att-raw-17', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'decision', title: 'Pick a logo', updatedAt: iso(-5) },
  ] } },
  '/commitments?scope=mesh': { status: 200, body: { scope: 'mesh', commitments: [] } },
  '/pool': { status: 200, body: { machines: [], selfMachineId: 'm_self' } },
};

/** Live-shaped noise: what the 29 Nov replay said the gate must hide, plus real asks it must keep. */
const noisy = (): Record<string, NeedsSelfRead> => ({
  ...common,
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
const noisyTrust = trustRuntime({ 'tr-coord': 'one-action', 'tr-policy': 'board-policy' });

function app(over: Record<string, NeedsSelfRead>, extra: Partial<NeedsDeps> = {}) {
  const a = express();
  mountNeedsRoutes(a, { read: reader(over), bearerOk: () => true, boardFor: () => { throw new Error('unexpected team read'); }, consoleDir: CONSOLE,
    agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW, ...extra });
  return a;
}
const gated = (over: Record<string, NeedsSelfRead>, extra: Partial<NeedsDeps> = {}) => app(over, { ownerCardCandidate: createOwnerNeedsSourceProvider(noisyTrust), ...extra });

it('asks once for private access across machines and days and clears on a remote', async () => {
  const repo = { repoId: 'a'.repeat(64), displayPath: '~/garden', class: 'owned', state: 'ok',
    pastGrace: true, hasOffMachineRemote: false, remotes: [] };
  const machine = (machineId: string, source: string) => ({
    machineId, source, hasGitHubLogin: false, needsPrivateAccess: true, repos: [{ ...repo, machineId }],
  });
  const first = machine('box-a', 'self');
  const second = machine('box-b', 'live');
  const machines = [first, second];
  const defects = machines.map(({ machineId }) => ({ machineId, key: `repos:no-remote:${machineId}`,
    title: 'Missing remote', kind: 'no-remote', repos: [repo.displayPath] }));
  let now = NOW;
  const answer = { status: 200, body: { machines, defects } };
  const server = gated({ ...common, '/repos?scope=pool': answer }, { now: () => now });
  const read = async (contract: string) => {
    const res = await request(server).get('/needs').set('X-Instar-Needs-Contract', contract).expect(200);
    return res.body.items.filter((item: NeedItem) => item.source === 'repos');
  };
  const id = 'need:repos:access';
  expect(await read('in-place-v1')).toEqual([expect.objectContaining({
    id, title: expect.stringContaining('garden'), why: "I don't know of any copy online, so this work could be lost if the computer fails. I need a GitHub login to make a private copy.",
    action: { kind: 'href', href: expect.stringMatching(/^#\/work\/sessions\?ask=.*garden/) },
  })]);
  const [item] = await read(NEEDS_CONTRACT_V2);
  expect(reminderRef(item)).toMatch(/^later:/);
  now += 86_400_000;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([expect.objectContaining({ id })]);
  // Distinct identifiers can have the same folder name.
  second.repos[0].repoId = 'c'.repeat(64);
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([expect.objectContaining({
    id, title: item.title, why: item.why, action: item.action,
  })]);
  second.repos[0].repoId = repo.repoId;
  const copy = second.repos.shift()!;
  second.needsPrivateAccess = false;
  expect(await read(NEEDS_CONTRACT_V2)).toHaveLength(1);
  second.hasGitHubLogin = undefined as unknown as boolean;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  second.hasGitHubLogin = true;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  second.source = 'replicated';
  second.repos.push({ ...copy, hasOffMachineRemote: true });
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  second.repos[0] = copy;
  second.hasGitHubLogin = false;
  second.needsPrivateAccess = true;
  first.repos.pop();
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  first.repos.push({ ...repo, machineId: first.machineId });
  second.source = 'live';
  const arbor = { ...repo, machineId: 'box-a', repoId: 'b'.repeat(64), displayPath: '~/arbor' };
  first.repos.push(arbor);
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([expect.objectContaining({
    id, title: 'Connect GitHub to back up “arbor” and 1 more',
    why: "I don't know of any copies online, so this work could be lost if the computer fails. I need a GitHub login to make private copies.",
    action: { kind: 'href', href: '#/work/sessions?ask=' + encodeURIComponent(
      'Help me connect GitHub so you can keep a private backup of “arbor”, “garden”. If you need a key, send me a secure link for it.') },
  })]);
  arbor.hasOffMachineRemote = true;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([expect.objectContaining({ id, title: 'Connect GitHub to back up “garden”' })]);
  first.repos.pop();
  answer.status = 500;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  answer.status = 200;
  // A fresh copy on the peer cannot cancel an overdue copy here.
  second.repos[0].pastGrace = false;
  second.needsPrivateAccess = false;
  const gardenOnly = [expect.objectContaining({
    id, title: 'Connect GitHub to back up “garden”',
    action: { kind: 'href', href: '#/work/sessions?ask=' + encodeURIComponent(
      'Help me connect GitHub so you can keep a private backup of “garden”. If you need a key, send me a secure link for it.') },
  })];
  expect(await read(NEEDS_CONTRACT_V2)).toEqual(gardenOnly);
  // The peer now needs access for another project whose remote is known here.
  first.repos.push(arbor);
  second.repos.push({ ...arbor, machineId: second.machineId, hasOffMachineRemote: false });
  second.needsPrivateAccess = true;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual(gardenOnly);
  first.repos.pop();
  second.repos.pop();
  second.needsPrivateAccess = false;
  second.repos[0].state = 'unknown';
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  second.repos[0].state = 'ok';
  second.repos[0].pastGrace = true;
  second.needsPrivateAccess = true;
  first.repos[0].hasOffMachineRemote = true;
  first.needsPrivateAccess = false;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  first.repos[0].hasOffMachineRemote = false;
  first.needsPrivateAccess = true;
  second.repos[0].hasOffMachineRemote = true;
  second.needsPrivateAccess = false;
  expect(await read('in-place-v1')).toEqual([]);
  machines.pop();
  first.repos[0].state = 'unknown';
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  first.repos[0].state = 'ok';
  first.repos[0].pastGrace = false;
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
  first.repos[0].pastGrace = true;
  first.repos[0].class = 'candidate';
  expect(await read(NEEDS_CONTRACT_V2)).toEqual([]);
});

describe('dispositions (§1, §2)', () => {
  it('every one of the 22 composer sources has a declared disposition; an unknown source is legacy', async () => {
    const { NEED_SOURCES } = await import(path.join(CONSOLE, 'needs-model.js'));
    const composer = ['attention', 'promises', ...NEED_SOURCES.map((s: { id: string }) => s.id)];
    expect(composer).toHaveLength(22);
    for (const id of composer) expect(Object.hasOwn(OWNER_NEEDS_SOURCE_DISPOSITIONS, id), id).toBe(true);
    expect(ownerNeedsSourceDisposition('a-source-added-next-year')).toBe('legacy');
    const provider = createOwnerNeedsSourceProvider(null);
    const item = { id: 'need:x', source: 'a-source-added-next-year', refs: [] } as unknown as NeedItem;
    expect(await provider(item, undefined, { row: {}, rows: [] })).toEqual({ legacy: true });
  });

  it('hides only proven kinds, from stored source facts; everything else is kept as today', async () => {
    const p = createOwnerNeedsSourceProvider(trustRuntime({ 'tr-coord': 'one-action', 'tr-policy': 'board-policy' }));
    const it = (source: string, id: string, refs: string[] = []) => ({ id, source, refs } as unknown as NeedItem);
    const ctx = (row: Record<string, unknown> = {}, rows: Array<{ row: Record<string, unknown>; source: string }> = []) => ({ row, rows });
    const confirmCard = { row: { key: 'need:work:wc_1', board: { serverOwned: true, covers: ['cos:waiting:telegram:1'], waitKind: 'confirm' } }, source: 'workBoard' };
    const answerCard = { row: { key: 'need:work:wc_2', board: { serverOwned: true, covers: ['cos:waiting:telegram:2'], waitKind: 'answer' } }, source: 'workBoard' };
    const cosConfirm = { row: { key: 'need:cos:waiting:telegram:1', waitKind: 'confirm' }, source: 'chief-of-staff' };
    const cosAnswer = { row: { key: 'need:cos:waiting:telegram:2', waitKind: 'answer' }, source: 'chief-of-staff' };
    // A card still saying confirm while the Chief of Staff's current record says answer (a lagging card).
    const laggingCard = { row: { key: 'need:work:wc_5', board: { serverOwned: true, covers: ['cos:waiting:telegram:2'], waitKind: 'confirm' } }, source: 'workBoard' };
    const hidden = [
      [it('repos', 'need:repos:x'), ctx()],
      [it('health', 'need:health:sessions-full'), ctx({ ownerAction: false })],
      [it('context', 'need:context:x'), ctx({ ownerAction: false })],
      [it('chief-of-staff', 'need:cos:paused'), ctx()],
      [it('chief-of-staff', 'need:cos:expiring'), ctx()],
      [it('workBoard', 'need:work:wc_3'), ctx({ ownerAction: false })],
      [it('trust-requests', 'need:trust:tr-coord', ['tr-coord']), ctx()],
    ] as const;
    for (const [item, c] of hidden) expect(await p(item, undefined, c), item.id).toBeUndefined();
    const kept = [
      // A "looks done and needs your OK" wait is the owner's sign-off: never hidden (needs-you-with-person-never-hidden).
      [it('chief-of-staff', 'need:cos:waiting:telegram:1'), ctx(cosConfirm.row)],
      [it('chief-of-staff', 'need:cos:waiting:telegram:1'), ctx(cosConfirm.row, [cosConfirm, confirmCard])],
      [it('workBoard', 'need:work:wc_1'), ctx(confirmCard.row, [cosConfirm, confirmCard])],
      // A with-person card is never hidden, even if a row also says ownerAction false.
      [it('workBoard', 'need:work:wc_6'), ctx({ ownerAction: false, board: { withPerson: true, serverOwned: true, waitKind: 'confirm', covers: ['cos:waiting:telegram:1'] } }, [cosConfirm])],
      [it('health', 'need:health:imessage'), ctx()],
      [it('context', 'need:context:y'), ctx()],
      [it('chief-of-staff', 'need:cos:waiting:telegram:2'), ctx(cosAnswer.row, [answerCard])],
      [it('chief-of-staff', 'need:cos:waiting:telegram:2'), ctx(cosAnswer.row, [confirmCard])], // a card never hides the current record
      [it('chief-of-staff', 'need:cos:waiting:telegram:9'), ctx({ key: 'need:cos:waiting:telegram:9' })], // no wait kind: unknown, kept
      [it('workBoard', 'need:work:wc_5'), ctx(laggingCard.row, [cosAnswer, laggingCard])], // lagging card: kept
      [it('workBoard', 'need:work:wc_1'), ctx(confirmCard.row, [confirmCard])], // Chief of Staff not in this read: kept
      [it('chief-of-staff', 'need:cos:parked:telegram:2'), ctx()],
      [it('workBoard', 'need:work:wc_2'), ctx(answerCard.row)],
      [it('workBoard', 'need:work:wc_4'), ctx({})],
      [it('trust-requests', 'need:trust:tr-policy', ['tr-policy']), ctx()], // no device request: kept as today
      [it('trust-requests', 'need:trust:tr-gone', ['tr-gone']), ctx()], // unreadable record: kept, never hidden
      [it('accounts', 'need:account:a::m'), ctx()],
      [it('merging', 'need:merging'), ctx()], // waits on the owner's PIN: kept as today (ruling 2026-11-30)
      [it('shipping-approvals', 'need:pr:3824'), ctx()],
      [it('attention', 'decision|pick a logo'), ctx()],
      [it('document-decisions', 'need:doc-decision:x'), ctx()],
    ] as const;
    for (const [item, c] of kept) expect(await p(item, undefined, c), item.id).toEqual({ legacy: true });
  });
});

describe('an ordinary agent: no trust path, no board service, no sign-in repair', () => {
  const ordinary = (): Record<string, NeedsSelfRead> => ({
    ...common,
    '/authorization-requests?status=pending': { status: 200, body: { requests: [{ id: 'ar-1', status: 'pending', headline: 'Let the agent publish the test page.', reason: 'The page is ready.' }] } },
    '/subscription-pool?scope=pool': { status: 200, body: { enabled: true, accounts: [{ id: 'solo', nickname: 'Solo', email: 'solo@x.io', framework: 'claude-code', status: 'active', loginCheck: 'missing',
      machineId: 'm_self', machineNickname: 'Laptop', identityDrifted: true, identityDrift: { actualAccountId: 'missing-local-login', repairState: 'owner-relogin-required', detectedAt: iso(-30) } }] } },
    '/subscription-relogin?scope=pool': { status: 200, body: { enabled: true, scope: 'pool', episodes: [], blockers: [],
      pool: { failed: [], blockersUnknown: [], episodesUnknown: [], configs: [{ machineId: 'm_self', mode: 'off' }] } } },
    '/work-board': { status: 200, body: lanes([card('wc_b473f0d3db7fa5ab', 'Tidy the example list')]) },
    '/trust/requests': { status: 200, body: { requests: [openTrust('tr-policy', 'board-policy')] } },
  });
  const bare = { ownerCardCandidate: createOwnerNeedsSourceProvider(null, () => null, () => null) };
  const real = ['approvals', 'accounts', 'workBoard', 'trust-requests', 'attention'];

  it('every real question of the unfiltered list is still there on both list formats', async () => {
    const off = await request(app(ordinary())).get('/needs').expect(200);
    expect(off.body.items.map((i: NeedItem) => i.source).sort()).toEqual([...real].sort());
    const v1 = await request(app(ordinary(), bare)).get('/needs').expect(200);
    expect(v1.text).toBe(off.text);
    const v2 = await request(app(ordinary(), bare)).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(v2.body).toMatchObject({ schemaVersion: 2, divertedCount: 0 });
    expect(v2.body.items.map((i: NeedItem) => [i.source, i.title]).sort()).toEqual(off.body.items.map((i: NeedItem) => [i.source, i.title]).sort());
  });

  it('a source that cannot be read is named, never read as nothing waiting', async () => {
    for (const broken of ['/authorization-requests?status=pending', '/subscription-pool?scope=pool', '/work-board', '/trust/requests']) {
      for (const contract of [undefined, 'in-place-v2']) {
        const r = request(app({ ...ordinary(), [broken]: { status: 500, body: null } }, bare)).get('/needs');
        const body = (await (contract ? r.set('X-Instar-Needs-Contract', contract) : r).expect(200)).body;
        expect(body.complete, broken).toBe(false);
        expect(body.couldNotCheck.length, broken).toBeGreaterThan(0);
      }
    }
  });
});

describe('schema 1 noise filter (§1)', () => {
  const plain = (): Record<string, NeedsSelfRead> => ({
    ...common,
    '/work-board': { status: 200, body: lanes([card('wc_b473f0d3db7fa5ab', 'Stop duplicate facts (EVO-001)')]) },
    '/trust/requests': { status: 200, body: { requests: [openTrust('tr-policy', 'board-policy')] } },
    '/chief-of-staff': { status: 200, body: { lease: { live: true, expiresAt: iso(60 * 24 * 5) }, projects: [{ conversationKey: 'telegram:142440', title: 'Real question project', lastVerdict: 'waiting-on-user' }] } },
  });

  it('with nothing hidden, the gated answer is byte-identical to the flag-off answer, with or without a v1 header', async () => {
    const off = await request(app(plain())).get('/needs').expect(200);
    for (const header of [undefined, 'in-place-v1']) {
      const r = request(gated(plain())).get('/needs');
      const on = await (header ? r.set('X-Instar-Needs-Contract', header) : r).expect(200);
      expect(on.text).toBe(off.text);
    }
    expect(JSON.parse(off.text).schemaVersion).toBe(1);
  });

  it('a merging stop that waits on the owner stays as today with its link; an agent-only stop never reaches the list', async () => {
    // Design Standards ruling 2026-11-30 (correcting the spec's §2 row): merging is legacy, not hidden.
    const watcherAt = (stops: unknown[]) => ({ ...common, '/green-pr-automerge': { status: 200, body: {
      lastTickAt: iso(-1), lastSuccessfulListAt: iso(-1), breaker: { open: false }, invariantOk: true,
      gate: { rollback: [{ by: 'x' }], rollbackStops: stops }, snapshot: { at: iso(-1), entries: [] }, episodes: [], armed: [], armedCount: 0, stuckRed: [] } } });
    for (const header of [undefined, 'in-place-v2']) {
      const r = request(gated(watcherAt([{ class: 'operator' }]))).get('/needs');
      const body = (await (header ? r.set('X-Instar-Needs-Contract', header) : r).expect(200)).body;
      const row = body.items.find((i: NeedItem) => i.source === 'merging');
      expect(row, String(header)).toBeTruthy();
      expect(row.action, String(header)).toMatchObject({ kind: 'href', href: '#/work/development' });
      if (header) expect(row).toMatchObject({ legacy: true });
      else expect(row).not.toHaveProperty('legacy');
      const agentOnly = request(gated(watcherAt([{ class: 'agent' }]))).get('/needs');
      const b2 = (await (header ? agentOnly.set('X-Instar-Needs-Contract', header) : agentOnly).expect(200)).body;
      expect(b2.items.some((i: NeedItem) => i.source === 'merging'), String(header)).toBe(false);
    }
  });

  it('never answers 426: a no-header owner read with the gate on gets schema 1', async () => {
    const r = await request(gated(noisy())).get('/mobile/needs');
    // The bearer stands in for the owner here; the device path shares the handler.
    expect(r.status).not.toBe(426);
    const n = await request(gated(noisy())).get('/needs').expect(200);
    expect(n.body.schemaVersion).toBe(1);
    expect(n.body).not.toHaveProperty('divertedCount');
  });

  it('removes proven non-asks and keeps every real or unsure ask with its link', async () => {
    const off = (await request(app(noisy())).get('/needs').expect(200)).body;
    const on = (await request(gated(noisy())).get('/needs').expect(200)).body;
    const ids = (b: { items: NeedItem[] }) => b.items.map((i) => i.id);
    // Today's list carries the noise...
    expect(ids(off)).toEqual(expect.arrayContaining(['need:cos:paused', 'need:cos:waiting:telegram:100', 'need:repos:no-remote:m_self', 'need:trust:tr-coord']));
    // ...the filtered list drops exactly it.
    expect(ids(on)).not.toEqual(expect.arrayContaining(['need:cos:paused']));
    for (const gone of ['need:cos:paused', 'need:repos:no-remote:m_self', 'need:trust:tr-coord', 'need:work:wc_2000000000000000']) {
      expect(ids(on), gone).not.toContain(gone);
    }
    // A "looks done and needs your OK" wait is the owner's sign-off, shown once with its card as today (needs-you-with-person-never-hidden).
    const kept = ['need:cos:waiting:telegram:100', 'need:cos:waiting:telegram:142440', 'need:work:wc_b473f0d3db7fa5ab', 'need:trust:tr-policy', 'decision|pick a logo'];
    for (const id of kept) expect(ids(on), id).toContain(id);
    // Each kept row is today's row, byte for byte (its words and its link).
    for (const id of kept) expect(on.items.find((i: NeedItem) => i.id === id)).toEqual(off.items.find((i: NeedItem) => i.id === id));
    expect(on.count).toBe(on.items.length);
    expect(on.items.every((i: NeedItem) => !('legacy' in i) && !('presentation' in i))).toBe(true);
  });

  it('a combined row is removed only when every row it merges is hidden', async () => {
    const over = noisy();
    // An attention item with the same words as the hidden lease row collapses into one row with it.
    over['/attention?scope=pool&status=OPEN'] = { status: 200, body: { items: [
      { id: 'att-1', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'decision', title: 'Your Chief of Staff is paused until you check in', updatedAt: iso(-5) },
    ] } };
    const off = (await request(app(over)).get('/needs').expect(200)).body;
    const on = (await request(gated(over)).get('/needs').expect(200)).body;
    const same = (b: { items: NeedItem[] }) => b.items.filter((i: NeedItem) => i.title === 'Your Chief of Staff is paused until you check in');
    // Today the two collapse into one row that takes the hidden lease row's link.
    expect(same(off)).toEqual([expect.objectContaining({ action: { kind: 'href', href: '#/work/chats?checkIn=1' } })]);
    // Filtered, the kept attention ask survives with its OWN destination, never the hidden row's.
    expect(same(on)).toEqual([expect.objectContaining({ source: 'attention', action: { kind: 'attention' } })]);
  });

  it('a wait card that lags the current Chief of Staff record, or a Chief of Staff read that failed, hides nothing', async () => {
    const over = noisy();
    // The Chief of Staff now records an answer wait for project 100; its card still mirrors the earlier confirm.
    over['/chief-of-staff'] = { status: 200, body: { lease: { live: true, expiresAt: iso(60 * 24 * 5) }, projects: [
      { conversationKey: 'telegram:100', title: 'Looks done project', lastVerdict: 'waiting-on-user', waitKind: 'answer' },
    ] } };
    const lagging = (await request(gated(over)).get('/needs').expect(200)).body;
    expect(lagging.items.map((i: NeedItem) => i.id)).toContain('need:cos:waiting:telegram:100');
    const v2lag = (await request(gated(over)).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200)).body;
    expect(v2lag.items.map((i: NeedItem) => i.id)).toContain('need:work:wc_1000000000000000');
    // The lagging card never stands in for the current ask: the Chief of Staff row keeps its conversation link.
    expect(v2lag.items.find((i: NeedItem) => i.id === 'need:cos:waiting:telegram:100')).toMatchObject({ legacy: true, action: { kind: 'href', href: '#/work/chats?c=telegram%3A100' } });
    over['/chief-of-staff'] = { status: 500, body: {} };
    const failed = (await request(gated(over)).get('/needs').expect(200)).body;
    expect(failed.items.map((i: NeedItem) => i.id)).toContain('need:work:wc_1000000000000000');
    expect(failed.couldNotCheck).toContain('the Chief of Staff');
  });

  it('a failed source never becomes a basis for hiding: its grace rows stay as today', async () => {
    const over = noisy();
    let now = NOW;
    const a = gated(over, { now: () => now });
    const first = (await request(a).get('/needs').expect(200)).body;
    expect(first.items.map((i: NeedItem) => i.id)).not.toContain('need:work:wc_1000000000000000');
    // The Chief of Staff read now fails: the wait card's confirm can no longer be checked against its current record.
    over['/chief-of-staff'] = { status: 500, body: {} };
    now += 30_000; // past the shared cache, inside the failed-source grace
    const second = (await request(a).get('/needs').expect(200)).body;
    expect(second.couldNotCheck).toContain('the Chief of Staff');
    expect(second.items.map((i: NeedItem) => i.id)).toContain('need:cos:waiting:telegram:100');
  });

  it('a source switched off after a good read is no basis for hiding (its earlier rows are not this read\'s)', async () => {
    const over = noisy();
    let now = NOW;
    const a = gated(over, { now: () => now });
    expect((await request(a).get('/needs').expect(200)).body.items.map((i: NeedItem) => i.id)).not.toContain('need:work:wc_1000000000000000');
    over['/chief-of-staff'] = { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
    now += 30_000;
    const off = (await request(a).get('/needs').expect(200)).body;
    expect(off.items.map((i: NeedItem) => i.id)).toContain('need:work:wc_1000000000000000');
  });

  it('a source switched off between two reads at the same clock is no basis for hiding', async () => {
    const over = noisy();
    const c = createNeedsComposer({ read: reader(over), consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW,
      ownerCardCandidate: createOwnerNeedsSourceProvider(noisyTrust) });
    expect((await c.owner(undefined, 'v1')).items.map((i) => i.id)).not.toContain('need:work:wc_1000000000000000');
    over['/chief-of-staff'] = { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
    expect((await c.owner(undefined, 'v1')).items.map((i) => i.id)).toContain('need:work:wc_1000000000000000');
  });

  it('two rows sharing a key are told apart: hiding one keeps the other, with its own words', async () => {
    const over = noisy();
    over['/work-board'] = { status: 200, body: lanes([
      card('wc_4000000000000000', 'Internal copy', { agentInternal: true, ownerAction: false }),
      card('wc_4000000000000000', 'The real ask on this card'),
    ]) };
    const on = (await request(gated(over)).get('/needs').expect(200)).body;
    expect(on.items.find((i: NeedItem) => i.id === 'need:work:wc_4000000000000000')).toMatchObject({ title: 'The real ask on this card', action: { kind: 'href', href: '#/work/board?card=wc_4000000000000000' } });
  });

  it('keeps schema 1 paging exactly as today: a title-only refresh does not stale a schema 1 cursor', async () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ id: `x${i}`, topicId: 1000 + i, status: 'OPEN', priority: 'HIGH', category: 'decision', title: `Decide ${i}`, updatedAt: iso(-i) }));
    const cards = [card('wc_3000000000000000', 'A card whose title changes')];
    const over = { ...common, '/attention?scope=pool&status=OPEN': { status: 200, body: { items: many } }, '/work-board': { status: 200, body: lanes(cards) } };
    let now = NOW;
    const a = gated(over, { now: () => now });
    const first = (await request(a).get('/needs').expect(200)).body;
    cards[0].title = 'The same card, renamed'; // the row's id and link are unchanged
    now += 20_000;
    expect((await request(a).get(`/needs?cursor=${first.continuation.nextCursor}`)).status).toBe(200);
  });
});

describe('in-place-v2 (§1, §3, appendix)', () => {
  const v2 = (a: express.Express, url = '/needs') => request(a).get(url).set('X-Instar-Needs-Contract', 'in-place-v2');

  it('sends schema 2 only to v2 clients with the gate on; legacy rows keep their link and say how to parse them', async () => {
    const off = (await v2(app(noisy())).expect(200)).body;
    expect(off.schemaVersion).toBe(1); // gate off: today's list for every client
    const b = (await v2(gated(noisy())).expect(200)).body;
    expect(b.schemaVersion).toBe(2);
    const ids = b.items.map((i: NeedItem) => i.id);
    for (const gone of ['need:cos:paused', 'need:repos:no-remote:m_self', 'need:trust:tr-coord', 'need:work:wc_2000000000000000']) expect(ids, gone).not.toContain(gone);
    // The "looks done and needs your OK" card is with the person: never hidden (needs-you-with-person-never-hidden).
    expect(b.items.find((i: NeedItem) => i.id === 'need:work:wc_1000000000000000')).toMatchObject({ legacy: true, action: { kind: 'href', href: '#/work/board?card=wc_1000000000000000' } });
    const evo = b.items.find((i: NeedItem) => i.id === 'need:work:wc_b473f0d3db7fa5ab');
    expect(evo).toMatchObject({ legacy: true, parser: NEEDS_LEGACY_PARSER, action: { kind: 'href', href: '#/work/board?card=wc_b473f0d3db7fa5ab' } });
    expect(b.divertedCount).toBeGreaterThanOrEqual(4);
  });

  it('a with-person confirm wait and its Chief of Staff row sharing one wait episode show once, through the card, in v1 and v2', async () => {
    const over = noisy();
    over['/chief-of-staff'] = { status: 200, body: { lease: { live: true, expiresAt: iso(60 * 24 * 5) }, projects: [
      { conversationKey: 'telegram:100', title: 'Looks done project', lastVerdict: 'waiting-on-user', waitKind: 'confirm', waitEpisode: 'c7d931034cdc1056' },
    ] } };
    over['/work-board'] = { status: 200, body: lanes([
      { ...waitCard('wc_1000000000000000', 'telegram:100', 'Looks done project looks done and needs your OK', 'confirm'), waitEpisode: 'c7d931034cdc1056' },
    ]) };
    const b = (await v2(gated(over)).expect(200)).body;
    const project = b.items.filter((i: NeedItem) => i.id === 'need:work:wc_1000000000000000' || i.id === 'need:cos:waiting:telegram:100');
    expect(project).toEqual([expect.objectContaining({ id: 'need:work:wc_1000000000000000', legacy: true })]);
    const v1 = (await request(gated(over)).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v1').expect(200)).body;
    const off = (await request(app(over)).get('/needs').expect(200)).body;
    const one = (x: { items: NeedItem[] }) => x.items.filter((i) => i.id === 'need:cos:waiting:telegram:100' || i.id === 'need:work:wc_1000000000000000');
    expect(one(v1)).toEqual(one(off));
    expect(one(v1)).toHaveLength(1);
  });

  it('a with-person card is never hidden on any contract, even when its row also says ownerAction false', async () => {
    const over = noisy();
    over['/work-board'] = { status: 200, body: lanes([
      { ...waitCard('wc_7000000000000000', 'telegram:100', 'Instar App looks done and needs your OK', 'confirm'), ownerAction: false },
    ]) };
    // Schema 2: the card's own row. Schema 1: today's combined row, which opens the card.
    const v2 = (await request(gated(over)).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200)).body;
    expect(v2.items.map((i: NeedItem) => i.id)).toContain('need:work:wc_7000000000000000');
    for (const header of [undefined, 'in-place-v1']) {
      const r = request(gated(over)).get('/needs');
      const body = (await (header ? r.set('X-Instar-Needs-Contract', header) : r).expect(200)).body;
      expect(body.items.find((i: NeedItem) => i.id === 'need:cos:waiting:telegram:100'), String(header)).toMatchObject({ card: { id: 'wc_7000000000000000' } });
    }
  });

  it('two kept-as-today rows of one source with the same words and link are one row with its count (as schema 1)', () => {
    const row = (id: string, extra: Partial<NeedItem> = {}) => ({ id, source: 'feedback', title: 'Feedback is waiting on one approval from you.', why: 'Approve which model sorts incoming reports.',
      legacy: true, action: { kind: 'href', href: '#/work/development?s=feedback' }, refs: [], ...extra } as unknown as NeedItem);
    const merged: string[] = [];
    const items = [row('need:feedback:replace:0'), row('need:feedback:replace:1'),
      row('need:feedback:other', { action: { kind: 'href', href: '#/elsewhere' } } as Partial<NeedItem>),
      row('need:x:admitted', { legacy: undefined } as Partial<NeedItem>), row('need:x:admitted2', { legacy: undefined } as Partial<NeedItem>),
      // Two approvals with the same words are two asks (different action keys): never folded.
      row('approval:a', { source: 'action-approvals', action: { kind: 'action-approval', purpose: 'p', actionKey: 'k1' } } as unknown as Partial<NeedItem>),
      row('approval:b', { source: 'action-approvals', action: { kind: 'action-approval', purpose: 'p', actionKey: 'k2' } } as unknown as Partial<NeedItem>),
      row('att:1', { source: 'attention', action: { kind: 'attention' }, askId: 'a1' } as unknown as Partial<NeedItem>),
      row('att:2', { source: 'attention', action: { kind: 'attention' }, askId: 'a2' } as unknown as Partial<NeedItem>)];
    foldRepeatedLegacyRows(items, (it) => merged.push(it.id));
    expect(items.map((i) => i.id)).toEqual(['need:feedback:replace:0', 'need:feedback:other', 'need:x:admitted', 'need:x:admitted2', 'approval:a', 'approval:b', 'att:1', 'att:2']);
    expect(items[0].why).toBe('2 of these · Approve which model sorts incoming reports.');
    expect(merged).toEqual(['need:feedback:replace:1']);
  });

  it('the two feedback model approvals are two Needs You rows with their own titles, and schema 1\'s client fold keeps both', async () => {
    const { NEED_SOURCES } = await import(path.join(CONSOLE, 'needs-model.js'));
    const { collapseRepeats } = await import(path.join(CONSOLE, 'home-model.js'));
    const src = NEED_SOURCES.find((x: { id: string }) => x.id === 'feedback');
    const pendingProposal = { ok: true, status: 200, data: { approveAction: 'create', status: 'awaiting-approval' } };
    const off = { ok: false, status: 503, reason: 'switched off on this agent' };
    const rows = src.rows({ readiness: pendingProposal, triageProposal: pendingProposal, execute: off, queue: off }, NOW);
    expect(rows.map((r: { main: string }) => r.main)).toEqual([
      'Feedback: approve the model that sorts incoming reports',
      'Feedback: approve the model that picks reports to fix']);
    expect(collapseRepeats(rows).rows).toHaveLength(2);
  });

  it('two rows with the same words and link but different details are two asks: never folded (the two feedback approvals)', () => {
    const row = (id: string, why: string) => ({ id, source: 'feedback', title: 'Feedback is waiting on one approval from you.', why,
      legacy: true, action: { kind: 'href', href: '#/work/development?s=feedback' }, refs: [] } as unknown as NeedItem);
    const merged: string[] = [];
    const items = [row('need:feedback:replace:0', 'Approve which model sorts incoming reports.'),
      row('need:feedback:replace:1', 'Approve which model decides which reports get fixed.')];
    foldRepeatedLegacyRows(items, (it) => merged.push(it.id));
    expect(items.map((i) => [i.id, i.why])).toEqual([
      ['need:feedback:replace:0', 'Approve which model sorts incoming reports.'],
      ['need:feedback:replace:1', 'Approve which model decides which reports get fixed.']]);
    expect(merged).toEqual([]);
  });

  it('an admitted instructions row names its reviewed template beside the two-key action', async () => {
    const b = await createNeedsComposer({ read: reader(noisy()), consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW,
      ownerCardCandidate: (item) => (item.source === 'attention' ? {
        responsibility: 'owner-required', ownerAction: 'physical', handoffs: [], presentation: 'update-instar-phone',
        actions: [{ kind: 'instructions', template: 'update-instar-phone' }], verifiesCurrentOwnerRequest: () => true,
      } : { legacy: true }) }).owner(undefined, 'v2');
    const row = b.items.find((i) => i.source === 'attention')!;
    expect(row).toMatchObject({ presentation: 'update-instar-phone', template: 'update-instar-phone', ownerAction: 'physical' });
    expect(Object.keys(row.action).sort()).toEqual(['kind', 'steps']);
  });

  it('a provider that cannot answer keeps the row as today and names its source as not checked', async () => {
    const b = await createNeedsComposer({ read: reader(noisy()), consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW,
      ownerCardCandidate: (item) => { if (item.source === 'trust-requests') throw new Error('trust store unreadable'); return { legacy: true }; } }).owner(undefined, 'v2');
    expect(b.items.filter((i) => i.source === 'trust-requests').every((i) => i.legacy === true)).toBe(true);
    expect(b.items.some((i) => i.source === 'trust-requests')).toBe(true);
    expect(b.complete).toBe(false);
    expect(b.couldNotCheck).toContain('changes waiting for approval');
  });

  it('the schema 2 digest covers an answer row\'s options', async () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ id: `x${i}`, topicId: 1000 + i, status: 'OPEN', priority: 'HIGH', category: 'decision', title: `Decide ${i}`, updatedAt: iso(-i) }));
    const options = ['A', 'B'];
    const titleHash = 'c'.repeat(64);
    const over = { ...common, '/attention?scope=pool&status=OPEN': { status: 200, body: { items: many } }, '/work-board': { status: 200, body: lanes([card('wc_ddb230fb7f79c504', 'Q')]) } };
    const a = gated(over, { ownerCardCandidate: (item) => (item.source === 'workBoard' ? {
      responsibility: 'owner-required', ownerAction: 'approve', handoffs: [], presentation: 'work-card-question',
      actions: [{ kind: 'answer', cardId: 'wc_ddb230fb7f79c504', questionId: 'wc:wc_ddb230fb7f79c504:q:r1', options: [...options], titleHash }],
      detail: { cardId: 'wc_ddb230fb7f79c504', cardTitle: 'Q', titleHash, question: 'Which?', cardRead: '/work-board/cards/wc_ddb230fb7f79c504' },
      verifiesCurrentOwnerRequest: () => true,
    } : { legacy: true }) });
    const first = (await v2(a).expect(200)).body;
    expect(first.items.some((i: NeedItem) => i.action.kind === 'answer') || first.continuation).toBeTruthy();
    expect((await v2(a, `/needs?cursor=${first.continuation.nextCursor}`)).status).toBe(200);
    options.push('C');
    expect((await v2(a, `/needs?cursor=${first.continuation.nextCursor}`)).status).toBe(409);
  });

  it('(c) a legacy attention row carries the raw attention item id as askId', async () => {
    const b = (await v2(gated(noisy())).expect(200)).body;
    const att = b.items.find((i: NeedItem) => i.source === 'attention');
    expect(att).toMatchObject({ legacy: true, askId: 'att-raw-17', action: { kind: 'attention' } });
    expect(b.items.filter((i: NeedItem) => i.source !== 'attention').every((i: NeedItem) => !('askId' in i))).toBe(true);
  });

  it('keeps a pending owner-approved action as a typed legacy row (schema 2 only)', async () => {
    const pending = [{ purpose: 'threadline-delete', actionKey: 'thread:abc', title: 'Delete the conversation with Dawn?', why: 'Asked by a session at 21:04.' }];
    const b = (await v2(gated(noisy(), { pendingActionApprovals: () => pending })).expect(200)).body;
    expect(b.items.find((i: NeedItem) => i.source === 'action-approvals')).toMatchObject({
      id: 'approval:threadline-delete:thread:abc', legacy: true, parser: 'legacy-v1', title: 'Delete the conversation with Dawn?',
      action: { kind: 'action-approval', purpose: 'threadline-delete', actionKey: 'thread:abc' },
    });
    expect(b.sources.find((s: { id: string }) => s.id === 'action-approvals')).toMatchObject({ state: 'ok' });
    const one = (await request(gated(noisy(), { pendingActionApprovals: () => pending })).get('/needs').expect(200)).body;
    expect(one.items.some((i: NeedItem) => i.source === 'action-approvals')).toBe(false);
    const offFeature = (await v2(gated(noisy(), { pendingActionApprovals: () => null })).expect(200)).body;
    expect(offFeature.sources.find((s: { id: string }) => s.id === 'action-approvals')).toMatchObject({ state: 'off' });
  });

  it('keeps the exact owner-approved action pair, however long, so the phone can sign it', async () => {
    // The registered purpose and the challenge route's own 512-character limit.
    const actionKey = `thread:${'k'.repeat(503)}`;
    expect(actionKey).toHaveLength(510);
    const pending = [{ purpose: 'thread-delete', actionKey, title: 'Delete it?', why: 'Asked now.' },
      { purpose: 'thread-delete', actionKey: `${actionKey}-2`, title: 'Delete the other?', why: 'Asked now.' }];
    const b = (await v2(gated(noisy(), { pendingActionApprovals: () => pending })).expect(200)).body;
    const rows = b.items.filter((i: NeedItem) => i.source === 'action-approvals');
    expect(rows.map((r: NeedItem) => r.action)).toEqual([
      { kind: 'action-approval', purpose: 'thread-delete', actionKey },
      { kind: 'action-approval', purpose: 'thread-delete', actionKey: `${actionKey}-2` },
    ]);
    expect((rows[1].action as { actionKey: string }).actionKey).toHaveLength(512);
    expect(rows[0].id).toBe(`approval:thread-delete:${actionKey}`);
  });

  it('(d) row ids are unique across the whole list', async () => {
    const over = noisy();
    // Two attention groups and every other source in one read.
    over['/attention?scope=pool&status=OPEN'] = { status: 200, body: { items: [
      { id: 'a1', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'decision', title: 'Pick a logo', updatedAt: iso(-5) },
      { id: 'a2', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'review', title: 'Pick a logo', updatedAt: iso(-4) },
    ] } };
    const pending = [{ purpose: 'p', actionKey: 'k', title: 'Approve one action', why: 'Asked now.' }];
    const b = (await v2(gated(over, { pendingActionApprovals: () => pending })).expect(200)).body;
    const ids = b.items.map((i: NeedItem) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(b.count).toBe(ids.length);
  });

  it('a cursor is bound to its contract, and the page digest covers the title', async () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ id: `x${i}`, topicId: 1000 + i, status: 'OPEN', priority: 'HIGH', category: 'decision', title: `Decide ${i}`, updatedAt: iso(-i) }));
    const cards = [card('wc_3000000000000000', 'A card whose title changes')];
    const over = { ...common, '/attention?scope=pool&status=OPEN': { status: 200, body: { items: many } }, '/work-board': { status: 200, body: lanes(cards) } };
    const a = gated(over);
    const v1First = (await request(a).get('/needs').expect(200)).body;
    const v2First = (await v2(a).expect(200)).body;
    expect(v2First.continuation.nextCursor).toBeTruthy();
    expect((await v2(a, `/needs?cursor=${v1First.continuation.nextCursor}`)).status).toBe(409);
    expect((await v2(a, `/needs?cursor=${v2First.continuation.nextCursor}`)).status).toBe(200);
    cards[0].title = 'The same card, renamed'; // same id and action, new words
    expect((await v2(a, `/needs?cursor=${v2First.continuation.nextCursor}`)).status).toBe(409);
  });
});

describe('the Apple app contract (appendix): typed detail through the gate', () => {
  const title = 'Stop duplicate and short-lived facts from filling the saved memory list (EVO-001) — a title well past the two hundred characters a schema 1 row keeps, with “quotes”, an ellipsis… and  two spaces, so nothing may trim, fold or cut it before the owner reads it';
  const question = 'Which layout should ship first?\n\nA keeps the list; B shows cards.  (Two spaces kept.)';
  const titleHash = createHash('sha256').update(title).digest('hex');
  const answerCandidate = (): OwnerNeedsCandidate => ({
    responsibility: 'owner-required', ownerAction: 'approve', handoffs: [], presentation: 'work-card-question',
    actions: [{ kind: 'answer', cardId: 'wc_ddb230fb7f79c504', questionId: 'wc:wc_ddb230fb7f79c504:q:r1', options: ['A', 'B'], titleHash }],
    detail: { cardId: 'wc_ddb230fb7f79c504', cardTitle: title, titleHash, question, cardRead: '/work-board/cards/wc_ddb230fb7f79c504' },
    verifiesCurrentOwnerRequest: (a) => a.kind === 'answer' && a.questionId === 'wc:wc_ddb230fb7f79c504:q:r1',
  });
  const headSha = 'a'.repeat(40);
  const prCandidate = (detail = true): OwnerNeedsCandidate => ({
    responsibility: 'owner-required', ownerAction: 'approve', handoffs: [], presentation: 'code-owner-approval',
    actions: [{ kind: 'approval', requestId: `pr:3824:${headSha}` }],
    ...(detail ? { detail: { pr: 3824, headSha, prTitle: 'Face ID approve route', prSummary: 'Adds the in-place approve route.', githubUrl: 'https://github.com/JKHeadley/instar/pull/3824/files', approveAvailable: true } } : {}),
    verifiesCurrentOwnerRequest: () => true,
  });
  const over = (): Record<string, NeedsSelfRead> => ({ ...common,
    '/work-board': { status: 200, body: lanes([card('wc_ddb230fb7f79c504', 'Real question')]) },
    '/green-pr-automerge': { status: 503, body: { error: 'off' } },
  });
  const run = (candidate: () => OwnerNeedsCandidate) => createNeedsComposer({ read: reader(over()), consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW,
    ownerCardCandidate: (item) => (item.source === 'workBoard' ? candidate() : { legacy: true }) }).owner(undefined, 'v2');

  it('(a) detail.cardTitle and question are byte-exact', async () => {
    const b = await run(answerCandidate);
    const row = b.items.find((i) => i.source === 'workBoard')!;
    expect(row).toMatchObject({ presentation: 'work-card-question', title: 'Answer a question about your project', action: { kind: 'answer', cardId: 'wc_ddb230fb7f79c504', options: ['A', 'B'], titleHash } });
    const detail = row.detail as Record<string, unknown>;
    expect(detail.cardTitle).toBe(title);
    expect(detail.question).toBe(question);
    expect(JSON.parse(JSON.stringify(b)).items.find((i: NeedItem) => i.source === 'workBoard').detail.cardTitle).toBe(title);
    expect(detail.cardRead).toBe('/work-board/cards/wc_ddb230fb7f79c504');
  });

  it('(b) the pull request fields travel inside detail; without them the row stays as today', async () => {
    const b = await run(() => prCandidate());
    const row = b.items.find((i) => i.source === 'workBoard')!;
    expect(row.detail).toEqual({ pr: 3824, headSha, prTitle: 'Face ID approve route', prSummary: 'Adds the in-place approve route.', githubUrl: 'https://github.com/JKHeadley/instar/pull/3824/files', approveAvailable: true });
    for (const k of ['pr', 'headSha', 'prTitle', 'githubUrl', 'approveAvailable']) expect(row).not.toHaveProperty(k);
    const bare = await run(() => prCandidate(false));
    expect(bare.items.find((i) => i.source === 'workBoard')).toMatchObject({ legacy: true, parser: 'legacy-v1', action: { kind: 'href' } });
  });
});

describe('ladder evidence: negotiated-owner-read (needsYou.ownerAdmission, Design Standards ruling 2026-11-30)', () => {
  const dirs: string[] = [];
  afterEach(() => {
    setFeatureEvidenceLog(null);
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/needs-owner-source-adapters.test.ts' });
  });
  const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'needs-ladder-')); dirs.push(d); return d; };
  const rows = (dir: string) => {
    const f = path.join(dir, 'logs/feature-evidence.jsonl');
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  };

  const replay = async (enabled = true): Promise<ReplayAnswer> => {
    const a = (enabled ? gated : app)(noisy(), { replayCandidate: createOwnerNeedsSourceProvider(noisyTrust) });
    return (await request(a).get('/needs/owner-admission/replay').expect(200)).body;
  };

  it('a complete replay records one counts-only sample matching both preservation metrics', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    const { summary } = await replay();
    // A HEAD reaches the same route, but its caller never sees the answer.
    await request(gated(noisy(), { replayCandidate: createOwnerNeedsSourceProvider(noisyTrust) })).head('/needs/owner-admission/replay').expect(200);
    const got = rows(dir);
    expect(got).toHaveLength(1);
    expect(got[0].context).toEqual({ rows: summary.rows, hiddenInV1: summary.hiddenInV1, hiddenInV2: summary.hiddenInV2 });
    const { entries } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../src/data/feature-ladders.json'), 'utf8'));
    const { rungs } = entries.find((entry: { id: string }) => entry.id === 'needsYou.ownerAdmission');
    for (const step of ['dev-agent-live', 'fleet']) {
      const metric = rungs[step].metrics.find((m: { id: string }) => m.id === 'owner-ask-preservation');
      expect(metric).toMatchObject({ direction: 'at-least', threshold: 1, windowDays: 7 });
      expect(got[0]).toMatchObject(metric.ref.where);
    }
  });

  it('a replay with the filter off records no preservation sample', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    expect((await replay(false)).flagOn).toBe(false);
    expect(rows(dir)).toEqual([]);
  });

  it('one incomplete projection prevents a preservation sample', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    const a = gated(noisy(), {
      replayCandidate: createOwnerNeedsSourceProvider(noisyTrust),
      pendingActionApprovals: () => { throw new Error('approval store unavailable'); },
    });
    const { body } = await request(a).get('/needs/owner-admission/replay').expect(200);
    expect(body.projections).toMatchObject({ today: { complete: true }, v1: { complete: true }, v2: { complete: false } });
    expect(rows(dir)).toEqual([]);
  });

  // Inject one fault at a time after composition. The live composer itself prevents hiding a waiting card.
  it('one unexplained absence or one hidden waiting card in either format prevents a preservation sample', async () => {
    const answer = await replay();
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    for (const key of ['unexplainedAbsentV1', 'unexplainedAbsentV2', 'withPersonHiddenV1', 'withPersonHiddenV2'] as const) {
      const bad = structuredClone(answer);
      bad.summary[key] = 1;
      recordOwnerAskPreservation(bad);
      expect(rows(dir), key).toEqual([]);
    }
  });

  it('a failed evidence append leaves the successful replay answer unchanged', async () => {
    const expected = await replay();
    const append = vi.spyOn(featureEvidence, 'record').mockImplementation(() => { throw new Error('disk full'); });
    try {
      expect(await replay()).toEqual(expected);
      expect(append).toHaveBeenCalledOnce();
    } finally {
      append.mockRestore();
    }
  });

  it('each in-place-v2 owner read the gate serves as schema 2 records one row, matching the ladder metric', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    const a = gated(noisy());
    await request(a).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    await request(a).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    const got = rows(dir);
    expect(got).toHaveLength(2);
    // The exact `where` of the ladder's metric in src/data/feature-ladders.json.
    const ladders = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../src/data/feature-ladders.json'), 'utf8'));
    const find = (o: unknown): Record<string, unknown> | null => {
      if (Array.isArray(o)) { for (const x of o) { const r = find(x); if (r) return r; } return null; }
      if (o && typeof o === 'object') {
        const r = o as Record<string, unknown>;
        if (r.id === 'needsYou.ownerAdmission') return r;
        for (const v of Object.values(r)) { const f = find(v); if (f) return f; }
      }
      return null;
    };
    const metric = (find(ladders)!.rungs as any)['dev-agent-live'].metrics.find((m: { id: string }) => m.id === 'negotiated-owner-read');
    for (const row of got) {
      for (const [k, v] of Object.entries(metric.ref.where)) expect(row[k], k).toBe(v);
      expect(row.context).toMatchObject({ schemaVersion: 2, start: 0 });
    }
  });

  it('the canary\'s own schema 2 trip is not a sample', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    const canary: NeedsCanary = new NeedsCanary({ gateOn: true, notice: () => {}, read: async (p, contract) => {
      const get = request(a).get(p);
      const r = await (contract === 'v2' ? get.set('X-Instar-Needs-Contract', NEEDS_CONTRACT_V2) : get);
      return { status: r.status, body: r.body };
    } });
    const a = gated(noisy(), { canary } as never);
    expect(await canary.tick()).toBe(true);
    expect(rows(dir)).toEqual([]);
    await request(a).get('/needs').set('X-Instar-Needs-Contract', NEEDS_CONTRACT_V2).expect(200);
    await vi.waitFor(() => expect(rows(dir)).toHaveLength(1));
  });

  it('a schema 1 read, a gate-off read and a team member\'s in-place-v2 read record nothing', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    await request(gated(noisy())).get('/needs').expect(200);
    await request(gated(noisy())).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v1').expect(200);
    await request(app(noisy())).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    // A team member's phone, against the gated handler: never the owner, so schema 1 and no sample.
    const team = express();
    team.use((req, _res, next) => {
      Object.assign(req, { instarPrincipal: { kind: 'device', deviceId: 'd-team' }, instarDevicePerson: { ok: true, userId: 'u-team', name: 'P', telegramUserId: null, role: 'team', tier: 'member' } });
      next();
    });
    mountNeedsRoutes(team, { read: reader(noisy()), bearerOk: () => false, boardFor: async () => ({ status: 200, body: lanes([]) }), consoleDir: CONSOLE,
      agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW, ownerCardCandidate: createOwnerNeedsSourceProvider(noisyTrust) } as never);
    const t = (await request(team).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200)).body;
    expect(t.viewer.role).toBe('member');
    expect(t.schemaVersion).not.toBe(2);
    expect(rows(dir)).toHaveLength(0);
  });

  it('a reader that goes away before the list is sent records nothing', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    let release!: () => void;
    let entered!: () => void;
    const reached = new Promise<void>((r) => { entered = r; });
    const gate = new Promise<void>((r) => { release = r; });
    const base = reader(noisy());
    const slow = async (p: string) => { if (p.startsWith('/attention')) { entered(); await gate; } return base(p); };
    const a = express();
    mountNeedsRoutes(a, { read: slow, bearerOk: () => true, boardFor: () => { throw new Error('unexpected team read'); }, consoleDir: CONSOLE,
      agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW, ownerCardCandidate: createOwnerNeedsSourceProvider(noisyTrust) });
    const server = a.listen(0);
    try {
      const port = (server.address() as { port: number }).port;
      const closed = new Promise<void>((r) => a.once('needs-test-closed', r));
      server.once('connection', (sock) => sock.once('close', () => a.emit('needs-test-closed')));
      const req = http.get({ port, path: '/needs', headers: { 'X-Instar-Needs-Contract': 'in-place-v2' } });
      req.on('error', () => { /* aborted on purpose */ });
      await reached;
      req.destroy();
      await closed;
      release();
      await new Promise((r) => setTimeout(r, 100));
      expect(rows(dir)).toHaveLength(0);
    } finally {
      release();
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it('only a delivered schema 2 body counts: a HEAD, a 304 and a refused cursor record nothing; each served page records one', async () => {
    const dir = tmp();
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm_self', instarVersion: '0' }));
    const many = Array.from({ length: 150 }, (_, i) => ({ id: `x${i}`, topicId: 1000 + i, status: 'OPEN', priority: 'HIGH', category: 'decision', title: `Decide ${i}`, updatedAt: iso(-i) }));
    const a = gated({ ...common, '/attention?scope=pool&status=OPEN': { status: 200, body: { items: many } } });
    const v2 = (url = '/needs') => request(a).get(url).set('X-Instar-Needs-Contract', 'in-place-v2');
    const first = await v2().expect(200);
    expect(rows(dir)).toHaveLength(1);
    await request(a).head('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(rows(dir)).toHaveLength(1);
    expect(first.headers.etag).toBeTruthy();
    await v2().set('If-None-Match', first.headers.etag).expect(304);
    expect(rows(dir)).toHaveLength(1);
    await v2('/needs?cursor=' + 'A'.repeat(48)).expect(409);
    expect(rows(dir)).toHaveLength(1);
    await v2(`/needs?cursor=${first.body.continuation.nextCursor}`).expect(200);
    const got = rows(dir);
    expect(got).toHaveLength(2);
    expect(got[1].context.start).toBeGreaterThan(0);
  });
});

describe('the canary with the gate on (rule 43)', () => {
  /** The canary's own reads travel the mounted route, exactly as the server's loopback read does. */
  const wired = (opts: { gate?: boolean; lose?: NeedsContract } = {}) => {
    const trips: { contract: NeedsContract; body: { schemaVersion: number; count: number; items: NeedItem[] } }[] = [];
    const notices: string[] = [];
    const canary: NeedsCanary = new NeedsCanary({ gateOn: opts.gate !== false, notice: (w) => notices.push(w), read: async (p, contract) => {
      const get = request(a).get(p);
      const r = await (contract === 'v2' ? get.set('X-Instar-Needs-Contract', NEEDS_CONTRACT_V2) : get);
      trips.push({ contract, body: r.body });
      return opts.lose === contract ? { status: 200, body: { ...r.body, items: r.body.items.filter((i: NeedItem) => i.source !== 'canary') } } : { status: r.status, body: r.body };
    } });
    const a = opts.gate === false ? app(noisy(), { canary } as never) : gated(noisy(), { canary } as never);
    return { a, canary, trips, notices };
  };

  it('makes the trip in both list formats, and leaves the real list as it was', async () => {
    const w = wired();
    const before = { v1: (await request(w.a).get('/needs')).body, v2: (await request(w.a).get('/needs').set('X-Instar-Needs-Contract', NEEDS_CONTRACT_V2)).body };
    expect(await w.canary.tick()).toBe(true);
    expect(w.trips.map((t) => [t.contract, t.body.schemaVersion])).toEqual([['v1', 1], ['v2', 2]]);
    const [v1, v2] = w.trips.map((t) => t.body.items.find((i) => i.source === 'canary')!);
    expect(v1).not.toHaveProperty('legacy');
    expect(v2).toMatchObject({ legacy: true, parser: NEEDS_LEGACY_PARSER, action: { kind: 'href' } });
    expect(w.trips[0].body.count).toBe(before.v1.count + 1);
    expect(w.trips[1].body.count).toBe(before.v2.count + 1);
    expect((await request(w.a).get('/needs')).body.items).toEqual(before.v1.items);
    expect((await request(w.a).get('/needs').set('X-Instar-Needs-Contract', NEEDS_CONTRACT_V2)).body.items).toEqual(before.v2.items);
    // A nonce that is not the live one adds nothing, in either format.
    for (const h of ['in-place-v1', NEEDS_CONTRACT_V2]) {
      const guessed = await request(w.a).get('/needs?canary=cguess').set('X-Instar-Needs-Contract', h).expect(200);
      expect(guessed.body.items.some((i: NeedItem) => i.source === 'canary')).toBe(false);
    }
    expect((await request(w.a).get('/needs/canary').expect(200)).body).toMatchObject({ consecutiveMisses: 0, noticeRaised: false });
  });

  it.each([['v1', 'the synthetic need did not come back in the list'], ['v2', 'in the newer list format, the synthetic need did not come back in the list']] as const)(
    'a need lost in %s alone is a miss, and two in a row raise one notice', async (lose, why) => {
      const w = wired({ lose });
      for (let i = 0; i < 3; i++) expect(await w.canary.tick()).toBe(false);
      expect(w.notices).toEqual([why]);
    });

  /** A read that brings the synthetic need back every time, in an answer the case shapes. */
  const answering = (shape: (contract: NeedsContract, row: NeedItem | null) => Record<string, unknown>) => {
    const canary: NeedsCanary = new NeedsCanary({ gateOn: true, notice: () => {}, read: async (p, contract) =>
      ({ status: 200, body: shape(contract, canary.synthetic(new URL(`http://x${p}`).searchParams.get('canary'))) }) });
    return canary;
  };

  it.each([
    [1, 'in the newer list format, the read answered in the wrong format'],
    [2, 'the read answered in the wrong format'],
  ])('schema %i for both trips is a miss: each trip must get its own format', async (schemaVersion, why) => {
    const canary = answering((_c, row) => ({ schemaVersion, count: 1, items: [row] }));
    expect(await canary.tick()).toBe(false);
    expect(canary.status().lastMiss).toBe(why);
  });

  it.each([
    ['fewer than the rows', { count: 1 }, false], ['more than the rows of a whole list', { count: 3 }, false], ['not a whole number', { count: 2.5, truncated: true }, false],
    ['missing', { count: undefined }, false], ['the rows', { count: 2 }, true], ['more, on a list cut to one page', { count: 3, truncated: true }, true],
  ] as const)('a count that is %s: %o', async (_name, extra, ok) => {
    const canary = answering((c, row) => ({ schemaVersion: c === 'v2' ? 2 : 1, items: [{ id: 'other' }, row], ...extra }));
    expect(await canary.tick()).toBe(ok);
    if (!ok) expect(canary.status().lastMiss).toBe('the count does not match the list; in the newer list format, the count does not match the list');
  });

  it('a miss in the first format does not stop the second from being tried', async () => {
    const w = wired({ lose: 'v1' });
    expect(await w.canary.tick()).toBe(false);
    expect(w.trips.map((t) => t.contract)).toEqual(['v1', 'v2']);
  });

  it('with the gate off only today\'s format is checked', async () => {
    const w = wired({ gate: false });
    expect(await w.canary.tick()).toBe(true);
    expect(w.trips.map((t) => t.contract)).toEqual(['v1']);
  });
});

describe('the schema 1 shared cache holds only principal-independent hidden verdicts (Design Standards ruling 2026-11-30)', () => {
  it('schema 1 composes once for every owner reader and never shows the provider a request; schema 2 composes per request with it', async () => {
    const seen: Array<'none' | 'request'> = [];
    const base = createOwnerNeedsSourceProvider(noisyTrust);
    const spy: NeedsDeps['ownerCardCandidate'] = (item, req, ctx) => { seen.push(req ? 'request' : 'none'); return base(item, req, ctx); };
    const a = app(noisy(), { ownerCardCandidate: spy });
    await request(a).get('/needs').expect(200);
    const afterFirst = seen.length;
    expect(afterFirst).toBeGreaterThan(0);
    await request(a).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v1').expect(200); // served from the shared cache
    expect(seen.length).toBe(afterFirst);
    expect(seen.every((r) => r === 'none')).toBe(true);
    await request(a).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(seen.slice(afterFirst)).toContain('request');
  });
});
