/**
 * Unit — spawnSessionForTopic `silentStart` (dashboard-door-model-controls §3.3 step 4).
 *
 * Drives the REAL chokepoint exported from server.ts. A dashboard-created topic
 * starts idle: no bootstrap build (no history read, no temp file, no relay
 * block) and NO initial message — exactly what the raw
 * spawnInteractiveSession(undefined, …) path injected before. The contrast case
 * (no silentStart) proves the assertion can fail: it injects the
 * "Session started" bootstrap.
 */
import { afterAll, afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { InMemorySessionOwnershipStore, SessionOwnershipRegistry } from '../../src/core/SessionOwnershipRegistry.js';
import { createClaimOwnershipOnSpawn } from '../../src/core/ownershipFollowsLiveWork.js';
import type { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import type { SessionManager } from '../../src/core/SessionManager.js';

const fixture = vi.hoisted(() => ({ inboundDir: '' }));
vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>()),
  getTelegramInboundDir: () => {
    if (!fixture.inboundDir) throw new Error('test inbound fixture is not active');
    return fixture.inboundDir;
  },
}));
// A start writes a missing instruction file into the project folder, and server.ts takes that folder from the
// working folder once, when it loads. So it loads with a folder of its own, and no start here reaches the checkout.
// Replacing the writer by vi.mock is not enough: of two starts at once, the second gets the real one.
const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-silent-start-project-'));
fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Fern\n\nAn invented agent.\n');
const workingFolder = vi.spyOn(process, 'cwd').mockReturnValue(projectDir);
const { spawnSessionForTopic, topicSessionStart } = await import('../../src/commands/server.js');
workingFolder.mockRestore();
afterAll(() => {
  SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'test:silent-start-cleanup' });
});
beforeEach(() => { fixture.inboundDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-silent-start-')); });
afterEach(() => {
  const dir = fixture.inboundDir; fixture.inboundDir = '';
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:silent-start-cleanup' });
});

function harness() {
  const calls: Array<{ initialMessage: string | undefined; name: string; opts: Record<string, unknown> }> = [];
  const sessionManager = {
    registerMemoryInboundFile: vi.fn(),
    spawnInteractiveSession: async (initialMessage: string | undefined, name: string, opts: Record<string, unknown>) => {
      calls.push({ initialMessage, name, opts });
      return `tmux-${name}`;
    },
    listRunningSessions: () => [],
  } as unknown as SessionManager;
  let historyReads = 0;
  const telegram = {
    getTopicHistory: () => { historyReads++; return [{ fromUser: true, text: 'old message', timestamp: new Date().toISOString() }]; },
    getTopicName: () => 'fresh',
    sendToTopic: async () => ({}),
  } as unknown as TelegramAdapter;
  return { calls, sessionManager, telegram, historyReads: () => historyReads };
}

describe('spawnSessionForTopic silentStart', () => {
  it('passes NO initial message, reads no history, writes no temp file', async () => {
    const h = harness();
    const name = await spawnSessionForTopic(h.sessionManager, h.telegram, 'fresh', 7701,
      undefined, undefined, undefined, undefined, undefined, { silentStart: true });
    expect(name).toBe('tmux-fresh');
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].initialMessage).toBeUndefined();
    expect(h.calls[0].opts.telegramTopicId).toBe(7701);
    expect(h.historyReads()).toBe(0);
    expect(fs.readdirSync(fixture.inboundDir)).toEqual([]);
  });

  it('without silentStart the chokepoint injects the bootstrap (the contrast case)', async () => {
    const h = harness();
    await spawnSessionForTopic(h.sessionManager, h.telegram, 'fresh', 7702);
    expect(typeof h.calls[0].initialMessage).toBe('string');
    expect(h.historyReads()).toBe(1);
    // History present ⇒ the history file is written — the side effect silentStart skips.
    expect(fs.readdirSync(fixture.inboundDir).length).toBeGreaterThan(0);
  });
});

describe('spawnSessionForTopic takes its conversation back', () => {
  const HERE = 'm_here';
  const OTHER = 'm_other';
  function owned() {
    const seen = new Set<string>();
    const reg = new SessionOwnershipRegistry({ store: new InMemorySessionOwnershipStore(), seenNonce: (k) => seen.has(k), recordNonce: (k) => seen.add(k) });
    let n = 0;
    const act = (machine: string, action: Parameters<typeof reg.cas>[0], key = '7710') => {
      expect(reg.cas(action, { sessionKey: key, sender: machine, nonce: `t${++n}` }).ok).toBe(true);
    };
    const hold = (machine: string) => { act(machine, { type: 'place', machineId: machine }); act(machine, { type: 'claim', machineId: machine }); };
    const placed: string[] = [];
    topicSessionStart.claim = createClaimOwnershipOnSpawn({
      enabled: true, selfMachineId: HERE, ownReg: reg, emitPlacement: (_key, r, reason) => { if (r.ok) placed.push(reason); },
    });
    return { reg, act, hold, placed };
  }
  afterEach(() => { topicSessionStart.claim = null; });

  it('a session started again owns the conversation that its predecessor released', async () => {
    const h = harness(); const o = owned();
    o.hold(HERE); o.act(HERE, { type: 'release', machineId: HERE });
    expect(o.reg.ownerOf('7710')).toBeNull();
    await spawnSessionForTopic(h.sessionManager, h.telegram, 'again', 7710);
    expect(o.reg.ownerOf('7710')).toBe(HERE);
  });

  it('leaves a conversation that another machine holds, or that is moving there, as it is', async () => {
    const h = harness(); const o = owned();
    o.hold(OTHER);
    await spawnSessionForTopic(h.sessionManager, h.telegram, 'again', 7710);
    expect(o.reg.ownerOf('7710')).toBe(OTHER);
    o.act(OTHER, { type: 'release', machineId: OTHER });
    o.hold(HERE); o.act(HERE, { type: 'transfer', to: OTHER });
    const moving = o.reg.read('7710');
    await spawnSessionForTopic(h.sessionManager, h.telegram, 'again', 7710);
    expect(o.reg.read('7710')).toEqual(moving);
  });

  it('a session that never came up claims nothing', async () => {
    const h = harness(); const o = owned();
    h.sessionManager.spawnInteractiveSession = async () => { throw new Error('no room'); };
    await expect(spawnSessionForTopic(h.sessionManager, h.telegram, 'again', 7710)).rejects.toThrow('no room');
    expect(o.reg.read('7710')).toBeNull();
  });

  it('two starts at once leave one owner, claimed once', async () => {
    const h = harness(); const o = owned();
    await Promise.all([1, 2].map(() => spawnSessionForTopic(h.sessionManager, h.telegram, 'again', 7710)));
    expect(o.reg.ownerOf('7710')).toBe(HERE);
    expect(o.placed).toHaveLength(2); // one place and one claim, not two of each
    // The starts wrote into the folder of this file, so not into the checkout.
    expect(fs.existsSync(path.join(projectDir, '.instar', 'AGENT.md'))).toBe(true);
  });
});
