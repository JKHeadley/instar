import fs from 'node:fs';
import { boardJson } from '../../src/core/workBoardViews.js';
import { resolveWorkBoardSettings, WorkBoardService } from '../../src/core/WorkBoardService.js';
import { describe, it, expect } from 'vitest';
import express from 'express';
import * as work from '../../src/server/workProjectsRoutes.js';
import type { MomentumUnionRead } from '../../src/core/ProjectMomentumUnion.js';
import request from 'supertest';
import { metricsProjects, settlementOptions, composeProjects, projectState, mountProjectsRoutes, readRegistryTopics, UNTRACKED_UNKNOWN_WORDS, UNTRACKED_WHY, type RegistryTopicSources, PROJECT_STATE_WORDS, PROJECTS_MAX_CARDS_PER_PROJECT, WAIT_FACET_WORDS, type CosProjectRow, type ProjectRow } from '../../src/server/workProjectsRoutes.js';

const proj = (over: Partial<CosProjectRow> = {}): CosProjectRow => ({
  conversationKey: 'telegram:107', title: 'Hill Walk', goal: 'Find a route through the hills.', lastVerdict: 'moving', lastCheckAt: '2026-11-16T08:30:50.653Z', parked: false,
  doneDefinition: [{ id: 'a', text: 'Pairs end to end' }, { id: 'b', text: 'On a Play testing track' }], doneItems: { a: 'pass', b: 'unknown' }, ...over,
});
const board = (cards: Array<Record<string, unknown>>, lane = 'waiting-on-you') => ({ status: 200, body: { lanes: [{ lane, cards }, { lane: 'archived', cards: [{ id: 'wc_arch', title: 'old', projectKey: 'telegram:107' }] }] } });

describe('the explanation on an open project row', () => {
  const now = Date.parse('2032-02-11T12:00:00Z');
  const at = new Date(now - 1000).toISOString();
  const ctx = { here: true, tickMs: 1, now, timeZone: 'UTC' };
  const conversationKey = 'telegram:42';
  const project = (fields: Partial<CosProjectRow> = {}) => proj({ conversationKey, lastVerdict: 'stalled', lastCheckAt: at, ...fields });
  const row = (r: CosProjectRow) => composeProjects([r], null, ctx).projects[0];
  const record = (recordType: string, body: object, logical = 1, writerRole = 'server') => ({
    origin: 'garden', data: { conversationKey, recordType, writerRole, body: { conversationKey, ...body }, hlc: { physical: now, logical, node: 'garden' } },
  });
  const episode = record('stop-record', { episodeKey: 'pots', lastTurnEndMs: now - 800, closedAtMs: null });
  const wake = (state: string, attempt = 1, episodeKey = 'pots') => record('wake-intent', {
    id: 'try' + attempt, episodeKey, attempt, state, reason: 'capacity', refusedAt: now - 500,
  }, attempt);
  it('keeps an unattributed pause ahead of an offline computer and dates a copied pause in the past', () => {
    const p = composeProjects(null, null, ctx, { topics: [{ conversationKey, title: 'Planters', paused: { at } }], couldNotCheck: [] }).projects[0];
    expect(p.stateWords).toMatch(/^Paused since /);
    expect(work.projectStopCause(p, undefined, ctx, undefined, true)).toBeUndefined();
    expect(work.projectStopCause(p, undefined, ctx, undefined, true, now - 5000)).toMatch(/^Last known .*This project was paused\.$/);
  });
  it('dates only the last outstanding agent item and never borrows the next check date', () => {
    const owner = project({ lastVerdict: 'waiting-on-user' });
    expect(work.projectStopCause(row(owner), owner, ctx)).toBeUndefined();
    const r = project({ lastVerdict: 'moving', agentWait: { itemId: 'pot', until: '2032-02-14T02:00:00Z', reason: 'Paint must dry.' },
      nextCheckAt: at, doneDefinition: [{ id: 'pot', kind: 'judgment', text: 'Inspect glaze' }], doneItems: {} });
    const local = { ...ctx, timeZone: 'America/Los_Angeles' };
    const moving = composeProjects([r], null, local).projects[0];
    expect(moving.stateWords).toBe('Waiting on us until Feb 13: Paint must dry.');
    expect(work.projectStopCause(moving, r, local)).toBeUndefined();
    r.lastVerdict = 'stalled';
    expect(work.projectStopCause(row(r), r, local)).toBe('Waiting on us until February 13.');
    r.doneDefinition.push({ id: 'tray', kind: 'deterministic', text: 'Choose tray' });
    expect(work.projectStopCause(row(r), r, ctx, () => [])).toBe('No reason recorded.');
  });
  it('keeps current wait words and report reasons without hiding a later decline behind old news', () => {
    for (const lastWaitFacet of ['all-held', 'fix-in-progress', 'owner'] as const) {
      const r = project({ lastVerdict: 'moving', lastWaitFacet });
      expect(row(r).stateWords).toBe(WAIT_FACET_WORDS[lastWaitFacet]);
      expect(work.projectStopCause(row(r), r, ctx, () => [episode, wake('declined')])).toBeUndefined();
    }
    const generic = composeProjects(null, null, ctx, { topics: [{ conversationKey, title: 'Planters', lastMessageAt: at }], couldNotCheck: [] }).projects[0];
    expect(generic.why).toBe(UNTRACKED_WHY);
    expect(work.projectStopCause(generic, undefined, ctx, () => [episode, wake('declined')])).toBe('The last request to resume work was declined.');
    const r = project({ lastReport: { at, verdict: 'stalled', note: 'The kiln needs repair.' } });
    expect(work.projectStopCause(row(r), r, ctx)).toBeUndefined();
    r.lastReport!.at = new Date(now - 5000).toISOString();
    expect(work.projectStopCause(row(r), r, ctx, () => [episode, wake('declined')])).toBe('The last request to resume work was declined.');
  });
  it('requires a recorded failed check that has not been superseded by progress', () => {
    const r = project({ lastCheckUnreadable: true });
    expect(work.projectStopCause(row(r), r, ctx, () => [episode, wake('declined')])).toBe('I couldn’t read the evidence for the last check.');
    r.lastProgressAt = new Date(now).toISOString();
    expect(work.projectStopCause(row(r), r, ctx, () => [])).toBe('No reason recorded.');
  });
  it('only describes the latest server decline in the open episode and never changes Moving', () => {
    const r = project({ lastVerdict: 'moving' });
    const p = row(r);
    const declined = wake('declined');
    expect(work.projectStopCause(p, r, ctx, () => [episode, declined])).toBe('The last request to resume work was declined.');
    expect(p.state).toBe('moving');
    for (const state of ['sent', 'uncertain', 'minted', 'refused'])
      expect(work.projectStopCause(p, r, ctx, () => [episode, declined, wake(state, 2)])).toBeUndefined();
    for (const entries of [[], [episode, wake('declined', 1, 'older')], [episode, { ...declined, data: { ...declined.data, writerRole: 'project-session' } }],
      [episode, declined, record('stop-record', { episodeKey: 'pots', closedAtMs: now }, 4)]])
      expect(work.projectStopCause(p, r, ctx, () => entries)).toBeUndefined();
    expect(work.projectStopCause(p, { ...r, lastProgressAt: new Date(now).toISOString() }, ctx, () => [episode, declined])).toBeUndefined();
    expect(work.projectStopCause({ ...p, state: 'done' }, r, ctx, () => [episode, declined])).toBeUndefined();
  });
  it('reads once for unresolved rows and never for excluded or already explained rows', async () => {
    const app = express(), router = express.Router();
    app.use((req, _res, next) => {
      if (req.get('x-member')) Object.assign(req, { instarDevicePerson: { ok: true, role: 'team', tier: 'member', userId: 'visitor' } });
      next();
    });
    app.use(router);
    let calls = 0, allowed = false, complete = false, resolved = false;
    let throws = false, empty = false;
    const momentum = () => {
      calls++;
      if (throws) throw new Error('Unreadable');
      return { complete, entries: empty ? [] : [episode, wake('declined')] };
    };
    const route = mountProjectsRoutes(router, {
      now: () => now, bearerOk: req => !req.get('x-member'), boardFor: () => null, mayNameTopic: () => allowed,
      projects: () => [project({ lastCheckUnreadable: resolved }), project({ conversationKey: 'telegram:43',
        lastVerdict: resolved ? 'waiting-on-user' : 'moving' })],
      momentum, appsFor: () => { if (complete || throws) work.readListMomentum(momentum); return null; },
    });
    const read = async () => {
      route.invalidate();
      return (await request(app).get('/work/projects').expect(200)).body.projects;
    };
    expect((await read())[0].stopCause).toBe('I couldn’t check the reason.');
    allowed = true;
    resolved = true;
    await read();
    expect(calls).toBe(0);
    resolved = false;
    route.invalidate();
    const member = await request(app).get('/mobile/work/projects').set('x-member', '1').expect(200);
    expect(member.body.projects).toEqual([]);
    expect(calls).toBe(0);
    expect((await read())[0].stopCause).toBe('I couldn’t check the reason.');
    expect(calls).toBe(1);
    throws = true;
    expect((await read())[0].stopCause).toBe('I couldn’t check the reason.');
    expect(calls).toBe(2);
    throws = false;
    complete = true;
    empty = true;
    expect((await read())[0].stopCause).toBe('No reason recorded.');
    expect(calls).toBe(3);
    empty = false;
    const rows = await read();
    expect(calls).toBe(4);
    expect(rows[0].stopCause).toBe('The last request to resume work was declined.');
    expect(rows[1].stopCause).toBeUndefined();
  });
  it('requires the active owner and its observed offline capacity even when the journal cannot be read', async () => {
    const app = express(), router = express.Router();
    app.use(router);
    let seen: string | undefined = at;
    const route = mountProjectsRoutes(router, {
      now: () => now, bearerOk: () => true, boardFor: () => null, projects: () => [project({ lastCheckUnreadable: true })],
      momentum: () => { throw new Error('Unreadable'); },
      sessionOwner: sessionKey => ({ sessionKey, ownershipEpoch: 2, status: 'active', ownerMachineId: 'shed' }),
      capacity: machineId => ({ machineId, online: false, routerReceivedAt: seen }),
    });
    const read = async () => (await request(app).get('/work/projects').expect(200)).body.projects[0].stopCause;
    expect(await read()).toBe('I can’t reach the computer running this project.');
    seen = undefined;
    route.invalidate();
    expect(await read()).toBe('I couldn’t read the evidence for the last check.');
  });
});

