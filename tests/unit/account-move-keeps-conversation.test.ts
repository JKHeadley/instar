/**
 * An account move checks that the conversation can be opened under the target login
 * BEFORE it stops the session (20 Dec 2026: a topic session running headless was
 * stopped, its transcript was refused as 'one-shot', it came back empty, and the move
 * still reported "swapped-and-resumed"). Real transcript files, real placement helper.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionRefresh } from '../../src/core/SessionRefresh.js';
import { QuotaAwareScheduler, SWAPPED_WITHOUT_CONVERSATION } from '../../src/core/QuotaAwareScheduler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ID = '5ea8c0ad-c115-409c-b4ec-b64ef21f7dad';
const CODEX_ID = '01a2967e-7598-76e3-bc2c-75a929ca5f96';
const WORKTREE_SLUG = '-agent--worktrees-topic-1';
let home: string;
let target: string;
let savedHome: string | undefined;

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'move-keeps-conv-'));
  target = path.join(home, '.claude-b');
  fs.mkdirSync(target);
  savedHome = process.env.HOME;
  process.env.HOME = home;
  expect(os.homedir()).toBe(home);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  if (savedHome === undefined) delete process.env.HOME; else process.env.HOME = savedHome;
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'account-move-keeps-conversation.test:cleanup' });
});

function writeTranscript(entrypoint: string, slug = WORKTREE_SLUG): void {
  const dir = path.join(home, '.claude-a', 'projects', slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${ID}.jsonl`), `${JSON.stringify({ type: 'user', cwd: '/agent', entrypoint, timestamp: '2026-12-20T00:00:00.000Z' })}\n`);
}
const carriedFile = () => path.join(target, 'projects', WORKTREE_SLUG, `${ID}.jsonl`);

function harness(session: Record<string, unknown> = {}, opts: { landsOn?: string; maxPerWindow?: number } = {}) {
  const record: Record<string, unknown> = { id: 's1', tmuxSession: 'echo-work', status: 'running', framework: 'claude-code', claudeSessionId: ID, subscriptionAccountId: 'a', ...session };
  const killSession = vi.fn(() => true);
  const respawner = vi.fn(async () => { record.subscriptionAccountId = opts.landsOn ?? 'b'; return 'echo-work'; });
  const refresh = new SessionRefresh({
    sessionManager: { killSession } as never,
    state: { listSessions: () => [record] } as never,
    telegram: { getTopicForSession: () => 1 } as never,
    topicResumeMap: { remove: vi.fn(), save: vi.fn() } as never,
    respawner,
    ...(opts.maxPerWindow !== undefined ? { rateLimit: { maxPerWindow: opts.maxPerWindow, windowMs: 60_000 } } : {}),
  });
  const move = (extra: Record<string, unknown> = {}) => refresh.refreshSession({ sessionName: 'echo-work', configHome: target, accountId: 'b', ...extra } as never);
  return { killSession, respawner, move };
}

describe('an optional account move', () => {
  it.each([
    ['by hand (default class)', {}],
    ['by hand, forced', { callerClass: 'interactive-refresh', force: true }],
    ['proactive', { callerClass: 'proactive-swap' }],
  ])('%s: refuses a headless conversation and leaves the session running', async (_n, extra) => {
    writeTranscript('sdk-cli');
    const h = harness();
    const r = await h.move(extra);
    expect(r).toMatchObject({ ok: false, code: 'conversation-not-carried' });
    expect(h.killSession).not.toHaveBeenCalled();
    expect(h.respawner).not.toHaveBeenCalled();
    expect(fs.existsSync(carriedFile())).toBe(false);
  });

  it('refuses when the recorded id has no transcript (a Codex helper id written over it)', async () => {
    const h = harness({ claudeSessionId: CODEX_ID });
    expect(await h.move()).toMatchObject({ ok: false, code: 'conversation-not-carried' });
    expect(h.killSession).not.toHaveBeenCalled();
  });

  it('moves an interactive session whose transcript is in a worktree folder, conversation in place before the stop', async () => {
    writeTranscript('cli');
    const h = harness();
    h.killSession.mockImplementation(() => { expect(fs.existsSync(carriedFile())).toBe(true); return true; });
    expect(await h.move()).toMatchObject({ ok: true, conversationCarried: true });
    expect(h.killSession).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a fresh restart', {}, { fresh: true }],
    ['a Codex refresh without an account move', { framework: 'codex-cli', claudeSessionId: CODEX_ID }, { configHome: undefined, accountId: undefined }],
    ['a session with no recorded conversation yet', { claudeSessionId: undefined }, {}],
    ['a restart on the same account', {}, { configHome: undefined, accountId: undefined }],
  ])('does not check %s', async (_n, session, extra) => {
    const h = harness(session);
    const r = await h.move(extra);
    expect(r.ok).toBe(true);
    expect('conversationCarried' in r).toBe(false);
    expect(h.killSession).toHaveBeenCalledTimes(1);
  });
});

/** Every file under both logins, with its content. */
function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else out[p] = fs.readFileSync(p, 'utf8');
    }
  };
  walk(path.join(home, '.claude-a')); walk(target);
  return out;
}

