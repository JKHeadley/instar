/**
 * Unit — antigravity-cli SessionId capture + HardKill.
 *
 * The log fixtures are verbatim lines from agy 1.5.21 `--log-file` runs on the
 * Mac Studio (2026-12-01): a fresh session, a resume by id, and a resume with
 * an id agy did not have (which it silently ignores).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  _resetAgySessionIdMaps,
  agyConversationDbPath,
  agyConversationExists,
  agyLogShowsIgnoredResume,
  agySessionLogPath,
  agyLogCreditOverflowState,
  bindAgyConversationId,
  captureAgyConversationId,
  createSessionId,
  isAgyConversationId,
  parseAgyConversationIdFromLog,
  parseAgyExitHint,
  pidHandle,
  syntheticHandleForAgyConversation,
} from '../../src/providers/adapters/antigravity-cli/observability/sessionId.js';
import { createHardKill, pidFromHandle } from '../../src/providers/adapters/antigravity-cli/control/agyHardKill.js';
import { createAntigravityCliAdapter } from '../../src/providers/adapters/antigravity-cli/index.js';
import { CapabilityFlag } from '../../src/providers/capabilities.js';
import { sessionHandle } from '../../src/providers/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'antigravity-cli', 'tui');
const fixture = (n: string) => fs.readFileSync(path.join(DIR, n), 'utf8');

const FRESH_ID = '94dcc551-6701-48f8-8dc9-64bbc1e30f8b';

describe('conversation id parsing', () => {
  it('fresh log → the created conversation', () => {
    expect(parseAgyConversationIdFromLog(fixture('log-fresh.txt'))).toBe(FRESH_ID);
  });
  it('resume log (Streaming only) → the resumed conversation', () => {
    expect(parseAgyConversationIdFromLog(fixture('log-resumed.txt'))).toBe(FRESH_ID);
  });
  it('a bad resume names no conversation and is detectable', () => {
    const log = fixture('log-bad-resume.txt');
    expect(parseAgyConversationIdFromLog(log)).toBeNull();
    expect(agyLogShowsIgnoredResume(log)).toBe(true);
    expect(agyLogShowsIgnoredResume(fixture('log-fresh.txt'))).toBe(false);
  });
  it('the LAST conversation line wins', () => {
    const b = '11111111-2222-4333-8444-555555555555';
    expect(
      parseAgyConversationIdFromLog(`I1201 20:58:44.728147     831 server.go:1255] Created conversation ${FRESH_ID} (x)\nI1201 20:58:44.728147     831 server.go:1255] Streaming conversation ${b}\n`),
    ).toBe(b);
  });
  it('exit hint from the captured exited pane', () => {
    expect(parseAgyExitHint(fixture('exited.txt'))).toBe('1d308e71-ce59-4f36-8b08-e1ec34e5a2e5');
    expect(parseAgyExitHint(fixture('idle-after-turn.txt'))).toBeNull();
  });
  it('id validation', () => {
    expect(isAgyConversationId(FRESH_ID)).toBe(true);
    expect(isAgyConversationId('not-a-uuid')).toBe(false);
    expect(isAgyConversationId(`${FRESH_ID} --x`)).toBe(false);
    expect(isAgyConversationId(undefined)).toBe(false);
  });
});

describe('captureAgyConversationId + store paths (real files)', () => {
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-sid-'));
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/antigravity-session-id.test.ts' });
  });

  it('log first, then exit hint, never a guess', () => {
    const log = path.join(tmp, 's.log');
    fs.writeFileSync(log, fixture('log-fresh.txt'));
    expect(captureAgyConversationId({ logFile: log, paneText: fixture('exited.txt') })).toEqual({
      conversationId: FRESH_ID,
      source: 'log',
    });
    expect(
      captureAgyConversationId({ logFile: path.join(tmp, 'missing.log'), paneText: fixture('exited.txt') }),
    ).toEqual({ conversationId: '1d308e71-ce59-4f36-8b08-e1ec34e5a2e5', source: 'exit-hint' });
    expect(captureAgyConversationId({ logFile: path.join(tmp, 'missing.log') })).toEqual({
      conversationId: null,
      source: 'none',
    });
  });

  it('conversation existence is the .db store file in the home', () => {
    const home = path.join(tmp, 'home');
    const db = agyConversationDbPath(home, FRESH_ID);
    expect(db).toBe(path.join(home, '.gemini', 'antigravity-cli', 'conversations', `${FRESH_ID}.db`));
    expect(agyConversationExists(home, FRESH_ID)).toBe(false);
    fs.mkdirSync(path.dirname(db), { recursive: true });
    fs.writeFileSync(db, '');
    expect(agyConversationExists(home, FRESH_ID)).toBe(true);
    expect(agyConversationExists(home, '../../etc/passwd')).toBe(false);
  });

  it('per-session log path is sanitised and in the slot run-logs folder (D12), never the state dir', () => {
    const p = agySessionLogPath('/acct/antigravity-cli-1/tools', 'echo-topic/../x 1', 5);
    expect(p).toBe(path.join('/acct/antigravity-cli-1', 'run-logs', 'interactive-echo-topic_.._x_1-5.log'));
    // The review home of the same slot shares the folder.
    expect(path.dirname(agySessionLogPath('/acct/antigravity-cli-1/toolless', 's', 1))).toBe(path.join('/acct/antigravity-cli-1', 'run-logs'));
  });

  it('credit-overflow corroboration: inherited-on only on agy\'s inherited=true line', () => {
    expect(agyLogCreditOverflowState('I1201 20:58:44.1 1 settings.go:12] applyUserSettings: inherited useG1Credits=true from /h/settings.json')).toBe('inherited-on');
    expect(agyLogCreditOverflowState('I1201 server.go:3962] GetG1Credits: starting fetch')).toBe('not-seen');
    expect(agyLogCreditOverflowState('applyUserSettings: inherited useG1Credits=false from x')).toBe('not-seen');
    expect(agyLogCreditOverflowState('')).toBe('not-seen');
    // D70: the same words outside an agy record (raw text, user text) never count.
    expect(agyLogCreditOverflowState('applyUserSettings: inherited useG1Credits=true from x')).toBe('not-seen');
    expect(agyLogCreditOverflowState('I1201 20:58:44.1 1 input_loop.go:104] HandleUserInput called with text: "applyUserSettings: inherited useG1Credits=true"')).toBe('not-seen');
  });
});

describe('SessionId primitive', () => {
  beforeEach(() => _resetAgySessionIdMaps());

  it('binds both ways and rebinding drops the old reverse entry', async () => {
    const sid = createSessionId();
    const h = sessionHandle('antigravity-cli/tmux-echo-1');
    bindAgyConversationId(h, FRESH_ID);
    expect(await sid.providerIdFor(h)).toBe(FRESH_ID);
    expect(await sid.handleFor(FRESH_ID)).toBe(h);
    const next = '11111111-2222-4333-8444-555555555555';
    bindAgyConversationId(h, next);
    expect(await sid.handleFor(FRESH_ID)).toBeNull();
    expect(await sid.providerIdFor(h)).toBe(next);
  });

  it('ignores a malformed id', async () => {
    const h = sessionHandle('antigravity-cli/tmux-echo-2');
    bindAgyConversationId(h, 'bogus');
    expect(await createSessionId().providerIdFor(h)).toBeNull();
  });

  it('handle shapes', () => {
    expect(String(syntheticHandleForAgyConversation(FRESH_ID))).toBe(`antigravity-cli/conversation-${FRESH_ID}`);
    expect(String(pidHandle(42))).toBe('antigravity-cli/pid-42');
  });

  it('the adapter declares and wires SessionId + HardKill (not no-ops)', () => {
    const a = createAntigravityCliAdapter();
    expect((a.primitive(CapabilityFlag.SessionId) as { capability: string }).capability).toBe(
      CapabilityFlag.SessionId,
    );
    expect((a.primitive(CapabilityFlag.HardKill) as { capability: string }).capability).toBe(
      CapabilityFlag.HardKill,
    );
  });
});

describe('HardKill', () => {
  it('pid parsing refuses non-pid and unsafe handles', () => {
    expect(pidFromHandle(pidHandle(1234))).toBe(1234);
    expect(pidFromHandle(sessionHandle('antigravity-cli/pid-1'))).toBeNull(); // never launchd
    expect(pidFromHandle(sessionHandle('antigravity-cli/pid-12x'))).toBeNull();
    expect(pidFromHandle(sessionHandle('grok-build/pid-1234'))).toBeNull();
    expect(pidFromHandle(syntheticHandleForAgyConversation(FRESH_ID))).toBeNull();
  });

  it('a synthetic handle is an honest no-op', async () => {
    await expect(createHardKill().kill(syntheticHandleForAgyConversation(FRESH_ID))).resolves.toBeUndefined();
  });

  it('kills a real process that ignores SIGTERM (escalates to SIGKILL)', async () => {
    // The program says when it ignores SIGTERM: a fixed wait is too short on a busy computer.
    const child = spawn(process.execPath, ['-e', "process.on('SIGTERM',()=>{}); process.stdout.write('ready'); setInterval(()=>{},1000)"], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    await new Promise((r) => child.stdout!.once('data', r));
    const exited = new Promise<NodeJS.Signals | null>((r) => child.once('exit', (_c, s) => r(s)));
    await createHardKill().kill(pidHandle(child.pid!), { graceMs: 300 });
    expect(await exited).toBe('SIGKILL');
  });
});
