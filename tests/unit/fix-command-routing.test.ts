/**
 * Tier-1 tests for shouldInterceptFixCommand — the routing decision that scopes
 * the emergency "fix command" gate to the Agent Attention topic.
 *
 * Regression context: the fix-command gate in wireTelegramRouting used to run
 * its verb test (`restart`/`fix `/`clean `) in EVERY topic. In a non-attention
 * topic handleFixCommand always returned false, so the gate bounced the message
 * back with "I didn't recognize that command" AND swallowed it (the gate
 * `return`s). That is exactly why a user typing "restart sessions" in a stuck
 * session's own topic never reached the session — the gate ate the message and
 * replied with a help list that even advertised "restart sessions" as valid.
 *
 * The fix: only intercept when the message is in the Agent Attention topic.
 * These tests pin both sides of that boundary with realistic inputs.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { handleFixCommand, shouldInterceptFixCommand, type FixCommandDeps } from '../../src/commands/server.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { Session, SessionManagerConfig } from '../../src/core/types.js';

const ATTN = 999; // the Agent Attention topic id
const OTHER = 21624; // a normal session topic (the one from the incident screenshot)

describe('shouldInterceptFixCommand', () => {
  describe('in the Agent Attention topic — fix commands ARE intercepted', () => {
    const cases = [
      'restart sessions',
      'restart',
      'fix auth',
      'fix lifeline',
      'fix shadow',
      'fix output',
      'clean processes',
      'fix',
      'clean',
    ];
    for (const text of cases) {
      it(`intercepts "${text}"`, () => {
        expect(shouldInterceptFixCommand(text, ATTN, ATTN)).toBe(true);
      });
    }

    it('is case-insensitive', () => {
      expect(shouldInterceptFixCommand('RESTART SESSIONS', ATTN, ATTN)).toBe(true);
    });

    it('tolerates surrounding whitespace', () => {
      expect(shouldInterceptFixCommand('  restart sessions  ', ATTN, ATTN)).toBe(true);
    });

    it('does NOT intercept ordinary chat that lacks a fix verb', () => {
      expect(shouldInterceptFixCommand('hello there', ATTN, ATTN)).toBe(false);
      expect(shouldInterceptFixCommand('what is the status?', ATTN, ATTN)).toBe(false);
    });

    it('does NOT match verb-lookalike words (substring, not prefix-with-space)', () => {
      // "fixture" / "cleanup" / "restarting" guard against an over-eager match.
      // "fix " and "clean " require the trailing space; bare "fix"/"clean" must
      // be exact. ("restart" intentionally matches by prefix — it is the only
      // verb with no required argument, and this only fires in the control topic.)
      expect(shouldInterceptFixCommand('fixture data looks wrong', ATTN, ATTN)).toBe(false);
      expect(shouldInterceptFixCommand('cleanup the table', ATTN, ATTN)).toBe(false);
    });
  });

  describe('outside the Agent Attention topic — fix verbs FALL THROUGH to the session', () => {
    // This is the core of the bug fix: these must NOT be intercepted, so the
    // routing below in wireTelegramRouting delivers them to the live session.
    it('does NOT intercept "restart sessions" in a normal topic (the incident)', () => {
      expect(shouldInterceptFixCommand('restart sessions', OTHER, ATTN)).toBe(false);
    });

    it('does NOT intercept ordinary conversation that happens to start with a fix verb', () => {
      expect(shouldInterceptFixCommand('restart the build', OTHER, ATTN)).toBe(false);
      expect(shouldInterceptFixCommand('fix the login page', OTHER, ATTN)).toBe(false);
      expect(shouldInterceptFixCommand('clean up this function', OTHER, ATTN)).toBe(false);
      expect(shouldInterceptFixCommand('fix', OTHER, ATTN)).toBe(false);
    });
  });

  describe('when the attention topic id is unknown — never intercept', () => {
    it('returns false for null attention topic even with a fix verb', () => {
      expect(shouldInterceptFixCommand('restart sessions', ATTN, null)).toBe(false);
    });
    it('returns false for undefined attention topic even with a fix verb', () => {
      expect(shouldInterceptFixCommand('restart sessions', ATTN, undefined)).toBe(false);
    });
  });
});

describe('"restart sessions" ends only a session tmux clearly says is gone', () => {
  async function send(sessionManager: unknown): Promise<string> {
    const sent: string[] = [];
    const deps = {
      state: { get: (key: string) => (key === 'agent-attention-topic' ? ATTN : undefined) },
      telegram: { sendToTopic: async (_topic: number, msg: string) => { sent.push(msg); return {}; } },
      sessionManager,
    } as unknown as FixCommandDeps;
    expect(await handleFixCommand(ATTN, 'restart sessions', deps)).toBe(true);
    expect(sent).toHaveLength(1);
    return sent[0];
  }
  const stub = (alive: boolean, kill: () => boolean) => ({
    listRecordedRunningSessions: () => [{ tmuxSession: 'a' }],
    isSessionAliveTriState: async () => alive,
    killSessionByTmuxName: kill,
  });

  it('reports all running when every answer is clear', async () => {
    expect(await send(stub(true, () => { throw new Error('must not kill'); }))).toContain('All 1 session is running normally');
  });

  it('does not report a session as cleaned up when ending it failed', async () => {
    for (const kill of [() => false, () => { throw new Error('protected'); }]) {
      const reply = await send(stub(false, kill));
      expect(reply).toContain('could not clean up 1 of 1 session');
      expect(reply).not.toContain('cleaned it up');
    }
  });

  // The real SessionManager against a tmux that hangs for "slow", with the switch on and off.
  // "gone" and "live" must answer inside this limit: a busy machine can take over 2 s to start a new program.
  const STUB_ANSWER_MS = 10_000;
  for (const tmuxAsyncEnabled of [true, false]) {
    it(`keeps a session whose check times out (asyncHotPath ${tmuxAsyncEnabled ? 'on' : 'off'})`, async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-restart-sessions-'));
      const log = path.join(dir, 'killed.log');
      const tmux = path.join(dir, 'tmux');
      fs.writeFileSync(tmux, [
        '#!/bin/sh',
        'case "$1 $3" in',
        '  "has-session =slow") exec sleep 60 ;;',
        '  "has-session =gone") echo "can\'t find session: gone" >&2; exit 1 ;;',
        '  "display-message =live:") echo "claude||claude||0||||" ;;',
        `  "kill-session "*) echo "$3" >> '${log}' ;;`,
        'esac',
        '',
      ].join('\n'), { mode: 0o755 });
      const stateDir = path.join(dir, 'state');
      fs.mkdirSync(stateDir, { recursive: true });
      const state = new StateManager(stateDir);
      const manager = new SessionManager({
        projectName: 'test-agent', tmuxPath: tmux, claudePath: '/usr/local/bin/claude', projectDir: dir,
        maxSessions: 5, protectedSessions: [], completionPatterns: [],
      } as unknown as SessionManagerConfig, state, { tmuxAsyncEnabled, tmuxCallTimeoutMs: STUB_ANSWER_MS });
      try {
        for (const name of ['gone', 'slow', 'live']) {
          state.saveSession({ id: name, name, status: 'running', tmuxSession: name, startedAt: new Date().toISOString() } as Session);
        }
        const reply = await send(manager);
        expect(fs.readFileSync(log, 'utf-8').trim()).toBe('=gone');
        expect(state.getSession('slow')?.status).toBe('running');
        expect(state.getSession('live')?.status).toBe('running');
        expect(reply).toContain('Found 1 stuck session');
        expect(reply).toContain('could not check 1 of 3 sessions');
      } finally {
        manager.stopMonitoring();
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/fix-command-routing.test.ts' });
      }
    }, 60_000);
  }
});
