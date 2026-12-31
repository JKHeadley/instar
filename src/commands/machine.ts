/**
 * Multi-machine CLI commands.
 * Governed by: Avoid TCC-Protected Directories — No Agent State Under ~/Documents on macOS (docs/STANDARDS-REGISTRY.md) —
 * `instar doctor` reports the "Project location" check.
 *
 * Commands:
 *   instar machines          — List paired machines and their roles
 *   instar machines remove   — Revoke a machine
 *   instar whoami            — Show this machine's identity and role
 *   instar pair              — Generate a pairing code for a new machine
 *   instar join              — Join an existing mesh (clone, pair, setup)
 *   instar wakeup            — Move agent to this machine (transfer awake role)
 *   instar leave             — Self-remove from the mesh
 *   instar doctor            — Diagnose multi-machine health
 *
 * Part of Phase 1-6 of the multi-machine spec.
 */

import { pinOwnerRecordGenesisAtJoin } from '../core/ownerRecordStore.js';
import { standInEverUsed } from '../server/throwawayOwnerChat.js';
import { TEAM_ENFORCEMENT_VERSION } from '../core/TeamAccessSync.js';
import { getInstarVersion } from '../core/Config.js';
import fs from 'node:fs';
import { installAgentIdentityFromPairing } from '../core/AgentIdentityHandover.js';
import { describeMissingAgentIdentity, joinerAgentNameToAdopt } from '../core/firstPairAgentIdentity.js';
import os from 'node:os';
import path from 'node:path';
import pc from 'picocolors';
import { loadConfig } from '../core/Config.js';
import { applyJoinerPairActivation, decideInviterPairActivation, requestPairActivationRestart, type InviterPairResponse } from '../core/sessionPoolPairActivation.js';
import { LastingLinkLedger, lastingEndpoints, mergeEndpoints } from '../core/lastingLink.js';
import { redactUrl, redactUrlsInText } from '../core/redactUrl.js';
import { resolveJoinDir } from '../utils/joinDir.js';
import { gitLeaseHasNoRemote, selectLeaseMedium } from '../core/leaseMediumSelection.js';
import { isInstarSourceTree } from '../core/SourceTreeGuard.js';
import { MachineIdentityManager, isRegistryEntryActive } from '../core/MachineIdentity.js';
import { HeartbeatManager } from '../core/HeartbeatManager.js';
import { SecretStore } from '../core/SecretStore.js';
import { GitSyncManager } from '../core/GitSync.js';
import { SelfKnowledgeTree } from '../knowledge/SelfKnowledgeTree.js';
import { CoverageAuditor } from '../knowledge/CoverageAuditor.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import type { MachineRole, MeshEndpoint } from '../core/types.js';
import { resolveDevAgentGate } from '../core/devAgentGate.js';

export async function establishPairingRecoveryRoot(
  config: ReturnType<typeof loadConfig>,
  mgr: MachineIdentityManager,
): Promise<void> {
  if (!resolveDevAgentGate(config.multiMachine?.recoveryKeyEscrow?.enabled, config)) return;
  // Dry-run is byte-identical for identity + escrow stores. Even ensure() may
  // mint and persist a keypair, so it must not be called merely to predict.
  if (config.multiMachine?.recoveryKeyEscrow?.dryRun !== false) return;
  const recoveryMod = await import('../core/MachineRecoveryKey.js');
  const secrets = new SecretStore({ stateDir: config.stateDir, forceFileKey: config.secrets?.forceFileKey });
  const recovery = new recoveryMod.MachineRecoveryKey(secrets);
  const current = mgr.loadIdentity();
  const material = recovery.ensure(current.machineId, current.recoveryEpoch ?? 0, current.recoveryPublicKey);
  if (!material) return; // no OS-keychain backing: escrow is unavailable by design
  recovery.rememberIdentity(mgr.establishLocalRecoveryKey(material));
}

/** True when this machine holds the identity's private signing key (current or legacy file name). */
function hasLocalSigningKey(mgr: MachineIdentityManager): boolean {
  try {
    return mgr.loadSigningKey().length > 0;
  } catch {
    // @silent-fallback-ok — a missing or unreadable key is exactly the "not made here" signal.
    return false;
  }
}

/**
 * Give this machine's own keychain the chance to rebuild missing key files
 * for its identity (the boot-time identity recovery path). True only when it
 * did, which proves the identity belongs to this machine.
 */
async function recoversOwnKeys(config: ReturnType<typeof loadConfig>, mgr: MachineIdentityManager): Promise<boolean> {
  try {
    const { runMachineIdentityBootRecovery } = await import('../core/MachineIdentityBootRecovery.js');
    const outcome = await runMachineIdentityBootRecovery({ config, manager: mgr });
    return outcome === 'keys-recovered' && hasLocalSigningKey(mgr);
  } catch {
    // @silent-fallback-ok — recovery unavailable means it cannot vouch for the identity;
    // the caller sets the copy aside (renamed, never deleted), which is reversible.
    return false;
  }
}

/**
 * Move a copied machine identity (identity.json and any key files beside it)
 * out of the way, never deleting it, so a fresh identity can be minted for
 * this machine. Exported for tests.
 */
export function setAsideCopiedIdentity(mgr: MachineIdentityManager, why: string): string[] {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const moved: string[] = [];
  const machineDir = path.dirname(mgr.identityPath);
  for (const file of [mgr.identityPath, mgr.signingKeyPath, mgr.encryptionKeyPath,
    path.join(machineDir, 'signing-private.pem'), path.join(machineDir, 'encryption-private.pem')]) {
    if (!fs.existsSync(file)) continue;
    const target = `${file}.copied-${stamp}`;
    fs.renameSync(file, target);
    moved.push(target);
  }
  console.log(pc.yellow(`  The machine identity here was copied from another machine (${why}). Set it aside and creating this machine's own.`));
  return moved;
}

async function prepareFreshRevokedPairingIdentity(
  config: ReturnType<typeof loadConfig>,
  mgr: MachineIdentityManager,
): Promise<void> {
  if (!resolveDevAgentGate(config.multiMachine?.recoveryKeyEscrow?.enabled, config)) {
    throw new Error('Fresh same-principal re-pair requires recovery-key escrow to be enabled');
  }
  if (config.multiMachine?.recoveryKeyEscrow?.dryRun !== false) {
    throw new Error('Fresh same-principal re-pair is unavailable while recovery-key escrow is in dry-run');
  }
  const recoveryMod = await import('../core/MachineRecoveryKey.js');
  const secrets = new SecretStore({ stateDir: config.stateDir, forceFileKey: config.secrets?.forceFileKey });
  const recovery = new recoveryMod.MachineRecoveryKey(secrets);
  const current = mgr.loadIdentity();
  if (!current.recoveryPublicKey) throw new Error('Fresh same-principal re-pair requires an established recovery root');
  const material = recovery.rotate(current.machineId, current.recoveryEpoch ?? 0, current.recoveryPublicKey);
  if (!material) throw new Error('Fresh same-principal re-pair requires an OS-keychain-backed secret store');
  recovery.rememberIdentity(mgr.prepareFreshPairingIdentity(material));
}

/**
 * Claim the fenced lease for THIS machine in the local registry.
 *
 * `instar wakeup` (force path and the no-awake-machine path) used to only flip
 * the LOCAL registry role — but the lease, not the role, is the authority, and
 * the server's reconcileRoleToLease() OVERRIDES role back to match the lease on
 * startup. So a role-only flip was silently undone and never reached the peer
 * (verified live on a real two-machine mesh, 2026-05-28). Here we build a real
 * signed +1-epoch acquisition (the same record GitLeaseStore writes) and persist it
 * into the local registry with the holder's freshness fields. The server shares
 * it with the peer when it runs; this function makes no git commit or push.
 */
export async function claimLeaseForSelf(
  mgr: MachineIdentityManager,
  machineId: string,
  signingKeyPem: string,
  config: { stateDir: string; projectDir: string; multiMachine?: unknown },
): Promise<void> {
  const { sign, verify } = await import('../core/MachineIdentity.js');
  const { FencedLease } = await import('../core/FencedLease.js');
  const { assertSeamlessnessInvariants } = await import('../core/seamlessnessConfig.js');

  const seamless = assertSeamlessnessInvariants(config.multiMachine as never);
  const crypto = {
    selfMachineId: machineId,
    sign: (canonical: string) => sign(canonical, signingKeyPem),
    verify: (canonical: string, signature: string, holder: string) => {
      const pub = mgr.getSigningPublicKeyPem(holder);
      if (!pub) return false;
      try { return verify(canonical, signature, pub); } catch { return false; }
    },
  };
  const fenced = new FencedLease(crypto, {
    leaseTtlMs: seamless.leaseTtlMs,
    failoverThresholdMs: seamless.failoverThresholdMs,
  });

  const registry = mgr.loadRegistry();
  const candidate = fenced.buildAcquisition(registry.lease ?? null, Date.now(), (registry.lease?.nonce ?? 0) + 1);
  registry.lease = candidate;
  const entry = registry.machines[machineId];
  if (entry) {
    entry.syncSequence = (entry.syncSequence ?? 0) + 1;
    entry.authoredUnderEpoch = candidate.epoch;
  }
  mgr.saveRegistry(registry);

  // The claim is saved locally only. Sharing it is the server's job: when this
  // machine's server runs, its own lease and sync paths carry the higher epoch
  // to the peer (git compare-and-swap, or the network lease transport), with
  // their pull-first conflict handling. The hand-rolled commit + push that used
  // to sit here never ran (SafeGitExecutor.run misrouted its pre-verb `-c`), and
  // a CLI commit on a standby's stale base would conflict at the next sync, so
  // it was removed rather than switched on (EVO-029,
  // docs/specs/safe-git-read-surface-hardening.md).
}

// ── instar machines ──────────────────────────────────────────────

interface MachinesOptions {
  dir?: string;
}

