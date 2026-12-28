import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONVERSATION_PEER_DEADLINE_MS } from '../../src/server/conversationPeerDeadline.js';
import { BACKGROUND_LIMIT_MS, ConversationPeerPages, MAX_PAUSE_MS, PAGE_WAIT_MS, SILENT_WAIT_MS, type PeerAnswer } from '../../src/server/conversationPeerPages.js';

const page = (value: string, bytes = 10): PeerAnswer<string> => ({ kind: 'page', value, bytes });
const silent: PeerAnswer<string> = { kind: 'failed', reason: 'deadline', silent: true };

/** One machine whose next answer and its delay are set by the case; it counts how often it is asked. */
function machine(first: { after: number; answer: PeerAnswer<string> }) {
  const m = { ...first, asked: 0, limits: [] as number[], ask: (limitMs: number): Promise<PeerAnswer<string>> => {
    m.asked += 1; m.limits.push(limitMs);
    const { after, answer } = m;
    return new Promise((resolve) => setTimeout(resolve, Math.min(after, limitMs), after > limitMs ? silent : answer));
  } };
  return m;
}
/** Runs a read to its end and says how long it stood still. */
async function timed<R>(work: Promise<R>): Promise<{ part: R; ms: number }> {
  const start = Date.now();
  let end = 0;
  void work.then(() => { end = Date.now(); });
  while (!end) await vi.advanceTimersByTimeAsync(10);
  return { part: await work, ms: end - start };
}

