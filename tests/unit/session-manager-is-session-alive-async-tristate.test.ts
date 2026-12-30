/**
 * tmux-event-loop-resilience §A — `SessionManager.isSessionAliveAsync` tri-state.
 *
 * THE critical conversion: a slow/timed-out `has-session` must read as
 * 'indeterminate' (the caller must NOT reap), NEVER as `false` ("dead") — the
 * latent spurious-reap bug (the line-2576 regression guard). And the monitorTick
 * mark-completed branch must fire ONLY on a definitive `false`.
 *
 * Drives the REAL method through a mocked `node:child_process` (the same seam
 * every SessionManager unit test uses); the per-op handler decides whether
 * `has-session` and `display-message` succeed, answer-absent, or time out.
 *
 * Boundaries covered (both sides):
 *  - definitely-absent has-session → false (genuinely dead)
 *  - timed-out has-session → 'indeterminate' (NEVER false) — the regression guard
 *  - alive pane (claude / node) → true
 *  - indeterminate display-message (session exists, pane unprobeable) → true (assume alive)
 *  - bare-shell pane → false  (classifyPaneCommand parity)
 *  - monitorTick: alive===false → marks completed; 'indeterminate' → does NOT
 *  - off-path (tmuxAsyncEnabled:false) → legacy false-on-timeout preserved
 */

import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// ── Per-op programmable tmux driver (shared by mock + tests) ──
type OpResult = { ok: string } | { reject: Error };
// keyed by the tmux subcommand (args[0]); a function lets a test branch on args.
let opHandlers: Record<string, (args: string[]) => OpResult> = {};

vi.mock('node:child_process', () => {
  const dispatch = (args: string[]): OpResult => {
    const op = args[0];
    const h = opHandlers[op];
    return h ? h(args) : { ok: '' };
  };
  const execFile = (
    _cmd: string,
    args: string[],
    opts: unknown,
    cb?: (e: Error | null, r: { stdout: string; stderr: string }) => void,
  ) => {
    const callback = (typeof opts === 'function' ? opts : cb) as
      | ((e: Error | null, r: { stdout: string; stderr: string }) => void)
      | undefined;
    const r = dispatch(args);
    setImmediate(() => {
      if ('reject' in r) callback?.(r.reject, { stdout: '', stderr: '' });
      else callback?.(null, { stdout: r.ok, stderr: '' });
    });
  };
  const execFileSync = vi.fn().mockImplementation((_cmd: string, args?: string[]) => {
    if (!args) return '';
    const r = dispatch(args);
    if ('reject' in r) throw r.reject;
    return r.ok;
  });
  return { execFile, execFileSync };
});

import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { Session, SessionManagerConfig } from '../../src/core/types.js';

function timeoutErr(): Error {
  const e = new Error('Command failed (timeout)') as Error & { killed?: boolean; signal?: string };
  e.killed = true;
  e.signal = 'SIGKILL';
  return e;
}
function absentErr(): Error {
  const e = new Error("can't find session") as Error & { stderr?: string };
  e.stderr = "can't find session";
  return e;
}

type Probe = { isSessionAliveAsync(s: string): Promise<boolean | 'indeterminate'> };
const probe = (m: SessionManager): Probe => m as unknown as Probe;
const maintenanceTicks = new WeakMap<SessionManager, () => Promise<void>>();

function makeManager(tmpDir: string, state: StateManager, asyncEnabled: boolean): SessionManager {
  const config = {
    projectName: 'test-agent',
    tmuxPath: '/usr/bin/tmux',
    claudePath: '/usr/local/bin/claude',
    projectDir: tmpDir,
    maxSessions: 5,
    protectedSessions: [],
    completionPatterns: [],
  } as unknown as SessionManagerConfig;
  let maintenanceTick!: () => Promise<void>;
  const manager = new SessionManager(config, state, {
    tmuxAsyncEnabled: asyncEnabled,
    tmuxCallTimeoutMs: 9000,
    bindMaintenanceTickForTesting: (tick) => { maintenanceTick = tick; },
  });
  maintenanceTicks.set(manager, maintenanceTick);
  return manager;
}

