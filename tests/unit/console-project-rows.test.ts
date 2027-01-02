/**
 * The console's project rows that say something (docs/specs/work-door-project-rows.md §3.1, §3.2; server side PR #3396).
 * Rows are built by the server's own composeProjects, so the console reads the real shape: the latest report, why it waits
 * on the owner, why it stopped, when it was and will be checked, each done item's words, Ask for an update (no PIN), and a
 * plain pointer to the phone for Pause / Mark checked / Finish (Face ID taps the console PIN cannot stand in for, decisions
 * 6 and 8). A row from an older server (no `actions`) shows none of it.
 */
// @ts-nocheck — the console modules are browser-native ESM (.js), no types.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { composeProjects, type CosProjectRow } from '../../src/server/workProjectsRoutes.js';
import { projectsView, checkAnswerWords } from '../../dashboard/console/projects-model.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const CK = 'telegram:144900';
const T0 = Date.parse('2026-11-18T08:05:00Z');
const MIN = 60_000;
const ctxNow = { here: true, tickMs: 14 * MIN, now: T0 + 5 * MIN };
const row = (over: Partial<CosProjectRow> = {}): CosProjectRow => ({
  conversationKey: CK, title: 'Rows', goal: 'Project rows that say something.', lastVerdict: 'waiting-on-user', lastCheckAt: new Date(T0).toISOString(), parked: false,
  doneDefinition: [{ id: 'pr', text: 'PR merged', kind: 'deterministic' }, { id: 'feel', text: 'Feels right on a phone', kind: 'judgment', certify: 'owner-confirms' }],
  doneItems: { pr: 'pass' }, nextCheckAt: new Date(T0 + 24 * 60 * MIN).toISOString(), breakerTripped: false, restartsWithoutProgress: 0, ownerChecks: {}, bindingRef: '5.0.m_a',
  lastReport: { at: new Date(T0).toISOString(), note: 'every deterministic done item passes; judgment items pending', verdict: 'waiting-on-user' }, ...over,
} as CosProjectRow);
const viewOf = (r: CosProjectRow) => { const v = projectsView(composeProjects([r], null, ctxNow), ctxNow.now); return [...v.active, ...(v.paused ?? [])][0]; };

