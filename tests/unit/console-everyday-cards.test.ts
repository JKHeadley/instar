/**
 * The dashboard page asks for the PIN once, not at every card: the shipped Work page and "Make a card" in jsdom against a
 * stand-in for the server that answers as the routes do (docs/specs/mobile-console-device-signin.md §3.3a).
 */
// @ts-nocheck — the modules are browser-native ESM (.js), no types.
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { signInAtBoot } from '../../dashboard/console/ticket-model.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const H = (c) => c.repeat(64);
const ok = (data) => ({ ok: true, status: 200, data });
const ID = 'wc_0123456789abcdef';
const card = (over = {}) => ({
  id: ID, conversationKey: '0b0c0d0e-0f10-5111-8213-141516171819', status: 'needs-approval', lane: 'waiting-on-you', turn: 'you', started: false, closeout: null,
  needLine: 'Waiting for you', newestAt: '2026-11-17T10:00:00Z', title: 'Pick a venue', titleHash: H('a'), need: 'Choose where the meetup happens.', recommendation: null, doneWhen: [],
  carrier: 'agent', outward: false, waitingOn: null, due: null, materialHash: H('b'), approvalRequired: true, approved: false, approvedBy: null, withdrawn: false, question: null, questions: [],
  evidence: [], claim: null, done: false, doneByAgentOwnEvidence: false, reopens: [], holds: [], archives: [], carrierTrail: [], taps: [], unreadable: null, workable: false,
  mayHaveBeenHandedOver: false, pickups: [], capacity: null, retryOf: null, lineIds: [], repliedAfterQuestion: false, ...over,
});
const asking = () => card({ status: 'waiting-on-person', question: { id: 'rq1', text: 'Which venue?', options: [] } });

