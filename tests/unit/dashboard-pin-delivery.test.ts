/**
 * Every place that tells the owner about the dashboard PIN, through the real tunnel manager, the real phone registry and
 * the real "fix dashboard" command: a tunnel that comes back while retrying, the switch back from a backup relay, the
 * relay itself, the new PIN after it, and the command. Where a paired phone can show the PIN the message only points
 * there (or, when the PIN has not changed, says nothing about it); where none can, the owner's private chat gets the PIN as before. All values are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handleFixCommand, type FixCommandDeps } from '../../src/commands/server.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { pickDashboardPin, resolveDashboardPinFromVault } from '../../src/core/dashboardPin.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { dashboardPinUnderLink, phoneShowsPin, rotateDashboardCredentials } from '../../src/server/dashboardPinDelivery.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import { MobilePairingService, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { TunnelManager, type TunnelMessagingAdapter } from '../../src/tunnel/TunnelManager.js';
import type { TunnelProvider, TunnelProviderHandle } from '../../src/tunnel/TunnelProvider.js';
import { makeDevice } from '../helpers/mobileDevice.js';

const HOST = 'agent.example.dev';
const OLD_PIN = '314159';
const NEW_PIN = '271828';
const ON_PHONE = 'open the Instar app on your phone, tap Agent at the bottom, scroll to Settings and tap Dashboard PIN.';
const ATTENTION = 4242;

const cleanups: Array<() => void> = [];
let printed: string[] = [];
beforeEach(() => {
  printed = [];
  for (const m of ['log', 'warn', 'error', 'info', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { printed.push(a.map(String).join(' ')); });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const c of cleanups.splice(0)) c();
});

type PhoneKind = 'can show it' | 'page switched off' | 'pairing off' | 'no phone' | 'phone without approval key' | 'revoked phone' | 'phone on another address';

function setup(kind: PhoneKind, opts: { vault?: boolean; quickFirst?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-delivery-'));
  cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/dashboard-pin-delivery.test.ts' }));
  // An ordinary agent (no developmentAgent) whose owner turned phone pairing on; the PIN page is at its default.
  const config = {
    projectName: 'agent', stateDir: dir, authToken: 'tok-old', dashboardPin: OLD_PIN,
    mobilePairing: { enabled: kind !== 'pairing off', multiRoute: { enabled: false }, ...(kind === 'page switched off' ? { ownerPresence: { enabled: false } } : {}) },
    tunnel: { enabled: true, type: 'named', hostname: HOST },
  };
  if (opts.vault) {
    new SecretStore({ stateDir: dir, forceFileKey: true }).write({ dashboardPin: OLD_PIN });
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ ...config, dashboardPin: { secret: true } }));
  } else fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
  const liveConfig = new LiveConfig(dir);

  let cloudflare: 'fail' | 'ok' = 'fail';
  const named: TunnelProvider = {
    name: 'cloudflare-named', tier: 1, isAvailable: async () => true,
    start: async (): Promise<TunnelProviderHandle> => {
      if (cloudflare === 'fail') throw new Error('rate-limited: 1015');
      return { url: `https://${HOST}`, stop: async () => undefined };
    },
  };
  const relay: TunnelProvider = {
    name: 'localtunnel', tier: 2, isAvailable: async () => true,
    start: async (): Promise<TunnelProviderHandle> => ({ url: 'https://relay.example', stop: async () => undefined }),
  };
  // First in line and never up: a start then goes through "retrying" before the named tunnel answers.
  const quick: TunnelProvider = { name: 'cloudflare-quick', tier: 1, isAvailable: async () => true, start: async () => { throw new Error('rate-limited: 1015'); } };
  const tunnel = new TunnelManager({ enabled: true, type: 'named', port: 4040, stateDir: dir } as never,
    { providers: opts.quickFirst ? [quick, named, relay] : [named, relay], fetch: (async () => new Response('ok', { status: 200 })) as never });
  cleanups.push(() => { void tunnel.stop(); });
  const svc = new MobilePairingService({ config, stateDir: dir, holdsLease: () => true, selfMachineId: 'm_self', tunnel: () => tunnel } as unknown as MobilePairingDeps);
  cleanups.push(() => svc.stop());
  if (kind !== 'no phone') {
    const created = svc.devices.createPending({ deviceName: 'Test phone', label: null, publicKey: makeDevice().publicKey, host: kind === 'phone on another address' ? 'old.example.dev' : HOST });
    if (!created.ok) throw new Error('setup');
    svc.devices.applyConfirm(created.device.id, { ok: true });
    if (kind !== 'phone without approval key') markApproverForTest(svc, created.device.id, makeDevice().publicKey);
    if (kind === 'revoked phone') svc.devices.revoke(created.device.id);
  }

  const group: string[] = [];
  const owner: string[] = [];
  let consent: ((a: 'grant' | 'decline', nonce: string) => Promise<string>) | null = null;
  const telegram = {
    sendToTopic: async (_t: number, text: string) => { group.push(text); return {}; },
    sendToOwnerDM: async (text: string) => { owner.push(text); return { messageId: 1 }; },
    getDashboardTopicId: () => 42, getLifelineTopicId: () => 43, sendOwnerConsentPrompt: async () => 1,
    setTunnelConsentHandler: (fn: typeof consent) => { consent = fn; },
  };
  const currentPin = () => pickDashboardPin(liveConfig.get<unknown>('dashboardPin', ''), dir, { forceFileKey: true });
  // The two closures of server.ts, over the same functions.
  tunnel.attachTelegram(telegram as unknown as TunnelMessagingAdapter, () => {
    const pin = currentPin();
    return pin ? dashboardPinUnderLink(pin, phoneShowsPin(svc, config as never, pin)) : '';
  });
  const rotation = {
    config: config as never, newPin: NEW_PIN, newToken: 'tok-new', setConfig: (k: string, v: unknown) => liveConfig.set(k, v),
    pairing: () => svc, tellOwner: (text: string) => telegram.sendToOwnerDM(text),
    openStore: () => new SecretStore({ stateDir: dir, forceFileKey: true }),
  };
  tunnel.setCredentialRotator(() => rotateDashboardCredentials(rotation));
  const fix = () => handleFixCommand(ATTENTION, 'fix dashboard', {
    state: { get: () => ATTENTION }, liveConfig, telegram, config, pairing: () => svc,
  } as unknown as FixCommandDeps);
  return {
    dir, config, svc, tunnel, liveConfig, group, owner, rotation, currentPin, fix,
    cloudflare: (m: 'fail' | 'ok') => { cloudflare = m; },
    toRelay: async () => {
      await expect(tunnel.start()).rejects.toBeInstanceOf(Error);
      await consent!('grant', tunnel.pendingConsent!.nonce);
      expect(tunnel.lifecycleState.lastState).toBe('relay-active');
    },
    backFromRelay: async () => {
      for (let i = 0; i < 3; i++) await tunnel.runSelfHealCheck();
      expect(tunnel.lifecycleState.lastState).toBe('active');
    },
  };
}
type World = ReturnType<typeof setup>;

const RETRYING = 'a tunnel that comes back while retrying';
/** Each place, driven to the moment it writes to the owner; returns the private messages it wrote and the PIN then in force. */
const PLACES: Record<string, (w: World) => Promise<{ said: string[]; pin: string }>> = {
  [RETRYING]: async (w) => {
    w.cloudflare('ok');
    await w.tunnel.start();
    expect(w.tunnel.lifecycleState.activeProvider).toBe('cloudflare-named');
    await vi.waitFor(() => expect(w.owner.length).toBeGreaterThan(0), { timeout: 20_000 });
    return { said: w.owner, pin: OLD_PIN };
  },
  'the switch back from a backup relay': async (w) => {
    await w.toRelay();
    w.owner.length = 0;
    w.cloudflare('ok');
    await w.backFromRelay();
    await vi.waitFor(() => expect(w.owner.some((t) => t.startsWith('Your permanent Cloudflare link is back'))).toBe(true), { timeout: 20_000 });
    return { said: w.owner.filter((t) => t.startsWith('Your permanent Cloudflare link is back')), pin: OLD_PIN };
  },
  'the new PIN after a backup relay': async (w) => {
    await w.toRelay();
    w.cloudflare('ok');
    await w.backFromRelay();
    return { said: w.owner.filter((t) => t.startsWith('Security cleanup')), pin: NEW_PIN };
  },
  '"fix dashboard"': async (w) => {
    w.cloudflare('ok');
    await w.tunnel.start();
    w.owner.length = 0;
    expect(await w.fix()).toBe(true);
    return { said: w.owner, pin: OLD_PIN };
  },
};

