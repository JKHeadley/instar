/**
 * SessionManager live-tool-shell detection (reaper idle-coordinator fix).
 *
 * Fixture is the real `ps -eo pid,ppid,command` shape of a coordinating session
 * captured 2026-09-28: the pane process IS claude (no wrapper shell), its
 * `run_in_background` watch loops are `/bin/zsh -c source <config-home>/shell-
 * snapshots/…` direct children, each with a `sleep 60` child, alongside the
 * resident MCP servers.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HEADER = '  PID  PPID COMMAND';
const CLAUDE = '49248  1194 /usr/local/bin/claude --dangerously-skip-permissions --resume c779 --model opus';
const MCP = [
  '49330 49248 node /x/node_modules/instar/dist/threadline/mcp-stdio-entry.js --state-dir /x/.instar',
  '49328 49248 npm exec @playwright/mcp@latest',
  '49626 49328 node /y/.bin/playwright-mcp',
];
const SHELL = "64338 49248 /bin/zsh -c source /Users/u/.claude-followme-x/shell-snapshots/snapshot-zsh-1790619212445-ue14tc.sh 2>/dev/null || true && eval 'until gh pr checks 1 ; do sleep 60; done'";
const SLEEP = '71573 64338 sleep 60';

const ps = (...lines: string[]): string => [HEADER, ...lines].join('\n');
// computeHasActiveProcesses is private; exercised directly (pure, no fork).
const hasActive = (panePid: string, out: string): boolean =>
  (SessionManager.prototype as unknown as { computeHasActiveProcesses(p: string, o: string): boolean })
    .computeHasActiveProcesses.call({}, panePid, out);

describe('SessionManager.computeHasLiveToolShell', () => {
  it('true when a background tool shell is running under the pane', () => {
    expect(SessionManager.computeHasLiveToolShell('49248', ps(CLAUDE, ...MCP, SHELL, SLEEP))).toBe(true);
  });

  it('false when only the resident MCP servers are alive (a genuinely idle session)', () => {
    expect(SessionManager.computeHasLiveToolShell('49248', ps(CLAUDE, ...MCP))).toBe(false);
  });

  it('ignores tool shells belonging to a DIFFERENT pane', () => {
    const other = SHELL.replace('64338 49248', '64338 55555');
    expect(SessionManager.computeHasLiveToolShell('49248', ps(CLAUDE, ...MCP, other))).toBe(false);
  });
});

describe('SessionManager.computeHasActiveProcesses — a tool shell is not the Claude main process', () => {
  it('a direct-child tool shell counts as active even between its children (no sleep running)', () => {
    // Its command contains "claude" (the config-home path) — it used to be
    // mistaken for the main process and filtered out.
    expect(hasActive('49248', ps(CLAUDE, ...MCP, SHELL))).toBe(true);
  });

  it('still false for claude + resident MCP servers only', () => {
    expect(hasActive('49248', ps(CLAUDE, ...MCP))).toBe(false);
  });

  it('still filters the claude main process when the pane is a wrapper shell', () => {
    const wrapped = ps('100 1 -zsh', '101 100 /usr/local/bin/claude --resume abc');
    expect(hasActive('100', wrapped)).toBe(false);
  });
});

describe('SessionManager.computeHasActiveProcesses — a tool shell wins over the baseline exclusion', () => {
  // The shell's command text is the agent's own command line; a watch that
  // mentions a baseline name (`caffeinate`, `mcp-stdio-entry`) used to be
  // discarded as baseline noise, so the session read as idle between children.
  const CAFFEINATED = "64339 49248 /bin/zsh -c source /Users/u/.claude-followme-x/shell-snapshots/snapshot-zsh-1790619212445-ue14tc.sh 2>/dev/null || true && eval 'caffeinate -i sh -c \"until gh pr checks 1; do sleep 60; done\"'";
  const MCP_NAMED = "64340 49248 /bin/zsh -c source /Users/u/.claude-followme-x/shell-snapshots/snapshot-zsh-1790619212445-ue14tc.sh 2>/dev/null || true && eval 'tail -f /x/logs/mcp-stdio-entry.log'";

  it('a tool shell whose command mentions caffeinate counts as active (and as a live tool shell)', () => {
    expect(hasActive('49248', ps(CLAUDE, ...MCP, CAFFEINATED))).toBe(true);
    expect(SessionManager.computeHasLiveToolShell('49248', ps(CLAUDE, ...MCP, CAFFEINATED))).toBe(true);
  });

  it('a tool shell whose command mentions mcp-stdio-entry counts as active', () => {
    expect(hasActive('49248', ps(CLAUDE, ...MCP, MCP_NAMED))).toBe(true);
  });

  it('negative neighbor: resident MCP servers and a bare caffeinate (no tool shell) stay baseline', () => {
    expect(hasActive('49248', ps(CLAUDE, ...MCP, '49400 49248 caffeinate -i -w 49248'))).toBe(false);
  });
});

describe('SessionManager.hasLiveToolShell — an uninspectable tree THROWS (unknown, never "observed")', () => {
  it('requires a confirmed pane process for the fold check', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-shell-probe-'));
    const tmuxPath = path.join(dir, 'tmux');
    fs.writeFileSync(tmuxPath, '#!/bin/sh\nprintf "0\\n"\n', { mode: 0o755 });
    const manager = new SessionManager({
      tmuxPath, claudePath: '/usr/local/bin/claude', projectDir: dir,
      maxSessions: 1, protectedSessions: [], completionPatterns: [],
    }, new StateManager(dir));
    try {
      expect(manager.hasLiveToolShell('fixture')).toBe(false);
      expect(() => manager.hasLiveToolShell('fixture', true)).toThrow('Could not identify');
    } finally {
      manager.stopMonitoring();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test: remove pane fixtures' });
    }
  });

  it('throws when tmux cannot be queried', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-shell-probe-'));
    try {
      const sm = new SessionManager({
        tmuxPath: '/usr/bin/false', claudePath: '/usr/local/bin/claude', projectDir: dir,
        maxSessions: 1, protectedSessions: [], completionPatterns: [],
      }, new StateManager(dir));
      expect(() => sm.hasLiveToolShell('no-such-session')).toThrow();
      sm.stopMonitoring();
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/SessionManager-live-tool-shell.test.ts' });
    }
  });
});
