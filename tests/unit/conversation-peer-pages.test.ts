import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ConversationKnownRows } from '../../src/server/conversationKnownRows.js';
import { ConversationListShown } from '../../src/server/conversationListShown.js';
import { ConversationPageCopies, openChatCopies } from '../../src/server/conversationPageCopies.js';
import { CONVERSATION_PEER_DEADLINE_MS } from '../../src/server/conversationPeerDeadline.js';
import { BACKGROUND_LIMIT_MS, ConversationPeerPages, MAX_PAUSE_MS, PAGE_WAIT_MS, SILENT_WAIT_MS, type PeerAnswer } from '../../src/server/conversationPeerPages.js';
import { ConversationReadAhead } from '../../src/server/conversationReadAhead.js';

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

  it('a machine without a last page is waited for as before until its first full silence, then briefly', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 60_000, answer: page('never') });
    const waits: number[] = [];
    for (let i = 0; i < 4; i++) waits.push((await timed(pages.read('m2', '/list', m.ask))).ms);
    expect(waits).toEqual([CONVERSATION_PEER_DEADLINE_MS, SILENT_WAIT_MS, SILENT_WAIT_MS, SILENT_WAIT_MS]);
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
    expect(silences.slice(0, 2)).toEqual([5000, SILENT_WAIT_MS]);
    expect(silences[2]).toBeLessThanOrEqual(SILENT_WAIT_MS);
  });

  it('a quick answer still arrives after one silence and a slower answer continues in the background after two', async () => {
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

  it('remembers a silence across a quick recovery for exactly ten minutes on that machine alone', async () => {
    const pages = new ConversationPeerPages<string>({ maxPages: 0, maxBytes: 0, waitMs: 5000 });
    const m = machine({ after: 10, answer: silent });
    await timed(pages.read('m', '/first', m.ask));
    const silenceAt = Date.now();
    Object.assign(m, { after: 100, answer: page('back') });
    expect((await timed(pages.read('m', '/first', m.ask))).part).toMatchObject({ fresh: { value: 'back' } });
    m.after = 1500;
    expect(await timed(pages.read('m', '/slow', m.ask))).toMatchObject({
      ms: 1500, part: { fresh: { value: 'back' } },
    });
    m.after = 3000;
    expect(await timed(pages.read('m', '/list', m.ask))).toMatchObject({
      ms: 2000, part: { machineId: 'm', state: 'answering', page: null },
    });
    expect(await timed(pages.read('m', '/list', m.ask))).toMatchObject({ ms: 1000, part: { fresh: { value: 'back' } } });
    m.after = 4500;
    expect((await timed(pages.read('other', '/list', m.ask))).ms).toBe(4500);
    await vi.advanceTimersByTimeAsync(silenceAt + 600_000 - Date.now() - 2000);
    expect(await timed(pages.read('m', '/list', m.ask))).toMatchObject({
      ms: 2000, part: { machineId: 'm', state: 'answering', page: null },
    });
    // At expiry the in-flight request still has 2500 ms to run. Do not start another one.
    expect(await timed(pages.read('m', '/list', m.ask))).toMatchObject({ ms: 2500, part: { fresh: { value: 'back' } } });
    expect(m.asked).toBe(6);
  });

  it('keeps the page deadline after recovery and uses the late replacement on the next read', async () => {
    const pages = new ConversationPeerPages<string>({ maxPages: 2, maxBytes: 100, waitMs: 5000 });
    const m = machine({ after: 10, answer: silent });
    await timed(pages.read('m', '/list', m.ask));
    Object.assign(m, { after: 100, answer: page('old') });
    await timed(pages.read('m', '/list', m.ask));
    Object.assign(m, { after: 1500, answer: page('updated') });
    expect(await timed(pages.read('m', '/list', m.ask))).toMatchObject({
      ms: PAGE_WAIT_MS, part: { state: 'answering', page: { value: 'old' } },
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await timed(pages.read('m', '/list', m.ask))).toMatchObject({
      ms: PAGE_WAIT_MS, part: { page: { value: 'updated' } },
    });
  });

  it('keeps the short wait after eleven minutes without an answer', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 10, answer: silent });
    await timed(pages.read('m', '/list', m.ask));
    await vi.advanceTimersByTimeAsync(11 * 60_000);
    m.after = 60_000;
    expect(await timed(pages.read('m', '/list', m.ask))).toMatchObject({
      ms: SILENT_WAIT_MS, part: { machineId: 'm', state: 'failed', page: null },
    });
  });

  it('forgets silence when a machine leaves the pool', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 10, answer: silent });
    await timed(pages.read('m', '/list', m.ask));
    pages.forget('m');
    Object.assign(m, { after: 800, answer: page('back') });
    expect((await timed(pages.read('m', '/list', m.ask))).ms).toBe(800);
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

  it('a page that was asked for before a refusal and comes in after it is not kept', async () => {
    const pages = new ConversationPeerPages<string>();
    const m = machine({ after: 5000, answer: page('old') });
    await timed(pages.read('m2', '/list', m.ask));
    pages.drop('m2');
    await vi.advanceTimersByTimeAsync(5000);
    Object.assign(m, { after: 60_000 });
    expect((await timed(pages.read('m2', '/list', m.ask))).part).toMatchObject({ page: null });
  });
});

