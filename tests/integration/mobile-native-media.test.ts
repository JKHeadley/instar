/**
 * Media in app conversations over the real HTTP pipeline (docs/specs/mobile-native-chat-media.md,
 * increment 1): uploads through the production device authenticator (chunks signed over raw
 * bodies), a send with attachments, session lines, history with `originVerified` and `bytes`, the
 * download headers and ranges, the signed-record checks on each attachment field, redaction v2,
 * purge, app-reply files and app-media-path.
 */
import { describe, it, expect, afterAll, beforeAll, afterEach, vi } from 'vitest';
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
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { createMobileMediaRouter } from '../../src/server/mobileMediaRoutes.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import type { AppDispatchInput } from '../../src/core/appInboundDispatch.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { identityKeyLookup, loadMachineSigner } from '../../src/core/AppRecordSignatures.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { CHUNK_BYTES } from '../../src/core/appMediaTypes.js';
import { mediaDiskFloorBytes } from '../../src/core/AppMediaStore.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MobileChatRequestStore } from '../../src/core/MobileChatRequests.js';

const HOST = 'echo.example.dev';
const FIXTURE_VOLUME_BYTES = 2e12;
const dirs: string[] = [];
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.2.36', null); });
afterAll(() => {
  ProcessIntegrity.reset();
  for (const c of cleanups) c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/mobile-native-media.test.ts' });
});

const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const png = (n = 200) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(n)]);
const rid = () => `${Date.now()}-${crypto.randomUUID()}`;

async function setup(opts: {
  mediaEnabled?: boolean;
  freeDiskBytes?: number;
  transcribeVoice?: (p: string, t: string) => Promise<string>;
  transcribeDeadlineMs?: number;
  previewTool?: string | null;
} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mmedia-'));
  dirs.push(dir);
  await new MachineIdentityManager(dir).generateIdentity({ name: 'test machine' });
  const config = { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, authToken: 'tok-1', developmentAgent: true, mobilePairing: { multiRoute: { enabled: false }, native: { media: { enabled: opts.mediaEnabled ?? true } } }, sessions: {}, scheduler: {}, threadline: { ownerName: 'Justin' } };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => 'm1', isRecordingEnabled: () => true });
  const deps: MobilePairingDeps = { config: config as never, stateDir: dir, holdsLease: () => true };
  const pairing = new MobilePairingService(deps);
  // Keep the real request-store clock injectable across an expiry/restart fixture.
  pairing.useChatRequests(new MobileChatRequestStore(dir, () => Date.now()));
  pairing.nativeOn = true;
  cleanups.push(() => pairing.stop());
  const signer = loadMachineSigner(dir)!;
  const keyLookup = identityKeyLookup(dir);
  const keyLedger = new MobileDeviceKeyLedger({ stateDir: dir, signer, keyLookup });
  pairing.keyLedger = keyLedger;
  const dispatched: AppDispatchInput[] = [];
  const svc: AppConversationService = new AppConversationService({
    stateDir: dir, machineId: () => 'm1', registry, requests: pairing.chatRequests()!, holdsLease: () => true, ownerName: () => 'Justin',
    signer, keyLookup, keyLedger,
    mediaDiskSpace: () => ({ free: opts.freeDiskBytes ?? 1e12, total: FIXTURE_VOLUME_BYTES }),
    dispatch: () => async (input) => { dispatched.push(input); svc.channels.register(String(input.alias), 'sess-app'); return 'delivered'; },
    ...(opts.transcribeVoice ? { transcribeVoice: opts.transcribeVoice, voiceProviderName: () => 'groq' } : {}),
    ...(opts.previewTool !== undefined ? { mediaPreviewTool: opts.previewTool } : {}),
    ...(opts.transcribeDeadlineMs !== undefined ? { transcribeDeadlineMs: opts.transcribeDeadlineMs } : {}),
  });
  // As AgentServer wires it: server transcripts get the pairing service's inbound scan.
  const scanned: string[] = [];
  svc.setInboundScan((t) => { scanned.push(t); pairing.scanInbound(t); });
  const followUps: string[] = [];
  svc.setFollowUp((_alias, line) => { followUps.push(line); return true; });
  const bindAuth = createConversationBindAuth(dir);
  const ctx = {
    config, startTime: new Date(), scheduler: null, meshSelfId: 'm1',
    sessionManager: { listRunningSessions: () => [], killSession: () => true },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
    conversationRegistry: registry, conversationBindAuth: bindAuth, appConversations: svc,
  } as unknown as RouteContext;
  const keep = (req: unknown, _res: unknown, buf: Buffer) => { (req as { rawBody: Buffer }).rawBody = buf; };
  const app = express();
  app.use('/mobile/media/uploads', express.raw({ type: 'application/octet-stream', limit: '1mb', verify: keep }));
  app.use(express.json({ verify: keep }));
  app.use(authMiddleware(() => 'tok-1', 'echo', undefined, deviceAuthenticator(pairing)));
  app.use(createRoutes(ctx));
  app.use(createMobileConversationRouter({ config: config as never, pairing, service: svc, machineId: () => 'm1', now: () => Date.now(), mediaEnabled: opts.mediaEnabled ?? true }));
  app.use(createMobileMediaRouter({ pairing, service: svc, now: () => Date.now(), mediaEnabled: opts.mediaEnabled ?? true }));
  app.use(createMobilePairingRouter(pairing, deps, ctx));
  const dev = makeDevice();
  const c = pairing.devices.createPending({ deviceName: 'iPhone', label: null, publicKey: dev.publicKey, host: HOST });
  if (!c.ok) throw new Error('setup');
  const code = pairing.confirm.issue(c.device.id, Date.now() + 60_000);
  const e = { app, dir, svc, dev, deviceId: c.device.id, dispatched, pairing, bindAuth, registry, scanned, followUps };
  expect((await signed(e, 'POST', '/mobile/device/confirm', { code })).body.status).toBe('active');
  return e;
}
type Env = Awaited<ReturnType<typeof setup>>;