export async function listMachines(options: MachinesOptions): Promise<void> {
  let config;
  try {
    config = loadConfig(options.dir);
  } catch {
    console.log(pc.red('Not initialized. Run `instar init` first.'));
    process.exit(1);
  }

  const mgr = new MachineIdentityManager(config.stateDir);

  if (!mgr.hasIdentity()) {
    console.log(pc.yellow('No machine identity found. Run `instar init` to generate one.'));
    process.exit(1);
  }

  const registry = mgr.loadRegistry();
  const localIdentity = mgr.loadIdentity();
  const machines = Object.entries(registry.machines);

  if (machines.length === 0) {
    console.log(pc.dim('No machines registered.'));
    return;
  }

  console.log(pc.bold(`\n  Machines for ${pc.cyan(config.projectName)}\n`));

  for (const [machineId, entry] of machines) {
    const isLocal = machineId === localIdentity.machineId;
    const roleIcon = entry.role === 'awake' ? pc.green('▶') : pc.dim('○');
    const statusIcon = isRegistryEntryActive(entry) ? '' : entry.heldFor ? pc.yellow(' [waits for your answer]') : pc.red(' [revoked]');
    const localTag = isLocal ? pc.cyan(' (this machine)') : '';

    console.log(`  ${roleIcon} ${pc.bold(entry.name)}${localTag}${statusIcon}`);
    console.log(`    ID:     ${pc.dim(machineId.slice(0, 12) + '...')}`);
    console.log(`    Role:   ${entry.role}`);
    console.log(`    Status: ${entry.status}`);
    console.log(`    Paired: ${entry.pairedAt}`);
    console.log(`    Seen:   ${entry.lastSeen}`);

    if (entry.revokedAt) {
      console.log(`    Revoked: ${entry.revokedAt} by ${entry.revokedBy}`);
      if (entry.revokeReason) {
        console.log(`    Reason:  ${entry.revokeReason}`);
      }
    }

    console.log();
  }
}

// ── instar machines remove ───────────────────────────────────────

interface RemoveMachineOptions {
  dir?: string;
}

export async function removeMachine(nameOrId: string, options: RemoveMachineOptions): Promise<void> {
  let config;
  try {
    config = loadConfig(options.dir);
  } catch {
    console.log(pc.red('Not initialized. Run `instar init` first.'));
    process.exit(1);
  }

  const mgr = new MachineIdentityManager(config.stateDir);
  const localIdentity = mgr.loadIdentity();
  const registry = mgr.loadRegistry();

  // Find the machine by name or ID prefix
  const match = Object.entries(registry.machines).find(([id, entry]) =>
    entry.name === nameOrId || id.startsWith(nameOrId)
  );

  if (!match) {
    console.log(pc.red(`Machine not found: ${nameOrId}`));
    console.log('Run `instar machines` to see available machines.');
    process.exit(1);
  }

  const [machineId, entry] = match;

  if (machineId === localIdentity.machineId) {
    console.log(pc.red("Can't remove yourself. Use `instar leave` to self-remove."));
    process.exit(1);
  }

  if (entry.status === 'revoked') {
    console.log(pc.yellow(`Machine "${entry.name}" is already revoked.`));
    return;
  }

  mgr.revokeMachine(machineId, localIdentity.machineId, 'Removed via CLI');

  console.log(pc.green(`Machine "${entry.name}" has been revoked.`));
  console.log(pc.dim('Secrets should be rotated. The revoked machine can no longer authenticate to the mesh with its machine key.'));
  // a2a-single-agent-identity §1.4: true of the MACHINE key, false of the AGENT key — say so.
  console.log(pc.yellow(`${entry.name} is revoked for the mesh but still holds a copy of the agent identity and can sign as ${config.projectName} until the identity is rotated fleet-wide.`));
  const waiting = mgr.waitingMachines().filter((machine) => machine.held && machine.removed.machineId === machineId);
  if (waiting.length > 0) {
    console.log(pc.yellow(`These machines were only known here through "${entry.name}", so they are paused now. Nothing of them was deleted:`));
    for (const machine of waiting) console.log(`  ${machine.entry.name} (${machine.machineId}), since ${machine.entry.pairedAt}`);
    console.log('The owner answers Keep or Remove for each on the Machines page of the dashboard.');
  }
}

// ── instar whoami ────────────────────────────────────────────────

interface WhoamiOptions {
  dir?: string;
}

export async function whoami(options: WhoamiOptions): Promise<void> {
  let config;
  try {
    config = loadConfig(options.dir);
  } catch {
    console.log(pc.red('Not initialized. Run `instar init` first.'));
    process.exit(1);
  }

  const mgr = new MachineIdentityManager(config.stateDir);

  if (!mgr.hasIdentity()) {
    console.log(pc.yellow('No machine identity found. Run `instar init` to generate one.'));
    process.exit(1);
  }

  const identity = mgr.loadIdentity();
  const registry = mgr.loadRegistry();
  const entry = registry.machines[identity.machineId];

  console.log(pc.bold(`\n  ${pc.cyan(config.projectName)} — This Machine\n`));
  console.log(`  Name:         ${pc.bold(identity.name)}`);
  console.log(`  Machine ID:   ${pc.dim(identity.machineId)}`);
  console.log(`  Platform:     ${identity.platform}`);
  console.log(`  Created:      ${identity.createdAt}`);
  console.log(`  Capabilities: ${identity.capabilities.join(', ')}`);

  if (entry) {
    const roleColor = entry.role === 'awake' ? pc.green : pc.dim;
    console.log(`  Role:         ${roleColor(entry.role)}`);
    console.log(`  Status:       ${entry.status}`);
    console.log(`  Last Seen:    ${entry.lastSeen}`);
  }

  console.log(`  Fingerprint:  ${pc.dim(identity.signingPublicKey.slice(0, 16) + '...')}`);
  console.log();
}

/**
 * Exported for tests. Whether this agent's server keeps the lease in git, by the
 * same facts its boot choice reads: git backup on, a `.git`, a home that is not
 * an instar source tree (GitSyncManager refuses one), and a registry that is not
 * git-ignored. Only then does the server share a lease claimed in registry.json.
 */
export function leaseKeptInGit(projectDir: string, gitBackupEnabled: boolean, registryAbsPath: string, mediumCheckEnabled?: boolean): boolean {
  if (!gitBackupEnabled || !fs.existsSync(path.join(projectDir, '.git'))) return false;
  if (isInstarSourceTree(projectDir)) return false;
  return selectLeaseMedium({ projectDir, registryAbsPath, hasGitSyncManager: true, mediumCheckEnabled }).medium !== 'local';
}

/**
 * Exported for tests. True when this machine's server only observes the lease and
 * never acquires or renews it, by the same rule as
 * MultiMachineCoordinator.resolvedLeaseRole: an explicit
 * `leaseSelfHeal.leaseRole`, else `telegramPolling === false`.
 */
export function leaseObserveOnly(multiMachine: unknown): boolean {
  const mm = (multiMachine ?? {}) as { telegramPolling?: unknown; leaseSelfHeal?: { leaseRole?: unknown } };
  const explicit = mm.leaseSelfHeal?.leaseRole;
  if (explicit === 'active' || explicit === 'observe-only' || explicit === 'deferential') return explicit === 'observe-only';
  return mm.telegramPolling === false;
}

/** What happens to a forced claim next, as far as configuration can tell. */
export type ForceClaimOutlook = 'git' | 'not-git' | 'observe-only' | 'unknown';

/** The plain line `instar wakeup --force` prints after claiming the lease. Exported for tests. */
export function forceClaimLine(outlook: ForceClaimOutlook): string {
  switch (outlook) {
    case 'git':
      return 'Lease claimed on this machine. It is expected to be shared through git when the server here next starts and syncs; until then the other machine has not been told.';
    case 'observe-only':
      return 'Lease claimed in this machine\'s registry, but this machine is set to only observe the lease, so its server will not hold or renew this claim and the other machine is not told. While the other machine is reachable, run `instar wakeup` without --force to hand over.';
    case 'unknown':
      return 'Lease claimed in this machine\'s registry. Could not tell whether this agent keeps its lease in git, so the other machine may not be told. While the other machine is reachable, run `instar wakeup` without --force to hand over.';
    default:
      return 'Lease claimed in this machine\'s registry only. This agent does not keep its lease in git, so the other machine is not told and the server here will not take over from this claim. While the other machine is reachable, run `instar wakeup` without --force to hand over.';
  }
}

/** Exported for tests. True only where the lease would use git and has nowhere to push. */
export function noRemoteTakeoverApplies(projectDir: string, gitBackupEnabled: boolean, registryAbsPath: string, mediumCheckEnabled?: boolean): boolean {
  if (!gitBackupEnabled || !fs.existsSync(path.join(projectDir, '.git'))) return false;
  if (selectLeaseMedium({ projectDir, registryAbsPath, hasGitSyncManager: true, mediumCheckEnabled }).medium === 'local') return false;
  return gitLeaseHasNoRemote(projectDir) === true;
}

function pairingWouldActivate(config: ReturnType<typeof loadConfig>): boolean {
  const mgr = new MachineIdentityManager(config.stateDir);
  const selfId = mgr.hasIdentity() ? mgr.loadIdentity().machineId : '';
  return decideInviterPairActivation({
    stateDir: config.stateDir,
    otherMachineIds: Object.keys(mgr.loadRegistry().machines ?? {}).filter((id) => id !== selfId),
    joinerMachineId: '',
  })?.activate === true;
}

/**
 * Exported for tests. Read from disk, not the loaded config: pairing writes the switch after
 * this process loaded its config, and the note must not call a working takeover broken.
 */
export function takeoverSwitchOnDisk(stateDir: string): boolean {
  try {
    const heal = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'))?.multiMachine?.leaseSelfHeal;
    return heal?.soloCaptainHold?.enabled === true && !heal?.preferredAwakeMachineId;
  } catch {
    return false; // @silent-fallback-ok: an unreadable config keeps the older, more cautious note
  }
}