describe('a row that says something', () => {
  it('waiting on you: says why, marks the judged item as waiting (never failed), and points to the phone', () => {
    const v = viewOf(row());
    expect(v.waitingLine).toBe('Every automatic check passes. It needs you to check 1 item.');
    expect(v.doneItems.map((i) => [i.text, i.mark, i.words])).toEqual([['PR merged', 'pass', 'Passes'], ['Feels right on a phone', 'waiting', 'Waiting for you to check']]);
    expect(v.phoneLine).toBe('On your phone you can pause it and check the items only you can judge (each needs Face ID).');
    expect(v.finishWhy).toBe('1 item still needs your check.');
    expect(v.checkNow).toEqual({ allowed: true, why: null });
    expect(v.checksLine).toMatch(/^Last checked .+ · next check /);
  });
  it('once the owner checked the rest, the phone line offers Finish and the item reads as done', () => {
    const v = viewOf(row({ ownerChecks: { feel: { at: new Date(T0).toISOString(), who: 'owner' } } }));
    expect(v.doneItems[1]).toMatchObject({ mark: 'pass', words: 'Checked by you' });
    expect(v.phoneLine).toBe('On your phone you can pause it and finish it (each needs Face ID).');
    expect(v.finishWhy).toBeNull();
  });
  it('a moving project shows its latest report, unconfirmed reports say so', () => {
    const v = viewOf(row({ lastVerdict: 'unknown', lastReport: { at: new Date(T0).toISOString(), note: 'It looks stalled.', verdict: 'unknown' } }));
    expect(v.waitingLine).toBeNull();
    expect(v.reportLine).toMatch(/^Not confirmed: It looks stalled\.$/);
  });
  it('a stopped project says why it stopped', () => {
    const v = viewOf(row({ parked: true, lastVerdict: 'stalled', restartsWithoutProgress: 3 }));
    expect(v.stoppedLine).toMatch(/^I restarted it 3 times without progress, so I stopped\./);
  });
  it('the phone line names an item check only when the phone can make one', () => {
    const dup = { conversationKey: CK, doneDefinition: [{ id: 'pr', text: 'PR merged', kind: 'deterministic' }, { id: 'feel', text: 'Feels right', kind: 'judgment' }, { id: 'feel', text: 'Reads well', kind: 'judgment' }] };
    expect(viewOf(row(dup)).phoneLine).not.toMatch(/check the items/);
    const deleg = { doneDefinition: [{ id: 'pr', text: 'PR merged', kind: 'deterministic' }, { id: 'docs', text: 'Docs read well', kind: 'judgment', certify: 'agent-may-certify' }] };
    expect(viewOf(row(deleg)).phoneLine).toMatch(/check the items only you can judge/);
  });
  it('a paused project: the phone can resume it, Ask is refused with the server\'s reason, the pause says where it came from', () => {
    const v = viewOf(row({ pausedBy: { who: 'owner', at: new Date(T0).toISOString(), quote: 'Paused in the Instar app.', messageRef: 'instar-app:dev1' } }));
    expect(v.state).toBe('paused');
    expect(v.phoneLine).toMatch(/^On your phone you can resume it/);
    expect(v.checkNow).toEqual({ allowed: false, why: 'It is paused.' });
    expect(v.pausedLine).toMatch(/in the Instar app: "Paused in the Instar app\."$/);
  });
  const at = new Date(T0).toISOString();
  const m = (over = {}) => ({ id: 'feel', state: 'measuring', moved: true, condition: 'Two green runs', why: 'A test result', deadline: at, report: null, designatedAt: at, designatedBy: 'echo-chief', reviewedIn: 'telegram:777', noticeDelivered: true, restore: 'https://studio.example/restore?t=abc', ...over });
  it('an item agents measure is not counted as waiting for the owner, and Finish says why it is not ready', () => {
    const r = row({ lastVerdict: 'moving', measured: [m()] });
    expect(composeProjects([r], null, ctxNow).projects[0].done.waitingForYou).toBe(0);
    const v = viewOf(r);
    expect(v.doneItems[1]).toMatchObject({ mark: 'waiting', words: 'Agents are measuring it' });
    expect(v.doneItems[1].measured.restore).toBe('https://studio.example/restore?t=abc');
    expect(v.finishWhy).toBe('Agents are still measuring 1 item.');
  });
  it('a met item reads as met with its evidence and Finish opens; before the notice arrives it still waits on the owner', () => {
    const met = viewOf(row({ lastVerdict: 'moving', measured: [m({ state: 'evidence-met', report: { met: true, evidence: 'run 12 and 13', at } })] }));
    expect(met.doneItems[1]).toMatchObject({ mark: 'pass', words: 'Met, measured by agents' });
    expect(met.doneItems[1].measured.result).toMatch(/^Met \(.+\): run 12 and 13$/);
    expect(met.finishWhy).toBeNull();
    expect(met.stateWords).toBe('Complete by measurement · Open');
    const failing = viewOf(row({ lastVerdict: 'moving', doneItems: { pr: 'fail' }, measured: [m({ state: 'evidence-met', report: { met: true, evidence: 'x', at } })] }));
    expect(failing.stateWords).toBe('Moving');
    const r = row({ measured: [m({ state: 'owner-decision', moved: false, noticeDelivered: false })] });
    expect(composeProjects([r], null, ctxNow).projects[0].done.waitingForYou).toBe(1);
    expect(viewOf(r)).toMatchObject({ finishWhy: '1 item still needs your check.' });
    expect(viewOf(r).doneItems[1].words).toBe('Waiting for you to check');
  });
  it('only an https restore link is offered', () => {
    for (const restore of ['javascript:alert(1)', 'http://localhost:4042/x', null]) expect(viewOf(row({ measured: [m({ restore })] })).doneItems[1].measured.restore).toBeNull();
  });
  it('a row from an older server (no actions) keeps its old shape and adds nothing', () => {
    const old = { projects: [{ key: CK, title: 'Rows', state: 'moving', stateWords: 'Moving', done: { items: [{ text: 'PR merged', state: 'pass' }], met: 1, total: 1 } }] };
    const v = projectsView(old).active[0];
    expect([v.reportLine, v.waitingLine, v.stoppedLine, v.checksLine, v.checkNow, v.phoneLine, v.finishWhy]).toEqual([null, null, null, null, null, null, null]);
    expect(v.doneItems[0]).toMatchObject({ mark: 'pass', words: null });
  });
});