let tick = 0;
function signed(e: Pick<Env, 'app' | 'dev' | 'deviceId'>, method: 'GET' | 'POST' | 'PUT', p: string, body?: unknown, raw?: Buffer) {
  const payload = raw ?? (body === undefined ? undefined : Buffer.from(JSON.stringify(body)));
  const time = String(Date.now() + (tick++ % 1000));
  const sig = e.dev.sign(canonicalString(e.deviceId, HOST, method, p, time, payload));
  const base = method === 'GET' ? request(e.app).get(p) : method === 'PUT' ? request(e.app).put(p) : request(e.app).post(p);
  const q = base.set('X-Instar-Device', e.deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
  if (raw) return q.set('Content-Type', 'application/octet-stream').send(raw);
  return payload ? q.set('Content-Type', 'application/json').send(payload.toString()) : q;
}

const newConversation = async (e: Env) => (await signed(e, 'POST', '/mobile/conversations', { title: 'Plans', requestId: rid() })).body.conversationKey as string;

const describeFile = (bytes: Buffer, over: Record<string, unknown> = {}) => ({ size: bytes.length, sha256: sha(bytes), declaredKind: 'photo', declaredType: 'image/png', filename: 'holiday.png', ...over });

async function upload(e: Env, key: string, bytes: Buffer, over: Record<string, unknown> = {}): Promise<string> {
  const start = await signed(e, 'POST', '/mobile/media/uploads', { conversationRef: `app:${key}`, ...describeFile(bytes, over), requestId: rid() });
  expect(start.status).toBe(200);
  const id = start.body.uploadId as string;
  for (let i = 0; i * CHUNK_BYTES < bytes.length; i++) {
    const r = await signed(e, 'PUT', `/mobile/media/uploads/${id}/chunks/${i}`, undefined, bytes.subarray(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES));
    expect(r.status).toBe(200);
  }
  return id;
}

const sendFile = async (e: Env, key: string, bytes: Buffer, extra: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => {
  const uploadId = await upload(e, key, bytes, over);
  return signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'Look at this', requestId: rid(), attachments: [{ uploadId, ...describeFile(bytes, over), ...extra }] });
};

describe('uploads through the device authenticator', () => {
  it('a chunk carries a raw signed body; JSON to the chunk route and octet to other routes are refused with 415', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    const start = await signed(e, 'POST', '/mobile/media/uploads', { conversationRef: `app:${key}`, ...describeFile(bytes), requestId: rid() });
    expect(start.status, JSON.stringify(start.body)).toBe(200);
    const id = start.body.uploadId as string;
    expect((await signed(e, 'PUT', `/mobile/media/uploads/${id}/chunks/0`, { not: 'bytes' })).status).toBe(415);
    expect((await signed(e, 'POST', '/mobile/media/uploads', undefined, Buffer.from('x'))).status).toBe(415);
    expect((await signed(e, 'PUT', `/mobile/media/uploads/${id}/chunks/07`, undefined, bytes)).status).toBe(403);
    const ok = await signed(e, 'PUT', `/mobile/media/uploads/${id}/chunks/0`, undefined, bytes);
    expect(ok.status).toBe(200);
    expect(ok.body.state).toBe('complete');
  });

  it('reports the disk floor at upload start before any chunk request can be addressed', async () => {
    const e = await setup({ freeDiskBytes: mediaDiskFloorBytes(FIXTURE_VOLUME_BYTES) - 1 });
    const key = await newConversation(e);
    const bytes = png();
    const start = await signed(e, 'POST', '/mobile/media/uploads', {
      conversationRef: `app:${key}`, ...describeFile(bytes), requestId: rid(),
    });
    expect(start.status).toBe(507);
    expect(start.body).toMatchObject({ error: 'media-disk-floor' });
    expect(start.body.uploadId).toBeUndefined();

    // Reproduce what the old test saw when it tried to use the missing ID.
    const chunk = await signed(e, 'PUT', `/mobile/media/uploads/${start.body.uploadId}/chunks/0`, { not: 'bytes' });
    expect(chunk.status).toBe(403);
    expect(chunk.body).toMatchObject({ error: 'device-not-allowed' });
  });

  it('a bearer token cannot upload; a retry of the start answers the same upload; a changed field conflicts', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png(CHUNK_BYTES + 100);
    expect((await request(e.app).post('/mobile/media/uploads').set('Authorization', 'Bearer tok-1').send({})).status).toBe(403);
    const requestId = rid();
    const body = { conversationRef: `app:${key}`, ...describeFile(bytes), requestId };
    const a = await signed(e, 'POST', '/mobile/media/uploads', body);
    await signed(e, 'PUT', `/mobile/media/uploads/${a.body.uploadId}/chunks/0`, undefined, bytes.subarray(0, CHUNK_BYTES));
    const b = await signed(e, 'POST', '/mobile/media/uploads', body);
    expect(b.body.uploadId).toBe(a.body.uploadId);
    expect(b.body.received).toEqual([0]);
    expect((await signed(e, 'POST', '/mobile/media/uploads', { ...body, filename: 'other.png' })).status).toBe(409);
  });

  it('refuses control characters in an upload\'s name or type', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    for (const over of [{ filename: 'a\nb.png' }, { declaredType: 'image/png\r' }]) {
      const r = await signed(e, 'POST', '/mobile/media/uploads', { conversationRef: `app:${key}`, ...describeFile(bytes, over), requestId: rid() });
      expect(r.status).toBe(400);
    }
  });

  it('resumes after a dropped chunk, and an unknown upload answers 404 upload-unknown', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png(CHUNK_BYTES * 2 + 10);
    const a = await signed(e, 'POST', '/mobile/media/uploads', { conversationRef: `app:${key}`, ...describeFile(bytes), requestId: rid() });
    const id = a.body.uploadId as string;
    await signed(e, 'PUT', `/mobile/media/uploads/${id}/chunks/1`, undefined, bytes.subarray(CHUNK_BYTES, 2 * CHUNK_BYTES));
    const st = await signed(e, 'GET', `/mobile/media/uploads/${id}`);
    expect(st.body).toMatchObject({ received: [1], state: 'open' });
    expect((await signed(e, 'GET', `/mobile/media/uploads/${crypto.randomUUID()}`)).body.error).toBe('upload-unknown');
  });

  it('chunks draw on their own bucket, not the read allowance', async () => {
    const e = await setup();
    for (let i = 0; i < 240; i++) expect(e.pairing.deviceBucketOk(e.deviceId, 240)).toBe(true);
    expect(e.pairing.deviceBucketOk(e.deviceId, 240)).toBe(false);
    expect(e.pairing.deviceRateOk(e.deviceId)).toBe(true);
  });

  it('a full replay guard still admits an emergency stop while reads are refused', async () => {
    const e = await setup();
    const key = await newConversation(e);
    for (let i = 0; i < 2000; i++) e.pairing.replay.admit(e.deviceId, `filler-${i}`);
    expect((await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).status).toBe(429);
    const stop = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId: rid() });
    expect(stop.status).not.toBe(429);
  });
});

