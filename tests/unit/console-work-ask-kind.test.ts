/**
 * "Approve, and don't ask me again about this kind" on the Work page (docs/specs/work-card-ask-kind.md): the choice
 * stands under Approve only where the server offers it, its phrase can be changed before the tap, the confirm step
 * shows exactly what is recorded, and the card says only what the server stored. The second half drives the shipped page.
 */
// @ts-nocheck — the modules are browser-native ESM (.js), no types.
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { cardActions, tapBody, tapCovers, tapWords, refusalWords, stopAskingLine, askAgainLine, ASK_KIND_WORDS } from '../../dashboard/console/work-model.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const H = (c) => c.repeat(64);
const ok = (data) => ({ ok: true, status: 200, data });
const KIND = 'restarting our own machines';
const LABEL = "Approve, and don't ask me again about this kind";
const STORED = { about: KIND, by: { kind: 'person', personKey: 'owner', name: 'Owner', proof: 'console PIN' }, at: '2026-01-05T12:00:00Z', tapId: 'rt_kind1' };

function card(over = {}) {
  return {
    id: 'wc_0123456789abcdef', conversationKey: '0b0c0d0e-0f10-5111-8213-141516171819', status: 'with-agent', lane: 'with-agent',
    turn: 'agent', started: true, startedAt: '2026-11-17T10:00:00Z', closeout: null,
    needLine: 'With the agent', newestAt: '2026-11-17T10:00:00Z', title: 'Pick a venue', titleHash: H('a'),
    need: 'Choose where the meetup happens.', recommendation: null, doneWhen: [], carrier: 'agent', outward: false,
    waitingOn: null, due: null, materialHash: H('b'), approvalRequired: false, approved: true, approvedBy: null, withdrawn: false,
    question: null, questions: [], evidence: [], claim: null, done: false, doneByAgentOwnEvidence: false, reopens: [], holds: [],
    archives: [], carrierTrail: [], taps: [], unreadable: null, workable: true, mayHaveBeenHandedOver: false, pickups: [],
    capacity: null, retryOf: null, lineIds: [], repliedAfterQuestion: false, ...over,
  };
}
const acts = (c, o) => cardActions(c, o).map((a) => a.action);
const waitingCard = (over = {}) => card({ status: 'needs-approval', lane: 'waiting-on-you', turn: 'you', approved: false, askKind: KIND, stopAsking: null, ...over });

describe('which cards show the choice', () => {
  it('only a card waiting for approval on which the server offers a phrase', () => {
    expect(acts(waitingCard())).toEqual(['approve', 'approve-kind', 'close-not-important']);
    expect(acts(waitingCard({ status: 'not-started' }))).toContain('approve-kind');
    expect(acts(waitingCard({ askKind: null }))).not.toContain('approve-kind');
    expect(acts(card({ askKind: KIND }))).not.toContain('approve-kind');
  });
  it('a server that does not know the choice shows the ordinary button alone', () => {
    const c = waitingCard(); delete c.askKind; delete c.stopAsking;
    expect(acts(c)).toEqual(['approve', 'close-not-important']);
    expect(stopAskingLine(c)).toBeNull();
  });
  it('a phone-only card never shows it', () => {
    expect(acts(waitingCard({ phoneOnly: true }))).toEqual([]);
  });
  it('taking it back: with the approval while the agent works, on its own once the card is finished or closed', () => {
    expect(acts(card({ stopAsking: STORED }))).not.toContain('ask-again');
    expect(tapCovers(card({ stopAsking: STORED }), 'withdraw-approval').at(-1).text).toContain('Agents may ask you about this kind again.');
    expect(tapCovers(card(), 'withdraw-approval').at(-1).text).not.toContain('Agents may ask');
    expect(acts(card({ status: 'done', done: true, stopAsking: STORED }))).toContain('ask-again');
    expect(acts(card({ status: 'done', done: true }))).not.toContain('ask-again');
    expect(acts(card({ status: 'archived', stopAsking: STORED, closeout: { as: 'done', note: 'n', tapId: 'rt_c' } }))).toContain('ask-again');
  });
});

