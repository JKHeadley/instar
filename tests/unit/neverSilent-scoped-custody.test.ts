import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { NeverSilentStore, type ConversationPlatform } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import { NeverSilentWatcher, SCOPED_CUSTODY_BATCH_LIMIT, type NeverSilentConfig,
  type NeverSilentDeps, type ScopedCustodyConsumer } from '../../src/monitoring/neverSilent/NeverSilentWatcher.js';
import { buildNeverSilent, type NeverSilentWiringInput } from '../../src/monitoring/neverSilent/neverSilentWiring.js';
import { PendingInboundStore, canonicalScopedInboundMessageId } from '../../src/core/PendingInboundStore.js';
import { ScopedRuntimeCustody, type ScopedRuntimeCustodyDeps } from '../../src/core/ScopedRuntimeCustody.js';

const roots: string[] = [];
const canonicalStores: PendingInboundStore[] = [];
function temporaryRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'never-silent-custody-'));
  roots.push(root); return root;
}
function config(enabled = true): NeverSilentConfig {
  return { enabled, judge: false, actions: true, frameworkFallback: true, confidenceFloor: 0.8, noticeAfterMs: 1000 };
}
function consumer(classification: 'managed' | 'unmanaged' | 'unavailable' = 'managed'): ScopedCustodyConsumer {
  return { enabled: () => true, classify: () => classification,
    runDue: vi.fn(async () => ({ scanned: 1, more: false, outcomes: [{ caseId: 'original-input', disposition: 'ambiguous' as const }] })) };
}
function watcher(port: ScopedCustodyConsumer, enabled = true, now: () => number = () => 10_000) {
  const store = new NeverSilentStore(temporaryRoot(), now);
  const deps: NeverSilentDeps = {
    store, config: () => config(enabled), scopedCustody: port, judge: null,
    resolveSession: () => null, capturePane: () => null, authStatus: async () => null,
    accountFacts: () => null, healthyByFramework: () => ({}), sameEngineHealthy: () => false,
    fallbackEngine: () => null, hints: () => [], isPinned: () => false, isProtected: () => false,
    observeLoginExpired: vi.fn(async () => {}), swap: vi.fn(async () => ({ swapped: false })),
    applyFallback: vi.fn(async () => ({ ok: true, from: null, fromUpdatedBy: null })),
    restoreFallback: vi.fn(async () => true), sendNotice: vi.fn(async () => 'notice-id'),
    repairStarted: () => false, accountHealthy: () => true, log: vi.fn(), now,
  };
  return { store, deps, watcher: new NeverSilentWatcher(deps) };
}
function wiringInput(port?: ScopedCustodyConsumer, enabled = false): NeverSilentWiringInput {
  const root = temporaryRoot();
  return {
    stateDir: root, logsDir: path.join(root, 'logs'), config: () => config(enabled), scopedCustody: port,
    sessionForTelegramTopic: vi.fn(() => null), sessionForSlackChannel: vi.fn(() => null), sessionFacts: () => null,
    isProtected: () => false, capturePane: () => null, poolAccounts: () => [], loginCheck: () => null,
    observeLoginExpired: async () => {}, repairStarted: () => false, swap: async () => ({ swapped: false }),
    profileFor: () => null, writeFramework: async () => false, respawnTopic: async () => false,
    readJevKey: () => null, refereeFor: () => null,
    sendTelegramNotice: vi.fn(async () => 'telegram-notice'), sendSlackNotice: vi.fn(async () => 'slack-notice'),
    now: () => Date.now(),
  };
}
afterEach(() => {
  vi.useRealTimers(); vi.restoreAllMocks();
  for (const store of canonicalStores.splice(0)) store.close();
  for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, {
    operation: 'tests/unit/neverSilent-scoped-custody.cleanup', recursive: true, force: true,
  });
});

