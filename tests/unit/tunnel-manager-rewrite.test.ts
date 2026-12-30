/**
 * Unit tests for the rewritten TunnelManager (PR 2 of the
 * tunnel-failure-resilience chain).
 *
 * Spec: specs/dev-infrastructure/tunnel-failure-resilience.md.
 *
 * Strategy: inject mock providers + mock fetch + mock notifier sink
 * to drive the manager through its state transitions without
 * spawning real cloudflared. The provider mocks return controllable
 * URLs / errors; the fetch mock returns Response objects with the
 * status the manager's reachability probe expects.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TunnelManager } from '../../src/tunnel/TunnelManager.js';
import type {
  TunnelProvider,
  TunnelProviderHandle,
  ProviderName,
  ProviderTier,
} from '../../src/tunnel/TunnelProvider.js';
import { createExitRelay } from '../../src/tunnel/TunnelProvider.js';
import type { NotifierSink } from '../../src/tunnel/TunnelNotifier.js';

function tmpStateDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tunnel-mgr-'));
}

interface MockProviderOpts {
  name: ProviderName;
  tier?: ProviderTier;
  available?: boolean;
  startResult?: 'success' | { error: string };
  url?: string;
  stop?: () => Promise<void>;
}

function mockProvider(opts: MockProviderOpts): TunnelProvider {
  const tier: ProviderTier = opts.tier ?? 1;
  return {
    name: opts.name,
    tier,
    isAvailable: vi.fn(async () => opts.available !== false),
    start: vi.fn(async (): Promise<TunnelProviderHandle> => {
      if (opts.startResult && typeof opts.startResult === 'object') {
        throw new Error(opts.startResult.error);
      }
      return {
        url: opts.url ?? `https://${opts.name}.example`,
        stop: opts.stop ?? (async () => undefined),
      };
    }),
  };
}

function okResponse(): Response {
  return new Response('ok', { status: 200 });
}

function badResponse(): Response {
  return new Response('bad', { status: 500 });
}

const baseConfig = {
  enabled: true,
  type: 'quick' as const,
  port: 4040,
  stateDir: '',
};

let stateDir: string;
beforeEach(() => { stateDir = tmpStateDir(); });
afterEach(() => {
  try {
    SafeFsExecutor.safeRmSync(stateDir, {
      recursive: true,
      force: true,
      operation: 'tests/unit/tunnel-manager-rewrite.test.ts:cleanup',
    });
  } catch { /* ignore */ }
});

describe('TunnelManager (rewrite) — Tier-1 happy path', () => {
  it('drives the first available provider and resolves with its URL', async () => {
    const named = mockProvider({ name: 'cloudflare-named', url: 'https://named.example' });
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named, quick], fetch: vi.fn(async () => okResponse()) },
    );
    const url = await mgr.start();
    expect(url).toBe('https://named.example');
    expect(mgr.url).toBe('https://named.example');
    expect(mgr.isRunning).toBe(true);
    expect(named.start).toHaveBeenCalledTimes(1);
    expect(quick.start).not.toHaveBeenCalled();
  });

  it('skips an unavailable provider and falls through to the next', async () => {
    const named = mockProvider({ name: 'cloudflare-named', available: false });
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named, quick], fetch: vi.fn(async () => okResponse()) },
    );
    const url = await mgr.start();
    expect(url).toBe('https://quick.example');
    expect(named.start).not.toHaveBeenCalled();
    expect(quick.start).toHaveBeenCalledTimes(1);
  });

  it('persists the lifecycle snapshot to tunnel.json on success', async () => {
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()) },
    );
    await mgr.start();
    const persisted = JSON.parse(fs.readFileSync(path.join(stateDir, 'tunnel.json'), 'utf-8'));
    expect(persisted.lastUrl).toBe('https://quick.example');
    expect(persisted.lastState).toBe('active');
    expect(persisted.activeProvider).toBe('cloudflare-quick');
  });
});

