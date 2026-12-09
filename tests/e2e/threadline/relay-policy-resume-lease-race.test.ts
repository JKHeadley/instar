/**
 * Threadline machine-local pairing policy: the policy resume and the lease-owner timer never
 * both connect (docs/specs/threadline-machine-local-pairing-policy.md, Implementation notes:
 * resume never opens a second socket).
 *
 * Race: a standby machine gains the serving lease, and the policy tick's resume sees the lease
 * before the owner timer does. Resume connects. The owner timer, on its next tick, must see the
 * relay already open or opening and leave it alone: a second connect() would build a second relay
 * client under the same identity and orphan the first socket, which a later policy hold could not
 * close.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { bootstrapThreadline } from '../../../src/threadline/ThreadlineBootstrap.js';
import { DegradationReporter } from '../../../src/monitoring/DegradationReporter.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

useHermeticHome();

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe('policy resume racing a lease gain', () => {
  let server: RelayServer;
  let port: number;
  let tmpDir: string;

  beforeAll(async () => {
    server = new RelayServer({
      port: 0,
      rateLimitConfig: {
        perAgentPerMinute: 1000, perAgentPerHour: 10000, perIPPerMinute: 10000,
        globalPerMinute: 50000, discoveryPerMinute: 100, authAttemptsPerMinute: 100,
      },
      abuseDetectorConfig: { sybilFirstHourLimit: 10000, sybilSecondHourLimit: 10000, spamUniqueRecipientsPerMinute: 10000 },
    });
    await server.start();
    port = server.address!.port;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-resume-race-'));
  });

  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/threadline/relay-policy-resume-lease-race.test.ts' });
  });

  it('the owner timer keeps the client the resume opened, and records the lease change once', async () => {
    const kp = generateIdentityKeyPair();
    const stateDir = path.join(tmpDir, 'standby', 'state');
    const projectDir = path.join(tmpDir, 'standby', 'project');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'identity.json'), JSON.stringify({
      publicKey: kp.publicKey.toString('base64'), privateKey: kp.privateKey.toString('base64'),
      privateKeyEncryption: 'none', createdAt: new Date().toISOString(),
    }));
    const reportSpy = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => undefined);
    const lease = { mine: false };
    const standbyChanges: boolean[] = [];
    const boot = await bootstrapThreadline({
      agentName: 'race-agent', stateDir, projectDir, port: 4040,
      relayEnabled: true, relayUrl: `ws://127.0.0.1:${port}/v1/connect`,
      relayOwner: () => lease.mine,
      onRelayStandbyChange: (standby) => standbyChanges.push(standby),
      relayOwnerCheckMs: 150,
      relayReleaseAfterChecks: 2,
    });
    try {
      expect(boot.isRelayReleasedForStandby?.()).toBe(true);
      expect(boot.relayClient?.connectionState).toBe('disconnected');

      // The lease arrives; the policy resume sees it before the owner timer's next tick.
      lease.mine = true;
      expect(await boot.resumeRelayAfterPolicy()).toBe('connected');
      expect(boot.relayClient?.connectionState).toBe('connected');
      expect(boot.isRelayReleasedForStandby?.()).toBe(false);
      const inner = (boot.relayClient as unknown as { relayClient: unknown }).relayClient;

      // Several owner-timer ticks later: same relay client, still connected, one lease change.
      await sleep(600);
      expect((boot.relayClient as unknown as { relayClient: unknown }).relayClient).toBe(inner);
      expect(boot.relayClient?.connectionState).toBe('connected');
      expect(standbyChanges).toEqual([true, false]);
    } finally {
      await boot.shutdown();
      reportSpy.mockRestore();
    }
  });
});
