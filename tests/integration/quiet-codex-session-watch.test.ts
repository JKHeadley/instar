/**
 * The watcher of quiet sessions on a real terminal: a private tmux server, the
 * SessionManager's own captures and key presses, and a stand-in program that draws
 * the screens of Codex. Only the clock is moved by hand. What a real Codex draws is
 * not proven here; the screens follow the ones recorded in codexIdleReading.test.ts.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, expect, it, describe } from 'vitest';
import { detectTmuxPath } from '../../src/core/Config.js';
import { IDLE_PROMPT_PATTERNS, SessionManager } from '../../src/core/SessionManager.js';
import { ActiveWorkSilenceSentinel } from '../../src/monitoring/ActiveWorkSilenceSentinel.js';
import { buildActiveWorkSilenceDeps, OutputActivityTracker } from '../../src/monitoring/sentinelWiring.js';
import { startPrivateTmuxServer, type PrivateTmuxServer } from '../helpers/privateTmuxServer.js';
import { createTempProject, waitFor, type TempProject } from '../helpers/setup.js';

const MIN = 60_000;
const WIDTH = 100;
const RULE = '─'.repeat(WIDTH);
const PROMPT = '\x1b[1m›\x1b[0m \x1b[2mAsk Codex to do anything\x1b[0m';
/** Seven rows, then the cursor goes to the start of the prompt in row 5. */
const screen = (work: string, prompt = PROMPT, cursor = '\x1b[5;3H') =>
  ['• Ran npm run build', '', work, RULE, `${prompt}     `, RULE, '  example-model default · /tmp/example'].join('\r\n') + cursor;
const SCREENS: Record<string, string> = {
  starting: 'starting',
  resting: screen('  done.'),
  working: screen('• Working (2m 03s • esc to interrupt)'),
  halfdrawn: '• Ran npm run build\r\n\r\nhalf a line of output and nothing after it',
};
const STAND_IN = `#!/bin/sh
stty -echo -icanon
printf '\\033[?1049h'
last=
while :; do
  now=$(cat "$1/show" 2>/dev/null)
  if [ "$now" != "$last" ]; then last=$now; printf '\\033[2J\\033[H'; cat "$1/$last"; fi
  sleep 0.1
done
`;

const tmuxPath = detectTmuxPath();
const describeMaybe = tmuxPath ? describe : describe.skip;

describeMaybe('the watcher of quiet sessions reads a Codex screen in tmux', () => {
  let server: PrivateTmuxServer | undefined;
  let project: TempProject;
  let sm: SessionManager;
  const savedLocale = process.env.LC_ALL;

  beforeAll(() => {
    process.env.LC_ALL = 'en_US.UTF-8'; // tmux hands out the prompt sign only to a UTF-8 caller
    server = startPrivateTmuxServer(tmuxPath!, 'tests/integration/quiet-codex-session-watch.test.ts');
    project = createTempProject();
    sm = new SessionManager({
      tmuxPath: tmuxPath!, claudePath: '/usr/bin/false', projectDir: project.dir, projectName: 'quiet-watch',
      maxSessions: 3, protectedSessions: [], completionPatterns: [],
    }, project.state);
    for (const [name, text] of Object.entries(SCREENS)) fs.writeFileSync(path.join(project.dir, name), text);
    fs.writeFileSync(path.join(project.dir, 'stand-in.sh'), STAND_IN);
  });

  afterAll(() => {
    try {
      sm?.stopMonitoring();
      project?.cleanup();
    } finally {
      server?.stop();
      if (savedLocale === undefined) delete process.env.LC_ALL; else process.env.LC_ALL = savedLocale;
    }
  });

  async function start(name: string) {
    const show = async (which: string, sign: string) => {
      fs.writeFileSync(path.join(project.dir, 'show'), which);
      await waitFor(() => (sm.captureOutput(name, 40) ?? '').includes(sign), 20_000);
    };
    fs.writeFileSync(path.join(project.dir, 'show'), 'starting');
    execFileSync(tmuxPath!, ['new-session', '-d', '-s', name, '-x', String(WIDTH), '-y', '12',
      '/bin/sh', path.join(project.dir, 'stand-in.sh'), project.dir], { timeout: 20_000 });
    await show('starting', 'starting');

    let now = Date.now();
    const keys: string[] = [];
    const notices: string[] = [];
    const surface = {
      captureOutput: (s: string, lines?: number) => sm.captureOutput(s, lines),
      isSessionAlive: (s: string) => sm.isSessionAlive(s),
      sendKey: (s: string, key: string) => { keys.push(key); return sm.sendKey(s, key); },
      listRunningSessions: () => [{ tmuxSession: name, framework: 'codex-cli' as const }],
    };
    // The same reading the server hands in, with its own time limit.
    const codexScreen = { captureCodexFrame: (s: string) => sm.captureCodexComposerFrameAsync(s) };
    const sentinel = new ActiveWorkSilenceSentinel({
      ...buildActiveWorkSilenceDeps({
        tracker: new OutputActivityTracker(surface, () => now),
        sessions: surface,
        escalate: async (_name, text) => { notices.push(text); },
        captureFrame: (s) => sm.captureOutputAsync(s, 60),
        frameworkForSession: () => 'codex-cli',
        isCleanIdlePrompt: (frame) => IDLE_PROMPT_PATTERNS.some((p) => frame.includes(p)),
        ...codexScreen,
      }),
      now: () => now,
      setTimer: (fn) => { fn(); return 0 as unknown as ReturnType<typeof setTimeout>; },
      clearTimer: () => {},
    });
    const status = () => sentinel.listActive()[0]?.status;
    return {
      show, keys, notices, sentinel, status,
      later(minutes: number) { now += minutes * MIN; sentinel.tick(); },
      settles: (want: string) => waitFor(() => status() === want, 20_000),
    };
  }

  it('leaves a resting session alone, and reports it when it gets work and stops in the middle', async () => {
    const w = await start('quiet-codex-one');
    w.later(0);
    await w.show('resting', 'Ask Codex to do anything');
    w.later(1);
    w.later(31);
    await w.settles('resting');
    for (let i = 0; i < 3; i++) w.later(1);
    expect(w.status()).toBe('resting');
    expect(w.keys).toEqual([]);
    expect(w.notices).toEqual([]);

    await w.show('halfdrawn', 'half a line of output');
    w.later(1);
    expect(w.status()).toBeUndefined();
    w.later(31);
    await w.settles('escalated');
    expect(w.keys).toEqual(['Enter']);
    expect(w.notices).toHaveLength(1);
    expect(w.notices[0]).toMatch(/screen hasn't changed in 31 min/);
  }, 120_000);

  it('reports a turn that hangs with its working line on the screen, after the longer limit', async () => {
    const w = await start('quiet-codex-two');
    w.later(0);
    await w.show('working', 'esc to interrupt');
    w.later(1);
    w.later(31);
    await w.settles('suppressed-active');
    expect(w.notices).toEqual([]);
    w.later(91);
    await w.settles('escalated');
    expect(w.notices).toHaveLength(1);
    expect(w.notices[0]).toMatch(/same "working" screen/);
  }, 120_000);
});