describe('what the tap sends and covers', () => {
  it('sends the approval with the phrase shown and the phrase chosen', () => {
    expect(tapBody(waitingCard(), 'approve-kind', { about: '  restarting test machines ' })).toEqual({ ok: true, body: { action: 'approve', titleHash: H('a'), materialHash: H('b'), askKindShown: KIND, stopAskingAbout: 'restarting test machines' } });
    expect(tapBody(waitingCard(), 'approve')).toEqual({ ok: true, body: { action: 'approve', titleHash: H('a'), materialHash: H('b') } });
  });
  it('an empty or a far too long phrase is not sent', () => {
    for (const about of ['', '  ', 'ab', 'y'.repeat(81)]) expect(tapBody(waitingCard(), 'approve-kind', { about })).toEqual({ ok: false, reason: ASK_KIND_WORDS.missing });
  });
  it('taking it back names the approval that carries it', () => {
    expect(tapBody(card({ status: 'done', stopAsking: STORED }), 'ask-again')).toEqual({ ok: true, body: { action: 'ask-again', titleHash: H('a'), names: 'rt_kind1' } });
    expect(tapBody(card(), 'ask-again').ok).toBe(false);
  });
  it('another card with the same wish is named before and after taking it back, and nothing says that it ended', () => {
    const both = (count) => card({ status: 'done', done: true, stopAsking: { ...STORED, alsoOn: { count, title: 'Restart the first machine' } } });
    for (const action of ['ask-again', 'withdraw-approval']) {
      expect(tapCovers(both(1), action).at(-1).text).toContain('This takes the wish off this card only. The card “Restart the first machine” carries it too: take it back there as well.');
      expect(tapCovers(both(1), action).at(-1).text).not.toContain('may ask you about this kind again');
    }
    expect(askAgainLine(both(1), true)).toBe('This card no longer carries the wish. The card “Restart the first machine” still does: take it back there too.');
    expect(askAgainLine(both(3))).toContain('3 other cards carry it too, the first is “Restart the first machine”');
    expect(askAgainLine(both(3), true)).toContain('3 other cards still do, the first is “Restart the first machine”');
    expect(askAgainLine(card({ stopAsking: STORED }))).toBe('Agents may ask you about this kind again.');
    expect(tapWords('ask-again')).toBe('Took back the wish not to be asked about this kind of question');
  });
  it('the confirm step shows the phrase and that it gives no new rights', () => {
    const lines = tapCovers(waitingCard(), 'approve-kind', { about: KIND });
    expect(lines.find((l) => l.label === 'Prefer not to be asked about').text).toBe(KIND);
    expect(lines.find((l) => l.label === 'What that means').text).toContain('They get no new rights: what needs your approval still comes to you.');
  });
  it('says a refusal in words', () => {
    expect(refusalWords(400, { error: 'ask-kind-invalid' })).toBe(ASK_KIND_WORDS.missing);
    expect(refusalWords(409, { error: 'ask-kind-not-offered' })).toContain('Nothing was recorded.');
  });
});

// ── the shipped page in jsdom ──────────────────────────────────────────────
let posts: { url: string; body: any }[] = [];
let postAnswer: any = { status: 200, data: { recordId: 'rt1' } };
function installDom() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/dashboard/console/#/work/board', pretendToBeVisual: true });
  const w: any = dom.window;
  for (const k of ['document', 'location', 'history', 'HTMLElement', 'Node', 'CSS', 'MutationObserver', 'getSelection', 'requestAnimationFrame', 'cancelAnimationFrame']) if (k in w) (globalThis as any)[k] = w[k];
  (globalThis as any).window = w;
  (globalThis as any).localStorage = w.localStorage;
  (globalThis as any).fetch = vi.fn(async (url: string, opts: any = {}) => {
    const u = String(url).replace('http://localhost', '');
    // This stand-in server wants the PIN for every tap; the page's own sign-in is tested in console-everyday-cards.test.ts.
    if (opts.method === 'POST' && u.endsWith('/tap') && !JSON.parse(opts.body).pin) return { ok: false, status: 403, json: async () => ({ error: 'person-required', proof: 'pin' }) };
    if (opts.method === 'POST') { posts.push({ url: u, body: JSON.parse(opts.body) }); return { ok: postAnswer.status === 200, status: postAnswer.status, json: async () => postAnswer.data }; }
    return { ok: false, status: 404, json: async () => ({}) };
  });
  w.scrollTo = vi.fn();
  w.HTMLElement.prototype.scrollIntoView = vi.fn();
}
const mainNode = () => { const m = document.createElement('main'); m.id = 'main'; document.body.replaceChildren(m); return m; };
const tick = () => new Promise((r) => setTimeout(r, 0));
function boardOf({ waiting = [], withAgent = [], done = [], archived = [] } = {}) {
  return {
    lanes: [
      { lane: 'waiting-on-you', cards: waiting }, { lane: 'with-agent', cards: withAgent }, { lane: 'waiting-on-others', cards: [] },
      { lane: 'done', cards: done, total: done.length }, { lane: 'archived', cards: archived },
    ],
    waitingOnYou: waiting.length, policy: 'every-agent-card', pickups: null, behind: null, settings: null,
  };
}
async function render(b) {
  const reads = { '/work-board': ok(b), '/work/projects': ok({ projects: [] }) };
  const { renderWork } = await import(path.join(CONSOLE, 'work.js'));
  const main = mainNode();
  await renderWork(main, { get: vi.fn(async (p: string) => (p in reads ? reads[p] : { ok: false, reason: 'the server answered 500' })) });
  return main;
}
const button = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent === text);
async function enterPin() {
  for (let i = 0; i < 5; i++) await tick();
  const pin = document.querySelector('.pin-input') as any;
  expect(pin).toBeTruthy();
  pin.value = '123456';
  document.querySelector('.pin-form').dispatchEvent(new (window as any).Event('submit', { cancelable: true }));
  for (let i = 0; i < 5; i++) await tick();
}

