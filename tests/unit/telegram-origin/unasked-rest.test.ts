/** S2251 — which message goes at once, and which rests because nobody asked for it. */
import { describe, expect, it } from 'vitest';
import { goesAtOnce, restMinutes } from '../../../src/messaging/telegram-origin/OriginRest.js';
import type { RestRow, RestSource } from '../../../src/messaging/telegram-origin/OriginRest.js';

const HOUR = 3_600_000, now = 1_000 * HOUR;
const person = (hoursAgo: number): RestRow => ({ fromUser: true, agent: false, at: now - hoursAgo * HOUR });
const agent = (hoursAgo: number): RestRow => ({ fromUser: false, agent: true, at: now - hoursAgo * HOUR });
const notice = (hoursAgo: number): RestRow => ({ fromUser: false, agent: false, at: now - hoursAgo * HOUR });
const five = [5, 4.8, 4.6, 4.4, 4.2].map(agent);
const facts = (over: Partial<RestSource> = {}): RestSource => ({ minutes: () => 10, history: () => ({ rows: [person(6), ...five], complete: true }), openRequest: () => false, ...over });
const rows = (list: RestRow[], complete = true): Partial<RestSource> => ({ history: () => ({ rows: list, complete }) });
const decide = (over: Partial<RestSource> = {}, input: Partial<Parameters<typeof goesAtOnce>[1]> = {}) =>
  goesAtOnce(facts(over), { topicId: 42, now, asks: false, notAFirstSend: false, critical: false, replacements: 0, ...input });

describe('an update rests only when every fact says nobody asked for it', () => {
  it('rests: the person was answered long ago, or no person ever wrote', () => {
    expect(decide()).toBeNull();
    expect(decide(rows([]))).toBeNull();
    expect(decide(rows(five))).toBeNull();
  });
  it.each([
    ['a person wrote in the last two hours', rows([person(1.9), ...five.map(() => agent(1))]), {}, 'person-recent'],
    ['the full answer three hours after "I am looking into it"', rows([person(3.1), agent(3)]), {}, 'answer'],
    ['the fifth message after a person; notices of the server do not count', rows([person(6), ...five.slice(1), notice(4), notice(3)]), {}, 'answer'],
    ['a request of a person is open', { openRequest: () => true }, {}, 'request-open'],
    ['it asks something', {}, { asks: true }, 'asks'],
    ['a repeated delivery, stop reply or system message', {}, { notAFirstSend: true }, 'not-a-first-send'],
    ['named critical', {}, { critical: true }, 'critical'],
    ['the history cannot be read', { history: () => null }, {}, 'unreadable'],
    ['reading fails', { history: () => { throw new Error('no log'); } }, {}, 'unreadable'],
    ['the request list cannot be read', { openRequest: () => null }, {}, 'unreadable'],
    ['the part that was read is too short to tell', rows([agent(1), agent(1)], false), {}, 'unreadable'],
    ['replaced twice already', {}, { replacements: 3 }, 'replaced-twice'],
    ['switched off', { minutes: () => 0 }, {}, 'off'],
  ] as const)('at once: %s', (_name, over, input, reason) => { expect(decide(over as Partial<RestSource>, input)).toBe(reason); });
  it('the setting is whole minutes up to an hour; anything else is ten', () => {
    expect([{ restUnasked: { minutes: 0 } }, { restUnasked: { minutes: 25 } }, { restUnasked: { minutes: 600 } }, { restUnasked: { minutes: '5' } }, undefined].map(restMinutes)).toEqual([0, 25, 10, 10, 10]);
  });
});
