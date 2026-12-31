/**
 * docs/specs/never-silent-notice-delivery.md — a failed never-silent notice is retried with a
 * bound, parked, routed to the owner's phone, and measured exactly once.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NeverSilentStore, type PushBatch, type OutcomeRow } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import {
  NeverSilentWatcher, type NeverSilentConfig, type NeverSilentDeps, type NoticeUndelivered, type OwnerPushResult,
  LATE_SPACING_START_MS, NOTICE_SEND_DEADLINE_MS, PUSH_NOT_READY_CUTOFF_MS, BRAKE_AUTO_CLEAR_MS,
} from '../../src/monitoring/neverSilent/NeverSilentWatcher.js';
import type { ConversationSilenceJudge, SilenceVerdict } from '../../src/monitoring/neverSilent/ConversationSilenceJudge.js';

let t = 1_000_000;
const now = () => t;
type Send = NeverSilentDeps['sendNotice'];

function harness(opts: {
  send?: Send; push?: (b: PushBatch) => Promise<OwnerPushResult>; verdict?: Partial<SilenceVerdict>;
  handedOff?: () => boolean; readiness?: () => boolean; dir?: string;
  pane?: () => string | null; judge?: () => Promise<SilenceVerdict>; outcome?: NeverSilentDeps['noticeOutcome'];
} = {}) {
  const dir = opts.dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'ns-deliv-'));
  const store = new NeverSilentStore(dir, now);
  const sent: string[] = [];
  const pushes: PushBatch[] = [];
  const rows: OutcomeRow[] = [];
  const judge = { judge: opts.judge ?? (async () => ({ silenceClass: 'crashed', confidence: 1, route: 'x', evidence: 'x', truncated: false, actionsSinceMessage: 'none', calls: 1, ...(opts.verdict ?? {}) })) } as unknown as ConversationSilenceJudge;
  const cfg: NeverSilentConfig = { enabled: true, judge: true, actions: false, frameworkFallback: false, confidenceFloor: 0.8, noticeAfterMs: 60_000 };
  const deps: NeverSilentDeps = {
    store, config: () => cfg, judge,
    resolveSession: () => ({ tmuxSession: 's', framework: 'claude-code', accountId: 'a', configHome: '/h', alive: true, startedAt: 1 }),
    capturePane: opts.pane ?? (() => ''), authStatus: async () => null, accountFacts: () => null, healthyByFramework: () => ({}),
    sameEngineHealthy: () => false, fallbackEngine: () => null, hints: () => [], isPinned: () => false, isProtected: () => false,
    observeLoginExpired: async () => {}, swap: async () => ({ swapped: false }),
    applyFallback: async () => ({ ok: false, from: null, fromUpdatedBy: null }), restoreFallback: async () => true,
    sendNotice: opts.send ?? (async (_p, _k, text) => { sent.push(text); return String(sent.length); }),
    repairStarted: () => false, accountHealthy: () => false,
    notifyOwner: async (b) => { pushes.push(b); return opts.push ? opts.push(b) : { outcome: 'accepted' }; },
    pushReadiness: opts.readiness ?? (() => true),
    handedOff: opts.handedOff ?? (() => false),
    ...(opts.outcome ? { noticeOutcome: opts.outcome } : {}),
    recordOutcome: (r) => { rows.push(r); },
    now,
  };
  const w = new NeverSilentWatcher(deps);
  return { w, store, sent, pushes, rows, dir };
}

const failing = (reason: string): Send => async () => ({ undelivered: reason } as unknown as NoticeUndelivered);
const throwing: Send = async () => { throw new Error('network'); };
const pending = (store: NeverSilentStore) => store.snapshot().incidents.find((i) => !i.closedAt)?.pending;

beforeEach(() => { t = 1_000_000; });

describe('never-silent notice delivery', () => {
  it('first-try success: one fired row keyed by the notice, nothing pending', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.sent).toHaveLength(1);
    expect(h.rows).toHaveLength(1);
    expect(h.rows[0]).toMatchObject({ kind: 'fired', reason: 'notice-sent' });
    expect(h.rows[0]!.subject).toMatch(/^nsi-[0-9a-f]+:status:1$/);
    expect(pending(h.store)?.status).toBeUndefined();
  });

  it('the 2026-11-20 shape: a notice failing for 30 sweeps writes one outcome row, not 30', async () => {
    const h = harness({ send: throwing });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000;
    for (let i = 0; i < 30; i++) { await h.w.tick(); t += 15_000; }
    expect(h.rows).toHaveLength(1);
    expect(h.rows[0]).toMatchObject({ kind: 'held', reason: 'notice-owner-told' });
    expect(h.pushes).toHaveLength(1);
  });

  it('retries at 30 s and 90 s after the first, then parks and pushes once', async () => {
    let attempts = 0;
    const h = harness({ send: async () => { attempts++; throw new Error('x'); } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(attempts).toBe(1);
    t += 29_000; await h.w.tick(); expect(attempts).toBe(1);
    t += 1_000; await h.w.tick(); expect(attempts).toBe(2);
    t += 59_000; await h.w.tick(); expect(attempts).toBe(2);
    t += 1_000; await h.w.tick(); expect(attempts).toBe(3);
    expect(pending(h.store)?.status?.conversation.state).toBe('parked');
    expect(h.pushes).toHaveLength(1);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-owner-told']);
  });

  it('a late success after the push bumps lateDelivered and writes no second row', async () => {
    let fail = true;
    const h = harness({ send: async (_p, _k, text) => { if (fail) throw new Error('x'); h.sent.push(text); return 'm1'; } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    t += 30_000; await h.w.tick();
    t += 120_000; await h.w.tick();
    expect(h.rows).toHaveLength(1);
    fail = false;
    t += LATE_SPACING_START_MS; await h.w.tick();
    expect(h.sent).toHaveLength(1);
    expect(h.rows).toHaveLength(1);
    expect(h.store.snapshot().delivery.counters.lateDelivered).toBe(1);
    expect(pending(h.store)?.status).toBeUndefined();
  });

  /** A notice whose every try fails, looked at every 15 seconds for the first hour. */
  async function failingForAnHour() {
    let attempts = 0;
    const h = harness({ send: async () => { attempts++; throw new Error('x'); } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    const first = t;
    while (t < first + 62 * 60_000) { t += 15_000; await h.w.tick(); }
    return { h, tries: () => attempts };
  }

  it('a parked notice is tried about every minute for an hour, then at 20 and 40 minutes', async () => {
    const { h, tries } = await failingForAnHour();
    const hour = tries();
    expect(hour).toBeGreaterThanOrEqual(55);
    expect(hour).toBeLessThanOrEqual(62);
    expect(h.pushes).toHaveLength(1);
    t += LATE_SPACING_START_MS; await h.w.tick(); expect(tries()).toBe(hour);
    t += LATE_SPACING_START_MS; await h.w.tick(); expect(tries()).toBe(hour + 1);
    t += 2 * LATE_SPACING_START_MS; await h.w.tick(); expect(tries()).toBe(hour + 1);
    t += 2 * LATE_SPACING_START_MS; await h.w.tick(); expect(tries()).toBe(hour + 2);
  });

  it('after that hour a send success on the platform brings the next try forward, never under 10 minutes', async () => {
    const { h, tries } = await failingForAnHour();
    const hour = tries();
    t += 5 * 60_000; h.w.onPlatformSendOk('telegram'); await h.w.tick();
    expect(tries()).toBe(hour); // too soon after the last try
    t += 5 * 60_000; h.w.onPlatformSendOk('telegram'); await h.w.tick();
    expect(tries()).toBe(hour + 1);
  });

  it('target-gone is its own outcome (not harm) and still pushes', async () => {
    const h = harness({ send: failing('target-gone') });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.rows.map((r) => [r.kind, r.reason])).toEqual([['held', 'notice-target-gone']]);
    expect(h.pushes).toHaveLength(1);
  });

  it.each(['topic-closed', 'chat-not-found', 'held-quiet'])('%s is not retried, goes to the push, and is not target-gone', async (reason) => {
    let attempts = 0;
    const h = harness({ send: async () => { attempts++; return { undelivered: reason } as unknown as NoticeUndelivered; } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    t += 30_000; await h.w.tick();
    expect(attempts).toBe(1);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-owner-told']);
  });

  it('no-adapter waits one +60 s retry before the push', async () => {
    let attempts = 0;
    const h = harness({ send: async () => { attempts++; return { undelivered: 'no-adapter' } as NoticeUndelivered; } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.pushes).toHaveLength(0);
    t += 60_000; await h.w.tick();
    expect(attempts).toBe(2);
    expect(h.pushes).toHaveLength(1);
  });

  it('a working-slow waiting notice never pushes: slow-not-routed', async () => {
    const h = harness({ send: throwing, verdict: { silenceClass: 'working-slow', confidence: 0.9 } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 600_000; await h.w.tick(); t += 30_000; await h.w.tick(); t += 120_000; await h.w.tick();
    expect(h.pushes).toHaveLength(0);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-slow-not-routed']);
  });

  it('after a restart the ten minutes of a working session still count from the arrival of the message', async () => {
    const verdict = { silenceClass: 'working-slow', confidence: 0.9 } as const;
    const before = harness({ verdict });
    before.w.onInbound('telegram', '7', '1', 'hi');
    t += 8 * 60_000; await before.w.tick();
    expect(before.sent).toEqual([]);
    const after = harness({ verdict, dir: before.dir });
    t += 60_000; await after.w.tick();
    expect(after.sent).toEqual([]);
    t += 60_000; await after.w.tick();
    expect(after.sent).toHaveLength(1);
    expect(after.sent[0]).toMatch(/still being worked on/);
  });

  it('a reply between sweeps drops the retry with no row', async () => {
    const h = harness({ send: throwing });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    h.w.onReply('telegram', '7');
    t += 30_000; await h.w.tick();
    expect(h.rows).toHaveLength(0);
    expect(h.pushes).toHaveLength(0);
  });

  it('a standby line delivered during backoff cancels a waiting retry', async () => {
    let attempts = 0;
    const h = harness({ send: async () => { attempts++; throw new Error('x'); }, verdict: { silenceClass: 'undetermined', confidence: 0 } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    h.w.onStandby('telegram', '7');
    t += 30_000; await h.w.tick();
    expect(attempts).toBe(1);
    expect(h.rows).toHaveLength(0);
  });

  it('handed off (another machine took it, nothing queued here): closes as handed-off and sends nothing', async () => {
    let off = false; let attempts = 0;
    const h = harness({ send: async () => { attempts++; throw new Error('x'); }, handedOff: () => off });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    off = true;
    t += 30_000; await h.w.tick();
    expect(attempts).toBe(1);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-handed-off']);
    expect(h.pushes).toHaveLength(0);
  });

  it('unrouted push is harm, and is re-tried when a phone becomes ready', async () => {
    let ready = false; let result: OwnerPushResult = { outcome: 'unrouted', reason: 'no-eligible-phone' };
    const h = harness({ send: failing('topic-closed'), push: async () => result, readiness: () => ready });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.rows.map((r) => [r.kind, r.reason])).toEqual([['error', 'notice-unrouted']]);
    ready = true; result = { outcome: 'accepted' };
    t += 15_000; await h.w.tick();
    expect(h.pushes).toHaveLength(2);
    expect(h.rows).toHaveLength(1);
    expect(h.store.snapshot().delivery.counters.lateTold).toBe(1);
  });

  it('push-not-ready is not an outcome until the 10-minute cutoff', async () => {
    const h = harness({ send: failing('topic-closed'), push: async () => ({ outcome: 'unrouted', reason: 'push-not-ready' }) });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.rows).toHaveLength(0);
    t += PUSH_NOT_READY_CUTOFF_MS; await h.w.tick();
    expect(h.rows.map((r) => [r.reason, r.context.routeReason])).toEqual([['notice-unrouted', 'push-not-ready']]);
  });

  it('queued and fanned pushes are recorded as such (unconfirmed), never told', async () => {
    for (const [outcome, reason] of [['queued', 'notice-owner-queued'], ['fanned', 'notice-owner-fanned']] as const) {
      const h = harness({ send: failing('topic-closed'), push: async () => ({ outcome }) });
      h.w.onInbound('telegram', '7', '1', 'hi');
      t += 61_000; await h.w.tick();
      expect(h.rows.map((r) => r.reason)).toEqual([reason]);
    }
  });

  it('one push per conversation per 6 hours: a later notice is suppressed, never credited to it', async () => {
    const h = harness({ send: failing('topic-closed') });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    h.w.onReply('telegram', '7');
    t += 60 * 60_000;
    h.w.onInbound('telegram', '7', '2', 'again');
    t += 61_000; await h.w.tick();
    expect(h.pushes).toHaveLength(1);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-owner-told', 'notice-owner-suppressed']);
  });

  it('notices from several conversations in one sweep share one push', async () => {
    const h = harness({ send: failing('topic-closed') });
    for (const k of ['7', '8', '9']) h.w.onInbound('telegram', k, '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.pushes).toHaveLength(1);
    expect(h.pushes[0]!.members).toHaveLength(3);
  });

  it('the daily ceiling counts overflow as unrouted', async () => {
    const h = harness({ send: failing('topic-closed') });
    for (let i = 0; i < 7; i++) {
      h.w.onInbound('telegram', String(100 + i), '1', 'hi');
      t += 61_000; await h.w.tick();
    }
    expect(h.pushes).toHaveLength(6);
    expect(h.rows.at(-1)).toMatchObject({ kind: 'error', reason: 'notice-unrouted', context: expect.objectContaining({ routeReason: 'daily-ceiling' }) });
  });

  it('the brake counts transport failures only; closed topics never trip it', async () => {
    const h = harness({ send: async (_p, k, text) => { if (k !== '4') return { undelivered: 'topic-closed' } as NoticeUndelivered; h.sent.push(text); return 'ok'; } });
    for (const k of ['1', '2', '3']) h.w.onInbound('telegram', k, '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.w.brakeSet('telegram')).toBe(false);
    h.w.onInbound('telegram', '4', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.sent).toHaveLength(1);
  });

  it('three transport failures trip the brake: new first attempts park straight to one push, and retry when it clears', async () => {
    let calls = 0;
    const h = harness({ send: async () => { calls++; throw new Error('x'); } });
    for (const k of ['1', '2', '3']) h.w.onInbound('telegram', k, '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.w.brakeSet('telegram')).toBe(true);
    h.w.onInbound('telegram', '4', '1', 'hi');
    t += 61_000;
    const before = calls;
    await h.w.tick();
    // The brake is set: no new sends on telegram this sweep (first attempts and quick retries both skip).
    expect(calls).toBe(before);
    t += BRAKE_AUTO_CLEAR_MS; await h.w.tick();
    expect(calls).toBeGreaterThan(before);
  });

  it('crash-safe evidence: a row left in the outbox is appended on the next sweep, once', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-deliv-'));
    let throwOnce = true;
    const rows: OutcomeRow[] = [];
    const h = harness({ dir });
    // Simulate the append failing (process died before it): the row stays in the outbox.
    (h.w as unknown as { d: NeverSilentDeps }).d.recordOutcome = (r) => { if (throwOnce) { throwOnce = false; throw new Error('crash'); } rows.push(r); };
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(rows).toHaveLength(0);
    const reopened = new NeverSilentStore(dir, now);
    expect(reopened.delivery().evidenceOutbox).toHaveLength(1);
    t += 15_000; await h.w.tick();
    expect(rows).toHaveLength(1);
    expect(h.store.delivery().evidenceOutbox).toHaveLength(0);
  });

  it('a batch persisted but unresolved is replayed after a restart; a deduped replay is unconfirmed', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-deliv-'));
    const first = harness({ dir, send: failing('topic-closed'), push: () => new Promise<OwnerPushResult>(() => {}) });
    first.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000;
    void first.w.tick(); // the push never answers: the process "dies" here
    await new Promise((r) => setTimeout(r, 20));
    const second = harness({ dir, send: failing('topic-closed'), push: async () => ({ outcome: 'accepted', reason: 'deduped' }) });
    t += 15_000; await second.w.tick();
    expect(second.pushes).toHaveLength(1);
    expect(second.rows.map((r) => r.reason)).toEqual(['notice-owner-fanned']);
  });

  it('the served snapshot never carries an ask nonce', async () => {
    const h = harness();
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    const inc = h.store.snapshot().incidents[0]!;
    h.store.updateIncident(inc.id, { ask: { nonce: 'a'.repeat(24), state: 'open', sentAt: t, target: 'codex-cli' } });
    expect(h.store.snapshot().incidents[0]!.ask?.nonce).toBe('');
  });

  it('an unrouted push while push looks ready does not loop: it waits for readiness to change', async () => {
    const h = harness({ send: failing('topic-closed'), push: async () => ({ outcome: 'unrouted', reason: 'no-eligible-phone' }), readiness: () => true });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000;
    for (let i = 0; i < 10; i++) { await h.w.tick(); t += 15_000; }
    expect(h.pushes).toHaveLength(1);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-unrouted']);
  });

  it('a notice routed to the phone whose batch was never persisted (restart mid-sweep) is routed again', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-deliv-'));
    const first = harness({ dir, send: failing('topic-closed') });
    first.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000;
    await first.w.tick();
    // Rewind the stored state to "push-bound, no batch yet", as if the process died before the sweep's end.
    const inc = first.store.snapshot().incidents[0]!;
    const live = first.store.getIncident(inc.id)!;
    const p = live.pending!.status!;
    p.phone = { state: 'dispatching', pushBoundAt: t };
    delete p.outcome;
    first.store.delivery().batches = [];
    first.store.delivery().pushes = {};
    first.store.delivery().daily = { day: '', count: 0 };
    first.store.commit();
    const second = harness({ dir, send: failing('topic-closed') });
    t += 15_000; await second.w.tick();
    expect(second.pushes).toHaveLength(1);
    expect(second.rows.map((r) => r.reason)).toEqual(['notice-owner-told']);
  });

  it('a fresh deduped push result is unconfirmed, never accepted', async () => {
    const h = harness({ send: failing('topic-closed'), push: async () => ({ outcome: 'accepted', reason: 'deduped' }) });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-owner-fanned']);
  });

  it('a deleted topic gets no late attempts and is never started again by the regular sweep (status path)', async () => {
    let attempts = 0;
    const h = harness({ send: async () => { attempts++; return { undelivered: 'target-gone' } as NoticeUndelivered; } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    for (let i = 0; i < 8; i++) { t += 15_000; await h.w.tick(); }
    t += LATE_SPACING_START_MS * 3; await h.w.tick();
    expect(attempts).toBe(1);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-target-gone']);
  });

  it('a handed-off status notice is never started again by the regular sweep', async () => {
    let off = false; let attempts = 0;
    const h = harness({ send: async () => { attempts++; throw new Error('x'); }, handedOff: () => off });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    off = true;
    for (let i = 0; i < 8; i++) { t += 30_000; await h.w.tick(); }
    expect(attempts).toBe(1);
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-handed-off']);
  });

  it('a hand-off that stops being true (owner went dark) undoes itself: this machine speaks again', async () => {
    let off = false; let fail = true; let attempts = 0;
    const h = harness({ send: async (_p, _k, text) => { attempts++; if (fail) throw new Error('x'); h.sent.push(text); return 'm'; }, handedOff: () => off });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 61_000; await h.w.tick();
    off = true;
    t += 30_000; await h.w.tick();
    expect(h.rows.map((r) => r.reason)).toEqual(['notice-handed-off']);
    off = false; fail = false;
    t += 15_000; await h.w.tick(); // record cleared, messages uncovered
    t += 15_000; await h.w.tick(); // the regular sweep speaks
    expect(h.sent).toHaveLength(1);
    expect(attempts).toBeGreaterThanOrEqual(2);
  });
});

describe('one line after five minutes', () => {
  const LINE = "I haven't answered your last message yet.";
  const hangs = () => new Promise<SilenceVerdict>(() => {});
  /** The two timers of the running server, every 15 seconds; a pass that hangs is not waited for. */
  const lookUntil = async (h: ReturnType<typeof harness>, minute: number) => {
    let sweeping = false;
    while (t < 1_000_000 + minute * 60_000) {
      t += 15_000;
      if (!sweeping) { sweeping = true; void h.w.tick().finally(() => { sweeping = false; }); }
      await h.w.waitingPass();
      for (let i = 0; i < 20; i++) await Promise.resolve();
    }
  };
  afterEach(() => { vi.useRealTimers(); });

  it('comes although the judge hangs, in every conversation that waits, and only once', async () => {
    const h = harness({ judge: hangs });
    h.w.onInbound('telegram', '7', '1', 'hi');
    h.w.onInbound('telegram', '8', '1', 'hi');
    await lookUntil(h, 4.75);
    expect(h.sent).toEqual([]);
    await lookUntil(h, 5);
    expect(h.sent).toEqual([LINE, LINE]);
    await lookUntil(h, 30);
    expect(h.sent).toHaveLength(2);
  });

  it('five failed sends in a row, then one that gets out: one line', async () => {
    let tries = 0;
    const got: string[] = [], at: number[] = [];
    const h = harness({ judge: hangs, outcome: async () => ({ state: 'not-sent' }),
      send: async (_p, _k, text) => { at.push(t); if (++tries <= 5) throw new Error('held'); got.push(text); return 'm1'; } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    await lookUntil(h, 30);
    expect(got).toEqual([LINE]);
    expect(tries).toBe(6);
    expect(Math.max(...at.slice(1).map((x, i) => x - at[i]!))).toBeLessThanOrEqual(75_000);
  });

  it.each([
    ['the answer came at 4:59', (h: ReturnType<typeof harness>) => h.w.onReply('telegram', '7')],
  ])('nothing when %s', async (_name, happened) => {
    const h = harness({ judge: hangs });
    h.w.onInbound('telegram', '7', '1', 'hi');
    await lookUntil(h, 4.75);
    t += 14_000; happened(h);
    await lookUntil(h, 30);
    expect(h.sent).toEqual([]);
  });

  it.each([
    ['a line that says "at work", then silence, whatever old words stand on the screen', 'Read Write Bash 1200 tokens', [5.25, LINE]],
    ['a line that says "at work", and work to be seen', null, null],
  ] as const)('%s', async (_name, still, told) => {
    let step = 0;
    const h = harness({ judge: hangs, pane: () => still ?? `step ${step++}` });
    h.w.onInbound('telegram', '7', '1', 'hi');
    t += 22_000; h.w.onStandby('telegram', '7');
    await lookUntil(h, 5); // the look at 5:07; the next one, at 5:22, is five minutes behind the standby line
    expect(h.sent).toEqual([]);
    if (told) { await lookUntil(h, told[0]); expect(h.sent).toEqual([told[1]]); }
    await lookUntil(h, 30);
    expect(h.sent).toEqual(told ? [told[1]] : []);
  });

  it('work that stops after a standby line is told a minute later, not before', async () => {
    let step = 0, working = true;
    const h = harness({ judge: hangs, pane: () => `step ${working ? step++ : step}` });
    h.w.onInbound('telegram', '7', '1', 'hi');
    h.w.onStandby('telegram', '7');
    await lookUntil(h, 12);
    working = false;
    await lookUntil(h, 12.75);
    expect(h.sent).toEqual([]);
    await lookUntil(h, 13.5);
    expect(h.sent).toEqual([LINE]);
  });

  it('a line that did not get out waits while work is seen again, and comes once it stops', async () => {
    let step = 0, working = false, fails = true;
    const tried: number[] = [], got: string[] = [];
    const h = harness({ judge: hangs, outcome: async () => ({ state: 'not-sent' }), pane: () => `step ${working ? step++ : step}`,
      send: async (_p, _k, text) => { tried.push(t); if (fails) throw new Error('held'); got.push(text); return 'm1'; } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    h.w.onStandby('telegram', '7');
    await lookUntil(h, 5);
    expect(tried).toHaveLength(1);
    working = true; fails = false;
    await lookUntil(h, 12);
    expect(got).toEqual([]);
    working = false;
    await lookUntil(h, 30);
    expect(got).toEqual([LINE]);
  });

  it('a standby line just before the five minutes puts the next line off by five minutes', async () => {
    const h = harness({ judge: hangs });
    h.w.onInbound('telegram', '7', '1', 'hi');
    h.w.onStandby('telegram', '7');
    await lookUntil(h, 4.75);
    h.w.onStandby('telegram', '7');
    await lookUntil(h, 9.5);
    expect(h.sent).toEqual([]);
    await lookUntil(h, 30);
    expect(h.sent).toEqual([LINE]);
  });

  it('the judged sweep keeps the same five minutes and the same look at the screen', async () => {
    let step = 0, working = true;
    const h = harness({ verdict: { silenceClass: 'undetermined', confidence: 0 }, pane: () => `step ${working ? step++ : step}` });
    h.w.onInbound('telegram', '7', '1', 'hi');
    h.w.onStandby('telegram', '7');
    await lookUntil(h, 12);
    expect(h.sent).toEqual([]);
    working = false;
    await lookUntil(h, 30);
    expect(h.sent).toHaveLength(1);
  });

  it('nothing here when another machine leads the conversation', async () => {
    const h = harness({ judge: hangs, handedOff: () => true });
    h.w.onInbound('telegram', '7', '1', 'hi');
    await lookUntil(h, 30);
    expect(h.sent).toEqual([]);
  });

  it('two messages in a row are one line', async () => {
    const h = harness({ judge: hangs });
    h.w.onInbound('telegram', '7', '1', 'hi');
    await lookUntil(h, 1);
    h.w.onInbound('telegram', '7', '2', 'and this');
    await lookUntil(h, 30);
    expect(h.sent).toEqual(["I haven't answered your last 2 messages yet."]);
  });

  it('a send whose outcome is unknown is not sent again; the phone is told', async () => {
    let tries = 0;
    const read: string[] = [];
    const h = harness({ verdict: { silenceClass: 'undetermined', confidence: 0 }, send: async (_p, _k, _text, _b, id) => { tries++; read.push(id!); throw new Error('no answer'); },
      outcome: async (_p, _k, id) => { expect(id).toBe(read[0]); return { state: 'unknown' }; } });
    h.w.onInbound('telegram', '7', '1', 'hi');
    await lookUntil(h, 30);
    expect(tries).toBe(1);
    expect(h.pushes).toHaveLength(1);
  });

  it('after a restart the outcome of the last try is read first: delivered means no second line', async () => {
    let first = '';
    const before = harness({ judge: hangs, send: async (_p, _k, _text, _b, id) => { first = id!; throw new Error('cut off'); } });
    before.w.onInbound('telegram', '7', '1', 'hi');
    await lookUntil(before, 5);
    const after = harness({ judge: hangs, dir: before.dir, outcome: async (_p, _k, id) => (id === first ? { state: 'delivered', id: 'm1' } : { state: 'not-sent' }) });
    await lookUntil(after, 30);
    expect(after.sent).toEqual([]);
    expect(pending(after.store)?.waiting).toBeUndefined();
    expect(after.store.openFor('telegram', '7')[0]!.coveredBy).toEqual(['waiting']);
  });

  describe('after a mere receipt', () => {
    const QUIET = "I told you I'd got your last message, but there's no result yet, and for ten minutes I've seen no work on it.";
    /** The message at minute 0, the receipt half a minute later, before any notice is due. */
    const receipt = async (opts: Parameters<typeof harness>[0]) => {
      const h = harness(opts);
      h.w.onInbound('telegram', '7', '1', 'hi');
      await lookUntil(h, 0.5);
      h.w.onReply('telegram', '7', true);
      return h;
    };

    it('ten minutes without a sign of work bring one line, and not a second one', async () => {
      const h = await receipt({ pane: () => 'idle' });
      await lookUntil(h, 10.5);
      expect(h.sent).toEqual([]);
      await lookUntil(h, 60);
      expect(h.sent).toEqual([QUIET]);
    });

    it.each([
      ['the session works', { pane: () => `working ${t}` }, () => {}],
      ['whether it works cannot be seen', { pane: () => null }, () => {}],
      ['the result came', { pane: () => 'idle' }, (h: ReturnType<typeof harness>) => h.w.onReply('telegram', '7')],
      ['another machine leads the conversation', { pane: () => 'idle', handedOff: () => true }, () => {}],
    ])('no line when %s', async (_name, opts, then) => {
      const h = await receipt(opts);
      await lookUntil(h, 5); then(h);
      await lookUntil(h, 60);
      expect(h.sent).toEqual([]);
    });
  });

  it('a send that takes longer than its deadline is waited for, not sent a second time', async () => {
    vi.useFakeTimers();
    let tries = 0, arrive = (_id: string): void => {};
    const h = harness({ judge: hangs, send: () => { tries++; return new Promise<string>((resolve) => { arrive = resolve; }); } });
    h.w.onInbound('slack', 'C1', '1', 'hi');
    t += 5 * 60_000;
    const pass = h.w.waitingPass();
    await vi.advanceTimersByTimeAsync(NOTICE_SEND_DEADLINE_MS);
    await pass;
    for (let i = 0; i < 3; i++) { t += 60_000; await h.w.waitingPass(); }
    arrive('m1');
    await vi.advanceTimersByTimeAsync(0);
    t += 60_000; await h.w.waitingPass();
    t += 60_000; await h.w.waitingPass();
    expect(tries).toBe(1);
    expect(h.store.openFor('slack', 'C1')[0]!.coveredBy).toEqual(['waiting']);
  });
});
