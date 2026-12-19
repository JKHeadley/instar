/**
 * Project Momentum S10 records (docs/specs/project-momentum-s10-continuation.md §3, §4.1, §7.4, Multi-machine posture):
 * the two server-only record types and their strict validators, the S10 version gate and the gated writer, the S10
 * optional fields on freshness / stop-record / wake-intent, the `delivery-stuck` Chief of Staff request and its lineage
 * refusal for owner cards, the store schema; and C20 (one reservation behind two markers is no double nudge).
 */
import { describe, it, expect, vi } from 'vitest';
import {
  S10_RECORD_TYPES, isS10RecordType, PROJECT_MOMENTUM_S10_CAPABILITY, PROJECT_MOMENTUM_S12_CAPABILITY, PROJECT_MOMENTUM_S12B_CAPABILITY,
  s10GateOpen, isS10Shape, gatedS10Write, validateS10Body, validateS10StopFields, validateServerCaptureBody, validateS12Body,
  deliveryStuckLineage, ownerCardLineageRefused, projectMomentumStoreSchema, MomentumValidationError, WRITERS_BY_TYPE, SESSION_WRITABLE_TYPES,
  TERMINAL_RESERVATION_STATES, RESERVATION_STATES, HOLD_REASONS, COS_REQUEST_CAUSES,
} from '../../src/core/ProjectMomentumRecords.js';
import { emptyScanState, feedCodexLine, resolveReceipt, type TurnScan } from '../../src/core/MomentumWakeReceipt.js';

const KEY = 'telegram:150870';
const T0 = Date.parse('2026-11-29T18:00:00.000Z');
const sctx = { countDroppedField: () => {}, countJailReject: () => {} } as never;
const env = (type: string, writerRole: string, body: Record<string, unknown>, over: Record<string, unknown> = {}) => ({ recordType: type, writerRole, conversationKey: KEY, recordKey: `${type}:k`, op: 'put', body: { conversationKey: KEY, ...body }, ...over });

const receipt = (over: Record<string, unknown> = {}) => ({
  conversationKey: KEY, framework: 'codex-cli', binding: { kind: 'codex-rollout', rolloutSha: 'b'.repeat(64) }, captureMachineId: 'm-studio', instarSessionId: 'echo-project-momentum',
  turnId: 'turn-1', turnSeq: 3, turnOpenedAt: T0, turnEndAt: T0 + 60_000, turnEndEventId: 'ev-1',
  deliveries: [{ id: 'a1b2c3d4e5f60718', source: 'momentum', markerAt: T0 + 1_000, kind: 'new-turn' }], episodeKeys: ['telegram:150870@29455'],
  linkedProgress: false, scan: 'complete', at: T0 + 61_000, ...over,
});
const reservation = (over: Record<string, unknown> = {}) => ({
  conversationKey: KEY, ownerMachineId: 'm-studio', mode: 's10', generation: 2, deliveryId: 'a1b2c3d4e5f60718', aliases: ['telegram:150870:7:42'],
  source: 'momentum', episodeKey: 'ep', state: 'delivering', at: T0, ...over,
});

