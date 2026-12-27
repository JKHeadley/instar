// safe-git-allow: test fixture cleanup uses fs.rmSync on tmp dirs only.
/**
 * Unit tests: the generated push-lease guard hook and the server token it uses.
 *
 * The hook once read its token from the config file only. After secrets move to
 * the secret store that field holds a placeholder, so the server refused every
 * call and the guard allowed every push without checking the lease. These tests
 * run the real generated hook with node against a stub server that CHECKS the
 * Authorization header, because a stub that never checks it cannot see the fault.
 *
 * Every token here is a fake fixture value.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile, spawnSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';

const NO_TOKEN_LINE = 'pr-hand-lease: no server token was found, so the push-lease check could not run; this push was allowed without it.';
const PUSH = { tool_name: 'Bash', tool_input: { command: 'git push origin feature-branch' } };

let hookPath: string;
let hookDir: string;
let projectDir: string;
let server: http.Server;
let port: number;
let seen: string[];
let accepted: string;

/** Async on purpose: a blocking spawn would stop this process answering the hook's request. */
function runHook(input: object | string, env: Record<string, string> = {}): Promise<{ code: number; stderr: string }> {
  const base: Record<string, string | undefined> = { ...process.env };
  delete base.INSTAR_AUTH_TOKEN;
  return new Promise((resolve) => {
    const child = execFile(process.execPath, [hookPath], {
      env: { ...base, CLAUDE_PROJECT_DIR: projectDir, INSTAR_TELEGRAM_TOPIC: '42', INSTAR_SESSION_NAME: 'hand-a', ...env } as NodeJS.ProcessEnv,
      encoding: 'utf-8', timeout: 15_000,
    }, (err, _stdout, stderr) => resolve({ code: err ? ((err as { code?: number }).code ?? -1) : 0, stderr: stderr ?? '' }));
    child.stdin?.end(typeof input === 'string' ? input : JSON.stringify({ cwd: projectDir, ...input }));
  });
}

function writeConfig(cfg: object): void {
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, '.instar', 'config.json'), JSON.stringify({ port, developmentAgent: true, ...cfg }));
}

/** A stand-in for the secret-store resolver: gives one fake value through the private pipe, as the real one gives the token. */
function writeSecretStore(value: string): void {
  const dir = path.join(projectDir, '.instar', 'scripts');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'secret-get.mjs'), `import fs from 'node:fs'; fs.writeSync(3, ${JSON.stringify(value)});\n`);
}

beforeAll(() => {
  const migrator = new PostUpdateMigrator({ projectDir: os.tmpdir(), stateDir: path.join(os.tmpdir(), '.instar'), port: 4321, projectName: 'test', hasTelegram: false });
  hookDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-lease-hook-'));
  hookPath = path.join(hookDir, 'pr-hand-lease-guard.js');
  fs.writeFileSync(hookPath, migrator.getHookContent('pr-hand-lease-guard'), { mode: 0o755 });
});

