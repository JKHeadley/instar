/**
 * A session left behind after its conversation moved to another machine (docs/specs/duplicate-session-standdown.md, "Before the
 * first entry"). Its reply is refused only when the owner's session has answered the person's last message and has received this
 * text. Every other case goes out. Invented texts and short numbers only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { StandDownAudit } from '../../src/core/StandDownAudit.js';
import { StandDownRegistry, readStandDownConfig } from '../../src/core/StandDownRegistry.js';
import { CloseoutLivenessSnapshot } from '../../src/monitoring/closeoutLivenessSnapshot.js';
import { relayOutbound } from '../../src/core/TelegramRelay.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { temporaryState } from '../helpers/telegramOriginStore.js';
import { appHarness, registerOriginRoutesHooks } from '../helpers/telegramOriginRoutesHarness.js';

registerOriginRoutesHooks();
afterEach(() => { vi.restoreAllMocks(); });

const TOPIC = 42;
/** The owner's machine; nothing listens there, the test answers for it. */
const PEER = 'http://localhost:4999';
const REPLY = 'The tulips are planted along the fence.';
const ANSWER = 'All tulips stand along the fence since this morning.';
type Row = { messageId: number; fromUser: boolean; text: string; timestamp: string; provenance?: string; by?: string };
const at = (minute: number) => `2030-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`;
const person = (messageId: number, timestamp = at(messageId)): Row => ({ messageId, fromUser: true, text: 'Are the tulips planted?', timestamp });
/** `by`: the machine whose session wrote it, as the origin record says. */
const answer = (messageId: number, over: Partial<Row> = {}): Row =>
  ({ messageId, fromUser: false, text: ANSWER, timestamp: at(messageId), provenance: 'agent', by: 'Laptop', ...over });
const observed = (value: string) => ({ value, status: 'observed', sourceEventRef: 'x', observedAt: 1, reason: null });
const typed = { phase: 'delivered', transitions: [{ reason: 'injected into session echo-topic-42' }] };
const stored = { phase: 'received', transitions: [] };

interface World {
  stopped?: boolean;
  scenario?: string; rows?: Row[]; peerRows?: Row[]; peerDown?: boolean; holder?: boolean; stateDir?: string;
  /** The handed-over text as the owner's machine has it, one state per question; null: not there yet. */
  deliveries?: unknown[];
  /** The same text as this machine has it. */
  here?: string;
  /** The time limit ends at this question. */
  limitAt?: number;
  send?: () => Promise<unknown>;
  settings?: object;
  /** The older stand-down has registered this session, in its practice mode. */
  entry?: boolean;
  /** An agent without the development mark: the stand-down itself is off there. */
  plain?: boolean;
  /** The question about the messages stays open until this ends. */
  slow?: () => Promise<void>;
}

