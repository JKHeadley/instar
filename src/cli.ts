#!/usr/bin/env node

/**
 * instar CLI — Persistent autonomy infrastructure for AI agents.
 *
 * Usage:
 *   instar init my-project         # Create a new agent project from scratch
 *   instar init                    # Add agent infrastructure to existing project
 *   instar setup                   # Interactive setup wizard
 *   instar server start            # Start the persistent agent server
 *   instar server stop             # Stop the server
 *   instar status                  # Show agent infrastructure status
 *   instar user add                # Add a user profile
 *   instar job add                 # Add a job definition
 *   instar job list                # List all jobs
 *   instar relationship list       # List tracked relationships
 *   instar relationship import     # Import from Portal people-registry
 *   instar relationship export     # Export for Portal import
 *   instar add telegram            # Add Telegram messaging adapter
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import { initProject } from './commands/init.js';
import { SUPPORTED_FRAMEWORKS } from './core/TopicFrameworksStore.js';
import { SafeFsExecutor } from './core/SafeFsExecutor.js';
import { pinGlobalFetchToHttp1 } from './core/http1GlobalFetch.js';
import { widenConnectAttemptWindow } from './core/connectAttemptWindow.js';
// setup.ts is imported dynamically — it depends on @inquirer/prompts which requires Node 20.12+
import { startServer, stopServer, restartServer } from './commands/server.js';
import { showStatus } from './commands/status.js';
import { addUser, listUsers } from './commands/user.js';
import { addJob, listJobs } from './commands/job.js';
import { listRelationships, importRelationships, exportRelationships } from './commands/relationship.js';
import { listMachines, removeMachine, whoami, startPairing, joinMesh, leaveMesh, wakeup, doctor } from './commands/machine.js';
import { identityAdopt, identityInit, identityStatus } from './commands/identity.js';
import pc from 'picocolors';
import { getInstarVersion } from './core/Config.js';
import { resolveAgentDir } from './core/Config.js';
import { listAgents } from './core/AgentRegistry.js';
import { shouldRejectServerLifecycleFromSession } from './core/SessionServerGuard.js';

/**
 * Add or update Telegram configuration in the project config.
 */
async function addTelegram(opts: { token?: string; chatId?: string }): Promise<void> {
  const configPath = path.join(process.cwd(), '.instar', 'config.json');
  if (!fs.existsSync(configPath)) {
    console.log(pc.red('No .instar/config.json found. Run `instar init` first.'));
    process.exit(1);
  }

  let token = opts.token;
  let chatId = opts.chatId;

  // If not provided via flags, show usage
  if (!token || !chatId) {
    console.log(pc.yellow('Both --token and --chat-id are required.'));
    console.log();
    console.log('Usage:');
    console.log(`  instar add telegram --token YOUR_BOT_TOKEN --chat-id -100YOUR_GROUP_ID`);
    console.log();
    console.log('Get a bot token from @BotFather on Telegram.');
    console.log('Get the chat ID by adding @RawDataBot to your forum group.');
    process.exit(1);
  }

  // Read, update, write config
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let config: any;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch {
    console.log(pc.red('Failed to parse .instar/config.json. Check that it contains valid JSON.'));
    process.exit(1);
  }

  if (!config.messaging) config.messaging = [];

  // Remove existing Telegram config if any
  config.messaging = config.messaging.filter((m: { type: string }) => m.type !== 'telegram');

  config.messaging.push({
    type: 'telegram',
    enabled: true,
    config: {
      token,
      chatId,
      pollIntervalMs: 2000,
    },
  });

  const tmpPath = configPath + `.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2));
    fs.renameSync(tmpPath, configPath);
  } catch (err) {
    try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/cli.ts:93' }); } catch { /* ignore */ }
    throw err;
  }

  console.log(pc.green('Telegram adapter configured successfully!'));
  console.log(`  Bot token: ${token!.slice(0, 8)}...`);
  console.log(`  Chat ID: ${chatId}`);
  console.log();
  console.log(`Restart the server to apply: ${pc.cyan('instar server stop && instar server start')}`);
}

/**
 * Add Sentry error monitoring configuration.
 */
async function addSentry(opts: { dsn?: string }): Promise<void> {
  const configPath = path.join(process.cwd(), '.instar', 'config.json');
  if (!fs.existsSync(configPath)) {
    console.log(pc.red('No .instar/config.json found. Run `instar init` first.'));
    process.exit(1);
  }

  if (!opts.dsn) {
    console.log(pc.yellow('The --dsn option is required.'));
    console.log();
    console.log('Usage:');
    console.log(`  instar add sentry --dsn https://examplePublicKey@o0.ingest.sentry.io/0`);
    console.log();
    console.log('Get your DSN from https://sentry.io → Project Settings → Client Keys (DSN)');
    process.exit(1);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let config: any;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch {
    console.log(pc.red('Failed to parse .instar/config.json. Check that it contains valid JSON.'));
    process.exit(1);
  }

  if (!config.monitoring) {
    config.monitoring = {};
  }

  config.monitoring.sentry = {
    enabled: true,
    dsn: opts.dsn,
  };

  const tmpPath = configPath + `.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2));
    fs.renameSync(tmpPath, configPath);
  } catch (err) {
    try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/cli.ts:148' }); } catch { /* ignore */ }
    throw err;
  }

  console.log(pc.green('Sentry error monitoring configured!'));
  console.log(`  DSN: ${opts.dsn.slice(0, 30)}...`);
  console.log();
  console.log(`Restart the server to apply: ${pc.cyan('instar server stop && instar server start')}`);
}

/**
 * Add email (Gmail) integration configuration.
 */
async function addEmail(opts: { credentialsFile?: string; tokenFile?: string }): Promise<void> {
  const configPath = path.join(process.cwd(), '.instar', 'config.json');
  if (!fs.existsSync(configPath)) {
    console.log(pc.red('No .instar/config.json found. Run `instar init` first.'));
    process.exit(1);
  }

  if (!opts.credentialsFile) {
    console.log(pc.yellow('The --credentials-file option is required.'));
    console.log();
    console.log('Usage:');
    console.log(`  instar add email --credentials-file ./credentials.json`);
    console.log();
    console.log('To get credentials:');
    console.log('  1. Go to https://console.cloud.google.com → APIs & Services → Credentials');
    console.log('  2. Create OAuth 2.0 Client ID (Desktop app)');
    console.log('  3. Download the credentials JSON file');
    process.exit(1);
  }

  // Read, update, write config
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let config: any;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch {
    console.log(pc.red('Failed to parse .instar/config.json. Check that it contains valid JSON.'));
    process.exit(1);
  }

  if (!config.messaging) config.messaging = [];

  // Remove existing email config if any
  config.messaging = config.messaging.filter((m: { type: string }) => m.type !== 'email');

  config.messaging.push({
    type: 'email',
    enabled: true,
    config: {
      credentialsFile: opts.credentialsFile,
      tokenFile: opts.tokenFile || path.join(process.cwd(), '.instar', 'gmail-token.json'),
    },
  });

  const tmpPath = configPath + `.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2));
    fs.renameSync(tmpPath, configPath);
  } catch (err) {
    try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/cli.ts:211' }); } catch { /* ignore */ }
    throw err;
  }

  console.log(pc.green('Email (Gmail) integration configured!'));
  console.log(`  Credentials: ${opts.credentialsFile}`);
  console.log(`  Token file: ${opts.tokenFile || '.instar/gmail-token.json'}`);
  console.log();
  console.log(`Restart the server to apply: ${pc.cyan('instar server stop && instar server start')}`);
}

/**
 * Enable quota tracking in the project config.
 */
async function addQuota(opts: { stateFile?: string }): Promise<void> {
  const configPath = path.join(process.cwd(), '.instar', 'config.json');
  if (!fs.existsSync(configPath)) {
    console.log(pc.red('No .instar/config.json found. Run `instar init` first.'));
    process.exit(1);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let config: any;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch {
    console.log(pc.red('Failed to parse .instar/config.json. Check that it contains valid JSON.'));
    process.exit(1);
  }

  if (!config.monitoring) {
    config.monitoring = {};
  }

  config.monitoring.quotaTracking = true;

  if (opts.stateFile) {
    config.monitoring.quotaStateFile = opts.stateFile;
  }

  const tmpPath = configPath + `.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2));
    fs.renameSync(tmpPath, configPath);
  } catch (err) {
    try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/cli.ts:257' }); } catch { /* ignore */ }
    throw err;
  }

  console.log(pc.green('Quota tracking enabled!'));
  console.log();
  if (opts.stateFile) {
    console.log(`  State file: ${opts.stateFile}`);
  }
  console.log('The agent will now track Claude API usage and throttle jobs when usage is high.');
  console.log();
  console.log(`Restart the server to apply: ${pc.cyan('instar server stop && instar server start')}`);
}

const program = new Command();

async function callLocalContinuation(pathname: string, method = 'GET', body?: unknown): Promise<unknown> {
  const cfgPath = path.join(process.cwd(), '.instar', 'config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { port?: number; authToken?: string | { env?: string } };
  const configuredToken = typeof cfg.authToken === 'string'
    ? cfg.authToken
    : (cfg.authToken?.env ? process.env[cfg.authToken.env] : undefined);
  const authToken = process.env.INSTAR_AUTH_TOKEN ?? configuredToken ?? '';
  const response = await fetch(`http://127.0.0.1:${cfg.port ?? 4040}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${authToken}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const parsed = await response.json() as Record<string, unknown>;
  if (!response.ok) throw new Error(String(parsed.error ?? `HTTP ${response.status}`));
  return parsed;
}

function rejectUnknownTopLevelCommand(program: Command, argv: string[]): void {
  const firstArg = argv[2];
  if (!firstArg || firstArg.startsWith('-')) {
    return;
  }

  if (firstArg === 'help') {
    program.outputHelp();
    process.exit(0);
  }

  const commandNames = new Set<string>();
  for (const command of program.commands) {
    commandNames.add(command.name());
    for (const alias of command.aliases()) {
      commandNames.add(alias);
    }
  }

  if (!commandNames.has(firstArg)) {
    console.error(`error: unknown command '${firstArg}'`);
    console.error(`Run 'instar --help' for available commands.`);
    process.exit(1);
  }
}

program
  .name('instar')
  .description('Persistent autonomy infrastructure for AI agents')
  .version(getInstarVersion())
  // Note: --framework is defined ONLY on subcommands (init, setup), not on the
  // program. Commander treats program-level options as global; defining
  // --framework here would intercept its value before the subcommand parser
  // sees it, so `instar init --framework codex-cli` silently dropped the
  // flag (verified via smoke test 2026-05-20). For the bareword path that
  // wants Codex, use `instar setup --framework codex-cli` explicitly.
  .action(async () => {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 13)) {
      console.error(`\n  Instar setup requires Node.js 22.13 or later.`);
      console.error(`  You're running Node.js ${process.versions.node}.`);
      console.error(`\n  Upgrade: https://nodejs.org/en/download\n`);
      process.exit(1);
    }
    const { runSetup } = await import('./commands/setup.js');
    return runSetup();
  }); // Default: run interactive setup when no subcommand given

// ── Setup (explicit alias) ────────────────────────────────────────

program
  .command('set-claude-key')
  .description('Put a new Claude sign-in key in place. Reads it from stdin or a hidden prompt.')
  .option('-d, --dir <path>', 'Agent directory')
  .action(async (opts) => {
    const { setClaudeKey } = await import('./commands/setClaudeKey.js');
    await setClaudeKey(opts);
  });

const alwaysAvailableCmd = program
  .command('always-available')
  .description('For the Instar Mac app\'s Always available switch: the before-login Claude sign-in and status');
alwaysAvailableCmd
  .command('token')
  .description('Store a claude setup-token code (from stdin) as this agent\'s Claude sign-in, after checking its email')
  .option('-d, --dir <path>', 'Agent directory')
  .option('--email <email>', 'The account the code must sign in as')
  .action(async (opts) => {
    const { alwaysAvailableTokenCommand } = await import('./commands/alwaysAvailable.js');
    await alwaysAvailableTokenCommand(opts);
  });
alwaysAvailableCmd
  .command('token-clear')
  .description('Undo: put the earlier Claude sign-in back if the stored code is still the one set here')
  .option('-d, --dir <path>', 'Agent directory')
  .action(async (opts) => {
    const { alwaysAvailableTokenClearCommand } = await import('./commands/alwaysAvailable.js');
    alwaysAvailableTokenClearCommand(opts);
  });
alwaysAvailableCmd
  .command('status')
  .description('FileVault on/off/unknown and whether the Always available code is in use, as JSON')
  .option('-d, --dir <path>', 'Agent directory')
  .action(async (opts) => {
    const { alwaysAvailableStatusCommand } = await import('./commands/alwaysAvailable.js');
    alwaysAvailableStatusCommand(opts);
  });

program
  .command('setup')
  .description('Interactive setup wizard (same as running `instar` with no args)')
  .option('--non-interactive', 'Run setup without LLM wizard (requires all flags)')
  .option('--name <name>', 'Agent name (non-interactive)')
  .option('--user <user>', 'User name (non-interactive)')
  .option('--telegram-token <token>', 'Telegram bot token (non-interactive)')
  .option('--telegram-group <group>', 'Telegram group/chat ID (non-interactive)')
  .option('--whatsapp-backend <backend>', 'WhatsApp backend: baileys or business-api (non-interactive)')
  .option('--whatsapp-phone <phone>', 'WhatsApp authorized phone number (non-interactive)')
  .option('--whatsapp-phone-number-id <id>', 'Business API phone number ID (non-interactive)')
  .option('--whatsapp-access-token <token>', 'Business API access token (non-interactive)')
  .option('--whatsapp-verify-token <token>', 'Business API webhook verify token (non-interactive)')
  .option('--scenario <number>', 'Scenario number 1-8 (non-interactive)')
  .option(
    '--framework <name>',
    `AI runtime to host the setup wizard: ${SUPPORTED_FRAMEWORKS.join(', ')} (claude-code default)`,
    (v: string) => {
      // ROUND-21: this was a hand-written list, stale since pi-cli landed, so
      // `setup --framework grok-build` exited 1 while `init --framework
      // grok-build` (35 lines below, fixed by hand) worked. Fixing one
      // sibling and not the other is the whole failure mode — so both now
      // DERIVE, and the help text derives too rather than being a second
      // copy that can rot on its own.
      const allowed: readonly string[] = SUPPORTED_FRAMEWORKS;
      if (!allowed.includes(v)) {
        console.error(`\n  --framework must be one of: ${allowed.join(', ')}\n`);
        process.exit(1);
      }
      return v;
    },
  )
  .action(async (opts) => {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 13)) {
      console.error(`\n  Instar setup requires Node.js 22.13 or later.`);
      console.error(`  You're running Node.js ${process.versions.node}.`);
      console.error(`\n  Upgrade: https://nodejs.org/en/download\n`);
      process.exit(1);
    }
    const { runSetup, runNonInteractiveSetup } = await import('./commands/setup.js');
    if (opts.nonInteractive) {
      return runNonInteractiveSetup(opts);
    }
    return runSetup({ framework: opts.framework });
  });

