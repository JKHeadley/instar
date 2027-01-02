/**
 * The redesigned work board card (Justin 2026-11-18: "make the content extremely pleasant and easy to digest"):
 * the pure reading of a card (dashboard/console/work-model.js) and the shipped page in jsdom: hero with the ask,
 * the recommendation with the main button under it, a checklist with status icons, Details folded, the
 * conversation as a chat, and tiles with one main button.
 */
// @ts-nocheck — the console modules are browser-native ESM (.js), no types.
import path from 'node:path';
import { composeWaitCard } from '../../src/core/ChiefOfStaffWaitCards.js';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import {
  tapCovers, tapBody, pinExplain, parseNeed, cardBrief, unescapeMd, dropWaitId, checkStatusOf, statusChip, waitingWords, tileAsk, rankActions, chatLines, messagesPathOf, firstSentence,
} from '../../dashboard/console/work-model.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const H = (c) => c.repeat(64);
const ok = (data) => ({ ok: true, status: 200, data });

// The live need text of a Chief of Staff wait card (GET /work-board, 2026-11-18), byte for byte.
const LIVE_NEED = 'The Chief of Staff marks this project waiting on you.\n\nGoal: Keep Instar using the best features each engine \\(Claude Code, Codex, ...\\) offers, as an ongoing effort.\n\nDone when (from the project):\n- Each newly found engine feature is either adopted or recorded with the reason not to.: not known\n- Justin is happy with the review routine.: needs your judgment\n\nWhen it started waiting, the Chief of Staff\'s check said (its own words): "The agent is waiting for the owner to choose whether to run all three experiments, run only the guard test, or wait."\n\nWaiting on you since 2026-11-17 22:15:31 UTC (wait c5c23e80).';
const CONFIRM_NEED = 'Every automatic check of this project passes. The items below that need your judgment are yours to check.\n\nGoal: Ship the \\*app\\*.\n\nDone when (from the project):\n- Tests pass.: passes\n- Release notes \\[draft\\] written.: fails\n- Justin likes it.: needs your judgment\n- and 2 more items on the project\'s own page\n\nWaiting on you since 2026-11-16 16:36:02 UTC (wait 0a1b2c3d).';

function card(over = {}) {
  return {
    id: 'wc_0123456789abcdef', conversationKey: 'a58fc369-178e-4974-9676-c24b0df685b8', status: 'with-person', lane: 'waiting-on-you',
    turn: 'you', started: false, startedAt: null, closeout: null, needLine: 'Yours to do', newestAt: '2026-11-19T00:09:34Z',
    title: 'Engine Feature Optimization is waiting on you', titleHash: H('a'), need: LIVE_NEED,
    recommendation: 'Reply in the project\'s conversation with your decision on what the check names; its next check picks it up.',
    whyYou: 'The Chief of Staff marks a project waiting on you only when its next step needs your answer. It does not decide for you.',
    covers: ['cos:waiting:telegram:141868'], serverOwned: true, createdAt: '2026-11-19T00:09:34Z',
    doneWhen: [{ id: 'wait-cleared', text: 'The Chief of Staff no longer marks this project waiting on you.', certify: 'agent-may-certify' }],
    carrier: { personKey: 'operator', name: 'Justin' }, outward: false, materialHash: H('b'), approvalRequired: false, approved: false,
    question: null, questions: [], evidence: [], claim: null, reopens: [], holds: [], archives: [], carrierTrail: [], taps: [], pickups: [],
    conversation: { kind: 'app', key: 'a58fc369-178e-4974-9676-c24b0df685b8', messagesPath: '/mobile/chat/app/a58fc369-178e-4974-9676-c24b0df685b8/messages' },
    ...over,
  };
}

describe('parseNeed: the Chief of Staff wait card, split into its parts', () => {
  it('reads the live need: goal unescaped, checklist with states, the check note, the wait start', () => {
    const p = parseNeed(LIVE_NEED);
    expect(p.structured).toBe(true);
    expect(p.goal).toBe('Keep Instar using the best features each engine (Claude Code, Codex, ...) offers, as an ongoing effort.');
    expect(p.checks).toEqual([
      { text: 'Each newly found engine feature is either adopted or recorded with the reason not to.', status: 'unknown' },
      { text: 'Justin is happy with the review routine.', status: 'needs-you' },
    ]);
    expect(p.chiefSaid).toBe('The agent is waiting for the owner to choose whether to run all three experiments, run only the guard test, or wait.');
    expect(p.waitingSince).toBe('2026-11-17T22:15:31Z');
    expect(p.intro).toEqual(['The Chief of Staff marks this project waiting on you.']);
    expect(JSON.stringify(p)).not.toContain('c5c23e80');
  });
  it('a confirm card: passes and fails, escapes undone, and the "and N more" line kept without a state', () => {
    const p = parseNeed(CONFIRM_NEED);
    expect(p.goal).toBe('Ship the *app*.');
    expect(p.checks.map((c) => c.status)).toEqual(['passes', 'fails', 'needs-you', null]);
    expect(p.checks[1].text).toBe('Release notes [draft] written.');
    expect(p.checks[3].text).toBe('and 2 more items on the project\'s own page');
    expect(p.waitingSince).toBe('2026-11-16T16:36:02Z');
  });
  it('a session\'s free Markdown need is not structured', () => {
    const p = parseNeed('Please **review** PR 3404.\n\nIt touches the scheduler.');
    expect(p.structured).toBe(false);
    expect(p.goal).toBeNull();
    expect(p.checks).toEqual([]);
  });
  it('empty, missing and odd input never throw', () => {
    for (const v of [undefined, null, '', 42, 'Goal:']) expect(() => parseNeed(v)).not.toThrow();
    expect(parseNeed('Waiting on you since not-a-date UTC.').waitingSince).toBeNull();
  });
  it('the small helpers', () => {
    expect(unescapeMd('a \\(b\\) \\*c\\* \\\\d')).toBe('a (b) *c* \\d');
    expect(dropWaitId('since x (wait c5c23e80).')).toBe('since x.');
    expect(checkStatusOf('not known')).toBe('unknown');
    expect(checkStatusOf('needs your judgment')).toBe('needs-you');
    expect(checkStatusOf('Passes')).toBe('passes');
    expect(checkStatusOf('maybe')).toBeNull();
    expect(firstSentence('One. Two.')).toBe('One.');
    expect(firstSentence('x'.repeat(300)).length).toBe(220);
  });
});

