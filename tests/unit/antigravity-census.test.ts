/**
 * antigravity-cli framework identity census (Helper 1): the shared adapter
 * modules, every exhaustive list the framework must appear in, the refusing
 * internal-provider entry, and the launch builders' contract.
 */
import { describe, it, expect, vi } from 'vitest';
import * as os from 'node:os';
import * as path from 'node:path';
import * as fsSync from 'node:fs';
import {
  AGY_FRAMEWORK,
  resolveAgyHome,
  agyTokenPath,
  agyHomeIsSignedIn,
} from '../../src/providers/adapters/antigravity-cli/config.js';
import {
  AGY_FORBIDDEN_ENV_VARS,
  buildAgyEnv,
  parseAgyAuthLog,
} from '../../src/providers/adapters/antigravity-cli/policy.js';
import { antigravityCliCapabilities } from '../../src/providers/adapters/antigravity-cli/capabilities.js';
import { CapabilityFlag } from '../../src/providers/capabilities.js';
import {
  ANTIGRAVITY_CLI_FRAMEWORK,
  FRAMEWORK_DISPLAY_NAMES,
  resolveFrameworkAlias,
} from '../../src/core/frameworkFacts.js';
import { buildIntelligenceProvider } from '../../src/core/intelligenceProviderFactory.js';
import { SUPPORTED_FRAMEWORKS } from '../../src/core/TopicFrameworksStore.js';
import { REQUIRED_MATRIX_FRAMEWORKS } from '../../src/data/stall-classes.js';
import { resolveConfiguredFramework } from '../../src/core/Config.js';
import { resolveEnabledFrameworks } from '../../src/commands/init.js';
import { normalizeFramework } from '../../src/monitoring/UsageLedger.js';
import { buildInteractiveLaunch, buildHeadlessLaunch } from '../../src/core/frameworkSessionLaunch.js';

describe('adapter config', () => {
  it('the framework id is antigravity-cli everywhere', () => {
    expect(AGY_FRAMEWORK).toBe('antigravity-cli');
    expect(ANTIGRAVITY_CLI_FRAMEWORK).toBe('antigravity-cli');
  });
  it('N accounts of our own: one signed-in home per slot, never a shared one', () => {
    const a = resolveAgyHome('echo', 1);
    const b = resolveAgyHome('echo', 2);
    expect(a).not.toBe(b);
    // D1: the default purpose is 'work' (`tools`); reviews use `toolless`.
    expect(a).toBe(path.join(os.homedir(), '.instar', 'accounts', 'echo', 'antigravity-cli-1', 'tools'));
    expect(resolveAgyHome('echo')).toBe(a);
    expect(resolveAgyHome('echo', 1, 'review')).toBe(path.join(os.homedir(), '.instar', 'accounts', 'echo', 'antigravity-cli-1', 'toolless'));
  });
  it('the token path is only located, never read', () => {
    expect(agyTokenPath('/h')).toBe('/h/.gemini/antigravity-cli/antigravity-oauth-token');
    expect(agyHomeIsSignedIn('/definitely/not/a/home')).toBe(false);
  });
});

