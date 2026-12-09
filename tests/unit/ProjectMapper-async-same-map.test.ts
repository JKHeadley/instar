/**
 * The server builds the project map at boot with generateAndSaveAsync() so the walk does not
 * hold the event loop (it held a starting server for 2-17s). The async build must produce the
 * same map and files as the synchronous one.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProjectMapper } from '../../src/core/ProjectMapper.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('ProjectMapper.generateAndSaveAsync', () => {
  let root: string;
  let project: string;
  let state: string;
  let worktrees: string;

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'projmap-async-')));
    project = path.join(root, 'project');
    state = path.join(root, 'state');
    worktrees = path.join(root, 'worktrees');
    for (const dir of [state, worktrees]) fs.mkdirSync(dir, { recursive: true });

    // A tree deeper than the depth limit, with a skipped and a hidden directory.
    fs.mkdirSync(path.join(project, 'src', 'a', 'b', 'c', 'd', 'e', 'f'), { recursive: true });
    fs.mkdirSync(path.join(project, 'docs'), { recursive: true });
    fs.mkdirSync(path.join(project, 'node_modules', 'x'), { recursive: true });
    fs.mkdirSync(path.join(project, '.hidden'), { recursive: true });
    fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ name: 'async-map-fixture' }));
    fs.writeFileSync(path.join(project, 'README.md'), '# fixture');
    fs.writeFileSync(path.join(project, 'src', 'index.ts'), '');
    fs.writeFileSync(path.join(project, 'src', 'a', 'b', 'c', 'd', 'deep.ts'), '');
    fs.writeFileSync(path.join(project, 'src', 'a', 'b', 'c', 'd', 'e', 'deeper.ts'), '');
    fs.writeFileSync(path.join(project, 'src', 'a', 'b', 'c', 'd', 'e', 'f', 'deepest.ts'), '');
    fs.writeFileSync(path.join(project, 'docs', 'one.md'), '');
    fs.writeFileSync(path.join(project, 'docs', 'two.md'), '');
    fs.writeFileSync(path.join(project, 'node_modules', 'x', 'skipped.js'), '');
    fs.writeFileSync(path.join(project, '.hidden', 'skipped.txt'), '');

    // More related checkouts than one yield batch, plus entries that must be ignored.
    for (let i = 0; i < 23; i++) {
      const dir = path.join(worktrees, `wt-${String(i).padStart(2, '0')}`);
      fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
      fs.mkdirSync(path.join(dir, i % 2 === 0 ? 'src' : 'docs'), { recursive: true });
      fs.writeFileSync(path.join(dir, '.git', 'HEAD'), `ref: refs/heads/branch-${i}\n`);
      fs.writeFileSync(path.join(dir, '.git', 'config'), `[remote "origin"]\n\turl = https://example.test/repo-${i}.git\n`);
    }
    fs.mkdirSync(path.join(worktrees, 'not-a-checkout'), { recursive: true });
    fs.mkdirSync(path.join(worktrees, '.dot', '.git'), { recursive: true });
    fs.writeFileSync(path.join(worktrees, 'a-file'), '');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/ProjectMapper-async-same-map.test.ts:cleanup' });
  });

  const mapper = () => new ProjectMapper({ projectDir: project, stateDir: state, relatedWorktreeRoots: [worktrees] });
  const withoutTime = <T extends { generatedAt: string }>(map: T) => ({ ...map, generatedAt: '' });

  it('builds the same map as the synchronous generate()', async () => {
    const sync = mapper().generate();
    const made = await mapper().generateAndSaveAsync();

    expect(withoutTime(made)).toEqual(withoutTime(sync));
    // The fixture really exercises the walk and the worktree loop.
    expect(sync.totalFiles).toBeGreaterThan(4);
    expect(sync.directories.map((d) => d.name).sort()).toEqual(['docs', 'src']);
    expect((sync.relatedWorktrees ?? []).filter((w) => w.name.startsWith('wt-'))).toHaveLength(23);
    expect(sync.relatedWorktrees?.find((w) => w.name === 'wt-03')).toMatchObject({
      gitBranch: 'branch-3',
      gitRemote: 'https://example.test/repo-3.git',
      keyDirectories: ['docs'],
    });
  });

  it('writes the same two files generateAndSave() writes', async () => {
    const m = mapper();
    const made = await m.generateAndSaveAsync();

    expect(JSON.parse(fs.readFileSync(path.join(state, 'project-map.json'), 'utf-8'))).toEqual(made);
    expect(fs.readFileSync(path.join(state, 'project-map.md'), 'utf-8')).toBe(m.toMarkdown(made));
    expect(m.loadSavedMap()).toEqual(made);
  });
});