describe('ConversationPeerPages', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); });
  afterEach(() => { vi.useRealTimers(); });

  it('waits for a slow healthy machine, and shows its last page with its age when it is late', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 300, answer: page('one') });
    for (let i = 0; i < 3; i++) expect((await timed(pages.read('m2', '/list', m.ask))).part).toMatchObject({ fresh: { value: 'one' } });
    const at = Date.now();
    Object.assign(m, { after: 2500, answer: page('two') });
    const late = await timed(pages.read('m2', '/list', m.ask));
    expect(late.ms).toBe(PAGE_WAIT_MS);
    expect(late.part).toEqual({ machineId: 'm2', state: 'answering', reason: 'deadline', page: expect.objectContaining({ value: 'one', at }) });
    // The late answer comes after the read was served, and the next read shows it.
    await vi.advanceTimersByTimeAsync(2100);
    m.after = 9000;
    expect((await timed(pages.read('m2', '/list', m.ask))).part).toMatchObject({ page: { value: 'two' } });
    expect(m.limits.every((l) => l === BACKGROUND_LIMIT_MS)).toBe(true);
  });

  it('a machine without a last page is waited for as before until it was silent twice, then shortly', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 60_000, answer: page('never') });
    const waits: number[] = [];
    for (let i = 0; i < 4; i++) waits.push((await timed(pages.read('m2', '/list', m.ask))).ms);
    expect(waits).toEqual([CONVERSATION_PEER_DEADLINE_MS, CONVERSATION_PEER_DEADLINE_MS, SILENT_WAIT_MS, SILENT_WAIT_MS]);
    expect(m.asked).toBe(1); // one request for all four reads
    await vi.advanceTimersByTimeAsync(BACKGROUND_LIMIT_MS);
    const next = await timed(pages.read('m2', '/list', m.ask));
    expect(next).toMatchObject({ ms: SILENT_WAIT_MS, part: { state: 'failed', reason: 'deadline', page: null } });
    expect(m.asked).toBe(2);
  });

  it('waits shortly for a machine without a last page when the reader asks again, and does not call a slow one silent', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 1100, answer: page('late') });
    for (const chat of ['/chat/1', '/chat/2', '/chat/3']) {
      const first = await timed(pages.read('m2', chat, m.ask, true));
      expect(first).toMatchObject({ ms: PAGE_WAIT_MS, part: { state: 'answering', page: null } });
      await vi.advanceTimersByTimeAsync(1000);
      expect((await timed(pages.read('m2', chat, m.ask, true))).part).toMatchObject({ page: { value: 'late' } });
      await vi.advanceTimersByTimeAsync(2000);
    }
    // Never counted as silent: a reader that does not ask again still waits until its answer is there.
    expect((await timed(pages.read('m2', '/chat/4', m.ask))).part).toMatchObject({ fresh: { value: 'late' } });
  });

  it('a reader that asks again only once still gets a machine that answers after three seconds', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 3000, answer: page('after three') });
    expect((await timed(pages.read('m2', '/chat', m.ask, true))).ms).toBe(PAGE_WAIT_MS);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await timed(pages.read('m2', '/chat', m.ask, true))).part).toMatchObject({ fresh: { value: 'after three' } });
    expect(m.asked).toBe(1);
  });

  it('counts silence by the normal wait of its own kind of read, and keeps nothing when told so', async () => {
    const waits = new ConversationPeerPages<string>({ maxPages: 0, maxBytes: 0, waitMs: 5000 });
    const m = machine({ after: 4500, answer: page('slow') });
    // Two reads of a machine that needs 4.5 seconds: it is slow, not silent.
    const [first, second] = [timed(waits.read('m2', '', m.ask)), timed(waits.read('m2', '?include=all', m.ask))];
    expect([(await first).part, (await second).part]).toMatchObject([{ fresh: { value: 'slow' } }, { fresh: { value: 'slow' } }]);
    Object.assign(m, { after: 60_000 });
    const silences: number[] = [];
    for (let i = 0; i < 3; i++) {
      const { part, ms } = await timed(waits.read('m2', '', m.ask));
      expect(part).toMatchObject({ page: null });
      silences.push(ms);
    }
    expect(silences.slice(0, 2)).toEqual([5000, 5000]);
    expect(silences[2]).toBeLessThanOrEqual(SILENT_WAIT_MS);
  });

  it('a machine that is back is in the answer after one silence, and missing in one read only after two', async () => {
    const once = new ConversationPeerPages<string>();
    const m = machine({ after: 5, answer: silent });
    await timed(once.read('m2', '/list', m.ask));
    Object.assign(m, { after: 300, answer: page('back') });
    expect(await timed(once.read('m2', '/list', m.ask))).toMatchObject({ ms: 300, part: { fresh: { value: 'back' } } });

    const twice = new ConversationPeerPages<string>();
    Object.assign(m, { after: 5, answer: silent });
    for (let i = 0; i < 2; i++) await timed(twice.read('m2', '/list', m.ask));
    Object.assign(m, { after: 650, answer: page('back') });
    await vi.advanceTimersByTimeAsync(2000);
    expect(await timed(twice.read('m2', '/list', m.ask))).toMatchObject({ ms: SILENT_WAIT_MS, part: { state: 'failed', page: null } });
    expect((await timed(twice.read('m2', '/list', m.ask))).part).toMatchObject({ fresh: { value: 'back' } });
  });

  it('does not stand still again and again for a machine that always answers too late', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 2100, answer: page('one') });
    const waits: number[] = [];
    for (let i = 0; i < 8; i++) {
      const { part, ms } = await timed(pages.read('m2', '/chat/1', m.ask));
      waits.push(ms);
      // Late is not failed, and what came late is in the next read.
      expect(part).toMatchObject({ state: 'answering', page: i === 0 ? null : { value: 'one' } });
      await vi.advanceTimersByTimeAsync(20_000);
    }
    expect(waits).toEqual([CONVERSATION_PEER_DEADLINE_MS, 0, 0, 0, 0, 0, 0, 0]);
    expect(m.asked).toBe(8); // it is asked at every read, without a pause
    // A chat that was not open before has no last page: it does not take the full wait either.
    expect(await timed(pages.read('m2', '/chat/2', m.ask))).toMatchObject({ ms: SILENT_WAIT_MS, part: { state: 'answering', page: null } });
    await vi.advanceTimersByTimeAsync(20_000);
    // One answer in time, and it is waited for as before.
    Object.assign(m, { after: 400, answer: page('two') });
    await timed(pages.read('m2', '/chat/1', m.ask));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await timed(pages.read('m2', '/chat/1', m.ask))).toMatchObject({ ms: 400, part: { fresh: { value: 'two' } } });
  });

  it('asks a silent machine at growing distance, at most 30 seconds, and at once again after an answer', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 5, answer: silent });
    const asked: number[] = [];
    for (let s = 0; s < 150; s++) {
      const before = m.asked;
      void pages.read('m2', '/list', m.ask);
      if (m.asked > before) asked.push(s);
      await vi.advanceTimersByTimeAsync(1000);
    }
    const gaps = asked.slice(1).map((s, i) => s - asked[i]!);
    // A pause starts when the request ended, so a read once a second finds it over one second later.
    expect(gaps).toEqual([1, 3, 5, 9, 17, 31, 31, 31]);
    expect(Math.max(...gaps) * 1000 - 1000).toBe(MAX_PAUSE_MS);
    m.answer = page('back');
    await vi.advanceTimersByTimeAsync(MAX_PAUSE_MS);
    expect((await timed(pages.read('m2', '/list', m.ask))).part).toMatchObject({ fresh: { value: 'back' } });
    const n = m.asked;
    m.answer = silent;
    await timed(pages.read('m2', '/list', m.ask));
    await timed(pages.read('m2', '/list', m.ask));
    expect(m.asked).toBe(n + 2);
  });

  it('twenty reads at once are one request per machine and question; another question has its own page', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 50, answer: page('a') });
    const parts = await timed(Promise.all(Array.from({ length: 20 }, () => pages.read('m2', '/list?reader=a', m.ask))));
    expect(parts.part.every((p) => 'fresh' in p)).toBe(true);
    expect(m.asked).toBe(1);
    m.after = 60_000;
    const other = await timed(pages.read('m2', '/list?reader=b', m.ask));
    expect(other.part).toMatchObject({ page: null });
    expect(m.asked).toBe(2);
  });

  it('only silence uses the last page: a refusal, "nothing here" or a machine that left the pool drops it', async () => {
    const answers: PeerAnswer<string>[] = [{ kind: 'failed', reason: 'http-403', silent: false }, { kind: 'absent' }, { kind: 'empty' }];
    for (const answer of answers) {
      const pages = new ConversationPeerPages<string>();
      const m = machine({ after: 5, answer: page('old') });
      await timed(pages.read('m2', '/list', m.ask));
      m.answer = answer;
      const now = (await timed(pages.read('m2', '/list', m.ask))).part;
      expect(now).toMatchObject(answer.kind === 'failed' ? { state: 'failed', reason: 'http-403', page: null } : { fresh: answer });
      m.answer = silent;
      expect((await timed(pages.read('m2', '/list', m.ask))).part).toMatchObject({ state: 'failed', page: null });
    }
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 5, answer: page('old') });
    await timed(pages.read('m2', '/list', m.ask));
    m.after = 3000;
    await timed(pages.read('m2', '/list', m.ask));
    pages.retain(['m3']); // m2 left while its request was still running
    await vi.advanceTimersByTimeAsync(5000);
    m.after = 60_000;
    expect((await timed(pages.read('m2', '/list', m.ask))).part).toMatchObject({ page: null });
  });

  it('keeps at most 64 pages and 8 MB, the oldest go first, and no page longer than a day', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 1, answer: page('x') });
    const has = async (path: string): Promise<boolean> => {
      m.answer = silent;
      const p = (await timed(pages.read('m2', path, m.ask))).part;
      return 'state' in p && p.page !== null;
    };
    for (let i = 0; i < 65; i++) await timed(pages.read('m2', `/p${i}`, m.ask));
    expect([await has('/p1'), await has('/p0')]).toEqual([true, false]);
    const small = new ConversationPeerPages<string>({ maxPages: 1, maxBytes: 100 });
    m.answer = page('x');
    for (const p of ['/a', '/b']) await timed(small.read('m2', p, m.ask));
    m.answer = silent;
    expect((await timed(small.read('m2', '/a', m.ask))).part).toMatchObject({ page: null });
    const big = new ConversationPeerPages<string>();
    m.answer = page('x', 5 * 1024 * 1024);
    for (const p of ['/a', '/b']) await timed(big.read('m2', p, m.ask));
    m.answer = silent;
    expect((await timed(big.read('m2', '/b', m.ask))).part).toMatchObject({ page: { value: 'x' } });
    expect((await timed(big.read('m2', '/a', m.ask))).part).toMatchObject({ page: null });
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 1);
    expect((await timed(big.read('m2', '/b', m.ask))).part).toMatchObject({ page: null });
  });
});
