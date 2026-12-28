/**
 * `instar install`: the one installer behind every way in (spec install-experience).
 *
 * Deterministic until an AI door is signed in, because no model is available before that. Package
 * output goes to a log. The ledger in ./install/progress.ts lets a harness poll it and `--resume`
 * continue it.
 */
import { storageMachineName } from '../core/storageMachineName.js';
import { looksLikeClaudeToken, writeClaudeKeyToConfig as writeClaudeToken } from '../core/claudeChildAuth.js';
import { codePageUrlForOrigin } from '../server/dashboardPaths.js';
import { appTicketPlan, ownMachineId, writeLocalOwnerTicket } from '../core/localOwnerTicket.js';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import readline from 'node:readline';
import pc from 'picocolors';
import { detectGitPath, detectTmuxPath, getInstarVersion, standaloneAgentsDir } from '../core/Config.js';
import { validateAgentName } from '../core/AgentRegistry.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { checkPrerequisites } from '../core/Prerequisites.js';
import { packageInstallCommand } from '../core/packageInstall.js';

export { packageInstallCommand };
export { tailscaleOperatorCommand, userNpmPrefix } from '../install/doorSteps.js';
import {
  buildInstallFlow,
  INSTALL_DOOR_LABELS,
  INSTALL_EXPLANATION,
  INSTALL_INITIAL_STATE,
  type InstallDoor,
  type InstallFlowContext,
  type WizardAnswers,
} from './setup-wizard/state-machine.js';
import { runInstallFlow, type InstallIo, type StepHandler, type StepResult } from './install/engine.js';
import {
  DOOR_NPM_PACKAGE,
  detectDoorPath,
  detectInstallDoors,
  detectRunningDoor,
  hasBrowser,
  proveDoorSignedIn,
  type SignedInVerdict,
} from '../install/doors.js';
import {
  commandExists,
  doorInstallStep,
  doorSignInStep,
  tailscaleOperatorStep,
  type ResumeWords,
} from '../install/doorSteps.js';
import {
  installProgressPath,
  newInstallProgress,
  readInstallProgress,
  writeInstallProgress,
  type InstallProgress,
  type InstallStatus,
} from './install/progress.js';

/** Room for the AI tool, Instar's own state and a first week of logs. The browser is extra, and lazy. */
export const MIN_FREE_BYTES = 1.5 * 1024 ** 3;
const NODE_MINIMUM: [number, number] = [22, 13];
const SERVER_READY_TIMEOUT_MS = 60_000;
/** The service's first start runs the agent's own copy cold, which takes longer than a warm start. */
const HANDOVER_TIMEOUT_MS = 120_000;
const PAIRING_READY_TIMEOUT_MS = 60_000;
const PACKAGE_INSTALL_TIMEOUT_MS = 10 * 60_000;

export interface PreflightFacts {
  platform: NodeJS.Platform;
  nodeVersion: string;
  freeBytes: number | null;
}

/** A plain refusal when this computer can't take an install, or null. Unknown disk space doesn't refuse. */
export function preflightRefusal(facts: PreflightFacts): { message: string; nextStep: string } | null {
  if (facts.platform !== 'linux' && facts.platform !== 'darwin') {
    return {
      message: 'On Windows, Instar runs inside WSL.',
      nextStep: 'Run the Windows installer, install.ps1, which sets up WSL and then continues there.',
    };
  }
  const [major, minor] = facts.nodeVersion.replace(/^v/, '').split('.').map((n) => Number.parseInt(n, 10));
  if (major < NODE_MINIMUM[0] || (major === NODE_MINIMUM[0] && minor < NODE_MINIMUM[1])) {
    return {
      message: `Instar needs Node ${NODE_MINIMUM.join('.')} or newer, and this computer has ${facts.nodeVersion}.`,
      // A fresh Ubuntu server ships Node 18 (Cirrus, 2026-11-02): name the exact way to Node 22.
      nextStep: facts.platform === 'linux'
        ? 'Install Node 22. On Ubuntu or Debian: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs. Then run instar install --resume.'
        : 'Install a newer Node, or use the one-line installer, then run instar install --resume.',
    };
  }
  if (facts.freeBytes !== null && facts.freeBytes < MIN_FREE_BYTES) {
    const need = (MIN_FREE_BYTES / 1024 ** 3).toFixed(1);
    const have = (facts.freeBytes / 1024 ** 3).toFixed(1);
    return {
      message: `Instar needs about ${need} GB of free disk space, and ${storageMachineName()} has ${have} GB.`,
      nextStep: 'Free some space, then run instar install --resume.',
    };
  }
  return null;
}

export function agentDirFor(name: string): string {
  return path.join(standaloneAgentsDir(), name);
}

/** Whether a folder already holds an agent, finished or not. */
function holdsAgent(agentDir: string): boolean {
  return ['config.json', 'AGENT.md'].some((file) => fs.existsSync(path.join(agentDir, '.instar', file)));
}

/** Refuses a bad or taken name, before anything is installed. */
export function validateNewAgentName(name: string): string | null {
  if (!validateAgentName(name)) {
    return 'That name won\'t work. Use letters, numbers, hyphens or underscores, starting with a letter or number.';
  }
  // A copy restored from GitHub has AGENT.md but no config.json: that name is taken too.
  if (holdsAgent(agentDirFor(name))) {
    return `You already have an agent called ${name}. Pick another name, or just talk to that one.`;
  }
  return null;
}

/** A git that really runs. On a clean Mac /usr/bin/git is only a stub until the developer tools install. */
export function gitWorks(): boolean {
  if (!detectGitPath()) return false;
  try {
    if (process.platform === 'darwin') execFileSync('xcode-select', ['-p'], { stdio: 'ignore', timeout: 5000 });
    // `git version`, not `--version`: SafeGitExecutor refuses unknown pre-verb flags, which made
    // this false on every machine (found on a fresh Ubuntu container, 2026-11-03).
    SafeGitExecutor.readSync(['version'], { cwd: os.tmpdir(), stdio: 'pipe', timeout: 5000, operation: 'src/commands/install.ts:gitWorks' });
    return true;
  } catch {
    return false;
  }
}

/** How this computer can install tmux, or null when the person has to. Names any sudo it needs. */
export function tmuxInstallCommand(
  platform: NodeJS.Platform = process.platform,
  exists: (command: string) => boolean = commandExists,
): string[] | null {
  return packageInstallCommand(['tmux'], platform, exists);
}

