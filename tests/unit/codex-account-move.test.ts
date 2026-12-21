import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TopicResumeMap } from '../../src/core/TopicResumeMap.js';
import { writeTmuxStub } from '../helpers/codexArchiveFixture.js';
import { DeviceLimitSessionMover } from '../../src/core/DeviceLimitSessionMover.js';
import { ProactiveSwapMonitor } from '../../src/core/ProactiveSwapMonitor.js';
import { buildInteractiveLaunch } from '../../src/core/frameworkSessionLaunch.js';
import { SessionRefresh } from '../../src/core/SessionRefresh.js';
import { CodexResumeMap } from '../../src/core/CodexResumeMap.js';
import { QuotaAwareScheduler } from '../../src/core/QuotaAwareScheduler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const id = '01a2967e-7598-76e3-bc2c-75a929ca5f96';
const other = '01a2967e-7598-76e3-bc2c-75a929ca5f97';
let root: string;
const home = (account: string) => path.join(root, account);
const file = (account: string, thread = id) =>
  path.join(home(account), 'sessions/2026/12/20', `rollout-2026-12-20T12-00-00-${thread}.jsonl`);
const meta = (thread: string) => JSON.stringify({ type: 'session_meta', payload: { id: thread, cwd: root } }) + '\n';
const turn = '{"type":"response_item","payload":{"text":"hello"}}\n';
function write(account: string, text = meta(id) + turn, thread = id) {
  fs.mkdirSync(path.dirname(file(account, thread)), { recursive: true });
  fs.writeFileSync(file(account, thread), text);
}

beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-move-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'codex-account-move.test:cleanup' }); });

function fixture(options: { topic?: number | null; recorded?: number; thread?: string; framework?: string;
  afterStop?: () => void; onLaunch?: (map: CodexResumeMap) => void; bound?: string; duplicate?: boolean } = {}) {
  let record = { id: 's1', tmuxSession: 'work', framework: 'codex-cli', status: 'running',
    telegramTopicId: options.recorded ?? 1, subscriptionAccountId: 'a', claudeSessionId: options.thread ?? id };
  const launches: (string | undefined)[] = [];
  const stops: string[] = [];
  const map = new CodexResumeMap(root);
  const refresh = new SessionRefresh({
    state: { listSessions: () => options.duplicate ? [record, { ...record, id: 'foreign', tmuxSession: 'other', telegramTopicId: 2 }] : [record] } as never,
    sessionManager: {
      getCodexMoveRollout: () => file(record.subscriptionAccountId, record.claudeSessionId),
      killSession: () => { stops.push(record.id); record.status = 'killed'; options.afterStop?.(); return true; },
    } as never,
    telegram: { getTopicForSession: () => options.topic === undefined ? 1 : options.topic } as never,
    topicResumeMap: null,
    codexResumeMap: map,
    canResumeCodex: () => (options.framework ?? 'codex-cli') === 'codex-cli',
    unboundRespawner: async () => 'unexpected',
    respawner: async (_name, topic, _prompt, swap) => {
      // Reload the persisted entry, as on a restart between stop and launch.
      const restored = new CodexResumeMap(root);
      options.onLaunch?.(restored);
      expect(restored.getMove?.(topic, 'claude-code', () => record as never)).toBeUndefined();
      expect(restored.getMove?.(topic, 'codex-cli', () => ({ ...record, id: 'reused' }) as never)).toBeUndefined();
      const move = restored.getMove?.(topic, options.framework ?? 'codex-cli', () => record as never);
      const spec = buildInteractiveLaunch('codex-cli', { binaryPath: home('missing-binary'),
        resumeSessionId: move?.rolloutId, configHome: swap?.configHome });
      expect(spec.envOverrides.CODEX_HOME).toBe(swap?.configHome);
      launches.push(spec.argv[1] === 'resume' ? spec.argv[2] : undefined);
      map.remove(topic);
      record = { ...record, id: record.id + 'x', status: 'running', subscriptionAccountId: swap!.accountId!,
        claudeSessionId: options.bound ?? move?.rolloutId ?? other };
      return record.tmuxSession;
    },
  });
  return { launches, stops, map, move: (accountId = 'b', reactive = false) => refresh.refreshSession({
    sessionName: 'work', accountId, configHome: home(accountId), callerClass: reactive ? 'reactive-swap' : 'interactive-refresh',
  }) };
}

