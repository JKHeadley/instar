import crypto from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';
import { createInboundDeliveryTransferHandler, createInboundDeliveryTransferStep } from '../../src/core/CodexLifecycleProductionComposition.js';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { OwnershipReconciler } from '../../src/core/OwnershipReconciler.js';
import type { PendingInjectStore } from '../../src/core/PendingInjectStore.js';
import { handOverOnlyWaiting, ownEpoch } from '../../src/core/SessionDrainRunner.js';
import { InMemorySessionOwnershipStore, SessionOwnershipRegistry } from '../../src/core/SessionOwnershipRegistry.js';

// Seen on 25 Dec 2026 in two moves out of two: a conversation moved while Codex was answering. The old
// machine gave the answer after the ledger had gone over; on the new machine that message stayed "being
// answered" and every later message of the conversation waited behind it.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

const C = 'pooled-session';
const cleanups: Array<() => void> = [];
afterEach(() => { vi.restoreAllMocks(); for (const c of cleanups.splice(0).reverse()) c(); });

type Seam = {
  inboundDeliveries: InboundDeliveryStore; inboundDeliveryHmacKey: string; pendingInjects: PendingInjectStore;
  ownerEpochForConversation: (c: string) => number; dispatchPreparedInboundDeliveries(): void;
};
const keys = crypto.generateKeyPairSync('x25519');
const publicKey = (keys.publicKey.export({ type: 'spki', format: 'der' }) as Buffer).toString('base64');

/** The old machine: one message Codex is answering (or was only typed), one waiting behind it. */
function oldMachine(begun: 'consumed' | 'unseen') {
  const store = InboundDeliveryStore.openMemory();
  cleanups.push(() => store.close());
  for (const id of ['begun', 'waiting']) store.prepare({
    conversationId: C, deliveryId: id, incarnation: C, framework: 'codex-cli', envelope: `text of ${id}`,
    hmacKey: 'old-key', ownerMachineId: 'old', ownerEpoch: 1,
  });
  // They came in before the session on the new machine starts.
  (store as unknown as { db: { prepare(sql: string): { run(...a: unknown[]): unknown } } }).db
    .prepare('UPDATE inbound_delivery SET created_at = created_at - 60000').run();
  expect(store.bindRolloutBaseline(C, 'begun', '/tmp/old-rollout.jsonl', 'old-conversation', 0)).toBe(true);
  expect(store.transition(C, 'begun', 'prepared', 'dispatch-armed')).toBe(true);
  expect(store.transition(C, 'begun', 'dispatch-armed', 'dispatch-started')).toBe(true);
  expect(store.transition(C, 'begun', 'dispatch-started', 'dispatched')).toBe(true);
  if (begun === 'consumed') expect(store.recordTranscriptConsumed(C, 'begun', 'old-turn', 10)).toBe(true);
  return store;
}