describe('sending media', () => {
  it('delivers paths to the session, keeps the signature and serves the bytes', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    const sent = await sendFile(e, key, bytes);
    expect(sent.status).toBe(200);
    expect(sent.body.deliveryState).toBe('delivered');
    const d = e.dispatched[0]!;
    expect(d.originVerdict).toBe('verified');
    const line = /^\[image:(.+)\]\nLook at this$/.exec(d.text);
    expect(line).not.toBeNull();
    expect(fs.readFileSync(line![1]!).equals(bytes)).toBe(true);

    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    const row = hist.body.messages[0];
    expect(row).toMatchObject({ originVerified: 'verified', text: 'Look at this' });
    expect(row.attachments[0]).toMatchObject({ kind: 'photo', mediaType: 'image/png', sha256: sha(bytes), bytes: 'verified' });
    expect(JSON.stringify(hist.body)).not.toContain(e.dir);

    const dl = await signed(e, 'GET', `/mobile/media/${sha(bytes)}?ref=app:${key}`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (x: Buffer) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(dl.status).toBe(200);
    expect((dl.body as Buffer).equals(bytes)).toBe(true);
    expect(dl.headers).toMatchObject({ 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, no-store', 'cross-origin-resource-policy': 'same-origin' });

    const sync = await signed(e, 'GET', `/mobile/chat/app/${key}/events`);
    expect(sync.body.events.find((x: { kind: string }) => x.kind === 'media-message')).toMatchObject({ originVerified: 'verified' });
    expect(sent.body.reclassified).toBeUndefined();
  });

  it('honors a range and refuses an impossible one', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    await sendFile(e, key, bytes);
    const p = `/mobile/media/${sha(bytes)}?ref=app:${key}`;
    const part = await signed(e, 'GET', p).set('Range', 'bytes=2-5').buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (x: Buffer) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(part.status).toBe(206);
    expect((part.body as Buffer).equals(bytes.subarray(2, 6))).toBe(true);
    expect(part.headers['content-range']).toBe(`bytes 2-5/${bytes.length}`);
    expect((await signed(e, 'GET', p).set('Range', 'bytes=999999-')).status).toBe(416);
  });

  it('a misdeclared file is delivered as a file and never served as what it claims', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const html = Buffer.from('<html><script>alert(1)</script></html>');
    const sent = await sendFile(e, key, html, {}, { declaredKind: 'photo', declaredType: 'image/png', filename: 'x.html' });
    expect(sent.status).toBe(200);
    expect(sent.body.reclassified).toEqual([0]);
    expect(e.dispatched[0]!.originVerdict).toBe('verified');
    expect(e.dispatched[0]!.text).toContain('[document:');
    const dl = await signed(e, 'GET', `/mobile/media/${sha(html)}?ref=app:${key}`);
    expect(dl.headers['content-type']).toMatch(/^application\/octet-stream/);
    expect(dl.headers['content-disposition']).toMatch(/^attachment; filename="x"$/);
  });

  it('a hash the named conversation does not reference answers the same 404 as one nobody holds', async () => {
    const e = await setup();
    const a = await newConversation(e);
    const b = await newConversation(e);
    const bytes = png();
    await sendFile(e, a, bytes);
    const held = await signed(e, 'GET', `/mobile/media/${sha(bytes)}?ref=app:${b}`);
    const nobody = await signed(e, 'GET', `/mobile/media/${'c'.repeat(64)}?ref=app:${b}`);
    expect(held.status).toBe(404);
    expect(held.body).toEqual(nobody.body);
  });

  it('a revoked device is refused at once', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    await sendFile(e, key, bytes);
    expect(e.pairing.devices.revoke(e.deviceId)).toBe(true);
    expect((await signed(e, 'GET', `/mobile/media/${sha(bytes)}?ref=app:${key}`)).status).toBe(401);
  });

  it('a body that does not match its upload, or names one twice, is refused', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    const uploadId = await upload(e, key, bytes);
    const mismatch = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'x', requestId: rid(), attachments: [{ uploadId, ...describeFile(bytes, { filename: 'renamed.png' }) }] });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body).toMatchObject({ error: 'attachment-mismatch', index: 0 });
    const send = () => signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'x', requestId: rid(), attachments: [{ uploadId, ...describeFile(bytes) }] });
    expect((await send()).status).toBe(200);
    expect((await send()).body.error).toBe('upload-already-sent');
  });

  it('a retried send answers the recorded result and appends nothing', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    const uploadId = await upload(e, key, bytes);
    const body = { text: 'once', requestId: rid(), attachments: [{ uploadId, ...describeFile(bytes) }] };
    const a = await signed(e, 'POST', `/mobile/chat/app/${key}`, body);
    const b = await signed(e, 'POST', `/mobile/chat/app/${key}`, body);
    expect(b.body.messageId).toBe(a.body.messageId);
    expect(e.dispatched).toHaveLength(1);
  });

  it('refuses a record that would not fit, before any upload is claimed', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const uploads: Array<Record<string, unknown>> = [];
    for (let i = 0; i < 10; i++) {
      const bytes = png();
      const over = { filename: `${String(i)}${'n'.repeat(250)}.png` };
      const uploadId = await upload(e, key, bytes, over);
      uploads.push({ uploadId, ...describeFile(bytes, over), transcript: 'word '.repeat(799) });
    }
    const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'x'.repeat(4000), requestId: rid(), attachments: uploads });
    expect(r.status).toBe(413);
    expect(r.body.error).toBe('message-too-large');
    expect(e.svc.media.getUpload(uploads[0]!.uploadId as string)!.state).toBe('complete');
  });

  it('a Telegram send with an empty file list is refused, never stored without its files', async () => {
    // Files into Telegram topics are covered end to end in mobile-media-to-platform.test.ts.
    const e = await setup();
    const r = await signed(e, 'POST', '/mobile/chat/77', { text: 'x', requestId: rid(), attachments: [] });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('bad-attachments');
  });

  it('with media off, a Telegram send with files is refused as media-target-unsupported', async () => {
    const e = await setup({ mediaEnabled: false });
    const r = await signed(e, 'POST', '/mobile/chat/77', { text: 'x', requestId: rid(), attachments: [] });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('media-target-unsupported');
  });

  it('an exact emergency stop with attachments still stops', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const r = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'stop everything', requestId: rid(), attachments: [{ bad: true }] });
    expect(r.status).toBe(200);
    expect(r.body.outcome).toBe('sentinel-kill');
  });
});

