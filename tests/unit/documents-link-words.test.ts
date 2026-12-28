/**
 * The "Link this computer to your phone" page (Justin 2026-11-18: out of date; make it more explicit and easier to
 * follow). Its words live in doc-page-model.js: what linking lets the computer do, then numbered steps naming the
 * iPhone app's own buttons (the computer icon, Face ID), and the fallback
 * for an app without the button. The 30 days must match the server's own cap.
 */
// @ts-nocheck — the page modules are browser-native ESM (.js), no types.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import { LINK_WORDS, linkStepText, linkKeysText as pageKeysText, linkCompareText, linkKeepsKeys, linkResumes, linkPollDecision } from '../../dashboard/docs/doc-page-model.js';
import { comparisonKeyOf, consentStatement, linkKeysText } from '../../src/core/computerConsentText.js';
import { LINK_MAX_DAYS } from '../../src/server/documentLinkRoutes.js';

const PAGE = fs.readFileSync(path.resolve(__dirname, '../../dashboard/docs/doc-page.js'), 'utf8');

describe('the link page words', () => {
  it('says up front what linking lets this computer do, and its limits', () => {
    expect(LINK_WORDS.title).toBe('Link this computer to your phone');
    expect(LINK_WORDS.lead).toMatch(/^Linking lets this computer open your documents, read them and comment, for 30 days/);
    expect(LINK_WORDS.limits).toContain('only sees documents you can see');
    expect(LINK_WORDS.limits).toContain('People → Linked computers');
  });
  it('four numbered steps with the app\'s exact button words, in order', () => {
    expect(LINK_WORDS.steps.map(linkStepText)).toEqual([
      'Open Instar on your iPhone. If you see a list of agents, choose the one for this document.',
      'Tap “Conversations”, then the computer icon at the top right.',
      'Scan the code on this screen.',
      'If the codes match, approve with Face ID. If you see “The keys match.”, turn it on and tap “Link documents only”.',
    ]);
    expect(LINK_WORDS.steps.filter((s) => s.button).map((s) => s.button)).toEqual(['Conversations']);
  });
  it('uses the iPhone approval labels on the linking page and camera fallback', () => {
    const camera = fs.readFileSync(path.resolve(__dirname, '../../site/src/lib/computer-link-fallback.html'), 'utf8');
    const step = linkStepText(LINK_WORDS.steps[3]);
    expect(step).toContain('If the codes match, approve with Face ID.');
    for (const label of ['Codes match — approve with Face ID', 'Approve with Face ID', 'Link documents only']) {
      const guide = label === 'Link documents only' ? step : LINK_WORDS.bothLead;
      expect(guide).toContain('“' + label + '”');
      expect(camera).toContain('<strong>' + label + '</strong>');
    }
  });
  it('names the list of agents by what it is: the app shows no title over it', () => {
    const camera = fs.readFileSync(path.resolve(__dirname, '../../site/src/lib/computer-link-fallback.html'), 'utf8');
    for (const page of [LINK_WORDS.steps.map(linkStepText).join(' '), PAGE, camera]) expect(page).not.toContain('Fleet');
    expect(camera).toContain('If you see a list of agents, choose the one for this document.');
  });
  it('keeps a second way in for a phone without the computer icon', () => {
    expect(LINK_WORDS.fallback).toContain('open any document in the app and tap “Open on a computer”');
  });
  it('the 30 days is the server\'s own cap', () => {
    expect(LINK_MAX_DAYS).toBe(30);
    expect(LINK_WORDS.lead).toContain(`${LINK_MAX_DAYS} days`);
  });
  it('linkStepText is safe on odd input', () => {
    expect(linkStepText(null)).toBe('');
    expect(linkStepText({})).toBe('');
  });
  it('the page draws these words, not the old one-sentence instruction', () => {
    expect(PAGE).toContain('M.LINK_WORDS');
    expect(PAGE).toContain("el('ol', { cls: 'link-steps' }");
    expect(PAGE).not.toContain('go to People → Link a computer, scan this code');
  });
});

