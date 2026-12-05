/**
 * D30 — who wrote a prompt's text: the owner, the agent itself, or both. Outside text
 * (members, forwarded, unverified senders) leaves the authorship unknown, so the internal
 * Gemini door stays closed. Covers the shared helper and the two marked callers
 * (the outbound tone gate and TopicSummarizer).
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { authorshipOfRows } from '../../src/core/textAuthorship.js';
import { toneReviewAuthorship } from '../../src/core/MessagingToneGate.js';

const OWNER = 4242;
const owner = (text = 'hi') => ({ fromUser: true, forwarded: false, telegramUserId: OWNER, text });
const agent = (text = 'ok') => ({ fromUser: false, text });

describe('authorshipOfRows', () => {
  it('owner rows, agent rows, or both', () => {
    expect(authorshipOfRows([owner()], OWNER)).toBe('owner');
    expect(authorshipOfRows([agent()], OWNER)).toBe('agent');
    expect(authorshipOfRows([owner(), agent()], OWNER)).toBe('owner-and-agent');
    expect(authorshipOfRows([], OWNER)).toBe('agent');
  });

  it('any outside row makes it unknown: a member, a forwarded message, a team phone, an unverified sender, no owner known', () => {
    expect(authorshipOfRows([owner(), { fromUser: true, telegramUserId: 999 }], OWNER)).toBeUndefined();
    expect(authorshipOfRows([{ ...owner(), forwarded: true }], OWNER)).toBeUndefined();
    expect(authorshipOfRows([{ ...owner(), teamPhone: true }], OWNER)).toBeUndefined();
    expect(authorshipOfRows([{ fromUser: true }], OWNER)).toBeUndefined();
    expect(authorshipOfRows([owner()], undefined)).toBeUndefined();
    expect(authorshipOfRows([{ fromUser: true, senderRole: 'team' }], OWNER)).toBeUndefined();
  });

  it('D75: quoted or fetched content in any row makes it outside text', () => {
    expect(authorshipOfRows([owner(), agent('> pasted from a web page\nok')], OWNER)).toBeUndefined();
    expect(authorshipOfRows([{ ...owner(), quotedOrFetched: true }], OWNER)).toBeUndefined();
    expect(authorshipOfRows([owner('no quote here: a > b')], OWNER)).toBe('owner');
  });

  it('the owner\'s app message counts as the owner\'s', () => {
    expect(authorshipOfRows([{ fromUser: true, senderRole: 'owner' }], OWNER)).toBe('owner');
  });
});

describe('outbound tone gate (the agent\'s own draft)', () => {
  it('no user rows in context: the prompt is the agent\'s own text', () => {
    expect(toneReviewAuthorship({})).toBe('agent');
    expect(toneReviewAuthorship({ recentMessages: [{ role: 'agent', text: 'x' }] })).toBe('agent');
  });

  it('D75: a draft or context with a quote block is not owner-side', () => {
    expect(toneReviewAuthorship({}, '> they said this\nmy reply')).toBeUndefined();
    expect(toneReviewAuthorship({ recentMessages: [{ role: 'agent', text: '> quoted' }] }, 'hi')).toBeUndefined();
    expect(toneReviewAuthorship({ turnOutsideContent: 'none' }, 'plain reply')).toBe('agent');
  });

  it('user rows count only when the caller vouched they are the owner\'s', () => {
    const recentMessages = [{ role: 'user' as const, text: 'q' }, { role: 'agent' as const, text: 'a' }];
    expect(toneReviewAuthorship({ recentMessages, recentAuthorship: 'owner-and-agent' })).toBe('owner-and-agent');
    expect(toneReviewAuthorship({ recentMessages, recentAuthorship: 'owner' })).toBe('owner-and-agent');
    expect(toneReviewAuthorship({ recentMessages })).toBeUndefined();
  });

  it('the review sets attribution.authorship, and the outbound route computes recentAuthorship from stored rows', () => {
    const gate = fs.readFileSync(path.join(process.cwd(), 'src/core/MessagingToneGate.ts'), 'utf8');
    expect(gate).toMatch(/component: 'MessagingToneGate',[\s\S]{0,400}\.\.\.\(authorship \? \{ authorship \} : \{\}\)/);
    const routes = fs.readFileSync(path.join(process.cwd(), 'src/server/routes.ts'), 'utf8');
    expect(routes).toContain('recentAuthorship = authorshipOfRows(rows, ctx.telegram?.getLearningOwner?.())');
    expect(routes).toContain('...(recentAuthorship ? { recentAuthorship } : {})');
  });
});

describe('TopicSummarizer (the agent\'s own summaries)', () => {
  async function run(rows: Array<Record<string, unknown>>, ownerUserId?: () => number | undefined) {
    const { TopicSummarizer } = await import('../../src/memory/TopicSummarizer.js');
    const evaluate = vi.fn(async () => 'summary');
    const memory = {
      needsSummaryUpdate: () => true,
      getTopicSummary: () => null,
      getMessagesSinceSummary: () => rows.map((r, i) => ({ messageId: i, topicId: 1, timestamp: '2026-12-02T00:00:00Z', sessionName: null, text: 't', ...r })),
      getTopicMeta: () => null,
      saveTopicSummary: () => undefined,
    };
    const table = { admits: () => true, write: () => undefined, save: () => undefined } as never;
    const s = new TopicSummarizer({ evaluate } as never, memory as never, undefined, table, ownerUserId);
    await s.summarize(1, true).catch(() => undefined);
    return (evaluate.mock.calls[0] as unknown as [string, { attribution: Record<string, unknown> }] | undefined)?.[1]?.attribution;
  }

  it('owner + agent rows → owner-and-agent', async () => {
    expect(await run([owner(), agent()], () => OWNER)).toMatchObject({ component: 'TopicSummarizer', authorship: 'owner-and-agent' });
  });

  it('a member row, or no owner wiring, leaves authorship unset', async () => {
    expect((await run([owner(), { fromUser: true, telegramUserId: 999 }], () => OWNER))?.authorship).toBeUndefined();
    expect((await run([owner(), agent()]))?.authorship).toBeUndefined();
  });
});

describe('P15 — an agent reply from a turn with outside content goes to the floor', () => {
  it('only a code-attested clean turn keeps the draft owner-side', async () => {
    const { turnOutsideContentFromToolNames } = await import('../../src/core/textAuthorship.js');
    expect(turnOutsideContentFromToolNames([])).toBe('none');
    expect(turnOutsideContentFromToolNames(['Edit', 'Write'])).toBe('none');
    expect(turnOutsideContentFromToolNames(['WebFetch'])).toBe('present');
    expect(turnOutsideContentFromToolNames(['Read'])).toBe('present');
    expect(turnOutsideContentFromToolNames(['mcp__playwright__browser_snapshot'])).toBe('present');
    expect(turnOutsideContentFromToolNames(['Bash'])).toBe('present');
    expect(turnOutsideContentFromToolNames(undefined)).toBe('unknown');
  });

  it('the tone review authorship follows it', () => {
    expect(toneReviewAuthorship({ turnOutsideContent: 'none' }, 'reply')).toBe('agent');
    expect(toneReviewAuthorship({ turnOutsideContent: 'present' }, 'reply')).toBeUndefined();
    expect(toneReviewAuthorship({ turnOutsideContent: 'unknown' }, 'reply')).toBeUndefined();
    expect(toneReviewAuthorship({}, 'reply')).toBeUndefined(); // unattested = not owner-side
    const recentMessages = [{ role: 'user' as const, text: 'hi' }];
    expect(toneReviewAuthorship({ recentMessages, recentAuthorship: 'owner', turnOutsideContent: 'present' }, 'reply')).toBeUndefined();
    expect(toneReviewAuthorship({ recentMessages, recentAuthorship: 'owner', turnOutsideContent: 'none' }, 'reply')).toBe('owner-and-agent');
  });
});
