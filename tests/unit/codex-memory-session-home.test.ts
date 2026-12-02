import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'smol-toml';
import { prepareCodexMemoryHome, buildCodexMemoryEnvironment } from '../../src/core/codexMemorySessionHome.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const accessFixture = (claims: Record<string, unknown> = {}) => [
  Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, 'https://api.openai.com/auth': { chatgpt_account_id: 'fixture-account' }, ...claims })).toString('base64url'),
  'synthetic-signature',
].join('.');
const authFixture = () => ({
  auth_mode: 'chatgpt', OPENAI_API_KEY: null,
  tokens: { access_token: accessFixture(), refresh_token: 'synthetic-refresh', id_token: 'synthetic-id', account_id: 'fixture-account', unwanted: 'do-not-copy' },
  last_refresh: '2026-12-02T00:00:00Z', extra: 'owner-only-setting',
});

describe('private Codex harness home', () => {
  let root: string;
  let sourceHome: string;
  let scopeDir: string;
  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-memory-home-')));
    sourceHome = path.join(root, 'selected-account');
    scopeDir = path.join(root, 'scopes', 'member');
    fs.mkdirSync(sourceHome, { mode: 0o700 });
    fs.mkdirSync(scopeDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(sourceHome, 'auth.json'), JSON.stringify(authFixture()), { mode: 0o600 });
    fs.writeFileSync(path.join(sourceHome, 'config.toml'), 'developer_instructions = "private owner instruction"\n[mcp_servers.owner]\ncommand = "private-tool"\n');
    fs.mkdirSync(path.join(sourceHome, 'sessions'));
    fs.writeFileSync(path.join(sourceHome, 'sessions', 'owner-session.jsonl'), 'private owner transcript');
    fs.writeFileSync(path.join(sourceHome, 'AGENTS.md'), 'private owner memory');
  });
  afterEach(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/codex-memory-session-home.test.ts' }));
  const prepare = () => prepareCodexMemoryHome({ scopeDir, sourceHome, replyScripts: ['/fixture/app-reply.sh'] });

  it('creates a fresh private harness outside scope and copies only selected subscription credential fields', () => {
    const sourceAuth = JSON.parse(fs.readFileSync(path.join(sourceHome, 'auth.json'), 'utf8'));
    const { homeDir } = prepare();
    expect(path.relative(scopeDir, homeDir).startsWith('..')).toBe(true);
    expect(fs.readdirSync(homeDir).sort()).toEqual(['auth.json', 'config.toml']);
    expect(fs.statSync(homeDir).mode & 0o777).toBe(0o700);
    expect(fs.statSync(path.join(homeDir, 'auth.json')).mode & 0o777).toBe(0o600);
    const auth = JSON.parse(fs.readFileSync(path.join(homeDir, 'auth.json'), 'utf8'));
    expect(auth).toMatchObject({
      auth_mode: 'chatgptAuthTokens', OPENAI_API_KEY: null,
      tokens: { access_token: sourceAuth.tokens.access_token, refresh_token: '', id_token: sourceAuth.tokens.access_token, account_id: 'fixture-account' },
    });
    expect(Number.isFinite(Date.parse(auth.last_refresh))).toBe(true);
    expect(JSON.stringify(auth)).not.toContain('synthetic-refresh');
    expect(JSON.stringify(auth)).not.toContain('synthetic-id');
    expect(auth.tokens.unwanted).toBeUndefined();
    expect(auth.extra).toBeUndefined();
    const config = parse(fs.readFileSync(path.join(homeDir, 'config.toml'), 'utf8')) as Record<string, any>;
    expect(config.developer_instructions).toContain('only the audience');
    expect(config.developer_instructions).not.toContain('private owner instruction');
    expect(config.mcp_servers).toEqual({});
    expect(config.permissions['instar-memory'].filesystem[homeDir]).toBeUndefined();
    expect(config.permissions['instar-memory'].filesystem[path.join(homeDir, 'auth.json')]).toBeUndefined();
    expect(config.permissions['instar-memory'].filesystem[':root']).toBe('deny');
    expect(fs.existsSync(path.join(homeDir, 'sessions'))).toBe(false);
    expect(fs.existsSync(path.join(homeDir, 'AGENTS.md'))).toBe(false);
    expect(fs.readFileSync(path.join(sourceHome, 'sessions', 'owner-session.jsonl'), 'utf8')).toBe('private owner transcript');
  });

  it('does not reuse an earlier session home or its transcript', () => {
    const first = prepare().homeDir;
    fs.writeFileSync(path.join(first, 'prior-session'), 'old audience content');
    const second = prepare().homeDir;
    expect(second).not.toBe(first);
    expect(fs.existsSync(path.join(second, 'prior-session'))).toBe(false);
  });

  it('keeps shared audience notes separate from two fresh private work and harness homes', () => {
    const memoryDir = path.join(root, 'person-memory');
    fs.mkdirSync(memoryDir, { mode: 0o700 });
    fs.writeFileSync(path.join(memoryDir, 'notes.md'), 'Only this audience may read these notes.');
    const first = prepareCodexMemoryHome({ scopeDir, sourceHome, replyScripts: [], memoryDir }).homeDir;
    const nextScope = path.join(root, 'next-session-work');
    fs.mkdirSync(nextScope, { mode: 0o700 });
    const second = prepareCodexMemoryHome({ scopeDir: nextScope, sourceHome, replyScripts: [], memoryDir }).homeDir;
    expect(first).not.toBe(second);
    const firstConfig = parse(fs.readFileSync(path.join(first, 'config.toml'), 'utf8')) as Record<string, any>;
    const secondConfig = parse(fs.readFileSync(path.join(second, 'config.toml'), 'utf8')) as Record<string, any>;
    expect(firstConfig.permissions['instar-memory'].filesystem[memoryDir]).toBe('write');
    expect(secondConfig.permissions['instar-memory'].filesystem[memoryDir]).toBe('write');
    expect(secondConfig.permissions['instar-memory'].filesystem[scopeDir]).toBeUndefined();
    expect(secondConfig.permissions['instar-memory'].filesystem[first]).toBeUndefined();
    expect(fs.readFileSync(path.join(memoryDir, 'notes.md'), 'utf8')).toContain('Only this audience');
    expect(() => prepareCodexMemoryHome({ scopeDir, sourceHome, replyScripts: [], memoryDir: sourceHome })).toThrow('overlaps-a-private-or-work-home');
  });

  it.each(['OPENAI_API_KEY', 'api_key', 'apiKey', 'openai_api_key'])('refuses an API-key auth record: %s', (key) => {
    fs.writeFileSync(path.join(sourceHome, 'auth.json'), JSON.stringify({ ...authFixture(), [key]: 'synthetic-api-key' }));
    expect(prepare).toThrow('subscription-auth-required');
  });

  it.each([
    { auth_mode: 'api_key', tokens: { access_token: 'synthetic' } },
    { auth_mode: 'chatgpt', tokens: {} },
    { auth_mode: 'chatgpt', tokens: { access_token: '   ' } },
    { auth_mode: 'chatgpt', tokens: [] },
  ])('requires a real-shaped file-backed subscription record: %j', (record) => {
    fs.writeFileSync(path.join(sourceHome, 'auth.json'), JSON.stringify(record));
    expect(prepare).toThrow('subscription-auth-required');
  });

  it('does not fall back to a keychain or environment credential when file auth is absent', () => {
    const authPath = path.join(sourceHome, 'auth.json');
    SafeFsExecutor.safeRmSync(authPath, { operation: 'tests/unit/codex-memory-session-home.test.ts:missing-auth' });
    vi.stubEnv('OPENAI_API_KEY', 'synthetic-env-key');
    try { expect(prepare).toThrow('file-auth-unavailable-no-keychain-fallback'); }
    finally { vi.unstubAllEnvs(); }
  });

  it('does not stage an expired, not-yet-valid or non-JWT selected access token', () => {
    for (const access_token of [
      accessFixture({ exp: Math.floor(Date.now() / 1000) - 1 }),
      accessFixture({ nbf: Math.floor(Date.now() / 1000) + 3600 }),
      'not-a-jwt',
    ]) {
      const auth = authFixture();
      auth.tokens.access_token = access_token;
      fs.writeFileSync(path.join(sourceHome, 'auth.json'), JSON.stringify(auth));
      expect(prepare).toThrow(/codex-memory-(selected-account-reauth-required|access-jwt-required)/);
    }
  });

  it('refuses a selected account that differs from the access token account claim', () => {
    const auth = authFixture();
    auth.tokens.account_id = 'another-account';
    fs.writeFileSync(path.join(sourceHome, 'auth.json'), JSON.stringify(auth));
    expect(prepare).toThrow('selected-account-id-mismatch');
  });

  it('does not quote malformed credential contents in errors', () => {
    fs.writeFileSync(path.join(sourceHome, 'auth.json'), '{"private":"SYNTHETIC-SENSITIVE-CONTENT"');
    let message = '';
    try { prepare(); } catch (error) { message = (error as Error).message; }
    expect(message).toBe('codex-memory-file-auth-unavailable-no-keychain-fallback');
    expect(message).not.toContain('SYNTHETIC-SENSITIVE-CONTENT');
  });

  it('refuses a linked selected auth file and a hard-linked credential', () => {
    const auth = path.join(sourceHome, 'auth.json');
    const elsewhere = path.join(root, 'auth-elsewhere.json');
    fs.renameSync(auth, elsewhere);
    fs.symlinkSync(elsewhere, auth);
    expect(prepare).toThrow('auth-file-is-not-supported');
    SafeFsExecutor.safeRmSync(auth, { operation: 'tests/unit/codex-memory-session-home.test.ts:unlink-auth-alias' });
    fs.linkSync(elsewhere, auth);
    expect(prepare).toThrow('auth-file-is-not-supported');
  });

  it('refuses a linked or non-private harness parent before writing credentials', () => {
    const settings = path.join(path.dirname(scopeDir), '.settings');
    const outside = path.join(root, 'elsewhere');
    fs.mkdirSync(outside, { mode: 0o700 });
    fs.symlinkSync(outside, settings);
    expect(prepare).toThrow('parent-is-not-a-real-directory');
    expect(fs.readdirSync(outside)).toEqual([]);
    SafeFsExecutor.safeRmSync(settings, { operation: 'tests/unit/codex-memory-session-home.test.ts:unlink-settings-alias' });
    fs.mkdirSync(settings, { mode: 0o755 });
    expect(prepare).toThrow('parent-is-not-private');
    expect(fs.readdirSync(settings)).toEqual([]);
  });

  it('refuses a planted temp-folder symlink without writing through it', () => {
    const outside = path.join(root, 'other-audience');
    fs.mkdirSync(outside, { mode: 0o700 });
    fs.symlinkSync(outside, path.join(scopeDir, '.tmp'));
    expect(prepare).toThrow('home-preparation-failed');
    expect(fs.readdirSync(outside)).toEqual([]);
    const settings = path.join(path.dirname(scopeDir), '.settings');
    expect(fs.readdirSync(settings)).toEqual([]);
  });
});

