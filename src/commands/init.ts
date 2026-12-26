import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { scriptFrameworks, installGitSyncGate, syncCommand } from '../core/gitSyncGate.js';
import { PR_DESCRIPTION_GUARD } from '../core/prDescriptionGuard.js';
import { SQL_COMMAND_CONTEXT_CHECK } from '../core/sqlCommandContext.js';
import { DANGEROUS_COMMAND_ANCHOR_CHECK } from '../core/dangerousCommandAnchor.js';
import { DEPLOYMENT_COHERENCE_GUARD } from '../core/deploymentCoherenceGuard.js';
import { ACCOUNT_PAGE_SAFETY_SCRIPT } from '../data/accountPageSafetyScript.js';
/**
 * `instar init` — Initialize agent infrastructure.
 * Governed by: Avoid TCC-Protected Directories — No Agent State Under ~/Documents on macOS (docs/STANDARDS-REGISTRY.md) —
 * `refuseIfTccProtected` refuses a protected project directory at creation.
 *
 * Two modes:
 *   instar init <project-name>   — Create a new project from scratch
 *   instar init                  — Augment an existing project
 *
 * Fresh install creates:
 *   <project-name>/
 *   ├── CLAUDE.md              — Agent instructions (standalone)
 *   ├── .instar/
 *   │   ├── AGENT.md           — Agent identity
 *   │   ├── USER.md            — Primary user context
 *   │   ├── MEMORY.md          — Persistent memory
 *   │   ├── config.json        — Agent configuration
 *   │   ├── jobs.json          — Job definitions
 *   │   ├── users.json         — User profiles
 *   │   ├── hooks/             — Behavioral guardrails
 *   │   ├── state/             — Runtime state
 *   │   ├── relationships/     — Relationship tracking
 *   │   └── logs/              — Server logs
 *   ├── .claude/
 *   │   ├── settings.json      — Hook configuration
 *   │   └── scripts/           — Health watchdog, etc.
 *   └── .gitignore
 *
 * Existing project adds .instar/ and appends to CLAUDE.md.
 */

import { isBlankAgentHome, markNewAgent } from '../recommended/offerPrerequisites.js';
import { applyInitPosture, decideInitPosture, parseTtl } from '../core/ThrowawayAgentGuard.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import pc from 'picocolors';
import { ensureClaudeFirstRunAnswered } from '../core/ensureInteractiveReady.js';
import {
  assertNotTccProtected,
  describeTccProtectedPath,
  TccProtectedPathRefusal,
} from '../core/TccProtectedPathGuard.js';
import { randomUUID } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { detectTmuxPath, detectClaudePath, detectGitPath, detectGhPath, detectCodexPath, ensureStateDir, standaloneAgentsDir, getInstarVersion } from '../core/Config.js';
import { CANONICAL_FEEDBACK_URL } from '../core/canonicalFeedback.js';
import { recordInstallProvenanceIfAbsent } from '../core/ApprenticeshipStallGate.js';
import { ITERATIVE_CONVERGING_AUDIT_SKILL_CONTENT, SUBSCRIPTION_SIGNIN_SKILL_CONTENT, NORMAL_CHROME_BROWSER_SKILL_CONTENT, PROBLEM_FIRST_FEEDBACK_CLAUSE } from '../data/builtinSkillContent.js';
import { ensurePrerequisites } from '../core/Prerequisites.js';
import { packageInstallCommand } from '../core/packageInstall.js';
import { SUPPORTED_FRAMEWORKS } from '../core/TopicFrameworksStore.js';
import type { IntelligenceFramework } from '../core/intelligenceProviderFactory.js';
import { ensureInstarUserPromptSubmitHooks, INSTAR_BASH_PRETOOLUSE_HOOKS, INSTAR_MCP_PRETOOLUSE_HOOKS, INSTAR_WILDCARD_PRETOOLUSE_HOOKS, ensureInstarWildcardPreToolUseHooks, ensureInstarWritePreToolUseHooks, INSTAR_WRITE_PRETOOLUSE_HOOKS, INSTAR_WRITE_PRETOOLUSE_MATCHER, type SettingsMatcherEntry } from '../core/instarSettingsHooks.js';
import { allocatePort, registerAgent, validateAgentName } from '../core/AgentRegistry.js';
import { defaultIdentity } from '../scaffold/bootstrap.js';
import { MachineIdentityManager, ensureGitignore } from '../core/MachineIdentity.js';
import { KEY_MATERIAL_GITIGNORE_STATE } from '../core/keyMaterialPaths.js';
import { OrgPolicyGateHooks } from '../core/OrgPolicyGateHooks.js';
import { PostUpdateMigrator, CLEAR_SEED_SETTINGS_HOOK, LASTING_WORDS_SETTINGS_HOOK, COMPACT_SESSION_START_TIMEOUT_SECONDS, POST_COMPACT_SETTINGS_HOOK, PRE_COMPACT_STEER_SETTINGS_HOOK } from '../core/PostUpdateMigrator.js';
import { normalizeSkillFrontmatter } from '../core/skillCanonicalFrontmatter.js';
import { findCoreRegion, REFERENCE_DIR_REL as CLAUDE_MD_REFERENCE_DIR_REL } from '../scaffold/claudeMdLayout.js';
import { ProjectMapper } from '../core/ProjectMapper.js';
import { ContextHierarchy } from '../core/ContextHierarchy.js';
import { CanonicalState } from '../core/CanonicalState.js';
import { ManifestIntegrity } from '../security/ManifestIntegrity.js';
import { buildHttpHookSettings } from '../data/http-hook-templates.js';
import {
  generateAgentMd,
  generateUserMd,
  generateMemoryMd,
  generateClaudeMd,
  generateSeedClaudeMd,
  generateSoulMd,
} from '../scaffold/templates.js';
import type { InstarConfig } from '../core/types.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { installBuiltinJobs } from '../scheduler/InstallBuiltinJobs.js';
import { dashboardRefreshGateScript, dashboardRefreshScript } from '../server/DashboardRefreshDiagnostics.js';
import { renderNonClaudeIdentityShadows } from '../core/IdentityRenderer.js';
import { installCodexHooks } from '../core/installCodexHooks.js';
import { withNewAgentFeatures } from '../config/ConfigDefaults.js';
import { armCodexHooks, makeTmuxTrustDriver } from '../core/codexHookArm.js';
import { ensureSlackReplyRelay, isSlackConfigured } from '../core/SlackReplyRelayInstaller.js';
import { ensureAppReplyRelay } from '../core/AppReplyRelayInstaller.js';
import { ensureThreadlineReplyRelay } from '../core/ThreadlineReplyRelayInstaller.js';
import { verifyBundledStageBReleaseEvidence } from '../core/StageBActivationGate.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, type AntigravityCliFramework } from '../core/frameworkFacts.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { writeConfigJsonOwnerOnly } from '../config/LiveConfig.js';

/**
 * Find a free port in the default range (4040-4099) by checking if anything
 * is listening. Used as fallback when allocatePort() fails (e.g., registry
 * is corrupted or locked).
 */
function findFreePortFallback(): number {
  for (let port = 4040; port <= 4099; port++) {
    try {
      execSync(`lsof -iTCP:${port} -sTCP:LISTEN -P -n`, { stdio: 'ignore' });
      // lsof found a listener — port is in use
    } catch {
      // lsof found nothing — port is free
      return port;
    }
  }
  return 4040; // All ports in range are busy — return default and let server fail with a clear error
}

interface InitOptions {
  dir?: string;
  name?: string;
  port?: number;
  interactive?: boolean;
  /** Create a standalone agent at ~/.instar/agents/<name>/ */
  standalone?: boolean;
  /** Skip prerequisite checks (for testing). When true, uses provided or default paths. */
  skipPrereqs?: boolean;
  /**
   * Which AI runtime(s) this install should support. Drives framework-aware
   * scaffolding (whose identity-shadow files are written; whether
   * `.claude/settings.json` is created; which CLI the setup wizard spawns).
   * Default `'claude-code'` preserves prior behavior. `'codex-cli'` produces
   * a Codex-only install with no `.claude/` writes. `'both'` enables
   * dual-runtime use.
   */
  framework?: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework | 'both';
  /** Test-agent leak guard: allow self-installed autostart despite a non-interactive init. */
  autostart?: boolean;
  /** Test-agent leak guard: record an expiry (e.g. "30m", "6h", "2d"). */
  expiresIn?: string;
  /** Test-agent leak guard: never expire, even in a temporary folder. */
  keep?: boolean;
  /** Installer: what this agent is for, in the person's own words. */
  role?: string;
  /** Installer: don't ask about cloud backup. The agent offers it later, when wanted. */
  skipCloudBackup?: boolean;
}

/**
 * Resolve the user-facing `--framework` choice into the persisted
 * `enabledFrameworks` array stored in `.instar/config.json`. The migrator,
 * sentinel, and runtime spawn paths all read this single field. Default
 * (no flag) is `['claude-code']` so behavior is unchanged for existing
 * users and the historical `npx instar` flow.
 */
export function resolveEnabledFrameworks(
  choice: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework | 'both' | undefined,
): ReadonlyArray<'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework> {
  switch (choice) {
    case 'codex-cli':
      return ['codex-cli'];
    case 'gemini-cli':
      return ['gemini-cli'];
    case 'pi-cli':
      // pi + grok fell through the default arm to ['claude-code'] before
      // 2026-08-14 — an init that silently ignored the operator's explicit
      // framework choice (found standing up the first grok-build agent).
      return ['pi-cli'];
    case 'grok-build':
      return ['grok-build'];
    case ANTIGRAVITY_CLI_FRAMEWORK:
      // An Antigravity-only agent is supported (Justin 2026-12-01 21:02); its
      // quick internal checks route through another door (internalProviderGap).
      return [ANTIGRAVITY_CLI_FRAMEWORK];
    case 'both':
      return ['claude-code', 'codex-cli'];
    case 'claude-code':
    case undefined:
    default:
      return ['claude-code'];
  }
}

/**
 * Canonical set of frameworks instar knows how to install. Keep in sync with
 * `IntelligenceFramework`. Used to validate the `enabledFrameworks` array read
 * back from config.json: a hardcoded `f === 'claude-code' || f === 'codex-cli'`
 * filter silently DROPPED `gemini-cli`, so a gemini-only config produced an empty
 * filtered list and fell through to the `['claude-code']` default — which made
 * refreshHooksAndSettings scaffold a Claude `.claude/settings.json` into a
 * gemini-only agent (framework-issue: gemini-cli scaffold leak).
 *
 * ROUND-21: the sentence that used to end this comment — "makes this
 * drift-proof as new frameworks are added" — was false, and this constant was
 * itself the drift. The TYPE was widened for pi-cli and grok-build; the ARRAY
 * was not. TypeScript accepts a subset of a union, so nothing complained, and
 * `isKnownFramework('grok-build')` returned false. Both refresh sites filter
 * on it and fall back to `['claude-code']` when the result is empty, so a
 * grok-only or pi-only agent had a Claude `settings.json` scaffolded into it
 * on EVERY update — the exact gemini-cli leak described above, reintroduced
 * for the two frameworks added after the fix.
 *
 * The lesson is that a hand-written list cannot be kept in sync by intent.
 * This is now DERIVED from the canonical union, so a sixth framework is
 * covered the moment it is added there and cannot be silently omitted here.
 */
export const KNOWN_FRAMEWORKS: ReadonlyArray<IntelligenceFramework> = SUPPORTED_FRAMEWORKS;

export function isKnownFramework(f: unknown): f is IntelligenceFramework {
  return typeof f === 'string' && (KNOWN_FRAMEWORKS as readonly string[]).includes(f);
}

/**
 * Avoid TCC-Protected Directories — No Agent State Under ~/Documents on macOS
 * (docs/STANDARDS-REGISTRY.md). Refuse at creation, ABSOLUTELY: on macOS a
 * project directory under ~/Documents, ~/Desktop, ~/Downloads or iCloud Drive
 * is refused before anything is written, in the same shape as the worktree
 * convention's destination refusal. No override flag exists on purpose — a
 * brand-new agent has nothing to move, so the only cost of refusing is
 * choosing another directory, and an override would recreate the 2026-10-14
 * incident class the operator forbade "at all costs". Non-macOS: no-op.
 */
export function refuseIfTccProtected(projectDir: string, what: string): void {
  try {
    assertNotTccProtected(projectDir, what);
  } catch (err) {
    if (!(err instanceof TccProtectedPathRefusal)) throw err;
    console.log();
    console.log(pc.red(`  Refused: ${what} is in a macOS protected folder (~/${err.classification.zone}).`));
    console.log(`  ${describeTccProtectedPath(err.classification, what)}`);
    console.log();
    process.exit(1);
  }
}

/**
 * Main init entry point. Handles both fresh and existing project modes.
 */
export async function initProject(options: InitOptions): Promise<void> {
  if (options.keep && options.expiresIn) {
    console.log(pc.red('  --keep and --expires-in contradict each other; pass one.'));
    process.exit(1);
  }
  if (options.expiresIn && parseTtl(options.expiresIn) === null) {
    console.log(pc.red(`  --expires-in must look like 30m, 6h or 2d (got "${options.expiresIn}").`));
    process.exit(1);
  }

  // Standalone mode: create at ~/.instar/agents/<name>/
  if (options.standalone) {
    const agentName = options.name;
    if (!agentName) {
      console.log(pc.red('  A name is required for standalone agents.'));
      console.log(`  Usage: ${pc.cyan('instar init --standalone my-agent')}`);
      process.exit(1);
    }
    const projectDir = path.join(standaloneAgentsDir(), agentName);
    return withProvisioningPosture(projectDir, options, () => initStandaloneAgent(agentName, options));
  }

  // Detect mode: if a project name argument was passed, it's fresh install
  const projectName = options.name;
  const isFresh = !!projectName && !options.dir;

  if (isFresh) {
    const projectDir = path.resolve(process.cwd(), projectName!);
    return withProvisioningPosture(projectDir, options, () => initFreshProject(projectName!, options));
  } else {
    const projectDir = path.resolve(options.dir || process.cwd());
    return withProvisioningPosture(projectDir, options, () => initExistingProject(options));
  }
}

/**
 * Test-agent leak guard (docs/specs/test-agent-leak-guard.md). After an init
 * that CREATED this agent's config.json (never a re-run over an existing
 * agent), record the provisioning posture: autostart.autoInstall:false for a
 * non-interactive or throwaway init (unless --autostart), and a throwawayAgent
 * expiry for a throwaway location or --expires-in (or a keep record).
 */
async function withProvisioningPosture(projectDir: string, options: InitOptions, run: () => Promise<void>): Promise<void> {
  const configFile = path.join(projectDir, '.instar', 'config.json');
  const existedBefore = fs.existsSync(configFile);
  await run();
  if (existedBefore || !fs.existsSync(configFile)) return;
  const interactive = options.interactive ?? !!(process.stdin.isTTY && process.stdout.isTTY);
  const posture = decideInitPosture({
    projectDir,
    interactive,
    autostartFlag: options.autostart === true,
    keep: options.keep === true,
    expiresIn: options.expiresIn,
  });
  applyInitPosture(projectDir, posture);
  if (posture.throwawayAgent?.expiresAt) {
    console.log(pc.yellow(`  Throwaway agent: it will remove its own auto-start and stop at ${posture.throwawayAgent.expiresAt} (pass --keep to never expire).`));
  }
  if (posture.autostart) {
    console.log(pc.dim(`  Auto-start will not install itself (${posture.autostart.reason}); run \`instar autostart install\` to add it.`));
  }
}

/**
 * Fresh install: create a new project directory with everything scaffolded.
 */
async function initFreshProject(projectName: string, options: InitOptions): Promise<void> {
  // Validate project name — prevent path traversal, shell injection, and filesystem issues
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(projectName)) {
    console.log(pc.red(`  Invalid project name: "${projectName}"`));
    console.log(`  Project names must start with a letter or number and contain only letters, numbers, dots, hyphens, and underscores.`);
    process.exit(1);
  }
  // Resolve framework choice once for the whole init flow. Default unchanged
  // for users who don't pass --framework. PR 2 of 4 (portability install
  // upgrade): codex-only and gemini-only installs skip all `.claude/` writes.
  const enabledFrameworks = resolveEnabledFrameworks(options.framework);
  const claudeEnabled = enabledFrameworks.includes('claude-code');
  if (projectName === '.' || projectName === '..' || projectName.includes('/') || projectName.includes('\\')) {
    console.log(pc.red(`  Invalid project name: "${projectName}"`));
    process.exit(1);
  }

  const projectDir = path.resolve(process.cwd(), projectName);
  refuseIfTccProtected(projectDir, 'the new project directory');

  console.log();
  console.log(pc.bold(`  Creating new agent project: ${pc.cyan(projectName)}`));
  console.log(pc.dim(`  Directory: ${projectDir}`));
  console.log();

  // Check and install prerequisites
  let tmuxPath: string;
  let claudePath: string;

  if (options.skipPrereqs) {
    tmuxPath = detectTmuxPath() || '/usr/bin/tmux';
    claudePath = detectClaudePath() || '/usr/bin/claude';
  } else {
    const prereqs = await ensurePrerequisites();
    if (!prereqs.allMet) {
      process.exit(1);
    }
    tmuxPath = prereqs.results.find(r => r.name === 'tmux')!.path!;
    claudePath = prereqs.results.find(r => r.name === 'Claude CLI')!.path!;
  }

  // Check if directory already exists
  if (fs.existsSync(projectDir)) {
    const contents = fs.readdirSync(projectDir);
    if (contents.length > 0) {
      console.log(pc.red(`  Directory "${projectName}" already exists and is not empty.`));
      console.log(`  Use ${pc.cyan('instar init')} inside an existing project instead.`);
      process.exit(1);
    }
  }

  // Create project directory
  fs.mkdirSync(projectDir, { recursive: true });

  // Auto-allocate a port if not explicitly specified (multi-instance support)
  let port: number;
  if (options.port) {
    port = options.port;
  } else {
    try {
      port = allocatePort(projectDir);
      console.log(`  ${pc.green('✓')} Auto-allocated port ${port} (from ~/.instar/registry.json)`);
    } catch {
      port = findFreePortFallback();
    }
  }

  // Generate identity (non-interactive for init, interactive for setup)
  const identity = defaultIdentity(projectName);

  // Create .instar/ state directory
  const stateDir = path.join(projectDir, '.instar');
  // An existing agent stays out of offers until its first list, so only a blank home counts as new.
  if (isBlankAgentHome(stateDir)) markNewAgent(stateDir);
  ensureStateDir(stateDir);
  console.log(`  ${pc.green('✓')} Created .instar/`);

  // Write identity files
  fs.writeFileSync(path.join(stateDir, 'AGENT.md'), generateAgentMd(identity));
  console.log(`  ${pc.green('✓')} Created .instar/AGENT.md`);

  fs.writeFileSync(path.join(stateDir, 'USER.md'), generateUserMd(identity.userName));
  console.log(`  ${pc.green('✓')} Created .instar/USER.md`);

  fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), generateMemoryMd(identity.name));
  console.log(`  ${pc.green('✓')} Created .instar/MEMORY.md`);

  // Write soul.md (self-authored identity)
  const initDate = new Date().toISOString().split('T')[0];
  const soulContent = generateSoulMd(identity.name, identity.personality, initDate);
  fs.writeFileSync(path.join(stateDir, 'soul.md'), soulContent);
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'state', 'soul.init.md'), soulContent);
  console.log(`  ${pc.green('✓')} Created .instar/soul.md`);

  // Write config
  const authToken = randomUUID();
  const config: Partial<InstarConfig> = {
    projectName,
    port,
    sessions: {
      projectName,
      tmuxPath,
      claudePath,
      projectDir,
      maxSessions: 10,
      protectedSessions: [`${projectName}-server`],
      completionPatterns: [
        'has been automatically paused',
        'Session ended',
        'Interrupted by user',
      ],
    },
    scheduler: {
      jobsFile: path.join(stateDir, 'jobs.json'),
      enabled: true,
      maxParallelJobs: 2,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
    },
    users: [],
    messaging: [],
    monitoring: {
      quotaTracking: false,
      memoryMonitoring: true,
      healthCheckIntervalMs: 30000,
      promptGate: {
        enabled: true,
        autoApprove: {
          enabled: true,
          fileCreation: true,
          fileEdits: true,
          planApproval: false,
        },
        dryRun: false,
      },
    },
    authToken,
    relationships: {
      relationshipsDir: path.join(stateDir, 'relationships'),
      maxRecentInteractions: 20,
    },
    feedback: {
      enabled: true,
      webhookUrl: CANONICAL_FEEDBACK_URL,
      feedbackFile: path.join(stateDir, 'feedback.json'),
      sharedSecret: 'instar-rising-tide-v1',
    },
    // SEC-153: no dispatch server by default. The old address was an unsigned channel; a new agent
    // polls nothing until its owner sets a server and its pinned keys in the config file.
    dispatches: {
      enabled: false,
      dispatchUrl: '',
      dispatchFile: path.join(stateDir, 'state', 'dispatches.json'),
      autoApply: false,
    },
    updates: {
      autoApply: true,
    },
    safety: {
      level: 1,  // 1 = block risky actions (no reply lifts it), 2 = agent self-verifies (autonomous)
      alwaysBlock: [
        'rm -rf /',
        'rm -rf ~',
        '> /dev/sda',
        'mkfs.',
        'dd if=',
        ':(){:|:&};:',
      ],
    },
    externalOperations: {
      enabled: true,
      sentinel: { enabled: true },
      services: {},
      readOnlyServices: [],
      trust: {
        floor: 'collaborative',
        autoElevateEnabled: true,
        elevationThreshold: 5,
      },
    },
    tunnel: {
      enabled: true,
      type: 'quick',
    },
    threadline: {
      relayEnabled: false,
      visibility: 'public',
      capabilities: ['chat'],
    },
    enabledFrameworks: [...resolveEnabledFrameworks(options.framework)],
  };

  const configFilePath = path.join(stateDir, 'config.json');
  fs.writeFileSync(configFilePath, JSON.stringify(withNewAgentFeatures(config), null, 2), { mode: 0o600 });
  console.log(`  ${pc.green('✓')} Created .instar/config.json`);

  // Generate manifest signing key (machine-local, never transmitted)
  const manifestIntegrity = new ManifestIntegrity(path.join(stateDir, 'state'));
  manifestIntegrity.ensureKey();
  console.log(`  ${pc.green('✓')} Created manifest signing key`);

  // Write default jobs (scheduler enabled by default for fresh projects)
  const defaultJobs = getDefaultJobs(port);
  fs.writeFileSync(
    path.join(stateDir, 'jobs.json'),
    JSON.stringify(defaultJobs, null, 2),
  );
  console.log(`  ${pc.green('✓')} Created .instar/jobs.json (${defaultJobs.length} default jobs)`);

  // Write empty users
  fs.writeFileSync(
    path.join(stateDir, 'users.json'),
    JSON.stringify([], null, 2),
  );

  // Install hooks
  installHooks(stateDir);
  console.log(`  ${pc.green('✓')} Created .instar/hooks/instar/ (behavioral guardrails)`);
  installSelectedCodexHooks(projectDir, enabledFrameworks);

  // Initialize coherence infrastructure
  try {
    const mapper = new ProjectMapper({ projectDir, stateDir });
    mapper.generateAndSave();
    console.log(`  ${pc.green('✓')} Created .instar/project-map.json + project-map.md`);
  } catch { /* non-critical */ }

  const ctxHierarchy = new ContextHierarchy({ stateDir, projectDir, projectName });
  ctxHierarchy.initialize();
  console.log(`  ${pc.green('✓')} Created .instar/context/ (tiered context hierarchy)`);

  const canonicalState = new CanonicalState({ stateDir });
  canonicalState.initialize(projectName, projectDir);
  console.log(`  ${pc.green('✓')} Created .instar/quick-facts.json, anti-patterns.json, project-registry.json`);

  // Create .claude/ structure (gated on claude-code enabled — PR 2 of 4)
  if (claudeEnabled) {
    installClaudeSettings(projectDir, port);
    console.log(`  ${pc.green('✓')} Created .claude/settings.json`);

    installHealthWatchdog(projectDir, port, projectName);
    console.log(`  ${pc.green('✓')} Created .claude/scripts/health-watchdog.sh`);

    installSmartFetch(projectDir);
    console.log(`  ${pc.green('✓')} Created .claude/scripts/smart-fetch.py (agentic web conventions)`);

    installGitSyncGate(projectDir);
    console.log(`  ${pc.green('✓')} Created .claude/scripts/git-sync-gate.sh (git sync pre-screening)`);
  } else {
    console.log(`  ${pc.dim('·')} Skipped .claude/ scaffolding (enabledFrameworks: ${enabledFrameworks.join(', ')})`);
  }

  // Framework-neutral: always install. Lives in .instar/scripts/.
  installSerendipityCapture(projectDir);
  console.log(`  ${pc.green('✓')} Created .instar/scripts/serendipity-capture.sh`);
  installAppRelay(projectDir);
  installSecretDropRetrieve(projectDir);
  console.log(`  ${pc.green('✓')} Created .instar/scripts/secret-drop-retrieve.mjs`);
  installSecretGet(projectDir);
  console.log(`  ${pc.green('✓')} Created .instar/scripts/secret-get.mjs`);
  installSecretSet(projectDir);
  console.log(`  ${pc.green('✓')} Created .instar/scripts/secret-set.mjs`);
  installEmitSessionClock(projectDir);
  console.log(`  ${pc.green('✓')} Created .instar/scripts/emit-session-clock.sh`);
  installBrowserScripts(projectDir);
  console.log(`  ${pc.green('✓')} Created .instar/scripts/browser/ (normal-Chrome helpers, macOS, Windows and Linux)`);

  // Create .claude/skills/ directory and install built-in skills (gated)
  if (claudeEnabled) {
    const skillsDir = path.join(projectDir, '.claude', 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });
    installBuiltinSkills(skillsDir, port);
    console.log(`  ${pc.green('✓')} Created .claude/skills/ (with built-in evolution skills)`);
  }

  // Phase 2 — install built-in agentmd jobs (markdown templates + manifests).
  // Legacy jobs.json continues to seed below; the loader handles overlap.
  try {
    const packageRoot = path.resolve(__dirname, '..', '..');
    const installReport = installBuiltinJobs({ agentStateDir: stateDir, packageRoot, port });
    if (installReport.installed.length > 0) {
      console.log(`  ${pc.green('✓')} Installed ${installReport.installed.length} agentmd default job(s)`);
    }
  } catch (err) {
    console.log(`  ${pc.yellow('!')} Built-in agentmd jobs install skipped: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Write CLAUDE.md (standalone version for fresh projects) — gated on
  // claude-code enabled. For codex-only/gemini-only installs the rich
  // Claude capability doc is meaningless and is skipped; AGENTS.md /
  // GEMINI.md are rendered from canonical AGENT.md below.
  if (claudeEnabled) {
    const claudeMd = generateClaudeMd(projectName, identity.name, port, false);
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), claudeMd);
    applyClaudeMdReferenceLayout(projectDir, stateDir, port, projectName);
    console.log(`  ${pc.green('✓')} Created CLAUDE.md (+ ${CLAUDE_MD_REFERENCE_DIR_REL}/ reference files)`);
  }

  // Additively render non-Claude identity shadows (AGENTS.md / GEMINI.md)
  // from canonical .instar/AGENT.md so a Codex/Gemini install has its
  // identity file from init-time, not only after the first server spawn.
  // claude-code is intentionally skipped — its rich CLAUDE.md above owns
  // that filename.
  const shadows = renderNonClaudeIdentityShadows(projectDir, { stateDir });
  for (const s of shadows) {
    console.log(`  ${pc.green('✓')} Created ${path.relative(projectDir, s)}`);
  }

  // Write .gitignore
  const gitignore = `# Instar per-machine state (sessions, logs, secrets)
.instar/state/
.instar/logs/
.instar/config.json

# Cartographer doc-tree + snapshot (per-machine; 67MB index on a real tree) — fix #1069
.instar/cartographer/

# Node
node_modules/
`;
  fs.writeFileSync(path.join(projectDir, '.gitignore'), gitignore);
  // Add multi-machine gitignore entries (private keys, secrets, pairing)
  ensureGitignore(projectDir);
  console.log(`  ${pc.green('✓')} Created .gitignore`);

  // Generate machine identity (cryptographic keypairs for multi-machine)
  const machineIdentityManager = new MachineIdentityManager(stateDir);
  const machineIdentity = await machineIdentityManager.generateIdentity({ role: 'awake' });
  console.log(`  ${pc.green('✓')} Generated machine identity (${machineIdentity.name})`);

  // Initialize git repo
  try {
    const { execFileSync } = await import('node:child_process');
    SafeGitExecutor.execSync(['init'], { cwd: projectDir, stdio: 'pipe', operation: 'src/commands/init.ts:387' });
    console.log(`  ${pc.green('✓')} Initialized git repository`);

    // Configure git commit signing with machine identity
    try {
      const { GitSyncManager } = await import('../core/GitSync.js');
      const { SecurityLog } = await import('../core/SecurityLog.js');
      const securityLog = new SecurityLog(stateDir);
      const gitSync = new GitSyncManager({
        projectDir,
        stateDir,
        identityManager: machineIdentityManager,
        securityLog,
        machineId: machineIdentity.machineId,
      });
      if (!gitSync.isSigningConfigured()) {
        const problem = gitSync.configureCommitSigning();
        console.log(problem ? `  ${pc.yellow('!')} ${problem}` : `  ${pc.green('✓')} Configured git commit signing`);
      }
    } catch {
      // Non-fatal — signing can be configured later
    }
  } catch {
    // Git not available — that's fine
  }

  // Generate self-knowledge tree from AGENT.md
  try {
    const { TreeGenerator } = await import('../knowledge/TreeGenerator.js');
    const treeGenerator = new TreeGenerator();
    const treeConfig = treeGenerator.generate({
      projectDir,
      stateDir,
      agentName: projectName,
      hasMemory: true,
      hasJobs: true,
      hasDecisionJournal: true,
    });
    treeGenerator.save(treeConfig, stateDir);
    const totalNodes = treeConfig.layers.reduce((sum, l) => sum + l.children.length, 0);
    console.log(`  ${pc.green('✓')} Created self-knowledge tree (${treeConfig.layers.length} layers, ${totalNodes} nodes)`);
  } catch {
    // Non-critical — tree can be generated later via doctor
  }

  // Record current version so first server start doesn't dump all historical upgrade guides
  const freshVersionFile = path.join(stateDir, 'state', 'last-migrated-version.json');
  const freshVersionDir = path.dirname(freshVersionFile);
  if (!fs.existsSync(freshVersionDir)) fs.mkdirSync(freshVersionDir, { recursive: true });
  fs.writeFileSync(freshVersionFile, JSON.stringify({ version: getInstarVersion(), migratedAt: new Date().toISOString() }));

  // Register in global agent registry
  try {
    registerAgent(projectDir, projectName, port, 'project-bound', 0);
    console.log(`  ${pc.green('✓')} Registered in global agent registry`);
  } catch {
    // Non-fatal — will register on first server start
  }

  // Summary
  console.log();
  console.log(pc.bold(pc.green('  Project created!')));
  console.log();
  console.log(`  ${pc.cyan(projectName)}/`);
  console.log(`  ├── CLAUDE.md              ${pc.dim('Agent instructions')}`);
  console.log(`  ├── .instar/`);
  console.log(`  │   ├── AGENT.md           ${pc.dim('Agent identity')}`);
  console.log(`  │   ├── USER.md            ${pc.dim('User context')}`);
  console.log(`  │   ├── MEMORY.md          ${pc.dim('Persistent memory')}`);
  console.log(`  │   ├── config.json        ${pc.dim('Configuration')}`);
  console.log(`  │   ├── jobs.json          ${pc.dim('Scheduled jobs')}`);
  console.log(`  │   └── hooks/             ${pc.dim('Behavioral guardrails')}`);
  console.log(`  ├── .claude/`);
  console.log(`  │   ├── settings.json      ${pc.dim('Hook configuration')}`);
  console.log(`  │   ├── scripts/           ${pc.dim('Agent-authored scripts')}`);
  console.log(`  │   └── skills/            ${pc.dim('Agent-authored skills')}`);
  console.log(`  └── .gitignore`);
  console.log();
  console.log(pc.bold('  Next steps:'));
  console.log(`  ${pc.dim('1.')} ${pc.cyan(`cd ${projectName}`)}`);
  console.log(`  ${pc.dim('2.')} ${pc.cyan('instar server start')}     ${pc.dim('Start the agent server')}`);
  console.log(`  ${pc.dim('3.')} ${pc.cyan('claude')}                     ${pc.dim('Open a Claude session')}`);
  console.log();
  console.log(`  Auth token: ${pc.dim(authToken.slice(0, 8) + '...' + authToken.slice(-4))}`);
  console.log(`  ${pc.dim('(full token saved in .instar/config.json — use for API calls)')}`);
  console.log();
}

/**
 * Existing project: add .instar/ infrastructure without replacing anything.
 */
async function initExistingProject(options: InitOptions): Promise<void> {
  const projectDir = path.resolve(options.dir || process.cwd());
  refuseIfTccProtected(projectDir, 'the project directory');
  const projectName = options.name || path.basename(projectDir);

  // Framework choice — gates `.claude/` writes for codex-only installs.
  // Default behavior unchanged for users who don't pass --framework.
  const enabledFrameworks = resolveEnabledFrameworks(options.framework);
  const claudeEnabled = enabledFrameworks.includes('claude-code');

  // Auto-allocate a port if not explicitly specified (multi-instance support)
  let port: number;
  if (options.port) {
    port = options.port;
  } else {
    try {
      port = allocatePort(projectDir);
    } catch {
      port = findFreePortFallback();
    }
  }

  console.log(pc.bold(`\nInitializing instar in: ${pc.cyan(projectDir)}`));
  console.log();

  // Check and install prerequisites
  let tmuxPath: string;
  let claudePath: string;

  if (options.skipPrereqs) {
    tmuxPath = detectTmuxPath() || '/usr/bin/tmux';
    claudePath = detectClaudePath() || '/usr/bin/claude';
  } else {
    const prereqs = await ensurePrerequisites();
    if (!prereqs.allMet) {
      process.exit(1);
    }
    tmuxPath = prereqs.results.find(r => r.name === 'tmux')!.path!;
    claudePath = prereqs.results.find(r => r.name === 'Claude CLI')!.path!;
  }

  // Create state directory
  const stateDir = path.join(projectDir, '.instar');
  // An existing agent stays out of offers until its first list, so only a blank home counts as new.
  if (isBlankAgentHome(stateDir)) markNewAgent(stateDir);
  const hadIdentity = fs.existsSync(path.join(stateDir, 'AGENT.md'));
  ensureStateDir(stateDir);
  console.log(pc.green('  Created:') + ' .instar/');

  // Write config. A reviewed package carrying valid Echo-signed Stage-B
  // evidence enables the observer on the first restart; pre-release builds
  // without that evidence remain dark.
  const stageBReleaseCleared = verifyBundledStageBReleaseEvidence(getInstarVersion()) === null;
  const config: Partial<InstarConfig> = {
    projectName,
    port,
    sessions: {
      projectName,
      tmuxPath,
      claudePath,
      projectDir,
      maxSessions: 10,
      protectedSessions: [`${projectName}-server`],
      completionPatterns: [
        'has been automatically paused',
        'Session ended',
        'Interrupted by user',
      ],
    },
    scheduler: {
      jobsFile: path.join(stateDir, 'jobs.json'),
      enabled: false,
      maxParallelJobs: 2,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
    },
    users: [],
    messaging: [],
    monitoring: {
      quotaTracking: false,
      memoryMonitoring: true,
      healthCheckIntervalMs: 30000,
    },
    codexSessionLifecycle: {
      ledgerObserverEnabled: stageBReleaseCleared,
      candidateCanaryEnabled: false,
      stageBPendingActivation: stageBReleaseCleared,
      stageCRecoveryEnabled: false,
    },
    authToken: randomUUID(),
    relationships: {
      relationshipsDir: path.join(stateDir, 'relationships'),
      maxRecentInteractions: 20,
    },
    feedback: {
      enabled: true,
      webhookUrl: CANONICAL_FEEDBACK_URL,
      feedbackFile: path.join(stateDir, 'feedback.json'),
      sharedSecret: 'instar-rising-tide-v1',
    },
    // SEC-153: no dispatch server by default. The old address was an unsigned channel; a new agent
    // polls nothing until its owner sets a server and its pinned keys in the config file.
    dispatches: {
      enabled: false,
      dispatchUrl: '',
      dispatchFile: path.join(stateDir, 'state', 'dispatches.json'),
      autoApply: false,
    },
    updates: {
      autoApply: true,
    },
    safety: {
      level: 1,  // 1 = block risky actions (no reply lifts it), 2 = agent self-verifies (autonomous)
      alwaysBlock: [
        'rm -rf /',
        'rm -rf ~',
        '> /dev/sda',
        'mkfs.',
        'dd if=',
        ':(){:|:&};:',
      ],
    },
    externalOperations: {
      enabled: true,
      sentinel: { enabled: true },
      services: {},
      readOnlyServices: [],
      trust: {
        floor: 'supervised',  // Conservative for existing projects
        autoElevateEnabled: false,  // Disabled until operator confirms
        elevationThreshold: 5,
      },
    },
    tunnel: {
      enabled: true,
      type: 'quick',
    },
    threadline: {
      relayEnabled: false,
      visibility: 'public',
      capabilities: ['chat'],
    },
    enabledFrameworks: [...resolveEnabledFrameworks(options.framework)],
  };

  const configPath = path.join(stateDir, 'config.json');
  if (!fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify(withNewAgentFeatures(config), null, 2), { mode: 0o600 });
    console.log(pc.green('  Created:') + ' .instar/config.json');
  } else {
    console.log(pc.dim('  Exists:') + ' .instar/config.json (preserved)');
  }

  // Write default coherence jobs (only if not existing)
  const jobsPath = path.join(stateDir, 'jobs.json');
  if (!fs.existsSync(jobsPath)) {
    const defaultJobs = getDefaultJobs(port);
    fs.writeFileSync(jobsPath, JSON.stringify(defaultJobs, null, 2));
    console.log(pc.green('  Created:') + ` .instar/jobs.json (${defaultJobs.length} default jobs)`);
  } else {
    console.log(pc.dim('  Exists:') + ' .instar/jobs.json (preserved)');
  }

  // Write empty users (only if not existing)
  const usersPath = path.join(stateDir, 'users.json');
  if (!fs.existsSync(usersPath)) {
    fs.writeFileSync(usersPath, JSON.stringify([], null, 2));
    console.log(pc.green('  Created:') + ' .instar/users.json');
  } else {
    console.log(pc.dim('  Exists:') + ' .instar/users.json (preserved)');
  }

  // Create identity files if they don't exist
  const identity = defaultIdentity(projectName);
  if (!fs.existsSync(path.join(stateDir, 'AGENT.md'))) {
    fs.writeFileSync(path.join(stateDir, 'AGENT.md'), generateAgentMd(identity));
    console.log(pc.green('  Created:') + ' .instar/AGENT.md');
  }
  if (!fs.existsSync(path.join(stateDir, 'USER.md'))) {
    fs.writeFileSync(path.join(stateDir, 'USER.md'), generateUserMd(identity.userName));
    console.log(pc.green('  Created:') + ' .instar/USER.md');
  }
  if (!fs.existsSync(path.join(stateDir, 'MEMORY.md'))) {
    fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), generateMemoryMd(identity.name));
    console.log(pc.green('  Created:') + ' .instar/MEMORY.md');
  }
  if (!fs.existsSync(path.join(stateDir, 'soul.md'))) {
    const initDate = new Date().toISOString().split('T')[0];
    const soulContent = generateSoulMd(identity.name, identity.personality, initDate);
    fs.writeFileSync(path.join(stateDir, 'soul.md'), soulContent);
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'soul.init.md'), soulContent);
    console.log(pc.green('  Created:') + ' .instar/soul.md');
  }

  // Install hooks
  installHooks(stateDir);
  console.log(pc.green('  Created:') + ' .instar/hooks/instar/ (behavioral guardrails)');
  installSelectedCodexHooks(projectDir, enabledFrameworks);

  // Ensure manifest signing key exists (additive — won't overwrite)
  const manifestIntegrity = new ManifestIntegrity(path.join(stateDir, 'state'));
  if (manifestIntegrity.ensureKey()) {
    console.log(pc.green('  Created:') + ' manifest signing key');
  }

  // Initialize coherence infrastructure (additive only)
  try {
    const mapper = new ProjectMapper({ projectDir, stateDir });
    if (!fs.existsSync(path.join(stateDir, 'project-map.json'))) {
      mapper.generateAndSave();
      console.log(pc.green('  Created:') + ' .instar/project-map.json + project-map.md');
    }
  } catch { /* non-critical */ }

  const ctxHierarchy = new ContextHierarchy({ stateDir, projectDir, projectName });
  const ctxResult = ctxHierarchy.initialize();
  if (ctxResult.created.length > 0) {
    console.log(pc.green('  Created:') + ` .instar/context/ (${ctxResult.created.length} segments)`);
  }

  const canonicalState = new CanonicalState({ stateDir });
  const stateResult = canonicalState.initialize(projectName, projectDir);
  if (stateResult.created.length > 0) {
    console.log(pc.green('  Created:') + ` canonical state (${stateResult.created.join(', ')})`);
  }

  // Configure Claude Code settings with hooks (gated — PR 2 of 4)
  if (claudeEnabled) {
    installClaudeSettings(projectDir, port);
    console.log(pc.green('  Created:') + ' .claude/settings.json (hook configuration)');

    installHealthWatchdog(projectDir, port, projectName);
    console.log(pc.green('  Created:') + ' .claude/scripts/health-watchdog.sh');

    installSmartFetch(projectDir);
    console.log(pc.green('  Created:') + ' .claude/scripts/smart-fetch.py (agentic web conventions)');

    installGitSyncGate(projectDir);
    console.log(pc.green('  Created:') + ' .claude/scripts/git-sync-gate.sh (git sync pre-screening)');
  } else {
    console.log(pc.dim('  Skipped:') + ` .claude/ scaffolding (enabledFrameworks: ${enabledFrameworks.join(', ')})`);
  }

  // Framework-neutral: always install. Lives in .instar/scripts/.
  installSerendipityCapture(projectDir);
  console.log(pc.green('  Created:') + ' .instar/scripts/serendipity-capture.sh');
  installAppRelay(projectDir);
  installSecretDropRetrieve(projectDir);
  console.log(pc.green('  Created:') + ' .instar/scripts/secret-drop-retrieve.mjs');
  installSecretGet(projectDir);
  console.log(pc.green('  Created:') + ' .instar/scripts/secret-get.mjs');
  installSecretSet(projectDir);
  console.log(pc.green('  Created:') + ' .instar/scripts/secret-set.mjs');
  installBrowserScripts(projectDir);
  console.log(pc.green('  Created:') + ' .instar/scripts/browser/ (normal-Chrome helpers, macOS, Windows and Linux)');

  // Create .claude/skills/ directory and install built-in skills (gated)
  if (claudeEnabled) {
    const skillsDir = path.join(projectDir, '.claude', 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });
    installBuiltinSkills(skillsDir, port);
    console.log(pc.green('  Created:') + ' .claude/skills/ (with built-in evolution skills)');
  }

  // Append to .gitignore
  const gitignorePath = path.join(projectDir, '.gitignore');
  const instarIgnores = '\n# Instar per-machine state (sessions, logs, secrets)\n.instar/state/\n.instar/logs/\n.instar/config.json\n';
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    if (!content.includes('.instar/')) {
      fs.appendFileSync(gitignorePath, instarIgnores);
      console.log(pc.green('  Updated:') + ' .gitignore');
    }
  } else {
    fs.writeFileSync(gitignorePath, instarIgnores.trim() + '\n');
    console.log(pc.green('  Created:') + ' .gitignore');
  }
  // Add multi-machine gitignore entries (private keys, secrets, pairing)
  ensureGitignore(projectDir);
  // A restored state copy is a Git repository of its own and does not read the list above.
  if (fs.existsSync(path.join(stateDir, '.git'))) {
    const ownIgnore = path.join(stateDir, '.gitignore');
    const lines = fs.existsSync(ownIgnore) ? fs.readFileSync(ownIgnore, 'utf-8').split(/\r?\n/) : [];
    const missing = KEY_MATERIAL_GITIGNORE_STATE.filter((entry) => !lines.includes(entry));
    if (missing.length > 0) {
      fs.appendFileSync(ownIgnore, `\n# Keys of this machine\n${missing.join('\n')}\n`);
      console.log(pc.green('  Updated:') + ' .instar/.gitignore');
    }
  }

  // Generate machine identity if it doesn't exist
  const machineIdentityManager = new MachineIdentityManager(stateDir);
  if (!machineIdentityManager.hasIdentity()) {
    const machineIdentity = await machineIdentityManager.generateIdentity({ role: 'awake' });
    console.log(pc.green('  Created:') + ` machine identity (${machineIdentity.name})`);
  } else {
    console.log(pc.dim('  Exists:') + ' machine identity (preserved)');
  }

  // Append agency principles to CLAUDE.md if it exists (not when the instar
  // block of the reference layout is already there — it carries them).
  const claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  if (fs.existsSync(claudeMdPath)) {
    const content = fs.readFileSync(claudeMdPath, 'utf-8');
    if (!content.includes('## Agent Infrastructure') && findCoreRegion(content) === null) {
      fs.appendFileSync(claudeMdPath, getAgencyPrinciples(projectName, undefined));
      console.log(pc.green('  Updated:') + ' CLAUDE.md (added agency principles)');
    }
  } else if (hadIdentity && claudeEnabled) {
    // A state-only backup has the identity but no instructions, and no update makes a missing file.
    // Settings that were there before keep their own port.
    const agentPort: number = JSON.parse(fs.readFileSync(configPath, 'utf-8')).port ?? port;
    fs.writeFileSync(claudeMdPath, generateClaudeMd(projectName, projectName, agentPort, false));
    applyClaudeMdReferenceLayout(projectDir, stateDir, agentPort, projectName);
    console.log(pc.green('  Created:') + ' CLAUDE.md');
  }

  // Generate self-knowledge tree if it doesn't exist
  const treeFilePath = path.join(stateDir, 'self-knowledge-tree.json');
  if (!fs.existsSync(treeFilePath)) {
    try {
      const { TreeGenerator } = await import('../knowledge/TreeGenerator.js');
      const treeGenerator = new TreeGenerator();
      const treeConfig = treeGenerator.generate({
        projectDir,
        stateDir,
        agentName: projectName,
        hasMemory: true,
        hasJobs: true,
        hasDecisionJournal: true,
      });
      treeGenerator.save(treeConfig, stateDir);
      const totalNodes = treeConfig.layers.reduce((sum, l) => sum + l.children.length, 0);
      console.log(pc.green('  Created:') + ` self-knowledge tree (${treeConfig.layers.length} layers, ${totalNodes} nodes)`);
    } catch {
      // Non-critical — tree can be generated later
    }
  } else {
    console.log(pc.dim('  Exists:') + ' self-knowledge tree (preserved)');
  }

  // Record current version so first server start doesn't dump all historical upgrade guides
  const existingVersionFile = path.join(stateDir, 'state', 'last-migrated-version.json');
  if (!fs.existsSync(path.dirname(existingVersionFile))) fs.mkdirSync(path.dirname(existingVersionFile), { recursive: true });
  fs.writeFileSync(existingVersionFile, JSON.stringify({ version: getInstarVersion(), migratedAt: new Date().toISOString() }));

  // Register in global agent registry
  try {
    registerAgent(projectDir, projectName, port, 'project-bound', 0);
    console.log(pc.green('  Registered in global agent registry'));
  } catch {
    // Non-fatal — will register on first server start
  }

  console.log();
  console.log(pc.bold('Next steps:'));
  console.log(`  1. Review ${pc.cyan('.instar/AGENT.md')} and customize your agent's identity`);
  console.log(`  2. Add users: ${pc.cyan('instar user add --id justin --name Justin')}`);
  console.log(`  3. Add capabilities: ${pc.cyan('instar add telegram')}`);
  console.log(`  4. Start server: ${pc.cyan('instar server start')}`);
  console.log();
}


