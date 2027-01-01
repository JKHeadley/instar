/**
 * D-064: the "fix dashboard" command in the Agent Attention topic used to send the
 * dashboard PIN value into the chat ("Your dashboard already has a PIN: 123456" and
 * "Done! Generated dashboard PIN: 123456"). The PIN guards owner approvals, and chat
 * text is stored, synced and read by the agent. The reply now says where the PIN is
 * kept and never contains the value; the value goes only to the owner's private chat.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import { MobilePairingService, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { handleFixCommand, DASHBOARD_PIN_WHERE, type FixCommandDeps } from '../../src/commands/server.js';

const ATTN = 4242;

function makeDeps(initialPin: unknown, ownerChatOpen = false) {
  const sent: string[] = [];
  const priv: string[] = [];
  const store: Record<string, unknown> = { dashboardPin: initialPin };
  const deps = {
    state: { get: (key: string) => (key === 'agent-attention-topic' ? ATTN : undefined) },
    liveConfig: {
      get: (key: string, fallback: unknown) => (store[key] === undefined ? fallback : store[key]),
      set: (key: string, value: unknown) => { store[key] = value; },
    },
    telegram: {
      sendToTopic: async (_topic: number, msg: string) => { sent.push(msg); return {}; },
      // The adapter answers null when the owner has no private chat with the bot.
      sendToOwnerDM: async (msg: string) => { if (!ownerChatOpen) return null; priv.push(msg); return { messageId: 1 }; },
    },
    config: { stateDir: '/nonexistent-state-dir-for-test', projectDir: '/nonexistent-project-dir-for-test' },
  } as unknown as FixCommandDeps;
  return { deps, sent, store, priv };
}

describe('fix dashboard never puts the PIN value in chat (D-064)', () => {
  it('an existing PIN is not sent; the reply says where to find it', async () => {
    const { deps, sent } = makeDeps('481516');
    expect(await handleFixCommand(ATTN, 'fix dashboard', deps)).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain('481516');
    expect(sent[0]).not.toMatch(/\d{6}/);
    expect(sent[0]).toContain(DASHBOARD_PIN_WHERE);
  });

  it('a vault-backed PIN ({secret:true}) is not resolved into the reply', async () => {
    const { deps, sent } = makeDeps({ secret: true });
    expect(await handleFixCommand(ATTN, 'fix dashboard', deps)).toBe(true);
    expect(sent[0]).not.toMatch(/\d{6}/);
    expect(sent[0]).not.toContain('[object Object]');
  });

  it('a newly generated PIN is saved but its value is not sent', async () => {
    const { deps, sent, store } = makeDeps('');
    expect(await handleFixCommand(ATTN, 'fix dashboard', deps)).toBe(true);
    const pin = store.dashboardPin;
    expect(typeof pin).toBe('string');
    expect(pin as string).toMatch(/^\d{6}$/);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain(pin as string);
    expect(sent[0]).toContain(DASHBOARD_PIN_WHERE);
  });

  it('with a private chat open, the PIN goes there and the group only hears that it was sent', async () => {
    const { deps, sent, priv } = makeDeps('481516', true);
    expect(await handleFixCommand(ATTN, 'fix dashboard', deps)).toBe(true);
    expect(priv).toEqual(['Your dashboard PIN: 481516']);
    expect(sent).toEqual(["Your dashboard already has a PIN. I sent it to the owner's private chat with me."]);
  });

  it('an owner whose paired phone can show the PIN is told where, and the PIN is in no message', async () => {
    const { deps, sent, priv } = makeDeps('481516', true);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fix-dashboard-phone-'));
    const host = 'agent.example.dev';
    Object.assign(deps.config, { stateDir: dir, projectName: 'agent', dashboardPin: '481516', mobilePairing: { enabled: true, multiRoute: { enabled: false } }, tunnel: { enabled: true, type: 'named', hostname: host } });
    const svc = new MobilePairingService({ config: deps.config, stateDir: dir, holdsLease: () => true, selfMachineId: 'm_self',
      tunnel: () => ({ lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' } }) } as unknown as MobilePairingDeps);
    try {
      const created = svc.devices.createPending({ deviceName: 'Test phone', label: null, publicKey: makeDevice().publicKey, host });
      if (!created.ok) throw new Error('setup');
      svc.devices.applyConfirm(created.device.id, { ok: true });
      markApproverForTest(svc, created.device.id, makeDevice().publicKey);
      expect(await handleFixCommand(ATTN, 'fix dashboard', { ...deps, pairing: () => svc } as FixCommandDeps)).toBe(true);
      expect(priv).toHaveLength(1);
      expect([...priv, ...sent].join('\n')).not.toContain('481516');
      expect(priv[0]).toContain('tap Dashboard PIN');
    } finally {
      svc.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/fix-dashboard-no-pin-in-chat.test.ts' });
    }
  });

  it('a newly generated PIN also goes to the private chat', async () => {
    const { deps, sent, priv, store } = makeDeps('', true);
    expect(await handleFixCommand(ATTN, 'fix dashboard', deps)).toBe(true);
    expect(priv).toEqual([`Your dashboard PIN: ${store.dashboardPin}`]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toMatch(/\d{6}/);
  });

  it('a PIN that cannot be read is never sent as something else', async () => {
    const { deps, sent, priv } = makeDeps({ secret: true }, true);
    expect(await handleFixCommand(ATTN, 'fix dashboard', deps)).toBe(true);
    expect(priv).toHaveLength(0);
    expect(sent[0]).toContain(DASHBOARD_PIN_WHERE);
  });

  it('outside the Agent Attention topic the command is not handled and nothing is sent', async () => {
    const { deps, sent, priv } = makeDeps('481516', true);
    expect(await handleFixCommand(ATTN + 1, 'fix dashboard', deps)).toBe(false);
    expect(sent).toHaveLength(0);
    expect(priv).toHaveLength(0);
  });
});