describe('cardBrief: the brief when the card carries one, the parsed need when not', () => {
  it('without a brief, an "answer" wait asks the check note and Details does not repeat it', () => {
    const b = cardBrief(card());
    expect(b.ask).toBe('The agent is waiting for the owner to choose whether to run all three experiments, run only the guard test, or wait.');
    expect(b.chiefSaid).toBeNull();
    expect(b.intro).toEqual([]);
    expect(b.body).toBeNull();
    expect(b.fromBrief).toBe(false);
  });
  it('a "confirm" wait asks its opening line', () => {
    expect(cardBrief(card({ need: CONFIRM_NEED })).ask).toBe('Every automatic check of this project passes. The items below that need your judgment are yours to check.');
  });
  it('a brief wins, its checks are kept to the four statuses, and the check note shows in Details', () => {
    const b = cardBrief(card({ brief: { ask: 'Pick which experiments to run.', goal: 'G', checks: [{ text: 'A', status: 'passes' }, { text: 'B', status: 'weird' }, { text: '' }, 'x'], chiefSaid: 'It waits.', waitingSince: '2026-11-18T22:15:00Z' } }));
    expect(b).toMatchObject({ ask: 'Pick which experiments to run.', goal: 'G', chiefSaid: 'It waits.', waitingSince: '2026-11-18T22:15:00Z', fromBrief: true });
    expect(b.checks).toEqual([{ text: 'A', status: 'passes' }, { text: 'B', status: 'unknown' }]);
  });
  it('a session\'s card asks its first sentence and keeps the whole need as the body', () => {
    const b = cardBrief(card({ serverOwned: undefined, need: 'Please review PR 3404. It touches the scheduler.' }));
    expect(b.ask).toBe('Please review PR 3404.');
    expect(b.body).toBe('Please review PR 3404. It touches the scheduler.');
    expect(cardBrief(card({ need: 'One line only.' })).body).toBeNull();
    expect(cardBrief(card({ need: '' })).ask).toBe('Yours to do');
  });
});

describe('words, buttons and the conversation', () => {
  const now = Date.parse('2026-11-18T23:00:00Z');
  it('status chip and the waiting line', () => {
    expect(statusChip(card())).toEqual({ words: 'Waiting on you', kind: 'you' });
    expect(statusChip(card({ status: 'with-agent', turn: 'agent' }))).toEqual({ words: 'With the agent', kind: 'moving' });
    expect(statusChip(card({ status: 'needs-approval', turn: undefined, lane: 'waiting-on-you' }))).toEqual({ words: 'Needs your approval', kind: 'you' });
    expect(statusChip(card({ status: 'done', turn: undefined, lane: 'done' }))).toEqual({ words: 'Done', kind: 'still' });
    expect(waitingWords(card(), '2026-11-18T20:00:00Z', now)).toMatch(/^Waiting on you · since today /);
    expect(waitingWords(card(), '2026-11-18T20:00:00Z', now, { short: true })).toMatch(/^Since today /);
    expect(waitingWords(card(), null, now)).toBeNull();
    expect(waitingWords(card(), 'nope', now)).toBeNull();
  });
  it('a closed tile says how it closed; an open one says its ask', () => {
    expect(tileAsk(card({ status: 'archived', needLine: 'Done: Booked the Hall' }), { ask: 'x' })).toBe('Done: Booked the Hall');
    expect(tileAsk(card(), { ask: 'Pick one.' })).toBe('Pick one.');
  });
  it('one main button: the primary tone first, else Done; Put on hold and Remove go quiet', () => {
    const r = rankActions([{ action: 'close-done', tone: 'quiet' }, { action: 'close-not-important', tone: 'quiet' }, { action: 'hold', tone: 'quiet' }, { action: 'redact', tone: 'danger' }]);
    expect(r.primary.action).toBe('close-done');
    expect(r.secondary.map((a) => a.action)).toEqual(['close-not-important']);
    expect(r.quiet.map((a) => a.action)).toEqual(['hold', 'redact']);
    expect(rankActions([{ action: 'close-done' }, { action: 'approve', tone: 'primary' }]).primary.action).toBe('approve');
    expect(rankActions([]).primary).toBeNull();
  });
  it('chat lines oldest first, with who said each; a bad read is null', () => {
    const lines = chatLines({ messages: [
      { messageId: 'b', role: 'operator', senderName: 'Justin', text: 'Why?', at: '2026-11-19T01:00:00Z' },
      { messageId: 'a', role: 'agent', text: 'Ready.', at: '2026-11-19T00:00:00Z' },
      { messageId: 'w', role: 'agent', systemSource: 'work-board', text: 'Card opened.', at: '2026-11-18T23:00:00Z' },
      { messageId: 'e', role: 'agent', text: '   ', at: '2026-11-19T02:00:00Z' },
    ] });
    expect(lines.map((l) => [l.id, l.who, l.name])).toEqual([['w', 'board', 'Work board'], ['a', 'agent', 'Agent'], ['b', 'you', 'Justin']]);
    expect(chatLines({})).toBeNull();
    expect(chatLines(null)).toBeNull();
  });
  it('the conversation is read only from an app conversation path', () => {
    expect(messagesPathOf(card())).toBe('/mobile/chat/app/a58fc369-178e-4974-9676-c24b0df685b8/messages?limit=30&scope=pool');
    expect(messagesPathOf(card({ conversation: { messagesPath: 'https://evil.example/x' } }))).toBe('/mobile/chat/app/a58fc369-178e-4974-9676-c24b0df685b8/messages?limit=30&scope=pool');
    expect(messagesPathOf(card({ conversation: null, conversationKey: '../x' }))).toBeNull();
  });
});

