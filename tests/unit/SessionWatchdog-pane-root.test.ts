/**
 * SessionWatchdog pane-root detection. Antigravity's launch line `exec`s the
 * cask's `antigravity` binary as the tmux pane root; before this, only
 * `claude`/`codex` matched there and the child-process fallback finds nothing
 * under an exec'd root, so the watchdog never examined Antigravity sessions.
 * grok-build stays out until its machine-shared leader is protected.
 */
import { describe, it, expect } from 'vitest';
import { paneRootIsFrameworkProcess } from '../../src/monitoring/SessionWatchdog.js';
import { listProcessSignals } from '../../src/monitoring/frameworkProcessSignals.js';

const registry = listProcessSignals();
// Antigravity-shaped signal (the registered one ships with the Antigravity
// framework; this copy keeps the cases real on trees that predate it).
const agyShaped = {
  framework: 'antigravity-cli',
  binaryPattern: /(^|\/)(antigravity|agy)(\s|$)/,
  exclusionSubstrings: ['Antigravity.app', 'Antigravity Helper', 'antigravity mcp', 'agy mcp'],
  execsAsPaneRoot: true,
};
const signals = [...registry.filter((s) => s.framework !== 'antigravity-cli'), agyShaped];

describe('paneRootIsFrameworkProcess', () => {
  it('keeps the Claude Code and Codex bare-name, dash and path-tail matches', () => {
    for (const cmd of ['claude', '-claude', '/usr/local/bin/claude', 'codex', '-codex', '/opt/homebrew/bin/codex']) {
      expect(paneRootIsFrameworkProcess(cmd, signals), cmd).toBe(true);
    }
  });

  it('rejects shells, node, empty values and unrelated binaries', () => {
    for (const cmd of ['', '   ', '-zsh', '/bin/zsh', 'bash', 'node', '/usr/local/bin/node', 'tail', 'vim', '/usr/bin/python3']) {
      expect(paneRootIsFrameworkProcess(cmd, signals), cmd).toBe(false);
    }
  });

  it('finds an exec-launched Antigravity pane root (the cask binary the agy wrapper execs)', () => {
    expect(paneRootIsFrameworkProcess('/opt/homebrew/Caskroom/antigravity-cli/1.5.21,6662629461196800/antigravity', signals)).toBe(true);
    expect(paneRootIsFrameworkProcess('agy', signals)).toBe(true);
  });

  it('honours the Antigravity exclusions (the desktop app is not a session)', () => {
    expect(paneRootIsFrameworkProcess('/Applications/Antigravity.app/Contents/MacOS/Antigravity', signals)).toBe(false);
    expect(paneRootIsFrameworkProcess('/Applications/Antigravity.app/Contents/Resources/antigravity', signals)).toBe(false);
  });

  it('leaves grok-build out until its shared leader is protected', () => {
    expect(paneRootIsFrameworkProcess('/Users/x/.grok/bin/grok', registry)).toBe(false);
    expect(paneRootIsFrameworkProcess('grok', registry)).toBe(false);
  });

  it('matches a pattern only when the signal sets execsAsPaneRoot', () => {
    const base = { framework: 'x-cli', binaryPattern: /(^|\/)xbin(\s|$)/, exclusionSubstrings: ['XApp.app'] };
    expect(paneRootIsFrameworkProcess('/usr/local/bin/xbin', [base])).toBe(false);
    expect(paneRootIsFrameworkProcess('/usr/local/bin/xbin', [{ ...base, execsAsPaneRoot: false }])).toBe(false);
    expect(paneRootIsFrameworkProcess('/usr/local/bin/xbin', [{ ...base, execsAsPaneRoot: true }])).toBe(true);
    expect(paneRootIsFrameworkProcess('/Applications/XApp.app/xbin', [{ ...base, execsAsPaneRoot: true }])).toBe(false);
  });

  it('no signal in the shipped registry other than Antigravity opts in yet', () => {
    const optedIn = registry.filter((s) => (s as { execsAsPaneRoot?: boolean }).execsAsPaneRoot === true).map((s) => s.framework);
    expect(optedIn.filter((f) => f !== 'antigravity-cli')).toEqual([]);
  });

  // Shows as skipped on a tree that predates the Antigravity framework; the shaped cases above cover the logic.
  it.skipIf(!registry.some((s) => s.framework === 'antigravity-cli'))('the registered Antigravity signal opts in and matches the cask binary', () => {
    expect(paneRootIsFrameworkProcess('/opt/homebrew/Caskroom/antigravity-cli/1.5.21,6662629461196800/antigravity', registry)).toBe(true);
  });
});
