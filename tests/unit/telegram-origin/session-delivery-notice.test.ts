import { describe, expect, it } from 'vitest';
import {
  definiteSessionLine, failureCausePhrase, followedMessage, followedWords, sentLateLine, lateDeliverySessionBatch, lateDeliverySessionLine, lateLineForParseMode,
  lateRecoveredReplyNotice, ownerUnstatedSessionLine, replyAge, sessionDeliveryNotice, uncertainSessionLine,
} from '../../../src/messaging/telegram-origin/SessionDeliveryNotice.js';

const MIN = 60_000;

describe('session delivery notices', () => {
  it('distinguishes delayed, lost, and uncertain replies in plain words', () => {
    expect(sessionDeliveryNotice('held').topicText).toContain('delayed');
    expect(sessionDeliveryNotice('known-failed').topicText).toBe('An earlier reply did not reach you after a delivery interruption.');
    expect(sessionDeliveryNotice('expired', true).topicText).toBe('An earlier reply may not have reached you. I cannot confirm either way, so I have not sent it twice. If it is missing, tell me and I will send it again.');
  });
  it('no uncertain text ever says the reply "did not reach you" (FD-13)', () => {
    for (const text of [sessionDeliveryNotice('outcome-unknown').topicText, sessionDeliveryNotice('expired', true).topicText,
      sessionDeliveryNotice('outcome-unknown').summary, uncertainSessionLine({ operationId: 'op-12345678', ageMs: 20 * MIN })]) {
      expect(text).not.toContain('did not reach you');
      expect(text).not.toMatch(/send it again if it is still needed/i);
    }
  });
});

describe('the late first line (native-conversation-base §3a item 2)', () => {
  it('is null at or under 300 s and present above it', () => {
    expect(lateRecoveredReplyNotice(0, 299_999)).toBeNull();
    expect(lateRecoveredReplyNotice(0, 300_000)).toBeNull();
    expect(lateRecoveredReplyNotice(0, 300_001)).toBe('Late reply, written more than 5 minutes ago and held up in delivery. It answers an earlier message:');
  });
  it('counts hours above 90 minutes and floors so "more than" stays true', () => {
    expect(lateRecoveredReplyNotice(0, 90 * MIN)).toContain('more than 90 minutes ago');
    expect(lateRecoveredReplyNotice(0, 91 * MIN)).toContain('more than 1 hour ago');
    expect(lateRecoveredReplyNotice(0, 179 * MIN)).toContain('more than 2 hours ago');
  });
  it('marked at 6 minutes and accepted at 3 hours, the sealed line is still true', () => {
    const sealed = lateRecoveredReplyNotice(0, 6 * MIN)!;
    expect(sealed).toContain('more than 6 minutes ago');
    // Accepted three hours after drafting: "more than 6 minutes" remains a true statement.
    expect(3 * 60 * MIN).toBeGreaterThan(6 * MIN);
  });
  it('escapes MarkdownV2 reserved characters and leaves other modes as written', () => {
    const line = lateRecoveredReplyNotice(0, 6 * MIN)!;
    expect(lateLineForParseMode(line, 'MarkdownV2')).toContain('delivery\\. It answers an earlier message:');
    expect(lateLineForParseMode(line, 'HTML')).toBe(line);
    expect(lateLineForParseMode(line, undefined)).toBe(line);
  });
});

