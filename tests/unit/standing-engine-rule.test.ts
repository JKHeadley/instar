/**
 * The owner's standing instruction to leave Codex when its allowance runs out: when it carries a write, and everything
 * that stops it. The real sentence stands nowhere here; the one place that needs its fingerprint replaces the hash.
 */
import { describe, expect, it, vi } from 'vitest';
import type { StandingEngineRuleDeps, StandingRuleLog } from '../../src/core/standingEngineRule.js';

const ACCEPTED = 'invented instruction for this test';
const FINGERPRINTS: Record<string, string> = {
  [ACCEPTED]: '6f83451917e64d38563dfce849ae3987ec3592745405ab171b2845c329fdbe52',
  'invented order, first model': '2e3bfa4d2203dceadb5c3fc950cfd3c9e1b19a8d40417c7ef89dfa4d02d4c105',
  'invented order, second model': '5928ee0dcd732322c4a507d32f6d3f4ab5e7b6b8c2ed0c3e858a0079a658c5e0',
};
vi.mock('node:crypto', async (load) => {
  const real = await load<typeof import('node:crypto')>();
  return { ...real, createHash: () => { let t = ''; const h = { update: (s: string) => { t += s; return h; }, digest: () => FINGERPRINTS[t] ?? `other:${t}` }; return h; } };
});
const { orderedModelAllows, standingEngineRuleAllows } = await import('../../src/core/standingEngineRule.js');

const WORKER = 42;
const row = (over: Record<string, unknown> = {}) => ({ messageId: 7, topicId: 5, text: `${ACCEPTED}\n`, timestamp: '2026-01-02T00:00:00Z', fromUser: true, telegramUserId: 9, forwarded: false, authorship: 'human', ...over });
const log = (over: Partial<StandingRuleLog> = {}): StandingRuleLog => ({ instruction: row(), rows: 3, others: 0, reachesBack: true, ...over });
const profile = (over: Partial<ReturnType<StandingEngineRuleDeps['profile']>> = {}) => ({ revision: 'r1', waiting: false, model: null, chosenAt: null, ...over });
function deps(over: Partial<StandingEngineRuleDeps> = {}): StandingEngineRuleDeps {
  return {
    rule: () => ({ topicId: 5, messageId: 7, workerTopics: [WORKER] }),
    ownerUid: () => '9', verifiedOperatorUid: (t) => (t === 5 ? '9' : null), hasBinding: () => false, confined: () => false,
    runsStandingSession: () => true, profile: () => profile(), orderedModels: () => undefined, engine: () => ({ framework: 'codex-cli', setBy: 'system:dashboard-create' }),
    codexFull: () => true, claudeHasRoom: () => true, readLog: async () => log(), logVersion: () => 1, ...over,
  };
}
const ask = (over: Partial<StandingEngineRuleDeps> = {}, patch: Record<string, unknown> = { framework: 'claude-code' }, key = String(WORKER)) => standingEngineRuleAllows(key, patch, deps(over));

