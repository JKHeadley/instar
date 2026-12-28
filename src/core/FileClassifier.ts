import { ORIGIN_LOCAL_PROJECT_GLOBS } from '../messaging/telegram-origin/OriginLocalPaths.js';
/**
 * FileClassifier — Routes files to appropriate merge strategies before LLM resolution.
 *
 * Not all files can be text-merged. Lockfiles need regeneration, binaries need
 * ours/theirs selection, and generated artifacts should be excluded entirely.
 * This classifier prevents wasting LLM tokens on files that have deterministic
 * resolution strategies.
 *
 * From INTELLIGENT_SYNC_SPEC Section 12 — File Classification and Special Handling.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { KEY_MATERIAL_SECRET_PATTERNS, isProjectSettingsFile } from './keyMaterialPaths.js';
import { SafeGitExecutor } from './SafeGitExecutor.js';
import { IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS, isRemoteIdentityAuthorityPath } from './IdentityStore.js';
import { mergeDefaults } from './mergeDefaults.js';
import { IMPORTED_HISTORY_PROJECT_PATH } from './importedHistoryPaths.js';

// ── Types ────────────────────────────────────────────────────────────

export type FileClass =
  | 'structured-data'
  | 'source-code'
  | 'documentation'
  | 'lockfile'
  | 'binary'
  | 'generated'
  | 'large-file'
  | 'secret';

export type MergeStrategy =
  | 'programmatic'     // Tier 0: field-merge, newer-wins, union-by-id
  | 'llm'             // Tier 1→2→3: LLM escalation
  | 'regenerate'      // Delete + regenerate via package manager
  | 'ours-theirs'     // Binary: pick one side based on hash divergence
  | 'exclude'         // Generated: skip entirely
  | 'never-sync';     // Secrets: should not exist in repo

export interface ClassificationResult {
  /** The classified file type. */
  fileClass: FileClass;
  /** The recommended merge strategy. */
  strategy: MergeStrategy;
  /** For lockfiles: regeneration commands [strict, fallback]. */
  regenCommands?: string[];
  /** For lockfiles: the associated manifest file (e.g., package.json). */
  manifestFile?: string;
  /** Human-readable reason for this classification. */
  reason: string;
}

export interface FileClassifierConfig {
  /** Project directory (repo root). */
  projectDir: string;
  /** Custom lockfile patterns to add. */
  extraLockfilePatterns?: string[];
  /** Custom lockfile regeneration commands. */
  extraRegenCommands?: Record<string, string[]>;
  /** Custom binary extensions to add. */
  extraBinaryExtensions?: string[];
  /** Custom generated artifact patterns to add. */
  extraExcludePatterns?: string[];
  /** Custom secret patterns to add. */
  extraSecretPatterns?: string[];
}

// ── Default Patterns ─────────────────────────────────────────────────

const DEFAULT_LOCKFILE_PATTERNS: string[] = [
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'Cargo.lock',
  'poetry.lock',
  'Gemfile.lock',
  'composer.lock',
  'go.sum',
];

/** Regen commands: first = strict/deterministic, second = fallback. */
const DEFAULT_REGEN_COMMANDS: Record<string, string[]> = {
  'package-lock.json': ['npm ci', 'npm install --package-lock-only'],
  'pnpm-lock.yaml': ['pnpm install --frozen-lockfile', 'pnpm install'],
  'yarn.lock': ['yarn install --frozen-lockfile', 'yarn install'],
  'Cargo.lock': ['cargo generate-lockfile'],
  'poetry.lock': ['poetry lock --no-update'],
  'Gemfile.lock': ['bundle install'],
  'composer.lock': ['composer install'],
  'go.sum': ['go mod tidy'],
};

const DEFAULT_LOCKFILE_MANIFESTS: Record<string, string> = {
  'package-lock.json': 'package.json',
  'pnpm-lock.yaml': 'package.json',
  'yarn.lock': 'package.json',
  'Cargo.lock': 'Cargo.toml',
  'poetry.lock': 'pyproject.toml',
  'Gemfile.lock': 'Gemfile',
  'composer.lock': 'composer.json',
  'go.sum': 'go.mod',
};

