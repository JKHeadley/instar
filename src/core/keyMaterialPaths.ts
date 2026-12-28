/**
 * Key material the agent must never serve, back up, list or commit
 * (docs/specs/a2a-single-agent-identity.md §5).
 *
 * ONE list, four consumers — the file routes' code-owned never-served deny
 * (`src/server/fileRoutes.ts`), the backup exclusions (`BackupManager`), the
 * gitignore entries written at init and by the post-update migrator, and the
 * git-sync secret classifier (`FileClassifier`). Each consumer derives its own
 * spelling from THIS list so the four can never drift apart: a path added here
 * is refused, excluded, ignored and classified in the same commit, and the
 * behavioural walk test (tests/integration/file-routes-never-served-walk.test.ts)
 * fails the build when a real init + pair produces a key-bearing file that is
 * not covered.
 *
 * Every entry is a PATH PREFIX relative to the agent's state dir (`.instar/`).
 * A prefix without a trailing slash matches the file AND its siblings that
 * share the prefix — `identity.json` covers the single writer's temp names
 * (`identity.json.<pid>.<rand>.tmp`) and the renamed-aside
 * `identity.json.superseded-*` / `identity.json.invalid-*` copies, which carry
 * the same private key. A prefix WITH a trailing slash is a directory.
 *
 * Exact-path access control, not a meaning filter: Signal vs. Authority does
 * not apply to an enumerated floor, and no config key can loosen it
 * (`PATCH /api/files/config` only narrows `allowedPaths`; this list is consulted
 * before and after it). Only the KEY files under `threadline/` are listed —
 * `conversations.json`, `trust-profiles.json` and thread history are the
 * operator's own audit surfaces and stay servable.
 */
// Raw exports can contain credentials. The local importer, its state and even the
// scrubbed history are private to the originating machine and their owner-only APIs.
export const PRIVATE_IMPORT_DIRECTORIES = Object.freeze([
  'history-acquisition/', 'history-acquisition-archives/', 'import-preview-staging/', 'imported-history/',
]);

