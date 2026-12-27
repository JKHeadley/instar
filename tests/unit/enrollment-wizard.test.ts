/**
 * Unit tests for EnrollmentWizard (P2.1). Hermetic: injected login-driver +
 * injected clock + temp-dir store. No spawning, no network, no OAuth. Covers
 * start (drive→store), the auto-reissue-expired sweep (the pi-live-test gap),
 * driver-failure resilience, default flow kind per provider, and complete.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PendingLoginStore } from '../../src/core/PendingLoginStore.js';
import { EnrollmentWizard, EnrollmentDriveError, type LoginArtifact, type LoginDriver } from '../../src/core/EnrollmentWizard.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const T0 = Date.parse('2026-06-07T00:00:00Z');

describe('EnrollmentWizard', () => {
  let dir: string;
  let clock: number;
  let store: PendingLoginStore;
  let driveCalls: number;

  function wizard(artifacts: LoginArtifact[] | (() => Promise<LoginArtifact>)) {
    driveCalls = 0;
    const queue = Array.isArray(artifacts) ? [...artifacts] : null;
    const driveLogin = async () => {
      driveCalls++;
      if (typeof artifacts === 'function') return artifacts();
      return queue!.shift() ?? { verificationUrl: 'https://example/fallback', userCode: 'FALL-BACK', ttlMs: 15 * 60_000 };
    };
    return new EnrollmentWizard({ store, driveLogin, now: () => clock });
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-'));
    clock = T0;
    store = new PendingLoginStore({ stateDir: dir, now: () => clock });
  });
  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/enrollment-wizard.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('default flow kind: Codex=device-code, others=url-code-paste', () => {
    expect(EnrollmentWizard.defaultKind('openai')).toBe('device-code');
    expect(EnrollmentWizard.defaultKind('anthropic')).toBe('url-code-paste');
    expect(EnrollmentWizard.defaultKind('github-copilot')).toBe('url-code-paste');
    // Round-12 (grok-build spec §3.3): xAI's login is `grok login --device-auth`
    // — a flow whose whole point is the CODE. Falling into the url-code-paste
    // branch handed the operator's phone a verification URL with no code at all,
    // which is unusable; only the login COMMAND had been wired.
    expect(EnrollmentWizard.defaultKind('xai')).toBe('device-code');
  });

  it('start attaches NO flow notice on any enrollment (the two-codes disclaimer is retired)', async () => {
    const claude = wizard([{ verificationUrl: 'https://claude.com/oauth/authorize?code=abc', ttlMs: 15 * 60_000 }]);
    const cl = await claude.start({ id: 'sagemind-1', label: 'SageMind - Justin', provider: 'anthropic', framework: 'claude-code' });
    expect(cl.kind).toBe('url-code-paste');
    expect(cl.notice).toBeUndefined();
    expect(claude.pending()[0].notice).toBeUndefined();

    const codex = wizard([{ verificationUrl: 'https://auth.openai.com/codex/device', userCode: '7DAU-W4XJA', ttlMs: 15 * 60_000 }]);
    const cx = await codex.start({ id: 'codex-1', label: 'codex', provider: 'openai', framework: 'codex-cli' });
    expect(cx.kind).toBe('device-code');
    expect(cx.notice).toBeUndefined();
  });

  it('start drives the login + stores the public code/URL with TTL', async () => {
    const w = wizard([{ verificationUrl: 'https://auth.openai.com/codex/device', userCode: '7DAU-W4XJA', ttlMs: 15 * 60_000 }]);
    const l = await w.start({ id: 'codex-1', label: 'codex', provider: 'openai', framework: 'codex-cli' });
    expect(l.kind).toBe('device-code');
    expect(l.userCode).toBe('7DAU-W4XJA');
    expect(l.status).toBe('pending');
    expect(driveCalls).toBe(1);
    expect(w.pending().map(x => x.id)).toEqual(['codex-1']);
  });

  it('auto-reissues an EXPIRED login (the pi-live-test gap) with a fresh code', async () => {
    const w = wizard([
      { verificationUrl: 'https://auth.openai.com/codex/device', userCode: '7DAU-W4XJA', ttlMs: 15 * 60_000 },
      { verificationUrl: 'https://auth.openai.com/codex/device', userCode: '7EHB-L23HC', ttlMs: 15 * 60_000 }, // the re-issue
    ]);
    await w.start({ id: 'codex-1', label: 'codex', provider: 'openai', framework: 'codex-cli' });
    // Nothing to reissue while valid.
    clock = T0 + 5 * 60_000;
    expect(await w.reissueExpired()).toEqual([]);
    // Past TTL → auto-reissue.
    clock = T0 + 16 * 60_000;
    const reissued = await w.reissueExpired();
    expect(reissued).toHaveLength(1);
    expect(reissued[0].userCode).toBe('7EHB-L23HC');
    expect(reissued[0].reissueCount).toBe(1);
    expect(driveCalls).toBe(2); // start + one reissue
    // Now valid again → pending surface shows the fresh code.
    expect(w.pending()[0].userCode).toBe('7EHB-L23HC');
  });

  it('auto-reissue refreshes the stored link without browser-open consent', async () => {
    const requests: Parameters<LoginDriver>[0][] = [];
    const w = new EnrollmentWizard({
      store, now: () => clock,
      driveLogin: async (req) => {
        requests.push(req);
        return { verificationUrl: `https://claude.com/oauth/${requests.length}`, ttlMs: 15 * 60_000 };
      },
    });
    await w.start({ id: 'claude-1', label: 'Claude', provider: 'anthropic', framework: 'claude-code' });
    clock = T0 + 16 * 60_000;
    const renewed = await w.reissueExpired();
    expect(requests.map((r) => r.openBrowser)).toEqual([true, false]);
    expect(renewed[0].verificationUrl).toBe('https://claude.com/oauth/2');
    expect(store.get('claude-1')?.verificationUrl).toBe('https://claude.com/oauth/2');
  });

  it('restores a durable pending flow after restart with a fresh artifact and no browser pop', async () => {
    const requests: Parameters<LoginDriver>[0][] = [];
    const first = new EnrollmentWizard({
      store, now: () => clock,
      driveLogin: async () => ({
        verificationUrl: 'https://claude.com/oauth/old',
        ttlMs: 15 * 60_000,
      }),
    });
    await first.start({
      id: 'claude-1', label: 'Claude', provider: 'anthropic',
      framework: 'claude-code', configHome: '/tmp/claude-1',
    });

    // A new process loads the same durable store, but its old pane no longer
    // exists. Boot recovery must re-drive it before traffic is served.
    const restartedStore = new PendingLoginStore({ stateDir: dir, now: () => clock });
    const restarted = new EnrollmentWizard({
      store: restartedStore, now: () => clock,
      driveLogin: async (req) => {
        requests.push(req);
        return { verificationUrl: 'https://claude.com/oauth/fresh', ttlMs: 15 * 60_000 };
      },
    });
    const recovered = await restarted.recoverAfterRestart();

    expect(recovered).toHaveLength(1);
    expect(recovered[0].verificationUrl).toBe('https://claude.com/oauth/fresh');
    expect(recovered[0].reissueCount).toBe(1);
    expect(requests[0].openBrowser).toBe(false);
  });

  it('refreshes a live-but-dead-pane flow and leaves terminal flows untouched', async () => {
    const w = wizard([
      { verificationUrl: 'https://claude.com/oauth/old', ttlMs: 15 * 60_000 },
      { verificationUrl: 'https://claude.com/oauth/fresh', ttlMs: 15 * 60_000 },
    ]);
    await w.start({ id: 'claude-1', label: 'Claude', provider: 'anthropic', framework: 'claude-code' });
    expect((await w.refresh('claude-1'))?.verificationUrl).toBe('https://claude.com/oauth/fresh');
    w.complete('claude-1');
    expect(await w.refresh('claude-1')).toBeNull();
  });

  it('a driver failure during reissue is skipped (sweep continues, login stays expired)', async () => {
    let n = 0;
    const w = wizard(async () => {
      n++;
      if (n === 1) return { verificationUrl: 'https://u', userCode: 'AAAA-BBBB', ttlMs: 15 * 60_000 };
      throw new Error('login flow timed out');
    });
    await w.start({ id: 'codex-1', label: 'codex', provider: 'openai', framework: 'codex-cli' });
    clock = T0 + 16 * 60_000;
    const reissued = await w.reissueExpired();
    expect(reissued).toEqual([]);              // driver threw → nothing reissued
    expect(store.get('codex-1')?.status).toBe('expired'); // left expired for next sweep
  });

  it('complete marks the login done (and it leaves the pending surface)', async () => {
    const w = wizard([{ verificationUrl: 'https://u', userCode: 'AAAA-BBBB' }]);
    await w.start({ id: 'codex-1', label: 'codex', provider: 'openai', framework: 'codex-cli' });
    expect(w.complete('codex-1')?.status).toBe('completed');
    expect(w.pending()).toEqual([]);
  });

  // ── Onboarding-safe enrollment (2026-06-09 incident) ──────────────
  // `claude auth login` is headless-only: it stores tokens but never sets the
  // interactive first-launch flags, so a freshly-enrolled home wedges the
  // first interactive session pinned/swapped onto it. complete() must seed
  // the flags for claude-code enrollments with a config home.

  function wizardWithReadySpy(artifacts: LoginArtifact[], ready?: (h: string) => { patched: boolean; reason: string }) {
    const readyCalls: string[] = [];
    const queue = [...artifacts];
    const w = new EnrollmentWizard({
      store,
      driveLogin: async () => queue.shift() ?? { verificationUrl: 'https://u', ttlMs: 15 * 60_000 },
      now: () => clock,
      ensureReady: (h: string) => {
        readyCalls.push(h);
        return ready ? ready(h) : { patched: true, reason: 'seeded' };
      },
    });
    return { w, readyCalls };
  }

  it('complete seeds interactive-readiness for a claude-code login with a configHome', async () => {
    const { w, readyCalls } = wizardWithReadySpy([{ verificationUrl: 'https://claude.com/oauth', ttlMs: 15 * 60_000 }]);
    await w.start({ id: 'sm-1', label: 'SageMind - Justin', provider: 'anthropic', framework: 'claude-code', configHome: '/Users/x/.claude-sm' });
    expect(w.complete('sm-1')?.status).toBe('completed');
    expect(readyCalls).toEqual(['/Users/x/.claude-sm']);
  });

  it('complete does NOT seed for a codex login or a login without a configHome', async () => {
    const { w, readyCalls } = wizardWithReadySpy([
      { verificationUrl: 'https://auth.openai.com/codex/device', userCode: 'AAAA-BBBB', ttlMs: 15 * 60_000 },
      { verificationUrl: 'https://claude.com/oauth', ttlMs: 15 * 60_000 },
    ]);
    await w.start({ id: 'codex-1', label: 'codex', provider: 'openai', framework: 'codex-cli', configHome: '/Users/x/.codex-2' });
    await w.start({ id: 'claude-default', label: 'claude', provider: 'anthropic', framework: 'claude-code' });
    w.complete('codex-1');
    w.complete('claude-default');
    expect(readyCalls).toEqual([]);
  });

  it('a seeding failure never blocks completion (fail-safe — launch paths re-ensure)', async () => {
    const { w } = wizardWithReadySpy(
      [{ verificationUrl: 'https://claude.com/oauth', ttlMs: 15 * 60_000 }],
      () => ({ patched: false, reason: 'unreadable' }),
    );
    await w.start({ id: 'sm-1', label: 'SageMind', provider: 'anthropic', framework: 'claude-code', configHome: '/Users/x/.claude-sm' });
    expect(w.complete('sm-1')?.status).toBe('completed');
  });

  it('default ensureReady is the REAL util: complete() lands the flags on disk', async () => {
    const configHome = path.join(dir, '.claude-enrolled');
    fs.mkdirSync(configHome);
    fs.writeFileSync(path.join(configHome, '.claude.json'), JSON.stringify({ oauthAccount: { accountUuid: 'u-1' } }));
    const w = new EnrollmentWizard({
      store,
      driveLogin: async () => ({ verificationUrl: 'https://claude.com/oauth', ttlMs: 15 * 60_000 }),
      now: () => clock,
    });
    await w.start({ id: 'sm-1', label: 'SageMind', provider: 'anthropic', framework: 'claude-code', configHome });
    w.complete('sm-1');
    const cfg = JSON.parse(fs.readFileSync(path.join(configHome, '.claude.json'), 'utf-8'));
    expect(cfg.hasCompletedOnboarding).toBe(true);
    expect(cfg.bypassPermissionsModeAccepted).toBe(true);
    expect(cfg.hasTrustDialogAccepted).toBe(true);
    expect(cfg.oauthAccount).toEqual({ accountUuid: 'u-1' }); // untouched
  });

  // ── WS5.2 §5.3 step 3 / S7 — completeFollowMe (email-validation gate) ───────────────
  describe('completeFollowMe (email-validation-before-selectable)', () => {
    // Pre-issue a follow-me pending login carrying the operator-expected email.
    function issueFollowMe(expectedEmail: string | undefined, configHome = '/x/.claude-fm') {
      store.issue({
        id: 'fm-1',
        label: 'main',
        provider: 'anthropic',
        framework: 'claude-code',
        kind: 'url-code-paste',
        configHome,
        verificationUrl: 'https://claude.com/oauth',
        ...(expectedEmail !== undefined ? { expectedEmail } : {}),
        ...(expectedEmail !== undefined ? { authRevisionBaseline: 'before' } : {}),
      });
    }
    function build(opts: {
      oracle?: { resolveSlotTenant: (slot: string) => Promise<{ email?: string; unavailable?: boolean; reason?: string }> };
      emitAttention?: (item: { id: string; title: string; body: string; priority: 'high'; source: 'agent' }) => void;
      authRevisionWitness?: () => Promise<string | null> | string | null;
      ensureReady?: (configHome: string) => { patched: boolean; reason: string };
    }) {
      return new EnrollmentWizard({
        store,
        driveLogin: async () => ({ verificationUrl: 'https://claude.com/oauth', ttlMs: 15 * 60_000 }),
        now: () => clock,
        oracle: opts.oracle,
        emitAttention: opts.emitAttention,
        authRevisionWitness: opts.authRevisionWitness,
        ensureReady: opts.ensureReady,
      });
    }

    it('(a) matching email → validated, returns the email, no attention', async () => {
      issueFollowMe('j@x.com');
      const emit = vi.fn();
      const w = build({ oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) }, emitAttention: emit });
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('validated');
      if (r.outcome === 'validated') expect(r.email).toBe('j@x.com');
      expect(emit).not.toHaveBeenCalled();
      // the login was still completed (sync complete() ran)
      expect(store.get('fm-1')?.status).toBe('completed');
    });

    it('(b) mismatched email → held + HIGH attention emitted + not validated', async () => {
      issueFollowMe('approved@x.com');
      const emit = vi.fn();
      const w = build({ oracle: { resolveSlotTenant: async () => ({ email: 'attacker@evil.com' }) }, emitAttention: emit });
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('held');
      if (r.outcome === 'held') expect(r.reason).toBe('email-mismatch');
      expect(emit).toHaveBeenCalledTimes(1);
      expect(emit.mock.calls[0][0]).toMatchObject({ priority: 'high', source: 'agent' });
    });

    it('(b2) a held verdict carries BOTH account emails (expected + got) so the surface can name them — topic 29836 D3', async () => {
      issueFollowMe('approved@x.com');
      const w = build({ oracle: { resolveSlotTenant: async () => ({ email: 'other@x.com' }) } });
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('held');
      if (r.outcome === 'held') {
        expect(r.expected).toBe('approved@x.com');
        expect(r.got).toBe('other@x.com');
      }
    });

    it('(b3) an oracle-unavailable held carries got:null (honest "couldn\'t confirm"), never a fabricated email', async () => {
      issueFollowMe('approved@x.com');
      const w = build({ oracle: { resolveSlotTenant: async () => ({ unavailable: true, reason: 'probe down' }) } });
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('held');
      if (r.outcome === 'held') {
        expect(r.got).toBeNull();
        expect(r.expected).toBe('approved@x.com');
      }
    });

    it('(c) oracle unavailable → held (fail-closed)', async () => {
      issueFollowMe('j@x.com');
      const emit = vi.fn();
      const w = build({ oracle: { resolveSlotTenant: async () => ({ unavailable: true, reason: '401' }) }, emitAttention: emit });
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('held');
      if (r.outcome === 'held') expect(r.reason).toBe('missing-completed-email');
      expect(emit).toHaveBeenCalledTimes(1);
    });

    it('(c2) no oracle configured → held (fail-closed)', async () => {
      issueFollowMe('j@x.com');
      const w = build({});
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('held');
    });

    it('(c3) oracle throws → held (fail-closed, never crashes)', async () => {
      issueFollowMe('j@x.com');
      const w = build({ oracle: { resolveSlotTenant: async () => { throw new Error('boom'); } } });
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('held');
    });

    it('(c4) missing operator-expected email → held (fail-closed even on a real probe)', async () => {
      issueFollowMe(undefined);
      const w = build({ oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) } });
      const r = await w.completeFollowMe('fm-1', 'the Mini');
      expect(r.outcome).toBe('held');
      if (r.outcome === 'held') expect(r.reason).toBe('missing-expected-email');
    });

    it('(d) unknown id → not-found', async () => {
      const w = build({ oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) } });
      const r = await w.completeFollowMe('nope', 'the Mini');
      expect(r.outcome).toBe('not-found');
    });

    // ── D5 (topic 29836) — the already-authorized short-circuit completion sweep ──
    describe('sweepFollowMeCompletions', () => {
      it('captures the auth revision before driving a follow-me login', async () => {
        const order: string[] = [];
        const w = new EnrollmentWizard({
          store,
          now: () => clock,
          authRevisionWitness: async () => { order.push('baseline'); return 'before'; },
          driveLogin: async () => {
            order.push('drive');
            return { verificationUrl: 'https://claude.com/oauth', ttlMs: 15 * 60_000 };
          },
        });

        await w.start({
          id: 'fm-1', label: 'main', provider: 'anthropic', framework: 'claude-code',
          configHome: '/x/.claude-fm', expectedEmail: 'j@x.com',
        });

        expect(order).toEqual(['baseline', 'drive']);
        expect(store.get('fm-1')?.authRevisionBaseline).toBe('before');
      });

      it('a landed credential + matching identity → validated + onValidated (pool add) called', async () => {
        issueFollowMe('j@x.com');
        const onValidated = vi.fn();
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: () => 'after',
        });
        const results = await w.sweepFollowMeCompletions({
          onValidated,
        });
        expect(results).toEqual([{ id: 'fm-1', outcome: 'validated' }]);
        expect(onValidated).toHaveBeenCalledTimes(1);
        expect(onValidated.mock.calls[0][1]).toBe('j@x.com');
        expect(store.get('fm-1')?.status).toBe('completed');
      });

      it('a landed credential with a MISMATCHED identity → held, onValidated NOT called (fail-closed)', async () => {
        issueFollowMe('approved@x.com');
        const onValidated = vi.fn();
        const emit = vi.fn();
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'other@x.com' }) },
          emitAttention: emit,
          authRevisionWitness: () => 'after',
        });
        const results = await w.sweepFollowMeCompletions({ onValidated });
        expect(results).toEqual([{ id: 'fm-1', outcome: 'held' }]);
        expect(onValidated).not.toHaveBeenCalled();
        expect(emit).toHaveBeenCalledTimes(1); // HIGH attention item raised
      });

      it('no landed credential → untouched (the login stays pending for the code paste-back)', async () => {
        issueFollowMe('j@x.com');
        const onValidated = vi.fn();
        const w = build({ oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) } });
        const results = await w.sweepFollowMeCompletions({ onValidated });
        expect(results).toEqual([]);
        expect(onValidated).not.toHaveBeenCalled();
        expect(store.get('fm-1')?.status).toBe('pending');
      });

      it('a NON-follow-me login (no expectedEmail) is never swept (its completion stays explicit)', async () => {
        store.issue({
          id: 'plain-1', label: 'plain', provider: 'anthropic', framework: 'claude-code',
          kind: 'url-code-paste', configHome: '/x/.claude-plain', verificationUrl: 'https://claude.com/oauth',
        });
        const onValidated = vi.fn();
        const w = build({ oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) } });
        const results = await w.sweepFollowMeCompletions({ onValidated });
        expect(results).toEqual([]);
        expect(store.get('plain-1')?.status).toBe('pending');
      });

      it('an auth revision probe that THROWS is treated as not-ready (never crashes the sweep)', async () => {
        issueFollowMe('j@x.com');
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: () => { throw new Error('keychain boom'); },
        });
        const results = await w.sweepFollowMeCompletions({
          onValidated: vi.fn(),
        });
        expect(results).toEqual([]);
        expect(store.get('fm-1')?.status).toBe('pending');
      });

      it('an unchanged existing credential is never mistaken for completion', async () => {
        issueFollowMe('j@x.com');
        const onValidated = vi.fn();
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: () => 'before',
        });

        const results = await w.sweepFollowMeCompletions({ onValidated });

        expect(results).toEqual([]);
        expect(onValidated).not.toHaveBeenCalled();
        expect(store.get('fm-1')?.status).toBe('pending');
      });

      it('a legacy pending login with no captured baseline fails closed', async () => {
        store.issue({
          id: 'legacy', label: 'legacy', provider: 'anthropic', framework: 'claude-code',
          kind: 'url-code-paste', configHome: '/x/.claude-legacy',
          verificationUrl: 'https://claude.com/oauth', expectedEmail: 'j@x.com',
        });
        const onValidated = vi.fn();
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: () => 'after',
        });

        const results = await w.sweepFollowMeCompletions({ onValidated });

        expect(results).toEqual([]);
        expect(onValidated).not.toHaveBeenCalled();
        expect(store.get('legacy')?.status).toBe('pending');
      });

      it('an unreadable baseline recorded as null cannot later masquerade as a credential change', async () => {
        store.issue({
          id: 'unreadable', label: 'unreadable', provider: 'anthropic', framework: 'claude-code',
          kind: 'url-code-paste', configHome: '/x/.claude-unreadable',
          verificationUrl: 'https://claude.com/oauth', expectedEmail: 'j@x.com',
          authRevisionBaseline: null,
        });
        const onValidated = vi.fn();
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: () => 'now-readable',
        });

        expect(await w.sweepFollowMeCompletions({ onValidated })).toEqual([]);
        expect(onValidated).not.toHaveBeenCalled();
        expect(store.get('unreadable')?.status).toBe('pending');
      });

      it('a pool-finalization failure leaves the login pending and retries on the next sweep', async () => {
        issueFollowMe('j@x.com');
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: () => 'after',
        });
        const onValidated = vi.fn()
          .mockImplementationOnce(() => { throw new Error('pool write failed'); })
          .mockImplementationOnce(() => {});

        expect(await w.sweepFollowMeCompletions({ onValidated })).toEqual([]);
        expect(store.get('fm-1')?.status).toBe('pending');
        expect(await w.sweepFollowMeCompletions({ onValidated })).toEqual([{ id: 'fm-1', outcome: 'validated' }]);
        expect(onValidated).toHaveBeenCalledTimes(2);
        expect(store.get('fm-1')?.status).toBe('completed');
      });

      it('concurrent sweeps single-flight one login and finalize it exactly once', async () => {
        issueFollowMe('j@x.com');
        let releaseWitness!: () => void;
        const witnessPaused = new Promise<void>((resolve) => { releaseWitness = resolve; });
        let witnessEntered!: () => void;
        const entered = new Promise<void>((resolve) => { witnessEntered = resolve; });
        const onValidated = vi.fn();
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: async () => { witnessEntered(); await witnessPaused; return 'after'; },
        });

        const first = w.sweepFollowMeCompletions({ onValidated });
        await entered;
        const second = w.sweepFollowMeCompletions({ onValidated });
        releaseWitness();

        expect(await second).toEqual([]);
        expect(await first).toEqual([{ id: 'fm-1', outcome: 'validated' }]);
        expect(onValidated).toHaveBeenCalledTimes(1);
      });

      it('the winning sweep seeds Claude interactive readiness exactly once', async () => {
        issueFollowMe('j@x.com');
        const ensureReady = vi.fn(() => ({ patched: true, reason: 'seeded' }));
        const w = build({
          oracle: { resolveSlotTenant: async () => ({ email: 'j@x.com' }) },
          authRevisionWitness: () => 'after',
          ensureReady,
        });

        expect(await w.sweepFollowMeCompletions({ onValidated: vi.fn() }))
          .toEqual([{ id: 'fm-1', outcome: 'validated' }]);
        expect(await w.sweepFollowMeCompletions({ onValidated: vi.fn() })).toEqual([]);
        expect(ensureReady).toHaveBeenCalledTimes(1);
        expect(ensureReady).toHaveBeenCalledWith('/x/.claude-fm');
      });
    });
  });

  // ── WS5.2 R6b — Phase-C headless-enrollment reliability contract ───────────
  describe('R6b: honest failure surface + remote timeout/device-code preference', () => {
    // ── Part 2: honest failure surface (the load-bearing fix) ──
    it('a driveLogin throw during start() raises a typed EnrollmentDriveError (not opaque)', async () => {
      const drive: LoginDriver = async () => { throw new Error('login flow timed out'); };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      await expect(
        w.start({ id: 'fm-1', label: 'main', provider: 'anthropic', framework: 'claude-code', remote: true }),
      ).rejects.toBeInstanceOf(EnrollmentDriveError);
    });

    it('the EnrollmentDriveError carries a code + operator-facing message', async () => {
      const drive: LoginDriver = async () => { throw new Error('underlying detail'); };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      const err = await w.start({ id: 'fm-1', label: 'main', provider: 'anthropic', framework: 'claude-code', remote: true })
        .then(() => null, (e) => e);
      expect(err).toBeInstanceOf(EnrollmentDriveError);
      expect(err.code).toBe('enrollment-drive-failed');
      expect(typeof err.operatorMessage).toBe('string');
      expect(err.operatorMessage.length).toBeGreaterThan(0);
      // the underlying cause is preserved for logs/audit (never the raw operator message)
      expect(err.cause).toBeInstanceOf(Error);
    });

    it('a drive failure NEVER leaves a dangling/stuck pending-login (store stays empty)', async () => {
      const drive: LoginDriver = async () => { throw new Error('network stalled'); };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      await expect(
        w.start({ id: 'fm-1', label: 'main', provider: 'anthropic', framework: 'claude-code', remote: true }),
      ).rejects.toBeInstanceOf(EnrollmentDriveError);
      // The invariant: store is written ONLY after a successful drive → nothing dangling.
      expect(store.size()).toBe(0);
      expect(store.get('fm-1')).toBeNull();
      expect(w.pending()).toEqual([]);
    });

    it('the honest-failure surface applies to LOCAL (non-remote) starts too', async () => {
      const drive: LoginDriver = async () => { throw new Error('boom'); };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      await expect(
        w.start({ id: 'codex-1', label: 'codex', provider: 'openai', framework: 'codex-cli' }),
      ).rejects.toBeInstanceOf(EnrollmentDriveError);
      expect(store.size()).toBe(0);
    });

    // ── Part 3: device-code preference for remote ──
    it('remoteKind prefers device-code for OpenAI; keeps url-code-paste for Claude', () => {
      expect(EnrollmentWizard.remoteKind('openai')).toBe('device-code');
      expect(EnrollmentWizard.remoteKind('anthropic')).toBe('url-code-paste');
      expect(EnrollmentWizard.remoteKind('xai')).toBe('device-code');
    });

    it('a remote OpenAI start uses device-code (single-code Phase-C default)', async () => {
      let seenKind: string | undefined;
      const drive: LoginDriver = async (req) => {
        seenKind = req.kind;
        return { verificationUrl: 'https://auth.openai.com/codex/device', userCode: '7DAU-W4XJA', ttlMs: 15 * 60_000 };
      };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      const l = await w.start({ id: 'codex-r', label: 'codex', provider: 'openai', framework: 'codex-cli', remote: true });
      expect(seenKind).toBe('device-code');
      expect(l.kind).toBe('device-code');
    });

    it('a remote Claude start stays url-code-paste (no single-code flow), with no flow notice', async () => {
      let seenKind: string | undefined;
      const drive: LoginDriver = async (req) => {
        seenKind = req.kind;
        return { verificationUrl: 'https://claude.ai/oauth/authorize?code=true', ttlMs: 15 * 60_000 };
      };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      const l = await w.start({ id: 'claude-r', label: 'main', provider: 'anthropic', framework: 'claude-code', remote: true });
      expect(seenKind).toBe('url-code-paste');
      expect(l.notice).toBeUndefined();
    });

    it('an explicit kind always wins over the remote preference', async () => {
      let seenKind: string | undefined;
      const drive: LoginDriver = async (req) => {
        seenKind = req.kind;
        return { verificationUrl: 'https://auth.openai.com/codex/device', userCode: '7DAU-W4XJA', ttlMs: 15 * 60_000 };
      };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      await w.start({ id: 'x', label: 'x', provider: 'openai', framework: 'codex-cli', remote: true, kind: 'url-code-paste' });
      expect(seenKind).toBe('url-code-paste');
    });

    // ── The browser: a person elsewhere gets the link, never a window on this machine ──
    const startAndSee = async (given: { remote?: boolean; openBrowser?: boolean }) => {
      const asked: (boolean | undefined)[] = [];
      const w = new EnrollmentWizard({
        store, now: () => clock,
        driveLogin: async (req) => {
          asked.push(req.openBrowser);
          return { verificationUrl: 'https://claude.com/oauth/window', ttlMs: 15 * 60_000 };
        },
      });
      const login = await w.start({ id: 'win-1', label: 'example', provider: 'anthropic', framework: 'claude-code', ...given });
      return { asked, link: login.verificationUrl, stored: store.get('win-1')?.verificationUrl };
    };

    it('a remote start opens no browser on this machine and still stores the link', async () => {
      const r = await startAndSee({ remote: true });
      expect(r.asked).toEqual([false]);
      expect(r.link).toBe('https://claude.com/oauth/window');
      expect(r.stored).toBe('https://claude.com/oauth/window');
    });

    it('a remote start stays without a browser even when one is asked for', async () => {
      expect((await startAndSee({ remote: true, openBrowser: true })).asked).toEqual([false]);
    });

    it('a start at this machine opens the browser as before', async () => {
      expect((await startAndSee({})).asked).toEqual([true]);
    });

    it('a start at this machine that is told not to open a browser does not', async () => {
      expect((await startAndSee({ openBrowser: false })).asked).toEqual([false]);
    });

    // ── Part 1: timeout-config resolution (remote = larger budget; local unchanged) ──
    it('a remote start threads the larger scrapeTimeoutMs to the driver', async () => {
      let seenTimeout: number | undefined;
      const drive: LoginDriver = async (req) => {
        seenTimeout = req.scrapeTimeoutMs;
        return { verificationUrl: 'https://auth.openai.com/codex/device', userCode: 'AAAA-BBBB', ttlMs: 15 * 60_000 };
      };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      await w.start({ id: 'r1', label: 'r', provider: 'openai', framework: 'codex-cli', remote: true, remoteScrapeTimeoutMs: 180_000 });
      expect(seenTimeout).toBe(180_000);
    });

    it('a LOCAL start does NOT thread a scrapeTimeoutMs (driver default unchanged)', async () => {
      let seenTimeout: number | undefined = -1;
      const drive: LoginDriver = async (req) => {
        seenTimeout = req.scrapeTimeoutMs;
        return { verificationUrl: 'https://auth.openai.com/codex/device', userCode: 'AAAA-BBBB', ttlMs: 15 * 60_000 };
      };
      const w = new EnrollmentWizard({ store, driveLogin: drive, now: () => clock });
      // remoteScrapeTimeoutMs is supplied but remote is false → it must be ignored.
      await w.start({ id: 'l1', label: 'l', provider: 'openai', framework: 'codex-cli', remoteScrapeTimeoutMs: 180_000 });
      expect(seenTimeout).toBeUndefined();
    });
  });
});

/**
 * A device-code sign-in (Codex, grok) completes INSIDE the CLI: the operator
 * approves at the provider, the CLI writes its credential and exits, and nothing
 * tells instar. Before the credential witness, that login stayed `pending`, its
 * TTL elapsed, and the reissue sweep killed the pane and minted a new code — so a
 * SUCCESSFUL sign-in was destroyed and re-asked forever (33 reissues over 8h,
 * observed live 2026-08-16).
 */
