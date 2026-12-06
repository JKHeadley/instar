/**
 * internalCommandProvider — the internal-decision engine for a standalone CLI
 * command (`instar reflect`, `instar route`) when the framework it asked first
 * builds no provider.
 *
 * Those commands asked only that framework. On an agent whose framework never
 * serves internal calls (Antigravity, by Google's terms clause 6; Grok, by its
 * unobservable pool) the answer was always null, and `reflect` then told the
 * person to install Claude. The server already solves this at boot with
 * `internalFallbackCandidates` (internalProviderGap.ts): the other ENABLED
 * frameworks that serve internal calls, then, only for an AGENT whose engine never
 * serves them, every other door on the machine that builds AND holds a sign-in.
 * This reuses that list as it is. It adds one rule of its own, narrower than the server's:
 * an unlisted engine asked first on an Antigravity or Grok agent counts as widened.
 *
 * Claude rules (the server's, applied to every step here):
 *  - never built while this agent forbids it (claudeForbiddenGuard.isCodexOnly),
 *    not even when it is the framework asked first;
 *  - never a widened door;
 *  - the server's last step (Claude with no list) only for an agent whose own
 *    engine serves internal calls: for Antigravity and Grok, "Claude is never a
 *    route here, neither widened nor as a hidden default" (antigravity-ai-pro-lane §5.3).
 *
 * Widening is decided by the AGENT's engine, never by a command-line choice
 * (`route --framework`, INSTAR_FRAMEWORK): a flag must not open doors the agent's
 * server would not.
 *
 * A fallback door is built the way the server builds it: Claude on the fenced
 * Claude binary, every other engine with no path, so the factory's own detection
 * decides whether it is installed (a bare name would "build" an absent program).
 *
 * Not a route here: the server's internal Gemini key. It accepts only owner- or
 * agent-authored text (ownerAuthoredOnly), and all three of these commands' calls
 * read untrusted text (job output, a task description), so the key refuses them on
 * the server too. The no-provider message says so instead of promising a setup.
 *
 * resolveInternalCommandProvider is pure apart from its injected probes;
 * resolveCliInternalProvider wires the real ones.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { IntelligenceProvider } from './types.js';
import { resolveConfiguredFramework } from './Config.js';
import type { IntelligenceFramework } from './intelligenceProviderFactory.js';
import { frameworkServesInternalCalls, internalFallbackCandidates, widenedFallbackLoginPresent } from './internalProviderGap.js';
import { hasUsableInternalLogin } from './frameworkLoginPresence.js';
import { isCodexOnly } from './claudeForbiddenGuard.js';
import { SUPPORTED_FRAMEWORKS } from './TopicFrameworksStore.js';
import { agyOnlyInternalModelPin } from '../providers/adapters/antigravity-cli/internalProviderRoutes.js';
import { INTERNAL_FRAMEWORK_PREFERENCE } from './internalFrameworkDefault.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, FRAMEWORK_DISPLAY_NAMES, GROK_BUILD_FRAMEWORK, PI_CLI_FRAMEWORK } from './frameworkFacts.js';

export interface InternalCommandProviderInput {
  /** The framework the command asked first (the agent's own, or an explicit choice). */
  primary: IntelligenceFramework;
  /**
   * The agent's own configured engine. It alone decides widening and the Claude last
   * step (defaults to `primary`), so a command-line choice cannot open other doors.
   */
  agentFramework?: IntelligenceFramework;
  enabledFrameworks?: ReadonlyArray<string> | null;
  supported: ReadonlyArray<IntelligenceFramework>;
  /** claudeForbiddenGuard: true when this agent forbids Claude (enabledFrameworks without claude-code). */
  claudeForbidden: boolean;
  /**
   * Build a provider for a framework, or null when it cannot serve one here.
   * `widened` is true for a door the person did not enable (pass the pinned pi
   * model there, or return null to skip it).
   */
  build: (fw: IntelligenceFramework, widened: boolean) => IntelligenceProvider | null;
  /** A widened door's sign-in evidence (hasUsableInternalLogin && widenedFallbackLoginPresent). */
  widenedLoginPresent: (fw: IntelligenceFramework) => boolean;
}

