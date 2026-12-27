/** Spec stale-process-login-expired D7: which line is asked about, and what counts as a yes. All texts are invented. */
import { describe, expect, it } from 'vitest';
import { LOGIN_LINE_DAILY_CAP, LoginLineJudge, lastShortMessage } from '../../src/core/LoginLineJudge.js';

describe('lastShortMessage', () => {
  it.each([
    ['a short last message', 'hello?\n\n⏺ Your access has lapsed, authenticate again\n\n✻ Worked for 0s\n❯ \n', 'Your access has lapsed, authenticate again'],
    ['one wrapped over two lines', '⏺ Your access has lapsed,\n  authenticate again\n\n❯ \n', 'Your access has lapsed, authenticate again'],
    ['one above an empty input box', '⏺ Your access has lapsed\n\n╭───╮\n│ >  │\n╰───╯\n', 'Your access has lapsed'],
    ['only the last one', '⏺ First note\n\n⏺ Second note\n❯ \n', 'Second note'],
  ])('takes %s', (_name, pane, line) => { expect(lastShortMessage(pane)).toBe(line); });

  it.each([
    ['an empty waiting screen', '❯ \n  ? for shortcuts\n'],
    ['an empty pane', ''],
    ['a longer answer', '⏺ One\n  two\n  three\n  four\n\n❯ \n'],
    ['an answer of several paragraphs', '⏺ Done.\n\n  The second paragraph explains.\n\n❯ \n'],
    ['one long line', `⏺ ${'word '.repeat(80)}\n❯ \n`],
    ['a tool call and its result', '⏺ Bash(check login)\n  ⎿  access has lapsed\n❯ \n'],
    ['a message with a later request under it', '⏺ Your access has lapsed\n\n❯ please go on\n'],
    ['a message above a menu', '⏺ Your access has lapsed\n\n❯ 1. Yes\n  2. No\n'],
    ['a message scrolled up', `⏺ Old note\n${'plain\n'.repeat(14)}❯ \n`],
  ])('asks nothing for %s', (_name, pane) => { expect(lastShortMessage(pane)).toBeNull(); });
});

describe('LoginLineJudge', () => {
  const answering = (choice: string, p: number, seen: string[] = []) => (async (_url: unknown, init: { body: string }) => {
    seen.push(init.body);
    return { ok: true, status: 200, json: async () => ({ answers: { login: { choice, probabilities: { [choice]: p } } } }) };
  }) as unknown as typeof fetch;

  it.each([
    ['signed_out', 0.95, true], ['signed_out', 0.7, true], ['signed_out', 0.69, false], ['other', 0.99, false], ['cannot_tell', 0.99, false], ['made_up', 0.99, false],
  ])('%s at %s reads as %s', async (choice, p, expected) => {
    expect(await new LoginLineJudge({ readJevKey: () => 'k', fetchImpl: answering(choice, p) }).saysSignedOut('Your access has lapsed')).toBe(expected);
  });

  it('sends the one line, masked', async () => {
    const seen: string[] = [];
    await new LoginLineJudge({ readJevKey: () => 'k', fetchImpl: answering('other', 0.9, seen) }).saysSignedOut('Access of someone@example.test has lapsed');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain('[EMAIL] has lapsed');
    expect(seen[0]).not.toContain('someone@example.test');
  });

  it('asks nobody without a key, or when the key cannot be read', async () => {
    const seen: string[] = [];
    const fetchImpl = answering('signed_out', 1, seen);
    expect(await new LoginLineJudge({ readJevKey: () => null, fetchImpl }).saysSignedOut('x lapsed')).toBe(false);
    expect(await new LoginLineJudge({ readJevKey: () => { throw new Error('locked'); }, fetchImpl }).saysSignedOut('x lapsed')).toBe(false);
    expect(seen).toEqual([]);
  });

  it('reads a refused or failed question as no', async () => {
    const refused = (async () => ({ ok: false, status: 500 })) as unknown as typeof fetch;
    const down = (async () => { throw new Error('down'); }) as unknown as typeof fetch;
    for (const fetchImpl of [refused, down]) expect(await new LoginLineJudge({ readJevKey: () => 'k', fetchImpl }).saysSignedOut('x lapsed')).toBe(false);
  });

  it('stops at the daily limit and goes on the next day', async () => {
    let now = 1_000;
    const seen: string[] = [];
    const judge = new LoginLineJudge({ readJevKey: () => 'k', fetchImpl: answering('signed_out', 1, seen), now: () => now });
    for (let i = 0; i < LOGIN_LINE_DAILY_CAP; i++) await judge.saysSignedOut('x lapsed');
    expect(await judge.saysSignedOut('x lapsed')).toBe(false);
    expect(seen).toHaveLength(LOGIN_LINE_DAILY_CAP);
    now += 24 * 60 * 60_000;
    expect(await judge.saysSignedOut('x lapsed')).toBe(true);
  });
});