// ── Init ─────────────────────────────────────────────────────────

program
  .command('install')
  .description('Install Instar and create your first agent: the path that needs the fewest choices')
  .option('--resume', 'Continue an install that stopped or is waiting on you')
  .option('--yes', 'Agree to what the installer lists, without asking')
  .option('--answers <file>', 'A JSON file with name, purpose, door and autostart, for AI tools')
  .option('--status', 'Print the install status as JSON')
  .option('--restart', 'Begin again instead of continuing an unfinished install')
  .option('--for-app', 'The Instar Mac app is running this install and will connect itself')
  .option('--app-ticket', 'Write a fresh setup ticket for the Instar app (finished app installs only)')
  .option('--key <publicKey>', 'The Instar app\'s device key, with --app-ticket')
  .option('--replace-app-key', 'With --app-ticket: replace the key this Mac\'s own Instar app enrolled earlier (the app lost it)')
  .action(async (opts) => {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 13)) {
      console.error(`\n  Instar needs Node.js 22.13 or later, and you're running ${process.versions.node}.`);
      console.error(`  Upgrade: https://nodejs.org/en/download\n`);
      process.exit(1);
    }
    const { runInstallCommand, INSTALL_EXIT_CODES } = await import('./commands/install.js');
    const status = await runInstallCommand(opts);
    process.exit(INSTALL_EXIT_CODES[status]);
  });

program
  .command('init [project-name]')
  .description('Initialize agent infrastructure (fresh project, existing, or standalone)')
  .option('-d, --dir <path>', 'Project directory (default: current directory)')
  .option('--port <port>', 'Server port (default: 4040)', (v: string) => parseInt(v, 10))
  .option('--standalone', 'Create a standalone agent at ~/.instar/agents/<name>/')
  .option('--autostart', 'Allow the agent to install its own start-on-login job even though init runs without a terminal')
  .option('--expires-in <duration>', 'Make this a throwaway agent that tears itself down after a duration (e.g. 30m, 6h, 2d)')
  .option('--keep', 'Never expire this agent, even if it lives in a temporary folder')
  .option(
    '--framework <name>',
    `AI runtime to target: ${SUPPORTED_FRAMEWORKS.join(', ')}, or both (claude-code default)`,
    (v: string) => {
      // Round-21: was kept "in lockstep" by hand — which is how it went stale
      // when pi-cli landed and stayed stale until grok-build tripped it
      // (2026-08-14). Derived now, so a sixth framework needs no edit here.
      const allowed = [...SUPPORTED_FRAMEWORKS, 'both'];
      if (!allowed.includes(v)) {
        console.error(`\n  --framework must be one of: ${allowed.join(', ')}\n`);
        process.exit(1);
      }
      return v;
    },
  )
  .action((projectName, opts) => {
    return initProject({ ...opts, name: projectName });
  });

// ── Codex ordinary-work continuation ─────────────────────────────

const continuationCmd = program
  .command('continuation')
  .description('Manage the bounded Codex task-continuation ledger');

continuationCmd
  .command('start')
  .requiredOption('--topic <id>', 'Topic id')
  .requiredOption('--task <text...>', 'One or more explicit tasks')
  .option('--duration <seconds>', 'Duration ceiling', (v: string) => Number(v))
  .option('--max-continuations <count>', 'Turn ceiling', (v: string) => Number(v))
  .action(async (opts) => {
    const result = await callLocalContinuation('/continuation/start', 'POST', {
      topicId: opts.topic,
      tasks: opts.task,
      durationSeconds: opts.duration,
      maxContinuations: opts.maxContinuations,
    });
    console.log(JSON.stringify(result));
  });

continuationCmd.command('status <topic>').action(async (topic) => {
  console.log(JSON.stringify(await callLocalContinuation(`/continuation/${encodeURIComponent(topic)}/status`)));
});

continuationCmd
  .command('renew <topic>')
  .description('Mint a fresh bounded generation while preserving the existing task checklist')
  .option('--duration <seconds>', 'Duration ceiling', (v: string) => Number(v))
  .option('--max-continuations <count>', 'Turn ceiling', (v: string) => Number(v))
  .action(async (topic, opts) => {
    console.log(JSON.stringify(await callLocalContinuation(`/continuation/${encodeURIComponent(topic)}/renew`, 'POST', {
      durationSeconds: opts.duration,
      maxContinuations: opts.maxContinuations,
    })));
  });

continuationCmd.command('complete <topic> <ordinal>').action(async (topic, ordinal) => {
  console.log(JSON.stringify(await callLocalContinuation(`/continuation/${encodeURIComponent(topic)}/complete`, 'POST', { ordinal: Number(ordinal) })));
});

continuationCmd.command('stop <topic>').action(async (topic) => {
  console.log(JSON.stringify(await callLocalContinuation(`/continuation/${encodeURIComponent(topic)}/stop`, 'POST')));
});

continuationCmd.command('stop-all').action(async () => {
  console.log(JSON.stringify(await callLocalContinuation('/continuation/stop-all', 'POST')));
});

// ── Add ───────────────────────────────────────────────────────────

const addCmd = program
  .command('add')
  .description('Add capabilities to the agent');

addCmd
  .command('telegram')
  .description('Add Telegram messaging adapter')
  .option('--token <token>', 'Telegram bot token (from @BotFather)')
  .option('--chat-id <id>', 'Telegram forum supergroup chat ID')
  .action((opts) => addTelegram(opts));

addCmd
  .command('email')
  .description('Add email integration (Gmail)')
  .option('--credentials-file <path>', 'Path to Google OAuth credentials JSON file')
  .option('--token-file <path>', 'Path to store Gmail auth token')
  .action((opts) => addEmail(opts));

addCmd
  .command('whatsapp')
  .description('Add WhatsApp messaging adapter')
  .option('--backend <backend>', 'Backend: baileys (free, QR auth) or business-api (paid, Meta API)', 'baileys')
  .option('--auth-method <method>', 'Auth method: qr (scan code) or pairing-code (8-digit code)', 'qr')
  .option('--phone <number>', 'Phone number for pairing code auth (E.164 format: +1234567890)')
  .option('--authorized <numbers>', 'Comma-separated authorized phone numbers (E.164). Empty = allow all.')
  .option('--encrypt', 'Encrypt auth credentials at rest (recommended)')
  .option('--phone-number-id <id>', 'Meta Phone Number ID (Business API)')
  .option('--access-token <token>', 'Meta access token (Business API)')
  .option('--webhook-verify-token <token>', 'Webhook verification token (Business API)')
  .option('--app-secret <secret>', 'Meta app secret that signs webhook deliveries (Business API; or set WHATSAPP_APP_SECRET)')
  .option('--webhook-port <port>', 'Webhook port if different from server port (Business API)', parseInt)
  .action(async (opts) => {
    const { addWhatsApp } = await import('./commands/whatsapp.js');
    return addWhatsApp(opts);
  });

addCmd
  .command('slack')
  .description('Add Slack messaging adapter (tokens entered interactively)')
  .action(async () => {
    const { addSlack } = await import('./commands/slack-cli.js');
    return addSlack();
  });

addCmd
  .command('sentry')
  .description('Add Sentry error monitoring')
  .option('--dsn <dsn>', 'Sentry DSN')
  .action((opts) => addSentry(opts));

addCmd
  .command('quota')
  .description('Add Claude API quota tracking')
  .option('--state-file <path>', 'Path to quota state file (default: .instar/state/quota.json)')
  .action((opts) => addQuota(opts));

// ── Mobile: owner introducers (docs/specs/mobile-pairing-introducer.md) ──

const mobileCmd = program
  .command('mobile')
  .description('Phone pairing settings for the Instar app');
const introducerCmd = mobileCmd
  .command('introducer')
  .description('Agents whose owner phones may add this agent with Face ID');
introducerCmd.command('show')
  .description("Print this agent's own introducer entry, to add to an agent it creates")
  .option('--dir <path>', 'Agent directory (default: detected)')
  .option('--json', 'Print the entry as JSON')
  .action(async (opts) => { const m = await import('./commands/mobileIntroducer.js'); m.showIntroducer(opts); });
introducerCmd.command('add')
  .description("Trust an introducer's owner phones on this agent (restart to apply)")
  .requiredOption('--name <name>', 'The introducing agent\'s name')
  .requiredOption('--key <publicKey>', 'Its introducer key (from `instar mobile introducer show` on it)')
  .option('--dir <path>', 'Agent directory (default: detected)')
  .action(async (opts) => { const m = await import('./commands/mobileIntroducer.js'); m.addIntroducer(opts); });
introducerCmd.command('remove')
  .description('Stop trusting an introducer (restart to apply)')
  .requiredOption('--key <publicKey>', 'The introducer key to remove')
  .option('--dir <path>', 'Agent directory (default: detected)')
  .action(async (opts) => { const m = await import('./commands/mobileIntroducer.js'); m.removeIntroducer(opts); });
mobileCmd.command('add-phone')
  .description("Add your first phone at this computer: same Wi-Fi, no account (asks for the dashboard PIN)")
  .option('--anywhere', 'Use the address that works away from home (Tailscale) instead of the home address')
  .option('--json', 'Print the setup as JSON')
  .option('--port <port>', 'The home-network port to use (default: the stored one, else the main port + 20000)', (v: string) => parseInt(v, 10))
  .option('--dir <path>', 'Agent directory (default: detected)')
  .action(async (opts) => { const m = await import('./commands/mobileAddPhone.js'); await m.addPhone(opts); });
mobileCmd.command('ceremony-credential')
  .description("For the Instar app on this computer: make a one-time credential for one phone setup (run as the agent's own user)")
  .option('--for <ceremony>', 'The ceremony it is for', 'phone-setup')
  .option('--json', 'Print it as JSON')
  .option('--dir <path>', 'Agent directory (default: detected)')
  .action(async (opts) => { const m = await import('./commands/mobileCeremonyCredential.js'); m.ceremonyCredential(opts); });
introducerCmd.command('list')
  .description('List the introducers this agent trusts')
  .option('--dir <path>', 'Agent directory (default: detected)')
  .action(async (opts) => { const m = await import('./commands/mobileIntroducer.js'); m.listIntroducers(opts); });

// ── Remove ──────────────────────────────────────────────────────

const removeAdapterCmd = program
  .command('remove')
  .description('Remove capabilities from the agent');

removeAdapterCmd
  .command('slack')
  .description('Remove Slack messaging adapter and purge associated data')
  .action(async () => {
    const { removeSlack } = await import('./commands/slack-cli.js');
    return removeSlack();
  });

// ── Worktree (parallel-dev isolation) ────────────────────────────

program.command('design:inspect')
  .description('Read manual design policy signals from two committed Git trees (no merge authority)')
  .option('--feedback', 'Include manual feedback structure and history observations; no source verification')
  .requiredOption('--base <ref>', 'Explicit trusted base commit or ref')
  .option('--head <ref>', 'Candidate commit or ref', 'HEAD')
  .option('--repo <path>', 'Git repository to read', '.')
  .action(async (options) => {
    const { runDesignPolicyInspection } = await import('./commands/designInspect.js');
    process.exitCode = await runDesignPolicyInspection(options);
  });

const worktreeCmd = program
  .command('worktree')
  .description(
    'Agent worktree operations. `create` places a sandbox-safe worktree of the shared ' +
      'instar repo inside the agent home (see docs/specs/AGENT-WORKTREE-CONVENTION-SPEC.md). ' +
      '`register-keypair` is a separate operator tool for parallel-dev topic-worktree ' +
      'isolation cryptography (see docs/specs/PARALLEL-DEV-ISOLATION-SPEC.md).',
  );

worktreeCmd
  .command('register-keypair')
  .description('Move a migration-generated Ed25519 keypair into the configured keyvault backend')
  .requiredOption('--private <path>', 'Path to the private-key PEM file (usually the .NEW file from migrate-incident-2026-04-17.mjs)')
  .option('--keep-input', 'Do NOT delete the input private-key file after registration (default: delete)')
  .option('--backend <name>', 'Force backend: keychain | flatfile (default: auto-detect)')
  .action(async (opts) => {
    const { registerKeypair } = await import('./commands/worktree.js');
    try {
      await registerKeypair({
        privatePath: opts.private,
        keepInputFile: !!opts.keepInput,
        forceBackend: opts.backend,
      });
    } catch (err) {
      console.error(pc.red(`register-keypair failed: ${(err as Error).message}`));
      process.exit(1);
    }
  });