describe('session lines (native-conversation-base §3a items 5, 7, 8)', () => {
  it('the late line says whether the first line was added', () => {
    expect(lateDeliverySessionLine({ operationId: 'op-1', deliveredAfterMs: 12 * MIN, marked: true }))
      .toBe('Your reply `op-1` was delivered 12 minutes after you wrote it. It carries a first line telling the user it is late. Follow up here if it is no longer right.');
    expect(lateDeliverySessionLine({ operationId: 'op-1', deliveredAfterMs: 12 * MIN, marked: false }))
      .toBe('Your reply `op-1` was delivered 12 minutes after you wrote it. No late notice could be added, so the user has no sign that it is late. Follow up here if it is no longer right.');
  });
  it('one line per pass lists every id, marked first', () => {
    const batch = lateDeliverySessionBatch([
      { operationId: 'unmarked-1', deliveredAfterMs: 7 * MIN, marked: false },
      { operationId: 'marked-1', deliveredAfterMs: 9 * MIN, marked: true },
    ])!;
    expect(batch.indexOf('marked-1')).toBeLessThan(batch.indexOf('unmarked-1'));
    expect(batch).toContain('No late notice could be added');
    expect(lateDeliverySessionBatch([])).toBeNull();
  });
  it('the definite line names one of three fixed causes and points at the text route', () => {
    expect(failureCausePhrase('refused')).toBe('Telegram refused it');
    expect(failureCausePhrase('never-left')).toBe('it could not be sent before its attempts ran out');
    expect(failureCausePhrase('deadline')).toBe('it passed its delivery deadline');
    expect(definiteSessionLine({ operationId: 'op-abcdefgh', ageMs: 2 * 60 * MIN, cause: 'deadline' }))
      .toBe('Your reply `op-abcdefgh`, written 2 hours ago, was not delivered (it passed its delivery deadline) and will not be retried. Its text is at `GET /telegram/origins/operations/op-abcdefgh/text`. Send it again if it is still needed.');
  });
  it('the uncertain line never invites a resend', () => {
    expect(uncertainSessionLine({ operationId: 'op-abcdefgh', ageMs: 4 * 60 * MIN }))
      .toBe('Delivery of your reply `op-abcdefgh`, written 4 hours ago, could not be confirmed. It may have arrived. Do not send it again unless the user says it is missing.');
  });
  it('the reasonless-ending line asks the session to check before repeating', () => {
    expect(ownerUnstatedSessionLine('op-abcdefgh')).toBe('Reply `op-abcdefgh` was ended by the machine that sends to Telegram, which runs an older version and gave no reason. The user may already have this text. Check the conversation before repeating it.');
  });
  it('ages read in minutes up to 90 and hours above', () => {
    expect(replyAge(1 * MIN)).toBe('1 minute');
    expect(replyAge(90 * MIN)).toBe('90 minutes');
    expect(replyAge(2 * 60 * MIN + 59 * MIN)).toBe('2 hours');
  });
});