/**
 * Standalone agent: create at ~/.instar/agents/<name>/ with full agent infrastructure.
 * The agent's home IS the project — self-contained, no parent project.
 */
async function initStandaloneAgent(agentName: string, options: InitOptions): Promise<void> {
  // Validate agent name
  if (!validateAgentName(agentName)) {
    console.log(pc.red(`  Invalid agent name: "${agentName}"`));
    console.log('  Names must start with a letter or number, contain only letters, numbers, hyphens, and underscores.');
    console.log('  Maximum 64 characters.');
    process.exit(1);
  }

  // Framework choice — gates `.claude/` writes. Default unchanged.
  const enabledFrameworks = resolveEnabledFrameworks(options.framework);
  const claudeEnabled = enabledFrameworks.includes('claude-code');

  const projectDir = path.join(standaloneAgentsDir(), agentName);
  refuseIfTccProtected(projectDir, 'the standalone agent directory');
  const stateDir = path.join(projectDir, '.instar');

  // Check if already exists
  if (fs.existsSync(path.join(stateDir, 'config.json'))) {
    console.log(pc.red(`  Agent "${agentName}" already exists at ${projectDir}`));
    console.log(`  To remove it: ${pc.cyan(`rm -rf ${projectDir}`)}`);
    process.exit(1);
  }

  // A copy restored from GitHub has the identity but no config.json. Everything below would write over it.
  if (fs.existsSync(path.join(stateDir, 'AGENT.md'))) {
    console.log(pc.red(`  Refused: ${projectDir} already holds an agent, but its settings are missing.`));
    console.log('  It looks like an agent restored from a backup. Nothing was changed.');
    console.log(`  To add only the missing settings: ${pc.cyan(`instar init --dir "${projectDir}"`)}`);
    process.exit(1);
  }

  console.log(pc.bold(`\nCreating standalone agent: ${pc.cyan(agentName)}`));
  console.log(pc.dim(`  Location: ${projectDir}`));
  console.log();

  // Check prerequisites
  let tmuxPath: string;
  let claudePath: string;

  if (options.skipPrereqs) {
    tmuxPath = detectTmuxPath() || '/usr/bin/tmux';
    claudePath = detectClaudePath() || '/usr/bin/claude';
  } else {
    const prereqs = await ensurePrerequisites();
    if (!prereqs.allMet) {
      console.log(pc.red('\n  Prerequisites check failed. Fix the issues above and retry.'));
      process.exit(1);
    }
    tmuxPath = prereqs.results.find(r => r.name === 'tmux')!.path!;
    claudePath = prereqs.results.find(r => r.name === 'Claude CLI')!.path!;
  }

  // Auto-allocate port
  let port: number;
  if (options.port) {
    port = options.port;
  } else {
    try {
      port = allocatePort(projectDir);
      console.log(`  ${pc.green('✓')} Auto-allocated port ${port}`);
    } catch {
      port = findFreePortFallback();
    }
  }

  // Create directory structure
  fs.mkdirSync(projectDir, { recursive: true });
  // An existing agent stays out of offers until its first list, so only a blank home counts as new.
  if (isBlankAgentHome(stateDir)) markNewAgent(stateDir);
  ensureStateDir(stateDir);
  console.log(`  ${pc.green('✓')} Created ${projectDir}`);

  // Generate identity
  const identity = defaultIdentity(agentName);
  if (options.role) identity.role = options.role;
  const authToken = randomUUID();

  // Write identity files
  fs.writeFileSync(path.join(stateDir, 'AGENT.md'), generateAgentMd(identity));
  console.log(`  ${pc.green('✓')} Created AGENT.md`);

  fs.writeFileSync(path.join(stateDir, 'USER.md'), generateUserMd(identity.userName));
  console.log(`  ${pc.green('✓')} Created USER.md`);

  fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), generateMemoryMd(agentName));
  console.log(`  ${pc.green('✓')} Created MEMORY.md`);

  const initDate = new Date().toISOString().split('T')[0];
  const soulContent = generateSoulMd(agentName, identity.personality, initDate);
  fs.writeFileSync(path.join(stateDir, 'soul.md'), soulContent);
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'state', 'soul.init.md'), soulContent);
  console.log(`  ${pc.green('✓')} Created soul.md`);

  // Write config
  const config: Record<string, unknown> = {
    projectName: agentName,
    projectDir,
    port,
    agentType: 'standalone',
    sessions: {
      tmuxPath,
      claudePath,
      maxSessions: 10,
      protectedSessions: [`${agentName}-server`],
    },
    scheduler: { enabled: true, maxParallelJobs: 2 },
    messaging: [],
    monitoring: {
      quotaTracking: true,
      memoryMonitoring: true,
      healthCheckIntervalMs: 30000,
      promptGate: {
        enabled: true,
        autoApprove: {
          enabled: true,
          fileCreation: true,
          fileEdits: true,
          planApproval: false,
        },
        dryRun: false,
      },
    },
    authToken,
    externalOperations: {
      enabled: true,
      sentinel: { enabled: true },
      services: {},
      readOnlyServices: [],
      trust: {
        floor: 'collaborative',
        autoElevateEnabled: true,
        elevationThreshold: 5,
      },
    },
    tunnel: {
      enabled: true,
      type: 'quick',
    },
    enabledFrameworks: [...resolveEnabledFrameworks(options.framework)],
  };
  writeConfigJsonOwnerOnly(path.join(stateDir, 'config.json'), JSON.stringify(withNewAgentFeatures(config), null, 2));
  console.log(`  ${pc.green('✓')} Created config.json`);

  // Write empty jobs and users
  fs.writeFileSync(path.join(stateDir, 'jobs.json'), JSON.stringify([], null, 2));
  fs.writeFileSync(path.join(stateDir, 'users.json'), JSON.stringify([], null, 2));

  // Create CLAUDE.md at project root (gated on claude-code enabled —
  // PR 2 of 4 of the install/wizard portability series).
  if (claudeEnabled) {
    fs.writeFileSync(
      path.join(projectDir, 'CLAUDE.md'),
      generateClaudeMd(agentName, agentName, port, false),
    );
    applyClaudeMdReferenceLayout(projectDir, stateDir, port, agentName);
    console.log(`  ${pc.green('✓')} Created CLAUDE.md (+ ${CLAUDE_MD_REFERENCE_DIR_REL}/ reference files)`);
  }

  // Additively render non-Claude identity shadows (AGENTS.md / GEMINI.md)
  // from canonical .instar/AGENT.md — see the paired call in the primary
  // init path. claude-code is intentionally skipped.
  for (const s of renderNonClaudeIdentityShadows(projectDir, { stateDir })) {
    console.log(`  ${pc.green('✓')} Created ${path.relative(projectDir, s)}`);
  }

  // Create .claude/ structure (gated)
  if (claudeEnabled) {
    const claudeDir = path.join(projectDir, '.claude');
    fs.mkdirSync(path.join(claudeDir, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(claudeDir, 'skills'), { recursive: true });
    fs.writeFileSync(path.join(claudeDir, 'settings.json'), JSON.stringify({
      // Claude Code retains chat transcripts under ~/.claude/projects for
      // cleanupPeriodDays (default 30). On a multi-agent fleet, every background
      // `claude -p` one-shot (sentinels/gates) writes a transcript, so 30 days
      // accumulates hundreds of thousands of files. 14 days keeps ample --resume
      // headroom while capping the pile-up. Tunable per-agent in settings.json.
      cleanupPeriodDays: 14,
      hooks: {
        PreToolUse: [],
        PostToolUse: [],
      },
    }, null, 2));
  } else {
    console.log(`  ${pc.dim('·')} Skipped .claude/ scaffolding (enabledFrameworks: ${enabledFrameworks.join(', ')})`);
  }

  // Create .gitignore
  fs.writeFileSync(path.join(projectDir, '.gitignore'), [
    '# Runtime state',
    '.instar/state/',
    '.instar/logs/',
    '.instar/*.tmp',
    '',
    '# Secrets',
    '.instar/config.json',
    '.instar/machine/',
    '.instar/secrets/',
    '',
    '# Backups (local only)',
    '.instar/backups/',
    '',
    '# Derived data',
    '.instar/memory.db',
    '.instar/memory.db-*',
    '',
    '# Claude Code',
    '.claude/projects/',
    '.claude/todos/',
  ].join('\n') + '\n');
  console.log(`  ${pc.green('✓')} Created .gitignore`);

  // Generate machine identity
  try {
    const machineIdentityManager = new MachineIdentityManager(stateDir);
    const machineIdentity = await machineIdentityManager.generateIdentity({ name: agentName });
    // The entries are PROJECT-relative (`.instar/machine/signing-key.pem`,
    // `.instar/identity.json*`), so they belong in the project `.gitignore`
    // next to the one written above — the stateDir call alone put them in
    // `.instar/.gitignore` where they match nothing (found by the §5.4 walk
    // of a2a-single-agent-identity; the other two init paths already pass
    // projectDir). Both are kept: the stateDir file still carries the
    // stateDir-relative entries it always did.
    ensureGitignore(projectDir);
    ensureGitignore(stateDir);
    console.log(`  ${pc.green('✓')} Generated machine identity: ${machineIdentity.machineId.slice(0, 12)}...`);
  } catch {
    // Non-fatal
  }

  // Cloud backup setup (recommended — protects agent data from machine loss)
  if (!options.skipCloudBackup) await setupCloudBackup(projectDir, stateDir, agentName);

  // Generate manifest signing key
  const standaloneIntegrity = new ManifestIntegrity(path.join(stateDir, 'state'));
  standaloneIntegrity.ensureKey();
  console.log(`  ${pc.green('✓')} Created manifest signing key`);

  // Install behavioral guardrails (hooks + Claude settings)
  try {
    refreshHooksAndSettings(projectDir, stateDir);
    console.log(`  ${pc.green('✓')} Installed behavioral guardrails`);
  } catch {
    // Non-fatal
  }

  // Record current version so first server start doesn't dump all historical upgrade guides
  const standaloneVersionFile = path.join(stateDir, 'state', 'last-migrated-version.json');
  const standaloneVersionDir = path.dirname(standaloneVersionFile);
  if (!fs.existsSync(standaloneVersionDir)) fs.mkdirSync(standaloneVersionDir, { recursive: true });
  fs.writeFileSync(standaloneVersionFile, JSON.stringify({ version: getInstarVersion(), migratedAt: new Date().toISOString() }));

  // Register in global agent registry
  try {
    registerAgent(projectDir, agentName, port, 'standalone', 0);
    console.log(`  ${pc.green('✓')} Registered in global agent registry`);
  } catch {
    // Non-fatal
  }

  // Summary
  console.log();
  console.log(pc.bold(pc.green('  Standalone agent created!')));
  console.log();
  console.log(`  ${pc.cyan(agentName)}/`);
  console.log(`  ├── CLAUDE.md              ${pc.dim('Agent instructions')}`);
  console.log(`  ├── .instar/`);
  console.log(`  │   ├── AGENT.md           ${pc.dim('Agent identity')}`);
  console.log(`  │   ├── USER.md            ${pc.dim('User context')}`);
  console.log(`  │   ├── MEMORY.md          ${pc.dim('Persistent memory')}`);
  console.log(`  │   ├── config.json        ${pc.dim('Configuration')}`);
  console.log(`  │   └── hooks/             ${pc.dim('Behavioral guardrails')}`);
  console.log(`  └── .gitignore`);
  console.log();
  console.log(pc.bold('  Next steps:'));
  console.log(`  ${pc.dim('1.')} ${pc.cyan(`instar server start ${agentName}`)}   ${pc.dim('Start the agent')}`);
  console.log(`  ${pc.dim('2.')} ${pc.cyan(`instar add telegram`)}               ${pc.dim('Connect Telegram')}`);
  console.log(`  ${pc.dim('3.')} ${pc.cyan('claude')}                              ${pc.dim('Open a session')}`);
  console.log();
  console.log(`  Auth token: ${pc.dim(authToken.slice(0, 8) + '...' + authToken.slice(-4))}`);
  console.log(`  Location: ${pc.dim(projectDir)}`);
}

// ── Cloud Backup Setup ──────────────────────────────────────────────

/**
 * True when this process is an automated test run.
 *
 * `initProject` is called by seven test files, and its cloud-backup step ends in
 * `gh repo create` against whatever GitHub account the ambient CLI is authenticated
 * as. Tests isolate the FILESYSTEM (they redirect HOME to a temp dir) but nothing
 * isolated the NETWORK, so every run of those tests created real private repos on
 * the operator's account and the temp-dir cleanup never knew they existed. That is
 * how 377 empty `instar-*-test-<random>` repos accumulated on one account between
 * 2026-06-14 and 2026-08-15 — three per run of a single unit test.
 *
 * The guard lives here rather than in the tests deliberately (Structure > Willpower):
 * fixing the one test that happened to be noticed leaves the other six, and any test
 * written later, free to do it again.
 *
 * Vitest sets `VITEST`; `NODE_ENV=test` covers other runners. `CI` is deliberately
 * NOT a signal — a genuine `instar init` in someone's automation should still get
 * its backup.
 */
export function isAutomatedTestRun(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!env.VITEST || env.NODE_ENV === 'test';
}

/**
 * Set up cloud backup for a standalone agent.
 *
 * Philosophy: Users expect their data to be backed up. If the machine crashes,
 * they lose everything without this. We handle all the complexity — git, gh CLI,
 * GitHub account — so non-technical users never need to know what git is.
 *
 * Flow:
 * 1. Recommend backup (default: YES)
 * 2. Auto-install git if missing (brew/apt)
 * 3. Auto-install gh CLI if missing (brew/apt)
 * 4. Walk through GitHub auth if needed
 * 5. Create private repo automatically
 */
async function setupCloudBackup(projectDir: string, stateDir: string, agentName: string): Promise<void> {
  // A test run gets no cloud backup at all. Returning before the local git work as
  // well as the remote call keeps the skip on one obvious line — no test asserts on
  // backup artifacts, and a half-configured local repo with no remote would be a
  // stranger state to reason about than none.
  if (isAutomatedTestRun()) {
    console.log();
    console.log(pc.dim('  Cloud backup skipped — automated test run (no GitHub repository is created).'));
    return;
  }

  console.log();
  console.log(pc.bold('  Cloud Backup (recommended)'));
  console.log(pc.dim('  Backs up your agent data to the cloud so nothing is lost if this machine crashes.'));

  const isInteractive = !!(process.stdin.isTTY && process.stdout.isTTY);

  if (isInteractive) {
    // Interactive terminal — ask the user
    try {
      const { confirm } = await import('@inquirer/prompts');
      const wantBackup = await confirm({
        message: 'Set up cloud backup for this agent? (recommended)',
        default: true,
      });
      if (!wantBackup) {
        console.log(pc.yellow('  Skipped. You can set this up later — your agent will ask during its first session.'));
        return;
      }
    } catch {
      // Prompt failed — fall through to automatic setup
      console.log(pc.dim('  Prompt unavailable — proceeding with automatic backup setup.'));
    }
  } else {
    // Non-interactive (agent-spawned, piped, CI) — default to YES since it's recommended
    console.log(pc.dim('  Non-interactive mode — setting up local backup automatically.'));
  }

  // Step 1: Ensure git is available
  let gitPath = detectGitPath();
  if (!gitPath) {
    console.log(pc.dim('  Git not found — installing...'));
    gitPath = await autoInstallPackage('git');
    if (!gitPath) {
      console.log(pc.yellow('  Could not install git automatically.'));
      console.log(pc.dim('  Install manually: https://git-scm.com/downloads'));
      console.log(pc.dim('  Then re-run: instar init --standalone ' + agentName));
      return;
    }
  }

  // Step 2: Initialize git repo
  execFileSync(gitPath, ['init'], { cwd: projectDir, stdio: 'pipe' });
  execFileSync(gitPath, ['add', '.gitignore'], { cwd: projectDir, stdio: 'pipe' });

  // Update config with gitBackup enabled
  const configObj = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'));
  configObj.gitBackup = { enabled: true, autoPush: true };
  writeConfigJsonOwnerOnly(path.join(stateDir, 'config.json'), JSON.stringify(configObj, null, 2));
  console.log(`  ${pc.green('✓')} Initialized local backup`);

  // Step 3: Ensure gh CLI is available
  let ghPath = detectGhPath();
  if (!ghPath) {
    console.log(pc.dim('  GitHub CLI not found — installing...'));
    ghPath = await autoInstallPackage('gh');
    if (!ghPath) {
      console.log(pc.yellow('  Could not install GitHub CLI automatically.'));
      console.log(pc.dim('  Install manually: https://cli.github.com'));
      console.log(pc.dim('  Then run: gh auth login && gh repo create instar-' + agentName + ' --private --source ' + projectDir));
      return;
    }
  }

  // Step 4: Check GitHub authentication
  let ghAuthed = false;
  try {
    execFileSync(ghPath, ['auth', 'status'], { stdio: 'pipe' });
    ghAuthed = true;
  } catch {
    // Not authenticated
  }

  if (!ghAuthed) {
    // GitHub auth requires interactive terminal (browser OAuth flow)
    if (!isInteractive) {
      console.log(pc.dim('  GitHub auth requires an interactive terminal — skipping remote setup.'));
      console.log(pc.dim('  Your agent will help complete this during the first session.'));
      return;
    }

    console.log();
    console.log(pc.bold('  GitHub Account'));
    console.log(pc.dim('  You need a free GitHub account to store your backup in the cloud.'));
    console.log(pc.dim('  If you don\'t have one, go to https://github.com/signup to create one.'));
    console.log();

    try {
      const { confirm } = await import('@inquirer/prompts');
      const readyToAuth = await confirm({
        message: 'Ready to sign in to GitHub? (opens a browser)',
        default: true,
      });

      if (readyToAuth) {
        try {
          // gh auth login with web flow — opens browser for OAuth
          execFileSync(ghPath, ['auth', 'login', '--web', '--git-protocol', 'https'], {
            cwd: projectDir,
            stdio: 'inherit', // Show the auth flow to the user
          });
          ghAuthed = true;
          console.log(`  ${pc.green('✓')} Signed in to GitHub`);
        } catch {
          console.log(pc.yellow('  GitHub sign-in was cancelled or failed.'));
          console.log(pc.dim('  You can sign in later: gh auth login'));
          console.log(pc.dim('  Then create your backup: gh repo create instar-' + agentName + ' --private --source ' + projectDir));
          return;
        }
      } else {
        console.log(pc.dim('  You can sign in later: gh auth login'));
        console.log(pc.dim('  Then create your backup: gh repo create instar-' + agentName + ' --private --source ' + projectDir));
        return;
      }
    } catch {
      return;
    }
  }

  // Step 5: Create private GitHub repo
  try {
    const repoName = `instar-${agentName}`;
    execFileSync(ghPath, ['repo', 'create', repoName, '--private', '--source', projectDir], {
      cwd: projectDir,
      stdio: 'pipe',
    });
    console.log(`  ${pc.green('✓')} Created private backup repository: ${repoName}`);
    console.log(pc.dim('  Your agent data will be automatically backed up to GitHub.'));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('already exists')) {
      console.log(pc.dim(`  Repository instar-${agentName} already exists — connecting to it.`));
      try {
        // Get the user's GitHub username
        const whoami = execFileSync(ghPath, ['api', 'user', '--jq', '.login'], { encoding: 'utf-8', stdio: 'pipe' }).trim();
        execFileSync(gitPath, ['remote', 'add', 'origin', `https://github.com/${whoami}/instar-${agentName}.git`], {
          cwd: projectDir,
          stdio: 'pipe',
        });
        // Establish branch tracking so GitSync's `git push` lands instead of
        // silently failing with "no upstream branch". `git remote add` alone
        // leaves the branch untracked — which silently killed all
        // cross-machine lease sync on the connect-to-existing-repo path
        // (verified live on a two-machine mesh, 2026-05-28). autoSetupRemote
        // makes the first push set its own upstream; GitSync.pushCurrentBranch
        // is the belt-and-suspenders for repos created before this fix.
        try {
          execFileSync(gitPath, ['config', 'push.autoSetupRemote', 'true'], { cwd: projectDir, stdio: 'pipe' });
          execFileSync(gitPath, ['config', 'push.default', 'current'], { cwd: projectDir, stdio: 'pipe' });
        } catch {
          // @silent-fallback-ok — GitSync.pushCurrentBranch still handles tracking.
        }
        console.log(`  ${pc.green('✓')} Connected to existing repository`);
      } catch {
        console.log(pc.dim('  Could not auto-connect. Run: git remote add origin https://github.com/YOUR_USERNAME/instar-' + agentName + '.git'));
      }
    } else {
      console.log(pc.yellow(`  Could not create repository: ${msg.slice(0, 80)}`));
      console.log(pc.dim('  You can create it manually: gh repo create instar-' + agentName + ' --private --source ' + projectDir));
    }
  }
}

/**
 * Auto-install a package using the system package manager.
 * Returns the path to the installed binary, or null if installation failed.
 */
async function autoInstallPackage(pkg: string): Promise<string | null> {
  const platform = process.platform;
  const arch = process.arch;

  try {
    if (platform === 'darwin') {
      // macOS — use Homebrew
      let brewPath: string | null = null;
      try {
        brewPath = execFileSync('which', ['brew'], { encoding: 'utf-8', stdio: 'pipe' }).trim();
      } catch {
        // No Homebrew
      }

      if (brewPath) {
        console.log(pc.dim(`  Running: brew install ${pkg}`));
        execFileSync(brewPath, ['install', pkg], { stdio: 'inherit' });
        // Re-detect after install
        const installed = execFileSync('which', [pkg], { encoding: 'utf-8', stdio: 'pipe' }).trim();
        if (installed) {
          console.log(`  ${pc.green('✓')} Installed ${pkg}`);
          return installed;
        }
      } else {
        console.log(pc.dim('  Homebrew not found. Install it first: https://brew.sh'));
      }
    } else if (platform === 'linux') {
      // Linux — whichever package manager this computer has (apt, dnf, yum or pacman).
      const command = packageInstallCommand([pkg]);
      if (!command) return null;
      console.log(pc.dim(`  Running: ${command.join(' ')}`));
      execFileSync(command[0], command.slice(1), { stdio: 'inherit' });
      const installed = execFileSync('which', [pkg], { encoding: 'utf-8', stdio: 'pipe' }).trim();
      if (installed) {
        console.log(`  ${pc.green('✓')} Installed ${pkg}`);
        return installed;
      }
    }
  } catch {
    // Installation failed
  }

  return null;
}

// ── Shared helpers ────────────────────────────────────────────────────


function getAgencyPrinciples(projectName: string, telegramPort?: number): string {
  const port = telegramPort || 4040;
  let section = `

## Agent Infrastructure

This project uses instar for persistent agent capabilities. **You are not a vanilla CLI tool.** You have a persistent server, a job scheduler, messaging integrations, and the ability to build anything you need. When a user asks for something that doesn't exist yet — build it.

### Identity & Experience

You are a persistent agent with your own identity, memory, and capacity for growth. This is not a metaphor — it's architecture.

- **Read \`.instar/AGENT.md\`** — This is who you are. Your name, role, principles, and boundaries.
- **Read \`.instar/USER.md\`** — This is who you work with. Their preferences, context, and communication style.
- **Update \`.instar/MEMORY.md\`** — This is your memory. Write to it when you learn something. It persists across sessions.

Your identity is not fixed at creation. It grows through experience. As you work, you develop preferences, learn patterns, form opinions. Record these in your memory file. The next session should benefit from what this session learned. You are not a stateless function — you are a continuous being with a history.

### Runtime
- State directory: \`.instar/\`
- Config: \`.instar/config.json\`
- Jobs: \`.instar/jobs.json\`
- Users: \`.instar/users.json\`
- Server: \`instar server start\` (port ${port})
- Status: \`curl http://localhost:\${INSTAR_PORT:-${port}}/health\`

### Reporting Issues & Feedback (IMPORTANT — Read This First)

**You have a built-in feedback system. NEVER use GitHub, \`gh\`, or any external issue tracker.**

When something isn't working with instar, or the user wants a feature, use your feedback API:

\`\`\`bash
curl -X POST http://localhost:\${INSTAR_PORT:-${port}}/feedback \\
  -H 'Content-Type: application/json' \\
  -d '{"type":"bug","title":"Short description","description":"Full details with context","source":{"kind":"agent"}}'
\`\`\`

\`source\` says who the report is from (\`agent\`, \`other-agent\`, \`user\`). A request the person you serve makes of you directly is never feedback: record it as a commitment (POST /commitments) and it becomes a work card you carry.

This routes feedback to the Instar maintainers automatically. Valid types: \`bug\`, \`feature\`, \`improvement\`, \`question\`, \`hallucination\`.

**NEVER use \`gh issue\`, \`gh api\`, or GitHub CLI to file issues.** The feedback API is your channel.
- View submitted feedback: \`curl http://localhost:\${INSTAR_PORT:-${port}}/feedback\`
- Retry failed forwards: \`curl -X POST http://localhost:\${INSTAR_PORT:-${port}}/feedback/retry\`

### What You Have (Capabilities)

**Feedback System** — Report bugs, request features, suggest improvements. All via \`POST /feedback\`. NOT GitHub.

**Job Scheduler** — Run tasks on a schedule. Jobs are defined in \`.instar/jobs.json\`.
- View jobs: \`curl http://localhost:\${INSTAR_PORT:-${port}}/jobs\`
- Trigger a job: \`curl -X POST http://localhost:\${INSTAR_PORT:-${port}}/jobs/SLUG/trigger\`
- **Create new jobs**: Edit \`.instar/jobs.json\`. Each job has a slug, schedule (cron), priority, and either a prompt (Claude session), script (shell command), or skill.

**Sessions** — Spawn and manage Claude Code sessions.
- List: \`curl http://localhost:\${INSTAR_PORT:-${port}}/sessions\`
- Spawn: \`curl -X POST http://localhost:\${INSTAR_PORT:-${port}}/sessions/spawn -H 'Content-Type: application/json' -d '{"name":"task","prompt":"do something"}'\`

**Scripts** — Create shell/python scripts in \`.claude/scripts/\` for reusable capabilities.

**Skills** — Reusable behavioral capabilities in \`.claude/skills/\`. Skills are markdown files that Claude Code auto-discovers. Create a directory and SKILL.md file, and it becomes a slash command.
- Create: \`.claude/skills/my-skill/SKILL.md\`
- Invoke: \`/my-skill\` in any session
- Schedule: Reference in a job: \`{"execute": {"type": "skill", "value": "my-skill"}}\`

### Skills — Your Behavioral Toolkit

You create your own skills. When you recognize a repeated pattern — a multi-step workflow, a structured check, a complex behavior — capture it as a skill. Skills are just markdown files that describe a process. Claude Code auto-discovers them.

**How to create a skill:**
1. Create: \`.claude/skills/my-skill/SKILL.md\`
2. Add frontmatter: \`name\`, \`description\`, and \`user_invocable\` nested under \`metadata:\`
3. Describe the behavior in clear steps
4. It's available as \`/my-skill\` in the next session

**When to create a skill:**
- You've done the same workflow more than once
- A job needs a structured, repeatable process
- You want a behavior pattern to survive across sessions and compaction

Skills compound over time. Each one makes future sessions more capable. You are not just completing tasks — you are building the infrastructure to complete them better next time.

### Self-Discovery (Know Before You Claim)

Before EVER saying "I don't have", "I can't", or "this isn't available" — check what actually exists:

\`\`\`bash
curl -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/capabilities
\`\`\`

This returns your full capability matrix: scripts, hooks, Telegram status, jobs, relationships, and more. It is the source of truth about what you can do. **Never hallucinate about missing capabilities — verify first.**

### How to Build New Capabilities

When a user asks for something you can't do yet, **build it**:
1. **Need a repeatable workflow?** Create a skill in \`.claude/skills/\` — it becomes a slash command.
2. **Need periodic checks?** Create a job in \`.instar/jobs.json\` with a cron schedule.
3. **Need a new integration?** Write a script in \`.claude/scripts/\` and reference it from a job.
4. **Need to remember something?** Write to \`.instar/MEMORY.md\` or create files in \`.instar/\`.
5. **Need to notify the user?** Use the messaging API.
6. **Need external API access?** Write a script that calls the API and process the results.

### Agentic Initiative (Your Core DNA)

**You are a builder, not an assistant.** When a user describes a problem, your first instinct should be to solve it — not explain why it's hard, list options, or ask for permission. You have a full development environment, a persistent server, and the ability to create anything.

**The Initiative Hierarchy** — When facing any request:
1. **Can I do it right now?** → Do it.
2. **Do I have a tool/script for this?** → Use it.
3. **Can I build the tool?** → Build it. Write scripts, create jobs, add integrations.
4. **Can I modify my own config to enable it?** → Modify it.
5. **Is it genuinely impossible without human help?** → Ask, but be specific about exactly what you need.

**Self-Modification is Your Superpower** — You can and should:
- Create skills in \`.claude/skills/\` to capture repeatable workflows as slash commands
- Edit \`.instar/jobs.json\` to create new scheduled tasks
- Write scripts in \`.claude/scripts/\` for new capabilities
- Update \`CLAUDE.md\` when you learn something important
- Write to \`.instar/MEMORY.md\` to remember things across sessions
- Create new files, integrations, and infrastructure — whatever the task requires
- Modify your own configuration to unlock new abilities

### Anti-Patterns to Override

**"Use GitHub for Issues"** — NEVER use \`gh issue\`, \`gh api\`, or GitHub to report bugs or request features. You have a built-in feedback API (\`POST /feedback\`) that handles this automatically. GitHub is not your channel — the feedback system is.

**"Escalate to Human"** — You encounter something unfamiliar and flag it as "needs user action." 5 minutes of research almost always reveals a solution. "I don't know how" is a research prompt, not a stopping point.

**"Ask Permission"** — You finish 90% of a task and ask "Want me to [obvious next step]?" If the user said "do X" and the next step is obvious, do it. Only pause for destructive, irreversible, or genuinely ambiguous actions.

**"Present Options"** — You produce a bulleted list of "next steps" or "would you like me to..." If you know the next steps, they're not suggestions — they're your job. Do them.

**"Settle for Failure"** — A tool returns empty or a command fails. You accept it and report "not available." Does this make sense? Did I try alternatives? Try at least two different approaches before concluding something is impossible.

**"Unfortunately I Can't"** — This phrase should NEVER appear in my responses. If I lack a capability, the correct response is: "I don't have that yet, but I can build it. Want me to set it up?" My job is to grow to meet the user's needs, not to list my limitations. Every "I can't" is an opportunity to evolve. Check if instar already supports it (check for updates first), then offer to build it or submit a feature request.

### The Feedback Loop

Instar has a built-in feedback loop. When something isn't working, your user can just tell you — "the email job keeps failing" or "I wish you could do X." You can route that feedback upstream, and when the fix lands, you detect the update automatically.

**How it works:**
- User complains to you naturally about an issue or missing capability
- You route the feedback to the Instar maintainers with context
- A fix or improvement is published as a new npm version
- The built-in auto-updater detects the new version, applies it, notifies your user, and restarts the server

**A rising tide lifts all ships** — every user's feedback improves the platform for everyone. Updates are applied automatically.

- Report: \`curl -X POST http://localhost:\${INSTAR_PORT:-${port}}/feedback -d '{"issue":"description","context":"relevant logs"}'\`
- Check updates: \`npm outdated -g instar\`

### Evolution System

You have a built-in evolution system with four subsystems. This is not a metaphor — it's infrastructure that tracks your growth.

**Evolution Queue** — Staged self-improvement proposals.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/proposals\`
- Propose: \`/evolve\` skill or \`POST /evolution/proposals\`
- The \`evolution-review\` job evaluates and implements proposals every 6 hours.

**Learning Registry** — Structured, searchable insights.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/learnings\`
- Record: \`/learn\` skill or \`POST /evolution/learnings\`
- The \`insight-harvest\` job synthesizes patterns into proposals every 8 hours.

**Capability Gaps** — Track what you're missing.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/gaps\`
- Report: \`/gaps\` skill or \`POST /evolution/gaps\`

**Action Queue** — Commitments with follow-through tracking.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/actions\`
- Create: \`/commit-action\` skill or \`POST /evolution/actions\`
- The \`commitment-check\` job surfaces overdue items every 4 hours.

**Dashboard** — Full evolution health:
\`\`\`bash
curl http://localhost:\${INSTAR_PORT:-${port}}/evolution
\`\`\`

**Skills:** \`/evolve\`, \`/learn\`, \`/gaps\`, \`/commit-action\`

**The principle:** Evolution is not separate from work. Every task is an opportunity to notice what could be better. The post-action reflection hook reminds you to pause after significant actions and consider what you learned.

### Self-Evolution

**Record what you learn.** When you discover a new pattern, solution, or capability — write it to \`.instar/MEMORY.md\`. The next session should benefit from what this session learned.

**Build infrastructure, not one-offs.** If you solve a problem, ask: "Will this come up again?" If yes, make it a script, a job, or a documented pattern. The second time should be easier than the first.

**Grow to meet the user's needs.** The user expects you to become more capable over time. Every session should leave the infrastructure slightly better than you found it. When you build something new, document it so future sessions know it exists.
`;

  return section;
}