/**
 * How to add the sqlite3 command on Linux, or null. The message queue falls back to it, and a
 * fresh server (Cirrus, 2026-11-02) had none. Always its own command, never bundled with tmux:
 * Fedora, RHEL and Arch name the package `sqlite`, and one unknown name fails a whole dnf command.
 */
export function sqliteInstallCommand(
  platform: NodeJS.Platform = process.platform,
  exists: (command: string) => boolean = commandExists,
): string[] | null {
  if (platform !== 'linux' || exists('sqlite3') || !exists('sudo')) return null;
  if (exists('apt-get')) return ['sudo', 'apt-get', 'install', '-y', 'sqlite3'];
  if (exists('dnf')) return ['sudo', 'dnf', 'install', '-y', 'sqlite'];
  if (exists('yum')) return ['sudo', 'yum', 'install', '-y', 'sqlite'];
  if (exists('pacman')) return ['sudo', 'pacman', '-Sy', '--needed', '--noconfirm', 'sqlite'];
  return null;
}

/** What the single consent lists, including any sudo, so nothing is installed silently (spec 4.1). */
export function describeInstallPlan(answers: WizardAnswers): string[] {
  const lines: string[] = [];
  if (!detectTmuxPath()) {
    const command = tmuxInstallCommand();
    lines.push(command ? `Install tmux by running: ${command.join(' ')}` : 'Stop and ask you to install tmux');
  }
  const sqlite = sqliteInstallCommand();
  if (sqlite) lines.push(`Install sqlite3 by running: ${sqlite.join(' ')}`);
  if (!gitWorks()) {
    const git = process.platform === 'linux' ? packageInstallCommand(['git']) : null;
    lines.push(git ? `Install git by running: ${git.join(' ')}` : 'Stop and ask you to install git');
  }
  if (answers.door && !detectDoorPath(answers.door)) {
    lines.push(`Install ${INSTALL_DOOR_LABELS[answers.door]} from npm (${DOOR_NPM_PACKAGE[answers.door]})`);
  } else if (answers.door) {
    lines.push(`Use the ${INSTALL_DOOR_LABELS[answers.door]} already on this computer`);
  }
  if (answers.agentName) lines.push(`Create your agent in ${agentDirFor(answers.agentName)}`);
  if (answers.autostartConsent !== false) lines.push('Start your agent automatically after a reboot');
  return lines;
}

const INSTALL_RESUME_WORDS: ResumeWords = {
  resume: 'run instar install --resume',
  elsewhere: 'run instar install --resume in your own terminal, for example over SSH',
};

export interface InstallEnv {
  logFile: string;
  /** The running CLI, so child commands are this same version. */
  cli: string[];
  interactive: boolean;
  browser: boolean;
  proveSignedIn: (door: InstallDoor) => Promise<SignedInVerdict>;
  doorPath: (door: InstallDoor) => string | null;
  /** Runs a command with its output in the log. Returns its exit code. */
  runLogged: (command: string, args: string[], timeoutMs?: number) => number | null;
  /** True when sudo can run without asking for a password. */
  sudoReady: () => boolean;
  /** The door's sign-in in the person's own terminal. */
  runAttached: (command: string, args: string[]) => number | null;
  /** The door's sign-in in the background, so its browser window can finish after this exits. */
  startDetached: (command: string, args: string[]) => number | null;
  /** Identifies a process, so a reused pid isn't mistaken for the sign-in. Null when it's gone. */
  processStamp: (pid: number) => string | null;
  stopProcess: (pid: number) => void;
  initAgent: (answers: WizardAnswers) => Promise<void>;
  serverHealthy: (port: number, stateDir: string, previousReadyAt?: string) => Promise<boolean>;
  installAutostart: (agentDir: string) => { installed: boolean; detail?: string };
  /**
   * Gives the agent its own copy of this instar version (.instar/shadow-install), which the
   * auto-start service runs. True when it is there. Absent where nothing can be installed.
   */
  seedOwnCopy?: (agentDir: string) => boolean;
  /** Asks the running agent for a one-time phone pairing link. */
  mintPairingLink?: (port: number, authToken: string) => Promise<PairingLinkResult>;
  print: (text: string) => void;
  /** Reads one line without echoing it. Absent where no terminal can ask. */
  askSecret?: (prompt: string) => Promise<string>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

function localBoot(stateDir: string) {
  try {
    const row = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'boot-readiness.json'), 'utf8'));
    if (row?.v === 1 &&
        Number.isSafeInteger(row.bootMs) && row.bootMs >= 0 && typeof row.readyAt === 'string' &&
        Number.isFinite(Date.parse(row.readyAt))) return row as { readyAt: string; bootMs: number };
  } catch { /* @silent-fallback-ok: a missing or incomplete boot record never proves startup */ }
  return null;
}

/** Match the public answer to the boot recorded by the agent being installed.
 * No credentials are sent to the unverified listener. */
export async function installedServerHealthy(port: number, stateDir: string, previousReadyAt?: string): Promise<boolean> {
  try {
    const res = await fetch('http://127.0.0.1:' + port + '/health', { redirect: 'error', signal: AbortSignal.timeout(2000) });
    if (res.status !== 200) return false;
    const { bootReadiness: boot } = await res.json() as { bootReadiness?: import('../server/BootReadiness.js').BootReadinessSnapshot };
    const local = localBoot(stateDir);
    if (!local || local.readyAt === previousReadyAt ||
        boot?.state !== 'ready' || boot.readyAt !== local.readyAt || boot.elapsedMs !== local.bootMs ||
        Date.parse(boot.startedAt) !== Date.parse(local.readyAt) - local.bootMs) return false;
    return true;
  } catch { return false; } // @silent-fallback-ok: refused, gone or unreadable means the installer keeps waiting
}

function agentConfigFile(answers: WizardAnswers): string {
  return path.join(agentDirFor(answers.agentName!), '.instar', 'config.json');
}

function readAgentConfig(answers: WizardAnswers): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(agentConfigFile(answers), 'utf-8')) as Record<string, unknown>;
}

/**
 * What the installer changes in a new agent's config. Addresses come when wanted (spec 4.1), and
 * `init` defaults to a public Cloudflare quick tunnel, which nobody here agreed to.
 */