describe('small copies of pictures', () => {
  const SMALL = Buffer.from('a small copy');
  /** Stands in for the Mac's program: says the size, writes a small copy, and keeps count. */
  function program(width: number, act = `for last; do :; done; printf 'a small copy' > "$last"`) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'small-')); dirs.push(dir);
    const at = path.join(dir, 'shrink');
    fs.writeFileSync(at, `#!/bin/sh\nif [ "$1" = -g ]; then echo "  pixelWidth: ${width}"; echo "  pixelHeight: 10"; exit 0; fi\necho made >> "$0.log"\n${act}\n`, { mode: 0o755 });
    return { at, made: () => (fs.existsSync(`${at}.log`) ? fs.readFileSync(`${at}.log`, 'utf8').trim().split('\n').length : 0) };
  }
  const copies = (e: Env) => { const at = path.join(e.svc.media.root, 'previews'); return fs.existsSync(at) ? fs.readdirSync(at).filter((n) => n.endsWith('.jpg')) : []; };
  const get = (e: Env, key: string, bytes: Buffer, more = '&preview=1') => signed(e, 'GET', `/mobile/media/${sha(bytes)}?ref=app:${key}${more}`);

  it('a list of messages gets a small copy, made once; without the word for it the picture itself comes', async () => {
    const tool = program(3000);
    const e = await setup({ previewTool: tool.at });
    const key = await newConversation(e);
    const bytes = png(4000);
    await sendFile(e, key, bytes);
    const [a, b] = await Promise.all([get(e, key, bytes), get(e, key, bytes)]);
    for (const r of [a, b, await get(e, key, bytes).set('Range', 'bytes=0-3')]) {
      expect(r.status).toBe(200);
      expect(r.headers).toMatchObject({ 'x-instar-media-variant': 'preview', 'x-instar-media-sha256': sha(SMALL), 'content-type': 'image/jpeg', 'accept-ranges': 'none', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
      expect(Buffer.from(r.body).equals(SMALL)).toBe(true);
    }
    expect(tool.made()).toBe(1);
    const whole = await get(e, key, bytes, '');
    expect(whole.headers['x-instar-media-variant']).toBeUndefined();
    expect(Buffer.from(whole.body).equals(bytes)).toBe(true);
  });

  it.each([
    ['this machine has no program for it', () => null, 'image/png'],
    ['the program fails', () => program(3000, 'exit 1').at, 'image/png'],
    ['the picture is small already', () => program(800).at, 'image/png'],
    ['the small copy would not be smaller', () => program(3000, `for last; do :; done; head -c 9000 /dev/zero > "$last"`).at, 'image/png'],
    ['a moving picture', () => program(3000).at, 'image/gif'],
  ])('the picture itself comes when %s', async (_why, tool, type) => {
    const e = await setup({ previewTool: tool() });
    const key = await newConversation(e);
    const bytes = type === 'image/gif' ? Buffer.concat([Buffer.from('GIF89a'), crypto.randomBytes(4000)]) : png(4000);
    await sendFile(e, key, bytes, {}, { declaredType: type });
    const r = await get(e, key, bytes);
    expect(r.status).toBe(200);
    expect(r.headers).toMatchObject({ 'content-type': type, 'accept-ranges': 'bytes' });
    expect(r.headers['x-instar-media-variant']).toBeUndefined();
    expect(Buffer.from(r.body).equals(bytes)).toBe(true);
  });

  it('a program that took too long is asked again later, not only after a restart', async () => {
    const tool = program(3000, `[ -e "$0.later" ] || { : > "$0.later"; exec sleep 30; }; for last; do :; done; printf 'a small copy' > "$last"`);
    const e = await setup({ previewTool: tool.at });
    const times = Object.assign(e.svc.media.previews?.times ?? {}, { tool: 2000, patience: 30_000 });
    const key = await newConversation(e);
    const bytes = png(4000);
    await sendFile(e, key, bytes);
    expect(Buffer.from((await get(e, key, bytes)).body).equals(bytes)).toBe(true);
    expect((await get(e, key, bytes)).headers['x-instar-media-variant']).toBeUndefined();
    expect(tool.made()).toBe(1); // within the pause it is not asked at all
    // The next picture has no pause after its own time limit.
    SafeFsExecutor.safeRmSync(`${tool.at}.later`, { force: true, operation: 'tests/integration/mobile-native-media.test.ts' });
    times.again = 0;
    const next = png(4000);
    await sendFile(e, key, next);
    expect(Buffer.from((await get(e, key, next)).body).equals(next)).toBe(true);
    expect((await get(e, key, next)).headers['x-instar-media-variant']).toBe('preview');
  }, 20_000);

  it('after one reader waited in vain nobody waits, until a copy was made in time again', async () => {
    const tool = program(3000, `while [ ! -e "$0.go" ]; do sleep 0.05; done; for last; do :; done; printf 'a small copy' > "$last"`);
    const e = await setup({ previewTool: tool.at });
    const times = Object.assign(e.svc.media.previews?.times ?? {}, { tool: 60_000, patience: 50 });
    const key = await newConversation(e);
    const [one, two, three] = [png(4000), png(4000), png(4000)];
    for (const b of [one, two, three]) await sendFile(e, key, b);
    expect(Buffer.from((await get(e, key, one)).body).equals(one)).toBe(true);
    // The program still hangs. A reader who waited now would wait longer than this case may run.
    times.patience = 60_000;
    expect(Buffer.from((await get(e, key, two)).body).equals(two)).toBe(true);
    fs.writeFileSync(`${tool.at}.go`, '');
    await vi.waitFor(() => expect(copies(e)).toHaveLength(2), { timeout: 10_000 });
    expect((await get(e, key, three)).headers['x-instar-media-variant']).toBe('preview');
  }, 20_000);

  it('with the disk nearly full no new copy is made, and those that are there still come', async () => {
    const tool = program(3000);
    const e = await setup({ previewTool: tool.at });
    const key = await newConversation(e);
    const [had, fresh] = [png(4000), png(4000)];
    for (const b of [had, fresh]) await sendFile(e, key, b);
    expect((await get(e, key, had)).headers['x-instar-media-variant']).toBe('preview');
    vi.spyOn(e.svc.media, 'belowDiskFloor').mockReturnValue(true);
    expect((await get(e, key, had)).headers['x-instar-media-variant']).toBe('preview');
    expect(Buffer.from((await get(e, key, fresh)).body).equals(fresh)).toBe(true);
    expect(tool.made()).toBe(1);
  });

  it('a small copy follows the rights of its picture and goes with it', async () => {
    const e = await setup({ previewTool: program(3000).at });
    const [key, other] = [await newConversation(e), await newConversation(e)];
    const bytes = png(4000);
    await sendFile(e, key, bytes);
    expect((await get(e, key, bytes)).headers['x-instar-media-variant']).toBe('preview');
    const held = await get(e, other, bytes);
    expect(held.status).toBe(404);
    expect(held.body).toEqual((await get(e, other, png())).body);
    expect(copies(e)).toEqual([`${sha(bytes)}.jpg`]);
    e.svc.applyDelete(e.deviceId, rid(), key);
    expect((await get(e, key, bytes)).status).toBe(404);
    expect((await signed(e, 'POST', '/mobile/media/purge', { conversationKeys: [key], requestId: rid() })).body).toMatchObject({ purged: 1 });
    expect(copies(e)).toEqual([]);
  });
});

