/**
 * What an agent may set in a conversation in which only the agent writes, and everything that stops it. No sentence an
 * owner wrote stands here; the one place that needs a fingerprint replaces the hash.
 */
import { describe, expect, it, vi } from 'vitest';
import type { StandingEngineRuleDeps, StandingRuleLog } from '../../src/core/standingEngineRule.js';

const FINGERPRINTS: Record<string, string> = {
  'invented order, first model': '2e3bfa4d2203dceadb5c3fc950cfd3c9e1b19a8d40417c7ef89dfa4d02d4c105',
  'invented order, second model': '5928ee0dcd732322c4a507d32f6d3f4ab5e7b6b8c2ed0c3e858a0079a658c5e0',
};
vi.mock('node:crypto', async (load) => {
  const real = await load<typeof import('node:crypto')>();
  return { ...real, createHash: () => { let t = ''; const h = { update: (s: string) => { t += s; return h; }, digest: () => FINGERPRINTS[t] ?? `other:${t}` }; return h; } };
});
const { orderedModelAllows, standingEngineRuleAllows } = await import('../../src/core/standingEngineRule.js');

const WORKER = 42;
const row = (over: Record<string, unknown> = {}) => ({ messageId: 7, topicId: 5, text: 'invented words', timestamp: '2026-01-02T00:00:00Z', fromUser: true, telegramUserId: 9, forwarded: false, authorship: 'human', ...over });
const log = (over: Partial<StandingRuleLog> = {}): StandingRuleLog => ({ instruction: null, rows: 3, others: over.people?.length ?? 0, people: [], answered: true, reachesBack: true, ...over });
const profile = (over: Partial<ReturnType<StandingEngineRuleDeps['profile']>> = {}) => ({ revision: 'r1', waiting: false, model: null, chosenAt: null, ...over });
function deps(over: Partial<StandingEngineRuleDeps> = {}): StandingEngineRuleDeps {
  return {
    rule: () => ({ topicId: 5, messageId: 7, workerTopics: [WORKER] }),
    ownerUid: () => '9', verifiedOperatorUid: (t) => (t === 5 ? '9' : null), hasBinding: () => false, boundToOwner: () => false, confined: () => false,
    runsStandingSession: () => true, profile: () => profile(), orderedModels: () => undefined, engine: () => ({ framework: 'codex-cli', setBy: 'system:dashboard-create', untouched: false }),
    hasRoom: () => true, readLog: async () => log(), logVersion: () => 1, ...over,
  };
}
const ask = (over: Partial<StandingEngineRuleDeps> = {}, patch: Record<string, unknown> = { framework: 'claude-code' }, key = String(WORKER)) => standingEngineRuleAllows(key, patch, deps(over));

const TO_CODEX = { framework: 'codex-cli' };
const onClaude = (setBy: string | null = 'system:dashboard-create'): Partial<StandingEngineRuleDeps> => ({ engine: () => ({ framework: 'claude-code', setBy, untouched: setBy === null }) });

