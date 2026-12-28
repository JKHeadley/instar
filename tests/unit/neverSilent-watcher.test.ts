import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import { NeverSilentWatcher, askCallbackData, type NeverSilentConfig, type NeverSilentDeps, type NoticeUndelivered, type SessionFacts } from '../../src/monitoring/neverSilent/NeverSilentWatcher.js';
import type { ConversationSilenceJudge, SilenceVerdict } from '../../src/monitoring/neverSilent/ConversationSilenceJudge.js';
import type { TapAnswer } from '../../src/messaging/settledCard.js';

/** The pop-up of a tap, whether or not its card is settled with it. */
const said = (a: TapAnswer): string => (typeof a === 'string' ? a : a.text);

let t = 1_000_000;
const now = () => t;

function harness(over: Partial<NeverSilentDeps> = {}, cfgOver: Partial<NeverSilentConfig> = {}, verdict?: Partial<SilenceVerdict> | (() => Promise<SilenceVerdict>)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-watch-'));
  const store = new NeverSilentStore(dir, now);
  const sent: Array<{ text: string; button?: { text: string; data: string } }> = [];
  const moves: Array<{ target: string; by: string; text: string }> = [];
  let judgeCalls = 0;
  let pinned = false;
  const session: SessionFacts = { tmuxSession: 'agent-topic-7', framework: 'claude-code', accountId: 'claude-a', configHome: '/h/a', alive: true, startedAt: 1 };
  const judge = {
    judge: async () => {
      judgeCalls++;
      if (typeof verdict === 'function') return verdict();
      return { silenceClass: 'engine-login', confidence: 0.95, route: 'jev', evidence: 'x', truncated: false, actionsSinceMessage: 'none', calls: 1, ...(verdict ?? {}) } as SilenceVerdict;
    },
  } as unknown as ConversationSilenceJudge;
  const cfg: NeverSilentConfig = { enabled: true, judge: true, actions: true, frameworkFallback: true, confidenceFloor: 0.8, noticeAfterMs: 60_000, ...cfgOver };
  const deps: NeverSilentDeps = {
    store, config: () => cfg, judge,
    resolveSession: () => session,
    capturePane: () => '⏺ Login reached its time limit · Please run /login',
    authStatus: async () => ({ loggedIn: false }),
    accountFacts: () => ({ id: 'claude-a', status: 'active', loginCheck: 'unavailable' }),
    healthyByFramework: () => ({ 'codex-cli': 3 }),
    sameEngineHealthy: () => false,
    fallbackEngine: (_platform, stuck, tried) => (tried.includes('codex-cli') ? null : 'codex-cli'),
    hints: () => [],
    isPinned: () => pinned,
    isProtected: () => false,
    observeLoginExpired: async () => {},
    swap: async () => ({ swapped: false }),
    applyFallback: async (_p, _k, target, by, text) => { moves.push({ target, by, text }); return { ok: true, from: pinned ? 'claude-code' : null, fromUpdatedBy: pinned ? 'telegram:justin' : null }; },
    restoreFallback: async () => true,
    sendNotice: async (_p, _k, text, button) => { sent.push({ text, button }); return String(sent.length); },
    repairStarted: () => true,
    accountHealthy: () => false,
    now,
    ...over,
  };
  const w = new NeverSilentWatcher(deps);
  return { w, store, dir, deps, sent, moves, judgeCalls: () => judgeCalls, setPinned: (v: boolean) => { pinned = v; }, session };
}

beforeEach(() => { t = 1_000_000; });