describe('progress journal for the projects list', () => {
  it('shares even an incomplete read across rows, isolates readers and drops it on invalidation', async () => {
    const app = express();
    const router = express.Router();
    app.use(router);
    let calls = 0;
    const read = (): MomentumUnionRead => ({ entries: [], complete: ++calls > 1 });
    const other = (): MomentumUnionRead => ({ entries: [], complete: true });
    const seen: MomentumUnionRead[] = [];
    const separate: MomentumUnionRead[] = [];
    const load = 'readListMomentum' in work ? work.readListMomentum as (fn: typeof read) => MomentumUnionRead : (fn: typeof read) => fn();
    const route = mountProjectsRoutes(router, {
      projects: () => [proj({ conversationKey: 'telegram:21' }), proj({ conversationKey: 'telegram:22' })],
      boardFor: () => board([]), bearerOk: () => true,
      appsFor: () => { seen.push(load(read)); separate.push(load(other)); return null; },
    });
    await request(app).get('/work/projects').expect(200);
    expect(calls).toBe(1);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBe(seen[0]);
    expect(seen[0].complete).toBe(false);
    expect(separate[0]).not.toBe(seen[0]);
    expect(separate[1]).toBe(separate[0]);
    route.invalidate();
    await request(app).get('/work/projects').expect(200);
    expect(calls).toBe(2);
    expect(seen[2].complete).toBe(true);
    expect(load(read)).not.toBe(load(read));
    expect(calls).toBe(4);
  });
});

describe('an app that sends back the ETag of its last projects list', () => {
  type Summary = { headline: string; counts: Array<{ label: string; value: number }>; asOf?: string };
  const summary = (over: Partial<Summary> = {}): Summary => ({ headline: 'Three beds planted', counts: [{ label: 'Planted', value: 3 }], asOf: '2031-01-01T08:00:00.000Z', ...over });
  function list(first: Summary | null) {
    let now: Summary | null = first;
    const app = express();
    const router = express.Router();
    app.use((req, _res, next) => { if (req.get('x-member')) (req as never as { instarDevicePerson: unknown }).instarDevicePerson = { ok: true, role: 'team', tier: 'member', userId: 'p-1' }; next(); });
    app.use(router);
    const route = mountProjectsRoutes(router, {
      projects: () => [proj()], boardFor: () => board([]), bearerOk: (req) => !req.get('x-member'), inboxOwner: () => true,
      appsFor: () => ({ apps: [{ appRef: 'custom:garden', title: 'Garden', summary: now }], offers: [], answers: [], addable: [] }),
    });
    const read = (tag?: string, headers: Record<string, string> = {}, path = '/mobile/work/projects') =>
      request(app).get(path).set({ ...headers, ...(tag ? { 'If-None-Match': tag } : {}) });
    return { read, change: (next: Summary | null) => { now = next; route.invalidate(); } };
  }
  const later = '2031-01-01T08:01:00.000Z';

  it.each(['/mobile/work/projects', '/work/projects'])('%s is not sent again when only the time of an app summary is new', async (path) => {
    const { read, change } = list(summary());
    const first = await read(undefined, {}, path).expect(200);
    change(summary({ asOf: later }));
    const again = await read(first.headers.etag, {}, path);
    expect(again.status).toBe(304);
    // Without the ETag the whole list comes as before, with the new time in it.
    const whole = await read(undefined, {}, path).expect(200);
    expect(whole.body.projects[0].apps[0].summary).toEqual(summary({ asOf: later }));
  });

  it.each<[string, Summary | null, Summary | null]>([
    ['another headline', summary(), summary({ asOf: later, headline: 'Four beds planted' })],
    ['another count', summary(), summary({ asOf: later, counts: [{ label: 'Planted', value: 4 }] })],
    ['the next hour', summary(), summary({ asOf: '2031-01-01T09:00:00.000Z' })],
    ['a time that appears', summary({ asOf: undefined }), summary()],
    ['a time that goes', summary(), summary({ asOf: undefined })],
    ['a summary that can no longer be read', summary(), null],
  ])('sends the whole list for %s', async (_name, before, after) => {
    const { read, change } = list(before);
    const first = await read().expect(200);
    change(after);
    const next = await read(first.headers.etag);
    expect(next.status).toBe(200);
    expect(next.body.projects[0].apps[0].summary).toEqual(after === null ? null : JSON.parse(JSON.stringify(after)));
  });

  it('never shares an ETag between readers with different rights', async () => {
    const route = list(summary());
    // The choices of the inbox come at this address for the signed-in owner.
    const read = (tag?: string, headers: Record<string, string> = {}) => route.read(tag, headers, '/work/projects');
    const inbox = { 'X-Instar-Inbox': '1' };
    const plain = (await read().expect(200)).headers.etag;
    expect((await read(plain, inbox)).status).toBe(200);
    const withChoices = await read(undefined, inbox).expect(200);
    expect(withChoices.body.settlements).toBeDefined();
    expect((await read(withChoices.headers.etag)).status).toBe(200);
    const member = await read(plain, { 'x-member': '1' });
    expect(member.status).toBe(200);
    expect(member.body).toMatchObject({ viewer: { role: 'member' }, projects: [] });
    expect((await read(member.headers.etag)).status).toBe(200);
  });
});

describe('projectState', () => {
  it('maps every Chief of Staff verdict to one plain state', () => {
    expect(projectState({ lastVerdict: 'done-verified', parked: false })).toBe('done');
    expect(projectState({ lastVerdict: 'claims-done', parked: false })).toBe('claims-done');
    expect(projectState({ lastVerdict: 'waiting-on-user', parked: false })).toBe('waiting-on-you');
    expect(projectState({ lastVerdict: 'moving', parked: false })).toBe('moving');
    expect(projectState({ lastVerdict: 'moving-under-existing-owner', parked: false })).toBe('moving');
    expect(projectState({ lastVerdict: 'stalled', parked: false })).toBe('stalled');
    expect(projectState({ lastVerdict: 'drifting', parked: false })).toBe('drifting');
    expect(projectState({ lastVerdict: 'unknown', parked: false })).toBe('unknown');
    expect(projectState({ lastVerdict: null, parked: false })).toBe('unknown');
  });
  it('a project the loop gave up on reads "I stopped retrying", never paused by the owner; done still wins', () => {
    expect(projectState({ lastVerdict: 'stalled', parked: true })).toBe('stopped-retrying');
    expect(PROJECT_STATE_WORDS['stopped-retrying']).toBe('I stopped retrying: needs a look');
    expect(PROJECT_STATE_WORDS['stopped-retrying']).not.toMatch(/paused/i);
    expect(projectState({ lastVerdict: 'done-verified', parked: true })).toBe('done');
  });
});

describe('the owner pause', () => {
  const pause = { who: 'owner', at: '2026-11-13T16:52:00Z', quote: 'lets pause the Instar 2.0 work again', messageRef: 'telegram:102965:1' };
  it('reads "Paused by you" ahead of the verdict, with the owner\'s own words', () => {
    expect(projectState({ lastVerdict: 'stalled', parked: true, pausedBy: pause })).toBe('paused');
    const a = composeProjects([proj({ lastVerdict: 'unknown', pausedBy: pause })], board([]));
    expect(a.projects[0]).toMatchObject({ state: 'paused', stateWords: 'Paused by you since Nov 13', paused: { at: pause.at, quote: pause.quote } });
  });
  it('without a pause record nothing reads as paused; a finished project stays Done', () => {
    expect(projectState({ lastVerdict: 'unknown', parked: false, pausedBy: null })).toBe('unknown');
    expect(composeProjects([proj()], board([])).projects[0].paused).toBeNull();
    expect(projectState({ lastVerdict: 'done-verified', parked: false, pausedBy: pause })).toBe('done');
  });
  it('the loop reads only a complete pause record from the binding', async () => {
    const { ownerPause } = await import('../../src/core/ChiefOfStaffLoop.js');
    expect(ownerPause({ pausedBy: pause })).toEqual(pause);
    expect(ownerPause({ pausedBy: { ...pause, messageRef: '' } })).toBeNull();
    expect(ownerPause({ pausedBy: 'yes' })).toBeNull();
    expect(ownerPause({})).toBeNull();
    expect(ownerPause(null)).toBeNull();
  });
});

describe('composeProjects', () => {
  it('joins cards to their project by projectKey, lists the rest apart, and skips archived cards', () => {
    const a = composeProjects([proj()], board([
      { id: 'wc_1', title: 'Pick the launch date', lane: 'waiting-on-you', needLine: 'Needs your approval', conversationKey: 'c1', projectKey: 'telegram:107' },
      { id: 'wc_2', title: 'Loose card', lane: 'with-agent', needLine: null, conversationKey: 'c2', projectKey: null },
      { id: 'wc_3', title: 'Unknown project', lane: 'with-agent', conversationKey: 'c3', projectKey: 'telegram:999' },
    ]));
    expect(a.projects).toHaveLength(1);
    expect(a.projects[0].cards.map((c) => c.id)).toEqual(['wc_1']);
    expect(a.notInProject.map((c) => c.id)).toEqual(['wc_2', 'wc_3']);
    expect(JSON.stringify(a)).not.toContain('wc_arch');
    expect(a.projects[0].done).toMatchObject({ met: 1, total: 2 });
    expect(a.projects[0].stateWords).toBe('Moving');
    expect(a.complete).toBe(true);
  });
  it('orders what needs the person first and finished projects last', () => {
    const a = composeProjects([
      proj({ conversationKey: 'telegram:1', title: 'B done', lastVerdict: 'done-verified' }),
      proj({ conversationKey: 'telegram:2', title: 'A moving' }),
      proj({ conversationKey: 'telegram:3', title: 'C waiting', lastVerdict: 'waiting-on-user' }),
    ], board([]));
    expect(a.projects.map((p) => p.state)).toEqual(['waiting-on-you', 'moving', 'done']);
  });
  it('names a source it could not read instead of showing no projects', () => {
    const failed = composeProjects('failed', board([]));
    expect(failed.complete).toBe(false);
    expect(failed.couldNotCheck).toEqual(['the projects']);
    const boardDown = composeProjects([proj()], { status: 500, body: { error: 'boom' } });
    expect(boardDown.couldNotCheck).toEqual(['the work board']);
    expect(boardDown.projects).toHaveLength(1);
  });
  it('a feature switched off is off, not "could not check"', () => {
    const a = composeProjects(null, { status: 503, body: { error: 'work-board-disabled' } });
    expect(a.complete).toBe(true);
    expect(a.sources.map((s) => s.state)).toEqual(['off', 'off']);
    expect(a.projects).toEqual([]);
  });
  it('caps the cards per project and says how many more', () => {
    const many = Array.from({ length: PROJECTS_MAX_CARDS_PER_PROJECT + 3 }, (_, i) => ({ id: `wc_${i}`, title: `c${i}`, lane: 'done', projectKey: 'telegram:107' }));
    const a = composeProjects([proj()], board(many, 'done'));
    expect(a.projects[0].cards).toHaveLength(PROJECTS_MAX_CARDS_PER_PROJECT);
    expect(a.projects[0].moreCards).toBe(3);
  });
});