describe('the page', () => {
  beforeEach(() => { installDom(); posts = []; postAnswer = { status: 200, data: { recordId: 'rt1' } }; });
  const open = async (c, lane = { waiting: [c] }) => {
    const main = await render(boardOf(lane));
    button(main, 'Pick a venue').click();
    return document.querySelector('.sheet');
  };

  it('shows the phrase on the card, sends the changed one with the approval, and repeats what was stored', async () => {
    postAnswer = { status: 200, data: { recordId: 'rt1', card: card({ stopAsking: { ...STORED, about: 'restarting test machines' } }) } };
    const opened = await open(waitingCard());
    const field = opened.querySelector('#ask-kind');
    expect(opened.querySelector('label[for="ask-kind"]').textContent).toBe('Kind of question');
    expect(field.value).toBe(KIND);
    expect(opened.textContent).toContain('Agents are told not to ask you about this again. They get no new rights: what needs your approval still comes to you. You can take it back on this card.');
    field.value = 'restarting test machines';
    button(opened, LABEL).click();
    const covers = document.querySelector('.sheet');
    expect(covers.textContent).toContain('restarting test machines');
    button(covers, 'Continue').click();
    await enterPin();
    expect(posts).toEqual([{ url: '/work-board/cards/wc_0123456789abcdef/tap', body: { action: 'approve', titleHash: H('a'), materialHash: H('b'), askKindShown: KIND, stopAskingAbout: 'restarting test machines', pin: '123456' } }]);
    expect(document.querySelector('.toast').textContent).toBe('You asked not to be asked again about: restarting test machines');
  });

  it('says so when the server kept the approval but not the wish', async () => {
    postAnswer = { status: 200, data: { recordId: 'rt1', card: card() } };
    const opened = await open(waitingCard());
    button(opened, LABEL).click();
    button(document.querySelector('.sheet'), 'Continue').click();
    await enterPin();
    expect(document.body.textContent).toContain('Your wish not to be asked again was not recorded, so agents may still ask.');
  });

  it('a refusal is shown although the confirm step has taken the place of the card', async () => {
    postAnswer = { status: 409, data: { error: 'ask-kind-not-offered' } };
    const opened = await open(waitingCard());
    button(opened, LABEL).click();
    button(document.querySelector('.sheet'), 'Continue').click();
    await enterPin();
    expect(document.querySelector('.toast').textContent).toContain('Nothing was recorded.');
  });

  it('a long answer at the foot of the page stays longer than a short one', async () => {
    const { toast } = await import(path.join(CONSOLE, 'ui.js'));
    vi.useFakeTimers();
    try {
      toast('Done.');
      vi.advanceTimersByTime(6000);
      expect(document.querySelector('.toast')).toBeNull();
      toast('x'.repeat(200));
      vi.advanceTimersByTime(15_999);
      expect(document.querySelector('.toast')).not.toBeNull();
      vi.advanceTimersByTime(1);
      expect(document.querySelector('.toast')).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('an ordinary approval from an opened card says that it is done', async () => {
    const opened = await open(waitingCard());
    button(opened, 'Approve').click();
    button(document.querySelector('.sheet'), 'Continue').click();
    await enterPin();
    expect(document.querySelector('.toast').textContent).toBe('Done.');
  });

  it('an empty phrase sends nothing and says what is missing', async () => {
    const opened = await open(waitingCard());
    opened.querySelector('#ask-kind').value = '';
    button(opened, LABEL).click();
    expect(opened.textContent).toContain(ASK_KIND_WORDS.missing);
    expect(posts).toHaveLength(0);
  });

  it('a finished card says what was asked and offers to take it back; the phrase is shown as text', async () => {
    const c = card({ status: 'done', lane: 'done', turn: 'nobody', done: true, stopAsking: { ...STORED, about: '<b>bold</b> requests' } });
    const opened = await open(c, { done: [c] });
    expect(opened.textContent).toContain('You asked not to be asked again about: <b>bold</b> requests');
    expect(opened.querySelector('b')).toBeNull();
    button(opened, 'Ask me about this kind again').click();
    const covers = document.querySelector('.sheet');
    expect(covers.textContent).toContain('Nothing else on this card changes.');
    button(covers, 'Continue').click();
    await enterPin();
    expect(document.body.textContent).toContain('Agents may ask you about this kind again.');
    expect(posts[0].body).toEqual({ action: 'ask-again', titleHash: H('a'), names: 'rt_kind1', pin: '123456' });
  });
});
