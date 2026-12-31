/**
 * Reply scripts resolve the auth token from the vault after a rotation.
 * Spec: docs/specs/reply-vault-fallback.md.
 *
 * Each of the four reply templates runs against a local stub server and a
 * stub `.instar/scripts/secret-get.mjs` that writes the "vault" value to fd 3.
 * A curl shim on PATH records curl's argv, so a test can prove no token ever
 * rides on a command line.
 *
 * Decision boundary covered on both sides:
 *   - retry ONCE only on HTTP 403 + error "Invalid auth token" (the auth
 *     middleware's pre-handler refusal), never on any other 401/403/5xx body;
 *   - resolve before the first send when the token is missing;
 *   - never for a credential-stripped launch (INSTAR_ORIGIN_OMITTED or a
 *     blanked INSTAR_AUTH_TOKEN) and never to widen a scoped credential.
 */

import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const SCRIPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/templates/scripts');
const VAULT = 'vault-tok-ZQ7';

type Kind = 'telegram' | 'slack' | 'app' | 'whatsapp' | 'imessage';
const KINDS: Record<Kind, { route: string; args: string[]; deliveryId: boolean; portFromEnv: boolean }> = {
  telegram: { route: '/telegram/reply', args: ['50', 'hello'], deliveryId: true, portFromEnv: false },
  slack: { route: '/slack/reply', args: ['C0123ABCD', 'hello'], deliveryId: true, portFromEnv: false },
  app: { route: '/app/session-reply', args: ['hello'], deliveryId: true, portFromEnv: false },
  whatsapp: { route: '/whatsapp/send', args: ['12345678901@s.whatsapp.net', 'hello'], deliveryId: false, portFromEnv: true },
  imessage: { route: '/imessage/validate-send', args: ['+15555550100', 'hello'], deliveryId: false, portFromEnv: true },
};

interface Hit { auth: string; deliveryId: string }
interface Stub { port: number; hits: Hit[]; others: { url: string; body: string }[]; close: () => Promise<void> }
type Handler = (auth: string) => [number, string];

function startStub(route: string, handler: Handler): Promise<Stub> {
  return new Promise((resolve) => {
    const hits: Hit[] = [];
    const others: { url: string; body: string }[] = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (req.url?.startsWith(route)) {
          const auth = String(req.headers['authorization'] ?? '');
          hits.push({ auth, deliveryId: String(req.headers['x-instar-deliveryid'] ?? '') });
          const [status, body] = handler(auth);
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(body);
        } else {
          others.push({ url: String(req.url ?? ''), body });
          res.writeHead(202, { 'Content-Type': 'application/json' });
          res.end('{}');
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (typeof addr !== 'object' || !addr) throw new Error('no address');
      resolve({ port: addr.port, hits, others, close: () => new Promise<void>((r) => server.close(() => r())) });
    });
  });
}

const homes: string[] = [];
afterEach(() => {
  for (const d of homes.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'reply-vault-fallback:test-cleanup' });
});

