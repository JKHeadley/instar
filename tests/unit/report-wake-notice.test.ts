import { describe, expect, it, vi } from 'vitest';
import { MessageWaker } from '../../src/messaging/wakeForMessage.js';
import type { MessageEnvelope } from '../../src/messaging/types.js';

// The report/notice branches start nothing. If they reach for the start path the stand-in
// throws, rather than silently behaving like a real start.
const envelope = (type = 'handoff', report = true) => ({ message: { type, report, to: { session: 'demo-part-1' } }, delivery: {} } as MessageEnvelope);
const subject = () => new MessageWaker({ now: Date.now, prefix: 'demo', sessions: () => [], start: () => { throw new Error('unexpected start access'); } } as ConstructorParameters<typeof MessageWaker>[0]);

describe('report no-start explanation', () => {
  it('explains a report without trying to read start, stop or wake state', () => {
    expect(subject().consider(envelope())).toBe('This message is marked as a report. Reports do not request a conversation start. If it asks for work, omit report:true.');
  });
  it.each([false, true])('does not add work advice to delivery notices (report=%s)', (report) => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(subject().consider(envelope('delivery-notice', report))).toBeNull();
      expect(warning).not.toHaveBeenCalled();
    } finally { warning.mockRestore(); }
  });
});
