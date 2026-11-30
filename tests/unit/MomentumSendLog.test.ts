/**
 * Project Momentum S10: the independent send log (docs/specs/project-momentum-s10-continuation.md §4.1, GPT r4-5), C22.
 *
 * - attributeSends: each automated send is attributed to a turn from independently observed turn boundaries;
 * - prefixWithoutSend: the transcript prefix audit;
 * - MomentumSendLog: the funnel observer, which writes rows only for project sessions;
 * - tmuxLiteralSend's observation seam: withLiteralSendSource tags, the 'unreserved' default, and a throwing observer
 *   never affecting a send.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attributeSends, prefixWithoutSend, isAutomatedText, MomentumSendLog, type SendRow, type TurnBoundary } from '../../src/core/MomentumSendLog.js';
import { withLiteralSendSource, observeLiteralSends, noteLiteralSend, currentLiteralSendSource, type LiteralSendEvent } from '../../src/core/tmuxLiteralSend.js';

const T0 = Date.parse('2026-11-29T18:00:00.000Z');
const SESSION = 'echo-project-momentum';
const send = (sendId: string, at: number, kind: SendRow['kind'] = 'automated'): SendRow => ({ sendId, session: SESSION, source: kind === 'automated' ? 'reserved' : 'unreserved', kind, head: '[momentum-wake a1b2c3d4]', at });
const open = (at: number): TurnBoundary => ({ session: SESSION, kind: 'open', at });
const end = (at: number): TurnBoundary => ({ session: SESSION, kind: 'end', at });

const unregister: Array<() => void> = [];
afterEach(() => { while (unregister.length) unregister.pop()!(); });

describe('C22: send attribution', () => {
  it('C22: sends at t1 and t2 followed by one observed turn are one double-send', () => {
    const r = attributeSends([send('s1', T0 + 1_000), send('s2', T0 + 2_000)], [open(T0 + 3_000), end(T0 + 60_000)]);
    expect(r.perTurn).toEqual([{ openedAt: T0 + 3_000, sendIds: ['s1', 's2'] }]);
    expect(r.doubleSends).toBe(1);
    expect(r.unattributed).toEqual([]);
  });

  it('C22: sends in two separate observed turns are no double-send', () => {
    const r = attributeSends([send('s1', T0 + 1_000), send('s2', T0 + 70_000)], [open(T0 + 2_000), end(T0 + 60_000), open(T0 + 71_000), end(T0 + 90_000)]);
    expect(r.perTurn.map((t) => t.sendIds)).toEqual([['s1'], ['s2']]);
    expect(r.doubleSends).toBe(0);
  });

  it('C22: a send with no later boundary is unattributed-send, never folded into either count', () => {
    const r = attributeSends([send('s1', T0 + 1_000), send('s2', T0 + 100_000)], [open(T0 + 2_000), end(T0 + 60_000)]);
    expect(r.unattributed).toEqual(['s2']);
    expect(r.doubleSends).toBe(0);
    // A send whose next boundary is a turn end (it landed in no turn we saw) is unattributed too.
    const r2 = attributeSends([send('s3', T0 + 10_000)], [open(T0 + 1_000), end(T0 + 20_000), open(T0 + 30_000)]);
    expect(r2.unattributed).toEqual(['s3']);
    // A send inside a capture gap is unattributed.
    const r3 = attributeSends([send('s4', T0 + 1_000)], [open(T0 + 2_000)], new Map(), [{ from: T0, to: T0 + 1_500 }]);
    expect(r3.unattributed).toEqual(['s4']);
  });

  it('C22: a send matched to a queued_command record belongs to the turn already running', () => {
    const boundaries = [open(T0 + 1_000), end(T0 + 60_000), open(T0 + 61_000), end(T0 + 90_000)];
    const sends = [send('owner-opened', T0 + 500, 'other'), send('queued', T0 + 30_000)];
    const r = attributeSends(sends, boundaries, new Map([['queued', T0 + 1_000]]));
    expect(r.perTurn).toEqual([{ openedAt: T0 + 1_000, sendIds: ['owner-opened', 'queued'] }]);
    expect(r.doubleSends).toBe(1); // an unreserved send sharing a turn with an automated one counts (Known gap 5)
    // Without the queued match, the same send lands in no turn opened before the next turn end: unattributed.
    const plain = attributeSends(sends, boundaries);
    expect(plain.perTurn.map((t) => t.sendIds)).toEqual([['owner-opened']]);
    expect(plain.unattributed).toEqual(['queued']);
  });

  it('C22: inbound (person) sends are never attributed; two non-automated sends in one turn are no double-send', () => {
    const r = attributeSends([send('p1', T0 + 1_000, 'inbound'), send('o1', T0 + 1_100, 'other'), send('o2', T0 + 1_200, 'other')], [open(T0 + 2_000)]);
    expect(r.perTurn).toEqual([{ openedAt: T0 + 2_000, sendIds: ['o1', 'o2'] }]);
    expect(r.doubleSends).toBe(0);
    expect(r.unattributed).toEqual([]);
  });

  it('C22: a transcript prefix with no send row is prefix-without-send', () => {
    const sends = [send('s1', T0 + 1_000)];
    const records = [
      { at: T0 + 2_000, text: '[momentum-wake a1b2c3d4] continue' }, // matched by s1
      { at: T0 + 20 * 60_000, text: '[chief-of-staff automated — not operator words; key telegram:1:7:42] go' }, // too late for s1
      { at: T0 + 500, text: 'idle with open work' }, // before any send
      { at: T0 + 3_000, text: 'a plain owner message' }, // not automated
    ];
    expect(prefixWithoutSend(records, sends)).toBe(2);
    expect(prefixWithoutSend(records, [])).toBe(3);
    expect(prefixWithoutSend(records, [send('s9', T0 + 1_000, 'other')])).toBe(3); // only automated rows match
    expect(isAutomatedText('[project-momentum automated] x')).toBe(true);
    expect(isAutomatedText('hello')).toBe(false);
  });
});

describe('C22: the send log at the literal-send funnel', () => {
  it('C22: the observer writes one row per send, only for project sessions, with the source tag', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-sends-'));
    const log = new MomentumSendLog(dir, (s) => s.startsWith('echo-project'));
    unregister.push(observeLiteralSends(log.observe));
    withLiteralSendSource({ source: 'reserved', deliveryId: 'a1b2c3d4e5f60718' }, () => noteLiteralSend(SESSION, '[Project Momentum] continue [momentum-wake a1b2c3d4e5f60718]'));
    withLiteralSendSource({ source: 'unreserved', kind: 'inbound', messageId: 'tg-1', fromUserId: 42 }, () => noteLiteralSend(SESSION, 'a message from the owner'));
    noteLiteralSend(SESSION, 'idle with open work: please continue'); // untagged, automated text
    noteLiteralSend(SESSION, 'some other text'); // untagged, not automated
    noteLiteralSend('someone-else', '[momentum-wake a1b2c3d4e5f60718]'); // not a project session
    const rows = log.rows(SESSION, 0);
    expect(rows.map((r) => [r.source, r.kind, r.deliveryId ?? null, r.messageId ?? null])).toEqual([
      ['reserved', 'automated', 'a1b2c3d4e5f60718', null],
      ['unreserved', 'inbound', null, 'tg-1'],
      ['unreserved', 'automated', null, null],
      ['unreserved', 'other', null, null],
    ]);
    expect(rows[1].fromUserId).toBe(42);
    expect(log.rows(null, 0)).toHaveLength(4);
    expect(log.rows('someone-else', 0)).toEqual([]);
    expect(new Set(rows.map((r) => r.sendId)).size).toBe(4);
    expect(rows.every((r) => r.head.length <= 200)).toBe(true);
  });

  it('C22: the head is bounded, a torn row is skipped, and compact keeps one week', () => {
    let now = T0;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-sends-'));
    const log = new MomentumSendLog(dir, () => true, () => now);
    log.observe({ target: SESSION, text: 'x'.repeat(5_000), tag: { source: 'unreserved' }, at: T0 - 8 * 24 * 3_600_000 });
    log.observe({ target: SESSION, text: '[momentum-wake a1b2c3d4]', tag: { source: 'reserved' }, at: T0 });
    fs.appendFileSync(path.join(dir, 'project-momentum', 'sends', 'sends.jsonl'), '{torn\n');
    expect(log.rows(SESSION, 0).map((r) => r.head.length)).toEqual([200, 24]);
    expect(log.rows(SESSION, T0).map((r) => r.at)).toEqual([T0]); // sinceMs bound
    log.compact();
    expect(log.rows(null, 0).map((r) => r.at)).toEqual([T0]);
    now = T0 + 8 * 24 * 3_600_000;
    log.compact();
    expect(log.rows(null, 0)).toEqual([]);
  });

  it('C22: a log that cannot be appended never throws out of the observer', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-sends-'));
    const log = new MomentumSendLog(dir, () => { throw new Error('session registry unreadable'); });
    expect(() => log.observe({ target: SESSION, text: 'x', tag: { source: 'unreserved' }, at: T0 })).not.toThrow();
  });
});

describe('C22: tmuxLiteralSend observation seam', () => {
  it('C22: withLiteralSendSource sets the tag an observer sees, across an await; no tag reads unreserved', async () => {
    const seen: LiteralSendEvent[] = [];
    unregister.push(observeLiteralSends((e) => seen.push(e)));
    expect(currentLiteralSendSource()).toBeNull();
    await withLiteralSendSource({ source: 'reserved', deliveryId: 'w1' }, async () => {
      expect(currentLiteralSendSource()).toEqual({ source: 'reserved', deliveryId: 'w1' });
      await Promise.resolve();
      noteLiteralSend('=s:', 'after an await');
    });
    noteLiteralSend('=s:', 'untagged');
    noteLiteralSend('=s:', ''); // nothing to send, nothing reported
    expect(seen.map((e) => [e.target, e.text, e.tag])).toEqual([
      ['=s:', 'after an await', { source: 'reserved', deliveryId: 'w1' }],
      ['=s:', 'untagged', { source: 'unreserved' }],
    ]);
    expect(typeof seen[0].at).toBe('number');
    expect(withLiteralSendSource({ source: 'unreserved' }, () => 7)).toBe(7);
  });

  it('C22: a throwing observer never throws out of noteLiteralSend, and the others still see the send; unregister stops delivery', () => {
    const seen: string[] = [];
    unregister.push(observeLiteralSends(() => { throw new Error('observer bug'); }));
    const off = observeLiteralSends((e) => seen.push(e.text));
    expect(() => noteLiteralSend('=s:', 'hello')).not.toThrow();
    expect(seen).toEqual(['hello']);
    off();
    noteLiteralSend('=s:', 'again');
    expect(seen).toEqual(['hello']);
  });
});