beforeEach(async () => {
  projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-lease-proj-'));
  seen = [];
  accepted = 'fake-env-token';
  // Like the real server: a wrong token is refused; the right one gets the lease verdict.
  server = http.createServer((req, res) => {
    const auth = String(req.headers.authorization || '');
    seen.push(auth);
    req.resume();
    req.on('end', () => {
      if (auth !== 'Bearer ' + accepted) { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end('{"error":"Unauthorized"}'); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ decision: 'deny', holder: { intent: 'another hand' } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  try { fs.rmSync(projectDir, { recursive: true, force: true }); } catch { /* best effort */ }
});

describe('push-lease guard hook: which token it uses', () => {
  it('is a script node can parse', () => {
    const check = spawnSync(process.execPath, ['--check', hookPath], { encoding: 'utf8' });
    expect(check.status, check.stderr).toBe(0);
  });

  it('uses the environment token and ignores a placeholder in the config file', async () => {
    writeConfig({ authToken: { secret: true } });
    const result = await runHook(PUSH, { INSTAR_AUTH_TOKEN: 'fake-env-token' });
    expect(seen).toEqual(['Bearer fake-env-token']);
    expect(result.code).toBe(2); // the lease verdict now reaches the guard
    expect(result.stderr).toContain('pr-hand-lease: another live hand');
    expect(result.stderr).not.toContain('fake-env-token');
  });

  it('prefers the environment token over a real config value', async () => {
    writeConfig({ authToken: 'fake-config-token' });
    await runHook(PUSH, { INSTAR_AUTH_TOKEN: 'fake-env-token' });
    expect(seen).toEqual(['Bearer fake-env-token']);
  });

  it('reads the secret store when the environment has no token', async () => {
    accepted = 'fake-store-token';
    writeConfig({ authToken: { secret: true } });
    writeSecretStore('fake-store-token');
    const result = await runHook(PUSH);
    expect(seen).toEqual(['Bearer fake-store-token']);
    expect(result.code).toBe(2);
    expect(result.stderr).not.toContain('fake-store-token');
  });

  it('falls back to the config value only when it is a real value', async () => {
    accepted = 'fake-config-token';
    writeConfig({ authToken: 'fake-config-token' });
    const result = await runHook(PUSH);
    expect(seen).toEqual(['Bearer fake-config-token']);
    expect(result.code).toBe(2);
  });

  it.each([
    ['a placeholder object', { secret: true }],
    ['an empty string', ''],
    ['a blank string', '   '],
    ['the text an object turns into', '[object Object]'],
    ['no field at all', undefined],
  ])('allows the push and says the check could not run when the config holds %s and nothing else has a token', async (_label, authToken) => {
    writeConfig(authToken === undefined ? {} : { authToken });
    const result = await runHook(PUSH);
    expect(result.code).toBe(0);
    expect(seen).toEqual([]); // never sends a placeholder as a token
    expect(result.stderr.split('\n').filter(Boolean)).toEqual([NO_TOKEN_LINE]);
  });

  it('asks again with the current token when the one it was started with is refused', async () => {
    accepted = 'fake-store-token';
    writeConfig({ authToken: { secret: true } });
    writeSecretStore('fake-store-token');
    const result = await runHook(PUSH, { INSTAR_AUTH_TOKEN: 'fake-old-token' });
    expect(seen).toEqual(['Bearer fake-old-token', 'Bearer fake-store-token']);
    expect(result.code).toBe(2);
  });
});

describe('push-lease guard hook: passes on every uncertainty of its own', () => {
  it('passes when the server refuses every token it has', async () => {
    writeConfig({ authToken: { secret: true } });
    const result = await runHook(PUSH, { INSTAR_AUTH_TOKEN: 'fake-wrong-token' });
    expect(result.code).toBe(0);
    expect(result.stderr).not.toContain('fake-wrong-token');
  });

  it('passes on unparseable input, a command that is not a push, and a feature that is off', async () => {
    writeConfig({ authToken: { secret: true } });
    expect((await runHook('not json', { INSTAR_AUTH_TOKEN: 'fake-env-token' })).code).toBe(0);
    expect((await runHook({ tool_name: 'Bash', tool_input: { command: 'git status' } }, { INSTAR_AUTH_TOKEN: 'fake-env-token' })).code).toBe(0);
    fs.writeFileSync(path.join(projectDir, '.instar', 'config.json'), JSON.stringify({ port, developmentAgent: false }));
    const off = await runHook(PUSH);
    expect(off.code).toBe(0);
    expect(off.stderr).toBe(''); // no line when the guard is not in use here
    expect(seen).toEqual([]);
  });

  it('passes when the server is down', async () => {
    writeConfig({ authToken: { secret: true }, port: 1 });
    expect((await runHook(PUSH, { INSTAR_AUTH_TOKEN: 'fake-env-token' })).code).toBe(0);
  });
});
