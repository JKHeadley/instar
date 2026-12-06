/**
 * internalCommandProvider — `instar reflect` / `instar route` on an agent whose
 * framework builds no internal provider use the server's own fallback candidates
 * (internalFallbackCandidates), and never tell an Antigravity agent to install Claude.
 */
import fsMod from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  fallbackBinaryPath,
  internalFallbackNote,
  messageFramework,
  agentFrameworkAsServerSees,
  noInternalProviderMessage,
  resolveCliInternalProvider,
  resolveInternalCommandProvider,
  type InternalCommandProviderInput,
} from '../../src/core/internalCommandProvider.js';
import { SUPPORTED_FRAMEWORKS } from '../../src/core/TopicFrameworksStore.js';
import { resolveFrameworkBinaryPath } from '../../src/core/frameworkSessionLaunch.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import type { IntelligenceFramework } from '../../src/core/intelligenceProviderFactory.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, GEMINI_CLI_FRAMEWORK, GROK_BUILD_FRAMEWORK, PI_CLI_FRAMEWORK } from '../../src/core/frameworkFacts.js';

const AGY = ANTIGRAVITY_CLI_FRAMEWORK;
const fake = (fw: string) => ({ evaluate: async () => fw }) as unknown as IntelligenceProvider;

function run(over: Partial<InternalCommandProviderInput> & { builds: string[]; signedIn?: string[] }) {
  const tried: Array<[string, boolean]> = [];
  const result = resolveInternalCommandProvider({
    primary: AGY,
    enabledFrameworks: [AGY],
    supported: SUPPORTED_FRAMEWORKS,
    claudeForbidden: false,
    widenedLoginPresent: (fw) => (over.signedIn ?? over.builds).includes(fw),
    build: (fw, widened) => { tried.push([fw, widened]); return over.builds.includes(fw) ? fake(fw) : null; },
    ...over,
  });
  return { result, tried };
}

