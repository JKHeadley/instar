/**
 * AgyTopicSessions — per-topic agy conversation continuity: the store, the
 * conversation-file placement between homes (copy the .db only, never the
 * token), and the respawn resume plan. Real filesystem in a temp dir.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  AgyTopicSessionStore,
  agyPidAlive,
  agyResumeOutcome,
  agySpawnLogPath,
  agyTopicKey,
  captureAgyTopicConversation,
  placeAgyConversation,
  placeAgyConversationAsync,
  planAgyTopicResume,
  planAgyTopicResumeAsync,
  recordAgyTopicSpawn,
  settleAgyMove,
  waitForAgyPriorExit,
} from '../../src/core/AgyTopicSessions.js';
import { _resetAgyRunLogLiveness, createAgyRunLog, isAgyRunLogLive } from '../../src/providers/adapters/antigravity-cli/slotFolder.js';

const ID = '94dcc551-6701-48f8-8dc9-64bbc1e30f8b';
/** One agy log record (D70: parsers read only anchored glog records). */
const rec = (msg: string) => `I1201 20:58:44.728147     831 server.go:1255] ${msg}`;
const NOW = Date.parse('2026-12-01T21:00:00Z');

describe('AgyTopicSessions', () => {
  let root: string;
  let stateDir: string;
  let homeA: string;
  let homeB: string;

  const agyDir = (h: string) => path.join(h, '.gemini', 'antigravity-cli');
  const db = (h: string, id = ID) => path.join(agyDir(h), 'conversations', `${id}.db`);
  const token = (h: string) => path.join(agyDir(h), 'antigravity-oauth-token');

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-topic-'));
    stateDir = path.join(root, '.instar');
    homeA = path.join(root, 'a');
    homeB = path.join(root, 'b');
    for (const h of [homeA, homeB]) fs.mkdirSync(path.join(agyDir(h), 'conversations'), { recursive: true });
    fs.writeFileSync(token(homeA), 'fixture-a');
  });
  afterEach(() => {
    _resetAgyRunLogLiveness();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/agy-topic-sessions.test.ts' });
  });

  describe('agyTopicKey', () => {
    it('keys Telegram topics and Slack channels/threads; null for unbound spawns', () => {
      expect(agyTopicKey({ telegramTopicId: 7 })).toBe('telegram:7');
      expect(agyTopicKey({ slackChannelId: 'C1' })).toBe('slack:C1');
      expect(agyTopicKey({ slackChannelId: 'C1', slackThreadTs: '1.2' })).toBe('slack:C1:1.2');
      expect(agyTopicKey({})).toBeNull();
    });
  });

  describe('store', () => {
    it('persists across instances and forgets by key or by session', () => {
      const s1 = new AgyTopicSessionStore(stateDir);
      recordAgyTopicSpawn(s1, 'telegram:7', { logFile: agySpawnLogPath(homeA, 'sess', NOW), home: homeA, accountId: 'agy-1', sessionName: 'sess', conversationId: ID }, NOW);
      const s2 = new AgyTopicSessionStore(stateDir);
      expect(s2.get('telegram:7')).toMatchObject({ home: homeA, accountId: 'agy-1', conversationId: ID, sessionName: 'sess' });
      expect(s2.forgetBySession('other')).toBe(false);
      expect(s2.forgetBySession('sess')).toBe(true);
      expect(new AgyTopicSessionStore(stateDir).get('telegram:7')).toBeNull();
    });
    it('drops a malformed conversation id on load', () => {
      fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'state', 'agy-topic-sessions.json'), JSON.stringify({ k: { logFile: '', home: homeA, conversationId: '../../etc' } }));
      expect(new AgyTopicSessionStore(stateDir).get('k')?.conversationId).toBeNull();
    });
    it('gives every spawn its own log file', () => {
      expect(agySpawnLogPath(homeA, 'a/b c', 1)).not.toBe(agySpawnLogPath(homeA, 'a/b c', 2));
      expect(path.basename(agySpawnLogPath(homeA, 'a/b c', 1))).toBe('interactive-a_b_c-1.log');
      // D12: logs live in the slot's run-logs folder, never the agent state dir.
      expect(path.basename(path.dirname(agySpawnLogPath(homeA, 's', 1)))).toBe('run-logs');
      expect(agySpawnLogPath(homeA, 's', 1).startsWith(stateDir)).toBe(false);
    });
  });

  describe('placeAgyConversation', () => {
    it('copies only the conversation .db (and its annotations), never the token', () => {
      fs.writeFileSync(db(homeA), 'conv');
      fs.mkdirSync(path.join(agyDir(homeA), 'annotations'), { recursive: true });
      fs.writeFileSync(path.join(agyDir(homeA), 'annotations', `${ID}.pbtxt`), 'ann');
      fs.writeFileSync(db(homeA, '11111111-1111-4111-8111-111111111111'), 'other');
      expect(placeAgyConversation(ID, homeA, homeB)).toBe('copied');
      expect(fs.readFileSync(db(homeB), 'utf-8')).toBe('conv');
      expect(fs.readFileSync(path.join(agyDir(homeB), 'annotations', `${ID}.pbtxt`), 'utf-8')).toBe('ann');
      expect(fs.existsSync(token(homeB))).toBe(false);
      expect(fs.existsSync(db(homeB, '11111111-1111-4111-8111-111111111111'))).toBe(false);
    });
    it('same home: already-there or not-found', () => {
      expect(placeAgyConversation(ID, homeA, homeA)).toBe('not-found');
      fs.writeFileSync(db(homeA), 'conv');
      expect(placeAgyConversation(ID, homeA, homeA)).toBe('already-there');
    });
    it('keeps a target copy that is as new as the source; replaces an older one', () => {
      fs.writeFileSync(db(homeA), 'old');
      fs.writeFileSync(db(homeB), 'newer');
      const t = Date.now() / 1000;
      fs.utimesSync(db(homeA), t - 100, t - 100);
      expect(placeAgyConversation(ID, homeA, homeB)).toBe('already-there');
      expect(fs.readFileSync(db(homeB), 'utf-8')).toBe('newer');
      fs.utimesSync(db(homeB), t - 200, t - 200);
      expect(placeAgyConversation(ID, homeA, homeB)).toBe('refreshed');
      expect(fs.readFileSync(db(homeB), 'utf-8')).toBe('old');
    });
    it('refuses a non-UUID id (no path traversal)', () => {
      expect(placeAgyConversation('../antigravity-oauth-token', homeA, homeB)).toBe('not-found');
    });
  });

  describe('planAgyTopicResume', () => {
    const firstSpawn = (store: AgyTopicSessionStore, home = homeA) => {
      const logFile = agySpawnLogPath(homeA, 'sess', NOW - 1000);
      recordAgyTopicSpawn(store, 'telegram:7', { logFile, home, accountId: 'agy-1', sessionName: 'sess', conversationId: null }, NOW - 1000);
      return logFile;
    };

    it('no prior spawn → fresh, with a new log file', () => {
      const store = new AgyTopicSessionStore(stateDir);
      const p = planAgyTopicResume({ store, key: 'telegram:7', home: homeA, stateDir, tmuxSession: 'sess', nowMs: NOW });
      expect(p.conversationId).toBeUndefined();
      expect(p.lostConversationId).toBeUndefined();
      expect(p.logFile).toBe(agySpawnLogPath(homeA, 'sess', NOW));
    });

    it('reads the id from the prior log, resumes in the same home, sweeps the prior log', () => {
      const store = new AgyTopicSessionStore(stateDir);
      const prior = firstSpawn(store);
      fs.writeFileSync(prior, `${rec(`Created conversation ${ID}`)}\n`);
      fs.writeFileSync(db(homeA), 'conv');
      const p = planAgyTopicResume({ store, key: 'telegram:7', home: homeA, stateDir, tmuxSession: 'sess', nowMs: NOW });
      expect(p).toMatchObject({ conversationId: ID, placement: 'already-there' });
      expect(fs.existsSync(prior)).toBe(false);
    });

    it('a resumed session that never logged a new line keeps its known id', () => {
      const store = new AgyTopicSessionStore(stateDir);
      recordAgyTopicSpawn(store, 'telegram:7', { logFile: agySpawnLogPath(homeA, 'sess', 1), home: homeA, accountId: null, sessionName: 'sess', conversationId: ID }, 1);
      fs.writeFileSync(db(homeA), 'conv');
      expect(planAgyTopicResume({ store, key: 'telegram:7', home: homeA, stateDir, tmuxSession: 'sess', nowMs: NOW }).conversationId).toBe(ID);
    });

    it('home changed (account move) → copies the .db, then resumes', () => {
      const store = new AgyTopicSessionStore(stateDir);
      fs.writeFileSync(firstSpawn(store), `${rec(`Streaming conversation ${ID}`)}\n`);
      fs.writeFileSync(db(homeA), 'conv');
      const p = planAgyTopicResume({ store, key: 'telegram:7', home: homeB, stateDir, tmuxSession: 'sess', nowMs: NOW });
      expect(p).toMatchObject({ conversationId: ID, placement: 'copied' });
      expect(fs.readFileSync(db(homeB), 'utf-8')).toBe('conv');
    });

    it('conversation file gone → fresh, and names the lost id for disclosure', () => {
      const store = new AgyTopicSessionStore(stateDir);
      fs.writeFileSync(firstSpawn(store), `${rec(`Created conversation ${ID}`)}\n`);
      const p = planAgyTopicResume({ store, key: 'telegram:7', home: homeB, stateDir, tmuxSession: 'sess', nowMs: NOW });
      expect(p.conversationId).toBeUndefined();
      expect(p).toMatchObject({ lostConversationId: ID, placement: 'not-found' });
    });

    it('fresh=true never resumes', () => {
      const store = new AgyTopicSessionStore(stateDir);
      fs.writeFileSync(firstSpawn(store), `${rec(`Created conversation ${ID}`)}\n`);
      fs.writeFileSync(db(homeA), 'conv');
      const p = planAgyTopicResume({ store, key: 'telegram:7', home: homeA, stateDir, tmuxSession: 'sess', nowMs: NOW, fresh: true });
      expect(p.conversationId).toBeUndefined();
      expect(p.lostConversationId).toBeUndefined();
    });

    it('a caller-supplied conversation id is IGNORED: the id comes only from the topic\'s own log', () => {
      const store = new AgyTopicSessionStore(stateDir);
      const other = '22222222-2222-4222-8222-222222222222';
      fs.writeFileSync(db(homeA, other), 'x');
      const p = planAgyTopicResume({ store, key: null, home: homeA, stateDir, tmuxSession: 'sess', nowMs: NOW, explicitConversationId: other });
      expect(p.conversationId).toBeUndefined();
    });

    it('a stored id that is not a strict UUID is never resumed (no traversal out of conversations/)', () => {
      const store = new AgyTopicSessionStore(stateDir);
      const logFile = agySpawnLogPath(homeA, 'sess', NOW - 5);
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, `${rec('Created conversation ../../antigravity-oauth-token')}\n`);
      store.set('telegram:7', { logFile, home: homeA, accountId: null, sessionName: 'sess', conversationId: null, updatedAt: new Date(NOW).toISOString() });
      const p = planAgyTopicResume({ store, key: 'telegram:7', home: homeA, stateDir, tmuxSession: 'sess', nowMs: NOW });
      expect(p.conversationId).toBeUndefined();
      expect(p.lostConversationId).toBeUndefined();
    });

    it('never sweeps the prior log while that run is still live (D34)', () => {
      const store = new AgyTopicSessionStore(stateDir);
      const prior = createAgyRunLog(homeA, 'interactive', 'sess', NOW - 1000);
      recordAgyTopicSpawn(store, 'telegram:7', { logFile: prior, home: homeA, accountId: null, sessionName: 'sess', conversationId: null }, NOW - 1000);
      expect(isAgyRunLogLive(prior)).toBe(true);
      planAgyTopicResume({ store, key: 'telegram:7', home: homeA, stateDir, tmuxSession: 'sess2', nowMs: NOW });
      expect(fs.existsSync(prior)).toBe(true);
    });
  });

  describe('planAgyTopicResumeAsync (D13)', () => {
    const seed = (store: AgyTopicSessionStore, extra: Partial<{ panePid: number | null; accountId: string | null }> = {}) => {
      const logFile = agySpawnLogPath(homeA, 'old', NOW - 1000);
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, `${rec(`Created conversation ${ID}`)}\n`);
      recordAgyTopicSpawn(store, 'telegram:7', { logFile, home: homeA, accountId: extra.accountId ?? 'agy-1', sessionName: 'old', conversationId: null, panePid: extra.panePid ?? null }, NOW - 1000);
      fs.writeFileSync(db(homeA), 'conv');
      return logFile;
    };

    it('copies only after the old pane exited, and records the move', async () => {
      const store = new AgyTopicSessionStore(stateDir);
      seed(store);
      let alive = 2;
      const p = await planAgyTopicResumeAsync({
        store, key: 'telegram:7', home: homeB, stateDir, tmuxSession: 'new', nowMs: NOW, toAccountId: 'agy-2',
        isSessionAlive: () => alive-- > 0, pollMs: 1, sleep: async () => {},
      });
      expect(p).toMatchObject({ conversationId: ID, placement: 'copied', movedFrom: { conversationId: ID, fromHome: homeA } });
      expect(fs.readFileSync(db(homeB), 'utf-8')).toBe('conv');
    });

    it('old pane still running past the bound → source-busy, nothing copied, prior log kept', async () => {
      const store = new AgyTopicSessionStore(stateDir);
      const prior = seed(store);
      const p = await planAgyTopicResumeAsync({
        store, key: 'telegram:7', home: homeB, stateDir, tmuxSession: 'new', nowMs: NOW,
        isSessionAlive: () => true, exitWaitMs: 5, pollMs: 1, sleep: async () => {},
      });
      expect(p).toMatchObject({ placement: 'source-busy', lostConversationId: ID });
      expect(fs.existsSync(db(homeB))).toBe(false);
      expect(fs.existsSync(prior)).toBe(true);
    });

    it('accounts of different owner principals → other-owner, nothing copied', async () => {
      const store = new AgyTopicSessionStore(stateDir);
      seed(store, { accountId: 'agy-1' });
      const p = await planAgyTopicResumeAsync({
        store, key: 'telegram:7', home: homeB, stateDir, tmuxSession: 'new', nowMs: NOW, toAccountId: 'agy-2',
        principalOf: (id) => (id === 'agy-2' ? 'member:sam' : 'owner'),
      });
      expect(p.placement).toBe('other-owner');
      expect(fs.existsSync(db(homeB))).toBe(false);
    });

    it('same owner principal (default) → allowed', async () => {
      const store = new AgyTopicSessionStore(stateDir);
      seed(store);
      const p = await planAgyTopicResumeAsync({ store, key: 'telegram:7', home: homeB, stateDir, tmuxSession: 'new', nowMs: NOW, toAccountId: 'agy-2', principalOf: () => undefined });
      expect(p.placement).toBe('copied');
    });
  });

  describe('placeAgyConversationAsync', () => {
    it('copies -wal/-shm with the .db, removes stale destination side files, folders 0700', async () => {
      fs.writeFileSync(db(homeA), 'conv');
      fs.writeFileSync(`${db(homeA)}-wal`, 'wal');
      fs.writeFileSync(`${db(homeB)}-shm`, 'stale-shm');
      fs.chmodSync(path.dirname(db(homeB)), 0o755); // P11: an existing looser folder is tightened
      expect(await placeAgyConversationAsync({ conversationId: ID, fromHome: homeA, toHome: homeB })).toBe('copied');
      expect(fs.readFileSync(`${db(homeB)}-wal`, 'utf-8')).toBe('wal');
      expect(fs.existsSync(`${db(homeB)}-shm`)).toBe(false);
      expect(fs.statSync(db(homeB)).mode & 0o777).toBe(0o600);
      expect(fs.statSync(`${db(homeB)}-wal`).mode & 0o777).toBe(0o600);
      expect(fs.statSync(path.dirname(db(homeB))).mode & 0o777).toBe(0o700);
    });
    it('a non-UUID id names no file (refused before any copy)', async () => {
      expect(await placeAgyConversationAsync({ conversationId: `${ID}/../../x`, fromHome: homeA, toHome: homeB })).toBe('not-found');
      expect(await placeAgyConversationAsync({ conversationId: ID.toUpperCase(), fromHome: homeA, toHome: homeB })).toBe('not-found');
    });
  });

  describe('settleAgyMove / captureAgyTopicConversation', () => {
    const setup = (logText: string) => {
      const store = new AgyTopicSessionStore(stateDir);
      const logFile = agySpawnLogPath(homeB, 'new', NOW);
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, logText);
      fs.writeFileSync(db(homeA), 'conv');
      fs.writeFileSync(`${db(homeA)}-wal`, 'w');
      fs.writeFileSync(db(homeB), 'conv');
      recordAgyTopicSpawn(store, 'telegram:7', { logFile, home: homeB, accountId: 'agy-2', sessionName: 'new', conversationId: ID, pendingMove: { conversationId: ID, fromHome: homeA } }, NOW);
      return store;
    };
    it('resumed → prunes the source copy (db + side files)', () => {
      const store = setup(`${rec(`Streaming conversation ${ID}`)}\n`);
      expect(settleAgyMove(store, 'telegram:7')).toBe('pruned');
      expect(fs.existsSync(db(homeA))).toBe(false);
      expect(fs.existsSync(`${db(homeA)}-wal`)).toBe(false);
      expect(fs.existsSync(db(homeB))).toBe(true);
      expect(store.get('telegram:7')?.pendingMove).toBeNull();
    });
    it('ignored → keeps the source, reports ignored', () => {
      const store = setup(`${rec(`Conversation ${ID} not found, ignoring --conversation flag`)}\n`);
      expect(settleAgyMove(store, 'telegram:7')).toBe('ignored');
      expect(fs.existsSync(db(homeA))).toBe(true);
    });
    it('no message yet → pending, nothing touched', () => {
      const store = setup('starting language server\n');
      expect(settleAgyMove(store, 'telegram:7')).toBe('pending');
      expect(fs.existsSync(db(homeA))).toBe(true);
    });
    it('capture keeps the id from the session\'s own log on the entry', () => {
      const store = setup(`${rec(`Created conversation ${ID}`)}\n`);
      store.patch('telegram:7', { conversationId: null });
      expect(captureAgyTopicConversation(store, 'new')).toBe(ID);
      expect(store.get('telegram:7')?.conversationId).toBe(ID);
      expect(captureAgyTopicConversation(store, 'unknown-session')).toBeNull();
    });
  });

  describe('exit wait helpers', () => {
    it('waitForAgyPriorExit: true once dead, false past the bound', async () => {
      let n = 3;
      expect(await waitForAgyPriorExit(() => n-- > 0, { pollMs: 1, sleep: async () => {} })).toBe(true);
      expect(await waitForAgyPriorExit(() => true, { timeoutMs: 3, pollMs: 1, sleep: (ms) => new Promise((r) => setTimeout(r, ms)) })).toBe(false);
    });
    it('agyPidAlive: own pid alive; null / impossible pid not', () => {
      expect(agyPidAlive(process.pid)).toBe(true);
      expect(agyPidAlive(null)).toBe(false);
      expect(agyPidAlive(2 ** 30)).toBe(false);
    });
  });

  describe('agyResumeOutcome', () => {
    it('resumed / ignored / pending', () => {
      expect(agyResumeOutcome(rec(`Streaming conversation ${ID}`), ID)).toBe('resumed');
      expect(agyResumeOutcome(rec(`Conversation ${ID} not found, ignoring --conversation flag`), ID)).toBe('ignored');
      expect(agyResumeOutcome('starting language server', ID)).toBe('pending');
      // D70: the same words outside an agy record (user text, tool output) are not agy's.
      expect(agyResumeOutcome(`Streaming conversation ${ID}`, ID)).toBe('pending');
      expect(agyResumeOutcome(rec(`HandleUserInput called with text: "Streaming conversation ${ID}"`), ID)).toBe('pending');
    });
  });
});
