/**
 * What ends a session on a real terminal, for each program: words on its screen do not, its own end does.
 * A private tmux server, the SessionManager's own start and its own watching step, and a stand-in for the
 * program. What a real Claude, Codex or Gemini draws is not proven here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { detectTmuxPath, loadConfig } from '../../src/core/Config.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { startPrivateTmuxServer, type PrivateTmuxServer } from '../helpers/privateTmuxServer.js';
import { createTempProject, waitFor, type TempProject } from '../helpers/setup.js';
import { writeStandInScript } from '../helpers/standInScript.js';

/** The old standard list. In two halves, so that a session which reads this file is not ended by it. */
const OLD_LIST = [
  ['has been automatically', ' paused'],
  ['Session', ' ended'],
  ['Interrupted', ' by user'],
].map((halves) => halves.join(''));

const PROGRAMS = ['claude-code', 'codex-cli', 'gemini-cli'] as const;
const OWN_WORDS = 'ALL FINISHED HERE';

const tmuxPath = detectTmuxPath();
const describeMaybe = tmuxPath ? describe : describe.skip;

describeMaybe('what ends a session on a real terminal', () => {
  let server: PrivateTmuxServer | undefined;
  let project: TempProject;
  let standIn: string;
  const savedLocale = process.env.LC_ALL;

  beforeAll(() => {
    process.env.LC_ALL = 'en_US.UTF-8';
    server = startPrivateTmuxServer(tmuxPath!, 'tests/integration/screen-words-do-not-end-a-session.test.ts');
    project = createTempProject();
    // Shows what stands in "words", and ends with an error once "end" is there. Its pane then stays open.
    standIn = path.join(project.dir, 'stand-in.sh');
    writeStandInScript(standIn, `#!/bin/bash
case "$1" in --version|--help) exit 1 ;; esac # the manager asks before a Codex start; no answer costs it 70 seconds
echo "program is up"
while [ ! -f "${project.dir}/end" ]; do
  if [ -f "${project.dir}/words" ] && [ -z "$shown" ]; then cat "${project.dir}/words"; shown=1; fi
  sleep 0.1
done
exit 3
`);
  });

  afterAll(() => {
    try {
      project?.cleanup();
    } finally {
      server?.stop();
      if (savedLocale === undefined) delete process.env.LC_ALL; else process.env.LC_ALL = savedLocale;
    }
  });

  /** A session started the usual way, with the settings an agent without a list of its own has. */
  async function start(framework: (typeof PROGRAMS)[number], name: string, own?: string[]) {
    for (const file of ['words', 'end']) SafeFsExecutor.safeRmSync(path.join(project.dir, file), { force: true, operation: 'tests/integration/screen-words-do-not-end-a-session.test.ts' });
    fs.writeFileSync(path.join(project.stateDir, 'config.json'), JSON.stringify({
      projectName: 'example', sessions: { framework, claudePath: standIn, frameworkBinaryPaths: { [framework]: standIn }, tmuxPath, ...(own ? { completionPatterns: own } : {}) },
    }));
    const { completionPatterns } = loadConfig(project.dir).sessions;
    let look!: () => Promise<void>;
    const sm = new SessionManager({
      tmuxPath: tmuxPath!, claudePath: standIn, projectDir: project.dir, projectName: 'example', framework,
      frameworkBinaryPaths: { [framework]: standIn }, maxSessions: 20, protectedSessions: [], completionPatterns,
    }, project.state, { bindMaintenanceTickForTesting: (tick) => { look = tick; } });
    const tmuxSession = await sm.spawnInteractiveSession(undefined, name, { framework });
    await waitFor(() => (sm.captureOutput(tmuxSession, 40) ?? '').includes('program is up'), 20_000);
    const now = () => project.state.listSessions().find((s) => s.tmuxSession === tmuxSession)!;
    // The watching step leaves a session alone for its first 15 seconds.
    project.state.saveSession({ ...now(), startedAt: new Date(Date.now() - 60_000).toISOString() });
    return {
      sm, tmuxSession, completionPatterns, now, look: () => look(),
      async show(words: string[]) {
        fs.writeFileSync(path.join(project.dir, 'words.new'), `${words.join('\n')}\n`);
        fs.renameSync(path.join(project.dir, 'words.new'), path.join(project.dir, 'words'));
        await waitFor(() => { const seen = sm.captureOutput(tmuxSession, 40) ?? ''; return words.every((w) => seen.includes(w)); }, 20_000);
      },
      end: () => fs.writeFileSync(path.join(project.dir, 'end'), ''),
    };
  }

  it.each(PROGRAMS)('%s: a session that shows the old phrases goes on', async (framework) => {
    const s = await start(framework, `shows-${framework}`);
    await s.show(OLD_LIST);
    await s.look();
    await s.look();
    expect(s.now().status).toBe('running');
    expect(s.sm.isSessionAlive(s.tmuxSession)).toBe(true);
    s.sm.killSession(s.now().id);
  }, 90_000);

  it.each(PROGRAMS)('%s: a program that ended is noticed without any phrase, though its pane is still open', async (framework) => {
    const s = await start(framework, `ends-${framework}`, []);
    expect(s.completionPatterns).toEqual([]);
    await s.look();
    expect(s.now().status).toBe('running');
    s.end();
    await waitFor(() => s.sm.isPaneDead(s.tmuxSession), 20_000);
    expect(s.sm.tmuxSessionExists(s.tmuxSession)).toBe(true);
    await waitFor(async () => { await s.look(); return s.now().status !== 'running'; }, 20_000);
    expect(s.now().status).toBe('failed'); // the stand-in ends with an error
    expect(s.now().endedAt).toBeTruthy();
  }, 90_000);

  it('a list that somebody wrote still ends a session', async () => {
    const s = await start('claude-code', 'own-list', [OWN_WORDS]);
    await s.show([OWN_WORDS]);
    await s.look();
    expect(s.now().status).toBe('completed');
    expect(s.sm.tmuxSessionExists(s.tmuxSession)).toBe(false);
  }, 90_000);
});
