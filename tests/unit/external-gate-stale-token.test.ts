/**
 * Rung 6 (Chief a3f01112): a session keeps the auth token it started with. After the
 * token changes, /operations/evaluate answers 401/403 with no decision, and the gate
 * hook used to report that as "unknown action". The hook now reads the current token
 * once from the secret store and asks again; a refusal that remains is named as a
 * credentials refusal. Neither token is ever written to stdout or stderr.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OLD = 'old-token-0123456789abcdef0123456789abcdef';
const CURRENT = 'current-token-fedcba9876543210fedcba98765432';

function project(storeToken: string | null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-stale-token-'));
  fs.mkdirSync(path.join(dir, '.instar', 'state'), { recursive: true });
  fs.mkdirSync(path.join(dir, '.instar', 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ trustJourney: { legacyImportedAt: '2026-11-23T00:00:00Z' } }));
  fs.writeFileSync(path.join(dir, '.instar', 'state', 'trust-legacy-kinds.json'), JSON.stringify({ legacyKinds: [], readToolNames: [] }));
  // A stand-in secret store: gives the current token through the private pipe, or fails.
  fs.writeFileSync(path.join(dir, '.instar', 'scripts', 'secret-get.mjs'),
    `import fs from 'node:fs'; fs.writeSync(3, ${JSON.stringify((storeToken ?? CURRENT) + '\n')});\n${storeToken === null ? 'process.exitCode = 1; // a failed read, although a value was already written\n' : ''}`);
  const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4321, projectName: 'test', hasTelegram: false });
  const hook = path.join(dir, 'hook.mjs');
  fs.writeFileSync(hook, migrator.getHookContent('external-operation-gate'));
  return { dir, hook };
}

const made: string[] = [];
afterAll(() => { for (const d of made) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/external-gate-stale-token.test.ts' }); });

/** The stub server accepts only CURRENT; it logs each bearer it saw to a side file. */
function run(storeToken: string | null, envToken: string) {
  const { dir, hook } = project(storeToken);
  made.push(dir);
  const seen = path.join(dir, 'seen.txt');
  const bootstrap = `globalThis.fetch = async (_url, options) => {
    const bearer = options.headers.Authorization.slice(7);
    (await import('node:fs')).appendFileSync(${JSON.stringify(seen)}, bearer + '\\n');
    if (bearer !== ${JSON.stringify(CURRENT)}) return { status: 403, json: async () => ({ error: 'Invalid auth token' }) };
    return { status: 200, json: async () => ({ action: 'proceed' }) };
  }; await import(${JSON.stringify(pathToFileURL(hook).href)});`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', bootstrap], {
    input: JSON.stringify({ tool_name: 'mcp__threadline__threadline_send', tool_input: { message: 'hi' } }),
    encoding: 'utf8', timeout: 15000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, INSTAR_AUTH_TOKEN: envToken, INSTAR_SESSION_NAME: '' },
  });
  const bearers = fs.existsSync(seen) ? fs.readFileSync(seen, 'utf8').trim().split('\n') : [];
  return { result, bearers };
}

describe('external-operation gate with an out-of-date session token', () => {
  it('a stale token is retried once with the current one and the action passes', () => {
    const { result, bearers } = run(CURRENT, OLD);
    expect(result.status, result.stderr).toBe(0);
    expect(bearers).toEqual([OLD, CURRENT]);
  });

  it('a current token is asked once, as before', () => {
    const { result, bearers } = run(CURRENT, CURRENT);
    expect(result.status, result.stderr).toBe(0);
    expect(bearers).toEqual([CURRENT]);
  });

  it('when the store has no usable token, the block names credentials, not an unknown action', () => {
    for (const store of [null, OLD]) {
      const { result, bearers } = run(store, OLD);
      expect(result.status).toBe(2);
      expect(bearers).toEqual([OLD]);
      expect(result.stderr).toContain('refused the credentials of this session (HTTP 403)');
      expect(result.stderr).not.toContain('unknown action');
    }
  });

  it('no character run of either token reaches stdout or stderr', () => {
    for (const [store, env] of [[CURRENT, OLD], [null, OLD], [OLD, OLD]] as const) {
      const { result } = run(store, env);
      const out = result.stdout + result.stderr;
      for (const token of [OLD, CURRENT]) {
        for (let i = 0; i + 8 <= token.length; i++) expect(out).not.toContain(token.slice(i, i + 8));
      }
    }
  });
});