describe('signed records with media', () => {
  const storedFile = (e: Env) => {
    const dir = path.join(e.dir, 'app-conversations');
    return fs.readdirSync(dir).filter((n) => n.endsWith('.jsonl')).map((n) => path.join(dir, n)).find((f) => fs.readFileSync(f, 'utf8').includes('media-message'))!;
  };

  it.each([
    ['sha256', (a: Record<string, unknown>) => { a.sha256 = 'd'.repeat(64); }],
    ['size', (a: Record<string, unknown>) => { a.size = 7; }],
    ['declaredKind', (a: Record<string, unknown>) => { a.declaredKind = 'file'; }],
    ['declaredType', (a: Record<string, unknown>) => { a.declaredType = 'text/plain'; }],
    ['filename', (a: Record<string, unknown>) => { a.filename = 'other.png'; }],
    ['transcript', (a: Record<string, unknown>) => { a.transcript = 'something else'; }],
  ])('a changed stored %s reads failed', async (_n, change) => {
    const e = await setup();
    const key = await newConversation(e);
    await sendFile(e, key, png(), { transcript: 'said words' });
    const file = storedFile(e);
    const lines = fs.readFileSync(file, 'utf8').split('\n').map((l) => {
      if (!l.includes('media-message')) return l;
      const ev = JSON.parse(l) as { attachments: Array<Record<string, unknown>> };
      change(ev.attachments[0]!);
      return JSON.stringify(ev);
    });
    fs.writeFileSync(file, lines.join('\n'));
    e.svc.store.rebuildIndex();
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages[0].originVerified).toBe('failed');
  });

  it('the effective kind and media type are not part of the check', async () => {
    const e = await setup();
    const key = await newConversation(e);
    await sendFile(e, key, png());
    const file = storedFile(e);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"kind":"photo"', '"kind":"file"'));
    e.svc.store.rebuildIndex();
    expect((await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).body.messages[0].originVerified).toBe('verified');
  });

  it('an invite in a transcript or filename is removed everywhere, and the record reads redacted', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const inTranscript = `tlinv1:${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(12).toString('base64url')}`;
    const inName = `tlinv1:${crypto.randomBytes(9).toString('base64url')}.${crypto.randomBytes(9).toString('base64url')}`;
    const sent = await sendFile(e, key, png(), { transcript: `use ${inTranscript} please` }, { filename: `${inName}.png`, declaredKind: 'voice' });
    expect(sent.body.redacted).toBe(true);
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    const row = hist.body.messages[0];
    expect(row.originVerified).toBe('redacted');
    expect(row.attachments[0].transcript).toBe('use [pairing invite removed] please');
    expect(row.attachments[0].filename).toContain('[pairing invite removed]');
    expect(e.dispatched[0]!.text).not.toContain('tlinv1:');
  });

  it('a changed attachment on a redacted record reads failed through the v2 payload', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const token = `tlinv1:${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(12).toString('base64url')}`;
    await sendFile(e, key, png(), { transcript: `use ${token}` });
    const file = storedFile(e);
    expect(fs.readFileSync(file, 'utf8')).toContain('"v":2');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"filename":"holiday.png"', '"filename":"other.png"'));
    e.svc.store.rebuildIndex();
    expect((await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).body.messages[0].originVerified).toBe('failed');
  });
});