describe('TunnelManager (rewrite) — lifecycle event', () => {
  it('re-emits each lifecycle transition, so the desktop viewer can re-read the tunnel tier', async () => {
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()) },
    );
    const seen: string[] = [];
    mgr.on('lifecycle', (event: { to: string }) => seen.push(event.to));
    await mgr.start();
    expect(seen).toContain('active');
    expect(mgr.lifecycleState.lastState).toBe('active');
  });
});

describe('TunnelManager (rewrite) — reachability probe', () => {
  it('rejects a provider whose URL does not pass /health and falls through', async () => {
    const named = mockProvider({ name: 'cloudflare-named', url: 'https://broken.example' });
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const fetch = vi.fn(async (req: string) => {
      if (req.includes('broken.example')) return badResponse();
      return okResponse();
    });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      // 1ms probe-retry delays: keep the reachability grace window fast.
      { providers: [named, quick], fetch, reachabilityRetryDelaysMs: [1] },
    );
    const url = await mgr.start();
    expect(url).toBe('https://quick.example');
    expect(named.start).toHaveBeenCalledTimes(1);
    expect(quick.start).toHaveBeenCalledTimes(1);
  });

  it('tears down the failed provider before trying the next', async () => {
    const stop = vi.fn(async () => undefined);
    const named = mockProvider({ name: 'cloudflare-named', url: 'https://broken.example', stop });
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const fetch = vi.fn(async (req: string) =>
      req.includes('broken.example') ? badResponse() : okResponse());
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      // 1ms probe-retry delays: keep the reachability grace window fast.
      { providers: [named, quick], fetch, reachabilityRetryDelaysMs: [1] },
    );
    await mgr.start();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('tolerates edge-propagation failures: a probe that fails then recovers within the grace window keeps the tunnel', async () => {
    // Regression: a named tunnel's edge can serve 530 for a few seconds
    // right after connector registration. A single-shot probe used to
    // kill the healthy tunnel (reachability-failed → quick-tunnel
    // rate-limit → permanently exhausted). The probe must retry within
    // the grace window and keep the provider once the edge catches up.
    const stop = vi.fn(async () => undefined);
    const named = mockProvider({ name: 'cloudflare-named', url: 'https://propagating.example', stop });
    let probes = 0;
    const fetch = vi.fn(async () => {
      probes += 1;
      return probes <= 2 ? badResponse() : okResponse(); // 530-ish, 530-ish, then healthy
    });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named], fetch, reachabilityRetryDelaysMs: [1, 1, 1] },
    );
    const url = await mgr.start();
    expect(url).toBe('https://propagating.example');
    expect(stop).not.toHaveBeenCalled(); // the healthy tunnel was never torn down
    expect(fetch).toHaveBeenCalledTimes(3); // failed twice, recovered on the third attempt
    expect(mgr.lifecycleState.lastState).toBe('active');
  });

  it('declares reachability-failed only after exhausting the full grace window', async () => {
    const stop = vi.fn(async () => undefined);
    const named = mockProvider({ name: 'cloudflare-named', url: 'https://dead.example', stop });
    const fetch = vi.fn(async () => badResponse());
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named], fetch, reachabilityRetryDelaysMs: [1, 1] },
    );
    mgr.disableAutoReconnect();
    await expect(mgr.start()).rejects.toThrow(/reachability-failed/);
    expect(fetch).toHaveBeenCalledTimes(3); // delays.length + 1 attempts
    expect(stop).toHaveBeenCalledTimes(1); // torn down only after the window closed
  });
});

