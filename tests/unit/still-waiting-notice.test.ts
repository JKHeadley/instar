/** The sentence for a message that waits very long because the computer of its chat is away. */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { settledByTap, stillWaitingNotice, withWaitedLine, NO_LONGER_NEEDED, type WaitingMessage } from '../../src/core/stillWaitingNotice.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { tapWithWords } from '../../src/messaging/answerButtons.js';

const ZONE = 'America/Los_Angeles';
const at = (local: string): number => Date.parse(`${local}-07:00`);
const message = (local: string, over: Partial<WaitingMessage> = {}): WaitingMessage => ({ writtenAt: at(local), text: 'are the pears ripe?', told: 0, toldAt: null, ...over });
const said = (waiting: WaitingMessage[], now: string): string | null => stillWaitingNotice(waiting, at(now), ZONE);

describe('the sentence for a message that still waits', () => {
  it('comes after 90 minutes, not before, and names the message', () => {
    expect(said([message('2026-06-01T10:00:00')], '2026-06-01T11:29:00')).toBeNull();
    expect(said([message('2026-06-01T10:00:00')], '2026-06-01T11:30:00'))
      .toBe('I haven\'t answered your message from 10:00 AM yet: “are the pears ripe?”. I can\'t reach the computer this chat runs on. You\'ll get your answer as soon as a computer can take it over or that one is back.');
  });

  it('names how many wait, and the day when it is not today', () => {
    expect(said([message('2026-05-31T20:15:00'), message('2026-05-31T20:20:00')], '2026-06-01T08:00:00'))
      .toBe('I haven\'t answered 2 of your messages yet. The first is from May 31, 8:15 PM: “are the pears ripe?”. I can\'t reach the computer this chat runs on. You\'ll get your answers as soon as a computer can take it over or that one is back.');
  });

  it('waits for the morning at night, unless the person wrote within the last two hours', () => {
    expect(said([message('2026-06-01T20:00:00')], '2026-06-01T22:01:00')).toBeNull();
    expect(said([message('2026-06-01T20:00:00')], '2026-06-02T07:59:00')).toBeNull();
    expect(said([message('2026-06-01T20:00:00')], '2026-06-02T08:00:00')).toContain('June 1, 8:00 PM');
    expect(said([message('2026-06-01T21:00:00')], '2026-06-01T22:31:00')).toContain('9:00 PM');
  });

  it('one reminder the next morning, then none, also when more messages join', () => {
    const once = { told: 1, toldAt: at('2026-06-01T11:30:00') };
    expect(said([message('2026-06-01T10:00:00', once)], '2026-06-01T18:00:00')).toBeNull();
    expect(said([message('2026-06-01T10:00:00', once)], '2026-06-02T07:00:00')).toBeNull();
    expect(said([message('2026-06-01T10:00:00', once), message('2026-06-02T06:00:00')], '2026-06-02T08:00:00')).toContain('2 of your messages');
    const twice = { told: 2, toldAt: at('2026-06-02T08:00:00') };
    expect(said([message('2026-06-01T10:00:00', twice), message('2026-06-02T07:30:00')], '2026-06-03T09:00:00')).toBeNull();
  });

  it('shows only the first words, and no path or quoted message', () => {
    const long = 'please look whether the ladder behind the shed is still standing where we left it in the autumn';
    expect(said([message('2026-06-01T10:00:00', { text: `[image:/private/pear.jpg] ${long}` })], '2026-06-01T12:00:00'))
      .toContain('“please look whether the ladder behind the shed is still…”');
    expect(said([message('2026-06-01T10:00:00', { text: '[image:/private/pear.jpg]' })], '2026-06-01T12:00:00')).toContain('from 10:00 AM yet. I can\'t reach');
  });

  it('"No longer needed" settles what the person had been told about, and nothing else', () => {
    const once = { told: 1, toldAt: at('2026-06-01T11:30:00') };
    const withWords = tapWithWords(NO_LONGER_NEEDED, at('2026-06-01T11:40:00'), { text: 'I found one.', timestamp: new Date(at('2026-06-01T11:35:00')).toISOString() } as never, ZONE);
    for (const text of [NO_LONGER_NEEDED, withWords]) {
      const waiting = [
        message('2026-06-01T10:00:00', once),
        message('2026-06-01T11:35:00', { text: 'and the plums?' }), // written before the tap, but not named in the sentence
        message('2026-06-01T11:40:00', { text }),
        message('2026-06-01T12:00:00', { text: 'and the quinces?' }),
      ];
      expect(settledByTap(waiting)).toEqual([true, false, true, false]);
      // With own words behind it the tap ends the reminders, but cancels nothing.
      expect(settledByTap(waiting, true)).toEqual(text === NO_LONGER_NEEDED ? [true, false, true, false] : [false, false, false, false]);
    }
  });

  it('the same words without our sentence before them settle nothing', () => {
    expect(settledByTap([message('2026-06-01T10:00:00'), message('2026-06-01T10:05:00', { text: NO_LONGER_NEEDED })])).toEqual([false, false]);
    expect(settledByTap([message('2026-06-01T10:05:00', { text: NO_LONGER_NEEDED }), message('2026-06-01T10:06:00', { told: 1, toldAt: at('2026-06-01T11:36:00') })])).toEqual([false, false]);
  });

  it('a message written on a later day is told once too', () => {
    const waiting = [message('2026-06-01T10:00:00', { told: 2, toldAt: at('2026-06-02T08:00:00') }), message('2026-06-03T09:00:00')];
    expect(said(waiting, '2026-06-03T10:29:00')).toBeNull();
    expect(said(waiting, '2026-06-03T10:30:00')).toContain('2 of your messages');
    const told = waiting.map((m) => ({ ...m, told: 3, toldAt: at('2026-06-03T10:30:00') }));
    expect(said(told, '2026-06-04T08:00:00')).toBeNull();
  });

  it('a stall notice quotes the words of the person, not our line for the session', () => {
    const adapter = { pendingMessages: new Map<string, { messageText: string }>() };
    TelegramAdapter.prototype.trackMessageInjection.call(adapter as never, 7, 'orchard', withWaitedLine('are the pears ripe?'));
    TelegramAdapter.prototype.trackMessageInjection.call(adapter as never, 7, 'orchard', withWaitedLine('are the plums ripe?', true)); // cancelled: nobody waits for it
    expect([...adapter.pendingMessages.values()].map((p) => p.messageText)).toEqual(['are the pears ripe?']);
  });

  it('the watch for unanswered messages lets go of the cancelled ones only', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-longer-needed-'));
    try {
      const store = new NeverSilentStore(dir);
      for (const inboundMessageId of ['1', '2', '3']) store.accept({ platform: 'telegram', conversationKey: '7', inboundMessageId, text: 'invented', deadlineMs: 1000 });
      const incident = store.ensureIncident('telegram', '7', { sessionName: null, framework: null, accountId: null } as never);
      store.releaseMessages('telegram', '7', ['1', '2'], 'no-longer-needed');
      expect(store.openFor('telegram', '7').map((o) => o.inboundMessageId)).toEqual(['3']);
      expect(store.openIncident('telegram', '7')?.id).toBe(incident.id);
      store.releaseMessages('telegram', '7', ['3'], 'no-longer-needed');
      expect(store.openIncident('telegram', '7')).toBeNull();
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/still-waiting-notice.test.ts' }); }
  });
});
