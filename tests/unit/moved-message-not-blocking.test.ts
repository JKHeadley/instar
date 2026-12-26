import crypto from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import type { PendingInjectStore } from '../../src/core/PendingInjectStore.js';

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
  const session = { ...fixture.session, claudeSessionId: undefined, startedAt: new Date(Date.now() + 1_000).toISOString() };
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
  const startNewConversation = () => {
    seam.pendingInjects.record({ tmuxSession: C, initialMessage: 'first message here', freshPreRolloutBootstrap: true });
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
  return { seam, store: seam.inboundDeliveries, typed, startNewConversation, answerFirst, drainUntilTyped };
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
