/**
 * Account follow-me for Antigravity accounts (spec antigravity-ai-pro-lane §3.3, §10).
 *
 * Follow-me PERFORMS the sign-in of every Antigravity account on every pool machine
 * where antigravity-cli is enabled (round-6 D22, round-7 D59) — it does not offer it.
 * It always runs the agy SIGN-IN on that machine (§3.3, `runAgyCliSignIn`) and never
 * copies a login: agy's OAuth token is never read, copied or moved (Google terms
 * clause 6; T1, T4).
 *
 * `ensureAgyHomes` (D56) is the one sweep behind it: at boot, when enabledFrameworks
 * gains antigravity-cli, after every §3.4 upgrade, and after follow-me adds a row.
 * It walks every slot and both purposes (review = toolless, work = tools) and starts
 * the §3.3 sign-in for any home without a login, deduped per home with a back-off of
 * 1 h doubling to 24 h. It is also the migration step for slots made under the
 * one-home layout (their work home is missing). On a machine where agy has no
 * supported install path it books "not installable here" to the repair queue (D54);
 * on a new machine the chain is the account's Google browser profile first
 * (/subscription-signin, vaulted password + authenticator code), then the agy
 * sign-in; the owner is asked only for a physical step.
 *
 * The new slot keeps the §3.1 layout — `<slot folder>/toolless` is the agy HOME — so the
 * quota state, run logs and review workspaces land inside the slot folder, which is
 * created 0700 and excluded from Time Machine.
 */
import path from 'node:path';
import { agyHomeForPurpose, type AgyHomePurpose } from './config.js';
import { AGY_POOL_FRAMEWORK } from './quotaFailover.js';

/** The home-folder prefix of a follow-me Antigravity slot on the target machine. */
export const AGY_FOLLOW_ME_SLOT_PREFIX = '.antigravity-followme-';

export interface FollowMeEnrolmentPlan {
  /** Always a fresh sign-in on the target machine; there is no copy method. */
  method: 'sign-in';
  /** The slot folder (0700, Time Machine excluded). */
  slotFolder: string;
  /** The agy HOME inside it (what the pool row records as configHome). */
  configHome: string;
  /** The review (toolless) home — the same as configHome (§3.1). */
  reviewHome: string;
  /** The work (tools) home, derived from the slot folder. */
  workHome: string;
}

/** True for the frameworks whose follow-me must never move a credential. */
export function followMeNeverCopiesCredential(framework: string | undefined): boolean {
  return framework === AGY_POOL_FRAMEWORK;
}

/**
 * The follow-me plan for an Antigravity account on THIS machine, or null for any other
 * framework (which keeps its existing follow-me path).
 */
export function agyFollowMeEnrolmentPlan(
  framework: string | undefined,
  accountId: string,
  homedir: string,
): FollowMeEnrolmentPlan | null {
  if (framework !== AGY_POOL_FRAMEWORK) return null;
  const safe = accountId.replace(/[^a-z0-9-]/gi, '-');
  const slotFolder = path.join(homedir, `${AGY_FOLLOW_ME_SLOT_PREFIX}${safe}`);
  const configHome = path.join(slotFolder, 'toolless');
  return {
    method: 'sign-in',
    slotFolder,
    configHome,
    reviewHome: agyHomeForPurpose(configHome, 'review'),
    workHome: agyHomeForPurpose(configHome, 'work'),
  };
}

// ── ensureAgyHomes (D22, D54, D56) ───────────────────────────────────────────

/** How agy installs on a platform (D54). `none` = no supported install path. */
export type AgyInstallSupport = 'brew-cask' | 'none';

/** agy 1.5.x ships a signed macOS Homebrew cask; no other platform has a verified install path yet. */
export function agyInstallSupport(platform: NodeJS.Platform): AgyInstallSupport {
  return platform === 'darwin' ? 'brew-cask' : 'none';
}

export const AGY_HOME_SIGNIN_BACKOFF_MIN_MS = 60 * 60_000;
export const AGY_HOME_SIGNIN_BACKOFF_MAX_MS = 24 * 60 * 60_000;

/** Per-home back-off state (persisted by the caller). */
export interface AgyHomeSweepState { [home: string]: { lastStartMs: number; failures: number } }

/** Back-off after `failures` failed starts: 1 h, 2 h, 4 h … capped at 24 h. */
export function agyHomeSignInBackoffMs(failures: number): number {
  if (failures <= 0) return 0;
  return Math.min(AGY_HOME_SIGNIN_BACKOFF_MAX_MS, AGY_HOME_SIGNIN_BACKOFF_MIN_MS * 2 ** (failures - 1));
}

