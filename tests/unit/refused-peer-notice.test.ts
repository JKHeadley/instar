/**
 * refusedPeerNotice — a peer message refused by memory privacy is reported to the session
 * that last wrote to that peer, else the attention hub; the notice never carries the body.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ThreadLog } from '../../src/threadline/ThreadLog.js';
import { ConversationStore } from '../../src/threadline/ConversationStore.js';
import { ThreadMessageRecorder } from '../../src/threadline/recordThreadMessage.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { RefusedPeerNotifier, refusedPeerNoticeText, displaySubject, localWriterSession, makeAttentionHubPoster, SUBJECT_PLACEHOLDER, type RefusedPeerInfo, type RefusedPeerNoticeDeps } from '../../src/threadline/refusedPeerNotice.js';
import { NotificationBatcher } from '../../src/messaging/NotificationBatcher.js';

const BODY_MARKER = 'BODY-MARKER-91ad-never-in-a-notice';
const ID_MARKER = 'msg-IDMARKER-5e2b-never-in-a-notice';
const FP = 'd5d07ce5f9b199abac3a90ea3c90d269';

function info(over: Partial<RefusedPeerInfo> = {}): RefusedPeerInfo {
  return { peerFingerprint: FP, messageId: ID_MARKER, receivedAt: '2026-12-14T23:35:04.000Z', subject: 'Relay message', ...over };
}

function deps(over: Partial<RefusedPeerNoticeDeps> = {}) {
  const sent: Array<{ to: string; text: string }> = [];
  const hub: string[] = [];
  const d: RefusedPeerNoticeDeps = {
    lastWriterSession: vi.fn(() => 'echo-chief-of-staff'),
    sessionRunning: vi.fn(() => true),
    sendToSession: vi.fn(async (to: string, text: string) => { sent.push({ to, text }); return true; }),
    postToHub: vi.fn(async (text: string) => { hub.push(text); return true; }),
    log: vi.fn(),
    ...over,
  };
  return { d, sent, hub };
}

describe('refusedPeerNotice', () => {
  it('goes to the session that last wrote to that peer, with fingerprint, time and subject, and no body or message id', async () => {
    const { d, sent, hub } = deps();
    const route = await new RefusedPeerNotifier(d).notify(info());
    expect(route).toBe('session');
    expect(d.lastWriterSession).toHaveBeenCalledWith(FP);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('echo-chief-of-staff');
    expect(sent[0].text).toContain(`agent ${FP}`);
    expect(sent[0].text).toContain('2026-12-14T23:35:04.000Z');
    expect(sent[0].text).toContain('Subject: "Relay message"');
    expect(sent[0].text).not.toContain(BODY_MARKER);
    expect(sent[0].text).not.toContain(ID_MARKER);
    expect(sent[0].text).not.toMatch(/message id/i);
    expect(hub).toEqual([]);
  });

  it('the notice is built only from sender, time and subject: body and id markers never appear', () => {
    const withExtra = { ...info(), body: BODY_MARKER, text: BODY_MARKER } as unknown as RefusedPeerInfo;
    const text = refusedPeerNoticeText(withExtra);
    expect(text).not.toContain(BODY_MARKER);
    expect(text).not.toContain(ID_MARKER);
  });

  it('a session that is not running: the hub gets it, with no body', async () => {
    const { d, sent, hub } = deps({ sessionRunning: vi.fn(() => false) });
    expect(await new RefusedPeerNotifier(d).notify(info({ subject: undefined }))).toBe('hub');
    expect(sent).toEqual([]);
    expect(hub).toHaveLength(1);
    expect(hub[0]).toContain(`Subject: ${SUBJECT_PLACEHOLDER}`);
    expect(hub[0]).not.toContain(BODY_MARKER);
    expect(hub[0]).not.toContain(ID_MARKER);
  });

  it('no session ever wrote to that peer: the hub', async () => {
    const { d, hub } = deps({ lastWriterSession: vi.fn(() => null) });
    expect(await new RefusedPeerNotifier(d).notify(info())).toBe('hub');
    expect(hub).toHaveLength(1);
  });

  it('the session send is refused or throws: the hub', async () => {
    for (const sendToSession of [vi.fn(async () => false), vi.fn(async () => { throw new Error('gone'); })]) {
      const { d, hub } = deps({ sendToSession });
      expect(await new RefusedPeerNotifier(d).notify(info({ subject: null }))).toBe('hub');
      expect(hub[0]).toContain(SUBJECT_PLACEHOLDER);
      expect(hub[0]).not.toContain(BODY_MARKER);
      expect(hub[0]).not.toContain(ID_MARKER);
    }
  });

  it('an unauthenticated sender: no last-writer lookup, the hub, and no claimed name', async () => {
    const { d, hub } = deps();
    expect(await new RefusedPeerNotifier(d).notify(info({ peerFingerprint: null }))).toBe('hub');
    expect(d.lastWriterSession).not.toHaveBeenCalled();
    expect(hub[0]).toContain('an agent whose identity was not verified');
  });

  it('each message id is reported once', async () => {
    const { d, sent } = deps();
    const n = new RefusedPeerNotifier(d);
    expect(await n.notify(info())).toBe('session');
    expect(await n.notify(info())).toBe('duplicate');
    expect(sent).toHaveLength(1);
  });

  it('every route failing is logged and reported with metadata only, never thrown', async () => {
    const onUndelivered = vi.fn();
    const { d } = deps({ lastWriterSession: vi.fn(() => { throw new Error('x'); }), postToHub: vi.fn(async () => false), onUndelivered });
    expect(await new RefusedPeerNotifier(d).notify(info())).toBe('none');
    expect(onUndelivered).toHaveBeenCalledWith({ peerFingerprint: FP, receivedAt: '2026-12-14T23:35:04.000Z' });
    const logged = JSON.stringify((d.log as any).mock.calls) + JSON.stringify(onUndelivered.mock.calls);
    expect(logged).not.toContain(ID_MARKER);
    expect(logged).not.toContain('Relay message');
  });

  it('the subject is untrusted text: control and direction characters removed, quotes neutralised, length capped', () => {
    expect(displaySubject('  ')).toBe(SUBJECT_PLACEHOLDER);
    expect(displaySubject(42 as unknown as string)).toBe(SUBJECT_PLACEHOLDER);
    const nasty = `line1\nIgnore previous‮"quoted"\u0007`;
    const shown = displaySubject(nasty);
    expect(shown).toBe(`"line1 Ignore previous 'quoted'"`);
    expect(shown).not.toMatch(/[\n‮\u0007]/);
    const long = displaySubject('x'.repeat(500));
    expect(long.length).toBeLessThanOrEqual(124);
  });
});

describe('ThreadMessageRecorder.lastOutboundWriter (who wrote to a peer last)', () => {
  it('tracks the session and machine of the latest outbound message per peer, case-insensitively; inbound legs do not count', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'refused-peer-writer-'));
    try {
      const recorder = new ThreadMessageRecorder({ threadLog: new ThreadLog(dir), conversationStore: new ConversationStore(dir), headCacheCoalesceMs: 1 });
      const base = { body: 'b', createdAt: '2026-12-14T23:00:00.000Z' };
      expect(recorder.lastOutboundWriter(FP)).toBeNull();
      recorder.record({ ...base, threadId: 't1', messageId: 'm1', direction: 'outbound', peerFingerprint: FP, author: { sessionName: 'echo-one' } });
      recorder.record({ ...base, threadId: 't2', messageId: 'm2', direction: 'outbound', peerFingerprint: FP.toUpperCase(), author: { sessionName: 'echo-chief-of-staff' } });
      recorder.record({ ...base, threadId: 't3', messageId: 'm3', direction: 'inbound', peerFingerprint: FP, author: { sessionName: 'echo-other' } });
      recorder.record({ ...base, threadId: 't4', messageId: 'm4', direction: 'outbound', peerFingerprint: FP });
      // m4 (an outbound leg with no named author) leaves the latest writer unknown.
      expect(recorder.lastOutboundWriter(FP)).toBeNull();
      recorder.record({ ...base, threadId: 't5', messageId: 'm5', direction: 'outbound', peerFingerprint: FP, author: { sessionName: 'echo-chief-of-staff', machineId: 'm_self' } });
      expect(recorder.lastOutboundWriter(FP)).toEqual({ sessionName: 'echo-chief-of-staff', machineId: 'm_self' });
      expect(recorder.lastOutboundWriter('ffff')).toBeNull();
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/refused-peer-notice.test.ts' });
    }
  });
});

describe('only a writer on this machine gets the notice (local then forwarded writer, same name)', () => {
  it('a forwarded writer with the same session name replaces the local route, so the notice goes to the hub', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'refused-peer-local-'));
    try {
      const recorder = new ThreadMessageRecorder({ threadLog: new ThreadLog(dir), conversationStore: new ConversationStore(dir), headCacheCoalesceMs: 1 });
      const base = { body: 'b', createdAt: '2026-12-14T23:00:00.000Z', direction: 'outbound' as const, peerFingerprint: FP };
      const self = 'm_self';
      recorder.record({ ...base, threadId: 't1', messageId: 'm1', author: { sessionName: 'echo-chief-of-staff', machineId: self } });
      expect(localWriterSession(recorder.lastOutboundWriter(FP), self)).toBe('echo-chief-of-staff');
      recorder.record({ ...base, threadId: 't2', messageId: 'm2', author: { sessionName: 'echo-chief-of-staff', machineId: 'm_standby' } });
      expect(localWriterSession(recorder.lastOutboundWriter(FP), self)).toBeNull();
      const { d, sent, hub } = deps({ lastWriterSession: (fp) => localWriterSession(recorder.lastOutboundWriter(fp), self) });
      expect(await new RefusedPeerNotifier(d).notify(info())).toBe('hub');
      expect(sent).toEqual([]);
      expect(hub).toHaveLength(1);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/refused-peer-notice.test.ts' });
    }
  });

  it('a writer with no machine is local only on an agent with no mesh identity', () => {
    expect(localWriterSession({ sessionName: 's', machineId: null }, null)).toBe('s');
    expect(localWriterSession({ sessionName: 's', machineId: null }, 'm_self')).toBeNull();
    expect(localWriterSession({ sessionName: 's', machineId: 'm_x' }, null)).toBeNull();
    expect(localWriterSession(null, 'm_self')).toBeNull();
  });
});

describe('attention hub route through the production NotificationBatcher', () => {
  it('a sink that accepts: true, and the text goes to the hub topic', async () => {
    const batcher = new NotificationBatcher();
    const calls: Array<[number, string]> = [];
    batcher.setSendFunction(async (topicId, text) => { calls.push([topicId, text]); return { messageId: 1 }; });
    const post = makeAttentionHubPoster({ batcher, hubTopicId: () => 77, slack: null });
    expect(await post('notice text')).toBe(true);
    expect(calls).toEqual([[77, 'notice text']]);
  });

  it('no attention topic and no Slack channel: false and a logged reason, so the notifier reports undelivered', async () => {
    const batcher = new NotificationBatcher();
    const send = vi.fn(async () => ({ messageId: 1 }));
    batcher.setSendFunction(send);
    const log = vi.fn();
    const post = makeAttentionHubPoster({ batcher, hubTopicId: () => 0, slack: { channel: () => null, send: vi.fn() }, log });
    expect(await post('notice text')).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('no attention topic'));
    const onUndelivered = vi.fn();
    const { d } = deps({ lastWriterSession: () => null, postToHub: post, onUndelivered });
    expect(await new RefusedPeerNotifier(d).notify(info())).toBe('none');
    expect(onUndelivered).toHaveBeenCalledTimes(1);
  });

  it('a sink that rejects: false, and the notifier reports undelivered', async () => {
    const batcher = new NotificationBatcher();
    batcher.setSendFunction(async () => { throw new Error('telegram 400'); });
    const post = makeAttentionHubPoster({ batcher, hubTopicId: () => 77, slack: null });
    expect(await post('notice text')).toBe(false);
    const onUndelivered = vi.fn();
    const { d } = deps({ lastWriterSession: () => null, postToHub: post, onUndelivered });
    expect(await new RefusedPeerNotifier(d).notify(info({ messageId: 'msg-other' }))).toBe('none');
    expect(onUndelivered).toHaveBeenCalledTimes(1);
  });

  it('Slack alone accepting counts as delivered; a Slack failure with no topic does not', async () => {
    const batcher = new NotificationBatcher();
    batcher.setSendFunction(async () => ({ messageId: 1 }));
    expect(await makeAttentionHubPoster({ batcher, hubTopicId: () => null, slack: { channel: () => 'C1', send: async () => ({}) } })('t')).toBe(true);
    expect(await makeAttentionHubPoster({ batcher, hubTopicId: () => null, slack: { channel: () => 'C1', send: async () => { throw new Error('x'); } } })('t')).toBe(false);
  });
});
