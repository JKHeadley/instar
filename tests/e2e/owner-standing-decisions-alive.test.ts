/** The page of the owner's standing decisions reaches a session's start: updater, installed hook and the production server together. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import type { Session, SessionManagerConfig } from '../../src/core/types.js';
import { MemoryPrivacy } from '../../src/users/MemoryPrivacy.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { buildInstarCodexHookGroups } from '../../src/core/installCodexHooks.js';
import { createMockSessionManager } from '../helpers/setup.js';

let home: string, stateDir: string, file: string, server: AgentServer, listening: http.Server, port: number;
let running: Session[] = [];
const HOOK = 'hooks/instar/standing-decisions.mjs';
const settings = () => fs.readFileSync(path.join(home, '.claude', 'settings.json'), 'utf-8');
const update = () => new PostUpdateMigrator({ projectDir: home, stateDir, port, hasTelegram: false, projectName: 'garden' } as never).migrate();

beforeAll(async () => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'standing-page-e2e-'));
  stateDir = path.join(home, '.instar');
  file = path.join(stateDir, 'state', 'owner-standing-decisions.md');
  for (const d of ['state/sessions', 'state/jobs', 'hooks/instar']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.mkdirSync(path.join(home, '.claude'));
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'garden' }));
  fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup', hooks: [{ type: 'command', command: 'echo mine' }] }] } }));
  const sessionManager = Object.assign(createMockSessionManager(), {
    listRunningSessions: () => running,
    memoryPrivacyStatus: () => ({ enabled: running.length > 0, multiPerson: running.length > 0 }), settingsNameSeveralPeople: () => false,
  });
  server = new AgentServer({ config: { projectName: 'garden', agentName: 'Garden', projectDir: home, stateDir, port: 0, authToken: 'tok' } as never, sessionManager: sessionManager as never, state: new StateManager(stateDir) });
  listening = http.createServer(server.getApp());
  await new Promise<void>((done) => { listening.listen(0, '127.0.0.1', done); });
  port = (listening.address() as AddressInfo).port;
});
afterAll(async () => {
  await new Promise((done) => { listening.close(done); });
  try { await (server as unknown as { stop?: () => Promise<void> }).stop?.(); } catch { /* never started */ }
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'owner-standing-decisions-alive.test' });
});

/** Runs the installed hook as a start does. */
const start = (env: Record<string, string> = {}) => new Promise<string>((done, fail) => {
  const child = spawn(process.execPath, [path.join(stateDir, HOOK)], { env: { CLAUDE_PROJECT_DIR: home, INSTAR_PORT: String(port), INSTAR_AUTH_TOKEN: 'tok', ...env } });
  let out = '';
  child.stdout.on('data', (part) => { out += part; });
  child.on('error', fail);
  child.on('close', () => done(out));
});