describe('the standing instruction to leave Codex', () => {
  it('carries the move of a named worker when Codex is full and Claude has room, and names its source', async () => {
    expect(await ask()).toMatchObject({ ok: true, authorizedBy: 'standing-rule:5:7' });
    expect(await ask({}, { framework: 'claude-code', model: 'claude-opus-5-6' })).toMatchObject({ ok: true });
  });

  it.each<[string, Partial<StandingEngineRuleDeps>]>([
    ['no-standing-rule', { rule: () => undefined }],
    ['rule-unreadable', { rule: () => ({ topicId: 5, workerTopics: [WORKER] }) }],
    ['not-a-worker-conversation', { rule: () => ({ topicId: 5, messageId: 7, workerTopics: [] }) }],
    ['not-on-codex', { engine: () => ({ framework: 'claude-code', setBy: 'system:dashboard-create' }) }],
    ['engine-was-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'telegram:9' }) }],
    ['engine-was-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'api-token' }) }],
    ['engine-was-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: null }) }],
    ['codex-not-measured-full', { codexFull: () => false }],
    ['no-measured-room-at-the-destination', { claudeHasRoom: () => false }],
    ['someone-elses-or-unknown', { hasBinding: () => true }],
    ['someone-elses-or-unknown', { confined: (t) => (t === WORKER ? null : false) }],
    ['no-standing-session', { runsStandingSession: () => false }],
    ['instruction-not-in-the-owners-conversation', { ownerUid: () => null }],
    ['instruction-not-in-the-owners-conversation', { verifiedOperatorUid: () => '8' }],
    ['instruction-not-in-the-owners-conversation', { confined: (t) => t === 5 }],
    ['instruction-not-found', { readLog: async () => log({ instruction: null }) }],
    ['instruction-not-found', { readLog: async () => log({ instruction: row({ telegramUserId: 8 }) }) }],
    ['instruction-not-found', { readLog: async () => log({ instruction: row({ forwarded: true }) }) }],
    ['instruction-not-found', { readLog: async () => log({ instruction: row({ authorship: 'UNRESOLVED' }) }) }],
    ['not-that-instruction', { readLog: async () => log({ instruction: row({ text: `${ACCEPTED}, or not` }) }) }],
    ['log-incomplete', { readLog: async () => log({ reachesBack: false }) }],
    ['log-incomplete', { readLog: async () => log({ rows: 0 }) }],
    ['a-person-wrote-there', { readLog: async () => log({ others: 1 }) }],
    ['unreadable: disk', { readLog: async () => { throw new Error('disk'); } }],
  ])('refuses: %s', async (reason, over) => {
    expect(await ask(over)).toEqual({ ok: false, reason });
  });

  it('carries nothing but the move to Claude: no way back, no other engine, no other field', async () => {
    for (const patch of [{ framework: 'codex-cli' }, { framework: 'antigravity-cli' }, { framework: 'claude-code', effort: 'high' }, { framework: null }]) {
      expect(await ask({}, patch)).toEqual({ ok: false, reason: 'not-a-move-off-codex' });
    }
  });

  it('a message that arrives while the log is being read ends the permission too', async () => {
    let version = 1;
    const v = await ask({ logVersion: () => version, readLog: async () => { version = 2; return log(); } });
    if (!v.ok) throw new Error(v.reason);
    expect(v.stillHolds()).toBe(false);
  });

  it('what arrives after the read ends the permission: a choice, an operator, a changed or removed setting, room on Codex, a message', async () => {
    const rule = { topicId: 5, messageId: 7, workerTopics: [WORKER] };
    const later: Array<(s: { deps: StandingEngineRuleDeps }) => void> = [
      (s) => { s.deps.engine = () => ({ framework: 'codex-cli', setBy: 'telegram:9' }); },
      (s) => { s.deps.hasBinding = () => true; },
      (s) => { s.deps.rule = () => undefined; },
      (s) => { s.deps.rule = () => ({ ...rule, messageId: 8 }); },
      (s) => { s.deps.codexFull = () => false; },
      (s) => { s.deps.logVersion = (t) => (t === WORKER ? 2 : 1); },
      (s) => { s.deps.logVersion = (t) => (t === 5 ? 2 : 1); },
    ];
    for (const arrive of later) {
      const s = { deps: deps() };
      const v = await standingEngineRuleAllows(String(WORKER), { framework: 'claude-code' }, s.deps);
      if (!v.ok) throw new Error(v.reason);
      expect(v.stillHolds()).toBe(true);
      arrive(s);
      expect(v.stillHolds()).toBe(false);
    }
  });
});

describe('model, thinking mode and effort of a worker conversation', () => {
  const quiet = { readLog: async () => log({ instruction: null, rows: 0 }), codexFull: () => false, claudeHasRoom: () => false, ownerUid: () => null };
  const DEEPER = { thinkingMode: 'high' };

  it('may be set by an agent on the engine the conversation has, also when nothing was ever posted there', async () => {
    for (const patch of [DEEPER, { model: 'gpt-6.2-sol' }, { model: 'gpt-6.2-sol', thinkingMode: 'high', effort: 'high' }]) {
      expect(await ask(quiet, patch)).toMatchObject({ ok: true, authorizedBy: 'standing-rule:worker' });
    }
    expect(await ask({ ...quiet, engine: () => ({ framework: 'claude-code', setBy: 'standing-rule:5:7' }) }, DEEPER)).toMatchObject({ ok: true });
  });

  it('a changed setting does not keep the conversation from leaving Codex later', async () => {
    expect(await ask({ engine: () => ({ framework: 'codex-cli', setBy: 'standing-rule:worker' }) })).toMatchObject({ ok: true, authorizedBy: 'standing-rule:5:7' });
  });

  it.each<[string, Partial<StandingEngineRuleDeps>]>([
    ['not-a-worker-conversation', { rule: () => ({ topicId: 5, messageId: 7, workerTopics: [] }) }],
    ['not-on-a-covered-engine', { engine: () => ({ framework: 'antigravity-cli', setBy: 'system:dashboard-create' }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'telegram:9' }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'api-token' }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: null }) }],
    ['another-setting-is-waiting', { profile: () => profile({ waiting: true }) }],
    ['someone-elses-or-unknown', { hasBinding: () => true }],
    ['someone-elses-or-unknown', { confined: () => true }],
    ['someone-elses-or-unknown', { confined: () => null }],
    ['no-standing-session', { runsStandingSession: () => false }],
    ['log-incomplete', { readLog: async () => log({ rows: 0, reachesBack: false }) }],
    ['a-person-wrote-there', { readLog: async () => log({ others: 1 }) }],
  ])('stays refused: %s', async (reason, over) => {
    expect(await ask({ ...quiet, ...over }, DEEPER)).toEqual({ ok: false, reason });
  });

  it('carries no other field, no reset, and no engine beside it', async () => {
    for (const patch of [{}, { thinkingMode: null }, { modelTier: 'high' }, { thinkingMode: 'high', messageOriginDisplay: 'x' }, { framework: 'codex-cli', model: 'gpt-6.2-sol' }]) {
      expect(await ask(quiet, patch)).toEqual({ ok: false, reason: 'not-a-move-off-codex' });
    }
  });
});