worktreeCmd
  .command('create <branch>')
  .description(
    'Create a git worktree of the shared instar repo inside the agent home ' +
      '(~/.instar/agents/<agent>/.worktrees/<slug>). Agent home is resolved from ' +
      'INSTAR_AGENT_HOME (set by the agent launcher) or by walking up from the CWD. ' +
      'The instar repo itself is resolved from INSTAR_REPO, then the CWD, then ' +
      'INSTAR_AGENT_HOME, then the default checkout locations — so run this from inside ' +
      'your checkout, or set INSTAR_REPO when it lives elsewhere. ' +
      'Caveat: GIT_AUTHOR_NAME / GIT_COMMITTER_EMAIL in the environment override the ' +
      "per-worktree identity this command sets — agents that need attribution must avoid exporting those vars.",
  )
  .option('--slug <slug>', 'Override the worktree directory slug (defaults to branch with `/` → `-`)')
  .option('--no-share-node-modules', 'Skip the symlink to the shared node_modules (full isolation)')
  .option('--base <branch>', 'Override the base branch for new branches (defaults to origin/HEAD)')
  .action(async (branch, opts) => {
    const { createWorktree } = await import('./commands/worktree.js');
    try {
      await createWorktree({
        branch,
        slug: opts.slug,
        shareNodeModules: opts.shareNodeModules,
        baseBranch: opts.base,
      });
    } catch (err) {
      console.error(pc.red(`worktree create failed: ${(err as Error).message}`));
      process.exit(1);
    }
  });

worktreeCmd
  .command('provision <path>')
  .description(
    'Set up a checkout that was made some other way (git worktree add, a lane script) ' +
      'exactly as `worktree create` does: active hooks, the hook Node pin, and dependencies ' +
      'that load under that Node. Keeps an existing node_modules folder if it passes the check; ' +
      'refuses a node_modules link. The instar repo is resolved as for `worktree create`.',
  )
  .option('--no-share-node-modules', 'Do not reuse the shared install when node_modules is missing')
  .option('--node <path>', "Node to check dependencies with and pin for hooks (default: the repo's pinned hook Node, else the Node running this command)")
  .action(async (target: string, opts: { shareNodeModules?: boolean; node?: string }) => {
    const { provisionWorktree } = await import('./commands/worktree.js');
    try {
      provisionWorktree({
        worktreePath: path.resolve(target),
        shareNodeModules: opts.shareNodeModules,
        nodePath: opts.node ? path.resolve(opts.node) : undefined,
      });
    } catch (err) {
      console.error(pc.red(`worktree provision failed: ${(err as Error).message}`));
      process.exit(1);
    }
  });

// ── Codex (hand-started Codex CLI) ────────────────────────────────

const codexCmd = program
  .command('codex')
  .description(
    'Tools for a Codex CLI the operator starts BY HAND. `connect <agent>` writes that ' +
      "agent's Threadline MCP entry into the shared Codex user config " +
      '($CODEX_HOME/config.toml, default ~/.codex/config.toml). Codex sessions Instar ' +
      'launches never need this — each gets its own entry per session.',
  );

codexCmd
  .command('connect <agent>')
  .description(
    "Point a hand-started Codex at ONE agent's Threadline MCP server by writing " +
      '[mcp_servers."threadline"] into the shared Codex user config. The file is shared by ' +
      'every Codex on this machine, so the entry names one agent at a time — the last one ' +
      'connected. Honors CODEX_HOME.',
  )
  .option('--dry-run', 'Print the entry that would be written; write nothing')
  .action(async (agent: string, opts: { dryRun?: boolean }) => {
    const { connectCodex, formatConnectCodexReport } = await import('./commands/codex.js');
    try {
      const result = await connectCodex({ agent, dryRun: !!opts.dryRun });
      console.log(formatConnectCodexReport(result));
    } catch (err) {
      console.error(pc.red(`codex connect failed: ${(err as Error).message}`));
      process.exit(1);
    }
  });

// ── Spec review (standards-conformance gate) ─────────────────────

const specCmd = program
  .command('spec')
  .description('Spec-authoring tools (the standards-conformance gate).');

specCmd
  .command('conformance <path>')
  .description('Check a draft spec against the living constitution and print a rule-by-rule report (signal only — never blocks).')
  .option('-d, --dir <path>', 'Project directory')
  .option('--port <port>', 'Server port (defaults to config.port, else 4040)', (v: string) => parseInt(v, 10))
  .option('--json', 'Emit the raw JSON report instead of formatted output')
  .action(async (specPath: string, opts: { dir?: string; port?: number; json?: boolean }) => {
    const { runSpecConformance } = await import('./commands/spec.js');
    await runSpecConformance({ specPath, dir: opts.dir, port: opts.port, json: opts.json });
  });

// ── Backup ───────────────────────────────────────────────────────

const backupCmd = program
  .command('backup')
  .description('Manage agent state backups');

backupCmd
  .command('create')
  .description('Create a manual backup')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { createBackup } = await import('./commands/backup.js');
    return createBackup(opts);
  });

backupCmd
  .command('list')
  .description('List available backup snapshots')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { listBackups } = await import('./commands/backup.js');
    return listBackups(opts);
  });

backupCmd
  .command('restore [id]')
  .description('Restore from a backup snapshot (latest if no ID)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (id, opts) => {
    const { restoreBackup } = await import('./commands/backup.js');
    return restoreBackup(id, opts);
  });

// ── Borrowed-machine helper (local-verify-borrowed-unit-slices) ──

const helperCmd = program
  .command('helper')
  .description('Owner controls for this machine\'s borrowed-machine test helper (pause, resume, uninstall)');

helperCmd
  .command('pause')
  .description('Pause the helper: it refuses new work and stops current work')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { helperPause } = await import('./commands/helper.js');
    return helperPause(opts, true);
  });

helperCmd
  .command('resume')
  .description('Resume the helper: it accepts new work again')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { helperPause } = await import('./commands/helper.js');
    return helperPause(opts, false);
  });

helperCmd
  .command('uninstall')
  .description('Remove the helper sandbox, its learned list and its setting (needs --yes)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--yes', 'Actually remove (without it, only lists what would be removed)')
  .action(async (opts) => {
    const { helperUninstall } = await import('./commands/helper.js');
    return helperUninstall(opts);
  });

// ── Git State ────────────────────────────────────────────────────

const gitCmd = program
  .command('git')
  .description('Git-backed state tracking (standalone agents only)');

gitCmd
  .command('init')
  .description('Initialize git tracking in the agent state directory')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gitInit } = await import('./commands/git.js');
    return gitInit(opts);
  });

gitCmd
  .command('status')
  .description('Show git tracking status')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gitStatus } = await import('./commands/git.js');
    return gitStatus(opts);
  });

gitCmd
  .command('push')
  .description('Push state to remote')
  .option('-d, --dir <path>', 'Project directory')
  .option('--confirm', 'Confirm first push to remote')
  .action(async (opts) => {
    const { gitPush } = await import('./commands/git.js');
    return gitPush(opts);
  });

gitCmd
  .command('pull')
  .description('Pull state from remote')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gitPull } = await import('./commands/git.js');
    return gitPull(opts);
  });

gitCmd
  .command('log')
  .description('Show recent commit history')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gitLog } = await import('./commands/git.js');
    return gitLog(opts);
  });

gitCmd
  .command('remote <url>')
  .description('Set remote URL for push/pull')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (url, opts) => {
    const { gitRemote } = await import('./commands/git.js');
    return gitRemote(url, opts);
  });

gitCmd
  .command('commit [message]')
  .description('Manual commit of state changes')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (message, opts) => {
    const { gitCommit } = await import('./commands/git.js');
    return gitCommit(message, opts);
  });

// ── Memory Search ────────────────────────────────────────────────

const memoryCmd = program
  .command('memory')
  .description('Search and manage agent memory index (FTS5)');

memoryCmd
  .command('search <query>')
  .description('Full-text search over agent memory files')
  .option('-d, --dir <path>', 'Project directory')
  .option('-l, --limit <count>', 'Max results (default: 10)', (v: string) => parseInt(v, 10))
  .action(async (query, opts) => {
    const { memorySearch } = await import('./commands/memory.js');
    return memorySearch(query, opts);
  });

memoryCmd
  .command('reindex')
  .description('Full rebuild of the SQLite memory index')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { memoryReindex } = await import('./commands/memory.js');
    return memoryReindex(opts);
  });

memoryCmd
  .command('status')
  .description('Show memory index statistics')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { memoryStatus } = await import('./commands/memory.js');
    return memoryStatus(opts);
  });

memoryCmd
  .command('export')
  .description('Generate MEMORY.md from SemanticMemory knowledge graph')
  .option('-d, --dir <path>', 'Project directory')
  .option('-o, --output <path>', 'Output file path (prints to stdout if omitted)')
  .option('-a, --agent <name>', 'Agent name for the header (default: Agent)')
  .option('--min-confidence <value>', 'Minimum confidence threshold (default: 0.2)', (v: string) => parseFloat(v))
  .option('--max-entities <count>', 'Maximum entities to include (default: 200)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const { memoryExport } = await import('./commands/memory.js');
    return memoryExport(opts);
  });

memoryCmd
  .command('backfill-evidence')
  .description(
    'One-shot WikiClaim migration: pattern-match legacy MemoryEntity.source ' +
      'and synthesize typed evidence rows (URL-only — see spec § Migration)',
  )
  .option('-d, --dir <path>', 'Project directory')
  .option('--dry-run', 'Print what would be backfilled without writing')
  .action(async (opts) => {
    const { memoryBackfillEvidence } = await import('./commands/memoryBackfillEvidence.js');
    return memoryBackfillEvidence(opts);
  });

// ── Knowledge Base ────────────────────────────────────────────────

const knowledgeCmd = program
  .command('knowledge')
  .description('Ingest URLs, documents, and transcripts into a searchable knowledge base');

knowledgeCmd
  .command('ingest <content>')
  .description('Ingest content into the knowledge base')
  .requiredOption('-t, --title <title>', 'Title for the content')
  .option('-u, --url <url>', 'Source URL')
  .option('--type <type>', 'Content type: article, transcript, doc (default: article)')
  .option('--tags <tags>', 'Comma-separated tags')
  .option('-s, --summary <summary>', 'Brief summary')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (content, opts) => {
    const { knowledgeIngest } = await import('./commands/knowledge.js');
    return knowledgeIngest(content, opts);
  });

knowledgeCmd
  .command('list')
  .description('List all ingested knowledge sources')
  .option('--tag <tag>', 'Filter by tag')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { knowledgeList } = await import('./commands/knowledge.js');
    return knowledgeList(opts);
  });

knowledgeCmd
  .command('search <query>')
  .description('Search knowledge base (scoped to knowledge/ sources)')
  .option('-l, --limit <count>', 'Max results (default: 10)', (v: string) => parseInt(v, 10))
  .option('-d, --dir <path>', 'Project directory')
  .action(async (query, opts) => {
    const { knowledgeSearch } = await import('./commands/knowledge.js');
    return knowledgeSearch(query, opts);
  });

knowledgeCmd
  .command('remove <sourceId>')
  .description('Remove a source from the knowledge base')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (sourceId, opts) => {
    const { knowledgeRemove } = await import('./commands/knowledge.js');
    return knowledgeRemove(sourceId, opts);
  });

// ── Semantic Memory ──────────────────────────────────────────────

const semanticCmd = program
  .command('semantic')
  .description('Manage the semantic memory knowledge graph');

semanticCmd
  .command('search <query>')
  .description('Search the knowledge graph')
  .option('-d, --dir <path>', 'Project directory')
  .option('-l, --limit <count>', 'Max results (default: 10)', (v: string) => parseInt(v, 10))
  .option('-t, --type <type>', 'Filter by entity type (fact, person, project, tool, pattern, decision, lesson)')
  .option('--domain <domain>', 'Filter by domain')
  .option('--min-confidence <value>', 'Minimum confidence (0.0-1.0)')
  .action(async (query, opts) => {
    const { semanticSearch } = await import('./commands/semantic.js');
    return semanticSearch(query, opts);
  });

semanticCmd
  .command('remember')
  .description('Add a knowledge entity to the graph')
  .requiredOption('-t, --type <type>', 'Entity type (fact, person, project, tool, pattern, decision, lesson)')
  .requiredOption('-n, --name <name>', 'Entity name')
  .requiredOption('-c, --content <content>', 'Entity content')
  .option('--confidence <value>', 'Confidence (0.0-1.0, default: 0.8)')
  .option('--source <source>', 'Source (default: cli)')
  .option('--tags <tags>', 'Comma-separated tags')
  .option('--domain <domain>', 'Domain grouping')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { semanticRemember } = await import('./commands/semantic.js');
    return semanticRemember(opts);
  });

semanticCmd
  .command('forget <id>')
  .description('Remove an entity and its edges')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (id, opts) => {
    const { semanticForget } = await import('./commands/semantic.js');
    return semanticForget(id, opts);
  });

semanticCmd
  .command('stats')
  .description('Show knowledge graph statistics')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { semanticStats } = await import('./commands/semantic.js');
    return semanticStats(opts);
  });

semanticCmd
  .command('export')
  .description('Export all entities and edges as JSON')
  .option('-o, --output <path>', 'Output file (defaults to stdout)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { semanticExport } = await import('./commands/semantic.js');
    return semanticExport(opts);
  });

semanticCmd
  .command('decay')
  .description('Run confidence decay on all entities')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { semanticDecay } = await import('./commands/semantic.js');
    return semanticDecay(opts);
  });

// ── Intent ────────────────────────────────────────────────────────

const intentCmd = program
  .command('intent')
  .description('Intent engineering — review decisions against stated intent');

intentCmd
  .command('reflect')
  .description('Review recent decisions against stated intent from AGENT.md')
  .option('-d, --dir <path>', 'Project directory')
  .option('--days <days>', 'Number of days to review (default: 7)', (v: string) => parseInt(v, 10))
  .option('--limit <count>', 'Max entries to show (default: 100)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const { intentReflect } = await import('./commands/intent.js');
    return intentReflect(opts);
  });

intentCmd
  .command('org-init [name]')
  .description('Create ORG-INTENT.md for organizational intent')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (name, opts) => {
    const { orgInit } = await import('./commands/org.js');
    return orgInit({ ...opts, name });
  });

intentCmd
  .command('validate')
  .description('Validate agent intent against org constraints')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { intentValidate } = await import('./commands/intent.js');
    return intentValidate(opts);
  });

intentCmd
  .command('drift')
  .description('Detect intent drift from decision journal trends')
  .option('-d, --dir <path>', 'Project directory')
  .option('--window <days>', 'Window size in days (default: 14)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const { intentDrift } = await import('./commands/intent.js');
    return intentDrift(opts);
  });

