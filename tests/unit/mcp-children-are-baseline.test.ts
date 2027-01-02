/**
 * mcp-children-are-baseline — an MCP server a session launched from its
 * .mcp.json is resident noise, whatever its binary is called.
 *
 * REGRESSION (sagemind/Luna, 2026-10-22): every Luna conversation runs the
 * Google Workspace MCP as `…/uv/tools/workspace-mcp/bin/python3
 * …/.local/bin/workspace-mcp --tool-tier complete`. None of the baseline
 * patterns matched it (no "server" word, not playwright, not the threadline
 * entry), so computeHasActiveProcesses reported every one of her sessions as
 * doing work forever. The idle clock never started, the idle-zombie kill never
 * fired, and idle conversations piled up until the 20-session cap refused new
 * ones. The fix recognises the MCP server by the `mcp` token in its command,
 * which every MCP binary carries by convention.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SessionManager } from '../../src/core/SessionManager.js';
import {
  BASELINE_PROCESS_PATTERNS,
  FRAMEWORK_RESIDENT_HELPER_PATTERNS,
  MCP_STACK_ROOT_PATTERNS,
  isMcpLauncherShell,
  isToolShellCommand,
} from '../../src/core/baselineProcessPatterns.js';
import { drainProcessShape } from '../../src/core/standDownDrain.js';

const HEADER = '  PID  PPID COMMAND';
// Luna's pane: tmux runs claude directly, so the pane pid IS the claude process.
const CLAUDE = '83924  5021 /opt/homebrew/bin/claude --dangerously-skip-permissions --resume 2f1a --model claude-opus-5';
const THREADLINE = '85668 83924 node /Users/justin/.instar/agents/sagemind/.instar/shadow-install/node_modules/instar/dist/threadline/mcp-stdio-entry.js --state-dir /Users/justin/.instar/agents/sagemind/.instar --agent-name sagemind';
const WORKSPACE_MCP = '85669 83924 /Users/justin/.local/share/uv/tools/workspace-mcp/bin/python3 /Users/justin/.local/bin/workspace-mcp --tool-tier complete';
const PLAUD_MCP = '85670 83924 node /opt/homebrew/lib/node_modules/npm/bin/npx-cli.js -y @plaud-ai/mcp@latest';
const TOOL_SHELL = "85700 83924 /bin/zsh -c source /Users/justin/.claude-followme-sagemind-justin/shell-snapshots/snapshot-zsh-1792700000000-abc123.sh 2>/dev/null || true && eval 'vitest run tests/unit/mcp-stdio.test.ts'";
// A Codex pane: no snapshot token anywhere; a tool call is a plain `zsh -lc`.
const CODEX = '70298  5021 /opt/homebrew/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex resume 2f1a --model gpt-5.6-sol -c mcp_servers.threadline.command="node"';
const CODEX_THREADLINE = '72860 70298 node /Users/justin/.instar/agents/sagemind/.instar/shadow-install/node_modules/instar/dist/threadline/mcp-stdio-entry.js --state-dir /Users/justin/.instar/agents/sagemind/.instar --agent-name sagemind';
const CODEX_SHELL_MCP = "72900 70298 /bin/zsh -lc 'npx vitest run tests/unit/mcp-stdio.test.ts'";
const CODEX_SHELL_GREP = '72901 70298 /bin/zsh -lc grep -rn mcp src/';
// Codex's resident helper: started beside the Codex process and alive for the whole
// session, including while the prompt sits empty.
const CODEX_MODE_HOST = '72861 70298 /opt/homebrew/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex-code-mode-host --listen /tmp/codex-code-mode-host-0.sock';
const PYTHON_WORK = '85710 83924 python3 /Users/justin/Projects/train.py --epochs 3';

const ps = (...lines: string[]): string => [HEADER, ...lines].join('\n');
const hasActive = (panePid: string, out: string): boolean =>
  (SessionManager.prototype as unknown as { computeHasActiveProcesses(p: string, o: string): boolean })
    .computeHasActiveProcesses.call({}, panePid, out);

describe('baseline process patterns — MCP servers by the mcp token', () => {
  it("matches Luna's Google Workspace MCP command (no 'server' word anywhere in it)", () => {
    expect(BASELINE_PROCESS_PATTERNS.some((p) => p.test(WORKSPACE_MCP))).toBe(true);
    expect(MCP_STACK_ROOT_PATTERNS.some((p) => p.test(WORKSPACE_MCP))).toBe(true);
  });

  it('matches an npx-launched scoped MCP package (@plaud-ai/mcp@latest)', () => {
    expect(BASELINE_PROCESS_PATTERNS.some((p) => p.test(PLAUD_MCP))).toBe(true);
  });

  it('does not match ordinary work just because it is Python or node', () => {
    expect(BASELINE_PROCESS_PATTERNS.some((p) => p.test(PYTHON_WORK))).toBe(false);
  });
});

describe('SessionManager.computeHasActiveProcesses — a conversation whose only children are MCP servers is idle', () => {
  it("REGRESSION: Luna's tree (claude → threadline MCP + workspace-mcp) is NOT active", () => {
    expect(hasActive('83924', ps(CLAUDE, THREADLINE, WORKSPACE_MCP))).toBe(false);
  });

  it('still idle with the npx-launched MCP alongside', () => {
    expect(hasActive('83924', ps(CLAUDE, THREADLINE, WORKSPACE_MCP, PLAUD_MCP))).toBe(false);
  });

  it("a tool shell whose command merely mentions 'mcp' is still work (the shell rule wins)", () => {
    expect(hasActive('83924', ps(CLAUDE, THREADLINE, WORKSPACE_MCP, TOOL_SHELL))).toBe(true);
  });

  it('a non-MCP child (a script the session launched) is still work', () => {
    expect(hasActive('83924', ps(CLAUDE, THREADLINE, WORKSPACE_MCP, PYTHON_WORK))).toBe(true);
  });
});

describe('a child that has exited is not work', () => {
  it.each(['72950 70298 [powershell.exe] <defunct>', '72950 70298 <defunct>'])('idle Codex pane with %s', (row) => {
    expect(hasActive('70298', ps(CODEX, CODEX_THREADLINE, row))).toBe(false);
    expect(hasActive('70298', ps(CODEX, CODEX_THREADLINE, row, CODEX_SHELL_GREP))).toBe(true);
  });

  it('the same program still running, or a command that only names the word, is work', () => {
    expect(hasActive('70298', ps(CODEX, '72950 70298 powershell.exe -File build.ps1'))).toBe(true);
    expect(hasActive('70298', ps(CODEX, '72950 70298 grep -c <defunct>'))).toBe(true);
  });
});

describe('a Codex tool shell is work even when its text mentions mcp (second-pass review finding)', () => {
  it("recognises both frameworks' tool shells and not the MCP servers", () => {
    expect(isToolShellCommand(TOOL_SHELL)).toBe(true);
    expect(isToolShellCommand(CODEX_SHELL_MCP)).toBe(true);
    expect(isToolShellCommand(CODEX_SHELL_GREP)).toBe(true);
    expect(isToolShellCommand(WORKSPACE_MCP)).toBe(false);
    expect(isToolShellCommand(THREADLINE)).toBe(false);
    expect(isToolShellCommand(PYTHON_WORK)).toBe(false);
  });

  it('computeHasActiveProcesses: a Codex pane running `vitest … mcp-stdio.test.ts` is active', () => {
    expect(hasActive('70298', ps(CODEX, CODEX_THREADLINE, CODEX_SHELL_MCP))).toBe(true);
    expect(hasActive('70298', ps(CODEX, CODEX_THREADLINE, CODEX_SHELL_GREP))).toBe(true);
  });

  it('computeHasActiveProcesses: a Codex pane with only its MCP child is idle', () => {
    expect(hasActive('70298', ps(CODEX, CODEX_THREADLINE))).toBe(false);
  });

  it('drainProcessShape: a tool shell mentioning mcp is work, never an MCP root', () => {
    // pane shell 100 → claude 200 → MCP servers + a tool shell whose text says mcp
    const rows = (...extra: string[]) => [
      '  200   100 /opt/homebrew/bin/claude --resume 2f1a --model claude-opus-5',
      THREADLINE.replace('85668 83924', '  300   200'),
      WORKSPACE_MCP.replace('85669 83924', '  301   200'),
      ...extra,
    ];
    expect(drainProcessShape('100', ps(...rows()))).toEqual({ working: false });
    expect(drainProcessShape('100', ps(...rows(TOOL_SHELL.replace('85700 83924', '  400   200'))))).toEqual({ working: true });
    expect(drainProcessShape('100', ps(...rows(CODEX_SHELL_GREP.replace('72901 70298', '  401   200'))))).toEqual({ working: true });
    // a vitest worker under that shell is work too (it would otherwise read as under an MCP root)
    expect(drainProcessShape('100', ps(...rows(
      CODEX_SHELL_MCP.replace('72900 70298', '  402   200'),
      '  403   402 node /x/node_modules/vitest/dist/worker.js',
    )))).toEqual({ working: true });
  });
});

describe('a shell under an MCP root is its launcher, not work (Mama PC, Linux, 2026-11-04)', () => {
  // The real tree: on Linux `npm exec` starts the server through `sh -c playwright-mcp`.
  const PANE = '3554423';
  const LINUX = [
    HEADER,
    '3554423 694 /home/echo/.instar/state/claude-bin/2.1.310/claude --dangerously-skip-permissions --resume 0a37',
    '3554602 3554423 npm exec @playwright/mcp@latest',
    '3554603 3554423 node /home/echo/.instar/shadow-install/node_modules/instar/dist/threadline/mcp-stdio-entry.js --state-dir /home/echo',
    '3554672 3554602 sh -c playwright-mcp',
    '3554673 3554672 node /home/echo/.npm/_npx/9833c18b2d85bc59/node_modules/.bin/playwright-mcp',
  ];
  const active = (rows: string[]) => (SessionManager.prototype as unknown as { computeHasActiveProcesses(p: string, o: string): boolean })
    .computeHasActiveProcesses.call({}, PANE, rows.join('\n'));

  it('computeHasActiveProcesses: the Linux launcher shell is idle', () => {
    expect(active(LINUX)).toBe(false);
  });
  it('drainProcessShape: the Linux launcher shell is idle', () => {
    expect(drainProcessShape(PANE, LINUX.join('\n'))).toEqual({ working: false });
  });
  it('the same shell with no MCP root above it is still work', () => {
    const rows = [HEADER, LINUX[1], '3554672 3554423 sh -c playwright-mcp'];
    expect(active(rows)).toBe(true);
    expect(drainProcessShape(PANE, rows.join('\n'))).toEqual({ working: true });
  });
  it("the agent's own shell beside the MCP stack is still work", () => {
    const rows = [...LINUX, '3560000 3554423 /bin/bash -c source /home/echo/.claude/shell-snapshots/snapshot-bash-1.sh && eval vitest'];
    expect(active(rows)).toBe(true);
    expect(drainProcessShape(PANE, rows.join('\n'))).toEqual({ working: true });
  });
  it('a browser under the MCP stays as each check had it: active here, resident for the drain', () => {
    const rows = [...LINUX, '3554700 3554673 /opt/chrome/chrome --headless'];
    expect(active(rows)).toBe(true);
    expect(drainProcessShape(PANE, rows.join('\n'))).toEqual({ working: false });
  });
  it('second-pass review: a framework started with --mcp-config hides nothing below it', () => {
    const rows = [
      HEADER, '3554423 694 zsh',
      '3554500 3554423 claude --dangerously-skip-permissions --mcp-config /tmp/config.json',
      '3560000 3554500 /bin/bash -c source /home/echo/.claude/shell-snapshots/snapshot-bash-1.sh && eval while true; do :; done',
    ];
    expect(active(rows)).toBe(true);
    expect(drainProcessShape(PANE, rows.join('\n'))).toEqual({ working: true });
  });
  it('second-pass review: a command-running MCP keeps its shells as work', () => {
    const rows = [...LINUX, '3554800 3554673 sh -c while true; do :; done'];
    expect(active(rows)).toBe(true);
    expect(drainProcessShape(PANE, rows.join('\n'))).toEqual({ working: true });
  });
  it.each([
    ['sh -c playwright-mcp', 'npm exec @playwright/mcp@latest', true],
    ['/bin/sh -c playwright-mcp --headless', 'npm exec @playwright/mcp@latest', true],
    ['sh -c playwright-mcp', 'claude --mcp-config /tmp/c.json', false],
    ['sh -c playwright-mcp', undefined, false],
    ['sh -c playwright-mcp && rm -rf build', 'npm exec @playwright/mcp@latest', false],
    ['sh -c vitest run mcp.test.ts', 'npm exec @playwright/mcp@latest', false],
    ['zsh -lc playwright-mcp', 'npm exec @playwright/mcp@latest', false],
    ['sh -c mcp=1 read value', 'npm exec mcp=1 read value', false],
  ])('isMcpLauncherShell(%s, %s) is %s', (cmd, parent, want) => {
    expect(isMcpLauncherShell(cmd, parent)).toBe(want);
  });
});

describe("Codex's resident code-mode host: idle for the swap work gate only", () => {
  // The swap gate's reading (FRAMEWORK_RESIDENT_HELPER_PATTERNS passed as extra baseline).
  const swapActive = (panePid: string, out: string): boolean =>
    (SessionManager.prototype as unknown as {
      computeHasActiveProcesses(p: string, o: string, extra?: readonly RegExp[]): boolean;
    }).computeHasActiveProcesses.call({}, panePid, out, FRAMEWORK_RESIDENT_HELPER_PATTERNS);
  const MODE_HOST_CHILD = '72950 72861 node /tmp/some-script.js --run';

  it('the helper is in no shared baseline list and is not an MCP root', () => {
    expect(FRAMEWORK_RESIDENT_HELPER_PATTERNS.some((p) => p.test(CODEX_MODE_HOST))).toBe(true);
    expect(BASELINE_PROCESS_PATTERNS.some((p) => p.test(CODEX_MODE_HOST))).toBe(false);
    expect(MCP_STACK_ROOT_PATTERNS.some((p) => p.test(CODEX_MODE_HOST))).toBe(false);
    expect(isToolShellCommand(CODEX_MODE_HOST)).toBe(false);
  });

  it('swap gate: an idle Codex tree (threadline MCP + mode host only) reads idle', () => {
    expect(swapActive('70298', ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST))).toBe(false);
  });

  it('swap gate: the mode host plus a `zsh -lc` tool shell reads working', () => {
    expect(swapActive('70298', ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST, CODEX_SHELL_GREP))).toBe(true);
    expect(swapActive('70298', ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST, CODEX_SHELL_MCP))).toBe(true);
  });

  it('swap gate: a non-baseline process started under the mode host still reads working', () => {
    expect(swapActive('70298', ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST, MODE_HOST_CHILD))).toBe(true);
  });

  it('kill-side readers are unchanged: with no extra baseline the same idle tree still reads working', () => {
    // hasActiveProcesses / hasActiveProcessesAsync (reap guard, wake reaper, update
    // gate, recovery veto, idle-zombie gate) call computeHasActiveProcesses with no
    // third argument.
    expect(hasActive('70298', ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST))).toBe(true);
  });

  it('drainProcessShape is unchanged: the mode host still reads working for the stand-down drain', () => {
    expect(drainProcessShape('70298', ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST))).toEqual({ working: true });
  });

  describe('checkSessionWorkState: only the residentHelpersIdle caller sees idle', () => {
    // A stand-in `this` for the async probe: tmux answers with an empty Codex
    // composer pane and the pane pid; ps answers with the idle Codex tree. No real
    // tmux or ps runs.
    const fakeManager = (psText: string) => ({
      tmuxExecCoalesced: async (op: string) =>
        op === 'list-panes'
          ? { state: 'success' as const, stdout: '70298\n' }
          : { state: 'success' as const, stdout: '›\n\n  gpt-5.6-sol · 100% context left\n' },
      getPsSnapshotShared: async () => psText,
      computeHasActiveProcesses: (SessionManager.prototype as unknown as {
        computeHasActiveProcesses: (...a: unknown[]) => boolean;
      }).computeHasActiveProcesses,
    });
    const check = (self: unknown, opts?: { residentHelpersIdle?: boolean }) =>
      (SessionManager.prototype.checkSessionWorkState as (
        this: unknown, t: string, o?: { residentHelpersIdle?: boolean },
      ) => Promise<string>).call(self, 'codex-idle-session', opts);
    const IDLE_TREE = ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST);

    it('with residentHelpersIdle (the swap gate) an idle Codex session reads idle', async () => {
      expect(await check(fakeManager(IDLE_TREE), { residentHelpersIdle: true })).toBe('idle');
    });

    it('without it (every other caller) the same session still reads working', async () => {
      expect(await check(fakeManager(IDLE_TREE))).toBe('working');
    });

    it('with residentHelpersIdle a running tool shell still reads working', async () => {
      const busy = ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST, CODEX_SHELL_GREP);
      expect(await check(fakeManager(busy), { residentHelpersIdle: true })).toBe('working');
    });
  });

  describe('checkSessionWorkState: Claude background tasks at an idle prompt (ownBackgroundIdle)', () => {
    // A Claude session at its prompt that left a background Bash task and a
    // monitor running. Claude runs foreground AND background Bash the same way
    // (a snapshot tool shell), so only the footer tells them apart: a
    // foreground call always shows the working footer.
    const IDLE_FOOTER = '> \n  done 12:22 PM · 1 monitor still running · 2 background tasks\n';
    const WORKING_FOOTER = '✻ Running… (12s · esc to interrupt)\n';
    const BG_SHELL = "85710 83924 /bin/zsh -c source /Users/justin/.claude-followme-sagemind-justin/shell-snapshots/snapshot-zsh-1792700000000-abc123.sh 2>/dev/null || true && eval 'while true; do sleep 20; done'";
    const BG_SLEEP = '85711 85710 sleep 20';
    const STRAY = '85720 83924 python3 -m http.server 8080';
    const fakeManager = (psText: string, pane: string | null) => ({
      tmuxExecCoalesced: async (op: string) =>
        op === 'list-panes'
          ? { state: 'success' as const, stdout: '83924\n' }
          : pane === null ? { state: 'error' as const, stdout: '' } : { state: 'success' as const, stdout: pane },
      getPsSnapshotShared: async () => psText,
      computeHasActiveProcesses: (SessionManager.prototype as unknown as {
        computeHasActiveProcesses: (...a: unknown[]) => boolean;
      }).computeHasActiveProcesses,
    });
    type Opts = { residentHelpersIdle?: boolean; ownBackgroundIdle?: boolean; report?: { ownBackgroundEnded?: boolean } };
    const check = (self: unknown, opts?: Opts) =>
      (SessionManager.prototype.checkSessionWorkState as (
        this: unknown, t: string, o?: Opts,
      ) => Promise<string>).call(self, 'claude-idle-session', opts);
    const SWAP: Opts = { residentHelpersIdle: true, ownBackgroundIdle: true };
    const tree = (...rows: string[]) => ps(CLAUDE, THREADLINE, ...rows);

    it('with the swap flags, an idle prompt with a background shell and its child reads idle', async () => {
      expect(await check(fakeManager(tree(BG_SHELL, BG_SLEEP), IDLE_FOOTER), SWAP)).toBe('idle');
    });

    it('reports when setting the background shells aside is what made it idle', async () => {
      const report: { ownBackgroundEnded?: boolean } = {};
      expect(await check(fakeManager(tree(BG_SHELL, BG_SLEEP), IDLE_FOOTER), { ...SWAP, report })).toBe('idle');
      expect(report.ownBackgroundEnded).toBe(true);
      const none: { ownBackgroundEnded?: boolean } = {};
      expect(await check(fakeManager(tree(), IDLE_FOOTER), { ...SWAP, report: none })).toBe('idle');
      expect(none.ownBackgroundEnded).toBeUndefined();
    });

    // Claude Code's git file watcher as `ps` showed it on 20 Dec 2026 (config flags cut):
    // the wrapper, the git daemon and the stopper copy of the same shell.
    const GIT = "/opt/homebrew/bin/git -c protocol.ext.allow=never -c core.alternateRefsCommand=f() { git --git-dir=\"$1\" for-each-ref --format='%(objectname)'; }; f -c core.fsmonitor= fsmonitor--daemon run";
    const WRAPPER = `/bin/sh -c exec 3<&0; "$@" & watcher=$!; (read -r _ <&3; kill 0) & stopper=$!; wait $watcher; kill $stopper sh ${GIT}`;
    const WATCHER = [`86001 83924 ${WRAPPER}`, `86002 86001 ${GIT}`, `86003 86001 ${WRAPPER}`];

    it("Claude's git file watchers do not make an idle session busy, and are not reported as ended background work", async () => {
      const report: { ownBackgroundEnded?: boolean } = {};
      expect(await check(fakeManager(tree(...WATCHER), IDLE_FOOTER), { ...SWAP, report })).toBe('idle');
      expect(report.ownBackgroundEnded).toBeUndefined();
      expect(await check(fakeManager(tree(...WATCHER, BG_SHELL, BG_SLEEP), IDLE_FOOTER), { ...SWAP, report })).toBe('idle');
      expect(report.ownBackgroundEnded).toBe(true);
    });

    it('every reader treats the file watcher as idle: other callers, the reaper busy check and the stand-down drain', async () => {
      expect(await check(fakeManager(tree(...WATCHER), IDLE_FOOTER))).toBe('idle');
      expect(hasActive('83924', tree(...WATCHER))).toBe(false);
      expect(drainProcessShape('83924', tree(...WATCHER))).toEqual({ working: false });
    });

    it.each([
      ['a stray child beside the watcher', [...WATCHER, STRAY]],
      ['a git command that is not the watcher', [`86001 83924 ${WRAPPER.replace('fsmonitor--daemon run', 'fetch origin')}`]],
      ['a shell that only mentions the watcher', ['86001 83924 /bin/sh -c grep -rn x src && git fsmonitor--daemon run']],
      ['the watcher shape with another command after it', [`86001 83924 ${WRAPPER} && npm test`]],
      ['a command inserted before the wait', [`86001 83924 ${WRAPPER.replace('wait $watcher', 'npm test; wait $watcher')}`, WATCHER[1]]],
      ['a command inserted before git', [`86001 83924 ${WRAPPER.replace(' sh /opt', ' sh npm test /opt')}`, WATCHER[1]]],
      ['a command inserted among the git options', [`86001 83924 ${WRAPPER.replace('-c core.fsmonitor=', '-c core.fsmonitor=; npm test')}`, WATCHER[1]]],
      ['a real work child under the wrapper', [...WATCHER, '86010 86001 node vitest run']],
      ['a real work child under the git daemon', [...WATCHER, '86011 86002 node vitest run']],
    ])('still busy: %s', async (_name, rows) => {
      expect(await check(fakeManager(tree(...rows), IDLE_FOOTER), SWAP)).toBe('working');
      expect(await check(fakeManager(tree(...rows), IDLE_FOOTER))).toBe('working');
      expect(hasActive('83924', tree(...rows))).toBe(true);
      expect(drainProcessShape('83924', tree(...rows))).toEqual({ working: true });
    });

    it('a file watcher does not hide a running turn', async () => {
      expect(await check(fakeManager(tree(...WATCHER), WORKING_FOOTER), SWAP)).toBe('working');
    });

    it('without ownBackgroundIdle (every other caller) the same session still reads working', async () => {
      expect(await check(fakeManager(tree(BG_SHELL, BG_SLEEP), IDLE_FOOTER), { residentHelpersIdle: true })).toBe('working');
      expect(await check(fakeManager(tree(BG_SHELL, BG_SLEEP), IDLE_FOOTER))).toBe('working');
    });

    it('a working footer reads working whatever the children', async () => {
      expect(await check(fakeManager(tree(BG_SHELL, BG_SLEEP), WORKING_FOOTER), SWAP)).toBe('working');
    });

    it('an unreadable footer exempts nothing: the background shell still reads working', async () => {
      expect(await check(fakeManager(tree(BG_SHELL, BG_SLEEP), null), SWAP)).toBe('working');
    });

    it('a child that is not a Claude tool shell still reads working at an idle prompt', async () => {
      expect(await check(fakeManager(tree(BG_SHELL, BG_SLEEP, STRAY), IDLE_FOOTER), SWAP)).toBe('working');
    });

    it('a Codex tool shell is not exempted', async () => {
      const codexPane = '›\n\n  gpt-5.6-sol · 100% context left\n';
      const self = {
        ...fakeManager(ps(CODEX, CODEX_THREADLINE, CODEX_MODE_HOST, CODEX_SHELL_GREP), codexPane),
        tmuxExecCoalesced: async (op: string) =>
          op === 'list-panes' ? { state: 'success' as const, stdout: '70298\n' } : { state: 'success' as const, stdout: codexPane },
      };
      expect(await check(self, SWAP)).toBe('working');
    });
  });

  it('server.ts: only the swap work gate and the look at a quiet session pass residentHelpersIdle', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf-8');
    expect(src).toContain('checkSessionWorkState: (tmux, report) => sessionManager.checkSessionWorkState(tmux, { residentHelpersIdle: true, ownBackgroundIdle: true, report }),');
    // A quiet Codex session keeps its helper open; a command it runs still reads working (cases above).
    expect(src).toContain('workState: (name) => sessionManager.checkSessionWorkState(name, { residentHelpersIdle: true }),');
    expect(src.split('residentHelpersIdle').length - 1).toBe(2);
    expect(src.split('ownBackgroundIdle').length - 1).toBe(1);
    const swapGateAt = src.indexOf('_swapWorkGate = new SwapWorkGate({');
    const flagAt = src.indexOf('residentHelpersIdle', swapGateAt);
    expect(swapGateAt).toBeGreaterThan(-1);
    expect(flagAt - swapGateAt).toBeGreaterThan(0);
    expect(flagAt - swapGateAt).toBeLessThan(600);
  });
});
