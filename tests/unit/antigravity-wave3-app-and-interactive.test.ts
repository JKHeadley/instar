/**
 * Wave 3 (helper B), both sides of each boundary:
 *  1. App conversations at a full wall: the `app:<key>` conversation target (from the app's
 *     memory place or explicit), held rows keep the app's place for the replay, the notice
 *     outbox writes a server agent message into the app conversation (once per key), and the
 *     app dispatch treats a held message as taken into custody (a system brief is not held).
 *  2. Interactive-mode credit verification: the owner event names the refused mode, the
 *     coordinator runs and records the check in THAT mode (its own ask and card), and the
 *     tmux-pane run reads the outcome from the pane's own log and the pane.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { agyConversationTargetOf, agyTopicKey } from '../../src/core/AgyTopicSessions.js';
import { AgyHeldMessageStore } from '../../src/core/agyCapacityWait.js';
import { AgyNoticeOutbox, sendAgyAppNotice, type AgyAppNoticeSink } from '../../src/providers/adapters/antigravity-cli/agyServerWiring.js';
import { createAppInboundDispatch, dispatchResultToOutcome, heldThroughAgyWall, type AppInboundDispatchDeps } from '../../src/core/appInboundDispatch.js';
import { AgyCapacityWaitError } from '../../src/core/agyCapacityWait.js';
import { SessionChannelRegistry } from '../../src/messaging/shared/SessionChannelRegistry.js';
import { buildAppForward, dispatchStoredAppMessage, parseAppForward } from '../../src/core/appConversationPool.js';
import {
  AgyCreditVerificationCoordinator,
  buildCreditVerificationCard,
  creditVerificationAskKey,
  readCreditVerificationAsks,
  type AgyCreditVerificationDeps,
} from '../../src/providers/adapters/antigravity-cli/creditVerification.js';
import { agyCreditAccountKey, agyCreditVerified, type AgyLaunchMode } from '../../src/providers/adapters/antigravity-cli/admission.js';
import { agyLogShowsOwnWall, agyPaneShowsReply, runAgyInteractiveVerification } from '../../src/providers/adapters/antigravity-cli/transport/agyInteractiveVerify.js';
import type { AgyUsagePanePorts } from '../../src/providers/adapters/antigravity-cli/cliUsage.js';
import { makeSignedInAgyHome } from '../helpers/fakeAgy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-wave3-'));
afterAll(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/antigravity-wave3-app-and-interactive.test.ts' }));
let seq = 0;
const dir = () => { const d = path.join(root, `d${++seq}`); fs.mkdirSync(d, { recursive: true }); return d; };
const NOW = 1_900_000_000_000;

// ── 1. App conversations ────────────────────────────────────────────────────

describe('the app:<key> conversation target', () => {
  it('comes from the app memory place or an explicit key; Telegram and Slack win; a bad key is dropped', () => {
    expect(agyConversationTargetOf({ memoryPlaceKey: 'app:c-123' })).toEqual({ appConversationKey: 'c-123' });
    expect(agyConversationTargetOf({ appConversationKey: 'c-9' })).toEqual({ appConversationKey: 'c-9' });
    expect(agyConversationTargetOf({ telegramTopicId: 5, memoryPlaceKey: 'app:c-123' })).toEqual({ telegramTopicId: 5 });
    expect(agyConversationTargetOf({ slackChannelId: 'C1', slackThreadTs: '1.2' })).toEqual({ slackChannelId: 'C1', slackThreadTs: '1.2' });
    expect(agyConversationTargetOf({ memoryPlaceKey: 'whatsapp:+1' })).toEqual({});
    expect(agyConversationTargetOf({ memoryPlaceKey: 'app:has space' })).toEqual({});
    expect(agyConversationTargetOf(undefined)).toEqual({});
    expect(agyTopicKey({ appConversationKey: 'c-123' })).toBe('app:c-123');
    expect(agyTopicKey({ telegramTopicId: 5, appConversationKey: 'c-123' })).toBe('telegram:5');
    expect(agyTopicKey({})).toBeNull();
  });

  it('a held app row keeps its place and bind-token conversation id for the replay', () => {
    const store = new AgyHeldMessageStore(path.join(dir(), 'held.json'));
    store.hold({ key: 'app:c-1', target: { appConversationKey: 'c-1' }, name: 'app', message: 'hello', retryAtMs: null, memoryPlaceKey: 'app:c-1', bootstrapConversationIds: [42] }, NOW);
    store.hold({ key: 'app:c-1', target: { appConversationKey: 'c-1' }, name: 'app', message: 'again', retryAtMs: null }, NOW + 1);
    const [row] = store.list(NOW + 2);
    expect(row).toMatchObject({ key: 'app:c-1', target: { appConversationKey: 'c-1' }, messages: ['hello', 'again'], memoryPlaceKey: 'app:c-1', bootstrapConversationIds: [42] });
    expect(store.answered('app:c-1', NOW + 3)).toBe(true);
    expect(store.list(NOW + 4)).toEqual([]);
  });
});

function fakeAppSink(live = true) {
  const events: Array<{ eventId: string; messageId: string; text: string; role: string; conversationKey: string }> = [];
  const pushes: string[] = [];
  const sink: AgyAppNoticeSink = {
    liveConversation: (k) => (live && k === 'c-1' ? { title: 'Plans' } : null),
    store: {
      hasEvent: (_k, id) => events.some((e) => e.eventId === id),
      append: (ev) => { events.push(ev); },
    },
    deps: { machineId: () => 'm1' },
    onAgentReplyAppended: (_k, id) => { pushes.push(id); },
  };
  return { sink, events, pushes };
}

describe('Antigravity notices into an app conversation', () => {
  it('written once per notice key as a server agent message, with its push', () => {
    const { sink, events, pushes } = fakeAppSink();
    sendAgyAppNotice(sink, 'c-1', 'Antigravity is at its limit; I will answer at 3 pm.', 'agy-capacity-wait:app:c-1:1', NOW);
    sendAgyAppNotice(sink, 'c-1', 'Antigravity is at its limit; I will answer at 3 pm.', 'agy-capacity-wait:app:c-1:1', NOW + 5);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ role: 'agent', conversationKey: 'c-1', kind: 'message' });
    expect(pushes).toEqual([events[0]!.messageId]);
    // Another episode (another key) is its own notice.
    sendAgyAppNotice(sink, 'c-1', 'Antigravity is at its limit; I will answer at 3 pm.', 'agy-capacity-wait:app:c-1:2', NOW);
    expect(events).toHaveLength(2);
  });

  it('throws (the outbox keeps it queued) when the conversation is not here or the app is not running', () => {
    expect(() => sendAgyAppNotice(fakeAppSink(false).sink, 'c-1', 't', 'k', NOW)).toThrow(/not live/);
    expect(() => sendAgyAppNotice(null, 'c-1', 't', 'k', NOW)).toThrow(/not running/);
  });

  it('the outbox hands its key to the send, so an app target round-trips once', async () => {
    const { sink, events } = fakeAppSink();
    const seen: string[] = [];
    const outbox = new AgyNoticeOutbox({
      file: null,
      send: async (target, text, key) => { seen.push(key); if (target.appConversationKey) sendAgyAppNotice(sink, target.appConversationKey, text, key, NOW); },
      now: () => NOW,
    });
    await outbox.enqueue({ appConversationKey: 'c-1' }, 'wait notice', 'agy-capacity-wait:app:c-1:x');
    await outbox.enqueue({ appConversationKey: 'c-1' }, 'wait notice', 'agy-capacity-wait:app:c-1:x');
    expect(seen).toEqual(['agy-capacity-wait:app:c-1:x']);
    expect(events).toHaveLength(1);
    expect(outbox.list()).toEqual([]);
  });

  it('a failed app send stays queued for a retry', async () => {
    const outbox = new AgyNoticeOutbox({ file: null, send: async (t, x, k) => sendAgyAppNotice(fakeAppSink(false).sink, t.appConversationKey!, x, k, NOW), now: () => NOW });
    await outbox.enqueue({ appConversationKey: 'c-1' }, 'wait notice', 'k1');
    expect(outbox.list()).toHaveLength(1);
  });
});

function dispatchRig(spawnError: unknown) {
  const d = dir();
  const spawns: Array<Record<string, unknown> | undefined> = [];
  const channels = new SessionChannelRegistry({ registryPath: path.join(d, 'channels.json') } as never);
  const deps = {
    sessions: {
      listRunningSessions: () => [],
      injectMessage: () => false,
      spawnInteractiveSession: async (_m?: string, _n?: string, options?: Record<string, unknown>) => { spawns.push(options); throw spawnError; },
    },
    channels, store: { browseMessages: () => ({ messages: [], nextBefore: null }) }, stateDir: d,
  } as unknown as AppInboundDispatchDeps;
  return { dispatch: createAppInboundDispatch(deps), spawns, channels };
}
const input = (over: Record<string, unknown> = {}) => ({
  conversationKey: 'c-1', alias: 42, title: 'Plans', text: 'are you there?', messageId: 'm1', ownerName: 'Owner', memoryPersonId: null, originVerdict: 'verified', ...over,
}) as never;

describe('the app dispatch at a full wall', () => {
  const walled = new AgyCapacityWaitError('agy-1: walled', NOW + 3_600_000, 'notice');

  it('a held message is taken into custody: outcome held, read as delivered, no channel bound', async () => {
    expect(heldThroughAgyWall(walled)).toBe(true);
    const rig = dispatchRig(walled);
    const r = await rig.dispatch.detailed!(input());
    expect(r).toMatchObject({ outcome: 'held' });
    expect(dispatchResultToOutcome(r)).toBe('delivered');
    // The spawn carried the app place (SessionManager derives the app:<key> target from it).
    expect(rig.spawns[0]).toMatchObject({ memoryPlaceKey: 'app:c-1', bootstrapConversationIds: [42] });
    expect(rig.channels.getSessionForChannel('42')).toBeFalsy();
  });

  it('a system brief is never held: the error goes back to its own controller', async () => {
    await expect(dispatchRig(walled).dispatch.detailed!(input({ origin: 'system', systemSource: 'work-board' }))).rejects.toBe(walled);
  });

  it('any other spawn error is unchanged', async () => {
    const boom = new Error('tmux gone');
    expect(heldThroughAgyWall(boom)).toBe(false);
    await expect(dispatchRig(boom).dispatch.detailed!(input())).rejects.toBe(boom);
  });
});

describe('owner confirmation for app messages (D47 parity)', () => {
  const ok = async (over: Record<string, unknown>) => {
    const rig = dispatchRig(new AgyCapacityWaitError('w', null, 'n'));
    await rig.dispatch.detailed!(input(over)).catch(() => undefined);
    return rig.spawns[0] ?? {};
  };
  it('the owner\'s own device, confirmed by the server ⇒ the spawn asks for the owner session lane', async () => {
    expect(await ok({ ownerConfirmed: true })).toMatchObject({ agyOwnerInbound: true });
  });
  it('unconfirmed, a team member (a person id), or a system brief ⇒ no owner lane', async () => {
    expect(await ok({})).not.toHaveProperty('agyOwnerInbound');
    expect(await ok({ ownerConfirmed: false })).not.toHaveProperty('agyOwnerInbound');
    expect(await ok({ ownerConfirmed: true, memoryPersonId: 'person:team-1' })).not.toHaveProperty('agyOwnerInbound');
    expect(await ok({ ownerConfirmed: true, origin: 'system', systemSource: 'work-board' })).not.toHaveProperty('agyOwnerInbound');
  });

  const ev = (senderRole?: string) => ({ kind: 'message', conversationKey: 'c-1', messageId: 'm1', text: 'hi', ...(senderRole ? { senderRole } : {}) }) as never;
  it('a forward to the serving machine keeps the confirmation only for an owner event', () => {
    const owner = parseAppForward(JSON.stringify(buildAppForward({ event: ev('owner'), seed: 's', ownerName: 'Owner', memoryPersonId: null, ownerConfirmed: true })));
    expect(owner?.ownerConfirmed).toBe(true);
    expect(parseAppForward(buildAppForward({ event: ev(), seed: 's', ownerName: null, memoryPersonId: null }))?.ownerConfirmed).toBeUndefined();
    // Never on an event naming a team or MSP sender, or one carrying a person id.
    expect(parseAppForward({ ...buildAppForward({ event: ev('team'), seed: 's', ownerName: null, memoryPersonId: 'p1' }), ownerConfirmed: true })?.ownerConfirmed).toBeUndefined();
    expect(parseAppForward({ ...buildAppForward({ event: ev('msp'), seed: 's', ownerName: null, memoryPersonId: null }), ownerConfirmed: true })?.ownerConfirmed).toBeUndefined();
    expect(parseAppForward({ ...buildAppForward({ event: ev('owner'), seed: 's', ownerName: null, memoryPersonId: 'p1' }), ownerConfirmed: true })?.ownerConfirmed).toBeUndefined();
    // A non-boolean "true" is not a confirmation.
    expect(parseAppForward({ ...buildAppForward({ event: ev('owner'), seed: 's', ownerName: null, memoryPersonId: null }), ownerConfirmed: 'true' })?.ownerConfirmed).toBeUndefined();
  });

  it('dispatchStoredAppMessage passes the confirmation to the dispatch (owner only)', async () => {
    const seen: Array<Record<string, unknown>> = [];
    const svc = {
      deps: { dispatch: () => async (i: Record<string, unknown>) => { seen.push(i); return 'delivered'; } },
      pendingContext: () => ({ lines: [], ack: () => undefined }),
      verify: () => 'verified', originClient: () => null,
    } as never;
    const event = ev('owner');
    await dispatchStoredAppMessage(svc, { key: 'c-1', alias: 1, title: 'T', event, ownerName: 'Owner', memoryPersonId: null, ownerConfirmed: true });
    await dispatchStoredAppMessage(svc, { key: 'c-1', alias: 1, title: 'T', event, ownerName: 'Owner', memoryPersonId: 'p1', ownerConfirmed: true });
    await dispatchStoredAppMessage(svc, { key: 'c-1', alias: 1, title: 'T', event, ownerName: 'Owner', memoryPersonId: null });
    expect(seen.map((i) => i.ownerConfirmed)).toEqual([true, undefined, undefined]);
  });
});

// ── 2. Interactive-mode credit verification ─────────────────────────────────

const CD = 'e'.repeat(40);
function coordinatorRig(over: Partial<AgyCreditVerificationDeps> = {}) {
  const stateDir = dir();
  const machineDir = dir();
  const home = makeSignedInAgyHome(dir(), 'work');
  const runs: Array<{ home: string; mode: AgyLaunchMode }> = [];
  const lines: string[] = [];
  const cards: Array<{ cardId: string; title: string; need: string }> = [];
  const deps: AgyCreditVerificationDeps = {
    stateDir, agentId: 'echo', machineDir,
    acceptedCdHash: () => CD,
    readGrant: () => ({ dailyUsd: 50, source: 'standing grant' }),
    workBoard: () => ({
      createCard: (_by: unknown, i: { title: string; need: string }, o: { cardId: string }) => { cards.push({ cardId: o.cardId, title: i.title, need: i.need }); return { ok: true }; },
      view: () => ({ status: 'open', card: {} }),
    }) as never,
    ownerLine: (t) => lines.push(t),
    wallEvidence: () => ({ atWall: true, observedAtMs: NOW - 60_000, source: 'reader' }),
    overflowSetting: async () => 'on',
    localLiveRuns: () => 0,
    ackFns: { ackFromHolders: async () => [], releaseHolders: async () => {} },
    readCredits: async () => 500,
    gates: () => ({ admit: true }),
    runMinimal: async (h, mode) => { runs.push({ home: h, mode }); return { outcome: 'quota-error', logShowsOverride: null }; },
    spendLedger: () => ({ reserve: async () => ({ reserveId: 'r1' }), settle: async () => {} }),
    now: () => NOW,
    ...over,
  };
  return { c: new AgyCreditVerificationCoordinator(deps), runs, lines, cards, home, machineDir, stateDir };
}

describe('interactive-mode credit verification (coordinator)', () => {
  it('an interactive refusal runs the check in a pane (mode interactive) and records ONLY the interactive mode', async () => {
    const t = coordinatorRig();
    t.c.onNeeded({ accountId: 'agy-1', home: t.home, expectedEmail: 'a@example.com', basis: 'positive', mode: 'interactive' });
    const r = await t.c.tick();
    expect(r[0]).toMatchObject({ state: 'ran', verified: true });
    expect(t.runs.map((x) => x.mode)).toEqual(['interactive']);
    const key = agyCreditAccountKey('agy-1', t.home);
    expect(agyCreditVerified(t.machineDir, CD, key, 'interactive')).toBe(true);
    expect(agyCreditVerified(t.machineDir, CD, key, 'headless')).toBe(false);
    expect(t.lines.at(-1)).toMatch(/conversations/);
  });

  it('an older need with no mode stays headless (unchanged)', async () => {
    const t = coordinatorRig();
    t.c.onNeeded({ accountId: 'agy-1', home: t.home, basis: 'positive' });
    await t.c.tick();
    expect(t.runs.map((x) => x.mode)).toEqual(['headless']);
    expect(agyCreditVerified(t.machineDir, CD, agyCreditAccountKey('agy-1', t.home), 'interactive')).toBe(false);
  });

  it('both modes refused: two needs, two runs, each recorded in its own mode', async () => {
    const t = coordinatorRig();
    t.c.onNeeded({ accountId: 'agy-1', home: t.home, basis: 'positive', mode: 'headless' });
    t.c.onNeeded({ accountId: 'agy-1', home: t.home, basis: 'positive', mode: 'interactive' });
    // onNeeded starts a tick at once (one run at a time): tick until both are done.
    for (let i = 0; i < 10 && t.c.pending().length > 0; i++) { await new Promise((r) => setTimeout(r, 10)); await t.c.tick(); }
    expect(t.runs.map((x) => x.mode).sort()).toEqual(['headless', 'interactive']);
    expect(t.c.pending()).toEqual([]);
  });

  it('with no grant, the interactive ask is its own card (a used headless approval does not block it)', async () => {
    const t = coordinatorRig({ readGrant: () => null });
    t.c.onNeeded({ accountId: 'agy-1', home: t.home, basis: 'positive', mode: 'headless' });
    t.c.onNeeded({ accountId: 'agy-1', home: t.home, basis: 'positive', mode: 'interactive' });
    await new Promise((r) => setTimeout(r, 20));
    await t.c.tick();
    const asks = readCreditVerificationAsks(t.stateDir).byCdHash;
    const acct = agyCreditAccountKey('agy-1', t.home);
    expect(Object.keys(asks).sort()).toEqual([creditVerificationAskKey(CD, acct, 'headless'), creditVerificationAskKey(CD, acct, 'interactive')].sort());
    expect(new Set(t.cards.map((c) => c.cardId)).size).toBe(2);
    expect(t.cards.some((c) => /conversation/.test(c.need))).toBe(true);
    expect(t.runs).toEqual([]); // nothing runs before an approval
  });

  it('the card wording names the mode; the headless card is unchanged', () => {
    const h = buildCreditVerificationCard('wc_1', { id: 'agy-1', email: 'a@example.com' }, 'positive');
    const i = buildCreditVerificationCard('wc_2', { id: 'agy-1', email: 'a@example.com' }, 'positive', 'interactive');
    expect(h.need).toContain('keep agent work off paid credits');
    expect(h.need).not.toContain('conversation');
    expect(i.need).toContain('for conversations');
    expect(i.need).toContain('in a conversation window');
  });
});

// ── the tmux-pane run ───────────────────────────────────────────────────────

const glog = (pid: number, src: string, msg: string, lvl = 'I') => `${lvl}1202 06:00:00.123456 ${String(pid).padStart(7)} ${src}] ${msg}`;
function paneRig(script: { logAfterSend?: string; paneAfterSend?: string; logAtStart?: string; startFails?: boolean }) {
  let t = NOW;
  const calls: string[] = [];
  let started: { argv: readonly string[]; env: NodeJS.ProcessEnv; cwd: string } | null = null;
  const cwd = dir();
  const log = path.join(cwd, 'agy-credit-verify-interactive.log');
  const ports: AgyUsagePanePorts = {
    start: async (name, argv, env, c) => {
      calls.push(`start:${name}`);
      if (script.startFails) throw new Error('no tmux');
      started = { argv, env, cwd: c };
      if (script.logAtStart) fs.writeFileSync(log, script.logAtStart);
    },
    sendKeys: async (_n, keys) => {
      calls.push(`keys:${keys.join('|')}`);
      if (script.logAfterSend) fs.appendFileSync(log, script.logAfterSend);
    },
    capture: async () => script.paneAfterSend ?? '',
    kill: async (name) => { calls.push(`kill:${name}`); },
    sleep: async (ms) => { t += ms; },
  };
  const run = () => runAgyInteractiveVerification({
    bin: '/opt/homebrew/bin/agy', home: '/homes/agy-1/tools', cwd, prompt: 'Reply with the single word: ok', timeoutSec: 30,
    ports, env: { PATH: '/usr/bin' }, now: () => t, realpath: (p) => p,
  });
  return { run, calls, started: () => started };
}

describe('interactive verification run (tmux pane)', () => {
  const head = `${glog(831, 'main.go:10', 'agy starting')}\n`;
  const wall = (pid: number) => `${glog(pid, 'server.go:88', 'request failed: status=RESOURCE_EXHAUSTED model out of quota', 'W')}\n`;

  it('the pane run\'s own quota wall ⇒ quota-error; the launch is the interactive one with paid credits off; the pane is killed', async () => {
    const r = paneRig({ logAtStart: head, logAfterSend: wall(831) });
    expect(await r.run()).toEqual({ outcome: 'quota-error', logShowsOverride: null });
    const s = r.started()!;
    expect(s.argv[0]).toBe('/opt/homebrew/bin/agy');
    expect(s.argv.join(' ')).toContain('"useG1Credits":false');
    expect(s.argv).not.toContain('--sandbox');
    expect(s.argv).not.toContain('plan');
    expect(s.env.HOME).toBe('/homes/agy-1/tools');
    expect(r.calls).toContain('keys:Reply with the single word: ok|Enter');
    expect(r.calls.at(-1)).toMatch(/^kill:/);
  });

  it('a reply in the pane ⇒ completed (not at the wall: proves nothing)', async () => {
    const r = paneRig({ logAtStart: head, paneAfterSend: '> Reply with the single word: ok\n\n  ok\n' });
    expect((await r.run()).outcome).toBe('completed');
  });

  it('a wall record from ANOTHER pid (e.g. echoed tool output) never counts; the bound runs out ⇒ failed', async () => {
    const r = paneRig({ logAtStart: head, logAfterSend: wall(4242) });
    const out = await r.run();
    expect(out.outcome).toBe('failed');
    expect(out.detail).toMatch(/30 s/);
    expect(r.calls.at(-1)).toMatch(/^kill:/);
  });

  it('a launch failure ⇒ failed, and the pane is still killed', async () => {
    const r = paneRig({ startFails: true });
    expect((await r.run()).outcome).toBe('failed');
    expect(r.calls.at(-1)).toMatch(/^kill:/);
  });

  it('pure readers', () => {
    expect(agyLogShowsOwnWall(`${head}${wall(831)}`)).toBe(true);
    expect(agyLogShowsOwnWall(`${head}${wall(9)}`)).toBe(false);
    expect(agyLogShowsOwnWall('')).toBe(false);
    expect(agyPaneShowsReply('> Reply with the single word: ok\n⏺ ok', 'Reply with the single word: ok')).toBe(true);
    expect(agyPaneShowsReply('> Reply with the single word: ok\nthinking…', 'Reply with the single word: ok')).toBe(false);
    expect(agyPaneShowsReply('ok\n> Reply with the single word: ok', 'Reply with the single word: ok')).toBe(false); // an "ok" before the prompt is not a reply
  });
});