describe('NeverSilentWatcher', () => {
  it('a message that gets no reply produces a notice — even when the judge throws', async () => {
    const h = harness({}, {}, async () => { throw new Error('boom'); });
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.text).toMatch(/wasn't answered yet/);
  });

  it('a judge that never returns does not block the sweep forever (judge off still tells)', async () => {
    const h = harness({}, { judge: false });
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.judgeCalls()).toBe(0);
    expect(h.sent).toHaveLength(1);
  });

  it('nothing is sent before the notice deadline, or when a reply came', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 30_000;
    await h.w.tick();
    expect(h.sent).toHaveLength(0);
    h.w.onReply('telegram', '7');
    t += 60_000;
    await h.w.tick();
    expect(h.sent).toHaveLength(0);
  });

  it('a delivered standby line counts as the waiting notice', async () => {
    const h = harness({}, {}, { silenceClass: 'working-slow', confidence: 0.9 });
    h.w.onInbound('telegram', '7', '101', 'hello?');
    h.w.onStandby('telegram', '7');
    t += 61_000;
    await h.w.tick();
    expect(h.sent).toHaveLength(0);
  });

  it('three waiting messages get one batched notice', async () => {
    const h = harness({}, { judge: false });
    for (const id of ['1', '2', '3']) h.w.onInbound('telegram', '7', id, `m${id}`);
    t += 61_000;
    await h.w.tick();
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.text).toMatch(/last 3 messages/);
    await h.w.tick();
    expect(h.sent).toHaveLength(1); // covered obligations are never re-noticed
  });

  it('a message arriving after a notice gets its own later notice', async () => {
    const h = harness({}, { judge: false });
    h.w.onInbound('telegram', '7', '1', 'first');
    t += 61_000;
    await h.w.tick();
    h.w.onInbound('telegram', '7', '2', 'second');
    t += 61_000;
    await h.w.tick();
    expect(h.sent).toHaveLength(2);
    expect(h.sent[1]!.text).toMatch(/^Your message wasn't answered/);
  });

  it('expired Claude login, unpinned: moves to Codex, re-drives the message with the "why late" line, tells once', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '101', 'can you check the report?', 'Justin');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    expect(h.moves[0]!.target).toBe('codex-cli');
    expect(h.moves[0]!.text).toContain('Begin your reply with one short line saying why it is late');
    expect(h.moves[0]!.text).toContain('can you check the report?');
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.text).toContain('moved this conversation to Codex');
    expect(h.sent[0]!.button).toBeUndefined();
    // The re-driven message has a fresh deadline: no second move or notice on the next tick.
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    expect(h.sent).toHaveLength(1);
  });

  it('pinned conversation: one notice with one button, no move; a later message joins the open ask', async () => {
    const h = harness();
    h.setPinned(true);
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(0);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.text).toContain('You set this conversation to Claude');
    expect(h.sent[0]!.button?.text).toBe('Move to Codex');
    await h.w.tick();
    expect(h.sent).toHaveLength(1); // never re-asked on a timer
  });

  it('the tap moves it once; a second tap and a non-owner tap do nothing harmful', async () => {
    const h = harness();
    h.setPinned(true);
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    const data = h.sent[0]!.button!.data;
    const nonce = data.slice('ns:m:'.length);
    expect(data).toBe(askCallbackData(nonce));
    expect(said(await h.w.handleAskTap(nonce, false))).toMatch(/Only the owner/);
    expect(h.moves).toHaveLength(0);
    const tapped = await h.w.handleAskTap(nonce, true);
    expect(said(tapped)).toMatch(/Moving this conversation to Codex/);
    expect(typeof tapped === 'string' ? undefined : tapped.line).toBeUndefined(); // the button stays until the move is done
    expect(typeof tapped === 'string' ? undefined : await tapped.later).toMatch(/^You said yes\. This conversation was moved to Codex/);
    await h.w.settle();
    expect(h.moves).toHaveLength(1);
    expect(h.moves[0]!.by).toBe('tap');
    expect(said(await h.w.handleAskTap(nonce, true))).toMatch(/Already moving/);
    await h.w.settle();
    expect(h.moves).toHaveLength(1);
    expect(said(await h.w.handleAskTap('f'.repeat(24), true))).toMatch(/no longer active/);
  });

  it('a tap queued behind a sweep does not move a conversation that answered meanwhile', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let judged = 0;
    const h = harness({}, {}, async () => {
      judged++;
      if (judged === 2) await gate; // the second sweep holds the lock while "judging"
      return { silenceClass: 'engine-login', confidence: 0.95, route: 'jev', evidence: 'x', truncated: false, actionsSinceMessage: 'none', calls: 1 };
    });
    h.setPinned(true);
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    const nonce = h.sent[0]!.button!.data.slice(5);
    h.w.onInbound('telegram', '7', '102', 'more');
    t += 10 * 60_000; // past the judge backoff, so the sweep really judges
    const sweep = h.w.tick();
    await new Promise((r) => setTimeout(r, 5));
    const tapped = await h.w.handleAskTap(nonce, true);
    expect(said(tapped)).toMatch(/Moving/);
    h.w.onReply('telegram', '7'); // the original engine answered while the tap waited
    release();
    await sweep;
    await h.w.settle();
    expect(typeof tapped === 'string' ? undefined : await tapped.later).toBe('Not needed any more: this conversation answered by itself.');
    expect(h.moves).toHaveLength(0);
  });

  it('a stale tap after the conversation answered does nothing', async () => {
    const h = harness();
    h.setPinned(true);
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    const nonce = h.sent[0]!.button!.data.slice(5);
    h.w.onReply('telegram', '7');
    expect(said(await h.w.handleAskTap(nonce, true))).toMatch(/answered since/);
    expect(h.moves).toHaveLength(0);
  });

  it('unchanged evidence reuses the verdict without a new judge call', async () => {
    const h = harness({}, { actions: false });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    await h.w.tick();
    await h.w.tick();
    expect(h.judgeCalls()).toBe(1);
    expect(h.sent).toHaveLength(1);
  });

  it('actions off (the dark default) tells the cause but moves nothing', async () => {
    const h = harness({}, { actions: false });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(0);
    expect(h.sent[0]!.text).toContain('the Claude sign-in this conversation uses ran out');
  });

  it('breaker: once moved, a silence on the new engine never moves it back to the old one', async () => {
    let current: SessionFacts = { tmuxSession: 'agent-topic-7', framework: 'claude-code', accountId: 'claude-a', configHome: '/h/a', alive: true, startedAt: 1 };
    let pane = '⏺ Login reached its time limit · Please run /login';
    const h = harness({
      resolveSession: () => current,
      capturePane: () => pane,
      // Claude is the only other engine; it is "healthy" again in the pool's eyes.
      fallbackEngine: (_platform, stuck, tried) => (['codex-cli', 'claude-code'].find((f) => f !== stuck && !tried.includes(f)) ?? null),
    });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    // The replacement session is on Codex and also goes silent with new evidence.
    current = { tmuxSession: 'agent-topic-7', framework: 'codex-cli', accountId: 'codex-a', configHome: null, alive: true, startedAt: t };
    pane = 'codex: usage limit reached';
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    expect(h.sent.at(-1)!.text).not.toContain('moved this conversation');
  });

  it('a failed notice send leaves the message uncovered and is retried after its 30-second backoff (never-silent-notice-delivery §2.2)', async () => {
    let fail = true;
    const sent: string[] = [];
    const h = harness({ sendNotice: async (_p, _k, text) => { if (fail) return null; sent.push(text); return '1'; } }, { judge: false });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    expect(sent).toHaveLength(0);
    fail = false;
    await h.w.tick();
    expect(sent).toHaveLength(0); // not on the very next sweep: the record waits its backoff
    t += 30_000;
    await h.w.tick();
    expect(sent).toHaveLength(1);
  });

  it.each([
    ['a held-quiet send', async () => ({ undelivered: 'held-quiet' as const }), 'held-quiet'],
    ['a send with no message id', async () => ({ undelivered: 'no-message-id' as const }), 'no-message-id'],
    ['a sender with no adapter', async () => ({ undelivered: 'no-adapter' as const }), 'no-adapter'],
    ['a sender that cannot say why', async () => null, 'no-receipt'],
    ['a sender with an unknown label', async () => ({ undelivered: 'chat 123 private words' }) as unknown as NoticeUndelivered, 'unknown-reason'],
    ['a send that throws', async () => { throw new TypeError('chat 4290919884 private words'); }, 'threw:TypeError'],
  ])('an undelivered notice logs why: %s', async (_label, send, reason) => {
    const events: Array<Record<string, unknown>> = [];
    const h = harness({ sendNotice: send as NeverSilentDeps['sendNotice'], log: (e) => events.push(e) }, { judge: false });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    const undelivered = events.filter((e) => e.event === 'notice-undelivered');
    expect(undelivered.length).toBeGreaterThan(0);
    for (const e of undelivered) expect(e.reason).toBe(reason);
    expect(JSON.stringify(events)).not.toContain('private words');
    expect(events.some((e) => e.event === 'notice-sent')).toBe(false);
  });
  it('a bad error name is not copied into the reason', async () => {
    const events: Array<Record<string, unknown>> = [];
    const err = Object.assign(new Error('x'), { name: 'see https://example.invalid/private' });
    const h = harness({ sendNotice: async () => { throw err; }, log: (e) => events.push(e) }, { judge: false });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    expect(events.find((e) => e.event === 'notice-undelivered')?.reason).toBe('threw:Error');
  });
  it('obligations survive a restart (durable store)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-dur-'));
    new NeverSilentStore(dir, now).accept({ platform: 'telegram', conversationKey: '7', inboundMessageId: '1', text: 'x', deadlineMs: 1000 });
    t += 2000;
    const reloaded = new NeverSilentStore(dir, now);
    expect(reloaded.overdueConversations(t)).toHaveLength(1);
    expect(reloaded.snapshot().obligations[0]!.text).toBeNull(); // the read surface never carries the text
  });

  it('a protected session is never moved, only told', async () => {
    const h = harness({ isProtected: () => true });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(0);
    expect(h.sent[0]!.text).toContain('sign-in this conversation uses ran out');
  });

  it('a silence soon after a move back asks instead of moving again (the repair did not hold)', async () => {
    let healthy = false;
    const h = harness({ accountHealthy: () => healthy });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    h.w.onReply('telegram', '7');
    healthy = true;
    await h.w.tick(); // moved back
    healthy = false;
    t += 60_000;
    h.w.onInbound('telegram', '7', '102', 'and now?');
    t += 61_000;
    await h.w.tick();
    expect(h.moves).toHaveLength(1);
    expect(h.sent.at(-1)!.button?.text).toBe('Move to Codex');
  });

  it('the move back restores who chose the engine, so a pin stays a pin', async () => {
    const restores: Array<{ from: string | null; by: string | null }> = [];
    let healthy = false;
    const h = harness({ accountHealthy: () => healthy, restoreFallback: async (_p, _k, from, by) => { restores.push({ from, by }); return true; } });
    h.setPinned(true);
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    const nonce = h.sent[0]!.button!.data.slice(5);
    await h.w.handleAskTap(nonce, true);
    await h.w.settle();
    h.w.onReply('telegram', '7');
    healthy = true;
    await h.w.tick();
    expect(restores).toEqual([{ from: 'claude-code', by: 'telegram:justin' }]); // the wiring writes it under the restored-pin label
  });

  it('a tap racing a sweep never produces a second button', async () => {
    const h = harness();
    h.setPinned(true);
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    const nonce = h.sent[0]!.button!.data.slice(5);
    h.w.onInbound('telegram', '7', '102', 'still there?');
    t += 61_000;
    await Promise.all([h.w.tick(), h.w.handleAskTap(nonce, true)]);
    await h.w.settle();
    await h.w.tick();
    expect(h.sent.filter((s) => s.button)).toHaveLength(1);
    expect(h.moves).toHaveLength(1);
  });

  it('judge calls back off: a changing screen does not buy a call every tick', async () => {
    let n = 0;
    const h = harness({ capturePane: () => `working… ${n++}` }, { actions: false }, { silenceClass: 'working-slow', confidence: 0.9 });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    for (let i = 0; i < 8; i++) { await h.w.tick(); t += 15_000; } // two minutes of 15 s ticks
    expect(h.judgeCalls()).toBeLessThanOrEqual(3);
    expect(h.sent).toHaveLength(0); // still working after three minutes: looked at, not told yet
  });

  describe('a session that is still working', () => {
    const working = { silenceClass: 'working-slow', confidence: 0.9 } as const;
    const arrived = 1_000_000;
    const lookUntil = async (h: ReturnType<typeof harness>, minute: number) => {
      while (t < arrived + minute * 60_000) { t += 15_000; await h.w.tick(); }
    };

    it('is told about once, ten minutes after the message arrived', async () => {
      const h = harness({}, {}, working);
      h.w.onInbound('telegram', '7', '101', 'hello');
      await lookUntil(h, 9.75);
      expect(h.judgeCalls()).toBeGreaterThan(1); // the look itself goes on
      expect(h.sent).toHaveLength(0);
      expect(h.store.openFor('telegram', '7')[0]!.coveredBy).toEqual([]);
      await lookUntil(h, 12);
      expect(h.sent.map((s) => s.text)).toEqual(["Your message wasn't answered yet. It's still being worked on; I'll tell you here if anything goes wrong."]);
    });

    it('sends nothing when the answer comes in minute nine', async () => {
      const h = harness({}, {}, working);
      h.w.onInbound('telegram', '7', '101', 'hello');
      await lookUntil(h, 9);
      h.w.onReply('telegram', '7');
      await lookUntil(h, 15);
      expect(h.sent).toHaveLength(0);
    });

    it.each([
      ['crashed', /the session stopped running/],
      ['undetermined', /couldn't tell why/],
    ] as const)('tells before the ten minutes when the look finds it %s', async (later, text) => {
      let found: string = 'working-slow';
      const h = harness({}, {}, async () => ({ silenceClass: found, confidence: 0.9, route: 'jev', evidence: 'x', truncated: false, actionsSinceMessage: 'none', calls: 1 }) as SilenceVerdict);
      h.w.onInbound('telegram', '7', '101', 'hello');
      await lookUntil(h, 2);
      expect(h.sent).toHaveLength(0);
      found = later;
      await lookUntil(h, 5);
      expect(h.sent).toHaveLength(1);
      expect(h.sent[0]!.text).toMatch(text);
    });

    // The session can end while its name is still known, or be gone altogether.
    describe.each(['no longer running', 'not there at all'])('when it is %s', (how) => {
      const gone = () => {
        const live: SessionFacts = { tmuxSession: 'agent-topic-7', framework: 'claude-code', accountId: 'claude-a', configHome: '/h/a', alive: true, startedAt: 1 };
        let missing = false;
        const h = harness({ resolveSession: () => (!missing ? live : how === 'no longer running' ? { ...live, alive: false } : null) }, {}, working);
        return { h, set: (v: boolean) => { missing = v; } };
      };

      it.each([5, 9])('after minute %s, it is told as stopped about a minute later, never as still being worked on', async (minute) => {
        const { h, set } = gone();
        h.w.onInbound('telegram', '7', '101', 'hello');
        await lookUntil(h, minute);
        const asked = h.judgeCalls();
        set(true);
        await lookUntil(h, minute + 1);
        expect(h.sent).toHaveLength(0);
        await lookUntil(h, minute + 1.5);
        expect(h.sent.map((s) => s.text)).toEqual([expect.stringMatching(/the session stopped running/)]);
        await lookUntil(h, 20);
        expect(h.sent).toHaveLength(1);
        expect(h.judgeCalls()).toBe(asked); // no model is asked about a session that is gone
      });

      // The next judgment falls at minute eight: a gap at that very look is no stop either.
      it.each([5, 7.75])('for one look only, after minute %s, nothing is told', async (minute) => {
        const { h, set } = gone();
        h.w.onInbound('telegram', '7', '101', 'hello');
        await lookUntil(h, minute);
        set(true);
        await lookUntil(h, minute + 0.25);
        set(false);
        await lookUntil(h, 9.75);
        expect(h.sent).toHaveLength(0);
      });
    });

    it('counts from the oldest message that was not told about, and tells about all of them together', async () => {
      const h = harness({}, {}, working);
      h.w.onInbound('telegram', '7', '101', 'first');
      await lookUntil(h, 6);
      h.w.onInbound('telegram', '7', '102', 'second');
      await lookUntil(h, 9.75);
      expect(h.sent).toHaveLength(0);
      await lookUntil(h, 25);
      expect(h.sent).toHaveLength(1);
      expect(h.sent[0]!.text).toMatch(/^Your last 2 messages/);
    });
  });

  it('moves back after the original account works again, only when idle', async () => {
    const restores: string[] = [];
    let healthy = false;
    const h = harness({ accountHealthy: () => healthy, restoreFallback: async (_p, k) => { restores.push(k); return true; } });
    h.w.onInbound('telegram', '7', '101', 'hello');
    t += 61_000;
    await h.w.tick();
    healthy = true;
    await h.w.tick();
    expect(restores).toHaveLength(0); // the re-driven message is still open
    h.w.onReply('telegram', '7');
    await h.w.tick();
    expect(restores).toEqual(['7']);
    await h.w.tick();
    expect(restores).toEqual(['7']);
  });
});