let sent; let unlocks; let live; let needsPin; let answers; let tickets; let phoneGives;
function installDom() {
  const w = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/dashboard/console/#/work/board', pretendToBeVisual: true }).window;
  for (const k of ['document', 'location', 'history', 'HTMLElement', 'Node', 'CSS', 'MutationObserver', 'getSelection', 'requestAnimationFrame', 'cancelAnimationFrame']) if (k in w) globalThis[k] = w[k];
  globalThis.window = w; globalThis.localStorage = w.localStorage;
  w.scrollTo = vi.fn(); w.HTMLElement.prototype.scrollIntoView = vi.fn();
  sent = []; unlocks = 0; live = new Set(['phone-proof']); needsPin = null; answers = []; tickets = new Set(['one-use']); phoneGives = 'phone-proof'; localStorage.setItem('instar_token', 'page');
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const u = String(url).replace('http://localhost', '');
    const reply = (status, data) => ({ ok: status < 300, status, json: async () => data });
    if (u === '/dashboard/unlock-check') return reply(200, { accepted: true });
    if (u === '/dashboard/unlock') { unlocks++; live.add(`unlock-${unlocks}`); return reply(200, { token: 't', operatorSessionToken: `unlock-${unlocks}`, operatorSessionExpiresAt: new Date(Date.now() + 900_000).toISOString() }); }
    if (u === '/dashboard/console-ticket') return tickets.delete(JSON.parse(opts.body).ticket) ? reply(200, { token: 'page', everydayProof: { token: phoneGives, expiresAt: new Date(Date.now() + 900_000).toISOString() } }) : reply(401, { error: 'ticket-invalid' });
    if (opts.method !== 'POST') return reply(404, {});
    const body = JSON.parse(opts.body); const h = opts.headers;
    const proof = h['X-Instar-Operator-Session'] || h['X-Instar-Everyday-Proof'];
    sent.push({ url: u, body, proof: proof || null });
    if (answers.length) return reply(...answers.shift());
    if (body.pin) return reply(200, { recordId: 'rt1' });
    if (needsPin) return reply(403, { error: 'person-required', proof: 'pin', why: needsPin });
    if (proof && !live.has(proof)) return reply(401, { error: 'operator-session-expired' });
    if (!proof) return reply(403, { error: 'person-required', proof: 'sign-in' });
    return reply(u === '/work-board/cards' ? 201 : 200, { recordId: 'rt1', cardId: ID });
  });
}
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
const button = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent === text);
const pinField = () => document.querySelector('.pin-input');
async function typePin() {
  await settle();
  pinField().value = '123456';
  document.querySelector('.pin-form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await settle();
}
async function page(c) {
  const { renderWork } = await import(path.join(CONSOLE, 'work.js'));
  const main = document.createElement('main'); document.body.replaceChildren(main);
  const board = { lanes: [{ lane: 'waiting-on-you', cards: [c] }], waitingOnYou: 1, policy: 'every-agent-card', pickups: null, behind: null, settings: null };
  await renderWork(main, { get: async (p) => (p === '/work-board' ? ok(board) : p === '/work/projects' ? ok({ projects: [] }) : { ok: false, reason: 'x' }) });
  return main;
}
async function approve(c = card()) {
  button(await page(c), 'Approve').click();
  button(document.querySelector('.sheet'), 'Continue').click();
  await settle();
}
const ui = () => import(path.join(CONSOLE, 'ui.js'));

beforeEach(() => { vi.resetModules(); installDom(); });

describe('everyday cards', () => {
  it('two cards one after the other: one PIN in all, and it never travels with the card', async () => {
    await approve();
    expect(document.querySelector('.sheet').textContent).toContain('After this, everyday cards need no PIN for 15 minutes while this page stays open.');
    await typePin();
    await approve();
    expect(pinField()).toBeNull();
    expect(unlocks).toBe(1);
    expect(sent.map((s) => s.proof)).toEqual([null, 'unlock-1', 'unlock-1']);
    expect(sent.some((s) => 'pin' in s.body)).toBe(false);
    expect(sent[2].body).toEqual({ action: 'approve', titleHash: H('a'), materialHash: H('b') });
    expect(document.querySelector('.toast')?.textContent ?? document.body.textContent).toContain('Done.');
  });

  it('opened from the owner\'s phone with Face ID: no PIN at all; the sheet with what it covers stays', async () => {
    (await ui()).rememberCardProof({ everydayProof: { token: 'phone-proof', expiresAt: new Date(Date.now() + 900_000).toISOString() } });
    button(await page(card()), 'Approve').click();
    expect(sent).toHaveLength(0);
    expect(document.querySelector('.sheet').textContent).toContain('what this covers');
    button(document.querySelector('.sheet'), 'Continue').click();
    await settle();
    expect(pinField()).toBeNull();
    expect(sent.map((s) => s.proof)).toEqual(['phone-proof']);
  });

  it('a sign-in that ran out in between: one more PIN, and the typed answer goes with it', async () => {
    (await ui()).rememberOperatorSession({ operatorSessionToken: 'gone', operatorSessionExpiresAt: new Date(Date.now() + 900_000).toISOString() });
    const main = await page(asking());
    main.querySelector('input,textarea').value = 'The garden';
    button(main, 'Send answer').click();
    button(document.querySelector('.sheet'), 'Continue').click();
    await typePin();
    expect(sent.map((s) => [s.proof, s.body.answer])).toEqual([['gone', 'The garden'], ['unlock-1', 'The garden']]);
  });

  it('asks again only when the sign-in ran out, never after another refusal, and never twice', async () => {
    (await ui()).rememberOperatorSession({ operatorSessionToken: 'held', operatorSessionExpiresAt: new Date(Date.now() + 900_000).toISOString() });
    answers = [[401, { error: 'unauthorized' }]];
    await approve();
    expect(pinField()).toBeNull(); expect(sent).toHaveLength(1);
    answers = [[401, { error: 'operator-session-expired' }], [401, { error: 'operator-session-expired' }]];
    await approve();
    await typePin();
    expect(sent).toHaveLength(3); expect(pinField()).toBeNull();
  });

  it('closing the PIN sheet sends nothing more', async () => {
    await approve();
    document.querySelector('.sheet-close').click();
    await settle();
    expect(sent.map((s) => s.proof)).toEqual([null]);
  });
});

describe('inside the app, when the page holds no proof (a saved sign-in, or more than 15 minutes later)', () => {
  const app = (answer) => { const postMessage = vi.fn(answer); window.webkit = { messageHandlers: { instarFreshSignIn: { postMessage } } }; return postMessage; };
  const noPin = () => { expect(pinField()).toBeNull(); expect(unlocks).toBe(0); };

  it('the tap asks the app for one ticket, redeems it and needs no PIN; the next card needs no ticket', async () => {
    const asked = app(async () => 'one-use');
    await approve(); await settle(); noPin();
    await approve(); await settle(); noPin();
    expect(asked).toHaveBeenCalledTimes(1);
    expect(sent.map((s) => s.proof)).toEqual([null, 'phone-proof', 'phone-proof']);
  });

  it('an old proof is renewed the same way', async () => {
    (await ui()).rememberCardProof({ everydayProof: { token: 'gone', expiresAt: new Date(Date.now() + 900_000).toISOString() } });
    app(async () => 'one-use');
    await approve(); await settle(); noPin();
    expect(sent.map((s) => s.proof)).toEqual(['gone', 'phone-proof']);
  });

  it('two taps at the same moment share one ticket', async () => {
    const asked = app(async () => 'one-use');
    const { signInWithPhone } = await import(path.join(CONSOLE, 'owner-send.js'));
    expect(await Promise.all([signInWithPhone(), signInWithPhone()])).toEqual([true, true]);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('a second tap on the card while the app still answers is not sent a second time', async () => {
    let give; const asked = app(() => new Promise((r) => { give = r; }));
    const main = await page(card());
    for (let i = 0; i < 2; i++) { button(main, 'Approve').click(); button(document.querySelector('.sheet'), 'Continue').click(); await settle(); }
    expect(document.querySelector('.sheet').textContent).toContain('Your earlier tap on this card is still being sent.');
    give('one-use'); await settle();
    expect(asked).toHaveBeenCalledTimes(1);
    expect(sent.map((s) => s.proof)).toEqual([null, 'phone-proof']);
  });

  it('no answer within a minute counts as none, and a ticket that comes later is not used', async () => {
    let late; app(() => new Promise((r) => { late = r; }));
    const { signInWithPhone } = await import(path.join(CONSOLE, 'owner-send.js'));
    vi.useFakeTimers();
    try {
      const got = signInWithPhone();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(await got).toBe(false);
      late('one-use'); await vi.advanceTimersByTimeAsync(1_000);
      expect(tickets.has('one-use')).toBe(true);
      expect((await ui()).cardProofHeaders()).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('closing the PIN sheet after the app gave nothing sends nothing more', async () => {
    app(async () => null);
    await approve();
    document.querySelector('.sheet-close').click(); await settle();
    expect(sent.map((s) => s.proof)).toEqual([null]);
  });

  it.each([
    ['gives nothing', async () => null], ['refuses', async () => { throw new Error('locked'); }],
    ['gives a used ticket', async () => 'used'], ['gives something else', async () => ({ ticket: 'one-use' })],
  ])('the app %s: the PIN is asked as before', async (_name, answer) => {
    app(answer);
    await approve(); await typePin();
    expect(unlocks).toBe(1);
    expect(sent.map((s) => s.proof)).toEqual([null, 'unlock-1']);
  });

  it('a proof of another sign-in than the one of this page is not used', async () => {
    localStorage.setItem('instar_token', 'another');
    app(async () => 'one-use');
    await approve(); await typePin();
    expect(sent.map((s) => s.proof)).toEqual([null, 'unlock-1']);
  });

  it('a phone whose proof the server refuses still gets the PIN', async () => {
    phoneGives = 'not-taken'; app(async () => 'one-use');
    await approve(); await typePin();
    expect(sent.map((s) => s.proof)).toEqual([null, 'not-taken', 'unlock-1']);
  });

  it('an outward card asks for the PIN and never for a ticket', async () => {
    const asked = app(async () => 'one-use'); needsPin = 'outward';
    await approve(card({ outward: true })); await typePin();
    expect(asked).not.toHaveBeenCalled();
    expect(sent.at(-1)).toMatchObject({ body: { pin: '123456' }, proof: null });
  });
});

describe('typed words when the sign-in is not completed', () => {
  // The opened card, where the answer field stands inside the sheet that the next steps replace.
  const openCard = async (main) => { main.querySelector('.work-open').click(); await settle(); return document.querySelector('.sheet'); };
  const answer = async (main, words) => {
    const sheet = await openCard(main);
    if (words !== undefined) sheet.querySelector('.work-answer .reason-input').value = words;
    button(sheet, 'Send answer').click(); button(document.querySelector('.sheet'), 'Continue').click(); await settle();
  };
  const shut = async () => { document.querySelector('.sheet-close').click(); await settle(); };
  const toastWords = () => document.querySelector('.toast')?.textContent;

  it('an answer stays when the phone gives nothing and the PIN sheet is closed; one more tap sends it once', async () => {
    window.webkit = { messageHandlers: { instarFreshSignIn: { postMessage: async () => null } } };
    const main = await page(asking());
    await answer(main, 'The garden');
    expect(pinField()).not.toBeNull();
    await shut();
    expect(toastWords()).toBe('Not sent. Your answer is kept while this page stays open.');
    expect(sent).toHaveLength(1); // the first try, refused for want of a sign-in; closing sends nothing
    expect((await openCard(main)).querySelector('.work-answer .reason-input').value).toBe('The garden');
    await shut();
    await answer(main); await typePin();
    expect(sent.filter((s) => s.proof).map((s) => s.body.answer)).toEqual(['The garden']);
    expect((await openCard(main)).querySelector('.work-answer .reason-input').value).toBe('');
  });

  it('it is not carried to another question, and Cancel or signing out drops it', async () => {
    await answer(await page(asking()), 'The garden'); await shut();
    const other = await openCard(await page(card({ status: 'waiting-on-person', question: { id: 'rq2', text: 'Which day?', options: [] } })));
    expect(other.querySelector('.work-answer .reason-input').value).toBe('');
    expect(other.textContent).toContain('The question changed, so your earlier answer was not carried over.');
    await shut();
    const main = await page(asking());
    const again = await openCard(main);
    expect(again.querySelector('.work-answer .reason-input').value).toBe('The garden');
    button(again, 'Send answer').click(); button(document.querySelector('.sheet'), 'Cancel').click();
    expect((await openCard(main)).querySelector('.work-answer .reason-input').value).toBe('');
    await shut();
    await answer(main, 'The hall'); await shut();
    (await ui()).forgetDrafts();
    expect((await openCard(main)).querySelector('.work-answer .reason-input').value).toBe('');
  });

  it('the note of a close stays the same way', async () => {
    const main = await page(asking());
    const close = async () => { button(await openCard(main), 'Done').click(); return document.querySelector('.work-close-note'); };
    (await close()).value = 'Booked by phone';
    button(document.querySelector('.sheet'), 'Continue').click(); button(document.querySelector('.sheet'), 'Continue').click(); await settle();
    await shut();
    expect(toastWords()).toBe('Not sent. Your note is kept while this page stays open.');
    expect((await close()).value).toBe('Booked by phone');
  });

  it('a tap without typed words says nothing when the PIN sheet is closed', async () => {
    await approve(); await shut();
    expect(toastWords()).toBeUndefined();
  });
});

describe('cards that keep the PIN', () => {
  it.each([
    ['outward', 'This one sends something outside or costs money, so it needs your PIN.'],
    ['removes', 'This cannot be undone, so it needs your PIN.'],
    ['sensitive-act', 'This card asks for more than everyday work, so it needs your PIN.'],
  ])('%s: the PIN field with one line why, although the page is signed in', async (why, words) => {
    (await ui()).rememberOperatorSession({ operatorSessionToken: 'unlock-0', operatorSessionExpiresAt: new Date(Date.now() + 900_000).toISOString() });
    live.add('unlock-0'); needsPin = why;
    await approve(card({ outward: why === 'outward' }));
    expect(document.querySelector('.sheet').textContent).toContain(words);
    await typePin();
    expect(unlocks).toBe(0);
    expect(sent.at(-1)).toMatchObject({ body: { action: 'approve', pin: '123456' }, proof: null });
  });
});

describe('making a card from a message', () => {
  const make = async () => {
    const { openMakeCard } = await import(path.join(CONSOLE, 'make-card.js'));
    const made = [];
    openMakeCard({ messageId: 7, text: 'Pick the date' }, { kind: 'conversation', platform: 'telegram', topicId: 87 }, { onMade: (id) => made.push(id) });
    document.querySelector('[aria-label="Done when"]').value = 'The date is chosen';
    button(document.querySelector('.sheet'), 'Make the card').click();
    await settle();
    return made;
  };
  it('never sends without a sign-in, because that would make the agent\'s own card', async () => {
    await make();
    expect(sent).toHaveLength(0);
    document.querySelector('.sheet-close').click();
    await settle();
    expect(sent).toHaveLength(0);
  });
  it('one PIN, then none; the card is sent as not outward', async () => {
    const first = await make();
    await typePin();
    expect(first).toEqual([ID]);
    expect(await make()).toEqual([ID]);
    expect(unlocks).toBe(1);
    expect(sent.map((s) => [s.proof, s.body.outward, 'pin' in s.body])).toEqual([['unlock-1', false, false], ['unlock-1', false, false]]);
  });
});

describe('a half-written card', () => {
  const open = async () => {
    const { openMakeCard } = await import(path.join(CONSOLE, 'make-card.js'));
    openMakeCard({ messageId: 7, text: 'Pick the date' }, { kind: 'conversation', platform: 'telegram', topicId: 87 });
    return document.querySelector('.sheet');
  };
  const fields = (sheet) => ['Card title', 'What is needed', 'Done when'].map((l) => sheet.querySelector(`[aria-label="${l}"]`));
  const mine = ['Pick a day', 'A day in spring', 'The day is chosen'];
  const write = async () => { const sheet = await open(); fields(sheet).forEach((f, i) => { f.value = mine[i]; }); button(sheet, 'Make the card').click(); await settle(); };

  it('all three fields stay when the PIN sheet is closed; one more tap makes one card', async () => {
    window.webkit = { messageHandlers: { instarFreshSignIn: { postMessage: async () => null } } };
    await write();
    expect(pinField()).not.toBeNull();
    document.querySelector('.sheet-close').click(); await settle();
    expect(document.querySelector('.toast')?.textContent).toBe('Not made. Your card is kept while this page stays open.');
    expect(sent).toHaveLength(0);
    const again = await open();
    expect(again.textContent).toContain('It sends nothing outside and spends nothing.');
    expect(fields(again).map((f) => f.value)).toEqual(mine);
    button(again, 'Make the card').click(); await typePin();
    expect(sent.map((s) => [s.body.title, s.body.need, s.body.doneWhen[0].text])).toEqual([mine]);
    expect(fields(await open()).map((f) => f.value)).toEqual(['Pick the date', 'Pick the date', '']);
  });

  it('Cancel drops it, also while the phone is still asked: a late ticket makes no card', async () => {
    let give; window.webkit = { messageHandlers: { instarFreshSignIn: { postMessage: () => new Promise((r) => { give = r; }) } } };
    await write();
    button(document.querySelector('.sheet'), 'Cancel').click();
    give('one-use'); await settle();
    expect(sent).toHaveLength(0);
    expect(fields(await open()).map((f) => f.value)).toEqual(['Pick the date', 'Pick the date', '']);
  });
});

describe('Cancel while an old sign-in is renewed', () => {
  it('the server refused the proof the page held, the person cancels, the ticket comes late: only the refused request was sent', async () => {
    let give; window.webkit = { messageHandlers: { instarFreshSignIn: { postMessage: () => new Promise((r) => { give = r; }) } } };
    (await ui()).rememberOperatorSession({ operatorSessionToken: 'gone', operatorSessionExpiresAt: new Date(Date.now() + 900_000).toISOString() });
    const { openMakeCard } = await import(path.join(CONSOLE, 'make-card.js'));
    openMakeCard({ messageId: 7, text: 'Pick the date' }, { kind: 'conversation', platform: 'telegram', topicId: 87 });
    document.querySelector('[aria-label="Done when"]').value = 'The date is chosen';
    button(document.querySelector('.sheet'), 'Make the card').click(); await settle();
    button(document.querySelector('.sheet'), 'Cancel').click();
    give('one-use'); await settle();
    expect(sent.map((s) => s.proof)).toEqual(['gone']);
    expect(pinField()).toBeNull();
  });
});

describe('the page\'s memory of its sign-ins', () => {
  it('a redeemed ticket hands over the everyday proof; signing out forgets both', async () => {
    const { rememberCardProof, rememberOperatorSession, cardProofHeaders, forgetCardProof } = await ui();
    const everydayProof = { token: 'phone-proof', expiresAt: new Date(Date.now() + 900_000).toISOString() };
    const r = await signInAtBoot({ storedToken: '', ticket: 'x'.repeat(43), fetchFn: async () => ({ ok: true, json: async () => ({ token: 'fresh', everydayProof }) }), keep: rememberCardProof });
    expect(r).toEqual({ token: 'fresh', via: 'ticket' });
    expect(cardProofHeaders()).toEqual({ 'X-Instar-Everyday-Proof': 'phone-proof' });
    rememberOperatorSession({ operatorSessionToken: 'unlock-9', operatorSessionExpiresAt: everydayProof.expiresAt });
    expect(cardProofHeaders()).toEqual({ 'X-Instar-Operator-Session': 'unlock-9' });
    forgetCardProof();
    expect(cardProofHeaders()).toBeNull();
    rememberCardProof({ everydayProof: { token: 'old', expiresAt: new Date(Date.now() - 1).toISOString() } });
    expect(cardProofHeaders()).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain('proof');
  });
});
