/**
 * Verify the selected account before starting any authenticated Codex client.
 * Exact upstream sources: openai/codex tag rust-v0.173.0,
 * cloud-config/src/chatgpt.rs (managed-plan eligibility),
 * backend-client/src/client/rate_limit_resets.rs (GET /wham/usage),
 * backend-client/src/types.rs (account_id and plan_type), and
 * login/src/token_data.rs (the auth-claim namespace).
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import tls from 'node:tls';
import { OPENAI_AUTH_CLAIM } from '../codexSlotIdentity.js';

export const CODEX_MEMORY_ACCOUNT_USAGE_URL = 'https://chatgpt.com/backend-api/wham/usage';
export const CODEX_MEMORY_PERSONAL_PLANS = ['free', 'go', 'plus', 'pro', 'prolite', 'promax'] as const;
export type CodexMemoryPersonalPlan = typeof CODEX_MEMORY_PERSONAL_PLANS[number];
const PERSONAL_PLANS = new Set<string>(CODEX_MEMORY_PERSONAL_PLANS);
const MAX_AUTH_BYTES = 1024 * 1024;
const MAX_USAGE_BYTES = 128 * 1024;

interface SelectedAccount {
  accessToken: string;
  accountId: string;
  plan: CodexMemoryPersonalPlan;
  fileHash: string;
}

type ExternalAccount = Omit<SelectedAccount, 'fileHash'>;

/** One validator for both private-file production auth and memory-only probes. */
function selectedExternalAccount(value: unknown): ExternalAccount | null {
  try {
    const record = value as Record<string, unknown>;
    if (!record || typeof record !== 'object' || Array.isArray(record) || record.auth_mode !== 'chatgptAuthTokens'
      || record.OPENAI_API_KEY !== null || !record.tokens || typeof record.tokens !== 'object' || Array.isArray(record.tokens)) return null;
    const tokens = record.tokens as Record<string, unknown>;
    if (typeof tokens.access_token !== 'string' || tokens.id_token !== tokens.access_token || tokens.refresh_token !== ''
      || typeof tokens.account_id !== 'string' || !tokens.account_id || tokens.account_id.length > 256 || /[\r\n\0]/.test(tokens.account_id)) return null;
    const segments = tokens.access_token.split('.');
    if (segments.length !== 3 || segments.some((segment) => !/^[A-Za-z0-9_-]+$/.test(segment))) return null;
    const claims = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8')) as Record<string, unknown>;
    if (!claims || typeof claims !== 'object' || Array.isArray(claims) || typeof claims.exp !== 'number'
      || !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000 + 60) return null;
    const auth = claims[OPENAI_AUTH_CLAIM];
    if (!auth || typeof auth !== 'object' || Array.isArray(auth)) return null;
    const authClaims = auth as Record<string, unknown>;
    if (authClaims.chatgpt_account_id !== tokens.account_id || authClaims.chatgpt_account_is_fedramp === true
      || typeof authClaims.chatgpt_plan_type !== 'string' || !PERSONAL_PLANS.has(authClaims.chatgpt_plan_type)) return null;
    return { accessToken: tokens.access_token, accountId: tokens.account_id,
      plan: authClaims.chatgpt_plan_type as CodexMemoryPersonalPlan };
  } catch { return null; }
}