export interface InternalCommandProviderResult {
  provider: IntelligenceProvider | null;
  /** The framework that serves, or null. */
  framework: IntelligenceFramework | null;
  /** True when it is not the framework asked first. */
  fellBack: boolean;
}

const tryBuild = (build: InternalCommandProviderInput['build'], fw: IntelligenceFramework, widened: boolean) => {
  try { return build(fw, widened); } catch { return null; } // @silent-fallback-ok — a probe that throws means "not usable here"
};

const signInFound = (probe: InternalCommandProviderInput['widenedLoginPresent'], fw: IntelligenceFramework) => {
  try { return probe(fw); } catch { return false; } // @silent-fallback-ok — a sign-in check that throws means "not found"; that engine is skipped
};

/** The engines to try, in the server's order. Each is offered once; nothing is built here. */
function* chainSteps(input: InternalCommandProviderInput): Generator<{ framework: IntelligenceFramework; widened: boolean }> {
  const agent = input.agentFramework ?? input.primary;
  const claudeBlocked = input.claudeForbidden;
  // An engine asked first that this agent's list does not hold, on an agent whose own
  // engine never serves internal calls, is a widened engine: it needs the same sign-in
  // evidence and Pi model pin as any widened fallback.
  const primaryWidened = input.primary !== agent && !frameworkServesInternalCalls(agent)
    && !(input.enabledFrameworks ?? []).includes(input.primary);
  // Claude is never a widened engine (antigravity-ai-pro-lane §5.3), even when asked first.
  if (!(input.primary === CLAUDE_CODE_FRAMEWORK && (claudeBlocked || primaryWidened))
      && !(primaryWidened && !signInFound(input.widenedLoginPresent, input.primary))) {
    yield { framework: input.primary, widened: primaryWidened };
  }

  // The server's list never includes the agent's own engine (the server asks it first).
  // When a command asked another engine first, the agent's own engine comes next,
  // if it serves internal calls and is not a forbidden Claude.
  const ownEngine = agent !== input.primary && frameworkServesInternalCalls(agent)
    && (input.supported as readonly string[]).includes(agent)
    && !(agent === CLAUDE_CODE_FRAMEWORK && claudeBlocked)
    ? [{ framework: agent, widened: false }] : [];
  const candidates = [...ownEngine, ...internalFallbackCandidates({
    framework: agent,
    enabledFrameworks: input.enabledFrameworks ?? [],
    supported: input.supported,
    preference: INTERNAL_FRAMEWORK_PREFERENCE,
    claudeForbidden: claudeBlocked,
  })].filter((c) => c.framework !== input.primary); // already asked first
  for (const c of candidates) {
    if (c.widened && !signInFound(input.widenedLoginPresent, c.framework)) continue;
    yield c;
  }
  // The server's last step (server.ts, after its candidates and the vault Gemini door):
  // Claude while this agent does not forbid it, which isCodexOnly leaves only to an agent
  // with no enabledFrameworks list. Never for an engine that does not serve internal calls
  // (Antigravity, Grok): there Claude is no route at all, not even as a hidden default.
  if (!claudeBlocked && frameworkServesInternalCalls(agent) && input.primary !== CLAUDE_CODE_FRAMEWORK
      && !candidates.some((c) => c.framework === CLAUDE_CODE_FRAMEWORK)) {
    yield { framework: CLAUDE_CODE_FRAMEWORK, widened: false };
  }
}

function* builtSteps(input: InternalCommandProviderInput): Generator<{ provider: IntelligenceProvider; framework: IntelligenceFramework }> {
  for (const { framework, widened } of chainSteps(input)) {
    const provider = tryBuild(input.build, framework, widened);
    if (provider) yield { provider, framework };
  }
}

export function resolveInternalCommandProvider(input: InternalCommandProviderInput): InternalCommandProviderResult {
  // The first engine that builds serves, as on the server. A failed call then reaches the
  // caller's own fixed fallback value; moving a failed call to the next engine is a
  // tracked follow-up (CMT-2698), not this change.
  const first = builtSteps(input).next();
  if (first.done) return { provider: null, framework: null, fellBack: false };
  return { provider: first.value.provider, framework: first.value.framework, fellBack: first.value.framework !== input.primary };
}

