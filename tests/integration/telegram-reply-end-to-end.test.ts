// safe-git-allow: test fixture cleanup uses fs.rmSync on tmp dirs only.
/**
 * Layer 2 integration test — telegram-reply.sh ↔ /events/delivery-failed
 * end-to-end.
 *
 * Spec: docs/specs/telegram-delivery-robustness.md § Layer 2.
 *
 * What this test asserts (NO MOCKS for the substrate layer):
 *   1. A real Express app on an ephemeral port mounts the auth middleware
 *      AND the /events/delivery-failed route exactly as the production
 *      AgentServer does.
 *   2. The deployed telegram-reply.sh template, fed a 503 from
 *      /telegram/reply, writes a row to the per-agent SQLite queue.
 *   3. The script then POSTs the structured failure event to the SAME
 *      port (cross-tenant safety per spec § 2c) with both Authorization
 *      and X-Instar-AgentId headers.
 *   4. The endpoint validates auth, accepts the event, and emits it to
 *      the in-process listener.
 *
 * This is the bug-fix evidence test for Layer 2.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

import { authMiddleware } from '../../src/server/middleware.js';
import { createDeliveryFailedHandler } from '../../src/server/routes.js';

const TEMPLATE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../src/templates/scripts/telegram-reply.sh',
);

interface ServerHandle {
  port: number;
  events: Array<Record<string, unknown>>;
  replyHits: Array<{ agentIdHeader: string | undefined; authHeader: string | undefined }>;
  close: () => Promise<void>;
}

async function runRelay(opts: {
  cwd: string;
  topicId: string;
  message: string;
  quiet?: boolean;
  env?: NodeJS.ProcessEnv;
}): Promise<{ exit: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      'bash',
      [path.join(projectDir, '.claude', 'scripts', 'telegram-reply.sh'), ...(opts.quiet ? ['--quiet'] : []), opts.topicId, opts.message],
      {
        cwd: opts.cwd,
        env: {
          ...process.env,
          INSTAR_PORT: '',
          INSTAR_AUTH_TOKEN: '',
          INSTAR_AGENT_HOME: '',
          ...opts.env,
        },
      },
    );
    let stderr = '';
    child.stdout.on('data', () => {/* swallow */});
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    child.on('close', (code) => resolve({ exit: code ?? 1, stderr }));
    child.on('error', (err) => resolve({ exit: 1, stderr: String(err) }));
  });
}

