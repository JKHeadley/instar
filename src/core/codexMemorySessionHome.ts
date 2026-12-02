/** Private Codex harness state for one freshly launched memory-scoped session. */
import fs from 'node:fs';
import path from 'node:path';
import { buildCodexMemorySessionConfig } from './codexMemorySessionPolicy.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { OPENAI_AUTH_CLAIM } from '../providers/adapters/openai-codex/codexSlotIdentity.js';

/** The only staged developer instructions; runtime rejects inherited additions. */
export const CODEX_MEMORY_INSTRUCTIONS = [
  'This session serves only the audience of the current conversation.',
  'Keep working files inside the current session scope directory. Persist audience notes only in INSTAR_MEMORY_DIRECTORY when it is set; that folder belongs to this same audience and survives this session.',
  'Commands have no network access and receive no service credential.',
  'Write the conversational answer as this turn\'s normal final response. The trusted controller delivers the confirmed native final answer to the destination already fixed for this session.',
  'Do not use reply scripts, tool-written files or visible identifiers to send a message. They have no delivery authority. Do not supply a different recipient, URL, account, channel, phone or conversation.',
  'Do not seek another audience, account, previous session or private owner memory.',
].join(' ');

export interface PrepareCodexMemoryHomeOptions {
  scopeDir: string;
  /** The already selected subscription account's file-backed CODEX_HOME. */
  sourceHome: string;
  replyScripts: readonly string[];
  /** Persistent memory for the same audience, separate from this session's work. */
  memoryDir?: string;
}

export interface CodexMemoryEnvironmentOptions {
  homeDir: string;
  scopeDir: string;
  sessionId: string;
  sessionName: string;
  projectName: string;
  port: number;
  /** An audience-limited mps_ token, never the owner's bearer. */
  authToken: string;
  memoryScope: string;
  memoryDir?: string;
  conversationId?: string | number;
}

function absolute(value: string): string {
  if (!path.isAbsolute(value) || value.includes('\0')) throw new Error('codex-memory-home-requires-absolute-path');
  return path.resolve(value);
}

