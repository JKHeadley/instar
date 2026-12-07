/**
 * Project Momentum S11 §5, F2b: the `purposeReplyOf` reply link (src/core/PurposeReplyLink.ts).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PurposeReplyLinkTracker, wirePurposeReplyLink, UNINSTRUMENTED_REPLY_PATHS, INSTRUMENTED_REPLY_PATHS } from '../../src/core/PurposeReplyLink.js';
import { momentumDegradationReporter } from '../../src/core/momentumDegradationReporter.js';

let dir: string;
let gate = true;
let logs: string[] = [];
let t = 1_000;
const mk = () => new PurposeReplyLinkTracker({ stateDir: dir, gateOpen: () => gate, log: (m) => logs.push(m), now: () => t, mintRequestId: () => `req-${t}` });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-reply-'));
  gate = true; logs = []; t = 1_000;
});

describe('PurposeReplyLinkTracker', () => {
  it('S11 case 36 (link half): a reply outside any delivered turn carries no purposeReplyOf', () => {
    const tr = mk();
    expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply' })).toBeNull();
    tr.delivered({ sessionName: 'proj', messageId: '501', conversationKey: 'telegram:42', fromOwner: false });
    tr.turnEnded('proj');
    // The 12 replies sent after the turn closed, with no new delivery: none is linked, whatever their timing.
    for (let i = 0; i < 12; i++) expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply' })).toBeNull();
  });

  it('S11 case 36: an owner message in a project conversation gets a request id at intake, and the only reply in that turn links to it', () => {
    const tr = mk();
    tr.delivered({ sessionName: 'proj', messageId: '777', conversationKey: 'telegram:42', fromOwner: true });
    expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply' })).toBe('777');
    expect(tr.requestIdFor('proj', '777')).toBe('req-1000');
  });

  it('a request id minted by the Chief of Staff or Momentum request path is kept as given', () => {
    const tr = mk();
    tr.delivered({ sessionName: 'proj', messageId: 'm-cos-1', conversationKey: null, fromOwner: false, requestId: 'cos-req-9' });
    expect(tr.requestIdFor('proj', 'm-cos-1')).toBe('cos-req-9');
    tr.delivered({ sessionName: 'proj', messageId: 'm-peer', conversationKey: null, fromOwner: false });
    expect(tr.requestIdFor('proj', 'm-peer')).toBeNull();
  });

  it('S11 case 105 (link half): "What are you working on?" is the only delivered message, so the reply is stamped with its id (the link alone is not a request)', () => {
    const tr = mk();
    tr.delivered({ sessionName: 'proj', messageId: '9001', conversationKey: 'telegram:42', fromOwner: true });
    expect(tr.stampFor({ sessionName: 'proj', path: 'app-reply' })).toBe('9001');
  });

  it('S11 case 106: several messages in one turn: nothing on its own; a verified caller candidate is stamped; others are dropped and logged; no send refused', () => {
    const tr = mk();
    tr.delivered({ sessionName: 'proj', messageId: 'old', conversationKey: 'telegram:42', fromOwner: false });
    tr.turnEnded('proj'); // the parent's last turn-end capture
    tr.delivered({ sessionName: 'proj', messageId: 'a', conversationKey: 'telegram:42', fromOwner: false });
    tr.delivered({ sessionName: 'proj', messageId: 'b', conversationKey: 'telegram:42', fromOwner: false });
    expect(tr.stampFor({ sessionName: 'proj', path: 'messages-send' })).toBeNull();
    expect(tr.stampFor({ sessionName: 'proj', path: 'messages-send', candidate: 'b' })).toBe('b');
    expect(tr.stampFor({ sessionName: 'proj', path: 'messages-send', candidate: 'old' })).toBeNull(); // delivered before the capture
    expect(tr.stampFor({ sessionName: 'proj', path: 'messages-send', candidate: 'never' })).toBeNull();
    expect(logs.filter((l) => l.includes('dropped')).length).toBe(2);
  });

  it('S11 case 95 (tracker half): a candidate never delivered to this session gives no link even when exactly one was delivered', () => {
    const tr = mk();
    tr.delivered({ sessionName: 'proj', messageId: 'req-1', conversationKey: 'telegram:42', fromOwner: false });
    tr.delivered({ sessionName: 'other', messageId: 'theirs', conversationKey: 'telegram:43', fromOwner: false });
    expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply', candidate: 'theirs' })).toBeNull();
    expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply' })).toBe('req-1');
    expect(logs.some((l) => l.includes('theirs'))).toBe(true);
  });

  it('S11 case 125: with the gate closed nothing is recorded, read or stamped', () => {
    gate = false;
    const tr = mk();
    tr.delivered({ sessionName: 'proj', messageId: '1', conversationKey: 'telegram:42', fromOwner: true });
    let read = false;
    const candidate = { toString() { read = true; return '1'; } };
    expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply', candidate })).toBeNull();
    expect(read).toBe(false);
    gate = true;
    expect(tr.currentTurn('proj')).toEqual([]); // nothing recorded while closed
  });

  it('S11 case 125: a gate that throws is closed, and stampFor never throws', () => {
    const tr = new PurposeReplyLinkTracker({ stateDir: dir, gateOpen: () => { throw new Error('pool unreadable'); } });
    expect(() => tr.delivered({ sessionName: 'p', messageId: '1', conversationKey: null, fromOwner: false })).not.toThrow();
    expect(tr.stampFor({ sessionName: 'p', path: 'app-reply' })).toBeNull();
  });

  it('keeps a failed reply stamp unlinked and reports only a closed error class', () => {
    const failure = Object.assign(new Error('provider timeout with private message'), {
      cause: new Error('private cause'),
      code: 'EDEMO_LABEL',
      signal: 'SIGDEMO',
    });
    const report = vi.spyOn(momentumDegradationReporter, 'report').mockReturnValue(true);
    try {
      const tr = mk();
      tr.delivered({ sessionName: 'proj', messageId: '777', conversationKey: 'telegram:42', fromOwner: true });
      const candidate = { toString(): never { throw failure; } };
      expect(tr.stampFor({ sessionName: 'proj', path: 'app-reply', candidate })).toBeNull();
      expect(report).toHaveBeenCalledWith(expect.objectContaining({
        feature: 'ProjectMomentum.purposeReplyLink.stamp',
        fallback: 'Send the reply with no link',
        reason: 'timeout',
      }), 'app-reply');
      expect(JSON.stringify(report.mock.calls)).not.toMatch(/private message|private cause|EDEMO_LABEL|SIGDEMO/);
    } finally {
      report.mockRestore();
    }
  });

  it('keeps the unlinked fallback when failure inspection itself throws', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    const failure = Object.assign(new Error('Command failed: private command'), { stderr: proxy });
    const report = vi.spyOn(momentumDegradationReporter, 'report').mockReturnValue(true);
    try {
      const tr = mk();
      tr.delivered({ sessionName: 'proj', messageId: '777', conversationKey: 'telegram:42', fromOwner: true });
      const candidate = { toString(): never { throw failure; } };
      expect(tr.stampFor({ sessionName: 'proj', path: 'app-reply', candidate })).toBeNull();
      expect(report).toHaveBeenCalledWith(expect.objectContaining({
        feature: 'ProjectMomentum.purposeReplyLink.stamp',
        fallback: 'Send the reply with no link',
        reason: 'other',
      }), 'app-reply');
    } finally {
      report.mockRestore();
    }
  });

  it('S11 case 126: a turn-end capture between two deliveries leaves only the second in the current turn; no capture yet counts from session start', () => {
    const tr = mk();
    tr.delivered({ sessionName: 's', messageId: 'first', conversationKey: 'telegram:1', fromOwner: false });
    expect(tr.stampFor({ sessionName: 's', path: 'telegram-reply' })).toBe('first'); // no capture yet: turn from the start
    tr.turnEnded('s');
    tr.delivered({ sessionName: 's', messageId: 'second', conversationKey: 'telegram:1', fromOwner: false });
    expect(tr.stampFor({ sessionName: 's', path: 'telegram-reply' })).toBe('second');
  });

  it('the current turn survives a restart (durable turns file)', () => {
    const tr = mk();
    tr.delivered({ sessionName: 's', messageId: 'x1', conversationKey: 'telegram:1', fromOwner: false });
    const again = mk();
    expect(again.stampFor({ sessionName: 's', path: 'telegram-reply' })).toBe('x1');
  });

  it('a re-delivery of the same message id is one delivery', () => {
    const tr = mk();
    tr.delivered({ sessionName: 's', messageId: 'x1', conversationKey: 'telegram:1', fromOwner: false });
    tr.delivered({ sessionName: 's', messageId: 'x1', conversationKey: 'telegram:1', fromOwner: false });
    expect(tr.stampFor({ sessionName: 's', path: 'telegram-reply' })).toBe('x1');
  });

  it('attach stores the stamp keyed by the outgoing message id, with the linked request id', () => {
    const tr = mk();
    tr.delivered({ sessionName: 's', messageId: '77', conversationKey: 'telegram:5', fromOwner: true });
    tr.attach({ path: 'telegram-reply', conversationKey: 'telegram:5', outgoingMessageId: '78', sessionName: 's', purposeReplyOf: '77' });
    const rows = tr.stamps({ conversationKey: 'telegram:5' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ outgoingMessageId: '78', purposeReplyOf: '77', requestId: 'req-1000', path: 'telegram-reply' });
  });

  it('names Threadline as the one uninstrumented path, apart from the three instrumented ones', () => {
    expect(UNINSTRUMENTED_REPLY_PATHS).toEqual(['threadline']);
    expect([...INSTRUMENTED_REPLY_PATHS]).toEqual(['telegram-reply', 'app-reply', 'messages-send']);
  });
});

describe('wirePurposeReplyLink', () => {
  it('records Telegram deliveries from the session manager event and starts a new turn on the Stop hook', () => {
    const tr = mk();
    const ev = new EventEmitter();
    let stopCb: ((tmux: string) => void) | null = null;
    wirePurposeReplyLink({ tracker: tr, sessionEvents: ev as never, isOwnerTelegramUser: (u) => u === 42, subscribeTurnEnd: (cb) => { stopCb = cb; } });
    ev.emit('telegramMessageDelivered', { tmuxSession: 'proj', topicId: 9, messageId: 123, telegramUserId: 42 });
    expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply' })).toBe('123');
    expect(tr.requestIdFor('proj', '123')).toBe('req-1000');
    stopCb!('proj');
    expect(tr.stampFor({ sessionName: 'proj', path: 'telegram-reply' })).toBeNull();
  });
});
