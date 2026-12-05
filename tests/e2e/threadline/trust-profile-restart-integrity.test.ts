import { afterAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { bootstrapThreadline } from '../../../src/threadline/ThreadlineBootstrap.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { AgentDiscovery } from '../../../src/threadline/AgentDiscovery.js';
import { DegradationReporter } from '../../../src/monitoring/DegradationReporter.js';
import { createTempProject, type TempProject } from '../../helpers/setup.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

useHermeticHome();
type Boot = Awaited<ReturnType<typeof bootstrapThreadline>>;
const projects: TempProject[] = [];
const boots = new Set<Boot>();
let relay: RelayServer;
function project() { const p = createTempProject(); projects.push(p); return p; }

afterAll(async () => {
  for (const b of boots) await b.shutdown();
  await relay?.stop();
  for (const p of projects) p.cleanup();
});

describe('trust profiles on the real Threadline boot path', () => {
  it('completed invite pairing survives shutdown and reboot with its pinned identity and authority intact', async () => {
    const relayProject = project();
    relay = new RelayServer({
      port: 0, registryDataDir: relayProject.stateDir,
      rateLimitConfig: { perAgentPerMinute: 1000, perAgentPerHour: 10000, perIPPerMinute: 10000, globalPerMinute: 50000, discoveryPerMinute: 100, authAttemptsPerMinute: 100 },
      abuseDetectorConfig: { sybilFirstHourLimit: 10000, sybilSecondHourLimit: 10000, spamUniqueRecipientsPerMinute: 10000 },
    });
    await relay.start();
    const relayUrl = `ws://127.0.0.1:${relay.address!.port}/v1/connect`;
    const boot = async (p: TempProject, name: string) => {
      const b = await bootstrapThreadline({
        agentName: name, ownerName: `${name} owner`, stateDir: p.stateDir, projectDir: p.dir,
        port: 0, relayEnabled: true, relayUrl,
        getVerifiedPairingConfig: () => ({ enabled: true, dryRun: true, credentialShareEnforced: false }),
      });
      boots.add(b);
      expect(b.relayClient?.connectionState).toBe('connected');
      return b;
    };
    const aProject = project(), bProject = project();
    const a = await boot(aProject, 'inviter'), b = await boot(bProject, 'receiver');
    const aFp = a.relayClient!.fingerprint!, bFp = b.relayClient!.fingerprint!;
    const invitation = a.pairingInvites!.flow.createInvite() as { ok: true; iid: string; message: string };
    expect(invitation.ok).toBe(true);
    expect(await b.pairingInvites!.flow.receiveInvite(invitation.message)).toMatchObject({ ok: true });
    let canFinish = false;
    a.pairingInvites!.events.on('event', (e: { kind: string }) => { if (e.kind === 'finish-prompt') canFinish = true; });
    expect(b.pairingInvites!.flow.approveAccept(invitation.iid)).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(canFinish).toBe(true), { timeout: 10000 });
    expect(a.pairingInvites!.flow.approveFinish(invitation.iid)).toMatchObject({ ok: true });
    await vi.waitFor(() => {
      expect(a.trustManager!.isCredentialShareAllowedByFingerprint(bFp)).toBe(true);
      expect(b.trustManager!.isCredentialShareAllowedByFingerprint(aFp)).toBe(true);
    }, { timeout: 10000 });
    const before = { ...a.trustManager!.getProfileByFingerprint(bFp)! };
    await a.shutdown(); boots.delete(a);
    const restarted = await boot(aProject, 'inviter');
    expect(restarted.relayClient!.fingerprint).toBe(aFp);
    expect(restarted.trustManager!.getProfileByFingerprint(bFp)).toMatchObject({
      agent: before.agent, fingerprint: bFp, pairingState: 'mutual-verified',
      source: 'mutual-verified', pairingMethod: 'invite', peerIdentityPub: before.peerIdentityPub,
      pairingId: before.pairingId, verifiedAt: before.verifiedAt,
    });
    expect(restarted.trustManager!.isCredentialShareAllowedByFingerprint(bFp)).toBe(true);
  }, 60000);

  it('the bootstrapped inbound gate explicitly refuses quarantined authority and recovers after repair', async () => {
    const p = project();
    const b = await bootstrapThreadline({
      agentName: 'live-quarantine', ownerName: 'fixture owner', stateDir: p.stateDir,
      projectDir: p.dir, port: 0, relayEnabled: true,
      relayUrl: `ws://127.0.0.1:${relay.address!.port}/v1/connect`,
    });
    boots.add(b);
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    b.trustManager!.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' });
    b.trustManager!.flush();
    const file = path.join(p.stateDir, 'threadline', 'trust-profiles.json'), valid = fs.readFileSync(file, 'utf8');
    const message = { from: fp, content: { type: 'message', content: 'ordinary text' }, threadId: 'fixture-thread', messageId: 'before', timestamp: new Date().toISOString(), envelope: {} as never };
    expect((await b.inboundGate!.evaluate(message)).action).toBe('pass');
    fs.writeFileSync(file, '{damaged');
    expect(() => b.trustManager!.reload()).toThrow(/pairing records unavailable/i);
    await expect(b.inboundGate!.evaluate({ ...message, messageId: 'during' })).resolves.toMatchObject({ action: 'block', reason: 'trust_profiles_unavailable' });
    expect(fs.readFileSync(file, 'utf8')).toBe('{damaged');
    fs.writeFileSync(file, valid); b.trustManager!.reload();
    expect((await b.inboundGate!.evaluate({ ...message, messageId: 'after' })).action).toBe('pass');
  }, 30000);

  it('a bootstrapped deferred save preserves newly damaged bytes without a reload', async () => {
    const p = project();
    const b = await bootstrapThreadline({ agentName: 'deferred-quarantine', ownerName: 'fixture owner', stateDir: p.stateDir,
      projectDir: p.dir, port: 0, relayEnabled: true, relayUrl: `ws://127.0.0.1:${relay.address!.port}/v1/connect` });
    boots.add(b);
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    b.trustManager!.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' }); b.trustManager!.flush();
    b.trustManager!.recordMessageReceivedByFingerprint(fp);
    const file = path.join(p.stateDir, 'threadline', 'trust-profiles.json'), bad = '{damage before deferred save';
    fs.writeFileSync(file, bad);
    expect(() => b.trustManager!.flush()).not.toThrow();
    expect(fs.readFileSync(file, 'utf8')).toBe(bad);
    await expect(b.inboundGate!.evaluate({ from: fp, content: { type: 'message', content: 'fixture' }, threadId: 'fixture-thread', messageId: 'deferred', timestamp: new Date().toISOString(), envelope: {} as never }))
      .resolves.toMatchObject({ action: 'block', reason: 'trust_profiles_unavailable' });
  }, 30000);

  it.each(['live-link', 'duplicate-owner'] as const)('production bootstrap refuses unsupported or ambiguous authority: %s', async (damage) => {
    const p = project(), file = path.join(p.stateDir, 'threadline', 'trust-profiles.json');
    const b = await bootstrapThreadline({ agentName: 'boundary-fixture', ownerName: 'fixture owner', stateDir: p.stateDir,
      projectDir: p.dir, port: 0, relayEnabled: true, relayUrl: `ws://127.0.0.1:${relay.address!.port}/v1/connect` });
    boots.add(b);
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    b.trustManager!.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' });
    await b.shutdown(); boots.delete(b);
    const original = fs.readFileSync(file), target = file + '.original';
    if (damage === 'live-link') { fs.renameSync(file, target); fs.symlinkSync(target, file); }
    else {
      const data = JSON.parse(original.toString());
      data.profiles.duplicate = { ...data.profiles[fp], level: 'untrusted', source: 'setup-default', pairingState: 'verification-failed' };
      fs.writeFileSync(file, JSON.stringify(data));
    }
    const bytes = fs.readFileSync(file);
    await expect(bootstrapThreadline({ agentName: 'boundary-fixture', ownerName: 'fixture owner', stateDir: p.stateDir,
      projectDir: p.dir, port: 0, relayEnabled: true, relayUrl: `ws://127.0.0.1:${relay.address!.port}/v1/connect` }))
      .rejects.toThrow(/pairing records unavailable/i);
    expect(fs.readFileSync(file)).toEqual(bytes);
    if (damage === 'live-link') { expect(fs.lstatSync(file).isSymbolicLink()).toBe(true); expect(fs.readFileSync(target)).toEqual(original); }
  }, 30000);

  it('a dangling profile link refuses production bootstrap without replacing the link', async () => {
    const p = project(), file = path.join(p.stateDir, 'threadline', 'trust-profiles.json');
    const target = path.join(p.stateDir, 'missing-authority');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.symlinkSync(target, file);
    await expect(bootstrapThreadline({
      agentName: 'dangling-trust', ownerName: 'fixture owner', stateDir: p.stateDir,
      projectDir: p.dir, port: 0, relayEnabled: true, relayUrl: 'ws://127.0.0.1:1/v1/connect',
    })).rejects.toThrow(/pairing records unavailable/i);
    expect(fs.lstatSync(file).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(file)).toBe(target);
    expect(fs.existsSync(target)).toBe(false);
  }, 30000);

  it.each(['{ broken pairing records', JSON.stringify({ profiles: { peer: { agent: 'peer', level: 'trusted', source: 'user-granted', history: {}, allowedOperations: ['message'], blockedOperations: [null] } } })])('damaged authority stops bootstrap, records degradation, preserves bytes, and releases discovery heartbeat: %s', async (bad) => {
    const p = project(), file = path.join(p.stateDir, 'threadline', 'trust-profiles.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bad);
    const stopped: AgentDiscovery[] = [];
    const start = AgentDiscovery.prototype.startPresenceHeartbeat;
    // Observe real timer teardown without replacing discovery or its heartbeat implementation.
    const heartbeat = vi.spyOn(AgentDiscovery.prototype, 'startPresenceHeartbeat').mockImplementation(function (...args) {
      const stop = start.apply(this, args);
      const discovery = this;
      return () => { stopped.push(discovery); stop(); };
    });
    DegradationReporter.resetForTesting();
    try {
      await expect(bootstrapThreadline({
        agentName: 'broken-trust', ownerName: 'fixture owner', stateDir: p.stateDir,
        projectDir: p.dir, port: 0, relayEnabled: true,
        relayUrl: 'ws://127.0.0.1:1/v1/connect',
      })).rejects.toThrow(/trust/i);
      expect(heartbeat).toHaveBeenCalledTimes(1);
      expect(stopped).toEqual([heartbeat.mock.contexts[0]]);
      expect(fs.readFileSync(file, 'utf8')).toBe(bad);
      expect(DegradationReporter.getInstance().getRecentEvents()).toEqual(expect.arrayContaining([
        expect.objectContaining({ feature: 'Threadline.trustProfiles' }),
      ]));
    } finally { heartbeat.mockRestore(); }
  }, 30000);
});