describe('TunnelManager (rewrite) — provider failure → next provider', () => {
  it('classifies a rate-limit failure and tries the next provider', async () => {
    const named = mockProvider({
      name: 'cloudflare-named',
      startResult: { error: 'rate-limited: 429 too many requests' },
    });
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named, quick], fetch: vi.fn(async () => okResponse()) },
    );
    const url = await mgr.start();
    expect(url).toBe('https://quick.example');
    const snap = mgr.lifecycleState;
    expect(snap.episode?.attemptedProviders).toContain('cloudflare-named');
  });

  it('records each failed attempt against the current episode', async () => {
    const a = mockProvider({ name: 'cloudflare-named', startResult: { error: 'rate-limited: 1015' } });
    const b = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [a, b], fetch: vi.fn(async () => okResponse()) },
    );
    await mgr.start();
    const snap = mgr.lifecycleState;
    expect(snap.episode?.tier1Attempts).toBe(1);
    expect(snap.episode?.lastFailureReason).toBe('rate-limited');
  });
});

describe('TunnelManager (rewrite) — stop + back-compat surface', () => {
  it('stop() transitions to idle and emits stopped', async () => {
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()) },
    );
    await mgr.start();
    const stopped = new Promise<void>((resolve) => mgr.once('stopped', () => resolve()));
    await mgr.stop();
    await stopped;
    expect(mgr.isRunning).toBe(false);
    expect(mgr.url).toBeNull();
  });

  it('forceStop() behaves like stop()', async () => {
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()) },
    );
    await mgr.start();
    await mgr.forceStop();
    expect(mgr.isRunning).toBe(false);
  });

  it('getExternalUrl returns the absolute URL when up, null when down', async () => {
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()) },
    );
    expect(mgr.getExternalUrl('/foo')).toBeNull();
    await mgr.start();
    expect(mgr.getExternalUrl('/foo')).toBe('https://quick.example/foo');
    expect(mgr.getExternalUrl('bar')).toBe('https://quick.example/bar');
  });

  it('enableAutoReconnect / disableAutoReconnect retain back-compat behavior', () => {
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick] },
    );
    expect(() => mgr.enableAutoReconnect()).not.toThrow();
    expect(() => mgr.disableAutoReconnect()).not.toThrow();
  });

  it('start() returns the same URL on repeat calls while running', async () => {
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()) },
    );
    const a = await mgr.start();
    const b = await mgr.start();
    expect(a).toBe(b);
    expect(quick.start).toHaveBeenCalledTimes(1);
  });
});

describe('TunnelManager (rewrite) — notifier wiring', () => {
  it('emits a transition event to the notifier sink on successful start', async () => {
    const sink: NotifierSink = {
      sendGroup: vi.fn(async () => undefined),
      sendOwnerDM: vi.fn(async () => undefined),
    };
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()), notifierSink: sink },
    );
    await mgr.start();
    // The first 'starting' → 'active' transition is the initial startup; the
    // notifier composes nothing user-visible for it (initial startup is a
    // non-event from the user's perspective). No group/DM messages expected.
    expect((sink.sendGroup as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
  });

  it('emits a recovery group message when Cloudflare comes back after a failure', async () => {
    const sink: NotifierSink = {
      sendGroup: vi.fn(async () => undefined),
      sendOwnerDM: vi.fn(async () => undefined),
    };
    const a = mockProvider({ name: 'cloudflare-named', startResult: { error: 'rate-limited: 429' } });
    const b = mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [a, b], fetch: vi.fn(async () => okResponse()), notifierSink: sink },
    );
    await mgr.start();
    // The named provider fails (→ retrying, now SILENT) then the quick
    // provider succeeds (→ active). The retrying→active recovery is the
    // user-visible event: "Back online." Routine retry churn stays quiet.
    const groupCalls = (sink.sendGroup as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0] as string);
    expect(groupCalls.some((m) => m.includes('Back online'))).toBe(true);
    expect(groupCalls.some((m) => m.includes("Couldn't reach"))).toBe(false);
  });
});