export const KEY_MATERIAL_PATHS: readonly string[] = Object.freeze([
  ...PRIVATE_IMPORT_DIRECTORIES,
  // The agent identity (routing private key). Covers `.superseded-*` /
  // `.invalid-*` siblings and the owner-only writer's temp names.
  'identity.json',
  // Legacy routing identity mirror — the same private key in the old location.
  'threadline/identity.json',
  // Listener inbox HMAC key (operator-provisioned; the daemon reads it).
  'threadline/inbox-hmac.key',
  // Invitation-token HMAC secret.
  'threadline/invitation-secret.key',
  // Signed-invitation redemption/revocation state (token material inside).
  'threadline/secure-invitations.json',
  // Instar's dedicated SSH client/host key pairs (never ~/.ssh).
  'machine-ssh/',
  // Inbound-delivery observer HMAC key.
  'state/inbound-delivery.hmac-key',
  // Always available's record of the earlier Claude sign-in (the credential itself, kept to restore
  // on turn-off) and its temp files (create-agent-accounts-and-always-on §B.4).
  'state/always-available-token',
  // Relay session tokens handed out by handshakes.
  'relay-tokens.json',
  // Headless worktree key vault (`local-state/keys.enc`) and its siblings.
  'local-state/',
  // Telegram-origin session credentials (`origin-sessions-<id>`): already in
  // ORIGIN_LOCAL_PREFIXES for gitignore + backup; listed here so the file
  // routes refuse it by the same list.
  'origin-sessions-',
  // Telegram test-group marker key (32-byte HMAC key, 0600): it decides which groups on
  // the operator's account this agent may delete (docs/specs/telegram-test-groups.md).
  'state/telegram-test-groups.key',
  // Conversation-bind token secret (32-byte HMAC key).
  'state/conversation-bind-token.secret',
  // Fold locks (context-budget-layered-summaries §14 "Fold lock"): the
  // single-machine fold signing key (`.local-key.pem`) and the lock and
  // monotonic floor files a bearer edit could lower or forge.
  'state/fold-leases/',
  // The owner record (identity-security piece 2b): signed entries whose files a bearer edit could swap or
  // trim. Never served, backed up, committed or git-synced: machines exchange it only over signed mesh
  // commands, and each judges every entry itself (owner-authentication §6).
  'state/owner-record/',
  // Manifest-integrity signing secret (`.instar/state/.manifest-key`,
  // generated at init, 0600). Found by the §5.4 walk: a key the parent lists
  // never named.
  'state/.manifest-key',
  // The machine's own signing/encryption keys + pairing session. Already
  // never-served, gitignored and never-sync through IDENTITY_AUTO_ACCEPT_
  // PROTECTED_PATHS and the scaffold; listed here because BackupManager only
  // refused the bare `machine/` ENTRY (basename equality) — an includeFiles
  // entry naming `machine/signing-key.pem` directly was copied. Found by the
  // §5.4 walk.
  'machine/',
  // Remediation key vault's env-passphrase flatfile backend
  // (`RemediationKeyVault`, AES-256-GCM, 0600). Same class as the headless
  // key vault above. Found by the second-pass review of §5.4.
  'remediation-keys.age',
  // Telemetry HMAC secret (`TelemetryAuth`, 32 random bytes, 0600). The
  // install-id beside it is a bare UUID, not key material, and stays servable.
  // Found by the second-pass review of §5.4.
  'telemetry/local-secret',
  // Lifeline ingress secret (32 random bytes, hex, 0600): the proof a request
  // on the internal Telegram routes came from the lifeline. Covers the
  // creator's temp names (`lifeline-ingress-secret.<pid>.<rand>.tmp`) AND the
  // guard's evidence file `lifeline-ingress-secret.guard.json` (whether the
  // guard is armed / graduated): not a key, but if the file editor could
  // rewrite it, the Bearer token alone could disarm the guard.
  // docs/specs/telegram-internal-route-lifeline-secret.md
  'state/lifeline-ingress-secret',
  // Button-tap claim store of the same guard (which taps were already
  // applied). Same reason: not a key, but must not be editable over HTTP.
  'state/telegram-callback-seen.json',
  // The lifeline-restart signal. Server-side writes caused by an unverified
  // request are on a persisted budget; a file-editor write would step around
  // it and spend the lifeline's shared daily restart cap.
  'state/lifeline-restart-requested.json',
  // Threadline MCP local secret (32 random bytes, hex, 0600): the credential the
  // agent's own sessions present on POST /mcp/threadline. Covers the creator's
  // temp names (`local-mcp-secret.<pid>.<rand>.tmp`) too.
  // docs/specs/threadline-mcp-local-http.md D2
  'state/local-mcp-secret',
  // The same-network listener's TLS private key (identity A4, 0600): the key a phone at home pins.
  // Covers the writer's temp names too. docs/specs/identity-security-piece3e-same-network-first-phone.md
  'state/same-network-tls.key',
  // Whether the same-network listener is open and on which networks. Not a key, but only the owner at
  // the computer may open the listener; a file-editor write would be a way round that from outside.
  'state/same-network.json',
  // The app's one-time ceremony credential (identity A5, 0600, its hash only). Never written over HTTP:
  // a file-editor write would mint a credential from outside the agent's own system. Covers the
  // writer's temp names too. docs/specs/identity-security-piece3e-same-network-first-phone.md §4.6
  'state/ceremony-credential.json',
]);

/**
 * The settings file and every copy of it, in `.instar/` and `.instar/state/`: each can hold the agent's
 * token. A copy is told by how its name BEGINS (`config.` or `config-`, a JSON file), so an ordinary
 * `configuration-notes.md` or `state/github-monitor-config.json` is none. One list for the ignore rules,
 * the automatic save, the state copy and the file routes. Paths from `.instar/`.
 */
export const SETTINGS_FILE_GLOBS: readonly string[] = Object.freeze(
  ['config.*json*', 'config-*json*'].flatMap((name) => [name, `state/${name}`]),
);
/** The same as rules for `.instar/.gitignore`; the slash keeps them to the two folders. */
export const SETTINGS_GITIGNORE_STATE: readonly string[] = Object.freeze(SETTINGS_FILE_GLOBS.map((p) => `/${p}`));
/** The same as rules for the project's `.gitignore`. */
export const SETTINGS_PROJECT_GLOBS: readonly string[] = Object.freeze(SETTINGS_FILE_GLOBS.map((p) => `.instar/${p}`));
/** Whether a path from `.instar/` is the settings file or a copy of it. */
export const isSettingsFile = (name: string): boolean => /^(state\/)?config[.-][^/]*json/i.test(name);
/** The same for a path from the project's folder. */
export const isProjectSettingsFile = (p: string): boolean => /^\.instar[\\/]/i.test(p) && isSettingsFile(p.slice('.instar/'.length).replace(/\\/g, '/'));

