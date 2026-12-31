import { ORIGIN_LOCAL_BACKUP_PREFIXES } from '../messaging/telegram-origin/OriginLocalPaths.js';
import { KEY_MATERIAL_BACKUP_PREFIXES, PRIVATE_IMPORT_DIRECTORIES } from './keyMaterialPaths.js';
/**
 * Backup Manager — snapshot and restore agent state files.
 *
 * Creates timestamped snapshots of identity/memory files (AGENT.md, USER.md,
 * MEMORY.md, jobs.json, jobs/, scripts/, users.json, relationships/) for recovery.
 *
 * Security:
 *   - config.json is NEVER backed up (contains secrets)
 *   - Manifest integrity hash prevents poisoning
 *   - Snapshot ID validation prevents directory traversal
 *   - Session guard prevents restore during active sessions
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AgentTrustProfile } from '../threadline/AgentTrustManager.js';
import type { BackupSnapshot, BackupConfig } from './types.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { copyDatabaseFile, copyFileCloningLarge } from './cloneLargeFile.js';
import { JOB_FOLDERS, describeJobFiles, inJobFolder, planJobFiles, staysInside, withNewHome } from './jobFilesForBackup.js';
import { writeRestoreMarker } from './restoreMarker.js';
import { mergeDefaults } from './mergeDefaults.js';
import { resolveDevAgentGate } from './devAgentGate.js';
import { askForDocuments, copyDocuments } from '../documents/backup.js';
import { CONVERSATION_FILES, CONVERSATIONS, restoreConversations, whileNobodyWrites } from './conversationsBackup.js';

const SNAPSHOT_ID_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{6}Z(-\d+)?$/;
const TRUST_PROFILES = 'threadline/trust-profiles.json';
const BLOCKED_FILES = new Set(['config.json', 'secrets', 'machine']);

// Prefix-based blocklist with path.normalize().startsWith() semantics.
// BLOCKED_FILES has equality semantics only — a user-added `includeFiles` entry
// like `.instar/secrets/pr-gate/tokens.json` would pass its basename (tokens.json)
// and full-entry (.instar/secrets/...) checks, then ship secrets into a backup
// snapshot that git-sync replicates to paired machines. This prefix set is the
// defense against that failure mode. Any entry under one of these prefixes is
// skipped during snapshot creation regardless of config source.
const BLOCKED_PATH_PREFIXES = new Set([
  'logs/studio-serving-trace',
  '.instar/logs/studio-serving-trace',
  ...ORIGIN_LOCAL_BACKUP_PREFIXES,
  // Numbered identity updates belong to the local writer, including incomplete pairs.
  'state/identity-fence/',
  '.instar/state/identity-fence/',
  // Key material (a2a-single-agent-identity §5.3), in BOTH spellings the set
  // uses: an operator adding `identity.json` to `backup.includeFiles` must not
  // ship the agent's private key in a snapshot that git-sync replicates.
  // Stated cost: a lone machine's only identity recovery is then
  // `init --standalone` + peer re-pins. Same source list as the file routes'
  // never-served deny, the gitignore entries and the sync classifier.
  ...KEY_MATERIAL_BACKUP_PREFIXES,
  '.instar/secrets/',
  // Chrome profiles hold session cookies and the Linux driver's state names live processes on one
  // machine; a restored auto-install file would also start a root install on another machine.
  'state/playwright-profiles/',
  'state/xdrive/',
  // Team access (team-roles-and-access §7): an ordinary restore must not roll back who has access.
  // /mobile/team/restore is the only way back.
  'state/team-access/',
  'state/team-access-last-good/',
  '.instar/state/team-access/',
  '.instar/state/team-access-last-good/',
  // Instar Documents (instar-document-viewer §3.4): snapshots would copy every version synchronously and a
  // restore could bring purged text back or undo a move. The copy beside the snapshots is the way back (documents/backup.ts).
  'documents/',
  '.instar/documents/',
  'backups/documents/',
  '.instar/backups/documents/',
  '.instar/state/playwright-profiles/',
  '.instar/state/xdrive/',
  // Project apps part 2 (project-apps-sandbox §3.2): the per-machine app key file. Keys are never
  // backed up, so a restored backup cannot read data the owner erased (a restore re-fetches live keys).
  'state/project-app-keys.json',
  '.instar/state/project-app-keys.json',
  // includeFiles entries resolve RELATIVE TO stateDir (sourcePath = path.join(stateDir,
  // entry)), so the project-relative '.instar/secrets/' spelling above never matched a
  // stateDir-relative 'secrets/…' entry: `includeFiles: ['secrets/passkeys/']` or
  // ['secrets/config.secrets.enc'] was copied into snapshots. The whole secrets tree —
  // shared vault, agent-held passkey store, pending mint records, passkey browser
  // profiles — is machine-local and never backed up (agent-held-google-passkey §3.1).
  'secrets/',
  // Durable Inbound Message Queue (spec §5.5): the custody store + sidecars +
  // quarantined copies are in-flight per-machine state — restoring them to a
  // new machine would claim custody the new machine never took. Unconditional
  // (NOT the remediation-gated F-7 list). stateDir-relative prefixes, matching
  // how includeFiles entries resolve (sourcePath = path.join(stateDir, entry)).
  'state/pending-inbound.',
  // User Intent Alignment (docs/specs/user-intent-alignment.md §2): per-source quote keys never enter a backup,
  // so a deleted source's words cannot come back from a snapshot.
  'intent-alignment-keys/',
  'state/pending-inbound-quarantine/',
  // A2A inbound message-id ledger (docs/specs/a2a-inbound-id-ledger.md): per-
  // machine in-flight dedup state, never copied between machines.
  'state/a2a-inbound-ids.',
  // Parallel-Hand PR Lease (spec parallel-hand-pr-lease §8): the lease store is
  // ephemeral per-machine coordination state (TTL-bounded, self-healing). Restoring
  // it to another machine would resurrect a stale lease as "live" — a regression.
  // Safe to lose (reconstructed on demand). stateDir-relative prefix.
  'state/pr-hand-leases.json',
  // Line Steward fence records (test-machine-version-self-heal A2): a record is meaningful only beside
  // the config it binds to; a restored or synced foreign copy must never become a fence.
  'state/local-verify/peer-fences.json',
  // Line Steward peer half (Part B): a staged repair describes this machine's own shadow install.
  'state/local-verify/steward-pending.json',
  'state/local-verify/steward-attempts.json',
  // SelfActionGovernor durable admission-state snapshot + telemetry aggregates
  // (unified-self-action-backpressure FD14/INT7-3): per-machine count-window
  // state. Backups replicate to paired machines, where a RECENT foreign
  // snapshot passes recency-validation while carrying the WRONG machine's
  // counts, and a foreign aggregates file fabricates prior-flush evidence +
  // pollutes the FD12 soak counters. The `state/self-action-governor` prefix
  // covers the snapshot, the aggregates file, and their tmp siblings.
  'state/self-action-governor',
  // External-hog decision store (llm-decision-quality-meter spec §5.3): grading
  // ground truth keyed on machine-specific pid + start-time tuples — a restored
  // foreign copy would feed stale identities into the respawn predicate. Same
  // per-machine-state posture as 'state/pr-hand-leases.json'. stateDir-relative
  // literal.
  'state/external-hog-decisions.json',
  // Subscription authority is physical-credential-local machine state. The
  // prefix covers the active directory, initialized witness, candidate,
  // rollback, and atomic temp siblings. Keep both relative forms because
  // callers may express paths relative to stateDir or projectDir.
  'state/subscription-pool',
  '.instar/state/subscription-pool',
  // Login reliability evidence is physical-credential-local and may include
  // machine identity, SQLite WAL/SHM, watermark, and refusal sidecar siblings.
  'state/subscription-login-ledger',
  '.instar/state/subscription-login-ledger',
  // Assisted repair state is machine-bound and correlates local login/profile
  // authority. Never restore it onto another machine or duplicate an in-flight
  // repair through backup replication.
  'state/subscription-relogin',
  '.instar/state/subscription-relogin',
  // planned-restart-keeps-lead: this machine's own pending-restart renewal copy and its measured
  // boot durations (hardware-bound-resource). A restored unsigned budget would set another
  // machine's window from foreign boots; a restored continuity file names a machine it is not.
  'state/lease-continuity.json',
  '.instar/state/lease-continuity.json',
  'state/restart-budget.json',
  '.instar/state/restart-budget.json',
  // Threadline machine-local pairing policy (docs/specs/threadline-machine-local-
  // pairing-policy.md, Files → Fences). `machine/` holds the host-written policy,
  // enrollment and unenroll markers beside the machine identity. Both `machine/`
  // spellings already arrive through KEY_MATERIAL_BACKUP_PREFIXES; they are named
  // here as well so this fence does not depend on the key-material list keeping
  // the whole folder (the Set removes the duplicate). `state/machine-local/`
  // holds the server-written observation series and audit. A restored or
  // replicated copy would claim an enrollment, or an unenrollment, this host
  // never made. stateDir-relative (how includeFiles entries and manifest files
  // resolve) plus the project-relative spelling.
  'machine/',
  '.instar/machine/',
  'state/machine-local/',
  '.instar/state/machine-local/',
]);

/**
 * F-7 / A35 — Remediation runtime-state path prefixes that must NEVER
 * be included in a backup snapshot. These files are per-machine
 * scratch state (SystemReviewer cluster cursors, inbox queues, audit
 * projections, cross-process attempt ledgers, raw LLM responses). They
 * are gated by `config.remediation.enabled` — when remediation is off
 * the prefixes are inactive; when remediation is on the prefixes
 * actively exclude any user-added `includeFiles` entry whose path
 * starts with one of them.
 *
 * Same shape as the `shared-state.jsonl*` feature-flag gate used today
 * for Integrated-Being v1 (see resolveIncludedFiles()). Documented in
 * `docs/specs/SELF-HEALING-REMEDIATOR-V2-SPEC.md` §A14 + §A35 + §A50.
 *
 * Exported for the F-7 atomic step that registers these exclusions on
 * the user's `config.backup.excludePaths` post-update.
 */