describe('TunnelManager (rewrite) — attachTelegram wires the notifier sink', () => {
  it('falls back to the Lifeline topic when no Dashboard topic is configured', async () => {
    const sendToTopic = vi.fn(async () => undefined);
    const adapter = {
      sendToTopic,
      sendToOwnerDM: vi.fn(async () => undefined),
      getDashboardTopicId: () => undefined,
      getLifelineTopicId: () => 77,
    };
    const named = mockProvider({ name: 'cloudflare-named', startResult: { error: 'rate-limited: 1015' } });
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://q.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named, quick], fetch: vi.fn(async () => okResponse()) },
    );
    mgr.attachTelegram(adapter, () => undefined);
    await mgr.start();
    const topicIds = sendToTopic.mock.calls.map((c) => c[0]);
    expect(topicIds).toContain(77);
  });

  it('routes the recovery group message to the Dashboard topic id', async () => {
    const sendToTopic = vi.fn(async () => undefined);
    const adapter = {
      sendToTopic,
      sendToOwnerDM: vi.fn(async () => undefined),
      getDashboardTopicId: () => 42,
      getLifelineTopicId: () => 43,
    };
    const named = mockProvider({ name: 'cloudflare-named', startResult: { error: 'rate-limited: 1015' } });
    const quick = mockProvider({ name: 'cloudflare-quick', url: 'https://q.example' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named, quick], fetch: vi.fn(async () => okResponse()) },
    );
    mgr.attachTelegram(adapter, () => '999000');
    await mgr.start();
    // Routine retry churn is silent; the recovery pointer ("Back online")
    // is what reaches the group, routed to the Dashboard topic.
    const calls = sendToTopic.mock.calls.map((c) => ({ topicId: c[0] as number, text: c[1] as string }));
    expect(calls.some((c) => c.topicId === 42 && c.text.includes('Back online'))).toBe(true);
  });

  it('owner-DM message carries the live URL and current PIN (credential substitution)', async () => {
    const dms: string[] = [];
    const adapter = {
      sendToTopic: vi.fn(async () => undefined),
      sendToOwnerDM: vi.fn(async (text: string) => { dms.push(text); }),
      getDashboardTopicId: () => 42,
      getLifelineTopicId: () => 43,
    };
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [
        mockProvider({ name: 'cloudflare-named', startResult: { error: 'rate-limited' } }),
        mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' }),
      ], fetch: vi.fn(async () => okResponse()) },
    );
    mgr.attachTelegram(adapter, () => '111222');
    await mgr.start();
    expect(dms.some((d) => d.includes('https://quick.example') && d.includes('111222'))).toBe(true);
  });
});