describe('a refused move leaves the files of both logins alone', () => {
  beforeEach(() => {
    writeTranscript('cli');
    // A diverged older copy in the target: placement would rename it aside.
    fs.mkdirSync(path.dirname(carriedFile()), { recursive: true });
    fs.writeFileSync(carriedFile(), `${JSON.stringify({ type: 'user', cwd: '/agent', entrypoint: 'cli', timestamp: '2026-12-19T00:00:00.000Z', other: true })}\n`);
  });

  it('when the intent is already stale', async () => {
    const before = snapshot();
    const h = harness();
    expect(await h.move({ beforeKill: () => false })).toMatchObject({ ok: false, code: 'refresh_intent_changed' });
    expect(snapshot()).toEqual(before);
    expect(h.killSession).not.toHaveBeenCalled();
  });

  it('when the refresh rate limit refuses it', async () => {
    const before = snapshot();
    const h = harness({}, { maxPerWindow: 0 });
    expect(await h.move()).toMatchObject({ ok: false, code: 'rate_limited' });
    expect(snapshot()).toEqual(before);
    expect(h.killSession).not.toHaveBeenCalled();
  });

  it('control: an accepted move does write there', async () => {
    const before = snapshot();
    expect((await harness().move()).ok).toBe(true);
    expect(snapshot()).not.toEqual(before);
  });
});

describe('what changes while a move is under way', () => {
  it('an intent that changes during placement stops nothing, and the attempt is not counted', async () => {
    writeTranscript('cli');
    const h = harness({}, { maxPerWindow: 1 });
    const beforeKill = vi.fn(() => !fs.existsSync(carriedFile()));
    expect(await h.move({ beforeKill })).toMatchObject({ ok: false, code: 'refresh_intent_changed' });
    expect(beforeKill).toHaveBeenCalledTimes(2);
    expect(h.killSession).not.toHaveBeenCalled();
    expect((await h.move()).ok).toBe(true);
  });

  it('a second placement that fails after the stop is reported as not carried', async () => {
    writeTranscript('cli');
    const h = harness();
    h.killSession.mockImplementation(() => {
      for (const d of [path.join(home, '.claude-a', 'projects'), path.join(target, 'projects')]) {
        SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'account-move-keeps-conversation.test:lose-transcript' });
      }
      return true;
    });
    expect(await h.move()).toMatchObject({ ok: true, conversationCarried: false });
  });

  it.each([['cli'], ['sdk-cli']])('a session that starts on another account than asked claims nothing (%s)', async (entrypoint) => {
    writeTranscript(entrypoint);
    const r = await harness({}, { landsOn: 'c' }).move({ callerClass: 'reactive-swap' });
    expect(r.ok).toBe(true);
    expect('conversationCarried' in r).toBe(false);
  });
});

describe('a move that must go ahead', () => {
  it('reactive: moves and reports the conversation as not carried', async () => {
    writeTranscript('sdk-cli');
    const h = harness();
    expect(await h.move({ callerClass: 'reactive-swap' })).toMatchObject({ ok: true, conversationCarried: false });
    expect(h.respawner).toHaveBeenCalledTimes(1);
  });

  it('recovery: is not refused', async () => {
    writeTranscript('sdk-cli');
    const h = harness();
    expect((await h.move({ callerClass: 'recovery' })).ok).toBe(true);
    expect(h.respawner).toHaveBeenCalledTimes(1);
  });

  it.each([
    [false, SWAPPED_WITHOUT_CONVERSATION],
    [true, 'swapped-and-resumed'],
    [undefined, 'swapped-and-resumed'],
  ])('scheduler result when conversationCarried is %s: %s', async (conversationCarried, reason) => {
    const lines: string[] = [];
    const sched = new QuotaAwareScheduler({
      listAccounts: () => ['a', 'b'].map((id) => ({ id, framework: 'claude-code', provider: 'anthropic', status: 'active', configHome: `/x/${id}` })) as never,
      refreshFn: async () => ({ ok: true, ...(conversationCarried === undefined ? {} : { conversationCarried }) }),
      logger: { log: (m) => lines.push(m), warn: (m) => lines.push(m) },
    });
    const r = await sched.onQuotaPressure({ sessionName: 'echo-work', exhaustedAccountId: 'a', nowMs: Date.now(), targetAccountId: 'b' } as never);
    expect(r).toMatchObject({ swapped: true, toAccountId: 'b', reason });
    expect(lines.join('\n').includes('WITHOUT its earlier conversation')).toBe(conversationCarried === false);
  });
});