describe('S10 record types: server-only, strictly validated', () => {
  it('S10-records: two new types, written by the server only, never session-writable', () => {
    expect([...S10_RECORD_TYPES]).toEqual(['wake-receipt', 'delivery-reservation']);
    for (const t of S10_RECORD_TYPES) {
      expect(WRITERS_BY_TYPE[t]).toEqual(['server']);
      expect(SESSION_WRITABLE_TYPES.has(t)).toBe(false);
      expect(isS10RecordType(t)).toBe(true);
    }
    expect(isS10RecordType('wake-intent')).toBe(false);
    expect(isS10RecordType(7)).toBe(false);
    expect([...TERMINAL_RESERVATION_STATES].sort()).toEqual(['cancelled', 'consumed', 'inject-failed', 'outcome-unknown']);
    expect(RESERVATION_STATES).toHaveLength(7);
  });

  it('S10-records: a wake-receipt keeps only the listed fields, for both bindings', () => {
    const out = validateS10Body('wake-receipt', { ...receipt(), extra: 'dropped', deliveries: [{ id: 'a1b2c3d4e5f60718', source: 'momentum', markerAt: T0 + 1_000, kind: 'new-turn', note: 'x' }] });
    expect(out).not.toHaveProperty('extra');
    expect((out.deliveries as Array<Record<string, unknown>>)[0]).toEqual({ id: 'a1b2c3d4e5f60718', source: 'momentum', markerAt: T0 + 1_000, kind: 'new-turn' });
    expect(out.binding).toEqual({ kind: 'codex-rollout', rolloutSha: 'b'.repeat(64) });
    const claude = validateS10Body('wake-receipt', receipt({ framework: 'claude-code', binding: { kind: 'claude-session', claudeSessionId: 'c1a2b3c4-d5e6', transcriptPath: '/leak' }, turnOpenedAt: undefined, scan: 'unknown', unknownReason: 'missed-stop' }));
    expect(claude.binding).toEqual({ kind: 'claude-session', claudeSessionId: 'c1a2b3c4-d5e6' });
    expect(claude).toMatchObject({ turnOpenedAt: null, scan: 'unknown', unknownReason: 'missed-stop' });
    // A Chief of Staff key is a delivery id too.
    expect(() => validateS10Body('wake-receipt', receipt({ deliveries: [{ id: 'telegram:150870:7:42', source: 'cos', markerAt: T0, kind: 'queued-mid-turn' }] }))).not.toThrow();
  });

  it('S10-records: a malformed wake-receipt is refused', () => {
    const bad: Array<Record<string, unknown>> = [
      { binding: { kind: 'codex-rollout', rolloutSha: 'xyz' } }, { binding: { kind: 'other' } }, { binding: null },
      { captureMachineId: 'bad machine!' }, { turnId: '' }, { turnSeq: -1 }, { turnSeq: 1.5 }, { turnEndAt: 'soon' }, { turnEndEventId: 'x'.repeat(65) },
      { deliveries: new Array(9).fill({ id: 'a1b2c3d4e5f60718', source: 'momentum', markerAt: 1, kind: 'new-turn' }) },
      { deliveries: [{ id: 'short', source: 'momentum', markerAt: 1, kind: 'new-turn' }] },
      { deliveries: [{ id: 'a1b2c3d4e5f60718', source: 'session', markerAt: 1, kind: 'new-turn' }] },
      { deliveries: [{ id: 'a1b2c3d4e5f60718', source: 'momentum', markerAt: 1, kind: 'mid-turn' }] },
      { episodeKeys: new Array(9).fill('e') }, { linkedProgress: 'yes' }, { scan: 'none' }, { unknownReason: 'x'.repeat(61) },
      { conversationKey: 'bogus' }, { framework: 'bad\u0001' },
    ];
    for (const b of bad) expect(() => validateS10Body('wake-receipt', receipt(b)), JSON.stringify(b)).toThrow(MomentumValidationError);
    expect(() => validateS10Body('wake-receipt', [])).toThrow(MomentumValidationError);
  });

  it('S10-records: a delivery-reservation read model is strictly shaped; nulls are allowed for an empty binding', () => {
    expect(validateS10Body('delivery-reservation', { ...reservation(), heldUnresolved: 'input-present', settledAt: T0 + 5, secret: 'no' })).toEqual({ ...reservation(), heldUnresolved: 'input-present', settledAt: T0 + 5 });
    expect(validateS10Body('delivery-reservation', reservation({ deliveryId: null, source: null, state: null, episodeKey: null, aliases: undefined, mode: 'draining' })))
      .toMatchObject({ deliveryId: null, source: null, state: null, aliases: [], mode: 'draining' });
    const bad: Array<Record<string, unknown>> = [
      { mode: 's8' }, { generation: -1 }, { generation: 'two' }, { ownerMachineId: '' }, { at: -5 }, { deliveryId: 'short' }, { source: 'owner' },
      { state: 'typed' }, { aliases: ['a1b2c3d4e5f60718', 'f0e1d2c3b4a59687', 'cccccccc33333333'] }, { aliases: ['x'] }, { heldUnresolved: 'stuck' }, { settledAt: 'later' },
    ];
    for (const b of bad) expect(() => validateS10Body('delivery-reservation', reservation(b)), JSON.stringify(b)).toThrow(MomentumValidationError);
  });

  it('S10-records: the store schema accepts both types from the server only, and refuses a bad body or a key mismatch', () => {
    const r = projectMomentumStoreSchema.validate(env('wake-receipt', 'server', { ...receipt(), extra: 1 }), sctx) as Record<string, unknown>;
    expect(r).not.toBeNull();
    expect((r.body as Record<string, unknown>).extra).toBeUndefined();
    expect(projectMomentumStoreSchema.validate(env('delivery-reservation', 'server', reservation()), sctx)).not.toBeNull();
    for (const t of S10_RECORD_TYPES) {
      const body = t === 'wake-receipt' ? receipt() : reservation();
      expect(projectMomentumStoreSchema.validate(env(t, 'project-session', body), sctx), t).toBeNull();
      expect(projectMomentumStoreSchema.validate(env(t, 'judge', body), sctx), t).toBeNull();
      expect(projectMomentumStoreSchema.validate(env(t, 'server', body, { recordKey: 'other:k' }), sctx), t).toBeNull();
      expect(projectMomentumStoreSchema.validate(env(t, 'server', { ...body, conversationKey: 'telegram:999' }), sctx), t).toBeNull();
    }
    expect(projectMomentumStoreSchema.validate(env('wake-receipt', 'server', receipt({ scan: 'maybe' })), sctx)).toBeNull();
  });
});