function makeHome(kind: Kind, port: number, configToken: unknown, resolver: string | 'fail' | 'absent', configPort?: number): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-vault-'));
  homes.push(d);
  fs.mkdirSync(path.join(d, '.instar', 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(d, '.claude', 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(d, 'bin'));
  fs.copyFileSync(path.join(SCRIPTS, `${kind}-reply.sh`), path.join(d, '.claude', 'scripts', `${kind}-reply.sh`));
  fs.writeFileSync(path.join(d, '.instar', 'config.json'), JSON.stringify({ port: configPort ?? port, projectName: 'Maya', authToken: configToken }));
  if (resolver !== 'absent') {
    const body = resolver === 'fail'
      ? 'process.exit(1);\n'
      : `if (process.argv[2] !== 'authToken' || process.argv[3] !== '--pipe-fd3') process.exit(2);\nfs.writeSync(3, ${JSON.stringify(resolver)});\n`;
    fs.writeFileSync(path.join(d, '.instar', 'scripts', 'secret-get.mjs'),
      `import fs from 'node:fs';\nfs.appendFileSync('.instar/resolver-calls', 'x');\n${body}`);
  }
  writeStandInScript(path.join(d, 'bin', 'curl'), '#!/bin/bash\nprintf "%s\\n" "$@" >> "$ARGV_LOG"\nexec /usr/bin/curl "$@"\n');
  fs.writeFileSync(path.join(d, 'bin', 'imsg'), '#!/bin/bash\nexit 0\n', { mode: 0o755 });
  return d;
}

function runScript(kind: Kind, home: string, port: number, envToken: string | undefined, extra: Record<string, string>, cwd: string, sessionPort: boolean, args = KINDS[kind].args) {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith('INSTAR_')) env[k] = v;
  env.INSTAR_AGENT_HOME = home;
  if (envToken !== undefined) env.INSTAR_AUTH_TOKEN = envToken;
  Object.assign(env, extra);
  env.PATH = `${path.join(home, 'bin')}:${env.PATH ?? ''}`;
  env.ARGV_LOG = path.join(home, 'argv.log');
  if (sessionPort) env.INSTAR_PORT = String(port);
  if (kind === 'app') {
    env.INSTAR_CONVERSATION_ID = '-5';
    env.INSTAR_BIND_TOKEN = 'bind-tok-77';
  }
  if (KINDS[kind].portFromEnv) {
    env.INSTAR_PORT = String(port);
    env.IMSG_PATH = path.join(home, 'bin', 'imsg');
  }
  return new Promise<{ code: number; out: string }>((resolve) => {
    const child = spawn('bash', [path.join(home, '.claude', 'scripts', `${kind}-reply.sh`), ...args], { cwd, env });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (out += c));
    child.on('close', (code) => resolve({ code: code ?? 1, out }));
  });
}

interface CaseOpts {
  handler: Handler;
  envToken?: string;
  configToken?: unknown;
  resolver?: string | 'fail' | 'absent';
  extra?: Record<string, string>;
  configPort?: number;
  otherCwd?: boolean;
}

async function runCase(kind: Kind, o: CaseOpts) {
  const stub = await startStub(KINDS[kind].route, o.handler);
  const home = makeHome(kind, stub.port, o.configToken ?? { secret: true }, o.resolver ?? VAULT, o.configPort);
  let cwd = home;
  if (o.otherCwd) {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-vault-cwd-'));
    homes.push(cwd);
  }
  const res = await runScript(kind, home, stub.port, o.envToken, o.extra ?? {}, cwd, Boolean(o.configPort || o.otherCwd));
  await stub.close();
  const read = (f: string) => { try { return fs.readFileSync(path.join(home, f), 'utf8'); } catch { return ''; } };
  const argv = read('argv.log');
  return { hits: stub.hits, others: stub.others, resolverCalls: read('.instar/resolver-calls').length, out: res.out, argv };
}

const accept = (good: string[]): Handler => (auth) =>
  good.includes(auth)
    ? [200, '{"messageId":7,"token":"t1"}']
    : auth ? [403, '{"error":"Invalid auth token"}'] : [401, '{"error":"Missing or invalid Authorization header"}'];
const staleRefusal: Handler = () => [403, '{"error":"Invalid auth token"}'];

function expectNoLeak(r: { out: string; argv: string }, ...secrets: string[]) {
  expect(r.argv.length).toBeGreaterThan(0);
  for (const s of [VAULT, 'bind-tok-77', ...secrets]) {
    expect(r.out).not.toContain(s);
    expect(r.argv).not.toContain(s);
  }
}

