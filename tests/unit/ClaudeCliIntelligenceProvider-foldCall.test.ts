/**
 * The fold's three calls through ClaudeCliIntelligenceProvider (docs/specs/internal-call-pool-login.md
 * §2.2, §3): the locked-down launch applies whatever the switch says; the resolver picks the login
 * when on; a refusal never starts a child; and the outcome dispatch is by source.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClaudeCliIntelligenceProvider, buildFoldCallArgs, buildFoldCallChildEnv, planFoldCallLaunch } from '../../src/core/ClaudeCliIntelligenceProvider.js';
import { configureClaudeChildAuth, setClaudeCallOutcomeListener, setClaudeUsageLimitedListener } from '../../src/core/claudeChildAuth.js';
import {
  AccountUsageLimitedError,
  InternalCallLoginReadback,
  InternalCallLoginResolver,
  NoEligibleLoginError,
  configureInternalCallLogin,
  configureInternalCallLoginReadback,
  markFoldCall,
  type InternalCallLoginDeps,
} from '../../src/core/internalCallLogin.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const dirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

const KEY = `sk-ant-oat01-${'k'.repeat(40)}`;

/** A stand-in `claude` that records its argv and environment, then answers by script. */
function fakeClaude(script: string): { bin: string; argvFile: string; envFile: string } {
  const dir = tempDir('fake-claude-fold-');
  const bin = path.join(dir, 'claude');
  const argvFile = path.join(dir, 'argv');
  const envFile = path.join(dir, 'env');
  writeStandInScript(bin, `#!/bin/sh
printf '%s\\n' "$@" > "${argvFile}"
env > "${envFile}"
${script}
`);
  return { bin, argvFile, envFile };
}

const OK = `cat >/dev/null; echo '{"is_error":false,"result":"yes"}'`;
const NOT_LOGGED_IN = `cat >/dev/null; echo '{"is_error":true,"api_error_status":null,"result":"Not logged in · Please run /login"}'; exit 1`;
const USAGE_LIMIT = `cat >/dev/null; echo '{"is_error":true,"result":"You\u2019ve hit your usage limit. Your limit will reset at 3pm"}'; exit 1`;

function acct(id: string, used = 10): SubscriptionAccount {
  return {
    id, label: id, provider: 'anthropic', framework: 'claude-code', status: 'active', configHome: `/pool/${id}`,
    lastQuota: { fiveHour: { utilizationPct: used, resetsAt: new Date(Date.now() + 3_600_000).toISOString() }, sevenDay: { utilizationPct: used, resetsAt: new Date(Date.now() + 86_400_000).toISOString() }, measuredAt: new Date().toISOString() },
  } as unknown as SubscriptionAccount;
}

function resolver(over: Partial<InternalCallLoginDeps> & { accounts?: SubscriptionAccount[] } = {}) {
  const calls = { requestRead: [] as string[], exhausted: [] as string[], notices: [] as string[] };
  const accounts = over.accounts ?? [acct('a'), acct('b', 40)];
  const { accounts: _ignored, ...rest } = over;
  const deps: InternalCallLoginDeps = {
    enabled: () => true,
    namedAccountId: () => null,
    oauthKeyInjected: () => false,
    meteredKeyPresent: () => false,
    accounts: () => accounts,
    readingValid: () => true,
    fingerprint: () => 'fp',
    lockState: () => 'unlocked',
    requestRead: (id) => { calls.requestRead.push(id); },
    pollIntervalMs: () => 60_000,
    homeUnsafe: () => false,
    raiseNoAccountNotice: (r) => { calls.notices.push(r); },
    reportExhausted: (id) => { calls.exhausted.push(id); },
    now: () => Date.now(),
    ...rest,
  };
  return { r: new InternalCallLoginResolver(deps), calls };
}

const foldOpts = () => markFoldCall({ model: 'fast' as const, attribution: { component: 'FoldAudit' } }, 'audit');