describe('resolveInternalCommandProvider', () => {
  it('uses the framework asked first when it builds', () => {
    const { result } = run({ primary: CODEX_CLI_FRAMEWORK, builds: [CODEX_CLI_FRAMEWORK] });
    expect(result).toMatchObject({ framework: CODEX_CLI_FRAMEWORK, fellBack: false });
  });

  it('an Antigravity-only agent falls back to a signed-in door on the machine, never Antigravity itself', () => {
    const { result, tried } = run({ builds: [CODEX_CLI_FRAMEWORK] });
    expect(result).toMatchObject({ framework: CODEX_CLI_FRAMEWORK, fellBack: true });
    expect(tried.filter(([fw]) => fw === AGY)).toEqual([[AGY, false]]); // asked once, as the primary
  });

  it('never widens to Claude for an agent that did not enable it, even when Claude builds', () => {
    // A non-empty list without claude-code is what makes the real wiring forbid Claude (isCodexOnly).
    const { result, tried } = run({ claudeForbidden: true, builds: [CLAUDE_CODE_FRAMEWORK] });
    expect(result.provider).toBeNull();
    expect(tried.map(([fw]) => fw)).not.toContain(CLAUDE_CODE_FRAMEWORK);
  });

  it('never makes Claude a hidden default for an Antigravity or Grok agent, even with no enabledFrameworks list', () => {
    for (const agent of [AGY, GROK_BUILD_FRAMEWORK] as IntelligenceFramework[]) {
      const { result, tried } = run({ primary: agent, enabledFrameworks: [], claudeForbidden: false, builds: [CLAUDE_CODE_FRAMEWORK] });
      expect(result.provider).toBeNull();
      expect(tried.map(([fw]) => fw)).not.toContain(CLAUDE_CODE_FRAMEWORK);
    }
  });

  it('like the server, ends with Claude for an agent whose engine serves internal calls and has no list', () => {
    const { result, tried } = run({ primary: CODEX_CLI_FRAMEWORK, enabledFrameworks: [], claudeForbidden: false, builds: [CLAUDE_CODE_FRAMEWORK] });
    expect(result).toMatchObject({ framework: CLAUDE_CODE_FRAMEWORK, fellBack: true });
    expect(tried[tried.length - 1]).toEqual([CLAUDE_CODE_FRAMEWORK, false]); // last, after every other door
  });

  it('never builds a forbidden Claude, even when Claude is the framework asked first', () => {
    // `route --framework claude-code` on an agent that did not enable Claude.
    const { result, tried } = run({
      primary: CLAUDE_CODE_FRAMEWORK, agentFramework: CODEX_CLI_FRAMEWORK, enabledFrameworks: [CODEX_CLI_FRAMEWORK],
      claudeForbidden: true, builds: [CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK],
    });
    expect(result).toMatchObject({ framework: CODEX_CLI_FRAMEWORK, fellBack: true });
    expect(tried.map(([fw]) => fw)).not.toContain(CLAUDE_CODE_FRAMEWORK);
  });

  it('when another engine was asked first, the agent\'s own engine is the next one tried', () => {
    const { result, tried } = run({ primary: PI_CLI_FRAMEWORK, agentFramework: CODEX_CLI_FRAMEWORK, enabledFrameworks: [CODEX_CLI_FRAMEWORK], builds: [CODEX_CLI_FRAMEWORK] });
    expect(result).toMatchObject({ framework: CODEX_CLI_FRAMEWORK, fellBack: true });
    expect(tried).toEqual([[PI_CLI_FRAMEWORK, false], [CODEX_CLI_FRAMEWORK, false]]);
  });

  it('the agent\'s own engine decides widening, never a command-line choice', () => {
    // `route --framework grok-build` on a Codex agent whose Codex build failed: no widened doors.
    const { result, tried } = run({
      primary: GROK_BUILD_FRAMEWORK, agentFramework: CODEX_CLI_FRAMEWORK, enabledFrameworks: [CODEX_CLI_FRAMEWORK, GROK_BUILD_FRAMEWORK],
      builds: [PI_CLI_FRAMEWORK],
    });
    expect(result.provider).toBeNull();
    expect(tried.some(([, widened]) => widened)).toBe(false);
  });

  it('a Claude agent whose own build failed does not try Claude a second time', () => {
    const { result, tried } = run({ primary: CLAUDE_CODE_FRAMEWORK, enabledFrameworks: [], builds: [] });
    expect(result.provider).toBeNull();
    expect(tried.filter(([fw]) => fw === CLAUDE_CODE_FRAMEWORK)).toHaveLength(1);
  });

  it('a framework asked first is never asked again as a candidate', () => {
    // Signed in, so the unlisted Codex asked first on an Antigravity agent is tried (widened) once.
    const { tried } = run({ primary: CODEX_CLI_FRAMEWORK, agentFramework: AGY, builds: [], signedIn: [CODEX_CLI_FRAMEWORK] });
    expect(tried.filter(([fw]) => fw === CODEX_CLI_FRAMEWORK)).toEqual([[CODEX_CLI_FRAMEWORK, true]]);
    // The other side of the boundary: with no sign-in the same unlisted Codex is skipped, never built.
    const none = run({ primary: CODEX_CLI_FRAMEWORK, agentFramework: AGY, builds: [], signedIn: [] });
    expect(none.tried.filter(([fw]) => fw === CODEX_CLI_FRAMEWORK)).toEqual([]);
  });

  it('uses Claude when the agent enabled it and Claude is not forbidden', () => {
    const { result } = run({ enabledFrameworks: [AGY, CLAUDE_CODE_FRAMEWORK], builds: [CLAUDE_CODE_FRAMEWORK] });
    expect(result).toMatchObject({ framework: CLAUDE_CODE_FRAMEWORK, fellBack: true });
  });

  it('skips a widened door without a sign-in', () => {
    const { result } = run({ builds: [CODEX_CLI_FRAMEWORK, PI_CLI_FRAMEWORK], signedIn: [PI_CLI_FRAMEWORK] });
    expect(result.framework).toBe(PI_CLI_FRAMEWORK);
  });

  it('a framework that does serve internal calls does not widen past the enabled list', () => {
    const { result } = run({ primary: CODEX_CLI_FRAMEWORK, enabledFrameworks: [CODEX_CLI_FRAMEWORK], builds: [PI_CLI_FRAMEWORK] });
    expect(result.provider).toBeNull();
  });

  it('a sign-in check that throws skips only that engine; the next eligible one still serves', () => {
    const result = resolveInternalCommandProvider({
      primary: AGY, enabledFrameworks: [AGY], supported: SUPPORTED_FRAMEWORKS, claudeForbidden: false,
      widenedLoginPresent: (fw) => { if (fw === CODEX_CLI_FRAMEWORK) throw new Error('unreadable'); return true; },
      build: (fw) => (fw === CODEX_CLI_FRAMEWORK || fw === PI_CLI_FRAMEWORK ? fake(fw) : null),
    });
    expect(result.framework).toBe(PI_CLI_FRAMEWORK);
  });

  it('a probe that throws counts as unavailable', () => {
    const result = resolveInternalCommandProvider({
      primary: AGY, enabledFrameworks: [AGY], supported: SUPPORTED_FRAMEWORKS, claudeForbidden: false,
      widenedLoginPresent: () => true,
      build: (fw) => { if (fw === CODEX_CLI_FRAMEWORK) throw new Error('boom'); return fw === PI_CLI_FRAMEWORK ? fake(fw) : null; },
    });
    expect(result.framework).toBe(PI_CLI_FRAMEWORK);
  });
});