const CANNOT: PhoneKind[] = ['page switched off', 'pairing off', 'no phone', 'phone without approval key', 'revoked phone', 'phone on another address'];

describe('where a paired phone can show the PIN, no message carries it', () => {
  for (const [name, drive] of Object.entries(PLACES)) {
    it(name, async () => {
      const w = setup('can show it', { quickFirst: name === RETRYING });
      const { said, pin } = await drive(w);
      expect(said).toHaveLength(1);
      // Only a new PIN, or an owner who asked, needs the way to it; a link that is back does not.
      if (name.startsWith('a tunnel') || name.startsWith('the switch back')) expect(said[0]).not.toContain(ON_PHONE);
      else expect(said[0]).toContain(ON_PHONE);
      if (name === '"fix dashboard"') expect(w.group.at(-1)).toBe('I sent the owner a private message about the dashboard.');
      expect(said[0]).not.toContain(pin);
      expect(said[0]).not.toMatch(/\d{6}/);
      for (const text of [...w.group, ...printed]) { expect(text).not.toContain(OLD_PIN); expect(text).not.toContain(NEW_PIN); }
    });
  }
});

describe('where none can, the owner gets the PIN as before, and only there', () => {
  for (const [name, drive] of Object.entries(PLACES)) {
    it.each(CANNOT)(`${name}: %s`, async (kind) => {
      const w = setup(kind, { quickFirst: name === RETRYING });
      const { said, pin } = await drive(w);
      expect(said).toHaveLength(1);
      expect(said[0]).toContain(pin);
      expect(said[0]).not.toContain(ON_PHONE);
      // Never in the group and never in the server's log, also on the path that sends it.
      for (const text of [...w.group, ...printed]) { expect(text).not.toContain(OLD_PIN); expect(text).not.toContain(NEW_PIN); }
    });
  }
});

