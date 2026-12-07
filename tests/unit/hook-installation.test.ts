/**
 * Unit test — Hook installation for external operation safety.
 *
 * Verifies that `instar init` installs:
 * - external-operation-gate.js hook in .instar/hooks/
 * - MCP matcher in .claude/settings.json PreToolUse hooks
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { initProject } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('Hook installation for external operation safety', () => {
  let tmpDir: string;
  let projectDir: string;
  let fixtureDir: string;
  const originalCwd = process.cwd();

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-hook-test-'));
    const projectName = 'test-hooks-project';
    projectDir = path.join(tmpDir, projectName);
    fixtureDir = path.join(tmpDir, 'installed-fixture');
    process.chdir(tmpDir);
    try {
      await initProject({ name: projectName, skipPrereqs: true });
      fs.renameSync(projectDir, fixtureDir);
    } finally {
      process.chdir(originalCwd);
    }
  });

  beforeEach(() => {
    // Restore a fresh copy at the installed path so generated absolute paths remain valid.
    fs.cpSync(fixtureDir, projectDir, { recursive: true, verbatimSymlinks: true });
    process.chdir(tmpDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'hook-installation.test:reset-project' });
  });

  afterAll(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'hook-installation.test:cleanup' });
  });

  it('installs external-operation-gate.js hook', () => {
    const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'external-operation-gate.js');
    expect(fs.existsSync(hookPath)).toBe(true);

    const content = fs.readFileSync(hookPath, 'utf-8');
    expect(content).toContain('mcp__');
    expect(content).toContain('/operations/evaluate');
    expect(content).toContain('/playwright-profiles/seat/acquire');
    expect(content).toContain("service === 'playwright'");
    expect(content).toContain("const holderId = process.env.INSTAR_SESSION_ID || ''");
    expect(content).toContain('mutability');
    expect(content).toContain('BLOCKED');
  });

  it('blocks every Playwright tool when another drive holds the physical seat', async () => {
    let server: Server | null = null;
    const port = await new Promise<number>((resolve) => {
      server = createServer((req, res) => {
        if (req.method === 'POST' && req.url === '/playwright-profiles/seat/acquire') {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ holderLabel: 'mentor-drive', retryAfterMs: 12_000 }));
          return;
        }
        res.writeHead(500);
        res.end();
      });
      server.listen(0, '127.0.0.1', () => {
        const addr = server!.address();
        if (!addr || typeof addr === 'string') throw new Error('expected tcp address');
        resolve(addr.port);
      });
    });

    try {
      const configPath = path.join(projectDir, '.instar', 'config.json');
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      fs.writeFileSync(configPath, JSON.stringify({ ...config, port, authToken: 'test-token' }));
      const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'external-operation-gate.js');
      const result = await new Promise<{ status: number | null; stderr: string }>((resolve, reject) => {
        const child = spawn(process.execPath, [hookPath], {
          cwd: projectDir,
          env: {
            ...process.env,
            CLAUDE_PROJECT_DIR: projectDir,
            INSTAR_SESSION_ID: 'spawn-unique-session-id',
            INSTAR_SESSION_NAME: 'competing-drive',
          },
          stdio: ['pipe', 'ignore', 'pipe'],
        });
        let stderr = '';
        const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('hook timed out')); }, 5_000);
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', chunk => { stderr += chunk; });
        child.on('exit', status => { clearTimeout(timer); resolve({ status, stderr }); });
        child.on('error', reject);
        child.stdin.end(JSON.stringify({ tool_name: 'mcp__playwright__browser_snapshot', tool_input: {} }));
      });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('Playwright operator seat is already in use');
      expect(result.stderr).toContain('mentor-drive');
    } finally {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
  });

  it('explicitly permits canonical proceed and legacy allow actions, but blocks unknown actions', async () => {
    async function withGateResponse(action: string): Promise<{ status: number | null; stderr: string }> {
      let server: Server | null = null;
      const port = await new Promise<number>((resolve) => {
        server = createServer((req, res) => {
          if (req.method === 'POST' && req.url === '/operations/evaluate') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              action,
              reason: 'test gate response',
              riskLevel: 'low',
            }));
            return;
          }
          res.writeHead(404);
          res.end();
        });
        server.listen(0, '127.0.0.1', () => {
          const addr = server!.address();
          if (!addr || typeof addr === 'string') throw new Error('expected tcp address');
          resolve(addr.port);
        });
      });

      try {
        const configPath = path.join(projectDir, '.instar', 'config.json');
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        fs.writeFileSync(configPath, JSON.stringify({ ...config, port, authToken: 'test-token' }));

        const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'external-operation-gate.js');
        const result = await new Promise<{ status: number | null; stderr: string }>((resolve, reject) => {
          const child = spawn(process.execPath, [hookPath], {
            cwd: projectDir,
            env: {
              ...process.env,
              CLAUDE_PROJECT_DIR: projectDir,
            },
            stdio: ['pipe', 'ignore', 'pipe'],
          });
          let stderr = '';
          const timer = setTimeout(() => {
            child.kill('SIGKILL');
            reject(new Error('external operation hook timed out'));
          }, 5000);
          child.stderr.setEncoding('utf-8');
          child.stderr.on('data', chunk => { stderr += chunk; });
          child.on('error', err => {
            clearTimeout(timer);
            reject(err);
          });
          child.on('exit', status => {
            clearTimeout(timer);
            resolve({ status, stderr });
          });
          child.stdin.end(JSON.stringify({
            tool_name: 'mcp__gmail__send_email',
            tool_input: { messageId: 'm1' },
          }));
        });
        return result;
      } finally {
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
    }

    expect((await withGateResponse('proceed')).status).toBe(0);
    expect((await withGateResponse('allow')).status).toBe(0);

    const unknown = await withGateResponse('continue');
    expect(unknown.status).toBe(2);
    expect(unknown.stderr).toContain('unknown action');
  });

  describe('trust journey (stage 0 part C)', () => {
    /** Runs the hook once against an optional fake server; returns its exit and what the server got. */
    async function runHook(o: { toolName: string; toolInput?: unknown; response?: Record<string, unknown> | null; imported?: boolean; legacyKinds?: string[] | null }) {
      const seen: Array<Record<string, unknown>> = [];
      let server: Server | null = null;
      let port = 1; // nothing listens: unreachable
      if (o.response !== undefined && o.response !== null) {
        port = await new Promise<number>((resolve) => {
          server = createServer((req, res) => {
            let body = '';
            req.on('data', (c) => { body += c; });
            req.on('end', () => { try { seen.push(JSON.parse(body)); } catch { /* ignore */ } res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o.response)); });
          });
          server.listen(0, '127.0.0.1', () => resolve((server!.address() as { port: number }).port));
        });
      }
      try {
        const configPath = path.join(projectDir, '.instar', 'config.json');
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        fs.writeFileSync(configPath, JSON.stringify({ ...config, port, authToken: 'test-token', trustJourney: o.imported ? { legacyImportedAt: '2026-11-16T00:00:00Z' } : undefined }));
        const fb = path.join(projectDir, '.instar', 'state', 'trust-legacy-kinds.json');
        if (o.legacyKinds) { fs.mkdirSync(path.dirname(fb), { recursive: true }); fs.writeFileSync(fb, JSON.stringify({ generatedAt: 'x', legacyKinds: o.legacyKinds, readToolNames: [] })); }
        else SafeFsExecutor.safeRmSync(fb, { force: true, operation: 'tests/unit/hook-installation.test.ts:fallback' });
        const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'external-operation-gate.js');
        // Async spawn: the fake server runs in this process and must keep answering meanwhile.
        const r = await new Promise<{ status: number | null; stderr: string }>((resolve, reject) => {
          const child = spawn(process.execPath, [hookPath], { cwd: projectDir, env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir, INSTAR_AUTH_TOKEN: '' }, stdio: ['pipe', 'ignore', 'pipe'] });
          let stderr = '';
          const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('hook timed out')); }, 15000);
          child.stderr.setEncoding('utf-8');
          child.stderr.on('data', (c) => { stderr += c; });
          child.on('error', (e) => { clearTimeout(timer); reject(e); });
          child.on('exit', (status) => { clearTimeout(timer); resolve({ status, stderr }); });
          child.stdin.end(JSON.stringify({ tool_name: o.toolName, tool_input: o.toolInput ?? {} }));
        });
        return { status: r.status, stderr: r.stderr, seen };
      } finally {
        if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
    }

    it('sends tool_name and tool_input so the server derives the kind', async () => {
      const r = await runHook({ toolName: 'mcp__mail__send_email', toolInput: { to: 'a@b.c' }, response: { action: 'proceed' } });
      expect(r.status).toBe(0);
      expect(r.seen[0].tool_name).toBe('mcp__mail__send_email');
      expect(r.seen[0].tool_input).toEqual({ to: 'a@b.c' });
    });

    it('an ask with a delivered card refuses the call (exit 2) and says it waits for the person', async () => {
      const r = await runHook({ toolName: 'mcp__mail__send_email', response: { action: 'ask', approval: { version: 1, status: 'sent', surface: 'direct-chat' }, reason: 'Waiting for the person\'s approval: card sent.' } });
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('WAITING FOR APPROVAL');
    });

    it('an ask without delivery proof still refuses the call (exit 2) and says the request is unconfirmed', async () => {
      const r = await runHook({ toolName: 'mcp__mail__send_email', response: { action: 'ask', reason: 'Waiting for the person\'s approval: card sent.' } });
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('APPROVAL REQUEST UNCONFIRMED');
      expect(r.stderr).not.toContain('WAITING FOR APPROVAL');
    });

    it('unreachable server: today\'s fail-open before the import; after it, a governed call is refused and a legacy kind passes', async () => {
      expect((await runHook({ toolName: 'mcp__mail__send_email', response: null, imported: false })).status).toBe(0);
      const governed = await runHook({ toolName: 'mcp__mail__send_email', response: null, imported: true, legacyKinds: ['other.write'] });
      expect(governed.status).toBe(2);
      expect(governed.stderr).toContain('could not be reached');
      expect((await runHook({ toolName: 'mcp__mail__send_email', response: null, imported: true, legacyKinds: ['mail.write'] })).status).toBe(0);
      // A missing fallback file after the import refuses every non-read call.
      expect((await runHook({ toolName: 'mcp__mail__send_email', response: null, imported: true, legacyKinds: null })).status).toBe(2);
    });

    it('after the import, a read on a service whose kinds are not all legacy goes to the server', async () => {
      const r = await runHook({ toolName: 'mcp__mail__list_threads', response: { action: 'proceed' }, imported: true, legacyKinds: ['mail.write'] });
      expect(r.status).toBe(0);
      expect(r.seen).toHaveLength(1);
      const fast = await runHook({ toolName: 'mcp__mail__list_threads', response: { action: 'proceed' }, imported: true, legacyKinds: ['mail.write', 'mail.modify', 'mail.delete'] });
      expect(fast.seen).toHaveLength(0);
    });
  });

  it('hook is executable', () => {
    const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'external-operation-gate.js');
    const stats = fs.statSync(hookPath);
    // Check execute bit (0o100 for owner)
    expect(stats.mode & 0o100).toBeTruthy();
  });

  it('hook classifies delete operations correctly in its logic', () => {
    const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'external-operation-gate.js');
    const content = fs.readFileSync(hookPath, 'utf-8');

    // Verify the regex patterns exist for each mutability category
    expect(content).toContain('delete|remove|trash|purge|destroy|drop|clear');
    expect(content).toContain('send|create|post|write|add|insert|new|compose|publish');
    expect(content).toContain('update|modify|edit|patch|rename|move|change|set|toggle|enable|disable');
    expect(content).toContain('get|list|search|fetch|check|read|view|describe|show|count|query|find|status');
    expect(content).toContain("let mutability = 'modify'");
  });

  it('routes unknown verbs to the gate while explicit reads retain the fast path', async () => {
    const gateCalls: Array<{ action: string; mutability: string }> = [];
    const server = createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/operations/evaluate') {
        let body = '';
        req.on('data', chunk => { body += String(chunk); });
        req.on('end', () => {
          const parsed = JSON.parse(body) as { description: string; mutability: string };
          gateCalls.push({
            action: parsed.description.split(' on ')[0].replace(/ /g, '_'),
            mutability: parsed.mutability,
          });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ action: 'proceed', riskLevel: 'low' }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    const port = await new Promise<number>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (!addr || typeof addr === 'string') throw new Error('expected tcp address');
        resolve(addr.port);
      });
    });
    const configPath = path.join(projectDir, '.instar', 'config.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    fs.writeFileSync(configPath, JSON.stringify({ ...config, port, authToken: 'test-token' }));
    const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'external-operation-gate.js');

    async function runAction(action: string): Promise<number | null> {
      return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [hookPath], {
          cwd: projectDir,
          env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
          stdio: ['pipe', 'ignore', 'pipe'],
        });
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          reject(new Error(`external operation hook timed out for ${action}`));
        }, 5000);
        child.stderr.resume();
        child.on('error', err => {
          clearTimeout(timer);
          reject(err);
        });
        child.on('exit', status => {
          clearTimeout(timer);
          resolve(status);
        });
        child.stdin.end(JSON.stringify({ tool_name: `mcp__service__${action}`, tool_input: {} }));
      });
    }

    try {
      const unknownVerbs = ['expunge', 'wipe', 'revoke', 'archive', 'flush', 'force_delete_all'];
      for (const action of unknownVerbs) expect(await runAction(action)).toBe(0);
      expect(gateCalls.slice(0, unknownVerbs.length)).toEqual(
        unknownVerbs.map(action => ({ action, mutability: 'modify' })),
      );

      const callsBeforeReads = gateCalls.length;
      for (const action of ['get_item', 'list_items', 'search_items', 'fetch_item']) {
        expect(await runAction(action)).toBe(0);
      }
      expect(gateCalls).toHaveLength(callsBeforeReads);

      const compoundMutators = ['get_or_create', 'list_and_delete', 'search_and_replace', 'check_then_revoke', 'status_update'];
      for (const action of compoundMutators) expect(await runAction(action)).toBe(0);
      expect(gateCalls.slice(-compoundMutators.length)).toEqual(
        compoundMutators.map(action => ({ action, mutability: 'modify' })),
      );

      for (const [action, mutability] of [
        ['delete_item', 'delete'],
        ['purge_all', 'delete'],
        ['send_message', 'write'],
        ['update_item', 'modify'],
      ] as const) {
        expect(await runAction(action)).toBe(0);
        expect(gateCalls.at(-1)).toEqual({ action, mutability });
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 30_000);

  it('adds MCP matcher to .claude/settings.json', () => {
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    expect(fs.existsSync(settingsPath)).toBe(true);

    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    expect(settings.hooks).toBeDefined();
    expect(settings.hooks.PreToolUse).toBeDefined();

    // Find MCP matcher
    const preToolUse = settings.hooks.PreToolUse as Array<{ matcher: string; hooks: unknown[] }>;
    const mcpEntry = preToolUse.find(e => e.matcher === 'mcp__.*');
    expect(mcpEntry).toBeDefined();
    expect(mcpEntry!.hooks.length).toBeGreaterThan(0);

    // Check that the hook command is correct
    const hookCommand = (mcpEntry!.hooks[0] as { command: string }).command;
    expect(hookCommand).toContain('external-operation-gate.js');
  });

  it('preserves Bash hooks alongside MCP hooks', () => {
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    const preToolUse = settings.hooks.PreToolUse as Array<{ matcher: string; hooks: unknown[] }>;

    // Both Bash and MCP matchers should exist
    const bashEntry = preToolUse.find(e => e.matcher === 'Bash');
    const mcpEntry = preToolUse.find(e => e.matcher === 'mcp__.*');
    expect(bashEntry).toBeDefined();
    expect(mcpEntry).toBeDefined();
  });

  it('MCP hook is blocking', () => {
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    const preToolUse = settings.hooks.PreToolUse as Array<{ matcher: string; hooks: Array<{ blocking?: boolean }> }>;
    const mcpEntry = preToolUse.find(e => e.matcher === 'mcp__.*');

    expect(mcpEntry!.hooks[0].blocking).toBe(true);
  });

  it('MCP hook has timeout', () => {
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    const preToolUse = settings.hooks.PreToolUse as Array<{ matcher: string; hooks: Array<{ timeout?: number }> }>;
    const mcpEntry = preToolUse.find(e => e.matcher === 'mcp__.*');

    expect(mcpEntry!.hooks[0].timeout).toBe(5000);
  });

  // ── Hook Event Reporter (session resume support) ──────────────

  it('installs hook-event-reporter.js script', () => {
    const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'hook-event-reporter.js');
    expect(fs.existsSync(hookPath)).toBe(true);

    const content = fs.readFileSync(hookPath, 'utf-8');
    expect(content).toContain('/hooks/events');
    expect(content).toContain('session_id');
    expect(content).toContain('INSTAR_SESSION_ID');
    expect(content).toContain('INSTAR_AUTH_TOKEN');
  });

  it('hook-event-reporter.js delivers its event and exits once the server has answered', async () => {
    const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'hook-event-reporter.js');
    // Exit on the reply rather than after a fixed 50 ms: the hook runs after every
    // tool call and Claude Code waits for it. The 50 ms timer stays as the cap.
    expect(fs.readFileSync(hookPath, 'utf-8')).toContain("res.on('end', () => process.exit(0))");
    const received: Array<{ url: string; body: string }> = [];
    const server: Server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => { received.push({ url: req.url ?? '', body }); res.end('{}'); });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const port = (server.address() as { port: number }).port;
    try {
      const code = await new Promise<number | null>((resolve) => {
        const child = spawn(process.execPath, [hookPath], {
          env: { ...process.env, INSTAR_SERVER_URL: `http://127.0.0.1:${port}`, INSTAR_AUTH_TOKEN: 't', INSTAR_SESSION_ID: 'sid-1' },
          stdio: ['pipe', 'ignore', 'ignore'],
        });
        child.on('exit', (c) => resolve(c));
        child.stdin.end(JSON.stringify({ session_id: 'claude-1', tool_name: 'Bash', tool_input: { command: 'ls' } }));
      });
      expect(code).toBe(0);
      expect(received).toHaveLength(1);
      expect(received[0].url).toBe('/hooks/events?instar_sid=sid-1');
      expect(JSON.parse(received[0].body)).toMatchObject({ session_id: 'claude-1', tool_name: 'Bash' });
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it('hook-event-reporter.js is executable', () => {
    const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', 'hook-event-reporter.js');
    const stats = fs.statSync(hookPath);
    expect(stats.mode & 0o100).toBeTruthy();
  });

  it('settings.json has command hooks for event reporting (not HTTP hooks)', () => {
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));

    // PostToolUse should have a catch-all command hook for event reporting
    const postToolUse = settings.hooks.PostToolUse as Array<{ matcher: string; hooks: Array<{ type: string; command?: string }> }>;
    const catchAll = postToolUse.find(e => e.matcher === '' && e.hooks.some(h => h.command?.includes('hook-event-reporter')));
    expect(catchAll).toBeDefined();
    expect(catchAll!.hooks[0].type).toBe('command');

    // No HTTP hooks should exist in the settings
    const json = JSON.stringify(settings);
    expect(json).not.toContain('"type":"http"');
    expect(json).not.toContain('"type": "http"');
  });

  // Regression: the script must run cleanly when the host package.json has
  // `"type": "module"` (ESM). The previous template used `require('http')` which
  // throws `ReferenceError: require is not defined in ES module scope` in that
  // context — and the instar repo itself has `"type": "module"`, so its own
  // Stop hook crashed. The fix is to load `http` via dynamic import.
  //
  // Earlier tests only checked the file existed and was +x; they never executed
  // it, which is why the bug shipped. This test actually runs it.
  it('hook-event-reporter.js runs cleanly in an ESM host', () => {
    const scriptSrc = path.join(projectDir, '.instar', 'hooks', 'instar', 'hook-event-reporter.js');
    expect(fs.existsSync(scriptSrc)).toBe(true);

    // Copy script into an isolated ESM host to isolate the module-type test
    // from whatever package.json the test project happens to create.
    const esmHost = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-esm-host-'));
    try {
      fs.writeFileSync(path.join(esmHost, 'package.json'), JSON.stringify({ type: 'module' }));
      const scriptDst = path.join(esmHost, 'hook-event-reporter.js');
      fs.copyFileSync(scriptSrc, scriptDst);

      // Run with auth envs set so the script takes the full code path
      // (otherwise it early-exits before reaching the `http` import).
      const result = spawnSync(process.execPath, [scriptDst], {
        cwd: esmHost,
        env: {
          ...process.env,
          INSTAR_AUTH_TOKEN: 'test-token',
          INSTAR_SESSION_ID: 'test-sid',
          INSTAR_SERVER_URL: 'http://127.0.0.1:1', // unreachable; script is fire-and-forget
        },
        input: JSON.stringify({ hook_event: 'Stop', session_id: 's', tool_name: '' }),
        timeout: 5000,
        encoding: 'utf-8',
      });

      // The specific bug we're guarding against: CJS `require` in ESM scope
      expect(result.stderr).not.toContain('require is not defined');
      expect(result.stderr).not.toContain('ReferenceError');

      // Script must exit cleanly (it ignores network failures by design)
      expect(result.status).toBe(0);
    } finally {
      SafeFsExecutor.safeRmSync(esmHost, { recursive: true, force: true, operation: 'tests/unit/hook-installation.test.ts:195' });
    }
  });

  it('event reporter hooks exist for all required events', () => {
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));

    const requiredEvents = [
      'PostToolUse', 'Stop', 'SubagentStart', 'SubagentStop',
      'TaskCompleted', 'SessionEnd', 'PreCompact',
    ];

    // A hook on WorktreeCreate/WorktreeRemove replaces Claude Code's own worktree
    // handling and must print the path; the reporter must never be registered there.
    for (const event of ['WorktreeCreate', 'WorktreeRemove']) {
      const entries = (settings.hooks[event] ?? []) as Array<{ hooks?: Array<{ command?: string }> }>;
      expect(entries.some((e) => e.hooks?.some((h) => h.command?.includes('hook-event-reporter')))).toBe(false);
    }

    for (const event of requiredEvents) {
      const entries = settings.hooks[event] as Array<{ matcher: string; hooks: Array<{ command?: string }> }> | undefined;
      expect(entries, `Missing hook entries for event "${event}"`).toBeDefined();

      const hasReporter = entries!.some(e =>
        e.hooks?.some(h => h.command?.includes('hook-event-reporter')),
      );
      expect(hasReporter, `No hook-event-reporter found for event "${event}"`).toBe(true);
    }
  });
});