/** The new machine takes the ledger over and starts a fresh Codex session, as a real move does. */
function moveToNewMachine(old: InboundDeliveryStore) {
  const fixture = codexFollowupFixture();
  cleanups.push(() => fixture.cleanup());
  const session = { ...fixture.session, claudeSessionId: undefined, startedAt: new Date().toISOString() };
  fixture.project.state.saveSession(session);
  const { manager, paste } = fixture.boot();
  const seam = manager as unknown as Seam;
  seam.ownerEpochForConversation = () => 3;
  const transfer = old.exportLiveRows({
    conversationId: C, sourceMachineId: 'old', sourceEpoch: 1, targetMachineId: 'local', transferEpoch: 2, activeEpoch: 3,
    localHmacKey: 'old-key', targetEncryptionPublicKey: publicKey,
  });
  expect(seam.inboundDeliveries.importLiveRows({
    transfer, ownEncryptionPrivateKey: keys.privateKey, localHmacKey: seam.inboundDeliveryHmacKey,
    authenticatedSourceMachineId: 'old', expectedTargetMachineId: 'local', expectedConversationId: C, expectedTransferEpoch: 2,
  }).imported).toBe(2);
  const typed = () => paste.mock.calls.map((call) => JSON.stringify(call));
  const recordFirst = () => seam.pendingInjects.record({ tmuxSession: C, initialMessage: 'first message here', freshPreRolloutBootstrap: true });
  const startNewConversation = () => {
    recordFirst();
    expect(manager.sendInput(C, 'first message here')).toBe(true);
  };
  /** Codex answers the first message, so the session has a conversation of its own. */
  const answerFirst = async () => {
    const first = await vi.waitFor(() => {
      const row = seam.inboundDeliveries.observableDeliveries(100).find((r) => r.transferState === 'local');
      expect(row?.transportState).toBe('dispatched');
      return row!;
    }, { timeout: 5_000 });
    fixture.project.state.saveSession({ ...session, claudeSessionId: 'native-rollout' });
    expect(seam.inboundDeliveries.bindBootstrapRollout(C, first.deliveryId, fixture.rollout, 'native-rollout')).toBe(true);
    expect(seam.inboundDeliveries.recordTranscriptConsumed(C, first.deliveryId, 'new-turn', 10)).toBe(true);
    expect(seam.inboundDeliveries.recordResponded(C, first.deliveryId, 'new-turn', 20)).toBe(true);
  };
  const drainUntilTyped = (text: string) => vi.waitFor(() => {
    seam.dispatchPreparedInboundDeliveries();
    expect(typed().some((t) => t.includes(text))).toBe(true);
  }, { timeout: 5_000 });
  return { manager, seam, store: seam.inboundDeliveries, typed, recordFirst, startNewConversation, answerFirst, drainUntilTyped };
}

it('(a) answered on the old machine after the handover: closed on the new one, and the waiting message goes on', async () => {
  const old = oldMachine('consumed');
  const here = moveToNewMachine(old);
  expect(old.recordResponded(C, 'begun', 'old-turn', 20)).toBe(true);
  here.startNewConversation();
  expect(here.store.get(C, 'begun')).toMatchObject({ transportState: 'effect-unknown', transcriptState: 'unknown', respondedAt: null, consumedAt: expect.any(Number) });
  // It leaves the observer's list, which holds 20 rows for the whole machine, oldest first.
  expect(here.store.observableDeliveries(100).map((r) => r.deliveryId)).not.toContain('begun');
  await here.answerFirst();
  await here.drainUntilTyped('text of waiting');
  expect(here.typed().filter((t) => t.includes('text of waiting'))).toHaveLength(1);
  expect(here.typed().some((t) => t.includes('text of begun'))).toBe(false);
  // The answer stays on the record of the machine that gave it.
  expect(old.get(C, 'begun')).toMatchObject({ transcriptState: 'responded' });
});

it('(b) the old machine closed before it answered: no record says answered, and the waiting message is typed once', async () => {
  const old = oldMachine('consumed');
  const here = moveToNewMachine(old);
  here.startNewConversation();
  await here.answerFirst();
  await here.drainUntilTyped('text of waiting');
  here.seam.dispatchPreparedInboundDeliveries();
  expect(here.typed().filter((t) => t.includes('text of waiting'))).toHaveLength(1);
  expect(old.get(C, 'begun')?.respondedAt).toBeNull();
  expect(here.store.get(C, 'begun')).toMatchObject({ transcriptState: 'unknown', respondedAt: null, consumedAt: expect.any(Number) });
});

it('a message typed on the old machine without proof that Codex took it in ends as unknown, never typed again', () => {
  const here = moveToNewMachine(oldMachine('unseen'));
  here.startNewConversation();
  expect(here.store.get(C, 'begun')).toMatchObject({ transportState: 'effect-unknown', transcriptState: 'unknown', consumedAt: null });
  expect(here.typed().some((t) => t.includes('text of begun'))).toBe(false);
});

