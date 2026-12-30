/**
 * A question the owner has already answered, through the real POST /telegram/reply route. Only the
 * models are scripted: the route, the operator binding, the message store, the index of meanings,
 * the look and the review are real. Every sentence here is invented.
 */
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { resolveFrameworkTranscriptPath } from '../../src/core/FrameworkSessionStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { ConversationEmbeddingIndex } from '../../src/memory/ConversationEmbeddingIndex.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import { createRoutes } from '../../src/server/routes.js';
import { FakeEmbedder, fakeVector } from '../helpers/fakeEmbedder.js';
import { TopicOperatorStore } from '../../src/users/TopicOperatorStore.js';

const RULE = 'B28_ANSWERED_BEFORE';
const AGAIN = 'One thing is open. Should the garden lights switch off at midnight, or stay on?';
const HIT = '{"asks": "lights off", "same": 1, "difference": "", "kind": "other", "words": "Yes, off at midnight."}';
const PASS = '{"pass": true, "rule": "", "issue": "", "suggestion": ""}';

describe('a question the owner has already answered', () => {
  const ends: Array<() => void | Promise<void>> = [];
  afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); });

  const words = 'Use the garden timer for the lights.';
  const card = `outside the card
<!-- card:start -->
${words} (779)
<!-- card:end -->`;
  const match = JSON.stringify({ kind: 'covered', line: words, messageId: 779 });
  async function start(o: { audience?: 'owner' | 'place' | 'none'; broken?: 'folder' | 'dangling' | 'unreadable'; card?: string; standing?: string | Promise<string>; verdict?: string | Error; review?: string; bound?: boolean; answered?: boolean; meaning?: boolean } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'answered-route-'));
    ends.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'answered-route-fixture' }));
    const memory = new TopicMemory(dir); await memory.open(); ends.push(() => memory.close());
    const day = Date.now() - 6 * 86_400_000; const at = (m: number) => new Date(day + m * 60_000).toISOString();
    memory.insertMessage({ messageId: 501, topicId: 43, text: 'Should the garden lights switch off at midnight every evening?', fromUser: false, timestamp: at(0), sessionName: null });
    const index = new ConversationEmbeddingIndex({ dbPath: path.join(dir, 'meanings.db'), dimensions: 384 }); index.open(); ends.push(() => index.close());
    index.upsert({ ref: 'telegram:43', key: '501', platform: 'telegram', at: at(0), fromUser: false, hash: 'h', embedding: fakeVector('Should the garden lights switch off at midnight every evening?') });
    if (o.answered !== false) memory.insertMessage({ messageId: 502, topicId: 43, text: 'Yes, off at midnight.', fromUser: true, timestamp: at(3), sessionName: null, telegramUserId: 7001, forwarded: false });
    const operators = new TopicOperatorStore(path.join(dir, 'state'));
    if (o.bound !== false) for (const topic of [42, 43]) operators.setAuthenticatedOperator(topic, { platform: 'telegram', uid: '7001', displayName: 'Robin' }, { kind: 'authenticated-inbound', ingress: 'telegram-polling', authorization: 'telegram-is-authorized-sender', senderUid: '7001', messageId: '1' });
    if (o.card !== undefined) {
      fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
      const file = path.join(dir, 'state', 'owner-standing-decisions.md');
      if (o.broken === 'folder') fs.mkdirSync(file);
      else if (o.broken === 'dangling') fs.symlinkSync(path.join(dir, 'absent'), file);
      else {
        fs.writeFileSync(file, o.card);
        if (o.broken === 'unreadable') fs.chmodSync(file, 0);
      }
    }
    const standingLooks: string[] = [];
    const looks: string[] = []; const reviews: string[] = []; const sent: string[] = [];
    const looker = { evaluate: async (p: string, opts?: { attribution?: { component?: string } }) => { if (opts?.attribution?.component === 'StandingDecisionJudge') {
      standingLooks.push(p);
      if (o.standing === 'late') return new Promise<string>(() => {});
      return o.standing ?? match;
    }
    if (opts?.attribution?.component !== 'AnsweredBeforeJudge') return '{}'; looks.push(p); if (o.verdict instanceof Error) throw o.verdict; if (o.verdict === 'never') await new Promise(() => {}); return o.verdict ?? HIT; } } as unknown as IntelligenceProvider;
    const reviewer = { evaluate: async (p: string) => { reviews.push(p);
      return o.review ?? PASS; } } as unknown as IntelligenceProvider;
    const app = express(); app.use(express.json());
    app.use(createRoutes({
      config: { authToken: 'test', stateDir: dir, port: 0, projectName: 'test', projectDir: dir, developmentAgent: true, messaging: [] },
      messagingToneGate: new MessagingToneGate(reviewer), intelligence: looker, topicMemory: memory, topicOperatorStore: operators, conversationMeaning: o.meaning === false ? null : { index, embedder: new FakeEmbedder() },
      telegram: { sendToTopic: async (topicId: number, text: string) => { sent.push(text); return { messageId: 900 + sent.length, topicId }; } },
      sessionManager: { clearInjectionTracker: () => {}, memoryAudienceKind: () => o.audience ?? 'owner' },
    } as never));
    const server = app.listen(0); ends.push(() => new Promise<void>((done) => { server.close(() => done()); }));
    const reply = async (text: string, metadata?: Record<string, unknown>) => {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/telegram/reply/42`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ...(metadata ? { metadata } : {}) }) });
      return { status: res.status, body: await res.json() as Record<string, unknown> };
    };
    return { reply, looks, reviews, sent, standingLooks, file: path.join(dir, 'state', 'owner-standing-decisions.md') };
  }

  it('returns a numbered standing decision without a similar question and accepts a reason', async () => {
    const h = await start({ card, answered: false });
    const log: string[] = [];
    const spy = vi.spyOn(console, 'warn').mockImplementation((...line) => { log.push(line.join(' ')); });
    ends.push(() => spy.mockRestore());
    const r = await h.reply(AGAIN);
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ rule: RULE, error: 'tone-gate-advisory' });
    expect(r.body.issue).toContain(words);
    expect(r.body.issue).toContain('message 779');
    expect(h.standingLooks).toHaveLength(1);
    expect(h.standingLooks[0]).not.toContain('outside the card');
    expect(h.sent).toEqual([]);
    expect((await h.reply(AGAIN, { toneAdvisoryAck: RULE, toneAdvisoryAckReason: 'This time the garden timer is broken.' })).status).toBe(200);
    expect(h.standingLooks).toHaveLength(1);
    expect(h.sent).toEqual([AGAIN]);
    const rows = log.filter(line => line.startsWith('[tone-gate] ') && line.includes('standing-word'));
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain('"advisoryOverridden":true');
    expect(log.join()).not.toContain(words);
  });

  it('recognizes quoted words without quotation marks and a second citation', async () => {
    const h = await start({ card: card.replace(words + ' (779)', '"' + words + '" (778, 779)'), answered: false });
    const r = await h.reply(AGAIN);
    expect(r.status).toBe(422);
    expect(r.body.issue).toContain('message 779');
  });

  it('checks only the words before a copied citation and following text', async () => {
    const line = words + ' (779): Water the plants.';
    const h = await start({
      card: card.replace('(779)', '(779): Water the plants. (780)'),
      standing: JSON.stringify({ kind: 'covered', line, messageId: 779 }), answered: false,
    });
    const r = await h.reply(AGAIN);
    expect(r.status).toBe(422);
    expect(r.body.issue).toContain(words);
    expect(r.body.issue).not.toContain('Water the plants.');
  });

  it('does not attach text following a citation to that earlier number', async () => {
    const h = await start({
      card: card.replace('(779)', '(779): Water the plants. (780)'),
      standing: JSON.stringify({ kind: 'covered', line: 'Water the plants.', messageId: 779 }), answered: false,
    });
    expect((await h.reply(AGAIN)).status).toBe(200);
  });

  it('reads a verdict inside a code fence', async () => {
    const h = await start({ card, standing: '```json\n' + match + '\n```', answered: false });
    expect((await h.reply(AGAIN)).status).toBe(422);
  });

  it('uses the shared wait for a decision one second after review without an earlier answer', async () => {
    let release!: (result: string) => void;
    const standing = new Promise<string>(resolve => { release = resolve; });
    const h = await start({ card, standing, answered: false });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const reply = h.reply(AGAIN);
      await vi.waitFor(() => expect(h.reviews.length).toBeGreaterThan(0));
      await vi.advanceTimersByTimeAsync(1000);
      release(match);
      expect((await reply).status).toBe(422);
      expect(h.looks).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  }, 15_000);

  it('does not borrow words from the previous citation on the same line', async () => {
    const h = await start({ card: card.replace('(779)', '(778) Water the plants. (779)'), answered: false });
    expect((await h.reply(AGAIN)).status).toBe(200);
  });

  it('keeps an earlier answer ahead of a standing decision', async () => {
    const h = await start({ card });
    expect((await h.reply(AGAIN)).body.issue).toContain('message 502');
  });

  it.each([
    ['a spending request', JSON.stringify({ kind: 'reserved', line: words, messageId: 779 }), 'May I buy a new timer?'],
    ['invented words', JSON.stringify({ kind: 'covered', line: 'Install a timer.', messageId: 779 }), AGAIN],
    ['a different number', JSON.stringify({ kind: 'covered', line: words, messageId: 776 }), AGAIN],
    ['a broken verdict', '{', AGAIN],
    ['a late verdict', 'late', AGAIN],
  ])('sends without a standing hint for %s', async (_name, standing, question) => {
    const h = await start({ card, standing, answered: false });
    expect((await h.reply(question)).status).toBe(200);
    expect(h.sent).toEqual([question]);
  }, 15_000);

  it.each(['place', 'none'] as const)('keeps a private decision out of a %s audience', async audience => {
    const h = await start({ audience, card, answered: false });
    expect((await h.reply(AGAIN)).status).toBe(200);
    expect(h.standingLooks).toEqual([]);
  });

  it.each(['folder', 'dangling', 'unreadable'] as const)('sends normally when the card is %s', async broken => {
    const h = await start({ card, broken, answered: false });
    expect((await h.reply(AGAIN)).status).toBe(200);
    expect(h.standingLooks).toEqual([]);
  });

  it.each([card.split('<!-- card:end -->')[0], card.split('<!-- card:start -->')[1], '<!-- card:start --><!-- card:end -->'])(
    'ignores an incomplete or empty card', async partial => {
      const h = await start({ card: partial, answered: false });
      expect((await h.reply(AGAIN)).status).toBe(200);
      expect(h.standingLooks).toEqual([]);
    },
  );

  it('reads the completed card on the next question', async () => {
    const h = await start({ card: '<!-- card:start -->', answered: false });
    expect((await h.reply(AGAIN)).status).toBe(200);
    fs.writeFileSync(h.file, card);
    const second = await h.reply('Should I set the garden lights to use the timer?');
    expect(second.status).toBe(422);
    expect(second.body.issue).toContain('message 779');
  });

  it('never consults a card for an unverified conversation, a report or an unmarked file', async () => {
    for (const o of [{ card, bound: false }, { card: words }, { card, meaning: false }, { card }]) {
      const h = await start({ ...o, answered: false });
      await h.reply('bound' in o || 'meaning' in o || o.card === words ? AGAIN : 'The lights are off.');
      expect(h.standingLooks).toEqual([]);
    }
  });

  it('comes back to the agent unsent, with his answer from another conversation and its number', async () => {
    const h = await start(); const r = await h.reply(AGAIN);
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: 'tone-gate-advisory', notSent: true, rule: RULE });
    expect(r.body.issue).toMatch(/^The owner settled something close on \d{4}-\d\d-\d\d \(message 502 in conversation 43\): "Yes, off at midnight\."$/);
    expect(h.sent).toEqual([]);
    expect(h.reviews.every((p) => !p.includes(RULE))).toBe(true);
  });
  it('goes out when the agent says what has changed, without a second look', async () => {
    const h = await start(); await h.reply(AGAIN);
    const text = 'You said off at midnight. The lamps are new and need an hour more: should the garden lights switch off at one?';
    expect((await h.reply(text, { toneAdvisoryComplied: RULE })).status).toBe(200);
    expect(h.sent).toEqual([text]); expect(h.looks).toHaveLength(1);
  });
  it('is not held for the same answer again when another hint sends the message round once more', async () => {
    const h = await start(); await h.reply(AGAIN);
    const text = 'You said off at midnight. The lamps are new: should the garden lights switch off at midnight or at one?';
    await h.reply(text, { toneAdvisoryComplied: RULE });
    expect((await h.reply(`${text} The page is checked.`, { toneAdvisoryComplied: 'B22_SURFACE_REFERRAL' })).status).toBe(200);
    expect(h.sent).toHaveLength(2); expect(h.looks).toHaveLength(2);
  });
  it('goes out with a sentence about what is different now, without a second look, and not without that sentence', async () => {
    const h = await start(); await h.reply(AGAIN); const bare = await h.reply(AGAIN, { toneAdvisoryAck: RULE });
    expect(bare.status).toBe(422); expect(bare.body.error).toBe('tone-gate-advisory-reason-required'); expect(h.sent).toEqual([]); expect(h.looks).toHaveLength(2);
    const log: string[] = []; const spy = vi.spyOn(console, 'warn').mockImplementation((...line) => { log.push(line.join(' ')); }); ends.push(() => spy.mockRestore());
    const asked = `${AGAIN} This is about the front garden.`;
    expect((await h.reply(asked, { toneAdvisoryAck: RULE, toneAdvisoryAckReason: 'This is about the front garden.' })).status).toBe(200);
    expect(h.sent).toEqual([asked]); expect(h.looks).toHaveLength(2);
    // The sentence is kept, so that it can be counted later.
    expect(log.filter((l) => l.includes('[tone-gate]') && l.includes(RULE) && l.includes('This is about the front garden.'))).toHaveLength(1);
  });
  it.each([
    ['the model finds nothing', { verdict: '{"same": 0, "kind": "other", "words": ""}' }, 1],
    ['the model fails', { verdict: new Error('no model') }, 1],
    ['he never answered', { answered: false }, 0],
    ['the conversation has no proven owner', { bound: false }, 0],
    ['this agent has no index of meanings', { meaning: false }, 0],
  ])('goes out when %s', async (_name, o, looks) => {
    const h = await start(o); expect((await h.reply(AGAIN)).status).toBe(200);
    expect(h.sent).toEqual([AGAIN]); expect(h.looks).toHaveLength(looks);
  });
  it('goes out when the look takes longer than the wait', async () => {
    const h = await start({ verdict: 'never', card, standing: 'late' }); const began = Date.now();
    expect((await h.reply(AGAIN)).status).toBe(200); expect(h.sent).toEqual([AGAIN]);
    expect(h.looks).toHaveLength(1); expect(Date.now() - began).toBeGreaterThanOrEqual(4_900);
    expect(Date.now() - began).toBeLessThan(9_500);
  }, 20_000);
  it('asks no model about a report that asks nothing', async () => {
    const h = await start(); expect((await h.reply('The garden lights switch off at midnight every evening.')).status).toBe(200); expect(h.looks).toEqual([]);
  });
  it('leaves a message the review already holds to the review', async () => {
    const h = await start({ review: '{"pass": false, "rule": "B27_HISTORY_SCOPE", "issue": "Too wide.", "suggestion": "Name the source."}' });
    expect((await h.reply(AGAIN)).body.rule).toBe('B27_HISTORY_SCOPE'); expect(h.sent).toEqual([]);
  });
});

describe('an address the session was never given', () => {
  const ends: Array<() => void | Promise<void>> = [];
  afterEach(async () => { vi.unstubAllEnvs(); for (const end of ends.splice(0).reverse()) await end(); });
  const LINKED = 'The seed list is at https://seeds.example.org/spring-list and it is short.';
  const ID = '11111111-2222-4333-8444-555555555555';
  const own = { type: 'assistant', message: { content: [{ type: 'text', text: LINKED }] } };
  const given = { type: 'user', message: { content: [{ type: 'tool_result', content: 'found: https://seeds.example.org/spring-list' }] } };

  async function start(rows: unknown[] | null) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unseen-link-'));
    ends.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'unseen-link-fixture' }));
    vi.stubEnv('HOME', dir);
    const record = resolveFrameworkTranscriptPath({ framework: 'claude-code', sessionId: ID, projectDir: dir, homeDir: dir });
    if (rows) {
      fs.mkdirSync(path.dirname(record), { recursive: true });
      fs.writeFileSync(record, rows.map((r) => `${JSON.stringify(r)}\n`).join(''));
    }
    const sent: string[] = [];
    const app = express(); app.use(express.json());
    app.use(createRoutes({
      config: { authToken: 'test', stateDir: dir, port: 0, projectName: 'test', projectDir: dir, messaging: [] },
      messagingToneGate: new MessagingToneGate({ evaluate: async () => PASS } as unknown as IntelligenceProvider),
      telegram: { sendToTopic: async (topicId: number, text: string) => { sent.push(text); return { messageId: 900 + sent.length, topicId }; } },
      sessionManager: { clearInjectionTracker: () => {}, listRunningSessions: () => [{ id: 's1', tmuxSession: 'garden', telegramTopicId: 42, claudeSessionId: ID, startedAt: new Date().toISOString() }] },
    } as never));
    const server = app.listen(0); ends.push(() => new Promise<void>((done) => { server.close(() => done()); }));
    const reply = async (text: string, metadata?: Record<string, unknown>, topic = 42) => {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/telegram/reply/${topic}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ...(metadata ? { metadata } : {}) }) });
      return { status: res.status, body: await res.json() as Record<string, unknown> };
    };
    return { reply, sent };
  }

  it('comes back unsent, and goes out with a sentence that says where it comes from, once for all', async () => {
    const h = await start([own]); const r = await h.reply(LINKED);
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: 'tone-gate-advisory', notSent: true, rule: 'B31_UNSEEN_LINK' });
    expect(r.body.issue).toContain('https://seeds.example.org/spring-list');
    expect((await h.reply(LINKED, { toneAdvisoryAck: 'B31_UNSEEN_LINK' })).body.error).toBe('tone-gate-advisory-reason-required');
    expect(h.sent).toEqual([]);
    expect((await h.reply(LINKED, { toneAdvisoryAck: 'B31_UNSEEN_LINK', toneAdvisoryAckReason: 'It stands on the paper bag of the seeds.' })).status).toBe(200);
    expect((await h.reply(`${LINKED} Sow in March.`, { toneAdvisoryComplied: 'B22_SURFACE_REFERRAL' })).status).toBe(200);
    expect(h.sent).toHaveLength(2);
  });
  it('gives a page on the site of the engine back with the way to a document', async () => {
    const h = await start([own]); const r = await h.reply('The plan: https://claude.ai/public/artifacts/garden');
    expect(r.status).toBe(422); expect(String(r.body.suggestion)).toContain('POST /docs'); expect(h.sent).toEqual([]);
  });
  it.each<[string, unknown[] | null, string, number]>([
    ['a tool result named it', [own, given], LINKED, 42],
    ['the session has no record', null, LINKED, 42],
    ['no session serves the conversation', [own], LINKED, 43],
    ['the address is a familiar one', [own], 'It is on https://github.com/example/garden now.', 42],
  ])('goes out when %s', async (_name, rows, text, topic) => {
    const h = await start(rows);
    expect((await h.reply(text, undefined, topic)).status).toBe(200); expect(h.sent).toEqual([text]);
  });
});
