/**
 * Project Momentum S10 wiring integrity (docs/specs/project-momentum-s10-continuation.md, Replay and test cases: "Wiring
 * test"). A part whose wiring is silently dropped passes its own unit tests but fails here:
 * - the gated writers are real (closed: refused `gated:projectMomentumS10`, the writer never called; open: passed through);
 * - the reservation ledger is the one the intake and the Chief of Staff executor use (cosInject and the stopgap reserve on
 *   `rt.ledger`, and `heldForCos` reads it);
 * - the protocol's `momentum-outstanding` check reads the S10 handle (server.ts: getProjectMomentumS10()?.heldForCos);
 * - the input readers are real (observeClaudePromptLine / observeCodexComposerFrame, and the guard pass calls the panes);
 * - the turn-end trigger runs tickOne on the lease holder and sends one rate-limited mesh nudge otherwise;
 * - the chain rule's `momentum` input carries `chain` only with the S10 gate open;
 * - buildS10ServerHandles has no side effect, and each handle delegates to the session layer it names.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildS10Runtime, observeClaudePromptLine, type S10Runtime, type S10RuntimeDeps } from '../../src/server/projectMomentumS10Runtime.js';
import { buildS10ServerHandles, type S10ServerInputs } from '../../src/server/projectMomentumS10Wiring.js';
import { getProjectMomentumS10, setProjectMomentumS10 } from '../../src/server/projectMomentumS10Handle.js';
import { gatedS10Write, gatedMomentumWrite } from '../../src/core/ProjectMomentumRecords.js';
import { composerHmac } from '../../src/core/MomentumWakeReceipt.js';
import { observeCodexComposerFrame } from '../../src/core/CodexComposerAdapter.js';
import { S10_DEFAULTS } from '../../src/core/MomentumContinuation.js';
import { checkStateConfigFor, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';
import { ChiefOfStaffActionProtocol, type CosProtocolDeps } from '../../src/core/ChiefOfStaffActionProtocol.js';
import { chiefOfStaffRecordStoreSchema, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROOT = path.join(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf-8');
const KEY = 'telegram:7001';
const KEY_X = 'telegram:7002';
const vctx = { countDroppedField: () => {}, countJailReject: () => {} };

const made: Array<{ rt: S10Runtime; dir: string }> = [];
afterEach(() => {
  vi.useRealTimers();
  setProjectMomentumS10(null);
  for (const m of made.splice(0)) { m.rt.stop(); SafeFsExecutor.safeRmSync(m.dir, { recursive: true, force: true, operation: 'tests/unit/project-momentum-s10-wiring.test.ts' }); }
});

function runtime(over: Partial<S10RuntimeDeps> = {}, gate = { open: true }) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'pm-s10-wiring-'));
  const writes: Array<{ type: string; conversationKey: string; body: Record<string, unknown> }> = [];
  const typed: string[] = [];
  const startedAt = new Date(Date.now() - 3_600_000).toISOString();
  const rt = buildS10Runtime({
    stateDir: dir, machineId: 'm1', enabled: () => true, gateOpen: () => gate.open, holdsLease: () => true,
    union: () => ({ complete: true, entries: [] }),
    write: (r) => { writes.push(r); return { outcome: 'emitted' }; },
    runningSessions: () => [
      { id: 'i1', tmuxSession: 'echo-a', telegramTopicId: 7001, framework: 'claude-code', startedAt },
      { id: 'i2', tmuxSession: 'echo-x', telegramTopicId: 7002, framework: 'codex-cli', startedAt },
    ],
    sessionWorkState: async () => 'idle',
    typeInto: (_t, _topic, text) => { typed.push(text); return true; },
    cos: { isOwnerPaused: () => false, isParked: () => false },
    config: () => S10_DEFAULTS,
    ...over,
  });
  made.push({ rt, dir });
  return { rt, writes, typed, gate };
}

describe('the gated writers are real', () => {
  it('gatedS10Write refuses every S10 shape with the gate closed and passes it with the gate open; other shapes always pass', () => {
    const calls: string[] = [];
    let open = false;
    const w = gatedS10Write(() => open, (r: { type: string; body?: Record<string, unknown> }) => { calls.push(r.type); return { outcome: 'emitted' }; });
    const s10Shapes = [
      { type: 'wake-receipt', body: {} },
      { type: 'delivery-reservation', body: {} },
      { type: 'cos-request', body: { cause: 'delivery-stuck' } },
      { type: 'wake-intent', body: { state: 'uncertain' } },
    ];
    for (const s of s10Shapes) expect(w(s)).toEqual({ outcome: 'gated:projectMomentumS10' });
    expect(calls).toEqual([]);
    expect(w({ type: 'momentum-freshness', body: {} })).toEqual({ outcome: 'emitted' });
    expect(w({ type: 'wake-intent', body: { state: 'sent' } })).toEqual({ outcome: 'emitted' });
    open = true;
    for (const s of s10Shapes) expect(w(s)).toEqual({ outcome: 'emitted' });
    expect(calls).toHaveLength(2 + s10Shapes.length);
    // An unreadable gate is closed.
    const thrown = gatedS10Write(() => { throw new Error('pool'); }, () => ({ outcome: 'emitted' }));
    expect(thrown({ type: 'wake-receipt' })).toEqual({ outcome: 'gated:projectMomentumS10' });
    expect(typeof gatedMomentumWrite).toBe('function');
  });

  it('the runtime writes its replicated reservation only through the gate (re-read on every write)', () => {
    const { rt, writes, gate } = runtime();
    gate.open = false;
    rt.publishReservation(KEY);
    expect(writes).toHaveLength(0);
    gate.open = true;
    rt.publishReservation(KEY);
    expect(writes).toEqual([expect.objectContaining({ type: 'delivery-reservation', conversationKey: KEY })]);
    expect(writes[0].body).toMatchObject({ ownerMachineId: 'm1', mode: 's7', generation: 0 });
  });

  it('projectMomentumRuntime builds the S10 writer from the raw emitter (the runtime gates it), and routes and server.ts read the S10 handle', () => {
    const rt = read('src/server/projectMomentumRuntime.ts');
    expect(rt).toContain("gateOpen: () => { try { return _pmGate() && d.s10GateOpen?.() === true; } catch { return false; } }");
    expect(rt).toContain('(await import(\'./projectMomentumS10Handle.js\')).setProjectMomentumS10(rt.s10);');
    expect(read('src/server/projectMomentumS10Runtime.ts')).toContain('const gatedWrite = gatedS10Write(poolGate, d.write);');
    const routes = read('src/server/routes.ts');
    expect((routes.match(/s10: \(\) => getProjectMomentumS10\(\),/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(routes).toContain('legacyStopgap: async (key, sreq) => {');
  });
});

describe('one reservation ledger for the intake and the Chief of Staff executor', () => {
  it('cosInject reserves on rt.ledger; the stopgap and a direct reserve then see it held; heldForCos reads it', async () => {
    const { rt, typed } = runtime();
    rt.ledger.setMode(KEY, 's10');
    const K = 'telegram:7001:7:1';
    expect(await rt.cosInject({ conversationKey: KEY, idempotencyKey: K, text: 'Please continue.', tmux: 'echo-a' })).toEqual({ injectId: `echo-a:${K}` });
    expect(typed).toHaveLength(1);
    expect(typed[0]).toContain(`key ${K}]`);
    expect(rt.ledger.held(KEY)).toMatchObject({ deliveryId: K, source: 'cos', state: 'delivered' });
    expect(rt.heldForCos(KEY)).toEqual({ deliveryId: K, aliases: [] });
    expect(rt.ledger.reserve({ bindingKey: KEY, deliveryId: 'ffffffffffffffff', source: 'stopgap' })).toMatchObject({ outcome: 'refused', reason: 'momentum-outstanding', heldBy: 'cos' });
    const again = await rt.cosInject({ conversationKey: KEY, idempotencyKey: 'telegram:7001:7:2', text: 'Another.', tmux: 'echo-a' });
    expect(again).toMatchObject({ refused: 'momentum-outstanding' });
    expect(typed).toHaveLength(1);
    // A Momentum wake: one delivery W, with the executor's key K as its alias.
    rt.ledger.consume(KEY, [K]);
    const W = '0123456789abcdef0123456789abcdef';
    await rt.cosInject({ conversationKey: KEY, idempotencyKey: 'telegram:7001:7:3', text: `Go. [momentum-wake ${W}]`, tmux: 'echo-a', momentumWakeId: W });
    expect(rt.ledger.held(KEY)).toMatchObject({ deliveryId: W, aliases: ['telegram:7001:7:3'], source: 'momentum' });
  });

  it.each([true, false])('checks current evidence before a reserved fix wake (current=%s)', async (current) => {
    const { rt, typed } = runtime();
    rt.ledger.setMode(KEY, 's10');
    const check = vi.fn(() => current);
    const result = await rt.momentumInject(KEY, 'echo-a', 'Continue.', undefined, check);
    expect(check).toHaveBeenCalledTimes(1);
    expect(typed).toHaveLength(current ? 1 : 0);
    expect(result).toEqual(current
      ? { delivered: true, dropped: null }
      : { delivered: false, dropped: 'momentum-observation-changed' });
  });

  it('an s7 binding is left to the legacy path (cosInject and momentumInject return null)', async () => {
    const { rt, typed } = runtime();
    expect(await rt.cosInject({ conversationKey: KEY, idempotencyKey: 'telegram:7001:7:1', text: 'x', tmux: 'echo-a' })).toBeNull();
    expect(await rt.momentumInject(KEY, 'echo-a', 'x')).toBeNull();
    expect(typed).toHaveLength(0);
  });

  it('server.ts: the executor inject reserves through the S10 handle before its legacy path, and the S12b fix wake does too', () => {
    const src = read('src/commands/server.ts');
    expect(src).toContain('const _s10Inject = await getProjectMomentumS10()?.cosInject({ conversationKey, idempotencyKey, text: text ?? \'\', tmux: name, ...(momentumWakeId ? { momentumWakeId } : {}), ...(momentumEpisodeKey ? { momentumEpisodeKey } : {}), beforeInject });');
    expect(src).toContain('if (_s10Inject) return _s10Inject;');
    expect(src).toContain('const _s10Fix = await getProjectMomentumS10()?.momentumInject(`telegram:${t}`, name, text, undefined, beforeInject);');
    expect(src).toContain("s10Server: _pmS10Server,");
    expect(src).toContain("'momentum-turn-end': async (cmd) => {");
    expect(src).toContain("'momentum-stopgap': async (cmd) => {");
  });
});

/** The Chief of Staff journal in memory, through the real CoS validator. */
function cosProtocol(momentumHeld: CosProtocolDeps['momentumHeld']) {
  const entries: UnionEntry[] = [];
  let clock = 1000;
  const emit = (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
    const hlc = { physical: Date.now() + ++clock, logical: 0, node: 'm1' };
    const data = build(hlc, 'm1');
    const v = data ? chiefOfStaffRecordStoreSchema.validate(data, vctx) : null;
    if (!v) return { outcome: 'dropped' };
    entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin: 'm1' }, origin: 'm1' });
    return { outcome: 'emitted', seq: entries.length };
  };
  const injects: string[] = [];
  const deps: CosProtocolDeps = {
    enabled: () => true, now: () => Date.now(), machineId: 'm1',
    journal: { emit, awaitDurable: async () => {}, flush: () => {}, loadUnion: () => entries.slice() },
    lease: { currentHolder: () => 'm1', freshRenewalWithin: () => true, ttlMs: 30_000, currentEpoch: () => 7, holdsLease: () => true },
    ownerOf: () => 'm1', sign: (c) => `sig(${c})`, verify: (c, s) => s === `sig(${c})`,
    runRegistry: { stateFor: () => 'none', findByIdempotencyKey: () => null },
    reconcilerCondition: () => 'healthy', resumeQueueHolds: () => false, moveInProgress: () => false, operatorStoppedSince: () => false,
    operatorLeaseLive: () => true, actionGate: () => ({ nextActionAllowedAt: null, newestCheckAgeMs: 1000 }), laggingFoldMs: 30 * 60_000,
    withConversationLock: async (_k, fn) => fn(),
    executors: { startRun: async () => ({ runId: 'r' }), inject: async ({ idempotencyKey }) => { injects.push(idempotencyKey); return { injectId: `i:${idempotencyKey}` }; }, liveSession: () => true },
    momentumHeld, route: async () => null, maxRunHours: 4,
  };
  return { protocol: new ChiefOfStaffActionProtocol(deps), injects };
}

