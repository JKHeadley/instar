/**
 * What an agent may set where no operator is bound, with the real message log, operator store, team list, profile store,
 * account choice and write surface. Only the running session, the account readings and the ordered text are made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ORDERED = 'invented order for another model';
vi.mock('node:crypto', async (load) => {
  const real = await load<typeof import('node:crypto')>();
  const createHash = (...args: Parameters<typeof real.createHash>) => {
    const hash = real.createHash(...args); const update = hash.update.bind(hash); const digest = hash.digest.bind(hash); let text = '';
    return Object.assign(hash, {
      update: (data: string, enc?: 'utf8') => { text += String(data); update(data, enc as 'utf8'); return hash; },
      digest: (enc: 'hex') => (text === ORDERED ? '2e3bfa4d2203dceadb5c3fc950cfd3c9e1b19a8d40417c7ef89dfa4d02d4c105' : digest(enc)),
    });
  };
  return { ...real, createHash, default: { ...real, createHash } };
});
const { createHash } = await import('node:crypto');
const { TelegramAdapter } = await import('../../src/messaging/TelegramAdapter.js');
const { TopicOperatorStore } = await import('../../src/users/TopicOperatorStore.js');
const { TeamConfinement } = await import('../../src/users/TeamConfinement.js');
const { TopicProfileStore } = await import('../../src/core/TopicProfileStore.js');
const { TopicProfileResolver } = await import('../../src/core/TopicProfileResolver.js');
const { TopicProfileWriteSurface } = await import('../../src/core/topicProfileWriteSurface.js');
const { QuotaAwareScheduler } = await import('../../src/core/QuotaAwareScheduler.js');
const { bindStandingEngineRule } = await import('../../src/core/standingEngineRule.js');
const { SafeFsExecutor } = await import('../../src/core/SafeFsExecutor.js');
const { bindFixtureOperator } = await import('../helpers/profileTokenCheck.js');
type Account = import('../../src/core/SubscriptionPool.js').SubscriptionAccount;

const OWNER = 77001;
let dir: string; let telegram: InstanceType<typeof TelegramAdapter>;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standing-engine-rule-')); });
afterEach(async () => { await telegram?.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'standing-engine-rule test cleanup' }); });

const LATER = '2099-01-01T00:00:00Z';
const account = (id: string, framework: Account['framework'], pct: number | null, over: Partial<Account> = {}, resetsAt = LATER): Account => ({
  id, nickname: id, email: '', provider: framework === 'codex-cli' ? 'openai' : 'anthropic', framework, configHome: path.join(dir, id), status: 'active',
  version: 1, enrolledAt: '2026-01-01T00:00:00Z', lastQuota: pct === null ? null : { sevenDay: { utilizationPct: pct, resetsAt }, fiveHour: { utilizationPct: 5, resetsAt }, measuredAt: new Date().toISOString() }, ...over,
});

async function setup(over: { silent?: boolean; live?: boolean; excluded?: string; accounts?: Account[]; extraRows?: Array<Record<string, unknown>>; unlisted?: boolean; standing?: string[]; engine?: 'codex-cli' | 'claude-code' | null } = {}) {
  telegram = new TelegramAdapter({ token: 't', chatId: '-100123', pollIntervalMs: 100, ownerUserId: OWNER }, dir);
  const log = telegram.getLogPath();
  fs.mkdirSync(path.dirname(log), { recursive: true });
  const row = (topicId: number, messageId: number, more = {}) => ({ messageId, topicId, text: 'agent text', timestamp: '2026-12-08T00:00:00.000Z', fromUser: false, sessionName: null, ...more });
  const older = row(5, 7);
  fs.writeFileSync(log, [older, ...(over.silent ? [] : [row(50, 51)]), ...(over.extraRows ?? [])].map((r) => JSON.stringify(r)).join('\n') + '\n');
  fs.writeFileSync(path.join(path.dirname(log), 'asp-classifications.jsonl'), JSON.stringify({ messageId: 8, topicId: 5, classification: 'human', bodyHash: createHash('sha256').update(ORDERED, 'utf8').digest('hex') }) + '\n');
  telegram.registerTopicSession(50, 'worker');

  const operators = new TopicOperatorStore(dir);
  bindFixtureOperator(operators, '5', String(OWNER));
  const store = new TopicProfileStore({ stateFilePath: path.join(dir, 'state', 'topic-profiles.json'), isDryRun: () => false });
  if (over.engine !== null) await store.mutate('50', { framework: over.engine ?? 'codex-cli', updatedBy: 'system:dashboard-create' }, { shiftPrevious: false });
  const resolver = new TopicProfileResolver({
    store, defaultFramework: () => 'claude-code', configTopicFrameworks: () => ({}), configProfileDefaults: () => ({}), frameworkDefaultModels: () => ({}),
    tierEscalationConfig: () => undefined, localModelBinding: () => null, frameworkBinaryPath: () => null,
  });
  const accounts = over.accounts ?? [account('codex-a', 'codex-cli', 99), account('claude-a', 'claude-code', 20)];
  const scheduler = new QuotaAwareScheduler({ listAccounts: () => accounts, refreshFn: async () => true, placementExcluded: (id) => id === over.excluded });
  const audits: Record<string, unknown>[] = [];
  const surface = new TopicProfileWriteSurface({
    store, resolver, regime: () => (over.live ? { enabled: true, dryRun: false } : { enabled: false, dryRun: true }),
    boundOperator: (key) => { const o = operators.getOperator(key); return o ? { platform: o.platform, uid: o.uid } : null; },
    standingRule: bindStandingEngineRule({
      rule: () => ({ topicId: 5, messageId: 7, workerTopics: over.unlisted ? [] : [50] }), orderedModels: () => ({ 'gpt-6.1-sol': { topicId: 5, messageId: 8 } }), telegram: () => telegram, operators: () => operators, confinement: () => new TeamConfinement(dir),
      sessions: { getStandingSessions: () => over.standing ?? ['topic:50'], isSessionAlive: (name) => name === 'worker' },
      profiles: store, resolver, accounts: () => accounts, scheduler: () => scheduler, fullAtPct: () => undefined,
    }),
    localModelBinding: () => null, legacyFrameworkRespawn: async () => ({ respawned: true }), orchestrator: null, disclose: async () => {},
    audit: (event) => { audits.push(event); return 'seq'; },
  });
  const set = (patch: Parameters<typeof surface.applyWrite>[0]['patch']) => surface.applyWrite({ topicKey: 50, patch, principal: { kind: 'token' }, origin: 'http' });
  const move = (framework: 'codex-cli' | 'claude-code' = 'claude-code') => set({ framework });
  const undo = () => surface.undo({ topicKey: 50, principal: { kind: 'token' }, origin: 'http' });
  return { move, set, undo, store, operators, audits };
}

const bothFree = () => [account('codex-a', 'codex-cli', 20), account('claude-a', 'claude-code', 20)];
const asks = (over: Record<string, unknown> = {}) => ({ messageId: 52, topicId: 50, text: 'hello', timestamp: '2026-12-09T00:00:00.000Z', fromUser: true, telegramUserId: OWNER, sessionName: null, ...over });
const answers = { ...asks({ messageId: 53, fromUser: false, sessionName: 'worker' }), telegramUserId: undefined };

describe('the engine with the real parts', () => {
  it('a worker moves to Claude and back to Codex, and the record says an agent did it', async () => {
    const h = await setup({ accounts: bothFree() });
    expect(await h.move()).toMatchObject({ ok: true });
    expect(h.store.resolve(50)).toMatchObject({ framework: 'claude-code', updatedBy: 'standing-rule:worker' });
    expect(await h.move('codex-cli')).toMatchObject({ ok: true });
    expect(h.store.resolve(50)).toMatchObject({ framework: 'codex-cli', updatedBy: 'standing-rule:worker' });
  });

  it('a conversation on no list, without a session, whose engine nobody set moves to Codex; one undo takes that back and it stays', async () => {
    const h = await setup({ accounts: bothFree(), engine: null, unlisted: true, standing: [], extraRows: [asks(), answers] });
    expect(await h.move('codex-cli')).toMatchObject({ ok: true });
    expect(h.store.resolve(50)).toMatchObject({ framework: 'codex-cli', updatedBy: 'standing-rule:worker' });
    expect(await h.undo()).toMatchObject({ ok: true });
    expect((await h.move('codex-cli')).refusal?.reason).toBe('no-bound-operator');
    expect(h.audits.at(-1)).toMatchObject({ standingRule: 'engine-was-chosen-or-unknown' });
  });

  it('where nobody ever set anything a model alone is written, and the engine it has is answered as such', async () => {
    const h = await setup({ accounts: bothFree(), engine: null, unlisted: true, live: true });
    expect((await h.move()).reply).toContain('already on that engine');
    expect(await h.set({ model: 'claude-opus-5-6' })).toMatchObject({ ok: true });
    expect(h.store.resolve(50)).toMatchObject({ model: 'claude-opus-5-6', updatedBy: 'standing-rule:worker' });
  });

  it('a full Codex is named as the reason, and the record keeps the names of the fields, not their values', async () => {
    const h = await setup({ engine: null, unlisted: true });
    const refused = await h.set({ framework: 'codex-cli', model: 'gpt-6.2-sol' });
    expect(refused).toMatchObject({ ok: false, reply: expect.stringContaining('measured room') });
    expect(h.audits.at(-1)).toMatchObject({ outcome: 'refused', standingRule: 'no-measured-room-at-the-destination', fields: ['framework', 'model'] });
    expect(JSON.stringify(h.audits.at(-1))).not.toContain('gpt-6.2-sol');
  });

  it.each<[string, Parameters<typeof setup>[0] | (() => Parameters<typeof setup>[0])]>([
    ['a-person-wrote-there', { extraRows: [asks({ telegramUserId: 88002 }), answers] }],
    ['a-person-wrote-there', { extraRows: [asks({ telegramUserId: undefined }), answers] }],
    ['a-message-waits-for-an-answer', { extraRows: [asks()] }],
    ['no-measured-room-at-the-destination', () => ({ accounts: [account('claude-a', 'claude-code', 20, {}, '2026-01-01T00:00:00Z')] })],
    ['no-measured-room-at-the-destination', () => ({ accounts: [account('claude-a', 'claude-code', 99)] })],
    ['no-measured-room-at-the-destination', () => ({ accounts: [account('claude-a', 'claude-code', null)] })],
    ['no-measured-room-at-the-destination', { excluded: 'claude-a' }],
  ])('stays refused: %s', async (reason, over) => {
    const h = await setup(typeof over === 'function' ? over() : over);
    const refused = await h.move();
    expect(refused.refusal?.reason).toBe('no-bound-operator');
    // Where a first message of a person would change nothing, nobody is told to have one written.
    expect(/Send one message in this topic first/.test(refused.reply)).toBe(reason === 'a-person-wrote-there');
    if (reason === 'a-message-waits-for-an-answer') expect(refused.reply).toContain('Answer it first');
    expect(h.audits.at(-1)).toMatchObject({ outcome: 'refused', standingRule: reason });
    expect(h.store.resolve(50)?.framework).toBe('codex-cli');
  });

  it('a person writes there while the change waits for the lock: nothing is changed, and a new attempt reads anew', async () => {
    const h = await setup(); const write = vi.spyOn(h.store, 'mutate');
    let release = () => {}; let held = () => {};
    const holding = new Promise<void>((resolve) => { held = resolve; });
    const lock = h.store.withTopicLock('50', async () => { held(); await new Promise<void>((resolve) => { release = resolve; }); });
    await holding;
    const moving = h.move();
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    telegram.logInboundMessage({ messageId: 60, topicId: 50, text: 'hello', timestamp: '2026-12-09T00:00:00.000Z' });
    release(); await lock;
    expect((await moving).ok).toBe(false);
    expect(h.audits.at(-1)).toMatchObject({ outcome: 'refused', standingRule: 'overtaken' });
    expect(h.store.resolve(50)?.framework).toBe('codex-cli');
    expect(h.operators.getBinding(50)).toBeNull();
    expect((await h.move()).ok).toBe(false);
  });

  it('an asserted binding that is not verified still counts as somebody\'s conversation', async () => {
    const h = await setup();
    h.operators.setOperator('50', { platform: 'telegram', uid: '88002' });
    expect((await h.move()).ok).toBe(false);
    expect(h.store.resolve(50)?.framework).toBe('codex-cli');
  });
});

describe('the settings of a worker with the real parts', () => {
  it('a worker that never posted a line gets deeper thinking, and can still be moved off Codex afterwards', async () => {
    const h = await setup({ silent: true, live: true });
    expect(await h.set({ thinkingMode: 'high' })).toMatchObject({ ok: true });
    expect(h.store.resolve(50)).toMatchObject({ framework: 'codex-cli', thinkingMode: 'high', updatedBy: 'standing-rule:worker' });
    const moved = await setup({ live: true });
    expect((await moved.set({ thinkingMode: 'high' })).ok).toBe(true);
    expect(await moved.move()).toMatchObject({ ok: true });
  });

  it.each<[string, (h: Awaited<ReturnType<typeof setup>>) => Promise<unknown>]>([
    ['another setting of a worker', (h) => h.store.mutate('50', { effort: 'high', updatedBy: 'standing-rule:worker' }, { shiftPrevious: true })],
    ['the owner\'s own choice', (h) => h.store.mutate('50', { thinkingMode: 'low', updatedBy: 'telegram:77001' }, { shiftPrevious: true })],
  ])('what is written first stays: %s', async (_name, first) => {
    const h = await setup({ silent: true, live: true });
    await h.set({ effort: 'low' });
    const wrote = first(h); const late = h.set({ thinkingMode: 'high' });
    await wrote;
    expect((await late).ok).toBe(false);
    expect(h.audits.at(-1)).toMatchObject({ outcome: 'refused', standingRule: 'overtaken' });
    expect(h.store.resolve(50)?.thinkingMode).not.toBe('high');
  });
});

describe('a model the owner ordered away everywhere, with the real parts', () => {
  const order = (timestamp: string, unlisted = true) => ({ unlisted, live: true, extraRows: [{ messageId: 8, topicId: 5, text: ORDERED, timestamp, fromUser: true, telegramUserId: OWNER, forwarded: false, sessionName: null }] });
  const chosen = (h: Awaited<ReturnType<typeof setup>>) => h.store.mutate('50', { model: 'gpt-6.1-sol', updatedBy: 'api-token' }, { shiftPrevious: true });

  // Listed as a worker, a wrong mark would open the other settings and the engine.
  it.each([['not listed as a worker', true], ['also listed as a worker', false]] as const)('a choice older than the order moves, that opens no other setting, and one undo takes it back: %s', async (_name, unlisted) => {
    const h = await setup(order('2099-01-01T00:00:00.000Z', unlisted));
    await chosen(h);
    expect(await h.set({ model: 'gpt-6.2-sol' })).toMatchObject({ ok: true });
    expect(h.store.resolve(50)).toMatchObject({ framework: 'codex-cli', model: 'gpt-6.2-sol', updatedBy: 'ordered-model:5:8' });
    expect((await h.set({ effort: 'high' })).refusal?.reason).toBe('no-bound-operator');
    expect((await h.set({ thinkingMode: 'high' })).refusal?.reason).toBe('no-bound-operator');
    expect((await h.move()).refusal?.reason).toBe('no-bound-operator');
    expect(await h.undo()).toMatchObject({ ok: true });
    expect(h.store.resolve(50)?.model).toBe('gpt-6.1-sol');
  });

  it('a choice made after the order stays, also one with the general token', async () => {
    const h = await setup(order('2026-12-07T00:00:00.000Z'));
    await chosen(h);
    expect((await h.set({ model: 'gpt-6.2-sol' })).refusal?.reason).toBe('no-bound-operator');
    expect(h.audits.at(-1)).toMatchObject({ outcome: 'refused', standingRule: 'chosen-after-the-order' });
    expect(h.store.resolve(50)?.model).toBe('gpt-6.1-sol');
  });
});
