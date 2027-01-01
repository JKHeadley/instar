/**
 * Update Checker — detects, understands, and applies updates intelligently.
 *
 * Part of the Dawn → Agents push layer: when Dawn publishes an update,
 * agents detect it, understand what changed, communicate with their user,
 * and optionally apply it automatically.
 *
 * Flow: detect → understand → communicate → execute → verify → report
 *
 * Uses npm's latest tag with an npm view fallback and
 * GitHub releases API for changelogs.
 */

import { spawn } from 'node:child_process';
import { availableBytes, MIN_FREE_BYTES } from './installDiskSpace.js';
import { runWithDeadline } from './deadlineExec.js';
import { olderBuild, versionAtLeast } from './poolSignedReads.js';
import { belowFence, lastVerifiedFenceAt } from './identityBuildFence.js';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { UpdateInfo, UpdateResult } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import type { MigratorConfig } from './PostUpdateMigrator.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { guardedSwap, readSwapGeneration } from './shadowSwapLock.js';
import { deliveryReadersDiffer } from './deliveryReaderComparison.js';
import { dropOldCachedReleases } from './npmCacheOldReleases.js';
import { realPruneSeams, type ProcessRow } from '../monitoring/diskSteward/pruneCategories.js';
import { withSyncOp } from './InFlightSyncOpMarker.js';
import { isHostRestricted, POLICY_CAPABILITY } from '../threadline/MachineLocalPairingPolicy.js';
import { BOOT_PAIRING_POLICY_HOLD_MARKER } from './bootPairingPolicyHold.js';

const GITHUB_RELEASES_URL = 'https://api.github.com/repos/JKHeadley/instar/releases';

/**
 * Runs before an install to an older release. May return an undo, run if the install then
 * fails (round-6 D5). Throwing refuses the install.
 */
/** Why a downgrade is happening: a failed restart (crash), a version-skew self-heal, or a person. */
export type DowngradeReason = 'crash' | 'skew' | 'manual';

/**
 * A typed refusal a route can map to an HTTP status without parsing the message
 * (threadline-machine-local-pairing-policy enforcement item 6).
 */
export interface InstallRefusal {
  code: string;
  httpStatus: number;
}

/** Frozen wire code: a restricted host refused a build that would ignore its pairing policy. */
export const MACHINE_PAIRING_POLICY_REFUSAL = 'machine-pairing-policy-refuses' as const;
const POLICY_REFUSAL: InstallRefusal = { code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 };

/**
 * A guard's verdict: null lets the downgrade proceed; a string refuses with that message; an
 * object refuses with a message and, optionally, a typed refusal the caller can map to a status.
 */
export type DowngradeGuardVerdict = string | null | { message: string; refusal?: InstallRefusal };
export type DowngradeGuard = (targetVersion: string, currentVersion: string, reason: DowngradeReason) => DowngradeGuardVerdict;

export type BeforeDowngradeHook = (targetVersion: string, currentVersion: string) => void | (() => void);

export interface RollbackResult {
  success: boolean;
  previousVersion: string;
  restoredVersion: string;
  message: string;
  /** Set when the rollback was refused on purpose: 'custody' = the previous install is under custody */
  refused?: 'custody';
  /** Present when the rollback was refused for a reason with a fixed wire code. */
  refusal?: InstallRefusal;
}

/** An install result that may carry a typed refusal (see InstallRefusal). */
export type CheckedUpdateResult = UpdateResult & {
  refusal?: InstallRefusal;
  /** On a pairing-policy refusal: the release that was refused (the registry may have moved past the caller's pending one). */
  refusedVersion?: string;
};

/** The typed refusal on an install or rollback result, if any. */
export function installRefusalOf(result: unknown): InstallRefusal | null {
  const r = (result && typeof result === 'object') ? (result as { refusal?: unknown }).refusal : undefined;
  if (!r || typeof r !== 'object') return null;
  const { code, httpStatus } = r as { code?: unknown; httpStatus?: unknown };
  return typeof code === 'string' && typeof httpStatus === 'number' ? { code, httpStatus } : null;
}

/**
 * Whether the instar build whose package.json sits at `packageJsonPath` declares the
 * `machine-local-pairing-policy` capability in `instar.capabilities`. Anything unreadable,
 * unparseable or malformed counts as NOT declaring it (unmeasurable = lacking), so a restricted
 * host refuses a build it cannot measure.
 */
export function buildDeclaresPolicyCapability(packageJsonPath: string): boolean {
  try {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as { instar?: { capabilities?: unknown } };
    const caps = pkg?.instar?.capabilities;
    return Array.isArray(caps) && caps.includes(POLICY_CAPABILITY);
  } catch {
    // @silent-fallback-ok — unmeasurable is treated as lacking; the caller refuses on a restricted host.
    return false;
  }
}

export interface UpdateCheckerConfig {
  freeBytes?: (dir: string) => number | null;
  stateDir: string;
  /** Required for post-update migrations */
  projectDir?: string;
  /** Server port for capability URLs in migrated files */
  port?: number;
  /** Whether Telegram is configured */
  hasTelegram?: boolean;
  /** Project name for migrated files */
  projectName?: string;
  /** Configured claude-code binary (native-hook-events version gate). */
  claudeCodePath?: string | null;
  /** Server listen host (native-hook-events loopback gate). */
  host?: string;
}

/** Generous bound for one recursive xattr pass: it no longer holds the server, and the old call had none. */
const XATTR_STRIP_TIMEOUT_MS = 600_000;
/** Maximum time allowed for a registry install on a slow connection. */
const NPM_INSTALL_TIMEOUT_MS = 10 * 60_000;

export class UpdateChecker {
  private stateDir: string;
  private readonly freeBytes: (dir: string) => number | null;
  private stateFile: string;
  private rollbackFile: string;
  private migratorConfig: MigratorConfig | null;
  /** Cached version from first read — represents the RUNNING process version,
   *  not the potentially-updated-on-disk version. This is critical: after
   *  `npm install -g` replaces files in-place, reading package.json from disk
   *  returns the NEW version, but the running process still has OLD code in memory.
   *  Caching prevents false "already up to date" results. */
  private cachedInstalledVersion: string | null = null;
  /**
   * Runs before an install to an OLDER release (installExactVersion, rollback). It may
   * move state an older release cannot read out of its way (antigravity-ai-pro-lane §6.3:
   * Antigravity pool rows go to state/subscription-pool.antigravity-held.json). If it
   * throws, the downgrade is refused: installing anyway would leave the older release
   * unable to load the account pool.
   */
  private beforeDowngrade: Array<{ hook: BeforeDowngradeHook; compat: boolean }> = [];
  /**
   * Consulted before EVERY downgrade (antigravity round-7 D42) with why it is happening.
   * Each guard may act (point the default engine elsewhere) and let it proceed (null), or
   * refuse (the guard then rolls forward or stays, its own decision). Throwing refuses.
   * A chain (threadline-machine-local-pairing-policy item 6): the downgrade is refused if ANY
   * guard refuses, consulted in registration order and stopping at the first refusal, so no
   * later guard acts on a downgrade that will not happen. `setDowngradeGuard` owns exactly one
   * compatibility entry and never touches the entries added with `addDowngradeGuard`.
   */
  private downgradeGuards: Array<{ guard: DowngradeGuard; compat: boolean }> = [];

  constructor(config: string | UpdateCheckerConfig) {
    this.freeBytes = typeof config === 'string' ? availableBytes : config.freeBytes ?? availableBytes;
    // Backwards-compatible: accept plain string (stateDir) or config object
    if (typeof config === 'string') {
      this.stateDir = config;
      this.migratorConfig = null;
    } else {
      this.stateDir = config.stateDir;
      this.migratorConfig = config.projectDir ? {
        projectDir: config.projectDir,
        stateDir: config.stateDir,
        port: config.port ?? 4040,
        hasTelegram: config.hasTelegram ?? false,
        projectName: config.projectName ?? 'agent',
        claudeCodePath: config.claudeCodePath ?? null,
        ...(config.host !== undefined ? { host: config.host } : {}),
      } : null;
    }
    this.stateFile = path.join(this.stateDir, 'state', 'update-check.json');
    this.rollbackFile = path.join(this.stateDir, 'state', 'update-rollback.json');
  }

  /** Keep the registry lookup inside one 15-second budget, including the npm fallback. */
  private async latestVersion(): Promise<string> {
    const deadline = performance.now() + 15000;
    const remaining = () => Math.max(1, Math.floor(deadline - performance.now()));
    try {
      // Ask npm for its effective setting so project, user and environment overrides all count.
      const registry = await this.execAsync('npm', ['config', 'get', 'registry'], 3000);
      if (registry === 'https://registry.npmjs.org/' || registry === 'https://registry.npmjs.org') {
        const response = await fetch('https://registry.npmjs.org/-/package/instar/dist-tags', {
          redirect: 'error',
          signal: AbortSignal.timeout(Math.min(5000, remaining())),
        });
        if (response.status === 200) {
          const tags = await response.json() as { latest?: unknown } | null;
          const latest = tags?.latest;
          // Delegate unusual versions (including prereleases) to npm as before.
          if (typeof latest === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(latest)
              && latest.split('.').every(part => Number.isSafeInteger(Number(part)))) return latest;
        } else {
          await response.body?.cancel();
        }
      }
    } catch {
      // @silent-fallback-ok — npm view remains authoritative when the short lookup fails.
    }
    return this.execAsync('npm', ['view', 'instar', 'version'], remaining());
  }