describe('while a backup relay carries the traffic', () => {
  it('the phone may not reach the agent, so the PIN is sent; the one after the relay is not', async () => {
    const w = setup('can show it');
    await w.toRelay();
    const during = () => w.owner.filter((t) => t.startsWith('Backup tunnel is up'));
    await vi.waitFor(() => expect(during()).toHaveLength(1), { timeout: 20_000 }); // the notifier sends in the background
    expect(during()[0]).toContain(OLD_PIN);
    w.cloudflare('ok');
    await w.backFromRelay();
    expect(w.owner.join('\n')).not.toContain(NEW_PIN);
    expect(w.config.dashboardPin).toBe(NEW_PIN);
  });
});

describe('storing the new PIN', () => {
  it('goes to the vault where the agent has one; config.json keeps only the reference', async () => {
    const w = setup('can show it', { vault: true });
    await rotateDashboardCredentials(w.rotation);
    expect(resolveDashboardPinFromVault(w.dir, { forceFileKey: true })).toBe(NEW_PIN);
    expect(fs.readFileSync(path.join(w.dir, 'config.json'), 'utf8')).not.toContain(NEW_PIN);
    expect(w.currentPin()).toBe(NEW_PIN);
  });

  it('a vault that cannot be written: the new PIN still counts, stays readable to the server, and is not logged', async () => {
    const w = setup('no phone', { vault: true });
    await rotateDashboardCredentials({ ...w.rotation, openStore: () => ({ set: () => { throw new Error('keychain locked'); }, syncDurably: () => undefined }) });
    expect(w.config.dashboardPin).toBe(NEW_PIN);
    expect(w.currentPin()).toBe(NEW_PIN);
    expect(w.owner.join('\n')).toContain(NEW_PIN);
    expect(printed.join('\n')).toContain('vault write failed');
    expect(printed.join('\n')).not.toContain(NEW_PIN);
  });

  it('a phone that would show another PIN than the one in force is not named', () => {
    const w = setup('can show it');
    w.config.dashboardPin = '999999';
    expect(phoneShowsPin(w.svc, w.config as never, NEW_PIN)).toBe(false);
  });
});