describe('scoped Codex environment', () => {
  const options = () => ({
    homeDir: '/fixture/scopes/.settings/codex-session', scopeDir: '/fixture/scopes/member',
    sessionId: 'fixture-session', sessionName: 'fixture-member', projectName: 'fixture-agent',
    port: 4042, authToken: 'mps_synthetic-scoped-token', memoryScope: 'person:sam', conversationId: '-7',
  });

  it('constructs an allowlisted environment without inheriting owner credentials or origin tokens', () => {
    vi.stubEnv('OPENAI_API_KEY', 'synthetic-owner-api');
    vi.stubEnv('INSTAR_AUTH_TOKEN', 'synthetic-owner-bearer');
    vi.stubEnv('INSTAR_ORIGIN_TOKEN', 'synthetic-origin');
    vi.stubEnv('GH_TOKEN', 'synthetic-github');
    try {
      const env = buildCodexMemoryEnvironment(options());
      expect(env.INSTAR_AUTH_TOKEN).toBe('mps_synthetic-scoped-token');
      expect(env.HOME).toBe(options().homeDir);
      expect(env.CODEX_HOME).toBe(options().homeDir);
      expect(env.TMPDIR).toBe('/fixture/scopes/member/.tmp');
      expect(env.INSTAR_CONVERSATION_ID).toBe('-7');
      for (const name of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'GH_TOKEN', 'INSTAR_ORIGIN_TOKEN', 'INSTAR_BIND_TOKEN', 'BW_SESSION']) {
        expect(env[name]).toBeUndefined();
      }
    } finally { vi.unstubAllEnvs(); }
  });

  it('rejects an owner bearer, unscoped audience and invalid port', () => {
    expect(() => buildCodexMemoryEnvironment({ ...options(), authToken: 'owner-bearer' })).toThrow('audience-token-required');
    for (const memoryScope of ['owner', 'system', 'open']) {
      expect(() => buildCodexMemoryEnvironment({ ...options(), memoryScope })).toThrow('scoped-audience-required');
    }
    for (const port of [0, 65536, 4042.5]) expect(() => buildCodexMemoryEnvironment({ ...options(), port })).toThrow('port-invalid');
  });

  it('rejects ambiguous environment values and a harness home within the readable scope', () => {
    expect(() => buildCodexMemoryEnvironment({ ...options(), sessionName: 'bad\nname' })).toThrow('environment-value-invalid');
    expect(() => buildCodexMemoryEnvironment({ ...options(), conversationId: 'bad\0id' })).toThrow('conversation-id-invalid');
    expect(() => buildCodexMemoryEnvironment({ ...options(), homeDir: '/fixture/scopes/member/.codex' })).toThrow('outside-scope');
  });

  it('passes only the exact audience note directory as memory and refuses overlapping work or credential homes', () => {
    const memoryDir = '/fixture/audiences/person-sam';
    expect(buildCodexMemoryEnvironment({ ...options(), memoryDir }).INSTAR_MEMORY_DIRECTORY).toBe(memoryDir);
    expect(() => buildCodexMemoryEnvironment({ ...options(), memoryDir: options().scopeDir })).toThrow('overlaps-a-private-or-work-home');
    expect(() => buildCodexMemoryEnvironment({ ...options(), memoryDir: options().homeDir })).toThrow('overlaps-a-private-or-work-home');
  });
});