describe('the S10 version gate', () => {
  const full = { [PROJECT_MOMENTUM_S12_CAPABILITY]: true, [PROJECT_MOMENTUM_S12B_CAPABILITY]: true, [PROJECT_MOMENTUM_S10_CAPABILITY]: true };
  it('S10-gate: open only when this machine advertises and every other pool machine advertises S12, S12b and S10', () => {
    expect(PROJECT_MOMENTUM_S10_CAPABILITY).toBe('projectMomentumS10');
    const self = { machineId: 'm1', advertises: true };
    expect(s10GateOpen([], self)).toBe(true);
    expect(s10GateOpen([{ machineId: 'm1', stateSyncReceive: null }, { machineId: 'm2', stateSyncReceive: full }], self)).toBe(true); // self's row is not read
    expect(s10GateOpen([{ machineId: 'm2', stateSyncReceive: full }], { machineId: 'm1', advertises: false })).toBe(false);
    expect(s10GateOpen([{ machineId: 'm2', stateSyncReceive: { ...full, [PROJECT_MOMENTUM_S10_CAPABILITY]: false } }], self)).toBe(false);
    expect(s10GateOpen([{ machineId: 'm2', stateSyncReceive: { ...full, [PROJECT_MOMENTUM_S12B_CAPABILITY]: undefined as never } }], self)).toBe(false);
    expect(s10GateOpen([{ machineId: 'm2' }], self)).toBe(false);
  });

  it('S10-gate: isS10Shape names the S10 record types, a delivery-stuck request and an uncertain wake settlement', () => {
    expect(isS10Shape({ type: 'wake-receipt' })).toBe(true);
    expect(isS10Shape({ type: 'delivery-reservation' })).toBe(true);
    expect(isS10Shape({ type: 'cos-request', body: { cause: 'delivery-stuck' } })).toBe(true);
    expect(isS10Shape({ type: 'cos-request', body: { cause: 'owner-approval' } })).toBe(false);
    expect(isS10Shape({ type: 'wake-intent', body: { state: 'uncertain' } })).toBe(true);
    expect(isS10Shape({ type: 'wake-intent', body: { state: 'lost' } })).toBe(false);
    expect(isS10Shape({ type: 'stop-record', body: {} })).toBe(false);
  });

  it('S10-gate: the gated writer refuses every S10 shape while closed (re-read each call, an unreadable gate is closed) and passes the rest', () => {
    let open = false;
    const write = vi.fn(() => ({ outcome: 'emitted' }));
    const w = gatedS10Write(() => open, write);
    expect(w({ type: 'wake-receipt', body: {} })).toEqual({ outcome: 'gated:projectMomentumS10' });
    expect(w({ type: 'wake-intent', body: { state: 'uncertain' } })).toEqual({ outcome: 'gated:projectMomentumS10' });
    expect(write).not.toHaveBeenCalled();
    expect(w({ type: 'stop-record', body: {} })).toEqual({ outcome: 'emitted' });
    expect(write).toHaveBeenCalledTimes(1);
    open = true;
    expect(w({ type: 'wake-receipt', body: {} })).toEqual({ outcome: 'emitted' });
    const throwing = gatedS10Write(() => { throw new Error('pool unreadable'); }, write);
    expect(throwing({ type: 'delivery-reservation', body: {} })).toEqual({ outcome: 'gated:projectMomentumS10' });
  });
});