// ── Reflect (Living Skills) ──────────────────────────────────────

const reflectCmd = program
  .command('reflect')
  .description('Living Skills — view execution journal and patterns for jobs');

reflectCmd
  .command('job <slug>')
  .description('Show execution journal for a specific job')
  .option('-d, --dir <path>', 'Project directory')
  .option('--days <days>', 'Number of days to show (default: 30)', (v: string) => parseInt(v, 10))
  .option('--limit <count>', 'Max records to show (default: 10)', (v: string) => parseInt(v, 10))
  .option('--agent <id>', 'Agent ID (default: "default")')
  .action(async (slug: string, opts: Record<string, unknown>) => {
    const { reflectJob } = await import('./commands/reflect.js');
    return reflectJob(slug, opts as Parameters<typeof reflectJob>[1]);
  });

reflectCmd
  .command('all')
  .description('Show execution journal summary for all jobs')
  .option('-d, --dir <path>', 'Project directory')
  .option('--days <days>', 'Number of days to show (default: 30)', (v: string) => parseInt(v, 10))
  .option('--agent <id>', 'Agent ID (default: "default")')
  .action(async (opts: Record<string, unknown>) => {
    const { reflectAll } = await import('./commands/reflect.js');
    return reflectAll(opts as Parameters<typeof reflectAll>[0]);
  });

reflectCmd
  .command('analyze [slug]')
  .description('Detect patterns across execution history')
  .option('-d, --dir <path>', 'Project directory')
  .option('--days <days>', 'Number of days to analyze (default: 30)', (v: string) => parseInt(v, 10))
  .option('--agent <id>', 'Agent ID (default: "default")')
  .option('--all', 'Analyze all jobs')
  .option('--proposals', 'Show evolution proposals for detected patterns')
  .option('--min-runs <count>', 'Minimum runs for pattern detection (default: 3)', (v: string) => parseInt(v, 10))
  .action(async (slug: string | undefined, opts: Record<string, unknown>) => {
    const { analyzePatterns } = await import('./commands/reflect.js');
    return analyzePatterns(slug, opts as Parameters<typeof analyzePatterns>[1]);
  });

reflectCmd
  .command('consolidate')
  .description('Run full reflection cycle — analyze patterns, create proposals, record learnings')
  .option('-d, --dir <path>', 'Project directory')
  .option('--days <days>', 'Number of days to analyze (default: 7)', (v: string) => parseInt(v, 10))
  .option('--agent <id>', 'Agent ID (default: "default")')
  .option('--min-runs <count>', 'Minimum runs for pattern detection (default: 3)', (v: string) => parseInt(v, 10))
  .option('--dry-run', 'Show what would be proposed without writing to EvolutionManager')
  .action(async (opts: Record<string, unknown>) => {
    const { consolidateReflection } = await import('./commands/reflect.js');
    return consolidateReflection(opts as Parameters<typeof consolidateReflection>[0]);
  });

reflectCmd
  .command('run [slug]')
  .description('Run LLM-powered per-job reflection (requires Claude CLI or ANTHROPIC_API_KEY)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--days <days>', 'Number of days of history to include (default: 30)', (v: string) => parseInt(v, 10))
  .option('--agent <id>', 'Agent ID (default: "default")')
  .option('--session <id>', 'Specific session ID to reflect on')
  .option('--model <tier>', 'Model tier: fast, balanced, capable (default: capable)')
  .option('--all', 'Reflect on all jobs')
  .action(async (slug: string | undefined, opts: Record<string, unknown>) => {
    const { runReflection } = await import('./commands/reflect.js');
    return runReflection(slug, opts as Parameters<typeof runReflection>[1]);
  });

// ── Feedback ─────────────────────────────────────────────────────

program
  .command('feedback')
  .description('Submit feedback about Instar (bugs, features, improvements)')
  .option('--type <type>', 'Feedback type (bug|feature|improvement|question)', 'other')
  .option('--title <title>', 'Short title')
  .option('--description <desc>', 'Detailed description')
  .option('-d, --dir <path>', 'Project directory')
  .option('--port <port>', 'Server port (default: 4040)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const port = opts.port || 4040;
    const title = opts.title || 'CLI feedback submission';
    const description = opts.description || opts.title || 'No description provided';

    // Load config to get auth token if available
    let authToken: string | undefined;
    try {
      const { loadConfig } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      authToken = config.authToken;
    } catch { /* project may not be initialized yet */ }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const response = await fetch(`http://localhost:${port}/feedback`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ type: opts.type, title, description }),
        signal: AbortSignal.timeout(10_000),
      });

      if (response.ok) {
        const result = await response.json() as { message: string };
        console.log(result.message);
      } else {
        console.error(`Failed to submit feedback: ${response.statusText}`);
        console.error('Is the instar server running? Try: instar server start');
        process.exit(1);
      }
    } catch {
      console.error('Could not connect to instar server. Is it running?');
      console.error('Start it with: instar server start');
      process.exit(1);
    }
  });

// ── Telemetry (Baseline) ──────────────────────────────────────────

const telemetryCmd = program
  .command('telemetry')
  .description('Manage Baseline telemetry — anonymous cross-agent metrics');

telemetryCmd
  .command('status')
  .description('Show current Baseline telemetry status')
  .option('-d, --dir <path>', 'Project directory')
  .option('--port <port>', 'Server port (default: 4040)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const port = opts.port || 4040;
    let authToken: string | undefined;
    try {
      const { loadConfig } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      authToken = config.authToken;
    } catch { /* project may not be initialized */ }

    try {
      const headers: Record<string, string> = {};
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const response = await fetch(`http://localhost:${port}/telemetry/status`, {
        headers,
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const status = await response.json() as Record<string, unknown>;
        const baseline = status.baseline as Record<string, unknown> | undefined;
        const pc = (await import('picocolors')).default;

        console.log(pc.bold('Baseline Telemetry'));
        console.log(`  Enabled:       ${status.enabled ? pc.green('yes') : pc.dim('no')}`);
        console.log(`  Provisioned:   ${baseline?.provisioned ? pc.green('yes') : pc.dim('no')}`);
        if (baseline?.installationIdPrefix) {
          console.log(`  Installation:  ${baseline.installationIdPrefix}...`);
        }
        if (baseline?.lastSubmission) {
          console.log(`  Last sent:     ${baseline.lastSubmission}`);
        }
        if (baseline?.nextWindow) {
          console.log(`  Next window:   ${baseline.nextWindow}`);
        }
        if (baseline?.lastErrorCode) {
          console.log(`  Last error:    ${pc.red(String(baseline.lastErrorCode))}`);
        }
      } else {
        console.error(`Failed to get status: ${response.statusText}`);
        process.exit(1);
      }
    } catch {
      console.error('Could not connect to instar server. Is it running?');
      process.exit(1);
    }
  });

telemetryCmd
  .command('enable')
  .description('Enable Baseline — see how your agent compares to the population')
  .option('-d, --dir <path>', 'Project directory')
  .option('--port <port>', 'Server port (default: 4040)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const port = opts.port || 4040;
    const pc = (await import('picocolors')).default;
    const readline = await import('node:readline');

    // Show consent disclosure
    console.log(pc.bold('\n┌─ Enable Baseline ─────────────────────────────────────────┐'));
    console.log('│                                                            │');
    console.log('│  Baseline helps your agent know if it\'s healthy by         │');
    console.log('│  comparing its behavior to the population — anonymously.   │');
    console.log('│                                                            │');
    console.log(pc.bold('│  What\'s collected:'));
    console.log('│  • Job skip rates (with reasons), durations, results       │');
    console.log('│  • Model usage per job, schedule adherence                 │');
    console.log('│  • Version, uptime, feature flags (curated list only)      │');
    console.log('│  • Session activity (coarse bucket, not exact count)       │');
    console.log('│                                                            │');
    console.log(pc.bold('│  What\'s NEVER collected:'));
    console.log('│  • Names, prompts, memory, conversations, file paths       │');
    console.log('│  • Error messages, IP addresses, Telegram data             │');
    console.log('│  • Security configuration flags                            │');
    console.log('│                                                            │');
    console.log(pc.bold('│  How it works:'));
    console.log('│  • Anonymous ID: random UUID (not derived from your machine)│');
    console.log('│  • Submitted to: instar-telemetry.sagemind-ai.workers.dev  │');
    console.log('│  • Frequency: every 6 hours                                │');
    console.log('│  • Retention: 30 days (local and remote)                   │');
    console.log('│  • Every submission is logged locally for your review:      │');
    console.log('│    run `instar telemetry submissions` to inspect            │');
    console.log('│                                                            │');
    console.log('│  You can disable at any time with `instar telemetry disable`│');
    console.log('│  which deletes your local ID and requests remote deletion. │');
    console.log(pc.bold('└──────────────────────────────────────────────────────────┘\n'));

    // Ask for confirmation
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise<string>(resolve => {
      rl.question('  Enable Baseline? [y/N] ', resolve);
    });
    rl.close();

    if (answer.toLowerCase() !== 'y' && answer.toLowerCase() !== 'yes') {
      console.log(pc.dim('  Declined. No data will be sent.'));
      return;
    }

    let authToken: string | undefined;
    try {
      const { loadConfig } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      authToken = config.authToken;
    } catch { /* project may not be initialized */ }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const response = await fetch(`http://localhost:${port}/telemetry/enable`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const result = await response.json() as { installationId: string; message: string };
        console.log(pc.green(`\n  ✓ ${result.message}`));
        console.log(pc.dim(`    Installation ID: ${result.installationId}`));
        console.log(pc.dim('    Restart the server for submissions to begin.'));
      } else {
        const err = await response.json() as { error: string };
        console.error(pc.red(`  Failed: ${err.error}`));
        process.exit(1);
      }
    } catch {
      console.error('Could not connect to instar server. Is it running?');
      process.exit(1);
    }
  });

telemetryCmd
  .command('disable')
  .description('Disable Baseline telemetry and delete local identity')
  .option('-d, --dir <path>', 'Project directory')
  .option('--port <port>', 'Server port (default: 4040)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const port = opts.port || 4040;
    const pc = (await import('picocolors')).default;

    console.log(pc.yellow('\n  Warning: Re-enabling telemetry will create a new identity.'));
    console.log(pc.yellow('  Prior submission history is not recoverable.\n'));

    const readline = await import('node:readline');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise<string>(resolve => {
      rl.question('  Disable Baseline and delete identity? [y/N] ', resolve);
    });
    rl.close();

    if (answer.toLowerCase() !== 'y' && answer.toLowerCase() !== 'yes') {
      console.log(pc.dim('  Cancelled.'));
      return;
    }

    let authToken: string | undefined;
    try {
      const { loadConfig } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      authToken = config.authToken;
    } catch { /* project may not be initialized */ }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const response = await fetch(`http://localhost:${port}/telemetry/disable`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        const result = await response.json() as { remoteDeletion: string; message: string };
        console.log(pc.green(`  ✓ ${result.message}`));
        if (result.remoteDeletion !== 'success') {
          console.log(pc.dim(`    Remote deletion: ${result.remoteDeletion}`));
        }
      } else {
        const err = await response.json() as { error: string };
        console.error(pc.red(`  Failed: ${err.error}`));
        process.exit(1);
      }
    } catch {
      console.error('Could not connect to instar server. Is it running?');
      process.exit(1);
    }
  });

telemetryCmd
  .command('submissions')
  .description('View the local transparency log of Baseline submissions')
  .option('-n, --limit <limit>', 'Number of entries to show', (v: string) => parseInt(v, 10), 10)
  .option('-d, --dir <path>', 'Project directory')
  .option('--port <port>', 'Server port (default: 4040)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const port = opts.port || 4040;
    let authToken: string | undefined;
    try {
      const { loadConfig } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      authToken = config.authToken;
    } catch { /* project may not be initialized */ }

    try {
      const headers: Record<string, string> = {};
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const response = await fetch(`http://localhost:${port}/telemetry/submissions?limit=${opts.limit}`, {
        headers,
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const { submissions } = await response.json() as { submissions: Array<{ timestamp: string; responseStatus: number; payload: { jobs: { skips: unknown[] } } }> };
        const pc = (await import('picocolors')).default;

        if (submissions.length === 0) {
          console.log(pc.dim('No Baseline submissions yet.'));
          return;
        }

        for (const sub of submissions) {
          const status = sub.responseStatus === 200 ? pc.green('✓') : pc.red(`✗ ${sub.responseStatus}`);
          const jobCount = sub.payload?.jobs?.skips?.length ?? 0;
          console.log(`${status} ${sub.timestamp}  (${jobCount} skip metrics)`);
        }
        console.log(pc.dim(`\nShowing ${submissions.length} most recent. Use --limit for more.`));
      } else {
        console.error(`Failed: ${response.statusText}`);
        process.exit(1);
      }
    } catch {
      console.error('Could not connect to instar server. Is it running?');
      process.exit(1);
    }
  });

