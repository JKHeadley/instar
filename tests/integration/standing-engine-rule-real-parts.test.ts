/**
 * The standing instruction to leave Codex, with the real message log, operator store, team list, profile store, account
 * choice and write surface. Only the running session, the account readings and the accepted text are made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ACCEPTED = 'invented instruction for this test';
const ORDERED = 'invented order for another model';
vi.mock('node:crypto', async (load) => {
  const real = await load<typeof import('node:crypto')>();
  const createHash = (...args: Parameters<typeof real.createHash>) => {
    const hash = real.createHash(...args); const update = hash.update.bind(hash); const digest = hash.digest.bind(hash); let text = '';
    return Object.assign(hash, {
      update: (data: string, enc?: 'utf8') => { text += String(data); update(data, enc as 'utf8'); return hash; },
      digest: (enc: 'hex') => (text === ACCEPTED ? '6f83451917e64d38563dfce849ae3987ec3592745405ab171b2845c329fdbe52' : text === ORDERED ? '2e3bfa4d2203dceadb5c3fc950cfd3c9e1b19a8d40417c7ef89dfa4d02d4c105' : digest(enc)),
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

async function setup(over: { silent?: boolean; live?: boolean; excluded?: string; accounts?: Account[]; extraRows?: Array<Record<string, unknown>>; unlisted?: boolean; standing?: string[] } = {}) {
  telegram = new TelegramAdapter({ token: 't', chatId: '-100123', pollIntervalMs: 100, ownerUserId: OWNER }, dir);
  const log = telegram.getLogPath();
  fs.mkdirSync(path.dirname(log), { recursive: true });
  const row = (topicId: number, messageId: number, more = {}) => ({ messageId, topicId, text: 'agent text', timestamp: '2026-12-08T00:00:00.000Z', fromUser: false, sessionName: null, ...more });
  const order = row(5, 7, { text: ACCEPTED, fromUser: true, telegramUserId: OWNER, forwarded: false });
  fs.writeFileSync(log, [order, ...(over.silent ? [] : [row(50, 51)]), ...(over.extraRows ?? [])].map((r) => JSON.stringify(r)).join('\n') + '\n');
  fs.writeFileSync(path.join(path.dirname(log), 'asp-classifications.jsonl'), [[7, ACCEPTED], [8, ORDERED]].map(([messageId, text]) => JSON.stringify({ messageId, topicId: 5, classification: 'human', bodyHash: createHash('sha256').update(String(text), 'utf8').digest('hex') }) + '\n').join(''));
  telegram.registerTopicSession(50, 'worker');

  const operators = new TopicOperatorStore(dir);
  bindFixtureOperator(operators, '5', String(OWNER));
  const store = new TopicProfileStore({ stateFilePath: path.join(dir, 'state', 'topic-profiles.json'), isDryRun: () => false });
  await store.mutate('50', { framework: 'codex-cli', updatedBy: 'system:dashboard-create' }, { shiftPrevious: false });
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
  const move = () => surface.applyWrite({ topicKey: 50, patch: { framework: 'claude-code' }, principal: { kind: 'token' }, origin: 'http' });
  const set = (patch: Parameters<typeof surface.applyWrite>[0]['patch']) => surface.applyWrite({ topicKey: 50, patch, principal: { kind: 'token' }, origin: 'http' });
  const undo = () => surface.undo({ topicKey: 50, principal: { kind: 'token' }, origin: 'http' });
  return { move, set, undo, store, operators, audits };
}

describe('the standing instruction with the real parts', () => {
  it('moves the worker and records whose word carried it', async () => {
    const h = await setup();
    expect(await h.move()).toMatchObject({ ok: true });
    expect(h.store.resolve(50)).toMatchObject({ framework: 'claude-code', updatedBy: 'standing-rule:5:7' });
  });

  it.each<[string, Parameters<typeof setup>[0] | (() => Parameters<typeof setup>[0])]>([
    ['a-person-wrote-there', { extraRows: [{ messageId: 52, topicId: 50, text: 'hello', timestamp: '2026-12-09T00:00:00.000Z', fromUser: true, sessionName: null }] }],
    ['codex-not-measured-full', () => ({ accounts: [account('codex-a', 'codex-cli', 99, { status: 'disabled' }), account('claude-a', 'claude-code', 20)] })],
    ['codex-not-measured-full', { excluded: 'codex-a' }],
    ['codex-not-measured-full', () => ({ accounts: [account('codex-a', 'codex-cli', null, { status: 'rate-limited' }), account('claude-a', 'claude-code', 20)] })],
    ['codex-not-measured-full', () => ({ accounts: [account('codex-a', 'codex-cli', 99, {}, '2026-01-01T00:00:00Z'), account('claude-a', 'claude-code', 20)] })],
    ['no-measured-room-at-the-destination', () => ({ accounts: [account('codex-a', 'codex-cli', 99), account('claude-a', 'claude-code', 20, {}, '2026-01-01T00:00:00Z')] })],
    ['codex-not-measured-full', () => ({ accounts: [account('codex-a', 'codex-cli', 99), account('codex-b', 'codex-cli', 10), account('claude-a', 'claude-code', 20)] })],
    ['codex-not-measured-full', () => ({ accounts: [account('codex-a', 'codex-cli', null), account('claude-a', 'claude-code', 20)] })],
    ['no-measured-room-at-the-destination', () => ({ accounts: [account('codex-a', 'codex-cli', 99), account('claude-a', 'claude-code', 99)] })],
    ['no-measured-room-at-the-destination', () => ({ accounts: [account('codex-a', 'codex-cli', 99), account('claude-a', 'claude-code', null)] })],
    ['no-standing-session', { standing: ['topic:51'] }],
  ])('stays refused: %s', async (reason, over) => {
    const h = await setup(typeof over === 'function' ? over() : over);
    expect((await h.move()).refusal?.reason).toBe('no-bound-operator');
    expect(h.audits.at(-1)).toMatchObject({ outcome: 'refused', standingRule: reason });
    expect(h.store.resolve(50)?.framework).toBe('codex-cli');
  });

  it.each([50, 5])('a person writes in conversation %i while the change waits for the lock: nothing is changed, and a new attempt reads anew', async (topicId) => {
    const h = await setup(); const write = vi.spyOn(h.store, 'mutate');
    let release = () => {}; let held = () => {};
    const holding = new Promise<void>((resolve) => { held = resolve; });
    const lock = h.store.withTopicLock('50', async () => { held(); await new Promise<void>((resolve) => { release = resolve; }); });
    await holding;
    const moving = h.move();
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    telegram.logInboundMessage({ messageId: 60, topicId, text: 'hello', timestamp: '2026-12-09T00:00:00.000Z' });
    release(); await lock;
    expect((await moving).ok).toBe(false);
    expect(h.audits.at(-1)).toMatchObject({ outcome: 'refused', standingRule: 'overtaken' });
    expect(h.store.resolve(50)?.framework).toBe('codex-cli');
    expect(h.operators.getBinding(50)).toBeNull();
    // In the worker's conversation it now counts as a person's; in the owner's own it changes nothing.
    expect((await h.move()).ok).toBe(topicId === 5);
  });

  it('a Codex account marked rate-limited counts by its reading', async () => {
    const claude = account('claude-a', 'claude-code', 20);
    const full = await setup({ accounts: [account('codex-a', 'codex-cli', 100, { status: 'rate-limited' }), claude] });
    expect((await full.move()).ok).toBe(true);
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