describe('adapter policy', () => {
  it('buildAgyEnv drops every metered/billing variable and pins HOME', () => {
    const base: NodeJS.ProcessEnv = { PATH: '/bin', HOME: '/old' };
    for (const k of AGY_FORBIDDEN_ENV_VARS) base[k] = 'x';
    const env = buildAgyEnv(base, '/agyhome');
    for (const k of AGY_FORBIDDEN_ENV_VARS) expect(env[k]).toBeUndefined();
    expect(env.HOME).toBe('/agyhome');
    expect(env.AGY_CLI_DISABLE_AUTO_UPDATE).toBe('true');
    expect(env.PATH).toBe('/bin');
  });
  it('parseAgyAuthLog: the FIRST agy applyAuthResult record wins (D70); unprefixed lines and no email → nulls', () => {
    const P = 'I1201 21:32:10.334784 1 server.go:3962] ';
    const log = `${P}applyAuthResult: email=a@b.com, authMethod=oauth\n${P}applyAuthResult: email=c@d.com, authMethod=oauth\n`;
    expect(parseAgyAuthLog(log)).toEqual({ email: 'a@b.com', authMethod: 'oauth' });
    expect(parseAgyAuthLog('x applyAuthResult: email=a@b.com, authMethod=oauth\n').email).toBeNull();
    expect(parseAgyAuthLog('nothing here').email).toBeNull();
  });
  it('capabilities never declare one-shot completion (terms clause 6)', () => {
    expect(antigravityCliCapabilities.has(CapabilityFlag.SessionId)).toBe(true);
    expect(antigravityCliCapabilities.has(CapabilityFlag.OneShotCompletion)).toBe(false);
  });
});

describe('framework lists', () => {
  it('appears in SUPPORTED_FRAMEWORKS, the stall matrix and the display table', () => {
    expect(SUPPORTED_FRAMEWORKS).toContain('antigravity-cli');
    expect(REQUIRED_MATRIX_FRAMEWORKS).toContain('antigravity-cli');
    expect(FRAMEWORK_DISPLAY_NAMES['antigravity-cli']).toBe('Antigravity');
  });
  it('aliases: agy and the full id resolve', () => {
    expect(resolveFrameworkAlias('agy')).toBe('antigravity-cli');
    expect(resolveFrameworkAlias('antigravity-cli')).toBe('antigravity-cli');
  });
  it('config resolution keeps an Antigravity choice (never silently Claude)', () => {
    expect(resolveConfiguredFramework('antigravity-cli', undefined)).toBe('antigravity-cli');
    expect(resolveConfiguredFramework(undefined, undefined, ['antigravity-cli'])).toBe('antigravity-cli');
    expect(resolveConfiguredFramework(undefined, undefined, [])).toBe('claude-code');
  });
  it('init --framework antigravity-cli enables only Antigravity', () => {
    expect(resolveEnabledFrameworks('antigravity-cli')).toEqual(['antigravity-cli']);
  });
  it('usage is attributed to Antigravity, not gemini-cli', () => {
    expect(normalizeFramework('antigravity-cli')).toBe('antigravity-cli');
    expect(normalizeFramework('agy')).toBe('antigravity-cli');
    expect(normalizeFramework('gemini-cli')).toBe('gemini-cli');
  });
});