  /**
   * Check npm for the latest version, fetch changelog, and compare to installed.
   */
  async check(): Promise<UpdateInfo> {
    const currentVersion = this.getInstalledVersion();
    let latestVersion: string;

    try {
      latestVersion = await this.latestVersion();
    } catch {
      // Offline or registry error — return last known state
      const lastState = this.getLastCheck();
      if (lastState) return lastState;

      return {
        currentVersion,
        latestVersion: currentVersion,
        updateAvailable: false,
        checkedAt: new Date().toISOString(),
      };
    }

    const updateAvailable = this.isNewer(latestVersion, currentVersion);

    const info: UpdateInfo = {
      currentVersion,
      latestVersion,
      updateAvailable,
      checkedAt: new Date().toISOString(),
      changelogUrl: `https://github.com/JKHeadley/instar/releases`,
    };

    // Fetch changelog if update is available
    if (updateAvailable) {
      try {
        info.changeSummary = await this.fetchChangelog(latestVersion);
      } catch {
        // @silent-fallback-ok — changelog fetch optional
      }
    }

    this.saveState(info);
    return info;
  }

  /**
   * Apply the update: install to a local shadow directory, verify, and restart.
   *
   * IMPORTANT: Does NOT use `npm install -g`. Each agent manages its own version
   * via a local shadow install at `{stateDir}/shadow-install/`. This prevents
   * global install pollution, version drift across agents, and npx cache conflicts.
   *
   * Uses explicit version pinning (not @latest) to avoid npm CDN propagation
   * delays where @latest still resolves to the old version for several minutes
   * after a new version is published. Retries up to 3 times with backoff.
   */
  /** Install an explicitly selected development artifact through the normal
   * candidate/native-probe/promotion/migration pipeline. No registry publishing
   * credentials or recovery codes are involved. The caller supplies a digest
   * obtained through its trusted release channel, never from an arbitrary URL.
   */
  async applyDevelopmentArtifact(artifact: { path: string; version: string; sha512: string }): Promise<CheckedUpdateResult> {
    if (!/^\d+\.\d+\.\d+-dev\.\d+\.[a-f0-9]{12}$/.test(artifact.version)) {
      throw new Error('Expected a development artifact version');
    }
    if (!/^[a-f0-9]{128}$/.test(artifact.sha512)) throw new Error('Expected a SHA-512 digest');
    // The same floor file that refuses rollback(): while live Codex delivery evidence exists, an OLDER build
    // is refused before any install work (harm: state lost). A newer build, the forward fix, goes through.
    const installed = this.getShadowInstalledVersion() ?? this.getInstalledVersion();
    if (olderBuild(artifact.version, installed) && fs.existsSync(path.join(this.stateDir, 'state', 'codex-lifecycle-downgrade-floor.json'))) {
      return {
        success: false, previousVersion: installed, newVersion: installed, message: `Install refused: v${artifact.version} is older than the installed v${installed}, and live Codex delivery evidence requires the compatibility-projector floor. Install a newer build (a forward fix) or drain the 24-hour tombstone window.`, restartNeeded: false, healthCheck: 'skipped',
      };
    }
    return this.withCheckedCopy(artifact, (snapshot) => this.applySelectedUpdate({
      currentVersion: this.getInstalledVersion(), latestVersion: artifact.version,
      updateAvailable: true, checkedAt: new Date().toISOString(),
    }, snapshot));
  }

  /** Runs `install` with a private copy of the file whose bytes were just checked against `sha512`. */
  private async withCheckedCopy<T>(artifact: { path: string; sha512: string }, install: (snapshot: string) => Promise<T>): Promise<T> {
    const artifactPath = path.resolve(artifact.path);
    // Snapshot before verification so a changing source file cannot swap the
    // bytes npm installs after the digest check.
    const snapshotDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-dev-artifact-'));
    const snapshot = path.join(snapshotDir, 'instar.tgz');
    try {
      fs.copyFileSync(artifactPath, snapshot, fs.constants.COPYFILE_EXCL);
      const hash = createHash('sha512');
      for await (const chunk of fs.createReadStream(snapshot)) hash.update(chunk);
      if (hash.digest('hex') !== artifact.sha512) throw new Error('Development artifact checksum mismatch');
      return await install(snapshot);
    } finally {
      SafeFsExecutor.safeRmSync(snapshotDir, { recursive: true, force: true, operation: 'UpdateChecker.developmentArtifact:cleanup' });
    }
  }

  async applyUpdate(): Promise<CheckedUpdateResult> {
    return this.applySelectedUpdate(await this.check());
  }

  /**
   * Install EXACTLY one registry release, `instar@<version>` (spec
   * docs/specs/test-machine-version-self-heal.md B3): never "latest". `file` is that same release
   * as a file whose signed proof the caller has checked (core/releasedPackage.ts), for the time in
   * which npm does not list the version yet; only the source of the bytes differs.
   * Every normal step stays: the identity build fence (`belowFence`, the real install floor),
   * `validateCandidate`, the rollback point, migrations and the restart handshake. A downgrade
   * passes only the fence check here; whether the target is the lead's advertised running
   * version is the caller's rule (the route and the steward enforce it). `updateAvailable` is
   * forced true so a version equal to the one on disk still re-installs and restarts (the
   * running process may be older than the disk).
   */
  async installExactVersion(version: string, opts: { reason?: DowngradeReason; file?: { path: string; sha512: string } } = {}): Promise<CheckedUpdateResult> {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('installExactVersion: expected a release version like 1.3.2133');
    const current = this.getInstalledVersion();
    const custody = this.previousCustodyHold(path.join(this.stateDir, 'shadow-install.previous'));
    if (custody) {
      return { success: false, previousVersion: current, newVersion: current, message: `Install refused: ${custody}. It stays in place until its custody owner removes the custody record beside it.`, restartNeeded: false, healthCheck: 'skipped', refused: 'custody' } as UpdateResult;
    }
    // The same floor installDevelopmentArtifact and rollback() honour: while live Codex delivery evidence exists, an
    // OLDER build (including a release below the installed -dev build of the same number) is refused before any
    // install work (harm: state lost). The line steward reaches this path unattended, so it must not skip the floor.
    if (olderBuild(version, current) && fs.existsSync(path.join(this.stateDir, 'state', 'codex-lifecycle-downgrade-floor.json'))) {
      return { success: false, previousVersion: current, newVersion: current, message: `Install refused: v${version} is older than the installed v${current}, and live Codex delivery evidence requires the compatibility-projector floor. Install a newer build (a forward fix) or drain the 24-hour tombstone window.`, restartNeeded: false, healthCheck: 'skipped' } as UpdateResult;
    }
    const prepared = this.prepareDowngrade(version, current, opts.reason ?? 'manual');
    if (!prepared.ok) {
      return { success: false, previousVersion: current, newVersion: current, message: prepared.refusal, restartNeeded: false, healthCheck: 'skipped', ...(prepared.code ? { refusal: prepared.code } : {}) } as CheckedUpdateResult;
    }
    let result: CheckedUpdateResult;
    try {
      const info: UpdateInfo = {
        currentVersion: this.getInstalledVersion(), latestVersion: version,
        updateAvailable: true, checkedAt: new Date().toISOString(),
      };
      result = opts.file
        ? await this.withCheckedCopy(opts.file, (snapshot) => this.applySelectedUpdate(info, snapshot))
        : await this.applySelectedUpdate(info);
    } catch (err) {
      prepared.undo();
      throw err;
    }
    // D5: a downgrade that did not land puts the set-aside state straight back.
    if (!result.success) prepared.undo();
    return result;
  }

  /**
   * Compatibility: install (or, with null, remove) the ONE compatibility before-downgrade hook.
   * It manages only its own entry; hooks added with `addBeforeDowngrade` are never touched.
   * A replaced entry keeps its position; a new one runs after those already registered.
   * A hook may return an undo, run at once when the install or rollback then fails.
   */
  setBeforeDowngrade(hook: BeforeDowngradeHook | null): void {
    UpdateChecker.setCompatEntry(this.beforeDowngrade, hook ? { hook, compat: true } : null);
  }

  /** Add one more before-downgrade hook (run in the order added). */
  addBeforeDowngrade(hook: BeforeDowngradeHook): void {
    this.beforeDowngrade.push({ hook, compat: false });
  }

  /**
   * Compatibility: install (or, with null, remove) the ONE compatibility downgrade guard (D42).
   * It manages only its own entry in the chain; guards added with `addDowngradeGuard` stay.
   */
  setDowngradeGuard(guard: DowngradeGuard | null): void {
    UpdateChecker.setCompatEntry(this.downgradeGuards, guard ? { guard, compat: true } : null);
  }

