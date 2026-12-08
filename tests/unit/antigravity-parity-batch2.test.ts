/**
 * Antigravity parity, batch 2 (G4): a profile change on an Antigravity topic.
 *
 * - A same-engine change (model, effort) with a known agy conversation is a
 *   resume, not "recent history only": the spawn already resumes it.
 * - A fresh respawn (an engine switch to or from Antigravity) sets the topic's agy
 *   entry aside, as Claude's and Codex's entries are parked, so a later switch
 *   back to Antigravity never resumes a stale conversation.
 * - An abandoned respawn (the kill failed) puts the entry back.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { classifyProfileChange, type ProfileSessionState } from '../../src/core/classifyProfileChange.js';
import { AgyTopicSessionStore, agyKeyOfProfileKey, type AgyTopicEntry } from '../../src/core/AgyTopicSessions.js';
import { TopicProfileStore } from '../../src/core/TopicProfileStore.js';
import { TopicProfileOrchestrator, type TopicProfileOrchestratorDeps } from '../../src/core/TopicProfileOrchestrator.js';
import type { ResolvedTopicProfile } from '../../src/core/TopicProfileResolver.js';
import type { IntelligenceFramework } from '../../src/core/intelligenceProviderFactory.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK } from '../../src/core/frameworkFacts.js';
import {
  drainAndDispose,
  makeOrchestratorDeps,
  newRecorder,
  trackStoreOperations,
  type OrchestratorRecorder,
} from '../helpers/topicProfileOrchestratorDeps.js';

const AGY = ANTIGRAVITY_CLI_FRAMEWORK;
const CONV = '0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0';

function liveState(over: Partial<ProfileSessionState> = {}): ProfileSessionState {
  return {
    exists: true,
    idle: 'confirmed-idle',
    autonomousActive: false,
    isProtected: false,
    claudeResumeReady: false,
    codexRolloutCaptured: false,
    inFlightSwapConfirmedRecently: false,
    thinkingOffOnResumeVerified: false,
    thinkingLevelResumeVerified: false,
    crossModelResumeVerified: false,
    claudeThinkingControlAvailable: false,
    ...over,
  };
}

const pin = (framework: string, model: string | null = null) =>
  ({ framework, model, modelTier: null, thinkingMode: null, effort: null, escalationOverride: null }) as never;

describe('classifyProfileChange on an Antigravity topic', () => {
  it('a model change with a known conversation is a none-loss resume', () => {
    const c = classifyProfileChange(pin(AGY, 'a'), pin(AGY, 'b'), liveState({ agyConversationKnown: true }));
    expect(c.swapMethod).toBe('resume');
    expect(c.expectedLoss).toBe('none');
    expect(c.freshRespawn).toBe(false);
  });

  it('without a known conversation it stays an honest fresh continuation', () => {
    for (const s of [liveState(), liveState({ agyConversationKnown: false })]) {
      const c = classifyProfileChange(pin(AGY, 'a'), pin(AGY, 'b'), s);
      expect(c.swapMethod).toBe('continuation');
      expect(c.expectedLoss).toBe('recent-only');
      expect(c.freshRespawn).toBe(true);
    }
  });

  it('an engine switch to or from Antigravity is still fresh, whatever the store holds', () => {
    for (const [a, b] of [[AGY, CLAUDE_CODE_FRAMEWORK], [CLAUDE_CODE_FRAMEWORK, AGY]]) {
      const c = classifyProfileChange(pin(a), pin(b), liveState({ agyConversationKnown: true }));
      expect(c.freshRespawn, `${a}->${b}`).toBe(true);
      expect(c.swapMethod).toBe('continuation');
    }
  });

  it('other engines are unchanged by the flag', () => {
    const c = classifyProfileChange(pin('gemini-cli', 'a'), pin('gemini-cli', 'b'), liveState({ agyConversationKnown: true }));
    expect(c.swapMethod).toBe('continuation');
  });
});

describe('AgyTopicSessionStore take / restore / hasConversation', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-b2-store-'));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' }));

  const entry = (logFile: string, conversationId: string | null): AgyTopicEntry => ({
    logFile, home: dir, accountId: null, sessionName: 's-7', conversationId, updatedAt: new Date(0).toISOString(),
  });

  it('take removes the entry but keeps its log; restore puts it back once', () => {
    const log = path.join(dir, 'run.log');
    fs.writeFileSync(log, 'x');
    const store = new AgyTopicSessionStore(dir);
    store.set('telegram:7', entry(log, CONV));
    expect(store.hasConversation('telegram:7')).toBe(true);

    const taken = store.take('telegram:7');
    expect(taken?.conversationId).toBe(CONV);
    expect(store.get('telegram:7')).toBeNull();
    expect(store.hasConversation('telegram:7')).toBe(false);
    expect(fs.existsSync(log)).toBe(true); // forget() would have swept it

    expect(store.restore('telegram:7', taken!)).toBe(true);
    expect(new AgyTopicSessionStore(dir).get('telegram:7')?.conversationId).toBe(CONV); // durable
  });

  it('restore never overwrites a newer spawn', () => {
    const store = new AgyTopicSessionStore(dir);
    store.set('telegram:7', entry('', CONV));
    const taken = store.take('telegram:7')!;
    store.set('telegram:7', entry('', null));
    expect(store.restore('telegram:7', taken)).toBe(false);
    expect(store.get('telegram:7')?.conversationId).toBeNull();
  });

  it('no id, a malformed id, or no readable log means no conversation; take of nothing is null', () => {
    const store = new AgyTopicSessionStore(dir);
    store.set('telegram:7', entry(path.join(dir, 'missing.log'), null));
    expect(store.hasConversation('telegram:7')).toBe(false);
    store.set('telegram:9', entry('', '../../escape'));
    expect(store.hasConversation('telegram:9')).toBe(false); // the spawn would not resume it either
    expect(store.take('telegram:8')).toBeNull();
  });

  it('profile keys map onto agy keys', () => {
    expect(agyKeyOfProfileKey('7')).toBe('telegram:7');
    expect(agyKeyOfProfileKey('slack:C1:2.3')).toBe('slack:C1:2.3');
    expect(agyKeyOfProfileKey('app:abc')).toBe('app:abc');
  });
});

describe('TopicProfileOrchestrator with an Antigravity store', () => {
  const OP = { updatedBy: 'telegram:111', origin: 'conversational' as const };
  let dir: string;
  let rec: OrchestratorRecorder;
  let agy: { known: boolean; entry: unknown | null; takes: string[]; restores: Array<[string, unknown]> };
  let kill: { ok: boolean };
  let orch: TopicProfileOrchestrator;
  let store: TopicProfileStore;
  let pendingStoreOperations: Set<Promise<unknown>>;
  const escalationHook: { fn: (() => void) | null } = { fn: null };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-b2-orch-'));
    rec = newRecorder();
    rec.sessions.set('7', 'sess-7');
    agy = { known: true, entry: { id: 'agy-entry' }, takes: [], restores: [] };
    kill = { ok: true };
    store = new TopicProfileStore({ stateFilePath: path.join(dir, 'topic-profiles.json') });
    pendingStoreOperations = trackStoreOperations(store);
    const resolveProfile = (k: string): ResolvedTopicProfile => {
      const p = store.resolve(k);
      return {
        framework: (p?.framework ?? CLAUDE_CODE_FRAMEWORK) as IntelligenceFramework,
        model: p?.model ?? undefined,
        modelTier: p?.modelTier ?? null,
        thinkingMode: p?.thinkingMode ?? undefined,
        escalationOverride: p?.escalationOverride ?? 'inherit',
        sources: { framework: 'test', model: 'test', thinkingMode: 'test' },
        notices: [],
      } as ResolvedTopicProfile;
    };
    const deps: TopicProfileOrchestratorDeps = {
      ...makeOrchestratorDeps({ store, resolveProfile, stateFilePath: path.join(dir, 'orch.json'), rec }),
      agyResume: {
        has: () => agy.known,
        take: (k) => { agy.takes.push(k); const e = agy.entry; agy.entry = null; return e; },
        restore: (k, t) => { agy.restores.push([k, t]); agy.entry = t; return true; },
      },
    };
    escalationHook.fn = null;
    deps.escalation = { ...deps.escalation, clearMarkerAndReleaseLease: () => { escalationHook.fn?.(); } };
    deps.sessions.killFresh = async (n) => { rec.kills.push(n); return kill.ok; };
    deps.sessions.killForResume = async (n) => { rec.kills.push(`resume:${n}`); return kill.ok; };
    orch = new TopicProfileOrchestrator(deps);
  });
  // A failed kill bumps the breaker count in a write nobody awaits; it lands a
  // temp file in `dir`. Wait for it before deleting, or the delete hits ENOTEMPTY.
  afterEach(async () => {
    await drainAndDispose(orch, pendingStoreOperations);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' });
  });

  async function until(cond: () => boolean): Promise<void> {
    const start = Date.now();
    while (!cond()) {
      if (Date.now() - start > 3000) throw new Error('timed out');
      await new Promise((r) => setTimeout(r, 10));
    }
  }
  const applied = () => rec.audits.filter((a) => a.type === 'respawn-applied').length;

  async function landOnAntigravity(): Promise<void> {
    await orch.requestProfileChange('7', { framework: AGY } as never, OP);
    await until(() => applied() === 1);
    agy.takes = [];
    agy.entry = { id: 'agy-entry' };
  }

  it('a model change on Antigravity resumes: resume kill, nothing set aside', async () => {
    await landOnAntigravity();
    await orch.requestProfileChange('7', { model: 'gemini-3-flash' } as never, OP);
    await until(() => applied() === 2);
    expect(rec.kills.at(-1)).toBe('resume:sess-7');
    expect(agy.takes).toEqual([]);
    expect(rec.spawns.at(-1)?.method).toBe('resume');
  });

  it('switching away from Antigravity sets its conversation aside before the fresh kill', async () => {
    await landOnAntigravity();
    await orch.requestProfileChange('7', { framework: CLAUDE_CODE_FRAMEWORK } as never, OP);
    await until(() => applied() === 2);
    expect(agy.takes).toEqual(['7']);
    expect(rec.kills.at(-1)).toBe('sess-7');
    expect(agy.restores).toEqual([]);
  });

  it('a failed kill on that switch puts the Antigravity conversation back', async () => {
    await landOnAntigravity();
    kill.ok = false;
    await orch.requestProfileChange('7', { framework: CLAUDE_CODE_FRAMEWORK } as never, OP);
    await until(() => rec.audits.some((a) => a.type === 'respawn-kill-failed'));
    expect(agy.takes).toEqual(['7']);
    expect(agy.restores).toEqual([['7', { id: 'agy-entry' }]]);
  });

  it('a conversation gone by kill time is disclosed as a fresh start, not promised', async () => {
    await landOnAntigravity();
    // Known when classified; gone by the pre-kill re-check (the marker clear runs just before it).
    escalationHook.fn = () => { agy.known = false; };
    await orch.requestProfileChange('7', { model: 'gemini-3-flash' } as never, OP);
    await until(() => rec.audits.some((a) => a.type === 'agy-resume-degraded'));
    await until(() => applied() === 2);
    expect(rec.kills.at(-1)).toBe('sess-7'); // fresh kill
  });
});
