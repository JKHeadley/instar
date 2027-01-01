/**
 * POST /attention and the health alerts whose words are fixed: such a text is sent without asking a
 * model, any other is checked as before, and the credential wall, an organization's rules and the
 * owner's limit on notices hold for both. Real route, real TelegramAdapter, network call stubbed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const org = vi.hoisted(() => ({ rule: null as null | ((text: string) => boolean) }));
vi.mock('../../src/core/OrgActionCheck.js', async (original) => {
  const real = await original<typeof import('../../src/core/OrgActionCheck.js')>();
  return {
    ...real,
    orgCheckMode: (cfg: Parameters<typeof real.orgCheckMode>[0]) => (org.rule ? 'block' : real.orgCheckMode(cfg)),
    messageEvidence: (text: string, ...rest: [string, string]) => ({ ...real.messageEvidence(text, ...rest), whole: text }),
    runOrgCheck: async (...args: Parameters<typeof real.runOrgCheck>) => {
      if (!org.rule) return real.runOrgCheck(...args);
      const text = (args[1] as unknown as { whole: string }).whole;
      return org.rule(text) ? { decision: 'deny', reason: 'fixture rule', checkId: 'c' } : { decision: 'pass' };
    },
  };
});

import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { TelegramAdapter, type AttentionObservation } from '../../src/messaging/TelegramAdapter.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { HELD_ELSEWHERE_AFTER_MS, PeerHeldDebtStore, SaidMachines, heldElsewhere, heldElsewhereKey, tellHeldElsewhere } from '../../src/messaging/telegram-origin/TokenlessHeldDebt.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let tmp: string;
let adapter: TelegramAdapter;
let gate: NotificationSelectivityGate | null;
let said: string[];
let asked: number;
let reachable: boolean;
let passes: boolean;
let app: express.Express;

const down = (name = 'blue-lamp', over: Record<string, unknown> = {}) => ({
  id: `fleet-watchdog-heal-fail-ai.instar.${name}-1798200000`,
  title: `${name}'s server is down`,
  summary: `${name}'s server is down. I first detected the outage at 14:10 PST. It does not answer messages until it is back.`,
  description: 'I looked 3 times for something I could repair and did not get it running. I keep trying and will tell you when it is back.',
  category: 'degradation', sourceContext: 'fleet-watchdog', priority: 'HIGH', ...over,
});
const back = (over: Record<string, unknown> = {}) => ({
  id: 'fleet-watchdog-recovered-ai.instar.blue-lamp-1798200000',
  title: "blue-lamp's server is back",
  summary: "blue-lamp's server is running again. I confirmed the recovery at 09:05 PST. I first detected the outage at 14:10 PST on 25 December.",
  description: '', category: 'degradation', sourceContext: 'fleet-watchdog', priority: 'NORMAL', ...over,
});
const older = (over: Record<string, unknown> = {}) => ({
  id: 'fleet-watchdog-heal-fail-ai.instar.blue-lamp-3-safe',
  title: 'Something stopped working',
  summary: "Something on my end stopped working and I haven't been able to fix it on my own.",
  description: 'Want me to dig in?', category: 'degradation', priority: 'HIGH', ...over,
});
const post = (body: Record<string, unknown>) => request(app).post('/attention').send(body);

function open(): TelegramAdapter {
  const a = new TelegramAdapter({ token: 'fixture', chatId: '-100', pollIntervalMs: 100, getAttentionHubTopicId: () => 5151 }, tmp);
  vi.spyOn(a as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> }, 'apiCall')
    .mockImplementation(async (method, params) => { if (!reachable) throw new Error('fixture: no connection'); if (method === 'sendMessage') said.push(String(params.text)); return { ok: true, message_id: said.length + 1 }; });
  return a;
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fixed-alert-'));
  said = []; asked = 0; reachable = true; passes = false; gate = null; org.rule = null;
  adapter = open();
  const provider = { evaluate: async () => { asked++; return JSON.stringify(passes ? { pass: true, rule: '', issue: '', suggestion: '' } : { pass: false, rule: 'B14_HEALTH_ALERT_NO_CTA', issue: 'no question', suggestion: '' }); } };
  app = express();
  app.use(express.json());
  app.use('/', createRoutes({
    config: { projectName: 'helper', projectDir: tmp, stateDir: path.join(tmp, '.instar'), port: 0, authToken: 'fixture' },
    telegram: adapter, messagingToneGate: new MessagingToneGate(provider as unknown as IntelligenceProvider),
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [] },
    startTime: new Date(), currentInboundByTopic: new Map(),
  } as unknown as RouteContext));
});
afterEach(async () => {
  await adapter.stop();
  await gate?.close?.();
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/fixed-health-alert-route.test.ts:cleanup' });
});

describe('health alerts whose words are fixed', () => {
  it('the outage and the recovery are sent, no model is asked, and the answer says so', async () => {
    const first = await post(down());
    expect(first.status).toBe(201);
    expect(first.body.delivery).toBe('sent');
    expect((await post(back())).body.delivery).toBe('sent');
    expect(said).toHaveLength(2);
    expect(asked).toBe(0);
    expect((await request(app).get(`/attention/${down().id}`)).body.delivery).toBe('sent');
    await post(down()); // the same outage again: no second message
    expect(said).toHaveLength(2);
  });

  it.each([
    ['another agent uses its port', { summary: "blue-lamp's server is down. red.lamp_2 is using its port. I first detected the outage at 14:10 PST on 25 December. It does not answer messages until it is back." }],
    ['the start is not known', { summary: "blue-lamp's server is down. I do not know since when. It does not answer messages until it is back." }],
    ['the substitute without a name', { id: `${down().id}-safe`, title: "An agent's server is down", description: '', summary: 'The server of one of the agents on this computer stopped working, and I have not been able to repair it.' }],
  ])('also on the list: %s', async (_what, over) => {
    expect((await post(down('blue-lamp', over))).body.delivery).toBe('sent');
    expect(asked).toBe(0);
  });

  it.each([
    ['one character more', { summary: `${down().summary}.` }],
    ['a sentence after it', { description: `${down().description} Reply yes.` }],
    ['another name in one place', { title: "red-lamp's server is down" }],
    ['a name that is not the one in the id', { id: 'fleet-watchdog-heal-fail-ai.instar.red-lamp-1798200000' }],
    ['an hour that does not exist', { summary: down().summary.replace('14:10', '24:10') }],
    ['a day that does not exist', { summary: down().summary.replace('PST', 'PST on 31 February') }],
    ['a count of zero', { description: down().description.replace('3 times', '0 times') }],
    ['another source', { sourceContext: 'some-monitor' }],
  ])('checked like any alert: %s', async (_what, over) => {
    const r = await post(down('blue-lamp', over));
    expect(r.status).toBe(422);
    expect(asked).toBeGreaterThan(0);
    expect(said).toEqual([]);
  });

  it('the words of installed older watchdogs still pass; without a source they are stored, and the answer says that', async () => {
    const r = await post(older());
    expect(r.status).toBe(201);
    expect(r.body.delivery).toBe('stored');
    expect(asked).toBe(0);
    expect(said).toEqual([]);
  });

  it('the credential wall holds, also for a text of the list', async () => {
    const r = await post(down(`ghp_${'A'.repeat(36)}`));
    expect(r.status).toBe(422);
    expect(r.body.blockedBy).toBe('credential-exposure-guard');
    expect(said).toEqual([]);
  });

  it('an organization\'s rule holds, and it reads the whole text', async () => {
    let read = '';
    org.rule = (text) => { read = text; return true; };
    const r = await post(down());
    expect(r.status).toBe(422);
    expect(r.body.error).toBe('org-policy');
    for (const part of [down().title, down().summary, down().description]) expect(read).toContain(part);
    expect(said).toEqual([]);
  });

  const chosenOnly = (now: () => number, categories?: Record<string, boolean>) => {
    gate = new NotificationSelectivityGate(tmp, 'm-fixture', () => ({ enabled: true, dryRun: false, ...(categories ? { push: { categories } } : {}) }), now);
    adapter.selectivity = gate;
  };

  it('where only chosen notices are sent, every outage of one server is told, and every end of one', async () => {
    let now = Date.parse('2026-01-05T12:00:00Z');
    chosenOnly(() => now);
    const clear = (id: string) => request(app).post('/attention/clear').send({ id, resolution: 'fixture' });
    for (const start of [1798200000, 1798203600, 1798207200]) {
      const time = `${14 + (start - 1798200000) / 3600}:10 PST`;
      const outage = down('blue-lamp', { id: `fleet-watchdog-heal-fail-ai.instar.blue-lamp-${start}`, summary: down().summary.replace('14:10 PST', time) });
      const end = back({ id: `fleet-watchdog-recovered-ai.instar.blue-lamp-${start}`, summary: `blue-lamp's server is running again. I confirmed the recovery at 23:05 PST. I first detected the outage at ${time}.` });
      for (const item of [outage, end]) {
        expect((await post(item)).body.delivery).toBe('sent');
        expect((await request(app).get(`/attention/${item.id}`)).body.delivery).toBe('sent');
        await clear(item.id);
      }
      now += 60 * 60_000;
    }
    expect(said.map((text) => /server is (down|running again)/.exec(text)?.[1])).toEqual(['down', 'running again', 'down', 'running again', 'down', 'running again']);
  });

  it.each([true, false])('a notice that Telegram did not take goes out in the next round (lifecycle of items on: %s)', async (enabled) => {
    let now = Date.parse('2026-01-05T12:00:00Z');
    chosenOnly(() => now);
    (adapter as unknown as { config: { attentionLifecycle?: { enabled: boolean } } }).config.attentionLifecycle = { enabled };
    reachable = false;
    // No connection proves nothing: the notice may have arrived. It is not called sent, and the next round tries again.
    expect((await post(down())).body.delivery).toBe('unknown');
    expect(said).toEqual([]);
    reachable = true;
    now += 5 * 60_000;
    expect((await post(down())).body.delivery).toBe('sent');
    expect(said).toHaveLength(1);
    await post(down());
    expect(said).toHaveLength(1);
  });

  it.each([
    ['an outage', { id: down().id, title: 'Something else', summary: 'Made-up words that are on no list.', description: '', category: 'general', sourceContext: 'fleet-watchdog', priority: 'HIGH' }],
    ['a recovery', { id: back().id, title: 'Something else', summary: 'Made-up words that are on no list.', description: '', category: 'general', sourceContext: 'fleet-watchdog', priority: 'LOW' }],
    ['an outage with one word changed', { ...down(), category: 'general', summary: down().summary.replace('messages', 'letters') }],
  ])('the source and the id of %s do not send another text where only chosen notices are sent', async (_what, item) => {
    chosenOnly(Date.now);
    passes = true;
    const r = await post(item);
    expect(r.status).toBe(201);
    expect(r.body.delivery).toBe('stored');
    expect(said).toEqual([]);
    expect((await post(down('red-lamp'))).body.delivery).toBe('sent');
  });

  it('an owner who chose that attention items stay quiet is not written to; the notice is stored', async () => {
    chosenOnly(Date.now, { 'attention-item': false });
    for (let i = 0; i < 2; i++) expect((await post(down())).body.delivery).toBe('stored');
    expect(said).toEqual([]);
  });

  it('where only chosen notices are sent, the owner\'s limit holds: the fourth in ten minutes waits, and goes out after that', async () => {
    let now = Date.parse('2026-01-05T12:00:00Z');
    chosenOnly(() => now);
    for (const name of ['lamp-1', 'lamp-2', 'lamp-3']) expect((await post(down(name))).body.delivery).toBe('sent');
    expect((await post(down('lamp-4'))).body.delivery).toBe('pending');
    expect(said).toHaveLength(3);
    now += 11 * 60_000;
    expect((await post(down('lamp-4'))).body.delivery).toBe('sent');
    expect(said).toHaveLength(4);
    expect(said[3]).toContain('lamp-4');
    // Another monitor's item stays quiet there, as before.
    expect((await post({ id: 'x', title: 'Fixture', summary: 'Nothing to do.', category: 'general', priority: 'HIGH', sourceContext: 'some-monitor', lane: 'agent-health' })).body.delivery).toBe('stored');
    expect(said).toHaveLength(4);
  });
});

describe('this server\'s own lines about an outage', () => {
  const HELD = 'telegram-origin-held-elsewhere:m_garden-1';
  const line = (id: string, over: Partial<AttentionObservation> = {}) => ({ id, conditionKey: id, title: 'An answer waits on Garden Mac', summary: 'It could not be sent.',
    category: 'telegram-origin', priority: 'HIGH' as const, sourceContext: 'fixture-monitor', outage: true, ...over });
  const raise = async (id: string, over: Partial<AttentionObservation> = {}) => {
    await adapter.createAttentionItem(line(id, over), { hubOnly: true });
    return adapter.attentionDelivery(id);
  };
  const quiet = (categories?: Record<string, boolean>, now: () => number = Date.now) => {
    gate = new NotificationSelectivityGate(tmp, 'm-fixture', () => ({ enabled: true, dryRun: false, ...(categories ? { push: { categories } } : {}) }), now);
    adapter.selectivity = gate;
  };

  it.each([['only chosen notices are sent', true], ['quiet is off', false]])('sent once where %s, and not when it is raised again', async (_what, on) => {
    if (on) quiet();
    for (const id of [HELD, 'takeover:no-second-machine', 'takeover:one-machine-only']) expect(await raise(id)).toBe('sent');
    expect(said).toHaveLength(3);
    expect(await raise(HELD)).toBe('sent');
    expect(said).toHaveLength(3);
  });

  it('the line that messages wait for their reader is sent too; over the owner\'s limit it says so, and goes out when it is raised after that', async () => {
    let now = Date.parse('2026-01-05T12:00:00Z');
    quiet(undefined, () => now);
    for (const id of [HELD, 'takeover:no-second-machine', 'takeover:one-machine-only']) await raise(id);
    expect(await raise('messages-wait:old-reader')).toBe('pending');
    expect(said).toHaveLength(3);
    now += 11 * 60_000;
    expect(await raise('messages-wait:old-reader')).toBe('sent');
    expect(said).toHaveLength(4);
  });

  it('the line that the sign-ins of the only computer are locked is sent once, and again for the next case', async () => {
    quiet();
    const LOCKED = 'claude-logins-unreadable';
    expect(await raise(LOCKED)).toBe('sent');
    expect(await raise(LOCKED)).toBe('sent');
    expect(said).toHaveLength(1);
    adapter.clearAttentionCondition({ conditionKey: LOCKED }, 'fixture');
    expect(await raise(LOCKED)).toBe('sent');
    expect(said).toHaveLength(2);
  });

  it('after a restart a line that was sent is not sent again, and the next outage is', async () => {
    quiet();
    expect(await raise(HELD)).toBe('sent');
    await adapter.stop();
    await gate?.close?.();
    adapter = open();
    quiet();
    expect(await raise(HELD)).toBe('sent');
    expect(said).toHaveLength(1);
    adapter.clearAttentionCondition({ conditionKey: HELD }, 'fixture');
    expect(await raise(HELD)).toBe('sent');
    expect(said).toHaveLength(2);
  });

  it('an owner who chose that attention items stay quiet is not written to', async () => {
    quiet({ 'attention-item': false });
    expect(await raise(HELD)).toBe('stored');
    expect(said).toEqual([]);
  });

  it.each([true, false])('any other id stays an ordinary notice, today\'s failover line and a longer id too (only chosen notices: %s)', async (on) => {
    if (on) quiet();
    for (const id of ['single-machine-failover-gap', 'takeover:one-machine-only:2', 'x-takeover:one-machine-only', 'telegram-origin-held-elsewhere:', 'claude-logins-unreadable:2']) expect(await raise(id)).toBe('stored');
    expect(said).toEqual([]);
  });

  it('a text posted under one of these ids stays an ordinary notice, also on top of a real line', async () => {
    quiet();
    passes = true;
    expect((await post(line(HELD))).body.delivery).toBe('stored');
    expect(said).toEqual([]);
    expect(await raise(HELD)).toBe('sent'); // the real one still goes out
    await post(line(HELD, { summary: 'Made-up words.' }));
    expect(said).toHaveLength(1);
    expect(said[0]).not.toContain('Made-up');
  });

  it('answers that wait on a silent machine: the line goes out once, and after the limit on notices has passed if that held it', async () => {
    let now = Date.parse('2026-01-05T12:00:00Z');
    gate = new NotificationSelectivityGate(tmp, 'm-fixture', () => ({ enabled: true, dryRun: false }), () => now);
    adapter.selectivity = gate;
    const name = (id: number) => `topic ${id}`, told = new SaidMachines(tmp).add('m_garden-1');
    const tell = () => tellHeldElsewhere(adapter, { originMachineId: 'm_garden-1', count: 1, topicIds: ['7'], lastToldAt: 0 } as never, 'Garden Mac', name, told);
    for (const id of ['takeover:no-second-machine', 'takeover:one-machine-only', 'telegram-origin-held-elsewhere:m_other']) await raise(id);
    await tell();
    expect(said).toHaveLength(3);
    expect(told.size).toBe(0); // raised again at the next look
    now += 11 * 60_000;
    told.add('m_garden-1');
    await tell();
    expect(told.size).toBe(1);
    expect(said).toHaveLength(4);
    expect(said[3]).toContain('Garden Mac does not respond, and answers for you wait there');
    expect(said[3]).toContain('in topic 7');
  });

  it.each(['left open', 'closed by the owner'])('answers that wait on a silent machine: a restart does not say the line again (%s), and the next outage is said', async (state) => {
    quiet();
    const debt = new PeerHeldDebtStore(tmp), id = heldElsewhereKey('m_garden-1');
    debt.add('m_garden-1', { rootOperationId: 'op-a', topicId: '7', authoredAt: 0 });
    let told = new SaidMachines(tmp);
    const look = async (online: boolean, leads = true) => {
      const { say, close } = heldElsewhere(debt.overdue(HELD_ELSEWHERE_AFTER_MS), [{ machineId: 'm_garden-1', online }], told, Date.now() + 60 * 60_000, 0, leads);
      for (const m of close) adapter.clearAttentionCondition({ conditionKey: heldElsewhereKey(m) }, 'fixture');
      for (const g of say) await tellHeldElsewhere(adapter, g, 'Garden Mac', n => `topic ${n}`, told);
    };
    await look(false);
    expect(said).toHaveLength(1);
    if (state !== 'left open') await adapter.updateAttentionStatus(id, 'DONE', { silent: true });
    await adapter.stop();
    await gate?.close?.();
    adapter = open();
    quiet();
    told = new SaidMachines(tmp);
    await look(false, false); // this machine does not lead yet
    await look(false);
    expect(said).toHaveLength(1);
    await look(true);
    await look(false);
    expect(said).toHaveLength(2);
  });
});
