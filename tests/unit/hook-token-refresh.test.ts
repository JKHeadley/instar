/**
 * CMT-3582: five built-in hooks that ask the agent server (standdown-guard, response-review,
 * attribution-gate, stop-gate-router, org-policy-gate) share one refresh: when the server refuses
 * the session's token, read the current token once from the secret store and ask again. If it
 * still refuses, record one line naming the session and the hook, and keep the hook's own
 * behaviour. No token character ever reaches the line, stdout or stderr.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { HOOK_TOKEN_REFRESH_JS } from '../../src/core/hookTokenRefresh.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { OrgPolicyGateHooks } from '../../src/core/OrgPolicyGateHooks.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OLD = 'old-token-0123456789abcdef0123456789abcdef';
const CURRENT = 'current-token-fedcba9876543210fedcba98765432';
const made: string[] = [];
afterAll(() => { for (const d of made) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/hook-token-refresh.test.ts' }); });

function project(storeToken: string | null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-token-refresh-'));
  made.push(dir);
  fs.mkdirSync(path.join(dir, '.instar', 'state'), { recursive: true });
  fs.mkdirSync(path.join(dir, '.instar', 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.instar', 'scripts', 'secret-get.mjs'),
    `import fs from 'node:fs'; fs.writeSync(3, ${JSON.stringify((storeToken ?? CURRENT) + '\n')});\n${storeToken === null ? 'process.exitCode = 1; // a failed read, although a value was already written\n' : ''}`);
  const lib = path.join(dir, 'refresh.mjs');
  fs.writeFileSync(lib, HOOK_TOKEN_REFRESH_JS + '\nexport { instarFetch };\n');
  return { dir, lib };
}

/** The stand-in server accepts only CURRENT; `refusal` is the body of its 403. */
function run(storeToken: string | null, held: string, opts: { refusal?: object; runs?: number } = {}) {
  const { dir, lib } = project(storeToken);
  const refusal = opts.refusal ?? { error: 'Invalid auth token' };
  const script = `const { instarFetch } = await import(${JSON.stringify(pathToFileURL(lib).href)});
    const seen = []; const statuses = [];
    for (let i = 0; i < ${opts.runs ?? 1}; i++) {
      const res = await instarFetch('standdown-guard', ${JSON.stringify(held)}, async (t) => {
        seen.push(t === ${JSON.stringify(OLD)} ? 'OLD' : t === ${JSON.stringify(CURRENT)} ? 'CURRENT' : 'OTHER');
        return t === ${JSON.stringify(CURRENT)}
          ? new Response(JSON.stringify({ verdict: 'allow' }), { status: 200 })
          : new Response(${JSON.stringify(JSON.stringify(refusal))}, { status: 403 });
      });
      statuses.push(res.status);
    }
    process.stdout.write(JSON.stringify({ seen, statuses }));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8', timeout: 15000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, INSTAR_SESSION_NAME: 'echo-scaling-the-test-line' },
  });
  const file = path.join(dir, '.instar', 'state', 'hook-token-refused.jsonl');
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : [];
  const out = JSON.parse(result.stdout || '{}');
  return { result, out, lines, raw: (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '') + result.stdout + result.stderr };
}

describe('shared hook token refresh', () => {
  it('a refused token is retried once with the current one, and nothing is recorded', () => {
    const { out, lines } = run(CURRENT, OLD);
    expect(out.seen).toEqual(['OLD', 'CURRENT']);
    expect(out.statuses).toEqual([200]);
    expect(lines).toEqual([]);
  });

  it('a current token is asked once, as before', () => {
    const { out, lines } = run(CURRENT, CURRENT);
    expect(out.seen).toEqual(['CURRENT']);
    expect(lines).toEqual([]);
  });

  it('when the store has no newer token, the refusal is returned and recorded once per session and hook', () => {
    for (const store of [null, OLD]) {
      const { out, lines } = run(store, OLD, { runs: 3 });
      expect(out.seen).toEqual(['OLD', 'OLD', 'OLD']);
      expect(out.statuses).toEqual([403, 403, 403]);
      expect(lines).toHaveLength(1);
      const row = JSON.parse(lines[0]);
      expect(row).toMatchObject({ hook: 'standdown-guard', session: 'echo-scaling-the-test-line', status: 403 });
      expect(Object.keys(row).sort()).toEqual(['at', 'hook', 'session', 'status']);
    }
  });

  it('a 403 that is not a credentials refusal is not retried or recorded', () => {
    const { out, lines } = run(CURRENT, OLD, { refusal: { error: 'step-up-required' } });
    expect(out.seen).toEqual(['OLD']);
    expect(lines).toEqual([]);
  });

  it('no 8-character run of either token reaches the record, stdout or stderr', () => {
    for (const [store, held] of [[CURRENT, OLD], [null, OLD], [OLD, OLD]] as const) {
      const { raw } = run(store, held, { runs: 2 });
      for (const token of [OLD, CURRENT]) {
        for (let i = 0; i + 8 <= token.length; i++) expect(raw).not.toContain(token.slice(i, i + 8));
      }
    }
  });
});

describe('the hooks that ask the server carry the refresh and use it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-token-wiring-'));
  made.push(dir);
  const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4321, projectName: 'test', hasTelegram: false });
  const hooks: Array<[string, string]> = [
    ['standdown-guard', migrator.getHookContent('standdown-guard')],
    ['response-review', migrator.getHookContent('response-review')],
    ['attribution-gate', migrator.getHookContent('attribution-gate')],
    ['stop-gate-router', migrator.getHookContent('stop-gate-router')],
    ['pr-hand-lease-guard', migrator.getHookContent('pr-hand-lease-guard')],
    ['org-policy-gate', OrgPolicyGateHooks.script()],
  ];
  for (const [name, text] of hooks) {
    it(`${name}: parses, defines the refresh, and sends every Bearer through it`, () => {
      expect(text.startsWith('#!/usr/bin/env node\n')).toBe(true);
      expect(text).toContain('async function instarFetch(hook, held, call)');
      expect(text).toContain(`instarFetch('${name}', `);
      expect(text).toContain("secret-get.mjs', 'authToken', '--pipe-fd3");
      expect(text).not.toContain("secret-get.mjs', 'authToken']");
      expect(text).not.toMatch(/'Bearer ' \+ (authToken|auth)\b/);
      const file = path.join(dir, `${name}.js`);
      fs.writeFileSync(file, text);
      const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      expect(check.status, check.stderr).toBe(0);
    });
  }
});

// The two shell hooks read the token in one line of their own; that line is run here as shipped.
describe.skipIf(process.platform === 'win32')('the shell hooks read the vault token through the private pipe', () => {
  for (const [name, expected] of [['session-start', 1], ['compaction-recovery', 2]] as const) {
    it(`${name}: every token read gets the value`, () => {
      const { dir } = project(CURRENT);
      made.push(dir);
      const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4321, projectName: 'test', hasTelegram: false });
      const reads = migrator.getHookContent(name).split('\n').filter((line) => /^\s*\w+=\$\(node .*secret-get\.mjs/.test(line));
      expect(reads).toHaveLength(expected);
      for (const line of reads) {
        const variable = line.trim().split('=')[0];
        const r = spawnSync('/bin/bash', ['-c', `${line}\nprintf %s "$${variable}"`], {
          cwd: dir, encoding: 'utf8',
          env: { ...process.env, INSTAR_DIR: path.join(dir, '.instar'), CONFIG_FILE: path.join(dir, '.instar', 'config.json') },
        });
        expect(r.stdout, line).toBe(CURRENT);
      }
    });
  }
});