describe.each(Object.keys(KINDS) as Kind[])('%s-reply.sh vault fallback', (kind) => {
  it('valid env token: one request, resolver never called', async () => {
    const r = await runCase(kind, { handler: accept(['Bearer envtok']), envToken: 'envtok' });
    expect(r.hits).toHaveLength(1);
    expect(r.resolverCalls).toBe(0);
    expect(r.out).toMatch(/Sent/);
    expectNoLeak(r, 'envtok');
  });

  it('stale env token: retries once with the vault token', async () => {
    const r = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), envToken: 'stale-env' });
    expect(r.hits).toHaveLength(2);
    expect(r.resolverCalls).toBe(1);
    expect(r.hits[1].auth).toBe(`Bearer ${VAULT}`);
    if (KINDS[kind].deliveryId) {
      expect(r.hits[0].deliveryId).not.toBe('');
      expect(r.hits[1].deliveryId).toBe(r.hits[0].deliveryId);
    }
    expect(r.out).toMatch(/Sent/);
    expectNoLeak(r, 'stale-env');
  });

  it('vault token also refused: no third attempt', async () => {
    const r = await runCase(kind, { handler: staleRefusal, envToken: 'stale-env' });
    expect(r.hits).toHaveLength(2);
  });

  it('stale env token equal to the vault value: no retry', async () => {
    const r = await runCase(kind, { handler: staleRefusal, envToken: VAULT });
    expect(r.hits).toHaveLength(1);
  });

  it('env unset and config placeholder: vault resolved before the first send', async () => {
    const r = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]) });
    expect(r.hits).toHaveLength(1);
    expect(r.resolverCalls).toBe(1);
    expect(r.hits[0].auth).toBe(`Bearer ${VAULT}`);
    expectNoLeak(r);
  });

  it('env unset and a plain config token: resolver not called', async () => {
    const r = await runCase(kind, { handler: accept(['Bearer cfgtok']), configToken: 'cfgtok' });
    expect(r.hits).toHaveLength(1);
    expect(r.resolverCalls).toBe(0);
  });

  it.each([
    [403, '{"error":"not-available-to-this-session"}'],
    [403, '{"error":"step-up-required"}'],
    [401, '{"error":"Invalid session token"}'],
    [401, '{"error":"Missing or invalid Authorization header"}'],
    [403, 'Invalid auth token'],
    [500, '{"error":"Invalid auth token"}'],
  ])('no retry on %i %s', async (status, body) => {
    const r = await runCase(kind, { handler: () => [status, body], envToken: 'stale-env' });
    expect(r.hits).toHaveLength(1);
    expect(r.resolverCalls).toBe(0);
  });

  it.each(['pak_x1', 'dst_x1', 'mps_x1'])('scoped %s refused as invalid: never widened', async (tok) => {
    const r = await runCase(kind, { handler: staleRefusal, envToken: tok });
    expect(r.hits).toHaveLength(1);
    expect(r.resolverCalls).toBe(0);
  });

  it('credential-stripped launch (INSTAR_ORIGIN_OMITTED, blank token): vault never read', async () => {
    const r = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), envToken: '', extra: { INSTAR_ORIGIN_OMITTED: '1' } });
    expect(r.resolverCalls).toBe(0);
    expect(r.hits.every((h) => h.auth === '')).toBe(true);
  });

  it('blanked token without the marker: vault never read', async () => {
    const r = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), envToken: '' });
    expect(r.resolverCalls).toBe(0);
  });

  it('marker present with a stale token: no vault retry', async () => {
    const r = await runCase(kind, { handler: staleRefusal, envToken: 'stale-env', extra: { INSTAR_ORIGIN_OMITTED: '' } });
    expect(r.hits).toHaveLength(1);
    expect(r.resolverCalls).toBe(0);
  });

  it('resolver fails or is absent on a stale token: the refusal stands', async () => {
    const failed = await runCase(kind, { handler: staleRefusal, envToken: 'stale-env', resolver: 'fail' });
    expect(failed.hits).toHaveLength(1);
    const absent = await runCase(kind, { handler: staleRefusal, envToken: 'stale-env', resolver: 'absent' });
    expect(absent.hits).toHaveLength(1);
  });

  it.each(['owner', 'system', 'open'])('memory scope %s: stale token retried with the vault token', async (scope) => {
    const r = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), envToken: 'stale-env', extra: { INSTAR_MEMORY_SCOPE: scope } });
    expect(r.hits).toHaveLength(2);
    expect(r.hits[1].auth).toBe(`Bearer ${VAULT}`);
  });

  it('memory scope owner: missing token resolved before the first send', async () => {
    const r = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), extra: { INSTAR_MEMORY_SCOPE: 'owner' } });
    expect(r.hits).toHaveLength(1);
    expect(r.hits[0].auth).toBe(`Bearer ${VAULT}`);
  });

  it.each(['person-abc', 'place-xyz', 'none', 'unknown-value'])('memory scope %s: the vault is never read', async (scope) => {
    const stale = await runCase(kind, { handler: staleRefusal, envToken: 'stale-env', extra: { INSTAR_MEMORY_SCOPE: scope } });
    expect(stale.hits).toHaveLength(1);
    expect(stale.resolverCalls).toBe(0);
    const missing = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), extra: { INSTAR_MEMORY_SCOPE: scope } });
    expect(missing.resolverCalls).toBe(0);
    expect(missing.hits[0].auth).toBe('');
  });

  it('port in use differs from the installed home config port: the vault is never read', async () => {
    const missing = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), configPort: 1 });
    expect(missing.resolverCalls).toBe(0);
    expect(missing.hits.every((h) => h.auth === '')).toBe(true);
    const stale = await runCase(kind, { handler: staleRefusal, envToken: 'stale-env', configPort: 1 });
    expect(stale.hits).toHaveLength(1);
    expect(stale.resolverCalls).toBe(0);
  });

  it('different working directory, matching port: the vault comes from the installed home', async () => {
    const r = await runCase(kind, { handler: accept([`Bearer ${VAULT}`]), envToken: 'stale-env', otherCwd: true });
    expect(r.hits).toHaveLength(2);
    expect(r.hits[1].auth).toBe(`Bearer ${VAULT}`);
  });
});