export interface AgyAccountRow { id: string; email: string; framework?: string; configHome?: string | null }

export interface EnsureAgyHomesInput {
  agentId: string;
  /** This machine's pool rows. */
  localRows: readonly AgyAccountRow[];
  /** Antigravity rows peers hold (follow-me, D22): matched to local rows by framework + email. */
  peerRows?: readonly AgyAccountRow[];
  /** antigravity-cli is enabled on this machine (D59). */
  enabled: boolean;
  platform: NodeJS.Platform;
  homedir: string;
  nowMs: number;
  state: AgyHomeSweepState;
  isSignedIn: (home: string) => boolean;
  /** Add a local pool row for a follow-me slot (returns the row). */
  addFollowMeRow: (plan: FollowMeEnrolmentPlan, peer: AgyAccountRow) => AgyAccountRow;
  /** Make sure the account's Google browser profile exists (/subscription-signin); false = not yet. */
  ensureBrowserProfile: (row: AgyAccountRow) => Promise<boolean>;
  /** Start the §3.3 sign-in of one home; resolves true when it signed in. */
  startSignIn: (row: AgyAccountRow, home: string, purpose: AgyHomePurpose) => Promise<boolean>;
  /** Agent repair queue (never Needs-you). */
  repair: (item: { key: string; detail: string }) => void;
}

export interface EnsureAgyHomesResult {
  checked: number;
  started: string[];
  skippedBackoff: string[];
  addedFollowMe: string[];
  notInstallable: boolean;
}

const norm = (e: string | null | undefined): string => (e ?? '').trim().toLowerCase();

/**
 * D56: every slot, both purposes; any home without a login gets the §3.3 sign-in
 * (deduped per home, back-off 1 h doubling to 24 h). D22: peers' Antigravity
 * accounts this machine lacks get a follow-me slot and are signed in here, not
 * offered. D54: no install path → one "not installable here" repair item.
 * Mutates `state`; the caller persists it.
 */
export async function ensureAgyHomes(input: EnsureAgyHomesInput): Promise<EnsureAgyHomesResult> {
  const result: EnsureAgyHomesResult = { checked: 0, started: [], skippedBackoff: [], addedFollowMe: [], notInstallable: false };
  if (!input.enabled) return result;
  if (agyInstallSupport(input.platform) === 'none') {
    result.notInstallable = true;
    input.repair({ key: `antigravity-not-installable:${input.platform}`, detail: `Antigravity has no supported install path on ${input.platform}; this machine serves no Antigravity work` });
    return result;
  }
  const rows: AgyAccountRow[] = input.localRows.filter((r) => r.framework === AGY_POOL_FRAMEWORK && r.configHome);
  const localEmails = new Set(rows.map((r) => norm(r.email)));
  for (const peer of input.peerRows ?? []) {
    if (peer.framework !== AGY_POOL_FRAMEWORK || !peer.email || localEmails.has(norm(peer.email))) continue;
    const plan = agyFollowMeEnrolmentPlan(peer.framework, peer.id, input.homedir);
    if (!plan) continue;
    const added = input.addFollowMeRow(plan, peer);
    rows.push(added);
    localEmails.add(norm(peer.email));
    result.addedFollowMe.push(added.id);
  }
  for (const row of rows) {
    for (const purpose of ['review', 'work'] as const) {
      const home = agyHomeForPurpose(row.configHome!, purpose);
      result.checked++;
      if (input.isSignedIn(home)) { delete input.state[home]; continue; }
      const st = input.state[home];
      if (st && input.nowMs - st.lastStartMs < agyHomeSignInBackoffMs(st.failures)) { result.skippedBackoff.push(home); continue; }
      input.state[home] = { lastStartMs: input.nowMs, failures: st?.failures ?? 0 };
      result.started.push(home);
      let ok = false;
      try {
        // The chain on a new machine (D54): the Google browser profile first, then agy.
        ok = (await input.ensureBrowserProfile(row)) && (await input.startSignIn(row, home, purpose));
      } catch {
        ok = false; // @silent-fallback-ok — counted as a failure; the back-off spaces the retries
      }
      if (ok) delete input.state[home];
      else input.state[home] = { lastStartMs: input.nowMs, failures: (st?.failures ?? 0) + 1 };
    }
  }
  return result;
}