async function fixture(world: World = {}) {
  const { scenario = 'live', rows = [person(10), answer(11)] } = world;
  let now = 1000; let owner = 'laptop';
  const snapshot = new CloseoutLivenessSnapshot({
    now: () => now, ownerSet: () => ['laptop'],
    resolvePeerUrls: () => [{ machineId: 'laptop', url: '' }],
    fetchPeerSessions: async () => scenario === 'absent' ? [] : [{ platform: 'telegram', platformId: TOPIC, status: 'running' }],
  });
  if (scenario !== 'unknown') await snapshot.refresh();
  if (scenario === 'stale') now += 241_000;
  const stateDir = world.stateDir ?? temporaryState();
  if (world.settings) fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(world.settings));
  const live = world.settings ? new LiveConfig(stateDir) : null;
  const reads = {
    config: () => live ? readStandDownConfig(live, { developmentAgent: !world.plain }) : { leftover: scenario === 'off' ? 'off' : scenario === 'dry' ? 'practice' : 'hold' },
    duplicateStopped: () => world.stopped === true,
    self: () => 'studio',
    ownership: (topic: number) => {
      if (scenario === 'unreadable') throw new Error('unavailable');
      if (scenario === 'missing' || topic !== TOPIC) return null;
      return { status: scenario === 'released' ? 'released' : 'active', ownerMachineId: owner };
    },
    pinnedHere: () => scenario === 'pinned',
    runningTopic: (id: string) => id !== 'source-session' || scenario === 'gone' ? null : scenario === 'different' ? 43 : TOPIC,
    remoteLive: snapshot.remoteOwnerHasLiveSession,
  };
  const registry = world.plain ? null : new StandDownRegistry({ stateDir });
  if (world.entry) {
    registry!.register({ sessionName: 'echo-topic-42', topicId: TOPIC, ownerMachineId: owner, ownershipEpoch: 1, reason: 'duplicate', dryRun: true }, 'studio');
  }
  const audit = new StandDownAudit({ stateDir });
  let asked = 0;
  const own: Row[] = [];
  /** Like the real adapter: what it has sent stands in its history afterwards. */
  const sendToTopic = vi.fn(async (_topicId: number, text: string) => {
    own.push(answer(27, { text }));
    return { messageId: 27, timestamp: new Date().toISOString() };
  });
  const history = vi.fn(() => [...rows, ...own].map(({ by: _by, ...row }) => ({ ...row, topicId: TOPIC })));
  const handOver = vi.fn(world.send ?? (async () => ({ messageId: 'aaaaaaaa-0000-4000-8000-000000000001', phase: 'relaying', delivered: false })));
  const report = vi.fn(async () => ({ phase: 'relaying' }));
  const holder = world.holder !== false;
  const all = world.deliveries ?? [typed]; let question = 0; let overThere = false;
  const getMessage = async () => {
    if (!overThere) return { delivery: { phase: world.here ?? 'relaying', transitions: [] } };
    const delivery = all[Math.min(question - 1, all.length - 1)];
    return delivery ? { message: { body: REPLY }, delivery } : null;
  };
  const h = await appHarness({ standDownRegistry: registry, meshSelfId: 'studio',
    leftoverPractice: { reads, audit }, ...(world.entry ? { sessionOwnershipRegistry: { ownerOf: () => owner } } : {}),
    machinePoolRegistry: { getCapacity: (id: string) => ({ nickname: id === 'laptop' ? 'Laptop' : 'Mac Studio', online: true }) },
    resolvePeerUrls: () => [{ machineId: 'laptop', url: PEER }],
    messageRouter: { send: handOver, sendDuplicateReport: report, getMessage, forceLocalSender: (from: object) => from },
    ...(holder ? {} : { coordinator: { enabled: true, holdsLease: () => false, getSyncStatus: () => ({ leaseHolder: 'laptop', leaseEpoch: 1 }) } }),
    ...(scenario === 'legacy' ? { telegramOrigin: null, telegram: { sendToTopic, getTopicHistory: history } } : {}) },
  { projectDir: '/work/echo' }, { getTopicHistory: history });
  vi.spyOn(h.runtime.store, 'lookupOriginEvidence').mockImplementation(async ({ messageIds }) => ({ results: rows
    .filter(row => row.by && messageIds.includes(String(row.messageId))).map(row => ({ messageId: String(row.messageId), state: 'found' as const, producer: {
      producerKind: 'session', originMachineId: row.by!.toLowerCase(), originMachineName: row.by!, harnessName: 'Codex',
      machine: observed(row.by!), harness: observed('codex-cli'), model: observed('gpt-6-astra') } })) }));
  const limit = new AbortController(); const realTimeout = AbortSignal.timeout.bind(AbortSignal);
  if (world.limitAt) vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => ms === 15_000 ? limit.signal : realTimeout(ms));
  const inner = globalThis.fetch; const answers: unknown[] = [];
  vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit = {}) => {
    const target = new URL(String(url));
    if (target.origin === PEER) {
      if (world.peerDown) throw new Error('no answer');
      if (target.pathname.startsWith('/messages/')) {
        init.signal?.throwIfAborted();
        question++; overThere = true;
        const r = await request(h.app).get(target.pathname + target.search).set(init.headers as Record<string, string>);
        overThere = false; answers.push(r.body);
        if (question === world.limitAt) limit.abort(new Error('time is up'));
        return Response.json(r.body, { status: r.status });
      }
      const origin = (name: string) => ({ recorded: true, machine: { value: name, status: 'observed' }, harness: { value: 'Codex', id: 'codex-cli', status: 'observed' },
        model: { value: null, status: 'unknown' }, kind: 'session' });
      const messages = (world.peerRows ?? []).map(({ by, ...row }) => ({ ...row, topicId: TOPIC, ...(by ? { origin: origin(by) } : {}) }));
      return Response.json({ topicId: TOPIC, messages, historyCursorVersion: 2 });
    }
    if (target.pathname === `/telegram/topics/${TOPIC}/messages`) {
      asked++; await world.slow?.();
      const r = await request(h.app).get(target.pathname + target.search).set(init.headers as Record<string, string>);
      return Response.json(r.body, { status: r.status });
    }
    return inner(url as string, init);
  });
  const reply = () => request(h.app).post(`/telegram/reply/${TOPIC}`).set('Authorization', 'Bearer agent-test')
    .set('X-Instar-Origin-Session', h.sessionToken).send({ text: REPLY });
  return { ...h, registry, report, reply, sendToTopic, handOver, history, answers, stateDir, asked: () => asked,
    rows: () => fs.existsSync(audit.logPath) ? fs.readFileSync(audit.logPath, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [],
    takeBack: () => { owner = 'studio'; } };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
const goesOut = async (h: Fixture) => {
  expect((await h.reply()).status).toBe(200);
  expect(h.network).toHaveBeenCalledOnce();
};
const refused = async (h: Fixture) => {
  const r = await h.reply();
  expect(r.status).toBe(409);
  expect(r.body).toMatchObject({ error: 'standing-down', ownerMachineId: 'laptop', retryable: false, message: expect.stringContaining('was handed to it') });
  expect(h.network).not.toHaveBeenCalled();
};

describe('a session left behind, before the first stand-down entry', () => {
  it('sends the first answer publicly and then tells the silent owner', async () => {
    const h = await fixture({ rows: [person(1)] });
    await goesOut(h);
    expect(h.handOver).not.toHaveBeenCalled();
    expect(h.report).toHaveBeenCalledOnce();
    expect(h.report).toHaveBeenCalledWith(expect.objectContaining({ machineId: 'laptop' }), TOPIC, 'source-session', REPLY);
  });

  it('reports the public reply only after a successful send even when the handoff failed', async () => {
    const h = await fixture({ send: async () => { throw new Error('receipt lost'); } });
    await goesOut(h);
    expect(h.handOver).toHaveBeenCalledOnce();
    expect(h.report).toHaveBeenCalledWith(expect.objectContaining({ machineId: 'laptop' }), TOPIC, 'source-session', REPLY);
    expect(h.report.mock.invocationCallOrder[0]).toBeGreaterThan(h.network.mock.invocationCallOrder[0]);
  });

  it('does not report a failed public send as an answer', async () => {
    const h = await fixture({ rows: [person(1)] });
    h.network.mockRejectedValue(new Error('offline'));
    expect((await h.reply()).status).toBeGreaterThanOrEqual(400);
    expect(h.report).not.toHaveBeenCalled();
  });

  it('honors a stop before handing off a working copy reply', async () => {
    const h = await fixture({ stopped: true, rows: [person(1)] });
    expect((await h.reply()).status).toBe(409);
    expect(h.handOver).not.toHaveBeenCalled();
    expect(h.report).not.toHaveBeenCalled();
    expect(h.network).not.toHaveBeenCalled();
  });

  it('is refused once the owner has answered and has the text; it speaks again when the conversation comes back', async () => {
    const h = await fixture();
    await refused(h);
    expect(h.handOver).toHaveBeenCalledOnce();
    expect(h.report).not.toHaveBeenCalled();
    const [, to, , , , body] = h.handOver.mock.calls[0] as unknown as [unknown, object, string, string, string, string];
    expect(to).toEqual({ agent: 'echo', session: 'echo-topic-42', machine: 'laptop' });
    expect(body).toContain(REPLY);
    expect(body).toContain('may also have been sent');
    h.takeBack();
    await goesOut(h);
  });

  it.each([
    ['the owner runs but has said nothing', [person(10)]],
    ['the person wrote again after the answer', [person(10), answer(11), person(12)]],
    ['the owner sent only a notice', [person(10), answer(11, { provenance: 'automation' })]],
    ['the owner sent only a receipt', [person(10), answer(11, { text: 'Got it, looking into this now.' })]],
    ['the answer was written here', [person(10), answer(11, { by: 'Mac Studio' })]],
    ['a third machine wrote the answer', [person(10), answer(11, { by: 'Mini' })]],
    ['nobody recorded who wrote the answer', [person(10), answer(11, { by: undefined })]],
    ['no message of the person is known', [answer(11)]],
  ] as Array<[string, Row[]]>)('goes out when %s', async (_name, rows) => {
    const h = await fixture({ rows });
    await goesOut(h);
    expect(h.handOver).not.toHaveBeenCalled();
  });

  it('a real answer after a receipt counts', async () => {
    await refused(await fixture({ rows: [person(10), answer(11, { text: 'Got it, looking into this now.' }), answer(12)] }));
  });

  it('clocks an hour apart do not matter, Telegram\'s own number does', async () => {
    await refused(await fixture({ rows: [person(10, '2030-01-01T11:00:00.000Z'), answer(11, { timestamp: '2030-01-01T10:00:00.000Z' })] }));
    await goesOut(await fixture({ rows: [answer(10, { timestamp: '2030-01-01T11:00:00.000Z' }), person(11, '2030-01-01T10:00:00.000Z')] }));
  });

  it.each([
    ['is only stored over there and then fails', { deliveries: [stored, { phase: 'failed', transitions: [] }] }],
    ['waits in a queue and is not typed', { deliveries: [{ phase: 'delivered', transitions: [{ reason: 'queued for session echo-topic-42: not typed yet' }] }] }],
    ['never left this machine', { deliveries: [null], here: 'failed' }],
    ['is still under way when the time is up', { deliveries: [null, stored], limitAt: 2 }],
    ['cannot be asked about', { peerDown: true }],
    ['could not be handed over', { send: async () => ({ messageId: 'x', phase: 'failed', delivered: false }) }],
    ['made the hand-over throw', { send: async () => { throw new Error('no route'); } }],
  ] as Array<[string, World]>)('goes out when its text %s', async (_name, world) => {
    const h = await fixture(world);
    await goesOut(h);
    expect(h.handOver).toHaveBeenCalledOnce();
  });

  it('waits until the text was typed: under way, stored, then typed is refused and handed over once', async () => {
    const h = await fixture({ deliveries: [null, stored, typed] });
    await refused(h);
    expect(h.handOver).toHaveBeenCalledOnce();
    // The other machine says how far the message came and gives nothing of its text.
    expect(h.answers.slice(1)).toEqual([{ delivery: { phase: 'received', typed: false } }, { delivery: { phase: 'delivered', typed: true } }]);
  });

  it('the text is typed at once over there, where other reports wait for the next letter', async () => {
    const h = await fixture();
    await refused(h);
    const store = new MessageStore(path.join(h.stateDir, 'messages-over-there'));
    await store.initialize();
    const texts: string[] = [];
    const overThere = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false, isSessionGeneration: () => true,
      sendKeys: (_to, text) => { texts.push(text); return true; },
    }), {
      localAgent: 'echo', localMachine: 'laptop', serverUrl: 'http://localhost:0', reportHoldMinutes: () => 60,
      resolveSession: () => ({ kind: 'exact', via: 'exact', session: { id: 's1', name: 'topic-42', tmuxSession: 'echo-topic-42', status: 'running', startedAt: at(1) } }),
    } as any);
    const [from, to, type, priority, subject, body, options] = h.handOver.mock.calls[0] as unknown as Parameters<MessageRouter['send']>;
    expect((await overThere.send(from, to, type, priority, subject, body, { report: options?.report })).phase).toBe('received');
    expect((await overThere.send(from, to, type, priority, subject, body, options)).phase).toBe('delivered');
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain(REPLY);
    await store.destroy();
  });

  it('a machine that does not pass the answers on asks the others; one that cannot be asked lets the reply out', async () => {
    const elsewhere = { holder: false, rows: [person(10)] };
    await refused(await fixture({ ...elsewhere, peerRows: [answer(11)] }));
    await goesOut(await fixture({ ...elsewhere, peerRows: [answer(11, { by: 'Mac Studio' })] }));
    await goesOut(await fixture({ ...elsewhere, peerRows: [answer(11)], peerDown: true }));
  });

  it('a fresh start of the server decides the same: nothing is remembered', async () => {
    const first = await fixture();
    await refused(first);
    // The marker is written at every start; nobody may be listed in it.
    expect(JSON.parse(fs.readFileSync(path.join(first.stateDir, 'state', 'standdown-active.json'), 'utf8')).sessions).toEqual([]);
    await refused(await fixture({ stateDir: first.stateDir }));
  });

  it.each([
    ['nothing is set', {}, false],
    ['practice mode is on', { monitoring: { standDown: { enabled: true, dryRun: true } } }, false],
    ['the value is no plain false', { monitoring: { standDown: { enabled: true, dryRun: 'false' } } }, false],
    ['it is switched off', { monitoring: { standDown: { enabled: false, dryRun: false } } }, false],
    ['the operator has switched practice mode off', { monitoring: { standDown: { dryRun: false } } }, true],
  ] as Array<[string, object, boolean]>)('real settings: when %s', async (_name, settings, refuses) => {
    const h = await fixture({ settings });
    if (refuses) { await refused(h); return; }
    await goesOut(h);
    expect(h.handOver).not.toHaveBeenCalled();
  });

  it.each(['absent', 'unknown', 'stale', 'missing', 'unreadable', 'released', 'pinned', 'gone', 'different', 'off', 'dry'])(
    'goes out when evidence or enforcement is missing (%s)', async scenario => {
      const h = await fixture({ scenario });
      await goesOut(h);
      expect(h.handOver).not.toHaveBeenCalled();
    });

  describe('in practice mode the reply goes out and one row says what would have been', () => {
    const row = (wouldHold: string, reason: string | null) =>
      [{ ts: expect.any(String), kind: 'transition', transition: 'leftover-practice', topicId: TOPIC, ownerMachineId: 'laptop', wouldHold, reason }];

    it.each([
      ['the owner has answered', {}, 'yes', null],
      ['the owner has answered, on an agent where the stand-down is off', { plain: true }, 'yes', null],
      ['the owner has said nothing', { rows: [person(10)] }, 'no', 'owner-has-not-answered'],
      ['the owner has no session', { scenario: 'absent' }, 'no', 'owner-session-not-running'],
      ['nobody knows whether the owner has a session', { scenario: 'unknown' }, 'not-known', 'owner-session-not-known'],
      ['another machine cannot be asked for its messages', { holder: false, peerDown: true }, 'not-known', 'messages-not-known'],
      ['the messages cannot be read', { slow: async () => { throw new Error('unavailable'); } }, 'not-known', 'messages-not-known'],
    ] as Array<[string, World, string, string | null]>)('%s', async (_name, world, wouldHold, reason) => {
      const h = await fixture({ settings: {}, ...world });
      await goesOut(h);
      await vi.waitFor(() => expect(h.rows()).toEqual(row(wouldHold, reason)), 10_000);
      expect(h.handOver).not.toHaveBeenCalled();
    });

    it('the reply is out before the messages are read', async () => {
      let read!: () => void;
      const h = await fixture({ settings: {}, slow: () => new Promise<void>(resolve => { read = resolve; }) });
      await goesOut(h);
      expect(h.asked()).toBe(1);
      expect(h.rows()).toEqual([]);
      read();
      await vi.waitFor(() => expect(h.rows()).toEqual(row('yes', null)), 10_000);
    });

    it.each([
      ['the conversation is not known to be elsewhere', { scenario: 'missing' }],
      ['the conversation is pinned here', { scenario: 'pinned' }],
      ['the session runs for another conversation', { scenario: 'different' }],
      ['the owner has switched it off', { settings: { monitoring: { standDown: { enabled: false } } } }],
      ['replies are held back for real and this one may go', { settings: { monitoring: { standDown: { dryRun: false } } }, scenario: 'absent' }],
    ] as Array<[string, World]>)('nothing is asked or written when %s', async (_name, world) => {
      const h = await fixture({ settings: {}, ...world });
      await goesOut(h);
      expect(h.asked()).toBe(0);
      expect(h.rows()).toEqual([]);
    });
  });

  describe('its own switch', () => {
    const set = (holdLeftoverReplies: unknown, older: object = {}) => ({ monitoring: { standDown: { ...older, holdLeftoverReplies } } });
    const held = { ts: expect.any(String), kind: 'transition', transition: 'leftover-held', topicId: TOPIC, machineId: 'studio', ownerMachineId: 'laptop',
      messageId: 'aaaaaaaa-0000-4000-8000-000000000001' };

    it.each([
      ['on an agent where the stand-down is off', { plain: true, settings: set(true) }],
      ['while the stand-down only practices', { settings: set(true, { dryRun: true }) }],
      ['while the stand-down practices and has registered this session', { settings: set(true, { dryRun: true }), entry: true }],
      ['where the owner has switched the stand-down off', { settings: set(true, { enabled: false }) }],
    ] as Array<[string, World]>)('on: each reply is held, handed over and written down %s', async (_name, world) => {
      const h = await fixture(world);
      await refused(h);
      await refused(h);
      expect(h.handOver).toHaveBeenCalledTimes(2);
      expect((h.handOver.mock.calls[1] as unknown as string[])[5]).toMatch(/use what is still missing there\.\n\nThe tulips are planted along the fence\.$/);
      expect(h.rows().filter(r => r.transition === 'leftover-held')).toEqual([held, held]);
      expect(JSON.stringify(h.rows())).not.toContain('tulips');
      const entry = h.registry?.getByTopic(TOPIC) ?? null;
      expect([!!entry, h.registry?.isEnforcing(entry) ?? false]).toEqual([!!world.entry, false]);
    });

    it.each([
      ['the owner of the conversation cannot be read', { scenario: 'unreadable' }],
      ['no owner is recorded', { scenario: 'missing' }],
      ['nobody knows whether the owner has a session', { scenario: 'unknown' }],
      ['that knowledge is old', { scenario: 'stale' }],
      ['the messages cannot be read', { slow: async () => { throw new Error('unavailable'); } }],
      ['the author of the answer is not recorded', { rows: [person(10), answer(11, { by: undefined })] }],
    ] as Array<[string, World]>)('on: the reply goes out when %s', async (_name, world) => {
      const h = await fixture({ plain: true, settings: set(true), ...world });
      await goesOut(h);
      expect(h.handOver).not.toHaveBeenCalled();
    });

    it('switched off, the very next reply goes out, without a restart', async () => {
      const h = await fixture({ plain: true, settings: set(true) });
      await refused(h);
      fs.writeFileSync(path.join(h.stateDir, 'config.json'), JSON.stringify(set(false), null, 2));
      await goesOut(h);
      expect(h.handOver).toHaveBeenCalledOnce();
    });

    it.each([
      ['off, also when the stand-down holds back for real', { settings: set(false, { dryRun: false }) }],
      ['no plain true', { plain: true, settings: set('true') }],
    ] as Array<[string, World]>)('%s: the reply goes out and the row says what would have been', async (_name, world) => {
      const h = await fixture(world);
      await goesOut(h);
      await vi.waitFor(() => expect(h.rows()).toMatchObject([{ transition: 'leftover-practice', wouldHold: 'yes' }]), 10_000);
      expect(h.handOver).not.toHaveBeenCalled();
    });
  });

  it('leaves server automation alone', async () => {
    const h = await fixture();
    const body = { text: 'Your scheduled check finished.' };
    const credential = h.runtime.service.issueAutomationReply('telegram-server', TOPIC, body);
    const sent = await request(h.app).post(`/telegram/reply/${TOPIC}`).set('Authorization', 'Bearer agent-test')
      .set('X-Instar-Origin-Automation', credential).send(body);
    expect(sent.status).toBe(200);
    expect(h.network).toHaveBeenCalledOnce();
  });

  it('delivers the owner\'s reply that comes without a credential through the leader', async () => {
    const h = await fixture({ scenario: 'legacy' }); const said: string[] = [];
    const delivered = await relayOutbound(TOPIC, 'From the owner', undefined, {
      leaseHolder: () => 'studio', selfMachineId: 'laptop', peerUrl: () => 'leader',
      authToken: 'agent-test', timeoutMs: 5000, log: line => { said.push(line); },
      fetchImpl: async (url, init) => {
        const sent = await request(h.app).post(String(url).slice('leader'.length))
          .set(init!.headers as Record<string, string>).send(JSON.parse(String(init!.body)));
        return Response.json(sent.body, { status: sent.status });
      },
    });
    expect(said).toEqual([]); // the relay names its reason when it gives up
    expect(delivered).toMatchObject({ messageId: 27, destinationStoreConfirmed: true });
    expect(h.sendToTopic).toHaveBeenCalledOnce();
  });
});