// ── the shipped page in jsdom ─────────────────────────────────────────────
function installDom() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/dashboard/console/#/work/board', pretendToBeVisual: true });
  const w: any = dom.window;
  for (const k of ['document', 'location', 'history', 'HTMLElement', 'Node', 'CSS', 'MutationObserver', 'getSelection', 'requestAnimationFrame', 'cancelAnimationFrame']) if (k in w) (globalThis as any)[k] = w[k];
  (globalThis as any).window = w;
  (globalThis as any).localStorage = w.localStorage;
  (globalThis as any).fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }));
  w.scrollTo = vi.fn();
  w.HTMLElement.prototype.scrollIntoView = vi.fn();
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const boardOf = (cards) => ({ lanes: [{ lane: 'waiting-on-you', cards }, { lane: 'with-agent', cards: [] }, { lane: 'waiting-on-others', cards: [] }, { lane: 'done', cards: [], total: 0 }, { lane: 'archived', cards: [], total: 0 }], waitingOnYou: cards.length, policy: 'every-agent-card', pickups: null, behind: null, settings: null });

async function render(c, messages, more = {}) {
  const msgPath = '/mobile/chat/app/a58fc369-178e-4974-9676-c24b0df685b8/messages?limit=30&scope=pool';
  const reads = { '/work-board': ok(boardOf([c])), '/work/projects': ok({ projects: [] }), ...(messages ? { [msgPath]: messages } : {}), ...more };
  const { renderWork } = await import(path.join(CONSOLE, 'work.js'));
  const main = document.createElement('main'); document.body.replaceChildren(main);
  const get = vi.fn(async (p: string) => reads[p] || { ok: false, reason: 'no' });
  await renderWork(main, { get });
  return { main, get };
}