describe("the protocol's momentum-outstanding check reads the S10 handle", () => {
  it('with the handle set and a delivery held, a restart-inject claim is refused; with no handle it proceeds', async () => {
    const { rt } = runtime();
    rt.ledger.setMode(KEY, 's10');
    await rt.cosInject({ conversationKey: KEY, idempotencyKey: 'telegram:7001:6:1', text: 'held one', tmux: 'echo-a' });
    // Exactly server.ts's wiring of the dep.
    const { protocol, injects } = cosProtocol((conversationKey) => getProjectMomentumS10()?.heldForCos(conversationKey) ?? null);
    setProjectMomentumS10(rt);
    expect(await protocol.claim({ conversationKey: KEY, action: 'restart-inject', payload: { text: 'another' } })).toEqual({ outcome: 'rejected', reason: 'momentum-outstanding' });
    expect(injects).toHaveLength(0);
    setProjectMomentumS10(null);
    expect((await protocol.claim({ conversationKey: KEY, action: 'restart-inject', payload: { text: 'another' } })).outcome).toBe('started');
    expect(injects).toHaveLength(1);
    expect(read('src/commands/server.ts')).toContain('momentumHeld: (conversationKey) => getProjectMomentumS10()?.heldForCos(conversationKey) ?? null,');
  });

  it('the gate closed: heldForCos is null (the S12b claim exactly)', async () => {
    const { rt, gate } = runtime();
    rt.ledger.setMode(KEY, 's10');
    await rt.cosInject({ conversationKey: KEY, idempotencyKey: 'telegram:7001:7:1', text: 'held one', tmux: 'echo-a' });
    gate.open = false;
    expect(rt.heldForCos(KEY)).toBeNull();
  });
});