async function ownLastingEndpoints(config: ReturnType<typeof loadConfig>): Promise<MeshEndpoint[]> {
  try {
    const { computeOwnLastingEndpoints } = await import('../core/MeshUrlAdvertiser.js');
    return await computeOwnLastingEndpoints(config);
  } catch (err) {
    console.warn('[pair] could not work out this machine\'s addresses:', err);
    return []; // @silent-fallback-ok: reported to the owner by the no-lasting-connection note.
  }
}

function printNoRemoteTakeoverNote(config: ReturnType<typeof loadConfig>): void {
  if (takeoverSwitchOnDisk(config.stateDir)) return;
  // A first pairing writes the switch, so this note would be false for the pair it is about to make.
  if (pairingWouldActivate(config)) return;
  const registryPath = path.join(config.stateDir, 'machines', 'registry.json');
  if (!noRemoteTakeoverApplies(config.projectDir, config.gitBackup?.enabled !== false, registryPath, config.multiMachine?.leaseFlapFix?.mediumCheck)) return;
  console.log(pc.yellow('  Note: automatic takeover does not work yet on a pair with no git remote.'));
  console.log(pc.dim('  If the other machine dies, this one will not step in. Adding a git remote avoids this.'));
  console.log();
}

// ── instar pair ──────────────────────────────────────────────────

interface PairOptions {
  dir?: string;
  qr?: boolean;
  /** Full id of the old machine the new one replaces. */
  replaces?: string;
}

/** How long ago a machine was last seen, in words; a recent one is probably running. */
function lastSeenWords(lastSeen: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(lastSeen)) / 60_000);
  if (!Number.isFinite(minutes)) return 'never seen';
  if (minutes < 10) return 'this one is running now';
  if (minutes < 120) return `last seen ${minutes} minutes ago`;
  return minutes < 2880 ? `last seen ${Math.floor(minutes / 60)} hours ago` : `last seen ${Math.floor(minutes / 1440)} days ago`;
}

/** Why `id` cannot be the machine a new one replaces, or null when it can. Only a full id names one. */
function replacesRefusal(mgr: MachineIdentityManager, id: string): string | null {
  if (id === mgr.loadIdentity().machineId) return 'That is this machine itself. Pair from the machine that stays.';
  const { machines } = mgr.loadRegistry();
  const entry = Object.hasOwn(machines, id) ? machines[id] : undefined;
  if (!entry) return `No machine has the id "${id}". Use the full id from \`instar machines\`, not a name.`;
  return isRegistryEntryActive(entry) ? null : `"${entry.name}" is already removed, so there is nothing to replace.`;
}

/** Asks whether the new machine replaces an old one, or says what the answer given with this code does. */
function printReplacementQuestion(mgr: MachineIdentityManager, leader: Awaited<ReturnType<typeof resolveAwakeMachine>>, replaces?: string): void {
  const own = mgr.loadIdentity().machineId;
  const others = mgr.getActiveMachines().filter(({ machineId }) => machineId !== own);
  if (others.length === 0) return;
  const words = ({ machineId, entry }: (typeof others)[number]): string =>
    `${entry.name} (${machineId}), ${machineId === leader?.machineId ? 'this one leads now' : lastSeenWords(entry.lastSeen)}`;
  console.log();
  const old = others.find(({ machineId }) => machineId === replaces);
  if (old) {
    console.log(pc.yellow(`  The new machine replaces ${words(old)}.`));
    console.log('  The old one is removed here as soon as the new one has joined.');
  } else {
    console.log('  Does the new machine replace one of these? Ask the owner. Nothing is removed unless you say so:');
    for (const machine of others) console.log(`    ${words(machine)}`);
    console.log(`  If it does, run this instead: ${pc.cyan('instar pair --replaces <full id>')}`);
  }
  if (leader?.machineId === own) {
    console.log('  This machine leads, so the others follow when they next hear from it. One on an earlier version, or one that paired with the old one again, keeps it.');
  } else {
    console.log(leader
      ? `  This machine does not lead, so an old machine would be removed here only. To have the others follow, pair from ${leader.entry.name}.`
      : '  Which machine leads is not known right now, so an old machine would be removed here only. To have the others follow, pair from the machine that leads while its server runs.');
  }
}