describe('EnrollmentWizard — a login that succeeded without telling instar', () => {
  const T0 = Date.parse('2026-08-16T00:00:00Z');
  let dir: string;
  let clock: number;
  let store: PendingLoginStore;

  function wizard(opts: {
    credentialWitness?: (login: { framework: string; configHome?: string; createdAt: string; kind: string }) => number | null;
    onDrive?: () => void;
  } = {}) {
    return new EnrollmentWizard({
      store,
      now: () => clock,
      driveLogin: async () => {
        opts.onDrive?.();
        return { verificationUrl: 'https://auth.openai.com/codex/device', userCode: 'NEW-CODE1', ttlMs: 15 * 60_000 };
      },
      credentialWitness: opts.credentialWitness as never,
    });
  }

  async function startCodexLogin(w: EnrollmentWizard) {
    return w.start({
      id: 'codex-justin', label: 'Codex', provider: 'openai',
      framework: 'codex-cli', kind: 'device-code', configHome: '/slot/codex',
    });
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-witness-'));
    clock = T0;
    store = new PendingLoginStore({ stateDir: dir, now: () => clock });
  });
  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/enrollment-wizard.test.ts:witness-cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('completes the login instead of killing its pane and minting a new code', async () => {
    let drives = 0;
    // The credential appears five minutes into the flow — the operator approved.
    const w = wizard({ credentialWitness: () => T0 + 5 * 60_000, onDrive: () => { drives++; } });
    await startCodexLogin(w);
    drives = 0; // discount the initial drive; count only re-drives

    clock = T0 + 16 * 60_000; // TTL elapsed
    const reissued = await w.reissueExpired();

    expect(reissued).toEqual([]);
    expect(drives).toBe(0); // the succeeded pane was never destroyed
    expect(store.get('codex-justin')!.status).toBe('completed');
  });

  it('does not mistake a credential that was already in the slot for this sign-in', async () => {
    // Re-enrolling a slot that still holds the PREVIOUS account's credential must
    // not read as instant success — otherwise the pool records an account that
    // never signed in.
    let drives = 0;
    const w = wizard({ credentialWitness: () => T0 - 60 * 60_000, onDrive: () => { drives++; } });
    await startCodexLogin(w);
    drives = 0;

    clock = T0 + 16 * 60_000;
    const reissued = await w.reissueExpired();

    expect(drives).toBe(1);
    expect(reissued).toHaveLength(1);
    expect(store.get('codex-justin')!.status).toBe('pending');
  });

  it('leaves a url-code-paste flow entirely alone', async () => {
    // Claude completes through the dashboard paste-back route, and its slot's
    // credential is rewritten by ordinary token refresh — witnessing it would risk
    // marking a live re-enrolment "done" on an mtime bump that was never this flow.
    let drives = 0;
    const w = wizard({ credentialWitness: () => clock, onDrive: () => { drives++; } });
    await w.start({
      id: 'claude-1', label: 'Claude', provider: 'anthropic',
      framework: 'claude-code', kind: 'url-code-paste', configHome: '/slot/claude',
    });
    drives = 0;

    clock = T0 + 16 * 60_000;
    await w.reissueExpired();

    expect(drives).toBe(1);
    expect(store.get('claude-1')!.status).toBe('pending');
  });

  it.each([
    ['no witness is wired at all', undefined],
    ['the slot holds no credential', () => null],
    ['the probe throws', () => { throw new Error('EACCES'); }],
  ])('re-drives exactly as before when %s', async (_label, witness) => {
    let drives = 0;
    const w = wizard({ credentialWitness: witness as never, onDrive: () => { drives++; } });
    await startCodexLogin(w);
    drives = 0;

    clock = T0 + 16 * 60_000;
    const reissued = await w.reissueExpired();

    // Every uncertainty answers "not succeeded", so the witness can only ever
    // PREVENT a destructive re-ask — never strand the operator on a dead code.
    expect(drives).toBe(1);
    expect(reissued).toHaveLength(1);
  });

  it('protects the restart-recovery and dead-pane paths too, not just TTL expiry', async () => {
    let drives = 0;
    const w = wizard({ credentialWitness: () => T0 + 5 * 60_000, onDrive: () => { drives++; } });
    await startCodexLogin(w);
    drives = 0;

    // recoverAfterRestart() re-drives every non-terminal record at boot; a server
    // bounce must not destroy a sign-in that already succeeded.
    const recovered = await w.recoverAfterRestart();

    expect(recovered).toEqual([]);
    expect(drives).toBe(0);
    expect(store.get('codex-justin')!.status).toBe('completed');
  });
});

