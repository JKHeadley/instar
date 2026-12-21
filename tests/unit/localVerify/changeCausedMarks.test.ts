/**
 * Tier-1: the pure parts of change-caused failure marks (docs/specs/local-verify-change-caused-failure-mark.md):
 * the fixed comment, reading a listing, the cache's fencing, and the GitHub seams over a fake gh.
 */
import { describe, expect, it } from 'vitest';

import {
  ChangeCausedMarkCache, MARK_SENTENCE, buildFailureMarkSeams, evidenceHash, markBody, parseMarkBody, readMark,
  type CommentListing, type MarkKey,
} from '../../../src/localVerify/changeCausedMarks.js';

const sha = (c: string) => c.repeat(40);
const KEY: MarkKey = { repo: 'JKHeadley/instar', pr: 12, head: sha('a') };
const EV = evidenceHash('0123456789abcdef');
const listing = (comments: CommentListing['comments'], complete = true): CommentListing => ({ complete, comments });

describe('the mark comment', () => {
  it('round-trips, names nobody, carries no at-sign and no local reference', () => {
    const body = markBody(KEY, EV);
    expect(body.startsWith(MARK_SENTENCE)).toBe(true);
    expect(body).not.toContain('@');
    expect(body).not.toContain('0123456789abcdef');
    expect(EV).toMatch(/^[0-9a-f]{16}$/);
    expect(parseMarkBody(body)).toEqual({ ...KEY, evidence: EV });
    expect(parseMarkBody(body.replace(/\n/g, '\r\n'))).toEqual({ ...KEY, evidence: EV });
  });

  it('an edited body that no longer has the exact shape stops counting', () => {
    const body = markBody(KEY, EV);
    for (const edited of [body + '\nmore', 'x' + body, body.replace(MARK_SENTENCE, 'Fixed now.'), body.replace('v1', 'v2'), MARK_SENTENCE, '', 42]) {
      expect(parseMarkBody(edited)).toBeNull();
    }
  });

  it('refuses a malformed key or evidence rather than post free text', () => {
    expect(() => markBody({ ...KEY, head: 'abc' }, EV)).toThrow();
    expect(() => markBody({ ...KEY, repo: 'not a repo' }, EV)).toThrow();
    expect(() => markBody({ ...KEY, pr: 0 }, EV)).toThrow();
    expect(() => markBody(KEY, 'xyz')).toThrow();
  });
});

describe('readMark', () => {
  const mine = { id: 1, userId: 7, body: markBody(KEY, EV) };
  it('any valid matching comment by the trusted id marks the key; another author is ignored', () => {
    expect(readMark(listing([mine]), KEY, 7)).toEqual({ state: 'marked', commentId: 1 });
    expect(readMark(listing([{ ...mine, userId: 99 }]), KEY, 7)).toEqual({ state: 'not-marked' });
    expect(readMark(listing([{ ...mine, userId: 99 }, { ...mine, id: 2 }]), KEY, 7)).toEqual({ state: 'marked', commentId: 2 });
  });
  it('another head, PR or repository is not this key', () => {
    expect(readMark(listing([{ ...mine, body: markBody({ ...KEY, head: sha('b') }, EV) }]), KEY, 7)).toEqual({ state: 'not-marked' });
    expect(readMark(listing([{ ...mine, body: markBody({ ...KEY, pr: 13 }, EV) }]), KEY, 7)).toEqual({ state: 'not-marked' });
  });
  it('a matching comment with an unreadable author never shows absence', () => {
    expect(readMark(listing([{ ...mine, userId: null }]), KEY, 7)).toEqual({ state: 'failed', reason: 'author-unreadable' });
    expect(readMark(listing([{ ...mine, userId: null }, { ...mine, id: 2 }]), KEY, 7)).toMatchObject({ state: 'marked' });
  });
  it('absence needs a complete listing and a known identity', () => {
    expect(readMark(listing([], false), KEY, 7)).toEqual({ state: 'failed', reason: 'listing-incomplete' });
    expect(readMark(null, KEY, 7)).toEqual({ state: 'failed', reason: 'listing-unreadable' });
    expect(readMark(listing([mine]), KEY, null)).toEqual({ state: 'failed', reason: 'trusted-identity-unknown' });
  });
});

