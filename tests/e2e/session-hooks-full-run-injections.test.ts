// safe-fs-allow: test file — tmpdir cleanup only.
/**
 * E2E — the WHOLE generated session-start and compaction-recovery hooks still
 * print their context injections after the move to ir_curl.
 *
 * Other e2e tests run one block cut out of a hook. This one runs the complete
 * generated hook under /bin/bash with the real curl, against a stand-in agent
 * server on localhost, and checks the hook output itself:
 *   - session-start prints the <auto-learned-preference> and <topic-operator> blocks;
 *   - compaction-recovery prints the <topic-operator> block.
 * The stand-in answers with a block only when the request carries the bearer
 * token in its Authorization header, so a pass also shows the token still
 * reaches the server by the header path.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// Dummy token: distinctive, never a real value.
const TOKEN = 'full-hook-e2e-token';
const TOPIC = '4242';
const PREF_BLOCK = '<auto-learned-preference src=\'correction-loop\'>Lead with the action.</auto-learned-preference>';
const TOPIC_OP_BLOCK = '<topic-operator>The verified operator of this topic is the test operator.</topic-operator>';
const PYTHON_DIR = path.dirname(execFileSync('/bin/sh', ['-c', 'command -v python3']).toString().trim());

let server: http.Server;
let port = 0;
let tmpDir = '';
const authedPaths: string[] = [];

function generate(name: 'session-start' | 'compaction-recovery'): string {
  const migrator = new PostUpdateMigrator({
    projectDir: tmpDir,
    stateDir: path.join(tmpDir, '.instar'),
    port,
    hasTelegram: true,
    projectName: 'full-hook-e2e',
  });
  return migrator.getHookContent(name);
}

function runHook(name: 'session-start' | 'compaction-recovery', input: string): Promise<{ stdout: string; code: number | null }> {
  const hookPath = path.join(tmpDir, `${name}.sh`);
  fs.writeFileSync(hookPath, generate(name), { mode: 0o755 });
  const home = path.join(tmpDir, 'home');
  fs.mkdirSync(home, { recursive: true });
  const env: Record<string, string> = {
    PATH: `${PYTHON_DIR}:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: home,
    TMPDIR: tmpDir,
    LANG: 'C',
    CLAUDE_PROJECT_DIR: tmpDir,
    INSTAR_AUTH_TOKEN: TOKEN,
    INSTAR_AGENT_ID: 'full-hook-e2e',
    INSTAR_PORT: String(port),
    INSTAR_TELEGRAM_TOPIC: TOPIC,
  };
  return new Promise((resolve, reject) => {
    // /bin/bash on purpose: installed hooks run under it (bash 3.2 on macOS).
    const child = spawn('/bin/bash', [hookPath], { cwd: tmpDir, env });
    let stdout = '';
    child.stdout.on('data', (c) => { stdout += c.toString(); });
    child.stderr.on('data', () => {});
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', (code) => resolve({ stdout, code }));
    child.stdin.end(input);
  });
}

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'full-hook-e2e-'));
  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const authed = req.headers.authorization === `Bearer ${TOKEN}`;
    if (authed) authedPaths.push(url.pathname);
    res.setHeader('Content-Type', 'application/json');
    if (url.pathname === '/health') { res.end('{"status":"ok"}'); return; }
    if (authed && url.pathname === '/preferences/session-context') {
      res.end(JSON.stringify({ present: true, block: PREF_BLOCK }));
      return;
    }
    if (authed && url.pathname === '/topic-operator/session-context' && url.searchParams.get('topicId') === TOPIC) {
      res.end(JSON.stringify({ present: true, block: TOPIC_OP_BLOCK }));
      return;
    }
    res.end('{}');
  });
  // No host: listens on both IPv4 and IPv6, so "localhost" reaches it either way.
  await new Promise<void>((resolve) => server.listen(0, () => resolve()));
  port = (server.address() as AddressInfo).port;
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port, projectName: 'full-hook-e2e' }));
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'session-hooks-full-run-injections:cleanup' });
});

describe('whole generated session hooks print their injections (ir_curl)', () => {
  it('session-start prints the <auto-learned-preference> and <topic-operator> blocks', async () => {
    const { stdout, code } = await runHook('session-start', '{"source":"startup"}');
    expect(code).toBe(0);
    expect(stdout).toContain('=== SESSION START ===');
    expect(stdout).toContain(PREF_BLOCK);
    expect(stdout).toContain(TOPIC_OP_BLOCK);
    expect(authedPaths).toContain('/preferences/session-context');
    expect(authedPaths).toContain('/topic-operator/session-context');
  }, 60_000);

  it('compaction-recovery prints the <topic-operator> block', async () => {
    authedPaths.length = 0;
    const { stdout, code } = await runHook('compaction-recovery', '{"source":"compact"}');
    expect(code).toBe(0);
    expect(stdout).toContain(TOPIC_OP_BLOCK);
    expect(authedPaths).toContain('/topic-operator/session-context');
  }, 60_000);
});
