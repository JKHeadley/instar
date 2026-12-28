/**
 * Answers under a question. Named faults: a button with an answer the section did not name (each case below was a wrong
 * button in a trial on real messages), and an owner's message that closes a question it does not answer.
 */
import { describe, it, expect } from 'vitest';
import { delayedTapNotice, answerMarkup, answeredQuestions, answersFromSection, answersOnButtons, answersTaken, hasAskSection, namedAnswers, tappedAnswer, type AnswerHistoryRow } from '../../src/messaging/answerButtons.js';

const ask = (s: string): string => `The pump test is done.\n\n**What I need from you**\n${s}`;

describe('answers named by the "What I need from you" section', () => {
  it.each<[string, string[]]>([
    ['- Buy the blue lamp? Reply "yes, buy it" or "no".', ['yes, buy it', 'no']],
    ['Paint it today? Reply “red”, “green”, or “wait”.', ['red', 'green', 'wait']],
    ['Just reply **yes** or **no**.', ['yes', 'no']],
    ['Reply "keep" to leave it on, or "remove" and I take it down.', ['keep', 'remove']],
    ['Reply "yes lamp" to order it now.\nReply "no lamp" to wait for spring.', ['yes lamp', 'no lamp']],
    ['Move the shelf? Reply "yes" and I do it at noon.', ['yes', 'no']],
    ['Pay up to $5 more? Reply "yes" and Robin can order it.', ['yes', 'no']],
  ])('%s', (section, answers) => { expect(answersFromSection(ask(section))).toEqual(answers); });

  it.each([
    '1. The lamp? Reply "yes" or "no".\n2. The shelf? Reply "keep" or "sell".',
    '- Move the shelf? Reply "yes".\n- Carry the box out and reply "carried".',
    'Reply "lamp: yes" or "no", and "shelf: yes" or "no".',
    'Reply "yes" for the first, or "both" for the second.',
    'Reply "yes" to that message.',
    'Reply "yes" and which colour you want.',
    'Reply "yes" and what will hang there.',
    'Reply "yes" to go ahead, or tell me what to change.',
    'Reply "10:30" to take it, or reply with another time today.',
    'Reply "yes, Mill Lane" if the address is right. Otherwise, tell me the street.',
    'Carry the box out and reply "carried".',
    'Plug the lamp in when you can.',
    'Nothing right now.',
  ])('no buttons: %s', (section) => { expect(answersFromSection(ask(section))).toBeNull(); });

  it('no buttons for the same words outside that section', () => {
    expect(answersFromSection('Reply "yes" or "no".')).toBeNull();
  });
});

it('a section is seen every time the same message is read, and only at the start of a line', () => {
  const ask = 'The lamp is broken.\n\n**What I need from you:** tell me which colour you want.';
  expect([hasAskSection(ask), hasAskSection(ask), hasAskSection(ask)]).toEqual([true, true, true]);
  expect(hasAskSection('That is all; what I need from you is nothing.')).toBe(false);
});

it('answers a sender names: 1 to 4, different, short, no command and no stop word', () => {
  expect(namedAnswers(undefined)).toBeNull();
  expect(namedAnswers([' Done ', 'Not now'])).toEqual(['Done', 'Not now']);
  expect(namedAnswers(['Done'])).toEqual(['Done']);
  for (const bad of [[], ['a', 'b', 'c', 'd', 'e'], ['Yes', 'yes'], ['/new', 'no'], ['stop everything', 'no'], ['x'.repeat(41), 'no'], 'Done']) {
    expect(namedAnswers(bad)).toHaveProperty('error');
  }
});

it('answers that travel to another machine are read back from what was sent, never guessed', () => {
  expect(answersOnButtons(answerMarkup(['yes', 'no']))).toEqual(['yes', 'no']);
  expect(answersOnButtons({ inline_keyboard: [[{ text: 'Approve', callback_data: 'wb:1' }]] })).toBeUndefined();
  expect(answersOnButtons(undefined)).toBeUndefined();
  expect(answersTaken({ answers: ['yes', 'no'] })).toEqual(['yes', 'no']);
  for (const none of [undefined, {}, { answers: [] }, { answers: ['/new', 'no'] }]) expect(answersTaken(none)).toBeUndefined();
});