describe('the S10 optional fields on the S6/S7 server records', () => {
  it('S10-fields: freshness keeps turnRef, turnSeq, captureMachineId and receiptScan when present, and refuses malformed ones', () => {
    const fresh = { conversationKey: KEY, at: 1, lastTurnEndAt: 1, verdict: 'stalled', stalledNodes: ['n1'], nextAssessmentAt: 2 };
    const out = validateServerCaptureBody('momentum-freshness', { ...fresh, turnRef: 'turn-1', turnSeq: 3, captureMachineId: 'm-studio', receiptScan: 'written' });
    expect(out).toMatchObject({ turnRef: 'turn-1', turnSeq: 3, captureMachineId: 'm-studio', receiptScan: 'written' });
    const plain = validateServerCaptureBody('momentum-freshness', fresh);
    for (const k of ['turnRef', 'turnSeq', 'captureMachineId', 'receiptScan']) expect(plain).not.toHaveProperty(k);
    for (const b of [{ turnRef: 'x'.repeat(121) }, { turnSeq: -1 }, { turnSeq: 1.5 }, { captureMachineId: 'bad machine' }, { receiptScan: 'done' }]) {
      expect(() => validateServerCaptureBody('momentum-freshness', { ...fresh, ...b }), JSON.stringify(b)).toThrow(MomentumValidationError);
    }
    for (const s of ['written', 'not-needed', 'unknown']) expect(validateServerCaptureBody('momentum-freshness', { ...fresh, receiptScan: s })).toMatchObject({ receiptScan: s });
  });

  it('S10-fields: stop-record keeps the S10 fields (background hold, owner-turn hold, stall entry) and refuses malformed ones', () => {
    const stop = { conversationKey: KEY, episodeKey: 'e', idleStartMs: 1, turnEnds: 1, lastTurnEndMs: 1, stalledNodes: [], closedAtMs: null, excerpt: null, checkpointRef: null };
    const s10 = {
      progressThisTurn: true, triggeringTurnId: 'turn-1', mode: 's10', backgroundHold: { kind: 'subagent', startedAt: 1, untilMs: 2, taskKey: 'subagent:a1', extra: 1 },
      backgroundLiveAttempt: 'telegram:150870:7:42', ownerTurnHoldUntil: 5,
      stall: { turnEndAt: 1, state: 'answered', closedAt: 2, latencyMs: 1, kind: 'queued-mid-turn', holdReason: 'chain', source: 'stopgap', outcomeUnknown: true, extra: 1 },
    };
    const out = validateServerCaptureBody('stop-record', { ...stop, ...s10 });
    expect(out).toMatchObject({ progressThisTurn: true, triggeringTurnId: 'turn-1', mode: 's10', backgroundLiveAttempt: 'telegram:150870:7:42', ownerTurnHoldUntil: 5 });
    expect(out.backgroundHold).toEqual({ kind: 'subagent', startedAt: 1, untilMs: 2, taskKey: 'subagent:a1' });
    expect(out.stall).toEqual({ turnEndAt: 1, state: 'answered', closedAt: 2, latencyMs: 1, kind: 'queued-mid-turn', holdReason: 'chain', source: 'stopgap', outcomeUnknown: true });
    expect(validateS10StopFields({})).toEqual({});
    expect(validateS10StopFields({ triggeringTurnId: null, backgroundHold: null, stall: null })).toEqual({});
    const bad: Array<Record<string, unknown>> = [
      { progressThisTurn: 'yes' }, { triggeringTurnId: 'x'.repeat(121) }, { mode: 'draining' }, { backgroundHold: { kind: 'shell', startedAt: 1, untilMs: 2 } },
      { backgroundHold: { kind: 'subagent', startedAt: -1, untilMs: 2 } }, { backgroundLiveAttempt: 'a\u0001b' }, { ownerTurnHoldUntil: 'soon' },
      { stall: { turnEndAt: 1, state: 'stuck' } }, { stall: { turnEndAt: 1, state: 'open', holdReason: 'because' } }, { stall: { turnEndAt: 1, state: 'open', source: 'owner' } },
      { stall: { turnEndAt: 1, state: 'open', kind: 'later' } }, { stall: { state: 'open' } },
    ];
    for (const b of bad) expect(() => validateServerCaptureBody('stop-record', { ...stop, ...b }), JSON.stringify(b)).toThrow(MomentumValidationError);
  });

  it('S10-fields: a wake-intent may settle uncertain and carry a hold reason from the list', () => {
    const w = { conversationKey: KEY, id: 'w1', episodeKey: 'e', attempt: 1, mintedAt: 1, checkBackAt: 2, state: 'uncertain', reason: 'outcome-unknown' };
    expect(validateServerCaptureBody('wake-intent', w)).toMatchObject({ state: 'uncertain', reason: 'outcome-unknown' });
    for (const h of HOLD_REASONS) expect(validateServerCaptureBody('wake-intent', { ...w, state: 'sent', holdReason: h })).toMatchObject({ holdReason: h });
    expect(() => validateServerCaptureBody('wake-intent', { ...w, holdReason: 'because' })).toThrow(MomentumValidationError);
    expect(validateServerCaptureBody('wake-intent', { ...w, state: 'sent' })).not.toHaveProperty('holdReason');
    expect(projectMomentumStoreSchema.validate(env('wake-intent', 'server', w), sctx)).not.toBeNull();
  });
});