describe('the plain messages', () => {
  it('names the fallback only when there was one', () => {
    const fell = { provider: fake('x'), framework: CODEX_CLI_FRAMEWORK as IntelligenceFramework, fellBack: true };
    expect(internalFallbackNote(AGY, fell)).toMatch(/^Antigravity isn't available .* this uses Codex/);
    expect(internalFallbackNote(AGY, { ...fell, fellBack: false })).toBeNull();
  });

  it('never tells a non-Claude agent to install Claude, and never promises a setup or a file edit', () => {
    for (const fw of [AGY, GROK_BUILD_FRAMEWORK, CODEX_CLI_FRAMEWORK, PI_CLI_FRAMEWORK] as IntelligenceFramework[]) {
      for (const cmd of ['reflect', 'route'] as const) {
        expect(noInternalProviderMessage(fw, cmd)).not.toMatch(/Claude CLI|claudePath|sets one up itself|run this again|enabledFrameworks/);
      }
    }
    expect(noInternalProviderMessage(AGY)).toMatch(/Instar couldn't start another AI that may do them for this agent on this machine/);
    expect(noInternalProviderMessage(AGY)).toMatch(/internal Gemini key can't do this check either: it only reads text the owner or the agent wrote/);
    for (const fw of [AGY, GROK_BUILD_FRAMEWORK] as IntelligenceFramework[]) {
      // One next step, never a menu of routes (Justin 2026-12-01 21:05, internalProviderGap.ts).
      expect(noInternalProviderMessage(fw)).toMatch(/couldn't start another AI that may do them for this agent on this machine/);
      expect(noInternalProviderMessage(fw)).not.toMatch(/works once|sign in/i); // states what happened, promises nothing
      expect(noInternalProviderMessage(fw)).not.toMatch(/Codex|Gemini CLI or Pi/);
    }
    expect(noInternalProviderMessage(CODEX_CLI_FRAMEWORK)).toMatch(/^Codex isn't installed and set up on this machine/);
    expect(noInternalProviderMessage(PI_CLI_FRAMEWORK)).toMatch(/^Pi isn't installed with a model chosen on this machine/);
  });

  it('a forbidden Claude asked first gets the message for the agent\'s own engine, never "install Claude"', () => {
    expect(messageFramework(CLAUDE_CODE_FRAMEWORK, AGY, [AGY])).toBe(AGY);
    expect(messageFramework(CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, [CODEX_CLI_FRAMEWORK])).toBe(CODEX_CLI_FRAMEWORK);
    expect(messageFramework(CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, [])).toBe(CLAUDE_CODE_FRAMEWORK); // not forbidden
    expect(messageFramework(PI_CLI_FRAMEWORK, AGY, [AGY])).toBe(PI_CLI_FRAMEWORK);
  });

  it('keeps each command\'s own Claude text: reflect names claudePath, route never does (it never reads it)', () => {
    expect(noInternalProviderMessage(CLAUDE_CODE_FRAMEWORK, 'reflect')).toBe(
      'Ensure the Claude CLI is installed and the path is set in config.sessions.claudePath.',
    );
    expect(noInternalProviderMessage(CLAUDE_CODE_FRAMEWORK, 'route')).toBe('Check that the framework binary is installed and resolvable.');
  });
});

describe('resolveCliInternalProvider (the real wiring of the server\'s inputs)', () => {
  type Built = { fw: string; fallback: boolean; piModel?: string };
  function cli(opts: { agent: IntelligenceFramework; primary?: IntelligenceFramework; enabled?: string[]; piModel?: string | null; builds: string[]; signedIn?: string[] }) {
    const built: Built[] = [];
    const result = resolveCliInternalProvider({
      primary: opts.primary ?? opts.agent,
      agentFramework: opts.agent,
      enabledFrameworks: opts.enabled,
      configuredPiModel: opts.piModel ?? null,
      widenedLoginPresent: (fw) => (opts.signedIn ?? opts.builds).includes(fw),
      build: (fw, o) => { built.push({ fw, ...o }); return opts.builds.includes(fw) ? fake(fw) : null; },
    });
    return { result, built };
  }

  it('a non-empty list without claude-code forbids Claude (isCodexOnly), even when Claude is asked first', () => {
    const { result, built } = cli({ agent: AGY, primary: CLAUDE_CODE_FRAMEWORK, enabled: [AGY], builds: [CLAUDE_CODE_FRAMEWORK] });
    expect(result.provider).toBeNull();
    expect(built.map((b) => b.fw)).not.toContain(CLAUDE_CODE_FRAMEWORK);
  });

  it('a widened pi door on an Antigravity agent gets the configured non-Anthropic model, exactly', () => {
    const { result, built } = cli({ agent: AGY, enabled: [AGY], piModel: 'openai/gpt-6.2-astra', builds: [PI_CLI_FRAMEWORK] });
    expect(result.framework).toBe(PI_CLI_FRAMEWORK);
    expect(built.find((b) => b.fw === PI_CLI_FRAMEWORK)).toEqual({ fw: PI_CLI_FRAMEWORK, fallback: true, piModel: 'openai/gpt-6.2-astra' });
  });

  it('skips a widened pi door with an Anthropic model, or with no model at all (pi\'s own default may be Anthropic)', () => {
    for (const piModel of ['anthropic/claude-sonnet-5-5', null]) {
      const { result, built } = cli({ agent: AGY, enabled: [AGY], piModel, builds: [PI_CLI_FRAMEWORK] });
      expect(result.provider).toBeNull();
      expect(built.map((b) => b.fw)).not.toContain(PI_CLI_FRAMEWORK);
    }
  });

  it('an ENABLED pi door keeps the configured model, as the server does', () => {
    const { built } = cli({ agent: CODEX_CLI_FRAMEWORK, enabled: [CODEX_CLI_FRAMEWORK, PI_CLI_FRAMEWORK], piModel: 'openai/x', builds: [PI_CLI_FRAMEWORK] });
    expect(built.find((b) => b.fw === PI_CLI_FRAMEWORK)).toEqual({ fw: PI_CLI_FRAMEWORK, fallback: true, piModel: 'openai/x' });
  });

  it('only the framework asked first is built as the primary; every other door is a fallback build', () => {
    const { built } = cli({ agent: AGY, enabled: [AGY], builds: [GEMINI_CLI_FRAMEWORK], signedIn: [GEMINI_CLI_FRAMEWORK] });
    expect(built[0]).toEqual({ fw: AGY, fallback: false });
    expect(built.slice(1).every((b) => b.fallback)).toBe(true);
  });

  it('a widened door without a sign-in is never built', () => {
    const { built } = cli({ agent: AGY, enabled: [AGY], builds: [CODEX_CLI_FRAMEWORK], signedIn: [] });
    expect(built.map((b) => b.fw)).toEqual([AGY]);
  });
});

describe('fallbackBinaryPath (a fallback door is built the way the server builds it)', () => {
  it('Claude on the fenced Claude binary; every other engine on its own detection (no path)', () => {
    expect(fallbackBinaryPath(CLAUDE_CODE_FRAMEWORK, '/opt/claude')).toBe('/opt/claude');
    for (const fw of [CODEX_CLI_FRAMEWORK, GEMINI_CLI_FRAMEWORK, PI_CLI_FRAMEWORK] as IntelligenceFramework[]) {
      expect(fallbackBinaryPath(fw, '/opt/claude')).toBeUndefined();
    }
  });
});

describe('agentFrameworkAsServerSees (never this shell\'s INSTAR_FRAMEWORK)', () => {
  const file = (o: unknown) => () => JSON.stringify(o);
  it('a Claude agent with no sessions.framework stays Claude inside a Grok session', () => {
    // The loaded config said grok-build because the session set INSTAR_FRAMEWORK.
    expect(agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [], loaded: GROK_BUILD_FRAMEWORK, readFile: file({}) }))
      .toBe(CLAUDE_CODE_FRAMEWORK);
  });
  it('falls to the engine list, as the server does', () => {
    expect(agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [CODEX_CLI_FRAMEWORK], loaded: AGY, readFile: file({}) }))
      .toBe(CODEX_CLI_FRAMEWORK);
  });
  it('the file\'s own sessions.framework wins', () => {
    expect(agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [CODEX_CLI_FRAMEWORK], loaded: CLAUDE_CODE_FRAMEWORK, readFile: file({ sessions: { framework: AGY } }) }))
      .toBe(AGY);
  });
  it('an unreadable second read keeps the loaded value, unless it is the shell\'s override', () => {
    const fail = () => { throw new Error('ENOENT'); };
    // Loaded from the file (no shell override): an Antigravity agent stays Antigravity, so Claude is never its last step.
    expect(agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [], loaded: AGY, readFile: fail, shellFramework: undefined })).toBe(AGY);
    expect(agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [], loaded: AGY, readFile: fail, shellFramework: CLAUDE_CODE_FRAMEWORK })).toBe(AGY);
    // The loaded value IS the shell's override: only the list decides.
    expect(agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [], loaded: GROK_BUILD_FRAMEWORK, readFile: fail, shellFramework: GROK_BUILD_FRAMEWORK })).toBe(CLAUDE_CODE_FRAMEWORK);
    expect(agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [PI_CLI_FRAMEWORK], loaded: GROK_BUILD_FRAMEWORK, readFile: fail, shellFramework: GROK_BUILD_FRAMEWORK })).toBe(PI_CLI_FRAMEWORK);
  });

  it('an Antigravity agent with no list, whose second read fails, never builds Claude', () => {
    const agent = agentFrameworkAsServerSees({ stateDir: '/x', enabledFrameworks: [], loaded: AGY, readFile: () => { throw new Error('EIO'); }, shellFramework: undefined });
    const tried: string[] = [];
    resolveInternalCommandProvider({
      primary: AGY, agentFramework: agent, enabledFrameworks: [], supported: SUPPORTED_FRAMEWORKS, claudeForbidden: false,
      widenedLoginPresent: () => true, build: (fw) => { tried.push(fw); return null; },
    });
    expect(tried).not.toContain(CLAUDE_CODE_FRAMEWORK);
  });
});

