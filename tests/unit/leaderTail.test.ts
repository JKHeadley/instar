/** The rows of the live tail, and what a new leader takes over from them (src/core/leaderTail.ts). */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { formatTailRow, readTailRows, unansweredFromPerson, takeOverUnanswered, MAX_TAIL_AGE_MS, type TailEntry } from '../../src/core/leaderTail.js';
import { redactForLiveTail } from '../../src/core/liveTailRedaction.js';
import { MessageProcessingLedger } from '../../src/messaging/MessageProcessingLedger.js';
import { recoverStuckMessages } from '../../src/messaging/stuckMessageRecovery.js';
import { decideIngress, dedupeKeyFor } from '../../src/messaging/ingressDedup.js';

const now = Date.now();
const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
const person = (minutesAgo: number, text = 'please do it', more: Partial<TailEntry> = {}): TailEntry =>
  ({ messageId: 7, text, fromUser: true, timestamp: at(minutesAgo), senderName: 'Ann', telegramUserId: 5, ...more });
const agent = (minutesAgo: number, more: Partial<TailEntry> = {}): TailEntry =>
  ({ messageId: 8, text: 'done', fromUser: false, timestamp: at(minutesAgo), ...more });

describe('tail rows', () => {
  it('come back as sent, with line breaks, and a cut or redacted row spoils no other', () => {
    const rows = [person(5, 'two\nlines\n'), agent(4)];
    const sent = rows.map(formatTailRow).join('');
    expect(readTailRows(sent)).toEqual(rows);
    expect(readTailRows(sent.slice(10)).map(r => r.messageId)).toEqual([8]);
    expect(readTailRows(`[${at(9)}] a line of an older sender\n${sent}`)).toEqual(rows);
    const secret = redactForLiveTail([person(5, 'password: abcdefghijkl'), agent(4)].map(formatTailRow).join('')).text;
    expect(secret).not.toContain('abcdefghijkl');
    expect(readTailRows(secret).map(r => r.messageId)).toEqual([7, 8]);
  });
});

describe('a message left unanswered', () => {
  it('is the newest one of a person, whatever the order of the rows', () => {
    expect(unansweredFromPerson([person(3, 'new'), agent(5), person(6, 'answered')], now)?.text).toBe('new');
    expect(unansweredFromPerson([person(6), agent(5, { provenance: 'automation' })], now)?.newest.messageId).toBe(7); // a notice is no answer
  });

  it('carries everything the same person wrote since the last answer, oldest first, each once', () => {
    const a = person(6, 'do A', { messageId: 5 }), b = person(5, 'and B too', { messageId: 6 });
    const other = person(4, 'hello', { messageId: 9, telegramUserId: 77 });
    const left = unansweredFromPerson([b, a, person(9, 'old', { messageId: 1 }), agent(8), a, b], now)!;
    expect(left.newest.messageId).toBe(6);
    expect(left.text).toMatch(/^\[.+\] do A\n\[.+\] and B too$/);
    expect(unansweredFromPerson([a, b, other], now)?.text).toBe('hello'); // not another person's words under this name
    const cut = unansweredFromPerson([person(61, 'long ago', { messageId: 4 }), b], now)!.text;
    expect(cut).toBe('and B too\n(Earlier messages may be missing.)');
  });

  it('is never a command or a stop word, which the server carried out itself', () => {
    for (const text of ['/new', '/restart now', 'stop', 'STOP!']) {
      expect(unansweredFromPerson([person(6, text), agent(5, { provenance: 'automation' })], now), text).toBeNull();
    }
    expect(unansweredFromPerson([person(6, 'stop the car wash reminder'), person(5, '/new', { messageId: 9 })], now)?.text).toBe('stop the car wash reminder');
  });

  it('is nothing a person stopped afterwards, and what they write after the stop alone', () => {
    const stopped = [person(6, 'do A'), person(5, 'stop', { messageId: 8 }), agent(5, { messageId: 9, provenance: 'automation' })];
    expect(unansweredFromPerson(stopped, now)).toBeNull();
    expect(unansweredFromPerson([...stopped, person(3, 'do B', { messageId: 10 })], now)?.text).toBe('do B');
  });

  it('is none when it was answered, is over an hour old, or no person typed it into Telegram', () => {
    expect(unansweredFromPerson([person(6), agent(5)], now)).toBeNull();
    expect(unansweredFromPerson([person(MAX_TAIL_AGE_MS / 60_000 + 1)], now)).toBeNull();
    expect(unansweredFromPerson([agent(5)], now)).toBeNull();
    for (const more of [{ rowOrigin: 'a2a' }, { rowOrigin: 'relay' }, { provenance: 'automation' }, { authorship: 'agent-verified' }, { authorship: 'rejected' }, { via: 'mobile-device' }]) {
      expect(unansweredFromPerson([person(6, 'x', more)], now)).toBeNull();
    }
  });
});