const DEFAULT_BINARY_EXTENSIONS = new Set([
  // Images
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.svg', '.tiff',
  // Fonts
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  // Audio/Video
  '.mp3', '.mp4', '.wav', '.ogg', '.webm', '.avi', '.mov',
  // Archives
  '.zip', '.tar', '.gz', '.bz2', '.7z', '.rar',
  // Documents
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  // Databases
  '.sqlite', '.db', '.sqlite3',
  // Design
  '.psd', '.ai', '.sketch', '.fig',
  // Compiled
  '.wasm', '.dylib', '.so', '.dll', '.exe', '.o', '.a',
  // Other
  '.bin', '.dat',
]);

const DEFAULT_GENERATED_PATTERNS = [
  ...ORIGIN_LOCAL_PROJECT_GLOBS,
  'dist/', 'build/', '.next/', 'out/',
  'node_modules/', '__pycache__/', '.pytest_cache/',
  '*.min.js', '*.min.css', '*.map',
  'coverage/', '.nyc_output/',
  'target/',  // Rust/Java
  // Integrated-Being v1 — per-machine ledger, never synced across machines.
  // If this ever ends up in a merge, prefer ours and exclude from LLM conflict
  // resolution. See docs/specs/integrated-being-ledger-v1.md §Multi-machine.
  '.instar/shared-state.jsonl',
  '.instar/shared-state.jsonl.*',
  // Agent-local runtime and generated state. These may be valuable locally, but
  // they are not source-controlled sync artifacts.
  '.instar/autonomous/',
  '.instar/backups/',
  '.instar/bin/',
  '.instar/episodes/',
  '.instar/hook-events/',
  '.instar/ledger/',
  // Locks and counters of this one machine (spend ledger, project rounds, worktree creation).
  '.instar/local/',
  '.instar/logs/',
  // Git may report the whole untracked directory. path.relative drops its trailing slash.
  '.instar/tmp',
  '.instar/tmp/',
  '.instar/messages/',
  '.instar/reports/',
  '.instar/server-data/',
  '.instar/sessions/',
  '.instar/shadow-install*',
  '.instar/telegram-images/',
  '.instar/app-conversations/',
  '.instar/app-media/',
  '.instar/telegram-inbound/',
  '.instar/threadline/',
  '.instar/views/',
  '.instar/worktree-monitor/',
  // Standby-write reconciliation §3.1 (I9 second axis — the wave-1 build
  // item): these stores are classified MACHINE-LOCAL (per-machine single
  // writer with a logical convergence story — WS2.5 replication for the
  // evolution action queue; pool-scope GET merge + WS4.1 for attention), so
  // their FILES must not ride git-sync: two machines rewriting the same
  // git-synced file manufacture recurring merge conflicts no matter how the
  // logical state converges (the round-2 S1 lesson). Deliberately NOT the
  // whole `.instar/state/` tree — only the paths whose classification names
  // `git-sync-excluded` as its file-level arm.
  '.instar/state/attention-items.json',
  '.instar/state/attention-items-archive.json',
  '.instar/state/evolution/',
  '.instar/state/boot-session-census',
  '.instar/state/boot-session-census/',
  // Context-aware outbound review (§D9.4b) — the review-canary-battery route's
  // write targets, classified MACHINE-LOCAL with an ephemeral-rebuildable
  // story: the per-machine topic-memory SQLite (canary fixtures transit its
  // reserved negative topic ids; a live binary db must never git-sync) and the
  // D8 decision log (per-machine soak evidence, never converged).
  '.instar/topic-memory.db',
  'logs/response-review-decisions.jsonl',
  // External-hog sentinel arm marker — per-machine PIN consent to LIVE kills
  // on THIS machine. Classified MACHINE-LOCAL with git-sync-excluded on BOTH
  // axes: syncing the marker would silently arm a peer's sentinel the operator
  // never consented to (the silent-re-arm class the armEpoch design prevents).
  '.instar/state/external-hog-arm.json',
  // Dashboard "default for dashboard-created topics" record — machine-local in
  // v1 (dashboard-door-model-controls §7, migrating-to-unified via #2085). Its
  // WriteDomainRegistry story names git-sync-excluded as the file-level arm.
  '.instar/state/new-topic-default-profile.json',
  // Job cost reduction (job-cost-reduction §5.4, §13): the anomaly episode store
  // and the triage caps/cooldown state are live observations of THIS machine
  // (its disk, sessions, process slots), written directly outside guardWrite.
  // Classified MACHINE-LOCAL with git-sync-excluded as the file-level arm.
  '.instar/state/job-anomaly-episodes.json',
  // Job-mode checks describe the local executable and login, including the positive control.
  '.instar/state/job-mode-checks/',
  '.instar/state/job-triage-state.json',
  // Portable-job approvals, replay ledger, inbox, and import journal are local to
  // one exact agent root. Git-sync must not carry consent or staged bundles.
  '.instar/state/job-portable-*',
  // Disk Steward (docs/specs/disk-steward.md): samples, cadence, prune run records
  // and results describe THIS machine's disk (hardware-bound); another machine
  // reading them would watch the wrong disk or recover the wrong process group.
  '.instar/state/disk-steward/',
  // Quota pacing (docs/specs/quota-pacing-forecast.md §4): each machine's own quota-reading
  // history. Merged live on read through GET /quota-pacing, so syncing it would only create
  // conflicts; it is derived telemetry and rebuilds after a restore.
  '.instar/state/quota-history/',
  // Regenerable downloads (embedding model, cloudflared binary) kept outside the install
  // folder so updates keep them (docs/specs/caches-outside-install-folder.md). Excluded by
  // code for homes whose project .gitignore predates the `.instar/state/` line.
  '.instar/state/caches/',
];

