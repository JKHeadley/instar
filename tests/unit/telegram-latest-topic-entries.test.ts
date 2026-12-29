import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// The conversation list asked getTopicHistory(topic, 1) for every topic mapping; a topic outside
// the tail cache cost a full synchronous read of the log, so a Laptop with 508 named-only topics
// and a 30 MB log stalled for tens of seconds (2026-11-27). Previews now come from a per-topic
// newest-entry index built in the background, never from the log on the request path.
describe('latest topic entries for list previews', () => {
  let dir: string; let adapter: TelegramAdapter; let logPath: string;
  afterEach(async () => { vi.restoreAllMocks(); await adapter?.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'latest-topic-entries test cleanup' }); });

  function setup(write: (fd: number) => void): void {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-latest-'));
    adapter = new TelegramAdapter({ token: 't', chatId: '-100123', pollIntervalMs: 100 }, dir);
    logPath = (adapter as unknown as { messageLogPath: string }).messageLogPath;
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    const fd = fs.openSync(logPath, 'w');
    try { write(fd); } finally { fs.closeSync(fd); }
  }
  const line = (o: Record<string, unknown>) => JSON.stringify(o) + '\n';
  const ts = (m: number) => new Date(Date.UTC(2026, 10, 27, 0, 0, m)).toISOString();

  const work = (id: number, at = ts(5)) => {
    const answer = adapter.topicWorkEvidence?.(id, at);
    return answer === undefined ? undefined : answer === true;
  };
  const outgoing = (id: number, messageId: number) => ({
    topicId: id, messageId, text: 'The run finished.', timestamp: ts(5), fromUser: false, provenance: 'agent',
  });

  it('guards system topics and Work projects before consulting Telegram history', () => {
    setup(() => {});
    const source = fs.readFileSync('src/server/AgentServer.ts', 'utf8');
    const wiring = source.slice(source.indexOf('telegramLeader:'), source.indexOf('telegramTopics: options.telegram'));
    for (const field of ['agent-attention-topic', 'agent-attention-history', 'agent-updates-topic',
      'chief-of-staff-topic', 'getLifelineTopicId', 'readRegistryTopics', 'couldNotCheck', 'tg.topicWorkEvidence', 'telegramHumanHistory', 'topicHasHuman', 'holdsLease']) {
      expect(wiring).toContain(field);
    }
  });

  it('a send-only start learns the newest messages by itself, before any list asks', async () => {
    setup(fd => fs.writeSync(fd, line(outgoing(12, 20))));
    adapter.startSendOnlyMaintenance();
    await vi.waitFor(() => expect((adapter as unknown as { latestEntryIndex: Map<number, unknown> | null }).latestEntryIndex).not.toBeNull());
    expect(adapter.latestTopicEntries([12]).get(12)).toMatchObject({ messageId: 20 });
  });

  it('keeps the peer human veto across a restart without saving messages', async () => {
    setup(fd => fs.writeSync(fd, line(outgoing(2, 9)) + line(outgoing(12, 20))));
    expect(adapter.humanTopicHistory?.has(12)).toBe(false);
    adapter.humanTopicHistory.remember([{ id: 12, machine: 'peer' }, { id: 12, machine: 'peer' }]);
    const file = path.join(dir, 'telegram-human-topics.json');
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual([{ id: 12, machine: 'peer' }]);
    await adapter.stop();
    adapter = new TelegramAdapter({ token: 't', chatId: '-100123', pollIntervalMs: 100 }, dir);
    expect(adapter.humanTopicHistory.has(12)).toBe(true);
    expect(adapter.humanTopicHistory.has(13)).toBe(false);
    await adapter.stop();
    fs.writeFileSync(file, 'broken');
    adapter = new TelegramAdapter({ token: 't', chatId: '-100123', pollIntervalMs: 100 }, dir);
    expect(adapter.humanTopicHistory.has(13)).toBe(true);
  });

  it('distinguishes shorter automation history from a human line and a question', async () => {
    const automatic = (id: number) => ({ ...outgoing(id, id + 10), provenance: 'automation' });
    setup(fd => fs.writeSync(fd, [automatic(2), automatic(15), { ...automatic(16), text: 'Ready?' },
      { ...automatic(17), via: 'mobile-device', fromUser: true, provenance: 'user' }, automatic(17)].map(line).join('')));
    await adapter.buildLatestEntryIndex();
    expect(adapter.topicWorkEvidence?.(2, ts(5))).toBe('partial-agent');
    expect(adapter.topicWorkEvidence(15, ts(5))).toBe(true);
    expect(adapter.topicWorkEvidence(16, ts(5))).toBe(false);
    expect(adapter.topicWorkEvidence(17, ts(5))).toBe('human');
  });

  it('says where a person wrote only once the whole log is read, from its first line on, and never past a line it cannot read', async () => {
    const lines = [{ ...outgoing(2, 9), timestamp: ts(1) }, { ...outgoing(11, 20), fromUser: true, provenance: 'user' }].map(line).join('');
    setup(fd => fs.writeSync(fd, lines));
    expect(adapter.topicHistoryScan?.()).toBeNull();
    await adapter.buildLatestEntryIndex();
    expect(adapter.topicHistoryScan?.()).toEqual({ humans: new Set([11]), from: ts(1) });
    await adapter.stop();
    fs.appendFileSync(logPath, '{"topicId": 13, "text"\n');
    adapter = new TelegramAdapter({ token: 't', chatId: '-100123', pollIntervalMs: 100 }, dir);
    await adapter.buildLatestEntryIndex();
    expect(adapter.topicHistoryScan?.()).toBeNull();
  });

  it('requires an unbroken agent history with a retained prefix before the topic', async () => {
    setup(fd => {
      fs.writeSync(fd, line(outgoing(2, 9)));
      fs.writeSync(fd, line({ ...outgoing(11, 20), fromUser: true, provenance: 'user' }));
      for (let n = 21; n < 1030; n++) fs.writeSync(fd, line(outgoing(11, n)));
      fs.writeSync(fd, line({ ...outgoing(12, 1030), answers: ['Yes'] }));
      fs.writeSync(fd, line({ ...outgoing(13, 1031), text: 'Which day?' }));
      fs.writeSync(fd, line({ ...outgoing(14, 1032), provenance: undefined }));
      fs.writeSync(fd, line(outgoing(15, 1033)));
    });
    expect(work(15)).toBeFalsy();
    await adapter.buildLatestEntryIndex();
    expect(work(15)).toBe(true);
    for (const id of [2, 11, 12, 13, 14, 16]) expect(work(id)).toBe(false);
    expect(work(15, ts(6))).toBe(false);
  });

  it('revokes agent-only evidence on a human append during or after indexing', async () => {
    setup(fd => fs.writeSync(fd, [outgoing(2, 9), outgoing(11, 20), outgoing(12, 21)].map(line).join('')));
    const build = adapter.buildLatestEntryIndex();
    const remember = (adapter as unknown as { rememberLoggedEntry(e: unknown, k: string): void }).rememberLoggedEntry.bind(adapter);
    remember({ ...outgoing(11, 22), fromUser: true }, 'in:11:22');
    await build;
    expect(work(11)).toBe(false);
    expect(work(12)).toBe(true);
    remember({ ...outgoing(12, 23), fromUser: true }, 'in:12:23');
    remember(outgoing(12, 24), 'out:12:24');
    expect(work(12)).toBe(false);
  });

  it('keeps topics visible when a line in the retained history is unreadable', async () => {
    setup(fd => fs.writeSync(fd, line(outgoing(2, 9)) + 'broken\n' + line(outgoing(12, 20))));
    await adapter.buildLatestEntryIndex();
    expect(work(12)).toBe(false);
  });

  it('answers unknown before the build and the newest entry per topic after it, without reading the log on the request', async () => {
    setup((fd) => {
      fs.writeSync(fd, line({ topicId: 1, messageId: 1, text: 'old one', timestamp: ts(1), fromUser: true }));
      fs.writeSync(fd, line({ channelId: 2, messageId: 2, text: 'shared-writer two', timestamp: ts(2), fromUser: false }));
      fs.writeSync(fd, line({ topicId: 1, messageId: 3, text: 'new one', timestamp: ts(3), fromUser: true }));
      fs.writeSync(fd, 'not json\n');
    });
    const whole = vi.spyOn(fs, 'readFileSync');
    const sync = vi.spyOn(fs, 'readSync');
    const first = adapter.latestTopicEntries([1, 2, 3]);
    expect([...first.values()]).toEqual([undefined, undefined, undefined]);
    expect(whole.mock.calls.some(([p]) => p === logPath)).toBe(false);
    expect(sync).not.toHaveBeenCalled();
    await adapter.buildLatestEntryIndex();
    const after = adapter.latestTopicEntries([1, 2, 3]);
    expect(after.get(1)?.text).toBe('new one');
    expect(after.get(2)?.text).toBe('shared-writer two');
    expect(after.get(3)).toBeNull();
    expect(whole.mock.calls.some(([p]) => p === logPath)).toBe(false);
  });

  it('keeps an entry logged while the build runs over the older one in the file', async () => {
    setup((fd) => { fs.writeSync(fd, line({ topicId: 7, messageId: 1, text: 'from the file', timestamp: ts(1), fromUser: true })); });
    const build = adapter.buildLatestEntryIndex();
    const remember = (adapter as unknown as { rememberLoggedEntry(e: unknown, k: string): void }).rememberLoggedEntry.bind(adapter);
    remember({ topicId: 7, messageId: 99, text: 'logged during the build', timestamp: ts(9), fromUser: true }, 'in:7:99');
    await build;
    expect(adapter.latestTopicEntries([7]).get(7)?.text).toBe('logged during the build');
    remember({ topicId: 7, messageId: 100, text: 'logged after', timestamp: ts(10), fromUser: true }, 'in:7:100');
    expect(adapter.latestTopicEntries([7]).get(7)?.text).toBe('logged after');
  });

  it('builds an empty index when there is no log', async () => {
    setup(() => {});
    SafeFsExecutor.safeRmSync(logPath, { force: true, operation: 'latest-topic-entries missing-log case' });
    await adapter.buildLatestEntryIndex();
    expect(adapter.latestTopicEntries([1]).get(1)).toBeNull();
  });

  it('heartbeat: building the index over a 30 MB log never blocks the event loop for long', async () => {
    const pad = 'x'.repeat(500);
    setup((fd) => {
      let chunk = '';
      for (let i = 0; i < 55_000; i++) { // about 30 MB across 600 topics
        chunk += line({ topicId: i % 600, messageId: i, text: pad, timestamp: ts(i % 60), fromUser: i % 2 === 0 });
        if (chunk.length > 1_000_000) { fs.writeSync(fd, chunk); chunk = ''; }
      }
      if (chunk) fs.writeSync(fd, chunk);
    });
    expect(fs.statSync(logPath).size).toBeGreaterThan(29 * 1024 * 1024);
    let last = performance.now(); let maxGap = 0;
    const beat = setInterval(() => { const now = performance.now(); maxGap = Math.max(maxGap, now - last); last = now; }, 5);
    try {
      const started = performance.now();
      await adapter.buildLatestEntryIndex();
      const took = performance.now() - started;
      console.log(`[heartbeat] 30 MB index build took ${took.toFixed(0)} ms; largest event-loop gap ${maxGap.toFixed(1)} ms`);
    } finally { clearInterval(beat); }
    // One 1 MB chunk is parsed per turn of the loop; a whole-file synchronous read and parse of
    // 30 MB took about a second. Generous bound so slow CI hosts pass while a regression fails.
    expect(maxGap).toBeLessThan(250);
    const entries = adapter.latestTopicEntries(Array.from({ length: 600 }, (_, i) => i));
    expect([...entries.values()].every((e) => e && typeof e.timestamp === 'string')).toBe(true);
  });
});
