/**
 * Round-9 D87 (and L9-P1): hand the provisional Antigravity slot over to the
 * real agent id once the wizard has named the agent, BEFORE the server's first
 * boot.
 *
 * The pre-wizard signs slot 1 in under `~/.instar/accounts/setup-<hex>/` and
 * registers the Google browser profile as `google-setup-<hex>`. When the
 * wizard names the agent, both folders move by ONE atomic same-volume
 * `rename(2)` each:
 *
 *   accounts/<provisional>/antigravity-cli-1 → accounts/<real>/antigravity-cli-1
 *   state/playwright-profiles/google-<provisional> → state/playwright-profiles/google-<real>
 *
 * A whole-folder same-volume rename is not a credential copy: no token is read,
 * copied or rewritten (clause 6). Across volumes the hand-over REFUSES and the
 * person signs in again; it never copies.
 *
 * Round-10 P19: the agent name must match the agent-id grammar
 * (AgentRegistry.validateAgentName) or nothing moves. A slot folder that
 * already exists under the real agent is never merged or overwritten: the
 * hand-over uses the NEXT FREE slot number (antigravity-cli-2, -3, ...) and the
 * pool row records that folder. The Google browser profile is CLOSED before it
 * moves (chrome-close.sh), and a profile still holding Chrome's SingletonLock
 * is refused rather than moved under a running browser.
 *
 * After the rename: the pool row is pointed at the new folder (a port), the
 * Time Machine exclusion is re-checked with `tmutil isexcluded` (re-added when
 * missing), the slot folder's 0700 mode is re-applied and verified, and the
 * toolless manifest is re-checked against the new path (a port). Any after-step
 * failure is reported, never silently passed.
 *
 * Every rename is recorded in SafeFsExecutor's audit trail through
 * `SafeFsExecutor.safeRenameDirSync` when that funnel offers a slot-hand-over
 * scope; until it does, `rename` is the injected port (production: fs.renameSync
 * after the same-volume check here), documented in requests-D.md (A16).
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ensureAgySlotFolder, ensureSlotBackupExclusion, type BackupExclusionOutcome } from '../../providers/adapters/antigravity-cli/slotFolder.js';
import { provisionalGoogleProfileId, provisionalGoogleProfileDir } from './agyPreWizard.js';
import { validateAgentName } from '../../core/AgentRegistry.js';
import { SafeFsExecutor } from '../../core/SafeFsExecutor.js';
import { describeFailureSafely } from '../../core/safeErrorDetail.js';

export interface SlotHandoverPorts {
  /** Point the pool row (configHome) at the new folder. */
  updatePoolRow: (input: { from: string; to: string; provisionalAgentId: string; realAgentId: string }) => Promise<void> | void;
  /** Re-check the toolless manifest against the new path; false = drift (repair queue). */
  recheckManifest: (toollessHome: string) => Promise<boolean> | boolean;
  /** The atomic rename (production: fs.renameSync). */
  rename?: (from: string, to: string) => void;
  /** tmutil exclusion check (tests inject). */
  ensureExcluded?: (slotDir: string) => Promise<BackupExclusionOutcome>;
  /**
   * Round-11 P24: re-run the identity probe on each moved home (tools, then
   * toolless) against the Google account setup signed in. Anything but 'match'
   * fails the hand-over's after-steps (an unverified probe is never a pass).
   * Production: policy.verifyAgyHomeIdentity(agyPath, home, email).
   */
  verifyIdentity?: (home: string, expectedEmail: string | null) => Promise<'match' | 'mismatch' | 'unverified'>;
  /** P19: close the browser profile before it moves (production: chrome-close.sh <abs dir>). */
  closeProfile?: (profileDir: string) => Promise<void> | void;
  /** The accounts root (tests); production ~/.instar/accounts. */
  accountsRoot?: string;
  log?: (line: string) => void;
}

export type SlotHandoverResult =
  | { ok: true; slotDir: string; profileDir: string | null; exclusion: BackupExclusionOutcome; manifestOk: boolean; identity: 'match' | 'not-probed' }
  | { ok: false; reason: 'cross-volume' | 'destination-exists' | 'missing-source' | 'same-id' | 'after-step-failed' | 'invalid-agent-name' | 'no-free-slot' | 'profile-open'; message: string };

export const AGY_SLOT_DIRNAME = 'antigravity-cli-1';
/** Highest slot number the hand-over will try before refusing. */
export const AGY_HANDOVER_MAX_SLOT = 32;

/** The first `antigravity-cli-<n>` under the agent's accounts folder that does not exist. */
export function nextFreeAgySlot(accountsRoot: string, agentId: string): string | null {
  for (let n = 1; n <= AGY_HANDOVER_MAX_SLOT; n++) {
    const p = path.join(accountsRoot, agentId, `antigravity-cli-${n}`);
    if (!fs.existsSync(p)) return p;
  }
  return null;
}

/** Chrome holds this link while a profile is open. */
function profileIsOpen(profileDir: string): boolean {
  try { fs.lstatSync(path.join(profileDir, 'SingletonLock')); return true; } catch { return false; }
}

function devOf(p: string): number { return fs.statSync(p).dev; }

/** Nearest existing ancestor (the destination's parent may not exist yet). */
function existingAncestor(p: string): string {
  let cur = p;
  while (!fs.existsSync(cur)) {
    const up = path.dirname(cur);
    if (up === cur) break;
    cur = up;
  }
  return cur;
}

