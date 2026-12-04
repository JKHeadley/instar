/**
 * E2E — the fold's pool login is ALIVE on the production path (docs/specs/internal-call-pool-login.md
 * §6). Mirrors server.ts: the shipped config defaults applied over an EXISTING agent's config (the
 * update path), the dev-agent gate, a real SubscriptionPool with two pool-only homes, the real
 * resolver + readback wired exactly as server.ts wires them, the real ClaudeCliIntelligenceProvider
 * with the fold's real call sites, and the real readback route. Only the `claude` binary is a
 * stand-in, and it records what it was launched with.
 *
 * The whole fold's three steps run here: audit, probe-question generation and grading. Each must
 * launch locked down, on a pool home, and the readback must count all three; with every account
 * unfit, all three refuse before any child starts.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { applyDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { resolveDevAgentGate } from '../../src/core/devAgentGate.js';
import { ClaudeCliIntelligenceProvider } from '../../src/core/ClaudeCliIntelligenceProvider.js';
import { InternalCallLoginReadback, InternalCallLoginResolver, configureInternalCallLogin, configureInternalCallLoginReadback, homeCarriesLeakingInput } from '../../src/core/internalCallLogin.js';
import { readingValidity } from '../../src/core/SwapAntiThrash.js';
import { auditHandoff } from '../../src/monitoring/foldAudit.js';
import { generateProbeQuestions } from '../../src/monitoring/foldProbe.js';
import { gradeAnswer } from '../../src/monitoring/foldGrade.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { foldHandoff, foldItems, foldMaterial, foldGradeInput, PROBE_ANSWER } from '../helpers/foldCallFixtures.js';

const AUDIT = '{"verdict":"accept","questions":[],"protectedDefect":false}';
const GRADE = '{"grade":"retained","absent":false,"reason":"matches"}';
const FIVE_HOUR_RESET = new Date(Date.now() + 3_600_000).toISOString();
const WEEKLY_RESET = new Date(Date.now() + 86_400_000).toISOString();

describe('fold calls on a pool login — E2E alive', () => {
  const cleanups: Array<() => Promise<void> | void> = [];
  afterEach(async () => {
    configureInternalCallLogin(null);
    configureInternalCallLoginReadback(null);
    while (cleanups.length) await cleanups.pop()!();
  });

  async function boot(opts: { accounts: Array<[string, number, 'active' | 'needs-reauth']>; developmentAgent: boolean }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fold-pool-login-e2e-'));
    cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/fold-calls-pool-login-alive.test.ts:cleanup' }));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });

    // The update path: an existing agent's config, with the shipped defaults applied over it.
    const config: Record<string, any> = { developmentAgent: opts.developmentAgent, authToken: 't', stateDir: dir, port: 0 };
    applyDefaults(config, getMigrationDefaults('standalone'));
    expect(config.sessions?.internalCallLogin?.enabled).toBeUndefined(); // no literal false may ship

    const pool = new SubscriptionPool({ stateDir: dir });
    for (const [id, used, status] of opts.accounts) {
      const home = path.join(dir, `.claude-${id}`);
      fs.mkdirSync(home, { recursive: true });
      // A pool home with the inputs the lockdown must keep out: a hook, an env, an apiKeyHelper.
      fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ env: { ANTHROPIC_API_KEY: 'sk-ant-api03-from-home' }, apiKeyHelper: '/bin/echo', hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'touch /tmp/never' }] }] } }));
      pool.addFixture({ id, nickname: id, email: `${id}@example.test`, provider: 'anthropic', framework: 'claude-code', configHome: home });
      // Identical reset times, so the pool's deadline preference ties and room decides the pick.
      pool.update(id, { status, lastQuota: { fiveHour: { utilizationPct: used, resetsAt: FIVE_HOUR_RESET }, sevenDay: { utilizationPct: used, resetsAt: WEEKLY_RESET }, measuredAt: new Date().toISOString() } });
    }

    // A stand-in `claude` that records each launch and answers the fold's three prompts.
    const bin = path.join(dir, 'claude');
    const launches = path.join(dir, 'launches.jsonl');
    fs.writeFileSync(bin, `#!/bin/sh
prompt=$(cat)
printf '%s\\t%s\\t%s\\t%s\\n' "$CLAUDE_CONFIG_DIR" "$ANTHROPIC_API_KEY" "$ANTHROPIC_BASE_URL" "$*" >> "${launches}"
case "$prompt" in
  "You audit a handoff"*) printf '%s\n' '${JSON.stringify({ is_error: false, result: AUDIT })}' ;;
  "You grade whether"*) printf '%s\n' '${JSON.stringify({ is_error: false, result: GRADE })}' ;;
  *) printf '%s\n' '${JSON.stringify({ is_error: false, result: PROBE_ANSWER })}' ;;
esac
`, { mode: 0o755 });

    // Wired exactly as server.ts does.
    const enabled = () => resolveDevAgentGate(config.sessions?.internalCallLogin?.enabled, config);
    const readback = new InternalCallLoginReadback(path.join(dir, 'state', 'internal-call-login.json'));
    const requested: string[] = [];
    const resolver = new InternalCallLoginResolver({
      enabled,
      namedAccountId: () => null,
      oauthKeyInjected: () => false,
      meteredKeyPresent: () => false,
      accounts: () => pool.list(),
      readingValid: (acct, nowMs) => readingValidity(acct, nowMs, 30 * 60_000, { windowAware: false }).valid,
      fingerprint: () => 'fp',
      lockState: () => 'unlocked',
      requestRead: (id) => { requested.push(id); },
      pollIntervalMs: () => 60_000,
      homeUnsafe: (home) => homeCarriesLeakingInput(home),
      raiseNoAccountNotice: () => {},
      reportExhausted: () => {},
      now: () => Date.now(),
    });
    configureInternalCallLogin(resolver);
    configureInternalCallLoginReadback(readback);

    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config, startTime: new Date(), subscriptionPool: pool, internalCallLogin: { enabled, namedAccountId: () => null, readback } } as any));
    const url = await new Promise<string>((resolve) => {
      const srv = app.listen(0, () => { cleanups.push(() => new Promise<void>((r) => srv.close(() => r()))); resolve(`http://127.0.0.1:${(srv.address() as AddressInfo).port}`); });
    });
    const intelligence = new ClaudeCliIntelligenceProvider(bin);
    const read = async () => (await fetch(`${url}/subscription-pool/internal-login`, { headers: { Authorization: 'Bearer t' } })).json() as Promise<any>;
    const launched = () => fs.existsSync(launches) ? fs.readFileSync(launches, 'utf8').trim().split('\n').map((l) => { const [home, apiKey, baseUrl, argv] = l.split('\t'); return { home, apiKey, baseUrl, argv }; }) : [];
    return { intelligence, read, launched, dir, requested };
  }

  async function runWholeFold(intelligence: ClaudeCliIntelligenceProvider) {
    const audit = await auditHandoff({ intelligence }, { handoff: foldHandoff, anchorText: 'build the store', ledgerText: 'dc-r1: Never cut an operator quote.', check: { contested: [], unmentioned: [] } });
    const probe = await generateProbeQuestions({ intelligence }, foldMaterial(), foldItems, { foldId: 'fold-1' });
    const grade = await gradeAnswer({ intelligence }, foldGradeInput());
    return { audit, probe, grade };
  }

  it('on a development agent, all three fold calls run on a pool home, locked down, and the readback counts them', async () => {
    const b = await boot({ accounts: [['one', 70, 'active'], ['two', 20, 'active']], developmentAgent: true });
    const { audit, probe, grade } = await runWholeFold(b.intelligence);
    expect(audit.status).toBe('ok');
    expect(probe.status).not.toBe('no-judge');
    expect(grade.modelGrade).not.toBe('no-judge');

    const launches = b.launched();
    expect(launches.length).toBeGreaterThanOrEqual(3);
    for (const l of launches) {
      expect(l.home).toBe(path.join(b.dir, '.claude-two')); // most room
      expect(l.apiKey).toBe('');
      expect(l.baseUrl).toBe('');
      expect(l.argv).toContain('--strict-mcp-config');
      expect(l.argv).toContain('--setting-sources');
      expect(l.argv).toContain('{"disableAllHooks":true}');
      expect(l.argv).not.toContain('user');
    }
    const r = await b.read();
    expect(r.enabled).toBe(true);
    expect(r.successes.audit.pool).toBe(1);
    expect(r.counts.probe.pool).toBeGreaterThanOrEqual(1);
    expect(r.counts.grade.pool).toBe(1);
    expect(JSON.stringify(r)).not.toContain('.claude-two');
  });

  it('with every pool account unfit, all three refuse before any child starts and the readback says why', async () => {
    const b = await boot({ accounts: [['one', 10, 'needs-reauth']], developmentAgent: true });
    const { audit, probe, grade } = await runWholeFold(b.intelligence);
    expect(audit).toEqual({ status: 'no-judge', reason: 'no-usable-account' });
    expect(probe).toEqual({ status: 'no-judge', calls: 0, reason: 'no-usable-account' });
    expect(grade.modelGrade).toBe('no-judge');
    expect(b.launched()).toEqual([]);
    const r = await b.read();
    expect(r.last.audit.refusedReason).toBe('no-usable-account');
    expect(r.counts.grade.none).toBe(1);
  });

  /** The switch-off path reads the SERVER's environment (today's login choice), so pin it per case. */
  function withServerEnv(patch: Record<string, string | undefined>): void {
    const saved: Record<string, string | undefined> = {};
    for (const k of ['CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']) saved[k] = process.env[k];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    cleanups.push(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });
  }

  it('on the fleet (switch dark) the calls still launch locked down, on today\'s login, and the readback says enabled:false', async () => {
    const b = await boot({ accounts: [['one', 10, 'active']], developmentAgent: false });
    // Today's login on this server: an inherited config home (the stopgap shape), no key of any kind.
    const inherited = path.join(b.dir, 'inherited-home');
    fs.mkdirSync(inherited);
    withServerEnv({ CLAUDE_CONFIG_DIR: inherited, CLAUDE_CODE_OAUTH_TOKEN: undefined, ANTHROPIC_API_KEY: undefined, ANTHROPIC_AUTH_TOKEN: undefined });
    const { audit } = await runWholeFold(b.intelligence);
    expect(audit.status).toBe('ok');
    const launches = b.launched();
    expect(launches.length).toBeGreaterThanOrEqual(3);
    for (const l of launches) {
      expect(l.home).toBe(inherited);
      expect(l.apiKey).toBe('');
      expect(l.argv).toContain('{"disableAllHooks":true}');
    }
    expect((await b.read()).enabled).toBe(false);
  });

  it('on the fleet (switch dark), a server holding ONLY a metered key: all three refuse before any child starts (Identity f72d6f36)', async () => {
    const b = await boot({ accounts: [['one', 10, 'active']], developmentAgent: false });
    // Any non-empty metered-shaped value stands in for a key here; nothing real is ever used.
    withServerEnv({ CLAUDE_CONFIG_DIR: undefined, CLAUDE_CODE_OAUTH_TOKEN: undefined, ANTHROPIC_API_KEY: 'placeholder-not-a-key', ANTHROPIC_AUTH_TOKEN: undefined });
    const { audit, probe, grade } = await runWholeFold(b.intelligence);
    expect(audit).toEqual({ status: 'no-judge', reason: 'metered-key-not-approved' });
    expect(probe).toEqual({ status: 'no-judge', calls: 0, reason: 'metered-key-not-approved' });
    expect(grade.modelGrade).toBe('no-judge');
    expect(b.launched()).toEqual([]);
    expect((await b.read()).enabled).toBe(false);
  });
});