const DEFAULT_SECRET_PATTERNS = [
  // A tracked decision log must stay local even when Git ignores only new files.
  'state/judgment-provenance/',
  // machine-self-assertion FD9: every file read by the identity auto-accept
  // composite is excluded from git-sync by the same manifest that fences the
  // files API. New evidence inputs must join this list or the static test fails.
  ...IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS,
  '.env', '.env.*',
  '*.pem', '*.key', '*.p12', '*.pfx',
  '*credentials*', '*secret*',
  'id_rsa', 'id_ed25519', 'id_ecdsa',
  '.npmrc',  // may contain tokens
  '.claude.json',
  '.mcp.json',
  '.instar/agent-tokens/',
  '.instar/cloudflared-*.yml',
  '.instar/config.json',
  '.instar/config.json.*',
  '.instar/identity.json',
  '.instar/machine/identity.json',
  '.instar/machine/*key*',
  '.instar/secrets/',
  // Signed-in Chrome profiles and the Linux driver's per-machine install state:
  // the same folders the file routes and backups refuse.
  '.instar/state/playwright-profiles/',
  '.instar/state/xdrive/',
  // A person's imported Claude/ChatGPT history stays on this machine only.
  IMPORTED_HISTORY_PROJECT_PATH,
  // Key material as PREFIXES (a2a-single-agent-identity §5.3): the exact
  // `.instar/identity.json` match above left `identity.json.superseded-*`
  // syncable; these cover every sibling and the other key files by the same
  // list the file routes, backup and gitignore use.
  ...KEY_MATERIAL_SECRET_PATTERNS,
];

const SOURCE_CODE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.pyw',
  '.rs', '.go', '.java', '.kt', '.scala',
  '.c', '.cpp', '.cc', '.h', '.hpp',
  '.rb', '.php', '.swift', '.m',
  '.sh', '.bash', '.zsh', '.fish',
  '.sql', '.graphql', '.gql',
  '.r', '.R', '.jl',
  '.lua', '.zig', '.nim', '.v',
  '.css', '.scss', '.sass', '.less', '.styl',
  '.html', '.htm', '.xml', '.xsl',
  '.vue', '.svelte', '.astro',
  '.prisma', '.proto', '.thrift',
  '.toml', '.yaml', '.yml', '.ini', '.cfg',
]);