function renameSameVolume(from: string, to: string, rename: (a: string, b: string) => void): SlotHandoverResult | null {
  if (!fs.existsSync(from)) return { ok: false, reason: 'missing-source', message: `The signed-in folder ${from} is missing, so Antigravity needs to be signed in again.` };
  if (fs.existsSync(to)) return { ok: false, reason: 'destination-exists', message: `${to} already exists; setup will not merge or overwrite it. Sign Antigravity in again for this agent.` };
  if (devOf(from) !== devOf(existingAncestor(path.dirname(to)))) {
    return { ok: false, reason: 'cross-volume', message: 'The agent\'s folder is on a different disk from the sign-in setup made, and a sign-in is never copied between disks. Sign Antigravity in again for this agent.' };
  }
  fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
  rename(from, to);
  return null;
}

export async function handOverProvisionalSlot(
  input: { provisionalAgentId: string; realAgentId: string; stateDir: string; googleAccount?: string | null },
  ports: SlotHandoverPorts,
): Promise<SlotHandoverResult> {
  const log = ports.log ?? (() => undefined);
  if (input.provisionalAgentId === input.realAgentId) return { ok: false, reason: 'same-id', message: 'nothing to hand over' };
  if (!validateAgentName(input.realAgentId)) {
    return { ok: false, reason: 'invalid-agent-name', message: `"${input.realAgentId}" is not a valid agent name (letters, numbers, dashes and underscores), so Antigravity's sign-in was not moved. Sign Antigravity in again once the agent has a valid name.` };
  }
  const root = ports.accountsRoot ?? path.join(os.homedir(), '.instar', 'accounts');
  const rename = ports.rename ?? ((a: string, b: string) => fs.renameSync(a, b));
  const fromSlot = path.join(root, input.provisionalAgentId, AGY_SLOT_DIRNAME);
  // P19: never merge onto an existing slot — take the next free one.
  const toSlot = nextFreeAgySlot(root, input.realAgentId);
  if (!toSlot) return { ok: false, reason: 'no-free-slot', message: `This agent already has ${AGY_HANDOVER_MAX_SLOT} Antigravity slots, so the new sign-in was not moved. Sign Antigravity in again from the agent.` };

  // Check BOTH moves before doing either, so a refusal leaves everything as it was.
  const fromProfile = provisionalGoogleProfileDir(input.stateDir, provisionalGoogleProfileId(input.provisionalAgentId));
  const toProfile = provisionalGoogleProfileDir(input.stateDir, provisionalGoogleProfileId(input.realAgentId));
  const profileMoves = fs.existsSync(fromProfile);
  if (profileMoves) {
    try { await ports.closeProfile?.(fromProfile); } catch { /* @silent-fallback-ok — the lock check below decides */ }
    if (profileIsOpen(fromProfile)) return { ok: false, reason: 'profile-open', message: 'The Google browser window from setup is still open, so nothing was moved. Close it and run setup again.' };
    if (fs.existsSync(toProfile)) return { ok: false, reason: 'destination-exists', message: `${toProfile} already exists; setup will not overwrite a browser profile.` };
    if (devOf(fromProfile) !== devOf(existingAncestor(path.dirname(toProfile)))) return { ok: false, reason: 'cross-volume', message: 'The browser profile and the agent folder are on different disks. Sign in to Google again for this agent.' };
  }

  const refused = renameSameVolume(fromSlot, toSlot, rename);
  if (refused) return refused;
  log(`  Antigravity's sign-in moved to this agent (${input.realAgentId}).`);
  if (profileMoves) rename(fromProfile, toProfile);
  try { SafeFsExecutor.safeRmdirSync(path.join(root, input.provisionalAgentId), { operation: 'setup-wizard/agySlotHandover:remove-empty-provisional-dir' }); } catch { /* @silent-fallback-ok — other files may remain */ }

  const afterStepFailed = (detail: string): SlotHandoverResult => ({
    ok: false,
    reason: 'after-step-failed',
    message: `The sign-in moved, but a follow-up check failed: ${detail}`,
  });
  try {
    await ports.updatePoolRow({ from: fromSlot, to: toSlot, provisionalAgentId: input.provisionalAgentId, realAgentId: input.realAgentId });
    ensureAgySlotFolder(toSlot);
    const mode = fs.statSync(toSlot).mode & 0o777;
    if (mode !== 0o700) return afterStepFailed(`The slot folder has mode ${mode.toString(8)}. It requires mode 700.`);
    const exclusion = await (ports.ensureExcluded ?? ((d: string) => ensureSlotBackupExclusion(d)))(toSlot);
    if (exclusion.state === 'failed') {
      return afterStepFailed('Time Machine could not exclude the Antigravity slot from backups.');
    }
    const manifestOk = await ports.recheckManifest(path.join(toSlot, 'toolless'));
    if (!manifestOk) log('  The review home\'s file list changed during the move; it is queued for repair before any review runs.');
    let identity: 'match' | 'not-probed' = 'not-probed';
    if (ports.verifyIdentity) {
      for (const home of [path.join(toSlot, 'tools'), path.join(toSlot, 'toolless')]) {
        if (!fs.existsSync(home)) continue;
        const v = await ports.verifyIdentity(home, input.googleAccount ?? null);
        if (v !== 'match') {
          return afterStepFailed(v === 'mismatch'
            ? 'Antigravity reported a sign-in account mismatch.'
            : 'The Antigravity sign-in is unverified.');
        }
      }
      identity = 'match';
    }
    return { ok: true, slotDir: toSlot, profileDir: profileMoves ? toProfile : null, exclusion, manifestOk, identity };
  } catch (err) {
    return afterStepFailed(describeFailureSafely(err));
  }
}
