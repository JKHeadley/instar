/**
 * A reply written while the agent server is down. A refused connection proves that nothing was sent:
 * the Telegram reply waits in the queue, the two scripts without a queue say NOT SENT. A connection
 * that breaks after the request began proves nothing and stays ambiguous. Real scripts, real curl, a
 * real server on a free port.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { PRIOR_SHIPPED_APP_RELAY_SHA256 } from '../../src/core/AppReplyRelayInstaller.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PRIOR_SHIPPED_SLACK_RELAY_SHA256 } from '../../src/core/SlackReplyRelayInstaller.js';
import { freePort } from '../helpers/freePort.js';

const TEMPLATES = path.resolve('src/templates/scripts');
const SHIPPED_BEFORE = path.resolve('tests/fixtures/relay-history/telegram-reply-pre-refused-connection.sh');
const TEXT = 'The example report is ready.';
let home: string;
let server: http.Server;
let port: number;
let answer: (req: http.IncomingMessage, res: http.ServerResponse) => void;
let asked: string[];

const listen = () => new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
const stop = () => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });

beforeEach(async () => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reply-down-')));
  asked = [];
  port = await freePort(); // the cases give it up for a while and take it again
  answer = (_req, res) => res.end('{"ok":true}');
  server = http.createServer((req, res) => { asked.push(req.url ?? ''); req.resume(); req.on('end', () => answer(req, res)); });
  await listen();
  fs.mkdirSync(path.join(home, '.instar', 'scripts'), { recursive: true });
  for (const name of ['telegram', 'app', 'slack']) fs.copyFileSync(path.join(TEMPLATES, `${name}-reply.sh`), path.join(home, '.instar', 'scripts', `${name}-reply.sh`));
  fs.writeFileSync(path.join(home, '.instar', 'config.json'), JSON.stringify({ port, projectName: 'example', authToken: 'fixture' }));
});
afterEach(async () => {
  if (server.listening) await stop();
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/integration/reply-while-server-is-down.test.ts' });
});

function reply(script: string, args: string[]): Promise<{ code: number | null; out: string }> {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(process.env)) if (!/^INSTAR_|proxy$|^CURL_HOME$/i.test(name)) env[name] = value;
  Object.assign(env, { INSTAR_AGENT_HOME: home, INSTAR_CONVERSATION_ID: '-5', INSTAR_BIND_TOKEN: 'fixture-bind' });
  return new Promise((resolve) => {
    const child = spawn('/bin/bash', [path.join(home, '.instar', 'scripts', script), ...args], { cwd: home, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
  });
}
function rows(): Array<Record<string, unknown>> {
  const file = path.join(home, '.instar', 'state', 'pending-relay.example.sqlite');
  if (!fs.existsSync(file)) return [];
  const db = new Database(file, { readonly: true });
  try { return db.prepare('SELECT topic_id, CAST(text AS TEXT) AS text, state, attempts, http_code FROM entries').all() as Array<Record<string, unknown>>; } finally { db.close(); }
}
const NEVER_SENT = { topic_id: 50, text: TEXT, state: 'queued', attempts: 0, http_code: 0 };

describe('a reply written while the server is down', () => {
  it('waits in the queue as never sent, and the words say so', async () => {
    await stop();
    const result = await reply('telegram-reply.sh', ['50', TEXT]);
    expect(result.code, result.out).toBe(1);
    expect(result.out).toContain('QUEUED, will be sent');
    expect(result.out).not.toMatch(/AMBIGUOUS|do not retry/i);
    expect(rows()).toEqual([NEVER_SENT]);
  });

  it('waits in the queue when the server goes away before the second try with the newer token', async () => {
    fs.writeFileSync(path.join(home, '.instar', 'scripts', 'secret-get.mjs'), "import fs from 'node:fs'; fs.writeSync(3, 'newer-fixture');\n");
    // The refused first try ends the server: its port is closed before the answer is complete.
    answer = (req, res) => {
      if (!req.url?.startsWith('/telegram/reply')) { res.end('{"ok":true}'); return; }
      server.close();
      res.writeHead(403, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end('{"error":"Invalid auth token"}');
    };
    const result = await reply('telegram-reply.sh', ['50', TEXT]);
    expect(result.out).toContain('retrying once with the current token');
    expect(result.out).toContain('QUEUED, will be sent');
    expect(asked.filter((url) => url.startsWith('/telegram/reply'))).toHaveLength(1);
    expect(rows()).toEqual([NEVER_SENT]);
  });

  it('queues one cut on the last attempt after a stale token refusal', async () => {
    fs.writeFileSync(path.join(home, '.instar', 'scripts', 'secret-get.mjs'), "import fs from 'node:fs'; fs.writeSync(3, 'newer-fixture');\n");
    let opened = '', probes = 0;
    const ids: unknown[] = [];
    answer = (req, res) => {
      if (req.url?.startsWith('/telegram/reply')) {
        ids.push(req.headers['x-instar-deliveryid']);
        if (ids.length === 1) {
          opened = new Date().toISOString();
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end('{"error":"Invalid auth token"}');
        } else req.socket.destroy();
        return;
      }
      if (req.url !== '/health') { res.end('{}'); return; }
      const ready = ++probes > 1;
      const at = new Date().toISOString();
      res.writeHead(ready ? 200 : 503);
      res.end(JSON.stringify({ bootReadiness: { state: ready ? 'ready' : 'starting', readyAt: ready ? at : null,
        earlyListen: { host: '127.0.0.1', at: opened, closedAt: ready ? at : undefined } } }));
    };
    const result = await reply('telegram-reply.sh', ['50', TEXT]);
    expect(result.out).toContain('QUEUED, will be sent');
    expect(probes).toBe(2);
    expect(ids[0]).toBeTruthy();
    expect(ids).toEqual([ids[0], ids[0]]);
    expect(rows()).toEqual([NEVER_SENT]);
  }, 30000);

  it.each(['before listen', 'after close before ready', 'second restart', 'missing field', 'invalid time', 'connection after handoff'])(
    'keeps a cut unknown with no proof: %s', async (reason) => {
      let closedAt = new Date().toISOString();
      let opened = new Date(Date.now() - 60000).toISOString();
      answer = (req, res) => {
        if (req.url?.startsWith('/telegram/reply')) {
          if (reason === 'before listen') opened = new Date().toISOString();
          if (reason === 'connection after handoff') closedAt = new Date().toISOString();
          req.socket.destroy(); return;
        }
        const now = new Date().toISOString();
        if (reason === 'second restart') opened = now;
        if (reason === 'invalid time') opened = 'not a time';
        res.end(JSON.stringify({ bootReadiness: { state: 'ready', readyAt: now, earlyListen: { host: '127.0.0.1',
          at: opened, closedAt: reason === 'missing field' ? undefined : reason === 'before listen' || reason === 'invalid time' ? now : closedAt,
        } } }));
      };
      const result = await reply('telegram-reply.sh', ['50', TEXT]);
      expect(result.out).toContain('AMBIGUOUS');
      expect(rows()).toEqual([]);
      expect(asked.filter(url => url.startsWith('/telegram/reply'))).toHaveLength(1);
    }, 30000);

  it('leaves a cut unknown when health never answers', async () => {
    answer = (req, res) => {
      if (req.url?.startsWith('/telegram/reply')) req.socket.destroy();
      else if (req.url !== '/health') res.end('{}');
    };
    // The same script with five seconds for its health question instead of twenty.
    const script = path.join(home, '.instar', 'scripts', 'telegram-reply.sh');
    const shipped = fs.readFileSync(script, 'utf-8');
    expect(shipped.split('deadline = time.monotonic() + 20\n')).toHaveLength(2);
    fs.writeFileSync(script, shipped.replace('deadline = time.monotonic() + 20\n', 'deadline = time.monotonic() + 5\n'));
    const result = await reply('telegram-reply.sh', ['50', TEXT]);
    expect(result.out).toContain('AMBIGUOUS');
    expect(rows()).toEqual([]);
    expect(asked.filter(url => url.startsWith('/telegram/reply'))).toHaveLength(1);
    expect(asked.filter(url => url === '/health').length).toBeGreaterThan(1);
  }, 35000);

  it('stays ambiguous and out of the queue when the connection breaks after the request began', async () => {
    answer = (req, res) => { if (req.url?.startsWith('/telegram/reply')) req.socket.destroy(); else res.end('{"ok":true}'); };
    const result = await reply('telegram-reply.sh', ['50', TEXT]);
    expect(result.code, result.out).toBe(2);
    expect(result.out).toContain('AMBIGUOUS: Telegram relay transport ended without an HTTP outcome');
    expect(result.out).not.toContain('QUEUED');
    expect(rows()).toEqual([]);
  });

  it.each([[408, { error: 'timeout' }], [409, { error: 'telegram-origin-held', outcome: 'outcome-unknown' }]] as const)(
    'a caller can tell an unknown outcome (HTTP %i) from a sent message', async (status, body) => {
      answer = (_req, res) => { res.writeHead(status); res.end(JSON.stringify(body)); };
      const result = await reply('telegram-reply.sh', ['50', TEXT]);
      expect(result.code, result.out).toBe(2);
      expect(result.out).toMatch(/do not (retry|resend)/i);
      expect(rows()).toEqual([]);
      expect(asked.filter(url => url.startsWith('/telegram/reply'))).toHaveLength(1);
    });

  it('a server error keeps its one attempt', async () => {
    answer = (_req, res) => { res.writeHead(502); res.end('{"error":"upstream"}'); };
    const result = await reply('telegram-reply.sh', ['50', TEXT]);
    expect(result.out).toContain('Queued for recovery (HTTP 502');
    expect(result.out).not.toContain('QUEUED, will be sent');
    expect(rows()).toEqual([{ ...NEVER_SENT, attempts: 1, http_code: 502 }]);
  });

  it.each([['app-reply.sh', [TEXT]], ['slack-reply.sh', ['C0123ABCD', TEXT]]] as Array<[string, string[]]>)('%s has no queue: NOT SENT when refused, ambiguous when broken', async (script, args) => {
    answer = (req) => { req.socket.destroy(); };
    const broken = await reply(script, args);
    expect(broken.code, broken.out).toBe(1);
    expect(broken.out).toContain('AMBIGUOUS: relay transport failed after request start; outcome unknown.');
    await stop();
    const refused = await reply(script, args);
    expect(refused.code, refused.out).toBe(1);
    expect(refused.out).toContain('NOT SENT: the server could not be reached');
    expect(refused.out).not.toContain('AMBIGUOUS');
  });
});

describe('agents that already have the scripts', () => {
  const update = () => {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    const migrator = new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port, hasTelegram: true, projectName: 'example' });
    (migrator as unknown as { migrateScripts(r: typeof result): void }).migrateScripts(result);
    return result;
  };

  it('get the new Telegram script at the update, and a script with own edits stays', () => {
    const own = path.join(home, '.claude', 'scripts', 'telegram-reply.sh');
    const stock = path.join(home, '.instar', 'scripts', 'telegram-reply.sh');
    const before = fs.readFileSync(SHIPPED_BEFORE, 'utf-8');
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, `${before}# an own line\n`);
    fs.writeFileSync(stock, before);
    expect(update().errors).toEqual([]);
    expect(fs.readFileSync(stock, 'utf-8')).toBe(fs.readFileSync(path.join(TEMPLATES, 'telegram-reply.sh'), 'utf-8'));
    expect(fs.readFileSync(stock, 'utf-8')).not.toBe(before);
    expect(fs.readFileSync(own, 'utf-8')).toBe(`${before}# an own line\n`);
  });

  it('the versions shipped before are known for all three scripts', () => {
    expect(PostUpdateMigrator.TELEGRAM_REPLY_PRIOR_SHIPPED_SHAS.has(createHash('sha256').update(fs.readFileSync(SHIPPED_BEFORE)).digest('hex'))).toBe(true);
    expect(PRIOR_SHIPPED_APP_RELAY_SHA256.has('4123113244f20052bfbaaa78b01d03393511ed1abdff11b086c51e5edb630bf9')).toBe(true);
    expect(PRIOR_SHIPPED_SLACK_RELAY_SHA256.has('b1246580926bbd996ea41abd4c6af1061b03c0ae54ede992dd5fea5c6dbc03eb')).toBe(true);
  });
});