describe('a reader that still waits for a machine', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); });
  afterEach(() => { vi.useRealTimers(); });

  it('is not shown a page that was dropped meanwhile, or whose machine left', async () => {
    const ends: Array<(pages: ConversationPeerPages<string>) => void> = [
      (pages) => pages.drop('m2'), (pages) => pages.dropIf('m2', (path) => path === '/list'), (pages) => pages.retain(['m3'], true),
    ];
    for (const end of ends) {
      const pages = new ConversationPeerPages<string>();
      const m = machine({ after: 300, answer: page('old') });
      const waiting = pages.read('m2', '/list', m.ask);
      end(pages);
      expect((await timed(waiting)).part).toEqual({ machineId: 'm2', state: 'answering', reason: 'deadline', page: null });
      m.answer = page('asked after it');
      expect((await timed(pages.read('m2', '/list', m.ask))).part).toMatchObject({ fresh: { value: 'asked after it' } });
    }
  });

  it('of several machines is not shown what one of them took back while another still answered', async () => {
    const nothing = (): void => undefined;
    for (const remembered of [false, true]) for (const [end, kept] of [
      [nothing, true], [(pages: ConversationPeerPages<string>) => pages.dropIf('m2', (path) => path === '/other'), true],
      [(pages: ConversationPeerPages<string>) => pages.drop('m2'), false], ['left', false],
    ] as const) {
      const pages = new ConversationPeerPages<string>();
      const fast = machine({ after: 5, answer: page('garden') }), slow = machine({ after: 300, answer: page('shed') });
      if (remembered) { await timed(pages.read('m2', '/list', fast.ask)); fast.answer = silent; }
      let members = ['m2', 'm3'];
      const reading = pages.readAll([{ machineId: 'm2', path: '/list', ask: fast.ask }, { machineId: 'm3', path: '/list', ask: slow.ask }], () => members);
      await vi.advanceTimersByTimeAsync(100); // the first has answered, the second has not
      if (end === 'left') members = ['m3']; else end(pages);
      const [first, second] = (await timed(reading)).part;
      expect(second).toMatchObject({ fresh: { value: 'shed' } });
      if (!kept) expect(first).toMatchObject({ machineId: 'm2', state: remembered ? 'failed' : 'answering', page: null });
      else expect(first).toMatchObject(remembered ? { state: 'failed', page: { value: 'garden' } } : { fresh: { value: 'garden' } });
      expect([fast.asked, slow.asked]).toEqual([remembered ? 2 : 1, 1]); // nobody is asked a second time
    }
  });

  it('gets its answer although the same machine refuses another question, or a part of the pool is read beside it', async () => {
    const pages = new ConversationPeerPages<string>();
    const waiting = pages.read('m2', '/search?q=garden', machine({ after: 300, answer: page('garden') }).ask);
    await timed(pages.read('m2', '/search?q=', machine({ after: 5, answer: { kind: 'failed', reason: 'http-400', silent: false } }).ask));
    pages.retain(['m3']);
    expect((await timed(waiting)).part).toMatchObject({ fresh: { value: 'garden' } });
  });
});