describe('SessionManager.isSessionAliveAsync — tri-state (§A)', () => {
  let tmpDir: string;
  let state: StateManager;
  let manager: SessionManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-alive-async-'));
    const stateDir = path.join(tmpDir, 'state');
    fs.mkdirSync(stateDir, { recursive: true });
    state = new StateManager(stateDir);
    manager = makeManager(tmpDir, state, /* asyncEnabled */ true);
    opHandlers = {};
  });

  afterEach(() => {
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/session-manager-is-session-alive-async-tristate.test.ts' });
  });

  it('returns false ONLY on a definitely-absent has-session (genuinely dead)', async () => {
    opHandlers = { 'has-session': () => ({ reject: absentErr() }) };
    expect(await probe(manager).isSessionAliveAsync('dead')).toBe(false);
  });

  it('returns INDETERMINATE on a timed-out has-session — the line-2576 regression guard (NOT false)', async () => {
    opHandlers = { 'has-session': () => ({ reject: timeoutErr() }) };
    const v = await probe(manager).isSessionAliveAsync('slow');
    expect(v).toBe('indeterminate');
    // The bug this guards: a timeout used to map to false → mark-completed → spurious reap.
    expect(v).not.toBe(false);
  });

  it('returns false when there is no tmux socket at all (no server, so no session)', async () => {
    // What tmux 3.7c prints when the socket file is gone (after a reboot, or a cleaned temp directory).
    const noSocket = (): Error => {
      const e = new Error('Command failed') as Error & { stderr?: string };
      e.stderr = 'error connecting to /private/tmp/tmux-501/default (No such file or directory)';
      return e;
    };
    opHandlers = { 'has-session': () => ({ reject: noSocket() }) };
    expect(await probe(manager).isSessionAliveAsync('gone-with-the-server')).toBe(false);
    expect(await manager.isSessionAliveNonBlocking('gone-with-the-server')).toBe(false);
  });

  it('stays INDETERMINATE when the socket exists but cannot be reached', async () => {
    for (const stderr of [
      'error connecting to /private/tmp/tmux-501/default (Permission denied)',
      'error connecting to /private/tmp/tmux-501/default (Connection refused)',
    ]) {
      const e = new Error('Command failed') as Error & { stderr?: string };
      e.stderr = stderr;
      opHandlers = { 'has-session': () => ({ reject: e }) };
      expect(await probe(manager).isSessionAliveAsync('unreachable'), stderr).toBe('indeterminate');
    }
  });

  it('isSessionAliveNonBlocking is the same tri-state read under a public name', async () => {
    opHandlers = { 'has-session': () => ({ reject: absentErr() }) };
    expect(await manager.isSessionAliveNonBlocking('dead')).toBe(false);
    opHandlers = { 'has-session': () => ({ reject: timeoutErr() }) };
    expect(await manager.isSessionAliveNonBlocking('slow')).toBe('indeterminate');
    opHandlers = { 'has-session': () => ({ ok: '' }), 'display-message': () => ({ ok: 'claude||claude' }) };
    expect(await manager.isSessionAliveNonBlocking('live')).toBe(true);
  });

  it('two captures of the same pane at different depths are separate reads; the same depth is shared', async () => {
    const depths: string[] = [];
    opHandlers = { 'capture-pane': (args) => { const depth = args[args.indexOf('-S') + 1]; depths.push(depth); return { ok: `screen at ${depth}` }; } };
    const [twelve, thirty, thirtyAgain] = await Promise.all([
      manager.captureOutputAsync('pane', 12),
      manager.captureOutputAsync('pane', 30),
      manager.captureOutputAsync('pane', 30),
    ]);
    expect(twelve).toBe('screen at -12');
    expect(thirty).toBe('screen at -30');
    expect(thirtyAgain).toBe('screen at -30');
    expect(depths.sort()).toEqual(['-12', '-30']); // three callers, two subprocesses
  });

  it('returns true when the pane is a live claude process', async () => {
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      'display-message': () => ({ ok: 'claude||claude' }),
    };
    expect(await probe(manager).isSessionAliveAsync('live')).toBe(true);
  });

  it('asks tmux once when the pane answers, and a second time only when it does not', async () => {
    let asked = 0;
    let pane = 'claude||claude||0||||';
    opHandlers = {
      'has-session': () => { asked += 1; return { reject: absentErr() }; },
      'display-message': () => ({ ok: pane }),
    };
    expect(manager.isSessionAlive('live')).toBe(true);
    expect(await probe(manager).isSessionAliveAsync('live')).toBe(true);
    expect(asked).toBe(0);

    pane = '||||||||'; // what tmux 3.8 prints, with exit code 0, for a session that is gone
    expect(manager.isSessionAlive('gone')).toBe(false);
    expect(await probe(manager).isSessionAliveAsync('gone')).toBe(false);
    expect(asked).toBe(2);
  });

  it('returns true when the pane is a node process', async () => {
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      'display-message': () => ({ ok: 'node||node' }),
    };
    expect(await probe(manager).isSessionAliveAsync('live-node')).toBe(true);
  });

  it('assume-alive when display-message is INDETERMINATE (session exists, pane unprobeable)', async () => {
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      'display-message': () => ({ reject: timeoutErr() }),
    };
    expect(await probe(manager).isSessionAliveAsync('exists-but-blind')).toBe(true);
  });

  it('returns false for a bare-shell pane (classifyPaneCommand parity)', async () => {
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      // pane is bash and start_command equals the pane → bare leftover shell → dead
      'display-message': () => ({ ok: 'bash||bash' }),
    };
    expect(await probe(manager).isSessionAliveAsync('zombie')).toBe(false);
  });

  it('returns true for a bare-shell pane launched with a direct command (start_command differs)', async () => {
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      'display-message': () => ({ ok: 'bash||/some/script.sh' }),
    };
    expect(await probe(manager).isSessionAliveAsync('cmd-shell')).toBe(true);
  });

  // tmux 3.8 and later stops filling in an answer after 100 ms, leaves the rest empty and exits 0.
  it('keeps a live script session whose answer tmux cut short, and still ends a real bare shell', async () => {
    const legacy = makeManager(tmpDir, state, /* asyncEnabled */ false);
    try {
      const all = async () => [
        manager.isSessionAlive('s'),
        await probe(manager).isSessionAliveAsync('s'),
        await probe(legacy).isSessionAliveAsync('s'),
      ];
      const answer = (pane: string) => { opHandlers = { 'has-session': () => ({ ok: '' }), 'display-message': () => ({ ok: pane }) }; };
      answer('bash||\n'); // cut before the start command
      expect(await all()).toEqual([true, true, true]);
      answer('bash||||0||||\n'); // whole: a shell without a start command
      expect(await all()).toEqual([false, false, false]);
    } finally {
      legacy.stopMonitoring();
    }
  });

  it('names an unknown pane command once per session and command, and still answers alive every time', async () => {
    let pane = 'codex||codex resume';
    opHandlers = { 'has-session': () => ({ ok: '' }), 'display-message': () => ({ ok: pane }) };
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const lines = () => log.mock.calls.map((c) => String(c[0])).filter((l) => l.includes('unknown pane command'));
      for (let i = 0; i < 20; i += 1) expect(await probe(manager).isSessionAliveAsync('codex-a')).toBe(true);
      expect(lines()).toHaveLength(1);
      expect(await probe(manager).isSessionAliveAsync('codex-b')).toBe(true); // another session
      pane = 'vim||codex resume'; // another command in the first one
      expect(await probe(manager).isSessionAliveAsync('codex-a')).toBe(true);
      expect(lines()).toHaveLength(3);
    } finally {
      log.mockRestore();
    }
  });

  // ── monitorTick integration: the decision actually drives mark-completed ──
  function runningSession(id: string, tmux: string): Session {
    const s: Session = {
      id,
      name: id,
      status: 'running',
      tmuxSession: tmux,
      // older than the 15s grace so monitorTick actually probes it
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      prompt: 'p',
    } as Session;
    state.saveSession(s);
    return s;
  }

  it('samples the live Codex rollout through the monitor and exposes the observed model', async () => {
    const nativeId = '3077cdfe-e1a2-46f1-8e1a-a02060a7af82';
    const codexHome = path.join(tmpDir, 'codex-home');
    const partition = path.join(codexHome, 'sessions', '2026', '01', '01');
    fs.mkdirSync(partition, { recursive: true });
    fs.writeFileSync(path.join(partition, `rollout-2026-01-01T00-00-00-${nativeId}.jsonl`),
      JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6-luna' } }) + '\n');
    const row: Session = {
      ...runningSession('codex', 'codex'),
      framework: 'codex-cli', claudeSessionId: nativeId, model: 'gpt-6.2-sol',
    };
    state.saveSession(row);
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      'display-message': () => ({ ok: 'codex||codex||0' }),
      'show-environment': args => ({ ok: args.at(-1) === 'CODEX_HOME' ? `CODEX_HOME=${codexHome}\n` : '' }),
    };
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    try {
      await maintenanceTicks.get(manager)!();
      expect(manager.getCodexRunningModel(row)).toBe('gpt-6-luna');
      expect(state.getSession(row.id)?.model).toBe('gpt-6.2-sol');
      expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'CodexRunningModel' }));
    } finally {
      report.mockRestore();
    }
  });

  it('monitorTick marks a session completed when isSessionAliveAsync returns false', async () => {
    runningSession('reap-me', 'reap-me');
    opHandlers = { 'has-session': () => ({ reject: absentErr() }) };
    let completed = 0;
    manager.on('sessionComplete', () => { completed++; });

    await maintenanceTicks.get(manager)!();

    expect(state.getSession('reap-me')!.status).toBe('completed');
    expect(completed).toBe(1);
  });

  it('monitorTick asks tmux once for all sessions and checks singly only those not shown alive', async () => {
    const names = ['live-a', 'live-b', 'gone', 'pane-dead', 'bare-shell', 'other-window'];
    for (const id of names) {
      state.saveSession({
        id, name: id, status: 'running', tmuxSession: id,
        startedAt: new Date(Date.now() - 600_000).toISOString(), prompt: 'p',
      } as Session);
    }
    const single: string[] = [];
    let together = 0;
    opHandlers = {
      'list-panes': (args) => {
        if (!args.includes('-a')) return { ok: '' };
        together++;
        return { ok: [
          'live-a||110||claude||claude --resume x',
          'live-b||110||zsh||/usr/local/bin/codex a || b',
          'pane-dead||111||claude||claude',
          'bare-shell||110||zsh||zsh',
          'other-window||010||claude||claude',
          'not-ours||110||zsh||zsh',
        ].join('\n') };
      },
      'display-message': (args) => {
        if (args.includes(';')) return { ok: '' }; // the shared pane read, unanswered here
        const name = args[2].slice(1, -1);
        single.push(name);
        if (name === 'gone') return { reject: absentErr() };
        if (name === 'bare-shell') return { ok: 'zsh||zsh||0' };
        return { ok: name === 'pane-dead' ? 'claude||claude||1||0' : 'claude||claude||0' };
      },
      'has-session': (args) => (args.includes('=gone') ? { reject: absentErr() } : { ok: '' }),
      'capture-pane': () => ({ ok: 'working' }),
    };
    await maintenanceTicks.get(manager)!();

    expect(together).toBe(1);
    expect(single.sort()).toEqual(['bare-shell', 'gone', 'other-window', 'pane-dead']);
    expect(names.filter((id) => state.getSession(id)!.status === 'running').sort())
      .toEqual(['live-a', 'live-b', 'other-window']);
  });

  /** Answers the shared alive question and the shared pane read; `single` gets what is asked per session. */
  const sharedAnswers = (rowsOf: Record<string, string[]>, single: string[], shared: string[][], onRead = () => {}): typeof opHandlers => {
    const names = Object.keys(rowsOf);
    return {
      'list-panes': (args) => {
        if (args.includes('-a')) return { ok: names.map((n) => `${n}||110||claude||claude`).join('\n') };
        single.push('list-panes');
        return { ok: '4242' };
      },
      'display-message': (args) => {
        if (!args.includes(';')) { single.push('display-message'); return { ok: '/work' }; }
        shared.push(args);
        onRead();
        const mark = args[4].split(' ')[0];
        // 100 rows of history exist, 80 of them are sent, and the pane is 2 rows high.
        // Since 3.8 a busy tmux may leave the end of an answer empty and exit 0.
        const head = (n: string) => (n === 'cut-short' ? '100   ||' : `100 2 1 4242 ${n}||/work`);
        return { ok: names.map((n) => `${mark} ${head(n)}\n${rowsOf[n].join('\n')}\n`).join('') };
      },
      'capture-pane': () => { single.push('capture-pane'); return { ok: 'working\n' }; },
    };
  };
  const saveRunning = (id: string): void => state.saveSession({
    id, name: id, status: 'running', tmuxSession: id,
    startedAt: new Date(Date.now() - 600_000).toISOString(), prompt: 'p',
  } as Session);
  const screen = (at: number, text: string): string[] => Array.from({ length: 82 }, (_, i) => (i === at ? text : `row ${i}`));

  it('monitorTick reads all panes in one tmux start, each reader at its own depth', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); // a shared answer counts for two seconds: hold the clock (the next case lets it run out)
    onTestFinished(() => { vi.useRealTimers(); });
    (manager as unknown as { config: SessionManagerConfig }).config.completionPatterns = ['ALL DONE'];
    // The completion check reads 30 rows of history and the pane itself: the last 32 of these 82 rows.
    const rows = { 'just-too-old': screen(49, 'ALL DONE'), 'just-in-reach': screen(50, 'ALL DONE'), 'cut-short': screen(81, 'ALL DONE') };
    for (const id of Object.keys(rows)) saveRunning(id);
    const single: string[] = [];
    const shared: string[][] = [];
    opHandlers = sharedAnswers(rows, single, shared);
    await maintenanceTicks.get(manager)!();

    expect(shared).toHaveLength(1);
    expect(shared[0].filter((a) => a === 'capture-pane')).toHaveLength(3);
    expect(single).toEqual(['capture-pane', 'capture-pane']); // both for 'cut-short': completion check and screen
    expect(state.getSession('cut-short')!.status).toBe('running');
    expect(state.getSession('just-too-old')!.status).toBe('running');
    expect(state.getSession('just-in-reach')!.status).not.toBe('running');
  });

  it('monitorTick reads a pane singly when the shared read is more than two seconds old', async () => {
    const rows = { one: screen(81, 'x'), two: screen(81, 'x') };
    for (const id of Object.keys(rows)) saveRunning(id);
    const single: string[] = [];
    const real = Date.now;
    let late = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + late);
    try {
      opHandlers = sharedAnswers(rows, single, [], () => { late = 2500; });
      await maintenanceTicks.get(manager)!();
    } finally {
      clock.mockRestore();
    }
    // The completion check and the screen, for each of the two sessions.
    expect(single.filter((op) => op === 'capture-pane')).toHaveLength(4);
  });

  it('monitorTick checks every session singly when the shared question gets no answer', async () => {
    for (const id of ['one', 'two']) {
      state.saveSession({
        id, name: id, status: 'running', tmuxSession: id,
        startedAt: new Date(Date.now() - 600_000).toISOString(), prompt: 'p',
      } as Session);
    }
    const single: string[] = [];
    opHandlers = {
      'list-panes': () => ({ reject: timeoutErr() }),
      'display-message': (args) => { single.push(args[2]); return { ok: 'claude||claude||0' }; },
      'capture-pane': () => ({ ok: 'working' }),
    };
    await maintenanceTicks.get(manager)!();
    expect(single.sort()).toEqual(['=one:', '=two:']);
    expect(state.getSession('one')!.status).toBe('running');
  });

  it('monitorTick does NOT mark completed when isSessionAliveAsync is INDETERMINATE (slow tmux ≠ dead)', async () => {
    runningSession('keep-me', 'keep-me');
    // has-session times out → indeterminate → no reap; display-message never reached
    opHandlers = { 'has-session': () => ({ reject: timeoutErr() }) };
    let completed = 0;
    manager.on('sessionComplete', () => { completed++; });

    await maintenanceTicks.get(manager)!();

    expect(state.getSession('keep-me')!.status).toBe('running'); // still alive — NOT reaped
    expect(completed).toBe(0);
  });

  it.each([
    [false, 'exceeded retry limit, last status: 429 Too Many Requests'],
    [true, 'exceeded retry limit, last status: 429 Too Many Requests'],
    [true, 'ERROR: You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/'],
  ])('waits for a dead pane exit status before classifying a Codex limit (async=%s, %s)', async (enabled, lastLine) => {
    const subject = makeManager(tmpDir, state, enabled);
    state.saveSession({ ...runningSession('pending-exit', 'pending-exit'), framework: 'codex-cli' });
    let exitStatus = '';
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      // tmux can close the pane fd before waitpid supplies its exit status.
      'display-message': () => ({ ok: `codex||codex||1||${exitStatus}||` }),
      'capture-pane': () => ({ ok: lastLine }),
    };
    const notices: Session[] = [];
    subject.on('codexRateLimitExit', (s) => notices.push(s));
    try {
      expect(subject.isSessionAlive('pending-exit')).toBe(true);
      expect(await probe(subject).isSessionAliveAsync('pending-exit')).toBe('indeterminate');
      await maintenanceTicks.get(subject)!();
      expect(state.getSession('pending-exit')!.status).toBe('running');
      expect(notices).toHaveLength(0);

      exitStatus = '1';
      await maintenanceTicks.get(subject)!();
      expect(state.getSession('pending-exit')).toMatchObject({ status: 'failed', endedReason: 'codex-rate-limited' });
      expect(subject.listRunningSessions()).toHaveLength(0);
      await maintenanceTicks.get(subject)!();
      expect(notices).toHaveLength(1);
    } finally { subject.stopMonitoring(); }
  });

  it.each([false, true])('recognizes a signal-terminated pane without an exit status (async=%s)', async (enabled) => {
    const subject = makeManager(tmpDir, state, enabled);
    opHandlers = { 'display-message': () => ({ ok: 'codex||codex||1||||TERM' }) };
    try {
      expect(subject.isSessionAlive('signaled')).toBe(false);
      expect(await probe(subject).isSessionAliveAsync('signaled')).toBe(false);
    } finally { subject.stopMonitoring(); }
  });

  it('off-path (tmuxAsyncEnabled:false) retains the legacy false-on-timeout behavior', async () => {
    const off = makeManager(tmpDir, state, /* asyncEnabled */ false);
    // legacy body: a has-session timeout is caught → returns false ("dead"), byte-for-byte.
    opHandlers = { 'has-session': () => ({ reject: timeoutErr() }) };
    const v = await probe(off).isSessionAliveAsync('legacy-slow');
    expect(v).toBe(false);
    off.stopMonitoring();
  });
});

