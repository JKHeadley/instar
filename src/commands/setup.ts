import { assertRecoveryBootstrapWrite, preserveRecoveryBootstrap, enrolledRecoveryBootstrapMode } from '../recovery/RecoveryBootstrapBindings.js';
import { beginRecoveryFleetUpdate } from '../recovery/RecoveryFleetUpdate.js';
import { beginRecoveryAutostartUpdate, beginRecoveryAutostartBindingUpdate } from '../recovery/RecoveryAutostartUpdate.js';
import { BOOT_POLICY_HOLD_MESSAGE, BOOT_POLICY_HOLD_SLEEP_SEC, bootPairingPolicyBashSource, bootPairingPolicyCjsSource } from '../core/bootPairingPolicyHold.js';
/**
 * Interactive setup wizard — the one-line onboarding experience.
 *
 * `npx instar` or `instar setup` walks through everything:
 *   1. Project detection + naming
 *   2. Secret management (Bitwarden / local encrypted / manual)
 *   3. Telegram setup (primary communication channel)
 *   4. User setup (name, email, permissions)
 *   5. Scheduler + first job (optional)
 *   6. Start server
 *
 * Launches a Claude Code session that walks you through setup
 * conversationally. Claude Code is a hard requirement — Instar's
 * entire runtime depends on it.
 *
 * No flags needed. No manual config editing. Just answers.
 */

import { isBlankAgentHome, markNewAgent } from '../recommended/offerPrerequisites.js';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { telegramFetch } from '../messaging/telegram-egress.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import pc from 'picocolors';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Codex model used by setup-wizard and secret-setup micro-sessions when
 * the host framework is codex-cli. Single source of truth:
 * setup-wizard/model-constants.ts (env-overridable via
 * INSTAR_WIZARD_CODEX_MODEL — the wizard runs pre-config, so an env var
 * is its override surface; LLM-ROUTING-REGISTRY.md risk item #5).
 * Re-exported for the tests-suite canary that asserts this constant is
 * passed to every codex spawn in setup.ts.
 */
import { WIZARD_CODEX_MODEL } from './setup-wizard/model-constants.js';
export { WIZARD_CODEX_MODEL };

import { detectClaudePath, detectCodexPath, detectGeminiPath, detectGhPath, checkFrameworkPrerequisite, detectAgyPath } from '../core/Config.js';
import { AGY_ONLY_SETUP_LINE, antigravityOnlyFromCensus } from '../providers/adapters/antigravity-cli/internalProviderRoutes.js';
import { takeEngineCensus } from './setup-wizard/engineCensus.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, type AntigravityCliFramework } from '../core/frameworkFacts.js';
import { ensurePrerequisites } from '../core/Prerequisites.js';
import { allocatePort } from '../core/AgentRegistry.js';
import type { SecretBackend } from '../core/SecretManager.js';
import {
  runDiscovery,
  buildScenarioContext,
  readSetupLock,
  deleteSetupLock,
  type SetupDiscoveryContext,
  type SetupScenarioContext,
} from './discovery.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { writeConfigJsonOwnerOnly } from '../config/LiveConfig.js';
import { autoStartRefusalReason, setLastAutoStartRefusal, withTeardownLock } from '../core/ThrowawayAgentGuard.js';
import { alwaysAvailableRefusal } from '../core/alwaysAvailable.js';

/**
 * Try allocatePort from the registry, fall back to scanning for a free port.
 */
function allocatePortSafe(agentDir: string): number {
  try {
    return allocatePort(agentDir);
  } catch {
    // Registry unavailable — scan for a free port directly
    for (let port = 4040; port <= 4099; port++) {
      try {
        execSync(`lsof -iTCP:${port} -sTCP:LISTEN -P -n`, { stdio: 'ignore' });
      } catch {
        return port; // lsof found nothing — port is free
      }
    }
    return 4040;
  }
}

/**
 * Launch the conversational setup wizard via Claude Code.
 * Claude Code is required — there is no fallback.
 */
/**
 * Decide what the framework prompt should do given which binaries were
 * detected. Pure function so the decision is unit-testable without
 * spawning readline.
 *
 *   - both installed                → 'prompt'    (ask the user)
 *   - only claude-code installed    → 'claude-code'  (no point asking)
 *   - only codex-cli installed      → 'codex-cli'    (no point asking)
 *   - neither installed             → 'prompt'    (let the user pick;
 *                                       checkFrameworkPrerequisite will
 *                                       then surface the right install
 *                                       message for their choice)
 */
export function resolveFrameworkPromptBehavior(
  claudeDetected: boolean,
  codexDetected: boolean,
): 'prompt' | 'claude-code' | 'codex-cli' {
  if (claudeDetected && codexDetected) return 'prompt';
  if (claudeDetected && !codexDetected) return 'claude-code';
  if (!claudeDetected && codexDetected) return 'codex-cli';
  return 'prompt';
}

/**
 * Bareword `npx instar` framework-choice prompt. Reads "1" / "2" / a
 * framework name; defaults to claude-code on empty input. Skipped
 * entirely when the binary detection results make the choice obvious
 * (only one runtime installed).
 */
async function promptForFramework(
  claudePath: string | null,
  codexPath: string | null,
): Promise<'claude-code' | 'codex-cli'> {
  const behavior = resolveFrameworkPromptBehavior(!!claudePath, !!codexPath);
  if (behavior !== 'prompt') return behavior;

  console.log();
  console.log(pc.bold('  Which AI runtime should this agent use?'));
  console.log();
  console.log(`    ${pc.cyan('1)')} Claude Code  ${claudePath ? pc.dim('(installed)') : pc.yellow('(not installed)')}`);
  console.log(`    ${pc.cyan('2)')} Codex CLI    ${codexPath ? pc.dim('(installed)') : pc.yellow('(not installed)')}`);
  console.log();

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await new Promise<string>((resolve) => {
      rl.question(pc.dim('  Enter 1 or 2 (default 1): '), (a) => resolve(a));
    })).trim().toLowerCase();
    if (answer === '2' || answer === 'codex' || answer === 'codex-cli') return 'codex-cli';
    return 'claude-code';
  } finally {
    rl.close();
  }
}

