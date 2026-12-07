/** Project Momentum S11 §3 Source: owner-only candidates from the pool history read, and honest coverage. */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { poolSearchCandidates, nativeTelegramId, type StoredTelegramRow, type PoolSearchAnswer } from '../../src/core/PurposePoolHistory.js';
import { buildPurposeRecord } from '../../src/core/PurposeRecordBuilder.js';
import { chooseVerdict } from '../../src/core/PurposeVerdict.js';

const OWNER = 111;
const stored: StoredTelegramRow[] = [
  { messageId: 5, topicId: 149855, text: 'review every project against my words, daily at least', fromUser: true, timestamp: '2026-11-26T23:09:00Z', telegramUserId: OWNER },
  { messageId: 6, topicId: 149855, text: 'a teammate saying the review should be weekly', fromUser: true, timestamp: '2026-11-27T01:00:00Z', telegramUserId: 222 },
  { messageId: 9, topicId: 141385, text: 'make Project Alignment a built-in standing project for every agent', fromUser: true, timestamp: '2026-11-26T23:00:00Z', telegramUserId: OWNER },
];
const lookup = (topicId: number, nativeId: number | null, snippet: string): StoredTelegramRow | null | 'ambiguous' =>
  stored.find((r) => r.topicId === topicId && (nativeId !== null ? r.messageId === nativeId : r.text.includes(snippet))) ?? null;
const isOwner = (r: StoredTelegramRow) => r.telegramUserId === OWNER;
const hit = (topic: number, id: string, snippet = '') => ({ ref: `telegram:${topic}`, messageId: id, fromUser: true, snippet });