describe('a new leader', () => {
  const moved = [{ ts: at(90), data: { owner: 'old' } }, { ts: at(2), data: { owner: 'new' } }];
  const setup = (rows: TailEntry[], placed = moved) => {
    const ledger = MessageProcessingLedger.openMemory();
    const given: Array<{ key: string; text: string; sender: unknown }> = [];
    const pass = (evidence: 'answered' | 'unanswered' = 'unanswered') => {
      takeOverUnanswered({ ledger, topics: ['42'], rowsOf: () => rows, placements: () => ({ entries: placed }), log: () => {} });
      return recoverStuckMessages({
        ledger, holdsLease: () => true, epoch: 2, maxProcessingMs: 5 * 60_000, remoteReplyEvidence: () => evidence,
        reinject: (_t, key, text, sender) => { given.push({ key, text, sender }); },
      });
    };
    return { ledger, given, pass };
  };

  it('goes on when one conversation cannot be read, and says so', () => {
    const { ledger } = setup([]);
    const said: string[] = [];
    takeOverUnanswered({
      ledger, topics: ['41', '42'], rowsOf: () => [person(6)], log: (topic, what) => said.push(`${topic} ${what}`),
      placements: topic => { if (topic === '41') throw new Error('disk gone'); return { entries: moved }; },
    });
    expect(said).toEqual([
      '41 could not look for a message the last leader left (disk gone)',
      '42 the last leader left message 7 unanswered; taken over',
    ]);
    expect(ledger.reclaimStuck(5 * 60_000).map(e => e.topic)).toEqual(['42']);
  });

  it('gives it in once, as its sender, and never a second time', () => {
    const { given, pass, ledger } = setup([person(6)]);
    pass(); pass();
    expect(given).toEqual([{ key: 'telegram:42:7', text: 'please do it', sender: { userId: 5, firstName: 'Ann' } }]);
    expect(ledger.get('telegram:42:7')?.attempts).toBe(3); // the budget of runs is used up
  });

  it('gives nothing in when it was answered, the conversation stayed, or the answer is seen elsewhere', () => {
    for (const [rows, placed, evidence] of [
      [[person(6), agent(5)], moved, 'unanswered'],
      [[person(6)], [moved[0]!], 'unanswered'],
      [[person(6)], moved, 'answered'],
    ] as const) {
      const { given, pass } = setup([...rows], [...placed]);
      pass(evidence);
      expect(given).toEqual([]);
    }
  });

  it('leaves a message alone that this machine already has in its own ledger', () => {
    const { ledger, given, pass } = setup([person(0.5)]);
    ledger.claimForwardedInbound('telegram:99', '42', 'please do it', 1);
    pass();
    expect(ledger.get('telegram:42:7')).toBeNull();
    expect(given).toEqual([]);
  });

  it('keeps one entry for a message that Telegram hands out again, before or after it was taken over', () => {
    const key = dedupeKeyFor('telegram', '42', 7);
    const fromTelegram = { platform: 'telegram', topic: '42', input: 'please do it [as Telegram has it]', epoch: 2, maxProcessingMs: 5 * 60_000 };
    const late = (ledger: MessageProcessingLedger) => ledger.reclaimStuck(5 * 60_000, now + 60 * 60_000);

    const after = setup([person(6)]);
    after.pass();
    decideIngress(after.ledger, key, fromTelegram);
    expect(late(after.ledger).map(e => [e.dedupeKey, e.attempts])).toEqual([[key, 3]]); // no run left for a third time

    const before = setup([person(6)]);
    decideIngress(before.ledger, key, fromTelegram);
    before.pass();
    expect(before.given).toEqual([]);
    expect(late(before.ledger).map(e => e.dedupeKey)).toEqual([key]);
  });

  it('server.ts sends these rows, tells the buffer who sent them, and looks before each pass', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'server.ts'), 'utf-8');
    expect(src).toContain("entries.map(formatTailRow).join('')");
    expect(src).toContain('seq: flush.seq, content, from })');
    expect(src.indexOf('takeOverUnanswered({')).toBeGreaterThan(0);
    expect(src.indexOf('takeOverUnanswered({')).toBeLessThan(src.indexOf('const entries = ledgerForRecovery.reclaimStuck('));
    expect(src).toContain('...tailAsHistory(tailOf(topic))');
  });
});
