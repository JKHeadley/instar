/**
 * agy-driver — the setup wizard on the Antigravity CLI (`agy`).
 *
 * Parity with the other engines (Echo decision 2026-12-01): an owner who
 * installs Instar with only Antigravity runs `instar setup` on agy. Unlike the
 * Codex/Gemini hybrid drivers (Instar owns the flow and asks the model for
 * bounded one-shot narration), this driver runs the SAME setup-wizard skill the
 * Claude path runs, inside ONE interactive agy session that the person talks to
 * directly. agy is the agent doing the setup — never a raw model behind an
 * Instar-owned loop (Google's Antigravity terms, clause 6).
 *
 * agy has no slash-command entry for Instar's skills, so the skill file is
 * named in the initial prompt (`--prompt-interactive=`, attached so a prompt
 * that starts with a dash is never read as a flag).
 *
 * The session runs with:
 *   - HOME = account slot 1's TOOLS home (round-8 D78). The pre-wizard step in
 *     setup.ts (agyPreWizard.ts) checks the binary's signature, registers the
 *     Google browser profile, and signs slot 1 in (both homes) under a
 *     provisional agent id before this runs. The person's own HOME is never
 *     used: a launch without a slot home is refused. The login token is never
 *     touched here.
 *   - every billing-capable variable REMOVED (buildAgyEnv), auto-update off;
 *   - the Instar root trusted for this session only (`--settings`), and
 *     `--dangerously-skip-permissions` like the Claude path, so the wizard can
 *     write the agent's files without a per-step prompt.
 */
import { spawn as nodeSpawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildAgyEnv } from '../../providers/adapters/antigravity-cli/policy.js';
import { buildAgyInteractiveCommand } from '../../providers/adapters/antigravity-cli/transport/agyInteractive.js';

export interface AgyWizardLaunch {
  bin: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  cwd: string;
}

/** The skill file the wizard follows (same file the Claude path runs). */
export function agyWizardSkillPath(instarRoot: string): string {
  return path.join(instarRoot, '.claude', 'skills', 'setup-wizard', 'SKILL.md');
}

/** True when the agy wizard can run: the binary is known and the skill file ships. */
export function agyWizardDriverAvailable(agyPath: string | null | undefined, instarRoot: string): boolean {
  if (!agyPath) return false;
  try {
    return fs.existsSync(agyWizardSkillPath(instarRoot));
  } catch {
    return false; // @silent-fallback-ok — an unreadable install is "driver unavailable"; setup says so
  }
}

/**
 * Step 4j context for an Antigravity-only machine (round-6 D17, round-7 D53):
 * tells the wizard to take the Antigravity-only branch of step 4j — one Google
 * sign-in into an agent-held registered browser profile, then the one yes/no
 * question — instead of guessing from what it can see.
 */
export function agyOnlyStep4jContext(agyOnly: boolean): string {
  return agyOnly
    ? ' This machine is Antigravity-only: in step 4j, take the "Antigravity is the only engine" branch. Setup has already signed Antigravity and the Google profile in, and setup itself asks the one yes/no question on the terminal after you finish; do not ask it or write any answer file.'
    : '';
}

/** The initial prompt: follow the skill file, with the same context the Claude path passes. */
export function agyWizardPrompt(skillPath: string, wizardContext: string): string {
  return `Read the file ${skillPath} and follow its instructions exactly: you are the Instar setup wizard, `
    + `talking with the person who is setting up their agent. ${wizardContext}`.trim();
}

/** Pure: the argv/env/cwd for one interactive agy session with an initial prompt. */
export function buildAgyWizardLaunch(input: {
  agyPath: string;
  cwd: string;
  prompt: string;
  /** D78: slot 1's tools home. Required — the person's own HOME is never used. */
  home: string;
  baseEnv?: NodeJS.ProcessEnv;
  /** Test seam for the trusted-workspace realpath. */
  realpath?: (p: string) => string;
}): AgyWizardLaunch {
  const home = input.home;
  if (!home || path.resolve(home) === path.resolve(os.homedir())) {
    throw new Error('the Antigravity setup session needs its own account home, never the person\'s home folder');
  }
  const built = buildAgyInteractiveCommand({
    bin: input.agyPath,
    home,
    cwd: input.cwd,
    ...(input.realpath ? { realpath: input.realpath } : {}),
  });
  // D74 (requests-C §1d): the wizard child is a sign-in/probe child — no INSTAR_* variables.
  const env = buildAgyEnv(input.baseEnv ?? process.env, home, 'review');
  // Removing (not blanking) is right for a direct spawn; also drop the marker
  // that makes a nested Claude Code session misbehave.
  delete env['CLAUDECODE'];
  return {
    bin: input.agyPath,
    args: [...built.args, `--prompt-interactive=${input.prompt}`],
    env,
    cwd: input.cwd,
  };
}

type SpawnLike = (bin: string, args: string[], opts: { cwd: string; stdio: 'inherit'; env: NodeJS.ProcessEnv }) => {
  on(event: 'close' | 'error', cb: (...a: unknown[]) => void): unknown;
};

/** Run one interactive agy session to completion (the person exits it). */
export async function runAgyInteractive(launch: AgyWizardLaunch, spawnImpl: SpawnLike = nodeSpawn as unknown as SpawnLike): Promise<void> {
  const child = spawnImpl(launch.bin, launch.args, { cwd: launch.cwd, stdio: 'inherit', env: launch.env });
  await new Promise<void>((resolve) => {
    child.on('close', () => resolve());
    child.on('error', () => resolve());
  });
}

export interface AgyWizardOptions {
  agyPath: string;
  instarRoot: string;
  /** Project path + git/detection/secret context, exactly as the Claude path builds it. */
  wizardContext: string;
  /** D18 census: Antigravity is the only usable engine here (step 4j's agy-only branch). */
  agyOnly?: boolean;
  /** D78: slot 1's tools home, signed in by the pre-wizard step. */
  home: string;
  spawnImpl?: SpawnLike;
}

/** The setup wizard on agy. */
export async function runAgyWizard(o: AgyWizardOptions): Promise<void> {
  const launch = buildAgyWizardLaunch({
    agyPath: o.agyPath,
    cwd: o.instarRoot,
    home: o.home,
    prompt: agyWizardPrompt(agyWizardSkillPath(o.instarRoot), o.wizardContext + agyOnlyStep4jContext(o.agyOnly === true)),
  });
  await runAgyInteractive(launch, o.spawnImpl);
}

/** The secret-setup micro-session on agy (same skill file the other engines read). */
export function buildAgySecretSetupLaunch(agyPath: string, instarRoot: string, home: string): AgyWizardLaunch {
  const skill = path.join(instarRoot, '.claude', 'skills', 'secret-setup', 'SKILL.md');
  return buildAgyWizardLaunch({
    agyPath,
    cwd: instarRoot,
    home,
    prompt: `Read ${skill} and follow its instructions to configure a secret backend for this user. When it is configured, tell them they can close this session by pressing Ctrl+C twice.`,
  });
}