telemetryCmd
  .command('purge')
  .description('Request remote data deletion (secret-loss fallback)')
  .option('--force', 'Use unsigned deletion with 72h grace period')
  .option('-d, --dir <path>', 'Project directory')
  .option('--port <port>', 'Server port (default: 4040)', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    if (!opts.force) {
      console.error('This command requires --force. It sends an unsigned DELETE with a 72-hour grace period.');
      console.error('Use `instar telemetry disable` for normal deactivation.');
      process.exit(1);
    }

    const pc = (await import('picocolors')).default;
    console.log(pc.yellow('\n  This sends an unsigned DELETE request with a 72-hour grace period.'));
    console.log(pc.yellow('  During those 72 hours, anyone with the original secret can cancel it.\n'));

    const readline = await import('node:readline');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise<string>(resolve => {
      rl.question('  Proceed with unsigned purge? [y/N] ', resolve);
    });
    rl.close();

    if (answer.toLowerCase() !== 'y' && answer.toLowerCase() !== 'yes') {
      console.log(pc.dim('  Cancelled.'));
      return;
    }

    // Read install-id from state dir (even if secret is lost)
    let installationId: string | undefined;
    try {
      const { loadConfig } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      const { TelemetryAuth } = await import('./monitoring/TelemetryAuth.js');
      const auth = new TelemetryAuth(config.stateDir);
      installationId = auth.getInstallationId() ?? undefined;
    } catch { /* best-effort */ }

    if (!installationId) {
      console.error(pc.red('  Cannot find installation ID. No telemetry identity to purge.'));
      process.exit(1);
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      const resp = await fetch(`https://instar-telemetry.sagemind-ai.workers.dev/v1/telemetry/${installationId}`, {
        method: 'DELETE',
        headers: { 'X-Instar-Purge-Reason': 'secret-lost' },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (resp.ok) {
        console.log(pc.green('  ✓ Unsigned purge request accepted. Data will be deleted in 72 hours.'));
        console.log(pc.dim('    The original secret holder can cancel this within that window.'));
      } else {
        console.error(pc.red(`  Purge request failed: ${resp.status} ${resp.statusText}`));
        process.exit(1);
      }
    } catch {
      console.error(pc.red('  Network error — could not reach telemetry endpoint.'));
      process.exit(1);
    }
  });

// ── Server ────────────────────────────────────────────────────────

/** Guard: prevent sessions from restarting their own managing server. */
function rejectIfInsideSession(action: string, targetDir?: string): boolean {
  const decision = shouldRejectServerLifecycleFromSession({ action, targetDir });
  if (!decision.reject) return false;

  console.error(pc.red(decision.message ?? `Cannot '${action}' from inside a session.`));
  if (decision.detail) console.error(pc.dim(decision.detail));
  if (decision.next) console.error(pc.dim(decision.next));
  return true;
}

// ── Listener Daemon ──────────────────────────────────────────────────

const listenerCmd = program
  .command('listener')
  .description('Manage the standalone listener daemon');

listenerCmd
  .command('start')
  .description('Start the listener daemon')
  .option('--foreground', 'Run in foreground')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { startListener } = await import('./commands/listener.js');
    return startListener(opts);
  });

listenerCmd
  .command('stop')
  .description('Stop the listener daemon')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { stopListener } = await import('./commands/listener.js');
    return stopListener(opts);
  });

listenerCmd
  .command('status')
  .description('Show daemon state + connection info')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { listenerStatus } = await import('./commands/listener.js');
    return listenerStatus(opts);
  });

listenerCmd
  .command('logs')
  .description('Tail daemon log file')
  .option('-n, --lines <n>', 'Number of lines', '50')
  .option('-f, --follow', 'Follow log output')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { listenerLogs } = await import('./commands/listener.js');
    return listenerLogs({ ...opts, lines: parseInt(opts.lines, 10) });
  });

listenerCmd
  .command('restart')
  .description('Graceful restart (drain → reconnect)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { restartListener } = await import('./commands/listener.js');
    return restartListener(opts);
  });

listenerCmd
  .command('doctor')
  .description('Pre-flight check for listener daemon')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { listenerDoctor } = await import('./commands/listener.js');
    return listenerDoctor(opts);
  });

listenerCmd
  .command('install')
  .description('Install launchd plist / systemd unit for auto-start')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { installListener } = await import('./commands/listener.js');
    return installListener(opts);
  });

listenerCmd
  .command('uninstall')
  .description('Remove launchd plist / systemd unit')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { uninstallListener } = await import('./commands/listener.js');
    return uninstallListener(opts);
  });

listenerCmd
  .command('purge')
  .description('Delete all listener data (GDPR right-to-erasure)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--force', 'Confirm deletion')
  .action(async (opts) => {
    const { purgeListener } = await import('./commands/listener.js');
    return purgeListener(opts);
  });

// ── Server ──────────────────────────────────────────────────────────

const serverCmd = program
  .command('server')
  .description('Manage the persistent agent server');

serverCmd
  .command('start [name]')
  .description('Start the agent server (optional: standalone agent name)')
  .option('--foreground', 'Run in foreground (default: background via tmux)')
  .option('--no-telegram', 'Skip Telegram polling (use when lifeline manages Telegram)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (name, opts) => {
    if (name && !opts.dir) {
      try {
        opts.dir = resolveAgentDir(name);
      } catch (err) {
        console.log(pc.red(`Agent "${name}" not found: ${err instanceof Error ? err.message : err}`));
        process.exit(1);
      }
    }
    if (rejectIfInsideSession('server start', opts.dir)) return;
    return startServer(opts);
  });

serverCmd
  .command('stop [name]')
  .description('Stop the agent server (optional: standalone agent name)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (name, opts) => {
    if (name && !opts.dir) {
      try {
        opts.dir = resolveAgentDir(name);
      } catch (err) {
        console.log(pc.red(`Agent "${name}" not found: ${err instanceof Error ? err.message : err}`));
        process.exit(1);
      }
    }
    if (rejectIfInsideSession('server stop', opts.dir)) return;
    return stopServer(opts);
  });

serverCmd
  .command('rollback [name]')
  .description('With the server stopped, go back to the version kept beside the install (stop the launcher first; it does not start the server)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (name, opts) => {
    if (name && !opts.dir) {
      try {
        opts.dir = resolveAgentDir(name);
      } catch (err) {
        console.log(pc.red(`Agent "${name}" not found: ${err instanceof Error ? err.message : err}`));
        process.exit(1);
      }
    }
    const { runServerRollback } = await import('./commands/serverRollback.js');
    return runServerRollback(opts);
  });

serverCmd
  .command('restart [name]')
  .description('Restart the agent server (handles launchd/systemd lifecycle)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (name, opts) => {
    if (name && !opts.dir) {
      try {
        opts.dir = resolveAgentDir(name);
      } catch (err) {
        console.log(pc.red(`Agent "${name}" not found: ${err instanceof Error ? err.message : err}`));
        process.exit(1);
      }
    }
    if (rejectIfInsideSession('server restart', opts.dir)) return;
    return restartServer(opts);
  });

// ── Status ────────────────────────────────────────────────────────

program
  .command('status [name]')
  .description('Show agent infrastructure status (optional: standalone agent name)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (name, opts) => {
    if (name && !opts.dir) {
      const { resolveAgentDir } = await import('./core/Config.js');
      try {
        opts.dir = resolveAgentDir(name);
      } catch (err) {
        console.log(pc.red(`Agent "${name}" not found: ${err instanceof Error ? err.message : err}`));
        process.exit(1);
      }
    }
    return showStatus(opts);
  });

// ── User ──────────────────────────────────────────────────────────

const userCmd = program
  .command('user')
  .description('Manage users');

userCmd
  .command('add')
  .description('Add a user profile')
  .requiredOption('--id <id>', 'User ID')
  .requiredOption('--name <name>', 'User display name')
  .option('--telegram <topicId>', 'Telegram topic ID')
  .option('--email <email>', 'Email address')
  .option('--slack <userId>', 'Slack user ID')
  .option('--permissions <perms>', 'Comma-separated permissions', (v: string) => v.split(','))
  .action(addUser);

userCmd
  .command('list')
  .description('List all users')
  .option('-d, --dir <path>', 'Project directory')
  .action(listUsers);

// ── Relationship ─────────────────────────────────────────────────

const relCmd = program
  .command('relationship')
  .description('Manage relationship records (PROP-166)');

relCmd
  .command('list')
  .description('List all tracked relationships')
  .option('--sort <by>', 'Sort by: significance, recent, name', 'significance')
  .action(listRelationships);

relCmd
  .command('import')
  .description('Import relationships from Portal people-registry export')
  .requiredOption('--file <path>', 'Path to Portal export JSON file')
  .option('--dry-run', 'Preview what would be imported without making changes')
  .action(importRelationships);

relCmd
  .command('export')
  .description('Export relationships for Portal import')
  .option('--file <path>', 'Output file path (stdout if omitted)')
  .option('--min-significance <n>', 'Minimum significance (1-10) to include', '0')
  .action(exportRelationships);

// ── Job ───────────────────────────────────────────────────────────

const jobCmd = program
  .command('job')
  .description('Manage scheduled jobs');

jobCmd
  .command('add')
  .description('Add a job definition')
  .requiredOption('--slug <slug>', 'Job identifier')
  .requiredOption('--name <name>', 'Job display name')
  .requiredOption('--schedule <cron>', 'Cron expression')
  .option('--description <desc>', 'Job description')
  .option('--priority <priority>', 'Priority (critical|high|medium|low)', 'medium')
  .option('--model <model>', 'Model tier (opus|sonnet|haiku)', 'opus')
  .option('--type <type>', 'Execution type (skill|prompt|script)', 'prompt')
  .option('--execute <value>', 'Execution value (skill name, prompt text, or script path)')
  .action(addJob);

jobCmd
  .command('list')
  .description('List all jobs')
  .option('-d, --dir <path>', 'Project directory')
  .action(listJobs);

jobCmd
  .command('handoff <slug>')
  .description('Write handoff notes for the next execution of a job')
  .requiredOption('--notes <notes>', 'Handoff notes (human-readable context for next execution)')
  .option('--state <json>', 'JSON state snapshot to pass to next execution')
  .option('--run-id <runId>', 'Specific run ID (defaults to most recent pending/active run)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (slug: string, opts: { notes: string; state?: string; runId?: string; dir?: string }) => {
    const { jobHandoff } = await import('./commands/job.js');
    await jobHandoff(slug, opts);
  });

jobCmd
  .command('history [slug]')
  .description('Show job run history with handoff notes')
  .option('-n, --limit <n>', 'Number of runs to show (default: 10)', (v: string) => parseInt(v, 10))
  .option('--handoff-only', 'Only show runs with handoff notes')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (slug: string | undefined, opts: { limit?: number; handoffOnly?: boolean; dir?: string }) => {
    const { jobHistory } = await import('./commands/job.js');
    await jobHistory(slug, opts);
  });

jobCmd
  .command('continuity <slug>')
  .description('Show what the next execution of a job will inherit (handoff notes, state)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (slug: string, _opts: { dir?: string }) => {
    const { jobContinuity } = await import('./commands/job.js');
    await jobContinuity(slug);
  });

jobCmd
  .command('migrate')
  .description('Migrate legacy jobs.json entries to agentmd markdown templates')
  .option('--default-action <action>', 'How to handle near-miss defaults: fork|rename|skip|fail (default: fail)', 'fail')
  .option('--report', 'Print a dry-run JSON plan; do not write')
  .option('--abandon', 'Roll back: remove .instar/jobs/schedule/ and write abandonment marker')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts: { defaultAction?: string; report?: boolean; abandon?: boolean; dir?: string }) => {
    const projectDir = opts.dir ?? process.cwd();
    const agentStateDir = path.join(projectDir, '.instar');
    const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const { jobsMigrate } = await import('./commands/jobMigrate.js');
    const allowed = ['fork', 'rename', 'skip', 'fail'];
    const defaultAction = opts.defaultAction && allowed.includes(opts.defaultAction)
      ? opts.defaultAction as 'fork' | 'rename' | 'skip' | 'fail'
      : 'fail';
    const result = jobsMigrate({
      agentStateDir,
      packageRoot,
      defaultAction,
      report: opts.report,
      abandon: opts.abandon,
    });
    console.log(JSON.stringify(result, null, 2));
    if (result.status === 'aborted') process.exit(1);
  });

// ── Lifeline ──────────────────────────────────────────────────────

const lifelineCmd = program
  .command('lifeline')
  .description('Manage the Telegram lifeline (persistent Telegram connection)');

lifelineCmd
  .command('start')
  .description('Start the Telegram lifeline (owns Telegram polling, supervises server)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { TelegramLifeline } = await import('./lifeline/TelegramLifeline.js');
    // SEC-164: mask live credentials in the lifeline's own output before any log captures it.
    {
      const { installOutputScrub, credentialScrubEnabledReader } = await import('./core/outputCredentialScrub.js');
      const { detectProjectDir } = await import('./core/Config.js');
      installOutputScrub(credentialScrubEnabledReader(opts.dir ?? detectProjectDir()));
    }
    try {
      const lifeline = new TelegramLifeline(opts.dir);
      await lifeline.start();
    } catch (err) {
      console.error(pc.red(`Failed to start lifeline: ${err instanceof Error ? err.message : err}`));
      process.exit(1);
    }
  });

lifelineCmd
  .command('stop')
  .description('Stop the Telegram lifeline')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    // The lifeline runs in a tmux session — kill it
    const { loadConfig, detectTmuxPath } = await import('./core/Config.js');
    const config = loadConfig(opts.dir);
    const tmuxPath = detectTmuxPath();
    const sessionName = `${config.projectName}-lifeline`;

    if (!tmuxPath) {
      console.log(pc.red('tmux not found'));
      process.exit(1);
    }

    try {
      const { execFileSync } = await import('node:child_process');
      execFileSync(tmuxPath, ['has-session', '-t', `=${sessionName}`], { stdio: 'ignore' });
      // RULE 3: EXEMPT — lifecycle control (sending Ctrl-C to a tmux session we own), not state detection.
      execFileSync(tmuxPath, ['send-keys', '-t', `=${sessionName}:`, 'C-c'], { stdio: 'ignore' });
      // Wait briefly for graceful shutdown
      await new Promise(r => setTimeout(r, 3000));
      try {
        execFileSync(tmuxPath, ['kill-session', '-t', `=${sessionName}`], { stdio: 'ignore' });
      } catch { /* already dead */ }
      console.log(pc.green(`Lifeline stopped (session: ${sessionName})`));
    } catch {
      console.log(pc.yellow(`No lifeline running (no tmux session: ${sessionName})`));
    }
  });