// fb-faa9d074-e09: a message held for the other machine was told "the session stopped running".
describe('NeverSilentWatcher — a message held for the other machine', () => {
  it('says it is waiting for the other machine, never that a session stopped', async () => {
    const h = harness({ resolveSession: () => null, awaitingMachine: () => 'm_m5' });
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.judgeCalls()).toBe(0);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.text).toMatch(/waiting for the other machine that runs this conversation/);
    expect(h.sent[0]!.text).not.toMatch(/stopped running/);
    expect(h.store.openIncident('telegram', '7')?.silenceClass).toBe('waiting-for-machine');
  });

  it('with no session and nothing held, the old structural class stands', async () => {
    const h = harness({ resolveSession: () => null, awaitingMachine: () => null });
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.store.openIncident('telegram', '7')?.silenceClass).toBe('crashed');
  });

  it('a throwing lookup falls back to the plain class instead of breaking the notice', async () => {
    const h = harness({ resolveSession: () => null, awaitingMachine: () => { throw new Error('queue down'); } });
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.sent).toHaveLength(1);
    expect(h.store.openIncident('telegram', '7')?.silenceClass).toBe('crashed');
  });

  it('a live session here is judged normally even if something is queued', async () => {
    const awaitingMachine = (): string | null => 'm_m5';
    const h = harness({ awaitingMachine });
    h.w.onInbound('telegram', '7', '101', 'hello?');
    t += 61_000;
    await h.w.tick();
    expect(h.judgeCalls()).toBe(1);
  });
});