describe('the known rows of a machine, for later pages', () => {
  type Row = { id: string; at: number };
  let clock = 1_800_000_000_000;
  const known = (maxRows?: number) => new ConversationKnownRows<Row>((r) => r.id, (r) => String(r.at), (r, c) => c === null || r.at < Number(c), maxRows, () => clock);
  const ids = (k: ConversationKnownRows<Row>, machine: string, cursor: string | null = null) => k.after(machine, 'owner', cursor, new Set())?.rows.map((r) => r.id).sort().join('') ?? null;
  const rows = (names: string, from: number): Row[] => [...names].map((id, i) => ({ id, at: from - i }));

  it('an older answer that comes in late never undoes a newer one, or a refusal', () => {
    const k = known(); const [early, late] = [k.ticket(), k.ticket()];
    k.learn('A', 'owner', null, { rows: rows('abc', 9), more: false }, late);
    k.learn('A', 'owner', null, { rows: rows('b', 3), more: false }, early);
    expect(ids(k, 'A')).toBe('abc');
    k.learn('B', 'owner', null, { rows: [], more: false }, late); // nothing left there
    k.learn('B', 'owner', null, { rows: rows('xy', 9), more: false }, early);
    expect(ids(k, 'B')).toBeNull();
    // Only the part that the newer answer covered: the rest of the older one counts.
    k.learn('C', 'owner', null, { rows: rows('pq', 9), more: true }, late);
    k.learn('C', 'owner', null, { rows: [...rows('op', 10), ...rows('st', 7)], more: false }, early);
    expect(ids(k, 'C')).toBe('pqst');
    k.forget('A');
    k.learn('A', 'owner', null, { rows: rows('abc', 9), more: false }, late);
    expect(ids(k, 'A')).toBeNull();
  });

  it('leaves out what is too old, and what the list has shown already', () => {
    const k = known();
    k.learn('A', 'owner', null, { rows: rows('xyz', 9), more: false }, k.ticket());
    expect(k.after('A', 'owner', null, new Set(['y']))?.rows.map((r) => r.id)).toEqual(['x', 'z']);
    clock += 25 * 60 * 60_000;
    expect(ids(k, 'A')).toBeNull();
  });

  it('it holds a fixed number of rows: the machine read longest ago goes first', () => {
    const k = known(5);
    k.learn('A', 'owner', null, { rows: rows('abc', 9), more: false }, k.ticket());
    k.learn('B', 'owner', null, { rows: rows('xyz', 9), more: false }, k.ticket());
    expect([ids(k, 'A'), ids(k, 'B')]).toEqual([null, 'xyz']);
  });
});

describe('what a list read page by page has shown', () => {
  const read = (l: ConversationListShown, cursor: string | null, show: string, next: string | null, reader = 'r') => {
    const { shown, before } = l.open(reader, cursor);
    return { had: [...shown].sort().join(''), next: l.close(reader, before, new Set(show), next) };
  };

  it('is carried from page to page, apart for every reader, and a list it does not know has shown nothing', () => {
    const l = new ConversationListShown();
    const one = read(l, null, 'ab', 'x|telegram:1'), two = read(l, one.next, 'cd', 'w|telegram:2');
    expect([one.had, two.had, read(l, two.next, 'e', null)]).toEqual(['', 'ab', { had: 'abcd', next: null }]);
    expect(l.open('r', two.next).cursor).toBe('w|telegram:2');
    expect(read(l, null, 'ab', 'x|telegram:1')).toEqual(one); // read anew without a change: the same cursor
    for (const unknown of [l.open('other', two.next), l.open('r', 'w|telegram:2'), new ConversationListShown().open('r', two.next)]) {
      expect(unknown).toEqual({ cursor: 'w|telegram:2', shown: new Set(), before: null });
    }
  });

  it('two lists of one reader that end at the same chat are never taken for one', () => {
    const l = new ConversationListShown();
    const [one, other] = [read(l, null, 'ab', 'x|telegram:1'), read(l, null, 'cab', 'x|telegram:1')];
    expect([read(l, one.next, '', null).had, read(l, other.next, '', null).had]).toEqual(['ab', 'abc']);
  });

  it('holds a fixed number of pages: the one read longest ago goes first', () => {
    const l = new ConversationListShown(2);
    const a = read(l, null, 'a', 'x|telegram:1'), b = read(l, a.next, 'b', 'w|telegram:2'), c = read(l, b.next, 'c', 'v|telegram:3');
    expect([a, b, c].map((p) => read(l, p.next, '', null).had)).toEqual(['', 'b', 'bc']); // also what a kept page stands on
  });
});