lifelineCmd
  .command('restart')
  .description('Restart the Telegram lifeline via launchd kickstart — Stage B self-heal entry point')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { loadConfig } = await import('./core/Config.js');
    const { readStartupMarker } = await import('./lifeline/startupMarker.js');
    const { execFileSync } = await import('node:child_process');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const config = loadConfig(opts.dir);
    // The launchd plist is generated with label `ai.instar.<projectName>`
    // (see installMacOSLaunchAgent in src/commands/setup.ts). This restart
    // command used to hardcode `com.instar.<projectName>.lifeline` — the
    // wrong domain AND the wrong suffix — which made launchctl kickstart
    // always fail with "Could not find service" and silently fall back to
    // pkill. The pkill path triggered the stuck-lock loop observed in the
    // 2026-05-20 b2lead-insights post-incident report.
    const label = `ai.instar.${config.projectName}`;

    // Check shadow-install .updating lockfile — don't kickstart against a
    // half-written install. Wait up to 60 s.
    const updatingLock = path.join(
      path.dirname(config.stateDir),
      'shadow-install',
      '.updating',
    );
    const waitStarted = Date.now();
    while (fs.existsSync(updatingLock) && Date.now() - waitStarted < 60_000) {
      await new Promise(r => setTimeout(r, 1000));
    }
    if (fs.existsSync(updatingLock)) {
      console.error(pc.red('shadow-install is still updating; aborting to avoid half-written respawn'));
      process.exit(2);
    }

    // Baseline startup marker pid so we can detect the respawn.
    const baseline = readStartupMarker(config.stateDir);
    const baselinePid = baseline?.pid ?? null;

    const { daemonRunsAgent } = await import('./core/alwaysAvailable.js');
    try {
      // Always available: a system service runs the lifeline, so the per-user job isn't loaded. Signal
      // the recorded lifeline below; the service's KeepAlive starts it again (no second copy).
      if (process.platform === 'darwin' && daemonRunsAgent(config.projectName)) throw new Error('Always available is on: the system service restarts the lifeline');
      const uid = process.getuid?.() ?? 0;
      execFileSync('launchctl', ['kickstart', '-k', `gui/${uid}/${label}`], { stdio: 'inherit' });
    } catch (err) {
      // Fallback: maybe running under tmux (dev). Try SIGTERM directly.
      // The b2lead incident showed that SIGTERM-only fallback leaves
      // sleeping lifeline processes holding lifeline.lock, blocking the
      // respawn loop indefinitely. Escalate to SIGKILL after a short
      // grace period so the lock is released and the new lifeline can
      // take over.
      // The fallback signals ONLY the lifeline's own recorded processes — the
      // lock holder (`lifeline.lock`, the process actually wedging the respawn)
      // and the startup-marker pid — and only while the live process at each pid
      // is PROVEN to be the one that wrote the record (same process start time).
      // It used to be `pkill -f '<projectName>.*lifeline'`, which matches ANY
      // command line carrying both words — e.g. a `claude -p` builder whose
      // prompt names the agent's home and mentions the lifeline — and SIGKILLed
      // it. A keyword check on the command line is no better: a reused pid can
      // belong to such a builder. Legacy records without a start time are
      // never signalled.
      const aaOn = err instanceof Error && err.message.startsWith('Always available is on');
      console.warn(pc.yellow(aaOn
        ? 'Always available is on: signalling the recorded lifeline processes; the system service starts the lifeline again'
        : `launchctl kickstart failed (${err instanceof Error ? err.message : err}); falling back to signalling the recorded lifeline processes`));
      const { provenLifelineRecords } = await import('./lifeline/lifelineLock.js');
      const { checkRecordedProcess } = await import('./core/processIdentity.js');
      const targets = provenLifelineRecords(path.join(config.stateDir, 'lifeline.lock'), baseline);
      if (targets.length === 0) {
        console.warn(pc.yellow('no lifeline process proven at the recorded pids — nothing to signal'));
      } else {
        for (const t of targets) {
          try { process.kill(t.pid, 'SIGTERM'); } catch { /* already exited */ }
        }
        // Grace period for clean exit (signal handlers, queue flush, etc.).
        // After this, anything still alive is stuck and holding the lock.
        await new Promise(r => setTimeout(r, 3000));
        // Re-prove identity before escalating — a pid freed during the grace
        // window may already belong to another process.
        for (const t of targets.filter(r => checkRecordedProcess(r) === 'same')) {
          try {
            process.kill(t.pid, 'SIGKILL');
            console.warn(pc.yellow(`escalated to SIGKILL — old lifeline ${t.pid} did not exit on SIGTERM`));
          } catch { /* exited in between */ }
        }
      }
    }

    // Poll for respawn — up to 30 s.
    const pollStart = Date.now();
    while (Date.now() - pollStart < 30_000) {
      const now = readStartupMarker(config.stateDir);
      if (now && now.pid !== baselinePid) {
        console.log(pc.green(`Lifeline restarted (pid ${now.pid}, version ${now.version})`));
        return;
      }
      await new Promise(r => setTimeout(r, 500));
    }
    console.error(pc.red('Lifeline restart timed out after 30 s (pid never changed)'));
    process.exit(1);
  });

lifelineCmd
  .command('status')
  .description('Check lifeline status')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { loadConfig, detectTmuxPath } = await import('./core/Config.js');
    const config = loadConfig(opts.dir);
    const tmuxPath = detectTmuxPath();
    const sessionName = `${config.projectName}-lifeline`;

    if (!tmuxPath) {
      console.log(pc.red('tmux not found'));
      process.exit(1);
    }

    try {
      const { execFileSync } = await import('node:child_process');
      execFileSync(tmuxPath, ['has-session', '-t', `=${sessionName}`], { stdio: 'ignore' });
      console.log(pc.green(`Lifeline is running (tmux session: ${sessionName})`));
      console.log(`  Attach: tmux attach -t '=${sessionName}'`);
    } catch {
      console.log(pc.yellow('Lifeline is not running'));
      console.log(`  Start: instar lifeline start`);
    }
  });

// ── List (replaces Instances) ─────────────────────────────────────

function showAgentList(): void {
  const agents = listAgents();
  if (agents.length === 0) {
    console.log(pc.dim('No Instar agents registered.'));
    console.log(pc.dim('Start a server with: instar server start'));
    return;
  }

  console.log(pc.bold(`\n  Instar Agents (${agents.length})\n`));
  for (const entry of agents) {
    const age = Math.round((Date.now() - new Date(entry.createdAt).getTime()) / 60000);
    const heartbeatAge = Math.round((Date.now() - new Date(entry.lastHeartbeat).getTime()) / 60000);
    const statusIcon = entry.status === 'running' && heartbeatAge < 3
      ? pc.green('●')
      : entry.status === 'running'
        ? pc.yellow('●')
        : pc.dim('○');
    const typeLabel = entry.type === 'standalone' ? pc.magenta(' [standalone]') : '';
    console.log(`  ${statusIcon} ${pc.bold(entry.name)}${typeLabel}`);
    console.log(`    Port: ${pc.cyan(String(entry.port))}  PID: ${entry.pid}  Status: ${entry.status}  Heartbeat: ${heartbeatAge}m ago`);
    console.log(`    Dir:  ${pc.dim(entry.path)}`);
    console.log();
  }
}

program
  .command('list')
  .description('List all registered agents on this machine')
  .action(showAgentList);

// Hidden alias for backward compatibility
program
  .command('instances', { hidden: true })
  .action(() => {
    console.warn(pc.yellow('⚠ "instar instances" is deprecated. Use "instar list" instead.'));
    showAgentList();
  });

// ── Auto-Start ───────────────────────────────────────────────────

const autostartCmd = program
  .command('autostart')
  .description('Manage auto-start on login (agent starts when you log into your computer)');

autostartCmd
  .command('install')
  .description('Install auto-start so your agent starts on login')
  .option('-d, --dir <path>', 'Project directory')
  .option('--force', 'Install even for a throwaway agent (temporary folder, sandboxed HOME, or expired)')
  .action(async (opts) => {
    const { loadConfig } = await import('./core/Config.js');
    const { installAutoStart, takeLastLingerOutcome, describeLingerOutcome, currentSystemdUser } =
      await import('./commands/setup.js');
    const { markAutoStartExplicit, takeLastAutoStartRefusal } = await import('./core/ThrowawayAgentGuard.js');
    const config = loadConfig(opts.dir);
    const hasTelegram = config.messaging?.some((m: { type: string }) => m.type === 'telegram') ?? false;
    const installed = installAutoStart(config.projectName, config.projectDir, hasTelegram, { force: opts.force === true });
    const refusal = takeLastAutoStartRefusal();
    if (installed) {
      // The explicit request: the startup self-heals may maintain it from now on.
      markAutoStartExplicit(config.projectDir, { forced: opts.force === true });
      if (opts.force === true) console.log(pc.yellow('Auto-start installed with --force (throwaway safeguards bypassed for this install).'));
      console.log(pc.green(`Auto-start installed for "${config.projectName}".`));
      // On Linux, "installed" and "starts at boot" are different facts: an
      // enabled user service only runs while that user holds a login session
      // unless lingering is on. Report which one is actually true rather than
      // the old unconditional "starts when you log in" (2026-08-25, headless
      // Linux host — the message was true in a way that meant never).
      const linger = takeLastLingerOutcome();
      if (linger) {
        const line = describeLingerOutcome(linger, currentSystemdUser());
        console.log(linger === 'needs-privilege' ? pc.yellow(line) : pc.dim(line));
      } else {
        console.log(pc.dim('Your agent will start automatically when you log in.'));
      }
    } else if (refusal) {
      console.log(pc.yellow(`Auto-start not installed: ${refusal}`));
    } else {
      console.log(pc.red('Failed to install auto-start.'));
      console.log(pc.dim(`Platform: ${process.platform} — auto-start supports macOS and Linux.`));
    }
  });

autostartCmd
  .command('uninstall')
  .description('Remove auto-start')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { loadConfig } = await import('./core/Config.js');
    const { uninstallAutoStart } = await import('./commands/setup.js');
    const config = loadConfig(opts.dir);
    const removed = uninstallAutoStart(config.projectName);
    if (removed) {
      console.log(pc.green(`Auto-start removed for "${config.projectName}".`));
    } else {
      console.log(pc.yellow('No auto-start found to remove.'));
    }
  });

autostartCmd
  .command('status')
  .description('Check if auto-start is installed')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { loadConfig } = await import('./core/Config.js');
    const config = loadConfig(opts.dir);
    const os = await import('node:os');
    const fs = await import('node:fs');
    const path = await import('node:path');

    if (process.platform === 'darwin') {
      const label = `ai.instar.${config.projectName}`;
      const plistPath = path.join(os.homedir(), 'Library', 'LaunchAgents', `${label}.plist`);
      if (fs.existsSync(plistPath)) {
        console.log(pc.green(`Auto-start is installed (macOS LaunchAgent: ${label})`));
        console.log(pc.dim(`  Plist: ${plistPath}`));
      } else {
        console.log(pc.yellow('Auto-start is not installed.'));
        console.log(pc.dim('  Install with: instar autostart install'));
      }
    } else if (process.platform === 'linux') {
      const serviceName = `instar-${config.projectName}.service`;
      const servicePath = path.join(os.homedir(), '.config', 'systemd', 'user', serviceName);
      if (fs.existsSync(servicePath)) {
        console.log(pc.green(`Auto-start is installed (systemd user service: ${serviceName})`));
        console.log(pc.dim(`  Service: ${servicePath}`));
      } else {
        console.log(pc.yellow('Auto-start is not installed.'));
        console.log(pc.dim('  Install with: instar autostart install'));
      }
    } else {
      console.log(pc.yellow(`Auto-start is not supported on ${process.platform}.`));
    }
  });