// One yes for documents, dashboard and conversations: page, agent and phone each build these texts themselves. The
// values come from the vector the phone's own tests use (invented keys); one different byte and nobody can link.
describe('the texts of one yes for all three', () => {
  const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
  const terms = {
    requestId: '11111111-1111-4111-8111-111111111111', linkId: '22222222-2222-4222-8222-222222222222', chatDeviceId: '33333333-3333-4333-8333-333333333333',
    computerKeyDigest: 'd54b7a0e7f293e947e08defbb54a277ecead5c9809a7f36df3c4a641f44349f7',
    chatKeyDigest: '8dffc9bf961c3dc4e7fec65f93ca5b6b109c178d0d905faaf6531a34054726ed',
    comparisonKey: '7B9D-0260-3701-AEB9', machineId: 'm_example', approverId: '44444444-4444-4444-8444-444444444444', host: 'agent.example.dev',
    nonce: 'bm9uY2UtZm9yLXRoZS12ZWN0b3ItMDE', expiresAt: '2027-01-28T20:15:00Z', appBuild: '151',
  };
  it('the text Face ID signs is the agreed one, and a line break in a field refuses it', () => {
    expect(sha(consentStatement(terms))).toBe('33e48e0a36ceabef78fbefbcf09f092b28f6ce176efc2f3dfd32d555fe695617');
    expect(consentStatement({ ...terms, host: 'agent.example.dev\nother' })).toBeNull();
    expect(consentStatement({ ...terms, appBuild: '' })).toBeNull();
  });
  it('page and agent make the same proof text and the same key to compare', () => {
    const keys = { host: terms.host, machineId: terms.machineId, nonce: terms.nonce, computerKeyHash: terms.computerKeyDigest, chatKeyHash: terms.chatKeyDigest };
    expect(sha(pageKeysText(keys))).toBe('ebf15bcfa68e9784146eee928cd4106b4fac5c31443c09944803925dd4584296');
    expect(linkKeysText(terms.host, terms.machineId, terms.nonce, terms.computerKeyDigest, terms.chatKeyDigest)).toBe(pageKeysText(keys));
    expect(comparisonKeyOf(terms.computerKeyDigest, terms.chatKeyDigest)).toBe(terms.comparisonKey);
    expect(sha(linkCompareText(terms.computerKeyDigest, terms.chatKeyDigest)).slice(0, 16).toUpperCase()).toBe(terms.comparisonKey.replaceAll('-', ''));
  });
  it('a page opened again goes on with the earlier code while a yes may be on its way to it', () => {
    const resumes = (httpStatus, answer, nowMs = 1_000) => linkResumes(linkPollDecision({ httpStatus, answer, nowMs, deadlineMs: 5_000 }));
    expect([resumes(200, { state: 'waiting', consent: 2 }), resumes(503, null), resumes(0, null)]).toEqual([true, true, true]);
    expect([resumes(200, { state: 'waiting' }), resumes(200, { state: 'expired' }), resumes(503, null, 5_000)]).toEqual([false, false, false]);
  });
  it('the next code carries the earlier keys only while the earlier code lives or nobody can tell', () => {
    const keeps = (httpStatus, answer, nowMs = 1_000) => linkKeepsKeys(linkPollDecision({ httpStatus, answer, nowMs, deadlineMs: 5_000 }));
    expect([keeps(200, { state: 'waiting' }), keeps(0, null), keeps(503, null)]).toEqual([true, true, true]);
    // Over: the keys may be linked or taken back by now, and the agent would refuse them for good.
    expect([keeps(200, { state: 'expired' }), keeps(404, null), keeps(200, { state: 'waiting' }, 5_000)]).toEqual([false, false, false]);
  });
  it('a tab that lost the link to another one keeps no conversations key; a replaced code writes nothing', async () => {
    const { settleLink } = await import('../../dashboard/docs/doc-page-model.js');
    const end = async (over: { mine?: boolean; replaced?: 'before' | 'meanwhile' }) => {
      const wrote: string[] = [];
      let now = over.replaced !== 'before';
      const said = await settleLink({ current: () => now, keepLink: async () => { if (over.mine !== false) wrote.push('link'); if (over.replaced === 'meanwhile') now = false; return over.mine !== false; }, keepChat: async () => { wrote.push('chat'); } });
      return [said, ...wrote];
    };
    expect(await end({})).toEqual(['done', 'link', 'chat']);
    expect(await end({ mine: false })).toEqual(['other']);
    expect(await end({ replaced: 'before' })).toEqual(['over']);
    // This link was kept, so its own conversations key belongs beside it although the page has gone on.
    expect(await end({ replaced: 'meanwhile' })).toEqual(['over', 'link', 'chat']);
    expect(await end({ mine: false, replaced: 'meanwhile' })).toEqual(['over']);
  });
});