describe('the page of standing decisions at a start', () => {
  it('an agent that updates gets the hook once for every kind of start, keeps its own entries, and Codex gets it too', () => {
    update();
    expect(fs.existsSync(path.join(stateDir, HOOK))).toBe(true);
    const once = settings();
    const entries = (JSON.parse(once).hooks.SessionStart as Array<{ matcher: string; hooks: Array<{ command: string }> }>).filter((e) => e.hooks.some((h) => h.command.includes(HOOK)));
    expect(entries.map((e) => e.matcher)).toEqual(['']);
    expect(once).toContain('echo mine');
    update();
    expect(settings()).toBe(once);
    const [codex] = buildInstarCodexHookGroups(home).SessionStart;
    expect(codex.hooks.map((h) => path.basename(h.command))).toEqual(['session-start.sh', 'standing-decisions.mjs']);
  }, 60_000);

  it('the hook prints the page from the running server, and nothing at all without one', async () => {
    update();
    expect(await start()).toBe('');
    fs.writeFileSync(file, '<!-- card:start -->\n- "Water the beds early." (42)\n<!-- card:end -->');
    const shown = await start();
    expect(shown).toMatch(/^<owner-standing-decisions>\n/);
    expect(shown).toContain('- "Water the beds early." (42)');
    // The learning from corrections is off on this agent: the page does not depend on it.
    expect((await fetch(`http://127.0.0.1:${port}/preferences/session-context`, { headers: { Authorization: 'Bearer tok', Connection: 'close' } })).status).toBe(503);
  }, 60_000);

  for (const mode of ['off', 'force'] as const) {
    it(`reads the page only for the live unrestricted scheduler launch with subscription rerouting ${mode}`, async () => {
      update();
      fs.writeFileSync(file, '<!-- card:start -->\n- Prune in spring.\n<!-- card:end -->');
      const binary = path.join(home, 'claude');
      fs.writeFileSync(binary, '#!/bin/sh\n', { mode: 0o755 });
      const state = new StateManager(stateDir);
      const auth = createConversationBindAuth(stateDir);
      const manager = new SessionManager({
        tmuxPath: '/usr/bin/true', claudePath: binary, frameworkBinaryPaths: { 'claude-code': binary },
        projectName: 'garden', projectDir: home, stateDir, maxSessions: 20, protectedSessions: [], completionPatterns: [],
        port, authToken: 'tok', subscriptionPathMode: mode, retainedClaudeBinary: { enabled: false },
        mintBindToken: auth.mint,
      } as SessionManagerConfig, state, { bindMaintenanceTickForTesting: () => {} });
      const privacy = new MemoryPrivacy({
        stateDir, instarRoot: home, agentId: 'garden', config: () => ({ enabled: true }) as never, users: () => [],
        reachable: () => ({ telegramAuthorizedIds: [11, 12] }) as never,
      });
      manager.setMemoryPrivacy({ privacy, telegramGroupKey: () => null, sandboxReady: () => true, replyScripts: () => [] });
      const env: Record<string, string> = {};
      // Stop at the tmux boundary. Only forward the hook's inputs from this launch.
      Object.assign(manager, {
        currentMemoryPressure: () => 'low', tmuxSessionExists: () => false, ensureCleanTmuxServer: () => {},
        injectAfterReady: async () => {}, listRunningSessions: () => running,
        runBoundedNewSession: (args: string[]) => {
          for (const [i, arg] of args.entries()) {
            if (args[i - 1] !== '-e') continue;
            const key = arg.split('=')[0]!;
            if (['INSTAR_AGENT_HOME', 'INSTAR_AUTH_TOKEN', 'INSTAR_BIND_TOKEN', 'INSTAR_STANDING_PAGE_TOKEN',
              'INSTAR_MEMORY_SCOPE', 'INSTAR_JOB_SLUG', 'INSTAR_SESSION_ID'].includes(key)) env[key] = arg.slice(key.length + 1);
          }
        },
      });
      const run = await manager.spawnSession({ name: `beds-${mode}`, prompt: 'Check the beds.', framework: 'claude-code',
        jobSlug: 'watering', triggeredBy: 'scheduler:cron' });
      try {
        running = [run];
        expect(run.launchLane).toBe(mode === 'force' ? 'rerouted-interactive' : 'headless');
        expect(env.INSTAR_MEMORY_SCOPE).toBe('system');
        expect(env.INSTAR_BIND_TOKEN).toBeUndefined();
        expect(await start(env)).toContain('- Prune in spring.');
        expect(await start({ ...env, INSTAR_STANDING_PAGE_TOKEN: '' })).toBe('');
        expect(await start({ ...env, INSTAR_STANDING_PAGE_TOKEN: 'standing:' + run.id })).toBe('');
        running = [{ ...run, memoryScopeDir: path.join(home, 'shared') }];
        expect(await start(env)).toBe('');
        running = [{ ...run, id: 'another-run' }];
        expect(await start(env)).toBe('');
      } finally {
        running = [];
      }
    }, 60_000);
  }

  it('gives a scheduled start the path hint after three seconds of silence, and no other system start', async () => {
    update();
    fs.writeFileSync(file, '<!-- card:start -->\n- Prune in spring.\n<!-- card:end -->');
    const silent = http.createServer(() => {});
    await new Promise<void>(resolve => { silent.listen(0, '127.0.0.1', resolve); });
    try {
      const away = { INSTAR_PORT: String((silent.address() as AddressInfo).port) };
      const scheduled = { INSTAR_STANDING_PAGE_TOKEN: 'from-the-schedule' };
      const [system, person, run] = await Promise.all([{ INSTAR_MEMORY_SCOPE: 'system' }, { INSTAR_MEMORY_SCOPE: 'person', ...scheduled },
        { INSTAR_MEMORY_SCOPE: 'system', ...scheduled }].map(env => start({ ...away, ...env })));
      expect([system, person]).toEqual(['', '']);
      expect(run).toBe(`The page of the owner's standing decisions could not be shown. Read ${file} before you hold work or ask the owner.\n`);
    } finally {
      silent.closeAllConnections();
      await new Promise<void>(resolve => { silent.close(() => resolve()); });
    }
  }, 60_000);

  it('when the server refuses authentication only the owner\'s own session learns that there is a page', async () => {
    update();
    fs.writeFileSync(file, '<!-- card:start -->- Prune in spring.<!-- card:end -->');
    const away = { INSTAR_AUTH_TOKEN: 'wrong' };
    expect(await start({ ...away, INSTAR_MEMORY_SCOPE: 'owner' })).toBe(`The page of the owner's standing decisions could not be shown. Read ${file} before you hold work or ask the owner.\n`);
    for (const scope of ['', 'open', 'system', 'person']) expect(await start({ ...away, INSTAR_MEMORY_SCOPE: scope })).toBe('');
  }, 60_000);
});