describe('ChangeCausedMarkCache fencing', () => {
  it('a failed read changes nothing known', () => {
    const c = new ChangeCausedMarkCache();
    c.noteMarked(KEY, 1, 1);
    expect(c.applyRead(c.beginRead(KEY, 2, 1), { state: 'failed', reason: 'listing-unreadable' }, 1)).toBe(false);
    expect(c.state(KEY)).toBe('marked');
  });
  it('a read that started before a local write, or before a newer applied read, is dropped', () => {
    const c = new ChangeCausedMarkCache();
    const old = c.beginRead(KEY, 1, 1);
    c.noteMarked(KEY, 2, 1);
    expect(c.applyRead(old, { state: 'not-marked' }, 1)).toBe(false);
    expect(c.state(KEY)).toBe('marked');
    const older = c.beginRead(KEY, 3, 1);
    const newer = c.beginRead(KEY, 4, 1);
    expect(c.applyRead(newer, { state: 'marked', commentId: 1 }, 1)).toBe(true);
    expect(c.applyRead(older, { state: 'not-marked' }, 1)).toBe(false);
    expect(c.state(KEY)).toBe('marked');
  });
  it('a read across a lease change is dropped; a newer complete read is the truth', () => {
    const c = new ChangeCausedMarkCache();
    expect(c.state(KEY)).toBe('unknown');
    expect(c.applyRead(c.beginRead(KEY, 1, 1), { state: 'marked', commentId: 1 }, 2)).toBe(false);
    expect(c.state(KEY)).toBe('unknown');
    expect(c.applyRead(c.beginRead(KEY, 2, 2), { state: 'marked', commentId: 1 }, 2)).toBe(true);
    // The only comment was deleted: GitHub says not marked (not a supported clear, but the truth).
    expect(c.applyRead(c.beginRead(KEY, 3, 2), { state: 'not-marked' }, 2)).toBe(true);
    expect(c.state(KEY)).toBe('not-marked');
    expect(c.age(KEY, 10)).toBe(7);
  });
  it('a key counts as read only for the epoch its read BEGAN in, whatever the result or its age', () => {
    const c = new ChangeCausedMarkCache();
    expect(c.readIn(KEY, 1)).toBe(false);
    const t1 = c.beginRead(KEY, 1, 1);
    c.applyRead(t1, { state: 'not-marked' }, 1);
    c.noteFinished(t1);
    expect(c.readIn(KEY, 1)).toBe(true);
    // A foreign takeover: a recent negative from epoch 1 does not count in epoch 2.
    expect(c.readIn(KEY, 2)).toBe(false);
    // A read begun in epoch 2 that finished after the lease moved to 3 counts for neither 3 nor as truth.
    const t2 = c.beginRead(KEY, 2, 2);
    expect(c.applyRead(t2, { state: 'marked', commentId: 1 }, 3)).toBe(false);
    c.noteFinished(t2);
    expect(c.readIn(KEY, 3)).toBe(false);
    // A failed read begun in the current epoch counts: the key is then unknown, as today.
    const t3 = c.beginRead(KEY, 3, 3);
    expect(c.applyRead(t3, { state: 'failed', reason: 'listing-unreadable' }, 3)).toBe(false);
    c.noteFinished(t3);
    expect(c.readIn(KEY, 3)).toBe(true);
    // A local write counts for its epoch.
    c.noteMarked(KEY, 5, 4);
    expect(c.readIn(KEY, 4)).toBe(true);
  });
});

