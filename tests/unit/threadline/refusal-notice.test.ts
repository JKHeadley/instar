/**
 * The signed refusal notice: what counts as proven, what is recorded, and what is shown.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { A2ADeliveryTracker, RETENTION_MS } from '../../../src/threadline/A2ADeliveryTracker.js';
import { computeFingerprint } from '../../../src/threadline/client/MessageEncryptor.js';
import {
  buildRefusalNotice, readRefusalNotice, unpairedPlaintextNote, wireRefusalNotices, REFUSED_COPY_NOTE, REFUSED_NOTE, UNPAIRED_PLAINTEXT_NOTE,
} from '../../../src/threadline/refusalNotice.js';
import { generateIdentityKeyPair, sign } from '../../../src/threadline/ThreadlineCrypto.js';
import { createUnreadableLog } from '../../../src/threadline/unreadableMessages.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const agent = () => { const k = generateIdentityKeyPair(); return { key: k, fp: computeFingerprint(k.publicKey) }; };
const peer = agent();
const me = agent();
const other = agent();
const expected = { envelopeFrom: peer.fp, self: me.fp, pinnedKey: peer.key.publicKey };
const notice = (id = 'ours-1') => buildRefusalNotice(peer.key.privateKey, { from: peer.fp, to: me.fp, refusedMessageId: id, text: 'I did not deliver it.' });

const open: A2ADeliveryTracker[] = [];
const memory = () => { const t = A2ADeliveryTracker.openMemory(); open.push(t); return t; };
afterEach(() => { for (const t of open.splice(0)) t.close(); });

describe('what counts as a proven refusal', () => {
  it('our own form is read back', () => {
    expect(readRefusalNotice(notice(), expected)).toEqual({ refusedMessageId: 'ours-1', reason: 'encryption-required' });
  });

  it('the signed bytes are the seven values in the agreed order, joined by one line break, nothing behind them', () => {
    const v = { type: 'delivery-refused', version: 1, from: peer.fp, to: me.fp, refusedMessageId: 'ours-1', reason: 'invented words of the peer', sentAt: '2027-01-01T12:00:00.000Z' };
    const bytes = Buffer.from(`delivery-refused\n1\n${peer.fp}\n${me.fp}\nours-1\ninvented words of the peer\n2027-01-01T12:00:00.000Z`);
    const body = { ...v, noticeSignature: sign(peer.key.privateKey, bytes).toString('base64'), text: 'Automatic notice.', signature: 'covers only the text' };
    // The peer's own words are never passed on.
    expect(readRefusalNotice(body, expected)).toEqual({ refusedMessageId: 'ours-1', reason: 'other' });
  });

  it.each([
    ['type', 'chat'], ['version', 2], ['version', '1'], ['from', other.fp], ['to', other.fp], ['refusedMessageId', 'ours-2'],
    ['reason', 'other words'], ['sentAt', '2027-01-01T12:00:00.000Z'], ['noticeSignature', 'AAAA'], ['noticeSignature', undefined],
  ])('a changed %s (%s) proves nothing', (field, value) => {
    expect(readRefusalNotice({ ...notice(), [field]: value }, expected)).toBeNull();
  });

  it.each([
    ['no pinned key', { pinnedKey: null }], ['the key of somebody else', { pinnedKey: other.key.publicKey }],
    ['another sender on the envelope', { envelopeFrom: other.fp }], ['addressed to somebody else', { self: other.fp }], ['our own address is unknown', { self: '' }],
  ])('%s proves nothing', (_what, over) => {
    expect(readRefusalNotice(notice(), { ...expected, ...over })).toBeNull();
  });

  it.each([
    ['a line break in the id', { refusedMessageId: 'ours\n1' }], ['a line break in the reason', { reason: 'a\rb' }],
    ['a time that is none', { sentAt: 'yesterday' }], ['a value that is no text', { reason: 7 }], ['a huge value', { reason: 'x'.repeat(5000) }],
  ])('correctly signed but with %s: nothing', (_what, over) => {
    const b = { ...notice(), ...over } as Record<string, unknown>;
    const bytes = Buffer.from([b.type, '1', b.from, b.to, b.refusedMessageId, b.reason, b.sentAt].join('\n'));
    expect(readRefusalNotice({ ...b, noticeSignature: sign(peer.key.privateKey, bytes).toString('base64') }, expected)).toBeNull();
  });

  it.each([null, undefined, 'text', 7, [], {}])('%s is no notice', (body) => { expect(readRefusalNotice(body, expected)).toBeNull(); });
});

describe('what the sender sees', () => {
  const sent = (t: A2ADeliveryTracker, id = 'ours-1') => t.recordSent({ messageId: id, peerFp: peer.fp, threadId: 'th', transport: 'relay' });

  it('a refused message is shown on its thread; attempts, state and repeats stay as they were', () => {
    const t = memory();
    sent(t);
    const before = t.get('ours-1');
    expect(t.receiptsForThread('th')).toEqual([]);
    expect(t.recordPeerRefusal(peer.fp, 'ours-1', 'encryption-required', '2027-01-01T12:00:00.000Z')).toBe(true);
    expect(t.peerRefusal('ours-1')).toEqual({ note: REFUSED_NOTE, attempts: [{ messageId: 'ours-1', reason: 'encryption-required', at: '2027-01-01T12:00:00.000Z' }] });
    expect(t.receiptsForThread('th').map((e) => e.messageId)).toEqual(['ours-1']);
    expect(t.get('ours-1')).toEqual(before);
    // The same notice again: nothing new, and the time stays.
    expect(t.recordPeerRefusal(peer.fp, 'ours-1', 'other', '2027-01-02T12:00:00.000Z')).toBe(false);
    expect(t.peerRefusal('ours-1')!.attempts).toEqual([{ messageId: 'ours-1', reason: 'encryption-required', at: '2027-01-01T12:00:00.000Z' }]);
  });

  it('an unknown id and a message to another peer record nothing', () => {
    const t = memory();
    sent(t);
    expect(t.recordPeerRefusal(peer.fp, 'never-sent', 'other')).toBe(false);
    expect(t.recordPeerRefusal(other.fp, 'ours-1', 'other')).toBe(false);
    expect(t.peerRefusal('ours-1')).toBeNull();
  });

  it.each([
    ['read', (t: A2ADeliveryTracker) => t.recordRead('ours-1', 'done')],
    ['held by the other server', (t: A2ADeliveryTracker) => t.recordHeld('ours-1', 'waiting', 'busy')],
    ['answered', (t: A2ADeliveryTracker) => t.recordAck('ours-1')],
  ])('a refused copy never stands over a message that was %s', (_what, arrives) => {
    const t = memory();
    sent(t);
    expect(t.recordRedeliveryCopy('ours-1', 'copy-1', peer.fp, 'th')).toBe(true);
    expect(t.recordPeerRefusal(peer.fp, 'copy-1', 'encryption-required')).toBe(true);
    expect(t.peerRefusal('ours-1')).toMatchObject({ note: REFUSED_NOTE, attempts: [{ messageId: 'copy-1' }] });
    arrives(t);
    expect(t.peerRefusal('ours-1')).toMatchObject({ note: REFUSED_COPY_NOTE, attempts: [{ messageId: 'copy-1' }] });
  });

  it.each([['the same peer', peer.fp, 'copy-1'], ['another peer', other.fp, null]] as const)('an id used for a copy first and for a message of its own to %s later: never shown on the copied message', (_who, to, shown) => {
    const t = memory();
    sent(t);
    expect(t.recordRedeliveryCopy('ours-1', 'copy-1', peer.fp, 'th')).toBe(true);
    t.recordSent({ messageId: 'copy-1', peerFp: to, threadId: 'th-2', transport: 'relay' });
    expect(t.recordPeerRefusal(peer.fp, 'copy-1', 'encryption-required')).toBe(shown !== null);
    expect(t.peerRefusal('ours-1')).toBeNull();
    expect(t.peerRefusal('copy-1')?.attempts[0].messageId ?? null).toBe(shown);
  });

  it.each(['refused', 'dropped', 'unknown'] as const)('the other server saying “%s” is no arrival', (state) => {
    const t = memory();
    sent(t);
    t.recordPeerRefusal(peer.fp, 'ours-1', 'encryption-required');
    expect(t.recordHeld('ours-1', state, null)).toBe(true);
    expect(t.peerRefusal('ours-1')!.note).toBe(REFUSED_NOTE);
  });

  it('it is still there after a restart, and goes with its message after thirty days', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'refusal-'));
    try {
      const first = A2ADeliveryTracker.open('agent', dir);
      sent(first);
      first.recordPeerRefusal(peer.fp, 'ours-1', 'encryption-required');
      first.close();
      const second = A2ADeliveryTracker.open('agent', dir);
      open.push(second);
      expect(second.peerRefusal('ours-1')).toMatchObject({ note: REFUSED_NOTE });
      second.sweepSilence(Date.now() + RETENTION_MS + 60_000);
      sent(second);
      expect(second.peerRefusal('ours-1')).toBeNull();
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/refusal-notice.test.ts' });
    }
  });
});

describe('from the relay client to the record', () => {
  const trustWith = (over: Record<string, unknown>) => ({ getProfileByFingerprint: (fp: string) => (fp === peer.fp ? { level: 'trusted', peerIdentityPub: peer.key.publicKey.toString('hex'), pairingState: 'mutual-verified', ...over } : null) }) as never;
  const arrive = (trust: never, body: unknown) => {
    const t = memory();
    t.recordSent({ messageId: 'ours-1', peerFp: peer.fp, threadId: 'th', transport: 'relay' });
    const client = Object.assign(new EventEmitter(), { fingerprint: me.fp });
    wireRefusalNotices(client, trust, () => t);
    client.emit('refusal-notice', { from: peer.fp, body });
    return t.peerRefusal('ours-1');
  };

  it('a finished pairing is enough; one that waits, was ended or never was is not', () => {
    expect(arrive(trustWith({}), notice())).not.toBeNull();
    expect(arrive(trustWith({ pairingState: 'identity-verified' }), notice())).not.toBeNull();
    for (const over of [{ pairingState: 'pending-verification' }, { pairingState: 'invite-accepted' }, { pairingState: undefined }, { peerIdentityPub: undefined }]) {
      expect(arrive(trustWith(over), notice())).toBeNull();
    }
    expect(arrive(undefined as never, notice())).toBeNull();
    expect(arrive(trustWith({}), { ...notice(), reason: 'changed' })).toBeNull();
  });

  it('a record that fails is one log line and never reaches the connection', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const client = Object.assign(new EventEmitter(), { fingerprint: me.fp });
      wireRefusalNotices(client, trustWith({}), () => { throw new Error('closed'); });
      expect(() => client.emit('refusal-notice', { from: peer.fp, body: notice() })).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(1);
    } finally { warn.mockRestore(); }
  });

  it('the hint about a missing pairing: only for a contact we trust and never paired with', () => {
    expect(unpairedPlaintextNote(trustWith({ peerIdentityPub: undefined, pairingState: undefined, level: 'verified' }), peer.fp)).toBe(UNPAIRED_PLAINTEXT_NOTE);
    expect(unpairedPlaintextNote(trustWith({ peerIdentityPub: undefined, level: 'untrusted' }), peer.fp)).toBeUndefined();
    expect(unpairedPlaintextNote(trustWith({}), peer.fp)).toBeUndefined();
    expect(unpairedPlaintextNote(trustWith({}), other.fp)).toBeUndefined();
    expect(unpairedPlaintextNote({ getProfileByFingerprint: () => { throw new Error('unreadable'); } } as never, peer.fp)).toBeUndefined();
  });
});

describe('messages we could not open', () => {
  it('are counted by sender and reason, with the start time and without a word of the message', () => {
    let now = Date.parse('2027-01-01T12:00:00.000Z');
    const log = createUnreadableLog(() => now);
    log.record({ from: 'a', messageId: 'm-1' }, 'no-keys');
    now += 1000;
    log.record({ from: 'a', messageId: 'm-2' }, 'cannot-open');
    expect(log.snapshot()).toEqual({
      since: '2027-01-01T12:00:00.000Z', sendersAreUnproven: true,
      senders: [{ from: 'a', count: 2, reasons: { 'no-keys': 1, 'cannot-open': 1 }, lastReason: 'cannot-open', lastAt: '2027-01-01T12:00:01.000Z', lastMessageId: 'm-2' }],
    });
  });

  it('keep at most 64 senders, drop the one heard longest ago, and take no control characters', () => {
    const log = createUnreadableLog();
    for (let i = 0; i < 64; i++) log.record({ from: `s-${i}` }, 'no-keys');
    log.record({ from: 's-0' }, 'no-keys');
    log.record({ from: `new\nline${'x'.repeat(500)}` }, 'no-keys');
    const names = log.snapshot().senders.map((s) => s.from);
    expect(names).toHaveLength(64);
    expect(names).toContain('s-0');
    expect(names).not.toContain('s-1');
    expect(names[0]).toMatch(/^new\?linex+$/);
    expect(names[0]).toHaveLength(64);
  });
});