  /** Add one more guard to the chain consulted before every downgrade; any refusal refuses. */
  addDowngradeGuard(guard: DowngradeGuard): void {
    this.downgradeGuards.push({ guard, compat: false });
  }

  private static setCompatEntry<T extends { compat: boolean }>(list: T[], entry: T | null): void {
    const at = list.findIndex((e) => e.compat);
    if (entry === null) {
      if (at >= 0) list.splice(at, 1);
    } else if (at >= 0) {
      list[at] = entry;
    } else {
      list.push(entry);
    }
  }

  /**
   * The single "restricted" reading (threadline-machine-local-pairing-policy item 6), from the
   * policy module. A predicate that throws counts as restricted (fail-closed).
   */
  private hostRestricted(): boolean {
    try {
      return isHostRestricted(this.stateDir);
    } catch (err) {
      // @silent-fallback-ok (fail-closed): an unreadable policy state restricts.
      console.warn(`[UpdateChecker] pairing-policy state unreadable, treating the host as restricted: ${err instanceof Error ? err.message : String(err)}`);
      return true;
    }
  }

  /**
   * The capability check every activation passes through: on a restricted host, the exact build
   * about to be promoted (the validated candidate's own package.json, the only point where a
   * registry target's metadata is measurable) must declare `machine-local-pairing-policy`.
   * Returns the refusal message, or null to allow. `restrictedEarlier` keeps a restriction seen
   * at the start of the install in force even if the reading changed mid-install.
   */
  private policyRefusalForCandidate(candidateDir: string, targetVersion: string, restrictedEarlier: boolean): string | null {
    if (!restrictedEarlier && !this.hostRestricted()) return null;
    const pkgPath = path.join(candidateDir, 'node_modules', 'instar', 'package.json');
    if (buildDeclaresPolicyCapability(pkgPath)) return null;
    return `Install refused: this machine's Threadline pairing policy is in force, and v${targetVersion} does not carry the machine-local pairing policy, so it would ignore that policy. Install a build that carries it, or end the enrollment first (with a build that carries it running).`;
  }

