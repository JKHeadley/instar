/**
 * No paid API use: a process instar starts never inherits ANTHROPIC_API_KEY from the tmux server's
 * global environment (15 Dec 2026, one machine's tmux carried a whole development .env, and the agent
 * server plus a Claude sign-in session it started inherited the paid key). Each launch and spawn below
 * either blanks the key with tmux `-e` or sets it from the agent's own config, never from inheritance.
 * Source-pattern checks, matching the convention of server-supervisor-preflight.test.ts, because each
 * argv is built inline at its call site.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { METERED_ANTHROPIC_KEY, meteredKeyTmuxArgs } from '../../src/core/meteredAnthropicKey.js';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('the blanking flags', () => {
  it('blank exactly the paid key, with an empty value tmux sets for the new session', () => {
    expect(METERED_ANTHROPIC_KEY).toBe('ANTHROPIC_API_KEY');
    expect(meteredKeyTmuxArgs()).toEqual(['-e', 'ANTHROPIC_API_KEY=']);
  });

  it('return a fresh array each time, so one call site cannot change another', () => {
    const a = meteredKeyTmuxArgs();
    a.push('x');
    expect(meteredKeyTmuxArgs()).toEqual(['-e', 'ANTHROPIC_API_KEY=']);
  });
});

describe('the server launches blank the key', () => {
  it('the lifeline respawn passes the flags inside its new-session argv', () => {
    const src = read('src/lifeline/ServerSupervisor.ts');
    expect(src).toMatch(/'new-session', '-d',[^\]]+?\.\.\.meteredKeyTmuxArgs\(\),\s*`bash`, '-c', nodeCmd,\s*\], \{ stdio: 'ignore' \}/);
  });

  it('instar server start passes them before the server command', () => {
    expect(read('src/commands/server.ts')).toContain("['new-session', '-d', '-s', serverSessionName, '-c', projectDir, ...meteredKeyTmuxArgs(), nodeCmd]");
  });
});

describe('the Claude sign-in and doctor sessions blank the key', () => {
  const server = read('src/commands/server.ts');

  it('the /login pane', () => {
    expect(server).toContain("['new-session', '-d', '-s', loginSession, ...meteredKeyTmuxArgs(), ...paidSessionKeyTmuxArgs(), loginCmd]");
  });

  it('the subscription enroll pane', () => {
    expect(server).toContain("['new-session', '-d', '-s', session, ...meteredKeyTmuxArgs(), ...paidSessionKeyTmuxArgs(), cmd]");
  });

  it('the lifeline crash doctor, which signs in through its auth file instead', () => {
    const lifeline = read('src/lifeline/TelegramLifeline.ts');
    expect(lifeline).not.toContain('Do NOT blank ANTHROPIC_API_KEY');
    const argv = lifeline.slice(lifeline.indexOf("const tmuxArgs = [\n      'new-session', '-d',"));
    expect(argv.slice(0, argv.indexOf('];'))).toContain("'-e', 'ANTHROPIC_API_KEY=',");
  });
});

describe('the opt-in Claude adapters: the key comes from config or is blanked, both ways', () => {
  for (const [rel, setKey, blank] of [
    ['src/providers/adapters/anthropic-interactive-pool/pool.ts', "pushEnv('ANTHROPIC_API_KEY', this.config.credential);", "pushEnv('ANTHROPIC_API_KEY', '');"],
    ['src/providers/adapters/anthropic-headless/transport/agenticSessionHeadless.ts', "sessionEnv.push(['ANTHROPIC_API_KEY', this.config.credential]);", "sessionEnv.push(['ANTHROPIC_API_KEY', '']);"],
  ] as const) {
    it(`${path.basename(rel)}: a configured key is passed, and with no configured key it is blanked`, () => {
      const src = read(rel);
      const branch = src.slice(src.indexOf('if (this.config.credential) {'));
      // The configured API key is still passed (the explicit opt-in) ...
      expect(branch).toContain(setKey);
      // ... an OAuth token blanks the paid key ...
      expect(branch.slice(0, branch.indexOf('} else {'))).toContain(blank);
      // ... and with no configured credential the paid key is blanked, not inherited.
      const noCredential = branch.slice(branch.indexOf('    } else {\n'));
      expect(noCredential.slice(0, noCredential.indexOf('\n    }\n'))).toContain(blank);
    });
  }
});