/** One plain sentence on which engine serves, for a fallback (null when none fell back). */
export function internalFallbackNote(primary: IntelligenceFramework, result: InternalCommandProviderResult): string | null {
  if (!result.fellBack || !result.framework) return null;
  return `${displayName(primary)} isn't available for Instar's own checks here, so this uses ${displayName(result.framework)}.`;
}

/**
 * The plain explanation when no engine can serve. Never "install Claude" on an agent
 * that doesn't run Claude, never a setting the command does not read, and never a
 * promise that may not come true: the Antigravity agent's internal Gemini key may
 * already exist, and it refuses these checks (see the header). "Found" rather than
 * "is": a sign-in check that could not be read counts as not found.
 */
export function noInternalProviderMessage(primary: IntelligenceFramework, command: 'reflect' | 'route' = 'reflect'): string {
  if (primary === CLAUDE_CODE_FRAMEWORK) {
    return command === 'route'
      ? 'Check that the framework binary is installed and resolvable.'
      : 'Ensure the Claude CLI is installed and the path is set in config.sessions.claudePath.';
  }
  if (primary === ANTIGRAVITY_CLI_FRAMEWORK) {
    return "Antigravity can't run Instar's own checks (Google's terms), and Instar couldn't start another AI that may do them for this agent on this machine. " +
      "The agent's free internal Gemini key can't do this check either: it only reads text the owner or the agent wrote, and this check reads job output or a task description.";
  }
  if (primary === GROK_BUILD_FRAMEWORK) {
    return "Grok can't run Instar's own checks, and Instar couldn't start another AI that may do them for this agent on this machine.";
  }
  const setup = primary === PI_CLI_FRAMEWORK ? 'installed with a model chosen' : 'installed and set up';
  return `${displayName(primary)} isn't ${setup} on this machine, and no other enabled AI can do Instar's own checks.`;
}

/**
 * Which engine the no-provider message is about. A Claude this agent forbids was never
 * tried, so telling the person to install Claude would be wrong: the message follows the
 * agent's own engine instead.
 */
export function messageFramework(
  primary: IntelligenceFramework, agentFramework: IntelligenceFramework, enabledFrameworks?: ReadonlyArray<string> | null,
): IntelligenceFramework {
  // A Claude that was never tried, because this agent forbids it or because its own engine
  // never serves internal calls (Claude is never widened there), gets the agent's message.
  const list = enabledFrameworks ?? [];
  const claudeNeverTried = isCodexOnly(list)
    || (!frameworkServesInternalCalls(agentFramework) && !list.includes(CLAUDE_CODE_FRAMEWORK));
  return primary === CLAUDE_CODE_FRAMEWORK && claudeNeverTried ? agentFramework : primary;
}

/**
 * The agent's own engine as its server sees it. The loaded config also folds in this
 * shell's INSTAR_FRAMEWORK, which every session sets to its own engine: inside a Grok
 * topic session a Claude agent with no `sessions.framework` would read as Grok and widen
 * to every signed-in engine. The server boots without that variable, so the agent's
 * engine is taken from the config file and the engine list only (this assumes the server
 * was started without that variable, as the service launcher does). A file that cannot be
 * read again keeps the loaded value, unless that value equals the shell's override, when
 * only the engine list decides.
 */