describe('TunnelManager (rewrite) — the owned connector exits on its own', () => {
  /** A Tier-1 provider whose handles report their exit, like the real cloudflared handles do. */
  function exitingProvider(name: ProviderName): { provider: TunnelProvider; fired: Array<(exit: { code: number | null; signal: string | null }) => void>; starts: number } {
    const state = { provider: null as unknown as TunnelProvider, fired: [] as Array<(exit: { code: number | null; signal: string | null }) => void>, starts: 0 };
    state.provider = {
      name,
      tier: 1,
      isAvailable: vi.fn(async () => true),
      start: vi.fn(async (): Promise<TunnelProviderHandle> => {
        state.starts += 1;
        const relay = createExitRelay();
        state.fired.push(relay.fire);
        return { url: `https://${name}-${state.starts}.example`, stop: async () => undefined, onExit: relay.onExit };
      }),
    };
    return state;
  }

  it('drops the URL, leaves active and restarts the connector when it dies after start', async () => {
    vi.useFakeTimers();
    try {
      const named = exitingProvider('cloudflare-named');
      const mgr = new TunnelManager(
        { ...baseConfig, stateDir },
        { providers: [named.provider], fetch: vi.fn(async () => okResponse()) as unknown as typeof fetch, reachabilityRetryDelaysMs: [] },
      );
      const exited: unknown[] = [];
      mgr.on('connector-exited', (e) => exited.push(e));
      await expect(mgr.start()).resolves.toBe('https://cloudflare-named-1.example');
      expect(mgr.isRunning).toBe(true);
      const generation = mgr.connectionGeneration;

      named.fired[0]!({ code: 1, signal: null });

      // At once: no handle, no URL, not running; lifecycle says retrying with the reason recorded.
      expect(mgr.isRunning).toBe(false);
      expect(mgr.url).toBeNull();
      expect(mgr.connectionGeneration).toBe(generation + 1);
      expect(mgr.lifecycleState.lastState).toBe('retrying');
      expect(mgr.lifecycleState.episode?.attemptedProviders).toContain('cloudflare-named');
      expect(mgr.lifecycleState.episode?.lastFailureReason).toBe('process-exit');
      expect(exited).toEqual([{ provider: 'cloudflare-named', from: 'active', code: 1, signal: null, detail: null }]);
      // The state file agrees, so a /tunnel read after a restart does not say running either.
      const persisted = JSON.parse(fs.readFileSync(path.join(stateDir, 'tunnel.json'), 'utf8'));
      expect(persisted.lastState).toBe('retrying');

      // The existing background retry brings it back, once.
      await vi.advanceTimersByTimeAsync(5_000);
      expect(named.starts).toBe(2);
      expect(mgr.isRunning).toBe(true);
      expect(mgr.url).toBe('https://cloudflare-named-2.example');
      expect(mgr.lifecycleState.lastState).toBe('active');
      await vi.advanceTimersByTimeAsync(60_000);
      expect(named.starts).toBe(2);
      await mgr.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores the exit report of a connector the manager itself stopped', async () => {
    const named = exitingProvider('cloudflare-named');
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named.provider], fetch: vi.fn(async () => okResponse()) as unknown as typeof fetch, reachabilityRetryDelaysMs: [] },
    );
    const exited: unknown[] = [];
    mgr.on('connector-exited', (e) => exited.push(e));
    await mgr.start();
    await mgr.stop();
    // The real connector reports its exit after we killed it.
    named.fired[0]!({ code: null, signal: 'SIGTERM' });
    expect(exited).toEqual([]);
    expect(mgr.lifecycleState.lastState).toBe('idle');
    expect(named.starts).toBe(1);
  });

  it('ignores a late exit report from a connector it has already replaced', async () => {
    const named = exitingProvider('cloudflare-named');
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [named.provider], fetch: vi.fn(async () => okResponse()) as unknown as typeof fetch, reachabilityRetryDelaysMs: [] },
    );
    const exited: unknown[] = [];
    mgr.on('connector-exited', (e) => exited.push(e));
    await mgr.start();
    await mgr.stop();
    await expect(mgr.start()).resolves.toBe('https://cloudflare-named-2.example');
    // The first connector's report arrives only now: the manager is running, but on another handle.
    named.fired[0]!({ code: 1, signal: null });
    expect(exited).toEqual([]);
    expect(mgr.isRunning).toBe(true);
    expect(mgr.url).toBe('https://cloudflare-named-2.example');
    expect(mgr.lifecycleState.lastState).toBe('active');
    expect(named.starts).toBe(2);
    await mgr.stop();
  });

  it('a connector that keeps dying young is restarted with growing backoff, one that lived is restarted at once', async () => {
    vi.useFakeTimers();
    try {
      const named = exitingProvider('cloudflare-named');
      const mgr = new TunnelManager(
        { ...baseConfig, stateDir },
        { providers: [named.provider], fetch: vi.fn(async () => okResponse()) as unknown as typeof fetch, reachabilityRetryDelaysMs: [] },
      );
      await mgr.start();
      // Dies at once: first retry after the 5 s base delay.
      named.fired[0]!({ code: 1, signal: null });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(named.starts).toBe(2);
      // Dies young again: the backoff is kept, so the next retry waits 10 s, not 5.
      named.fired[1]!({ code: 1, signal: null });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(named.starts).toBe(2);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(named.starts).toBe(3);
      // This one lives past the stable mark, then dies: back to the base delay.
      await vi.advanceTimersByTimeAsync(61_000);
      named.fired[2]!({ code: 1, signal: null });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(named.starts).toBe(4);
      await mgr.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits another 15 minutes after a failed slow probe, then recovers', async () => {
    vi.useFakeTimers();
    const quick = mockProvider({ name: 'cloudflare-quick', startResult: { error: 'rate-limited: 429' } });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir, relaysEnabled: false },
      { providers: [quick], fetch: vi.fn(async () => okResponse()), reachabilityRetryDelaysMs: [] },
    );
    mgr.on('error', () => {});
    try {
      await expect(mgr.start()).rejects.toThrow('rate-limited');
      for (let n = 0; n < 10; n++) {
        await vi.advanceTimersByTimeAsync(Math.min(5000 * 2 ** n, 300_000));
      }
      expect(quick.start).toHaveBeenCalledTimes(11);
      await vi.advanceTimersByTimeAsync(900_000);
      expect(quick.start).toHaveBeenCalledTimes(12);
      vi.mocked(quick.start).mockResolvedValueOnce({ url: 'https://back.example', stop: async () => {} });
      await vi.advanceTimersByTimeAsync(899_999);
      expect(quick.start).toHaveBeenCalledTimes(12);
      await vi.advanceTimersByTimeAsync(1);
      expect(quick.start).toHaveBeenCalledTimes(13);
      expect(mgr.isRunning).toBe(true);
    } finally {
      await mgr.stop();
      vi.useRealTimers();
    }
  });

  it('asks for a named address every 2 minutes, but for a temporary one still only every 15', async () => {
    vi.useFakeTimers();
    const named = mockProvider({ name: 'cloudflare-named', startResult: { error: 'network down' } });
    const quick = mockProvider({ name: 'cloudflare-quick', startResult: { error: 'network down' } });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir, relaysEnabled: false },
      { providers: [named, quick], fetch: vi.fn(async () => okResponse()), reachabilityRetryDelaysMs: [] },
    );
    mgr.on('error', () => {});
    try {
      await expect(mgr.start()).rejects.toThrow('network down');
      for (let n = 0; n < 10; n++) await vi.advanceTimersByTimeAsync(Math.min(5000 * 2 ** n, 120_000));
      expect(named.start).toHaveBeenCalledTimes(11);
      expect(quick.start).toHaveBeenCalledTimes(11);
      await vi.advanceTimersByTimeAsync(119_999);
      expect(named.start).toHaveBeenCalledTimes(11);
      await vi.advanceTimersByTimeAsync(1);
      expect(named.start).toHaveBeenCalledTimes(12);
      await vi.advanceTimersByTimeAsync(12 * 60_000); // 14 minutes after the last quick try
      expect(named.start).toHaveBeenCalledTimes(18);
      expect(quick.start).toHaveBeenCalledTimes(11);
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      expect(quick.start).toHaveBeenCalledTimes(12);
      vi.mocked(named.start).mockResolvedValueOnce({ url: 'https://back.example', stop: async () => {} });
      await vi.advanceTimersByTimeAsync(120_000);
      expect(mgr.isRunning).toBe(true);
      expect(mgr.url).toBe('https://back.example');
    } finally {
      await mgr.stop();
      vi.useRealTimers();
    }
  });

  it.each([11, 21])('after an outage of %i minutes the named address is back within 2 minutes, without a message', async (minutes) => {
    vi.useFakeTimers();
    const named = mockProvider({ name: 'cloudflare-named', startResult: { error: 'network down' } });
    const sent: string[] = [];
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      {
        providers: [named], fetch: vi.fn(async () => okResponse()), reachabilityRetryDelaysMs: [],
        notifierSink: { sendGroup: async (m) => { sent.push(m); }, sendOwnerDM: async (m) => { sent.push(m); } },
      },
    );
    mgr.on('error', () => {});
    try {
      await expect(mgr.start()).rejects.toThrow('network down');
      await vi.advanceTimersByTimeAsync(minutes * 60_000);
      expect(mgr.isRunning).toBe(false);
      vi.mocked(named.start).mockResolvedValueOnce({ url: 'https://back.example', stop: async () => {} });
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      expect(mgr.isRunning).toBe(true);
      expect(mgr.pendingConsent).toBeNull();
      expect(sent).toEqual([]);
    } finally {
      await mgr.stop();
      vi.useRealTimers();
    }
  });

  it('keeps retrying on the slow cadence once a connector dying young has used up the backoff ladder', async () => {
    vi.useFakeTimers();
    try {
      const named = exitingProvider('cloudflare-named');
      const mgr = new TunnelManager(
        { ...baseConfig, stateDir },
        { providers: [named.provider], fetch: vi.fn(async () => okResponse()) as unknown as typeof fetch, reachabilityRetryDelaysMs: [] },
      );
      await mgr.start();
      // Ten deaths right after each start (young, so the counter is kept) walk the whole
      // backoff ladder: 5 s doubling, capped at 2 min for a named address.
      let delay = 5_000;
      for (let death = 0; death < 10; death++) {
        named.fired[death]!({ code: 1, signal: null });
        await vi.advanceTimersByTimeAsync(delay);
        expect(named.starts).toBe(death + 2);
        delay = Math.min(delay * 2, 2 * 60_000);
      }
      // The eleventh young death is past the ladder: no fast retry is armed, and the slow
      // post-exhausted cadence (2 min for a named address) takes over instead of silence.
      named.fired[10]!({ code: 1, signal: null });
      expect(mgr.isRunning).toBe(false);
      expect(mgr.lifecycleState.lastState).toBe('retrying');
      expect(named.starts).toBe(11);
      await vi.advanceTimersByTimeAsync(2 * 60_000 - 1);
      expect(named.starts).toBe(11);
      await vi.advanceTimersByTimeAsync(1);
      expect(named.starts).toBe(12);
      expect(mgr.isRunning).toBe(true);
      await mgr.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a handle without an exit hook behaves exactly as before', async () => {
    const quick = mockProvider({ name: 'cloudflare-quick' });
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [quick], fetch: vi.fn(async () => okResponse()) as unknown as typeof fetch, reachabilityRetryDelaysMs: [] },
    );
    await mgr.start();
    expect(mgr.isRunning).toBe(true);
    expect(mgr.lifecycleState.lastState).toBe('active');
    await mgr.stop();
  });
});