describe('copies of the chats of other machines on this disk', () => {
  let dir: string;
  let now: number;
  const open = (limits?: { maxFiles: number; maxBytes: number; maxAgeMs: number }) => new ConversationPageCopies(dir, limits, () => now);
  const files = () => fs.readdirSync(dir).sort();
  beforeEach(() => { now = 1_800_000_000_000; dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'copies-')), 'chat-copies'); });
  afterEach(() => { SafeFsExecutor.safeRmSync(path.dirname(dir), { recursive: true, force: true, operation: 'tests/unit/conversation-peer-pages.test.ts' }); });

  it('are for the owner of this computer only, and a broken one costs the copy and nothing else', () => {
    open().put('m_two', 5, { rows: ['one'] });
    expect([fs.statSync(dir).mode & 0o777, fs.statSync(path.join(dir, 'm_two.5.json')).mode & 0o777]).toEqual([0o700, 0o600]);
    expect(open().get('m_two', 5)).toEqual({ value: { rows: ['one'] }, at: now });
    fs.writeFileSync(path.join(dir, 'm_two.5.json'), '{"at":18');
    expect(open().get('m_two', 5)).toBeNull();
    expect(files()).toEqual([]);
  });

  it('stay within their number and their age, the oldest goes first', () => {
    const copies = open({ maxFiles: 2, maxBytes: 1_000_000, maxAgeMs: 60_000 });
    for (const id of [1, 2, 3]) { copies.put('m_two', id, { id }); now += 1000; }
    expect(files()).toEqual(['m_two.2.json', 'm_two.3.json']);
    now += 58_500;
    expect(copies.get('m_two', 2)).toBeNull();
    expect(copies.get('m_two', 3)).not.toBeNull();
  });

  it('clear only their own files: another file kept in this folder stays', () => {
    const copies = open({ maxFiles: 1, maxBytes: 1_000_000, maxAgeMs: 60_000 });
    copies.put('m_two', 1, { id: 1 });
    fs.writeFileSync(path.join(dir, 'projects.json'), '{}');
    fs.utimesSync(path.join(dir, 'projects.json'), 1, 1);
    now += 1000;
    open({ maxFiles: 1, maxBytes: 1_000_000, maxAgeMs: 60_000 }).put('m_two', 2, { id: 2 });
    expect(files()).toEqual(['m_two.2.json', 'projects.json']);
    expect(openChatCopies(dir, false)).toBeNull();
    expect(files()).toEqual(['projects.json']);
  });

  it('clear what a write that was cut off left, and close a folder and a file that stood open', () => {
    const copies = open();
    copies.put('m_two', 5, { id: 5 });
    fs.writeFileSync(path.join(dir, 'm_two.6.json.tmp'), '{"at":1,"value":{"text":"The beds are dug."}}');
    fs.writeFileSync(path.join(dir, 'projects.json.tmp'), '{}');
    fs.chmodSync(dir, 0o755);
    fs.chmodSync(path.join(dir, 'm_two.5.json'), 0o644);
    const again = open();
    expect(files()).toEqual(['m_two.5.json', 'projects.json.tmp']);
    expect([fs.statSync(dir).mode & 0o777, fs.statSync(path.join(dir, 'm_two.5.json')).mode & 0o777]).toEqual([0o700, 0o600]);
    fs.mkdirSync(path.join(dir, 'm_two.7.json')); // the page cannot take its name: nothing of it stays
    again.put('m_two', 7, { id: 7 });
    expect(files()).toEqual(['m_two.5.json', 'm_two.7.json', 'projects.json.tmp']);
  });

  it('do not come back with a late answer: not after a newer page, an empty answer, a refusal or a machine that left', () => {
    const copies = open();
    const late = copies.ticket(), newer = copies.ticket();
    copies.put('m_two', 5, { id: 'newer' }, newer);
    copies.put('m_two', 5, { id: 'late' }, late);
    copies.remove('m_two', 5, late);
    expect(open().get('m_two', 5)?.value).toEqual({ id: 'newer' });
    for (const end of [() => copies.remove('m_two', 5, copies.ticket()), () => copies.remove('m_two', 5), () => copies.forget('m_two')]) {
      const before = copies.ticket();
      end();
      copies.put('m_two', 5, { id: 'late' }, before);
      expect(files()).toEqual([]);
      copies.put('m_two', 5, { id: 'asked after it' }, copies.ticket());
      expect(files()).toEqual(['m_two.5.json']);
    }
  });

  it('are taken again after an hour where none could be kept, though nothing new was written', async () => {
    const copies = open();
    let reads = 0;
    let full = true;
    const ahead = new ConversationReadAhead(copies, {
      machines: () => ['m_two'], members: () => null,
      list: async () => ({ kind: 'page', bytes: 1, value: { rows: [{ id: 5, platform: 'telegram', lastActivity: new Date(now - 600_000).toISOString() }] } }),
      page: async (machineId, topicId) => { reads += 1; if (!full) copies.put(machineId, topicId, { topicId }); return { kind: 'page', value: null, bytes: 1 }; },
    });
    for (let i = 0; i < 56; i++) await ahead.tick();
    expect(reads).toBe(1);
    full = false;
    for (let i = 0; i < 70; i++) await ahead.tick();
    expect([reads, copies.takenAt('m_two', 5)]).toEqual([2, now]);
  });

  it('lose the list only when the machine read all of it and holds no chat', async () => {
    const copies = open();
    copies.put('m_two', 'list', { rows: [{ id: 5 }] });
    let empty = false;
    const ahead = new ConversationReadAhead(copies, {
      machines: () => ['m_two'], members: () => null,
      list: async () => ({ kind: 'page', bytes: 1, value: { rows: [], ...(empty ? { empty: true as const } : {}) } }),
      page: async () => ({ kind: 'page', value: null, bytes: 1 }),
    });
    const before = copies.ticket();
    await ahead.tick();
    expect([files(), copies.isVoid('m_two', 'list', before)]).toEqual([['m_two.list.json'], false]);
    empty = true;
    for (let i = 0; i < 5; i++) await ahead.tick();
    expect([files(), copies.isVoid('m_two', 'list', before), copies.isVoid('m_two', 'list', copies.ticket())]).toEqual([[], true, false]);
  });

  it('are taken before anybody asks: written chats first, a few in a minute, none twice for one date and none of a silent machine', async () => {
    const copies = open();
    const asked: Array<string | number> = [];
    let silentNow = false;
    let members: string[] | null = ['m_here', 'm_two'];
    let newest = now;
    const row = (id: number | string, platform: string, at: number) => ({ id, platform, lastActivity: new Date(at).toISOString() });
    const ahead = new ConversationReadAhead(copies, {
      machines: () => ['m_two'], members: () => members,
      list: async () => { asked.push('list'); return silentNow ? { kind: 'failed', reason: 'deadline', silent: true } : { kind: 'page', bytes: 1, value: { rows: [row('app-1', 'app', newest), ...[2, 3, 4, 5, 6].map((id) => row(id, 'telegram', 1_799_999_000_000 - id)), row(1, 'telegram', newest)] } }; },
      page: async (machineId, topicId) => { asked.push(topicId); copies.put(machineId, topicId, { topicId }); return { kind: 'page', value: null, bytes: 1 }; },
    });
    const minutes = async (n: number) => { asked.length = 0; for (let i = 0; i < n; i++) await ahead.tick(); return [...asked]; };
    expect(await minutes(1)).toEqual(['list', 1, 2, 3, 4]);
    expect(await minutes(4)).toEqual([5, 6]);
    expect(await minutes(5)).toEqual(['list']);
    now += 300_000; newest = now;
    expect(await minutes(5)).toEqual(['list', 1]);
    silentNow = true;
    expect(await minutes(5)).toEqual(['list']);
    // The register cannot be read just now: nothing is thrown away. The machine left: all of it goes.
    members = null;
    await minutes(5);
    expect(copies.machines()).toEqual(['m_two']);
    members = ['m_here'];
    await minutes(5);
    expect(files()).toEqual([]);
  });
});