describe('EnrollmentWizard — a follow-me login whose account already works (compliance loop G10)', () => {
  // Observed 2026-11-13: Mama PC re-drove a follow-me login for an account that
  // was active and reading quota the whole time, 1113 times in 11 days, because
  // the completion sweep only accepts an auth-revision CHANGE since the latest
  // reissue, and every reissue takes a new baseline.
  const T0 = Date.parse('2026-11-13T00:00:00Z');
  let dir: string;
  let clock: number;
  let store: PendingLoginStore;
  let drives: number;
  let probes: number;

  function wizard(probe: () => Promise<{ email?: string; unavailable?: boolean; reason?: string }>, withOracle = true) {
    return new EnrollmentWizard({
      store,
      now: () => clock,
      driveLogin: async () => { drives++; return { verificationUrl: 'https://claude.com/oauth?n=' + drives, userCode: 'C' + drives, ttlMs: 15 * 60_000 }; },
      ...(withOracle ? { oracle: { resolveSlotTenant: async () => { probes++; return probe(); } } as never } : {}),
      ensureReady: () => ({ patched: false, reason: 'already interactive-ready' }),
    });
  }
  const healthy = { accountIsHealthy: () => true };

  function issue(opts: { expectedEmail?: string; framework?: 'claude-code' | 'codex-cli' } = {}) {
    const codex = opts.framework === 'codex-cli';
    store.issue({
      id: 'sagemind-justin', label: 'sagemind-justin',
      provider: codex ? 'openai' : 'anthropic', framework: opts.framework ?? 'claude-code',
      kind: codex ? 'device-code' : 'url-code-paste', verificationUrl: 'https://claude.com/oauth',
      ...(codex ? { userCode: 'ABCD-EFGH' } : {}),
      configHome: '/home/echo/.claude-followme-sagemind-justin',
      ...('expectedEmail' in opts ? (opts.expectedEmail ? { expectedEmail: opts.expectedEmail } : {}) : { expectedEmail: 'justin@sagemindai.io' }),
      authRevisionBaseline: 'baseline',
      ttlMs: 15 * 60_000,
    });
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-signedin-'));
    clock = T0; drives = 0; probes = 0;
    store = new PendingLoginStore({ stateDir: dir, now: () => clock });
  });
  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/enrollment-wizard.test.ts:signedin-cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('expired Claude login, healthy account, slot answers as expected → closed, no new code, loop over', async () => {
    issue();
    const w = wizard(async () => ({ email: ' Justin@SageMindAI.io ' }));
    clock = T0 + 16 * 60_000;
    expect(await w.reissueExpired(healthy)).toEqual([]);
    expect(drives).toBe(0);
    expect(probes).toBe(1);
    expect(store.get('sagemind-justin')!.status).toBe('completed');
    // The next sweep has nothing to reissue or probe.
    clock = T0 + 40 * 60_000;
    expect(await w.reissueExpired(healthy)).toEqual([]);
    expect(probes).toBe(1);
    expect(drives).toBe(0);
  });

  it('restart recovery closes it instead of re-driving', async () => {
    issue();
    const w = wizard(async () => ({ email: 'justin@sagemindai.io' }));
    expect(await w.recoverAfterRestart(healthy)).toEqual([]);
    expect(drives).toBe(0);
    expect(store.get('sagemind-justin')!.status).toBe('completed');
  });

  it('an account the pool does NOT hold healthy (signed out, drifted, rate-limited) is never probed and is re-driven', async () => {
    issue();
    const w = wizard(async () => ({ email: 'justin@sagemindai.io' }));
    clock = T0 + 16 * 60_000;
    expect((await w.reissueExpired({ accountIsHealthy: () => false })).length).toBe(1);
    expect(probes).toBe(0);
    expect(drives).toBe(1);
    expect(store.get('sagemind-justin')!.status).toBe('pending');
  });

  it('a Codex login is never closed by this path, even when its slot names the expected account', async () => {
    // A Codex slot's identity comes from the id_token on disk, which still names
    // the account after its refresh token died: not proof the sign-in works.
    issue({ framework: 'codex-cli' });
    const w = wizard(async () => ({ email: 'justin@sagemindai.io' }));
    clock = T0 + 16 * 60_000;
    expect((await w.reissueExpired(healthy)).length).toBe(1);
    expect(probes).toBe(0);
    expect(drives).toBe(1);
  });

  it('a DIFFERENT account in the slot → re-driven as before', async () => {
    issue();
    const w = wizard(async () => ({ email: 'echo@sagemindai.io' }));
    clock = T0 + 16 * 60_000;
    expect((await w.reissueExpired(healthy)).map((l) => l.id)).toEqual(['sagemind-justin']);
    expect(drives).toBe(1);
    expect(store.get('sagemind-justin')!.status).toBe('pending');
  });

  for (const [name, make] of [
    ['an unreadable slot', () => wizard(async () => ({ unavailable: true, reason: '401' }))],
    ['a throwing probe', () => wizard(async () => { throw new Error('network'); })],
    ['no oracle', () => wizard(async () => ({ email: 'justin@sagemindai.io' }), false)],
  ] as const) {
    it(`${name} → re-driven as before`, async () => {
      issue();
      const w = make();
      clock = T0 + 16 * 60_000;
      expect((await w.reissueExpired(healthy)).length).toBe(1);
      expect(drives).toBe(1);
    });
  }

  it('a login without an expected email is never probed', async () => {
    issue({ expectedEmail: undefined });
    const w = wizard(async () => ({ email: 'justin@sagemindai.io' }));
    clock = T0 + 16 * 60_000;
    await w.reissueExpired(healthy);
    expect(probes).toBe(0);
    expect(drives).toBe(1);
  });

  it('without the deps (route and dead-pane callers) behaviour is unchanged', async () => {
    issue();
    const w = wizard(async () => ({ email: 'justin@sagemindai.io' }));
    clock = T0 + 16 * 60_000;
    expect((await w.reissueExpired()).length).toBe(1);
    expect(await w.refresh('sagemind-justin')).not.toBeNull();
    expect(probes).toBe(0);
    expect(drives).toBe(2);
  });

  it('a login cancelled while the probe ran stays cancelled', async () => {
    issue();
    const w = wizard(async () => { store.abandon('sagemind-justin'); return { email: 'justin@sagemindai.io' }; });
    clock = T0 + 16 * 60_000;
    // Not closed by this path; the old reissue attempt that follows is refused
    // by the store for a terminal login, so it stays cancelled.
    expect(await w.reissueExpired(healthy)).toEqual([]);
    expect(store.get('sagemind-justin')!.status).toBe('abandoned');
  });

  it('an account that stops being healthy while the probe ran → re-driven, not closed', async () => {
    issue();
    let ok = true;
    const w = wizard(async () => { ok = false; return { email: 'justin@sagemindai.io' }; });
    clock = T0 + 16 * 60_000;
    expect((await w.reissueExpired({ accountIsHealthy: () => ok })).length).toBe(1);
    expect(drives).toBe(1);
    expect(store.get('sagemind-justin')!.status).toBe('pending');
  });

  it('a health check that throws → re-driven as before', async () => {
    issue();
    const w = wizard(async () => ({ email: 'justin@sagemindai.io' }));
    clock = T0 + 16 * 60_000;
    expect((await w.reissueExpired({ accountIsHealthy: () => { throw new Error('pool unreadable'); } })).length).toBe(1);
    expect(probes).toBe(0);
    expect(drives).toBe(1);
  });
});
