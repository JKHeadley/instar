/**
 * The Chief of Staff note's layout (docs/specs/chief-of-staff-topic.md §3; operator report 2026-11-12:
 * "too chaotic and too hard to read with very little information"). Pure pieces only: word-boundary
 * cuts, short project titles, the question about one finished project, and links that open
 * on a phone (or no link at all). Also the machine name a message footer shows.
 */
import { describe, it, expect } from 'vitest';
import { composeNote, composeProjectQuestion, cutAtWord, shortProjectTitle, type ConfirmBlock } from '../../src/core/ChiefOfStaffLoop.js';
import { publicMachineName } from '../../src/messaging/telegram-origin/OriginPresentation.js';

describe('cutAtWord', () => {
  it('leaves short text alone and collapses whitespace', () => {
    expect(cutAtWord('  Ship   the thing ', 40)).toBe('Ship the thing');
  });
  it('cuts at a word boundary, never mid-word, and marks the cut', () => {
    const out = cutAtWord('Get Monroe AI ready for public launch with DNS', 30);
    expect(out).toBe('Get Monroe AI ready for…');
    expect(cutAtWord('Get Monroe AI ready for public launch', 31)).toBe('Get Monroe AI ready for public…');
    expect(out.length).toBeLessThanOrEqual(30);
  });
  it('drops trailing punctuation before the ellipsis', () => {
    expect(cutAtWord('Alpha beta, gamma delta epsilon', 13)).toBe('Alpha beta…');
  });
  it('a single word longer than the limit is the only mid-word cut', () => {
    expect(cutAtWord('Supercalifragilisticexpialidocious', 10)).toBe('Supercali…');
  });
});

describe('shortProjectTitle', () => {
  it('takes the lead of a "Name: details" goal', () => {
    expect(shortProjectTitle("Emily Ghosh's affiliate intelligence project: confirm the weekly report")).toBe("Emily Ghosh's affiliate intelligence project");
    expect(shortProjectTitle('Get Monroe AI ready for public launch: DNS, chat rate limits')).toBe('Get Monroe AI ready for public launch');
  });
  it('takes the lead of a dash or a first sentence', () => {
    expect(shortProjectTitle('Billing cleanup — every invoice matched')).toBe('Billing cleanup');
    expect(shortProjectTitle('Ship the iOS app. Then tell the beta group.')).toBe('Ship the iOS app');
  });
  it('a URL scheme is not a "Name:" split', () => {
    expect(shortProjectTitle('https://example.com goes live')).toBe('https://example.com goes live');
  });
  it('a long goal with no lead is cut at a word boundary', () => {
    const t = shortProjectTitle('Keep every one of the customer onboarding flows working smoothly across all of the regions we serve', 60);
    expect(t.endsWith('…')).toBe(true); expect(t.length).toBeLessThanOrEqual(60);
    expect(t).toBe('Keep every one of the customer onboarding flows working…');
  });
  it('a lead longer than the limit falls back to cutting the whole goal', () => {
    const lead = 'A'.repeat(5) + ' ' + 'word '.repeat(20);
    expect(shortProjectTitle(`${lead}: details`, 40).length).toBeLessThanOrEqual(40);
  });
  it('an empty goal still has a name', () => {
    expect(shortProjectTitle('   ')).toBe('Untitled project');
  });
});

describe('composeProjectQuestion — one project, one message', () => {
  const block = (over: Partial<ConfirmBlock> = {}): ConfirmBlock => ({ title: 'Monroe launch', checksPassed: 5, judgment: ['The owner likes the launch page'], url: 'https://t.me/c/1234/42', ...over });
  it('asks, names the open point in full, and says what each answer does', () => {
    expect(composeProjectQuestion(block(), true)).toBe([
      'Is Monroe launch finished?', '', 'The last open point:', '“The owner likes the launch page”', 'All 5 automatic checks pass.', '',
      'Done closes the project. You can reopen it at any time. With Not yet it stays open and I ask again in 14 days.', '',
      'Conversation: https://t.me/c/1234/42'].join('\n'));
  });
  it('names "Not yet" only where it can be answered; a link to the console is called "Details"', () => {
    const t = composeProjectQuestion(block({ checksPassed: 1, url: 'https://cos.example/p/1' }), false);
    expect(t).not.toContain('Not yet'); expect(t).toContain('Its one automatic check passes.'); expect(t).toContain('Details: https://cos.example/p/1');
  });
  it('every open point is shown whole, with what agents measured', () => {
    const long = 'word '.repeat(60).trim();
    const t = composeProjectQuestion(block({ judgment: ['a', long, 'c'], measured: [{ text: 'It is fast', evidence: long }], url: null }), false);
    for (const x of ['“a”', `“${long}”`, '“c”', `“It is fast”: ${long}`]) expect(t).toContain(x);
    expect(t).not.toMatch(/https?:/); expect(t).not.toContain('shortened');
  });
  it('only a message too long for Telegram is shortened, and then it says so and links the rest', () => {
    const t = composeProjectQuestion(block({ measured: [{ text: 'It is fast', evidence: 'word '.repeat(2000) }] }), true, 'https://cos.example/chief');
    expect(t.length).toBeLessThanOrEqual(3900); expect(t.length).toBeGreaterThan(3700);
    expect(t).toContain('“The owner likes the launch page”');
    expect(t).toContain('This is shortened, because it is too long for one message. The rest is here: https://cos.example/chief');
    expect(t).toContain('With Not yet it stays open'); expect(t).toContain('Conversation: https://t.me/c/1234/42');
  });
});

describe('composeNote', () => {
  it('keeps what needs the owner and the results; what the checks could not see is not sent', () => {
    const items = [{ kind: 'needs-you' as const, text: 'Y is parked. Unpark?' }, { kind: 'result' as const, text: 'Finished and verified: Z.' }, { kind: 'cant-see' as const, text: 'X: 3 checks in a row could not see enough evidence.' }];
    expect(composeNote(items, 5, null, null)).toBe('Needs you\n• Y is parked. Unpark?\n\nResults\n• Finished and verified: Z.');
    expect(composeNote(items.slice(2), 5, null, null)).toBeNull();
  });
});

describe('publicMachineName (message footer)', () => {
  it('nickname first', () => {
    expect(publicMachineName({ machineId: 'm_b7f06b11aa', nickname: 'Studio', registryName: 'host', identityName: 'host' })).toBe('Studio');
  });
  it('no nickname ⇒ the machine name from pairing, then from its identity', () => {
    expect(publicMachineName({ machineId: 'm_b7f06b11aa', registryName: 'inspec-mac-mini', identityName: 'x' })).toBe('inspec-mac-mini');
    expect(publicMachineName({ machineId: 'm_b7f06b11aa', identityName: 'inspec-mac-mini' })).toBe('inspec-mac-mini');
  });
  it('id-shaped or unprintable names are skipped; the raw id is the last resort', () => {
    expect(publicMachineName({ machineId: 'm_b7f06b11aa', nickname: 'Machine m_b7f06b', identityName: 'line\nbreak' })).toBe('Machine m_b7f06b');
    expect(publicMachineName({ machineId: 'm_b7f06b11aa' })).toBe('Machine m_b7f06b');
  });
});