beforeEach(() => {
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', undefined);
  vi.stubEnv('ANTHROPIC_API_KEY', 'ambient-paid-key');
  vi.stubEnv('ANTHROPIC_BASE_URL', 'https://proxy.example');
  vi.stubEnv('CLAUDE_CODE_USE_BEDROCK', '1');
  vi.stubEnv('AWS_PROFILE', 'ambient');
  vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '/x.json');
  vi.stubEnv('ANTHROPIC_MODEL', 'ambient-model');
  vi.stubEnv('CLAUDE_CONFIG_DIR', '/inherited/home');
  vi.stubEnv('HTTPS_PROXY', 'http://proxy:3128');
});
afterEach(() => {
  configureClaudeChildAuth(null);
  configureInternalCallLogin(null);
  configureInternalCallLoginReadback(null);
  setClaudeCallOutcomeListener(null);
  setClaudeUsageLimitedListener(null);
  vi.unstubAllEnvs();
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'fold-call-fixture:cleanup' });
  }
});

describe('the locked-down launch (applies whatever the switch says)', () => {
  it('argv: no tools, strict MCP, no setting sources, hooks disabled, one turn, model on the command line', () => {
    const args = buildFoldCallArgs('haiku');
    expect(args).toContain('--strict-mcp-config');
    expect(args.slice(args.indexOf('--tools'), args.indexOf('--tools') + 2)).toEqual(['--tools', '']);
    expect(args.slice(args.indexOf('--setting-sources'), args.indexOf('--setting-sources') + 2)).toEqual(['--setting-sources', '']);
    expect(args.slice(args.indexOf('--settings'), args.indexOf('--settings') + 2)).toEqual(['--settings', '{"disableAllHooks":true}']);
    expect(args.slice(args.indexOf('--model'), args.indexOf('--model') + 2)).toEqual(['--model', 'haiku']);
    expect(args.slice(args.indexOf('--max-turns'), args.indexOf('--max-turns') + 2)).toEqual(['--max-turns', '1']);
    expect(args).not.toContain('user');
  });

  it('env: the allowlist passes, every never-inherited name is dropped, one test per name', () => {
    const env = buildFoldCallChildEnv({
      PATH: '/bin', HOME: '/h', LANG: 'C', LC_ALL: 'C', HTTPS_PROXY: 'p', NO_PROXY: 'n', TMPDIR: '/t',
      ANTHROPIC_API_KEY: 'k', ANTHROPIC_AUTH_TOKEN: 't', CLAUDE_CODE_OAUTH_TOKEN: 'o', ANTHROPIC_BASE_URL: 'u',
      CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_USE_VERTEX: '1', AWS_ACCESS_KEY_ID: 'a', AWS_PROFILE: 'p',
      GOOGLE_APPLICATION_CREDENTIALS: 'g', CLOUDSDK_CORE_PROJECT: 'c', ANTHROPIC_VERTEX_PROJECT_ID: 'v',
      ANTHROPIC_MODEL: 'm', CLAUDE_CONFIG_DIR: '/inherited', INSTAR_AUTH_TOKEN: 'x', NODE_OPTIONS: '--x',
    });
    expect(env).toEqual({ PATH: '/bin', HOME: '/h', LANG: 'C', LC_ALL: 'C', HTTPS_PROXY: 'p', NO_PROXY: 'n', TMPDIR: '/t' });
    for (const name of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'AWS_ACCESS_KEY_ID', 'AWS_PROFILE', 'GOOGLE_APPLICATION_CREDENTIALS', 'CLOUDSDK_CORE_PROJECT', 'ANTHROPIC_VERTEX_PROJECT_ID']) {
      expect(buildFoldCallChildEnv({ PATH: '/bin', [name]: 'set' })).toEqual({ PATH: '/bin' });
    }
  });

  it('with the resolver off, the login is today\'s choice but the launch is still locked down', async () => {
    const { r } = resolver({ enabled: () => false });
    configureInternalCallLogin(r);
    const fake = fakeClaude(OK);
    // Awaited directly, so a failure prints its whole reason (two were cut off on 21 Dec 2026).
    expect(await new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).toBe('yes');
    const argv = fs.readFileSync(fake.argvFile, 'utf8');
    expect(argv).toContain('--setting-sources\n\n');
    expect(argv).toContain('{"disableAllHooks":true}');
    const env = fs.readFileSync(fake.envFile, 'utf8');
    expect(env).toContain('CLAUDE_CONFIG_DIR=/inherited/home');
    expect(env).not.toContain('ANTHROPIC_API_KEY=');
    expect(env).not.toContain('ANTHROPIC_BASE_URL=');
    expect(env).not.toContain('CLAUDE_CODE_USE_BEDROCK=');
    expect(env).not.toContain('ANTHROPIC_MODEL=');
  });

  it('with the resolver off, a key-only agent runs on the sign-in token, never a metered key (Chief f172ff73 point 2)', async () => {
    configureClaudeChildAuth(() => KEY);
    const { r } = resolver({ enabled: () => false });
    configureInternalCallLogin(r);
    const plan = planFoldCallLaunch('haiku', { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-ant-api03-paid', ANTHROPIC_BASE_URL: 'u' });
    expect(plan.resolution).toBeNull();
    expect(plan.env.CLAUDE_CODE_OAUTH_TOKEN).toBe(KEY);
    expect(plan.env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(plan.env.ANTHROPIC_BASE_URL).toBeUndefined();
    expect(plan.env.CLAUDE_CONFIG_DIR).toBeUndefined();
    // An agent holding ONLY a metered key (no sign-in token, no inherited login): an explicit refusal,
    // no child is started with or without that key (Identity f72d6f36).
    configureClaudeChildAuth(null);
    expect(() => planFoldCallLaunch('haiku', { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-ant-api03-paid' })).toThrow(NoEligibleLoginError);
    expect(() => planFoldCallLaunch('haiku', { PATH: '/bin', ANTHROPIC_AUTH_TOKEN: 'paid-token' })).toThrow(/metered-key-not-approved/);
    // ...and through the provider: no child, the refusal reaches the caller and the readback.
    const fake = fakeClaude(OK);
    const saved = { ...process.env };
    process.env.ANTHROPIC_API_KEY = 'sk-ant-api03-paid'; delete process.env.CLAUDE_CONFIG_DIR; delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
    try {
      await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).rejects.toMatchObject({ reason: 'metered-key-not-approved' });
      expect(fs.existsSync(fake.argvFile)).toBe(false);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
      Object.assign(process.env, saved);
    }
    // No metered key at all and no login: not a refusal, the CLI's own auth check decides as today.
    const bare = planFoldCallLaunch('haiku', { PATH: '/bin' });
    expect(bare.env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(bare.env.CLAUDE_CONFIG_DIR).toBeUndefined();
  });

  it('with no resolver configured at all, same: today\'s login, locked-down launch', async () => {
    const fake = fakeClaude(OK);
    await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).resolves.toBe('yes');
    expect(fs.readFileSync(fake.argvFile, 'utf8')).toContain('--strict-mcp-config');
    expect(fs.readFileSync(fake.envFile, 'utf8')).not.toContain('ANTHROPIC_API_KEY=');
  });

  it('a non-fold call is untouched by the fold path (its own launch, its own env builder)', async () => {
    configureInternalCallLogin(resolver().r);
    const fake = fakeClaude(OK);
    await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', { model: 'fast' })).resolves.toBe('yes');
    expect(fs.readFileSync(fake.argvFile, 'utf8')).not.toContain('{"disableAllHooks":true}');
  });
});

describe('the resolver on: login by order, refusal before launch', () => {
  it('a pool pick points the child at the account home and never at the inherited one', async () => {
    const { r } = resolver();
    configureInternalCallLogin(r);
    const fake = fakeClaude(OK);
    await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).resolves.toBe('yes');
    const env = fs.readFileSync(fake.envFile, 'utf8');
    expect(env).toContain('CLAUDE_CONFIG_DIR=/pool/a');
    expect(env).not.toContain('/inherited/home');
    expect(env).not.toContain('CLAUDE_CODE_OAUTH_TOKEN=');
  });

  it('the configured oauth-token wins and is injected with no config home', async () => {
    configureClaudeChildAuth(() => KEY);
    const { r } = resolver({ oauthKeyInjected: () => true });
    configureInternalCallLogin(r);
    const fake = fakeClaude(OK);
    await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).resolves.toBe('yes');
    const env = fs.readFileSync(fake.envFile, 'utf8');
    expect(env).toContain(`CLAUDE_CODE_OAUTH_TOKEN=${KEY}`);
    expect(env).not.toContain('CLAUDE_CONFIG_DIR=');
    expect(fs.readFileSync(fake.argvFile, 'utf8')).not.toContain(KEY);
  });

  it('no eligible login: NoEligibleLoginError with its reason, and NO child is started', async () => {
    const { r } = resolver({ accounts: [], meteredKeyPresent: () => true });
    configureInternalCallLogin(r);
    const fake = fakeClaude(OK);
    const err = await new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NoEligibleLoginError);
    expect((err as NoEligibleLoginError).reason).toBe('metered-key-not-approved');
    expect(fs.existsSync(fake.argvFile)).toBe(false);
  });

  it('planFoldCallLaunch never carries a pay-per-use key, whatever the parent env holds', () => {
    configureInternalCallLogin(resolver().r);
    const plan = planFoldCallLaunch('haiku', { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-ant-api03-paid', ANTHROPIC_BASE_URL: 'u' });
    expect(plan.env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(plan.env.ANTHROPIC_BASE_URL).toBeUndefined();
    expect(plan.resolution?.source).toBe('pool');
  });
});

describe('outcome dispatch by source (§3)', () => {
  it('a pool login\'s auth failure goes to the resolver (cooldown + re-read), not the key listener', async () => {
    const { r, calls } = resolver();
    configureInternalCallLogin(r);
    const outcomes: string[] = [];
    setClaudeCallOutcomeListener((o) => outcomes.push(o));
    const fake = fakeClaude(NOT_LOGGED_IN);
    await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).rejects.toThrow(/auth: no-auth/);
    expect(outcomes).toEqual([]);
    expect(calls.requestRead).toEqual(['a']);
    // The next pick skips the cooled account.
    expect(r.resolve().accountId).toBe('b');
  });

  it('a pool login\'s usage limit is account-scoped: AccountUsageLimitedError, no global usage-limit report', async () => {
    const { r } = resolver();
    configureInternalCallLogin(r);
    let globalLimited = 0;
    setClaudeUsageLimitedListener(() => { globalLimited++; });
    const fake = fakeClaude(USAGE_LIMIT);
    const err = await new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AccountUsageLimitedError);
    expect(globalLimited).toBe(0);
    expect(r.resolve().accountId).toBe('b');
  });

  it('the configured key\'s failure still reaches the key listener exactly as before', async () => {
    configureClaudeChildAuth(() => KEY);
    configureInternalCallLogin(resolver({ oauthKeyInjected: () => true }).r);
    const outcomes: string[] = [];
    setClaudeCallOutcomeListener((o) => outcomes.push(o));
    const fake = fakeClaude(NOT_LOGGED_IN);
    await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).rejects.toThrow(/auth: no-auth/);
    expect(outcomes).toEqual(['no-auth']);
  });

  it('today\'s login (resolver off) reports as before too', async () => {
    configureInternalCallLogin(resolver({ enabled: () => false }).r);
    const outcomes: string[] = [];
    setClaudeCallOutcomeListener((o) => outcomes.push(o));
    const fake = fakeClaude(NOT_LOGGED_IN);
    await expect(new ClaudeCliIntelligenceProvider(fake.bin).evaluate('q', foldOpts())).rejects.toThrow(/auth: no-auth/);
    expect(outcomes).toEqual(['no-auth']);
  });
});

describe('readback', () => {
  it('records each attempt by kind and source, successes, unresolved auth failures and refusals; never a config home', async () => {
    const file = path.join(tempDir('readback-'), 'internal-call-login.json');
    const rb = new InternalCallLoginReadback(file);
    configureInternalCallLoginReadback(rb);
    const { r } = resolver();
    configureInternalCallLogin(r);
    await new ClaudeCliIntelligenceProvider(fakeClaude(OK).bin).evaluate('q', foldOpts());
    await new ClaudeCliIntelligenceProvider(fakeClaude(NOT_LOGGED_IN).bin).evaluate('q', markFoldCall({ model: 'fast' as const }, 'grade')).catch(() => {});
    configureInternalCallLogin(resolver({ accounts: [] }).r);
    await new ClaudeCliIntelligenceProvider(fakeClaude(OK).bin).evaluate('q', markFoldCall({ model: 'fast' as const }, 'probe')).catch(() => {});
    const state = rb.read();
    expect(state.counts.audit?.pool).toBe(1);
    expect(state.successes.audit?.pool).toBe(1);
    expect(state.counts.grade?.pool).toBe(1);
    expect(state.unresolved.grade?.a).toBeTruthy();
    expect(state.last.probe?.source).toBe('none');
    expect(state.last.probe?.refusedReason).toBe('no-usable-account');
    const raw = fs.readFileSync(file, 'utf8');
    expect(raw).not.toContain('/pool/');
    expect(JSON.parse(raw).windowStart).toBeTruthy();
  });
});