export async function startPairing(options: PairOptions): Promise<void> {
  let config;
  try {
    config = loadConfig(options.dir);
  } catch {
    console.log(pc.red('Not initialized. Run `instar init` first.'));
    process.exit(1);
  }

  if (standInEverUsed(config.stateDir)) {
    console.log(pc.red('This is a throwaway test agent that used a stand-in owner chat, so it is never paired with another machine.'));
    process.exit(1);
  }
  const mgr = new MachineIdentityManager(config.stateDir);

  if (!mgr.hasIdentity()) {
    console.log(pc.red('No machine identity. Run `instar init` first.'));
    process.exit(1);
  }

  if (options.replaces) {
    const refusal = replacesRefusal(mgr, options.replaces);
    if (refusal) {
      console.log(pc.red(refusal));
      process.exit(1);
    }
  }
  // One reading of who leads, from the running server only (unknown = nobody), for what is said below and for what then happens.
  const leader = mgr.getActiveMachines().length > 1 ? await resolveAwakeMachine(mgr, config.port, fetch, config.authToken, true) : null;
  const replaces = options.replaces ? {
    machineId: options.replaces,
    signingPublicKey: mgr.loadRemoteIdentity(options.replaces)?.signingPublicKey ?? '',
    at: new Date().toISOString(),
    passOn: leader?.machineId === mgr.loadIdentity().machineId,
  } : undefined;

  await establishPairingRecoveryRoot(config, mgr);

  const { generatePairingCode, createPairingSession } = await import('../core/PairingProtocol.js');
  const { migrateSecrets } = await import('../core/SecretMigrator.js');
  const { PairingSessionStore } = await import('../core/PairingSessionStore.js');

  // Migrate secrets from config.json before pairing (ensures they're in the encrypted store)
  const configPath = path.join(config.stateDir, 'config.json');
  const migration = migrateSecrets(configPath, config.stateDir);
  if (migration.extracted > 0) {
    console.log(pc.green(`  Migrated ${migration.extracted} secret(s) to encrypted store.`));
  }

  const pairingCode = generatePairingCode();
  // Give the operator a usable window to run `instar join` on the other machine.
  const pairingSession = createPairingSession({ code: pairingCode, expiryMs: 10 * 60 * 1000, replaces });
  // Persist the session so the RUNNING server's /api/pair can validate the code
  // non-interactively (code-authenticated pool join — no human SAS step). Without
  // this the session was created into an unused variable and discarded, leaving
  // /api/pair unable to validate anything (the interactive-SAS-only gap).
  new PairingSessionStore(config.stateDir).save(pairingSession);

  console.log(pc.bold(`\n  Pairing Code for ${pc.cyan(config.projectName)}\n`));
  console.log(`  ${pc.bold(pc.yellow(pairingCode))}`);
  console.log();

  // Check if tunnel is available
  let tunnelUrl = '';
  try {
    const resp = await fetch(`http://localhost:${config.port}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (resp.ok) {
      // Try to get tunnel URL from server
      try {
        const health = await resp.json() as { tunnelUrl?: string };
        tunnelUrl = health.tunnelUrl || '';
      } catch { /* no tunnel URL in health response */ }
    }
  } catch { /* server not running */ }

  if (tunnelUrl) {
    console.log(`  On the new machine, run:`);
    console.log(`  ${pc.cyan(`instar join ${tunnelUrl} --code ${pairingCode}`)}`);
  } else {
    console.log(`  On the new machine, clone the repo and run:`);
    console.log(`  ${pc.cyan(`instar join <repo-url> --code ${pairingCode}`)}`);
    console.log();
    console.log(pc.dim('  Or start the server with a tunnel and re-run this command.'));
  }

  printReplacementQuestion(mgr, leader, options.replaces);

  console.log();
  printNoRemoteTakeoverNote(config);
  console.log(pc.dim('  This code expires in 10 minutes.'));
  console.log();
}

/** A plain-http join to anything but this machine (SEC-072): worth a warning, never a refusal. */
export function isPlainHttpRemote(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:') return false;
    const h = u.hostname.replace(/^\[|\]$/g, '');
    if (h === 'localhost' || h.endsWith('.localhost') || h === '::1' || /^127\./.test(h)) return false;
    // Tailscale encrypts the link itself (100.64.0.0/10, MagicDNS *.ts.net).
    const m = /^100\.(\d+)\./.exec(h);
    if ((m && Number(m[1]) >= 64 && Number(m[1]) <= 127) || h.endsWith('.ts.net')) return false;
    return true;
  } catch {
    return false; // @silent-fallback-ok — not a URL: the fetch below reports it
  }
}

// ── instar join ─────────────────────────────────────────────────

interface JoinOptions {
  dir?: string;
  code?: string;
  name?: string;
  port?: number;
  /**
   * The agent fingerprint from the operator's pairing artefact
   * (agent-identity-continuity-on-expansion §1). When supplied, the joiner pins it and
   * refuses any identity that does not hash to it — the check that stops a hostile
   * listener returning a fabricated identity. Optional, and its absence is a weaker
   * posture rather than an error.
   */
  agentFingerprint?: string;
}

/**
 * Build a complete machine-local config.json for a freshly-joined home.
 *
 * config.json is gitignored (authToken + dashboardPin), so a cloned mesh repo
 * never carries it — `join` must scaffold one or the standby boots with NO
 * authToken (unauthenticated API) on loadConfig defaults. Pure + exported so
 * the scaffold logic is unit-testable independent of the git/identity I/O.
 */
export function buildJoinedConfig(
  loaded: { projectName?: string; projectDir?: string; port?: number; sessions?: { tmuxPath?: string; claudePath?: string; maxSessions?: number } },
  portOption: number | undefined,
  authToken: string,
): Record<string, unknown> {
  const port = portOption ?? loaded.port ?? 4040;
  return {
    projectName: loaded.projectName,
    projectDir: loaded.projectDir,
    port,
    agentType: 'standalone',
    sessions: {
      tmuxPath: loaded.sessions?.tmuxPath,
      claudePath: loaded.sessions?.claudePath,
      maxSessions: loaded.sessions?.maxSessions ?? 10,
      protectedSessions: [`${loaded.projectName}-server`],
    },
    scheduler: { enabled: true, maxParallelJobs: 2 },
    messaging: [],
    monitoring: { quotaTracking: true, memoryMonitoring: true, healthCheckIntervalMs: 30000 },
    authToken,
  };
}

export async function joinMesh(repoUrl: string, options: JoinOptions): Promise<void> {
  if (!options.code) {
    console.log(pc.red('Missing pairing code. Usage: instar join <url> --code <code>'));
    process.exit(1);
  }

  // Basic format check: WORD-WORD-NNNN
  if (!/^[A-Z]+-[A-Z]+-\d{4}$/i.test(options.code)) {
    console.log(pc.red('Invalid pairing code format. Expected: WORD-WORD-NNNN'));
    process.exit(1);
  }

  console.log(pc.bold('\n  Joining mesh...\n'));

  // Step 1: Clone the repo if it looks like a git URL.
  // resolveJoinDir honors --dir (incl. for git URLs — the §1.3 fix); without
  // --dir it falls back to the historical <cwd>/<repoName> for git URLs.
  const projectDir = resolveJoinDir(repoUrl, options);
  if (standInEverUsed(path.join(projectDir, '.instar'))) {
    console.log(pc.red('This is a throwaway test agent that used a stand-in owner chat, so it is never paired with another machine.'));
    process.exit(1);
  }
  const isGitUrl = repoUrl.includes('github.com') || repoUrl.includes('.git') || repoUrl.startsWith('git@');

  if (isGitUrl) {
    if (fs.existsSync(projectDir)) {
      console.log(pc.yellow(`  Directory ${projectDir} already exists. Using existing repo.`));
    } else {
      console.log(`  Cloning repository...`);
      try {
        const { execFileSync } = await import('child_process');
        execFileSync('git', ['clone', repoUrl, projectDir], { stdio: 'inherit', timeout: 60_000 });
        console.log(pc.green('  Cloned.'));
      } catch (err) {
        console.log(pc.red(`  Failed to clone: ${redactUrlsInText(err instanceof Error ? err.message : String(err))}`));
        process.exit(1);
      }
    }
  }

  // Step 2: Load config from the cloned/existing project
  let config;
  try {
    config = loadConfig(projectDir);
  } catch (err) {
    console.log(pc.red(`Not an instar project: ${err instanceof Error ? err.message : String(err)}`));
    process.exit(1);
  }

  // Step 2b: scaffold a machine-local config.json if the joined home lacks one.
  // config.json is gitignored (it holds the authToken + dashboardPin), so a
  // freshly-cloned mesh repo never carries it — which left the joined standby
  // with NO authToken (unauthenticated API) and only loadConfig defaults
  // (verified live on a real two-machine mesh, 2026-05-28). Generate a complete
  // machine-local config so the standby boots healthy and authenticated. Shared
  // state (jobs, topics) still syncs via the repo; only per-machine secrets and
  // the port live in config.json.
  const configFilePath = path.join(config.stateDir, 'config.json');
  if (!fs.existsSync(configFilePath)) {
    // A --dir that does not exist yet (joining by URL, not clone) has no state folder
    // (tests/unit/join-missing-dir.test.ts).
    fs.mkdirSync(config.stateDir, { recursive: true });
    const { randomUUID } = await import('node:crypto');
    const scaffolded = buildJoinedConfig(config, options.port, randomUUID());
    fs.writeFileSync(configFilePath, JSON.stringify(scaffolded, null, 2));
    console.log(pc.green(`  Scaffolded machine-local config.json (port ${scaffolded.port}, fresh auth token).`));
    config = loadConfig(projectDir); // reload so downstream steps see the persisted config
  } else if (options.port != null) {
    // Honor an explicit --port on an existing config (e.g. re-join on a new port).
    try {
      const existing = JSON.parse(fs.readFileSync(configFilePath, 'utf-8'));
      existing.port = options.port;
      fs.writeFileSync(configFilePath, JSON.stringify(existing, null, 2));
      config = loadConfig(projectDir);
      console.log(pc.dim(`  Set port ${options.port} on existing config.json.`));
    } catch {
      // @silent-fallback-ok — port override is best-effort.
    }
  }

  const mgr = new MachineIdentityManager(config.stateDir);

  // Step 3: Generate identity for this machine.
  //
  // Use the canonical MachineIdentityManager.generateIdentity() rather than
  // hand-writing the keys — the hand-rolled path wrote `signing-private.pem` /
  // `encryption-private.pem`, but EVERY reader (loadSigningKey, leaseCrypto,
  // configureCommitSigning) expects the canonical `signing-key.pem` /
  // `encryption-key.pem`. The mismatch left joined machines unable to load
  // their own signing key — breaking lease signing on the standby and (where
  // the name happened to line up) enabling broken commit-signing. Verified live
  // on a real two-machine mesh, 2026-05-28. generateIdentity writes the
  // canonical filenames, the identity, and self-registers as standby.
  if (mgr.hasIdentity() && !hasLocalSigningKey(mgr) && !(await recoversOwnKeys(config, mgr))) {
    // An identity file whose private signing key is absent AND which this
    // machine's keychain cannot rebuild was not made here: it came with a
    // copied or cloned agent home. Using it would make this machine claim
    // another machine's id (ACT-1302). A genuine identity that lost only its
    // key files is rebuilt by recoversOwnKeys and keeps its id.
    setAsideCopiedIdentity(mgr, 'its private signing key is not on this machine');
    const identity = await mgr.generateIdentity({ name: options.name, role: 'standby', force: true });
    console.log(pc.green(`  Identity created: ${identity.name} (${identity.machineId.slice(0, 12)}...)`));
  } else if (mgr.hasIdentity()) {
    console.log(pc.yellow('  This machine already has an identity. Using existing.'));
  } else {
    const identity = await mgr.generateIdentity({ name: options.name, role: 'standby' });
    console.log(pc.green(`  Identity created: ${identity.name} (${identity.machineId.slice(0, 12)}...)`));
  }
  await establishPairingRecoveryRoot(config, mgr);

  // Step 4: Contact the awake machine's pairing endpoint (if URL is a tunnel)
  const isTunnelUrl = repoUrl.startsWith('http://') || repoUrl.startsWith('https://');
  // SEC-072: set when the agent-identity handover did not verify. Nothing from that reply is
  // saved (no peer registration, no pairing keys, no Telegram handover) and the join stops.
  let identityHandoverFailed = false;
  if (isTunnelUrl) {
    if (isPlainHttpRemote(repoUrl)) {
      console.log(pc.yellow('  This address uses plain http, so the pairing code and the reply travel unencrypted. Use the https address if the other machine has one.'));
    }
    console.log(`  Contacting ${redactUrl(repoUrl)}...`);
    try {
      let identity = mgr.loadIdentity();
      // Advertise our own reachable URL (if we already have one — a named tunnel
      // is known at config time; a quick tunnel is only known after our server
      // starts, so this may be null and the awake machine learns it later via the
      // heartbeat URL field instead).
      const { resolveAdvertisedMeshUrl } = await import('../core/MeshUrlAdvertiser.js');
      const advertisedUrl = resolveAdvertisedMeshUrl(config.tunnel);
      const ownLasting = await ownLastingEndpoints(config);
      const sendPairingRequest = () => fetch(`${repoUrl}/api/pair`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pairingCode: options.code,
            // identity-security piece 2c §4: the inviter refuses a joiner below the minimum build after enrolment.
            instarVersion: getInstarVersion(),
            machineIdentity: identity,
            ephemeralPublicKey: identity.encryptionPublicKey,
            teamEnforcement: TEAM_ENFORCEMENT_VERSION,
            ...(advertisedUrl ? { advertisedUrl } : {}),
            ...(ownLasting.length > 0 ? { endpoints: ownLasting } : {}),
          }),
          signal: AbortSignal.timeout(10_000),
        });
      let resp = await sendPairingRequest();

      if (resp.status === 409) {
        const refusal = await resp.clone().json().catch(() => ({})) as { error?: string };
        if (refusal.error === 'joiner-identity-is-inviter') {
          // The inviter recognised its own id: this home's identity file is a copy.
          setAsideCopiedIdentity(mgr, 'the machine being joined reports it as its own');
          await mgr.generateIdentity({ name: options.name, role: 'standby', force: true });
          await establishPairingRecoveryRoot(config, mgr);
          identity = mgr.loadIdentity();
          console.log(pc.green(`  Identity created: ${identity.name} (${identity.machineId.slice(0, 12)}...)`));
          resp = await sendPairingRequest();
        } else if (refusal.error === 'fresh-pairing-identity-required') {
          await prepareFreshRevokedPairingIdentity(config, mgr);
          identity = mgr.loadIdentity();
          console.log(pc.yellow('  Revoked prior identity detected — generated fresh signing, encryption, and recovery keys for this pairing code.'));
          resp = await sendPairingRequest();
        }
      }

      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        // A refusal can carry a plain message (e.g. the minimum build this machine needs, identity piece 2c).
        console.log(pc.red(`  Pairing rejected: ${(body as any).message || (body as any).error || resp.statusText}`));
        process.exit(1);
      }

      const result = await resp.json() as {
        machineIdentity?: any;
        endpoints?: unknown;
        agentIdentityEnvelope?: any;
        agentIdentityAbsent?: unknown;
        identityRecoveryBearerToken?: string;
        status?: string;
        replaced?: { name: string; removed: boolean };
      } & InviterPairResponse;

      // The agent's name comes from the machine that holds the agent, not from this folder's
      // name (fb-1e30d109-e50: a folder named otherwise failed the handover below). It is
      // bound now and written to this machine's config only once the handover verifies.
      let adoptedAgentName: string | null = null;
      try {
        const joinedConfig = JSON.parse(fs.readFileSync(configFilePath, 'utf8')) as Record<string, any>;
        const adopt = joinerAgentNameToAdopt(joinedConfig, (result as { agentName?: unknown }).agentName);
        if (adopt && adopt !== config.projectName) adoptedAgentName = adopt;
      } catch (err) {
        console.log(pc.yellow(`  Could not read this machine's config for the agent's name: ${err instanceof Error ? err.message : String(err)}.`));
      }

      // ── Install the AGENT identity carried by the pairing response ──────────────────
      // Spec: docs/specs/agent-identity-continuity-on-expansion.md §1.
      //
      // This must happen BEFORE the server first starts, so the boot finds an identity and
      // never reaches the minting branch. A failure here is LOUD and provisions nothing —
      // the joiner must never fall back to minting, because a silent twin is worse than a
      // join that plainly did not finish (Frontloaded Decision 2).
      const agentIdentityOutcome = installAgentIdentityFromPairing({
        envelope: result.agentIdentityEnvelope,
        stateDir: config.stateDir,
        expected: {
          pairingSessionId: String(options.code),
          joinerMachineId: identity.machineId,
          joinerEncryptionPublicKey: identity.encryptionPublicKey,
          agentName: adoptedAgentName ?? config.projectName,
          expiresAt: '',
        },
        encryptionPrivateKeyPem: (() => {
          try {
            return mgr.loadEncryptionKey();
          } catch {
            // @silent-fallback-ok: reported as `no-encryption-key`, which is a LOUD refusal
            // in the caller — never a fallback to minting.
            return null;
          }
        })(),
        pinnedFingerprint: options.agentFingerprint ?? null,
      });
      if (agentIdentityOutcome.ok && adoptedAgentName) {
        try {
          const joinedConfig = JSON.parse(fs.readFileSync(configFilePath, 'utf8')) as Record<string, any>;
          joinedConfig.projectName = adoptedAgentName;
          fs.writeFileSync(configFilePath, `${JSON.stringify(joinedConfig, null, 2)}\n`, { mode: 0o600 });
          config = loadConfig(projectDir);
          console.log(pc.dim(`  Agent name: ${adoptedAgentName} (from the machine you paired with).`));
        } catch (err) {
          console.log(pc.yellow(`  Could not record the agent's name ${adoptedAgentName}: ${err instanceof Error ? err.message : String(err)}.`));
        }
      }
      if (agentIdentityOutcome.ok) {
        // SEC-072: these two fields sit outside the sealed identity envelope, so they are saved
        // only once the envelope has verified. A join that fails the handover keeps neither.
        // The ordinary authToken is intentionally machine-local. Recovery routes
        // use a distinct agent-wide bearer conveyed only inside this
        // code-authenticated pairing response, so peers with different local API
        // tokens can still perform the recovery protocol.
        // identity-security piece 3a §2: pin the inviting machine's owner-record genesis at once.
        const ownerRecordGenesis = (result as { ownerRecordGenesis?: unknown }).ownerRecordGenesis;
        if (typeof ownerRecordGenesis === 'string') {
          try {
            pinOwnerRecordGenesisAtJoin(config.stateDir, config.projectName ?? 'agent', ownerRecordGenesis);
          } catch (err) {
            console.log(pc.yellow(`  Could not save the ownership record's start: ${err instanceof Error ? err.message : String(err)}. This computer will learn it from the others.`));
          }
        }
        // The agent's owner introducers travel with its identity (mobile-pairing-introducer §6).
        if (Array.isArray((result as { ownerIntroducers?: unknown }).ownerIntroducers)) {
          try {
            const joinedConfig = JSON.parse(fs.readFileSync(configFilePath, 'utf8')) as Record<string, any>;
            joinedConfig.mobilePairing ??= {};
            if (!Array.isArray(joinedConfig.mobilePairing.ownerIntroducers)) {
              joinedConfig.mobilePairing.ownerIntroducers = (result as { ownerIntroducers: Array<{ name: string; publicKey: string }> }).ownerIntroducers
                .filter((e) => e && typeof e.name === 'string' && typeof e.publicKey === 'string').slice(0, 8);
              fs.writeFileSync(configFilePath, `${JSON.stringify(joinedConfig, null, 2)}\n`, { mode: 0o600 });
              config = loadConfig(projectDir);
            }
          } catch (err) {
            console.log(pc.yellow(`  Could not copy the owner introducers: ${err instanceof Error ? err.message : String(err)}. Phones can still pair with the code.`));
          }
        }
        if (/^[a-f0-9]{64}$/i.test(result.identityRecoveryBearerToken ?? '')) {
          try {
            const joinedConfig = JSON.parse(fs.readFileSync(configFilePath, 'utf8')) as Record<string, any>;
            joinedConfig.multiMachine ??= {};
            joinedConfig.multiMachine.identityReannounce ??= {};
            joinedConfig.multiMachine.identityReannounce.sharedBearerToken = result.identityRecoveryBearerToken;
            fs.writeFileSync(configFilePath, `${JSON.stringify(joinedConfig, null, 2)}\n`, { mode: 0o600 });
            config = loadConfig(projectDir);
          } catch (err) {
            console.log(pc.yellow(`  Could not save the recovery key: ${err instanceof Error ? err.message : String(err)}. This machine fetches it from its peers after it starts.`));
          }
        }

        console.log(pc.green('  Agent identity received — this machine is the same agent.'));
      } else if (agentIdentityOutcome.reason === 'not-offered') {
        console.log(
          pc.red('  This mesh did not provide an agent identity.') +
            '\n' + describeMissingAgentIdentity(result.agentIdentityAbsent) +
            '\n  NOT minting an identity here: that would silently split the agent in two.',
        );
      } else {
        console.log(
          pc.red(`  Agent identity handover REFUSED: ${agentIdentityOutcome.reason}`) +
            '\n  Nothing was provisioned. Re-pair with a fresh code; if it repeats, the ' +
            'response is not coming from the machine you think it is.',
        );
      }

      if (!agentIdentityOutcome.ok) {
        identityHandoverFailed = true;
      } else {
        // ── Turn sharing on, on this side (docs/specs/session-pool-activation-at-pairing.md) ──
        // Before the server first starts, so the boot finds the keys and the bot token.
        try {
          const joined = applyJoinerPairActivation({
            configPath: configFilePath,
            stateDir: config.stateDir,
            response: result,
            inviterMachineId: result.machineIdentity?.machineId,
            binding: { pairingSessionId: String(options.code), joinerMachineId: identity.machineId },
            encryptionPrivateKeyPem: (() => {
              try {
                return mgr.loadEncryptionKey();
              } catch {
                // @silent-fallback-ok: reported below as `no-key`, and the pair stays dark.
                return null;
              }
            })(),
            now: new Date(),
          });
          if (joined.activated) {
            config = loadConfig(projectDir);
            if (joined.telegram === 'written') {
              try {
                const { installTelegramRelayForJoinedMachine } = await import('./init.js');
                installTelegramRelayForJoinedMachine(config.projectDir, config.stateDir, config.port);
              } catch (err) {
                console.log(pc.red(`  Sessions on this machine cannot answer on Telegram until its next update: the reply script did not install (${err instanceof Error ? err.message : String(err)}).`));
              }
            }
            if (joined.peopleFilled) {
              // A server already running here keeps its old list, and starting the unit does nothing to it.
              console.log(pc.green('  This machine now answers only the people the first machine answers.'));
              try {
                await requestPairActivationRestart(config.stateDir, new Date());
              } catch (err) {
                console.log(pc.yellow(`  Its running server keeps the old list until it next restarts (${err instanceof Error ? err.message : String(err)}).`));
              }
            }
            if (joined.peopleUnchecked) {
              console.log(pc.yellow('  This machine could not check who it should answer on Telegram. Pair it again to retry.'));
            }
            console.log(pc.green('  Sharing is on: new conversations can start on either machine once the pair looks healthy.'));
            if (!['written', 'not-offered', 'kept-existing'].includes(joined.telegram)) {
              console.log(pc.red(`  The Telegram token did not arrive (${joined.telegram}). This machine cannot answer on Telegram.`) +
                '\n  Sharing stays off until you pair this machine again.');
            }
          }
        } catch (err) {
          console.log(pc.red(`  Sharing was not turned on here: ${err instanceof Error ? err.message : String(err)}`));
        }

        if (result.machineIdentity) {
          // Store the remote machine's identity
          mgr.storeRemoteIdentity(result.machineIdentity);
          mgr.registerMachine(result.machineIdentity, 'awake');
          // Record the URL we connected THROUGH as the awake machine's reachable
          // URL, so this (standby) machine can route mesh RPCs back to it without
          // waiting for a registry sync. Cross-machine routing reads lastKnownUrl;
          // the joiner is the one place that authoritatively knows this URL.
          // A quick-tunnel address dies when that machine restarts, which the pairing itself
          // can cause, so keep what else it sent. `lastKnownUrl` stays the tunnel: it is read as one.
          const peerLasting = lastingEndpoints(result.endpoints);
          try {
            mgr.updateMachineUrl(result.machineIdentity.machineId, repoUrl.replace(/\/+$/, ''));
            if (peerLasting.length > 0) {
              mgr.updateMachineEndpoints(
                result.machineIdentity.machineId,
                mergeEndpoints(mgr.getMachineEndpoints(result.machineIdentity.machineId), peerLasting),
              );
            }
          } catch { /* best-effort — entry was just registered above */ }
          new LastingLinkLedger(config.stateDir).forget(result.machineIdentity.machineId);
          if (takeoverSwitchOnDisk(config.stateDir) && (peerLasting.length === 0 || ownLasting.length === 0)) {
            console.log(pc.yellow('  These machines have no lasting connection, so conversations stay on the first one and this one will not take over if it dies.'));
            console.log(pc.yellow('  To fix it, put both on the same network or on Tailscale, then pair them again.'));
          }
          console.log(pc.green(`  Paired with: ${result.machineIdentity.name}`));
          if (result.replaced) {
            console.log(result.replaced.removed
              ? pc.green(`  ${result.replaced.name} was removed on ${result.machineIdentity.name}: this machine replaces it.`)
              : pc.yellow(`  ${result.replaced.name} stays listed on ${result.machineIdentity.name}: it was paired again after the question, or could not be removed.`));
          }
        }
      }
    } catch (err) {
      console.log(pc.red(`  Failed to contact server: ${redactUrlsInText(err instanceof Error ? err.message : String(err))}`));
      console.log(pc.dim('  If the server is not running, clone the repo with git and register manually.'));
    }
  }

  if (identityHandoverFailed) {
    console.log();
    console.log(pc.red('  Join not finished: the agent identity did not check out, so nothing from that reply was saved and this machine was not registered.'));
    console.log('  Check the address, then run the join again with a fresh code from the first machine.');
    process.exit(1);
    return;
  }

  // Step 5: Ensure gitignore protects secrets
  const { ensureGitignore } = await import('../core/MachineIdentity.js');
  ensureGitignore(config.projectDir);

  let autoStarted = false;
  // Step 6: Install auto-start for THIS (the joined) home.
  // Without this, a joined agent has no LaunchAgent/systemd unit — the operator
  // must hand-start it, and worse: a stale `ai.instar.<projectName>` plist left
  // by a prior `instar init` of the same name (at a DIFFERENT home) keeps
  // respawning a server against the wrong directory and fights the joined one
  // for the port + identity (observed live 2026-05-27). The auto-start Label is
  // keyed on projectName, so installing here for the joined projectDir cleanly
  // REPLACES any stale same-name plist — one unit, pointing at the joined home.
  // (Spec MULTI-MACHINE-BOOTSTRAP-ROBUSTNESS Track C — simpler than the drafted
  // pointer-file approach, which was solving a non-problem given Label-keying.)
  try {
    const { installAutoStart } = await import('./setup.js');
    // Mirror server.ts's hasTelegram derivation. A standby still installs its
    // server unit so it's ready to take over; the shipped poll-ownership lease
    // prevents any dual-poll if telegram is configured on both ends.
    const hasTelegram = (config as { messaging?: Array<{ type?: string }> }).messaging?.some(
      (m) => m.type === 'telegram',
    ) ?? false;
    const installed = installAutoStart(config.projectName, config.projectDir, hasTelegram);
    if (installed) {
      autoStarted = true;
      // `instar join` is an explicit install: let the self-heals maintain it.
      const { markAutoStartExplicit } = await import('../core/ThrowawayAgentGuard.js');
      markAutoStartExplicit(config.projectDir);
      console.log(pc.dim(`  Auto-start installed for the joined home (${process.platform === 'darwin' ? 'LaunchAgent' : 'systemd service'}).`));
    }
  } catch (err) {
    // @silent-fallback-ok — auto-start is non-critical; join still succeeds.
    console.log(pc.dim(`  (Auto-start install skipped: ${err instanceof Error ? err.message : String(err)})`));
  }

  console.log();
  console.log(pc.green(pc.bold(`  Joined ${config.projectName} mesh as standby.`)));
  printNoRemoteTakeoverNote(config);
  console.log();
  console.log(`  Next steps:`);
  if (autoStarted) {
    // Auto-start already launched the server under its supervisor. Telling the
    // operator to `instar server start` here produced a second, unsupervised
    // server fighting the first for the port (instar#2122).
    console.log(`  1. The server is already starting under auto-start — do not start another one.`);
  } else {
    console.log(`  1. Start the server: ${pc.cyan('instar server start')}`);
  }
  console.log(`  2. Check health:     ${pc.cyan('instar doctor')}`);
  console.log(`  3. Wake up agent:    ${pc.cyan('instar wakeup')} (when ready)`);
  console.log();
}

