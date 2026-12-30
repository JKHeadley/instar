/**
 * Telegram media in the app's view of a Telegram conversation (docs/specs/mobile-native-chat-media.md
 * §4.9, Telegram half) over the real HTTP pipeline and the production device authenticator: a photo
 * and a document recorded from a Telegram topic appear as `attachments` on the device's history rows
 * with no server path in the text; a download with `ref=telegram:<topicId>` serves the bytes; a hash
 * not referenced in that topic (or referenced in another topic) answers 404; a bearer read keeps the
 * raw row; media off ⇒ the download route answers 503.
 */
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, createMobilePairingRouter, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileMediaRouter } from '../../src/server/mobileMediaRoutes.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { recordPlatformMedia } from '../../src/core/appPlatformMedia.js';
import { historyTextFor } from '../../src/core/inboundMedia.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AppMediaStore } from '../../src/core/AppMediaStore.js';

const HOST = 'echo.example.dev';
const TOPIC = 42;
const dirs: string[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => {
  ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null);
  // These tests cover media references, not the host's disk-capacity guard.
  vi.spyOn(AppMediaStore.prototype, 'diskSpace').mockReturnValue({ free: 50 * 1024 ** 3, total: 100 * 1024 ** 3 });
});
afterAll(() => {
  vi.restoreAllMocks();
  ProcessIntegrity.reset();
  for (const c of cleanups) c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/telegram-platform-media.test.ts' });
});

const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const jpeg = (n = 400) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(n)]);