it('(c) moved back: the closed message does not travel again', async () => {
  const here = moveToNewMachine(oldMachine('consumed'));
  here.startNewConversation();
  await here.answerFirst();
  here.seam.dispatchPreparedInboundDeliveries();
  const back = here.store.exportLiveRows({
    conversationId: C, sourceMachineId: 'local', sourceEpoch: 3, targetMachineId: 'old', transferEpoch: 4, activeEpoch: 5,
    localHmacKey: here.seam.inboundDeliveryHmacKey, targetEncryptionPublicKey: publicKey,
  });
  expect(back.rowCount).toBe(1); // only the message being answered here now
  expect(here.store.get(C, 'begun')?.transferState).toBe('imported');
});

it('before the new conversation starts, the moved message stays open as before', () => {
  const here = moveToNewMachine(oldMachine('consumed'));
  expect(here.store.get(C, 'begun')).toMatchObject({ transportState: 'dispatched', transferState: 'imported', eligibilityState: 'open' });
});

// Seen on 25 Dec 2026: a message sent one second after the move reached the new machine while its session was
// still starting. It was refused, although the sender had been told "accepted", and nobody typed it later.
it('a message that arrives while the session is starting waits, and is typed once after the first one', async () => {
  const here = moveToNewMachine(oldMachine('consumed'));
  here.recordFirst();
  expect(here.manager.sendInput(C, 'text sent before the first')).toBe(true);
  expect(here.typed()).toHaveLength(0);
  here.startNewConversation();
  expect(here.manager.sendInput(C, 'text sent behind the first')).toBe(true);
  expect(here.typed().some((t) => t.includes('text sent'))).toBe(false);
  await here.answerFirst();
  await here.drainUntilTyped('text of waiting');
  const waiting = () => here.store.observableDeliveries(100).filter((r) => r.transportState === 'dispatched');
  for (const next of ['text sent before the first', 'text sent behind the first']) {
    const row = waiting()[0]!;
    expect(here.store.recordTranscriptConsumed(C, row.deliveryId, `turn before ${next}`, 30)).toBe(true);
    expect(here.store.recordResponded(C, row.deliveryId, `turn before ${next}`, 40)).toBe(true);
    await here.drainUntilTyped(next);
  }
  for (const t of ['first message here', 'text sent before the first', 'text sent behind the first']) {
    expect(here.typed().filter((x) => x.includes(t)), t).toHaveLength(1);
  }
});

it('a session with neither a first message to type nor one typed still refuses, so the sender keeps the message', () => {
  const here = moveToNewMachine(oldMachine('consumed'));
  expect(here.manager.sendInput(C, 'text nobody would type')).toBe(false);
  expect(here.typed()).toHaveLength(0);
});

it('a machine that keeps no list of messages can take a conversation over when nothing waits, and only then', async () => {
  const record = { ownerMachineId: 'old', status: 'transferring', ownershipEpoch: 2, transferTo: 'new' };
  const withoutList = createInboundDeliveryTransferHandler({
    selfMachineId: 'new', readOwnership: () => record, ownEncryptionPrivateKey: () => keys.privateKey, importTransfer: () => null,
  });
  const move = (old: InboundDeliveryStore) => createInboundDeliveryTransferStep({
    selfMachineId: 'old', activationActive: () => true, targetEncryptionPublicKey: () => publicKey,
    exportTransfer: (input) => old.exportLiveRows({ ...input, localHmacKey: 'old-key' }),
    sendTransfer: handOverOnlyWaiting(async (_target, session, sourceEpoch, transferEpoch, transfer) => {
      const answer = withoutList({ session, sourceEpoch, transferEpoch, transfer }, 'old');
      return { ok: answer.accepted, ...('reason' in answer ? { reason: answer.reason } : {}) };
    }),
  })({ sessionKey: C, target: 'new', sourceEpoch: 1, transferEpoch: 2, activeEpoch: 3 });
  const nothingWaits = InboundDeliveryStore.openMemory();
  cleanups.push(() => nothingWaits.close());
  expect(await move(nothingWaits)).toEqual({ ok: true });
  expect(await move(oldMachine('unseen'))).toEqual({ ok: false, reason: 'delivery-ledger-unavailable' });
});

