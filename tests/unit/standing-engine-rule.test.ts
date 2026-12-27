/**
 * The owner's standing instruction to leave Codex when its allowance runs out: when it carries a write, and everything
 * that stops it. The real sentence stands nowhere here; the one place that needs its fingerprint replaces the hash.
 */
import { describe, expect, it, vi } from 'vitest';
import type { StandingEngineRuleDeps, StandingRuleLog } from '../../src/core/standingEngineRule.js';

const ACCEPTED = 'invented instruction for this test';
vi.mock('node:crypto', async (load) => {
  const real = await load<typeof import('node:crypto')>();
  return { ...real, createHash: () => { let t = ''; const h = { update: (s: string) => { t += s; return h; }, digest: () => (t === ACCEPTED ? '6f83451917e64d38563dfce849ae3987ec3592745405ab171b2845c329fdbe52' : `other:${t}`) }; return h; } };
});
const { standingEngineRuleAllows } = await import('../../src/core/standingEngineRule.js');

const WORKER = 42;
const row = (over: Record<string, unknown> = {}) => ({ messageId: 7, topicId: 5, text: `${ACCEPTED}\n`, timestamp: '2026-01-02T00:00:00Z', fromUser: true, telegramUserId: 9, forwarded: false, authorship: 'human', ...over });
const log = (over: Partial<StandingRuleLog> = {}): StandingRuleLog => ({ instruction: row(), rows: 3, others: 0, reachesBack: true, ...over });
function deps(over: Partial<StandingEngineRuleDeps> = {}): StandingEngineRuleDeps {
  return {
    rule: () => ({ topicId: 5, messageId: 7, workerTopics: [WORKER] }),
    ownerUid: () => '9', verifiedOperatorUid: (t) => (t === 5 ? '9' : null), hasBinding: () => false, confined: () => false,
    runsStandingSession: () => true, engine: () => ({ framework: 'codex-cli', setBy: 'system:dashboard-create' }),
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
    for (const patch of [{ framework: 'codex-cli' }, { framework: 'antigravity-cli' }, { model: 'claude-opus-5-6' }, { framework: 'claude-code', effort: 'high' }, { framework: null }]) {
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