// ── instar leave ─────────────────────────────────────────────────

interface LeaveOptions {
  dir?: string;
}

export async function leaveMesh(options: LeaveOptions): Promise<void> {
  let config;
  try {
    config = loadConfig(options.dir);
  } catch {
    console.log(pc.red('Not initialized.'));
    process.exit(1);
  }

  const mgr = new MachineIdentityManager(config.stateDir);

  if (!mgr.hasIdentity()) {
    console.log(pc.yellow('No machine identity found. Nothing to leave.'));
    return;
  }

  const identity = mgr.loadIdentity();
  const registry = mgr.loadRegistry();
  const entry = registry.machines[identity.machineId];

  if (entry?.role === 'awake') {
    console.log(pc.red('This machine is the awake machine. Hand off to another machine first:'));
    console.log(pc.cyan('  On the standby machine, run: instar wakeup'));
    process.exit(1);
  }

  // Revoke self in registry
  if (entry) {
    mgr.revokeMachine(identity.machineId, identity.machineId, 'Self-removal via `instar leave`');
  }

  // De-pair destroys the escrowed recovery private key too. Keeping it would
  // turn a deliberately removed machine into a future bearer of continuity.
  try {
    const recoveryMod = await import('../core/MachineRecoveryKey.js');
    const secrets = new SecretStore({ stateDir: config.stateDir, forceFileKey: config.secrets?.forceFileKey });
    new recoveryMod.MachineRecoveryKey(secrets).destroy(identity.machineId);
  } catch { /* local identity removal still proceeds; revocation is already sticky */ }

  // Remove local identity and keys
  mgr.removeLocalIdentity();

  console.log(pc.green(`This machine has been removed from the ${config.projectName} mesh.`));
  console.log(pc.dim('Local keys have been deleted. Re-pair to rejoin.'));
}

