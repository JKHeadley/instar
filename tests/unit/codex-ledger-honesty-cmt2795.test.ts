import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { afterEach, expect, it, vi } from 'vitest';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';
import { EARLIER_SESSION_ROW_GRACE_MS } from '../../src/core/SessionManager.js';
import type { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import type { PendingInjectStore } from '../../src/core/PendingInjectStore.js';

// CMT-2795, seen live on 5 Dec 2026:
// - a Codex session that had not started a conversation never got its first
//   message, because it waited behind older unanswered rows of its conversation
//   and the drain only serves sessions that already have a rollout id;
// - 69 rows queued for earlier sessions would have been typed hours late;
// - a queued (not typed) message was reported as "injected".
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

let fixture: ReturnType<typeof codexFollowupFixture> | undefined;
afterEach(() => { vi.restoreAllMocks(); fixture?.cleanup(); fixture = undefined; });

type Seam = {
  inboundDeliveries: InboundDeliveryStore;
  inboundDeliveryHmacKey: string;
  pendingInjects: PendingInjectStore;
  dispatchPreparedInboundDeliveries(): void;
  injectionSequencer(): { isBusy(s: string): boolean };
};

function boot(overrides: Record<string, unknown> = {}) {
  fixture = codexFollowupFixture();
  const session = { ...fixture.session, ...overrides };
  fixture.project.state.saveSession(session);
  const booted = fixture.boot();
  const seam = booted.manager as unknown as Seam;
  return { ...booted, seam, session, fx: fixture };
}

/** An older row of the conversation that was typed into an earlier session and never answered. */
function staleActiveRow(seam: Seam, conversationId: string): string {
  const row = seam.inboundDeliveries.prepare({
    conversationId, incarnation: 'pooled-session', framework: 'codex-cli',
    envelope: 'typed into an earlier session', hmacKey: seam.inboundDeliveryHmacKey,
  });
  expect(seam.inboundDeliveries.transition(conversationId, row.deliveryId, 'prepared', 'dispatch-armed')).toBe(true);
  expect(seam.inboundDeliveries.transition(conversationId, row.deliveryId, 'dispatch-armed', 'dispatch-started')).toBe(true);
  expect(seam.inboundDeliveries.transition(conversationId, row.deliveryId, 'dispatch-started', 'dispatched')).toBe(true);
  return row.deliveryId;
}

function setCreatedAt(seam: Seam, conversationId: string, deliveryId: string, ms: number): void {
  const db = (seam.inboundDeliveries as unknown as { db: { prepare(sql: string): { run(...a: unknown[]): unknown } } }).db;
  db.prepare('UPDATE inbound_delivery SET created_at = ? WHERE conversation_id = ? AND delivery_id = ?').run(ms, conversationId, deliveryId);
}

it('types the first message of a never-started session even when older rows of its conversation are unanswered', () => {
  const startedMs = Date.now() - 60_000;
  const { manager, seam, paste, session } = boot({ claudeSessionId: undefined, startedAt: new Date(startedMs).toISOString() });
  setCreatedAt(seam, 'pooled-session', staleActiveRow(seam, 'pooled-session'), startedMs - 5 * 60_000);
  seam.pendingInjects.record({ tmuxSession: session.tmuxSession, initialMessage: 'first message', freshPreRolloutBootstrap: true });
  expect(manager.sendInput('pooled-session', 'first message')).toBe(true);
  expect(paste).toHaveBeenCalledTimes(1);
  expect(manager.consumeQueuedNotTyped('pooled-session')).toBe(false);
});

it('keeps the first message waiting while an unanswered row was created during this session', () => {
  const startedMs = Date.now() - 60_000;
  const { manager, seam, paste, session } = boot({ claudeSessionId: undefined, startedAt: new Date(startedMs).toISOString() });
  setCreatedAt(seam, 'pooled-session', staleActiveRow(seam, 'pooled-session'), startedMs + 1_000);
  seam.pendingInjects.record({ tmuxSession: session.tmuxSession, initialMessage: 'first message', freshPreRolloutBootstrap: true });
  expect(manager.sendInput('pooled-session', 'first message')).toBe(true);
  expect(paste).not.toHaveBeenCalled();
  expect(manager.consumeQueuedNotTyped('pooled-session')).toBe(true);
});

it('keeps the first message waiting while this process is still typing into the pane', () => {
  const startedMs = Date.now() - 60_000;
  const { manager, seam, paste, session } = boot({ claudeSessionId: undefined, startedAt: new Date(startedMs).toISOString() });
  setCreatedAt(seam, 'pooled-session', staleActiveRow(seam, 'pooled-session'), startedMs - 5 * 60_000);
  seam.pendingInjects.record({ tmuxSession: session.tmuxSession, initialMessage: 'first message', freshPreRolloutBootstrap: true });
  vi.spyOn(seam.injectionSequencer(), 'isBusy').mockReturnValue(true);
  expect(manager.sendInput('pooled-session', 'first message')).toBe(true);
  expect(paste).not.toHaveBeenCalled();
  expect(manager.consumeQueuedNotTyped('pooled-session')).toBe(true);
});

it('a later message of a started session still waits behind an unanswered row (FIFO unchanged)', () => {
  const { manager, seam, paste } = boot();
  staleActiveRow(seam, 'pooled-session');
  expect(manager.sendInput('pooled-session', 'second message')).toBe(true);
  expect(paste).not.toHaveBeenCalled();
  // Queued, not typed: the caller can say so, and the flag reads once.
  expect(manager.consumeQueuedNotTyped('pooled-session')).toBe(true);
  expect(manager.consumeQueuedNotTyped('pooled-session')).toBe(false);
});

it('the queued flag belongs to the latest accepted message only: any new attempt clears it first', () => {
  const { manager, seam } = boot();
  staleActiveRow(seam, 'pooled-session');
  expect(manager.sendInput('pooled-session', 'queued message')).toBe(true);
  // A later attempt that is refused before anything is journaled leaves no stale flag behind.
  vi.spyOn(manager as unknown as { confinedWriteRefused(): boolean }, 'confinedWriteRefused').mockReturnValue(true);
  expect(manager.sendInput('pooled-session', 'refused message')).toBe(false);
  expect(manager.consumeQueuedNotTyped('pooled-session')).toBe(false);
});

it('closes a row queued for an earlier session instead of typing it, with an audit line', () => {
  const startedMs = Date.now() - 60_000;
  const { seam, paste, fx } = boot({ startedAt: new Date(startedMs).toISOString() });
  const row = seam.inboundDeliveries.prepare({
    conversationId: 'pooled-session', incarnation: 'pooled-session', framework: 'codex-cli',
    envelope: 'queued hours ago', hmacKey: seam.inboundDeliveryHmacKey,
  });
  setCreatedAt(seam, 'pooled-session', row.deliveryId, startedMs - EARLIER_SESSION_ROW_GRACE_MS - 60_000);
  seam.dispatchPreparedInboundDeliveries();
  expect(paste).not.toHaveBeenCalled();
  expect(seam.inboundDeliveries.get('pooled-session', row.deliveryId)?.transportState).toBe('dispatch-failed');
  const log = path.join(fx.project.stateDir, 'logs', 'stale-prepared-closeout.jsonl');
  const lines = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  expect(lines).toEqual([
    expect.objectContaining({ deliveryId: row.deliveryId, phase: 'intent', from: 'prepared', to: 'dispatch-failed', reason: 'queued-for-earlier-session' }),
    expect.objectContaining({ deliveryId: row.deliveryId, phase: 'closed' }),
  ]);
});

it('tells the server which agent message it closed, so the sender sees it', () => {
  const startedMs = Date.now() - 60_000;
  const { manager, seam } = boot({ startedAt: new Date(startedMs).toISOString() });
  const events: unknown[] = [];
  manager.on('codexEarlierSessionRowClosed', (e) => events.push(e));
  const id = '0f6c2a9e-1b2c-4d3e-8f90-123456789abc';
  const row = seam.inboundDeliveries.prepare({
    conversationId: 'pooled-session', incarnation: 'pooled-session', framework: 'codex-cli',
    envelope: `[AGENT MESSAGE] from: echo/x\nMessage ID: ${id}\nbody`, hmacKey: seam.inboundDeliveryHmacKey,
  });
  setCreatedAt(seam, 'pooled-session', row.deliveryId, startedMs - EARLIER_SESSION_ROW_GRACE_MS - 1);
  seam.dispatchPreparedInboundDeliveries();
  expect(events).toEqual([{ conversationId: 'pooled-session', deliveryId: row.deliveryId, incarnation: 'pooled-session', messageId: id }]);
});

it('still types a row queued shortly before the session restarted', () => {
  const startedMs = Date.now() - 60_000;
  const { seam, paste } = boot({ startedAt: new Date(startedMs).toISOString() });
  const row = seam.inboundDeliveries.prepare({
    conversationId: 'pooled-session', incarnation: 'pooled-session', framework: 'codex-cli',
    envelope: 'queued just before the restart', hmacKey: seam.inboundDeliveryHmacKey,
  });
  setCreatedAt(seam, 'pooled-session', row.deliveryId, startedMs - EARLIER_SESSION_ROW_GRACE_MS + 60_000);
  seam.dispatchPreparedInboundDeliveries();
  expect(seam.inboundDeliveries.get('pooled-session', row.deliveryId)?.transportState).not.toBe('dispatch-failed');
  expect(paste).toHaveBeenCalledTimes(1);
});

it('closes nothing when the session start time cannot be read', () => {
  const { seam, paste } = boot({ startedAt: 'not a time' });
  const row = seam.inboundDeliveries.prepare({
    conversationId: 'pooled-session', incarnation: 'pooled-session', framework: 'codex-cli',
    envelope: 'old row', hmacKey: seam.inboundDeliveryHmacKey,
  });
  setCreatedAt(seam, 'pooled-session', row.deliveryId, 0);
  seam.dispatchPreparedInboundDeliveries();
  expect(seam.inboundDeliveries.get('pooled-session', row.deliveryId)?.transportState).not.toBe('dispatch-failed');
  expect(paste).toHaveBeenCalledTimes(1);
});

it('holds (neither closes nor types) a stale row whose close cannot be logged', () => {
  const startedMs = Date.now() - 60_000;
  const { seam, paste, fx } = boot({ startedAt: new Date(startedMs).toISOString() });
  const row = seam.inboundDeliveries.prepare({
    conversationId: 'pooled-session', incarnation: 'pooled-session', framework: 'codex-cli',
    envelope: 'queued hours ago', hmacKey: seam.inboundDeliveryHmacKey,
  });
  setCreatedAt(seam, 'pooled-session', row.deliveryId, startedMs - EARLIER_SESSION_ROW_GRACE_MS - 60_000);
  const logs = path.join(fx.project.stateDir, 'logs');
  SafeFsExecutor.safeRmSync(logs, { recursive: true, force: true, operation: 'tests/unit/codex-ledger-honesty-cmt2795.test.ts' });
  fs.writeFileSync(logs, 'not a directory');
  seam.dispatchPreparedInboundDeliveries();
  expect(paste).not.toHaveBeenCalled();
  expect(seam.inboundDeliveries.get('pooled-session', row.deliveryId)?.transportState).toBe('prepared');
});

it('a first message left queued behind a busy pane is recovered by the never-started restart on the next message', () => {
  const startedMs = Date.now() - 5 * 60_000;
  const { manager, seam, session } = boot({ claudeSessionId: undefined, startedAt: new Date(startedMs).toISOString() });
  const events: unknown[] = [];
  manager.on('codexIncarnationNeverStarted', (e) => events.push(e));
  setCreatedAt(seam, 'pooled-session', staleActiveRow(seam, 'pooled-session'), startedMs - 5 * 60_000);
  seam.pendingInjects.record({ tmuxSession: session.tmuxSession, initialMessage: 'first message', freshPreRolloutBootstrap: true });
  const busy = vi.spyOn(seam.injectionSequencer(), 'isBusy').mockReturnValue(true);
  // As the bootstrap does it: first-party, and the pending record is cleared once custody is handed off.
  expect(manager.injectMessage('pooled-session', 'first message', {
    firstParty: { source: 'session-bootstrap' },
    onHandedOff: () => seam.pendingInjects.clear(session.tmuxSession),
  })).toBe(true); // queued; custody is the ledger row
  expect(seam.pendingInjects.hasReplayablePendingInject(session.tmuxSession)).toBe(false);
  busy.mockRestore();
  // The queued first message cleared the pending record, so the next refused message asks for the restart.
  expect(manager.sendInput('pooled-session', 'a later agent message')).toBe(false);
  expect(events).toHaveLength(1);
});

it('a first message left queued is rechecked on its own: with no further message the session is restarted', () => {
  const startedMs = Date.now() - 5 * 60_000;
  const { manager, seam, session } = boot({ claudeSessionId: undefined, startedAt: new Date(startedMs).toISOString() });
  const events: unknown[] = [];
  manager.on('codexIncarnationNeverStarted', (e) => events.push(e));
  setCreatedAt(seam, 'pooled-session', staleActiveRow(seam, 'pooled-session'), startedMs - 5 * 60_000);
  seam.pendingInjects.record({ tmuxSession: session.tmuxSession, initialMessage: 'first message', freshPreRolloutBootstrap: true });
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  try {
    const busy = vi.spyOn(seam.injectionSequencer(), 'isBusy').mockReturnValue(true);
    expect(manager.injectMessage('pooled-session', 'first message', {
      firstParty: { source: 'session-bootstrap' },
      onHandedOff: () => seam.pendingInjects.clear(session.tmuxSession),
    })).toBe(true);
    busy.mockRestore();
    expect(events).toHaveLength(0);
    vi.advanceTimersByTime(2_000);
    expect(events).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});

it('the recheck chain re-arms across the cooldown: two queued first messages with no further message reach two restarts', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
  try {
    const startedMs = Date.now() - 5 * 60_000;
    const { manager, seam, session } = boot({ claudeSessionId: undefined, startedAt: new Date(startedMs).toISOString() });
    const events: unknown[] = [];
    manager.on('codexIncarnationNeverStarted', (e) => events.push(e));
    setCreatedAt(seam, 'pooled-session', staleActiveRow(seam, 'pooled-session'), startedMs - 5 * 60_000);
    seam.pendingInjects.record({ tmuxSession: session.tmuxSession, initialMessage: 'first message', freshPreRolloutBootstrap: true });
    const busy = vi.spyOn(seam.injectionSequencer(), 'isBusy').mockReturnValue(true);
    manager.injectMessage('pooled-session', 'first message', {
      firstParty: { source: 'session-bootstrap' }, onHandedOff: () => seam.pendingInjects.clear(session.tmuxSession),
    });
    busy.mockRestore();
    vi.advanceTimersByTime(2_000);
    expect(events).toHaveLength(1);
    // The restart did not take (the session still has no rollout id): the chain waits out the
    // six-hour cooldown and asks again, with no message arriving in between.
    vi.advanceTimersByTime(6 * 60 * 60 * 1000 + 10_000);
    expect(events).toHaveLength(2);
  } finally {
    vi.useRealTimers();
  }
});

it('a server restart rebuilds the recheck from the drain: a never-started session holding a queued row is rechecked', () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  try {
    const startedMs = Date.now() - 5 * 60_000;
    const { manager, seam } = boot({ claudeSessionId: undefined, startedAt: new Date(startedMs).toISOString() });
    const events: unknown[] = [];
    manager.on('codexIncarnationNeverStarted', (e) => events.push(e));
    seam.inboundDeliveries.prepare({
      conversationId: 'pooled-session', incarnation: 'pooled-session', framework: 'codex-cli',
      envelope: 'queued first message', hmacKey: seam.inboundDeliveryHmacKey,
    });
    seam.dispatchPreparedInboundDeliveries();
    vi.advanceTimersByTime(2_000);
    expect(events).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});
