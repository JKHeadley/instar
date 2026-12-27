import { afterEach, expect, it, vi } from 'vitest';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';
import type { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import type { PendingInjectStore } from '../../src/core/PendingInjectStore.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import type { Session } from '../../src/core/types.js';

// Seen on 27 Dec 2026: a Codex session started without a text refused its first message for good. Codex
// writes its transcript with the first turn only, and the delivery reader wanted that transcript first.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

const C = 'pooled-session';
const READY = ['history', '', '› Ask Codex to do anything', '', '  gpt-6 · ~/project'].join('\n');
const BOOTING = ['Loading', 'please wait'].join('\n');
type Seam = {
  inboundDeliveries: InboundDeliveryStore; pendingInjects: PendingInjectStore; dispatchPreparedInboundDeliveries(): void;
  stageBActivation: { active: boolean };
};
const cleanups: Array<() => void> = [];
afterEach(() => { vi.restoreAllMocks(); for (const c of cleanups.splice(0).reverse()) c(); });

function silentStart(mark: { startedWithoutText?: boolean } = { startedWithoutText: true }) {
  const fixture = codexFollowupFixture();
  cleanups.push(() => fixture.cleanup());
  const session = { ...fixture.session, claudeSessionId: undefined, startedAt: new Date().toISOString(), ...mark };
  const { state } = fixture.project;
  state.saveSession(session);
  const { manager, paste } = fixture.boot();
  const seam = manager as unknown as Seam;
  const screen = vi.spyOn(manager, 'captureOutput').mockReturnValue(READY);
  const typed = (text: string) => paste.mock.calls.filter((call) => JSON.stringify(call).includes(text)).length;
  const pending = () => seam.pendingInjects.hasReplayablePendingInject(C);
  return { fixture, state, session, manager, seam, paste, screen, typed, pending };
}

it('the first message of a Codex session started without a text is typed once, and the next one waits behind it', async () => {
  const s = silentStart();
  let submitted = (): void => undefined;
  s.paste.mockImplementationOnce((() => new Promise<void>((resolve) => { submitted = resolve; })) as never);
  expect(s.manager.sendInput(C, 'first words')).toBe(true);
  expect(s.typed('first words')).toBe(1);
  // Not submitted yet: kept like a start text, so a server that ends now still has it.
  expect(s.pending()).toBe(true);
  expect(s.manager.sendInput(C, 'second words')).toBe(true);
  expect(s.typed('second words')).toBe(0);
  submitted();
  await vi.waitFor(() => expect(s.pending()).toBe(false), { timeout: 5_000 });

  // Codex answers: the session has its transcript, and the second message goes the ordinary way.
  const first = await vi.waitFor(() => {
    const row = s.seam.inboundDeliveries.observableDeliveries(100).find((r) => r.transportState === 'dispatched');
    expect(row).toBeDefined();
    return row!;
  }, { timeout: 5_000 });
  const answered: Session & { startedWithoutText?: boolean } = { ...s.session, startedWithoutText: undefined, claudeSessionId: 'native-rollout' };
  s.state.saveSession(answered);
  expect(s.seam.inboundDeliveries.bindBootstrapRollout(C, first.deliveryId, s.fixture.rollout, 'native-rollout')).toBe(true);
  expect(s.seam.inboundDeliveries.recordTranscriptConsumed(C, first.deliveryId, 'turn', 10)).toBe(true);
  expect(s.seam.inboundDeliveries.recordResponded(C, first.deliveryId, 'turn', 20)).toBe(true);
  await vi.waitFor(() => {
    s.seam.dispatchPreparedInboundDeliveries();
    expect(s.typed('second words')).toBe(1);
  }, { timeout: 5_000 });
  expect(s.typed('first words')).toBe(1);
});

it('while Codex still starts, the first message is refused with nothing typed, and taken once the prompt is there', () => {
  const s = silentStart();
  s.screen.mockReturnValue(BOOTING);
  expect(s.manager.sendInput(C, 'early words')).toBe(false);
  expect(s.paste).not.toHaveBeenCalled();
  expect(s.pending()).toBe(false);
  s.screen.mockReturnValue(READY);
  expect(s.manager.sendInput(C, 'early words')).toBe(true);
  expect(s.typed('early words')).toBe(1);
});

it('a first message that breaks off while it is typed is answered with no, and never typed again', () => {
  const s = silentStart();
  s.paste.mockImplementationOnce(() => { throw new Error('the window went away'); });
  expect(s.manager.sendInput(C, 'broken words')).toBe(false);
  expect(s.typed('broken words')).toBe(1);
  expect(s.pending()).toBe(false);
  s.manager.sendInput(C, 'broken words');
  expect(s.typed('broken words')).toBe(1);
});

it('a server that ends before the submit types the first message again, in the same conversation', async () => {
  const s = silentStart();
  const forum = 'telegram:-100124';
  const withPrivacy = (manager: SessionManager) => {
    manager.setMemoryPrivacy({
      privacy: { enabled: true, isMultiPerson: () => false, placeFor: () => ({}), audienceFor: () => ({ kind: 'open' }) },
      telegramGroupKey: () => forum, sandboxReady: () => true, replyScripts: () => [],
    } as unknown as Parameters<SessionManager['setMemoryPrivacy']>[0]);
    manager.setTelegramPrivacyLaunch({ placeKey: () => forum, refresh: async () => {}, announceLimited: async () => {} });
  };
  withPrivacy(s.manager);
  s.state.saveSession({ ...s.session, telegramTopicId: 51 });
  s.paste.mockImplementationOnce((() => new Promise<void>(() => undefined)) as never);
  expect(s.manager.injectMessage(C, 'kept words', { conversationId: '730044' })).toBe(true);
  expect(s.typed('kept words')).toBe(1);

  const next = s.fixture.boot().manager;
  withPrivacy(next);
  const steps = next as unknown as { tmuxSessionExists(name: string): boolean; waitForClaudeReadyWithRetry(): Promise<boolean> };
  vi.spyOn(steps, 'tmuxSessionExists').mockReturnValue(true);
  vi.spyOn(steps, 'waitForClaudeReadyWithRetry').mockResolvedValue(true);
  vi.spyOn(next, 'captureOutput').mockReturnValue(READY);
  const again = vi.spyOn(next, 'injectMessage').mockReturnValue(true);
  expect(await next.recoverPendingInjects()).toMatchObject({ redelivered: [C], failed: [] });
  expect(again).toHaveBeenCalledOnce();
  expect(again).toHaveBeenCalledWith(C, 'kept words', expect.objectContaining({ conversationId: '730044' }));
});

it('a person who writes while Codex still starts gets the session started again with the text, not an error', () => {
  const s = silentStart();
  s.screen.mockReturnValue(BOOTING);
  expect(s.manager.requiresCodexGenerationRespawn(C)).toBe(true);
  // At its prompt it takes the message itself, however long it has waited.
  s.screen.mockReturnValue(READY);
  expect(s.manager.requiresCodexGenerationRespawn(C, Date.now() + 3_600_000)).toBe(false);
});

it('without the mark, or with the reader off, everything stays as it was', () => {
  const unmarked = silentStart({});
  expect(unmarked.manager.sendInput(C, 'unknown past')).toBe(false);
  expect(unmarked.paste).not.toHaveBeenCalled();
  const off = silentStart();
  off.seam.stageBActivation = { ...off.seam.stageBActivation, active: false };
  expect(off.manager.sendInput(C, 'plain words')).toBe(true);
  expect(off.typed('plain words')).toBe(1);
  expect(off.pending()).toBe(false);
});