// A called-off move leaves a copy on the other machine under the very number the owner gets back.
it('a machine never types a copy while the record names another machine as owner', async () => {
  const here = moveToNewMachine(oldMachine('consumed'));
  let owner = 'local';
  here.seam.ownerEpochForConversation = () => ownEpoch({ ownerMachineId: owner, ownershipEpoch: 3 }, 'local');
  here.startNewConversation();
  await here.answerFirst();
  owner = 'old';
  here.seam.dispatchPreparedInboundDeliveries();
  expect(here.typed().some((t) => t.includes('text of waiting'))).toBe(false);
  owner = 'local';
  await here.drainUntilTyped('text of waiting');
  expect(ownEpoch(null, 'local')).toBe(0);
});

// Seen on 26 Dec 2026: the new machine got two messages about four seconds before the record that names it as
// owner. They were filed under number 0, the record then said 14, and nobody typed them.
it('a message that arrives before the record of the move is typed once the record is there', async () => {
  const here = moveToNewMachine(oldMachine('consumed'));
  here.seam.ownerEpochForConversation = () => 0;
  here.startNewConversation();
  for (const early of ['early text one', 'early text two']) expect(here.manager.sendInput(C, early)).toBe(true);
  here.seam.ownerEpochForConversation = () => 3;
  await here.answerFirst();
  for (const next of ['text of waiting', 'early text one', 'early text two']) {
    await here.drainUntilTyped(next);
    const row = here.store.observableDeliveries(100).find((r) => r.transportState === 'dispatched')!;
    expect(here.store.recordTranscriptConsumed(C, row.deliveryId, `turn of ${next}`, 30)).toBe(true);
    expect(here.store.recordResponded(C, row.deliveryId, `turn of ${next}`, 40)).toBe(true);
  }
  here.seam.dispatchPreparedInboundDeliveries();
  for (const t of ['text of waiting', 'early text one', 'early text two']) {
    expect(here.typed().filter((x) => x.includes(t)), t).toHaveLength(1);
  }
});

it('only an untyped message of this machine gets the new number', () => {
  const store = oldMachine('unseen');
  store.prepare({ conversationId: C, deliveryId: 'early', incarnation: C, framework: 'codex-cli', envelope: 'x', hmacKey: 'old-key', ownerMachineId: 'old', ownerEpoch: 0 });
  expect(store.adoptEarlyRows(C, 'other', 5)).toBe(0);
  expect(store.adoptEarlyRows('another-conversation', 'old', 5)).toBe(0);
  expect(store.adoptEarlyRows(C, 'old', 5)).toBe(1);
  expect(['begun', 'waiting', 'early'].map((id) => store.get(C, id)?.ownerEpoch)).toEqual([1, 1, 5]);
});

it('an early message still waiting when the conversation moves on goes with it', () => {
  const store = InboundDeliveryStore.openMemory();
  cleanups.push(() => store.close());
  store.prepare({ conversationId: C, deliveryId: 'early', incarnation: C, framework: 'codex-cli', envelope: 'x', hmacKey: 'old-key', ownerMachineId: 'old', ownerEpoch: 0 });
  const move = store.exportLiveRows({
    conversationId: C, sourceMachineId: 'old', sourceEpoch: 1, targetMachineId: 'local', transferEpoch: 2, activeEpoch: 3,
    localHmacKey: 'old-key', targetEncryptionPublicKey: publicKey,
  });
  expect(move.rowCount).toBe(1);
  expect(store.get(C, 'early')).toMatchObject({ transferState: 'exported', ownerMachineId: 'local', ownerEpoch: 2 });
});