  /**
   * Before a move to an older release: the downgrade guard, then
   * every before-downgrade hook. A hook that throws refuses the install and undoes the hooks
   * that already ran. On success, `undo` puts everything back (for a failed install).
   */
  private prepareDowngrade(target: string, current: string, reason: DowngradeReason): { ok: true; undo: () => void } | { ok: false; refusal: string; code?: InstallRefusal } {
    const noop = { ok: true as const, undo: () => {} };
    if (versionAtLeast(target, current)) return noop;
    for (const { guard } of [...this.downgradeGuards]) {
      let verdict: DowngradeGuardVerdict = null;
      try {
        verdict = guard(target, current, reason);
      } catch (err) {
        verdict = `the downgrade guard could not decide (${err instanceof Error ? err.message : String(err)})`;
      }
      if (typeof verdict === 'string' && verdict) return { ok: false, refusal: `Downgrade to v${target} refused: ${verdict}` };
      if (verdict && typeof verdict === 'object') {
        const message = typeof verdict.message === 'string' && verdict.message ? verdict.message : 'a downgrade guard refused';
        const code = installRefusalOf(verdict);
        return { ok: false, refusal: `Downgrade to v${target} refused: ${message}`, ...(code ? { code } : {}) };
      }
    }
    const undos: Array<() => void> = [];
    const undoAll = (): void => {
      for (const u of undos.reverse()) {
        try { u(); } catch (err) {
          // @silent-fallback-ok (logged): each hook's own boot restore retries the put-back.
          console.warn(`[UpdateChecker] could not put set-aside state back: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      undos.length = 0;
    };
    for (const { hook } of [...this.beforeDowngrade]) {
      try {
        const u = hook(target, current);
        if (typeof u === 'function') undos.push(u);
      } catch (err) {
        undoAll();
        return { ok: false, refusal: `Install refused: state that v${target} cannot read could not be set aside first (${err instanceof Error ? err.message : String(err)}).` };
      }
    }
    return { ok: true, undo: undoAll };
  }

  private async applySelectedUpdate(info: UpdateInfo, localTarball?: string): Promise<CheckedUpdateResult> {
    // An explicit installer can run from a build checkout for a different
    // agent. Its module version is not the version being replaced.
    const previousVersion = localTarball
      ? this.getShadowInstalledVersion() ?? this.getInstalledVersion()
      : this.getInstalledVersion();
    // identity-security piece 2c §4: after enrolment, never install a version below the minimum build.
    const fencedInstall = belowFence(info.latestVersion, lastVerifiedFenceAt(this.stateDir));
    // Only a true downgrade is refused (against the agent's own installed version, which for a local tarball is the
    // shadow install, not this installer module): a machine already below the fence may still move forward.
    if (fencedInstall.refused && !versionAtLeast(info.latestVersion, previousVersion)) {
      const current = previousVersion;
      return {
        success: false, previousVersion: current, newVersion: current, message: `Install refused: v${info.latestVersion} is older than this agent's minimum build (${fencedInstall.needed}), which its owner set when enrolling. The owner can lower it first.`, restartNeeded: false, healthCheck: 'skipped',
      } as UpdateResult;
    }
    // threadline-machine-local-pairing-policy item 6: beside the fence, the pairing-policy check.
    // On a restricted host the target must declare the `machine-local-pairing-policy` capability,
    // whatever its version (a development artifact can carry a higher number without the code).
    // A registry target's package.json is only measurable once installed, so the capability is
    // read from the validated candidate just before promotion (policyRefusalForCandidate); the
    // restriction read here stays in force for that check. Covers applyUpdate,
    // applyDevelopmentArtifact and installExactVersion; rollback() runs the same check.
    const restrictedAtStart = this.hostRestricted();
    let policyRefusal: string | null = null;

    // Check what the registry has. Note: even if getInstalledVersion() returns
    // the latest (e.g., after a previous install updated files in place),
    // we still need to install+restart since the running process has old code.
    // The caller (AutoUpdater) is responsible for loop prevention.
    if (!info.updateAvailable) {
      // Files on disk match the registry — but running code may be stale.
      // Return success with restartNeeded based on whether the process version
      // (captured at the start of this call) differs from what's on disk now.
      const needsRestart = previousVersion !== info.latestVersion;
      return {
        success: true,
        previousVersion,
        newVersion: info.latestVersion,
        message: needsRestart
          ? `Files already at v${info.latestVersion} (running v${previousVersion}). Restart needed.`
          : `Already up to date (v${previousVersion}).`,
        restartNeeded: needsRestart,
        healthCheck: 'skipped',
      };
    }

    // A previous install under custody is never moved or deleted, and every update would have to do one or the
    // other: refuse before any install work (docs/specs/rollback-keeps-previous.md).
    {
      const custody = this.previousCustodyHold(path.join(this.stateDir, 'shadow-install.previous'));
      if (custody) {
        const current = previousVersion;
        return {
          success: false, previousVersion: current, newVersion: current, message: `Update refused: ${custody}. It stays in place until its custody owner removes the custody record beside it.`, restartNeeded: false, healthCheck: 'skipped', refused: 'custody',
        } as UpdateResult;
      }
    }

    // Use explicit version pin — `@latest` tag has CDN propagation delay
    // that can cause installs to silently resolve to the old version.
    const targetVersion = info.latestVersion;
    const MAX_RETRIES = 3;
    const RETRY_DELAYS = [0, 5000, 15000]; // immediate, 5s, 15s

    let lastError: string | null = null;
    let newVersion = 'unknown';

    // Keep the active install untouched until the candidate is runnable. npm
    // can remove native bindings during an in-place install or interrupted build.
    const shadowDir = path.join(this.stateDir, 'shadow-install');
    const candidateDir = path.join(this.stateDir, `shadow-install.pending-${randomUUID()}`);
    const previousDir = path.join(this.stateDir, 'shadow-install.previous');
    // Recover an interrupted promotion before touching either install. The
    // supervisor and boot wrapper perform the same recovery before startup.
    // The previous install (the rollback copy) is replaced only once a validated
    // candidate is ready to take its place: deleting it first lost the only
    // rollback copy whenever the registry was unreachable
    // (docs/specs/rollback-keeps-previous.md). So no leftover is retired here.
    // On a restricted host a predecessor without the policy capability is held, not restored.
    const heldPrevious = this.restoreInterruptedPromotion(restrictedAtStart);

    // Room for the candidate, read once the active install is in its place again: that recovery only renames.
    const free = this.spaceShort();
    if (free !== null) {
      // Round down so a near miss never reads as enough space.
      const have = (Math.floor(free / 1024 ** 3 * 100) / 100).toFixed(2);
      const need = (MIN_FREE_BYTES / 1024 ** 3).toFixed(1);
      return {
        success: false, previousVersion, newVersion: previousVersion, restartNeeded: false, healthCheck: 'skipped',
        refusal: { code: 'low-disk-space', httpStatus: 409 },
        message: `The update is waiting for disk space. This computer has ${have} GB free and needs ${need} GB free.`,
      };
    }

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      if (attempt > 0) {
        console.log(`[UpdateChecker] Retry ${attempt}/${MAX_RETRIES - 1} after ${RETRY_DELAYS[attempt]}ms...`);
        await new Promise(r => setTimeout(r, RETRY_DELAYS[attempt]));
      }

      try {
        // A retry starts clean; a partial npm install cannot satisfy validation.
        if (fs.existsSync(candidateDir)) {
          SafeFsExecutor.safeRmSync(candidateDir, { recursive: true, force: true, operation: 'UpdateChecker.applyUpdate:reset-candidate' });
        }
        fs.mkdirSync(candidateDir, { recursive: true });
        fs.writeFileSync(path.join(candidateDir, 'package.json'), JSON.stringify({ name: 'instar-shadow', private: true }, null, 2));
        // Install to local shadow directory instead of global.
        // --ignore-scripts prevents cloudflared's postinstall binary download from
        // failing with ENOENT in environments where the download path doesn't exist.
        // The cloudflared binary is installed lazily on-demand by TunnelManager when
        // the tunnel feature is first used (via install(bin) from the cloudflared package).
        await this.npmExec([
          'install', localTarball ?? `instar@${targetVersion}`,
          '--ignore-scripts',
          '--prefix', candidateDir,
        ], NPM_INSTALL_TIMEOUT_MS);

        // Rebuild native modules after --ignore-scripts installation.
        // --ignore-scripts skips better-sqlite3's build step, leaving no .node binaries.
        // Without this, TopicMemory and SemanticMemory fail silently on shadow installs.
        // better-sqlite3 uses node-gyp and can rebuild from source in ~30 seconds.
        // npmExec runs it under the Node that validateCandidate probes with, so the
        // binding is built for the ABI that will load it (see npmForRuntime).
        await this.npmExec([
          'rebuild', 'better-sqlite3',
          '--prefix', candidateDir,
        ], 60000);
        console.log(`[UpdateChecker] Rebuilt better-sqlite3 native bindings in candidate install with ${this.resolveRuntimeNode()}`);

        // Strip extended attributes on macOS that may block launchd's restricted sandbox.
        // com.apple.quarantine can cause EPERM; com.apple.provenance is kernel-protected
        // on macOS 15+ (Sequoia) and can't actually be removed, but the attempt is harmless.
        if (os.platform() === 'darwin') {
          await this.stripCandidateXattrs(candidateDir);
          console.log('[UpdateChecker] Attempted xattr cleanup on candidate install');
        }

        // Probe the actual required dependency with the Node binary that will
        // start the agent. A successful npm exit alone proves neither presence
        // nor loadability of the native binding.
        newVersion = await this.validateCandidate(candidateDir, targetVersion);
      } catch (err) {
        lastError = `Candidate update validation or native rebuild failed: ${err instanceof Error ? err.message : String(err)}`;
        newVersion = 'unknown';
        console.error(`[UpdateChecker] ${lastError}; keeping the active install`);
        continue;
      }

      // The policy refusal is final: no retry would change the candidate's declared capabilities.
      policyRefusal = this.policyRefusalForCandidate(candidateDir, targetVersion, restrictedAtStart);
      if (policyRefusal) {
        newVersion = 'unknown';
        console.error(`[UpdateChecker] ${policyRefusal}`);
        break;
      }

      try {
        // Same filesystem: promote the validated candidate, retaining the
        // previous install until the new path is in place. Restore on error.
        await this.ensurePromotionRecovery();
        // Re-read after the last await: a restriction that began during it still refuses.
        policyRefusal = this.policyRefusalForCandidate(candidateDir, targetVersion, restrictedAtStart);
        if (policyRefusal) {
          newVersion = 'unknown';
          console.error(`[UpdateChecker] ${policyRefusal}`);
          break;
        }
        this.retireLeftoverPrevious();
        this.promoteCandidate(candidateDir, heldPrevious);
        break;
      } catch (err) {
        lastError = `Candidate promotion failed: ${err instanceof Error ? err.message : String(err)}`;
        newVersion = 'unknown';
        console.error(`[UpdateChecker] ${lastError}`);
        if (!fs.existsSync(shadowDir)) break; // preserve both backup and candidate for startup recovery
      }
    }

    const success = newVersion === targetVersion;
    // The install just replaced stays in shadow-install.previous: it is the rollback target that
    // saveRollbackInfo names below, and the only local way back when the new version crashes or the
    // registry is unreachable. The next update's promotion replaces it (docs/specs/rollback-keeps-previous.md).
    if (fs.existsSync(candidateDir) && (fs.existsSync(shadowDir) || policyRefusal)) {
      SafeFsExecutor.safeRmSync(candidateDir, { recursive: true, force: true, operation: 'UpdateChecker.applyUpdate:cleanup-candidate' });
    }
    if (policyRefusal) {
      // Nothing was promoted: the active install and its rollback point are untouched.
      return {
        success: false, previousVersion, newVersion: previousVersion, message: policyRefusal,
        restartNeeded: false, healthCheck: 'skipped', refusal: { ...POLICY_REFUSAL }, refusedVersion: targetVersion,
      };
    }

    // Save rollback info on successful update
    if (success) {
      this.saveRollbackInfo(previousVersion, newVersion);
    }

    // Post-update migration: run migrations using the NEW binary.
    // Critical: the old process has stale modules in memory — only the
    // new binary on disk has the latest PostUpdateMigrator entries.
    // This now also processes upgrade guides (Layer 2: intelligent knowledge).
    //
    // Resolution: use the shadow install's cli.js directly — no global prefix needed.
    let migrationSummary = '';
    let upgradeGuideNote = '';
    if (success && this.migratorConfig) {
      try {
        const shadowCliJs = path.join(shadowDir, 'node_modules', 'instar', 'dist', 'cli.js');
        // A missing exact CLI is a failed child invocation, never a reason to
        // invoke an unpinned `instar` from PATH or drop the target directory.
        const nodeRuntime = fs.existsSync(process.execPath) ? process.execPath : 'node';
        const projectDir = this.migratorConfig.projectDir;
        if (!projectDir?.trim()) throw new Error('Missing migration project directory');
        const output = await this.execAsync(nodeRuntime, [shadowCliJs, 'migrate', '--dir', projectDir], 30000, 64 * 1024 * 1024);
        // Invalid output also leaves the installed package's startup in charge.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const migration: any = JSON.parse(output);
        if (migration.upgraded && migration.upgraded.length > 0) {
          migrationSummary = ` Intelligence download: ${migration.upgraded.length} files upgraded (${migration.upgraded.join(', ')}).`;
        }
        if (migration.errors && migration.errors.length > 0) {
          migrationSummary += ` Migration warnings: ${migration.errors.join('; ')}.`;
        }
        // Upgrade guide delivery
        if (migration.upgradeGuide) {
          const versions = migration.upgradeGuide.versions as string[];
          upgradeGuideNote = `\n\nUpgrade guide available for: ${versions.join(', ')}. ` +
            `Read and process the guide at your next session start, or read .instar/state/pending-upgrade-guide.md now.`;
        }
      } catch (err) {
        // The running process may be older than the promoted package. Running
        // its migrator can undo the new version's preservation guarantees.
        // The candidate's startup migration uses the last-migrated marker.
        const reason = err instanceof Error ? err.name : 'Unknown error';
        DegradationReporter.getInstance().report({
          feature: 'UpdateChecker.postUpdateMigration',
          primary: 'Run post-update migrations using the installed package',
          fallback: 'Defer migration to startup of the installed package',
          reason,
          impact: 'Migration has not completed and is pending restart',
        });
        migrationSummary = ' Post-update migration was deferred to startup of the installed version.';
      }
    }

    // Last, once the update is complete: drop the downloads neither installed release needs.
    if (success) await this.dropOldCachedReleases(previousVersion, newVersion);

    return {
      success,
      previousVersion,
      newVersion,
      message: success
        ? `Updated from v${previousVersion} to v${newVersion}.${migrationSummary}${upgradeGuideNote} ${info.changeSummary || 'Restart to use the new version.'}`
        : `Update failed; kept the previous runnable install (v${previousVersion}). ${lastError ?? 'Candidate did not validate.'} The update will be retried.`,
      restartNeeded: success,
      healthCheck: 'skipped', // Can't check health until after restart
    };
  }

  /** Housekeeping after a finished update (npmCacheOldReleases.ts): never throws, so it cannot fail the update. */
  private async dropOldCachedReleases(previousVersion: string, newVersion: string): Promise<void> {
    const outcome = await dropOldCachedReleases([previousVersion, newVersion], {
      npm: (args, timeoutMs) => this.npmExec(args, timeoutMs, 64 * 1024 * 1024),
      processes: () => this.runningProcesses(),
    });
    if (outcome.found > 0 || outcome.skipped) {
      console.log(`[UpdateChecker] npm cache: removed ${outcome.removed} of ${outcome.found} old instar downloads${outcome.skipped ? ` (stopped: ${outcome.skipped}; the next update tries again)` : ''}`);
    }
  }

  /** Every process on this machine, or null when the list cannot be read. */
  private runningProcesses(): Promise<ProcessRow[] | null> {
    return realPruneSeams().processes();
  }

  /** The same startup proof is required for forward updates and rollbacks. */
  private async validateCandidate(candidateDir: string, targetVersion: string): Promise<string> {
    const newCliPath = path.join(candidateDir, 'node_modules', 'instar', 'dist', 'cli.js');
    const localPkgPath = path.join(candidateDir, 'node_modules', 'instar', 'package.json');
    const installed = JSON.parse(fs.readFileSync(localPkgPath, 'utf-8')) as { version?: string };
    const newVersion = installed.version ?? 'unknown';
    if (newVersion !== targetVersion) throw new Error(`Installed version is ${newVersion}, expected ${targetVersion}`);
    const nodeRuntime = this.resolveRuntimeNode();
    await this.execAsync(nodeRuntime, ['--check', newCliPath], 10000, undefined, undefined, 'validate: syntax check');
    const startupVersion = await this.execAsync(nodeRuntime, [newCliPath, '--version'], 15000, undefined, undefined, 'validate: cli --version');
    if (startupVersion !== targetVersion) throw new Error(`CLI startup reported ${startupVersion || 'no version'}, expected ${targetVersion}`);
    const probe = `const {createRequire}=require('node:module'); const Database=createRequire(process.argv[1])('better-sqlite3'); const db=new Database(':memory:'); try { const row=db.prepare('SELECT 1 AS value').get(); if (row.value !== 1) throw new Error('SQLite query returned an unexpected result'); } finally { db.close(); }`;
    await this.execAsync(nodeRuntime, ['-e', probe, newCliPath], 10000, undefined, undefined, 'validate: better-sqlite3 load');
    return newVersion;
  }

  /** The free bytes here when they are too few for an install, otherwise null. */
  spaceShort(): number | null {
    try {
      const free = this.freeBytes(this.stateDir);
      return free !== null && free < MIN_FREE_BYTES ? free : null;
    } catch {
      return null; // @silent-fallback-ok: like first install, an unreadable volume does not block updates.
    }
  }

  /**
   * Whether a custody record holds the previous install (docs/specs/rollback-keeps-previous.md). A quiet read
   * for callers that must not start install work under custody; the refusals themselves report a bad record.
   */
  previousCustodyHeld(): boolean {
    return fs.existsSync(path.join(this.stateDir, 'shadow-install.previous.custody.json'));
  }

  /** The instar version of a runnable install folder (one with its entry file), or null. */
  private runnableInstallVersion(dir: string): string | null {
    const instarDir = path.join(dir, 'node_modules', 'instar');
    if (!fs.existsSync(path.join(instarDir, 'dist', 'cli.js'))) return null;
    try {
      const version = (JSON.parse(fs.readFileSync(path.join(instarDir, 'package.json'), 'utf-8')) as { version?: unknown }).version;
      return typeof version === 'string' && version ? version : null;
    } catch {
      // @silent-fallback-ok: an unreadable manifest means the version is unknown; callers treat null as "not the rollback target"
      return null;
    }
  }

  /**
   * A custody record for the previous install sits BESIDE the folder (shadow-install.previous.custody.json),
   * never inside it: custody proofs bind the folder's full tree digest, which a file inside would change
   * (docs/specs/rollback-keeps-previous.md). While the record exists the folder is never deleted. A record
   * that cannot be read, or whose version does not match the folder, still keeps the folder and is reported.
   */
  private previousCustodyHold(previousDir: string): string | null {
    const recordPath = `${previousDir}.custody.json`;
    if (!fs.existsSync(recordPath)) return null;
    const folderVersion = this.runnableInstallVersion(previousDir);
    let recorded: { version?: unknown; owner?: unknown } | null = null;
    try {
      recorded = JSON.parse(fs.readFileSync(recordPath, 'utf-8')) as { version?: unknown; owner?: unknown };
    } catch {
      // @silent-fallback-ok: reported just below; an unreadable custody record still keeps the folder
      recorded = null;
    }
    const recordedVersion = recorded && typeof recorded.version === 'string' ? recorded.version : null;
    const folderPresent = fs.existsSync(previousDir);
    if (!recorded || !folderPresent || recordedVersion === null || recordedVersion !== folderVersion) {
      DegradationReporter.getInstance().report({
        feature: 'UpdateChecker.previousCustody',
        primary: 'Keep a previous install that is under custody, matched to its custody record',
        fallback: 'Keep the previous install anyway; nothing is deleted while a custody record exists',
        reason: !recorded ? 'custody-record-unreadable' : !folderPresent ? 'custody-record-orphaned' : 'custody-record-version-mismatch',
        impact: 'Updates and rollbacks on this machine refuse until the custody owner reviews the record and the folder',
      });
    }
    const owner = recorded && typeof recorded.owner === 'string' ? ` (owner: ${recorded.owner})` : '';
    return `the previous install is under custody${owner}`;
  }

  /**
   * A backup beside a usable active install is the rollback copy kept after the last successful update,
   * or one left over from an interrupted cleanup (a restart mid-delete leaves it partial). Promotion
   * refuses to overwrite a backup, so it must go before promotion. Callers run this only after a candidate
   * has validated, directly before promotion: the active install is about to become the new backup, so a
   * kept rollback copy is replaced, not lost, and a failed download or validation never costs it. Without
   * the active install's entry file the backup may be the only good copy, so it stays. A backup under
   * custody always stays.
   */
  private retireLeftoverPrevious(): void {
    const shadowDir = path.join(this.stateDir, 'shadow-install');
    const previousDir = path.join(this.stateDir, 'shadow-install.previous');
    if (!fs.existsSync(previousDir)) return;
    const custody = this.previousCustodyHold(previousDir);
    if (custody) {
      console.warn(`[UpdateChecker] Keeping the previous install: ${custody}`);
      return;
    }
    if (!fs.existsSync(path.join(shadowDir, 'node_modules', 'instar', 'dist', 'cli.js'))) {
      console.warn('[UpdateChecker] Keeping the previous install: the active install has no entry file');
      return;
    }
    console.warn('[UpdateChecker] Retiring the previous install; the active install takes its place as the rollback copy');
    try {
      withSyncOp(() => SafeFsExecutor.safeRmSync(previousDir, { recursive: true, force: true, operation: 'UpdateChecker:retire-leftover-previous' }));
    } catch (err) {
      console.warn(`[UpdateChecker] Could not retire leftover previous install: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Recover an interrupted promotion: an empty active slot beside `shadow-install.previous`.
   * Returns true when the predecessor was HELD instead: the host is restricted and the
   * predecessor does not declare the `machine-local-pairing-policy` capability
   * (threadline-machine-local-pairing-policy item 6, the same rule as the supervisor's restore).
   * A held predecessor is left where it is (never promoted, never deleted here).
   */
  private restoreInterruptedPromotion(restrictedEarlier: boolean): boolean {
    const shadowDir = path.join(this.stateDir, 'shadow-install');
    const previousDir = path.join(this.stateDir, 'shadow-install.previous');
    if (!fs.existsSync(shadowDir) && fs.existsSync(previousDir)) {
      const restricted = restrictedEarlier || this.hostRestricted();
      if (restricted && !buildDeclaresPolicyCapability(path.join(previousDir, 'node_modules', 'instar', 'package.json'))) {
        console.error('[UpdateChecker] Holding shadow-install.previous: this machine\'s pairing policy is in force and that build does not carry it; only a capability-carrying candidate may fill the empty slot');
        return true;
      }
      // Every rename of the active install runs under the swap lock and bumps the swap
      // generation, so a held-copy pass can tell the install was switched (held-in-service-copy.md).
      guardedSwap(this.stateDir, () => fs.renameSync(previousDir, shadowDir));
      return false;
    }
    // A leftover is retired only directly before promotion, once a validated candidate is ready
    // (docs/specs/rollback-keeps-previous.md); here it may be the only rollback copy.
    return false;
  }

  /**
   * `besideHeldPrevious`: the active slot is empty and `shadow-install.previous` is a held
   * predecessor (see restoreInterruptedPromotion). The candidate (already capability-checked)
   * fills the empty slot directly; the held predecessor is never moved back into place, even
   * when the promotion fails; once a capable build is active it is retired like any leftover.
   */
  private promoteCandidate(candidateDir: string, besideHeldPrevious = false): void {
    const shadowDir = path.join(this.stateDir, 'shadow-install');
    const previousDir = path.join(this.stateDir, 'shadow-install.previous');
    // Under the swap lock with a generation bump (held-in-service-copy.md): a held-copy pass never
    // publishes or retires across this switch.
    guardedSwap(this.stateDir, () => {
      if (besideHeldPrevious && !fs.existsSync(shadowDir)) {
        fs.renameSync(candidateDir, shadowDir);
        return;
      }
      if (fs.existsSync(previousDir)) throw new Error('Previous install backup still exists; refusing to overwrite it');
      if (fs.existsSync(shadowDir)) fs.renameSync(shadowDir, previousDir);
      try {
        fs.renameSync(candidateDir, shadowDir);
      } catch (promotionError) {
        if (fs.existsSync(previousDir)) fs.renameSync(previousDir, shadowDir);
        throw promotionError;
      }
    });
  }

  /** The installed boot wrapper must know how to restore the backup before we create a rename gap. */
  private async ensurePromotionRecovery(): Promise<void> {
    const jsPath = path.join(this.stateDir, 'instar-boot.cjs');
    const shPath = path.join(this.stateDir, 'instar-boot.sh');
    if (!fs.existsSync(jsPath) && !fs.existsSync(shPath)) return;
    // The wrapper must restore the backup, and (threadline-machine-local-pairing-policy item 6)
    // must refuse to restore an incapable predecessor on a restricted host.
    const markers = ['Restored previous install after interrupted update', BOOT_PAIRING_POLICY_HOLD_MARKER];
    const current = (file: string) => markers.every(m => fs.readFileSync(file, 'utf-8').includes(m));
    const jsReady = !fs.existsSync(jsPath) || current(jsPath);
    const shReady = !fs.existsSync(shPath) || current(shPath);
    if (jsReady && shReady) return;
    const projectDir = this.migratorConfig?.projectDir ?? path.dirname(this.stateDir);
    if (path.resolve(projectDir, '.instar') !== path.resolve(this.stateDir)) {
      throw new Error('Cannot prepare boot-wrapper recovery for this state directory');
    }
    const { installBootWrapper,installAutoStart } = await import('../commands/setup.js');
    const {enrolledRecoveryBootstrapMode}=await import('../recovery/RecoveryBootstrapBindings.js');
    const enrolled=enrolledRecoveryBootstrapMode(projectDir);
    if(enrolled){if(!installAutoStart(enrolled.agentId,projectDir,enrolled.hasTelegram,{noStart:true}))throw new Error('Owned recovery bootstrap update refused');}
    else installBootWrapper(projectDir);
    if (!current(jsPath) || !current(shPath)) {
      throw new Error('Boot wrapper did not acquire interrupted-update recovery');
    }
  }

  /**
   * Roll back to the previous version.
   * Only available after a successful update has saved rollback info.
   */
  async rollback(opts: {
    reason?: DowngradeReason;
    /** Only `instar server rollback` sets this: no guard is registered there, so nothing below this version is taken. */
    stoppedServerMinimum?: string;
  } = {}): Promise<RollbackResult> {
    const rollbackInfo = this.rollbackTarget(opts.reason ?? 'manual');
    if (!rollbackInfo) {
      return {
        success: false,
        previousVersion: this.getInstalledVersion(),
        restoredVersion: this.getInstalledVersion(),
        message: 'No rollback info available. A successful update must have occurred first.',
      };
    }

    const currentVersion = this.getInstalledVersion();
    if (opts.stoppedServerMinimum !== undefined) {
      const refusal = this.stoppedServerRefusal(rollbackInfo.previousVersion, currentVersion, opts.stoppedServerMinimum);
      if (refusal) return { success: false, previousVersion: currentVersion, restoredVersion: currentVersion, message: `Rollback refused: ${refusal}.` };
    }
    // identity-security piece 2c §4: after enrolment, never roll back below the minimum build. The caller gets
    // one plain refusal; lowering the fence first (an owner decision) is the way back.
    const fence = lastVerifiedFenceAt(this.stateDir);
    const fenced = belowFence(rollbackInfo.previousVersion, fence);
    if (fenced.refused) {
      return {
        success: false,
        previousVersion: currentVersion,
        restoredVersion: currentVersion,
        message: `Rollback refused: v${rollbackInfo.previousVersion} is older than this agent's minimum build (${fenced.needed}), which its owner set when enrolling. The owner can lower it first.`,
      };
    }
    // A previous install under custody is never moved or deleted, and a rollback would do one or the other:
    // refuse before any change (docs/specs/rollback-keeps-previous.md).
    {
      const custody = this.previousCustodyHold(path.join(this.stateDir, 'shadow-install.previous'));
      if (custody) {
        return {
          success: false,
          previousVersion: currentVersion,
          restoredVersion: currentVersion,
          message: `Rollback refused: ${custody}. It stays in place until its custody owner removes the custody record beside it.`,
          refused: 'custody',
        };
      }
    }
    const lifecycleFloor = path.join(this.stateDir, 'state', 'codex-lifecycle-downgrade-floor.json');
    // While live delivery records exist, only a manual rollback request may go back, only to the copy on this disk, and only when
    // both builds treat those records the same (deliveryReaderComparison.ts). The records and the floor stay.
    const liveRecords = fs.existsSync(lifecycleFloor);
    const onlyLocalCopy = liveRecords || opts.stoppedServerMinimum !== undefined;
    let comparedGeneration: string | null = null;
    if (liveRecords) {
      const difference = await this.liveDeliveryObstacle(rollbackInfo.previousVersion, currentVersion, opts.reason ?? 'manual', (generation) => { comparedGeneration = generation; });
      if (difference) {
        return {
          success: false,
          previousVersion: currentVersion,
          restoredVersion: currentVersion,
          message: `Rollback refused: live Codex delivery evidence requires the compatibility-projector floor, and ${difference}. Drain the 24-hour tombstone window or ship a forward hotfix.`,
        };
      }
    }
    /** Asked right before the swap, after the last await: what was compared must still be what is there. */
    const assertUnchanged = (): void => {
      if (liveRecords ? readSwapGeneration(this.stateDir) !== comparedGeneration : fs.existsSync(lifecycleFloor)) {
        throw new Error('the installs or the delivery records changed while the rollback was being prepared');
      }
    };
    const prepared = this.prepareDowngrade(rollbackInfo.previousVersion, currentVersion, opts.reason ?? 'manual');
    if (!prepared.ok) {
      return { success: false, previousVersion: currentVersion, restoredVersion: currentVersion, message: prepared.refusal, ...(prepared.code ? { refusal: prepared.code } : {}) };
    }

    // Rollback is also an activation: never mutate the currently runnable
    // installation until the older version passes the same native probe.
    const shadowDir = path.join(this.stateDir, 'shadow-install');
    const candidateDir = path.join(this.stateDir, `shadow-install.pending-${randomUUID()}`);
    const previousDir = path.join(this.stateDir, 'shadow-install.previous');
    let restoredVersion = 'unknown';
    let keepCandidate = false; // a failed swap-back leaves the current install in candidateDir: never delete it
    // threadline-machine-local-pairing-policy item 6: rollback is an activation too, so the
    // restricted-host capability check runs on the exact build about to be promoted, after the
    // last await before promotion (a restriction that starts mid-rollback still refuses).
    const restrictedAtStart = this.hostRestricted();
    let policyRefusal: string | null = null;
    try {
      // Held: the active slot is empty and the predecessor lacks the capability on a restricted
      // host; it is never restored (and the local-copy path below cannot run without an active slot).
      const heldPrevious = this.restoreInterruptedPromotion(restrictedAtStart);
      // The previous install is often a runnable copy of exactly the target, and the only local one. Restore
      // from it when it passes the same checks a fresh install must pass; deleting it to reinstall the same
      // version from the registry would lose it whenever the registry is unreachable.
      let localCopyValid = false;
      if (fs.existsSync(shadowDir) && this.runnableInstallVersion(previousDir) === rollbackInfo.previousVersion) {
        try {
          restoredVersion = await this.validateCandidate(previousDir, rollbackInfo.previousVersion);
          localCopyValid = true;
        } catch (err) {
          console.warn(`[UpdateChecker] The local copy of v${rollbackInfo.previousVersion} failed validation; reinstalling from the registry: ${err instanceof Error ? err.message : String(err)}`);
          restoredVersion = 'unknown';
        }
      }
      if (localCopyValid) {
        await this.ensurePromotionRecovery();
        // The registry copy of the same version carries the same capabilities, so a refusal here is final.
        policyRefusal = this.policyRefusalForCandidate(previousDir, rollbackInfo.previousVersion, restrictedAtStart);
        if (policyRefusal) {
          restoredVersion = 'unknown';
        } else {
          assertUnchanged();
          // Active install aside first: if this stops between the two renames, startup recovery restores the
          // previous install (the target) into the empty active path.
          // Under the swap lock with a generation bump (held-in-service-copy.md).
          guardedSwap(this.stateDir, () => {
            // Another process may have swapped, or a first live record appeared, while this one waited for the lock.
            const changed = (onlyLocalCopy
              && (this.runnableInstallVersion(shadowDir) !== currentVersion || this.runnableInstallVersion(previousDir) !== rollbackInfo.previousVersion))
              || (!liveRecords && fs.existsSync(lifecycleFloor));
            if (changed) {
              throw new Error('the installs changed while the rollback was being prepared');
            }
            fs.renameSync(shadowDir, candidateDir);
            try {
              fs.renameSync(previousDir, shadowDir);
            } catch (swapError) {
              try {
                fs.renameSync(candidateDir, shadowDir);
              } catch (backError) {
                keepCandidate = true;
                throw new Error(`restoring the local copy failed (${swapError instanceof Error ? swapError.message : String(swapError)}), and moving the current install back also failed (${backError instanceof Error ? backError.message : String(backError)}); the current install is kept at ${path.basename(candidateDir)}`);
              }
              throw swapError;
            }
          });
          // candidateDir now holds the version rolled back from; the finally block retires it.
        }
      } else if (onlyLocalCopy) {
        throw new Error('the local copy is missing or failed validation, and a fresh download was not compared with the running build');
      } else {
        fs.mkdirSync(candidateDir, { recursive: true });
        fs.writeFileSync(path.join(candidateDir, 'package.json'), JSON.stringify({ name: 'instar-shadow', private: true }, null, 2));
        await this.npmExec([
          'install', `instar@${rollbackInfo.previousVersion}`,
          '--ignore-scripts',
          '--prefix', candidateDir,
        ], NPM_INSTALL_TIMEOUT_MS);
        await this.npmExec(['rebuild', 'better-sqlite3', '--prefix', candidateDir], 60000);
        if (os.platform() === 'darwin') {
          await this.stripCandidateXattrs(candidateDir);
        }
        restoredVersion = await this.validateCandidate(candidateDir, rollbackInfo.previousVersion);
        await this.ensurePromotionRecovery();
        policyRefusal = this.policyRefusalForCandidate(candidateDir, rollbackInfo.previousVersion, restrictedAtStart);
        if (policyRefusal) {
          restoredVersion = 'unknown';
        } else {
          assertUnchanged();
          // Only now, with a validated replacement in hand, may the leftover go: it can be the
          // local copy of the very version this rollback targets.
          this.retireLeftoverPrevious();
          this.promoteCandidate(candidateDir, heldPrevious);
        }
      }
      if (!policyRefusal && fs.existsSync(previousDir) && !this.previousCustodyHold(previousDir)) {
        try {
          SafeFsExecutor.safeRmSync(previousDir, { recursive: true, force: true, operation: 'UpdateChecker.rollback:retire-previous' });
        } catch (err) {
          console.warn(`[UpdateChecker] Could not retire previous install after rollback: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } catch (err) {
      // D5: the older release never landed, so the set-aside state goes straight back.
      prepared.undo();
      return {
        success: false,
        previousVersion: currentVersion,
        restoredVersion: currentVersion,
        message: keepCandidate
          ? `Rollback failed: ${err instanceof Error ? err.message : String(err)}`
          : `Rollback failed; kept the current install: ${err instanceof Error ? err.message : String(err)}`,
      };
    } finally {
      if (!keepCandidate && fs.existsSync(candidateDir) && (fs.existsSync(shadowDir) || policyRefusal)) {
        SafeFsExecutor.safeRmSync(candidateDir, { recursive: true, force: true, operation: 'UpdateChecker.rollback:cleanup-candidate' });
      }
    }

    if (policyRefusal) {
      // The older release never landed, so the set-aside state goes straight back (D5).
      prepared.undo();
      console.error(`[UpdateChecker] ${policyRefusal}`);
      return { success: false, previousVersion: currentVersion, restoredVersion: currentVersion, message: policyRefusal, refusal: { ...POLICY_REFUSAL } };
    }

    const success = restoredVersion === rollbackInfo.previousVersion;

    if (success) {
      // Clear rollback info after successful rollback
      this.clearRollbackInfo();
    } else {
      prepared.undo();
    }

    return {
      success,
      previousVersion: currentVersion,
      restoredVersion,
      message: success
        ? `Rolled back from v${currentVersion} to v${restoredVersion}.`
        : `Rollback command ran but version is ${restoredVersion} (expected ${rollbackInfo.previousVersion}).`,
    };
  }

  /**
   * Check if rollback is available.
   */
  canRollback(): boolean {
    return this.rollbackTarget('manual') !== null;
  }

  /**
   * What a rollback would go back to. The record counts only while it names the version in the install folder,
   * or, when that folder has no readable install, the running version: an install that did not come through this
   * class leaves an older record behind, and following that would go back past every version since. Otherwise
   * the copy kept beside the install is the target, if it is older, and only for a manual rollback request:
   * one that starts by itself (crash, skew) follows a current record or nothing.
   */
  private rollbackTarget(reason: DowngradeReason): { previousVersion: string; updatedVersion: string; updatedAt: string } | null {
    const recorded = this.getRollbackInfo();
    const current = this.runnableInstallVersion(path.join(this.stateDir, 'shadow-install')) ?? this.getInstalledVersion();
    if (recorded?.updatedVersion === current) return recorded;
    if (reason !== 'manual') return null;
    const kept = this.runnableInstallVersion(path.join(this.stateDir, 'shadow-install.previous'));
    return kept && olderBuild(kept, current) ? { previousVersion: kept, updatedVersion: current, updatedAt: '' } : null;
  }

  /** Why a rollback with a stopped server may not happen, or null. The guards of a running server are not there to ask. */
  private stoppedServerRefusal(target: string, running: string, minimum: string): string | null {
    const installed = this.runnableInstallVersion(path.join(this.stateDir, 'shadow-install'));
    if (installed === null || installed !== running) return `the installed version (${installed ?? 'unreadable'}) is not the one this command belongs to (v${running})`;
    if (!olderBuild(target, running)) return `v${target} is not older than v${running}`;
    if (!versionAtLeast(target, minimum)) return `v${target} is older than v${minimum}, and only a running server can check what that needs`;
    return null;
  }

  /** Why a rollback may not happen while live delivery records exist, or null when nothing stands in the way. */
  private async liveDeliveryObstacle(target: string, running: string, reason: DowngradeReason, comparedAt: (generation: string) => void): Promise<string | null> {
    if (reason !== 'manual') return 'a rollback that starts by itself is not allowed then';
    const active = path.join(this.stateDir, 'shadow-install');
    const previous = path.join(this.stateDir, 'shadow-install.previous');
    if (this.runnableInstallVersion(active) !== running) return 'the installed version is not the one that is running';
    if (this.runnableInstallVersion(previous) !== target) return `there is no local copy of v${target} to compare`;
    try {
      comparedAt(readSwapGeneration(this.stateDir));
    } catch (err) {
      // @silent-fallback-ok (fail-closed): without a readable generation a later swap could not be noticed.
      return `the state of the installs could not be read (${err instanceof Error ? err.message : String(err)})`;
    }
    const builtFiles = (slot: string): string => path.join(slot, 'node_modules', 'instar', 'dist');
    return deliveryReadersDiffer(builtFiles(active), builtFiles(previous));
  }

  /**
   * Get rollback info (previous version, current version, when the update happened).
   */
  getRollbackInfo(): { previousVersion: string; updatedVersion: string; updatedAt: string } | null {
    if (!fs.existsSync(this.rollbackFile)) return null;
    try {
      return JSON.parse(fs.readFileSync(this.rollbackFile, 'utf-8'));
    } catch {
      // @silent-fallback-ok — rollback info optional
      return null;
    }
  }

  /**
   * Fetch human-readable changelog from GitHub releases, falling back to
   * recent commit messages if no release exists for this version.
   */
  async fetchChangelog(version: string): Promise<string | undefined> {
    // Try GitHub release first
    try {
      const tag = version.startsWith('v') ? version : `v${version}`;
      const response = await fetch(`${GITHUB_RELEASES_URL}/tags/${tag}`, {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'instar-update-checker',
        },
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        const release = await response.json() as { body?: string; name?: string };
        if (release.body) {
          const summary = release.body.slice(0, 500);
          return summary.length < release.body.length ? summary + '...' : summary;
        }
        if (release.name) return release.name;
      }
    } catch {
      // @silent-fallback-ok — changelog fetch optional
    }

    // Fallback: fetch recent commits from GitHub
    try {
      const response = await fetch(
        'https://api.github.com/repos/JKHeadley/instar/commits?per_page=5',
        {
          headers: {
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'instar-update-checker',
          },
          signal: AbortSignal.timeout(10000),
        }
      );

      if (response.ok) {
        const commits = await response.json() as Array<{ commit: { message: string } }>;
        if (commits.length > 0) {
          const lines = commits
            .map(c => {
              // Take first line of commit message only
              const firstLine = c.commit.message.split('\n')[0];
              return `• ${firstLine}`;
            })
            .join('\n');
          return `Recent changes:\n${lines}`;
        }
      }
    } catch {
      // @silent-fallback-ok — GitHub commits API optional
    }

    return undefined;
  }

  /**
   * Get the last check result without hitting npm.
   */
  getLastCheck(): UpdateInfo | null {
    if (!fs.existsSync(this.stateFile)) return null;
    try {
      return JSON.parse(fs.readFileSync(this.stateFile, 'utf-8'));
    } catch {
      // @silent-fallback-ok — last check state, will re-check
      return null;
    }
  }

  /**
   * Get the currently installed version from package.json.
   *
   * IMPORTANT: Returns the version that was on disk when first called (cached).
   * This represents the RUNNING process version. After `npm install -g` updates
   * files in-place, the disk version changes but the running code doesn't.
   * Without caching, check() would see "no update available" after an install,
   * causing applyUpdate() to return restartNeeded:false even though the running
   * process needs a restart.
   */
  getInstalledVersion(): string {
    if (this.cachedInstalledVersion !== null) {
      return this.cachedInstalledVersion;
    }

    try {
      // Try to find instar's package.json relative to this module
      const pkgPath = path.resolve(
        __dirname,
        '..', '..', 'package.json'
      );
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        const version = pkg.version || '0.0.0';
        this.cachedInstalledVersion = version;
        return version;
      }
    } catch { /* @silent-fallback-ok — version read defaults to 0.0.0 */ }

    this.cachedInstalledVersion = '0.0.0';
    return this.cachedInstalledVersion;
  }

  /**
   * Read the LIVE version of the shadow install on disk, UNCACHED.
   *
   * Distinct from getInstalledVersion(), which caches the version the running
   * process booted with. After a successful apply the shadow on disk holds the
   * new version; if it later REVERTS (e.g., crash-loop collateral or a partial
   * re-install) while `lastAppliedVersion` still records the new version, the
   * updater is "stranded" — it believes it is current and stops re-applying.
   * Comparing this live read against lastAppliedVersion surfaces that strand.
   * Returns null when the shadow package.json cannot be read.
   */
  getShadowInstalledVersion(): string | null {
    try {
      const pkgPath = path.join(
        this.stateDir, 'shadow-install', 'node_modules', 'instar', 'package.json'
      );
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        return typeof pkg.version === 'string' ? pkg.version : null;
      }
    } catch { /* @silent-fallback-ok — shadow version read is best-effort */ }
    return null;
  }

  /**
   * Strip macOS extended attributes from a candidate install WITHOUT holding the server's
   * event loop. A recursive xattr walks the whole candidate tree: under load it blocked the
   * server for 39.8s in one update, long enough to fail health checks and lapse the lease.
   * Output is discarded rather than buffered: xattr can print one error per file for a
   * kernel-protected attribute, which would overflow execFile's buffer and kill it midway.
   * Every failure stays non-fatal, because the attribute may be absent or kernel-protected.
   */
  private async stripCandidateXattrs(candidateDir: string): Promise<void> {
    for (const attr of ['com.apple.quarantine', 'com.apple.provenance']) {
      await new Promise<void>((resolve) => {
        const child = spawn('xattr', ['-rd', attr, candidateDir], { stdio: 'ignore', timeout: XATTR_STRIP_TIMEOUT_MS });
        child.once('error', () => resolve()); // @silent-fallback-ok: non-fatal by design, see above
        child.once('close', (_code, signal) => {
          if (signal) console.warn(`[UpdateChecker] xattr cleanup for ${attr} stopped early (${signal}); continuing to candidate validation`);
          resolve();
        });
      });
    }
  }

  /**
   * The Node binary that will run the agent after the update: the agent's own
   * runtime link when it exists, otherwise the current process. validateCandidate
   * loads the native binding with this same binary, so every native build must
   * target it.
   */
  private resolveRuntimeNode(): string {
    const nodeSymlink = path.join(this.stateDir, 'bin', 'node');
    return fs.existsSync(nodeSymlink) ? nodeSymlink : process.execPath;
  }

  /**
   * How to run npm so that a native rebuild targets the runtime Node's ABI.
   *
   * `npm` is a `#!/usr/bin/env node` script: it, node-gyp and prebuild-install all
   * run under whichever `node` is first on PATH, and node-gyp compiles for THAT
   * node's ABI. On a machine where Homebrew or a version manager puts a different
   * Node major first on the server's PATH (Echo Studio, 2026-11-20: Homebrew Node 22,
   * ABI 127, ahead of the agent's Node 24, ABI 137), the rebuilt better-sqlite3
   * binding never loads under the runtime node and every update is kept back.
   *
   * So: run the runtime node's own `npm-cli.js` with the runtime node, put the
   * runtime node's directory first on PATH (node-gyp and lifecycle scripts resolve
   * bare `node` to it), and point node-gyp at the runtime's bundled headers via
   * `npm_config_nodedir` when they are present (official tarball layout), which
   * also saves a header download. Without a bundled npm, `npm` from PATH is used
   * under the same PATH prefix, and the fallback is logged.
   */
  private npmForRuntime(): { cmd: string; prefixArgs: string[]; env: NodeJS.ProcessEnv; note: string | null } {
    const runtime = this.resolveRuntimeNode();
    let realNode = runtime;
    try { realNode = fs.realpathSync(runtime); } catch { /* keep the link path: PATH lookup still finds it */ }
    const nodeDir = path.dirname(realNode);
    const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
    const inherited = (process.env[pathKey] ?? '').split(path.delimiter).filter((d) => d && d !== nodeDir);
    const env: NodeJS.ProcessEnv = { ...process.env, [pathKey]: [nodeDir, ...inherited].join(path.delimiter) };
    const installPrefix = path.dirname(nodeDir);
    if (fs.existsSync(path.join(installPrefix, 'include', 'node', 'node_version.h'))) {
      env.npm_config_nodedir = installPrefix;
    }
    const npmCli = this.findBundledNpmCli(nodeDir);
    if (npmCli) return { cmd: realNode, prefixArgs: [npmCli], env, note: null };
    return {
      cmd: 'npm', prefixArgs: [], env,
      note: `No npm is bundled beside the runtime node ${realNode}; using npm from PATH (with ${nodeDir} placed first on PATH so its node-gyp still targets the runtime node)`,
    };
  }

  /** npm-cli.js shipped with the node in `nodeDir` (official tarball or Windows layout), or null. */
  private findBundledNpmCli(nodeDir: string): string | null {
    const candidates = [
      path.join(nodeDir, 'npm'),
      path.join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
      path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    ];
    for (const candidate of candidates) {
      try {
        const real = fs.realpathSync(candidate);
        if (real.endsWith('.js') && fs.statSync(real).isFile()) return real;
      } catch { /* @silent-fallback-ok: this candidate path is not this node layout; try the next one */ }
    }
    return null;
  }

  /** Run npm for a candidate install under the runtime node (npmForRuntime). */
  private npmExec(args: string[], timeoutMs: number, maxBuffer?: number): Promise<string> {
    const npm = this.npmForRuntime();
    if (npm.note) console.warn(`[UpdateChecker] ${npm.note}`);
    // The step name is the npm subcommand and its package, e.g. "npm install instar@1.3.2162".
    return this.execAsync(npm.cmd, [...npm.prefixArgs, ...args], timeoutMs, maxBuffer, npm.env, `npm ${args[0]}${args[1] ? ` ${args[1]}` : ''}`);
  }

  /**
   * Run a command asynchronously, returning trimmed stdout. The time limit is enforced by a separate
   * watchdog process that stops the command's whole process group (deadlineExec.ts), so it holds even
   * while this server's event loop is blocked. The error names the step and the limit.
   */
  private execAsync(cmd: string, args: string[], timeoutMs: number, maxBuffer = 1024 * 1024, env?: NodeJS.ProcessEnv, label?: string): Promise<string> {
    const step = label ?? [path.basename(cmd), args[0]].filter(Boolean).join(' ');
    return runWithDeadline(cmd, args, { timeoutMs, maxBuffer, env, label: step });
  }

  /**
   * Simple semver comparison — is `a` newer than `b`?
   */
  private isNewer(a: string, b: string): boolean {
    // Extract major.minor.patch, ignoring pre-release suffixes
    const semverRe = /^(\d+)\.(\d+)\.(\d+)/;
    const matchA = semverRe.exec(a);
    const matchB = semverRe.exec(b);
    if (!matchA || !matchB) return false;

    for (let i = 1; i <= 3; i++) {
      const va = Number(matchA[i]);
      const vb = Number(matchB[i]);
      if (va > vb) return true;
      if (va < vb) return false;
    }
    return false;
  }

  private saveState(info: UpdateInfo): void {
    const dir = path.dirname(this.stateFile);
    fs.mkdirSync(dir, { recursive: true });
    // Atomic write: unique temp filename to prevent concurrent corruption
    const tmpPath = this.stateFile + `.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(info, null, 2));
      fs.renameSync(tmpPath, this.stateFile);
    } catch (err) {
      try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/core/UpdateChecker.ts:625' }); } catch { /* ignore */ }
      throw err;
    }
  }

  private saveRollbackInfo(previousVersion: string, updatedVersion: string): void {
    const dir = path.dirname(this.rollbackFile);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.rollbackFile, JSON.stringify({
      // Development cuts are never on npm. Both another development cut and
      // the first official update must retain a registry-installable rollback
      // target rather than recording an unpublished prerelease.
      previousVersion: previousVersion.replace(/-dev\.\d+\.[a-f0-9]{12}$/, ''),
      ...(previousVersion.includes('-dev.') ? { previousDevelopmentVersion: previousVersion } : {}),
      updatedVersion,
      updatedAt: new Date().toISOString(),
    }, null, 2));
  }

  private clearRollbackInfo(): void {
    if (fs.existsSync(this.rollbackFile)) {
      SafeFsExecutor.safeUnlinkSync(this.rollbackFile, { operation: 'src/core/UpdateChecker.ts:643' });
    }
  }
}