describe('the engine of a conversation without an operator', () => {
  it('of a worker may be changed by an agent in either direction, with a model, also back after an earlier change', async () => {
    const by = { ok: true, authorizedBy: 'standing-rule:worker' };
    expect(await ask()).toMatchObject(by);
    expect(await ask({}, { framework: 'claude-code', model: 'claude-opus-5-6' })).toMatchObject(by);
    expect(await ask(onClaude(), TO_CODEX)).toMatchObject(by);
    expect(await ask(onClaude('standing-rule:worker'), { ...TO_CODEX, model: 'gpt-6.2-sol' })).toMatchObject(by);
    expect(await ask(onClaude('standing-rule:5:7'), TO_CODEX)).toMatchObject(by);
  });

  it('needs no list and no standing session when nobody ever set it, also where only the owner wrote', async () => {
    const free: Partial<StandingEngineRuleDeps> = { ...onClaude(null), rule: () => undefined, runsStandingSession: () => false };
    expect(await ask(free, TO_CODEX)).toMatchObject({ ok: true, authorizedBy: 'standing-rule:worker' });
    expect(await ask({ ...free, hasBinding: () => true, boundToOwner: () => true, readLog: async () => log({ people: [row({ authorship: undefined, forwarded: undefined })] }) }, TO_CODEX)).toMatchObject({ ok: true });
  });

  it.each<[string, Partial<StandingRuleLog>]>([
    ['a-message-waits-for-an-answer', { people: [row()], answered: false }],
    ['a-person-wrote-there', { people: [row(), row({ telegramUserId: 8 })] }],
    ['a-person-wrote-there', { people: [row({ telegramUserId: undefined })] }],
    ['a-person-wrote-there', { people: [row({ teamPhone: true })] }],
    ['a-person-wrote-there', { people: [row({ rowOrigin: 'relay' })] }],
  ])('looks at who wrote: %s', async (reason, over) => {
    expect(await ask({ ...onClaude(null), readLog: async () => log(over) }, TO_CODEX)).toEqual({ ok: false, reason });
  });

  it('a model alone, or with the engine it already has, meets the same conditions, room for that model included', async () => {
    const asked: unknown[] = [];
    const free: Partial<StandingEngineRuleDeps> = { ...onClaude(null), rule: () => undefined, hasRoom: (framework, model) => { asked.push([framework, model]); return true; } };
    const model = 'claude-opus-5-6';
    for (const patch of [{ model }, { framework: 'claude-code', model }]) {
      expect(await ask(free, patch)).toMatchObject({ ok: true, authorizedBy: 'standing-rule:worker' });
      expect(await ask({ ...free, engine: onClaude('telegram:9').engine }, patch)).toEqual({ ok: false, reason: 'engine-was-chosen-or-unknown' });
      expect(await ask({ ...free, hasRoom: () => false }, patch)).toEqual({ ok: false, reason: 'no-measured-room-at-the-destination' });
    }
    expect(asked).toEqual([['claude-code', model], ['claude-code', model]]);
    for (const patch of [{ model, effort: 'high' }, { thinkingMode: 'high' }]) expect(await ask(free, patch)).toEqual({ ok: false, reason: 'no-standing-rule' });
  });

  it('the mark of the creation counts only for a listed worker', async () => {
    expect(await ask({ rule: () => undefined })).toEqual({ ok: false, reason: 'engine-was-chosen-or-unknown' });
  });

  it('asks for room on the engine it goes to, with the model it gets there', async () => {
    const asked: unknown[] = [];
    const hasRoom: StandingEngineRuleDeps['hasRoom'] = (framework, model) => { asked.push([framework, model]); return framework === 'claude-code'; };
    expect(await ask({ ...onClaude(), hasRoom }, { ...TO_CODEX, model: 'gpt-6.2-sol' })).toEqual({ ok: false, reason: 'no-measured-room-at-the-destination' });
    expect(await ask({ hasRoom })).toMatchObject({ ok: true });
    expect(asked).toEqual([['codex-cli', 'gpt-6.2-sol'], ['claude-code', null]]);
  });

  it.each<[string, Partial<StandingEngineRuleDeps>]>([
    ['rule-unreadable', { rule: () => ({ topicId: 5, workerTopics: [WORKER] }) }],
    ['engine-was-chosen-or-unknown', { rule: () => ({ topicId: 5, messageId: 7, workerTopics: [] }) }],
    ['not-on-a-covered-engine', { engine: () => ({ framework: 'antigravity-cli', setBy: 'system:dashboard-create', untouched: false }) }],
    ['engine-was-chosen-or-unknown', { engine: () => ({ framework: 'ENGINE', setBy: 'telegram:9', untouched: false }) }],
    ['engine-was-chosen-or-unknown', { engine: () => ({ framework: 'ENGINE', setBy: 'api-token', untouched: false }) }],
    ['engine-was-chosen-or-unknown', { engine: () => ({ framework: 'ENGINE', setBy: null, untouched: false }) }],
    ['another-setting-is-waiting', { profile: () => profile({ waiting: true }) }],
    ['no-measured-room-at-the-destination', { hasRoom: () => false }],
    ['someone-elses-or-unknown', { hasBinding: () => true }],
    ['someone-elses-or-unknown', { confined: (t) => (t === WORKER ? null : false) }],
    ['log-incomplete', { readLog: async () => log({ reachesBack: false }) }],
    ['log-incomplete', { readLog: async () => log({ rows: 0 }) }],
    ['a-person-wrote-there', { readLog: async () => log({ people: [row({ telegramUserId: 8 })] }) }],
    ['unreadable: disk', { readLog: async () => { throw new Error('disk'); } }],
  ])('refuses in both directions: %s', async (reason, over) => {
    for (const [from, to] of [['codex-cli', 'claude-code'], ['claude-code', 'codex-cli']] as const) {
      const at = over.engine?.(WORKER) ?? { framework: from, setBy: 'system:dashboard-create', untouched: false };
      const engine = () => ({ ...at, framework: at.framework === 'ENGINE' ? from : at.framework });
      expect(await ask({ ...over, engine }, { framework: to })).toEqual({ ok: false, reason });
    }
  });

  it('carries no other engine, no other field beside it, and no change to the engine it has', async () => {
    for (const patch of [{ framework: 'antigravity-cli' }, { framework: 'claude-code', effort: 'high' }, { framework: null }]) {
      expect(await ask({}, patch)).toEqual({ ok: false, reason: 'not-a-covered-change' });
    }
    expect(await ask({}, TO_CODEX)).toEqual({ ok: false, reason: 'already-on-that-engine' });
  });

  it('a message that arrives while the log is being read ends the permission too', async () => {
    let version = 1;
    const v = await ask({ logVersion: () => version, readLog: async () => { version = 2; return log(); } });
    if (!v.ok) throw new Error(v.reason);
    expect(v.stillHolds()).toBe(false);
  });

  it('what arrives after the read ends the permission: a choice, an operator, a changed or removed setting, no room any more, a message', async () => {
    const rule = { topicId: 5, messageId: 7, workerTopics: [WORKER] };
    const later: Array<(s: { deps: StandingEngineRuleDeps }) => void> = [
      (s) => { s.deps.engine = () => ({ framework: 'codex-cli', setBy: 'telegram:9', untouched: false }); },
      (s) => { s.deps.hasBinding = () => true; },
      (s) => { s.deps.rule = () => undefined; },
      (s) => { s.deps.rule = () => ({ ...rule, messageId: 8 }); },
      (s) => { s.deps.hasRoom = () => false; },
      (s) => { s.deps.profile = () => profile({ revision: 'r2' }); },
      (s) => { s.deps.logVersion = (t) => (t === WORKER ? 2 : 1); },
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
  const quiet = { readLog: async () => log({ instruction: null, rows: 0 }), hasRoom: () => false, ownerUid: () => null };
  const DEEPER = { thinkingMode: 'high' };

  it('may be set by an agent on the engine the conversation has, also when nothing was ever posted there', async () => {
    for (const patch of [DEEPER, { model: 'gpt-6.2-sol' }, { model: 'gpt-6.2-sol', thinkingMode: 'high', effort: 'high' }]) {
      expect(await ask(quiet, patch)).toMatchObject({ ok: true, authorizedBy: 'standing-rule:worker' });
    }
    expect(await ask({ ...quiet, engine: () => ({ framework: 'claude-code', setBy: 'standing-rule:5:7', untouched: false }) }, DEEPER)).toMatchObject({ ok: true });
  });

  it.each<[string, Partial<StandingEngineRuleDeps>]>([
    ['no-standing-rule', { rule: () => undefined }],
    ['not-a-worker-conversation', { rule: () => ({ topicId: 5, messageId: 7, workerTopics: [] }) }],
    ['not-on-a-covered-engine', { engine: () => ({ framework: 'antigravity-cli', setBy: 'system:dashboard-create', untouched: false }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'telegram:9', untouched: false }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'api-token', untouched: false }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: null, untouched: false }) }],
    ['another-setting-is-waiting', { profile: () => profile({ waiting: true }) }],
    ['someone-elses-or-unknown', { hasBinding: () => true }],
    ['someone-elses-or-unknown', { confined: () => true }],
    ['someone-elses-or-unknown', { confined: () => null }],
    ['no-standing-session', { runsStandingSession: () => false }],
    ['log-incomplete', { readLog: async () => log({ rows: 0, reachesBack: false }) }],
    ['a-person-wrote-there', { readLog: async () => log({ people: [row({ telegramUserId: 8 })] }) }],
  ])('stays refused: %s', async (reason, over) => {
    expect(await ask({ ...quiet, ...over }, DEEPER)).toEqual({ ok: false, reason });
  });

  it('carries no other field and no reset', async () => {
    for (const patch of [{}, { thinkingMode: null }, { modelTier: 'high' }, { thinkingMode: 'high', messageOriginDisplay: 'x' }]) {
      expect(await ask(quiet, patch)).toEqual({ ok: false, reason: 'not-a-covered-change' });
    }
  });
});