// ── instar wakeup ────────────────────────────────────────────────

interface WakeupOptions {
  dir?: string;
  force?: boolean;
}

/**
 * The machine currently in charge: the live lease holder when this machine's
 * own server answers, else the registry's awake role (which can lag).
 *
 * The read carries the agent's auth token: an unauthenticated /health omits the
 * multiMachine block, so without it the live lease was never seen and the lookup
 * always fell through to the registry (ACT-1306, instar#2122 step 5).
 */
export async function resolveAwakeMachine(
  mgr: MachineIdentityManager,
  port: number,
  fetchFn: typeof fetch = fetch,
  authToken?: string,
  /** Only what the running server says; null instead of the registry's guess. */
  liveOnly = false,
): Promise<{ machineId: string; entry: import('../core/types.js').MachineRegistryEntry } | null> {
  try {
    const resp = await fetchFn(`http://localhost:${port}/health`, {
      signal: AbortSignal.timeout(3000),
      headers: typeof authToken === 'string' && authToken ? { Authorization: `Bearer ${authToken}` } : {},
    });
    if (resp.ok) {
      const health = await resp.json() as { multiMachine?: { syncStatus?: { leaseHolder?: string | null } } };
      const holder = health.multiMachine?.syncStatus?.leaseHolder;
      if (authToken && !health.multiMachine && !liveOnly) {
        // A token was sent but the answer is the anonymous one: the token is
        // stale (e.g. a literal in config.json while the server uses the vault).
        // Say so, rather than silently falling back to the lagging registry.
        console.log('  Live lease lookup was not authorized by the local server (auth token rejected or stale); using the registry instead.');
      }
      if (holder) {
        const entry = mgr.loadRegistry().machines[holder];
        if (entry && entry.status === 'active' && !entry.revokedAt) return { machineId: holder, entry };
      }
    }
  } catch { /* @silent-fallback-ok — no local server; the registry answers below */ }
  return liveOnly ? null : mgr.getAwakeMachine();
}

/**
 * A reachable base URL for `machineId`'s server: every advertised endpoint
 * (tailscale, lan, cloudflare) and the last-known URL are probed with /health;
 * the first that answers wins. Never this machine's own server.
 */
export async function resolveAwakeServerUrl(
  mgr: MachineIdentityManager,
  machineId: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  const entry = mgr.loadRegistry().machines[machineId];
  const candidates = [
    ...(entry?.endpoints ?? []).map((e) => e.url),
    ...(entry?.lastKnownUrl ? [entry.lastKnownUrl] : []),
  ].map((u) => u.replace(/\/+$/, ''));
  for (const url of [...new Set(candidates)]) {
    try {
      const resp = await fetchFn(`${url}/health`, { signal: AbortSignal.timeout(3000) });
      if (resp.ok) return url;
    } catch { /* try the next rope */ }
  }
  return null;
}