describe('monitorTick — a session that ended on its own leaves a reason and an evidence event', () => {
  // 2026-08-22: interactive codex sessions died ~18s after spawn and every
  // death was `status:'completed'`, reason null, no event anyone could log.
  // These tests pin the evidence trail the vanish branch now leaves.
  let dir: string;
  let state: StateManager;
  let manager: SessionManager;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-exited-'));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    state = new StateManager(path.join(dir, 'state'));
    manager = makeManager(dir, state, true);
    opHandlers = {};
  });
  afterEach(() => {
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/session-manager-is-session-alive-async-tristate.test.ts' });
  });

  function startupSession(id: string, ageMs: number): Session {
    const s: Session = {
      id, name: id, status: 'running', tmuxSession: id, framework: 'codex-cli',
      startedAt: new Date(Date.now() - ageMs).toISOString(), prompt: 'p',
    } as Session;
    state.saveSession(s);
    return s;
  }

  it("stamps endedReason 'process-exited-during-startup' and emits sessionExited carrying the LAST SAMPLED TAIL when a young session vanishes", async () => {
    startupSession('codex-young', 20_000); // past the 15s grace, inside the 120s startup window
    const MENU = '  Update available! 0.147.0 -> 0.149.0\n› 1. Update now\n  2. Skip\n  Press enter to continue';
    // Tick 1: pane alive, capture returns the menu → sampled.
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      'display-message': () => ({ ok: 'codex||codex' }),
      'capture-pane': () => ({ ok: MENU }),
    };
    const exited: Array<{ session: Session; reason: string; uptimeSeconds?: number; lastTail?: string }> = [];
    manager.on('sessionExited', (e) => exited.push(e));
    await maintenanceTicks.get(manager)!();
    expect(exited).toHaveLength(0);
    expect(state.getSession('codex-young')!.status).toBe('running');

    // Tick 2: the pane is GONE (the process exited on its own). Capture is
    // empty — exactly the situation where the prior sample is the only evidence.
    opHandlers = {
      'has-session': () => ({ reject: absentErr() }),
      'capture-pane': () => ({ ok: '' }),
    };
    await maintenanceTicks.get(manager)!();

    const rec = state.getSession('codex-young')!;
    expect(rec.status).toBe('completed');
    expect(rec.endedReason).toBe('process-exited-during-startup');
    expect(exited).toHaveLength(1);
    expect(exited[0].reason).toBe('process-exited-during-startup');
    expect(exited[0].uptimeSeconds).toBeGreaterThanOrEqual(20);
    expect(exited[0].lastTail).toContain('Update now'); // the evidence the dead pane took with it
  });

  it('samples the startup tail inside the 15 s grace period, so a death at 15-20 s still carries evidence', async () => {
    // Studio, 11 Dec 2026: a session died 20 s after starting and the record
    // said "No startup tail sample was available" — the only sample was taken
    // after the grace period, too late for this death.
    const s = startupSession('swap-resume', 5_000); // inside the 15 s grace
    const SCREEN = 'Resuming conversation…\n  Session ended: unexpected exit';
    opHandlers = {
      'has-session': () => ({ ok: '' }),
      'display-message': () => ({ ok: 'claude||claude' }),
      'capture-pane': () => ({ ok: SCREEN }),
    };
    const exited: Array<{ reason: string; lastTail?: string }> = [];
    manager.on('sessionExited', (e) => exited.push(e));
    await maintenanceTicks.get(manager)!();
    // The grace period still guards liveness: nothing is judged yet.
    expect(exited).toHaveLength(0);
    expect(state.getSession('swap-resume')!.status).toBe('running');

    // Next tick: past the grace, the pane is gone and its capture is empty.
    state.saveSession({ ...s, startedAt: new Date(Date.now() - 20_000).toISOString() });
    opHandlers = { 'has-session': () => ({ reject: absentErr() }), 'capture-pane': () => ({ ok: '' }) };
    await maintenanceTicks.get(manager)!();
    expect(exited).toHaveLength(1);
    expect(exited[0].reason).toBe('process-exited-during-startup');
    expect(exited[0].lastTail).toContain('unexpected exit');
  });

  it('inside the grace period a session whose pane is not visible yet is neither sampled nor judged dead', async () => {
    startupSession('just-spawned', 3_000);
    opHandlers = { 'has-session': () => ({ reject: absentErr() }), 'capture-pane': () => ({ ok: '' }) };
    const exited: unknown[] = [];
    manager.on('sessionExited', (e) => exited.push(e));
    await maintenanceTicks.get(manager)!();
    expect(exited).toHaveLength(0);
    expect(state.getSession('just-spawned')!.status).toBe('running');
  });

  it("a vanish past the startup window is 'process-exited' (not during-startup), still emits, and carries no tail sample", async () => {
    startupSession('old-one', 10 * 60_000);
    opHandlers = { 'has-session': () => ({ reject: absentErr() }), 'capture-pane': () => ({ ok: '' }) };
    const exited: Array<{ reason: string; lastTail?: string }> = [];
    manager.on('sessionExited', (e) => exited.push(e));
    await maintenanceTicks.get(manager)!();
    expect(state.getSession('old-one')!.endedReason).toBe('process-exited');
    expect(exited).toHaveLength(1);
    expect(exited[0].lastTail).toBeUndefined();
  });

  it('distinguishes a clean finished worker from a non-zero process exit while work was in flight', async () => {
    startupSession('finished-worker', 10 * 60_000);
    startupSession('interrupted-worker', 10 * 60_000);
    const exited: Array<{ session: Session; exitCode: number; midWork: boolean; outcome: string }> = [];
    manager.on('sessionExited', (e) => exited.push(e));

    opHandlers = {
      'has-session': (args) => args.includes('=finished-worker')
        ? { reject: absentErr() }
        : { ok: '' },
      'display-message': (args) => ({ ok: args.includes('=finished-worker:') ? '||||||||' : 'codex||codex||1||-1' }),
      'capture-pane': () => ({ ok: '' }),
    };
    await maintenanceTicks.get(manager)!();

    expect(exited).toHaveLength(2);
    const finished = exited.find((e) => e.session.tmuxSession === 'finished-worker');
    const interrupted = exited.find((e) => e.session.tmuxSession === 'interrupted-worker');
    expect(finished).toMatchObject({ exitCode: 0, midWork: false, outcome: 'completed' });
    expect(interrupted).toMatchObject({ exitCode: -1, midWork: true, outcome: 'stopped-mid-work' });
    expect(finished!.outcome).not.toBe(interrupted!.outcome);
    // The stored record says the same: an ending with an error is never 'completed', also outside a job.
    expect(state.getSession('finished-worker')).toMatchObject({ status: 'completed', endedReason: 'process-exited' });
    expect(state.getSession('interrupted-worker')).toMatchObject({ status: 'failed', endedReason: 'process-exited' });
  });

  it('an INDETERMINATE probe stamps nothing and emits nothing — the slow-tmux guard still holds', async () => {
    startupSession('slow', 20_000);
    opHandlers = { 'has-session': () => ({ reject: timeoutErr() }), 'capture-pane': () => ({ ok: 'something' }) };
    let n = 0;
    manager.on('sessionExited', () => { n++; });
    await maintenanceTicks.get(manager)!();
    expect(state.getSession('slow')!.status).toBe('running');
    expect(state.getSession('slow')!.endedReason).toBeUndefined();
    expect(n).toBe(0);
  });

  describe('a headless one-shot that finished inside the startup window (instar-proof-1, 2026-11-03)', () => {
    function headless(id: string, ageMs: number, retained: boolean): void {
      state.saveSession({
        id, name: id, status: 'running', tmuxSession: id, framework: 'claude-code',
        launchLane: 'headless', completionMode: 'exit',
        startedAt: new Date(Date.now() - ageMs).toISOString(), prompt: 'p',
      } as Session);
      if (retained) {
        opHandlers = { 'set-option': () => ({ ok: '' }) };
        (manager as unknown as { retainFailedExitStatus(t: string): void }).retainFailedExitStatus(id);
      }
    }

    it("a clean exit (pane gone under remain-on-exit failed) is 'process-exited' with outcome completed", async () => {
      headless('job-done', 20_000, true);
      const exited: Array<{ reason: string; outcome: string; exitCode: number }> = [];
      manager.on('sessionExited', (e) => exited.push(e));
      opHandlers = { 'has-session': () => ({ reject: absentErr() }), 'capture-pane': () => ({ ok: '' }) };
      await maintenanceTicks.get(manager)!();
      expect(state.getSession('job-done')!.endedReason).toBe('process-exited');
      expect(exited[0]).toMatchObject({ reason: 'process-exited', outcome: 'completed', exitCode: 0 });
    });

    it('a failed exit (pane kept with a non-zero status) is still a startup death', async () => {
      headless('job-failed', 20_000, true);
      const exited: Array<{ reason: string; exitCode: number }> = [];
      manager.on('sessionExited', (e) => exited.push(e));
      opHandlers = { 'has-session': () => ({ ok: '' }), 'display-message': () => ({ ok: 'bash||claude -p||1||1' }), 'capture-pane': () => ({ ok: 'Not logged in' }) };
      await maintenanceTicks.get(manager)!();
      expect(exited[0]).toMatchObject({ reason: 'process-exited-during-startup', exitCode: 1 });
    });

    it('when remain-on-exit could not be set, a vanish stays a startup death (no evidence it exited cleanly)', async () => {
      headless('job-unretained', 20_000, false);
      opHandlers = { 'has-session': () => ({ reject: absentErr() }), 'capture-pane': () => ({ ok: '' }) };
      await maintenanceTicks.get(manager)!();
      expect(state.getSession('job-unretained')!.endedReason).toBe('process-exited-during-startup');
    });

    it('an INTERACTIVE session that vanished cleanly at a prompt is still a startup death', async () => {
      startupSession('codex-menu', 20_000);
      opHandlers = { 'set-option': () => ({ ok: '' }) };
      (manager as unknown as { retainFailedExitStatus(t: string): void }).retainFailedExitStatus('codex-menu');
      opHandlers = { 'has-session': () => ({ reject: absentErr() }), 'capture-pane': () => ({ ok: '' }) };
      await maintenanceTicks.get(manager)!();
      expect(state.getSession('codex-menu')!.endedReason).toBe('process-exited-during-startup');
    });
  });

  it('sessionComplete STILL fires on a vanish — existing listeners are unchanged', async () => {
    startupSession('compat', 20_000);
    opHandlers = { 'has-session': () => ({ reject: absentErr() }), 'capture-pane': () => ({ ok: '' }) };
    let completes = 0;
    manager.on('sessionComplete', () => { completes++; });
    await maintenanceTicks.get(manager)!();
    expect(completes).toBe(1);
  });
});