export async function runSetup(opts?: { framework?: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework }): Promise<void> {
  // Check and install prerequisites (tmux + the chosen framework's CLI)
  console.log();
  const prereqs = await ensurePrerequisites();

  // Detect framework binaries first so the framework-choice prompt can offer
  // only what's actually installed and surface a single clean install
  // message if none is present.
  const claudePath = detectClaudePath();
  const codexPath = detectCodexPath();
  const geminiPath = detectGeminiPath();
  const agyDetectedPath = detectAgyPath();
  // An Antigravity-only machine sets up on Antigravity (agy setup-wizard driver)
  // when the driver can run. Round-6 D18: "only" is judged from engines that are
  // installed AND signed in (claude, codex, gemini, pi, grok) — the same shared
  // rule the internal-provider planner uses — so a signed-out leftover engine
  // does not hide that Antigravity is the only one that can run.
  const agyOnlyMachine = Boolean(agyDetectedPath) && antigravityOnlyFromCensus(await takeEngineCensus());
  const { agyWizardDriverAvailable } = await import('./setup-wizard/agy-driver.js');
  const agyDriverAvailable = agyWizardDriverAvailable(agyDetectedPath, findInstarRoot());

  // Resolve framework. Precedence:
  //   1. Explicit --framework flag from the subcommand parser.
  //   2. Interactive prompt when stdin is a TTY and the flag was omitted —
  //      this is the bareword `npx instar` path so a fresh user gets asked
  //      which runtime to use. (gemini-cli is selectable via the explicit
  //      --framework flag; the interactive prompt covers claude/codex for now.)
  //   3. Default 'claude-code' otherwise (non-interactive / piped / CI).
  const framework: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework = opts?.framework
    ?? (agyOnlyMachine && agyDriverAvailable ? ANTIGRAVITY_CLI_FRAMEWORK : undefined)
    ?? (process.stdin.isTTY
      ? await promptForFramework(claudePath, codexPath)
      : 'claude-code');
  const prereq = checkFrameworkPrerequisite({
    configuredFramework: framework,
    claudePathDetected: claudePath,
    codexPathDetected: codexPath,
    geminiPathDetected: geminiPath,
    agyPathDetected: agyDetectedPath,
  });
  // Antigravity-only machines (antigravity-ai-pro-lane spec §5.4): `agy` can
  // be an agent's engine, but Google's terms (clause 6) forbid it serving
  // Instar's internal decisions, so a machine with ONLY `agy` needs one more
  // engine. One plain sentence above the usual install line, never a menu of
  // routes (operator 2026-12-01 21:05).
  const agyPath = agyDetectedPath;
  if (!prereq.satisfied) {
    console.log();
    // Only when Antigravity is the sole engine AND its setup driver cannot run
    // (Echo 2026-12-01) — never on every "Claude CLI not found" failure.
    if (agyOnlyMachine && !agyDriverAvailable) {
      console.log(pc.yellow(`  ${AGY_ONLY_SETUP_LINE}`));
    }
    console.log(pc.red(`  ${prereq.error}`));
    console.log();
    process.exit(1);
  }
  if (agyPath && framework !== ANTIGRAVITY_CLI_FRAMEWORK) {
    console.log(pc.dim('  Antigravity is installed too; your agent can use it as a second engine after setup.'));
  }

  // The binary the wizard will spawn for both the secret-setup micro-session
  // and the main wizard. checkFrameworkPrerequisite has already guaranteed
  // the chosen framework's binary was detected.
  const binaryPath = framework === 'codex-cli'
    ? codexPath!
    : framework === 'gemini-cli'
      ? geminiPath!
      : framework === ANTIGRAVITY_CLI_FRAMEWORK
        ? agyDetectedPath!
        : claudePath!;

  if (!prereqs.allMet) {
    console.log(pc.red('  Some prerequisites are still missing. Please install them and try again.'));
    console.log();
    process.exit(1);
  }

  // Check that the setup-wizard skill exists for the skill-backed paths (Claude Code,
  // and Antigravity via setup-wizard/agy-driver.ts, which runs the same skill).
  // Hybrid drivers (codex-cli, gemini-cli) own the wizard in code and must not
  // depend on the Claude-authored setup skill.
  const skillPath = path.join(findInstarRoot(), '.claude', 'skills', 'setup-wizard', 'SKILL.md');
  if ((framework === 'claude-code' || framework === ANTIGRAVITY_CLI_FRAMEWORK) && !fs.existsSync(skillPath)) {
    console.log();
    console.log(pc.red('  Setup wizard skill not found.'));
    console.log(pc.dim(`  Expected: ${skillPath}`));
    console.log(pc.dim('  This may indicate a corrupted installation. Try: npx instar'));
    console.log();
    process.exit(1);
  }

  console.log();
  console.log(pc.bold('  Welcome to Instar'));
  console.log();
  const runtimeLabel = framework === 'codex-cli'
    ? 'Codex CLI'
    : framework === 'gemini-cli'
      ? 'Gemini CLI'
      : framework === ANTIGRAVITY_CLI_FRAMEWORK
        ? 'Antigravity'
        : 'Claude Code';
  const sandboxFlag = framework === 'codex-cli'
    ? '--dangerously-bypass-approvals-and-sandbox'
    : framework === 'gemini-cli'
      ? '--approval-mode default'
      : '--dangerously-skip-permissions';
  console.log(pc.yellow(`  Note: Instar runs ${runtimeLabel} with ${sandboxFlag}.`));
  console.log(pc.dim('  This allows your agent to operate autonomously — reading, writing, and'));
  console.log(pc.dim('  executing within your project without per-action approval prompts.'));
  console.log(pc.dim('  Security is enforced through behavioral hooks, identity grounding, and'));
  console.log(pc.dim('  scoped access — not permission dialogs. See: README.md > Security Model'));
  console.log();

  // ── Context Detection & Discovery ───────────────────────────────
  const projectDir = process.cwd();

  // Detect git context
  let isInsideGitRepo = false;
  let gitRepoName = '';
  let gitRepoRoot = '';
  try {
    gitRepoRoot = SafeGitExecutor.readSync(['rev-parse', '--show-toplevel'], { cwd: projectDir,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'], operation: 'src/commands/setup.ts:115' }).trim();
    gitRepoName = path.basename(gitRepoRoot);
    isInsideGitRepo = true;
  } catch { /* not in a git repo */ }

  // Detect gh CLI status (no auto-install — graceful degradation)
  let ghPath = detectGhPath();
  let ghStatus: 'ready' | 'auth-needed' | 'unavailable' = 'unavailable';

  if (!ghPath) {
    // Don't auto-install — display install guidance instead
    console.log(pc.dim('  GitHub CLI (gh) not found. To discover cloud-backed agents:'));
    const platform = process.platform;
    if (platform === 'darwin') {
      console.log(pc.dim('    brew install gh'));
    } else if (platform === 'linux') {
      console.log(pc.dim('    sudo apt install gh'));
    } else {
      console.log(pc.dim('    https://cli.github.com/'));
    }
    console.log(pc.dim('  Continuing without GitHub discovery...'));
    console.log();
  } else {
    // Check auth status
    try {
      execFileSync(ghPath, ['auth', 'status'], { stdio: 'pipe', timeout: 5000 });
      ghStatus = 'ready';
    } catch {
      ghStatus = 'auth-needed';
    }
  }

  // Check for interrupted setup
  const existingLock = readSetupLock();
  if (existingLock) {
    console.log(pc.yellow(`  A previous setup was interrupted during "${existingLock.phase}".`));
    console.log(pc.dim(`  Agent: ${existingLock.agentName}, started: ${existingLock.startedAt}`));
    console.log(pc.dim('  The wizard will offer to resume or start over.'));
    console.log();
  }

  // Run comprehensive discovery
  console.log(pc.dim('  Scanning for existing agents...'));
  const discovery = runDiscovery(projectDir, ghPath, ghStatus);
  const scenarioContext = buildScenarioContext(discovery, isInsideGitRepo);

  // Report discovery results
  const totalFound = discovery.merged_agents.length;
  if (totalFound > 0) {
    console.log(`  ${pc.green('✓')} Found ${totalFound} agent${totalFound !== 1 ? 's' : ''}`);
  } else {
    console.log(`  ${pc.green('✓')} No existing agents found — fresh install`);
  }
  if (discovery.zombie_entries.length > 0) {
    console.log(pc.dim(`    (${discovery.zombie_entries.length} stale registry entries excluded)`));
  }
  if (discovery.scan_errors.length > 0) {
    for (const err of discovery.scan_errors) {
      console.log(pc.dim(`    ⚠ ${err}`));
    }
  }
  console.log();

  // Build structured context for the wizard (replaces ad-hoc string interpolation)
  const gitContext = isInsideGitRepo
    ? ` This directory is inside a git repository "${gitRepoName}" at ${gitRepoRoot}. Set up a project-bound agent here.`
    : ' This directory is NOT inside a git repository. Set up a standalone agent at ~/.instar/agents/<name>/ using `npx instar init --standalone <name>`.';

  // Structured JSON context — the wizard parses this, not string fragments
  const discoveryJson = JSON.stringify(discovery, null, 2);
  const scenarioJson = JSON.stringify(scenarioContext, null, 2);
  const lockJson = existingLock ? JSON.stringify(existingLock, null, 2) : 'null';

  // Pre-formatted agent summary — deterministic, not LLM-generated.
  // Structure > Willpower: don't rely on the LLM to enumerate agents from JSON.
  const agentSummary = buildAgentSummary(discovery);

  const detectionContext = `
--- BEGIN UNTRUSTED DISCOVERY DATA (JSON) ---
${discoveryJson}
--- END UNTRUSTED DISCOVERY DATA ---

--- BEGIN SCENARIO CONTEXT (JSON) ---
${scenarioJson}
--- END SCENARIO CONTEXT ---

--- BEGIN SETUP LOCK ---
${lockJson}
--- END SETUP LOCK ---

--- BEGIN AGENT SUMMARY (display verbatim) ---
${agentSummary}
--- END AGENT SUMMARY ---`;

  // Pre-install Playwright browser binaries AND register the MCP server so
  // ALL Claude Code sessions (including the secret-setup micro-session) have
  // browser automation available.
  const instarRoot = findInstarRoot();
  console.log(pc.dim('  Preparing browser automation...'));

  // Step 1: Ensure .claude/settings.json has Playwright MCP registered
  ensurePlaywrightMcp(instarRoot);

  // Step 2: Pre-install Playwright browser binaries
  try {
    execFileSync('npx', ['-y', 'playwright', 'install', 'chromium'], {
      cwd: instarRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 120000,
    });
  } catch {
    // Non-fatal — wizard will fall back to manual if browser isn't available
    console.log(pc.dim('  (Browser automation may not be available — the wizard can still guide you manually)'));
  }

  // ── Antigravity pre-wizard (round-8 D78) ───────────────────────────
  // Before any agy session: signature check + quarantine removal, the Google
  // browser profile with ONE sign-in by the person, slot 1 signed in (both
  // homes) under a provisional agent id, and the install console bound as a
  // consent principal. Every agy session below runs in slot 1's tools home,
  // never in the person's own home.
  let agySlotHome: string | null = null;
  let agyGoogleAccount: string | null = null;
  let agyProvisionalId: string | null = null;
  if (framework === ANTIGRAVITY_CLI_FRAMEWORK) {
    const pre = await runAgyPreWizardStep(binaryPath, projectDir, instarRoot);
    if (!pre.ok) {
      console.log();
      console.log(pc.red(`  ${pre.message}`));
      console.log();
      process.exit(1);
    }
    agySlotHome = pre.toolsHome;
    agyGoogleAccount = pre.googleAccount;
    agyProvisionalId = pre.provisionalAgentId;
  }

  // ── Phase Gate: Secret Management ──────────────────────────────────
  // Structure > Willpower: secret management MUST be configured before the
  // main wizard. Uses a framework-native micro-session for a conversational
  // experience. Gate: main wizard won't start without backend.json.
  const secretContext = await ensureSecretBackend(binaryPath, framework, instarRoot, agySlotHome);

  // If Bitwarden session was saved by the secret-setup micro-session, pass it
  // as an env var so the main wizard can use it for credential restoration.
  const spawnEnv = { ...process.env };
  const bwSessionFile = path.join(os.homedir(), '.instar', 'secrets', '.bw-session');
  if (fs.existsSync(bwSessionFile)) {
    const bwSession = fs.readFileSync(bwSessionFile, 'utf-8').trim();
    if (bwSession) {
      spawnEnv.BW_SESSION = bwSession;
    }
  }

  // Wizard dispatch.
  //
  // For codex-cli and gemini-cli, use hybrid drivers: instar owns the
  // conversation flow via a state machine in src/commands/setup-wizard/.
  // Per-turn narrative is generated by bounded one-shot model calls;
  // structural prompts and side effects are driven by instar code. This is
  // the structural answer to non-Claude runtimes not following the Claude
  // setup SKILL.md's conversational contract.
  //
  // For framework === 'claude-code', keep the existing SKILL.md spawn path:
  // Claude follows the skill reliably and the wizard's content was authored
  // for it.
  if (framework === 'codex-cli') {
    const { runCodexWizard } = await import('./setup-wizard/codex-driver.js');
    await runCodexWizard({
      codexPath: codexPath!,
      projectDir,
      instarRoot,
    });
    return;
  }

  if (framework === ANTIGRAVITY_CLI_FRAMEWORK) {
    // The SAME setup-wizard skill as the Claude path, in one interactive agy
    // session (setup-wizard/agy-driver.ts).
    const { runAgyWizard } = await import('./setup-wizard/agy-driver.js');
    await runAgyWizard({
      agyPath: binaryPath,
      instarRoot,
      wizardContext: `The project to set up is at: ${projectDir}.${gitContext}${detectionContext}${secretContext}`,
      agyOnly: agyOnlyMachine,
      home: agySlotHome!,
    });
    // Round-9 D85: the install-time consent is captured HERE, by this process, on
    // the terminal after the wizard has exited — never by the wizard session.
    if (agyOnlyMachine) await captureAgyInstallConsent(projectDir, agyGoogleAccount);
    // Round-9 D87: the wizard has named the agent; move the provisional slot and
    // browser profile to it before the server's first boot (same-volume rename).
    if (agyProvisionalId) await handOverAgySlotAfterWizard(projectDir, agyProvisionalId, undefined, { agyPath: binaryPath, googleAccount: agyGoogleAccount });
    return;
  }

  if (framework === 'gemini-cli') {
    const { runGeminiWizard } = await import('./setup-wizard/gemini-driver.js');
    await runGeminiWizard({
      geminiPath: geminiPath!,
      projectDir,
      instarRoot,
    });
    return;
  }

  const wizardPrompt = `The project to set up is at: ${projectDir}.${gitContext}${detectionContext}${secretContext}`;
  const wizardSkillPath = path.join(instarRoot, '.claude', 'skills', 'setup-wizard', 'SKILL.md');
  const launchArgs: string[] = [
    '--dangerously-skip-permissions',
    `/setup-wizard ${wizardPrompt}`,
  ];
  const child = spawn(binaryPath, launchArgs, {
    cwd: instarRoot,
    stdio: 'inherit',
    env: spawnEnv,
  });

  return new Promise((resolve) => {
    child.on('close', () => {
      resolve();
    });
    child.on('error', (err) => {
      console.log();
      console.log(pc.red(`  Could not launch ${framework}: ${err.message}`));
      console.log(pc.dim(`  Make sure ${framework} is installed and accessible:`));
      console.log(`    ${pc.cyan('npm install -g @anthropic-ai/claude-code')}`);
      console.log();
      process.exit(1);
    });
  });
}

// ── Phase Gate: Secret Management ──────────────────────────────────────
// Structure > Willpower: secret management MUST be configured before the main
// wizard launches. We use a Claude Code micro-session (/secret-setup skill)
// for this — conversational, can explain options, can answer questions, can
// install and configure Bitwarden end-to-end. But SCOPED to one job.
//
// The gate: setup.ts won't launch the main wizard until backend.json exists.

/**
 * Ensure a secret backend is configured before the wizard launches.
 * Returns context string to pass to the wizard so it knows secrets are handled.
 *
 * If backend.json already exists → skip (returns existing choice as context).
 * If not → spawn a focused Claude Code session with the /secret-setup skill.
 *   Claude explains options, guides through Bitwarden install/login/unlock,
 *   configures the backend, and exits. Then we continue.
 */
/**
 * D78: run the Antigravity pre-wizard with the production ports. Exported for
 * the ordering test (the ports are injectable there).
 */
export async function runAgyPreWizardStep(
  agyPath: string,
  projectDir: string,
  instarRoot: string,
  portsOverride?: import('./setup-wizard/agyPreWizard.js').AgyPreWizardPorts,
): Promise<import('./setup-wizard/agyPreWizard.js').AgyPreWizardResult> {
  const { runAgyPreWizard, makeAgyPreWizardPorts } = await import('./setup-wizard/agyPreWizard.js');
  const stateDir = path.join(projectDir, '.instar');
  const ports = portsOverride ?? makeAgyPreWizardPorts({
    instarRoot,
    agyPath,
    stateDir,
    waitForEnter: async (prompt) => {
      const readline = await import('node:readline');
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      await new Promise<void>((resolve) => rl.question(`${prompt} `, () => { rl.close(); resolve(); }));
    },
  });
  return runAgyPreWizard({ agyPath, stateDir }, ports);
}

/**
 * D87: after the wizard names the agent (config.json projectName, else the
 * folder name — the same rule Config uses), hand the provisional slot over.
 * Exported for the test (ports injectable).
 */
export async function handOverAgySlotAfterWizard(
  projectDir: string,
  provisionalAgentId: string,
  portsOverride?: Partial<import('./setup-wizard/agySlotHandover.js').SlotHandoverPorts>,
  opts: { agyPath?: string; googleAccount?: string | null } = {},
): Promise<import('./setup-wizard/agySlotHandover.js').SlotHandoverResult> {
  const { handOverProvisionalSlot } = await import('./setup-wizard/agySlotHandover.js');
  const { agyHomeIntegrityDrift } = await import('../providers/adapters/antigravity-cli/admission.js');
  const stateDir = path.join(projectDir, '.instar');
  const realAgentId = agentIdForProject(projectDir);
  const poolFile = path.join(stateDir, 'subscription-pool.json');
  const r = await handOverProvisionalSlot({ provisionalAgentId, realAgentId, stateDir, googleAccount: opts.googleAccount ?? null }, {
    // P24: re-run the identity probe on the moved homes.
    ...(opts.agyPath ? {
      verifyIdentity: async (home: string, expected: string | null) => {
        const { verifyAgyHomeIdentity } = await import('../providers/adapters/antigravity-cli/policy.js');
        return (await verifyAgyHomeIdentity(opts.agyPath!, home, expected)).verdict;
      },
    } : {}),
    updatePoolRow: ({ from, to }) => {
      if (!fs.existsSync(poolFile)) return; // no row yet: the first boot creates it at the new path
      const text = fs.readFileSync(poolFile, 'utf8');
      if (!text.includes(from)) return;
      const tmp = `${poolFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, text.split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1)), { mode: 0o600 });
      fs.renameSync(tmp, poolFile);
    },
    recheckManifest: (home) => !fs.existsSync(home) || agyHomeIntegrityDrift(home) === null,
    // A18 (D87): every hand-over rename goes through SafeFsExecutor's slot-hand-over scope (audited;
    // both ends inside ~/.instar/accounts or this agent's playwright-profiles; same volume; never copies).
    rename: (from: string, to: string) => {
      const accountsRoot = portsOverride?.accountsRoot ?? path.join(os.homedir(), '.instar', 'accounts');
      SafeFsExecutor.safeRenameSlotHandoverSync(from, to, {
        operation: 'agy-slot-handover',
        allowedRoots: [accountsRoot, path.join(stateDir, 'state', 'playwright-profiles')],
      });
    },
    // P19: close setup's Google browser window before its profile folder moves.
    closeProfile: async (profileDir) => {
      const closer = path.join(stateDir, 'scripts', 'browser', 'chrome-close.sh');
      if (!fs.existsSync(closer)) return;
      const { execFile } = await import('node:child_process');
      await new Promise<void>((resolve) => { execFile(closer, [profileDir], { timeout: 30_000 }, () => resolve()); });
    },
    log: (l) => console.log(l),
    ...portsOverride,
  });
  if (!r.ok && r.reason !== 'same-id') {
    console.log();
    console.log(pc.yellow(`  ${r.message}`));
    console.log(pc.dim('  Your agent will ask to sign Antigravity in again when it starts.'));
  }
  return r;
}

/** The agent id setup's later steps use: config.json projectName, else the folder name (Config's rule). */
export function agentIdForProject(projectDir: string): string {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(projectDir, '.instar', 'config.json'), 'utf8')) as { projectName?: unknown };
    if (typeof cfg.projectName === 'string' && cfg.projectName) return cfg.projectName;
  } catch { /* @silent-fallback-ok — Config's own fallback is the folder name */ }
  return path.basename(path.resolve(projectDir));
}

/**
 * P19: discard anything typed ahead (during the wizard) before the yes/no, so a
 * queued keystroke cannot answer it. Reads and drops what is buffered for a
 * short moment, then leaves the terminal as it was.
 */
export async function flushTerminalTypeahead(stdin: NodeJS.ReadStream = process.stdin, settleMs = 150): Promise<number> {
  if (!stdin.isTTY) return 0;
  let dropped = 0;
  const wasRaw = stdin.isRaw === true;
  const drop = (chunk: Buffer | string) => { dropped += chunk.length; };
  try {
    stdin.setRawMode?.(true);
    stdin.on('data', drop);
    stdin.resume();
    await new Promise<void>((r) => { const t = setTimeout(r, settleMs); t.unref?.(); });
    let c: unknown;
    while ((c = stdin.read()) !== null) dropped += (c as Buffer).length;
  } finally {
    stdin.off('data', drop);
    stdin.pause();
    stdin.setRawMode?.(wasRaw);
  }
  return dropped;
}

/**
 * D85 + P19 + D112: one terminal yes/no with the exact ask wording, after a
 * typeahead flush. The token stays in this process's memory; a yes writes the
 * consent receipt into the vault record beside the key and nothing else (the
 * key itself is created at the server's first boot). Exported for the test
 * (the `ask` and `writeConsent` ports are injectable).
 */
export async function captureAgyInstallConsent(
  projectDir: string,
  googleAccount: string | null,
  ask?: (question: string) => Promise<'yes' | 'no'>,
  writeConsentOverride?: (r: import('../providers/gemini-internal/internalKeyRecords.js').GeminiInternalConsentReceipt) => void,
): Promise<'yes' | 'no'> {
  const { captureInstallConsent } = await import('../providers/adapters/antigravity-cli/internalKeyAsk.js');
  const { AGY_ONLY_DECLINE_REPLY } = await import('../providers/adapters/antigravity-cli/internalProviderRoutes.js');
  const stateDir = path.join(projectDir, '.instar');
  const terminalAsk = async (question: string): Promise<'yes' | 'no'> => {
    const readline = await import('node:readline');
    for (;;) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const a = await new Promise<string>((resolve) => rl.question(`\n  ${question}\n\n  Type yes or no: `, (x) => { rl.close(); resolve(x); }));
      const t = a.trim().toLowerCase();
      if (t === 'yes' || t === 'y') return 'yes';
      if (t === 'no' || t === 'n') return 'no';
    }
  };
  const writeConsent = writeConsentOverride ?? (await (async () => {
    const { SecretStore } = await import('../core/SecretStore.js');
    const { GeminiInternalKeyRecords, GEMINI_INTERNAL_RECORD_SECRET_NAME } = await import('../providers/gemini-internal/internalKeyRecords.js');
    let forceFileKey: boolean | undefined;
    try { forceFileKey = (JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf8')) as { secrets?: { forceFileKey?: boolean } }).secrets?.forceFileKey; } catch { forceFileKey = undefined; } // @silent-fallback-ok — default vault
    const vault = () => new SecretStore({ stateDir, forceFileKey });
    const records = new GeminiInternalKeyRecords({
      read: () => { const v = vault().get(GEMINI_INTERNAL_RECORD_SECRET_NAME); return typeof v === 'string' ? v : null; },
      write: (json) => { vault().set(GEMINI_INTERNAL_RECORD_SECRET_NAME, json); },
    });
    return (r: import('../providers/gemini-internal/internalKeyRecords.js').GeminiInternalConsentReceipt) => { records.writeConsent(r); };
  })());
  const out = await captureInstallConsent({
    stateDir, googleAccount, agentId: agentIdForProject(projectDir),
    ask: ask ?? terminalAsk,
    beforeAsk: ask ? undefined : async () => { await flushTerminalTypeahead(); },
    writeConsent,
  });
  console.log(out.answer === 'yes'
    ? pc.green('  Thanks. Your agent will set up the free Gemini key when it first starts.')
    : pc.dim(`  ${AGY_ONLY_DECLINE_REPLY}`));
  return out.answer;
}

async function ensureSecretBackend(
  binaryPath: string,
  framework: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework,
  instarRoot: string,
  agySlotHome: string | null = null,
): Promise<string> {
  const backendFile = path.join(os.homedir(), '.instar', 'secrets', 'backend.json');

  // Check if already configured
  if (fs.existsSync(backendFile)) {
    try {
      const pref = JSON.parse(fs.readFileSync(backendFile, 'utf-8'));
      const backend = pref.backend as SecretBackend;
      console.log(`  ${pc.green('✓')} Secret management: ${formatBackendName(backend)}`);

      // If Bitwarden, check for saved session and try to restore it
      let bwSessionContext = '';
      if (backend === 'bitwarden') {
        const sessionFile = path.join(os.homedir(), '.instar', 'secrets', '.bw-session');
        if (fs.existsSync(sessionFile)) {
          const savedSession = fs.readFileSync(sessionFile, 'utf-8').trim();
          if (savedSession) {
            bwSessionContext = ` BW_SESSION is available — Bitwarden vault is unlocked.`;
          }
        }
      }

      return ` SECRET_BACKEND_CONFIGURED="${backend}". Secret management is already set up — skip Phase 2.5.${bwSessionContext}`;
    } catch {
      // Corrupted file — fall through to micro-session
    }
  }

  // Not configured — launch Claude Code micro-session for secret setup
  console.log();
  console.log(pc.bold('  Secret Management'));
  console.log(pc.dim('  Your agent needs a way to store secrets securely.'));
  console.log(pc.dim('  Let me walk you through the options...'));
  console.log();

  // Spawn a focused micro-session for secret setup. For Claude, this is the
  // /secret-setup slash-command on the SKILL. For Codex (no slash commands),
  // point at the skill file content via prose so the wizard reads and
  // executes the same instructions.
  const secretSkillPath = path.join(instarRoot, '.claude', 'skills', 'secret-setup', 'SKILL.md');
  // Gemini, like Codex, has no slash commands, so it reads the skill file via
  // prose (the canonical one-shot `-m <model> --approval-mode default -p <prompt>`).
  const secretArgs: string[] = framework === 'codex-cli'
    ? [
        'exec',
        '--dangerously-bypass-approvals-and-sandbox',
        '-m', WIZARD_CODEX_MODEL,
        `Read ${secretSkillPath} and follow its instructions to configure a secret backend for this user.`,
      ]
    : framework === 'gemini-cli'
      ? [
          '-m', 'gemini-2.5-flash',
          '--approval-mode', 'default',
          '-p',
          `Read ${secretSkillPath} and follow its instructions to configure a secret backend for this user.`,
        ]
      : ['--dangerously-skip-permissions', '/secret-setup'];
  if (framework === ANTIGRAVITY_CLI_FRAMEWORK) {
    // Interactive agy session reading the same skill file (agy-driver.ts).
    const { buildAgySecretSetupLaunch, runAgyInteractive } = await import('./setup-wizard/agy-driver.js');
    if (!agySlotHome) throw new Error('the Antigravity setup session needs its signed-in account home (pre-wizard step)');
    await runAgyInteractive(buildAgySecretSetupLaunch(binaryPath, instarRoot, agySlotHome));
  } else {
    const child = spawn(binaryPath, secretArgs, {
      cwd: instarRoot,
      stdio: 'inherit',
    });

    await new Promise<void>((resolve) => {
      child.on('close', () => resolve());
      child.on('error', () => resolve());
    });
  }

  // Verify the micro-session did its job — backend.json must exist now
  if (fs.existsSync(backendFile)) {
    try {
      const pref = JSON.parse(fs.readFileSync(backendFile, 'utf-8'));
      const backend = pref.backend as SecretBackend;
      console.log();
      console.log(`  ${pc.green('✓')} Secret management: ${formatBackendName(backend)}`);

      let bwSessionContext = '';
      if (backend === 'bitwarden') {
        const sessionFile = path.join(os.homedir(), '.instar', 'secrets', '.bw-session');
        if (fs.existsSync(sessionFile)) {
          bwSessionContext = ` BW_SESSION is available — Bitwarden vault is unlocked.`;
        }
      }

      return ` SECRET_BACKEND_CONFIGURED="${backend}". Secret management configured. Skip Phase 2.5.${bwSessionContext}`;
    } catch {
      // Fall through
    }
  }

  // Micro-session didn't configure a backend — fall back to local
  console.log();
  console.log(pc.yellow('  Secret setup was not completed. Using local encrypted store as default.'));
  console.log(pc.dim('  You can change this later via: instar secrets backend bitwarden'));
  console.log();

  const { SecretManager } = await import('../core/SecretManager.js');
  const mgr = new SecretManager({ agentName: '_setup' });
  mgr.configureBackend('local');

  return ` SECRET_BACKEND_CONFIGURED="local". Secret setup micro-session did not complete — defaulted to local encrypted store. Skip Phase 2.5.`;
}

/**
 * Build a pre-formatted agent summary from discovery data.
 * This is deterministic — the wizard displays it verbatim instead of
 * trying to enumerate agents from JSON (which LLMs do unreliably).
 *
 * Includes inline numbered options so the user can type their choice.
 * AskUserQuestion is NOT used — its overlay hides the summary text.
 */
function buildAgentSummary(discovery: SetupDiscoveryContext): string {
  const lines: string[] = [];

  const localAgents = discovery.merged_agents.filter(a => a.source === 'local' || a.source === 'both');
  const githubOnly = discovery.merged_agents.filter(a => a.source === 'github');

  // Restorable = github-only agents + 'both' agents not in current directory
  const restorable = discovery.merged_agents.filter(a =>
    a.source === 'github' || (a.source === 'both' && !discovery.current_dir_agent?.exists)
  );

  if (localAgents.length === 0 && githubOnly.length === 0) {
    lines.push('No existing agents found. Let\'s set up a new one.');
    return lines.join('\n');
  }

  lines.push('I found some existing agents.');
  lines.push('');

  if (localAgents.length > 0) {
    lines.push('Already running on this machine:');
    for (const agent of localAgents) {
      const details: string[] = [];
      if (agent.port) details.push(`port ${agent.port}`);
      if (agent.userCount) details.push(`${agent.userCount} user${agent.userCount !== 1 ? 's' : ''}`);
      const detailStr = details.length > 0 ? ` (${details.join(', ')})` : '';
      const backupNote = agent.source === 'both' && agent.repo ? `, backed up to ${agent.repo}` : '';
      lines.push(`- ${agent.name}${detailStr} — already set up${backupNote}`);
    }
    lines.push('');
  }

  if (githubOnly.length > 0) {
    lines.push('Available to restore from GitHub:');
    for (const agent of githubOnly) {
      const repoStr = agent.repo ? ` (${agent.repo})` : '';
      lines.push(`- ${agent.name}${repoStr}`);
    }
    lines.push('');
  }

  // Build inline numbered options
  lines.push('What would you like to do?');
  lines.push('');

  let optNum = 1;
  for (const agent of restorable) {
    const repoStr = agent.repo ? ` from ${agent.repo}` : '';
    lines.push(`${optNum}. Restore ${agent.name} — clone${repoStr} and set it up here`);
    optNum++;
  }
  lines.push(`${optNum}. Start fresh — create a brand new agent`);
  lines.push('');
  lines.push('Type a number or describe what you\'d like to do.');

  return lines.join('\n');
}

function formatBackendName(backend: SecretBackend): string {
  switch (backend) {
    case 'bitwarden': return 'Bitwarden';
    case 'local': return 'Local encrypted store';
    case 'manual': return 'Manual (paste when prompted)';
  }
}

/**
 * Register the Playwright MCP server so Claude Code has browser automation
 * available when spawned for the setup wizard.
 *
 * Claude Code loads MCP servers from THREE places (NOT .claude/settings.json):
 *   1. ~/.claude.json — user scope (top-level mcpServers) or local scope
 *      (projects["/abs/path"].mcpServers) — NO trust dialog needed
 *   2. .mcp.json in project root — project scope — requires trust acceptance
 *
 * We register in BOTH places for robustness:
 *   - ~/.claude.json local scope: guaranteed to work, no trust dialog
 *   - .mcp.json: works if trust is pre-accepted or enableAllProjectMcpServers
 */
function ensurePlaywrightMcp(dir: string): void {
  const absDir = path.resolve(dir);

  // ── 1. Register in ~/.claude.json at local scope (most reliable) ──
  const claudeJsonPath = path.join(os.homedir(), '.claude.json');
  try {
    let claudeJson: Record<string, unknown> = {};
    if (fs.existsSync(claudeJsonPath)) {
      claudeJson = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf-8'));
    }

    // Ensure projects map exists
    if (!claudeJson.projects || typeof claudeJson.projects !== 'object') {
      claudeJson.projects = {};
    }
    const projects = claudeJson.projects as Record<string, Record<string, unknown>>;

    // Ensure project entry exists
    if (!projects[absDir]) {
      projects[absDir] = {};
    }
    const projectEntry = projects[absDir];

    // Register Playwright MCP at local scope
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

    // Pre-accept trust so .mcp.json servers also load without a dialog
    projectEntry.hasTrustDialogAccepted = true;

    // Write atomically
    const tmpPath = `${claudeJsonPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(claudeJson, null, 2));
    fs.renameSync(tmpPath, claudeJsonPath);
  } catch {
    // Non-fatal — .mcp.json fallback below
  }

  // ── 2. Also create .mcp.json in the project root (belt-and-suspenders) ──
  const mcpJsonPath = path.join(dir, '.mcp.json');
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

  // ── 3. Register in ~/.codex/config.toml (for Codex-runtime agents) ──
  // Codex reads MCP servers from ~/.codex/config.toml under
  // [mcp_servers."<name>"] sections. We append a Playwright section
  // if one doesn't already exist. Idempotent — re-runs are safe.
  ensureCodexPlaywrightMcp();
}

/**
 * Idempotently register the Playwright MCP server in
 * ~/.codex/config.toml so codex-runtime agentic sessions can drive
 * browser automation (used by the v1.2.17 Telegram setup primary
 * path). Skips silently if Codex isn't installed (no config dir).
 *
 * TOML is appended hand-rolled rather than parsed: we just check
 * for the section header and add it if missing. Codex's config is
 * regular TOML; an extra section at EOF is a no-op for unrelated
 * config values.
 *
 * Exported for unit testing.
 */
export function ensureCodexPlaywrightMcp(): void {
  const codexConfigPath = path.join(os.homedir(), '.codex', 'config.toml');
  if (!fs.existsSync(path.dirname(codexConfigPath))) return;
  try {
    let content = '';
    if (fs.existsSync(codexConfigPath)) {
      content = fs.readFileSync(codexConfigPath, 'utf-8');
      if (/\[mcp_servers\.(?:"playwright"|playwright)\]/.test(content)) return;
    }
    const block = `\n[mcp_servers."playwright"]\nkind = "stdio"\ncommand = "npx"\nargs = ["-y", "@playwright/mcp@latest"]\n`;
    const next = content + (content.length > 0 && !content.endsWith('\n') ? '\n' : '') + block;
    const tmpPath = `${codexConfigPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, next);
    fs.renameSync(tmpPath, codexConfigPath);
  } catch {
    // Non-fatal — Codex-agentic Telegram will fall back to manual
    // setup if Playwright isn't reachable from the codex session.
  }
}

/**
 * Find the root of the instar package (where .claude/skills/ lives).
 * Works whether running from source, linked global, or node_modules.
 */
function findInstarRoot(): string {
  // Walk up from this file to find package.json with name "instar"
  let dir = __dirname;
  while (dir !== path.dirname(dir)) {
    const pkgPath = path.join(dir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        if (pkg.name === 'instar') return dir;
      } catch { /* continue */ }
    }
    dir = path.dirname(dir);
  }
  // Fallback: assume we're in dist/commands/ — go up to root
  return path.resolve(__dirname, '..', '..');
}

// ── Auto-Start on Login ─────────────────────────────────────────

/**
 * Install auto-start so the agent's lifeline process starts on login.
 * macOS: LaunchAgent plist in ~/Library/LaunchAgents/
 * Linux: systemd user service in ~/.config/systemd/user/
 *
 * Returns true if auto-start was installed successfully.
 */

/**
 * Whether the real `launchctl bootout/bootstrap` (loading a plist into the live
 * user launchd) is allowed. Skipped under a test runner (vitest auto-sets
 * `VITEST`) or when `INSTAR_SKIP_LAUNCHCTL_LOAD` is set — so a unit test that
 * exercises the plist-WRITING path (e.g. the init→join handoff test) never
 * loads a tmpdir-pointed plist into the operator's real launchd and leaves
 * stale `status 78` entries behind (test-hygiene fix, MM-Bootstrap Track C
 * follow-up). The plist file is still written/removed; only the live load is
 * gated, so the unit-under-test (the plist content) is unaffected.
 */
export function launchctlLoadAllowed(): boolean {
  return !process.env.VITEST && !process.env.INSTAR_SKIP_LAUNCHCTL_LOAD;
}

export function macOSAutoStartLoadCommands(
  label: string,
  plistPath: string,
  uid: number,
): Array<[string, string[]]> {
  const domain = `gui/${uid}`;
  return [
    ['launchctl', ['bootout', domain, plistPath]],
    ['launchctl', ['enable', `${domain}/${label}`]],
    ['launchctl', ['bootstrap', domain, plistPath]],
  ];
}

/**
 * True when a LaunchAgent plist should be regenerated to run the lifeline
 * supervisor: Telegram is configured but the plist starts the bare server
 * (how `instar join` installs a standby that had no Telegram config yet).
 */
export function autoStartNeedsLifeline(plistContent: string, hasTelegramConfigured: boolean): boolean {
  return hasTelegramConfigured && !plistContent.includes('<string>lifeline</string>');
}

export function installAutoStart(
  projectName: string,
  projectDir: string,
  hasTelegram: boolean,
  opts: { force?: boolean; noStart?: boolean } = {},
): boolean {
  const platform = process.platform;

  // Test-agent leak guard (docs/specs/test-agent-leak-guard.md). EVERY writer of
  // the autostart unit funnels through here — the CLI, the server and lifeline
  // startup self-heals, and the PostUpdateMigrator regenerations — so this one
  // check covers them all. A throwaway agent (temp-folder project, sandboxed
  // HOME, or a recorded throwaway marker) must never load a keep-alive job into
  // the REAL user launchd/systemd: the domain belongs to the account, not to
  // $HOME, and launchd then runs the job with the account's real HOME and login.
  // The check-and-write runs under the same per-agent lock as the expiry
  // teardown, so an install can never cross a teardown in progress.
  const locked = withTeardownLock(projectDir, () => {
    // Always available (create-agent-accounts-and-always-on §B.5): while a LaunchDaemon runs this
    // agent, its per-user LaunchAgent stays off. --force does not override this: two copies of one
    // agent would fight over its state folder.
    const aaRefusal = platform === 'darwin' ? alwaysAvailableRefusal(projectName) : null;
    if (aaRefusal && opts.noStart) {
      // An update refreshing the boot wrapper (noStart): the daemon runs that same wrapper, so it is
      // refreshed; the per-user plist is left where the helper put it and nothing is loaded. Recovery
      // bindings are restaged the next time the per-user start item is installed (after turn-off).
      setLastAutoStartRefusal(null);
      installBootWrapper(projectDir);
      return true;
    }
    const refusal = aaRefusal ?? autoStartRefusalReason(projectDir, { force: opts.force });
    setLastAutoStartRefusal(refusal);
    if (refusal) return false;
    if (platform === 'darwin') {
      return installMacOSLaunchAgent(projectName, projectDir, hasTelegram, opts.noStart === true);
    } else if (platform === 'linux') {
      return installLinuxSystemdService(projectName, projectDir, hasTelegram, opts.noStart === true);
    }
    // Windows or other — no auto-start support yet
    return false;
  });
  if (!locked.ran) {
    setLastAutoStartRefusal('a throwaway-agent teardown is in progress for this agent');
    return false;
  }
  return locked.value;
}

/**
 * Remove auto-start for a project.
 */
export function uninstallAutoStart(projectName: string): boolean {
  const platform = process.platform;

  if (platform === 'darwin') {
    const label = `ai.instar.${projectName}`;
    const plistPath = path.join(os.homedir(), 'Library', 'LaunchAgents', `${label}.plist`);

    // Unload if loaded
    try {
      execFileSync('launchctl', ['bootout', `gui/${process.getuid?.() ?? 501}`, plistPath], { stdio: 'ignore' });
    } catch { /* not loaded */ }

    // Remove file
    try {
      SafeFsExecutor.safeUnlinkSync(plistPath, { operation: 'src/commands/setup.ts:590' });
      return true;
    } catch {
      return false;
    }
  } else if (platform === 'linux') {
    const serviceName = `instar-${projectName}.service`;
    const servicePath = path.join(os.homedir(), '.config', 'systemd', 'user', serviceName);

    try {
      execFileSync('systemctl', ['--user', 'disable', serviceName], { stdio: 'ignore' });
      execFileSync('systemctl', ['--user', 'stop', serviceName], { stdio: 'ignore' });
    } catch { /* not loaded */ }

    try {
      SafeFsExecutor.safeUnlinkSync(servicePath, { operation: 'src/commands/setup.ts:606' });
      execFileSync('systemctl', ['--user', 'daemon-reload'], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

function findNodePath(): string {
  try {
    return execFileSync('which', ['node'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return '/usr/local/bin/node';
  }
}

/**
 * Resolve multiple candidate node paths for robustness.
 * Returns all valid node binary paths found on this system, ordered by preference.
 * Used to create fallback-aware boot wrappers that survive NVM/asdf version switches.
 */
function resolveNodeCandidates(): string[] {
  const candidates = new Set<string>();

  // 1. Current session's node (most likely correct)
  try {
    const current = execFileSync('which', ['node'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    if (current && fs.existsSync(current)) candidates.add(current);
  } catch { /* not found */ }

  // 1b. Every PATH entry, not only the first `which node` result. The first
  // result can be this agent's own .instar/bin/node symlink. If that symlink is
  // being repaired, selecting it as its own target creates a self-loop and
  // makes the agent unbootable. A later PATH entry commonly contains the real
  // NVM/asdf/Homebrew binary we need.
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, 'node');
    if (fs.existsSync(candidate)) candidates.add(candidate);
  }

  // 2. process.execPath — the node that's running THIS process right now
  if (fs.existsSync(process.execPath)) candidates.add(process.execPath);

  // 3. Well-known stable paths (survive NVM/asdf switches)
  const wellKnown = [
    '/opt/homebrew/bin/node',        // Apple Silicon homebrew
    '/usr/local/bin/node',           // Intel homebrew / manual install
    '/usr/bin/node',                 // System node (rare on macOS)
  ];
  for (const p of wellKnown) {
    if (fs.existsSync(p)) candidates.add(p);
  }

  // 4. Homebrew cellar (follows any installed version)
  try {
    const brewPrefix = execFileSync('brew', ['--prefix', 'node'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 5000,
    }).trim();
    const brewNode = path.join(brewPrefix, 'bin', 'node');
    if (fs.existsSync(brewNode)) candidates.add(brewNode);
  } catch { /* brew not installed or node not installed via brew */ }

  return [...candidates];
}

/** Remove the managed symlink itself from the target candidate set. */
export function excludeManagedNodeSymlink(candidates: string[], symlinkPath: string): string[] {
  const managed = path.resolve(symlinkPath);
  return candidates.filter((candidate) => path.resolve(candidate) !== managed);
}

/**
 * Test whether a given node binary can actually load a native module
 * (e.g. better-sqlite3's compiled .node binary). Returns false on any
 * failure — wrong ABI, missing file, spawn error.
 *
 * This is the empirical ABI check: rather than hardcoding which Node
 * majors better-sqlite3 supports, we ask the actual binary to load the
 * actual module. A Node whose NODE_MODULE_VERSION doesn't match the
 * prebuilt fails here.
 */
function nodeCanLoadNativeModule(nodePath: string, nativeModulePath: string): boolean {
  try {
    execFileSync(nodePath, ['-e', `require(${JSON.stringify(nativeModulePath)})`], {
      stdio: 'ignore',
      timeout: 10_000,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Pick the most durable node path from candidates.
 *
 * Prefers stable, non-versioned paths (e.g. /opt/homebrew/bin/node) over
 * version-specific paths (e.g. /opt/homebrew/opt/node@20/bin/node) because
 * version-specific paths disappear when that version is uninstalled — causing
 * the symlink to break and the agent to become unrecoverable.
 *
 * ABI-AWARENESS (the recurring-SQLite-bane fix): when `nativeModulePath`
 * is given and exists, candidates are first filtered to those that can
 * actually LOAD that native module. This prevents the durability heuristic
 * from picking a node major (e.g. Node 25 via the stable /opt/homebrew/bin
 * symlink) that has no matching better-sqlite3 prebuilt and won't compile
 * from source — the failure that broke SQLite on every `brew upgrade`.
 * Durability is still preferred, but only WITHIN the ABI-compatible set.
 * If NO candidate is compatible, we fall back to the durability-only choice
 * (better a present-but-degraded node than no node at all).
 */
/**
 * Pure, testable core of durable-node selection.
 *
 * @param candidates   ordered candidate node paths
 * @param isUsable     predicate: does this path exist + run? (IO injected)
 * @param isCompatible optional predicate: can this node load the native
 *                     module? When provided and at least one candidate is
 *                     compatible, the pool is narrowed to compatible nodes
 *                     BEFORE the durability heuristic runs. When NO candidate
 *                     is compatible, the durability-only pool is used (better
 *                     a present-but-degraded node than none).
 */
export function selectDurableNode(
  candidates: string[],
  isUsable: (nodePath: string) => boolean,
  isCompatible?: (nodePath: string) => boolean,
): string | undefined {
  const stablePrefixes = [
    '/opt/homebrew/bin/',        // Apple Silicon homebrew — updated by `brew upgrade`
    '/usr/local/bin/',           // Intel homebrew / manual installs
  ];
  const versionSpecificPattern = /node@\d|\/Cellar\/node\/|\/\.asdf\/installs\/|\/\.nvm\/versions\//;

  let pool = candidates.filter(isUsable);
  if (isCompatible) {
    const compatible = pool.filter(isCompatible);
    if (compatible.length > 0) pool = compatible;
  }

  for (const prefix of stablePrefixes) {
    const match = pool.find(c => c.startsWith(prefix) && !versionSpecificPattern.test(c));
    if (match) return match;
  }
  const nonVersioned = pool.find(c => !versionSpecificPattern.test(c));
  if (nonVersioned) return nonVersioned;
  return pool[0];
}

function pickDurableNodePath(candidates: string[], nativeModulePath?: string): string | undefined {
  const isUsable = (p: string) => fs.existsSync(p);
  const isCompatible = nativeModulePath && fs.existsSync(nativeModulePath)
    ? (p: string) => nodeCanLoadNativeModule(p, nativeModulePath)
    : undefined;
  return selectDurableNode(candidates, isUsable, isCompatible);
}

/**
 * Create or update a stable node symlink at .instar/bin/node.
 *
 * The plist references this symlink instead of a hardcoded node path.
 * This way, when node moves (NVM switch, homebrew upgrade), we only
 * need to update the symlink — not regenerate the entire plist.
 *
 * Returns the symlink path.
 */
export function ensureStableNodeSymlink(projectDir: string, beforeWrite?:(target:string)=>void): string {
  if(!beforeWrite&&preserveRecoveryBootstrap(projectDir))return path.join(projectDir,'.instar','bin','node');
  if(beforeWrite)assertRecoveryBootstrapWrite(projectDir);
  const binDir = path.join(projectDir, '.instar', 'bin');
  const symlinkPath = path.join(binDir, 'node');

  fs.mkdirSync(binDir, { recursive: true });

  // The shadow-install's better-sqlite3 native binary — the ABI anchor.
  // pickDurableNodePath uses it to avoid selecting a node major that can't
  // load it (the recurring-SQLite-bane fix).
  const nativeModulePath = path.join(
    projectDir, '.instar', 'shadow-install', 'node_modules',
    'better-sqlite3', 'build', 'Release', 'better_sqlite3.node',
  );
  const nativeModuleExists = fs.existsSync(nativeModulePath);

  // Resolve all available node paths and pick the most durable ABI-compatible one
  const candidates = excludeManagedNodeSymlink(resolveNodeCandidates(), symlinkPath);
  const fallback = findNodePath();
  const durablePath = pickDurableNodePath(candidates, nativeModulePath)
    ?? (path.resolve(fallback) !== path.resolve(symlinkPath) ? fallback : undefined);
  if (!durablePath) {
    throw new Error(`No real Node binary found outside managed symlink ${symlinkPath}`);
  }

  beforeWrite?.(path.resolve(durablePath));
  // Check if symlink exists and already points to a valid target.
  try {
    const target = fs.readlinkSync(symlinkPath);
    if (fs.existsSync(target)) {
      // Already on the chosen durable path — but ALSO verify it can load the
      // native module. A symlink whose `node --version` works but which can't
      // load better-sqlite3 (Node-major drift after `brew upgrade`) must be
      // re-pointed, even though it "works" in the naive sense. This is the
      // gap that let SQLite silently break: the old check only compared paths.
      if (target === durablePath) {
        if (!nativeModuleExists || nodeCanLoadNativeModule(target, nativeModulePath)) {
          return symlinkPath;
        }
        // target === durablePath but it can't load the module AND a better
        // candidate isn't available (pickDurableNodePath already preferred
        // compatible ones). Fall through to rewrite + record; the degradation
        // surfaces separately. Re-pointing to the same path is a harmless no-op
        // but we still refresh node-candidates.json below.
      }
    }
  } catch { /* symlink doesn't exist or is broken */ }

  // Create/update the symlink
  try {
    SafeFsExecutor.safeUnlinkSync(symlinkPath, { operation: 'src/commands/setup.ts:735' });
  } catch { /* didn't exist */ }
  fs.symlinkSync(durablePath, symlinkPath);

  // Also write the candidate list for the JS boot wrapper's fallback logic
  fs.writeFileSync(
    path.join(binDir, 'node-candidates.json'),
    JSON.stringify({ primary: durablePath, candidates, updatedAt: new Date().toISOString() }, null, 2),
  );

  return symlinkPath;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generate and install boot wrapper scripts that resolve the shadow install
 * binary at runtime. This ensures machine reboots pick up the auto-updated
 * version instead of the version that was global at setup time.
 *
 * The shadow install is the sole source of truth — no fallback to global.
 * If the shadow install is missing, the wrapper fails loudly instead of
 * silently running a stale global binary (which causes version confusion).
 *
 * Two wrappers are generated:
 *   - instar-boot.sh  — bash wrapper for manual use / Linux systemd
 *   - instar-boot.js  — Node.js wrapper for macOS launchd (avoids /bin/bash TCC)
 *
 * On macOS, launchd spawns /bin/bash without Full Disk Access permissions,
 * causing "Operation not permitted" when accessing project directories.
 * Using node directly as the plist entry point bypasses this because
 * user-installed binaries (homebrew, nvm) are not subject to TCC restrictions.
 */
export function installBootWrapper(projectDir: string, beforeWrite?:(js:string,sh:string)=>void): { sh: string; js: string } {
  const stateDir = path.join(projectDir, '.instar');
  const shPath = path.join(stateDir, 'instar-boot.sh');

  // Always write .cjs. Node treats .cjs as CommonJS regardless of the parent
  // package.json "type" field, so the wrapper's require() calls work in both
  // type=module and type=commonjs projects.
  //
  // History: this function used to pick .js vs .cjs based on package.json and
  // DELETE the alt extension. That created a fatal failure mode: if the plist
  // was generated when package.json had no "type": "module", it referenced .js;
  // then if "type": "module" was later added (e.g., via an upgrade that touched
  // package.json), the next installBootWrapper call deleted the .js file the
  // plist still pointed at, killing launchd's ability to spawn the agent. None
  // of the downstream self-heal (ServerSupervisor preflight, sqlite rebuild,
  // INSTAR_SUPERVISED detection) ever ran because the boot wrapper itself was
  // gone. See PR description for the on-the-ground failure (echo, 2026-05-20).
  //
  // The `.js` field name on the return value is preserved for caller compat;
  // it now always contains a .cjs path.
  const jsPath = path.join(stateDir, 'instar-boot.cjs');

  const shadowCli = path.join(stateDir, 'shadow-install', 'node_modules', 'instar', 'dist', 'cli.js');

  const shadowDir = path.join(stateDir, 'shadow-install');

  const crashFile = path.join(stateDir, 'state', 'boot-crashes.txt');

  // The restore helper lives beside the wrappers, outside the shadow install, so it
  // survives the loss it repairs (docs/specs/watchdog-heal-keeps-version.md).
  const restoreHelper = path.join(stateDir, 'instar-shadow-restore.mjs');

  // ── Bash wrapper (for manual use, Linux systemd, backward compat) ──
  const bashWrapper = `#!/bin/bash
# Instar boot wrapper — generated by 'instar setup'
# Shadow install is the sole source of truth. No global fallback.
SHADOW="${shadowCli}"
SHADOW_DIR="${shadowDir}"
CRASH_FILE="${crashFile}"
PAIRING_POLICY_STATE_DIR="${stateDir}"

${bootPairingPolicyBashSource()}
if [ ! -d "$SHADOW_DIR" ] && [ -f "$SHADOW_DIR.previous/node_modules/instar/dist/cli.js" ]; then
  # On a host restricted by its machine-local pairing policy, a predecessor that does not carry
  # the policy capability is NOT promoted (no reinstall, no start): starting it would release the policy.
  PAIRING_POLICY_PREV_PKG="$SHADOW_DIR.previous/node_modules/instar/package.json"
  PAIRING_POLICY_PREV="$(pairing_policy_build_marker "$PAIRING_POLICY_PREV_PKG")"
  case "$PAIRING_POLICY_PREV" in
    capable*) ;;
    *)
      if pairing_policy_host_may_be_restricted "$PAIRING_POLICY_STATE_DIR"; then
        PAIRING_POLICY_MSG=${JSON.stringify(BOOT_POLICY_HOLD_MESSAGE)}
        echo "[instar-boot] SECURITY: pairing-policy restore hold — $PAIRING_POLICY_MSG" >&2
        PAIRING_POLICY_VERSION="$(echo "$PAIRING_POLICY_PREV" | awk '{print $2}')"
        if [ -n "$PAIRING_POLICY_VERSION" ]; then PAIRING_POLICY_VERSION_JSON="\\"$PAIRING_POLICY_VERSION\\""; else PAIRING_POLICY_VERSION_JSON=null; fi
        PAIRING_POLICY_LOG="$PAIRING_POLICY_STATE_DIR/logs/pairing-policy-hold.jsonl"
        PAIRING_POLICY_HEAD="$(printf '{"severity":"security","kind":"machine-pairing-policy-hold","stage":"restore","source":"boot-wrapper","buildPackageJson":"%s","buildVersion":%s' "$PAIRING_POLICY_PREV_PKG" "$PAIRING_POLICY_VERSION_JSON")"
        PAIRING_POLICY_LAST="$(tail -n 1 "$PAIRING_POLICY_LOG" 2>/dev/null || true)"
        case "$PAIRING_POLICY_LAST" in
          "$PAIRING_POLICY_HEAD"*) ;;
          *)
            mkdir -p "$PAIRING_POLICY_STATE_DIR/logs" 2>/dev/null
            printf '%s,"message":"%s","at":"%s"}\\n' "$PAIRING_POLICY_HEAD" "$PAIRING_POLICY_MSG" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$PAIRING_POLICY_LOG" 2>/dev/null
            ;;
        esac
        PAIRING_POLICY_SLEEP="$INSTAR_BOOT_POLICY_HOLD_SLEEP_SEC"
        case "$PAIRING_POLICY_SLEEP" in ''|*[!0-9]*) PAIRING_POLICY_SLEEP=${BOOT_POLICY_HOLD_SLEEP_SEC} ;; esac
        [ "$PAIRING_POLICY_SLEEP" -gt 300 ] && PAIRING_POLICY_SLEEP=300
        [ "$PAIRING_POLICY_SLEEP" -gt 0 ] && sleep "$PAIRING_POLICY_SLEEP"
        exit 1
      fi
      ;;
  esac
  mv "$SHADOW_DIR.previous" "$SHADOW_DIR" || exit 1
  echo "[instar-boot] Restored previous install after interrupted update" >&2
fi

if [ ! -f "$SHADOW" ]; then
  # Attempt one-shot reinstall before giving up. Debounced via marker file so
  # launchd KeepAlive throttling doesn't trigger 30+ reinstalls per minute.
  HEAL_MARKER="\${SHADOW_DIR}.heal-attempted"
  NOW=$(date -u +%s)
  LAST=0
  [ -r "$HEAL_MARKER" ] && LAST=$(cat "$HEAL_MARKER" 2>/dev/null || echo 0)
  ELAPSED=$((NOW - LAST))

  if [ "$ELAPSED" -gt 300 ]; then
    mkdir -p "$(dirname "$HEAL_MARKER")" 2>/dev/null
    echo "$NOW" > "$HEAL_MARKER"
    echo "[instar-boot] Shadow install missing — attempting one-shot reinstall" >&2

    # Restore the RECORDED version only, never a version of our own choosing
    # (docs/specs/watchdog-heal-keeps-version.md): the helper copies a matching
    # local copy, installs that exact plain release, or refuses and changes nothing.
    NODE_BIN="$(command -v node 2>/dev/null || true)"
    [ -n "$NODE_BIN" ] && [ ! -x "$NODE_BIN" ] && NODE_BIN=""
    [ -z "$NODE_BIN" ] && for cand in /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
      [ -x "$cand" ] && NODE_BIN="$cand" && break
    done
    RESTORE_HELPER="${restoreHelper}"
    if [ -z "$NODE_BIN" ] || [ ! -f "$RESTORE_HELPER" ]; then
      echo "[instar-boot] Restore refused: no node binary or no restore helper; not choosing a version" >&2
      exit 1
    fi
    RESTORE_RC=0
    # node on PATH + scripts-prepend-node-path: the helper's native rebuild (node-gyp) must
    # resolve node under a launchd-spawned boot child with an empty PATH.
    RESTORE_OUT="$(PATH="$(dirname "$NODE_BIN"):$PATH" npm_config_scripts_prepend_node_path=true "$NODE_BIN" "$RESTORE_HELPER" "${stateDir}")" || RESTORE_RC=$?
    if [ "$RESTORE_RC" -eq 0 ] && [ -f "$SHADOW" ]; then
      echo "[instar-boot] $RESTORE_OUT — continuing boot" >&2
    else
      echo "[instar-boot] Restore did not complete: $RESTORE_OUT" >&2
      exit 1
    fi
  else
    echo "[instar-boot] Shadow install missing; last heal attempt \${ELAPSED}s ago, skipping (5min debounce)" >&2
    exit 1
  fi
fi

# Strip extended attributes that may block launchd's restricted sandbox.
# com.apple.quarantine is removable; com.apple.provenance silently fails on macOS 15+.
if command -v xattr >/dev/null 2>&1; then
  xattr -rd com.apple.quarantine "$SHADOW_DIR" 2>/dev/null || true
  xattr -rd com.apple.provenance "$SHADOW_DIR" 2>/dev/null || true
fi

# Crash loop protection: if node fails rapidly, back off before exiting.
# Prevents launchd KeepAlive from spinning at max speed on persistent errors.
mkdir -p "$(dirname "$CRASH_FILE")" 2>/dev/null
# Run node as a child and pass stop signals on. Under systemd this bash is the
# unit's main process, and with KillMode=process a stop or restart signals it
# alone: without the trap, bash exits and node keeps the port and the agent's
# single-instance lock, so "restart" leaves the old server serving.
node "$SHADOW" "$@" &
CHILD=$!
trap 'kill -TERM "$CHILD" 2>/dev/null' TERM INT HUP
wait "$CHILD"
EXIT_CODE=$?
# A trapped signal interrupts wait early; wait again for node's own exit.
while kill -0 "$CHILD" 2>/dev/null; do
  wait "$CHILD"
  EXIT_CODE=$?
done
trap - TERM INT HUP

if [ $EXIT_CODE -ne 0 ]; then
  echo "$(date -u +%s)" >> "$CRASH_FILE"
  # Count crashes in the last 120 seconds
  NOW=$(date -u +%s)
  RECENT=$(awk -v now="$NOW" '$1 > now - 120' "$CRASH_FILE" 2>/dev/null | wc -l | tr -d ' ')
  if [ "$RECENT" -ge 3 ]; then
    BACKOFF=$((RECENT * 10))
    [ "$BACKOFF" -gt 120 ] && BACKOFF=120
    echo "[instar-boot] Crash loop detected ($RECENT crashes in 120s). Backing off \${BACKOFF}s..." >&2
    sleep $BACKOFF
  fi
  # Trim crash file to last 20 entries
  tail -20 "$CRASH_FILE" > "$CRASH_FILE.tmp" 2>/dev/null && mv "$CRASH_FILE.tmp" "$CRASH_FILE" 2>/dev/null
  exit $EXIT_CODE
fi

# Clean exit — clear crash history
rm -f "$CRASH_FILE" 2>/dev/null
`;

  // ── Node.js wrapper (for macOS launchd — bypasses /bin/bash TCC) ──
  //
  // The plist references .instar/bin/node (a stable symlink) to execute this wrapper.
  // If the symlink breaks (NVM switch, homebrew upgrade), launchd can't even start
  // this script — that's the chicken-and-egg problem.
  //
  // To mitigate: this wrapper self-heals the node symlink on every successful boot,
  // ensuring the NEXT restart will work even if node moved between boots.
  // For the initial bootstrap gap, the plist includes the full PATH env var so
  // launchd can resolve commands, and we use well-known fallback paths.
  const nodeSymlinkDir = path.join(stateDir, 'bin');
  const nodeCandidatesFile = path.join(nodeSymlinkDir, 'node-candidates.json');

  const jsWrapper = `#!/usr/bin/env node
/**
 * Instar boot wrapper (Node.js) — generated by 'instar setup'
 *
 * This replaces /bin/bash as the launchd entry point on macOS.
 * On macOS Sequoia+, launchd-spawned /bin/bash lacks Full Disk Access,
 * causing "Operation not permitted" when accessing project files.
 * User-installed node (homebrew, nvm) is not subject to TCC restrictions.
 *
 * Shadow install is the sole source of truth. No global fallback.
 */
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SHADOW = ${JSON.stringify(shadowCli)};
const SHADOW_DIR = ${JSON.stringify(shadowDir)};
const CRASH_FILE = ${JSON.stringify(crashFile)};
const NODE_SYMLINK = ${JSON.stringify(path.join(nodeSymlinkDir, 'node'))};
const NODE_CANDIDATES_FILE = ${JSON.stringify(nodeCandidatesFile)};

// ── Self-heal node symlink ──
// Update the stable node symlink to point at a working node binary.
// CRITICAL: Only change the symlink if it's broken (missing or won't run).
// "More durable" path selection must NOT cross major versions because the
// shadow-install's native modules (better-sqlite3) are compiled for a specific
// NODE_MODULE_VERSION. Switching from v22 -> v25 (or any major bump) breaks
// native modules and causes server crash-loops / event loop deadlocks.
function selfHealNodeSymlink() {
  // Enrolled recovery pins the interpreter and keeps its own validated copy.
  // Runtime ABI candidate search must not rewrite that approved alias. Missing
  // bindings restore through recovery/startup admission; legitimate changes use
  // the trusted installer transaction before any alias bytes are replaced.
  if (fs.existsSync(${JSON.stringify(path.join(stateDir,'recovery','host.json'))})) return;
  try {
    const currentNode = process.execPath;
    const symlinkDir = path.dirname(NODE_SYMLINK);
    fs.mkdirSync(symlinkDir, { recursive: true });

    // If symlink exists and works, don't touch it — changing node major version
    // breaks native modules compiled for the previous version.
    //
    // "Works" means TWO things: (1) node --version runs, AND (2) if the
    // shadow-install's better-sqlite3 native binary exists, this node can
    // actually load it. The second check is the recurring-SQLite-bane fix:
    // a symlink pointing at a node major that drifted forward (e.g. Node 25
    // after a brew upgrade) still passes --version but can no longer load
    // better-sqlite3 -- and the old check left it alone, so SQLite stayed
    // broken until a human intervened. Now we treat that as broken and fall
    // through to the ABI-compatible candidate search below.
    try {
      const target = fs.readlinkSync(NODE_SYMLINK);
      if (fs.existsSync(target)) {
        const { execFileSync } = require('child_process');
        const result = execFileSync(target, ['--version'], { encoding: 'utf-8', timeout: 5000 });
        if (result.trim()) {
          const sqliteCheck = path.join(${JSON.stringify(stateDir)}, 'shadow-install', 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node');
          if (!fs.existsSync(sqliteCheck)) return; // no native module to worry about — leave it alone
          try {
            execFileSync(target, ['-e', "require('" + sqliteCheck.replace(/'/g, "\\\\'") + "')"], { stdio: 'ignore', timeout: 10000 });
            return; // node works AND can load better-sqlite3 — leave it alone
          } catch {
            process.stderr.write('[instar-boot] Current node cannot load better-sqlite3 (ABI drift) — re-healing to a compatible node\\n');
            // fall through to candidate search
          }
        }
      }
    } catch { /* broken — proceed to fix */ }

    process.stderr.write('[instar-boot] Node symlink broken — attempting repair\\n');

    // Build candidate list
    const candidates = [currentNode];
    const wellKnown = ['/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node'];
    for (const p of wellKnown) {
      if (p !== currentNode && fs.existsSync(p)) candidates.push(p);
    }

    // FLEET FIX (version-managed node candidates — instar-codey node-25/ABI-141
    // deadlock): also consider the PATH-resolved node ("which node"). After a
    // \`brew upgrade\` drifts the well-known node forward (e.g. Node 25 / ABI 141),
    // a version-managed node (asdf / nvm / volta, which never appears in the
    // well-known list) is often the ONLY node whose ABI still matches an existing
    // native module (e.g. an ABI-127 better-sqlite3). Without it as a candidate the
    // wrapper cannot heal BACK to a loadable node and self-heals FORWARD to the
    // wrong ABI. "which node" resolves through asdf/nvm shims via PATH, so it picks
    // up the version-managed node the rest of the system is actually using.
    try {
      const cpWhich = require('child_process');
      const resolved = cpWhich.execFileSync('which', ['node'], { encoding: 'utf-8', timeout: 5000 }).trim();
      if (resolved && fs.existsSync(resolved) && !candidates.includes(resolved)) candidates.push(resolved);
    } catch { /* "which" unavailable or no node on PATH — best-effort */ }

    // Check if native modules exist — if so, prefer a node with the same major version
    const sqliteNode = path.join(${JSON.stringify(stateDir)}, 'shadow-install', 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node');
    let best = currentNode;

    if (fs.existsSync(sqliteNode)) {
      // Try to find which candidate can actually load the native module
      const { execFileSync } = require('child_process');
      for (const candidate of candidates) {
        try {
          execFileSync(candidate, ['-e', "require('" + sqliteNode.replace(/'/g, "\\\\'") + "')"], {
            encoding: 'utf-8', timeout: 10000
          });
          best = candidate;
          process.stderr.write('[instar-boot] Found compatible node for native modules: ' + candidate + '\\n');
          break;
        } catch { /* this candidate can't load native modules */ }
      }
    } else {
      // No native modules to worry about — pick most durable path
      const versionPattern = /node@\\d|\\/Cellar\\/node\\/|\\.asdf\\/installs\\/|\\.nvm\\/versions\\//;
      const stablePrefixes = ['/opt/homebrew/bin/', '/usr/local/bin/'];
      for (const prefix of stablePrefixes) {
        const match = candidates.find(c => c.startsWith(prefix) && !versionPattern.test(c) && fs.existsSync(c));
        if (match) { best = match; break; }
      }
      if (versionPattern.test(best)) {
        const nonVersioned = candidates.find(c => !versionPattern.test(c) && fs.existsSync(c));
        if (nonVersioned) best = nonVersioned;
      }
    }

    // Update symlink
    try { fs.unlinkSync(NODE_SYMLINK); } catch { /* didn't exist */ }
    fs.symlinkSync(best, NODE_SYMLINK);

    // Update candidates file for diagnostics
    fs.writeFileSync(NODE_CANDIDATES_FILE, JSON.stringify({
      primary: best,
      candidates: candidates,
      updatedAt: new Date().toISOString(),
      updatedBy: 'instar-boot.js',
    }, null, 2));

    process.stderr.write('[instar-boot] Node symlink self-healed: ' + NODE_SYMLINK + ' -> ' + best + '\\n');
  } catch (err) {
    // Non-fatal — symlink update is best-effort
    process.stderr.write('[instar-boot] Node symlink self-heal failed (non-critical): ' + err.message + '\\n');
  }
}

${bootPairingPolicyCjsSource()}
const PAIRING_POLICY_STATE_DIR = ${JSON.stringify(stateDir)};

// Interrupted-update restore. On a host restricted by its machine-local pairing policy, a
// predecessor that does not carry the policy capability is NOT promoted, NOT reinstalled over and
// NOT started: starting it would release the policy. The hold is recorded and the wrapper exits
// after a pause, so a capable install made from the host shell is picked up on the next start.
{
  const restore = pairingPolicyRestoreDecision(PAIRING_POLICY_STATE_DIR, SHADOW_DIR);
  if (restore.action === 'hold') {
    const holdMessage = ${JSON.stringify(BOOT_POLICY_HOLD_MESSAGE)};
    process.stderr.write('[instar-boot] SECURITY: pairing-policy restore hold — ' + holdMessage + '\\n');
    pairingPolicyRecordHold(PAIRING_POLICY_STATE_DIR, restore, holdMessage);
    let holdSleep = parseInt(process.env.INSTAR_BOOT_POLICY_HOLD_SLEEP_SEC || '${BOOT_POLICY_HOLD_SLEEP_SEC}', 10);
    if (!(holdSleep >= 0)) holdSleep = ${BOOT_POLICY_HOLD_SLEEP_SEC};
    holdSleep = Math.min(holdSleep, 300);
    if (holdSleep > 0) {
      try { execFileSync('sleep', [String(holdSleep)], { stdio: 'ignore' }); } catch { /* exit anyway */ }
    }
    process.exit(1);
  }
  if (restore.action === 'promote') {
    fs.renameSync(SHADOW_DIR + '.previous', SHADOW_DIR);
    process.stderr.write('[instar-boot] Restored previous install after interrupted update\\n');
  }
}

selfHealNodeSymlink();

// Verify shadow install exists — attempt one-shot reinstall before giving up.
// Debounced via marker file so launchd KeepAlive throttling doesn't trigger
// ~30 reinstall attempts per minute (10s ThrottleInterval × 60s).
if (!fs.existsSync(SHADOW)) {
  const HEAL_MARKER = SHADOW_DIR + '.heal-attempted';
  const now = Date.now();
  let lastAttempt = 0;
  try { lastAttempt = parseInt(fs.readFileSync(HEAL_MARKER, 'utf-8'), 10) || 0; } catch { /* no prior attempt */ }

  if (now - lastAttempt > 5 * 60 * 1000) {
    try { fs.mkdirSync(path.dirname(HEAL_MARKER), { recursive: true }); } catch { /* ignore */ }
    fs.writeFileSync(HEAL_MARKER, String(now));
    process.stderr.write('[instar-boot] Shadow install missing — attempting one-shot reinstall\\n');

    // Restore the RECORDED version only, never a version of our own choosing
    // (docs/specs/watchdog-heal-keeps-version.md): the helper copies a matching
    // local copy, installs that exact plain release, or refuses and changes nothing.
    let restoreOut = '';
    try {
      const RESTORE_HELPER = ${JSON.stringify(restoreHelper)};
      if (!fs.existsSync(RESTORE_HELPER)) throw new Error('no restore helper at ' + RESTORE_HELPER + '; not choosing a version');
      // node on PATH + scripts-prepend-node-path: the helper's native rebuild (node-gyp)
      // must resolve node under a launchd-spawned boot child with an empty PATH.
      const nodeBin = process.execPath;
      const installEnv = Object.assign({}, process.env, {
        PATH: path.dirname(nodeBin) + path.delimiter + (process.env.PATH || ''),
        npm_config_scripts_prepend_node_path: 'true',
      });
      try {
        restoreOut = execFileSync(nodeBin, [RESTORE_HELPER, ${JSON.stringify(stateDir)}], {
          encoding: 'utf-8',
          timeout: 10 * 60 * 1000, // longer than the helper's own 6-minute run budget, so it is never killed mid-run
          stdio: ['ignore', 'pipe', 'inherit'],
          env: installEnv,
        }).trim();
      } catch (runErr) {
        throw new Error(String((runErr && runErr.stdout) || '').trim() || ('restore helper exited ' + (runErr && runErr.status)));
      }
      if (!fs.existsSync(SHADOW)) throw new Error(restoreOut || ('restore finished but SHADOW still missing at ' + SHADOW));
      process.stderr.write('[instar-boot] ' + restoreOut + ' — continuing boot\\n');
    } catch (err) {
      process.stderr.write('[instar-boot] Restore did not complete: ' + (err && err.message ? err.message : String(err)) + '\\n');
      process.exit(1);
    }
  } else {
    const ageSec = Math.floor((now - lastAttempt) / 1000);
    process.stderr.write('[instar-boot] Shadow install missing; last heal attempt ' + ageSec + 's ago, skipping (5min debounce)\\n');
    process.exit(1);
  }
}

// Strip macOS extended attributes that may block launchd's restricted sandbox
if (os.platform() === 'darwin') {
  try {
    execFileSync('xattr', ['-rd', 'com.apple.quarantine', SHADOW_DIR], { stdio: 'ignore' });
  } catch { /* no quarantine to remove — fine */ }
  try {
    execFileSync('xattr', ['-rd', 'com.apple.provenance', SHADOW_DIR], { stdio: 'ignore' });
  } catch { /* provenance is kernel-protected on macOS 15+ — fine */ }
}

// Ensure crash file directory exists
const crashDir = path.dirname(CRASH_FILE);
fs.mkdirSync(crashDir, { recursive: true });

// Spawn the CLI as a child process and wait for exit
const args = process.argv.slice(2);
const child = spawn(process.execPath, [SHADOW, ...args], {
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code, signal) => {
  const exitCode = code ?? (signal ? 1 : 0);

  if (exitCode !== 0) {
    // Record crash timestamp
    const now = Math.floor(Date.now() / 1000);
    fs.appendFileSync(CRASH_FILE, now + '\\n');

    // Count crashes in the last 120 seconds
    try {
      const lines = fs.readFileSync(CRASH_FILE, 'utf-8').trim().split('\\n');
      const cutoff = now - 120;
      const recent = lines.filter(l => parseInt(l, 10) > cutoff).length;

      if (recent >= 3) {
        const backoff = Math.min(recent * 10, 120);
        process.stderr.write('[instar-boot] Crash loop detected (' + recent + ' crashes in 120s). Backing off ' + backoff + 's...\\n');
        // Block before exiting so launchd KeepAlive doesn't spin
        execFileSync('sleep', [String(backoff)], { stdio: 'ignore' });
      }

      // Trim crash file to last 20 entries
      if (lines.length > 20) {
        fs.writeFileSync(CRASH_FILE, lines.slice(-20).join('\\n') + '\\n');
      }
    } catch { /* crash file read failed — not critical */ }

    process.exit(exitCode);
  }

  // Clean exit — clear crash history
  try { fs.unlinkSync(CRASH_FILE); } catch { /* ok */ }
  process.exit(0);
});

child.on('error', (err) => {
  process.stderr.write('[instar-boot] Failed to spawn CLI: ' + err.message + '\\n');
  process.exit(1);
});
`;

  // Written on every call, even when the wrappers themselves are preserved: the
  // fleet watchdog and the lifeline preflight use it too, and it is not part of
  // the recovery-bootstrap binding.
  installShadowRestoreHelper(restoreHelper);
  if(!beforeWrite&&preserveRecoveryBootstrap(projectDir))return {sh:shPath,js:jsPath};
  if(beforeWrite)assertRecoveryBootstrapWrite(projectDir);
  beforeWrite?.(jsWrapper,bashWrapper);
  fs.mkdirSync(stateDir, { recursive: true });
  // A promotion can request this regeneration immediately before switching
  // installs. Never leave a half-written launchd wrapper after interruption.
  const shTemp = `${shPath}.tmp-${randomUUID()}`;
  const jsTemp = `${jsPath}.tmp-${randomUUID()}`;
  fs.writeFileSync(shTemp, bashWrapper, { mode: 0o755 });
  fs.writeFileSync(jsTemp, jsWrapper, { mode: 0o755 });
  fs.renameSync(shTemp, shPath);
  fs.renameSync(jsTemp, jsPath);
  return { sh: shPath, js: jsPath };
}

/**
 * Write the shadow-restore helper (src/templates/scripts/instar-shadow-restore.mjs)
 * to `dest`, atomically and only when its content changed. Best effort: a missing
 * template leaves the old helper (or none, and the callers then refuse).
 */
export function installShadowRestoreHelper(dest: string): boolean {
  const candidates = [
    path.resolve(__dirname, '..', 'templates', 'scripts', 'instar-shadow-restore.mjs'),
    path.resolve(__dirname, '..', '..', 'src', 'templates', 'scripts', 'instar-shadow-restore.mjs'),
  ];
  const source = candidates.find((c) => fs.existsSync(c));
  if (!source) return false;
  try {
    const body = fs.readFileSync(source, 'utf-8');
    try { if (fs.readFileSync(dest, 'utf-8') === body) return true; } catch { /* @silent-fallback-ok: not written yet */ }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = `${dest}.tmp-${randomUUID()}`;
    fs.writeFileSync(tmp, body, { mode: 0o755 });
    fs.renameSync(tmp, dest);
    return true;
  } catch {
    // @silent-fallback-ok: the callers refuse when the helper is missing; boot must not fail on it
    return false;
  }
}

/**
 * Ensure the boot wrapper exists on disk, regenerating it if missing.
 *
 * The boot wrapper is what launchd exec's — if it's gone, launchd can't
 * bring the agent back after any restart. The wrapper itself can't
 * regenerate itself (chicken-and-egg), but any running process that
 * descends from it can, which closes the loop for future restarts.
 *
 * Returns `true` if a wrapper was written (was missing), `false` if
 * it was already present and nothing was done.
 */
export function ensureBootWrapper(projectDir: string): boolean {
  const stateDir = path.join(projectDir, '.instar');
  // Always .cjs — see installBootWrapper for rationale.
  const jsPath = path.join(stateDir, 'instar-boot.cjs');
  const shPath = path.join(stateDir, 'instar-boot.sh');

  if (fs.existsSync(jsPath) && fs.existsSync(shPath)) return false;

  console.warn(
    `[setup] Boot wrapper(s) missing under ${stateDir} — regenerating. ` +
    `If the agent had been restarted by launchd in this state, it would have been permanently dead.`
  );
  const enrolled=enrolledRecoveryBootstrapMode(projectDir);
  if(enrolled){
    if(!installAutoStart(enrolled.agentId,projectDir,enrolled.hasTelegram,{noStart:true}))throw new Error('recovery-bootstrap-owned-update-required');
  }else installBootWrapper(projectDir);
  return true;
}

/**
 * Install the user-level fleet watchdog (singleton per machine).
 *
 * The fleet watchdog supervises ALL instar agents on the machine. It runs every
 * 5 minutes under launchd, detects crash-looping agents, attempts self-heal
 * (shadow-install reinstall, node-symlink repair, stale-lock cleanup), and
 * escalates to the user via a healthy peer agent's /attention endpoint when
 * self-heal fails N cycles in a row.
 *
 * This is idempotent: writes the latest script + plist regardless of prior state,
 * then reloads the launchd job. Safe to call from every agent setup — the script
 * is per-machine and the launchd label `ai.instar.watchdog` is unique.
 *
 * Returns true if writes occurred, false if no-op.
 */
export function installFleetWatchdog(): boolean {
  let recoveryFleetUpdate:ReturnType<typeof beginRecoveryFleetUpdate>=null;
  if (process.platform !== 'darwin') return false;

  const scriptPath = path.join(os.homedir(), '.instar', 'instar-watchdog.sh');
  const plistPath = path.join(os.homedir(), 'Library', 'LaunchAgents', 'ai.instar.watchdog.plist');
  const stdoutPath = path.join(os.homedir(), '.instar', 'watchdog-launchd.log');
  const stderrPath = path.join(os.homedir(), '.instar', 'watchdog-launchd.err');

  // Read the watchdog script from src/templates/scripts/
  const candidates = [
    path.resolve(__dirname, '..', 'templates', 'scripts', 'instar-watchdog.sh'),
    path.resolve(__dirname, '..', '..', 'src', 'templates', 'scripts', 'instar-watchdog.sh'),
  ];
  let scriptBody = '';
  for (const cand of candidates) {
    if (fs.existsSync(cand)) { scriptBody = fs.readFileSync(cand, 'utf-8'); break; }
  }
  if (!scriptBody) {
    console.warn('[setup] installFleetWatchdog: template not found, skipping');
    return false;
  }

  // PATH must include the locations where node/npm typically live, since launchd
  // gives subprocesses an empty PATH by default. Belt-and-suspenders next to the
  // absolute-path resolution inside the script itself.
  const launchdPath = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin';

  const plistBody = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>ai.instar.watchdog</string>
    <key>ProgramArguments</key>
    <array>
      <string>/bin/bash</string>
      <string>${escapeXml(scriptPath)}</string>
    </array>
    <key>StartInterval</key>
    <integer>300</integer>
    <key>RunAtLoad</key>
    <true/>
    <key>StandardOutPath</key>
    <string>${escapeXml(stdoutPath)}</string>
    <key>StandardErrorPath</key>
    <string>${escapeXml(stderrPath)}</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>${escapeXml(launchdPath)}</string>
    </dict>
</dict>
</plist>`;

  try {
    fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
    fs.mkdirSync(path.dirname(plistPath), { recursive: true });
    recoveryFleetUpdate=beginRecoveryFleetUpdate(scriptPath,plistPath,scriptBody,plistBody);
    fs.writeFileSync(scriptPath, scriptBody, { mode: 0o755 });
    fs.writeFileSync(plistPath, plistBody);

    // Validate plist
    try {
      execFileSync('plutil', ['-lint', plistPath], { stdio: 'pipe' });
    } catch (err) {
      const stderr = err instanceof Error && 'stderr' in err ? String((err as any).stderr) : '';
      console.error(`[setup] CRITICAL: watchdog plist failed validation: ${stderr}`);
      if(recoveryFleetUpdate)recoveryFleetUpdate.rollback();
      else try { SafeFsExecutor.safeUnlinkSync(plistPath, { operation: 'src/commands/setup.ts:installFleetWatchdog' }); } catch { /* best effort */ }
      return false;
    }

    recoveryFleetUpdate?.commit();

    // Reload (bootout if loaded; bootstrap fresh) — skipped under test.
    if (launchctlLoadAllowed()) {
      try {
        execFileSync('launchctl', ['bootout', `gui/${process.getuid?.() ?? 501}`, plistPath], { stdio: 'ignore' });
      } catch { /* not loaded — fine */ }
      try {
        execFileSync('launchctl', ['bootstrap', `gui/${process.getuid?.() ?? 501}`, plistPath], { stdio: 'ignore' });
      } catch { /* bootstrap failure — non-fatal, will run on next login */ }
    }

    return true;
  } catch (err) {
    if(recoveryFleetUpdate){try{recoveryFleetUpdate.rollback();}catch{console.error('[recovery] fleet watchdog rollback incomplete; bindings remain degraded');}}
    console.error(`[setup] installFleetWatchdog: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

function installMacOSLaunchAgent(projectName: string, projectDir: string, hasTelegram: boolean, noStart = false): boolean {
  let recoveryUpdate:ReturnType<typeof beginRecoveryAutostartUpdate>=null;
  let bindingUpdate:ReturnType<typeof beginRecoveryAutostartBindingUpdate>=null;
  const label = `ai.instar.${projectName}`;
  const launchAgentsDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
  const plistPath = path.join(launchAgentsDir, `${label}.plist`);
  const logDir = path.join(projectDir, '.instar', 'logs');

  try {
  bindingUpdate=beginRecoveryAutostartBindingUpdate(projectDir,plistPath);
  // Install boot wrappers that resolve shadow install at startup time.
  // This ensures machine reboots use the auto-updated version, not the version
  // that was global when setup ran. See: github issue / cluster-shadow-install-*
  const wrappers = installBootWrapper(projectDir,(js,sh)=>bindingUpdate?.wrappers(js,sh));

  // Determine what to start: lifeline if Telegram configured, otherwise just the server
  const command = hasTelegram ? 'lifeline' : 'server';
  const args = hasTelegram
    ? ['lifeline', 'start', '--dir', projectDir]
    : ['server', 'start', '--foreground', '--dir', projectDir];

  // Use node + JS wrapper instead of /bin/bash + shell wrapper.
  // On macOS Sequoia+, launchd-spawned /bin/bash lacks Full Disk Access (TCC),
  // causing "Operation not permitted" on project files. User-installed node
  // (homebrew, nvm) is not subject to TCC restrictions.
  //
  // We use a stable symlink (.instar/bin/node) so NVM/asdf version switches
  // don't break the plist. The symlink is updated by self-healing on every startup.
  const nodeSymlink = ensureStableNodeSymlink(projectDir,target=>bindingUpdate?.node(target));
  const programArgs = [nodeSymlink, wrappers.js, ...args];

  // Build the plist XML
  const argsXml = programArgs.map(a => `      <string>${escapeXml(a)}</string>`).join('\n');

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>${escapeXml(label)}</string>
    <key>ProgramArguments</key>
    <array>
${argsXml}
    </array>
    <key>WorkingDirectory</key>
    <string>${escapeXml(projectDir)}</string>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>${escapeXml(path.join(logDir, `${command}-launchd.log`))}</string>
    <key>StandardErrorPath</key>
    <string>${escapeXml(path.join(logDir, `${command}-launchd.err`))}</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>${escapeXml(process.env.PATH || '/usr/local/bin:/usr/bin:/bin')}</string>
        <key>INSTAR_SUPERVISED</key>
        <string>1</string>
    </dict>
    <!-- Run the agent on the performance cores. Measured on a Mac Studio, a job
         with no ProcessType ran at priority 20 on the efficiency cores, while local-verify runs
         start as ProcessType Interactive jobs (localVerify/launchdSpawn.ts). On a
         16-core Mac Studio a fixed CPU loop took 12.6 s on the efficiency cores and
         1.2 s on the performance cores (2026-11-10), so the lead's own server starved
         behind its own verify run (11 Dec 2026: health 8-34 s, two lifeline restarts).
         Takes effect when launchd loads the job (login or reboot). -->
    <key>ProcessType</key>
    <string>Interactive</string>
    <key>ThrottleInterval</key>
    <integer>10</integer>
    <!-- Fork-bomb prevention belt (forkbomb-prevention-simple §D-CAP): an
         OS-level NumberOfProcesses ceiling under the host-wide spawn-cap
         semaphore (the PRIMARY control). This is the host-GLOBAL belt the
         funnel's per-process honesty can't provide; it never substitutes for
         the spawn cap, it backstops it.

         The ceiling MUST clear the machine's idle process floor, and by a wide
         margin. NumberOfProcesses maps to RLIMIT_NPROC, which the kernel counts
         PER REAL UID — every process the logged-in user owns, not just the ones
         instar spawned. The original value (512) was chosen as "generous"
         against instar's own subprocess count, which was the wrong denominator:
         a normal logged-in macOS desktop already runs ~500-550 user daemons
         before instar starts. The belt therefore sat BELOW the idle floor, and
         the failure was not a bounded runaway — it was every fork() from an
         instar-supervised shell returning EAGAIN on an otherwise idle machine
         (observed on a Mac Studio, 2026-08-19: 531 uid processes against the
         512 ceiling, with agent shell commands failing intermittently for
         hours). A backstop that fires at rest is not a backstop.

         2048 leaves ~1500 headroom over that floor — far above anything the
         spawn cap admits (default 8 concurrent LLM subprocesses and their
         children), far below kern.maxprocperuid (10666 on macOS 15), and still
         well under the 2026-06-20 runaway (~230-289 concurrent spawns on top of
         the floor). Raise this only against a measured floor, never a guess. -->
    <key>HardResourceLimits</key>
    <dict>
        <key>NumberOfProcesses</key>
        <integer>2048</integer>
    </dict>
    <key>SoftResourceLimits</key>
    <dict>
        <key>NumberOfProcesses</key>
        <integer>2048</integer>
    </dict>
</dict>
</plist>`;

    fs.mkdirSync(launchAgentsDir, { recursive: true });
    fs.mkdirSync(logDir, { recursive: true });
    // RAISE-ONLY on the setup path too (docs/specs/launchd-process-ceiling-floor.md §1,
    // "The operator's escape path, as a contract"). The migration is raise-only, but setup
    // REGENERATES this file — so without this, a re-run would silently clobber an operator
    // who deliberately raised their ceiling for a heavy host, and the contract that their
    // change "sticks" would be false. Found in spec review before it shipped, not after.
    const nextPlist=preserveHigherProcessCeiling(plist, readExistingPlist(plistPath));
    recoveryUpdate=bindingUpdate?bindingUpdate.stage(nextPlist):beginRecoveryAutostartUpdate(projectDir,plistPath,nextPlist);
    const temporary=plistPath+'.'+randomUUID()+'.tmp';
    fs.writeFileSync(temporary,nextPlist,{mode:0o600,flag:'wx'});fs.renameSync(temporary,plistPath);

    // Validate the plist is well-formed XML before loading.
    // A corrupted plist means launchd can't restart the agent after crashes,
    // which turns transient failures into permanently dead agents.
    try {
      execFileSync('plutil', ['-lint', plistPath], { stdio: 'pipe' });
    } catch (err) {
      const stderr = err instanceof Error && 'stderr' in err ? String((err as any).stderr) : '';
      console.error(`[setup] CRITICAL: Generated plist failed validation: ${stderr}`);
      console.error(`[setup] Plist path: ${plistPath}`);
      if(recoveryUpdate)recoveryUpdate.rollback();
      else try { SafeFsExecutor.safeUnlinkSync(plistPath, { operation: 'src/commands/setup.ts:1195' }); } catch { /* best effort */ }
      return false;
    }

    // A trusted promotion can stage bindings without killing its own parent.
    // Load the agent (skipped under test — see launchctlLoadAllowed).
    if (!noStart && launchctlLoadAllowed()) {
      const commands = macOSAutoStartLoadCommands(label, plistPath, process.getuid?.() ?? 501);
      try {
        // Unload first if already loaded
        execFileSync(commands[0][0], commands[0][1], { stdio: 'ignore' });
      } catch { /* not loaded yet — fine */ }

      // A previously disabled label makes bootstrap fail with the opaque
      // launchctl "Input/output error" even when the plist is valid. Installing
      // auto-start is an explicit request to re-enable this exact service.
      execFileSync(commands[1][0], commands[1][1], { stdio: 'ignore' });
      execFileSync(commands[2][0], commands[2][1], { stdio: 'ignore' });
    }

    // Admission stays fenced through the exact main-service OS transition.
    recoveryUpdate?.commit();

    // Ensure the user-machine fleet watchdog is installed alongside this agent.
    // Singleton per machine — first agent setup creates it, subsequent setups
    // refresh it from the latest template. Non-fatal if it fails (returns false).
    try { installFleetWatchdog(); } catch { /* best effort — agent install must not fail because of watchdog */ }

    return true;
  } catch {
    if(recoveryUpdate??bindingUpdate){try{(recoveryUpdate??bindingUpdate)!.rollback();}catch{console.error('[recovery] owned service update rollback incomplete; previous recovery state retained');}}
    return false;
  }
}

/**
 * Whether the systemd user manager for `user` survives logout — i.e. whether an
 * enabled user service actually starts at BOOT rather than only at login.
 *
 * Returns `null` when the question cannot be answered (no loginctl, command
 * failed) — the caller must report that honestly rather than assuming either
 * answer.
 */
export function readLingerState(
  user: string,
  run: (cmd: string, args: string[]) => string = (cmd, args) =>
    // stderr is piped, not inherited: loginctl writes "Failed to look up user
    // <x>" for an unknown account, and a setup step must not leak a raw system
    // error into the operator's terminal on a path it handles cleanly.
    execFileSync(cmd, args, { encoding: 'utf-8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }),
): boolean | null {
  try {
    // lint-allow-sync-spawn: a bounded one-shot install-time query, never on a hot path.
    const out = run('loginctl', ['show-user', user, '-p', 'Linger']);
    const m = out.match(/Linger=(yes|no)/);
    return m ? m[1] === 'yes' : null;
  } catch {
    // @silent-fallback-ok: no loginctl / unknown user → unanswerable, not "no".
    return null;
  }
}

/**
 * Result of trying to make a Linux auto-start service survive logout.
 *
 * WHY THIS EXISTS (2026-08-25, first headless Linux host). `instar autostart
 * install` wrote a correct systemd USER service, enabled it, started it, and
 * printed "your agent will start automatically when you log in." On Linux a
 * per-user service only runs while that user holds a login session, and does
 * NOT start at boot unless LINGERING is enabled for the account. It was not.
 *
 * On a desktop Mac the distinction never bites, because someone is logged in.
 * On a headless box it is the whole problem: the agent comes up when you SSH
 * in and dies when you disconnect. The message was not false — it was true in a
 * way that means NEVER on a machine nobody logs into.
 *
 * `enabled-already` / `enabled-now` — starts at boot.
 * `needs-privilege`  — loginctl refused; the operator must run the named
 *                      command. The service still works at login.
 * `unavailable`      — no loginctl (a container, a non-systemd distro). The
 *                      service still works at login.
 *
 * Note the deliberate absence of a sudo attempt: a setup step must not silently
 * escalate privilege. It reports the exact command instead.
 */
export type LingerOutcome = 'enabled-already' | 'enabled-now' | 'needs-privilege' | 'unavailable';

/**
 * The lingering outcome from the most recent Linux auto-start install, so the
 * CLI can report the truth without changing `installAutoStart`'s boolean
 * contract (four callers depend on it). Null on macOS and before any install.
 */
let lastLingerOutcome: LingerOutcome | null = null;

/** Read (and clear) the lingering outcome of the last Linux auto-start install. */
export function takeLastLingerOutcome(): LingerOutcome | null {
  const out = lastLingerOutcome;
  lastLingerOutcome = null;
  return out;
}

/** Test seam: set the carrier directly. */
export function _setLastLingerOutcomeForTest(o: LingerOutcome | null): void {
  lastLingerOutcome = o;
}

export function ensureLinuxLingering(
  user: string,
  deps: {
    read?: (user: string) => boolean | null;
    enable?: (user: string) => void;
  } = {},
): LingerOutcome {
  const read = deps.read ?? ((u: string) => readLingerState(u));
  const before = read(user);
  if (before === true) return 'enabled-already';
  if (before === null) return 'unavailable';
  try {
    const enable =
      deps.enable ??
      ((u: string) => {
        // lint-allow-sync-spawn: bounded one-shot at install time.
        execFileSync('loginctl', ['enable-linger', u], { stdio: 'ignore', timeout: 5000 });
      });
    enable(user);
  } catch {
    // @silent-fallback-ok: polkit refused (common when not root) — reported to
    // the operator by the caller as a named command, never silently swallowed.
    return 'needs-privilege';
  }
  // Verify rather than trust the exit code — the whole defect being fixed here
  // is a step that reported success without producing its effect.
  return read(user) === true ? 'enabled-now' : 'needs-privilege';
}

/** The system user whose systemd user-manager owns the installed service. */
export function currentSystemdUser(): string {
  return process.env.USER || process.env.LOGNAME || os.userInfo().username;
}

/**
 * Human-readable truth about when the installed Linux service actually starts.
 * The CLI prints this INSTEAD of an unconditional "starts when you log in".
 */
export function describeLingerOutcome(outcome: LingerOutcome, user: string): string {
  switch (outcome) {
    case 'enabled-already':
    case 'enabled-now':
      return 'Your agent will start automatically when this machine boots, with nobody logged in.';
    case 'needs-privilege':
      return [
        'Your agent will start when you log in — but NOT at boot.',
        `On a machine nobody logs into, that means never. To fix it: sudo loginctl enable-linger ${user}`,
      ].join('\n');
    case 'unavailable':
      return [
        'Your agent will start when you log in.',
        'Whether it also starts at boot could not be determined on this system.',
      ].join('\n');
  }
}

/**
 * Stop only the main process when the service stops or restarts.
 *
 * systemd's default (KillMode=control-group) kills EVERY process the service ever
 * started, and the tmux server that holds all agent sessions is one of them: it
 * daemonizes but stays in the service's cgroup. So a routine `systemctl --user
 * restart` killed every session, live autonomous runs included (Mama PC,
 * 2026-10-22). launchd on macOS only kills the job's process group, which tmux
 * leaves via setsid, so sessions there already survive a restart; this gives
 * Linux the same behavior. Existing units get it from PostUpdateMigrator.
 */
export const SYSTEMD_KILL_MODE_LINE = 'KillMode=process';
/**
 * Tells the lifeline systemd will start it again. The unit runs the bash boot wrapper, so the
 * lifeline's parent is bash and the parent-name check cannot see systemd; the macOS plist sets
 * the same variable for the same reason. Without it the watchdog's self-restart never runs.
 */
export const SYSTEMD_SUPERVISED_ENV_LINE = 'Environment=INSTAR_SUPERVISED=1';

/**
 * PATH entries that only make sense while `npx` runs: its cache, which npm may clear at any
 * time, and the folders `npm exec` adds (`node_modules/.bin` up the tree, `node-gyp-bin`).
 */
export function withoutNpxCache(envPath: string): string {
  return envPath.split(':')
    .filter((dir) => dir && !/[\\/]_npx[\\/]/.test(dir) && !/(^|[\\/])node_modules[\\/]\.bin$/.test(dir) && !/[\\/]node-gyp-bin$/.test(dir))
    .join(':');
}

/**
 * True when a systemd unit cannot start the agent on its own: its ExecStart is not an absolute
 * path (systemd refuses a bare name with 203/EXEC), or it or its PATH points into the npx cache.
 * Found on Cirrus, 2026-11-03: an install through npx wrote `ExecStart=instar server start ...`.
 */
export function systemdUnitNeedsStableStart(unit: string): boolean {
  // systemd allows `-`, `@`, `+`, `!` and `:` before the path; they don't make it relative.
  const exec = /^\s*ExecStart\s*=\s*[-@+!:]*(\S+)/m.exec(unit)?.[1];
  if (!exec) return false;
  if (!exec.startsWith('/')) return true;
  if (/[\\/]_npx[\\/]/.test(exec)) return true;
  const envPath = /^\s*Environment\s*=\s*"?PATH=([^"\n]*)/m.exec(unit)?.[1] ?? '';
  return /[\\/]_npx[\\/]/.test(envPath);
}

export function buildLinuxSystemdUnit(opts: {
  projectName: string;
  projectDir: string;
  hasTelegram: boolean;
  /** The agent's boot wrapper, which runs its own copy of instar (.instar/shadow-install). */
  bootWrapper: string;
  envPath: string;
}): string {
  const args = opts.hasTelegram
    ? `lifeline start --dir ${opts.projectDir}`
    : `server start --foreground --dir ${opts.projectDir}`;
  // The same start as macOS: the boot wrapper runs the agent's own copy of instar, which the
  // auto-updater keeps current, and reinstalls it if it is missing. Never a bare `instar` or a
  // path in the npx cache (203/EXEC on every boot, Cirrus 2026-11-03).
  return `[Unit]
Description=Instar Agent - ${opts.projectName}
After=network.target

[Service]
Type=simple
${SYSTEMD_KILL_MODE_LINE}
ExecStart=/bin/bash ${opts.bootWrapper} ${args}
WorkingDirectory=${opts.projectDir}
Restart=always
RestartSec=10
Environment=PATH=${withoutNpxCache(opts.envPath) || '/usr/local/bin:/usr/bin:/bin'}
${SYSTEMD_SUPERVISED_ENV_LINE}

[Install]
WantedBy=default.target
`;
}

function installLinuxSystemdService(projectName: string, projectDir: string, hasTelegram: boolean, noStart = false): boolean {
  const serviceName = `instar-${projectName}.service`;
  const serviceDir = path.join(os.homedir(), '.config', 'systemd', 'user');
  const servicePath = path.join(serviceDir, serviceName);
  const nodeDir = path.dirname(process.execPath);
  const envPath = process.env.PATH || '/usr/local/bin:/usr/bin:/bin';
  const service = buildLinuxSystemdUnit({
    projectName,
    projectDir,
    hasTelegram,
    bootWrapper: installBootWrapper(projectDir).sh,
    // The node running setup goes first, so the wrapper's `node` is one that exists.
    envPath: envPath.split(':').includes(nodeDir) ? envPath : `${nodeDir}:${envPath}`,
  });

  try {
    fs.mkdirSync(serviceDir, { recursive: true });
    fs.writeFileSync(servicePath, service);

    execFileSync('systemctl', ['--user', 'daemon-reload'], { stdio: 'ignore' });
    execFileSync('systemctl', ['--user', 'enable', serviceName], { stdio: 'ignore' });
    // noStart: the caller knows the agent is already running some other way, and a second
    // start would only lose the single-instance lock and loop (PostUpdateMigrator).
    if (!noStart) execFileSync('systemctl', ['--user', 'start', serviceName], { stdio: 'ignore' });
    // Enabling the unit is not enough on Linux: without lingering, the user's
    // systemd manager exits at logout and an "enabled" service never starts at
    // boot. Attempted here; the OUTCOME is reported by the caller (see
    // describeLingerOutcome) rather than folded into this boolean, because a
    // service that works only at login is still a successful install — it is
    // just not the thing the old message claimed.
    lastLingerOutcome = ensureLinuxLingering(currentSystemdUser());
    return true;
  } catch {
    return false;
  }
}

// ── Non-Interactive Setup ──────────────────────────────────────────
// For CI/CD and automation. No LLM wizard — all config via CLI flags.

interface NonInteractiveOptions {
  name?: string;
  user?: string;
  telegramToken?: string;
  telegramGroup?: string;
  whatsappBackend?: string;
  whatsappPhone?: string;
  whatsappPhoneNumberId?: string;
  whatsappAccessToken?: string;
  whatsappVerifyToken?: string;
  scenario?: string;
}

/**
 * Run setup without the LLM wizard. Requires all necessary flags.
 * Returns exit code 0 on success, throws on failure.
 */
export async function runNonInteractiveSetup(opts: NonInteractiveOptions): Promise<void> {
  const { resolveScenario } = await import('./discovery.js');

  // Validate required flags
  const missing: string[] = [];
  if (!opts.name) missing.push('--name');
  if (!opts.user) missing.push('--user');
  if (!opts.scenario) missing.push('--scenario');

  if (missing.length > 0) {
    console.error(pc.red(`\n  Missing required flags for non-interactive setup: ${missing.join(', ')}`));
    console.error(pc.dim('\n  Example:'));
    console.error(pc.dim('    npx instar setup --non-interactive --name my-agent --user deploy-bot --scenario 3'));
    console.error(pc.dim('\n  Scenarios: 1-8 (see docs/specs/GUIDED-SETUP-SPEC.md for details)\n'));
    process.exit(1);
  }

  const scenarioNum = parseInt(opts.scenario!, 10);
  if (isNaN(scenarioNum) || scenarioNum < 1 || scenarioNum > 8) {
    console.error(pc.red(`\n  Invalid scenario: ${opts.scenario}. Must be 1-8.\n`));
    process.exit(1);
  }

  const projectDir = process.cwd();
  const agentName = opts.name!;
  const userName = opts.user!;

  // Determine setup type from scenario
  const isRepo = [3, 4, 5, 6].includes(scenarioNum);
  const isMultiUser = [5, 6, 7, 8].includes(scenarioNum);
  const isMultiMachine = [2, 4, 6, 7].includes(scenarioNum);

  console.log(pc.bold(`\n  Non-interactive setup: ${agentName}`));
  console.log(pc.dim(`  Scenario ${scenarioNum}: ${isRepo ? 'repo' : 'standalone'}, ${isMultiUser ? 'multi' : 'single'}-user, ${isMultiMachine ? 'multi' : 'single'}-machine`));

  // Create agent directory structure
  const stateDir = isRepo
    ? path.join(projectDir, '.instar')
    : path.join(os.homedir(), '.instar', 'agents', agentName, '.instar');
  const agentDir = isRepo ? projectDir : path.join(os.homedir(), '.instar', 'agents', agentName);

  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });

  // Build config
  const config: Record<string, unknown> = {
    projectName: agentName,
    port: allocatePortSafe(agentDir),
    sessions: {
      tmuxPath: '/opt/homebrew/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: agentDir,
      maxSessions: 10,
      protectedSessions: [`${agentName}-server`],
      completionPatterns: ['has been automatically paused', 'Session ended', 'Interrupted by user'],
    },
    scheduler: { jobsFile: path.join(stateDir, 'jobs.json'), enabled: true, maxParallelJobs: 1 },
    users: [],
    messaging: [] as Record<string, unknown>[],
    monitoring: { quotaTracking: false, memoryMonitoring: true, healthCheckIntervalMs: 30000 },
  };

  // Add Telegram if provided
  if (opts.telegramToken && opts.telegramGroup) {
    // Validate chatId is numeric (Telegram chat IDs are integers, typically negative for groups)
    // Users sometimes paste invite links (t.me/+ABC123) or link hashes instead of the numeric ID
    let chatId = opts.telegramGroup.trim();
    let chatIdValid = /^-?\d+$/.test(chatId);
    if (!chatIdValid) {
      console.warn(`[setup] ⚠️ Telegram chatId "${chatId}" does not look like a numeric chat ID.`);
      console.warn('[setup] Telegram chat IDs are integers (e.g., -1001234567890 for supergroups).');
      console.warn('[setup] Attempting to resolve via Telegram API...');
      try {
        // RULE 3: EXEMPT — one-shot setup-time validation against Telegram's getChat
        // endpoint to resolve a human-typed group identifier to a numeric chat id.
        // Not a runtime state detector; runs exactly once during the
        // non-interactive setup path and the failure mode is "ask the operator
        // to enter the numeric id directly" — no inferred state, no follow-up.
        const res = await telegramFetch(`https://api.telegram.org/bot${opts.telegramToken}/getChat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId }),
        });
        const data = await res.json() as { ok: boolean; result?: { id: number }; description?: string };
        if (data.ok && data.result?.id) {
          chatId = String(data.result.id);
          chatIdValid = true;
          console.log(`[setup] ✓ Resolved to numeric chat ID: ${chatId}`);
        } else {
          console.error(`[setup] ✗ Could not resolve "${opts.telegramGroup}" to a chat ID: ${data.description ?? 'unknown error'}`);
          console.error('[setup] Skipping Telegram setup. Run setup again with a valid numeric chat ID.');
        }
      } catch (err) {
        console.error(`[setup] ✗ Failed to validate chat ID: ${err}`);
        console.error('[setup] Skipping Telegram setup. Run setup again with a valid numeric chat ID.');
      }
    }
    if (chatIdValid) {
      (config.messaging as Record<string, unknown>[]).push({
        type: 'telegram',
        enabled: true,
        config: {
          token: opts.telegramToken,
          chatId,
          pollIntervalMs: 2000,
          stallTimeoutMinutes: 5,
        },
      });
    }
  }

  // Add WhatsApp if provided
  if (opts.whatsappBackend && opts.whatsappPhone) {
    const waConfig: Record<string, unknown> = {
      backend: opts.whatsappBackend,
      authorizedNumbers: [opts.whatsappPhone],
      requireConsent: false,
    };

    if (opts.whatsappBackend === 'business-api' && opts.whatsappPhoneNumberId && opts.whatsappAccessToken) {
      waConfig.businessApi = {
        phoneNumberId: opts.whatsappPhoneNumberId,
        accessToken: opts.whatsappAccessToken,
        webhookVerifyToken: opts.whatsappVerifyToken ?? '',
        // SEC-086: with this secret set, only deliveries Meta signed with it are accepted.
        ...(process.env.WHATSAPP_APP_SECRET ? { appSecret: process.env.WHATSAPP_APP_SECRET } : {}),
      };
    }

    (config.messaging as Record<string, unknown>[]).push({
      type: 'whatsapp',
      enabled: true,
      config: waConfig,
    });
  }

  // Multi-user additions
  if (isMultiUser) {
    config.userRegistrationPolicy = 'admin-only';
    config.agentAutonomy = { level: 'collaborative' };

    // Generate recovery key
    const crypto = await import('node:crypto');
    const bytes = crypto.randomBytes(32);
    const chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    let key = '';
    let num = BigInt('0x' + bytes.toString('hex'));
    while (key.length < 44) {
      key += chars[Number(num % 58n)];
      num = num / 58n;
    }

    // Hash for storage, output key to stdout
    const hash = crypto.createHash('sha256').update(key).digest('hex');
    config.recoveryKeyHash = hash;

    // Recovery key to stdout (single line for capture)
    console.log(key);
  }

  if (isBlankAgentHome(stateDir)) markNewAgent(stateDir);

  // Write config
  writeConfigJsonOwnerOnly(path.join(stateDir, 'config.json'), JSON.stringify(config, null, 2));

  // Write AGENT.md
  fs.writeFileSync(path.join(stateDir, 'AGENT.md'), `# Agent Identity

**Name**: ${agentName}
**Created**: ${new Date().toISOString().split('T')[0]}

## Who I Am

I am ${agentName}, set up via non-interactive mode.

## Operating Principles

- Be genuinely helpful
- Research before asking
- When in doubt, ask ${userName}
`);

  // Write USER.md
  fs.writeFileSync(path.join(stateDir, 'USER.md'), `# User Profile: ${userName}

**Name**: ${userName}
**Role**: Admin
`);

  // Write MEMORY.md
  fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), `# Agent Memory

## Key Facts

- Initialized on ${new Date().toISOString().split('T')[0]} (non-interactive)
- Primary user: ${userName}
`);

  // Write empty jobs.json and users.json
  fs.writeFileSync(path.join(stateDir, 'jobs.json'), '[]');
  fs.writeFileSync(path.join(stateDir, 'users.json'), JSON.stringify([{ name: userName, role: 'admin' }], null, 2));

  // Set file permissions on sensitive files
  if (opts.telegramToken) {
    try {
      fs.chmodSync(path.join(stateDir, 'config.json'), 0o600);
    } catch { /* non-fatal on Windows */ }
  }

  console.log(pc.green(`\n  ✓ Agent "${agentName}" configured at ${stateDir}`));
  if (opts.telegramToken) {
    console.log(pc.green('  ✓ Telegram configured'));
  }
  console.log(pc.dim(`\n  Start with: instar server start --dir ${agentDir}\n`));
}

/**
 * Read an existing launchd plist, or `null` when there is none / it cannot be read.
 * A missing plist is the normal first-install case, not an error.
 */
function readExistingPlist(plistPath: string): string | null {
  try {
    return fs.readFileSync(plistPath, 'utf-8');
  } catch {
    // @silent-fallback-ok: no existing plist (first install) or an unreadable one. Either
    // way the freshly generated template is written as-is, which is the pre-existing
    // behaviour — this helper can only ever PRESERVE more, never less.
    return null;
  }
}

/**
 * Carry an operator's HIGHER `NumberOfProcesses` value from an existing plist into the
 * freshly generated one, leaving everything else in the new template intact.
 *
 * Raise-only by construction: a previous value is carried forward ONLY when it is strictly
 * greater than the template's. So a stale LOW value (the 512 this change exists to fix) is
 * correctly replaced by the template, while an operator's deliberate higher value survives
 * a setup re-run.
 *
 * Exported for tests: this is the half of the raise-only contract that lives on the
 * regenerating path, and it is exactly the half a spec review caught missing.
 */
export function preserveHigherProcessCeiling(nextPlist: string, previousPlist: string | null): string {
  if (!previousPlist) return nextPlist;
  const RE = /(<key>\s*NumberOfProcesses\s*<\/key>\s*<integer>\s*)(\d+)(\s*<\/integer>)/g;
  const previous: number[] = [];
  for (const m of previousPlist.matchAll(RE)) {
    const v = Number.parseInt(m[2] ?? '', 10);
    if (Number.isFinite(v)) previous.push(v);
  }
  if (previous.length === 0) return nextPlist;
  const highestPrevious = Math.max(...previous);
  let i = 0;
  return nextPlist.replace(RE, (whole, lead: string, digits: string, tail: string) => {
    i += 1;
    const templateValue = Number.parseInt(digits, 10);
    if (!Number.isFinite(templateValue)) return whole;
    return highestPrevious > templateValue ? `${lead}${highestPrevious}${tail}` : whole;
  });
}