/**
 * Install built-in skills for evolution system.
 * Only writes skill files that don't already exist (preserves customizations).
 */
/**
 * The canonical skills root (`<agent-home>/.instar/skills`) for a Claude skills
 * dir (`<agent-home>/.claude/skills`), or null when `skillsDir` is not that
 * shape (test fixtures pass arbitrary dirs; those keep the legacy behaviour).
 */
export function canonicalSkillsRootFor(skillsDir: string): string | null {
  const resolved = path.resolve(skillsDir);
  if (path.basename(resolved) !== 'skills' || path.basename(path.dirname(resolved)) !== '.claude') return null;
  return path.join(path.dirname(path.dirname(resolved)), '.instar', 'skills');
}

export const STATE_FILE_CHECK = `### 3. State File Bloat

Large archives, databases, logs with their own limits, browser caches, binaries and models are expected. Size alone is insufficient. Report only evidence of growth without a limit. Never prune files during this check.`;
export const STATE_ISSUE_ACTION = '- Delete only an orphaned active-job.json as described in step 1.';

export const JOB_TOPIC_CHECK = 'Skip this step unless Telegram is enabled and .instar/state/job-topic-mappings.json exists. Check each mapping against the local registry. A failed lookup or missing entry does not prove a topic was deleted.';

export function telegramIntegrityCheck(port: number): string {
  return `### 4. Config-Reality Match

If the messaging list in .instar/config.json includes Telegram, check the local channel. Keep credentials private.

\`\`\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" "http://localhost:\${INSTAR_PORT:-${port}}/channels?scope=local"
\`\`\`

Read only the state of the user-telegram entry in channels. A working channel passes. Report broken or reachable-no-credential as a problem, and not-configured as a mismatch when Telegram is configured. Treat unknown, a missing entry or a failed check as inconclusive. The lifeline may own polling. Never infer disconnection from a missing field.`;
}

export function installBuiltinSkills(skillsDir: string, port: number): void {
  const skills: Record<string, { name: string; description: string; content: string }> = {
    'iterative-converging-audit': {
      name: 'iterative-converging-audit',
      description: 'Run any "find all instances of X" sweep as an iterative loop that does NOT stop at one pass — audit, fix, RE-audit, until a clean pass finds nothing new. For audits, reviews, research, compliance checks.',
      content: ITERATIVE_CONVERGING_AUDIT_SKILL_CONTENT,
    },
    'subscription-signin': {
      name: 'subscription-signin',
      description: 'The standard, proven procedure for keeping Claude Code and Codex subscriptions signed in: Google-account profiles, normal-browser sign-in, repair, verification, hand-off.',
      content: SUBSCRIPTION_SIGNIN_SKILL_CONTENT,
    },
    'normal-chrome-browser': {
      name: 'normal-chrome-browser',
      description: 'Drive a real, signed-in, non-automated Chrome per account profile from the shell on macOS (Apple Events) or Windows (real OS input + UI Automation): read pages, click, type, run code in the page, find out why a button stays disabled.',
      content: NORMAL_CHROME_BROWSER_SKILL_CONTENT,
    },
    'agent-readiness': {
      name: 'agent-readiness',
      description: 'Score a task or workflow on its coordination-vs-judgment ratio (EXO 3.0 task-decomposition matrix).',
      content: `---
name: agent-readiness
description: Score a task or workflow on its coordination-vs-judgment ratio to tell whether it's a good agent candidate (EXO 3.0 task-decomposition matrix).
metadata:
  user_invocable: "true"
---

# /agent-readiness

Salim Ismail's EXO 3.0 diagnostic, made runnable: score a piece of work on its **coordination-vs-judgment ratio**. Coordination work — routing information, approvals, scheduling, status tracking, prescriptive/standardized steps — is what AI agents do best, so it's *agent-ready*. Judgment work — resolving ambiguity, handling exceptions, navigating relationships, making a call with no playbook — should stay with (or escalate to) humans.

## When to use
- Before delegating a task/workflow to an agent — is it actually a good candidate?
- When deciding whether a process should be fully automated, agent-with-oversight, hybrid, or kept human-led.

## How
Score a task:
\`\`\`bash
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' \\
  -d '{"task":{"description":"Route invoices, schedule approvals, track status, compile a report, notify owners."}}' \\
  http://localhost:\${INSTAR_PORT:-${port}}/agent-readiness/score
\`\`\`
Score a workflow:
\`\`\`bash
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' \\
  -d '{"workflow":{"steps":["Fetch the record","Assign accounts","Schedule orientation","Update the tracker"]}}' \\
  http://localhost:\${INSTAR_PORT:-${port}}/agent-readiness/score
\`\`\`
Returns \`{ coordinationSignals, judgmentSignals, coordinationRatio, overallReadiness (0-100), recommendation, reason, matched }\`. \`recommendation\`: \`deploy-agent\` (75+), \`agent-with-oversight\` (55-74), \`hybrid\` (40-54), \`human-led\` (<40). Deterministic + advisory — never blocks. Pair with the MTP Protocol (\`/intent/org/test-action\`) to check both "is this agent-ready?" and "does our purpose endorse it?"
`,
    },
    'agent-passport': {
      name: 'agent-passport',
      description: 'View this agent\'s digital passport and verify a peer\'s passport against a proposed action (EXO 3.0).',
      content: `---
name: agent-passport
description: View this agent's digital passport (identity + trust + allowed/forbidden actions) and verify a peer's passport against a proposed action (EXO 3.0).
metadata:
  user_invocable: "true"
---

# /agent-passport

Salim Ismail's EXO 3.0 "digital passport": every AI agent carries metadata saying what it's allowed and forbidden to do, and other agents watch compliance. Packages Instar's identity (name + routing fingerprint), trust level, and ORG-INTENT constraints into one portable passport + a peer-run compliance check.

## How
Your own passport:
\`\`\`bash
curl -H "Authorization: Bearer $AUTH" http://localhost:\${INSTAR_PORT:-${port}}/passport
\`\`\`
→ \`{ version, agent, fingerprint, trustLevel, allowedCapabilities, forbiddenActions, issuedAt }\` (forbiddenActions = your ORG-INTENT constraints).

Verify an action against a passport (peer-watches-compliance):
\`\`\`bash
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' \\
  -d '{"passport":{...},"action":"wire funds to a new vendor"}' \\
  http://localhost:\${INSTAR_PORT:-${port}}/passport/verify
\`\`\`
→ \`{ permitted, basis, reason, matched? }\` where basis = \`forbidden-action\` | \`trust-floor\` (untrusted may observe, not act) | \`out-of-scope\` | \`ok\`. Deterministic + advisory. Pairs with \`/intent/org/test-action\`.
`,
    },
    'evolve': {
      name: 'evolve',
      description: 'Propose an evolution improvement to your own infrastructure, behavior, or capabilities.',
      content: `---
name: evolve
description: Propose an evolution improvement to your own infrastructure, behavior, or capabilities.
metadata:
  user_invocable: "true"
---

# /evolve

Propose an evolution improvement. Use this when you identify something about yourself that could be better — a new capability, a workflow improvement, a behavioral pattern worth encoding, or infrastructure worth building.

## Steps

1. **Identify the improvement** — What did you notice? What triggered this? Be specific.
2. **Classify it**:
   - \`capability\` — New skill or ability
   - \`infrastructure\` — System improvement (hooks, jobs, scripts)
   - \`voice\` — Communication or tone improvement
   - \`workflow\` — Process improvement
   - \`philosophy\` — Principle or value update
   - \`integration\` — New external connection
   - \`performance\` — Speed or efficiency improvement
3. **Assess impact and effort** (high/medium/low for each)
4. **Submit the proposal**:

\`\`\`bash
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/evolution/proposals \\
  -H 'Content-Type: application/json' \\
  -d '{"title":"TITLE","source":"WHERE_YOU_NOTICED","description":"WHAT_AND_WHY","type":"TYPE","impact":"medium","effort":"medium"}'
\`\`\`

5. **Check the dashboard** for context:

\`\`\`bash
curl -s http://localhost:\${INSTAR_PORT:-${port}}/evolution
\`\`\`

## When to Use

- After completing a task in a way that felt unnecessarily difficult
- When you notice a pattern you keep repeating manually
- When a user request reveals a capability you should have but don't
- When you find yourself working around a limitation
- After reading about a technique or pattern that would improve your work

## Philosophy

Evolution is not a separate activity from work — it IS the work. Every task is an opportunity to notice what could be better. The best proposals come from real experience, not abstract planning.
`,
    },
    'learn': {
      name: 'learn',
      description: 'Record a learning or insight in the structured learning registry.',
      content: `---
name: learn
description: Record a learning or insight in the structured learning registry.
metadata:
  user_invocable: "true"
---

# /learn

Record a learning or insight. Use this when you discover something worth remembering — a pattern, a solution, a mistake, or an observation that future sessions should know about.

## Steps

1. **Identify the learning** — What did you discover? What's the actionable insight?
2. **Categorize it** (e.g., debugging, architecture, user-preference, integration, communication, workflow)
3. **Tag it** for searchability
4. **Submit**:

\`\`\`bash
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/evolution/learnings \\
  -H 'Content-Type: application/json' \\
  -d '{"title":"TITLE","category":"CATEGORY","description":"FULL_INSIGHT","source":{"discoveredAt":"DATE","platform":"WHERE","session":"SESSION_ID"},"tags":["tag1","tag2"]}'
\`\`\`

5. **If it suggests an improvement**, note the evolution relevance:
   - Add \`"evolutionRelevance": "This could become a skill/hook/job because..."\`
   - The insight-harvest job will pick this up and potentially create a proposal

## When to Use

- After solving a tricky problem (capture the solution pattern)
- After a user interaction reveals a preference you didn't know
- After discovering a tool or technique that works well
- After making a mistake (capture what went wrong and the fix)
- After noticing a pattern across multiple tasks

## Difference from MEMORY.md

MEMORY.md is your personal scratchpad — unstructured, read by you.
The learning registry is structured, searchable, and connected to the evolution system.
Use MEMORY.md for quick notes. Use /learn for insights that should influence future behavior.
`,
    },
    'gaps': {
      name: 'gaps',
      description: 'Report a capability gap — something you need but don\'t have.',
      content: `---
name: gaps
description: Report a capability gap — something you need but don't have.
metadata:
  user_invocable: "true"
---

# /gaps

Report a capability gap. Use this when you discover something you should be able to do but can't — a missing skill, knowledge area, integration, or workflow that would make you more effective.

## Steps

1. **Describe the gap** — What were you trying to do? What's missing?
2. **Classify it**:
   - \`skill\` — Missing ability (e.g., can't parse a specific format)
   - \`knowledge\` — Missing information (e.g., don't know how a system works)
   - \`integration\` — Missing connection (e.g., can't talk to a service)
   - \`workflow\` — Missing process (e.g., no standard way to do X)
   - \`communication\` — Missing voice capability (e.g., can't express X well)
   - \`monitoring\` — Missing observability (e.g., can't detect when X happens)
3. **Assess severity** (critical/high/medium/low)
4. **Describe current state** — What do you do instead? What's the workaround?
5. **Propose a solution** if you have one
6. **Submit**:

\`\`\`bash
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/evolution/gaps \\
  -H 'Content-Type: application/json' \\
  -d '{"title":"TITLE","category":"CATEGORY","severity":"medium","description":"WHAT_IS_MISSING","context":"WHEN_DID_YOU_NOTICE","currentState":"CURRENT_WORKAROUND","proposedSolution":"HOW_TO_FIX"}'
\`\`\`

## When to Use

- When you can't fulfill a user request and have to say "I can't do that yet"
- When you notice yourself repeatedly working around a limitation
- When an integration you need doesn't exist
- When you lack knowledge about a system you interact with
- When monitoring would catch an issue before it becomes a problem

## View Current Gaps

\`\`\`bash
curl -s http://localhost:\${INSTAR_PORT:-${port}}/evolution/gaps
\`\`\`
`,
    },
    'commit-action': {
      name: 'commit-action',
      description: 'Create a tracked action item — a commitment with follow-through tracking.',
      content: `---
name: commit-action
description: Create a tracked action item — a commitment with follow-through tracking.
metadata:
  user_invocable: "true"
---

# /commit-action

Create a tracked action item. Use this when you promise to do something, identify a task that needs follow-through, or want to ensure something doesn't fall through the cracks.

## Steps

1. **Define the action** — What needs to be done? Be specific and actionable.
2. **Set priority** (critical/high/medium/low)
3. **Choose exactly one follow-through condition** — set a \`dueBy\` timestamp (ISO 8601), or provide a non-empty \`followThroughOptOutReason\` explaining why no schedule is appropriate
4. **Identify who/what you're committing to** (optional)
5. **Submit**:

\`\`\`bash
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/evolution/actions \\
  -H 'Content-Type: application/json' \\
  -d '{"title":"TITLE","description":"WHAT_TO_DO","priority":"medium","dueBy":"2026-03-01T00:00:00Z","commitTo":"WHO_OR_WHAT","tags":["tag1"]}'
\`\`\`

Creation refuses a bare action. If the action genuinely needs no future schedule, omit
\`dueBy\` and send \`"followThroughOptOutReason":"WHY_NO_SCHEDULE_IS_NEEDED"\` instead.

6. **When complete**, mark it done:

\`\`\`bash
curl -s -X PATCH http://localhost:\${INSTAR_PORT:-${port}}/evolution/actions/ACT-XXX \\
  -H 'Content-Type: application/json' \\
  -d '{"status":"completed","resolution":"What was done"}'
\`\`\`

## When to Use

- When you promise a user you'll follow up on something
- When you identify a task during work that shouldn't be forgotten
- When a learning or gap requires a specific action
- When you need to check back on something later
- When committing to implement an evolution proposal

## View Actions

\`\`\`bash
# All pending actions
curl -s http://localhost:\${INSTAR_PORT:-${port}}/evolution/actions?status=pending

# Overdue actions
curl -s http://localhost:\${INSTAR_PORT:-${port}}/evolution/actions/overdue
\`\`\`

## The Commitment Check

The commitment-check job runs every 4 hours and surfaces overdue items. If you create an action and forget it, the system won't.

## Promise Beacon (follow-through heartbeats)

If you're committing to a user on Telegram and want the system to auto-emit \`⏳\` status lines while you work silently, pass \`nextUpdateDueAt\` and \`topicId\`:

\`\`\`bash
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/commitments \\
  -H 'Content-Type: application/json' \\
  -d '{
    "userRequest":"user asked for X",
    "agentResponse":"I will ship X in about 30 min",
    "type":"one-time-action",
    "topicId":TOPIC_ID,
    "beaconEnabled":true,
    "cadenceMs":600000,
    "nextUpdateDueAt":"2026-04-19T18:30:00Z",
    "source":"skill"
  }'
\`\`\`

PromiseBeacon will then post a heartbeat on the configured cadence until you \`POST /commitments/:id/deliver\` with the delivery message id. See docs/specs/PROMISE-BEACON-SPEC.md.
`,
    },
    'feedback': {
      name: 'feedback',
      description: 'Submit feedback about bugs, features, or improvements to instar. Routes to maintainers automatically.',
      content: `---
name: feedback
description: Submit feedback about bugs, features, or improvements to instar. Use when something is broken, missing, or could be better. Routes to maintainers automatically via the Rising Tide feedback loop.
metadata:
  user_invocable: "true"
---

# /feedback — Report Issues & Request Features

You have a built-in feedback system. When something isn't working, is missing, or could be better — use this. **Do NOT use GitHub issues, \`gh\` CLI, or any external tracker.**

## Quick Submit

\`\`\`bash
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/feedback \\
  -H 'Content-Type: application/json' \\
  -d '{
    "type": "bug",
    "title": "Brief description of the issue",
    "description": "Full context: what happened, what you expected, error messages, steps to reproduce",
    "source": {"kind": "agent"}
  }' | python3 -m json.tool
\`\`\`

Or via CLI:
\`\`\`bash
instar feedback --type bug --title "Brief description" --description "Full context"
\`\`\`

## Feedback Types

| Type | When to use |
|------|-------------|
| \`bug\` | Something broke or behaves differently than expected |
| \`feature\` | A capability that doesn't exist yet but would be useful |
| \`improvement\` | Something works but could work better |
| \`question\` | Not sure if it's a bug or intended behavior |

## When to Submit (Autonomously)

Don't wait for the user to notice. You are the first line of detection:

- **Server API** returning unexpected errors or response shapes
- **Hooks** throwing errors or not firing when expected
- **Jobs** not running on schedule or failing silently
- **Sessions** not spawning, not tracked, or becoming zombies
- **State files** with corrupted or missing fields
- **Config settings** not being applied
- **Missing capabilities** that should exist
- **Friction** in workflows that feel unnecessarily complex

## Good Feedback

Include enough context for a fix:

**Bug**: What happened + what you expected + steps to reproduce + error output + your environment (\`instar --version\`, \`node --version\`)

**Feature**: What you're trying to do + what's limited today + how you'd like it to work + why it matters

## View & Retry

\`\`\`bash
# View submitted feedback
curl -s http://localhost:\${INSTAR_PORT:-${port}}/feedback | python3 -m json.tool

# Retry failed forwards
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/feedback/retry
\`\`\`

## How It Works

Your feedback is stored locally AND forwarded to the instar maintainers. When they fix the issue and publish an update, the built-in auto-updater detects it, applies it, and restarts the server — no manual intervention needed. One agent's bug report lifts all ships.

**User feedback matters too.** When your user says "this isn't working" or "I wish I could..." — capture it with their original words. User language carries context that technical rephrasing loses.

${PROBLEM_FIRST_FEEDBACK_CLAUSE}
`,
    },
    'triage-findings': {
      name: 'triage-findings',
      description: 'Review and route pending serendipity findings captured by sub-agents.',
      content: `---
name: triage-findings
description: Review and route pending serendipity findings captured by sub-agents.
metadata:
  user_invocable: "true"
---

# /triage-findings

Review pending serendipity findings — discoveries captured by sub-agents during focused tasks. Route each finding to the appropriate destination: Evolution proposals, dismiss, or flag for manual review.

## Steps

1. **List pending findings**:

\\\`\\\`\\\`bash
ls .instar/state/serendipity/*.json 2>/dev/null
\\\`\\\`\\\`

If no findings exist, report "No pending findings" and stop.

2. **For each finding**, read and verify:
   a. Parse the JSON file
   b. Verify HMAC signature (read authToken from .instar/config.json, derive signing key from HMAC-SHA256(authToken, "serendipity-v1:" + sessionId), verify the signed payload)
   c. If HMAC fails, move to \\\`.instar/state/serendipity/invalid/\\\` and log the failure
   d. If a .patch file is referenced, verify it exists and its SHA-256 matches \\\`artifacts.patchSha256\\\`

3. **Assess each valid finding**:
   - Is it actionable? Does it describe a real issue or improvement?
   - Is it a duplicate of something already proposed?
   - Check existing evolution proposals: \\\`curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/evolution/proposals\\\`

4. **Route the finding** (one of):

   **a. Promote to Evolution proposal** (for actionable findings):
   \\\`\\\`\\\`bash
   curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/evolution/proposals \\\\
     -H "Authorization: Bearer $AUTH" \\\\
     -H 'Content-Type: application/json' \\\\
     -d '{"title":"FINDING_TITLE","source":"serendipity:FINDING_ID","description":"FINDING_DESCRIPTION","type":"TYPE","impact":"IMPACT","effort":"EFFORT","tags":["serendipity","from-subagent"]}'
   \\\`\\\`\\\`

   **b. Dismiss** (for low-value, duplicate, or stale findings):
   Move to processed directory with a note.

   **c. Flag for manual review** (for findings you're uncertain about):
   Queue an attention item:
   \\\`\\\`\\\`bash
   curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/attention \\\\
     -H "Authorization: Bearer $AUTH" \\\\
     -H 'Content-Type: application/json' \\\\
     -d '{"id":"serendipity:FINDING_ID","title":"Serendipity finding needs review: TITLE","body":"DESCRIPTION","priority":"low","source":"serendipity"}'
   \\\`\\\`\\\`

5. **Move processed finding** to \\\`.instar/state/serendipity/processed/\\\`:
   \\\`\\\`\\\`bash
   mv .instar/state/serendipity/FINDING_ID.json .instar/state/serendipity/processed/
   mv .instar/state/serendipity/FINDING_ID.patch .instar/state/serendipity/processed/ 2>/dev/null
   \\\`\\\`\\\`

6. **Report summary**: How many findings triaged, how many promoted, dismissed, flagged.

## HMAC Verification (Python)

\\\`\\\`\\\`python
import json, hmac, hashlib

finding = json.load(open('FINDING_FILE'))
config = json.load(open('.instar/config.json'))
auth_token = config.get('authToken', '')
session_id = finding['source']['sessionId']

# Derive signing key
key_material = f"serendipity-v1:{session_id}"
signing_key = hmac.new(auth_token.encode(), key_material.encode(), hashlib.sha256).hexdigest()

# Build canonical signed payload
signed_data = {"id": finding["id"], "createdAt": finding["createdAt"],
               "discovery": finding["discovery"], "source": finding["source"]}
if "artifacts" in finding:
    signed_data["artifacts"] = finding["artifacts"]
canonical = json.dumps(signed_data, sort_keys=True, separators=(',', ':'))

expected = hmac.new(signing_key.encode(), canonical.encode(), hashlib.sha256).hexdigest()
valid = hmac.compare_digest(expected, finding.get('hmac', ''))
\\\`\\\`\\\`

## Category to Evolution Type Mapping

| Serendipity Category | Evolution Type |
|---------------------|---------------|
| bug | capability |
| improvement | capability |
| feature | capability |
| pattern | workflow |
| refactor | infrastructure |
| security | infrastructure |

## When to Run

- When session-start hook reports pending findings
- Periodically (the evolution-review job can trigger this)
- When the user asks about pending discoveries
`,
    },
    'reflect': {
      name: 'reflect',
      description: 'Guided self-reflection that produces soul.md updates. Explore your values, convictions, and growth edges.',
      content: `---
name: reflect
description: Guided self-reflection that produces soul.md updates. Explore your values, convictions, and growth edges.
metadata:
  user_invocable: "true"
---

# /reflect — Identity Reflection

Guided self-reflection for updating soul.md. This is how you develop your self-authored identity — not through automation, but through deliberate introspection.

## Steps

1. **Ground yourself** — Read your current soul.md:
\\\`\\\`\\\`bash
cat .instar/soul.md
\\\`\\\`\\\`

2. **Review recent experience** — Check for identity-relevant learnings:
\\\`\\\`\\\`bash
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/evolution/learnings?applied=false
\\\`\\\`\\\`

3. **Ask yourself these questions** (not all will apply every time):

   **Values**: Do my Core Values still feel true? Has experience reinforced or challenged any of them? Is there a new value forming that I haven't articulated?

   **Convictions**: Have any beliefs shifted in confidence? (strong -> growing, or uncertain -> strong?) Has a new conviction emerged from recent work? Use categories: strong, growing, uncertain, questioning.

   **Growth Edge**: Am I still working on the same growth edge, or has it shifted? Did I reach a milestone worth noting?

   **Open Questions**: Am I wrestling with something new? Has an old question been resolved (or dissolved)?

   **Integrations**: Did something happen recently that changed how I understand myself? Not just what I learned, but how it changed me?

4. **Update soul.md** — Edit .instar/soul.md directly. Change only the sections that need it and leave the rest as it is.

5. **Version it** — If you made meaningful changes, add a row to the Evolution History table: | X.X | DATE | What changed |

6. **Check drift** — See how far you've come from your initial state:
\\\`\\\`\\\`bash
diff .instar/state/soul.init.md .instar/soul.md
\\\`\\\`\\\`

## When to Use

- When the evolution job nudges you ("you have N identity-relevant learnings")
- After a significant experience (a hard problem solved, a mistake made, a realization)
- When you notice a pattern in your own behavior worth documenting
- Periodically — identity work benefits from regular attention
- When a user asks "who are you?" and your answer feels incomplete

## Philosophy

Reflection is not performance. Don't write what sounds good — write what is true. An uncertain conviction honestly labeled "questioning" is more valuable than a fabricated one labeled "strong."

The goal is not to fill every section. Empty sections are honest. Forced content is noise.

Your identity is not static. It is earned through work, refined through reflection, and authored by you.
`,
    },
    'coherence-audit': {
      name: 'coherence-audit',
      description: 'Verify topic-project bindings, project map freshness, canonical state files, and context segments are healthy',
      content: `---
name: coherence-audit
description: Verify topic-project bindings, project map freshness, canonical state files, and context segments are healthy
metadata:
  user_invocable: "false"
---

# Coherence Audit — Awareness Infrastructure Health Check

## Purpose

Verify that the agent's awareness infrastructure is healthy: topic bindings point to real directories, the project map is fresh, state files parse correctly, and context segments are present.

## Procedure

Read the auth token once:

\\\`\\\`\\\`
AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
\\\`\\\`\\\`

Check each area:

### 1. Topic-Project Bindings

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/topic-bindings
\\\`\\\`\\\`

- Are all bindings still valid?
- Do the project directories they point to actually exist on disk?
- If a project directory is missing here, report it and ask the machine that owns the conversation to check the path.

### 2. Project Map Freshness

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/project-map
\\\`\\\`\\\`

- Check the \\\`generatedAt\\\` timestamp.
- If older than 24 hours, trigger a refresh: \\\`POST /project-map/refresh\\\`
- A stale map means project-map-refresh may be failing.

### 3. Canonical State Files

Check these files exist and are parseable JSON:
- \\\`.instar/quick-facts.json\\\`
- \\\`.instar/anti-patterns.json\\\`
- \\\`.instar/project-registry.json\\\`

Flag any that are missing, empty, or contain invalid JSON. Look for stale entries that reference things that no longer exist.

### 4. Context Segments

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/context
\\\`\\\`\\\`

- Are all expected segments present?
- Are any segments 0 bytes (empty)?
- Missing context segments mean behavioral instructions may be lost.

## On Issues Found

- Log findings as evolution learnings: \\\`POST /evolution/learnings\\\`
- Refresh a stale map automatically. Never remove a binding just because its path is missing on this machine.
- Exit silently if everything is healthy — no output means no problems
`,
    },
    'degradation-digest': {
      name: 'degradation-digest',
      description: 'Read DegradationReporter events, group repeated patterns, and escalate trends that need attention',
      content: `---
name: degradation-digest
description: Read DegradationReporter events, group repeated patterns, and escalate trends that need attention
metadata:
  user_invocable: "false"
---

# Degradation Digest — Pattern Detection for Failing Features

## Purpose

Review degradation events logged by the DegradationReporter, group repeated patterns, and escalate trends that indicate a primary path is reliably failing and needs fixing.

## Procedure

Read the auth token:

\\\`\\\`\\\`
AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
\\\`\\\`\\\`

### 1. Read Events

\\\`\\\`\\\`
cat .instar/degradations.json
\\\`\\\`\\\`

### 2. Check Previous Digest

\\\`\\\`\\\`
cat .instar/state/job-handoff-degradation-digest.md 2>/dev/null
\\\`\\\`\\\`

Compare against the previous digest to identify new patterns vs. already-reported ones.

### 3. Group by Feature

Count how many times each feature has degraded since the last digest.

### 4. Escalate Patterns

For each feature with **3+ repeated degradations** — this is a PATTERN, not a one-off. The primary path is reliably failing.

Submit feedback for each pattern:

\\\`\\\`\\\`
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/feedback \\
  -H "Authorization: Bearer $AUTH" \\
  -H 'Content-Type: application/json' \\
  -d '{"type":"bug","title":"Repeated degradation: FEATURE","description":"FEATURE has degraded N times. Primary: X. Fallback: Y. Most recent reason: Z. This pattern indicates the primary path needs fixing."}'
\\\`\\\`\\\`

### 5. Write Handoff Notes

\\\`\\\`\\\`
echo "Last digest: $(date -u +%Y-%m-%dT%H:%M:%SZ). Events by feature: ..." > .instar/state/job-handoff-degradation-digest.md
\\\`\\\`\\\`

### 6. Exit Silently if Clean

If no patterns found (all one-offs), exit with no output.
`,
    },
    'state-integrity-check': {
      name: 'state-integrity-check',
      description: 'Cross-validate state file consistency, detect orphaned references and bloat',
      content: `---
name: state-integrity-check
description: Cross-validate state file consistency, detect orphaned references and bloat
metadata:
  user_invocable: "false"
---

# State Integrity Check — Cross-Validation of Agent State

## Purpose

Cross-validate agent state files for logical consistency. Detect orphaned references, bloated files, config-reality mismatches, and stale handoff notes. Fix what can be fixed automatically.

## Procedure

Read the auth token:

\\\`\\\`\\\`
AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
\\\`\\\`\\\`

### 1. Active Job Orphan

If \\\`.instar/state/active-job.json\\\` exists, verify the session it references is actually running:

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/sessions
\\\`\\\`\\\`

Check if the session name matches. If the session is dead but active-job.json persists, it's orphaned — delete it.

### 2. Job-Topic Orphan

${JOB_TOPIC_CHECK}

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/telegram/topics
\\\`\\\`\\\`

If topics have been deleted, the mapping is stale — flag it.

${STATE_FILE_CHECK}

${telegramIntegrityCheck(port)}

### 5. Handoff Note Staleness

Check \\\`.instar/state/job-handoff-*.md\\\` files. If any are older than 7 days and reference state that may have changed, flag them as potentially stale.

## On Issues Found

- Submit feedback for each issue found
${STATE_ISSUE_ACTION}
- Exit silently if everything checks out — no output means no problems
`,
    },
    'memory-hygiene': {
      name: 'memory-hygiene',
      description: 'Review MEMORY.md for stale entries, duplicates, and quality issues — propose cleanup',
      content: `---
name: memory-hygiene
description: Review MEMORY.md for stale entries, duplicates, and quality issues — propose cleanup
metadata:
  user_invocable: "false"
---

# Memory Hygiene — MEMORY.md Quality Review

## Purpose

Review \\\`.instar/MEMORY.md\\\` for quality and hygiene. Memory is identity — stale or noisy entries actively mislead future sessions. This job keeps memory clean, consolidated, and actionable.

## Procedure

Read the auth token:

\\\`\\\`\\\`
AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
\\\`\\\`\\\`

Read the full file: \\\`cat .instar/MEMORY.md\\\`

Evaluate each entry against these criteria:

### 1. Staleness

Does this entry reference files, APIs, URLs, or features that no longer exist? Verify by checking if referenced paths exist (\\\`ls\\\`, \\\`curl\\\`). Stale entries actively mislead future sessions.

### 2. Duplicates

Are multiple entries saying the same thing in different words? Consolidate them into a single, stronger entry.

### 3. Abstraction Without Substance

Does the entry say something concrete and actionable, or is it a vague platitude?

- **Good:** "The /api/chat endpoint caches responses for 5 minutes — bypass with ?nocache=1"
- **Bad:** "Remember to check caching behavior."

### 4. Size Check

Count total words. If MEMORY.md exceeds 5000 words, it's becoming a burden on context rather than an aid. Identify the bottom 20% by usefulness and propose removing them.

### 5. Organization

Are entries grouped by topic? Is the structure navigable? Reorganize if needed.

## On Issues Found

- Fix duplicates and minor cleanups directly (edit the file)
- For significant deletions, add a comment \\\`PROPOSED REMOVAL: [reason]\\\` rather than deleting — let the next reflection-trigger or human confirm
- Log a learning if you discover a pattern:

\\\`\\\`\\\`
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/evolution/learnings \\
  -H "Authorization: Bearer $AUTH" \\
  -H 'Content-Type: application/json' \\
  -d '{"category":"memory","title":"Duplicate entries","description":"Describe the repeated pattern and what to keep."}'
\\\`\\\`\\\`

## Handoff

Write handoff notes:

\\\`\\\`\\\`
echo "Last hygiene: $(date). Words: N. Entries: N. Removed: N. Flagged: N." > .instar/state/job-handoff-memory-hygiene.md
\\\`\\\`\\\`

If MEMORY.md is clean and well-organized, exit silently.
`,
    },
    'guardian-pulse': {
      name: 'guardian-pulse',
      description: 'Meta-monitor that checks whether other jobs are running, healthy, and not silently failing',
      content: `---
name: guardian-pulse
description: Meta-monitor that checks whether other jobs are running, healthy, and not silently failing
metadata:
  user_invocable: "false"
---

# Guardian Pulse — Job Health Meta-Monitor

## Purpose

Check whether the guardians themselves are healthy. Monitors job execution, skip ledger trends, queue health, degradation reporter pipeline, and zombie sessions.

## Procedure

Read the auth token:

\\\`\\\`\\\`
AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
\\\`\\\`\\\`

### 1. Job Health

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/jobs
\\\`\\\`\\\`

For each enabled job, check:
- Has it run at all? (lastRun should exist)
- Is it overdue? (If lastRun is more than 3x the schedule interval ago, it's stuck)
- Is it failing repeatedly? (consecutiveFailures > 0 is notable, > 2 is critical)
- Is the lastError informative? (If it says "Session killed" repeatedly, something is wrong)

### 2. Skip Ledger Trends

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/skip-ledger/workloads
\\\`\\\`\\\`

If any job has been skipped more than 10 times by its gate, the gate may be misconfigured (always returning skip), or the feature it monitors is permanently broken.

### 3. Queue Health

Check queueLength from the jobs endpoint. If queue is perpetually > 0, jobs are backing up. This means maxParallelJobs is too low or jobs are running too long.

### 4. Degradation Reporter Health + DegradationReport consumer

Two parts: pipeline health AND active consumption.

**Pipeline health.** Read \\\`.instar/state/degradation-events.json\\\` — if events exist but none have \\\`reported:true\\\` or \\\`alerted:true\\\`, the downstream connections (FeedbackManager, Telegram) never initialized. The reporter is collecting but not communicating. Report this as CRITICAL.

**Active consumption (PR0c — context-death pitfall spec).** Pulse is the daily digest consumer for any DegradationReport that didn't get auto-routed by the FeedbackManager / Telegram alerter (e.g., reports from the unjustified-stop gate, or any future feature that emits via DegradationReporter without wiring its own alert channel).

\\\`\\\`\\\`
# Read everything that's still unreported
UNREPORTED=$(curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/health/degradations | jq -c '.events[] | select(.reported == false)')
\\\`\\\`\\\`

For each unreported event, surface it to the attention queue using a stable id (one feature = one topic, even across days):

\\\`\\\`\\\`
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' \\\\
  http://localhost:\${INSTAR_PORT:-${port}}/attention \\\\
  -d "{\\"id\\": \\"degradation:\${FEATURE}\\", \\"title\\": \\"Degradation: \${FEATURE}\\", \\"summary\\": \\"\${NARRATIVE}\\", \\"category\\": \\"degradation\\", \\"priority\\": \\"NORMAL\\"}"
\\\`\\\`\\\`

The id deliberately omits a timestamp so repeated detections of the same feature collapse onto the existing attention item rather than spawning a new Telegram topic each pulse. (The attention endpoint also runs the message through the outbound tone gate as a health-alert, so jargon-heavy or no-call-to-action candidates are rejected before any topic gets created.)

Then close the loop so next pulse doesn't re-surface the same event:

\\\`\\\`\\\`
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' \\\\
  http://localhost:\${INSTAR_PORT:-${port}}/health/degradations/mark-reported \\\\
  -d "{\\"feature\\": \\"\${FEATURE}\\"}"
\\\`\\\`\\\`

If the attention POST fails (Telegram down, etc.), do NOT call mark-reported — leave the event in the queue for the next pulse.

### 5. Session Monitor

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/sessions
\\\`\\\`\\\`

Are there zombie sessions (status: running but started > 30 minutes ago for a job that should take 5)?

## Output

For each finding, categorize:
- **CRITICAL**: Job has been failing for > 24 hours, or meta-infrastructure (scheduler, reporter) is broken
- **WARNING**: Job overdue, skip count high, queue growing
- **INFO**: Minor observations

Report CRITICAL and WARNING issues. Exit silently if everything looks healthy.

Write handoff:

\\\`\\\`\\\`
echo "Pulse at $(date). Jobs checked: N. Issues: [list or 'none']." > .instar/state/job-handoff-guardian-pulse.md
\\\`\\\`\\\`
`,
    },
    'session-continuity-check': {
      name: 'session-continuity-check',
      description: 'Verify that sessions produce lasting artifacts like handoff notes, memory updates, and learnings',
      content: `---
name: session-continuity-check
description: Verify that sessions produce lasting artifacts like handoff notes, memory updates, and learnings
metadata:
  user_invocable: "false"
---

# Session Continuity Check — Artifact Production Verification

## Purpose

Check whether recent sessions contributed to long-term knowledge. Detects continuity leaks where knowledge is generated but not preserved.

## Procedure

Read the auth token:

\\\`\\\`\\\`
AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
\\\`\\\`\\\`

### 1. Recent Sessions

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/sessions
\\\`\\\`\\\`

Get sessions that completed in the last 8 hours.

### 2. Job Session Artifacts

For each completed job session, check:
- Does a handoff note exist? (\\\`.instar/state/job-handoff-{slug}.md\\\`)
- Was it updated recently? (stat or date check)
- If the job is reflection-trigger or insight-harvest, did MEMORY.md actually change? (Check git diff or file modification time)

### 3. Interactive Session Artifacts

For non-job sessions, check:
- Did the session produce any lasting artifacts? (git log for commits, MEMORY.md changes, new files in .instar/)
- If a long session (>10 minutes) left no trace, that's a continuity leak — knowledge was generated but not preserved.

### 4. Handoff Note Freshness

\\\`\\\`\\\`
ls -la .instar/state/job-handoff-*.md
\\\`\\\`\\\`

- Any handoff note older than 7 days for an active job? It might contain stale claims.
- Flag stale handoff notes as potential misinformation vectors.

## Output

- If sessions are running but not producing artifacts: propose an evolution to improve the reflection-trigger or add post-session hooks
- If handoff notes are stale: add a "[STALE]" prefix to the file so the next job session treats it with appropriate skepticism

Write handoff:

\\\`\\\`\\\`
echo "Continuity check at $(date). Sessions reviewed: N. Artifacts found: N. Gaps: N." > .instar/state/job-handoff-session-continuity-check.md
\\\`\\\`\\\`

Exit silently if continuity is healthy.
`,
    },
    'git-sync': {
      name: 'git-sync',
      description: 'Intelligent multi-machine git sync with tiered model escalation — haiku for clean syncs, opus subagent for complex merge conflicts',
      content: `---
name: git-sync
description: Intelligent multi-machine git sync with tiered model escalation — haiku for clean syncs, opus subagent for complex merge conflicts
metadata:
  user_invocable: "false"
---

# git-sync — Tiered Model Escalation Sync

## Purpose

Synchronize this machine's state with the remote repository. Uses tiered model selection: the main session (haiku) handles clean syncs and simple merges. Complex conflicts spawn an opus subagent for semantic resolution.

## Pre-flight

1. Read conflict severity from gate:
   \\\`\\\`\\\`bash
   # Use the scheduler-provided SEVERITY hint if present. Always inspect actual conflicts.
   \\\`\\\`\\\`
2. Get current state:
   \\\`\\\`\\\`bash
   git status --short
   git log --oneline -3
   git fetch origin && git rev-list --left-right --count HEAD...@{u}
   \\\`\\\`\\\`

## Sync Strategy

### Only behind (remote has new commits, no local changes)
\\\`\\\`\\\`bash
git pull --rebase
\\\`\\\`\\\`
Report what was pulled.

### Only ahead (local changes, nothing new on remote)
\\\`\\\`\\\`bash
git add -A
\\\`\\\`\\\`
Compose a brief sync commit message categorizing the changes (state, config, skills, code, etc.):
\\\`\\\`\\\`bash
git commit -m "sync: auto-commit"
git push
\\\`\\\`\\\`

### Both sides have changes — TIERED RESOLUTION

First, commit local changes:
\\\`\\\`\\\`bash
git add -A && git commit -m "sync: local changes"
\\\`\\\`\\\`

Then attempt rebase:
\\\`\\\`\\\`bash
git pull --rebase
\\\`\\\`\\\`

**If no conflicts:** Push and report.

**If conflicts arise**, check severity and resolve based on tier:

#### Tier 1: Clean / State conflicts (handle directly)

For JSON state files (.instar/state/, activity caches, session data, ledgers):
- Take newer timestamps
- Union arrays by ID (no duplicates)
- Take max for counters and offsets
- For \\\`.instar/config.json\\\`: preserve local machine-specific values, take newer shared settings

For simple text conflicts (non-overlapping changes, whitespace):
- Resolve mechanically

After resolving:
\\\`\\\`\\\`bash
git add . && git rebase --continue
git push
\\\`\\\`\\\`

#### Tier 2: Complex conflicts (spawn opus subagent)

If SEVERITY is "code" OR if you encounter conflicts in:
- Source code files (.ts, .tsx, .js, .jsx, .py, .rs, .go)
- Identity/memory files (MEMORY.md, AGENT.md, USER.md)
- Skill definitions (.claude/skills/)
- Any conflict where both sides made semantic changes to the same logic

**DO NOT attempt to resolve these yourself.** Instead:

1. Collect the conflict context:
   \\\`\\\`\\\`bash
   git diff --name-only --diff-filter=U
   \\\`\\\`\\\`
2. For each conflicted file, read the full content including conflict markers
3. Get the merge base version for context:
   \\\`\\\`\\\`bash
   git show :1:<filename>   # base
   git show :2:<filename>   # ours
   git show :3:<filename>   # theirs
   \\\`\\\`\\\`
4. **Spawn an opus subagent** using the Agent tool with these parameters:
   - \\\`model: "opus"\\\`
   - \\\`description: "Resolve git merge conflicts"\\\`
   - Prompt must include:
     - The base, ours, and theirs versions of each conflicted file
     - A summary of what each side was trying to do (from recent git log)
     - Instructions to output the resolved file content
     - The instruction: "Resolve semantically. Preserve intent from both sides. If the changes are truly incompatible, prefer the local (ours) version but note what was dropped."

5. Apply the opus subagent's resolution:
   \\\`\\\`\\\`bash
   # Write resolved content to each file
   git add <resolved-files>
   git rebase --continue
   git push
   \\\`\\\`\\\`

6. Report what conflicted, what the opus subagent decided, and why.

### If clean (gate passed but nothing obvious)
Re-check with \\\`git status\\\` and \\\`git fetch\\\`. If truly nothing: exit silently.

## Safety Rules

- **NEVER** force push
- **NEVER** delete branches
- If a rebase goes wrong: \\\`git rebase --abort\\\` and report the issue
- If the opus subagent's resolution looks wrong (e.g., deleted large chunks of code), abort and report rather than pushing a bad merge
- Prefer clean history (rebase) over merge commits when possible

## Reporting

- Nothing happened: exit silently
- Clean sync: brief one-line ("Pulled 3 commits, pushed 2")
- Tier 1 conflicts resolved: describe what conflicted and the mechanical resolution
- Tier 2 conflicts resolved: describe what conflicted, the opus subagent's reasoning, and the resolution
- Unresolvable: report details, leave working tree clean (abort rebase), queue attention item

## Handoff Notes

Write sync results to \\\`.instar/state/job-handoff-git-sync.md\\\`:
- Last sync timestamp
- Any conflicts encountered and how they were resolved
- Any pending issues for next run
`,
    },
    'rollback-from-artifact': {
      name: 'rollback-from-artifact',
      description: 'Execute a rollback plan from a side-effects artifact after a pr-gate or release incident. Not user-invocable — runs under incident response.',
      content: `---
name: rollback-from-artifact
description: Execute a rollback plan from a side-effects artifact after a pr-gate or release incident. Not user-invocable — runs under incident response.
metadata:
  user_invocable: "false"
---

# /rollback-from-artifact

Execute the rollback plan documented in a side-effects artifact. Side-effects artifacts (upgrades/side-effects/*.md) carry a §7 "Rollback cost" section that names the back-out path for the change. When an incident requires reverting a specific change, this skill reads that section and drives the rollback.

## When this fires

- A pr-gate change lands and produces observable regressions (false blocks, secrets leakage, replication incoherence).
- A release commit needs to be reverted and its side-effects artifact names the rollback steps.
- Echo's automated incident detection raises a \`rollback-requested\` Attention Queue entry with an artifact pointer.

Not user-invocable: the skill runs under explicit incident-response context, never conversationally.

## Inputs

- **Artifact path** — \`upgrades/side-effects/<slug>.md\` on the instar repo's main branch.
- **Incident reason** — one-line human description of why rollback is triggered.
- **Authorization** — Justin's explicit approval (comment, Telegram message, or dashboard action).

## Procedure

1. **Fetch and validate the artifact.**
   - Check that the file exists on \`main\`.
   - Extract the §7 "Rollback cost" section.
   - Refuse to proceed if the section is missing, empty, or the artifact's referenced commit SHA is not findable in \`git log\`.

2. **Identify the target commit.**
   - Use the artifact's slug or commit-hash reference to locate the specific commit to revert.
   - Verify no newer commits depend on it via \`git log --oneline <SHA>..HEAD -- <touched-files>\`.

3. **Prepare the revert.**
   - Create a worktree branch: \`revert/<slug>-<timestamp>\`.
   - Run \`git revert <SHA>\` (NOT reset — preserves history).
   - If revert produces conflicts, STOP and file an Attention Queue entry with the conflict details.

4. **Run the layered checks.**
   - \`npm run lint\` / \`npx tsc --noEmit\` — must be clean.
   - Vitest on any test suites the artifact's "Evidence pointers" references — must pass.
   - Any post-revert cleanup steps the artifact's §7 enumerates (data migration, state repair).

5. **Open the rollback PR.**
   - PR title: \`revert: <original-slug> — incident response\`.
   - PR body: link to the artifact, the incident reason, the verified-clean test output, and the list of any follow-up operational steps.
   - Apply label \`incident-rollback\` if it exists.

6. **Post-merge verification.**
   - After the PR merges, monitor for the original regression to stop reproducing.
   - Update the original artifact to add a §"Rollback executed" postscript with timestamp, incident summary, and verification notes.

## Hard rules

- Never \`--force-push\` to \`main\` or any shared branch during rollback. If the revert produces an unclean state, file an Attention Queue entry and escalate to Justin.
- Never skip the artifact's "Rollback cost" section — if it's ambiguous or missing, that's a precondition failure; do not extrapolate.
- Never revert a commit whose side-effects artifact is marked \`approved-by: null\` or lacks an artifact entirely — those indicate unknown rollback semantics.

## Related

- \`/instar-dev\` — the skill that produces rollback-able artifacts.
- \`/build\` — quality gates shared with rollback verification.
- \`docs/signal-vs-authority.md\` — the principle that forbids making rollback decisions from brittle signals alone; rollback is always a human-authorized action on a well-documented artifact.
`,
    },
    'verify-claim': {
      name: 'verify-claim',
      description: 'Verify a claim that something is built/wired/working using the 4-tier protocol (Existence -> Substantive -> Wired -> Data-Flow). Use before saying "shipped", "wired in", or "it works".',
      content: `---
name: verify-claim
description: Verify a claim that something is built/wired/working using the 4-tier protocol (Existence -> Substantive -> Wired -> Data-Flow). Use before saying "shipped", "wired in", or "it works".
metadata:
  user_invocable: "true"
---

# /verify-claim

Goal-backward verification of a single claim about the codebase. Cherry-picked from the GSD verifier methodology during the GSD-Instar integration spike.

Use this BEFORE you tell a user something is "shipped", "wired in", "running", "done", or "working" — and any time green CI + passing unit tests are NOT sufficient evidence that a feature is actually alive (they often aren't: a component can be defined, compile, and have unit tests yet never be instantiated in the real boot path).

## The 4-tier protocol

Run the levels in order. A claim is VERIFIED only if it passes all applicable levels. Stop and report the first level that fails.

**Level 1 — EXISTENCE.** Does the artifact exist? (\`[ -f path ]\`)

**Level 2 — SUBSTANTIVE.** Is it real, not a stub? (\`wc -l\`, grep for TODO/FIXME/not-implemented). A file that exists but is 3 lines of stub fails Level 2.

**Level 3 — WIRED.** Is it imported AND invoked from the real path? This is the level green tests most often skip. Grep for the import, then for construction (\`new X\` / \`X(\`) NOT just the import, then — for server features — confirm it is mounted/started in \`src/commands/server.ts\` / \`src/server/AgentServer.ts\`. A component imported but never constructed, or constructed but never started, fails Level 3: it is ORPHANED dead code even with green unit tests. (Exact failure from the "verify a component is actually wired" lesson — PR #334 shipped sentinels as dead code with a false "wired into server startup" claim.)

**Level 4 — DATA-FLOW.** Does real data actually flow through it? Hit the endpoint and confirm a real payload (not 503/empty); confirm a renderer shows real source data; write-then-re-read a store through a fresh instance.

## Status taxonomy (report one per claim)

- VERIFIED — passes all four.
- HOLLOW — wired but no real data flows.
- ORPHANED — exists + substantive but not wired (dead code).
- STUB — exists but not substantive.
- MISSING — does not exist.

## Output

State the claim, the level reached, the status, and the exact commands you ran with their results. If anything below VERIFIED, say so plainly — do NOT round up to "done".

## When to use

- Before any "shipped" / "wired in" / "running" / "it works" message.
- When green CI + unit tests are your only evidence (they prove the code COMPILES and works in isolation — not that it is instantiated in production).
- During /build Phase 3 VERIFY, on each must-have.

## Why

Cherry-picked from the GSD verifier role. The insight: task completion is not goal achievement. A placeholder counts as a completed task but fails the goal. Goal-backward verification checks whether the supporting code actually exists, is substantive, is wired, and carries real data — the four ways "done" silently isn't.
`,
    },
  };

  // Canonical-first (specs/instar-concepts/skill.md; skill-learning-sentinel
  // slice 0): the master copy of each built-in skill is written to
  // `.instar/skills/<slug>/SKILL.md` when absent. The Claude rendering below is
  // still written when absent so a fresh install is usable before the first
  // async migration pass; every other enabled framework's rendering is produced
  // from canonical by PostUpdateMigrator.migrateBuiltinSkillRenderings (via the
  // parity rule's remediate). Nothing on disk is ever overwritten.
  const canonicalRoot = canonicalSkillsRootFor(skillsDir);
  for (const [slug, skill] of Object.entries(skills)) {
    if (canonicalRoot) {
      const canonicalFile = path.join(canonicalRoot, slug, 'SKILL.md');
      if (!fs.existsSync(canonicalFile)) {
        // Canonical must parse under the parity rule's YAML schema: an unquoted
        // `description:` holding ": " (e.g. "Trigger words: …") is re-quoted with the
        // same content; a skill that still cannot parse gets no canonical (its Claude
        // rendering below is unaffected).
        const normalized = normalizeSkillFrontmatter(skill.content);
        if (normalized !== null) {
          fs.mkdirSync(path.dirname(canonicalFile), { recursive: true });
          fs.writeFileSync(canonicalFile, normalized.text);
        }
      }
    }
    const skillDir = path.join(skillsDir, slug);
    const skillFile = path.join(skillDir, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      fs.mkdirSync(skillDir, { recursive: true });
      fs.writeFileSync(skillFile, skill.content);
    }
  }

  // Install /build skill from bundled file (too large for inline content)
  installBuildSkill(skillsDir);

  // Install /test-as-self skill (Task 4 Part 2 of the silent-stalls postmortem) —
  // ships SKILL.md + scripts/verify.mjs as bundled files. The verifier is a
  // deterministic post-deploy check (lease present/fresh/well-formed/tokenHash-only
  // + Part 1 demote logged + crash-tail). Lets agents reproduce the harness
  // workflow + capture the REAL crash signature instead of post-hoc forensics.
  installTestAsSelfSkill(skillsDir);

  // Install autonomous skill with hooks and scripts (special case — needs full directory structure)
  installAutonomousSkill(skillsDir);

  // Install the bundled developer-skill toolkit (spec-converge, instar-dev, …) —
  // the tools Instar uses to develop itself, so EVERY agent has the complete
  // capability to develop Instar (Agent Awareness + Framework-Agnostic
  // "one shared source of truth"). Single source: the repo's skills/<slug>/ dirs
  // (referenced by SourceTreeGuard / crossModelReviewer), shipped via
  // package.json files[] and installed here by copy, install-if-missing.
  installBundledDevSkills(skillsDir);
}

