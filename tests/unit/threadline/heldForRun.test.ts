/** The file with messages that wait for a one-shot run (S1550): limits, rights, and a file that cannot be read. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HeldForRunStore, HELD_MAX_BYTES, HELD_MAX_MESSAGES, mergeHeldMessages, messagesForOneStart, type HeldMessage, type HeldProblem } from '../../../src/threadline/heldForRun.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

let dir: string;
let file: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'held-file-'));
  file = path.join(dir, 'threadline', 'held-for-run.json');
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/heldForRun.test.ts' }); });

const held = (id: string, body = `text ${id}`, over: Partial<HeldMessage> = {}): HeldMessage => ({
  messageId: id, heldAt: '2026-01-05T10:00:00.000Z',
  envelope: { message: { id, threadId: 't', body, from: { agent: 'peer-a' } } } as unknown as HeldMessage['envelope'], ...over,
});

describe('the file', () => {
  it('gives the same messages to the next server, readable by the owner only', () => {
    expect(new HeldForRunStore(dir).add('t', 'run-0', held('m1'))).toBe('held');
    expect(new HeldForRunStore(dir).get('t')).toMatchObject({ sessionName: 'run-0', messages: [{ messageId: 'm1' }] });
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  });

  it('is not made while nothing is held', () => {
    expect(new HeldForRunStore(dir).list()).toEqual([]);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('in an unknown form is kept aside and reported, and later messages are held in a new one', () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{"conversations": [cut off');
    const problems: HeldProblem[] = [];
    const store = new HeldForRunStore(dir, (p) => problems.push(p));
    expect(problems).toEqual([{ kind: 'unreadable', reason: 'the file is not in a known form' }]);
    expect(store.add('t', 'run-0', held('m1'))).toBe('held');
    const aside = fs.readdirSync(path.dirname(file)).filter((f) => f.includes('.unreadable-'));
    expect(aside).toHaveLength(1);
    expect(fs.readFileSync(path.join(path.dirname(file), aside[0]), 'utf8')).toBe('{"conversations": [cut off');
  });

  it('that cannot be opened is never written over: a new message is not accepted', () => {
    fs.mkdirSync(file, { recursive: true }); // a folder in its place: reading fails, and it is not "missing"
    const problems: HeldProblem[] = [];
    const store = new HeldForRunStore(dir, (p) => problems.push(p));
    expect(problems).toHaveLength(1);
    expect(store.add('t', 'run-0', held('m1'))).toBe('not-written');
    expect(store.get('t')).toBeNull();
  });
});

describe('limits', () => {
  it('takes 50 messages of one conversation and refuses the next', () => {
    const store = new HeldForRunStore(null);
    for (let i = 0; i < HELD_MAX_MESSAGES; i++) expect(store.add('t', 'run-0', held(`m${i}`))).toBe('held');
    expect(store.add('t', 'run-0', held('one more'))).toBe('full');
    expect(store.add('other', 'run-9', held('m'))).toBe('held');
  });

  it('takes 200 KB of text and refuses one byte more', () => {
    const store = new HeldForRunStore(null);
    expect(store.add('t', 'run-0', held('m1', 'a'.repeat(HELD_MAX_BYTES)))).toBe('held');
    expect(store.add('t', 'run-0', held('m2', 'b'))).toBe('full');
  });
});

describe('several messages in one start', () => {
  const ack = (ref: string) => ({ instruction: `answer ${ref}`, ackRef: ref, receipt: { watchId: 1, peerFp: 'peer-a', messageId: ref, threadId: 't' } });
  const ctx = (trustLevel: 'trusted' | 'untrusted', ref?: string) => ({
    trust: { kind: 'verified' as const, senderFingerprint: 'peer-a' }, senderFingerprint: 'peer-a', senderName: 'Peer A', trustLevel, ...(ref ? { requiredAck: ack(ref) } : {}),
  });

  it('one message goes out word for word', () => {
    expect(mergeHeldMessages([held('m1', 'as it came')]).envelope.message.body).toBe('as it came');
  });

  it('every watched message keeps its own instruction', () => {
    const merged = mergeHeldMessages([held('m1', 'a', { relayContext: ctx('trusted', 'r1') }), held('m2', 'b', { relayContext: ctx('trusted', 'r2') })]);
    expect(merged.relayContext?.requiredAck).toMatchObject({ instruction: 'answer r1\nanswer r2', ackRef: 'r2', earlierAckRefs: ['r1'] });
  });

  it('stops at the first message with another trust level', () => {
    const all = [held('m1', 'a', { relayContext: ctx('trusted') }), held('m2', 'b', { relayContext: ctx('trusted') }), held('m3', 'c', { relayContext: ctx('untrusted') }), held('m4', 'd', { relayContext: ctx('trusted') })];
    expect(messagesForOneStart(all).map((m) => m.messageId)).toEqual(['m1', 'm2']);
  });
});
