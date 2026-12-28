/**
 * The installer's create-agent step against the real `init`, in a temporary home: the person's
 * purpose lands in the identity, no extra question or GitHub repository appears, and the agent
 * can't install its own start-on-login job.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildInstallHandlers, installInitOptions, type InstallEnv } from '../../src/commands/install.js';
import { initProject } from '../../src/commands/init.js';
import { newInstallProgress } from '../../src/commands/install/progress.js';
import { isMigrationComplete } from '../../src/recommended/offerPrerequisites.js';

describe('install: create the agent', () => {
  let home: string;
  let homedir: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'install-init-'));
    homedir = vi.spyOn(os, 'homedir').mockReturnValue(home);
  });

  afterEach(() => {
    homedir.mockRestore();
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/install cleanup' });
  });

  it('a new agent is ready for offers; an existing one, a clone or a re-run is not', async () => {
    const project = path.join(home, 'project');
    fs.mkdirSync(project);
    const options = { dir: project, name: 'scout', skipPrereqs: true, port: 45871 } as Parameters<typeof initProject>[0];
    await initProject(options);
    expect(isMigrationComplete(path.join(project, '.instar'))).toBe(true);
    const skillsOf = (dir: string) => JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf-8')).skillOverrides;
    expect(skillsOf(project)).toMatchObject({ learn: 'name-only' });
    expect(skillsOf(project)).not.toHaveProperty('rollback-from-artifact');

    const existing = path.join(home, 'existing');
    fs.mkdirSync(path.join(existing, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(existing, '.instar', 'config.json'), '{}');
    await initProject({ ...options, dir: existing, port: 45872 });
    expect(isMigrationComplete(path.join(existing, '.instar'))).toBe(false);

    // config.json is gitignored, so a fresh clone of an agent has its identity but no config.
    const clone = path.join(home, 'clone');
    fs.mkdirSync(path.join(clone, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(clone, '.instar', 'AGENT.md'), '# Agent');
    await initProject({ ...options, dir: clone, port: 45873 });
    expect(isMigrationComplete(path.join(clone, '.instar'))).toBe(false);
  });

  it('creates a working agent in the default home, and redoes one left half-built', async () => {
    const answers = { agentName: 'scout', agentRole: 'keep my week organized', door: 'claude-code' as const };
    let inits = 0;
    const env = {
      logFile: path.join(home, 'install.log'),
      now: Date.now,
      initAgent: async (a) => { inits++; await initProject(installInitOptions(a)); },
    } as InstallEnv;
    const handler = buildInstallHandlers(env)['agent-init']!;
    const progress = newInstallProgress('do-init');

    expect(await handler(answers, progress)).toEqual({ kind: 'done' });

    const dir = path.join(home, '.instar', 'agents', 'scout');
    const config = JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf-8'));
    expect(config.dashboardPin).toMatch(/^\d{6}$/);
    expect(config.autostart?.autoInstall).toBe(false);
    expect(fs.readFileSync(path.join(dir, '.instar', 'AGENT.md'), 'utf-8')).toContain('keep my week organized');

    expect(config.tunnel.enabled).toBe(false);
    // Most skills stand in the list by name only, from the first start.
    const names = JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf-8')).skillOverrides;
    expect(names).toMatchObject({ learn: 'name-only' });
    // Its description says that nobody starts it by hand, and that stays readable.
    expect(names).not.toHaveProperty('rollback-from-artifact');
    expect(isMigrationComplete(path.join(dir, '.instar'))).toBe(true);

    // A crash can leave a config before init finished, so a retry sets it aside and starts clean.
    expect(await handler(answers, progress)).toEqual({ kind: 'done' });
    expect(inits).toBe(2);
    const agents = fs.readdirSync(path.join(home, '.instar', 'agents'));
    expect(agents).toContain('scout');
    expect(agents.some((name) => name.startsWith('scout.partial-'))).toBe(true);
  }, 120_000);

  it('redoes one that stopped before its config was written, and keeps every file of the first try', async () => {
    const agents = path.join(home, '.instar', 'agents'), first = path.join(agents, 'warden');
    fs.mkdirSync(path.join(first, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(first, '.instar', 'AGENT.md'), '# half made');
    fs.writeFileSync(path.join(first, 'notes.txt'), 'not from the installer');
    const env = { logFile: path.join(home, 'install.log'), now: () => 7, initAgent: async (a) => { await initProject(installInitOptions(a)); } } as InstallEnv;

    expect(await buildInstallHandlers(env)['agent-init']!({ agentName: 'warden', door: 'claude-code' as const }, newInstallProgress('do-init'))).toEqual({ kind: 'done' });

    expect(fs.existsSync(path.join(first, '.instar', 'config.json'))).toBe(true);
    expect(fs.readFileSync(path.join(agents, 'warden.partial-7', '.instar', 'AGENT.md'), 'utf8')).toBe('# half made');
    expect(fs.readFileSync(path.join(agents, 'warden.partial-7', 'notes.txt'), 'utf8')).toBe('not from the installer');
  }, 120_000);
});