export const REMEDIATION_EXCLUDED_PATH_PREFIXES: readonly string[] = Object.freeze([
  '.instar/remediation/system-reviewer-state-',
  '.instar/remediation/inbox-',
  '.instar/remediation/audit-projection-',
  '.instar/remediation/cross-process-attempts-',
  '.instar/remediation/llm-raw-',
]);

/**
 * `contextBudget.enabled` from `<stateDir>/config.json`, resolved through the
 * development-agent gate (omitted ⇒ live on a development agent, dark on the
 * fleet); false when unreadable.
 */
export function readContextLayersSwitch(stateDir: string): boolean {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8')) as { developmentAgent?: boolean; contextBudget?: { enabled?: unknown } };
    const explicit = cfg?.contextBudget?.enabled;
    return resolveDevAgentGate(typeof explicit === 'boolean' ? explicit : undefined, cfg);
  } catch {
    return false; // @silent-fallback-ok — no readable config: the layers are treated as off and stay out of the backup
  }
}

/** Default entries gated by `contextBudget.enabled` (context-budget-layered-summaries §9.7). */
export const CONTEXT_LAYER_BACKUP_ENTRIES: readonly string[] = Object.freeze(['state/context-layers/']);

/**
 * Path segments that are NEVER included in a backup snapshot, UNCONDITIONALLY
 * (no feature-flag gate): judgment-call provenance rows are machine-local
 * decision context (0700/0600, gitignored, never HTTP-served) — a backup that
 * crosses machines must never carry them
 * (ownership-gated-spawn-and-judgment-within-floors spec §3.5). Segment-matched
 * (not prefix-matched) so a user-added includeFiles entry cannot smuggle the
 * directory in under a different relative spelling.
 */
export const NEVER_BACKUP_PATH_SEGMENTS: readonly string[] = Object.freeze([
  'unlock-proofs', 'dashboard-operator.json', 'everyday-phone.json',
  'judgment-provenance',
  // Codex device-limit judge provenance (codex-device-limit-tripwire §1): machine-local only.
  'codex-device-limit-provenance',
  'claim-verification',
  // External-hog decision store (llm-decision-quality-meter spec §5.3): same
  // machine-local posture as the provenance rows; the filename segment closes
  // alternate relative spellings the stateDir-relative prefix cannot.
  'external-hog-decisions.json',
  // Fold records and sidecars (context-budget-layered-summaries §9.3/§9.7): a
  // record restored from backup could resurrect a finished fold's containment.
  'fold-records',
  // The fold lock files and the single-machine fold signing key (§14 "Fold lock").
  'fold-leases',
  // The retrieval archive and engine checkpoints (§9.7: the archive root is a sibling of
  // the layers root precisely so it can be excluded; checkpoints are unscrubbed).
  'context-archive',
  // Fold holds and in-flight fold carriers (§7.8, §9.3): a restored hold or
  // marker would mute or re-seed a conversation for a fold that already ended.
  'fold-hold.json',
  '_fold-markers',
  '_clear-seed',
  '_seeded',
  // The per-prompt delta's cursors and shadow log (§7.7): machine-local measurement;
  // a restored cursor would describe a context the restored session does not hold.
  '_prompt-cursors',
  '_delta-shadow',
  // The evidence behind each practice-fold grade (foldShadowLog.ts): quotes conversation text.
  'fold-answers.jsonl',
  'fold-answers.jsonl.1',
  // Saved full recovery blocks (context-budget §9.1): per-session, transient.
  '_recovery',
  // Staged standing packets (context-budget §9.5, §9.7): re-rendered from the
  // layers on every commit; they quote the operator's rows, which TopicMemory
  // (already backed up) holds. A restored one would seed a stale packet.
  '_standing',
  // PreCompact keep-instructions (context-budget §9.5): per-session carriers that
  // quote operator rows (TopicMemory, backed up, holds them); a restored one
  // would steer a compaction with stale words.
  '_keep',
]);

/**
 * Re-apply ALL THREE unconditional deny layers to a stateDir-relative path:
 * BLOCKED_FILES (basename equality), BLOCKED_PATH_PREFIXES (prefix), and
 * NEVER_BACKUP_PATH_SEGMENTS (segment). Every deny list is otherwise consulted
 * against the includeFiles ENTRY string only — so a directory entry like
 * 'state/' (or the './' root glob, whose entry basename '.' passes every
 * entry-level check) would ship excluded per-machine state via its direct file
 * children. Called per copied file in createSnapshot's directory-copy branch
 * and per restored file in restoreSnapshot (a pre-fix snapshot must not
 * re-import excluded state). llm-decision-quality-meter spec §5.3 / ACT-1201.
 */
function isDeniedForBackup(relPath: string): boolean {
  if (path.isAbsolute(relPath) || relPath.split(/[\\/]/).includes('..')) return true;
  const normalized = path.normalize(relPath);
  if (BLOCKED_FILES.has(path.basename(normalized)) || BLOCKED_FILES.has(relPath)) return true;
  // Case-folded: on a case-insensitive filesystem (macOS default) `Secrets/…` reaches
  // the same files as `secrets/…`.
  const folded = normalized.toLowerCase().split(path.sep).join('/');
  if (path.basename(folded) === 'pairing-invites.json') return true;
  // Match the exact temporary names from IdentityStore.atomicWrite and
  // shadowSwapLock. Similar names can be ordinary user notes.
  if (/^(?:\.instar\/)?state\/identity-(?:owner|transaction\.json)(?:\.tmp\.[1-9]\d*\.[a-f0-9]{8})?$/.test(folded)) return true;
  if (/^(?:\.instar\/)?state\/identity-writer\.lock(?:\.tmp-[1-9]\d*-[a-f0-9]{12}|\.stale-[1-9]\d*-[a-f0-9]{8})?$/.test(folded)) return true;
  for (const prefix of BLOCKED_PATH_PREFIXES) {
    const p = prefix.toLowerCase();
    if (folded.startsWith(p) || (p.endsWith('/') && folded === p.slice(0, -1))) return true;
  }
  return normalized.split(/[\\/]/).some((seg) => NEVER_BACKUP_PATH_SEGMENTS.includes(seg));
}

