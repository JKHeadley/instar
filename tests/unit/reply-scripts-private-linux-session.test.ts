/**
 * A private session on Linux has its own network: only its sandbox proxy reaches the agent server,
 * and the sandbox's NO_PROXY names localhost. Each reply script has to go through that proxy there,
 * and has to go straight to the server everywhere else.
 *
 * One stand-in plays both parts on one port. The request line tells them apart: a proxy is asked for
 * the whole address (`http://localhost:PORT/...`), a server only for the path. Real scripts, real curl.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SCRIPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/templates/scripts');
const CASES = [
  { script: 'telegram-reply.sh', args: ['50', 'hello'], routes: ['/messaging/preflight', '/telegram/reply/50'] },
  { script: 'slack-reply.sh', args: ['C0123ABCD', 'hello'], routes: ['/slack/session-reply'] },
  { script: 'app-reply.sh', args: ['hello'], routes: ['/app/session-reply'] },
  { script: 'threadline-reply.sh', args: ['--thread', 'sample-thread', 'hello'], routes: ['/threadline/session-reply'] },
];

let home: string;
let server: http.Server;
let port: number;
let asked: string[];

beforeEach(async () => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reply-private-')));
  asked = [];
  server = http.createServer((req, res) => {
    asked.push(`${req.url} ${req.headers.authorization}`);
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
  fs.mkdirSync(path.join(home, '.instar'));
  fs.writeFileSync(path.join(home, '.instar', 'config.json'), JSON.stringify({ port, projectName: 'example', authToken: 'fixture' }));
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/reply-scripts-private-linux-session.test.ts' });
});

function reply(c: (typeof CASES)[number], extra: Record<string, string>): Promise<{ code: number | null; out: string }> {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(process.env)) if (!/^INSTAR_|proxy$|^CURL_HOME$/i.test(name)) env[name] = value;
  Object.assign(env, {
    INSTAR_AGENT_HOME: home, INSTAR_PORT: String(port), INSTAR_AUTH_TOKEN: 'fixture', INSTAR_AGENT_ID: 'example',
    INSTAR_CONVERSATION_ID: '-5', INSTAR_BIND_TOKEN: 'fixture-bind',
    http_proxy: `http://127.0.0.1:${port}`, NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1',
    ...extra,
  });
  return new Promise((resolve) => {
    const child = spawn('/bin/bash', [path.join(SCRIPTS, c.script), ...c.args], { cwd: home, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
  });
}

// Every request counts, not only the expected one: an option that swallowed its neighbour once sent
// the text to a second address and left the sign-in header out, and the right address was still asked.
describe('reply scripts in a private session on Linux', () => {
  it.each(CASES)('$script goes through the sandbox proxy', async (c) => {
    const result = await reply(c, { INSTAR_MEMORY_SCOPE: 'place-example', CURL_HOME: path.join(home, '.curl') });
    expect(result.code, result.out).toBe(0);
    expect(asked).toEqual(c.routes.map((route) => `http://localhost:${port}${route} Bearer fixture`));
  });

  it.each(CASES)('$script goes straight to the server where the session has no curl folder of ours', async (c) => {
    for (const extra of [{}, { INSTAR_MEMORY_SCOPE: 'place-example' }, { CURL_HOME: home }] as Record<string, string>[]) {
      asked = [];
      const result = await reply(c, extra);
      expect(result.code, result.out).toBe(0);
      expect(asked).toEqual(c.routes.map((route) => `${route} Bearer fixture`));
    }
  });
});