describe('check deadline wording', () => {
  it.each([-1, 0, 1])('distinguishes a future, due and overdue check at offset %s', (offset) => {
    const now = Date.now() + 14 * 24 * 60 * MIN;
    const deadline = now - offset;
    const value = row({ lastCheckAt: new Date(now - 60 * MIN).toISOString(), nextCheckAt: new Date(deadline).toISOString() });
    const v = projectsView(composeProjects([value], null, { ...ctxNow, now }), now).active[0];
    expect(v.checksLine).toContain(offset < 0 ? 'next check ' : offset === 0 ? 'automatic check due now' : 'automatic check overdue since ');
    expect(v.checksLine).toContain('Last checked ');
  });
  it('preserves an explicit request and a pause instead of calling either overdue', () => {
    const past = new Date(ctxNow.now - MIN).toISOString();
    expect(viewOf(row({ nextCheckAt: past, checkRequested: true })).checksLine).toContain('You asked for an update');
    expect(viewOf(row({ nextCheckAt: past, pausedBy: { who: 'owner', at: past, quote: 'Take a break.', messageRef: 'app:pause' } })).checksLine).toContain('Paused, so it is not checked');
  });
});

describe('what Ask for an update answered', () => {
  it('checked now, queued with the server\'s words, or the refusal\'s words', () => {
    expect(checkAnswerWords(200, { ok: true, queued: false })).toEqual({ ok: true, words: 'Checked just now.' });
    expect(checkAnswerWords(202, { ok: true, queued: true, words: 'The Chief of Staff will check it on its next round, within about 30 minutes.' }).words).toMatch(/within about 30 minutes/);
    expect(checkAnswerWords(409, { error: 'paused', detail: 'It is paused.' })).toEqual({ ok: false, words: 'It is paused.' });
    expect(checkAnswerWords(0, {})).toEqual({ ok: false, words: 'The server could not be reached. Nothing was asked.' });
  });
});