describe('imessage-reply.sh confirmation call', () => {
  it('exempts only the direct owner and confirms the exact text delivered', async () => {
    const stub = await startStub(KINDS.imessage.route, () => [200, '{"token":"fixture"}']);
    try {
      const home = makeHome('imessage', stub.port, null, 'absent');
      const owner = 'skipper@example.invalid', group = 'chat-boat';
      const channels = [owner, group].map(identifier => ({ type: 'imessage', identifier }));
      fs.writeFileSync(path.join(home, '.instar', 'users.json'), JSON.stringify([{ id: 'boat', orgRole: 'owner', channels }]));
      writeStandInScript(path.join(home, 'bin', 'imsg'), '#!/bin/bash\nprintf "%s" "$5" > delivered\n');
      for (const [to, body, expected] of [[owner, 'Hello', 'Hello'], [group, 'Hello', '[Agent Maya] Hello'],
        ['crew@example.invalid', '[Agent Maya] Hello', '[Agent Maya] Hello'], ['guest@example.invalid', 'Hello', '[Agent Maya] Hello']]) {
        const result = await runScript('imessage', home, stub.port, 'fixture', {}, home, true, [to, body]);
        expect(result.code).toBe(0);
        expect(fs.readFileSync(path.join(home, 'delivered'), 'utf8')).toBe(expected);
        expect(JSON.parse(stub.others.at(-1)!.body).text).toBe(expected);
      }
    } finally { await stub.close(); }
  }, 30_000);

  it('the single-use send token reaches the confirmation body once and never curl argv or output', async () => {
    const CONFIRM = 'confirm-tok-K41';
    const r = await runCase('imessage', { handler: () => [200, `{"token":"${CONFIRM}"}`], envToken: 'envtok' });
    expect(r.out).toMatch(/Sent/);
    const confirms = r.others.filter((o) => o.url.startsWith('/imessage/reply/'));
    expect(confirms).toHaveLength(1);
    expect(JSON.parse(confirms[0].body)).toEqual({ text: '[Agent Maya] hello', sendToken: CONFIRM });
    expect(r.argv).toContain('/imessage/reply/');
    expectNoLeak(r, 'envtok', CONFIRM);
  });
});