describe('server voice transcripts (§4.5.1)', () => {
  const m4a = () => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypM4A '), crypto.randomBytes(600)]);
  const voiceOver = { declaredKind: 'voice', declaredType: 'audio/mp4', filename: 'note.m4a' };

  it('a voice note without a phone transcript: stored as its own event, scrubbed and scanned, shown on the attachment, signature untouched', async () => {
    const invite = `tlinv1:${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(12).toString('base64url')}`;
    const e = await setup({ transcribeVoice: async () => `the code is ${invite} ok` });
    const key = await newConversation(e);
    const sent = await sendFile(e, key, m4a(), {}, voiceOver);
    expect(sent.status).toBe(200);
    expect(sent.body.redacted).toBeUndefined(); // the phone's signed body had nothing removed
    const d = e.dispatched[0]!;
    expect(d.originVerdict).toBe('verified');
    expect(d.text).toMatch(/^\[voice:.+\] the code is \[pairing invite removed\] ok\nLook at this$/);
    expect(e.scanned.some((t) => t.includes(invite))).toBe(true);

    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    const row = hist.body.messages[0];
    expect(row.originVerified).toBe('verified');
    expect(row.attachments[0].transcript).toBeUndefined();
    expect(row.attachments[0].serverTranscript).toMatchObject({ text: 'the code is [pairing invite removed] ok', provider: 'groq', machineId: 'm1', signed: false });
    expect(JSON.stringify(hist.body)).not.toContain('tlinv1:');

    const sync = await signed(e, 'GET', `/mobile/chat/app/${key}/events`);
    expect(sync.body.events.find((x: { kind: string }) => x.kind === 'transcript')).toMatchObject({ kind: 'transcript', provider: 'groq', text: 'the code is [pairing invite removed] ok' });
    expect(sync.body.events.find((x: { kind: string }) => x.kind === 'media-message')).toMatchObject({ originVerified: 'verified' });
  });

  it('a phone transcript stays the signed transcript; the server makes none', async () => {
    let calls = 0;
    const e = await setup({ transcribeVoice: async () => { calls++; return 'server words'; } });
    const key = await newConversation(e);
    await sendFile(e, key, m4a(), { transcript: 'phone words' }, voiceOver);
    expect(calls).toBe(0);
    const row = (await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).body.messages[0];
    expect(row.attachments[0]).toMatchObject({ transcript: 'phone words' });
    expect(row.attachments[0].serverTranscript).toBeUndefined();
    expect(row.originVerified).toBe('verified');
  });

  it('a late transcript: dispatched without it, then stored as late and sent as one follow-up line', async () => {
    const e = await setup({ transcribeVoice: () => new Promise((r) => setTimeout(() => r('arrived afterwards'), 80)), transcribeDeadlineMs: 20 });
    const key = await newConversation(e);
    const sent = await sendFile(e, key, m4a(), {}, voiceOver);
    expect(sent.body.deliveryState).toBe('delivered');
    expect(e.dispatched[0]!.text).toContain('(transcript not ready after 60 s; it follows in a separate line, and the audio file is at that path)');
    await new Promise((r) => setTimeout(r, 160));
    expect(e.followUps).toHaveLength(1);
    expect(e.followUps[0]).toMatch(/\[voice transcript ready: .+\] \(for the message "Look at this"\) arrived afterwards$/);
    const row = (await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).body.messages[0];
    expect(row.attachments[0].serverTranscript).toMatchObject({ text: 'arrived afterwards', late: true, signed: false });
    expect(row.originVerified).toBe('verified');
  });

  it('a transcript a peer stored without scrubbing reaches the device scrubbed, in history and in sync', async () => {
    const e = await setup({ transcribeVoice: async () => { throw new Error('unused'); } });
    const key = await newConversation(e);
    await sendFile(e, key, m4a(), { transcript: 'phone' }, voiceOver); // no server transcription
    const row0 = (await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).body.messages[0];
    const invite = `tlinv1:${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(12).toString('base64url')}`;
    const { validateAppEvent, transcriptEventId } = await import('../../src/core/AppConversationStore.js');
    const aid = row0.attachments[0].attachmentId as string;
    e.svc.ingestReplicated([validateAppEvent({
      eventId: transcriptEventId(aid, 'peer'), kind: 'transcript', conversationKey: key, messageId: row0.messageId, attachmentId: aid,
      text: `join ${invite}\n/desktop 12 345678`, provider: 'groq', at: new Date().toISOString(), machineId: 'peer',
    })]);
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.body.messages[0].attachments[0].serverTranscript.text).toBe('join [pairing invite removed]\n[desktop code removed]');
    expect(hist.body.messages[0].originVerified).toBe('verified');
    const sync = await signed(e, 'GET', `/mobile/chat/app/${key}/events`);
    expect(JSON.stringify(sync.body)).not.toContain('tlinv1:');
    expect(JSON.stringify(hist.body)).not.toContain('tlinv1:');
  });

  it('a failing provider: an honest line, nothing stored, and the history shows no transcript', async () => {
    const e = await setup({ transcribeVoice: async () => { throw new Error('Transcription API error (502)'); } });
    const key = await newConversation(e);
    await sendFile(e, key, m4a(), {}, voiceOver);
    expect(e.dispatched[0]!.text).toMatch(/\(transcription unavailable: the transcription service failed; the audio file is at that path\)/);
    const row = (await signed(e, 'GET', `/mobile/chat/app/${key}/messages`)).body.messages[0];
    expect(row.attachments[0].serverTranscript).toBeUndefined();
  });
});