describe('the input readers are real', () => {
  it('observeClaudePromptLine: unknown without a pane or prompt, cleared for an empty box or ghost text, present (exact by HMAC) for real text', () => {
    const key = 'k'.repeat(64);
    const text = 'Do your next step now';
    const h = composerHmac(text, key);
    expect(observeClaudePromptLine(null, text, key, h)).toEqual({ obs: 'unknown', exact: false });
    expect(observeClaudePromptLine('no prompt here', text, key, h)).toEqual({ obs: 'unknown', exact: false });
    expect(observeClaudePromptLine('────\n❯ \n\n', text, key, h)).toEqual({ obs: 'cleared', exact: false });
    const pane = `────\n❯ ${text}\n────\n`;
    expect(observeClaudePromptLine(pane, text, key, h, pane)).toEqual({ obs: 'present', exact: true });
    expect(observeClaudePromptLine(pane, text, key, composerHmac('other', key), pane)).toEqual({ obs: 'present', exact: false });
    expect(observeClaudePromptLine(pane, text, key, h, `────\n❯ \x1b[2m${text}\x1b[0m\n────\n`)).toEqual({ obs: 'cleared', exact: false });
    // No ANSI capture: the ghost check cannot tell, so the read is unknown (fail closed).
    expect(observeClaudePromptLine(pane, text, key, h, null)).toEqual({ obs: 'unknown', exact: false });
  });

  it('observeCodexComposerFrame: an absent or unstable frame is unknown, never cleared', () => {
    expect(observeCodexComposerFrame(null, 'x', 'k')).toBe('unknown');
    const frame = { ansiViewport: '› \n', joinedViewport: '› \n', cursorX: 2, cursorY: 0, width: 80, height: 24, alternateOn: false, paneInMode: false, stableMetadata: false };
    expect(observeCodexComposerFrame(frame, 'x', 'k')).toBe('unknown');
  });

  it('the guard pass reads each held binding through its pane handle (Codex frame; Claude prompt line with its ANSI capture)', async () => {
    const frames: string[] = []; const panes: string[] = []; const ansi: string[] = [];
    const { rt } = runtime({
      captureCodexFrame: (t) => { frames.push(t); return null; },
      capturePane: (t) => { panes.push(t); return null; },
      capturePaneAnsi: (t) => { ansi.push(t); return null; },
    });
    for (const k of [KEY, KEY_X]) rt.ledger.setMode(k, 's10');
    await rt.cosInject({ conversationKey: KEY, idempotencyKey: 'telegram:7001:7:1', text: 'a', tmux: 'echo-a' });
    await rt.cosInject({ conversationKey: KEY_X, idempotencyKey: 'telegram:7002:7:1', text: 'b', tmux: 'echo-x' });
    await rt.guardPass();
    expect(frames).toEqual(['echo-x']);
    expect(panes).toEqual(['echo-a']);
    expect(ansi).toEqual(['echo-a']);
    // An unknown read holds the delivery (it never releases or retypes it).
    expect(rt.ledger.held(KEY)!.reads.at(-1)).toMatchObject({ obs: 'unknown', idle: true });
    expect(rt.ledger.held(KEY_X)!.state).toBe('delivered');
  });
});

