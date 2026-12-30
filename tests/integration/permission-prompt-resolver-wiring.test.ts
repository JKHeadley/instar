// safe-fs-allow: test file, SafeFsExecutor used for tmpdir cleanup.
/**
 * A session stands at a question of its own program: the real monitor loop writes that into the session's record, and
 * the next run of the job hears it. Only tmux is a stand-in, so the screen can be set and every key is counted.
 * Spec: docs/specs/framework-permission-prompt-robustness.md
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';

const tmux = vi.hoisted(() => ({ live: new Set<string>(), screens: new Map<string, string>(), keys: [] as string[] }));
vi.mock('node:child_process', async (original) => {
  const real = await original<typeof import('node:child_process')>();
  const run = (args: string[] = []): string => {
    const at = args.indexOf('-t');
    const name = at < 0 ? '' : args[at + 1].replace(/^=/, '').replace(/:$/, '');
    if (args[0] === 'send-keys') { tmux.keys.push(`${name} ${args.at(-1)}`); return ''; }
    if (args[0] === 'capture-pane') return tmux.screens.get(name) ?? '';
    if (args[0] === 'has-session' && !tmux.live.has(name)) throw new Error('no session');
    return args[0] === 'display-message' ? 'claude||claude' : '';
  };
  return {
    ...real,
    execFileSync: (_cmd: string, args?: string[]) => run(args),
    execFile: (_cmd: string, args: string[], opts: unknown, done?: (e: Error | null, r: { stdout: string }) => void) => {
      const cb = (typeof opts === 'function' ? opts : done) as typeof done;
      try { cb?.(null, { stdout: run(args) }); } catch (e) { cb?.(e as Error, { stdout: '' }); }
    },
  };
});

import { SessionManager } from '../../src/core/SessionManager.js';
import { looksGeneratingNow } from '../../src/monitoring/sentinelWiring.js';
import { LAYER3_PERSIST_TICKS, PermissionPromptAutoResolver, toPaneTailLines, type ResolverAuditRow } from '../../src/monitoring/PermissionPromptAutoResolver.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import type { JobDefinition, Session, SessionManagerConfig } from '../../src/core/types.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject, type TempProject } from '../helpers/setup.js';

const QUESTION = [
  '  Compound command contains cd with output redirection — manual approval required',
  '  Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. No',
  ' Esc to cancel',
].join('\n');
const IDLE = '⏺ Done.\n❯ \n  ⏵⏵ bypass permissions on (shift+tab to cycle)';
const GROK = [
  '  ┃  Some tool call',
  "  ┃  1 (●) Yes, and don't ask again for anything (always-approve mode)",
  '  ┃  2 (○) Yes, proceed',
  '  ┃  3 (○) No, reject (type to add feedback)',
  '  1/3:select  │  Tab:next option  │  Ctrl+o:always-approve  │  Ctrl+c:cancel  │  Esc:scrollback',
].join('\n');

let project: TempProject;
let rows: ResolverAuditRow[];

/** One start of the server: a new monitor loop and a new watcher over the same records and the same log. */
function start() {
  let tick!: () => Promise<void>;
  const config: SessionManagerConfig = {
    tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude', projectName: 'proj', projectDir: project.dir,
    maxSessions: 10, protectedSessions: [], completionPatterns: [],
  };
  const manager = new SessionManager(config, project.state, { bindMaintenanceTickForTesting: (t) => { tick = t; } });
  const earlier = [...rows];
  manager.setPermissionPromptResolver(new PermissionPromptAutoResolver({
    sendKey: (s, k) => manager.sendKey(s, k),
    reCaptureTail: async (s) => { const t = manager.captureMeaningfulTail(s, 16); return t == null ? null : toPaneTailLines(t); },
    isGenerating: (text) => looksGeneratingNow(text, 'claude-code'),
    earlierRows: () => earlier,
    appendAudit: (r) => { rows.push(r); },
    now: () => Date.now(),
    emergencyDisabled: () => false,
  }));
  return async (n = 1) => { for (let i = 0; i < n; i++) await tick(); };
}

function session(id: string, screen: string): void {
  // Started a minute ago: the monitor loop does not look at a session in its first 15 seconds.
  project.state.saveSession({ id, name: id, status: 'running', tmuxSession: `proj-${id}`, startedAt: new Date(Date.now() - 60_000).toISOString() } as Session);
  tmux.live.add(`proj-${id}`);
  tmux.screens.set(`proj-${id}`, screen);
}
const question = (id: string) => project.state.getSession(id)?.openQuestion;

beforeEach(() => {
  project = createTempProject();
  rows = [];
  tmux.live.clear(); tmux.screens.clear(); tmux.keys.length = 0;
});
afterEach(() => { project.cleanup(); });