describe('purge', () => {
  it('refuses a live conversation, then removes the bytes of a deleted one and keeps the record', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    await sendFile(e, key, bytes);
    const live = await signed(e, 'POST', '/mobile/media/purge', { conversationKeys: [key], requestId: rid() });
    expect(live.status).toBe(409);
    expect(live.body.error).toBe('conversation-live');
    await signed(e, 'DELETE' as never, `/mobile/conversations/${key}`, undefined).catch(() => undefined);
    e.svc.applyDelete(e.deviceId, rid(), key);
    expect(e.svc.media.locateBlob(sha(bytes))).toContain('deleted');
    const requestId = rid();
    const done = await signed(e, 'POST', '/mobile/media/purge', { conversationKeys: [key], requestId });
    expect(done.body).toMatchObject({ ok: true, purged: 1 });
    expect(e.svc.media.locateBlob(sha(bytes))).toBeNull();
    const again = await signed(e, 'POST', '/mobile/media/purge', { conversationKeys: [key], requestId });
    expect(again.body.purged).toBe(1);
  });

  it('batches a large purge and resumes it after a crash, merging repeated batches away', async () => {
    const e = await setup();
    const key = '33333333-3333-4333-8333-333333333333';
    e.svc.store.append({ eventId: 'c', kind: 'created', conversationKey: key, title: 'x', at: new Date().toISOString(), machineId: 'm1' });
    const ids = Array.from({ length: 1200 }, (_, i) => sha(`a${i}`));
    const first = e.svc.applyPurge('d', 'r', { [`app:${key}`]: ids });
    const repeat = e.svc.applyPurge('d', 'r', { [`app:${key}`]: ids });
    expect(first.purged).toBe(1200);
    expect(repeat.purged).toBe(1200);
    expect(e.svc.store.syncEvents(key, null, 100).events.filter((x) => x.kind === 'purge')).toHaveLength(3);
  });
});

describe('the agent side', () => {
  async function bound(e: Env, key: string) {
    const alias = e.registry.appAliasFor(key)!;
    return { alias, token: e.bindAuth.mint('sess-app', [alias]) as string };
  }

  it('a reply with a file round-trips, with and without a caption, and reads back to the phone', async () => {
    const e = await setup();
    const key = await newConversation(e);
    await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'send the report', requestId: rid() });
    const { alias, token } = await bound(e, key);
    const report = path.join(e.svc.media.outboxDir, 'report.pdf');
    fs.writeFileSync(report, '%PDF-1.7 the report body');
    const r = await request(e.app).post('/app/session-reply').set('Authorization', 'Bearer tok-1').set('X-Instar-Bind-Token', token)
      .send({ conversationId: alias, text: '', files: [{ path: report }] });
    expect(r.status).toBe(200);
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    const row = hist.body.messages.at(-1);
    expect(row).toMatchObject({ role: 'agent', originVerified: 'none' });
    expect(row.attachments[0]).toMatchObject({ kind: 'file', mediaType: 'application/pdf', filename: 'report.pdf', bytes: 'verified' });
    const dl = await signed(e, 'GET', `/mobile/media/${row.attachments[0].sha256}?ref=app:${key}`);
    expect(dl.headers['content-type']).toMatch(/^application\/pdf/);
    // The exact repeat is suppressed; the reservation does not leak.
    const dup = await request(e.app).post('/app/session-reply').set('Authorization', 'Bearer tok-1').set('X-Instar-Bind-Token', token)
      .send({ conversationId: alias, text: '', files: [{ path: report }] });
    expect(dup.body.suppressed).toBe(true);
    expect(e.svc.media.reservedBytes()).toBe(0);
  });

  it('refuses a key-material path', async () => {
    const e = await setup();
    const key = await newConversation(e);
    await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'hi', requestId: rid() });
    const { alias, token } = await bound(e, key);
    const secret = path.join(e.dir, '.ssh', 'id_ed25519');
    fs.mkdirSync(path.dirname(secret));
    fs.writeFileSync(secret, 'key');
    const r = await request(e.app).post('/app/session-reply').set('Authorization', 'Bearer tok-1').set('X-Instar-Bind-Token', token)
      .send({ conversationId: alias, text: 'here', files: [{ path: secret }] });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('key-material');
  });

  it('app-media-path makes a copy on demand, for the bound conversation only', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const other = await newConversation(e);
    const bytes = png();
    const sent = await sendFile(e, key, bytes);
    await signed(e, 'POST', `/mobile/chat/app/${other}`, { text: 'hi', requestId: rid() });
    const a = await bound(e, key);
    const b = await bound(e, other);
    const hist = await signed(e, 'GET', `/mobile/chat/app/${key}/messages`);
    const id = hist.body.messages[0].attachments[0].attachmentId as string;
    SafeFsExecutor.safeRmSync(path.dirname(/\[image:(.+)\]/.exec(e.dispatched[0]!.text)![1]!), { recursive: true, force: true, operation: 'tests/integration/mobile-native-media.test.ts' });
    const r = await request(e.app).get(`/app/media-path/${id}?conversationId=${a.alias}`).set('Authorization', 'Bearer tok-1').set('X-Instar-Bind-Token', a.token);
    expect(r.status).toBe(200);
    expect(fs.readFileSync(r.body.path).equals(bytes)).toBe(true);
    const crossed = await request(e.app).get(`/app/media-path/${id}?conversationId=${b.alias}`).set('Authorization', 'Bearer tok-1').set('X-Instar-Bind-Token', b.token);
    expect(crossed.status).toBe(404);
    expect(sent.status).toBe(200);
  });
});