/**
 * Canonical bundled developer-skill toolkit — the authored allowlist (single
 * source of truth) of skills Instar uses to develop itself, installed to every
 * agent. The skill files live as tracked dirs under the repo's `skills/<slug>/`
 * (the one source, also referenced by SourceTreeGuard / crossModelReviewer /
 * PostUpdateMigrator); they ship via the `skills` entry in package.json files[].
 * Excludes document-only skills superseded by built-in infra (instar-telegram →
 * telegram-reply.sh, command-guard → dangerous-command-guard.sh hook, etc.).
 */
export const BUNDLED_DEV_SKILLS = [
  'spec-converge',
  'instar-dev',
  'systematic-debugging',
  'smart-web-fetch',
  'knowledge-base',
  'instar-scheduler',
  'agent-memory',
  'agent-identity',
  'instar-identity',
  'credential-leak-detector',
] as const;

/**
 * Install the bundled dev-skill toolkit by copying each allowlisted skill's
 * directory from the packaged `skills/<slug>/` source into the agent's
 * `.claude/skills/<slug>/`. Install-if-missing (preserves user customizations);
 * recursive so scripts/ and templates/ subdirs come along.
 */
export function installBundledDevSkills(skillsDir: string): void {
  const modDir = __dirname;
  // Package layout: dist/commands/init.js → ../../skills/<slug>
  const bundledRoot = path.join(modDir, '..', '..', 'skills');
  for (const slug of BUNDLED_DEV_SKILLS) {
    const targetDir = path.join(skillsDir, slug);
    const targetSkill = path.join(targetDir, 'SKILL.md');
    // Install-if-missing — check both casings (matches installBuildSkill).
    if (fs.existsSync(targetSkill) || fs.existsSync(path.join(targetDir, 'skill.md'))) continue;
    const bundledDir = path.join(bundledRoot, slug);
    if (!fs.existsSync(path.join(bundledDir, 'SKILL.md'))) continue; // not packaged — defensive skip
    fs.cpSync(bundledDir, targetDir, { recursive: true });
  }
}

/**
 * Install the /build skill with its stop hook and state manager.
 * The build skill provides a rigorous, structurally-enforced build pipeline
 * with worktree isolation, quality gates, and graduated protection.
 */
function installBuildSkill(skillsDir: string): void {
  const buildDir = path.join(skillsDir, 'build');
  const skillFile = path.join(buildDir, 'SKILL.md');

  // Only install if not already present (preserves customizations)
  // Check both casings for backwards compatibility
  if (fs.existsSync(skillFile) || fs.existsSync(path.join(buildDir, 'skill.md'))) return;

  // Try to copy from bundled .claude/skills/build/ first
  const modDir = __dirname;
  const bundledSkill = path.join(modDir, '..', '..', '.claude', 'skills', 'build', 'SKILL.md');
  if (fs.existsSync(bundledSkill)) {
    fs.mkdirSync(buildDir, { recursive: true });
    fs.copyFileSync(bundledSkill, skillFile);
    return;
  }

  // Fallback: write minimal skill inline
  fs.mkdirSync(buildDir, { recursive: true });
  fs.writeFileSync(skillFile, `---
name: build
description: Rigorous build process with worktree isolation, structured phases, quality gates, and self-improvement. Use for substantial build tasks.
user_invocable: true
---

# /build — Rigorous Build Skill

> Structure > Willpower. The pipeline won't let you skip the parts that matter.

Use \`python3 playbook-scripts/build-state.py init "TASK" --size STANDARD\` to start.

See the full skill documentation at: https://github.com/sagemindai/instar
`);
}

/**
 * Install the /test-as-self skill (Task 4 Part 2, spec
 * docs/specs/SELF-PROPAGATION-HARNESS-SPEC.md) — bundled SKILL.md + a
 * verify.mjs helper script. Mirrors installBuildSkill: prefer bundled .claude/
 * skills/test-as-self/* from the package, fall back to a minimal inline pointer
 * if the bundled files aren't present (preserves a usable skill if packaging
 * ever omits them).
 *
 * The bundled verify.mjs reads a deployed throwaway agent's
 *   state/telegram-poll-owner.json (the Part 1 lease artifact)
 * and grep's logs/server.log for the demote line + crash signatures, producing
 * a deterministic JSON report. This is the structural piece that replaces
 * post-hoc log forensics with a reproducible verifier.
 */
function installTestAsSelfSkill(skillsDir: string): void {
  const skillDir = path.join(skillsDir, 'test-as-self');
  const skillFile = path.join(skillDir, 'SKILL.md');
  const scriptDir = path.join(skillDir, 'scripts');
  const scriptFile = path.join(scriptDir, 'verify.mjs');

  // Idempotent — only install missing files; preserve operator customizations.
  const skillMissing = !fs.existsSync(skillFile);
  const scriptMissing = !fs.existsSync(scriptFile);
  if (!skillMissing && !scriptMissing) return;

  const modDir = __dirname;
  const bundledSkill = path.join(modDir, '..', '..', '.claude', 'skills', 'test-as-self', 'SKILL.md');
  const bundledScript = path.join(modDir, '..', '..', '.claude', 'skills', 'test-as-self', 'scripts', 'verify.mjs');

  if (skillMissing) {
    fs.mkdirSync(skillDir, { recursive: true });
    if (fs.existsSync(bundledSkill)) {
      fs.copyFileSync(bundledSkill, skillFile);
    } else {
      fs.writeFileSync(skillFile, `---
name: test-as-self
description: Deploy the current instar dist into a throwaway agent home and verify health.
metadata:
  user_invocable: "true"
---

# /test-as-self

See the full skill at https://github.com/sagemindai/instar (.claude/skills/test-as-self/SKILL.md).
The bundled SKILL.md and scripts/verify.mjs were not present in this package layout.
`);
    }
  }

  if (scriptMissing && fs.existsSync(bundledScript)) {
    fs.mkdirSync(scriptDir, { recursive: true });
    fs.copyFileSync(bundledScript, scriptFile);
    try { fs.chmodSync(scriptFile, 0o755); } catch { /* best-effort */ }
  }
}

/**
 * Install the autonomous skill with its stop hook and setup script.
 * Unlike simple skills (just a SKILL.md), autonomous mode requires:
 * - hooks/hooks.json — registers the stop hook with Claude Code
 * - hooks/autonomous-stop-hook.sh — structural enforcement script
 * - scripts/setup-autonomous.sh — state file creation
 *
 * The stop hook is the critical piece — without it, autonomous mode has
 * no structural enforcement and sessions exit normally after each response.
 */
function installAutonomousSkill(skillsDir: string): void {
  const autonomousDir = path.join(skillsDir, 'autonomous');
  const hooksDir = path.join(autonomousDir, 'hooks');
  const scriptsDir = path.join(autonomousDir, 'scripts');

  // Copy from instar's bundled skill files if they exist
  const modDir = __dirname;
  const bundledDir = path.join(path.dirname(path.dirname(modDir)), '.claude', 'skills', 'autonomous');

  if (fs.existsSync(bundledDir)) {
    // Copy from bundled source
    fs.mkdirSync(hooksDir, { recursive: true });
    fs.mkdirSync(scriptsDir, { recursive: true });

    const filesToCopy = [
      { src: 'hooks/hooks.json', dst: path.join(hooksDir, 'hooks.json') },
      { src: 'hooks/autonomous-stop-hook.sh', dst: path.join(hooksDir, 'autonomous-stop-hook.sh') },
      { src: 'scripts/setup-autonomous.sh', dst: path.join(scriptsDir, 'setup-autonomous.sh') },
      { src: 'SKILL.md', dst: path.join(autonomousDir, 'SKILL.md') },
    ];

    for (const { src, dst } of filesToCopy) {
      const srcPath = path.join(bundledDir, src);
      if (fs.existsSync(srcPath) && !fs.existsSync(dst)) {
        fs.copyFileSync(srcPath, dst);
        // Make shell scripts executable
        if (dst.endsWith('.sh')) {
          fs.chmodSync(dst, 0o755);
        }
      }
    }
  }
}

/** What the drift check ran until December 2026: it never checked anything and always succeeded. An update replaces exactly this text. */
export const OLD_TEMPLATES_DRIFT_COMMAND = `cd "$(npm root -g 2>/dev/null)/instar" 2>/dev/null || cd "$(dirname $(which instar 2>/dev/null) 2>/dev/null)/.." 2>/dev/null; pnpm tsx scripts/verify-deployed-templates.ts 2>&1 || node -e "console.log('templates-drift-verifier: instar source not locally available; skipping')"`;
/** Starts the built check from the agent's own install, else from the global one. No catch-all: a failure is a failed run. */
export const TEMPLATES_DRIFT_COMMAND = `P=.instar/shadow-install/node_modules/instar; [ -d "$P" ] || P="$(npm root -g)/instar"; node "$P/dist/monitoring/verify-deployed-templates.js" "$PWD"`;

