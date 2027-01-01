/**
 * The failover-gap guard through its real wiring factory: heartbeat reports of invented machines in, attention
 * items out. Every case runs the reading rule (takeoverReadiness), the detector and the item mapping together.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { StateManager } from '../../src/core/StateManager.js';
import { ownTakeover, telegramUsable } from '../../src/core/takeoverReadiness.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { makeSingleMachineFailoverGapDetector, type FailoverGapAttentionItemInput } from '../../src/monitoring/singleMachineFailoverGapWiring.js';
import { NO_SECOND_MACHINE_ID } from '../../src/monitoring/SingleMachineFailoverGapDetector.js';

const T0 = Date.parse('2030-01-01T00:00:00Z');
const MIN = 60_000;
const READY = { mayLead: true, lacks: [] as string[], unsure: [] as string[] };

function pool(extra: {
  reader?: () => unknown;
  stateDir?: string;
  sendLetter?: (to: { machine: string; session: string }, subject: string, body: string) => Promise<{ phase: string }>;
  audit?: (event: string, detail: Record<string, unknown>) => void;
} = {}) {
  const w = { t: T0, leads: true, own: READY as any, ownReads: 0, telegram: true, dryRun: false, unsent: false, locked: false };
  const machines = [{ machineId: 'm-self', nickname: 'Alpha', online: true }] as any[];
  const items = new Map<string, FailoverGapAttentionItemInput & { status: string; closedBy?: string }>();
  const opened: FailoverGapAttentionItemInput[] = [];
  const detector = makeSingleMachineFailoverGapDetector({
    ...extra,
    enabled: () => true,
    dryRun: () => w.dryRun,
    leads: () => w.leads,
    getCapacities: () => { w.ownReads += 1; return machines; },
    selfMachineId: () => 'm-self',
    ownReadiness: () => w.own,
    lockedLoginsStopAllWork: () => w.locked,
    attention: () => w.telegram ? {
      unsent: () => w.unsent,
      get: (id) => items.get(id),
      open: (item) => { opened.push(item); items.set(item.id, { ...item, status: 'OPEN' }); },
      close: (id) => { items.set(id, { ...items.get(id)!, status: 'DONE', closedBy: 'cause-cleared' }); },
    } : null,
  }, () => w.t);
  const peer = (nickname: string, takeover: unknown, more: object = {}) => {
    const m = { machineId: `m-${nickname}`, nickname, online: true, seamlessnessFlags: { takeover }, ...more } as any;
    machines.push(m);
    return m;
  };
  /** Ticks every 30 s; fresh reports unless a machine carries its own receipt time. */
  const run = (minutes: number) => {
    let last = detector.tick();
    for (let i = 0; i < minutes * 2; i++) {
      w.t += 30_000;
      last = detector.tick();
    }
    return last;
  };
  const fresh = (m: any) => { Object.defineProperty(m, 'seamlessnessFlagsReceivedAt', { get: () => new Date(w.t).toISOString(), configurable: true }); return m; };
  return { w, detector, opened, items, peer: (n: string, r: unknown, more?: object) => fresh(peer(n, r, more)), stale: peer, run };
}