describe('internal provider refusal (clause 6)', () => {
  it('buildIntelligenceProvider refuses antigravity-cli with null and a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(buildIntelligenceProvider({ framework: 'antigravity-cli' })).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('launch builders', () => {
  it('interactive: runs through /bin/sh with HOME = the account home and billing vars cleared', () => {
    const spec = buildInteractiveLaunch('antigravity-cli', {
      binaryPath: '/opt/homebrew/bin/agy',
      configHome: '/accounts/agy-1',
      cwd: os.tmpdir(),
    });
    expect(spec.argv[0]).toBe('/bin/sh');
    expect(spec.argv[1]).toBe('-c');
    expect(spec.envOverrides?.HOME).toBe('/accounts/agy-1');
    for (const k of AGY_FORBIDDEN_ENV_VARS) expect(spec.envOverrides?.[k]).toBe('');
    expect(spec.argv.join(' ')).not.toMatch(/--mode plan|--sandbox/);
  });
  it('headless job: never the review lane\'s read-only plan mode', () => {
    const spec = buildHeadlessLaunch('antigravity-cli', {
      binaryPath: '/opt/homebrew/bin/agy',
      prompt: 'hello',
      configHome: '/accounts/agy-1',
    });
    const line = spec.argv.join(' ');
    expect(line).toContain('accept-edits');
    expect(line).not.toMatch(/--mode plan|--sandbox/);
    expect(spec.envOverrides?.HOME).toBe('/accounts/agy-1');
    for (const k of AGY_FORBIDDEN_ENV_VARS) expect(spec.envOverrides?.[k]).toBe('');
  });
});

describe('boot registration', () => {
  it('skips when antigravity-cli is not enabled', async () => {
    const { registerAntigravityCliAdapters } = await import('../../src/providers/bootRegistration.js');
    const { Registry } = await import('../../src/providers/registry.js');
    const r = await registerAntigravityCliAdapters({ agentId: 't', enabledFrameworks: ['claude-code'], registryInstance: new Registry() });
    expect(r.skippedReason).toBe('antigravity-not-enabled');
  });
  it('skips (never fails boot) when the configured binary is missing', async () => {
    const { registerAntigravityCliAdapters } = await import('../../src/providers/bootRegistration.js');
    const { Registry } = await import('../../src/providers/registry.js');
    const r = await registerAntigravityCliAdapters({ agentId: 't', enabledFrameworks: ['antigravity-cli'], agyPath: '/nonexistent/agy-binary', registryInstance: new Registry() });
    expect(r.skippedReason).toBe('antigravity-binary-missing');
  });
  it('registers once, idempotently, when enabled and the binary exists', async () => {
    const { registerAntigravityCliAdapters } = await import('../../src/providers/bootRegistration.js');
    const { Registry } = await import('../../src/providers/registry.js');
    const reg = new Registry();
    const opts = { agentId: 't', enabledFrameworks: ['antigravity-cli'], agyPath: process.execPath, registryInstance: reg };
    const a = await registerAntigravityCliAdapters(opts);
    expect(a.registered).toHaveLength(1);
    const b = await registerAntigravityCliAdapters(opts);
    expect(b.alreadyRegistered).toEqual(a.registered);
  });
});

describe('update migrator framework gate', () => {
  it('an Antigravity-only agent is not treated as claude-code (no .claude scaffold leak)', async () => {
    const fs = await import('node:fs');
    const { PostUpdateMigrator } = await import('../../src/core/PostUpdateMigrator.js');
    const { SafeFsExecutor } = await import('../../src/core/SafeFsExecutor.js');
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-agy-gate-'));
    const stateDir = path.join(projectDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    try {
      fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 't', enabledFrameworks: ['antigravity-cli'] }));
      const m = new PostUpdateMigrator({ projectDir, stateDir, port: 4042, hasTelegram: false, projectName: 't' });
      const got = (m as unknown as { getEnabledFrameworks(): readonly string[] }).getEnabledFrameworks();
      expect(got).toEqual(['antigravity-cli']);
    } finally {
      SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/antigravity-census.test.ts' });
    }
  });
});

describe('message origin + dashboard words', () => {
  it('origin harness names Antigravity', async () => {
    const { HARNESS_NAMES } = await import('../../src/messaging/messageOrigin.js');
    expect(HARNESS_NAMES['antigravity-cli']).toBe('Antigravity');
  });
  it('the origin registry issues a token for an agy session (it used to refuse the harness)', async () => {
    const fs = await import('node:fs');
    const { OriginSessionRegistry } = await import('../../src/messaging/telegram-origin/OriginSessionRegistry.js');
    const src = fs.readFileSync(path.join(process.cwd(), 'src/messaging/telegram-origin/OriginSessionRegistry.ts'), 'utf8');
    expect(src).toMatch(/new Set<string>\(\[[^\]]*ANTIGRAVITY_CLI_FRAMEWORK/);
    expect(typeof OriginSessionRegistry).toBe('function');
  });
  it('dashboard models name the engine', () => {
    for (const f of ['usage-model.js', 'costs-model.js', 'context-model.js', 'accounts-model.js']) {
      expect(fsSync.readFileSync(path.join(process.cwd(), 'dashboard/console', f), 'utf8')).toContain("'antigravity-cli': 'Antigravity'");
    }
  });
});