describe('the turn-end trigger and its rate limit', () => {
  it('on the lease holder the trigger runs tickOne for the key', async () => {
    const ticks: string[] = []; const mesh: unknown[] = [];
    const { rt } = runtime({ holdsLease: () => true, tickOne: async (k) => { ticks.push(k); }, leaseHolder: () => 'm2', meshSend: async (_m, c) => { mesh.push(c); } });
    rt.trigger(KEY);
    await Promise.resolve();
    expect(ticks).toEqual([KEY]);
    expect(mesh).toHaveLength(0);
    expect(await rt.turnEnd(KEY)).toEqual({ ran: true });
    expect(ticks).toEqual([KEY, KEY]);
  });

  it('off the lease holder: 30 triggers in 10 s send one nudge in flight, merged into one follow-up after it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    const sent: Array<{ to: string; cmd: Record<string, unknown> }> = [];
    const hold: { release?: () => void } = {};
    const ticks: string[] = [];
    const { rt } = runtime({
      holdsLease: () => false, tickOne: async (k) => { ticks.push(k); }, leaseHolder: () => 'm-lease',
      meshSend: (to, cmd) => { sent.push({ to, cmd }); return sent.length === 1 ? new Promise<void>((r) => { hold.release = r; }) : Promise.resolve(); },
    });
    for (let i = 0; i < 30; i++) { rt.trigger(KEY); await vi.advanceTimersByTimeAsync(333); }
    expect(sent).toEqual([{ to: 'm-lease', cmd: { type: 'momentum-turn-end', conversationKey: KEY } }]);
    expect(ticks).toHaveLength(0);
    // The first nudge answers: the merged triggers go out as ONE more nudge, no sooner than 10 s after the first.
    hold.release!();
    await vi.advanceTimersByTimeAsync(50);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toHaveLength(2);
    // Another key has its own limit.
    rt.trigger(KEY_X);
    expect(sent).toHaveLength(3);
    expect(sent[2].cmd).toEqual({ type: 'momentum-turn-end', conversationKey: KEY_X });
    // Off the lease holder the mesh handler runs no pass.
    expect(await rt.turnEnd(KEY)).toEqual({ ran: false });
  });

  it('no lease holder known: the trigger sends nothing (the timer pass is the backstop)', () => {
    const mesh: unknown[] = [];
    const { rt } = runtime({ holdsLease: () => false, leaseHolder: () => null, meshSend: async (_m, c) => { mesh.push(c); } });
    rt.trigger(KEY);
    expect(mesh).toHaveLength(0);
  });
});