describe('can another machine take over? (the whole guard)', () => {
  it('three machines online, none may lead: one line after fifteen minutes, with each machine and its reason', () => {
    const p = pool();
    p.peer('Beta', { ...READY, mayLead: false });
    p.peer('Gamma', { ...READY, lacks: ['telegram', 'model'] });
    p.run(14);
    expect(p.opened).toHaveLength(0);
    p.run(60);
    expect(p.opened).toHaveLength(1);
    const item = p.opened[0];
    expect(item).toMatchObject({ id: NO_SECOND_MACHINE_ID, category: 'monitoring', priority: 'HIGH', sourceContext: 'single-machine-failover-gap', title: 'No other computer could take over right now' });
    expect(item.summary).toContain('Alpha answers you as usual.');
    expect(item.summary).toContain('Beta is set never to take over.');
    expect(item.summary).toContain('Gamma is not ready to answer you on Telegram. It cannot use an AI account right now.');
    expect(p.detector.status().machines.map((m) => [m.name, m.ready, m.reasons])).toEqual([['Beta', 'no', ['may-not-lead']], ['Gamma', 'no', ['telegram', 'model']]]);
  });

  it('a leading machine that cannot use an account itself never says that it answers as usual, to nobody', async () => {
    const letters: string[] = [];
    for (const reader of [undefined, () => ({ session: 'repair', machine: 'm-Beta' })]) {
      const p = pool({ reader, sendLetter: async (_to, _subject, body) => { letters.push(body); return { phase: 'received' }; } });
      p.w.own = { ...READY, lacks: ['model'] };
      p.peer('Beta', { ...READY, lacks: ['model'] });
      p.run(16);
      await vi.waitFor(() => expect([...p.opened.map((i) => i.summary), ...letters]).toHaveLength(1));
      const [text] = [...p.opened.map((i) => i.summary), ...letters];
      expect(text).toContain('Alpha cannot use an AI account right now. If it stops, no other computer could answer you.');
      expect(text).not.toContain('as usual');
    }
  });

  it('while locked sign-ins stop all work the owner hears of those, and this line comes only if the gap outlasts them', () => {
    for (const machines of [1, 2]) {
      const p = pool();
      p.w.own = { ...READY, lacks: ['model'] };
      p.w.locked = true;
      if (machines === 2) p.peer('Beta', { ...READY, mayLead: false });
      p.run(180);
      expect(p.opened).toHaveLength(0);
      p.w.own = READY;
      p.w.locked = false;
      p.run(1);
      expect(p.opened).toHaveLength(1);
      if (machines === 2) expect(p.opened[0].summary).toContain('Alpha answers you as usual.');
    }
  });

  it('one ready machine is enough, whatever the others say; the line closes itself and a later gap speaks again', () => {
    const p = pool();
    const beta = p.peer('Beta', READY);
    p.peer('Gamma', undefined);
    p.run(60);
    expect(p.opened).toHaveLength(0);
    beta.online = false;
    p.run(16);
    expect(p.opened).toHaveLength(1);
    expect(p.opened[0].summary).toContain('Beta does not answer. If it is switched off, please switch it on.');
    beta.online = true;
    p.run(1);
    expect(p.items.get(NO_SECOND_MACHINE_ID)).toMatchObject({ status: 'DONE', closedBy: 'cause-cleared' });
    beta.online = false;
    p.run(16);
    expect(p.opened).toHaveLength(2);
  });

  it('a break shorter than fifteen minutes says nothing, and starts the count anew', () => {
    const p = pool();
    const beta = p.peer('Beta', READY);
    beta.online = false; p.run(10);
    beta.online = true; p.run(1);
    beta.online = false; p.run(10);
    expect(p.opened).toHaveLength(0);
  });

  it('an older version, a stale report and an odd one are unknown: "I cannot tell", never "nobody" and never ready', () => {
    const p = pool();
    p.peer('Beta', undefined);
    p.stale('Gamma', READY, { seamlessnessFlagsReceivedAt: new Date(T0 - 6 * MIN).toISOString() });
    p.peer('Delta', { mayLead: true, lacks: ['something-new'], unsure: [] });
    p.peer('Epsilon', { ...READY, unsure: ['model'] });
    p.run(16);
    expect(p.detector.status().machines.map((m) => [m.ready, m.reasons])).toEqual([['unknown', ['no-report']], ['unknown', ['old-report']], ['unknown', ['no-report']], ['unknown', ['model']]]);
    expect(p.opened.map((i) => i.title)).toEqual(['I cannot tell whether another computer could take over']);
    expect(p.opened[0].summary).toContain('Beta runs an older version that does not say whether it could take over.');
    expect(p.opened[0].summary).toContain('Epsilon could not check everything it needs to take over.');
  });

  it('a missing owner record counts only where the leading machine has one', () => {
    const p = pool();
    p.peer('Beta', { ...READY, lacks: ['owner'] });
    p.run(16);
    expect(p.opened[0].summary).toContain('Beta has no record of who you are, so it could not answer you.');
    p.w.own = { ...READY, lacks: ['owner'] };
    p.run(1);
    expect(p.detector.status().openGapMode).toBeNull();
  });

  it('a line the owner closed stays closed while the same gap lasts', () => {
    const p = pool();
    const beta = p.peer('Beta', { ...READY, mayLead: false });
    p.run(16);
    p.items.get(NO_SECOND_MACHINE_ID)!.status = 'DONE';
    p.items.get(NO_SECOND_MACHINE_ID)!.closedBy = 'operator';
    p.run(120);
    expect(p.opened).toHaveLength(1);
    beta.seamlessnessFlags.takeover = READY; p.run(1);
    beta.seamlessnessFlags.takeover = { ...READY, mayLead: false }; p.run(16);
    expect(p.opened).toHaveLength(2);
  });

  it('an agent with one machine hears it once and never again', () => {
    const p = pool();
    p.run(16);
    expect(p.opened.map((i) => i.title)).toEqual(['I run on one computer only']);
    const row = p.items.get(p.opened[0].id)!;
    for (const closedBy of ['operator', 'cause-cleared']) {
      row.status = 'DONE'; row.closedBy = closedBy;
      p.run(60);
    }
    expect(p.opened).toHaveLength(1);
    row.status = 'OPEN';
    p.peer('Beta', READY);
    p.run(1);
    expect(row.id && p.items.get(row.id)!.status).toBe('DONE');
  });

  it('only the leading machine asks; one that stopped leading closes its own open line after fifteen minutes', () => {
    const p = pool();
    p.peer('Beta', { ...READY, mayLead: false });
    p.run(16);
    p.w.leads = false;
    p.run(14);
    expect(p.items.get(NO_SECOND_MACHINE_ID)!.status).toBe('OPEN');
    const reads = p.w.ownReads;
    p.run(2);
    expect(p.items.get(NO_SECOND_MACHINE_ID)!.status).toBe('DONE');
    expect(p.w.ownReads).toBe(reads);
    expect(p.detector.status()).toMatchObject({ leads: false, machines: [], openGapMode: null });
  });

  it('in practice mode, and without an attention queue, it only shows what it sees', () => {
    const p = pool();
    p.peer('Beta', { ...READY, mayLead: false });
    p.w.dryRun = true;
    p.run(60);
    expect(p.detector.status()).toMatchObject({ openGapMode: 'nobody', gapSince: new Date(T0).toISOString(), counters: { raises: 0, wouldRaise: 1 } });
    p.w.dryRun = false; p.w.telegram = false;
    p.run(5);
    expect(p.detector.status().counters).toMatchObject({ raises: 0, errors: 0 });
    expect(p.opened).toHaveLength(0);
  });
});