it('a tapped button without its words gives no answer', () => {
  expect(tappedAnswer('qa:1', [[{ text: 'yes', callback_data: 'qa:0' }], [{ text: 'no', callback_data: 'qa:1' }]])).toBe('no');
  expect(tappedAnswer('qa:1', undefined)).toBeNull();
});

describe('which question the owner has answered', () => {
  const OWNER = 7;
  const asked: AnswerHistoryRow[] = [
    { messageId: 1, text: 'Lamp?', fromUser: false, answers: ['yes, buy it', 'no'] },
    { messageId: 2, text: 'Paint?', fromUser: false, answers: ['red', 'no'] },
  ];
  const after = (text: string, over: Partial<AnswerHistoryRow> = {}): number[] => [...answeredQuestions([...asked, { messageId: 3, text, fromUser: true, telegramUserId: OWNER, ...over }], OWNER)];

  it('a reply answers its own question, whatever it says, also one this history does not hold', () => {
    expect(after('let me think', { replyToMessageId: 1 })).toEqual([1]);
    expect(after('red', { replyToMessageId: 99 })).toEqual([99]);
  });

  it('a plain message answers only the newest, and only word for word', () => {
    for (const text of ['Red.', ' no!']) expect(after(text), text).toEqual([2]);
    for (const text of ['The boat is late today', 'yes, buy it', 'red, but only Tuesday', 'No idea']) expect(after(text), text).toEqual([]);
  });

  it('after any later message of the agent, a question or a note, a plain "no" closes nothing', () => {
    for (const later of ['Shall I paint the door too?', 'The paint is on its way.']) {
      const rows = [...asked, { messageId: 3, text: later, fromUser: false }, { messageId: 4, text: 'no', fromUser: true, telegramUserId: OWNER }];
      expect([...answeredQuestions(rows, OWNER)], later).toEqual([]);
      expect([...answeredQuestions([...rows.slice(0, 3), { ...rows[3]!, replyToMessageId: 2 }], OWNER)], later).toEqual([2]);
    }
  });

  it('nobody else answers one', () => {
    expect(after('red', { telegramUserId: 8 })).toEqual([]);
    expect(after('red', { teamPhone: true })).toEqual([]);
  });
});

it('identifies the original tap in the configured zone and offers retry only with buttons', () => {
  expect(delayedTapNotice).toBeTypeOf('function');
  const at = Date.parse('2026-12-28T13:44:12Z');
  expect(delayedTapNotice('Yes, set it', at, 'America/Los_Angeles', false, true))
    .toBe(`Your tap on "Yes, set it" at 5:44:12 AM didn't arrive. Please tap again or write your answer.`);
  expect(delayedTapNotice('No', at, 'UTC', false, false))
    .toBe(`Your tap on "No" at 1:44:12 PM didn't arrive. Please write your answer.`);
  expect(delayedTapNotice('No', at, 'UTC', true, true))
    .toBe(`I'm not sure yet that your tap on "No" at 1:44:12 PM arrived. If I don't reply in a few minutes, please write your answer.`);
});

it('uses local time when the zone is empty or invalid and keeps the complete button label', () => {
  expect(delayedTapNotice).toBeTypeOf('function');
  const at = Date.parse('2026-12-28T13:44:12Z');
  const label = 'a'.repeat(38) + '🌱';
  expect(tappedAnswer('qa:0', answerMarkup([label]).inline_keyboard)).toBe(label);
  for (const zone of ['', 'Mars/Garden']) {
    expect(delayedTapNotice(label, at, zone, false, true))
      .toBe(`Your tap on "${label}" at ${new Date(at).toLocaleTimeString('en-US')} didn't arrive. Please tap again or write your answer.`);
  }
});