// Migrate command — post-update migrations. Default action (no subcommand)
// runs the full migration flow. Subcommands perform targeted migrations.
const migrateCmd = program
  .command('migrate')
  .description('Post-update migration: plain form defers to the next server start; --now runs it here')
  .option('-d, --dir <path>', 'Project directory')
  .option('--now', 'Run the full post-update migration in this process instead of deferring it')
  .action(async (opts: { dir?: string; now?: boolean }) => {
    // CMT-3964: the plain updater forms are answered by the tiny dist/cli.js entry
    // (src/cliEntry.ts) before this file loads. This branch covers the full CLI run directly:
    // without --now it reports the same deferral and writes nothing. After an update, the
    // installed version's server start runs the migration (keyed on
    // state/last-migrated-version.json). On an unchanged version, --now runs it here.
    // See src/commands/postUpdateMigrateCommand.ts.
    if (!opts.now) {
      const { deferredMigrateOutput } = await import('./commands/postUpdateMigrateCommand.js');
      process.stdout.write(JSON.stringify(deferredMigrateOutput()) + '\n');
      process.exitCode = 0;
      return;
    }
    try {
      const { loadConfig } = await import('./core/Config.js');
      const { PostUpdateMigrator } = await import('./core/PostUpdateMigrator.js');
      const { UpgradeGuideProcessor } = await import('./core/UpgradeGuideProcessor.js');
      const { getInstarVersion } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      const hasTelegram = config.messaging?.some((m: { type: string }) => m.type === 'telegram') ?? false;

      // Layer 1: Mechanical migrations (hooks, scripts, CLAUDE.md patches)
      const migrator = new PostUpdateMigrator({
        projectDir: config.projectDir,
        stateDir: config.stateDir,
        port: config.port,
        hasTelegram,
        projectName: config.projectName,
        claudeCodePath: config.sessions?.frameworkBinaryPaths?.['claude-code'] ?? config.sessions?.claudePath ?? null,
        host: config.host,
      });
      const result = await migrator.migrateAsync();

      // Read previously-migrated version so we only deliver guides for NEW versions
      let previousVersion: string | undefined;
      try {
        const versionFile = path.join(config.stateDir, 'state', 'last-migrated-version.json');
        previousVersion = JSON.parse(fs.readFileSync(versionFile, 'utf-8')).version || undefined;
      } catch { /* first run — no previous version */ }

      // Layer 2: Upgrade guide delivery (intelligent knowledge upgrades)
      const guideProcessor = new UpgradeGuideProcessor({
        stateDir: config.stateDir,
        currentVersion: getInstarVersion(),
        previousVersion,
      });
      const guideResult = guideProcessor.process();

      // Combined output for the calling process
      console.log(JSON.stringify({
        ...result,
        upgradeGuide: guideResult.pendingGuides.length > 0 ? {
          versions: guideResult.pendingGuides,
          content: guideResult.guideContent,
          pendingGuidePath: guideResult.pendingGuidePath,
        } : null,
      }));
    } catch (err) {
      console.error(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      process.exit(1);
    }
  });

// Integrated-Being v1 — sync .claude/hooks/instar/session-start.sh with the
// latest inline template. Used by divergent-local-hook agents to pick up the
// /shared-state/render injection after an update.
migrateCmd
  .command('sync-session-hook')
  .description('Sync .claude/hooks/instar/session-start.sh with the latest template (Integrated-Being v1 + v2)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--force', 'Overwrite a divergent local hook')
  .option('--v2-mode <mode>', 'v2 migration mode: "inject" (update only v2 section, preserve customizations) or "overwrite" (replace entire hook, save backup)')
  .action(async (opts: { dir?: string; force?: boolean; v2Mode?: string }) => {
    try {
      if (opts.v2Mode && opts.v2Mode !== 'inject' && opts.v2Mode !== 'overwrite') {
        console.error(JSON.stringify({ error: '--v2-mode must be "inject" or "overwrite"' }));
        process.exit(2);
      }
      const { syncSessionHook } = await import('./commands/migrate.js');
      const result = await syncSessionHook({
        dir: opts.dir,
        force: opts.force,
        v2Mode: opts.v2Mode as 'inject' | 'overwrite' | undefined,
      });
      console.log(JSON.stringify(result));
    } catch (err) {
      console.error(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      process.exit(1);
    }
  });

// Integrated-Being v1 — delete orphaned shared-state ledger files.
const ledgerCmd = program
  .command('ledger')
  .description('Manage the Integrated-Being shared-state ledger');

ledgerCmd
  .command('cleanup')
  .description('Delete orphaned shared-state.jsonl* files (only when feature is disabled)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--yes', 'Skip confirmation prompt')
  .option('--force', 'Delete even when feature is enabled')
  .action(async (opts: { dir?: string; yes?: boolean; force?: boolean }) => {
    try {
      const { ledgerCleanup } = await import('./commands/ledgerCleanup.js');
      const result = await ledgerCleanup(opts);
      console.log(JSON.stringify(result));
    } catch (err) {
      console.error(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      process.exit(1);
    }
  });

// Mark pending upgrade guide as processed (called by agent after reading)
program
  .command('upgrade-ack')
  .description('Acknowledge that upgrade guides have been processed')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts: { dir?: string }) => {
    try {
      const { loadConfig } = await import('./core/Config.js');
      const { UpgradeGuideProcessor } = await import('./core/UpgradeGuideProcessor.js');
      const { getInstarVersion } = await import('./core/Config.js');
      const config = loadConfig(opts.dir);
      const processor = new UpgradeGuideProcessor({
        stateDir: config.stateDir,
        currentVersion: getInstarVersion(),
      });
      processor.clearPendingGuide();
      console.log('Upgrade guide acknowledged and cleared.');
    } catch (err) {
      console.error(`Failed: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
  });

// ── Multi-Machine ─────────────────────────────────────────────────

const machineCmd = program
  .command('machines')
  .description('List all paired machines and their roles')
  .option('-d, --dir <path>', 'Project directory')
  .action(listMachines);

machineCmd
  .command('remove <name-or-id>')
  .description('Revoke a machine from the mesh')
  .option('-d, --dir <path>', 'Project directory')
  .action(removeMachine);

// ── Telegram message origin: reviewed browser re-enrollment ───────────
// Local-only on purpose: the enrollment entrypoint is never an HTTP route.
program
  .command('telegram-origin')
  .description('Telegram message-origin maintenance (trusted, local-only)')
  .command('enroll-browser <profileId>')
  .description('After a Telegram Web K update: run the read-only canary on the managed profile and enroll the build if it is on the reviewed list (keeps one prior reviewed build). Sends nothing.')
  .option('-d, --dir <path>', 'Project directory')
  .option('--evidence-out <file>', 'Write the canary result as JSON to this file')
  .action(async (profileId: string, opts) => {
    const { telegramOriginEnrollBrowser } = await import('./commands/telegramOrigin.js');
    return telegramOriginEnrollBrowser(profileId, opts);
  });

// ── Agent identity (a2a-single-agent-identity §1.4) ──────────────────
const identityCmd = program
  .command('identity')
  .description('This machine\'s AGENT identity: adopt it from a sibling, or mint a standalone one');

identityCmd
  .command('status')
  .description('The on-disk posture + routing fingerprint (never key material)')
  .option('-d, --dir <path>', 'Project directory')
  .action(identityStatus);

identityCmd
  .command('adopt')
  .description('Move this machine\'s existing identity aside and adopt the one a named sibling publishes (run ON the affected machine, after the operator\'s yes)')
  .requiredOption('--from <machine-name-or-id>', 'The sibling to adopt the identity from')
  .option('-d, --dir <path>', 'Project directory')
  .action(identityAdopt);

identityCmd
  .command('init')
  .description('Mint a NEW agent identity on a fleet with no usable candidate (peers must re-pin)')
  .option('--standalone', 'Required: this is a standalone recovery mint')
  .option('--i-understand-peers-must-repin', 'Required: acknowledge every peer must re-pin the new address')
  .option('-d, --dir <path>', 'Project directory')
  .action(identityInit);

program
  .command('whoami')
  .description("Show this machine's identity and role")
  .option('-d, --dir <path>', 'Project directory')
  .action(whoami);

program
  .command('pair')
  .description('Generate a pairing code for a new machine')
  .option('-d, --dir <path>', 'Project directory')
  .option('--qr', 'Display pairing info as QR code')
  .option('--replaces <id>', 'Full id of the old machine the new one replaces; it is removed once the new one has joined')
  .action(startPairing);

program
  .command('join <url>')
  .description('Join an existing agent mesh (run on the new machine)')
  .option('-d, --dir <path>', 'Directory to clone/join into (default for a git URL: ./<repo-name>)')
  .option('--code <code>', 'Pairing code from `instar pair`')
  .option('--name <name>', 'Display name for this machine')
  .option('--port <port>', 'Server port for this machine (default: inherited/4040)', (v) => parseInt(v, 10))
  .action(joinMesh);

program
  .command('test-as-self')
  .description('Deploy the current dist into a throwaway agent home, verify it, and tear down (Part 2.1 harness)')
  .option('--target <dir>', 'Throwaway agent home (default: ~/.instar/test-deploys/<isoTs>)')
  .option('--bot-token <dropId>', 'Secret Drop ID for a test bot token (enables the Telegram round-trip; NEVER a raw token)')
  .option('--keep', 'Skip teardown (leave the throwaway running for inspection)')
  .option('--no-roundtrip', 'Skip the Telegram round-trip (lease/log verification only)')
  .option('--slack', 'Run the credential-free Slack permission demonstration (each (principal,request) → expected decision + audit entry) instead of the deploy harness')
  .option('--report-json <path>', 'Write the per-step JSON report to this path')
  .option('--timeout-s <secs>', 'Overall timeout in seconds (default 600)', (v) => parseInt(v, 10))
  .action(async (opts) => {
    // --slack: the test-as-self-for-Slack demonstration (Pillar 4) — verifies the
    // permission gate ENFORCES the right decision per (principal, request), with the
    // matching audit entry. Credential-free, no throwaway deploy.
    if (opts.slack) {
      const { runTestAsSelfSlack } = await import('./commands/test-as-self.js');
      const { exitCode } = await runTestAsSelfSlack({ reportJson: opts.reportJson });
      process.exit(exitCode);
    }
    const { runTestAsSelf } = await import('./commands/test-as-self.js');
    const { exitCode } = await runTestAsSelf({
      target: opts.target,
      botToken: opts.botToken,
      keep: opts.keep,
      noRoundtrip: opts.roundtrip === false,
      reportJson: opts.reportJson,
      timeoutS: opts.timeoutS,
    });
    process.exit(exitCode);
  });

program
  .command('wakeup')
  .description('Move the agent to this machine (transfer awake role)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--force', 'Force wakeup without contacting the current awake machine')
  .action(wakeup);

program
  .command('leave')
  .description('Remove this machine from the mesh')
  .option('-d, --dir <path>', 'Project directory')
  .action(leaveMesh);

program
  .command('doctor')
  .description('Diagnose multi-machine health and connectivity')
  .option('-d, --dir <path>', 'Project directory')
  .action(doctor);

// ── Playwright physical-seat lease ──────────────────────────────

const playwrightSeatCmd = program
  .command('playwright-seat')
  .description('Voluntarily coordinate standalone Playwright scripts with the host-wide operator-seat lease');

playwrightSeatCmd
  .command('acquire')
  .requiredOption('--holder <id>', 'Unique drive-invocation id reused only for its release')
  .option('--label <label>', 'Human-readable drive label', 'standalone Playwright script')
  .action(async (opts) => {
    const { PlaywrightSeatLease } = await import('./core/PlaywrightSeatLease.js');
    const result = new PlaywrightSeatLease().acquire(opts.holder, opts.label);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.acquired) process.exitCode = 2;
  });

playwrightSeatCmd
  .command('release')
  .requiredOption('--holder <id>', 'Same unique drive-invocation id used to acquire')
  .action(async (opts) => {
    const { PlaywrightSeatLease } = await import('./core/PlaywrightSeatLease.js');
    const result = new PlaywrightSeatLease().release(opts.holder);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.released && result.reason === 'ownership-mismatch') process.exitCode = 2;
  });

// ── Channels ─────────────────────────────────────────────────────

const channelsCmd = program
  .command('channels')
  .description('Manage messaging channel adapters');

channelsCmd
  .command('login <adapter>')
  .description('Authenticate a messaging adapter (e.g., whatsapp)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--method <method>', 'Auth method: qr or pairing-code', 'qr')
  .option('--phone <number>', 'Phone number for pairing code auth')
  .action(async (adapter, opts) => {
    const { channelLogin } = await import('./commands/whatsapp.js');
    return channelLogin(adapter, opts);
  });

channelsCmd
  .command('doctor [adapter]')
  .description('Diagnose messaging adapter health')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (adapter, opts) => {
    const { channelDoctor } = await import('./commands/whatsapp.js');
    return channelDoctor(adapter, opts);
  });

channelsCmd
  .command('status')
  .description('Show status of all configured messaging adapters')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { channelStatus } = await import('./commands/whatsapp.js');
    return channelStatus(opts);
  });

// ── System Review ────────────────────────────────────────────────

program
  .command('review')
  .description('Run system review — verify features work end-to-end')
  .option('-d, --dir <path>', 'Project directory')
  .option('-t, --tier <n>', 'Run only probes in this tier (1-5)')
  .option('-p, --probe <id>', 'Run a specific probe by ID')
  .option('--dry-run', 'Show what would run without executing')
  .option('--history', 'Show past review results')
  .option('--trend', 'Show trend analysis across recent reviews')
  .option('--json', 'Output machine-readable JSON')
  .action(async (opts) => {
    const { review } = await import('./commands/review.js');
    await review(opts);
  });

program
  .command('nuke [name]')
  .description('Remove an instar install (standalone agent by name, or project-local with --here)')
  .option('--here', 'Remove the instar install in the current project directory (instead of a standalone agent)')
  .option('--yes', 'Skip confirmation prompts')
  .option('-d, --dir <path>', 'Project directory (with --here; defaults to cwd)')
  .option('--also-stop <ids...>', 'Also stop these tmux session ids, which nuke listed because they match the agent\'s name but started outside every agent home')
  .action(async (name, opts) => {
    if (opts.here) {
      if (name) {
        console.error('  --here removes the install in the current project directory.');
        console.error('  Do not pass a <name> with --here — the project name is read from .instar/config.json.');
        process.exit(1);
      }
      const { nukeHere } = await import('./commands/nuke.js');
      await nukeHere({ dir: opts.dir, skipConfirm: opts.yes, alsoStop: opts.alsoStop });
      return;
    }
    if (!name) {
      console.error('Usage:');
      console.error('  instar nuke <name>     — remove a standalone agent at ~/.instar/agents/<name>/');
      console.error('  instar nuke --here     — remove the project-local install in the current directory');
      process.exit(1);
    }
    const { nukeAgent } = await import('./commands/nuke.js');
    await nukeAgent(name, { skipConfirm: opts.yes, alsoStop: opts.alsoStop });
  });

// ── Playbook (Context Engineering) ───────────────────────────────

const playbookCmd = program
  .command('playbook')
  .description('Context engineering for autonomous AI agents');

playbookCmd
  .command('init')
  .description('Initialize playbook for this project (detect Python, create venv, config)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { playbookInit } = await import('./commands/playbook.js');
    return playbookInit(opts);
  });

playbookCmd
  .command('doctor')
  .description('Validate Python, venv, config, manifest, and script accessibility')
  .option('-d, --dir <path>', 'Project directory')
  .option('-v, --verbose', 'Show detailed paths')
  .action(async (opts) => {
    const { playbookDoctor } = await import('./commands/playbook.js');
    return playbookDoctor(opts);
  });

playbookCmd
  .command('status')
  .description('Show manifest health, item counts, and chain integrity')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (opts) => {
    const { playbookStatus } = await import('./commands/playbook.js');
    return playbookStatus(opts);
  });

playbookCmd
  .command('list')
  .description('List manifest items with filtering')
  .option('--tag <tag>', 'Filter by tag')
  .option('--type <type>', 'Filter by type')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (opts) => {
    const { playbookList } = await import('./commands/playbook.js');
    return playbookList(opts);
  });

playbookCmd
  .command('read <itemId>')
  .description('Display a single manifest item')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (itemId, opts) => {
    const { playbookRead } = await import('./commands/playbook.js');
    return playbookRead(itemId, opts);
  });

playbookCmd
  .command('add')
  .description('Add a new context item (routed through delta validator)')
  .option('-c, --content <content>', 'Item content')
  .option('-f, --content-file <path>', 'Read content from file')
  .option('--tags <tags>', 'Comma-separated tags')
  .option('--type <type>', 'Item type (strategy, lesson, practice, pattern, ...)')
  .option('--category <category>', 'Item category')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (opts) => {
    const { playbookAdd } = await import('./commands/playbook.js');
    return playbookAdd(opts);
  });

playbookCmd
  .command('search <query>')
  .description('Search items by content, tags, or ID')
  .option('-l, --limit <count>', 'Max results', (v: string) => parseInt(v, 10))
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (query, opts) => {
    const { playbookSearch } = await import('./commands/playbook.js');
    return playbookSearch(query, opts);
  });

playbookCmd
  .command('assemble')
  .description('Assemble context for a session (the integration point)')
  .option('--tags <tags>', 'Comma-separated tags to match')
  .option('--budget <tokens>', 'Token budget', (v: string) => parseInt(v, 10))
  .option('--triggers <triggers>', 'Comma-separated trigger types')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output (includes assembled_text)')
  .action(async (opts) => {
    const { playbookAssemble } = await import('./commands/playbook.js');
    return playbookAssemble(opts);
  });

playbookCmd
  .command('evaluate [sessionLog]')
  .description('Evaluate session context usage from a log file')
  .option('--demo', 'Use built-in demo fixture')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (sessionLog, opts) => {
    const { playbookEvaluate } = await import('./commands/playbook.js');
    return playbookEvaluate(sessionLog, opts);
  });

playbookCmd
  .command('lifecycle')
  .description('Run full lifecycle pass (decay, dedup, retirement)')
  .option('--dry-run', 'Show what would change without modifying')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (opts) => {
    const { playbookLifecycle } = await import('./commands/playbook.js');
    return playbookLifecycle(opts);
  });

playbookCmd
  .command('validate')
  .description('Validate manifest schema + chain integrity')
  .option('-d, --dir <path>', 'Project directory')
  .option('--debug', 'Show full error details')
  .action(async (opts) => {
    const { playbookValidate } = await import('./commands/playbook.js');
    return playbookValidate(opts);
  });

playbookCmd
  .command('mount <path>')
  .description('Mount external manifest as read-only overlay')
  .requiredOption('-n, --name <name>', 'Mount name')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (mountPath, opts) => {
    const { playbookMount } = await import('./commands/playbook.js');
    return playbookMount(mountPath, opts);
  });

playbookCmd
  .command('unmount <name>')
  .description('Remove a mounted manifest')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (name, opts) => {
    const { playbookUnmount } = await import('./commands/playbook.js');
    return playbookUnmount(name, opts);
  });

playbookCmd
  .command('export')
  .description('Export manifest for sharing or backup')
  .option('--format <format>', 'Output format: json or md (default: json)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { playbookExport } = await import('./commands/playbook.js');
    return playbookExport(opts);
  });

playbookCmd
  .command('import <file>')
  .description('Import items (routed through delta validator)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (filePath, opts) => {
    const { playbookImport } = await import('./commands/playbook.js');
    return playbookImport(filePath, opts);
  });

playbookCmd
  .command('eject [scriptName]')
  .description('Copy bundled scripts to local for customization')
  .option('-a, --all', 'Eject all scripts')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (scriptName, opts) => {
    const { playbookEject } = await import('./commands/playbook.js');
    return playbookEject(scriptName, opts);
  });

playbookCmd
  .command('user-export <userId>')
  .description('Export all data for a user (DSAR compliance)')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (userId, opts) => {
    const { playbookUserExport } = await import('./commands/playbook.js');
    return playbookUserExport(userId, opts);
  });

playbookCmd
  .command('user-delete <userId>')
  .description('Delete all user data (DSAR compliance)')
  .option('--confirm', 'Confirm permanent deletion')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (userId, opts) => {
    const { playbookUserDelete } = await import('./commands/playbook.js');
    return playbookUserDelete(userId, opts);
  });

playbookCmd
  .command('user-audit <userId>')
  .description('Audit trail of all operations on user data')
  .option('-d, --dir <path>', 'Project directory')
  .option('--json', 'Machine-readable JSON output')
  .action(async (userId, opts) => {
    const { playbookUserAudit } = await import('./commands/playbook.js');
    return playbookUserAudit(userId, opts);
  });

// ── `instar gate` — UnjustifiedStopGate operator tooling (PR4) ──────
const gateCmd = program
  .command('gate')
  .description('Operator tooling for the UnjustifiedStopGate (context-death-pitfall-prevention)');

gateCmd
  .command('status')
  .description('Show gate mode, kill-switch state, autonomous flag')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gateStatus } = await import('./commands/gate.js');
    return gateStatus(opts);
  });

gateCmd
  .command('set <subject>')
  .description('Set a gate mode. Subjects: unjustified-stop')
  .requiredOption('--mode <mode>', 'off | shadow | enforce')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (subject, opts) => {
    const { gateSet } = await import('./commands/gate.js');
    return gateSet(subject, opts);
  });

gateCmd
  .command('kill-switch')
  .description('Set or clear the gate kill-switch (fast-path allow-everything override)')
  .option('--set', 'Set the kill-switch (all evaluations short-circuit to allow)')
  .option('--clear', 'Clear the kill-switch (restore normal evaluation)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gateKillSwitch } = await import('./commands/gate.js');
    return gateKillSwitch(opts);
  });

gateCmd
  .command('log')
  .description('Show the most recent gate evaluation events')
  .option('--tail <n>', 'Number of events to show (default 20)')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gateLog } = await import('./commands/gate.js');
    return gateLog(opts);
  });

gateCmd
  .command('reset-breaker')
  .description('Clear the durable authority breaker after repairing a provider')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gateResetBreaker } = await import('./commands/gate.js');
    return gateResetBreaker(opts);
  });

gateCmd
  .command('between-window')
  .description('Evaluate the W27 between-window charter-admission package against the Telegram store')
  .requiredOption('--package <path>', 'Admission package JSON')
  .option('--store <path>', 'Override telegram-messages.jsonl path')
  .option('--json', 'Emit the raw JSON result')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (opts) => {
    const { gateBetweenWindowAdmission } = await import('./commands/gate.js');
    return gateBetweenWindowAdmission(opts);
  });

// ── `instar dev:preflight` — contributor ship-gate verifier ────────

program
  .command('dev:preflight')
  .description('Run the verify-only new-surface friction guard for contributor PRs')
  .option('--base <ref>', 'Diff base ref for the route heuristic (default: main remote candidates)')
  .option('--body <file>', 'Path to the PR body; runs the gates that read the PR description (ELI16, UX impact)')
  .option('--title <text>', 'PR title, used by the ELI16 gate exemption logic')
  .action(async (opts: { base?: string; body?: string; title?: string }) => {
    const { runDevPreflight } = await import('./commands/devPreflight.js');
    const exitCode = await runDevPreflight({
      baseRef: opts.base,
      bodyPath: opts.body,
      prTitle: opts.title,
    });
    process.exit(exitCode);
  });

// ── `instar dev:ci-failures <pr>` — print a PR's exact failing tests ─────

program
  .command('dev:ci-failures <pr>')
  .description("Print a PR's exact failing tests (file:line + assertion) via the GitHub check-run annotations API")
  .option('--repo <owner/repo>', 'Repository (default: JKHeadley/instar)')
  .action(async (pr: string, opts: { repo?: string }) => {
    const { runDevCiFailures } = await import('./commands/devCiFailures.js');
    const exitCode = await runDevCiFailures({ pr, repo: opts.repo });
    process.exit(exitCode);
  });

// ── `instar dev:open-pr` — open a PR from a bound project session with the purpose-review link (S11 §6) ──

program
  .command('dev:open-pr')
  .description('Open a pull request from a bound project session: a pre-push worktree reading, push, gh pr create with a Project: line, then the purpose-review pull request link')
  .requiredOption('--title <title>', 'Pull request title')
  .option('--body <body>', 'Pull request body')
  .option('--project <key>', 'The bound project conversation key (default: INSTAR_PROJECT_KEY)')
  .option('--project-name <name>', 'The project name for the Project: line')
  .option('--base <branch>', 'Base branch (default main)')
  .option('--repo <owner/repo>', 'Repository')
  .action(async (opts: { title: string; body?: string; project?: string; projectName?: string; base?: string; repo?: string }) => {
    const { runDevOpenPr } = await import('./commands/devOpenPr.js');
    process.exit(await runDevOpenPr(opts));
  });

// ── `instar dev:claim-check [paths...]` — pre-build parallel-claim advisory ──

program
  .command('dev:claim-check [paths...]')
  .description('PRE-BUILD advisory: list open/recently-merged PRs touching the paths you intend to build on, and specs matching --keywords — so parallel sessions divide layers instead of colliding')
  .option('--keywords <words...>', 'Keywords matched against docs/specs/*.md titles/headers')
  .option('--merged-days <n>', 'Look-back window for merged PRs in days (default 2)', (v) => parseInt(v, 10))
  .option('--repo <owner/repo>', 'Repository (default: JKHeadley/instar)')
  .option('--strict', 'Exit 1 when any overlap is found (for scripted gates)')
  .action(async (paths: string[] | undefined, opts: { keywords?: string[]; mergedDays?: number; repo?: string; strict?: boolean }) => {
    const { runDevClaimCheck } = await import('./commands/devClaimCheck.js');
    const exitCode = await runDevClaimCheck({
      paths: paths ?? [],
      keywords: opts.keywords,
      mergedDays: opts.mergedDays,
      repo: opts.repo,
      strict: opts.strict,
    });
    process.exit(exitCode);
  });

// ── `instar dev:post-drive-transcript-audit` — operator-seat UX transcript auditor ──

program
  .command('dev:post-drive-transcript-audit')
  .description('Audit topic transcripts for operator-seat UX antipatterns and file framework-issue observations with stable dedupe keys')
  .option('--topic <id>', 'Topic id to audit (repeatable)', (v: string, prev: string[]) => [...prev, v], [])
  .option('--topics <ids...>', 'Topic ids to audit')
  .requiredOption('--start <timestamp>', 'Window start timestamp (any Date.parse-compatible value)')
  .requiredOption('--end <timestamp>', 'Window end timestamp (any Date.parse-compatible value)')
  .option('--limit <n>', 'Messages to read per topic (max 100)', (v) => parseInt(v, 10))
  .option('--base-url <url>', 'Instar server base URL (defaults to this project config port)')
  .option('--history-base-url <url>', "Server holding the drive TRANSCRIPT when it is not this one (e.g. the mentee's server) — findings still file to --base-url's ledger")
  .option('--history-auth-token <token>', 'Bearer token for --history-base-url reads (prefer the INSTAR_HISTORY_AUTH_TOKEN env var — flags are visible in ps)')
  .option('--dir <path>', 'Project directory to load config from')
  .option('--dry-run', 'Print report without filing framework-issue observations')
  .option('--json', 'Print structured JSON report')
  .action(async (opts: {
    topic?: string[];
    topics?: string[];
    start: string;
    end: string;
    limit?: number;
    baseUrl?: string;
    historyBaseUrl?: string;
    historyAuthToken?: string;
    dir?: string;
    dryRun?: boolean;
    json?: boolean;
  }) => {
    const { runPostDriveTranscriptAuditCli } = await import('./commands/postDriveTranscriptAudit.js');
    try {
      const exitCode = await runPostDriveTranscriptAuditCli(opts);
      process.exit(exitCode);
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

// ── `instar dev:profile-node [pid]` — CPU-profile a hot node process's JS ──

program
  .command('dev:profile-node [pid]')
  .description("CPU-profile a running node process (via SIGUSR1 + the inspector) and print its hottest JS functions — sees the JS frames macOS `sample` can't. WARNING: it can CRASH a live agent server (V8's profiler samples with SIGPROF, which crashed a server running onnxruntime; see BootSlowCallbackAttributor), and it leaves a loopback inspector port open until that process restarts, which any local account can attach to. Never run it on a live server; use logs/sync-calls.jsonl or the boot slow-callback log instead.")
  .option('--duration <sec>', 'Sampling duration in seconds (default 5)', (v) => parseInt(v, 10))
  .option('--top <n>', 'Number of hot frames to print (default 15)', (v) => parseInt(v, 10))
  .option('--force', 'Profile on darwin-arm64 despite the SME2 SIGILL hazard (can kill a target running onnxruntime embeddings)')
  .action(async (pid: string | undefined, opts: { duration?: number; top?: number; force?: boolean }) => {
    const { runDevProfileNode } = await import('./commands/devProfileNode.js');
    const exitCode = await runDevProfileNode({ pid, durationSec: opts.duration, top: opts.top, force: opts.force });
    process.exit(exitCode);
  });

// ── `instar route` — Phase 5b suggest-and-confirm composition root (CLI) ─

program
  .command('route <task...>')
  .description('Route a task to a framework+model via Phase 5b suggest-and-confirm flow')
  .option('-u, --user <id>', 'User id used as the cache key prefix', 'cli-user')
  .option('--description <text>', 'Short description for the confirmation prompt header')
  .option('--framework <name>', 'Override framework (claude-code | codex-cli)')
  .option('--json', 'Emit JSON instead of human-readable output')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (taskParts: string[], opts) => {
    const { route } = await import('./commands/route.js');
    const taskPrompt = taskParts.join(' ');
    return route(taskPrompt, opts);
  });

program
  .command('device-loss <action>')
  .description('Report lost devices, withdraw the report or check status at this Mac')
  .option('-d, --dir <path>', 'Project directory')
  .action(async (action: string, opts) => {
    const { detectProjectDir } = await import('./core/Config.js');
    const { deviceLossCommand } = await import('./commands/deviceLoss.js');
    const dir = path.resolve(opts.dir || detectProjectDir(), '.instar');
    try { console.log(deviceLossCommand(dir, action)); }
    catch (error) { console.error(error instanceof Error ? error.message : 'Device report failed.'); process.exitCode = 1; }
  });

// A healthy connection that needs more than 250 ms must not end as a network error.
widenConnectAttemptWindow();
// Every instar process (server, lifeline, CLI) keeps Node's fetch on HTTP/1.1 — Node 26's
// default HTTP/2 path ballooned the agent server to 10-37 GB (2026-11-20 post-mortem A3).
await pinGlobalFetchToHttp1();
rejectUnknownTopLevelCommand(program, process.argv);
program.parse();
