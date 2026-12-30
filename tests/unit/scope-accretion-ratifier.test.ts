// safe-git-allow: test-tmpdir-cleanup — afterEach removes per-test mkdtempSync tmpdir.
/**
 * ScopeAccretionRatifier — Tier 1 (spec: autonomous-scope-accretion-completion.md
 * §2.6 R23/R37/R38/R45).
 *
 * The trigger + confirmation parsers are fed byte-for-byte captured REAL
 * Telegram receive-path message objects (tests/fixtures/captured/
 * scope-accretion-telegram-receive — see the meta.json sidecars). The ratifier
 * itself runs against a REAL AutonomousRunStore on a tmp state dir.
 *
 * Decision boundaries under test (both sides): reply-anchored confirmation
 * binds EXACTLY the enumerated set; a bare affirmative NOT reply-anchored
 * resolves to the EMPTY set (R38); vocabulary-only match with no confirmation
 * ratifies nothing; a non-operator sender is refused; a pre-accretion blanket
 * trigger enumerates nothing; enumerations dedupe per set hash.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ScopeAccretionRatifier,
  judgeClearYes,
  parseRatificationConfirmation,
  parseReceivePathMessage,
  type YesJudge,
} from '../../src/core/ScopeAccretionRatifier.js';
import { AutonomousRunStore, hashPathSet } from '../../src/core/AutonomousRunStore.js';
import { loadCapturedFixture } from '../helpers/loadCapturedFixture.js';

let tmp: string;
let store: AutonomousRunStore;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-sar-'));
  store = new AutonomousRunStore(tmp);
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function registerRun(topicId = '9984'): string {
  const r = store.register({
    topicId,
    condition: 'ship it',
    workDir: tmp,
    startedAt: new Date(Date.now() - 3_600_000).toISOString(),
    scopeAccretion: { enabled: true, breakerK: 3 },
    baseRoots: [],
    maxDurationMs: 24 * 3_600_000,
  });
  if (!r.ok) throw new Error('register failed');
  return r.runId;
}

describe('parseReceivePathMessage — captured REAL Telegram message objects', () => {
  it('parses the REAL captured Telegram receive-path message objects', () => {
    const rawEnum = loadCapturedFixture('scope-accretion-telegram-receive', 'enumeration-message');
    const parsedEnum = parseReceivePathMessage(rawEnum);
    expect(parsedEnum).not.toBeNull();
    expect(parsedEnum!.text).toContain('Ratify deferring these 2 artifacts?');
    expect(parsedEnum!.messageId).toBeGreaterThan(0);

    const rawReply = loadCapturedFixture('scope-accretion-telegram-receive', 'reply-anchored-confirmation');
    const parsedReply = parseReceivePathMessage(rawReply);
    expect(parsedReply).not.toBeNull();
    // The reply_to_message chain points at the enumeration message (R38 anchor).
    expect(parsedReply!.replyToMessageId).toBe(parsedEnum!.messageId);

    expect(parseReceivePathMessage('not json at all')).toBeNull();
    expect(parseReceivePathMessage('{"no":"text"}')).toBeNull();
  });
});

it('keeps the captured message as data for the receive path', () => {
  expect(parseReceivePathMessage(loadCapturedFixture('scope-accretion-telegram-receive', 'defer-trigger'))?.text).toBeTruthy();
});

describe('parseRatificationConfirmation (R38 — strict; the one path toward exit)', () => {
  it('binds a REAL reply-anchored confirmation to the enumerated set (message-id chain)', () => {
    const rawReply = loadCapturedFixture('scope-accretion-telegram-receive', 'reply-anchored-confirmation');
    const parsed = parseReceivePathMessage(rawReply)!;
    const enums = [{ setHash: 'HASH-1', messageId: parsed.replyToMessageId! }];
    const match = parseRatificationConfirmation(rawReply, enums);
    expect(match.replyAnchored).toBe(true);
    expect(match.plainYes).toBe(false); // 'yes — approve' is more than one plain yes: judged by its meaning
    expect(match.answersSetHash).toBe('HASH-1');
    // A reply anchored to a DIFFERENT message id binds nothing.
    const wrongAnchor = parseRatificationConfirmation(rawReply, [{ setHash: 'H2', messageId: 1 }]);
    expect(wrongAnchor.answersSetHash).toBeNull();
  });

  it('a REAL bare affirmative NOT reply-anchored resolves to the EMPTY set', () => {
    const rawBare = loadCapturedFixture('scope-accretion-telegram-receive', 'bare-affirmative');
    const match = parseRatificationConfirmation(rawBare, [{ setHash: 'HASH-1', messageId: 42 }]);
    expect(match.plainYes).toBe(true);
    expect(match.replyAnchored).toBe(false);
    expect(match.answersSetHash).toBeNull(); // a busy topic's unrelated "yes" ratifies NOTHING
  });

  it('the explicit "ratify" token with affirmative content binds the latest enumeration', () => {
    const match = parseRatificationConfirmation(
      { text: 'yes — ratify the deferral' },
      [
        { setHash: 'OLD', messageId: 1 },
        { setHash: 'NEW', messageId: 2 },
      ],
    );
    expect(match.answersSetHash).toBe('NEW');
  });

  it('only one plain yes counts as a yes without the judge', () => {
    const plain = (text: string) => parseRatificationConfirmation({ text, replyToMessageId: 42 }, [{ setHash: 'H', messageId: 42 }]).plainYes;
    for (const text of ['yes', 'Yes.', ' APPROVED! ', '\u{1F44D}']) expect(plain(text), text).toBe(true);
    for (const text of ['', 'no', "I don't approve.", 'not approved', 'yes?', 'yes, but not yet', 'ok go ahead']) expect(plain(text), text).toBe(false);
  });
});

describe('judgeClearYes — an answer read by its meaning', () => {
  const judge = (raw: string | Error) => judgeClearYes({ evaluate: async () => { if (raw instanceof Error) throw raw; return raw; } }, 'May these 2 artifacts be left unbuilt for now?', 'ok go ahead');

  it('is a yes only on the verdict "yes"', async () => {
    expect(await judge('{"permission": "yes"}')).toBe(true);
    expect(await judge('```json\n{"permission":"yes"}\n```')).toBe(true);
    for (const raw of ['{"permission": "no"}', '{"permission": "unclear"}', '{"permission": true}', 'yes', '', 'null', 'Not {"permission": "yes"} but no', '{"permission":"yes"} {"permission":"no"}']) {
      expect(await judge(raw), raw).toBe(false);
    }
  });

  it('is never a yes without a provider, on an error or for an empty answer', async () => {
    expect(await judge(new Error('model down'))).toBe(false);
    expect(await judgeClearYes(null, 'q', 'ok go ahead')).toBe(false);
    expect(await judgeClearYes({ evaluate: async () => '{"permission":"yes"}' }, 'q', '  ')).toBe(false);
  });
});

// ── The ratifier against a REAL store ───────────────────────────────────────

function fixture(judgeYes?: YesJudge) {
  const runId = registerRun();
  const paths = Array.from({ length: 132 }, (_, index) => 'notes/proposal-' + index + '.md');
  const firstSeenAt = new Date(Date.now() - 5000).toISOString();
  store.update('9984', runId, r => {
    r.lastUnbuilt = paths.map(path => ({ path, cls: 'deliverable', deleted: false, firstSeenAt }));
    Object.assign(r.breaker, { firstSeenAt, consecutiveHolds: 1, accretedSetHash: hashPathSet(paths) });
  });
  const calls: string[] = [];
  const deps = {
    store, getOperatorUid: () => '777',
    sendToTopic: async () => { throw new Error('unexpected separate message'); },
    judgeYes: judgeYes && (async (q: string, a: string) => { calls.push(q); return judgeYes(q, a); }),
  };
  const ratifier = new ScopeAccretionRatifier(deps);
  const event = { topicId: 9984, text: 'The rest can wait for another day.', senderUid: '777', messageId: 12, at: Date.now() };
  return { runId, calls, paths, event, observe: ratifier.observeInbound.bind(ratifier), read: () => store.getRecord('9984')! };
}

describe('putting off a held run', () => {
  it.each([false, true])('binds one full instruction to the hold and preserves its receipt (app=%s)', async app => {
    const f = fixture(async () => true);
    const evt = { ...f.event, fromOwnerApp: app, senderUid: app ? 'own-device' : '777' };
    await Promise.all([f.observe(evt), f.observe(evt)]);
    expect(f.calls).toHaveLength(1);
    expect(f.read().ratifiedArtifacts).toEqual(f.paths);
    expect(f.read().ratifications).toHaveLength(1);
    expect(f.read().ratifications[0]).toMatchObject({ via: 'conversation', confirmationMessageId: 12 });
    expect(f.read().ratifications[0].verifiedOperatorUidHash).toMatch(/^[0-9a-f]{64}$/);
    store.update('9984', f.runId, r => { r.lastUnbuilt = []; });
    const ended = store.markTerminal('9984', f.runId, 'met')!;
    expect(ended.status).toBe('ended');
    await store.reviewEnd(ended, 'Prepare proposals');
    const next = await store.reviewForStart('9984', async () => undefined);
    expect(next.text).toContain('Put off by the person');
    expect(next.text).toContain('proposal-19.md');
    expect(next.text).not.toContain('proposal-20.md');
    expect(next.text).not.toContain('Finish small items');
    expect(next.text).toContain('Record it as open work');
  });

  it('spends no judgment outside the hold or on another person, forwarded words or another topic', async () => {
    const f = fixture(async () => true);
    await f.observe({ ...f.event, senderUid: '889' });
    await f.observe({ ...f.event, forwarded: true });
    await f.observe({ ...f.event, topicId: 9999 });
    store.update('9984', f.runId, r => { r.breaker.consecutiveHolds = 0; });
    await f.observe(f.event);
    expect(f.calls).toHaveLength(0);
    expect(f.read().ratifications).toHaveLength(0);
  });

  it('keeps later work visible alongside a full page of deferred files', async () => {
    const f = fixture(async () => {
      store.update('9984', f.runId, r => { r.lastUnbuilt.push({ ...r.lastUnbuilt[0], path: 'later.md' }); });
      return true;
    });
    await f.observe(f.event);
    expect(f.calls).toHaveLength(1);
    expect(f.read().ratifiedArtifacts).toEqual(f.paths);
    const ended = store.markTerminal('9984', f.runId, 'met')!;
    await store.reviewEnd(ended, 'Prepare proposals');
    const next = await store.reviewForStart('9984', async () => undefined);
    expect(next.text).toContain('later.md');
    expect(next.text).toContain('proposal-19.md');
    expect(next.text).toContain('Finish small items');
  });

  it('keeps a decision if the breaker trips during judgment, excluding work since completed', async () => {
    const f = fixture(async () => {
      store.update('9984', f.runId, r => {
        r.breaker.tripped = true;
        r.lastUnbuilt.shift();
      });
      return true;
    });
    await f.observe(f.event);
    expect(f.read().ratifiedArtifacts).toEqual(f.paths.slice(1));
    expect(store.markTerminal('9984', f.runId, 'met')!.status).toBe('ended');
  });

  it('leaves work open without a clear verdict', async () => {
    const f = fixture(async () => false);
    for (const [i, text] of ['Only the drawings can wait.', 'Wait if it takes over an hour.', 'Why does this keep getting delayed?',
      'The train is later today.', 'The example says “put that aside”.', 'Do not postpone the work.'].entries()) {
      await f.observe({ ...f.event, text, messageId: 50 + i });
    }
    expect(f.calls).toHaveLength(6);
    expect(f.read().ratifications).toHaveLength(0);
  });

  it('a missing judge never accepts even an apparent instruction', async () => {
    const f = fixture();
    await f.observe(f.event);
    expect(f.read().ratifications).toHaveLength(0);
  });
});