// ── the shipped section in jsdom ──────────────────────────────────────────────
let posts: { url: string; body: any }[] = [];
let answer: any = { status: 200, data: { ok: true, queued: false } };
function installDom() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/dashboard/console/#/work/board', pretendToBeVisual: true });
  const w: any = dom.window;
  for (const k of ['document', 'location', 'history', 'HTMLElement', 'Node', 'CSS', 'MutationObserver', 'getSelection', 'requestAnimationFrame', 'cancelAnimationFrame']) if (k in w) (globalThis as any)[k] = w[k];
  (globalThis as any).window = w;
  (globalThis as any).localStorage = w.localStorage;
  (globalThis as any).fetch = vi.fn(async (url: string, opts: any = {}) => {
    if (opts.method === 'POST') { posts.push({ url: String(url), body: JSON.parse(opts.body) }); return { ok: answer.status < 300, status: answer.status, json: async () => answer.data }; }
    return { ok: false, status: 404, json: async () => ({}) };
  });
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('the section', () => {
  beforeEach(() => { installDom(); posts = []; answer = { status: 200, data: { ok: true, queued: false } }; });
  async function section(r = row()) {
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    const s = projectsSection(composeProjects([r], null, ctxNow));
    document.body.replaceChildren(s);
    return s;
  }
  it('the folded row says why it waits on you; the opened row has the checks, the items\' words and the phone pointer', async () => {
    const s = await section();
    const summary = s.querySelector('.project-summary');
    expect(summary.textContent).toContain('Every automatic check passes. It needs you to check 1 item.');
    const body = s.querySelector('.project-body').textContent;
    expect(body).toContain('Waiting for you to check');
    expect(body).toMatch(/Last checked .+ · automatic check overdue since /); // the sample's check lies in the past
    expect(body).toContain('On your phone you can pause it and check the items only you can judge (each needs Face ID).');
    expect([...s.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Ask for an update']); // no Pause / Finish here
    // Said once, nothing lost: the folded line is not repeated, and the report is added because it is not that line.
    expect(s.textContent.split('It needs you to check 1 item.').length - 1).toBe(1);
    expect(body).toContain('Latest report: Every automatic check passes; the items only you can judge are waiting for you.');
  });
  it('a stopped project: its sign folded, the reason and the report once opened; a paused one shows the refusal in place of the button', async () => {
    const s = await section(row({ parked: true, lastVerdict: 'stalled', restartsWithoutProgress: 3, lastReport: { at: new Date(T0).toISOString(), note: 'The build fails at signing.', verdict: 'stalled' } }));
    expect(s.querySelector('.project-summary').textContent).not.toContain('I restarted it');
    expect(s.querySelector('.project-mark').textContent).toBe('■');
    expect(s.querySelector('.project-body').textContent.split('I restarted it 3 times without progress').length - 1).toBe(1);
    expect(s.querySelector('.project-body').textContent).toContain('Latest report: The build fails at signing.');
    const p = await section(row({ pausedBy: { who: 'owner', at: new Date(T0).toISOString(), quote: 'Hold it.', messageRef: '[source: x]' } }));
    expect(p.querySelector('.project-check-now')).toBeNull();
    expect(p.querySelector('.project-checks').textContent).toContain('It is paused.');
  });

  it('what it last worked on stands in the opened row, not in the folded one', async () => {
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    const s = projectsSection({ couldNotCheck: [], projects: [{ key: 'telegram:1', title: 'Kite', state: 'moving', stateWords: 'Moving', lastWork: { text: 'Mended the kite.', at: new Date().toISOString() } }] });
    expect(s.querySelector('.project-body .project-last-work').textContent).toMatch(/^Last worked on \(today \d\d:\d\d\): Mended the kite\.$/);
    expect(s.querySelector('.project-summary').textContent).not.toContain('Mended');
  });

  const report = 'Not confirmed: Both reads came back empty.';
  const onlyReport = () => row({ lastVerdict: 'unknown', lastReport: { at: new Date(T0).toISOString(), note: 'Both reads came back empty.', verdict: 'unknown' } });
  it('a row with only a report shows none of it folded; opened it stands there once, in full', async () => {
    const s = await section(onlyReport());
    expect(s.querySelector('.project-report')).toBeNull();
    expect(s.querySelector('.project-summary').textContent).not.toContain('Both reads');
    expect(s.querySelector('.project-latest').textContent).toBe(`Latest report: ${report}`);
    expect(s.textContent.split('Both reads').length - 1).toBe(1);
  });
  it('folded, a row is its sign, its name and its state in words; the counts and the purpose stand in the opened row', async () => {
    const s = await section(onlyReport());
    const summary = s.querySelector('.project-summary');
    expect([...summary.querySelectorAll('.project-text > *')].map((n) => n.textContent)).toEqual(['Rows', summary.querySelector('.project-state').textContent]);
    expect(summary.querySelector('.project-state').textContent).not.toBe('');
    expect(summary.querySelector('.project-state').hasAttribute('aria-hidden')).toBe(false);
    expect(summary.querySelector('.project-mark').getAttribute('aria-hidden')).toBe('true');
    expect(summary.textContent).not.toMatch(/of 2 done|Project rows that say something/);
    expect(s.querySelector('.project-body .project-facts').textContent).toMatch(/ · 1 of 2 done$/);
    expect(s.querySelector('.project-goal').textContent).toBe('Project rows that say something.');
  });
  it('what needs you comes first, then stopped, then stalled, then the rest; two projects with one name stay two', async () => {
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    const at = (n: number, title: string, over: Partial<CosProjectRow> = {}) => row({ conversationKey: `telegram:${n}`, title, lastVerdict: 'moving', ...over });
    const s = projectsSection(composeProjects([at(1, 'Kites'), at(2, 'Kites'), at(3, 'Boats', { lastVerdict: 'stalled' }), at(4, 'Bread', { parked: true, lastVerdict: 'stalled', restartsWithoutProgress: 3 }), at(5, 'Shelf', { lastVerdict: 'waiting-on-user' })], null, ctxNow));
    const rows = [...s.querySelectorAll('.project-row')].map((d: any) => [d.getAttribute('data-project'), d.querySelector('.project-mark').textContent]);
    expect(rows.slice(0, 3)).toEqual([['telegram:5', '!'], ['telegram:4', '■'], ['telegram:3', '×']]);
    expect(rows.slice(3).map((r) => r[0]).sort()).toEqual(['telegram:1', 'telegram:2']);
    expect(new Set(rows.map((r) => r[1])).size).toBe(4);
  });
  it('adds one line before the facts without losing the pause date or quote or changing the summary', async () => {
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    const at = new Date(T0).toISOString();
    const pause = row({ pausedBy: { who: 'owner', at, quote: 'Garden notes', messageRef: 'instar-app:tap' } });
    const paused = projectsSection(composeProjects([pause], null, ctxNow)).querySelector('.project-body');
    const day = new Date(T0).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    expect(paused.textContent).toContain('You paused it on ' + day + ' in the Instar app: "Garden notes"');
    const data = composeProjects([row({ lastVerdict: 'moving', lastReport: null })], null, ctxNow);
    const folded = projectsSection(data).querySelector('.project-row summary').textContent;
    data.projects[0].stopCause = 'The last request to resume work was declined.';
    const project = projectsSection(data).querySelector('.project-row');
    expect(project.querySelector('summary').textContent).toBe(folded);
    expect(project.querySelector('.project-body > .need-sub:first-child')?.textContent).toBe(data.projects[0].stopCause);
    expect(project.querySelector('.project-body > :nth-child(2)').classList.contains('project-facts')).toBe(true);
  });
  it('every state has its own sign: a project that only says it is done never carries the sign of a finished one', async () => {
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    const states = ['waiting-on-you', 'stopped-retrying', 'stalled', 'drifting', 'claims-done', 'moving', 'quiet', 'unknown', 'paused', 'done'];
    const s = projectsSection({ couldNotCheck: [], projects: states.map((state, i) => ({ key: `telegram:${i + 1}`, title: `Kite ${i + 1}`, state, stateWords: state })) });
    const signs = Object.fromEntries([...s.querySelectorAll('.project-row')].map((d: any) => [d.querySelector('.project-state').textContent, d.querySelector('.project-mark').textContent]));
    expect(Object.keys(signs).sort()).toEqual([...states].sort());
    expect(new Set(Object.values(signs)).size).toBe(states.length);
    expect([signs.done, signs['claims-done']]).toEqual(['✓', '◐']);
  });
  it('a question mark means a check that gave no answer; a project that is only on record carries a calm dot', async () => {
    const s = await section(onlyReport());
    expect(s.querySelector('.project-mark').textContent).toBe('?');
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    const recorded = projectsSection(composeProjects([], null, ctxNow, { topics: [{ conversationKey: 'telegram:101', title: 'Harbour Lights' }], couldNotCheck: [] }));
    const older = projectsSection({ couldNotCheck: [], projects: [{ key: CK, title: 'Rows', state: 'unknown', stateWords: 'Not known', lastCheckAt: new Date(T0).toISOString() }] });
    expect(older.querySelector('.project-mark').textContent).toBe('?'); // an older server sends no actions, but it did check
    expect([recorded.querySelector('.project-mark').textContent, recorded.querySelector('.project-state').textContent]).toEqual(['•', "Couldn't check: the last message in its conversation is not known here"]);
  });
  it('every row carries one sign that it opens, which turns with the row and is not read aloud', async () => {
    const s = await section(onlyReport());
    const d = s.querySelector('.project-row');
    for (const open of [false, true, false]) {
      d.open = open;
      const signs = s.querySelectorAll('.project-row > .project-summary > .chev');
      expect([signs.length, signs[0].getAttribute('aria-hidden')]).toEqual([1, 'true']);
    }
    const css = readFileSync(path.join(CONSOLE, 'console.css'), 'utf8');
    expect(css).toMatch(/\.project-row\[open\] > \.project-summary \.chev \{ transform: rotate\(90deg\); \}/);
  });
  it('the row stays a native fold the keyboard opens, and stays open when the page reads the projects again', async () => {
    const s = await section(onlyReport());
    const d = s.querySelector('.project-row');
    expect([d.tagName, d.firstElementChild.tagName, d.open]).toEqual(['DETAILS', 'SUMMARY', false]);
    d.open = true; d.dispatchEvent(new (window as any).Event('toggle'));
    expect((await section(onlyReport())).querySelector('.project-row').open).toBe(true);
    const again = document.querySelector('.project-row') as any;
    again.open = false; again.dispatchEvent(new (window as any).Event('toggle'));
    expect((await section(onlyReport())).querySelector('.project-row').open).toBe(false);
  });

  it('Ask for an update sends the key with no PIN and says what happened', async () => {
    answer = { status: 202, data: { ok: true, queued: true, words: 'The Chief of Staff will check it on its next round, within about 30 minutes.' } };
    const s = await section();
    s.querySelector('.project-check-now').click();
    for (let i = 0; i < 4; i++) await tick();
    expect(posts).toEqual([{ url: '/work/projects/check', body: { key: CK } }]);
    expect(s.querySelector('.project-check-status').textContent).toMatch(/within about 30 minutes/);
  });
  it('a measured item folds its evidence, with the owner\'s own link to take it back', async () => {
    const at = new Date(T0).toISOString();
    const s = await section(row({ lastVerdict: 'moving', measured: [{ id: 'feel', state: 'measuring', moved: true, condition: 'Two green runs', why: 'A test result', deadline: at, report: null, designatedAt: at, designatedBy: 'echo-chief', reviewedIn: 'telegram:777', noticeDelivered: true, restore: 'https://studio.example/restore?t=abc' }] }));
    expect(s.querySelector('.project-measured').open).toBe(false);
    const a = s.querySelector('.project-restore');
    expect([a.textContent, a.getAttribute('href'), a.getAttribute('rel')]).toEqual(['This is my decision', 'https://studio.example/restore?t=abc', 'noopener noreferrer']);
    expect(s.querySelector('.project-measured').textContent).not.toContain('telegram:777');
  });
  it('a refusal is said in the server\'s words', async () => {
    answer = { status: 409, data: { error: 'paused', detail: 'It is paused.' } };
    const s = await section();
    s.querySelector('.project-check-now').click();
    for (let i = 0; i < 4; i++) await tick();
    expect(s.querySelector('.project-check-status').textContent).toBe('It is paused.');
  });
});

describe('after Ask for an update the section refreshes', () => {
  beforeEach(() => { installDom(); posts = []; vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());
  it('the answer and an open Finished fold survive the refresh', async () => {
    const done = { schemaVersion: 1, projects: [{ ...composeProjects([row()], null, ctxNow).projects[0], state: 'done', stateWords: 'Done' }], notInProject: [], sources: [], complete: true, couldNotCheck: [] };
    answer = { status: 200, data: { ok: true, queued: false } };
    (globalThis as any).fetch = vi.fn(async (url: string, opts: any = {}) => {
      if (opts.method === 'POST') { posts.push({ url: String(url), body: JSON.parse(opts.body) }); return { ok: true, status: 200, json: async () => answer.data }; }
      return { ok: true, status: 200, json: async () => done };
    });
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    document.body.replaceChildren(projectsSection(done));
    const fold = document.querySelector('.projects-finished') as any;
    fold.open = true; fold.dispatchEvent(new (window as any).Event('toggle'));
    document.querySelector('.project-check-now').dispatchEvent(new (window as any).MouseEvent('click', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(1500);
    expect((document.querySelector('.projects-finished') as any).open).toBe(true);
    expect(document.querySelector('.project-check-status').textContent).toBe('Checked just now.');
  });
  it('paused projects stand in one closed fold at the end, named with their day; it opens for a link and stays open', async () => {
    const p = (key: string, state: string, stateWords: string) => ({ key, title: `🪁 ${key}`, state, stateWords });
    const data = { projects: [p('telegram:81', 'moving', 'Moving'), p('telegram:82', 'paused', 'Paused since Nov 2'), p('telegram:83', 'paused', 'Pause date unknown'), p('telegram:84', 'done', 'Done')], couldNotCheck: [] };
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    const s = projectsSection(data);
    expect(s.querySelector('.list-count').textContent).toBe('4');
    const folds = [...s.querySelectorAll('.projects-fold')] as any[];
    expect(folds.map((f) => [f.querySelector('summary').textContent, f.className, f.querySelectorAll('.project-row').length])).toEqual([
      ['Paused (2)›', 'projects-fold projects-paused', 2], ['Finished (1)›', 'projects-fold projects-finished', 1]]);
    expect(folds[0].open).toBe(false);
    expect([...folds[0].querySelectorAll('.project-state')].map((x: any) => x.textContent)).toEqual(['Paused since Nov 2', 'Pause date unknown']);
    const linked = projectsSection(data, { openKey: 'telegram:83' }).querySelector('.projects-paused') as any;
    expect([linked.open, linked.querySelector('[data-project="telegram:83"]').open, linked.querySelector('[data-project="telegram:82"]').open]).toEqual([true, true, false]);
    linked.dispatchEvent(new (window as any).Event('toggle'));
    expect((projectsSection(data).querySelector('.projects-paused') as any).open).toBe(true);
  });
  it('shows the status on its own line on phones for every project including paused projects', () => {
    const css = readFileSync(path.join(CONSOLE, 'console.css'), 'utf8');
    expect(css).toMatch(/\.projects-section \.project-text > \.project-state \{[^}]*flex: 0 0 100%/);
    expect(css).not.toMatch(/\.project-state\s*\{[^}]*(?:clip:|(?:width|height):\s*1px|display:\s*none|visibility:\s*hidden)/);
  });
});

describe('what a project last worked on', () => {
  const answer = (lastWork?: unknown) => ({ couldNotCheck: [], projects: [{ key: 'telegram:1', title: 'Kite', state: 'moving', stateWords: 'Moving', ...(lastWork ? { lastWork } : {}) }] });
  const now = new Date(2026, 10, 19, 14, 20).getTime();
  const line = (lastWork?: unknown) => projectsView(answer(lastWork), now).active[0].workLine;
  it('names the time, also when it was yesterday; without a summary or a readable time there is no line', () => {
    expect(line({ text: 'Mended the kite.', at: new Date(2026, 10, 19, 14, 5).toISOString() })).toBe('Last worked on (today 14:05): Mended the kite.');
    expect(projectsView(answer({ text: 'Mended the kite.', at: new Date(2026, 10, 18, 23, 50).toISOString() }), new Date(2026, 10, 19, 0, 30).getTime()).active[0].workLine).toMatch(/^Last worked on \(Nov 18 23:50\): /);
    for (const none of [undefined, { text: '', at: new Date(now).toISOString() }, { text: 'Mended the kite.', at: 'soon' }]) expect(line(none)).toBeNull();
  });
});


it('shows neutral words for waiting and unread project states on the Work list', () => {
  const v = projectsView({ projects: [
    { key: 'telegram:1', state: 'moving', stateWords: 'All steps waiting' },
    { key: 'telegram:2', state: 'unknown' },
  ] });
  expect(v.active).toMatchObject([
    { stateWords: 'All steps waiting', tone: 'quiet' },
    { stateWords: 'Unknown', tone: 'quiet' },
  ]);
});

it('links the decision once and leaves unknown steps out of the project summary', async () => {
  installDom();
  const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
  const p = composeProjects([row()], null, ctxNow).projects[0];
  const text = p.waitingOnYou.why;
  const summary = (nextStep) => projectsSection({ projects: [{ ...p, nextStep,
    cards: [{ id: 'a/b', title: text, lane: 'waiting-on-you' }] }] });
  const s = summary({ text, cardId: 'a/b' });
  const link = s.querySelector('a.project-next');
  expect(link).not.toBeNull();
  expect(link.getAttribute('href')).toBe('#/work/board?card=a%2Fb');
  expect(link.closest('details')).toBeNull();
  expect(link.textContent).toBe('Next: ' + text);
  const fold = s.querySelector('.project-summary');
  expect(fold.textContent).not.toContain(text);
  const details = fold.closest('details');
  details.open = false;
  link.click();
  expect(details.open).toBe(false);
  fold.click();
  expect(details.open).toBe(true);
  fold.click();
  expect(summary({ text: 'Sow beans' }).querySelector('span.project-next').textContent).toBe('Next: Sow beans');
  expect(summary(null).querySelector('.project-next').textContent).toBe('No next step yet');
  expect(summary(undefined).querySelector('.project-next')).toBeNull();
  expect(summary({ text, cardId: 'gone' }).querySelector('.project-next')).toBeNull();
});
