/**
 * Re-offers through the routes (docs/specs/recommended-services.md, rollout step 4, reason 1): the switch keeps
 * everything dark; a recorded problem after a no is sent once by a machine that can reach the person, pending
 * before and offered from the message id; a refused send is resumed after the wait; a machine that can't reach
 * the person records but never sends; and the choice never changes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MachineKeyLookup, MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { RecommendedServicesLedger } from '../../src/recommended/RecommendedServicesLedger.js';
import { readRestoreMarker, writeRestoreMarker } from '../../src/core/restoreMarker.js';
import { markMigrationComplete, markNewAgent } from '../../src/recommended/offerPrerequisites.js';
import { featureEvidence } from '../../src/monitoring/FeatureEvidenceLog.js';
import { updateSetupState } from '../../src/recommended/setupState.js';
import { OFFER_RESEND_AFTER_MS, registerRecommendedServiceRoutes, type OfferTapHandler, type RecommendedServiceRouteDeps, type RecommendedServiceRoutesHandle } from '../../src/server/recommendedServiceRoutes.js';

const { privateKey } = crypto.generateKeyPairSync('ed25519');
const signer: MachineSigner = {
  machineId: () => 'm_a', signerKeyHash: () => 'h',
  sign: (p: string) => ({ machineId: 'm_a', signerKeyHash: 'h', sig: crypto.sign(null, Buffer.from(p), privateKey).toString('base64') }) as ReturnType<MachineSigner['sign']>,
};
const VOICE = 'voice-transcription';

describe('recommended services: re-offers after a real problem', () => {
  let dir: string;
  let ledger: RecommendedServicesLedger;
  let clock: number;
  let sent: Array<{ text: string; buttons: Array<{ text: string; data: string }> }>;
  let sendResult: () => string | number | null;
  let tick: (() => Promise<void>) | null;
  let enabled: boolean | undefined;
  let reach: boolean;
  let handle: RecommendedServiceRoutesHandle;

  const build = (over: Partial<RecommendedServiceRouteDeps> = {}) => {
    const router = express.Router();
    handle = registerRecommendedServiceRoutes(router, {
      ledger: () => ledger, stateDir: dir, owner: () => '42', now: () => clock,
      recordApproval: () => undefined, openCommitment: () => 'c1', finishCommitment: () => undefined, withdrawCommitment: () => undefined,
      startSetup: async (service) => ({ sessionName: `s-${service}`, topicId: 9 }),
      stopSetup: () => true, isSetupRunning: () => false, notifyStuck: async () => true, clearStuck: () => undefined, tellOwner: () => undefined,
      writeSecret: () => undefined, readSecret: () => null, port: 0,
      checkPin: () => true, checkConfirmPin: () => true,
      canReachOwner: () => reach,
      offersEnabled: () => false,
      ...(enabled === undefined ? {} : { reoffersEnabled: () => enabled === true }),
      sendOfferList: async (text, buttons) => { sent.push({ text, buttons }); return sendResult(); },
      linkBase: () => 'http://10.0.0.5:4042',
      onReady: (reconcile) => { tick = reconcile; },
      tailscaleStatus: async () => ({ kind: 'missing' as const }),
      ...over,
    });
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rec-reoffers-'));
    clock = Date.parse('2026-11-20T12:00:00Z');
    ledger = new RecommendedServicesLedger({ stateDir: dir, signer, keyLookup: (() => ({ status: 'unknown' })) as unknown as MachineKeyLookup, now: () => new Date(clock) });
    sent = []; sendResult = () => 901; tick = null; enabled = true; reach = true;
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/recommended-services-reoffers.test.ts' }));

  const refuse = () => { ledger.recordNo({ service: VOICE, shutdown: 'none', reason: 'cost', origin: 'first-offer' }); clock += 1000; };

  it('watches a lost backup after restart without sending or changing a refusal', async () => {
    let peers = 1;
    const service = 'github-state-backup';
    const file = path.join(dir, 'state', 'recommended-service-setup', 'offer-watch.json');
    const read = () => JSON.parse(fs.readFileSync(file, 'utf8'));
    build({ otherMachineCount: () => peers });
    ledger.recordNo({ service, shutdown: 'none', reason: 'have-another', origin: 'owner-surface' });
    await tick!();
    clock += 400 * 86400000;
    await tick!();
    expect(read().reviews).toEqual([]);
    build({ otherMachineCount: () => peers });
    peers = 0;
    await tick!();
    await tick!();
    expect(read().reviews).toEqual([expect.objectContaining({ service, change: 'last-peer-lost', reason: 'lost-alternative', wouldOffer: true })]);
    expect(ledger.effective(service).choice).toBe('no');
    expect(ledger.reofferRows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('preserves a damaged watch and records one gap without treating network loss as a change', async () => {
    let address: string | null = 'https://demo.example';
    build({ linkBase: () => address });
    const file = path.join(dir, 'state', 'recommended-service-setup', 'offer-watch.json');
    const record = vi.spyOn(featureEvidence, 'record').mockReturnValue(null);
    try {
      ledger.recordNo({ service: 'tailscale', shutdown: 'none', reason: 'have-another', origin: 'owner-surface' });
      await tick!();
      address = null;
      await tick!();
      expect(JSON.parse(fs.readFileSync(file, 'utf8')).reviews).toEqual([]);
      for (const damaged of ['{', '{"reviews":[null]}']) {
        fs.writeFileSync(file, damaged);
        await tick!();
        expect(fs.readFileSync(file + '.damaged', 'utf8')).toBe(damaged);
      }
      expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({
        startedAt: new Date(clock).toISOString(), gapAt: new Date(clock).toISOString(), displaced: 0, reviews: [],
      });
      expect(record.mock.calls.filter(([key]) => key === 'recommendedServices.offerWatch')).toEqual([
        ['recommendedServices.offerWatch', { kind: 'error', reason: 'damaged' }],
      ]);
      expect(sent).toEqual([]);
    } finally { record.mockRestore(); }
  });

  it('leaves an unreadable watch in place and reports the cause once', async () => {
    build();
    const file = path.join(dir, 'state', 'recommended-service-setup', 'offer-watch.json');
    fs.mkdirSync(file, { recursive: true });
    const record = vi.spyOn(featureEvidence, 'record').mockReturnValue(null);
    try {
      await tick!();
      await tick!();
      expect(fs.statSync(file).isDirectory()).toBe(true);
      expect(fs.existsSync(file + '.damaged')).toBe(false);
      expect(record.mock.calls.filter(([key]) => key === 'recommendedServices.offerWatch')).toEqual([
        ['recommendedServices.offerWatch', { kind: 'error', reason: 'read' }],
      ]);
    } finally { record.mockRestore(); }
  });

  it('switched off, a problem records nothing and sends nothing', async () => {
    enabled = false;
    build();
    refuse();
    handle.recordProblem('voice-unreadable', 'telegram');
    await tick!();
    expect(ledger.reofferRows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it.each([['created with the offer', true, 1], ['created before the offer', false, 0]] as const)('not set, an agent %s: %s', async (_what, isNew, count) => {
    enabled = undefined;
    if (isNew) markNewAgent(dir);
    build();
    refuse();
    handle.recordProblem('voice-unreadable', 'telegram');
    await tick!();
    expect(ledger.reofferRows()).toHaveLength(count && 3); // seen, reserved, delivered
    expect(sent).toHaveLength(count);
  });

  it.each([[undefined, 0], [false, 0], [true, 1]] as const)('an older agent whose owner was admitted to the first list later, setting %s: %s', async (setting, count) => {
    enabled = setting;
    markMigrationComplete(dir, '42');
    build();
    refuse();
    handle.recordProblem('voice-unreadable', 'telegram');
    await tick!();
    expect(ledger.reofferRows()).toHaveLength(count && 3);
    expect(sent).toHaveLength(count);
  });

  it('false holds on a new agent too', async () => {
    enabled = false;
    markNewAgent(dir);
    build();
    refuse();
    handle.recordProblem('voice-unreadable', 'telegram');
    await tick!();
    expect(ledger.reofferRows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('writes one row for each message asked again and one for each failure, with fixed words only', async () => {
    const record = vi.spyOn(featureEvidence, 'record').mockReturnValue(null);
    try {
      build({ sendOfferList: async (text, buttons) => { sent.push({ text, buttons }); if (sent.length === 1) throw new Error('made-up private detail'); return 903; } });
      refuse();
      handle.recordProblem('voice-unreadable', 'telegram');
      await tick!();
      clock += OFFER_RESEND_AFTER_MS;
      await tick!();
      const rows = record.mock.calls.filter(([id]) => id === 'recommendedServices.reoffers').map(([, row]) => row);
      expect(rows.map((r) => r.kind)).toEqual(['error', 'fired']);
      expect(JSON.stringify(rows)).not.toContain('made-up private detail');
    } finally { record.mockRestore(); }
  });

  it('asks once in the app and observes the rest time after another problem', async () => {
    enabled = undefined;
    markNewAgent(dir);
    const send = vi.fn(() => 'am-again');
    build({ owner: () => null, appOffer: () => ({ send }), sendOfferList: undefined });
    refuse();
    handle.recordProblem('voice-unreadable', 'app');
    await tick!();
    expect(send).toHaveBeenCalledTimes(1);
    expect(ledger.reofferRows('owner').filter(r => r.state === 'offered')).toEqual([
      expect.objectContaining({ messageId: 'am-again' }),
    ]);
    clock += 2 * 86400_000;
    handle.recordProblem('voice-unreadable', 'app');
    await tick!();
    expect(ledger.reofferRows('owner').filter(r => r.state === 'event')).toHaveLength(2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(ledger.effective(VOICE).choice).toBe('no');
    expect(sent).toEqual([]);
  });

  it('keeps the app rest time when the owner adds Telegram', async () => {
    const send = vi.fn(() => 'am-asked');
    build({ owner: () => null, appOffer: () => ({ send }) });
    refuse();
    handle.recordProblem('voice-unreadable', 'app');
    await tick!();
    expect(send).toHaveBeenCalledTimes(1);
    build();
    clock += 2 * 86400_000;
    handle.recordProblem('voice-unreadable', 'telegram');
    await tick!();
    expect(ledger.reofferRows('42').map(r => r.state)).toEqual(['event']);
    expect(sent).toEqual([]);
  });

  it.each([false, true])('recovers an app follow-up receipt before resending (Telegram added = %s)', async (added) => {
    const saved = new Map<string, string>();
    const send = vi.fn((_text: string, key: string) => { saved.set(key, 'am-stored'); return 'am-stored'; });
    build({ owner: () => null, appOffer: () => ({ send }), appListReceipt: key => saved.get(key) ?? null });
    refuse();
    vi.spyOn(ledger, 'recordReofferDelivered').mockImplementationOnce(() => { throw Error('disk full'); });
    handle.recordProblem('voice-unreadable', 'app');
    await tick!();
    if (added) build({ appListReceipt: key => saved.get(key) ?? null });
    clock += OFFER_RESEND_AFTER_MS + 1;
    await tick!();
    expect(send).toHaveBeenCalledTimes(1);
    expect(ledger.reofferRows('owner').find(r => r.state === 'offered')?.messageId).toBe('am-stored');
    expect(sent).toEqual([]);
  });

  it('holds the follow-up when the app owner becomes unclear before sending', async () => {
    let privateChat = true;
    const send = vi.fn(() => 'am-hidden');
    build({ owner: () => null, appOffer: () => privateChat ? { send } : null });
    refuse();
    handle.recordProblem('voice-unreadable', 'app');
    privateChat = false;
    await tick!();
    expect(ledger.reofferRows('owner').map(r => r.state)).toEqual(['event']);
    expect(send).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('sends one Telegram follow-up after a problem with an unanswered app offer', async () => {
    markNewAgent(dir);
    fs.writeFileSync(path.join(dir, 'state', 'offer-prerequisites', 'first-result.json'), JSON.stringify({
      carrier: 'app', messageId: 'am-paper', userId: null, at: new Date(clock).toISOString(),
      conversationKey: '10000000-0000-4000-8000-000000000001',
    }));
    const lists: string[] = [];
    build({ offersEnabled: () => true, appOffer: () => ({ send: text => { lists.push(text); return 'am-list'; } }),
      ownMessages: () => ({ texts: ['May I send you voice notes?'], newest: 'e1' }), chooseOffers: async () => [VOICE] });
    await tick!();
    expect(sent).toEqual([]);
    expect(ledger.offerState(VOICE, 'owner', clock)).toBe('offered');
    expect(ledger.effective(VOICE).choice).toBe('unset');
    clock += 1000;
    build();
    handle.recordProblem('voice-unreadable', 'telegram');
    await tick!();
    clock += OFFER_RESEND_AFTER_MS + 1;
    await tick!();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('/dashboard/service-yes?service=voice-transcription');
    expect(ledger.reofferRows('42').map(r => r.state)).toEqual(['event', 'pending', 'offered']);
    expect(ledger.reofferRows('owner')).toEqual([]);
    expect(lists).toHaveLength(1);
    expect(lists[0]).toContain('I can set up voice notes here.');
  });

  it('a problem after a no is sent once, pending before and offered from the message id, and the no stands', async () => {
    build();
    refuse();
    handle.recordProblem('voice-unreadable', 'telegram');
    handle.recordProblem('voice-unreadable', 'telegram');
    expect(ledger.reofferRows('42').filter((r) => r.state === 'event')).toHaveLength(1);
    await tick!();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.buttons).toEqual([]);
    expect(sent[0]!.text).toContain("couldn't turn into text");
    expect(sent[0]!.text).toContain('/dashboard/service-yes?service=voice-transcription');
    const rows = ledger.reofferRows('42');
    expect(rows.map((r) => r.state)).toEqual(['event', 'pending', 'offered']);
    expect(rows[2]!.messageId).toBe('901');
    expect(ledger.effective(VOICE).choice).toBe('no');
    clock += OFFER_RESEND_AFTER_MS * 30;
    await tick!();
    expect(sent).toHaveLength(1);
  });

  it('a refused send stays reserved and is resumed after the wait, not before, with one reservation', async () => {
    build();
    refuse();
    handle.recordProblem('voice-unreadable', 'app');
    sendResult = () => null;
    await tick!();
    await tick!();
    expect(sent).toHaveLength(1);
    clock += OFFER_RESEND_AFTER_MS;
    sendResult = () => 902;
    await tick!();
    expect(sent).toHaveLength(2);
    expect(ledger.reofferRows('42').filter((r) => r.state === 'pending')).toHaveLength(1);
    expect(ledger.reofferRows('42').find((r) => r.state === 'offered')?.messageId).toBe('902');
  });

  it('a machine that cannot reach the person records the problem but never sends', async () => {
    reach = false;
    build();
    refuse();
    handle.recordProblem('voice-unreadable', 'whatsapp');
    await tick!();
    expect(sent).toEqual([]);
    expect(ledger.reofferRows('42').map((r) => r.state)).toEqual(['event']);
  });

  it('an unknown kind, or a ledger that throws, never reaches the caller', async () => {
    build();
    refuse();
    expect(() => handle.recordProblem('made-up', 'x')).not.toThrow();
    expect(ledger.reofferRows()).toEqual([]);
    ledger.recordReofferEvent = () => { throw new Error('disk full'); };
    expect(() => handle.recordProblem('voice-unreadable', 'telegram')).not.toThrow();
  });

  describe('secret-lost: a boot check over the loaded config', () => {
    const noVault = () => { ledger.recordNo({ service: 'bitwarden', shutdown: 'none', reason: 'not-needed', origin: 'first-offer' }); clock += 1000; };

    it('a missing secret after a no on Bitwarden is asked about once, with its own words, checked once per start', async () => {
      let reads = 0;
      build({ unresolvedSecrets: () => { reads += 1; return ['messaging.0.config.token']; } });
      noVault();
      await tick!();
      await tick!();
      expect(reads).toBe(1);
      expect(sent).toHaveLength(1);
      expect(sent[0]!.text).toContain('no vault holding a copy');
      expect(sent[0]!.text).toContain('/dashboard/service-yes?service=bitwarden');
      expect(sent[0]!.text).not.toContain('messaging.0');
      expect(ledger.reofferRows('42')[0]).toMatchObject({ kind: 'secret-lost', service: 'bitwarden', evidenceRef: 'boot' });
      expect(ledger.effective('bitwarden').choice).toBe('no');
    });

    it('nothing missing, the switch off, or a vault already chosen: nothing is recorded', async () => {
      build({ unresolvedSecrets: () => [] });
      noVault();
      await tick!();
      expect(ledger.reofferRows()).toEqual([]);
      enabled = false;
      build({ unresolvedSecrets: () => ['authToken'] });
      await tick!();
      expect(ledger.reofferRows()).toEqual([]);
    });

    it('a check that throws is reported, never reaches the tick, and sends nothing', async () => {
      build({ unresolvedSecrets: () => { throw new Error('unreadable'); } });
      noVault();
      await expect(tick!()).resolves.toBeUndefined();
      expect(ledger.reofferRows()).toEqual([]);
      expect(sent).toEqual([]);
    });
  });

  describe('state-loss-risk: a restore from a local snapshot with no copy off this machine', () => {
    const noBackup = () => { ledger.recordNo({ service: 'github-state-backup', shutdown: 'none', reason: 'privacy', origin: 'first-offer' }); clock += 1000; };

    it('after a no on GitHub backup, a restore marker re-offers it once and is cleared', async () => {
      writeRestoreMarker(dir, 'snap-1', () => new Date(clock));
      build({ otherMachineCount: () => 0 });
      noBackup();
      await tick!();
      expect(readRestoreMarker(dir)).toBeNull();
      expect(sent).toHaveLength(1);
      expect(sent[0]!.text).toContain('restored from a snapshot kept on this same machine');
      expect(sent[0]!.text).toContain('/dashboard/service-yes?service=github-state-backup');
      expect(ledger.reofferRows('42')[0]).toMatchObject({ kind: 'state-loss-risk', service: 'github-state-backup', evidenceRef: 'restore' });
      expect(ledger.effective('github-state-backup').choice).toBe('no');
    });

    it('another machine, or a verified GitHub backup, is a copy: nothing is recorded, and the marker is still cleared', async () => {
      writeRestoreMarker(dir, 'snap-1', () => new Date(clock));
      build({ otherMachineCount: () => 1 });
      noBackup();
      await tick!();
      expect(readRestoreMarker(dir)).toBeNull();
      expect(ledger.reofferRows()).toEqual([]);
      writeRestoreMarker(dir, 'snap-2', () => new Date(clock));
      updateSetupState(dir, 'github-state-backup', { verified: { at: new Date(clock).toISOString(), result: 'pass', detail: 'ok' } });
      build({ otherMachineCount: () => 0 });
      await tick!();
      expect(ledger.reofferRows()).toEqual([]);
    });

    it('with the switch off the marker is cleared and nothing recorded, so turning it on later digs up nothing', async () => {
      enabled = false;
      writeRestoreMarker(dir, 'snap-1', () => new Date(clock));
      build({ otherMachineCount: () => 0 });
      noBackup();
      await tick!();
      expect(readRestoreMarker(dir)).toBeNull();
      enabled = true;
      build({ otherMachineCount: () => 0 });
      await tick!();
      expect(ledger.reofferRows()).toEqual([]);
    });

    it('a marker older than 30 days, or none at all, records nothing', async () => {
      writeRestoreMarker(dir, 'snap-1', () => new Date(clock - 31 * 24 * 60 * 60_000));
      build({ otherMachineCount: () => 0 });
      noBackup();
      await tick!();
      expect(ledger.reofferRows()).toEqual([]);
      build({ otherMachineCount: () => 0 });
      await tick!();
      expect(ledger.reofferRows()).toEqual([]);
    });
  });

  describe('address-repeatedly-down: outages the tunnel gave up on', () => {
    const no = (service: string) => { ledger.recordNo({ service, shutdown: 'none', reason: 'not-needed', origin: 'first-offer' }); clock += 1000; };

    it('three in a day re-offer Tailscale once; two do not; the count survives a restart', async () => {
      build();
      no('tailscale');
      handle.recordAddressOutage();
      clock += 60_000;
      handle.recordAddressOutage();
      expect(ledger.reofferRows()).toEqual([]);
      build(); // a restart: the count is on disk
      clock += 60_000;
      handle.recordAddressOutage();
      await tick!();
      expect(sent).toHaveLength(1);
      expect(sent[0]!.text).toContain('web address went down three times');
      expect(sent[0]!.text).toContain('service=tailscale');
      expect(ledger.effective('tailscale').choice).toBe('no');
    });

    it('outages spread over more than a day are not a problem', () => {
      build();
      no('tailscale');
      for (let i = 0; i < 3; i++) { handle.recordAddressOutage(); clock += 13 * 60 * 60_000; }
      expect(ledger.reofferRows()).toEqual([]);
    });

    it('with Tailscale already a yes, the problem re-offers Cloudflare instead', async () => {
      build();
      ledger.recordYes({ service: 'tailscale', origin: 'person-asked', offerTextHash: 'h', grantMachine: 'm_a', principal: '42' });
      no('cloudflare-domain');
      for (let i = 0; i < 3; i++) handle.recordAddressOutage();
      expect(ledger.reofferRows('42')[0]).toMatchObject({ kind: 'address-repeatedly-down', service: 'cloudflare-domain' });
    });

    it('switched off, outages are not even counted', () => {
      enabled = false;
      build();
      no('tailscale');
      for (let i = 0; i < 5; i++) handle.recordAddressOutage();
      expect(fs.existsSync(path.join(dir, 'state', 'recommended-service-setup', 'address-outages.json'))).toBe(false);
    });
  });

  describe('provider-exhausted: every AI door down for 30 minutes, twice in a week', () => {
    const no = () => { ledger.recordNo({ service: 'second-ai-door', shutdown: 'none', reason: 'cost', origin: 'first-offer' }); clock += 1000; };

    it('two long outages re-offer the second AI subscription once; a short one counts for nothing', async () => {
      let down = true;
      build({ everyDoorDown: () => down });
      no();
      const step = async (ms: number) => { clock += ms; await tick!(); };
      await tick!();
      await step(20 * 60_000);
      down = false; await step(60_000);
      expect(ledger.reofferRows()).toEqual([]);
      down = true; await step(60_000); await step(30 * 60_000);
      down = false; await step(60_000);
      expect(ledger.reofferRows()).toEqual([]);
      down = true; await step(24 * 60 * 60_000); await step(30 * 60_000);
      expect(ledger.reofferRows('42').filter((r) => r.state === 'event')).toHaveLength(1);
      expect(sent.at(-1)?.text).toContain('Every AI provider I use was unavailable');
      expect(sent.at(-1)?.text).toContain('service=second-ai-door');
    });

    it('with no address the re-offer waits, and another problem still goes ahead of it', async () => {
      build({ everyDoorDown: () => true, linkBase: () => null });
      no();
      refuse();
      ledger.recordReofferEvent({ service: 'second-ai-door', owner: '42', kind: 'provider-exhausted', evidenceRef: 'pool' });
      handle.recordProblem('voice-unreadable', 'telegram');
      await tick!();
      expect(sent).toHaveLength(1);
      expect(sent[0]!.text).toContain("couldn't turn into text");
      expect(ledger.reofferRows('42').filter((r) => r.kind === 'provider-exhausted').map((r) => r.state)).toEqual(['event']);
    });

    it.each([true, false])('with no address and Tailscale unanswered, offer the second provider only once a private address is available (verified: %s)', async verified => {
      const taps: OfferTapHandler[] = [];
      const starts: string[] = [];
      let connected = false;
      build({
        everyDoorDown: () => true, linkBase: () => connected ? 'https://demo.example' : null,
        tailscaleStatus: async () => connected
          ? { kind: 'ok', stdout: JSON.stringify({ BackendState: 'Running', Self: { Online: true, TailscaleIPs: ['100.64.0.7'] } }) }
          : { kind: 'missing' },
        registerOfferTapHandler: h => { taps.push(h); },
        noModelSetup: async service => {
          starts.push(service);
          // A reported setup success still requires a separate status check.
          connected = verified;
          return { result: 'pass', detail: 'Connected' };
        },
        startSetup: async () => { throw new Error('No model is available'); },
      });
      no();
      ledger.recordReofferEvent({ service: 'second-ai-door', owner: '42', kind: 'provider-exhausted', evidenceRef: 'pool' });
      await tick!();
      await tick!();
      expect(sent).toHaveLength(1);
      expect(sent[0]!.text).toContain('You need a private link to open the confirmation page on your phone.');
      expect(sent[0]!.buttons).toHaveLength(1);
      const nonce = sent[0]!.buttons[0]!.data.replace('rs:y:', '');
      expect(await taps[0]!({ action: 'yes', nonce, fromIsOwner: false })).toBe('Only the owner can say yes.');
      expect(await taps[0]!({ action: 'yes', nonce, fromIsOwner: true })).toMatchObject({ text: expect.stringContaining('Yes to Tailscale') });
      const result = verified ? 'Tailscale is enabled and verified.' : 'I could not verify Tailscale.';
      await vi.waitFor(() => expect(sent[1]).toEqual({ text: result, buttons: [] }));
      expect(starts).toEqual(['tailscale']);
      expect(ledger.effective('tailscale').choice).toBe('yes');
      expect(ledger.reofferRows('42').filter((r) => r.kind === 'provider-exhausted').map((r) => r.state)).toEqual(['event']);
      await tick!();
      await tick!();
      // The verification result uses the same transport but is not another offer.
      expect(sent).toHaveLength(verified ? 3 : 2);
      if (verified) {
        expect(sent[2]!.text).toContain('https://demo.example/dashboard/service-yes?service=second-ai-door');
      } else {
        expect(sent.map(m => m.text).join(' ')).not.toMatch(/enabled and verified|https?:\/\//);
        expect(ledger.reofferRows('42').filter(r => r.kind === 'provider-exhausted').map(r => r.state)).toEqual(['event']);
      }
    });

    it('waits behind a sign-in notice without spending the offer', async () => {
      let open = true;
      build({ providerNoticeOpen: () => open });
      no();
      handle.recordProblem('provider-exhausted', 'pool');
      await tick!();
      expect(sent).toEqual([]);
      open = false;
      await tick!();
      expect(sent).toHaveLength(1);
    });

    it('a no on Tailscale means no address-first message; the problem just waits', async () => {
      build({ everyDoorDown: () => false, linkBase: () => null });
      no();
      ledger.recordNo({ service: 'tailscale', shutdown: 'none', reason: 'privacy', origin: 'first-offer' });
      ledger.recordReofferEvent({ service: 'second-ai-door', owner: '42', kind: 'provider-exhausted', evidenceRef: 'pool' });
      await tick!();
      expect(sent).toEqual([]);
    });

    it('switched off, outages are not even sampled', async () => {
      enabled = false;
      build({ everyDoorDown: () => true });
      await tick!();
      expect(fs.existsSync(path.join(dir, 'state', 'recommended-service-setup', 'doors-down.json'))).toBe(false);
    });
  });
});