describe('the projects routes', () => {
  const app = (projects: () => CosProjectRow[] | null | 'failed') => {
    const a = express();
    const r = express.Router();
    mountProjectsRoutes(r, { projects, boardFor: () => board([]), bearerOk: (req) => req.headers.authorization === 'Bearer t' });
    a.use(r);
    return a;
  };
  it('the owner (bearer) gets the projects; an unknown caller is refused', async () => {
    const ok = await request(app(() => [proj()])).get('/work/projects').set('Authorization', 'Bearer t');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ schemaVersion: 1, viewer: { role: 'owner' }, complete: true });
    expect(ok.body.projects[0].title).toBe('Hill Walk');
    expect((await request(app(() => [proj()])).get('/work/projects')).status).toBe(403);
  });
  it('a Chief of Staff read that throws is "could not check the projects", not a 500', async () => {
    const r = await request(app(() => { throw new Error('journal unreadable'); })).get('/work/projects').set('Authorization', 'Bearer t');
    expect(r.status).toBe(200);
    expect(r.body.couldNotCheck).toEqual(['the projects']);
  });
});

describe('the console Projects model', () => {
  it('keeps routing identifiers in links instead of presenting them as project names', async () => {
    const { projectsView } = await import('../../dashboard/console/projects-model.js');
    for (const title of ['', '   ', 'telegram:107', '107', 'Topic 107']) {
      const view = projectsView(composeProjects([proj({ title })], board([])));
      expect(view.active[0].title).toBe('Project name unavailable');
      expect(view.active[0].key).toBe('telegram:107');
      expect(view.active[0].chatHref).toBe('#/work/chats?c=telegram%3A107');
    }
    const view = projectsView(composeProjects([proj({ title: '  Hill Walk  ' })], board([])));
    expect(view.active[0].title).toBe('Hill Walk');
  });

  it('shapes rows with links, keeps Done apart, and never says "no projects" on an incomplete read', async () => {
    const { projectsView, conversationHref } = await import('../../dashboard/console/projects-model.js');
    const a = composeProjects([
      proj({ conversationKey: 'telegram:1', title: 'Live', lastVerdict: 'waiting-on-user' }),
      proj({ conversationKey: 'telegram:2', title: 'Shipped', lastVerdict: 'done-verified' }),
    ], board([{ id: 'wc_1', title: 'Pick the date', lane: 'waiting-on-you', needLine: 'Needs your approval', conversationKey: '0b0c0d0e-0f10-5111-8213-141516171819', projectKey: 'telegram:1' }]));
    const v = projectsView(a);
    expect(v.ok).toBe(true);
    expect(v.active.map((p: { title: string }) => p.title)).toEqual(['Live']);
    expect(v.finished.map((p: { title: string }) => p.title)).toEqual(['Shipped']);
    expect(v.active[0]).toMatchObject({ stateWords: 'Waiting on you', tone: 'attn', doneLine: '1 of 2 done', cardsLine: '1 card', chatHref: '#/work/chats?c=telegram%3A1' });
    expect(v.active[0].cards[0]).toMatchObject({ href: '#/work/board?card=wc_1', chatHref: '#/work/chats?c=app%3A0b0c0d0e-0f10-5111-8213-141516171819' });
    expect(conversationHref('')).toBeNull();
    const partial = projectsView(composeProjects('failed', board([])));
    expect(partial.empty).toBe(false);
    expect(partial.line).toBe('Could not check the projects, so this may not be everything.');
    expect(projectsView(composeProjects([], board([]))).empty).toBe(true);
    expect(projectsView(null).ok).toBe(false);
    const unchecked = projectsView(composeProjects([proj({ doneItems: null })], board([])));
    expect(unchecked.active[0].doneLine).toBe('2 to finish, not checked yet');
  });
});

describe('second-pass findings', () => {
  it('a board lane that arrives cut names the gap instead of reading complete', () => {
    const a = composeProjects([proj()], { status: 200, body: { lanes: [{ lane: 'waiting-on-you', cards: [{ id: 'wc_1', projectKey: 'telegram:107' }], more: 4 }, { lane: 'done', cards: [], total: 0 }] } });
    expect(a.complete).toBe(false);
    expect(a.couldNotCheck).toEqual(['every card on the work board']);
    expect(a.projects[0].cards.map((c) => c.id)).toEqual(['wc_1']);
    const doneCut = composeProjects([proj()], { status: 200, body: { lanes: [{ lane: 'done', cards: [{ id: 'wc_2' }], total: 25 }] } });
    expect(doneCut.complete).toBe(false);
  });
  it('project tracking switched off says so, never "no projects"', async () => {
    const { projectsView } = await import('../../dashboard/console/projects-model.js');
    const v = projectsView(composeProjects(null, board([])));
    expect(v.off).toBe(true);
    expect(v.empty).toBe(false);
  });
  it('the board view gives every card when asked for the full read', async () => {
    const src = (await import('node:fs')).readFileSync('src/core/workBoardViews.ts', 'utf8');
    expect(src).toContain('opts.full ? waiting : waiting.slice(0, opts.softOpenCards)');
    expect(src).toContain('opts.full ? lanes.done :');
    expect((await import('node:fs')).readFileSync('src/server/routes.ts', 'utf8')).toContain('workBoardReadAs(req, { full: true })');
  });
});