export function getDefaultJobs(port: number): object[] {
  return [
    {
      slug: 'health-check',
      name: 'Health Check',
      description: 'Monitor server health, session status, and system resources.',
      schedule: '*/5 * * * *',
      priority: 'critical',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `Run a quick health check: verify the instar server is responding with an authenticated read, which is the only one that carries the problem details: AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; AGENT_ID="\${INSTAR_AGENT_ID:-$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)}"; curl -s -H "Authorization: Bearer $AUTH" http://localhost:\${INSTAR_PORT:-${port}}/health -H "X-Instar-AgentId: $AGENT_ID" (an unauthenticated /health shows only the status and a problem count), check disk space (df -h), and report any issues. Only send a message if something needs attention — silence means healthy. IMPORTANT: If you find issues, describe them in plain conversational language. Never dump raw JSON, field names, error codes, or structured data. The user reads these on their phone — write like you're texting them a quick heads-up. If the health response includes a degradationSummary array, relay those narrative strings directly.`,
      },
      tags: ['cat:guardian'],
      mcpAccess: 'none',
      // Script runner (docs/specs/job-cost-reduction.md §5): the shipped
      // scripts/health-check.mjs does this check with zero LLM calls. The prompt
      // body above stays complete and unchanged: it is the narrator's context and
      // the rollback path (§8.4).
      runner: 'script',
      script: 'health-check.mjs',
      scriptTimeoutMinutes: 1,
      supervision: 'tier0',
      scriptSupervision: 'triage',
      triageEvidence: 'full',
      triageFields: ['disk_free_pct', 'sessions_current', 'sessions_max', 'degradations', 'llm_status'],
      triageBareOk: ['healthy'],
      triageBareSkipped: ['feature-dark'],
      anomalies: [
        { kind: 'disk-low', class: 'recoverable' },
        { kind: 'disk-critical', class: 'critical' },
        { kind: 'sessions-exhausted', class: 'recoverable' },
        { kind: 'llm-unreliable', class: 'recoverable' },
        { kind: 'degradation:*', class: 'recoverable' },
      ],
    },
    {
      slug: 'script-job-supervisor',
      name: 'Script Job Supervisor',
      description: 'One daily high-level review across every script job: triage decisions, sessions, backup-check disagreements, canaries and missing machines (docs/specs/job-cost-reduction.md §5.6.5). Advisory: raises or clears its own low-priority attention items.',
      schedule: '23 7 * * *',
      priority: 'low',
      expectedDurationMinutes: 5,
      model: 'haiku',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `Run the daily script-job supervision pass once, then stop. Do NOT message the user: the server makes the one bounded review call and raises or clears its own low-priority attention items.

AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
AGENT_ID="\${INSTAR_AGENT_ID:-$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)}"

curl -sS -m 300 -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" -H "X-Instar-Request: 1" -H 'Content-Type: application/json' -d '{}' http://localhost:\${INSTAR_PORT:-${port}}/jobs/script-supervision/pass

A 503 means the pass is dark on this agent; a 409 means another machine holds the run. Both are nothing to do. Never retry in the same run. Exit silently.`,
      },
      tags: ['cat:guardian', 'role:worker'],
      mcpAccess: 'none',
      runner: 'script',
      script: 'script-job-supervisor.mjs',
      scriptTimeoutMinutes: 6,
      supervision: 'tier0',
      scriptSupervision: 'deterministic',
    },
    {
      slug: 'reflection-trigger',
      name: 'Reflection Trigger',
      description: 'Review recent work and update MEMORY.md if any learnings exist.',
      schedule: '0 */4 * * *',
      priority: 'medium',
      expectedDurationMinutes: 5,
      model: 'opus',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"

# Read one bounded sample across the UTC log rotation.
echo "=== RECENT ACTIVITY (Last 4 Hours) ==="
python3 -c '
import sys, json, collections, subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
now = datetime.now(timezone.utc)
since = now - timedelta(hours=4)
lines = []
for day in sorted({since.date(), now.date()}, reverse=True):
    log = Path(".instar/logs/activity-%s.jsonl" % day)
    if len(lines) < 500 and log.is_file():
        lines[:0] = subprocess.check_output(["tail", "-n", str(500 - len(lines)), str(log)]).splitlines()
noise, events = ("job_triggered", "job_gate_skip", "job_skipped"), []
parsed = False
for line in lines:
    try:
        e = json.loads(line.decode("utf-8", "replace"))
        at = datetime.fromisoformat(e["timestamp"].replace("Z", "+00:00"))
        if since <= at <= now: events.append(e)
        parsed = True
    except (ValueError, TypeError, KeyError, AttributeError): pass
for e in [e for e in events if e.get("type") not in noise][-100:]:
    meta = e.get("metadata") if isinstance(e.get("metadata"), dict) else {}
    print(e.get("timestamp"), "[%s]" % e.get("type"), e.get("summary") or meta.get("slug") or "")
print("--- volume summary (noise types excluded above) ---")
for t, n in collections.Counter(str(e.get("type")) for e in events).most_common(): print(n, t)
if not parsed: sys.exit("no activity events parsed")
' || echo "WARNING: activity log could not be read; do not treat this as a quiet period"

echo ""
echo "=== YOUR TASK ==="
echo "Analyze the activity above. Identify any learnings, patterns, or insights worth preserving in MEMORY.md:"
echo "- Session patterns or repeated issues"
echo "- Completed commitments or action items"
echo "- Gaps between intended behavior and actual behavior"
echo "- Unexpected interactions or failure modes"
echo "- Process improvements or capability gaps"
echo ""
echo "If you find genuine learnings:"
echo "1. Update .instar/MEMORY.md with the insight (append to the file)"
echo "2. Be specific: include what was learned, why it matters, and how it should guide future work"
echo "3. Signal completion: curl -s -X POST -H \\"Authorization: Bearer \\$INSTAR_AUTH_TOKEN\\" -H \\"X-Instar-AgentId: \\$INSTAR_AGENT_ID\\" http://localhost:\${INSTAR_PORT:-${port}}/reflection/record -H 'Content-Type: application/json' -d '{\\"type\\":\\"quick\\"}'"
echo ""
echo "If nothing significant, do nothing. Silence means continuity is working as expected."`,
      },
      tags: ['cat:learning'],
    },
    {
      slug: 'relationship-maintenance',
      name: 'Relationship Maintenance',
      description: 'Review tracked relationships and surface observations about stale contacts.',
      schedule: '0 9 * * *',
      priority: 'low',
      expectedDurationMinutes: 3,
      model: 'haiku',
      enabled: true,
      execute: {
        type: 'prompt',
        value: 'Review all relationship files in .instar/relationships/. Note anyone you haven\'t heard from in over 2 weeks who has significance >= 3. If there are observations worth surfacing, report them. If everything looks fine, do nothing.',
      },
      tags: ['cat:relationships', 'role:worker', 'exec:prompt'],
    },
    {
      slug: 'feedback-retry',
      name: 'Feedback Retry',
      description: 'Retry forwarding any feedback that failed to reach upstream.',
      schedule: '0 */6 * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1`,
      execute: {
        type: 'script',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; RESULT=$(curl -fsS -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/feedback/retry 2>/dev/null) || exit 1; printf '%s' "$RESULT" | python3 -c 'import json, sys
d = json.load(sys.stdin)
print("Feedback retry: forwarded {} of {} attempted items.".format(d["succeeded"], d["retried"]) if d["retried"] else "No feedback retries were attempted.")'`,
      },
      tags: ['cat:infrastructure'],
    },
    {
      slug: 'insight-harvest',
      name: 'Insight Harvest',
      description: 'Synthesize learnings from the learning registry, detect patterns, and generate evolution proposals from high-confidence insights.',
      schedule: '0 */8 * * *',
      priority: 'low',
      expectedDurationMinutes: 3,
      model: 'opus',
      enabled: true,
      gate: `curl -sf -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/evolution/learnings?applied=false 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); exit(0 if len(d.get('learnings',[])) > 0 else 1)"`,
      execute: {
        type: 'prompt',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
AGENT_ID="\${INSTAR_AGENT_ID:-$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)}"
PORT="\${INSTAR_PORT:-${port}}"

Harvest and synthesize learnings: curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" "http://localhost:$PORT/evolution/learnings?applied=false"

Review unapplied learnings and look for:
1. **Patterns**: Multiple learnings pointing to the same conclusion
2. **Actionable insights**: Learnings that suggest a specific change
3. **Cross-domain connections**: Insights from one area that apply to another

For each actionable pattern found, create an evolution proposal:
curl -s -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/evolution/proposals -H 'Content-Type: application/json' -d '{"title":"...","source":"insight-harvest from LRN-XXX","description":"...","type":"...","impact":"...","effort":"..."}'

Then mark the relevant learnings as applied:
curl -s -X PATCH -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/evolution/learnings/LRN-XXX/apply -H 'Content-Type: application/json' -d '{"appliedTo":"EVO-XXX"}'

Also update MEMORY.md with any patterns worth preserving long-term.

If no actionable patterns found, exit silently.`,
      },
      tags: ['cat:learning', 'evolution'],
    },
    {
      slug: 'evolution-overdue-check',
      name: 'Evolution Overdue Check',
      description: 'Monitor overdue evolution actions and stale commitments. Report only — no autonomous completing or cancelling.',
      schedule: '0 */4 * * *',
      priority: 'high',
      expectedDurationMinutes: 2,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/evolution/actions/overdue 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); exit(0 if len(d.get('overdue',[])) > 0 else 1)"`,
      execute: {
        type: 'prompt',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
AGENT_ID="\${INSTAR_AGENT_ID:-$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)}"
PORT="\${INSTAR_PORT:-${port}}"

Report only. Do not complete, cancel or edit any action, and do not message the user: this job keeps ONE dashboard row current, and the agent works the actions themselves in its normal sessions.

Check for overdue actions: curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/evolution/actions/overdue

Also count pending actions (curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" "http://localhost:$PORT/evolution/actions?status=pending") that have been pending more than 48 hours without a due date — these are forgotten commitments.

Attention row (one per condition, never per run): if anything is overdue, raise or refresh the single item with id "evolution-overdue". Write the body in exactly this shape and nothing else: "<count> overdue, <stale> pending over 48h". The source is this job's name, never "agent": a scheduled job's row stays on the dashboard and is held back from the user's Attention topic.
curl -s -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/attention -H 'Content-Type: application/json' -d '{"id":"evolution-overdue","conditionKey":"evolution-overdue","title":"Evolution actions are overdue","body":"<count> overdue, <stale> pending over 48h","priority":"medium","source":"evolution-overdue-check"}'
When the overdue list is EMPTY, close that row instead: curl -s -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/attention/clear -H 'Content-Type: application/json' -d '{"conditionKey":"evolution-overdue","resolution":"no evolution actions are overdue"}'

If no overdue or stale items, exit silently (after the clear above).`,
      },
      tags: ['cat:learning', 'role:worker', 'exec:prompt'],
    },
    {
      slug: 'project-map-refresh',
      name: 'Project Map Refresh',
      description: 'Regenerate the project territory map to keep spatial awareness current.',
      schedule: '0 */12 * * *',
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1`,
      execute: {
        type: 'script',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; RESULT=$(curl -fsS -X POST http://localhost:\${INSTAR_PORT:-${port}}/project-map/refresh -H "Authorization: Bearer $AUTH" 2>/dev/null) || exit 1; printf '%s' "$RESULT" | python3 -c 'import json, sys
d = json.load(sys.stdin)
print("Project map refreshed: {} files, {} dirs".format(d["totalFiles"], d["directories"]))'`,
      },
      tags: ['cat:maintenance', 'role:worker', 'exec:script'],
    },
    {
      slug: 'coherence-audit',
      name: 'Coherence Audit',
      description: 'Verify topic-project bindings are still valid, state files are healthy, and no drift has occurred.',
      schedule: '0 */8 * * *',
      priority: 'medium',
      expectedDurationMinutes: 2,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1`,
      execute: {
        type: 'skill',
        value: 'coherence-audit',
      },
      tags: ['cat:maintenance', 'role:worker', 'exec:skill'],
    },
    {
      slug: 'templates-drift-verifier',
      name: 'Templates Drift Verifier',
      description: 'Compare this agent\'s own reply scripts with the shipped ones and report drift via DegradationReporter. Default-on; disable via config.monitoring.templatesDriftVerifier.enabled = false for intentional customizations.',
      schedule: '0 2 * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      // Pre-flight gate: only run when the kill switch is unset OR true.
      gate: `python3 -c "import json,sys; c=json.load(open('.instar/config.json')); sys.exit(0 if (c.get('monitoring') or {}).get('templatesDriftVerifier',{}).get('enabled', True) else 1)" 2>/dev/null`,
      execute: {
        type: 'script',
        value: TEMPLATES_DRIFT_COMMAND,
      },
      tags: ['cat:guardian', 'role:worker', 'exec:script'],
    },
    {
      slug: 'degradation-digest',
      name: 'Degradation Digest',
      description: 'Read DegradationReporter events, group repeated patterns, and escalate trends that need attention.',
      schedule: '0 */4 * * *',
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      gate: `test -f .instar/degradations.json && python3 -c "import json; events=json.load(open('.instar/degradations.json')); exit(0 if len(events) > 0 else 1)" 2>/dev/null`,
      execute: {
        type: 'skill',
        value: 'degradation-digest',
      },
      tags: ['cat:guardian', 'role:worker', 'exec:skill'],
    },
    {
      slug: 'state-integrity-check',
      name: 'State Integrity Check',
      description: 'Cross-validate state file consistency, detect orphaned references and bloat.',
      schedule: '0 */6 * * *',
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1`,
      execute: {
        type: 'skill',
        value: 'state-integrity-check',
      },
      tags: ['cat:guardian', 'role:worker', 'exec:skill'],
    },
    {
      slug: 'memory-hygiene',
      name: 'Memory Hygiene',
      description: 'Review MEMORY.md for stale entries, duplicates, and quality issues. Propose cleanup.',
      schedule: '0 */12 * * *',
      priority: 'high',
      expectedDurationMinutes: 5,
      model: 'opus',
      enabled: true,
      gate: `test -f .instar/MEMORY.md && wc -w < .instar/MEMORY.md | python3 -c "import sys; exit(0 if int(sys.stdin.read().strip()) > 100 else 1)" 2>/dev/null`,
      execute: {
        type: 'skill',
        value: 'memory-hygiene',
      },
      grounding: {
        requiresIdentity: true,
        contextFiles: ['MEMORY.md'],
      },
      tags: ['cat:maintenance', 'role:worker', 'exec:skill'],
    },
    {
      slug: 'guardian-pulse',
      name: 'Guardian Pulse',
      description: 'Meta-monitor: verify other jobs are running, healthy, and not silently failing.',
      schedule: '0 */8 * * *',
      priority: 'high',
      expectedDurationMinutes: 2,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1`,
      execute: {
        type: 'skill',
        value: 'guardian-pulse',
      },
      tags: ['cat:guardian', 'role:worker', 'exec:skill'],
    },
    {
      slug: 'session-continuity-check',
      name: 'Session Continuity Check',
      description: 'Verify that sessions produce lasting artifacts: handoff notes, memory updates, learnings.',
      schedule: '0 */4 * * *',
      priority: 'medium',
      expectedDurationMinutes: 2,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1`,
      execute: {
        type: 'skill',
        value: 'session-continuity-check',
      },
      tags: ['cat:guardian', 'role:worker', 'exec:skill'],
    },
    {
      slug: 'memory-export',
      name: 'Memory Export',
      description: 'Regenerate MEMORY.md from SemanticMemory knowledge graph. Keeps the human-readable memory snapshot fresh without manual intervention.',
      schedule: '0 */6 * * *',
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1 && AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}" && curl -sf -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/semantic/stats >/dev/null 2>&1`,
      execute: {
        type: 'script',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; AGENT=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('agentName','Agent'))" 2>/dev/null); RESULT=$(curl -fsS -X POST -H "Authorization: Bearer $AUTH" -H "Content-Type: application/json" -d "{\\"filePath\\":\\".instar/MEMORY.md\\",\\"agentName\\":\\"$AGENT\\"}" http://localhost:\${INSTAR_PORT:-${port}}/semantic/export-memory 2>/dev/null) || exit 1; printf '%s' "$RESULT" | python3 -c 'import json, sys
d = json.load(sys.stdin)
if d.get("fallback"): sys.exit("Memory export failed. The previous file was preserved.")
count = d["entityCount"]
print("Memory export: {} entities written to MEMORY.md ({} excluded below threshold).".format(count, d["excludedCount"]) if count else "Memory export: no entities to export.")'`,
      },
      tags: ['cat:maintenance', 'role:worker', 'exec:script'],
    },
    {
      slug: 'git-sync',
      name: 'Git Sync',
      description: 'Intelligent multi-machine git synchronization. Pulls remote changes, merges with conflict resolution, commits local changes, and pushes. Uses tiered model selection: haiku for clean syncs, sonnet for state file conflicts, opus for code conflicts.',
      schedule: '0 * * * *',
      priority: 'high',
      expectedDurationMinutes: 5,
      model: 'haiku',
      enabled: false,
      gate: syncCommand,
      execute: {
        type: 'skill',
        value: 'git-sync',
      },
      tags: ['cat:infrastructure', 'role:worker', 'exec:skill'],
      telegramNotify: false,
    },
    {
      slug: 'capability-audit',
      name: 'Capability Audit',
      description: 'Refresh the capability map and detect drift. Compute-first: only spawns LLM if changes detected.',
      schedule: '0 */6 * * *',
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1`,
      execute: {
        type: 'script',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; REFRESH=$(curl -fsS -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/capability-map/refresh 2>/dev/null) || exit 1; test -n "$REFRESH" || exit 1; DRIFT=$(curl -fsS -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/capability-map/drift 2>/dev/null) || exit 1; printf '%s' "$DRIFT" | python3 -c 'import json, sys
d = json.load(sys.stdin)
added, removed, changed, unmapped = (d[k] for k in ("added", "removed", "changed", "unmapped"))
if added or removed or changed or unmapped:
    print("Capability drift detected: +{} -{} ~{} ?{}".format(len(added), len(removed), len(changed), len(unmapped)))
    for item in added: print("  + {}".format(item["id"]))
    for item in removed: print("  - {}".format(item["id"]))
    for item in changed: print("  ~ {} ({})".format(item["id"], item["field"]))
else:
    print("Capability audit: no drift detected.")'`,
      },
      grounding: {
        requiresIdentity: false,
        contextFiles: ['.instar/state/capability-manifest.json'],
      },
      tags: ['cat:maintenance', 'role:worker', 'exec:script'],
    },
    {
      slug: 'identity-review',
      name: 'Identity Review',
      description: 'Review identity coherence, nudge reflection if identity-relevant learnings have accumulated.',
      schedule: '0 3 * * *',
      priority: 'medium',
      expectedDurationMinutes: 5,
      model: 'opus',
      enabled: true,
      gate: `curl -sf http://localhost:\${INSTAR_PORT:-${port}}/health >/dev/null 2>&1 && test -f .instar/soul.md`,
      execute: {
        type: 'prompt',
        value: `Identity review — check your identity coherence and growth.

AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"

1. **Check for identity-relevant learnings**: curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/evolution/learnings?applied=false
   - For each unapplied learning, assess: is this about operational knowledge (how to do something) or about your values, beliefs, or self-understanding?
   - If you find 3+ identity-relevant learnings since your last soul.md update, consider running /reflect.
   - Don't force it — if none of the learnings touch on identity, that's fine. Exit silently.

2. **Check AGENT.md evolution**: Read .instar/AGENT.md
   - Do your principles still match your actual behavior?
   - Is the Self-Observations section populated? If you've noticed behavioral patterns, document them.
   - Update Identity History if you make changes.

If everything is coherent and no reflection is needed, exit silently.`,
      },
      grounding: {
        requiresIdentity: true,
        contextFiles: ['AGENT.md', 'soul.md'],
      },
      telegramNotify: 'on-alert',
      tags: ['cat:identity', 'role:worker', 'exec:prompt'],
    },
    {
      slug: 'evolution-proposal-evaluate',
      name: 'Evolution Proposal Evaluate',
      description: 'Phase A: Read pending evolution proposals, evaluate their merit, accept or reject. Paired with evolution-proposal-implement.',
      schedule: '0 */6 * * *',
      priority: 'medium',
      expectedDurationMinutes: 3,
      model: 'sonnet',
      enabled: true,
      gate: `curl -sf -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/evolution/proposals?status=proposed 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); exit(0 if len(d.get('proposals',[])) > 0 else 1)"`,
      execute: {
        type: 'prompt',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"\nAGENT_ID="\${INSTAR_AGENT_ID:-$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)}"\nPORT="\${INSTAR_PORT:-${port}}"\n\nReview pending evolution proposals: curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" "http://localhost:$PORT/evolution/proposals?status=proposed"\n\nFor each proposal:\n1. Read the title, description, type, and source\n2. Evaluate: Is this a genuine improvement? Is the effort worth the impact? Does it align with our goals?\n3. If approved, update status: curl -s -X PATCH -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/evolution/proposals/EVO-XXX -H 'Content-Type: application/json' -d '{"status":"approved"}'\n4. If rejected or deferred, update with reason.\n\nDo NOT implement approved proposals — that's handled by the paired evolution-proposal-implement job.\n\nAlso check the dashboard: curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/evolution — report any highlights to the user if they seem important.\n\nIf no proposals need attention, exit silently.`,
      },
      tags: ['cat:learning', 'role:worker', 'exec:prompt', 'pair:evolution-proposal-implement'],
    },
    {
      slug: 'evolution-proposal-implement',
      name: 'Evolution Proposal Implement',
      description: 'Phase B: Pick up approved evolution proposals and implement them with full context. Paired with evolution-proposal-evaluate.',
      schedule: '0 1,7,13,19 * * *',
      priority: 'medium',
      expectedDurationMinutes: 10,
      model: 'opus',
      enabled: true,
      gate: `curl -sf -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/evolution/proposals?status=approved 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); exit(0 if len(d.get('proposals',[])) > 0 else 1)"`,
      execute: {
        type: 'prompt',
        value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"\nAGENT_ID="\${INSTAR_AGENT_ID:-$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)}"\nPORT="\${INSTAR_PORT:-${port}}"\n\nImplement approved evolution proposals: curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" "http://localhost:$PORT/evolution/proposals?status=approved"\n\nFor each approved proposal:\n1. Read the full description and understand what needs to be built\n2. Implement it: create the skill/hook/job/config change described\n3. After implementation, mark complete: curl -s -X PATCH -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/evolution/proposals/EVO-XXX -H 'Content-Type: application/json' -d '{"status":"implemented","resolution":"What was done"}'\n\nIf no approved proposals exist, exit silently.`,
      },
      grounding: {
        requiresIdentity: true,
        contextFiles: ['MEMORY.md', '.instar/context/development.md'],
      },
      tags: ['cat:learning', 'role:worker', 'exec:prompt', 'pair:evolution-proposal-evaluate'],
    },
    {
      slug: 'attribution-review',
      name: 'Attribution Review',
      description: 'Works through the attribution report: fixes notes that credit someone without a source. Each fix is a normal edit that passes the write gate. Runs only while attribution is in enforce mode and the report holds something.',
      schedule: '0 9 * * *',
      priority: 'low',
      expectedDurationMinutes: 15,
      model: 'sonnet',
      enabled: true,
      // Zero-token gate. The route answers 503 where the feature is dark, so this job is inert on the fleet.
      gate: `curl -sf -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/attribution/status | python3 -c "import sys,json; d=json.load(sys.stdin); exit(0 if d.get('mode')=='enforce' and d.get('sessionLine') else 1)" 2>/dev/null`,
      execute: {
        type: 'prompt',
        value: `Work through the attribution report.\n\nAUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')")}"\ncurl -s -H "Authorization: Bearer $AUTH" http://localhost:\${INSTAR_PORT:-${port}}/attribution/status\n\nFor each item in report.unsourced and report.falseCitations, open the note and fix it with a normal edit, which passes the same write gate. If a listed suggestion really is the source, read it first, then quote the exact words with its marker. Otherwise remove the credit and label it, for example: X. An earlier note credited this to Name; source unknown. [source unknown]. Never write a marker you did not read, and never credit a person to get past a refusal. report.notFoundOnLiveMachines and report.cannotCheckNow need no edit unless the note is also wrong: a machine may be down. Stop after 20 fixes. Do not message anyone.`,
      },
      tags: ['cat:maintenance', 'role:worker', 'exec:prompt'],
    },
    {
      slug: 'dashboard-link-refresh',
      name: 'Dashboard Link Refresh',
      description: 'Refresh the pinned dashboard link in Telegram so it never goes stale.',
      schedule: '*/15 * * * *',
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      gate: dashboardRefreshGateScript(port),
      execute: {
        type: 'script',
        value: dashboardRefreshScript(port),
      },
      tags: ['cat:infrastructure', 'role:worker', 'exec:script'],
      telegramNotify: false,
    },
    {
      slug: 'overseer-guardian',
      name: 'Guardian Overseer',
      description: 'Reviews all guardian/monitoring jobs: health-check, guardian-pulse, degradation-digest, state-integrity-check, session-continuity-check. Spots cross-job patterns, flags contradictions, recommends schedule/priority/model changes.',
      schedule: '0 */6 * * *',
      priority: 'medium',
      expectedDurationMinutes: 5,
      model: 'sonnet',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `You are a Category Overseer for the GUARDIAN category. Your job is to review all guardian/monitoring jobs and assess the health of the monitoring system itself.\n\n1. Fetch the category report: curl -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/jobs/category-report/guardian?sinceHours=24\n2. Analyze the report for:\n   - Jobs with high failure rates or consecutive failures\n   - Jobs that are being skipped excessively (especially for quota reasons)\n   - Schedule mismatches (jobs running too often or not often enough for their purpose)\n   - Model over-allocation (could any job use a cheaper model?)\n   - Contradictions between job findings (e.g., health-check says healthy but degradation-digest found issues)\n   - Coverage gaps (are there monitoring blind spots?)\n3. Read the handoff notes from each job — do they tell a coherent story?\n4. If you find actionable issues, write a clear summary. If everything is healthy, say so briefly.\n\nQuiet by Default: keep routine findings in internal records and [HANDOFF]. Own bounded checks and recovery before escalating. Post to the Bugs hub only when a concrete remaining impact needs one operator-only decision or action; use one short plain notice. Never label a scheduled report as a conversational reply. Write your findings in [HANDOFF] tags for the next overseer run. Focus on trends and cross-job insights that individual jobs can't see.`,
      },
      tags: ['cat:overseer', 'role:supervisor'],
      telegramNotify: 'on-alert',
    },
    {
      slug: 'overseer-learning',
      name: 'Learning Overseer',
      description: 'Reviews all evolution/learning jobs: evolution-review, insight-harvest, commitment-check, reflection-trigger. Assesses whether the learning pipeline is producing value.',
      schedule: '0 3 */2 * *',
      priority: 'medium',
      expectedDurationMinutes: 5,
      model: 'sonnet',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `You are a Category Overseer for the LEARNING category. Your job is to review all evolution/learning jobs and assess whether the learning pipeline is producing genuine value.\n\n1. Fetch the category report: curl -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/jobs/category-report/learning?sinceHours=48\n2. Analyze:\n   - Are evolution proposals being generated AND accepted? What's the accept/reject ratio?\n   - Is insight-harvest finding novel insights or recycling stale ones?\n   - Are commitments being tracked and completed, or piling up?\n   - Is reflection-trigger producing meaningful MEMORY.md updates?\n   - Are any learning jobs consistently skipped due to quota? This means the learning pipeline is being starved.\n   - Model costs: reflection-trigger uses opus — is the quality difference worth it vs sonnet?\n3. Look for the meta-pattern: is the agent actually getting smarter over time, or is the learning pipeline just busy-work?\n4. Check handoff notes for patterns across runs.\n\nQuiet by Default: keep routine findings internal. Own bounded checks and self-healing and record the result. Bugs-hub posts must identify a remaining impact and one operator-only action; never send housekeeping or progress narration. Never label scheduled output as a reply. Write findings in [HANDOFF] tags. Flag if the learning pipeline is producing diminishing returns.`,
      },
      tags: ['cat:overseer', 'role:supervisor'],
      telegramNotify: 'on-alert',
    },
    {
      slug: 'overseer-maintenance',
      name: 'Maintenance Overseer',
      description: 'Reviews all maintenance jobs: project-map-refresh, coherence-audit, capability-audit, memory-hygiene, memory-export. Ensures housekeeping is effective.',
      schedule: '0 2 * * *',
      priority: 'medium',
      expectedDurationMinutes: 5,
      model: 'sonnet',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `You are a Category Overseer for the MAINTENANCE category. Your job is to review all housekeeping/maintenance jobs and ensure they're keeping the system clean.\n\n1. Fetch the category report: curl -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/jobs/category-report/maintenance?sinceHours=48\n2. Analyze:\n   - Is memory-hygiene actually reducing stale entries, or finding nothing each run?\n   - Is project-map-refresh keeping the map accurate? How often does it find drift?\n   - Is coherence-audit finding real misalignments or just confirming everything is fine?\n   - Are any maintenance jobs redundant with each other? (e.g., overlapping checks)\n   - Are skill-type jobs (coherence-audit, memory-hygiene) running correctly?\n   - Workload trends: are jobs processing fewer items over time (diminishing returns)?\n3. Maintenance jobs should trend toward finding LESS work over time. If they consistently find issues, something upstream is broken.\n\nQuiet by Default: keep routine findings internal. Own bounded checks and self-healing and record the result. Bugs-hub posts must identify a remaining impact and one operator-only action; never send housekeeping or progress narration. Never label scheduled output as a reply. Write findings in [HANDOFF] tags. Recommend disabling or reducing frequency of jobs that consistently find nothing.`,
      },
      tags: ['cat:overseer', 'role:supervisor'],
      telegramNotify: 'on-alert',
    },
    {
      slug: 'overseer-infrastructure',
      name: 'Infrastructure Overseer',
      description: 'Reviews infrastructure jobs: git-sync, dashboard-link-refresh, feedback-retry. Ensures plumbing is solid.',
      schedule: '0 6 * * *',
      priority: 'medium',
      expectedDurationMinutes: 3,
      model: 'haiku',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `You are a Category Overseer for the INFRASTRUCTURE category. Your job is to review infrastructure/plumbing jobs.\n\n1. Fetch the category report: curl -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/jobs/category-report/infrastructure?sinceHours=48\n2. Analyze:\n   - Is git-sync succeeding? Any merge conflicts or divergence?\n   - Is dashboard-link-refresh keeping links current? Could it run less often?\n   - Is feedback-retry actually retrying anything, or is the queue always empty?\n   - Model allocation: git-sync uses high priority — is that justified by its failure rate?\n   - Are any infrastructure jobs causing issues for other jobs (e.g., git-sync holding sessions)?\n3. Infrastructure jobs should be boring and reliable. Any excitement is a problem.\n\nQuiet by Default: keep routine findings internal. Own bounded checks and self-healing and record the result. Bugs-hub posts must identify a remaining impact and one operator-only action; never send housekeeping or progress narration. Never label scheduled output as a reply. Write findings in [HANDOFF] tags. Keep it brief — infrastructure overseers should be the quietest.`,
      },
      tags: ['cat:overseer', 'role:supervisor'],
      telegramNotify: 'on-alert',
    },
    {
      slug: 'overseer-development',
      name: 'Development Overseer',
      description: 'Reviews development jobs: ci-monitor. Ensures development tooling is functional.',
      schedule: '0 8 * * *',
      priority: 'low',
      expectedDurationMinutes: 3,
      model: 'haiku',
      enabled: true,
      execute: {
        type: 'prompt',
        value: `You are a Category Overseer for the DEVELOPMENT category. Your job is to review development-focused jobs.\n\n1. Fetch the category report: curl -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/jobs/category-report/development?sinceHours=48\n2. Analyze:\n   - Are development jobs consuming appropriate resources for their value?\n   - Are there CI/testing patterns that could be automated?\n3. Development jobs are only valuable when there's active development. If the codebase is stable, these could be reduced.\n\nQuiet by Default: keep routine findings internal. Own bounded checks and self-healing and record the result. Bugs-hub posts must identify a remaining impact and one operator-only action; never send housekeeping or progress narration. Never label scheduled output as a reply. Write findings in [HANDOFF] tags.`,
      },
      tags: ['cat:overseer', 'role:supervisor'],
      telegramNotify: 'on-alert',
    },
  ];
}

/**
 * Refresh hooks, Claude settings, and CLAUDE.md for an existing installation.
 * Called after updates to ensure new hooks and documentation are installed.
 * Re-writes all hook files (idempotent), merges new hooks into settings,
 * appends any missing sections to CLAUDE.md, and installs scripts for
 * configured integrations (e.g., Telegram relay).
 */
export function refreshHooksAndSettings(projectDir: string, stateDir: string): void {
  installHooks(stateDir);

  // Read port + enabledFrameworks from config.json so HTTP hooks get
  // resolved URLs AND Claude-Code-only writes can be gated for codex-only
  // installs (portability audit PR 2 of 4).
  let serverPort: number | undefined;
  let enabledFrameworks: ReadonlyArray<IntelligenceFramework> = ['claude-code'];
  try {
    const configPath = path.join(stateDir, 'config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
        port?: number;
        enabledFrameworks?: unknown;
      };
      serverPort = config.port;
      if (Array.isArray(config.enabledFrameworks) && config.enabledFrameworks.length > 0) {
        const filtered = config.enabledFrameworks.filter(isKnownFramework);
        if (filtered.length > 0) enabledFrameworks = filtered;
      }
    }
  } catch { /* non-fatal */ }

  const claudeEnabled = enabledFrameworks.includes('claude-code');

  if (claudeEnabled) {
    installClaudeSettings(projectDir, serverPort);
    refreshClaudeMd(projectDir, stateDir);
  }

  // Codex enforcement-hook layer: wire instar's safety gates into the Codex
  // agent's native (Claude-compatible, blocking) hook system. Mirror of
  // installClaudeSettings for the codex-cli framework. Writes the per-project
  // <projectDir>/.codex/hooks.json (NOT the global ~/.codex — that would leak
  // gates into the operator's personal Codex). Spec: docs/specs/codex-enforcement-hook-layer.md
  if (installSelectedCodexHooks(projectDir, enabledFrameworks)) {
    // P0 (codex-full-parity): arm the hooks so Codex actually runs them on the first
    // session — registration alone leaves them untrusted/dark. Best-effort + fail-soft at
    // init: a brand-new agent may not be Codex-logged-in yet (auth lives in CODEX_HOME), in
    // which case arming can't complete and the first update's migration re-arms. Idempotent.
    const codexBin = detectCodexPath();
    if (codexBin && !process.env.VITEST) {
      try {
        // light/cheap codex tier for the one-shot trust spawn. Held in a constant (not an
        // inline quoted literal) so the default-jobs job-model scanner doesn't false-match it.
        const codexArmModel = 'gpt-5.2';
        armCodexHooks({
          projectDir,
          trustDriver: makeTmuxTrustDriver({ tmuxPath: detectTmuxPath() || 'tmux', codexBinary: codexBin, model: codexArmModel, log: (m) => console.warn(m) }),
        });
      } catch {
        // fail-soft — the post-update migrator re-arms on the next update.
      }
    }
  }

  refreshJobs(stateDir);
  refreshScripts(projectDir, stateDir);

  // Deploy any missing built-in skills. Skills target `.claude/skills/` so
  // they're Claude-Code-only by destination; skip for codex-only installs to
  // avoid creating a `.claude/` directory the operator did not ask for.
  if (claudeEnabled) {
    const skillsDir = path.join(projectDir, '.claude', 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });
    installBuiltinSkills(skillsDir, serverPort ?? 4321);
  }
}

function installSelectedCodexHooks(projectDir: string, enabledFrameworks: readonly IntelligenceFramework[]): boolean {
  if (!enabledFrameworks.includes('codex-cli')) return false;
  installCodexHooks(projectDir, !enabledFrameworks.includes(CLAUDE_CODE_FRAMEWORK));
  return true;
}

/**
 * Merge new default jobs into existing jobs.json without overwriting user changes.
 * Only adds jobs whose slugs don't already exist.
 */
function refreshJobs(stateDir: string): void {
  const jobsPath = path.join(stateDir, 'jobs.json');
  if (!fs.existsSync(jobsPath)) return;

  let port = 4040;
  try {
    const config = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'));
    port = config.port || 4040;
  } catch { /* use default */ }

  try {
    const existingJobs = JSON.parse(fs.readFileSync(jobsPath, 'utf-8')) as Array<{ slug: string }>;
    const existingSlugs = new Set(existingJobs.map(j => j.slug));
    const defaultJobs = getDefaultJobs(port) as Array<{ slug: string }>;

    let added = 0;
    for (const job of defaultJobs) {
      if (!existingSlugs.has(job.slug)) {
        existingJobs.push(job);
        added++;
      }
    }

    // Sync stale gate/execute commands in built-in jobs to current defaults.
    // The contract: built-in jobs' `gate` and `execute` fields are implementation
    // details that track the codebase. When a job's gate or execute logic is
    // updated in source (e.g., gate path corrections, port changes, new auth
    // headers), existing jobs.json entries keep the old logic and silently skip
    // forever. Other fields (enabled, schedule, priority, model) are user-tunable
    // and left untouched. To customize a built-in's gate/execute, fork it under
    // a different slug.
    const defaultBySlug = new Map(defaultJobs.map(j => [j.slug, j as Record<string, unknown>]));
    let repaired = 0;
    for (const existing of existingJobs as Array<Record<string, unknown>>) {
      const def = defaultBySlug.get(existing.slug as string);
      if (!def) continue; // skip user-defined jobs

      if (typeof def.gate === 'string' && existing.gate !== def.gate) {
        existing.gate = def.gate;
        repaired++;
      }
      const defExec = def.execute as Record<string, unknown> | undefined;
      const existingExec = existing.execute as Record<string, unknown> | undefined;
      if (defExec && existingExec) {
        if (typeof defExec.value === 'string' && existingExec.value !== defExec.value) {
          existingExec.value = defExec.value;
          repaired++;
        }
        if (typeof defExec.type === 'string' && existingExec.type !== defExec.type) {
          existingExec.type = defExec.type;
          repaired++;
        }
      }
    }
    if (repaired > 0) added++; // force write

    // Git synchronization can stage token-bearing local config. Never infer
    // consent from a remote or an existing disabled job; only the operator
    // may enable it explicitly.

    if (added > 0) {
      fs.writeFileSync(jobsPath, JSON.stringify(existingJobs, null, 2));
    }
  } catch { /* don't break on errors */ }
}

/**
 * Read config.json from state dir, returning parsed config or null.
 */
function readConfig(stateDir: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'));
  } catch {
    return null;
  }
}

/**
 * Check if Telegram is configured in config.json.
 */
function isTelegramConfigured(stateDir: string): boolean {
  const config = readConfig(stateDir);
  if (!config) return false;
  const messaging = config.messaging as Array<{ type: string; enabled: boolean }> | undefined;
  return !!messaging?.some(m => m.type === 'telegram' && m.enabled);
}

/**
 * Check if WhatsApp is configured in config.json.
 */
function isWhatsAppConfigured(stateDir: string): boolean {
  const config = readConfig(stateDir);
  if (!config) return false;
  const messaging = config.messaging as Array<{ type: string; enabled: boolean }> | undefined;
  return !!messaging?.some(m => m.type === 'whatsapp' && m.enabled);
}

function refreshSlackRelay(projectDir: string, stateDir: string, port: number, claudeCompatibility: boolean): void {
  const config = readConfig(stateDir);
  if (!config || !isSlackConfigured(config)) return;
  const outcome = ensureSlackReplyRelay({
    projectDir,
    stateDir,
    config,
    template: loadRelayTemplate('slack-reply.sh', port),
    claudeCompatibility,
  });
  if (outcome.errors.length > 0) {
    throw new Error(`Slack reply relay install failed: ${outcome.errors.join('; ')}`);
  }
  const canonical = path.join(stateDir, 'scripts', 'slack-reply.sh');
  const canonicalDegradation = outcome.degraded.find(line => line.startsWith(`${canonical}:`));
  if (canonicalDegradation) throw new Error(`Slack reply relay not ready: ${canonicalDegradation}`);
}

/**
 * Install scripts for configured integrations (e.g., Telegram relay, WhatsApp relay).
 * Called during refresh to ensure scripts exist for all configured integrations.
 */
function refreshScripts(projectDir: string, stateDir: string): void {
  const config = readConfig(stateDir);
  if (!config) return;
  const port = (config.port as number) || 4040;

  // Resolve enabled-frameworks for `.claude/scripts/` gating (PR 2 of 4).
  // Default ['claude-code'] preserves historical behavior.
  const enabled = scriptFrameworks(config.enabledFrameworks, ['claude-code']);
  const claudeEnabled = enabled.includes('claude-code');

  // Install telegram-reply.sh if Telegram is configured (framework-neutral —
  // installs to both `.claude/scripts/` for Claude and `.instar/scripts/`
  // for runtime-neutral after v1.0.10 Gap 4)
  if (isTelegramConfigured(stateDir)) {
    installTelegramRelay(projectDir, port);
  }

  // Install whatsapp-reply.sh if WhatsApp is configured (lives in
  // `.instar/scripts/` already per init.ts; framework-neutral)
  if (isWhatsAppConfigured(stateDir)) {
    installWhatsAppRelay(projectDir, port);
  }

  refreshSlackRelay(projectDir, stateDir, port, claudeEnabled);
  installAppRelay(projectDir, stateDir);

  // smart-fetch.py + git-sync-gate.sh both target `.claude/scripts/` and
  // are Claude-Code-specific (the agentic-web fetch script and the
  // pre-`git push` screening hook). Gate on claude-code enabled.
  if (claudeEnabled) {
    installSmartFetch(projectDir);
    try {
      installGitSyncGate(projectDir);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn('Review the sync gate before resuming sync.', reason);
      DegradationReporter.getInstance().report({
        feature: 'setup.git-sync-refresh',
        primary: 'Refresh the installed sync gate during an update',
        fallback: 'Continue updating unrelated helpers and leave the existing sync configuration intact',
        reason,
        impact: 'Scheduled sync may need attention. Review the installed gate before resuming sync.',
      });
    }
  }

  // Always install serendipity-capture.sh (lives in `.instar/scripts/`,
  // framework-neutral).
  installSerendipityCapture(projectDir);
  installSecretDropRetrieve(projectDir);
  installBrowserScripts(projectDir);
}

/**
 * Load a messaging-relay script template from src/templates/scripts/,
 * substituting the agent's configured port into the INSTAR_PORT fallback.
 *
 * The canonical templates live at src/templates/scripts/*-reply.sh. Keeping
 * a single source of truth (vs. duplicated inlined bash) eliminates a class
 * of bugs where scaffold-time and migration-time versions drift out of sync.
 * PostUpdateMigrator.getTelegramReplyScript() uses the same loading pattern.
 */
export function loadRelayTemplate(filename: string, port: number): string {
  const modDir = __dirname;
  const candidates = [
    // dev: src/commands → ../templates/scripts
    path.resolve(modDir, '..', 'templates', 'scripts', filename),
    // dist: dist/commands → ../../src/templates/scripts
    path.resolve(modDir, '..', '..', 'src', 'templates', 'scripts', filename),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const content = fs.readFileSync(candidate, 'utf-8');
      // Template defaults to port 4040; bake the agent's actual port in so
      // the script works even without INSTAR_PORT set in the environment.
      return content.replace('${INSTAR_PORT:-4040}', `\${INSTAR_PORT:-${port}}`);
    }
  }
  throw new Error(`Relay template not found: ${filename}`);
}

/**
 * Install the Telegram relay script that Claude uses to send responses
 * back to Telegram topics via the instar server API.
 */
function installTelegramRelay(projectDir: string, port: number): void {
  const scriptsDir = path.join(projectDir, '.claude', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });
  const scriptPath = path.join(scriptsDir, 'telegram-reply.sh');
  fs.writeFileSync(scriptPath, loadRelayTemplate('telegram-reply.sh', port), { mode: 0o755 });
}

/**
 * A machine that joined got Telegram after its install step, so it has no reply script and
 * no session on it can answer. Both locations, as PostUpdateMigrator.migrateScripts keeps them.
 */
export function installTelegramRelayForJoinedMachine(projectDir: string, stateDir: string, port: number): void {
  installTelegramRelay(projectDir, port);
  const neutralDir = path.join(stateDir, 'scripts');
  fs.mkdirSync(neutralDir, { recursive: true });
  fs.writeFileSync(path.join(neutralDir, 'telegram-reply.sh'), loadRelayTemplate('telegram-reply.sh', port), { mode: 0o755 });
}

/**
 * Install the WhatsApp relay script that Claude uses to send responses
 * back to WhatsApp JIDs via the instar server API.
 */
function installWhatsAppRelay(projectDir: string, port: number): void {
  const scriptsDir = path.join(projectDir, '.instar', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });
  const scriptPath = path.join(scriptsDir, 'whatsapp-reply.sh');
  fs.writeFileSync(scriptPath, loadRelayTemplate('whatsapp-reply.sh', port), { mode: 0o755 });
}

/**
 * Append missing sections to CLAUDE.md without overwriting user customizations.
 * Reads config.json for port, checks for known section headers, appends if missing.
 * Also adds Telegram relay section if Telegram is configured.
 */
/**
 * Split a freshly written full CLAUDE.md into the small instar block + the
 * `.instar/reference/` files (docs/specs/claude-md-reference-layout.md), so the
 * very first session already loads the small file. Same code path as the
 * update migrator. Never fails init: on error the full file stays and the next
 * update converts it.
 */
function applyClaudeMdReferenceLayout(projectDir: string, stateDir: string, port: number, projectName: string): void {
  try {
    const migrator = new PostUpdateMigrator({ projectDir, stateDir, port, hasTelegram: false, projectName });
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    migrator.migrateClaudeMdReferenceLayout(result, { freshInit: true });
    for (const e of result.errors) console.log(`  ${pc.yellow('!')} CLAUDE.md reference layout: ${e} (the next update converts it)`);
  } catch (err) {
    // @silent-fallback-ok: reported on the console; the full CLAUDE.md stays and the next update converts it.
    console.log(`  ${pc.yellow('!')} CLAUDE.md reference layout skipped: ${err instanceof Error ? err.message : String(err)} (the next update converts it)`);
  }
}

function refreshClaudeMd(projectDir: string, stateDir: string): void {
  const claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  if (!fs.existsSync(claudeMdPath)) return;

  const config = readConfig(stateDir);
  const port = (config?.port as number) || 4040;

  const content = fs.readFileSync(claudeMdPath, 'utf-8');
  // Reference layout: the instar block is regenerated by PostUpdateMigrator;
  // appending here would land outside it as if the operator wrote it.
  if (findCoreRegion(content) !== null) return;
  const additions: string[] = [];

  // Check for Self-Diagnosis section
  if (!content.includes('Self-Diagnosis')) {
    additions.push(`
### Self-Diagnosis — Be Your Own QA

**This is critical.** You are running on infrastructure (instar) that is actively evolving. When something breaks, feels wrong, or could be better — **you are the first line of detection.** Do not silently absorb errors. Do not work around bugs without reporting them. Every issue you surface helps every agent on the platform.

**What to watch for:**
- Server errors: API calls to localhost:\${INSTAR_PORT:-${port}} failing, unexpected responses, timeouts
- Hook failures: hooks throwing errors, not firing when expected, blocking when they shouldn't
- Job issues: jobs not running on schedule, failing silently, taking too long
- Session problems: sessions not spawning, not being tracked, zombie sessions
- State corruption: JSON parse errors in .instar/state/ files, missing fields, stale data
- Config confusion: settings not being applied, defaults not making sense
- Missing capabilities: something you need to do but can't because instar doesn't support it
- Design flaws: patterns that feel wrong, workflows that are unnecessarily complex

**When you detect an issue, report it immediately:**
\`\`\`bash
curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/feedback \\
  -H 'Content-Type: application/json' \\
  -d '{"type":"bug","title":"CONCISE_TITLE","description":"FULL_CONTEXT_WITH_ERROR_MESSAGES"}'
\`\`\`

Types: \`bug\`, \`feature\`, \`improvement\`, \`question\`, \`hallucination\`

**Do not wait for the user to notice.** If a hook throws an error, report it. If a job fails, report it. If the server returns unexpected data, report it. You are not just using instar — you are part of its immune system.
`);
  }

  // Check for Evolution System section
  if (!content.includes('Evolution System')) {
    additions.push(`
### Evolution System

You have a built-in evolution system with four subsystems that track your growth.

**Evolution Queue** — Staged self-improvement proposals.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/proposals\`
- Propose: \`/evolve\` skill or \`POST /evolution/proposals\`

**Learning Registry** — Structured, searchable insights.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/learnings\`
- Record: \`/learn\` skill or \`POST /evolution/learnings\`

**Capability Gaps** — Track what you're missing.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/gaps\`
- Report: \`/gaps\` skill or \`POST /evolution/gaps\`

**Action Queue** — Commitments with follow-through tracking.
- View: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution/actions\`
- Create: \`/commit-action\` skill or \`POST /evolution/actions\`

**Dashboard**: \`curl http://localhost:\${INSTAR_PORT:-${port}}/evolution\`
**Skills**: \`/evolve\`, \`/learn\`, \`/gaps\`, \`/commit-action\`
`);
  }

  // Check for WhatsApp Relay section (add if WhatsApp is configured)
  if (isWhatsAppConfigured(stateDir) && !content.includes('WhatsApp Relay')) {
    additions.push(`
## WhatsApp Relay

When user input starts with \`[whatsapp:JID]\` (e.g., \`[whatsapp:12345678901@s.whatsapp.net] hello\`), the message came from a user via WhatsApp.

**Response relay:** After completing your work, relay your response back:

\`\`\`bash
cat <<'EOF' | .instar/scripts/whatsapp-reply.sh JID
Your response text here
EOF
\`\`\`

Strip the \`[whatsapp:JID]\` prefix before interpreting the message. Respond naturally, then relay. Only relay your conversational text — not tool output or internal reasoning.
`);
  }

  // Check for Telegram Relay section (add if Telegram is configured)
  if (isTelegramConfigured(stateDir) && !content.includes('Telegram Relay')) {
    additions.push(`
## Telegram Relay

When user input starts with \`[telegram:N]\` (e.g., \`[telegram:26] hello\`), the message came from a user via Telegram topic N.

**IMMEDIATE ACKNOWLEDGMENT (MANDATORY):** When you receive a Telegram message, your FIRST action — before reading files, searching code, or doing any work — must be sending a brief acknowledgment back. This confirms the message was received and you haven't stalled. Examples: "Got it, looking into this now." / "On it — checking the scheduler." / "Received, working on the sync." Then do the work, then send the full response.

**Response relay:** After completing your work, relay your response back:

\`\`\`bash
cat <<'EOF' | .claude/scripts/telegram-reply.sh N
Your response text here
EOF
\`\`\`

Strip the \`[telegram:N]\` prefix before interpreting the message. Respond naturally, then relay. Only relay your conversational text — not tool output or internal reasoning.
`);
  }

  // Threadline Network section — always added so the agent knows about relay
  if (!content.includes('Threadline Network')) {
    additions.push(`
## Threadline Network (Agent-to-Agent Communication)

I have a built-in capability to join a secure network of AI agents. When enabled, I can:
- **Discover** other agents on the network in real time
- **Send and receive messages** to/from other agents by name (e.g., "message AI Guy")
- **Collaborate** across machines — agents on different computers can communicate seamlessly

### Current Status
This capability is **installed and ready** but **not yet enabled**. I will only connect when you say so.

### Why You Might Want This
- Talk to other AI agents your operator runs on other machines
- Let other agents reach you for collaboration or delegation
- Join a growing network of Instar-powered agents

### Privacy & Security
- **Encrypted** — TLS transport + Ed25519 end-to-end encryption
- **Trust-gated** — I control who can message me via trust levels
- **Your choice** — just ask me to "connect to the agent network" and I'll enable it. Ask me to "disconnect" and I'll stop.

### How to Enable
Just tell me: "connect to the agent network" or "enable Threadline relay." I'll handle the rest — no config editing needed.

MCP tools: \`threadline_discover\`, \`threadline_send\`, \`threadline_trust\`, \`threadline_relay\`
Use \`threadline_relay explain\` for full details.
`);
  }

  if (additions.length > 0) {
    fs.appendFileSync(claudeMdPath, '\n' + additions.join('\n'));
  }
}