describe('the two commands use the server\'s view of the agent engine (source wiring)', () => {
  for (const f of ['src/commands/reflect.ts', 'src/commands/route.ts']) {
    it(`${f} derives agentFramework through agentFrameworkAsServerSees and picks the message with messageFramework`, () => {
      const src = fsMod.readFileSync(f, 'utf-8');
      expect(src).toMatch(/agentFrameworkAsServerSees\(\{ stateDir: config\.stateDir/);
      expect(src).toMatch(/noInternalProviderMessage\(messageFramework\(/);
      expect(src).not.toMatch(/agentFramework: (config\.)?sessions\??\.framework \?\?/);
    });
  }
});


describe('widened engines and Claude asked first on an engine that never serves internal calls', () => {
  it('an unlisted engine asked first on an Antigravity agent is widened: sign-in needed, built like a fallback', () => {
    const seen: Array<[string, boolean]> = [];
    const none = resolveCliInternalProvider({
      primary: CODEX_CLI_FRAMEWORK, agentFramework: AGY, enabledFrameworks: [AGY],
      widenedLoginPresent: () => false,
      build: (fw, o) => { seen.push([fw, o.fallback]); return null; },
    });
    expect(none.provider).toBeNull();
    expect(seen.filter(([fw]) => fw === CODEX_CLI_FRAMEWORK)).toEqual([]);
    seen.length = 0;
    resolveCliInternalProvider({
      primary: CODEX_CLI_FRAMEWORK, agentFramework: AGY, enabledFrameworks: [AGY],
      widenedLoginPresent: () => true,
      build: (fw, o) => { seen.push([fw, o.fallback]); return fw === CODEX_CLI_FRAMEWORK ? fake(fw) : null; },
    });
    // Same binary choice as when Codex is reached by fallback: detection, not a configured path.
    expect(seen[0]).toEqual([CODEX_CLI_FRAMEWORK, true]);
  });

  it('the same unlisted Pi asked first gets the Antigravity model pin', () => {
    const models: Array<string | undefined> = [];
    resolveCliInternalProvider({
      primary: PI_CLI_FRAMEWORK, agentFramework: AGY, enabledFrameworks: [AGY], configuredPiModel: 'anthropic/claude-x',
      widenedLoginPresent: () => true,
      build: (fw, o) => { models.push(o.piModel); return null; },
    });
    expect(models.some((m) => m !== undefined && /anthropic|claude/i.test(m))).toBe(false);
  });

  it('a Claude asked first on an Antigravity agent with no list is never built, even signed in', () => {
    const tried: string[] = [];
    resolveInternalCommandProvider({
      primary: CLAUDE_CODE_FRAMEWORK, agentFramework: AGY, enabledFrameworks: [], supported: SUPPORTED_FRAMEWORKS, claudeForbidden: false,
      widenedLoginPresent: () => true,
      build: (fw) => { tried.push(fw); return null; },
    });
    expect(tried).not.toContain(CLAUDE_CODE_FRAMEWORK);
  });

  it('a Claude the owner listed on an Antigravity agent is a candidate, as on the server, and keeps Claude\'s own message', () => {
    expect(messageFramework(CLAUDE_CODE_FRAMEWORK, AGY, [AGY, CLAUDE_CODE_FRAMEWORK])).toBe(CLAUDE_CODE_FRAMEWORK);
    const tried: string[] = [];
    resolveInternalCommandProvider({
      primary: CLAUDE_CODE_FRAMEWORK, agentFramework: AGY, enabledFrameworks: [AGY, CLAUDE_CODE_FRAMEWORK], supported: SUPPORTED_FRAMEWORKS, claudeForbidden: false,
      widenedLoginPresent: () => false, build: (fw) => { tried.push(fw); return null; },
    });
    expect(tried[0]).toBe(CLAUDE_CODE_FRAMEWORK); // listed, so not widened: tried as the owner chose
  });

  it('and its message is the Antigravity one, never "install Claude"', () => {
    expect(messageFramework(CLAUDE_CODE_FRAMEWORK, AGY, [])).toBe(AGY);
    expect(messageFramework(CLAUDE_CODE_FRAMEWORK, GROK_BUILD_FRAMEWORK, [])).toBe(GROK_BUILD_FRAMEWORK);
    expect(noInternalProviderMessage(messageFramework(CLAUDE_CODE_FRAMEWORK, AGY, []))).not.toMatch(/Claude CLI|claudePath/);
  });
});

describe('the Claude binary is fenced by the engine claudePath came from, not the agent engine (ROUND-22)', () => {
  for (const f of ['src/commands/reflect.ts', 'src/commands/route.ts']) {
    it(f, () => {
      const src = fsMod.readFileSync(f, 'utf-8');
      expect(src).toMatch(/configuredFramework: (config\.)?sessions\??\.framework,/);
      expect(src).not.toMatch(/configuredFramework: agentFramework/);
    });
  }

  it('inside an Antigravity shell, a Claude agent with no Claude detected never runs the agy binary as Claude', () => {
    const p = resolveFrameworkBinaryPath({
      framework: CLAUDE_CODE_FRAMEWORK,
      frameworkBinaryPaths: {},
      claudePath: '/opt/agy/bin/agy', // loadConfig put the loaded (shell) engine's binary here
      configuredFramework: AGY,        // the loaded engine, as both commands now pass
    });
    expect(p).not.toBe('/opt/agy/bin/agy');
  });
});
