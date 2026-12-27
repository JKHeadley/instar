/**
 * A machine restarts by itself after one yes of its owner (machine-self-maintenance Part C to E).
 * The real decision, yes, history, controller, ledger and actuator run together; only the reading
 * of the machine, the other machines, the model and the command itself are stand-ins.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { HostMaintenanceStore } from '../../src/monitoring/machineMaintenance/HostMaintenanceStore.js';
import { RestartActuator } from '../../src/monitoring/machineMaintenance/RestartActuator.js';
import { RestartNowController } from '../../src/monitoring/machineMaintenance/RestartNowController.js';
import type { MachineSignals } from '../../src/monitoring/machineMaintenance/readings.js';
import type { Readiness } from '../../src/monitoring/machineMaintenance/enrolmentReadiness.js';

// Loaded for each case, so without the change every case fails by its own name.
const load = async () => ({
  ...await import('../../src/monitoring/machineMaintenance/AutomaticRestart.js'),
  ...await import('../../src/monitoring/machineMaintenance/AutomaticRestartRunner.js'),
  ...await import('../../src/monitoring/machineMaintenance/ReceiverHistory.js'),
  ...await import('../../src/monitoring/RestartGrantReader.js'),
  ...await import('../../src/monitoring/automaticRestartWiring.js'),
  ...await import('../../src/core/attribution/ownerWords.js'),
  ...await import('../../src/core/attribution/attributionRuntime.js'),
});
type Mods = Awaited<ReturnType<typeof load>>;
let m: Mods;
beforeEach(async () => { m = await load(); });

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const YES = 'demo-yes';
const AGAIN = 'demo-yes-again';
type Word = { id: string; at: string; conversation: string; before: string | null; text: string };
type Peer = { machineId: string; well: boolean; countdown: boolean; name?: string; restartAt?: number };

describe('restart by itself', () => {
  let dir: string; let clock: number; let bootAt: number; let who: { machineId: string; agent: string; ownerId: string };
  let signals: MachineSignals; let otherUsers: string[] | null; let shared: boolean; let throwaway: boolean; let mode: 'on' | 'off' | 'dry-run'; let ready: Readiness;
  let peers: Peer[]; let words: Word[]; let silent: string[]; let logs: Record<string, number>; let againAt: string; let laterSeen: string[]; let reading: string | null; let readings: number; let moved: boolean; let landing: boolean; let due: number | null; let byDay: boolean; let bearing: string;
  let epoch: { epoch: number; holder: string }; let spawned: string[][]; let told: string[]; let notices: string[]; let rows: Array<Record<string, unknown>>; let ruleRemovals: number;
  let store: HostMaintenanceStore; let runner: InstanceType<Mods['AutomaticRestartRunner']>; let controller: RestartNowController;

  const calm = (): MachineSignals => ({
    lastBootAt: null, processes: ['/sbin/launchd'], inputIdleMs: 3 * 60 * MIN, ttyUsers: [], ttyUsersRead: true, onBattery: false, batteryPercent: null, tmuxSessions: [],
  });
  const at = (ms: number) => new Date(ms).toISOString();

  function build(): void {
    const history = new m.ReceiverHistory(path.join(dir, 'lead.json'), () => epoch, () => clock);
    runner = new m.AutomaticRestartRunner({
      hostDir: dir, agent: 'demo', store, history, now: () => clock,
      mode: () => mode, leftAlone: () => fs.existsSync(path.join(dir, 'do-not-maintain.json')), throwaway: () => throwaway, ownUser: 'demo',
      signals: async () => signals, otherUsers: async () => otherUsers, shared: () => shared, readiness: async () => ready, peers: async () => peers,
      historyMark: () => 'mark', movedSince: () => moved, dueWindow: () => due, bootAt: async () => bootAt, heldFile: path.join(dir, 'held.json'), byDay: () => byDay, controller: () => controller, noticeSessions: async (t) => { notices.push(t); return 1; },
      removeRule: async () => { ruleRemovals += 1; return { ok: true }; }, record: (r) => { rows.push(r); }, leads: () => true, tellOwner: async (t) => { told.push(t); },
      grant: {
        hostDir: dir, now: () => clock, who: () => who, machineName: () => 'Demo Mac',
        source: async (m) => (m === YES ? { ok: true, id: YES, at: at(clock0) } : m === AGAIN ? { ok: true, id: AGAIN, at: againAt } : { ok: false, reason: 'not-found' }),
        tap: () => null,
        wordsSince: async (since, confirmed, grant) => {
          const machines = ['m_a', 'm_b', 'm_c'].map((id) => (silent.includes(id) ? { id } : { id, from: logs[id] ?? 0 }));
          const { open, full } = history.coverage(machines, Date.parse(confirmed), grant, []);
          return open.length ? { missing: open } : { words: words.filter((w) => w.at >= since || w.at === ''), answered: full };
        },
        read: async (input) => { readings += 1; laterSeen = input.later.map((w) => w.id); return reading === null ? null : { answer: reading as 'yes', reason: '', bearing }; },
      },
    });
    const actuator = new RestartActuator({
      store, platform: 'darwin', agent: 'demo', readBootAt: async () => bootAt, isThrowaway: () => false,
      freshCheck: (kind) => (kind === 'operator' ? null : runner.inLock()),
      spawn: async (command, args) => { spawned.push([command, ...args]); return { spawned: true, exitCode: 0, signal: null, timedOut: false }; },
    });
    controller = new RestartNowController({
      hostDir: dir, agent: 'demo', machineLabel: () => 'Demo Mac', store, now: () => clock,
      dispatch: async (input) => { const k = controller.readActive()?.automatic?.kind; if (k) await runner.prepare(k); return actuator.dispatch(input); },
      enrolled: async () => true, enabled: () => true, ingressArmed: () => true, readHolds: async () => [], readBootAt: async () => bootAt,
      sendOwner: async (t) => { told.push(t); return 1; }, noticeSessions: async (t) => { notices.push(t); return 1; },
      automatic: { mode: () => mode, refusal: (k) => runner.refusal(k), proofFailed: () => false, landing: async () => landing, tellFirst: (k) => k === 'wedge', record: (r) => { rows.push(r); } },
      setTimer: () => () => {},
    });
  }
  let clock0: number;
  const start = (kind: 'scheduled' | 'wedge' = 'scheduled') => controller.startByItself({ kind, reason: 'demo' });
  const tick = async (ms: number) => { clock += ms; await controller.step(); };

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-by-itself-'));
    clock0 = clock = 1_800_000_000_000; bootAt = clock - 8 * DAY; who = { machineId: 'm_b', agent: 'demo', ownerId: '7' };
    signals = calm(); otherUsers = []; shared = false; throwaway = false; mode = 'on'; ready = { mode: 'unattended', checks: [], ownerStep: null } as unknown as Readiness;
    peers = [{ machineId: 'm_a', well: true, countdown: false }, { machineId: 'm_c', well: true, countdown: false }]; silent = []; logs = {}; reading = 'yes'; readings = 0; moved = false; landing = false; due = null; byDay = false; bearing = 'a';
    words = [{ id: YES, at: at(clock0), conversation: 'telegram 1', before: 'May I restart the demo machine by myself when it is due?', text: 'Yes, always.' }];
    epoch = { epoch: 5, holder: 'm_b' }; spawned = []; told = []; notices = []; rows = []; ruleRemovals = 0;
    store = new HostMaintenanceStore({ dir, now: () => clock });
    build();
    await runner.tick(); // the lead is on record before the yes
    rows = [];
    clock += MIN;
    expect(await runner.give({ kind: 'owner-messages', refs: [YES] })).toMatchObject({ ok: true });
    clock += MIN;
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/machine-restart-by-itself.test.ts' }));

  it('restarts after ten minutes to save, tells the sessions first and the owner afterwards', async () => {
    expect(await start()).toMatchObject({ result: 'started', restartAt: clock + m.AUTOMATIC_DRAIN_MS });
    expect(notices[0]).toMatch(/in 10 minutes\. Save your place/);
    expect(told).toEqual([]);
    await tick(m.AUTOMATIC_DRAIN_MS);
    expect(spawned).toHaveLength(1);
    bootAt = clock + MIN; clock += 2 * MIN;
    build();
    await controller.resume();
    expect(told[0]).toMatch(/Demo Mac restarted by itself .* and is back/);
  });

  // Each of the cases in which it must not, at the start and once more directly before the command.
  const never: Array<[string, () => void, string]> = [
    // Only a Mac reads its keyboard and mouse.
    ...(process.platform === 'darwin' ? [
      ['someone uses the keyboard', () => { signals = { ...calm(), inputIdleMs: 1_000 }; }, 'person'],
      ['the keyboard could not be read', () => { signals = { ...calm(), inputIdleMs: null }; }, 'unread'],
    ] as Array<[string, () => void, string]> : []),
    ['a system update installs', () => { signals = { ...calm(), processes: ['/usr/bin/InstallAssistant'] }; }, 'update-or-disk'],
    ['a disk repair runs', () => { signals = { ...calm(), processes: ['/usr/sbin/diskutil repairVolume disk1'] }; }, 'update-or-disk'],
    ['its programs could not be read', () => { signals = { ...calm(), processes: null }; }, 'unread'],
    ['it runs on a battery under half', () => { signals = { ...calm(), onBattery: true, batteryPercent: 20 }; }, 'battery'],
    ['its power could not be read', () => { signals = { ...calm(), onBattery: null }; }, 'unread'],
    ['another person is logged in', () => { otherUsers = ['guest']; }, 'person'],
    ['other people work on it', () => { shared = true; }, 'shared'],
    ['who is logged in could not be read', () => { signals = { ...calm(), ttyUsersRead: false }; }, 'unread'],
    ['it cannot come back alone', () => { ready = { ...ready, mode: 'attended' }; }, 'cannot-return'],
    ['it is a test copy', () => { throwaway = true; }, 'test-copy'],
    ['it is switched off', () => { mode = 'off'; }, 'off'],
    ['the owner on file is another one', () => { who = { ...who, ownerId: '8' }; }, 'no-yes'],
    ['the record came from another machine', () => { who = { ...who, machineId: 'm_x' }; }, 'no-yes'],
    ['the owner said to leave this machine alone', () => { fs.writeFileSync(path.join(dir, 'do-not-maintain.json'), '{}'); }, 'no-yes'],
    ['his later words ask for a pause', () => { words.push({ id: 'w2', at: at(clock), conversation: 'app x', before: null, text: 'Keep the demo machine running this week.' }); reading = 'not-now'; }, 'no-yes'],
    ['no other machine is well', () => { peers = [{ machineId: 'm_a', well: false, countdown: false }]; }, 'other-machine'],
  ];
  it.each(never)('does not when %s', async (_name, change, id) => {
    change();
    expect(await start()).toMatchObject({ result: 'refused', id });
    expect(notices).toEqual([]);
  });
  it.each(never)('stops at the last look when %s', async (_name, change) => {
    await start();
    change();
    await tick(m.AUTOMATIC_DRAIN_MS);
    expect(spawned).toEqual([]);
    expect(controller.readActive()).toBeNull();
  });

  it('a stuck machine needs no healthy other one, but two never restart together: the smaller id goes on', async () => {
    peers = [{ machineId: 'm_a', well: false, countdown: false }];
    expect(await start('wedge')).toMatchObject({ result: 'started' });
    expect(told[0]).toMatch(/is stuck, so I am restarting it/);
    peers = [{ machineId: 'm_c', well: false, countdown: true }];
    await tick(m.AUTOMATIC_DRAIN_MS);
    expect(spawned).toHaveLength(1);
  });
  it('gives way at the last look to a machine with a smaller id', async () => {
    await start('wedge');
    peers = [{ machineId: 'm_a', well: false, countdown: true }];
    await tick(m.AUTOMATIC_DRAIN_MS);
    expect(spawned).toEqual([]);
  });

  it('in practice mode it writes down what it would do and touches nothing', async () => {
    mode = 'dry-run';
    expect(await start()).toEqual({ result: 'would-start' });
    expect(rows.at(-1)).toMatchObject({ event: 'would-restart', kind: 'scheduled' });
    expect([controller.readActive(), notices, told, spawned]).toEqual([null, [], [], []]);
  });

  it('asks what his words mean once in a window: an unchanged refusal or practice answer is not asked again, also after a new start of the server', async () => {
    const look = async () => { clock += 16 * MIN; await runner.tick(); return readings; };
    const write = (id: string) => words.push({ id, at: at(clock), conversation: 'telegram 1', before: null, text: 'Something else.' });
    readings = 0; due = 1; reading = 'not-now';
    expect([await look(), await look()]).toEqual([1, 1]);
    build();
    expect(await look()).toBe(1);
    write('demo-new');
    expect([await look(), await look()]).toEqual([2, 2]);
    // Practice by day leaves the night its own question.
    mode = 'dry-run'; reading = 'yes'; readings = 0;
    expect([await look(), await look()]).toEqual([1, 1]);
    expect(rows.at(-1)).toMatchObject({ event: 'would-restart' });
    due = 2;
    expect(await look()).toBe(2);
    // What would restart the machine is always decided anew.
    mode = 'on';
    await look();
    expect([readings, controller.readActive()?.automatic?.kind]).toEqual([3, 'scheduled']);
  });

  it('words that give no answer bring the owner one card for one due restart; a pause, a withdrawal and practice mode bring none', async () => {
    const night = async (r: string | null) => { reading = r; byDay = false; due = clock; clock += 16 * MIN; await runner.tick(); due = null; clock += 16 * MIN; await runner.tick(); expect(told).toEqual([]); };
    const morning = async () => { byDay = true; clock += 16 * MIN; await runner.tick(); clock += 16 * MIN; await runner.tick(); return told.splice(0); };
    await night('not-now');
    expect(await morning()).toEqual([]);
    mode = 'dry-run'; await night('unclear');
    expect(await morning()).toEqual([]);
    mode = 'on'; await night('unclear');
    const [card, ...more] = await morning();
    expect([card.startsWith('Restart Demo Mac now?'), more]).toEqual([true, []]);
    // Still due in the next night, and after a new start of the server: he has his card.
    await night('unclear'); build();
    expect(await morning()).toEqual([]);
    await night(null);
    expect(await morning()).toEqual([]);
    // Another message that bears on it, or a restart, opens the question again.
    bearing = 'b'; words.push({ id: 'demo-b', at: at(clock), conversation: 'telegram 1', before: null, text: 'Hm, the demo machine.' });
    await night('unclear');
    expect(await morning()).toHaveLength(1);
    bootAt = clock - 8 * DAY + 60 * MIN; await night(null);
    // He wrote in between, and it is a pause: nothing is asked through it.
    words.push({ id: 'demo-c', at: at(clock), conversation: 'telegram 1', before: null, text: 'Not this week.' }); reading = 'not-now';
    expect(await morning()).toEqual([]);
  });

  it('a landing moves the time minute by minute, at most half an hour', async () => {
    await start();
    landing = true;
    await tick(m.AUTOMATIC_DRAIN_MS);
    let moves = 0;
    while (!spawned.length && moves < 60) { moves += 1; await tick(m.AUTOMATIC_MOVE_LOOK_MS); }
    expect(moves).toBe(30);
  });

  it('a word taking it back during the countdown ends it, and old evidence never counts again', async () => {
    await start();
    words.push({ id: 'w2', at: at(clock), conversation: 'telegram 2', before: null, text: 'No more restarts on your own, please.' });
    reading = 'withdrawn';
    clock += MIN;
    await runner.tick();
    expect(controller.readActive()).toBeNull();
    expect(ruleRemovals).toBe(1);
    reading = 'yes'; clock += DAY;
    expect(await start()).toMatchObject({ result: 'refused', id: 'no-yes' });
    // The same old message under a new record is still old.
    expect(await runner.give({ kind: 'owner-messages', refs: [YES] })).toMatchObject({ ok: false, reason: expect.stringMatching(/took this back/) });
  });

  it('reads what he wrote from the first message a yes rests on, and asks who received only from the last', async () => {
    epoch = { epoch: 6, holder: 'm_c' }; clock += MIN; await runner.tick();
    epoch = { epoch: 7, holder: 'm_b' }; clock += MIN; await runner.tick();
    clock += MIN;
    words.push({ id: 'pause', at: at(clock0 + 1), conversation: 'app x', before: null, text: 'Not before Friday, my work is open.' }, { id: AGAIN, at: at(clock), conversation: 'telegram 1', before: null, text: 'Do restart it by yourself.' });
    silent = ['m_c']; clock += MIN;
    expect(await runner.give({ kind: 'owner-messages', refs: [YES] })).toMatchObject({ ok: false, reason: expect.stringMatching(/m_c/) });
    againAt = words.at(-1)!.at;
    expect(await runner.give({ kind: 'owner-messages', refs: [YES, AGAIN] })).toMatchObject({ ok: true });
    expect(laterSeen).toEqual(['pause']);
  });

  it('a message of the owner in the very last moment stops the command', async () => {
    await start();
    moved = true;
    await tick(m.AUTOMATIC_DRAIN_MS);
    expect(spawned).toEqual([]);
  });

  it('records no yes from a message that does not hold, or words that do not allow it', async () => {
    const file = path.join(dir, 'restart-grant.json');
    const before = fs.readFileSync(file, 'utf-8');
    expect(await runner.give({ kind: 'owner-messages', refs: ['made-up'] })).toMatchObject({ ok: false });
    reading = 'unclear';
    expect(await runner.give({ kind: 'owner-messages', refs: [YES] })).toMatchObject({ ok: false });
    reading = null;
    expect(await runner.give({ kind: 'owner-messages', refs: [YES] })).toMatchObject({ ok: false });
    expect(fs.readFileSync(file, 'utf-8')).toBe(before);
  });

  it('records no yes while a machine that may have led is silent, and names it', async () => {
    epoch = { epoch: 8, holder: 'm_b' }; silent = ['m_c']; // 6 and 7 were seen by nobody
    expect(await runner.give({ kind: 'owner-messages', refs: [YES] })).toMatchObject({ ok: false, reason: expect.stringMatching(/could not all be read: m_c/) });
  });

  it('a sleeping machine that never led since stops nothing; one that may have led does', async () => {
    silent = ['m_c'];
    expect(await start()).toMatchObject({ result: 'started' });
    await controller.stopByItself('test');
    // It led for a while, then this machine again.
    clock += MIN; epoch = { epoch: 6, holder: 'm_c' }; await runner.tick();
    await controller.stopByItself('test');
    clock += MIN; epoch = { epoch: 7, holder: 'm_b' }; await runner.tick();
    await controller.stopByItself('test');
    clock += DAY;
    expect(await start()).toMatchObject({ result: 'refused', id: 'no-yes', reason: expect.stringMatching(/could not all be read: m_c/) });
  });

  it('says so when another machine does not come back', async () => {
    mode = 'off';
    peers = [{ machineId: 'm_a', well: false, countdown: true, name: 'Demo Mini', restartAt: clock + 5 * MIN }];
    clock += 5 * MIN; await runner.tick();
    peers = [{ machineId: 'm_a', well: false, countdown: false }];
    clock += m.NOT_BACK_MS - MIN; await runner.tick();
    expect(told).toEqual([]);
    clock += 5 * MIN; await runner.tick();
    expect(told).toEqual([expect.stringMatching(/Demo Mini hasn't come back from its restart/)]);
  });
});

describe('who received his messages', () => {
  const s = (holder: string, epochFrom: number, epochTo: number, from: number, to: number) => ({ holder, epochFrom, epochTo, from, to });
  const g = { grantId: 'g', recordedAt: 450 };
  const history = (kept: unknown) => {
    const file = path.join(dir, 'lead.json');
    fs.writeFileSync(file, JSON.stringify(kept));
    return new m.ReceiverHistory(file, () => ({ epoch: 0, holder: null }), () => 500);
  };
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-receivers-')); });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/machine-restart-by-itself.test.ts' }));

  it('a missing number after a handover counts as "it may have led"; another machine\'s record fills it', () => {
    const own = [s('m_b', 5, 5, 0, 100), s('m_b', 8, 8, 300, 400)];
    const filled = [...own, s('m_a', 6, 7, 110, 290)];
    expect(m.mayHaveLed('m_c', 50, Infinity, own)).toBe(true);
    expect(m.mayHaveLed('m_c', 50, Infinity, filled)).toBe(false);
    expect(m.mayHaveLed('m_a', 50, Infinity, filled)).toBe(true);
    expect(m.mayHaveLed('m_a', 300, Infinity, filled)).toBe(false);
    expect(m.mayHaveLed('m_a', 0, 100, filled)).toBe(false);
    // Before the first record: nothing speaks against another machine, but its first holder may have led already.
    expect(m.mayHaveLed('m_c', -50, 50, filled)).toBe(false);
    expect(m.mayHaveLed('m_b', -50, -10, filled)).toBe(true);
  });
  it('one taken out of the group counts until its successor was seen', () => {
    const h = history({ lead: [s('m_old', 3, 3, 0, 100), s('m_b', 4, 4, 200, 400)], read: null });
    const open = (since: number) => h.coverage([{ id: 'm_b', from: 0 }], since, g, []).open;
    expect([open(50), open(150), open(250)]).toEqual([['m_old'], ['m_old'], []]);
    // Nobody followed it yet.
    expect(history({ lead: [s('m_old', 3, 3, 0, 100)], read: null }).coverage([{ id: 'm_b', from: 0 }], 250, g, []).open).toEqual(['m_old']);
  });
  it('a machine that lost its log, or starts it late, is not read for the time before', () => {
    const h = history({ lead: [s('m_b', 1, 1, 0, 100), s('m_c', 2, 2, 110, 200), s('m_b', 3, 3, 210, 400)], read: { grantId: 'g', until: { m_b: 90, m_c: 90 } } });
    const read = (from: number | null, since = 50) => h.coverage([{ id: 'm_b', from: 0 }, { id: 'm_c', from }], since, g, []);
    expect(read(null)).toMatchObject({ open: ['m_c'], full: ['m_b'] });
    expect(read(150)).toMatchObject({ open: ['m_c'], full: ['m_b'] });
    expect(read(90)).toMatchObject({ open: [], full: ['m_b', 'm_c'] });
    // It led only before this yes: nothing is missing, but it is not read in full either.
    expect(read(null, 250)).toMatchObject({ open: [], full: ['m_b'] });
  });
  it('a record of who led that begins after the yes has lost something', () => {
    const h = history({ lead: [s('m_b', 9, 9, 300, 400)], read: null });
    expect(h.coverage([{ id: 'm_b', from: 0 }, { id: 'm_c' }], 50, { grantId: 'g', recordedAt: 350 }, [])).toMatchObject({ open: [], untracked: ['m_c'] });
    expect(h.coverage([{ id: 'm_b', from: 0 }, { id: 'm_c' }], 50, { grantId: 'g', recordedAt: 200 }, []).open).toEqual(['m_c']);
  });
});

describe('restart by itself, put together', () => {
  const HOUR = 60 * MIN;
  let dir: string; let owner: number; let agent: string; let tapAt: number; let asked: number; let whileReading: () => void;
  let machines: Record<string, unknown>; let answers: Array<{ machine: string; answered: boolean; json?: unknown }>;
  const well = { enabled: true, restartNow: null, wedge: null };
  const active = { name: 'demo', status: 'active', role: 'standby', pairedAt: '2030-01-01T00:00:00.000Z', lastSeen: '' };
  const put = (file: string, body: unknown) => fs.writeFileSync(path.join(dir, file), JSON.stringify(body));
  const enrol = (over: Record<string, unknown> = {}) => put('enrolment.json', { machineId: 'm_b', maintainerAgent: 'demo', principal: 'telegram:7', proofOfTap: 'n1', enrolledAt: tapAt, ...over });
  const wire = () => m.wireAutomaticRestart({
    hostDir: dir, stateDir: dir, logPath: path.join(dir, 'log.jsonl'), agent, store: new HostMaintenanceStore({ dir }), modeSetting: () => 'on',
    machineId: () => 'm_b', machineLabel: () => 'Demo Mac', ownerUid: () => owner, appStore: () => null,
    attribution: () => ({ enabled: true, bindLeadHistory: () => {}, ownerWordsSince: async () => ({ words: [], from: '2030-01-01T00:00:00.000Z', peers: answers.filter((a) => a.answered).map((a) => ({ machine: a.machine, from: '2030-01-01T00:00:00.000Z' })), lead: [] }) }) as never,
    intelligence: { evaluate: async (p: string) => { whileReading(); return p.includes('"numbers"') ? '{"numbers":[]}' : '{"answer":"yes","reason":""}'; } } as unknown as IntelligenceProvider,
    lead: () => ({ epoch: 0, holder: null }), leads: () => true, registry: () => ({ version: 1, machines }) as never,
    askPeers: async () => { asked += 1; return answers; }, peerCanLead: () => true, peerName: (id: string) => `Demo ${id}`, throwaway: () => false, ownUser: 'demo',
    signals: async () => ({ lastBootAt: null, processes: ['/sbin/launchd'], inputIdleMs: 3 * HOUR, ttyUsers: [], ttyUsersRead: true, onBattery: false, batteryPercent: null, tmuxSessions: [] }),
    otherUsers: async () => [], shared: () => false, dueWindow: () => 1, bootAt: async () => 1, readiness: async () => ({ mode: 'unattended', checks: [], ownerStep: null }) as never,
    controller: () => null, noticeSessions: async () => 0, removeRule: async () => ({ ok: true }), tellOwner: async () => null, now: () => tapAt + HOUR,
  }).runner;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-wired-'));
    owner = 7; agent = 'demo'; tapAt = Date.parse('2030-02-01T12:00:00.000Z'); asked = 0; whileReading = () => {}; machines = { m_b: active }; answers = [];
    put('enrol-offers.json', [{ nonce: 'n1', machineId: 'm_b', used: true }]);
    enrol();
    expect(await wire().give({ kind: 'tap', refs: ['n1'] })).toMatchObject({ ok: true });
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/machine-restart-by-itself.test.ts' }));

  it('the tap counts only for the owner and the agent whose card it was', async () => {
    expect(await wire().refusal('scheduled')).toBeNull();
    owner = 8; // the record is moved to the new owner too: the tap stays the old one's
    expect(await wire().give({ kind: 'tap', refs: ['n1'] })).toMatchObject({ ok: false, reason: expect.stringMatching(/not on record/) });
    owner = 7; agent = 'neighbour';
    expect(await wire().give({ kind: 'tap', refs: ['n1'] })).toMatchObject({ ok: false, reason: expect.stringMatching(/not on record/) });
  });
  it.each<[string, () => void]>([
    ['the card was removed', () => SafeFsExecutor.safeUnlinkSync(path.join(dir, 'enrolment.json'), { operation: 'tests/unit/machine-restart-by-itself.test.ts' })],
    ['the card was answered anew', () => enrol({ enrolledAt: tapAt + MIN })],
    ['another agent took the card over', () => enrol({ maintainerAgent: 'neighbour' })],
  ])('stops in the lock when %s during the countdown', async (_name, change) => {
    const runner = wire();
    expect(await runner.refusal('scheduled')).toBeNull();
    await runner.prepare('scheduled');
    expect(runner.inLock()).toBeNull();
    await runner.prepare('scheduled');
    change();
    expect(runner.inLock()).toMatch(/changed at the last moment/);
    if (!fs.existsSync(path.join(dir, 'enrolment.json'))) { await runner.prepare('scheduled'); expect(runner.inLock()).toMatch(/not on record/); }
  });
  it('stops when the card was removed while the words were read', async () => {
    const runner = wire();
    whileReading = () => SafeFsExecutor.safeRmSync(path.join(dir, 'enrolment.json'), { force: true, operation: 'tests/unit/machine-restart-by-itself.test.ts' });
    expect(await runner.refusal('scheduled')).toBeNull();
    whileReading = () => {};
    enrol();
    await runner.prepare('scheduled');
    expect(runner.inLock()).toBeNull();
    // Again, now with no older reading to fall back on.
    const fresh = wire();
    whileReading = () => SafeFsExecutor.safeRmSync(path.join(dir, 'enrolment.json'), { force: true, operation: 'tests/unit/machine-restart-by-itself.test.ts' });
    await fresh.prepare('scheduled');
    expect(fresh.inLock()).toMatch(/changed at the last moment/);
  });
  it('another machine without an address, or with an answer that says nothing, is there and not well', async () => {
    expect(await wire().refusal('scheduled')).toBeNull(); // the only machine
    expect(asked).toBe(0);
    machines = { m_b: active, m_c: active };
    expect(await wire().refusal('scheduled')).toMatchObject({ id: 'other-machine' });
    for (const json of [{}, { enabled: true }, { ...well, restartNow: {} }, null]) {
      answers = [{ machine: 'm_c', answered: true, json }];
      expect(await wire().refusal('scheduled')).toMatchObject({ id: 'other-machine' });
    }
    answers = [{ machine: 'm_c', answered: true, json: well }];
    expect(await wire().refusal('scheduled')).toBeNull();
    machines = {};
    expect(await wire().refusal('scheduled')).toMatchObject({ id: 'unread' });
  });
});

describe('his later words', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-owner-words-')); });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/machine-restart-by-itself.test.ts' }));
  const log = (rows: unknown[]) => fs.appendFileSync(path.join(dir, 'telegram-messages.jsonl'), rows.map((r) => JSON.stringify(r) + '\n').join(''));
  const row = (messageId: number, topicId: number, text: string, timestamp: string | undefined, person = true, telegramUserId = 7) => ({ messageId, topicId, text, timestamp, fromUser: person, ...(person ? { telegramUserId } : {}) });

  it('come from every conversation, only his own, with the question before them; a row without a time is kept', async () => {
    log([row(1, 1, 'early', '2030-01-01T00:00:00.000Z'), row(2, 2, 'Shall I leave the demo machine on?', '2030-01-02T00:00:00.000Z', false), row(3, 2, 'yes', '2030-01-02T00:01:00.000Z'), row(4, 3, 'not mine', '2030-01-02T00:02:00.000Z', true, 9), row(5, 3, 'no time', undefined)]);
    const got = await m.ownerWordsHere({ stateDir: dir, telegramOwner: () => '7', slackOwner: () => null, authorshipOf: () => undefined }, '2030-01-01T12:00:00.000Z');
    expect(got!.from).toBe('2030-01-01T00:00:00.000Z');
    expect(got!.words.map((w) => [w.id, w.at, w.before])).toEqual([['telegram:3/5', '', null], ['telegram:2/3', '2030-01-02T00:01:00.000Z', 'Shall I leave the demo machine on?']]);
  });

  it('a machine that goes away between two pages was not read to the end', async () => {
    log([row(1, 1, 'early', '2030-01-01T00:00:00.000Z')]);
    let listed = 2;
    const page = (more: boolean, from: string) => ({ words: [], from, more });
    const runtime = new m.AttributionRuntime({
      stateDir: dir, projectDir: dir, machineId: 'm_b', machineName: 'm_b', intelligence: null, config: () => undefined, isEnabled: () => true, configuredOwnerUid: () => 7,
      peers: () => ['m_a', 'm_c'].slice(0, listed).map((machineId) => ({ machineId, url: `http://127.0.0.1:1/${machineId}`, kind: 'lan' as const })),
      fetchImpl: (async (url: string) => {
        const first = String(url).includes('round=0');
        const body = page(first, first ? '2029-01-01T00:00:00.000Z' : '2029-02-01T00:00:00.000Z');
        if (String(url).includes('/m_c/')) listed = 1;
        return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }) as typeof fetch,
    });
    // m_c had more to say and is gone; of m_a the later beginning counts.
    expect((await runtime.ownerWordsSince('2030-01-01T00:00:00.000Z'))!.peers).toEqual([{ machine: 'm_a', from: '2029-02-01T00:00:00.000Z' }]);
  });

  it('the last look sees a word of a person, not the agent\'s own lines', () => {
    log([row(1, 1, 'a', '2030-01-01T00:00:00.000Z')]);
    const mark = new m.OwnerWordMark(dir, () => null);
    const then = mark.take()!;
    log([row(2, 1, 'agent line', '2030-01-01T00:01:00.000Z', false)]);
    expect(mark.movedSince(then)).toBe(false);
    log([row(3, 1, 'wait', '2030-01-01T00:02:00.000Z')]);
    expect(mark.movedSince(then)).toBe(true);
  });
});

describe('RestartGrantReader', () => {
  const word = (id: string, text: string): Word => ({ id, at: '2030-01-02T00:00:00.000Z', conversation: 'telegram 1', before: null, text });
  const input = { grantId: 'g1', machine: 'Demo Mac', agent: 'demo', cited: [word('y', 'Yes, always.')], later: [word('a', 'Nice weather.'), word('b', 'Leave the demo machine on.')], tapText: null };
  const reader = (answers: string[]) => {
    const prompts: string[] = [];
    return { prompts, read: m.makeRestartGrantReader({ evaluate: async (p: string) => { prompts.push(p); return answers.shift() ?? ''; } } as unknown as IntelligenceProvider)! };
  };
  it('decides on the later messages the first pass picked', async () => {
    const { prompts, read } = reader(['{"numbers":[2]}', '{"answer":"not-now","reason":"a pause"}']);
    expect(await read(input)).toMatchObject({ answer: 'not-now', reason: 'a pause' });
    expect(prompts[1]).toContain('Leave the demo machine on.');
    expect(prompts[1]).not.toContain('Nice weather.');
  });
  it('reads each message once for one yes, takes months of messages, and says so when one look is not enough', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-read-')); const file = path.join(dir, 'read.json');
    try {
      const long = 'x'.repeat(m.PART_CHARS - 1_000);
      const later = Array.from({ length: m.MAX_PARTS + 1 }, (_, i) => word(`l${i}`, `${i} ${long}`));
      let asked: string[] = [];
      const read = m.makeRestartGrantReader({ evaluate: async (p: string) => { asked.push(p); return p.includes('"numbers"') ? '{"numbers":[]}' : '{"answer":"yes","reason":""}'; } } as unknown as IntelligenceProvider, Date.now, file)!;
      const look = async (over: object) => { asked = []; const r = await read({ ...input, later, ...over }); return [typeof r === 'object' ? r?.answer : r, asked.length]; };
      expect(await look({})).toEqual(['too-long', m.MAX_PARTS]);
      expect(await look({})).toEqual(['yes', 2]);
      expect(await look({})).toEqual(['yes', 1]);
      // A changed message, another yes or another machine is read again.
      expect(await look({ later: [...later.slice(1), word('l0', 'changed')] })).toEqual(['yes', 2]);
      expect(await look({ later: [word('l0', 'changed')], grantId: 'g2' })).toEqual(['yes', 2]);
      expect(await look({ later: [word('l0', 'changed')], grantId: 'g2', machine: 'Other Mac' })).toEqual(['yes', 2]);
      expect(fs.readFileSync(file, 'utf-8')).not.toContain('changed');
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/machine-restart-by-itself.test.ts' }); }
  });
  it('an answer that cannot be read, in either pass, is no answer', async () => {
    expect(await reader(['none of them']).read(input)).toBeNull();
    expect(await reader(['{"numbers":[9]}']).read(input)).toBeNull();
    expect(await reader(['{"numbers":[]}', '{"answer":"sure"}']).read(input)).toBeNull();
  });
});