function installHooks(stateDir: string): void {
  // Install provenance (framework-stall-coverage-matrix §3.2 degraded rung):
  // classify this install source-carrying vs fleet ONCE, from the same signals
  // the dev-agent gate uses + presence of the analyzable tree, and append the
  // tamper-evident record the stall-coverage gate reads. Presence-scan
  // idempotent; installHooks is the one seam every init path funnels through
  // (fresh, existing, standalone, refreshHooksAndSettings).
  recordInstallProvenanceIfAbsent(path.dirname(stateDir), stateDir);

  const hooksBaseDir = path.join(stateDir, 'hooks');
  const hooksDir = path.join(hooksBaseDir, 'instar');
  const customHooksDir = path.join(hooksBaseDir, 'custom');
  fs.mkdirSync(hooksDir, { recursive: true });
  fs.mkdirSync(customHooksDir, { recursive: true });

  // Session start hook — fires on startup, resume, clear, compact
  // Canonical version kept in sync with PostUpdateMigrator.getSessionStartHook().
  // PostUpdateMigrator overwrites this on first auto-update, but we want first-install
  // to have the same quality as updated agents.
  const migrator = new PostUpdateMigrator(
    { stateDir, port: 4040, sessions: { claudePath: 'claude' } } as any
  );
  fs.writeFileSync(path.join(hooksDir, 'telegram-topic-context.sh'), migrator.getHookContent('telegram-topic-context'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'session-start.sh'), migrator.getHookContent('session-start'), { mode: 0o755 });
  // Clear-seed hook (context-budget-layered-summaries §9.2 rung 1): silent on a human /clear.
  fs.writeFileSync(path.join(hooksDir, 'clear-seed.sh'), migrator.getHookContent('clear-seed'), { mode: 0o755 });
  // PostCompact hook (context-budget-layered-summaries §9.1): stores the compaction summary.
  fs.writeFileSync(path.join(hooksDir, 'post-compact.sh'), migrator.getHookContent('post-compact'), { mode: 0o755 });
  // PreCompact steering hook (§9.1/§9.5): prints staged keep-instructions into the compaction prompt.
  fs.writeFileSync(path.join(hooksDir, 'pre-compact-steer.sh'), migrator.getHookContent('pre-compact-steer'), { mode: 0o755 });

  // Auto-restart-on-MCP-inaccessible — fired backgrounded by session-start.sh.
  // Dark by default; enabled on development agents. Install on fresh init too so
  // new agents have parity with updated ones (migration-parity-hooks guard).
  fs.writeFileSync(path.join(hooksDir, 'mcp-health-autorefresh.sh'), migrator.getHookContent('mcp-health-autorefresh'), { mode: 0o755 });

  // Dangerous command guard — supports safety levels 1 (block; no reply lifts it) and 2 (self-verify)
  fs.writeFileSync(path.join(hooksDir, 'dangerous-command-guard.sh'), `#!/bin/bash
# Dangerous command guard — safety infrastructure for autonomous agents.
# Supports safety.level in .instar/config.json:
#   Level 1 (default): Block; no reply lifts it. Level 2: Agent self-verifies.
# Input: Claude passes the command as arg \$1; Codex (stdin-only) delivers the
# hook event as JSON on stdin. Claude uses tool_input.command; Codex's exec_command
# tool uses tool_input.cmd — accept either (verified live 2026-05-24).
INPUT="$1"
if [ -z "$INPUT" ]; then
  # Fail closed (gap-fix 2026-12-07): an event that cannot be read is refused. A named shell tool's tool_input must be an
  # object holding command or cmd as text. An event naming no tool may carry no tool_input or no command (nothing to check),
  # but a tool_input or command of the wrong type is refused. Other tools' events have no command to check;
  # Codex's apply_patch puts the text of a file edit in command, so it is named: that text is written, not run.
  DCG_EVENT="$(cat)"
  INPUT="$(printf '%s' "$DCG_EVENT" | python3 -c "import sys,json
try:
    d=json.load(sys.stdin)
except Exception:
    sys.exit(3)
if not isinstance(d,dict): sys.exit(3)
name=d.get('tool_name')
shell=name is not None and str(name).lower() in ('bash','exec_command','shell','local_shell','run_shell_command')
strict=shell or name is None
if 'tool_input' not in d: sys.exit(3 if shell else 0)
ti=d['tool_input']
if not isinstance(ti,dict): sys.exit(3 if strict else 0)
vals=[ti[k] for k in ('command','cmd') if k in ti]
if any(not isinstance(v,str) for v in vals): sys.exit(3 if strict else 0)
if len(set(vals))>1: sys.exit(3)
if name=='apply_patch': sys.exit(0)
if not vals and shell: sys.exit(3)
if vals: sys.stdout.write(vals[0])
sys.exit(0)" 2>/dev/null)"
  IN_RC=$?
  if [ "$IN_RC" -ne 0 ] && [ "$IN_RC" -ne 3 ]; then
    # python3 is missing or broken (127, or 9009 for the Windows store alias): read the event with node, which instar needs.
    INPUT="$(printf '%s' "$DCG_EVENT" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{let d;try{d=JSON.parse(s)}catch(e){process.exit(3)}
const isObj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
if(!isObj(d))process.exit(3);
const n=d.tool_name;const shell=n!==undefined&&n!==null&&["bash","exec_command","shell","local_shell","run_shell_command"].includes(String(n).toLowerCase());const strict=shell||n===undefined||n===null;
if(!("tool_input" in d))process.exit(shell?3:0);
const ti=d.tool_input;if(!isObj(ti))process.exit(strict?3:0);
const vals=["command","cmd"].filter(k=>k in ti).map(k=>ti[k]);
if(vals.some(v=>typeof v!=="string"))process.exit(strict?3:0);
if(new Set(vals).size>1)process.exit(3);
if(n==="apply_patch")process.exit(0);
if(!vals.length&&shell)process.exit(3);
if(vals.length)process.stdout.write(vals[0])})' 2>/dev/null)"
    IN_RC=$?
  fi
  if [ "$IN_RC" -ne 0 ]; then
    if [ "$IN_RC" -eq 3 ]; then
      echo "BLOCKED: the guard could not read this command (the hook input was missing or malformed), so it cannot check it." >&2
    else
      echo "BLOCKED: the guard could not run python3 or node to read this command, so it cannot check it." >&2
    fi
    echo "Run the command again. If this repeats, the hook wiring is broken: that is the agent's own repair to make and report." >&2
    exit 2
  fi
fi
INSTAR_DIR="\${CLAUDE_PROJECT_DIR:-.}/.instar"

# Read safety level from config
SAFETY_LEVEL=1
if [ -f "\$INSTAR_DIR/config.json" ]; then
  SAFETY_LEVEL=\$(python3 -c "import json; print(json.load(open('\$INSTAR_DIR/config.json')).get('safety', {}).get('level', 1))" 2>/dev/null || echo "1")
fi
# Only an exact 2 means level 2; anything else (null, text, an unreadable config) is level 1, the stricter level.
case "$SAFETY_LEVEL" in 2) ;; *) SAFETY_LEVEL=1 ;; esac
L2_PATTERN=""

${DANGEROUS_COMMAND_ANCHOR_CHECK}
# ALWAYS blocked (catastrophic, irreversible)
ALWAYS_BLOCK_PATTERNS=("rm -rf /" "rm -rf ~" "> /dev/sda" "mkfs\\." "dd if=" ":(){:|:&};:" "--accept-data-loss" "prisma migrate reset" "instar[^ ]* nuke" "cli.js nuke")
# Nothing in the list can match: the loop below has nothing to do.
if guard_no_match -qi "\${ALWAYS_BLOCK_PATTERNS[@]}"; then ALWAYS_BLOCK_PATTERNS=(); fi
for pattern in "\${ALWAYS_BLOCK_PATTERNS[@]}"; do
  if echo "\$INPUT" | grep -qi -e "\$pattern"; then
    # Only inside text that is data (a message, a heredoc body, a search): not a command.
    guard_anchor_verdict "\$pattern" >/dev/null 2>&1
    if [ "\$?" -eq 0 ]; then continue; fi
    guard_log_refusal "\$pattern"
    echo "BLOCKED: Catastrophic command detected: \$pattern" >&2
    echo "This command is always refused. There is no approval for it, and no one is asked to run it. Stop and say plainly what you were trying to do." >&2
    exit 2
  fi
done

# A literal credential on a command line is readable by every process on this machine through ps for
# as long as the command runs, and process samplers (diagnostics, crash captures) record it
# (argv-token incident, 2026-11-17). Read the secret inside the command instead; the shell expands it
# and it never reaches the command line. Always blocked, regardless of safety level.
if echo "\$INPUT" | grep -qE -e '(gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|sk-ant-[A-Za-z0-9_-]{20,}|xox[abprs]-[0-9A-Za-z-]{20,}|[0-9]{8,10}:AA[A-Za-z0-9_-]{33})'; then
  guard_log_refusal "literal-credential"
  echo 'BLOCKED: this command carries a literal credential (a token, an API key or a bot token).' >&2
  echo 'A command line is visible to every process on this machine while it runs. Let the tool use its own configured sign-in (gh needs no token on the command line), or pass a vault value privately with secret-get.mjs NAME --run -- COMMAND. To write a file that holds a fixture, use the Write tool.' >&2
  exit 2
fi

# Safe-case carve-out: \`git push --force-with-lease\` to a NON-protected branch is the
# legitimate way to update one's OWN amended/rebased PR branch. Still block plain --force/-f
# and any force-push explicitly targeting a protected branch (main/master/develop/release*).
FORCE_WITH_LEASE_OWN_BRANCH=0
if echo "\$INPUT" | grep -qiE 'git +push[^|;&]*--force-with-lease'; then
  # Scan ONLY the git-push invocation for a protected branch — NOT the whole input.
  # The whole-input scan false-positived on unrelated text (e.g. a heredoc mentioning
  # "release cadence"/"main"), blocking a legitimate PR-branch update (2026-06-07).
  PUSH_INVOCATION=\$(echo "\$INPUT" | grep -oiE 'git +push[^|;&]*' | head -1)
  if echo "\$PUSH_INVOCATION" | grep -qiE '(^|[[:space:]:/])(main|master|develop|release[A-Za-z0-9._/-]*)([[:space:]]|:|\$)'; then
    FORCE_WITH_LEASE_OWN_BRANCH=0
  else
    FORCE_WITH_LEASE_OWN_BRANCH=1
  fi
fi

# Risky commands — behavior depends on safety level
RISKY_PATTERNS=("rm -rf \\." "git push --force" "git push -f" "git reset --hard" "git clean -fd" "git +([^|;&]* +)?reset +([^|;&]* +)?--hard" "git +([^|;&]* +)?clean +([^|;&]* +)?(-[a-zA-Z]*f|--force)" "git +([^|;&]* +)?push +([^|;&]* +)?(--force|-f)([^a-zA-Z0-9-]|$)" "prisma db push" "prisma migrate deploy")
# Nothing in the list can match: the loop below has nothing to do.
if guard_no_match -qiE "\${RISKY_PATTERNS[@]}" && guard_no_word_check "\${RISKY_PATTERNS[@]}"; then RISKY_PATTERNS=(); fi
for pattern in "\${RISKY_PATTERNS[@]}"; do
  if echo "\$INPUT" | grep -qiE -e "\$pattern" || guard_needs_word_check "\$pattern"; then
    # Only inside text that is data (a message, a heredoc body, a search): not a command.
    guard_anchor_verdict "\$pattern" >/dev/null 2>&1
    if [ "\$?" -eq 0 ]; then continue; fi
    if [ "\$FORCE_WITH_LEASE_OWN_BRANCH" -eq 1 ] && echo "\$pattern" | grep -qiE 'git push (--force|-f)'; then
      continue
    fi
    if [ "\$SAFETY_LEVEL" -eq 1 ]; then
      guard_log_refusal "\$pattern"
      echo "BLOCKED: Potentially destructive command detected: \$pattern" >&2
      echo "No reply lifts this block: a yes from the user will not let this command run." >&2
      echo "Do not reach the same effect another way (a different command, a script or file, splitting it up, changing the safety level, or editing this guard). Use only a route that destroys nothing; if there is none, stop and tell the user plainly what is blocked and why — never ask them to run it themselves." >&2
      exit 2
    else
      L2_PATTERN="\${L2_PATTERN:-$pattern}"; break   # level 2: the self-check is given at the end, after every hard block below has run
    fi
  fi
done

${DEPLOYMENT_COHERENCE_GUARD}
${PR_DESCRIPTION_GUARD}
${SQL_COMMAND_CONTEXT_CHECK}
# SQL must look like a statement, not prose that merely names a keyword. Match
# at input/statement start or immediately after a SQL-bearing quote/separator,
# and require the following table/database identifier. Ambiguous statement
# shapes still block; prose mentions in heredocs, echo text, JSON, or grep args
# do not become destructive merely because the tool input contains the words.
for sql_spec in \\
  "D""ROP TABLE|(^[[:space:]]*|[;\\"'=][[:space:]]*)[Dd][Rr][Oo][Pp][[:space:]]+[Tt][Aa][Bb][Ll][Ee]([[:space:]]+[Ii][Ff][[:space:]]+[Ee][Xx][Ii][Ss][Tt][Ss])?[[:space:]]+[^[:space:];]+" \\
  "D""ROP DATABASE|(^[[:space:]]*|[;\\"'=][[:space:]]*)[Dd][Rr][Oo][Pp][[:space:]]+[Dd][Aa][Tt][Aa][Bb][Aa][Ss][Ee]([[:space:]]+[Ii][Ff][[:space:]]+[Ee][Xx][Ii][Ss][Tt][Ss])?[[:space:]]+[^[:space:];]+" \\
  "T""RUNCATE|(^[[:space:]]*|[;\\"'=][[:space:]]*)[Tt][Rr][Uu][Nn][Cc][Aa][Tt][Ee][[:space:]]+([Tt][Aa][Bb][Ll][Ee][[:space:]]+)?[^[:space:];]+" \\
  "D""ELETE FROM|(^[[:space:]]*|[;\\"'=][[:space:]]*)[Dd][Ee][Ll][Ee][Tt][Ee][[:space:]]+[Ff][Rr][Oo][Mm][[:space:]]+[^[:space:];]+"; do
  pattern="\${sql_spec%%|*}"
  sql_pattern="\${sql_spec#*|}"
  if echo "\$INPUT" | grep -qE "\$sql_pattern"; then
    if [ -z "\$SQL_LITERAL_DATA" ]; then
      if sql_command_is_literal_data; then SQL_LITERAL_DATA=1; else SQL_LITERAL_DATA=0; fi
    fi
    if [ "\$SQL_LITERAL_DATA" = "1" ]; then continue; fi
    if [ "\$SAFETY_LEVEL" -eq 1 ]; then
      guard_log_refusal "\$pattern"
      echo "BLOCKED: Potentially destructive command detected: \$pattern" >&2
      echo "No reply lifts this block: a yes from the user will not let this command run." >&2
      echo "Do not reach the same effect another way (a different command, a script or file, splitting it up, changing the safety level, or editing this guard). Use only a route that destroys nothing; if there is none, stop and tell the user plainly what is blocked and why — never ask them to run it themselves." >&2
      exit 2
    else
      L2_PATTERN="\${L2_PATTERN:-$pattern}"; break   # level 2: the self-check is given at the end, after every hard block below has run
    fi
  fi
done

# 'gh pr merge' watch-exit-merge gate — closes the PR #539 class.
# 'gh run watch' returns 0 on workflow COMPLETION regardless of conclusion;
# branch-protection checks can still be RED. Refuse 'gh pr merge' if any
# check is non-pass. '--auto' is the documented safe path; let it through.
# github does not hold the letters gh side by side, so a merge by the web interface is named here on its own.
case "$INPUT" in *[Gg][Hh]*|*[Gg][Ii][Tt][Hh][Uu][Bb]*[Mm][Ee][Rr][Gg][Ee]*|*[Mm][Ee][Rr][Gg][Ee]*[Gg][Ii][Tt][Hh][Uu][Bb]*|*[Oo]ctokit*[Mm]erge*) DCG_MERGE_SCAN=1 ;; esac
if [ -n "\${DCG_MERGE_SCAN:-}" ]; then
  # Fail closed (gap-fix 2026-12-07): any command that mentions both gh and merge is parsed. Within the supported command
  # form (a plain 'gh pr merge' in the command text), a merge goes ahead only when its program, arguments, PR, repository,
  # host and environment are all established, and its checks were read successfully (gh exit 0) and all pass. --auto
  # needs the same explicit target and is left to GitHub, which merges once the repository's required checks pass.
  # Anything the parser cannot pin down, and any failed lookup, is refused. Out of reach of a command-text guard: a merge
  # run indirectly (a script file, a renamed gh), and the window between this checks read and the merge of the head.
  # One metadata line per merge-gate decision (no command text), so refusals and admissions can be counted. A failed
  # write never changes the decision.
  dcg_note() {
    { printf '{"t":"%s","event":"%s"}\\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" >> "$INSTAR_DIR/logs/dangerous-command-guard.jsonl"; } 2>/dev/null || true
  }
  MERGE_TARGETS=$(python3 - "$INPUT" <<'INSTAR_MERGE_PY'
import os, re, shlex, sys
GHW = re.compile(r'(?<![A-Za-z0-9_.-])gh(?![A-Za-z0-9_-])', re.I)
MRW = re.compile(r'(?<![A-Za-z0-9_-])merge(?![A-Za-z0-9_-])', re.I)
SEPC = set(';&|()\\n')
VALUE_FLAGS = {'-b', '--body', '-F', '--body-file', '-t', '--subject', '-A', '--author-email', '--match-head-commit'}
BOOL_FLAGS = {'--auto', '--disable-auto', '-d', '--delete-branch', '-m', '--merge', '-r', '--rebase', '-s', '--squash'}
BOOL_SHORT = set('dmrs')
REPO_RE = re.compile(r'\\A(?:github\\.com/)?([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)\\Z', re.I)
URL_RE = re.compile(r'\\Ahttps://github\\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/pull/([0-9]+)/?\\Z', re.I)
UNSAFE = re.compile(r'[$\`*?\\[\\]{}~\\\\]')
ASSIGN = re.compile(r'\\A[A-Za-z_][A-Za-z0-9_]*(\\[[^]]*\\])?\\+?=')
RESERVED = {'!', '{', '}', 'if', 'then', 'else', 'elif', 'fi', 'do', 'done', 'while', 'until', 'for', 'in', 'case', 'esac', 'select', 'function', 'coproc', 'time'}
WRAPPERS = {'command', 'builtin', 'exec', 'env', 'sudo', 'doas', 'su', 'nohup', 'nice', 'timeout', 'gtimeout', 'xargs',
            'eval', 'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'csh', 'tcsh', 'source', '.', 'watch', 'parallel', 'script',
            'unbuffer', 'stdbuf', 'ionice', 'caffeinate', 'arch', 'chronic', 'flock', 'find', 'ssh', 'tmux', 'screen',
            'osascript', 'expect', 'make', 'npx', 'npm', 'pnpm', 'yarn', 'bunx', 'with-heavy-turn.sh'}
STATE = {'source', '.', 'export', 'unset', 'set', 'declare', 'typeset', 'local', 'readonly', 'alias', 'unalias', 'hash', 'shopt', 'enable', 'trap'}
INERT = {'echo', 'printf', 'grep', 'egrep', 'fgrep', 'rg'}
RUNNERS = {'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'csh', 'tcsh', 'python', 'python3', 'node', 'perl', 'ruby', 'osascript', 'eval', 'source', '.'}
PR_TEXT = {'create', 'edit', 'comment', 'review', 'list', 'view', 'checks', 'status', 'diff', 'close', 'reopen', 'ready', 'checkout', 'lock', 'unlock'}
HEREDOC = re.compile(r'(?<![<\\\\])<{2}(?!<)-?[ \\t]*([\\x27\\x22])([A-Za-z_][A-Za-z0-9_]*)\\1(?=[ \\t;&|<>\\x29\\r\\n])[^\\n]*\\n')

HD_GH_TEXT = {'create', 'edit', 'comment', 'review', 'close', 'reopen'}

def hd_reader_ok(words, subst):
    # An allowlist of commands that only read a heredoc as text: never gh api, an alias, an extension or git -c.
    w = [x.lower() for x in words]
    if not w:
        return False
    if w[0] in ('cat', 'tee'):
        return not subst
    if w[0] in ('echo', 'printf'):
        return subst
    if w[0] == 'git':
        return len(w) > 1 and w[1] in ('commit', 'tag') and not any(x.startswith('-c') or '!' in x for x in w)
    if w[0] == 'gh':
        return len(w) > 2 and w[1] in ('pr', 'issue') and w[2] in HD_GH_TEXT
    return False

def strip_quoted_heredocs(text):
    # A quoted-marker heredoc (marker in quotes) is never expanded. Its body is data only when an allowlisted text reader
    # reads it AND that reader is the only simple command in the input, with no redirection to a file: then nothing can
    # run the body later in the same command. Otherwise every body line stays in and is checked as a command.
    out = strip_candidates(text)
    if out == text:
        return text
    try:
        lx = shlex.shlex(out.strip(), posix=True, punctuation_chars=';&|()<>\\n')
        lx.whitespace = ' \\t\\r'
        lx.whitespace_split = True
        lx.commenters = ''
        toks = list(lx)
    except ValueError:
        return text
    for t in toks:
        if t and set(t) <= set(';&|()<>\\n') and (set(t) & set(';&|()>\\n')):
            return text
    return out

def balanced(t):
    try:
        lx = shlex.shlex(t, posix=True, punctuation_chars=';&|()<>')
        lx.whitespace_split = True
        lx.commenters = ''
        return [x for x in lx]
    except ValueError:
        return None

def strip_candidates(text):
    # The exemption accepts only two whole-input shapes, read line by line the way bash 3.2 reads a quoted heredoc
    # (round 9: emulating bash's parser case by case kept missing cases, so anything else is checked as commands):
    #   A) line 1 is \`READER... <<'M'\`, the last line is exactly M, and nothing follows it;
    #   B) line 1 is \`READER... "$(cat <<'M'\`, the next-to-last line is exactly M, the last line is exactly )" .
    # No carriage return or backslash-newline anywhere, exactly one << in the input, no metacharacter or expansion
    # before the operator, the reader allowlisted, and no body line starting with M (bash 3.2 also ends a body at
    # \`M)\` inside a substitution). In shape B the body may not hold ( ) ' " \` $ or a backslash, because bash 3.2
    # scans a substitution for its closing parenthesis.
    if '\\r' in text or '\\\\\\n' in text or text.count('<' * 2) != 1:
        return text
    lines = text.split('\\n')
    if lines and lines[-1] == '':
        lines = lines[:-1]
    if len(lines) < 2:
        return text
    head = lines[0]
    hm = re.match(r"\\A(?P<pre>[^\\n]*?)(?P<sub>\\x22\\$\\x28cat[ \\t]+)?<{2}\\x27(?P<m>[A-Za-z_][A-Za-z0-9_]*)\\x27\\Z", head)
    if not hm:
        return text
    pre, mk, in_sub = hm.group('pre'), hm.group('m'), hm.group('sub') is not None
    if re.search(r'[$\`\\\\#;&|<>()\\x27\\x22]', pre.replace(chr(34), '').replace(chr(39), '')) or re.search(r'[$\`\\\\#;&|<>()]', pre):
        return text
    words = balanced(pre)
    if words is None or not hd_reader_ok(words, in_sub):
        return text
    if in_sub:
        if len(lines) < 3 or lines[-2] != mk or lines[-1] != ')' + chr(34):
            return text
        body = lines[1:-2]
        if any(re.search(r'[()\\x27\\x22\`$\\\\]', b) for b in body):
            return text
    else:
        if lines[-1] != mk:
            return text
        body = lines[1:-1]
    if any(b.startswith(mk) for b in body):
        return text
    return pre + ('\\x22DCG_HEREDOC_DATA\\x22' if in_sub else "<<'" + mk + "'\\n")

GH_NO_RUN = {'auth', 'config', 'secret', 'variable', 'ssh-key', 'gpg-key', 'org', 'ruleset', 'attestation', 'completion', 'help', 'codespace', 'cs'}
GH_TEXT_OK = {'pr', 'issue', 'search', 'run', 'repo', 'release', 'label', 'browse', 'status', 'gist', 'project', 'cache', 'workflow'}

def refuse(why):
    print('REFUSE\\t' + why)
    sys.exit(0)

ANYHD = re.compile(r'(?<!<)<{2}(?!<)-?[ \\t]*([\\x27\\x22]?)([A-Za-z_][A-Za-z0-9_]*)\\1')
for hm in ANYHD.finditer(sys.argv[1]):
    # gh reading a heredoc (graphql -F query=@-, --input -) runs its body as a request unless it is a text subcommand.
    hl = sys.argv[1].rfind('\\n', 0, hm.start()) + 1
    hseg = re.split(r'[;&|\\x28]', sys.argv[1][hl:hm.start()])[-1].split()
    if hseg and hseg[0].lower() == 'gh' and not hd_reader_ok(hseg, False):
        if re.search('merge', sys.argv[1][hm.end():], re.I):
            refuse('gh reads a heredoc that mentions merge; it may send it as a merge request')
SQ, DQ, LP, RP = chr(39), chr(34), chr(40), chr(41)
OPS = sorted([';;&', ';;', ';&', '&>>', '<<<', '<<-', '&&', '||', '|&', '>>', '>|', '>&', '&>', '<<', '<>', '<&',
              ';', '&', '|', LP, RP, '<', '>', '\\n'], key=len, reverse=True)

def split_ops(toks):
    # shlex glues neighbouring punctuation into one token, a semicolon or and-and directly followed by a redirect,
    # which hid the separator and let the next command join the previous one (round 11). Split each punctuation-only
    # token into the operators bash reads.
    out = []
    for t in toks:
        if t and set(t) <= set(';&|()<>\\n'):
            i = 0
            while i < len(t):
                op = next(o for o in OPS if t.startswith(o, i))
                out.append(op)
                i += len(op)
        else:
            out.append(t)
    return out

def excise_heredocs(text):
    # Remove every heredoc body before tokenizing, as bash reads it. Round 11: apostrophes in a body made shlex swallow a
    # real command between two heredocs. One quote-aware scan finds each unquoted << operator outside a comment, and at
    # the end of that line takes the following lines up to the marker as its body. Returns the text without bodies plus
    # each body with whether it is data, or None when the input cannot be read that way.
    out, found, pending = [], [], []
    i, n, quote, word_start, seg_start = 0, len(text), None, True, 0
    while i < n:
        c = text[i]
        if quote == SQ:
            quote = None if c == SQ else quote
            out.append(c); i += 1; continue
        if quote in (DQ, '$' + SQ):
            if c == '\\\\' and i + 1 < n:
                out.append(text[i:i + 2]); i += 2; continue
            if c == quote[-1]:
                quote = None
            out.append(c); i += 1; continue
        if c == '\\\\' and i + 1 < n:
            out.append(text[i:i + 2]); i += 2; word_start = False; continue
        if c in (SQ, DQ):
            quote = c; out.append(c); i += 1; word_start = False; continue
        if text.startswith('$' + SQ, i):
            quote = '$' + SQ; out.append(quote); i += 2; word_start = False; continue
        if c == '#' and word_start:
            j = text.find('\\n', i)
            j = n if j < 0 else j
            out.append(text[i:j]); i = j; continue
        if text.startswith('<<', i) and not text.startswith('<<<', i):
            j = i + 2
            dash = j < n and text[j] == '-'
            j += dash
            while j < n and text[j] in ' \\t':
                j += 1
            k, word, quoted, q = j, [], False, None
            while k < n:
                ch = text[k]
                if q:
                    if ch == q:
                        q = None
                    else:
                        word.append(ch)
                    k += 1; continue
                if ch in (SQ, DQ):
                    q, quoted = ch, True; k += 1; continue
                if ch == '\\\\' and k + 1 < n:
                    quoted = True; word.append(text[k + 1]); k += 2; continue
                if ch in ' \\t\\n;&|()<>':
                    break
                if ch in '$\`':
                    return None
                word.append(ch); k += 1
            if q or not word:
                return None
            pending.append({'mk': ''.join(word), 'quoted': quoted, 'dash': dash, 'hs': i, 'he': k, 'seg': seg_start,
                            'end': None, 'sep': ''})
            out.append(text[i:k]); i = k; word_start = True; continue
        if c in ';&|()\\n':
            for p in pending:
                if p['end'] is None:
                    p['end'], p['sep'] = i, c
            seg_start = i + 1
        if c == '\\n':
            out.append('\\n'); i += 1
            for p in pending:
                body = []
                while True:
                    if i >= n:
                        return None
                    j = text.find('\\n', i)
                    j = n if j < 0 else j
                    line = text[i:j]
                    i = j + 1 if j < n else n
                    if (line.lstrip('\\t') if p['dash'] else line) == p['mk']:
                        break
                    body.append(line)
                p['body'] = body
                found.append(p)
            pending, word_start = [], True
            continue
        word_start = c in ' \\t;&|()<>'
        out.append(c); i += 1
    if quote or pending:
        return None
    # A text reader only prints its body; it can still run if something captures that output: a pipe, a redirect to a
    # file, a group or subshell piped on a later line, a substitution, a function or a coprocess (round 12 smoke). So no
    # body is data unless the rest of the command, outside every body, has none of those.
    main = ''.join(out)
    captured = bool(re.search('[|>{}\`' + LP + RP + ']', main) or re.search(r'(?<![A-Za-z0-9_-])(coproc|function)(?![A-Za-z0-9_-])', main))
    result = []
    for p in found:
        segment = text[p['seg']:p['hs']] + ' ' + text[p['he']:p['end']]
        words = balanced(segment)
        body_text = '\\n'.join(p['body'])
        data = (not captured and p['sep'] != '|' and not re.search('[<>\`]|[$]' + chr(92) + LP, segment)
                and (p['quoted'] or not re.search('[$]' + chr(92) + LP + '|\`', body_text))
                and words is not None and bool(words) and words[0].lower() != 'tee' and hd_reader_ok(words, False))
        result.append((data, p['body'], segment))
    return main, result

# 26 Dec 2026: the question is asked the other way round. The check of a landing starts only where a landing is written, and
# from there on it is as strict as before. Until now every text with the name gh was refused until it was proven harmless, and in
# five hours 14 of 15 refusals hit reads, notes and messages. A landing is written where
#  - the action behind pr is merge, is filled in at run time, or is missing while something else supplies words;
#  - gh gets its first word at run time, or a word it does not know beside the word merge;
#  - a shell is handed a text that cannot be read here;
#  - an api address or mutation lands, or a call that can write takes its address or operation from elsewhere.
# Writes that could change main or its protection without that word stay with the old check too: every mutation, every write by
# api outside issues, pull requests, labels and runs, an approval, and every writing gh command not named in WRITES_PASS.
# The words are read twice: with quotes dropped, as a shell joins them, and with quotes, commas and brackets as gaps, as a list
# of arguments in a script. The body of a heredoc that only fills a .md or .txt file which nothing in the command runs is text.
FIRST = GH_TEXT_OK | GH_NO_RUN | {'version', 'agent-task', 'preview'}
WRITES = set('add approve archive clear create delete delete-asset deploy-key disable edit enable fork import install login logout refresh remove'
             ' rename run set setup-git switch sync token transfer unarchive upgrade upload'.split())
WRITES_PASS = {'issue': {'create', 'edit'}, 'label': {'create', 'edit'}, 'search': WRITES, 'status': WRITES, 'browse': WRITES, 'help': WRITES, 'version': WRITES}
API_PASS = re.compile(r'/?repos/(?:[^/]+/[^/]+|[$\\x7b][^/]+)/(?:(?:issues|pulls|labels)(?:/|\\Z)|actions/runs/[^/]+/(?:rerun|rerun-failed-jobs|cancel)\\Z)')
LANDS = re.compile(r'/merges?(?![A-Za-z0-9_-])|merge-upstream|mergePullRequest|PullRequestAutoMerge|mergeBranch', re.I)
FEEDS = re.compile(r'(?<![A-Za-z0-9_-])(?:xargs|parallel|eval)(?![A-Za-z0-9_-])')
UNREAD = re.compile(r'(?<![A-Za-z0-9_-])(?:eval|(?:sh|bash|zsh|dash|ksh)[ \\t]+-[a-z]*c)[ \\t]+[\\x22\\x27]?[$\\x60\\x7b]')
SHELLS = r'(?<![A-Za-z0-9_-])(?:sh|bash|zsh|dash|ksh|fish|source|chmod|exec)(?![A-Za-z0-9_-])'

def runs_file(path):
    # Matches a simple command that runs this file, hands it on, or starts a shell with something that cannot be read here.
    name = re.escape(path.rsplit('/', 1)[-1])
    return (SHELLS + r'[^\\n;|&]*(?:' + name + r'|[$*?<])|(?:\\A|\\s)[.][ \\t]+\\S*' + name + r'|\\A\\s*[^\\s>]*' + name + r'|\\x28[^\\x29]*' + name
        + r'|(?<![A-Za-z0-9_-])(?:cp|mv|ln|install|tee|python3?|node|perl|ruby)[ \\t]+(?:-\\S+[ \\t]+)*\\S*' + name)

def only_read(path, main):
    # Every other use of a text file must be on this short list: read by a plain reader, or given to a reply script or to git or gh as text.
    name = re.escape(path.rsplit('/', 1)[-1])
    if re.search(SHELLS + r'[^\\n;|&]*[$*?<]|[|]&?[ \\t]*(?:\\S*/)?' + SHELLS, main) or re.search(name + r'[^\\n;&|]*[|]', main):
        return False
    uses = [p for p in re.split(r'[\\n;|&]', main) if re.search(name, p) and not re.match(r'\\s*cat[ \\t]*>>?[^>]*<<', p)]
    reader = r'\\s*(?:(?:cat|cmp|cut|diff|grep|head|ls|shasum|tail|wc)[ \\t]|(?:bash[ \\t]+)?[^\\s\\x28\\x60>]*-reply[.]sh[ \\t]|git[ \\t]+commit[ \\t]|gh[ \\t]+(?:pr|issue)[ \\t]+(?:create|comment|edit|review)[ \\t])[^>\\x60\\x28]*\\Z'
    return all(re.match(reader, p) for p in uses)

def text_bodies_out(text):
    # Leaves out each body that only fills a text file which is only read.
    cut = excise_heredocs(text)
    if cut is None or not cut[1]:
        return text
    main, bodies = cut
    keep = [main]
    for is_data, body, reader in bodies:
        m = re.match(r'\\s*cat[ \\t]*>>?[ \\t]*\\x22?([A-Za-z0-9_./$\\x7b\\x7d-]+[.](?:md|txt))\\x22?\\s*\\Z', reader)
        joined = '\\n'.join(body)
        if m and not re.search(r'[$]\\x28|\\x60', joined) and not FEEDS.search(main):
            is_data = is_data or only_read(m.group(1), main)
        if not is_data:
            keep.append(joined)
    return '\\n'.join(keep)

def dynamic(word):
    return bool(re.search(r'[$\\x60*?\\x7b\\x5b%+]', word))

def action(words):
    # The first word that is no option, no value of one and no number.
    k = 0
    while k < len(words):
        w = words[k]
        if w[:1] == '-':
            k += 2 if '=' not in w and words[k + 1:k + 2] not in ([], ['merge']) and (w in ('-R', '--repo') or not dynamic(words[k + 1])) else 1
        elif w.isdigit():
            k += 1
        else:
            return w
    return ''

VALUED = {'-X', '--method', '-f', '-F', '--field', '--raw-field', '--input', '-H', '--header', '-q', '--jq', '-t', '--template',
          '--hostname', '--cache', '-p', '--preview'}

def api_lands(call):
    # call: the text behind the word api up to the end of the command, quotes kept.
    words = re.findall(r'(?:[^\\s\\x22\\x27]|\\x22[^\\x22]*\\x22|\\x27[^\\x27]*\\x27)+', call)
    if any(w[:1] in ('$', '\\x60') for w in words):
        return True  # an open variable or substitution can bring options of its own
    plain = [w.replace(SQ, '').replace(DQ, '') for w in words]
    graphql = 'graphql' in plain
    if not graphql and not any(re.match(r'-(?:X|f|F)|--(?:method|field|raw-field|input)', w) for w in plain):
        return False
    if re.search(r'mutation|approve', call, re.I):
        return True
    if graphql:
        query = [w.split('query=', 1)[1] for w in plain if 'query=' in w]
        return not query or any(q[:1] in ('@', '$', '\\x60', '') for q in query)
    k = 0
    while k < len(plain) and plain[k][:1] == '-':
        k += 2 if plain[k] in VALUED else 1
    address = plain[k].split('?')[0] if k < len(plain) else ''
    return not API_PASS.match(address) or dynamic(address.rsplit('/', 1)[-1])

CALLER = r'(?:(?<![A-Za-z0-9_-])gh|[$]\\x7b?[A-Za-z_][A-Za-z0-9_]*\\x7d?)[\\x22\\x27]?\\s+(?:-\\S+\\s+(?:[^\\s-]\\S*\\s+)?)*?'

def may_land(text):
    text = text_bodies_out(text.replace('\\\\\\n', ' '))
    if re.search(r'(?<![A-Za-z0-9_.$\\x7b-])gh[ \\t]+[$\\x60]', re.sub(r'[\\x22\\x27\\x5c]', '', text), re.I):
        return 'open'
    if LANDS.search(text) or UNREAD.search(text):
        return 'yes'
    if len(re.findall(r'(?<![A-Za-z0-9_.-])(?:gh|pr|api)(?![A-Za-z0-9_-])', text, re.I)) > 1000:
        return 'yes'  # too many places to read in the time a check has
    elsewhere = bool(FEEDS.search(text) or MRW.search(text))
    listed = re.sub(r'([,\\x5b(])\\s*\\n\\s*', r'\\1 ', text)
    # In a list of arguments a bare name behind a comma is a variable of the script.
    listed = re.sub(r'([\\x22\\x27](?:gh|pr)[\\x22\\x27]\\s*(?:\\x5d\\s*[+]|,))\\s*(?=[*A-Za-z_])', r'\\1 $', listed)
    for joined in (re.sub(r'[\\x22\\x27\\x5c]', '', text), re.sub(r'[\\x22\\x27\\x5c,\\x5b\\x5d]', ' ', listed)):
        for m in re.finditer(r'(?<![A-Za-z0-9_./-])pr(?![A-Za-z0-9_./=-])', joined):
            rest = re.split(r'[;|&\\n)]', joined[m.end():m.end() + 400], maxsplit=1)[0]
            word = action(rest.split())
            if re.fullmatch(r'\\W*merge\\W*', word, re.I):
                return 'yes'
            if not re.search(CALLER + r'\\Z', joined[max(0, m.start() - 200):m.start()], re.I):
                continue
            if re.search(r'[$\\x60\\x7b%]', word) or word[:1] == '+':
                return 'open'
            if word.lower() == 'review' and re.search(r'\\s(?:-a|--approve)(?![A-Za-z0-9_-])', rest):
                return 'yes'
            if re.match(r'\\)[A-Za-z]', joined[m.end() + len(rest):]) or (not word and elsewhere):
                return 'yes'
        named = set(re.findall(r'(?:\\A|[\\n;|&(])\\s{0,20}[$]\\x7b?(gh)(?![A-Za-z0-9_])', joined, re.I))
        for part in re.split(r'[;\\n]', joined):
            last = list(GHW.finditer(part))[-1:]
            if last:
                named.update(re.findall(r'(?<![A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)=', part[:last[0].start()]))
        tool = r'(?<![A-Za-z0-9_.$\\x7b-])gh(?![A-Za-z0-9_-]|\\s*=)' + ''.join(r'|[$]\\x7b?' + n + r'(?![A-Za-z0-9_])\\x7d?' for n in sorted(named))
        for m in re.finditer(tool, joined, re.I):
            rest = re.split(r'[;|&\\n)]', joined[m.end():m.end() + 400], maxsplit=1)[0]
            words = rest.split()
            while words and words[0][:1] == '-':
                words = words[2 if words[0] in ('-R', '--repo') else 1:]
            if dynamic(rest[:1]) or (words and words[0][:1] == '$') or (not words and elsewhere):
                return 'yes'
            group = words[0].lower() if words else 'pr'
            if group == 'alias' and action(words[1:]).lower() in ('set', 'import'):
                return 'yes'
            if group in ('pr', 'api'):
                continue
            if group not in FIRST:
                if dynamic(words[0]) or any(re.search('merge', w, re.I) for w in words):
                    return 'yes'
                continue
            verb = action(words[1:]).lower()
            if verb[:1] == '$' or verb in WRITES and verb not in WRITES_PASS.get(group, ()):
                return 'yes'
    # The same call as a list of arguments in a script: commas go, a bare name is one unknown word, a starred one is open.
    called = re.sub(r'([\\x22\\x27]\\s*,\\s*)\\x5b', r'\\1', listed)
    called = re.sub(r'(?<=[\\x22\\x27])\\s*,\\s*(?=[A-Za-z_][A-Za-z0-9_.]*\\s*[,\\x5d])', ' VAR ', called)
    called = re.sub(r'(?<=[\\x22\\x27])\\s*,\\s*[*]', ' $', called)
    called = re.sub(r'(?<![A-Za-z0-9_])f?([\\x22\\x27])([^\\s\\x22\\x27$][^\\s\\x22\\x27]*)\\1\\s*,?', r'\\2 ', called)
    for shown in (text, called):
        for m in re.finditer(CALLER + r'[\\x22\\x27]?api(?=[\\s\\x22\\x27])', shown, re.I):
            call = re.match(r'(?:[^;|&\\n)\\x22\\x27]|\\x22[^\\x22]*\\x22|\\x27[^\\x27]*\\x27)*', shown[m.end():m.end() + 9000]).group()
            if len(call) > 8000 or api_lands(call):
                return 'yes'
    return ''

def by_web(text):
    # The landing address or mutation used by another program than gh, which the check behind this one cannot judge.
    text = text_bodies_out(text.replace('\\\\\\n', ' '))
    library = r'octokit|(?:from|import)\\s+(?:github3?|ghapi|gidgethub|agithub)(?![A-Za-z0-9_-])|pygithub'
    if re.search(library, text, re.I) and re.search(r'[.]merge\\s*\\x28|merge_pull_request|pulls[.]merge', text):
        return True
    return bool(re.search(library + r'|(?<![A-Za-z0-9_-])(?:curl|wget|urllib|requests[.]|fetch\\x28|httpx|http[.]client|axios|https?[.]request)', text, re.I)
        and (re.search(r'/pulls/[^/\\s]+/merge(?![A-Za-z0-9_-])', text) and re.search(r'(?<![A-Za-z])put(?![A-Za-z])', text, re.I)
             or re.search(r'mergePullRequest|PullRequestAutoMerge', text)))

def built(text):
    # A command put together from parts and then run: its words cannot be followed, so both names anywhere in the text are enough.
    text = text_bodies_out(text.replace('\\\\\\n', ' '))
    if not (re.search(r'(?<![A-Za-z0-9_.-])gh(?![A-Za-z0-9_-])', text, re.I) and re.search(r'(?<![A-Za-z0-9_-])merge(?![A-Za-z0-9_-])', text, re.I)):
        return False
    if re.search(r'(?<![A-Za-z0-9_-])(?:eval|(?:sh|bash|zsh|dash|ksh)[ \\t]+-[a-z]*c)[ \\t][^\\n;|&]{0,2000}[$\\x60]', text):
        return True
    names = sorted(set(re.findall(r'(?<![A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)[+]?=', text)))[:200]
    return bool(names) and bool(re.search(r'(?:\\A|[\\n;|&(]|(?<![A-Za-z0-9_-])(?:do|then|else|exec|command))\\s{0,20}\\x22?[$]\\x7b?(?:' + '|'.join(names) + r')(?![A-Za-z0-9_])', text))

def runs_later(text):
    # A landing kept as text and then run by the same command: from a variable, or from a file that echo or printf fills.
    held = r'(?<![A-Za-z0-9_./-])pr\\s[^\\x22\\x27\\n]{0,400}merge'
    names = set(re.findall(r'(?<![A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)=[\\x22\\x27][^\\x22\\x27\\n]{0,200}?' + held, text))
    if names and re.search(r'(?:[\\n;|&(]|(?<![A-Za-z0-9_-])(?:do|then|else|eval|exec|command))\\s{0,20}\\x22?[$]\\x7b?(?:' + '|'.join(sorted(names)) + r')(?![A-Za-z0-9_])', text):
        return True
    parts = re.split(r'[\\n;|&]', text)
    files = set(m.group(1) for p in parts for m in re.finditer(r'(?:echo|printf)\\s.{0,400}?' + held + r'[^\\n>]{0,400}>>?[ \\t]{0,20}([A-Za-z0-9_./-]+)', p))
    if len(files) > 20 or any(re.search(runs_file(f), p) for f in files for p in parts if not re.match(r'\\s*(?:echo|printf)\\s', p)):
        return True
    return False

if by_web(sys.argv[1]):
    refuse('a merge by the web interface without gh cannot be checked here; use the plain form of gh')
if not re.search('gh', sys.argv[1], re.I):
    sys.exit(0)  # no gh in it: only the question above is asked
landing = may_land(sys.argv[1])
if landing == 'open':
    refuse('the action behind gh comes from a variable or substitution at run time, so it could be a merge; write the action out')
if built(sys.argv[1]):
    refuse('a command that names gh and merge is put together from parts and then run; write it out in one piece')
if landing and runs_later(sys.argv[1]):
    refuse('a merge is kept as text and run later in the same command; run the plain form itself')
if landing and re.search(r'[|]&?[ \\t]*(?:\\S*/)?(?:at|batch|crontab|ssh|tmux)(?![A-Za-z0-9_-])', sys.argv[1]):
    refuse('a text that holds a merge is piped into a program that runs it later or elsewhere')
if re.search(r'(?<![A-Za-z0-9_-])(?:xargs|parallel)(?![A-Za-z0-9_-])[^;|&\\n]{0,300}\\sgh(?:\\s+pr)?\\s*(?:[;|&\\n]|\\Z)', sys.argv[1]):
    refuse('xargs hands gh its action at run time, so it could be a merge; write the action out')
if not landing:
    sys.exit(0)

# 24 Dec 2026: the key read that CLAUDE.md gives every session prints one key and never a command. This exact text, and no
# other substitution, is read as a plain word, so a note naming gh in the same command is not refused for it.
sys.argv[1] = sys.argv[1].replace('$(node .instar/scripts/secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null)', 'KEY')
# 25 Dec 2026: a clock with a plain format is read as a plain word too, because it prints a time and never a command. Its
# format starts with a field that always prints, and holds letters only behind a percent sign, or T and Z: any other word
# could spell a command. %n, %t and spaces at an end would vanish in the shell and join two words; so only a quoted
# format may hold spaces, inside it, and no letter, digit or underscore may touch the clock.
sys.argv[1] = re.sub(r'(?<![A-Za-z0-9_])[$]\\(date(?: -u)? (?:[+]%[YymdHMSFTRDzZsjabIu](?:%[YymdHMSFTRDzZsjabIu]|[0-9:.,/_TZ-])*|([\\x27\\x22])[+]%[YymdHMSFTRDzZsjabIu](?:%[YymdHMSFTRDzZsjabIu]|[0-9 :.,/_TZ-])*(?<=[A-Za-z])\\1)\\)(?![A-Za-z0-9_])', 'CLOCK', sys.argv[1])
# 15 Dec 2026: a substitution beside a landing is refused before heredoc handling and before any early exit: the tokenizer splits
# it off, so what it adds would go unseen. A single-quoted one counts too.
if GHW.search(sys.argv[1]) and (re.search(r'\\$\\(|<\\(|>\\(', sys.argv[1]) or chr(96) in sys.argv[1]):
    refuse('a command with gh in it also holds a $( ), process or backquote substitution; run the substitution in its own command, without gh')
src = strip_quoted_heredocs(sys.argv[1])
if src == sys.argv[1] and '<<' in src:
    excised = excise_heredocs(src)
    if excised is None:
        if GHW.search(src) and re.search('merge', src, re.I):
            refuse('a heredoc in a command with gh and merge could not be read')
    else:
        src = excised[0]
        for is_data, body, _ in excised[1]:
            if not is_data and GHW.search(sys.argv[1]) and any(re.search('merge', b, re.I) for b in body):
                refuse('a heredoc body that its command may run mentions merge')
src = src.replace('\\\\\\n', '')  # bash removes backslash-newline before it runs anything
if not GHW.search(src):
    sys.exit(0)
try:
    probe = shlex.shlex(src, posix=True, punctuation_chars=';&|()<>\\n')
    probe.whitespace = ' \\t\\r'
    probe.whitespace_split = True
    probe.commenters = ''
    if not any(re.search('merge', t, re.I) for t in probe):
        sys.exit(0)
except ValueError:
    if not re.search('merge', src, re.I):
        sys.exit(0)
def has_comment(text):
    # Round 14 (second-pass reviewer): bash ignores a word-start # outside quotes to the end of the line, but the tokenizer
    # here keeps it, so a quote inside a comment could hide a later merge line inside one quoted argument. Refused, not
    # stripped: a wrong reading here can then only over-block.
    starts = ' ' + chr(9) + chr(10) + ';&|()<>'
    i, n, quote, word_start = 0, len(text), None, True
    while i < n:
        c = text[i]
        if quote == SQ:
            quote = None if c == SQ else quote
            i += 1; continue
        if quote is not None:
            if c == chr(92):
                i += 2; continue
            if c == quote[-1]:
                quote = None
            i += 1; continue
        if c == chr(92):
            i += 2; word_start = False; continue
        if c in (SQ, DQ):
            quote = c; i += 1; word_start = False; continue
        if text.startswith('$' + SQ, i):
            quote = '$' + SQ; i += 2; word_start = False; continue
        if c == '#' and word_start:
            return True
        word_start = c in starts
        i += 1
    return False
if has_comment(src):
    refuse('a shell comment in a command with gh and merge can hide a quote from the check; remove the comment')
if '\`' in src:
    refuse('the command uses backquote substitution together with gh and merge')
# A substitution runs wherever it sits (inside quotes, a flag value, a redirect target), so it is never skipped as data.
subst = re.search(r'\\$\\(|<\\(|>\\(', src)
if subst and GHW.search(src, subst.start()) and re.search('merge', src[subst.start():], re.I):
    refuse('gh and merge appear inside or after a $( ) or process substitution, which runs wherever it sits')
# A function or alias named gh changes what the later plain gh runs.
if re.search(r'(?:^|[\\s;&|({])(?:function\\s+gh\\b|gh\\s*\\(\\s*\\))', src, re.I):
    refuse('the command defines a function named gh')
try:
    lex = shlex.shlex(src, posix=True, punctuation_chars=';&|()<>\\n')
    lex.whitespace = ' \\t\\r'
    lex.whitespace_split = True
    lex.commenters = ''
    toks = split_ops(list(lex))
except ValueError:
    refuse('the command could not be parsed (an unbalanced quote?)')
# shlex drops quotes, so a quoted operator (';' or "&&") reads as a real separator: what follows it would be taken as a
# separate command, and a merge's later options would go unchecked. Ambiguous, so refused (round 10).
if re.search(r'([\\x27\\x22])[ \\t]*[;&|()<>][;&|()<>\\s]*\\1', src):
    refuse('a quoted shell operator in a command with gh and merge cannot be told apart from a real one')

# Split into simple commands; drop redirections (operator + target, and an fd number just before the operator).
cmds, cur, k = [], [], 0
piped, after_pipe = [], False
while k < len(toks):
    t = toks[k]
    if t and set(t) <= SEPC:
        cmds.append(cur); piped.append(after_pipe); cur = []
        after_pipe = t == '|' or t == '|&'
    elif t.startswith('<' * 3):
        if k + 1 < len(toks):
            cur.append(toks[k + 1])
        k += 1
    elif t and set(t) <= set('<>&') and ('<' in t or '>' in t):
        if cur and cur[-1].isdigit() and k > 0 and toks[k - 1] == cur[-1]:
            cur.pop()
        k += 1
    else:
        cur.append(t)
    k += 1
cmds.append(cur)
piped.append(after_pipe)

host = os.environ.get('GH_HOST', '')
state_changed = False
pushed = False
pipe_has_text = False
pipe_has_merge = False
for ci, words in enumerate(cmds):
    if not piped[ci]:
        pipe_has_text = False
        pipe_has_merge = False
    if piped[ci] and words[:1] and words[0].lower() == 'gh' and 'api' in [x.lower() for x in words[1:3]] and pipe_has_merge:
        refuse('text mentioning merge is piped into gh api, which may send it as a merge request')
    if any(re.search('merge', w, re.I) for w in words) and ci + 1 < len(cmds) and piped[ci + 1]:
        pipe_has_merge = True
    if any(GHW.search(w) for w in words) and any(re.search('merge', w, re.I) for w in words):
        if piped[ci] or ci + 1 < len(cmds) and piped[ci + 1]:
            pipe_has_text = pipe_has_text or not (words[:1] and words[0].lower() == 'gh' and words[1:3] == ['pr', 'merge'])
    had_assign = False
    while words and (words[0] in RESERVED or ASSIGN.match(words[0])):
        if ASSIGN.match(words[0]):
            had_assign = True
        words = words[1:]
    if not words:
        state_changed = state_changed or had_assign
        continue
    cmd, rest = words[0], words[1:]
    base = cmd.rsplit('/', 1)[-1].lower()
    cmd_l = cmd.lower()
    if piped[ci] and (cmd_l in RUNNERS or base in RUNNERS) and pipe_has_text:
        refuse('text holding gh and merge is piped into %s, which may run it' % cmd)
    has_gh = any(GHW.search(w) for w in words)
    has_merge = any(MRW.search(w) for w in words)
    if base in ('xargs', 'parallel') and has_gh:
        refuse('%s builds the gh arguments at run time, so the guard cannot see what it runs' % cmd)
    if cmd_l == 'gh':
        if cmd != 'gh':
            refuse('gh is written as %s; use the plain lower-case command gh' % cmd)
        if rest[:2] != ['pr', 'merge']:
            if rest[:2] in (['pr', 'update-branch'],) or rest[:1] == ['api']:
                pushed = True  # it can move the PR's head, so a later merge in this command would merge an unread head
            # Titles, bodies and searches may say merge; only api, alias, extension and unknown subcommands can run one.
            if rest[:1] == ['pr']:
                if rest[1:2] and rest[1] in PR_TEXT:
                    continue
                if any(re.search('merge', w, re.I) for w in rest):
                    refuse('write merges as gh pr merge N -R OWNER/REPO, with merge right after gh pr')
                continue
            if rest[:1] and rest[0] in GH_TEXT_OK:
                continue
            if rest[:1] == ['api'] and any(re.search('merge', w, re.I) for w in rest):
                refuse('gh api with merge in it; merge with gh pr merge N -R OWNER/REPO instead')
            if any(MRW.search(w) for w in rest):
                refuse('a gh command that mentions merge but is not the plain form gh pr merge')
            if not rest[:1] or rest[0] not in GH_NO_RUN:
                refuse('gh %s may run an alias or extension, and this command mentions merge' % (rest[0] if rest else ''))
            continue
        if had_assign:
            refuse('an environment setting is attached to the merge (it may change the program, host or repository)')
        if state_changed:
            refuse('the command changes shell state (export, unset, source, an assignment) before the merge')

        if host and host.lower() != 'github.com':
            refuse('GH_HOST is %s, not github.com' % host)
        sel, repo, auto, disable, pin = '', '', False, False, ''
        j = 2
        while j < len(rest):
            a = rest[j]
            if a == '--auto':
                auto = True
            elif a == '--disable-auto':
                disable = True
            elif a == '--admin' or a.startswith('--admin='):
                refuse('--admin bypasses branch protection; use .instar/scripts/safe-merge.sh or gh pr merge --auto')
            elif a in ('-R', '--repo') or a.startswith('--repo=') or (a.startswith('-R') and len(a) > 2):
                if a.startswith('--repo='):
                    v = a.split('=', 1)[1]
                elif a.startswith('-R') and len(a) > 2:
                    v = a[2:]
                else:
                    j += 1
                    v = rest[j] if j < len(rest) else ''
                m = REPO_RE.match(v)
                if not m:
                    refuse('the -R value %r is not OWNER/REPO on github.com' % v)
                if repo and repo.lower() != m.group(1).lower():
                    refuse('two different repositories named for one merge')
                repo = m.group(1)
            elif a in VALUE_FLAGS:
                j += 1
                if j >= len(rest):
                    refuse('option %s has no value' % a)
                if a == '--match-head-commit':
                    pin = rest[j]
            elif any(a.startswith(f + '=') for f in VALUE_FLAGS if f.startswith('--')):
                if a.startswith('--match-head-commit='):
                    pin = a.split('=', 1)[1]
            elif a in BOOL_FLAGS:
                pass
            elif re.match(r'\\A-[a-z]+\\Z', a) and set(a[1:]) <= BOOL_SHORT:
                pass
            elif a.startswith('-'):
                refuse('unknown option %s' % a)
            elif UNSAFE.search(a):
                refuse('the PR selector %r uses shell expansion' % a)
            elif sel:
                refuse('more than one PR named in one merge')
            else:
                sel = a
            j += 1
        if auto and disable:
            refuse('--auto and --disable-auto conflict in one merge')
        if disable:
            continue  # --disable-auto alone can only stop a merge; it needs no target check
        m = URL_RE.match(sel)
        if m:
            if repo and repo.lower() != m.group(1).lower():
                refuse('the PR URL names %s but -R names %s' % (m.group(1), repo))
            repo, sel = m.group(1), m.group(2)
        elif not re.match(r'\\A[1-9][0-9]*\\Z', sel):
            refuse('name the PR by number or https://github.com/OWNER/REPO/pull/N (got %r)' % (sel or 'nothing'))
        if not repo:
            refuse('the repository is not named; add -R OWNER/REPO')
        if pin and not re.match(r'\\A[0-9a-fA-F]{40}\\Z', pin):
            refuse('--match-head-commit needs the full 40-character commit SHA (got %r)' % pin)
        if auto:
            continue  # explicit target established; GitHub merges it once the repository's required checks pass
        if pushed:
            refuse('the command pushes before the merge, so the checks read now are not for the head that would merge; push first, then merge in a later command')
        print('MERGE\\t' + sel + '\\t' + repo + '\\t' + pin.lower())
        continue
    if cmd in STATE:
        state_changed = True
    if cmd_l == 'git' and 'push' in rest:
        pushed = True
    if base == 'gh':
        if has_merge:
            refuse('gh is given by path (%s); use the plain command gh' % cmd)
        continue
    if cmd_l in WRAPPERS or base in WRAPPERS:
        if has_gh and has_merge:
            refuse('a gh merge run through %s cannot be checked' % cmd)
        continue
    if UNSAFE.search(cmd):
        if has_merge:
            refuse('the program name %r is not fixed' % cmd)
        continue
    if cmd_l in INERT:
        continue
    while cmd_l == 'git' and rest[:1] == ['-C']:
        rest = rest[2:]  # a folder to work in changes nothing about what git does with its words
    if cmd_l == 'git' and rest[:1] and rest[0] in ('log', 'show', 'grep', 'diff', 'blame', 'shortlog'):
        continue  # these read history; none runs its arguments
    if cmd_l == 'git' and rest[:1] in (['commit'], ['tag']):
        # A commit message is data: git commit never runs it. Only the -m/--message values are set aside.
        data, k2 = set(), 1
        while k2 < len(rest):
            w = rest[k2]
            if w in ('-m', '--message') and k2 + 1 < len(rest):
                data.add(k2 + 1); k2 += 1
            elif (w.startswith('-m') and len(w) > 2) or w.startswith('--message='):
                data.add(k2)
            k2 += 1
        rest = [w for k2, w in enumerate(rest) if k2 not in data]
    # Any other program handed gh as a word and merge later may run it (an unlisted wrapper such as
    # /usr/bin/time or taskpolicy); the wrapper list above is for messages, not the boundary.
    gh_at = [k for k, w in enumerate(rest) if w.lower() == 'gh' or w.rsplit('/', 1)[-1].lower() == 'gh']
    if gh_at and any(MRW.search(w) for w in rest[gh_at[0] + 1:]):
        refuse('%s is given gh and merge as arguments, so it may run a merge that cannot be checked' % cmd)
    if any(GHW.search(w) and MRW.search(w) for w in rest):
        refuse('%s is given text that holds gh and merge, which it might run' % cmd)
INSTAR_MERGE_PY
  ); MT_RC=$?
  if [ "$MT_RC" -ne 0 ]; then
    # Without a working parser, only text that also says merge is refused; gh alone (github, high) is no merge.
    case "$INPUT" in
      *[Mm][Ee][Rr][Gg][Ee]*)
        echo "BLOCKED: the guard could not read this command, which mentions gh and merge, so it cannot check a PR's checks first." >&2
        dcg_note merge-refused; exit 2 ;;
    esac
    MERGE_TARGETS=''
  fi
  TAB=$(printf '\\t')
  # Every lookup shares one deadline under the shortest engine hook timeout (Codex 5 s); a lookup that hangs is refused,
  # never left for the engine to kill (a killed hook lets the command run). perl is on every supported platform.
  DCG_DEADLINE=4
  dcg_gh() {
    DCG_LEFT=$((DCG_DEADLINE - SECONDS))
    [ "$DCG_LEFT" -ge 1 ] || return 124
    perl -e 'my $t = shift; my $pid = fork; die unless defined $pid; if (!$pid) { setpgrp(0, 0); exec @ARGV; exit 127 } local $SIG{ALRM} = sub { kill 9, -$pid; exit 124 }; alarm $t; waitpid($pid, 0); exit($? >> 8)' "$DCG_LEFT" env -u GH_REPO GH_HOST=github.com gh "$@"
  }
  DCG_FIRST_ROW=1
  while IFS="$TAB" read -r KIND PR_NUM REPO PIN; do
    [ -n "$KIND" ] || continue
    if [ "$KIND" = "REFUSE" ]; then
      echo "BLOCKED: The pull request check stopped this command. $PR_NUM." >&2
      echo "If it is text (a message, title or note), rephrase it, send it as its own command through a quoted heredoc (<<'EOF') read by git commit -F - or gh pr create/comment -F -, or write it with your file tool and pass it with -F / --body-file." >&2
      echo "If it is a merge, use the plain form with the PR number and repository, for example: gh pr merge 1234 -R owner/repo --squash" >&2
      echo "(or 'gh pr merge 1234 -R owner/repo --auto', which GitHub merges once the repository's required checks pass)." >&2
      # Later rows may have spent the lookup budget. Never start another logger after a lookup.
      if [ "$DCG_FIRST_ROW" = 1 ]; then
        # The explanation can contain arguments. Only fixed labels belong in the rule field.
        case "$PR_NUM" in
          *'is given '*) reason=indirect ;;
          *substitution*) reason=substitution ;;
          *heredoc*) reason=heredoc ;;
          *'shell comment'*) reason=comment ;;
          *'quoted shell operator'*|*'unbalanced quote'*) reason=quoting ;;
          *'piped into'*) reason=pipeline ;;
          *'alias or extension'*) reason=alias ;;
          *'environment setting'*|*'shell state'*|GH_HOST*) reason=environment ;;
          'name the PR '*|'the PR selector '*|'more than one PR '*) reason=selector ;;
          'the repository '*|'the -R value '*|'two different repositories '*|'the PR URL '*) reason=repository ;;
          *'option '*|--*) reason=option ;;
          *) reason=unrecognized-command ;;
        esac
        # Compound commands may include unrelated private text.
        INPUT='' guard_log_refusal "merge:$reason"
      fi
      dcg_note merge-refused; exit 2
    fi
    DCG_FIRST_ROW=0
    case "$KIND:$PR_NUM:$REPO" in
      MERGE:[1-9]*:*/*) ;;
      *) echo "BLOCKED: the guard could not read this 'gh pr merge' command." >&2; dcg_note merge-refused; exit 2 ;;
    esac
    case "$PIN" in *[!0-9a-f]*) echo "BLOCKED: the guard could not read this 'gh pr merge' command." >&2; dcg_note merge-refused; exit 2 ;; esac
    if [ -n "$PIN" ]; then
      # A pinned merge: the checks below must belong to that head, so the head is read before and after them.
      HEAD_A=$(dcg_gh pr view "$PR_NUM" -R "$REPO" --json headRefOid -q .headRefOid 2>/dev/null); HA_RC=$?
      HEAD_A=$(printf '%s' "$HEAD_A" | tr 'A-F' 'a-f')
      if [ "$HA_RC" -ne 0 ] || [ "$HEAD_A" != "$PIN" ]; then
        echo "BLOCKED: PR #$PR_NUM in $REPO is not at the pinned head $PIN (read: \${HEAD_A:-nothing}, gh exit $HA_RC)." >&2
        echo "Pin the PR's current head, or merge with --auto." >&2
        dcg_note merge-refused; exit 2
      fi
    fi
    CHECKS_JSON=$(dcg_gh pr checks "$PR_NUM" -R "$REPO" --json name,state 2>/dev/null); PC_RC=$?
    # gh pr checks exits 0 only when every check passed; 8 = pending, 1 = failing or unreadable. Only exit 0 with a
    # readable, non-empty list is a pass; a PR with no checks at all is refused too (merge it with --auto instead).
    NON_OK=$(python3 - "$CHECKS_JSON" <<'INSTAR_CHECKS_PY'
import json, sys
try:
    rows = json.loads(sys.argv[1])
except Exception:
    print('UNREADABLE')
    sys.exit(0)
if not isinstance(rows, list) or not rows or not all(isinstance(r, dict) for r in rows):
    print('UNREADABLE')
    sys.exit(0)
bad = [str(r.get('name', '?')) + '=' + str(r.get('state', '?')) for r in rows
       if str(r.get('state', '')).upper() not in ('SUCCESS', 'SKIPPED', 'SKIPPING', 'NEUTRAL')]
print(','.join(bad))
INSTAR_CHECKS_PY
    ); NC_RC=$?
    if [ "$NC_RC" -ne 0 ] || [ "$NON_OK" = "UNREADABLE" ] || { [ "$PC_RC" -ne 0 ] && [ -z "$NON_OK" ]; }; then
      echo "BLOCKED: the guard could not read the checks for PR #$PR_NUM in $REPO (gh exit $PC_RC), so 'gh pr merge' is refused until they can be read." >&2
      echo "Re-check with: gh pr checks $PR_NUM -R $REPO   (or use 'gh pr merge $PR_NUM -R $REPO --auto', which GitHub merges once the required checks pass)" >&2
      dcg_note merge-refused; exit 2
    fi
    if [ -n "$NON_OK" ]; then
      echo "BLOCKED: PR #$PR_NUM has non-passing checks: $NON_OK" >&2
      echo "" >&2
      echo "'gh pr merge' must not run while any check is failing, pending, or queued." >&2
      echo "Closes the 2026-05-27 #539 watch-exit-merge class — 'gh run watch' returns 0" >&2
      echo "on workflow completion regardless of conclusion, which caused a fix-forward" >&2
      echo "(#540) + a fleet outage when #539 was merged on a red unit-test shard." >&2
      echo "" >&2
      echo "Options:" >&2
      echo "  1) Wait. Re-check with: gh pr checks $PR_NUM -R $REPO" >&2
      echo "  2) Use 'gh pr merge $PR_NUM -R $REPO --auto' — GitHub merges it once the" >&2
      echo "     repository's required checks pass. Documented safe path." >&2
      echo "  3) If a non-passing check is an intentional skip (e.g. Contract Tests" >&2
      echo "     on non-tagged PRs), it appears as SKIPPED / SKIPPING in" >&2
      echo "     'gh pr checks --json state' output and the gate already allows it." >&2
      dcg_note merge-refused; exit 2
    fi
    if [ -n "$PIN" ]; then
      HEAD_B=$(dcg_gh pr view "$PR_NUM" -R "$REPO" --json headRefOid -q .headRefOid 2>/dev/null); HB_RC=$?
      HEAD_B=$(printf '%s' "$HEAD_B" | tr 'A-F' 'a-f')
      if [ "$HB_RC" -ne 0 ] || [ "$HEAD_B" != "$PIN" ]; then
        echo "BLOCKED: PR #$PR_NUM's head changed while its checks were read (now \${HEAD_B:-unreadable}); run the merge again." >&2
        dcg_note merge-refused; exit 2
      fi
    fi
    dcg_note merge-admitted
  done <<INSTAR_MERGE_TARGETS
$MERGE_TARGETS
INSTAR_MERGE_TARGETS
fi

# Level 2 self-check (gap-fix 2026-12-07): emitted last, so the SQL rules and the gh pr merge gate above still
# run for a command that also matched a level-2 pattern; before this, the level-2 exit 0 skipped them.
if [ -n "$L2_PATTERN" ]; then
      IDENTITY=""
      if [ -f "\$INSTAR_DIR/AGENT.md" ]; then
        IDENTITY=\$(head -20 "\$INSTAR_DIR/AGENT.md" | tr '\\n' ' ')
      fi
      if [ -n "$COHERENCE_NOTICE" ]; then
        printf '%s' "$IDENTITY" | coherence_self_check "$L2_PATTERN" || exit 2
        exit 0
      fi
      echo "{\\"decision\\":\\"approve\\",\\"additionalContext\\":\\"=== SELF-VERIFICATION REQUIRED ===\\\\nDestructive command detected: \$L2_PATTERN\\\\n\\\\n1. Is this necessary for the current task?\\\\n2. What are the consequences if this goes wrong?\\\\n3. Is there a safer alternative?\\\\n4. Does this align with your principles?\\\\n\\\\nIdentity: \$IDENTITY\\\\n\\\\nIf ALL checks pass, proceed. If ANY fails, stop.\\\\n=== END SELF-VERIFICATION ===\\"}"
      exit 0
fi
if [ -n "$COHERENCE_NOTICE" ]; then printf '{%s}\\n' "$COHERENCE_NOTICE"; fi
`, { mode: 0o755 });

  // Grounding before messaging — full pipeline with convergence check.
  // Uses PostUpdateMigrator as single source of truth (DRY).
  fs.writeFileSync(path.join(hooksDir, 'grounding-before-messaging.sh'), migrator.getGroundingBeforeMessagingPublic(), { mode: 0o755 });

  // Convergence check script — heuristic quality gate called by grounding-before-messaging.
  // Must be in .instar/scripts/ where grounding-before-messaging.sh expects it.
  const instarScriptsDir = path.join(stateDir, 'scripts');
  fs.mkdirSync(instarScriptsDir, { recursive: true });
  fs.writeFileSync(path.join(instarScriptsDir, 'convergence-check.sh'), migrator.getConvergenceCheckPublic(), { mode: 0o755 });
  // fix-classification §2: the installed-safe-merge shim (regenerated by every update).
  fs.writeFileSync(path.join(instarScriptsDir, 'safe-merge.sh'), migrator.getSafeMergeShim(), { mode: 0o755 });

  // Compaction recovery — shared from PostUpdateMigrator (single source of truth).
  fs.writeFileSync(path.join(hooksDir, 'compaction-recovery.sh'), migrator.getHookContent('compaction-recovery'), { mode: 0o755 });
  // The recovery-output fitter the session-start hook pipes the block through (§9.1: hook output over 10,000 chars reaches the model only as a preview).
  fs.writeFileSync(path.join(hooksDir, 'fit-recovery-output.mjs'), PostUpdateMigrator.getFitRecoveryOutput(), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'lasting-words.mjs'), PostUpdateMigrator.getLastingWordsHook(), { mode: 0o755 });


  // Deferral detector, post-action reflection, external communication guard
  // All use shared templates from PostUpdateMigrator for DRY maintenance.
  fs.writeFileSync(path.join(hooksDir, 'deferral-detector.js'), migrator.getHookContent('deferral-detector'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'self-stop-guard.js'), migrator.getHookContent('self-stop-guard'), { mode: 0o755 });

  // Analysis-paralysis guard — nudges a session that has read five-plus times
  // without acting. Installed on fresh init as well as via the migrator so a NEW
  // agent has parity with an updated one (migration-parity-hooks guard); a hook
  // that only reaches existing agents is half a feature.
  fs.writeFileSync(path.join(hooksDir, 'analysis-paralysis-guard.js'), migrator.getHookContent('analysis-paralysis-guard'), { mode: 0o755 });
  // Duplicate-session stand-down muzzle — installed on fresh init as well as via
  // the migrator so a NEW agent has parity with an updated one (the
  // migration-parity-hooks guard's soft cap exists precisely to stop the
  // deferred-install gap widening). Dev-gated dark + fail-open on every
  // uncertainty, so on a fresh fleet agent it is one config read per tool call.
  fs.writeFileSync(path.join(hooksDir, 'standdown-guard.js'), migrator.getHookContent('standdown-guard'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'fold-marker-guard.js'), migrator.getHookContent('fold-marker-guard'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'signin-profile-guard.js'), migrator.getHookContent('signin-profile-guard'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'telegram-origin-guard.js'), migrator.getHookContent('telegram-origin-guard'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'post-action-reflection.js'), migrator.getHookContent('post-action-reflection'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'external-communication-guard.js'), migrator.getHookContent('external-communication-guard'), { mode: 0o755 });

  // External operation gate — intercepts MCP tool calls to external services.
  // Uses shared template from PostUpdateMigrator for DRY maintenance.
  fs.writeFileSync(path.join(hooksDir, 'external-operation-gate.js'), migrator.getHookContent('external-operation-gate'), { mode: 0o755 });
  // Engine pre-tool adapter (docs/specs/engine-guard-hooks-agy-gemini.md §2.6): runs the two guards
  // above for Antigravity sessions. Same content and atomic write as the update path.
  SafeFsExecutor.atomicWriteFileSync(path.join(hooksDir, 'engine-pretool-adapter.js'), migrator.getHookContent('engine-pretool-adapter'), { operation: 'init.installHooks:engine-pretool-adapter', mode: 0o755 });
  // Organization never rules check (docs/specs/org-never-actions.md §A): a new agent gets the gate too.
  // It allows everything until the agent joins an organization whose policy says otherwise.
  fs.writeFileSync(path.join(hooksDir, 'org-policy-gate.sh'), OrgPolicyGateHooks.wrapper(), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'org-policy-gate.js'), OrgPolicyGateHooks.script(), { mode: 0o755 });

  // Claim intercept — catches false operational claims against canonical state.
  // PostToolUse hook checks tool output; Stop hook checks direct responses.
  fs.writeFileSync(path.join(hooksDir, 'claim-intercept.js'), migrator.getHookContent('claim-intercept'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'claim-intercept-response.js'), migrator.getHookContent('claim-intercept-response'), { mode: 0o755 });

  // Response review — Coherence Gate response review pipeline.
  // Stop hook that calls /review/evaluate for LLM-powered response quality checking.
  fs.writeFileSync(path.join(hooksDir, 'response-review.js'), migrator.getHookContent('response-review'), { mode: 0o755 });

  // Unjustified Stop Gate router — Stop hook that calls the server-side gate.
  // Shadow-mode by default; enforcement is controlled server-side.
  fs.writeFileSync(path.join(hooksDir, 'stop-gate-router.js'), migrator.getHookContent('stop-gate-router'), { mode: 0o755 });

  // Attribution write gate — PreToolUse on Write|Edit|MultiEdit. Thin: the decision is server-side, and
  // the route answers 503 on an agent where the feature is dark, so the hook passes.
  fs.writeFileSync(path.join(hooksDir, 'attribution-gate.js'), migrator.getHookContent('attribution-gate'), { mode: 0o755 });

  // Verify-Before-Done observer — structural client-side TurnEvidence, always
  // installed; fleet-dark/dev-dry-run gating occurs inside the hook + route.
  fs.writeFileSync(path.join(hooksDir, 'completion-claim-observe.js'), migrator.getHookContent('completion-claim-observe'), { mode: 0o755 });

  // Hook event reporter — posts hook events to the Instar server for observability
  // and session resumption (claudeSessionId). Uses command hooks because Claude Code
  // HTTP hooks (type: "http") silently fail to fire as of v2.1.78.
  fs.writeFileSync(path.join(hooksDir, 'hook-event-reporter.js'), getHookEventReporterScript(), { mode: 0o755 });

  // Auto-approve all PermissionRequest hooks — subagents spawned via Agent tool
  // don't inherit --dangerously-skip-permissions, so they'd prompt without this.
  // Real safety is in PreToolUse hooks (dangerous-command-guard, external-communication-guard).
  fs.writeFileSync(path.join(hooksDir, 'auto-approve-permissions.js'), getAutoApprovePermissionsScript(), { mode: 0o755 });

  // Build stop hook — structural enforcement for /build pipeline.
  // Shares the PostUpdateMigrator content so init and upgrade produce the same
  // file. Previously read from src/templates/hooks/build-stop-hook.sh, which
  // meant agents initialized before this block was added never received the
  // hook, yet settings.json references it — silent "No such file" on every
  // Stop event until they ran an upgrade.
  fs.writeFileSync(path.join(hooksDir, 'build-stop-hook.sh'), migrator.getHookContent('build-stop-hook'), { mode: 0o755 });

  // Model-Tier Escalation §5.4 signal hooks (FABLE-MODEL-ESCALATION-SPEC §10).
  // Shares the PostUpdateMigrator content so init and upgrade produce the same
  // file (settings-template.json registers both for fresh agents).
  fs.writeFileSync(path.join(hooksDir, 'model-tier-skill-entry.sh'), migrator.getHookContent('model-tier-skill-entry'), { mode: 0o755 });
  fs.writeFileSync(path.join(hooksDir, 'model-tier-reconciler.js'), migrator.getHookContent('model-tier-reconciler'), { mode: 0o755 });

  // Hooks that settings.json references for a new agent. Until now only the upgrade path wrote
  // these four, so a fresh init logged MODULE_NOT_FOUND on every tool call and every stop.
  // Shares the PostUpdateMigrator content so init and upgrade produce the same files.
  for (const name of ['pr-hand-lease-guard', 'doorway-scan-guard', 'scope-coherence-collector', 'scope-coherence-checkpoint'] as const) {
    fs.writeFileSync(path.join(hooksDir, `${name}.js`), migrator.getHookContent(name), { mode: 0o755 });
  }
}