export async function wakeup(options: WakeupOptions): Promise<void> {
  let config;
  try {
    config = loadConfig(options.dir);
  } catch {
    console.log(pc.red('Not initialized. Run `instar init` first.'));
    process.exit(1);
  }

  const mgr = new MachineIdentityManager(config.stateDir);

  if (!mgr.hasIdentity()) {
    console.log(pc.red('No machine identity. Run `instar init` first.'));
    process.exit(1);
  }

  const identity = mgr.loadIdentity();
  const registry = mgr.loadRegistry();
  const myEntry = registry.machines[identity.machineId];

  if (myEntry?.role === 'awake') {
    console.log(pc.yellow(`${config.projectName} is already awake on this machine.`));
    return;
  }

  // Find the currently awake machine. The LIVE lease is the authority; the
  // registry's role field can lag (and once held a removed identity — Luna's
  // Studio reported "Current location: mac-studio" while the laptop held the
  // lease, instar#2122). Ask the local server first; fall back to the registry.
  const awake = await resolveAwakeMachine(mgr, config.port, fetch, config.authToken);

  // Signing key for claiming the lease (canonical MachineIdentity name).
  const wakeupSigningKeyPath = path.join(config.stateDir, 'machine', 'signing-key.pem');
  const wakeupSigningKeyPem = fs.existsSync(wakeupSigningKeyPath) ? fs.readFileSync(wakeupSigningKeyPath, 'utf-8') : '';

  if (!awake) {
    // No awake machine — promote ourselves AND claim the lease (the authority).
    console.log(pc.yellow('No awake machine found. Promoting this machine.'));
    mgr.updateRole(identity.machineId, 'awake');
    if (wakeupSigningKeyPem) {
      await claimLeaseForSelf(mgr, identity.machineId, wakeupSigningKeyPem, config);
    }

    // Write initial heartbeat
    const heartbeat = new HeartbeatManager(config.stateDir, identity.machineId);
    heartbeat.writeHeartbeat();

    console.log(pc.green(`${config.projectName} is now awake on ${identity.name}.`));
    console.log(pc.dim('Restart the server to begin processing.'));
    return;
  }

  if (options.force) {
    // Force-promote without contacting the current awake machine. Claim the
    // LEASE (not just the role) at a higher epoch — otherwise the server's
    // reconcileRoleToLease() reverts our role on startup. The claim is saved
    // locally; only a git-kept lease is then shared by the server (EVO-029).
    console.log(pc.yellow(`Force-wakeup: bypassing contact with ${awake.entry.name}.`));
    mgr.updateRole(awake.machineId, 'standby');
    mgr.updateRole(identity.machineId, 'awake');
    if (!wakeupSigningKeyPem) {
      console.log(pc.red('  Missing signing key — cannot claim the lease. Run `instar init` to regenerate.'));
      process.exit(1);
    }
    await claimLeaseForSelf(mgr, identity.machineId, wakeupSigningKeyPem, config);

    const heartbeat = new HeartbeatManager(config.stateDir, identity.machineId);
    heartbeat.writeHeartbeat();

    console.log(pc.green(`${config.projectName} is now awake on ${identity.name} (forced).`));
    const registryPath = path.join(config.stateDir, 'machines', 'registry.json');
    let outlook: ForceClaimOutlook = 'unknown';
    try {
      if (leaseObserveOnly(config.multiMachine)) {
        outlook = 'observe-only';
      } else {
        outlook = leaseKeptInGit(config.projectDir, config.gitBackup?.enabled !== false, registryPath, config.multiMachine?.leaseFlapFix?.mediumCheck)
          ? 'git'
          : 'not-git';
      }
    } catch {
      // @silent-fallback-ok: unknown is printed as unknown (forceClaimLine('unknown')), never as a definite answer.
    }
    console.log(pc.dim(forceClaimLine(outlook)));
    return;
  }

  // Normal handoff: contact the awake machine via tunnel or local
  console.log(`  Current location: ${pc.bold(awake.entry.name)}`);
  console.log('  Contacting for handoff...');

  // The handoff challenge is signed for a RECEIVER machine id, so it must go to
  // the AWAKE machine's server — not to this machine's own server (which used
  // to happen, and answered "Invalid challenge signature" because it computed
  // the message with itself as receiver; instar#2122).
  const serverUrl = await resolveAwakeServerUrl(mgr, awake.machineId);
  if (!serverUrl) {
    console.log(pc.red(`  Can't reach ${awake.entry.name} on any of its known addresses.`));
    console.log(pc.dim(`  The awake machine may be offline. Use --force to take over.`));
    process.exit(1);
  }
  console.log(pc.dim(`  Reaching ${awake.entry.name} at ${redactUrl(serverUrl)}`));

  // Load signing key for challenge-response (canonical MachineIdentity name).
  const signingKeyPath = path.join(config.stateDir, 'machine', 'signing-key.pem');
  if (!fs.existsSync(signingKeyPath)) {
    console.log(pc.red('  Missing signing key. Run `instar init` to regenerate.'));
    process.exit(1);
  }
  const signingKeyPem = fs.readFileSync(signingKeyPath, 'utf-8');
  const { signedMachineFetch, configureMachineAuthRetryRecorder, peerKeyOrEmpty } = await import('../server/machineAuth.js');
  // The CLI's retries go to the same record file as the server's (spec §2.7), so the
  // handoff drill sees this side's refusals and retries too.
  const retryLogPath = path.join(config.projectDir, 'logs', 'machine-auth-retries.jsonl');
  configureMachineAuthRetryRecorder((row) => {
    try { fs.mkdirSync(path.dirname(retryLogPath), { recursive: true }); fs.appendFileSync(retryLogPath, JSON.stringify({ ...row, source: 'cli' }) + '\n'); }
    catch { /* @silent-fallback-ok: the retry record is evidence only; a failed append never changes the handoff */ }
  });
  // The awake machine's key, from the registry this command already read: it verifies a
  // signed sequence refusal so each step is retried once (anti-replay-sender-retry rows 14-15).
  const awakePeer = { machineId: awake.machineId, publicKeyPem: peerKeyOrEmpty(() => mgr.getSigningPublicKeyPem(awake.machineId)) };
  const { sign: signData } = await import('../core/MachineIdentity.js');

  try {
    // Step 1: Get challenge from the awake machine
    const { response: challengeResp } = await signedMachineFetch({
      url: `${serverUrl}/api/handoff/challenge`,
      selfMachineId: identity.machineId, signingKeyPem, expectedPeer: awakePeer,
      build: () => ({ body: {} }), attemptTimeoutMs: 10_000,
    });

    if (!challengeResp.ok) {
      const err = await challengeResp.json().catch(() => ({})) as { error?: string };
      throw new Error(`Challenge failed: ${(err as any).error || challengeResp.statusText}`);
    }

    const { challenge } = await challengeResp.json() as { challenge: string; expiresAt: string };
    console.log('  Challenge received. Signing...');

    // Step 2: Sign the challenge with the structured message the server expects:
    // challenge|sender_machine_id|receiver_machine_id|SHA256(body_without_challenge_fields)
    const crypto = await import('node:crypto');
    const bodyForHash = {}; // Empty — challenge and challengeSignature are excluded by the server
    const bodyHash = crypto.createHash('sha256')
      .update(JSON.stringify(bodyForHash))
      .digest('hex');
    const challengeMessage = `${challenge}|${identity.machineId}|${awake.machineId}|${bodyHash}`;
    const challengeSignature = signData(challengeMessage, signingKeyPem);
    const handoffBody = { challenge, challengeSignature };
    // A refused request never reaches the route, so the challenge is still unspent on the retry.
    const { response: handoffResp } = await signedMachineFetch({
      url: `${serverUrl}/api/handoff/request`,
      selfMachineId: identity.machineId, signingKeyPem, expectedPeer: awakePeer,
      build: () => ({ body: handoffBody }), attemptTimeoutMs: 15_000,
    });

    if (!handoffResp.ok) {
      const err = await handoffResp.json().catch(() => ({})) as { error?: string };
      throw new Error(`Handoff rejected: ${(err as any).error || handoffResp.statusText}`);
    }

    const result = await handoffResp.json() as { status: string; state?: unknown; message?: string };

    if (result.status === 'not-ready') {
      console.log(pc.yellow(`  ${result.message || 'Server not ready for handoff. Try again shortly.'}`));
      process.exit(1);
    }

    // Step 3: Update local registry and heartbeat
    mgr.updateRole(awake.machineId, 'standby');
    mgr.updateRole(identity.machineId, 'awake');

    const heartbeat = new HeartbeatManager(config.stateDir, identity.machineId);
    heartbeat.writeHeartbeat();

    console.log(pc.green(`\n  ${config.projectName} is now awake on ${identity.name}.`));
    console.log(pc.dim(`  ${awake.entry.name} has been demoted to standby.`));
  } catch (err) {
    console.log(pc.red(`  Handoff failed: ${err instanceof Error ? err.message : String(err)}`));
    console.log(pc.dim(`  Use --force to take over without contacting the awake machine.`));
    process.exit(1);
  }
}

// ── instar doctor ────────────────────────────────────────────────

interface DoctorOptions {
  dir?: string;
}