describe('Codex moves', () => {
  it('reopens only the live thread after reload and carries the last turn back despite a newer timestamp', async () => {
    write('a');
    write('a', meta(other) + turn, other);
    const f = fixture({ onLaunch: map => {
      expect(map.getMove?.(2, 'codex-cli', () => undefined)).toBeUndefined();
      expect(map.getMove?.(1, 'claude-code', () => undefined)).toBeUndefined();
      expect(map.getMove?.(1, 'codex-cli', () => undefined)).toBeUndefined();
    } });
    f.map.save(1, other, 'work');
    expect(await f.move()).toMatchObject({ ok: true, conversationCarried: true });
    fs.appendFileSync(file('b'), turn);
    fs.utimesSync(file('a'), new Date(), new Date(Date.now() + 50000));
    expect(await f.move('a')).toMatchObject({ ok: true, conversationCarried: true });
    expect(f.launches).toEqual([id, id]);
    expect(fs.existsSync(file('b', other))).toBe(false);
    expect(fs.readFileSync(file('a'), 'utf8')).toBe(meta(id) + turn + turn);
  });

  it.each(['missing', 'unreadable', 'partial', 'wrong header', 'different topic', 'shared id', 'no id', 'framework switch', 'divergent target'])(
    'refuses before stopping for %s', async problem => {
      write('a', meta(other) + turn, other);
      if (problem === 'unreadable') fs.mkdirSync(file('a'));
      else if (problem !== 'missing') write('a', problem === 'partial' ? meta(id) + '{"type":' :
        problem === 'wrong header' ? meta(other) + turn : meta(id) + turn);
      if (problem === 'divergent target') write('b', meta(id) + '{}\n');
      const f = fixture({ recorded: problem === 'different topic' ? 2 : 1, duplicate: problem === 'shared id',
        thread: problem === 'no id' ? '' : id, framework: problem === 'framework switch' ? 'claude-code' : 'codex-cli' });
      f.map.save(1, other, 'work');
      expect(await f.move()).toMatchObject({ ok: false, code: 'conversation-not-carried' });
      expect(f.stops).toEqual([]);
    });

  it('keeps a longer destination only when it continues the source', async () => {
    write('a'); write('b', meta(id) + turn + turn);
    const f = fixture();
    expect(await f.move()).toMatchObject({ ok: true, conversationCarried: true });
    expect(fs.readFileSync(file('b'), 'utf8')).toBe(meta(id) + turn + turn);
    write('a', meta(id) + turn + '{');
    expect(await f.move('a')).toMatchObject({ ok: false, code: 'conversation-not-carried' });
  });

  it('uses an identical target and catches a final append at stop', async () => {
    write('a'); write('b');
    const f = fixture({ afterStop: () => fs.appendFileSync(file('a'), turn) });
    expect(await f.move()).toMatchObject({ ok: true, conversationCarried: true });
    expect(fs.readFileSync(file('b'), 'utf8')).toBe(meta(id) + turn + turn);
  });

  it('moves fresh at a quota wall even with an unrelated saved entry', async () => {
    const f = fixture();
    f.map.save(1, other, 'work');
    expect(await f.move('b', true)).toMatchObject({ ok: true, conversationCarried: false });
    expect(f.launches).toEqual([undefined]);
  });

  it.each(['a whole line', 'half a line, then its end'])('waits for what Codex still writes while it exits: %s', async kind => {
    write('a');
    const half = kind === 'a whole line' ? 0 : 12;
    const f = fixture({ afterStop: () => {
      fs.appendFileSync(file('a'), turn.slice(0, half));
      setTimeout(() => fs.appendFileSync(file('a'), turn.slice(half)), 100);
    } });
    expect(await f.move()).toMatchObject({ ok: true, conversationCarried: true });
    expect(f.launches).toEqual([id]);
    expect(fs.readFileSync(file('b'), 'utf8')).toBe(meta(id) + turn + turn);
  });

  it('continues from the copy made before the stop, unverified, when the last line never ends', async () => {
    write('a');
    const f = fixture({ afterStop: () => fs.appendFileSync(file('a'), '{') });
    const result = await f.move();
    expect(result).toMatchObject({ ok: true });
    expect('conversationCarried' in result).toBe(false);
    expect(f.launches).toEqual([id]);
    expect(fs.readFileSync(file('b'), 'utf8')).toBe(meta(id) + turn);
  });

  it('does not claim a different thread that came up, or move an unbound session', async () => {
    write('a');
    const pending = fixture({ bound: '' });
    const result = await pending.move();
    expect(pending.launches).toEqual([id]);
    expect('conversationCarried' in result).toBe(false);
    const unbound = fixture({ topic: null });
    expect(await unbound.move()).toMatchObject({ ok: false, code: 'not_telegram_bound' });
    expect(unbound.stops).toEqual([]);
    expect(await fixture({ bound: other }).move()).toMatchObject({ ok: true, conversationCarried: false });
  });

  it('keeps the Claude pointer separate when a topic changes framework', async () => {
    const topics = new TopicResumeMap(root, root, writeTmuxStub(root, ['work']));
    topics.save(1, other, 'claude');
    const live = new Map([[1, { sessionName: 'work', framework: 'codex-cli', claudeSessionId: id }]]);
    await topics.refreshResumeMappingsAsync(live, () => live, new AbortController().signal, async () => true);
    expect(topics.getEntryRaw(1)?.uuid).toBe(other);
    expect(topics.getForFramework(1, 'codex-cli')).toBeNull();
  });

  it('does not claim thread continuity in the device-limit log', async () => {
    const logs: string[] = [];
    await new DeviceLimitSessionMover({
      listSessions: () => [{ name: 'work', tmuxSession: 'work', subscriptionAccountId: 'a', protected: false }],
      isBenched: () => true, swap: async () => ({ swapped: true, reason: 'swapped-without-conversation' }),
      logger: { log: m => logs.push(m), warn: m => logs.push(m) },
    }).moveOff('a');
    expect(logs.length).toBe(1);
    expect(/resumed|preserved/i.test(logs[0])).toBe(false);
  });

  it('does not claim thread continuity in the proactive log', async () => {
    const logs: string[] = [];
    const now = Date.now();
    const monitor = new ProactiveSwapMonitor({
      listAccounts: () => ['a', 'b'].map(account => ({ id: account, framework: 'codex-cli', status: 'active',
        configHome: home(account), provider: 'openai', lastQuota: { source: 'oauth-usage-endpoint-fallback', sevenDay: { utilizationPct: account === 'a' ? 90 : 10, resetsAt: new Date(now + 600000).toISOString() } } })) as never,
      listRunningSessions: () => [{ sessionName: 'work', accountId: 'a' }],
      resolveDefaultAccountId: async () => null, now: () => now,
      swap: async () => ({ swapped: true, toAccountId: 'b', reason: 'swapped-resume-unverified' }),
      logger: { log: m => logs.push(m), warn: m => logs.push(m) },
    });
    expect((await monitor.evaluate()).swapped).toEqual(['work']);
    expect(/resumed|preserved/i.test(logs.join(' '))).toBe(false);
  });

  it('does not report a resume on a bare refresh acknowledgement', async () => {
    for (const carried of [undefined, false, true]) {
      const logs: string[] = [];
      const sched = new QuotaAwareScheduler({
        listAccounts: () => ['a', 'b'].map(account => ({ id: account, framework: 'codex-cli', provider: 'openai',
          status: 'active', configHome: home(account) })) as never,
        refreshFn: async () => ({ ok: true, conversationCarried: carried }),
        logger: { log: m => logs.push(m), warn: m => logs.push(m) },
      });
      const result = await sched.onQuotaPressure({ sessionName: 'work', exhaustedAccountId: 'a', nowMs: Date.now(), targetAccountId: 'b' });
      expect(result.reason).toBe(carried === true ? 'swapped-and-resumed' : carried === false ? 'swapped-without-conversation' : 'swapped-resume-unverified');
      expect(/preserved|resumed/i.test(logs.join(' '))).toBe(false);
    }
  });
});