describe('with the feature off', () => {
  it('the media routes answer 503, a send with attachments 400 and the reply 503', async () => {
    const e = await setup({ mediaEnabled: false });
    const key = await newConversation(e);
    const start = await signed(e, 'POST', '/mobile/media/uploads', { conversationRef: `app:${key}`, ...describeFile(png()), requestId: rid() });
    expect(start.status).toBe(503);
    expect(start.body.error).toBe('media-off');
    // Every warning carries a path to act: the one-tap turn-on the app shows under the refusal.
    const action = { kind: 'team-switch-on', setting: 'files', label: 'Turn on files', method: 'POST', path: '/mobile/team/switches/turn-on', configPath: 'mobilePairing.native.media.enabled' };
    expect(start.body.action).toEqual(action);
    const send = await signed(e, 'POST', `/mobile/chat/app/${key}`, { text: 'x', requestId: rid(), attachments: [{ uploadId: 'u' }] });
    expect(send.status).toBe(400);
    expect(send.body.error).toBe('media-off');
    expect(send.body.action).toEqual(action);
    expect((await signed(e, 'POST', '/mobile/media/purge', { conversationKeys: ['telegram:5'], requestId: rid() })).status).toBe(200);
  });
});


describe('durable browser outbox — upload reservation foundation', () => {
  afterEach(() => vi.restoreAllMocks());

  it('refuses a failed or full request reservation before allocating any upload', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    const body = { conversationRef: `app:${key}`, ...describeFile(bytes), requestId: rid() };
    const allocate = vi.spyOn(e.svc.media, 'startUpload');
    const reserve = vi.spyOn(e.svc.deps.requests, 'reserve');
    reserve.mockImplementationOnce(() => { throw new Error('fixture disk failure'); });
    const failed = await signed(e, 'POST', '/mobile/media/uploads', body);
    expect(failed.status).toBe(503);
    expect(allocate).not.toHaveBeenCalled();
    reserve.mockReturnValueOnce({ kind: 'full' });
    const full = await signed(e, 'POST', '/mobile/media/uploads', body);
    expect(full.status).toBe(429);
    expect(allocate).not.toHaveBeenCalled();
    const accepted = await signed(e, 'POST', '/mobile/media/uploads', body);
    expect(accepted.status).toBe(200);
    expect(allocate).toHaveBeenCalledTimes(1);
  });

  it('holds failed durable finish across request-store reopening without a second upload allocation', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const body = { conversationRef: `app:${key}`, ...describeFile(png()), requestId: rid() };
    const allocate = vi.spyOn(e.svc.media, 'startUpload');
    vi.spyOn(e.svc.deps.requests, 'finish').mockReturnValueOnce(false);
    const uncertain = await signed(e, 'POST', '/mobile/media/uploads', body);
    expect(uncertain.status).toBe(409);
    expect(uncertain.body.error).toBe('outcome-unknown');
    expect(uncertain.body.detail).not.toContain('new request');
    expect(allocate).toHaveBeenCalledTimes(1);
    const reopened = new MobileChatRequestStore(e.dir);
    e.svc.deps.requests = reopened;
    e.pairing.useChatRequests(reopened);
    const repeated = await signed(e, 'POST', '/mobile/media/uploads', body);
    expect(repeated.status).toBe(409);
    expect(repeated.body.error).toBe('outcome-unknown');
    expect(allocate).toHaveBeenCalledTimes(1);
  });

  it('keeps a possibly allocated start unknown when allocation throws after its effect', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const body = { conversationRef: `app:${key}`, ...describeFile(png()), requestId: rid() };
    const original = e.svc.media.startUpload.bind(e.svc.media);
    const allocate = vi.spyOn(e.svc.media, 'startUpload').mockImplementationOnce((input) => {
      original(input);
      throw new Error('fixture crash after allocation');
    });
    expect((await signed(e, 'POST', '/mobile/media/uploads', body)).body.error).toBe('outcome-unknown');
    expect((await signed(e, 'POST', '/mobile/media/uploads', body)).body.error).toBe('outcome-unknown');
    expect(allocate).toHaveBeenCalledTimes(1);
  });

  it('never reallocates a lost-ack upload after its original request record expires and is pruned', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const before = Date.now();
    const body = { conversationRef: `app:${key}`, ...describeFile(png()), requestId: `${before}-${crypto.randomUUID()}` };
    const allocate = vi.spyOn(e.svc.media, 'startUpload');
    expect((await signed(e, 'POST', '/mobile/media/uploads', body)).status).toBe(200);
    vi.spyOn(Date, 'now').mockReturnValue(before + 25 * 60 * 60_000);
    const replay = await signed(e, 'POST', '/mobile/media/uploads', body);
    expect(replay.status).toBe(400);
    expect(replay.body.error).toBe('request-id-too-old');
    expect(e.svc.deps.requests.get(e.deviceId, body.requestId)).toBeNull();
    expect(allocate).toHaveBeenCalledTimes(1);
  });

  it('answers an accepted final send from its request result before checking expired upload state', async () => {
    const e = await setup();
    const key = await newConversation(e);
    const bytes = png();
    const uploadId = await upload(e, key, bytes);
    const body = { text: 'same accepted file', requestId: rid(), attachments: [{ uploadId, ...describeFile(bytes) }] };
    const accepted = await signed(e, 'POST', `/mobile/chat/app/${key}`, body);
    expect(accepted.status).toBe(200);
    expect(accepted.body.messageId).toBeTypeOf('string');
    const getUpload = e.svc.media.getUpload.bind(e.svc.media);
    vi.spyOn(e.svc.media, 'getUpload').mockImplementation((id) => {
      const row = getUpload(id);
      return row ? { ...row, state: 'expired' } : null;
    });
    const replay = await signed(e, 'POST', `/mobile/chat/app/${key}`, body);
    expect(replay.status).toBe(200);
    expect(replay.body.messageId).toBe(accepted.body.messageId);
    expect(e.dispatched).toHaveLength(1);
  });
});