describe('the monitor loop and a question of the program', () => {
  it('the record says since when, a restart keeps it, no key goes, and an unrelated active session gets nothing', async () => {
    session('asks', QUESTION);
    session('works', IDLE);
    await start()(LAYER3_PERSIST_TICKS);
    const first = question('asks');
    expect(first).toMatchObject({ kind: 'permission' });

    const tick = start();
    await tick(LAYER3_PERSIST_TICKS);
    expect(question('asks')).toEqual(first);
    expect(question('works')).toBeUndefined();
    expect(rows.every((r) => r.sessionName === 'proj-asks')).toBe(true);

    tmux.screens.set('proj-asks', IDLE);
    await tick(2);
    expect(question('asks')).toBeUndefined();
    expect(rows.at(-1)!.outcome).toBe('menu-gone');
    expect(tmux.keys).toEqual([]);
  });

  it('answered while the server was down: the record is clear again after the start', async () => {
    session('asks', QUESTION);
    await start()(LAYER3_PERSIST_TICKS);
    tmux.screens.set('proj-asks', IDLE);
    await start()(2);
    expect(question('asks')).toBeUndefined();
  });

  it('a question the watcher does not know any more does not stay in the record', async () => {
    session('asks', IDLE);
    project.state.saveSession({ ...project.state.getSession('asks')!, openQuestion: { since: '2026-12-01T00:00:00.000Z', kind: 'menu' } });
    await start()();
    expect(question('asks')).toBeUndefined();
  });

  it('a session that ends while the watcher looks stays ended', async () => {
    session('asks', QUESTION);
    const look = PermissionPromptAutoResolver.prototype.evaluate;
    const spy = vi.spyOn(PermissionPromptAutoResolver.prototype, 'evaluate').mockImplementation(async function (this: PermissionPromptAutoResolver, ...args) {
      const said = await look.apply(this, args);
      if (said) project.state.saveSession({ ...project.state.getSession('asks')!, status: 'completed', endedAt: '2026-12-28T10:00:00.000Z' });
      return said;
    });
    try {
      await start()(LAYER3_PERSIST_TICKS);
    } finally {
      spy.mockRestore();
    }
    expect(project.state.getSession('asks')).toMatchObject({ status: 'completed', endedAt: '2026-12-28T10:00:00.000Z' });
  });

  it('Antigravity: exactly the digit that allows this one time reaches the terminal', async () => {
    const menu = fs.readFileSync(new URL('../fixtures/antigravity-cli/tui/permission-run-command.txt', import.meta.url), 'utf8');
    session('agy', menu.replaceAll('rm -f victim2.txt', 'ls docs').replace('echo removed2', 'echo done'));
    await start()();
    expect(tmux.keys).toEqual(['proj-agy 1']);
  });

  it('Grok: the loop does not see its menu yet, so no key goes before a question about deleting is told apart', async () => {
    session('grok', GROK);
    await start()(LAYER3_PERSIST_TICKS);
    expect(tmux.keys).toEqual([]);
    expect(rows).toEqual([]);
  });
});

describe('the next run of a job', () => {
  it.each([true, false])('hears that the last one ended at a question, and nothing without one (%s)', async (asked) => {
    const job = { slug: 'nightly', name: 'Nightly', description: 'd', schedule: '0 9 * * *', priority: 'medium', expectedDurationMinutes: 5, model: 'sonnet', enabled: true, execute: { type: 'prompt', value: 'look' } } as JobDefinition;
    const sessions = createMockSessionManager();
    const scheduler = new JobScheduler(
      { jobsFile: createSampleJobsFile(project.stateDir, [job]), enabled: true, maxParallelJobs: 2, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      sessions as never, project.state, project.stateDir,
    );
    try {
      scheduler.start();
      await scheduler.triggerJob('nightly', 'test');
      await vi.waitFor(() => expect(sessions._sessions).toHaveLength(1));
      const run = sessions._sessions[0];
      run.status = 'completed';
      if (asked) run.openQuestion = { since: '2026-12-28T10:00:00.000Z', kind: 'permission' };
      project.state.saveSession(run);
      await scheduler.notifyJobComplete(run.id, run.tmuxSession);
      const note = scheduler.getRunHistory().getLastHandoff('nightly')?.handoffNotes;
      if (asked) expect(note).toMatch(/2026-12-28T10:00:00\.000Z.*Do not repeat the step/s);
      else expect(note).toBeUndefined();
    } finally {
      scheduler.stop();
    }
  });
});

it('a guide with the old promise gets the new text once', async () => {
  const { PostUpdateMigrator } = await import('../../src/core/PostUpdateMigrator.js');
  const guide = `${project.dir}/CLAUDE.md`;
  fs.writeFileSync(guide, '# Guide\n\n### Permission-Prompt Floor (you are never blocked by a framework approval prompt)\n\nIt presses the approve key itself.\n\n### After it\n\nstays\n');
  const migrate = () => {
    const m = new PostUpdateMigrator({ projectDir: project.dir, stateDir: project.stateDir, port: 4042, hasTelegram: false, projectName: 'test' });
    (m as unknown as { migrateClaudeMd(r: object): void }).migrateClaudeMd({ upgraded: [], skipped: [], errors: [] });
    return fs.readFileSync(guide, 'utf8');
  };
  const once = migrate();
  expect(once).not.toContain('It presses the approve key itself.');
  expect(once).toContain('### After it\n\nstays');
  expect(once.split('### Permission-Prompt Floor').length - 1).toBe(1);
  expect(migrate()).toBe(once);
  // A guide that has the section from an earlier version, with its old sentence, says the same afterwards.
  expect(once).toContain('My guard against destructive commands decides that.');
  const at = once.indexOf('For Claude Code one question');
  const end = 'do not show what would be allowed.';
  fs.writeFileSync(guide, once.slice(0, at) + 'For Claude Code nobody answers that by machine: the words on a screen ' + once.slice(once.indexOf(end, at)));
  expect(migrate()).toBe(once);
});