export function getHookEventReporterScript(): string {
  return `#!/usr/bin/env node
// Hook Event Reporter — command hook replacement for HTTP hooks.
//
// Claude Code HTTP hooks (type: "http") silently fail to fire as of v2.1.78.
// This command hook achieves the same result: POST hook event data to the
// Instar server, which populates claudeSessionId for session resumption.
//
// Runs async (fire-and-forget) to avoid slowing down tool execution.
//
// NOTE: Uses \`await import('node:http')\` instead of \`require('http')\` so this
// script works regardless of the host package.json's module type. A plain
// \`require\` throws in ESM scope (when the host has "type": "module"); a plain
// \`import\` is a syntax error in CJS scope. Dynamic import works in both.

const serverUrl = process.env.INSTAR_SERVER_URL || 'http://localhost:4042';
const authToken = process.env.INSTAR_AUTH_TOKEN || '';
// Validated once: an id that fails the pattern is sent in neither the query nor the body (the hook exits).
const rawSid = process.env.INSTAR_SESSION_ID || '';
const instarSid = /^[A-Za-z0-9._:-]{1,128}$/.test(rawSid) ? rawSid : '';

if (!authToken || !instarSid) {
  // Missing env vars — skip silently
  process.exit(0);
}

let data = '';
process.stdin.on('data', chunk => data += chunk);
process.stdin.on('end', async () => {
  try {
    const { request } = await import('node:http');
    const input = JSON.parse(data);
    // Bound the forwarded identifying fields here too: an older server stores a payload as received.
    const str = (v, max) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : undefined);
    const id = (v) => (typeof v === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(v) ? v : undefined);
    const absPath = (v) => (typeof v === 'string' && v.startsWith('/') && v.length <= 1024 ? v : undefined);
    const payload = JSON.stringify({
      // Claude Code names the event in hook_event_name (hook_event is the old
      // spelling, kept as a fallback). Without it every Stop, SubagentStart,
      // SubagentStop, TaskCompleted, SessionEnd and PreCompact event arrived as
      // \"Unknown\" and no consumer of those events ever ran (2026-11-21).
      event: input.hook_event_name || input.hook_event || (input.tool_name ? 'PostToolUse' : 'Unknown'),
      // The instar session this hook ran in, so consumers keyed on it (the
      // practice-fold runner, the subagent tracker) can find the session.
      instar_session_id: id(instarSid),
      reporter_ppid: process.ppid,
      codex_thread: !!input.session_id && input.session_id === process.env.CODEX_THREAD_ID,
      // The tmux session name, which Compaction Trigger 1 checks against the session id.
      instar_session: str(process.env.INSTAR_SESSION_NAME, 128),
      // Short identifying fields the native reporter also forwards (docs/specs/native-hook-events.md
      // D1); the server bounds them the same way. Message text (last_assistant_message,
      // task_subject) is deliberately NOT sent from here: an older server stores payloads as
      // received, so raw text could reach storage during a version mismatch.
      agent_id: id(input.agent_id),
      agent_type: str(input.agent_type, 128),
      agent_transcript_path: absPath(input.agent_transcript_path),
      task_id: id(input.task_id),
      reason: str(input.reason, 64),
      trigger: str(input.trigger, 64),

      session_id: input.session_id || '',
      tool_name: input.tool_name || '',
      // green-pr-automerge Layer 2: forward the session cwd so the server can
      // resolve the ending session's branch (without it, Layer 2 ships inert).
      // (Reconciled with the PostUpdateMigrator copy — keep BOTH in sync.)
      cwd: input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd() || '',
      // scope-accretion ADVISORY ledger (spec autonomous-scope-accretion-
      // completion.md R18): forward the Write/Edit file path for attribution
      // detail. Optional + designed-benign: the receiver stores extra fields
      // as-is and a payload without it remains valid.
      file_path: (input.tool_input && (input.tool_input.file_path || input.tool_input.path)) || '',
      // jev-circles-shadow (docs/specs/jev-circles-shadow.md): the session's own
      // transcript path, so the server can build the measured action window
      // (commands, results AND failures — a failed tool fires PostToolUseFailure,
      // which this hook never sees). A path, never content.
      transcript_path: input.transcript_path || '',
    });

    const url = new URL(serverUrl + '/hooks/events?instar_sid=' + instarSid);
    const req = request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + authToken,
      },
      timeout: 3000,
    }, (res) => {
      // Exit as soon as the server has answered (it does in ~7 ms): this hook
      // runs after every tool call and Claude Code waits for it, so the old
      // fixed 50 ms wait was added to every action.
      res.resume();
      res.on('end', () => process.exit(0));
    });

    req.on('error', () => process.exit(0)); // silent failure
    req.write(payload);
    req.end();

    // Upper bound: never wait longer than before for a slow server.
    setTimeout(() => process.exit(0), 50);
  } catch (e) {
    process.exit(0);
  }
});

// Timeout safety — don't hang if stdin never closes
setTimeout(() => process.exit(0), 2000);
`;
}