describe('buildFailureMarkSeams over a fake gh', () => {
  type Gh = Parameters<typeof buildFailureMarkSeams>[2];
  type Call = Parameters<Gh>[0];
  const seams = (answer: (args: Call) => Awaited<ReturnType<Gh>>) => {
    const calls: Call[] = [];
    return { calls, s: buildFailureMarkSeams('JKHeadley/instar', 'EchoOfDawn', async (a) => { calls.push(a); return answer(a); }) };
  };
  it('reads every page; a page that is not a list or a comment without an id is a failed read', async () => {
    const page = [{ id: 1, user: { id: 7 }, body: 'hi' }, { id: 2, user: null, body: 'x' }];
    const ok = seams(() => ({ ok: true, stdout: JSON.stringify([page, [{ id: 3, user: { id: 9 }, body: 'y' }]]) }));
    expect(await ok.s.listComments(12)).toEqual({ complete: true, comments: [{ id: 1, userId: 7, body: 'hi' }, { id: 2, userId: null, body: 'x' }, { id: 3, userId: 9, body: 'y' }] });
    expect(ok.calls[0]).toContain('--paginate');
    expect((await seams(() => ({ ok: true, stdout: JSON.stringify([page, { message: 'x' }]) })).s.listComments(12))).toBeNull();
    expect((await seams(() => ({ ok: true, stdout: JSON.stringify([[{ user: { id: 7 }, body: 'z' }]]) })).s.listComments(12))).toBeNull();
    expect((await seams(() => ({ ok: false, status: 502, timedOut: false, detail: 'HTTP 502' })).s.listComments(12))).toBeNull();
  });
  it('a comment body that cannot be read, or zero pages, leaves the listing incomplete; [[]] is a complete empty list', async () => {
    const mark = { id: 5, user: { id: 7 }, body: markBody(KEY, EV) };
    for (const bad of [{ id: 4, user: { id: 7 } }, { id: 4, user: { id: 7 }, body: null }, { id: 4, user: { id: 7 }, body: { text: 'x' } }]) {
      // The unreadable comment could have been the only mark: absence is no longer provable.
      const alone = await seams(() => ({ ok: true, stdout: JSON.stringify([[bad]]) })).s.listComments(12);
      expect(alone).toEqual({ complete: false, comments: [] });
      expect(readMark(alone, KEY, 7)).toEqual({ state: 'failed', reason: 'listing-incomplete' });
      // A valid mark beside it still blocks.
      const beside = await seams(() => ({ ok: true, stdout: JSON.stringify([[bad, mark]]) })).s.listComments(12);
      expect(beside).toEqual({ complete: false, comments: [{ id: 5, userId: 7, body: markBody(KEY, EV) }] });
      expect(readMark(beside, KEY, 7)).toEqual({ state: 'marked', commentId: 5 });
    }
    const none = await seams(() => ({ ok: true, stdout: '[]' })).s.listComments(12);
    expect(none).toEqual({ complete: false, comments: [] });
    expect(readMark(none, KEY, 7)).toEqual({ state: 'failed', reason: 'listing-incomplete' });
    const empty = await seams(() => ({ ok: true, stdout: '[[]]' })).s.listComments(12);
    expect(empty).toEqual({ complete: true, comments: [] });
    expect(readMark(empty, KEY, 7)).toEqual({ state: 'not-marked' });
  });
  it('a known mark survives a later listing with an unreadable body', () => {
    const c = new ChangeCausedMarkCache();
    c.noteMarked(KEY, 1, 3);
    const t = c.beginRead(KEY, 2, 3);
    expect(c.applyRead(t, readMark({ complete: false, comments: [] }, KEY, 7), 3)).toBe(false);
    expect(c.state(KEY)).toBe('marked');
  });
  it('reads the live PR; the acting id counts only for the configured login and is read fresh every time', async () => {
    let user = { id: 7, login: 'EchoOfDawn' };
    const t = seams((a) => (a[1] === 'user' ? { ok: true, stdout: JSON.stringify(user) } : { ok: true, stdout: JSON.stringify({ state: 'open', head: sha('a'), user: 7 }) }));
    expect(await t.s.readPr(12)).toEqual({ state: 'open', headSha: sha('a'), openerId: 7 });
    expect(await t.s.trustedUserId()).toBe(7);
    // Rotated to another account whose id matches the opener: refused, and nothing was cached.
    user = { id: 7, login: 'someone-else' };
    expect(await t.s.trustedUserId()).toBeNull();
    expect(t.calls.filter((a) => a[1] === 'user')).toHaveLength(2);
    expect(await seams(() => ({ ok: true, stdout: '7\n' })).s.trustedUserId()).toBeNull();
    expect(await seams(() => ({ ok: false, status: 401, timedOut: false, detail: 'HTTP 401' })).s.trustedUserId()).toBeNull();
    const unset = buildFailureMarkSeams('JKHeadley/instar', '  ', async () => ({ ok: true, stdout: JSON.stringify({ id: 7, login: '' }) }));
    expect(await unset.trustedUserId()).toBeNull();
    expect(await seams(() => ({ ok: true, stdout: JSON.stringify({ state: 'open', head: sha('a'), user: null }) })).s.readPr(12)).toEqual({ state: 'open', headSha: sha('a'), openerId: null });
  });
  it('posts only a mark body, as the expected account; a 4xx is a clear refusal, a timeout, no answer or a 5xx may have landed', async () => {
    const body = markBody(KEY, EV);
    const me = { id: 7, login: 'EchoOfDawn' };
    const go = { expectedUserId: 7, beforePost: () => null };
    const post = (r: Awaited<ReturnType<Gh>>) => seams((a) => (a[1] === 'user' ? { ok: true, stdout: JSON.stringify(me) } : r));
    expect(await post({ ok: true, stdout: '{}' }).s.postComment(12, 'free text', go)).toEqual({ ok: false, ambiguous: false, notSent: true, detail: 'not a mark body' });
    const p1 = post({ ok: true, stdout: '7\n' });
    expect(await p1.s.postComment(12, body, go)).toEqual({ ok: true, authorId: 7 });
    expect(p1.calls[1].slice(-2)).toEqual(['--jq', '.user.id']);
    expect(await post({ ok: true, stdout: '' }).s.postComment(12, body, go)).toEqual({ ok: true, authorId: null });
    expect(await post({ ok: false, status: 422, timedOut: false, detail: 'HTTP 422' }).s.postComment(12, body, go)).toMatchObject({ ambiguous: false });
    expect(await post({ ok: false, status: 502, timedOut: false, detail: 'HTTP 502' }).s.postComment(12, body, go)).toMatchObject({ ambiguous: true });
    expect(await post({ ok: false, status: null, timedOut: true, detail: '' }).s.postComment(12, body, go)).toMatchObject({ ambiguous: true });
    expect(await post({ ok: false, status: null, timedOut: false, detail: 'ECONNRESET' }).s.postComment(12, body, go)).toMatchObject({ ambiguous: true });
    // Another account, another id, or a refusal at the last check: nothing is sent.
    const other = seams((a) => (a[1] === 'user' ? { ok: true, stdout: JSON.stringify({ id: 7, login: 'someone-else' }) } : { ok: true, stdout: '7\n' }));
    expect(await other.s.postComment(12, body, go)).toMatchObject({ ok: false, notSent: true, detail: 'identity-unverified' });
    expect(other.calls.some((a) => a[1] === '-X')).toBe(false);
    expect(await post({ ok: true, stdout: '7\n' }).s.postComment(12, body, { expectedUserId: 8, beforePost: () => null })).toMatchObject({ notSent: true, detail: 'identity-unverified' });
    const stop = post({ ok: true, stdout: '7\n' });
    expect(await stop.s.postComment(12, body, { expectedUserId: 7, beforePost: () => 'lease-lost' })).toMatchObject({ notSent: true, detail: 'lease-lost' });
    expect(stop.calls.some((a) => a[1] === '-X')).toBe(false);
  });
  it('the identity read and the post go through one pinned GitHub environment', async () => {
    const used: string[] = [];
    const runner = (tag: string): Gh => async (a) => {
      used.push(`${tag}:${a[1]}`);
      return a[1] === 'user' ? { ok: true, stdout: JSON.stringify({ id: 7, login: 'EchoOfDawn' }) } : { ok: true, stdout: '7\n' };
    };
    let n = 0;
    const s = buildFailureMarkSeams('JKHeadley/instar', 'EchoOfDawn', runner('unpinned'), () => runner(`pin${++n}`));
    expect(await s.postComment(12, markBody(KEY, EV), { expectedUserId: 7, beforePost: () => null })).toEqual({ ok: true, authorId: 7 });
    expect(used).toEqual(['pin1:user', 'pin1:-X']);
    const none = buildFailureMarkSeams('JKHeadley/instar', 'EchoOfDawn', runner('u'), () => null);
    expect(await none.postComment(12, markBody(KEY, EV), { expectedUserId: 7, beforePost: () => null })).toMatchObject({ notSent: true, detail: 'identity-unverified' });
  });
});
