/** never-silent-notice-delivery §2.3: an information push with a result, outside the approval filters. */
import { describe, it, expect, afterAll } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DeviceRegistry } from '../../src/core/MobileDeviceKeys.js';
import { MobilePushService, buildPayload, INFO_SUBJECT_TEXT, type ApnsAnswer, type ApnsTransport } from '../../src/core/MobilePush.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/mobile-push-notify-info.test.ts' }); });
const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KEY = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

function setup(opts: { answers?: ApnsAnswer[]; on?: boolean; cred?: boolean; phone?: boolean; receivesNotices?: boolean; fanOutCounted?: () => Promise<number> } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpush-info-'));
  dirs.push(dir);
  const clock = { t: Date.parse('2026-11-30T10:00:00Z') };
  const reg = new DeviceRegistry(dir, () => clock.t);
  if (opts.phone !== false) {
    const created = reg.createPending({ deviceName: 'iPhone', label: null, publicKey: crypto.randomBytes(65).toString('base64url'), host: 'h' });
    if (!created.ok) throw new Error('setup');
    reg.applyConfirm(created.device.id, { ok: true });
    reg.setPush(created.device.id, { token: 'a'.repeat(64), environment: 'sandbox', notifyTokenHash: 'b'.repeat(64), revision: 1 });
  }
  const sent: Array<Record<string, unknown>> = [];
  const answers = opts.answers ?? [];
  const transport: ApnsTransport = async (_e, _t, _h, body) => { sent.push(JSON.parse(body)); return answers.shift() ?? { status: 200 }; };
  const svc = new MobilePushService({
    stateDir: dir, registry: reg, agentId: 'echo', agentName: 'Echo', machineId: 'm1',
    enabled: () => opts.on !== false, credentials: () => (opts.cred === false ? null : { keyPem: KEY, keyId: 'KEY1', teamId: 'TEAM' }),
    transport, now: () => clock.t,
    receivesNotices: () => opts.receivesNotices !== false,
    canApprove: () => false,
    ...(opts.fanOutCounted ? { fanOutCounted: opts.fanOutCounted } : {}),
  });
  return { svc, sent, clock };
}

describe('MobilePushService.notifyInfo', () => {
  it('sends the fixed information text, with no approval subject, and reports it accepted', async () => {
    const c = setup();
    const r = await c.svc.notifyInfo('unanswered-message', 'never-silent:d1');
    expect(r).toMatchObject({ eligible: 1, accepted: 1, queued: 0, fannedTo: 0, deduped: false });
    expect(c.sent).toHaveLength(1);
    const p = c.sent[0] as { aps: { alert: { body: string } }; instar: Record<string, unknown> };
    expect(p.aps.alert.body).toBe(INFO_SUBJECT_TEXT['unanswered-message']);
    expect(p.instar.subject).toBeUndefined();
    expect(p.instar.kind).toBe('notice');
  });

  it('the info text makes no claim about who wrote the message', () => {
    expect(INFO_SUBJECT_TEXT['unanswered-message']).toMatch(/one of your conversations/);
    expect(INFO_SUBJECT_TEXT['unanswered-message']).not.toMatch(/you sent/i);
    const b = buildPayload('Echo', 'echo', 'd', { kind: 'notice', infoSubject: 'unanswered-message', count: 1 }) as { aps: { alert: { body: string } } };
    expect(b.aps.alert.body).toBe(INFO_SUBJECT_TEXT['unanswered-message']);
  });

  it('a second push inside the fold window is queued, not accepted', async () => {
    const c = setup();
    await c.svc.notifyInfo('unanswered-message', 'never-silent:d1');
    c.clock.t += 10_000;
    const r = await c.svc.notifyInfo('unanswered-message', 'never-silent:d2');
    expect(r).toMatchObject({ accepted: 0, queued: 1 });
  });

  it('the same dispatch key again is deduped', async () => {
    const c = setup();
    await c.svc.notifyInfo('unanswered-message', 'never-silent:d1');
    expect((await c.svc.notifyInfo('unanswered-message', 'never-silent:d1')).deduped).toBe(true);
  });

  it.each([
    ['push off', { on: false }, 'push-off'],
    ['no phone', { phone: false }, 'no-eligible-phone'],
    ['team phones only', { receivesNotices: false }, 'no-eligible-phone'],
    ['no APNs key', { cred: false }, 'no-credentials'],
  ] as const)('%s: nothing accepted, with a reason', async (_l, opts, reason) => {
    const c = setup(opts);
    const r = await c.svc.notifyInfo('unanswered-message', 'never-silent:x');
    expect(r.accepted).toBe(0);
    expect(r.reason).toBe(reason);
  });

  it('counts peers that took the fan-out', async () => {
    const c = setup({ phone: false, fanOutCounted: async () => 2 });
    const r = await c.svc.notifyInfo('unanswered-message', 'never-silent:x');
    expect(r.fannedTo).toBe(2);
  });
});