/**
 * Concrete key FILES (not directories) whose inode a hard link elsewhere could
 * carry under an innocent name. `read`/`download` compare the opened
 * descriptor's device+inode against each of these when the descriptor
 * reports `nlink > 1` (§5.2). stateDir-relative; the machine identity keys
 * (already never-served through `.instar/machine/`) are included because a
 * hard link to them escapes every prefix check just the same.
 */
export const KEY_MATERIAL_FILES: readonly string[] = Object.freeze([
  // Fixed import metadata and SQLite sidecars. Dynamically named chat and archive files are protected by path.
  ...['history-acquisition/jobs.sqlite', 'history-acquisition/worker-lock.sqlite', 'imported-history/write-lock.sqlite']
    .flatMap(file => ['', '-wal', '-shm', '-journal'].map(suffix => file + suffix)),
  'imported-history/manifest.json',
  'identity.json',
  'threadline/identity.json',
  'threadline/inbox-hmac.key',
  'threadline/invitation-secret.key',
  'threadline/secure-invitations.json',
  'state/inbound-delivery.hmac-key',
  'relay-tokens.json',
  'local-state/keys.enc',
  'state/conversation-bind-token.secret',
  'state/.manifest-key',
  'machine/signing-key.pem',
  'machine/encryption-key.pem',
  'machine/secrets-master.key',
  // identity-security piece 3a §2: a lone agent's record-only key (signs owner-record entries, never mesh traffic).
  'machine/owner-record-key.pem',
  'secrets/passkeys/store.enc',
  'remediation-keys.age',
  'telemetry/local-secret',
  'state/lifeline-ingress-secret',
  'state/local-mcp-secret',
  'state/same-network-tls.key',
  'state/ceremony-credential.json',
  'state/always-available-token.json',
  'config.json',
]);

/**
 * Directories whose key files carry GENERATED names a static list cannot
 * enumerate (`machine-ssh/<kind>-ed25519-g<N>`), plus the stateDir-root name
 * prefix of the origin-session credential files (`origin-sessions-<digest>`).
 * The hard-link check (§5.2) lists these at request time — only on the rare
 * `nlink > 1` path — so a hard link to a generation-named key is caught too.
 */
export const KEY_MATERIAL_DYNAMIC_DIRS: readonly string[] = Object.freeze(['machine-ssh/']);
export const KEY_MATERIAL_ROOT_NAME_PREFIXES: readonly string[] = Object.freeze(['origin-sessions-']);

/** The project-relative spelling the file routes match (`.instar/<prefix>`). */
export const KEY_MATERIAL_NEVER_SERVED_PREFIXES: readonly string[] = Object.freeze(
  KEY_MATERIAL_PATHS.map((p) => `.instar/${p}`),
);

/**
 * Both spellings BackupManager's prefix set uses: `includeFiles` entries
 * resolve relative to stateDir (`identity.json`), while callers may also
 * express the project-relative form (`.instar/identity.json`).
 */
export const KEY_MATERIAL_BACKUP_PREFIXES: readonly string[] = Object.freeze([
  ...KEY_MATERIAL_PATHS,
  ...KEY_MATERIAL_PATHS.map((p) => `.instar/${p}`),
]);

/**
 * Gitignore entries for the agent's INTERNAL state repo (`.instar/.gitignore`,
 * stateDir-relative). A directory prefix is written as-is; a file prefix gets
 * a trailing `*` so the writer's temp names and renamed-aside siblings are
 * ignored too (the same convention as ORIGIN_LOCAL_GITIGNORE).
 */
export const KEY_MATERIAL_GITIGNORE_STATE: readonly string[] = Object.freeze(
  KEY_MATERIAL_PATHS.map((p) => (p.endsWith('/') ? p : `${p}*`)),
);

/** Gitignore entries for the PROJECT repo (`<projectDir>/.gitignore`). */
export const KEY_MATERIAL_GITIGNORE_PROJECT: readonly string[] = Object.freeze(
  KEY_MATERIAL_GITIGNORE_STATE.map((p) => `.instar/${p}`),
);

/**
 * FileClassifier secret patterns. The classifier matches a `dir/` pattern as a
 * prefix and a `*`-bearing pattern as an anchored glob over the relative path,
 * so a file prefix is written `.instar/<file>*` to cover its siblings (the
 * parent list carried `.instar/identity.json` as an EXACT match, which left
 * `identity.json.superseded-*` syncable).
 */
export const KEY_MATERIAL_SECRET_PATTERNS: readonly string[] = Object.freeze(
  KEY_MATERIAL_PATHS.map((p) => (p.endsWith('/') ? `.instar/${p}` : `.instar/${p}*`)),
);
