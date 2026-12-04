import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { remoteProfileTokenOperatorBound, createProfileTokenCheckHandler } from '../../src/core/topicProfileTokenCheck.js';
import { TopicOperatorStore } from '../../src/users/TopicOperatorStore.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { ISSUES_TOPIC_OFFSET } from '../../src/messaging/telegramTopicSpace.js';
import { bindFixtureOperator, tokenCheckFixture, TOPIC_KEY, TOKEN_SCOPE } from '../helpers/profileTokenCheck.js';
let root: string;
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-token-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'profile-token-tests' }); });

describe('request-scoped remote token binding fact', () => {
  it('reads the authoritative source and never creates a target identity', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    expect(await f.check()).toBe(true);
    expect(f.target.all()).toEqual({});
    expect(fs.existsSync(path.join(f.stateB, 'topic-operators.json'))).toBe(false);
  });
  it('does not count manual assertions as a verified source', async () => {
    const f = tokenCheckFixture(root); f.source.setOperator(TOPIC_KEY, { platform: 'telegram', uid: '77001' });
    expect(await f.check()).toBe(false);
  });
  it('does not step around a local assertion', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source); f.target.setOperator(TOPIC_KEY, { platform: 'telegram', uid: '77002' });
    expect(await f.check()).toBe(false);
  });
  it('refuses unreadable local persisted state', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
        fs.writeFileSync(path.join(f.stateB, 'topic-operators.json'), '{broken');
    expect(await remoteProfileTokenOperatorBound({ ...f.deps, store: () => new TopicOperatorStore(f.stateB) }, TOPIC_KEY)).toBe(false);
  });
  for (const field of ['requester', 'responder', 'topicKey', 'challenge', 'signature', 'scope'] as const) {
    it(`rejects substituted ${field}`, async () => {
      const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
      f.setRead(async (_m, cmd) => {
        const answer = f.handler(cmd, 'B');
        return { ok: true, status: 200, result: { ...answer, [field]: field === 'scope' ? { ...TOKEN_SCOPE, chatId: '-100999' } : 'substituted' } };
      });
      expect(await f.check()).toBe(false);
    });
  }
  it('does not reuse a signed answer for another operation', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    let first: unknown;
    f.setRead(async (_m, cmd) => { first ??= f.handler(cmd, 'B'); return { ok: true, status: 200, result: first }; });
    expect(await f.check()).toBe(true); expect(await f.check()).toBe(false);
  });
  it('rechecks revoked keys after the response', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    f.setRead(async (_m, cmd) => { const answer = f.handler(cmd, 'B'); f.revoke(); return { ok: true, status: 200, result: answer }; });
    expect(await f.check()).toBe(false);
  });
  it('refuses unavailable or old peers rather than accepting an unsigned assertion', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    f.setRead(async () => { throw new Error('offline'); }); expect(await f.check()).toBe(false);
    f.setRead(async () => ({ ok: true, status: 200, result: { present: true } })); expect(await f.check()).toBe(false);
    expect(await remoteProfileTokenOperatorBound({ ...f.deps, peers: () => [] }, TOPIC_KEY)).toBe(false);
  });
  it('rechecks local assertions after an in-flight read', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    f.setRead(async (_m, cmd) => { f.target.setOperator(TOPIC_KEY, { platform: 'telegram', uid: '77002' }); return { ok: true, status: 200, result: f.handler(cmd, 'B') }; });
    expect(await f.check()).toBe(false);
  });
  it('accepts a valid slower peer despite a fast negative or offline peer', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    const originalRead = f.deps.read;
    expect(await remoteProfileTokenOperatorBound({ ...f.deps,
      peers: () => ['negative', 'offline', 'A'], publicKey: () => f.deps.publicKey('A'),
      read: async (machine, cmd, timeout) => {
        if (machine === 'offline') throw new Error('offline');
        if (machine === 'negative') return { ok: true, status: 200, result: { present: false } };
        await Promise.resolve(); return originalRead(machine, cmd, timeout);
      },
    }, TOPIC_KEY)).toBe(true);
  });
  it('rejects a namespace that changes while a signed response is in flight', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    let scope = TOKEN_SCOPE;
    f.setRead(async (_m, cmd) => { const result = f.handler(cmd, 'B'); scope = { ...scope, chatId: '-100888' }; return { ok: true, status: 200, result }; });
    expect(await remoteProfileTokenOperatorBound({ ...f.deps, scope: () => scope }, TOPIC_KEY)).toBe(false);
  });
  it('the source independently refuses a different forum or thread', () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    for (const scope of [{ ...TOKEN_SCOPE, chatId: '-100999' }, { ...TOKEN_SCOPE, threadId: 17 }]) {
      expect(f.handler({ type: 'topic-profile-token-check', topicKey: TOPIC_KEY, scope, challenge: 'a'.repeat(64) }, 'B')).toMatchObject({ ok: false, reason: 'conversation-mismatch' });
    }
  });
});

describe('Telegram profile conversation namespace', () => {
  it('refuses absent or malformed primary forum configuration', () => {
    for (const chatId of [undefined, '', '0']) {
      const adapter = new TelegramAdapter({ token: 'fixture', chatId } as never, path.join(root, String(chatId)), { suppressLifelineAutoCreate: true });
      expect(adapter.getTopicAddress(17)).toBeNull();
    }
    expect(() => new TelegramAdapter({ token: 'fixture', chatId: 'undefined' }, path.join(root, 'invalid'), { suppressLifelineAutoCreate: true })).toThrow('Invalid Telegram chatId');
  });
  it('resolves main and secondary issues forums through the existing codec', () => {
    const adapter = new TelegramAdapter({ token: 'fixture', chatId: '-100111', issuesChatId: '-100222' }, root, { suppressLifelineAutoCreate: true });
    expect(adapter.getTopicAddress(17)).toEqual({ chatId: '-100111', threadId: 17 });
    expect(adapter.getTopicAddress(ISSUES_TOPIC_OFFSET + 17)).toEqual({ chatId: '-100222', threadId: 17 });
    expect(adapter.getTopicAddress(ISSUES_TOPIC_OFFSET + 1)).toEqual({ chatId: '-100222', threadId: 1 });
    const otherIssues = new TelegramAdapter({ token: 'fixture', chatId: '-100111', issuesChatId: '-100333' }, path.join(root, 'issues-other'), { suppressLifelineAutoCreate: true });
    const sourceHandler = createProfileTokenCheckHandler({ selfMachineId: 'A', store: () => null, scope: key => adapter.getTopicAddress(Number(key)), sign: () => 'unused-on-refusal' });
    const response = sourceHandler({ type: 'topic-profile-token-check', topicKey: String(ISSUES_TOPIC_OFFSET + 17), scope: otherIssues.getTopicAddress(ISSUES_TOPIC_OFFSET + 17)!, challenge: 'a'.repeat(64) }, 'B');
    expect(response).toMatchObject({ ok: false, reason: 'conversation-mismatch' });
    const unconfigured = new TelegramAdapter({ token: 'fixture', chatId: '-100111' }, path.join(root, 'other'), { suppressLifelineAutoCreate: true });
    expect(unconfigured.getTopicAddress(ISSUES_TOPIC_OFFSET + 17)).toBeNull();
    expect(adapter.getTopicAddress(0)).toBeNull();
  });
});