describe('what a machine says about itself', () => {
  it('names what is missing, and what it could not check apart from it', async () => {
    const all = { mayLead: () => true, telegram: () => true, owner: () => true, model: () => true };
    expect(ownTakeover(all)).toEqual({ mayLead: true, lacks: [], unsure: [] });
    expect(ownTakeover({ mayLead: () => false, telegram: () => false, owner: () => { throw new Error('unreadable'); }, model: () => undefined }))
      .toEqual({ mayLead: false, lacks: ['telegram'], unsure: ['owner', 'model'] });
  });
});

describe('the line reaches the owner', () => {
  it('with quiet by default the real TelegramAdapter sends it once, and once more for a later gap', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-line-'));
    const said: string[] = [];
    const adapter = new TelegramAdapter({ token: 'fixture', chatId: '-100', pollIntervalMs: 100, getAttentionHubTopicId: () => 5151 }, dir);
    vi.spyOn(adapter as any, 'apiCall').mockImplementation(async (method: any, params: any) => {
      if (method === 'sendMessage') said.push(String(params.text));
      return { ok: true, message_id: said.length + 1, message_thread_id: 5151 };
    });
    const gate = adapter.selectivity = new NotificationSelectivityGate(dir, 'm-self', () => ({ enabled: true, dryRun: false }));
    try {
      const p = pool();
      p.peer('Beta', { ...READY, mayLead: false });
      p.run(16);
      const line = p.opened[0] as any;
      await adapter.upsertAttentionItem(line);
      await adapter.upsertAttentionItem(line);
      expect(said).toHaveLength(1);
      expect(said[0]).toContain('Beta is set never to take over.');
      expect(adapter.attentionDelivery(line.id)).toBe('sent');
      await adapter.updateAttentionStatus(line.id, 'DONE', { silent: true, closedBy: 'cause-cleared' } as any);
      await adapter.upsertAttentionItem(line);
      expect(said).toHaveLength(2);
    } finally {
      await adapter.stop();
      await gate.close?.();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/singleMachineFailoverGapWiring.test.ts:cleanup' });
    }
  });

  it('a line still open under the earlier id is closed', () => {
    const p = pool();
    p.peer('Beta', READY);
    p.items.set('single-machine-failover-gap', { id: 'single-machine-failover-gap', title: '', summary: '', category: 'monitoring', priority: 'HIGH', outage: true, status: 'OPEN' });
    p.run(1);
    expect(p.items.get('single-machine-failover-gap')).toMatchObject({ status: 'DONE', closedBy: 'cause-cleared' });
  });

  it('a line that the limit on notices held is tried again every fifteen minutes until it is out', () => {
    const p = pool();
    p.peer('Beta', { ...READY, mayLead: false });
    p.w.unsent = true;
    p.run(31);
    expect(p.opened).toHaveLength(2);
    p.w.unsent = false;
    p.run(60);
    expect(p.opened).toHaveLength(2);
  });
});

