/**
 * Console Promises page (docs/specs/console-features/work.md, "Promises"): the
 * sections, Home agreement, coverage honesty, the story, the actions, and the
 * shipped page in jsdom (sections, detail sheet, conversation link, deliver).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { toRow, buildPromisesPage, storyOf, backstoryOf, updateQuestionOf, nextStepOf, actionsFor, until, nextDue } from '../../dashboard/console/promises-model.js';
import { buildPromised } from '../../dashboard/console/home-model.js';
import { topicLink, renderPromises, takePromiseQuestion } from '../../dashboard/console/promises.js';
import { promiseActionLinks } from '../../dashboard/console/promise-actions.js';

const NOW = Date.parse('2026-10-25T23:30:00Z');
const ok = (data: unknown) => ({ ok: true, data });
const minsAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
const inMins = (m: number) => new Date(NOW + m * 60_000).toISOString();
const c = (over: Record<string, unknown>) => ({ id: `CMT-${Math.random().toString(36).slice(2, 7)}`, status: 'pending', owner: 'agent', blockedOn: 'none', createdAt: minsAgo(60), agentResponse: 'Do X', userRequest: 'Please X', viewSource: 'own', originMachineId: 'm1', ...over });
const mesh = (rows: unknown[]) => ok({ enabled: true, scope: 'mesh', commitments: rows });

describe('promises page model', () => {
  it('shows the local deadline on both overdue rows and only on open promises with a deadline', () => {
    const hardDeadlineAt = minsAgo(90);
    const date = new Date(hardDeadlineAt).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    const row = (over: Record<string, unknown>) => toRow(c(over), NOW).sub;
    expect(row({ hardDeadlineAt })).toContain(`was due ${date} · outcome unverified`);
    const waiting = row({ hardDeadlineAt, owner: 'user', blockedOn: 'user-input' });
    expect(waiting).toContain(`was due ${date}`);
    expect(waiting).not.toContain('outcome unverified');
    expect(row({})).not.toContain('was due');
    expect(row({ hardDeadlineAt, status: 'delivered' })).not.toContain(date);
  });

  it('fails honestly', () => {
    expect(buildPromisesPage({ ok: false, reason: 'no answer within 8 seconds' }, NOW).ok).toBe(false);
    expect(buildPromisesPage(ok({ enabled: false, commitments: [] }), NOW).reason).toContain('switched off');
  });

  it('separates missed dates from failed checks with no due date', () => {
    const rows = [
      c({ blockedOn: 'user-input' }),
      c({ status: 'violated' }),
      c({ hardDeadlineAt: minsAgo(5) }),
      c({ nextUpdateDueAt: inMins(120) }),
      c({}),
      c({ createdAt: minsAgo(60 * 24 * 30) }),
      c({ status: 'delivered', resolvedAt: minsAgo(60) }),
      c({ status: 'delivered', resolvedAt: minsAgo(60 * 24 * 10) }),
    ];
    const p = buildPromisesPage(mesh(rows), NOW, { expectedPeers: 0 });
    expect(p.counts).toEqual({ waiting: 1, high: 0, missed: 0, review: 0, dueSoon: 0, carrying: 4, handled: 1, closed: 1 });
    expect(p.headline).toBe('1 promise is waiting on you.');
  });

  it('an old Echo-owned miss stays available in the collapsed audit, not the default list', () => {
    const p = buildPromisesPage(mesh([c({ status: 'violated', hardDeadlineAt: minsAgo(60 * 24 * 91), createdAt: minsAgo(60 * 24 * 90) })]), NOW, { expectedPeers: 0 });
    expect(p.counts.missed).toBe(0);
    expect(p.counts.handled).toBe(1);
  });

  it('keeps a genuine operator dependency visible even when the record is old', () => {
    const p = buildPromisesPage(mesh([c({ owner: 'user', blockedOn: 'user-input', createdAt: minsAgo(60 * 24 * 30) })]), NOW, { expectedPeers: 0 });
    expect(p.counts.waiting).toBe(1);
    expect(p.counts.handled).toBe(0);
  });

  it('keeps an internal pipeline wake out of operator attention and states its outcome is unknown', () => {
    const internal = c({ id: 'CMT-1079', source: 'pipeline-wake-2026-10-27T17:50:02Z',
      blockedOn: 'external', hardDeadlineAt: minsAgo(60),
      userRequest: 'Pipeline wake: restore a usable fallback', agentResponse: 'Echo will check the login after reset' });
    const home = buildPromised(mesh([internal]), NOW, 0);
    const page = buildPromisesPage(mesh([internal]), NOW, { expectedPeers: 0 });
    expect(home.missedCount).toBe(0);
    expect(home.state).not.toBe('bad');
    expect(page.counts.missed).toBe(0);
    expect(page.sections.carrying[0].sub).toContain('outcome unverified');
    const lines = storyOf(internal, NOW);
    expect(lines).toContainEqual({ label: 'Internal follow-up', text: internal.userRequest });
    expect(lines.some((l) => l.label === 'You asked' || l.label === 'Due date missed')).toBe(false);
    expect(lines.find((l) => l.label === 'Current status')?.text).toContain('does not confirm');
    expect(nextStepOf(internal, NOW)).toContain('is mine');
  });

  it('agrees with Home on what is waiting on the operator', () => {
    // The Promises page lists everything waiting on the operator; Home shows only those near or past due.
    const rows = [c({ blockedOn: 'user-input', hardDeadlineAt: minsAgo(10) }), c({ owner: 'user', blockedOn: 'user-authorization', actionClass: 'deploy' }), c({ blockedOn: 'user-input', createdAt: minsAgo(60 * 24 * 20) })];
    expect(buildPromisesPage(mesh(rows), NOW, { expectedPeers: 0 }).counts.waiting).toBe(3);
    expect(buildPromised(mesh(rows), NOW, 0).count).toBe(1);
  });

  it('says when other machines are not covered', () => {
    expect(buildPromisesPage(mesh([c({})]), NOW).coverage).toContain('Only this machine');
    expect(buildPromisesPage(mesh([c({ viewSource: 'replica', originMachineId: 'm2' })]), NOW, { expectedPeers: 1 }).coverage).toContain('out of date');
    expect(buildPromisesPage(mesh([c({ viewSource: 'replica', originMachineId: 'm2', stalenessMs: 1000 })]), NOW, { expectedPeers: 1 }).coverage).toBeNull();
  });

  it('names the machine a replica row came from', () => {
    const p = buildPromisesPage(mesh([c({ viewSource: 'replica', originMachineId: 'm2', stalenessMs: 120_000 })]), NOW, { expectedPeers: 1, names: { m2: 'Mac Mini' } });
    expect(p.sections.carrying[0].sub).toContain('from Mac Mini · updated 2 min ago');
  });

  it('tells the story in plain sentences', () => {
    const lines = storyOf(c({ blockedOn: 'user-authorization', actionClass: 'prod-deploy', hardDeadlineAt: inMins(60) }), NOW);
    expect(lines.map((l) => l.label)).toEqual(['You asked', 'I promised', 'Waiting on', 'Due date']);
    expect(lines[2].text).toBe('your approval');
    const flagged = c({ status: 'violated', blockedOn: 'external', verificationMethod: 'freeform check description' });
    const plain = storyOf(flagged, NOW);
    expect(plain).toContainEqual({ label: 'Due date', text: 'No due date was recorded.' });
    expect(plain.map((l) => l.text).join(' ')).not.toContain('freeform check description');
    expect(nextStepOf(flagged, NOW)).toContain('No action is needed from you');
    const late = c({ hardDeadlineAt: minsAgo(60) });
    expect(storyOf(late, NOW).find((l) => l.label === 'Due date passed')?.text).toContain('Oct 25');
    expect(nextStepOf(late, NOW)).toContain('No action is needed from you');
  });

  it('shows a factual backstory and a specific update question', () => {
    const record = c({ userRequest: 'Make builds go live promptly', agentResponse: 'Remove the daily delay',
      hardDeadlineAt: minsAgo(60), lastProbe: { at: minsAgo(5), checked: 'Build queue', readinessSignal: 'Still delayed' } });
    const backstory = backstoryOf(record, NOW);
    expect(backstory.some((line) => line.label === 'Since then' && line.text.includes('due date passed'))).toBe(true);
    expect(backstory.some((line) => line.text.includes('Build queue — Still delayed'))).toBe(true);
    expect(updateQuestionOf(record, NOW)).toContain('Make builds go live promptly');
    expect(updateQuestionOf(record, NOW)).toContain('realistic new date');
  });

  it('offers deliver and drop on open promises, resume on paused ones, nothing on closed', () => {
    expect(actionsFor(c({}))).toEqual(['deliver', 'withdraw']);
    expect(actionsFor(c({ beaconPaused: true }))).toContain('resume');
    expect(actionsFor(c({ status: 'delivered' }))).toEqual([]);
    // The server refuses delivery of a verified promise and accepts dropping a missed one.
    expect(actionsFor(c({ status: 'verified' }))).toEqual(['withdraw']);
    expect(actionsFor(c({ status: 'violated' }))).toEqual(['withdraw']);
  });

  it.each([
    ['delivered', 'Done'],
    ['withdrawn', 'Dropped'],
    ['expired', 'Expired'],
  ])('a promise that is %s shows how it ended, never an upcoming date or a wait', (status, words) => {
    const p = buildPromisesPage(mesh([c({ status, resolvedAt: minsAgo(30), owner: 'user', blockedOn: 'user-input',
      hardDeadlineAt: inMins(600), checkInAt: inMins(120) })]), NOW, { expectedPeers: 0 });
    expect(p.sections.closed.map((r: { sub: string }) => r.sub)).toEqual([words]);
  });

  it('an open promise keeps its wait and its upcoming date', () => {
    const p = buildPromisesPage(mesh([c({ blockedOn: 'user-input', checkInAt: inMins(120) })]), NOW, { expectedPeers: 0 });
    expect(p.sections.waiting.map((r: { sub: string }) => r.sub)).toEqual(['waiting on your answer · due in 2 h']);
  });

  it('the details of a closed promise claim no wait, update or next step, and keep its history', () => {
    const labels = (over: Record<string, unknown>) => storyOf(c({ hardDeadlineAt: inMins(600), blockedOn: 'user-input', ...over }), NOW).map((l: { label: string }) => l.label);
    const closed = { status: 'delivered', resolvedAt: minsAgo(30) };
    expect(labels({ ...closed, checkInAt: inMins(120) })).toEqual(['You asked', 'I promised', 'Due date', 'Done']);
    expect(labels({ ...closed, checkInAt: minsAgo(120) })).toEqual(['You asked', 'I promised', 'Due date', 'Done']);
    expect(nextStepOf(c({ ...closed, blockedOn: 'user-input' }), NOW)).toBe('This promise is closed. No action is needed from you.');
    expect(labels({ checkInAt: inMins(120) })).toEqual(['You asked', 'I promised', 'Waiting on', 'Due date', 'Next update']);
    expect(nextStepOf(c({}), NOW)).toBe('The next step is mine. No action is needed from you.');
  });

  it('formats due times and picks the soonest real date', () => {
    expect(until(NOW + 30 * 60_000, NOW)).toBe('in 30 min');
    expect(until(NOW + 5 * 3600_000, NOW)).toBe('in 5 h');
    expect(nextDue(c({ nextUpdateDueAt: inMins(90), hardDeadlineAt: inMins(30) }))).toBe(NOW + 30 * 60_000);
  });

  it('links a main-group topic to Telegram, never an issue topic', () => {
    expect(topicLink('-1003742343280', 9210)).toBe('https://t.me/c/3742343280/9210');
    expect(topicLink('-1003742343280', 10000000850)).toBeNull();
    expect(topicLink(null, 9210)).toBeNull();
  });

  it('opens the verified GitHub review pages for the older rulebook request', () => {
    const record = c({ id: 'CMT-1043', originMachineId: 'm_03b30f5b32c6ef3eb0afd3ca7054e252',
      userRequest: 'Approve rulebook changes (2.0 PR 182, 1.x PR 2380)' });
    expect(promiseActionLinks(record)).toEqual([
      { label: 'Review 1.x PR 2380 on GitHub', href: 'https://github.com/JKHeadley/instar/pull/2380/files', primary: true },
      { label: 'View merged 2.0 PR 182', href: 'https://github.com/JKHeadley/instar-2/pull/182/files' },
    ]);
    expect(promiseActionLinks({ ...record, originMachineId: 'another-agent' })).toEqual([]);
    expect(promiseActionLinks({ ...record, userRequest: 'A different request' })).toEqual([]);
    expect(promiseActionLinks({ ...record, id: 'CMT-1122',
      userRequest: 'Confirm reworded-correction grouping after server update; land 1.x rulebook PR 2380' })).toEqual([
      { label: 'Review 1.x PR 2380 on GitHub', href: 'https://github.com/JKHeadley/instar/pull/2380/files', primary: true },
    ]);
  });

  it('accepts exact source links and refuses unsafe or guessed destinations', () => {
    const record = c({ actionLinks: [
      { label: 'Review PR', href: 'https://github.com/example/project/pull/12/files', primary: true },
      { label: 'Unsafe', href: 'javascript:alert(1)' },
      { label: 'Search results', href: 'https://github.com/pulls?q=12' },
    ] });
    expect(promiseActionLinks(record)).toEqual([{ label: 'Review PR', href: 'https://github.com/example/project/pull/12/files', primary: true }]);
  });
});

describe('promises page in a DOM', () => {
  let dom: JSDOM;
  // The page reads Date.now(); pin it to the fixtures' NOW so the rows' ages do not
  // drift with the day the suite runs. Only Date is faked — timers stay real.
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));
  afterEach(() => { vi.useRealTimers(); dom?.window.close(); });
  it('wraps both overdue dates instead of clipping them on narrow screens', async () => {
    dom = new JSDOM('<main></main>', { url: 'http://localhost/#/work/promises' });
    const doc = dom.window.document;
    Object.assign(globalThis, { window: dom.window, document: doc, location: dom.window.location,
      history: dom.window.history, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const style = doc.createElement('style');
    style.textContent = readFileSync(new URL('../../dashboard/console/console.css', import.meta.url), 'utf8');
    doc.head.append(style);
    const rows = [c({ hardDeadlineAt: minsAgo(90) }), c({ hardDeadlineAt: minsAgo(90), owner: 'user', blockedOn: 'user-input' })];
    await renderPromises(doc.querySelector('main')!, { getCommitments: async () => mesh(rows), get: async () => ok({ machines: [] }), post: vi.fn() });
    for (const id of ['waiting', 'carrying']) {
      const sub = doc.querySelector('#sec-' + id + ' .row-sub');
      expect(sub).toBeTruthy();
      expect(dom.window.getComputedStyle(sub!).whiteSpace).toBe('normal');
      expect(sub!.textContent).toContain('was due');
    }
  });

  it('offers an editable question only to the intended empty chat without sending', async () => {
    dom = new JSDOM('<main></main>', { url: 'http://localhost/#/work/promises' });
    const doc = dom.window.document;
    Object.assign(globalThis, { window: dom.window, document: doc, location: dom.window.location,
      history: dom.window.history, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const post = vi.fn();
    const main = doc.querySelector('main')!;
    const record = c({ sourceConversationKey: 'telegram:42', userRequest: 'Review the sketch' });
    await renderPromises(main, { getCommitments: async () => mesh([record]), get: async () => ok({ machines: [] }), post });
    const input = doc.createElement('textarea');
    Object.defineProperties(input, { scrollHeight: { value: 90 }, clientHeight: { value: 60 }, offsetHeight: { value: 62 } });
    doc.body.append(input);
    const view = { textInput: input, files: [] as string[], live: true, ref: { kind: 'telegram', id: '42' }, refreshQuestion: vi.fn() };
    const open = () => {
      dom.window.location.hash = '#/work/promises';
      main.querySelector<HTMLButtonElement>('#sec-carrying button.row')!.click();
      const button = doc.querySelector<HTMLButtonElement>('.promise-draft');
      expect(button).toBeTruthy();
      button!.click();
      expect(dom.window.location.hash).toBe('#/work/chats?c=telegram%3A42');
      const insert = takePromiseQuestion()!;
      expect(takePromiseQuestion()).toBeNull();
      return insert;
    };
    for (const value of ['my reply', ' ', '']) {
      input.value = value;
      open()(view, []);
      expect(input.value).toBe(value || updateQuestionOf(record, NOW));
      expect(input.style.height).toBe(value ? '' : '92px');
    }
    input.value = '';
    open()({ ...view, files: ['drawing'] }, []);
    open()(view, [{ ref: 'telegram:42' }]);
    input.readOnly = true;
    open()(view, []);
    input.readOnly = false;
    const late = open();
    dom.window.location.hash = '#/work/chats?c=telegram%3A43';
    late(view, []);
    dom.window.location.hash = '#/work/chats?c=telegram%3A42';
    late(view, []);
    expect(input.value).toBe('');
    expect(view.refreshQuestion).toHaveBeenCalledTimes(1);
    expect(post).not.toHaveBeenCalled();
  });

  it('does not ask the operator to complete an internal follow-up', async () => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/promises' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location,
      history: dom.window.history, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const internal = c({ id: 'CMT-1079', source: 'pipeline-wake-2026-10-27T17:50:02Z',
      hardDeadlineAt: minsAgo(60), blockedOn: 'external', topicId: 52075,
      userRequest: 'Pipeline wake: restore a usable fallback' });
    const main = dom.window.document.querySelector('main')!;
    await renderPromises(main, {
      getCommitments: async () => mesh([internal]),
      get: async () => ok({ selfMachineId: 'm1', machines: [{ machineId: 'm1', servesChannels: { telegram: { chatIds: ['-1003742343280'] } } }] }),
      post: async () => { throw new Error('An internal follow-up must not offer an operator completion action'); },
    });
    expect(main.querySelector('#sec-missed')).toBeNull();
    (main.querySelector('#sec-carrying button.row') as HTMLButtonElement).click();
    const sheet = dom.window.document.querySelector('.sheet')!;
    expect(sheet.textContent).toContain('My follow-up');
    expect(sheet.textContent).toContain('Internal follow-up');
    expect(sheet.textContent).toContain('Due date passed');
    expect(sheet.textContent).not.toContain('You asked');
    expect(sheet.textContent).not.toContain('Ask for an update');
    expect(sheet.querySelector('.sheet-actions button')).toBeNull();
    expect(sheet.querySelector('.sheet-actions a')?.textContent).toBe('View source conversation');
    expect(sheet.querySelector('.promise-backstory summary')?.textContent).toBe('How this came about');
  });
  it('shows the High priority section and filter chips; a review-closed row offers Undo — reopen', async () => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/promises' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location,
      history: dom.window.history, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const high = c({ priority: 'high', agentResponse: 'Send Justin the report', createdAt: minsAgo(60 * 24 * 40) });
    const low = c({ priority: 'low', agentResponse: 'Tidy the notes' });
    const closed = c({ status: 'withdrawn', resolvedAt: minsAgo(30), closedBy: 'promise-review', resolution: 'promise-review (obsolete): run ended', agentResponse: 'Old cadence row' });
    const posts: string[] = [];
    const main = dom.window.document.querySelector('main')!;
    await renderPromises(main, {
      getCommitments: async () => mesh([high, low, closed]),
      get: async () => ok({ selfMachineId: 'm1', machines: [{ machineId: 'm1' }] }),
      post: async (p: string) => { posts.push(p); return { ok: true, data: {} }; },
    });
    const rows = main.querySelectorAll('#sec-high button.row');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('Send Justin the report');
    expect(rows[0].textContent).toContain('High priority');
    const chips = [...main.querySelectorAll('.promise-filter .chip')].map((b) => b.textContent);
    expect(chips).toEqual(['All 2', 'High 1', 'Low 1']);
    (main.querySelector('#sec-closed button.row') as HTMLButtonElement).click();
    const sheet = dom.window.document.querySelector('.sheet')!;
    expect(sheet.textContent).toContain('Undo — reopen');
    expect(sheet.textContent).toContain('My promise review');
  });
  it('tells the operator that a failed read is still being retried', async () => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>');
    Object.assign(globalThis, { document: dom.window.document, window: dom.window, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const main = dom.window.document.querySelector('main')!;
    await renderPromises(main, {
      getCommitments: async () => ({ ok: false, reason: 'no answer within 25 seconds' }),
      get: async () => ({ ok: true, data: { machines: [] } }),
      post: async () => ({ ok: false, reason: 'unused' }),
    });
    expect(main.querySelector('.page-title')!.textContent).toBe('Still checking promises');
    expect(main.textContent).toContain('Trying again automatically while this page is open.');
    expect(main.textContent).toContain('no answer within 25 seconds');
  });

  it('opens an active deep link once, then clears it when the promise is handled', async () => {
    const posted: string[] = [];
    let sent: unknown;
    const rows = [c({ id: 'CMT-1', blockedOn: 'user-input', topicId: 9210, agentResponse: 'Need your pick' }), c({ id: 'CMT-2' }),
      c({ id: 'CMT-3', status: 'violated', blockedOn: 'external', topicId: 9210, verificationMethod: 'freeform text' })];
    dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/promises?id=CMT-1&origin=m1' });
    const g = globalThis as Record<string, unknown>;
    Object.assign(g, { window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    dom.window.localStorage.setItem('instar_token', 't');
    g.fetch = async (url: string, opts?: { method?: string; body?: string }) => {
      if (opts && opts.method === 'POST') {
        posted.push(url);
        sent = JSON.parse(opts.body ?? '{}');
        rows[0].status = 'delivered';
        rows[0].resolvedAt = new Date().toISOString();
        return { ok: true, status: 200, json: async () => ({ delivered: true }) };
      }
      const table: Record<string, unknown> = {
        '/sessions': { sessions: [] },
        '/health': { project: { name: 'echo' } },
        '/commitments?scope=mesh': { enabled: true, scope: 'mesh', commitments: rows },
        '/pool': { selfMachineId: 'm1', machines: [{ machineId: 'm1', nickname: 'Mac Studio', servesChannels: { telegram: { chatIds: ['-1003742343280'] } } }] },
      };
      const body = table[url];
      return body === undefined ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(body)) };
    };
    vi.resetModules();
    await import('../../dashboard/console/console.js');
    for (let i = 0; i < 15; i++) await new Promise((r) => setTimeout(r, 20));
    const doc = dom.window.document;
    expect(doc.querySelector('.page-title')!.textContent).toBe('1 promise is waiting on you.');
    expect(doc.querySelectorAll('#sec-waiting button.row')).toHaveLength(1);
    expect(doc.querySelector('#sec-carrying .list-rows')!.hasAttribute('hidden')).toBe(true);
    expect(doc.querySelector('.sheet')).not.toBeNull();
    const link = doc.querySelector('.sheet-actions a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://t.me/c/3742343280/9210');
    const done = [...doc.querySelectorAll('.sheet-actions button')].find((b) => b.textContent === 'I handled this') as HTMLButtonElement;
    done.click();
    const confirmGo = [...doc.querySelectorAll('.confirm-row button')].find((b) => b.textContent === 'I handled this') as HTMLButtonElement;
    confirmGo.click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 10));
    // The holding machine is always named: the same id can exist on several machines and a
    // bare id is refused as ambiguous (the 2026-11-01 Approve bug).
    expect(posted).toEqual(['/commitments/CMT-1/deliver?origin=m1']);
    expect(sent).toEqual({ evidence: 'Closed by hand on the page.' }); // the server refuses a close without a word
    expect(doc.querySelector('.action-status')!.textContent).toBe('Marked as done.');
    await new Promise((r) => setTimeout(r, 750));
    expect(dom.window.location.hash).toBe('#/work/promises');
    expect(doc.querySelector('.sheet')).toBeNull();
    expect(doc.querySelector('#sec-waiting button.row')).toBeNull();
    dom.window.location.hash = '#/work/promises?id=CMT-1&origin=m1';
    dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 100));
    expect(doc.querySelector('.sheet')).toBeNull();
    expect(dom.window.location.hash).toBe('#/work/promises');
    ([...doc.querySelectorAll('#sec-carrying button.row')].find((b) => b.textContent?.includes('needs an update')) as HTMLButtonElement).click();
    const review = doc.querySelector('.sheet')!;
    expect(review.textContent).toContain('My follow-up');
    expect(review.textContent).toContain('No due date was recorded.');
    expect(review.textContent).toContain('No action is needed from you');
    expect(review.querySelector('.raw')).toBeNull();
    expect(review.textContent).not.toContain('verificationMethod');
    expect(review.querySelector('.promise-backstory')).not.toBeNull();
    expect(review.querySelector('.sheet-actions a')?.textContent).toBe('Optional: copy a question and open chat');
    (review.querySelector('.sheet-actions a') as HTMLAnchorElement).click();
    expect((review.querySelector('.promise-question-wrap') as HTMLElement).hidden).toBe(false);
    expect((review.querySelector('.promise-question') as HTMLTextAreaElement).value).toContain('What is the current status');
  });
});

describe('a machine that sent no promises is named, without claiming it failed', () => {
  it('names the silent machine and says it may simply have none', async () => {
    const { buildPromisesPage } = await import('../../dashboard/console/promises-model.js');
    const now = Date.now();
    const res = { ok: true, data: { enabled: true, scope: 'mesh', commitments: [
      { id: 'r1', status: 'pending', owner: 'agent', blockedOn: 'none', createdAt: new Date(now - 60_000).toISOString(), agentResponse: 'x', viewSource: 'replica', originMachineId: 'm-mini', stalenessMs: 1000 },
    ] } };
    const page = buildPromisesPage(res as never, now, { expectedPeers: 2, peerIds: ['m-mini', 'm-mama'], names: { 'm-mini': 'Mac Mini', 'm-mama': 'Mama PC' } });
    expect(JSON.stringify(page)).toContain('No promises came from Mama PC. It may have none, or may not have answered.');
    expect(JSON.stringify(page)).not.toContain('not represented');
  });
});

describe('a promise waiting on the operator offers no Approve / Decline (Justin 2026-11-02)', () => {
  it('points to the conversation instead', () => {
    expect(nextStepOf({ status: 'pending', blockedOn: 'user-authorization', owner: 'user' }, Date.now())).toBe('This is waiting on you. Reply in the conversation when you can.');
  });
});

describe('a priority filter does not hide that something waits on the operator', () => {
  const waits = (priority: string | undefined) => c({ priority, blockedOn: 'user-input', userRequest: 'Made-up question' });
  const top = (rows: unknown[], priority: string) => {
    const { headline, sub, tone } = buildPromisesPage(mesh(rows) as never, NOW, { expectedPeers: 0, priority });
    return { headline, sub, tone };
  };
  const HIGH = 'Showing open promises with high priority.';

  it.each([
    ['one waits outside the filter', [waits('normal')], 'high', 'Nothing with high priority is waiting on you, but 1 other promise is.', HIGH, 'attn'],
    ['several wait outside it', [waits('normal'), waits('low'), c({ priority: 'high' })], 'high', 'Nothing with high priority is waiting on you, but 2 other promises are.', HIGH, 'attn'],
    ['inside and outside', [waits('high'), waits('normal')], 'high', '1 promise with high priority is waiting on you, and 1 other.', HIGH, 'attn'],
    ['only inside', [waits('high'), waits('high')], 'high', '2 promises with high priority are waiting on you.', HIGH, 'attn'],
    ['not assessed', [waits('high'), waits(undefined)], 'unset', '1 promise without a priority is waiting on you, and 1 other.', 'Showing open promises without a priority.', 'attn'],
    ['nothing waits at all: the filter is still named', [c({ priority: 'normal' })], 'high', 'Nothing is waiting on you.', HIGH, 'muted'],
  ])('%s', (_name, rows, priority, headline, sub, tone) => {
    expect(top(rows, priority)).toEqual({ headline, sub, tone });
  });

  it('without a filter the words are as before', () => {
    expect(top([waits('high'), waits('normal')], 'all')).toEqual({ headline: '2 promises are waiting on you.', sub: '', tone: 'attn' });
    expect(top([c({})], 'all')).toMatchObject({ headline: 'Nothing is waiting on you.', sub: '' });
  });

  it('the page itself: the last high promise is gone, the filter is still in the address', async () => {
    const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/promises?p=high' });
    for (const [k, v] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage })) vi.stubGlobal(k, v);
    try {
      const closed = c({ status: 'delivered', priority: 'normal', resolvedAt: new Date().toISOString() });
      const main = dom.window.document.querySelector('main')!;
      await renderPromises(main, { getCommitments: async () => mesh([waits('normal'), closed]), get: async () => ok({ machines: [] }) } as never);
      expect(main.querySelector('.page-title')!.textContent).toBe('Nothing with high priority is waiting on you, but 1 other promise is.');
      expect(main.textContent).toContain(HIGH);
      expect([...main.querySelectorAll('.promise-filter .chip')].map((b) => b.textContent)).toEqual(['All 1', 'Normal 1']);
      expect(main.querySelectorAll('#sec-closed button.row')).toHaveLength(1); // closed ones are listed whatever the filter
    } finally { vi.unstubAllGlobals(); dom.window.close(); }
  });
});