describe('S11 pool history read', () => {
  it('every machine answering gives complete coverage; only the owner\'s messages are taken', () => {
    const answers: PoolSearchAnswer[] = [
      { results: [hit(149855, 'in:5'), hit(149855, 'in:6'), hit(141385, 'in:9')], partial: false, failedMachines: [], unsearched: [] },
      { results: [hit(141385, 'in:9')], partial: false, failedMachines: [], unsearched: [] },
    ];
    const c = poolSearchCandidates(answers, lookup, isOwner);
    expect(c.complete).toBe(true);
    expect(c.rows.map((r) => r.messageId)).toEqual([5, 9]); // the teammate's message (222) is not the owner's
    expect(c.gaps).toEqual([]);
  });
  it('one machine not reached gives incomplete coverage that names it', () => {
    const answers: PoolSearchAnswer[] = [
      { results: [hit(149855, 'in:5')], partial: true, failedMachines: ['m-laptop'], unsearched: [] },
      { results: [], partial: false, failedMachines: ['m-laptop'], unsearched: [] },
    ];
    const c = poolSearchCandidates(answers, lookup, isOwner);
    expect(c.complete).toBe(false);
    expect(c.failedMachines).toEqual(['m-laptop']);
    expect(c.gaps[0]).toMatch(/m-laptop/);
    expect(c.rows.map((r) => r.messageId)).toEqual([5]);
  });
  it('a hit held only on another machine, an unsearched platform or a search that did not answer leaves coverage incomplete', () => {
    expect(poolSearchCandidates([{ results: [hit(9999, 'in:77')], failedMachines: [], unsearched: [] }], lookup, isOwner)).toMatchObject({ complete: false, unheld: 1 });
    expect(poolSearchCandidates([{ results: [], failedMachines: [], unsearched: ['telegram'] }], lookup, isOwner).complete).toBe(false);
    expect(poolSearchCandidates([null], lookup, isOwner).complete).toBe(false);
  });
  it('a partial answer naming no machine is incomplete ("partial: unnamed"); a search row\'s own fromUser flag never makes an owner', () => {
    const partial = poolSearchCandidates([{ results: [hit(149855, 'in:5')], partial: true, failedMachines: [], unsearched: [] }], lookup, isOwner);
    expect(partial.complete).toBe(false);
    expect(partial.gaps).toContain('partial: unnamed');
    const noSender = poolSearchCandidates([{ results: [{ ref: 'telegram:149855', messageId: 'in:6', fromUser: true, snippet: '' }] }], lookup, () => false);
    expect(noSender.rows).toEqual([]);
  });
  it('a text-only hit matching several stored rows is left out and leaves coverage incomplete', () => {
    const c = poolSearchCandidates([{ results: [{ ref: 'telegram:149855', messageId: '', fromUser: true, snippet: 'review' }], partial: false, failedMachines: [], unsearched: [] }], () => 'ambiguous', isOwner);
    expect(c).toMatchObject({ complete: false, ambiguous: 1, rows: [] });
  });
  it('a busy project: more than 50 hits, capped, every machine searched, is complete but truncated and still gets a verdict', async () => {
    const many: StoredTelegramRow[] = Array.from({ length: 60 }, (_, i) => ({ messageId: 1000 + i, topicId: 150870, text: `ship the purpose review piece number ${i} for every agent`, fromUser: true, timestamp: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString(), telegramUserId: OWNER }));
    const answers: PoolSearchAnswer[] = [
      { results: many.slice(10).map((r) => hit(150870, `in:${r.messageId}`)), partial: true, capped: true, failedMachines: [], unsearched: [] },
      { results: many.slice(0, 50).map((r) => hit(150870, `in:${r.messageId}`)), partial: true, capped: true, failedMachines: [], unsearched: [] },
    ];
    const c = poolSearchCandidates(answers, (t, id) => many.find((r) => r.topicId === t && r.messageId === id) ?? null, isOwner);
    expect(c).toMatchObject({ complete: true, truncated: true, gaps: [] });
    expect(c.notes.join(' ')).toMatch(/more matches than its limit/);
    expect(c.rows).toHaveLength(60);
    expect(Date.parse(c.rows[0].timestamp)).toBeGreaterThan(Date.parse(c.rows[59].timestamp)); // newest first
    const origin = many[0].text;
    const facts = await buildPurposeRecord({
      candidates: async () => ({ messages: c.rows.map((r) => ({ messageId: `${r.topicId}:${r.messageId}`, conversationKey: 'telegram:150870', text: r.text, at: Date.parse(r.timestamp), sender: 'owner' as const, access: { kind: 'all-bearers' as const, sources: ['telegram:150870'] } })), coverage: { conversations: ['telegram:150870'], machines: ['m1', 'm2'], through: 1, complete: c.complete, truncated: c.truncated, notes: c.notes } }),
      ask: async () => JSON.stringify({ messages: [{ messageId: '150870:1000', direction: true, kind: 'origin', spans: [{ text: origin, endorsed: { kind: 'own-voice-continuous', messageId: '150870:1000', reason: 'own words' }, keepsQualifications: true, supersededLater: false }] }] }),
      previous: () => null, write: () => ({ outcome: 'emitted' }), scrub: (t) => t, leaseEpoch: () => 1, now: () => 1,
    }, { conversationKey: 'telegram:150870', title: 'Momentum' });
    expect(facts.couldntCheck).toBeNull();
    const v = chooseVerdict({ couldntCheck: facts.couldntCheck, lifecycle: 'active', items: [{ ref: 'pr:1', kind: 'shipped', source: 'merged-pr', class: 'serves-purpose' }], predicates: { substantialSideQuest: false, shippedSideQuestOutweighs: false, verifiedNotStarted: false } });
    expect(v.verdict).toBe('aligned');
  });
  it('a capped answer with a machine not reached stays incomplete', () => {
    const c = poolSearchCandidates([{ results: [hit(149855, 'in:5')], partial: true, capped: true, failedMachines: ['m-mini'], unsearched: [] }], lookup, isOwner);
    expect(c).toMatchObject({ complete: false, truncated: false });
  });
  it('a few ambiguous hits are skipped and noted; coverage stays complete unless most hits are ambiguous', () => {
    const answers: PoolSearchAnswer[] = [{ results: [hit(149855, 'in:5'), hit(141385, 'in:9'), { ref: 'telegram:149855', messageId: '', fromUser: true, snippet: 'review' }], partial: false, failedMachines: [], unsearched: [] }];
    const amb = (t: number, id: number | null, sn: string) => (id === null ? 'ambiguous' as const : lookup(t, id, sn));
    const c = poolSearchCandidates(answers, amb, isOwner);
    expect(c).toMatchObject({ complete: true, ambiguous: 1 });
    expect(c.notes.join(' ')).toMatch(/matched several stored messages/);
  });
  it('reads native ids from in:/out: and bare forms', () => {
    expect(nativeTelegramId('in:42')).toBe(42);
    expect(nativeTelegramId('17')).toBe(17);
    expect(nativeTelegramId('h-telegram-149855-88')).toBe(88);
    expect(nativeTelegramId('')).toBeNull();
  });
  it('the runtime searches pool-wide whenever more than one machine is paired', () => {
    const rt = fs.readFileSync(path.join(__dirname, '../../src/server/purposeReviewServiceRuntime.ts'), 'utf8');
    expect(rt).toContain("const scope = pairedMachines().length > 1 ? '&scope=pool' : '';");
    expect(rt).toContain('complete: pool.complete');
    expect(rt).toContain("replyLinks: { scope: 'replies sent through this machine'");
  });
});