const DOC_EXTENSIONS = new Set([
  '.md', '.mdx', '.txt', '.rst', '.adoc', '.org',
]);

// ── Classifier ───────────────────────────────────────────────────────

export class FileClassifier {
  private projectDir: string;
  private lockfilePatterns: string[];
  private regenCommands: Record<string, string[]>;
  private binaryExtensions: Set<string>;
  private generatedPatterns: string[];
  private secretPatterns: string[];

  constructor(config: FileClassifierConfig) {
    this.projectDir = config.projectDir;
    this.lockfilePatterns = [
      ...DEFAULT_LOCKFILE_PATTERNS,
      ...(config.extraLockfilePatterns ?? []),
    ];
    this.regenCommands = mergeDefaults(DEFAULT_REGEN_COMMANDS, (config.extraRegenCommands ?? {}));
    this.binaryExtensions = new Set([
      ...DEFAULT_BINARY_EXTENSIONS,
      ...(config.extraBinaryExtensions ?? []),
    ]);
    this.generatedPatterns = [
      ...DEFAULT_GENERATED_PATTERNS,
      ...(config.extraExcludePatterns ?? []),
    ];
    this.secretPatterns = [
      ...DEFAULT_SECRET_PATTERNS,
      ...(config.extraSecretPatterns ?? []),
    ];
  }

  /**
   * Classify a file and determine its merge strategy.
   */
  classify(filePath: string): ClassificationResult {
    // git's `diff --name-only` already yields paths relative to the repo root
    // (= projectDir). Re-running path.relative on an already-relative path
    // resolves it against process.cwd() — which mangles it whenever cwd differs
    // from projectDir or projectDir has a symlink component, misclassifying
    // .instar/ state files (machines/registry.json) as 'llm' so the
    // deterministic resolvers never run. Only relativize an ABSOLUTE input.
    const relPath = path.isAbsolute(filePath) ? path.relative(this.projectDir, filePath) : filePath;
    const basename = path.basename(relPath);
    const ext = path.extname(relPath).toLowerCase();

    // Check in priority order (most specific → most general)

    // 1. Secrets — never sync
    if (isRemoteIdentityAuthorityPath(relPath) || isProjectSettingsFile(relPath) || this.isSecret(relPath, basename)) {
      return {
        fileClass: 'secret',
        strategy: 'never-sync',
        reason: `Secret file detected: ${basename}`,
      };
    }

    // 2. Generated artifacts — exclude from sync
    if (this.isGenerated(relPath)) {
      return {
        fileClass: 'generated',
        strategy: 'exclude',
        reason: `Generated artifact: ${relPath}`,
      };
    }

    // 3. Lockfiles — regenerate, never text-merge
    const lockfileMatch = this.isLockfile(basename);
    if (lockfileMatch) {
      return {
        fileClass: 'lockfile',
        strategy: 'regenerate',
        regenCommands: this.regenCommands[lockfileMatch] ?? [],
        manifestFile: DEFAULT_LOCKFILE_MANIFESTS[lockfileMatch],
        reason: `Lockfile: ${basename} (regenerate via package manager)`,
      };
    }

    // 4. Binary files — ours/theirs
    if (this.binaryExtensions.has(ext)) {
      return {
        fileClass: 'binary',
        strategy: 'ours-theirs',
        reason: `Binary file: ${basename} (${ext})`,
      };
    }

    // 5. Structured data (.instar/ JSON/YAML) — programmatic
    if (this.isStructuredData(relPath, ext)) {
      return {
        fileClass: 'structured-data',
        strategy: 'programmatic',
        reason: `Structured data: ${relPath}`,
      };
    }

    // 6. Documentation — LLM with section-aware context
    if (DOC_EXTENSIONS.has(ext)) {
      return {
        fileClass: 'documentation',
        strategy: 'llm',
        reason: `Documentation: ${basename}`,
      };
    }

    // 7. Source code — LLM escalation
    if (SOURCE_CODE_EXTENSIONS.has(ext)) {
      return {
        fileClass: 'source-code',
        strategy: 'llm',
        reason: `Source code: ${basename} (${ext})`,
      };
    }

    // 8. Unknown — treat as source code (safe default: LLM tries, then human)
    return {
      fileClass: 'source-code',
      strategy: 'llm',
      reason: `Unknown file type: ${basename} — defaulting to LLM resolution`,
    };
  }

