/**
 * A voice message, audio file or video sent in Telegram used to end without an answer, a notice or
 * a log line. The sender now gets one plain notice in the same topic, on both ways a message comes
 * in: through the lifeline and through the server's own polling. Only stand-ins are used here.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { isSystemOrProxyMessage } from '../../src/messaging/shared/isSystemOrProxyMessage.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** What the sender must read, per kind. */
const NAMED = { voice: 'the voice message', audio: 'the audio file', video: 'the video', video_note: 'the video message' } as const;
const noticeFor = (kind: keyof typeof NAMED) =>
  `I can't open ${NAMED[kind]} you just sent, so I don't know what is in it. Please send it to me as text.`;
type Driven = { processUpdate(u: unknown): Promise<void>; apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> };
const OWNER = 4242, STRANGER = 9;
const update = (kind: string, from = OWNER, extra: Record<string, unknown> = {}) => ({
  update_id: 1,
  message: {
    message_id: 501, from: { id: from, first_name: 'J' }, chat: { id: -100123 }, date: Math.floor(Date.now() / 1000),
    message_thread_id: 77, [kind]: { file_id: 'f', file_unique_id: 'u', duration: 3 }, ...extra,
  },
});
/** Records every sent text instead of calling Telegram. */
function record(target: Driven): Array<{ topic: unknown; text: unknown }> {
  const sent: Array<{ topic: unknown; text: unknown }> = [];
  target.apiCall = async (method, params) => {
    if (method === 'sendMessage') sent.push({ topic: params.message_thread_id, text: params.text });
    return { message_id: 900 };
  };
  return sent;
}

const limit = 20 * 1024 * 1024;
const tooLarge = 'This file exceeds the 20 MB limit for Telegram bots, so please send a smaller file or a link.';
const documentCases = [limit + 1, limit, limit - 1, undefined];
const documentUpdate = (size?: number) => update('document', OWNER, {
  document: { file_id: 'f', file_name: 'notes.pdf', file_size: size }, caption: 'Please check page three.',
});
const failDownload = () => vi.fn().mockRejectedValue(new Error('getFile failed: 400'));

let dir: string; let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unread-')); warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warn.mockRestore(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/unreadable-kind-notice.test.ts' }); });
const logged = (part: string) => warn.mock.calls.filter((c: unknown[]) => String(c[0]).includes(part)).length;

describe('through the lifeline', () => {
  let savedHome: string | undefined; let fetchSpy: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({
      agentName: 'test', port: 4999, authToken: 'tok', stateDir: path.join(dir, '.instar', 'state'),
      messaging: [{ type: 'telegram', enabled: true, config: { token: 'test-token', chatId: '-100123', authorizedUserIds: [String(OWNER)] } }],
    }));
    const cliDir = path.join(dir, 'home', '.claude', 'local');
    fs.mkdirSync(cliDir, { recursive: true });
    fs.writeFileSync(path.join(cliDir, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    savedHome = process.env['HOME']; process.env['HOME'] = path.join(dir, 'home');
    fetchSpy = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchSpy);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    if (savedHome === undefined) delete process.env['HOME']; else process.env['HOME'] = savedHome;
  });
  async function lifeline(): Promise<Driven> {
    const { _resetFrameworkBinaryCache } = await import('../../src/core/Config.js');
    _resetFrameworkBinaryCache();
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const ll = new TelegramLifeline(dir) as unknown as Driven & { supervisor: object };
    Object.defineProperty(ll.supervisor, 'healthy', { get: () => true, configurable: true });
    return ll;
  }

  it.each(documentCases)('forwards the caption and answers once after download failure, size %s', async size => {
    const ll = await lifeline();
    const sent = record(ll);
    const forwardToServer = vi.fn().mockResolvedValue(true);
    const downloadDocument = failDownload();
    Object.assign(ll, { forwardToServer, downloadDocument });
    await ll.processUpdate(documentUpdate(size));
    expect(downloadDocument).toHaveBeenCalledOnce();
    expect(forwardToServer.mock.calls[0][1]).toBe('[document:download-failed] Please check page three.');
    expect(sent).toEqual([{ topic: 77, text: size === limit + 1 ? tooLarge : 'Received by Instar.' }]);
  });

  it('queues the caption without promising delivery of the oversized file', async () => {
    const ll = await lifeline();
    const sent = record(ll);
    const enqueue = vi.fn();
    Object.assign(ll, { forwardToServer: vi.fn().mockResolvedValue(false), downloadDocument: failDownload(),
      queue: { enqueue }, shouldSendQueueAck: () => true });
    await ll.processUpdate(documentUpdate(limit + 1));
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ text: '[document:download-failed] Please check page three.' }));
    expect(sent).toEqual([{ topic: 77, text: tooLarge }]);
  });

  for (const kind of Object.keys(NAMED) as Array<keyof typeof NAMED>) {
    it(`${kind}: one notice in the same topic and one log line`, async () => {
      const ll = await lifeline(); const sent = record(ll);
      await ll.processUpdate(update(kind));
      expect(sent).toEqual([{ topic: 77, text: noticeFor(kind) }]);
      expect(logged(`message 501 not read: ${kind}`)).toBe(1);
    });
  }
  it('someone who is not allowed here gets no notice; the log line stays', async () => {
    const ll = await lifeline(); const sent = record(ll);
    await ll.processUpdate(update('video', STRANGER));
    expect(sent).toEqual([]);
    expect(logged('message 501 not read: video')).toBe(1);
  });
  it('a message of another kind without text stays silent', async () => {
    const ll = await lifeline(); const sent = record(ll);
    await ll.processUpdate(update('sticker'));
    expect(sent).toEqual([]);
    expect(logged('not read')).toBe(0);
  });
});

describe("through the server's own polling", () => {
  let adapter: TelegramAdapter;
  beforeEach(() => { adapter = new TelegramAdapter({ token: '', chatId: '-100123', authorizedUserIds: [OWNER] } as never, dir, { suppressLifelineAutoCreate: true }); });
  afterEach(async () => { await adapter.stop(); });

  it.each(documentCases)('answers once after download failure, size %s', async size => {
    const driven = adapter as unknown as Driven;
    const sent = record(driven);
    const downloadDocument = failDownload();
    Object.assign(adapter, { downloadDocument });
    await driven.processUpdate(documentUpdate(size));
    expect(downloadDocument).toHaveBeenCalledOnce();
    expect(sent).toEqual([{ topic: 77, text: size === limit + 1 ? tooLarge
      : "(Document received but I couldn't process it. Try sending it again.)" }]);
  });

  for (const kind of ['audio', 'video', 'video_note'] as const) {
    it(`${kind}: one notice in the same topic and one log line`, async () => {
      const driven = adapter as unknown as Driven; const sent = record(driven);
      await driven.processUpdate(update(kind));
      expect(sent).toEqual([{ topic: 77, text: noticeFor(kind) }]);
      expect(logged(`message 501 not read: ${kind}`)).toBe(1);
    });
  }
  it('a voice message still goes to the voice handler, without this notice', async () => {
    const driven = adapter as unknown as Driven & { handleVoiceMessage: unknown }; const sent = record(driven);
    const voice = vi.fn(async () => {}); driven.handleVoiceMessage = voice;
    await driven.processUpdate(update('voice'));
    expect(voice).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });
});

it('the notices never count as an answer of the agent', () => {
  expect(isSystemOrProxyMessage(tooLarge)).toBe(true);
  for (const kind of Object.keys(NAMED) as Array<keyof typeof NAMED>) expect(isSystemOrProxyMessage(noticeFor(kind))).toBe(true);
});