export const INSTALLED_AGENT_MOBILE_PAIRING = {
  enabled: true,
  multiRoute: { enabled: true },
  native: { enabled: true, media: { enabled: true } },
  // The app is the primary way to approve trust raises (app-trust-approval; Justin, topic 143810,
  // 2026-11-16 20:35 PST: "support Instar app only as the primary route").
  trustApproval: { enabled: true },
};

export type PairingLinkResult =
  | { ok: true; link: string; origin: string; tailscale: boolean }
  | { ok: false; reason: 'no-address' | 'off' | 'unavailable' };

/** The agent's https address carried in a pairing link (`o=`), or null. */
export function pairingLinkOrigin(link: string): string | null {
  const hash = link.split('#')[1] ?? '';
  const o = new URLSearchParams(hash).get('o');
  if (!o) return null;
  try {
    const url = new URL(o);
    return url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}

export function finishAgentConfig(configFile: string): void {
  const config = JSON.parse(fs.readFileSync(configFile, 'utf-8')) as Record<string, unknown>;
  config.tunnel = { ...(config.tunnel as Record<string, unknown> | undefined), enabled: false };
  // The phone app is how a person without Telegram reaches an agent on a server, so an agent this
  // installer creates has pairing on (Cirrus, 2026-11-03: it was off, and the only way in was SSH).
  // A setting already present is the person's and is kept.
  if (config.mobilePairing === undefined) config.mobilePairing = INSTALLED_AGENT_MOBILE_PAIRING;
  const tmp = `${configFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(tmp, configFile);
  ensureViewingPin(configFile);
}

/** The PIN normally appears when Telegram is set up, and a messaging-free install needs one too. */
export function ensureViewingPin(configFile: string): string {
  const config = JSON.parse(fs.readFileSync(configFile, 'utf-8')) as Record<string, unknown>;
  if (typeof config.dashboardPin === 'string' && config.dashboardPin) return config.dashboardPin;
  const pin = String(randomInt(100000, 1000000));
  config.dashboardPin = pin;
  const tmp = `${configFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(tmp, configFile);
  return pin;
}

/** Makes a file readable only by its owner. Best effort: a filesystem without modes is left alone. */
export function restrictToOwner(file: string): void {
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // @silent-fallback-ok: missing file or no POSIX modes; nothing more this step can do
  }
}

export { looksLikeClaudeToken, writeClaudeToken };

export function buildInstallHandlers(env: InstallEnv): Partial<Record<import('./setup-wizard/state-machine.js').WizardActionKind, StepHandler>> {
  const resume = 'Then run instar install --resume.';
  // A pasted Claude token lives only in memory until the agent's config exists.
  const claudeToken: { value: string | null } = { value: null };
  return {
    'install-preflight': async () => {
      let freeBytes: number | null = null;
      try {
        const stat = fs.statfsSync(os.homedir());
        freeBytes = stat.bavail * stat.bsize;
      } catch {
        // @silent-fallback-ok: unknown disk space doesn't refuse an install
      }
      const refusal = preflightRefusal({ platform: process.platform, nodeVersion: process.version, freeBytes });
      if (refusal) return { kind: 'failed', ...refusal };
      env.print('');
      env.print(INSTALL_EXPLANATION.split('\n').map((line) => `  ${line}`).join('\n'));
      env.print('');
      return { kind: 'done' };
    },

    'install-tools': async () => {
      // A fresh Linux image can lack git (Ubuntu 24.04 container, 2026-11-03): install it like tmux.
      const gitCommand = !gitWorks() && process.platform === 'linux' ? packageInstallCommand(['git']) : null;
      if (gitCommand && (env.interactive || env.sudoReady())) {
        env.runLogged(gitCommand[0], gitCommand.slice(1), PACKAGE_INSTALL_TIMEOUT_MS);
      }
      if (!gitWorks()) {
        const how = process.platform === 'darwin'
          ? 'Run xcode-select --install and finish its window.'
          : gitCommand ? `Run ${gitCommand.join(' ')}.` : 'Install it from https://git-scm.com/downloads.';
        return { kind: 'failed', message: 'Your agent needs git, which isn\'t ready on this computer.', nextStep: `${how} ${resume}` };
      }
      // Optional: the sqlite3 command. Failing to add it never stops the install.
      const sqlite = sqliteInstallCommand();
      let sqliteNote: string | undefined;
      if (sqlite) {
        if (env.interactive || env.sudoReady()) env.runLogged(sqlite[0], sqlite.slice(1), PACKAGE_INSTALL_TIMEOUT_MS);
        if (!commandExists('sqlite3')) {
          sqliteNote = `Your agent works without the sqlite3 command, but it is safer with it. Run ${sqlite.join(' ')} when you can.`;
        }
      }
      const done = sqliteNote ? { kind: 'done' as const, note: sqliteNote } : { kind: 'done' as const };
      if (detectTmuxPath()) return done;
      const yourself = { kind: 'failed' as const, message: 'Your agent needs tmux, and I couldn\'t install it.' };
      const command = tmuxInstallCommand();
      if (!command) {
        const how = process.platform === 'darwin'
          ? 'Install Homebrew from https://brew.sh, then run brew install tmux.'
          : 'Install tmux with your package manager.';
        return { ...yourself, nextStep: `${how} ${resume}` };
      }
      if (!env.interactive && command[0] === 'sudo' && !env.sudoReady()) {
        return {
          kind: 'failed',
          message: 'Your agent needs tmux, and installing it needs your password.',
          nextStep: `Run ${command.join(' ')} in your own terminal. ${resume}`,
        };
      }
      env.runLogged(command[0], command.slice(1), PACKAGE_INSTALL_TIMEOUT_MS);
      if (detectTmuxPath()) return done;
      return { ...yourself, nextStep: `Run ${command.join(' ')} yourself. Details are in ${env.logFile}. ${resume}` };
    },

    // Optional: Tailscale operator rights on Linux, so the agent can give the phone app its
    // private address. Never stops the install.
    'install-tailscale-operator': async () => tailscaleOperatorStep(env),

    'door-install': async (answers) => doorInstallStep(env, answers.door!, INSTALL_RESUME_WORDS),

    // Which account of that AI (create-agent-accounts-and-always-on §A.2); nothing to ask when none is signed in here.
    'account-choice': async (answers, progress) => {
      const { discoverAccounts } = await import('../install/accounts.js');
      const { accountChoiceStep } = await import('../install/accountChoice.js');
      const { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } = await import('../core/frameworkFacts.js');
      const door = answers.door;
      const found = door === CLAUDE_CODE_FRAMEWORK || door === CODEX_CLI_FRAMEWORK ? discoverAccounts(door) : [];
      const { newAccountFolder } = await import('../install/accountEnroll.js');
      return accountChoiceStep(answers, progress.awaiting, found, () => newAccountFolder(answers.agentName!, door!));
    },

    'door-sign-in': async (answers, progress) => {
      // Sign in to the account chosen at the account choice: its own folder, not the AI's default.
      // Set only for this step and restored after it, so later steps and the server never inherit it.
      const { signInEnvFor } = await import('../install/accountEnroll.js');
      const scoped = signInEnvFor(answers);
      const before = Object.fromEntries(Object.keys(scoped).map((k) => [k, process.env[k]]));
      Object.assign(process.env, scoped);
      try {
        return await doorSignInStep(env, answers.door!, {
          words: INSTALL_RESUME_WORDS,
          requireVerifiedSignIn: answers.forApp === true,
          awaiting: progress.awaiting,
          claudeTokenHeld: claudeToken.value !== null,
          obtainClaudeToken: () => askClaudeToken(env, claudeToken),
        });
      } finally {
        for (const [k, v] of Object.entries(before)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
      }
    },

    'agent-init': async (answers) => {
      const file = agentConfigFile(answers);
      // The name was free when asked, so an agent here is this install's own, stopped partway. Its
      // files appear midway through init, so they can't prove init finished: set it aside and redo it.
      const dir = agentDirFor(answers.agentName!);
      if (holdsAgent(dir)) {
        fs.renameSync(dir, `${dir}.partial-${env.now()}`);
      }
      await env.initAgent(answers);
      if (!fs.existsSync(file)) {
        return { kind: 'failed', message: `Your agent's files weren't created. Details are in ${env.logFile}.`, nextStep: resume };
      }
      finishAgentConfig(file);
      // The account chosen at the account choice joins the new agent's pool (create-agent-accounts-and-always-on §A.3-§A.5).
      if (answers.accountConfigHome && !answers.accountIsDefault) {
        const { enrollChosenAccount, recordBorrowedAccount } = await import('../install/accountEnroll.js');
        const { SubscriptionPool, SubscriptionAccountEmailRegistrar } = await import('../core/SubscriptionPool.js');
        const { CompositeCredentialIdentityOracle } = await import('../core/CompositeCredentialIdentityOracle.js');
        const { CredentialIdentityOracle } = await import('../core/CredentialIdentityOracle.js');
        const stateDir = path.dirname(file);
        let machineId: string | null = null;
        try { machineId = (JSON.parse(fs.readFileSync(path.join(stateDir, 'machine', 'identity.json'), 'utf-8')) as { machineId?: string }).machineId ?? null; } catch { /* @silent-fallback-ok: no machine identity yet; the pool entry carries none */ }
        const pool = new SubscriptionPool({ stateDir, machineId });
        const registrar = new SubscriptionAccountEmailRegistrar(pool, new CompositeCredentialIdentityOracle({ anthropic: new CredentialIdentityOracle() }));
        const enrolled = await enrollChosenAccount(answers, {
          machineId,
          has: (id) => pool.get(id) !== null,
          recordBorrowed: (id, from) => recordBorrowedAccount(stateDir, id, from),
          register: (input, rawExtra) => registrar.register(input, rawExtra),
        });
        if (!enrolled.ok) return { kind: 'failed', message: enrolled.message, nextStep: resume };
      }
      // A chosen non-default folder was proven at sign-in; checking the default folder here would be the wrong account.
      if (answers.door === 'claude-code' && !claudeToken.value && env.interactive && !env.browser && !(answers.accountConfigHome && !answers.accountIsDefault)
        && (await env.proveSignedIn('claude-code')) === 'signed-out') {
        // A resume after sign-in lost the pasted token, which lives only in memory: ask again.
        await askClaudeToken(env, claudeToken);
      }
      if (claudeToken.value && answers.door === 'claude-code') writeClaudeToken(file, claudeToken.value);
      if (answers.orgBundle) {
        // Applied before the server first starts; no server needed (org-pack-and-join §C, §D).
        const { decodeBundle } = await import('../core/OrgPack.js');
        const { OrgPackStore } = await import('../core/OrgPackStore.js');
        const { AutonomyProfileManager } = await import('../core/AutonomyProfileManager.js');
        const stateDir = path.dirname(file);
        const d = decodeBundle(answers.orgBundle);
        if (d.ok) {
          const config = readAgentConfig(answers) as never;
          const autonomy = new AutonomyProfileManager({ stateDir, config });
          const r = new OrgPackStore(stateDir, 'single-machine').apply(d.bundle, {}, {
            currentProfile: () => autonomy.getProfile(),
            currentSettings: () => autonomy.authoritySettings(),
            lowerProfile: (cap, orgName) => autonomy.lowerForOrgPolicy(cap, orgName),
            clampSettings: (cap) => autonomy.clampForOrgPolicy(cap),
          });
          if (!r.ok) return { kind: 'failed', message: `Your organization's policy couldn't be applied (${r.reason}).`, nextStep: resume };
          // The member key and the link's token; accepting the invitation (orgAccepted) is the consent (org-members-and-keepers §A).
          const { OrgMemberSide } = await import('../core/OrgMemberSide.js');
          new OrgMemberSide(stateDir, d.bundle.record.orgId).onJoin({ inviteToken: answers.orgInviteToken ?? null, afterLeave: false, consent: true });
        }
      }
      return { kind: 'done' };
    },

    'start-server': async (answers) => {
      const stateDir = path.dirname(agentConfigFile(answers));
      const port = Number(readAgentConfig(answers).port);
      if (await env.serverHealthy(port, stateDir)) return { kind: 'done' };
      env.runLogged(env.cli[0], [...env.cli.slice(1), 'server', 'start', '--dir', agentDirFor(answers.agentName!)]);
      const deadline = env.now() + SERVER_READY_TIMEOUT_MS;
      while (env.now() < deadline) {
        if (await env.serverHealthy(port, stateDir)) return { kind: 'done' };
        await env.sleep(1000);
      }
      return { kind: 'failed', message: `Your agent didn't start. Details are in ${env.logFile}.`, nextStep: resume };
    },

    'install-autostart': async (answers) => {
      if (answers.autostartConsent === false) {
        return { kind: 'done', note: 'Your agent won\'t restart by itself after a reboot, as you chose.' };
      }
      const agentDir = agentDirFor(answers.agentName!);
      // The service runs the agent's own copy of instar. Through npx this installer runs from
      // npm's cache, which npm may clear, so the copy is made now rather than at the first boot.
      // If it can't be made (no network, a version not on npm), the service's boot wrapper
      // installs one when it starts, and the handover below shows whether that worked.
      env.seedOwnCopy?.(agentDir);
      const result = env.installAutostart(agentDir);
      if (!result.installed) {
        return { kind: 'done', note: `Your agent is running, but it won't restart by itself after a reboot. ${result.detail ?? ''}`.trim() };
      }
      // Hand the agent to the service, and see it answer. While the installer's own server runs,
      // it holds the agent's single-instance lock, so a service that can't start looks the same
      // as one that works until the next reboot (Cirrus, 2026-11-03).
      const stateDir = path.dirname(agentConfigFile(answers));
      const previous = localBoot(stateDir)?.readyAt;
      const port = Number(readAgentConfig(answers).port);
      env.runLogged(env.cli[0], [...env.cli.slice(1), 'server', 'stop', '--dir', agentDir]);
      const deadline = env.now() + HANDOVER_TIMEOUT_MS;
      while (env.now() < deadline) {
        if (await env.serverHealthy(port, stateDir, previous)) return { kind: 'done', ...(result.detail ? { note: result.detail } : {}) };
        await env.sleep(2000);
      }
      // Take the service out before starting our own server again, so the two never fight over
      // the agent's lock, and the note below stays true.
      env.runLogged(env.cli[0], [...env.cli.slice(1), 'autostart', 'uninstall', '--dir', agentDir]);
      env.runLogged(env.cli[0], [...env.cli.slice(1), 'server', 'start', '--dir', agentDir]);
      const retryUntil = env.now() + SERVER_READY_TIMEOUT_MS;
      while (env.now() < retryUntil) {
        if (await env.serverHealthy(port, stateDir, previous)) {
          return { kind: 'done', note: `Your agent is running, but its automatic start didn't work, so it won't come back after a reboot. Details are in ${env.logFile}.` };
        }
        await env.sleep(1000);
      }
      return { kind: 'failed', message: 'Your agent could not be reached after restarting. See ' + env.logFile, nextStep: resume };
    },

    'owner-slot': async (answers, progress) => {
      // The config holds the agent's tokens (and any pasted Claude token). With a 002 umask
      // (Ubuntu's default) it was readable by every user on the machine (2026-11-03).
      restrictToOwner(agentConfigFile(answers));
      if (!env.interactive && answers.forApp) {
        // The Mac app enrolls itself with this one-time ticket (mac-app-creates-agent §B). The app's
        // key never leaves the app, so the installer leaves the ticket and says where the agent is.
        const agentDir = agentDirFor(answers.agentName!);
        const port = Number(readAgentConfig(answers).port);
        if (!Number.isInteger(port) || port <= 0) {
          return { kind: 'failed', message: 'Your agent has no port set, so the app can\'t reach it.', nextStep: resume };
        }
        writeLocalOwnerTicket(path.join(agentDir, '.instar'));
        progress.appEnroll = { agentDir, port };
        return { kind: 'done', note: 'Ready for the Instar app to connect.' };
      }
      if (!env.interactive) {
        return {
          kind: 'awaiting-person',
          instruction: 'Your dashboard is ready. To see how to open it, run instar install --resume in your own terminal.',
        };
      }
      const config = readAgentConfig(answers);
      const port = Number(config.port);
      const pin = ensureViewingPin(agentConfigFile(answers));
      const telegram = hasTelegramOwner(config);
      const pairingOff = (config.mobilePairing as { enabled?: unknown } | undefined)?.enabled === false;
      let pairing: PairingLinkResult | null = null;
      if (env.mintPairingLink && !pairingOff && typeof config.authToken === 'string' && config.authToken) {
        env.print('  Getting the link for your phone...');
        pairing = await mintWithRetry(env, port, config.authToken);
      }
      if (pairing && !pairing.ok && pairing.reason === 'no-address' && !env.browser && !telegram) {
        // A server with no address a phone can reach: localhost is no use, and the only way in
        // would be SSH. Ask for the one thing that fixes it. The PIN is shown now, since the
        // dashboard will need it once the phone can reach it.
        env.print(`  Your PIN: ${pin}`);
        env.print('  Keep this PIN somewhere safe. Your agent can tell you again later.');
        return {
          kind: 'awaiting-person',
          instruction: [
            'Your agent is running, but your phone can\'t reach this computer yet.',
            '  Install Tailscale on this computer and on your phone, signed in to the same account: https://tailscale.com/download',
            '  Then run instar install --resume to get the link that adds your agent to the Instar app.',
          ].join('\n'),
        };
      }
      const origin = pairing?.ok ? pairing.origin : null;
      env.print('');
      env.print(`  Your dashboard: ${origin ? `${origin}/dashboard` : `http://localhost:${port}/dashboard`}`);
      env.print(`  Your PIN: ${pin}`);
      env.print('  Keep this PIN somewhere safe. Your agent can tell you again later.');
      if (pairing?.ok) {
        env.print('');
        env.print('  To use your agent from the Instar app, open this link on your iPhone. It works once, for 30 minutes:');
        env.print(`  ${pairing.link}`);
        if (pairing.tailscale) env.print('  Your iPhone needs Tailscale on, signed in to the same account as this computer.');
        env.print(telegram
          ? '  The app then asks for a code. Your agent sends it to you privately in Telegram.'
          : `  The app then asks for a code. To see it, open ${codePageUrlForOrigin(origin!)} on your phone and enter your PIN. Tap Copy, then paste it into the app.`);
      }
      env.print('');
      return { kind: 'done' };
    },
  };
}

/** A server that just started may still be setting up its Tailscale address; ask for a short while. */
async function mintWithRetry(env: InstallEnv, port: number, authToken: string): Promise<PairingLinkResult> {
  const deadline = env.now() + PAIRING_READY_TIMEOUT_MS;
  let last: PairingLinkResult = { ok: false, reason: 'unavailable' };
  do {
    last = await env.mintPairingLink!(port, authToken);
    // Pairing is off on this agent: asking again won't change that.
    if (last.ok || last.reason === 'off') return last;
    await env.sleep(3000);
  } while (env.now() < deadline);
  return last;
}

function hasTelegramOwner(config: Record<string, unknown>): boolean {
  const messaging = config.messaging;
  return Array.isArray(messaging) && messaging.some((m) => (m as { type?: unknown } | null)?.type === 'telegram');
}

/** On a computer with no browser, asks for a `claude setup-token` token. True when one was given. */
async function askClaudeToken(env: InstallEnv, claudeToken: { value: string | null }): Promise<boolean> {
  if (!env.interactive || env.browser || !env.askSecret) return false;
  env.print('  This computer has no browser. On any computer that has one, run claude setup-token,');
  env.print('  sign in there, and paste the token it prints here. It stays on this computer.');
  for (let attempt = 0; attempt < 3; attempt++) {
    const pasted = (await env.askSecret('  Token (or press Enter to sign in here instead): ')).trim();
    if (!pasted) return false;
    if (looksLikeClaudeToken(pasted)) {
      claudeToken.value = pasted;
      return true;
    }
    env.print('  That doesn\'t look like a token from claude setup-token. It starts with sk-ant-oat.');
  }
  return false;
}

/**
 * Never lets the agent install its own start-on-login job. The person's answer decides that, in
 * the autostart step, where the throwaway-agent guard still applies. On 2026-11-02 passing the
 * autostart flag here let a sandboxed test agent register itself as a real service.
 */
export function installInitOptions(answers: WizardAnswers) {
  return {
    standalone: true,
    name: answers.agentName!,
    framework: answers.door!,
    role: answers.agentRole,
    skipPrereqs: true,
    skipCloudBackup: true,
    interactive: false,
  };
}

function appendingLog(file: string): number {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  return fs.openSync(file, 'a', 0o600);
}

/** Reads one line from the terminal without echoing it. */
function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput?: (s: string) => void; output: NodeJS.WriteStream };
    let prompted = false;
    out._writeToOutput = (text: string) => {
      if (!prompted) { prompted = true; process.stdout.write(text); }
    };
    rl.question(prompt, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

/**
 * Installs this same instar version into the agent's .instar/shadow-install, the copy its boot
 * wrapper runs and the auto-updater keeps current. Mirrors UpdateChecker: scripts off, then the
 * one native module rebuilt. An existing copy is kept.
 */
export function seedOwnCopy(agentDir: string, logFile: string): boolean {
  const shadowDir = path.join(agentDir, '.instar', 'shadow-install');
  const cli = path.join(shadowDir, 'node_modules', 'instar', 'dist', 'cli.js');
  if (fs.existsSync(cli)) return true;
  fs.mkdirSync(shadowDir, { recursive: true });
  const pkg = path.join(shadowDir, 'package.json');
  if (!fs.existsSync(pkg)) fs.writeFileSync(pkg, JSON.stringify({ name: 'instar-shadow', private: true }, null, 2));
  const besideNode = path.join(path.dirname(process.execPath), 'npm');
  const npm = fs.existsSync(besideNode) ? besideNode : 'npm';
  const env = { ...process.env, PATH: `${path.dirname(process.execPath)}:${process.env.PATH ?? ''}` };
  const log = appendingLog(logFile);
  try {
    const installed = spawnSync(npm, ['install', `instar@${getInstarVersion()}`, '--ignore-scripts', '--no-audit', '--no-fund', '--prefix', shadowDir], {
      stdio: ['ignore', log, log], env, timeout: PACKAGE_INSTALL_TIMEOUT_MS,
    });
    if (installed.status !== 0) return false;
    // Without it the agent's memory search falls back to slower files; not a reason to fail.
    spawnSync(npm, ['rebuild', 'better-sqlite3', '--prefix', shadowDir], { stdio: ['ignore', log, log], env, timeout: PACKAGE_INSTALL_TIMEOUT_MS });
  } finally {
    fs.closeSync(log);
  }
  return fs.existsSync(cli);
}

function defaultEnv(interactive: boolean): InstallEnv {
  const logFile = path.join(os.homedir(), '.instar', 'logs', 'install.log');
  return {
    logFile,
    cli: [process.execPath, process.argv[1]],
    interactive,
    browser: hasBrowser(),
    proveSignedIn: proveDoorSignedIn,
    doorPath: detectDoorPath,
    runLogged: (command, args, timeoutMs) => {
      const log = appendingLog(logFile);
      try {
        // stdin stays attached so a sudo the consent named can still ask for its password.
        return spawnSync(command, args, {
          stdio: [interactive ? 'inherit' : 'ignore', log, log],
          ...(timeoutMs !== undefined ? { timeout: timeoutMs } : {}),
        }).status;
      } finally {
        fs.closeSync(log);
      }
    },
    sudoReady: () => spawnSync('sudo', ['-n', 'true'], { stdio: 'ignore', timeout: 5000 }).status === 0,
    runAttached: (command, args) => spawnSync(command, args, { stdio: 'inherit' }).status,
    // Sign-in prints its link, and no link may reach output or logs (spec 4.3), so nothing is kept.
    startDetached: (command, args) => {
      const child = spawn(command, args, { detached: true, stdio: 'ignore' });
      // A spawn that fails reports here, and would otherwise crash the installer.
      child.on('error', () => {});
      child.unref();
      return child.pid ?? null;
    },
    processStamp: (pid) => {
      const started = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf-8', timeout: 5000 });
      return started.status === 0 && started.stdout.trim() ? started.stdout.trim() : null;
    },
    stopProcess: (pid) => {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // @silent-fallback-ok: it already exited
      }
    },
    initAgent: (answers) => quietly(logFile, async () => {
      const { initProject } = await import('./init.js');
      await initProject(installInitOptions(answers));
    }),
    serverHealthy: installedServerHealthy,
    installAutostart: (agentDir) => {
      const result = spawnSync(process.execPath, [process.argv[1], 'autostart', 'install', '--dir', agentDir], { encoding: 'utf-8' });
      fs.mkdirSync(path.dirname(logFile), { recursive: true, mode: 0o700 });
      fs.appendFileSync(logFile, `${result.stdout ?? ''}${result.stderr ?? ''}`);
      if (result.status === 0 && /Auto-start installed/.test(result.stdout ?? '')) return { installed: true };
      const refused = /Auto-start not installed: (.*)/.exec(result.stdout ?? '')?.[1];
      return { installed: false, detail: refused };
    },
    seedOwnCopy: (agentDir) => seedOwnCopy(agentDir, logFile),
    mintPairingLink: async (port, authToken) => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/mobile/pairing-codes`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ label: 'Set up by the installer' }),
          signal: AbortSignal.timeout(15_000),
        });
        const body = await res.json().catch(() => ({})) as { link?: unknown; originKind?: unknown; error?: unknown };
        if (res.ok && typeof body.link === 'string') {
          const origin = pairingLinkOrigin(body.link);
          if (origin) return { ok: true, link: body.link, origin, tailscale: body.originKind === 'tailscale' };
        }
        if (body.error === 'stable-address-required') return { ok: false, reason: 'no-address' };
        // 503: pairing is turned off on this agent; 404: this version has no pairing.
        if (res.status === 503 || res.status === 404) return { ok: false, reason: 'off' };
        return { ok: false, reason: 'unavailable' };
      } catch {
        // @silent-fallback-ok: the server isn't answering yet; the caller asks again, then
        // finishes with the local dashboard address
        return { ok: false, reason: 'unavailable' };
      }
    },
    print: (text) => console.log(text),
    askSecret: (prompt) => askHidden(prompt),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: Date.now,
  };
}

/** `init` narrates for a developer audience. Here that goes to the log, per spec 4.1. */
async function quietly(logFile: string, run: () => Promise<void>): Promise<void> {
  const original = { log: console.log, warn: console.warn };
  fs.closeSync(appendingLog(logFile));
  const toLog = (...args: unknown[]): void => {
    const line = args.join(' ');
    // `init` prints part of the agent's token. No token goes to logs (spec 4.3).
    if (!/Auth token/.test(line)) fs.appendFileSync(logFile, `${line}\n`);
  };
  console.log = toLog;
  console.warn = toLog;
  try {
    await run();
  } finally {
    console.log = original.log;
    console.warn = original.warn;
  }
}

export interface InstallAnswersFile {
  name?: string;
  purpose?: string;
  door?: string;
  autostart?: boolean;
  /** The account picked at the account choice: an id from the progress file's list, or a new sign-in. */
  account?: { use: string } | { new: true };
  /** An organization invitation's bundle (org-pack-and-join §C), applied only with orgAccepted. */
  orgBundle?: string;
  /** Written by the Mac app only after the person tapped Join on its join screen. */
  orgAccepted?: boolean;
  /** The Instar Mac app runs this install and enrolls itself (mac-app-creates-agent §B). */
  forApp?: boolean;
  /** The invitation link's token (org-members-and-keepers §A), sent on the first check-ins. */
  orgInviteToken?: string;
}

/** Maps an answers file onto the flow's questions. `--yes` alone supplies consent (spec 4.1). */
export function presetFromAnswers(file: InstallAnswersFile, yes: boolean): Record<string, string> {
  return {
    ...(file.name !== undefined ? { 'agent-name': file.name } : {}),
    ...(file.purpose !== undefined ? { 'agent-purpose': file.purpose } : {}),
    ...(file.door !== undefined ? { 'door-choice': file.door } : {}),
    ...(yes ? { consent: 'yes' } : {}),
  };
}

export interface InstallCommandOptions {
  resume?: boolean;
  yes?: boolean;
  answers?: string;
  status?: boolean;
  restart?: boolean;
  /** The Instar Mac app runs this install (mac-app-creates-agent §B). */
  forApp?: boolean;
  /** Write a fresh local ticket for the finished app install (§A "Fresh ticket"). */
  appTicket?: boolean;
  /** The app's device public key, with appTicket. */
  key?: string;
  /** With appTicket: replace this Mac's own earlier app key (the app lost it). */
  replaceAppKey?: boolean;
}

export const INSTALL_EXIT_CODES: Record<InstallStatus, number> = {
  complete: 0,
  declined: 0,
  // Waiting on a person isn't a failure, and a harness must not hang or retry on it (spec 4.3).
  'awaiting-person': 0,
  running: 0,
  'needs-answers': 2,
  failed: 1,
};

/** Refuses an answers file that would be misread, such as autostart spelled "no". */
export function answersFileProblem(file: InstallAnswersFile): string | null {
  for (const key of ['name', 'purpose', 'door'] as const) {
    if (file[key] !== undefined && typeof file[key] !== 'string') return `In the answers file, ${key} must be text.`;
  }
  if (file.account !== undefined) {
    const a = file.account as { use?: unknown; new?: unknown };
    const ok = !!a && typeof a === 'object' && ((typeof a.use === 'string' && /^[0-9a-f]{16}$/.test(a.use) && a.new === undefined) || (a.new === true && a.use === undefined));
    if (!ok) return 'In the answers file, account must be { "use": "<account id>" } or { "new": true }.';
  }
  if (file.door !== undefined && !(Object.hasOwn(INSTALL_DOOR_LABELS, file.door))) {
    return `In the answers file, door must be one of: ${Object.keys(INSTALL_DOOR_LABELS).join(', ')}.`;
  }
  if (file.autostart !== undefined && typeof file.autostart !== 'boolean') {
    return 'In the answers file, autostart must be true or false.';
  }
  if (file.orgBundle !== undefined && typeof file.orgBundle !== 'string') return 'In the answers file, orgBundle must be text.';
  if (file.orgAccepted !== undefined && typeof file.orgAccepted !== 'boolean') return 'In the answers file, orgAccepted must be true or false.';
  if (file.forApp !== undefined && typeof file.forApp !== 'boolean') {
    return 'In the answers file, forApp must be true or false.';
  }
  if (file.orgInviteToken !== undefined && (typeof file.orgInviteToken !== 'string' || !/^[A-Za-z0-9_-]{10,64}$/.test(file.orgInviteToken))) return 'In the answers file, orgInviteToken must be the t= part of the invitation link.';
  return null;
}

function installLockPath(file: string): string {
  return `${file}.lock`;
}

/** The pid of a live install holding the lock, or null. A lock left by a dead process doesn't count. */
function liveLockHolder(lock: string): number | null {
  let pid: number;
  try {
    pid = Number.parseInt(fs.readFileSync(lock, 'utf-8'), 10);
  } catch {
    return null;
  }
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
}

/** A ledger left on `running` by a process that died is shown as interrupted, so a poller stops waiting. */
export function reportedStatus(progress: InstallProgress, holder: number | null): string {
  return progress.status === 'running' && holder === null ? 'interrupted' : progress.status;
}

/**
 * `instar install --app-ticket --key <publicKey>` (mac-app-creates-agent §A "Fresh ticket"): a fresh
 * one-time ticket for the finished install the Mac app ran, so the app can finish (or recover) its
 * enrollment with the same key. Changes nothing else.
 */
export function appTicketCommand(existing: InstallProgress | null, key: string | undefined, replace = false): InstallStatus {
  if (!existing || existing.status !== 'complete' || !existing.appEnroll) {
    console.log('  There is no finished install for the Instar app here.');
    return 'failed';
  }
  if (!key) {
    console.log('  Pass the app\'s device key with --key.');
    return 'needs-answers';
  }
  const stateDir = path.join(existing.appEnroll.agentDir, '.instar');
  const plan = appTicketPlan(stateDir, key, { replace, machineId: replace ? ownMachineId(stateDir) : null });
  if ('refusal' in plan) {
    console.log(`  ${plan.refusal}`);
    return 'failed';
  }
  writeLocalOwnerTicket(stateDir, Date.now(), plan.replaces);
  console.log(plan.replaces.length
    ? "  A fresh setup ticket is ready for the Instar app. It replaces this Mac's earlier app connection."
    : '  A fresh setup ticket is ready for the Instar app.');
  return 'complete';
}

export async function runInstallCommand(options: InstallCommandOptions): Promise<InstallStatus> {
  const file = installProgressPath();
  const existing = readInstallProgress(file);
  const lock = installLockPath(file);

  if (options.appTicket) return appTicketCommand(existing, options.key, options.replaceAppKey === true);

  if (options.status) {
    const holder = liveLockHolder(lock);
    console.log(JSON.stringify(existing ? {
      status: reportedStatus(existing, holder),
      cursor: existing.cursor,
      awaiting: existing.awaiting?.instruction,
      needs: existing.needs,
      failure: existing.failure,
    } : { status: 'none' }, null, 2));
    return 'complete';
  }

  const holder = liveLockHolder(lock);
  if (holder !== null) {
    console.log(`  Another install is running (process ${holder}). Wait for it, or stop it first.`);
    return 'failed';
  }

  const unfinished = existing && existing.status !== 'complete' && existing.status !== 'declined' && !options.restart;
  if (options.resume && !unfinished) {
    console.log('  There is no install to resume. Run instar install to start one.');
    return 'complete';
  }
  if (!options.resume && unfinished) {
    console.log('  An install is already in progress. Continuing it. To begin again, use --restart.');
  }
  const progress = unfinished ? existing : newInstallProgress(INSTALL_INITIAL_STATE);

  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const answersFile: InstallAnswersFile = options.answers
    ? JSON.parse(fs.readFileSync(options.answers, 'utf-8')) as InstallAnswersFile
    : {};
  const problem = answersFileProblem(answersFile);
  if (problem) {
    console.log(`  ${problem}`);
    return 'needs-answers';
  }
  if (answersFile.autostart !== undefined) progress.answers.autostartConsent = answersFile.autostart;
  if (answersFile.account !== undefined) progress.answers.accountChoice = answersFile.account;
  // An organization invitation, checked before any step runs (org-pack-and-join §C "Joining before AI
  // sign-in"); applied only when the person accepted it on the app's join screen.
  if (answersFile.orgBundle !== undefined) {
    if (answersFile.orgAccepted !== true) {
      console.log('  The answers file has an organization invitation that was not accepted, so it is ignored.');
    } else {
      const { decodeBundle, validateBundle } = await import('../core/OrgPack.js');
      const d = decodeBundle(answersFile.orgBundle);
      const v = d.ok ? validateBundle(d.bundle, { pinnedKey: null, versionFloor: 0, joined: false, joinedVersion: null, joinedHash: null, joinedOrgId: null }) : d;
      if (!v.ok) {
        console.log(`  The organization invitation could not be used (${v.reason}).`);
        return 'needs-answers';
      }
      progress.answers.orgBundle = answersFile.orgBundle;
      if (answersFile.orgInviteToken) progress.answers.orgInviteToken = answersFile.orgInviteToken;
    }
  }
  // Kept in the ledger's answers, so a --resume (which has no answers file) still takes the app path.
  if (answersFile.forApp === true || options.forApp === true) progress.answers.forApp = true;

  const context: InstallFlowContext = {
    detectedDoors: detectInstallDoors(),
    runningInDoor: detectRunningDoor(),
    // The person's own pick comes first; without it the flow would take the only AI found here.
    chosenDoor: answersFile.door && Object.hasOwn(INSTALL_DOOR_LABELS, answersFile.door) ? (answersFile.door as InstallDoor) : undefined,
    validateName: validateNewAgentName,
    describePlan: describeInstallPlan,
  };

  const io: InstallIo = {
    interactive,
    print: (text) => console.log(text),
    ask: async (prompt) => {
      console.log();
      console.log(prompt.split('\n').map((line) => `  ${line}`).join('\n'));
      // Open only for the question. Left open, it keeps the terminal in raw mode and a step's
      // child process can't be stopped with Ctrl-C.
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return await rl.question(pc.dim('  > '));
      } finally {
        rl.close();
      }
    },
  };

  fs.mkdirSync(path.dirname(lock), { recursive: true, mode: 0o700 });
  fs.writeFileSync(lock, String(process.pid), { mode: 0o600 });
  try {
    return await runInstallFlow({
      states: buildInstallFlow(context),
      progress,
      save: (p) => writeInstallProgress(file, p),
      handlers: buildInstallHandlers(defaultEnv(interactive)),
      io,
      preset: presetFromAnswers(answersFile, options.yes === true),
    });
  } finally {
    SafeFsExecutor.safeRmSync(lock, { force: true, operation: 'install lock release' });
  }
}