// Resolve includes before reading a configured file or traversing a directory, including staged database copies.
// A private multi-link on a volume containing imports has no unique original pathname. Keep it out of backups.
function backupSource(stateRoot: string, candidate: string): string | null {
  let resolved: string;
  try { resolved = fs.realpathSync(candidate); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  const relative = path.relative(stateRoot, resolved);
  if (isDeniedForBackup(relative)) return null;
  const stat = fs.statSync(resolved, { throwIfNoEntry: false });
  if (!stat) return null;
  if (stat.isFile() && stat.nlink > 1 && (process.platform === 'win32' || (stat.mode & 0o077) === 0)) {
    for (const root of PRIVATE_IMPORT_DIRECTORIES) {
      const imports = fs.lstatSync(path.join(stateRoot, root), { throwIfNoEntry: false });
      if (imports?.isDirectory() && imports.dev === stat.dev && imports.uid === stat.uid) return null;
    }
  }
  return resolved;
}

/**
 * Resolve the place a restore would actually write `dest`, through symlinks.
 * `copyFileSync` and `mkdirSync({recursive})` both follow a symlink already in
 * the live state directory, so a manifest name that passes isDeniedForBackup
 * (`state/notes.json`) can still land in a denied folder when that name, or a
 * folder above it, is a link into `machine/` or `state/machine-local/`
 * (threadline-machine-local-pairing-policy, Files → Fences: the checks run on
 * the resolved target, not the literal string). Walks up to the deepest entry
 * that exists, resolves it, and re-joins the not-yet-existing tail. Returns the
 * stateRoot-relative target, or null to refuse: outside the state root, or an
 * entry that exists but cannot be resolved (a dangling link, which a copy would
 * follow and create).
 */
function resolveRestoreTarget(stateRoot: string, dest: string): string | null {
  const tail: string[] = [];
  let probe = dest;
  for (;;) {
    let exists = true;
    try { fs.lstatSync(probe); } catch (error) { // @silent-fallback-ok (fail-closed): an unreadable entry refuses the restore target
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return null;
      exists = false;
    }
    if (exists) {
      let real: string;
      try { real = fs.realpathSync(probe); } catch { return null; } // @silent-fallback-ok (fail-closed): a dangling link refuses the restore target
      const relative = path.relative(stateRoot, path.join(real, ...tail));
      if (relative === '' || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return null;
      return relative;
    }
    const parent = path.dirname(probe);
    if (parent === probe) return null;
    tail.unshift(path.basename(probe));
    probe = parent;
  }
}

// A snapshot cannot tell us about a later withdrawal. Only history and restrictions
// come back. Keep old decisions separate from the fields read by live permission checks.
function readRestrictedTrustProfiles(src: string): string {
  type SavedProfile = AgentTrustProfile & { restoredEvidence?: unknown };
  const { profiles } = JSON.parse(fs.readFileSync(src, 'utf8')) as { profiles: Record<string, SavedProfile> };
  if (!profiles || typeof profiles !== 'object' || Array.isArray(profiles)) throw new Error('Invalid trust profiles in backup');
  const fingerprints = new Set<string>();
  const rows = Object.entries(profiles).map(([id, row]) => {
    const { agent, fingerprint, history, blockedOperations, createdAt, updatedAt, restoredEvidence, ...decision } = row;
    if (typeof agent !== 'string' || !history || typeof history !== 'object' || Array.isArray(history)
        || !Array.isArray(blockedOperations) || !blockedOperations.every(op => typeof op === 'string')) {
      throw new Error('Invalid trust history or blocks in backup');
    }
    if (fingerprint) {
      const fp = fingerprint.toLowerCase();
      if (fingerprints.has(fp)) throw new Error('Duplicate fingerprint in backup');
      fingerprints.add(fp);
    }
    // The mark only takes effect for chat after a new invite pairing with this same key.
    const { peerIdentityPub, encryptedSeenAt } = decision;
    const marked = typeof encryptedSeenAt === 'string' && encryptedSeenAt && typeof peerIdentityPub === 'string'
      && /^[0-9a-f]{64}$/.test(peerIdentityPub) && peerIdentityPub.slice(0, 32) === fingerprint;
    return [id, {
      agent, fingerprint, history, blockedOperations, createdAt, updatedAt,
      level: 'untrusted', source: 'setup-default', allowedOperations: [],
      restoredEvidence: decision.source === 'setup-default' && decision.level === 'untrusted'
        ? restoredEvidence ?? decision : decision,
      ...(marked ? { peerIdentityPub, encryptedSeenAt } : {}),
    }];
  });
  return JSON.stringify({ profiles: Object.fromEntries(rows), updatedAt: new Date().toISOString() }, null, 2);
}

type RestoreResult = { trustCreated?: boolean; notRestored?: string[]; warning?: string };

function skippedTrust(warning: string): RestoreResult {
  console.warn(warning);
  return { notRestored: [TRUST_PROFILES], warning };
}

function restoreTrustProfiles(src: string, dest: string): RestoreResult {
  const local = 'This machine already has its own trust list. Saved blocks were skipped.';
  if (fs.lstatSync(dest, { throwIfNoEntry: false })) return skippedTrust(local);
  let data: string;
  try {
    data = readRestrictedTrustProfiles(src);
  } catch {
    return skippedTrust('The backup’s trust list could not be read. Saved blocks were skipped. The rest of the restore will continue.');
  }
  // Publish a complete file without replacing a local decision made during recovery.
  const tmp = dest + '.tmp-' + crypto.randomUUID();
  fs.writeFileSync(tmp, data, { flag: 'wx', mode: 0o600 });
  try {
    fs.linkSync(tmp, dest);
    return { trustCreated: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    return skippedTrust(local);
  } finally {
    SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'src/core/BackupManager.ts:restoreTrustProfiles' });
  }
}

/** Folder in a snapshot for job programs that lie outside the state folder's own lists. */
const BESIDE = 'beside';

const DEFAULT_CONFIG: BackupConfig = {
  enabled: true,
  maxSnapshots: 20,
  includeFiles: [
    'AGENT.md',
    'USER.md',
    'MEMORY.md',
    'jobs.json',
    // The job definitions and the programs they run, filtered by jobFilesForBackup.ts.
    ...JOB_FOLDERS,
    // Line Steward lead state (test-machine-version-self-heal A1/A3): skew rows and out-of-line episodes.
    'state/local-verify/skew.json',
    'state/local-verify/line-episodes.json',
    // User Intent Alignment request ledger (§2: never pruned, backed up; its words are sealed, keys excluded above).
    'state/intent-alignment/ledger.jsonl',
    'users.json',
    'relationships/',
    // Projects, promises, tasks and open notices. The side file of the promises stays out: restoreSnapshot writes
    // one that gives the store a new identity, so other machines read it anew.
    'initiatives.json',
    'state/commitments.json',
    'state/evolution/action-queue.json',
    'state/attention-items.json',
    // A person's choices, so a no survives restoring a lone machine.
    'state/recommended-services/',
    'state/offer-prerequisites/',
    'state/recommended-service-setup/',
    // Attribution paper trail: a restore without pins would turn good citations into uncheckable ones.
    'attribution/',
    // Integrated-Being v1 (gated by config.integratedBeing.enabled at snapshot
    // time — see resolveIncludedFiles()). Glob matches the active ledger and
    // any rotated .jsonl.<epoch> archives.
    'shared-state.jsonl*',
    // Threadline Robustness Phase 2 (FD-9): the canonical-history HEAD ANCHOR.
    // The bulky per-thread `threadline/threads/*.log.jsonl` are EXCLUDED by design
    // (large, reconstructable via backfill; the symmetry surface flags any gap).
    'threadline/conversations.json',
    TRUST_PROFILES,
    // Unified usage ledger: the slim snapshot (day rollups, bindings, checkpoints, open pairs).
    // The live database is rebuilt from it plus the source transcripts (docs/specs/unified-usage-ledger.md).
    'server-data/usage-ledger.snapshot.db',
    // ClassReview is the retained audit/correspondence artifact. Include the
    // SQLite main file plus active WAL/SHM companions as one glob so restore
    // cannot strand a filled review behind a missing journal.
    'class-reviews.db*',
    // Feedback Factory operated state: canonical source generations, durable
    // drain DB/WAL, authority-registry sidecar/audit, and consumer promotion.
    'state/feedback-factory/store/',
    // Skill-learning sentinel (docs/specs/skill-learning-sentinel.md decision 21):
    // canonical skills, the per-machine ledgers/journals/baselines/versions/
    // proposals/retired, the per-machine use telemetry, and the derived cache
    // with its WAL/SHM companions (a directory-prefixed glob — see expandGlob).
    'skills/',
    'skill-learning/',
    'skill-telemetry/',
    'state/skill-learning.db*',
    // Read markers (mobile-unread-messages §3.3): what each person has read, replicated; small.
    'state/conversation-read-markers.json',
    // Conversation-list pins (conversation-list-pins): what each person pinned to the top of the list, replicated; small.
    'state/conversation-list-pins.json',
    // Telegram topic names (topic-name-replication): the replicated name rows and outbox; small.
    'state/telegram-topic-names.json',
    // Context budget layer store (context-budget-layered-summaries §9.7). A
    // directory entry: a glob with a wildcard in a middle segment is skipped.
    // Fold records, holds and markers inside it are never-backup segments
    // (above), so a restore never resurrects a fold in flight. Gated by
    // `contextBudget.enabled` at snapshot time (resolveIncludedFiles()).
    'state/context-layers/',
    // The conversations and their search (conversationsBackup.ts), for every agent. The layer store above
    // names rows of this database, so both come from one snapshot. The server stages
    // each entry by its name (stageSqliteFiles), so the log is named too: without it the newest messages are missing.
    CONVERSATIONS, `${CONVERSATIONS}-wal`,
  ],
};

/**
 * Expand a single glob-style entry (only one `*`, in the LAST path segment,
 * is supported) against a directory. Returns literal stateDir-relative paths
 * to copy. Safe against path traversal — each returned name is the entry's
 * own directory part plus a plain basename read from that directory, e.g.
 * 'shared-state.jsonl*' → ['shared-state.jsonl', 'shared-state.jsonl.123'] and
 * 'state/skill-learning.db*' → ['state/skill-learning.db', 'state/skill-learning.db-wal'].
 */
/**
 * The trust journey's authority records (trust-journey spec 6a "Backup"): every origin's
 * `trust-grant-record` journal files held on this machine (own and peer replicas, live and archived),
 * plus the local-file store used where the journal is off.
 */
export function trustJourneyBackupFiles(stateDir: string): string[] {
  const out: string[] = [];
  const dir = 'state/coherence-journal';
  try {
    for (const n of fs.readdirSync(path.join(stateDir, dir)).sort()) {
      if (/^[\w.-]+\.trust-(grant|outcome)-record(\.\d+)?\.jsonl$/.test(n)) out.push(`${dir}/${n}`);
    }
  } catch { /* @silent-fallback-ok: no journal directory: only the local file can exist */ }
  for (const f of ['trust-journey.jsonl', 'trust-journey-outcomes.jsonl']) if (fs.existsSync(path.join(stateDir, 'state', f))) out.push(`state/${f}`);
  return out;
}

/** This machine's own `work-card-record` journal files (live + archives), relative to the state dir. Peers' replicas are not backed up: a restored machine is brought current by its peers' streams. */
export function workCardJournalFiles(stateDir: string): string[] {
  const dir = 'state/coherence-journal';
  try {
    return fs.readdirSync(path.join(stateDir, dir))
      .filter((n) => /^[\w-]+\.work-card-record(\.\d+)?\.jsonl$/.test(n))
      .sort()
      .map((n) => `${dir}/${n}`);
  } catch { // @silent-fallback-ok: no journal directory means there are no cards to back up
    return [];
  }
}

/** The `project-momentum-record` journal files held on this machine (live + archives), relative to the state dir (docs/specs/project-momentum-registry-additions.md §1 Backup). Same shape as the work-card precedent. */
export function projectMomentumJournalFiles(stateDir: string): string[] {
  const dir = 'state/coherence-journal';
  try {
    return fs.readdirSync(path.join(stateDir, dir))
      .filter((n) => /^[\w-]+\.project-momentum-record(\.\d+)?\.jsonl$/.test(n))
      .sort()
      .map((n) => `${dir}/${n}`);
  } catch { // @silent-fallback-ok: no journal directory means there are no momentum records to back up
    return [];
  }
}

function expandGlob(stateDir: string, entry: string): string[] {
  if (!entry.includes('*')) return [entry];
  const starIdx = entry.indexOf('*');
  const prefix = entry.slice(0, starIdx);
  const suffix = entry.slice(starIdx + 1);
  if (suffix.includes('/') || suffix.includes('*')) {
    // Unsupported glob shape — return the literal entry; caller will skip if missing.
    return [entry];
  }
  // The `*` must sit in the last segment: 'state/skill-learning.db*' splits into
  // dir 'state' + basename pattern 'skill-learning.db*'. A `*` in an earlier
  // segment is not a directory wildcard here.
  const slashIdx = prefix.lastIndexOf('/');
  const dirPart = slashIdx === -1 ? '' : prefix.slice(0, slashIdx);
  const basePrefix = slashIdx === -1 ? prefix : prefix.slice(slashIdx + 1);
  if (dirPart.includes('*') || dirPart.split('/').some((seg) => seg === '..')) return [entry];
  try {
    const names = fs.readdirSync(dirPart ? path.join(stateDir, dirPart) : stateDir);
    return names
      .filter((n) => n.startsWith(basePrefix) && n.endsWith(suffix))
      .map((n) => (dirPart ? `${dirPart}/${n}` : n));
  } catch {
    return [];
  }
}

/** Staging directories live beside the snapshots; the leading dot keeps them out of SNAPSHOT_ID_PATTERN. */
const STAGING_DIR_PREFIX = '.staging-';

export interface StagedBackupSources {
  /** The staging directory, inside the backups directory. */
  dir: string;
  /** stateDir-relative path (forward slashes) to the staged point-in-time copy. */
  sources: Record<string, string>;
}

export interface CreateSnapshotOptions {
  /** From stageSqliteFiles(): copies to use in place of the live file. */
  stagedSources?: Readonly<Record<string, string>>;
  /** A snapshot that the clean-up after this one must leave: the one being restored. */
  keep?: string;
}

function stagedKey(relative: string): string {
  return path.normalize(relative).split(path.sep).join('/');
}

/**
 * Files whose copy must come from one moment: a SQLite database with its
 * write-ahead log, shared-memory file or rollback journal, and the feedback drain checkpoint
 * record whose checksum describes the database at that moment.
 */
export function isPointInTimeFile(relative: string): boolean {
  const base = path.basename(relative);
  return /\.(db|sqlite3?)(-wal|-shm|-journal)?$/.test(base) || base === 'feedback-drain-checkpoint.json';
}

/** The file with the newest changes of the promise store, when `entry` is that store (CommitmentTracker). */
function appendedPromises(entry: string): string | null {
  return /^(\.instar\/)?state\/commitments\.json$/.test(path.normalize(entry)) ? `${entry}.changes.jsonl` : null;
}

export class BackupManager {
  private readonly stateDir: string;
  private readonly backupsDir: string;
  private readonly config: BackupConfig;
  private readonly isSessionActive?: () => boolean;
  /** Optional resolver — called at snapshot time to check if Integrated-Being
   *  is enabled. When false, shared-state.jsonl* is excluded. See spec §Config knob. */
  private readonly isIntegratedBeingEnabled?: () => boolean;
  /**
   * F-7 / A35 — Optional resolver: when `true`, the
   * `REMEDIATION_EXCLUDED_PATH_PREFIXES` are applied to drop any
   * `includeFiles` entry whose path begins with one of those prefixes.
   * When `false` or absent, the prefixes are inactive. Same shape as
   * `isIntegratedBeingEnabled`. See spec §A35 + §A50.
   */
  private readonly isRemediationEnabled?: () => boolean;
  private readonly isContextLayersEnabled?: () => boolean;
  private lastAutoSnapshot: number = 0;

  constructor(
    stateDir: string,
    config?: Partial<BackupConfig>,
    isSessionActive?: () => boolean,
    isIntegratedBeingEnabled?: () => boolean,
    isRemediationEnabled?: () => boolean,
    isContextLayersEnabled?: () => boolean,
  ) {
    // Default gate: read the switch from the agent's own config at snapshot
    // time, so every construction site (CLI, routes, the drain cadence) honours
    // it without threading a callback through each one.
    this.isContextLayersEnabled = isContextLayersEnabled ?? (() => readContextLayersSwitch(stateDir));
    this.stateDir = path.resolve(stateDir);
    this.backupsDir = path.resolve(stateDir, 'backups');
    // `includeFiles` is UNIONED with defaults, not replaced. Users and
    // migrators extend the default identity/memory set with extra paths
    // (e.g. pr-pipeline state); they can't accidentally strip the defaults
    // by passing a shorter list.
    const userIncludes = config?.includeFiles ?? [];
    const mergedIncludes = Array.from(
      new Set<string>([...DEFAULT_CONFIG.includeFiles, ...userIncludes]),
    );
    this.config = {
      ...mergeDefaults(DEFAULT_CONFIG, config),
      includeFiles: mergedIncludes,
    };
    this.isSessionActive = isSessionActive;
    this.isIntegratedBeingEnabled = isIntegratedBeingEnabled;
    this.isRemediationEnabled = isRemediationEnabled;
  }

  /**
   * Resolve the effective list of files to include at snapshot time, with
   * glob expansion and the integrated-being gate applied.
   */
  private resolveIncludedFiles(): string[] {
    const expanded: string[] = [];
    const sharedStateGateOff = this.isIntegratedBeingEnabled
      ? !this.isIntegratedBeingEnabled()
      : false;
    // F-7 / A35: when remediation is ENABLED, the per-machine
    // remediation runtime paths get actively excluded. When remediation
    // is off, the exclusion is a no-op (no such files exist anyway).
    const contextLayersOn = this.isContextLayersEnabled ? this.isContextLayersEnabled() : false;
    const remediationExclusionActive = this.isRemediationEnabled
      ? this.isRemediationEnabled()
      : false;
    for (const entry of this.config.includeFiles) {
      if (entry.includes('*') && isDeniedForBackup(entry)) continue;
      // Gate: exclude the shared-state pattern when feature is disabled.
      if (sharedStateGateOff && entry.startsWith('shared-state.jsonl')) continue;
      // Gate: the layer store joins the backup only while the layers are on (§9.7 "joins the backup with this feature").
      if (!contextLayersOn && CONTEXT_LAYER_BACKUP_ENTRIES.includes(entry)) continue;
      // UNCONDITIONAL never-backup segments (spec §3.5) — no flag gates this.
      if (path.normalize(entry).split(/[\\/]/).some((seg) => NEVER_BACKUP_PATH_SEGMENTS.includes(seg))) {
        continue;
      }
      // F-7 / A35 gate: drop remediation runtime paths from any
      // user-added includeFiles entry. Same prefix-string shape as
      // BLOCKED_PATH_PREFIXES — caller is expected to normalize paths
      // before passing them in.
      if (remediationExclusionActive) {
        const normalized = path.normalize(entry);
        let blocked = false;
        for (const prefix of REMEDIATION_EXCLUDED_PATH_PREFIXES) {
          if (normalized.startsWith(prefix)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
      }
      if (entry.includes('*')) {
        for (const real of expandGlob(this.stateDir, entry)) expanded.push(real);
      } else {
        // The lines are copied first: when the store is written whole in between, it holds them already.
        const lines = appendedPromises(entry);
        if (lines) expanded.push(lines);
        expanded.push(entry);
      }
    }
    // Work Board (docs/specs/work-board-asks.md §3 "Backup"): this machine's own work-card journal,
    // the live file and every archive. Journal files are named `<machine>.<kind>[.<stamp>].jsonl`, which
    // a single-wildcard entry cannot select, so they are listed here. No files ⇒ nothing added.
    for (const f of workCardJournalFiles(this.stateDir)) if (!expanded.includes(f)) expanded.push(f);
    for (const f of trustJourneyBackupFiles(this.stateDir)) if (!expanded.includes(f)) expanded.push(f);
    // Project Momentum (docs/specs/project-momentum-registry-additions.md §1 Backup): trees, waits and judgments.
    for (const f of projectMomentumJournalFiles(this.stateDir)) if (!expanded.includes(f)) expanded.push(f);
    return expanded;
  }

  /**
   * Validate a snapshot ID format and path containment.
   */
  validateSnapshotId(id: string): boolean {
    if (!SNAPSHOT_ID_PATTERN.test(id)) return false;
    const resolved = path.resolve(this.backupsDir, id);
    return resolved.startsWith(this.backupsDir + path.sep);
  }

  /**
   * Get the path to a snapshot directory (with validation).
   */
  getSnapshotPath(id: string): string {
    if (!this.validateSnapshotId(id)) {
      throw new Error(`Invalid snapshot ID: ${id}`);
    }
    return path.resolve(this.backupsDir, id);
  }

  /**
   * Generate a filesystem-safe timestamp ID.
   * Appends a counter suffix (-1, -2, ...) if the directory already exists.
   */
  private generateId(): string {
    const now = new Date();
    const base = now.toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+/, '')
      .replace('T', 'T')
      .replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4$5$6Z');

    // Collision detection: if directory exists, append incrementing suffix
    if (!fs.existsSync(path.resolve(this.backupsDir, base))) {
      return base;
    }
    let counter = 1;
    while (fs.existsSync(path.resolve(this.backupsDir, `${base}-${counter}`))) {
      counter++;
    }
    return `${base}-${counter}`;
  }

  /**
   * Compute integrity hash for manifest validation.
   */
  private computeIntegrityHash(files: string[], totalBytes: number): string {
    const data = JSON.stringify({ files: [...files].sort(), totalBytes });
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Create a snapshot of the current state.
   */
  createSnapshot(trigger: BackupSnapshot['trigger'], opts?: CreateSnapshotOptions): BackupSnapshot {
    const { id, snapshotDir } = this.claimSnapshotDir();
    let snapshot: BackupSnapshot;
    try {
      snapshot = this.fillSnapshot(id, snapshotDir, trigger, opts);
    } catch (error) {
      // A snapshot that failed part-way has no manifest, so nothing would ever
      // list or prune it. Remove it here instead of leaving its bytes behind.
      try {
        SafeFsExecutor.safeRmSync(snapshotDir, { recursive: true, force: true, operation: 'src/core/BackupManager.ts:createSnapshot-failed' });
      } catch { /* @silent-fallback-ok: the original error is rethrown; sweepAbandonedSnapshots removes what is left */ }
      throw error;
    }
    copyDocuments(this.stateDir);
    // After the manifest is written the snapshot is complete: nothing below may remove it.
    this.pruneSnapshots(opts?.keep);
    this.sweepAbandonedSnapshots();
    return snapshot;
  }

  /** Create the snapshot directory. Exclusive, so two snapshots in one second never share one. */
  private claimSnapshotDir(): { id: string; snapshotDir: string } {
    fs.mkdirSync(this.backupsDir, { recursive: true });
    for (let attempt = 0; ; attempt++) {
      const id = this.generateId();
      const snapshotDir = path.resolve(this.backupsDir, id);
      try {
        fs.mkdirSync(snapshotDir);
        return { id, snapshotDir };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || attempt >= 50) throw error;
      }
    }
  }

  private fillSnapshot(id: string, snapshotDir: string, trigger: BackupSnapshot['trigger'], opts?: CreateSnapshotOptions): BackupSnapshot {
    const stateRoot = fs.realpathSync(this.stateDir);
    const files: string[] = [];
    let totalBytes = 0;
    // Point-in-time copies taken by stageSqliteFiles() stand in for the live
    // file, so a copy made off the main thread cannot pair a database with a
    // write-ahead log from a later moment. With staging in force, a
    // point-in-time file is NEVER read live: one that was not staged (a log
    // that appeared after staging) belongs to a later moment and is left out.
    const stagingInForce = opts?.stagedSources !== undefined;
    const staged = new Map<string, string>();
    for (const [key, stagedPath] of Object.entries(opts?.stagedSources ?? {})) {
      if (this.isAcceptableStagedEntry(key, stagedPath)) staged.set(key, stagedPath);
      else console.warn(`[BackupManager] Ignoring staged entry that is not a staged point-in-time file: ${key}`);
    }
    const copied = new Set<string>();
    let vanished = 0;
    const goneDuringCopy = (error: unknown): boolean => {
      // Off the main thread the server keeps working, so a file listed a moment
      // ago can be renamed or removed before its copy. It is left out and counted.
      if (!stagingInForce || (error as NodeJS.ErrnoException).code !== 'ENOENT') return false;
      vanished++;
      return true;
    };
    // A staged copy exists only for this snapshot and sits in the same backups folder, so it is
    // moved in, not copied a second time. Two include entries can name one file: it is already in.
    const movedIn = new Set<string>();
    const moveStagedIn = (relative: string, stagedPath: string): void => {
      const key = stagedKey(relative);
      if (movedIn.has(key)) return;
      if (!fs.existsSync(stagedPath)) throw new Error(`staged copy for ${relative} is gone; the snapshot would not hold one moment`);
      const own = this.ownStagedFile(stagedPath);
      if (!own) throw new Error(`staged copy for ${relative} is not a plain file of its own in a staging folder`);
      if (!backupSource(stateRoot, own)) return;
      const dest = path.join(snapshotDir, relative);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const { size } = fs.lstatSync(own);
      fs.renameSync(own, dest);
      movedIn.add(key);
      totalBytes += size;
      files.push(relative);
    };
    const copyOne = (relative: string, liveAbsolute: string, liveSize: number): void => {
      const key = stagedKey(relative);
      const stagedPath = staged.get(key);
      if (stagedPath !== undefined) {
        copied.add(key);
        moveStagedIn(relative, stagedPath);
        return;
      }
      if (stagingInForce && isPointInTimeFile(relative)) return;
      if (key === `${CONVERSATIONS}-wal` && fs.existsSync(path.join(this.stateDir, CONVERSATIONS))) return; // comes with the database, from one moment
      const dest = path.join(snapshotDir, relative);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try {
        const permitted = backupSource(stateRoot, liveAbsolute);
        if (!permitted) return;
        if (key === CONVERSATIONS) {
          const log = `${permitted}-wal`;
          whileNobodyWrites(permitted, () => {
            copyDatabaseFile(permitted, dest);
            if (!fs.existsSync(log)) return;
            copyDatabaseFile(log, `${dest}-wal`); totalBytes += fs.statSync(`${dest}-wal`).size; files.push(`${relative}-wal`);
          });
        } else if (isPointInTimeFile(relative)) copyDatabaseFile(permitted, dest);
        else copyFileCloningLarge(permitted, dest);
      } catch (error) {
        // Restore never writes over local trust, even if the pre-restore copy cannot read it.
        const err = error as NodeJS.ErrnoException;
        if (opts?.keep && key.toLowerCase() === TRUST_PROFILES && (err.code === 'EACCES' || err.code === 'EPERM')) {
          console.warn('[BackupManager] Could not copy local trust profiles before restore. Keeping the local file untouched.');
          return;
        }
        if (goneDuringCopy(error)) return;
        throw error;
      }
      totalBytes += liveSize;
      files.push(relative);
    };
    const lstatIfPresent = (absolute: string): fs.Stats | null => {
      try {
        return fs.lstatSync(absolute);
      } catch (error) {
        if (goneDuringCopy(error)) return null;
        throw error;
      }
    };
    const readdirIfPresent = (absolute: string): string[] => {
      try {
        return fs.readdirSync(absolute);
      } catch (error) {
        if (goneDuringCopy(error)) return [];
        throw error;
      }
    };

    // A database is running state, not a program: it stays out of the two job folders.
    const jobFiles = planJobFiles(this.stateDir, (relative) => isDeniedForBackup(relative) || isPointInTimeFile(relative));
    for (const entry of this.resolveIncludedFiles()) {
      // Security: block config.json and secrets regardless of user config
      const baseName = path.basename(entry).replace(/\/$/, '');
      if (BLOCKED_FILES.has(baseName) || BLOCKED_FILES.has(entry)) {
        console.warn(`[BackupManager] Skipping blocked file: ${entry}`);
        continue;
      }
      // Prefix-based secrets guard (see BLOCKED_PATH_PREFIXES comment above).
      const normalized = path.normalize(entry);
      let prefixBlocked = false;
      for (const prefix of BLOCKED_PATH_PREFIXES) {
        if (normalized.toLowerCase().startsWith(prefix.toLowerCase())) {
          prefixBlocked = true;
          break;
        }
      }
      if (prefixBlocked) {
        console.warn(`[BackupManager] Skipping blocked-prefix path: ${entry}`);
        continue;
      }

      if (isDeniedForBackup(entry)) continue;
      const sourcePath = backupSource(stateRoot, path.join(this.stateDir, entry));
      if (!sourcePath) continue;

      if ((JOB_FOLDERS as readonly string[]).includes(path.normalize(entry))) {
        for (const file of jobFiles.files) if (file.relative.startsWith(path.normalize(entry))) copyOne(file.relative, file.absolute, file.size);
        continue;
      }
      if (entry.endsWith('/')) {
        // Directory — copy all files in it
        if (fs.existsSync(sourcePath) && fs.statSync(sourcePath).isDirectory()) {
          const targetDir = path.join(snapshotDir, entry);
          fs.mkdirSync(targetDir, { recursive: true });
          const pending = fs.readdirSync(sourcePath).map((file) => ({ absolute: path.join(sourcePath, file), relative: path.join(entry, file) }));
          while (pending.length > 0) {
            const next = pending.pop()!;
            if (isDeniedForBackup(next.relative)) {
              console.warn(`[BackupManager] Skipping blocked file in directory copy: ${next.relative}`);
              continue;
            }
            const stat = lstatIfPresent(next.absolute);
            if (stat === null || stat.isSymbolicLink()) continue;
            if (stat.isDirectory()) {
              for (const child of readdirIfPresent(next.absolute)) pending.push({ absolute: path.join(next.absolute, child), relative: path.join(next.relative, child) });
              continue;
            }
            if (!stat.isFile()) continue;
            copyOne(next.relative, next.absolute, stat.size);
          }
        }
      } else {
        // Single file
        // One stat instead of exists-then-stat, so a file rotated away in between is simply absent.
        let stat: fs.Stats | null = null;
        try {
          stat = fs.statSync(sourcePath);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        if (stat?.isFile()) copyOne(entry, sourcePath, stat.size);
      }
    }

    // A staged file whose live original went away in the meantime (a write-ahead
    // log removed when its last connection closed) still belongs to the moment
    // that was staged. Staging applied every deny layer; they are applied again here.
    for (const [relative, stagedPath] of staged) {
      if (copied.has(relative) || isDeniedForBackup(relative) || inJobFolder(relative)) continue;
      moveStagedIn(relative, stagedPath);
    }

    // Not in `files`: a restore by an older version would put them into the state folder.
    const besideFiles: string[] = [];
    for (const { relative, absolute, size } of jobFiles.beside) {
      if (staysInside(path.relative(stateRoot, absolute)) && !backupSource(stateRoot, absolute)) continue;
      const dest = path.join(snapshotDir, BESIDE, relative);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try { fs.copyFileSync(absolute, dest); } catch (error) {
        if (goneDuringCopy(error)) continue;
        throw error;
      }
      totalBytes += size;
      besideFiles.push(relative);
    }

    const integrityHash = this.computeIntegrityHash(files, totalBytes);

    const snapshot: BackupSnapshot = {
      id,
      createdAt: new Date().toISOString(),
      trigger,
      files,
      totalBytes,
      integrityHash,
      jobFiles: describeJobFiles(this.stateDir, jobFiles, files, besideFiles),
      ...(besideFiles.length > 0 ? { besideFiles } : {}),
      agentHome: path.dirname(path.resolve(this.stateDir)),
    };

    // Write manifest
    fs.writeFileSync(
      path.join(snapshotDir, 'manifest.json'),
      JSON.stringify(snapshot, null, 2),
    );

    if (vanished > 0) console.warn(`[BackupManager] ${vanished} file(s) went away during the copy and are not in snapshot ${id}`);
    return snapshot;
  }

  /**
   * A staged entry is only honoured when it is what stageSqliteFiles() produces:
   * a point-in-time file, addressed by a plain relative path inside the state
   * directory, whose copy sits directly inside one of this manager's staging
   * directories. Anything else could write outside the snapshot or carry a file
   * the include rules never chose.
   */
  private isAcceptableStagedEntry(key: string, stagedPath: string): boolean {
    if (typeof stagedPath !== 'string' || !isPointInTimeFile(key) || isDeniedForBackup(key)) return false;
    if (path.isAbsolute(key) || stagedKey(key) !== key || key.split('/').some((seg) => seg === '..' || seg === '.' || seg === '')) return false;
    const stagingDir = path.dirname(path.resolve(stagedPath));
    return path.dirname(stagingDir) === this.backupsDir && path.basename(stagingDir).startsWith(STAGING_DIR_PREFIX);
  }

  /**
   * The real path of a staged copy that may be moved, or null. A move takes the file
   * away from where it was, so it must be the staged copy itself: a plain file with no
   * other name, directly inside a real staging folder of this manager. A link in either
   * place could lead to a live file.
   */
  private ownStagedFile(stagedPath: string): string | null {
    const file = path.resolve(stagedPath);
    const stagingDir = path.dirname(file);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1 || !fs.lstatSync(stagingDir).isDirectory()) return null;
    const realDir = fs.realpathSync(stagingDir);
    if (path.dirname(realDir) !== fs.realpathSync(this.backupsDir)) return null;
    return path.join(realDir, path.basename(file));
  }

  /**
   * Remove snapshot directories that never got a manifest (the process was
   * killed mid-copy) once they are older than `olderThanMs`. They are invisible
   * to listSnapshots() and pruneSnapshots(), so nothing else reclaims them.
   * The age bound keeps a copy still in progress safe. Returns how many.
   */
  sweepAbandonedSnapshots(olderThanMs = 24 * 60 * 60 * 1000, now = Date.now()): number {
    let removed = 0;
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(this.backupsDir, { withFileTypes: true }); } catch { return 0; }
    for (const entry of entries) {
      if (!entry.isDirectory() || !SNAPSHOT_ID_PATTERN.test(entry.name)) continue;
      const dir = path.join(this.backupsDir, entry.name);
      try {
        if (fs.existsSync(path.join(dir, 'manifest.json'))) continue;
        if (now - fs.statSync(dir).mtimeMs < olderThanMs) continue;
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'src/core/BackupManager.ts:sweepAbandonedSnapshots' });
        removed++;
      } catch { /* @silent-fallback-ok: an abandoned directory that cannot be removed now is tried again by the next snapshot */ }
    }
    return removed;
  }

  /** Entry-level deny layers (blocked names and blocked prefixes), shared by staging. */
  private isEntryBlocked(entry: string): boolean {
    const baseName = path.basename(entry).replace(/\/$/, '');
    if (BLOCKED_FILES.has(baseName) || BLOCKED_FILES.has(entry)) return true;
    const folded = path.normalize(entry).toLowerCase();
    for (const prefix of BLOCKED_PATH_PREFIXES) {
      if (folded.startsWith(prefix.toLowerCase())) return true;
    }
    return false;
  }

  /**
   * Take point-in-time copies of every SQLite file (database, write-ahead log,
   * shared-memory file) and the feedback drain checkpoint record in the
   * included set, for a snapshot whose bulk copy then runs off the main thread.
   *
   * Runs synchronously ON the caller's thread, on purpose: nothing in this
   * process can write to a database between its copy and its log's copy. That
   * is the guarantee the fully synchronous createSnapshot() gave by blocking
   * for the whole copy; this keeps it for the handful of files that need it.
   * Large files are cloned where the filesystem supports it (APFS, btrfs, XFS),
   * so the cost is a few metadata operations rather than the data. Elsewhere the
   * caller's thread writes them in full.
   *
   * Returns the staging directory (the caller removes it) and a map of
   * stateDir-relative path to staged copy, for ONE createSnapshot() call: it moves
   * the copies it uses into the snapshot.
   */
  stageSqliteFiles(): StagedBackupSources {
    fs.mkdirSync(this.backupsDir, { recursive: true });
    const dir = fs.mkdtempSync(path.join(this.backupsDir, STAGING_DIR_PREFIX));
    const stateRoot = fs.realpathSync(this.stateDir);
    const sources: Record<string, string> = {};
    let index = 0;
    const stage = (relative: string, absolute: string): void => {
      if (!isPointInTimeFile(relative) || isDeniedForBackup(relative)) return;
      const target = path.join(dir, String(index++));
      try {
        // A directory that merely has a database-like name is not staged.
        const permitted = backupSource(stateRoot, absolute);
        if (!permitted || !fs.statSync(permitted).isFile()) return;
        copyDatabaseFile(permitted, target);
        sources[stagedKey(relative)] = target;
      } catch (error) {
        // A file that vanished between the listing and the copy is simply not staged.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    };
    try {
      for (const entry of this.resolveIncludedFiles()) {
        if (isDeniedForBackup(entry) || this.isEntryBlocked(entry)) continue;
        const sourcePath = backupSource(stateRoot, path.join(this.stateDir, entry));
        if (!sourcePath) continue;
        if (!entry.endsWith('/')) { stage(entry, sourcePath); continue; }
        const pending = [{ absolute: sourcePath, relative: entry }];
        while (pending.length > 0) {
          const next = pending.pop()!;
          let children: fs.Dirent[];
          try { children = fs.readdirSync(next.absolute, { withFileTypes: true }); } catch { continue; }
          for (const child of children) {
            const relative = path.join(next.relative, child.name);
            if (isDeniedForBackup(relative)) continue;
            if (child.isDirectory()) pending.push({ absolute: path.join(next.absolute, child.name), relative });
            else if (child.isFile()) stage(relative, path.join(next.absolute, child.name));
          }
        }
      }
    } catch (error) {
      this.removeStaging(dir);
      throw error;
    }
    return { dir, sources };
  }

  /** Remove one staging directory. Refuses anything that is not a staging directory of this manager. */
  removeStaging(dir: string): void {
    const resolved = path.resolve(dir);
    if (path.dirname(resolved) !== this.backupsDir || !path.basename(resolved).startsWith(STAGING_DIR_PREFIX)) return;
    try {
      SafeFsExecutor.safeRmSync(resolved, { recursive: true, force: true, operation: 'src/core/BackupManager.ts:removeStaging' });
    } catch { /* @silent-fallback-ok: a staging directory left behind is swept by the next snapshot */ }
  }

  /** Remove staging directories a crashed run left behind (older than `olderThanMs`). Returns how many. */
  sweepStaleStaging(olderThanMs = 60 * 60 * 1000, now = Date.now()): number {
    let removed = 0;
    let names: string[];
    try { names = fs.readdirSync(this.backupsDir); } catch { /* @silent-fallback-ok: no readable backups directory means nothing to sweep; the next snapshot sweeps again */ return 0; }
    for (const name of names) {
      if (!name.startsWith(STAGING_DIR_PREFIX)) continue;
      const dir = path.join(this.backupsDir, name);
      try {
        if (now - fs.statSync(dir).mtimeMs < olderThanMs) continue;
      } catch { /* @silent-fallback-ok: a staging directory that vanished mid-sweep needs no removal */ continue; }
      this.removeStaging(dir);
      removed++;
    }
    return removed;
  }

  /**
   * Create an auto-snapshot before a session (debounced to max 1 per 30 minutes).
   */
  autoSnapshot(): BackupSnapshot | null {
    if (!this.config.enabled) return null;

    const now = Date.now();
    const thirtyMinutes = 30 * 60 * 1000;
    if (now - this.lastAutoSnapshot < thirtyMinutes) return null;

    this.lastAutoSnapshot = now;
    return this.createSnapshot('auto-session');
  }

  /**
   * List all snapshots sorted by date (newest first).
   */
  listSnapshots(): BackupSnapshot[] {
    if (!fs.existsSync(this.backupsDir)) return [];

    const entries = fs.readdirSync(this.backupsDir, { withFileTypes: true });
    const snapshots: BackupSnapshot[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (!SNAPSHOT_ID_PATTERN.test(entry.name)) continue;

      const manifestPath = path.join(this.backupsDir, entry.name, 'manifest.json');
      if (!fs.existsSync(manifestPath)) continue;

      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        snapshots.push(manifest);
      } catch {
        // Skip corrupted manifests
      }
    }

    return snapshots.sort((a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  /**
   * Restore files from a snapshot.
   * Creates a pre-restore backup first, then copies snapshot files back.
   *
   * Throws if:
   * - Any sessions are active
   * - Snapshot ID is invalid
   * - Manifest integrity check fails
   */
  restoreSnapshot(id: string): RestoreResult {
    // Session guard — enforced at the method level, not just at call sites
    if (this.isSessionActive?.()) {
      throw new Error('Cannot restore while sessions are active. Stop all sessions first.');
    }

    if (!this.validateSnapshotId(id)) {
      throw new Error(`Invalid snapshot ID: ${id}`);
    }

    const snapshotDir = this.getSnapshotPath(id);
    if (!fs.existsSync(snapshotDir)) {
      throw new Error(`Snapshot not found: ${id}`);
    }

    // Read and validate manifest
    const manifestPath = path.join(snapshotDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Manifest not found in snapshot: ${id}`);
    }

    const manifest: BackupSnapshot = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    // Integrity check
    if (manifest.integrityHash) {
      const expected = this.computeIntegrityHash(manifest.files, manifest.totalBytes);
      if (expected !== manifest.integrityHash) {
        throw new Error(`Integrity check failed for snapshot ${id} — manifest may be tampered`);
      }
    }

    // Checked before anything is written: a restore that skipped a missing file would report success for a file it never brought back.
    const missing = manifest.files.filter((file) => !isDeniedForBackup(file) && !fs.existsSync(path.join(snapshotDir, file)));
    missing.push(...(manifest.besideFiles ?? []).filter((file) => staysInside(path.normalize(file)) && !fs.existsSync(path.join(snapshotDir, BESIDE, file))));
    if (missing.length > 0) {
      throw new Error(`Backup ${id} is incomplete, nothing was restored: ${missing.length} of ${manifest.files.length + (manifest.besideFiles?.length ?? 0)} files are missing, the first is ${missing[0]}`);
    }

    // Create a pre-restore backup. Its clean-up must not remove the one being restored, which can be the oldest.
    this.createSnapshot('manual', { keep: id });

    // Restore files
    const restoreRoot = fs.realpathSync(this.stateDir);
    let result: RestoreResult = {};
    let jobFilesBack = false;
    const toNewHome = this.pathTurner(manifest.agentHome);
    let noConversations: string | null = null;
    // Publish trust last so a later file copy cannot fail before the route gets the reload signal.
    const isTrustFile = (file: string) => stagedKey(file).toLowerCase() === TRUST_PROFILES;
    const files = manifest.files.filter(file => !isTrustFile(file));
    const trustEntry = manifest.files.find(isTrustFile);
    if (trustEntry) files.push(trustEntry);
    for (const file of files) {
      // A PRE-fix snapshot (or one crafted on another machine) may carry
      // excluded per-machine state — apply the same three deny layers on the
      // way back in, not just at snapshot time (ACT-1201).
      if (isDeniedForBackup(file)) {
        console.warn(`[BackupManager] Skipping excluded file during restore: ${file}`);
        continue;
      }
      const src = path.join(snapshotDir, file);
      const dest = path.join(this.stateDir, file);

      // Deny on the RESOLVED write target too (threadline-machine-local-pairing-
      // policy, Files → Fences): a live symlink at the name, or at a folder above
      // it, must not carry the copy into a denied folder. Checked before mkdir,
      // which would otherwise create folders through the link.
      const trustFile = file === trustEntry;
      const target = resolveRestoreTarget(restoreRoot, dest);
      if (trustFile && (target === null || !isTrustFile(target))) {
        result = skippedTrust('The local trust list path is unavailable. Saved blocks were skipped.');
        continue;
      }
      if (target === null || isDeniedForBackup(target)) {
        console.warn(`[BackupManager] Skipping file whose restore target is excluded: ${file}`);
        continue;
      }

      // Validate path containment
      const resolvedSrc = path.resolve(src);
      if (!resolvedSrc.startsWith(snapshotDir)) {
        console.warn(`[BackupManager] Skipping file outside snapshot: ${file}`);
        continue;
      }

      // Newer lines on this disk would come back on top of the restored store. The backup made just now holds them.
      const lines = appendedPromises(file);
      if (lines && !manifest.files.includes(lines)) SafeFsExecutor.safeRmSync(path.join(this.stateDir, lines), { force: true, operation: 'src/core/BackupManager.ts:restore-drops-newer-promise-lines' });

      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (isTrustFile(target)) {
        if (trustFile) result = restoreTrustProfiles(src, dest);
        continue;
      }
      if (CONVERSATION_FILES.includes(stagedKey(file))) {
        // The log and the shared-memory file are part of the database, not files of their own.
        const unread = stagedKey(file) === CONVERSATIONS ? restoreConversations(snapshotDir, this.stateDir) : null;
        if (unread) { console.warn(unread); noConversations = unread; }
        continue;
      }
      fs.copyFileSync(src, dest);
      jobFilesBack ||= inJobFolder(file);
      if (inJobFolder(file) || file === 'jobs.json') toNewHome(dest);
      // Promises that come back older than they were: with this number the next start takes a new identity
      // (CommitmentTracker, rewind detection). In an empty home no side file would say so, and the other machines
      // would never ask for what is promised next. The first save writes the real number.
      if (stagedKey(file) === 'state/commitments.json') fs.writeFileSync(`${dest}.meta.json`, JSON.stringify({ highWaterSeq: Number.MAX_SAFE_INTEGER })); /* state-registry: commitments */
    }

    this.restoreBesideFiles(snapshotDir, manifest.besideFiles ?? [], toNewHome);
    if (jobFilesBack && !manifest.agentHome) console.warn(`[BackupManager] Backup ${id} does not say which folder it was made in. If that was another one, jobs that name it by its full path still point there.`);

    // Built-in job files and scripts came back as old as the snapshot. The next start renews them only when it
    // does not find the installed version noted here as done.
    if (jobFilesBack) {
      try {
        SafeFsExecutor.safeRmSync(path.join(this.stateDir, 'state', 'last-migrated-version.json'), { force: true, operation: 'src/core/BackupManager.ts:restore-renews-built-ins' });
      } catch (err) {
        console.warn(`[BackupManager] Built-in job files may stay as old as the snapshot until the next update: ${err instanceof Error ? err.message : String(err)}`); // @silent-fallback-ok — the restore itself succeeded
      }
    }

    askForDocuments(this.stateDir, id);

    // The server reads this at its next start (recommended-services.md, `state-loss-risk`). After the copy, so a
    // marker inside the snapshot never wins. A marker that can't be written never fails the restore.
    try {
      writeRestoreMarker(this.stateDir, id);
    } catch (err) {
      console.warn(`[BackupManager] Restore marker not written: ${err instanceof Error ? err.message : String(err)}`); // @silent-fallback-ok — the restore itself succeeded; only the follow-up check is skipped
    }
    if (noConversations) result = { ...result, notRestored: [...(result.notRestored ?? []), CONVERSATIONS], warning: [result.warning, noConversations].filter(Boolean).join(' ') };
    return result;
  }

  /** Turns the folder a snapshot was made in into this one, in a job file or program just put back. */
  private pathTurner(oldHome: string | undefined): (file: string) => void {
    const newHome = path.dirname(path.resolve(this.stateDir));
    if (typeof oldHome !== 'string' || !path.isAbsolute(oldHome) || path.dirname(oldHome) === oldHome || oldHome === newHome) return () => {};
    return (file) => {
      const bytes = fs.readFileSync(file);
      const text = bytes.toString('utf-8');
      if (!Buffer.from(text, 'utf-8').equals(bytes)) return; // not a text
      const turned = withNewHome(text, oldHome, newHome);
      if (turned === text) return;
      const { mode } = fs.statSync(file);
      fs.chmodSync(file, mode | 0o200); // a read-only program came back read-only
      fs.writeFileSync(file, turned);
      fs.chmodSync(file, mode);
    };
  }

  /** Job programs from outside the saved folders: only where nothing lies yet, and never through a link. */
  private restoreBesideFiles(snapshotDir: string, besideFiles: string[], toNewHome: (file: string) => void): void {
    const home = path.dirname(fs.realpathSync(this.stateDir));
    const root = fs.realpathSync(this.stateDir);
    for (const file of besideFiles) {
      const relative = path.normalize(file);
      const dest = path.join(home, relative);
      const inState = path.relative(root, dest);
      const source = path.join(snapshotDir, BESIDE, relative);
      if (!staysInside(relative) || isDeniedForBackup(staysInside(inState) ? inState : relative)
        || resolveRestoreTarget(home, dest) !== relative || !fs.lstatSync(source).isFile()) {
        console.warn(`[BackupManager] Skipping a job program whose place is not in the agent's folder: ${file}`);
        continue;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try { fs.copyFileSync(source, dest, fs.constants.COPYFILE_EXCL); } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        if (!fs.readFileSync(source).equals(fs.readFileSync(dest))) console.warn(`[BackupManager] Kept the job program that lies here already: ${file}`);
        continue;
      }
      toNewHome(dest);
    }
  }

  /**
   * Prune oldest snapshots beyond the configured maximum, except `keep`.
   * Returns the number of snapshots removed.
   */
  pruneSnapshots(keep?: string): number {
    const snapshots = this.listSnapshots();
    if (snapshots.length <= this.config.maxSnapshots) return 0;

    let removed = 0;
    const toRemove = snapshots.slice(this.config.maxSnapshots).filter((snapshot) => snapshot.id !== keep);

    for (const snapshot of toRemove) {
      const dir = path.resolve(this.backupsDir, snapshot.id);
      if (dir.startsWith(this.backupsDir + path.sep)) {
        try {
          SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'src/core/BackupManager.ts:388' });
          removed++;
        } catch {
          // Skip on error
        }
      }
    }

    return removed;
  }
}
