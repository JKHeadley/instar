// safe-git-allow: fixture-only git commands build and read the made-up copy in a temporary folder.
/**
 * The backup that instar makes on GitHub holds the inside of .instar. The setup wizard's own
 * shell lines put a clone of it in place, and `init --dir` adds what such a copy never has.
 * The lines are taken from SKILL.md and run as they stand, in a made-up home without a network.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initProject } from '../../src/commands/init.js';
import { DEFAULT_GITIGNORE } from '../../src/core/GitStateManager.js';
import { KEY_MATERIAL_GITIGNORE_STATE } from '../../src/core/keyMaterialPaths.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SKILL = fs.readFileSync(path.join(process.cwd(), '.claude/skills/setup-wizard/SKILL.md'), 'utf8');
const LINES = [...SKILL.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]!).find((block) => block.includes('PLACED:')) ?? 'echo MISSING';
const COPY: Record<string, string> = {
  '.gitignore': `${DEFAULT_GITIGNORE}\n# my own line\nnotes-for-me/\n`, // the list a backup is really made with
  'AGENT.md': '# Garden\n\nI look after the made-up garden.\n',
  'MEMORY.md': '# Memory\n\nThe roses like the south wall.\n',
  'USER.md': '# My person\n',
  'jobs.json': '[{"slug":"water"}]',
  'users.json': '[{"id":"sam","name":"Sam"}]',
};
let home: string, agents: string;

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe', timeout: 20_000 }).trim();
/** A clone as step 1 leaves it: agents/<repository's name without "instar-">. */
function cloned(name: string, extra: Record<string, string> = {}): string {
  const dir = path.join(agents, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, text] of Object.entries({ ...COPY, ...extra })) fs.writeFileSync(path.join(dir, file), text);
  git(dir, 'init', '-b', 'main');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-m', 'made-up backup');
  git(dir, 'remote', 'add', 'origin', 'https://example.invalid/made-up/copy.git');
  return dir;
}
const place = (name: string) => execFileSync('/bin/bash', ['-c', LINES], {
  env: { PATH: process.env.PATH, HOME: home, AGENT_NAME: name, TARGET: path.join(agents, name) }, encoding: 'utf8', timeout: 20_000,
}).trim();
const tree = (dir: string): string[] => (fs.readdirSync(dir, { recursive: true }) as string[]).filter((file) => !file.includes('.git/')).sort();

beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'state-only-copy-')));
  agents = path.join(home, '.instar', 'agents');
  vi.stubEnv('HOME', home);
  vi.spyOn(os, 'homedir').mockReturnValue(home);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  for (const who of ['AUTHOR', 'COMMITTER']) {
    vi.stubEnv(`GIT_${who}_NAME`, 'Made Up');
    vi.stubEnv(`GIT_${who}_EMAIL`, 'made-up@example.invalid');
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/restore-state-only-copy.test.ts' });
});

describe('a copy of the inside of .instar', () => {
  it('goes into the .instar of the agent it belongs to, with its history', () => {
    const head = git(cloned('garden-state'), 'rev-parse', 'HEAD');
    expect(place('garden-state')).toBe(`PLACED: ${path.join(agents, 'garden')}`);
    expect(fs.readdirSync(agents)).toEqual(['garden']);
    expect(fs.readdirSync(path.join(agents, 'garden'))).toEqual(['.instar']);
    const state = path.join(agents, 'garden', '.instar');
    expect(git(state, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(state, 'status', '--porcelain')).toBe('');
    expect(git(state, 'remote', 'get-url', 'origin')).toBe('https://example.invalid/made-up/copy.git');
  });

  it.each([
    ['solid-state', '# Solid State\n', 'solid-state'], // its own repository, without the added ending
    ['solid-state-state', '# Solid State\n', 'solid-state'],
    ['garden', '# Garden\n', 'garden'],
  ])('the name comes out right: %s with "%s" becomes %s', (clone, identity, name) => {
    cloned(clone, { 'AGENT.md': identity });
    expect(place(clone)).toBe(`PLACED: ${path.join(agents, name)}`);
    expect(fs.readFileSync(path.join(agents, name, '.instar', 'AGENT.md'), 'utf8')).toBe(identity);
    expect(fs.readdirSync(agents)).toEqual([name]);
  });

  it('an agent that is already there is not touched, and the clone stays where it was', () => {
    cloned('garden-state');
    fs.mkdirSync(path.join(agents, 'garden', '.instar'), { recursive: true });
    fs.writeFileSync(path.join(agents, 'garden', '.instar', 'AGENT.md'), '# the one that lives here\n');
    const before = tree(agents);
    expect(place('garden-state')).toBe(`TAKEN: ${path.join(agents, 'garden')}`);
    expect(tree(agents)).toEqual(before);
    expect(fs.readFileSync(path.join(agents, 'garden', '.instar', 'AGENT.md'), 'utf8')).toBe('# the one that lives here\n');
  });

  it('init --dir then adds settings and instructions, keeps every file, and Git is not offered the settings', async () => {
    cloned('garden-state');
    place('garden-state');
    const dir = path.join(agents, 'garden'), state = path.join(dir, '.instar');
    await initProject({ dir, port: 4097, skipPrereqs: true, interactive: false });

    expect(JSON.parse(fs.readFileSync(path.join(state, 'config.json'), 'utf8'))).toMatchObject({ projectName: 'garden', port: 4097 });
    expect(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8')).toContain('localhost:4097');
    for (const [file, text] of Object.entries(COPY)) expect(fs.readFileSync(path.join(state, file), 'utf8').startsWith(text), file).toBe(true);
    // Git itself is asked, not the text of a list. The keys of this machine are really there.
    expect(fs.readdirSync(path.join(state, 'machine')).length).toBeGreaterThan(0);
    expect(git(state, 'check-ignore', 'config.json', 'machine/identity.json', 'notes-for-me/x').split('\n')).toHaveLength(3);
    git(state, 'add', '-A');
    const offered = git(state, 'diff', '--cached', '--name-only').split('\n');
    const local = ['config.json', 'secrets/', 'state/', ...KEY_MATERIAL_GITIGNORE_STATE.map((entry) => entry.replace(/\*$/, ''))];
    expect(offered.filter((file) => local.some((prefix) => file.startsWith(prefix)))).toEqual([]);
  }, 60_000);

  it('instructions and settings that are there stay as they are', async () => {
    cloned('garden');
    place('garden');
    const dir = path.join(agents, 'garden');
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '# Garden\n\n## Agent Infrastructure\n\nmine\n');
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), '{"port":4567}');
    await initProject({ dir, port: 4097, skipPrereqs: true, interactive: false });
    expect(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8')).toBe('# Garden\n\n## Agent Infrastructure\n\nmine\n');
    expect(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8')).toBe('{"port":4567}');
  }, 60_000);

  it('a project without an agent still gets no instructions of its own', async () => {
    const dir = path.join(home, 'project');
    fs.mkdirSync(dir);
    await initProject({ dir, port: 4097, skipPrereqs: true, interactive: false });
    expect(fs.existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false);
  }, 60_000);
});
