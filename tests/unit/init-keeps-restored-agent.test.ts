/**
 * An agent brought back from its GitHub copy has its identity but no config.json (it is
 * never in Git). Creating "a new agent" under that name must not write over it, and there
 * must be a way that adds only the settings. Real `init` in a made-up home; no cloud backup
 * runs in a test (init-cloud-backup-test-guard).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initProject } from '../../src/commands/init.js';
import { validateNewAgentName } from '../../src/commands/install.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

class ExitSignal extends Error {}
const NAME = 'garden';
const RESTORED: Record<string, string> = {
  'CLAUDE.md': '# Garden\n\n## Agent Infrastructure\n\nmade up\n',
  '.instar/AGENT.md': '# Garden\n\nI look after the made-up garden.\n',
  '.instar/USER.md': '# My person\n',
  '.instar/MEMORY.md': '# Memory\n\nThe roses like the south wall.\n',
  '.instar/soul.md': '# Soul\n',
  '.instar/jobs.json': '[{"slug":"water"}]',
  '.instar/users.json': '[{"id":"sam","name":"Sam"}]',
};
let home: string, dir: string, said: string[], prevHome: string | undefined;

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'init-restored-'));
  dir = path.join(home, '.instar', 'agents', NAME);
  prevHome = process.env.HOME;
  process.env.HOME = home;
  vi.spyOn(os, 'homedir').mockReturnValue(home);
  said = [];
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { said.push(args.map(String).join(' ')); });
  vi.spyOn(process, 'exit').mockImplementation((() => { throw new ExitSignal(); }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  if (prevHome === undefined) delete process.env.HOME; else process.env.HOME = prevHome;
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/init-keeps-restored-agent.test.ts' });
});

function restore(extra: Record<string, string> = {}): void {
  for (const [file, text] of Object.entries({ ...RESTORED, ...extra })) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
}
/** Every file under the agent's folder with its text. */
function files(at = dir, base = dir): Record<string, string> {
  return Object.assign({}, ...fs.readdirSync(at, { withFileTypes: true }).map((e) => {
    const p = path.join(at, e.name);
    return e.isDirectory() ? files(p, base) : { [path.relative(base, p)]: fs.readFileSync(p, 'utf8') };
  }));
}
const create = () => initProject({ standalone: true, name: NAME, port: 4097, skipPrereqs: true, interactive: false });

describe('init and an agent restored without its settings', () => {
  it('creating a new agent of that name is refused, and every file stays as it was', async () => {
    restore();
    await expect(create()).rejects.toBeInstanceOf(ExitSignal);
    expect(files()).toEqual(RESTORED);
    const text = said.join('\n');
    expect(text).toContain('Nothing was changed');
    expect(text).toContain('settings are missing');
    expect(text).toContain(`instar init --dir "${dir}"`);
    expect(text).not.toContain('rm -rf');
  }, 30_000);

  it('the way it names adds the settings, with a key, and keeps what was restored', async () => {
    restore();
    await initProject({ dir, port: 4097, skipPrereqs: true, interactive: false });
    const config = JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8'));
    expect(config).toMatchObject({ projectName: NAME, port: 4097 });
    expect(config.authToken).toMatch(/^[0-9a-f-]{36}$/);
    for (const [file, text] of Object.entries(RESTORED)) expect(fs.readFileSync(path.join(dir, file), 'utf8'), file).toBe(text);
  }, 30_000);

  it('with settings it is refused as before, and the settings stay', async () => {
    restore({ '.instar/config.json': '{"port":4567}' });
    await expect(create()).rejects.toBeInstanceOf(ExitSignal);
    expect(said.join('\n')).toContain('already exists');
    expect(files()).toEqual({ ...RESTORED, '.instar/config.json': '{"port":4567}' });
  }, 30_000);

  it('an empty folder still becomes a new agent', async () => {
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    await create();
    expect(JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8'))).toMatchObject({ projectName: NAME, agentType: 'standalone' });
    expect(fs.existsSync(path.join(dir, '.instar', 'AGENT.md'))).toBe(true);
  }, 30_000);

  it('the installer calls such a name taken, and a free one free', () => {
    restore();
    expect(validateNewAgentName(NAME)).toContain('already have an agent called garden');
    expect(validateNewAgentName('orchard')).toBeNull();
  });
});