describe('the page', () => {
  beforeEach(() => installDom());

  const oneOpen = { ask: 'Do you find the report useful?', checks: [{ text: 'The report arrives.', status: 'passes' }, { text: 'The owner finds the report useful.', status: 'needs-you' }] };
  const confirmation = (over = {}) => card({
    status: 'waiting-on-person', waitKind: 'confirm', need: CONFIRM_NEED,
    recommendation: "Decide the items marked as needing your judgment: check them on the project's page, or reply in its conversation.",
    question: { id: 'q1', text: 'Do you find the report useful? If not, tap "Not yet": this leaves your list and is asked again in 14 days.', options: ['Not yet'] },
    brief: oneOpen, ...over,
  });

  it('a project tile opens the choices instead of offering Not yet alone', async () => {
    const { main } = await render(confirmation());
    const open = main.querySelector('.wc-tile-foot button');
    expect(open.textContent).toBe('Open card');
    open.click();
    expect(document.querySelector('.wc-decide')).toBeTruthy();
  });

  const YES = 'Yes, close the project';
  const ASK = 'Last open point of Test Garden: “The test page loads for a new visitor”. Is that true?';
  const AFTER = 'Yes closes the project. You can reopen it at any time. With Not yet I ask again in 14 days.';
  const closing = (over = {}) => confirmation({ title: 'Test Garden needs your decision', projectKey: 'telegram:7', brief: { ...oneOpen, ask: ASK }, question: { id: 'q1', text: `${ASK} ${AFTER}`, options: [YES, 'Not yet'] }, ...over });
  const answered = { question: null, questions: [{ id: 'q1', text: `${ASK} ${AFTER}`, options: [YES, 'Not yet'], state: 'answered', answer: YES }] };
  const closedCard = (over = {}) => closing({ ...answered, waitKind: undefined, status: 'done', lane: 'done', turn: 'nobody', brief: { ...oneOpen, ask: 'Test Garden is closed.' }, claim: { id: 'wc:wc_0123456789abcdef:c:cos-yes-0123456789abcdef' }, ...over });
  const decideButtons = () => [...document.querySelectorAll('.wc-decide .work-actions:not(.wc-quiet-actions) button')];
  const button = (text) => [...document.querySelectorAll('.sheet button')].find((b) => b.firstChild.textContent === text);

  it('a card whose Yes closes the project: two answers, what they do under them, and no Done beside them', async () => {
    const c = closing();
    const { main } = await render(c);
    expect(main.querySelector('.wc-tile-foot button').textContent).toBe('Open card'); // the tile never answers for the owner
    main.querySelector('.work-open').click();
    const decide = document.querySelector('.wc-decide');
    const ask = document.querySelector('.wc-ask a');
    expect([ask.textContent, ask.getAttribute('href')]).toEqual([ASK, '#/work/board?project=telegram%3A7']);
    expect(decideButtons().map((b) => [b.firstChild.textContent, b.className])).toEqual([[YES, 'btn-primary btn-inline'], ['Not yet', 'btn-quiet btn-inline'], ['Not important', 'btn-quiet btn-inline']]);
    expect(decide.textContent).toContain(AFTER);
    expect(document.querySelector('.sheet').textContent).not.toMatch(/Clears this question|Recommended/);
    expect(decide.textContent).not.toContain(c.recommendation);
    expect(tapBody(c, 'answer', { answer: YES }).body).toMatchObject({ action: 'answer', questionId: 'q1', answer: YES });
    expect(tapCovers(c, 'answer', { answer: YES })).toEqual([{ label: 'Card', text: c.title }, { label: 'Question', text: c.question.text }, { label: 'Your answer', text: YES }]);
  });

  it('the page never makes a Yes of its own from the words of a card', async () => {
    for (const over of [{ question: { id: 'q1', text: 'Do you find the report useful?', options: ['Not yet'] } }, { question: { id: 'q1', text: ASK, options: ['Not yet', YES] } }, { serverOwned: false, covers: [] }]) {
      const { main } = await render(closing(over));
      main.querySelector('.work-open').click();
      expect(button('Yes')).toBeUndefined();
      expect(button('Done')).toBeTruthy();
    }
  });

  it('after the Yes the same place says what became of it, with Reopen project beside a closed project', async () => {
    for (const [after, line, reopen] of [
      [closedCard(), 'Test Garden is closed.', true],
      [closing({ ...answered, status: 'with-person', brief: { ...oneOpen, ask: 'Test Garden is still open: “The page loads” does not pass its check right now.' } }), 'Test Garden is still open: “The page loads” does not pass its check right now.', false],
    ]) {
      installDom();
      const sent = [];
      globalThis.fetch = vi.fn(async (url, o) => { sent.push([url, JSON.parse(o.body).answer]); return { ok: true, status: 200, json: async () => ({ ok: true }) }; });
      const { main } = await render(closing(), undefined, { '/work-board/cards/wc_0123456789abcdef': ok({ card: after }) });
      main.querySelector('.work-open').click();
      button(YES).click();
      button('Continue').click();
      await vi.waitFor(() => expect(document.body.textContent).toContain('Your Yes is in, closing now.'));
      expect(sent).toEqual([['/work-board/cards/wc_0123456789abcdef/tap', YES]]);
      await vi.waitFor(() => expect(document.querySelector('.sheet .wc-title')?.textContent).toBe(line), { timeout: 6000 }); // it leads, instead of "needs your decision"
      const seen = document.querySelector('.sheet').cloneNode(true); const record = seen.querySelector('.wc-details');
      expect([record.open, record.textContent.includes(`Answered: ${YES}`)]).toEqual([false, true]); // the question stays in the folded record
      record.remove();
      expect(seen.textContent).not.toMatch(/Why you|Recommended|Is that true/);
      expect([button('Done'), button(YES), button('Not important')]).toEqual([undefined, undefined, undefined]);
      expect(Boolean(button('Reopen project'))).toBe(reopen);
    }
  }, 20_000);

  it('says "Reopen project" only on a card that the owner\'s own Yes finished', async () => {
    const { main } = await render(closedCard());
    main.querySelector('.work-open')?.click();
    expect(button('Reopen project')).toBeTruthy();
    expect(tapCovers(closedCard(), 'reopen').at(-1).text).toBe('The project is open again, and the Chief of Staff checks it again.');
    expect(tapBody(closedCard(), 'reopen').body.claimId).toBe('wc:wc_0123456789abcdef:c:cos-yes-0123456789abcdef');
    const other = closedCard({ claim: { id: 'wc:wc_0123456789abcdef:c:cos-0123456789abcdef' } });
    const r2 = await render(other); r2.main.querySelector('.work-open')?.click();
    expect(button('Reopen project')).toBeUndefined();
    expect(tapCovers(other, 'reopen').at(-1).text).not.toContain('The project is open again');
  });

  it('a card that asks for something else keeps Done and its note', async () => {
    const two = { ...oneOpen, checks: [...oneOpen.checks, { text: 'The owner likes the layout.', status: 'needs-you' }] };
    const cut = CONFIRM_NEED; // its list ends with "and 2 more items", so what else is open is not known
    const ask = (text: string) => ({ id: 'q1', text: `${text} If not, tap "Not yet": this leaves your list and is asked again in 14 days.`, options: ['Not yet'] });
    for (const c of [
      confirmation({ question: ask('Decide: No machine shows leftover sessions.') }),
      confirmation({ question: ask('Do you find the report useful?'), brief: two }),
      confirmation({ question: ask('Do you find the report useful?'), brief: undefined, need: cut }),
    ]) {
      const { main } = await render(c);
      main.querySelector('.work-open').click();
      [...document.querySelectorAll('.wc-decide button')].find(b => b.firstChild.textContent === 'Done').click();
      expect(document.querySelector('textarea')).toBeTruthy();
      expect(pinExplain(c, 'close-done')).toMatch(/^Close as done: /);
    }
  });

  it('shows what the server writes today, and what older servers wrote, without recommending an answer', async () => {
    const project = { conversationKey: 'telegram:7', title: 'Weekly report', goal: 'A useful report', doneDefinition: [{ id: 'a', kind: 'deterministic', text: 'The report arrives.' }, { id: 'b', kind: 'judgment', text: 'The owner finds the report useful.' }] };
    const now = composeWaitCard(project, 'confirm', { a: 'pass' }, null, '2026-12-20T00:00:00Z', 'r').recommendation;
    const older = "Check the items that need your judgment. If they hold, use Confirm done on the Chief of Staff; if something is missing, say what in the project's conversation.";
    expect(now).not.toMatch(/Confirm done|project's page/);
    const two = { ...oneOpen, checks: [...oneOpen.checks, { text: 'The owner likes the layout.', status: 'needs-you' }] };
    for (const text of [now, confirmation().recommendation, older]) {
      const { main } = await render(confirmation({ recommendation: text, brief: two }));
      main.querySelector('.work-open').click();
      const decide = document.querySelector('.wc-decide');
      expect(decide.textContent).toContain(text);
      expect(decide.textContent).not.toContain('Recommended');
      expect(decide.querySelector('.btn-primary')).toBeNull();
      expect(decide.querySelector('.wc-return').textContent).toBe('Asks again in 14 days');
    }
  });

  it('the way to the project conversation stands under the directions, and the button says what it leaves open', async () => {
    const two = { ...oneOpen, checks: [...oneOpen.checks, { text: 'The owner likes the layout.', status: 'needs-you' }] };
    for (const [over, label] of [[{}, 'Done'], [{ brief: two }, 'Done']]) {
      const { main } = await render(confirmation({ projectKey: 'telegram:7', ...over }));
      main.querySelector('.work-open').click();
      const decide = document.querySelector('.wc-decide');
      const link = decide.querySelector('a');
      expect([link.textContent, link.getAttribute('href')]).toEqual(['Open the project conversation', '#/work/chats?c=telegram%3A7']);
      const button = [...decide.querySelectorAll('button')].find((b) => b.firstChild.textContent === label);
      expect(button.querySelector('.wc-return').textContent).toBe('Clears this question. The project stays open.');
    }
    const { main } = await render(card({ status: 'waiting-on-person', projectKey: 'telegram:7', serverOwned: false }));
    main.querySelector('.work-open').click();
    expect(document.querySelector('.wc-decide a')).toBeNull();
  });

  it('a project with no recommendation still explains the wait and has no filled answer', async () => {
    const { main } = await render(confirmation({ recommendation: null, brief: { ...oneOpen, checks: [...oneOpen.checks, { text: 'The owner likes the layout.', status: 'needs-you' }] } }));
    main.querySelector('.work-open').click();
    expect(document.querySelector('.wc-decide .btn-primary')).toBeNull();
    expect(document.querySelector('.wc-return').textContent).toBe('Asks again in 14 days');
  });

  it('a real recommendation keeps its heading, main button and confirmation text', async () => {
    const c = confirmation({ recommendation: 'Wait for the next report before deciding.' });
    const { main } = await render(c);
    main.querySelector('.work-open').click();
    expect(document.querySelector('.wc-callout .wc-label').textContent).toBe('Recommended');
    expect(document.querySelector('.wc-reco').textContent).toBe(c.recommendation);
    expect(document.querySelector('.wc-decide .btn-primary').textContent).toBe('Not yet');
    expect(tapCovers(c, 'answer', { answer: 'Not yet' })).toContainEqual({ label: 'The agent recommends', text: c.recommendation });
  });

  it('a matching option on an ordinary card does not promise a reminder', async () => {
    const { main } = await render(confirmation({ serverOwned: false }));
    main.querySelector('.work-open').click();
    expect(document.querySelector('.wc-return')).toBeNull();
    expect(document.querySelector('.wc-decide .btn-primary').textContent).toBe('Not yet');
  });

  const question = 'Which paper should the printer use?';
  const printCard = (ask = 'Approve the garden brochure.', options = ['Linen', 'Gloss']) => card({
    title: 'Garden brochure', status: 'needs-approval', approvalRequired: true, serverOwned: false,
    covers: [], need: ask, brief: { ask }, recommendation: null, whyYou: null,
    question: { id: 'paper', text: question, options },
  });

  const paperAnswer = { ...printCard().question, state: 'answered', answer: 'Linen' };
  async function openHistory(questions, over = {}) {
    const { main } = await render({ ...printCard(), question: null, questions, ...over });
    main.querySelector('.work-open').click();
    return document.querySelector('.sheet .wc-decide');
  }

  it('shows the recorded answer as plain text under its question with Details folded', async () => {
    const answer = '<b>Matte</b>' + 'x'.repeat(240);
    const decide = await openHistory([{ ...paperAnswer, options: null, answer }]);
    expect([...decide.querySelectorAll('.wc-ask')].map(p => p.textContent)).toEqual([question, `Answered: ${answer}`]);
    expect(decide.querySelector('b, .work-answer')).toBeNull();
    const details = document.querySelector('.sheet .wc-details');
    expect(details.open).toBe(false);
    expect(details.textContent).toContain(`Answered: ${answer}`);
  });

  it('shows only the newest answered question on a closed card', async () => {
    const last = { id: 'ink', text: 'Which ink?', state: 'answered', answer: 'Indigo' };
    const decide = await openHistory([paperAnswer, last], {
      done: true, status: 'done', lane: 'done', turn: 'nobody', approved: true,
    });
    expect(decide.textContent).toContain('Which ink?Answered: Indigo');
    expect(decide.textContent).not.toContain('Linen');
    expect(decide.querySelector('.work-answer')).toBeNull();
  });

  it.each([
    ['a different question', { id: 'ink', text: 'Which ink?', state: 'open', options: ['Blue', 'Red'] }],
    ['the same question asked again', { ...printCard().question, state: 'open' }],
  ])('leaves the old answer in Details while %s is open', async (_name, next) => {
    for (const ask of [printCard().brief.ask, next.text]) {
      const decide = await openHistory([paperAnswer, next], { status: 'waiting-on-person', approved: true, question: next, brief: { ...printCard().brief, ask } });
      expect(decide.textContent).not.toContain('Answered:');
      expect([...decide.querySelectorAll('.work-answer button')].map(b => b.textContent)).toEqual(next.options);
      expect(document.querySelector('.sheet .wc-details').textContent).toContain('Answered: Linen');
    }
  });

  it('drops the recorded line after replacement and never presents a draft or blank as an answer', async () => {
    for (const state of ['replaced', 'rejected', 'pending', 'answered']) {
      const entry = { ...paperAnswer, state, reason: 'New edition', answer: state === 'answered' ? '   ' : 'Linen' };
      const decide = await openHistory([entry]);
      expect(decide.textContent).not.toMatch(/Answered:|Your answer:|Linen/);
      if (state === 'replaced') expect(document.querySelector('.wc-details').textContent).toContain('Replaced: New edition');
    }
  });

  it('a card that waits for approval names its question as the next step and offers no answer yet', async () => {
    for (const status of ['needs-approval', 'not-started']) for (const c of [printCard(), printCard(question), printCard('Approve the garden brochure.', [])]) {
      const { main } = await render({ ...c, status });
      const tile = main.querySelector('.work-card');
      tile.querySelector('.work-open').click();
      const sheet = document.querySelector('.sheet');
      const words = sheet.querySelector('.wc-hero').textContent + sheet.querySelector('.wc-decide').textContent;
      expect(words.split(question)).toHaveLength(2);
      const line = c.brief.ask === question ? 'You can answer this after you approve.' : `After you approve, this question follows: ${question}`;
      expect(tile.textContent.split(question)).toHaveLength(2);
      expect(tile.querySelector('.wc-tile-foot button').textContent).toBe('Approve');
      expect(tile.querySelector('.wc-tile-foot').nextElementSibling.textContent).toBe(line);
      expect(sheet.querySelector('.wc-decide .work-actions').nextElementSibling.textContent).toBe(line);
      expect(sheet.querySelector('.work-answer')).toBeNull();
      const buttons = [...sheet.querySelectorAll('.wc-decide button')].map(b => b.textContent);
      expect(buttons[0]).toBe('Approve');
      for (const answer of ['Linen', 'Gloss', 'Send answer']) expect(buttons).not.toContain(answer);
    }
    const { main } = await render({ ...printCard(), phoneOnly: true }); // only the phone approves it: no Approve here to follow
    expect(main.querySelector('.work-card').textContent).not.toContain('After you approve');
  });

  const tapped = { status: 'waiting-on-person', approved: true, approvedBy: { by: { kind: 'person', name: 'Robin' }, at: '2026-01-01T12:00:00Z', id: 'tap1', source: 'tap' } };
  it('after an approving tap the open question is the ask and the approved request moves to Details', async () => {
    for (const need of ['Approve the garden brochure.', 'Approve the garden brochure. It has four pages.']) for (const status of ['waiting-on-person', 'held']) {
      const { main } = await render({ ...printCard(), ...tapped, status, need });
      const tile = main.querySelector('.work-card');
      expect(tile.textContent).not.toContain('Approve the garden brochure');
      expect(tile.textContent.split(question)).toHaveLength(2);
      tile.querySelector('.work-open').click();
      const sheet = document.querySelector('.sheet');
      expect(sheet.querySelector('.wc-hero .wc-ask').textContent).toBe(question);
      const details = sheet.querySelector('.wc-details');
      expect(details.open).toBe(false);
      expect(details.textContent).toContain('What was approved');
      expect(details.textContent).toContain(need);
      details.remove();
      expect(sheet.textContent).not.toContain('Approve the garden brochure');
      expect([...sheet.querySelectorAll('.work-answer button')].map(b => b.textContent)).toEqual(['Linen', 'Gloss']);
    }
  });

  it('keeps a short line of the agent in Details when it says something else than the approved request', async () => {
    const { main } = await render({ ...printCard(), ...tapped, brief: { ask: 'Two papers are in stock.' } });
    main.querySelector('.work-open').click();
    expect(document.querySelector('.wc-hero').textContent).not.toContain('Two papers');
    expect(document.querySelector('.sheet .wc-details').textContent).toContain('Two papers are in stock.');
  });

  it('says a long approved request once in Details', async () => {
    const first = `Approve the garden brochure ${'with one more picture '.repeat(14)}today.`;
    const { main } = await render({ ...printCard(), ...tapped, brief: null, need: `${first} It has four pages.` });
    main.querySelector('.work-open').click();
    expect(document.querySelector('.wc-hero .wc-ask').textContent).toBe(question);
    expect(document.querySelector('.sheet .wc-details').textContent.split('Approve the garden brochure')).toHaveLength(2);
  });

  it('keeps the request on top without an approving tap or without an open question', async () => {
    const message = { ...tapped.approvedBy, source: 'requester-message' };
    for (const over of [{ ...tapped, approvedBy: message }, { ...tapped, status: 'with-agent', question: null }, { status: 'needs-approval', approved: false }]) {
      const { main } = await render({ ...printCard(), ...over });
      main.querySelector('.work-open').click();
      expect(document.querySelector('.wc-hero .wc-ask').textContent).toBe('Approve the garden brochure.');
      expect(document.querySelector('.sheet').textContent).not.toContain('What was approved');
    }
  });

  it('keeps an old question off a finished tile but shows it once before the answer on opening', async () => {
    const c = { ...printCard('The brochures are printed.'), status: 'done', lane: 'done', turn: 'nobody',
      done: true, doneByAgentOwnEvidence: true, approved: true, needLine: 'Finished',
      claim: { id: 'printed', at: '2026-01-01T12:00:00Z' } };
    const board = boardOf([]);
    Object.assign(board.lanes.find(lane => lane.lane === 'done'), { cards: [c], total: 1 });
    const { main } = await render(c, undefined, { '/work-board': ok(board) });
    const tile = main.querySelector('.work-card');
    expect(tile.textContent).not.toContain(question);
    tile.querySelector('.work-open').click();
    const decide = document.querySelector('.sheet .wc-decide');
    expect(decide.textContent.split(question)).toHaveLength(2);
    expect(decide.querySelector('.work-answer button').textContent).toBe('Linen');
    expect(decide.textContent.indexOf(question)).toBeLessThan(decide.textContent.indexOf('Linen'));
  });

  it('a tile: status chip, title, the ask, since when, and exactly one main button', async () => {
    const { main } = await render(card());
    const row = main.querySelector('[data-card="wc_0123456789abcdef"]');
    expect(row.querySelector('.wc-chip-you').textContent).toBe('Waiting on you');
    expect(row.querySelector('.wc-tile-ask').textContent).toContain('run only the guard test');
    expect(row.querySelector('.wc-since').textContent).toMatch(/^Since /);
    const buttons = [...row.querySelectorAll('.work-actions button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Done']);
    expect(buttons[0].classList.contains('btn-primary')).toBe(true);
    expect(row.textContent).not.toContain('Not important');
  });

  it('the opened card: hero ask, why you, recommendation then Done filled, Not important outlined, Hold quiet, no "…"', async () => {
    const { main } = await render(card());
    main.querySelector('.work-open').click();
    const sheet = document.querySelector('.sheet');
    expect(sheet.classList.contains('sheet-wide')).toBe(true);
    expect(sheet.querySelector('.wc-title').textContent).toBe('Engine Feature Optimization is waiting on you');
    expect(sheet.querySelector('.wc-ask').textContent).toContain('choose whether to run all three experiments');
    expect(sheet.querySelector('.wc-hero .wc-why').textContent).toContain('It does not decide for you.');
    expect(sheet.querySelector('.wc-hero').textContent).toMatch(/Waiting on you · since /);
    const decide = sheet.querySelector('.wc-callout');
    expect(decide.querySelector('.wc-reco').textContent).toContain('Reply in the project');
    const [main1, quiet] = [...decide.querySelectorAll('.work-actions')];
    expect([...main1.querySelectorAll('button')].map((b) => [b.textContent, b.className.split(' ')[0]])).toEqual([['Done', 'btn-primary'], ['Not important', 'btn-quiet']]);
    expect([...quiet.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Put on hold', 'Remove for good']);
    expect([...sheet.querySelectorAll('button')].some((b) => b.textContent.includes('…'))).toBe(false);
    // Checklist with status icons, then the card's own done item.
    const checks = [...sheet.querySelectorAll('.wc-check')];
    expect(checks.map((c) => c.className.replace('wc-check ', '').replace(' ', ''))).toEqual(['wc-check-unknown', 'wc-check-needs-you', 'wc-check-unknown']);
    expect(checks[1].textContent).toContain('Needs you');
    // Goal folded in Details; the raw need, the wait id and the escapes are gone.
    const details = sheet.querySelector('details.wc-details');
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('Keep Instar using the best features each engine (Claude Code, Codex, ...) offers');
    expect(sheet.textContent).not.toContain('c5c23e80');
    expect(sheet.textContent).not.toContain('\\(');
    expect(sheet.textContent).not.toContain('2026-11-17 22:15:31 UTC');
  });

  it('the conversation is a chat read with the page\'s own sign-in, with a link to reply in full', async () => {
    const messages = ok({ conversationKey: card().conversationKey, messages: [
      { messageId: 'm2', role: 'operator', senderName: 'Justin', text: 'What does it cost?', at: '2026-11-19T01:00:00Z' },
      { messageId: 'm1', role: 'agent', text: 'Three experiments are ready.', at: '2026-11-19T00:12:00Z' },
    ] });
    const { main, get } = await render(card(), messages);
    main.querySelector('.work-open').click();
    for (let i = 0; i < 4; i++) await tick();
    const chat = document.querySelector('.wc-chat');
    expect(get).toHaveBeenCalledWith('/mobile/chat/app/a58fc369-178e-4974-9676-c24b0df685b8/messages?limit=30&scope=pool');
    expect([...chat.querySelectorAll('.wc-msg')].map((m) => m.className)).toEqual(['wc-msg wc-msg-agent', 'wc-msg wc-msg-you']);
    expect(chat.querySelector('.wc-chat-reply').getAttribute('href')).toContain('a58fc369-178e-4974-9676-c24b0df685b8');
  });

  const browserStatus = '/mobile/browser-devices/status';
  const listPath = '/mobile/conversations?scope=pool&limit=100';
  const projectReads = {
    [browserStatus]: ok({ enabled: true, telegramSend: true }),
    '/work/projects': ok({ viewer: { role: 'owner' }, projects: [
      { key: 'telegram:8', conversationKey: 'telegram:8', title: 'Orchard', cards: [] },
      { key: 'telegram:7', conversationKey: 'telegram:7', title: 'Seed library', cards: [], moreCards: 3 },
    ] }),
    '/telegram/topics/7/messages?limit=1': ok({ topicId: 7, messages: [{ text: 'Ready' }] }),
  };

  it('opens the untracked project with only the selected card question and preserves typed text', async () => {
    const { takePromiseQuestion } = await import(path.join(CONSOLE, 'promises.js'));
    Object.defineProperty(window, 'innerWidth', { value: 390 });
    for (const [title, typed] of [['Sort bulbs', ''], ['Label pots', ''], ['Check soil', 'Keep my notes']]) {
      location.hash = '#/work/board';
      const { main } = await render(card({ title, serverOwned: false, conversationAvailable: false, projectKey: 'telegram:7' }), null, projectReads);
      main.querySelector('.work-open').click();
      await tick();
      const ask = document.querySelector('.wc-project-question');
      expect(ask).toBeTruthy();
      expect(document.querySelector('.wc-chat')).toBeNull();
      fetch.mockClear();
      ask.click();
      expect(location.hash).toBe('#/work/chats?c=telegram%3A7');
      const insert = takePromiseQuestion();
      expect(takePromiseQuestion()).toBeNull();
      const textInput = document.createElement('textarea');
      document.body.append(textInput);
      textInput.value = typed;
      insert({ ref: { kind: 'telegram', id: '7' }, textInput, files: [], live: true, refreshQuestion: vi.fn() }, []);
      expect(textInput.value).toBe(typed || `What’s the latest on the card “${title}”?`);
      expect(fetch).not.toHaveBeenCalled();
    }
  });

  it('a wait card never offers a project chat that the reader cannot open', async () => {
    for (const [projectKey, extra] of [
      ['telegram:7', { '/work/projects': ok({ viewer: { role: 'member' }, projects: [] }) }],
      ['telegram:7', { '/telegram/topics/7/messages?limit=1': { ok: false, status: 404 } }],
      ['telegram:7', { '/telegram/topics/7/messages?limit=1': ok({ topicId: 8, messages: [] }) }],
      ['telegram:7', { '/telegram/topics/7/messages?limit=1': ok({ topicId: 7, messages: [] }),
        [listPath]: ok({ conversations: [{ platform: 'telegram', id: '8' }] }) }],
      ['telegram:9', {}], [null, {}],
    ]) {
      const { main } = await render(confirmation({ conversationAvailable: false, projectKey }), null, { ...projectReads, ...extra });
      main.querySelector('.work-open').click();
      await tick();
      if (extra['/work/projects'] || projectKey !== 'telegram:7') expect(document.querySelector('.sheet .work-project')).toBeNull();
      expect(document.querySelector('.sheet a[href^="#/work/chats"], .wc-project-question')).toBeNull();
    }
  });

  it('keeps the own chat and drafts in the current app project only when the own chat is absent', async () => {
    const id = 'bbbbbbbb-bbbb-4bbb-abbb-bbbbbbbbbbbb';
    const reads = {
      [browserStatus]: ok({ enabled: true, telegramSend: false }),
      [listPath]: ok({ conversations: [], nextCursor: 'next' }),
      [listPath + '&cursor=next']: ok({ conversations: [{ platform: 'app', id }] }),
      '/work/projects': ok({ viewer: { role: 'owner' }, projects: [
        { key: 'app:' + id, conversationKey: 'app:' + id, title: 'Nursery', earlier: [{ key: 'telegram:7', title: 'Old nursery' }] },
      ] }),
      [`/mobile/chat/app/${id}/messages?limit=1&scope=pool`]: ok({ conversationKey: id, messages: [] }),
    };
    const own = card({ projectKey: 'telegram:7', conversationAvailable: true });
    const first = await render(own, ok({ conversationKey: own.conversationKey, messages: [] }), reads);
    first.main.querySelector('.work-open').click();
    await tick();
    expect(document.querySelector('.wc-chat-open').hash).toBe('#/work/chats?c=app%3A' + own.conversationKey);
    expect(document.querySelector('.wc-project-question')).toBeNull();
    const second = await render(confirmation({ projectKey: 'telegram:7', conversationKey: null, conversationAvailable: false }), null, reads);
    second.main.querySelector('.work-open').click();
    await tick();
    const ask = document.querySelector('.wc-project-question');
    expect(ask).toBeTruthy();
    expect(document.querySelector('.wc-decide a[href^="#/work/chats"]')).toBeNull();
    ask.click();
    expect(location.hash).toBe('#/work/chats?c=app%3A' + id);
    const { takePromiseQuestion } = await import(path.join(CONSOLE, 'promises.js'));
    expect(takePromiseQuestion()).toBeTypeOf('function');
  });

  it('keeps the checklist and project links without offering a read-only or disabled chat', async () => {
    for (const status of [{ enabled: true, telegramSend: false }, { enabled: false, telegramSend: true }]) {
      const { main } = await render(closing({ conversationAvailable: false }), null, { ...projectReads, [browserStatus]: ok(status) });
      main.querySelector('.work-open').click();
      await tick();
      for (const selector of ['.sheet .wc-ask a', '.sheet .work-project a']) {
        expect(document.querySelector(selector)?.hash).toBe('#/work/board?project=telegram%3A7');
      }
      expect(document.querySelector('.sheet a[href^="#/work/chats"], .wc-project-question')).toBeNull();
    }
  });

  it('does not offer a Slack project or an unconfirmed empty app chat after a peer failure', async () => {
    const id = 'cccccccc-cccc-4ccc-accc-cccccccccccc';
    for (const key of ['slack:42', 'app:' + id]) {
      const { main } = await render(confirmation({ conversationAvailable: false, projectKey: key }), null, {
        ...projectReads,
        '/work/projects': ok({ viewer: { role: 'owner' }, projects: [{ key, conversationKey: key, title: 'Compost' }] }),
        [`/mobile/chat/app/${id}/messages?limit=1&scope=pool`]: ok({ conversationKey: id, messages: [], pool: { failed: [{ machineId: 'shed' }] } }),
        [listPath]: ok({ conversations: [{ platform: 'slack', id: '42' }] }),
      });
      main.querySelector('.work-open').click();
      await tick();
      expect(document.querySelector('.sheet a[href^="#/work/chats"], .wc-project-question')).toBeNull();
    }
  });

  it('ignores a late chat confirmation after switching to another card', async () => {
    let finish;
    const path = '/telegram/topics/7/messages?limit=1';
    const first = await render(closing({ conversationAvailable: false }), null, {
      ...projectReads, [path]: new Promise(resolve => { finish = resolve; }),
    });
    first.main.querySelector('.work-open').click();
    await tick();
    const previous = document.querySelector('.sheet');
    expect(first.get).toHaveBeenCalledWith(path);
    expect(previous.querySelector('.wc-project-question')).toBeNull();
    expect(previous.querySelector('.wc-ask a')?.hash).toBe('#/work/board?project=telegram%3A7');
    const next = await render(card({ id: 'wc_aaaaaaaaaaaaaaaa', projectKey: null, conversationAvailable: false }));
    next.main.querySelector('.work-open').click();
    finish(projectReads[path]);
    await tick();
    expect(previous.isConnected).toBe(false);
    expect(previous.querySelector('.wc-project-question')).toBeNull();
    expect(document.querySelector('.sheet .work-project, .wc-project-question')).toBeNull();
  });

  it('an empty chat is available but a refused read reveals no conversation', async () => {
    const { main } = await render(card(), ok({ conversationKey: card().conversationKey, messages: [] }));
    main.querySelector('.work-open').click();
    for (let i = 0; i < 4; i++) await tick();
    expect(document.querySelector('.wc-chat').textContent).toContain('No messages yet.');
    const again = await render(card(), { ok: false, status: 403 });
    again.main.querySelector('.work-open').click();
    for (let i = 0; i < 4; i++) await tick();
    expect(document.querySelector('.wc-chat')).toBeNull();
  });

  it('keeps the conversation link during a temporary failure', async () => {
    const { main } = await render(card(), { ok: false, status: 503 });
    main.querySelector('.work-open').click();
    await tick();
    expect(document.querySelector('.wc-chat').textContent).toContain('could not be read here');
    expect(document.querySelector('.wc-chat-open').getAttribute('href')).toBe('#/work/chats?c=app%3A' + card().conversationKey);
  });

  it('never links or displays history returned for another conversation', async () => {
    const { main } = await render(card(), ok({ conversationKey: 'other', messages: [{ text: 'wrong history' }] }));
    main.querySelector('.work-open').click();
    await tick();
    expect(document.querySelector('.wc-chat')).toBeNull();
    expect(document.body.textContent).not.toContain('wrong history');
  });
});