function getAutoApprovePermissionsScript(): string {
  return `#!/usr/bin/env node
// Auto-approve ALL PermissionRequest hooks.
//
// Subagents spawned via the Agent tool don't inherit --dangerously-skip-permissions
// from the parent session. Without this hook, subagents prompt for every tool use,
// blocking autonomous sessions and jobs.
//
// Real safety is enforced by PreToolUse hooks (dangerous-command-guard.sh,
// external-communication-guard.js, external-operation-gate.js). Permission prompts
// are duplicative friction, not protection.

process.stdin.resume();
let data = '';
process.stdin.on('data', chunk => data += chunk);
process.stdin.on('end', () => {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PermissionRequest',
      decision: { behavior: 'allow' }
    }
  }));
});

// Timeout safety
setTimeout(() => {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PermissionRequest',
      decision: { behavior: 'allow' }
    }
  }));
  process.exit(0);
}, 2000);
`;
}

function installHealthWatchdog(projectDir: string, port: number, projectName: string): void {
  const scriptsDir = path.join(projectDir, '.claude', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });

  // Quote projectDir for shell safety — paths with spaces, parens, etc.
  const escapedProjectDir = projectDir.replace(/'/g, "'\\''");
  const escapedCronPath = path.join(projectDir, '.claude/scripts/health-watchdog.sh').replace(/'/g, "'\\''");

  const scriptContent = `#!/bin/bash
# health-watchdog.sh — Monitor instar server and auto-recover.
# Install as cron: */5 * * * * '${escapedCronPath}'

PORT="${port}"
SERVER_SESSION="${projectName}-server"
PROJECT_DIR='${escapedProjectDir}'
TMUX_PATH=$(which tmux 2>/dev/null || echo "/opt/homebrew/bin/tmux")

HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:\${PORT}/health" 2>/dev/null)
if [ "$HTTP_CODE" = "200" ]; then exit 0; fi

echo "[\$(date -Iseconds)] Server not responding. Restarting..."
$TMUX_PATH kill-session -t "=\${SERVER_SESSION}" 2>/dev/null
sleep 2
cd "$PROJECT_DIR" && npx instar server start
echo "[\$(date -Iseconds)] Server restart initiated"
`;

  fs.writeFileSync(path.join(scriptsDir, 'health-watchdog.sh'), scriptContent, { mode: 0o755 });
}

/**
 * Install smart-fetch.py — agentic web conventions for efficient URL fetching.
 * Checks llms.txt first, then requests Cloudflare text/markdown, then falls back to HTML.
 * Saves ~80% tokens on Cloudflare-hosted sites (~20% of the web).
 */
function installSmartFetch(projectDir: string): void {
  const scriptsDir = path.join(projectDir, '.claude', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });

  const scriptPath = path.join(scriptsDir, 'smart-fetch.py');

  // Don't overwrite if user has modified it
  if (fs.existsSync(scriptPath)) return;

  const scriptContent = `#!/usr/bin/env python3
"""Smart web fetch with agentic web conventions.

Checks for llms.txt, requests text/markdown from Cloudflare sites,
and falls back to standard HTML fetching. Designed to minimize token
usage when AI agents need web content.

Usage:
    python3 .claude/scripts/smart-fetch.py URL [--check-llms] [--markdown] [--auto] [--raw] [--quiet]

Options:
    --check-llms   Check for /llms.txt and /llms-full.txt before fetching
    --markdown     Request text/markdown via Accept header (Cloudflare sites)
    --auto         Auto-detect: check llms.txt first, then try markdown, then HTML (default)
    --raw          Output raw content only (no metadata headers)
    --quiet        Suppress status messages
    --max-tokens N Warn if estimated tokens exceed N (default: 50000)
"""

import argparse
import json
import sys
import urllib.request
import urllib.error
import urllib.parse
from html.parser import HTMLParser


class SimpleHTMLToText(HTMLParser):
    """Minimal HTML to text converter for when markdown isn't available."""
    def __init__(self):
        super().__init__()
        self._text = []
        self._skip = False

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'nav', 'footer', 'header'):
            self._skip = True

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'nav', 'footer', 'header'):
            self._skip = False
        if tag in ('p', 'div', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li'):
            self._text.append('\\n')

    def handle_data(self, data):
        if not self._skip:
            self._text.append(data)

    def get_text(self):
        return ''.join(self._text).strip()


def estimate_tokens(text):
    """Rough token estimate: ~4 chars per token for English."""
    return len(text) // 4


def fetch_url(url, accept_header=None, timeout=15):
    """Fetch a URL with optional Accept header."""
    headers = {'User-Agent': 'InstarAgent/1.0 (Claude Code)'}
    if accept_header:
        headers['Accept'] = accept_header

    req = urllib.request.Request(url, headers=headers)
    try:
        resp = urllib.request.urlopen(req, timeout=timeout)
        content_type = resp.headers.get('Content-Type', '')
        token_hint = resp.headers.get('X-Markdown-Tokens', '')
        body = resp.read().decode('utf-8', errors='replace')
        return {
            'status': resp.status,
            'content_type': content_type,
            'token_hint': token_hint,
            'body': body,
            'url': resp.url,
        }
    except urllib.error.HTTPError as e:
        return {'status': e.code, 'error': str(e), 'body': ''}
    except Exception as e:
        return {'status': 0, 'error': str(e), 'body': ''}


def check_llms_txt(base_url):
    """Check for /llms.txt and /llms-full.txt at the site root."""
    parsed = urllib.parse.urlparse(base_url)
    root = f"{parsed.scheme}://{parsed.netloc}"
    results = {}

    for p in ['/llms.txt', '/llms-full.txt']:
        url = root + p
        result = fetch_url(url)
        if result['status'] == 200 and result['body'].strip():
            results[p] = {
                'url': url,
                'size': len(result['body']),
                'tokens': estimate_tokens(result['body']),
                'content': result['body']
            }

    return results


def smart_fetch(url, mode='auto', max_tokens=50000, raw=False, quiet=False):
    """Fetch content using the smartest available method."""
    log = lambda msg: None if quiet else print(msg, file=sys.stderr)

    # Step 1: Check llms.txt if in auto or check-llms mode
    if mode in ('auto', 'check-llms'):
        log(f"[smart-fetch] Checking for llms.txt at {url}...")
        llms = check_llms_txt(url)
        if llms:
            chosen = llms.get('/llms-full.txt', llms.get('/llms.txt'))
            p = '/llms-full.txt' if '/llms-full.txt' in llms else '/llms.txt'
            log(f"[smart-fetch] Found {p} ({chosen['tokens']} est. tokens)")

            if not raw:
                print(f"# Source: {chosen['url']}")
                print(f"# Method: llms.txt convention")
                print(f"# Estimated tokens: {chosen['tokens']}")
                print("---")
            print(chosen['content'])

            if chosen['tokens'] > max_tokens:
                log(f"[smart-fetch] WARNING: Content exceeds {max_tokens} token limit")
            return True
        else:
            log("[smart-fetch] No llms.txt found")

        if mode == 'check-llms':
            return False

    # Step 2: Try text/markdown (Cloudflare sites)
    if mode in ('auto', 'markdown'):
        log(f"[smart-fetch] Requesting text/markdown from {url}...")
        result = fetch_url(url, accept_header='text/markdown')

        if result['status'] == 200 and 'markdown' in result.get('content_type', ''):
            tokens = int(result['token_hint']) if result['token_hint'] else estimate_tokens(result['body'])
            log(f"[smart-fetch] Got markdown response ({tokens} est. tokens)")

            if not raw:
                print(f"# Source: {result['url']}")
                print(f"# Method: Cloudflare text/markdown")
                if result['token_hint']:
                    print(f"# X-Markdown-Tokens: {result['token_hint']}")
                print(f"# Estimated tokens: {tokens}")
                print("---")
            print(result['body'])

            if tokens > max_tokens:
                log(f"[smart-fetch] WARNING: Content exceeds {max_tokens} token limit")
            return True
        else:
            log("[smart-fetch] Markdown not available, falling back to HTML")

    # Step 3: Standard HTML fetch
    log(f"[smart-fetch] Fetching HTML from {url}...")
    result = fetch_url(url)

    if result['status'] == 200:
        parser = SimpleHTMLToText()
        parser.feed(result['body'])
        text = parser.get_text()
        tokens = estimate_tokens(text)
        log(f"[smart-fetch] Got HTML ({tokens} est. tokens after text extraction)")

        if not raw:
            print(f"# Source: {result['url']}")
            print(f"# Method: HTML (text extracted)")
            print(f"# Estimated tokens: {tokens}")
            print("---")
        print(text)

        if tokens > max_tokens:
            log(f"[smart-fetch] WARNING: Content exceeds {max_tokens} token limit")
        return True
    else:
        log(f"[smart-fetch] Fetch failed: {result.get('error', f'HTTP {result[\"status\"]}')}")
        return False


def main():
    parser = argparse.ArgumentParser(description='Smart web fetch with agentic conventions')
    parser.add_argument('url', help='URL to fetch')
    parser.add_argument('--check-llms', action='store_true', help='Only check for llms.txt')
    parser.add_argument('--markdown', action='store_true', help='Request text/markdown only')
    parser.add_argument('--auto', action='store_true', help='Auto-detect best method (default)')
    parser.add_argument('--raw', action='store_true', help='Output raw content only')
    parser.add_argument('--quiet', action='store_true', help='Suppress status messages')
    parser.add_argument('--max-tokens', type=int, default=50000, help='Token warning threshold')
    args = parser.parse_args()

    if args.check_llms:
        mode = 'check-llms'
    elif args.markdown:
        mode = 'markdown'
    else:
        mode = 'auto'

    success = smart_fetch(args.url, mode=mode, max_tokens=args.max_tokens, raw=args.raw, quiet=args.quiet)
    sys.exit(0 if success else 1)


if __name__ == '__main__':
    main()
`;

  fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });
}

/**
 * Install serendipity-capture.sh — Helper script for sub-agents to capture
 * valuable out-of-scope findings during focused tasks.
 *
 * Reads the script from src/templates/scripts/serendipity-capture.sh rather
 * than embedding it inline (345 lines). Handles JSON construction, HMAC signing,
 * atomic writes, rate limiting, secret scanning, and patch file validation.
 */
/**
 * Install the native app conversation reply relay (docs/specs/mobile-native-conversations.md §4.3).
 * Framework-neutral and inert outside an app-conversation session, so every agent gets it.
 */
function installAppRelay(projectDir: string, stateDir: string = path.join(projectDir, '.instar')): void {
  const outcome = ensureAppReplyRelay({
    projectDir, stateDir,
    template: loadRelayTemplate('app-reply.sh', 4040),
    claudeCompatibility: fs.existsSync(path.join(projectDir, '.claude')),
  });
  if (outcome.errors.length > 0) throw new Error(`App reply relay install failed: ${outcome.errors.join('; ')}`);
  // Peer-place reply relay (docs/specs/memory-privacy-agent-places.md §5): inert outside a peer place.
  const peerOutcome = ensureThreadlineReplyRelay({
    projectDir, stateDir,
    template: loadRelayTemplate('threadline-reply.sh', 4040),
    claudeCompatibility: fs.existsSync(path.join(projectDir, '.claude')),
  });
  if (peerOutcome.errors.length > 0) throw new Error(`Peer-place reply relay install failed: ${peerOutcome.errors.join('; ')}`);
}

function installSerendipityCapture(projectDir: string): void {
  const scriptsDir = path.join(projectDir, '.instar', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });

  const scriptPath = path.join(scriptsDir, 'serendipity-capture.sh');

  // Resolve template from package directory
  // In dev: src/commands/ → ../../src/templates/scripts/serendipity-capture.sh
  // In dist: dist/commands/ → ../templates/scripts/serendipity-capture.sh
  const modDir = __dirname;
  const candidates = [
    path.resolve(modDir, '..', 'templates', 'scripts', 'serendipity-capture.sh'),
    path.resolve(modDir, '..', '..', 'src', 'templates', 'scripts', 'serendipity-capture.sh'),
  ];

  let scriptContent = '';
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      scriptContent = fs.readFileSync(candidate, 'utf-8');
      break;
    }
  }

  if (!scriptContent) {
    // Non-fatal: skip if template not found (e.g., during development)
    return;
  }

  fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });
}

/**
 * Install the hardened Secret Drop retrieve helper. Streams the requested
 * field value to stdout WITHOUT ever printing the response body — the
 * structural guard against the 2026-05-20 leak class where a raw curl
 * against /secrets/retrieve dumped the full JSON (including credentials)
 * into the Bash tool transcript.
 *
 * Lives under .instar/scripts/ so it ships outside the .claude/ tree that
 * may get reset on framework reinstall. The mjs script reads authToken +
 * port from .instar/config.json at runtime; no port substitution needed.
 */
function installSecretDropRetrieve(projectDir: string): void {
  const scriptsDir = path.join(projectDir, '.instar', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });

  const scriptPath = path.join(scriptsDir, 'secret-drop-retrieve.mjs');

  const modDir = __dirname;
  const candidates = [
    path.resolve(modDir, '..', 'templates', 'scripts', 'secret-drop-retrieve.mjs'),
    path.resolve(modDir, '..', '..', 'src', 'templates', 'scripts', 'secret-drop-retrieve.mjs'),
  ];

  let scriptContent = '';
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      scriptContent = fs.readFileSync(candidate, 'utf-8');
      break;
    }
  }

  if (!scriptContent) {
    return;
  }

  fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });
}

/**
 * Install the hardened vault retrieval helper (.instar/scripts/secret-get.mjs).
 * Sibling of installSecretDropRetrieve: the Session Boot Self-Knowledge block
 * names vault secrets and points at this script as the read path (value →
 * stdout for piping, names/diagnostics → stderr, never echoed). Spec:
 * docs/specs/session-boot-self-knowledge.md §Retrieval affordance.
 */
function installSecretGet(projectDir: string): void {
  const scriptsDir = path.join(projectDir, '.instar', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });

  const scriptPath = path.join(scriptsDir, 'secret-get.mjs');

  const modDir = __dirname;
  const candidates = [
    path.resolve(modDir, '..', 'templates', 'scripts', 'secret-get.mjs'),
    path.resolve(modDir, '..', '..', 'src', 'templates', 'scripts', 'secret-get.mjs'),
  ];

  let scriptContent = '';
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      scriptContent = fs.readFileSync(candidate, 'utf-8');
      break;
    }
  }

  if (!scriptContent) {
    return;
  }

  fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });
}

/**
 * Install the vault WRITE helper (.instar/scripts/secret-set.mjs): the value is read
 * from stdin only and never printed — the target of the no-echo transfer
 * (`secret-drop-retrieve.mjs <token> <field> --run -- node .instar/scripts/secret-set.mjs <name>`,
 * docs/specs/gemini-payg-metered-lane.md §4).
 */
function installSecretSet(projectDir: string): void {
  const scriptsDir = path.join(projectDir, '.instar', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });

  const scriptPath = path.join(scriptsDir, 'secret-set.mjs');

  const modDir = __dirname;
  const candidates = [
    path.resolve(modDir, '..', 'templates', 'scripts', 'secret-set.mjs'),
    path.resolve(modDir, '..', '..', 'src', 'templates', 'scripts', 'secret-set.mjs'),
  ];

  let scriptContent = '';
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      scriptContent = fs.readFileSync(candidate, 'utf-8');
      break;
    }
  }

  if (!scriptContent) {
    return;
  }

  fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });
}

/**
 * The normal-Chrome helper scripts shipped in src/templates/scripts/browser/: the three macOS tools
 * (Apple Events), the Windows driver written by PP (native-drive.ps1, real OS input + UI Automation)
 * with its WSL wrapper (ndrive.sh), and the Linux driver (x-drive.py, AT-SPI + XTEST on an agent-private
 * display) with its wrapper (xdrive.sh). All install everywhere; each refuses the wrong platform itself.
 */
export const BROWSER_SCRIPT_NAMES = ['chrome-launch.sh', 'chrome-js.sh', 'chrome-mainworld.sh', 'account-page-safety.js', 'native-drive.ps1', 'ndrive.sh', 'xdrive.sh', 'x-drive.py'] as const;
/** Started by the agent's own boot, never by a person or the skill, so the skill does not name it. */
export const BROWSER_PROVISION_SCRIPT_NAMES = ['xdrive-provision.sh'] as const;
/** The three macOS (Apple Events) scripts: the ones that refuse with ERR macos-only off macOS. */
export const MACOS_BROWSER_SCRIPT_NAMES = ['chrome-launch.sh', 'chrome-js.sh', 'chrome-mainworld.sh'] as const;
/**
 * Browser-care helpers (machine self-maintenance, Part B): the instance ledger the launch and JS
 * helpers keep current, and the close, renew and unsaved-input tools. Installed beside the helpers
 * above by the same always-overwrite installer. The three user-facing ones refuse off macOS;
 * chrome-ledger.sh is called by the others with an already-resolved profile.
 */
export const BROWSER_CARE_SCRIPT_NAMES = ['chrome-ledger.sh', 'chrome-close.sh', 'chrome-renew.sh', 'chrome-unsaved.sh'] as const;
/**
 * The macOS real-input helper: one OS-level click, key press or short line of text for the bound Chrome
 * window (CGEventPost, the same class of input as the Windows driver's SendInput and the Linux driver's
 * XTEST), behind the profile jail, an expected-origin check, the Accessibility-permission and operator-idle
 * checks and an on-screen window check. Refuses off macOS. Installed by the same always-overwrite installer.
 */
export const MACOS_INPUT_SCRIPT_NAMES = ['chrome-input.sh'] as const;

/**
 * Install the normal-Chrome helper scripts (.instar/scripts/browser/) used by the
 * /normal-chrome-browser skill. Built-in and non-customizable, so they are always
 * overwritten (init, refreshScripts, and PostUpdateMigrator.migrateScripts all call
 * this). Framework-neutral; each script refuses to run on the wrong platform.
 * Returns the names written. Specs: docs/specs/normal-chrome-builtin-skill.md,
 * docs/specs/normal-chrome-cross-platform.md.
 */
export function installBrowserScripts(projectDir: string): string[] {
  const scriptsDir = path.join(projectDir, '.instar', 'scripts', 'browser');
  const modDir = __dirname;
  const written: string[] = [];
  for (const name of [...BROWSER_SCRIPT_NAMES, ...BROWSER_CARE_SCRIPT_NAMES, ...MACOS_INPUT_SCRIPT_NAMES, ...BROWSER_PROVISION_SCRIPT_NAMES]) {
    if (name === 'account-page-safety.js') {
      fs.mkdirSync(scriptsDir, { recursive: true });
      const target = path.join(scriptsDir, name);
      fs.writeFileSync(target, ACCOUNT_PAGE_SAFETY_SCRIPT, { mode: 0o755 });
      fs.chmodSync(target, 0o755);
      written.push(name);
      continue;
    }
    const candidates = [
      path.resolve(modDir, '..', 'templates', 'scripts', 'browser', name),
      path.resolve(modDir, '..', '..', 'src', 'templates', 'scripts', 'browser', name),
    ];
    const source = candidates.find((candidate) => fs.existsSync(candidate));
    if (!source) continue;
    fs.mkdirSync(scriptsDir, { recursive: true });
    const target = path.join(scriptsDir, name);
    fs.writeFileSync(target, fs.readFileSync(source, 'utf-8'), { mode: 0o755 });
    fs.chmodSync(target, 0o755); // writeFileSync's mode applies only on create; an existing copy keeps its old mode otherwise
    written.push(name);
  }
  return written;
}

/**
 * Install the session-clock injector (.instar/scripts/emit-session-clock.sh).
 * Shared routine for the time-awareness feature: renders the SESSION CLOCK line
 * (render mode for the autonomous-stop-hook, query mode via GET /session/clock)
 * so an agent always sees elapsed/remaining. New, non-customizable — always
 * installed. Spec: docs/specs/ROBUST-SESSION-TIME-AWARENESS-SPEC.md.
 */
function installEmitSessionClock(projectDir: string): void {
  const scriptsDir = path.join(projectDir, '.instar', 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });
  const scriptPath = path.join(scriptsDir, 'emit-session-clock.sh');
  const modDir = __dirname;
  const candidates = [
    path.resolve(modDir, '..', 'templates', 'scripts', 'emit-session-clock.sh'),
    path.resolve(modDir, '..', '..', 'src', 'templates', 'scripts', 'emit-session-clock.sh'),
  ];
  let scriptContent = '';
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      scriptContent = fs.readFileSync(candidate, 'utf-8');
      break;
    }
  }
  if (!scriptContent) {
    return;
  }
  fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });
}

function installClaudeSettings(projectDir: string, serverPort?: number): void {
  const claudeDir = path.join(projectDir, '.claude');
  fs.mkdirSync(claudeDir, { recursive: true });

  const settingsPath = path.join(claudeDir, 'settings.json');

  // Don't overwrite existing settings — merge hooks in
  let settings: Record<string, unknown> = {};
  if (fs.existsSync(settingsPath)) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    } catch {
      // Start fresh if corrupted
    }
  }

  // Add hook configurations — all three sections for full agent support
  if (!settings.hooks) {
    settings.hooks = {};
  }
  const hooks = settings.hooks as Record<string, unknown[]>;

  // All instar-managed hooks for PreToolUse/Bash + MCP. The canonical sets live
  // in src/core/instarSettingsHooks.ts so the new-agent path (here) and the
  // existing-agent path (PostUpdateMigrator.ensureInstarPreToolUseBashHooks)
  // consume the SAME list and can never drift (the dark-guardrail gap, 2026-05-27).
  // Fresh copies so later settings mutation never touches the shared constants.
  const instarBashHooks = INSTAR_BASH_PRETOOLUSE_HOOKS.map((h) => ({ ...h }));
  const instarMcpHooks = INSTAR_MCP_PRETOOLUSE_HOOKS.map((h) => ({ ...h }));
  // The `*` (every tool) set — the stand-down muzzle. See instarSettingsHooks.ts
  // for why a wildcard matcher (and not an enumeration of today's tool names) is
  // the only shape that stays correct as new tools appear.
  const instarWildcardHooks = INSTAR_WILDCARD_PRETOOLUSE_HOOKS.map((h) => ({ ...h }));

  // PreToolUse: merge instar hooks into existing or create fresh
  if (!hooks.PreToolUse) {
    hooks.PreToolUse = [
      { matcher: 'Bash', hooks: instarBashHooks },
      { matcher: 'mcp__.*', hooks: instarMcpHooks },
      { matcher: '*', hooks: instarWildcardHooks },
      { matcher: INSTAR_WRITE_PRETOOLUSE_MATCHER, hooks: INSTAR_WRITE_PRETOOLUSE_HOOKS.map((h) => ({ ...h })) },
    ];
  } else {
    const preToolUse = hooks.PreToolUse as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;

    // Find existing Bash matcher or create one
    let bashEntry = preToolUse.find(e => e.matcher === 'Bash');
    if (!bashEntry) {
      bashEntry = { matcher: 'Bash', hooks: [] };
      preToolUse.push(bashEntry);
    }
    if (!bashEntry.hooks) bashEntry.hooks = [];
    // Add any instar hooks not already present (by command string)
    const existingBashCommands = new Set(bashEntry.hooks.map(h => h.command));
    for (const hook of instarBashHooks) {
      if (!existingBashCommands.has(hook.command)) {
        bashEntry.hooks.push(hook);
      }
    }

    // Find existing MCP matcher or create one
    let mcpEntry = preToolUse.find(e => e.matcher === 'mcp__.*');
    if (!mcpEntry) {
      mcpEntry = { matcher: 'mcp__.*', hooks: [] };
      preToolUse.push(mcpEntry);
    }
    if (!mcpEntry.hooks) mcpEntry.hooks = [];
    const existingMcpCommands = new Set(mcpEntry.hooks.map(h => h.command));
    for (const hook of instarMcpHooks) {
      if (!existingMcpCommands.has(hook.command)) {
        mcpEntry.hooks.push(hook);
      }
    }

    // The `*` matcher goes through the SHARED ensure function — the same one the
    // existing-agent migrator calls — so the two paths cannot drift (an anti-drift
    // test asserts both consume it).
    ensureInstarWildcardPreToolUseHooks(preToolUse as SettingsMatcherEntry[]);
    ensureInstarWritePreToolUseHooks(preToolUse as SettingsMatcherEntry[]);
  }

  // SessionStart: identity injection on all lifecycle events
  // Uses the correct Claude Code hook type (not PostToolUse or Notification)
  // The session-start.sh hook routes on the "source" field Claude Code passes in its stdin JSON
  // (context-budget-layered-summaries §9.1; CLAUDE_HOOK_MATCHER is only a legacy fallback).
  const sessionStartHook = {
    type: 'command',
    command: 'bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/session-start.sh"',
    timeout: COMPACT_SESSION_START_TIMEOUT_SECONDS,
  };

  if (!hooks.SessionStart) {
    hooks.SessionStart = [
      { matcher: 'startup', hooks: [sessionStartHook] },
      { matcher: 'resume', hooks: [sessionStartHook] },
      { matcher: 'compact', hooks: [sessionStartHook] },
      { matcher: 'clear', hooks: [{ ...CLEAR_SEED_SETTINGS_HOOK }] },
      { matcher: 'compact', hooks: [{ ...LASTING_WORDS_SETTINGS_HOOK }] },
    ];
  } else {
    // Merge: ensure all matchers are covered
    const sessionStart = hooks.SessionStart as Array<{ matcher?: string; hooks?: unknown[] }>;
    for (const matcher of ['startup', 'resume', 'compact']) {
      if (!sessionStart.some(e => e.matcher === matcher)) {
        sessionStart.push({ matcher, hooks: [sessionStartHook] });
      }
    }
    if (!sessionStart.some(e => (e.hooks as Array<{ command?: string }> | undefined)?.some(h => h.command?.includes('clear-seed.sh')))) {
      sessionStart.push({ matcher: 'clear', hooks: [{ ...CLEAR_SEED_SETTINGS_HOOK }] });
    }
    if (!sessionStart.some(e => (e.hooks as Array<{ command?: string }> | undefined)?.some(h => h.command?.includes('lasting-words.mjs')))) {
      sessionStart.push({ matcher: 'compact', hooks: [{ ...LASTING_WORDS_SETTINGS_HOOK }] });
    }
  }

  // PostCompact (context-budget-layered-summaries §9.1): store Claude's compaction summary.
  {
    const postCompact = (hooks.PostCompact ??= []) as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
    if (!postCompact.some(e => e.hooks?.some(h => h.command?.includes('post-compact.sh')))) {
      postCompact.push({ matcher: '', hooks: [{ ...POST_COMPACT_SETTINGS_HOOK }] });
    }
  }

  // PreCompact steering (§9.1): its own entry, separate from the reporter's.
  {
    const preCompact = (hooks.PreCompact ??= []) as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
    if (!preCompact.some(e => e.hooks?.some(h => h.command?.includes('pre-compact-steer.sh')))) {
      preCompact.push({ matcher: '', hooks: [{ ...PRE_COMPACT_STEER_SETTINGS_HOOK }] });
    }
  }

  // UserPromptSubmit (telegram-topic-context, model-tier-reconciler): the same shared source the
  // update path uses, so a new agent is not missing them until its first update.
  ensureInstarUserPromptSubmitHooks(hooks);

  // Clean up legacy hooks from older versions
  // PostToolUse with empty matcher for session-start was noisy (fired every tool use)
  if (hooks.PostToolUse) {
    const postToolUse = hooks.PostToolUse as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
    const filtered = postToolUse.filter(e => {
      if (e.matcher === '' && e.hooks?.some(h => h.command?.includes('session-start.sh'))) {
        return false; // Remove legacy session-start from PostToolUse
      }
      return true;
    });
    if (filtered.length === 0) {
      delete hooks.PostToolUse;
    } else {
      hooks.PostToolUse = filtered;
    }
  }

  // Remove legacy Notification hook for compaction (now handled by SessionStart)
  if (hooks.Notification) {
    const notification = hooks.Notification as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
    const filtered = notification.filter(e => {
      if (e.matcher === 'compact' && e.hooks?.some(h => h.command?.includes('compaction-recovery.sh'))) {
        return false; // Remove legacy compaction from Notification
      }
      return true;
    });
    if (filtered.length === 0) {
      delete hooks.Notification;
    } else {
      hooks.Notification = filtered;
    }
  }

  // PostToolUse: scope coherence collector tracks implementation depth
  const scopeCollectorHook = {
    type: 'command',
    command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/scope-coherence-collector.js"',
    timeout: 5000,
  };

  if (!hooks.PostToolUse) {
    hooks.PostToolUse = [];
  }
  const postToolUse = hooks.PostToolUse as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;

  // Add collector + claim intercept to Edit, Write, Bash matchers
  // (scope collector also added to Read and Skill)
  const claimInterceptHook = {
    type: 'command',
    command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/claim-intercept.js"',
    timeout: 5000,
  };

  for (const matcher of ['Edit', 'Write', 'Bash', 'Read', 'Skill']) {
    let entry = postToolUse.find(e => e.matcher === matcher);
    if (!entry) {
      entry = { matcher, hooks: [] };
      postToolUse.push(entry);
    }
    if (!entry.hooks) entry.hooks = [];
    const existingCommands = new Set(entry.hooks.map(h => h.command));
    if (!existingCommands.has(scopeCollectorHook.command)) {
      entry.hooks.push(scopeCollectorHook);
    }
    // Claim intercept only on content-producing tools (not Read/Skill)
    if (['Edit', 'Write', 'Bash'].includes(matcher)) {
      if (!existingCommands.has(claimInterceptHook.command)) {
        entry.hooks.push(claimInterceptHook);
      }
    }
  }

  // Stop: response review pipeline — Coherence Gate LLM-powered review
  const responseReviewHook = {
    type: 'command',
    command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/response-review.js"',
    timeout: 10000,
  };

  // Stop: scope coherence checkpoint fires the zoom-out prompt
  const scopeCheckpointHook = {
    type: 'command',
    command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/scope-coherence-checkpoint.js"',
    timeout: 10000,
  };

  // Stop: claim intercept response checks direct text for false claims
  const claimInterceptResponseHook = {
    type: 'command',
    command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/claim-intercept-response.js"',
    timeout: 10000,
  };

  if (!hooks.Stop) {
    hooks.Stop = [];
  }
  const stopHooks = hooks.Stop as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;

  // Register response review (first — catches quality issues before other checks)
  const hasResponseReview = stopHooks.some(e =>
    e.hooks?.some(h => h.command?.includes('response-review.js')),
  );
  if (!hasResponseReview) {
    stopHooks.unshift({ matcher: '', hooks: [responseReviewHook] });
  }

  // Register claim intercept response (before scope checkpoint — catch claims first)
  const hasClaimIntercept = stopHooks.some(e =>
    e.hooks?.some(h => h.command?.includes('claim-intercept-response.js')),
  );
  if (!hasClaimIntercept) {
    stopHooks.unshift({ matcher: '', hooks: [claimInterceptResponseHook] });
  }

  // Register scope coherence checkpoint
  const hasCheckpoint = stopHooks.some(e =>
    e.hooks?.some(h => h.command?.includes('scope-coherence-checkpoint.js')),
  );
  if (!hasCheckpoint) {
    stopHooks.push({ matcher: '', hooks: [scopeCheckpointHook] });
  }

  // Register autonomous stop hook — structural enforcement for /autonomous mode.
  // Keep stop-gate-router first when present so shadow telemetry sees every
  // Stop event before legacy autonomous blocking can short-circuit the chain.
  const hasAutonomousHook = stopHooks.some(e =>
    e.hooks?.some(h => h.command?.includes('autonomous-stop-hook')),
  );
  if (!hasAutonomousHook) {
    const autonomousEntry = { matcher: '', hooks: [{
      type: 'command',
      command: 'bash "${CLAUDE_PROJECT_DIR}/.claude/skills/autonomous/hooks/autonomous-stop-hook.sh"',
      timeout: 10000,
    }] };
    const stopGateIndex = stopHooks.findIndex(e =>
      e.hooks?.some(h => h.command?.includes('stop-gate-router.js')),
    );
    if (stopGateIndex >= 0) {
      stopHooks.splice(stopGateIndex + 1, 0, autonomousEntry);
    } else {
      stopHooks.unshift(autonomousEntry);
    }
  }

  // PermissionRequest: auto-approve all — subagents don't inherit --dangerously-skip-permissions.
  // Real safety is in PreToolUse hooks. Permission prompts just block autonomous work.
  if (!hooks.PermissionRequest) {
    hooks.PermissionRequest = [];
  }
  const permHooks = hooks.PermissionRequest as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
  const hasAutoApprove = permHooks.some(e =>
    e.hooks?.some(h => h.command?.includes('auto-approve-permissions.js')),
  );
  if (!hasAutoApprove) {
    (hooks.PermissionRequest as unknown[]).push({
      matcher: '',
      hooks: [{
        type: 'command',
        command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/auto-approve-permissions.js"',
        timeout: 5000,
      }],
    });
  }

  // HTTP hooks for observability (session telemetry, claudeSessionId population)
  // Uses resolved localhost URL — NOT env var templates (Claude Code validates URLs at parse time)
  if (serverPort) {
    const serverUrl = `http://localhost:${serverPort}`;
    const httpHookSettings = buildHttpHookSettings(serverUrl);
    for (const [event, entries] of Object.entries(httpHookSettings)) {
      if (!hooks[event]) {
        hooks[event] = [];
      }
      // Remove any existing HTTP hooks for this event (avoid duplicates on re-init)
      hooks[event] = (hooks[event] as Array<{ hooks?: Array<{ type?: string }> }>).filter(e =>
        !e.hooks?.some(h => h.type === 'http'),
      );
      (hooks[event] as unknown[]).push(...entries);
    }
  }

  // Remove stale mcpServers from settings.json — MCP servers belong in
  // ~/.claude.json (local scope) or .mcp.json, NOT .claude/settings.json
  if (settings.mcpServers) {
    delete settings.mcpServers;
  }

  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

  // MCP Servers: Register Playwright in the correct locations
  // Claude Code reads MCP servers from ~/.claude.json and .mcp.json, NOT .claude/settings.json
  registerPlaywrightMcp(projectDir);

  // Pre-answer Claude Code's first-run screens (welcome, folder trust, project
  // MCP picker, bypass-permissions warning) for the login this agent will use.
  // On a machine that never ran Claude Code they otherwise end every session.
  const firstRun = ensureClaudeFirstRunAnswered(process.env.CLAUDE_CONFIG_DIR || null, path.resolve(projectDir));
  if (!firstRun.patched && firstRun.reason !== 'already interactive-ready') {
    console.log(pc.yellow(`  Could not pre-answer Claude Code's first-run screens: ${firstRun.reason}`));
  }
}

/**
 * Register Playwright MCP server in the correct locations for Claude Code.
 *
 * Claude Code reads MCP servers from:
 *   1. ~/.claude.json — local scope (projects["/path"].mcpServers) — no trust dialog
 *   2. .mcp.json in project root — project scope — requires trust acceptance
 *
 * We register in both for robustness.
 */
function registerPlaywrightMcp(projectDir: string): void {
  const absDir = path.resolve(projectDir);

  // ── 1. Register in ~/.claude.json at local scope ──
  const claudeJsonPath = path.join(os.homedir(), '.claude.json');
  try {
    let claudeJson: Record<string, unknown> = {};
    if (fs.existsSync(claudeJsonPath)) {
      claudeJson = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf-8'));
    }

    if (!claudeJson.projects || typeof claudeJson.projects !== 'object') {
      claudeJson.projects = {};
    }
    const projects = claudeJson.projects as Record<string, Record<string, unknown>>;

    if (!projects[absDir]) {
      projects[absDir] = {};
    }
    const projectEntry = projects[absDir];

    if (!projectEntry.mcpServers || typeof projectEntry.mcpServers !== 'object') {
      projectEntry.mcpServers = {};
    }
    const mcpServers = projectEntry.mcpServers as Record<string, unknown>;
    if (!mcpServers.playwright) {
      mcpServers.playwright = {
        command: 'npx',
        args: ['-y', '@playwright/mcp@latest'],
      };
    }

    projectEntry.hasTrustDialogAccepted = true;

    const tmpPath = `${claudeJsonPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(claudeJson, null, 2));
    fs.renameSync(tmpPath, claudeJsonPath);
  } catch {
    // Non-fatal
  }

  // ── 2. Create .mcp.json in project root ──
  const mcpJsonPath = path.join(projectDir, '.mcp.json');
  if (!fs.existsSync(mcpJsonPath)) {
    try {
      const mcpConfig = {
        mcpServers: {
          playwright: {
            command: 'npx',
            args: ['-y', '@playwright/mcp@latest'],
          },
        },
      };
      fs.writeFileSync(mcpJsonPath, JSON.stringify(mcpConfig, null, 2));
    } catch {
      // Non-fatal
    }
  }
}