export function agentFrameworkAsServerSees(input: {
  stateDir: string;
  enabledFrameworks?: ReadonlyArray<string> | null;
  loaded: IntelligenceFramework | undefined;
  readFile?: (p: string) => string;
  /** Test seam: this shell's INSTAR_FRAMEWORK (default: the real environment). */
  shellFramework?: string | undefined;
}): IntelligenceFramework {
  const read = input.readFile ?? ((p: string) => fs.readFileSync(p, 'utf-8'));
  try {
    const raw = JSON.parse(read(path.join(input.stateDir, 'config.json'))) as { sessions?: { framework?: unknown } };
    const fileValue = raw?.sessions?.framework;
    return resolveConfiguredFramework(
      typeof fileValue === 'string' ? fileValue as IntelligenceFramework : undefined,
      undefined,
      (input.enabledFrameworks ?? []) as IntelligenceFramework[],
    );
  } catch {
    // @silent-fallback-ok — unreadable second read: the loaded value came from the same file
    // unless it equals this shell's override, in which case only the engine list is trusted.
    const shell = 'shellFramework' in input ? input.shellFramework : process.env['INSTAR_FRAMEWORK'];
    if (input.loaded && input.loaded !== shell) return input.loaded;
    return resolveConfiguredFramework(undefined, undefined, (input.enabledFrameworks ?? []) as IntelligenceFramework[]);
  }
}

function displayName(fw: IntelligenceFramework): string {
  return (FRAMEWORK_DISPLAY_NAMES as Record<string, string>)[fw] ?? fw;
}

/**
 * The binary a FALLBACK door is built on, exactly as the server builds it: Claude on the
 * fenced Claude binary (resolveFrameworkBinaryPath for claude-code, never another
 * engine's path), every other engine on no path at all, so the factory's own detection
 * decides whether that program is installed. A configured per-engine path is not used
 * for a fallback: a misplaced entry (say Codex's slot pointing at agy) must not turn a
 * fallback into a run of another engine.
 */
export function fallbackBinaryPath(fw: IntelligenceFramework, fencedClaudeBinary: string | undefined): string | undefined {
  return fw === CLAUDE_CODE_FRAMEWORK ? fencedClaudeBinary : undefined;
}

/**
 * The CLI wiring of the server's own inputs: the agent's enabled frameworks, the
 * Claude-forbidden rule (claudeForbiddenGuard.isCodexOnly, the same test the server
 * applies at boot), both sign-in checks for a widened door, and the pi model a pi door
 * must use (the server's piModelPin: the configured model, or for a widened pi door on
 * an Antigravity agent agyOnlyInternalModelPin, where null = pi is not used).
 */
export function resolveCliInternalProvider(opts: {
  primary: IntelligenceFramework;
  agentFramework?: IntelligenceFramework;
  enabledFrameworks?: ReadonlyArray<string> | null;
  /** The configured pi model (frameworkDefaultModels for pi), if any. */
  configuredPiModel?: string | null;
  /**
   * Build one framework's provider. `fallback` is false only for the framework asked
   * first; a fallback door is built on fallbackBinaryPath. `piModel` is set only for pi.
   */
  build: (fw: IntelligenceFramework, o: { fallback: boolean; piModel?: string }) => IntelligenceProvider | null;
  /** Test seam: the widened sign-in evidence (default: both real file checks). */
  widenedLoginPresent?: (fw: IntelligenceFramework) => boolean;
}): InternalCommandProviderResult {
  const enabled = opts.enabledFrameworks ?? [];
  const agent = opts.agentFramework ?? opts.primary;
  return resolveInternalCommandProvider({
    primary: opts.primary,
    agentFramework: agent,
    enabledFrameworks: enabled,
    supported: SUPPORTED_FRAMEWORKS,
    claudeForbidden: isCodexOnly(enabled),
    widenedLoginPresent: opts.widenedLoginPresent ?? ((fw) => hasUsableInternalLogin(fw) && widenedFallbackLoginPresent(fw)),
    build: (fw, widened) => {
      // A widened engine is built like a fallback (detection, never a configured path),
      // however it entered the chain.
      const fallback = fw !== opts.primary || widened;
      if (fw !== PI_CLI_FRAMEWORK) return opts.build(fw, { fallback });
      const configured = opts.configuredPiModel || null;
      if (!(widened && agent === ANTIGRAVITY_CLI_FRAMEWORK)) return opts.build(fw, { fallback, ...(configured ? { piModel: configured } : {}) });
      const pinned = agyOnlyInternalModelPin('pi', configured);
      return pinned === null ? null : opts.build(fw, { fallback, piModel: pinned });
    },
  });
}
