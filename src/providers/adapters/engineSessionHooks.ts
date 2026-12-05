/**
 * Per-engine hooks used by engine-neutral code (2.0 Rule 30: engine special-casing lives in the
 * adapter tree, behind a table keyed by framework id, never as branches in core code).
 *
 *  - PROJECT_TRUST_SEEDERS — before an interactive launch, record the agent's own launch folder as
 *    trusted in that engine's home, so the session cannot stall at a "trust this folder?" dialog
 *    (never-silent-conversation §1.5). Codex records trust in `<CODEX_HOME>/config.toml`.
 *  - ENGINE_LOGIN_READERS — the engine's OWN structured login answer for one config home, used as
 *    evidence by the never-silent judge (§3.2, §3.6). Claude Code: `claude auth status`, with the
 *    empty-home canary (a NO counts only once the check has been shown able to say no).
 *  - ENGINE_PRETOOL_GUARDS — the two pre-tool guards (dangerous-command guard, external-operation
 *    gate) for engines whose hook contract differs from Claude Code's
 *    (docs/specs/engine-guard-hooks-agy-gemini.md): Antigravity writes its hook into the account's
 *    work home at every spawn; Gemini CLI decides the launch folder, checks the merged settings and
 *    writes the project settings file before every interactive launch.
 *
 * An engine with no entry simply has no hook: callers skip it.
 */
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { IntelligenceFramework } from '../../core/intelligenceProviderFactory.js';
import { ensureCodexProjectTrusted, type CodexTrustResult } from '../../core/ensureCodexProjectTrusted.js';
import { ClaudeAuthStatusReader } from '../../core/ClaudeAuthStatus.js';
import { recordEngineGuardWrite } from '../../core/engineGuardHooks.js';
import { ensureAgyWorkHomeHooks, refreshAgyWorkHomesHooks } from './antigravity-cli/workHomeHooks.js';
import { agyMachineStateDir, readAgyAcceptedBinary } from './antigravity-cli/admission.js';
import {
  checkGeminiLaunch,
  decideGeminiLaunchFolder,
  readGeminiEngineVersion,
  type GeminiFolderDecision,
  type GeminiLaunchCheckInput,
  type GeminiLaunchCheckResult,
} from './gemini-cli/geminiGuardHooks.js';
import {
  claimPiSettingsNotice,
  piSettingsNoticeText,
  preparePiGuardLaunch,
  readPiEngineVersion,
  readPiOperatorSettings,
} from './pi-cli/guardExtension.js';

export type ProjectTrustSeeder = (
  envOverrides: Record<string, string | undefined>,
  projectDir: string,
  opts: { allowDefaultHome: boolean },
) => { home: string | null; result: CodexTrustResult };

export const PROJECT_TRUST_SEEDERS: Partial<Record<IntelligenceFramework, ProjectTrustSeeder>> = {
  'codex-cli': (envOverrides, projectDir, opts) => {
    const home = envOverrides.CODEX_HOME
      ?? (opts.allowDefaultHome ? (process.env.CODEX_HOME || path.join(os.homedir(), '.codex')) : undefined)
      ?? null;
    return { home, result: ensureCodexProjectTrusted(home, projectDir) };
  },
};

export type EngineLoginReader = (configHome: string) => Promise<{ loggedIn: boolean | null; detail?: string }>;

/**
 * Whether the engine's credential store can be read right now. A NO from the engine counts as
 * "signed out" only while this is true: Claude Code keeps its login in the macOS login keychain,
 * and a locked keychain (after a reboot, a launchd context) makes a working login read as absent.
 * `null` = cannot tell, which never counts. An engine with no entry has no such store.
 */
export type CredentialStoreOpenCheck = () => Promise<boolean | null>;

const claudeAuth = new ClaudeAuthStatusReader();

/** macOS: `security show-keychain-info` on the default keychain exits 0 when it is unlocked. */
const macLoginKeychainOpen: CredentialStoreOpenCheck = () => new Promise((resolve) => {
  if (process.platform !== 'darwin') { resolve(true); return; } // Linux: a file in the config home
  try {
    execFile('security', ['show-keychain-info'], { timeout: 10_000 }, (err) => {
      if (!err) { resolve(true); return; }
      const code = (err as NodeJS.ErrnoException & { code?: unknown }).code;
      resolve(typeof code === 'number' ? false : null); // exited non-zero ⇒ locked; spawn failure ⇒ unknown
    });
  } catch {
    resolve(null); // @silent-fallback-ok — unknown never counts as signed out
  }
});

