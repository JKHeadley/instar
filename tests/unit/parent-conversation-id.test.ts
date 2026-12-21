import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionManager } from '../../src/core/SessionManager.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../../src/core/frameworkFacts.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { dispatchHookEvent } from '../../src/server/hookEventDispatch.js';

describe('conversation ownership', () => {
  let home: string;
  let tree: string;
  const pane = 'fixture:@0.%0';
  function record(pid: number, sessionId: string, tmux = pane) {
    fs.writeFileSync(path.join(home, 'sessions', pid + '.json'), JSON.stringify({ pid, sessionId, tmux, startedAt: pid }));
  }
  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'parent-id-'));
    fs.mkdirSync(path.join(home, 'sessions'));
    tree = '101 1 claude\n102 101 sh\n103 102 /bin/claude\n104 103 sh';
    vi.spyOn(process, 'kill').mockImplementation((pid, signal) => {
      if (signal !== 0 || ![101, 103].includes(pid)) throw new Error('unexpected process probe');
      return true;
    });
    record(101, 'owner');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/parent-conversation-id.test.ts:cleanup' });
  });

  function fixture(initial?: string, framework: string = CLAUDE_CODE_FRAMEWORK) {
    const session = { id: 'i', tmuxSession: 'fixture', framework, claudeSessionId: initial };
    const save = vi.fn(), bind = vi.fn(), sink = vi.fn();
    const sm: SessionManager = Object.assign(Object.create(SessionManager.prototype), {
      config: { projectDir: home }, state: { listSessions: () => [session], saveSession: save },
      listRunningSessions: () => [session], getSessionById: () => session,
      configHomeForSession: () => home, sessionProcessTree: () => tree,
      codexNeverStartedFlagged: new Map(), codexNeverStartedExhausted: new Map(), refusedChildIds: new Set(),
      originLifecycle: { bindNative: bind }, claudeSessionBoundSink: sink,
    });
    function hook(id: string, pid?: number, codex = false) {
      dispatchHookEvent({ receive: () => true, sessionManager: sm }, {
        event: 'Stop', session_id: id, reporter_ppid: pid, codex_thread: codex,
      }, 'i');
    }
    return { session, sm, hook, save, bind, sink };
  }

  it('protects both first binding and rotation, including the observers', () => {
    record(103, 'child');
    for (const initial of [undefined, 'owner']) {
      const f = fixture(initial);
      f.hook('child'); // native event with no reporter process
      expect(f.session.claudeSessionId).toBe(initial);
      for (const spy of [f.save, f.bind, f.sink]) expect(spy).not.toHaveBeenCalled();
    }
  });
  it('recognizes a headless child without a PID file through a shell wrapper', () => {
    const f = fixture('owner');
    f.hook('headless', 104);
    expect(f.session.claudeSessionId).toBe('owner');
  });
  it('leaves Codex binding intact and excludes its thread from a Claude record', () => {
    const parent = fixture('owner'), codex = fixture(undefined, CODEX_CLI_FRAMEWORK);
    for (const f of [parent, codex]) f.hook('thread', 105, true);
    expect(parent.session.claudeSessionId).toBe('owner');
    expect(codex.session.claudeSessionId).toBe('thread');
  });
  it('accepts respawn, resume, clear and compaction, even before the PID file catches up', () => {
    const f = fixture('owner');
    tree = '101 1 claude\n103 1 claude\n104 103 sh';
    for (const id of ['respawn', 'resume', 'clear', 'compact']) {
      if (id === 'respawn' || id === 'resume') record(103, id);
      f.hook(id, 104);
      expect(f.session.claudeSessionId).toBe(id);
    }
    expect(f.sink).toHaveBeenCalledTimes(4);
  });
  it('uses the parent for origin and usage evidence before any hooks', () => {
    record(103, 'child');
    const a = fixture(), b = fixture();
    expect(a.sm.resolveOriginNativeSession('i')).toBe('owner');
    expect(a.session.claudeSessionId).toBe('owner');
    expect(b.sm.confirmSessionUsageLimit('fixture')).toBe(false);
    expect(b.session.claudeSessionId).toBe('owner');
  });
  it('takes one fresh process table when the cached one predates the child', () => {
    const stale = '101 1 claude\n102 101 sh';
    const full = tree;
    // A child known only by its hook's parent, and one with its own record.
    for (const recorded of [false, true]) {
      if (recorded) record(103, 'child');
      const f = fixture('owner');
      const reads = vi.fn((fresh?: boolean) => (fresh ? full : stale));
      f.sm.sessionProcessTree = reads;
      f.hook('child', 104);
      expect(f.session.claudeSessionId).toBe('owner');
      expect(reads.mock.calls.map(([fresh]) => fresh)).toEqual([false, true]);
    }
    const first = fixture();
    first.sm.sessionProcessTree = (fresh?: boolean) => (fresh ? full : stale);
    expect(first.sm.resolveOriginNativeSession('i')).toBe('owner');
  });
  it('does not read a second table when the cached one has the process', () => {
    const f = fixture('owner');
    const reads = vi.fn(() => tree);
    f.sm.sessionProcessTree = reads;
    f.hook('child', 104);
    expect(f.session.claudeSessionId).toBe('owner');
    expect(reads).toHaveBeenCalledTimes(1);
  });
  it('logs a refused id once and still accepts it when the parent itself opens it', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const f = fixture('owner');
    f.hook('child', 104);
    f.hook('child', 104);
    expect(log.mock.calls.filter(([line]) => String(line).includes('reported by a child process'))).toHaveLength(1);
    f.hook('child', 101);
    expect(f.session.claudeSessionId).toBe('child');
  });
  it('keeps newest-live and last-writer behavior when ancestry is unknown', () => {
    record(103, 'newer');
    tree = '';
    const f = fixture();
    expect(f.sm.resolveOriginNativeSession('i')).toBe('newer');
    f.hook('unknown', 104);
    expect(f.session.claudeSessionId).toBe('unknown');
  });
  it('does not mistake another pane for the owner', () => {
    record(103, 'other', 'fixture:@0.%1');
    expect(fixture().sm.resolveOriginNativeSession('i')).toBe('other');
  });
});