describe("the chain rule's momentum input", () => {
  it('carries `chain` only when the S10 gate is open', () => {
    const open = checkStateConfigFor(CHIEF_OF_STAFF_LOOP_DEFAULTS, null, KEY, { s10GateOpen: true });
    expect(open.momentum?.chain).toEqual({ chainedWakesPerDay: 24 });
    expect(checkStateConfigFor(CHIEF_OF_STAFF_LOOP_DEFAULTS, null, KEY, { s10GateOpen: true, chainedWakesPerDay: 99 }).momentum?.chain).toEqual({ chainedWakesPerDay: 48 });
    expect(checkStateConfigFor(CHIEF_OF_STAFF_LOOP_DEFAULTS, null, KEY, { s10GateOpen: false, chainedWakesPerDay: 5 }).momentum).not.toHaveProperty('chain');
    expect(checkStateConfigFor(CHIEF_OF_STAFF_LOOP_DEFAULTS, null, KEY, {}).momentum).not.toHaveProperty('chain');
    expect(checkStateConfigFor(CHIEF_OF_STAFF_LOOP_DEFAULTS, null, KEY, null).momentum).toBeNull();
  });

  it('the runtime adds the chain input to the pacing only while the S10 runtime is active', () => {
    expect(read('src/server/projectMomentumRuntime.ts')).toContain("...(s10 && s10.active() ? { chainedWakesPerDay: d.liveConfig.get<unknown>('projectMomentum.chainedWakesPerDay', undefined), s10GateOpen: true } : {}),");
  });
});