describe('NeverSilentWatcher: a waiting message that nothing runs for', () => {
  const setup = (may: () => boolean = () => true, works = true, over: Partial<NeverSilentDeps> = {}) => {
    const starts: string[] = [];
    const h = harness({
      resolveSession: () => null,
      startAgain: { may, run: async (_p, _k, text) => { starts.push(text); return works; } },
      ...over,
    }, { actions: false });
    const look = async (n: number, on: NeverSilentWatcher = h.w) => { for (let i = 0; i < n; i++) { t += 15_000; await on.tick(); } };
    return { ...h, starts, look };
  };

  it('starts the conversation once, with the message in it, and says so', async () => {
    const h = setup();
    h.w.onInbound('telegram', '7', '101', 'is the lamp on?');
    await h.look(5);
    expect(h.starts).toHaveLength(1);
    expect(h.starts[0]!.split('is the lamp on?')).toHaveLength(2);
    expect(h.starts[0]).toMatch(/look before you repeat a step/);
    expect(h.sent.map((s) => s.text)).toEqual(["Your message wasn't answered: the session stopped running. I've started it again with your message, and the answer comes here."]);
  });

  it('tries once when the start does not work, also over a restart of the server, and tells it once', async () => {
    const h = setup(() => true, false);
    h.w.onInbound('telegram', '7', '101', 'is the lamp on?');
    await h.look(40);
    await h.look(40, new NeverSilentWatcher({ ...h.deps, store: new NeverSilentStore(h.dir, now) }));
    expect(h.starts).toHaveLength(1);
    expect(h.sent.map((s) => s.text)).toEqual(["Your message wasn't answered: the session stopped running. I tried to start it again, but that didn't work. Please write again in a few minutes."]);
  });

  it('has the one start on disk before it begins', async () => {
    let saved: unknown = null;
    const h = setup();
    h.deps.startAgain!.run = async () => { saved = new NeverSilentStore(h.dir, now).openIncident('telegram', '7')?.startedAgainAt; return true; };
    h.w.onInbound('telegram', '7', '101', 'is the lamp on?');
    await h.look(5);
    expect(saved).toBeTypeOf('number');
  });

  it('starts it as soon as nothing speaks against it any more, for example after another restart gave up', async () => {
    let other = true;
    const h = setup(() => !other);
    h.w.onInbound('telegram', '7', '101', 'is the lamp on?');
    await h.look(10);
    expect(h.starts).toHaveLength(0);
    other = false;
    await h.look(10);
    expect(h.starts).toHaveLength(1);
    expect(h.sent.at(-1)!.text).toMatch(/started it again with your message/);
  });

  it('lets nobody wait for the start of another conversation', async () => {
    let release = (_ok: boolean): void => {};
    const told: string[] = [];
    const h = setup(() => true, true, { sendNotice: async (_p, key) => { told.push(key); return key; } });
    h.deps.startAgain!.run = (_p, key, text) => { h.starts.push(text); return key === '7' ? new Promise((r) => { release = r; }) : Promise.resolve(true); };
    h.w.onInbound('telegram', '7', '101', 'is the lamp on?');
    h.w.onInbound('telegram', '8', '102', 'and the door?');
    t += 200_000;
    const sweep = h.w.tick();
    await new Promise((r) => setImmediate(r));
    expect(h.starts).toHaveLength(2);
    expect(told).toEqual(['8']);
    release(true);
    await sweep;
    expect(told).toEqual(['8', '7']);
  });

  const ended: SessionFacts = { tmuxSession: 'agent-topic-7', framework: 'claude-code', accountId: null, configHome: null, alive: false, startedAt: 1 };
  it.each<[string, () => boolean, Partial<NeverSilentDeps>]>([
    ['the person stopped it, another machine has it or a start is under way', () => false, {}],
    ['whether it may be started cannot be read', () => { throw new Error('unreadable'); }, {}],
    ['the session that ended is protected', () => true, { resolveSession: () => ended, isProtected: () => true }],
  ])('starts nothing when %s', async (_name, may, over) => {
    const h = setup(may, true, over);
    h.w.onInbound('telegram', '7', '101', 'is the lamp on?');
    await h.look(8);
    expect(h.starts).toEqual([]);
    expect(h.sent).not.toHaveLength(0);
    expect(h.sent.map((s) => s.text).join()).not.toMatch(/start it again|started it again/);
  });

  it('starts nothing for a letter of another agent, nor for a message that was answered in the meantime', async () => {
    const h = setup();
    h.w.onInbound('telegram', '7', '101', 'a report');
    h.w.onSignedInbound('telegram', '7', '101', 'another-agent');
    h.w.onInbound('telegram', '8', '102', 'is the lamp on?');
    h.w.onReply('telegram', '8');
    await h.look(8);
    expect(h.starts).toEqual([]);
  });
});