describe('§4.1 "Never the owner": the delivery-stuck repair request', () => {
  it('S10-stuck: a cos-request with cause delivery-stuck carries its sub-cause, the repair step and the delivery id', () => {
    expect(COS_REQUEST_CAUSES).toContain('delivery-stuck');
    const lineage = deliveryStuckLineage(KEY, 'a1b2c3d4e5f60718');
    const body = { requestId: 'r1', kind: 'escalation', cause: 'delivery-stuck', subCause: 'input-present', step: 'clear', deliveryId: 'a1b2c3d4e5f60718', lineage, sendAttempts: 0, state: 'pending', at: 1 };
    expect(validateS12Body('cos-request', body)).toMatchObject({ cause: 'delivery-stuck', subCause: 'input-present', step: 'clear', deliveryId: 'a1b2c3d4e5f60718', lineage });
    for (const b of [{ subCause: 'stuck' }, { step: 'reboot' }, { deliveryId: 'x' }]) expect(() => validateS12Body('cos-request', { ...body, ...b }), JSON.stringify(b)).toThrow(MomentumValidationError);
  });

  it('S10-stuck: the lineage is deterministic per binding and delivery, and a 32-hex lineage', () => {
    expect(deliveryStuckLineage(KEY, 'a1b2c3d4e5f60718')).toBe(deliveryStuckLineage(KEY, 'a1b2c3d4e5f60718'));
    expect(deliveryStuckLineage(KEY, 'a1b2c3d4e5f60718')).toMatch(/^[0-9a-f]{32}$/);
    expect(deliveryStuckLineage(KEY, 'f0e1d2c3b4a59687')).not.toBe(deliveryStuckLineage(KEY, 'a1b2c3d4e5f60718'));
    expect(deliveryStuckLineage('telegram:1', 'a1b2c3d4e5f60718')).not.toBe(deliveryStuckLineage(KEY, 'a1b2c3d4e5f60718'));
  });

  it('S10-stuck: an owner card whose lineage traces to a delivery-stuck request is refused, whatever its label says', () => {
    const L = deliveryStuckLineage(KEY, 'a1b2c3d4e5f60718');
    const entries = [
      { data: { recordType: 'cos-request', body: { cause: 'delivery-stuck', lineage: L } } },
      { data: { recordType: 'cos-request', body: { cause: 'owner-approval', lineage: 'c'.repeat(32) } } },
      { data: { recordType: 'owner-card', body: { lineage: 'd'.repeat(32) } } },
    ];
    expect(ownerCardLineageRefused(entries, { lineage: L })).toBe(true);
    expect(ownerCardLineageRefused(entries, { lineage: 'c'.repeat(32) })).toBe(false); // a real owner approval
    expect(ownerCardLineageRefused(entries, { lineage: 'd'.repeat(32) })).toBe(false);
    expect(ownerCardLineageRefused(entries, {})).toBe(false);
    expect(ownerCardLineageRefused([], { lineage: L })).toBe(false);
  });
});