export const ENGINE_CREDENTIAL_STORE_OPEN: Partial<Record<IntelligenceFramework, CredentialStoreOpenCheck>> = {
  'claude-code': macLoginKeychainOpen,
};

/**
 * The engine's trusted signed-out answer for a config home (never-silent-conversation §3.6):
 * true only when the engine's own check says NO, that NO is canary-proven on this machine, and
 * the engine's credential store is open. Engines with no login reader answer null.
 */
export async function engineTrustedSignedOut(framework: string, configHome: string): Promise<boolean | null> {
  const reader = ENGINE_LOGIN_READERS[framework as IntelligenceFramework];
  if (!reader || !configHome) return null;
  const ans = await reader(configHome);
  if (ans.loggedIn !== false) return ans.loggedIn === true ? false : null;
  const storeOpen = ENGINE_CREDENTIAL_STORE_OPEN[framework as IntelligenceFramework];
  if (storeOpen && (await storeOpen()) !== true) return null;
  return true;
}

export const ENGINE_LOGIN_READERS: Partial<Record<IntelligenceFramework, EngineLoginReader>> = {
  'claude-code': async (configHome) => {
    const ans = await claudeAuth.read(configHome);
    if (ans.loggedIn === false && !(await claudeAuth.canaryProven())) {
      return { loggedIn: null, detail: 'signed-out answer not yet proven on this machine' };
    }
    return { loggedIn: ans.loggedIn, ...(ans.loginExpiresAt ? { detail: `login expires ${ans.loginExpiresAt}` } : {}) };
  },
};

// ── pre-tool guards for engines whose hook contract differs from Claude's ───────────────────

export interface EngineGuardContext {
  /** The agent's own project folder (the `.instar` parent). */
  agentHome: string;
  /** The agent id (projectName). */
  agentId: string;
  machineId: string;
}

export interface EnginePretoolGuard {
  /** Plain engine name for notices and degradation reports. */
  label: string;
  /** The launch variable that carries the engine version to the adapter's log. */
  versionEnvName: string;
  /**
   * Engine versions on which the live proof (spec §4.2) showed the hook loads and fires under the
   * no-approval launch. Any other version raises one "not yet proven" signal (the canary, §2.7);
   * nothing is blocked by it. Filled from the recorded live proof.
   */
  provenVersions: readonly string[];
  engineVersion(input: { agentId: string; binaryPath?: string | null }): string;
  /** Write the hook into an account work home at spawn; throws EngineGuardHooksRefusedError. */
  prepareWorkHome?(workHome: string, ctx: EngineGuardContext & { nodePath: string | null }): { state: 'unchanged' | 'written'; removedForeign: string[]; recordError?: string };
  /** Boot / drift-repair refresh of every listed work home; never throws. */
  refreshWorkHomes?(workHomes: readonly string[], ctx: EngineGuardContext & { nodePath: string | null }): Array<{ home: string; state: string; removedForeign?: string[]; detail?: string }>;
  /** Stage 1 of the launch check (before the browser-profile check): which folder to launch in. */
  decideLaunchFolder?(input: { agentHome: string; requestedCwd?: string; resumeSessionId?: string }): GeminiFolderDecision;
  /** Stage 2 (where the trust seeders run, before the tmux window): check, write, and the launch variables. */
  checkLaunch?(input: Omit<GeminiLaunchCheckInput, 'redactionExemptsGeminiCliPrefix'>): GeminiLaunchCheckResult;
  /**
   * An engine whose guard is an extension named on its command line (Pi, docs/specs/pi-pretool-guard.md
   * §2.3): write it, require the adapter and a node path, and return the arguments to insert directly
   * after the binary and the launch variables. Runs for every interactive and job launch of the
   * engine. Throws EngineGuardHooksRefusedError when the session could not start guarded.
   */
  prepareLaunch?(input: { agentHome: string; nodePath: string | null; engineVersion: string; argv: readonly string[] }): { argv: string[]; envOverrides: Record<string, string> };
  /**
   * Which of the operator's own engine settings Instar-started sessions leave out (presence only,
   * never values), the plain notice naming them, and the once-per-machine claim for sending it.
   */
  operatorSettingsLeftOut?(input: { launchFolder: string; env: NodeJS.ProcessEnv }): { kinds: string[]; unknown: string[]; noticeText: string };
  claimOperatorSettingsNotice?(agentHome: string, machineId: string, kinds: readonly string[], deliver: () => boolean): boolean;
}