  /**
   * Resolve a lockfile conflict by regenerating from manifest.
   * Returns true if regeneration succeeded.
   */
  regenerateLockfile(
    filePath: string,
    classification: ClassificationResult,
  ): { success: boolean; command?: string; error?: string } {
    if (classification.strategy !== 'regenerate' || !classification.regenCommands?.length) {
      return { success: false, error: 'No regeneration commands available' };
    }

    // Accept ours version of the manifest file first
    if (classification.manifestFile) {
      const manifestPath = path.join(this.projectDir, classification.manifestFile);
      if (fs.existsSync(manifestPath)) {
        try {
          SafeGitExecutor.execSync(['checkout', '--ours', classification.manifestFile], { cwd: this.projectDir,
            stdio: 'pipe', operation: 'src/core/FileClassifier.ts:299' });
          SafeGitExecutor.execSync(['add', classification.manifestFile], { cwd: this.projectDir,
            stdio: 'pipe', operation: 'src/core/FileClassifier.ts:304' });
        } catch {
          // @silent-fallback-ok — manifest checkout is pre-regen prep; regen will recreate it anyway
        }
      }
    }

    // Try regeneration commands in order (strict → fallback)
    for (const cmd of classification.regenCommands) {
      try {
        const [bin, ...args] = cmd.split(' ');
        execFileSync(bin, args, {
          cwd: this.projectDir,
          stdio: 'pipe',
          timeout: 120_000,
        });

        // Stage the regenerated lockfile
        const relPath = path.relative(this.projectDir, filePath);
        SafeGitExecutor.execSync(['add', relPath], { cwd: this.projectDir,
          stdio: 'pipe', operation: 'src/core/FileClassifier.ts:327' });

        return { success: true, command: cmd };
      } catch {
        // Try next command
        continue;
      }
    }

    return {
      success: false,
      error: `All regeneration commands failed: ${classification.regenCommands.join(', ')}`,
    };
  }

  /**
   * Resolve a binary file conflict using hash divergence detection.
   * Returns which side to pick, or 'conflict' if both sides changed.
   */
  resolveBinary(filePath: string): {
    resolution: 'ours' | 'theirs' | 'conflict';
    reason: string;
  } {
    const relPath = path.relative(this.projectDir, filePath);

    try {
      // Get hashes from git stages
      // Stage 1 = merge base, Stage 2 = ours, Stage 3 = theirs
      const baseHash = this.getStageHash(relPath, 1);
      const oursHash = this.getStageHash(relPath, 2);
      const theirsHash = this.getStageHash(relPath, 3);

      if (!baseHash || !oursHash || !theirsHash) {
        return { resolution: 'conflict', reason: 'Could not read git stages for binary file' };
      }

      const oursChanged = oursHash !== baseHash;
      const theirsChanged = theirsHash !== baseHash;

      if (oursChanged && !theirsChanged) {
        return { resolution: 'ours', reason: 'Only our side modified the binary file' };
      }
      if (!oursChanged && theirsChanged) {
        return { resolution: 'theirs', reason: 'Only their side modified the binary file' };
      }
      if (!oursChanged && !theirsChanged) {
        // Both sides identical to base — no real conflict
        return { resolution: 'ours', reason: 'No actual change on either side' };
      }

      // Both sides changed — real conflict
      return {
        resolution: 'conflict',
        reason: 'Both sides modified the binary file — needs human decision',
      };
    } catch {
      // @silent-fallback-ok — inability to inspect binary stages escalates to
      // conflict resolution, not a silent accept.
      return { resolution: 'conflict', reason: 'Error reading git stages for binary file' };
    }
  }