function within(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

/** Return the canonical directory only after checking the named entry itself. */
function realDirectory(target: string, failure: string): string {
  const stat = fs.lstatSync(target);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(failure);
  return fs.realpathSync(target);
}

function ownedPrivateDirectory(target: string): string {
  const canonical = realDirectory(target, 'codex-memory-harness-parent-is-not-a-real-directory');
  const stat = fs.statSync(canonical);
  if (typeof process.getuid === 'function' && stat.uid !== process.getuid()) {
    throw new Error('codex-memory-harness-parent-is-not-owned');
  }
  if ((stat.mode & 0o077) !== 0) throw new Error('codex-memory-harness-parent-is-not-private');
  return canonical;
}

/** Commit newly created directory names from children through existing state. */
export function syncCodexMemoryDirectories(directories: readonly string[]): void {
  for (const target of directories) {
    const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    try {
      if (!fs.fstatSync(fd).isDirectory()) throw new Error('codex-memory-directory-sync-refused');
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
  }
}

/** Parse freshness only; the provider still authenticates the bearer itself. */
function accessClaims(accessToken: string): Record<string, unknown> {
  const segments = accessToken.split('.');
  if (segments.length !== 3 || segments.some((segment) => !/^[A-Za-z0-9_-]+$/.test(segment))) {
    throw new Error('codex-memory-access-jwt-required');
  }
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8')); }
  catch { throw new Error('codex-memory-access-jwt-required'); }
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) throw new Error('codex-memory-access-jwt-required');
  const result = claims as Record<string, unknown>;
  if (result.exp !== undefined) {
    if (typeof result.exp !== 'number' || !Number.isFinite(result.exp) || result.exp <= Date.now() / 1000 + 60) {
      throw new Error('codex-memory-selected-account-reauth-required');
    }
  }
  if (result.nbf !== undefined && (typeof result.nbf !== 'number' || !Number.isFinite(result.nbf) || result.nbf > Date.now() / 1000 + 30)) {
    throw new Error('codex-memory-selected-account-reauth-required');
  }
  return result;
}

/** Read only the selected account's ordinary auth file; never initialize a store. */
function selectedSubscriptionAuth(sourceHome: string): string {
  const namedSource = absolute(sourceHome);
  const source = realDirectory(namedSource, 'codex-memory-source-home-is-not-a-real-directory');
  const sourceParent = realDirectory(path.dirname(namedSource), 'codex-memory-source-parent-is-not-a-real-directory');
  if (path.dirname(source) !== sourceParent) throw new Error('codex-memory-source-parent-changed');
  const authPath = path.join(source, 'auth.json');
  let descriptor: number | undefined;
  let bytes: Buffer | undefined;
  try {
    // O_NOFOLLOW rejects a final symlink; inode comparison also detects a
    // replacement between the named-entry check and opening the descriptor.
    const before = fs.lstatSync(authPath);
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > 1024 * 1024) {
      throw new Error('codex-memory-auth-file-is-not-supported');
    }
    descriptor = fs.openSync(authPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const opened = fs.fstatSync(descriptor);
    if (!opened.isFile() || opened.nlink !== 1 || opened.dev !== before.dev || opened.ino !== before.ino) {
      throw new Error('codex-memory-auth-file-changed');
    }
    bytes = fs.readFileSync(descriptor);
    if (bytes.length > 1024 * 1024) throw new Error('codex-memory-auth-file-is-not-supported');
    const parsed: unknown = JSON.parse(bytes.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('codex-memory-auth-file-is-not-supported');
    const record = parsed as Record<string, unknown>;
    // Codex's subscription-only rule must not be weakened by staging auth for
    // a scoped session. There is no fallback to an environment API credential.
    for (const key of ['OPENAI_API_KEY', 'api_key', 'apiKey', 'openai_api_key']) {
      if (record[key] !== undefined && record[key] !== null && record[key] !== '') {
        throw new Error('codex-memory-subscription-auth-required');
      }
    }
    if (record.auth_mode !== undefined && record.auth_mode !== 'chatgpt' && record.auth_mode !== 'chatgptAuthTokens') {
      throw new Error('codex-memory-subscription-auth-required');
    }
    const tokens = record.tokens;
    if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) throw new Error('codex-memory-subscription-auth-required');
    const tokenBag = tokens as Record<string, unknown>;
    if (typeof tokenBag.access_token !== 'string' || !tokenBag.access_token.trim()) {
      throw new Error('codex-memory-subscription-auth-required');
    }
    const accessToken = tokenBag.access_token;
    const claims = accessClaims(accessToken);
    const authClaims = claims[OPENAI_AUTH_CLAIM];
    const claimedAccount = authClaims && typeof authClaims === 'object' && !Array.isArray(authClaims)
      ? (authClaims as Record<string, unknown>).chatgpt_account_id
      : undefined;
    const sourceAccount = tokenBag.account_id;
    if (sourceAccount !== undefined && sourceAccount !== null && (typeof sourceAccount !== 'string' || !sourceAccount.trim())) {
      throw new Error('codex-memory-selected-account-id-required');
    }
    if (claimedAccount !== undefined && (typeof claimedAccount !== 'string' || !claimedAccount.trim())) {
      throw new Error('codex-memory-selected-account-id-required');
    }
    if (sourceAccount && claimedAccount && sourceAccount !== claimedAccount) {
      throw new Error('codex-memory-selected-account-id-mismatch');
    }
    const accountId = sourceAccount || claimedAccount;
    if (typeof accountId !== 'string' || !accountId.trim()) throw new Error('codex-memory-selected-account-id-required');
    // Match Codex 0.173 AuthDotJson::from_external_access_token. External-token
    // mode does not refresh: rotating a copied account refresh token would
    // invalidate the original account's login. No source refresh token or ID
    // token is ever staged into the scoped harness.
    const selected: Record<string, unknown> = {
      auth_mode: 'chatgptAuthTokens',
      OPENAI_API_KEY: null,
      tokens: { access_token: accessToken, id_token: accessToken, refresh_token: '', account_id: accountId },
      last_refresh: new Date().toISOString(),
    };
    if (fs.realpathSync(sourceHome) !== source) throw new Error('codex-memory-source-home-changed');
    return `${JSON.stringify(selected)}\n`;
  } catch (error) {
    // Never include an OS/JSON exception: it may quote a credential's contents.
    if (error instanceof Error && error.message.startsWith('codex-memory-')) throw error;
    throw new Error('codex-memory-file-auth-unavailable-no-keychain-fallback');
  } finally {
    bytes?.fill(0);
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

/**
 * Stage a fresh harness beside the scope, never inside its readable tree. This
 * copies one selected file credential and no owner instructions/config/history.
 */
export function prepareCodexMemoryHome(options: PrepareCodexMemoryHomeOptions): { homeDir: string } {
  const scope = realDirectory(absolute(options.scopeDir), 'codex-memory-scope-is-not-a-real-directory');
  const parent = realDirectory(path.dirname(absolute(options.scopeDir)), 'codex-memory-scope-parent-is-not-a-real-directory');
  if (path.dirname(scope) !== parent) throw new Error('codex-memory-scope-parent-changed');
  const settings = path.join(parent, '.settings');
  try { fs.mkdirSync(settings, { mode: 0o700 }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new Error('codex-memory-harness-parent-unavailable'); }
  const trustedSettings = ownedPrivateDirectory(settings);
  if (within(scope, trustedSettings)) throw new Error('codex-memory-harness-parent-must-be-outside-scope');
  let memory: string | undefined;
  if (options.memoryDir !== undefined) {
    memory = realDirectory(absolute(options.memoryDir), 'codex-memory-directory-is-not-a-real-directory');
    const source = realDirectory(absolute(options.sourceHome), 'codex-memory-source-home-is-not-a-real-directory');
    if (within(memory, scope) || within(scope, memory) || within(memory, trustedSettings) || within(trustedSettings, memory)
      || within(memory, source) || within(source, memory)) {
      throw new Error('codex-memory-directory-overlaps-a-private-or-work-home');
    }
  }
  const auth = selectedSubscriptionAuth(options.sourceHome);
  const homeDir = fs.mkdtempSync(path.join(trustedSettings, 'codex-memory-'));
  fs.chmodSync(homeDir, 0o700);
  try {
    fs.writeFileSync(path.join(homeDir, 'auth.json'), auth, { mode: 0o600, flag: 'wx' });
    fs.writeFileSync(path.join(homeDir, 'config.toml'),
      `developer_instructions = ${JSON.stringify(CODEX_MEMORY_INSTRUCTIONS)}\n${buildCodexMemorySessionConfig(scope, options.replyScripts, memory)}`,
      { mode: 0o600, flag: 'wx' });
    const tempDir = path.join(scope, '.tmp');
    try { fs.mkdirSync(tempDir, { mode: 0o700 }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new Error('codex-memory-temp-unavailable'); }
    if (realDirectory(tempDir, 'codex-memory-temp-is-not-a-real-directory') !== path.join(scope, '.tmp')) {
      throw new Error('codex-memory-temp-is-not-a-real-directory');
    }
    for (const filename of ['auth.json', 'config.toml']) {
      const fd = fs.openSync(path.join(homeDir, filename), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    }
    syncCodexMemoryDirectories([tempDir, scope, homeDir, trustedSettings, parent]);
    return { homeDir };
  } catch {
    SafeFsExecutor.safeRmSync(homeDir, { operation: 'codexMemoryHome.failedPreparation', recursive: true, force: true });
    throw new Error('codex-memory-home-preparation-failed');
  }
}

/** No process.env spread: this is the complete environment for env -i. */
export function buildCodexMemoryEnvironment(options: CodexMemoryEnvironmentOptions): Record<string, string> {
  const home = absolute(options.homeDir);
  const scope = absolute(options.scopeDir);
  if (within(scope, home)) throw new Error('codex-memory-login-home-must-be-outside-scope');
  if (!/^mps_[A-Za-z0-9_-]+$/.test(options.authToken)) throw new Error('codex-memory-audience-token-required');
  if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) throw new Error('codex-memory-port-invalid');
  for (const value of [options.sessionId, options.sessionName, options.projectName, options.memoryScope]) {
    if (!value || /[\0\r\n]/.test(value)) throw new Error('codex-memory-environment-value-invalid');
  }
  if (['owner', 'system', 'open'].includes(options.memoryScope)) throw new Error('codex-memory-scoped-audience-required');
  const env: Record<string, string> = {
    PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    HOME: home,
    CODEX_HOME: home,
    TMPDIR: path.join(scope, '.tmp'),
    LANG: 'C',
    LC_ALL: 'C',
    INSTAR_SESSION_ID: options.sessionId,
    INSTAR_SESSION_NAME: options.sessionName,
    INSTAR_PROJECT_NAME: options.projectName,
    INSTAR_PORT: String(options.port),
    INSTAR_AUTH_TOKEN: options.authToken,
    INSTAR_MEMORY_SCOPE: options.memoryScope,
  };
  if (options.conversationId !== undefined) {
    if (typeof options.conversationId === 'number' && !Number.isFinite(options.conversationId)) {
      throw new Error('codex-memory-conversation-id-invalid');
    }
    const conversationId = String(options.conversationId);
    if (!conversationId || /[\0\r\n]/.test(conversationId)) throw new Error('codex-memory-conversation-id-invalid');
    env.INSTAR_CONVERSATION_ID = conversationId;
  }
  if (options.memoryDir !== undefined) {
    const memory = absolute(options.memoryDir);
    if (within(memory, home) || within(home, memory) || within(memory, scope) || within(scope, memory)) {
      throw new Error('codex-memory-directory-overlaps-a-private-or-work-home');
    }
    env.INSTAR_MEMORY_DIRECTORY = memory;
  }
  return env;
}