describe('a model the owner ordered away in every conversation', () => {
  const OLDER = '2026-01-01T00:00:00Z'; // one day before the order
  const places = { 'gpt-6.1-sol': { topicId: 5, messageId: 7 }, 'claude-fable-5-2': { topicId: 5, messageId: 7 } };
  const sol: Partial<StandingEngineRuleDeps> = {
    rule: () => undefined, orderedModels: () => places, hasRoom: () => false,
    engine: () => ({ framework: 'codex-cli', setBy: 'api-token', untouched: false }), profile: () => profile({ model: 'gpt-6.1-sol', chosenAt: OLDER }),
    readLog: async () => log({ instruction: row({ text: 'invented order, first model' }) }),
  };
  const change = (over: Partial<StandingEngineRuleDeps> = {}, patch: Record<string, unknown> = { model: 'gpt-6.2-sol' }) => {
    expect(typeof orderedModelAllows).toBe('function');
    return orderedModelAllows(String(WORKER), patch, deps({ ...sol, ...over }));
  };

  it('the older choice moves to the ordered model, on its engine, under a mark that is not the standing rule\'s', async () => {
    expect(await change()).toMatchObject({ ok: true, authorizedBy: 'ordered-model:5:7' });
    expect(await change({
      engine: () => ({ framework: 'claude-code', setBy: 'system:dashboard-create', untouched: false }), profile: () => profile({ model: 'claude-fable-5-2', chosenAt: OLDER }),
      readLog: async () => log({ instruction: row({ text: 'invented order, second model' }) }),
    }, { model: 'claude-opus-5-6' })).toMatchObject({ ok: true });
  });

  it.each<[string, Partial<StandingEngineRuleDeps>]>([
    ['not-an-ordered-model', { profile: () => profile({ model: 'gpt-6-sol', chosenAt: OLDER }) }],
    ['not-an-ordered-model', { profile: () => profile({ model: 'claude-fable-5-1', chosenAt: OLDER }) }],
    ['not-an-ordered-model', { orderedModels: () => undefined }],
    ['order-unreadable', { orderedModels: () => ({ 'gpt-6.1-sol': { topicId: 5 } }) }],
    ['not-on-that-engine', { engine: () => ({ framework: 'claude-code', setBy: 'api-token', untouched: false }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: 'telegram:9', untouched: false }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'codex-cli', setBy: null, untouched: false }) }],
    ['settings-were-chosen-or-unknown', { engine: () => ({ framework: 'claude-code', setBy: 'api-token', untouched: false }), profile: () => profile({ model: 'claude-fable-5-2', chosenAt: OLDER }) }],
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
    ['a-person-wrote-there', { readLog: async () => log({ instruction: row({ text: 'invented order, first model' }), people: [row({ telegramUserId: 8 })] }) }],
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