describe('why a project is not known', () => {
  it('shows the tracker\'s last note, shortened, only for "Not known yet"', async () => {
    const { shortNote, PROJECT_WHY_MAX } = await import('../../src/server/workProjectsRoutes.js');
    const note = 'Merge status unreadable: none of the done items can be checked because the binding names no repos or branches, so the judge cannot see whether the fixes landed on main or are still open.';
    const a = composeProjects([proj({ lastVerdict: 'unknown', lastNote: note }), proj({ conversationKey: 'telegram:2', lastNote: note })], board([]));
    const unknown = a.projects.find((p) => p.state === 'unknown')!;
    expect(unknown.why!.length).toBeLessThanOrEqual(PROJECT_WHY_MAX + 1);
    expect(unknown.why!.endsWith('…')).toBe(true);
    expect(a.projects.find((p) => p.state === 'moving')!.why).toBeNull();
    expect(shortNote('Short   note.')).toBe('Short note.');
    expect(shortNote('judge-unavailable')).toBe("The tracker's last check could not run.");
    expect(composeProjects([proj({ lastVerdict: null, lastNote: null })], board([])).projects[0].why).toBeNull();
    const { projectsView } = await import('../../dashboard/console/projects-model.js');
    expect(projectsView(a).active.find((r: { state: string }) => r.state === 'unknown').whyLine).toMatch(/^Why it's not known: Merge status unreadable/);
  });
});


describe('Project Momentum wait facet on a row (s12 §1)', () => {
  it('marks background chats from evidence and excludes owner requests and cards', () => {
    const activity = (over: Partial<CosProjectRow>, cards: Record<string, unknown>[] = []) =>
      composeProjects([proj({ doneDefinition: [], ...over })], board(cards)).projects[0].chatActivity;
    expect(activity({})).toBe('working');
    expect(activity({ lastWaitFacet: 'all-held' })).toBe('waiting');
    expect(activity({ lastWaitFacet: 'fix-in-progress' })).toBe('waiting');
    expect(activity({ agentWait: { itemId: 'a', until: '2027-01-01T00:00:00Z', reason: 'Awaiting parts' } })).toBe('waiting');
    expect(activity({ lastWaitFacet: 'owner' })).toBeNull();
    expect(activity({ lastVerdict: 'waiting-on-user' })).toBeNull();
    expect(activity({}, [{ id: 'wc_open', title: 'Check it', projectKey: proj().conversationKey }])).toBeNull();
    expect(activity({ pausedBy: { who: 'owner', at: '2026-11-13T16:52:00Z', quote: 'Rest it for now.', messageRef: 'telegram:102965:1' } })).toBeNull();
  });
  it('a finished card and a point the owner judges at the end do not keep a working project in sight; a turn of the owner does', () => {
    const key = proj().conversationKey;
    const card = (lane: string) => board([{ id: `wc_${lane}`, title: 'Choose the lamp colour', projectKey: key }], lane);
    const row = (over: Partial<CosProjectRow>, b = board([])) => composeProjects([proj({ doneDefinition: [], ...over })], b).projects[0] as ProjectRow;
    expect(row({}, card('waiting-on-you'))).toMatchObject({ chatNeedsOwner: true });
    expect(row({}, card('with-agent')).chatNeedsOwner).toBe(false);
    expect(row({}, card('done')).chatActivity).toBe('working');
    for (const lane of ['waiting-on-you', 'with-agent', 'waiting-on-others']) expect(row({}, card(lane)).chatActivity, lane).toBeNull();
    const list = (check: 'pass' | 'unknown'): Partial<CosProjectRow> => ({
      doneDefinition: [{ id: 'built', text: 'The lantern is built', kind: 'deterministic' }, { id: 'liked', text: 'The lantern feels right', kind: 'judgment', certify: 'owner-confirms' }],
      doneItems: { built: check, liked: 'unknown' },
    });
    const busy = row(list('unknown'));
    expect(busy).toMatchObject({ state: 'moving', chatActivity: 'working' }); expect(busy.done.waitingForYou).toBe(1);
    // Only the owner's point is left: no request says so while the check still reads "moving", so the project stays in sight.
    expect(row(list('pass'))).toMatchObject({ state: 'moving', waitingOnYou: null, chatActivity: null });
    // The agent still owes its part of that very point: not the owner's turn, and the sentence beside Finish says so.
    const wait = (itemId: string) => ({ agentWait: { itemId, until: '2099-01-05T18:00:00.000Z', reason: 'the glass is on its way' } });
    const FINISH = 'We must finish our part first. Your check comes after that.';
    const held = row({ ...list('pass'), ...wait('liked') });
    expect(held).toMatchObject({ state: 'moving', chatActivity: 'waiting', done: { waitingForYou: 0 }, actions: { finish: { allowed: false, why: FINISH } } });
    // The last check still says "waiting on you": it is never called checked, and Finish is not offered.
    expect(row({ ...list('pass'), ...wait('liked'), lastVerdict: 'waiting-on-user' })).toMatchObject({ waitingOnYou: { why: expect.not.stringContaining('You checked the rest'), items: [] }, actions: { finish: { allowed: false } } });
    // Once the owner checked it, the agent's note no longer holds it.
    expect(row({ ...list('pass'), ...wait('liked'), ownerChecks: { liked: { at: '2026-11-16T08:00:00.000Z', who: 'owner' } } }).actions.finish).toEqual({ allowed: true, why: null });
    // The agent's note stands on another point: this one is still the owner's.
    const other = list('pass'); other.doneDefinition!.push({ id: 'hung', text: 'It hangs well', kind: 'judgment', certify: 'owner-confirms' });
    expect(row({ ...other, ...wait('hung') })).toMatchObject({ chatActivity: 'waiting', done: { waitingForYou: 1 }, actions: { finish: { why: '1 item still needs your check.' } } });
    // Every other point done and the owner asked: a real request.
    const asked = row({ ...list('unknown'), lastVerdict: 'waiting-on-user' });
    expect(asked.waitingOnYou).not.toBeNull(); expect(asked.chatActivity).toBeNull();
  });
  it('a moving check with a facet reads as the facet, never as progress', () => {
    const a = composeProjects([proj({ lastWaitFacet: 'all-held' })], board([]));
    expect(a.projects[0]).toMatchObject({ state: 'moving', stateWords: 'All steps waiting', waitFacet: 'all-held' });
    expect(WAIT_FACET_WORDS['fix-in-progress']).toBe('Held: fix in progress');
    expect(WAIT_FACET_WORDS.owner).toBe('Waiting on you');
  });
  it('no facet, an unknown facet, or a verdict that is not moving: the row is as before', () => {
    expect(composeProjects([proj({})], board([])).projects[0]).toMatchObject({ stateWords: 'Moving', waitFacet: null });
    expect(composeProjects([proj({ lastWaitFacet: 'something-new' })], board([])).projects[0]).toMatchObject({ stateWords: 'Moving', waitFacet: null });
    expect(composeProjects([proj({ lastVerdict: 'stalled', lastWaitFacet: 'all-held' })], board([])).projects[0]).toMatchObject({ state: 'stalled', waitFacet: null });
  });
});

describe('topics with an active registry project that nobody tracks', () => {
  const record = (telegramTopicId: unknown, title: string, status = 'active', createdAt?: string) => ({ kind: 'project', status, title, telegramTopicId, ...(createdAt ? { createdAt } : {}) });
  const names: Record<number, string> = { 101: '🌊 Harbour Lights', 102: '🎈 Balloon Post', 107: '🥾 Hill Walk' };
  type Sources = RegistryTopicSources & { closedProjects: () => ReadonlyMap<string, number> };
  const sources = (rows: unknown[], over: Partial<Sources> = {}): Sources => ({
    tracker: { list: () => rows as never, readStatus: () => ({ loadError: null, dropped: 0 }) },
    topicName: (id) => names[id] ?? null, chiefOfStaffTopicId: 900, otherMachine: () => false, closedProjects: () => new Map(), ...over,
  });
  const compose = (rows: unknown[], cos: Parameters<typeof composeProjects>[0] = [proj()], over: Partial<Sources> = {}, cards = board([])) =>
    composeProjects(cos, cards, undefined, readRegistryTopics(sources(rows, over)));

  it('its state goes by the last message in its topic; a message nobody here knows is never called quiet', () => {
    const now = Date.parse('2026-11-19T16:00:00Z'); const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
    const read = (lastMessageAt?: RegistryTopicSources['lastMessageAt'], restartedOn: Record<string, string> = {}) => composeProjects(null, null, { here: false, tickMs: 1, now, timeZone: 'America/Los_Angeles', restartedOn },
      readRegistryTopics(sources([record('101', 'harbour-lights')], { lastMessageAt }))).projects[0];
    expect(read(() => ago(5))).toMatchObject({ state: 'moving', stateWords: 'Moving', stateSince: null, why: UNTRACKED_WHY });
    expect(read((id) => (id === 101 ? ago(6 * 24) : null))).toMatchObject({ state: 'quiet', stateWords: 'Quiet since Nov 13', stateSince: ago(6 * 24), why: UNTRACKED_WHY });
    expect(read(() => ago(5), { 'telegram:101': '2026-11-18' })).toMatchObject({ stateWords: 'Moving · Restarted by you, Nov 18' });
    for (const unknown of [undefined, () => null, () => 'no date', () => { throw new Error('log'); }]) expect(read(unknown)).toMatchObject({ state: 'unknown', stateWords: UNTRACKED_UNKNOWN_WORDS, why: null });
  });
  it('one appears once, under its topic name, with nothing to press', () => {
    const row = compose([record('101', 'harbour-lights')]).projects.find((p) => p.key === 'telegram:101')!;
    expect(row).toMatchObject({ title: '🌊 Harbour Lights', conversationKey: 'telegram:101', state: 'unknown', stateWords: UNTRACKED_UNKNOWN_WORDS, lastCheckAt: null, done: { items: [], total: 0 } });
    for (const field of ['actions', 'checks', 'bindingRef', 'latestReport', 'waitingOnYou', 'stopped']) expect(row).not.toHaveProperty(field);
  });
  it('two records on one topic make one row; an id kept as a number counts the same', () => {
    const a = compose([record('101', 'lights web'), record(101, 'lights app'), record(102, 'balloons')]);
    expect(a.projects.map((p) => p.key).sort()).toEqual(['telegram:101', 'telegram:102', proj().conversationKey]);
  });
  it('a project that goes on under another one is named there with its cards; it keeps its row while it waits on the person or its home is not listed', async () => {
    const own = (over: Partial<CosProjectRow> = {}) => proj({ conversationKey: 'telegram:102', title: 'Balloon Post', ...over });
    const home = { ...record('101', 'harbour-lights'), id: 'harbour' };
    const moved = (ref = 'now-part-of:harbour', over: Record<string, unknown> = {}) => ({ ...record('102', 'balloons', 'paused'), id: 'balloons', links: [{ type: 'topic', label: 'The new home', ref }], ...over });
    const cards = board([{ id: 'wc_1', title: 'Turn the phone', lane: 'with-agent', projectKey: 'telegram:102' }], 'with-agent');
    const keys = (rows: unknown[], cos = [own()]) => compose(rows, cos, {}, cards).projects.map((p) => p.key).sort();
    const a = compose([home, moved()], [own()], {}, cards);
    expect(a.projects).toMatchObject([{ key: 'telegram:101', earlier: [{ key: 'telegram:102', title: 'Balloon Post' }], cards: [{ id: 'wc_1' }] }]);
    expect(a.notInProject).toEqual([]);
    const both = ['telegram:101', 'telegram:102'];
    expect(keys([home, moved()], [own({ lastVerdict: 'waiting-on-user' })])).toEqual(both);
    const asked = board([{ id: 'wc_2', title: 'Pick a colour', lane: 'waiting-on-you', projectKey: 'telegram:102' }]);
    expect(compose([home, moved()], [own()], {}, asked).projects.map((p) => p.key).sort()).toEqual(both);
    const { inboxSections } = await import('../../dashboard/console/chats-model.js');
    expect(inboxSections([{ key: 'telegram:102', title: 'Balloon Post', unread: 1 }], a, null).other).toMatchObject([{ key: 'telegram:102', unread: 1 }]);
    expect(keys([home, moved('now-part-of:unknown')])).toEqual(both);
    const pausedHome = { ...home, status: 'paused' };
    expect(keys([pausedHome, moved()])).toEqual(both); // the earlier project still moves
    const pause = { who: 'owner', at: '2026-11-13T16:52:00Z', quote: 'pause it', messageRef: 'telegram:102:1' };
    expect(keys([pausedHome, moved()], [own({ pausedBy: pause })])).toEqual(['telegram:101']);
    const toConfirm: Partial<CosProjectRow> = { doneDefinition: [{ id: 'liked', text: 'The post feels right', kind: 'judgment', certify: 'owner-confirms' }], doneItems: { liked: 'unknown' } };
    expect(keys([home, moved()], [own(toConfirm)])).toEqual(both); // it still moves and one point is the person's
    for (const goesOn of [home, pausedHome]) expect(keys([goesOn, moved()], [own({ ...toConfirm, pausedBy: pause })])).toEqual(['telegram:101']);
    expect(compose([home, moved()], [own({ ...toConfirm, pausedBy: pause })], {}, asked).projects.map((p) => p.key).sort()).toEqual(both); // an open question still shows
    expect(keys([pausedHome, moved()], [own({ lastVerdict: 'unknown' })])).toEqual(['telegram:101']); // both are paused; a failed check does not part them
    expect(keys([home, moved(), { ...record('102', 'a new goal'), id: 'new' }])).toEqual(both);
    expect(keys([{ ...home, links: [{ type: 'topic', label: 'x', ref: 'now-part-of:balloons' }] }, moved()])).toEqual(both);
    expect(keys([{ ...home, status: 'completed' }, moved()])).toEqual(['telegram:102']);
  });
  const now = Date.parse('2026-11-19T16:00:00Z');
  const old = '2026-11-12T10:00:00Z', recent = '2026-11-19T15:00:00Z';
  const ctx = { now, here: false, tickMs: 1, timeZone: 'UTC', mayNameTopic: (id: number) => id === 101 };
  const linked = (ref: string) => ({ ...record('102', 'balloons'), links: [{ type: 'topic', label: 'Ignore this label', ref }] });
  const quiet = (rows: unknown[], at: string | null = recent) => readRegistryTopics(sources(rows, { lastMessageAt: id => id === 101 ? at : old }));

  it('names only an explicitly linked moving project in the quiet row and keeps both projects', async () => {
    const { projectsView } = await import('../../dashboard/console/projects-model.js');
    const source = linked('work-goes-on-in:harbour');
    const home = { ...record('101', 'harbour-lights'), id: 'harbour' };
    const result = composeProjects(null, null, ctx, quiet([source, home]));
    expect(result.projects).toHaveLength(2);
    const view = projectsView(result, now);
    expect(view.active.find((p: { key: string }) => p.key === 'telegram:102')).toMatchObject({
      state: 'quiet', stateWords: 'Quiet since Nov 12 · Work goes on in 🌊 Harbour Lights', tone: 'quiet',
    });
    for (const registry of [quiet([source, home], old), quiet([source, home], null),
      quiet([source, { ...home, status: 'paused' }]), quiet([source, { ...home, status: 'completed' }]),
      quiet([linked('work-goes-on-in:unknown'), home]), quiet([record('102', 'harbour-lights'), home]),
      quiet([{ ...source, status: 'paused' }, home]), quiet([source, home, record('102', 'other')])]) {
      expect(composeProjects(null, null, ctx, registry).projects.some(p => p.workElsewhere)).toBe(false);
    }
    expect(composeProjects(null, null, { ...ctx, mayNameTopic: () => false }, quiet([source, home])).projects.some(p => p.workElsewhere)).toBe(false);
  });

  it('uses the latest successful review only until the next scheduled run', async () => {
    const { projectsView } = await import('../../dashboard/console/projects-model.js');
    const registry = quiet([linked('work-goes-on-in:job:lantern')]);
    const end = '2026-11-19T15:45:00Z';
    const read = (completedAt = end, enabled = true, result = 'success', schedule = '* * * * *') => composeProjects(null, null, { ...ctx, reviewJobs: {
      getStatus: () => ({ running: true, paused: false }),
      getJobs: () => [{ enabled, slug: 'lantern', schedule }],
      getRunHistory: () => ({ query: ({ slug, excludeSideRuns }) => {
        if (!completedAt) throw new Error('offline');
        return { runs: slug === 'lantern' && excludeSideRuns ? [{ completedAt, result, startedAt: old, runId: 'r1', sessionId: 'lamp' }] : [] };
      } }),
    } }, registry);
    const valid = read(end, true, 'success', '30 * * * *');
    expect(valid.projects[0]).toMatchObject({ state: 'quiet', workElsewhere: { reviewedAt: end } });
    expect(projectsView(valid, now).active[0].stateWords).toContain(' · Last review ');
    for (const other of [read(), read('', true, 'success', '30 * * * *'), read(end, false, 'success', '30 * * * *'),
      read(end, true, 'failure', '30 * * * *'), read(end, true, 'success', 'bad'), read('2026-11-20T12:00:00Z')]) {
      expect(other.projects[0]).not.toHaveProperty('workElsewhere');
    }
  });

  it('keeps the last review through one live run but never hides a failure or a missed interval', () => {
    const registry = quiet([linked('work-goes-on-in:job:lantern')]);
    const end = '2026-11-19T15:59:30Z';
    const read = (seconds: number, running: boolean, result = 'success') => composeProjects(null, null, {
      ...ctx, now: now + seconds * 1000,
      reviewRunning: (slug, runId, session) => running && slug === 'lantern' && runId === 'new' && session === 'lamp',
      reviewJobs: {
        getStatus: () => ({ running: true, paused: false }),
        getJobs: () => [{ enabled: true, slug: 'lantern', schedule: '* * * * *' }],
        getRunHistory: () => ({ query: ({ limit }) => ({ runs: [
          { result: 'pending', startedAt: new Date(now).toISOString(), runId: 'new', sessionId: 'lamp' },
          { result, completedAt: end, startedAt: recent, runId: 'previous', sessionId: 'prior' },
        ].slice(0, limit) }) }),
      },
    }, registry).projects[0].workElsewhere;
    expect(read(20, true)).toEqual({ reviewedAt: end });
    expect(read(20, true, 'failure')).toBeUndefined();
    expect(read(20, false)).toBeUndefined();
    expect(read(60, true)).toBeUndefined();
  });

  it('respects a recorded pause despite a recent message and keeps a working project out of its paused home', () => {
    const home = { ...record('101', 'lights', 'paused'), id: 'harbour', pausedAt: old };
    const own = proj({ conversationKey: 'telegram:102' });
    const seen = proj({ conversationKey: 'telegram:101', lastVerdict: 'unknown', lastMessageAt: recent, lastEvidenceChangeAt: null, lastCheckAt: recent });
    const registry = quiet([home, linked('now-part-of:harbour')]);
    const result = composeProjects([seen, own], null, ctx, registry);
    expect(result.projects.find(p => p.key === 'telegram:101')).toMatchObject({ state: 'paused', stateWords: 'Paused since Nov 12' });
    expect(result.projects).toHaveLength(2);
    for (const change of [{ lastEvidenceChangeAt: recent }, { lastProgressAt: recent }]) {
      const changed = composeProjects([{ ...seen, ...change }], null, ctx, registry);
      expect(changed.projects[0]).toMatchObject({ state: 'moving', stateWords: 'Moving' });
    }
    expect(composeProjects([{ ...seen, lastEvidenceChangeAt: recent }], null, ctx, quiet([{ ...home, pausedAt: '2026-11-19T15:30:00Z' }])).projects[0].state).toBe('paused');
    const active = composeProjects([{ ...seen, lastVerdict: 'moving' }, own], null, ctx, registry);
    expect(active.projects).toMatchObject([{ key: 'telegram:101', state: 'moving', earlier: [{ key: 'telegram:102' }] }]);
    const words = (over: Partial<CosProjectRow>) => composeProjects([{ ...seen, lastVerdict: 'moving', ...over }], null, ctx, registry).projects[0].stateWords;
    expect(words({ lastWaitFacet: 'owner' })).toBe('Waiting on you');
    expect(words({ agentWait: { itemId: 'a', until: recent, reason: 'Paint is drying' } })).toContain('Waiting on us until');
    expect(words({
      doneDefinition: [{ id: 'a', text: 'The light works', kind: 'judgment' }],
      measured: [{ id: 'a', state: 'evidence-met', condition: 'Lamp lit', why: 'Check visibility', moved: true, deadline: null,
        report: { met: true, evidence: 'Light visible', at: recent }, designatedAt: old, designatedBy: 'owner',
        reviewedIn: 'Harbour', noticeDelivered: true, restore: null }],
    })).toBe('Complete by measurement · Open');
  });

  it('a tracked topic stays exactly as it was and is not doubled', () => {
    expect(compose([record('107', 'hill-walk')]).projects).toEqual(composeProjects([proj()], board([])).projects);
  });
  it('a finished or archived record, one without a topic, and the Chief of Staff topic give no row', () => {
    const rows = [record(undefined, 'a', 'paused'), record('900', 'a', 'paused'), record('102', 'b', 'completed'), record('103', 'c', 'archived'), record(undefined, 'd'), record('', 'e'), record('900', 'f')];
    expect(compose(rows).projects.map((p) => p.key)).toEqual([proj().conversationKey]);
  });
  it('a paused record of any kind is one row with the day of its pause; an active or tracked topic wins over it, a closed one stays away', () => {
    const paused = (topic: unknown, title: string, over: Record<string, unknown> = {}) => ({ ...record(topic, title, 'paused', '2026-10-01T10:00:00.000Z'), ...over });
    const read = (rows: unknown[], over: Partial<Sources> = {}) => composeProjects([proj()], board([]), { here: false, tickMs: 1, now: Date.parse('2026-11-19T16:00:00Z'), timeZone: 'America/Los_Angeles' }, readRegistryTopics(sources(rows, over)))
      .projects.filter((p) => p.key !== proj().conversationKey).map((p) => [p.key, p.title, p.state, p.stateWords, p.why]);
    const at = '2026-11-02T18:00:00.000Z';
    expect(read([paused('101', 'lights', { pausedAt: at }), paused(101, 'older lights'), paused('102', 'balloons', { kind: 'task' })]).sort((x, y) => String(x[0]).localeCompare(String(y[0])))).toEqual([
      ['telegram:101', '🌊 Harbour Lights', 'paused', 'Paused since Nov 2', null], ['telegram:102', '🎈 Balloon Post', 'paused', 'Pause date unknown', null]]);
    expect(read([paused('101', 'lights', { pausedAt: 'soon' })])[0][3]).toBe('Pause date unknown');
    expect(read([paused('101', 'lights'), record('101', 'lights again')]).map((r) => r[2])).toEqual(['unknown']);
    expect(read([paused('107', 'hill-walk')])).toEqual([]);
    expect(read([paused('101', 'lights')], { closedProjects: () => new Map([['telegram:101', Date.parse(at)]]) })).toEqual([]);
  });
  it('a failed check does not hide a recorded pause; without one it still reads "Couldn\'t check"', () => {
    const row = (status: string) => compose([{ ...record('101', 'lights', status), pausedAt: '2026-11-02T18:00:00.000Z' }], [proj({ conversationKey: 'telegram:101', lastVerdict: 'unknown', lastEvidenceChangeAt: null, lastCheckUnreadable: true, lastNote: 'gather-failed' })]).projects[0];
    expect(row('paused')).toMatchObject({ state: 'paused', stateWords: 'Paused since Nov 2', paused: null, why: null });
    expect(row('active')).toMatchObject({ state: 'unknown', stateWords: expect.stringMatching(/^Couldn't check/) });
  });
  it('keeps the parent purpose in either order when a project and its part share a conversation', () => {
    const parent = { ...record('101', 'Beacon'), id: 'beacon', description: 'Guide the boats.' };
    const part = { ...record(101, 'Lens'), id: 'lens', parentProjectId: 'beacon', description: 'Clean the lens.' };
    const goal = (...rows: unknown[]) => compose(rows).projects.find(p => p.key === 'telegram:101')!.goal;
    expect(goal({ ...parent, description: '  ' }, part)).toBe(part.description);
    expect(goal({ ...parent, status: 'paused' }, part)).toBe(part.description);
    expect(goal({ ...parent, telegramTopicId: '102' }, part)).toBe(part.description);
    expect(goal(part, parent)).toBe(parent.description);
    expect(goal(parent, part)).toBe(parent.description);
  });
  it('it shows the purpose its active record gives; a paused record or a blank one adds none', () => {
    const goal = (...rows: unknown[]) => compose(rows).projects.find((p) => p.key === 'telegram:101')!.goal;
    const lamp = { ...record('101', 'lamp'), description: ' Keep the lamp lit.\nTarget: every night. ' };
    expect(goal(lamp)).toBe('Keep the lamp lit.\nTarget: every night.');
    expect(goal(lamp, { ...record('101', 'old lamp', 'paused'), description: 'An older aim.' }, { ...record(101, 'lamp app'), description: '  ' })).toBe('Keep the lamp lit.\nTarget: every night.');
    expect(goal(record('101', 'lamp'))).toBe('');
  });
  it('a finished card of a project that is no longer listed is left out; an open one and a loose finished one stay', () => {
    const cards = (lane: string) => board([{ id: 'wc_8', title: 'Paint the lamp', projectKey: 'telegram:101' }, { id: 'wc_9', title: 'Loose', projectKey: null }], lane);
    const loose = (lane: string, cos: Parameters<typeof composeProjects>[0] = [proj()], rows: unknown[] = []) => compose(rows, cos, {}, cards(lane)).notInProject.map((c) => c.id);
    expect(loose('done')).toEqual(['wc_9']);
    expect(loose('waiting-on-you')).toEqual(['wc_8', 'wc_9']); expect(loose('with-agent')).toEqual(['wc_8', 'wc_9']);
    // While the projects cannot be read, nobody can say that one is closed.
    expect(loose('done', 'failed')).toEqual(['wc_8', 'wc_9']);
    const listed = compose([record('101', 'harbour-lights')], [proj()], {}, cards('done'));
    expect(listed.projects.find((p) => p.key === 'telegram:101')!.cards.map((c) => c.id)).toEqual(['wc_8']);
  });
  it('a card of such a project stands under it, no longer among the loose ones', () => {
    const a = compose([record('101', 'harbour-lights')], [proj()], {}, board([{ id: 'wc_7', title: 'Paint the lamp', projectKey: 'telegram:101' }]));
    expect(a.projects.find((p) => p.key === 'telegram:101')!.cards.map((c) => c.id)).toEqual(['wc_7']);
    expect(a.notInProject).toEqual([]);
  });
  it('without a stored topic name the recorded title stands in; with neither the title stays empty, never made up', () => {
    const a = compose([record('555', 'Kite repair'), record('556', 'Untitled project')]);
    expect(a.projects.find((p) => p.key === 'telegram:555')!).toMatchObject({ title: 'Kite repair', conversationName: null });
    expect(a.projects.find((p) => p.key === 'telegram:556')!.title).toBe('');
  });
  it('unreadable records or names are named as not checked, and the tracked rows stay', () => {
    const damaged = { tracker: { list: () => [], readStatus: () => ({ loadError: 'bad file', dropped: 0 }) } };
    for (const over of [damaged, { tracker: null }]) {
      const a = compose([], [proj()], over);
      expect(a).toMatchObject({ complete: false, couldNotCheck: ['the project records'] });
      expect(a.projects.map((p) => p.key)).toEqual([proj().conversationKey]);
    }
    const noNames = compose([record('101', 'harbour-lights')], [proj()], { topicName: () => { throw new Error('closed'); } });
    expect(noNames).toMatchObject({ complete: false, couldNotCheck: ['the topic names'] });
    expect(noNames.projects.find((p) => p.key === 'telegram:101')!).toMatchObject({ title: 'harbour-lights', conversationName: null });
  });
  it('a closed project does not come back; a record made after the closing does, and others stay', () => {
    const closedAt = Date.parse('2026-11-04T10:00:00.000Z');
    const rows = [record(101, 'lights', 'active', '2026-11-04T10:00:00.000Z'), record('102', 'balloons', 'active', '2026-10-01T10:00:00.000Z')];
    const closed = { closedProjects: () => new Map([['telegram:101', closedAt]]) };
    expect(compose(rows, [], closed)).toMatchObject({ complete: true, projects: [{ key: 'telegram:102' }] });
    // Without a readable date nobody can say that it is the closed one: shown.
    expect(compose([record('101', 'no date')], [], closed).projects.map((p) => p.key)).toEqual(['telegram:101']);
    const anew = compose([...rows, record('101', 'lights 2', 'active', '2026-11-05T10:00:00.000Z')], [], closed);
    expect(anew.projects.map((p) => p.key).sort()).toEqual(['telegram:101', 'telegram:102']);
  });
  it('closing one goal of a conversation with several leaves it listed; with the last goal it goes', () => {
    const closed = { closedProjects: () => new Map([['telegram:101', Date.parse('2026-11-04T10:00:00.000Z')]]) };
    const lights = (status: string) => record('101', 'lights', status, '2026-10-01T10:00:00.000Z');
    const pier = (status: string) => record('101', 'pier', status, '2026-10-02T10:00:00.000Z');
    const keys = (...rows: unknown[]) => compose(rows, [], closed).projects.map((p) => p.key);
    expect(keys(lights('active'), pier('active'))).toEqual(['telegram:101']);
    expect(keys(lights('completed'), pier('active'))).toEqual(['telegram:101']);
    expect(keys(lights('completed'), pier('paused'))).toEqual(['telegram:101']);
    expect(keys(lights('completed'), pier('completed'))).toEqual([]);
    expect(keys(lights('archived'), pier('active'))).toEqual([]);
    // A goal finished before the closing was not open then: the closing ended the other one. One the closing itself finished counts.
    expect(keys({ ...lights('completed'), updatedAt: '2026-11-01T10:00:00.000Z' }, pier('active'))).toEqual([]);
    expect(keys({ ...lights('completed'), updatedAt: '2026-11-04T10:00:00.000Z' }, pier('active'))).toEqual(['telegram:101']);
  });
  it('when the closings cannot be read, every topic is shown and the gap is named', () => {
    const a = compose([record('101', 'lights')], [], { closedProjects: () => { throw new Error('locked'); } });
    expect(a).toMatchObject({ complete: false, couldNotCheck: ['which projects are closed'], projects: [{ key: 'telegram:101' }] });
  });
  it('an empty registry next to another machine is not "no projects"; on a single machine it is simply empty', () => {
    expect(compose([], [proj()], { otherMachine: () => true })).toMatchObject({ complete: false, couldNotCheck: ['the project records of your other machines'] });
    expect(compose([])).toMatchObject({ complete: true, couldNotCheck: [] });
  });
  it('while the tracked projects cannot be read, no topic is called untracked', () => {
    expect(compose([record('101', 'harbour-lights')], 'failed')).toMatchObject({ projects: [], complete: false, couldNotCheck: ['the projects'] });
  });
  it('the console shows the row with its words and the way to the conversation, and offers nothing to press', async () => {
    const { projectsView } = await import('../../dashboard/console/projects-model.js');
    const row = projectsView(compose([record('101', 'harbour-lights')])).active.find((p: { key: string }) => p.key === 'telegram:101');
    expect(row).toMatchObject({ title: '🌊 Harbour Lights', stateWords: UNTRACKED_UNKNOWN_WORDS, checkNow: null, phoneLine: null, checksLine: null, whyLine: null, doneLine: null, chatHref: '#/work/chats?c=telegram%3A101' });
  });
  it('a state that rests on the last message says so in the opened row; a tracked project does not', async () => {
    const { projectsView } = await import('../../dashboard/console/projects-model.js');
    const why = "This status uses the last message and the last work in the conversation. It doesn't confirm that work was completed.";
    const untracked = { key: 'telegram:101', title: '🌊 Harbour Lights', state: 'moving', stateWords: 'Moving', why };
    const rows = projectsView({ projects: [
      untracked, { ...untracked, key: 'telegram:102', state: 'quiet', stateWords: 'Quiet' }, { ...untracked, key: 'telegram:103', why: null },
      { ...untracked, key: 'telegram:104', state: 'unknown' }, { ...untracked, key: 'telegram:105', actions: {} },
    ] }).active;
    expect(Object.fromEntries(rows.map((p: { key: string; whyLine: string | null }) => [p.key, p.whyLine]))).toEqual({
      'telegram:101': why, 'telegram:102': why, 'telegram:103': null, 'telegram:104': `Why it's not known: ${why}`, 'telegram:105': null,
    });
  });
  it('a conversation whose project has another title keeps its own name', async () => {
    const app = express(); const router = express.Router();
    const deps = {
      projects: () => [proj()], boardFor: () => board([]), bearerOk: () => true,
      topicName: (id: number) => names[id],
      registryTopics: () => readRegistryTopics(sources([record('101', 'Boat repair')])),
    };
    mountProjectsRoutes(router, deps);
    app.use(router);
    const { body } = await request(app).get('/work/projects').expect(200);
    expect(body.projects).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Hill Walk', conversationName: names[Number(proj().conversationKey.slice('telegram:'.length))] }),
      expect.objectContaining({ conversationKey: 'telegram:101', conversationName: names[101] }),
    ]));
  });
  it('an untracked project has Metrics and no other app; a paused one has none', async () => {
    const app = express(); const router = express.Router();
    mountProjectsRoutes(router, {
      projects: () => [proj()], boardFor: () => board([]), bearerOk: () => true, registryTopics: () => readRegistryTopics(sources([record('101', 'harbour-lights'), record('102', 'balloons', 'paused')])),
      appsFor: () => ({ apps: [{ appRef: 'builtin:project-metrics' }, { appRef: 'custom:pa_1' }], offers: [{ appRef: 'custom:pa_2' }], answers: [], addable: [{ appRef: 'builtin:maturation-board', title: 'Board' }] }),
    });
    app.use(router);
    const rows = (await request(app).get('/work/projects')).body.projects as Array<Record<string, unknown>>;
    expect(rows.find((p) => p.key === proj().conversationKey)!.addable).toHaveLength(1);
    const untracked = rows.find((p) => p.key === 'telegram:101')!;
    expect(untracked).toMatchObject({ apps: [{ appRef: 'builtin:project-metrics' }], offers: [], answers: [], addable: [] });
    expect(untracked).not.toHaveProperty('actions');
    const paused = rows.find((p) => p.key === 'telegram:102')!;
    expect(paused.state).toBe('paused'); expect(paused).not.toHaveProperty('apps');
  });
  it('the Metrics pages follow the Work list: tracked and registry projects once each, a paused one marked, closed and Chief of Staff topics never', () => {
    const tracked = [proj()]; const both = tracked[0].conversationKey.slice('telegram:'.length);
    const rows = [record('101', 'harbour-lights'), record(both, 'boat repair'), record('102', 'balloons', 'paused'), record('103', 'old lights', 'active', '2026-10-01T10:00:00.000Z'), record('104', 'office')];
    const over = { chiefOfStaffTopicId: 104, closedProjects: () => new Map([['telegram:103', Date.parse('2026-11-04T10:00:00.000Z')]]) };
    const listed = metricsProjects(tracked, () => readRegistryTopics(sources(rows, over)));
    expect(listed).toEqual([{ key: tracked[0].conversationKey, title: tracked[0].title }, { key: 'telegram:101', title: '🌊 Harbour Lights' }, { key: 'telegram:102', title: expect.any(String), paused: true }]);
    expect(listed!.map((p) => p.key).sort()).toEqual(compose(rows, tracked, over).projects.map((p) => p.key).sort());
    expect(metricsProjects(tracked, () => { throw new Error('locked'); })).toHaveLength(1);
    expect(metricsProjects(null, () => readRegistryTopics(sources(rows)))).toBeNull();
    // The running server hands this list to the pages and to the link.
    const start = fs.readFileSync(new URL('../../src/commands/server.ts', import.meta.url), 'utf8');
    for (const line of ['metricsKeys: () => withMetrics()', 'projects: () => withMetrics() ?? []']) expect(start).toContain(line);
  });
  it('the route: the owner gets the row, a registry that throws is named, a member still gets nothing', async () => {
    const make = (registryTopics: () => ReturnType<typeof readRegistryTopics>) => {
      const app = express(); const router = express.Router();
      app.use((req, _res, next) => { if (req.get('x-member')) (req as never as { instarDevicePerson: unknown }).instarDevicePerson = { ok: true, role: 'team', tier: 'member', userId: 'p-1' }; next(); });
      mountProjectsRoutes(router, { projects: () => [proj()], boardFor: () => board([]), bearerOk: (req) => req.get('authorization') === 'Bearer t', registryTopics });
      app.use(router); return app;
    };
    const good = await request(make(() => readRegistryTopics(sources([record('101', 'harbour-lights')])))).get('/work/projects').set('Authorization', 'Bearer t');
    expect(good.body.projects.map((p: { title: string }) => p.title)).toEqual(['Hill Walk', '🌊 Harbour Lights']);
    const moved = { ...record('102', 'balloons'), id: 'balloons', links: [{ type: 'topic', label: 'x', ref: 'now-part-of:harbour' }] };
    const member = await request(make(() => readRegistryTopics(sources([{ ...record('101', 'harbour-lights'), id: 'harbour' }, moved])))).get('/mobile/work/projects').set('x-member', '1');
    expect(member.body).toMatchObject({ viewer: { role: 'member' }, projects: [], notInProject: [], couldNotCheck: [] });
    expect(member.text).not.toContain('Balloon');
    const bad = await request(make(() => { throw new Error('locked'); })).get('/work/projects').set('Authorization', 'Bearer t');
    expect(bad.status).toBe(200);
    expect(bad.body).toMatchObject({ complete: false, couldNotCheck: ['the project records'] });
    expect(bad.body.projects).toHaveLength(1);
  });
});

describe('what a project last worked on', () => {
  const NOW = Date.parse('2026-11-19T16:00:00Z'); const MIN = 60_000;
  type Summary = (topicId: number) => { data: Record<string, unknown>; asOf?: { at: number } } | null;
  const read = async (newestSummary: Summary, over: Partial<CosProjectRow> = {}, currentWork?: Summary) => {
    const app = express(); const router = express.Router();
    mountProjectsRoutes(router, { projects: () => [proj(over)], boardFor: () => board([]), bearerOk: () => true, now: () => NOW, newestSummary, currentWork });
    app.use(router);
    const r = await request(app).get('/work/projects');
    expect(r.status).toBe(200);
    return r.body.projects[0] as { title: string; state: string; stateWords: string; stateSince: string | null; lastWork?: { text: string; at: string } };
  };
  const said = (attempted: unknown, minutesAgo = 12) => () => ({ writtenAt: NOW, data: { attempted, entryRange: { lastTs: new Date(NOW - minutesAgo * MIN).toISOString() } } });

  it('shows the newest summary of its own conversation with its time', async () => {
    const asked: number[] = [];
    const row = await read((id) => { asked.push(id); return said('  Mended the   kite\nand flew it. ')(); });
    expect(asked).toEqual([107]);
    expect(row.lastWork).toEqual({ text: 'Mended the kite and flew it.', at: new Date(NOW - 12 * MIN).toISOString() });
  });
  it('the time is that of the work, not of the writing: an old stretch written up just now shows nothing', async () => {
    expect((await read(said('Mended the kite.', 40))).lastWork?.at).toBe(new Date(NOW - 40 * MIN).toISOString());
    expect(await read(said('Mended the kite.', 14 * 60))).not.toHaveProperty('lastWork');
    expect(await read(() => ({ writtenAt: NOW, data: { attempted: 'Mended the kite.' } }))).not.toHaveProperty('lastWork');
  });
  it('a long one ends at a whole word', async () => {
    const text = (await read(said('kite '.repeat(100)))).lastWork!.text;
    expect(text).toMatch(/ kite…$/);
    expect(text.length).toBeLessThanOrEqual(201);
  });
  it('a current goal that the session\'s own work gave is shown when it is newer than the last finished stretch', async () => {
    const goal = (origin: string, minutesAgo: number) => () => ({ data: { goal: 'Paint the  kite.', origin }, asOf: { at: NOW - minutesAgo * MIN } });
    expect((await read(said('Mended the kite.'), {}, goal('tool', 5))).lastWork).toEqual({ text: 'Paint the kite.', at: new Date(NOW - 5 * MIN).toISOString() });
    expect((await read(said('Mended the kite.'), {}, goal('tool', 30))).lastWork?.text).toBe('Mended the kite.');
    expect((await read(said('Mended the kite.'), {}, goal('message', 5))).lastWork?.text).toBe('Mended the kite.');
    expect(await read(() => null, {}, goal('message', 5))).not.toHaveProperty('lastWork');
  });
  it('a quiet project whose session worked within the last day reads Moving; an arrived message, older work and a pause change nothing', async () => {
    const quiet = { lastVerdict: 'unknown', lastCheckAt: '2026-11-19T15:00:00Z', lastEvidenceChangeAt: '2026-11-18T10:00:00Z', lastProgressAt: null, lastMessageAt: '2026-11-18T10:00:00Z' } as Partial<CosProjectRow>;
    const goal = (origin: string, hoursAgo: number) => () => ({ data: { goal: 'Paint the kite.', origin }, asOf: { at: NOW - hoursAgo * 60 * MIN } });
    expect((await read(() => null, quiet)).state).toBe('quiet');
    expect(await read(() => null, quiet, goal('tool', 23))).toMatchObject({ state: 'moving', stateWords: 'Moving', stateSince: null });
    expect((await read(said('Mended the kite.', 60), quiet)).state).toBe('moving');
    for (const still of [goal('tool', 25), goal('message', 1), () => { throw new Error('locked'); }]) expect((await read(() => null, quiet, still)).state).toBe('quiet');
    expect((await read(() => null, { ...quiet, pausedBy: { who: 'owner', at: '2026-11-18T08:00:00Z', quote: 'Pause it', messageRef: 'telegram:101:1' } }, goal('tool', 1))).state).toBe('paused');
  });
  it('shows fresh tool work without an owner message on an otherwise quiet project', async () => {
    const old = new Date(NOW - 30 * 60 * MIN).toISOString();
    const quiet = { lastVerdict: 'unknown', lastCheckAt: new Date(NOW).toISOString(), lastEvidenceChangeAt: old, lastMessageAt: old, lastProgressAt: null } as Partial<CosProjectRow>;
    const goal = (minutes: number, origin = 'tool') => () => ({
      data: { goal: 'Tested the spool.', origin, basis: 'work-only' }, asOf: { at: NOW - minutes * MIN },
    });
    const message = await read(() => null, quiet, goal(5, 'message'));
    expect(message.state).toBe('quiet');
    expect(message).not.toHaveProperty('lastWork');
    expect(await read(() => null, quiet, goal(181))).not.toHaveProperty('lastWork');
    expect((await read(said('Packed the reel.', 2), quiet, goal(5))).lastWork?.text).toBe('Packed the reel.');
    expect(await read(() => null, quiet, goal(5))).toMatchObject({
      state: 'moving', stateWords: 'Moving', lastWork: { text: 'Tested the spool.', at: new Date(NOW - 5 * MIN).toISOString() },
    });
  });
  it('three hours is the limit; an empty or missing one, a failed read and a paused project show nothing', async () => {
    expect((await read(said('Mended the kite.', 180))).lastWork).toBeDefined();
    for (const row of [await read(said('Mended the kite.', 181)), await read(said('  ')), await read(said(undefined)), await read(() => null), await read(() => { throw new Error('locked'); }),
      await read(said('Mended the kite.'), { pausedBy: { who: 'owner', at: '2026-11-18T08:00:00Z', quote: 'Pause it', messageRef: 'telegram:101:1' } })]) {
      expect(row.title).toBe('Hill Walk');
      expect(row).not.toHaveProperty('lastWork');
    }
  });
});

it('keeps one verified closing stable across checks and gives a second closing a different key', () => {
  const key = proj({}).conversationKey;
  const closed = { key, title: 'Garden', closing: 'first', binding: 'bound', by: 'owner-tap' as const, closedAt: new Date().toISOString() };
  const store = { inboxReady: () => true, inboxChoice: () => undefined } as never;
  const answer = composeProjects([], board([]));
  const options = (rows: typeof closed[]) => settlementOptions(answer, store, rows, new Set());
  const first = options([closed])[0];
  expect(first.key).toBe(key);
  const later = { ...closed, lastCheckAt: new Date(Date.now() + 1000).toISOString() };
  expect(options([later])[0].ref).toBe(first.ref);
  expect(options([{ ...later, closing: 'second' }])[0].ref).not.toBe(first.ref);
  expect(options([closed, closed])).toEqual([]);
  expect(settlementOptions(answer, store, [closed], new Set([key]))).toEqual([]);
  expect(settlementOptions(composeProjects([proj({})], board([])), store, [closed], new Set())).toEqual([]);
  expect(settlementOptions({ ...answer, complete: false }, store, [closed], new Set())).toEqual([]);
});

function stepRoutes(boardFor: work.ProjectsDeps['boardFor'], mayNameTopic: (id: number) => boolean,
    milestones: () => Promise<unknown> = async () => ({ schemaVersion: 1, projects: { 'telegram:21': { origin: 'yours', steps: [{ words: 'Paint the shed' }] } } })) {
  const key = 'telegram:21';
  const router = express.Router();
  const app = express().use(router);
  let reads = 0;
  const deps = {
    projects: () => { reads++; return [proj({ conversationKey: key })]; },
    now: () => Date.parse('2032-04-07T12:00:00Z'), bearerOk: () => true, boardFor, mayNameTopic, milestones,
  };
  const route = mountProjectsRoutes(router, deps);
  const read = async () => (await request(app).get('/work/projects').expect(200)).body;
  const single = () => route.rowFor({} as express.Request, key);
  return { read, single, reads: () => reads };
}

const paving = Array.from({ length: PROJECTS_MAX_CARDS_PER_PROJECT }, (_, i) =>
  ({ projectKey: 'telegram:21', lane: 'with-agent', title: 'Lay paving', id: 'path-' + i }));

it('keeps the first visible decision ahead of milestones even past the card limit', async () => {
  const projectKey = 'telegram:21';
  const svc = new WorkBoardService({
    machineId: 'm_a', now: () => Date.parse('2032-04-07T12:00:00Z'), loadUnion: () => [], settings: () => resolveWorkBoardSettings({}),
    ownerPersonKey: () => 'owner', detectCredential: () => null, displayName: k => k,
    dayOf: () => ({ day: '2032-04-07', resetsAt: '2032-04-08T00:00:00Z' }),
    emit: (_, build) => {
      const hlc = { physical: Date.parse('2032-04-07T12:00:00Z'), logical: 0, node: 'm_a' };
      return { outcome: build(hlc, 'm_a') ? 'emitted' : 'skipped', seq: 1, hlc };
    },
  });
  const card = svc.createCard({ kind: 'agent' }, { projectKey, title: 'Choose a gate', need: 'Pick a design',
    outward: true, doneWhen: [{ id: 'd1', text: 'Design chosen', certify: 'agent-may-certify' }] });
  if (!card.ok) throw new Error(card.error);
  const projection = (isOwner: boolean) => boardJson(svc, { isOwner, isAgent: false, personKey: isOwner ? 'owner' : 'member' },
    () => false, k => k, { softOpenCards: 10, full: true });
  const owner = projection(true);
  const gate = (owner.lanes as Array<{ lane: string; cards: Record<string, unknown>[] }>)
    .find(l => l.lane === 'waiting-on-you')!.cards[0];
  expect(gate).toMatchObject({ id: card.cardId, conversationKey: card.conversationKey });
  const denied = stepRoutes(() => ({ status: 200, body: projection(false) }), () => true);
  expect(JSON.stringify(await denied.read())).not.toContain(card.cardId);
  expect(JSON.stringify(await denied.single())).not.toContain(card.cardId);
  let visible = true;
  const rows = stepRoutes(() => board([...paving,
    { projectKey, conversationKey: 'telegram:22', id: 'hidden', title: 'Other decision' },
    { projectKey, id: 'unknown', title: 'Missing key' },
    { projectKey, conversationKey: 42, id: 'bad', title: 'Invalid key' },
    { projectKey, conversationKey: gate.conversationKey, id: 'wrong', title: 'Unrelated chat' },
    gate, { projectKey, id: 'pond', title: 'Choose a pond', conversationKey: null },
  ]), id => visible && id === 21);
  const expected = { text: 'Choose a gate', cardId: card.cardId };
  const p = (await rows.read()).projects[0];
  expect(p.nextStep).toEqual(expected);
  expect(p.cards).toHaveLength(PROJECTS_MAX_CARDS_PER_PROJECT);
  expect(p.cards.at(-1).id).toBe(card.cardId);
  expect(p.moreCards).toBe(6);
  expect(await rows.single()).toMatchObject({ cards: p.cards, nextStep: expected });
  visible = false;
  expect((await rows.read()).projects[0]).not.toHaveProperty('nextStep');
  expect(await rows.single()).not.toHaveProperty('nextStep');
});

it('restores the original card slice when just the decision audience changes on a cache hit', async () => {
  let allowed = false;
  const choice = { projectKey: 'telegram:21', conversationKey: 'telegram:22', id: 'gate', title: 'Choose a gate' };
  const rows = stepRoutes(() => board([...paving, choice]), id => {
    if (id === 22 && !allowed) throw new Error('Audience unknown');
    return true;
  });
  const original = await rows.read();
  expect(original.projects[0].nextStep).toEqual({ text: 'Paint the shed, no day yet' });
  expect(JSON.stringify(original)).not.toContain(choice.title);
  allowed = true;
  const granted = await rows.read();
  expect(granted.projects[0].cards.at(-1).id).toBe(choice.id);
  expect(granted.projects[0].nextStep).toEqual({ text: choice.title, cardId: choice.id });
  allowed = false;
  expect(await rows.read()).toEqual(original);
  allowed = true;
  expect(await rows.read()).toEqual(granted);
  expect(rows.reads()).toBe(1);
});

it('leaves the next step unknown on both reads until the waiting lane can answer', async () => {
  const choice = { projectKey: 'telegram:21', conversationKey: null, id: 'gate', title: 'Choose a gate' };
  const cut = (cards: typeof choice[]) => ({ status: 200, body: { lanes: [{ lane: 'waiting-on-you', cards, more: 1 }] } });
  const verified = cut([choice]);
  for (const source of [null, { status: 503, body: {} }, cut([]), verified]) {
    const rows = stepRoutes(() => source, () => true);
    for (const row of [(await rows.read()).projects[0], await rows.single()]) {
      if (source === verified) {
        expect(row.nextStep).toEqual({ text: choice.title, cardId: choice.id });
      } else expect(row).not.toHaveProperty('nextStep');
    }
  }
});

it('checks the decision again when access changes during the shared read', async () => {
  const choice = { projectKey: 'telegram:21', conversationKey: 'telegram:22', id: 'gate', title: 'Choose a gate' };
  let allowed = false;
  const rows = stepRoutes(() => board([...paving, choice]), id => id === 21 || allowed, async () => {
    allowed = true;
    return { schemaVersion: 1, projects: {} };
  });
  const row = (await rows.read()).projects[0];
  expect(row.nextStep).toEqual({ text: choice.title, cardId: choice.id });
  expect(row.cards.at(-1).id).toBe(choice.id);
  allowed = false;
  expect(await rows.single()).toMatchObject({ cards: row.cards, nextStep: row.nextStep });
});

it('distinguishes no upcoming step from unreadable or private milestones in one list read', async () => {
  const router = express.Router();
  const app = express().use(router);
  const due = '2032-04-09T01:00:00Z';
  const entry = (words: string, date?: string) => ({ origin: 'yours', steps: [{ words, due: date }] });
  let calls = 0;
  const deps = {
    projects: () => [11, 12, 13, 14, 15, 16, 17, 18, 19].map(id => proj({
      conversationKey: 'telegram:' + id, lastVerdict: id === 18 ? 'done-verified' : 'moving',
      pausedBy: id === 19 ? { at: due, quote: 'Rest', who: 'owner', messageRef: 'app' } : null,
    })),
    boardFor: () => board([]), bearerOk: () => true, mayNameTopic: (id: number) => id !== 17,
    now: () => Date.parse('2032-04-07T12:00:00Z'), timeZone: () => 'America/Denver',
    milestones: async () => {
      if (++calls > 1) throw new Error('unreadable');
      return { schemaVersion: 1, projects: {
        'telegram:11': entry('Sow beans', due), 'telegram:12': entry('Water on April 8', due),
        'telegram:13': entry('Order bulbs', '2032-04-01T00:00:00Z'), 'telegram:14': entry('Trim roses'),
        'telegram:16': entry('Mark beds', 'bad'), 'telegram:17': entry('Private step'),
        'telegram:18': entry('Finished step'), 'telegram:19': entry('Paused step'),
      } };
    },
  };
  const route = mountProjectsRoutes(router, deps);
  const read = async () => (await request(app).get('/work/projects').expect(200)).body.projects as ProjectRow[];
  const rows = await read();
  const get = (id: number) => rows.find(p => p.key === 'telegram:' + id)!;
  await read();
  expect(calls).toBe(1);
  expect(get(11).nextStep).toEqual({ text: 'Sow beans, April 8' });
  expect(get(12).nextStep).toEqual({ text: 'Water on April 8' });
  expect(get(14).nextStep).toEqual({ text: 'Trim roses, no day yet' });
  for (const id of [13, 15]) expect(get(id).nextStep).toBeNull();
  for (const id of [16, 17, 18, 19]) expect(get(id)).not.toHaveProperty('nextStep');
  route.invalidate();
  for (const p of await read()) expect(p).not.toHaveProperty('nextStep');
});