describe('a model the owner ordered away in every conversation', () => {
  const OLDER = '2026-01-01T00:00:00Z'; // one day before the order
  const places = { 'gpt-6.1-sol': { topicId: 5, messageId: 7 }, 'claude-fable-5-2': { topicId: 5, messageId: 7 } };
  const sol: Partial<StandingEngineRuleDeps> = {
    rule: () => undefined, orderedModels: () => places, codexFull: () => false, claudeHasRoom: () => false,
    engine: () => ({ framework: 'codex-cli', setBy: 'api-token' }), profile: () => profile({ model: 'gpt-6.1-sol', chosenAt: OLDER }),
    readLog: async () => log({ instruction: row({ text: 'invented order, first model' }) }),
  };
  const change = (over: Partial<StandingEngineRuleDeps> = {}, patch: Record<string, unknown> = { model: 'gpt-6.2-sol' }) => {
    expect(typeof orderedModelAllows).toBe('function');
    return orderedModelAllows(String(WORKER), patch, deps({ ...sol, ...over }));
  };

  it('the older choice moves to the ordered model, on its engine, under a mark that is not the standing rule\'s', async () => {
    expect(await change()).toMatchObject({ ok: true, authorizedBy: 'ordered-model:5:7' });
    expect(await change({
      engine: () => ({ framework: 'claude-code', setBy: 'system:dashboard-create' }), profile: () => profile({ model: 'claude-fable-5-2', chosenAt: OLDER }),
      readLog: async () => log({ instruction: row({ text: 'invented order, second model' }) }),
    }, { model: 'claude-opus-5-6' })).toMatchObject({ ok: true });
  });

  it.each<[string, Partial<StandingEngineRuleDeps>]>([
    ['not-an-ordered-model', { profile: () => profile({ model: 'gpt-6-sol', chosenAt: OLDER }) }],
    ['not-an-ordered-model', { profile: () => profile({ model: 'claude-fable-5-1', chosenAt: OLDER }) }],
    ['not-an-ordered-model', { orderedModels: () => undefined }],
    ['order-unreadable', { orderedModels: () => ({ 'gpt-6.1-sol': { topicId: 5 } }) }],
    ['not-on-that-engine', { engine: () => ({ framework: 'claude-code', setBy: 'api-token' }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'telegram:9' }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: null }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'claude-code', setBy: 'api-token' }), profile: () => profile({ model: 'claude-fable-5-2', chosenAt: OLDER }) }],
    ['another-setting-is-waiting', { profile: () => profile({ model: 'gpt-6.1-sol', chosenAt: OLDER, waiting: true }) }],
    ['someone-elses-or-unknown', { hasBinding: () => true }],
    ['someone-elses-or-unknown', { confined: (t) => (t === WORKER ? null : false) }],
    ['no-standing-session', { runsStandingSession: () => false }],
    ['instruction-not-in-the-owners-conversation', { verifiedOperatorUid: () => '8' }],
    ['instruction-not-found', { readLog: async () => log({ instruction: row({ forwarded: true, text: 'invented order, first model' }) }) }],
    ['not-that-instruction', { readLog: async () => log({ instruction: row({ text: 'invented order, second model' }) }) }],
    ['chosen-after-the-order', { profile: () => profile({ model: 'gpt-6.1-sol', chosenAt: '2026-01-03T00:00:00Z' }) }],
    ['chosen-after-the-order', { profile: () => profile({ model: 'gpt-6.1-sol', chosenAt: null }) }],
    ['log-incomplete', { readLog: async () => log({ instruction: row({ text: 'invented order, first model' }), reachesBack: false }) }],
    ['a-person-wrote-there', { readLog: async () => log({ instruction: row({ text: 'invented order, first model' }), others: 1 }) }],
  ])('an ordered model stays refused: %s', async (reason, over) => {
    const fable = over.profile?.(WORKER).model === 'claude-fable-5-2';
    expect(await change(over, { model: fable ? 'claude-opus-5-6' : 'gpt-6.2-sol' })).toEqual({ ok: false, reason });
  });

  it('carries that one model alone: no other one, no second field, no reset', async () => {
    for (const patch of [{ model: 'gpt-6-sol' }, { model: 'gpt-6.3-astra' }, { model: null }, { model: 'gpt-6.2-sol', effort: 'high' }, { model: 'gpt-6.2-sol', framework: 'codex-cli' }]) {
      expect(await change({}, patch)).toEqual({ ok: false, reason: 'not-an-ordered-model' });
    }
  });

  it('what arrives after the read ends this permission too: a message on either side, another choice, another owner, a removed setting', async () => {
    const later: Array<(d: StandingEngineRuleDeps) => void> = [
      (d) => { d.logVersion = (t) => (t === WORKER ? 2 : 1); },
      (d) => { d.logVersion = (t) => (t === 5 ? 2 : 1); },
      (d) => { d.profile = () => profile({ revision: 'r2', model: 'gpt-6.1-sol', chosenAt: OLDER }); },
      (d) => { d.verifiedOperatorUid = () => null; },
      (d) => { d.orderedModels = () => undefined; },
    ];
    expect(typeof orderedModelAllows).toBe('function');
    for (const arrive of later) {
      const d = deps(sol);
      const v = await orderedModelAllows(String(WORKER), { model: 'gpt-6.2-sol' }, d);
      if (!v.ok) throw new Error(v.reason);
      expect(v.stillHolds()).toBe(true);
      arrive(d);
      expect(v.stillHolds()).toBe(false);
    }
  });
});
