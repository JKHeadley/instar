import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OLD_READER_AFTER_MS, OldReaderNotice } from '../../../src/server/OldReaderNotice.js';

describe('OldReaderNotice', () => {
  let work: string[]; let told: string[]; let closed: number; let link: string | null; let full: boolean;
  let notice: OldReaderNotice;
  let waits: number;
  let slow: (() => Promise<void>) | null;
  beforeEach(() => {
    vi.useFakeTimers();
    work = []; told = []; closed = 0; link = 'https://agent.example/chat'; full = false; waits = 0; slow = null;
    notice = new OldReaderNotice({
      repair: async (prompt) => { if (full) throw new Error('no session is free'); work.push(prompt); await slow?.(); },
      tell: async (title, text) => { told.push(`${title}\n${text}`); return told.length > waits; },
      close: () => { closed++; },
      chatLink: () => link,
    });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('an ordinary restart of the reader is not told', async () => {
    notice.refused('1.3.9', '1.4.0');
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS - 1);
    notice.passed();
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS * 2);
    expect([work.length, told.length]).toEqual([0, 0]);
  });

  it('when it lasts, one session repairs it and the owner hears it once, however many messages wait', async () => {
    for (let i = 0; i < 3; i++) { notice.refused('1.3.9', '1.4.0'); await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS); }
    expect(work).toHaveLength(1);
    expect(work[0]).toContain('1.3.9');
    expect(told).toEqual(['I\'m not getting your Telegram messages\nThe part of me that receives them didn\'t update properly. '
      + 'I\'m repairing it, and I\'ll answer what you sent as soon as it works again. Until then, you can write to me here: https://agent.example/chat']);
    notice.passed();
    expect([closed, told.length]).toEqual([1, 1]);
    notice.refused('1.4.0', '1.5.0'); // the next case is told again
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS);
    expect([work.length, told.length]).toEqual([2, 2]);
  });

  it('a notice that has to wait is offered again until it is out, with one repair only', async () => {
    waits = 2;
    notice.refused('1.3.9', '1.4.0');
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS * 10);
    expect([work.length, told.length]).toEqual([1, 3]);
    expect(new Set(told).size).toBe(1);
  });

  it('a waiting notice is not offered again once a message came through', async () => {
    waits = 9;
    notice.refused('1.3.9', '1.4.0');
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS);
    notice.passed();
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS * 5);
    expect(told).toHaveLength(1);
  });

  it('says nothing when a message comes through while the repair is still starting', async () => {
    slow = async () => { notice.passed(); };
    notice.refused('1.3.9', '1.4.0');
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS * 5);
    expect([work.length, told.length]).toEqual([1, 0]);
  });

  it('promises no repair when no session started, and names no address when there is none', async () => {
    full = true; link = null;
    notice.refused('1.3.9', '1.4.0');
    await vi.advanceTimersByTimeAsync(OLD_READER_AFTER_MS);
    expect(told[0]).toMatch(/\. I'll answer what you sent as soon as it works again\.$/);
    expect(told[0]).not.toContain('repairing');
  });
});