async function setup(opts: { mediaEnabled?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tgmedia-'));
  dirs.push(dir);
  const config = { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true, mobilePairing: { multiRoute: { enabled: false }, native: { media: { enabled: opts.mediaEnabled ?? true } } }, sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' } };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => 'm1', isRecordingEnabled: () => true });
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease: () => true };
  const pairing = new MobilePairingService(deps);
  pairing.nativeOn = true;
  cleanups.push(() => pairing.stop());
  const svc = new AppConversationService({
    stateDir: dir, machineId: () => 'm1', registry, requests: pairing.chatRequests()!, holdsLease: () => true, ownerName: () => 'Justin',
    dispatch: () => async () => 'delivered',
  });
  // The Telegram log rows the adapter would hold (the handler's own text, with its download path).
  const rows: Array<Record<string, unknown>> = [];
  const telegram = {
    getTopicHistory: (_t: number, limit: number) => rows.slice(-limit),
    getTopicHistoryBefore: (_t: number, b: number, limit: number, id?: number) => rows.filter((r) => Date.parse(String(r.timestamp)) < b || (Date.parse(String(r.timestamp)) === b && id !== undefined && Number(r.messageId) < id)).slice(-limit),
  };
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: 'm1', telegram,
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, appConversations: svc,
  } as unknown as RouteContext;
  const keep = (req: unknown, _res: unknown, buf: Buffer) => { (req as { rawBody: Buffer }).rawBody = buf; };
  const app = express();
  app.use(express.json({ verify: keep }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(createRoutes(ctx));
  app.use(createMobileMediaRouter({ pairing, service: svc, mediaEnabled: opts.mediaEnabled ?? true }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  const dev = makeDevice();
  const c = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
  if (!c.ok) throw new Error('setup');
  const code = pairing.confirm.issue(c.device.id, Date.now() + 60_000);
  const e = { app, dir, svc, dev, deviceId: c.device.id, rows };
  expect((await signed(e, 'POST', '/mobile/device/confirm', { code })).body.status).toBe('active');
  return e;
}
type Env = Awaited<ReturnType<typeof setup>>;

let tick = 0;
function signed(e: Pick<Env, 'app' | 'dev' | 'deviceId'>, method: 'GET' | 'POST', p: string, body?: unknown) {
  const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, method, p, time, payload));
  const q = (method === 'GET' ? request(e.app).get(p) : request(e.app).post(p))
    .set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  return payload ? q.set('Content-Type', 'application/json').send(payload.toString()) : q;
}

/** What the Telegram photo handler does: download, then (with media on) record, then log the row. */
async function telegramPhoto(e: Env, messageId: number, bytes: Buffer, caption = '', topic = TOPIC, timestamp = new Date().toISOString()) {
  const p = path.join(e.dir, 'telegram-images', `photo-${Date.now()}-${messageId}.jpg`);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, bytes);
  const r = await recordPlatformMedia(e.svc, { conversationKey: `telegram:${topic}`, platformMessageId: String(messageId), filePath: p, declaredKind: 'photo', filename: path.basename(p), declaredType: 'image/jpeg', at: new Date().toISOString() });
  e.rows.push({ messageId, topicId: topic, text: caption ? `[image:${p}] ${caption}` : `[image:${p}]`, fromUser: true, timestamp, sessionName: null });
  return { p, r };
}

describe('Telegram media in a device history read', () => {
  it('a recorded photo and document: rows carry attachments, the text has no path; the bearer read is unchanged', async () => {
    const e = await setup();
    const photo = jpeg();
    const { p, r } = await telegramPhoto(e, 101, photo, 'look at this');
    expect(r.recorded).toBe(true);
    const pdf = Buffer.from('%PDF-1.7 hello');
    const docPath = path.join(e.dir, 'telegram-documents', '1761999999999-Q3_report.pdf');
    fs.mkdirSync(path.dirname(docPath), { recursive: true });
    fs.writeFileSync(docPath, pdf);
    await recordPlatformMedia(e.svc, { conversationKey: `telegram:${TOPIC}`, platformMessageId: '102', filePath: docPath, declaredKind: 'file', filename: 'Q3 report.pdf', declaredType: 'application/pdf', at: new Date().toISOString() });
    e.rows.push({ messageId: 102, topicId: TOPIC, text: `[document:${docPath}]`, fromUser: true, timestamp: '2026-01-05T10:00:01.000Z' });
    // A row typed in Telegram before media was on: no event, but still no path.
    e.rows.push({ messageId: 103, topicId: TOPIC, text: `[image:${path.join(e.dir, 'telegram-images', 'old.jpg')}]`, fromUser: true, timestamp: '2026-01-05T10:00:02.000Z' });

    const res = await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`);
    expect(res.status).toBe(200);
    const msgs = res.body.messages as Array<Record<string, any>>;
    expect(JSON.stringify(msgs)).not.toContain(e.dir);
    const byId = new Map(msgs.map((m) => [m.messageId, m]));
    expect(byId.get(101)!.text).toBe('look at this');
    expect(byId.get(101)!.attachments[0]).toMatchObject({ kind: 'photo', sha256: sha(photo), size: photo.length, mediaType: 'image/jpeg', bytes: 'verified' });
    expect(byId.get(102)!.text).toBe('');
    expect(byId.get(102)!.attachments[0]).toMatchObject({ kind: 'file', mediaType: 'application/pdf', filename: 'Q3 report.pdf' });
    expect(byId.get(103)!.text).toBe('[photo]');
    expect(byId.get(103)!.attachments).toBeUndefined();

    const bearer = await request(e.app).get(`/telegram/topics/${TOPIC}/messages`).set('Authorization', 'Bearer tok-1');
    expect(bearer.status).toBe(200);
    expect((bearer.body.messages as Array<Record<string, unknown>>).find((m) => m.messageId === 101)!.text).toBe(`[image:${p}] look at this`);
    expect((bearer.body.messages as Array<Record<string, unknown>>).find((m) => m.messageId === 101)!.attachments).toBeUndefined();
  });

  it('only the word for a file that can be opened goes: brackets the person typed stay', async () => {
    const e = await setup();
    await telegramPhoto(e, 111, jpeg(), '[draft] the porch');
    await telegramPhoto(e, 112, jpeg(), '[photo] of the shed');
    const { messages } = (await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`)).body as { messages: Array<Record<string, any>> };
    expect(messages.map((m) => m.text)).toEqual(['[draft] the porch', '[photo] of the shed']);
  });

  it('a recorded photo whose copy is not here keeps its word, and a voice note keeps its text', async () => {
    const e = await setup();
    const gone = jpeg();
    await telegramPhoto(e, 121, gone, 'the well');
    SafeFsExecutor.safeRmSync(e.svc.media.locateBlob(sha(gone))!, { force: true, operation: 'tests/integration/telegram-platform-media.test.ts' });
    const voice = path.join(e.dir, 'note.ogg');
    fs.writeFileSync(voice, Buffer.concat([Buffer.from('OggS'), crypto.randomBytes(200)]));
    await recordPlatformMedia(e.svc, { conversationKey: `telegram:${TOPIC}`, platformMessageId: '122', filePath: voice, declaredKind: 'voice', filename: 'note.ogg', declaredType: 'audio/ogg', at: new Date().toISOString() });
    e.rows.push({ messageId: 122, topicId: TOPIC, text: `[voice:${voice}]  two  spaces `, fromUser: true, timestamp: new Date().toISOString() });
    const { messages } = (await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages`)).body as { messages: Array<Record<string, any>> };
    expect(messages[0]).toMatchObject({ text: '[photo] the well', attachments: [{ bytes: 'not-here' }] });
    expect(messages[1]).toMatchObject({ text: '[voice note]  two  spaces ', attachments: [{ declaredKind: 'voice', bytes: 'verified' }] });
  });

  it('downloads with ref=telegram:<topic>; a hash not referenced in that topic is 404', async () => {
    const e = await setup();
    const photo = jpeg();
    await telegramPhoto(e, 201, photo);
    const other = jpeg();
    await telegramPhoto(e, 202, other, '', 7); // recorded in topic 7, not 42
    const dl = await signed(e, 'GET', `/mobile/media/${sha(photo)}?ref=telegram:${TOPIC}`);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-type']).toBe('image/jpeg');
    expect(dl.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(dl.body as Buffer).equals(photo)).toBe(true);
    expect((await signed(e, 'GET', `/mobile/media/${sha(other)}?ref=telegram:${TOPIC}`)).status).toBe(404);
    expect((await signed(e, 'GET', `/mobile/media/${sha(other)}?ref=telegram:7`)).status).toBe(200);
    expect((await signed(e, 'GET', `/mobile/media/${'0'.repeat(64)}?ref=telegram:${TOPIC}`)).status).toBe(404);
    expect((await signed(e, 'GET', `/mobile/media/${sha(photo)}?ref=telegram:abc`)).status).toBe(404);
    // A bearer token cannot download.
    expect((await request(e.app).get(`/mobile/media/${sha(photo)}?ref=telegram:${TOPIC}`).set('Authorization', 'Bearer tok-1')).status).toBe(403);
  });

  it('the same Telegram message recorded twice keeps one event', async () => {
    const e = await setup();
    const photo = jpeg();
    await telegramPhoto(e, 301, photo);
    const p2 = path.join(e.dir, 'again.jpg');
    fs.writeFileSync(p2, photo);
    const again = await recordPlatformMedia(e.svc, { conversationKey: `telegram:${TOPIC}`, platformMessageId: '301', filePath: p2, declaredKind: 'photo', filename: 'again.jpg', declaredType: 'image/jpeg', at: new Date().toISOString() });
    expect(again).toMatchObject({ recorded: false, reason: 'duplicate' });
    expect(e.svc.store.mediaAttachmentIds(`telegram:${TOPIC}`)).toHaveLength(1);
  });

  it('with media off the download route answers 503', async () => {
    const e = await setup({ mediaEnabled: false });
    expect((await signed(e, 'GET', `/mobile/media/${'0'.repeat(64)}?ref=telegram:${TOPIC}`)).status).toBe(503);
  });
});

describe('photos sent together in Telegram, as a device reads them', () => {
  const T = (s: number) => new Date(Date.UTC(2026, 0, 5, 10, 0, s)).toISOString();
  const text = (e: Env, messageId: number, at: string, fromUser = true) => { e.rows.push({ messageId, topicId: TOPIC, text: `line ${messageId}`, fromUser, timestamp: at }); };
  /** The row as the Telegram adapter logs it today. */
  const photo = async (e: Env, messageId: number, bytes: Buffer, caption: string, topic: number, at: string) => {
    await telegramPhoto(e, messageId, bytes, caption, topic, at);
    e.rows.at(-1)!.text = historyTextFor(caption, [{ kind: 'photo', filename: 'photo.jpg' }]);
  };
  const read = async (e: Env, query = '') => (await signed(e, 'GET', `/telegram/topics/${TOPIC}/messages${query}`)).body as { messages: Array<Record<string, any>>; changeFeed?: { rowHashes: string[] } };

  it('are one message with every photo and the one caption; the session\'s own rows stay as they are', async () => {
    const e = await setup();
    const [a, b, c] = [jpeg(), jpeg(), jpeg()];
    await photo(e, 101, a, '', TOPIC, T(1));
    text(e, 900, '2026-01-05T10:00:01.400Z', false); // the agent wrote while the second photo was still on its way
    await photo(e, 102, b, 'both beds', TOPIC, T(1));
    await photo(e, 103, c, '', TOPIC, T(5));
    for (const query of ['', '?scope=pool']) {
      const { messages } = await read(e, query);
      expect(messages.map((m) => m.messageId)).toEqual([101, 900, 103]);
      expect(messages[0]).toMatchObject({ text: 'both beds', timestamp: T(1), joinedMessageIds: [102] });
      expect(messages[0]!.attachments.map((x: { index: number; sha256: string }) => [x.index, x.sha256])).toEqual([[0, sha(a)], [1, sha(b)]]);
      // A photo sent alone stays a message of its own, without a word for it.
      expect(messages[2]).toMatchObject({ text: '' });
      expect(messages[2]!.joinedMessageIds).toBeUndefined();
    }
    const bearer = await request(e.app).get(`/telegram/topics/${TOPIC}/messages`).set('Authorization', 'Bearer tok-1');
    expect((bearer.body.messages as unknown[]).length).toBe(4);
  });

  it('keep the word only for the one whose copy is not here, and the brackets a person typed', async () => {
    const e = await setup();
    const gone = jpeg();
    await photo(e, 131, gone, '', TOPIC, T(1));
    await photo(e, 132, jpeg(), '[draft] both beds', TOPIC, T(1));
    SafeFsExecutor.safeRmSync(e.svc.media.locateBlob(sha(gone))!, { force: true, operation: 'tests/integration/telegram-platform-media.test.ts' });
    const { messages } = await read(e);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ text: '[photo]\n[draft] both beds', joinedMessageIds: [132], attachments: [{ bytes: 'not-here' }, { bytes: 'verified' }] });
  });

  it('are one message in older rows, which hold a path, and for files, whose names differ', async () => {
    const e = await setup();
    await telegramPhoto(e, 101, jpeg(), 'both beds', TOPIC, T(1));
    await telegramPhoto(e, 102, jpeg(), '', TOPIC, T(1));
    for (const [messageId, name] of [[111, 'beans.pdf'], [112, 'roses.pdf']] as const) {
      const filePath = path.join(e.dir, name);
      fs.writeFileSync(filePath, `%PDF-1.7 ${name}`);
      await recordPlatformMedia(e.svc, { conversationKey: `telegram:${TOPIC}`, platformMessageId: String(messageId), filePath, declaredKind: 'file', filename: name, declaredType: 'application/pdf', at: T(2) });
      e.rows.push({ messageId, topicId: TOPIC, text: historyTextFor('', [{ kind: 'document', filename: name }]), fromUser: true, timestamp: T(2) });
    }
    const { messages } = await read(e);
    expect(messages.map((m) => [m.messageId, m.text])).toEqual([[101, 'both beds'], [111, '']]);
    expect(messages[1]!.attachments.map((x: { filename: string }) => x.filename)).toEqual(['beans.pdf', 'roses.pdf']);
  });

  it('stay apart with two captions, another second, another sender or a gap in the numbers; a photo not held here keeps its word', async () => {
    const e = await setup();
    await photo(e, 101, jpeg(), 'one', TOPIC, T(1));
    await photo(e, 102, jpeg(), 'two', TOPIC, T(1));
    await photo(e, 103, jpeg(), '', TOPIC, T(2));
    await photo(e, 104, jpeg(), '', TOPIC, T(3));
    await photo(e, 106, jpeg(), '', TOPIC, T(3));
    await photo(e, 107, jpeg(), '', TOPIC, T(3));
    e.rows.at(-1)!.telegramUserId = 9;
    await photo(e, 109, jpeg(), '', TOPIC, T(7));
    e.rows.push({ messageId: 110, topicId: TOPIC, text: '[photo]', fromUser: true, timestamp: T(7), sessionName: null });
    const { messages } = await read(e);
    expect(messages.map((m) => m.messageId)).toEqual([101, 102, 103, 104, 106, 107, 109]);
    expect(messages.at(-1)).toMatchObject({ text: '[photo]', joinedMessageIds: [110] });
    expect(messages.at(-1)!.attachments).toHaveLength(1);
  });

  it('with the mark of one album keep every caption on its own line', async () => {
    const e = await setup();
    await photo(e, 101, jpeg(), 'the left bed', TOPIC, T(1));
    await photo(e, 102, jpeg(), 'the right bed', TOPIC, T(2));
    for (const row of e.rows) (row as { albumId?: string }).albumId = '77';
    const { messages } = await read(e);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ text: 'the left bed\nthe right bed', joinedMessageIds: [102] });
  });

  it('at the edge of a page are whole on one side and absent on the other, and the page is not short', async () => {
    const e = await setup();
    text(e, 99, T(0));
    text(e, 100, T(1));
    await photo(e, 101, jpeg(), '', TOPIC, T(2));
    await photo(e, 102, jpeg(), '', TOPIC, T(2));
    text(e, 103, T(3));
    const newest = await read(e, '?limit=2');
    expect(newest.messages.map((m) => m.messageId)).toEqual([101, 103]);
    const first = newest.messages[0]!;
    expect(first.attachments).toHaveLength(2);
    for (const cursor of [`before=${Date.parse(first.timestamp)}`, `before=${Date.parse(first.timestamp)}&beforeMessageId=${first.messageId}`]) {
      expect((await read(e, `?limit=2&${cursor}`)).messages.map((m) => m.messageId)).toEqual([99, 100]);
    }
    expect((await read(e, `?limit=2&before=${Date.parse(T(3))}`)).messages.map((m) => m.messageId)).toEqual([100, 101]);
  });

  it('never make a page look like the start of the chat while older messages exist', async () => {
    const e = await setup();
    for (let i = 0; i < 24; i++) await photo(e, 200 + i, jpeg(), '', TOPIC, T(Math.floor(i / 6)));
    const { messages } = await read(e, '?limit=10');
    expect(messages).toHaveLength(10);
    expect(messages.at(-1)!.attachments).toHaveLength(6);
  });

  it('a second photo that comes later makes the same message grow', async () => {
    const e = await setup();
    await photo(e, 101, jpeg(), 'both beds', TOPIC, T(1));
    const before = await read(e, '?knownRows=');
    expect(before.messages.map((m) => m.messageId)).toEqual([101]);
    await photo(e, 102, jpeg(), '', TOPIC, T(1));
    const after = await read(e, `?knownRows=${before.changeFeed!.rowHashes.join(',')}`);
    expect(after.changeFeed!.rowHashes).toHaveLength(1);
    expect(after.messages.map((m) => [m.messageId, m.attachments.length])).toEqual([[101, 2]]);
  });
});