describe('a late reply names the message it was written after', () => {
  const at = Date.parse('2026-12-20T22:05:00.000Z');
  type Row = Parameters<typeof followedMessage>[0][number];
  const person = (minutes: number, text: string, extra: Partial<Row> = {}): Row => ({ text, fromUser: true, provenance: 'user', authorship: 'human', forwarded: false,
    timestamp: new Date(at + minutes * MIN).toISOString(), ...extra });
  const agent = (minutes: number, text = 'Done.', provenance = 'agent'): Row => ({ text, fromUser: false, provenance, authorship: 'agent-outbound', timestamp: new Date(at + minutes * MIN).toISOString() });
  const find = (rows: Row[], complete = false) => {
    expect(typeof followedMessage).toBe('function');
    return followedMessage(rows, at + 10 * MIN, { complete });
  };
  const line = (minutes: number, timeZone?: string) => lateRecoveredReplyNotice(at, at + minutes * MIN, { words: 'Please check the new page', at, timeZone });

  it('says the words, the time in the set zone, and the day when it is not today', () => {
    expect(line(130, 'America/Los_Angeles')).toBe('Late reply, written more than 2 hours ago and held up in delivery. It follows the message \u201cPlease check the new page\u201d from 2:05 PM:');
    expect(line(26 * 60, 'America/Los_Angeles')).toContain('\u201d from Dec 20, 2:05 PM:');
    for (const zone of [undefined, 'Nowhere/Invented']) expect(line(130, zone)).toMatch(/\u201cPlease check the new page\u201d:$/);
  });
  it('names one message after the last answer, also behind an acknowledgment and past a notice of the server', () => {
    const rows = [person(-60, 'An older question'), agent(-50), agent(-40, 'Still working.', 'automation'), person(0, 'Please check the new page'), agent(1, 'Got it.')];
    expect(find(rows)).toEqual({ words: 'Please check the new page', at });
    expect(find([person(0, 'Please check the new page'), agent(1, 'Got it.')], true)?.words).toBe('Please check the new page');
    expect(find([person(0, 'Please check the new page'), agent(1, 'Got it.')], false)).toBeNull();
  });
  it('names nothing when the agent wrote nothing between the message and the reply', () => {
    expect(find([person(-5, 'First question'), agent(-4, 'Got it.'), person(0, 'Second question')], true)).toBeNull();
    expect(find([person(0, 'Please check the new page')], true)).toBeNull();
    expect(find([person(0, 'Please check the new page'), agent(1, 'Still working.', 'automation'), agent(11, 'Got it.')], true)).toBeNull();
  });
  it('names nothing when two messages wait, also with only a notice between them', () => {
    expect(find([agent(-50), person(-5, 'First question'), person(0, 'Second question'), agent(1, 'Got it.')])).toBeNull();
    expect(find([agent(-50), person(-5, 'First question'), agent(-3, 'Still working.', 'automation'), person(0, 'Second question'), agent(1, 'Got it.')])).toBeNull();
  });
  it('never names a message of the same second, and never one that came later', () => {
    expect(find([agent(-50), person(0, 'Please check the new page'), agent(5), person(10, 'Something new')])).toBeNull();
    expect(find([agent(-50), person(0, 'Please check the new page'), agent(5), person(11, 'Something new')])?.words).toBe('Please check the new page');
  });
  it.each([
    ['forwarded', { forwarded: true }], ['written by an agent', { authorship: 'agent-verified' }], ['not classified', { authorship: 'UNRESOLVED' }],
    ['mirrored from another agent', { rowOrigin: 'relay' }], ['a notice', { provenance: 'automation' }],
  ] as Array<[string, Partial<Row>]>)('names nothing when the last row is %s', (_name, extra) => {
    expect(find([person(-60, 'An older question'), agent(-50), person(0, 'Please check the new page', extra), agent(1, 'Got it.')])).toBeNull();
  });
  it('names nothing for a picture, a file, a command, signs alone or a secret anywhere in the message', () => {
    expect(typeof followedWords).toBe('function');
    for (const text of ['', '[photo]', '[photo] the new page', '[file: plan.pdf]', '[voice] hello', '/new page', '\u{1F44D}', '***', 'https://b.dawn-tunnel.dev/x']) expect(followedWords(text)).toBeNull();
    expect(followedWords(`Please check the new page. It is long enough to be cut before the key: ${'ghp_' + 'Invented0'.repeat(4)}`)).toBeNull();
  });
  it('shows one line without formatting signs, cut at a word and at a link', () => {
    expect(typeof followedWords).toBe('function');
    expect(followedWords('Please **check**\n\nthe `new` \u201cpage\u201d')).toBe("Please check the new 'page'");
    expect(followedWords('Please check https://b.dawn-tunnel.dev/x today')).toBe('Please check \u2026');
    const long = followedWords('Please check the new page and then the other page as well, before we go on')!;
    expect(long).toBe('Please check the new page and then the other page as well, \u2026');
    expect([...followedWords('x'.repeat(90))!]).toHaveLength(62);
  });
  it('reads the sent line back from the sealed text, escaped or not, and nothing else', () => {
    expect(typeof sentLateLine).toBe('function');
    const sent = line(130, 'America/Los_Angeles')!, read = (text: string, parse_mode?: string) => sentLateLine({ body: JSON.stringify({ text, parse_mode }) }, at, at + 130 * MIN);
    expect(read(`${sent}\n\nThe answer.`)).toBe(sent);
    expect(read(`${lateLineForParseMode(sent, 'MarkdownV2')}\n\nThe answer\\.`, 'MarkdownV2')).toBe(sent);
    expect(read(`${line(400)}\n\nThe answer.`)).toBeNull();
    expect(read('The answer.')).toBeNull();
  });
});
