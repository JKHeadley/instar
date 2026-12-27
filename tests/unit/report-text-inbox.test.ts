/**
 * The collecting agent's side of approved report texts: what is kept, what is refused,
 * what a withdrawal leaves, and that no gate, inbox or stranger gets round the seal. Every report here is invented.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MessageEncryptor } from '../../src/threadline/client/MessageEncryptor.js';
import { InboundMessageGate } from '../../src/threadline/InboundMessageGate.js';
import { ListenerDaemon } from '../../src/threadline/listener-daemon.js';
import { encodePlaintextPayload } from '../../src/threadline/autoAck.js';
import { generateIdentityKeyPair } from '../../src/threadline/ThreadlineCrypto.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { unixSocketPath } from '../../src/core/unixSocketPath.js';

type Wire = typeof import('../../src/threadline/reportTextWire.js');
type Inbox = InstanceType<typeof import('../../src/threadline/ReportTextInbox.js').ReportTextInbox>;
const DAY = 86_400_000;
const START = Date.parse('2030-01-01T10:00:00.000Z');

const agent = () => {
  const kp = generateIdentityKeyPair();
  const encryptor = new MessageEncryptor(kp.privateKey, kp.publicKey);
  return { ...kp, encryptor, keyHex: kp.publicKey.toString('hex'), fp: encryptor.fingerprint };
};

describe('approved report texts: the receiving side', () => {
  let dir: string; let now: number; let wire: Wire; let inbox: Inbox; let open: () => Inbox;
  const sender = agent(); const other = agent(); const us = agent();
  const id = (n: number) => `fb-${String(n).padStart(8, '0')}-0a1`;
  const report = (n: number, over: Record<string, unknown> = {}) => {
    const words = { title: 'An invented title', text: 'An invented wish for a greener button.', use: 'People read it. An AI does not.', aiMayRead: false };
    return { reportId: id(n), ...words, digest: wire.approvalDigest(words), type: 'feature', instarVersion: '9.9.9', expiresAt: new Date(now + 7 * DAY).toISOString(), ...over };
  };
  const files = () => (fs.existsSync(inbox.dir) ? fs.readdirSync(inbox.dir) : []);
  const onDisk = () => files().map((f) => fs.readFileSync(path.join(inbox.dir, f), 'utf8')).join('\n');

  beforeEach(async () => {
    wire = await import('../../src/threadline/reportTextWire.js');
    const { ReportTextInbox } = await import('../../src/threadline/ReportTextInbox.js');
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-texts-')); now = START;
    open = () => new ReportTextInbox(dir, () => now);
    inbox = open();
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/report-text-inbox.test.ts' }); });

  it('lists what is held, newest first: a report taken back is gone, a record nobody can read is counted', () => {
    expect([inbox.hasRecords(), inbox.kept()]).toEqual([false, { texts: [], more: false, unreadable: 0 }]);
    for (const n of [1, 2, 3, 4]) { inbox.take(n === 3 ? other.fp : sender.fp, wire.REPORT_TEXT_OP, report(n)); now += 1000; }
    inbox.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(2), digest: report(2).digest });
    fs.writeFileSync(path.join(inbox.dir, `${sender.fp}.${id(1)}.json`), '{');
    const { texts, ...rest } = inbox.kept();
    expect(texts.map((t) => [t.from, t.reportId, t.title])).toEqual([[sender.fp, id(4), 'An invented title'], [other.fp, id(3), 'An invented title']]);
    expect(rest).toEqual({ more: false, unreadable: 1 });
    expect(inbox.kept(1)).toMatchObject({ texts: [{ reportId: id(4) }], more: true });
    expect(inbox.hasRecords()).toBe(true);
  });

  it('keeps an approved text once: a second copy gets the same receipt and does not start the 90 days again', () => {
    const r = report(1);
    const kept = { reportId: id(1), digest: r.digest, state: 'kept' };
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_OP, r)).toEqual(kept);
    expect(inbox.read(sender.fp, id(1))).toMatchObject({ state: 'kept', title: r.title, text: r.text, use: r.use, aiMayRead: false, receivedAt: new Date(START).toISOString() });
    expect(fs.statSync(inbox.dir).mode & 0o777).toBe(0o700);
    expect(fs.statSync(path.join(inbox.dir, files()[0])).mode & 0o777).toBe(0o600);
    now += DAY;
    expect(open().take(sender.fp, wire.REPORT_TEXT_OP, r)).toEqual(kept);
    expect(files()).toHaveLength(1);
    now = START + 90 * DAY; inbox.sweep();
    expect(files()).toEqual([]);
  });

  it('refuses what the owner did not approve, and writes nothing about it', () => {
    const r = report(1);
    const refused = (body: Record<string, unknown>) => { const x = inbox.take(sender.fp, wire.REPORT_TEXT_OP, body); expect(x?.state).toBe('refused'); return x?.reason; };
    expect(refused({ ...r, text: 'Other words.' })).toBe('invalid');
    expect(refused({ ...r, aiMayRead: true })).toBe('invalid');
    expect(refused({ ...r, use: 'Anybody may read it.' })).toBe('invalid');
    expect(refused(report(1, { text: 'x'.repeat(10_001) }))).toBe('invalid');
    expect(refused(report(1, { expiresAt: new Date(now).toISOString() }))).toBe('expired');
    expect(refused(report(1, { expiresAt: new Date(now + 9 * DAY).toISOString() }))).toBe('invalid');
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_OP, { ...r, reportId: '../../config' })).toBeNull();
    expect(files()).toEqual([]);
    inbox.take(sender.fp, wire.REPORT_TEXT_OP, r);
    const words = { title: 'Second title', text: 'Second words.', use: r.use, aiMayRead: false };
    expect(refused({ ...r, ...words, digest: wire.approvalDigest(words) })).toBe('another-text');
    expect(onDisk()).not.toContain('Second words.');
  });

  it('a withdrawal deletes the text and refuses later copies, also after a restart and also when it came first', () => {
    const digest = report(1).digest; // every invented report here has the same words
    const withdrawn = (n: number) => ({ reportId: id(n), digest, state: 'withdrawn' });
    inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(1)); inbox.take(other.fp, wire.REPORT_TEXT_OP, report(1));
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(1), digest })).toEqual(withdrawn(1));
    expect(inbox.read(sender.fp, id(1))).toEqual({ state: 'withdrawn', receivedAt: new Date(START).toISOString(), digest });
    expect(inbox.read(other.fp, id(1))).toMatchObject({ state: 'kept' });
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(2), digest })).toEqual(withdrawn(2));
    const restarted = open();
    for (const n of [1, 2]) expect(restarted.take(sender.fp, wire.REPORT_TEXT_OP, report(n))).toEqual(withdrawn(n));
    expect(restarted.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(1), digest })).toEqual(withdrawn(1));
  });

  it('takes at most 20 a day from one sender; a withdrawal of a kept one still works, and a damaged record gets no receipt', () => {
    for (let n = 0; n < 20; n++) expect(inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(n))?.state).toBe('kept');
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(20))).toMatchObject({ state: 'refused', reason: 'too-many' });
    expect(inbox.take(other.fp, wire.REPORT_TEXT_OP, report(20))?.state).toBe('kept');
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(3), digest: report(3).digest })?.state).toBe('withdrawn');
    fs.writeFileSync(path.join(inbox.dir, `${sender.fp}.${id(4)}.json`), '{"half');
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(4))).toBeNull();
    now += DAY;
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(20))?.state).toBe('kept');
  });

  it('a withdrawal names its approval: another one, or none, deletes nothing and is not confirmed, also after a restart', () => {
    const digest = report(1).digest; const foreign = 'a'.repeat(64);
    inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(1));
    const withdraw = (store: Inbox, d?: string) => store.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(1), ...(d ? { digest: d } : {}) });
    expect(withdraw(inbox)).toBeNull();
    expect(withdraw(inbox, foreign)).toEqual({ reportId: id(1), digest: foreign, state: 'refused', reason: 'another-text' });
    expect(inbox.read(sender.fp, id(1))).toMatchObject({ state: 'kept' });
    expect(withdraw(inbox, digest)).toEqual({ reportId: id(1), digest, state: 'withdrawn' });
    expect(withdraw(open(), foreign)).toMatchObject({ state: 'refused', reason: 'another-text' });
    expect(withdraw(open(), digest)).toEqual({ reportId: id(1), digest, state: 'withdrawn' });
  });

  it('a kept record whose words were changed or lost on the disk is not confirmed again; its withdrawal is', () => {
    inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(1));
    const file = path.join(inbox.dir, files()[0]); const row = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const damaged of [{ ...row, text: 'Changed words.' }, { ...row, text: undefined }, { ...row, aiMayRead: true }]) {
      fs.writeFileSync(file, JSON.stringify(damaged));
      expect(inbox.take(sender.fp, wire.REPORT_TEXT_OP, report(1))).toBeNull();
    }
    expect(inbox.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(1), digest: row.digest })?.state).toBe('withdrawn');
    expect(onDisk()).not.toContain('greener');
  });

  it('a write that stops short is never confirmed, and what an interrupted one leaves is removed', () => {
    const short = () => vi.spyOn(SafeFsExecutor, 'atomicWriteJsonSync').mockImplementationOnce((target, value) => fs.writeFileSync(target, JSON.stringify(value).slice(0, 60)));
    for (const [op, body] of [[wire.REPORT_TEXT_OP, report(1)], [wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(1), digest: report(1).digest }]] as const) {
      const spy = short();
      expect(() => inbox.take(sender.fp, op, body)).toThrow('not written completely');
      spy.mockRestore();
      expect(files()).toEqual([]);
      expect(inbox.take(sender.fp, op, body)?.state).toBe(op === wire.REPORT_TEXT_OP ? 'kept' : 'withdrawn');
    }
    const left = (n: number) => path.join(inbox.dir, `.${sender.fp}.${id(n)}.json.4242.1700000000000.tmp`);
    const foreign = path.join(inbox.dir, 'something-else.tmp');
    for (const f of [left(1), left(2), foreign]) fs.writeFileSync(f, 'half of the invented words');
    inbox.take(sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, { reportId: id(1), digest: report(1).digest });
    expect([left(1), left(2)].map((f) => fs.existsSync(f))).toEqual([false, true]);
    // One that cannot be removed is reported, and the old records still end.
    const stuck = vi.spyOn(SafeFsExecutor, 'safeUnlinkSync').mockImplementationOnce(() => { throw new Error('busy'); });
    now += 90 * DAY;
    expect(() => open().sweep()).toThrow('busy');
    stuck.mockRestore();
    expect(files().filter((f) => f.endsWith('.json'))).toEqual([]);
    open().sweep();
    expect([left(2), foreign].map((f) => fs.existsSync(f))).toEqual([false, true]);
  });

  it('opens only what this sender sealed for this agent', () => {
    const op = wire.REPORT_TEXT_OP;
    const sealed = wire.sealReportMessage(sender.encryptor, sender.keyHex, us.keyHex, op, { reportId: id(1), text: 'invented words' });
    expect(sealed).not.toContain('invented words');
    expect(wire.openReportMessage(us.encryptor, sender.fp, op, sealed)).toEqual({ keyHex: sender.keyHex, body: { reportId: id(1), text: 'invented words' } });
    expect(wire.openReportMessage(other.encryptor, sender.fp, op, sealed)).toBeNull();
    expect(wire.openReportMessage(us.encryptor, other.fp, op, sealed)).toBeNull();
    expect(wire.openReportMessage(us.encryptor, sender.fp, wire.REPORT_TEXT_WITHDRAW_OP, sealed)).toBeNull();
    const outer = JSON.parse(sealed);
    expect(wire.openReportMessage(us.encryptor, sender.fp, op, JSON.stringify({ ...outer, key: other.keyHex }))).toBeNull();
    expect(wire.openReportMessage(us.encryptor, sender.fp, op, JSON.stringify({ ...outer, sealed: { ...outer.sealed, signature: Buffer.alloc(64).toString('base64') } }))).toBeNull();
    expect(wire.openReportMessage(us.encryptor, sender.fp, op, JSON.stringify({ reportId: id(1), text: 'unsealed' }))).toBeNull();
  });

  it('the gate takes all three kinds out of the stream, with a receiver and without one, even from a trusted agent', async () => {
    const trust = { getTrustLevelByFingerprint: () => 'autonomous', getAllowedOperationsByFingerprint: () => ['message'], recordMessageReceivedByFingerprint: () => {} };
    const onReportText = vi.fn();
    for (const config of [{ onReportText }, {}]) {
      const gate = new InboundMessageGate(trust as never, null, config);
      for (const op of wire.REPORT_TEXT_OPS) {
        const message = { from: sender.fp, threadId: 't', messageId: `m-${op}`, timestamp: 'x', content: { type: op, content: 'sealed' } };
        expect(await gate.evaluate(message as never)).toMatchObject({ action: 'block', controlPlane: true, reason: op });
      }
      gate.shutdown();
    }
    expect(onReportText.mock.calls).toEqual([...wire.REPORT_TEXT_OPS].map((op) => [op, sender.fp, 'sealed']));
  });

  it('the listener process writes none of them into its inbox, and still writes an ordinary message', () => {
    const daemon = new ListenerDaemon(
      { stateDir: dir, relayUrl: 'ws://fake.invalid/v1/connect', agentName: 'invented-agent', healthIntervalMs: DAY, logPath: path.join(dir, 'logs', 'listener.log'), logMaxBytes: 1_000_000, socketPath: unixSocketPath(dir, 'no.sock'), policyPeekMs: DAY } as never,
      { identity: { fingerprint: us.fp, publicKey: us.publicKey, privateKey: us.privateKey, x25519PublicKey: Buffer.alloc(32), createdAt: 'x' } as never, signingKey: Buffer.alloc(32, 7), installSignalHandlers: false },
    );
    const handle = (type: string, text: string) => (daemon as unknown as { handleMessage(e: unknown): void }).handleMessage({ from: sender.fp, to: us.fp, threadId: 't', messageId: `m-${type}`, timestamp: 'x', payload: encodePlaintextPayload(text, type) });
    const file = path.join(dir, 'threadline', 'inbox.jsonl.active');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (const op of wire.REPORT_TEXT_OPS) handle(op, 'sealed');
    expect(fs.existsSync(file)).toBe(false);
    handle('chat', 'an ordinary message');
    expect(fs.readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(1);
    daemon.shutdown();
  });
});