function buildServer(opts: {
  agentId: string;
  authToken: string;
  replyStatus: number;
  replyBody: string;
}): Promise<ServerHandle> {
  return new Promise((resolve) => {
    const app = express();
    app.use(express.json({ limit: '64kb' }));
    app.use(authMiddleware(opts.authToken, opts.agentId));

    const events: Array<Record<string, unknown>> = [];
    const replyHits: Array<{ agentIdHeader: string | undefined; authHeader: string | undefined }> = [];

    // Stand-in for /telegram/reply. The real handler runs the tone gate +
    // Telegram API; we just want to force-return a chosen status so the
    // script enters the recoverable-class path. Auth middleware above
    // governs the real auth check.
    app.post('/telegram/reply/:topicId', (req, res) => {
      replyHits.push({
        agentIdHeader: req.header('x-instar-agentid'),
        authHeader: req.header('authorization'),
      });
      res.status(opts.replyStatus).type('application/json').send(opts.replyBody);
    });

    app.post(
      '/events/delivery-failed',
      createDeliveryFailedHandler({
        agentId: opts.agentId,
        emit: (event) => {
          events.push(event);
        },
      }),
    );

    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (typeof addr !== 'object' || !addr) throw new Error('no addr');
      resolve({
        port: addr.port,
        events,
        replyHits,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

let projectDir: string;

beforeAll(() => {
  projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-reply-e2e-'));
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, '.claude', 'scripts'), { recursive: true });
  const dest = path.join(projectDir, '.claude', 'scripts', 'telegram-reply.sh');
  fs.copyFileSync(TEMPLATE_PATH, dest);
  fs.chmodSync(dest, 0o755);
});

afterAll(() => {
  try {
    fs.rmSync(projectDir, { recursive: true, force: true });
  } catch {
    // best-effort
  }
});

describe('telegram-reply.sh ↔ /events/delivery-failed end-to-end', () => {
  it('keeps the quiet flag on the waiting row after a refusal before delivery', async () => {
    const server = await buildServer({ agentId: 'orchard', authToken: 'fixture', replyStatus: 503, replyBody: '{}' });
    fs.writeFileSync(path.join(projectDir, '.instar', 'config.json'),
      JSON.stringify({ port: server.port, projectName: 'orchard', authToken: 'fixture' }));
    try {
      const result = await runRelay({ cwd: projectDir, topicId: '42', message: 'The seedlings grew.', quiet: true,
        env: { INSTAR_AGENT_HOME: projectDir, INSTAR_ORIGIN_TOKEN: '', INSTAR_SESSION_NAME: '', INSTAR_SENDER_CLASS: 'llm-session' } });
      expect(result.exit).toBe(1);
      const file = path.join(projectDir, '.instar', 'state', 'pending-relay.orchard.sqlite');
      expect(fs.existsSync(file)).toBe(true);
      const db = new Database(file, { readonly: true });
      try {
        const row = db.prepare("SELECT message_metadata FROM entries WHERE state = 'queued'").get() as { message_metadata: string };
        expect(JSON.parse(row.message_metadata)).toMatchObject({ quiet: true, senderClass: 'llm-session' });
      } finally { db.close(); }
    } finally { await server.close(); }
  }, 30_000);

  it('on a 503 the script enqueues SQLite + posts to /events/delivery-failed with full auth', async () => {
    const server = await buildServer({
      agentId: 'echo',
      authToken: 'tok-secret',
      replyStatus: 503,
      replyBody: JSON.stringify({ error: 'upstream' }),
    });

    fs.writeFileSync(
      path.join(projectDir, '.instar', 'config.json'),
      JSON.stringify({
        port: server.port,
        projectName: 'echo',
        authToken: 'tok-secret',
      }),
    );

    // Spawn async — must not block the event loop, since the in-process
    // Express app dispatches request handlers on the same loop.
    const exit = await new Promise<number>((resolve) => {
      const child = spawn(
        'bash',
        [path.join(projectDir, '.claude', 'scripts', 'telegram-reply.sh'), '50', 'a recoverable message'],
        {
          cwd: projectDir,
          // Hermetic: a live agent session exports INSTAR_AUTH_TOKEN; inheriting it
          // makes the script send the REAL token, which this server's auth
          // middleware rejects before the route can record the hit (found live
          // 2026-06-05: the test failed only inside an agent session).
          env: { ...process.env, INSTAR_PORT: '', INSTAR_AUTH_TOKEN: '' },
        },
      );
      child.stdout.on('data', () => {/* swallow */});
      child.stderr.on('data', () => {/* swallow */});
      child.on('close', (code) => resolve(code ?? 1));
      child.on('error', () => resolve(1));
    });

    await server.close();

    // 1. Script exits 1 (recoverable failure visible to the agent).
    expect(exit).toBe(1);

    // 2. The /telegram/reply hit carried both auth headers.
    expect(server.replyHits.length).toBeGreaterThanOrEqual(1);
    expect(server.replyHits[0].authHeader).toBe('Bearer tok-secret');
    expect(server.replyHits[0].agentIdHeader).toBe('echo');

    // 3. The SQLite row was written to the per-agent queue.
    const dbPath = path.join(projectDir, '.instar', 'state', 'pending-relay.echo.sqlite');
    expect(fs.existsSync(dbPath)).toBe(true);
    const db = new Database(dbPath, { readonly: true });
    try {
      const rows = db.prepare('SELECT * FROM entries').all() as Array<{
        delivery_id: string;
        topic_id: number;
        http_code: number;
        attempted_port: number;
        state: string;
        text: Buffer;
      }>;
      expect(rows.length).toBe(1);
      expect(rows[0].topic_id).toBe(50);
      expect(rows[0].http_code).toBe(503);
      expect(rows[0].attempted_port).toBe(server.port);
      expect(rows[0].state).toBe('queued');
      expect(Buffer.from(rows[0].text).toString('utf-8')).toBe('a recoverable message');
    } finally {
      db.close();
    }

    // 4. The /events/delivery-failed listener saw a delivery_failed event
    // matching the SQLite row.
    expect(server.events.length).toBe(1);
    const ev = server.events[0];
    expect(ev.type).toBe('delivery_failed');
    expect(ev.agentId).toBe('echo');
    expect(ev.topic_id).toBe(50);
    expect(ev.http_code).toBe(503);
    expect(ev.attempted_port).toBe(server.port);
  }, 90_000);

  it('resolves a .worktrees cwd to the owning agent home for config and recovery state', async () => {
    const server = await buildServer({
      agentId: 'worktree-agent',
      authToken: 'worktree-token',
      replyStatus: 503,
      replyBody: JSON.stringify({ error: 'upstream' }),
    });
    fs.writeFileSync(
      path.join(projectDir, '.instar', 'config.json'),
      JSON.stringify({ port: server.port, projectName: 'worktree-agent', authToken: 'worktree-token' }),
    );
    const worktreeCwd = path.join(projectDir, '.worktrees', 'feature', 'nested');
    fs.mkdirSync(worktreeCwd, { recursive: true });

    const result = await runRelay({ cwd: worktreeCwd, topicId: '51', message: 'from worktree' });
    await server.close();

    expect(result.exit).toBe(1);
    expect(server.replyHits[0]).toMatchObject({
      authHeader: 'Bearer worktree-token',
      agentIdHeader: 'worktree-agent',
    });
    expect(fs.existsSync(path.join(projectDir, '.instar', 'state', 'pending-relay.worktree-agent.sqlite'))).toBe(true);
    expect(fs.existsSync(path.join(projectDir, '.worktrees', 'feature', 'nested', '.instar', 'state'))).toBe(false);
  }, 90_000);

  it('honors INSTAR_AGENT_HOME ahead of the .worktrees cwd marker', async () => {
    const server = await buildServer({
      agentId: 'explicit-agent',
      authToken: 'explicit-token',
      replyStatus: 503,
      replyBody: JSON.stringify({ error: 'upstream' }),
    });
    const explicitHome = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-reply-explicit-home-'));
    fs.mkdirSync(path.join(explicitHome, '.instar'), { recursive: true });
    fs.writeFileSync(
      path.join(explicitHome, '.instar', 'config.json'),
      JSON.stringify({ port: server.port, projectName: 'explicit-agent', authToken: 'explicit-token' }),
    );
    const worktreeCwd = path.join(projectDir, '.worktrees', 'wrong-owner');
    fs.mkdirSync(worktreeCwd, { recursive: true });

    try {
      const result = await runRelay({
        cwd: worktreeCwd,
        topicId: '52',
        message: 'explicit home wins',
        env: { INSTAR_AGENT_HOME: explicitHome },
      });
      await server.close();

      expect(result.exit).toBe(1);
      expect(server.replyHits[0]).toMatchObject({
        authHeader: 'Bearer explicit-token',
        agentIdHeader: 'explicit-agent',
      });
      expect(fs.existsSync(path.join(explicitHome, '.instar', 'state', 'pending-relay.explicit-agent.sqlite'))).toBe(true);
      expect(fs.existsSync(path.join(projectDir, '.instar', 'state', 'pending-relay.explicit-agent.sqlite'))).toBe(false);
    } finally {
      try { fs.rmSync(explicitHome, { recursive: true, force: true }); } catch { /* best-effort */ }
    }
  }, 90_000);

  it('refuses an unknown agent id loudly without creating an orphan queue', async () => {
    const server = await buildServer({
      agentId: 'server-agent',
      authToken: 'unknown-token',
      replyStatus: 503,
      replyBody: JSON.stringify({ error: 'upstream' }),
    });
    fs.writeFileSync(
      path.join(projectDir, '.instar', 'config.json'),
      JSON.stringify({ port: server.port, authToken: 'unknown-token' }),
    );
    const unknownDb = path.join(projectDir, '.instar', 'state', 'pending-relay.unknown.sqlite');

    const result = await runRelay({ cwd: projectDir, topicId: '53', message: 'must stay loud' });
    await server.close();

    expect(result.exit).toBe(1);
    expect(result.stderr).toContain('agent id is unknown');
    expect(result.stderr).toContain('refusing to create an undrainable pending-relay.unknown.sqlite store');
    expect(fs.existsSync(unknownDb)).toBe(false);
  }, 90_000);
});