describe('createExitRelay', () => {
  it('reports one exit to every listener, including one added afterwards, and only once', () => {
    const relay = createExitRelay();
    const seen: unknown[] = [];
    relay.onExit((e) => seen.push(['a', e]));
    relay.onExit(() => { throw new Error('a bad listener'); });
    relay.onExit((e) => seen.push(['b', e]));
    relay.fire({ code: 2, signal: null });
    relay.fire({ code: 3, signal: null });
    relay.onExit((e) => seen.push(['late', e]));
    expect(seen).toEqual([['a', { code: 2, signal: null }], ['b', { code: 2, signal: null }], ['late', { code: 2, signal: null }]]);
  });
});

describe('TunnelManager (rewrite) — restoration of persisted snapshot', () => {
  it('restores the rotation-pending flag from tunnel.json on construction', () => {
    const snap = {
      version: 1,
      lastState: 'idle',
      lastUrl: null,
      activeProvider: null,
      rotationPending: true,
      consentCooldown: { consecutiveRefusals: 2, lastExtendedAt: 100, activeUntil: 0 },
      episode: null,
      savedAt: new Date().toISOString(),
    };
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'tunnel.json'), JSON.stringify(snap));

    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' })] },
    );
    expect(mgr.lifecycleState.rotationPending).toBe(true);
    expect(mgr.lifecycleState.consentCooldown.consecutiveRefusals).toBe(2);
  });

  it('ignores a corrupted state file and starts fresh', () => {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'tunnel.json'), 'not json');
    const mgr = new TunnelManager(
      { ...baseConfig, stateDir },
      { providers: [mockProvider({ name: 'cloudflare-quick', url: 'https://quick.example' })] },
    );
    expect(mgr.lifecycleState.rotationPending).toBe(false);
  });
});