describe('buildS10ServerHandles (src/server/projectMomentumS10Wiring.ts)', () => {
  function inputs() {
    const sm = {
      listRunningSessions: vi.fn(() => [{ tmuxSession: 'echo-a', claudeSessionId: 'abcd1234-0000', subscriptionAccountId: 'acct', cwd: '/w' }]),
      captureCodexComposerFrame: vi.fn(() => null), captureOutput: vi.fn(() => 'pane'), captureOutputAnsi: vi.fn(() => 'ansi'),
      sendKey: vi.fn(() => true), submitMomentumWake: vi.fn(async () => true),
    };
    const i = {
      sessionManager: sm,
      telegram: { getOwnerUserId: vi.fn(() => 42) },
      subscriptionPool: { get: vi.fn(() => ({ configHome: '/acct-home' })) },
      subagentTracker: { getActiveSubagents: vi.fn(() => [{ agentId: 'a1', startedAt: '2026-11-29T00:00:00Z' }, { agentId: 'bad', startedAt: 'nope' }]) },
      messageRouter: { send: vi.fn(async () => ({ phase: 'delivered' })) },
      stuckInputSentinel: { escalationFinished: vi.fn(() => true) },
      projectName: 'echo', selfMachineId: 'm1', projectDir: '/proj',
      sessionRefresh: vi.fn(() => ({ refreshSession: vi.fn(async () => ({ ok: true })) })),
      inboundQueue: vi.fn(() => ({ enqueueLive: vi.fn(() => ({ result: 'queued' })) })),
      ownerOf: vi.fn((k: string) => (k === 'telegram:1' ? 'm2' : 'm1')),
      standDownRegistry: vi.fn(() => ({ getBySession: vi.fn(() => ({ x: 1 })), isEnforcing: vi.fn(() => true) })),
      leaseHolder: vi.fn(() => 'm9'), meshSend: vi.fn(async () => null),
    };
    const fns = [...Object.values(sm), i.telegram.getOwnerUserId, i.subscriptionPool.get, i.subagentTracker.getActiveSubagents, i.messageRouter.send, i.stuckInputSentinel.escalationFinished, i.sessionRefresh, i.inboundQueue, i.ownerOf, i.standDownRegistry, i.leaseHolder, i.meshSend];
    return { i: i as unknown as S10ServerInputs, sm, raw: i, fns };
  }

  it('building the handles calls nothing', () => {
    const { i, fns } = inputs();
    const h = buildS10ServerHandles(i);
    expect(Object.keys(h).length).toBeGreaterThan(10);
    for (const f of fns) expect(f).not.toHaveBeenCalled();
  });

  it('each handle delegates to the session layer it names', async () => {
    const { i, sm, raw } = inputs();
    const h = buildS10ServerHandles(i);
    expect(h.claudeRecord!('echo-a')).toEqual({ claudeSessionId: 'abcd1234-0000', configHome: '/acct-home', cwd: '/w' });
    expect(h.claudeRecord!('nope')).toBeNull();
    expect(h.capturePane!('echo-a')).toBe('pane');
    expect(sm.captureOutput).toHaveBeenCalledWith('echo-a', 40);
    expect(h.capturePaneAnsi!('echo-a')).toBe('ansi');
    expect(h.captureCodexFrame!('echo-a')).toBeNull();
    expect(h.sendKey!('echo-a', 'C-u')).toBe(true);
    expect(sm.sendKey).toHaveBeenCalledWith('echo-a', 'C-u');
    expect(await h.typeInto!('echo-a', 5, 'hi')).toBe(true);
    expect(sm.submitMomentumWake).toHaveBeenCalledWith('echo-a', 5, 'hi', undefined);
    expect(await h.respawn!('echo-a')).toEqual({ ok: true });
    expect(h.requeue!()!('5', 'm:respawn:x', 'payload')).toBe(true);
    expect(h.escalationFinished!('echo-a')).toBe(true);
    expect(h.ownerUserId!()).toBe(42);
    expect(h.fencingStale!('telegram:1')).toBe(true);
    expect(h.fencingStale!('telegram:2')).toBe(false);
    expect(h.standDown!('echo-a')).toBe(true);
    expect(h.leaseHolder!()).toBe('m9');
    expect(await h.routerSend!('echo-a', 'local', 's', 'b')).toBe(true);
    expect(raw.messageRouter.send).toHaveBeenCalledWith({ agent: 'echo', session: 'echo-project-alignment', machine: 'local' }, { agent: 'echo', session: 'echo-a', machine: 'local' }, 'handoff', 'high', 's', 'b');
    expect(h.liveSubagents!('abcd1234-0000')).toEqual([{ agentId: 'a1', startedAt: Date.parse('2026-11-29T00:00:00Z') }]);
  });

  it('absent session-layer parts answer safely (no respawn, no queue, no stand-down, no router)', async () => {
    const { i } = inputs();
    const h = buildS10ServerHandles({ ...i, sessionRefresh: () => null, inboundQueue: () => null, standDownRegistry: undefined, messageRouter: null });
    expect(await h.respawn!('echo-a')).toEqual({ ok: false });
    expect(h.requeue!()).toBeNull();
    expect(h.standDown!('echo-a')).toBe(false);
    expect(h.routerSend).toBeUndefined();
  });
});