/** This machine handed its messages over, then its server restarted before the move was finished. */
function restartedInTheMiddleOfAMove() {
  const fixture = codexFollowupFixture();
  cleanups.push(() => fixture.cleanup());
  const before = fixture.boot();
  const hmacKey = (before.manager as unknown as Seam).inboundDeliveryHmacKey;
  for (const id of ['typed', 'waiting']) before.store.prepare({
    conversationId: C, deliveryId: id, incarnation: C, framework: 'codex-cli', envelope: `text of ${id}`, hmacKey, ownerMachineId: 'local', ownerEpoch: 2,
  });
  expect(before.store.bindRolloutBaseline(C, 'typed', fixture.rollout, 'native-rollout', 0)).toBe(true);
  for (const [from, to] of [['prepared', 'dispatch-armed'], ['dispatch-armed', 'dispatch-started'], ['dispatch-started', 'dispatched']] as const) {
    expect(before.store.transition(C, 'typed', from, to)).toBe(true);
  }
  expect(before.store.recordTranscriptConsumed(C, 'typed', 'turn', 10)).toBe(true);
  expect(before.store.recordResponded(C, 'typed', 'turn', 20)).toBe(true);
  const nonces = new Set<string>();
  const records = new SessionOwnershipRegistry({
    store: new InMemorySessionOwnershipStore(), seenNonce: (key) => nonces.has(key), recordNonce: (key) => { nonces.add(key); },
  });
  let n = 0;
  const cas = (action: Parameters<SessionOwnershipRegistry['cas']>[0]) => records.cas(action, { sessionKey: C, sender: 'local', nonce: `n${++n}` });
  for (const action of [{ type: 'place', machineId: 'local' }, { type: 'claim', machineId: 'local' }, { type: 'transfer', to: 'other', drain: true }] as const) expect(cas(action).ok).toBe(true);
  before.manager.exportInboundDeliveryTransfer({
    conversationId: C, sourceMachineId: 'local', sourceEpoch: 2, targetMachineId: 'other', transferEpoch: 3, activeEpoch: 4, targetEncryptionPublicKey: publicKey,
  });
  expect(before.store.get(C, 'waiting')).toMatchObject({ transferState: 'exported', ownerMachineId: 'other' });

  const { manager, paste, store } = fixture.boot();
  const seam = manager as unknown as Seam;
  seam.ownerEpochForConversation = (c) => ownEpoch(records.read(c), 'local');
  const movedAt = records.read(C)!.timestamp;
  const tick = (afterMs: number) => new OwnershipReconciler({
    enabled: () => true, dryRun: () => false, selfMachineId: () => 'local', pinStore: () => null, ownership: records,
    machines: () => ['local', 'other'].map((machineId) => ({ machineId, online: true, lastSeenMs: movedAt + afterMs })),
    isTopicBusy: () => false, emitPlacement: () => undefined, now: () => movedAt + afterMs,
    restoreDeliveryLedger: (key, transferEpoch, activeEpoch) => { manager.restoreInboundDeliveryAfterAbortedTransfer(key, 'local', transferEpoch, activeEpoch); },
  }).tick();
  const typed = (text: string) => paste.mock.calls.filter((call) => JSON.stringify(call).includes(text)).length;
  return { cas, tick, store, typed, drain: () => seam.dispatchPreparedInboundDeliveries() };
}

it('a move cut off by a restart comes back with its waiting message, which is typed once', async () => {
  const here = restartedInTheMiddleOfAMove();
  expect(here.tick(60_000).aborts).toBe(0);
  here.drain();
  expect(here.typed('text of waiting')).toBe(0);
  expect(here.tick(300_000).aborts).toBe(1);
  await vi.waitFor(() => { here.drain(); expect(here.typed('text of waiting')).toBe(1); }, { timeout: 5_000 });
  expect(here.tick(600_000).aborts).toBe(0);
  here.drain();
  expect(here.typed('text of waiting')).toBe(1);
  expect(here.typed('text of typed')).toBe(0);
});

it('a move the other machine did take over is not reopened here after a restart', () => {
  const here = restartedInTheMiddleOfAMove();
  expect(here.cas({ type: 'claim', machineId: 'other' }).ok).toBe(true);
  expect(here.tick(300_000).aborts).toBe(0);
  here.drain();
  expect(here.typed('text of')).toBe(0);
  expect(here.store.get(C, 'waiting')).toMatchObject({ transferState: 'exported', ownerMachineId: 'other' });
});
