/**
 * A new agent gets no screen phrases that end a session, whichever way it is set up: a new folder, an
 * existing folder, or the setup without questions.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initProject } from '../../src/commands/init.js';
import { runNonInteractiveSetup } from '../../src/commands/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('a new agent gets an empty list of screen phrases', () => {
  let root: string;
  const cwd = process.cwd();
  const home = process.env.HOME;
  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'instar-new-agent-list-')));
    process.env.HOME = path.join(root, 'home');
    fs.mkdirSync(process.env.HOME);
    process.chdir(root);
  });
  afterEach(() => {
    process.chdir(cwd);
    if (home === undefined) delete process.env.HOME; else process.env.HOME = home;
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/new-agent-empty-screen-phrases.test.ts' });
  });

  const list = (dir: string) => (JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8')) as
    { sessions: { completionPatterns?: unknown } }).sessions.completionPatterns;

  it('in a new folder', async () => {
    await initProject({ name: 'example', port: 4444, skipPrereqs: true });
    expect(list(path.join(root, 'example'))).toEqual([]);
  });

  it('in an existing folder', async () => {
    const dir = path.join(root, 'example');
    fs.mkdirSync(dir);
    await initProject({ dir, port: 4444, skipPrereqs: true });
    expect(list(dir)).toEqual([]);
  });

  it('by the setup without questions', async () => {
    await runNonInteractiveSetup({ name: 'example', user: 'sam', scenario: '3' });
    expect(list(root)).toEqual([]);
  });
});