function preparedAccount(homeDir: string): SelectedAccount | null {
  let fd: number | undefined;
  let bytes: Buffer | undefined;
  try {
    if (!path.isAbsolute(homeDir) || homeDir.includes('\0')) return null;
    const home = fs.lstatSync(homeDir);
    if (!home.isDirectory() || home.isSymbolicLink() || (home.mode & 0o077) !== 0
      || (typeof process.getuid === 'function' && home.uid !== process.getuid())) return null;
    const target = path.join(homeDir, 'auth.json');
    const before = fs.lstatSync(target);
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > MAX_AUTH_BYTES
      || (before.mode & 0o077) !== 0 || (typeof process.getuid === 'function' && before.uid !== process.getuid())) return null;
    fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.nlink !== 1 || opened.dev !== before.dev || opened.ino !== before.ino) return null;
    bytes = Buffer.alloc(MAX_AUTH_BYTES + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = fs.readSync(fd, bytes, length, bytes.length - length, null);
      if (count === 0) break;
      length += count;
    }
    if (length > MAX_AUTH_BYTES) return null;
    const record = JSON.parse(bytes.subarray(0, length).toString('utf8')) as Record<string, unknown>;
    const selected = selectedExternalAccount(record);
    if (!selected) return null;
    const after = fs.fstatSync(fd);
    if (after.dev !== opened.dev || after.ino !== opened.ino || after.mtimeMs !== opened.mtimeMs || after.size !== opened.size || after.nlink !== 1) return null;
    return {
      ...selected,
      fileHash: createHash('sha256').update(bytes.subarray(0, length)).digest('hex'),
    };
  } catch { return null; }
  finally {
    bytes?.fill(0);
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** Schema comparison only. The caller supplies data from the fixed TLS request. */
export function matchesCodexMemoryPersonalUsage(value: unknown, accountId: string, plan: string): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !PERSONAL_PLANS.has(plan)) return false;
  const record = value as Record<string, unknown>;
  // Upstream makes account_id optional. Absence is unknown, not a positive
  // account binding. No workspace, organization, banner or inferred plan wins.
  return record.account_id === accountId && record.plan_type === plan;
}

function authenticatedUsage(account: ExternalAccount): Promise<unknown | null> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (value: unknown | null) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(value);
    };
    try {
      const request = https.request(CODEX_MEMORY_ACCOUNT_USAGE_URL, {
        method: 'GET',
        agent: false,
        rejectUnauthorized: true,
        ca: [...tls.rootCertificates],
        headers: {
          Authorization: `Bearer ${account.accessToken}`,
          'ChatGPT-Account-Id': account.accountId,
          'User-Agent': 'codex-cli',
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        },
      }, (response) => {
        // No redirects, endpoint substitutions, custom proxy or Codex client
        // startup: this ordinary HTTPS request cannot load cloud configuration.
        if (response.statusCode !== 200 || !String(response.headers['content-type'] ?? '').toLowerCase().includes('application/json')) {
          response.resume(); finish(null); return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_USAGE_BYTES) { response.destroy(); finish(null); }
          else chunks.push(chunk);
        });
        response.once('aborted', () => finish(null));
        response.once('error', () => finish(null));
        response.once('end', () => {
          try { finish(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
          catch { finish(null); }
        });
      });
      timer = setTimeout(() => { request.destroy(); finish(null); }, 8000);
      request.once('error', () => finish(null));
      request.end();
    } catch { finish(null); }
  });
}

/**
 * The unsigned local plan is only a candidate. The exact bearer must authenticate
 * against OpenAI's fixed usage endpoint, whose selected account and current plan
 * must agree before any Codex process capable of loading cloud policy starts.
 * Every unknown, mismatch, expiry, redirect or unavailable endpoint refuses.
 */
export async function verifyCodexMemoryAccountPolicy(homeDir: string): Promise<boolean> {
  const selected = preparedAccount(homeDir);
  if (!selected) return false;
  const usage = await authenticatedUsage(selected);
  if (!matchesCodexMemoryPersonalUsage(usage, selected.accountId, selected.plan)) return false;
  const current = preparedAccount(homeDir);
  return current !== null && current.fileHash === selected.fileHash && current.accessToken === selected.accessToken
    && current.accountId === selected.accountId && current.plan === selected.plan;
}

/** Metadata-only fixture route: never writes authentication to disk. */
export async function verifyCodexMemoryAccountMetadata(record: unknown): Promise<boolean> {
  const selected = selectedExternalAccount(record);
  if (!selected) return false;
  const usage = await authenticatedUsage(selected);
  const current = selectedExternalAccount(record);
  return current !== null && current.accessToken === selected.accessToken
    && current.accountId === selected.accountId && current.plan === selected.plan
    && matchesCodexMemoryPersonalUsage(usage, selected.accountId, selected.plan);
}
