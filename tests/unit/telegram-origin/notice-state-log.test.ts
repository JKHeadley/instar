/**
 * The lifeline writes the state of its outage notice into its log. The state is renewed every few seconds, also when
 * nothing but the time has changed, and the log is a file that nothing shortens.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { printChangedNotices, TelegramOriginOutageNotifier } from '../../../src/messaging/telegram-origin/TelegramOriginOutageNotifier.js';
import type { OutageNoticeState } from '../../../src/messaging/telegram-origin/TelegramOriginOutageNotifier.js';

const state = (over: Partial<OutageNoticeState> = {}): OutageNoticeState => ({
  alertDestinationId: 'hub', notificationAttempted: false, notificationOutcome: 'unavailable', reason: 'destination-policy',
  generation: 'first', materializationId: null, updatedAt: 1, ...over,
});
const log = () => {
  const lines: OutageNoticeState[] = [];
  return { lines, note: printChangedNotices((notice) => { lines.push(notice); }) };
};

describe('the state of the outage notice in the log', () => {
  it('a destination that stays refused is written once, while its state goes on being renewed', async () => {
    let now = 1_000;
    const { lines, note } = log();
    const notifier = new TelegramOriginOutageNotifier({
      ownerBootId: 'example-boot', now: () => now, getPolicy: () => null, onState: note,
    } as unknown as ConstructorParameters<typeof TelegramOriginOutageNotifier>[0]);
    for (let round = 0; round < 200; round++, now += 5_000) await notifier.recordingRecovered(['hub']);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ alertDestinationId: 'hub', reason: 'destination-policy', updatedAt: 1_000 });
    expect(notifier.getState('hub').updatedAt).toBe(now - 5_000);
    notifier.close();
  });

  it('every change is written, also the way back to an earlier state', () => {
    const { lines, note } = log();
    const steps = [
      state(), state({ reason: 'state-unavailable' }), state(), state({ generation: 'second' }),
      state({ notificationOutcome: 'queued', reason: null }), state({ notificationOutcome: 'attempted', reason: null, notificationAttempted: true }),
      state({ notificationOutcome: 'accepted', reason: null, notificationAttempted: true, materializationId: 'example' }),
    ];
    steps.forEach((step, i) => { note({ ...step, updatedAt: i }); note({ ...step, updatedAt: i + 0.5 }); });
    expect(lines).toEqual(steps.map((step, i) => ({ ...step, updatedAt: i })));
  });

  it('each destination counts for itself', () => {
    const { lines, note } = log();
    for (const id of ['hub', 'second-hub', 'hub', 'second-hub']) note(state({ alertDestinationId: id }));
    expect(lines.map((line) => line.alertDestinationId)).toEqual(['hub', 'second-hub']);
  });

  it('the lifeline writes its log this way', () => {
    const source = readFileSync(new URL('../../../src/lifeline/TelegramLifeline.ts', import.meta.url), 'utf8');
    expect(source).toContain("onNoticeState: printChangedNotices(notice => console.info('[Lifeline] origin notification state', notice)),");
  });
});
