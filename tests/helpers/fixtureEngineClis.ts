/**
 * Routes every engine CLI (and the macOS `security` tool) that a server started by a test could
 * launch to a stand-in, however the code looks it up: by bare name on PATH, at a known place under
 * HOME, or through an adapter's path variable. A private HOME alone does not do this: a signed-in
 * CLI can read the login keychain whatever HOME says.
 *
 * It also gives the server its own tmux server. Panes inherit the environment of the tmux server
 * they run in, so on the machine's default server they would get that server's PATH, not this one.
 */
import fs from 'node:fs';
import path from 'node:path';

const NAMES = ['claude', 'codex', 'gemini', 'pi', 'grok', 'security'] as const;
/** Checked by the server's binary detection before any system location. */
const HOME_PLACES: ReadonlyArray<readonly [string, string]> = [
  ['claude', '.claude/local/claude'], ['codex', '.codex/bin/codex'],
  ['gemini', '.gemini/bin/gemini'], ['grok', '.grok/bin/grok'],
];

export interface FixtureEngineClis {
  binDir: string;
  /** The stand-in for one CLI, as PATH resolves it. */
  standIn: (name: (typeof NAMES)[number]) => string;
  /** Private tmux folder, outside `root`. The test removes it once the server and its panes ended. */
  tmuxDir: string;
  /**
   * Its socket. Name it with `-S` when ending the server: tmux given only TMUX_TMPDIR may fall back
   * to the machine's own server when that folder is gone, and ending that one ends every session.
   */
  tmuxSocket: string;
}

/** Changes `env` in place. `env.HOME` must already be a folder the test owns, inside `root`. */
export function routeEngineClisToFixtures(env: NodeJS.ProcessEnv, root: string): FixtureEngineClis {
  const home = env.HOME;
  if (!home || !path.resolve(home).startsWith(path.resolve(root) + path.sep)) {
    throw new Error('routeEngineClisToFixtures: HOME must be a private folder inside the fixture root');
  }
  const binDir = path.join(root, 'standin-bin');
  const write = (file: string): void => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Answers nothing and does nothing: a failed start is what a machine without the CLI shows.
    fs.writeFileSync(file, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  };
  for (const name of NAMES) write(path.join(binDir, name));
  for (const [, place] of HOME_PLACES) write(path.join(home, place));
  const standIn = (name: (typeof NAMES)[number]): string => path.join(binDir, name);

  env.PATH = [binDir, env.PATH ?? '/usr/bin:/bin'].join(path.delimiter);
  env.CLAUDE_PATH = standIn('claude');
  env.CODEX_PATH = standIn('codex');
  env.GEMINI_PATH = standIn('gemini');
  env.PI_CLI_PATH = standIn('pi');
  env.GROK_BUILD_PATH = standIn('grok');
  // Short on purpose: a unix socket path is limited to about 100 characters.
  const tmuxDir = fs.mkdtempSync('/tmp/ie-');
  env.TMUX_TMPDIR = tmuxDir;
  delete env.TMUX; // it would win over TMUX_TMPDIR
  const tmuxSocket = path.join(tmuxDir, `tmux-${process.getuid!()}`, 'default');
  return { binDir, standIn, tmuxDir, tmuxSocket };
}
