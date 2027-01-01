/**
 * A message for a conversation whose last session did not end on purpose starts it once, and
 * the running retry delivers it. Real store, router, address lookup, retry manager and stored
 * limits. The sessions are made up and the start is a stand-in: nothing is really started.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { DeliveryRetryManager } from '../../src/messaging/DeliveryRetryManager.js';
import { resolveSessionTarget } from '../../src/messaging/sessionAddressResolver.js';
import { MessageWaker, OperatorStopTimes, type WakeSession } from '../../src/messaging/wakeForMessage.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MINUTE = 60_000, HOUR = 60 * MINUTE;
const NOT_NOW = 'no session holds it right now';
const TOLD = 'Do not open another session for it; send again after they have written there. The server will retry';
/** The owner's stop as the sender reads it, in this machine's own time. */
const stoppedAt = (ms: number, day: boolean) => {
  const d = new Date(ms), two = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  return `The owner stopped this conversation at ${day ? `${date} ` : ''}${two(d.getHours())}:${two(d.getMinutes())}. ${TOLD}`;
};

describe('a message starts a conversation that was not closed on purpose', () => {
  let dir: string, store: MessageStore, router: MessageRouter, retry: DeliveryRetryManager, waker: MessageWaker;
  let sessions: WakeSession[], typed: Array<{ to: string; text: string }>, starts: Array<{ key: string; brief: string; since?: string }>, chief: string[];
  let clock: number, uptime: number, machineStart: number, wroteAt: number;
  let places: { max: number; running: number }, project: () => { paused: boolean; closed: boolean };
  let listed: Record<string, number>;
  let startPath: boolean, comesUp: boolean, held: Promise<void> | undefined, stops: OperatorStopTimes;
  const wakes = () => path.join(dir, 'state', 'wakes.json');
  const stopFile = () => path.join(dir, 'state', 'stops.json');
  let keys: 'typed' | 'refused' | 'unknown' = 'typed';
  const iso = (ms: number) => new Date(ms).toISOString();

  /** A new waker over the same files: what a server restart leaves. */
  const serverStarts = () => {
    stops = new OperatorStopTimes(stopFile(), () => clock);
    waker = new MessageWaker({
      file: wakes(), prefix: 'demo', sessions: () => sessions, now: () => clock, topicForListedName: (name) => listed[name] ?? null,
      machineStartMs: () => machineStart, serverUptimeMs: () => uptime,
      project: () => project(), lastStop: (t) => stops.lastStop(t), operatorWroteAt: () => wroteAt,
      places: () => places, tellChief: (t) => { chief.push(t); },
      start: () => (startPath ? async (key, brief, opts) => {
        starts.push({ key, brief, since: opts?.since });
        await held;
        if (comesUp) running(Number(key.split(':')[1]), `demo-again-${starts.length}`);
        return { started: true, reason: 'started its session' };
      } : undefined),
    });
  };
  const closed = (topic: number, over: Partial<WakeSession> = {}) => sessions.push({
    id: `old-${topic}`, name: `part-${topic}`, tmuxSession: `demo-part-${topic}`, telegramTopicId: topic, status: 'completed',
    startedAt: iso(clock - 10 * HOUR), endedAt: iso(clock - 2 * HOUR), endedReason: 'reaped-idle', ...over,
  });
  const running = (topic: number | undefined, tmuxSession: string, startedAt = clock) => sessions.push({
    id: `id-${tmuxSession}`, name: tmuxSession, tmuxSession, telegramTopicId: topic, status: 'running', startedAt: iso(startedAt),
  });
  const send = (session: string, over: { from?: string; report?: boolean; type?: 'handoff' | 'delivery-notice' | 'alert' | 'response' | 'wellness'; priority?: 'medium' | 'critical'; text?: string } = {}) => router.send(
    { agent: 'demo', session: over.from ?? 'demo-sender', machine: 'here' }, { agent: 'demo', session, machine: 'local' },
    over.type ?? 'handoff', over.priority ?? 'medium', 'A made-up question', over.text ?? `Made-up text for ${session}`, over.report ? { report: true } : undefined);

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wake-'));
    clock = Date.now(); uptime = HOUR; machineStart = clock - 100 * HOUR; wroteAt = 0;
    listed = {}; sessions = []; typed = []; starts = []; chief = []; startPath = true; comesUp = true; held = undefined;
    places = { max: 40, running: 10 }; project = () => ({ paused: false, closed: false });
    running(undefined, 'demo-sender', clock - HOUR);
    store = new MessageStore(path.join(dir, 'messages')); await store.initialize();
    const isUp = (name: string) => sessions.some((s) => s.tmuxSession === name && s.status === 'running');
    const delivery = new MessageDelivery(new MessageFormatter(), {
      acceptsDuplicateReport: (_name, topic) => stops.lastStop(topic) === 0,
      getForegroundProcess: () => 'bash', isSessionAlive: isUp, hasActiveHumanInput: () => false,
      isSessionGeneration: (name, id) => sessions.some((s) => s.tmuxSession === name && s.id === id && s.status === 'running'),
      sendKeys: (to, text) => { if (keys !== 'typed') return false; typed.push({ to, text }); return true; },
      consumeRefusedBeforeTyping: () => keys === 'refused',
    });
    serverStarts();
    router = new MessageRouter(store, delivery, {
      localAgent: 'demo', localMachine: 'here', serverUrl: 'http://localhost:0', isOwnSession: isUp,
      resolveSession: (target, asOf) => resolveSessionTarget(target, { sessions, prefix: 'demo', asOf, sessionNameForTopic: () => null, isStandingDown: () => false, topicForListedName: (name) => listed[name] ?? null }),
      waker: { noteSent: (e) => waker.noteSent(e), consider: (e) => waker.consider(e) },
    });
    retry = new DeliveryRetryManager(store, delivery, {
      agentName: 'demo', isLocalEnvelope: () => true,
      isPinnedSessionLive: (name, id) => sessions.some((s) => s.tmuxSession === name && s.id === id && s.status === 'running'),
      redeliverUnresolved: (envelope, claim) => router.redeliverSameAgentLocal(envelope, claim),
    });
  });
  afterEach(async () => {
    retry.stop(); await store.destroy();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/message-starts-closed-conversation.test.ts' });
  });

  it('keeps one duplicate notice and never retypes an uncertain answer after return', async () => {
    const to = { machineId: 'here', session: 'demo-topic-42' };
    running(42, to.session, clock - HOUR);
    const notice = () => router.sendDuplicateReport?.(to, 42, 'copy-a', undefined, clock);
    const [one, two] = await Promise.all([notice(), notice()]);
    expect(typed).toHaveLength(1);
    expect(one.messageId).toBe(two.messageId);
    expect(typed[0].text).toContain(iso(clock));
    await router.sendDuplicateReport(to, 42, 'copy-a', undefined, clock, true);
    expect(typed[1].text).toContain('A background program was ended');
    keys = 'unknown';
    const first = await router.sendDuplicateReport(to, 42, 'copy-a', 'The gate is painted.');
    expect(first.phase).toBe('failed');
    keys = 'typed';
    const again = await router.sendDuplicateReport(to, 42, 'copy-a', 'The gate is painted.');
    expect(again.messageId).toBe(first.messageId);
    await retry.runRecoveryCycle();
    expect(typed).toHaveLength(2);
    stops.record(42);
    const stopped = await router.sendDuplicateReport(to, 42, 'copy-a', 'The fence is painted.');
    expect(stopped.phase).toBe('failed');
    expect(typed).toHaveLength(2);
    expect(starts).toHaveLength(0);
  });

  it('starts it once and the running retry delivers the message to the new session exactly once', async () => {
    closed(501);
    const sent = await send('demo-part-501');
    expect(sent.phase).toBe('received');
    expect(sent.notice).toContain('it is being started for this message');
    expect(starts.map((s) => s.key)).toEqual(['telegram:501']);
    expect(starts[0].brief).toContain('Do not write to the person about this start');
    expect(starts[0].brief).not.toContain('Made-up text');
    expect(typed).toHaveLength(0);
    await retry.runRecoveryCycle();
    await retry.runRecoveryCycle();
    expect(typed.map((t) => t.to)).toEqual(['demo-again-1']);
    expect(typed[0].text).toContain('Made-up text for demo-part-501');
    expect((await store.get(sent.messageId))?.delivery.phase).toBe('delivered');
    expect(starts).toHaveLength(1);
  });

  it('is not started by a message sent as a report, which carries that mark with it', async () => {
    closed(502);
    const report = await send('demo-part-502', { report: true });
    expect(report.notice).toContain(NOT_NOW);
    expect(report.notice).toContain('Reports do not request a conversation start');
    expect((await store.get(report.messageId))?.delivery.refusalDetail).toContain('omit report:true');
    expect(starts).toHaveLength(0);
    expect((await store.get(report.messageId))?.message.report).toBe(true);
    expect(typed).toHaveLength(0);
    const notice = await send('demo-part-502', { type: 'delivery-notice', report: true });
    expect(notice.notice).not.toContain('omit report:true');
    expect(starts).toHaveLength(0);
    const question = await send('demo-part-502');
    expect((await store.get(question.messageId))?.message.report).toBeUndefined();
    expect(starts).toHaveLength(1);
  });

  it('delivers a report to a valid running holder without no-start advice', async () => {
    running(503, 'demo-part-503', clock - HOUR);
    const sent = await send('demo-part-503', { report: true });
    expect(sent.phase).toBe('delivered');
    expect(sent.notice ?? '').not.toContain('Reports do not request');
    expect(typed.map((t) => t.to)).toEqual(['demo-part-503']);
    expect(starts).toHaveLength(0);
  });

  describe('a report to a running session waits for its next letter', () => {
    const TO = 'demo-part-601';
    const phase = async (id: string) => (await store.get(id))?.delivery.phase;
    const later = (minutes: number) => { vi.setSystemTime(Date.now() + minutes * MINUTE); clock = Date.now(); };
    let holdMinutes: number, failed: string[];
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      holdMinutes = 60; failed = [];
      Object.assign((router as any).config, { reportHoldMinutes: () => holdMinutes, onDeliveryFailure: (e: { message: { id: string } }) => { failed.push(e.message.id); } });
      running(601, TO, clock - HOUR);
    });
    afterEach(() => { vi.useRealTimers(); keys = 'typed'; });

    it('the letter brings all that wait in one text, oldest first, and the next letter comes alone', async () => {
      const first = await send(TO, { report: true, text: 'Made-up report one.' });
      expect(typed).toEqual([]);
      expect(first).toMatchObject({ phase: 'received', heldUntil: new Date(Date.now() + HOUR).toISOString() });
      expect(first.notice).toMatch(/^This report waits and arrives with the next letter to that session, at the latest at \d\d:\d\d\. Do not send it again\.$/);
      later(1);
      const second = await send(TO, { report: true, text: 'Made-up report two.' });
      running(602, 'demo-part-602', clock - HOUR);
      const elsewhere = await send('demo-part-602', { report: true, text: 'For somebody else.' });
      later(1);
      const letter = await send(TO, { text: 'A made-up task.' });
      expect(typed.map((t) => t.to)).toEqual([TO]);
      const places = ['Made-up report one.', 'Made-up report two.', 'A made-up task.', 'Reply: '].map((part) => typed[0].text.indexOf(part));
      expect(places.every((at, i) => at > (places[i - 1] ?? 0))).toBe(true);
      expect(typed[0].text.split('Reply: ')).toHaveLength(2);
      expect(typed[0].text).toContain(first.messageId);
      expect(typed[0].text).not.toContain('For somebody else.');
      for (const sent of [first, second, letter]) expect(await phase(sent.messageId)).toBe('delivered');
      expect(await phase(elsewhere.messageId)).toBe('received');
      await send(TO, { text: 'One more task.' });
      expect(typed[1].text).not.toContain('Made-up report');
    });

    it('without a letter all come once the oldest has waited an hour, also after a server restart', async () => {
      await send(TO, { report: true, text: 'Made-up report one.' });
      later(20);
      await send(TO, { report: true, text: 'Made-up report two.' });
      await store.destroy();
      store = new MessageStore(path.join(dir, 'messages')); await store.initialize();
      router = new MessageRouter(store, (router as any).delivery, (router as any).config);
      retry = new DeliveryRetryManager(store, (retry as any).delivery, (retry as any).config);
      later(39);
      await retry.runRecoveryCycle();
      expect(typed).toEqual([]);
      later(2);
      await retry.runRecoveryCycle();
      expect(typed).toHaveLength(1);
      expect(typed[0].text).toMatch(/Made-up report one\.[\s\S]*Made-up report two\./);
      later(60);
      await retry.runRecoveryCycle();
      expect(typed).toHaveLength(1);
    });

    it('no letter waits for the first read of all stored letters after a restart, and the reports of before still arrive', async () => {
      await send(TO, { report: true, text: 'Made-up report one.' });
      await store.destroy();
      store = new MessageStore(path.join(dir, 'messages')); await store.initialize();
      router = new MessageRouter(store, (router as any).delivery, (router as any).config);
      let readAll!: () => void, reads = 0;
      const goOn = new Promise<void>((done) => { readAll = done; });
      const unfinished = store.queryUnfinishedInbox.bind(store);
      store.queryUnfinishedInbox = async (agent) => { reads++; await goOn; return unfinished(agent); };
      store.queryUnfinishedFromIndex = async () => []; // as with an index that is gone
      expect((await send(TO, { text: 'A made-up task.' })).phase).toBe('delivered');
      const second = await send(TO, { report: true, text: 'Made-up report two.' });
      expect(await phase(second.messageId)).toBe('received');
      await send(TO, { text: 'Another task.' });
      expect(typed[0].text).not.toContain('Made-up report');
      expect(typed[1].text).toContain('Made-up report two.');
      readAll();
      await (router as any).heldReportsRead;
      await send(TO, { text: 'One more task.' });
      expect(typed[2].text).toContain('Made-up report one.');
      expect(typed[2].text).not.toContain('Made-up report two.');
      expect(reads).toBe(1);
    });

    it('a great many characters arrive as several texts in one go, none left out', async () => {
      for (const word of ['one', 'two', 'three']) { await send(TO, { report: true, text: `Made-up report ${word}.${'x'.repeat(15_000)}` }); later(1); }
      await send(TO, { text: 'A made-up task.' });
      expect(typed.map((t) => t.text.match(/Made-up report \w+|A made-up task/g))).toEqual([['Made-up report one', 'Made-up report two'], ['Made-up report three', 'A made-up task']]);
    });

    it('a report whose own time is shorter arrives before it ends', async () => {
      const sent = await send(TO, { report: true, type: 'response' });
      expect(await phase(sent.messageId)).toBe('received');
      later(11);
      await retry.runRecoveryCycle();
      expect(await phase(sent.messageId)).toBe('delivered');
      expect(failed).toEqual([]);
    });

    it('it goes on to the next session of a conversation that restarted meanwhile', async () => {
      const sent = await send(TO, { report: true, text: 'Made-up report one.' });
      sessions.find((s) => s.tmuxSession === TO)!.status = 'completed';
      later(1);
      running(601, 'demo-part-601-again');
      later(1);
      await send(TO, { text: 'A made-up task.' });
      expect(typed.map((t) => t.to)).toEqual(['demo-part-601-again']);
      expect(typed[0].text).toContain('Made-up report one.');
      expect(await phase(sent.messageId)).toBe('delivered');
    });

    it.each([
      ['no report', {}, 60], ['critical', { report: true, priority: 'critical' }, 60], ['an alert', { report: true, type: 'alert' }, 60],
      ['a delivery notice', { report: true, type: 'delivery-notice' }, 60], ['the setting at 0', { report: true }, 0],
    ] as const)('is typed at once: %s', async (_kind, over, minutes) => {
      holdMinutes = minutes;
      expect((await send(TO, over)).phase).toBe('delivered');
      expect(typed).toHaveLength(1);
    });

    it('a refused text leaves the report waiting; an uncertain one is told to its sender and never typed again', async () => {
      const sent = await send(TO, { report: true, text: 'Made-up report one.' });
      keys = 'refused';
      expect((await send(TO)).phase).toBe('failed');
      expect(await phase(sent.messageId)).toBe('received');
      keys = 'typed';
      await send(TO);
      expect(typed[0].text).toContain('Made-up report one.');
      expect(await phase(sent.messageId)).toBe('delivered');
      failed = [];
      const other = await send(TO, { report: true, text: 'Made-up report two.' });
      keys = 'unknown';
      const letter = await send(TO);
      keys = 'typed';
      await send(TO);
      expect(typed[1].text).not.toContain('Made-up report two.');
      expect(await phase(other.messageId)).toBe('failed');
      expect(failed.sort()).toEqual([other.messageId, letter.messageId].sort());
    });
  });

  describe('letters that the end of the server caught before they were typed', () => {
    const TO = 'demo-part-611';
    const later = (minutes: number) => { vi.setSystemTime(Date.now() + minutes * MINUTE); clock = Date.now(); };
    /** Saved, and the server ends before the mark that it is being typed. */
    const caught = async (to: string, over: Parameters<typeof send>[1] = {}) => {
      const pin = vi.spyOn(store, 'updateDelivery').mockRejectedValueOnce(new Error('the server ended here'));
      const sent = await send(to, over);
      pin.mockRestore();
      expect(sent.phase).toBe('sent');
      return sent.messageId;
    };
    const serverAgain = async () => {
      await store.destroy();
      store = new MessageStore(path.join(dir, 'messages')); await store.initialize();
      router = new MessageRouter(store, (router as any).delivery, (router as any).config);
    };
    beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); running(611, TO, clock - HOUR); });
    afterEach(() => { vi.useRealTimers(); });

    it('are typed once by the next start, the oldest first, and equal words once', async () => {
      const first = await caught(TO, { text: 'Made-up task one.' });
      later(1);
      const second = await caught(TO, { text: 'Made-up task two.' });
      later(1);
      const again = await caught(TO, { text: 'Made-up task one.' });
      later(57); // the first is 59 minutes old
      await serverAgain();
      await router.recoverPendingRelayed();
      await router.recoverPendingRelayed();
      expect(typed.map((x) => x.text.match(/Made-up task \w+/)?.[0])).toEqual(['Made-up task one', 'Made-up task two']);
      for (const id of [first, second]) expect((await store.get(id))?.delivery.phase).toBe('delivered');
      expect((await store.get(again))?.delivery.phase).toBe('failed');
    });

    it.each(['whole', 'broken'])('with a %s index: what it names does not wait for the read of all stored letters, and that read brings the rest', async (index) => {
      const file = path.join(dir, 'messages', 'index', 'inbox.jsonl');
      await caught(TO, { text: 'Made-up task one.' });
      later(1);
      await caught(TO, { text: 'Made-up task two.' });
      const named = fs.readFileSync(file, 'utf8');
      later(1);
      await caught(TO, { text: 'Made-up task three.' });
      later(1);
      await caught(TO, { text: 'Made-up task two.' });
      fs.writeFileSync(file, named); // the last two have no line
      later(1);
      await serverAgain();
      if (index === 'broken') store.queryUnfinishedFromIndex = async () => { throw new Error('made-up fault'); };
      const said = vi.spyOn(console, 'warn').mockImplementation(() => {});
      let readAll!: () => void;
      const goOn = new Promise<void>((done) => { readAll = done; });
      const all = store.queryUnfinishedInbox.bind(store);
      const waits = new Promise<void>((reached) => { store.queryUnfinishedInbox = async (agent) => { reached(); await goOn; return all(agent); }; });
      const texts = () => typed.map((x) => x.text.match(/Made-up task \w+/)?.[0]);
      const start = router.recoverPendingRelayed();
      await waits;
      expect(texts()).toEqual(index === 'whole' ? ['Made-up task one', 'Made-up task two'] : []);
      readAll();
      await start;
      expect(texts()).toEqual(['Made-up task one', 'Made-up task two', 'Made-up task three']);
      expect(said.mock.calls.flat().join(' ').includes('the index of letters cannot be read')).toBe(index === 'broken');
      said.mockRestore();
    });

    it('are left alone when they are older than an hour, out of time, for all, or saved by this run of the server', async () => {
      const old = await caught(TO);
      later(52); // 61 minutes old at the start
      const ended = await caught(TO, { type: 'wellness' });
      later(6);
      const all = (await send('*')).messageId;
      later(3);
      await serverAgain();
      later(1);
      const own = await caught(TO);
      await router.recoverPendingRelayed();
      expect(typed).toEqual([]);
      for (const id of [old, ended, all, own]) expect((await store.get(id))?.delivery.phase).toBe('sent');
    });
  });

  it('keeps the too-new-holder refusal alongside the factual report explanation', async () => {
    running(undefined, 'demo-new-holder', Date.now() + HOUR);
    const sent = await send('demo-new-holder', { report: true });
    expect(sent.notice).toContain('after this message was written');
    expect(sent.notice).toContain('delivery to that replacement is not allowed');
    expect(sent.notice).toContain('Reports do not request a conversation start');
    expect(starts).toHaveLength(0);
    expect(typed).toHaveLength(0);
  });

  it.each(['reaped-idle', 'idle-zombie', 'age-limit', 'boot-purge-dead'])('is started after the end %s', async (endedReason) => {
    closed(503, { endedReason });
    await send('demo-part-503');
    expect(starts).toHaveLength(1);
  });

  it.each(['operator-kill', 'manual-kill', 'sentinel-complete', 'quota-shed', 'superseded', 'process-exited', 'process-exited-during-startup', 'some-later-word'])('is not started after the end %s', async (endedReason) => {
    closed(504, { endedReason });
    const sent = await send('demo-part-504');
    expect(sent.notice).toContain(NOT_NOW);
    expect(sent.notice).not.toContain('start');
    expect(starts).toHaveLength(0);
  });

  it('is started after a lost process only when the machine itself started again meanwhile', async () => {
    machineStart = clock - 3 * HOUR;
    closed(505, { endedReason: 'process-exited' });
    closed(506, { endedReason: 'process-exited', startedAt: iso(clock - 2.5 * HOUR) });
    closed(507, { endedReason: 'process-exited', endedAt: iso(clock - 4 * HOUR) });
    closed(508, { endedReason: 'process-exited', endedAt: undefined });
    for (const t of [505, 506, 507, 508]) await send(`demo-part-${t}`);
    expect(starts.map((s) => s.key)).toEqual(['telegram:505']);
  });

  it('is not started for a job, a name without a conversation, or while its newest session runs', async () => {
    closed(509, { jobSlug: 'made-up-job' });
    closed(510, { telegramTopicId: undefined });
    closed(511);
    sessions.push({ ...sessions[sessions.length - 1], id: 'newer', tmuxSession: 'demo-newer', startedAt: iso(clock - HOUR), endedReason: 'operator-kill' });
    for (const t of [509, 510, 511]) await send(`demo-part-${t}`);
    await send('demo-never-heard-of');
    expect(starts).toHaveLength(0);
  });

  it('starts one conversation at most once an hour, also after a server restart', async () => {
    comesUp = false;
    closed(512);
    await send('demo-part-512');
    serverStarts();
    const again = await send('demo-part-512');
    expect(again.notice).toContain('a start was already tried for a waiting message within the last hour');
    expect(starts).toHaveLength(1);
    clock += HOUR + MINUTE;
    await send('demo-part-512');
    expect(starts).toHaveLength(2);
  });

  it('starts once for two messages at the same moment, and both arrive', async () => {
    closed(513);
    await Promise.all([send('demo-part-513'), send('demo-part-513')]);
    expect(starts).toHaveLength(1);
    await retry.runRecoveryCycle();
    expect(typed.map((t) => t.to)).toEqual(['demo-again-1', 'demo-again-1']);
  });

  it('starts six in an hour for all together, tells the Chief of Staff once, and keeps to it after a restart', async () => {
    for (let t = 520; t < 528; t++) closed(t);
    for (let t = 520; t < 525; t++) await send(`demo-part-${t}`);
    expect(chief).toHaveLength(0);
    await send('demo-part-525');
    expect(starts).toHaveLength(6);
    serverStarts();
    const seventh = await send('demo-part-526');
    expect(seventh.notice).toContain('6 conversations were already started');
    expect(starts).toHaveLength(6);
    expect(chief).toHaveLength(1);
    clock += HOUR + MINUTE;
    await send('demo-part-526');
    expect(starts).toHaveLength(7);
  });

  it('tells the Chief of Staff once an hour, also when the limit is reached again in between', async () => {
    for (let t = 550; t < 558; t++) closed(t);
    await send('demo-part-550');
    clock += 50 * MINUTE;
    for (let t = 551; t < 556; t++) await send(`demo-part-${t}`);
    expect(chief).toHaveLength(1);
    clock += 11 * MINUTE;
    await send('demo-part-556');
    expect(starts).toHaveLength(7);
    expect(chief).toHaveLength(1);
  });

  it('keeps three session places free', async () => {
    closed(530); closed(531);
    places = { max: 14, running: 11 };
    expect((await send('demo-part-530')).notice).toContain('too few session places are free');
    expect(starts).toHaveLength(0);
    places = { max: 14, running: 10 };
    let release!: () => void;
    held = new Promise((done) => { release = done; });
    await send('demo-part-531');
    expect(starts).toHaveLength(1);
    expect((await send('demo-part-530')).notice).toContain('too few session places are free');
    release();
  });

  describe('a message that finds no room waits for it', () => {
    let time: number;
    const given: string[] = [];
    /** Lets time pass and runs the retry every fifteen seconds, as the server does. */
    const passes = async (ms: number) => {
      for (const end = time + ms; time < end;) { time += 15_000; clock = time; await retry.runRecoveryCycle(); }
    };
    beforeEach(() => {
      time = clock; given.length = 0;
      vi.spyOn(Date, 'now').mockImplementation(() => time);
      (retry as unknown as { config: { onDeadLetter: (e: unknown, reason: string) => void } }).config.onDeadLetter = (_e, reason) => { given.push(reason); };
    });
    afterEach(() => { vi.restoreAllMocks(); });
    const phase = async (id: string) => (await store.get(id))?.delivery.phase;

    it('far longer than the usual minutes, also over a server restart, and is typed once when a place is free', async () => {
      closed(590);
      places = { max: 14, running: 11 };
      const sent = await send('demo-part-590');
      expect(sent.notice).toContain('It waits and is delivered as soon as there is room. Do not send it again.');
      await passes(HOUR);
      serverStarts();
      await passes(HOUR);
      expect(await phase(sent.messageId)).toBe('received');
      expect(starts).toHaveLength(0);
      places = { max: 14, running: 10 };
      await passes(5 * MINUTE);
      expect(starts.map((s) => s.key)).toEqual(['telegram:590']);
      expect(typed.map((t) => t.to)).toEqual(['demo-again-1']);
      expect((await store.get(sent.messageId))?.delivery.waitsForPlace).toBeUndefined();
      expect(given).toEqual([]);
    });

    it('two for one conversation both arrive, with one start', async () => {
      closed(591);
      places = { max: 14, running: 11 };
      await send('demo-part-591'); await send('demo-part-591');
      await passes(20 * MINUTE);
      places = { max: 14, running: 10 };
      await passes(5 * MINUTE);
      expect(starts).toHaveLength(1);
      expect(typed.map((t) => t.to)).toEqual(['demo-again-1', 'demo-again-1']);
    });

    it('the seventh in an hour is started when the hour is over', async () => {
      for (let t = 592; t < 599; t++) closed(t);
      for (let t = 592; t < 598; t++) await send(`demo-part-${t}`);
      const seventh = await send('demo-part-598');
      expect(seventh.notice).toContain('It waits and is delivered as soon as there is room');
      await passes(50 * MINUTE);
      expect(starts).toHaveLength(6);
      await passes(15 * MINUTE);
      expect(starts).toHaveLength(7);
      expect(await phase(seventh.messageId)).toBe('delivered');
    });

    it('is given up at its own time limit, and the sender hears why', async () => {
      closed(599);
      places = { max: 14, running: 11 };
      const sent = await send('demo-part-599');
      const envelope = (await store.get(sent.messageId))!;
      envelope.message.ttlMinutes = 30;
      await store.updateEnvelope(envelope);
      await passes(31 * MINUTE);
      expect(given).toHaveLength(1);
      expect(given[0]).toContain('there was no room until its time ran out');
      expect(given[0]).toContain('too few session places are free');
      expect(starts).toHaveLength(0);
    });

    it('a report waits for a sleeping conversation without starting it, and arrives when it runs again', async () => {
      closed(603);
      const first = await send('demo-part-603', { report: true });
      const second = await send('demo-part-603', { report: true });
      expect(first.notice).toContain('has not been delivered');
      expect(first.notice).toContain('It waits and is delivered when the conversation runs again. Do not send it again.');
      await passes(HOUR);
      expect(await phase(first.messageId)).toBe('received');
      expect(given).toEqual([]);
      running(603, 'demo-other-3');
      await passes(5 * MINUTE);
      expect(typed.map((x) => x.to)).toEqual(['demo-other-3', 'demo-other-3']);
      expect(await phase(second.messageId)).toBe('delivered');
      expect(starts).toHaveLength(0);
    });

    it('a report ends at its own time limit, and the sender hears why', async () => {
      closed(604);
      const sent = await send('demo-part-604', { report: true });
      const envelope = (await store.get(sent.messageId))!;
      envelope.message.ttlMinutes = 30;
      await store.updateEnvelope(envelope);
      await passes(31 * MINUTE);
      expect(given).toHaveLength(1);
      expect(given[0]).toContain('the conversation did not run again before its time ran out');
      expect(starts).toHaveLength(0);
    });

    it('a report waits for a conversation whose last session record is gone, and arrives when it runs again', async () => {
      listed['demo-part-606'] = 606;
      const sent = await send('demo-part-606', { report: true });
      expect(sent.phase).toBe('received');
      expect(sent.notice).toContain('when the conversation runs again');
      await passes(HOUR);
      running(606, 'demo-part-606');
      await passes(MINUTE);
      expect(typed.map((x) => x.to)).toEqual(['demo-part-606']);
      expect(await phase(sent.messageId)).toBe('delivered');
      expect(starts).toHaveLength(0);
    });

    it('an ordinary message for such a conversation starts nobody, waits, and is typed once when it runs', async () => {
      listed['demo-part-607'] = 607;
      const sent = await send('demo-part-607');
      expect(sent.phase).toBe('received');
      expect(sent.notice).toContain('It waits and is delivered when the conversation runs again');
      await passes(HOUR);
      expect(given).toEqual([]);
      running(607, 'demo-part-607');
      await passes(5 * MINUTE);
      expect(typed.map((x) => x.to)).toEqual(['demo-part-607']);
      expect(starts).toHaveLength(0);
      expect((await send('demo-stranger')).phase).toBe('failed');
    });

    it('and is given up at its own time limit with one notice when the conversation never runs', async () => {
      listed['demo-part-617'] = 617;
      await send('demo-part-617');
      stops.record(617);
      await passes(9 * HOUR);
      expect(given).toHaveLength(1);
      expect(given[0]).toContain('the conversation did not run again before its time ran out');
      expect(starts).toHaveLength(0);
      expect(typed).toHaveLength(0);
    });

    it('an ordinary message whose conversation runs again late in the few minutes is typed once, not given up', async () => {
      closed(608, { endedReason: 'sentinel-complete' });
      const sent = await send('demo-part-608');
      await passes(4 * MINUTE);
      expect(typed).toHaveLength(0);
      running(608, 'demo-back-1');
      await passes(10 * MINUTE);
      expect(typed.map((t) => t.to)).toEqual(['demo-back-1']);
      expect(given).toEqual([]);
      expect(starts).toHaveLength(0);
      expect((await store.get(sent.messageId))?.delivery.phase).toBe('delivered');
    });

    it('a message whose conversation stays away has one try shortly before the few minutes end, and one notice', async () => {
      closed(609, { endedReason: 'sentinel-complete' });
      await send('demo-part-609');
      const began = time, tries: number[] = [];
      const again = vi.spyOn(router, 'redeliverSameAgentLocal');
      for (let n = 0; n < 40; n++) {
        const before = again.mock.calls.length;
        await passes(15_000);
        if (again.mock.calls.length > before) tries.push(time - began);
      }
      expect(tries.filter((at) => at >= 4.5 * MINUTE)).toHaveLength(1);
      expect(tries.at(-1)).toBeLessThan(5 * MINUTE);
      expect(given).toHaveLength(1);
      expect(typed).toHaveLength(0);
    });

    it('a report for a role without a conversation is given up after the usual few minutes', async () => {
      closed(605, { telegramTopicId: undefined });
      const sent = await send('demo-part-605', { report: true });
      expect(sent.notice).toContain('The server will retry for a few minutes and then give up');
      await passes(8 * MINUTE);
      expect(given).toHaveLength(1);
    });

    it.each([
      ['paused', { paused: true, closed: false }, 'it is paused'],
      ['finished', { paused: false, closed: true }, 'has not been delivered'],
    ])('but not for a %s conversation: that one is given up after the usual few minutes', async (_name, state, words) => {
      closed(601);
      places = { max: 14, running: 11 };
      project = () => state;
      const sent = await send('demo-part-601');
      expect(sent.notice).toContain(words);
      expect(sent.notice).toContain('The server will retry for a few minutes and then give up');
      expect((await store.get(sent.messageId))?.delivery.waitsForPlace).toBeUndefined();
      await passes(8 * MINUTE);
      expect(given).toHaveLength(1);
      expect(given[0]).not.toContain('there was no room');
      expect(starts).toHaveLength(0);
    });

    it('goes to a session that somebody else opened meanwhile, and no longer counts as waiting', async () => {
      closed(602);
      places = { max: 14, running: 11 };
      const sent = await send('demo-part-602');
      expect((await store.get(sent.messageId))?.delivery.waitsForPlace).toBe(true);
      await passes(20 * MINUTE);
      running(602, 'demo-other-1');
      await passes(3 * MINUTE);
      expect(typed.map((t) => t.to)).toEqual(['demo-other-1']);
      expect((await store.get(sent.messageId))?.delivery.waitsForPlace).toBeUndefined();
      expect(starts).toHaveLength(0);
    });

    it('has the usual few minutes once there is room but the session does not come up', async () => {
      closed(600);
      places = { max: 14, running: 11 };
      comesUp = false;
      const sent = await send('demo-part-600');
      await passes(HOUR);
      places = { max: 14, running: 10 };
      await passes(4 * MINUTE);
      expect(starts).toHaveLength(1);
      expect(given).toEqual([]);
      await passes(5 * MINUTE);
      expect(await store.get(sent.messageId)).toBeNull();
      expect(given).toHaveLength(1);
    });
  });

  it('is not started when the operator stopped it before it was closed as idle, also after a server restart', async () => {
    closed(532); closed(533);
    const now = clock;
    clock = now - 5 * HOUR; stops.record(532); clock = now;
    await send('demo-part-532');
    serverStarts();
    const later = await send('demo-part-532');
    expect(later.notice).toContain(NOT_NOW);
    expect(starts).toHaveLength(0);
    await send('demo-part-533');
    expect(starts.map((s) => s.key)).toEqual(['telegram:533']);
  });

  it('is started when the operator wrote again after the stop, but not because of the stop message itself', async () => {
    closed(534);
    const now = clock, stoppedAt = now - 5 * HOUR;
    clock = stoppedAt; stops.record(534); clock = now;
    wroteAt = stoppedAt + 1_000;
    await send('demo-part-534');
    expect(starts).toHaveLength(0);
    wroteAt = stoppedAt + 30 * MINUTE;
    await send('demo-part-534');
    expect(starts.map((s) => s.since)).toEqual([iso(wroteAt)]);
  });

  it('is not started after a stop of everything, but is after a stop older than its last session', async () => {
    closed(535);
    const now = clock;
    clock = now - 5 * HOUR; stops.record(null); clock = now;
    await send('demo-part-535');
    expect(starts).toHaveLength(0);
    sessions.length = 1;
    closed(535, { startedAt: iso(now - 4 * HOUR) });
    await send('demo-part-535');
    expect(starts).toHaveLength(1);
  });

  it('is not started while paused, and the sender is told; a finished project stays closed', async () => {
    closed(536);
    project = () => ({ paused: true, closed: false });
    expect((await send('demo-part-536')).notice).toContain('it is paused');
    project = () => ({ paused: false, closed: true });
    expect((await send('demo-part-536')).notice).toContain(NOT_NOW);
    expect(starts).toHaveLength(0);
    project = () => ({ paused: false, closed: false });
    await send('demo-part-536');
    expect(starts).toHaveLength(1);
  });

  it('starts nothing when a fact cannot be read', async () => {
    closed(537);
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    const unreadable: Array<[() => void, () => void]> = [
      [() => { project = () => { throw new Error('made up'); }; }, () => { project = () => ({ paused: false, closed: false }); }],
      [() => fs.writeFileSync(stopFile(), '{ broken'), () => fs.writeFileSync(stopFile(), '{}')],
      [() => fs.writeFileSync(wakes(), '{ broken'), () => fs.writeFileSync(wakes(), '{"wakes":[]}')],
      [() => { places = { max: Number.NaN, running: 1 }; }, () => { places = { max: 40, running: 1 }; }],
      [() => { startPath = false; }, () => { startPath = true; }],
    ];
    for (const [spoil, mend] of unreadable) {
      spoil(); serverStarts();
      const sent = await send('demo-part-537');
      expect(sent.phase).toBe('received');
      expect(starts).toHaveLength(0);
      mend();
    }
    serverStarts();
    await send('demo-part-537');
    expect(starts).toHaveLength(1);
  });

  it('starts nothing after a stop that could not be stored, also after a restart, until the operator writes again', async () => {
    closed(538);
    const inTheWay = `${stopFile()}.${process.pid}.tmp`;
    const now = clock;
    fs.mkdirSync(inTheWay, { recursive: true });
    clock = now - 5 * HOUR; stops.record(999); clock = now;
    await send('demo-part-538');
    serverStarts();
    await send('demo-part-538');
    expect(starts).toHaveLength(0);
    SafeFsExecutor.safeRmSync(inTheWay, { recursive: true, force: true, operation: 'tests/integration/message-starts-closed-conversation.test.ts' });
    serverStarts();
    stops.record(998);
    await send('demo-part-538');
    serverStarts();
    await send('demo-part-538');
    expect(starts).toHaveLength(0);
    clock = now + 5 * MINUTE; wroteAt = clock;
    await send('demo-part-538');
    expect(starts).toHaveLength(1);
  });

  it('waits after a server start for what comes back by itself; a later pass of the retry starts it', async () => {
    closed(539);
    uptime = 89_000;
    await send('demo-part-539');
    expect(starts).toHaveLength(0);
    uptime = 91_000;
    await retry.runRecoveryCycle();
    expect(starts).toHaveLength(1);
  });

  it('lets the first message of a started session wake nobody, on every retry; a second one may', async () => {
    closed(540); closed(541); closed(542);
    await send('demo-part-540');
    const first = await send('demo-part-541', { from: 'demo-again-1' });
    expect(first.notice).toContain(NOT_NOW);
    await send('demo-part-542', { from: 'demo-again-1' });
    expect(starts.map((s) => s.key)).toEqual(['telegram:540', 'telegram:542']);
    serverStarts();
    const again = (await store.get(first.messageId))!;
    expect(waker.consider(again)).toBeNull();
    expect(starts).toHaveLength(2);
    await send('demo-part-541', { from: 'demo-again-1' });
    expect(starts.map((s) => s.key)).toEqual(['telegram:540', 'telegram:542', 'telegram:541']);
  });

  it('delivers the first message of a started session to a session that is awake', async () => {
    closed(543); running(544, 'demo-awake', clock - HOUR);
    await send('demo-part-543');
    const sent = await send('demo-awake', { from: 'demo-again-1' });
    expect(sent.phase).toBe('delivered');
    expect(typed.map((t) => t.to)).toEqual(['demo-awake']);
  });

  it('does not bar the session that replaces a started one', async () => {
    closed(545); closed(546);
    await send('demo-part-545');
    Object.assign(sessions[sessions.length - 1], { status: 'completed', endedAt: iso(clock + MINUTE), endedReason: 'operator-kill' });
    running(545, 'demo-replacement', clock + 2 * MINUTE);
    await send('demo-part-546', { from: 'demo-replacement' });
    expect(starts.map((s) => s.key)).toEqual(['telegram:545', 'telegram:546']);
  });

  describe('the sender hears that the owner stopped it', () => {
    /** Noon of a made-up day, so that a stop some hours earlier is always on the same day. */
    const atNoon = () => { clock = new Date(2031, 4, 14, 12, 0).getTime(); };
    const ownerStops = (topic: number | null, ago: number) => { const now = clock; clock = now - ago; stops.record(topic); clock = now; };

    it.each(['sentinel-complete', 'reaped-idle', 'process-exited', 'operator-kill'])('after a stop and the end %s, also after a server restart', async (endedReason) => {
      atNoon(); closed(560, { endedReason });
      ownerStops(560, 5 * HOUR);
      expect((await send('demo-part-560')).notice).toContain(stoppedAt(clock - 5 * HOUR, false));
      serverStarts();
      expect((await send('demo-part-560')).notice).toContain(stoppedAt(clock - 5 * HOUR, false));
      expect(starts).toHaveLength(0);
    });

    it('after a stop of everything', async () => {
      atNoon(); closed(561, { endedReason: 'sentinel-complete' });
      ownerStops(null, 5 * HOUR);
      expect((await send('demo-part-561')).notice).toContain(stoppedAt(clock - 5 * HOUR, false));
      expect(starts).toHaveLength(0);
    });

    it('with the day in front of the time when it was not today', async () => {
      atNoon(); closed(562, { endedReason: 'sentinel-complete', startedAt: iso(clock - 60 * HOUR), endedAt: iso(clock - 50 * HOUR) });
      ownerStops(562, 50 * HOUR);
      expect((await send('demo-part-562')).notice).toContain(stoppedAt(clock - 50 * HOUR, true));
    });

    it('once more when the message is given up', async () => {
      atNoon(); closed(563, { endedReason: 'sentinel-complete' });
      ownerStops(563, 5 * HOUR);
      const sent = await send('demo-part-563');
      const given: string[] = [];
      const lastPass = new DeliveryRetryManager(store, new MessageDelivery(new MessageFormatter(), {
        getForegroundProcess: () => 'bash', isSessionAlive: () => false, hasActiveHumanInput: () => false, sendKeys: () => false,
      }), {
        agentName: 'demo', isLocalEnvelope: () => true, redeliverUnresolved: (envelope, claim) => router.redeliverSameAgentLocal(envelope, claim),
        onDeadLetter: (_envelope, reason) => { given.push(reason); },
      });
      const envelope = (await store.get(sent.messageId))!;
      envelope.delivery.holderRetryState = { firstAttemptAt: Date.now() - HOUR, attempts: 4, lastAttemptAt: Date.now() - HOUR };
      await store.updateEnvelope(envelope);
      await lastPass.runRecoveryCycle();
      lastPass.stop();
      expect(given).toHaveLength(1);
      expect(given[0]).toContain('not delivered after 4 tries');
      expect(given[0]).toContain('The owner stopped this conversation at 07:00. Do not open another session for it');
    });

    it('but not when it ended without a stop, runs, or the owner wrote there after the stop', async () => {
      atNoon();
      closed(564, { endedReason: 'operator-kill' });
      expect((await send('demo-part-564')).notice).not.toContain('The owner stopped');
      closed(565, { endedReason: 'sentinel-complete' });
      ownerStops(565, 5 * HOUR);
      const reopened = 'demo-reopened';
      running(565, reopened, clock - 6 * HOUR);
      expect((await send('demo-part-565')).notice ?? '').not.toContain('The owner stopped');
      sessions = sessions.filter((s) => s.tmuxSession !== reopened);
      wroteAt = clock - 4 * HOUR;
      expect((await send('demo-part-565')).notice).not.toContain('The owner stopped');
      expect(starts).toHaveLength(0);
      closed(566);
      ownerStops(566, 5 * HOUR);
      const sent = await send('demo-part-566');
      expect(sent.notice).toContain('it is being started for this message');
      expect(sent.notice).not.toContain('The owner stopped');
      expect(starts.map((s) => s.key)).toEqual(['telegram:566']);
    });

    it('but not in the answer to a report, nor when the stop record cannot be read', async () => {
      atNoon(); closed(567, { endedReason: 'sentinel-complete' });
      ownerStops(567, 5 * HOUR);
      expect((await send('demo-part-567', { report: true })).notice).not.toContain('The owner stopped');
      fs.writeFileSync(stopFile(), '{ broken');
      expect((await send('demo-part-567')).notice).not.toContain('The owner stopped');
      expect(starts).toHaveLength(0);
    });
  });
});
