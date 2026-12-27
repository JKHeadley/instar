/**
 * Approved report texts over the production path, both sides: two real `bootstrapThreadline` instances on a real
 * in-repo relay that have never met. The approved words arrive and are confirmed; taken back, they are gone there.
 * Without a collector nothing can be approved, which is how it ships.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { bootstrapThreadline } from '../../../src/threadline/ThreadlineBootstrap.js';
import { createTempProject, type TempProject } from '../../helpers/setup.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

useHermeticHome();

type Boot = Awaited<ReturnType<typeof bootstrapThreadline>>;
const ID = 'fb-0a1b2c3d-4e5', USE = 'People read it.';

describe('approved report texts — sent, confirmed and taken back', () => {
  let relay: RelayServer; let relayUrl: string;
  const projects: TempProject[] = []; const boots: Boot[] = [];
  const boot = async (name: string, over: object, p = createTempProject()) => {
    projects.push(p);
    const b = await bootstrapThreadline({ agentName: `${name}-${process.pid}`, stateDir: p.stateDir, projectDir: p.dir, port: 4040, relayEnabled: true, relayUrl, ...over } as never);
    boots.push(b);
    expect(b.relayClient?.connectionState).toBe('connected');
    return { stateDir: p.stateDir, client: b.relayClient! };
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

  it('the approved words arrive, the receipt comes back, and a withdrawal empties them there', async () => {
    const { ReportTextOutbox } = await import('../../../src/threadline/ReportTextOutbox.js');
    const { ReportTextInbox } = await import('../../../src/threadline/ReportTextInbox.js');
    const { REPORT_TEXT_COLLECTOR_KEY } = await import('../../../src/core/canonicalFeedback.js');
    const us = await boot('collector', { receiveReportTexts: true });
    let receiver = REPORT_TEXT_COLLECTOR_KEY;
    const p = createTempProject();
    const outbox = new ReportTextOutbox({ stateDir: p.stateDir, version: '9.9.9', receiver: () => receiver, maySend: () => true,
      report: (id) => (id === ID ? { title: 'An invented title', description: 'Invented words for the collector.', type: 'feature' } : null) });
    const looks = vi.spyOn(outbox, 'tick'), timers = vi.spyOn(globalThis, 'setInterval');
    const them = await boot('sender', { reportTextOutbox: outbox }, p);
    expect(looks).toHaveBeenCalledTimes(1); // As soon as the relay is there, and then every half hour.
    for (const [look, every] of timers.mock.calls) if (every === 30 * 60_000) (look as () => void)();
    timers.mockRestore();
    expect(looks).toHaveBeenCalledTimes(2);
    const seen = outbox.preview(ID, USE, false);
    if (typeof seen === 'string') throw new Error(seen);
    const approval = { reportId: ID, use: USE, aiMayRead: false, digest: seen.digest };
    expect(outbox.approve(approval)).toBe('no-receiver');

    receiver = us.client.publicKey!.toString('hex');
    expect(outbox.approve(approval)).toMatchObject({ state: 'sending', digest: seen.digest });
    await vi.waitFor(() => expect(outbox.list()).toMatchObject([{ state: 'kept' }]), { timeout: 20_000, interval: 20 });
    const there = () => new ReportTextInbox(us.stateDir).read(them.client.fingerprint!, ID);
    expect(there()).toMatchObject({ state: 'kept', title: 'An invented title', text: 'Invented words for the collector.', use: USE });

    expect(outbox.withdraw(ID)).toMatchObject({ state: 'withdrawing' });
    await vi.waitFor(() => expect(outbox.list()).toMatchObject([{ state: 'withdrawn' }]), { timeout: 20_000, interval: 20 });
    expect(JSON.stringify(there())).not.toContain('Invented words');
  }, 60_000);
});