export async function doctor(options: DoctorOptions): Promise<void> {
  let config;
  try {
    config = loadConfig(options.dir);
  } catch {
    console.log(pc.red('Not initialized. Run `instar init` first.'));
    process.exit(1);
  }

  const mgr = new MachineIdentityManager(config.stateDir);
  const checks: Array<{ name: string; status: 'ok' | 'warn' | 'fail'; detail: string }> = [];

  console.log(pc.bold(`\n  ${config.projectName} — Doctor\n`));

  // 1. Machine identity
  if (mgr.hasIdentity()) {
    const identity = mgr.loadIdentity();
    checks.push({ name: 'Machine identity', status: 'ok', detail: `${identity.name} (${identity.machineId.slice(0, 12)}...)` });
  } else {
    checks.push({ name: 'Machine identity', status: 'fail', detail: 'No identity found. Run `instar init`.' });
  }

  // 2. Registry health (registry-role VIEW — may lag; the live lease view below is
  //    authoritative when the server is running — machine-coherence-guard §5b M12).
  let registryAwakeCount: number | null = null;
  try {
    const registry = mgr.loadRegistry();
    const active = Object.entries(registry.machines).filter(([, e]) => isRegistryEntryActive(e));
    const awake = active.filter(([, e]) => e.role === 'awake');
    registryAwakeCount = awake.length;

    if (awake.length === 1) {
      checks.push({ name: 'Registry', status: 'ok', detail: `${active.length} active machine(s), 1 awake (registry view — may lag; start the server for the live view)` });
    } else if (awake.length === 0) {
      checks.push({ name: 'Registry', status: 'warn', detail: `${active.length} active machine(s), none awake in the registry view (may lag). Run \`instar wakeup\` if no live view below.` });
    } else {
      checks.push({ name: 'Registry', status: 'fail', detail: `${awake.length} machines claim awake in the registry view (split-brain?) — confirm against the live lease view below` });
    }
  } catch (e) {
    checks.push({ name: 'Registry', status: 'fail', detail: e instanceof Error ? e.message : String(e) });
  }

  // 3. Heartbeat
  if (mgr.hasIdentity()) {
    const identity = mgr.loadIdentity();
    const hb = new HeartbeatManager(config.stateDir, identity.machineId);
    const check = hb.checkHeartbeat();

    if (check.status === 'healthy') {
      checks.push({ name: 'Heartbeat', status: 'ok', detail: `Healthy (holder: ${check.holder}, age: ${Math.round(check.ageMs / 1000)}s)` });
    } else if (check.status === 'stale') {
      checks.push({ name: 'Heartbeat', status: 'warn', detail: `Stale (age: ${Math.round(check.ageMs / 1000)}s). Is the server running?` });
    } else if (check.status === 'expired') {
      checks.push({ name: 'Heartbeat', status: 'fail', detail: `Expired. The awake machine may be down.` });
    } else if (check.status === 'missing') {
      checks.push({ name: 'Heartbeat', status: 'warn', detail: 'No heartbeat file. Server may not have started yet.' });
    } else {
      checks.push({ name: 'Heartbeat', status: 'fail', detail: `Status: ${check.status}` });
    }
  }

  // 4. Server reachability + the LIVE lease view of "who is awake" (machine-coherence-guard §5b M12).
  try {
    const resp = await fetch(`http://localhost:${config.port}/health`, {
      // Bearer so the authed /health branch (which carries multiMachine.syncStatus)
      // is served — the basic check omits the mesh detail.
      headers: config.authToken ? { Authorization: `Bearer ${config.authToken}` } : {},
      signal: AbortSignal.timeout(3000),
    });
    if (resp.ok) {
      const health = await resp.json() as {
        uptimeHuman?: string;
        multiMachine?: { syncStatus?: { awakeMachineCount?: number | null; awakeMachineCountSource?: string } | null };
      };
      checks.push({ name: 'Server', status: 'ok', detail: `Running (port ${config.port}, up ${health.uptimeHuman || '?'})` });

      // Live lease view: the authoritative "who is awake" answer when the server is up.
      const sync = health.multiMachine?.syncStatus;
      if (sync && sync.awakeMachineCount !== undefined) {
        const liveCount = sync.awakeMachineCount;
        const source = sync.awakeMachineCountSource ?? 'unknown';
        if (liveCount === null) {
          checks.push({ name: 'Live lease view', status: 'warn', detail: `awake count unavailable (source: ${source}) — mesh state could not be read` });
        } else {
          const diverges = registryAwakeCount !== null && registryAwakeCount !== liveCount;
          const detail = diverges
            ? `${liveCount} awake ('${source}'); registry says ${registryAwakeCount} — registry roles may lag`
            : `${liveCount} awake ('${source}')`;
          const status = liveCount > 1 ? 'fail' : liveCount === 1 ? 'ok' : 'warn';
          checks.push({ name: 'Live lease view', status, detail });
        }
      }
    } else {
      checks.push({ name: 'Server', status: 'warn', detail: `Responded with ${resp.status}` });
    }
  } catch {
    checks.push({ name: 'Server', status: 'fail', detail: `Not reachable on port ${config.port}. Run \`instar server start\`.` });
  }

  // 5. Signing key permissions
  if (mgr.hasIdentity()) {
    const keyPath = mgr.signingKeyPath;
    if (fs.existsSync(keyPath)) {
      const stats = fs.statSync(keyPath);
      const mode = (stats.mode & 0o777).toString(8);
      if (mode === '600') {
        checks.push({ name: 'Key permissions', status: 'ok', detail: '0600 (owner-only)' });
      } else {
        checks.push({ name: 'Key permissions', status: 'warn', detail: `0${mode} — should be 0600. Run: chmod 600 ${keyPath}` });
      }
    }
  }

  // 6. Secret Store
  try {
    const secretStore = new SecretStore({
      stateDir: config.stateDir,
      forceFileKey: config.secrets?.forceFileKey,
    });
    if (secretStore.exists) {
      const keychainLabel = secretStore.isKeychainBacked ? 'keychain-backed' : 'file-backed key';
      checks.push({ name: 'Secret store', status: 'ok', detail: `Encrypted (${keychainLabel})` });
    } else {
      checks.push({ name: 'Secret store', status: 'ok', detail: 'No encrypted secrets (single-machine mode)' });
    }
  } catch (e) {
    checks.push({ name: 'Secret store', status: 'fail', detail: e instanceof Error ? e.message : String(e) });
  }

  // 7. Git signing
  try {
    const gitSync = new GitSyncManager({
      projectDir: config.projectDir,
      stateDir: config.stateDir,
      identityManager: mgr,
      securityLog: { append: () => {} } as any,
      machineId: mgr.hasIdentity() ? mgr.loadIdentity().machineId : '',
    });
    if (gitSync.isSigningConfigured()) {
      checks.push({ name: 'Git signing', status: 'ok', detail: 'SSH signing configured' });
    } else {
      checks.push({ name: 'Git signing', status: 'warn', detail: 'Not configured. Run `instar init` with multi-machine.' });
    }
  } catch {
    checks.push({ name: 'Git signing', status: 'warn', detail: 'Could not check git signing status' });
  }

  // 8. Gitignore
  const gitignorePath = path.join(config.projectDir, '.gitignore');
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    const hasKeyIgnore = content.includes('signing-key.pem') || content.includes('signing-private.pem');
    const hasEncIgnore = content.includes('encryption-key.pem') || content.includes('encryption-private.pem');
    const hasSecretsIgnore = content.includes('secrets/') || content.includes('config.secrets.enc');
    if (hasKeyIgnore && hasEncIgnore) {
      const secretsNote = hasSecretsIgnore ? ', secrets gitignored' : '';
      checks.push({ name: 'Gitignore', status: 'ok', detail: `Private keys gitignored${secretsNote}` });
    } else {
      checks.push({ name: 'Gitignore', status: 'fail', detail: 'Private keys NOT gitignored! Run `instar init` to fix.' });
    }
  } else {
    checks.push({ name: 'Gitignore', status: 'warn', detail: 'No .gitignore found' });
  }

  // 9. Self-knowledge tree
  try {
    const tree = new SelfKnowledgeTree({
      projectDir: config.projectDir,
      stateDir: config.stateDir,
      intelligence: null,
    });
    const treeConfig = tree.getConfig();
    if (treeConfig) {
      const validation = tree.validate();
      const auditor = new CoverageAuditor(config.projectDir, config.stateDir);
      const health = auditor.healthSummary();
      const totalNodes = treeConfig.layers.reduce((s: number, l: { children: unknown[] }) => s + l.children.length, 0);

      const parts = [
        `${totalNodes} nodes`,
        validation.coverageScore === null
          ? 'coverage n/a'
          : `${Math.round(validation.coverageScore * 100)}% coverage`,
      ];
      if (health.searchCount > 0) {
        parts.push(health.cacheHitRate === null
          ? 'cache hit n/a'
          : `${Math.round(health.cacheHitRate * 100)}% cache hit`);
        if (health.avgLatencyMs !== null) {
          parts.push(`${Math.round(health.avgLatencyMs)}ms avg`);
        }
        if (health.errorRate !== null && health.errorRate > 0) {
          parts.push(`${(health.errorRate * 100).toFixed(1)}% error rate`);
        }
      } else {
        parts.push('no search samples');
      }

      const hasErrors = validation.errors.length > 0;
      const hasWarnings = validation.warnings.length > 0;
      checks.push({
        name: 'Self-knowledge tree',
        status: hasErrors ? 'fail' : hasWarnings ? 'warn' : 'ok',
        detail: parts.join(', '),
      });

      // Report gaps
      const detectedPlatforms = auditor.detectPlatforms();
      const audit = auditor.audit(treeConfig, validation, detectedPlatforms);
      for (const gap of audit.gaps) {
        checks.push({
          name: 'Tree coverage gap',
          status: gap.severity === 'high' ? 'fail' : 'warn',
          detail: gap.description,
        });
      }
    } else {
      checks.push({ name: 'Self-knowledge tree', status: 'warn', detail: 'No tree found. Will be generated on next update.' });
    }
  } catch (e) {
    checks.push({ name: 'Self-knowledge tree', status: 'warn', detail: e instanceof Error ? e.message : String(e) });
  }

  // 10. Project location — Avoid TCC-Protected Directories (docs/STANDARDS-REGISTRY.md).
  //     On macOS an agent under ~/Documents, ~/Desktop, ~/Downloads or iCloud Drive
  //     can lose its access grant at any moment, taking every agent in the process
  //     tree down at once (2026-10-14). Report only; the doctor never moves anything.
  try {
    const { classifyTccProtectedPath, TCC_MOVE_RUNBOOK } = await import('../core/TccProtectedPathGuard.js');
    const loc = classifyTccProtectedPath(config.projectDir);
    if (loc.platform !== 'darwin') {
      checks.push({ name: 'Project location', status: 'ok', detail: `${loc.realPath} (macOS protected-folder check not applicable on ${loc.platform})` });
    } else if (loc.protected) {
      checks.push({
        name: 'Project location',
        status: 'fail',
        detail: `${loc.realPath} is under ~/${loc.zone} — macOS can withdraw access at any moment and every agent in this process tree dies at once. Move it: ${TCC_MOVE_RUNBOOK}`,
      });
    } else {
      checks.push({ name: 'Project location', status: 'ok', detail: `${loc.realPath} (outside Documents/Desktop/Downloads/iCloud Drive)` });
    }
  } catch (e) {
    checks.push({ name: 'Project location', status: 'warn', detail: `Could not classify: ${e instanceof Error ? e.message : String(e)}` });
  }

  // Print results
  for (const check of checks) {
    const icon = check.status === 'ok' ? pc.green('✓')
      : check.status === 'warn' ? pc.yellow('!')
      : pc.red('✗');
    console.log(`  ${icon} ${pc.bold(check.name)}: ${check.detail}`);
  }

  const failures = checks.filter(c => c.status === 'fail');
  const warnings = checks.filter(c => c.status === 'warn');

  console.log();
  if (failures.length > 0) {
    console.log(pc.red(`  ${failures.length} issue(s) need attention.`));
    process.exit(1);
  } else if (warnings.length > 0) {
    console.log(pc.yellow(`  ${warnings.length} warning(s).`));
  } else {
    console.log(pc.green('  All checks passed.'));
  }
  console.log();
}