/**
 * Engines whose headless launch the pipe spawner can run: it is handed the Claude or Codex binary
 * (server.ts), so any other engine's pipe launch would run the wrong program
 * (docs/specs/pi-pretool-guard.md §2.3).
 */
const PIPE_MODE_FRAMEWORKS: ReadonlySet<string> = new Set<IntelligenceFramework>(['claude-code', 'codex-cli']);
export function pipeModeSupported(framework: string | null | undefined): boolean {
  return PIPE_MODE_FRAMEWORKS.has(framework ?? 'claude-code');
}

/**
 * Gemini versions whose installed source shows environment redaction never removing a
 * `GEMINI_CLI_` name (`shouldRedactEnvironmentVariable` returns early for that prefix; read from
 * the installed 0.72.0 package). On any other version the launch check treats redaction settings
 * as able to remove a launch variable.
 */
export const GEMINI_REDACTION_PREFIX_EXEMPT_VERSIONS: readonly string[] = Object.freeze(['0.72.0']);

export const ENGINE_PRETOOL_GUARDS: Partial<Record<IntelligenceFramework, EnginePretoolGuard>> = {
  'antigravity-cli': {
    label: 'Antigravity',
    versionEnvName: 'INSTAR_ENGINE_VERSION',
    provenVersions: Object.freeze([]),
    engineVersion: ({ agentId }) => readAgyAcceptedBinary(agyMachineStateDir(agentId))?.version ?? 'unknown',
    prepareWorkHome: (workHome, ctx) => {
      const r = ensureAgyWorkHomeHooks(workHome, { nodePath: ctx.nodePath, agentHome: ctx.agentHome });
      const rec = recordEngineGuardWrite(ctx.agentHome, ctx.machineId, { kind: 'agy-work-home', path: workHome });
      return { state: r.state, removedForeign: r.removedForeign, ...(rec.error ? { recordError: rec.error } : {}) };
    },
    refreshWorkHomes: (workHomes, ctx) => {
      const out = refreshAgyWorkHomesHooks({ workHomes, agentHome: ctx.agentHome, nodePath: ctx.nodePath });
      for (const r of out) {
        if (r.state === 'written' || r.state === 'unchanged') recordEngineGuardWrite(ctx.agentHome, ctx.machineId, { kind: 'agy-work-home', path: r.home });
      }
      return out;
    },
  },
  'gemini-cli': {
    label: 'Gemini CLI',
    versionEnvName: 'GEMINI_CLI_INSTAR_ENGINE_VERSION',
    provenVersions: Object.freeze([]),
    engineVersion: ({ binaryPath }) => readGeminiEngineVersion(binaryPath),
    decideLaunchFolder: (input) => decideGeminiLaunchFolder(input),
    checkLaunch: (input) => checkGeminiLaunch({
      ...input,
      redactionExemptsGeminiCliPrefix: GEMINI_REDACTION_PREFIX_EXEMPT_VERSIONS.includes(input.engineVersion),
    }),
  },
  'pi-cli': {
    label: 'Pi',
    versionEnvName: 'INSTAR_ENGINE_VERSION',
    provenVersions: Object.freeze([]),
    engineVersion: ({ binaryPath }) => readPiEngineVersion(binaryPath),
    prepareLaunch: (input) => {
      const r = preparePiGuardLaunch(input);
      return { argv: r.argv, envOverrides: r.envOverrides };
    },
    operatorSettingsLeftOut: (input) => {
      const r = readPiOperatorSettings({ launchFolder: input.launchFolder, env: input.env });
      return { kinds: r.kinds, unknown: r.unknown, noticeText: r.kinds.length ? piSettingsNoticeText(r.kinds) : '' };
    },
    claimOperatorSettingsNotice: (agentHome, machineId, kinds, deliver) => claimPiSettingsNotice(agentHome, machineId, kinds, deliver),
  },
};
