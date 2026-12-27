/**
 * Approved report texts, the receiving side over the production path: two real
 * `bootstrapThreadline` instances on a real in-repo relay. The sender has never met the receiver. Its sealed text is
 * kept and answered, its withdrawal empties the record, and nothing of it reaches the ordinary message stream.
 * A receiver that does not collect says nothing and keeps nothing.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { bootstrapThreadline } from '../../../src/threadline/ThreadlineBootstrap.js';
import { createTempProject, type TempProject } from '../../helpers/setup.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

useHermeticHome();

type Boot = Awaited<ReturnType<typeof bootstrapThreadline>>;
const WORDS = 'Invented words that only the receiver may keep.';

describe('approved report texts — the receiving side is alive', () => {
  let relay: RelayServer;
  let relayUrl: string;
  const projects: TempProject[] = [];
  const boots: Boot[] = [];
  const boot = async (name: string, receiveReportTexts: boolean) => {
    const p = createTempProject(); projects.push(p);
    const b = await bootstrapThreadline({ agentName: `${name}-${process.pid}`, stateDir: p.stateDir, projectDir: p.dir, port: 4040, relayEnabled: true, relayUrl, ...(receiveReportTexts ? { receiveReportTexts } : {}) } as never);
    boots.push(b);
    expect(b.relayClient?.connectionState).toBe('connected');
    const passed: unknown[] = [];
    b.relayClient!.on('gate-passed', (d: unknown) => passed.push(d));
    return { client: b.relayClient!, folder: path.join(p.stateDir, 'state', 'machine-local', 'report-texts'), key: b.relayClient!.publicKey!.toString('hex'), passed };
  };

  beforeAll(async () => {
    relay = new RelayServer({
      port: 0,
      rateLimitConfig: { perAgentPerMinute: 1000, perAgentPerHour: 10000, perIPPerMinute: 10000, globalPerMinute: 50000, discoveryPerMinute: 100, authAttemptsPerMinute: 100 },
      abuseDetectorConfig: { sybilFirstHourLimit: 10000, sybilSecondHourLimit: 10000, spamUniqueRecipientsPerMinute: 10000 },
    });
    await relay.start();
    relayUrl = `ws://127.0.0.1:${relay.address!.port}/v1/connect`;
  }, 60_000);
  afterAll(async () => {
    for (const b of boots) await b.shutdown();
    await relay?.stop();
    for (const p of projects) p.cleanup();
  });

  it('keeps a stranger’s sealed text, answers it sealed, and empties it when it is withdrawn', async () => {
    const wire = await import('../../../src/threadline/reportTextWire.js');
    const us = await boot('collector', true);
    const them = await boot('sender', false);
    const receipts: unknown[] = [];
    them.client.on('unknown-sender', (e: { from: string; payload: string }) => {
      const outer = JSON.parse(Buffer.from(e.payload, 'base64').toString('utf8')) as { type: string; text: string };
      receipts.push([outer.type, them.client.openReportMessage(e.from, outer.type, outer.text)]);
    });
    const approved = { title: 'An invented title', text: WORDS, use: 'People read it.', aiMayRead: false };
    const reportId = 'fb-0a1b2c3d-4e5';
    const digest = wire.approvalDigest(approved);
    them.client.sendReportMessage(us.key, wire.REPORT_TEXT_OP, { reportId, ...approved, digest, expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    await vi.waitFor(() => expect(receipts).toHaveLength(1), { timeout: 20_000 });
    expect(receipts[0]).toEqual([wire.REPORT_TEXT_RECEIPT_OP, { keyHex: us.key, body: { reportId, digest, state: 'kept' } }]);
    const [file] = fs.readdirSync(us.folder);
    expect(file).toBe(`${them.client.fingerprint}.${reportId}.json`);
    expect(fs.readFileSync(path.join(us.folder, file), 'utf8')).toContain(WORDS);

    them.client.sendReportMessage(us.key, wire.REPORT_TEXT_WITHDRAW_OP, { reportId, digest });
    await vi.waitFor(() => expect(receipts).toHaveLength(2), { timeout: 20_000 });
    expect(receipts[1]).toMatchObject([wire.REPORT_TEXT_RECEIPT_OP, { body: { reportId, digest, state: 'withdrawn' } }]);
    expect(fs.readFileSync(path.join(us.folder, file), 'utf8')).not.toContain(WORDS);
    expect([...us.passed, ...them.passed]).toEqual([]);
  }, 60_000);

  it('an agent that does not collect keeps nothing, answers nothing and passes nothing on', async () => {
    const wire = await import('../../../src/threadline/reportTextWire.js');
    const them = await boot('not-collecting', false);
    const sender = await boot('sender-two', false);
    const heard: unknown[] = [];
    sender.client.on('unknown-sender', (e: unknown) => heard.push(e));
    sender.client.sendReportMessage(them.key, wire.REPORT_TEXT_OP, { reportId: 'fb-0a1b2c3d-4e6', text: WORDS });
    // An ordinary message sent afterwards arrives after it: then the first one has been dealt with.
    sender.client.sendPlaintext(them.client.fingerprint!, 'an ordinary message');
    await vi.waitFor(() => expect(them.passed).toHaveLength(1), { timeout: 20_000 });
    expect(JSON.stringify(them.passed)).not.toContain('report-text');
    expect(fs.existsSync(them.folder)).toBe(false);
    expect(heard).toEqual([]);
  }, 60_000);
});