  // ── Private Helpers ────────────────────────────────────────────────

  private isSecret(relPath: string, basename: string): boolean {
    const normalized = relPath.replace(/\\/g, '/');
    for (const pattern of this.secretPatterns) {
      if (this.matchesPattern(normalized, basename, pattern, true)) return true;
    }
    return false;
  }

  private isGenerated(relPath: string): boolean {
    const normalized = relPath.replace(/\\/g, '/');
    for (const pattern of this.generatedPatterns) {
      if (this.matchesPattern(normalized, path.basename(normalized), pattern)) return true;
    }
    return false;
  }

  private matchesPattern(normalizedRelPath: string, basename: string, pattern: string, matchFolderItself = false): boolean {
    const normalizedPattern = pattern.replace(/\\/g, '/');
    const lowerBase = basename.toLowerCase();
    const lowerRel = normalizedRelPath.toLowerCase();
    const lowerPattern = normalizedPattern.toLowerCase();

    if (lowerPattern.endsWith('/')) {
      if (lowerRel.startsWith(lowerPattern) || lowerRel.includes('/' + lowerPattern)) return true;
      // Secret folders: the folder itself matches too, not only paths under it.
      // git status reports an untracked folder as `dir/`, and GitSync classifies
      // path.relative(projectDir, path.join(projectDir, 'dir/')), which drops
      // the trailing slash: a fenced folder (`.instar/state/machine-local/`)
      // reached the staging filter as `.instar/state/machine-local`, matched
      // nothing, and would be staged whole (threadline-machine-local-pairing-
      // policy, Files → Fences: the check runs on the resolved target). Only for
      // secret patterns: a generated pattern like `build/` must keep syncing a
      // FILE named `build`.
      if (!matchFolderItself) return false;
      const lowerDir = lowerPattern.slice(0, -1);
      return lowerRel === lowerDir || lowerRel.endsWith('/' + lowerDir);
    }

    if (lowerPattern.startsWith('*.')) {
      return lowerBase.endsWith(lowerPattern.slice(1));
    }

    if (lowerPattern.startsWith('*') && lowerPattern.endsWith('*')) {
      return lowerBase.includes(lowerPattern.slice(1, -1));
    }

    if (lowerPattern.includes('*')) {
      const escaped = lowerPattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      const re = new RegExp(`^${escaped}$`);
      return re.test(lowerRel) || re.test(lowerBase);
    }

    return lowerBase === lowerPattern || lowerRel === lowerPattern || lowerRel.endsWith('/' + lowerPattern);
  }

  private isLockfile(basename: string): string | null {
    for (const pattern of this.lockfilePatterns) {
      if (basename === pattern) return pattern;
    }
    return null;
  }

  private isStructuredData(relPath: string, ext: string): boolean {
    // .instar/ state files
    if (relPath.startsWith('.instar/') && (ext === '.json' || ext === '.yaml' || ext === '.yml')) {
      return true;
    }
    return false;
  }

  private getStageHash(relPath: string, stage: number): string | null {
    try {
      const output = SafeGitExecutor.readSync(['ls-files', '-s', '--', relPath], { cwd: this.projectDir, encoding: 'utf-8', stdio: 'pipe', operation: 'src/core/FileClassifier.ts:449' });
      // Output: "mode hash stage\tfilename" — one line per stage
      for (const line of output.trim().split('\n')) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 3 && parseInt(parts[2], 10) === stage) {
          return parts[1]; // SHA hash
        }
      }
      return null;
    } catch {
      // @silent-fallback-ok — git ls-files for blob hash lookup; null means stage not available
      return null;
    }
  }
}