it('without a quota record a signed-in account is enough; without one it cannot tell', async () => {
  const { modelUsable } = await import('../../src/core/takeoverReadiness.js') as any;
  expect(modelUsable).toBeTypeOf('function');
  expect([modelUsable(undefined, true), modelUsable(undefined, undefined), modelUsable(undefined, false), modelUsable({ blocked: true }, true), modelUsable({ blocked: false }, undefined)])
    .toEqual([true, undefined, undefined, false, true]);
});

describe('a repair session hears about a gap first', () => {
  const to = { session: 'fixture-reader', machine: 'fixture-peer' };
  const dirs: string[] = [];
  const directory = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-reader-'));
    dirs.push(dir);
    return dir;
  };
  afterEach(() => {
    for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, {
      recursive: true, force: true, operation: 'tests/unit/singleMachineFailoverGapWiring.test.ts:reader',
    });
  });
  const sender = () => vi.fn(async (_to: typeof to, _subject: string, _body: string) => ({ phase: 'queued' }));
  function gap(stateDir = directory(), sendLetter = sender()) {
    const p = pool({ reader: () => to, stateDir, sendLetter });
    const peer = p.peer('Beta', READY, { online: false });
    return { ...p, peer, sendLetter, stateDir };
  }
  // Let the router receipt settle between simulated clock advances.
  const settle = () => new Promise<void>(resolve => setImmediate(resolve));
  const at = (minutes: number) => new Date(T0 + minutes * MIN).toISOString();

  function report(leaseRole?: 'observe-only' | 'active', pollOverride?: 'force-poll') {
    const stateDir = directory();
    const multiMachine = {
      enabled: true, autoFailover: true, autoFailoverConfirm: true, failoverTimeoutMinutes: 5,
      telegramPolling: false, ...(leaseRole ? { leaseSelfHeal: { leaseRole } } : {}), ...(pollOverride ? { pollOverride } : {}),
    };
    const coordinator = new MultiMachineCoordinator(new StateManager(stateDir), { stateDir, multiMachine });
    const probes = {
      multiMachine, mayLead: () => !coordinator.isLeaseObserveOnly,
      telegram: () => telegramUsable(true, true, multiMachine), owner: () => true, model: () => true,
    };
    return ownTakeover(probes);
  }

  it('explains the polling default and explicit role only to the repair session', async () => {
    const sendLetter = sender();
    const p = pool({ reader: () => to, sendLetter });
    p.peer('Birch', report());
    p.peer('Alder', report('observe-only'));
    p.run(15);
    await settle();
    expect(sendLetter).toHaveBeenCalledTimes(1);
    const body = sendLetter.mock.calls[0][2];
    const line = (name: string) => body.split('\n').find((l: string) => l.startsWith(name));
    expect(line('Birch')).toContain('multiMachine.telegramPolling is false, so it follows by default');
    expect(line('Birch')).toContain('Permission to lead and the ability to read Telegram are checked separately.');
    expect(line('Alder')).toContain('multiMachine.leaseSelfHeal.leaseRole is set to observe-only');
    expect(line('Alder')).not.toContain('telegramPolling');
    for (const name of ['Birch', 'Alder']) expect(line(name)).toContain('This may be deliberate. Ask whoever looks after that computer');
    p.run(60);
    expect(p.opened[0].summary).toContain('Birch is set never to take over.');
    expect(p.opened[0].summary).toContain('Alder is set never to take over.');
    expect(p.opened[0].summary).not.toContain('multiMachine');
  });

  it('does not call a computer ready that may lead but reads no Telegram', async () => {
    const sendLetter = sender();
    const p = pool({ reader: () => to, sendLetter });
    p.peer('Fir', report('active'));
    p.run(15);
    await settle();
    expect(p.detector.status().machines).toMatchObject([{ name: 'Fir', ready: 'no', reasons: ['telegram'], cause: 'telegram-muted' }]);
    expect(sendLetter.mock.calls[0][2]).toContain('it would lead without reading Telegram');
    p.run(60);
    expect(p.opened[0].summary).toContain('Fir is not ready to answer you on Telegram.');
    expect(p.opened[0].summary).not.toContain('polling');
  });

  it('names only the default role when Telegram is read there all the same', async () => {
    const sendLetter = sender();
    const p = pool({ reader: () => to, sendLetter });
    p.peer('Rowan', report(undefined, 'force-poll'));
    p.run(15);
    await settle();
    expect(p.detector.status().machines).toEqual([{ machineId: 'm-Rowan', name: 'Rowan', ready: 'no', reasons: ['may-not-lead'], cause: 'polling-default' }]);
    expect(sendLetter.mock.calls[0][2]).not.toContain('without reading Telegram');
  });

  it('calls it ready when Telegram is read there all the same, or is not used at all', () => {
    const sendLetter = sender();
    const p = pool({ reader: () => to, sendLetter });
    p.peer('Fir', report('active', 'force-poll'));
    p.run(75);
    expect(p.detector.status().machines).toEqual([{ machineId: 'm-Fir', name: 'Fir', ready: 'yes', reasons: [] }]);
    expect(sendLetter).not.toHaveBeenCalled();
    expect(p.opened).toHaveLength(0);
    expect(telegramUsable(false, false, { telegramPolling: false })).toBe(true);
    expect(telegramUsable(true, false)).toBe(false);
  });

  it('keeps the original letter for a peer without a known restriction', async () => {
    const sendLetter = sender();
    const p = pool({ reader: () => to, sendLetter });
    p.peer('Elm', { ...READY, mayLead: false });
    p.peer('Ash', { ...READY, mayLead: false, cause: 'unrecognized' });
    p.run(15);
    await settle();
    p.run(60);
    expect(sendLetter.mock.calls[0][2]).toBe(p.opened[0].summary + '\nIf this still stands at ' +
      new Date(T0 + 75 * MIN).toTimeString().slice(0, 5) + ', the owner gets one line.');
    expect(p.opened[0].summary).toContain('Elm is set never to take over.');
    expect(p.opened[0].summary).toContain('Ash is set never to take over.');
  });

  it('sends the reasons to the live reader after fifteen minutes and leaves the owner alone', async () => {
    let reader: unknown = null;
    const sendLetter = sender();
    const p = pool({ reader: () => reader, sendLetter });
    p.peer('Beta', READY, { online: false });
    p.run(14);
    expect(sendLetter).not.toHaveBeenCalled();
    reader = { session: ' fixture-reader ', machine: to.machine };
    p.run(1);
    await settle();
    expect(sendLetter).toHaveBeenCalledWith(to, 'No other computer could take over', expect.stringContaining('Beta does not answer.'));
    const deadline = new Date(T0 + 75 * MIN).toTimeString().slice(0, 5);
    expect(sendLetter.mock.calls[0][2]).toContain(`If this still stands at ${deadline}, the owner gets one line.`);
    expect(p.opened).toHaveLength(0);
    expect(p.detector.status()).toMatchObject({ reader: true, letterAt: at(15), ownerAt: null });
  });

  it('opens the original owner item exactly once at the hour and respects dismissal', async () => {
    const p = gap();
    p.run(15);
    await settle();
    p.run(59.5);
    expect(p.opened).toHaveLength(0);
    p.run(0.5);
    expect(p.opened[0]).toMatchObject({ id: NO_SECOND_MACHINE_ID, summary: expect.stringContaining('Beta does not answer.') });
    expect(p.detector.status()).toMatchObject({ ownerAt: at(75) });
    Object.assign(p.items.get(NO_SECOND_MACHINE_ID)!, { status: 'DONE', closedBy: 'operator' });
    p.run(90);
    expect(p.opened).toHaveLength(1);
    expect(p.sendLetter).toHaveBeenCalledTimes(1);
  });

  it('clears a repaired gap silently and allows a fresh letter for the next gap', async () => {
    const p = gap();
    p.run(15);
    await settle();
    p.peer.online = true;
    p.run(70);
    expect(p.opened).toHaveLength(0);
    expect(p.sendLetter).toHaveBeenCalledTimes(1);
    const next = gap(p.stateDir, p.sendLetter);
    next.w.t = p.w.t;
    next.run(15);
    expect(p.sendLetter).toHaveBeenCalledTimes(2);
  });

  it('retries refusals every fifteen minutes without moving the first deadline', async () => {
    const send = sender().mockResolvedValueOnce({ phase: 'failed' }).mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ phase: 'expired' });
    const p = gap(directory(), send);
    for (let i = 1; i <= 4; i++) {
      p.run(14.5);
      expect(send).toHaveBeenCalledTimes(i - 1);
      p.run(0.5);
      await settle();
      expect(send).toHaveBeenCalledTimes(i);
    }
    expect(p.detector.status()).toMatchObject({ letterAt: at(60), ownerDueAt: at(75) });
    p.run(15);
    expect(p.opened).toHaveLength(1);
  });

  it('keeps the letter over a restart and watches fifteen minutes before the owner hears', async () => {
    const p = gap();
    p.run(15);
    await settle();
    const q = gap(p.stateDir, p.sendLetter);
    q.w.t = T0 + 74 * MIN;
    q.run(14.5);
    expect(q.opened).toHaveLength(0);
    q.run(0.5);
    expect(q.opened).toHaveLength(1);
    expect(q.detector.status()).toMatchObject({ letterAt: at(15), ownerAt: at(89) });
    q.run(60);
    expect(q.opened).toHaveLength(1);
    expect(q.sendLetter).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when the other machine was repaired while this server was off', async () => {
    const p = gap();
    p.run(15);
    await settle();
    const q = gap(p.stateDir, p.sendLetter);
    q.w.t = T0 + 80 * MIN;
    q.run(0); // not heard yet, so it still reads as offline
    q.peer.online = true;
    q.run(30);
    expect(q.opened).toHaveLength(0);
    expect(q.sendLetter).toHaveBeenCalledTimes(1);
    expect(q.detector.status()).toMatchObject({ openGapMode: null, letterAt: null });
  });

  it('sends one follow-up without Telegram and remembers it on restart', async () => {
    const p = gap();
    p.w.telegram = false;
    p.run(15);
    await settle();
    p.run(60);
    await settle();
    expect(p.sendLetter).toHaveBeenCalledTimes(2);
    expect(p.sendLetter.mock.calls[1][2]).toContain('I have no way to tell the owner.');
    const q = gap(p.stateDir, p.sendLetter);
    q.w.telegram = false;
    q.w.t = p.w.t;
    q.run(90);
    expect(q.detector.status()).toMatchObject({ repeatedAt: at(75), ownerUnavailable: true, ownerAt: null });
    expect(q.sendLetter).toHaveBeenCalledTimes(2);
    q.w.telegram = true;
    q.run(0);
    expect(q.opened).toHaveLength(1);
  });

  it('still reaches the owner at the deadline when the router never exists', async () => {
    const p = pool({ reader: () => to });
    p.peer('Beta', undefined);
    p.run(15);
    await settle();
    p.run(59);
    expect(p.opened).toHaveLength(0);
    p.run(1);
    expect(p.opened).toHaveLength(1);
  });

  it('records the intended recipient in practice mode without sending anything', () => {
    const audit = vi.fn();
    const sendLetter = sender();
    const p = pool({ reader: () => to, audit, sendLetter });
    p.w.dryRun = true;
    p.run(15);
    expect(audit).toHaveBeenCalledWith('would-raise', expect.objectContaining({ target: 'owner' }));
    p.peer('Beta', undefined);
    p.run(90);
    expect(audit).toHaveBeenCalledWith('would-raise', expect.objectContaining({ target: 'reader' }));
    expect(p.opened).toHaveLength(0);
    expect(sendLetter).not.toHaveBeenCalled();
  });

  it('keeps the letter and its hour when a restarted server follows for a few minutes first', async () => {
    const p = gap();
    p.run(15);
    await settle();
    const q = gap(p.stateDir, p.sendLetter);
    q.w.t = p.w.t;
    q.w.leads = false;
    q.run(5);
    q.w.leads = true;
    q.run(54.5);
    expect(q.opened).toHaveLength(0);
    q.run(0.5);
    expect(q.opened).toHaveLength(1);
    expect(p.sendLetter).toHaveBeenCalledTimes(1);
  });

  it('starts a new wait after leadership changes and ignores an unreadable receipt', async () => {
    const p = gap();
    p.run(15);
    await settle();
    p.w.leads = false;
    p.run(80);
    p.w.leads = true;
    p.run(14);
    expect(p.sendLetter).toHaveBeenCalledTimes(1);
    p.run(1);
    await settle();
    expect(p.sendLetter).toHaveBeenCalledTimes(2);
    const file = path.join(p.stateDir, 'state', 'machine-local', 'failover-gap-letter.json');
    SafeFsExecutor.atomicWriteFileSync(file, '{');
    const q = gap(p.stateDir, p.sendLetter);
    q.w.t = p.w.t;
    q.run(15);
    expect(q.sendLetter).toHaveBeenCalledTimes(3);
    expect(q.opened).toHaveLength(0);
  });

  it('keeps the direct owner path for a malformed reader and a single computer', () => {
    const sendLetter = sender();
    const single = pool({ reader: () => to, sendLetter });
    single.run(90);
    expect(single.opened).toHaveLength(1);
    const p = pool({ reader: () => ({ session: ' ', machine: to.machine }), sendLetter });
    p.peer('Beta', undefined);
    p.run(15);
    expect(p.opened).toHaveLength(1);
    expect(sendLetter).not.toHaveBeenCalled();
  });
});