describe('C20: one delivery behind two markers', () => {
  const W = 'a1b2c3d4e5f60718';
  const K = 'telegram:150870:7:42';
  function turn(text: string): TurnScan {
    const st = emptyScanState();
    const lines = [
      JSON.stringify({ type: 'event_msg', timestamp: new Date(T0).toISOString(), payload: { type: 'task_started', turn_id: 'T' } }),
      JSON.stringify({ type: 'response_item', timestamp: new Date(T0 + 1_000).toISOString(), payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } }),
      JSON.stringify({ type: 'event_msg', timestamp: new Date(T0 + 60_000).toISOString(), payload: { type: 'task_complete', turn_id: 'T' } }),
    ];
    let out: TurnScan | null = null;
    for (const l of lines) out = feedCodexLine(st, l) ?? out;
    return out!;
  }
  const text = `[chief-of-staff automated — not operator words; key ${K}] [Project Momentum] continue [momentum-wake ${W}]`;

  it('C20: [momentum-wake W] and the CoS prefix K, where W lists K as an alias, resolve to one reservation: one delivery, no double-nudge', () => {
    const row = { reservationId: W, deliveringAt: T0, source: 'momentum' as const };
    const r = resolveReceipt(turn(text), (id) => (id === W || id === K ? row : null));
    expect(r.result).toBe('received');
    expect(r.deliveries).toEqual([{ id: W, source: 'momentum', markerAt: T0 + 1_000, kind: 'new-turn' }]);
    expect(r.doubleNudge).toBe(false);
  });

  it('C20: two reservations landing in one turn record double-nudge once', () => {
    const r = resolveReceipt(turn(text), (id) => (id === W ? { reservationId: W, deliveringAt: T0, source: 'momentum' } : id === K ? { reservationId: K, deliveringAt: T0, source: 'cos' } : null));
    expect(r.deliveries.map((d) => d.id).sort()).toEqual([K, W].sort());
    expect(r.doubleNudge).toBe(true);
    expect(r.result).toBe('received');
  });
});
