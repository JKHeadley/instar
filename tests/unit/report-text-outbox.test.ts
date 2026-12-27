/**
 * The sender's side of approved report texts: only the approved words leave, only for the one collector, and a
 * withdrawal stops every further try first. Every report here is invented; "the relay" is a list.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Outbox = InstanceType<typeof import('../../src/threadline/ReportTextOutbox.js').ReportTextOutbox>;
const HOUR = 3_600_000, DAY = 24 * HOUR;
const COLLECTOR = 'ab'.repeat(32), STRANGER = 'cd'.repeat(32);
const ID = 'fb-0a1b2c3d-4e5';
const USE = 'People read it. An AI does not.';

describe('approved report texts: the sending side', () => {
  let dir: string; let now: number; let sent: Array<[string, string, Record<string, unknown>]>;
  let stored: Record<string, { title: string; description: string; type: string }>;
  let on: boolean; let collector: string | null; let down: boolean;
  let outbox: Outbox; let open: () => Outbox;
  const file = () => path.join(outbox.dir, `${ID}.json`);
  const yes = (id = ID) => { const p = outbox.preview(id, USE, false); if (typeof p === 'string') throw new Error(p); return { reportId: id, use: USE, aiMayRead: false, digest: p.digest }; };
  const state = () => { const r = outbox.list().find((x) => x.reportId === ID); return r?.state ?? null; };
  const later = (ms: number) => { now += ms; outbox.tick(); };
  const answer = (over: Record<string, unknown>, from = COLLECTOR) => outbox.receipt(from, { reportId: ID, digest: sent[0][2].digest, state: 'kept', ...over });

  beforeEach(async () => {
    const { ReportTextOutbox } = await import('../../src/threadline/ReportTextOutbox.js');
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-texts-out-')); now = Date.parse('2030-01-01T10:00:00.000Z');
    sent = []; on = true; collector = COLLECTOR; down = false;
    stored = { [ID]: { title: 'An invented title', description: 'An invented wish for a greener button.', type: 'feature' } };
    open = () => {
      const o = new ReportTextOutbox({ stateDir: dir, report: (id) => stored[id] ?? null, maySend: () => on, receiver: () => collector, version: '9.9.9', now: () => now });
      o.connect((key, op, body) => { if (down) throw new Error('Not connected'); sent.push([key, op, body]); });
      return o;
    };
    outbox = open();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/report-text-outbox.test.ts' }); });

  it('sends nothing without an approval, and with one exactly the approved words to the one collector', () => {
    outbox.tick();
    expect([sent, outbox.list()]).toEqual([[], []]);
    expect(outbox.approve(yes())).toMatchObject({ state: 'sending' });
    const { digest } = sent[0][2];
    expect(sent).toEqual([[COLLECTOR, 'report-text', { reportId: ID, digest, title: 'An invented title', text: 'An invented wish for a greener button.', use: USE, aiMayRead: false, expiresAt: new Date(now + 7 * DAY).toISOString(), type: 'feature', instarVersion: '9.9.9' }]]);
    expect(fs.readFileSync(file(), 'utf8')).not.toMatch(/greener|invented/i);
    expect([fs.statSync(outbox.dir).mode & 0o777, fs.statSync(file()).mode & 0o777]).toEqual([0o700, 0o600]);
    answer({});
    expect(state()).toBe('kept');
    later(6 * HOUR);
    expect(sent).toHaveLength(1);
  });

  it('never offers a report that holds a credential, wherever it stands', () => {
    const key = ['ghp', 'EXAMPLE0'.repeat(5)].join('_'); // Put together here: no real key, and none in this file.
    const ok = yes();
    for (const place of ['title', 'description'] as const) {
      const before = stored[ID][place];
      stored[ID][place] = `${before} ${key}`;
      expect(outbox.preview(ID, USE, false)).toBe('holds-a-credential');
      expect(outbox.approve(ok)).toBe('holds-a-credential');
      stored[ID][place] = before;
    }
    expect([sent, outbox.list()]).toEqual([[], []]);
  });

  it('refuses an approval that does not fit: other words, no collector, too long, unknown, a second one', () => {
    const ok = yes();
    expect(outbox.approve({ ...ok, use: 'An AI reads it.' })).toBe('other-text');
    expect(outbox.approve({ ...ok, aiMayRead: true })).toBe('other-text');
    expect(() => outbox.preview(ID, ' ', false)).toThrow('used for');
    collector = null;
    expect(outbox.approve(ok)).toBe('no-receiver');
    collector = COLLECTOR;
    expect(outbox.approve({ ...ok, reportId: 'fb-ffffffff-fff' })).toBe('unknown-report');
    expect(outbox.approve({ ...ok, reportId: '../x' })).toBe('unknown-report');
    stored[ID].description = '\u{1F331}'.repeat(5_000).slice(0, 10_000);
    expect(outbox.preview(ID, USE, false)).not.toBe('too-long');
    stored[ID].description = '\u0001'.repeat(10_000);
    expect(outbox.preview(ID, USE, false)).toBe('too-long');
    stored[ID].description = 'x'.repeat(10_001);
    expect(outbox.preview(ID, USE, false)).toBe('too-long');
    stored[ID].description = 'An invented wish for a greener button.';
    expect([sent, outbox.list()]).toEqual([[], []]);
    outbox.approve(ok);
    expect(outbox.approve(ok)).toBe('already-approved');
  });

  it('tries again every six hours, also after a restart, and stops after seven days without a receipt', () => {
    outbox.approve(yes());
    later(6 * HOUR - 1); expect(sent).toHaveLength(1);
    outbox = open(); later(1); expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    now += 7 * DAY; later(0);
    expect([sent.length, state()]).toEqual([2, 'unconfirmed']);
    answer({}); // It came after all.
    expect(state()).toBe('kept');
  });

  it('looks at everything again before each try: changed words, the switch, another collector', () => {
    outbox.approve(yes());
    on = false; later(6 * HOUR); expect(sent).toHaveLength(1);
    on = true; collector = STRANGER; later(0); expect(sent).toHaveLength(1);
    collector = null; later(0); expect(sent).toHaveLength(1);
    collector = COLLECTOR; later(0); expect(sent).toHaveLength(2);
    const words = stored[ID];
    stored = {}; later(6 * HOUR); // Not readable for a moment: no offer, and no end.
    expect([sent.length, state()]).toEqual([2, 'sending']);
    stored = { [ID]: words }; later(0); expect(sent).toHaveLength(3);
    words.description += ' And one more.';
    later(6 * HOUR);
    expect([sent.length, state()]).toEqual([3, 'stopped']);
    answer({}); // An offer from before had arrived.
    expect(state()).toBe('kept');
  });

  it('a try that did not leave is not counted: the next look tries again', () => {
    down = true;
    expect(outbox.approve(yes())).toMatchObject({ state: 'sending' });
    expect(sent).toEqual([]);
    down = false; later(30 * 60_000);
    expect(sent).toHaveLength(1);
  });

  it('taking back stops the offers first, goes out with the switch off, and is repeated until it is confirmed', () => {
    outbox.approve(yes());
    on = false; down = true;
    expect(outbox.withdraw(ID)).toMatchObject({ state: 'withdrawing' });
    down = false; outbox = open(); outbox.tick(); // The switch is still off.
    const back = [COLLECTOR, 'report-text-withdraw', { reportId: ID, digest: sent[0][2].digest }];
    expect(sent.slice(1)).toEqual([back]);
    answer({}); // A late "kept" does not end it, and neither does the late answer to an offer from before.
    answer({ state: 'refused', reason: 'too-many' }); answer({ state: 'refused', reason: 'expired' });
    on = true; later(6 * HOUR); // The words are unchanged and sending is on: still only the withdrawal goes out.
    expect(sent.slice(1)).toEqual([back, back]);
    answer({ state: 'withdrawn' });
    later(6 * HOUR);
    expect([sent.length, state()]).toEqual([3, 'withdrawn']);
    expect(outbox.withdraw('fb-ffffffff-fff')).toBeNull();
  });

  it('a disk that takes only a part: the record stays whole, nothing more is offered, and the next look goes on', () => {
    outbox.approve(yes());
    const whole = fs.readFileSync(file(), 'utf8');
    const real = fs.writeSync as (...a: unknown[]) => number;
    const short = vi.spyOn(fs, 'writeSync').mockImplementation(((fd: number, data: string | Uint8Array) => real(fd, data.slice(0, 40))) as typeof fs.writeSync);
    later(6 * HOUR); // Offered again; only the time of this try is not noted.
    expect([sent.length, fs.readFileSync(file(), 'utf8')]).toEqual([2, whole]);
    expect(() => outbox.withdraw(ID)).toThrow('not written completely');
    expect(fs.readFileSync(file(), 'utf8')).toBe(whole);
    later(6 * HOUR);
    expect(sent).toHaveLength(2);
    short.mockRestore();
    later(0);
    expect([state(), sent.at(-1)![1], sent.length]).toEqual(['withdrawing', 'report-text-withdraw', 3]);
  });

  it('a folder that cannot be read stops nothing else', () => {
    outbox.approve(yes());
    vi.spyOn(fs, 'readdirSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    expect(() => outbox.tick()).not.toThrow();
  });

  it('only a receipt of the collector for this very approval counts; "too many" is asked again', () => {
    outbox.approve(yes());
    answer({}, STRANGER); answer({ digest: '0'.repeat(64) }); answer({ reportId: 'fb-ffffffff-fff' }); answer({ state: 'withdrawn' }); answer({ state: 'refused', reason: 'too-many' });
    expect(state()).toBe('sending');
    later(6 * HOUR);
    expect(sent).toHaveLength(2);
    answer({ state: 'refused', reason: 'expired' });
    expect(outbox.list()).toMatchObject([{ state: 'refused', reason: 'expired' }]);
  });

  it('a damaged record sends nothing and does not hold the others; every record ends when nothing can be left there', () => {
    const other = 'fb-0a1b2c3d-4e6';
    stored[other] = { title: 'Another invented title', description: 'Another invented wish.', type: 'bug' };
    outbox.approve(yes()); outbox.approve(yes(other));
    fs.writeFileSync(file(), '{');
    later(6 * HOUR);
    expect(sent.map((s) => s[2].reportId)).toEqual([ID, other, other]);
    expect(state()).toBe('unreadable');
    expect(() => outbox.withdraw(ID)).toThrow('cannot be read');
    outbox.withdraw(other);
    later(98 * DAY);
    expect(outbox.list().map((r) => r.reportId)).toEqual([ID]);
  });
});