describe('Never-Silent operated scoped custody', () => {
  it('consumes a finite canonical batch while ordinary Never-Silent is dark', async () => {
    const port = consumer(); const h = watcher(port, false); const controller = new AbortController();
    await h.watcher.tick(controller.signal);
    expect(port.runDue).toHaveBeenCalledWith({ limit: SCOPED_CUSTODY_BATCH_LIMIT, signal: controller.signal });
    expect(h.deps.sendNotice).not.toHaveBeenCalled();
    expect(h.store.overdueConversations()).toEqual([]);
    expect(h.deps.log).toHaveBeenCalledWith(expect.objectContaining({ event: 'scoped-custody-pass', dispositions: ['ambiguous'] }));
  });

  it.each(['managed', 'unavailable'] as const)('fences legacy reply closure, recovery and taps for %s custody', async (classification) => {
    const h = watcher(consumer(classification));
    // A legacy obligation predating scoped custody must not be cleared by an
    // unrelated reply, nor replayed by an old recovery button.
    h.store.accept({ platform: 'telegram', conversationKey: '7', inboundMessageId: 'prior', text: 'original', deadlineMs: 1, at: 0 });
    const incident = h.store.ensureIncident('telegram', '7', { sessionName: 'prior-session', framework: 'codex-cli', accountId: 'account' });
    h.store.updateIncident(incident.id, { ask: { nonce: 'fixture-nonce', state: 'open', sentAt: 1, target: 'claude-code' } });
    h.watcher.onInbound('telegram', '7', 'new', 'canonical store owns this');
    h.watcher.onReply('telegram', '7');
    h.watcher.onStandby('telegram', '7');
    await h.watcher.tick();
    expect(await h.watcher.handleAskTap('fixture-nonce', true)).toContain('being checked');
    await h.watcher.settle();
    expect(h.store.openFor('telegram', '7').map((row) => row.inboundMessageId)).toEqual(classification === 'managed' ? [] : ['prior', 'new']);
    const retained = h.store.snapshot().obligations.find((row) => row.inboundMessageId === 'prior')!;
    expect(retained.standbySeenAt).toBeUndefined();
    if (classification === 'managed') expect(retained).toMatchObject({ state: 'released', closedReason: 'delegated-to-scoped-custody' });
    expect(h.deps.applyFallback).not.toHaveBeenCalled();
    expect(h.deps.swap).not.toHaveBeenCalled();
    expect(h.deps.restoreFallback).not.toHaveBeenCalled();
    expect(h.deps.sendNotice).not.toHaveBeenCalled();
  });

  it('fails closed on classification failure without logging a private exception', async () => {
    const port = consumer(); port.classify = () => { throw new Error('PRIVATE-CONTENT'); };
    const h = watcher(port); h.watcher.onInbound('app', 'conversation', 'input', 'private');
    expect(h.store.openFor('app', 'conversation')).toEqual([expect.objectContaining({ inboundMessageId: 'input', text: 'private', state: 'pending' })]);
    await h.watcher.tick();
    expect(h.deps.sendNotice).not.toHaveBeenCalled(); expect(h.deps.applyFallback).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(h.deps.log!).mock.calls)).not.toContain('PRIVATE-CONTENT');
  });

  it('rechecks custody when an old move button waits for its asynchronous execution', async () => {
    let classification: 'unmanaged' | 'managed' = 'unmanaged';
    const port = consumer(); port.classify = () => classification;
    const h = watcher(port);
    h.store.accept({ platform: 'telegram', conversationKey: '7', inboundMessageId: 'original', text: 'original', deadlineMs: 1, at: 0 });
    const incident = h.store.ensureIncident('telegram', '7', { sessionName: 'session', framework: 'codex-cli', accountId: 'account' });
    h.store.updateIncident(incident.id, { ask: { nonce: 'queued-tap', state: 'open', sentAt: 1, target: 'claude-code' } });
    const response = h.watcher.handleAskTap('queued-tap', true);
    classification = 'managed';
    await response; await h.watcher.settle();
    expect(h.deps.applyFallback).not.toHaveBeenCalled();
    expect(h.deps.sendNotice).not.toHaveBeenCalled();
    expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === 'original')?.redrivenAt).toBeUndefined();
  });

  it('continues ordinary handling for positively unmanaged conversations if the canonical pass fails', async () => {
    const port = consumer('unmanaged'); port.runDue = vi.fn(async () => { throw new Error('PRIVATE-ERROR'); });
    const h = watcher(port);
    h.store.accept({ platform: 'slack', conversationKey: 'C123', inboundMessageId: 'input', text: 'hello', deadlineMs: 1, at: 0 });
    await h.watcher.tick();
    expect(h.deps.sendNotice).toHaveBeenCalled();
    expect(h.deps.log).toHaveBeenCalledWith(expect.objectContaining({ event: 'scoped-custody-pass-unavailable' }));
    expect(JSON.stringify(vi.mocked(h.deps.log!).mock.calls)).not.toContain('PRIVATE-ERROR');
  });

  it('does not let an ordinary reply or standby clear another original whose custody lookup is unavailable', () => {
    const port = consumer('unmanaged');
    port.classify = (_platform, _key, id) => id === 'uncertain-original' ? 'unavailable' : 'unmanaged';
    const h = watcher(port);
    h.store.accept({ platform: 'telegram', conversationKey: '7', inboundMessageId: 'uncertain-original', text: 'Retain this', deadlineMs: 1, at: 0 });
    h.watcher.onInbound('telegram', '7', 'ordinary-original', 'An ordinary message');
    h.watcher.onStandby('telegram', '7'); h.watcher.onReply('telegram', '7');
    const snapshot = h.store.snapshot();
    expect(snapshot.obligations.find((row) => row.inboundMessageId === 'ordinary-original')?.state).toBe('answered');
    expect(snapshot.obligations.find((row) => row.inboundMessageId === 'uncertain-original')).toMatchObject({ state: 'pending' });
    expect(snapshot.obligations.find((row) => row.inboundMessageId === 'uncertain-original')?.standbySeenAt).toBeUndefined();
  });

  it('rechecks custody after an asynchronous judgment before any legacy effect', async () => {
    let classification: 'unmanaged' | 'managed' = 'unmanaged';
    const port = consumer(); port.classify = () => classification;
    const h = watcher(port);
    h.deps.config = () => ({ ...config(), judge: true });
    h.deps.resolveSession = () => ({ tmuxSession: 'session', framework: 'codex-cli', accountId: 'account', configHome: '/unused', alive: true, startedAt: 1 });
    h.deps.judge = { judge: async () => {
      classification = 'managed';
      return { silenceClass: 'engine-login', confidence: 1, route: 'fixture', evidence: '', truncated: false, actionsSinceMessage: 'none', calls: 1 };
    } } as unknown as NonNullable<NeverSilentDeps['judge']>;
    h.store.accept({ platform: 'telegram', conversationKey: '7', inboundMessageId: 'input', text: 'hello', deadlineMs: 1, at: 0 });
    await h.watcher.tick();
    expect(h.deps.observeLoginExpired).not.toHaveBeenCalled();
    expect(h.deps.swap).not.toHaveBeenCalled();
    expect(h.deps.applyFallback).not.toHaveBeenCalled();
    expect(h.deps.sendNotice).not.toHaveBeenCalled();
  });

  it('uses the existing boot and periodic cadence once, with single-flight and shutdown cancellation', async () => {
    vi.useFakeTimers();
    const port = consumer(); let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    let observedSignal: AbortSignal | undefined;
    port.runDue = vi.fn(async ({ signal }) => { observedSignal = signal; await pending; return { scanned: 0, more: true, outcomes: [] }; });
    const w = buildNeverSilent(wiringInput(port));
    w.start(); w.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(port.runDue).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(port.runDue).toHaveBeenCalledTimes(1);
    let drained=false;
    const stopped=w.stop().then(()=>{drained=true;});
    expect(observedSignal?.aborted).toBe(true);
    await Promise.resolve(); expect(drained).toBe(false);
    release(); await stopped; expect(drained).toBe(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(port.runDue).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('creates no cadence when both ordinary monitoring and scoped recovery are disabled', () => {
    vi.useFakeTimers(); const port = consumer(); port.enabled = () => false;
    const w = buildNeverSilent(wiringInput(port)); w.start();
    expect(vi.getTimerCount()).toBe(0); w.stop();
  });

  it.each(['app', 'whatsapp', 'threadline'] as const)('never routes %s session lookup or notices through Slack', async (platform) => {
    const input = wiringInput(undefined, true); const w = buildNeverSilent(input);
    w.store.accept({ platform, conversationKey: 'exact-key', inboundMessageId: 'input', text: 'hello', deadlineMs: 1, at: 0 });
    await w.watcher.tick();
    expect(input.sessionForSlackChannel).not.toHaveBeenCalled();
    expect(input.sendSlackNotice).not.toHaveBeenCalled();
    expect(w.store.openFor(platform, 'exact-key')[0].coveredBy).toEqual([]);
  });

  it.each(['app', 'whatsapp', 'threadline'] as ConversationPlatform[])('uses the exact generic %s notice binding when supplied', async (platform) => {
    const input = wiringInput(undefined, true);
    input.sendConversationNotice = vi.fn(async () => 'exact-notice-receipt');
    const w = buildNeverSilent(input);
    w.store.accept({ platform, conversationKey: '7', inboundMessageId: 'original-input', text: 'hello', deadlineMs: 1, at: 0 });
    await w.watcher.tick();
    expect(input.sendConversationNotice).toHaveBeenCalledWith(platform, '7', expect.any(String), 'original-input', undefined);
    expect(input.sendSlackNotice).not.toHaveBeenCalled();
    expect(input.sendTelegramNotice).not.toHaveBeenCalled();
    expect(w.store.openFor(platform, '7')[0].coveredBy.length).toBeGreaterThan(0);
  });

  it.each(['telegram', 'slack'] as const)('keeps the ordinary %s transport when scoped notice authority is ineligible', async (platform) => {
    const input = wiringInput(consumer('unmanaged'), true);
    input.sendConversationNotice = vi.fn(async () => null); // e.g. a pooled/non-standalone scoped gate
    const w = buildNeverSilent(input);
    const originalId = platform === 'telegram' ? '123' : '1733140800.123456';
    w.store.accept({ platform, conversationKey: '7', inboundMessageId: originalId, text: 'hello', deadlineMs: 1, at: 0 });
    await w.watcher.tick();
    expect(input.sendConversationNotice).not.toHaveBeenCalled();
    expect(platform === 'telegram' ? input.sendTelegramNotice : input.sendSlackNotice).toHaveBeenCalledTimes(1);
    if (platform === 'telegram') expect(input.sendTelegramNotice).toHaveBeenCalledWith(7, expect.any(String), originalId, undefined);
    expect(w.store.openFor(platform, '7')[0].coveredBy.length).toBeGreaterThan(0);
  });
});

describe('exact original-message delegation from Never-Silent to real PIS custody', () => {
  function canonical(now: () => number) {
    const store = PendingInboundStore.open('fixture-agent', temporaryRoot()); canonicalStores.push(store);
    const deps: ScopedRuntimeCustodyDeps = {
      store, machineId: 'fixture-machine', now, reviewMs: 1, claimMs: 5000,
      currentAuthority: () => ({ machineId: 'fixture-machine', epoch: 1 }), checkAudience: () => true,
      bounds: { maxPerSession: 4, maxTotal: 16, hardMaxTotal: 16, maxPayloadBytes: 256 * 1024 },
      submitInitial: vi.fn(() => true),
      inspectNativeAndDeliveryEvidence: async (row) => ({ processState: 'dead', events: ['completed', 'reply-sent'].map((kind) => ({
        id: `${row.seq}:${kind}`, kind: kind as 'completed' | 'reply-sent', inputId: row.data.binding!.inputId,
        runtimeId: row.data.binding!.runtimeId, sessionId: row.data.binding!.sessionId, audienceKey: row.data.audienceKey,
        turnId: 'fixture-native-turn', at: now(),
      })) }),
      sendExactNotice: vi.fn(async () => 'fixture-notice'), publishTerminal: vi.fn(async () => true),
    };
    return { store, adapter: new ScopedRuntimeCustody(deps), deps };
  }

  it.each(['unmanaged', 'managed'] as const)('retains an inbound original while PIS lookup throws, then resumes only the %s disposition', async (resolution) => {
    let clock = 100_000;
    const c = canonical(() => clock), h = watcher(c.adapter, true, () => clock);
    const lookup = vi.spyOn(c.store, 'hasScopedMessage').mockImplementation(() => { throw new Error('PRIVATE-LOOKUP-ERROR'); });
    h.watcher.onInbound('telegram', '7', '123', 'Retain the actual original through the lookup outage');
    expect(h.store.openFor('telegram', '7')).toEqual([expect.objectContaining({
      inboundMessageId: '123', text: 'Retain the actual original through the lookup outage', state: 'pending',
    })]);
    clock += 1001; await h.watcher.tick();
    h.watcher.onStandby('telegram', '7'); h.watcher.onReply('telegram', '7');
    expect(h.store.openFor('telegram', '7')).toHaveLength(1);
    expect(h.store.openFor('telegram', '7')[0].standbySeenAt).toBeUndefined();
    expect(h.deps.sendNotice).not.toHaveBeenCalled(); expect(h.deps.applyFallback).not.toHaveBeenCalled();
    lookup.mockRestore();
    if (resolution === 'managed') {
      c.adapter.acceptAndSubmit({ platform: 'telegram', conversationKey: '7', messageId: 'tg-123',
        body: 'Retain the actual original through the lookup outage', submissionText: 'Scoped native prompt', audienceKey: 'person:sam',
        sessionId: 'native-session', runtimeId: 'native-runtime', ownerEpoch: 1 });
    }
    await h.watcher.tick();
    if (resolution === 'unmanaged') {
      expect(h.deps.sendNotice).toHaveBeenCalledTimes(1);
      expect(h.store.openFor('telegram', '7')[0].state).toBe('told-pending');
      h.watcher.onReply('telegram', '7');
      expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === '123')?.state).toBe('answered');
    } else {
      expect(h.deps.sendNotice).not.toHaveBeenCalled();
      expect(h.store.openFor('telegram', '7')).toEqual([]);
      expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === '123')).toMatchObject({
        state: 'released', closedReason: 'delegated-to-scoped-custody',
      });
      expect(c.store.findScopedRuntime('telegram', '7', 'tg-123')?.body).toBe('Retain the actual original through the lookup outage');
    }
    expect(h.deps.applyFallback).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(h.deps.log!).mock.calls)).not.toContain('PRIVATE-LOOKUP-ERROR');
  });

  it.each([
    ['telegram', '123', 'tg-123'], ['telegram', 'tg-123', 'tg-123'],
    ['slack', '1733140800.123456', 'slack-1733140800.123456'],
  ] as const)('delegates historical %s original %s after answer, then monitors and redrives only a new ordinary original', async (platform, historicalId, canonicalId) => {
    let clock = 100_000;
    const c = canonical(() => clock), h = watcher(c.adapter, true, () => clock);
    h.watcher.onInbound(platform, 'same-conversation', historicalId, 'Native original must never be replayed');
    expect(h.store.openFor(platform, 'same-conversation')).toHaveLength(1);
    const intake = { platform, conversationKey: 'same-conversation', messageId: canonicalId,
      body: 'Native original must never be replayed', submissionText: 'Scoped native prompt', audienceKey: 'person:sam',
      sessionId: 'native-session', runtimeId: 'native-runtime', ownerEpoch: 1 };
    const accepted = c.adapter.acceptAndSubmit(intake);
    clock += 1001;
    await h.watcher.tick(); // existing consumer first answers, then delegates the old legacy obligation
    expect(c.store.getScopedRuntime(accepted.seq)?.data.status).toBe('answered');
    expect(c.adapter.classify(platform, 'same-conversation')).toBe('unmanaged');
    expect(c.adapter.classify(platform, 'same-conversation', historicalId)).toBe('managed');
    expect(c.adapter.classify(platform, 'same-conversation', canonicalId)).toBe('managed');
    expect(c.adapter.classify(platform, 'different-conversation', historicalId)).toBe('unmanaged');
    expect(h.store.snapshot().obligations).toContainEqual(expect.objectContaining({
      inboundMessageId: historicalId, state: 'released', closedReason: 'delegated-to-scoped-custody',
    }));
    expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === historicalId)?.redrivenAt).toBeUndefined();
    expect(c.store.getScopedRuntime(accepted.seq)?.body).toBe('Native original must never be replayed');
    h.deps.config = () => ({ ...config(), judge: true });
    h.deps.resolveSession = () => ({ tmuxSession: 'ordinary-claude', framework: 'claude-code', accountId: 'claude-account',
      configHome: '/unused', alive: true, startedAt: clock });
    h.deps.judge = { judge: async () => ({ silenceClass: 'engine-login', confidence: 1, route: 'fixture', evidence: '',
      truncated: false, actionsSinceMessage: 'none', calls: 1 }) } as unknown as NonNullable<NeverSilentDeps['judge']>;
    h.deps.fallbackEngine = () => 'codex-cli';
    h.watcher.onInbound(platform, 'same-conversation', 'ordinary-after-native', 'New ordinary message needs monitoring');
    clock += 1001; await h.watcher.tick();
    expect(h.deps.sendNotice).toHaveBeenCalled();
    expect(h.deps.applyFallback).toHaveBeenCalledTimes(1);
    const replay = vi.mocked(h.deps.applyFallback).mock.calls[0][4];
    expect(replay).toContain('New ordinary message needs monitoring');
    expect(replay).not.toContain('Native original must never be replayed');
    h.watcher.onReply(platform, 'same-conversation');
    expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === 'ordinary-after-native')?.state).toBe('answered');
    expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === historicalId)?.state).toBe('released');
    h.watcher.onInbound(platform, 'same-conversation', historicalId, 'Native original must never be replayed');
    expect(h.store.openFor(platform, 'same-conversation')).toEqual([]);
    expect(c.deps.submitInitial).toHaveBeenCalledTimes(1);
    // The canonical original remains the long-lived fence even if the old NS
    // history is loaded by a fresh watcher after the engine changes.
    const reloaded = watcher(c.adapter, true, () => clock);
    reloaded.watcher.onInbound(platform, 'same-conversation', historicalId, 'duplicate original');
    expect(reloaded.store.openFor(platform, 'same-conversation')).toEqual([]);
  });

  it('filters a native original out of a mixed legacy group without holding an unrelated ordinary message', async () => {
    let clock = 100_000;
    const c = canonical(() => clock), h = watcher(c.adapter, true, () => clock);
    h.watcher.onInbound('telegram', '7', '123', 'Native original');
    c.adapter.acceptAndSubmit({ platform: 'telegram', conversationKey: '7', messageId: 'tg-123', body: 'Native original',
      submissionText: 'Scoped native prompt', audienceKey: 'person:sam', sessionId: 'session', runtimeId: 'runtime', ownerEpoch: 1 });
    // Preserve native ambiguity, while a later ordinary message has no canonical custody.
    c.deps.inspectNativeAndDeliveryEvidence = async () => ({ processState: 'dead' });
    h.watcher.onInbound('telegram', '7', '124', 'Ordinary message');
    clock += 1001; await h.watcher.tick();
    expect(c.adapter.classify('telegram', '7')).toBe('managed');
    expect(h.store.openFor('telegram', '7').map((row) => row.inboundMessageId)).toEqual(['124']);
    expect(h.deps.sendNotice).toHaveBeenCalled();
    h.watcher.onReply('telegram', '7');
    expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === '124')?.state).toBe('answered');
    expect(h.store.snapshot().obligations.find((row) => row.inboundMessageId === '123')?.closedReason).toBe('delegated-to-scoped-custody');
  });

  it('normalizes only known raw platform IDs, never arbitrary body-like strings or other channels', () => {
    expect(canonicalScopedInboundMessageId('telegram', '123')).toBe('tg-123');
    expect(canonicalScopedInboundMessageId('telegram', 'tg-123')).toBe('tg-123');
    expect(canonicalScopedInboundMessageId('slack', '1733140800.123456')).toBe('slack-1733140800.123456');
    for (const id of ['[telegram:123]', '00123', '1733140800.12', 'arbitrary']) {
      expect(canonicalScopedInboundMessageId('telegram', id)).toBe(id);
      expect(canonicalScopedInboundMessageId('slack', id)).toBe(id);
    }
    expect(canonicalScopedInboundMessageId('app', '123')).toBe('123');
  });
});
