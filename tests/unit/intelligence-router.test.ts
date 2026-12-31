/**
 * Unit tests for IntelligenceRouter + componentCategories
 * (docs/specs/per-component-framework-routing.md, B1).
 *
 * Uses fake IntelligenceProviders (record which provider answered) so we test
 * routing/fallback/live-config logic with no CLI. The per-framework breaker
 * isolation is proven structurally: a routed call reaches a DIFFERENT provider
 * instance than a default call, and each instance owns its own breaker.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  IntelligenceRouter,
  type ComponentFrameworksConfig,
} from '../../src/core/IntelligenceRouter.js';
import type { IntelligenceFramework } from '../../src/core/intelligenceProviderFactory.js';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';
import { CodexCliIntelligenceProvider } from '../../src/core/CodexCliIntelligenceProvider.js';
import { categoryForComponent } from '../../src/core/componentCategories.js';

function fakeProvider(label: string): IntelligenceProvider & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async evaluate(_prompt: string, _opts?: IntelligenceOptions): Promise<string> {
      calls.push(_opts?.attribution?.component ?? '(none)');
      return label;
    },
  };
}

function makeRouter(opts: {
  config?: ComponentFrameworksConfig;
  built?: Partial<Record<IntelligenceFramework, IntelligenceProvider | null>>;
  onDegrade?: (i: unknown) => void;
}) {
  const defaultProvider = fakeProvider('claude');
  const buildProvider = vi.fn((fw: IntelligenceFramework) => opts.built?.[fw] ?? null);
  const router = new IntelligenceRouter({
    defaultProvider,
    defaultFramework: 'claude-code',
    resolveConfig: () => opts.config,
    buildProvider,
    onDegrade: opts.onDegrade as never,
  });
  return { router, defaultProvider, buildProvider };
}

describe('one subscription summary', () => {
  it('routes InboxCatchUp through the configured reflector subscription', async () => {
    const eligible = Object.assign(fakeProvider('summary'), { singleSubscription: true });
    const { router, defaultProvider } = makeRouter({
      config: { categories: { reflector: 'codex-cli' } }, built: { 'codex-cli': eligible },
    });
    Object.assign(defaultProvider, { singleSubscription: true });
    expect(await router.evaluate('Trail map', {
      singleSubscription: true, attribution: { component: 'InboxCatchUp' },
    })).toBe('summary');
    expect(defaultProvider.calls).toHaveLength(0);
    expect(eligible.calls).toEqual(['InboxCatchUp']);
  });

  it('asks the signed-in agent engine when Codex is installed but signed out', async () => {
    const codex = new CodexCliIntelligenceProvider({
      codexPath: '/nonexistent/codex', resolveAccount: () => ({ accountId: 'made-up', configHome: '/nonexistent/codex-home' }),
    });
    const { router, defaultProvider } = makeRouter({ config: { categories: { reflector: 'codex-cli' } }, built: { 'codex-cli': codex } });
    const before = router.singleSubscription; // neither can serve yet
    Object.assign(defaultProvider, { singleSubscription: true });
    const answer = await router.evaluate('Trail map', { singleSubscription: true, attribution: { component: 'InboxCatchUp' } }).catch(() => 'the signed-out engine was asked');
    expect(answer).toBe('claude');
    expect([before, router.singleSubscription]).toEqual([false, true]);
    expect(defaultProvider.calls).toEqual(['InboxCatchUp']);
  });

  it('skips a provider without subscription guarantees and calls the eligible provider once', async () => {
    const eligible = Object.assign(fakeProvider('ready'), { singleSubscription: true });
    const { router, defaultProvider } = makeRouter({ config: { failureSwap: ['codex-cli'] }, built: { 'codex-cli': eligible } });
    expect(await router.evaluate('Trail map', { singleSubscription: true })).toBe('ready');
    expect(defaultProvider.calls).toHaveLength(0);
    expect(eligible.calls).toHaveLength(1);
  });

  it('never uses a paid fallback when no subscription provider can run', async () => {
    const { router, defaultProvider } = makeRouter({});
    await expect(router.evaluate('Trail map', { singleSubscription: true })).rejects.toThrow();
    expect(defaultProvider.calls).toHaveLength(0);
  });

  it('keeps a single subscription call on the named engine, also where the component normally uses another one', async () => {
    const codex = Object.assign(fakeProvider('codex'), { singleSubscription: true, frameworkId: 'codex-cli' });
    const { router, defaultProvider } = makeRouter({ config: { categories: { gate: 'codex-cli' } }, built: { 'codex-cli': codex } });
    const call = () => router.evaluate('Trail map', { singleSubscription: true, pinnedFramework: 'claude-code', attribution: { component: 'MessagingToneGate' } });
    await expect(call()).rejects.toThrow('No eligible subscription'); // never handed to the other engine
    expect(router.subscriptionOn('claude-code')).toBe(false);
    Object.assign(defaultProvider, { singleSubscription: true, frameworkId: 'claude-code' });
    expect(router.subscriptionOn('claude-code')).toBe(true);
    expect(await call()).toBe('claude');
    expect(codex.calls).toHaveLength(0);
  });

  it('does not retry a failed subscription summary on another account', async () => {
    const next = Object.assign(fakeProvider('other'), { singleSubscription: true });
    const { router, defaultProvider } = makeRouter({ config: { failureSwap: ['codex-cli'] }, built: { 'codex-cli': next } });
    Object.assign(defaultProvider, { singleSubscription: true, evaluate: async () => { throw new Error('busy'); } });
    await expect(router.evaluate('Trail map', { singleSubscription: true })).rejects.toThrow('busy');
    expect(next.calls).toHaveLength(0);
  });
});

describe('componentCategories', () => {
  it('maps known sentinels/gates/reflectors, strips suffixes, defaults to other', () => {
    expect(categoryForComponent('MessageSentinel')).toBe('sentinel');
    expect(categoryForComponent('PromptGate')).toBe('gate');
    expect(categoryForComponent('JobReflector')).toBe('reflector');
    expect(categoryForComponent('CompletionEvaluator/P13')).toBe('sentinel'); // suffix stripped
    expect(categoryForComponent('server:CoherenceGate')).toBe('gate');         // prefix stripped
    expect(categoryForComponent('SomethingUnknown')).toBe('other');
    expect(categoryForComponent(undefined)).toBe('other');
  });
});

describe('IntelligenceRouter — resolution precedence', () => {
  it('override > category > default', () => {
    const cfg: ComponentFrameworksConfig = {
      default: 'claude-code',
      categories: { sentinel: 'codex-cli' },
      overrides: { MessageSentinel: 'gemini-cli' },
    };
    const { router } = makeRouter({ config: cfg });
    // override wins
    expect(router.resolveFramework('MessageSentinel', 'sentinel', cfg)).toBe('gemini-cli');
    // category wins when no override
    expect(router.resolveFramework('PresenceProxy', 'sentinel', cfg)).toBe('codex-cli');
    // default when neither
    expect(router.resolveFramework('Whatever', 'other', cfg)).toBe('claude-code');
  });
});

describe('IntelligenceRouter — dispatch', () => {
  it('unconfigured: every call goes to the default provider, no other provider is ever built', async () => {
    const { router, defaultProvider, buildProvider } = makeRouter({ config: undefined });
    const r = await router.evaluate('p', { attribution: { component: 'MessageSentinel' } });
    expect(r).toBe('claude');
    expect(defaultProvider.calls).toEqual(['MessageSentinel']);
    expect(buildProvider).not.toHaveBeenCalled();
  });

  it('routes a sentinel to codex (a DIFFERENT provider instance) while default stays on claude', async () => {
    const codex = fakeProvider('codex');
    const { router, defaultProvider } = makeRouter({
      config: { categories: { sentinel: 'codex-cli' } },
      built: { 'codex-cli': codex },
    });
    // sentinel → codex
    expect(await router.evaluate('p', { attribution: { component: 'PresenceProxy' } })).toBe('codex');
    // a non-sentinel (other) → default claude
    expect(await router.evaluate('p', { attribution: { component: 'SomethingUnknown' } })).toBe('claude');
    expect(codex.calls).toEqual(['PresenceProxy']);
    expect(defaultProvider.calls).toEqual(['SomethingUnknown']);
  });

  it('explicit attribution.category overrides the registry', async () => {
    const codex = fakeProvider('codex');
    const { router } = makeRouter({
      config: { categories: { gate: 'codex-cli' } },
      built: { 'codex-cli': codex },
    });
    // MessageSentinel is a 'sentinel' in the registry, but we force category 'gate'
    const r = await router.evaluate('p', { attribution: { component: 'MessageSentinel', category: 'gate' } });
    expect(r).toBe('codex');
  });

  it('caches the per-framework provider (build once across calls)', async () => {
    const codex = fakeProvider('codex');
    const { router, buildProvider } = makeRouter({
      config: { categories: { sentinel: 'codex-cli' } },
      built: { 'codex-cli': codex },
    });
    await router.evaluate('p', { attribution: { component: 'PresenceProxy' } });
    await router.evaluate('p', { attribution: { component: 'MessageSentinel' } });
    expect(buildProvider).toHaveBeenCalledTimes(1);
  });
});

describe('IntelligenceRouter — exact required route', () => {
  const route: IntelligenceOptions = {
    model: 'gpt-6-astra', strictModelPin: true,
    requiredRoute: { framework: 'codex-cli', modelId: 'gpt-6-astra' },
    attribution: { component: 'FeedbackTriageArbiter', category: 'gate', gating: true },
  };

  it('uses Codex and the exact model even without a routing config', async () => {
    const observed: IntelligenceOptions[] = [];
    const codex: IntelligenceProvider = { frameworkId: 'codex-cli', evaluate: async (_prompt, options) => {
      observed.push(options!); return 'codex';
    } };
    const { router, defaultProvider } = makeRouter({ built: { 'codex-cli': codex } });
    expect(await router.evaluate('p', route)).toBe('codex');
    expect(observed).toMatchObject([{ model: 'gpt-6-astra', strictModelPin: true }]);
    expect(defaultProvider.calls).toEqual([]);
  });

  it('fails before spend if the required provider is unavailable or the pin is invalid', async () => {
    const { router, defaultProvider } = makeRouter({});
    await expect(router.evaluate('p', route)).rejects.toThrow('required framework');
    await expect(router.evaluate('p', { ...route, strictModelPin: false })).rejects.toThrow('invalid required route');
    expect(defaultProvider.calls).toEqual([]);
  });

  it('refuses a provider whose concrete implementation identity is not verified', async () => {
    const unmarked = fakeProvider('unverified');
    const { router, defaultProvider } = makeRouter({ built: { 'codex-cli': unmarked } });
    await expect(router.evaluate('p', route)).rejects.toThrow('provider identity unverified');
    expect(unmarked.calls).toEqual([]);
    expect(defaultProvider.calls).toEqual([]);
  });

  it('does not enter a configured failure swap after a Codex error', async () => {
    const codex: IntelligenceProvider = { frameworkId: 'codex-cli', evaluate: async () => { throw new Error('quota'); } };
    const { router, defaultProvider } = makeRouter({
      config: { categories: { gate: 'claude-code' }, failureSwap: ['claude-code'] },
      built: { 'codex-cli': codex },
    });
    await expect(router.evaluate('p', route)).rejects.toThrow('quota');
    expect(defaultProvider.calls).toEqual([]);
  });
});

describe('IntelligenceRouter — fallback (D4)', () => {
  it('binary missing + fallback default: degrades to default provider and reports', async () => {
    const onDegrade = vi.fn();
    const { router, defaultProvider } = makeRouter({
      config: { categories: { sentinel: 'codex-cli' }, fallback: 'default' },
      built: { 'codex-cli': null }, // codex binary missing
      onDegrade,
    });
    const r = await router.evaluate('p', { attribution: { component: 'PresenceProxy' } });
    expect(r).toBe('claude'); // degraded to default
    expect(defaultProvider.calls).toEqual(['PresenceProxy']);
    expect(onDegrade).toHaveBeenCalledTimes(1);
    expect(onDegrade.mock.calls[0][0]).toMatchObject({ from: 'codex-cli', to: 'claude-code' });
  });

  it('binary missing + fallback none: throws (strict)', async () => {
    const { router } = makeRouter({
      config: { categories: { sentinel: 'codex-cli' }, fallback: 'none' },
      built: { 'codex-cli': null },
    });
    await expect(router.evaluate('p', { attribution: { component: 'PresenceProxy' } })).rejects.toThrow(/unavailable/);
  });
});

describe('IntelligenceRouter — live config (hot, no restart)', () => {
  it('a config change is reflected on the next call', async () => {
    const codex = fakeProvider('codex');
    const defaultProvider = fakeProvider('claude');
    let cfg: ComponentFrameworksConfig | undefined = undefined;
    const router = new IntelligenceRouter({
      defaultProvider,
      defaultFramework: 'claude-code',
      resolveConfig: () => cfg,
      buildProvider: () => codex,
    });
    // before config: default
    expect(await router.evaluate('p', { attribution: { component: 'PresenceProxy' } })).toBe('claude');
    // flip config live
    cfg = { categories: { sentinel: 'codex-cli' } };
    expect(await router.evaluate('p', { attribution: { component: 'PresenceProxy' } })).toBe('codex');
  });
});

describe('IntelligenceRouter — for() diagnostic surface', () => {
  it('reports resolved framework + availability per component', () => {
    const codex = fakeProvider('codex');
    const { router } = makeRouter({
      config: { categories: { sentinel: 'codex-cli' } },
      built: { 'codex-cli': codex },
    });
    expect(router.for('PresenceProxy')).toMatchObject({ category: 'sentinel', framework: 'codex-cli', available: true });
    expect(router.for('SomethingUnknown')).toMatchObject({ category: 'other', framework: 'claude-code', available: true });
  });

  it('reports available:false when the routed framework binary is missing', () => {
    const { router } = makeRouter({
      config: { categories: { sentinel: 'codex-cli' } },
      built: { 'codex-cli': null },
    });
    expect(router.for('PresenceProxy')).toMatchObject({ framework: 'codex-cli', available: false });
  });
});

describe('IntelligenceRouter — failure-swap (No Silent Degradation to Brittle Fallback)', () => {
  const throwing = (msg = 'provider down'): IntelligenceProvider => ({
    async evaluate() { throw new Error(msg); },
  });
  function okProvider(label: string) {
    const state = { calls: 0 };
    const provider: IntelligenceProvider = { async evaluate() { state.calls++; return label; } };
    return { provider, state };
  }
  function router(opts: {
    defaultProvider: IntelligenceProvider;
    built?: Partial<Record<IntelligenceFramework, IntelligenceProvider | null>>;
    config?: ComponentFrameworksConfig;
    onDegrade?: (i: unknown) => void;
  }) {
    return new IntelligenceRouter({
      defaultProvider: opts.defaultProvider,
      defaultFramework: 'claude-code',
      resolveConfig: () => opts.config,
      buildProvider: (fw: IntelligenceFramework) => opts.built?.[fw] ?? null,
      onDegrade: opts.onDegrade as never,
    });
  }
  const gating = { attribution: { component: 'ExternalOperationGate', gating: true } } as IntelligenceOptions;
  const notGating = { attribution: { component: 'ExternalOperationGate' } } as IntelligenceOptions;

  it('swaps a gating call to the next healthy framework when the primary fails', async () => {
    const codex = okProvider('codex');
    const degrades: unknown[] = [];
    const r = router({ defaultProvider: throwing('claude rate-limited'), built: { 'codex-cli': codex.provider }, config: { failureSwap: ['codex-cli'] }, onDegrade: (i) => degrades.push(i) });
    expect(await r.evaluate('p', gating)).toBe('codex');
    expect(codex.state.calls).toBe(1);
    expect(degrades).toHaveLength(1);
  });

  it('fails CLOSED (re-throws) when the primary AND every swap target are down', async () => {
    const r = router({ defaultProvider: throwing(), built: { 'codex-cli': throwing() }, config: { failureSwap: ['codex-cli'] } });
    await expect(r.evaluate('p', gating)).rejects.toThrow();
  });

  it('does NOT swap a NON-gating call (keeps today’s propagate-to-heuristic; no herd)', async () => {
    const codex = okProvider('codex');
    const r = router({ defaultProvider: throwing(), built: { 'codex-cli': codex.provider }, config: { failureSwap: ['codex-cli'] } });
    await expect(r.evaluate('p', notGating)).rejects.toThrow();
    expect(codex.state.calls).toBe(0);
  });

  it('does NOT swap when no failureSwap is configured', async () => {
    const codex = okProvider('codex');
    const r = router({ defaultProvider: throwing(), built: { 'codex-cli': codex.provider }, config: {} });
    await expect(r.evaluate('p', gating)).rejects.toThrow();
    expect(codex.state.calls).toBe(0);
  });

  it('skips a swap target whose circuit is open and uses the next healthy one (herd-aware)', async () => {
    const pi = okProvider('pi');
    const r = router({ defaultProvider: throwing(), built: { 'codex-cli': throwing('codex circuit open'), 'pi-cli': pi.provider }, config: { failureSwap: ['codex-cli', 'pi-cli'] } });
    expect(await r.evaluate('p', gating)).toBe('pi');
    expect(pi.state.calls).toBe(1);
  });

  it('unconfigured (no routing) leaves a gating call exactly as today — error propagates', async () => {
    const r = router({ defaultProvider: throwing(), config: undefined });
    await expect(r.evaluate('p', gating)).rejects.toThrow();
  });
});
