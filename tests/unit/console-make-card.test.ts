import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { sourceKeyFor, messageIdFor, makeCardDraft, makeCardBody, openMakeCard } from '../../dashboard/console/make-card.js';

const tg = { kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId: 87 };
const app = { kind: 'conversation', platform: 'app', conversationKey: 'a930b2a4-5276-4540-b0a0-59fbbb3606ac' };
const slack = { kind: 'conversation', platform: 'slack', channelId: 'C1' };

describe('Make a card from a message (work-front-doors stage 2b)', () => {
  it('the source key matches the Chief of Staff keys; Slack and efforts are not offered', () => {
    expect(sourceKeyFor(tg)).toBe('telegram:87');
    expect(sourceKeyFor(app)).toBe('app:a930b2a4-5276-4540-b0a0-59fbbb3606ac');
    expect(sourceKeyFor(slack)).toBeNull();
    expect(sourceKeyFor({ kind: 'effort', id: 'x' })).toBeNull();
  });

  it('the message id is the Telegram id, else the history row key', () => {
    expect(messageIdFor({ messageId: 4521, key: 'k' })).toBe('4521');
    expect(messageIdFor({ messageId: null, key: 'evt-abc' })).toBe('evt-abc');
    expect(messageIdFor({ messageId: null, key: '' })).toBeNull();
  });

  it('prefills a title from the first line and the need from the whole message', () => {
    const d = makeCardDraft({ text: '\n  Can you pick the launch date?\nFriday or Monday works.' });
    expect(d.title).toBe('Can you pick the launch date?');
    expect(d.need).toBe('Can you pick the launch date?\nFriday or Monday works.');
    expect(makeCardDraft({ text: 'x'.repeat(120) }).title.length).toBe(80);
  });

  it('builds the owner card body with its source, and says plainly what is missing', () => {
    const msg = { messageId: 4521, key: 'k', text: 'Pick the date' };
    const ok = makeCardBody({ title: 'Pick the date', need: 'Choose Friday or Monday.', doneWhen: 'The date is chosen' }, tg, msg);
    expect(ok).toEqual({ ok: true, body: { title: 'Pick the date', need: 'Choose Friday or Monday.', doneWhen: [{ id: 'd1', text: 'The date is chosen' }], outward: false, source: { conversationKey: 'telegram:87', messageId: '4521' } } });
    expect(makeCardBody({ title: '', need: 'n', doneWhen: 'd' }, tg, msg)).toEqual({ ok: false, reason: 'Give the card a title.' });
    expect(makeCardBody({ title: 't', need: ' ', doneWhen: 'd' }, tg, msg)).toEqual({ ok: false, reason: 'Say what is needed.' });
    expect(makeCardBody({ title: 't', need: 'n', doneWhen: '' }, tg, msg)).toEqual({ ok: false, reason: 'Say when it is done.' });
    expect(makeCardBody({ title: 't', need: 'n', doneWhen: 'd' }, slack, msg).ok).toBe(false);
  });
});

describe('a message longer than a card can hold (4000)', () => {
  let dom: JSDOM;
  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/', pretendToBeVisual: true });
    for (const [k, value] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0) })) {
      Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
    }
  });
  afterEach(() => { (dom.window.document.querySelector('.sheet-close') as unknown as { click(): void }).click(); dom.window.close(); });
  const open = (text: string) => {
    openMakeCard({ messageId: 4521, key: 'k', text }, tg);
    const form = dom.window.document.querySelector('.sheet')!;
    return { need: form.querySelector('textarea')!.value, notes: [...form.querySelectorAll('.card-note')].map((n) => n.textContent) };
  };

  it('exactly 4000 characters fit whole, and nothing is said', () => {
    expect(open('x'.repeat(4000))).toEqual({ need: 'x'.repeat(4000), notes: [] });
  });

  it('one character more: the open form says so before anything is saved', () => {
    const form = open(`${'x'.repeat(4000)}y`);
    expect(form.need).toBe('x'.repeat(4000));
    expect(form.notes).toEqual(['This message is longer than a card can hold. Its last character is missing here; the message itself stays whole.']);
  });

  it('says how many are missing, and the card keeps its link to the message', () => {
    const msg = { messageId: 4521, key: 'k', text: `${'x'.repeat(4000)}${'y'.repeat(18)}` };
    expect(open(msg.text).notes).toEqual(['This message is longer than a card can hold. Its last 18 characters are missing here; the message itself stays whole.']);
    const built = makeCardBody({ ...makeCardDraft(msg), doneWhen: 'done' }, tg, msg);
    expect(built.body.need).toBe('x'.repeat(4000));
    expect(built.body.source).toEqual({ conversationKey: 'telegram:87', messageId: '4521' });
  });

  it('an emoji on the border is left out whole, never cut in half', () => {
    const form = open(`${'x'.repeat(3999)}😀`);
    expect(form.need).toBe('x'.repeat(3999));
    expect(form.notes[0]).toContain('Its last character is missing here');
  });
});
